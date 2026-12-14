/**
 * ShYJ-renew —— 一条指令给当前对话重新开始。
 *
 * 不依赖 compaction 服务，直接往 session 日志里插一条遮蔽事件：
 * 带 `surfaceOp: { op:'replace', startSeq, endSeq }` 的事件会把 [startSeq, endSeq]
 * 这段 surface 从模型上下文里抹掉，但日志本身一行不删。
 *
 * `session.surface.nodes` 的每个元素是一个 surface 节点，形态为 [起, 止] 的 seq 区间，
 * 而 `sourceEventSeqs` 要求扁平整数数组、且必须覆盖每一个被遮蔽的 seq，否则宿主拒绝。
 */

import { randomUUID } from 'node:crypto'

export const name = 'shyj-renew'
export const inject = ['commands']

const COMMAND = 'shyj-renew'

/** 新起点那一句话。 */
const RESET_TEXT = '上下文已重置，从此处重新开始。'

/** 把一个 surface 节点摊成整数序列：[a,b] -> [a..b]，单个整数 -> [n]。 */
function expandNode(node) {
  if (Array.isArray(node)) {
    const [from, to] = node
    const out = []
    for (let seq = from; seq <= to; seq += 1) out.push(seq)
    return out
  }
  return [node]
}

export function apply(ctx) {
  const handler = async (invocation) => {
    if (invocation.rawInput.trim().length > 0) {
      return { kind: 'error', text: `用法：/${COMMAND}（不接受参数）` }
    }

    const session = invocation.agent?.session
    if (session === undefined) {
      return { kind: 'error', text: '取不到当前会话。' }
    }

    const nodes = session.surface.nodes
    if (nodes.length === 0) {
      return { kind: 'success', text: '没有可重置的历史。' }
    }

    // system prompt 若占着第 0 位不能一起遮蔽，从它后面开始。
    const headSeqs = expandNode(nodes[0])
    const headEvent = session.eventAt(headSeqs[0])
    const startIdx = headEvent?.type === 'system/message' ? 1 : 0
    const shadowedNodes = nodes.slice(startIdx)

    if (shadowedNodes.length === 0) {
      return { kind: 'success', text: '只剩系统提示，没有可重置的历史。' }
    }

    const shadowed = shadowedNodes.flatMap(expandNode)
    const startSeq = shadowed[0]
    const endSeq = shadowed[shadowed.length - 1]

    try {
      session.append(
        'user/message',
        {
          id: randomUUID(),
          role: 'user',
          source: { kind: 'user' },
          content: [{ type: 'text', text: RESET_TEXT }],
        },
        {
          surfaceOp: { op: 'replace', startSeq, endSeq },
          sourceEventSeqs: shadowed,
        },
      )
    } catch (error) {
      return { kind: 'error', text: `重置失败：${error.message}` }
    }

    return {
      kind: 'success',
      text: `已重置：遮蔽 ${shadowedNodes.length} 个历史节点（seq ${startSeq}–${endSeq}），新起点「${RESET_TEXT}」。日志未删除。`,
    }
  }

  ctx.commands.register({
    definitionId: '@shyj/renew',
    name: COMMAND,
    description: '重置当前对话：遮蔽历史，相当于重新开始（日志保留）',
    handler,
  })
}
