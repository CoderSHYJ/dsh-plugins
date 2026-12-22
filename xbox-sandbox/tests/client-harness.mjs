// Synthetic React-hooks VM for client.js. It renders one component at a time
// (custom children such as TipBtn/SandboxRow are inspected as element props) and
// talks only to the injected in-memory runtime. No browser/DSH/global store.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const SOURCE = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const MARKER = "    return {\n      inject: ['slots', 'locale'],"
const INSTRUMENTED = SOURCE.replace(MARKER,
  "    return {\n      __t107Test: { TemplateSection, SandboxConfigEditor, SandboxRow, XboxPanel, TipBtn, localeTables: { zh: LOCALE_ZH, en: LOCALE_EN } },\n      inject: ['slots', 'locale'],")
assert.notEqual(INSTRUMENTED, SOURCE, 'client.js test seam marker missing')

export const createElement = (type, props, ...children) => ({
  type,
  props: {
    ...(props || {}),
    ...(children.length === 1 ? { children: children[0] } : children.length ? { children } : {}),
  },
})

export function walk(node, out = []) {
  if (node == null || typeof node !== 'object') return out
  if (Array.isArray(node)) { for (const x of node) walk(x, out); return out }
  out.push(node)
  if (node.props) walk(node.props.children, out)
  return out
}

export function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (node && typeof node === 'object') return textOf(node.props?.children)
  return ''
}

export const nodes = (tree) => walk(tree)
export const buttons = (tree) => nodes(tree).filter((n) => n.type === 'button')
export const inputs = (tree) => nodes(tree).filter((n) => n.type === 'input')
export const nodeText = (tree, type) => nodes(tree).filter((n) => !type || n.type === type).map(textOf).join(' ')
export const byText = (tree, label) => buttons(tree).find((n) => textOf(n) === label)
export const byAria = (tree, label) => nodes(tree).find((n) => n.props?.['aria-label'] === label)
export const byTip = (tree, tip) => nodes(tree).find((n) => typeof n.type === 'function' && n.type.name === 'TipBtn' && n.props?.tip === tip)
export const byComponent = (tree, name) => nodes(tree).find((n) => typeof n.type === 'function' && n.type.name === name)
export const input = (tree, key) => nodes(tree).find((n) => n.type === 'input' && n.props?.['aria-label'] === key)
export const alerts = (tree) => nodes(tree).filter((n) => n.props?.role === 'alert').map(textOf)

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}

/** Route the client's fetch to real runtime Request handlers, with an optional interceptor. */
export function runtimeFetch(harness, state = {}) {
  const calls = []
  const mockFetch = async (url, options = {}) => {
    const name = String(url).replace(/^\/api\/xbox-sandbox\//, '')
    const body = JSON.parse(options.body ?? '{}')
    calls.push({ url, name, method: options.method, body })
    if (state.intercept) {
      const hit = await state.intercept({ name, body, url, options, calls })
      if (hit !== undefined) return hit
    }
    const req = new Request('http://127.0.0.1' + url, { method: options.method || 'POST', headers: options.headers, body: options.body })
    return harness.runtime.handlers[name](req)
  }
  return { mockFetch, calls }
}

export function mountClient(componentName, props, mockFetch) {
  let definition
  const logs = []
  const capturedConsole = {}
  for (const method of ['log', 'info', 'warn', 'error', 'debug']) capturedConsole[method] = (...args) => logs.push(args.map(String).join(' '))
  const windowObj = { __ModuleLoader__: { load(def) { definition = def } }, fetch: mockFetch }
  const sandbox = { window: windowObj, fetch: mockFetch, console: capturedConsole, navigator: {}, setTimeout, clearTimeout, setInterval, clearInterval }
  vm.createContext(sandbox)
  vm.runInContext(INSTRUMENTED, sandbox, { filename: 'xbox-sandbox/client.js' })
  assert.equal(definition?.id, '@shyj/xbox-sandbox')

  let tree = null
  let cursor = 0
  let queued = false
  let disposed = false
  const hooks = []
  const scheduleRender = () => {
    if (queued || disposed) return
    queued = true
    queueMicrotask(() => { queued = false; renderNow() })
  }
  const React = {
    createElement,
    useState(initial) {
      const i = cursor++
      if (!(i < hooks.length) || hooks[i].kind !== 'state') hooks[i] = { kind: 'state', value: typeof initial === 'function' ? initial() : initial }
      const set = (next) => {
        if (disposed) return
        const slot = hooks[i]
        if (!slot || slot.kind !== 'state') return
        const value = typeof next === 'function' ? next(slot.value) : next
        if (!Object.is(value, slot.value)) { slot.value = value; scheduleRender() }
      }
      return [hooks[i].value, set]
    },
    useRef(initial) {
      const i = cursor++
      if (!(i < hooks.length) || hooks[i].kind !== 'ref') hooks[i] = { kind: 'ref', current: initial }
      return hooks[i]
    },
    useEffect(fn, deps) {
      const i = cursor++
      let slot = hooks[i]
      if (!slot || slot.kind !== 'effect') slot = hooks[i] = { kind: 'effect', deps: null, fn: null, cleanup: null }
      const changed = !slot.deps || !deps || deps.length !== slot.deps.length || deps.some((d, j) => !Object.is(d, slot.deps[j]))
      if (changed) {
        if (typeof slot.cleanup === 'function') {
          try { slot.cleanup() } catch (e) { logs.push(String(e?.stack || e)) }
        }
        slot.cleanup = null
        slot.deps = deps ? [...deps] : null
        slot.fn = fn
        effectSlots.push(slot)
      }
    },
  }
  let effectSlots = []
  const mod = definition.factory((id) => { assert.equal(id, 'react'); return React })
  const Component = mod.__t107Test?.[componentName]
  const locales = mod.__t107Test?.localeTables
  assert.equal(typeof Component, 'function', 'instrumented component present: ' + componentName)

  function renderNow() {
    if (disposed) return
    cursor = 0
    effectSlots = []
    tree = Component(props)
    const run = effectSlots
    effectSlots = []
    for (const slot of run) {
      if (disposed) break
      try { const cleanup = slot.fn(); slot.cleanup = typeof cleanup === 'function' ? cleanup : null } catch (e) { logs.push(String(e?.stack || e)) }
    }
  }
  renderNow()

  async function settle(predicate, label, attempts = 400) {
    for (let i = 0; i < attempts; i++) {
      if (predicate(tree)) return tree
      await new Promise((resolve) => setImmediate(resolve))
    }
    assert.fail('timed out waiting for ' + label + '; alerts=' + JSON.stringify(alerts(tree)) + '; text=' + nodeText(tree).slice(0, 300))
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const slot of hooks) {
      if (slot?.kind === 'effect' && typeof slot.cleanup === 'function') { try { slot.cleanup() } catch (e) { logs.push(String(e)) } }
    }
  }
  return { get tree() { return tree }, settle, dispose, logs, Component, locales }
}
