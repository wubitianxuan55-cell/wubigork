// gaea-toolbox 客户端半边 — 能力工作台（挂一级导轨）。
// 三个工作区：工具目录 / 技能目录 / MCP 连接。读面沿用 inventory + probe，
// 写面沿用 toggleMcp / toggleSkill / readSkill；UI 只负责组织、筛选与反馈。
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const PANEL_ID = 'gaea-toolbox'

type McpRow = {
  rowId: string
  serverName: string
  command: string
  env: Record<string, string>
  toolCallTimeoutMs: number | null
  failOnStartupError: boolean | null
  disabled: boolean
  toggleable: boolean
}
type Skill = {
  preset: string
  name: string
  dirName: string
  dir: string
  skillFile: string
  description: string
  builtin: boolean
  enabled: boolean
}
type Preset = {
  id: string
  mcpRows: McpRow[]
  skills: Skill[]
}
type ProbeTool = { name: string; description: string; readOnly: boolean }
type ProbeResult = {
  presetId: string
  rowId: string
  serverName: string
  ok: boolean
  count?: number
  tools?: ProbeTool[]
  error?: string
  ms: number
}
// 面板切换会卸载组件；保留最近一次探活快照做 stale-while-revalidate，
// 回到工具箱时先展示上次结果，再在后台重新探活，避免指标先掉回 0。
let cachedProbes: Record<string, ProbeResult> = {}
let cachedProbeAt: number | null = null

type Tab = 'tools' | 'skills' | 'mcp'
type StatusFilter = 'all' | 'ready' | 'attention' | 'off'
type ServiceState = 'ready' | 'error' | 'off' | 'idle'

async function rpc<T>(endpoint: string, payload?: unknown): Promise<T> {
  const res = await fetch('/api/gaea-toolbox', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload: payload ?? {} }),
  })
  const json = await res.json().catch(() => null)
  if (!json) throw new Error('响应不是 JSON')
  if (json.ok) return json.value as T
  throw new Error((json.error && json.error.message) || '请求失败')
}

const PRESET_LABEL: Record<string, string> = {
  'preset-chat': '聊天',
  'preset-standard': '通用编程',
  'preset-code': '编程工作台',
  'preset-gaea-test': 'Gaea 测试',
  'preset-cost': '造价',
  'preset-proposal': '方案',
  'preset-wenxue': '文学',
  'preset-redteam': '红队模式',
  'preset-redteam-worker': '红队执行',
}

const WORKSPACES: ReadonlyArray<{ id: Tab; label: string; hint: string; short: string }> = [
  {
    id: 'tools',
    label: '工具目录',
    hint: '按预设查看每条 MCP 连接实际暴露的工具；结果来自实时握手。',
    short: '实时目录',
  },
  {
    id: 'skills',
    label: '技能目录',
    hint: '浏览本地面板可管理的技能说明、文件路径与正文；停用不会删除文件。',
    short: '本地技能',
  },
  {
    id: 'mcp',
    label: 'MCP 连接',
    hint: '检查连接状态、启动命令与启停配置；写入后在新会话生效。',
    short: '配置与探活',
  },
]

function probeKey(presetId: string, rowId: string) {
  return presetId + '/' + rowId
}

function serviceState(row: McpRow, probe?: ProbeResult): ServiceState {
  if (row.disabled) return 'off'
  if (!probe) return 'idle'
  return probe.ok ? 'ready' : 'error'
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

type IconProps = { size?: number; className?: string }

function IconBase({ size = 18, className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

function BrandIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M8.5 7.5V5.8c0-.9.7-1.6 1.6-1.6h3.8c.9 0 1.6.7 1.6 1.6v1.7" />
      <rect x="3.8" y="7.5" width="16.4" height="11.2" rx="2.4" />
      <path d="M3.8 12h16.4M9.2 15.1h5.6" />
    </IconBase>
  )
}

function ToolsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4" y="4" width="6.3" height="6.3" rx="1.5" />
      <rect x="13.7" y="4" width="6.3" height="6.3" rx="1.5" />
      <rect x="4" y="13.7" width="6.3" height="6.3" rx="1.5" />
      <path d="M14 17h6M17 14v6" />
    </IconBase>
  )
}

function SkillsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 5.7c2.7-.8 5.4-.5 8 1.1v12c-2.6-1.6-5.3-1.9-8-1.1Z" />
      <path d="M20 5.7c-2.7-.8-5.4-.5-8 1.1v12c2.6-1.6 5.3-1.9 8-1.1Z" />
    </IconBase>
  )
}

function McpIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M9 7V4M15 7V4M7 7h10v4a5 5 0 0 1-10 0Z" />
      <path d="M12 16v4" />
    </IconBase>
  )
}

function WorkspaceIcon({ id, ...props }: IconProps & { id: Tab }) {
  if (id === 'tools') return <ToolsIcon {...props} />
  if (id === 'skills') return <SkillsIcon {...props} />
  return <McpIcon {...props} />
}

function SearchIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="10.8" cy="10.8" r="6.2" />
      <path d="m15.5 15.5 4.3 4.3" />
    </IconBase>
  )
}

function RefreshIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M19.8 8.2V4.8h-3.4" />
      <path d="M19.1 5.4a8 8 0 1 0 1.4 9.1" />
    </IconBase>
  )
}

function CloseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m7 7 10 10M17 7 7 17" />
    </IconBase>
  )
}

function CheckCircleIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="m8.5 12.2 2.3 2.3 4.7-5" />
    </IconBase>
  )
}

function AlertIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M10.5 4.8 3.7 17a1.6 1.6 0 0 0 1.4 2.4h13.8a1.6 1.6 0 0 0 1.4-2.4L13.5 4.8a1.7 1.7 0 0 0-3 0Z" />
      <path d="M12 9v4.3M12 16.5h.01" />
    </IconBase>
  )
}

function ClockIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.5v4.9l3.1 1.8" />
    </IconBase>
  )
}

function OffIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M7.5 12h9" />
    </IconBase>
  )
}

function LockIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="5.2" y="10.2" width="13.6" height="9.3" rx="2" />
      <path d="M8.3 10.2V7.8a3.7 3.7 0 0 1 7.4 0v2.4M12 14.1v1.7" />
    </IconBase>
  )
}

function ChevronDownIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m7 9.5 5 5 5-5" />
    </IconBase>
  )
}

function BookIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5.2 4.5h10.1a2.7 2.7 0 0 1 2.7 2.7v11.3H8a2.8 2.8 0 0 1-2.8-2.8Z" />
      <path d="M7.8 16.5h10.2M9 8.5h5.4M9 11.5h4" />
    </IconBase>
  )
}

function FolderIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M3.8 7.2c0-1 .8-1.8 1.8-1.8h4l1.8 2h6.8c1 0 1.8.8 1.8 1.8v7.6c0 1-.8 1.8-1.8 1.8H5.6c-1 0-1.8-.8-1.8-1.8Z" />
    </IconBase>
  )
}

function TerminalIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3.8" y="4.8" width="16.4" height="14.4" rx="2.4" />
      <path d="m7.3 9.2 2.8 2.8-2.8 2.8M12.5 15h4.1" />
    </IconBase>
  )
}

function statusIcon(state: ServiceState, size = 16) {
  if (state === 'ready') return <CheckCircleIcon size={size} />
  if (state === 'error') return <AlertIcon size={size} />
  if (state === 'off') return <OffIcon size={size} />
  return <ClockIcon size={size} />
}

export function ToolboxPanel() {
  const [tab, setTab] = useState<Tab>('tools')
  const [presets, setPresets] = useState<Preset[]>([])
  const [probes, setProbes] = useState<Record<string, ProbeResult>>(() => cachedProbes)
  const [probing, setProbing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [openSkill, setOpenSkill] = useState<string | null>(null)
  const [skillBody, setSkillBody] = useState<{ file: string; text: string } | null>(null)
  const [busy, setBusy] = useState('')
  const [lastProbeAt, setLastProbeAt] = useState<number | null>(cachedProbeAt)
  const noticeTimer = useRef<number | null>(null)

  const loadInventory = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const inv = await rpc<{ presets: Preset[] }>('inventory')
      setPresets(inv.presets)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  const runProbe = useCallback(async () => {
    setProbing(true)
    setError('')
    try {
      const r = await rpc<{ results: ProbeResult[] }>('probe')
      const map: Record<string, ProbeResult> = {}
      for (const item of r.results) map[probeKey(item.presetId, item.rowId)] = item
      cachedProbes = map
      cachedProbeAt = Date.now()
      setProbes(map)
      setLastProbeAt(cachedProbeAt)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setProbing(false)
    }
  }, [])

  useEffect(() => {
    void loadInventory()
    void runProbe()
  }, [loadInventory, runProbe])

  useEffect(() => () => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
  }, [])

  const flash = (msg: string) => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
    setNotice(msg)
    noticeTimer.current = window.setTimeout(() => {
      setNotice('')
      noticeTimer.current = null
    }, 5000)
  }

  const refreshAll = () => {
    void loadInventory(true)
    void runProbe()
  }

  const toggleMcp = async (p: Preset, row: McpRow) => {
    const key = probeKey(p.id, row.rowId)
    setBusy(key)
    setError('')
    try {
      await rpc('toggleMcp', { preset: p.id, rowId: row.rowId, enable: row.disabled })
      flash(`${PRESET_LABEL[p.id] || p.id} / ${row.serverName || row.rowId} 已${row.disabled ? '启用' : '停用'}——配置已写，新会话生效`)
      await loadInventory(true)
      if (row.disabled) void runProbe()
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy('')
    }
  }

  const toggleSkill = async (sk: Skill) => {
    const key = sk.preset + '/' + sk.dirName
    setBusy(key)
    setError('')
    try {
      await rpc('toggleSkill', { preset: sk.preset, dir: sk.dir, enable: !sk.enabled })
      flash(`${sk.name} 已${sk.enabled ? '停用' : '启用'}——配置已写，新会话生效`)
      if (openSkill === sk.skillFile) {
        setOpenSkill(null)
        setSkillBody(null)
      }
      await loadInventory(true)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy('')
    }
  }

  const openSkillBody = async (sk: Skill) => {
    if (openSkill === sk.skillFile) {
      setOpenSkill(null)
      setSkillBody(null)
      return
    }
    setOpenSkill(sk.skillFile)
    setSkillBody(null)
    try {
      const r = await rpc<{ text: string; truncated: boolean }>('readSkill', { skillFile: sk.skillFile })
      setSkillBody({ file: sk.skillFile, text: r.text })
    } catch (e) {
      setSkillBody({ file: sk.skillFile, text: '读取失败: ' + String((e as Error).message || e) })
    }
  }

  const probeOf = (presetId: string, row: McpRow) => probes[probeKey(presetId, row.rowId)]

  const enabledRows = useMemo(
    () => presets.flatMap((p) => p.mcpRows.filter((r) => !r.disabled).map((row) => ({ presetId: p.id, row }))),
    [presets],
  )
  const activeProbeResults = useMemo(() => {
    if (!presets.length) return Object.values(probes)
    return enabledRows
      .map(({ presetId, row }) => probes[probeKey(presetId, row.rowId)])
      .filter((r): r is ProbeResult => !!r)
  }, [enabledRows, presets.length, probes])

  const toolTotal = useMemo(
    () => activeProbeResults.reduce((n, r) => n + (r.ok && r.count ? r.count : 0), 0),
    [activeProbeResults],
  )
  const hasProbeSnapshot = Object.keys(probes).length > 0
  const probePending = probing && !hasProbeSnapshot
  const onlineConnections = activeProbeResults.filter((r) => r.ok).length
  const failedConnections = activeProbeResults.filter((r) => !r.ok).length
  const probedConnections = enabledRows.filter(({ presetId, row }) => !!probes[probeKey(presetId, row.rowId)]).length
  const enabledMcpCount = enabledRows.length
  const totalSkills = presets.reduce((n, p) => n + p.skills.length, 0)
  const managedPresets = presets.filter((p) => p.mcpRows.length > 0 || p.skills.length > 0).length

  const filteredPresets = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return presets
    return presets
      .map((p) => {
        const groupHit = `${PRESET_LABEL[p.id] || p.id} ${p.id}`.toLowerCase().includes(q)
        const rows = groupHit
          ? p.mcpRows
          : p.mcpRows.filter((r) => {
              const pr = probes[probeKey(p.id, r.rowId)]
              const toolText = pr && pr.tools
                ? pr.tools.map((t) => `${t.name} ${t.description}`).join(' ')
                : ''
              return `${r.rowId} ${r.serverName} ${r.command} ${toolText}`.toLowerCase().includes(q)
            })
        const skills = groupHit
          ? p.skills
          : p.skills.filter((s) => `${s.name} ${s.dirName} ${s.description} ${s.skillFile}`.toLowerCase().includes(q))
        return { ...p, mcpRows: rows, skills }
      })
      .filter((p) => p.mcpRows.length > 0 || p.skills.length > 0)
  }, [filter, presets, probes])

  const visiblePresets = useMemo(() => {
    return filteredPresets
      .map((p) => {
        if (tab === 'skills') return { ...p, mcpRows: [], skills: p.skills }
        const mcpRows = p.mcpRows.filter((row) => {
          if (tab === 'tools' && row.disabled) return false
          if (statusFilter === 'all') return true
          const state = serviceState(row, probes[probeKey(p.id, row.rowId)])
          if (tab === 'mcp' && statusFilter === 'off') return state === 'off'
          if (statusFilter === 'ready') return state === 'ready'
          return state === 'error' || state === 'idle'
        })
        return { ...p, mcpRows, skills: [] }
      })
      .filter((p) => (tab === 'skills' ? p.skills.length > 0 : p.mcpRows.length > 0))
  }, [filteredPresets, probes, statusFilter, tab])

  // 有专属连接/技能的预设优先，避免只挂长期记忆的预设把业务工作区压到首屏之外。
  const displayPresets = useMemo(() => {
    const weight = (p: Preset) => {
      if (tab === 'skills') return p.skills.length
      return p.mcpRows.reduce((score, row) => score + (row.rowId === 'agent-memory' ? 1 : 4), 0)
    }
    return [...visiblePresets].sort((a, b) => weight(b) - weight(a))
  }, [tab, visiblePresets])

  const activeWorkspace = WORKSPACES.find((w) => w.id === tab) || WORKSPACES[0]
  const activeIndex = WORKSPACES.findIndex((w) => w.id === tab)
  const statusOptions: ReadonlyArray<{ id: StatusFilter; label: string }> =
    tab === 'mcp'
      ? [
          { id: 'all', label: '全部' },
          { id: 'ready', label: '在位' },
          { id: 'attention', label: '异常' },
          { id: 'off', label: '已停用' },
        ]
      : tab === 'tools'
        ? [
            { id: 'all', label: '全部' },
            { id: 'ready', label: '在位' },
            { id: 'attention', label: '待处理' },
          ]
        : []

  const selectTab = (next: Tab) => {
    setTab(next)
    setStatusFilter('all')
  }

  const hasActiveFilters = filter.trim().length > 0 || statusFilter !== 'all'
  const clearFilters = () => {
    setFilter('')
    setStatusFilter('all')
  }

  const navCount = (id: Tab) => {
    if (id === 'tools') return probePending ? '…' : toolTotal
    if (id === 'skills') return totalSkills
    return enabledMcpCount
  }

  const syncLabel = loading || probing ? '刷新中' : '刷新'
  const onlineHint =
    enabledMcpCount === 0
      ? '暂无启用连接'
      : failedConnections > 0
        ? `${failedConnections} 条异常`
        : probedConnections === enabledMcpCount
          ? '全部在位'
          : probing
            ? '探活进行中'
            : '等待探活'

  return (
    <div className="gtb-root" aria-busy={loading || probing}>
      <style>{STYLES}</style>
      {notice ? (
        <div className="gtb-notice" role="status" aria-live="polite">
          <CheckCircleIcon size={16} />
          <span>{notice}</span>
        </div>
      ) : null}
      <div className="gtb-shell">
        <header className="gtb-topbar">
          <div className="gtb-identity">
            <div className="gtb-mark" aria-hidden="true">
              <BrandIcon size={25} />
            </div>
            <div className="gtb-id-text">
              <div className="gtb-kicker">能力工作台</div>
              <h1>工具箱</h1>
              <p>统一管理各预设的技能、MCP 连接与工具目录。配置写入后，新会话生效。</p>
            </div>
          </div>
          <div className="gtb-header-side">
            <div className="gtb-summary" aria-label="工具箱概览">
              <div className="gtb-metric">
                <span>可用工具</span>
                <strong>{probePending ? <span className="gtb-metric-pending">—</span> : toolTotal}</strong>
                <small>{probePending ? '正在握手' : probing ? '刷新中，先显示上次结果' : lastProbeAt ? `探活 ${formatTime(lastProbeAt)}` : '等待探活'}</small>
              </div>
              <div className="gtb-metric">
                <span>在线连接</span>
                <strong>
                  {probePending ? <span className="gtb-metric-pending">—</span> : onlineConnections}
                  <small>{probePending ? ` / 共 ${enabledMcpCount}` : ` / ${enabledMcpCount}`}</small>
                </strong>
                <small>{probePending ? '探活进行中' : onlineHint}</small>
              </div>
              <div className="gtb-metric">
                <span>技能</span>
                <strong>{totalSkills}</strong>
                <small>本地面板可管理</small>
              </div>
              <div className="gtb-metric">
                <span>管理预设</span>
                <strong>{managedPresets}</strong>
                <small>共 {presets.length} 个预设</small>
              </div>
            </div>
            <button
              type="button"
              className={'gtb-refresh' + (loading || probing ? ' is-busy' : '')}
              onClick={refreshAll}
              disabled={loading || probing}
              aria-label={loading || probing ? '正在刷新工具箱' : '刷新工具箱'}
            >
              <RefreshIcon size={15} />
              <span>{syncLabel}</span>
            </button>
          </div>
        </header>

        {error ? (
          <div className="gtb-error" role="alert">
            <AlertIcon size={17} />
            <span>{error}</span>
            <button type="button" className="gtb-btn gtb-btn-quiet" onClick={refreshAll}>
              重新同步
            </button>
          </div>
        ) : null}

        <section className="gtb-workspace" aria-label="工具箱工作区">
          <div className="gtb-workspace-bar">
            <nav className="gtb-nav" aria-label="工具箱工作区">
              {WORKSPACES.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className={'gtb-nav-item' + (tab === w.id ? ' is-active' : '')}
                  onClick={() => selectTab(w.id)}
                  aria-current={tab === w.id ? 'page' : undefined}
                  title={w.hint}
                >
                  <span className="gtb-nav-icon">
                    <WorkspaceIcon id={w.id} size={17} />
                  </span>
                  <strong>{w.label}</strong>
                  <span
                    className="gtb-nav-count"
                    aria-label={w.id === 'tools' && probePending ? '正在探活' : `${navCount(w.id)} 项`}
                  >
                    {navCount(w.id)}
                  </span>
                </button>
              ))}
            </nav>
            <label className="gtb-filter">
              <SearchIcon size={16} />
              <span className="gtb-filter-label">筛选</span>
              <input
                type="text"
                placeholder="名称、标识符、路径或描述"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="筛选工具箱内容"
              />
              {filter ? (
                <button
                  type="button"
                  className="gtb-filter-clear"
                  onClick={() => setFilter('')}
                  aria-label="清除筛选文字"
                  title="清除筛选文字"
                >
                  <CloseIcon size={14} />
                </button>
              ) : null}
            </label>
          </div>

          <div className="gtb-canvas">
            <div className="gtb-canvas-head">
              <div>
                <div className="gtb-eyebrow">
                  <span>工作区 {String(activeIndex + 1).padStart(2, '0')} / {String(WORKSPACES.length).padStart(2, '0')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeWorkspace.short}</span>
                </div>
                <h2>{activeWorkspace.label}</h2>
                <p>{activeWorkspace.hint}</p>
              </div>
              {statusOptions.length ? (
                <div className="gtb-status-filter" role="group" aria-label="按连接状态筛选">
                  {statusOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={statusFilter === option.id ? 'is-active' : ''}
                      aria-pressed={statusFilter === option.id}
                      onClick={() => setStatusFilter(option.id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {loading ? (
              <div className="gtb-loading">
                <span className="gtb-sr-only">读取配置中…</span>
                {[0, 1, 2].map((i) => (
                  <div className="gtb-skeleton" key={i} aria-hidden="true">
                    <div className="gtb-skeleton-row">
                      <span className="gtb-skeleton-orb" />
                      <div>
                        <span className="gtb-skeleton-line is-short" />
                        <span className="gtb-skeleton-line is-tiny" />
                      </div>
                    </div>
                    <span className="gtb-skeleton-line" />
                    <span className="gtb-skeleton-line is-mid" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                {probing ? (
                  <div className="gtb-progress" role="status" aria-live="polite">
                    <span className="gtb-progress-dot" aria-hidden="true" />
                    <span>正在探活：逐行握手并读取 tools/list，结果会实时回填。</span>
                  </div>
                ) : null}

                {visiblePresets.length === 0 ? (
                  <div className="gtb-empty">
                    <div className="gtb-empty-icon">
                      {hasActiveFilters ? <SearchIcon size={24} /> : <WorkspaceIcon id={tab} size={24} />}
                    </div>
                    <strong>{hasActiveFilters ? '没有找到匹配的内容' : tab === 'tools' ? '当前没有已启用的 MCP 工具' : tab === 'skills' ? '没有发现可管理的技能目录' : '当前配置里没有 MCP 连接'}</strong>
                    <p>
                      {hasActiveFilters
                        ? '试试更短的关键词，或清除当前筛选条件。'
                        : tab === 'tools'
                          ? '启用 MCP 连接后，探活结果会出现在这里；也可以先检查 MCP 连接配置。'
                          : tab === 'skills'
                            ? '检查各预设的 customSkillDirs 配置，或切换到其他工作区。'
                            : '当前读取到的预设中没有 mcp-client 行。'}
                    </p>
                    {hasActiveFilters ? (
                      <button type="button" className="gtb-btn" onClick={clearFilters}>
                        清除筛选
                      </button>
                    ) : tab === 'tools' ? (
                      <button type="button" className="gtb-btn" onClick={() => selectTab('mcp')}>
                        查看 MCP 连接
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <>
                    {displayPresets.map((p) => {
                      const label = PRESET_LABEL[p.id] || p.id
                      const glyph = Array.from(label)[0] || '·'
                      const groupProbeCount = p.mcpRows.filter((row) => !!probes[probeKey(p.id, row.rowId)]).length
                      const groupToolCount = p.mcpRows.reduce((total, row) => {
                        const pr = probes[probeKey(p.id, row.rowId)]
                        return total + (pr && pr.ok ? (pr.count ?? pr.tools?.length ?? 0) : 0)
                      }, 0)
                      const groupOffCount = p.mcpRows.filter((r) => r.disabled).length
                      const groupIssueCount = p.mcpRows.filter((r) => {
                        const state = serviceState(r, probes[probeKey(p.id, r.rowId)])
                        return state === 'error' || state === 'idle'
                      }).length
                      return (
                        <section key={p.id} className="gtb-group" aria-label={`${label} 预设`}>
                          <header className="gtb-group-head">
                            <div className="gtb-group-title">
                              <span className="gtb-preset-mark" aria-hidden="true">{glyph}</span>
                              <h3>{label}<span className="gtb-group-id">{p.id}</span></h3>
                            </div>
                            <div className="gtb-group-meta">
                              {tab === 'tools' ? (
                                <>
                                  <span>{p.mcpRows.length} 条连接</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{probing && groupProbeCount === 0 ? '探活中' : `${groupToolCount} 个工具`}</span>
                                </>
                              ) : tab === 'skills' ? (
                                <span>{p.skills.length} 个技能</span>
                              ) : (
                                <>
                                  <span>{p.mcpRows.length - groupOffCount} 启用</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{groupOffCount} 停用</span>
                                  {groupIssueCount > 0 ? (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{groupIssueCount} 待处理</span>
                                    </>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </header>

                          {tab === 'tools' ? (
                            <div className="gtb-cards">
                              {p.mcpRows.map((r) => {
                                const pr = probeOf(p.id, r)
                                const state = serviceState(r, pr)
                                const count = pr ? (pr.count ?? pr.tools?.length ?? 0) : 0
                                return (
                                  <article key={r.rowId} className={'gtb-card gtb-service-card' + (state === 'error' ? ' is-error' : '')} aria-label={`${r.serverName || r.rowId} 工具连接`}>
                                    <div className="gtb-card-head">
                                      <div className="gtb-service-identity">
                                        <span className={`gtb-status-orb is-${state}`} aria-hidden="true">
                                          {statusIcon(state, 17)}
                                        </span>
                                        <div className="gtb-title-stack">
                                          <div className="gtb-card-title">
                                            <strong>{r.serverName || r.rowId}</strong>
                                            <span className="gtb-inline-code">{r.rowId}</span>
                                          </div>
                                          <div className="gtb-card-sub">
                                            {r.toolCallTimeoutMs ? <span>超时 {Math.round(r.toolCallTimeoutMs / 1000)}s</span> : null}
                                            {r.toolCallTimeoutMs && r.failOnStartupError !== null ? <span aria-hidden="true">·</span> : null}
                                            {r.failOnStartupError === false ? <span>启动失败不阻断会话</span> : r.failOnStartupError === true ? <span>启动失败即报错</span> : null}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="gtb-card-actions">
                                        <span className={'gtb-badge' + (pr ? (pr.ok ? ' ok' : ' bad') : '')}>
                                          {statusIcon(state, 13)}
                                          {pr ? (pr.ok ? `${count} 个工具 · ${pr.ms}ms` : '探活失败') : '未探活'}
                                        </span>
                                      </div>
                                    </div>

                                    {pr && pr.ok && pr.tools && pr.tools.length > 0 ? (
                                      <details className="gtb-tool-details">
                                        <summary>
                                          <span className="gtb-details-label">工具清单</span>
                                          <span className="gtb-details-count">{pr.tools.length}</span>
                                          <ChevronDownIcon size={16} className="gtb-details-chevron" />
                                        </summary>
                                        <ul className="gtb-tools">
                                          {pr.tools.map((tl) => (
                                            <li key={tl.name} className="gtb-tool">
                                              <div className="gtb-tool-head">
                                                <code>{tl.name}</code>
                                                {tl.readOnly ? <span className="gtb-badge">只读</span> : null}
                                              </div>
                                              {tl.description ? <p>{tl.description}</p> : null}
                                            </li>
                                          ))}
                                        </ul>
                                      </details>
                                    ) : pr && pr.ok ? (
                                      <div className="gtb-muted-line">连接成功，但服务没有暴露任何工具。</div>
                                    ) : pr && !pr.ok ? (
                                      <div className="gtb-inline-error">
                                        <AlertIcon size={17} />
                                        <div>
                                          <strong>无法读取工具清单</strong>
                                          <p>{pr.error || '连接未返回可用结果'}（{pr.ms}ms）</p>
                                        </div>
                                      </div>
                                    ) : null}
                                  </article>
                                )
                              })}
                            </div>
                          ) : null}

                          {tab === 'skills' ? (
                            <div className="gtb-cards gtb-skill-grid">
                              {p.skills.map((sk) => {
                                const key = sk.preset + '/' + sk.dirName
                                const isOpen = openSkill === sk.skillFile
                                return (
                                  <article key={sk.skillFile} className="gtb-card gtb-skill-card" aria-label={`${sk.name} 技能`}>
                                    <div className="gtb-card-head">
                                      <div className="gtb-service-identity">
                                        <span className="gtb-skill-icon" aria-hidden="true">
                                          <BookIcon size={17} />
                                        </span>
                                        <div className="gtb-title-stack">
                                          <div className="gtb-card-title">
                                            <strong>{sk.name}</strong>
                                            <span className="gtb-badge ok">
                                              <CheckCircleIcon size={13} />
                                              启用中
                                            </span>
                                          </div>
                                          <div className="gtb-card-sub">本地技能目录</div>
                                        </div>
                                      </div>
                                      <div className="gtb-card-actions">
                                        <button
                                          type="button"
                                          className="gtb-btn"
                                          onClick={() => void toggleSkill(sk)}
                                          disabled={busy === key}
                                        >
                                          {busy === key ? '写入中…' : '停用'}
                                        </button>
                                      </div>
                                    </div>
                                    <p className="gtb-desc">{sk.description || '这个技能还没有填写描述。'}</p>
                                    <p className="gtb-path">
                                      <FolderIcon size={14} />
                                      <span>{sk.skillFile}</span>
                                    </p>
                                    <div className="gtb-skill-footer">
                                      <button
                                        type="button"
                                        className="gtb-btn gtb-btn-ghost"
                                        onClick={() => void openSkillBody(sk)}
                                        aria-expanded={isOpen}
                                      >
                                        {isOpen ? '收起正文' : '展开正文'}
                                        <ChevronDownIcon size={15} className={isOpen ? 'gtb-chevron-up' : ''} />
                                      </button>
                                    </div>
                                    {isOpen && skillBody && skillBody.file === sk.skillFile ? (
                                      <pre className="gtb-pre" tabIndex={0} aria-label={`${sk.name} 正文`}>{skillBody.text}</pre>
                                    ) : isOpen ? (
                                      <div className="gtb-pre gtb-pre-loading" role="status">读取正文中…</div>
                                    ) : null}
                                  </article>
                                )
                              })}
                            </div>
                          ) : null}

                          {tab === 'mcp' ? (
                            <div className="gtb-cards">
                              {p.mcpRows.map((r) => {
                                const pr = probeOf(p.id, r)
                                const state = serviceState(r, pr)
                                const key = probeKey(p.id, r.rowId)
                                return (
                                  <article key={r.rowId} className={'gtb-card gtb-mcp-card' + (state === 'off' ? ' is-off' : '') + (state === 'error' ? ' is-error' : '')} aria-label={`${r.rowId} MCP 连接`}>
                                    <div className="gtb-card-head">
                                      <div className="gtb-service-identity">
                                        <span className={`gtb-status-orb is-${state}`} aria-hidden="true">
                                          {statusIcon(state, 17)}
                                        </span>
                                        <div className="gtb-title-stack">
                                          <div className="gtb-card-title">
                                            <strong>{r.serverName || r.rowId}</strong>
                                            <span className="gtb-inline-code">{r.rowId}</span>
                                          </div>
                                          <div className="gtb-card-sub">
                                            {r.disabled ? '已停用，不参与探活' : '配置已登记'}
                                            {r.toolCallTimeoutMs ? <span aria-hidden="true">·</span> : null}
                                            {r.toolCallTimeoutMs ? <span>超时 {Math.round(r.toolCallTimeoutMs / 1000)}s</span> : null}
                                            {r.failOnStartupError !== null ? <span aria-hidden="true">·</span> : null}
                                            {r.failOnStartupError === false ? <span>启动失败不阻断会话</span> : r.failOnStartupError === true ? <span>启动失败即报错</span> : null}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="gtb-card-actions">
                                        <span className={'gtb-badge' + (r.disabled ? ' off' : pr ? (pr.ok ? ' ok' : ' bad') : '')}>
                                          {statusIcon(state, 13)}
                                          {r.disabled ? '已停用' : pr ? (pr.ok ? `在位 · ${pr.count ?? pr.tools?.length ?? 0} 工具` : '探活失败') : '未探活'}
                                        </span>
                                        {r.toggleable ? (
                                          <button
                                            type="button"
                                            className="gtb-btn"
                                            onClick={() => void toggleMcp(p, r)}
                                            disabled={busy === key}
                                          >
                                            {busy === key ? '写入中…' : r.disabled ? '启用' : '停用'}
                                          </button>
                                        ) : (
                                          <span className="gtb-badge gtb-lock">
                                            <LockIcon size={13} />
                                            锁定（守卫钉定）
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="gtb-command">
                                      <TerminalIcon size={15} />
                                      <code>{r.command || '（无 command）'}</code>
                                    </div>
                                    {pr && !pr.ok && !r.disabled ? (
                                      <div className="gtb-inline-error">
                                        <AlertIcon size={17} />
                                        <div>
                                          <strong>探活未通过</strong>
                                          <p>{pr.error}（{pr.ms}ms）</p>
                                        </div>
                                      </div>
                                    ) : null}
                                  </article>
                                )
                              })}
                            </div>
                          ) : null}
                        </section>
                      )
                    })}
                    {tab === 'skills' ? (
                      <div className="gtb-note">
                        <strong>写入说明</strong>
                        <span>停用会从该预设的 customSkillDirs 移除路径，目录与文件保持不动；变更在新会话生效。</span>
                      </div>
                    ) : tab === 'mcp' ? (
                      <div className="gtb-note">
                        <strong>生效范围</strong>
                        <span>启停通过受控行编辑写入配置并热重载；已运行的会话保持原配置。agent-memory 行由守卫固定，不在此开放启停。</span>
                      </div>
                    ) : (
                      <div className="gtb-note">
                        <strong>探活口径</strong>
                        <span>工具目录来自每条 MCP 连接的 initialize → tools/list 握手；超时、启动失败和零工具都会如实展示。</span>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

const STYLES = `
.gtb-root{
  --gtb-paper:var(--dsw-alias-bg-base);
  --gtb-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--gtb-paper));
  --gtb-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 93%,var(--gtb-paper));
  --gtb-surface-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gtb-surface-strong));
  --gtb-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gtb-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);
  --gtb-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --gtb-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 67%,var(--gtb-paper));
  --gtb-accent-bright:var(--dsw-alias-state-business-primary);
  --gtb-accent:color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,var(--dsw-alias-label-primary));
  --gtb-accent-wash:color-mix(in srgb,var(--dsw-alias-state-business-primary) 9%,transparent);
  --gtb-success:color-mix(in srgb,var(--dsw-alias-state-success-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-danger:color-mix(in srgb,var(--dsw-alias-state-error-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-ink:var(--dsw-alias-tooltip-bg);
  --gtb-ink-2:color-mix(in srgb,var(--gtb-ink) 86%,var(--gtb-accent-bright));
  --gtb-on-ink:var(--dsw-alias-tooltip-label);
  --gtb-accent-on-ink:color-mix(in srgb,var(--dsw-alias-state-business-primary) 52%,var(--gtb-on-ink));
  --gtb-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gtb-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  --gtb-ease:cubic-bezier(.22,.78,.22,1);
  --gtb-z-toast:20;
  position:relative;
  isolation:isolate;
  width:100%;
  height:100%;
  min-height:0;
  overflow:hidden;
  container-type:inline-size;
  container-name:gaea-toolbox;
  color:var(--dsw-alias-label-primary);
  font-family:var(--gtb-sans);
  font-size:13px;
  line-height:1.5;
  background:
    radial-gradient(920px 430px at 7% -13%,color-mix(in srgb,var(--gtb-accent-bright) 10%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gtb-paper) 95%,var(--gtb-surface-soft)),var(--gtb-paper));
}
.gtb-root *,.gtb-root *::before,.gtb-root *::after{box-sizing:border-box;}
.gtb-root button,.gtb-root input{font:inherit;}
.gtb-root button,.gtb-root summary{touch-action:manipulation;}
.gtb-root :is(button,input,summary,[tabindex]):focus-visible{outline:2px solid var(--gtb-accent);outline-offset:2px;}
.gtb-root::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background-image:radial-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) .7px,transparent .7px);
  background-size:22px 22px;opacity:.27;
  -webkit-mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 60%);
  mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 60%);
}
.gtb-shell{
  position:relative;z-index:0;width:min(100%,1560px);height:100%;min-height:0;margin:0 auto;
  display:flex;flex-direction:column;gap:14px;padding:22px 28px 24px;
  animation:gtb-enter .45s var(--gtb-ease) both;
}
.gtb-topbar{display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;}
.gtb-identity{min-width:0;display:flex;align-items:center;gap:14px;}
.gtb-mark{
  width:54px;height:54px;flex:none;display:grid;place-items:center;border-radius:17px;
  background:linear-gradient(145deg,var(--gtb-ink-2),var(--gtb-ink));color:var(--gtb-accent-on-ink);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gtb-on-ink) 12%,transparent),0 20px 38px -24px color-mix(in srgb,var(--gtb-ink) 72%,transparent);
}
.gtb-id-text{min-width:0;}
.gtb-kicker{color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-weight:650;letter-spacing:.12em;}
.gtb-id-text h1{
  margin:3px 0 2px;font-family:var(--gtb-sans);font-size:34px;font-weight:720;line-height:1.03;letter-spacing:-.045em;
  text-wrap:balance;
}
.gtb-id-text p{margin:0;max-width:64ch;color:var(--gtb-muted);font-size:12.5px;line-height:1.5;text-wrap:pretty;}
.gtb-header-side{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:18px;}
.gtb-summary{min-width:0;display:grid;grid-template-columns:repeat(4,minmax(84px,1fr));}
.gtb-metric{min-width:0;padding:2px 17px;border-left:1px solid var(--gtb-line);}
.gtb-metric:first-child{border-left:0;}
.gtb-metric>span{display:block;color:var(--gtb-muted);font-size:10.5px;font-weight:620;letter-spacing:.04em;white-space:nowrap;}
.gtb-metric strong{
  display:block;margin-top:4px;color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:25px;font-weight:650;
  line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums;white-space:nowrap;
}
.gtb-metric strong small{font-size:12px;font-weight:520;letter-spacing:0;color:var(--gtb-muted);}
.gtb-metric-pending{color:var(--gtb-muted);font-weight:520;letter-spacing:0;}
.gtb-metric>small{display:block;margin-top:4px;color:var(--gtb-muted);font-size:10.5px;white-space:nowrap;}
.gtb-refresh{
  flex:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:0 13px;
  border:1px solid var(--gtb-line-strong);border-radius:11px;background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);
  font-size:12px;font-weight:620;cursor:pointer;box-shadow:inset 0 1px 0 var(--gtb-sheen);
  transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);
}
.gtb-refresh:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 34%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-refresh:active:not(:disabled){transform:translateY(0);}
.gtb-refresh:disabled{opacity:.56;cursor:not-allowed;}
.gtb-refresh.is-busy svg{animation:gtb-spin 1s linear infinite;}
.gtb-notice{
  position:absolute;top:88px;right:28px;z-index:var(--gtb-z-toast);max-width:min(460px,calc(100% - 32px));display:flex;align-items:center;gap:9px;
  padding:10px 13px;border-radius:12px;background:var(--gtb-ink);color:var(--gtb-on-ink);font-size:12px;line-height:1.5;
  box-shadow:0 22px 46px -24px color-mix(in srgb,var(--gtb-ink) 78%,transparent);animation:gtb-toast-in .22s var(--gtb-ease) both;
}
.gtb-notice svg{flex:none;color:var(--gtb-accent-on-ink);}
.gtb-error{
  flex:none;display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 28%,var(--gtb-line));
  border-radius:12px;background:color-mix(in srgb,var(--gtb-danger) 8%,var(--gtb-surface-strong));color:var(--dsw-alias-label-primary);font-size:12px;
}
.gtb-error>svg{flex:none;color:var(--gtb-danger);}
.gtb-error>span{min-width:0;overflow-wrap:anywhere;}
.gtb-error .gtb-btn{margin-left:auto;flex:none;}
.gtb-workspace{
  flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--gtb-line);border-radius:20px;
  background:var(--gtb-surface-strong);
  box-shadow:inset 0 1px 0 var(--gtb-sheen),0 34px 78px -58px color-mix(in srgb,var(--dsw-alias-label-primary) 38%,transparent);
  animation:gtb-enter .48s .05s var(--gtb-ease) both;
}
.gtb-workspace-bar{
  flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;
  background:linear-gradient(180deg,var(--gtb-surface-soft),color-mix(in srgb,var(--gtb-surface-soft) 45%,transparent));
  border-bottom:1px solid var(--gtb-line);
}
.gtb-nav{
  min-width:0;display:flex;align-items:center;gap:4px;padding:4px;border-radius:13px;background:var(--gtb-surface-soft);
  box-shadow:inset 0 0 0 1px var(--gtb-line);
}
.gtb-nav-item{
  position:relative;min-width:0;min-height:36px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 12px 0 10px;
  border:1px solid transparent;border-radius:9px;background:transparent;color:var(--gtb-muted);font-size:12.5px;font-weight:590;white-space:nowrap;cursor:pointer;
  transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);
}
.gtb-nav-item strong{font-weight:inherit;}
.gtb-nav-item:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--gtb-accent) 5%,transparent);}
.gtb-nav-item:active{transform:translateY(1px);}
.gtb-nav-item.is-active{
  border-color:var(--gtb-line);background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);
  box-shadow:inset 0 1px 0 var(--gtb-sheen),0 8px 18px -16px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);
}
.gtb-nav-icon{width:18px;height:18px;flex:none;display:grid;place-items:center;color:var(--gtb-muted);}
.gtb-nav-item.is-active .gtb-nav-icon{color:var(--gtb-accent);}
.gtb-nav-count{
  min-width:22px;height:20px;display:inline-grid;place-items:center;padding:0 6px;border-radius:6px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--gtb-muted);
  font-family:var(--gtb-mono);font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;
}
.gtb-nav-item.is-active .gtb-nav-count{background:var(--gtb-accent-wash);color:var(--gtb-accent);}
.gtb-filter{
  width:min(100%,330px);min-height:38px;display:flex;align-items:center;gap:7px;padding:0 9px;border:1px solid var(--gtb-line);
  border-radius:11px;background:color-mix(in srgb,var(--gtb-surface-strong) 86%,transparent);color:var(--gtb-muted);
  transition:border-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease),color .18s var(--gtb-ease);
}
.gtb-filter:focus-within{border-color:color-mix(in srgb,var(--gtb-accent) 42%,var(--gtb-line-strong));box-shadow:0 0 0 3px var(--gtb-accent-wash);color:var(--dsw-alias-label-primary);}
.gtb-filter>svg{flex:none;}
.gtb-filter-label{flex:none;padding-right:7px;border-right:1px solid var(--gtb-line);color:var(--gtb-muted);font-size:10.5px;font-weight:650;letter-spacing:.05em;}
.gtb-filter input{width:100%;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;padding:8px 0;outline:0;}
.gtb-root .gtb-filter input:focus-visible{outline:0;}
.gtb-filter input::placeholder{color:var(--gtb-muted);opacity:.82;}
.gtb-filter-clear{
  width:26px;height:26px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:7px;background:transparent;color:var(--gtb-muted);cursor:pointer;
  transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease);
}
.gtb-filter-clear:hover{color:var(--dsw-alias-label-primary);background:var(--gtb-surface-soft);}
.gtb-canvas{
  flex:1;min-height:0;min-width:0;overflow-y:auto;padding:20px 22px 26px;
  scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) transparent;
}
.gtb-canvas::-webkit-scrollbar{width:8px;}
.gtb-canvas::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);background-clip:padding-box;}
.gtb-canvas-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:18px;}
.gtb-canvas-head>div:first-child{min-width:0;}
.gtb-eyebrow{display:flex;align-items:center;gap:7px;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-weight:650;letter-spacing:.08em;}
.gtb-canvas-head h2{margin:4px 0 4px;font-family:var(--gtb-sans);font-size:22px;font-weight:700;line-height:1.15;letter-spacing:-.03em;}
.gtb-canvas-head p{margin:0;max-width:72ch;color:var(--gtb-muted);font-size:12px;line-height:1.6;text-wrap:pretty;}
.gtb-status-filter{flex:none;display:flex;align-items:center;gap:3px;padding:3px;border:1px solid var(--gtb-line);border-radius:10px;background:var(--gtb-surface-soft);}
.gtb-status-filter button{
  min-height:30px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--gtb-muted);font-size:11.5px;font-weight:590;cursor:pointer;white-space:nowrap;
  transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);
}
.gtb-status-filter button:hover{color:var(--dsw-alias-label-primary);}
.gtb-status-filter button.is-active{background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 5px 12px -10px color-mix(in srgb,var(--dsw-alias-label-primary) 45%,transparent);}
.gtb-progress{
  position:relative;display:flex;align-items:center;gap:9px;margin:-2px 0 16px;padding:9px 12px 10px;overflow:hidden;
  border:1px solid color-mix(in srgb,var(--gtb-accent) 20%,var(--gtb-line));border-radius:11px;
  background:linear-gradient(90deg,var(--gtb-accent-wash),color-mix(in srgb,var(--gtb-accent-wash) 18%,transparent));
  color:var(--dsw-alias-label-primary);font-size:11.5px;line-height:1.5;
}
.gtb-progress::after{
  content:"";position:absolute;left:0;right:0;bottom:0;height:2px;
  background:linear-gradient(90deg,transparent,var(--gtb-accent),transparent);animation:gtb-scan 1.45s var(--gtb-ease) infinite;
}
.gtb-progress-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--gtb-accent);box-shadow:0 0 0 4px var(--gtb-accent-wash);animation:gtb-pulse 1.3s ease-in-out infinite;}
.gtb-group{margin-bottom:25px;}
.gtb-group-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:9px;padding:0 2px;}
.gtb-group-title{min-width:0;display:flex;align-items:center;gap:10px;}
.gtb-preset-mark{
  width:30px;height:30px;flex:none;display:grid;place-items:center;border-radius:9px;background:var(--gtb-accent-wash);color:var(--gtb-accent);
  font-family:var(--gtb-sans);font-size:13px;font-weight:700;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 18%,transparent);
}
.gtb-group h3{margin:0;min-width:0;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:660;line-height:1.4;letter-spacing:-.01em;overflow-wrap:anywhere;}
.gtb-group-id{
  display:inline-block;margin-left:7px;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);
  color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10px;font-weight:520;letter-spacing:0;vertical-align:1px;
}
.gtb-group-meta{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;color:var(--gtb-muted);font-size:11px;white-space:nowrap;}
.gtb-cards{display:grid;gap:9px;}
.gtb-skill-grid{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;}
.gtb-card{
  position:relative;min-width:0;padding:14px 16px;overflow:hidden;border:1px solid var(--gtb-line);border-radius:15px;background:var(--gtb-surface-strong);
  box-shadow:inset 0 1px 0 var(--gtb-sheen);
  transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);
}
.gtb-card:hover{
  border-color:var(--gtb-line-strong);
  box-shadow:inset 0 1px 0 var(--gtb-sheen),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 38%,transparent);
}
.gtb-card.is-error{border-color:color-mix(in srgb,var(--gtb-danger) 24%,var(--gtb-line));}
.gtb-card.is-off{background:color-mix(in srgb,var(--gtb-surface-strong) 72%,var(--gtb-paper));box-shadow:none;}
.gtb-card.is-off .gtb-service-identity,.gtb-card.is-off .gtb-command{opacity:.68;}
.gtb-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;min-width:0;}
.gtb-service-identity{min-width:0;display:flex;align-items:center;gap:10px;}
.gtb-title-stack{min-width:0;}
.gtb-status-orb,.gtb-skill-icon{
  width:32px;height:32px;flex:none;display:grid;place-items:center;border-radius:10px;background:var(--gtb-surface-soft);color:var(--gtb-muted);
  box-shadow:inset 0 0 0 1px var(--gtb-line);
}
.gtb-status-orb.is-ready{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-success) 18%,transparent);}
.gtb-status-orb.is-error{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-danger) 18%,transparent);}
.gtb-status-orb.is-off{opacity:.62;}
.gtb-skill-icon{color:var(--gtb-accent);background:var(--gtb-accent-wash);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 17%,transparent);}
.gtb-card-title{min-width:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gtb-card-title strong{min-width:0;color:var(--dsw-alias-label-primary);font-size:13.5px;font-weight:660;line-height:1.4;letter-spacing:-.01em;overflow-wrap:anywhere;}
.gtb-inline-code{
  max-width:100%;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);
  color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;line-height:1.4;overflow-wrap:anywhere;
}
.gtb-card-sub{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;color:var(--gtb-muted);font-size:11px;line-height:1.45;}
.gtb-card-actions{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;}
.gtb-badge{
  min-height:24px;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:3px 8px;border-radius:999px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-size:10.5px;font-weight:610;line-height:1.2;white-space:nowrap;
}
.gtb-badge svg{width:13px;height:13px;flex:none;}
.gtb-badge.ok{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,transparent);}
.gtb-badge.bad{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,transparent);}
.gtb-badge.off{color:var(--gtb-muted);}
.gtb-badge.gtb-lock{color:var(--gtb-muted);background:var(--gtb-surface-soft);}
.gtb-btn{
  min-height:32px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 11px;border:1px solid var(--gtb-line-strong);border-radius:9px;
  background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);font-size:11.5px;font-weight:610;line-height:1;white-space:nowrap;cursor:pointer;
  transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease),color .18s var(--gtb-ease);
}
.gtb-btn:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 36%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-btn:active:not(:disabled){transform:translateY(0);}
.gtb-btn:disabled{opacity:.5;cursor:not-allowed;}
.gtb-btn-ghost,.gtb-btn-quiet{border-color:transparent;background:transparent;color:var(--gtb-muted);}
.gtb-btn-ghost:hover:not(:disabled),.gtb-btn-quiet:hover:not(:disabled){border-color:var(--gtb-line);background:var(--gtb-surface-soft);transform:none;color:var(--dsw-alias-label-primary);}
.gtb-tool-details{margin-top:12px;padding-top:10px;border-top:1px solid var(--gtb-line);}
.gtb-tool-details summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:30px;color:var(--gtb-muted);font-size:11.5px;font-weight:590;cursor:pointer;user-select:none;}
.gtb-tool-details summary::-webkit-details-marker{display:none;}
.gtb-details-label{color:var(--dsw-alias-label-primary);}
.gtb-details-count{
  min-width:21px;height:19px;display:inline-grid;place-items:center;padding:0 5px;border-radius:6px;background:var(--gtb-accent-wash);
  color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-variant-numeric:tabular-nums;
}
.gtb-details-chevron{margin-left:auto;transition:transform .18s var(--gtb-ease);}
.gtb-tool-details[open] .gtb-details-chevron{transform:rotate(180deg);}
.gtb-tools{
  margin:8px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:6px;
}
.gtb-tool{min-width:0;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:color-mix(in srgb,var(--gtb-surface-soft) 68%,transparent);}
.gtb-tool-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gtb-tools code{font-family:var(--gtb-mono);font-size:11px;font-weight:610;line-height:1.45;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
.gtb-tool p{margin:4px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;text-wrap:pretty;}
.gtb-tool .gtb-badge{min-height:19px;padding:1px 6px;font-size:9.5px;}
.gtb-inline-error{
  display:flex;align-items:flex-start;gap:9px;margin-top:11px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 20%,transparent);
  border-radius:10px;background:color-mix(in srgb,var(--gtb-danger) 8%,transparent);color:var(--dsw-alias-label-primary);
}
.gtb-inline-error>svg{flex:none;margin-top:1px;color:var(--gtb-danger);}
.gtb-inline-error strong{display:block;font-size:11.5px;font-weight:650;}
.gtb-inline-error p{margin:2px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;overflow-wrap:anywhere;}
.gtb-muted-line{margin-top:10px;color:var(--gtb-muted);font-size:11.5px;}
.gtb-command{
  display:flex;align-items:flex-start;gap:8px;margin-top:11px;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:var(--gtb-surface-soft);
  color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;line-height:1.55;
}
.gtb-command svg{flex:none;margin-top:2px;color:var(--gtb-accent);}
.gtb-command code{min-width:0;font:inherit;color:var(--gtb-muted);word-break:break-all;}
.gtb-desc{margin:11px 0 0;color:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--gtb-muted));font-size:12px;line-height:1.6;text-wrap:pretty;}
.gtb-path{display:flex;align-items:flex-start;gap:7px;margin:10px 0 0;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;line-height:1.5;word-break:break-all;}
.gtb-path svg{flex:none;margin-top:1px;}
.gtb-path span{min-width:0;}
.gtb-skill-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:9px;}
.gtb-chevron-up{transform:rotate(180deg);}
.gtb-pre{
  max-height:360px;overflow:auto;margin:9px 0 0;padding:12px 13px;border:1px solid var(--gtb-line);border-radius:11px;background:var(--gtb-paper);
  color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:11px;line-height:1.65;white-space:pre-wrap;word-break:break-word;tab-size:2;
}
.gtb-pre-loading{min-height:68px;display:flex;align-items:center;color:var(--gtb-muted);font-family:var(--gtb-sans);}
.gtb-note{
  display:flex;align-items:flex-start;gap:10px;margin:8px 0 0;padding:10px 12px;border-left:2px solid var(--gtb-accent);border-radius:0 10px 10px 0;
  background:linear-gradient(90deg,var(--gtb-accent-wash),transparent);color:var(--gtb-muted);font-size:11.5px;line-height:1.6;text-wrap:pretty;
}
.gtb-note strong{flex:none;color:var(--dsw-alias-label-primary);font-weight:650;}
.gtb-empty{min-height:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:34px 18px;text-align:center;color:var(--gtb-muted);}
.gtb-empty-icon{
  width:48px;height:48px;display:grid;place-items:center;border-radius:15px;background:var(--gtb-accent-wash);color:var(--gtb-accent);
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 16%,transparent);
}
.gtb-empty strong{display:block;margin-top:13px;color:var(--dsw-alias-label-primary);font-size:15px;font-weight:660;letter-spacing:-.01em;}
.gtb-empty p{margin:6px 0 0;max-width:46ch;font-size:12px;line-height:1.65;text-wrap:pretty;}
.gtb-empty .gtb-btn{margin-top:14px;}
.gtb-loading{display:grid;gap:10px;}
.gtb-skeleton{padding:16px;border:1px solid var(--gtb-line);border-radius:15px;background:var(--gtb-surface-strong);}
.gtb-skeleton-row{display:flex;align-items:center;gap:10px;margin-bottom:14px;}
.gtb-skeleton-row>div{flex:1;min-width:0;}
.gtb-skeleton-orb,.gtb-skeleton-line{
  display:block;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 10%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)));
  background-size:220% 100%;animation:gtb-shimmer 1.35s var(--gtb-ease) infinite;
}
.gtb-skeleton-orb{width:32px;height:32px;flex:none;border-radius:10px;}
.gtb-skeleton-line{height:10px;width:100%;margin-top:8px;border-radius:99px;}
.gtb-skeleton-line.is-short{width:34%;height:12px;margin-top:0;}
.gtb-skeleton-line.is-tiny{width:19%;height:8px;margin-top:7px;}
.gtb-skeleton-line.is-mid{width:62%;}
.gtb-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
@keyframes gtb-enter{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-toast-in{from{opacity:0;transform:translateY(-6px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-spin{to{transform:rotate(360deg);}}
@keyframes gtb-shimmer{from{background-position:180% 0;}to{background-position:-40% 0;}}
@keyframes gtb-scan{0%{transform:translateX(-100%);}100%{transform:translateX(100%);}}
@keyframes gtb-pulse{0%,100%{opacity:.42;}50%{opacity:1;}}
@container gaea-toolbox (max-width:1160px){
  .gtb-topbar{flex-wrap:wrap;align-items:flex-start;gap:16px;}
  .gtb-header-side{width:100%;justify-content:space-between;gap:16px;}
  .gtb-summary{flex:1;grid-template-columns:repeat(4,minmax(0,1fr));}
  .gtb-metric:first-child{padding-left:0;}
}
@container gaea-toolbox (max-width:920px){
  .gtb-shell{padding:18px 18px 18px;gap:12px;}
  .gtb-workspace-bar{flex-wrap:wrap;align-items:stretch;gap:9px;padding:10px;}
  .gtb-nav{width:100%;}
  .gtb-nav-item{flex:1;}
  .gtb-filter{width:100%;max-width:none;}
  .gtb-canvas{padding:18px 18px 22px;}
}
@container gaea-toolbox (max-width:720px){
  .gtb-mark{width:48px;height:48px;border-radius:15px;}
  .gtb-id-text h1{font-size:30px;}
  .gtb-header-side{gap:10px;}
  .gtb-metric{padding:2px 10px;}
  .gtb-metric strong{font-size:22px;}
  .gtb-metric>small{white-space:normal;}
  .gtb-canvas-head{flex-direction:column;align-items:flex-start;gap:12px;}
  .gtb-skill-grid{grid-template-columns:1fr;}
  .gtb-tools{grid-template-columns:1fr;}
  .gtb-group-head{align-items:flex-start;}
}
@container gaea-toolbox (max-width:520px){
  .gtb-shell{padding:13px 10px 12px;gap:10px;}
  .gtb-topbar{gap:13px;}
  .gtb-identity{align-items:flex-start;gap:10px;}
  .gtb-mark{width:44px;height:44px;border-radius:14px;}
  .gtb-id-text h1{font-size:28px;}
  .gtb-id-text p{font-size:12px;}
  .gtb-header-side{flex-direction:column-reverse;align-items:stretch;}
  .gtb-refresh{align-self:flex-end;min-height:40px;}
  .gtb-summary{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:12px;}
  .gtb-metric{padding:1px 12px;}
  .gtb-metric:nth-child(odd){padding-left:0;border-left:0;}
  .gtb-metric:nth-child(even){padding-right:0;}
  .gtb-notice{top:12px;right:10px;left:10px;max-width:none;}
  .gtb-error{align-items:flex-start;flex-wrap:wrap;}
  .gtb-error .gtb-btn{margin-left:26px;}
  .gtb-workspace{border-radius:17px;}
  .gtb-workspace-bar{padding:9px;}
  .gtb-nav{gap:2px;padding:3px;border-radius:12px;}
  .gtb-nav-item{min-height:44px;padding:0 8px;gap:6px;font-size:11.5px;}
  .gtb-nav-icon{width:17px;height:17px;}
  .gtb-filter{min-height:44px;}
  .gtb-filter-label{padding-right:6px;}
  .gtb-canvas{padding:16px 12px 20px;}
  .gtb-canvas-head h2{font-size:20px;}
  .gtb-status-filter{max-width:100%;overflow-x:auto;}
  .gtb-status-filter button{min-height:36px;padding:0 12px;}
  .gtb-group-head{flex-direction:column;gap:5px;}
  .gtb-group-meta{justify-content:flex-start;white-space:normal;}
  .gtb-preset-mark{width:28px;height:28px;}
  .gtb-card{padding:13px;border-radius:14px;}
  .gtb-card-head{flex-wrap:wrap;}
  .gtb-card-actions{margin-left:auto;}
  .gtb-btn,.gtb-refresh{min-height:40px;}
  .gtb-tool-details summary{min-height:40px;}
  .gtb-note{flex-direction:column;gap:3px;}
  .gtb-empty{min-height:250px;padding:28px 12px;}
}
@container gaea-toolbox (max-width:410px){
  .gtb-nav-count{display:none;}
  .gtb-nav-item{padding:0 6px;}
  .gtb-filter-label{display:none;}
  .gtb-filter{padding:0 11px;}
  .gtb-card-actions{width:100%;justify-content:flex-start;margin-left:0;}
  .gtb-skill-card .gtb-card-actions .gtb-btn{width:auto;}
  .gtb-group-id{display:table;margin:4px 0 0;}
}
@media (prefers-reduced-motion:reduce){
  .gtb-root *,.gtb-root *::before,.gtb-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
`

function PanelIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8.5h16v10H4Z" />
      <path d="M8.5 8.5V6.2h7v2.3M9.5 13h5" />
    </svg>
  )
}

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ToolboxPanel))
  // 面板注册表来源=sidebar.panellist 登记（id/label/order）：不登记这条，
  // 导轨 selectPanel(key) 找不到面板。main + sidebar.panellist 双登记。
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 52, label: '工具箱' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
