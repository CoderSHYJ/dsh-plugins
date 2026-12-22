// T107-02 real Request/Response handlers over a temporary v2 store. Gateway
// access is always an injected synthetic function; no network is used.
import test from 'node:test'
import assert from 'node:assert/strict'
import { chmod, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { emptyStateDoc } from '../store-v2.js'
import {
  setupRuntime, saveTemplate, emptyDocs, NOW,
  CONFIG_A, CONFIG_B, CONFIG_C, TOKEN_A, TOKEN_B, TOKEN_C,
} from './helpers.mjs'

test('T107 templates: required raw token, mask/blank preservation, no-op revision, stale delete', async () => {
  const h = await setupRuntime()
  try {
    for (const token of ['', '   ', '****MASKED-SYNTH', '••••MASKED-SYNTH']) {
      const r = await h.call('templates', { op: 'save', template: { ...CONFIG_A, token } })
      assert.equal(r.status, 400)
      assert.equal(r.text.includes('MASKED-SYNTH'), false)
    }
    assert.equal((await h.store.readTemplates()).templates.length, 0)

    let r = await h.call('templates', { op: 'save', template: { ...CONFIG_A } })
    assert.equal(r.status, 200); assert.equal(r.data.created, true)
    const tid = r.data.template.templateId
    assert.ok(tid)
    assert.equal(r.data.template.token.includes(TOKEN_A.trim()), false, 'save response must mask token')
    assert.equal(r.data.templates.length, 1)
    assert.equal(r.text.includes(TOKEN_A), false)
    assert.equal((await h.store.readTemplates()).templates[0].token, TOKEN_A)

    r = await h.call('templates', {})
    assert.equal(r.status, 200); assert.equal(r.text.includes(TOKEN_A), false)
    assert.equal(r.data.templates[0].token.startsWith('****'), true)
    assert.equal(r.data.templates[0].revision, 1)

    // Only the explicitly selected template returns its complete raw value.
    r = await h.call('templates', { op: 'read', templateId: tid })
    assert.equal(r.status, 200); assert.equal(r.data.template.token, TOKEN_A)
    assert.equal(JSON.stringify(r.data).includes(tid), true)
    r = await h.call('templates', { op: 'read', templateId: 'missing-template' })
    assert.equal(r.status, 404)

    // Mask and blank both mean "keep existing raw token", including whitespace/unicode.
    r = await h.call('templates', { op: 'save', templateId: tid, expectedTemplateRevision: 1, template: { ...CONFIG_A, name: 'Alpha renamed', token: '****' + TOKEN_A.slice(-4) } })
    assert.equal(r.status, 200); assert.equal(r.data.template.revision, 2)
    assert.equal(r.text.includes(TOKEN_A), false)
    assert.equal((await h.store.readTemplates()).templates[0].token, TOKEN_A)
    assert.equal((await h.store.readTemplates()).templates[0].name, 'Alpha renamed')

    // A byte-for-byte no-op with blank token does not bump the revision.
    const before = await h.store.readTemplates()
    r = await h.call('templates', { op: 'save', templateId: tid, expectedTemplateRevision: 2, template: { ...CONFIG_A, name: 'Alpha renamed', token: '' } })
    assert.equal(r.status, 200); assert.equal(r.data.template.revision, 2)
    assert.equal((await h.store.readTemplates()).revision, before.revision)
    assert.equal((await h.store.readTemplates()).updatedAt, before.updatedAt)

    // Missing and wrong revisions never implicitly create or overwrite.
    r = await h.call('templates', { op: 'save', templateId: tid, template: { ...CONFIG_A } })
    assert.equal(r.status, 428); assert.equal(r.data.code, 'PRECONDITION_REQUIRED')
    r = await h.call('templates', { op: 'save', templateId: tid, expectedTemplateRevision: 1, template: { ...CONFIG_A, name: 'Stale overwrite' } })
    assert.equal(r.status, 409); assert.equal(r.data.currentRevision, 2)
    assert.equal((await h.store.readTemplates()).templates[0].name, 'Alpha renamed')
    r = await h.call('templates', { op: 'delete', templateId: tid, expectedTemplateRevision: 1 })
    assert.equal(r.status, 409); assert.equal((await h.store.readTemplates()).templates.length, 1)

    // Legacy shared-profile fields and unknown config fields are rejected.
    r = await h.call('templates', { op: 'save', profileId: tid, template: { ...CONFIG_A } })
    assert.equal(r.status, 400); assert.equal(r.data.code, 'PROFILE_ID_REMOVED')
    r = await h.call('templates', { op: 'save', template: { ...CONFIG_A, extra: 'no' } })
    assert.equal(r.status, 400)

    // Delete is a real CAS and deleting the default picks no deleted identity.
    r = await h.call('templates', { op: 'save', template: { ...CONFIG_B } })
    const tidB = r.data.template.templateId
    r = await h.call('templates', { op: 'delete', templateId: tid, expectedTemplateRevision: 2 })
    assert.equal(r.status, 200); assert.equal(r.data.defaultTemplateId, tidB); assert.equal(r.data.templates.length, 1)
    r = await h.call('templates', { op: 'delete', templateId: tidB, expectedTemplateRevision: 1 })
    assert.equal(r.status, 200); assert.equal(r.data.defaultTemplateId, ''); assert.equal(r.data.templates.length, 0)
  } finally { await h.cleanup() }
})

test('T107 create copies template before gateway I/O; per-sandbox edits stay isolated and CAS-guarded', async () => {
  const h = await setupRuntime()
  try {
    const tA = await saveTemplate(h.call, CONFIG_A)
    const tB = await saveTemplate(h.call, CONFIG_B)
    let r = await h.call('create', { templateId: tA.templateId })
    assert.equal(r.status, 200)
    const sidA = r.data.sandbox.sandboxId
    assert.equal(r.data.sandbox.configName, CONFIG_A.name)
    assert.equal(r.data.sandbox.configEnv, CONFIG_A.env)
    assert.equal(r.data.sandbox.configState, 'ready')
    assert.equal(r.data.sandbox.configRevision, 1)
    assert.equal('config' in r.data.sandbox, false)
    assert.equal(r.text.includes(TOKEN_A), false)
    assert.equal(h.calls[0].method, 'POST'); assert.equal(h.calls[0].p, '/sandbox')
    assert.equal(h.calls[0].cfg.token, TOKEN_A); assert.equal(h.calls[0].cfg.id, CONFIG_A.id); assert.equal(h.calls[0].cfg.pin, CONFIG_A.pin)
    assert.equal(h.calls[0].env, CONFIG_A.env)

    r = await h.call('create', { templateId: tB.templateId })
    const sidB = r.data.sandbox.sandboxId
    assert.equal(r.data.sandbox.configName, CONFIG_B.name)

    let state = await h.store.readState()
    const recA = state.sandboxes.find((x) => x.sandboxId === sidA)
    const recB = state.sandboxes.find((x) => x.sandboxId === sidB)
    assert.equal(recA.config.token, TOKEN_A); assert.equal(recB.config.token, TOKEN_B)
    assert.notEqual(recA.configId, recB.configId)
    assert.equal(recA.configOrigin.kind, 'template-copy'); assert.equal(recA.configOrigin.templateId, tA.templateId); assert.equal(recA.configOrigin.templateRevision, 1)

    // Editing the source template (including its name, env and token) does not mutate copies.
    r = await h.call('templates', { op: 'save', templateId: tA.templateId, expectedTemplateRevision: 1, template: { ...CONFIG_C, name: 'Source changed' } })
    assert.equal(r.status, 200)
    state = await h.store.readState()
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidA).config.token, TOKEN_A)
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidA).config.name, CONFIG_A.name)
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidB).config.token, TOKEN_B)

    // The list exposes labels/state and version metadata, never the config object or token.
    r = await h.call('sandboxes', {})
    assert.equal(r.status, 200)
    assert.equal(r.text.includes(TOKEN_A), false); assert.equal(r.text.includes(TOKEN_B), false)
    const pubA = r.data.sandboxes.find((x) => x.sandboxId === sidA)
    assert.equal(pubA.configName, CONFIG_A.name); assert.equal(pubA.configEnv, CONFIG_A.env); assert.equal(pubA.configState, 'ready')
    assert.equal('config' in pubA, false); assert.ok(pubA.configId)

    r = await h.call('sandbox-config', { op: 'read', sandboxId: sidA })
    assert.equal(r.status, 200); assert.equal(r.data.config.token, TOKEN_A)
    r = await h.call('sandbox-config', { op: 'read', sandboxId: sidB })
    assert.equal(r.data.config.token, TOKEN_B)

    // Blank token keeps exact old value; revision advances only on a real change.
    r = await h.call('sandbox-config', { op: 'save', sandboxId: sidA, configId: recA.configId, expectedConfigRevision: 1, config: { ...CONFIG_A, name: 'Only A renamed', token: '' } })
    assert.equal(r.status, 200); assert.equal(r.data.configRevision, 2)
    assert.equal(r.text.includes(TOKEN_A), false)
    state = await h.store.readState()
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidA).config.token, TOKEN_A)
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidA).config.name, 'Only A renamed')
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidB).config.token, TOKEN_B)
    const secondBefore = await h.store.readState()
    r = await h.call('sandbox-config', { op: 'save', sandboxId: sidA, configId: recA.configId, expectedConfigRevision: 2, config: { ...CONFIG_A, name: 'Only A renamed', token: '****' + TOKEN_A.slice(-4) } })
    assert.equal(r.status, 200); assert.equal(r.data.changed, false)
    assert.equal((await h.store.readState()).revision, secondBefore.revision)

    // Stale revision and stale configId both 409 with only comparison metadata.
    r = await h.call('sandbox-config', { op: 'save', sandboxId: sidA, configId: recA.configId, expectedConfigRevision: 1, config: { ...CONFIG_C, name: 'Stale', token: TOKEN_C } })
    assert.equal(r.status, 409)
    assert.equal(r.text.includes(TOKEN_A), false); assert.equal(r.text.includes(TOKEN_C), false)
    assert.equal(r.data.currentConfigRevision, 2)
    r = await h.call('sandbox-config', { op: 'save', sandboxId: sidA, configId: 'no-longer-same', expectedConfigRevision: 2, config: { ...CONFIG_C, name: 'Stale id', token: TOKEN_C } })
    assert.equal(r.status, 409)
    state = await h.store.readState()
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidA).config.name, 'Only A renamed')

    // Current edit writes the new raw value only to A.
    r = await h.call('sandbox-config', { op: 'save', sandboxId: sidA, configId: recA.configId, expectedConfigRevision: 2, config: { ...CONFIG_C, name: 'Own A', token: TOKEN_C } })
    assert.equal(r.status, 200); assert.equal(r.data.configRevision, 3)
    assert.equal(r.text.includes(TOKEN_C), false)
    state = await h.store.readState()
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidA).config.token, TOKEN_C)
    assert.equal(state.sandboxes.find((x) => x.sandboxId === sidB).config.token, TOKEN_B)

    // Explicit default and explicit selection both work; no template => no gateway call.
    r = await h.call('create', {})
    assert.equal(r.status, 200); assert.equal(r.data.sandbox.configName, 'Source changed')
    const beforeCalls = h.calls.length
    r = await h.call('create', { templateId: 'missing-template' })
    assert.equal(r.status, 404); assert.equal(h.calls.length, beforeCalls)
  } finally { await h.cleanup() }
})

test('T107 lifecycle: in-flight status cannot resurrect a locally cleared sandbox; no remote DELETE on clear', async () => {
  let releaseStatus
  const h = await setupRuntime({ fetchImpl: async (env, cfg, method, p) => {
    if (method === 'POST' && p === '/sandbox') return { ok: true, data: { sandboxId: 'SYN-CONCURRENT-1' } }
    if (p.endsWith('/status')) return await new Promise((resolve) => { releaseStatus = resolve })
    return { ok: true, data: {} }
  } })
  try {
    const t = await saveTemplate(h.call, CONFIG_A)
    let r = await h.call('create', { templateId: t.templateId })
    const sid = r.data.sandbox.sandboxId
    const rec = (await h.store.readState()).sandboxes[0]

    r = await h.call('clear', { sandboxId: sid, configId: rec.configId, expectedConfigRevision: 0 })
    assert.equal(r.status, 409)
    assert.equal((await h.store.readState()).sandboxes.length, 1)
    r = await h.call('clear', { sandboxId: sid, configId: 'old-config', expectedConfigRevision: 1 })
    assert.equal(r.status, 409)
    assert.equal((await h.store.readState()).sandboxes.length, 1)

    const pending = h.call('status', { sandboxId: sid })
    for (let i = 0; i < 100 && !releaseStatus; i++) await new Promise((resolve) => setImmediate(resolve))
    assert.equal(typeof releaseStatus, 'function')
    assert.equal(h.calls.some((c) => c.method === 'GET' && c.p === `/sandbox/${sid}/status`), true)

    r = await h.call('clear', { sandboxId: sid, configId: rec.configId, expectedConfigRevision: 1 })
    assert.equal(r.status, 200); assert.equal(r.data.cleared, true)
    assert.equal((await h.store.readState()).sandboxes.length, 0)
    assert.equal(h.calls.some((c) => c.method === 'DELETE'), false, 'clear must never delete the remote sandbox')

    releaseStatus({ ok: true, data: { status: 'RUNNING' } })
    const late = await pending
    assert.equal(late.status, 200); assert.equal(late.data.stale, true)
    assert.equal(late.text.includes(TOKEN_A), false)
    assert.equal((await h.store.readState()).sandboxes.length, 0, 'late status response must not upsert')

    const callsBefore = h.calls.length
    r = await h.call('status', { sandboxId: sid })
    assert.equal(r.status, 410); assert.equal(r.data.code, 'SANDBOX_GONE')
    assert.equal(h.calls.length, callsBefore, 'a cleared owner cannot fall back to any credential or gateway')
  } finally { await h.cleanup() }
})

test('T107 create reports an honest remote/local split when persistence fails', async () => {
  const h = await setupRuntime({ fetchImpl: async (env, cfg, method, p) => {
    if (method === 'POST' && p === '/sandbox') return { ok: true, data: { sandboxId: 'SYN-REMOTE-PERSIST-FAIL' } }
    return { ok: true, data: {} }
  } })
  try {
    const t = await saveTemplate(h.call, CONFIG_A)
    await mkdir(h.store.locksDir, { recursive: true, mode: 0o700 })
    await chmod(h.dir, 0o500)
    let r
    try { r = await h.call('create', { templateId: t.templateId }) } finally { await chmod(h.dir, 0o700) }
    assert.equal(r.status, 503)
    assert.equal(r.data.code, 'REMOTE_NOT_PERSISTED')
    assert.equal(r.data.remoteCreated, true)
    assert.equal(r.data.remoteSandboxId, 'SYN-REMOTE-PERSIST-FAIL')
    assert.equal(r.text.includes('SYN-REMOTE-PERSIST-FAIL'), true)
    assert.equal(r.text.includes(TOKEN_A), false)
    assert.equal((await h.store.readState()).sandboxes.length, 0)
    assert.equal(h.calls.filter((c) => c.method === 'POST' && c.p === '/sandbox').length, 1, 'no retry/fallback create is allowed')
  } finally { await chmod(h.dir, 0o700).catch(() => {}); await h.cleanup() }
})

test('T107 missing snapshot is explicit; adopt-template is CAS at revision 0 and remains a separate copy', async () => {
  const now = NOW
  const doc = emptyStateDoc(now)
  doc.revision = 1
  doc.sandboxes.push({
    sandboxId: 'SYN-UNBOUND-1', status: 'RUNNING', createdAt: now, updatedAt: now,
    configId: 'SYN-EMPTY-CONFIG-ID', configRevision: 0, config: null,
    configUpdatedAt: now, configMissingReason: 'deleted',
    configOrigin: { kind: 'legacy-unresolved', legacyProfileRef: '', reason: 'deleted' },
  })
  const h = await setupRuntime({ stateDoc: doc })
  try {
    let r = await h.call('sandbox-config', { op: 'edit', sandboxId: 'SYN-UNBOUND-1' })
    assert.equal(r.status, 409); assert.equal(r.data.code, 'CONFIG_MISSING')
    assert.equal(r.data.configId, 'SYN-EMPTY-CONFIG-ID'); assert.equal(r.data.configRevision, 0)
    r = await h.call('sandbox-config', { op: 'read', sandboxId: 'SYN-UNBOUND-1' })
    assert.equal(r.status, 409)
    r = await h.call('status', { sandboxId: 'SYN-UNBOUND-1' })
    assert.equal(r.status, 409); assert.equal(h.calls.length, 0, 'no default or deleted profile can be used as fallback')

    r = await h.call('templates', { op: 'save', template: { ...CONFIG_A } })
    const t = r.data.template.templateId
    r = await h.call('sandbox-config', { op: 'adopt-template', sandboxId: 'SYN-UNBOUND-1', configId: 'wrong', expectedConfigRevision: 0, templateId: t })
    assert.equal(r.status, 409)
    assert.equal((await h.store.readState()).sandboxes[0].config, null)
    r = await h.call('sandbox-config', { op: 'adopt-template', sandboxId: 'SYN-UNBOUND-1', configId: 'SYN-EMPTY-CONFIG-ID', expectedConfigRevision: 5, templateId: t })
    assert.equal(r.status, 409)
    assert.equal((await h.store.readState()).sandboxes[0].config, null)

    r = await h.call('sandbox-config', { op: 'adopt-template', sandboxId: 'SYN-UNBOUND-1', configId: 'SYN-EMPTY-CONFIG-ID', expectedConfigRevision: 0, templateId: t })
    assert.equal(r.status, 200); assert.equal(r.data.configRevision, 1); assert.equal(r.data.configState, 'ready')
    assert.equal(r.text.includes(TOKEN_A), false)
    let rec = (await h.store.readState()).sandboxes[0]
    assert.equal(rec.config.token, TOKEN_A); assert.equal(Object.hasOwn(rec, 'configMissingReason'), false)
    assert.equal(rec.configOrigin.kind, 'adopt-template'); assert.equal(rec.configOrigin.via, 'explicit')
    assert.equal(rec.configOrigin.templateId, t); assert.equal(rec.configOrigin.templateRevision, 1)

    r = await h.call('templates', { op: 'delete', templateId: t, expectedTemplateRevision: 1 })
    assert.equal(r.status, 200)
    assert.equal((await h.store.readState()).sandboxes[0].config.token, TOKEN_A)
    r = await h.call('templates', { op: 'save', template: { ...CONFIG_B } })
    const t2 = r.data.template.templateId
    r = await h.call('sandbox-config', { op: 'adopt-template', sandboxId: 'SYN-UNBOUND-1', configId: rec.configId, expectedConfigRevision: 0, templateId: t2 })
    assert.equal(r.status, 409, 'adopt only applies to a null snapshot; it cannot overwrite an existing one')
    assert.equal((await h.store.readState()).sandboxes[0].config.token, TOKEN_A)
  } finally { await h.cleanup() }
})
