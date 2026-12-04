window.__ModuleLoader__.load({
  id: 'dsh-stepplan-credits',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React
    const NS = 'stepplanCredits'
    const REFRESH_COOLDOWN_MS = 5000

    const zh = {
      'meta.title': 'Step Plan Credits',
      'meta.description': '在侧边栏下方只读展示阶跃星辰 Step Plan 套餐余量、额度进度、到期时间与北京时间峰谷扣减状态。',
      'card.label': 'Step Plan 套餐余量',
      'action.minimize': '最小化卡片',
      'action.expand': '展开卡片',
      'action.settings': '设置 API Key',
      'settings.title': 'Step Plan 设置',
      'settings.key': 'API Key',
      'settings.placeholder': '输入 Step Plan API Key',
      'settings.configured': '已配置 Key',
      'settings.notConfigured': '尚未配置 Key',
      'settings.save': '保存并刷新',
      'settings.saving': '保存中',
      'settings.cancel': '取消',
      'settings.clear': '清除已保存 Key',
      'settings.saved': 'Key 已保存并刷新。',
      'settings.cleared': '已清除保存的 Key。',
      'settings.secure': 'Key 仅保存在 DSH 凭据服务中，不会发送到浏览器。',
      'mini.percent': '{percent}% 已用',
      'brand.subtitle': '阶跃星辰',
      'state.known': '已订阅',
      'state.active': '生效中',
      'state.expired': '已到期',
      'state.inactive': '未生效',
      'state.pending': '待生效',
      'state.unknown': '状态未知',
      'remaining': '剩余 Credits',
      'usedOf': '已用 {used} / {total}',
      'reset': '重置',
      'expires': '到期',
      'noReset': '不重置',
      'noExpiry': '未提供',
      'updated': '更新 {time}',
      'neverUpdated': '尚未更新',
      'unavailable': '暂无数据',
      'refresh': '刷新',
      'refreshing': '刷新中',
      'cooldown': '{seconds}s',
      'peak.2x': '当前 2x 扣减',
      'peak.1x': '当前 1x 扣减',
      'peak.detail': '北京时间工作日 09:00–12:00、14:00–18:00 为高峰，按 2x 扣减；其余时间为 1x。法定节假日与调休按内置日历判断。',
      'peak.estimated': '该年份的法定节假日安排尚未内置，当前按周一至周五估算；可在配置中补充 extraHolidays 和 extraWorkdays。',
      'peak.holiday': '北京时间 {date} 为{name}，按 1x 扣减。',
      'loading': '正在读取套餐余量…',
      'error.missing_key': '未配置 API Key。请设置 apiKey 或宿主环境变量 STEP_API_KEY。',
      'error.unauthorized': 'API Key 无效或已失效（401），请检查配置。',
      'error.timeout': '请求官方接口超时，稍后会自动重试。',
      'error.network_error': '无法连接阶跃官方接口，请检查网络。',
      'error.rate_limited': '官方接口限流，稍后会自动重试。',
      'error.http_error': '官方接口返回异常，稍后会自动重试。',
      'error.invalid_response': '官方接口返回了无法识别的数据。',
      'error.credential_error': '无法读取 DSH 凭据服务，稍后会自动重试。',
      'error.transport': '无法连接 DSH 本地查询接口。',
      'error.detail': '详情：{detail}',
      'stale': '当前显示上次成功获取的数据。',
      'quota.blocked': '套餐当前不允许调用：{reason}',
      'rail.label': 'Step Plan，剩余 {remaining} Credits',
    }
    const en = {
      'meta.title': 'Step Plan Credits',
      'meta.description': 'Read-only Step Plan credits, quota progress, expiry, and Beijing peak/off-peak status in the DSH sidebar.',
      'card.label': 'Step Plan credits',
      'action.minimize': 'Minimize card',
      'action.expand': 'Expand card',
      'action.settings': 'API key settings',
      'settings.title': 'Step Plan settings',
      'settings.key': 'API key',
      'settings.placeholder': 'Enter Step Plan API key',
      'settings.configured': 'Key configured',
      'settings.notConfigured': 'No key configured',
      'settings.save': 'Save and refresh',
      'settings.saving': 'Saving',
      'settings.cancel': 'Cancel',
      'settings.clear': 'Clear saved key',
      'settings.saved': 'Key saved and refreshed.',
      'settings.cleared': 'Saved key cleared.',
      'settings.secure': 'The key stays in the DSH credential service and is never sent to the browser.',
      'mini.percent': '{percent}% used',
      'brand.subtitle': 'StepFun',
      'state.known': 'Subscribed',
      'state.active': 'Active',
      'state.expired': 'Expired',
      'state.inactive': 'Inactive',
      'state.pending': 'Pending',
      'state.unknown': 'Unknown',
      'remaining': 'Credits remaining',
      'usedOf': '{used} / {total} used',
      'reset': 'Resets',
      'expires': 'Expires',
      'noReset': 'No reset',
      'noExpiry': 'Not provided',
      'updated': 'Updated {time}',
      'neverUpdated': 'Not updated yet',
      'unavailable': 'No data yet',
      'refresh': 'Refresh',
      'refreshing': 'Refreshing',
      'cooldown': '{seconds}s',
      'peak.2x': 'Current 2x deduction',
      'peak.1x': 'Current 1x deduction',
      'peak.detail': 'Beijing time weekdays 09:00–12:00 and 14:00–18:00 are peak (2x); all other times are off-peak (1x). Statutory holidays and adjusted workdays use the bundled calendar.',
      'peak.estimated': 'The statutory holiday schedule for this year is not bundled; weekdays are estimated. Add extraHolidays and extraWorkdays in the plugin configuration.',
      'peak.holiday': '{date} in Beijing time is {name}; off-peak (1x).',
      'loading': 'Reading plan credits…',
      'error.missing_key': 'No API key. Set apiKey or the STEP_API_KEY Host environment variable.',
      'error.unauthorized': 'The API key was rejected (401). Check the plugin configuration.',
      'error.timeout': 'The official API timed out. The next poll will retry.',
      'error.network_error': 'Cannot reach the official StepFun API. Check your network.',
      'error.rate_limited': 'The official API is rate limited. The next poll will retry.',
      'error.http_error': 'The official API returned an error. The next poll will retry.',
      'error.invalid_response': 'The official API returned an unrecognized response.',
      'error.credential_error': 'Could not read the DSH credential service. The next poll will retry.',
      'error.transport': 'Cannot reach the local DSH query endpoint.',
      'error.detail': 'Details: {detail}',
      'stale': 'Showing the last successful reading.',
      'quota.blocked': 'Calls are currently blocked: {reason}',
      'rail.label': 'Step Plan, {remaining} Credits remaining',
    }

    const STYLES = `
div:has(> [data-slot='sidebar.footer.action']):has([data-stepplan-credits-card]){flex-direction:column;align-items:stretch}
.spc-card{box-sizing:border-box;width:100%;min-width:0;margin:0 0 6px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.4;container-type:inline-size}
.spc-card *{box-sizing:border-box}
.spc-head{display:flex;align-items:center;gap:7px;min-width:0}
.spc-logo{flex:none;width:20px;height:20px;color:var(--dsw-alias-brand-primary)}
.spc-title{min-width:0;flex:1;font-size:13px;font-weight:600;letter-spacing:.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.spc-subtitle{display:block;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:400;line-height:1.2}
.spc-state{flex:none;max-width:42%;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.spc-plan{min-width:0;margin:7px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.spc-peak{display:flex;align-items:center;gap:5px;width:100%;margin-top:8px;padding:4px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;text-align:left;cursor:help}
.spc-peak[data-peak="true"]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1));color:var(--dsw-alias-state-warn-primary)}
.spc-peak-dot{flex:none;width:5px;height:5px;border-radius:50%;background:currentColor}
.spc-remaining{display:flex;align-items:baseline;gap:5px;margin-top:8px;min-width:0}
.spc-value{font-size:21px;font-weight:650;line-height:1.15;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.spc-unit{color:var(--dsw-alias-label-secondary);font-size:10px}
.spc-progress{height:5px;margin-top:7px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}
.spc-progress-fill{height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);transition:width .25s ease}
.spc-progress-labels{display:flex;justify-content:space-between;gap:8px;margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums}
.spc-meta{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 8px;margin:8px 0 0;font-size:11px}
.spc-meta dt{margin:0;color:var(--dsw-alias-label-secondary)}
.spc-meta dd{min-width:0;margin:0;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.spc-error{margin:8px 0 0;padding:6px 7px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary);font-size:11px;overflow-wrap:anywhere}
.spc-error-detail{margin-top:3px;opacity:.8;font-size:10px}
.spc-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding-top:7px;border-top:1px solid var(--dsw-alias-border-l1)}
.spc-updated{min-width:0;color:var(--dsw-alias-label-secondary);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.spc-refresh{flex:none;min-width:52px;min-height:26px;padding:3px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;cursor:pointer}
.spc-refresh:hover:not(:disabled){background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l2)}
.spc-refresh:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.spc-refresh:disabled{color:var(--dsw-alias-label-secondary);opacity:.65;cursor:default}
.spc-loading{padding:5px 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.spc-rail{display:flex;align-items:center;justify-content:center;width:36px;height:36px;margin:0 auto 6px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary);cursor:pointer}
.spc-rail:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.spc-rail[data-status="missing_key"],.spc-rail[data-status="unauthorized"],.spc-rail[data-status="transport"]{color:var(--dsw-alias-state-error-primary)}
.spc-rail[data-status="timeout"],.spc-rail[data-status="network_error"],.spc-rail[data-status="rate_limited"]{color:var(--dsw-alias-state-warn-primary)}
.spc-rail .spc-logo{color:inherit}
.spc-actions{flex:none;display:flex;align-items:center;gap:2px}
.spc-icon-button{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.spc-icon-button:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.spc-icon-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.spc-mini{padding:7px 9px;margin-bottom:6px}
.spc-mini-row{display:flex;align-items:center;gap:7px;min-width:0}
.spc-mini-percent{flex:1;min-width:0;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.spc-mini-peak{flex:none;width:auto;margin:0;padding:2px 5px;font-size:10px}
.spc-mini .spc-progress{margin-top:5px;height:4px}
.spc-settings{margin-top:8px;padding:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-2)}
.spc-settings-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;font-size:11px;font-weight:600}
.spc-settings-state{color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:400}
.spc-settings-label{display:block;color:var(--dsw-alias-label-secondary);font-size:10px}
.spc-input{display:block;width:100%;margin-top:4px;padding:6px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:5px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.spc-input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.spc-input::placeholder{color:var(--dsw-alias-label-secondary)}
.spc-settings-help{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.4}
.spc-settings-message{margin:6px 0 0;color:var(--dsw-alias-state-error-primary);font-size:10px;overflow-wrap:anywhere}
.spc-settings-actions{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin-top:8px}
.spc-link-button{min-height:26px;padding:3px 4px;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10px;cursor:pointer}
.spc-link-button:hover:not(:disabled){color:var(--dsw-alias-state-error-primary)}
.spc-link-button:disabled{opacity:.5;cursor:default}
@container (max-width:210px){.spc-value{font-size:19px}.spc-card{padding:9px}.spc-state{max-width:38%}}
@media (prefers-reduced-motion:reduce){.spc-progress-fill{transition:none}}
`

    function translate(t, key, params = {}) {
      const template = t(key)
      return template.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? `{${name}}`))
    }

    function Logo() {
      return h('svg', { className: 'spc-logo', viewBox: '0 0 36 36', width: 20, height: 20, preserveAspectRatio: 'xMidYMid meet', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M6 27h6.5v-6.5H19V14h6.5V7.5H29v19.5H6Z', fill: 'currentColor' }))
    }

    function compactCredits(value) {
      if (value === null || value === undefined || value === '') return '—'
      let amount
      try { amount = BigInt(value) } catch { return '—' }
      const units = [[1_000_000_000_000n, 'T'], [1_000_000_000n, 'B'], [1_000_000n, 'M'], [1_000n, 'K']]
      for (const [divisor, suffix] of units) {
        if (amount >= divisor) {
          const whole = amount / divisor
          const fraction = ((amount % divisor) * 100n) / divisor
          return `${whole}.${fraction.toString().padStart(2, '0')}${suffix}`
        }
      }
      return amount.toString()
    }

    function exactCredits(value) {
      if (value === null || value === undefined || value === '') return '—'
      try { return new Intl.NumberFormat('en-US').format(BigInt(value)) } catch { return '—' }
    }

    function formatTime(iso, locale) {
      if (!iso) return null
      const date = new Date(iso)
      if (!Number.isFinite(date.getTime())) return null
      return new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }).format(date)
    }

    function formatDate(iso, locale) {
      if (!iso) return null
      const date = new Date(iso)
      if (!Number.isFinite(date.getTime())) return null
      return new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).format(date)
    }

    async function call(operation, payload, signal) {
      const response = await fetch(`api/stepplan-credits?op=${encodeURIComponent(operation)}`, {
        method: operation === 'get' ? 'GET' : 'POST',
        headers: payload ? { 'content-type': 'application/json' } : undefined,
        body: payload ? JSON.stringify(payload) : undefined,
        cache: 'no-store',
        signal,
      })
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 160)
        throw new Error(`HTTP ${response.status}${detail ? `: ${detail}` : ''}`)
      }
      return { ok: true, value: await response.json() }
    }

    function stateLabel(t, state) {
      const key = `state.${['known', 'active', 'expired', 'inactive', 'pending', 'unknown'].includes(state) ? state : 'unknown'}`
      return t(key)
    }

    function errorLabel(t, status) {
      const key = `error.${['missing_key', 'unauthorized', 'timeout', 'network_error', 'rate_limited', 'http_error', 'invalid_response', 'credential_error'].includes(status) ? status : 'transport'}`
      return t(key)
    }

    function CardAction({ label, onClick, children }) {
      return h('button', { type: 'button', className: 'spc-icon-button', onClick, title: label, 'aria-label': label }, children)
    }

    function MinimizeIcon({ expand }) {
      return h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, fill: 'none', 'aria-hidden': true },
        h('path', { d: expand ? 'M3 6h10M3 10h10' : 'M3 8h10', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }))
    }

    function SettingsIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M6.2 2h3.6l.5 2 1.7 1 2-.5 1.8 3.1-1.5 1.5v1.8l1.5 1.5-1.8 3.1-2-.5-1.7 1-.5 2H6.2l-.5-2-1.7-1-2 .5L.2 12l1.5-1.5V8.7L.2 7.2 2 4.1l2 .5 1.7-1 .5-2Z', stroke: 'currentColor', strokeWidth: 1.1, strokeLinejoin: 'round', transform: 'translate(1 0) scale(.92)' }),
        h('circle', { cx: 8, cy: 8, r: 2.2, stroke: 'currentColor', strokeWidth: 1.1 }))
    }

    function CreditsCard({ wide, t, toggleSidebar }) {
      const locale = document.documentElement.lang.startsWith('zh') ? 'zh-CN' : 'en-US'
      const [snapshot, setSnapshot] = useState(null)
      const [transportError, setTransportError] = useState(false)
      const [transportDetail, setTransportDetail] = useState('')
      const [refreshing, setRefreshing] = useState(false)
      const [cooldown, setCooldown] = useState(0)
      const [minimized, setMinimized] = useState(() => {
        try { return sessionStorage.getItem('dsh-stepplan-credits-minimized') === '1' } catch { return false }
      })
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [keyInput, setKeyInput] = useState('')
      const [settingsBusy, setSettingsBusy] = useState(false)
      const [settingsMessage, setSettingsMessage] = useState('')
      const [keyConfigured, setKeyConfigured] = useState(false)
      const mounted = useRef(true)
      const cooldownUntil = useRef(0)
      const requestController = useRef(null)
      const requestId = useRef(0)
      const manualPending = useRef(false)
      const settingsPending = useRef(false)
      const pollDelay = useRef(15_000)

      const load = useCallback(async (manual = false) => {
        if (manual) {
          if (Date.now() < cooldownUntil.current) return
          cooldownUntil.current = Date.now() + REFRESH_COOLDOWN_MS
          manualPending.current = true
          setCooldown(5)
        } else if (manualPending.current || settingsPending.current) {
          return
        }
        const id = ++requestId.current
        const abort = new AbortController()
        requestController.current = abort
        const timeout = setTimeout(() => abort.abort(), 12_000)
        setRefreshing(true)
        try {
          const result = await call(manual ? 'refresh' : 'get', null, abort.signal)
          if (!mounted.current || id !== requestId.current) return
          if (!result?.ok) throw new Error(result?.error?.message ?? 'DSH query failed')
          const body = result.value
          if ((body?.schemaVersion ?? body?.data?.schemaVersion) !== 1 || typeof body?.status !== 'string') throw new Error('Invalid local query response')
          pollDelay.current = Math.min(60_000, Math.max(5_000, (body.pollIntervalSec ?? 15) * 1000))
          setSnapshot(body)
          setKeyConfigured(body.configured === true)
          setTransportError(false)
          setTransportDetail('')
        } catch (error) {
          if (mounted.current && id === requestId.current) {
            setTransportError(true)
            setTransportDetail(error instanceof Error ? error.message.slice(0, 160) : String(error))
          }
        } finally {
          clearTimeout(timeout)
          if (mounted.current && id === requestId.current) setRefreshing(false)
          if (manual) manualPending.current = false
          if (requestController.current === abort) requestController.current = null
        }
      }, [])

      useEffect(() => {
        mounted.current = true
        void load()
        let timer
        let stopped = false
        const schedule = () => {
          if (stopped) return
          timer = setTimeout(async () => {
            if (document.visibilityState === 'visible') await load()
            schedule()
          }, pollDelay.current)
        }
        schedule()
        const onVisible = () => { if (document.visibilityState === 'visible') void load() }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          stopped = true
          mounted.current = false
          clearTimeout(timer)
          requestController.current?.abort()
          document.removeEventListener('visibilitychange', onVisible)
        }
        // The polling loop reads the latest delay from a ref; load is stable.
      }, [load])

      useEffect(() => {
        try { sessionStorage.setItem('dsh-stepplan-credits-minimized', minimized ? '1' : '0') } catch { /* storage is optional */ }
      }, [minimized])

      useEffect(() => {
        if (cooldownUntil.current <= Date.now()) return
        const timer = setInterval(() => {
          const remaining = Math.max(0, Math.ceil((cooldownUntil.current - Date.now()) / 1000))
          setCooldown(remaining)
          if (remaining === 0) clearInterval(timer)
        }, 250)
        return () => clearInterval(timer)
      }, [cooldown > 0])

      const openSettings = async () => {
        if (minimized) setMinimized(false)
        const next = !settingsOpen
        setSettingsOpen(next)
        setSettingsMessage('')
        if (!next) return
        setSettingsBusy(true)
        try {
          const result = await call('settings', null)
          if (!result?.ok) throw new Error(result?.error?.message ?? 'Settings failed')
          setKeyConfigured(result.value.configured === true)
        } catch (error) {
          setSettingsMessage(error instanceof Error ? error.message : String(error))
        } finally {
          if (mounted.current) setSettingsBusy(false)
        }
      }

      const saveKey = async () => {
        if (!keyInput.trim() || settingsBusy) return
        requestId.current += 1
        requestController.current?.abort()
        settingsPending.current = true
        setSettingsBusy(true)
        setSettingsMessage('')
        try {
          const result = await call('saveKey', { apiKey: keyInput })
          if (!result?.ok) throw new Error(result?.error?.message ?? 'Save failed')
          pollDelay.current = Math.min(60_000, Math.max(5_000, (result.value.pollIntervalSec ?? 15) * 1000))
          setSnapshot(result.value)
          setKeyConfigured(result.value.configured === true)
          setTransportError(false)
          setTransportDetail('')
          setRefreshing(false)
          setKeyInput('')
          setSettingsOpen(false)
          cooldownUntil.current = Date.now() + REFRESH_COOLDOWN_MS
          setCooldown(5)
        } catch (error) {
          setSettingsMessage(error instanceof Error ? error.message : String(error))
        } finally {
          settingsPending.current = false
          if (mounted.current) setSettingsBusy(false)
        }
      }

      const clearKey = async () => {
        if (settingsBusy) return
        requestId.current += 1
        requestController.current?.abort()
        settingsPending.current = true
        setSettingsBusy(true)
        setSettingsMessage('')
        try {
          const result = await call('clearKey', null)
          if (!result?.ok) throw new Error(result?.error?.message ?? 'Clear failed')
          setSnapshot(result.value)
          setKeyConfigured(result.value.configured === true)
          setTransportError(false)
          setTransportDetail('')
          setRefreshing(false)
          setKeyInput('')
          setSettingsMessage(translate(t, 'settings.cleared'))
        } catch (error) {
          setSettingsMessage(error instanceof Error ? error.message : String(error))
        } finally {
          settingsPending.current = false
          if (mounted.current) setSettingsBusy(false)
        }
      }

      const data = snapshot?.data ?? snapshot
      const quota = data?.quota ?? null
      const plan = data?.plan ?? null
      const status = transportError ? 'transport' : snapshot?.status ?? 'loading'
      const peak = snapshot?.peak
      const usedPercent = quota ? Math.min(100, Math.max(0, quota.usedPercent)) : 0
      const remainingCompact = compactCredits(quota?.remaining)
      const updated = formatTime(snapshot?.updatedAt, locale)
      const percentLabel = translate(t, 'mini.percent', { percent: usedPercent.toFixed(usedPercent > 0 && usedPercent < 1 ? 2 : 1) })
      const peakTitle = peak
        ? `${translate(t, 'peak.detail')}${peak.calendarCovered ? '' : ` ${translate(t, 'peak.estimated')}`}${peak.holidayName ? ` ${translate(t, 'peak.holiday', { date: peak.localDate, name: peak.holidayName })}` : ''}`
        : translate(t, 'peak.detail')

      if (!wide) {
        const railLabel = translate(t, 'rail.label', { remaining: exactCredits(quota?.remaining) })
        return h('button', {
          type: 'button', className: 'spc-rail',
          title: railLabel,
          'aria-label': `${railLabel}. ${status === 'loading' ? translate(t, 'loading') : status === 'ok' ? '' : errorLabel(t, status)}`,
          'data-status': status,
          onClick: toggleSidebar,
        }, h(Logo))
      }

      if (minimized) {
        return h('section', {
          className: 'spc-card spc-mini',
          'aria-label': translate(t, 'card.label'),
          'data-status': status,
          'data-stepplan-credits-card': '',
        },
          h('style', null, STYLES),
          h('div', { className: 'spc-mini-row' },
            h('span', { className: 'spc-mini-percent', title: exactCredits(quota?.used) }, percentLabel),
            h('span', {
              className: 'spc-peak spc-mini-peak', 'data-peak': peak?.isPeak === true,
              title: peakTitle, tabIndex: 0,
            }, h('span', { className: 'spc-peak-dot', 'aria-hidden': true }), peak ? `${peak.multiplier}x` : '—'),
            h('div', { className: 'spc-actions' },
              h(CardAction, { label: translate(t, 'action.expand'), onClick: () => setMinimized(false) }, h(MinimizeIcon, { expand: true })),
              h(CardAction, { label: translate(t, 'action.settings'), onClick: () => { void openSettings() } }, h(SettingsIcon)))),
          h('div', {
            className: 'spc-progress', role: 'progressbar',
            'aria-label': percentLabel, 'aria-valuemin': 0, 'aria-valuemax': 100,
            'aria-valuenow': Number(usedPercent.toFixed(2)),
          }, h('div', { className: 'spc-progress-fill', style: { width: `${usedPercent}%` } })))
      }

      return h('section', {
        className: 'spc-card',
        'aria-label': translate(t, 'card.label'),
        'data-status': status,
        'data-stepplan-credits-card': '',
      },
        h('style', null, STYLES),
        h('div', { className: 'spc-head' },
          h(Logo),
          h('div', { className: 'spc-title' }, 'Step Plan', h('span', { className: 'spc-subtitle' }, translate(t, 'brand.subtitle'))),
          h('span', { className: 'spc-state', title: plan?.state ?? status }, plan ? stateLabel(t, plan.state) : '—'),
          h('div', { className: 'spc-actions' },
            h(CardAction, { label: translate(t, 'action.minimize'), onClick: () => { setMinimized(true); setSettingsOpen(false) } }, h(MinimizeIcon, { expand: false })),
            h(CardAction, { label: translate(t, 'action.settings'), onClick: () => { void openSettings() } }, h(SettingsIcon)))),
        plan?.name ? h('p', { className: 'spc-plan', title: plan.name }, plan.name) : null,
        settingsOpen ? h('form', {
          className: 'spc-settings', onSubmit: event => { event.preventDefault(); void saveKey() },
        },
          h('div', { className: 'spc-settings-head' },
            h('span', null, translate(t, 'settings.title')),
            h('span', { className: 'spc-settings-state' }, translate(t, keyConfigured ? 'settings.configured' : 'settings.notConfigured'))),
          h('label', { className: 'spc-settings-label' }, translate(t, 'settings.key'),
            h('input', {
              className: 'spc-input', type: 'password', value: keyInput,
              onChange: event => setKeyInput(event.target.value),
              placeholder: translate(t, 'settings.placeholder'),
              autoComplete: 'off', spellCheck: false, maxLength: 4096, disabled: settingsBusy,
            })),
          h('p', { className: 'spc-settings-help' }, translate(t, 'settings.secure')),
          settingsMessage ? h('p', { className: 'spc-settings-message', role: 'status' }, settingsMessage) : null,
          h('div', { className: 'spc-settings-actions' },
            h('button', { type: 'submit', className: 'spc-refresh', disabled: settingsBusy || keyInput.trim().length < 4 }, translate(t, settingsBusy ? 'settings.saving' : 'settings.save')),
            h('button', { type: 'button', className: 'spc-refresh', disabled: settingsBusy, onClick: () => { setSettingsOpen(false); setSettingsMessage(''); setKeyInput('') } }, translate(t, 'settings.cancel')),
            h('button', { type: 'button', className: 'spc-link-button', disabled: settingsBusy || !keyConfigured, onClick: () => { void clearKey() } }, translate(t, 'settings.clear')))) : null,
        h('div', {
          className: 'spc-peak', 'data-peak': peak?.isPeak === true,
          title: peakTitle, tabIndex: 0,
          'aria-label': `${peak ? translate(t, peak.isPeak ? 'peak.2x' : 'peak.1x') : ''}. ${peakTitle}`,
        }, h('span', { className: 'spc-peak-dot', 'aria-hidden': true }),
          peak ? translate(t, peak.isPeak ? 'peak.2x' : 'peak.1x') : '—'),
        quota
          ? h(React.Fragment, null,
            h('div', { className: 'spc-remaining' },
              h('span', { className: 'spc-value', title: exactCredits(quota.remaining), tabIndex: 0, 'aria-label': `${exactCredits(quota.remaining)} Credits` }, remainingCompact),
              h('span', { className: 'spc-unit' }, 'Credits')),
            h('div', {
              className: 'spc-progress', role: 'progressbar',
              'aria-label': `${translate(t, 'usedOf', { used: exactCredits(quota.used), total: exactCredits(quota.total) })}; ${exactCredits(quota.remaining)} Credits ${translate(t, 'remaining')}`,
              'aria-valuemin': 0, 'aria-valuemax': 100,
              'aria-valuenow': Number(usedPercent.toFixed(2)),
            }, h('div', { className: 'spc-progress-fill', style: { width: `${usedPercent}%` } })),
            h('div', { className: 'spc-progress-labels' },
              h('span', null, translate(t, 'remaining')),
              h('span', { title: exactCredits(quota.used), tabIndex: 0, 'aria-label': exactCredits(quota.used) }, translate(t, 'usedOf', { used: compactCredits(quota.used), total: compactCredits(quota.total) }))))
          : h('div', { className: 'spc-loading', role: 'status' }, status === 'loading' ? translate(t, 'loading') : '—'),
        h('dl', { className: 'spc-meta' },
          h('dt', null, translate(t, 'reset')),
          h('dd', { title: quota?.resetAt ? `UTC+8 ${formatDate(quota.resetAt, locale)}` : undefined }, quota ? (quota.resetAt ? `${formatDate(quota.resetAt, locale)} UTC+8` : translate(t, 'noReset')) : translate(t, 'unavailable')),
          h('dt', null, translate(t, 'expires')),
          h('dd', { title: (quota?.expiresAt ?? plan?.expiresAt) ? `UTC+8 ${formatDate(quota?.expiresAt ?? plan?.expiresAt, locale)}` : undefined }, (quota || plan) ? (formatDate(quota?.expiresAt ?? plan?.expiresAt, locale) ? `${formatDate(quota?.expiresAt ?? plan?.expiresAt, locale)} UTC+8` : translate(t, 'noExpiry')) : translate(t, 'unavailable'))),
        status !== 'ok' && status !== 'loading'
          ? h('p', { className: 'spc-error', role: 'status', title: snapshot?.message ?? transportDetail ?? undefined },
            translate(t, errorLabel(t, status)), snapshot?.stale || (transportError && snapshot !== null) ? ` ${translate(t, 'stale')}` : '',
            transportDetail ? h('span', { className: 'spc-error-detail', style: { display: 'block' } }, translate(t, 'error.detail', { detail: transportDetail })) : null)
          : null,
        quota?.allowed === false
          ? h('p', { className: 'spc-error', role: 'status' }, translate(t, 'quota.blocked', { reason: quota.reason ?? '—' }))
          : null,
        h('div', { className: 'spc-foot' },
          h('span', { className: 'spc-updated', title: snapshot?.updatedAt ?? undefined },
            updated ? `${translate(t, 'updated', { time: updated })} UTC+8` : translate(t, 'neverUpdated')),
          h('button', {
            type: 'button', className: 'spc-refresh',
            disabled: refreshing || cooldown > 0,
            onClick: () => { void load(true) },
            'aria-label': translate(t, 'refresh'),
          }, refreshing ? translate(t, 'refreshing') : cooldown > 0 ? translate(t, 'cooldown', { seconds: cooldown }) : translate(t, 'refresh'))))
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'stepplan-credits: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'dsh-stepplan-credits',
          order: 10,
          locale: NS,
          label: () => t('card.label'),
          inject: () => ({ toggleSidebar: () => ctx.layout.toggleSidebar() }),
        }, CreditsCard))
      },
    }
  },
})
