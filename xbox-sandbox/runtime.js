/**
 * HTTP / AI shared runtime for xbox-sandbox v2.
 *
 * All credential resolution is by the sandbox's own immutable-at-capture
 * snapshot. Gateway calls happen outside storage locks; only the post-call
 * metadata patch enters a transaction and it is conditional on configId.
 */
import {
  StoreError, ENV_URLS, CONFIG_FIELDS, cloneConfigFields, isPlainObject, isRevision, isValidSandboxId,
} from './store-v2.js'

export const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

const tokenSegmenter = typeof Intl?.Segmenter === 'function'
  ? new Intl.Segmenter('und', { granularity: 'grapheme' })
  : null

function tokenGraphemes(value) {
  if (tokenSegmenter) return Array.from(tokenSegmenter.segment(value), ({ segment }) => segment)
  return Array.from(value)
}

/**
 * Public token mask. Length is counted after trimming, in grapheme clusters so
 * emoji, combining marks and ZWJ sequences are never cut mid-cluster.
 *
 * - empty token -> empty mask (no token to hide)
 * - 1..4 graphemes (or whitespace only) -> fixed full mask
 * - 5..8 -> hide at least half, showing at most 2..3 suffix graphemes
 * - 9+ -> conventional trailing four graphemes
 *
 * A token beginning with "****" must not accidentally mask to itself, so for
 * values longer than four graphemes the suffix is shortened if needed.
 */
export function maskToken(token) {
  if (typeof token !== 'string' || token.length === 0) return ''
  const trimmed = token.trim()
  if (trimmed.length === 0) return '****'
  const graphemes = tokenGraphemes(trimmed)
  const length = graphemes.length
  // The full mask itself must not become an accidental identity mask for the
  // literal token "****"; use the alternative four-glyph full mask in that
  // one unavoidable-looking case. Every other 1..4 token gets the exact "****".
  if (length <= 4) return trimmed === '****' ? '••••' : '****'
  let visible = Math.min(4, Math.floor((length - 1) / 2))
  let masked = '****' + graphemes.slice(length - visible).join('')
  while (masked === trimmed && visible > 0) {
    visible -= 1
    masked = '****' + graphemes.slice(length - visible).join('')
  }
  return masked
}

export function safeError(e, trace = () => {}) {
  if (e instanceof StoreError) {
    return { status: e.status, body: { ok: false, code: e.code, message: e.message, ...e.extra } }
  }
  trace('handler internal error:', e?.name || 'Error', e?.code || '')
  return { status: 500, body: { ok: false, code: 'INTERNAL_ERROR', message: '本地操作失败，请查看服务端日志' } }
}

const bad = (message, code = 'INVALID_REQUEST', status = 400) => new StoreError(status, code, message)
const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const nonEmptyString = (v) => typeof v === 'string' && v.length > 0

function requireObject(value, what = '请求体') {
  if (!isPlainObject(value)) throw bad(`${what}必须是 JSON 对象`)
  return value
}

function requireString(obj, key) {
  if (typeof obj?.[key] !== 'string' || obj[key].length === 0) {
    throw bad(`${key} 必须是非空字符串`)
  }
  return obj[key]
}

function requireExpected(obj, key) {
  if (!hasOwn(obj, key)) throw new StoreError(428, 'PRECONDITION_REQUIRED', `缺少 ${key}，请刷新后重试`)
  if (!isRevision(obj[key])) throw bad(`${key} 必须是非负安全整数`)
  return obj[key]
}

function assertNoLegacyProfileId(obj, label = '请求') {
  if (obj && hasOwn(obj, 'profileId')) {
    throw bad(`${label} 不再接受 profileId；旧共享重绑语义已移除`, 'PROFILE_ID_REMOVED')
  }
}

function parseConfigInput(raw) {
  if (!isPlainObject(raw)) throw bad('config 必须是对象')
  for (const key of Object.keys(raw)) {
    if (!CONFIG_FIELDS.includes(key)) throw bad(`config 含未知字段：${key}`, 'UNKNOWN_CONFIG_FIELD')
  }
  for (const field of CONFIG_FIELDS) {
    if (!hasOwn(raw, field) || typeof raw[field] !== 'string') {
      throw bad(`config.${field} 必须是字符串`)
    }
  }
  if (!Object.hasOwn(ENV_URLS, raw.env)) throw bad('config.env 不在允许的环境列表内')
  return cloneConfigFields(raw)
}

const isMaskOrBlank = (token) => token.trim().length === 0 || /^(?:\*\*\*\*|••••)/.test(token)
const usable = (config) => typeof config?.token === 'string' && config.token.trim().length > 0

function mergeEditableConfig(input, oldConfig, fallbackName) {
  let token = input.token
  if (isMaskOrBlank(token)) {
    if (!oldConfig) {
      if (/^(?:\*\*\*\*|••••)/.test(token)) throw bad('新配置必须填写真实 token，不能提交打码值', 'TOKEN_MASKED')
      throw bad('新配置必须填写 token', 'TOKEN_REQUIRED')
    }
    token = oldConfig.token
  }
  return {
    name: input.name.trim() || oldConfig?.name || fallbackName,
    env: input.env,
    token,
    id: input.id,
    pin: input.pin,
  }
}

export function publicTemplate(t) {
  return {
    templateId: t.templateId, revision: t.revision, name: t.name, env: t.env,
    token: maskToken(t.token), id: t.id, pin: t.pin,
  }
}

function templateView(doc) {
  return {
    ok: true, revision: doc.revision, defaultTemplateId: doc.defaultTemplateId,
    templates: doc.templates.map(publicTemplate),
  }
}

export function publicSandbox(rec) {
  const { config, ...metadata } = rec
  return {
    ...metadata,
    configName: config?.name ?? '',
    configEnv: config?.env ?? '',
    configState: config === null
      ? (rec.configMissingReason || 'missing')
      : (usable(config) ? 'ready' : 'token-missing'),
  }
}

function maskedConfigResult(rec, changed) {
  const pub = publicSandbox(rec)
  return {
    ok: true, changed: !!changed, sandboxId: rec.sandboxId, configId: rec.configId,
    configRevision: rec.configRevision, configUpdatedAt: rec.configUpdatedAt,
    configState: pub.configState,
    config: rec.config ? { ...rec.config, token: maskToken(rec.config.token) } : null,
  }
}

async function readBody(req) {
  let text
  try { text = await req.text() } catch { throw bad('无法读取请求体') }
  if (!text || !text.trim()) return undefined
  try { return JSON.parse(text) } catch { throw bad('请求体不是合法 JSON', 'INVALID_JSON') }
}

/** Gateway request used by runtime and exported for the existing VNC-free callers. */
export async function xboxFetch(env, auth, method, urlPath, { body, raw = false, headers: extraHeaders } = {}) {
  if (typeof env !== 'string' || !Object.hasOwn(ENV_URLS, env)) {
    return { ok: false, message: '未知的 Xbox 环境', status: 400 }
  }
  const url = ENV_URLS[env] + urlPath
  const headers = {
    'x-xbox-token': auth?.token || '',
    'x-xbox-id': auth?.id || '',
    'x-xbox-pin': auth?.pin || '',
    ...(extraHeaders || {}),
  }
  const init = { method, headers }
  if (body !== undefined) {
    if (raw) init.body = body
    else { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body) }
  }
  console.log('[xbox-sandbox]', method, urlPath)
  const res = await fetch(url, init)
  const ct = res.headers.get('content-type') || ''
  if (ct.includes('application/json')) {
    const text = await res.text()
    let parsed = null
    try { parsed = JSON.parse(text) } catch { parsed = { raw: text } }
    if (!res.ok || parsed?.success === false) {
      return {
        ok: false, message: parsed?.error?.message || parsed?.message || `Xbox HTTP ${res.status}`,
        status: res.status, code: parsed?.error?.code,
      }
    }
    return { ok: true, data: parsed?.data ?? null, requestId: parsed?.requestId ?? '' }
  }
  if (!res.ok) return { ok: false, message: `Xbox HTTP ${res.status}`, status: res.status }
  return { ok: true, _res: res }
}

function gatewayError(r, prefix = 'Xbox 网关请求失败') {
  return new StoreError(502, 'GATEWAY_ERROR', `${prefix}：${r?.message || '未知错误'}`, {
    gatewayStatus: typeof r?.status === 'number' ? r.status : 0,
  })
}

export function createXboxRuntime(store, { fetchImpl = xboxFetch, trace = (...a) => console.log('[xbox-sandbox]', ...a) } = {}) {
  const f = fetchImpl
  const now = () => store.now()

  async function templatesHandler(req) {
    const rawBody = await readBody(req)
    const body = rawBody === undefined ? {} : requireObject(rawBody)
    const op = body.op === undefined ? 'list' : body.op
    if (typeof op !== 'string' || op.length === 0) throw bad('op 必须是非空字符串')

    if (op === 'list') {
      return json(templateView(await store.readTemplates()))
    }
    if (op === 'read' || op === 'read-token') {
      const templateId = requireString(body, 'templateId')
      if (hasOwn(body, 'profileId')) assertNoLegacyProfileId(body)
      const doc = await store.readTemplates()
      const found = doc.templates.find((x) => x.templateId === templateId)
      if (!found) throw new StoreError(404, 'TEMPLATE_NOT_FOUND', '模板不存在，请刷新')
      // Explicit edit-only response. This is the only templates response with raw token.
      return json({ ok: true, template: { ...found } })
    }
    if (op === 'save') {
      assertNoLegacyProfileId(body)
      if (!hasOwn(body, 'template')) throw bad('缺少 template')
      assertNoLegacyProfileId(body.template, 'template')
      const input = parseConfigInput(body.template)
      const hasId = hasOwn(body, 'templateId')
      let templateId
      let isNew
      if (!hasId || body.templateId === '') {
        isNew = true
      } else if (typeof body.templateId === 'string' && body.templateId.length > 0) {
        isNew = false
        templateId = body.templateId
      } else {
        // Never let 0/false/[]/null fall through to the create branch.
        throw bad('templateId 必须是非空字符串（新建时省略或传空字符串）')
      }
      let expected
      if (isNew) {
        if (hasOwn(body, 'expectedTemplateRevision')) throw bad('新建模板不应携带 expectedTemplateRevision')
        templateId = store.randomId()
      } else {
        expected = requireExpected(body, 'expectedTemplateRevision')
        if (expected < 1) throw bad('expectedTemplateRevision 必须是正整数')
      }
      const out = await store.mutateTemplates((doc) => {
        let idx = -1
        if (!isNew) {
          idx = doc.templates.findIndex((x) => x.templateId === templateId)
          if (idx < 0) throw new StoreError(404, 'TEMPLATE_NOT_FOUND', '模板不存在，请刷新')
          if (doc.templates[idx].revision !== expected) {
            throw new StoreError(409, 'TEMPLATE_CONFLICT', '模板已被其他操作修改，请刷新后再试', {
              currentRevision: doc.templates[idx].revision,
            })
          }
        }
        const old = idx >= 0 ? doc.templates[idx] : null
        const cfg = mergeEditableConfig(input, old, '未命名模板')
        const next = {
          templateId, revision: old ? old.revision + 1 : 1,
          name: cfg.name, env: cfg.env, token: cfg.token, id: cfg.id, pin: cfg.pin,
        }
        if (old && CONFIG_FIELDS.every((k) => old[k] === next[k])) {
          return { changed: false, value: { doc, template: old, created: false } }
        }
        if (isNew) {
          doc.templates.push(next)
          if (!doc.defaultTemplateId) doc.defaultTemplateId = templateId
        } else {
          doc.templates[idx] = next
        }
        return { changed: true, value: { doc, template: next, created: isNew } }
      })
      return json({ ...templateView(out.doc), template: publicTemplate(out.template), created: out.created })
    }
    if (op === 'default') {
      if (hasOwn(body, 'profileId')) assertNoLegacyProfileId(body)
      if (hasOwn(body, 'id')) throw bad('请使用 templateId，不再接受旧的 id/profileId 字段')
      const templateId = requireString(body, 'templateId')
      const out = await store.mutateTemplates((doc) => {
        if (!doc.templates.some((x) => x.templateId === templateId)) {
          throw new StoreError(404, 'TEMPLATE_NOT_FOUND', '模板不存在，请刷新')
        }
        if (doc.defaultTemplateId === templateId) return { changed: false, value: doc }
        doc.defaultTemplateId = templateId
        return { changed: true, value: doc }
      })
      return json(templateView(out))
    }
    if (op === 'delete') {
      if (hasOwn(body, 'profileId')) assertNoLegacyProfileId(body)
      const templateId = requireString(body, 'templateId')
      const expected = requireExpected(body, 'expectedTemplateRevision')
      if (expected < 1) throw bad('expectedTemplateRevision 必须是正整数')
      const out = await store.mutateTemplates((doc) => {
        const idx = doc.templates.findIndex((x) => x.templateId === templateId)
        if (idx < 0) throw new StoreError(404, 'TEMPLATE_NOT_FOUND', '模板不存在，请刷新')
        if (doc.templates[idx].revision !== expected) {
          throw new StoreError(409, 'TEMPLATE_CONFLICT', '模板已被其他操作修改，请刷新后再试', {
            currentRevision: doc.templates[idx].revision,
          })
        }
        doc.templates.splice(idx, 1)
        if (doc.defaultTemplateId === templateId) doc.defaultTemplateId = doc.templates[0]?.templateId || ''
        // Deliberately does not read or touch state.json.
        return { changed: true, value: doc }
      })
      return json(templateView(out))
    }
    throw bad(`未知操作：${op}`, 'UNKNOWN_OP')
  }

  async function sandboxConfigHandler(req) {
    const body = requireObject(await readBody(req))
    const op = body.op
    if (typeof op !== 'string' || op.length === 0) throw bad('op 必须是非空字符串')
    if (op === 'read' || op === 'read-token' || op === 'edit') {
      if (hasOwn(body, 'profileId')) assertNoLegacyProfileId(body)
      const sandboxId = requireString(body, 'sandboxId')
      const rec = await store.readConfigForEdit(sandboxId)
      // Explicit edit-only response, for this one sandbox. Never cached.
      return json({
        ok: true, sandboxId: rec.sandboxId, configId: rec.configId,
        configRevision: rec.configRevision, configUpdatedAt: rec.configUpdatedAt,
        config: { ...rec.config },
      })
    }
    if (op === 'save') {
      assertNoLegacyProfileId(body)
      const sandboxId = requireString(body, 'sandboxId')
      const configId = requireString(body, 'configId')
      const expected = requireExpected(body, 'expectedConfigRevision')
      if (expected < 1) throw bad('expectedConfigRevision 必须是正整数')
      if (!hasOwn(body, 'config')) throw bad('缺少 config')
      const input = parseConfigInput(body.config)
      const out = await store.mutateState((doc) => {
        const rec = doc.sandboxes.find((x) => x.sandboxId === sandboxId)
        if (!rec) throw new StoreError(410, 'SANDBOX_GONE', '沙箱记录已不存在，请刷新列表')
        if (rec.configId !== configId || rec.configRevision !== expected) {
          throw new StoreError(409, 'CONFIG_CONFLICT', '该沙箱配置已被修改或清除，请重新打开编辑', {
            currentConfigId: rec.configId, currentConfigRevision: rec.configRevision,
          })
        }
        if (rec.config === null) {
          throw new StoreError(409, 'CONFIG_MISSING', '该沙箱没有独立配置，请显式采用模板', {
            currentConfigId: rec.configId, currentConfigRevision: rec.configRevision,
          })
        }
        const next = mergeEditableConfig(input, rec.config, '未命名配置')
        if (CONFIG_FIELDS.every((k) => rec.config[k] === next[k])) {
          return { changed: false, value: { rec, changed: false } }
        }
        rec.config = next
        rec.configRevision += 1
        rec.configUpdatedAt = now()
        rec.updatedAt = rec.configUpdatedAt
        return { changed: true, value: { rec, changed: true } }
      })
      return json(maskedConfigResult(out.rec, out.changed))
    }
    if (op === 'adopt-template') {
      assertNoLegacyProfileId(body)
      const sandboxId = requireString(body, 'sandboxId')
      const configId = requireString(body, 'configId')
      const expected = requireExpected(body, 'expectedConfigRevision')
      const templateId = requireString(body, 'templateId')
      const templates = await store.readTemplates()
      const template = templates.templates.find((x) => x.templateId === templateId)
      if (!template) throw new StoreError(404, 'TEMPLATE_NOT_FOUND', '模板不存在，请刷新')
      if (!usable(template)) throw bad('该模板缺少可用 token，不能采用', 'TOKEN_REQUIRED')
      const copy = cloneConfigFields(template)
      const out = await store.mutateState((doc) => {
        const rec = doc.sandboxes.find((x) => x.sandboxId === sandboxId)
        if (!rec) throw new StoreError(410, 'SANDBOX_GONE', '沙箱记录已不存在，请刷新列表')
        if (rec.configId !== configId || rec.configRevision !== expected) {
          throw new StoreError(409, 'CONFIG_CONFLICT', '该沙箱配置状态已变化，请刷新后再试', {
            currentConfigId: rec.configId, currentConfigRevision: rec.configRevision,
          })
        }
        if (rec.config !== null) {
          throw new StoreError(409, 'CONFIG_ALREADY_PRESENT', '该沙箱已有配置，不能覆盖；请直接编辑它')
        }
        const at = now()
        rec.config = cloneConfigFields(copy)
        rec.configRevision = 1
        rec.configUpdatedAt = at
        rec.updatedAt = at
        delete rec.configMissingReason
        rec.configOrigin = {
          kind: 'adopt-template', templateId, templateRevision: template.revision,
          via: 'explicit', copiedAt: at,
        }
        return { changed: true, value: rec }
      })
      return json(maskedConfigResult(out, true))
    }
    throw bad(`未知操作：${op}`, 'UNKNOWN_OP')
  }

  async function createSandbox(requestBody = {}) {
    const body = requireObject(requestBody)
    assertNoLegacyProfileId(body)
    if (hasOwn(body, 'templateId') && !nonEmptyString(body.templateId)) {
      throw bad('templateId 必须是非空字符串')
    }
    const explicit = hasOwn(body, 'templateId')
    const templates = await store.readTemplates()
    const templateId = explicit ? body.templateId : templates.defaultTemplateId
    if (!nonEmptyString(templateId)) throw new StoreError(409, 'NO_TEMPLATE', '没有可用于新建的模板，请先创建并选择模板', {})
    const template = templates.templates.find((x) => x.templateId === templateId)
    if (!template) throw new StoreError(404, 'TEMPLATE_NOT_FOUND', '所选模板不存在，请刷新')
    if (!usable(template)) throw bad('所选模板缺少可用 token，请先编辑模板', 'TOKEN_REQUIRED')
    // Capture the full independent copy BEFORE any network call; no lock is held.
    const snapshot = cloneConfigFields(template)
    const capturedTemplateRevision = template.revision
    let r
    try { r = await f(snapshot.env, snapshot, 'POST', '/sandbox') } catch {
      throw new StoreError(502, 'GATEWAY_ERROR', 'Xbox 网关请求失败')
    }
    if (!r.ok) throw gatewayError(r, '创建失败')
    const rawRemoteId = r.data?.sandboxId
    // Gateway JSON returns positive sandbox ids as numbers; local ids are strings.
    // Only exact positive safe integers are normalized (never floats, zero, or rounded numbers).
    const remoteId = typeof rawRemoteId === 'number'
      ? (Number.isSafeInteger(rawRemoteId) && rawRemoteId > 0 ? String(rawRemoteId) : rawRemoteId)
      : rawRemoteId
    if (!isValidSandboxId(remoteId)) throw new StoreError(502, 'GATEWAY_BAD_RESPONSE', '网关未返回有效 sandboxId')
    const sandboxId = remoteId
    const configId = store.randomId()
    let created
    try {
      created = await store.mutateState((doc) => {
        if (doc.sandboxes.some((x) => x.sandboxId === sandboxId)) {
          throw new StoreError(409, 'SANDBOX_EXISTS', '网关返回了已存在的沙箱 ID，未覆盖本地记录')
        }
        const at = now()
        const rec = {
          sandboxId, status: 'PENDING', createdAt: at, updatedAt: at,
          configId, configRevision: 1, config: cloneConfigFields(snapshot),
          configUpdatedAt: at,
          configOrigin: {
            kind: 'template-copy', templateId, templateRevision: capturedTemplateRevision,
            via: explicit ? 'explicit' : 'default', copiedAt: at,
          },
        }
        doc.sandboxes.unshift(rec)
        return { changed: true, value: rec }
      })
    } catch (e) {
      // The remote sandbox exists. Be explicit about the residual rather than
      // falling back to a shared credential or silently dropping the ID.
      throw new StoreError(503, 'REMOTE_NOT_PERSISTED',
        `远端沙箱 ${sandboxId} 已创建，但本地记录未保存；请先记录该 sandboxId 并检查本地存储`, {
          remoteCreated: true, remoteSandboxId: sandboxId,
          localError: e instanceof StoreError ? e.code : 'INTERNAL_ERROR',
        })
    }
    return created
  }

  async function listSandboxes() {
    const doc = await store.readState()
    return { ok: true, revision: doc.revision, sandboxes: doc.sandboxes.map(publicSandbox) }
  }

  async function lifecycleRequest(sandboxId, kind) {
    const owner = await store.readSnapshot(sandboxId)
    const calls = {
      status: ['GET', `/sandbox/${sandboxId}/status`],
      destroy: ['DELETE', `/sandbox/${sandboxId}`],
      archive: ['POST', `/sandbox/${sandboxId}/archive`],
      restore: ['POST', `/sandbox/${sandboxId}/restore`],
    }
    const [method, urlPath] = calls[kind]
    let r
    try { r = await f(owner.config.env, owner.config, method, urlPath) } catch {
      throw new StoreError(502, 'GATEWAY_ERROR', 'Xbox 网关请求失败')
    }
    if (!r.ok) throw gatewayError(r)
    let patch = {}
    let fallbackStatus
    if (kind === 'status') {
      const status = typeof r.data?.status === 'string' && r.data.status.length > 0 ? r.data.status : 'UNKNOWN'
      patch = { status }
      fallbackStatus = status
    } else if (kind === 'destroy') {
      patch = { status: 'COMPLETED' }
      fallbackStatus = 'COMPLETED'
    } else if (kind === 'archive') {
      patch = { status: 'PAUSED' }
      fallbackStatus = 'PAUSED'
    } else {
      // restore is asynchronous acceptance; do not invent a status transition.
      fallbackStatus = owner.status || 'PAUSED'
    }
    const updated = await store.mutateState((doc) => {
      const rec = doc.sandboxes.find((x) => x.sandboxId === sandboxId)
      if (!rec || rec.configId !== owner.configId) return { changed: false, value: null }
      Object.assign(rec, patch)
      rec.updatedAt = now()
      return { changed: true, value: rec }
    })
    return { owner, gateway: r, updated, fallbackStatus }
  }

  function lifecycleResponse(sandboxId, out) {
    const pub = out.updated ? publicSandbox(out.updated) : {
      sandboxId, status: out.fallbackStatus || out.owner.status || 'UNKNOWN',
      updatedAt: now(), configId: out.owner.configId, configRevision: out.owner.configRevision,
    }
    return json({ ok: true, sandbox: pub, stale: !out.updated })
  }

  async function clearSnapshot(req) {
    const body = requireObject(await readBody(req))
    assertNoLegacyProfileId(body)
    const sandboxId = requireString(body, 'sandboxId')
    const configId = requireString(body, 'configId')
    const expected = requireExpected(body, 'expectedConfigRevision')
    const out = await store.mutateState((doc) => {
      const idx = doc.sandboxes.findIndex((x) => x.sandboxId === sandboxId)
      if (idx < 0) throw new StoreError(410, 'SANDBOX_GONE', '沙箱记录已不存在，请刷新列表')
      const rec = doc.sandboxes[idx]
      if (rec.configId !== configId || rec.configRevision !== expected) {
        throw new StoreError(409, 'CONFIG_CONFLICT', '该沙箱配置状态已变化，请刷新后再试', {
          currentConfigId: rec.configId, currentConfigRevision: rec.configRevision,
        })
      }
      doc.sandboxes.splice(idx, 1)
      return { changed: true, value: { sandboxId, configId } }
    })
    return json({ ok: true, sandboxId: out.sandboxId, cleared: true })
  }

  async function ownerFor(sid) {
    // Keep the old owner shape for the file/tool code, but only use the
    // record-owned immutable snapshot. No defaults or template fallback.
    return { ok: true, cfg: (await store.readSnapshot(sid)).config }
  }

  const handle = (fn) => async (req) => {
    try { return await fn(req) } catch (e) {
      const failure = safeError(e, trace)
      return json(failure.body, failure.status)
    }
  }

  // ── file operations ─────────────────────────────────────────────────────
  async function fsList(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const owner = await ownerFor(sid)
    const p = body.path === undefined ? '.' : body.path
    if (typeof p !== 'string' || p.length === 0) throw bad('path 必须是非空字符串')
    const q = new URLSearchParams()
    q.set('path', p)
    if (body.recursive) q.set('recursive', 'true')
    if (body.includeHidden) q.set('includeHidden', 'true')
    const r = await f(owner.cfg.env, owner.cfg, 'GET', `/sandbox/${sid}/daemon/fs/list?${q}`)
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, root: r.data?.root || p, items: r.data?.items || [] })
  }
  async function fsRead(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const paths = body.paths
    if (!Array.isArray(paths) || paths.length === 0) throw bad('缺少 paths')
    const owner = await ownerFor(sid)
    const r = await f(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sid}/daemon/fs/readFiles`, { body: { paths } })
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, files: r.data?.files || [], count: r.data?.count || 0 })
  }
  async function fsWrite(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const files = body.files
    if (!Array.isArray(files) || files.length === 0) throw bad('缺少 files')
    const owner = await ownerFor(sid)
    const r = await f(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sid}/daemon/fs/writeFiles`, { body: { files } })
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, files: r.data?.files || [], count: r.data?.count || 0 })
  }
  async function fsMkdir(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const p = requireString(body, 'path')
    const owner = await ownerFor(sid)
    const r = await f(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sid}/daemon/fs/mkdir`, { body: { path: p } })
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, path: r.data?.path || p, created: r.data?.created })
  }
  async function fsDelete(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const paths = body.paths
    if (!Array.isArray(paths) || paths.length === 0) throw bad('缺少 paths')
    const owner = await ownerFor(sid)
    const q = new URLSearchParams()
    q.set('paths', paths.join(','))
    if (body.recursive) q.set('recursive', 'true')
    const r = await f(owner.cfg.env, owner.cfg, 'DELETE', `/sandbox/${sid}/daemon/fs/delete?${q}`)
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, files: r.data?.files || [], count: r.data?.count || 0 })
  }
  async function fsDownload(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const paths = body.paths
    if (!Array.isArray(paths) || paths.length === 0) throw bad('缺少 paths')
    const owner = await ownerFor(sid)
    const r = await f(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sid}/daemon/fs/download/multiple`, { body: { paths } })
    if (!r.ok) throw gatewayError(r)
    const blob = await r._res.blob()
    const buf = Buffer.from(await blob.arrayBuffer())
    const ct = r._res.headers.get('content-type') || 'application/octet-stream'
    const cd = r._res.headers.get('content-disposition') || ''
    return new Response(buf, { status: 200, headers: { 'content-type': ct, 'content-disposition': cd, 'cache-control': 'no-store' } })
  }
  async function fsUpload(req) {
    const form = await req.formData()
    const sid = form.get('sandboxId')
    if (!nonEmptyString(sid)) throw bad('sandboxId 必须是非空字符串')
    const owner = await ownerFor(sid)
    const up = new FormData()
    for (const [key, val] of form.entries()) {
      if (key === 'sandboxId') continue
      up.append(key, val)
    }
    const r = await f(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sid}/daemon/fs/upload/multiple`, { body: up, raw: true })
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, data: r.data ?? null })
  }
  async function cmdRun(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const command = requireString(body, 'command')
    const owner = await ownerFor(sid)
    const payload = { command, sync: true }
    if (body.cwd) payload.cwd = body.cwd
    if (body.envs) payload.envs = body.envs
    if (body.timeoutMs) payload.timeoutMs = body.timeoutMs
    const r = await f(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sid}/daemon/command/execution`, { body: payload })
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, result: r.data })
  }
  async function codeRun(req) {
    const body = requireObject(await readBody(req))
    const sid = requireString(body, 'sandboxId')
    const entry = requireString(body, 'entry')
    const files = body.files
    if (!Array.isArray(files) || files.length === 0) throw bad('缺少 files')
    const owner = await ownerFor(sid)
    const payload = { runtime: body.runtime || 'python', sync: true, entry, upload: { files } }
    if (body.args) payload.args = body.args
    if (body.envs) payload.envs = body.envs
    if (body.timeoutMs) payload.timeoutMs = body.timeoutMs
    const r = await f(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sid}/daemon/code/execution/upload`, { body: payload })
    if (!r.ok) throw gatewayError(r)
    return json({ ok: true, result: r.data })
  }

  const handlers = {
    templates: handle(templatesHandler),
    'sandbox-config': handle(sandboxConfigHandler),
    sandboxes: handle(async () => json(await listSandboxes())),
    create: handle(async (req) => {
      const raw = await readBody(req)
      const body = raw === undefined ? {} : requireObject(raw)
      const rec = await createSandbox(body)
      return json({ ok: true, sandbox: publicSandbox(rec) })
    }),
    status: handle(async (req) => {
      const body = requireObject(await readBody(req))
      const sid = requireString(body, 'sandboxId')
      return lifecycleResponse(sid, await lifecycleRequest(sid, 'status'))
    }),
    destroy: handle(async (req) => {
      const body = requireObject(await readBody(req))
      const sid = requireString(body, 'sandboxId')
      return lifecycleResponse(sid, await lifecycleRequest(sid, 'destroy'))
    }),
    archive: handle(async (req) => {
      const body = requireObject(await readBody(req))
      const sid = requireString(body, 'sandboxId')
      return lifecycleResponse(sid, await lifecycleRequest(sid, 'archive'))
    }),
    restore: handle(async (req) => {
      const body = requireObject(await readBody(req))
      const sid = requireString(body, 'sandboxId')
      return lifecycleResponse(sid, await lifecycleRequest(sid, 'restore'))
    }),
    clear: handle(clearSnapshot),
    'vnc-password': handle(async (req) => {
      const body = requireObject(await readBody(req))
      const sid = requireString(body, 'sandboxId')
      const owner = await ownerFor(sid)
      const r = await f(owner.cfg.env, owner.cfg, 'GET', `/sandbox/${sid}/vnc/info`)
      if (!r.ok) throw gatewayError(r)
      return json({ ok: true, password: r.data?.password || '' })
    }),
    'fs-list': handle(fsList),
    'fs-read': handle(fsRead),
    'fs-write': handle(fsWrite),
    'fs-mkdir': handle(fsMkdir),
    'fs-delete': handle(fsDelete),
    'fs-download': handle(fsDownload),
    'fs-upload': handle(fsUpload),
    'cmd-run': handle(cmdRun),
    'code-run': handle(codeRun),
  }

  return {
    handlers, store, fetch: f, ownerFor, publicSandbox, maskToken,
    createSandbox, lifecycleRequest, lifecycleResponse, json,
    async queryStatus(sid) { return lifecycleRequest(sid, 'status') },
    async destroySandbox(sid) { return lifecycleRequest(sid, 'destroy') },
    async restoreSandbox(sid) { return lifecycleRequest(sid, 'restore') },
  }
}
