window.__ModuleLoader__.load({
  id: '@shyj/habit',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    // 只依赖 React 保证提供的三个 API；useCallback/useRef 换成普通函数，少一处不确定。
    const { useState, useEffect } = React

    // kind 是这个页面类型的品类名；id 是它在槽位里的 key。
    // 侧栏派发时用的是 id（见 TabSlot 的 entryKey: definition?.id ?? tab.kind），
    // 所以槽位必须注册在 TAB_TYPE_ID 下，注册在 kind 上会落进"无法查看"的兜底。
    // 和 locale/zh.json、locale/en.json 保持一致；界面自带的这份是兜底，
    // 缺了 locale 服务也不会显示成 key 名。
    // locale 的字典是扁平的：key 就是这一整串，不能写成嵌套对象，
    // 否则 t('organize.button') 查不到会原样把 key 显示在界面上。
    const LOCALE_ZH = {
      title: '习惯库',
      'organize.button': '整理习惯',
      'organize.busy': '整理中…',
      'switch.on': '习惯模式',
      'switch.off': '习惯模式',
      'switch.onTitle': '正在参考你的习惯，点击关闭',
      'switch.offTitle': '没有参考你的习惯，点击开启',
      'panel.loadFailed': '习惯库加载失败',
    }
    const LOCALE_EN = {
      title: 'Habit library',
      'organize.button': 'Organize habits',
      'organize.busy': 'Organizing…',
      'switch.on': 'Habits on',
      'switch.off': 'Habits off',
      'switch.onTitle': 'Your habits are being used; click to turn off',
      'switch.offTitle': 'Your habits are not used; click to turn on',
      'panel.loadFailed': 'Habit library failed to load',
    }

    const TAB_KIND = 'shyj-habit'
    const TAB_TYPE_ID = '@shyj/habit'
    // 主列页面的 key，左侧图标和主列页面靠它对上
    const MAIN_PANEL_ID = 'shyj-habit'
    const NS = 'shyj-habit'

    // ── 与宿主主题一致的样式。不写死颜色，只用主题变量。 ──────────
    // 全部走宿主真实主题变量（--dsw-alias-*），深浅色自动跟随。
    // 之前用的 --dsh-color-* 根本不存在，一直落在硬编码回退值上，所以蓝按钮在白色界面里很突兀。
    const C = {
      bg1: 'var(--dsw-alias-bg-layer-1)',
      bg2: 'var(--dsw-alias-bg-layer-2)',
      border1: 'var(--dsw-alias-border-l1)',
      border2: 'var(--dsw-alias-border-l2)',
      text: 'var(--dsw-alias-label-primary)',
      sub: 'var(--dsw-alias-label-secondary)',
      brand: 'var(--dsw-alias-brand-primary)',
      ok: 'var(--dsw-alias-state-success-primary)',
      idle: 'var(--dsw-alias-state-idle-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      err: 'var(--dsw-alias-state-error-primary)',
      // 三档把握度的浅色底：徽章和统计点用，跟 --dsw-alias-state-* 主色同源。
      // 主题没有现成的浅色变量，用 color-mix 从主色兑出，深浅色都跟随。
      okBg: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent)',
      warnBg: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent)',
      idleBg: 'color-mix(in srgb, var(--dsw-alias-state-idle-primary) 12%, transparent)',
      // 中性底：用于"有活要干"这类既非正常也非异常的状态，避免占掉语义色的坑
      tint: 'color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent)',
    }

    // 把握度三档的分界，必须和后端判断一致：
    //   MIN_CONF 以下不参与注入（对应 MIN_INJECT_CONFIDENCE）
    //   CONF_SURE 以上算比较肯定
    // 改后端阈值时这里要跟着改，否则界面显示和实际取用会对不上。
    const MIN_CONF = 0.2
    const CONF_SURE = 0.7

    // 清单展开/收起的过渡时长，高度和透明度共用一个值，保证同步。
    const LIST_ANIM_MS = 220

    // 写入按钮的文案：勾了几条就写几条。冲突只是提示，不写。
    const commitLabel = (added, reinforced, conflicted = 0) => {
      const parts = []
      if (added > 0) parts.push(`新增 ${added}`)
      if (reinforced > 0) parts.push(`强化 ${reinforced}`)
      if (conflicted > 0) parts.push(`降把握 ${conflicted}`)
      return `确认写入 ${parts.join(' · ')}`
    }

    const S = {
      // 侧栏底部的图标按钮
      btn: {
        display: 'flex', alignItems: 'center', gap: 6, border: 'none',
        background: 'transparent', color: 'inherit', cursor: 'pointer',
        font: 'inherit', borderRadius: 6, padding: '4px 8px', opacity: 0.75,
      },
      // 主操作：跟宿主一致，用文字色打底而不是蓝色
      primary: {
        border: 'none', borderRadius: 6, padding: '7px 14px', cursor: 'pointer',
        font: 'inherit', fontWeight: 500,
        background: C.brand, color: C.bg1,
      },
      // 次操作：描边按钮，跟主操作并排也不抢
      ghost: {
        border: `1px solid ${C.border2}`, borderRadius: 6,
        padding: '6px 12px', cursor: 'pointer', font: 'inherit',
        background: 'transparent', color: C.text,
      },
      dim: { opacity: 0.6, fontSize: 12, color: C.sub },
      card: {
        border: `1px solid ${C.border1}`, borderRadius: 12,
        padding: 14, marginBottom: 12, background: C.bg1,
      },
      row: {
        display: 'flex', alignItems: 'baseline', gap: 8,
        padding: '6px 0', borderBottom: `1px solid ${C.border1}`,
      },
      mono: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 12, color: C.sub,
      },
      // 三类结果的小标签。
      // 语义色收窄：绿只表示"正常/在用"，琥珀只表示"需要你决定"，
      // 所以"新增""强化"这两个不危险的事实用中性标签，靠文字区分；
      // 只有"冲突"是真异常，保留红。
      tagAdded: {
        display: 'inline-block', padding: '1px 7px', borderRadius: 4,
        fontSize: 11, fontWeight: 600, lineHeight: 1.6,
        color: C.sub, background: C.tint,
      },
      tagReinforced: {
        display: 'inline-block', padding: '1px 7px', borderRadius: 4,
        fontSize: 11, fontWeight: 600, lineHeight: 1.6,
        color: C.sub, background: C.tint,
      },
      tagConflicted: {
        display: 'inline-block', padding: '1px 7px', borderRadius: 4,
        fontSize: 11, fontWeight: 600, lineHeight: 1.6,
        color: '#fff', background: C.err,
      },
      // 左边一道色条，比整块底色更轻
      stripAdded: { borderLeft: `3px solid ${C.ok}`, paddingLeft: 10 },
      stripReinforced: { borderLeft: `3px solid ${C.warn}`, paddingLeft: 10 },
      stripConflicted: { borderLeft: `3px solid ${C.err}`, paddingLeft: 10 },
      // ── 习惯条目的版面令牌 ──
      // 条目：左侧色条 + 内容。色条贴着内容高度，不整行拉满。
      item: {
        position: 'relative', display: 'flex', gap: 12,
        padding: '11px 12px 11px 0', borderRadius: 9, cursor: 'pointer',
        transition: 'background .14s',
      },
      itemOpen: { background: C.bg2 },
      spine: { width: 3, flex: 'none', borderRadius: 3, alignSelf: 'stretch', marginLeft: 1 },
      // 把握度徽章：浅底 + 同色圆点 + 数字
      badge: {
        flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 5,
        padding: '2px 8px 2px 7px', borderRadius: 999,
        fontSize: 11, fontWeight: 600, lineHeight: '16px',
        fontVariantNumeric: 'tabular-nums',
      },
      // 分组头
      groupHead: {
        display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer',
        userSelect: 'none', padding: '0 0 9px 1px',
      },
      // 组名用各档自己的颜色，而不是统一灰：
      // 灰字和条目的"适用范围"同色同号，看不出这是分组标题。
      groupName: {
        fontSize: 12, fontWeight: 700, letterSpacing: '.01em',
      },
      groupCount: {
        fontSize: 11, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
        padding: '0 6px', borderRadius: 999, lineHeight: '16px',
      },
      // 展开后的调整区
      ops: {
        display: 'flex', alignItems: 'center', gap: 8,
        marginTop: 11, paddingTop: 11, borderTop: `1px solid ${C.border1}`,
      },
      // 诊断区：整体压灰，默认折叠
      diagToggle: {
        display: 'flex', alignItems: 'center', gap: 6, width: '100%',
        border: 'none', background: 'transparent', color: C.sub,
        cursor: 'pointer', font: 'inherit', fontSize: 11, padding: 0,
        textAlign: 'left',
      },
      input: {
        width: '100%', boxSizing: 'border-box', font: 'inherit', fontSize: 13,
        padding: '6px 8px', borderRadius: 6,
        border: `1px solid ${C.border2}`, background: C.bg1, color: C.text,
      },
      diagBtn: {
        border: `1px solid ${C.border1}`, borderRadius: 4, padding: '2px 8px',
        cursor: 'pointer', font: 'inherit', fontSize: 11,
        background: 'transparent', color: C.sub, marginTop: 6,
      },
    }

    /** 小书签图标，尺寸可调，和侧栏现有图标同风格。 */
    // 图标：跟宿主一致的 16px、1.5 描边、跟着 currentColor 走
    function svg(props, children) {
      const size = props?.size ?? 15
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      }, ...children)
    }

    // 习惯库：一个点加一条横线，像被记下来的一条
    function Icon(props) {
      return svg(props, [
        h('circle', { key: 'a', cx: 3.5, cy: 8, r: 1.75, fill: 'currentColor', stroke: 'none' }),
        h('path', { key: 'b', d: 'M7.25 8h6.25' }),
      ])
    }

    // 习惯开关：开是实心圈里打钩，关是空心圈
    function SwitchIcon(props) {
      return props?.on
        ? svg(props, [
            h('circle', { key: 'a', cx: 8, cy: 8, r: 6.25, fill: 'currentColor', stroke: 'none' }),
            h('path', { key: 'b', d: 'M5.4 8.15l1.75 1.75 3.5-3.6', stroke: 'var(--dsw-alias-bg-base)' }),
          ])
        : svg(props, [h('circle', { key: 'a', cx: 8, cy: 8, r: 6.25 })])
    }

    // 管家：礼帽 + 帽檐 + 圆脸 + 八字胡 + 山羊胡 + 领口 + 翻领 + 领结 + 肩线。
    // 用 24 的坐标系而不是 svg() 默认的 16——帽子、胡子和领口挤在 16 格里会糊住。
    // 线宽 1.1 是按 132px 放大后倒推的：SVG 线宽随 viewBox 等比缩放，
    // 用 1.5 放到 132px 就是 8px 粗，会糊成一坨。
    function ButlerIcon(props) {
      return h('svg', {
        width: props?.size ?? 24, height: props?.size ?? 24, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.1,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      },
      // 礼帽：帽身 + 帽带 + 帽檐
      h('path', { key: 'hat', d: 'M8.7 5.4V3.7c0-.4.3-.8.8-.8h5c.5 0 .8.4.8.8v1.7' }),
      h('path', { key: 'band', d: 'M8.7 4.7h6.6' }),
      h('path', { key: 'brim', d: 'M7.3 5.4h9.4' }),
      // 脸
      h('path', { key: 'face', d: 'M8.9 9.2a3.1 3.1 0 0 1 6.2 0v.9a3.1 3.1 0 0 1-6.2 0z' }),
      // 眼睛
      h('circle', { key: 'e1', cx: 10.7, cy: 9.1, r: 0.5, fill: 'currentColor', stroke: 'none' }),
      h('circle', { key: 'e2', cx: 13.3, cy: 9.1, r: 0.5, fill: 'currentColor', stroke: 'none' }),
      // 八字胡 + 人中 + 山羊胡
      h('path', { key: 'm1', d: 'M10.2 10.6c.5-.5 1.2-.5 1.8 0' }),
      h('path', { key: 'm2', d: 'M13.8 10.6c-.5-.5-1.2-.5-1.8 0' }),
      h('path', { key: 'ph', d: 'M12 11.9v.5' }),
      h('path', { key: 'lip', d: 'M11.2 12.2c.5.5 1.1.5 1.6 0' }),
      h('path', { key: 'go', d: 'M11.7 13.1c.2.3.5.4.6.4s.4-.1.6-.4' }),
      // 领口 + 翻领 + 领结
      h('path', { key: 'col', d: 'M10.3 12.6l1.7 1.3 1.7-1.3' }),
      h('path', { key: 'lap', d: 'M9.7 14.6l2.3 2.1 2.3-2.1' }),
      h('path', { key: 'b1', d: 'M11 14.6l1 .9 1-.9' }),
      h('path', { key: 'b2', d: 'M11 16.4l1-.9 1 .9' }),
      // 肩
      h('path', { key: 's1', d: 'M8.9 14.2l-1.9.8c-.7.3-1.1 1-1.1 1.7v4.6' }),
      h('path', { key: 's2', d: 'M15.1 14.2l1.9.8c.7.3 1.1 1 1.1 1.7v4.6' }))
    }

    /**
     * 页面不属于任何会话，走不了 commands.execute（那必须绑 agent）。
     * 宿主的 connection.fetch 上挂了几条 POST 路由，相对路径同源请求即可。
     */
    const API_BASE = '/api/shyj-habit'

    const postJson = async (path, body) => {
      const res = await fetch(API_BASE + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      })
      const data = await res.json().catch(() => null)
      if (!data?.ok) throw new Error(data?.message ?? `宿主返回 HTTP ${res.status}`)
      return data
    }

    // ── 习惯库面板 ────────────────────────────────────────────────
    // 注意：这个环境里 React 只保证 createElement/useState/useEffect 可用，
    // useCallback/useRef/Component 都没有，所以这里一律用普通函数 + useState。
    function RecallPanel(props) {

      const [status, setStatus] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      const [diff, setDiff] = useState(null)
      // 默认全收；这里存被取消勾选的下标
      // 用字符串键存，避免依赖 Set 的可变比较
      // 取消勾选的下标，两类各存各的：{ added: {0:true}, reinforced: {1:true} }
      const [unpicked, setUnpicked] = useState({ added: {}, reinforced: {}, conflicted: {} })
      const [mergePlan, setMergePlan] = useState(null) // { total, groups: [...] }
      const [mergeOff, setMergeOff] = useState({}) // 未勾选的组下标
      const [confLog, setConfLog] = useState(null) // 把握度变更日志，展开时才读
      const [bootMs, setBootMs] = useState(null) // 首屏读取耗时
      // 每一步都留痕，卡住时能看出卡在哪
      const [steps, setSteps] = useState([])
      // 面板级的"已关闭"标记 + abort 信号。不占 state：这两个只给异步回调读，不需要触发渲染。
      const aliveRef = { closed: false, diagOpen: false, ctrl: null }
      // 闭包可能来自上一次渲染（热重载/状态恢复），那时 aliveRef.ctrl 还是 null。
      // 用到时才建，保证永远拿得到 signal。
      const ctrl = () => (aliveRef.ctrl ??= new AbortController())
      // 诊断没展开时没人会看这些步骤，记了也是白白触发整块重渲染。
      // 面板关掉之后就彻底不再写了 —— 这是关闭时那一下卡顿的来源。
      const addStep = (msg) => {
        if (aliveRef.closed) return
        if (!aliveRef.diagOpen) return
        setSteps((prev) => [...prev, `${new Date().toLocaleTimeString('zh-CN')}  ${msg}`])
      }

      // 统一走宿主开的同源路由：页面不属于任何会话，commands.execute 又必须绑 agent。
      const callCommand = async (name, rawInput) => {
        const out = await postJson('/command', { name, rawInput: rawInput ?? '' })
        return out.text ?? ''
      }

      // 读一次状态。整理/提交/丢弃之后也用它刷新。
      // 把握度变更日志：展开时才读，不占首屏
      const loadLog = async () => {
        try {
          const data = await postJson('/log', { limit: 100 })
          setConfLog(data.items ?? [])
        } catch (e) { setError(String(e?.message ?? e)) }
      }
      const clearLog = async () => {
        try {
          await postJson('/log', { clear: true })
          setConfLog([])
          setNotice('变更日志已清空，习惯库不受影响。')
        } catch (e) { setError(String(e?.message ?? e)) }
      }

      const refresh = async ({ force = false } = {}) => {
        // 两段读，别串成一个 await：
        // /list 只碰本地习惯文件，毫秒级；/status 还要扫全部会话算"几个没整理"，
        // 那一步才是慢的。先让清单出来，未整理数后到。
        try {
          addStep('读清单')
          const t0 = Date.now()
          const list = await postJson('/list', { force })
          addStep(`清单往返 ${Date.now() - t0}ms`)
          setStatus((cur) => ({ ok: true, habits: list.habits, items: list.items, fresh: cur?.fresh ?? null }))
          setError(null)
        } catch (e) { setError(String(e?.message ?? e)); addStep('清单失败：' + String(e?.message ?? e)); return }
        try {
          const t1 = Date.now()
          const st = await postJson('/status', { force })
          addStep(`未整理数往返 ${Date.now() - t1}ms`)
          setStatus((cur) => ({ ok: true, habits: st.habits, items: cur?.items ?? st.items, fresh: st.fresh }))
        } catch (e) { addStep('未整理数失败：' + String(e?.message ?? e)) }
      }

      const inputStyle = S.input

      // ── 手动增删改（和 /shyj-habit-add /shyj-habit-edit /shyj-habit-delete 同一套命令）──
      const [addOpen, setAddOpen] = useState(false)
      const [addClaim, setAddClaim] = useState('')
      const [addScope, setAddScope] = useState('')
      const [editing, setEditing] = useState(null)   // { id, claim, scope }
      const [pendingDelete, setPendingDelete] = useState(null) // habitId
      const [opsBusy, setOpsBusy] = useState(false)
      // 拖动滑条时的临时值，松手才发命令。不这样的话拖一下就发一次请求。
      const [draftConf, setDraftConf] = useState(null)
      const [activeId, setActiveId] = useState(null) // 点开的那一条，操作按钮跟着它出现

      // 命令回的是一段文本，可能是 JSON（--json 的整理结果），也可能是一句中文说明。
      const parseMaybeJson = (text) => {
        try { return JSON.parse(text) } catch { return { message: text } }
      }

      // 所有手动操作都走现有命令，UI 不直接碰数据文件。
      const runCmd = async (line) => {
        const text = await callCommand(line.replace(/^\//, '').split(' ')[0], line.replace(/^\/[^ ]+\s*/, ''))
        // 面板在请求途中被关掉时，也别再往下写 state
        if (aliveRef.closed) return null
        return parseMaybeJson(text)
      }

      const submitAdd = async () => {
        const claim = addClaim.trim()
        if (!claim || opsBusy) return
        setOpsBusy(true); setError(null)
        try {
          const payload = await runCmd(
            '/shyj-habit-add ' + claim + (addScope.trim() ? ` | ${addScope.trim()}` : ''),
            'add',
          )
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '没加进去'); return }
          setAddClaim(''); setAddScope(''); setAddOpen(false)
          setListOpen(true)
          setNotice(`已记下：${claim}`)
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setOpsBusy(false) }
      }

      const submitEdit = async () => {
        if (!editing || opsBusy) return
        // 只发用户真的改了的字段，另一个留空表示"不动"
        const claim = editing.claim.trim()
        const scope = editing.scope.trim()
        if (!claim && !scope) return
        setOpsBusy(true); setError(null)
        try {
          const payload = await runCmd(`/shyj-habit-edit ${editing.id} | ${claim} | ${scope}`, 'edit')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '没改成'); return }
          setEditing(null)
          setNotice('已更新。')
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setOpsBusy(false) }
      }

      const submitDelete = async (habitId) => {
        if (opsBusy) return
        setOpsBusy(true); setError(null)
        try {
          const payload = await runCmd(`/shyj-habit-delete ${habitId}`, 'delete')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '没删掉'); return }
          setPendingDelete(null)
          setNotice('已删除，以后不再参考。')
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setOpsBusy(false) }
      }

      const submitSetConf = async (habitId, value) => {
        setDraftConf(null)
        if (opsBusy) return
        setOpsBusy(true); setError(null)
        try {
          const payload = await runCmd(`/shyj-habit-setconf ${habitId} ${Number(value).toFixed(2)}`, 'setconf')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '没设成'); return }
          setNotice(`把握已设为 ${Number(value).toFixed(2)}。`)
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setOpsBusy(false) }
      }

      // 宿主侧有没有真的执行命令，看这个日志最直接
      // 诊断默认收起，只有排查问题时才展开
      const [diagOpen, setDiagOpen] = useState(false)
      aliveRef.diagOpen = diagOpen
      // 已记住的清单默认收起：面板打开时先看"要做什么"，不是看"有什么"
      const [listOpen, setListOpen] = useState(false)
      // 整理完没提炼出新习惯时，把结果留住让用户决定这批算不算看过
      const [emptyScan, setEmptyScan] = useState(null)
      // commands.list 能看出宿主到底把哪些命令注册给了这个 agent
      useEffect(() => {
        let alive = true
        const tBoot = Date.now()
        aliveRef.closed = false
        aliveRef.ctrl = new AbortController()
        // 三条互不依赖，并行发。原来串行执行还要读两遍 trace，
        // 打开面板时那几次往返叠加起来就是肉眼可见的卡顿。
        ;(async () => {
          if (!alive) return
          await refresh({ force: true })
          if (alive) setBootMs(Date.now() - tBoot)
        })()
        return () => {
          alive = false
          // 面板被卸载：所有还在等文件的轮询立刻停，不再空转到超时
          aliveRef.closed = true
          aliveRef.ctrl?.abort()
        }
      }, [])

      // 一键整理：范围永远是全部未处理的会话，与在哪个会话里点无关。
      const organize = async () => {
        if (busy) return
        setBusy(true); setError(null); setNotice(null)
        try {
          const payload = await runCmd('/shyj-habit --json', 'organize')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '整理失败'); return }
          if (payload?.empty) {
            // 扫过新会话却没提炼出来：这批算不算看过要用户定，不能替他决定。
            // 没有新会话可扫时没有可接受的量，直接提示即可。
            const scanned = payload.scannedSessions ?? 0
            if (scanned > 0) {
              setEmptyScan({ message: payload.message, dropped: payload.dropped ?? [], scanned })
            } else {
              setNotice(payload.message ?? '没有新的对话要整理。')
            }
            await refresh()
            return
          }
          setDiff(payload)
          setUnpicked({ added: {}, reinforced: {}, conflicted: {} })
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setBusy(false) }
      }

      const commit = async () => {
        if (busy) return
        const addedAll = diff?.added ?? []
        const reinforcedAll = diff?.reinforced ?? []
        // 只传勾选的；两类都全选时不传参数，走"全收"默认分支
        const pickedAdded = addedAll.map((_, i) => i).filter((i) => !unpicked.added[i])
        const pickedReinforced = reinforcedAll.map((_, i) => i).filter((i) => !unpicked.reinforced[i])
        const conflictedAll = diff?.conflicted ?? []
        const pickedConflicted = conflictedAll.map((_, i) => i).filter((i) => !unpicked.conflicted[i])
        if (pickedAdded.length + pickedReinforced.length === 0 && pickedConflicted.length === 0) return
        // 冲突也要显式传：后端不传就不采纳，不能靠"全收"默认分支。
        const allPicked =
          pickedAdded.length === addedAll.length && pickedReinforced.length === reinforcedAll.length
        const arg = allPicked
          ? ` --conflicted ${pickedConflicted.join(',')}`
          : ` --added ${pickedAdded.join(',')} --reinforced ${pickedReinforced.join(',')} --conflicted ${pickedConflicted.join(',')}`

        setBusy(true); setError(null)
        try {
          const payload = await runCmd('/shyj-habit-commit' + arg, 'commit')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '写入失败'); return }
          const skip = (addedAll.length - pickedAdded.length) + (reinforcedAll.length - pickedReinforced.length)
          setDiff(null)
          setUnpicked({ added: {}, reinforced: {}, conflicted: {} })
          setNotice(
            `已写入 新增 ${pickedAdded.length} · 强化 ${pickedReinforced.length}`
              + (pickedConflicted.length > 0 ? ` · 标冲突 ${pickedConflicted.length}` : '')
              + `${skip > 0 ? `，跳过 ${skip} 条` : ''}，当前共 ${payload?.habits ?? '?'} 条习惯。`,
          )
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setBusy(false) }
      }

      const discard = async () => {
        if (busy) return
        setBusy(true); setError(null)
        try {
          await runCmd('/shyj-habit-discard', 'discard')
          setDiff(null); setNotice('已丢弃，没有写入。')
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setBusy(false) }
      }

      // 合并第一步：只出方案，库里的数据一点不动。
      // 接受"这批没新习惯"：只推进 cursor，不改任何习惯
      const acceptEmpty = async () => {
        if (opsBusy || !emptyScan) return
        setOpsBusy(true); setError(null)
        try {
          const payload = await runCmd('/shyj-habit-accept', 'accept')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '没标记成'); return }
          setNotice(payload?.message ?? '已把这些会话标记为看过，之后不再重复整理。')
          setEmptyScan(null)
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setOpsBusy(false) }
      }

      const planMerge = async () => {
        if (busy) return
        setBusy(true); setError(null); setNotice(null)
        try {
          const payload = await runCmd('/shyj-habit-merge', 'merge')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '合并失败'); return }
          if (payload?.empty) {
            setMergePlan(null); setMergeOff({})
            setNotice(payload.message ?? '没有发现重复的习惯。')
            return
          }
          setMergePlan(payload)
          setMergeOff({})
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setBusy(false) }
      }

      const commitMerge = async () => {
        if (busy || !mergePlan) return
        const groups = mergePlan.groups ?? []
        const picked = groups.map((_, i) => i).filter((i) => !mergeOff[i])
        if (picked.length === 0) return
        const arg = picked.length === groups.length ? '' : ` ${picked.join(',')}`

        setBusy(true); setError(null)
        try {
          const payload = await runCmd('/shyj-habit-merge-commit' + arg, 'merge-commit')
          if (payload === null) return
          if (payload?.ok === false) { setError(payload.message ?? '合并失败'); return }
          const skipped = groups.length - picked.length
          setMergePlan(null); setMergeOff({})
          setNotice(
            `已整理 ${payload?.merged ?? 0} 组，收掉 ${payload?.dropped ?? 0} 条重复的习惯`
              + `${skipped > 0 ? `，跳过 ${skipped} 组` : ''}，当前共 ${payload?.total ?? '?'} 条。`,
          )
          await refresh()
        } catch (e) { setError(String(e?.message ?? e)) }
        finally { setBusy(false) }
      }

      const st = status

      // 三档计数：统计条和下面的分组用同一套口径，数字对得上。
      const allItems = st?.items ?? []
      const toneCount = { sure: 0, mid: 0, off: 0 }
      allItems.forEach((it) => {
        const r = typeof it.confidence === 'number'
          ? Math.max(0, Math.min(1, it.confidence)) : 0
        toneCount[r < MIN_CONF ? 'off' : r < CONF_SURE ? 'mid' : 'sure'] += 1
      })

      // 走 --refresh 强制重读文件，否则读到的是插件缓存，外部改动看不到。
      const kids = [
        // 标题行：标题 + 刷新图标。刷新走图标，不再占一行文字宽度。
        h('div', {
          key: 'title',
          style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 20 },
        },
          h('div', {
            style: { flex: 1, fontSize: 17, fontWeight: 650, color: C.text, lineHeight: '24px', letterSpacing: '-.011em' },
          }, '习惯库'),
          h('button', {
            type: 'button',
            disabled: busy,
            onClick: () => { if (!busy) refresh({ force: true }) },
            title: '重新读取习惯库',
            style: {
              border: 'none', background: 'transparent', color: C.sub, flex: 'none',
              cursor: busy ? 'default' : 'pointer', font: 'inherit', fontSize: 13,
              padding: '4px 7px', borderRadius: 7, lineHeight: 1,
              opacity: busy ? 0.4 : 1,
            },
          }, '⟳')),
      ]

      // 状态卡：整页唯一"会变"的位置。
      // 有活时显示待整理数 + 两个并列操作；没活时压缩成一行说明。
      // 配色：待整理不是异常，用中性底，不占琥珀。
      if (st !== null) {
        const fresh = st.fresh
        const hasWork = typeof fresh === 'number' && fresh > 0
        kids.push(h('div', {
          key: 'stat',
          style: {
            display: 'flex', alignItems: 'center', gap: 10,
            padding: hasWork ? '12px 13px' : '10px 13px',
            borderRadius: 10, marginBottom: 10,
            background: hasWork ? C.tint : C.bg2,
            border: `1px solid ${C.border1}`,
          },
        },
          h('div', { style: { flex: 1, minWidth: 0 } },
            hasWork
              ? h('div', { style: { fontSize: 13, fontWeight: 600, color: C.text, lineHeight: '20px' } },
                  h('span', { style: { fontSize: 19, fontWeight: 650, letterSpacing: '-.02em', marginRight: 4 } }, String(fresh)),
                  '个会话有新内容')
              : h('div', { style: { fontSize: 13, fontWeight: 600, color: C.text, lineHeight: '20px' } }, '全部整理完了'),
            h('div', { style: { marginTop: 2, fontSize: 12, color: C.sub } },
              hasWork
                ? (busy ? '正在扫描会话…' : '有新会话还没整理')
                : h('span', { style: { display: 'inline-flex', alignItems: 'baseline', gap: 10 } },
                    h('span', { style: { display: 'inline-flex', alignItems: 'baseline', gap: 5 } },
                      h('span', { style: { width: 6, height: 6, borderRadius: '50%', background: C.ok, alignSelf: 'center' } }),
                      h('b', { style: { color: C.text, fontWeight: 650, fontSize: 13 } }, String(toneCount.sure)), '在用'),
                    h('span', { style: { display: 'inline-flex', alignItems: 'baseline', gap: 5 } },
                      h('span', { style: { width: 6, height: 6, borderRadius: '50%', background: C.warn, alignSelf: 'center' } }),
                      h('b', { style: { color: C.text, fontWeight: 650, fontSize: 13 } }, String(toneCount.mid)), '观察中'),
                    h('span', { style: { display: 'inline-flex', alignItems: 'baseline', gap: 5 } },
                      h('span', { style: { width: 6, height: 6, borderRadius: '50%', background: C.idle, alignSelf: 'center' } }),
                      h('b', { style: { color: C.text, fontWeight: 650, fontSize: 13 } }, String(toneCount.off)), '未启用'))),
            busy
              ? h('div', { style: { height: 3, borderRadius: 2, background: C.border1, overflow: 'hidden', marginTop: 8 } },
                  h('div', { style: { height: '100%', width: '42%', background: C.brand, borderRadius: 2 } }))
              : null),
          // 两个同类操作并列：整理高频、查重低频，但都是"点→等→看→勾→确认"的同一套流程。
          // 忙的时候都禁掉，避免同时跑两个模型任务。
          h('button', {
            type: 'button', onClick: organize, disabled: busy,
            style: {
              border: 'none', borderRadius: 7, height: 28, padding: '0 14px', flex: 'none',
              font: 'inherit', fontSize: 12, fontWeight: 600, lineHeight: '1',
              background: C.brand, color: C.bg1,
              opacity: busy ? 0.45 : 1, cursor: busy ? 'default' : 'pointer',
            },
          }, busy ? '整理中…' : (diff ? '重新整理' : '整理')),
          h('button', {
            type: 'button', onClick: planMerge, disabled: busy,
            style: {
              border: `1px solid ${C.border2}`, borderRadius: 7, height: 28, padding: '0 13px', flex: 'none',
              font: 'inherit', fontSize: 12, lineHeight: '1', background: 'transparent', color: C.text,
              opacity: busy ? 0.45 : 1, cursor: busy ? 'default' : 'pointer',
            },
          }, mergePlan ? '重新查重' : '查重')))
      }

      // 扫过但没提炼出来：问一句这批算不算看过。
      // 不替用户决定，是因为"没找到"可能只是这次没提炼好，重扫可能还有。
      if (emptyScan) {
        const drops = emptyScan.dropped ?? []
        kids.push(h('div', {
          key: 'emptyScan',
          style: {
            marginBottom: 12, padding: '12px 14px', borderRadius: 10,
            background: C.warnBg, border: `1px solid ${C.warnBg}`,
          },
        },
          h('div', { style: { fontSize: 13, color: C.text, lineHeight: 1.6 } },
            `扫了 ${emptyScan.scanned} 个会话，${(emptyScan.message ?? '没提炼出新习惯').replace(/[。.]+$/, '')}。`),
          h('div', { style: { marginTop: 3, fontSize: 12, color: C.sub, lineHeight: 1.58 } },
            '这批算看过了吗？算看过就不再扫它们；不算的话，下次整理还会带上。'),
          drops.length > 0
            ? h('div', { style: { marginTop: 6, fontSize: 12, color: C.sub, lineHeight: 1.58 } },
                `另有 ${drops.length} 条候选找不到原话依据，已跳过：${drops.slice(0, 3).map((d) => '「' + d + '」').join('')}`)
            : null,
          h('div', { style: { display: 'flex', gap: 8, marginTop: 11 } },
            h('button', {
              type: 'button', onClick: acceptEmpty, disabled: opsBusy,
              style: {
                ...S.ghost, flex: 'none', border: 'none', background: C.brand,
                color: C.bg1, fontWeight: 600, padding: '5px 14px',
                opacity: opsBusy ? 0.6 : 1, cursor: opsBusy ? 'default' : 'pointer',
              },
            }, '算看过'),
            h('button', {
              type: 'button', onClick: () => setEmptyScan(null), disabled: opsBusy,
              style: {
                ...S.ghost, flex: 'none', padding: '5px 14px',
                opacity: opsBusy ? 0.6 : 1, cursor: opsBusy ? 'default' : 'pointer',
              },
            }, '先留着'))))
      }

      // 合并方案：默认全勾，和整理一样的确认流程
      if (mergePlan) {
        const groups = mergePlan.groups ?? []
        const pickedCount = groups.length - Object.keys(mergeOff).length
        const gRows = groups.map((g, i) => {
          const on = !mergeOff[i]
          return h('div', {
            key: 'mg' + i,
            style: { ...S.stripAdded, paddingTop: 8, paddingBottom: 8, marginTop: i === 0 ? 0 : 8 },
          },
            h('label', { style: { display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' } },
              h('input', {
                type: 'checkbox', checked: on, style: { marginTop: 3, flexShrink: 0 },
                onChange: () => setMergeOff((cur) => {
                  const next = { ...cur }
                  if (next[i]) delete next[i]; else next[i] = true
                  return next
                }),
              }),
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', { style: { fontSize: 13, lineHeight: 1.6 } }, g.claim),
                g.scope ? h('div', { style: { marginTop: 3, fontSize: 11, color: C.sub } }, g.scope) : null,
                // 被并掉的原始条目：让人确认这确实是同一件事，而不是模型乱并
                h('div', { style: { marginTop: 6 } },
                  ...(g.members ?? []).map((m, k) => h('div', {
                    key: 'm' + k,
                    style: {
                      fontSize: 12, color: C.sub, lineHeight: 1.6,
                      textDecoration: 'line-through', textDecorationColor: C.idle,
                    },
                  }, m.claim + (m.scope ? `（${m.scope}）` : '')))),
                g.reason
                  ? h('div', { style: { marginTop: 5, fontSize: 11, color: C.sub, opacity: 0.85 } }, '为什么：' + g.reason)
                  : null)))
        })

        kids.push(h('div', { key: 'mplan', style: { ...S.card, marginTop: 12 } },
          h('div', { style: { ...S.dim, marginBottom: 8 } },
            `${mergePlan.total} 条习惯里有 ${groups.length} 组可能重复，勾选要整理掉的：`),
          ...gRows,
          h('div', { style: { display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' } },
            h('button', {
              type: 'button', onClick: commitMerge, disabled: busy || pickedCount === 0,
              style: { ...S.primary, opacity: busy || pickedCount === 0 ? 0.5 : 1 },
            }, `整理 ${pickedCount} 组`),
            h('button', {
              type: 'button', onClick: () => { setMergePlan(null); setMergeOff({}) },
              style: { ...S.dim, background: 'none', border: 'none', cursor: 'pointer', font: 'inherit' },
            }, '取消'))))
      }

      if (notice) {
        kids.push(h('div', { key: 'notice', style: { marginTop: 10, ...S.dim, whiteSpace: 'pre-wrap' } }, notice))
      }

      if (error) {
        kids.push(h('div', {
          key: 'err',
          style: { marginTop: 10, color: C.err, whiteSpace: 'pre-wrap', fontSize: 12 },
        }, error))
      }

      // ── 待确认的 diff ──
      if (diff) {
        const added = diff.added ?? []
        const selectedCount = added.filter((_, i) => !unpicked.added[i]).length
        const reinforced = diff.reinforced ?? []
        const conflicted = diff.conflicted ?? []
        // 强化也能逐条勾选；冲突只是提示，没有可写的动作，不计入。
        const rSelected = reinforced.filter((_, i) => !unpicked.reinforced[i]).length
        const cSelected = conflicted.filter((_, i) => !unpicked.conflicted[i]).length
        const writable = selectedCount + rSelected + cSelected
        const block = []

        // 顶部汇总：三类各带自己的色标，扫一眼就知道各多少
        block.push(h('div', { key: 'h', style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' } },
          h('span', { key: 'ha', style: { display: 'flex', gap: 5, alignItems: 'center' } },
            h('span', { key: 't', style: S.tagAdded }, '新增'),
            h('span', { key: 'n', style: { fontSize: 12, color: C.sub } }, String(added.length))),
          h('span', { key: 'hr', style: { display: 'flex', gap: 5, alignItems: 'center' } },
            h('span', { key: 't', style: S.tagReinforced }, '强化'),
            h('span', { key: 'n', style: { fontSize: 12, color: C.sub } }, String(reinforced.length))),
          h('span', { key: 'hc', style: { display: 'flex', gap: 5, alignItems: 'center' } },
            h('span', { key: 't', style: S.tagConflicted }, '冲突'),
            h('span', { key: 'n', style: { fontSize: 12, color: C.sub } }, String(conflicted.length)))))

        // 结构化数据缺了但命令给了 markdown，就把原文摆出来，别显示成空
        if (added.length === 0 && reinforced.length === 0 && conflicted.length === 0 && diff.diff) {
          block.push(h('pre', {
            key: 'raw',
            style: { ...S.mono, whiteSpace: 'pre-wrap', margin: '8px 0', opacity: 0.9, fontSize: 12 },
          }, diff.diff))
        }

        if (diff.boundary) {
          block.push(h('div', { key: 'bd', style: S.dim }, `读不了：${diff.boundary}`))
        }

        const dropped = diff.dropped ?? []
        if (dropped.length > 0) {
          block.push(h('div', { key: 'dh', style: { marginTop: 8, ...S.dim } },
            `${dropped.length} 条候选找不到原话依据，已跳过`))
          dropped.slice(0, 5).forEach((d, i) => {
            block.push(h('div', { key: 'dd' + i, style: { ...S.dim, paddingLeft: 8 } }, '· ' + d))
          })
        }

        if (added.length > 0) {
          const pickedCount = added.length - Object.keys(unpicked.added).length
          block.push(h('div', { key: 'ah', style: { marginTop: 12, marginBottom: 2, fontSize: 12, color: C.sub } },
            `已选 ${pickedCount}/${added.length}`))
          added.forEach((a, i) => {
            const on = !unpicked.added[i]
            block.push(h('label', {
              key: 'a' + i,
              style: { ...S.row, ...S.stripAdded, alignItems: 'flex-start', cursor: 'pointer', opacity: on ? 1 : 0.45 },
            },
              h('input', {
                type: 'checkbox',
                checked: on,
                style: { marginTop: 3, marginRight: 8, flexShrink: 0 },
                onChange: () => setUnpicked((prev) => {
                  const next = { ...prev, added: { ...prev.added } }
                  if (next.added[i]) delete next.added[i]
                  else next.added[i] = true
                  return next
                }),
              }),
              h('div', { style: { minWidth: 0 } },
                h('div', { style: on ? null : { textDecoration: 'line-through' } }, a.claim),
                a.scope ? h('div', { style: S.dim }, `范围：${a.scope}`) : null,
                a.quote ? h('div', { style: S.dim }, `依据：「${a.quote}」`) : null)))
          })
        }

        if (reinforced.length > 0) {
          const rPicked = reinforced.length - Object.keys(unpicked.reinforced).length
          block.push(h('div', { key: 'rh', style: { marginTop: 12, marginBottom: 2, fontSize: 12, color: C.sub } },
            `已有习惯找到新依据　已选 ${rPicked}/${reinforced.length}`))
          // 同一个习惯可能被强化多次，逐条平铺看起来像"重复的习惯"。
          // 按 habitId 收成一组，依据列在下面，勾选框只管这一组。
          reinforced.forEach((r, i) => {
            if (i > 0 && reinforced[i - 1].habitId === r.habitId) return
            const group = reinforced.map((x, j) => ({ x, j })).filter(({ x }) => x.habitId === r.habitId)
            const quotes = Array.from(new Set(group.map(({ x }) => x.quote).filter(Boolean)))
            const on = group.some(({ j }) => !unpicked.reinforced[j])
            block.push(h('label', {
              key: 'r' + i,
              style: { ...S.row, ...S.stripReinforced, alignItems: 'flex-start', cursor: 'pointer', opacity: on ? 1 : 0.45 },
            },
              h('input', {
                type: 'checkbox',
                checked: on,
                style: { marginTop: 3, marginRight: 8, flexShrink: 0 },
                onChange: () => setUnpicked((prev) => {
                  const next = { ...prev, reinforced: { ...prev.reinforced } }
                  // 整组一起勾/取消，避免同一条习惯的多次强化被拆开处理
                  const allOn = group.every(({ j }) => !next.reinforced[j])
                  for (const { j } of group) {
                    if (allOn) next.reinforced[j] = true
                    else delete next.reinforced[j]
                  }
                  return next
                }),
              }),
              h('div', { style: { minWidth: 0 } },
                h('div', { style: { display: 'flex', gap: 8, alignItems: 'baseline' } },
                  h('div', { style: on ? { lineHeight: 1.5 } : { lineHeight: 1.5, textDecoration: 'line-through' } },
                    r.claim ?? r.habitId),
                  group.length > 1 ? h('span', { style: { ...S.dim, flexShrink: 0 } }, `新依据 ×${group.length}`) : null),
                quotes.length > 0 ? h('div', { style: S.dim }, `新依据：「${quotes.join('」「')}」`) : null)))
          })
        }

        if (conflicted.length > 0) {
          const cPicked = conflicted.length - Object.keys(unpicked.conflicted).length
          block.push(h('div', { key: 'ch', style: { marginTop: 12, marginBottom: 2, fontSize: 12, color: C.sub } },
            `与此前记下的不一致　已选 ${cPicked}/${conflicted.length}`))
          block.push(h('div', { key: 'cnote', style: { ...S.dim, marginBottom: 4 } },
            '勾上 = 认同这条冲突，对应习惯的把握度会下降；降到 0.2 以下就不再参考。'))
          conflicted.forEach((c, i) => {
            const on = !unpicked.conflicted[i]
            block.push(h('label', {
              key: 'c' + i,
              style: { ...S.row, ...S.stripConflicted, alignItems: 'flex-start', cursor: 'pointer', opacity: on ? 1 : 0.45 },
            },
              h('input', {
                type: 'checkbox',
                checked: on,
                style: { marginTop: 3, marginRight: 8, flexShrink: 0 },
                onChange: () => setUnpicked((prev) => {
                  const next = { ...prev.conflicted }
                  if (next[i]) delete next[i]
                  else next[i] = true
                  return { ...prev, conflicted: next }
                }),
              }),
              h('div', { style: { minWidth: 0 } },
                h('div', { style: { lineHeight: 1.5 } }, c.claim ?? c.habitId),
                h('div', { style: S.dim }, `不一致：${c.reason ?? ''}`))))
          })
        }

        block.push(h('div', { key: 'btns', style: { display: 'flex', gap: 8, marginTop: 12 } },
          h('button', {
            key: 'ok', type: 'button', onClick: commit,
            disabled: busy || writable === 0,
            style: { ...S.primary, flex: 1, opacity: (busy || writable === 0) ? 0.5 : 1 },
          }, writable === 0 ? '没有可写入的条目' : commitLabel(selectedCount, rSelected, cSelected)),
          h('button', {
            key: 'no', type: 'button', onClick: discard, disabled: busy,
            style: { ...S.ghost, opacity: busy ? 0.6 : 1 },
          }, '放弃')))

        kids.push(h('div', { key: 'diff', style: { ...S.card, marginTop: 12 } }, block))
      }

      // ── 已记住的清单 ──
      // 按把握度分三组：在用、观察中、未启用（未启用的不参与注入）。
      // 15 条平铺分不出轻重，分组之后"我现在被哪些习惯影响"一眼能看到。
      const items = st?.items ?? []
      const confOf = (it) => (typeof it.confidence === 'number'
        ? Math.max(0, Math.min(1, it.confidence)) : 0)
      const toneOf = (r) => (r < MIN_CONF ? 'off' : r < CONF_SURE ? 'mid' : 'sure')
      const TONE = {
        sure: { color: C.ok, bg: C.okBg, name: '在用' },
        mid: { color: C.warn, bg: C.warnBg, name: '观察中' },
        off: { color: C.idle, bg: C.idleBg, name: '未启用' },
      }

      if (items.length > 0) {
        const groups = { sure: [], mid: [], off: [] }
        items.forEach((it) => groups[toneOf(confOf(it))].push(it))

        // 标题行兼折叠头：点一下展开/收起清单。默认收起，先给操作入口。
        // 清单块自己带卡片边框，这里不再加线，否则会出现双线。
        const head = h('div', {
          key: 'head',
          style: { display: 'flex', alignItems: 'center', gap: 8 },
        },
          h('button', {
            type: 'button',
            onClick: () => {
              if (listOpen) { setEditing(null); setPendingDelete(null); setActiveId(null) }
              setListOpen((v) => !v)
            },
            style: {
              display: 'flex', alignItems: 'center', gap: 7, flex: 1, minWidth: 0,
              background: 'transparent', border: 'none', padding: 0,
              cursor: 'pointer', font: 'inherit', textAlign: 'left',
            },
          },
            h('span', {
              style: {
                fontSize: 11, color: C.sub, width: 12, flex: 'none',
                transform: listOpen ? 'rotate(90deg)' : 'none', transition: 'transform .16s',
              },
            }, '▶'),
            h('span', { style: { ...S.groupName, color: C.sub } }, '习惯清单'),
            h('span', { style: { ...S.groupCount, color: C.sub, background: C.bg2 } }, String(items.length))),
          // 记一条：和组名同一行，不占正文空间
          h('button', {
            type: 'button',
            onClick: () => {
              setEditing(null); setPendingDelete(null)
              if (!listOpen) setListOpen(true)
              setAddOpen((v) => !v)
            },
            style: { ...S.diagBtn, marginTop: 0, flexShrink: 0 },
          }, addOpen ? '收起' : '＋ 记一条'))
        // 折叠头固定在卡片顶上，只有组内容进滚动区
        const body = []

        // 输入框单独一块，紧跟在标题行下面。
        // 点「记一条」会自动把清单打开，所以这里不用再看 listOpen。
        if (addOpen) {
          body.push(h('div', { key: 'add', style: { padding: '4px 0 12px' } },
            h('input', {
              value: addClaim, placeholder: '主张，比如：看到报错先看日志再改',
              onChange: (e) => setAddClaim(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') submitAdd() },
              style: S.input,
            }),
            h('input', {
              value: addScope, placeholder: '适用范围（可留空）',
              onChange: (e) => setAddScope(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') submitAdd() },
              style: { ...S.input, marginTop: 6 },
            }),
            h('button', {
              type: 'button', onClick: submitAdd,
              disabled: opsBusy || !addClaim.trim(),
              style: {
                ...S.primary, marginTop: 8, padding: '5px 12px', fontSize: 12,
                opacity: opsBusy || !addClaim.trim() ? 0.5 : 1,
              },
            }, '记下')))
        }

        // 渲染单条习惯
        const renderItem = (it, i) => {
          const ratio = confOf(it)
          const tone = toneOf(ratio)
          const T = TONE[tone]
          const pct = Math.round(ratio * 100) + '%'
          const isEditing = editing && editing.id === it.id
          const isDeleting = pendingDelete === it.id
          const showActions = activeId === it.id || isEditing || isDeleting
          // 编辑态：就地换成两个输入框
          if (isEditing) {
            return h('div', {
              key: 'i' + i,
              onClick: (e) => e.stopPropagation(),
              style: { ...S.item, cursor: 'default' },
            },
              h('span', { style: { ...S.spine, background: T.color } }),
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('input', {
                  value: editing.claim, placeholder: '主张',
                  onChange: (e) => setEditing({ ...editing, claim: e.target.value }),
                  style: S.input,
                }),
                h('input', {
                  value: editing.scope, placeholder: '适用范围（可留空）',
                  onChange: (e) => setEditing({ ...editing, scope: e.target.value }),
                  style: { ...S.input, marginTop: 6 },
                }),
                h('div', { style: { display: 'flex', gap: 8, marginTop: 9 } },
                  h('button', {
                    type: 'button', onClick: submitEdit, disabled: opsBusy,
                    style: { ...S.primary, padding: '4px 12px', fontSize: 12 },
                  }, '保存'),
                  h('button', {
                    type: 'button', onClick: () => setEditing(null),
                    style: { ...S.ghost, padding: '4px 12px', fontSize: 12 },
                  }, '取消'))))
          }

          return h('div', {
            key: 'i' + i,
            // 点一下这条才展开操作，点别处或再点一次收起。
            // 不用悬停：悬停会随鼠标经过不断改行高，整页跟着跳。
            onClick: () => setActiveId((cur) => (cur === it.id ? null : it.id)),
            style: { ...S.item, ...(showActions ? S.itemOpen : null) },
          },
            // 左侧色条：和分组同色，贴着内容高度
            h('span', {
              style: { ...S.spine, background: T.color, opacity: tone === 'off' ? 0.34 : 0.9 },
            }),
            h('div', { style: { flex: 1, minWidth: 0 } },
              // 第一行：主张 + 把握徽章。徽章靠右，扫的时候不用读
              h('div', { style: { display: 'flex', gap: 10, alignItems: 'flex-start' } },
                h('div', {
                  style: {
                    flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.62,
                    color: tone === 'off' ? C.sub : C.text,
                  },
                }, it.claim),
                h('span', {
                  style: { ...S.badge, color: T.color, background: T.bg },
                  title: '把握：出现越多、越一致，这个数越高',
                },
                  h('i', { style: { width: 5, height: 5, borderRadius: '50%', background: 'currentColor', display: 'block' } }),
                  pct)),
              // 第二行：范围压淡，不再跟主张抢层级
              it.scope
                ? h('div', { style: { marginTop: 4, fontSize: 12, lineHeight: 1.58, color: C.sub } },
                    it.scope)
                : null,
              // 操作区：只在点开时出现，平时不占版面
              showActions
                ? h('div', {
                    onClick: (e) => e.stopPropagation(),
                    style: S.ops,
                  },
                    isDeleting
                      ? [
                          h('span', { key: 'q', style: { fontSize: 12, color: C.sub, flex: 1 } }, '删掉这条？'),
                          h('button', {
                            key: 'y', type: 'button', onClick: () => submitDelete(it.id), disabled: opsBusy,
                            style: {
                              ...S.ghost, flex: 'none', padding: '3px 10px', fontSize: 12,
                              color: '#fff', background: C.err, borderColor: C.err,
                            },
                          }, '删除'),
                          h('button', {
                            key: 'n', type: 'button', onClick: () => setPendingDelete(null),
                            style: { ...S.diagBtn, marginTop: 0, flex: 'none' },
                          }, '取消'),
                        ]
                      : [
                          // 手动调把握：精确值用两位小数，和滑杆 step 对齐
                          h('span', {
                            key: 'v',
                            style: {
                              fontSize: 11, fontWeight: 600, color: T.color,
                              fontVariantNumeric: 'tabular-nums', width: 30, flex: 'none',
                            },
                          }, (draftConf?.id === it.id ? draftConf.v : ratio).toFixed(2)),
                          h('input', {
                            key: 'r', type: 'range', min: '0.05', max: '0.95', step: '0.01',
                            value: String(draftConf?.id === it.id ? draftConf.v : ratio),
                            disabled: opsBusy,
                            onChange: (e) => setDraftConf({ id: it.id, v: Number(e.target.value) }),
                            onMouseUp: (e) => submitSetConf(it.id, Number(e.target.value)),
                            onTouchEnd: (e) => submitSetConf(it.id, Number(e.target.value)),
                            style: { flex: 1, minWidth: 60, accentColor: T.color },
                          }),
                          h('button', {
                            key: 'e', type: 'button',
                            onClick: () => { setPendingDelete(null); setEditing({ id: it.id, claim: it.claim, scope: it.scope ?? '' }) },
                            style: { ...S.diagBtn, marginTop: 0, flex: 'none' },
                          }, '编辑'),
                          h('button', {
                            key: 'd', type: 'button', onClick: () => { setEditing(null); setPendingDelete(it.id) },
                            style: { ...S.diagBtn, marginTop: 0, flex: 'none' },
                          }, '删除'),
                        ])
                : null))
        }

        // 三组依次渲染，空组整块不出。
        // 收起时不跳过渲染：内容得留在 DOM 里，外层靠 0fr 把它裁掉，
        // 否则 React 一删元素，高度当场归零，过渡就没内容可过渡了。
        const GROUP_ORDER = ['sure', 'mid', 'off']
        for (const tone of GROUP_ORDER) {
          const list = groups[tone]
          if (list.length === 0) continue
          const T = TONE[tone]
          body.push(h('div', { key: 'g' + tone, style: { marginBottom: 18 } },
            // 组头：同色小竖条 + 组名 + 计数 + 延伸细线
            h('div', { style: S.groupHead },
              // 色条加高到和字号齐平，一眼能看出这组属于哪档
              h('span', {
                style: { width: 3, height: 13, borderRadius: 2, flex: 'none', background: T.color },
              }),
              h('span', { style: { ...S.groupName, color: T.color } }, T.name),
              h('span', { style: { ...S.groupCount, color: T.color, background: T.bg } }, String(list.length)),
              // 分隔线从组名延伸出去，把"这一组到哪"画清楚
              h('span', { style: { flex: 1, height: 1, background: C.border1 } })),
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
              ...list.map(renderItem))))
        }

        // 固定高度内部滚动：面板本身不动，只有清单在框里滚。
        // 高度按视口算，面板被拉高拉矮时清单跟着变，不出现两条滚动条打架。
        // 清单不再是一张独立卡片：和上面的状态卡、下面的调试区同属一个容器，
        // 靠分隔线分区。全部收起时整页只有一屏，不散成三块。
        kids.push(h('div', { key: 'list', style: {
          borderTop: `1px solid ${C.border1}`, marginTop: 12, paddingTop: 6,
          // 展开时把背后那数字挡掉，不然会从清单里透出来
          background: C.bg1, position: 'relative',
        } },
          head,
          // 展开/收起用 grid-template-rows 0fr↔1fr 过渡：不用量高度，
          // 也不需要知道内容多高，浏览器自己算。外层管裁剪和过渡，
          // 内层 minHeight:0 让它在 0fr 时能真正收到 0。
          h('div', {
            style: {
              display: 'grid',
              gridTemplateRows: listOpen ? '1fr' : '0fr',
              transition: `grid-template-rows ${LIST_ANIM_MS}ms var(--ds-ease-in-out, ease)`,
            },
          },
          h('div', {
            style: {
              minHeight: 0, overflow: 'hidden',
              // 收起时内容还在，只是被裁掉，所以滚动条要按展开态给
              ...(listOpen ? {
                overflowY: 'auto', overscrollBehavior: 'contain',
                maxHeight: 'calc(100vh - 340px)',
              } : null),
            },
          },
          h('div', {
            style: {
              // 左右负边距让滚动条贴着卡片边，不挤内容
              margin: '8px -6px 0', padding: '0 6px',
              // 展开时立刻淡入，收起时等高度缩得差不多了再淡出。
              // 两者同时做的话，文字会先淡到看不见、高度还在缩，
              // 观感就是「内容先没了、框才收」。
              opacity: listOpen ? 1 : 0,
              transition: listOpen
                ? `opacity ${LIST_ANIM_MS}ms var(--ds-ease-in-out, ease)`
                : `opacity ${Math.round(LIST_ANIM_MS * 0.6)}ms var(--ds-ease-in-out, ease) ${Math.round(LIST_ANIM_MS * 0.55)}ms`,
            },
          }, body)))))
      } else if (st !== null) {
        // 空库时也得能手动记一条，否则第一次进来只有「一键整理」一条路
        kids.push(h('div', { key: 'none', style: { ...S.card, marginTop: 12 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h('div', { style: { ...S.dim, flex: 1 } }, '还没记住任何习惯。点上面的「整理」，先从历史会话里找找。'),
            h('button', {
              type: 'button',
              onClick: () => setAddOpen((v) => !v),
              style: { ...S.diagBtn, marginTop: 0, flexShrink: 0 },
            }, addOpen ? '收起' : '＋ 记一条')),
          addOpen
            ? h('div', { style: { marginTop: 8 } },
                h('input', {
                  value: addClaim, placeholder: '主张，比如：看到报错先看日志再改',
                  onChange: (e) => setAddClaim(e.target.value),
                  onKeyDown: (e) => { if (e.key === 'Enter') submitAdd() },
                  style: S.input,
                }),
                h('input', {
                  value: addScope, placeholder: '适用范围（可留空）',
                  onChange: (e) => setAddScope(e.target.value),
                  onKeyDown: (e) => { if (e.key === 'Enter') submitAdd() },
                  style: { ...S.input, marginTop: 6 },
                }),
                h('button', {
                  type: 'button', onClick: submitAdd,
                  disabled: opsBusy || !addClaim.trim(),
                  style: {
                    ...S.primary, marginTop: 8, padding: '5px 12px', fontSize: 12,
                    opacity: opsBusy || !addClaim.trim() ? 0.5 : 1,
                  },
                }, '记下'))
            : null))
      }

      // ── 把握度变更日志：这 0.3 是谁扣的、因为什么 ──
      // ── 诊断：每一步都摆出来，卡在哪一眼能看到 ──
      // 诊断区：默认折叠，整体压灰，不跟主内容抢注意力
      const diagRows = [
        h('button', {
          key: 'd5', type: 'button',
          onClick: async () => { await refresh() },
          style: S.diagBtn,
        }, '重新读取'),
      ]
      if (steps.length === 0) diagRows.push(h('div', { key: 'd0' }, '还没有操作记录'))
      steps.forEach((line, i) => {
        diagRows.push(h('div', { key: 's' + i, style: { ...S.mono, whiteSpace: 'pre-wrap', padding: '1px 0' } }, line))
      })

      const logRows = confLog === null ? [] : confLog.map((r, i) => {
        const up = r.delta > 0
        const when = String(r.at ?? '').replace('T', ' ').slice(0, 19)
        const delta = `${up ? '+' : ''}${Number(r.delta ?? 0).toFixed(2)}`
        return h('div', {
          key: 'cl' + i,
          style: { ...S.mono, whiteSpace: 'pre-wrap', fontSize: 11, padding: '3px 0',
                   borderTop: i === 0 ? 'none' : `1px solid ${C.border1}` },
        },
          h('span', {
            style: { color: up ? C.ok : C.warn, fontWeight: 600, marginRight: 6 },
          }, delta),
          h('span', { style: { color: C.sub, marginRight: 6 } },
            `${Number(r.from ?? 0).toFixed(2)}→${Number(r.to ?? 0).toFixed(2)}`),
          h('span', { style: { color: C.sub, marginRight: 6 } }, `[${r.source}]`),
          h('span', {}, String(r.claim ?? '').slice(0, 30)),
          r.reason ? h('span', { style: { color: C.sub } }, `　${r.reason}`) : null,
          h('span', { style: { color: C.sub, display: 'block', marginTop: 1 } }, when))
      })

      // ── 调试区：变更记录 + 诊断，同一行并排，都只给排查用，样式比主内容弱一档 ──
      // 两块各自滚动：日志可能上百行，诊断里还有整份 trace，撑开会把主内容顶飞。
      const dbgBox = { flex: 1, minWidth: 0 }
      const dbgHead = {
        ...S.diagToggle, width: 'auto', flex: 1, fontSize: 12,
        color: C.sub, opacity: 1,
      }
      const dbgBody = {
        marginTop: 6, maxHeight: 160, overflowY: 'auto',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11,
      }
      const arrow = (open) => h('span', { style: { display: 'inline-block', width: 10 } }, open ? '▾' : '▸')

      kids.push(h('div', { key: 'debug', style: {
        display: 'flex', gap: 24, marginTop: 12, paddingTop: 6,
        borderTop: `1px solid ${C.border1}`,
        background: C.bg1, position: 'relative',
      } },
        // 左：把握度变更记录
        h('div', { style: dbgBox },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
            h('button', {
              type: 'button',
              onClick: () => { if (confLog === null) loadLog(); else setConfLog(null) },
              style: dbgHead,
              'aria-expanded': confLog !== null,
            }, arrow(confLog !== null), '把握度变更记录'),
            confLog !== null && confLog.length > 0
              ? h('button', { type: 'button', onClick: clearLog, style: { ...S.diagBtn, marginTop: 0, flexShrink: 0 } }, '清空')
              : null),
          confLog === null
            ? null
            : (confLog.length === 0
                ? h('div', { style: { ...S.dim, marginTop: 6 } }, '还没有变更记录。')
                : h('div', { style: dbgBody }, logRows))),
        // 右：诊断
        h('div', { style: dbgBox },
          h('button', {
            type: 'button',
            onClick: () => setDiagOpen((v) => !v),
            style: dbgHead,
            'aria-expanded': diagOpen,
          }, arrow(diagOpen), '诊断'),
          diagOpen ? h('div', { style: dbgBody }, diagRows) : null)))

      // 页面中段的展示层：大数字 + 一句助手口吻的说明。
      // 它是单独一层绝对定位，钉在外层 frame 上，不参与内容流，
      // 所以清单展不展开都不影响它的位置；展开后的卡片有不透明底盖住它。
      // 口径：在用 + 观察中。这两档的把握度都过 MIN_INJECT_CONFIDENCE(0.2)，
      // 都真的进了注入块，只有「未启用」(<0.2) 不注入。所以别只算 sure，
      // 那样会少报——用户看到的分组里观察中也是生效的。
      const activeN = toneCount.sure + toneCount.mid
      const bgLayer = activeN > 0 ? h('div', {
        key: 'bg',
        'aria-hidden': 'true',
        style: {
          position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          gap: 14,
        },
      },
      h('span', {
        style: {
          fontSize: 132, fontWeight: 700, lineHeight: 0.86,
          letterSpacing: '-.05em', color: C.text, opacity: 0.11,
          fontVariantNumeric: 'tabular-nums',
        },
      }, String(activeN)),
      h('span', {
        style: { display: 'inline-flex', alignItems: 'center', gap: 12, color: C.text, opacity: 0.3 },
      },
        h('span', { style: { fontSize: 22, lineHeight: 1.4 } }, '条习惯替你留意'),
        h(ButlerIcon, { size: 132 }))) : null

      // 分两层，各自职责单一：
      //   外层 frame —— 只负责铺满 + 定位锚点，不滚动，背景层钉在它上面；
      //   内层 scroll —— 只负责滚动，装内容。
      // 背景层如果在滚动容器内部，inset:0 会以「内容高度」为基准，
      // 内容不满一屏时背景就被挤到上面去了（这就是上一版歪在顶部的原因）。
      // 外层自身是 flex:1 + min-height:0 —— DSH 的 mainPanel 就是 display:flex，
      // 子项 flex:1 自然铺满，不依赖父级有没有 position，也不同于 height:100%
      // 那种「父级没高度就塌、有 padding 就撑开」的写法。relative 由自己提供。
      return h('div', {
        style: {
          position: 'relative', flex: 1, minHeight: 0, isolation: 'isolate',
          display: 'flex', flexDirection: 'column',
        },
      },
      bgLayer,
      h('div', {
        key: 'scroll',
        style: {
          position: 'relative', zIndex: 1, height: '100%', overflowY: 'auto',
          padding: 20, fontSize: 13, color: C.text,
          fontVariantNumeric: 'tabular-nums', letterSpacing: '-.002em',
        },
      }, kids))
    }

    // ── 左侧栏上方的全局图标 ──────────────────────────────────────
    // 侧栏只负责画按钮，点击后它自己把主列切到同 id 的页面，这里不用做事。
    function HabitPanelIcon(props) {
      const size = props?.size ?? 18
      return h('span', {
        style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: size, height: size },
      }, h(Icon, { size }))
    }

    // ── 主列大页面 ────────────────────────────────────────────────
    // 直接打宿主开的同源路由，跑的是和斜杠命令同一批 handler。
    function MainPanelPage(props) {
      return h(RecallPanel, props)
    }

    // ── 输入框左边的开关 ──────────────────────────────────────────
    function InjectSwitch(props) {
      const [on, setOn] = useState(true)
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState(null)
      const t = props.t ?? ((k, d) => d ?? k)

      // 开关是全局的，不属于任何会话。handler 返回的 text 是「当前：开启」这类中文说明。
      const ask = async (rawInput) => {
        const out = await postJson('/command', { name: 'shyj-habit-switch', rawInput: rawInput ?? '' })
        return /开启/.test(String(out.text ?? ''))
      }

      // 打开时同步一次真实状态，避免界面显示"开"而宿主其实是关的
      useEffect(() => {
        let alive = true
        ;(async () => {
          try {
            const isOn = await ask('')
            if (alive) { setOn(isOn); setErr(null) }
          } catch (e) {
            // 读不到就说出来，别让界面假装一切正常
            if (alive) setErr(String(e?.message ?? e))
          }
        })()
        return () => { alive = false }
      }, [])

      const toggle = async (e) => {
        e?.preventDefault?.(); e?.stopPropagation?.()
        if (busy) return
        setBusy(true)
        const target = !on
        try {
          setOn(await ask(target ? 'on' : 'off'))
          setErr(null)
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally { setBusy(false) }
      }

      return h('button', {
        type: 'button', onClick: toggle, role: 'switch', 'aria-checked': on,
        title: err ?? (on ? t('switch.onTitle') : t('switch.offTitle')),
        disabled: busy,
        style: { ...S.btn, opacity: busy ? 0.45 : 1, gap: 5 },
      },
        h(SwitchIcon, { on }),
        h('span', { style: { whiteSpace: 'nowrap' } }, on ? t('switch.on') : t('switch.off')),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        // 同一个 id 在同一个槽位里只登记一次：插件被重复 apply（热重载、重进页面）时
        // 再注册一次会多出一个图标/页面。entries 是内部方法，拿不到就当作没登记过。
        const alreadyRegistered = (slot, id) => {
          try {
            const list = ctx.slots.entries?.(slot)
            if (!Array.isArray(list)) return false
            return list.some((e) => {
              const o = e?.options ?? e
              return o?.id === id || o?.key === id
            })
          } catch { return false }
        }

        // 有 locale 服务时走它，没有时退回本地中文，绝不把 key 名显示到界面上
        let t = (key) => LOCALE_ZH[key] ?? key
        try {
          ctx.effect(() => ctx.locale.register(NS, { zh: LOCALE_ZH, en: LOCALE_EN }), 'shyj-habit: locale')
          const bound = ctx.locale.bind(NS)
          // bind 之后仍然可能查不到（比如字典还没发布完），所以再兜一层
          t = (key, params) => {
            const v = bound(key, params)
            return v === key ? (LOCALE_ZH[key] ?? key) : v
          }
        } catch { /* 没有 locale 服务就全用本地中文 */ }

        // ── 左侧栏上方：全局图标 ──────────────────────────────────
        // 习惯库是全局的，不属于任何会话，所以入口放在左侧上方的全局图标排里，
        // 和「插件」「定时任务」并排。点击把主列整个切到习惯页面。
        if (!alreadyRegistered('sidebar.panellist', MAIN_PANEL_ID)) {
          ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
            name: 'sidebar.panellist',
            id: MAIN_PANEL_ID,
            order: 20,
            label: () => t('organize.button'),
          }, HabitPanelIcon)), 'shyj-habit: sidebar icon')
        }

        // ── 主列大页面 ────────────────────────────────────────────
        // key 必须和上面图标注册的 id 一致，侧栏就是靠这个对上的。
        if (!alreadyRegistered('main', MAIN_PANEL_ID)) {
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main',
            key: MAIN_PANEL_ID,
            inject: () => ({ t }),
          }, MainPanelPage)), 'shyj-habit: main page')
        }

        // 输入框左边，每轮可控
        if (!alreadyRegistered('conversation.input.left', 'shyj-habit-inject-switch')) {
          ctx.effect(() => ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
            name: 'conversation.input.left',
            id: 'shyj-habit-inject-switch',
            order: 5,
            inject: () => ({ t }),
          }, InjectSwitch)), 'shyj-habit: input switch')
        }
      },
    }
  },
})
