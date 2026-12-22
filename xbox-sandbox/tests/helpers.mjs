// T107 real-store / real-handler harness. Everything is synthetic and lives
// under a fresh OS temp directory. No real ~/.dsh, gateway, or credential is used.
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createV2Store, initializeV2Store, emptyTemplatesDoc, emptyStateDoc } from '../store-v2.js'
import { createXboxRuntime } from '../runtime.js'

export const NOW = '2026-12-21T08:00:00.000Z'
export const TOKEN_A = '  SYNTH-T107-TOKEN-甲-ALPHA  '
export const TOKEN_B = 'SYNTH-T107-TOKEN-BETA-9e4c'
export const TOKEN_C = 'SYNTH-T107-TOKEN-丙-OMEGA-71aa'
export const CONFIG_A = Object.freeze({ name: 'Synthetic Alpha', env: 'test', token: TOKEN_A, id: 'SYN-APP-A', pin: 'SYN-PIN-A' })
export const CONFIG_B = Object.freeze({ name: 'Synthetic Beta', env: 'preview', token: TOKEN_B, id: 'SYN-APP-B', pin: 'SYN-PIN-B' })
export const CONFIG_C = Object.freeze({ name: 'Synthetic Gamma', env: 'production', token: TOKEN_C, id: 'SYN-APP-C', pin: 'SYN-PIN-C' })

export function emptyDocs() {
  return { templatesDoc: emptyTemplatesDoc(NOW), stateDoc: emptyStateDoc(NOW) }
}

export async function setupRuntime({ templatesDoc, stateDoc, fetchImpl, now = () => NOW } = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'shyj-t107-'))
  const docs = emptyDocs()
  await initializeV2Store({ rootDir: dir, templatesDoc: templatesDoc || docs.templatesDoc, stateDoc: stateDoc || docs.stateDoc })
  const store = createV2Store({ rootDir: dir, now })
  const calls = []
  let remoteCount = 0
  const defaultFetch = async (env, cfg, method, p, opts) => {
    calls.push({ env, cfg: { ...cfg }, method, p, body: opts?.body })
    if (method === 'POST' && p === '/sandbox') {
      remoteCount += 1
      return { ok: true, data: { sandboxId: `SYN-REMOTE-${remoteCount}` } }
    }
    if (p.endsWith('/status')) return { ok: true, data: { status: 'RUNNING' } }
    return { ok: true, data: {} }
  }
  const f = fetchImpl ? async (...args) => { calls.push({ env: args[0], cfg: { ...args[1] }, method: args[2], p: args[3], body: args[4]?.body }); return fetchImpl(...args) } : defaultFetch
  const runtime = createXboxRuntime(store, { fetchImpl: f, trace: () => {} })
  const call = async (name, body) => {
    const req = new Request('http://127.0.0.1/api/xbox-sandbox/' + name, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}),
    })
    const res = await runtime.handlers[name](req)
    const text = await res.text()
    return { status: res.status, data: JSON.parse(text), text }
  }
  return { dir, store, runtime, calls, call, cleanup: () => rm(dir, { recursive: true, force: true }) }
}

export async function saveTemplate(call, config = CONFIG_A, extra = {}) {
  const d = await call('templates', { op: 'save', template: { ...config }, ...extra })
  if (d.status !== 200) throw new Error(`saveTemplate failed ${d.status}: ${d.text}`)
  return d.data.templates.find((x) => x.templateId === d.data.template.templateId)
}
