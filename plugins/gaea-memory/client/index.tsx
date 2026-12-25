// gaea-memory 客户端半边 — 记忆库（挂一级导轨）。
//
// 信息架构仍是「全局 → 模式 → 工作空间」三层硬隔离，交互保留 V4 记忆中枢的
// 念卡 / 笔记卡 / 便签语义。2026-12-16 重做为三栏档案阅读台：
//   左栏：馆藏计数、状态筛选、本地检索/精排引擎状态；
//   中栏：检索或三层目录，念卡以连续索引呈现，不再被详情撑开；
//   右栏：阅读台、编辑表单、便签与「会话视角」预览。
// 所有数据仍只走既有 /api/gaea-memory：本文件不改存储与隔离口径。
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const PANEL_ID = 'gaea-memory'
const ROUTE = '/api/gaea-memory'

type Level = 'global' | 'mode' | 'workspace'
type Entry = {
  key: string
  name: string
  title: string
  summary: string
  type: string
  typeLabel: string
  pinned: boolean
  tags: string[]
  origin: string
  status: 'active' | 'pinned' | 'invalid' | 'archived'
  level: Level
  levelLabel: string
  mode: string
  modeLabel: string
  ws: string
  wsName: string
  wsPath: string
  created: number
  updated: number
  useCount: number
  lastUsed: number
  invalidReason: string
  supersededBy: string
  archivedAt: number
  session: string
}
type Detail = Entry & { body: string; path: string }
type Workspace = { mode: string; ws: string; path: string; name: string; count: number }
type Inventory = {
  root: string
  revision: number
  entries: Entry[]
  workspaces: Workspace[]
  problems: { file: string; reason: string }[]
  modes: { mode: string; label: string }[]
  engine: {
    embed: { on: boolean; model: string; reason: string }
    rerank: { on: boolean; model: string; reason: string }
  }
  pendingVectors: number
}
type Arm = { on: boolean; ready: boolean; model: string; baseUrl: string; reason: string; lastError: string }
type Status = { embed: Arm; rerank: Arm; pendingVectors: number }
type Hit = Entry & { score: number; dense: number; coverage: number; reranked: boolean }
type ViewFilter = 'all' | 'pinned' | 'invalid'

async function rpc<T>(endpoint: string, payload?: unknown): Promise<T> {
  const res = await fetch(ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload: payload ?? {} }),
  })
  const json = await res.json().catch(() => null)
  if (!json) throw new Error('响应不是 JSON')
  if (json.ok) return json.value as T
  throw new Error((json.error && json.error.message) || '请求失败')
}

const ORIGIN_LABEL: Record<string, string> = { manual: '手写', agent: '模型存入', imported: '导入' }

// ── 私密保护（限制级文学记忆遮蔽）──────────────────────────────────────
// 文学板块限制级（成人档）书籍的工作空间记忆，标题 / 摘要 / 正文默认遮蔽，不能被
// 直接看到。分级事实源 = 各书 书籍信息.md 的「成人等级」行（经文学面 /gaea/wapi/shelf
// 读出）；书查不到（含文学面拉不到）时按遮蔽处理——保护优先，开关一键放行。
const PRIVACY_KEY = 'gaea.v5.memory.privacy.v1'
const SHELF_TIMEOUT_MS = 2500
const ADULT_LEVEL_SAFE = '全年龄'

function loadPrivacyMasked(): boolean {
  try {
    const value = JSON.parse(localStorage.getItem(PRIVACY_KEY) || '{}') as { masked?: boolean }
    return value.masked !== false // 默认遮蔽：存不下 / 没存过都按要保护算
  } catch {
    return true
  }
}

function savePrivacyMasked(masked: boolean): void {
  try {
    localStorage.setItem(PRIVACY_KEY, JSON.stringify({ masked }))
  } catch {
    // 存不下只影响下次打开是不是保持上次的选择
  }
}

function normPathKey(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

// isRestrictedEntry 文学工作空间条目是否属限制级：按工作区路径对书架分级，其次按
// 工作区名；书架里没有的书（含书架还没拉到 / 拉取失败）一律按限制级算。
function isRestrictedEntry(entry: Entry, levels: { byPath: Record<string, string>; byName: Record<string, string> }): boolean {
  if (entry.mode !== 'wenxue' || entry.level !== 'workspace') return false
  const byPath = entry.wsPath ? levels.byPath[normPathKey(entry.wsPath)] : undefined
  const level = byPath !== undefined ? byPath : (entry.wsName ? levels.byName[entry.wsName] : undefined)
  return level === undefined || level === '' ? true : level !== ADULT_LEVEL_SAFE
}

const TYPE_OPTIONS = [
  { id: 'user', label: '用户' },
  { id: 'feedback', label: '反馈' },
  { id: 'project', label: '项目' },
  { id: 'reference', label: '资源' },
]

function fmtDate(ts: number) {
  if (!ts) return ''
  const d = new Date(ts)
  const now = new Date()
  const opts: Intl.DateTimeFormatOptions = d.getFullYear() === now.getFullYear()
    ? { month: '2-digit', day: '2-digit' }
    : { year: 'numeric', month: '2-digit', day: '2-digit' }
  return d.toLocaleDateString('zh-CN', opts)
}

/** 便签正文拆三段：第一行标题、第二行摘要、其余正文。只写两行时第二行当正文，摘要回落成标题。 */
function splitNote(text: string) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const title = (lines[0] || '').trim()
  const rest = lines.slice(1)
  while (rest.length && !rest[0].trim()) rest.shift()
  let summary = (rest[0] || '').trim()
  let body = rest.slice(1).join('\n').replace(/^\n+|\n+$/g, '')
  if (!body && summary) {
    body = summary
    summary = title
  }
  return { title, summary, body }
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`\n]+`)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={index}>{part.slice(1, -1)}</code>
    }
    return <React.Fragment key={index}>{part}</React.Fragment>
  })
}

/** 仅用于阅读台的轻量 Markdown 排版。只产出 React 元素，不拼 HTML，也不执行正文脚本。 */
function renderMemoryBody(text: string): React.ReactNode[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: React.ReactNode[] = []
  let key = 0
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  let quote: string[] = []
  let code: string[] | null = null

  const pushParagraph = () => {
    if (!paragraph.length) return
    blocks.push(
      <p key={++key}>
        {paragraph.map((line, index) => (
          <React.Fragment key={index}>
            {index > 0 && <br />}
            {renderInlineMarkdown(line)}
          </React.Fragment>
        ))}
      </p>,
    )
    paragraph = []
  }
  const pushList = () => {
    if (!list) return
    const items = list.items.map((item, index) => <li key={index}>{renderInlineMarkdown(item)}</li>)
    blocks.push(list.ordered ? <ol key={++key}>{items}</ol> : <ul key={++key}>{items}</ul>)
    list = null
  }
  const pushQuote = () => {
    if (!quote.length) return
    blocks.push(<blockquote key={++key}>{quote.map((line, index) => <React.Fragment key={index}>{index > 0 && <br />}{renderInlineMarkdown(line)}</React.Fragment>)}</blockquote>)
    quote = []
  }
  const pushCode = () => {
    if (code === null) return
    blocks.push(<pre key={++key} className="gm-md-pre"><code>{code.join('\n')}</code></pre>)
    code = null
  }
  const flush = () => {
    pushParagraph()
    pushList()
    pushQuote()
  }

  for (const raw of lines) {
    if (/^\s*```/.test(raw)) {
      flush()
      if (code === null) code = []
      else pushCode()
      continue
    }
    if (code !== null) {
      code.push(raw)
      continue
    }
    if (!raw.trim()) {
      flush()
      continue
    }
    const heading = raw.match(/^(#{1,4})\s+(.+)$/)
    if (heading) {
      flush()
      const content = renderInlineMarkdown(heading[2].trim())
      if (heading[1].length === 1) blocks.push(<h3 key={++key}>{content}</h3>)
      else if (heading[1].length === 2) blocks.push(<h4 key={++key}>{content}</h4>)
      else blocks.push(<h5 key={++key}>{content}</h5>)
      continue
    }
    const unordered = raw.match(/^\s*[-*+]\s+(.+)$/)
    if (unordered) {
      pushParagraph()
      pushQuote()
      if (list && list.ordered) pushList()
      if (!list) list = { ordered: false, items: [] }
      list.items.push(unordered[1])
      continue
    }
    const ordered = raw.match(/^\s*\d+[.)]\s+(.+)$/)
    if (ordered) {
      pushParagraph()
      pushQuote()
      if (list && !list.ordered) pushList()
      if (!list) list = { ordered: true, items: [] }
      list.items.push(ordered[1])
      continue
    }
    const quoted = raw.match(/^\s*>\s?(.*)$/)
    if (quoted) {
      pushParagraph()
      pushList()
      quote.push(quoted[1])
      continue
    }
    pushList()
    pushQuote()
    paragraph.push(raw.trim())
  }
  pushCode()
  flush()
  return blocks
}

// ── 图标：同一套 24 格、1.8 描边的矢量语言 ───────────────────────────────

type IconProps = { size?: number; className?: string }
function IconBase({ size = 16, className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}
function IconPin({ size = 13, className }: IconProps) {
  return (
    <IconBase size={size} className={className}>
      <path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6Z" />
      <path d="M12 15v5" />
    </IconBase>
  )
}
function IconChevron({ open, size = 14 }: IconProps & { open: boolean }) {
  return (
    <IconBase size={size} className={'gm-chevron' + (open ? ' is-open' : '')}>
      <path d="m9 6 6 6-6 6" />
    </IconBase>
  )
}
function IconMark({ size = 24 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" />
      <path d="M7 8.5h10M7 12h10M7 15.5h5" />
      <circle cx="16.6" cy="15.5" r="0.9" fill="currentColor" stroke="none" />
    </IconBase>
  )
}
function IconSearch({ size = 17 }: IconProps) {
  return (
    <IconBase size={size}>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 4.1 4.1" />
    </IconBase>
  )
}
function IconPlus({ size = 15 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="M12 5v14M5 12h14" />
    </IconBase>
  )
}
function IconRefresh({ size = 15 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="M19 8.5V4m0 0h-4.5M19 4l-3 3a7 7 0 1 0 1.6 7.4" />
    </IconBase>
  )
}
function IconClose({ size = 17 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="m6 6 12 12M18 6 6 18" />
    </IconBase>
  )
}
function IconBook({ size = 24 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="M4.5 5.8A2.8 2.8 0 0 1 7.3 3H11a2 2 0 0 1 2 2v15a2 2 0 0 0-2-2H7.3a2.8 2.8 0 0 0-2.8 2.8V5.8Z" />
      <path d="M19.5 5.8A2.8 2.8 0 0 0 16.7 3H15a2 2 0 0 0-2 2v15a2 2 0 0 1 2-2h1.7a2.8 2.8 0 0 1 2.8 2.8V5.8Z" />
    </IconBase>
  )
}
function IconEye({ size = 15 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="M2.8 12s3.3-5.6 9.2-5.6S21.2 12 21.2 12s-3.3 5.6-9.2 5.6S2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </IconBase>
  )
}
function IconWarning({ size = 15 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="M10.3 4.2 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4.5M12 17h.01" />
    </IconBase>
  )
}
function IconShield({ size = 15 }: IconProps) {
  return (
    <IconBase size={size}>
      <path d="M12 2.8 20 6v5.2c0 4.9-3.2 8.6-8 10-4.8-1.4-8-5.1-8-10V6l8-3.2Z" />
      <path d="M9.2 11.8l2 2 3.6-3.9" />
    </IconBase>
  )
}
function PanelIcon() {
  return (
    <IconBase size={18}>
      <path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" />
      <path d="M7 8.5h10M7 12h10M7 15.5h5" />
    </IconBase>
  )
}

// ── 念卡 ─────────────────────────────────────────────────────────────────

type CardProps = {
  entry: Entry
  selected: boolean
  badge?: boolean
  restricted?: boolean
  masked?: boolean
  onSelect: (key: string) => void
}

function EntryCard({ entry, selected, badge, restricted, masked, onSelect }: CardProps) {
  const invalid = entry.status === 'invalid'
  const archived = entry.status === 'archived'
  const hidden = !!restricted && !!masked
  return (
    <button
      type="button"
      className={'gm-card is-' + entry.level + (selected ? ' is-selected' : '') + (invalid ? ' is-invalid' : '') + (archived ? ' is-archived' : '') + (hidden ? ' is-masked' : '')}
      data-key={entry.key}
      aria-pressed={selected}
      aria-label={hidden ? `限制级记忆，已遮蔽（${entry.wsName}）` : undefined}
      onClick={() => onSelect(entry.key)}
    >
      <span className="gm-card-main">
        <span className="gm-card-title">
          <strong>{hidden ? '限制级记忆' : entry.title}</strong>
          {hidden && <span className="gm-state is-restricted">限制级 · 已遮蔽</span>}
          {entry.pinned && <span className="gm-pin" title="固化：正文进每场会话的记忆块"><IconPin />固化</span>}
          {invalid && <span className="gm-state">已失效</span>}
          {archived && <span className="gm-state">回收站</span>}
        </span>
        {!hidden && entry.summary && <span className="gm-card-summary">{entry.summary}</span>}
        {hidden && <span className="gm-card-summary">内容已遮蔽 · 成人档书籍「{entry.wsName}」的记忆，点私隐开关显示</span>}
        <span className="gm-card-meta">
          <span>{entry.typeLabel}</span>
          {badge && <span>{entry.level === 'workspace' ? '工作空间 · ' + entry.wsName : entry.levelLabel}</span>}
          <span>{ORIGIN_LABEL[entry.origin] || entry.origin}</span>
          {entry.useCount > 0 && <span>用过 {entry.useCount} 次</span>}
          <span>更新 {fmtDate(entry.updated)}</span>
          {invalid && entry.invalidReason && <span className="gm-state-reason">{entry.invalidReason}</span>}
        </span>
      </span>
    </button>
  )
}

// ── 面板 ─────────────────────────────────────────────────────────────────

type Composer = {
  level: Level
  mode: string
  ws: string
  wsPath: string
  text: string
  type: string
  pinned: boolean
  name: string
  tags: string
  near: Entry[] | null
  error: string
  busy: boolean
}

function MemoryPanel() {
  const [inv, setInv] = useState<Inventory | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [viewFilter, setViewFilter] = useState<ViewFilter>('all')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [composer, setComposer] = useState<Composer | null>(null)
  const [editing, setEditing] = useState(false)
  const [moving, setMoving] = useState(false)
  const [invalidating, setInvalidating] = useState(false)
  const [purgeKey, setPurgeKey] = useState<string | null>(null)
  const [previewMode, setPreviewMode] = useState('')
  const [previewWs, setPreviewWs] = useState('')
  const [preview, setPreview] = useState<{ text: string; visible: Entry[] } | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [moveLevel, setMoveLevel] = useState<Level>('global')
  const [moveMode, setMoveMode] = useState('')
  const [moveWs, setMoveWs] = useState('')
  // 私密保护：限制级文学记忆默认遮蔽（详见 PRIVACY_KEY 注释）
  const [privacyMasked, setPrivacyMasked] = useState<boolean>(loadPrivacyMasked)
  const [bookLevels, setBookLevels] = useState<{ byPath: Record<string, string>; byName: Record<string, string> }>({ byPath: {}, byName: {} })
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [previewRevealed, setPreviewRevealed] = useState(false)
  const seq = useRef(0)
  const selectedRef = useRef<string | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)

  const fail = (e: unknown) => setError(String((e && (e as Error).message) || e))

  // selected 用 ref 读：reload 的依赖保持为空，写链里拿到的是最新选中项。
  const reload = useCallback(async () => {
    const n = ++seq.current
    try {
      const next = await rpc<Inventory>('inventory')
      if (n !== seq.current) return
      setInv(next)
      setError('')
      rpc<Status>('status').then((s) => { if (n === seq.current) setStatus(s) }).catch(() => { /* 状态面尽力而为 */ })
      if (selectedRef.current) {
        rpc<{ entry: Detail }>('read', { key: selectedRef.current }).then((r) => { if (n === seq.current) setDetail(r.entry) }).catch(() => { /* 条目可能已被删 */ })
      }
    } catch (e) {
      if (n === seq.current) fail(e)
    }
  }, [])

  useEffect(() => { void reload() }, [reload])

  // 有文学工作空间记忆才去拉书架分级（惰性拉起文学面；拿不到按遮蔽处理，不打扰面板）
  useEffect(() => {
    if (!inv?.entries?.some((e) => e.mode === 'wenxue' && e.level === 'workspace')) return
    let alive = true
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), SHELF_TIMEOUT_MS)
    void (async () => {
      try {
        const res = await fetch('/gaea/wapi/shelf', { signal: controller.signal })
        if (!res.ok || !alive) return
        const data = await res.json().catch(() => null) as { books?: { name?: string; path?: string; adultLevel?: string }[] } | null
        const byPath: Record<string, string> = {}
        const byName: Record<string, string> = {}
        for (const b of data?.books || []) {
          if (!b) continue
          if (typeof b.path === 'string' && b.path) byPath[normPathKey(b.path)] = typeof b.adultLevel === 'string' ? b.adultLevel : ''
          if (typeof b.name === 'string' && b.name) byName[b.name] = typeof b.adultLevel === 'string' ? b.adultLevel : ''
        }
        if (alive) setBookLevels({ byPath, byName })
      } catch {
        // 文学面不在 / 超时：书查不到 → isRestrictedEntry 一律按限制级算
      }
    })()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [inv?.entries])

  const restrictedOf = useCallback((e: Entry) => isRestrictedEntry(e, bookLevels), [bookLevels])
  const togglePrivacy = useCallback(() => {
    setPrivacyMasked((on) => {
      savePrivacyMasked(!on)
      return !on
    })
    // 重新遮蔽时把已放行的详情/预览一并收回：开关是总闸，不放行过的都按遮蔽算
    setRevealed({})
    setPreviewRevealed(false)
  }, [])
  const revealEntry = useCallback((key: string) => setRevealed((prev) => ({ ...prev, [key]: true })), [])

  // 检索：输入停 250ms 再查；清空即回到三层目录。
  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setHits(null)
      setSearching(false)
      return
    }
    let alive = true
    setSearching(true)
    const timer = setTimeout(() => {
      rpc<{ hits: Hit[] }>('search', { query: q })
        .then((r) => { if (alive) { setHits(r.hits); setError('') } })
        .catch((e) => { if (alive) fail(e) })
        .finally(() => { if (alive) setSearching(false) })
    }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [query])

  // 键盘：/ 聚焦检索，Esc 优先收起便签 / 侧栏，其次清空检索。
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      if (!typing && event.key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (event.key === 'Escape') {
        if (composer) setComposer(null)
        else if (event.target === searchRef.current && query) setQuery('')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [composer, query])

  const openEntry = useCallback(async (key: string) => {
    selectedRef.current = key
    setSelected(key)
    setEditing(false)
    setMoving(false)
    setInvalidating(false)
    setPurgeKey(null)
    try {
      const r = await rpc<{ entry: Detail }>('read', { key })
      setDetail(r.entry)
    } catch (e) {
      setDetail(null)
      fail(e)
    }
  }, [])

  // ── 树 ──
  const tree = useMemo(() => {
    const live = (inv?.entries || []).filter((e) => e.status !== 'archived')
    const all = live.filter((e) => {
      if (viewFilter === 'pinned') return e.pinned
      if (viewFilter === 'invalid') return e.status === 'invalid'
      return true
    })
    const globalEntries = all.filter((e) => e.level === 'global')
    const byMode = new Map<string, { modeEntries: Entry[]; workspaces: Map<string, Entry[]> }>()
    for (const e of all) {
      if (e.level === 'global') continue
      let node = byMode.get(e.mode)
      if (!node) {
        node = { modeEntries: [], workspaces: new Map() }
        byMode.set(e.mode, node)
      }
      if (e.level === 'mode') node.modeEntries.push(e)
      else {
        const list = node.workspaces.get(e.ws) || []
        list.push(e)
        node.workspaces.set(e.ws, list)
      }
    }
    const order = new Map((inv?.modes || []).map((m, i) => [m.mode, i]))
    const label = new Map((inv?.modes || []).map((m) => [m.mode, m.label]))
    const modes = [...byMode.entries()]
      .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99) || a[0].localeCompare(b[0]))
      .map(([mode, node]) => ({
        mode,
        label: label.get(mode) || mode,
        modeEntries: node.modeEntries,
        workspaces: [...node.workspaces.entries()].map(([ws, entries]) => ({
          ws,
          entries,
          name: entries[0]?.wsName || ws,
          path: entries[0]?.wsPath || '',
        })).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
      }))
    const archived = viewFilter === 'all' ? (inv?.entries || []).filter((e) => e.status === 'archived') : []
    return { globalEntries, modes, archived }
  }, [inv, viewFilter])

  const counts = useMemo(() => {
    const all = inv?.entries || []
    const live = all.filter((e) => e.status !== 'archived')
    return {
      live: live.length,
      global: live.filter((e) => e.level === 'global').length,
      mode: live.filter((e) => e.level === 'mode').length,
      workspace: live.filter((e) => e.level === 'workspace').length,
      archived: all.filter((e) => e.status === 'archived').length,
      pinned: live.filter((e) => e.pinned).length,
      invalid: live.filter((e) => e.status === 'invalid').length,
      modesWithItems: new Set(live.filter((e) => e.mode).map((e) => e.mode)).size,
      restricted: live.filter((e) => isRestrictedEntry(e, bookLevels)).length,
    }
  }, [inv, bookLevels])

  const toggle = (id: string) => setCollapsed((c) => ({ ...c, [id]: !c[id] }))
  const isOpen = (id: string) => !collapsed[id]

  // ── 写链 ──
  const act = async (fn: () => Promise<unknown>, done: string): Promise<boolean> => {
    try {
      await fn()
      setNotice(done)
      await reload()
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }

  const startComposer = (init?: Partial<Composer>) => {
    setError('')
    setNotice('')
    setPreviewOpen(false)
    setComposer({
      level: 'global', mode: inv?.modes[0]?.mode || '', ws: '', wsPath: '', text: '', type: 'project', pinned: false,
      name: '', tags: '', near: null, error: '', busy: false,
      ...init,
    })
  }
  const patchComposer = (patch: Partial<Composer>) => setComposer((c) => (c ? { ...c, ...patch } : c))

  const submitComposer = async (force = false) => {
    if (!composer) return
    const { title, summary, body } = splitNote(composer.text)
    if (!title || !body) {
      patchComposer({ error: '便签至少要两行：第一行标题，其余是正文。' })
      return
    }
    patchComposer({ busy: true, error: '' })
    try {
      const r = await rpc<{ saved: boolean; entry: Detail; near: Entry[] }>('save', {
        level: composer.level,
        mode: composer.mode,
        ws: composer.ws === '__new__' ? '' : composer.ws,
        wsPath: composer.ws === '__new__' ? composer.wsPath : '',
        name: composer.name,
        title,
        description: summary || title,
        body,
        type: composer.type,
        tags: composer.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        pinned: composer.pinned,
        force,
      })
      if (!r.saved) {
        // 存前查近邻撞上了：把选择交回用户（V4 同款）。
        patchComposer({ near: r.near, busy: false })
        return
      }
      setComposer(null)
      setNotice('已存记忆「' + r.entry.title + '」')
      await reload()
      await openEntry(r.entry.key)
    } catch (e) {
      patchComposer({ error: String((e && (e as Error).message) || e), busy: false })
    }
  }

  const saveEdit = async () => {
    if (!detail) return
    const title = (document.getElementById('gm-edit-title') as HTMLInputElement | null)?.value ?? detail.title
    const summary = (document.getElementById('gm-edit-summary') as HTMLInputElement | null)?.value ?? detail.summary
    const body = (document.getElementById('gm-edit-body') as HTMLTextAreaElement | null)?.value ?? detail.body
    const tags = (document.getElementById('gm-edit-tags') as HTMLInputElement | null)?.value ?? detail.tags.join(', ')
    const ok = await act(() => rpc('update', {
      key: detail.key, title, summary, body,
      tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
    }), '已保存修改')
    if (ok) setEditing(false)
  }

  const runPreview = async () => {
    try {
      const ws = inv?.workspaces.find((w) => w.mode === previewMode && w.ws === previewWs)
      const r = await rpc<{ text: string; visible: Entry[] }>('preview', { mode: previewMode, wsPath: ws?.path || '' })
      setPreview(r)
      setError('')
    } catch (e) {
      fail(e)
    }
  }

  const closeInspector = () => {
    if (composer) {
      setComposer(null)
      return
    }
    if (selected) {
      selectedRef.current = null
      setSelected(null)
      setDetail(null)
      setEditing(false)
      setMoving(false)
      setInvalidating(false)
      setPurgeKey(null)
      return
    }
    setPreviewOpen(false)
  }

  const arms = status
    ? [
      { name: '向量检索', arm: status.embed },
      { name: '精排', arm: status.rerank },
    ]
    : [
      { name: '向量检索', arm: { on: inv?.engine.embed.on, ready: false, model: inv?.engine.embed.model, reason: inv?.engine.embed.reason } as Arm },
      { name: '精排', arm: { on: inv?.engine.rerank.on, ready: false, model: inv?.engine.rerank.model, reason: inv?.engine.rerank.reason } as Arm },
    ]

  const inspectorActive = Boolean(composer || selected || previewOpen)
  const detailScope = detail
    ? (detail.level === 'workspace' ? '工作空间 · ' + detail.wsName : detail.levelLabel)
      + (detail.mode ? ' · ' + (inv?.modes.find((m) => m.mode === detail.mode)?.label || detail.mode) : '')
    : ''
  // 限制级详情遮蔽：私密保护开着且没点「显示」时，标题 / 摘要 / 正文 / 操作钮都不出
  const detailRestricted = detail ? restrictedOf(detail) : false
  const detailHidden = !!detail && detailRestricted && privacyMasked && !revealed[detail.key]
  const detailLevelText = detail && detail.wsName ? bookLevels.byName[detail.wsName] || bookLevels.byPath[normPathKey(detail.wsPath || '')] : ''
  // 会话视角预览：含限制级条目时注入块也遮蔽（「显示」只放行这次预览）
  const previewRestrictedCount = preview ? preview.visible.filter((e) => restrictedOf(e)).length : 0
  const previewMasked = !!preview && previewRestrictedCount > 0 && privacyMasked && !previewRevealed

  const renderCard = (e: Entry, badge = false) => {
    const restricted = restrictedOf(e)
    return (
      <EntryCard
        key={e.key}
        entry={e}
        badge={badge}
        restricted={restricted}
        masked={privacyMasked}
        selected={selected === e.key}
        onSelect={(k) => void openEntry(k)}
      />
    )
  }
  const groupHead = (id: string, title: string, count: number, onAdd?: () => void) => (
    <div className="gm-group-head">
      <button type="button" className="gm-group-toggle" aria-expanded={isOpen(id)} onClick={() => toggle(id)}>
        <IconChevron open={isOpen(id)} />
        <h3>{title}</h3>
        <span className="gm-count">{count}</span>
      </button>
      {onAdd && <button type="button" className="gm-btn is-quiet gm-group-add" onClick={onAdd}>记一条到这里</button>}
    </div>
  )

  const filterOptions: { id: ViewFilter; label: string; count: number }[] = [
    { id: 'all', label: '全部在用', count: counts.live },
    { id: 'pinned', label: '已固化', count: counts.pinned },
    { id: 'invalid', label: '已失效', count: counts.invalid },
  ]
  const visibleCount = tree.globalEntries.length
    + tree.modes.reduce((sum, m) => sum + m.modeEntries.length + m.workspaces.reduce((n, w) => n + w.entries.length, 0), 0)
    + tree.archived.length

  return (
    <div className={'gm-root' + (inspectorActive ? ' has-inspector' : '')}>
      <style>{STYLES}</style>
      <a className="gm-skip" href="#gm-memory-index">跳到记忆列表</a>

      <header className="gm-head">
        <div className="gm-identity">
          <span className="gm-mark"><IconMark /></span>
          <div className="gm-id-text">
            <div className="gm-title-line">
              <h1>记忆库</h1>
              <span className="gm-seal">三层隔离</span>
            </div>
            <p>全局 → 模式 → 工作空间；一条记忆一个 Markdown 文件。会话可见范围：全局 + 本模式 + 本工作空间。</p>
          </div>
        </div>
        <div className="gm-head-actions">
          {inv && <span className="gm-revision" title={inv.root}>本地索引 · r{inv.revision}</span>}
          <button
            type="button"
            className={'gm-btn' + (privacyMasked ? ' is-soft' : '')}
            aria-pressed={privacyMasked}
            title={counts.restricted > 0
              ? (privacyMasked ? `${counts.restricted} 条限制级记忆已遮蔽；点开直接显示` : '限制级记忆正在直接显示；点开重新遮蔽')
              : '文学限制级（成人档）书籍的记忆默认遮蔽；当前没有需要遮蔽的条目'}
            onClick={togglePrivacy}
          >
            <IconShield />
            <span className="gm-btn-label">{privacyMasked ? (counts.restricted > 0 ? `私密保护 · ${counts.restricted} 条已遮蔽` : '私密保护 · 开') : '私密保护 · 关'}</span>
          </button>
          <button type="button" className="gm-btn gm-refresh" aria-label="刷新记忆库" title="刷新" onClick={() => void reload()}>
            <IconRefresh />
            <span className="gm-btn-label">刷新</span>
          </button>
          <button type="button" className="gm-btn is-primary" onClick={() => startComposer()}>
            <IconPlus />
            <span>记一条</span>
          </button>
        </div>
      </header>

      {(notice || error) && (
        <div className="gm-alerts">
          {notice && <p className="gm-notice" role="status">{notice}</p>}
          {error && <p className="gm-error" role="alert">出错：{error}</p>}
        </div>
      )}

      {!inv && !error && (
        <div className="gm-loading" aria-label="正在读取记忆库">
          <div className="gm-loading-rail">
            <span className="gm-skeleton is-total" />
            <span className="gm-skeleton" />
            <span className="gm-skeleton" />
            <span className="gm-skeleton is-short" />
          </div>
          <div className="gm-loading-main">
            <span className="gm-skeleton is-search" />
            <span className="gm-skeleton is-heading" />
            <span className="gm-skeleton is-row" />
            <span className="gm-skeleton is-row" />
            <span className="gm-skeleton is-row is-short" />
          </div>
          <div className="gm-loading-reader">
            <span className="gm-skeleton is-reader-icon" />
            <span className="gm-skeleton is-heading" />
            <span className="gm-skeleton" />
            <span className="gm-skeleton is-short" />
          </div>
        </div>
      )}

      {inv && (
        <div className="gm-workspace">
          <aside className="gm-rail" aria-label="馆藏与检索状态">
            <section className="gm-rail-block gm-rail-overview">
              <div className="gm-rail-eyebrow">馆藏</div>
              <div className="gm-rail-total">
                <strong>{counts.live}</strong>
                <span>条在用记忆</span>
              </div>
              <div className="gm-metrics" role="status" aria-live="polite">
                <span className="gm-chip gm-metric"><strong>{counts.live}</strong> 在用</span>
                <span className="gm-chip gm-metric"><span>全局</span> <strong>{counts.global}</strong></span>
                <span className="gm-chip gm-metric"><span>模式</span> <strong>{counts.mode}</strong></span>
                <span className="gm-chip gm-metric"><span>工作空间</span> <strong>{counts.workspace}</strong></span>
                {counts.archived > 0 && <span className="gm-chip gm-metric"><span>回收站</span> <strong>{counts.archived}</strong></span>}
              </div>
            </section>

            <section className="gm-rail-block gm-rail-filters">
              <div className="gm-rail-eyebrow">浏览</div>
              <div className="gm-filter-list" role="group" aria-label="记忆筛选">
                {filterOptions.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={'gm-filter' + (viewFilter === f.id ? ' is-active' : '')}
                    aria-pressed={viewFilter === f.id}
                    onClick={() => setViewFilter(f.id)}
                  >
                    <span>{f.label}</span>
                    <span className="gm-filter-count">{f.count}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="gm-rail-block gm-rail-engine">
              <div className="gm-rail-eyebrow">检索状态</div>
              <div className="gm-arms">
                {arms.map(({ name, arm }) => (
                  <span
                    key={name}
                    className={'gm-chip is-arm' + (arm.on && arm.ready ? ' is-on' : '')}
                    title={arm.reason || arm.baseUrl || (arm.lastError || '')}
                  >
                    <i className="gm-arm-dot" aria-hidden="true" />
                    <span>{name} {arm.model || '未绑定'}{arm.on && !arm.ready ? '（未就绪' + (status ? '' : '…') + '）' : ''}</span>
                  </span>
                ))}
                {(status?.pendingVectors || inv.pendingVectors || 0) > 0 && (
                  <span className="gm-chip gm-pending">待向量化 {status?.pendingVectors ?? inv.pendingVectors}</span>
                )}
                {(inv.problems.length || 0) > 0 && (
                  <span className="gm-chip is-warn" title={inv.problems.map((p) => p.file + '：' + p.reason).join('\n')}>有 {inv.problems.length} 个文件读不出</span>
                )}
              </div>
            </section>

            <p className="gm-rail-foot" title={inv.root}><span>记忆根</span><code>{inv.root}</code></p>
          </aside>

          <main className="gm-main" id="gm-memory-index">
            <div className="gm-main-head">
              <div className="gm-search">
                <IconSearch />
                <input
                  ref={searchRef}
                  type="search"
                  aria-label="搜索记忆"
                  placeholder="搜索标题、摘要与正文"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && <button type="button" className="gm-btn is-quiet gm-clear" onClick={() => setQuery('')}>清除</button>}
                {searching ? <span className="gm-search-state">检索中…</span> : !query && <kbd title="按 / 聚焦检索">/</kbd>}
              </div>
            </div>

            <div className="gm-main-scroll">
              {hits && (
                <section className="gm-results" aria-label="检索结果" aria-busy={searching}>
                  <div className="gm-content-head">
                    <div>
                      <span className="gm-content-kicker">检索结果</span>
                      <h2 className="gm-section-title">{searching ? '检索中…' : `「${query.trim()}」的命中 ${hits.length} 条`}</h2>
                    </div>
                    <span className="gm-content-note">字面匹配 + 本地向量融合</span>
                  </div>
                  {hits.length === 0 && !searching && (
                    <div className="gm-no-results">
                      <span className="gm-no-results-mark"><IconSearch size={22} /></span>
                      <div>
                        <h3>没有相关的记忆</h3>
                        <p>试试更短的关键词，或清除检索后按层级浏览。</p>
                      </div>
                    </div>
                  )}
                  {hits.length > 0 && (
                    <div className="gm-hit-list">
                      {hits.map((h) => (
                        <div key={h.key} className="gm-hit">
                          {renderCard(h, true)}
                          <span
                            className="gm-score"
                            title={`融合分 ${h.score} · 向量余弦 ${h.dense} · 字面命中 ${h.coverage}${h.reranked ? ' · 已精排' : ''}`}
                          >
                            {h.reranked ? '精排' : '相关度'} {h.reranked ? h.score.toFixed(2) : h.dense > 0 ? h.dense.toFixed(2) : h.coverage.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {!hits && (
                <div className="gm-tree">
                  <div className="gm-content-head">
                    <div>
                      <span className="gm-content-kicker">{viewFilter === 'all' ? '三层目录' : '筛选视图'}</span>
                      <h2 className="gm-section-title">
                        {viewFilter === 'all' ? '全部记忆' : viewFilter === 'pinned' ? '已固化记忆' : '已失效记忆'}
                      </h2>
                    </div>
                    <span className="gm-content-note">{counts.modesWithItems} 个模式在使用记忆</span>
                  </div>

                  {counts.live === 0 && counts.archived === 0 && (
                    <div className="gm-empty">
                      <span className="gm-empty-mark"><IconBook /></span>
                      <div>
                        <h3>记忆库还是空的</h3>
                        <p>会话里模型会用 <code>remember</code> 提出要存的记忆，弹确认卡后才落盘；也可以在这里手写第一条。</p>
                      </div>
                      <button type="button" className="gm-btn is-primary" onClick={() => startComposer()}>记一条</button>
                    </div>
                  )}

                  {viewFilter !== 'all' && counts.live > 0 && visibleCount > 0 && (
                    <div className="gm-filter-note">
                      <span>当前只显示{viewFilter === 'pinned' ? '已固化' : '已失效'}条目</span>
                      <button type="button" className="gm-btn is-quiet" onClick={() => setViewFilter('all')}>显示全部</button>
                    </div>
                  )}

                  {viewFilter !== 'all' && counts.live > 0 && visibleCount === 0 && (
                    <div className="gm-filter-empty">
                      <span className="gm-filter-empty-mark"><IconBook size={21} /></span>
                      <div>
                        <h3>{viewFilter === 'pinned' ? '还没有已固化记忆' : '没有已失效记忆'}</h3>
                        <p>{viewFilter === 'pinned' ? '在条目详情里点「固化」，它的正文就会进入每场会话的记忆块。' : '被标为失效的旧口径会收在这里，仍可查阅或恢复。'}</p>
                      </div>
                      <button type="button" className="gm-btn" onClick={() => setViewFilter('all')}>显示全部</button>
                    </div>
                  )}

                  {(viewFilter === 'all' || tree.globalEntries.length > 0) && (
                    <section className="gm-group" aria-label="全局">
                      {groupHead('global', '全局', tree.globalEntries.length, () => startComposer({ level: 'global' }))}
                      {isOpen('global') && (
                        <div className="gm-list">
                          {tree.globalEntries.map((e) => renderCard(e))}
                          {tree.globalEntries.length === 0 && (
                            <p className="gm-muted gm-empty-line">还没有全局记忆。放这里的是跨板块通用的偏好与纪律。</p>
                          )}
                        </div>
                      )}
                    </section>
                  )}

                  {tree.modes.map((m) => (
                    <section key={m.mode} className="gm-group" aria-label={'模式 ' + m.label}>
                      {groupHead(
                        'mode:' + m.mode,
                        `模式 · ${m.label}`,
                        m.modeEntries.length + m.workspaces.reduce((n, w) => n + w.entries.length, 0),
                        () => startComposer({ level: 'mode', mode: m.mode }),
                      )}
                      {isOpen('mode:' + m.mode) && (
                        <>
                          <div className="gm-subhead">
                            <span>模式级</span>
                            <span className="gm-count">{m.modeEntries.length}</span>
                            <span className="gm-muted">本板块全部工作空间生效</span>
                          </div>
                          <div className="gm-list">
                            {m.modeEntries.map((e) => renderCard(e))}
                            {m.modeEntries.length === 0 && <p className="gm-muted gm-empty-line">无</p>}
                          </div>
                          <div className="gm-subhead gm-subhead-workspace">
                            <span>工作空间</span>
                            <span className="gm-count">{m.workspaces.length}</span>
                          </div>
                          {m.workspaces.map((w) => (
                            <div key={w.ws} className="gm-ws">
                              <button
                                type="button"
                                className="gm-ws-toggle"
                                aria-expanded={isOpen('ws:' + m.mode + '/' + w.ws)}
                                onClick={() => toggle('ws:' + m.mode + '/' + w.ws)}
                              >
                                <IconChevron open={isOpen('ws:' + m.mode + '/' + w.ws)} />
                                <span className="gm-ws-heading">
                                  <span className="gm-ws-name">{w.name}</span>
                                  <span className="gm-ws-path" title={w.path}>{w.path || w.ws}</span>
                                </span>
                                <span className="gm-count">{w.entries.length}</span>
                              </button>
                              {isOpen('ws:' + m.mode + '/' + w.ws) && (
                                <div className="gm-list">{w.entries.map((e) => renderCard(e))}</div>
                              )}
                            </div>
                          ))}
                          {m.workspaces.length === 0 && <p className="gm-muted gm-empty-line gm-ws-empty">这个模式还没有工作空间级记忆。</p>}
                        </>
                      )}
                    </section>
                  ))}

                  {tree.archived.length > 0 && (
                    <section className="gm-group" aria-label="回收站">
                      {groupHead('archived', '回收站', tree.archived.length)}
                      {isOpen('archived') && <div className="gm-list">{tree.archived.map((e) => renderCard(e, true))}</div>}
                    </section>
                  )}
                </div>
              )}
            </div>
          </main>

          <button type="button" className="gm-inspector-scrim" aria-label="收起阅读台" onClick={closeInspector} />

          <aside className="gm-inspector" aria-label="阅读与编辑">
            <button type="button" className="gm-btn gm-icon-btn gm-inspector-close" aria-label="关闭侧栏" title="关闭" onClick={closeInspector}>
              <IconClose />
            </button>

            {!composer && !selected && (
              <div className="gm-inspector-empty">
                <span className="gm-inspector-mark"><IconBook /></span>
                <span className="gm-content-kicker">阅读台</span>
                <h2>选择一条记忆</h2>
                <p>从中间索引打开条目，正文、来路、固化与归属操作都会在这里出现。按 <kbd>/</kbd> 可以直接检索。</p>
                <div className="gm-empty-facts" aria-label="当前记忆分布">
                  <div><span>全局</span><strong>{counts.global}</strong></div>
                  <div><span>模式级</span><strong>{counts.mode}</strong></div>
                  <div><span>工作空间</span><strong>{counts.workspace}</strong></div>
                </div>
              </div>
            )}

            {!composer && selected && (!detail || detail.key !== selected) && (
              <div className="gm-detail-loading" aria-label="正在读取记忆">
                <span className="gm-skeleton is-heading" />
                <span className="gm-skeleton" />
                <span className="gm-skeleton is-row" />
                <span className="gm-skeleton is-short" />
              </div>
            )}

            {composer && (
              <section className="gm-composer" aria-label="记一条">
                <div className="gm-panel-head">
                  <div>
                    <span className="gm-content-kicker">便签</span>
                    <h2>记下一条记忆</h2>
                  </div>
                  <button type="button" className="gm-btn gm-icon-btn" aria-label="关闭便签" title="关闭" onClick={() => setComposer(null)}>
                    <IconClose />
                  </button>
                </div>
                <p className="gm-composer-help">第一行写标题，第二行写一句摘要，其余写正文。摘要会出现在未来会话的小索引里。</p>
                <textarea
                  aria-label="便签"
                  rows={8}
                  autoFocus
                  placeholder={'第一行：标题\n第二行：一句摘要（索引里给未来会话看的那句）\n其余：正文'}
                  value={composer.text}
                  onChange={(e) => patchComposer({ text: e.target.value, near: null, error: '' })}
                />
                <div className="gm-composer-section">
                  <span className="gm-form-label">类型</span>
                  <div className="gm-switches">
                    <div className="gm-seg" role="group" aria-label="类型">
                      {TYPE_OPTIONS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={'gm-seg-item' + (composer.type === t.id ? ' is-active' : '')}
                          aria-pressed={composer.type === t.id}
                          onClick={() => patchComposer({ type: t.id })}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <label className="gm-check">
                      <input type="checkbox" checked={composer.pinned} onChange={(e) => patchComposer({ pinned: e.target.checked })} />
                      <span>固化到每场会话</span>
                    </label>
                  </div>
                </div>
                <div className="gm-composer-section">
                  <span className="gm-form-label">归属</span>
                  <div className="gm-fields">
                    <label className="gm-field">落点
                      <select value={composer.level} onChange={(e) => patchComposer({ level: e.target.value as Level, ws: '' })}>
                        <option value="global">全局</option>
                        <option value="mode">模式级</option>
                        <option value="workspace">工作空间</option>
                      </select>
                    </label>
                    {composer.level !== 'global' && (
                      <label className="gm-field">模式
                        <select value={composer.mode} onChange={(e) => patchComposer({ mode: e.target.value, ws: '' })}>
                          {(inv.modes || []).map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
                        </select>
                      </label>
                    )}
                    {composer.level === 'workspace' && (
                      <label className="gm-field">工作空间
                        <select value={composer.ws} onChange={(e) => patchComposer({ ws: e.target.value })}>
                          <option value="">选一个已有工作区</option>
                          {(inv.workspaces || []).filter((w) => w.mode === composer.mode).map((w) => <option key={w.ws} value={w.ws}>{w.name}（{w.path || w.ws}）</option>)}
                          <option value="__new__">新工作区（填路径）…</option>
                        </select>
                      </label>
                    )}
                    {composer.level === 'workspace' && composer.ws === '__new__' && (
                      <label className="gm-field">工作区路径
                        <input value={composer.wsPath} onChange={(e) => patchComposer({ wsPath: e.target.value })} placeholder="D:\项目\某本书" />
                      </label>
                    )}
                  </div>
                </div>
                <details className="gm-more">
                  <summary>引用键与标签</summary>
                  <div className="gm-fields">
                    <label className="gm-field">引用键（不给则从标题派生）
                      <input value={composer.name} onChange={(e) => patchComposer({ name: e.target.value })} placeholder="如 取费规矩" />
                    </label>
                    <label className="gm-field">标签（逗号分隔）
                      <input value={composer.tags} onChange={(e) => patchComposer({ tags: e.target.value })} />
                    </label>
                  </div>
                </details>
                {composer.near && (
                  <div className="gm-near" role="alert">
                    <div className="gm-near-title"><IconWarning /><span>与已有记忆高度相似，先确认一下</span></div>
                    {composer.near.map((n) => {
                      const nHidden = restrictedOf(n) && privacyMasked
                      return (
                        <div key={n.key} className="gm-near-row">
                          <strong>「{nHidden ? '限制级记忆' : n.title}」</strong>{!nHidden && <code>[MEM:{n.name}]</code>}
                          {!nHidden && <span className="gm-muted">{n.summary}</span>}
                          {nHidden && <span className="gm-muted">限制级 · 已遮蔽</span>}
                        </div>
                      )
                    })}
                  </div>
                )}
                {composer.error && <p className="gm-error gm-inline-error" role="alert">{composer.error}</p>}
                <div className="gm-actions gm-composer-actions">
                  {composer.near
                    ? <button type="button" className="gm-btn is-primary" disabled={composer.busy} onClick={() => void submitComposer(true)}>仍存为新条</button>
                    : <button type="button" className="gm-btn is-primary" disabled={composer.busy} onClick={() => void submitComposer(false)}>保存</button>}
                  {composer.near && (
                    <button
                      type="button"
                      className="gm-btn"
                      onClick={() => {
                        const k = composer.near?.[0]?.key
                        setComposer(null)
                        if (k) void openEntry(k).then(() => setEditing(true))
                      }}
                    >
                      改为编辑那条
                    </button>
                  )}
                  <button type="button" className="gm-btn is-quiet" onClick={() => setComposer(null)}>取消</button>
                </div>
              </section>
            )}

            {!composer && detail && detail.key === selected && (
              <section className="gm-detail" aria-label="记忆详情">
                <div className="gm-detail-head">
                  <span className="gm-detail-kicker"><i className={'gm-level-dot is-' + detail.level} aria-hidden="true" />{detailScope}</span>
                  {editing ? <h2>编辑记忆</h2> : <h2>{detailHidden ? '限制级记忆' : detail.title}</h2>}
                  {!editing && !detailHidden && detail.summary && <p className="gm-detail-summary">{detail.summary}</p>}
                </div>

                {detailHidden ? (
                  <>
                    <div className="gm-detail-mask" role="note" aria-label="限制级内容已遮蔽">
                      <span className="gm-detail-mask-mark"><IconShield size={20} /></span>
                      <p>这条记忆属于限制级书籍「{detail.wsName}」（{detailLevelText || '成人档'}），私密保护开着时标题、摘要与正文都不直接显示。</p>
                      <button type="button" className="gm-btn" onClick={() => revealEntry(detail.key)}>显示</button>
                    </div>
                    <p className="gm-detail-meta">
                      <span>{detailScope}</span>
                      <span>{ORIGIN_LABEL[detail.origin] || detail.origin} · {fmtDate(detail.created)} 建</span>
                      {detail.useCount > 0 && <span>用过 {detail.useCount} 次{detail.lastUsed ? ' · 最近 ' + fmtDate(detail.lastUsed) : ''}</span>}
                    </p>
                  </>
                ) : editing ? (
                  <div className="gm-form gm-edit-form">
                    <label>标题<input id="gm-edit-title" defaultValue={detail.title} /></label>
                    <label>一句摘要<input id="gm-edit-summary" defaultValue={detail.summary} placeholder="索引里给未来会话看的那句" /></label>
                    <label>正文<textarea id="gm-edit-body" rows={10} defaultValue={detail.body} /></label>
                    <label>标签（逗号分隔）<input id="gm-edit-tags" defaultValue={detail.tags.join(', ')} /></label>
                    <div className="gm-actions">
                      <button type="button" className="gm-btn is-primary" onClick={() => void saveEdit()}>保存修改</button>
                      <button type="button" className="gm-btn" onClick={() => setEditing(false)}>取消</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="gm-detail-body-wrap">
                      <div className="gm-detail-body">{renderMemoryBody(detail.body)}</div>
                    </div>
                    <p className="gm-detail-meta">
                      <code>[MEM:{detail.name}]</code>
                      <span>{detailScope}</span>
                      {detail.tags.length > 0 && <span>{detail.tags.join(' · ')}</span>}
                      <span>{ORIGIN_LABEL[detail.origin] || detail.origin} · {fmtDate(detail.created)} 建</span>
                      {detail.useCount > 0 && <span>用过 {detail.useCount} 次{detail.lastUsed ? ' · 最近 ' + fmtDate(detail.lastUsed) : ''}</span>}
                      <span title={detail.path}>文件 {detail.path.split(/[\\/]/).slice(-2).join('/')}</span>
                    </p>
                    {detail.status === 'invalid' && (
                      <p className="gm-detail-warn">这条记忆已失效{detail.invalidReason ? '：' + detail.invalidReason : ''}{detail.supersededBy ? '；取代它的是 ' + detail.supersededBy : ''}。注入与检索都不再带它。</p>
                    )}
                    {detail.status === 'archived' && (
                      <p className="gm-detail-note">这条记忆在回收站中。移出回收站后才会重新进入目录、检索与注入范围。</p>
                    )}
                    {moving ? (
                      <div className="gm-form gm-inline gm-subform">
                        <div className="gm-fields">
                          <label>移到
                            <select value={moveLevel} onChange={(e) => setMoveLevel(e.target.value as Level)}>
                              <option value="global">全局</option>
                              <option value="mode">模式级</option>
                              <option value="workspace">工作空间</option>
                            </select>
                          </label>
                          {moveLevel !== 'global' && (
                            <label>模式
                              <select value={moveMode} onChange={(e) => { setMoveMode(e.target.value); setMoveWs('') }}>
                                {(inv.modes || []).map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
                              </select>
                            </label>
                          )}
                          {moveLevel === 'workspace' && (
                            <label>工作空间
                              <select value={moveWs} onChange={(e) => setMoveWs(e.target.value)}>
                                {(inv.workspaces || []).filter((w) => w.mode === moveMode).map((w) => <option key={w.ws} value={w.ws}>{w.name}</option>)}
                              </select>
                            </label>
                          )}
                        </div>
                        <div className="gm-actions">
                          <button type="button" className="gm-btn is-primary" onClick={() => void act(() => rpc('move', { key: detail.key, level: moveLevel, mode: moveMode, ws: moveWs }), '已移动归属').then((ok) => { if (ok) setMoving(false) })}>确认移动</button>
                          <button type="button" className="gm-btn" onClick={() => setMoving(false)}>取消</button>
                        </div>
                      </div>
                    ) : invalidating ? (
                      <div className="gm-form gm-inline gm-subform">
                        <label>失效原因<input id="gm-invalidate-reason" placeholder="为什么不再成立（可留空）" /></label>
                        <div className="gm-actions">
                          <button type="button" className="gm-btn is-primary" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'invalidate', reason: (document.getElementById('gm-invalidate-reason') as HTMLInputElement | null)?.value || '' }), '已标为失效').then((ok) => { if (ok) setInvalidating(false) })}>确认失效</button>
                          <button type="button" className="gm-btn" onClick={() => setInvalidating(false)}>取消</button>
                        </div>
                      </div>
                    ) : (
                      <div className="gm-detail-actions">
                        {detail.status !== 'archived' && <button type="button" className="gm-btn is-soft" onClick={() => setEditing(true)}>编辑</button>}
                        <button type="button" className="gm-btn" onClick={() => void act(() => rpc('setPinned', { key: detail.key, pinned: !detail.pinned }), detail.pinned ? '已取消固化' : '已固化')}>
                          <IconPin />{detail.pinned ? '取消固化' : '固化'}
                        </button>
                        {detail.status === 'invalid'
                          ? <button type="button" className="gm-btn" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'restore' }), '已恢复有效')}>恢复有效</button>
                          : detail.status !== 'archived' && <button type="button" className="gm-btn" onClick={() => setInvalidating(true)}>标为失效</button>}
                        {detail.status !== 'archived' && <button type="button" className="gm-btn" onClick={() => { setMoveLevel(detail.level); setMoveMode(detail.mode || inv.modes[0]?.mode || ''); setMoveWs(detail.ws); setMoving(true) }}>移动归属</button>}
                        {detail.status === 'archived'
                          ? <button type="button" className="gm-btn" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'unarchive' }), '已移出回收站')}>移出回收站</button>
                          : <button type="button" className="gm-btn is-danger-quiet" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'archive' }), '已移入回收站')}>移入回收站</button>}
                        {detail.status === 'archived' && (
                          purgeKey === detail.key
                            ? <button type="button" className="gm-btn is-danger" onClick={() => void act(() => rpc('purge', { key: detail.key }), '已彻底删除').then((ok) => { if (ok) { selectedRef.current = null; setSelected(null); setDetail(null) } })}>确认彻底删除</button>
                            : <button type="button" className="gm-btn is-danger-quiet" onClick={() => setPurgeKey(detail.key)}>彻底删除…</button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            <details className="gm-preview" open={previewOpen} onToggle={(e) => setPreviewOpen((e.target as HTMLDetailsElement).open)}>
              <summary>
                <span className="gm-preview-title"><IconEye />会话视角</span>
                <span className="gm-preview-hint">看某场会话开头会带上什么</span>
              </summary>
              <div className="gm-preview-body">
                <p className="gm-preview-desc">只预览三层隔离后的结果，不会写入或改变任何记忆。</p>
                <div className="gm-fields">
                  <label className="gm-field">模式
                    <select value={previewMode} onChange={(e) => { setPreviewMode(e.target.value); setPreviewWs('') }}>
                      <option value="">（无预设：只看全局）</option>
                      {inv.modes.map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
                    </select>
                  </label>
                  <label className="gm-field">工作空间
                    <select value={previewWs} onChange={(e) => setPreviewWs(e.target.value)}>
                      <option value="">（无工作区）</option>
                      {inv.workspaces.filter((w) => w.mode === previewMode).map((w) => <option key={w.ws} value={w.ws}>{w.name}（{w.path || w.ws}）</option>)}
                    </select>
                  </label>
                </div>
                <button type="button" className="gm-btn" onClick={() => { setPreviewRevealed(false); void runPreview() }}>预览</button>
                {preview && (
                  <>
                    <p className="gm-muted gm-preview-visible">
                      {preview.visible.length} 条可见：
                      {preview.visible.map((e) => (restrictedOf(e) && privacyMasked && !previewRevealed ? '限制级记忆' : e.title)).join('、') || '无'}
                    </p>
                    {previewMasked ? (
                      <div className="gm-detail-mask" role="note" aria-label="注入块已遮蔽">
                        <span className="gm-detail-mask-mark"><IconShield size={20} /></span>
                        <p>这个会话的注入块含 {previewRestrictedCount} 条限制级记忆，私密保护开着时不直接显示；会话里模型仍按三层隔离正常拿到。</p>
                        <button type="button" className="gm-btn" onClick={() => setPreviewRevealed(true)}>显示</button>
                      </div>
                    ) : (
                      <pre className="gm-pre">{preview.text || '（这个会话没有可见记忆，不注入记忆块）'}</pre>
                    )}
                  </>
                )}
              </div>
            </details>
          </aside>
        </div>
      )}
    </div>
  )
}

const STYLES = `
.gm-root{
  --gm-paper:var(--dsw-alias-bg-base);
  --gm-rail:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 56%,var(--gm-paper));
  --gm-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 72%,var(--gm-paper));
  --gm-panel-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,var(--gm-paper));
  --gm-ink:var(--dsw-alias-label-primary);
  --gm-secondary:color-mix(in srgb,var(--gm-ink) 78%,var(--gm-paper));
  --gm-muted:color-mix(in srgb,var(--gm-ink) 60%,var(--gm-paper));
  --gm-faint:color-mix(in srgb,var(--gm-ink) 40%,var(--gm-paper));
  --gm-line:color-mix(in srgb,var(--gm-ink) 10%,transparent);
  --gm-line-strong:color-mix(in srgb,var(--gm-ink) 18%,transparent);
  --gm-accent:var(--dsw-alias-state-business-primary);
  --gm-accent-ink:color-mix(in srgb,var(--gm-accent) 76%,var(--gm-ink));
  --gm-accent-wash:color-mix(in srgb,var(--gm-accent) 9%,transparent);
  --gm-accent-wash-strong:color-mix(in srgb,var(--gm-accent) 16%,transparent);
  --gm-on-accent:var(--gm-paper);
  --gm-danger:var(--dsw-alias-state-error-primary);
  --gm-danger-wash:color-mix(in srgb,var(--gm-danger) 10%,transparent);
  --gm-ok:var(--dsw-alias-state-success-primary);
  --gm-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 5%,transparent),0 16px 42px color-mix(in srgb,var(--gm-ink) 8%,transparent);
  --gm-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gm-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  position:relative;width:100%;height:100%;min-height:0;overflow:hidden;display:flex;flex-direction:column;
  container-type:inline-size;container-name:gaea-memory;
  color:var(--gm-ink);font-family:var(--gm-sans);font-size:13px;line-height:1.5;font-variant-numeric:tabular-nums;
  background:
    radial-gradient(circle at 14% -12%,color-mix(in srgb,var(--gm-accent) 8%,transparent),transparent 34%),
    linear-gradient(180deg,color-mix(in srgb,var(--gm-paper) 94%,var(--gm-panel)),var(--gm-paper));
}
.gm-root *,.gm-root *::before,.gm-root *::after{box-sizing:border-box;}
.gm-root button,.gm-root input,.gm-root select,.gm-root textarea{font:inherit;color:inherit;}
.gm-root button{cursor:pointer;}
.gm-root :is(button,input,select,textarea,summary,[tabindex]):focus-visible{outline:2px solid var(--gm-accent);outline-offset:2px;}
.gm-root ::selection{background:color-mix(in srgb,var(--gm-accent) 24%,transparent);}
.gm-skip{position:absolute;left:14px;top:-48px;z-index:80;padding:8px 12px;border-radius:9px;background:var(--gm-ink);color:var(--gm-paper);text-decoration:none;transition:top .16s ease;}
.gm-skip:focus{top:12px;}

/* 顶部：身份与仅有的两枚动作 */
.gm-head{position:relative;z-index:20;flex:none;display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;padding:16px 192px 15px 24px;border-bottom:1px solid var(--gm-line);background:color-mix(in srgb,var(--gm-panel-strong) 84%,var(--gm-paper));}
.gm-identity{min-width:0;display:flex;align-items:center;gap:13px;}
.gm-mark{flex:none;width:42px;height:42px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--gm-accent) 24%,var(--gm-line));border-radius:12px;background:linear-gradient(145deg,var(--gm-accent-wash-strong),var(--gm-panel-strong));color:var(--gm-accent-ink);box-shadow:inset 0 1px 0 color-mix(in srgb,white 36%,transparent);}
.gm-id-text{min-width:0;}
.gm-title-line{display:flex;align-items:center;gap:10px;min-width:0;}
.gm-id-text h1{margin:0;font-size:27px;font-weight:720;letter-spacing:-.035em;line-height:1.08;}
.gm-seal{flex:none;padding:2px 7px;border:1px solid var(--gm-line-strong);border-radius:6px;color:var(--gm-muted);font-size:10.5px;font-weight:650;letter-spacing:.04em;}
.gm-id-text p{margin:5px 0 0;max-width:76ch;color:var(--gm-muted);font-size:11.5px;line-height:1.55;text-wrap:pretty;}
.gm-head-actions{display:flex;align-items:center;gap:8px;flex:none;}
.gm-revision{display:inline-flex;align-items:center;min-height:28px;padding:0 7px;color:var(--gm-muted);font-size:11px;white-space:nowrap;}
.gm-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-panel-strong);color:var(--gm-secondary);font-size:12.5px;font-weight:600;white-space:nowrap;transition:background .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease,transform .12s ease;}
.gm-btn:hover{border-color:color-mix(in srgb,var(--gm-accent) 50%,var(--gm-line-strong));background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-btn:active{transform:translateY(1px);}
.gm-btn:disabled{opacity:.5;cursor:default;transform:none;}
.gm-btn.is-primary{border-color:var(--gm-accent);background:var(--gm-accent);color:var(--gm-on-accent);box-shadow:0 7px 20px color-mix(in srgb,var(--gm-accent) 20%,transparent);}
.gm-btn.is-primary:hover{border-color:color-mix(in srgb,var(--gm-accent) 88%,var(--gm-ink));background:color-mix(in srgb,var(--gm-accent) 88%,var(--gm-ink));color:var(--gm-on-accent);}
.gm-btn.is-soft{border-color:color-mix(in srgb,var(--gm-accent) 32%,var(--gm-line));background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-btn.is-quiet{min-height:30px;padding:0 8px;border-color:transparent;background:transparent;color:var(--gm-muted);box-shadow:none;}
.gm-btn.is-quiet:hover{background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-btn.is-danger{color:var(--gm-danger);border-color:color-mix(in srgb,var(--gm-danger) 58%,transparent);background:var(--gm-danger-wash);}
.gm-btn.is-danger:hover{background:color-mix(in srgb,var(--gm-danger) 16%,transparent);color:var(--gm-danger);}
.gm-btn.is-danger-quiet{color:var(--gm-danger);border-color:color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));}
.gm-btn.is-danger-quiet:hover{border-color:color-mix(in srgb,var(--gm-danger) 52%,transparent);background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-icon-btn{width:36px;padding:0;flex:none;}
.gm-skeleton{display:block;height:12px;border-radius:7px;background:color-mix(in srgb,var(--gm-ink) 9%,transparent);animation:gm-pulse 1.4s ease-in-out infinite;}
.gm-skeleton.is-total{width:86px;height:30px;margin-bottom:18px;}
.gm-skeleton.is-short{width:56%;}
.gm-skeleton.is-heading{width:46%;height:20px;margin:8px 0 12px;}
.gm-skeleton.is-search{width:100%;height:44px;border-radius:13px;margin-bottom:24px;}
.gm-skeleton.is-row{width:100%;height:78px;border-radius:14px;margin-bottom:10px;}
.gm-skeleton.is-reader-icon{width:48px;height:48px;border-radius:14px;margin-bottom:22px;}

/* 通知浮层 */
.gm-alerts{position:absolute;z-index:45;top:74px;right:22px;display:flex;flex-direction:column;align-items:flex-end;gap:7px;max-width:min(420px,calc(100% - 28px));pointer-events:none;}
.gm-notice,.gm-error{margin:0;padding:9px 12px;border-radius:10px;font-size:12px;line-height:1.45;box-shadow:var(--gm-shadow);pointer-events:auto;text-wrap:pretty;}
.gm-notice{border:1px solid color-mix(in srgb,var(--gm-accent) 34%,var(--gm-line));background:var(--gm-panel-strong);color:var(--gm-accent-ink);}
.gm-error{border:1px solid color-mix(in srgb,var(--gm-danger) 36%,var(--gm-line));background:var(--gm-panel-strong);color:var(--gm-danger);}
.gm-muted{color:var(--gm-muted);}
.gm-count{display:inline-flex;align-items:center;justify-content:center;min-width:23px;height:20px;padding:0 7px;border-radius:7px;background:color-mix(in srgb,var(--gm-ink) 7%,transparent);color:var(--gm-muted);font-size:10.5px;font-weight:650;font-variant-numeric:tabular-nums;}

/* 主体骨架 */
.gm-workspace{position:relative;flex:1;min-height:0;min-width:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-rail{min-width:0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:24px;padding:22px 16px 20px;border-right:1px solid var(--gm-line);background:linear-gradient(180deg,var(--gm-rail),color-mix(in srgb,var(--gm-rail) 72%,var(--gm-paper)));}
.gm-rail-block{min-width:0;}
.gm-rail-eyebrow{margin:0 0 10px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.09em;}
.gm-rail-total{display:flex;align-items:baseline;gap:7px;margin-bottom:14px;}
.gm-rail-total strong{font-size:36px;font-weight:720;letter-spacing:-.055em;line-height:1;}
.gm-rail-total span{color:var(--gm-muted);font-size:11.5px;}
.gm-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;}
.gm-chip{display:inline-flex;align-items:center;gap:5px;min-width:0;color:var(--gm-muted);font-size:11px;line-height:1.35;}
.gm-chip strong{color:var(--gm-ink);font-weight:680;}
.gm-metric{justify-content:space-between;min-height:34px;padding:0 9px;border:1px solid var(--gm-line);border-radius:9px;background:color-mix(in srgb,var(--gm-panel) 66%,transparent);}
.gm-metric:last-child:nth-child(odd){grid-column:1/-1;}
.gm-filter-list{display:flex;flex-direction:column;gap:3px;}
.gm-filter{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:36px;padding:0 9px;border:0;border-radius:9px;background:transparent;color:var(--gm-secondary);text-align:left;font-size:12px;transition:background .15s ease,color .15s ease;}
.gm-filter:hover{background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-filter.is-active{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);font-weight:660;}
.gm-filter-count{color:var(--gm-muted);font-size:10.5px;font-variant-numeric:tabular-nums;}
.gm-filter.is-active .gm-filter-count{color:var(--gm-accent-ink);}
.gm-arms{display:flex;flex-direction:column;align-items:flex-start;gap:9px;}
.gm-chip.is-arm{align-items:flex-start;gap:7px;white-space:normal;font-size:10.5px;line-height:1.45;}
.gm-arm-dot{flex:none;width:7px;height:7px;margin-top:4px;border-radius:50%;background:var(--gm-faint);box-shadow:0 0 0 3px color-mix(in srgb,var(--gm-ink) 5%,transparent);}
.gm-chip.is-arm.is-on{color:var(--gm-secondary);}
.gm-chip.is-arm.is-on .gm-arm-dot{background:var(--gm-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gm-ok) 13%,transparent);}
.gm-chip.is-warn{color:var(--gm-danger);}
.gm-pending{padding:5px 8px;border:1px solid var(--gm-line);border-radius:8px;background:var(--gm-panel);}
.gm-rail-foot{display:flex;flex-direction:column;gap:5px;margin:auto 0 0;color:var(--gm-faint);font-size:9.5px;}
.gm-rail-foot span{font-weight:650;letter-spacing:.05em;}
.gm-rail-foot code{font-family:var(--gm-mono);font-size:9.5px;line-height:1.55;overflow-wrap:anywhere;}

/* 中栏：检索与连续索引 */
.gm-main{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:color-mix(in srgb,var(--gm-paper) 94%,var(--gm-panel));}
.gm-main-head{flex:none;padding:16px 22px 14px;border-bottom:1px solid var(--gm-line);background:color-mix(in srgb,var(--gm-paper) 92%,var(--gm-panel));}
.gm-search{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px 0 14px;border:1px solid var(--gm-line-strong);border-radius:13px;background:var(--gm-panel-strong);box-shadow:inset 0 1px 0 color-mix(in srgb,white 26%,transparent),0 1px 2px color-mix(in srgb,var(--gm-ink) 4%,transparent);transition:border-color .16s ease,box-shadow .16s ease;}
.gm-search:focus-within{border-color:color-mix(in srgb,var(--gm-accent) 68%,var(--gm-line));box-shadow:0 0 0 3px var(--gm-accent-wash),inset 0 1px 0 color-mix(in srgb,white 30%,transparent);}
.gm-search>svg{flex:none;color:var(--gm-muted);}
.gm-search input{flex:1;min-width:0;height:40px;padding:0;border:0;outline:0!important;background:transparent;color:var(--gm-ink);font-size:13.5px;}
.gm-search input::placeholder{color:var(--gm-muted);opacity:.84;}
.gm-search input::-webkit-search-cancel-button{display:none;}
.gm-search kbd,.gm-inspector-empty kbd{display:inline-grid;place-items:center;min-width:23px;height:23px;padding:0 6px;border:1px solid var(--gm-line-strong);border-bottom-width:2px;border-radius:6px;background:var(--gm-paper);color:var(--gm-muted);font-family:var(--gm-mono);font-size:10.5px;line-height:1;}
.gm-search-state{flex:none;color:var(--gm-muted);font-size:11px;white-space:nowrap;}
.gm-clear{min-height:29px!important;}
.gm-main-scroll{flex:1;min-height:0;overflow-y:auto;scroll-behavior:smooth;padding:22px 22px 52px;}
.gm-content-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:15px;padding:0 2px;}
.gm-content-kicker{display:block;margin-bottom:4px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.08em;}
.gm-section-title{margin:0;font-size:19px;font-weight:700;letter-spacing:-.025em;line-height:1.25;text-wrap:balance;}
.gm-content-note{flex:none;padding-bottom:2px;color:var(--gm-muted);font-size:10.5px;white-space:nowrap;}
.gm-tree{display:flex;flex-direction:column;gap:29px;}
.gm-group{min-width:0;}
.gm-group-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:30px;margin-bottom:8px;padding:0 1px;}
.gm-group-toggle{display:inline-flex;align-items:center;gap:8px;min-width:0;min-height:30px;padding:2px 4px;border:0;border-radius:8px;background:transparent;text-align:left;}
.gm-group-toggle:hover{background:color-mix(in srgb,var(--gm-ink) 4%,transparent);}
.gm-group-toggle h3{margin:0;font-size:13px;font-weight:700;letter-spacing:-.005em;color:var(--gm-secondary);}
.gm-group-toggle:hover h3{color:var(--gm-ink);}
.gm-chevron{flex:none;color:var(--gm-muted);transition:transform .18s ease;}
.gm-chevron.is-open{transform:rotate(90deg);}
.gm-group-add{min-height:28px!important;padding:0 7px!important;font-size:11px!important;}
.gm-subhead{display:flex;align-items:center;gap:8px;min-height:27px;padding:4px 2px 5px 5px;color:var(--gm-secondary);font-size:11px;font-weight:660;}
.gm-subhead .gm-muted{font-weight:400;font-size:10.5px;}
.gm-subhead-workspace{margin-top:10px;}
.gm-list{display:flex;flex-direction:column;gap:0;overflow:hidden;border:1px solid var(--gm-line);border-radius:15px;background:var(--gm-panel);box-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 3%,transparent);}
.gm-list>.gm-empty-line{border:0;}
.gm-card{position:relative;display:block;width:100%;min-width:0;padding:14px 15px 13px 18px;border:0;border-bottom:1px solid var(--gm-line);border-radius:0;background:transparent;color:var(--gm-ink);text-align:left;transition:background .15s ease,box-shadow .15s ease,opacity .15s ease;}
.gm-card:last-child{border-bottom:0;}
.gm-card::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:2px;border-radius:2px;background:var(--gm-accent);opacity:.34;transform:scaleY(.58);transform-origin:center;transition:transform .18s ease,opacity .18s ease,background .18s ease;}
.gm-card.is-global::before{opacity:.92;transform:scaleY(1);}
.gm-card.is-mode::before{opacity:.62;}
.gm-card.is-workspace::before{opacity:.38;}
.gm-card:hover{background:color-mix(in srgb,var(--gm-accent-wash) 62%,var(--gm-panel-strong));}
.gm-card:hover::before,.gm-card.is-selected::before{opacity:1;transform:scaleY(1);}
.gm-card.is-selected{background:var(--gm-accent-wash-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 20%,transparent);}
.gm-card.is-invalid{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-danger) 24%,transparent);opacity:.82;}
.gm-card.is-masked{border-style:dashed;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 16%,transparent);}
.gm-card.is-masked .gm-card-title strong{color:color-mix(in srgb,var(--gm-ink) 66%,var(--gm-paper));letter-spacing:.02em;}
.gm-state.is-restricted{border-color:color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));background:var(--gm-accent-wash);color:var(--gm-accent-ink);font-weight:620;}
.gm-card.is-archived{opacity:.58;}
.gm-card.is-archived:hover,.gm-card.is-selected{opacity:1;}
.gm-card-main{display:flex;flex-direction:column;gap:4px;min-width:0;}
.gm-card-title{display:flex;align-items:center;flex-wrap:wrap;gap:5px 9px;min-width:0;}
.gm-card-title strong{font-size:13.5px;font-weight:670;letter-spacing:-.012em;line-height:1.45;color:var(--gm-ink);overflow-wrap:anywhere;text-wrap:pretty;}
.gm-pin{display:inline-flex;align-items:center;gap:3px;color:var(--gm-accent-ink);font-size:10px;font-weight:650;white-space:nowrap;}
.gm-state{padding:1px 6px;border:1px solid var(--gm-line);border-radius:6px;background:color-mix(in srgb,var(--gm-ink) 4%,transparent);color:var(--gm-muted);font-size:10px;line-height:1.45;white-space:nowrap;}
.gm-card-summary{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--gm-secondary);font-size:12px;line-height:1.55;overflow-wrap:anywhere;text-wrap:pretty;}
.gm-card-meta{display:flex;flex-wrap:wrap;gap:2px 10px;color:var(--gm-muted);font-size:10.5px;line-height:1.45;}
.gm-state-reason{color:var(--gm-danger);}
.gm-ws{position:relative;margin:3px 0 8px 18px;padding-left:13px;border-left:1px solid var(--gm-line-strong);}
.gm-ws-toggle{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;width:100%;min-height:49px;padding:6px 4px 7px;border:0;border-radius:9px;background:transparent;text-align:left;}
.gm-ws-toggle:hover{background:color-mix(in srgb,var(--gm-ink) 4%,transparent);}
.gm-ws-heading{display:flex;flex-direction:column;gap:2px;min-width:0;}
.gm-ws-name{color:var(--gm-secondary);font-size:12px;font-weight:670;}
.gm-ws-path{overflow:hidden;color:var(--gm-muted);font-family:var(--gm-mono);font-size:9.5px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;}
.gm-ws>.gm-list{border-radius:13px;}
.gm-ws>.gm-list>.gm-card{padding-top:12px;padding-bottom:12px;}
.gm-empty-line{margin:0;padding:14px 15px;font-size:11.5px;line-height:1.6;}
.gm-ws-empty{padding-left:4px;}
.gm-empty{display:flex;align-items:flex-start;gap:15px;padding:24px;border:1px solid var(--gm-line);border-radius:17px;background:var(--gm-panel);box-shadow:var(--gm-shadow);}
.gm-empty-mark{flex:none;width:46px;height:46px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--gm-accent) 25%,var(--gm-line));border-radius:13px;background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-empty h3,.gm-no-results h3,.gm-filter-empty h3{margin:0 0 4px;font-size:15px;font-weight:690;letter-spacing:-.015em;}
.gm-empty p,.gm-no-results p,.gm-filter-empty p{margin:0;max-width:56ch;color:var(--gm-muted);font-size:12px;line-height:1.65;text-wrap:pretty;}
.gm-empty code{font-family:var(--gm-mono);font-size:11px;padding:1px 5px;border-radius:5px;background:color-mix(in srgb,var(--gm-ink) 7%,transparent);}
.gm-empty>.gm-btn{margin-left:auto;flex:none;align-self:center;}
.gm-filter-note{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:-13px;padding:8px 10px 8px 12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-accent-wash);color:var(--gm-secondary);font-size:11px;}
.gm-results{min-width:0;}
.gm-no-results,.gm-filter-empty{display:flex;align-items:flex-start;gap:14px;padding:28px;border:1px dashed var(--gm-line-strong);border-radius:16px;background:var(--gm-panel);}
.gm-no-results-mark,.gm-filter-empty-mark{flex:none;width:42px;height:42px;display:grid;place-items:center;border-radius:12px;background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-filter-empty>.gm-btn{flex:none;align-self:center;margin-left:auto;}
.gm-hit-list{display:flex;flex-direction:column;gap:10px;}
.gm-hit{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:11px;}
.gm-hit .gm-card{overflow:hidden;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-panel);}
.gm-hit .gm-card:last-child{border-bottom:1px solid var(--gm-line);}
.gm-hit .gm-card:hover{border-color:color-mix(in srgb,var(--gm-accent) 28%,var(--gm-line));}
.gm-hit .gm-card.is-selected{border-color:color-mix(in srgb,var(--gm-accent) 45%,var(--gm-line));box-shadow:0 0 0 2px var(--gm-accent-wash);}
.gm-score{min-width:72px;padding:6px 8px;border:1px solid var(--gm-line);border-radius:8px;background:var(--gm-panel);color:var(--gm-muted);font-family:var(--gm-mono);font-size:9.5px;line-height:1.3;text-align:center;white-space:nowrap;}

/* 右栏：阅读台 / 便签 / 会话视角 */
.gm-inspector{position:relative;min-width:0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:16px;padding:22px 20px 38px;border-left:1px solid var(--gm-line);background:linear-gradient(180deg,color-mix(in srgb,var(--gm-panel) 84%,var(--gm-paper)),var(--gm-paper) 66%);}
.gm-inspector-close,.gm-inspector-scrim{display:none;}
.gm-inspector-empty{display:flex;flex-direction:column;justify-content:center;min-height:calc(100% - 90px);max-width:340px;padding:8px 8px 48px;}
.gm-inspector-mark{width:50px;height:50px;display:grid;place-items:center;margin-bottom:25px;border:1px solid color-mix(in srgb,var(--gm-accent) 24%,var(--gm-line));border-radius:15px;background:var(--gm-accent-wash);color:var(--gm-accent-ink);box-shadow:inset 0 1px 0 color-mix(in srgb,white 34%,transparent);}
.gm-inspector-empty h2{margin:0 0 8px;font-size:23px;font-weight:710;letter-spacing:-.035em;line-height:1.15;}
.gm-inspector-empty>p{margin:0;color:var(--gm-muted);font-size:12.5px;line-height:1.72;text-wrap:pretty;}
.gm-empty-facts{display:flex;flex-direction:column;gap:0;margin-top:27px;border-top:1px solid var(--gm-line);}
.gm-empty-facts>div{display:flex;align-items:center;justify-content:space-between;min-height:39px;border-bottom:1px solid var(--gm-line);color:var(--gm-muted);font-size:11.5px;}
.gm-empty-facts strong{color:var(--gm-ink);font-size:12.5px;font-weight:680;}
.gm-detail-loading{display:flex;flex-direction:column;gap:8px;padding:10px 2px;}
.gm-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;}
.gm-panel-head h2,.gm-detail-head h2{margin:0;font-weight:710;letter-spacing:-.03em;line-height:1.24;text-wrap:balance;}
.gm-panel-head h2{font-size:23px;}
.gm-detail{display:flex;flex-direction:column;gap:16px;min-width:0;}
.gm-detail-head{display:flex;flex-direction:column;gap:4px;padding:0 2px;}
.gm-detail-kicker{display:inline-flex;align-items:center;gap:7px;color:var(--gm-muted);font-size:10.5px;font-weight:670;letter-spacing:.035em;}
.gm-level-dot{width:7px;height:7px;border-radius:50%;background:var(--gm-accent);box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-level-dot.is-mode{opacity:.7;}
.gm-level-dot.is-workspace{opacity:.46;}
.gm-detail-head h2{margin-top:5px;font-size:24px;}
.gm-detail-summary{margin:4px 0 0;color:var(--gm-secondary);font-size:12.5px;line-height:1.6;text-wrap:pretty;}
.gm-detail-body-wrap{position:relative;padding:21px 21px 23px;border:1px solid var(--gm-line);border-radius:16px;background:var(--gm-panel-strong);box-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 4%,transparent),0 12px 34px color-mix(in srgb,var(--gm-ink) 5%,transparent);}
.gm-detail-body-wrap::before{content:"";position:absolute;left:21px;top:0;width:42px;height:2px;border-radius:0 0 2px 2px;background:var(--gm-accent);}
.gm-detail-body{display:flex;flex-direction:column;gap:10px;color:var(--gm-ink);font-size:14px;line-height:1.78;overflow-wrap:anywhere;text-wrap:pretty;}
.gm-detail-body p{margin:0;}
.gm-detail-body :is(h3,h4,h5){margin:9px 0 0;font-weight:710;letter-spacing:-.022em;line-height:1.35;}
.gm-detail-body h3{font-size:18px;}
.gm-detail-body h4{font-size:16px;}
.gm-detail-body h5{font-size:14.5px;}
.gm-detail-body :is(ul,ol){display:flex;flex-direction:column;gap:6px;margin:0;padding-left:1.35em;}
.gm-detail-body li{padding-left:2px;}
.gm-detail-body li::marker{color:var(--gm-accent-ink);font-weight:700;}
.gm-detail-body blockquote{margin:2px 0;padding:5px 0 5px 12px;border-left:2px solid color-mix(in srgb,var(--gm-accent) 55%,var(--gm-line));color:var(--gm-secondary);}
.gm-detail-body strong{font-weight:710;color:var(--gm-ink);}
.gm-detail-body code{font-family:var(--gm-mono);font-size:.88em;padding:1px 5px;border:1px solid var(--gm-line);border-radius:5px;background:var(--gm-paper);}
.gm-md-pre{max-width:100%;overflow:auto;margin:3px 0;padding:12px 13px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);font-family:var(--gm-mono);font-size:11px;line-height:1.65;white-space:pre;}
.gm-md-pre code{padding:0;border:0;background:transparent;font-size:inherit;}
.gm-detail-meta{display:flex;flex-wrap:wrap;gap:6px 11px;margin:0;color:var(--gm-muted);font-size:10.5px;line-height:1.55;}
.gm-detail-meta code{font-family:var(--gm-mono);font-size:10.5px;padding:2px 6px;border:1px solid var(--gm-line);border-radius:6px;background:var(--gm-panel);color:var(--gm-secondary);}
.gm-detail-warn,.gm-detail-note{margin:0;padding:12px 13px;border-radius:11px;font-size:11.5px;line-height:1.6;text-wrap:pretty;}
.gm-detail-warn{border:1px solid color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-detail-note{border:1px solid var(--gm-line);background:var(--gm-panel);color:var(--gm-secondary);}
.gm-detail-mask{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px 15px;border:1px dashed color-mix(in srgb,var(--gm-accent) 26%,var(--gm-line));border-radius:11px;background:color-mix(in srgb,var(--gm-accent-wash) 55%,transparent);}
.gm-detail-mask p{margin:0;flex:1 1 240px;color:var(--gm-secondary);font-size:11.5px;line-height:1.6;text-wrap:pretty;}
.gm-detail-mask-mark{display:inline-flex;color:var(--gm-accent-ink);}
.gm-detail-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding-top:15px;border-top:1px solid var(--gm-line);}
.gm-detail-actions .gm-btn{min-width:0;padding:0 9px;}
.gm-form{display:flex;flex-direction:column;gap:12px;}
.gm-form label,.gm-field{display:flex;flex-direction:column;gap:6px;min-width:0;color:var(--gm-muted);font-size:10.5px;font-weight:650;line-height:1.4;}
.gm-form input,.gm-form textarea,.gm-form select,.gm-field input,.gm-field select{width:100%;min-width:0;min-height:38px;padding:0 11px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:12.5px;font-weight:450;}
.gm-form textarea{padding:10px 11px;line-height:1.65;resize:vertical;}
.gm-form input:focus,.gm-form textarea:focus,.gm-form select:focus,.gm-field input:focus,.gm-field select:focus{border-color:var(--gm-accent);outline:0!important;box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-edit-form{padding:15px;border:1px solid var(--gm-line);border-radius:15px;background:var(--gm-panel);}
.gm-subform{padding:14px;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-panel);}
.gm-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}
.gm-inline{flex-direction:column;}
.gm-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;}

/* 便签 */
.gm-composer{display:flex;flex-direction:column;gap:15px;min-width:0;}
.gm-composer-help{margin:-5px 0 0;padding-left:11px;border-left:2px solid color-mix(in srgb,var(--gm-accent) 55%,var(--gm-line));color:var(--gm-muted);font-size:11px;line-height:1.65;text-wrap:pretty;}
.gm-composer>textarea{width:100%;min-height:172px;resize:vertical;padding:15px 16px;border:1px solid var(--gm-line-strong);border-radius:15px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:13px;line-height:1.7;box-shadow:inset 0 1px 2px color-mix(in srgb,var(--gm-ink) 3%,transparent);transition:border-color .16s ease,box-shadow .16s ease;}
.gm-composer>textarea:focus{border-color:var(--gm-accent);outline:0!important;box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-composer>textarea::placeholder{color:var(--gm-muted);opacity:.78;}
.gm-composer-section{display:flex;flex-direction:column;gap:8px;}
.gm-form-label{color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.05em;}
.gm-switches{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;}
.gm-seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;border:1px solid var(--gm-line);border-radius:11px;background:var(--gm-panel);}
.gm-seg-item{min-height:29px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--gm-muted);font-size:11px;font-weight:600;transition:background .15s ease,color .15s ease,box-shadow .15s ease;}
.gm-seg-item:hover{color:var(--gm-ink);}
.gm-seg-item.is-active{background:var(--gm-panel-strong);color:var(--gm-accent-ink);box-shadow:0 1px 4px color-mix(in srgb,var(--gm-ink) 9%,transparent);}
.gm-check{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:7px!important;min-height:34px;color:var(--gm-secondary)!important;font-size:11px!important;font-weight:550!important;cursor:pointer;}
.gm-check input{width:15px!important;height:15px!important;min-height:0!important;margin:0;accent-color:var(--gm-accent);}
.gm-more{border-top:1px solid var(--gm-line);padding-top:12px;}
.gm-more summary{cursor:pointer;color:var(--gm-muted);font-size:11px;font-weight:620;list-style:none;}
.gm-more summary::-webkit-details-marker{display:none;}
.gm-more summary::before{content:"＋";display:inline-block;width:17px;color:var(--gm-accent-ink);}
.gm-more[open] summary::before{content:"－";}
.gm-more .gm-fields{margin-top:11px;}
.gm-near{display:flex;flex-direction:column;gap:8px;padding:13px;border:1px solid color-mix(in srgb,var(--gm-accent) 28%,var(--gm-line));border-radius:13px;background:var(--gm-accent-wash);color:var(--gm-secondary);font-size:11px;line-height:1.55;}
.gm-near-title{display:flex;align-items:flex-start;gap:7px;color:var(--gm-accent-ink);font-weight:680;}
.gm-near-title svg{flex:none;margin-top:1px;}
.gm-near-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 7px;padding-top:8px;border-top:1px solid color-mix(in srgb,var(--gm-accent) 16%,var(--gm-line));}
.gm-near-row code{font-family:var(--gm-mono);font-size:10px;padding:1px 5px;border-radius:5px;background:var(--gm-panel);}
.gm-inline-error{margin:0;box-shadow:none;}
.gm-composer-actions{padding-top:3px;}

/* 会话视角 */
.gm-preview{margin-top:auto;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-panel);overflow:hidden;}
.gm-preview summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:47px;padding:0 13px;cursor:pointer;list-style:none;}
.gm-preview summary::-webkit-details-marker{display:none;}
.gm-preview summary:hover{background:color-mix(in srgb,var(--gm-accent-wash) 58%,transparent);}
.gm-preview-title{display:inline-flex;align-items:center;gap:7px;color:var(--gm-secondary);font-size:11.5px;font-weight:680;}
.gm-preview-title svg{color:var(--gm-accent-ink);}
.gm-preview-hint{color:var(--gm-muted);font-size:10px;text-align:right;}
.gm-preview[open] summary{border-bottom:1px solid var(--gm-line);}
.gm-preview-body{display:flex;flex-direction:column;gap:11px;padding:13px;}
.gm-preview-desc{margin:0;color:var(--gm-muted);font-size:10.5px;line-height:1.6;}
.gm-preview .gm-fields{grid-template-columns:1fr;}
.gm-preview>.gm-preview-body>.gm-btn{align-self:flex-start;}
.gm-preview-visible{margin:2px 0 0;font-size:10.5px;line-height:1.55;}
.gm-pre{margin:0;max-height:360px;overflow:auto;padding:12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);color:var(--gm-secondary);font-family:var(--gm-mono);font-size:10.5px;line-height:1.62;white-space:pre-wrap;overflow-wrap:anywhere;}

/* 加载 */
.gm-loading{flex:1;min-height:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-loading-rail{padding:24px 18px;border-right:1px solid var(--gm-line);background:var(--gm-rail);}
.gm-loading-main{padding:20px 22px;border-right:1px solid var(--gm-line);}
.gm-loading-reader{padding:34px 22px;}

@keyframes gm-pulse{0%,100%{opacity:.5}50%{opacity:.9}}
@keyframes gm-inspector-in{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:translateX(0)}}

@container gaea-memory (max-width:1080px){
  .gm-workspace{grid-template-columns:212px minmax(0,1fr);}
  .gm-loading{grid-template-columns:212px minmax(0,1fr);}
  .gm-loading-reader{display:none;}
  .gm-inspector{display:none;}
  .gm-root.has-inspector .gm-inspector{position:absolute;z-index:30;inset:0 0 0 auto;display:flex;width:min(440px,88%);border-left:1px solid var(--gm-line-strong);box-shadow:-20px 0 60px color-mix(in srgb,var(--gm-ink) 18%,transparent);animation:gm-inspector-in .2s ease-out;}
  .gm-root.has-inspector .gm-inspector-close{display:inline-flex;align-self:flex-end;margin:-8px -6px -5px 0;}
  .gm-root.has-inspector .gm-inspector-scrim{position:absolute;z-index:25;inset:0;display:block;width:100%;height:100%;padding:0;border:0;background:color-mix(in srgb,var(--gm-ink) 22%,transparent);backdrop-filter:blur(1.5px);}
}

@container gaea-memory (max-width:760px){
  .gm-head{align-items:flex-start;gap:12px;padding:13px 15px 12px;}
  .gm-mark{width:38px;height:38px;border-radius:11px;}
  .gm-id-text h1{font-size:23px;}
  .gm-id-text p{margin-top:3px;font-size:10.5px;line-height:1.5;}
  .gm-revision{display:none;}
  .gm-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}
  .gm-rail{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:9px 13px;overflow:visible;padding:11px 14px;border-right:0;border-bottom:1px solid var(--gm-line);}
  .gm-rail-overview{display:flex;align-items:center;gap:11px;flex:1 1 auto;}
  .gm-rail-overview .gm-rail-eyebrow,.gm-rail-total span{display:none;}
  .gm-rail-total{margin:0;}
  .gm-rail-total strong{font-size:24px;}
  .gm-metrics{display:flex;flex-wrap:wrap;gap:5px;}
  .gm-metric{min-height:27px;padding:0 7px;border-radius:8px;font-size:10px;}
  .gm-metric:last-child:nth-child(odd){grid-column:auto;}
  .gm-rail-filters{flex:1 0 100%;}
  .gm-rail-filters .gm-rail-eyebrow{display:none;}
  /* 筛选标签横排成钮：36px 高才点得准（触控下限），字号跟着到 12px */
  .gm-filter-list{flex-direction:row;flex-wrap:wrap;gap:6px;}
  .gm-filter{width:auto;min-height:36px;padding:0 11px;border:1px solid var(--gm-line);border-radius:9px;background:var(--gm-panel);font-size:12px;}
  .gm-filter.is-active{border-color:color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));}
  .gm-rail-engine,.gm-rail-foot{display:none;}
  .gm-main-head{padding:11px 14px;}
  .gm-main-scroll{padding:18px 14px 42px;}
  .gm-content-note{display:none;}
  .gm-root.has-inspector .gm-inspector{width:min(440px,92%);}
}

@container gaea-memory (max-width:540px){
  .gm-head{padding:11px 12px;}
  .gm-identity{gap:9px;}
  .gm-mark{width:35px;height:35px;}
  .gm-title-line{gap:7px;}
  .gm-id-text h1{font-size:21px;}
  .gm-seal{padding:1px 5px;font-size:9.5px;}
  .gm-id-text p{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;}
  .gm-head-actions{gap:6px;}
  .gm-refresh{width:36px;padding:0;}
  .gm-refresh .gm-btn-label{display:none;}
  .gm-head-actions .is-primary{min-height:36px;padding:0 10px;}
  .gm-rail{padding:9px 11px;}
  .gm-rail-total strong{font-size:21px;}
  .gm-metric{padding:0 6px;}
  .gm-main-head{padding:10px 11px;}
  .gm-main-scroll{padding:16px 11px 38px;}
  .gm-section-title{font-size:17px;}
  .gm-card{padding:13px 12px 12px 16px;}
  .gm-group-add{display:none;}
  .gm-ws{margin-left:8px;padding-left:9px;}
  .gm-hit{grid-template-columns:minmax(0,1fr);gap:5px;}
  .gm-score{justify-self:end;min-width:0;padding:3px 7px;}
  .gm-empty,.gm-no-results,.gm-filter-empty{flex-wrap:wrap;padding:18px;}
  .gm-empty>.gm-btn{margin-left:0;}
  .gm-filter-empty>.gm-btn{margin-left:0;}
  .gm-fields,.gm-detail-actions{grid-template-columns:1fr;}
  .gm-root.has-inspector .gm-inspector{width:100%;padding:16px 14px 28px;box-shadow:none;}
  .gm-root.has-inspector .gm-inspector-scrim{display:none;}
  .gm-detail-head h2{font-size:22px;}
  .gm-detail-body-wrap{padding:18px 17px 20px;}
  .gm-preview-hint{display:none;}
}

@media (prefers-reduced-motion:reduce){
  .gm-root *,.gm-root *::before,.gm-root *::after{scroll-behavior:auto!important;animation:none!important;transition:none!important;}
}
`

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, MemoryPanel))
  // 面板注册表来源=sidebar.panellist 登记（id/label/order）：不登记这条，
  // 导轨 selectPanel(key) 找不到面板。main + sidebar.panellist 双登记。
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 54, label: '记忆库' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
