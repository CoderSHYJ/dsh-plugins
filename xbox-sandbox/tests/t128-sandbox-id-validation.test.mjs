// T128 regression: reject blank/malformed sandbox ids at both the gateway
// boundary and persisted-state validation without rewriting existing bytes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { validateStateDoc } from '../store-v2.js'
import { setupRuntime, saveTemplate, CONFIG_A } from './helpers.mjs'

const isCreate = (c) => c.method === 'POST' && c.p === '/sandbox'

test('T128 blank or whitespace-wrapped sandboxIds fail closed with byte-identical state', async () => {
  const rejected = [
    '   ', ' \t\r\n ', ' 3813653', '3813653 ', '\t3813653',
    '3813653\r\n', '\u00a03813653', '3813653\u00a0', '\n3813653', '3813653\n',
  ]
  let index = 0
  const h = await setupRuntime({
    fetchImpl: async (env, cfg, method, p) => {
      if (method === 'POST' && p === '/sandbox') {
        return { ok: true, data: { sandboxId: rejected[index++] }, requestId: 'SYN-T128-REQUEST' }
      }
      return { ok: true, data: {} }
    },
  })
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const statePath = path.join(h.dir, 'state.json')
    const beforeBytes = await readFile(statePath)
    assert.equal(h.calls.filter(isCreate).length, 0)
    for (let i = 0; i < rejected.length; i++) {
      const r = await h.call('create', { templateId: a.templateId })
      assert.equal(r.status, 502, `rejects ${JSON.stringify(rejected[i])}`)
      assert.equal(r.data.code, 'GATEWAY_BAD_RESPONSE')
      assert.equal(r.data.message, '网关未返回有效 sandboxId')
      assert.deepEqual(await readFile(statePath), beforeBytes, 'state bytes unchanged after rejection')
      assert.equal(h.calls.filter(isCreate).length, i + 1, 'exactly one gateway call per attempt')
    }
    const state = await h.store.readState()
    assert.equal(state.revision, 0)
    assert.equal(state.sandboxes.length, 0)
  } finally {
    await h.cleanup()
  }
})

test('T128 malformed numeric sandboxIds (numbers and strings) fail closed without retry', async () => {
  const rejected = [
    0, -0, -7, 1.5, NaN, Infinity, -Infinity,
    Number.MAX_SAFE_INTEGER + 1, Number.MAX_VALUE,
    '0', '000', '-7', '1.5', 'NaN', 'Infinity', '-Infinity',
    '+1', '.5', '1.', '1e3', '0x10', '1_000', '1,000',
  ]
  let index = 0
  const h = await setupRuntime({
    fetchImpl: async (env, cfg, method, p) => {
      if (method === 'POST' && p === '/sandbox') {
        return { ok: true, data: { sandboxId: rejected[index++] }, requestId: 'SYN-T128-REQUEST' }
      }
      return { ok: true, data: {} }
    },
  })
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const statePath = path.join(h.dir, 'state.json')
    const beforeBytes = await readFile(statePath)
    for (let i = 0; i < rejected.length; i++) {
      const r = await h.call('create', { templateId: a.templateId })
      assert.equal(r.status, 502, `rejects ${typeof rejected[i]}:${String(rejected[i])}`)
      assert.equal(r.data.code, 'GATEWAY_BAD_RESPONSE')
      assert.equal(r.data.message, '网关未返回有效 sandboxId')
      assert.deepEqual(await readFile(statePath), beforeBytes, 'state bytes unchanged after rejection')
      assert.equal(h.calls.filter(isCreate).length, i + 1, 'exactly one gateway call per attempt, never a retry')
    }
    const state = await h.store.readState()
    assert.equal(state.revision, 0)
    assert.equal(state.sandboxes.length, 0)
  } finally {
    await h.cleanup()
  }
})

test('T128 valid safe-integer numbers still normalize while valid digit and opaque strings stay verbatim', async () => {
  const accepted = [3813653, 1, Number.MAX_SAFE_INTEGER, '0003813653', 'SYN-REMOTE-1']
  let index = 0
  const h = await setupRuntime({
    fetchImpl: async (env, cfg, method, p) => {
      if (method === 'POST' && p === '/sandbox') {
        return { ok: true, data: { sandboxId: accepted[index++] }, requestId: 'SYN-T128-REQUEST' }
      }
      return { ok: true, data: {} }
    },
  })
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    const templatesPath = path.join(h.dir, 'templates.json')
    const templatesBefore = await readFile(templatesPath)
    const expected = ['3813653', '1', '9007199254740991', '0003813653', 'SYN-REMOTE-1']
    for (const value of accepted) {
      const r = await h.call('create', { templateId: a.templateId })
      assert.equal(r.status, 200, `accepts ${typeof value}:${String(value)}`)
      assert.equal(r.data.sandbox.sandboxId, typeof value === 'number' ? String(value) : value)
    }
    const state = await h.store.readState()
    assert.equal(state.sandboxes.length, expected.length)
    assert.deepEqual(state.sandboxes.map((s) => s.sandboxId).sort(), [...expected].sort())
    for (const rec of state.sandboxes) {
      assert.equal(typeof rec.sandboxId, 'string')
      assert.deepEqual(rec.config, { ...CONFIG_A })
      assert.equal(rec.configRevision, 1)
      assert.equal(rec.configOrigin.kind, 'template-copy')
    }
    assert.equal(new Set(state.sandboxes.map((s) => s.configId)).size, expected.length)
    assert.deepEqual(await readFile(templatesPath), templatesBefore)
    assert.equal(h.calls.filter(isCreate).length, accepted.length)
  } finally {
    await h.cleanup()
  }
})

test('T128 state validator rejects malformed stored ids and readState never mutates them away', async () => {
  const h = await setupRuntime({
    fetchImpl: async (env, cfg, method, p) => {
      if (method === 'POST' && p === '/sandbox') return { ok: true, data: { sandboxId: 3813653 } }
      return { ok: true, data: {} }
    },
  })
  try {
    const a = await saveTemplate(h.call, CONFIG_A)
    assert.equal((await h.call('create', { templateId: a.templateId })).status, 200)
    const base = JSON.parse(JSON.stringify(await h.store.readState()))
    validateStateDoc(base)
    for (const id of ['3813653', '0003813653', '123456789012345678901234567890', 'SYN-REMOTE-1']) {
      const doc = structuredClone(base)
      doc.sandboxes[0].sandboxId = id
      assert.equal(validateStateDoc(doc), doc, `valid stored id ${id}`)
    }
    const invalid = [
      null, undefined, 123, true, {}, [], '', '   ', ' \t\r\n ',
      ' 3813653', '3813653 ', '\t3813653', '3813653\r\n',
      '0', '000', '-7', '1.5', 'NaN', 'Infinity', '+1', '1e3',
    ]
    for (const id of invalid) {
      const doc = structuredClone(base)
      doc.sandboxes[0].sandboxId = id
      assert.throws(() => validateStateDoc(doc),
        (e) => e.code === 'STORE_CORRUPT' && /\.sandboxId 无效/.test(e.message),
        `state validator rejects ${String(id)}`)
    }

    const statePath = path.join(h.dir, 'state.json')
    for (const id of ['   ', ' 3813653', '3813653 ', '0', '-7', '1.5', 'NaN', 'Infinity']) {
      const doc = structuredClone(base)
      doc.sandboxes[0].sandboxId = id
      await writeFile(statePath, JSON.stringify(doc))
      const beforeRead = await readFile(statePath)
      await assert.rejects(h.store.readState(),
        (e) => e.code === 'STORE_CORRUPT' && /\.sandboxId 无效/.test(e.message),
        `read rejects stored ${JSON.stringify(id)}`)
      assert.deepEqual(await readFile(statePath), beforeRead, 'invalid stored bytes are never trimmed or rewritten')
    }
  } finally {
    await h.cleanup()
  }
})
