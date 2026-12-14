/**
 * 主流程编排。
 *
 * 三个动作：organize（整理）、inject（在场）、review（核对）。
 * 所有判断都下沉到实现层和模型，这里只做串联。
 */

import { readAllSessions, unprocessed, renderSessions } from './session.js'
import { verifyQuotes, renderDiff } from './verify.js'
import { probeSources, summarizeProbe, detectWriteBoundary } from './boundary.js'
import { DefaultExtractor } from './extractor.js'
import { DefaultInjector } from './injector.js'
import { DefaultMerger } from './merger.js'
import { injectable } from './types.js'
import { collectFeedback } from './feedback.js'

const EXTRACTORS = { default: () => new DefaultExtractor() }
const INJECTORS = { default: () => new DefaultInjector() }
const MERGERS = { default: () => new DefaultMerger() }

/** 面板要的那份清单。两处出口共用，免得字段又对不上。 */
function mapList(habits) {
  return habits
    .slice()
    .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
    .map((h) => ({
      id: h.id,
      claim: h.claim,
      scope: h.scope,
      confidence: h.confidence,
    }))
}

export class Core {
  constructor({ store, persistence, model, config }) {
    this.store = store
    this.persistence = persistence
    this.model = model
    this.config = config
    this.extractor = (EXTRACTORS[config.extractor] ?? EXTRACTORS.default)()
    this.injector = (INJECTORS[config.injector] ?? INJECTORS.default)()
    this.merger = (MERGERS[config.merger] ?? MERGERS.default)()
  }

  /**
   * 出合并方案：不动数据，只回答"哪几条可以并成一条"。
   * @param {{ signal?: AbortSignal }} [opts]
   */
  async planMerge(opts = {}) {
    const habits = await this.store.loadHabits()
    if (habits.length < 2) return { groups: [], habits }
    const result = await this.merger.merge({
      habits,
      model: this.model,
      signal: opts.signal,
    })
    return { groups: result.groups, habits }
  }

  /** 执行合并：确认后才调。 */
  async applyMerge(groups) {
    return this.store.applyMerges(groups)
  }

  /**
   * 整理：唯一的提炼入口。
   * @param {{ signal?: AbortSignal, onProgress?: (msg: string) => void }} [opts]
   */
  /**
   * 用现成语料整理。organize() 从宿主读会话，这里接收已经读好的会话，
   * 便于对比实验、离线跑、换语料。
   * @param {{sessionId:string, messages:{sessionId:string,messageIdx:number,text:string}[]}[]} corpus
   */
  async organizeCorpus(corpus, opts = {}) {
    const { cursors = {}, existing = [], signal, onProgress } = opts

    const fresh = unprocessed(corpus, cursors)

    if (fresh.length === 0) {
      return {
        empty: true,
        message: '没有新的对话要整理。习惯库是最新的。',
        processedUpto: {},
        result: null,
        dropped: [],
        diff: '',
        scannedSessions: corpus.length,
        freshSessions: 0,
      }
    }

    onProgress?.('提炼中…')
    let rawResult
    try {
      rawResult = await this.extractor.extract({
        newSessions: fresh,
        existingHabits: existing,
        model: this.model,
        signal,
      })
    } catch (e) {
      // 模型没跑通要和"确实没有新习惯"区分开，否则用户会以为是自己没有习惯
      return {
        empty: true,
        failed: true,
        message: `这次没整理成：${e?.message ?? e}`,
        processedUpto: {},
        result: null,
        dropped: [],
        diff: '',
        scannedSessions: corpus.length,
        freshSessions: fresh.length,
      }
    }

    const allMessages = fresh.flatMap((s) => s.messages)
    const { kept, dropped } = verifyQuotes(rawResult, allMessages)

    const processedUpto = Object.fromEntries(
      fresh.map((s) => [s.sessionId, s.messages[s.messages.length - 1].messageIdx]),
    )

    const empty = kept.added.length === 0 && kept.reinforced.length === 0 && kept.conflicted.length === 0
    return {
      empty,
      result: kept,
      dropped,
      processedUpto,
      diff: renderDiff(kept, dropped),
      scannedSessions: corpus.length,
      freshSessions: fresh.length,
      message: empty ? '这次没有找到站得住的新习惯。' : undefined,
    }
  }

  /**
   * 面板要看的几个数：多少会话有没整理过的新内容、记住了几条、各自多少把握。
   * 只统计，不调模型，不写任何东西。
   */
  /**
   * 只读习惯清单，不扫会话。
   * 面板首屏要的是"已记住哪些"，那一步只碰本地文件，是毫秒级的；
   * 而 status() 还要扫全部会话算"几个没整理"，慢的是那一步。
   * 拆开之后清单能立刻出，未整理数后到。
   */
  async list({ force = false } = {}) {
    const habits = await this.store.loadHabits({ force })
    return { ok: true, habits: habits.length, items: mapList(habits) }
  }

  async status({ force = false } = {}) {
    // 两个 force 要一致：一个重读一个读缓存，会拿到不同版本的文件快照。
    const habits = await this.store.loadHabits({ force })
    const cursors = await this.store.loadCursors({ force })

    let fresh = 0
    try {
      const all = await readAllSessions(this.persistence, {
        maxSessions: this.config.maxSessions,
        maxMessagesPerSession: this.config.maxMessagesPerSession,
      })
      fresh = unprocessed(all, cursors).length
    } catch {
      // 读不到会话就只说读不到未整理数（显示"读不到"比显示 0 诚实）。
      // 但习惯清单本身是从本地文件读的，跟会话无关，不能一起丢——
      // 一起丢会让面板一条都显示不出来，连带下面所有操作都做不了。
      return { ok: true, habits: habits.length, fresh: null, list: mapList(habits) }
    }

    return {
      ok: true,
      habits: habits.length,
      fresh,
      list: mapList(habits),
    }
  }

  async organize(opts = {}) {
    const { signal, onProgress } = opts

    const cursors = await this.store.loadCursors()
    const existing = await this.store.loadHabits()

    onProgress?.('扫描会话…')
    const all = await readAllSessions(this.persistence, {
      maxSessions: this.config.maxSessions,
      maxMessagesPerSession: this.config.maxMessagesPerSession,
      signal,
    })
    onProgress?.('看看会话之外还有没有能读的…')
    const boundary = await this.probeQuietly()

    const organized = await this.organizeCorpus(all, { cursors, existing, signal, onProgress })
    return { ...organized, boundary }
  }

  async probeQuietly() {
    try {
      const attempts = await probeSources()
      return { attempts, summary: summarizeProbe(attempts) }
    } catch {
      return { attempts: [], summary: null }
    }
  }

  /** 用户确认后写入。 */
  async commit(organized) {
    await this.store.write(organized.result, organized.processedUpto)
    return this.store.loadHabits()
  }

  /**
   * 在场：组织带习惯的上下文。
   * @param {string} taskText
   * @returns {Promise<string>} 要拼进这一轮的文本块，没有习惯时为空串
   */
  async buildContext(taskText) {
    const habits = await this.store.injectableHabits()
    const usable = injectable(habits)
    if (usable.length === 0) return { block: '', used: [] }
    return this.injector.build({ habits: usable, taskText, model: this.model })
  }

  async review() {
    const habits = await this.store.loadHabits()
    return habits.map((h) => ({
      id: h.id,
      claim: h.claim,
      scope: h.scope,
      confidence: Number((h.confidence ?? 0).toFixed(2)),
      evidence: h.evidence.length,
    }))
  }

  async update(habitId, patch) {
    return this.store.update(habitId, patch)
  }

  async remove(habitId) {
    return this.store.remove(habitId)
  }

  async feedback(habitId, signal, weight, meta) {
    return this.store.recordFeedback(habitId, signal, weight, meta)
  }

  /** 人工设定把握度。设完就从新值继续，不需要撤销。 */
  async setConfidence(habitId, value) {
    return this.store.setConfidence(habitId, value)
  }

  /**
   * 从用户的下一个反应里读反馈信号。
   * @param {{ used: import('../types.js').Habit[], previousReply: string, userText: string }} input
   */
  async collectFeedback(input) {
    return collectFeedback({ ...input, model: this.model })
  }

  async writeBoundary(proposal) {
    return detectWriteBoundary(proposal, this.model)
  }
}

export { readAllSessions, renderSessions }
