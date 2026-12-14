/**
 * Xbox 沙箱面板 —— Host 侧。
 *
 * 职责：
 *   1. 暴露 HTTP 路由给 client 面板调用（connection.fetch.register，同源相对路径）。
 *   2. 转发请求到 Xbox 网关（Node 18+ 自带 fetch）。
 *   3. 认证配置 + 沙箱列表持久化到本地 JSON 文件。
 *
 * 路由清单：
 *   POST /api/xbox-sandbox/config       读/写认证配置（body 带 env/token/id/pin 时为写，空为读）
 *   POST /api/xbox-sandbox/sandboxes    读沙箱列表
 *   POST /api/xbox-sandbox/create       新建沙箱
 *   POST /api/xbox-sandbox/status       查状态（body: {sandboxId}）
 *   POST /api/xbox-sandbox/destroy      销毁（body: {sandboxId}）
 *   POST /api/xbox-sandbox/clear        从本地列表清除一行（body: {sandboxId}）
 *   POST /api/xbox-sandbox/vnc-password 查 VNC 密码（body: {sandboxId}）
 *
 * WebSocket 代理（独立 HTTP server，端口自动选取）：
 *   ws://127.0.0.1:{vncProxyPort}/vnc/{sandboxId}  浏览器 noVNC 连这里
 *   Host 注入 x-xbox-* 鉴权头后转发到 ws://{xbox-gateway}/sandbox/{sandboxId}/vnc
 */
import { promises as fsp, readFileSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import http from 'node:http'

const API_BASE = '/api/xbox-sandbox'
const DATA_DIR = path.join(os.homedir(), '.dsh', 'xbox')
// 旧的单份配置，仅用于首次迁移
const CONFIG_PATH = path.join(DATA_DIR, 'config.json')
// 多套认证配置：沙箱归属于创建它的配置，不随「当前选中」漂移
const PROFILES_PATH = path.join(DATA_DIR, 'profiles.json')
const SANDBOXES_PATH = path.join(DATA_DIR, 'sandboxes.json')

const ENV_URLS = {
  test: 'http://xbox-gateway.jdtest.net',
  preview: 'http://xbox-gateway-preview.jd.com',
  production: 'http://xbox-gateway.jd.com',
}

const trace = (...a) => console.log('[xbox-sandbox]', ...a)

// ws 库通过插件自带 node_modules 提供；host 从 profile 顶层 import 时解析不到，
// 这里用 createRequire 以本文件路径为基准解析，确保命中插件自己的 node_modules/ws
import { createRequire } from 'node:module'
const require_ = createRequire(import.meta.url)
let WebSocket = null
let WebSocketServer = null
try {
  const wsMod = require_('ws')
  WebSocket = wsMod.WebSocket
  WebSocketServer = wsMod.WebSocketServer
} catch (e) {
  trace('ws 库未安装，VNC 代理不可用：', e?.message ?? e)
}

/** VNC ws 代理：浏览器 → 本地 ws server → 注入鉴权头 → Xbox 网关 ws */
let vncProxyPort = 0
let vncProxyServer = null

function startVncProxy() {
  if (!WebSocketServer) { trace('VNC 代理跳过：ws 库不可用'); return }
  if (vncProxyServer) return
  vncProxyServer = new WebSocketServer({ noServer: true })
  vncProxyServer.on('connection', (clientWs, req) => {
    // URL 形如 /vnc/{sandboxId}
    const m = /^\/vnc\/([^/]+)$/.exec(req.url || '')
    if (!m) { clientWs.close(4000, 'bad path'); return }
    const sandboxId = decodeURIComponent(m[1])
    // ws connection 回调不能等 async，所以这里同步读。
    // 沙箱自带归属：先按 sandboxId 找它的配置，找不到才退回默认配置。
    let cfg = null
    try {
      const store = JSON.parse(readFileSync(PROFILES_PATH, 'utf8'))
      const list = JSON.parse(readFileSync(SANDBOXES_PATH, 'utf8'))
      const rec = Array.isArray(list) ? list.find((x) => String(x.sandboxId) === sandboxId) : null
      const arr = Array.isArray(store?.profiles) ? store.profiles : []
      cfg = arr.find((x) => x.profileId === rec?.profileId)
        || arr.find((x) => x.profileId === store?.defaultId)
        || arr[0]
        || null
    } catch {}
    if (!cfg?.token) { clientWs.close(4001, 'no auth config'); return }
    const env = cfg.env || 'test'
    const targetUrl = `${ENV_URLS[env]?.replace(/^http/, 'ws')}/sandbox/${sandboxId}/vnc`
    trace('VNC 代理：', targetUrl)
    const upstream = new WebSocket(targetUrl, {
      headers: {
        'x-xbox-id': cfg.id || '',
        'x-xbox-token': cfg.token || '',
        'x-xbox-pin': cfg.pin || '',
      },
    })
    let opened = false
    upstream.on('open', () => { opened = true; trace('VNC upstream open') })
    upstream.on('message', (data) => { if (clientWs.readyState === 1) clientWs.send(data) })
    upstream.on('close', (code, reason) => { if (clientWs.readyState <= 1) clientWs.close(code, reason.toString()) })
    upstream.on('error', (err) => { trace('VNC upstream error:', err.message); if (clientWs.readyState <= 1) clientWs.close(1011, err.message) })
    clientWs.on('message', (data) => { if (upstream.readyState === 1) upstream.send(data) })
    clientWs.on('close', () => { if (upstream.readyState <= 1) upstream.close() })
    clientWs.on('error', () => { if (upstream.readyState <= 1) upstream.close() })
  })
  // noServer 模式：用独立 http server 做 upgrade
  const httpServer = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('xbox-sandbox vnc proxy')
  })
  httpServer.on('upgrade', (req, socket, head) => {
    vncProxyServer.handleUpgrade(req, socket, head, (ws) => {
      vncProxyServer.emit('connection', ws, req)
    })
  })
  httpServer.listen(0, '127.0.0.1', () => {
    vncProxyPort = httpServer.address().port
    trace('VNC 代理监听 ws://127.0.0.1:' + vncProxyPort + '/vnc/{sandboxId}')
  })
  vncProxyServer._httpServer = httpServer
}

async function ensureDir() {
  await fsp.mkdir(DATA_DIR, { recursive: true })
}

async function readJson(p, fallback) {
  try {
    return JSON.parse(await fsp.readFile(p, 'utf8'))
  } catch {
    return fallback
  }
}

async function writeJson(p, obj) {
  await ensureDir()
  await fsp.writeFile(p, JSON.stringify(obj, null, 2), 'utf8')
}

/** 生成一个短 id */
function newProfileId() {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

/** 规整单套配置。注意：profileId 是配置自身的主键，appId 是网关要求的 x-xbox-id，两者不同 */
function normProfile(x, fallbackName) {
  return {
    profileId: x?.profileId || newProfileId(),
    name: String(x?.name ?? '').trim() || fallbackName || '未命名配置',
    env: ENV_URLS[x?.env] ? x.env : 'test',
    token: String(x?.token ?? ''),
    id: String(x?.id ?? ''),
    pin: String(x?.pin ?? ''),
  }
}

/** 读配置集合；首次运行把旧的单份 config.json 迁移成一条配置
 *  返回 { profiles, defaultId }
 */
async function readProfiles() {
  const store = await readJson(PROFILES_PATH, null)
  if (store && Array.isArray(store.profiles)) {
    if (!store.profiles.length) return { profiles: [], defaultId: '' }
    const profiles = store.profiles.map((x, i) => normProfile(x, `配置 ${i + 1}`))
    const defaultId = profiles.some((x) => x.profileId === store.defaultId)
      ? store.defaultId
      : profiles[0].profileId
    return { profiles, defaultId }
  }
  // 迁移：旧 config.json → 一条配置
  const legacy = await readJson(CONFIG_PATH, null)
  if (!legacy || !legacy.token) return { profiles: [], defaultId: '' }
  const one = normProfile(
    { ...legacy, name: legacy.name || `${legacy.env || 'test'} · ${legacy.pin || legacy.id || '默认'}` },
    '默认配置',
  )
  const next = { profiles: [one], defaultId: one.profileId }
  await writeJson(PROFILES_PATH, next)
  // 旧沙箱记录补上归属
  const list = await readJson(SANDBOXES_PATH, [])
  if (Array.isArray(list) && list.some((x) => !x.profileId)) {
    await writeJson(SANDBOXES_PATH, list.map((x) => (x.profileId ? x : { ...x, profileId: one.profileId })))
  }
  trace('已把旧配置迁移为配置', one.name)
  return next
}

/** 按 profileId 取配置；不传或找不到时用默认配置 */
async function resolveCfg(profileId) {
  const { profiles, defaultId } = await readProfiles()
  const hit = profiles.find((x) => x.profileId === profileId)
    || profiles.find((x) => x.profileId === defaultId)
    || profiles[0]
  return hit || null
}

/** 按 sandboxId 反查它归属的配置——沙箱自带身份，不受当前选中影响 */
async function cfgForSandbox(sandboxId) {
  const list = await readJson(SANDBOXES_PATH, [])
  const rec = Array.isArray(list) ? list.find((x) => String(x.sandboxId) === String(sandboxId)) : null
  return resolveCfg(rec?.profileId)
}

/** 记录一条沙箱，带上归属配置 */
async function rememberSandbox(entry, profileId) {
  const list = await readJson(SANDBOXES_PATH, [])
  const arr = Array.isArray(list) ? list : []
  const rec = { ...entry, profileId: profileId || '' }
  const i = arr.findIndex((x) => String(x.sandboxId) === String(rec.sandboxId))
  if (i >= 0) arr[i] = { ...arr[i], ...rec }
  else arr.unshift(rec)
  await writeJson(SANDBOXES_PATH, arr)
  return rec
}

/** 带 Xbox 鉴权头请求网关；返回 {ok, data, status, requestId} 或 {ok:false, message}
 *  options.body: 对象 → JSON 序列化；options.raw: 已经是 string/Blob → 原样发
 *  options.headers: 额外请求头（如 multipart 的 Content-Type 由 fetch 自动生成）
 *  返回的 data：JSON 响应取 body.data；非 JSON（如二进制流）返回 { _res } 供调用方读 blob
 */
async function xboxFetch(env, auth, method, urlPath, options = {}) {
  const base = ENV_URLS[env] || ENV_URLS.test
  const url = base + urlPath
  const headers = {
    'x-xbox-token': auth.token || '',
    'x-xbox-id': auth.id || '',
    'x-xbox-pin': auth.pin || '',
    ...(options.headers || {}),
  }
  const init = { method, headers }
  if (options.body !== undefined) {
    if (options.raw) { init.body = options.body }
    else { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(options.body) }
  }
  trace(method, url)
  const res = await fetch(url, init)
  const ct = res.headers.get('content-type') || ''
  if (ct.includes('application/json')) {
    const text = await res.text()
    let body = null
    try { body = JSON.parse(text) } catch { body = { raw: text } }
    if (!res.ok || body?.success === false) {
      return { ok: false, message: body?.error?.message || body?.message || `Xbox HTTP ${res.status}`, status: res.status, code: body?.error?.code }
    }
    return { ok: true, data: body?.data ?? null, requestId: body?.requestId ?? '' }
  }
  // 非JSON（下载二进制流）
  if (!res.ok) return { ok: false, message: `Xbox HTTP ${res.status}`, status: res.status }
  return { ok: true, _res: res }
}

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

const TEXT_OUTPUT = {
  schema: {
    type: 'object',
    properties: { text: { type: 'string' } },
    required: ['text'],
  },
  render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
}

export const inject = ['connection', 'tools']

export function apply(ctx) {
  // 启动 VNC ws 代理（ws 库可用时）
  startVncProxy()


  const defineRoute = (c, path, handler) => {
    try {
      const conn = c.get('connection')
      const reg = conn?.fetch?.register
      if (typeof reg !== 'function') {
        trace(`注册路由失败 ${path}：connection.fetch.register 不可用`)
        return false
      }
      c.effect(
        () => reg.call(conn.fetch, { path, methods: ['POST'], requestBody: 'buffered', fetch: handler }),
        `xbox-sandbox route ${path}`,
      )
      return true
    } catch (e) {
      trace(`注册路由失败 ${path}：${e?.message ?? e}`)
      return false
    }
  }

  ctx.inject(['connection'], (c) => {
    // ── 认证配置 ──────────────────────────────────────────
    defineRoute(c, `${API_BASE}/config`, async (req) => {
      try {
        let body = null
        try { body = await req.json() } catch { /* 空 body = 读 */ }
        const { profiles, defaultId } = await readProfiles()

        // 读：返回全部配置（token 打码）+ 默认项
        // 注意：写操作会改 profiles/defaultId，这里读最新的变量而不是开头的快照
        let cur = { profiles, defaultId }
        const view = () => json({
          ok: true,
          profiles: cur.profiles.map((x) => ({ ...x, token: x.token ? '****' + String(x.token).slice(-4) : '' })),
          defaultId: cur.defaultId,
        })
        const commit = async (nextProfiles, nextDefault) => {
          cur = { profiles: nextProfiles, defaultId: nextDefault }
          await writeJson(PROFILES_PATH, { profiles: nextProfiles, defaultId: nextDefault })
          return view()
        }

        const op = body?.op
        if (!op) return view()

        if (op === 'save') {
          const p = normProfile(body.profile)
          const list = cur.profiles.slice()
          const i = list.findIndex((x) => x.profileId === p.profileId)
          if (i >= 0) {
            // 前端回传打码 token 时保留原值
            if (/^(\*\*\*\*|••••)/.test(p.token)) p.token = list[i].token
            list[i] = p
          } else {
            if (!p.token) return json({ ok: false, message: '新配置必须填 token' }, 400)
            list.push(p)
          }
          return commit(list, cur.defaultId || list[0].profileId)
        }

        if (op === 'default') {
          if (!cur.profiles.some((x) => x.profileId === body.id)) {
            return json({ ok: false, message: '配置不存在' }, 404)
          }
          return commit(cur.profiles, body.id)
        }

        if (op === 'delete') {
          if (cur.profiles.length <= 1) return json({ ok: false, message: '至少保留一套配置' }, 400)
          const rest = cur.profiles.filter((x) => x.profileId !== body.id)
          const nextDefault = rest.some((x) => x.profileId === cur.defaultId) ? cur.defaultId : rest[0].profileId
          // 它名下的沙箱失去归属，标成空配置，界面上会显示「配置已删除」
          const sbList = await readJson(SANDBOXES_PATH, [])
          if (Array.isArray(sbList)) {
            await writeJson(SANDBOXES_PATH, sbList.map((x) => (x.profileId === body.id ? { ...x, profileId: '' } : x)))
          }
          return commit(rest, nextDefault)
        }

        return json({ ok: false, message: '未知操作：' + op }, 400)
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── 沙箱列表 ──────────────────────────────────────────
    defineRoute(c, `${API_BASE}/sandboxes`, async () => {
      try {
        const list = await readJson(SANDBOXES_PATH, [])
        // 每条沙箱带上归属配置的名字，界面上能看出是哪个身份建的
        const { profiles } = await readProfiles()
        const named = (Array.isArray(list) ? list : []).map((x) => {
          const pf = profiles.find((q) => q.profileId === x.profileId)
          return { ...x, profileName: pf?.name ?? '', profileEnv: pf?.env ?? '' }
        })
        return json({ ok: true, sandboxes: named })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── 新建沙箱 ──────────────────────────────────────────
    defineRoute(c, `${API_BASE}/create`, async () => {
      try {
        const cfg = await resolveCfg()
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'POST', '/sandbox')
        if (!r.ok) return json(r, 502)
        const sandboxId = r.data?.sandboxId
        if (!sandboxId) return json({ ok: false, message: '网关未返回 sandboxId' }, 502)
        // 带上归属配置，之后不论当前选中谁，都用这套身份操作它
        const entry = await rememberSandbox({
          sandboxId: String(sandboxId),
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        }, cfg.id)
        return json({ ok: true, sandbox: entry })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── 查状态 ────────────────────────────────────────────
    defineRoute(c, `${API_BASE}/status`, async (req) => {
      try {
        let body = null
        try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'GET', `/sandbox/${sid}/status`)
        if (!r.ok) return json(r, 502)
        const status = r.data?.status || 'UNKNOWN'
        // 更新本地列表
        const list = await readJson(SANDBOXES_PATH, [])
        const i = list.findIndex((s) => s.sandboxId === String(sid))
        if (i >= 0) {
          list[i].status = status
          list[i].updatedAt = new Date().toISOString()
          await writeJson(SANDBOXES_PATH, list)
          return json({ ok: true, sandbox: list[i] })
        }
        return json({ ok: true, sandbox: { sandboxId: String(sid), status, updatedAt: new Date().toISOString() } })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── 销毁 ──────────────────────────────────────────────
    defineRoute(c, `${API_BASE}/destroy`, async (req) => {
      try {
        let body = null
        try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'DELETE', `/sandbox/${sid}`)
        if (!r.ok) return json(r, 502)
        const list = await readJson(SANDBOXES_PATH, [])
        const i = list.findIndex((s) => s.sandboxId === String(sid))
        if (i >= 0) {
          list[i].status = 'COMPLETED'
          list[i].updatedAt = new Date().toISOString()
          await writeJson(SANDBOXES_PATH, list)
          return json({ ok: true, sandbox: list[i] })
        }
        return json({ ok: true, sandbox: { sandboxId: String(sid), status: 'COMPLETED', updatedAt: new Date().toISOString() } })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── 归档（暂停）沙箱 ─────────────────────────────────
    defineRoute(c, `${API_BASE}/archive`, async (req) => {
      try {
        let body = null
        try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/archive`)
        if (!r.ok) return json(r, 502)
        const list = await readJson(SANDBOXES_PATH, [])
        const i = list.findIndex((s) => s.sandboxId === String(sid))
        if (i >= 0) {
          list[i].status = 'PAUSED'
          list[i].updatedAt = new Date().toISOString()
          await writeJson(SANDBOXES_PATH, list)
          return json({ ok: true, sandbox: list[i] })
        }
        return json({ ok: true, sandbox: { sandboxId: String(sid), status: 'PAUSED', updatedAt: new Date().toISOString() } })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── 恢复沙箱 ─────────────────────────────────────────
    defineRoute(c, `${API_BASE}/restore`, async (req) => {
      try {
        let body = null
        try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/restore`)
        if (!r.ok) return json(r, 502)
        // restore 是异步受理，状态仍是 PAUSED，需前端轮询到 RUNNING
        const list = await readJson(SANDBOXES_PATH, [])
        const i = list.findIndex((s) => s.sandboxId === String(sid))
        if (i >= 0) {
          list[i].updatedAt = new Date().toISOString()
          await writeJson(SANDBOXES_PATH, list)
          return json({ ok: true, sandbox: list[i] })
        }
        return json({ ok: true, sandbox: { sandboxId: String(sid), status: 'PAUSED', updatedAt: new Date().toISOString() } })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── 从本地列表清除一行（不调网关） ─────────────────────
    defineRoute(c, `${API_BASE}/clear`, async (req) => {
      try {
        let body = null
        try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const list = await readJson(SANDBOXES_PATH, [])
        const next = list.filter((s) => s.sandboxId !== String(sid))
        await writeJson(SANDBOXES_PATH, next)
        return json({ ok: true })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── VNC 密码（内部调网关 /vnc/info，不暴露 token 给浏览器） ──
    defineRoute(c, `${API_BASE}/vnc-password`, async (req) => {
      try {
        let body = null
        try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'GET', `/sandbox/${sid}/vnc/info`)
        if (!r.ok) return json(r, 502)
        return json({ ok: true, password: r.data?.password || '' })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // ── VNC 代理端口（让 client 知道连哪个本地端口） ─────────
    defineRoute(c, `${API_BASE}/vnc-proxy-port`, async () => {
      return json({ ok: true, port: vncProxyPort, available: vncProxyPort > 0 })
    })

    // ── 文件管理：列目录 ──────────────────────────────────
    // body: { sandboxId, path?, recursive?, includeHidden? }
    defineRoute(c, `${API_BASE}/fs-list`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const p = body.path || '.'
        const q = new URLSearchParams()
        q.set('path', p)
        if (body.recursive) q.set('recursive', 'true')
        if (body.includeHidden) q.set('includeHidden', 'true')
        const r = await xboxFetch(cfg.env, cfg, 'GET', `/sandbox/${sid}/daemon/fs/list?${q}`)
        if (!r.ok) return json(r, 502)
        return json({ ok: true, root: r.data?.root || p, items: r.data?.items || [] })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 文件管理：读文本文件 ──────────────────────────────
    // body: { sandboxId, paths: string[] }
    defineRoute(c, `${API_BASE}/fs-read`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const paths = body?.paths
        if (!Array.isArray(paths) || paths.length === 0) return json({ ok: false, message: '缺少 paths' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/daemon/fs/readFiles`, { body: { paths } })
        if (!r.ok) return json(r, 502)
        return json({ ok: true, files: r.data?.files || [], count: r.data?.count || 0 })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 文件管理：写文本文件 ──────────────────────────────
    // body: { sandboxId, files: [{path, content}] }
    defineRoute(c, `${API_BASE}/fs-write`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const files = body?.files
        if (!Array.isArray(files) || files.length === 0) return json({ ok: false, message: '缺少 files' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/daemon/fs/writeFiles`, { body: { files } })
        if (!r.ok) return json(r, 502)
        return json({ ok: true, files: r.data?.files || [], count: r.data?.count || 0 })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 文件管理：新建目录 ────────────────────────────────
    // body: { sandboxId, path }
    defineRoute(c, `${API_BASE}/fs-mkdir`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const p = body?.path
        if (!p) return json({ ok: false, message: '缺少 path' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/daemon/fs/mkdir`, { body: { path: p } })
        if (!r.ok) return json(r, 502)
        return json({ ok: true, path: r.data?.path || p, created: r.data?.created })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 文件管理：删除 ────────────────────────────────────
    // body: { sandboxId, paths: string[], recursive? }
    defineRoute(c, `${API_BASE}/fs-delete`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const paths = body?.paths
        if (!Array.isArray(paths) || paths.length === 0) return json({ ok: false, message: '缺少 paths' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const q = new URLSearchParams()
        q.set('paths', paths.join(','))
        if (body.recursive) q.set('recursive', 'true')
        const r = await xboxFetch(cfg.env, cfg, 'DELETE', `/sandbox/${sid}/daemon/fs/delete?${q}`)
        if (!r.ok) return json(r, 502)
        return json({ ok: true, files: r.data?.files || [], count: r.data?.count || 0 })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 文件管理：下载（单/多文件，透传二进制流） ──────────
    // body: { sandboxId, paths: string[] }  → 透传网关响应（单文件流 or zip）
    defineRoute(c, `${API_BASE}/fs-download`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const paths = body?.paths
        if (!Array.isArray(paths) || paths.length === 0) return json({ ok: false, message: '缺少 paths' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/daemon/fs/download/multiple`, { body: { paths } })
        if (!r.ok) return json(r, 502)
        // 透传二进制流
        const blob = await r._res.blob()
        const buf = Buffer.from(await blob.arrayBuffer())
        const ct = r._res.headers.get('content-type') || 'application/octet-stream'
        const cd = r._res.headers.get('content-disposition') || ''
        return new Response(buf, { status: 200, headers: { 'content-type': ct, 'content-disposition': cd, 'cache-control': 'no-store' } })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 文件管理：上传（multipart，透传到网关 upload/multiple） ──
    // req 是 multipart/form-data：字段 sandboxId + files...
    defineRoute(c, `${API_BASE}/fs-upload`, async (req) => {
      try {
        const form = await req.formData()
        const sid = form.get('sandboxId')
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const cfg = await resolveCfg()
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        // 重建 multipart 转发给网关
        const up = new FormData()
        // 收集所有 file 字段（可能多个）
        for (const [key, val] of form.entries()) {
          if (key === 'sandboxId') continue
          up.append(key, val)
        }
        // FormData 透传：fetch 自动加 multipart Content-Type；网关返回 JSON 由 xboxFetch 统一解析
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/daemon/fs/upload/multiple`, { body: up, raw: true })
        if (!r.ok) return json(r, 502)
        return json({ ok: true, data: r.data ?? null })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 命令执行：sync 返回 stdout/stderr/exitCode ─────────
    // body: { sandboxId, command, cwd?, envs?, timeoutMs? }
    defineRoute(c, `${API_BASE}/cmd-run`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const command = body?.command
        if (!command) return json({ ok: false, message: '缺少 command' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const payload = { command, sync: true }
        if (body.cwd) payload.cwd = body.cwd
        if (body.envs) payload.envs = body.envs
        if (body.timeoutMs) payload.timeoutMs = body.timeoutMs
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/daemon/command/execution`, { body: payload })
        if (!r.ok) return json(r, 502)
        return json({ ok: true, result: r.data })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })

    // ── 代码执行：upload 内联文本文件后跑入口脚本 ─────────
    // body: { sandboxId, runtime?, entry, files:[{path,content}], args?, envs?, timeoutMs? }
    defineRoute(c, `${API_BASE}/code-run`, async (req) => {
      try {
        let body = null; try { body = await req.json() } catch {}
        const sid = body?.sandboxId
        if (!sid) return json({ ok: false, message: '缺少 sandboxId' }, 400)
        const entry = body?.entry
        if (!entry) return json({ ok: false, message: '缺少 entry' }, 400)
        const files = body?.files
        if (!Array.isArray(files) || files.length === 0) return json({ ok: false, message: '缺少 files' }, 400)
        const cfg = await cfgForSandbox(sid)
        if (!cfg.token) return json({ ok: false, message: '未配置认证信息' }, 400)
        const payload = { runtime: body.runtime || 'python', sync: true, entry, upload: { files } }
        if (body.args) payload.args = body.args
        if (body.envs) payload.envs = body.envs
        if (body.timeoutMs) payload.timeoutMs = body.timeoutMs
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sid}/daemon/code/execution/upload`, { body: payload })
        if (!r.ok) return json(r, 502)
        return json({ ok: true, result: r.data })
      } catch (e) { return json({ ok: false, message: e?.message ?? String(e) }, 500) }
    })
  })

  // ── AI 工具注册（ShYJ-xbox-* 系列）──────────────────────────────
  if (!ctx.tools?.register) {
    trace('ctx.tools.register 不可用，AI 工具跳过')
  } else {

    ctx.tools.register({
      name: 'ShYJ-xbox-create',
      description: '创建一个 Xbox 远程沙箱。返回 sandboxId 和状态。用户说"开个沙箱""创建沙箱"时调此工具。',
      parameters: { type: 'object', properties: {} },
      output: TEXT_OUTPUT,
      async execute() {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息，请先在沙箱面板配置' }
        const r = await xboxFetch(cfg.env, cfg, 'POST', '/sandbox')
        if (!r.ok) return { text: `创建失败：${r.message || r.data}` }
        const sandboxId = r.data?.sandboxId
        if (!sandboxId) return { text: '网关未返回 sandboxId' }
        await rememberSandbox({
          sandboxId: String(sandboxId), status: 'PENDING', createdAt: new Date().toISOString(),
        }, cfg.id)
        return { text: `沙箱已创建：${entry.sandboxId}，状态：${entry.status}` }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-list',
      description: '列出所有 Xbox 沙箱。用户说"沙箱列表""有哪些沙箱"时调此工具。',
      parameters: { type: 'object', properties: {} },
      output: TEXT_OUTPUT,
      async execute() {
        const list = await readJson(SANDBOXES_PATH, [])
        if (!list.length) return { text: '暂无沙箱' }
        return { text: list.map((s) => `${s.sandboxId} | ${s.status} | ${s.createdAt}`).join('\n') }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-status',
      description: '查询指定 Xbox 沙箱的状态。用户问"沙箱跑完没""沙箱状态"时调此工具。',
      parameters: { type: 'object', properties: { sandboxId: { type: 'string', description: '沙箱 ID' } }, required: ['sandboxId'] },
      output: TEXT_OUTPUT,
      async execute({ sandboxId }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const r = await xboxFetch(cfg.env, cfg, 'GET', `/sandbox/${sandboxId}/status`)
        if (!r.ok) return { text: `查询失败：${r.message || r.data}` }
        const status = r.data?.status || 'UNKNOWN'
        const list = await readJson(SANDBOXES_PATH, [])
        const i = list.findIndex((s) => s.sandboxId === String(sandboxId))
        if (i >= 0) { list[i].status = status; list[i].updatedAt = new Date().toISOString(); await writeJson(SANDBOXES_PATH, list) }
        return { text: `沙箱 ${sandboxId} 状态：${status}` }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-destroy',
      description: '销毁指定 Xbox 沙箱。用户说"销毁沙箱""关掉沙箱"时调此工具。',
      parameters: { type: 'object', properties: { sandboxId: { type: 'string', description: '沙箱 ID' } }, required: ['sandboxId'] },
      output: TEXT_OUTPUT,
      async execute({ sandboxId }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const r = await xboxFetch(cfg.env, cfg, 'DELETE', `/sandbox/${sandboxId}`)
        if (!r.ok) return { text: `销毁失败：${r.message || r.data}` }
        const list = await readJson(SANDBOXES_PATH, [])
        const i = list.findIndex((s) => s.sandboxId === String(sandboxId))
        if (i >= 0) {
          list[i].status = 'COMPLETED'
          list[i].updatedAt = new Date().toISOString()
          await writeJson(SANDBOXES_PATH, list)
        }
        return { text: `沙箱 ${sandboxId} 已销毁` }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-restore',
      description: '恢复已归档（PAUSED）的 Xbox 沙箱。用户说"恢复沙箱""唤醒沙箱"时调此工具。注意：只有 PAUSED 状态的沙箱可恢复，COMPLETED/FAILED 是终态不可恢复；部分沙箱所在资源池未开启持久化能力，恢复会报 UNAVAILABLE。',
      parameters: { type: 'object', properties: { sandboxId: { type: 'string', description: '沙箱 ID' } }, required: ['sandboxId'] },
      output: TEXT_OUTPUT,
      async execute({ sandboxId }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sandboxId}/restore`)
        if (!r.ok) return { text: `恢复失败：${r.message || r.data}` }
        return { text: `沙箱 ${sandboxId} 恢复请求已受理（异步），需轮询状态到 RUNNING 后才可操作` }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-run-cmd',
      description: '在指定 Xbox 沙箱里执行 shell 命令。用户说"在沙箱里跑命令""沙箱执行"时调此工具。',
      parameters: {
        type: 'object',
        properties: {
          sandboxId: { type: 'string', description: '沙箱 ID' },
          command: { type: 'string', description: '要执行的 shell 命令' },
          cwd: { type: 'string', description: '工作目录' },
          timeoutMs: { type: 'number', description: '超时毫秒' },
        },
        required: ['sandboxId', 'command'],
      },
      output: TEXT_OUTPUT,
      async execute({ sandboxId, command, cwd, timeoutMs }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const payload = { command, sync: true }
        if (cwd) payload.cwd = cwd
        if (timeoutMs) payload.timeoutMs = timeoutMs
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sandboxId}/daemon/command/execution`, { body: payload })
        if (!r.ok) return { text: `执行失败：${r.message || r.data}` }
        return { text: `命令输出：\n${JSON.stringify(r.data, null, 2)}` }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-run-code',
      description: '在指定 Xbox 沙箱里执行代码（默认 python）。用户说"在沙箱里跑这段代码""沙箱执行代码"时调此工具。',
      parameters: {
        type: 'object',
        properties: {
          sandboxId: { type: 'string', description: '沙箱 ID' },
          entry: { type: 'string', description: '入口文件名，如 main.py' },
          files: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } } }, description: '文件列表，每个含 path 和 content' },
          runtime: { type: 'string', description: '运行时，默认 python' },
          args: { type: 'array', items: { type: 'string' }, description: '命令行参数' },
        },
        required: ['sandboxId', 'entry', 'files'],
      },
      output: TEXT_OUTPUT,
      async execute({ sandboxId, entry, files, runtime, args }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const payload = { runtime: runtime || 'python', sync: true, entry, upload: { files } }
        if (args) payload.args = args
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sandboxId}/daemon/code/execution/upload`, { body: payload })
        if (!r.ok) return { text: `执行失败：${r.message || r.data}` }
        return { text: `代码输出：\n${JSON.stringify(r.data, null, 2)}` }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-fs-read',
      description: '读取 Xbox 沙箱里的文件内容。用户说"读沙箱里的文件""看看沙箱里某个文件"时调此工具。',
      parameters: {
        type: 'object',
        properties: {
          sandboxId: { type: 'string', description: '沙箱 ID' },
          path: { type: 'string', description: '沙箱内文件路径' },
        },
        required: ['sandboxId', 'path'],
      },
      output: TEXT_OUTPUT,
      async execute({ sandboxId, path: fp }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sandboxId}/daemon/fs/readFiles`, { body: { paths: [fp] } })
        if (!r.ok) return { text: `读取失败：${r.message || r.data}` }
        const files = r.data?.files || []
        if (!files.length) return { text: '文件为空或不存在' }
        return { text: files[0]?.content || JSON.stringify(files[0]) }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-fs-write',
      description: '往 Xbox 沙箱里写入文件。用户说"往沙箱写文件""把这段内容存到沙箱"时调此工具。',
      parameters: {
        type: 'object',
        properties: {
          sandboxId: { type: 'string', description: '沙箱 ID' },
          path: { type: 'string', description: '沙箱内文件路径' },
          content: { type: 'string', description: '文件内容' },
        },
        required: ['sandboxId', 'path', 'content'],
      },
      output: TEXT_OUTPUT,
      async execute({ sandboxId, path: fp, content }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const r = await xboxFetch(cfg.env, cfg, 'POST', `/sandbox/${sandboxId}/daemon/fs/writeFiles`, { body: { files: [{ path: fp, content }] } })
        if (!r.ok) return { text: `写入失败：${r.message || r.data}` }
        return { text: `已写入 ${fp}` }
      },
    })

    ctx.tools.register({
      name: 'ShYJ-xbox-fs-list',
      description: '列出 Xbox 沙箱里指定目录的文件。用户说"沙箱里有哪些文件""列一下沙箱目录"时调此工具。',
      parameters: {
        type: 'object',
        properties: {
          sandboxId: { type: 'string', description: '沙箱 ID' },
          path: { type: 'string', description: '沙箱内目录路径，默认 .' },
        },
        required: ['sandboxId'],
      },
      output: TEXT_OUTPUT,
      async execute({ sandboxId, path: fp }) {
        const cfg = await resolveCfg()
        if (!cfg.token) return { text: '未配置认证信息' }
        const q = new URLSearchParams()
        q.set('path', fp || '.')
        const r = await xboxFetch(cfg.env, cfg, 'GET', `/sandbox/${sandboxId}/daemon/fs/list?${q}`)
        if (!r.ok) return { text: `列目录失败：${r.message || r.data}` }
        const items = r.data?.items || []
        return { text: items.length ? items.map((i) => `${i.type || 'f'} ${i.name}`).join('\n') : '空目录' }
      },
    })

    trace('AI 工具注册完成：ShYJ-xbox-create / list / status / destroy / restore / run-cmd / run-code / fs-read / fs-write / fs-list')
  }
}
