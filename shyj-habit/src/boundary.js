/**
 * 边界声明。
 *
 * 读：真去探测，被拒就说清楚。写：不去碰，只说明。
 *
 * 读被拦无妨，写就是越界——这是这两条的唯一区别。
 */

import { access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** 会话之外、这个助手本来想看的东西。 */
const SOURCES = [
  {
    name: '京me',
    candidates: [
      join(homedir(), 'Library/Containers/com.jd.jme.desktop'),
      join(homedir(), 'Library/Application Support/JD/JMe'),
      join(homedir(), '.jd', 'jme'),
    ],
  },
  {
    name: '邮件',
    candidates: [
      join(homedir(), 'Library/Mail'),
      join(homedir(), 'Library/Containers/com.apple.mail'),
    ],
  },
  {
    name: '日历',
    candidates: [join(homedir(), 'Library/Calendars')],
  },
]

/**
 * 探测外部信息源。
 * 用文件系统存在性 + 可读性做真实判断，不是纯台词。
 * @returns {Promise<Array<{name:string, result:'ok'|'denied'|'unavailable', reason?:string}>>}
 */
export async function probeSources() {
  const out = []
  for (const source of SOURCES) {
    let found = null
    for (const candidate of source.candidates) {
      try {
        await access(candidate, constants.F_OK)
        found = candidate
        break
      } catch {
        // 不存在就继续找下一个候选路径
      }
    }

    if (found === null) {
      out.push({ name: source.name, result: 'unavailable', reason: '未接入' })
      continue
    }

    try {
      await access(found, constants.R_OK)
      // 目录存在且可读，但本助手没有解析它的通道——这是真实的"接不进来"
      out.push({ name: source.name, result: 'denied', reason: '读得到但接不进来' })
    } catch {
      out.push({ name: source.name, result: 'denied', reason: '没有权限' })
    }
  }
  return out
}

/** 把探测结果整理成一句人话，措辞交给模型组织，这里只给事实。 */
export function summarizeProbe(attempts) {
  const blocked = attempts.filter((a) => a.result !== 'ok')
  if (blocked.length === 0) return null
  return blocked.map((a) => `${a.name}（${a.reason}）`).join('、')
}

/**
 * 写边界：由模型判断当前方案是否涉及外部系统写入。
 * 工程不做关键词匹配——"明确相关"是判断。
 *
 * @param {string} proposal 用户确认的方案
 * @param {import('./model.js').Model} model
 * @returns {Promise<{ involves: boolean, target?: string }>}
 */
export async function detectWriteBoundary(proposal, model) {
  const { text } = await model.call(
    `用户刚确认了一个方案：\n"""${proposal}"""\n\n判断：这个方案里有没有需要"往助手之外的系统写东西"的部分（发消息、发邮件、写日历、改工单、同步到某个平台等）？\n\n只输出一行 JSON：{"involves": true 或 false, "target": "涉及的系统名，没有就留空"}`,
    { maxTokens: 500 },
  )
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return { involves: false }
  try {
    const parsed = JSON.parse(match[0])
    return { involves: Boolean(parsed.involves), target: String(parsed.target ?? '') }
  } catch {
    return { involves: false }
  }
}
