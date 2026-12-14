/**
 * 默认提炼实现。
 *
 * 这一层是底模能力差异最明显的地方：读不读得懂"这个人一贯如此"，
 * 工程帮不上忙。工程只负责把材料摆好、把结果接住。
 */

import { newHabit, baseScore, computeConfidence } from './types.js'
import { renderSessions } from './session.js'

const SYSTEM = '你是一个长期观察者，擅长从一个人的实际行为里归纳出他做事的方式。'

export class DefaultExtractor {
  /**
   * @param {object} input
   * @param {{ sessionId: string, messages: Array<{sessionId:string, messageIdx:number, text:string}> }[]} input.newSessions
   * @param {import('../types.js').Habit[]} input.existingHabits
   * @param {import('../model.js').Model} input.model
   * @param {AbortSignal} [input.signal]
   */
  async extract({ newSessions, existingHabits, model, signal }) {
    const material = renderSessions(newSessions)
    if (!material.trim()) {
      return { added: [], reinforced: [], conflicted: [] }
    }

    const existing = existingHabits.map((h) => ({
      id: h.id,
      claim: h.claim,
      scope: h.scope,
    }))

    const prompt = `下面是这个人过去的对话记录（已清洗，只含他自己说的话）。

${
  existing.length > 0
    ? `他已经有的习惯（${existing.length} 条）：\n${JSON.stringify(existing, null, 2)}\n\n注意：新证据如果和某条已有习惯一致，请放进 reinforced；如果矛盾，放进 conflicted。不要重复造一条新习惯。`
    : '他目前还没有任何习惯记录，这是第一次整理。'
}

对话记录：
${material}

请归纳出关于"这个人怎么做事的"结论。

要求：
1. 不限类别——工作习惯、沟通习惯、判断方式、审美偏好都可以，只要站得住。
2. 每条必须能在上面找到逐字原话作依据，并且原话要原样复制，一个字不改。
3. 必须说清适用范围：在什么项目、哪类任务、什么阶段成立；以及明确不适用的情况。
4. 孤例不要当习惯。反复出现、跨会话出现的才算。
5. 宁可少，不可错。找不到就说没有。

只输出 JSON，不要别的：
{
  "added": [
    {
      "claim": "一句话结论",
      "scope": "适用范围",
      "notScope": ["不适用的情况"],
      "evidence": [{ "quote": "逐字原话", "sessionId": "会话ID", "messageIdx": 1 }]
    }
  ],
  "reinforced": [{ "habitId": "已有习惯ID", "quote": "逐字原话", "sessionId": "会话ID", "messageIdx": 1 }],
  "conflicted": [{ "habitId": "已有习惯ID", "reason": "冲突在哪" }]
}`

    // json() 在解析不出来时会抛错，交给上层如实报告，不在这里伪装成"没有习惯"
    const parsed = await model.json(prompt, { system: SYSTEM, signal })

    const added = (parsed.added ?? []).map((raw) => {
      const habit = newHabit(String(raw.claim ?? '').trim(), String(raw.scope ?? '').trim())
      habit.notScope = Array.isArray(raw.notScope) ? raw.notScope.map(String) : []
      habit.evidence = (raw.evidence ?? []).map((e) => ({
        quote: String(e.quote ?? '').trim(),
        sessionId: String(e.sessionId ?? ''),
        messageIdx: Number(e.messageIdx ?? 0),
        scope: habit.scope,
      }))
      habit.confidence = computeConfidence(habit)
      return habit
    }).filter((h) => h.claim.length > 0)

    const reinforced = (parsed.reinforced ?? [])
      .filter((r) => r && r.habitId && r.quote)
      .map((r) => ({
        habitId: String(r.habitId),
        evidence: {
          quote: String(r.quote).trim(),
          sessionId: String(r.sessionId ?? ''),
          messageIdx: Number(r.messageIdx ?? 0),
          scope: '',
        },
      }))

    const conflicted = (parsed.conflicted ?? [])
      .filter((c) => c && c.habitId)
      .map((c) => ({ habitId: String(c.habitId), reason: String(c.reason ?? '') }))

    return { added, reinforced, conflicted }
  }
}

export { baseScore }
