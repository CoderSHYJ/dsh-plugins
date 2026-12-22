// T126 regression: the live gateway returns data.sandboxId as a JSON number.
// Creation must normalize that id at the boundary while preserving v2 snapshots.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  setupRuntime, saveTemplate, CONFIG_A, CONFIG_B, TOKEN_A, TOKEN_B,
} from './helpers.mjs'
import {
  mountClient, runtimeFetch, nodes, byText, alerts, textOf,
} from './client-harness.mjs'

const t = (key) => key
const rows = (tree) => nodes(tree).filter((n) => typeof n.type === 'function' && n.type.name === 'SandboxRow')
const isCreate = (c) => c.method === 'POST' && c.p === '/sandbox'

test('T126 UI create accepts a numeric gateway sandboxId and stores its own snapshot', async () => {
  let nextNumericId = 7000100
  const h = await setupRuntime({
    fetchImpl: async (env, cfg, method, p) => {
      if (method === 'POST' && p === '/sandbox') {
        return { ok: true, data: { sandboxId: nextNumericId++ }, requestId: 'SYN-T126-REQUEST' }
      }
      return { ok: true, data: {} }
    },
  })
  let m
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const b = await saveTemplate(h.call, CONFIG_B)
    const templatesBefore = JSON.parse(JSON.stringify(await h.store.readTemplates()))

    // Seed an unrelated sandbox using the second template, then exercise the
    // actual XboxPanel click -> /create handler -> synthetic gateway path.
    const other = await h.call('create', { templateId: b.templateId })
    assert.equal(other.status, 200)
    const otherBefore = JSON.parse(JSON.stringify((await h.store.readState()).sandboxes.find((s) => s.sandboxId === '7000100')))
    assert.equal(otherBefore.configId !== '', true)

    const mock = runtimeFetch(h, {})
    m = mountClient('XboxPanel', { t }, mock.mockFetch)
    let tree = await m.settle((x) => rows(x).length === 1 &&
      byText(x, '+ sandbox.create')?.props.disabled === false, 'panel with templates loaded')
    const gatewayCallsBeforeClick = h.calls.filter(isCreate).length
    assert.equal(gatewayCallsBeforeClick, 1, 'only the seeded sandbox has called the gateway')

    await byText(tree, '+ sandbox.create').props.onClick()
    tree = await m.settle((x) => rows(x).length === 2, 'numeric-id sandbox row added')
    assert.deepEqual(alerts(tree), [])
    assert.equal(textOf(tree).includes('网关未返回有效 sandboxId'), false)

    const row = rows(tree).find((r) => r.props.sb.sandboxId === '7000101')
    assert.ok(row, 'numeric id is visible as its canonical string')
    assert.equal(typeof row.props.sb.sandboxId, 'string')
    assert.equal(row.props.sb.configName, CONFIG_A.name)
    assert.equal(row.props.sb.configState, 'ready')
    assert.equal(JSON.stringify(tree).includes(TOKEN_A), false)
    assert.equal(JSON.stringify(tree).includes(TOKEN_B), false)

    const state = await h.store.readState()
    const rec = state.sandboxes.find((s) => s.sandboxId === '7000101')
    assert.ok(rec)
    assert.deepEqual(rec.config, { ...CONFIG_A })
    assert.equal(rec.configId, row.props.sb.configId)
    assert.notEqual(rec.configId, otherBefore.configId)
    assert.equal(rec.configRevision, 1)
    assert.equal(rec.configOrigin.kind, 'template-copy')
    assert.equal(rec.configOrigin.templateId, a.templateId)
    assert.equal(rec.configOrigin.templateRevision, 1)
    assert.equal(rec.configOrigin.via, 'default')

    // The source template and the unrelated sandbox snapshot are untouched.
    assert.deepEqual(JSON.parse(JSON.stringify(await h.store.readTemplates())), templatesBefore)
    const otherAfter = state.sandboxes.find((s) => s.sandboxId === '7000100')
    assert.deepEqual(JSON.parse(JSON.stringify(otherAfter)), otherBefore)
    assert.equal(m.logs.length, 0)
    assert.equal(h.calls.filter(isCreate).length, 2, 'exactly one prep create plus one UI create; no retry')
  } finally {
    m?.dispose()
    await h.cleanup()
  }
})

test('T126 invalid numeric sandboxIds stay rejected and never leave local half-records', async () => {
  const badIds = [0, -7, 1.5, Number.MAX_SAFE_INTEGER + 1, null, undefined, '', false, {}, []]
  let index = 0
  const h = await setupRuntime({
    fetchImpl: async (env, cfg, method, p) => {
      if (method === 'POST' && p === '/sandbox') {
        return { ok: true, data: { sandboxId: badIds[index++] }, requestId: 'SYN-T126-REQUEST' }
      }
      return { ok: true, data: {} }
    },
  })
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const before = JSON.parse(JSON.stringify(await h.store.readState()))
    for (const badId of badIds) {
      const r = await h.call('create', { templateId: a.templateId })
      assert.equal(r.status, 502, `rejects ${String(badId)}`)
      assert.equal(r.data.code, 'GATEWAY_BAD_RESPONSE')
      assert.equal(r.data.message, '网关未返回有效 sandboxId')
      assert.deepEqual(JSON.parse(JSON.stringify(await h.store.readState())), before)
    }
    assert.equal(h.calls.filter(isCreate).length, badIds.length, 'one gateway call per attempt, never a hidden retry')
  } finally {
    await h.cleanup()
  }
})
