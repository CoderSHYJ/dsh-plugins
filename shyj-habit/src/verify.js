/**
 * 原话逐字校验。
 *
 * 这是防止模型编造的唯一硬防线：一个字一个字地对，对不上就丢。
 * 不做模糊匹配、不做相似度、不做语义等价——那些都是判断，不该由这里做。
 */

/** 只去掉空白与常见标点，不改变字序、不做同义词归一。 */
export function normalize(text) {
  return String(text ?? '')
    .replace(/[\s\u00a0]+/g, '')
    .replace(/[，。、；：？！“”‘’（）《》—…·,.;:?!"'()<>[\]{}\-_/\\|`~@#$%^&*+==]/g, '')
}

/**
 * @param {import('./types.js').ExtractResult} result
 * @param {{ text: string }[]} messages 本次参与提炼的全部用户消息
 * @returns {{ kept: import('./types.js').ExtractResult, dropped: string[] }}
 */
export function verifyQuotes(result, messages) {
  const corpus = normalize(messages.map((m) => m.text).join('\n'))
  const keptHabits = []
  const dropped = []

  for (const habit of result.added ?? []) {
    const valid = (habit.evidence ?? []).filter((e) => {
      // 模型看到的文本带 "[会话#序号] " 前缀，抄回来时可能一起带上，剥掉再比
      const q = normalize(String(e.quote ?? '').replace(/^\s*\[[^\]]*#\d+\]\s*/, ''))
      return q.length >= 2 && corpus.includes(q)
    })
    if (valid.length > 0) {
      keptHabits.push({ ...habit, evidence: valid })
    } else {
      dropped.push(habit.claim)
    }
  }

  return {
    kept: {
      added: keptHabits,
      reinforced: result.reinforced ?? [],
      conflicted: result.conflicted ?? [],
    },
    dropped,
  }
}

/** 人读的简表 diff。 */
export function renderDiff(result, dropped) {
  const lines = []
  const s = result.added.length
  const r = result.reinforced.length
  const c = result.conflicted.length

  lines.push(`新增 ${s} · 强化 ${r} · 冲突 ${c}`)

  if (s > 0) {
    lines.push('')
    lines.push('**新增**')
    for (const h of result.added) {
      lines.push(`- ${h.claim}`)
      lines.push(`  范围：${h.scope || '（未说明）'}`)
      for (const e of h.evidence.slice(0, 1)) {
        lines.push(`  依据：「${truncate(e.quote, 60)}」`)
      }
    }
  }

  if (r > 0) {
    lines.push('')
    lines.push('**强化**')
    for (const { habitId } of result.reinforced) {
      lines.push(`- ${habitId}`)
    }
  }

  if (c > 0) {
    lines.push('')
    lines.push('**冲突**')
    for (const { habitId, reason } of result.conflicted) {
      lines.push(`- ${habitId}：${reason}`)
    }
  }

  if (dropped.length > 0) {
    lines.push('')
    lines.push(`（另有 ${dropped.length} 条因为对不上原话被丢弃）`)
  }

  return lines.join('\n')
}

function truncate(s, n) {
  return s.length <= n ? s : `${s.slice(0, n)}…`
}
