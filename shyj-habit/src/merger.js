/**
 * 合并器：把库里语义接近的几条习惯并成一条。
 *
 * 这一层同样是底模的活——"这两句话是不是一回事"没有工程解法。
 * 工程只做三件事：把现有习惯摆整齐、约定输出格式、把结果接住。
 */

const SYSTEM = '你是一个擅长归纳的编辑，能把同一件事的多种说法合并成一句话，不丢信息也不添内容。'

export class DefaultMerger {
  /**
   * @param {object} input
   * @param {import('../types.js').Habit[]} input.habits
   * @param {import('../model.js').Model} input.model
   * @param {AbortSignal} [input.signal]
   */
  async merge({ habits, model, signal }) {
    if (habits.length < 2) return { groups: [] }

    const list = habits.map((h) => ({
      id: h.id,
      claim: h.claim,
      scope: h.scope,
      confidence: h.confidence,
      evidence: Array.isArray(h.evidence) ? h.evidence.length : 0,
    }))

    const prompt = `下面是这个人已经记住的习惯，共 ${habits.length} 条：

${JSON.stringify(list, null, 2)}

请找出「说的其实是同一件事」的习惯，把它们分组合并。

合并要求：
1. 只有确实是同一件事才合并。范围不同（比如一个限"调试"、一个限"写文档"）、或者一条是另一条的特例，都不算重复，不要合并。
2. 合并后的主张要覆盖所有被合并条目的意思，用一句话说清，不要堆砌。
3. 合并后的范围取各条的并集；如果都为空，就留空。
4. 不要凭空造出新习惯，只能合并已有的。
5. 只有一条的组不要输出。

只输出 JSON，格式：
{
  "groups": [
    {
      "ids": ["要合并掉的 habitId", "..."],
      "claim": "合并后的主张",
      "scope": "合并后的适用范围，可为空字符串",
      "reason": "为什么判断它们是一回事，一句话"
    }
  ]
}

如果没有任何可以合并的，输出 {"groups": []}。`

    const parsed = await model.json(prompt, { system: SYSTEM, maxTokens: 4000, signal })

    const byId = new Map(habits.map((h) => [h.id, h]))
    const groups = []
    // 一条习惯只能进一个组。模型偶尔会把它同时放进两个组，
    // 第一个组先把它合并掉了，第二个组再拿到时已经找不到它，
    // 结果就是它被静默丢掉，两边的 mergedFrom 里都没有。
    const taken = new Set()
    for (const g of parsed?.groups ?? []) {
      const ids = (g?.ids ?? []).filter((id) => byId.has(id) && !taken.has(id))
      const claim = String(g?.claim ?? '').trim()
      // 少于两条、或者主张为空，都不算一次有效合并
      if (ids.length < 2 || !claim) continue
      for (const id of ids) taken.add(id)
      groups.push({
        ids,
        claim,
        scope: String(g?.scope ?? '').trim(),
        reason: String(g?.reason ?? '').trim(),
      })
    }
    return { groups }
  }
}
