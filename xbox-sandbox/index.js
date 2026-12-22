/**
 * Xbox 沙箱面板 —— Host 侧。
 *
 * v2 凭据模型：模板只用于「新建时复制」；每条沙箱记录内嵌自己的完整配置，
 * 运行时只读该记录的快照。旧 /config、/rebind 路由固定返回 410。
 *
 * 新路由：
 *   POST /api/xbox-sandbox/templates       op=list/read/save/default/delete
 *   POST /api/xbox-sandbox/sandbox-config  op=read/save/adopt-template
 * 其余路由沿用路径，但创建可选 templateId，clear 需带 configId/configRevision。
 */
import http from 'node:http'
import { createRequire } from 'node:module'
import { createV2Store, StoreError, ENV_URLS } from './store-v2.js'
import { createXboxRuntime, json, safeError, xboxFetch } from './runtime.js'

const API_BASE = '/api/xbox-sandbox'
const trace = (...a) => console.log('[xbox-sandbox]', ...a)

// ws 库通过插件自带 node_modules 提供；保留原有 VNC 代理行为。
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

let vncProxyPort = 0
let vncProxyServer = null

/** VNC ws 代理：同步只读 v2 state，只取该沙箱自己的快照；永不回退模板/默认。 */
function startVncProxy(store) {
  if (!WebSocketServer) { trace('VNC 代理跳过：ws 库不可用'); return }
  if (vncProxyServer) return
  vncProxyServer = new WebSocketServer({ noServer: true })
  vncProxyServer.on('connection', (clientWs, req) => {
    const m = /^\/vnc\/([^/]+)$/.exec(req.url || '')
    if (!m) { clientWs.close(4000, 'bad path'); return }
    let sandboxId
    try { sandboxId = decodeURIComponent(m[1]) } catch { clientWs.close(4000, 'bad path'); return }
    let owner
    try {
      owner = store.readSnapshotSync(sandboxId)
    } catch (e) {
      trace('VNC 已拒绝：', sandboxId, e?.code || 'STORE_ERROR')
      if (e instanceof StoreError && ['SANDBOX_GONE', 'CONFIG_MISSING', 'TOKEN_MISSING', 'INVALID_SANDBOX_ID'].includes(e.code)) {
        clientWs.close(4001, 'no auth config')
      } else {
        clientWs.close(4002, '沙箱归属解析失败，请重试')
      }
      return
    }
    const cfg = owner.config
    const targetUrl = `${ENV_URLS[cfg.env].replace(/^http/, 'ws')}/sandbox/${sandboxId}/vnc`
    trace('VNC 代理：', targetUrl)
    const upstream = new WebSocket(targetUrl, {
      headers: {
        'x-xbox-id': cfg.id || '',
        'x-xbox-token': cfg.token || '',
        'x-xbox-pin': cfg.pin || '',
      },
    })
    upstream.on('open', () => { trace('VNC upstream open') })
    upstream.on('message', (data) => { if (clientWs.readyState === 1) clientWs.send(data) })
    upstream.on('close', (code, reason) => { if (clientWs.readyState <= 1) clientWs.close(code, reason.toString()) })
    upstream.on('error', (err) => {
      trace('VNC upstream error:', err.message)
      if (clientWs.readyState <= 1) clientWs.close(1011, err.message)
    })
    clientWs.on('message', (data) => { if (upstream.readyState === 1) upstream.send(data) })
    clientWs.on('close', () => { if (upstream.readyState <= 1) upstream.close() })
    clientWs.on('error', () => { if (upstream.readyState <= 1) upstream.close() })
  })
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

const TEXT_OUTPUT = {
  schema: {
    type: 'object',
    properties: { text: { type: 'string' } },
    required: ['text'],
  },
  render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
}

function toolFailure(e) {
  const failure = safeError(e)
  return failure.body
}

async function toolSnapshot(runtime, sandboxId) {
  try {
    const rec = await runtime.store.readSnapshot(sandboxId)
    return { ok: true, cfg: rec.config }
  } catch (e) {
    return { ok: false, text: toolFailure(e).message }
  }
}

function configStateLabel(state) {
  if (state === 'ready') return '配置正常'
  if (state === 'token-missing') return 'token 缺失，请单独编辑配置'
  return `配置缺失（${state || 'missing'}），请显式采用模板或清除记录`
}

export const inject = ['connection', 'tools']

export function apply(ctx) {
  // Default runtime path is ~/.dsh/xbox/v2. No creation or migration happens
  // here: an absent store fails closed until the offline migration is applied.
  const store = createV2Store()
  const runtime = createXboxRuntime(store, { trace })

  startVncProxy(store)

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

  const gone = (req) => json({
    ok: false, code: 'API_REPLACED', message: '沙箱配置接口已升级，旧共享配置已停用，请刷新面板后重试',
  }, 410)

  ctx.inject(['connection'], (c) => {
    const routes = {
      templates: runtime.handlers.templates,
      'sandbox-config': runtime.handlers['sandbox-config'],
      sandboxes: runtime.handlers.sandboxes,
      create: runtime.handlers.create,
      status: runtime.handlers.status,
      destroy: runtime.handlers.destroy,
      archive: runtime.handlers.archive,
      restore: runtime.handlers.restore,
      clear: runtime.handlers.clear,
      'vnc-password': runtime.handlers['vnc-password'],
      'fs-list': runtime.handlers['fs-list'],
      'fs-read': runtime.handlers['fs-read'],
      'fs-write': runtime.handlers['fs-write'],
      'fs-mkdir': runtime.handlers['fs-mkdir'],
      'fs-delete': runtime.handlers['fs-delete'],
      'fs-download': runtime.handlers['fs-download'],
      'fs-upload': runtime.handlers['fs-upload'],
      'cmd-run': runtime.handlers['cmd-run'],
      'code-run': runtime.handlers['code-run'],
    }
    for (const [name, handler] of Object.entries(routes)) {
      defineRoute(c, `${API_BASE}/${name}`, handler)
    }
    defineRoute(c, `${API_BASE}/config`, gone)
    defineRoute(c, `${API_BASE}/rebind`, gone)
    defineRoute(c, `${API_BASE}/vnc-proxy-port`, async () => json({ ok: true, port: vncProxyPort, available: vncProxyPort > 0 }))
  })

  // ── AI 工具注册（ShYJ-xbox-* 系列）──────────────────────────────
  if (!ctx.tools?.register) {
    trace('ctx.tools.register 不可用，AI 工具跳过')
    return
  }
  const register = (def) => ctx.tools.register(def)

  register({
    name: 'ShYJ-xbox-create',
    description: '创建一个 Xbox 远程沙箱。返回 sandboxId 和状态。用户说"开个沙箱""创建沙箱"时调此工具。',
    parameters: {
      type: 'object',
      properties: {
        templateId: { type: 'string', description: '可选：新建时复制使用的模板 ID；省略则用默认模板。' },
      },
    },
    output: TEXT_OUTPUT,
    async execute(args = {}) {
      try {
        const entry = await runtime.createSandbox(args)
        return { text: `沙箱已创建：${entry.sandboxId}，状态：${entry.status}` }
      } catch (e) {
        return { text: `创建失败：${toolFailure(e).message}` }
      }
    },
  })

  register({
    name: 'ShYJ-xbox-list',
    description: '列出所有 Xbox 沙箱。用户说"沙箱列表""有哪些沙箱"时调此工具。',
    parameters: { type: 'object', properties: {} },
    output: TEXT_OUTPUT,
    async execute() {
      try {
        const doc = await store.readState()
        if (!doc.sandboxes.length) return { text: '暂无沙箱' }
        return {
          text: doc.sandboxes.map((s) => {
            const pub = runtime.publicSandbox(s)
            return `${pub.sandboxId} | ${pub.status} | ${pub.createdAt} | ${pub.configName} | ${configStateLabel(pub.configState)}`
          }).join('\n'),
        }
      } catch (e) {
        return { text: `列表读取失败：${toolFailure(e).message}` }
      }
    },
  })

  // ShYJ-xbox-rebind 不再注册：旧共享重绑语义会静默改变健康沙箱的认证来源。

  register({
    name: 'ShYJ-xbox-status',
    description: '查询指定 Xbox 沙箱的状态。用户问"沙箱跑完没""沙箱状态"时调此工具。',
    parameters: { type: 'object', properties: { sandboxId: { type: 'string', description: '沙箱 ID' } }, required: ['sandboxId'] },
    output: TEXT_OUTPUT,
    async execute({ sandboxId }) {
      try {
        const out = await runtime.queryStatus(sandboxId)
        const status = out.updated?.status || out.gateway?.data?.status || 'UNKNOWN'
        return { text: `沙箱 ${sandboxId} 状态：${status}${out.updated ? '' : '（本地记录已清除，未重建）'}` }
      } catch (e) {
        return { text: `查询失败：${toolFailure(e).message}` }
      }
    },
  })

  register({
    name: 'ShYJ-xbox-destroy',
    description: '销毁指定 Xbox 沙箱。用户说"销毁沙箱""关掉沙箱"时调此工具。',
    parameters: { type: 'object', properties: { sandboxId: { type: 'string', description: '沙箱 ID' } }, required: ['sandboxId'] },
    output: TEXT_OUTPUT,
    async execute({ sandboxId }) {
      try {
        const out = await runtime.destroySandbox(sandboxId)
        return { text: `沙箱 ${sandboxId} 已销毁${out.updated ? '' : '（本地记录已清除，未重建）'}` }
      } catch (e) {
        return { text: `销毁失败：${toolFailure(e).message}` }
      }
    },
  })

  register({
    name: 'ShYJ-xbox-restore',
    description: '恢复已归档（PAUSED）的 Xbox 沙箱。用户说"恢复沙箱""唤醒沙箱"时调此工具。注意：只有 PAUSED 状态的沙箱可恢复，COMPLETED/FAILED 是终态不可恢复；部分沙箱所在资源池未开启持久化能力，恢复会报 UNAVAILABLE。',
    parameters: { type: 'object', properties: { sandboxId: { type: 'string', description: '沙箱 ID' } }, required: ['sandboxId'] },
    output: TEXT_OUTPUT,
    async execute({ sandboxId }) {
      try {
        await runtime.restoreSandbox(sandboxId)
        return { text: `沙箱 ${sandboxId} 恢复请求已受理（异步），需轮询状态到 RUNNING 后才可操作` }
      } catch (e) {
        return { text: `恢复失败：${toolFailure(e).message}` }
      }
    },
  })

  register({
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
      const owner = await toolSnapshot(runtime, sandboxId)
      if (!owner.ok) return { text: owner.text }
      const payload = { command, sync: true }
      if (cwd) payload.cwd = cwd
      if (timeoutMs) payload.timeoutMs = timeoutMs
      try {
        const r = await runtime.fetch(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sandboxId}/daemon/command/execution`, { body: payload })
        if (!r.ok) return { text: `执行失败：${r.message || 'Xbox 网关请求失败'}` }
        return { text: `命令输出：\n${JSON.stringify(r.data, null, 2)}` }
      } catch { return { text: '执行失败：Xbox 网关请求失败' } }
    },
  })

  register({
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
    async execute({ sandboxId, entry, files, runtime: runtimeName, args }) {
      const owner = await toolSnapshot(runtime, sandboxId)
      if (!owner.ok) return { text: owner.text }
      const payload = { runtime: runtimeName || 'python', sync: true, entry, upload: { files } }
      if (args) payload.args = args
      try {
        const r = await runtime.fetch(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sandboxId}/daemon/code/execution/upload`, { body: payload })
        if (!r.ok) return { text: `执行失败：${r.message || 'Xbox 网关请求失败'}` }
        return { text: `代码输出：\n${JSON.stringify(r.data, null, 2)}` }
      } catch { return { text: '执行失败：Xbox 网关请求失败' } }
    },
  })

  register({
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
      const owner = await toolSnapshot(runtime, sandboxId)
      if (!owner.ok) return { text: owner.text }
      try {
        const r = await runtime.fetch(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sandboxId}/daemon/fs/readFiles`, { body: { paths: [fp] } })
        if (!r.ok) return { text: `读取失败：${r.message || 'Xbox 网关请求失败'}` }
        const files = r.data?.files || []
        if (!files.length) return { text: '文件为空或不存在' }
        return { text: files[0]?.content || JSON.stringify(files[0]) }
      } catch { return { text: '读取失败：Xbox 网关请求失败' } }
    },
  })

  register({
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
      const owner = await toolSnapshot(runtime, sandboxId)
      if (!owner.ok) return { text: owner.text }
      try {
        const r = await runtime.fetch(owner.cfg.env, owner.cfg, 'POST', `/sandbox/${sandboxId}/daemon/fs/writeFiles`, { body: { files: [{ path: fp, content }] } })
        if (!r.ok) return { text: `写入失败：${r.message || 'Xbox 网关请求失败'}` }
        return { text: `已写入 ${fp}` }
      } catch { return { text: '写入失败：Xbox 网关请求失败' } }
    },
  })

  register({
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
      const owner = await toolSnapshot(runtime, sandboxId)
      if (!owner.ok) return { text: owner.text }
      try {
        const q = new URLSearchParams()
        q.set('path', fp || '.')
        const r = await runtime.fetch(owner.cfg.env, owner.cfg, 'GET', `/sandbox/${sandboxId}/daemon/fs/list?${q}`)
        if (!r.ok) return { text: `列目录失败：${r.message || 'Xbox 网关请求失败'}` }
        const items = r.data?.items || []
        return { text: items.length ? items.map((i) => `${i.type || 'f'} ${i.name}`).join('\n') : '空目录' }
      } catch { return { text: '列目录失败：Xbox 网关请求失败' } }
    },
  })

  trace('AI 工具注册完成：ShYJ-xbox-create / list / status / destroy / restore / run-cmd / run-code / fs-read / fs-write / fs-list')
}
