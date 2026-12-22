window.__ModuleLoader__.load({
  id: '@shyj/xbox-sandbox',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React

    const LOCALE_ZH = {
      title: 'Xbox 沙箱',
      'config.title': '模板（新建沙箱时复制）',
      'config.token': 'Token',
      'config.id': 'ID',
      'config.pin': 'PIN',
      'config.env': '环境',
      'config.save': '保存',
      'config.cancel': '取消',
      'config.cancelEdit': '取消编辑',
      'config.edit': '编辑',
      'config.masked': '已配置（token 掩码）',
      'config.empty': '未配置',
      'sandbox.create': '新建沙箱',
      'sandbox.creating': '创建中…',
      'sandbox.refresh': '刷新',
      'sandbox.destroy': '销毁',
      'sandbox.archive': '归档',
      'sandbox.restore': '恢复',
      'sandbox.clear': '清除本地记录',
      'sandbox.clearHint': '清除本地记录（不会销毁远端沙箱）',
      'sandbox.empty': '还没有沙箱，点「新建」创建一个',
      'sandbox.id': '沙箱 ID',
      'sandbox.list': '沙箱列表',
      'sandbox.status': '状态',
      'sandbox.createdAt': '创建于',
      'status.PENDING': '等待中',
      'status.RUNNING': '运行中',
      'sandbox.uptime': '已运行 {0}',
      'sandbox.endedAgo': '{0} 前结束',
      'status.PAUSED': '已暂停',
      'status.COMPLETED': '已释放',
      'status.FAILED': '已失败',
      'status.UNKNOWN': '未知',
      'error.config': '请先新建可用模板，再新建沙箱',
      'error.request': '请求失败',
      'env.test': '测试',
      'env.preview': '预发',
      'env.production': '生产',
      'vnc.desktop': '远程桌面',
      'vnc.connect': '连接',
      'vnc.connecting': '连接中…',
      'vnc.disconnect': '断开',
      'vnc.fullscreen': '全屏',
      'vnc.exitFullscreen': '退出全屏',
      'vnc.connStatus.idle': '',
      'vnc.connStatus.connecting': '连接中…',
      'vnc.connStatus.connected': '已连接',
      'vnc.connStatus.disconnected': '已断开',
      'vnc.connStatus.error': '连接失败',
      'vnc.error.password': '获取 VNC 密码失败',
      'vnc.error.proxy': 'VNC 代理未启动',
      'vnc.error.rfb': 'noVNC 加载失败',
      'files.title': '文件管理',
      'files.path': '路径',
      'files.name': '名称',
      'files.size': '大小',
      'files.kind': '类型',
      'files.mtime': '修改时间',
      'files.kind.file': '文件',
      'files.kind.directory': '目录',
      'files.kind.symlink': '链接',
      'files.kind.other': '其他',
      'files.empty': '目录为空',
      'files.loading': '加载中…',
      'files.parent': '上级目录',
      'files.refresh': '刷新',
      'files.mkdir': '新建目录',
      'files.upload': '上传',
      'files.download': '下载',
      'files.delete': '删除',
      'files.read': '查看',
      'files.edit': '编辑',
      'files.save': '保存',
      'files.cancel': '取消',
      'files.mkdirPrompt': '新目录名（相对路径）',
      'files.deleteConfirm': '确认删除？',
      'files.deleteRecursiveHint': '删除目录需勾选递归',
      'files.recursive': '递归',
      'files.saved': '已保存',
      'files.readError': '读取失败',
      'files.writeError': '保存失败',
      'cmd.title': 'Shell 命令',
      'cmd.placeholder': '输入命令，回车执行',
      'cmd.run': '执行',
      'cmd.running': '执行中…',
      'cmd.cwd': '工作目录',
      'cmd.exitCode': '退出码',
      'cmd.duration': '耗时',
      'cmd.stdout': '标准输出',
      'cmd.stderr': '错误输出',
      'cmd.empty': '还没有执行过命令',
      'code.title': '代码执行',
      'code.runtime': '运行时',
      'code.entry': '入口文件',
      'code.run': '运行',
      'code.running': '运行中…',
      'code.args': '参数',
      'code.empty': '还没有运行过代码',
      'config.name': '名称',
      'config.namePlaceholder': '给模板起个名，比如「测试·我的 pin」',
      'config.add': '新增',
      'config.isDefault': '默认',
      'config.setDefault': '设为默认',
      'config.remove': '删除模板',
      'sandbox.profile': '配置',
      'sandbox.profileUnknown': '配置已删除',
      'sandbox.destroying': '销毁中…',
      'sandbox.refreshing': '刷新中…',
      'config.listHint': '模板只是新建时的复制来源；已有沙箱使用各自的独立快照，修改或删除模板不会改变它们。',
      'config.tokenHint': 'Token 为可编辑、可选择、可复制的明文；留空或提交掩码会保留原 Token。',
      'config.reload': '重新读取（放弃当前输入）',
      'template.addTitle': '新建模板',
      'template.editTitle': '编辑模板',
      'sandbox.config': '配置',
      'sandbox.configEdit': '编辑该沙箱独立配置',
      'sandbox.configStateLabel': '配置状态',
      'sandbox.configState.ready': '正常',
      'sandbox.configState.token-missing': '缺 Token',
      'sandbox.configState.missing': '缺少配置',
      'sandbox.configState.deleted': '原归属已删除',
      'sandbox.configState.ambiguous': '原归属有歧义',
      'sandbox.configState.unbound': '未绑定',
      'sandbox.configState.invalid': '原归属失效',
      'sandbox.initialTemplate': '初始模板副本',
      'sandbox.defaultTemplate': '默认模板',
      'sandbox.noDefaultTemplate': '请选择一个模板',
      'sandbox.initialTemplateHint': '新建时复制所选模板；之后此沙箱的配置独立变化。',
      'sandbox.noTemplates': '还没有可用模板。请先在上方新增模板并填写 Token，才能新建沙箱。',
      'sandbox.chooseTemplate': '选择模板',
      'sandboxConfig.title': '沙箱独立配置',
      'sandboxConfig.hint': '只影响此沙箱的快照；保存不会修改任何模板或其他沙箱。Token 输入框显示可复制明文。',
      'sandboxConfig.close': '关闭配置编辑器',
      'sandboxConfig.loading': '正在读取该沙箱配置…',
      'sandboxConfig.reload': '重新读取最新配置（放弃当前输入）',
      'sandboxConfig.adoptTitle': '该沙箱没有独立配置',
      'sandboxConfig.adoptHint': '显式选择一个模板，将当前字段和 Token 复制为该沙箱的独立快照。之后模板再变也不影响它。',
      'sandboxConfig.adopt': '采用模板副本',
      'sandboxConfig.adopted': '已采用',
      'sandboxConfig.unavailableTemplate': '不可用（缺少 Token）',
    }
    const LOCALE_EN = {
      title: 'Xbox sandbox',
      'config.title': 'Templates (copied for new sandboxes)',
      'config.token': 'Token',
      'config.id': 'ID',
      'config.pin': 'PIN',
      'config.env': 'Environment',
      'config.save': 'Save',
      'config.cancel': 'Cancel',
      'config.cancelEdit': 'Cancel editing',
      'config.edit': 'Edit',
      'config.masked': 'Configured (token masked)',
      'config.empty': 'Not configured',
      'sandbox.create': 'New sandbox',
      'sandbox.creating': 'Creating…',
      'sandbox.refresh': 'Refresh',
      'sandbox.destroy': 'Destroy',
      'sandbox.archive': 'Archive',
      'sandbox.restore': 'Restore',
      'sandbox.clear': 'Clear local record',
      'sandbox.clearHint': 'Clear local record (does not destroy the remote sandbox)',
      'sandbox.empty': 'No sandboxes yet. Click "New" to create one.',
      'sandbox.id': 'Sandbox ID',
      'sandbox.list': 'Sandboxes',
      'sandbox.status': 'Status',
      'sandbox.createdAt': 'Created at',
      'status.PENDING': 'Pending',
      'status.RUNNING': 'Running',
      'sandbox.uptime': 'up {0}',
      'sandbox.endedAgo': 'ended {0} ago',
      'status.PAUSED': 'Paused',
      'status.COMPLETED': 'Released',
      'status.FAILED': 'Failed',
      'status.UNKNOWN': 'Unknown',
      'error.config': 'Add a usable template first, then create a sandbox',
      'error.request': 'Request failed',
      'env.test': 'Test',
      'env.preview': 'Preview',
      'env.production': 'Production',
      'vnc.desktop': 'Remote desktop',
      'vnc.connect': 'Connect',
      'vnc.connecting': 'Connecting…',
      'vnc.disconnect': 'Disconnect',
      'vnc.fullscreen': 'Fullscreen',
      'vnc.exitFullscreen': 'Exit fullscreen',
      'vnc.connStatus.idle': '',
      'vnc.connStatus.connecting': 'Connecting…',
      'vnc.connStatus.connected': 'Connected',
      'vnc.connStatus.disconnected': 'Disconnected',
      'vnc.connStatus.error': 'Connection failed',
      'vnc.error.password': 'Failed to get VNC password',
      'vnc.error.proxy': 'VNC proxy not started',
      'vnc.error.rfb': 'noVNC load failed',
      'files.title': 'Files',
      'files.path': 'Path',
      'files.name': 'Name',
      'files.size': 'Size',
      'files.kind': 'Kind',
      'files.mtime': 'Modified',
      'files.kind.file': 'File',
      'files.kind.directory': 'Dir',
      'files.kind.symlink': 'Symlink',
      'files.kind.other': 'Other',
      'files.empty': 'Empty directory',
      'files.loading': 'Loading…',
      'files.parent': 'Parent',
      'files.refresh': 'Refresh',
      'files.mkdir': 'New folder',
      'files.upload': 'Upload',
      'files.download': 'Download',
      'files.delete': 'Delete',
      'files.read': 'View',
      'files.edit': 'Edit',
      'files.save': 'Save',
      'files.cancel': 'Cancel',
      'files.mkdirPrompt': 'New dir name (relative path)',
      'files.deleteConfirm': 'Confirm delete?',
      'files.deleteRecursiveHint': 'Recursive required for directory',
      'files.recursive': 'Recursive',
      'files.saved': 'Saved',
      'files.readError': 'Read failed',
      'files.writeError': 'Save failed',
      'cmd.title': 'Shell',
      'cmd.placeholder': 'Type a command, press Enter',
      'cmd.run': 'Run',
      'cmd.running': 'Running…',
      'cmd.cwd': 'Workdir',
      'cmd.exitCode': 'Exit code',
      'cmd.duration': 'Duration',
      'cmd.stdout': 'stdout',
      'cmd.stderr': 'stderr',
      'cmd.empty': 'No commands yet',
      'code.title': 'Code',
      'code.runtime': 'Runtime',
      'code.entry': 'Entry',
      'code.run': 'Run',
      'code.running': 'Running…',
      'code.args': 'Args',
      'code.empty': 'No code run yet',
      'config.name': 'Name',
      'config.namePlaceholder': 'e.g. "test · my pin"',
      'config.add': 'Add',
      'config.isDefault': 'Default',
      'config.setDefault': 'Set as default',
      'config.remove': 'Delete this template',
      'sandbox.profile': 'Profile',
      'sandbox.profileUnknown': 'Profile deleted',
      'sandbox.destroying': 'Destroying…',
      'sandbox.refreshing': 'Refreshing…',
      'config.listHint': 'Templates are only copy sources for new sandboxes. Existing sandboxes keep their own snapshots; editing or deleting a template never changes them.',
      'config.tokenHint': 'The token is an editable, selectable plain-text field. Leaving it blank or submitting the mask keeps the stored token.',
      'config.reload': 'Reload (discard current input)',
      'template.addTitle': 'New template',
      'template.editTitle': 'Edit template',
      'sandbox.config': 'Config',
      'sandbox.configEdit': 'Edit this sandbox’s own config',
      'sandbox.configStateLabel': 'Config state',
      'sandbox.configState.ready': 'Ready',
      'sandbox.configState.token-missing': 'Token missing',
      'sandbox.configState.missing': 'Config missing',
      'sandbox.configState.deleted': 'Source deleted',
      'sandbox.configState.ambiguous': 'Ambiguous source',
      'sandbox.configState.unbound': 'Unbound',
      'sandbox.configState.invalid': 'Invalid source',
      'sandbox.initialTemplate': 'Initial template copy',
      'sandbox.defaultTemplate': 'Default template',
      'sandbox.noDefaultTemplate': 'Choose a template',
      'sandbox.initialTemplateHint': 'Copied at creation. The sandbox config then changes independently.',
      'sandbox.noTemplates': 'No usable template yet. Add a template with a token above before creating a sandbox.',
      'sandbox.chooseTemplate': 'Choose template',
      'sandboxConfig.title': 'Sandbox-owned config',
      'sandboxConfig.hint': 'Only this sandbox snapshot changes. Saving never edits a template or another sandbox. The token field is selectable plain text.',
      'sandboxConfig.close': 'Close config editor',
      'sandboxConfig.loading': 'Reading this sandbox’s config…',
      'sandboxConfig.reload': 'Reload latest config (discard current input)',
      'sandboxConfig.adoptTitle': 'This sandbox has no owned config',
      'sandboxConfig.adoptHint': 'Explicitly choose a template to copy its current fields and token into an independent sandbox snapshot. Later template changes do not affect it.',
      'sandboxConfig.adopt': 'Adopt template copy',
      'sandboxConfig.adopted': 'Adopted',
      'sandboxConfig.unavailableTemplate': 'Unavailable (missing token)',
    }

    const TAB_KIND = 'xbox-sandbox'
    const TAB_TYPE_ID = '@shyj/xbox-sandbox'
    const MAIN_PANEL_ID = 'xbox-sandbox'
    const NS = 'xbox-sandbox'

    // 宿主主题变量，深浅色自动跟随
    const C = {
      bg0: 'var(--dsw-alias-bg-overlay)',
      bg1: 'var(--dsw-alias-bg-layer-1)',
      bg2: 'var(--dsw-alias-bg-layer-2)',
      bg3: 'var(--dsw-alias-bg-layer-3)',
      border1: 'var(--dsw-alias-border-l1)',
      border2: 'var(--dsw-alias-border-l2)',
      text: 'var(--dsw-alias-label-primary)',
      sub: 'var(--dsw-alias-label-secondary)',
      brand: 'var(--dsw-alias-brand-primary)',
      ok: 'var(--dsw-alias-state-success-primary)',
      idle: 'var(--dsw-alias-state-idle-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      err: 'var(--dsw-alias-state-error-primary)',
    }

    // 状态 → 徽标颜色
    const statusColor = (s) => ({
      RUNNING: C.ok,
      PENDING: C.idle,
      PAUSED: C.warn,
      COMPLETED: C.sub,
      FAILED: C.err,
    }[s] || C.sub)

    const S = {
      btn: {
        display: 'flex', alignItems: 'center', gap: 6, border: 'none',
        background: 'transparent', color: 'inherit', cursor: 'pointer',
        padding: '4px 8px', borderRadius: 6, fontSize: 13,
      },
      btnPrimary: {
        display: 'inline-flex', alignItems: 'center', gap: 6,
        border: 'none', borderRadius: 6, padding: '6px 14px', fontSize: 13,
        cursor: 'pointer', color: '#fff', background: C.brand,
      },
      btnGhost: {
        display: 'inline-flex', alignItems: 'center', gap: 6,
        border: `1px solid ${C.border2}`, borderRadius: 6, padding: '4px 10px', fontSize: 12,
        cursor: 'pointer', color: C.text, background: 'transparent',
      },
      iconBtn: (danger) => ({
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 26, height: 26, border: 'none', borderRadius: 'var(--dsw-radius-sm, 6px)',
        background: 'transparent', cursor: 'pointer', flexShrink: 0,
        color: danger ? C.err : C.sub,
      }),
      input: {
        width: '100%', boxSizing: 'border-box', padding: '6px 10px',
        borderRadius: 6, border: `1px solid ${C.border2}`, background: C.bg1,
        color: C.text, fontSize: 13, outline: 'none',
      },
      label: { fontSize: 12, color: C.sub, marginBottom: 4, display: 'block' },
      // badge 支持自定义 bg/color/border
      badge: (o) => ({
        display: 'inline-flex', alignItems: 'center', gap: 4,
        padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600,
        color: o.color || '#fff', background: o.bg || C.brand,
        border: o.border ? `1px solid ${o.border}` : 'none',
        whiteSpace: 'nowrap',
      }),
      // 环境配色：测试淡绿、预发淡黄、生产红
      envBadge: (env) => {
        const map = {
          test: { bg: 'var(--dsw-alias-state-success-tertiary)', color: 'var(--dsw-alias-state-success-primary)', border: 'var(--dsw-alias-state-success-secondary)' },
          preview: { bg: 'var(--dsw-alias-state-warn-tertiary)', color: 'var(--dsw-alias-state-warn-primary)', border: 'var(--dsw-alias-state-warn-secondary)' },
          production: { bg: 'var(--dsw-alias-state-error-primary)', color: '#fff', border: 'var(--dsw-alias-state-error-primary)' },
        }
        return map[env] || map.test
      },
      card: {
        background: 'var(--dsw-alias-bg-layer-1)',
        border: `1px solid var(--dsw-alias-border-l2)`,
        borderRadius: 10, padding: '12px 14px',
      },
      stat: {
        background: 'var(--dsw-alias-bg-layer-2)',
        border: `1px solid var(--dsw-alias-border-l2)`,
        borderRadius: 8, padding: '6px 8px',
        display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0,
      },
      statLabel: {
        color: 'var(--dsw-alias-label-primary)', fontSize: 13, fontWeight: 600,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      },
      statValue: (mono) => ({
        color: 'var(--dsw-alias-label-secondary)', fontSize: 11, fontWeight: 400,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        fontFamily: mono ? 'monospace' : 'inherit',
      }),
    }

    const API_BASE = '/api/xbox-sandbox'
    const postJson = async (path, body, signal) => {
      const res = await fetch(API_BASE + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
        signal,
      })
      const data = await res.json().catch(() => null)
      if (!data?.ok) {
        const error = new Error(data?.message || `HTTP ${res.status}`)
        error.code = data?.code || ''
        error.status = res.status
        // Conflicts carry only version metadata, never credentials. Copying it
        // lets the editor offer an explicit reload instead of merging silently.
        if (data && typeof data === 'object') {
          for (const key of ['currentRevision', 'currentConfigId', 'currentConfigRevision', 'configId', 'configRevision']) {
            if (data[key] !== undefined) error[key] = data[key]
          }
        }
        throw error
      }
      return data
    }

    // ── 侧栏图标（SVG，简单方块代表沙箱） ──────────────────
    function PanelIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true },
        h('rect', { x: 2, y: 2, width: 12, height: 12, rx: 2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }),
        h('rect', { x: 5, y: 5, width: 6, height: 6, rx: 1, fill: 'currentColor', opacity: 0.5 }),
      )
    }

    // ── 初始模板区（只用于新建复制；不是现有沙箱的认证来源） ──────────────
    function TemplateSection({ t, onSaved }) {
      const [store, setStore] = useState(null) // { templates, defaultTemplateId, revision }
      const [editing, setEditingState] = useState(null) // 只保存当前正在编辑的这一项的原始 token
      const [saving, setSaving] = useState(false)
      const [opening, setOpening] = useState('')
      const [err, setErr] = useState('')
      const [errCode, setErrCode] = useState('')
      const epochRef = useRef(0)
      const busyRef = useRef(null)
      const storeRef = useRef(null)
      const editingRef = useRef(null)

      const updateEditing = (next) => {
        editingRef.current = next
        setEditingState(next)
      }
      const normalize = (d) => ({
        templates: d.templates ?? [],
        defaultTemplateId: d.defaultTemplateId ?? '',
        revision: d.revision ?? 0,
      })
      const accept = (d, attempt) => {
        if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return false
        const next = normalize(d)
        storeRef.current = next
        setStore(next)
        return true
      }

      const load = async () => {
        try {
          const d = await postJson('/templates', {})
          const next = normalize(d)
          storeRef.current = next
          setStore(next)
        } catch (e) { setErr(e.message); setErrCode(e.code || '') }
      }
      useEffect(() => { load() }, [])

      const act = async (payload, form) => {
        if (busyRef.current) return false
        if (payload?.op === 'save') {
          // 取消后保存闭包里的旧表单已不属于 editingRef，必须彻底失效。
          if (!editingRef.current || form !== editingRef.current) return false
        } else if (editingRef.current) return false
        const attempt = ++epochRef.current
        busyRef.current = { kind: 'write', epoch: attempt }
        setSaving(true); setErr(''); setErrCode('')
        try {
          const d = await postJson('/templates', payload)
          if (!accept(d, attempt)) return false
          onSaved && onSaved(d)
          return true
        } catch (e) {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            setErr(e.message); setErrCode(e.code || '')
          }
          return false
        } finally {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            busyRef.current = null
            setSaving(false)
          }
        }
      }

      // 只有点「编辑」时才读取被选中的单个模板的完整原始值；列表永远只拿掩码。
      const openEdit = async (p) => {
        if (opening || saving || editingRef.current || busyRef.current) return
        const listTarget = storeRef.current?.templates?.find((x) => x.templateId === p.templateId)
        if (!listTarget) { setErr('模板已不存在，请刷新'); return }
        const attempt = ++epochRef.current
        busyRef.current = { kind: 'read', epoch: attempt, templateId: p.templateId }
        setOpening(p.templateId); setErr(''); setErrCode('')
        try {
          const d = await postJson('/templates', { op: 'read', templateId: p.templateId })
          if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return
          const raw = d?.template
          if (!raw || raw.templateId !== p.templateId || typeof raw.token !== 'string') throw new Error('读取模板失败')
          if (/^(?:\*\*\*\*|••••)/.test(raw.token)) throw new Error('读取模板失败：服务端返回了掩码')
          updateEditing({
            templateId: raw.templateId, revision: raw.revision,
            name: String(raw.name ?? ''), env: raw.env, token: raw.token, id: String(raw.id ?? ''), pin: String(raw.pin ?? ''),
          })
        } catch (e) {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            setErr(e.message); setErrCode(e.code || '')
          }
        } finally {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            busyRef.current = null
            setOpening('')
          }
        }
      }

      const startNew = () => {
        if (busyRef.current || editingRef.current) return
        setErr(''); setErrCode('')
        updateEditing({ name: '', env: 'test', token: '', id: '', pin: '' })
      }

      const reloadEditing = async () => {
        const current = editingRef.current
        if (!current?.templateId || busyRef.current) return
        const attempt = ++epochRef.current
        busyRef.current = { kind: 'read', epoch: attempt, templateId: current.templateId }
        setOpening(current.templateId); setErr(''); setErrCode('')
        try {
          const d = await postJson('/templates', { op: 'read', templateId: current.templateId })
          if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return
          const raw = d?.template
          if (!raw || raw.templateId !== current.templateId || typeof raw.token !== 'string') throw new Error('读取模板失败')
          // 这是用户明确点击“放弃当前输入”后的覆盖；冲突本身不会自动走到这里。
          updateEditing({
            templateId: raw.templateId, revision: raw.revision,
            name: String(raw.name ?? ''), env: raw.env, token: raw.token, id: String(raw.id ?? ''), pin: String(raw.pin ?? ''),
          })
        } catch (e) {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            setErr(e.message); setErrCode(e.code || '')
          }
        } finally {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            busyRef.current = null
            setOpening('')
          }
        }
      }

      // 取消/关闭可打断异步读取，也立即丢弃表单里的明文；迟到响应因 epoch 不再生效。
      const cancelEdit = () => {
        if (!editingRef.current && !busyRef.current) return
        epochRef.current += 1
        busyRef.current = null
        setSaving(false); setOpening('')
        updateEditing(null)
        setErr(''); setErrCode('')
      }

      const editField = (key, value) => {
        if (!editingRef.current || busyRef.current?.kind === 'write') return
        updateEditing({ ...editingRef.current, [key]: value })
      }

      const saveEditing = async () => {
        const current = editingRef.current
        if (!current || busyRef.current) return
        const template = { name: current.name, env: current.env, token: current.token, id: current.id, pin: current.pin }
        const payload = { op: 'save', template }
        if (current.templateId) {
          payload.templateId = current.templateId
          payload.expectedTemplateRevision = current.revision
        }
        const ok = await act(payload, current)
        if (ok && editingRef.current === current) {
          epochRef.current += 1
          updateEditing(null)
        }
      }

      if (!store) {
        return h('section', { style: { padding: '14px 20px', borderBottom: `1px solid ${C.border1}` } },
          h('div', { style: { fontSize: 12, color: C.sub } }, t('config.title')),
          err && h('div', { role: 'alert', style: { fontSize: 12, color: C.err, marginTop: 6 } }, err),
        )
      }

      const locked = !!opening || saving || !!busyRef.current
      const row = { display: 'flex', flexDirection: 'column', gap: 8 }
      return h('section', { style: { padding: '14px 20px', borderBottom: `1px solid ${C.border1}` } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          h('div', { style: { fontSize: 12, fontWeight: 600, color: C.text } }, t('config.title')),
          !editing && h('button', {
            type: 'button', style: { ...S.btnGhost, padding: '3px 9px', fontSize: 11 },
            disabled: locked, onClick: startNew, 'aria-label': t('template.addTitle'),
          }, t('config.add')),
        ),
        h('div', { style: { fontSize: 11, color: C.sub, marginTop: 5, lineHeight: 1.5 } }, t('config.listHint')),
        err && h('div', { role: 'alert', style: { fontSize: 12, color: C.err, marginTop: 6 } }, err),

        editing
          ? h('div', { style: { ...row, marginTop: 10 } },
            h('div', { style: { fontSize: 12, color: C.text, fontWeight: 600 } },
              editing.templateId ? t('template.editTitle') : t('template.addTitle')),
            h('label', { style: { fontSize: 11, color: C.sub } }, t('config.name'),
              h('input', {
                style: { ...S.input, marginTop: 3 }, value: editing.name, 'aria-label': 'config.name',
                placeholder: t('config.namePlaceholder'), autoComplete: 'off',
                disabled: saving, onChange: (e) => editField('name', e.target.value),
              }),
            ),
            h('label', { style: { fontSize: 11, color: C.sub } }, t('config.env'),
              h('select', {
                style: { ...S.input, marginTop: 3 }, value: editing.env, 'aria-label': 'config.env', disabled: saving,
                onChange: (e) => editField('env', e.target.value),
              }, ['test', 'preview', 'production'].map((v) => h('option', { key: v, value: v }, t('env.' + v)))),
            ),
            h('label', { style: { fontSize: 11, color: C.sub } }, t('config.token'),
              h('input', {
                type: 'text', style: { ...S.input, marginTop: 3, fontFamily: 'monospace' }, value: editing.token,
                'aria-label': 'config.token', autoComplete: 'off', spellCheck: false, disabled: saving,
                onChange: (e) => editField('token', e.target.value),
              }),
            ),
            h('div', { style: { fontSize: 10, color: C.sub, lineHeight: 1.5 } }, t('config.tokenHint')),
            h('label', { style: { fontSize: 11, color: C.sub } }, t('config.id'),
              h('input', {
                style: { ...S.input, marginTop: 3 }, value: editing.id, 'aria-label': 'config.id',
                autoComplete: 'off', disabled: saving, onChange: (e) => editField('id', e.target.value),
              }),
            ),
            h('label', { style: { fontSize: 11, color: C.sub } }, t('config.pin'),
              h('input', {
                style: { ...S.input, marginTop: 3 }, value: editing.pin, 'aria-label': 'config.pin',
                autoComplete: 'off', disabled: saving, onChange: (e) => editField('pin', e.target.value),
              }),
            ),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
              h('button', {
                type: 'button', style: { ...S.btnPrimary, padding: '5px 12px', fontSize: 12 },
                disabled: saving, onClick: saveEditing, 'aria-label': t('config.save'),
              }, saving ? t('config.save') + '…' : t('config.save')),
              // 取消始终可用：即使旧保存闭包仍在等响应，也会被代次检查丢弃并清掉明文。
              h('button', {
                type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 },
                onClick: cancelEdit, 'aria-label': t('config.cancel'),
              }, t('config.cancel')),
              !!editing.templateId && !!errCode && !saving && h('button', {
                type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 },
                onClick: reloadEditing, disabled: saving,
              }, t('config.reload')),
              !!editing.templateId && h('button', {
                type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 },
                onClick: cancelEdit, disabled: saving,
                'aria-label': t('config.cancelEdit'),
              }, t('config.cancelEdit')),
            ),
          )
          : h('div', { style: { marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 } },
            store.templates.length === 0
              ? h('div', { style: { fontSize: 12, color: C.sub } }, t('config.empty'))
              : store.templates.map((p) => {
                const isDefault = p.templateId === store.defaultTemplateId
                const masked = p.token || t('config.empty')
                return h('div', {
                  key: p.templateId,
                  style: {
                    border: `1px solid ${C.border1}`, borderRadius: 5, padding: '7px 9px',
                    display: 'flex', alignItems: 'center', gap: 7, background: C.bg1,
                  },
                },
                  h('div', { style: { flex: 1, minWidth: 0 } },
                    h('div', { style: { fontSize: 12, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                      p.name || '—', isDefault && h('span', { style: { fontSize: 10, color: '#1d4ed8', marginLeft: 6 } }, t('config.isDefault')),
                    ),
                    h('div', { style: { fontSize: 10, color: C.sub, marginTop: 2 } },
                      `${t('config.env')}: ${t('env.' + p.env)} · ${t('config.token')}: ${masked} · ${t('config.id')}: ${p.id || '—'} · ${t('config.pin')}: ${p.pin || '—'}`),
                  ),
                  !isDefault && h('button', {
                    type: 'button', style: { ...S.btnGhost, padding: '2px 7px', fontSize: 10 }, disabled: locked,
                    onClick: () => act({ op: 'default', templateId: p.templateId }), 'aria-label': t('config.setDefault') + ' ' + p.name,
                  }, t('config.setDefault')),
                  h(TipBtn, {
                    tip: t('config.edit'), disabled: locked, busy: opening === p.templateId || saving, onClick: () => openEdit(p),
                  }, '✎'),
                  h(TipBtn, {
                    tip: t('config.remove'), danger: true, disabled: locked, busy: saving, onClick: () => act({ op: 'delete', templateId: p.templateId, expectedTemplateRevision: p.revision }),
                  }, '×'),
                )
              }),
          ),
      )
    }

    // ── 单个沙箱的独立配置编辑器 ─────────────────────────────────────────
    // 只读取这一个沙箱的原始快照。输入在取消时立即丢弃；冲突 409 不会覆盖输入，
    // 只有用户明确点击“重新读取”才更新到服务端最新版本。
    function SandboxConfigEditor({ t, target, onClose, onSaved, onGone }) {
      const [snapshot, setSnapshot] = useState(null)
      const [config, setConfig] = useState(null)
      const [loading, setLoading] = useState(true)
      const [saving, setSaving] = useState(false)
      const [err, setErr] = useState('')
      const [errCode, setErrCode] = useState('')
      const [missing, setMissing] = useState(null)
      const [templateChoices, setTemplateChoices] = useState(null)
      const [chosenTemplate, setChosenTemplate] = useState('')
      const [templateErr, setTemplateErr] = useState('')
      const epochRef = useRef(0)
      const busyRef = useRef(null)
      const snapshotRef = useRef(null)
      const configRef = useRef(null)

      const acceptRead = (d, attempt) => {
        if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return false
        if (!d || typeof d.config !== 'object' || d.config === null) throw new Error('读取配置失败')
        const c = d.config
        for (const key of ['name', 'env', 'token', 'id', 'pin']) {
          if (typeof c[key] !== 'string') throw new Error('读取配置失败')
        }
        const snap = {
          sandboxId: d.sandboxId || target.sandboxId, configId: d.configId, configRevision: d.configRevision,
          config: { name: c.name, env: c.env, token: c.token, id: c.id, pin: c.pin },
        }
        if (!snap.configId || !Number.isSafeInteger(snap.configRevision)) throw new Error('读取配置失败')
        snapshotRef.current = snap
        configRef.current = snap.config
        setSnapshot(snap); setConfig(snap.config); setMissing(null)
        return true
      }

      const readLatest = async (mode) => {
        if (busyRef.current) return
        const attempt = ++epochRef.current
        busyRef.current = { kind: 'read', epoch: attempt }
        setLoading(true); setErr(''); setErrCode(''); setTemplateErr('')
        try {
          const d = await postJson('/sandbox-config', { op: 'edit', sandboxId: target.sandboxId })
          acceptRead(d, attempt)
        } catch (e) {
          if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return
          if (e?.status === 410 || e?.code === 'SANDBOX_GONE') {
            setErr(e.message); onGone && onGone(e.message); return
          }
          if (e?.code === 'CONFIG_MISSING') {
            setMissing({ configId: e.configId || e.currentConfigId, configRevision: e.configRevision ?? e.currentConfigRevision })
            snapshotRef.current = null; configRef.current = null; setSnapshot(null); setConfig(null)
          }
          setErr(e.message); setErrCode(e.code || '')
        } finally {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            busyRef.current = null; setLoading(false); setSaving(false)
          }
        }
      }

      useEffect(() => {
        readLatest('mount')
        return () => {
          const mine = busyRef.current?.epoch
          if (mine !== undefined) busyRef.current = null
          epochRef.current += 1
          snapshotRef.current = null; configRef.current = null
          void mine
        }
      }, [target.sandboxId])

      useEffect(() => {
        if (!missing) return undefined
        let alive = true
        setTemplateChoices(null); setTemplateErr('')
        postJson('/templates', {}).then((d) => {
          if (!alive) return
          const usable = (d.templates || []).filter((x) => typeof x.token === 'string' && x.token.length > 0)
          setTemplateChoices(usable)
          const preferred = usable.find((x) => x.templateId === d.defaultTemplateId) || usable[0]
          setChosenTemplate(preferred?.templateId || '')
        }).catch((e) => { if (alive) { setTemplateChoices([]); setTemplateErr(e.message) } })
        return () => { alive = false }
      }, [missing && missing.configId, missing && missing.configRevision])

      const editField = (key, value) => {
        if (busyRef.current?.kind === 'write' || !configRef.current) return
        const next = { ...configRef.current, [key]: value }
        configRef.current = next
        setConfig(next)
      }

      const dropRaw = () => {
        epochRef.current += 1
        busyRef.current = null
        snapshotRef.current = null; configRef.current = null
        setSnapshot(null); setConfig(null); setSaving(false); setLoading(false)
      }
      const cancel = () => { dropRaw(); onClose && onClose() }

      const save = async () => {
        const snap = snapshotRef.current
        const cfg = configRef.current
        if (!snap || !cfg || busyRef.current) return
        const attempt = ++epochRef.current
        busyRef.current = { kind: 'write', epoch: attempt }
        setSaving(true); setErr(''); setErrCode('')
        try {
          const d = await postJson('/sandbox-config', {
            op: 'save', sandboxId: snap.sandboxId, configId: snap.configId,
            expectedConfigRevision: snap.configRevision,
            config: { name: cfg.name, env: cfg.env, token: cfg.token, id: cfg.id, pin: cfg.pin },
          })
          if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return
          // 只有本次保存仍为当前代次才清空明文并通知父面板刷新。
          snapshotRef.current = null; configRef.current = null
          setSnapshot(null); setConfig(null)
          onSaved && onSaved(d)
          onClose && onClose()
        } catch (e) {
          if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return
          if (e?.status === 410 || e?.code === 'SANDBOX_GONE') {
            setErr(e.message); onGone && onGone(e.message); return
          }
          setErr(e.message); setErrCode(e.code || '')
          // 409（CONFIG_CONFLICT / CONFIG_ALREADY_PRESENT）刻意不重读、不覆盖输入。
        } finally {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            busyRef.current = null; setSaving(false)
          }
        }
      }

      const adopt = async () => {
        if (!missing || !chosenTemplate || busyRef.current) return
        const attempt = ++epochRef.current
        busyRef.current = { kind: 'write', epoch: attempt }
        setSaving(true); setErr(''); setErrCode('')
        try {
          const d = await postJson('/sandbox-config', {
            op: 'adopt-template', sandboxId: target.sandboxId, configId: missing.configId,
            expectedConfigRevision: missing.configRevision ?? 0, templateId: chosenTemplate,
          })
          if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return
          setMissing(null); configRef.current = null
          onSaved && onSaved(d)
          onClose && onClose()
        } catch (e) {
          if (epochRef.current !== attempt || busyRef.current?.epoch !== attempt) return
          if (e?.status === 410 || e?.code === 'SANDBOX_GONE') {
            setErr(e.message); onGone && onGone(e.message); return
          }
          setErr(e.message); setErrCode(e.code || '')
        } finally {
          if (epochRef.current === attempt && busyRef.current?.epoch === attempt) {
            busyRef.current = null; setSaving(false)
          }
        }
      }

      // 明确点击才重读，冲突后的输入原样保留直到这一刻。
      const reload = () => { if (!saving) { readLatest('reload') } }

      const closeButton = h('button', {
        type: 'button', style: { ...S.btnGhost, padding: '2px 8px', fontSize: 14, lineHeight: 1.2 },
        onClick: cancel, 'aria-label': t('sandboxConfig.close'), title: t('sandboxConfig.close'),
      }, '×')

      if (loading && !snapshot && !missing) {
        return h('div', {
          style: { position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
          role: 'dialog', 'aria-modal': 'true', 'aria-label': t('sandboxConfig.title'),
        }, h('div', { style: { background: C.bg0, border: `1px solid ${C.border1}`, borderRadius: 8, padding: 18, minWidth: 280 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h('div', { style: { flex: 1, fontSize: 13, fontWeight: 600, color: C.text } }, t('sandboxConfig.title')), closeButton),
          h('div', { style: { fontSize: 12, color: C.sub, marginTop: 8 } }, t('sandboxConfig.loading')),
        ))
      }

      let body
      if (missing) {
        body = h('div', { style: { marginTop: 10 } },
          h('div', { style: { fontSize: 13, color: C.text, fontWeight: 600 } }, t('sandboxConfig.adoptTitle')),
          h('div', { style: { fontSize: 11, color: C.sub, lineHeight: 1.6, marginTop: 5 } }, t('sandboxConfig.adoptHint')),
          h('div', { style: { fontSize: 11, color: C.sub, marginTop: 8, fontFamily: 'monospace' } }, `${target.sandboxId} · ${t('sandbox.configStateLabel')}: ${missing.configId || ''} · r${missing.configRevision ?? 0}`),
          err && h('div', { role: 'alert', style: { fontSize: 12, color: C.err, marginTop: 7 } }, err),
          templateErr && h('div', { role: 'alert', style: { fontSize: 12, color: C.err, marginTop: 7 } }, templateErr),
          templateChoices === null
            ? h('div', { style: { fontSize: 12, color: C.sub, marginTop: 8 } }, t('config.title') + '…')
            : templateChoices.length === 0
              ? h('div', { style: { fontSize: 12, color: C.sub, marginTop: 8 } }, t('config.empty'))
              : h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', marginTop: 9, flexWrap: 'wrap' } },
                h('select', {
                  style: { ...S.input, flex: 1, minWidth: 150 }, value: chosenTemplate, disabled: saving,
                  'aria-label': t('sandboxConfig.adopt'),
                  onChange: (e) => setChosenTemplate(e.target.value),
                }, templateChoices.map((x) => h('option', { key: x.templateId, value: x.templateId },
                  `${x.name || '—'} · ${t('env.' + x.env)} · ${t('config.token')} ${x.token}`))),
                h('button', {
                  type: 'button', style: { ...S.btnPrimary, padding: '5px 12px', fontSize: 12 }, disabled: saving || !chosenTemplate,
                  onClick: adopt, 'aria-label': t('sandboxConfig.adopt'),
                }, saving ? t('sandboxConfig.adopted') + '…' : t('sandboxConfig.adopt')),
              ),
          h('div', { style: { display: 'flex', gap: 6, marginTop: 12 } },
            h('button', { type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 }, onClick: cancel }, t('config.cancel')),
          ),
        )
      } else if (!snapshot || !config) {
        body = h('div', { style: { marginTop: 10 } },
          err && h('div', { role: 'alert', style: { fontSize: 12, color: C.err } }, err),
          h('div', { style: { display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' } },
            h('button', { type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 }, onClick: cancel }, t('config.cancel')),
            !!errCode && h('button', { type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 }, onClick: reload, disabled: loading }, t('config.reload')),
          ),
        )
      } else {
        const inputStyle = { ...S.input, marginTop: 3 }
        body = h('div', { style: { marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 } },
          h('div', { style: { fontSize: 11, color: C.sub, lineHeight: 1.5 } }, t('sandboxConfig.hint')),
          h('div', { style: { fontSize: 11, color: C.sub, fontFamily: 'monospace' } }, `${snapshot.sandboxId} · ${snapshot.configId} · r${snapshot.configRevision}`),
          err && h('div', { role: 'alert', style: { fontSize: 12, color: C.err } }, err),
          h('label', { style: { fontSize: 11, color: C.sub } }, t('config.name'),
            h('input', {
              type: 'text', style: inputStyle, value: config.name, 'aria-label': 'config.name',
              autoComplete: 'off', disabled: saving, onChange: (e) => editField('name', e.target.value),
            })),
          h('label', { style: { fontSize: 11, color: C.sub } }, t('config.env'),
            h('select', {
              style: inputStyle, value: config.env, 'aria-label': 'config.env', disabled: saving,
              onChange: (e) => editField('env', e.target.value),
            }, ['test', 'preview', 'production'].map((v) => h('option', { key: v, value: v }, t('env.' + v))))),
          h('label', { style: { fontSize: 11, color: C.sub } }, t('config.token'),
            h('input', {
              type: 'text', style: { ...inputStyle, fontFamily: 'monospace' }, value: config.token, 'aria-label': 'config.token',
              autoComplete: 'off', spellCheck: false, disabled: saving,
              onChange: (e) => editField('token', e.target.value),
            })),
          h('div', { style: { fontSize: 10, color: C.sub, lineHeight: 1.5 } }, t('config.tokenHint')),
          h('label', { style: { fontSize: 11, color: C.sub } }, t('config.id'),
            h('input', {
              type: 'text', style: inputStyle, value: config.id, 'aria-label': 'config.id',
              autoComplete: 'off', disabled: saving, onChange: (e) => editField('id', e.target.value),
            })),
          h('label', { style: { fontSize: 11, color: C.sub } }, t('config.pin'),
            h('input', {
              type: 'text', style: inputStyle, value: config.pin, 'aria-label': 'config.pin',
              autoComplete: 'off', disabled: saving, onChange: (e) => editField('pin', e.target.value),
            })),
          h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
            h('button', {
              type: 'button', style: { ...S.btnPrimary, padding: '5px 12px', fontSize: 12 },
              disabled: saving || loading, onClick: save, 'aria-label': t('config.save'),
            }, saving ? t('sandboxConfig.loading') : t('config.save')),
            h('button', {
              type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 },
              onClick: cancel, 'aria-label': t('config.cancel'),
            }, t('config.cancel')),
            !!errCode && !saving && h('button', {
              type: 'button', style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 },
              onClick: reload, disabled: loading,
            }, t('sandboxConfig.reload')),
          ),
        )
      }

      return h('div', {
        style: { position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
        role: 'dialog', 'aria-modal': 'true', 'aria-label': t('sandboxConfig.title'),
      }, h('div', {
        style: {
          background: C.bg0, border: `1px solid ${C.border1}`, borderRadius: 8, padding: 18,
          width: 'min(520px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 32px)', overflow: 'auto',
          boxShadow: '0 12px 40px rgba(0,0,0,.25)', boxSizing: 'border-box',
        },
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          h('div', { style: { flex: 1, fontSize: 13, fontWeight: 600, color: C.text } }, t('sandboxConfig.title')), closeButton),
        body,
      ))
    }
    // ── 带 hover 浮层的图标按钮 ────────────────────────────
    function TipBtn({ tip, danger, disabled, busy, onClick, children }) {
      const [hover, setHover] = useState(false)
      return h('span', {
        style: { position: 'relative', display: 'inline-flex', flexShrink: 0, zIndex: hover ? 100 : 'auto' },
        onMouseEnter: () => setHover(true),
        onMouseLeave: () => setHover(false),
      },
        h('button', {
          style: S.iconBtn(danger), disabled, onClick,
        }, children),
        hover && tip && !busy && h('span', {
          style: {
            position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)',
            marginTop: 4, padding: '3px 7px', whiteSpace: 'nowrap',
            fontSize: 11, color: '#fff', background: 'var(--dsw-alias-state-tooltip-bg, #1f2328)',
            borderRadius: 'var(--dsw-radius-sm, 4px)', pointerEvents: 'none', zIndex: 100,
          },
        }, tip),
      )
    }

    // ── 沙箱行 ────────────────────────────────────────────
    function formatDuration(ms) {
      if (!ms || ms < 0) return ''
      const m = Math.floor(ms / 60000)
      if (m < 1) return '<1m'
      if (m < 60) return m + 'm'
      const h = Math.floor(m / 60)
      if (h < 24) return h + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '')
      const d = Math.floor(h / 24)
      return d + 'd' + (h % 24 ? ' ' + (h % 24) + 'h' : '')
    }

    function SandboxRow({ t, sb, onRefresh, onDestroy, onArchive, onRestore, onClear, onConfig, onVnc, onFiles, onShell, onCode }) {
      const [busy, setBusy] = useState('')
      const [, setTick] = useState(0)  // 60s 刷新相对时长
      useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id) }, [])
      const sc = statusColor(sb.status)
      const terminal = sb.status === 'COMPLETED' || sb.status === 'FAILED'

      const doRefresh = async () => { setBusy('refresh'); try { await onRefresh(sb.sandboxId) } finally { setBusy('') } }
      const doDestroy = async () => { setBusy('destroy'); try { await onDestroy(sb.sandboxId) } finally { setBusy('') } }
      const doArchive = async () => { setBusy('archive'); try { await onArchive(sb.sandboxId) } finally { setBusy('') } }
      const doRestore = async () => { setBusy('restore'); try { await onRestore(sb.sandboxId) } finally { setBusy('') } }
      // 清除本地记录必须携带打开本次操作时的配置代号与修订；旧版本会得到 409，
      // 而不是删除已经改过配置的沙箱记录。网关沙箱本身不会被这里删除。
      const doClear = async () => { setBusy('clear'); try { await onClear(sb) } finally { setBusy('') } }

      // 相对时长：RUNNING 用 now-createdAt，终态用 updatedAt
      const refTs = terminal ? sb.updatedAt : sb.createdAt
      const relMs = refTs ? Date.now() - new Date(refTs).getTime() : 0
      const relText = relMs > 0
        ? (terminal ? t('sandbox.endedAgo', [formatDuration(relMs)]) : t('sandbox.uptime', [formatDuration(relMs)]))
        : ''
      const timeTip = sb.createdAt ? new Date(sb.createdAt).toLocaleString() : ''
      const [rowHover, setRowHover] = useState(false)
      return h('div', {
        style: { padding: '10px 20px', borderBottom: `1px solid ${C.border1}`, cursor: rowHover ? 'pointer' : 'default', background: rowHover ? 'var(--dsw-alias-interactive-bg-hover-accent)' : 'transparent', transition: 'background 120ms ease' },
        onMouseEnter: () => setRowHover(true),
        onMouseLeave: () => setRowHover(false),
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          // 行首状态圆点（和 VNC 工具栏圆球统一）
          h('span', {
            title: t('status.' + (sb.status || 'UNKNOWN')),
            style: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: sc },
          }),
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('div', { style: { fontSize: 13, color: C.text, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, sb.sandboxId),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, minWidth: 0 } },
              // 独立快照标签：名称、环境和可用状态都来自这条沙箱自己的配置，
              // 不是当前默认模板的名字（模板后来改名/删除也不会追改这里）。
              h('span', { 'data-config-state': sb.configState || 'missing',
                style: {
                  flexShrink: 0, fontSize: 10, lineHeight: '14px', padding: '0 5px', borderRadius: 3,
                  color: sb.configState === 'ready' ? '#1d4ed8' : sb.configState === 'token-missing' ? '#9a6700' : C.sub,
                  background: sb.configState === 'ready' ? '#eff6ff' : sb.configState === 'token-missing' ? '#fffbeb' : 'transparent',
                  border: `1px solid ${sb.configState === 'ready' ? '#bfdbfe' : sb.configState === 'token-missing' ? '#fde68a' : C.border1}`,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140,
                },
                title: `${t('sandbox.config')}: ${sb.configName || '—'} · ${sb.configEnv ? t('env.' + sb.configEnv) : '—'} · ${t('sandbox.configStateLabel')}: ${sb.configState ? (t('sandbox.configState.' + sb.configState) || sb.configState) : '—'}`,
              }, sb.configName || t('sandbox.configState.missing')),
              sb.configState && sb.configState !== 'ready' && h('span', {
                style: { flexShrink: 0, fontSize: 10, color: sb.configState === 'token-missing' ? '#9a6700' : C.err },
              }, t('sandbox.configState.' + sb.configState) || sb.configState),
              timeTip && h('span', { style: { fontSize: 10, color: C.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, timeTip),
            ),
          ),
          relText && h('span', { style: { fontSize: 11, color: C.sub, flexShrink: 0 } }, relText),
          // 操作图标组（与 ID 同行，靠右）
          h('div', { style: { display: 'flex', gap: 2, alignItems: 'center', flexShrink: 0 } },
            // 独立配置编辑：对所有状态都开放，缺配置时由编辑器显式采用模板。
            h('button', {
              type: 'button', style: { ...S.btnGhost, padding: '2px 7px', fontSize: 11 }, disabled: !!busy,
              title: t('sandbox.configEdit'), 'aria-label': t('sandbox.configEdit') + ' ' + sb.sandboxId,
              onClick: () => onConfig(sb),
            }, t('sandbox.config')),
            // VNC 远程桌面（显示器）
            sb.status === 'RUNNING' && h(TipBtn, {
              tip: t('vnc.desktop'), disabled: !!busy, busy: !!busy, onClick: () => onVnc(sb.sandboxId),
            }, h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
              h('path', { d: 'M2.5 3.5h11v7h-11z M6 13.5h4 M8 10.5v3', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }),
            )),
            // 文件管理（文件夹）
            sb.status === 'RUNNING' && h(TipBtn, {
              tip: t('files.title'), disabled: !!busy, busy: !!busy, onClick: () => onFiles(sb.sandboxId),
            }, h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
              h('path', { d: 'M1.5 4.5a1 1 0 0 1 1-1h3l1 1.5h6a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H2.5a1 1 0 0 1-1-1z', stroke: 'currentColor', 'stroke-width': 1.2, fill: 'none', 'stroke-linejoin': 'round' }),
            )),
            // Shell 命令（终端 >_）
            sb.status === 'RUNNING' && h(TipBtn, {
              tip: t('cmd.title'), disabled: !!busy, busy: !!busy, onClick: () => onShell(sb.sandboxId),
            }, h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
              h('path', { d: 'M2.5 2.5h11v11h-11z M4.5 6L6.5 8L4.5 10 M7 10h4', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }),
            )),
            // 代码执行（{ }）
            sb.status === 'RUNNING' && h(TipBtn, {
              tip: t('code.title'), disabled: !!busy, busy: !!busy, onClick: () => onCode(sb.sandboxId),
            }, h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
              h('path', { d: 'M5.5 2.5c-1.5 0-2 .8-2 2v1c0 .8-.5 1.2-1.2 1.2.7 0 1.2.4 1.2 1.2v1c0 1.2.5 2 2 2 M10.5 2.5c1.5 0 2 .8 2 2v1c0 .8.5 1.2 1.2 1.2-.7 0-1.2.4-1.2 1.2v1c0 1.2-.5 2-2 2', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }),
            )),
            // 刷新（圆形箭头）— RUNNING 和 PAUSED 都显示
            !terminal && h(TipBtn, {
              tip: t('sandbox.refresh'), disabled: !!busy, busy: busy === 'refresh', onClick: doRefresh,
            }, busy === 'refresh'
              ? h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true }, h('circle', { cx: 8, cy: 8, r: 5.5, stroke: 'currentColor', 'stroke-width': 1.3, fill: 'none', 'stroke-dasharray': '2 3' }))
              : h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M3 8a5 5 0 0 1 8.5-3.2M13 8a5 5 0 0 1-8.5 3.2', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round', fill: 'none' }),
                h('path', { d: 'M11 3v2.5h-2.5M5 13v-2.5h2.5', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round', fill: 'none' }),
              )),
            // 归档（暂停，仅 RUNNING）
            sb.status === 'RUNNING' && h(TipBtn, {
              tip: t('sandbox.archive'), disabled: !!busy, busy: busy === 'archive', onClick: doArchive,
            }, busy === 'archive'
              ? h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true }, h('circle', { cx: 8, cy: 8, r: 5.5, stroke: 'currentColor', 'stroke-width': 1.3, fill: 'none', 'stroke-dasharray': '2 3' }))
              : h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M4.5 3v10M11.5 3v10', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round', fill: 'none' }),
              )),
            // 恢复（播放，仅 PAUSED）
            sb.status === 'PAUSED' && h(TipBtn, {
              tip: t('sandbox.restore'), disabled: !!busy, busy: busy === 'restore', onClick: doRestore,
            }, busy === 'restore'
              ? h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true }, h('circle', { cx: 8, cy: 8, r: 5.5, stroke: 'currentColor', 'stroke-width': 1.3, fill: 'none', 'stroke-dasharray': '2 3' }))
              : h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M5 3v10l8-5z', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linejoin': 'round', fill: 'currentColor' }),
              )),
            // 销毁（垃圾桶）
            sb.status === 'RUNNING' && h(TipBtn, {
              tip: t('sandbox.destroy'), danger: true, disabled: !!busy, busy: busy === 'destroy', onClick: doDestroy,
            }, busy === 'destroy'
              ? h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true }, h('circle', { cx: 8, cy: 8, r: 5.5, stroke: 'currentColor', 'stroke-width': 1.3, fill: 'none', 'stroke-dasharray': '2 3' }))
              : h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M4 5h8M6 5V3.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V5M5 5l.5 8a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1L11 5', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }),
              )),
            // 清除（× 叉）
            h(TipBtn, {
              tip: t('sandbox.clearHint'), disabled: !!busy, busy: busy === 'clear', onClick: doClear,
            }, busy === 'clear'
              ? h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true }, h('circle', { cx: 8, cy: 8, r: 5.5, stroke: 'currentColor', 'stroke-width': 1.3, fill: 'none', 'stroke-dasharray': '2 3' }))
              : h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M5 5l6 6M11 5l-6 6', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', fill: 'none' }),
              )),
          ),
        ),
      )
    }

    // ── VNC 远程桌面面板 ──────────────────────────────────
    let RfbCtor = null  // 缓存 noVNC RFB 构造函数
    async function loadRfb(require_) {
      if (RfbCtor) return RfbCtor
      // noVNC 作为 cordis package-local chunk（client.novnc-rfb.js）加载，
      // 走 require.async → importChunk → chunkUrl → __ModuleLoader__.load 注册
      const mod = await require_.async('./client.novnc-rfb.js')
      RfbCtor = (mod && (mod.default || mod.RFB || mod))
      if (typeof RfbCtor !== 'function') throw new Error('RFB not a constructor')
      return RfbCtor
    }

    function VncPanel({ t, sandboxId, onClose, closing }) {
      const containerRef = useRef(null)
      const rfbRef = useRef(null)
      const [connStatus, setConnStatus] = useState('connecting')
      const [err, setErr] = useState('')
      const [fullscreen, setFullscreen] = useState(false)
      const [mounted, setMounted] = useState(false)  // 滑入起点
      const [wsUrl, setWsUrl] = useState('')
      useEffect(() => { requestAnimationFrame(() => setMounted(true)) }, [])

      const cleanup = () => {
        if (rfbRef.current) {
          try {
            rfbRef.current.removeEventListener('connect')
            rfbRef.current.removeEventListener('disconnect')
            rfbRef.current.removeEventListener('credentialsrequired')
            rfbRef.current.disconnect()
          } catch {}
          rfbRef.current = null
        }
        // 清掉 noVNC 注入到容器的 canvas/screen 残留
        if (containerRef.current) containerRef.current.innerHTML = ''
      }

      useEffect(() => {
        const ctrl = new AbortController()
        let rfb = null
        ;(async () => {
          try {
            // 1. 拿代理端口
            const portRes = await postJson('/vnc-proxy-port', null, ctrl.signal)
            if (ctrl.signal.aborted) return
            if (!portRes.available) { setErr(t('vnc.error.proxy')); setConnStatus('error'); return }
            // 2. 拿 VNC 密码
            const pwRes = await postJson('/vnc-password', { sandboxId }, ctrl.signal)
            if (ctrl.signal.aborted) return
            // 3. 加载 noVNC（cordis chunk，异步）
            const RFB = await loadRfb(require)
            if (ctrl.signal.aborted) return
            // 4. 建连
            const wsUrl = `ws://127.0.0.1:${portRes.port}/vnc/${sandboxId}`
            setWsUrl(wsUrl)
            rfb = new RFB(containerRef.current, wsUrl, { credentials: { password: pwRes.password } })
            rfbRef.current = rfb
            rfb.scaleViewport = true
            rfb.resizeSession = false
            rfb.addEventListener('connect', () => { if (!ctrl.signal.aborted) setConnStatus('connected') })
            rfb.addEventListener('disconnect', (ev) => {
              if (ctrl.signal.aborted) return
              const code = ev?.detail?.code
              setConnStatus(code === 1000 ? 'disconnected' : 'error')
              if (code !== 1000) setErr(`WebSocket closed: ${code}`)
            })
            rfb.addEventListener('credentialsrequired', async () => {
              try {
                const pw = await postJson('/vnc-password', { sandboxId }, ctrl.signal)
                if (!ctrl.signal.aborted) rfb.sendCredentials({ password: pw.password })
              } catch {}
            })
          } catch (e) {
            if (ctrl.signal.aborted) return
            setErr(e?.message || String(e))
            setConnStatus('error')
          }
        })()
        return () => { ctrl.abort(); cleanup() }
      }, [sandboxId])

      const toggleFullscreen = () => {
        const el = containerRef.current?.parentElement
        if (!fullscreen) {
          el?.requestFullscreen?.()
          setFullscreen(true)
        } else {
          document.exitFullscreen?.()
          setFullscreen(false)
        }
      }
      useEffect(() => {
        const h = () => setFullscreen(!!document.fullscreenElement)
        document.addEventListener('fullscreenchange', h)
        return () => document.removeEventListener('fullscreenchange', h)
      }, [])

      const cs = {
        idle: { color: C.sub },
        connecting: { color: C.idle },
        connected: { color: C.ok },
        disconnected: { color: C.sub },
        error: { color: C.err },
      }[connStatus] || {}

      return h('div', {
        style: {
          position: 'fixed', top: 0, right: 0, bottom: 0,
          width: 'var(--dsh-sidebar-width, 520px)',
          zIndex: 'var(--dsh-dockkit-float-layer, 60)',
          borderLeft: `4px solid ${C.border1}`,
          background: C.bg1,
          display: 'flex', flexDirection: 'column',
          transform: (closing || !mounted) ? 'translateX(100%)' : 'translateX(0)',
          transition: 'transform var(--ds-transition-duration-slow, 280ms) var(--ds-ease-in-out, ease)',
        },
      },
        // 工具栏（两行：标题行 + 地址栏行）
        h('div', {
          style: {
            display: 'flex', flexDirection: 'column', gap: 6,
            padding: '8px 10px', borderBottom: `.5px solid ${C.border1}`,
            background: C.bg2, flexShrink: 0,
          },
        },
          // 标题行
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
            h('span', { style: { fontSize: 11, color: C.sub, textTransform: 'uppercase', letterSpacing: 0.5, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
              'Sandbox'),
            h('span', { style: { fontSize: 13, color: C.text, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 } }, sandboxId),
            // 连接状态：圆球
            h('span', {
              title: t('vnc.connStatus.' + connStatus),
              style: {
                width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                background: (connStatus === 'connected' ? C.ok : connStatus === 'error' ? C.err : connStatus === 'connecting' ? C.idle : C.sub),
                boxShadow: connStatus === 'connecting' ? `0 0 0 2px var(--dsw-alias-interactive-bg-hover, transparent)` : 'none',
              },
            }),
            h('button', {
              title: t('vnc.disconnect'),
              style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, border: 'none', borderRadius: 'var(--dsw-radius-sm, 6px)', background: 'transparent', color: C.sub, cursor: 'pointer', flexShrink: 0 },
              onClick: onClose,
            }, h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true },
              h('path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', fill: 'none' }),
            )),
            h('button', { style: { ...S.btnGhost, padding: '2px 8px', fontSize: 11 }, onClick: toggleFullscreen },
              fullscreen ? t('vnc.exitFullscreen') : t('vnc.fullscreen')),
          ),
          // 地址栏（浏览器输入框风格）
          wsUrl && h('div', {
            style: {
              display: 'flex', alignItems: 'center', gap: 6,
              height: 26, padding: '0 8px',
              border: `.5px solid ${C.border2}`, borderRadius: 'var(--dsw-radius-sm, 6px)',
              background: C.bg1, color: C.sub,
            },
          },
            h('svg', { viewBox: '0 0 16 16', width: 11, height: 11, 'aria-hidden': true, style: { flexShrink: 0, opacity: 0.7 } },
              h('path', { d: 'M3 7a5 5 0 0 1 8.5-3.2M13 9a5 5 0 0 1-8.5 3.2', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', fill: 'none' }),
              h('path', { d: 'M11 3v2.5h-2.5M5 13v-2.5h2.5', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', fill: 'none' }),
            ),
            h('span', { style: { fontSize: 11, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, userSelect: 'all' } }, wsUrl),
          ),
        ),
        // VNC 画布
        h('div', {
          style: {
            flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center',
            overflow: 'hidden', background: 'var(--dsw-alias-bg-layer-0, #0d1117)', position: 'relative',
          },
        },
          err && h('div', { style: { color: C.err, fontSize: 13, padding: 16 } }, err),
          h('div', { ref: containerRef, style: { width: '100%', height: '100%' } }),
        ),
      )
    }

    // ── 文件管理面板 ─────────────────────────────────────
    function FilesPanel({ t, sandboxId, onClose, closing }) {
      const [mounted, setMounted] = useState(false)
      const [cwd, setCwd] = useState('.')          // 当前目录相对路径
      const [items, setItems] = useState(null)      // 目录条目
      const [loading, setLoading] = useState(false)
      const [err, setErr] = useState('')
      // 文本查看/编辑
      const [viewer, setViewer] = useState(null)    // { path, content, editing, dirty, saving }
      // mkdir 对话框
      const [mkdiring, setMkdiring] = useState(false)
      const [mkdirVal, setMkdirVal] = useState('')
      // 上传
      const fileInputRef = useRef(null)
      const [uploading, setUploading] = useState(false)
      const [busy, setBusy] = useState('')          // 正在操作的 path

      useEffect(() => { requestAnimationFrame(() => setMounted(true)) }, [])

      const loadDir = async (dir) => {
        setLoading(true); setErr('')
        try {
          const d = await postJson('/fs-list', { sandboxId, path: dir })
          if (!d.ok) { setErr(d.message); return }
          setCwd(d.root || dir)
          // 排序：目录在前，再按名字
          const sorted = (d.items || []).slice().sort((a, b) => {
            if (a.kind === 'directory' && b.kind !== 'directory') return -1
            if (a.kind !== 'directory' && b.kind === 'directory') return 1
            return a.name.localeCompare(b.name)
          })
          setItems(sorted)
        } catch (e) { setErr(e.message) } finally { setLoading(false) }
      }

      useEffect(() => { loadDir('.') }, [])

      // 面包屑：cwd 拆段
      const crumbs = cwd === '.' ? [] : cwd.split('/').filter(Boolean)
      const joinPath = (base, name) => (base === '.' ? name : base + '/' + name)

      const openFile = async (filePath) => {
        setBusy(filePath)
        try {
          const d = await postJson('/fs-read', { sandboxId, paths: [filePath] })
          if (!d.ok) { setErr(d.message); return }
          const f = d.files?.[0]
          if (!f) { setErr(t('files.readError')); return }
          setViewer({ path: filePath, content: f.content || '', editing: false, dirty: false, saving: false })
        } catch (e) { setErr(e.message) } finally { setBusy('') }
      }

      const saveFile = async () => {
        if (!viewer) return
        setViewer((v) => ({ ...v, saving: true }))
        try {
          const d = await postJson('/fs-write', { sandboxId, files: [{ path: viewer.path, content: viewer.content }] })
          if (!d.ok) { setErr(d.message); return }
          setViewer((v) => ({ ...v, dirty: false, saving: false }))
        } catch (e) { setErr(e.message); setViewer((v) => ({ ...v, saving: false })) }
      }

      const doMkdir = async () => {
        const name = mkdirVal.trim()
        if (!name) { setMkdiring(false); return }
        const full = joinPath(cwd, name)
        try {
          const d = await postJson('/fs-mkdir', { sandboxId, path: full })
          if (!d.ok) { setErr(d.message); return }
          setMkdiring(false); setMkdirVal('')
          loadDir(cwd)
        } catch (e) { setErr(e.message) }
      }

      const doDelete = async (item) => {
        const full = item.path
        if (!confirm(t('files.deleteConfirm') + '\n' + full)) return
        setBusy(full)
        try {
          const d = await postJson('/fs-delete', { sandboxId, paths: [full], recursive: item.kind === 'directory' })
          if (!d.ok) { setErr(d.message); return }
          loadDir(cwd)
        } catch (e) { setErr(e.message) } finally { setBusy('') }
      }

      const doDownload = async (item) => {
        setBusy(item.path)
        try {
          const res = await fetch(API_BASE + '/fs-download', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sandboxId, paths: [item.path] }),
          })
          if (!res.ok) { const j = await res.json().catch(() => null); setErr(j?.message || 'download failed'); return }
          const blob = await res.blob()
          const cd = res.headers.get('content-disposition') || ''
          const m = /filename="?([^";]+)"?/.exec(cd)
          const filename = m?.[1] || item.name
          const a = document.createElement('a')
          a.href = URL.createObjectURL(blob)
          a.download = filename
          a.click()
          URL.revokeObjectURL(a.href)
        } catch (e) { setErr(e.message) } finally { setBusy('') }
      }

      const doUpload = async (fileList) => {
        if (!fileList || fileList.length === 0) return
        setUploading(true)
        try {
          const form = new FormData()
          form.append('sandboxId', sandboxId)
          for (const f of fileList) form.append('files', f, f.name)
          const res = await fetch(API_BASE + '/fs-upload', { method: 'POST', body: form })
          if (!res.ok) { const j = await res.json().catch(() => null); setErr(j?.message || 'upload failed'); return }
          loadDir(cwd)
        } catch (e) { setErr(e.message) } finally { setUploading(false); if (fileInputRef.current) fileInputRef.current.value = '' }
      }

      const fmtSize = (n) => {
        if (!n && n !== 0) return ''
        if (n < 1024) return n + ' B'
        if (n < 1048576) return (n / 1024).toFixed(1) + ' KB'
        return (n / 1048576).toFixed(1) + ' MB'
      }
      const fmtTime = (ms) => ms ? new Date(ms).toLocaleString() : ''

      // 图标
      const dirIcon = h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, style: { flexShrink: 0, color: 'var(--dsw-alias-brand-primary)' } },
        h('path', { d: 'M1.5 4.5a1 1 0 0 1 1-1h3l1 1.5h6a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H2.5a1 1 0 0 1-1-1z', stroke: 'currentColor', 'stroke-width': 1.1, fill: 'none', 'stroke-linejoin': 'round' }))
      const fileIcon = h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, style: { flexShrink: 0, color: C.sub } },
        h('path', { d: 'M3.5 1.5h6L12.5 4.5V14a.5.5 0 0 1-.5.5H3.5a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5z M9 1.5V4.5h3.5', stroke: 'currentColor', 'stroke-width': 1.1, fill: 'none', 'stroke-linejoin': 'round' }))

      return h('div', {
        style: {
          position: 'fixed', top: 0, right: 0, bottom: 0,
          width: 'var(--dsh-sidebar-width, 520px)',
          zIndex: 'var(--dsh-dockkit-float-layer, 60)',
          borderLeft: `4px solid ${C.border1}`,
          background: C.bg1,
          display: 'flex', flexDirection: 'column',
          transform: (closing || !mounted) ? 'translateX(100%)' : 'translateX(0)',
          transition: 'transform var(--ds-transition-duration-slow, 280ms) var(--ds-ease-in-out, ease)',
        },
      },
        // 工具栏
        h('div', {
          style: { display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderBottom: `.5px solid ${C.border1}`, background: C.bg2, flexShrink: 0 },
        },
          // 标题行
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
            h('span', { style: { fontSize: 11, color: C.sub, textTransform: 'uppercase', letterSpacing: 0.5, flex: 1 } }, t('files.title')),
            h('span', { style: { fontSize: 12, color: C.text, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 240 }, title: sandboxId }, sandboxId),
            h('button', { title: t('files.refresh'), style: S.iconBtn(false), onClick: () => loadDir(cwd) },
              h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M3 8a5 5 0 0 1 8.5-3.2M13 8a5 5 0 0 1-8.5 3.2', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round', fill: 'none' }),
                h('path', { d: 'M11 3v2.5h-2.5M5 13v-2.5h2.5', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round', fill: 'none' }))),
            h('button', { title: t('files.mkdir'), style: S.iconBtn(false), onClick: () => setMkdiring(true) },
              h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M1.5 4.5a1 1 0 0 1 1-1h3l1 1.5h6a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H2.5a1 1 0 0 1-1-1z M8 7v3 M6.5 8.5h3', stroke: 'currentColor', 'stroke-width': 1.1, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))),
            h('button', { title: t('files.upload'), style: S.iconBtn(false), disabled: uploading, onClick: () => fileInputRef.current?.click() },
              h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
                h('path', { d: 'M8 11V3 M4.5 6.5L8 3l3.5 3.5 M3 13h10', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }))),
            h('button', { title: 'Close', style: S.iconBtn(false), onClick: onClose },
              h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true },
                h('path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', fill: 'none' }))),
          ),
          // 面包屑
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' } },
            h('button', { style: { ...S.btn, fontSize: 11, padding: '2px 6px', color: cwd === '.' ? C.text : C.sub }, onClick: () => loadDir('.') },
              dirIcon, '/'),
            crumbs.map((seg, i) => {
              const p = crumbs.slice(0, i + 1).join('/')
              const last = i === crumbs.length - 1
              return h('span', { key: i, style: { display: 'inline-flex', alignItems: 'center', gap: 2 } },
                h('span', { style: { color: C.sub, fontSize: 11 } }, '/'),
                h('button', { style: { ...S.btn, fontSize: 11, padding: '2px 6px', color: last ? C.text : C.sub }, onClick: () => loadDir(p) }, seg),
              )
            }),
          ),
          mkdiring && h('div', { style: { display: 'flex', gap: 6, alignItems: 'center' } },
            h('input', { style: S.input, autoFocus: true, placeholder: t('files.mkdirPrompt'), value: mkdirVal, onChange: (e) => setMkdirVal(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') doMkdir(); if (e.key === 'Escape') { setMkdiring(false); setMkdirVal('') } } }),
            h('button', { style: S.btnPrimary, onClick: doMkdir }, t('files.mkdir')),
            h('button', { style: S.btnGhost, onClick: () => { setMkdiring(false); setMkdirVal('') } }, t('files.cancel')),
          ),
          err && h('div', { style: { fontSize: 11, color: C.err, padding: '2px 0' } }, err),
        ),
        // 文件列表
        h('div', { style: { flex: 1, overflowY: 'auto' } },
          loading
            ? h('div', { style: { padding: 16, color: C.sub, fontSize: 13 } }, t('files.loading'))
            : (!items || items.length === 0)
              ? h('div', { style: { padding: 24, color: C.sub, fontSize: 13, textAlign: 'center' } }, t('files.empty'))
              : h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 12 } },
                  h('tbody', null,
                    cwd !== '.' && h('tr', { style: { cursor: 'pointer' }, onClick: () => { const p = crumbs.slice(0, -1).join('/'); loadDir(p || '.') } },
                      h('td', { style: { padding: '6px 10px', borderBottom: `1px solid ${C.border1}` } },
                        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, color: C.sub } }, dirIcon, '..', ' (', t('files.parent'), ')')),
                    ),
                    items.map((it) => {
                      const isDir = it.kind === 'directory'
                      return h('tr', {
                        key: it.path,
                        style: { cursor: 'pointer', background: busy === it.path ? 'var(--dsw-alias-interactive-bg-hover-accent)' : 'transparent' },
                        onClick: () => { if (!busy) { if (isDir) loadDir(it.path); else openFile(it.path) } },
                      },
                        h('td', { style: { padding: '6px 10px', borderBottom: `1px solid ${C.border1}` } },
                          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                            isDir ? dirIcon : fileIcon,
                            h('span', { style: { color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, it.name),
                          ),
                        ),
                        h('td', { style: { padding: '6px 10px', borderBottom: `1px solid ${C.border1}`, color: C.sub, fontSize: 11, textAlign: 'right', whiteSpace: 'nowrap', fontFamily: 'monospace' } }, isDir ? '' : fmtSize(it.size)),
                        h('td', { style: { padding: '6px 10px', borderBottom: `1px solid ${C.border1}`, color: C.sub, fontSize: 10, whiteSpace: 'nowrap' } }, fmtTime(it.mtimeMs)),
                        h('td', { style: { padding: '6px 6px', borderBottom: `1px solid ${C.border1}`, textAlign: 'right', whiteSpace: 'nowrap' }, onClick: (e) => e.stopPropagation() },
                          h('div', { style: { display: 'inline-flex', gap: 2 } },
                            !isDir && h(TipBtn, { tip: t('files.download'), disabled: !!busy, busy: busy === it.path, onClick: () => doDownload(it) },
                              h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': true },
                                h('path', { d: 'M8 3v8 M4.5 7.5L8 11l3.5-3.5 M3 13h10', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }))),
                            h(TipBtn, { tip: t('files.delete'), danger: true, disabled: !!busy, onClick: () => doDelete(it) },
                              h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': true },
                                h('path', { d: 'M4 5h8M6 5V3.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V5M5 5l.5 8a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1L11 5', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }))),
                          ),
                        ),
                      )
                    }),
                  ),
                ),
        ),
        // 隐藏的上传 input
        h('input', { ref: fileInputRef, type: 'file', multiple: true, style: { display: 'none' }, onChange: (e) => doUpload(e.target.files) }),
        // 文本查看/编辑浮层（底部抽屉）
        viewer && h('div', {
          style: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', background: C.bg1, borderTop: `.5px solid ${C.border1}`, display: 'flex', flexDirection: 'column', boxShadow: '0 -4px 16px rgba(0,0,0,0.12)' },
        },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderBottom: `.5px solid ${C.border1}`, background: C.bg2, flexShrink: 0 } },
            fileIcon,
            h('span', { style: { fontSize: 12, color: C.text, fontFamily: 'monospace', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: viewer.path }, viewer.path),
            viewer.dirty && h('span', { style: { fontSize: 10, color: C.warn } }, '•'),
            viewer.editing
              ? h('button', { style: { ...S.btnPrimary, padding: '2px 10px', fontSize: 11 }, disabled: viewer.saving, onClick: saveFile }, viewer.saving ? '…' : t('files.save'))
              : h('button', { style: { ...S.btnGhost, padding: '2px 10px', fontSize: 11 }, onClick: () => setViewer((v) => ({ ...v, editing: true })) }, t('files.edit')),
            viewer.editing && h('button', { style: { ...S.btnGhost, padding: '2px 10px', fontSize: 11 }, onClick: () => setViewer((v) => ({ ...v, editing: false, dirty: false, content: v._orig ?? v.content })) }, t('files.cancel')),
            h('button', { style: S.iconBtn(false), onClick: () => setViewer(null) },
              h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true },
                h('path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', fill: 'none' }))),
          ),
          viewer.editing
            ? h('textarea', {
                style: { flex: 1, width: '100%', border: 'none', outline: 'none', resize: 'none', padding: '10px', background: C.bg1, color: C.text, fontSize: 12, fontFamily: 'monospace', lineHeight: 1.5 },
                value: viewer.content,
                onChange: (e) => setViewer((v) => ({ ...v, content: e.target.value, dirty: true, _orig: v._orig ?? v.content })),
              })
            : h('pre', { style: { flex: 1, margin: 0, overflow: 'auto', padding: '10px', fontSize: 12, fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: C.text } }, viewer.content || ''),
        ),
      )
    }

    // ── 执行结果渲染（stdout/stderr/exitCode/duration） ────
    function ExecResult({ t, r }) {
      if (!r) return null
      const status = r.status
      const sc = status === 'completed' ? C.ok : status === 'failed' ? C.err : C.warn
      const fmtMs = (ms) => ms == null ? '' : (ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(2) + ' s')
      return h('div', { style: { padding: '8px 12px', borderBottom: `.5px solid ${C.border1}`, background: C.bg2, flexShrink: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 11, color: C.sub } }, r.executeCommandId || r.executionId || ''),
          h('span', { style: { fontSize: 11, fontWeight: 600, color: sc } }, status),
          r.exitCode != null && h('span', { style: { fontSize: 11, color: C.sub } }, t('cmd.exitCode') + ': ' + r.exitCode),
          r.durationMs != null && h('span', { style: { fontSize: 11, color: C.sub } }, t('cmd.duration') + ': ' + fmtMs(r.durationMs)),
        ),
        r.stdout && h('div', { style: { marginTop: 6 } },
          h('div', { style: { fontSize: 10, color: C.sub, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 } }, t('cmd.stdout')),
          h('pre', { style: { margin: 0, padding: '6px 8px', background: C.bg1, border: `.5px solid ${C.border1}`, borderRadius: 4, fontSize: 11, fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: C.text, maxHeight: 240, overflow: 'auto' } }, r.stdout),
        ),
        r.stderr && h('div', { style: { marginTop: 4 } },
          h('div', { style: { fontSize: 10, color: C.err, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 } }, t('cmd.stderr')),
          h('pre', { style: { margin: 0, padding: '6px 8px', background: C.bg1, border: `.5px solid ${C.border1}`, borderRadius: 4, fontSize: 11, fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: C.err, maxHeight: 240, overflow: 'auto' } }, r.stderr),
        ),
      )
    }

    // ── Shell 命令面板 ─────────────────────────────────────
    function ShellPanel({ t, sandboxId, onClose, closing }) {
      const [mounted, setMounted] = useState(false)
      const [cmd, setCmd] = useState('')
      const [running, setRunning] = useState(false)
      const [history, setHistory] = useState([])   // [{ cmd, result, err }]
      const [err, setErr] = useState('')
      useEffect(() => { requestAnimationFrame(() => setMounted(true)) }, [])

      const run = async () => {
        const c = cmd.trim()
        if (!c || running) return
        setRunning(true); setErr('')
        const entry = { cmd: c, result: null, err: '' }
        setHistory((h) => [entry, ...h])
        try {
          const d = await postJson('/cmd-run', { sandboxId, command: c })
          if (!d.ok) { setErr(d.message); setHistory((h) => h.map((it, i) => i === 0 ? { ...it, err: d.message } : it)) }
          else { setHistory((h) => h.map((it, i) => i === 0 ? { ...it, result: d.result } : it)) }
        } catch (e) { setErr(e.message); setHistory((h) => h.map((it, i) => i === 0 ? { ...it, err: e.message } : it)) }
        finally { setRunning(false); setCmd('') }
      }

      return h('div', {
        style: {
          position: 'fixed', top: 0, right: 0, bottom: 0,
          width: 'var(--dsh-sidebar-width, 520px)',
          zIndex: 'var(--dsh-dockkit-float-layer, 60)',
          borderLeft: `4px solid ${C.border1}`, background: C.bg1,
          display: 'flex', flexDirection: 'column',
          transform: (closing || !mounted) ? 'translateX(100%)' : 'translateX(0)',
          transition: 'transform var(--ds-transition-duration-slow, 280ms) var(--ds-ease-in-out, ease)',
        },
      },
        // 工具栏
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderBottom: `.5px solid ${C.border1}`, background: C.bg2, flexShrink: 0 } },
          h('span', { style: { fontSize: 11, color: C.sub, textTransform: 'uppercase', letterSpacing: 0.5, flex: 1 } }, t('cmd.title')),
          h('span', { style: { fontSize: 12, color: C.text, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 240 }, title: sandboxId }, sandboxId),
          h('button', { title: 'Close', style: S.iconBtn(false), onClick: onClose },
            h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true },
              h('path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', fill: 'none' }))),
        ),
        // 输入栏：命令输入框 + 运行按钮
        h('div', { style: { display: 'flex', gap: 6, padding: '8px 10px', borderBottom: `.5px solid ${C.border1}`, flexShrink: 0 } },
          h('input', { style: { ...S.input, flex: 1, fontFamily: 'monospace' }, placeholder: t('cmd.placeholder'), value: cmd, disabled: running,
            onChange: (e) => setCmd(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') run() } }),
          h('button', { style: { ...S.btnPrimary, padding: '6px 12px' }, disabled: running || !cmd.trim(), onClick: run }, running ? t('cmd.running') : t('cmd.run')),
        ),
        err && h('div', { style: { padding: '6px 10px', fontSize: 11, color: C.err, borderBottom: `.5px solid ${C.border1}` } }, err),
        // 历史 + 结果
        h('div', { style: { flex: 1, overflowY: 'auto' } },
          history.length === 0
            ? h('div', { style: { padding: 24, color: C.sub, fontSize: 13, textAlign: 'center' } }, t('cmd.empty'))
            : history.map((it, i) => h('div', { key: i, style: { borderBottom: `1px solid ${C.border1}` } },
                h('div', { style: { padding: '6px 12px', fontSize: 12, fontFamily: 'monospace', color: C.text, background: C.bg2, display: 'flex', alignItems: 'center', gap: 6 } },
                  h('span', { style: { color: C.sub, fontSize: 10 } }, '$'),
                  h('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, it.cmd),
                ),
                it.err && h('div', { style: { padding: '6px 12px', fontSize: 11, color: C.err } }, it.err),
                h(ExecResult, { t, r: it.result }),
              )),
        ),
      )
    }

    // ── 代码执行面板 ───────────────────────────────────────
    function CodePanel({ t, sandboxId, onClose, closing }) {
      const [mounted, setMounted] = useState(false)
      const [runtime, setRuntime] = useState('python')
      const [entry, setEntry] = useState('main.py')
      const [args, setArgs] = useState('')
      const [code, setCode] = useState('')
      const [running, setRunning] = useState(false)
      const [result, setResult] = useState(null)
      const [err, setErr] = useState('')
      useEffect(() => { requestAnimationFrame(() => setMounted(true)) }, [])

      // runtime 切换时同步默认入口名
      const switchRuntime = (rt) => {
        setRuntime(rt)
        if (rt === 'python' && !entry.endsWith('.py')) setEntry('main.py')
        if (rt === 'node' && !entry.endsWith('.js')) setEntry('main.js')
        if (rt === 'shell' && !entry.endsWith('.sh')) setEntry('main.sh')
      }

      const run = async () => {
        if (running) return
        setRunning(true); setErr(''); setResult(null)
        try {
          const payload = { sandboxId, runtime, entry, files: [{ path: entry, content: code }] }
          if (args.trim()) payload.args = args.trim().split(/\s+/)
          const d = await postJson('/code-run', payload)
          if (!d.ok) { setErr(d.message); return }
          setResult(d.result)
        } catch (e) { setErr(e.message) } finally { setRunning(false) }
      }

      const runtimes = ['python', 'node', 'shell']

      return h('div', {
        style: {
          position: 'fixed', top: 0, right: 0, bottom: 0,
          width: 'var(--dsh-sidebar-width, 520px)',
          zIndex: 'var(--dsh-dockkit-float-layer, 60)',
          borderLeft: `4px solid ${C.border1}`, background: C.bg1,
          display: 'flex', flexDirection: 'column',
          transform: (closing || !mounted) ? 'translateX(100%)' : 'translateX(0)',
          transition: 'transform var(--ds-transition-duration-slow, 280ms) var(--ds-ease-in-out, ease)',
        },
      },
        // 工具栏
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderBottom: `.5px solid ${C.border1}`, background: C.bg2, flexShrink: 0 } },
          h('span', { style: { fontSize: 11, color: C.sub, textTransform: 'uppercase', letterSpacing: 0.5, flex: 1 } }, t('code.title')),
          // runtime pill select
          h('div', { style: { display: 'inline-flex', gap: 2, background: C.bg1, border: `.5px solid ${C.border2}`, borderRadius: 6, padding: 1 } },
            runtimes.map((rt) => h('button', {
              key: rt, onClick: () => switchRuntime(rt),
              style: { border: 'none', borderRadius: 5, padding: '3px 8px', fontSize: 11, cursor: 'pointer', fontFamily: 'monospace',
                background: runtime === rt ? C.brand : 'transparent', color: runtime === rt ? '#fff' : C.sub },
            }, rt)),
          ),
          h('button', { title: 'Close', style: S.iconBtn(false), onClick: onClose },
            h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true },
              h('path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', fill: 'none' }))),
        ),
        // 入口 + 参数
        h('div', { style: { display: 'flex', gap: 6, padding: '8px 10px', borderBottom: `.5px solid ${C.border1}`, flexShrink: 0 } },
          h('input', { style: { ...S.input, flex: 1, fontFamily: 'monospace', fontSize: 11 }, placeholder: t('code.entry'), value: entry, onChange: (e) => setEntry(e.target.value) }),
          h('input', { style: { ...S.input, flex: 1, fontFamily: 'monospace', fontSize: 11 }, placeholder: t('code.args'), value: args, onChange: (e) => setArgs(e.target.value) }),
          h('button', { style: { ...S.btnPrimary, padding: '6px 12px' }, disabled: running || !code.trim() || !entry.trim(), onClick: run }, running ? t('code.running') : t('code.run')),
        ),
        // 代码编辑区
        h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 } },
          h('textarea', {
            style: { flex: 1, width: '100%', border: 'none', outline: 'none', resize: 'none', padding: '10px', background: C.bg1, color: C.text, fontSize: 12, fontFamily: 'monospace', lineHeight: 1.5, minHeight: 120 },
            placeholder: '# ' + t('code.title'),
            value: code, onChange: (e) => setCode(e.target.value), spellCheck: false,
          }),
        ),
        // 结果
        err && h('div', { style: { padding: '6px 10px', fontSize: 11, color: C.err, borderBottom: `.5px solid ${C.border1}` } }, err),
        result && h(ExecResult, { t, r: result }),
        !result && !err && h('div', { style: { padding: 12, color: C.sub, fontSize: 12, textAlign: 'center' } }, t('code.empty')),
      )
    }

    // ── 主面板 ────────────────────────────────────────────
    function XboxPanel({ t }) {
      const [list, setList] = useState(null)
      const [creating, setCreating] = useState(false)
      const [err, setErr] = useState('')
      const [templates, setTemplates] = useState(null)
      const [defaultTemplateId, setDefaultTemplateId] = useState('')
      const [selectedTemplateId, setSelectedTemplateId] = useState('')
      const [configTarget, setConfigTarget] = useState(null)
      const [vnc, setVnc] = useState(null)  // { id, closing } | null
      const [files, setFiles] = useState(null)  // { id, closing } | null
      const [shell, setShell] = useState(null)  // { id, closing } | null
      const [code, setCode] = useState(null)  // { id, closing } | null
      const timers = useRef({})

      // 这里只拿模板掩码列表用于选择器；原始 Token 仅在点编辑时单独读取。
      const loadTemplates = async () => {
        try {
          const d = await postJson('/templates', {})
          const arr = d.templates || []
          setTemplates(arr); setDefaultTemplateId(d.defaultTemplateId || '')
          setSelectedTemplateId((prev) => arr.some((x) => x.templateId === prev) ? prev : '')
        } catch (e) {
          setErr(e.message)
          setTemplates((prev) => prev ?? [])
        }
      }

      const loadList = async () => {
        try {
          const d = await postJson('/sandboxes')
          setList(d.sandboxes || [])
          // 对非终态沙箱启动轮询
          ;(d.sandboxes || []).forEach((sb) => {
            if (sb.status === 'PENDING' && !timers.current[sb.sandboxId]) {
              timers.current[sb.sandboxId] = setInterval(() => pollOnce(sb.sandboxId), 3000)
            }
          })
        } catch (e) { setErr(e.message); setList([]) }
      }

      const pollOnce = async (sid) => {
        try {
          const d = await postJson('/status', { sandboxId: sid })
          // stale 表示该沙箱的配置已换代或记录已清除；此时只刷新整表，
          // 绝不能用不带配置代号/名称的临时响应覆盖当前行。
          if (d.stale || !d.sandbox || !d.sandbox.configId) {
            // Stop this loop before reloading: a gone row must not keep polling.
            // If the refreshed row is still PENDING, loadList starts a fresh loop.
            clearInterval(timers.current[sid]); delete timers.current[sid]
            await loadList(); return
          }
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          const st = d.sandbox?.status
          if (st !== 'PENDING' && st !== 'PAUSED') {
            clearInterval(timers.current[sid]); delete timers.current[sid]
          }
        } catch (e) {
          // A 409/410 means the local owner snapshot changed or is gone. Refresh
          // the list and stop this stale timer; transient errors stay silent.
          if (e?.status === 409 || e?.status === 410) {
            clearInterval(timers.current[sid]); delete timers.current[sid]
            await loadList()
          }
        }
      }

      useEffect(() => {
        loadList(); loadTemplates()
        return () => { Object.values(timers.current).forEach(clearInterval); timers.current = {} }
      }, [])

      const create = async () => {
        if (!templates || templates.length === 0) return
        const chosen = selectedTemplateId && templates.some((x) => x.templateId === selectedTemplateId) ? selectedTemplateId : ''
        if (!chosen && !templates.some((x) => x.templateId === defaultTemplateId)) {
          setErr(t('sandbox.noDefaultTemplate')); return
        }
        setCreating(true); setErr('')
        try {
          // 未选时省略 templateId，让服务端用已保存的默认模板；绝不在这里猜一个
          // 并发删除后的名字，也不回退到旧 profiles。
          const d = await postJson('/create', chosen ? { templateId: chosen } : {})
          setList((prev) => [d.sandbox, ...(prev || [])])
          // 启动轮询
          const sid = d.sandbox.sandboxId
          if (!timers.current[sid]) {
            timers.current[sid] = setInterval(() => pollOnce(sid), 3000)
          }
        } catch (e) { setErr(e.message) } finally { setCreating(false) }
      }

      const refreshOne = async (sid) => { await pollOnce(sid) }
      const destroyOne = async (sid) => {
        try {
          const d = await postJson('/destroy', { sandboxId: sid })
          if (d.stale || !d.sandbox || !d.sandbox.configId) { await loadList(); return }
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          clearInterval(timers.current[sid]); delete timers.current[sid]
        } catch (e) { setErr(e.message) }
      }
      const archiveOne = async (sid) => {
        try {
          const d = await postJson('/archive', { sandboxId: sid })
          if (d.stale || !d.sandbox || !d.sandbox.configId) { await loadList(); return }
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          clearInterval(timers.current[sid]); delete timers.current[sid]
        } catch (e) { setErr(e.message) }
      }
      const restoreOne = async (sid) => {
        try {
          const d = await postJson('/restore', { sandboxId: sid })
          if (d.stale || !d.sandbox || !d.sandbox.configId) { await loadList(); return }
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          // restore 是异步受理，启动轮询到 RUNNING
          if (!timers.current[sid]) {
            timers.current[sid] = setInterval(() => pollOnce(sid), 3000)
          }
        } catch (e) { setErr(e.message) }
      }
      const clearOne = async (sb) => {
        const sid = sb.sandboxId
        try {
          // 以用户打开/点击时看到的配置代号和修订做比较交换，防止删掉已换代的行。
          await postJson('/clear', { sandboxId: sid, configId: sb.configId, expectedConfigRevision: sb.configRevision })
          setList((prev) => (prev || []).filter((s) => s.sandboxId !== sid))
          clearInterval(timers.current[sid]); delete timers.current[sid]
          if (configTarget?.sandboxId === sid) setConfigTarget(null)
        } catch (e) {
          setErr(e.message)
          if (e?.status === 409 || e?.status === 410) await loadList()
        }
      }

      const hasTemplates = Array.isArray(templates) && templates.length > 0
      const defaultTemplate = hasTemplates ? templates.find((x) => x.templateId === defaultTemplateId) : null
      const selectedTemplate = hasTemplates && selectedTemplateId ? templates.find((x) => x.templateId === selectedTemplateId) : null
      const canCreate = !!(selectedTemplate || defaultTemplate)

      return h('div', { style: { height: '100%', display: 'flex', flexDirection: 'column', background: C.bg1 } },
        h(TemplateSection, { t, onSaved: () => loadTemplates() }),
        // 沙箱列表区
        h('div', { style: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' } },
          // 列表头：标题左 + 创建按钮右
          h('div', { style: { padding: '10px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${C.border1}` } },
            h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 } }, t('sandbox.list')),
            h('button', { style: S.btnPrimary, disabled: creating || !canCreate, onClick: create },
              creating ? t('sandbox.creating') : '+ ' + t('sandbox.create')),
          ),
          // 初始模板选择器：明确展示这次新建会复制哪一个模板；模板为空时不能创建。
          hasTemplates
            ? h('div', { style: { padding: '7px 20px', display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', borderBottom: `1px solid ${C.border1}`, background: C.bg0 } },
              h('label', { style: { fontSize: 11, color: C.sub } }, `${t('sandbox.initialTemplate')}：`),
              h('select', {
                style: { ...S.input, padding: '3px 7px', fontSize: 11, flex: 1, minWidth: 150 },
                value: selectedTemplateId || '', 'aria-label': t('sandbox.initialTemplate'), disabled: creating,
                onChange: (e) => setSelectedTemplateId(e.target.value),
              },
                h('option', { value: '' }, defaultTemplate ? `${t('sandbox.defaultTemplate')}：${defaultTemplate.name || '—'}` : t('sandbox.noDefaultTemplate')),
                templates.filter((x) => x.templateId !== defaultTemplateId).map((x) => h('option', { key: x.templateId, value: x.templateId },
                  `${x.name || '—'} · ${t('env.' + x.env)}`)),
              ),
              h('span', { style: { fontSize: 10, color: C.sub, flexBasis: '100%', lineHeight: 1.5 } }, t('sandbox.initialTemplateHint')),
            )
            : h('div', { style: { padding: '7px 20px', fontSize: 11, color: hasTemplates ? C.sub : '#9a6700', borderBottom: `1px solid ${C.border1}`, background: C.bg0, lineHeight: 1.5 } },
              templates === null ? '…' : t('sandbox.noTemplates')),
          err && h('div', { style: { padding: '8px 20px', fontSize: 12, color: C.err } }, err),
          list === null
            ? h('div', { style: { padding: '14px 20px', color: C.sub, fontSize: 13 } }, '…')
            : list.length === 0
              ? h('div', { style: { padding: '32px 20px', color: C.sub, fontSize: 13, textAlign: 'center' } }, t('sandbox.empty'))
              : list.map((sb) => h(SandboxRow, { key: sb.sandboxId, t, sb, onRefresh: refreshOne, onDestroy: destroyOne, onArchive: archiveOne, onRestore: restoreOne, onClear: clearOne, onConfig: (row) => setConfigTarget({ sandboxId: row.sandboxId }), onVnc: (id) => setVnc({ id, closing: false }), onFiles: (id) => setFiles({ id, closing: false }), onShell: (id) => setShell({ id, closing: false }), onCode: (id) => setCode({ id, closing: false }) })),
        ),
        // 遮罩：有任一浮层打开时显示，点击关闭最上层浮层
        (vnc || files || shell || code) && h('div', {
          style: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 'var(--dsh-dockkit-float-layer, 59)', background: 'transparent' },
          onClick: () => {
            if (code) { setCode((c) => c && { ...c, closing: true }); setTimeout(() => setCode(null), 280) }
            else if (shell) { setShell((s) => s && { ...s, closing: true }); setTimeout(() => setShell(null), 280) }
            else if (files) { setFiles((f) => f && { ...f, closing: true }); setTimeout(() => setFiles(null), 280) }
            else if (vnc) { setVnc((v) => v && { ...v, closing: true }); setTimeout(() => setVnc(null), 280) }
          },
        }),
        vnc && h(VncPanel, {
          t, sandboxId: vnc.id, closing: vnc.closing,
          onClose: () => {
            setVnc((v) => v && { ...v, closing: true })
            setTimeout(() => setVnc(null), 280)
          },
        }),
        files && h(FilesPanel, {
          t, sandboxId: files.id, closing: files.closing,
          onClose: () => {
            setFiles((f) => f && { ...f, closing: true })
            setTimeout(() => setFiles(null), 280)
          },
        }),
        shell && h(ShellPanel, {
          t, sandboxId: shell.id, closing: shell.closing,
          onClose: () => {
            setShell((s) => s && { ...s, closing: true })
            setTimeout(() => setShell(null), 280)
          },
        }),
        code && h(CodePanel, {
          t, sandboxId: code.id, closing: code.closing,
          onClose: () => {
            setCode((c) => c && { ...c, closing: true })
            setTimeout(() => setCode(null), 280)
          },
        }),
        configTarget && h(SandboxConfigEditor, {
          // 每个目标独立挂载/代次，切换目标时上一目标的迟到响应不会把明文写进新目标。
          key: configTarget.sandboxId, t, target: configTarget,
          onClose: () => setConfigTarget(null),
          onSaved: () => loadList(),
          onGone: (message) => { setErr(message); setConfigTarget(null); loadList() },
        }),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const alreadyRegistered = (slot, id) => {
          try {
            const list = ctx.slots.entries?.(slot)
            if (!Array.isArray(list)) return false
            return list.some((e) => { const o = e?.options ?? e; return o?.id === id || o?.key === id })
          } catch { return false }
        }

        let t = (key, params) => {
          let v = LOCALE_ZH[key] ?? key
          if (params) for (let i = 0; i < params.length; i++) v = v.replace('{' + i + '}', params[i])
          return v
        }
        try {
          ctx.effect(() => ctx.locale.register(NS, { zh: LOCALE_ZH, en: LOCALE_EN }), 'xbox-sandbox: locale')
          const bound = ctx.locale.bind(NS)
          t = (key, params) => { const v = bound(key, params); return v === key ? (LOCALE_ZH[key] ?? key) : v }
        } catch { /* 无 locale 服务用本地中文 */ }

        if (!alreadyRegistered('sidebar.panellist', MAIN_PANEL_ID)) {
          ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
            name: 'sidebar.panellist',
            id: MAIN_PANEL_ID,
            order: 30,
            label: () => t('title'),
          }, PanelIcon)), 'xbox-sandbox: sidebar icon')
        }

        if (!alreadyRegistered('main', MAIN_PANEL_ID)) {
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main',
            key: MAIN_PANEL_ID,
            inject: () => ({ t }),
          }, XboxPanel)), 'xbox-sandbox: main page')
        }
      },
    }
  },
})
