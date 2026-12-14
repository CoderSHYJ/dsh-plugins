/**
 * 默认注入实现：参考习惯回答。
 *
 * 关键：这里**不筛选**。哪条习惯相关是判断，交给模型。
 * 工程只做搬运——读出来、装进去、太长了截断。
 */

const CHAR_BUDGET = 4000

export class DefaultInjector {
  /**
   * @param {object} input
   * @param {import('../types.js').Habit[]} input.habits 全部 active 习惯
   * @param {string} input.taskText 用户这轮说的话
   * @param {import('../model.js').Model} input.model
   * @returns {{ block: string, used: import('../types.js').Habit[] }}
   */
  async build({ habits, taskText, model }) {
    if (habits.length === 0) return { block: '', used: [] }

    // 太长就截断：按置信度排序后从高到低装，装不下就停。这是本层唯一的粗糙点。
    const sorted = [...habits].sort((a, b) => b.confidence - a.confidence)
    const picked = []
    let used = 0
    for (const h of sorted) {
      const line = renderHabit(h)
      if (used + line.length > CHAR_BUDGET) break
      picked.push(h)
      used += line.length
    }

    if (picked.length === 0) return { block: '', used: [] }

    const block = `## 关于这个人

以下是从他过去的对话里归纳出的做事习惯。这些是他的前提，不是可选项。

${picked.map(renderHabit).join('\n')}

用法：
- 把上述习惯作为回答的前提，让它们影响方案本身。比如他偏好最小改动，就直接按最小改动给方案，而不是先给大方案再附一句提醒。
- 如果这次的请求和某条习惯有偏差，在回答里顺带说明是哪条、什么情况下不适用。自然一点，别写成告警。
- 相关与否你自己判断。没有共同字眼不等于不相关。
- 都不相关就当没看见。`

    return { block, used: picked }
  }
}

export function renderHabit(h) {
  const does = h.notScope?.length ? `（不适用：${h.notScope.join('、')}）` : ''
  return `- ${h.claim}\n  适用范围：${h.scope || '未说明'}${does}\n  把握：${confidenceLabel(h.confidence)}`
}

function confidenceLabel(c) {
  if (c >= 0.75) return '强'
  if (c >= 0.5) return '中'
  return '弱'
}
