// T107-04 client VM: per-sandbox raw snapshot editor, conflict reload, cancel
// cleanup, late-response invalidation, and explicit missing-snapshot adoption.
import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyStateDoc } from '../store-v2.js'
import { setupRuntime, saveTemplate, CONFIG_A, CONFIG_B, CONFIG_C, TOKEN_A, TOKEN_B, TOKEN_C, NOW } from './helpers.mjs'
import {
  mountClient, runtimeFetch, nodes, buttons, input, byAria, byText, alerts, textOf,
} from './client-harness.mjs'

const t = (key) => key
const TOKEN_TYPED = 'SYNTHETIC-T107-UI-SANDBOX-TOKEN-TYPED'

test('T107 UI sandbox editor: raw snapshot only, exact save/CAS, conflict keeps input, reload explicit, cancel clears', async () => {
  const h = await setupRuntime()
  let m1, m2
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    await saveTemplate(h.call, CONFIG_B)
    let r = await h.call('create', { templateId: a.templateId })
    assert.equal(r.status, 200)
    const sid = r.data.sandbox.sandboxId
    const rec = (await h.store.readState()).sandboxes[0]

    const mock1 = runtimeFetch(h)
    let closed = 0, saved = 0, gone = 0
    m1 = mountClient('SandboxConfigEditor', {
      t, target: { sandboxId: sid }, onClose: () => { closed++ }, onSaved: () => { saved++ }, onGone: () => { gone++ },
    }, mock1.mockFetch)
    let tree = await m1.settle((x) => input(x, 'config.token')?.props.value === TOKEN_A, 'per-sandbox raw editor')
    assert.equal(mock1.calls.length, 1)
    assert.deepEqual(mock1.calls[0].body, { op: 'edit', sandboxId: sid })
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)
    assert.equal(textOf(tree).includes(rec.configId), true)
    const ti = input(tree, 'config.token')
    assert.equal(ti.props.type, 'text')
    assert.equal(ti.props.readOnly, undefined)
    assert.equal(ti.props.disabled, false)
    assert.equal(ti.props.autoComplete, 'off')

    input(tree, 'config.name').props.onChange({ target: { value: 'Own config edited in UI' } })
    input(tree, 'config.token').props.onChange({ target: { value: '' } })
    tree = await m1.settle((x) => input(x, 'config.token').props.value === '' && input(x, 'config.name').props.value === 'Own config edited in UI', 'own editor filled')
    await byAria(tree, 'config.save').props.onClick()
    tree = await m1.settle((x) => !input(x, 'config.token'), 'editor closes after successful save')
    assert.equal(saved, 1); assert.equal(closed, 1); assert.equal(gone, 0)
    const saveCall = mock1.calls.find((c) => c.body.op === 'save')
    assert.deepEqual(saveCall.body, {
      op: 'save', sandboxId: sid, configId: rec.configId, expectedConfigRevision: 1,
      config: { name: 'Own config edited in UI', env: 'test', token: '', id: CONFIG_A.id, pin: CONFIG_A.pin },
    })
    let state = await h.store.readState()
    let own = state.sandboxes[0]
    assert.equal(own.config.token, TOKEN_A)
    assert.equal(own.config.name, 'Own config edited in UI')
    assert.equal(own.configRevision, 2)
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)

    // Fresh mount at revision 2. Another writer moves the snapshot to revision 3.
    const mock2 = runtimeFetch(h)
    let closed2 = 0, saved2 = 0, gone2 = 0
    m2 = mountClient('SandboxConfigEditor', {
      t, target: { sandboxId: sid }, onClose: () => { closed2++ }, onSaved: () => { saved2++ }, onGone: () => { gone2++ },
    }, mock2.mockFetch)
    tree = await m2.settle((x) => input(x, 'config.token')?.props.value === TOKEN_A, 'second editor raw read')
    input(tree, 'config.name').props.onChange({ target: { value: 'LOCAL EDITOR CONFLICT MUST STAY' } })
    input(tree, 'config.token').props.onChange({ target: { value: TOKEN_TYPED } })
    const external = await h.call('sandbox-config', { op: 'save', sandboxId: sid, configId: rec.configId, expectedConfigRevision: 2, config: { ...CONFIG_C, name: 'Server own config' } })
    assert.equal(external.status, 200)
    await byAria(tree, 'config.save').props.onClick()
    tree = await m2.settle((x) => alerts(x).length > 0, 'config conflict alert')
    assert.equal(input(tree, 'config.name').props.value, 'LOCAL EDITOR CONFLICT MUST STAY')
    assert.equal(input(tree, 'config.token').props.value, TOKEN_TYPED)
    assert.equal(mock2.calls.filter((c) => c.body.op === 'edit').length, 1, '409 must not silently re-read')
    assert.equal(JSON.stringify(tree).includes(TOKEN_C), false)
    assert.equal(saved2, 0); assert.equal(closed2, 0)
    state = await h.store.readState()
    own = state.sandboxes[0]
    assert.equal(own.config.name, 'Server own config')
    assert.equal(own.config.token, TOKEN_C)

    // Explicit reload replaces local input with the server's current raw snapshot.
    const reload = byText(tree, 'sandboxConfig.reload')
    assert.ok(reload)
    await reload.props.onClick()
    tree = await m2.settle((x) => input(x, 'config.token')?.props.value === TOKEN_C && input(x, 'config.name')?.props.value === 'Server own config', 'explicit editor reload')
    assert.equal(mock2.calls.filter((c) => c.body.op === 'edit').length, 2)
    await byAria(tree, 'sandboxConfig.close').props.onClick()
    tree = await m2.settle((x) => !input(x, 'config.token'), 'close clears raw snapshot')
    assert.equal(closed2, 1)
    assert.equal(JSON.stringify(tree).includes(TOKEN_C), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_TYPED), false)
    assert.equal(m2.logs.join('\n').includes(TOKEN_C), false)
  } finally { m1?.dispose(); m2?.dispose(); await h.cleanup() }
})

test('T107 UI sandbox editor: cancel during a slow read invalidates the late raw response', async () => {
  const h = await setupRuntime()
  let m
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const r = await h.call('create', { templateId: a.templateId })
    const sid = r.data.sandbox.sandboxId
    let signalStarted
    const started = new Promise((resolve) => { signalStarted = resolve })
    let release
    const gate = new Promise((resolve) => { release = resolve })
    let held = false
    const mock = runtimeFetch(h, { intercept: async ({ name, body }) => {
      if (name === 'sandbox-config' && body.op === 'edit' && !held) { held = true; signalStarted(); await gate }
      return undefined
    } })
    let closed = 0
    m = mountClient('SandboxConfigEditor', { t, target: { sandboxId: sid }, onClose: () => { closed++ }, onSaved: () => {}, onGone: () => {} }, mock.mockFetch)
    await started
    assert.equal(input(m.tree, 'config.token'), undefined)
    const close = byAria(m.tree, 'sandboxConfig.close')
    assert.ok(close, 'loading modal can be cancelled')
    await close.props.onClick()
    assert.equal(closed, 1)
    assert.equal(input(m.tree, 'config.token'), undefined)
    release()
    for (let i = 0; i < 30; i++) await new Promise((resolve) => setImmediate(resolve))
    assert.equal(input(m.tree, 'config.token'), undefined)
    assert.equal(JSON.stringify(m.tree).includes(TOKEN_A), false)
    assert.equal(m.logs.join('\n').includes(TOKEN_A), false)
  } finally { m?.dispose(); await h.cleanup() }
})

test('T107 UI sandbox editor: missing snapshot uses only explicit template adoption; no raw fallback', async () => {
  const doc = emptyStateDoc(NOW)
  doc.revision = 1
  doc.sandboxes.push({
    sandboxId: 'SYN-UI-MISSING-1', status: 'RUNNING', createdAt: NOW, updatedAt: NOW,
    configId: 'SYN-UI-MISSING-CONFIG-ID', configRevision: 0, config: null,
    configUpdatedAt: NOW, configMissingReason: 'deleted',
    configOrigin: { kind: 'legacy-unresolved', legacyProfileRef: '', reason: 'deleted' },
  })
  const h = await setupRuntime({ stateDoc: doc })
  let m
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const b = await saveTemplate(h.call, CONFIG_B)
    const mock = runtimeFetch(h)
    let saved = 0, closed = 0, gone = 0
    m = mountClient('SandboxConfigEditor', {
      t, target: { sandboxId: 'SYN-UI-MISSING-1' }, onClose: () => { closed++ }, onSaved: () => { saved++ }, onGone: () => { gone++ },
    }, mock.mockFetch)
    let tree = await m.settle((x) => !!nodes(x).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandboxConfig.adopt'), 'adoption form')
    const select = nodes(tree).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandboxConfig.adopt')
    assert.equal(select.props.value, a.templateId, 'default usable template preferred')
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)
    assert.equal(textOf(select).includes('****'), true)
    assert.equal(mock.calls[0].body.op, 'edit')
    assert.equal(mock.calls.some((c) => c.name === 'templates' && Object.keys(c.body).length === 0), true)

    select.props.onChange({ target: { value: b.templateId } })
    tree = await m.settle((x) => nodes(x).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandboxConfig.adopt')?.props.value === b.templateId, 'choose template')
    const adopt = buttons(tree).find((n) => n.props?.['aria-label'] === 'sandboxConfig.adopt')
    assert.ok(adopt)
    await adopt.props.onClick()
    tree = await m.settle(() => saved === 1 && closed === 1, 'adoption callbacks')
    const adoptCall = mock.calls.find((c) => c.body.op === 'adopt-template')
    assert.deepEqual(adoptCall.body, {
      op: 'adopt-template', sandboxId: 'SYN-UI-MISSING-1', configId: 'SYN-UI-MISSING-CONFIG-ID',
      expectedConfigRevision: 0, templateId: b.templateId,
    })
    const rec = (await h.store.readState()).sandboxes[0]
    assert.equal(rec.configId, 'SYN-UI-MISSING-CONFIG-ID')
    assert.equal(rec.config.token, TOKEN_B)
    assert.equal(rec.configRevision, 1)
    assert.equal(rec.configOrigin.kind, 'adopt-template')
    assert.equal(gone, 0)
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)
  } finally { m?.dispose(); await h.cleanup() }
})

test('T107 UI sandbox editor: a 410 save result calls onGone and never recreates the local record', async () => {
  const h = await setupRuntime()
  let m
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const r = await h.call('create', { templateId: a.templateId })
    const sid = r.data.sandbox.sandboxId
    const rec = (await h.store.readState()).sandboxes[0]
    const mock = runtimeFetch(h)
    let gone = 0, closed = 0, saved = 0
    m = mountClient('SandboxConfigEditor', {
      t, target: { sandboxId: sid }, onClose: () => { closed++ }, onSaved: () => { saved++ }, onGone: () => { gone++ },
    }, mock.mockFetch)
    let tree = await m.settle((x) => input(x, 'config.token')?.props.value === TOKEN_A, 'editor raw read before clear')
    const cleared = await h.call('clear', { sandboxId: sid, configId: rec.configId, expectedConfigRevision: 1 })
    assert.equal(cleared.status, 200)
    await byAria(tree, 'config.save').props.onClick()
    tree = await m.settle((x) => alerts(x).length > 0, 'gone alert')
    assert.equal(gone, 1); assert.equal(saved, 0); assert.equal(closed, 0)
    assert.equal(alerts(tree).some((x) => x.includes('410') || x.includes('清除') || x.includes('不存在') || x.includes('gone')), true)
    assert.equal((await h.store.readState()).sandboxes.length, 0)
    assert.equal(mock.calls.filter((c) => c.body.op === 'save').length, 1)
  } finally { m?.dispose(); await h.cleanup() }
})
