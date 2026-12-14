/**
 * 存储实现：JSON 文件 + 原子写。
 *
 * 工程职责只有读写和合并，不做任何判断。
 */

import { readFile, writeFile, rename, mkdir, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { clamp, computeConfidence, effectiveConfidence, newHabit, EMPTY_RESULT, stamp } from './types.js'

const EMPTY_STORE = () => ({ version: 1, habits: [], cursors: {} })

export class FileStore {
  /** @param {{ dataDir: string }} opts */
  constructor({ dataDir }) {
    this.dir = dataDir
    this.file = join(dataDir, 'habits.json')
    // 把握度变更日志单独一个文件：可以随时删，不影响习惯库本身
    this.logFile = join(dataDir, 'confidence.log')
    this.cache = null
    this.pending = []
  }

  /**
   * 读习惯库。force 为真时丢掉缓存重读文件。
   *
   * 面板上的"刷新"要的是文件里的最新内容，而缓存只在插件自己写入时更新；
   * 文件被外部改动过（另一个进程、手工编辑、备份恢复）时，不重读就一直是旧的。
   */
  async load({ force = false } = {}) {
    if (this.cache && !force) return this.cache
    try {
      const raw = await readFile(this.file, 'utf8')
      const parsed = JSON.parse(raw)
      // 把握度非有限的条目一律不认：读进来是 null/NaN 就会一路算错到界面，
      // 而这种脏值只可能来自外部改文件，正常写入路径不会产生。
      const habits = (parsed.habits ?? []).filter((h) => Number.isFinite(h.confidence))
      this.cache = { ...EMPTY_STORE(), ...parsed, habits, cursors: parsed.cursors ?? {} }
    } catch {
      this.cache = EMPTY_STORE()
    }
    return this.cache
  }

  /**
   * 原子写：先写临时文件再 rename，防止中途崩溃损坏。
   *
   * 必须串行：临时文件名是固定的，两次写同时跑会互相覆盖，
   * 后 rename 的那个把前一个的结果冲掉。后台的反馈判定和面板操作
   * 会同时触发写入，所以这里排队。
   */
  /**
   * 改一条习惯的把握度，并把「谁改的、从多少到多少」记进 confidence.log。
   *
   * 所有改值都必须走这里，否则事后查不到这 0.3 是谁扣的。
   * 值没变（比如已在下限还要再扣）就不记，避免日志里堆一堆空条目。
   *
   * @param {object} h 习惯对象（就地改）
   * @param {number} next 目标值
   * @param {{ source: 'feedback'|'conflict'|'reinforce'|'merge'|'create'|'manual'|'edit',
   *           reason?: string, sessionId?: string, messageIdx?: number, weight?: number }} how
   */
  logChange(h, next, how) {
    const from = Math.round((h.confidence ?? 0) * 100) / 100
    const to = Math.round(next * 100) / 100
    h.confidence = next
    if (from === to) return
    this.pending.push({
      habitId: h.id,
      claim: h.claim,
      source: how.source,
      from,
      to,
      delta: Math.round((to - from) * 100) / 100,
      ...(how.weight === undefined ? {} : { weight: how.weight }),
      ...(how.sessionId === undefined ? {} : { sessionId: how.sessionId }),
      ...(how.messageIdx === undefined ? {} : { messageIdx: how.messageIdx }),
      ...(how.reason ? { reason: String(how.reason).slice(0, 300) } : {}),
    })
  }

  /** 把攒下的变更一次性追加到日志。由 persist() 顺带调用。 */
  async flushLog() {
    const rows = this.pending
    if (rows.length === 0) return
    this.pending = []
    const at = stamp()
    const text = rows.map((r) => JSON.stringify({ at, ...r })).join('\n') + '\n'
    try {
      await mkdir(this.dir, { recursive: true })
      await appendFile(this.logFile, text, 'utf8')
    } catch { /* 日志丢了不影响习惯库 */ }
  }

  /** 读变更日志，倒序（新的在前）。文件不存在就是空。 */
  async readLog({ limit = 200 } = {}) {
    let text = ''
    try { text = await readFile(this.logFile, 'utf8') } catch { return [] }
    const rows = []
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      try { rows.push(JSON.parse(line)) } catch { /* 坏行跳过 */ }
    }
    return rows.slice(-limit).reverse()
  }

  /** 清空变更日志。习惯库不受影响。 */
  async clearLog() {
    this.pending = []
    await mkdir(this.dir, { recursive: true })
    await writeFile(this.logFile, '', 'utf8')
  }

  async persist() {
    const run = async () => {
      await mkdir(this.dir, { recursive: true })
      const tmp = `${this.file}.tmp`
      await writeFile(tmp, JSON.stringify(this.cache, null, 2), 'utf8')
      await rename(tmp, this.file)
      // 习惯库落盘成功后再记日志，顺序反了会出现"记了但没改"的假账
      await this.flushLog()
    }
    // 串成一条链，后一个等前一个结束
    const next = (this.writing ?? Promise.resolve()).then(run, run)
    // 吞掉链上的错误，避免一次失败让后续所有写都被 rejects 传染
    this.writing = next.catch(() => {})
    return next
  }

  async loadHabits({ force = false } = {}) {
    // 只读，不做任何计算。把握度只由反馈、冲突、手动改这三种动作直接改。
    const store = await this.load({ force })
    return store.habits
  }

  async loadCursors({ force = false } = {}) {
    const store = await this.load({ force })
    return store.cursors
  }

  /**
   * 写入一次整理结果 + 推进游标。
   * @param {import('./types.js').ExtractResult} result
   * @param {Record<string, number>} processedUpto 每个会话处理到第几条
   */
  async write(result = EMPTY_RESULT(), processedUpto = {}) {
    const store = await this.load()
    const byId = new Map(store.habits.map((h) => [h.id, h]))

    for (const habit of result.added) {
      const h = { ...newHabit(habit.claim, habit.scope), ...habit, evidence: habit.evidence ?? [] }
      // 调用方给了分就用它的；没给说明还没算过，这时候才第一次算。
      if (habit.confidence === undefined) h.confidence = computeConfidence(h)
      // 创建也记一条：从 0 到这个初始分，能看出这条一开始值多少
      this.pending.push({ habitId: h.id, claim: h.claim, source: 'create', from: 0,
        to: Math.round(h.confidence * 100) / 100,
        delta: Math.round(h.confidence * 100) / 100,
        reason: `新记一条，证据 ${h.evidence.length} 条` })
      store.habits.push(h)
      byId.set(h.id, h)
    }

    for (const { habitId, evidence } of result.reinforced ?? []) {
      const h = byId.get(habitId)
      if (!h) continue
      if (evidence && !h.evidence.some((e) => e.quote === evidence.quote)) {
        h.evidence.push(evidence)
      }
      this.logChange(h, clamp(h.confidence + 0.1, 0.05, 0.95), {
        source: 'reinforce', weight: 0.1, reason: '整理时又被确认一次',
        ...(evidence?.sessionId ? { sessionId: evidence.sessionId } : {}),
        ...(evidence?.messageIdx === undefined ? {} : { messageIdx: evidence.messageIdx }),
      })
    }

    // 冲突不把习惯一棍子打死，只记一次否定让把握度往下走。
    // 打到多少次算没有参考价值，交给 MIN_INJECT_CONFIDENCE 判断，不在这里定。
    for (const { habitId, weight } of result.conflicted ?? []) {
      const h = byId.get(habitId)
      if (!h) continue
      // 冲突也是底模判的，它给的 strength 决定扣多少；没给按 0.25（比普通否定重一点）
      this.logChange(h, clamp(h.confidence - (weight ?? 0.25), 0.05, 0.95), {
        source: 'conflict', weight: weight ?? 0.25, reason: '整理时判定与已有习惯冲突',
      })
    }

    for (const [sessionId, upto] of Object.entries(processedUpto)) {
      const prev = store.cursors[sessionId]
      store.cursors[sessionId] = {
        sessionId,
        processedUpto: Math.max(upto, prev?.processedUpto ?? 0),
      }
    }

    await this.persist()
    return store
  }

  /**
   * @param {string} habitId
   * @param {'positive'|'negative'} signal
   * @param {number} [weight] 这次信号有多强，0.1 ~ 1；不传走旧默认值
   * @param {{ why?: string, sessionId?: string, messageIdx?: number }} [meta] 来源，只进日志
   */
  async recordFeedback(habitId, signal, weight, meta) {
    const store = await this.load()
    const h = store.habits.find((x) => x.id === habitId)
    if (!h) return false
    // 一次反馈就改一次值。强度用完即弃，不在库里留累计权重。
    const delta = signal === 'positive' ? (weight ?? 0.1) : -(weight ?? 0.15)
    this.logChange(h, clamp(h.confidence + delta, 0.05, 0.95), {
      source: 'feedback', weight: Math.abs(delta), reason: `${signal === 'positive' ? '符合' : '不符合'}：${meta?.why ?? ''}`.trim(),
      ...(meta?.sessionId ? { sessionId: meta.sessionId } : {}),
      ...(meta?.messageIdx === undefined ? {} : { messageIdx: meta.messageIdx }),
    })
    await this.persist()
    return true
  }

  /**
   * 应用一组合并：每组生成一条新习惯，然后删掉被并掉的旧条目。
   * 证据条数累加到新条上，所以合并本身不降把握。
   *
   * @param {{ ids: string[], claim: string, scope?: string }[]} groups
   */
  async applyMerges(groups) {
    const store = await this.load()
    const applied = []
    const dropped = []

    // 已经被前面某组合并掉的 id 不能再进后面的组：那些记录已经不在了。
    // 去重后不足两条的组直接跳过，它剩下的成员留在原地不动 —— 跳过不等于删掉。
    const taken = new Set()
    for (const g of groups) {
      const members = store.habits.filter((h) => g.ids.includes(h.id) && !taken.has(h.id))
      if (members.length < 2) continue
      for (const h of members) taken.add(h.id)

      // 证据全部并过来，不是取最多的那条
      const evidence = members.flatMap((h) => (Array.isArray(h.evidence) ? h.evidence : []))
      const merged = { ...newHabit(g.claim, g.scope ?? ''), evidence }
      // 合并后的把握不低于成员里最高的那条，再按证据量略微抬一点。
      // 不能按空证据重算——那会把一条已确认的习惯打回最低。
      const top = Math.max(...members.map((h) => h.confidence ?? 0))
      const boost = Math.min(0.05, 0.01 * (members.length - 1))
      const mergedConf = Math.round(Math.min(0.95, top + boost) * 100) / 100
      this.logChange(merged, mergedConf, {
        source: 'merge', reason: `合并 ${members.map((h) => h.id).join(' + ')}`,
      })

      store.habits = store.habits.filter((h) => !g.ids.includes(h.id))
      store.habits.push(merged)
      applied.push(merged)
      dropped.push(...members)
    }

    if (applied.length > 0) await this.persist()
    return { applied, dropped, habits: store.habits }
  }

  /** 改一条习惯的主张/范围。只改给的字段，其余不动。 */
  async update(habitId, patch = {}) {
    const store = await this.load()
    const h = store.habits.find((x) => x.id === habitId)
    if (!h) return null
    if (typeof patch.claim === 'string' && patch.claim.trim()) h.claim = patch.claim.trim()
    if (typeof patch.scope === 'string') h.scope = patch.scope.trim()
    // 本人改过的内容等于重新确认一次，不按零证据重算
    if (patch.claim !== undefined || patch.scope !== undefined) {
      this.logChange(h, Math.max(h.confidence, 0.8), { source: 'edit', reason: '本人改了内容' })
    }
    await this.persist()
    return h
  }

  /** 人手动设定把握度，直接覆盖。 */
  async setConfidence(habitId, value) {
    const store = await this.load()
    const h = store.habits.find((x) => x.id === habitId)
    if (!h) return null
    const target = Number(value)
    if (!Number.isFinite(target)) return null
    this.logChange(h, Math.min(0.95, Math.max(0.05, target)), { source: 'manual', reason: '人工设定' })
    await this.persist()
    return h
  }

  async remove(habitId) {
    const store = await this.load()
    const before = store.habits.length
    store.habits = store.habits.filter((h) => h.id !== habitId)
    if (store.habits.length === before) return false
    await this.persist()
    return true
  }

  async injectableHabits() {
    return this.loadHabits()
  }
}
