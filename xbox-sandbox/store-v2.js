/**
 * v2 local state for xbox-sandbox.
 *
 * Two independent files are the source of truth:
 *   templates.json  — reusable, editable templates used only when creating a sandbox
 *   state.json      — sandbox metadata plus the sandbox-owned config snapshot
 *
 * This module deliberately has no gateway code. Every mutation rereads and
 * validates the file while holding an in-process queue and a cross-process
 * directory lock, then replaces the file atomically and fsyncs it.
 */
import { promises as fsp, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'

export const SCHEMA_VERSION = 2
export const CONFIG_FIELDS = Object.freeze(['name', 'env', 'token', 'id', 'pin'])
export const ENV_URLS = Object.freeze({
  test: 'http://xbox-gateway.jdtest.net',
  preview: 'http://xbox-gateway-preview.jd.com',
  production: 'http://xbox-gateway.jd.com',
})

export class StoreError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message)
    this.name = 'StoreError'
    this.status = status
    this.code = code
    this.extra = extra
  }
}

export function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export function isRevision(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

// Live gateway ids are positive decimal strings (numeric JSON is normalized at
// the create boundary). Pure positive digit strings are kept verbatim,
// including any leading zeros. Opaque legacy ids such as SYN-... remain valid,
// but whitespace and malformed numeric spellings are rejected without trimming.
export function isValidSandboxId(value) {
  if (typeof value !== 'string' || value.length === 0 || /\s/.test(value)) return false
  const first = value.charCodeAt(0)
  if (first >= 48 && first <= 57) {
    let hasNonZero = false
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i)
      if (code < 48 || code > 57) return false
      if (code !== 48) hasNonZero = true
    }
    return hasNonZero
  }
  // Reject numeric-looking spellings that are not positive decimal digits:
  // signs/decimals/exponents/hex, as well as NaN and Infinity (with any sign).
  if (/^[+-]?(?:\d|\.\d)/.test(value)) return false
  if (/^[+-]?(?:nan|infinity)$/i.test(value)) return false
  return true
}

export function defaultRootDir() {
  return path.join(os.homedir(), '.dsh', 'xbox', 'v2')
}

function corrupt(message) {
  return new StoreError(503, 'STORE_CORRUPT', message)
}

function notReady(message = '配置存储尚未初始化，请先执行离线迁移') {
  return new StoreError(503, 'STORE_NOT_READY', message)
}

function hasOnlyKeys(obj, keys) {
  const actual = Object.keys(obj).sort()
  const wanted = [...keys].sort()
  return actual.length === wanted.length && actual.every((k, i) => k === wanted[i])
}

export function cloneConfigFields(config) {
  const out = {}
  for (const field of CONFIG_FIELDS) out[field] = config[field]
  return out
}

function validateConfigShape(config, where) {
  if (!isPlainObject(config) || !hasOnlyKeys(config, CONFIG_FIELDS)) {
    throw corrupt(`${where} 的配置字段不完整或含未知字段`)
  }
  for (const field of CONFIG_FIELDS) {
    if (typeof config[field] !== 'string') throw corrupt(`${where}.${field} 必须是字符串`)
  }
  if (!Object.hasOwn(ENV_URLS, config.env)) throw corrupt(`${where}.env 不在允许的环境列表内`)
}

function validateTimestamp(value, where) {
  if (typeof value !== 'string' || value.length === 0) throw corrupt(`${where} 必须是非空时间字符串`)
}

export function validateTemplatesDoc(doc) {
  if (!isPlainObject(doc) || !hasOnlyKeys(doc, ['schemaVersion', 'revision', 'updatedAt', 'defaultTemplateId', 'templates'])) {
    throw corrupt('templates.json 顶层结构无效')
  }
  if (doc.schemaVersion !== SCHEMA_VERSION) throw corrupt('templates.json schemaVersion 不匹配')
  if (!isRevision(doc.revision)) throw corrupt('templates.json revision 无效')
  validateTimestamp(doc.updatedAt, 'templates.json updatedAt')
  if (typeof doc.defaultTemplateId !== 'string') throw corrupt('templates.json defaultTemplateId 必须是字符串')
  if (!Array.isArray(doc.templates)) throw corrupt('templates.json templates 必须是数组')
  const ids = new Set()
  for (let i = 0; i < doc.templates.length; i++) {
    const t = doc.templates[i]
    const where = `templates[${i}]`
    if (!isPlainObject(t) || !hasOnlyKeys(t, ['templateId', 'revision', 'name', 'env', 'token', 'id', 'pin'])) {
      throw corrupt(`${where} 结构无效`)
    }
    if (typeof t.templateId !== 'string' || t.templateId.length === 0) throw corrupt(`${where}.templateId 无效`)
    if (ids.has(t.templateId)) throw corrupt(`${where}.templateId 重复`)
    ids.add(t.templateId)
    if (!isRevision(t.revision) || t.revision < 1) throw corrupt(`${where}.revision 无效`)
    validateConfigShape({ name: t.name, env: t.env, token: t.token, id: t.id, pin: t.pin }, where)
  }
  if (doc.defaultTemplateId && !ids.has(doc.defaultTemplateId)) throw corrupt('默认模板不存在')
  return doc
}

function validateOrigin(origin, where) {
  if (!isPlainObject(origin)) throw corrupt(`${where} 必须是对象`)
  // It is history only. Never read credentials from it. Keep the shape bounded
  // and JSON-safe without treating its contents as runtime configuration.
  for (const [key, value] of Object.entries(origin)) {
    if (key === '__proto__' || key === 'prototype' || key === 'constructor') throw corrupt(`${where} 非法字段`)
    if (value !== null && !['string', 'number', 'boolean'].includes(typeof value)) {
      throw corrupt(`${where}.${key} 类型无效`)
    }
  }
}

export function validateStateDoc(doc) {
  if (!isPlainObject(doc) || !hasOnlyKeys(doc, ['schemaVersion', 'revision', 'updatedAt', 'sandboxes'])) {
    throw corrupt('state.json 顶层结构无效')
  }
  if (doc.schemaVersion !== SCHEMA_VERSION) throw corrupt('state.json schemaVersion 不匹配')
  if (!isRevision(doc.revision)) throw corrupt('state.json revision 无效')
  validateTimestamp(doc.updatedAt, 'state.json updatedAt')
  if (!Array.isArray(doc.sandboxes)) throw corrupt('state.json sandboxes 必须是数组')
  const sandboxIds = new Set()
  const configIds = new Set()
  for (let i = 0; i < doc.sandboxes.length; i++) {
    const r = doc.sandboxes[i]
    const where = `sandboxes[${i}]`
    if (!isPlainObject(r)) throw corrupt(`${where} 必须是对象`)
    const required = ['sandboxId', 'status', 'createdAt', 'updatedAt', 'configId', 'configRevision', 'config', 'configUpdatedAt', 'configOrigin']
    const allowed = [...required, 'configMissingReason']
    if (!Object.keys(r).every((k) => allowed.includes(k))) throw corrupt(`${where} 含未知字段`)
    for (const key of required) if (!Object.hasOwn(r, key)) throw corrupt(`${where}.${key} 缺失`)
    if (!isValidSandboxId(r.sandboxId)) throw corrupt(`${where}.sandboxId 无效`)
    if (sandboxIds.has(r.sandboxId)) throw corrupt(`${where}.sandboxId 重复`)
    sandboxIds.add(r.sandboxId)
    if (typeof r.status !== 'string' || r.status.length === 0) throw corrupt(`${where}.status 无效`)
    validateTimestamp(r.createdAt, `${where}.createdAt`)
    validateTimestamp(r.updatedAt, `${where}.updatedAt`)
    validateTimestamp(r.configUpdatedAt, `${where}.configUpdatedAt`)
    if (typeof r.configId !== 'string' || r.configId.length === 0) throw corrupt(`${where}.configId 无效`)
    if (configIds.has(r.configId)) throw corrupt(`${where}.configId 重复`)
    configIds.add(r.configId)
    if (!isRevision(r.configRevision)) throw corrupt(`${where}.configRevision 无效`)
    validateOrigin(r.configOrigin, `${where}.configOrigin`)
    if (r.config === null) {
      if (r.configRevision !== 0) throw corrupt(`${where} 配置为空时 revision 必须为 0`)
      if (Object.hasOwn(r, 'configMissingReason') && (typeof r.configMissingReason !== 'string' || r.configMissingReason.length === 0)) {
        throw corrupt(`${where}.configMissingReason 无效`)
      }
    } else {
      if (Object.hasOwn(r, 'configMissingReason')) throw corrupt(`${where} 有配置时不能带 configMissingReason`)
      if (r.configRevision < 1) throw corrupt(`${where} 有配置时 revision 必须大于 0`)
      validateConfigShape(r.config, `${where}.config`)
    }
  }
  return doc
}

export function emptyTemplatesDoc(now) {
  return { schemaVersion: SCHEMA_VERSION, revision: 0, updatedAt: now, defaultTemplateId: '', templates: [] }
}

export function emptyStateDoc(now) {
  return { schemaVersion: SCHEMA_VERSION, revision: 0, updatedAt: now, sandboxes: [] }
}

export async function atomicWriteJson(file, value, { fs = fsp, uid = randomUUID } = {}) {
  const dir = path.dirname(file)
  await fs.mkdir(dir, { recursive: true, mode: 0o700 })
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${uid()}.tmp`)
  let handle = null
  let renamed = false
  try {
    handle = await fs.open(tmp, 'wx', 0o600)
    await handle.writeFile(JSON.stringify(value, null, 2) + '\n', 'utf8')
    await handle.sync()
    await handle.close()
    handle = null
    await fs.chmod(tmp, 0o600)
    await fs.rename(tmp, file)
    renamed = true
    try {
      const dh = await fs.open(dir, 'r')
      try { await dh.sync() } finally { await dh.close() }
    } catch {
      // Some filesystems do not support fsync on directories. The file itself
      // was already fsynced before the atomic rename.
    }
  } finally {
    if (handle) { try { await handle.close() } catch {} }
    if (!renamed) { try { await fsp.unlink(tmp) } catch {} }
  }
}

/**
 * Create both v2 files for a brand-new/migrated store. Refuses to overwrite an
 * existing store. The two-file format cannot be transactionally created in a
 * single rename, so a normal error cleans up a file created by this call; an
 * actual process crash between renames is detected as STORE_NOT_READY.
 */
export async function initializeV2Store({ rootDir, templatesDoc, stateDoc, atomicWriter = atomicWriteJson }) {
  if (typeof rootDir !== 'string' || rootDir.length === 0) throw new Error('rootDir is required')
  validateTemplatesDoc(templatesDoc)
  validateStateDoc(stateDoc)
  const templatesPath = path.join(rootDir, 'templates.json')
  const statePath = path.join(rootDir, 'state.json')
  for (const p of [templatesPath, statePath]) {
    try { await fsp.access(p); throw new StoreError(409, 'STORE_EXISTS', 'v2 配置存储已存在，拒绝覆盖') } catch (e) {
      if (e instanceof StoreError) throw e
      if (e?.code !== 'ENOENT') throw e
    }
  }
  await fsp.mkdir(rootDir, { recursive: true, mode: 0o700 })
  await fsp.chmod(rootDir, 0o700)
  let wroteTemplates = false
  try {
    await atomicWriter(templatesPath, templatesDoc)
    wroteTemplates = true
    await atomicWriter(statePath, stateDoc)
  } catch (e) {
    if (wroteTemplates) { try { await fsp.unlink(templatesPath) } catch {} }
    throw e
  }
  return { templatesPath, statePath }
}

const localQueues = new Map()
async function withLocalMutex(key, fn) {
  const prev = localQueues.get(key) || Promise.resolve()
  let release
  const turn = new Promise((resolve) => { release = resolve })
  const tail = prev.then(() => turn)
  localQueues.set(key, tail)
  await prev.catch(() => {})
  try { return await fn() } finally {
    release()
    if (localQueues.get(key) === tail) localQueues.delete(key)
  }
}

function pidAlive(pid) {
  try { process.kill(pid, 0); return true } catch (e) { return e?.code === 'EPERM' }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function acquireDiskLock(locksDir, lockDir, { timeoutMs, retryMs, nonce, staleMs }) {
  await fsp.mkdir(locksDir, { recursive: true, mode: 0o700 })
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      await fsp.mkdir(lockDir, { mode: 0o700 })
      const ownerPath = path.join(lockDir, 'owner.json')
      try {
        const h = await fsp.open(ownerPath, 'wx', 0o600)
        try {
          await h.writeFile(JSON.stringify({ pid: process.pid, hostname: os.hostname(), nonce, at: new Date().toISOString() }), 'utf8')
          await h.sync()
        } finally { await h.close() }
      } catch (e) {
        try { await fsp.rm(lockDir, { recursive: true, force: true }) } catch {}
        throw e
      }
      return { lockDir, ownerPath, nonce }
    } catch (e) {
      if (e?.code !== 'EEXIST') throw e
    }

    let stale = false
    try {
      const raw = await fsp.readFile(path.join(lockDir, 'owner.json'), 'utf8')
      const owner = JSON.parse(raw)
      if (owner?.hostname === os.hostname() && Number.isSafeInteger(owner?.pid) && owner.pid > 0 && !pidAlive(owner.pid)) stale = true
    } catch {
      try {
        const st = await fsp.stat(lockDir)
        if (Date.now() - st.mtimeMs > staleMs) stale = true
      } catch {}
    }
    if (stale) {
      // Only remove a lock whose owner was positively identified as dead, or
      // an ownerless directory older than staleMs. Never take over a live pid.
      try { await fsp.rm(lockDir, { recursive: true, force: true }) } catch {}
      continue
    }
    if (Date.now() >= deadline) {
      throw new StoreError(503, 'STORE_BUSY', '配置存储正在被另一请求修改，请稍后重试')
    }
    await sleep(Math.min(retryMs, Math.max(1, deadline - Date.now())))
  }
}

async function releaseDiskLock(lock) {
  try {
    const raw = await fsp.readFile(lock.ownerPath, 'utf8')
    const owner = JSON.parse(raw)
    if (owner?.nonce !== lock.nonce) return
    await fsp.unlink(lock.ownerPath)
    await fsp.rmdir(lock.lockDir)
  } catch {
    // Finally cleanup is best-effort; never remove a lock we did not prove is ours.
  }
}

/**
 * Exclusive lease over the same two cross-process lock directories that
 * createV2Store uses for templates.json and state.json. A migration holds
 * both from before it inspects/backs up/writes until it has fully finished.
 *
 * timeoutMs defaults to the store's retry window. Callers that must not wait
 * (the offline migration) pass 0: contention throws StoreError 503 STORE_BUSY
 * immediately, without starting any operation. Release is idempotent and
 * only removes lock directories whose owner nonce is still ours.
 */
export async function acquireV2WriteLease({
  rootDir = defaultRootDir(),
  timeoutMs = 5000,
  retryMs = 20,
  staleLockMs = 30000,
} = {}) {
  const locksDir = path.join(rootDir, 'locks')
  // The migration can be the first writer to create this root. Do not let the
  // recursive mkdir leave a default-umask 0755 v2 directory behind while the
  // lock and later state live beneath it. Existing store roots are already 0700.
  await fsp.mkdir(rootDir, { recursive: true, mode: 0o700 })
  const locks = []
  try {
    for (const kind of ['templates', 'state']) {
      locks.push(await acquireDiskLock(locksDir, path.join(locksDir, `${kind}.lock`), {
        timeoutMs, retryMs, nonce: randomUUID(), staleMs: staleLockMs,
      }))
    }
  } catch (e) {
    for (const lock of locks.reverse()) await releaseDiskLock(lock)
    throw e
  }
  let released = false
  return async function releaseV2WriteLease() {
    if (released) return
    released = true
    // Reverse order of acquisition. Release is best-effort and nonce-checked.
    for (const lock of locks.reverse()) await releaseDiskLock(lock)
  }
}

export function createV2Store({
  rootDir = defaultRootDir(),
  now = () => new Date().toISOString(),
  randomId = randomUUID,
  atomicWriter = atomicWriteJson,
  lockTimeoutMs = 5000,
  lockRetryMs = 20,
  staleLockMs = 30000,
} = {}) {
  const templatesPath = path.join(rootDir, 'templates.json')
  const statePath = path.join(rootDir, 'state.json')
  const locksDir = path.join(rootDir, 'locks')

  async function readDoc(file, validate) {
    let raw
    try { raw = await fsp.readFile(file, 'utf8') } catch (e) {
      if (e?.code === 'ENOENT') throw notReady()
      throw e
    }
    let doc
    try { doc = JSON.parse(raw) } catch { throw corrupt(`${path.basename(file)} 不是合法 JSON`) }
    return validate(doc)
  }

  async function mutate(kind, fn) {
    const file = kind === 'templates' ? templatesPath : statePath
    const validate = kind === 'templates' ? validateTemplatesDoc : validateStateDoc
    return withLocalMutex(rootDir + ':' + kind, async () => {
      // Missing v2 files must fail closed without creating v2 directories in a
      // real home. An initialized store always has both files.
      try { await fsp.access(file) } catch (e) { if (e?.code === 'ENOENT') throw notReady(); throw e }
      const lock = await acquireDiskLock(locksDir, path.join(locksDir, `${kind}.lock`), {
        timeoutMs: lockTimeoutMs, retryMs: lockRetryMs, nonce: randomUUID(), staleMs: staleLockMs,
      })
      try {
        // Strict reread INSIDE both locks. No network call is allowed here.
        const current = await readDoc(file, validate)
        const draft = structuredClone(current)
        const outcome = await fn(draft)
        if (!outcome || typeof outcome !== 'object' || typeof outcome.changed !== 'boolean') {
          throw new Error('store mutation callback must return { changed, value }')
        }
        if (!outcome.changed) return outcome.value
        draft.revision = current.revision + 1
        draft.updatedAt = now()
        validate(draft)
        await atomicWriter(file, draft)
        return outcome.value
      } finally {
        await releaseDiskLock(lock)
      }
    })
  }

  function snapshotFromDoc(doc, sandboxId) {
    if (typeof sandboxId !== 'string' || sandboxId.length === 0) {
      throw new StoreError(400, 'INVALID_SANDBOX_ID', 'sandboxId 必须是非空字符串')
    }
    const rec = doc.sandboxes.find((x) => x.sandboxId === sandboxId)
    if (!rec) throw new StoreError(410, 'SANDBOX_GONE', '沙箱记录已不存在，请刷新列表')
    if (rec.config === null) {
      throw new StoreError(409, 'CONFIG_MISSING', '该沙箱没有独立配置，请显式采用模板或清除记录', {
        configId: rec.configId, configRevision: rec.configRevision,
      })
    }
    if (rec.config.token.trim().length === 0) {
      throw new StoreError(400, 'TOKEN_MISSING', '该沙箱的配置缺少可用 token，请单独编辑它', {
        configId: rec.configId, configRevision: rec.configRevision,
      })
    }
    return structuredClone(rec)
  }

  return {
    rootDir, templatesPath, statePath, locksDir, now, randomId,
    async readTemplates() { return structuredClone(await readDoc(templatesPath, validateTemplatesDoc)) },
    async readState() { return structuredClone(await readDoc(statePath, validateStateDoc)) },
    mutateTemplates: (fn) => mutate('templates', fn),
    mutateState: (fn) => mutate('state', fn),
    async readSnapshot(sandboxId) {
      return snapshotFromDoc(await readDoc(statePath, validateStateDoc), sandboxId)
    },
    readSnapshotSync(sandboxId) {
      let raw
      try { raw = readFileSync(statePath, 'utf8') } catch (e) {
        if (e?.code === 'ENOENT') throw notReady()
        throw e
      }
      let doc
      try { doc = JSON.parse(raw) } catch { throw corrupt('state.json 不是合法 JSON') }
      validateStateDoc(doc)
      return snapshotFromDoc(doc, sandboxId)
    },
    async readConfigForEdit(sandboxId) {
      if (typeof sandboxId !== 'string' || sandboxId.length === 0) {
        throw new StoreError(400, 'INVALID_SANDBOX_ID', 'sandboxId 必须是非空字符串')
      }
      const doc = await readDoc(statePath, validateStateDoc)
      const rec = doc.sandboxes.find((x) => x.sandboxId === sandboxId)
      if (!rec) throw new StoreError(410, 'SANDBOX_GONE', '沙箱记录已不存在，请刷新列表')
      if (rec.config === null) {
        throw new StoreError(409, 'CONFIG_MISSING', '该沙箱没有独立配置，请显式采用模板或清除记录', {
          configId: rec.configId, configRevision: rec.configRevision,
        })
      }
      return structuredClone(rec)
    },
  }
}
