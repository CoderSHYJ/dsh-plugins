window.__ModuleLoader__.load({
  id: '@shyj/xbox-sandbox',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React

    const LOCALE_ZH = {
      title: 'Xbox 沙箱',
      'config.title': '认证配置',
      'config.token': 'Token',
      'config.id': 'ID',
      'config.pin': 'PIN',
      'config.env': '环境',
      'config.save': '保存',
      'config.cancel': '取消',
      'config.edit': '编辑',
      'config.masked': '已配置（token 掩码）',
      'config.empty': '未配置',
      'sandbox.create': '新建沙箱',
      'sandbox.creating': '创建中…',
      'sandbox.refresh': '刷新',
      'sandbox.destroy': '销毁',
      'sandbox.archive': '归档',
      'sandbox.restore': '恢复',
      'sandbox.clear': '清除',
      'sandbox.clearHint': '强制释放',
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
      'error.config': '请先在上方配置认证信息',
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
      'config.namePlaceholder': '给这套配置起个名，比如「测试·我的pin」',
      'config.add': '新增',
      'config.isDefault': '默认',
      'config.setDefault': '设为默认',
      'config.remove': '删除这套配置',
      'sandbox.profile': '配置',
      'sandbox.profileUnknown': '配置已删除',
      'sandbox.destroying': '销毁中…',
      'sandbox.refreshing': '刷新中…',
    }
    const LOCALE_EN = {
      title: 'Xbox sandbox',
      'config.title': 'Auth config',
      'config.token': 'Token',
      'config.id': 'ID',
      'config.pin': 'PIN',
      'config.env': 'Environment',
      'config.save': 'Save',
      'config.cancel': 'Cancel',
      'config.edit': 'Edit',
      'config.masked': 'Configured (token masked)',
      'config.empty': 'Not configured',
      'sandbox.create': 'New sandbox',
      'sandbox.creating': 'Creating…',
      'sandbox.refresh': 'Refresh',
      'sandbox.destroy': 'Destroy',
      'sandbox.archive': 'Archive',
      'sandbox.restore': 'Restore',
      'sandbox.clear': 'Clear',
      'sandbox.clearHint': 'Force clear',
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
      'error.config': 'Please configure auth above first',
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
      'config.remove': 'Delete this profile',
      'sandbox.profile': 'Profile',
      'sandbox.profileUnknown': 'Profile deleted',
      'sandbox.destroying': 'Destroying…',
      'sandbox.refreshing': 'Refreshing…',
    }

    const TAB_KIND = 'xbox-sandbox'
    const TAB_TYPE_ID = '@shyj/xbox-sandbox'
    const MAIN_PANEL_ID = 'xbox-sandbox'
    const NS = 'xbox-sandbox'

    // 宿主主题变量，深浅色自动跟随
    const C = {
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
      if (!data?.ok) throw new Error(data?.message || `HTTP ${res.status}`)
      return data
    }

    // ── 侧栏图标（SVG，简单方块代表沙箱） ──────────────────
    function PanelIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true },
        h('rect', { x: 2, y: 2, width: 12, height: 12, rx: 2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }),
        h('rect', { x: 5, y: 5, width: 6, height: 6, rx: 1, fill: 'currentColor', opacity: 0.5 }),
      )
    }

    // ── 配置区 ────────────────────────────────────────────
    // ── 配置区：多套认证配置，沙箱各自归属 ────────────────
    function ConfigSection({ t, onSaved }) {
      const [store, setStore] = useState(null)   // { profiles, defaultId }
      const [editing, setEditing] = useState(null) // 正在编辑的 profile 副本，null = 列表
      const [saving, setSaving] = useState(false)
      const [err, setErr] = useState('')

      const load = async () => {
        try {
          const d = await postJson('/config')
          setStore({ profiles: d.profiles ?? [], defaultId: d.defaultId ?? '' })
        } catch (e) { setErr(e.message) }
      }
      useEffect(() => { load() }, [])

      const act = async (payload) => {
        setSaving(true); setErr('')
        try {
          const d = await postJson('/config', payload)
          setStore({ profiles: d.profiles ?? [], defaultId: d.defaultId ?? '' })
          onSaved && onSaved()
          return true
        } catch (e) { setErr(e.message); return false } finally { setSaving(false) }
      }

      const envs = ['test', 'preview', 'production']
      // 标题行：左边标题，右边「新增」——不再单独占一行按钮
      const titleRow = (right) => h('div', {
        style: { display: 'flex', alignItems: 'center', gap: 8, padding: '20px 20px 10px' },
      },
        h('div', { style: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: 'var(--dsw-alias-label-primary)', lineHeight: '22px' } }, t('config.title')),
        right || null,
      )
      // 三项并排：标签在上、值在下，横向铺满不浪费宽度
      const field = (label, value, mono) => h('div', {
        style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 },
      },
        h('span', { style: { fontSize: 10, color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap' } }, label),
        h('span', {
          style: {
            fontSize: 12, color: 'var(--dsw-alias-label-secondary)',
            fontFamily: mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'inherit',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          },
          title: value || '',
        }, value || '—'),
      )

      if (!store) return h('div', { style: { padding: '20px', color: C.sub, fontSize: 13 } }, err || '…')

      // 编辑态 / 新建态
      if (editing) {
        const isNew = !editing.profileId
        const envVal = editing.env || 'test'
        // 编辑用的字段：标签在上、输入框在下，横向铺满
        const editField = (label, val, onChange, ph, mono) => h('div', {
          style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 },
        },
          h('span', { style: { fontSize: 10, color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap' } }, label),
          h('input', {
            style: {
              width: '100%', minWidth: 0, boxSizing: 'border-box', border: 'none', background: 'transparent',
              color: 'var(--dsw-alias-label-secondary)', font: 'inherit', fontSize: 12,
              outline: 'none', padding: 0,
              fontFamily: mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'inherit',
            },
            value: val || '', placeholder: ph || '', onChange,
          }),
        )
        const envSelect = h('select', {
          style: {
            background: 'transparent', border: 'none', outline: 'none', cursor: 'pointer',
            color: 'var(--dsw-alias-label-secondary)', font: 'inherit', fontSize: 12, padding: 0,
          },
          value: envVal,
          onChange: (e) => setEditing((x) => ({ ...x, env: e.target.value })),
        }, ...envs.map((e) => h('option', { key: e, value: e }, t('env.' + e))))

        return h('div', { style: { borderBottom: `1px solid ${C.border1}` } },
          titleRow(),
          h('div', { style: { padding: '0 20px 16px', display: 'flex', flexDirection: 'column', gap: 8 } },
            h('div', { style: { ...S.card, padding: '10px 12px', borderColor: 'var(--dsw-alias-state-warn-secondary)' } },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 } },
                h('span', { style: { ...S.badge(S.envBadge(envVal)), flexShrink: 0, fontSize: 10, padding: '1px 6px' } }, t('env.' + envVal)),
                h('input', {
                  style: {
                    flex: 1, minWidth: 0, border: 'none', background: 'transparent', outline: 'none',
                    color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 13, fontWeight: 600, padding: 0,
                  },
                  value: editing.name || '', placeholder: t('config.namePlaceholder'),
                  onChange: (e) => setEditing((x) => ({ ...x, name: e.target.value })),
                }),
              ),
              h('div', { style: { marginBottom: 8 } },
                h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8 } },
                  h('span', { style: { flexShrink: 0, fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, t('config.env')),
                  h('span', { style: { flex: 1 } }),
                  envSelect,
                ),
              ),
              h('div', { style: { display: 'flex', gap: 8 } },
                editField(t('config.pin'), editing.pin, (e) => setEditing((x) => ({ ...x, pin: e.target.value })), isNew ? t('config.pin') : '', true),
                editField(t('config.id'), editing.id, (e) => setEditing((x) => ({ ...x, id: e.target.value })), isNew ? t('config.id') : '', true),
                editField(t('config.token'), editing.token, (e) => setEditing((x) => ({ ...x, token: e.target.value })), isNew ? t('config.token') : '留空不修改', true),
              ),
            ),
            err ? h('div', { style: { fontSize: 12, color: C.err } }, err) : null,
            h('div', { style: { display: 'flex', gap: 8 } },
              h('button', {
                style: { ...S.btnPrimary, padding: '5px 14px', fontSize: 12 }, disabled: saving,
                onClick: async () => {
                  const ok = await act({ op: 'save', profile: editing })
                  if (ok) setEditing(null)
                },
              }, saving ? '…' : t('config.save')),
              h('button', { style: { ...S.btnGhost, padding: '5px 12px', fontSize: 12 }, onClick: () => { setEditing(null); setErr('') } }, t('config.cancel')),
            ),
          ),
        )
      }

      // 列表态
      return h('div', { style: { borderBottom: `1px solid ${C.border1}` } },
        titleRow(h('button', {
          style: { ...S.btnGhost, padding: '3px 10px', fontSize: 12, flexShrink: 0 },
          onClick: () => setEditing({ env: 'test', name: '', token: '', id: '', pin: '' }),
        }, '+ ' + t('config.add'))),
        h('div', { style: { padding: '0 20px 16px', display: 'flex', flexDirection: 'column', gap: 8 } },
          store.profiles.length === 0
            ? h('div', { style: { ...S.card, color: C.sub, fontSize: 12 } }, t('config.empty'))
            : store.profiles.map((p) => {
              const isDefault = p.profileId === store.defaultId
              return h('div', {
                key: p.profileId,
                style: {
                  ...S.card, padding: '10px 12px',
                  borderColor: isDefault ? 'var(--dsw-alias-state-warn-secondary)' : undefined,
                },
              },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, minWidth: 0 } },
                  h('span', { style: { ...S.badge(S.envBadge(p.env)), flexShrink: 0, fontSize: 10, padding: '1px 6px' } }, t('env.' + p.env)),
                  h('span', {
                    style: {
                      flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600,
                      color: 'var(--dsw-alias-label-primary)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    },
                  }, p.name),
                  isDefault
                    ? h('span', {
                      style: {
                        flexShrink: 0, fontSize: 10, lineHeight: '15px', padding: '0 6px', borderRadius: 3,
                        color: 'var(--dsw-alias-state-warn-primary)',
                        background: 'var(--dsw-alias-state-warn-tertiary)',
                        border: '1px solid var(--dsw-alias-state-warn-secondary)',
                        whiteSpace: 'nowrap',
                      },
                    }, t('config.isDefault'))
                    : null,
                  isDefault ? null : h(TipBtn, { tip: t('config.setDefault'), onClick: () => act({ op: 'default', id: p.profileId }) },
                    h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': true },
                      h('path', { d: 'M8 2l1.8 3.8 4.2.6-3 3 .7 4.2L8 11.6 4.3 13.6 5 9.4l-3-3 4.2-.6z', stroke: 'currentColor', 'stroke-width': 1.1, fill: 'none', 'stroke-linejoin': 'round' }),
                    )),
                  h(TipBtn, { tip: t('config.edit'), onClick: () => setEditing({ ...p }) },
                    h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': true },
                      h('path', { d: 'M11.5 2.5l2 2L5 13l-2.5.5.5-2.5z', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linejoin': 'round', fill: 'none' }),
                    )),
                  store.profiles.length > 1 ? h(TipBtn, { tip: t('config.remove'), danger: true, onClick: () => act({ op: 'delete', id: p.profileId }) },
                    h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': true },
                      h('path', { d: 'M3 4h10M6.5 4V2.8h3V4M4.5 4l.6 8.2h5.8L11.5 4', stroke: 'currentColor', 'stroke-width': 1.2, fill: 'none', 'stroke-linejoin': 'round' }),
                    )) : null,
                ),
                h('div', { style: { display: 'flex', gap: 8 } },
                  field(t('config.pin'), p.pin, true),
                  field(t('config.id'), p.id, true),
                  field(t('config.token'), p.token, true),
                ),
              )
            }),
          err ? h('div', { style: { fontSize: 12, color: C.err } }, err) : null,
        ),
      )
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

    function SandboxRow({ t, sb, onRefresh, onDestroy, onArchive, onRestore, onClear, onVnc, onFiles, onShell, onCode }) {
      const [busy, setBusy] = useState('')
      const [, setTick] = useState(0)  // 60s 刷新相对时长
      useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id) }, [])
      const sc = statusColor(sb.status)
      const terminal = sb.status === 'COMPLETED' || sb.status === 'FAILED'

      const doRefresh = async () => { setBusy('refresh'); try { await onRefresh(sb.sandboxId) } finally { setBusy('') } }
      const doDestroy = async () => { setBusy('destroy'); try { await onDestroy(sb.sandboxId) } finally { setBusy('') } }
      const doArchive = async () => { setBusy('archive'); try { await onArchive(sb.sandboxId) } finally { setBusy('') } }
      const doRestore = async () => { setBusy('restore'); try { await onRestore(sb.sandboxId) } finally { setBusy('') } }
      const doClear = async () => { setBusy('clear'); try { await onClear(sb.sandboxId) } finally { setBusy('') } }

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
              // 归属配置：一眼看出这个沙箱是哪个身份建的
              h('span', {
                style: {
                  flexShrink: 0, fontSize: 10, lineHeight: '14px', padding: '0 5px', borderRadius: 3,
                  color: sb.profileName ? '#1d4ed8' : C.sub,
                  background: sb.profileName ? '#eff6ff' : 'transparent',
                  border: `1px solid ${sb.profileName ? '#bfdbfe' : C.border1}`,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140,
                },
                title: sb.profileName ? `${t('sandbox.profile')}：${sb.profileName}` : t('sandbox.profileUnknown'),
              }, sb.profileName || t('sandbox.profileUnknown')),
              timeTip && h('span', { style: { fontSize: 10, color: C.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, timeTip),
            ),
          ),
          relText && h('span', { style: { fontSize: 11, color: C.sub, flexShrink: 0 } }, relText),
          // 操作图标组（与 ID 同行，靠右）
          h('div', { style: { display: 'flex', gap: 2, alignItems: 'center', flexShrink: 0 } },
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
      const [cfgKey, setCfgKey] = useState(0)  // 配置保存后刷新
      const [vnc, setVnc] = useState(null)  // { id, closing } | null
      const [files, setFiles] = useState(null)  // { id, closing } | null
      const [shell, setShell] = useState(null)  // { id, closing } | null
      const [code, setCode] = useState(null)  // { id, closing } | null
      const timers = useRef({})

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
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          const st = d.sandbox?.status
          if (st !== 'PENDING' && st !== 'PAUSED') {
            clearInterval(timers.current[sid]); delete timers.current[sid]
          }
        } catch { /* 轮询失败静默 */ }
      }

      useEffect(() => { loadList(); return () => { Object.values(timers.current).forEach(clearInterval); timers.current = {} } }, [cfgKey])

      const create = async () => {
        setCreating(true); setErr('')
        try {
          const d = await postJson('/create')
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
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          clearInterval(timers.current[sid]); delete timers.current[sid]
        } catch (e) { setErr(e.message) }
      }
      const archiveOne = async (sid) => {
        try {
          const d = await postJson('/archive', { sandboxId: sid })
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          clearInterval(timers.current[sid]); delete timers.current[sid]
        } catch (e) { setErr(e.message) }
      }
      const restoreOne = async (sid) => {
        try {
          const d = await postJson('/restore', { sandboxId: sid })
          setList((prev) => (prev || []).map((s) => s.sandboxId === sid ? d.sandbox : s))
          // restore 是异步受理，启动轮询到 RUNNING
          if (!timers.current[sid]) {
            timers.current[sid] = setInterval(() => pollOnce(sid), 3000)
          }
        } catch (e) { setErr(e.message) }
      }
      const clearOne = async (sid) => {
        try {
          await postJson('/clear', { sandboxId: sid })
          setList((prev) => (prev || []).filter((s) => s.sandboxId !== sid))
        } catch (e) { setErr(e.message) }
      }

      return h('div', { style: { height: '100%', display: 'flex', flexDirection: 'column', background: C.bg1 } },
        h(ConfigSection, { t, onSaved: () => setCfgKey((k) => k + 1) }),
        // 沙箱列表区
        h('div', { style: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' } },
          // 列表头：标题左 + 创建按钮右
          h('div', { style: { padding: '10px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${C.border1}` } },
            h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 } }, t('sandbox.list')),
            h('button', { style: S.btnPrimary, disabled: creating, onClick: create },
              creating ? t('sandbox.creating') : '+ ' + t('sandbox.create')),
          ),
          err && h('div', { style: { padding: '8px 20px', fontSize: 12, color: C.err } }, err),
          list === null
            ? h('div', { style: { padding: '14px 20px', color: C.sub, fontSize: 13 } }, '…')
            : list.length === 0
              ? h('div', { style: { padding: '32px 20px', color: C.sub, fontSize: 13, textAlign: 'center' } }, t('sandbox.empty'))
              : list.map((sb) => h(SandboxRow, { key: sb.sandboxId, t, sb, onRefresh: refreshOne, onDestroy: destroyOne, onArchive: archiveOne, onRestore: restoreOne, onClear: clearOne, onVnc: (id) => setVnc({ id, closing: false }), onFiles: (id) => setFiles({ id, closing: false }), onShell: (id) => setShell({ id, closing: false }), onCode: (id) => setCode({ id, closing: false }) })),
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
