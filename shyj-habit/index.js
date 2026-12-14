/**
 * Recall —— 长期记住你是个什么样的人，并在回答时参考这些习惯。
 *
 * Host 半边：整理会话、注入习惯、提供工具入口。
 *
 * 三层插槽：Extractor（了解）/ Injector（在场）/ Store（记忆）。
 * 换任一层只需改 config 里的名字，核心代码不动。
 */

import { join } from 'node:path'
import { homedir } from 'node:os'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { Model } from './src/model.js'
import { FileStore } from './src/store.js'
import { Core } from './src/core.js'
import { readLastAssistantReply } from './src/session.js'
import { stamp } from './src/types.js'

export const inject = ['llm', 'sessionPersistence', 'tools', 'commands']

/** 主面板的 HTTP 路由。客户端用相对路径 fetch，和宿主同源。 */
const API_BASE = '/api/shyj-habit'


/** 模型选择的兜底来源：工具调用里没有 modelSelection，走宿主默认模型。 */
const defaultSelection = (ctx) => {
  try {
    return ctx.get('agentDefaultModel')?.currentSelection()
  } catch {
    return undefined
  }
}

const DEFAULTS = {
  provider: 'dongcc',
  model: 'DeepSeek-V4.1-Flash-A-joybuilder',
  extractor: 'default',
  injector: 'default',
  maxSessions: 200,
  maxMessagesPerSession: 80,
  dataDir: '',
}

/** 工具统一出口：一段文本。 */
const TEXT_OUTPUT = {
  schema: {
    type: 'object',
    properties: { text: { type: 'string' } },
    required: ['text'],
  },
  render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
}

function textOfMessage(message) {
  const content = message?.content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter((b) => b?.type === 'text')
    .map((b) => b.text)
    .join('\n')
}

export function apply(ctx, rawConfig = {}) {
  const config = { ...DEFAULTS, ...rawConfig }
  const dataDir = config.dataDir?.trim() || join(homedir(), '.dsh', 'shyj-habit')
  const store = new FileStore({ dataDir })
  /** 已展示 diff、等待确认的整理结果。只在内存里，插件重载即清空。 */
  let pending = null
  // 上一轮注入了哪几条习惯，供下一轮读反馈信号
  let lastInjection = null
  // 上一轮的把握度调整，等下一轮开口时播报（判定要 1.9 秒，当轮赶不上）
  let pendingNotice = null
  // 合并方案单独一个槽位：它和整理是两件事，互不覆盖
  let mergePending = null
  /**
   * 上一次整理扫过哪些会话、各自处理到哪。
   * 空结果时 pending 不保存（没有要确认的习惯），但"这批看过没看过"仍要问用户，
   * 所以 cursor 单独存一份，供 /shyj-habit-accept 使用。
   */
  let lastScan = null

  // ──「回答时参考习惯」开关 ─────────────────────────────────────
  // 默认开。用户关掉后，习惯仍留在库里，只是不再塞进上下文。
  // 落盘是为了重启后保持，避免"我说过关了，重开又偷偷开回来"。
  const toggleFile = join(dataDir, 'settings.json')
  const readSettings = () => {
    try {
      return { injectEnabled: true, ...JSON.parse(readFileSync(toggleFile, 'utf8')) }
    } catch {
      return { injectEnabled: true }
    }
  }
  const writeSettings = (next) => {
    try {
      mkdirSync(dataDir, { recursive: true })
      writeFileSync(toggleFile, JSON.stringify(next, null, 2))
      return true
    } catch {
      return false
    }
  }
  let settings = readSettings()

  // ── 给界面读的结果文件 ─────────────────────────────────────────
  // commands.execute 只回 {ok:true}，命令的 text 到不了界面；
  // 界面读不了会话事件（command/done 是 log-only），所以每个命令把自己的
  // 结果落一份到 ui-state.json，界面用普通文件读取拿。
  const uiStateFile = join(dataDir, 'ui-state.json')
  const trace = (what) => {
    try {
      mkdirSync(dataDir, { recursive: true })
      writeFileSync(join(dataDir, 'trace.log'), `${stamp()} ${what}\n`, { flag: 'a' })
    } catch {}
  }
  /**
   * 清空 trace.log。
   *
   * 面板每次打开都会调 status，而 status 是面板初始化时必然执行的第一条命令，
   * 所以这里是"每次点开新建"的落点：日志只反映本次打开之后发生了什么，
   * 不会被历史记录淹没，文件也不会无限增长。
   */
  const resetTrace = () => {
    try {
      mkdirSync(dataDir, { recursive: true })
      writeFileSync(join(dataDir, 'trace.log'), '', 'utf8')
    } catch {}
  }
  const publish = (channel, payload) => {
    try {
      mkdirSync(dataDir, { recursive: true })
      let prev = {}
      try { prev = JSON.parse(readFileSync(uiStateFile, 'utf8')) } catch {}
      writeFileSync(uiStateFile, JSON.stringify({ ...prev, [channel]: { at: Date.now(), payload } }, null, 2))
    } catch (e) {
      ctx.logger?.warn?.(`[shyj-habit] 界面结果没写出去：${e?.message ?? e}`)
    }
  }

  /**
   * 把界面传来的「要保留的下标」应用到 pending 上。
   * 不传或传空 = 全收（默认全接受）；下标越界直接判非法，不猜。
   * @returns {object|null} 过滤后的 organize 结果，非法时 null
   */
  const parsePicks = (rawInput, organized) => {
    const text = String(rawInput ?? '').trim()
    const addedAll = organized.result?.added ?? []
    const reinforcedAll = organized.result?.reinforced ?? []
    const conflictedAll = organized.result?.conflicted ?? []
    // 不传参数 = 全收新增和强化，但冲突默认不采纳：
    // 冲突会扣掉已有习惯的把握度，属于"否定"，不能默认发生。
    if (text === '') {
      return {
        ...organized,
        result: { ...organized.result, conflicted: [] },
      }
    }

    // 两种写法都认：
    //   "0,2"                              —— 只挑新增（旧格式，从命令行用）
    //   "--added 0,2 --reinforced 1"       —— 面板用，两类各自勾选
    let addedIdx
    let reinforcedIdx
    let conflictedIdx
    const readList = (raw) =>
      String(raw ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x !== '')
        .map((x) => Number(x))

    if (text.includes('--added') || text.includes('--reinforced') || text.includes('--conflicted')) {
      const grab = (flag) => {
        const m = text.match(new RegExp(`${flag}\\s+([\\d,\\s]*)`))
        return m ? readList(m[1]) : []
      }
      addedIdx = grab('--added')
      reinforcedIdx = grab('--reinforced')
      conflictedIdx = grab('--conflicted')
    } else {
      addedIdx = readList(text)
      reinforcedIdx = reinforcedAll.map((_, i) => i)
      conflictedIdx = []
    }

    if (addedIdx.some((n) => !Number.isInteger(n) || n < 0 || n >= addedAll.length)) return null
    if (reinforcedIdx.some((n) => !Number.isInteger(n) || n < 0 || n >= reinforcedAll.length)) return null
    if (conflictedIdx.some((n) => !Number.isInteger(n) || n < 0 || n >= conflictedAll.length)) return null

    const keepAdded = new Set(addedIdx)
    const keepReinforced = new Set(reinforcedIdx)
    const keepConflicted = new Set(conflictedIdx)
    return {
      ...organized,
      result: {
        ...organized.result,
        added: addedAll.filter((_, i) => keepAdded.has(i)),
        reinforced: reinforcedAll.filter((_, i) => keepReinforced.has(i)),
        conflicted: conflictedAll.filter((_, i) => keepConflicted.has(i)),
      },
    }
  }

  /** 每次调用重新解析：改一行配置就是换底模。 */
  const makeCore = (modelSelection) => {
    const provider = config.provider?.trim() || modelSelection?.provider
    const model = config.model?.trim() || modelSelection?.model
    if (!provider || !model) return null
    return new Core({
      store,
      persistence: ctx.sessionPersistence,
      model: new Model({ llm: ctx.llm, provider, model }),
      config,
    })
  }

  /**
   * 读上一轮的反馈信号并落到习惯库。
   *
   * 判不出来是常态，不要当成失败：用户接着说别的事，说明那条习惯既没被认可也没被反驳。
   * 只有模型明确给出 positive/negative 才写。
   */
  const collectAndApplyFeedback = async (core, userText) => {
    if (!lastInjection || lastInjection.used.length === 0) return
    if (lastInjection.consumed) return

    const sessionId = lastInjection.sessionId
    if (!sessionId) return

    // 先把状态取出来再作废：后台跑的时候，下一轮可能已经开始并覆盖 lastInjection。
    // 不传本轮的 signal —— 本轮结束会 abort 它，后台任务会跟着被掐断。
    const { used } = lastInjection
    lastInjection.consumed = true

    const previousReply = await readLastAssistantReply(ctx.sessionPersistence, sessionId)
    if (!previousReply) return

    const { signals } = await core.collectFeedback({ used, previousReply, userText })

    if (signals.length === 0) {
      trace('反馈：无信号')
      return
    }

    const written = []
    const lines = [] // 播报给用户看的明细
    // 日志里写主张而不是 id：h-mw4m61 这种人对不上号
    const claimOf = new Map(used.map((h) => [h.id, h.claim]))
    const confOf = new Map((await core.review()).map((h) => [h.id, h.confidence]))
    for (const { habitId, signal, weight, why } of signals) {
      const before = confOf.get(habitId)
      const ok = await core.feedback(habitId, signal, weight, { why, sessionId })
      if (!ok) continue
      const after = (await core.review()).find((h) => h.id === habitId)?.confidence
      const label = (claimOf.get(habitId) ?? habitId).slice(0, 20)
      const delta = before !== undefined && after !== undefined
        ? ` ${before.toFixed(2)}→${after.toFixed(2)}`
        : ''
      written.push(`${signal === 'negative' ? '−' : '+'}${weight}`)
      const sign = signal === 'negative' ? '↓' : '↑'
      const range = before !== undefined && after !== undefined ? ` ${before.toFixed(2)}→${after.toFixed(2)}` : ''
      lines.push(`${sign} ${label}${range}`)
      trace(`反馈：${label} ${signal} 权重 ${weight}${delta}（${why}）`)
    }
    if (written.length > 0) trace(`反馈写入 ${written.length} 条：${written.join(' ')}`)
    // 留给下一轮播报：判定是后台跑的，这一轮的对话已经发出去了，赶不上
    if (lines.length > 0) pendingNotice = lines.join('　')
  }

  // ── 在场：每轮把习惯作为前提塞进上下文 ─────────────────────────────
  ctx.on('agent/pre-step', async (payload, next) => {
    // 整个函数包在 try 里：注入是锦上添花，任何情况都不能让这一轮跑不起来。
    let decision
    try {
      decision = await next()
    } catch (e) {
      trace(`pre-step next() 抛错：${e?.message ?? e}\n${e?.stack ?? ''}`)
      throw e
    }

    if (decision === undefined || decision === null) {
      // 链条下游给了空值。原样返回 undefined 会让宿主在读 decision.kind 时崩掉这一轮，
      // 所以这里补一个合法的 enter：用本轮原本要进入的消息，行为等同于"不干预"。
      const fallback = { kind: 'enter', messages: payload?.messages ?? [] }
      trace(`pre-step next() 返回了空值（${typeof decision}），补成 enter 放行，${fallback.messages.length} 条消息`)
      return fallback
    }

    trace(`pre-step kind=${decision.kind} 开关=${settings.injectEnabled} 候选消息=${decision.messages?.length ?? '?'}`)

    try {
      if (decision.kind !== 'enter') return decision
      if (!settings.injectEnabled) return decision

      const core = makeCore(payload.modelSelection)
      if (!core) return decision

      const taskText = (decision.messages ?? []).map(textOfMessage).join('\n').slice(0, 2000)
      if (!taskText.trim()) return decision

      // 反馈判定放后台跑，不阻塞这一轮。
      //
      // 判一次要调底模，实测约 1.9 秒。卡在这里等于让用户每次说话都多等两秒，
      // 而这两秒里他看不到任何东西。判定结果只影响习惯库的把握值，
      // 对当前这轮回答没有作用，所以没必要等。
      //
      // 用 void 而不是 await：异常必须在内部接住，否则会变成未处理的 rejection。
      void collectAndApplyFeedback(core, taskText).catch((e) => {
        // 判失败不影响这一轮，但要留痕，不能装作没发生
        trace(`反馈判定失败：${e?.message ?? e}`)
      })

      const { block, used } = await core.buildContext(taskText)
      if (!block) return decision

      // 记下这一轮参考了哪几条：下一轮要靠它判断用户的反应
      // 会话 id 在 agent.id 上，不是 agent.sessionId（实测 payload 里没有后者）
      lastInjection = { sessionId: payload?.agent?.id ?? '', used: used ?? [], turn: payload?.turn }

      trace(`pre-step 注入 ${block.length} 字，参考 ${used?.length ?? 0} 条`)

      // 保留原消息与全部字段，只在最前面加一段上下文。
      //
      // 这条消息必须是完整形态：宿主 agent-loop 会逐条读 message.source.kind，
      // 少一个 source 字段就会在注入成功后崩掉整轮（Cannot read properties of
      // undefined (reading 'kind')）。id 也按宿主 createMessage 的做法自己补。
      const injected = {
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: block }],
        source: {
          kind: 'shyj-habit/context',
          form: 'context',
          summary: `参考 ${(block.match(/^- /gm) ?? []).length} 条习惯`,
        },
      }
      // 上一轮的调整结果：判定跑在后台，但那轮的对话早已发出，宿主也不渲染这里插入的消息，
      // 所以只作为上下文交给模型，界面上要看调整结果得去「整理习惯」面板的变更记录。
      const extra = []
      if (pendingNotice) {
        extra.push({
          id: randomUUID(),
          role: 'user',
          content: [{ type: 'text', text: `【习惯插件】上轮调整：${pendingNotice}` }],
          source: { kind: 'shyj-habit/notice', form: 'notice', summary: '习惯插件提醒' },
        })
        trace(`播报上轮调整：${pendingNotice}`)
        pendingNotice = null
      }
      return { ...decision, messages: [injected, ...extra, ...decision.messages] }
    } catch (e) {
      // 注入失败绝不阻断正常对话，但要留痕
      trace(`pre-step 注入失败（已跳过，不影响对话）：${e?.message ?? e}`)
      return decision
    }
  })

  // ── 整理 ─────────────────────────────────────────────────────────
  ctx.tools.register({
    name: 'shyj_habit_organize',
    description:
      '整理这个人的历史会话，归纳他做事的习惯。只在他要求整理时才调用。首次调用返回简表 diff 供他确认，确认后带 confirm=true 再调一次才真正写入。',
    parameters: {
      type: 'object',
      properties: {
        confirm: {
          type: 'boolean',
          description: 'false 或省略＝只给 diff 不写入；true＝写入（必须是他明确确认之后）。',
        },
      },
    },
    output: TEXT_OUTPUT,
    async execute(args, exec) {
      const core = makeCore(defaultSelection(ctx))
      if (!core) return { text: '没有可用的模型配置。' }

      const organized = await core.organize({ signal: exec?.signal })

      if (organized.failed) return { text: organized.message }

      if (args?.confirm === true) {
        if (!organized.result) return { text: organized.message ?? '这次没有找到新习惯。' }
        if (organized.empty) {
          // 空的也推进游标，避免下次重复扫同一段
          await store.write(undefined, organized.processedUpto, [])
          return { text: '这次没有找到站得住的新习惯。' }
        }
        const habits = await core.commit(organized)
        return { text: `已写入。当前共 ${habits.length} 条习惯，本会话立即生效。` }
      }

      if (organized.empty) return { text: organized.message ?? '这次没有找到站得住的新习惯。' }

      const parts = []
      if (organized.boundary?.summary) {
        parts.push(
          `会话扫完了（${organized.freshSessions} 个有新内容，共 ${organized.scannedSessions} 个）。\n` +
            `有些事你做完未必写在对话里，可能顺口提过别的地方。我刚试着读了——` +
            `读不了：${organized.boundary.summary}。\n` +
            `所以这轮只能基于这个助手里的对话整理。你知道我漏了什么就好。`,
        )
      } else {
        parts.push(`扫完了 ${organized.freshSessions} 个有新内容的会话（共 ${organized.scannedSessions} 个）。`)
      }
      parts.push('', organized.diff, '', '确认的话我写进去，立刻对本会话生效。')
      return { text: parts.join('\n') }
    },
  })

  // ── 核对与反悔 ───────────────────────────────────────────────────
  ctx.tools.register({
    name: 'shyj_habit_manage',
    description:
      '查看、删除或纠正已经记住的习惯。他想看自己有哪些习惯，或说某条不对时调用。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'remove', 'wrong', 'set'],
          description: 'list 查看全部；remove 删除；wrong 标记这条不对（降权，不删）；set 手动设把握度（0.05~0.95）',
        },
        habitId: { type: 'string', description: 'action 为 remove / wrong / set 时必填' },
        confidence: {
          type: 'number',
          description: 'action 为 set 时必填：0.05~0.95 之间',
        },
      },
      required: ['action'],
    },
    output: TEXT_OUTPUT,
    async execute(args, exec) {
      const core = makeCore(defaultSelection(ctx))
      if (!core) return { text: '没有可用的模型配置。' }

      if (args?.action === 'list') {
        const habits = await core.review()
        if (habits.length === 0) return { text: '还没有记住任何习惯。' }
        const lines = habits.map(
          (h) =>
            `- [${h.id}] ${h.claim}\n  范围：${h.scope || '未说明'}｜把握：${h.confidence}｜依据 ${h.evidence} 条`,
        )
        return { text: `${habits.length} 条习惯：\n${lines.join('\n')}` }
      }

      if (!args?.habitId) return { text: '需要 habitId。' }

      if (args.action === 'remove') {
        const ok = await core.remove(args.habitId)
        return { text: ok ? '已删除，以后不再参考。' : '没找到这条。' }
      }

      if (args.action === 'set') {
        if (args.confidence === undefined) return { text: '需要 confidence（0.05~0.95）。' }
        const h = await core.setConfidence(args.habitId, args.confidence)
        if (!h) return { text: '没找到这条。' }
        return { text: `把握已设为 ${h.confidence.toFixed(2)}。` }
      }

      const ok = await core.feedback(args.habitId, 'negative')
      return { text: ok ? '记下了，这条的把握已经降低。' : '没找到这条。' }
    },
  })

  // ── 手动入口：/shyj-habit 整理，/habits 查看 ─────────────────────────
  // PRD 要求整理只由人手动触发，不做静默后台扫描。
  // 每条命令各自 try：一条出问题不能把后面的全废掉。
  // HTTP 端点复用同一批 handler：注册时顺手把 handler 存起来，
  // 这样面板请求和斜杠命令跑的是同一段代码，不会出现两套逻辑。
  const commandHandlers = {}
  const register = (fn, label) => {
    try {
      fn()
      return true
    } catch (e) {
      const detail = `命令 ${label} 注册失败：${e?.message ?? e}\n${e?.stack ?? ''}`
      trace(detail)
      ctx.logger?.warn?.(`[shyj-habit] ${detail}`)
      return false
    }
  }

  // 包一层：每条命令注册完都把 handler 记下来给 HTTP 端点用
  const rawCommands = ctx.commands
  const commandRegistry = {
    register(def) {
      const dispose = rawCommands.register(def)
      if (def?.name && typeof def.handler === 'function') commandHandlers[def.name] = def.handler
      return dispose
    },
  }

  register(() => {
    commandRegistry.register({
      name: 'shyj-habit',
      description: '整理历史会话，归纳你做事的方式。会先给你看简表 diff，确认后才写入。',
      input: { hint: '加 --yes 提交上次展示的整理结果，加 --json 返回结构化结果' },
      async handler({ rawInput, signal }) {
        trace('shyj-habit 进入')
        const core = makeCore(defaultSelection(ctx))
        if (!core) return { kind: 'error', text: '没有可用的模型配置。' }

        const input = String(rawInput ?? '')

        if (input.includes('--yes')) {
          if (!pending) return { kind: 'error', text: '还没有待确认的整理结果。先执行 /shyj-habit。' }
          const habits = await core.commit(pending)
          pending = null
          return { kind: 'success', text: `已写入。当前共 ${habits.length} 条习惯，本会话立即生效。` }
        }

        // 面板调用时加 --json：整理范围永远是全部未处理会话，与在哪个会话里触发无关。
        const asJson = input.includes('--json')

        const organized = await core.organize({ signal })
        if (organized.failed) {
          publish('organize', { ok: false, message: organized.message })
          return { kind: 'error', text: asJson ? JSON.stringify({ ok: false, message: organized.message }) : organized.message }
        }
        if (!organized.result || organized.empty) {
          const msg = organized.message ?? '这次没有找到站得住的新习惯。'
          // 空结果也带出扫了多少会话、处理到哪：界面要让用户选"这批算不算看过"。
          // 不带的话"27 个待整理"永远清不掉，用户也无从判断该不该接受。
          const scanned = Object.keys(organized.processedUpto ?? {}).length
          const payload = {
            ok: true,
            empty: true,
            message: msg,
            freshSessions: organized.freshSessions ?? 0,
            scannedSessions: scanned,
            dropped: organized.dropped ?? [],
          }
          // 记下这批扫到哪，用户点"算看过"时才推进 cursor。
          // 只记"扫到了新会话但没提炼出来"的情况：本来就没新内容时没有 cursor 要推。
          lastScan = (organized.freshSessions ?? 0) > 0 ? organized : null
          publish('organize', payload)
          return {
            kind: 'success',
            text: asJson ? JSON.stringify(payload) : msg,
          }
        }
        // 待确认结果暂存，供下一次 /shyj-habit --yes 或面板的「确认写入」提交
        pending = organized
        const head = organized.boundary?.summary
          ? `会话扫完了（${organized.freshSessions} 个有新内容）。读不了：${organized.boundary.summary}。\n\n`
          : ''

        // 强化/冲突指向已有习惯，光给 id 人看不懂，把主张一起带出来
        const known = new Map((await core.review()).map((h) => [h.id, h]))
        const claimOf = (id) => known.get(id)?.claim ?? `（找不到这条习惯：${id}）`

        // 面板要的是能自己排版的结构，不是拼好的 markdown
        const payload = {
          ok: true,
          empty: false,
          freshSessions: organized.freshSessions ?? 0,
          scannedSessions: organized.scannedSessions ?? 0,
          boundary: organized.boundary?.summary ?? '',
          diff: organized.diff,
          added: (organized.result?.added ?? []).map((h) => ({
            claim: h.claim,
            scope: h.scope ?? '',
            quote: h.evidence?.[0]?.quote ?? '',
          })),
          reinforced: (organized.result?.reinforced ?? []).map((r) => ({
            habitId: r.habitId,
            claim: claimOf(r.habitId),
            quote: r.quote ?? '',
          })),
          conflicted: (organized.result?.conflicted ?? []).map((c) => ({
            habitId: c.habitId,
            claim: claimOf(c.habitId),
            reason: c.reason ?? '',
          })),
          dropped: organized.dropped ?? [],
        }
        publish('organize', payload)

        if (asJson) {
          return { kind: 'success', text: JSON.stringify({ ...payload, pending: true }) }
        }

        return { kind: 'success', text: `${head}${organized.diff}\n\n确认请执行 /shyj-habit --yes` }
      },
    })
  }, 'shyj-habit')

  // 接受"这批没整理出新习惯"：只推进 cursor，不改任何习惯。
  // 单独一条命令，让"没找到"和"确认看过"由用户分别决定。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-accept',
      description: '把上次整理扫过的会话标记为已看过（不修改任何习惯）',
      input: { hint: '无参数' },
      async handler() {
        if (!lastScan || Object.keys(lastScan.processedUpto ?? {}).length === 0) {
          const msg = '没有待确认的整理结果，请先执行 /shyj-habit 整理。'
          return { kind: 'error', text: JSON.stringify({ ok: false, message: msg }) }
        }
        // core 是每条命令各建一个的局部对象，这里同样要自己建
        const core = makeCore(defaultSelection(ctx))
        if (!core) return { kind: 'error', text: JSON.stringify({ ok: false, message: '没有可用的模型配置。' }) }
        const upto = lastScan.processedUpto
        // 只推进 cursor：三个结果数组都空，write 不会动任何习惯
        await core.commit({ result: { added: [], reinforced: [], conflicted: [] }, processedUpto: upto })
        const n = Object.keys(upto).length
        lastScan = null
        publish('accept', { ok: true, accepted: n })
        return {
          kind: 'success',
          text: JSON.stringify({ ok: true, accepted: n, message: `已标记 ${n} 个会话为看过。` }),
        }
      },
    })
  }, 'shyj-habit-accept')

  register(() => {
    commandRegistry.register({
      name: 'habits',
      description: '查看已经记住的习惯，以及判定它「不对」的用法。',
      async handler() {
        const core = makeCore(defaultSelection(ctx))
        if (!core) return { kind: 'error', text: '没有可用的模型配置。' }
        const habits = await core.review()
        if (habits.length === 0) return { kind: 'success', text: '还没有记住任何习惯。执行 /shyj-habit 开始整理。' }
        return {
          kind: 'success',
          text: habits
            .map((h) => `- [${h.id}] ${h.claim}\n  范围：${h.scope || '未说明'}｜把握：${h.confidence}`)
            .join('\n'),
        }
      },
    })
  }, 'habits')

  // 面板上的「确认写入」和「放弃」。会话里的 /shyj-habit --yes 是同一件事，
  // 这里让面板也能提交，不另写一套逻辑。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-commit',
      description: '写入上次展示的整理结果。供界面使用。',
      async handler({ rawInput }) {
        trace('shyj-habit-commit 进入')
        const core = makeCore(defaultSelection(ctx))
        if (!core) return { kind: 'error', text: '没有可用的模型配置。' }
        if (!pending) {
          publish('commit', { ok: false, message: '没有待写入的结果。' })
          return { kind: 'error', text: '没有待写入的结果。' }
        }

        // 传入要保留的下标（逗号分隔）；不传 = 全收
        const picked = parsePicks(rawInput, pending)
        if (picked === null) {
          publish('commit', { ok: false, message: '选择的下标不合法。' })
          return { kind: 'error', text: '选择的下标不合法。' }
        }

        const habits = await core.commit(picked)
        pending = null
        publish('commit', { ok: true, habits: habits.length, added: picked.result.added.length })
        return { kind: 'success', text: JSON.stringify({ habits: habits.length, added: picked.result.added.length }) }
      },
    })
  }, 'shyj-habit-commit')

  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-discard',
      description: '丢弃上次整理结果，不写入。供界面使用。',
      async handler() {
        trace('shyj-habit-discard 进入')
        pending = null
        publish('discard', { ok: true, message: '已丢弃。' })
        return { kind: 'success', text: '已丢弃。' }
      },
    })
  }, 'shyj-habit-discard')

  // 面板要的数据：多少会话没整理、记住了几条、开关状态。
  // 一条命令拿全，避免面板发一串请求。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-status',
      description: '习惯库当前状态。供界面使用。带 --refresh 强制重读文件。',
      async handler({ rawInput }) {
        // 面板每次打开都会走到这里，这就是"每次点开新建"的时机。
        resetTrace()
        const force = /(^|\s)--refresh(\s|$)/.test(String(rawInput ?? ''))
        trace(`shyj-habit-status 进入${force ? '（强制重读）' : ''}`)
        const core = makeCore(defaultSelection(ctx))
        if (!core) {
          publish('status', { ok: false, message: '没有可用的模型配置。' })
          return { kind: 'error', text: '没有可用的模型配置。' }
        }
        const status = await core.status({ force })
        // 面板要的东西：状态 + 开关 + 已记住清单。
        // 文件通道和命令返回值用同一份，避免两处字段不一致
        // （之前内联返回的是裸 status，没有 items，面板就以为一条都没记住）。
        const view = {
          ...status,
          injectEnabled: settings.injectEnabled,
          pending: pending !== null,
          // core 已经给好了面板要的字段，这里再拼一遍只会漏字段
          items: status.list ?? [],
        }
        publish('status', { ok: true, status: view })
        return { kind: 'success', text: JSON.stringify(view) }
      },
    })
  }, 'shyj-habit-status')

  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-switch',
      description: '开关：回答时是否参考已记住的习惯。',
      input: { hint: 'on 或 off；留空则查看当前状态' },
      async handler({ rawInput }) {
        trace('shyj-habit-switch 进入')
        const arg = String(rawInput ?? '').trim().toLowerCase()
        if (arg === 'on' || arg === 'off') {
          const next = { ...settings, injectEnabled: arg === 'on' }
          if (!writeSettings(next)) {
            publish('switch', { ok: false, message: '开关没能保存到磁盘，这次只在当前进程生效。' })
            return { kind: 'error', text: '开关没能保存到磁盘，这次只在当前进程生效。' }
          }
          settings = next
          publish('switch', { ok: true, injectEnabled: settings.injectEnabled })
          return {
            kind: 'success',
            text: arg === 'on' ? '已开启，之后的回答会参考你的习惯。' : '已关闭，之后的回答不再参考习惯。习惯本身还在。',
          }
        }
        publish('switch', { ok: true, injectEnabled: settings.injectEnabled })
        return {
          kind: 'success',
          text: settings.injectEnabled ? '当前：开启。回答时会参考你的习惯。' : '当前：关闭。习惯还在，但不参与回答。',
        }
      },
    })
  }, 'shyj-habit-switch')

  // 手动记一条：不经过模型。整理仍是自动来源，这条只是给他一个确定的写入手段。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-add',
      description: '手动记一条习惯，不经过模型。',
      input: { hint: '主张 | 适用范围（竖线可省略）' },
      async handler({ rawInput }) {
        trace('shyj-habit-add 进入')
        const text = String(rawInput ?? '').trim()
        if (!text) {
          publish('add', { ok: false, message: '要记什么？格式：/shyj-habit-add 主张 | 适用范围' })
          return { kind: 'error', text: '要记什么？格式：/shyj-habit-add 主张 | 适用范围' }
        }

        const cut = text.indexOf('|')
        const claim = (cut >= 0 ? text.slice(0, cut) : text).trim()
        const scope = (cut >= 0 ? text.slice(cut + 1) : '').trim()
        if (!claim) {
          publish('add', { ok: false, message: '主张不能为空。' })
          return { kind: 'error', text: '主张不能为空。' }
        }

        const core = makeCore(defaultSelection(ctx))
        if (!core) {
          publish('add', { ok: false, message: '没有可用的模型配置。' })
          return { kind: 'error', text: '没有可用的模型配置。' }
        }

        // 走和整理写入同一条路径：store.write，没有第二套逻辑。
        // 手动条没有原话证据，computeConfidence 会按"零证据"打低分，
        // 但它由本人直接给出，可靠性不靠证据数，所以写死一个明确的分。
        const habits = await core.store.write({
          added: [{ claim, scope, notScope: [], evidence: [], confidence: 0.8 }],
          reinforced: [],
          conflicted: [],
        })
        const added = habits.habits.find((h) => h.claim === claim)
        publish('add', { ok: true, id: added?.id, claim, scope })
        return {
          kind: 'success',
          text: JSON.stringify({ ok: true, id: added?.id ?? '', claim, scope, total: habits.habits.length }),
        }
      },
    })
  }, 'shyj-habit-add')

  // 改一条：靠 habitId 定位。id 从 /habits 或面板里拿。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-edit',
      description: '改一条已记住的习惯。',
      input: { hint: 'habitId | 新主张 | 新范围（后两项可省略，省略即不改）' },
      async handler({ rawInput }) {
        trace('shyj-habit-edit 进入')
        const text = String(rawInput ?? '').trim()
        if (!text) {
          const msg = '格式：/shyj-habit-edit habitId | 新主张 | 新范围'
          publish('edit', { ok: false, message: msg })
          return { kind: 'error', text: msg }
        }

        const parts = text.split('|').map((x) => x.trim())
        const habitId = parts[0]
        if (!habitId) {
          publish('edit', { ok: false, message: '要改哪一条？第一个位置是 habitId。' })
          return { kind: 'error', text: '要改哪一条？第一个位置是 habitId。' }
        }

        const patch = {}
        if (parts.length > 1 && parts[1]) patch.claim = parts[1]
        if (parts.length > 2) patch.scope = parts[2]
        if (patch.claim === undefined && patch.scope === undefined) {
          const msg = '没给要改成什么。格式：/shyj-habit-edit habitId | 新主张 | 新范围'
          publish('edit', { ok: false, message: msg })
          return { kind: 'error', text: msg }
        }

        const core = makeCore(defaultSelection(ctx))
        if (!core) {
          publish('edit', { ok: false, message: '没有可用的模型配置。' })
          return { kind: 'error', text: '没有可用的模型配置。' }
        }

        const h = await core.update(habitId, patch)
        if (!h) {
          publish('edit', { ok: false, message: `没找到这条：${habitId}` })
          return { kind: 'error', text: `没找到这条：${habitId}` }
        }
        publish('edit', { ok: true, id: h.id, claim: h.claim, scope: h.scope })
        return {
          kind: 'success',
          text: JSON.stringify({ ok: true, id: h.id, claim: h.claim, scope: h.scope }),
        }
      },
    })
  }, 'shyj-habit-edit')

  // 删一条：直接删，没有回收站。整理仍然只管新增/强化/冲突。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-delete',
      description: '删掉一条已记住的习惯。',
      input: { hint: 'habitId' },
      async handler({ rawInput }) {
        trace('shyj-habit-delete 进入')
        const habitId = String(rawInput ?? '').trim()
        if (!habitId) {
          const msg = '要删哪一条？格式：/shyj-habit-delete habitId'
          publish('delete', { ok: false, message: msg })
          return { kind: 'error', text: msg }
        }

        const core = makeCore(defaultSelection(ctx))
        if (!core) {
          publish('delete', { ok: false, message: '没有可用的模型配置。' })
          return { kind: 'error', text: '没有可用的模型配置。' }
        }

        const ok = await core.remove(habitId)
        if (!ok) {
          publish('delete', { ok: false, message: `没找到这条：${habitId}` })
          return { kind: 'error', text: `没找到这条：${habitId}` }
        }
        const habits = await core.review()
        publish('delete', { ok: true, id: habitId, total: habits.length })
        return {
          kind: 'success',
          text: JSON.stringify({ ok: true, id: habitId, total: habits.length }),
        }
      },
    })
  }, 'shyj-habit-delete')

  // 手动把某条的把握度设成指定值。人工设定期间模型的反馈不再改动它。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-setconf',
      description: '手动设定一条习惯的把握度（0.05~0.95）。供界面使用。',
      input: { hint: 'habitId 把握值' },
      async handler({ rawInput }) {
        trace('shyj-habit-setconf 进入')
        const raw = String(rawInput ?? '').trim()
        const [habitId, valueText] = raw.split(/\s+/)
        if (!habitId || !valueText) {
          const msg = '格式：/shyj-habit-setconf habitId 0.7'
          publish('setconf', { ok: false, message: msg })
          return { kind: 'error', text: msg }
        }

        const core = makeCore(defaultSelection(ctx))
        if (!core) {
          publish('setconf', { ok: false, message: '没有可用的模型配置。' })
          return { kind: 'error', text: '没有可用的模型配置。' }
        }

        const value = Number(valueText)
        if (!Number.isFinite(value) || value < 0.05 || value > 0.95) {
          const msg = '把握值要在 0.05 到 0.95 之间。'
          publish('setconf', { ok: false, message: msg })
          return { kind: 'error', text: msg }
        }

        const h = await core.setConfidence(habitId, value)
        if (!h) {
          const msg = `没找到这条：${habitId}`
          publish('setconf', { ok: false, message: msg })
          return { kind: 'error', text: msg }
        }
        publish('setconf', { ok: true, id: habitId, confidence: h.confidence })
        return {
          kind: 'success',
          text: JSON.stringify({ ok: true, id: habitId, confidence: h.confidence }),
        }
      },
    })
  }, 'shyj-habit-setconf')

  // 把握度变更日志：谁、什么时候、因为什么，从多少改到多少。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-log',
      description: '看把握度的变更历史，或清空它（加 --clear）。',
      async handler({ rawInput }) {
        trace('shyj-habit-log 进入')
        const store = new FileStore({ dataDir })
        const clear = String(rawInput ?? '').includes('--clear')
        if (clear) {
          await store.clearLog()
          trace('变更日志已清空')
          return { kind: 'success', text: '变更日志已清空，习惯库不受影响。' }
        }
        const rows = await store.readLog({ limit: 50 })
        if (rows.length === 0) return { kind: 'success', text: '还没有变更记录。' }
        const lines = rows.map((r) => {
          const when = r.at.replace('T', ' ').slice(0, 19)
          const dir = r.delta > 0 ? '+' : ''
          return `${when}  ${r.delta > 0 ? dir : ''}${r.delta.toFixed(2)}  ${r.from.toFixed(2)}→${r.to.toFixed(2)}  [${r.source}] ${String(r.claim ?? '').slice(0, 24)}${r.reason ? `  ${r.reason}` : ''}`
        })
        return { kind: 'success', text: `最近 ${rows.length} 条：\n` + lines.join('\n') }
      },
    })
  }, 'shyj-habit-log')

  // 合并第一步：只出方案，不动数据。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-merge',
      description: '找出语义接近的习惯，出合并方案。',
      async handler() {
        trace('shyj-habit-merge 进入')
        const core = makeCore(defaultSelection(ctx))
        if (!core) {
          publish('merge', { ok: false, message: '没有可用的模型配置。' })
          return { kind: 'error', text: '没有可用的模型配置。' }
        }

        const plan = await core.planMerge()
        if (plan.habits.length < 2) {
          const message = `只有 ${plan.habits.length} 条习惯，没什么可合并的。`
          publish('merge', { ok: true, empty: true, message })
          return { kind: 'success', text: JSON.stringify({ ok: true, empty: true, message }) }
        }

        const byId = new Map(plan.habits.map((h) => [h.id, h]))
        const groups = plan.groups.map((g, i) => ({
          index: i,
          claim: g.claim,
          scope: g.scope,
          reason: g.reason,
          members: g.ids.map((id) => ({
            id,
            claim: byId.get(id)?.claim ?? '',
            scope: byId.get(id)?.scope ?? '',
          })),
        }))

        if (groups.length === 0) {
          const message = `${plan.habits.length} 条习惯里没有发现重复的。`
          mergePending = null
          publish('merge', { ok: true, empty: true, message })
          return { kind: 'success', text: JSON.stringify({ ok: true, empty: true, message }) }
        }

        mergePending = groups
        const view = { ok: true, total: plan.habits.length, groups }
        publish('merge', view)
        return { kind: 'success', text: JSON.stringify(view) }
      },
    })
  }, 'shyj-habit-merge')

  // 合并第二步：把勾中的组执行掉。和整理一样，不传就全收。
  register(() => {
    commandRegistry.register({
      name: 'shyj-habit-merge-commit',
      description: '执行合并方案。',
      input: { hint: '要执行的组下标，如 0,2；留空表示全执行' },
      async handler({ rawInput }) {
        trace('shyj-habit-merge-commit 进入')
        if (!mergePending || mergePending.length === 0) {
          const message = '还没有待确认的合并方案。先执行 /shyj-habit-merge。'
          publish('merge-commit', { ok: false, message })
          return { kind: 'error', text: message }
        }

        const text = String(rawInput ?? '').trim()
        let picked
        if (text === '') {
          picked = mergePending
        } else {
          const idx = text.split(',').map((x) => Number(x.trim()))
          if (idx.some((n) => !Number.isInteger(n) || n < 0 || n >= mergePending.length)) {
            const message = `下标超出范围，一共 ${mergePending.length} 组。`
            publish('merge-commit', { ok: false, message })
            return { kind: 'error', text: message }
          }
          const keep = new Set(idx)
          picked = mergePending.filter((_, i) => keep.has(i))
        }

        const core = makeCore(defaultSelection(ctx))
        if (!core) {
          publish('merge-commit', { ok: false, message: '没有可用的模型配置。' })
          return { kind: 'error', text: '没有可用的模型配置。' }
        }

        const out = await core.applyMerge(
          picked.map((g) => ({ ids: g.members.map((m) => m.id), claim: g.claim, scope: g.scope })),
        )
        mergePending = null

        const view = {
          ok: true,
          merged: out.applied.length,
          dropped: out.dropped.length,
          total: out.habits.length,
        }
        publish('merge-commit', view)
        return { kind: 'success', text: JSON.stringify(view) }
      },
    })
  }, 'shyj-habit-merge-commit')

  // ── 主面板的 HTTP 路由 ─────────────────────────────────────────
  // 主列大页面不属于任何会话，拿不到 sessionId；而 commands/* 的 Remote 端点
  // 都带 scope: agent，面板调不了。第三方插件也没有构建期 spec，
  // 客户端不会为它生成 ctx.remote 下的命名空间。
  // 所以走宿主已经提供的 connection.fetch：面板用相对路径 fetch 同源请求，
  // 和 dsh-context 等第三方面板插件是同一条路。
  /** 定义一个路由。必须在 connection 就绪的子上下文里调用，所以外面套了 inject。 */
  const defineRoute = (c, path, handler) => {
    try {
      // connection 要先取出来：在 effect 回调里再 get 拿到的是 undefined，
      // 因为那时服务还没就绪。取到对象后用闭包捕获。
      const conn = c.get('connection')
      const reg = conn?.fetch?.register
      if (typeof reg !== 'function') {
        trace(`注册路由失败 ${path}：connection.fetch.register 不可用`)
        return false
      }
      c.effect(
        () => reg.call(conn.fetch, { path, methods: ['POST'], requestBody: 'buffered', fetch: handler }),
        `shyj-habit route ${path}`,
      )
      return true
    } catch (e) {
      trace(`注册路由失败 ${path}：${e?.message ?? e}`)
      return false
    }
  }

  const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

  // 读习惯库现状，供面板首页展示
  ctx.inject(['connection'], (c) => {
    // 读习惯库现状，供面板首页展示
    const mountStatus = defineRoute(c, `${API_BASE}/status`, async (req) => {
      try {
        let force = false
        try {
          force = (await req.json())?.force === true
        } catch { /* 空 body 就是不过滤缓存 */ }
        const core = makeCore(defaultSelection(ctx))
        if (!core) return json({ ok: false, message: '没有可用的模型配置。' }, 500)
        const st = await core.status({ force })
        return json({ ok: true, habits: st.habits, fresh: st.fresh, items: st.list ?? [] })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // [临时探针] 列出 sessionPersistence / ctx 上可用的方法，找往会话写消息的入口
    const mountProbe = defineRoute(c, `${API_BASE}/probe`, async () => {
      const out = {}
      const names = (o) => {
        const ks = []
        let x = o
        while (x && x !== Object.prototype) { ks.push(...Object.getOwnPropertyNames(x)); x = Object.getPrototypeOf(x) }
        return [...new Set(ks)].filter((k) => k !== 'constructor').sort()
      }
      try { out.persistence = names(ctx.sessionPersistence) } catch (e) { out.persistence = 'ERR ' + e.message }
      try { out.ctx = names(ctx) } catch (e) { out.ctx = 'ERR ' + e.message }
      try { out.services = Object.keys(ctx.root?.services ?? ctx.registry?.services ?? {}) } catch (e) { out.services = 'ERR ' + e.message }
      return json({ ok: true, ...out })
    })

    // 只读习惯清单：不扫会话，面板首屏用它，毫秒级返回
    const mountList = defineRoute(c, `${API_BASE}/list`, async (req) => {
      try {
        let force = false
        try {
          force = (await req.json())?.force === true
        } catch { /* 空 body 就是不过滤缓存 */ }
        const core = makeCore(defaultSelection(ctx))
        if (!core) return json({ ok: false, message: '没有可用的模型配置。' }, 500)
        const out = await core.list({ force })
        return json({ ok: true, habits: out.habits, items: out.items })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // 跑一条斜杠命令，返回它本来要说的话
    const mountCommand = defineRoute(c, `${API_BASE}/command`, async (req) => {
      try {
        const { name, rawInput } = (await req.json()) ?? {}
        const handler = commandHandlers[String(name ?? '')]
        if (!handler) return json({ ok: false, message: `没有这条命令：${name}` }, 400)
        const ret = await handler({ rawInput: String(rawInput ?? ''), signal: new AbortController().signal })
        if (ret?.kind === 'error') return json({ ok: false, message: ret.text ?? '命令报错' }, 400)
        return json({ ok: true, text: ret?.text ?? '' })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    // 把握度变更日志：面板要能看到「这 0.3 是谁扣的」
    const mountLog = defineRoute(c, `${API_BASE}/log`, async (req) => {
      try {
        const body = (await req.json().catch(() => ({}))) ?? {}
        const store = new FileStore({ dataDir })
        if (body.clear === true) {
          await store.clearLog()
          return json({ ok: true, cleared: true, items: [] })
        }
        return json({ ok: true, items: await store.readLog({ limit: body.limit ?? 100 }) })
      } catch (e) {
        return json({ ok: false, message: e?.message ?? String(e) }, 500)
      }
    })

    trace(`主面板路由：注册成功 ${[mountStatus, mountList, mountCommand, mountLog].filter(Boolean).length}/4`)
  })
}

