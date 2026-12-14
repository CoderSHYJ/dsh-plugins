/**
 * 数据模型。
 *
 * 判断归底模，工程只做搬运：这里只定义"装什么"，不定义"怎么判断"。
 */

/** @typedef {{ quote: string, sessionId: string, messageIdx: number, scope: string }} Evidence */

/** @typedef {{
 *   id: string,
 *   claim: string,
 *   scope: string,
 *   notScope: string[],
 *   evidence: Evidence[],
 *   confidence: number,
 * }} Habit */

/** @typedef {{ sessionId: string, processedUpto: number }} Cursor */

/** @typedef {{ added: Habit[], reinforced: Array<{habitId: string, evidence: Evidence}>, conflicted: Array<{habitId: string, reason: string}> }} ExtractResult */

export const EMPTY_RESULT = () => ({ added: [], reinforced: [], conflicted: [] })

export function newHabit(claim, scope) {
  return {
    id: `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    claim,
    scope: scope ?? '',
    notScope: [],
    evidence: [],
    confidence: 0.5,
  }
}

// 顺带收到两位小数：反馈是加减累加的，0.89 - 0.09 会算出 0.7999999999999999，
// 这个尾巴会一路写进文件、进注入块，也会让"没改过的习惯"看起来被改过。
export const clamp = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100

/** 证据基础分：孤例、单会话、单场景都压上限——这是"宁可少，不可错"的落点。 */
export function baseScore(evidence) {
  const n = evidence.length
  if (n === 0) return 0.05
  const sessions = new Set(evidence.map((e) => e.sessionId)).size
  const scopes = new Set(evidence.map((e) => e.scope || '')).size

  let score = 0.15 + 0.13 * Math.min(n, 4) + 0.12 * Math.min(Math.max(sessions - 1, 0), 3)
  if (n === 1) score = Math.min(score, 0.4)
  if (sessions === 1) score = Math.min(score, 0.5)
  if (scopes === 1 && n >= 3) score = Math.min(score, 0.55)
  return Math.min(score, 0.92)
}

/**
 * 新条目第一次给出把握度：只看证据有多硬。
 *
 * 之后一律直接改 confidence 本身 —— 反馈、冲突、衰减、手动都只改这个值，
 * 不再回头拿证据重算，否则人改过的数会被下一次调整算回去。
 */
export function computeConfidence(h) {
  return clamp(baseScore(h.evidence), 0.05, 0.95)
}

/** 低于这个把握度就不参考：证据太弱或被打过太多次否定。 */
export const MIN_INJECT_CONFIDENCE = 0.2

/** 无场景 ⇒ 弱证据。 */
export function effectiveConfidence(h) {
  if (!h.scope || !h.scope.trim()) return Math.min(h.confidence, 0.5)
  return h.confidence
}

/** 能进"在场"的习惯：把握度过关。 */
export function injectable(habits) {
  return habits.filter((h) => effectiveConfidence(h) >= MIN_INJECT_CONFIDENCE)
}

/** 本地时间，带时区偏移。日志给人看，不能用 UTC。 */
export function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  const off = -d.getTimezoneOffset()
  const abs = Math.abs(off)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off >= 0 ? '+' : '-'}${p(Math.floor(abs / 60))}:${p(abs % 60)}`
}
