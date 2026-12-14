/**
 * 模型适配层：一行配置换底模。
 *
 * 唯一的工程职责是把请求发出去、把文本取回来。
 * 注意：推理模型会把 token 花在 reasoning 上，content 可能为空，两个字段都要读。
 */

const DEFAULT_MAX_TOKENS = 8000

export class Model {
  /**
   * @param {object} deps
   * @param {import('@deepseek-ai/dsh-llm').LlmService} deps.llm
   * @param {string} deps.provider
   * @param {string} deps.model
   */
  constructor({ llm, provider, model }) {
    this.llm = llm
    this.provider = provider
    this.model = model
  }

  get identity() {
    return `${this.provider}/${this.model}`
  }

  /**
   * 一次纯文本调用。
   * @param {string} prompt
   * @param {{ system?: string, maxTokens?: number, signal?: AbortSignal }} [opts]
   * @returns {Promise<string>}
   */
  async call(prompt, opts = {}) {
    let text = ''
    let reasoning = ''

    const stream = this.llm.stream({
      provider: this.provider,
      model: this.model,
      system: opts.system,
      maxTokens: opts.maxTokens ?? DEFAULT_MAX_TOKENS,
      signal: opts.signal,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    })

    for await (const chunk of stream) {
      if (chunk.type === 'text-delta') text += chunk.text
      else if (chunk.type === 'reasoning-delta') reasoning += chunk.text
      else if (chunk.type === 'finish' && chunk.reason?.kind === 'error') {
        throw new Error(`model call failed: ${chunk.reason.failure?.message ?? 'unknown'}`)
      }
    }

    return { text: text.trim(), reasoning: reasoning.trim() }
  }

  /**
   * 要求模型只输出 JSON。
   *
   * 关键：推理模型的 reasoning 不是答案，拿它去解析会得到一堆看似 JSON 的碎片。
   * 所以这里只在 content 里找。
   *
   * 推理模型的思考长度是波动的：同一份输入，有时 content 正常，有时思考把额度吃满、
   * content 留空。所以给两次机会，第二次把额度放大并提醒它收住思考。
   * 两次都不成就抛错，交给上层如实告诉用户，而不是伪装成"没有发现新习惯"。
   *
   * @param {string} prompt
   * @param {{ system?: string, maxTokens?: number, signal?: AbortSignal, attempt?: number }} [opts]
   */
  async json(prompt, opts = {}) {
    const attempt = opts.attempt ?? 0
    const maxTokens = opts.maxTokens ?? 12000

    const { text, reasoning } = await this.call(prompt, { ...opts, maxTokens })

    const parsed = parseJsonLoose(text)
    if (parsed) return parsed

    // content 空但思考很长：这是额度被思考吃掉了，值得重试
    if (!text && reasoning && attempt < 1) {
      return this.json(`${prompt}\n\n直接给出结论，不要展开推理过程。`, {
        ...opts,
        maxTokens: maxTokens * 2,
        attempt: attempt + 1,
      })
    }

    if (!text && reasoning) {
      throw new Error('模型把输出全写进了思考过程，没有给出结论。换个模型或调大 maxTokens 再试。')
    }
    if (!text && !reasoning) {
      throw new Error('模型没有返回任何内容。')
    }
    throw new Error(`模型返回的不是 JSON：${text.slice(0, 120)}`)
  }
}

export function parseJsonLoose(raw) {
  if (!raw) return null
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const body = fenced ? fenced[1] : raw
  const start = body.search(/[[{]/)
  if (start < 0) return null
  const end = Math.max(body.lastIndexOf('}'), body.lastIndexOf(']'))
  if (end <= start) return null
  try {
    return JSON.parse(body.slice(start, end + 1))
  } catch {
    return null
  }
}
