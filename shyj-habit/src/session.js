/**
 * 会话读取与清洗。
 *
 * 数据源走 ctx.sessionPersistence（宿主的持久化服务），不自己解压 zstd。
 * 唯一的工程职责：把 user/message 里混着的系统注入剔掉，只留用户真实表达。
 */

/** 系统注入的识别规则。命中即丢弃——这是"不把噪音当用户表达"的唯一防线。 */
const NOISE_PATTERNS = [
  /^Current runtime context/i,
  /^<system-reminder>/i,
  /^<available_skills>/i,
  /^<available-skills>/i,
  /^Time sampled while preparing/i,
  /^This is an automatically generated checkpoint/i,
  /^Agent [0-9a-f-]{36} sent a message:/i,
  /^Team message from/i,
  /^Previous assistant reply/i,
  /^\[tool result\]/i,
  /^The approval policy changed/i,
  /^Background subagent [0-9a-f-]{36}/i,
  /^Its closing message:/i,
  /^Subagent [0-9a-f-]{36}/i,
]

/**
 * 用户写的很短的话（"灾民"、"重启了"、"只回复：ok"）是真实表达，不能按长度丢。
 * 长度阈值只用来挡空白和纯符号。
 */
const MIN_LENGTH = 1

/**
 * 凭据类内容的特征。这类内容一旦进了模型上下文就有泄露风险，
 * 与"记住习惯"无关，宁可错杀。
 */
const SECRET_PATTERNS = [
  /BEGIN [A-Z ]*PRIVATE KEY/,
  /certificate-authority-data:\s*[A-Za-z0-9+/=]{40,}/,
  /client-key-data:\s*[A-Za-z0-9+/=]{40,}/,
  /-----BEGIN CERTIFICATE-----/,
]

export function isNoise(text) {
  const t = text.trim()
  if (t.length < MIN_LENGTH) return true
  if (!/[\p{L}\p{N}]/u.test(t)) return true
  if (SECRET_PATTERNS.some((re) => re.test(t))) return true
  return NOISE_PATTERNS.some((re) => re.test(t))
}

/** 从 UserMessage 里抽纯文本。 */
export function textOf(message) {
  const content = message?.content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n')
}

/**
 * 读一个会话的日志，返回清洗后的用户消息。
 * @param {object} persistence ctx.sessionPersistence
 * @param {string} sessionId
 * @param {{ maxMessages?: number, signal?: AbortSignal }} [opts]
 */
export async function readSessionUserMessages(persistence, sessionId, opts = {}) {
  const handle = await persistence.open(sessionId, 'read', { signal: opts.signal })
  try {
    const { events } = await handle.read(undefined, undefined, { signal: opts.signal })
    const out = []
    let idx = 0
    for (const event of events) {
      if (event.type !== 'user/message') continue
      const text = textOf(event.data)
      idx += 1
      if (isNoise(text)) continue
      out.push({ sessionId, messageIdx: idx, seq: event.seq, text: text.trim() })
    }
    const cap = opts.maxMessages ?? 80
    return out.length > cap ? out.slice(-cap) : out
  } finally {
    await handle.close()
  }
}

/**
 * 读某个会话里最后一轮助理的可见回答。
 *
 * 只要 text 块：reasoning 是思考过程，tool-call 是动作，都不是"助理说了什么"。
 * 用户判断一条习惯对不对，看的是最终那段话。
 *
 * @param {object} persistence
 * @param {string} sessionId
 * @param {{ signal?: AbortSignal }} [opts]
 */
export async function readLastAssistantReply(persistence, sessionId, opts = {}) {
  const handle = await persistence.open(sessionId, 'read', { signal: opts.signal })
  try {
    const { events } = await handle.read(undefined, undefined, { signal: opts.signal })
    // 从后往前找第一条：判定跑在后台，等它执行时本轮用户消息可能已经落盘，
    // 从前往后取最后一条会读到更新的一轮。要的是紧挨着本轮之前的那条回答。
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const event = events[i]
      if (event.type !== 'assistant/message') continue
      const content = event.data?.message?.content
      if (!Array.isArray(content)) continue
      const text = content
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n')
        .trim()
      if (text) return text
    }
    return ''
  } finally {
    await handle.close()
  }
}

/**
 * 读全部会话（按创建时间倒序，取最近 N 个）。
 * @param {object} persistence
 * @param {{ maxSessions?: number, maxMessagesPerSession?: number, signal?: AbortSignal, exclude?: Set<string> }} [opts]
 */
export async function readAllSessions(persistence, opts = {}) {
  const snapshots = await persistence.list({ signal: opts.signal })
  const sorted = [...snapshots].sort((a, b) => (b.header?.createdAt ?? 0) - (a.header?.createdAt ?? 0))
  const cap = opts.maxSessions ?? 200
  const picked = sorted.slice(0, cap)

  const sessions = []
  for (const snap of picked) {
    const id = String(snap.header.id)
    if (opts.exclude?.has(id)) continue
    try {
      const messages = await readSessionUserMessages(persistence, snap.header.id, {
        maxMessages: opts.maxMessagesPerSession,
        signal: opts.signal,
      })
      if (messages.length > 0) sessions.push({ sessionId: id, header: snap.header, messages })
    } catch {
      // 单个会话读不出来不影响整体整理
    }
  }
  return sessions
}

/** 按游标过滤出未处理部分。冷启动时游标为空 → 全量。 */
export function unprocessed(sessions, cursors) {
  const out = []
  for (const s of sessions) {
    const cursor = cursors[s.sessionId]
    const upto = cursor?.processedUpto ?? 0
    const fresh = s.messages.filter((m) => m.messageIdx > upto)
    if (fresh.length > 0) out.push({ ...s, messages: fresh })
  }
  return out
}

/** 渲染成给模型看的文本块。 */
export function renderSessions(sessions, budget = 60000) {
  const parts = []
  let used = 0
  for (const s of sessions) {
    const header = `### 会话 ${s.sessionId}\n`
    const body = s.messages.map((m) => `[${m.sessionId}#${m.messageIdx}] ${m.text}`).join('\n')
    const block = `${header}${body}\n`
    if (used + block.length > budget) break
    parts.push(block)
    used += block.length
  }
  return parts.join('\n')
}
