// T107-05 client VM: row uses only its own public config labels and sends the
// whole row snapshot to clear; panel gating, explicit template selection, and
// stale-poll refresh never resurrect an ephemeral sandbox.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setupRuntime, saveTemplate, CONFIG_A, CONFIG_B, TOKEN_A, TOKEN_B } from './helpers.mjs'
import {
  mountClient, runtimeFetch, nodes, byText, byComponent, byTip, jsonResponse, textOf,
} from './client-harness.mjs'

const t = (key) => key
const rows = (tree) => nodes(tree).filter((n) => typeof n.type === 'function' && n.type.name === 'SandboxRow')

test('T107 UI row: shows independent snapshot labels, opens its config, and passes the full row (id/configId/revision) to clear', async () => {
  const h = await setupRuntime()
  let m
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    await saveTemplate(h.call, CONFIG_B)
    const created = await h.call('create', { templateId: a.templateId })
    assert.equal(created.status, 200)
    const sb = created.data.sandbox
    const configCalls = []
    const clearCalls = []
    const noop = async () => {}
    m = mountClient('SandboxRow', {
      t, sb,
      onRefresh: noop, onDestroy: noop, onArchive: noop, onRestore: noop,
      onConfig: (row) => configCalls.push(row), onClear: async (row) => { clearCalls.push(row) },
      onVnc: noop, onFiles: noop, onShell: noop, onCode: noop,
    }, async () => { throw new Error('row itself must not fetch') })
    const tree = m.tree
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)
    assert.equal(textOf(tree).includes(CONFIG_A.name), true)
    const badge = nodes(tree).find((n) => n.props && n.props['data-config-state'] === 'ready')
    assert.ok(badge)
    assert.equal(textOf(badge), CONFIG_A.name)

    const configButton = nodes(tree).find((n) => n.type === 'button' && n.props?.['aria-label'] === 'sandbox.configEdit ' + sb.sandboxId)
    assert.ok(configButton)
    assert.equal(textOf(configButton), 'sandbox.config')
    configButton.props.onClick()
    assert.equal(configCalls.length, 1)
    assert.equal(configCalls[0].sandboxId, sb.sandboxId)
    assert.equal(configCalls[0].configId, sb.configId)

    const clear = byTip(tree, 'sandbox.clearHint')
    assert.ok(clear)
    await clear.props.onClick()
    assert.equal(clearCalls.length, 1)
    assert.equal(clearCalls[0].sandboxId, sb.sandboxId)
    assert.equal(clearCalls[0].configId, sb.configId)
    assert.equal(clearCalls[0].configRevision, 1)
    assert.equal(clearCalls[0].configName, CONFIG_A.name)
    assert.equal(m.logs.length, 0)
  } finally { m?.dispose(); await h.cleanup() }
})

test('T107 UI panel: empty templates block create; explicit/default selector payload; config wiring; stale poll refreshes instead of overwriting', async () => {
  const h = await setupRuntime()
  let m
  try {
    const state = {}
    const mock = runtimeFetch(h, state)
    m = mountClient('XboxPanel', { t }, mock.mockFetch)
    let tree = await m.settle((x) => textOf(x).includes('sandbox.empty') && textOf(x).includes('sandbox.noTemplates'), 'empty panel loaded')
    let createButton = byText(tree, '+ sandbox.create')
    assert.ok(createButton)
    assert.equal(createButton.props.disabled, true)
    await createButton.props.onClick()
    assert.equal(mock.calls.some((c) => c.name === 'create'), false)
    assert.ok(byComponent(tree, 'TemplateSection'), 'template editor remains mounted above the list')

    const a = await saveTemplate(h.call, CONFIG_A)
    const b = await saveTemplate(h.call, CONFIG_B)
    const templateSection = byComponent(tree, 'TemplateSection')
    await templateSection.props.onSaved()
    tree = await m.settle((x) => !!nodes(x).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandbox.initialTemplate'), 'templates refreshed by onSaved')
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)
    let select = nodes(tree).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandbox.initialTemplate')
    assert.equal(select.props.value, '')
    assert.equal(textOf(select).includes(CONFIG_A.name), true)
    assert.equal(textOf(select).includes(CONFIG_B.name), true)
    assert.equal(textOf(tree).includes('sandbox.initialTemplateHint'), true)
    assert.equal(byText(tree, '+ sandbox.create').props.disabled, false)

    // Explicit selection B sends that id; an omitted selection uses server default.
    select.props.onChange({ target: { value: b.templateId } })
    tree = await m.settle((x) => nodes(x).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandbox.initialTemplate')?.props.value === b.templateId, 'explicit template selected')
    await byText(tree, '+ sandbox.create').props.onClick()
    tree = await m.settle((x) => rows(x).length === 1, 'explicit-template sandbox row')
    let createCalls = mock.calls.filter((c) => c.name === 'create')
    assert.deepEqual(createCalls.at(-1).body, { templateId: b.templateId })
    let row = rows(tree)[0]
    let sid = row.props.sb.sandboxId
    assert.equal(row.props.sb.configName, CONFIG_B.name)
    assert.equal(row.props.sb.configState, 'ready')
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)

    // Row config action only sets target; keyed editor is mounted by the panel.
    row.props.onConfig(row.props.sb)
    tree = await m.settle((x) => !!byComponent(x, 'SandboxConfigEditor'), 'config editor target wired')
    let editor = byComponent(tree, 'SandboxConfigEditor')
    assert.equal(JSON.stringify(editor.props.target), JSON.stringify({ sandboxId: sid }))
    assert.equal(typeof editor.props.onClose, 'function')
    editor.props.onClose()
    tree = await m.settle((x) => !byComponent(x, 'SandboxConfigEditor'), 'editor closed')

    // Clear sends the row's exact captured CAS pair and removes only the local row.
    row = rows(tree)[0]
    await row.props.onClear(row.props.sb)
    tree = await m.settle((x) => rows(x).length === 0, 'row cleared locally')
    const clearCall = mock.calls.find((c) => c.name === 'clear')
    assert.deepEqual(clearCall.body, { sandboxId: sid, configId: row.props.sb.configId, expectedConfigRevision: 1 })
    assert.equal((await h.store.readState()).sandboxes.length, 0)

    // Empty selection omits templateId, so the server resolves its own default.
    select = nodes(tree).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandbox.initialTemplate')
    select.props.onChange({ target: { value: '' } })
    tree = await m.settle((x) => nodes(x).find((n) => n.type === 'select' && n.props?.['aria-label'] === 'sandbox.initialTemplate')?.props.value === '', 'default selection restored')
    await byText(tree, '+ sandbox.create').props.onClick()
    tree = await m.settle((x) => rows(x).length === 1, 'default-template row')
    createCalls = mock.calls.filter((c) => c.name === 'create')
    assert.deepEqual(createCalls.at(-1).body, {})
    row = rows(tree)[0]
    sid = row.props.sb.sandboxId
    assert.equal(row.props.sb.configName, CONFIG_A.name)
    const stateBefore = await h.store.readState()
    const rec = stateBefore.sandboxes[0]

    // Another writer clears the local owner. A late status marked stale must
    // trigger a list refresh and must not put its ephemeral sandbox back.
    const cleared = await h.call('clear', { sandboxId: sid, configId: rec.configId, expectedConfigRevision: rec.configRevision })
    assert.equal(cleared.status, 200)
    state.intercept = async ({ name }) => name === 'status'
      ? jsonResponse({ ok: true, stale: true, sandbox: { sandboxId: sid, status: 'RUNNING' } })
      : undefined
    const listCallsBefore = mock.calls.filter((c) => c.name === 'sandboxes').length
    row = rows(tree)[0]
    await row.props.onRefresh(sid)
    tree = await m.settle((x) => rows(x).length === 0, 'stale poll refreshes the list')
    assert.equal(mock.calls.some((c) => c.name === 'status' && c.body.sandboxId === sid), true)
    assert.equal(mock.calls.filter((c) => c.name === 'sandboxes').length, listCallsBefore + 1)
    assert.equal(JSON.stringify(tree).includes(sid), false)
    assert.equal((await h.store.readState()).sandboxes.length, 0)
  } finally { m?.dispose(); await h.cleanup() }
})
