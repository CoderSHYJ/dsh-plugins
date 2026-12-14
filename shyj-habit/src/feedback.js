/**
 * 反馈收集：从用户的下一个反应里读信号。
 *
 * 判断归底模，工程只做三件事：
 *   1. 把"上一轮用了哪几条习惯 + 助理怎么答的 + 用户这次说了什么"拼成一段话
 *   2. 解析模型给的 JSON
 *   3. 校验 habitId 确实是上一轮用过的，别让模型编一个出来
 *
 * 判不出来是常态：用户接着说别的事，说明这条习惯既没被认可也没被反驳。
 * 这种情况返回无信号，不是失败。
 */

const MAX_REPLY_CHARS = 1500

/** 模型没给 weight 时的默认扣分：接近原有手感，不因为缺字段就失效。 */
const DEFAULT_WEIGHT = 0.15

/**
 * @param {object} input
 * @param {import('../types.js').Habit[]} input.used 上一轮实际注入的习惯
 * @param {string} input.previousReply 上一轮助理的回答
 * @param {string} input.userText 用户这一轮说的话
 * @param {import('../model.js').Model} input.model
 * @returns {Promise<{ signals: { habitId: string, signal: 'positive'|'negative', weight: number, why: string }[] }>}
 */
export async function collectFeedback({ used, previousReply, userText, model }) {
  if (used.length === 0) return { signals: [] }
  if (!previousReply.trim() || !userText.trim()) return { signals: [] }

  // 必须带上适用范围：判断"这句话是不是针对这条习惯"靠的就是它。
  // 只给主张，模型没法排除不相关的条目，会一句话扣一片。
  const list = used
    .map((h, i) => {
      const does = h.notScope?.length ? `\n   不适用：${h.notScope.join('、')}` : ''
      return `${i + 1}. [${h.id}] ${h.claim}\n   适用范围：${h.scope || '未说明'}${does}`
    })
    .join('\n')

  const prompt = `你在判断：用户这一轮的行为，还符不符合下面这些习惯所描述的样子。

每一条习惯都是对"这个人平时怎么做"的描述。你要回答的问题只有一个：
**用户这一轮的实际行为，符合这条习惯描述的样子吗？**

这不是在问"用户在夸我还是在骂我"。用户可能完全不提习惯，只是一个动作、一句话、
一次选择，就已经体现出他要什么了。用户表达不满时也一样——重点不是他在不满，
而是他这句话背后表明了他要什么。判断依据永远是**他的行为表明了什么**。

上一轮助手参考了这些习惯：
${list}

上一轮助手的回答：
"""
${previousReply.slice(0, MAX_REPLY_CHARS)}
"""

用户这一轮说的话：
"""
${userText.slice(0, MAX_REPLY_CHARS)}
"""

对每一条习惯，只回答下面三选一：

**判断的是用户要什么，不是用户在评价什么。** 用户这一轮的行为表明了"他要什么"，
那个"要什么"和这条习惯描述的样子对得上，就是符合；对不上，就是不符合。
用户批评你上一条做得不对，往往正是在表明他要什么，别把批评本身当成"不符合"。

**符合** → signal 填 positive。用户这一轮的行为，和这条习惯描述的样子一致。
例如习惯是"要省字"，用户说"太啰嗦了，以后简短点" → 用户要简短 → 符合。
例如习惯是"要省字"，用户这轮自己的话就一句话说完、不铺陈 → 用户本来就这样 → 符合。

**不符合** → signal 填 negative。用户这一轮的行为，和这条习惯描述的样子相反。
例如习惯是"要省字"，用户说"写详细点，别给我省" → 用户要长 → 不符合。
例如习惯是"文档用 mermaid"，用户说"别画图了，给我文字" → 用户不要 mermaid → 不符合。

**看不出来** → 不输出这条（等同无信号）。用户这一轮没表现出和这条习惯相关的行为，
或者他的反应跟这条习惯管的事无关。

**判断前先看适用范围。** 每条形如「主张 / 适用范围 / 不适用」。用户这一轮的行为如果落在
某条的"不适用"里，或者根本不在它的"适用范围"内，就是看不出来，不要因为字面沾边就下判断。

**看不出来是常态，不要硬判。** 用户大多数时候只是在推进事情。只有当他的行为
**明确地**体现出符合或不符合时，才输出。拿不准 → 看不出来。误判会让习惯库越用越歪，
宁可漏判，不要错判。

**一句话通常只对得上一篇一条。** 用户一个具体动作，往往只体现一条习惯。
如果你要输出 2 条以上判断，先回头确认：是不是把同一件事拆给了好几条？
只有用户这一轮确实分别体现了几个不同的方面，才允许多条。

**用户批评上一轮做得不对，往往正是在表明他要什么。** 这时判的是"他要的东西"和习惯对不对得上，
不是"他在批评"这件事本身。
例如习惯管「给证据」，用户说「我没看到任何证据，把命令输出贴出来」→ 用户要的就是证据 → 符合。
例如习惯管「省字」，用户说「太长了，下次短点」→ 用户要的就是短 → 符合。
反例：习惯管「视觉呈现」，用户说「你查错地方了，我让你看的是代码」→ 用户说的是查错了地方，
没表明他要什么样的视觉呈现 → 看不出来。

weight（0.1 到 1，只表示这次判断的强弱，不改变判断本身）：

positive：
- 用户的行为顺带体现了这条习惯，不算刻意：0.05 ~ 0.1
- 用户明确这么做、并且看得出来这就是他想要的方式：0.15 ~ 0.3

negative：
- 用户只是一句话带过地纠正了一个做法，没有强调以后都这样：0.1 ~ 0.2
- 用户明确说这样做不对、或这次不该这样：0.2 ~ 0.4
- 用户明确要求以后都别这样，或直接说这条不对：0.8 ~ 1

weight 只是强弱。不存在"用户语气很轻、但没说不符合，所以给个轻的 negative"这种判法——
那是看不出来，不输出。

只输出 JSON，不要其他文字：
{"signals":[{"id":"习惯 id（必须是上面列表里出现过的）","signal":"positive 或 negative","weight":0.2,"why":"一句话说明依据"}]}

看不出来的就不出现在 signals 里。全部看不出来就输出 {"signals":[]}。`

  const parsed = await model.json(prompt, { maxTokens: 2000 })
  const raw = Array.isArray(parsed?.signals) ? parsed.signals : []

  // 只认上一轮真的用过的 id：模型可能编一个不存在的
  const known = new Set(used.map((h) => h.id))
  // 一条习惯这一轮只调整一次。模型有时会对同一个 id 吐多条
  // （重复输出、或者先 negative 再补一条 positive），
  // 照单全收就会把一条习惯连改好几次，等于没做「逐条独立」。
  const byId = new Map()
  for (const s of raw) {
    const id = String(s?.id ?? '').trim()
    const signal = s?.signal
    if (!known.has(id)) continue
    if (signal !== 'positive' && signal !== 'negative') continue
    // 模型可能不给或者给越界，统一夹到 [最小, 1]；给不了就用默认。
    // positive 的下界比 negative 低：被动顺从只该加一点点。
    const w = Number(s?.weight)
    const lo = signal === 'positive' ? 0.01 : 0.1
    const weight = Number.isFinite(w) ? Math.min(1, Math.max(lo, w)) : DEFAULT_WEIGHT
    const prev = byId.get(id)
    // negative 优先：同一条既被否定又被肯定，说明模型拿不准，
    // 这时候不该加分，保留否定的那条。
    if (prev && prev.signal === 'negative' && signal === 'positive') continue
    byId.set(id, { habitId: id, signal, weight, why: String(s?.why ?? '').slice(0, 200) })
  }
  return { signals: [...byId.values()] }
}
