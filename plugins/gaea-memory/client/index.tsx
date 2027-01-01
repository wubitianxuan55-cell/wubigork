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
// 自我进化反馈数据面：池与晨报属 gaea-selfevo 插件（原 gaea-feedback，2027-01-01 改名），走它注册的只读路由（同源直调，
// 不经 /api/gaea-memory——数据所有权分属两插件，本面板只是展示位）。
const FB_ROUTE = '/api/gaea-selfevo'

type FeedbackItem = {
  id: string
  title: string
  detail: string
  target: string
  targetName: string
  kind: string
  severity: string
  origin: string
  status: 'new' | 'triaging' | 'fixed' | 'wontfix' | 'blocked' | 'ask'
  resolution: string
  occurrences: number
  createdAt: string
  updatedAt: string
  archived?: boolean
  daytimeAnswer?: {
    decision: FbAnswerDecision
    text: string
    answeredAt: string
  }
}
type FeedbackData = {
  items: FeedbackItem[]
  // ts 的真实形状：gaea-desktop 落盘是数字 epoch 毫秒（Date.now()），gaea-selfevo 池端点
  // 又 String() 成数字串——所以这里按 string | number 收，解析统一走 parseFbTime。
  user: { count: number; recent: { ts: string | number; type: string; text: string; preset: string; sessionId: string }[] }
}
type FbReport = { name: string; size: number; mtime: number; archived?: boolean }
// stats/lessons 端点形状（P1 看板件，2027-01-01）：池总览 + 经验库只读回显。
type FbStats = {
  totals: { active: number; archived: number; user: number }
  byStatus: Record<string, number>
  byTarget: Record<string, number>
  topOccurrences: { id: string; title: string; occurrences: number }[]
  lessons: number
  dupes: { a: string; b: string; titles: [string, string] }[]
}
type FbLessons = { text: string; mtimeMs: number; bytes: number; entries: number }
type FbView = 'timeline' | 'feedback' | 'reports'
type FbScope = 'active' | 'archived'
type FbResultFilter = 'all' | FeedbackItem['status']
type FbAnswerDecision = 'proceed' | 'decline' | 'custom'
type FbTarget = { type: 'feedback'; id: string } | { type: 'report'; name: string }
type FbUserRow = FeedbackData['user']['recent'][number]
type FbTimelineEntry =
  | { key: string; type: 'feedback'; time: number; item: FeedbackItem }
  | { key: string; type: 'report'; time: number; report: FbReport }
  | { key: string; type: 'user'; time: number; user: FbUserRow; ordinal: number }
type FbDetail = { type: 'feedback'; id: string } | { type: 'report'; name: string }
type FbDateGroup<T> = { key: string; label: string; entries: T[] }

async function rpcFB<T>(endpoint: string, payload?: unknown): Promise<T> {
  const res = await fetch(FB_ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload: payload ?? {} }),
  })
  const json = await res.json().catch(() => null)
  if (!json) throw new Error('响应不是 JSON')
  if (json.ok) return json.value as T
  throw new Error((json.error && json.error.message) || '请求失败')
}

const FB_STATUS_LABEL: Record<string, string> = { new: '新反馈', triaging: '消化中', fixed: '已修复', wontfix: '不修', blocked: '留人', ask: '白天问' }
const FB_KIND_LABEL: Record<string, string> = { bug: '缺陷', friction: '摩擦', missing: '建议增', excess: '建议减', change: '建议改', other: '其他' }
const FB_TARGET_LABEL: Record<string, string> = { tool: '工具', skill: '技能', prompt: '提示词', plugin: '插件', mcp: 'MCP', ui: '界面', workflow: '工作流', model: '模型', guardrail: '护栏', memory: '记忆', subagent: '子代理', script: '脚本', other: '其他' }
const FB_RESULT_FILTERS: { id: FbResultFilter; label: string }[] = [
  { id: 'all', label: '全部结果' },
  { id: 'new', label: '新反馈' },
  { id: 'triaging', label: '消化中' },
  { id: 'fixed', label: '已修复' },
  { id: 'wontfix', label: '不修' },
  { id: 'blocked', label: '留人' },
  { id: 'ask', label: '白天问' },
]
const FB_ANSWER_OPTIONS: { id: FbAnswerDecision; label: string; description: string }[] = [
  { id: 'proceed', label: '同意建议，继续处理', description: '夜间代理按问题里的建议或你补充的方向继续处理。' },
  { id: 'decline', label: '不处理', description: '保留反馈记录，但不再为这件事改代码。' },
  { id: 'custom', label: '按我的回答处理', description: '自己写清选择、取舍或要执行的方案。' },
]
const FB_ANSWER_LABEL: Record<FbAnswerDecision, string> = {
  proceed: '同意建议，继续处理',
  decline: '不处理',
  custom: '按我的回答处理',
}
const FB_PROGRESS_FALLBACK: Record<string, string> = {
  new: '新收到，尚未开始处理。',
  triaging: '正在核实与处理。',
  fixed: '已标记修复，暂无文字说明。',
  wontfix: '已判定不处理。',
  blocked: '处理受阻，等待人工介入。',
  ask: '夜间处理拿不准，等待白天确认。',
}

function feedbackProgress(item: FeedbackItem) {
  return String(item.resolution || '').trim() || FB_PROGRESS_FALLBACK[item.status] || '暂无处理说明。'
}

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
type ScopeView = 'all' | 'global' | 'mode' | 'workspace'
type ViewFilter = 'all' | 'pinned' | 'invalid' | 'archived'
type UtilityView = 'status' | 'preview'
type CenterView = 'memory' | 'feedback'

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
function workspaceScopeKey(mode: string, ws: string) {
  return `${mode || ''}\u0000${ws || ''}`
}

// bookLevelOf 书架分级查找的唯一源：按工作区路径优先、工作区名兜底。遮蔽判定与
// 遮蔽详情的档位文案都必须走它——两处查找顺序一旦不一致，就会出现「卡已遮蔽、
// 档位却写全年龄」的自相矛盾。
function bookLevelOf(entry: { wsName: string; wsPath: string }, levels: { byPath: Record<string, string>; byName: Record<string, string> }): string {
  const byPath = entry.wsPath ? levels.byPath[normPathKey(entry.wsPath)] : undefined
  const level = byPath !== undefined ? byPath : (entry.wsName ? levels.byName[entry.wsName] : undefined)
  return level === undefined || level === '' ? '' : level
}

// isRestrictedEntry 文学工作空间条目是否属限制级；书架里没有的书（含书架还没拉到 /
// 拉取失败）一律按限制级算。
function isRestrictedEntry(entry: Entry, levels: { byPath: Record<string, string>; byName: Record<string, string> }): boolean {
  if (entry.mode !== 'wenxue' || entry.level !== 'workspace') return false
  const level = bookLevelOf(entry, levels)
  return level === '' ? true : level !== ADULT_LEVEL_SAFE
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

function fmtFbTime(value: unknown) {
  const ts = parseFbTime(value)
  if (!ts) return '时间未知'
  return new Date(ts).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
}

function fmtFbClock(value: unknown) {
  const ts = parseFbTime(value)
  if (!ts) return '时间未知'
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

function fbDateTimeAttr(time: number): string | undefined {
  if (!time) return undefined
  const date = new Date(time)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

// 反馈时间解析：数字 epoch（毫秒与秒两档都认）、数字串、ISO 串（「2026-12-25 21:00」这类
// 带空格的也归到 ISO）。解析不出回 0——展示层如实写「时间未知」，时间线排序沉底只影响
// 这一条，不再拿 NaN 切片把数字串显示成半个 epoch。
function parseFbTime(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return normalizeEpochMs(value)
  if (typeof value === 'string') {
    const s = value.trim()
    if (!s) return 0
    if (/^\d+(?:\.\d+)?$/.test(s)) return normalizeEpochMs(Number(s))
    const parsed = Date.parse(s.includes(' ') ? s.replace(' ', 'T') : s)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

function normalizeEpochMs(n: number): number {
  return n > 0 && n < 1e11 ? n * 1000 : n // 秒级时间戳（约 10 位）放大到毫秒；毫秒级原样
}

const FB_UNKNOWN_DAY = 'unknown'

function fbDayKey(time: number): string {
  if (!time) return FB_UNKNOWN_DAY
  const d = new Date(time)
  if (Number.isNaN(d.getTime())) return FB_UNKNOWN_DAY
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fbDayLabel(key: string): string {
  if (key === FB_UNKNOWN_DAY) return '时间未知'
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return key
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const elapsedDays = Math.round((today.getTime() - date.getTime()) / 86400000)
  const weekday = date.toLocaleDateString('zh-CN', { weekday: 'short' })
  const absolute = year === now.getFullYear() ? `${month}月${day}日` : `${year}年${month}月${day}日`
  if (elapsedDays === 0) return `今天 · ${absolute} ${weekday}`
  if (elapsedDays === 1) return `昨天 · ${absolute} ${weekday}`
  return `${absolute} ${weekday}`
}

function groupFbByDay<T>(entries: T[], getTime: (entry: T) => number): FbDateGroup<T>[] {
  const groups: FbDateGroup<T>[] = []
  const byKey = new Map<string, FbDateGroup<T>>()
  for (const entry of entries) {
    const key = fbDayKey(getTime(entry))
    let group = byKey.get(key)
    if (!group) {
      group = { key, label: fbDayLabel(key), entries: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.entries.push(entry)
  }
  return groups
}

/** 晨报文件以 YYYY-MM-DD.md 命名；归档或补写会改 mtime，所以归组优先认报告日。 */
function fbReportTime(report: FbReport): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:\.md)?$/.exec(report.name)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    const date = new Date(year, month - 1, day)
    if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) return date.getTime()
  }
  return parseFbTime(report.mtime)
}

function fbFeedbackTime(item: FeedbackItem): number {
  return parseFbTime(item.updatedAt || item.createdAt)
}

function fbFeedbackGroupSummary(items: FeedbackItem[]): string {
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item.status, (counts.get(item.status) || 0) + 1)
  return [...counts.entries()]
    .map(([status, count]) => `${FB_STATUS_LABEL[status] || status}${count > 1 ? ` ${count}` : ''}`)
    .join(' · ')
}

function fbTimelineGroupSummary(entries: FbTimelineEntry[]): string {
  const feedback = entries.filter((entry) => entry.type === 'feedback').length
  const reports = entries.filter((entry) => entry.type === 'report').length
  const voices = entries.filter((entry) => entry.type === 'user').length
  return [
    feedback ? `${feedback} 条反馈` : '',
    reports ? `${reports} 份晨报` : '',
    voices ? `${voices} 条原声` : '',
  ].filter(Boolean).join(' · ')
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

type FbDateSectionProps = {
  id: string
  label: string
  summary: string
  count: number
  unit: string
  collapsed: boolean
  onToggle: () => void
  children: React.ReactNode
}

function FbDateSection({ id, label, summary, count, unit, collapsed, onToggle, children }: FbDateSectionProps) {
  const bodyId = `gm-fb-day-${id}`
  return (
    <section className={'gm-fb-date-group' + (collapsed ? ' is-collapsed' : '')}>
      <button type="button" className="gm-fb-date-toggle" aria-expanded={!collapsed} aria-controls={bodyId} onClick={onToggle}>
        <span className="gm-fb-date-chevron" aria-hidden="true" />
        <span className="gm-fb-date-copy">
          <span className="gm-fb-date-title" role="heading" aria-level={3}>{label}</span>
          <span className="gm-fb-date-summary">{summary}</span>
        </span>
        <span className="gm-fb-date-count">{count}<small>{unit}</small></span>
      </button>
      <div id={bodyId} className="gm-fb-date-body" hidden={collapsed}>
        {collapsed ? null : children}
      </div>
    </section>
  )
}

type FbEmptyStateProps = {
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
}

function FbEmptyState({ title, description, actionLabel, onAction }: FbEmptyStateProps) {
  return (
    <div className="gm-fb-empty-state" role="status">
      <span className="gm-fb-empty-mark" aria-hidden="true" />
      <span className="gm-fb-empty-copy">
        <strong>{title}</strong>
        <span>{description}</span>
      </span>
      {actionLabel && onAction && <button type="button" className="gm-btn" onClick={onAction}>{actionLabel}</button>}
    </div>
  )
}

// 遮蔽卡的 DOM 身份用不透明形：引用键原文含条目名，而「条目名本身是内容提示」，
// 不能进 DOM 属性（aria-label / 文案里的书名不是被遮内容，照旧）。djb2 足够当稳定 id。
function opaqueKey(key: string): string {
  let h = 5381
  for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0
  return 'm' + h.toString(36)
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
  const scopeText = entry.level === 'global'
    ? '全局'
    : entry.level === 'mode'
      ? `模式 · ${entry.modeLabel || entry.mode}`
      : `工作空间 · ${entry.wsName || entry.ws}`
  return (
    <button
      type="button"
      className={'gm-card is-' + entry.level + (selected ? ' is-selected' : '') + (invalid ? ' is-invalid' : '') + (archived ? ' is-archived' : '') + (hidden ? ' is-masked' : '')}
      data-key={hidden ? opaqueKey(entry.key) : entry.key}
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
          {badge && <span className="gm-card-scope">{scopeText}</span>}
          <span>{entry.typeLabel}</span>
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
  const [scopeView, setScopeView] = useState<ScopeView>('all')
  const [modeScopeFilter, setModeScopeFilter] = useState('')
  const [workspaceScopeFilter, setWorkspaceScopeFilter] = useState('')
  const [viewFilter, setViewFilter] = useState<ViewFilter>('all')
  const [composer, setComposer] = useState<Composer | null>(null)
  const [editing, setEditing] = useState(false)
  const [moving, setMoving] = useState(false)
  const [invalidating, setInvalidating] = useState(false)
  const [purgeKey, setPurgeKey] = useState<string | null>(null)
  const [previewMode, setPreviewMode] = useState('')
  const [previewWs, setPreviewWs] = useState('')
  const [preview, setPreview] = useState<{ text: string; visible: Entry[] } | null>(null)
  const [utilityView, setUtilityView] = useState<UtilityView | null>(null)
  const [centerView, setCenterView] = useState<CenterView>('memory')
  const [moveLevel, setMoveLevel] = useState<Level>('global')
  const [moveMode, setMoveMode] = useState('')
  const [moveWs, setMoveWs] = useState('')
  // 私密保护：限制级文学记忆默认遮蔽（详见 PRIVACY_KEY 注释）
  const [privacyMasked, setPrivacyMasked] = useState<boolean>(loadPrivacyMasked)
  const [bookLevels, setBookLevels] = useState<{ byPath: Record<string, string>; byName: Record<string, string> }>({ byPath: {}, byName: {} })
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [previewRevealed, setPreviewRevealed] = useState(false)
  // 自我进化反馈（gaea-selfevo 池 + 晨报）：惰性拉起——首次展开才拉，之后手动刷新。
  // 夜间代理回写条目 JSON（status/resolution）与晨报文件，这里每次拉都是现读现显。
  const [fbData, setFbData] = useState<FeedbackData | null>(null)
  const [fbStats, setFbStats] = useState<FbStats | null>(null)
  const [fbLessons, setFbLessons] = useState<FbLessons | null>(null)
  const [fbLessonsOpen, setFbLessonsOpen] = useState(false)
  const [fbReports, setFbReports] = useState<FbReport[]>([])
  const [fbLoading, setFbLoading] = useState(false)
  const [fbError, setFbError] = useState('')
  const [fbFilter, setFbFilter] = useState<FbResultFilter>('all')
  const [fbCollapsedDates, setFbCollapsedDates] = useState<string[]>([])
  const [fbReport, setFbReport] = useState<{ name: string; text: string } | null>(null)
  const [fbView, setFbView] = useState<FbView>('timeline')
  const [fbScope, setFbScope] = useState<FbScope>('active')
  const [fbSelected, setFbSelected] = useState<string[]>([])
  const [fbBusy, setFbBusy] = useState(false)
  const [fbNotice, setFbNotice] = useState('')
  const [fbConfirmDelete, setFbConfirmDelete] = useState(false)
  const [fbDetail, setFbDetail] = useState<FbDetail | null>(null)
  const [fbAnswerDecision, setFbAnswerDecision] = useState<FbAnswerDecision>('proceed')
  const [fbAnswerText, setFbAnswerText] = useState('')
  const [fbAnswerBusy, setFbAnswerBusy] = useState(false)
  const [fbAnswerError, setFbAnswerError] = useState('')
  const seq = useRef(0)
  // 详情 read 的独立序号：快速连点时晚到的旧响应不得覆盖新选中（否则详情永远卡在骨架）。
  // 与 seq 分开——reload 的库存对账和详情刷新是两条线，互不挤掉。
  const readSeq = useRef(0)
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
        const rn = ++readSeq.current
        rpc<{ entry: Detail }>('read', { key: selectedRef.current }).then((r) => { if (rn === readSeq.current) setDetail(r.entry) }).catch(() => { /* 条目可能已被删 */ })
      }
    } catch (e) {
      if (n === seq.current) fail(e)
    }
  }, [])

  useEffect(() => { void reload() }, [reload])

  // 有文学工作空间记忆才去拉书架分级（惰性拉起文学面；拿不到按遮蔽处理，不打扰面板）。
  // 依赖只看「有没有」：任何写链后的 reload 都换新数组，按数组依赖会跟着无谓重拉。
  const hasWenxueWorkspace = !!inv?.entries?.some((e) => e.mode === 'wenxue' && e.level === 'workspace')
  useEffect(() => {
    if (!hasWenxueWorkspace) return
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
        // 文学面不在 / 超时 / 清理时掐掉：书查不到 → isRestrictedEntry 一律按限制级算
      }
    })()
    return () => {
      alive = false
      window.clearTimeout(timer)
      controller.abort() // 卸载 / 依赖变化时掐掉在途请求，不让它白跑到超时
    }
  }, [hasWenxueWorkspace])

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

  // 自我进化反馈：展开或点刷新时现读 gaea-selfevo 池（夜间代理写完即见，无缓存）。
  const loadFeedback = useCallback(async () => {
    setFbLoading(true)
    setFbError('')
    try {
      const [data, reps, stats, lessons] = await Promise.all([
        rpcFB<FeedbackData>('pool'),
        rpcFB<{ list: FbReport[] }>('reports'),
        rpcFB<FbStats>('stats').catch(() => null),
        rpcFB<FbLessons>('lessons').catch(() => null),
      ])
      setFbData(data)
      setFbReports(reps.list || [])
      setFbStats(stats)
      setFbLessons(lessons)
    } catch (e) {
      setFbError(String((e && (e as Error).message) || e))
    } finally {
      setFbLoading(false)
    }
  }, [])
  const openFbReport = useCallback(async (name: string) => {
    setUtilityView(null)
    setFbDetail({ type: 'report', name })
    if (fbReport?.name === name) return
    try {
      const r = await rpcFB<{ name: string; text: string }>('report', { name })
      setFbReport(r)
    } catch (e) {
      setFbError(String((e && (e as Error).message) || e))
    }
  }, [fbReport])
  const openFbFeedback = useCallback((id: string) => {
    setUtilityView(null)
    setFbReport(null)
    setFbDetail({ type: 'feedback', id })
    setFbAnswerDecision('proceed')
    setFbAnswerText('')
    setFbAnswerError('')
    setFbNotice('')
  }, [])

  const runFbAction = useCallback(async (action: 'archive' | 'restore' | 'delete') => {
    if (!fbSelected.length || fbBusy) return
    const targets: FbTarget[] = fbSelected.map((key) => {
      const cut = key.indexOf(':')
      const type = key.slice(0, cut)
      const value = key.slice(cut + 1)
      return type === 'report' ? { type: 'report', name: value } : { type: 'feedback', id: value }
    })
    setFbBusy(true)
    setFbError('')
    setFbNotice('')
    try {
      const result = await rpcFB<{ changed: number; missing: number }>(action, { targets })
      const verb = action === 'archive' ? '已归档' : action === 'restore' ? '已恢复' : '已彻底删除'
      setFbNotice(`${verb} ${result.changed} 项${result.missing ? `，${result.missing} 项已不存在` : ''}`)
      setFbSelected([])
      setFbConfirmDelete(false)
      setFbReport(null)
      setFbDetail(null)
      await loadFeedback()
    } catch (e) {
      setFbError(String((e && (e as Error).message) || e))
    } finally {
      setFbBusy(false)
    }
  }, [fbSelected, fbBusy, loadFeedback])

  const submitFbAnswer = useCallback(async () => {
    if (fbDetail?.type !== 'feedback' || fbAnswerBusy) return
    const text = fbAnswerText.trim()
    if (fbAnswerDecision === 'custom' && !text) {
      setFbAnswerError('请写下你的决定、选择或要执行的方案。')
      return
    }
    setFbAnswerBusy(true)
    setFbAnswerError('')
    setFbNotice('')
    try {
      const result = await rpcFB<{ item: FeedbackItem }>('answer', {
        id: fbDetail.id,
        decision: fbAnswerDecision,
        text,
      })
      setFbData((current) => current
        ? { ...current, items: current.items.map((item) => item.id === result.item.id ? result.item : item) }
        : current)
      setFbAnswerDecision('proceed')
      setFbAnswerText('')
      setFbNotice('回答已写回反馈池。这条已重新进入夜间队列，下一次消化会按你的决定继续。')
      void loadFeedback()
    } catch (e) {
      setFbAnswerError(String((e && (e as Error).message) || e))
    } finally {
      setFbAnswerBusy(false)
    }
  }, [fbDetail, fbAnswerBusy, fbAnswerText, fbAnswerDecision, loadFeedback])

  const openUtility = useCallback((view: UtilityView) => {
    setUtilityView((current) => current === view ? null : view)
    setFbDetail(null)
  }, [])
  const openFeedbackWorkspace = useCallback(() => {
    if (centerView === 'feedback') {
      setCenterView('memory')
      setFbDetail(null)
      return
    }
    setCenterView('feedback')
    setUtilityView(null)
    setFbDetail(null)
    setFbReport(null)
    setFbConfirmDelete(false)
    if (!fbData && !fbLoading) void loadFeedback()
  }, [centerView, fbData, fbLoading, loadFeedback])
  const showMemoryView = useCallback(() => {
    setCenterView('memory')
    setUtilityView(null)
    setFbDetail(null)
  }, [])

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

  const openEntry = useCallback(async (key: string) => {
    const n = ++readSeq.current
    selectedRef.current = key
    setSelected(key)
    setCenterView('memory')
    setFbDetail(null)
    setUtilityView(null)
    setEditing(false)
    setMoving(false)
    setInvalidating(false)
    setPurgeKey(null)
    try {
      const r = await rpc<{ entry: Detail }>('read', { key })
      if (n !== readSeq.current) return // 期间又点了别的条目：这次是晚到的旧响应，丢弃
      setDetail(r.entry)
    } catch (e) {
      if (n !== readSeq.current) return
      setDetail(null)
      fail(e)
    }
  }, [])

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

  const matchesSelectedScope = (e: Entry) => {
    if (scopeView === 'global') return e.level === 'global'
    if (scopeView === 'mode') return e.level === 'mode' && (!modeScopeFilter || e.mode === modeScopeFilter)
    if (scopeView === 'workspace') return e.level === 'workspace' && (!workspaceScopeFilter || workspaceScopeKey(e.mode, e.ws) === workspaceScopeFilter)
    return true
  }

  const scopedEntries = useMemo(() => {
    return (inv?.entries || [])
      .filter((e) => {
        if (!matchesSelectedScope(e)) return false
        if (viewFilter === 'archived') return e.status === 'archived'
        if (e.status === 'archived') return false
        if (viewFilter === 'pinned') return e.pinned
        if (viewFilter === 'invalid') return e.status === 'invalid'
        return true
      })
      .sort((a, b) => b.updated - a.updated || a.title.localeCompare(b.title, 'zh-CN'))
  }, [inv, scopeView, modeScopeFilter, workspaceScopeFilter, viewFilter])

  const scopedStatusCounts = useMemo(() => {
    const inScope = (inv?.entries || []).filter(matchesSelectedScope)
    const live = inScope.filter((e) => e.status !== 'archived')
    return {
      all: live.length,
      pinned: live.filter((e) => e.pinned).length,
      invalid: live.filter((e) => e.status === 'invalid').length,
      archived: inScope.filter((e) => e.status === 'archived').length,
    }
  }, [inv, scopeView, modeScopeFilter, workspaceScopeFilter])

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
    setCenterView('memory')
    setFbDetail(null)
    setUtilityView(null)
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

  const closeInspector = useCallback(() => {
    if (utilityView) {
      setUtilityView(null)
      return
    }
    if (fbDetail) {
      setFbDetail(null)
      setFbReport(null)
      return
    }
    if (centerView === 'memory' && composer) {
      setComposer(null)
      return
    }
    if (centerView === 'memory' && selected) {
      selectedRef.current = null
      setSelected(null)
      setDetail(null)
      setEditing(false)
      setMoving(false)
      setInvalidating(false)
      setPurgeKey(null)
      return
    }
  }, [utilityView, fbDetail, centerView, composer, selected])

  // 键盘：/ 聚焦检索，Esc 优先收起工具 / 反馈详情 / 便签 / 选中条目（同一出口，不动侧栏本身），其次清空检索。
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
        if (composer || utilityView || fbDetail || (centerView === 'memory' && selected)) closeInspector()
        else if (event.target === searchRef.current && query) setQuery('')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [composer, query, utilityView, fbDetail, centerView, selected, closeInspector])

  const arms = status
    ? [
      { name: '向量检索', arm: status.embed },
      { name: '精排', arm: status.rerank },
    ]
    : [
      { name: '向量检索', arm: { on: inv?.engine.embed.on, ready: false, model: inv?.engine.embed.model, reason: inv?.engine.embed.reason } as Arm },
      { name: '精排', arm: { on: inv?.engine.rerank.on, ready: false, model: inv?.engine.rerank.model, reason: inv?.engine.rerank.reason } as Arm },
    ]

  const inspectorActive = Boolean((centerView === 'memory' && (composer || selected)) || utilityView || fbDetail)
  const readyArms = arms.filter(({ arm }) => arm.on && arm.ready).length
  const engineTone = status || inv ? (readyArms === arms.length ? 'ok' : 'warn') : 'idle'
  const engineState = engineTone === 'ok' ? `${readyArms} 项就绪` : engineTone === 'warn' ? `${readyArms} / ${arms.length} 就绪` : '检测中'
  const feedbackOpenCount = fbData ? fbData.items.filter((it) => !it.archived && ['new', 'triaging', 'blocked', 'ask'].includes(it.status)).length : null
  const fbAllFeedback = fbData?.items || []
  const fbScopedFeedback = fbAllFeedback
    .filter((it) => Boolean(it.archived) === (fbScope === 'archived'))
    .sort((a, b) => fbFeedbackTime(b) - fbFeedbackTime(a) || a.id.localeCompare(b.id))
  const fbVisibleFeedback = fbFilter === 'all' ? fbScopedFeedback : fbScopedFeedback.filter((it) => it.status === fbFilter)
  const fbScopedReports = fbReports
    .filter((r) => Boolean(r.archived) === (fbScope === 'archived'))
    .sort((a, b) => fbReportTime(b) - fbReportTime(a) || a.name.localeCompare(b.name))
  const fbArchivedCount = fbAllFeedback.filter((it) => it.archived).length + fbReports.filter((r) => r.archived).length
  const fbTimeline: FbTimelineEntry[] = [
    ...fbScopedFeedback.map((item): FbTimelineEntry => ({ key: `feedback:${item.id}`, type: 'feedback', time: fbFeedbackTime(item), item })),
    ...fbScopedReports.map((report): FbTimelineEntry => ({ key: `report:${report.name}`, type: 'report', time: fbReportTime(report), report })),
    ...(fbScope === 'active' ? (fbData?.user.recent || []).map((user, ordinal): FbTimelineEntry => ({
      key: `user:${ordinal}`, type: 'user', time: parseFbTime(user.ts), user, ordinal,
    })) : []),
  ].sort((a, b) => b.time - a.time || a.key.localeCompare(b.key))
  // 处理结果筛选作用于「反馈」：时间线上启用后只留下命中的反馈，避免把没有结构化结果的
  // 晨报 / 用户原声误算成某个状态。晨报页签不显示这个筛选器。
  const fbDisplayedTimeline = fbFilter === 'all'
    ? fbTimeline
    : fbTimeline.filter((entry) => entry.type === 'feedback' && entry.item.status === fbFilter)
  const fbTimelineGroups = groupFbByDay(fbDisplayedTimeline, (entry) => entry.time)
  const fbFeedbackGroups = groupFbByDay(fbVisibleFeedback, fbFeedbackTime)
  const fbReportGroups = groupFbByDay(fbScopedReports, fbReportTime)
  const fbCurrentDayKeys = (fbView === 'timeline' ? fbTimelineGroups : fbView === 'feedback' ? fbFeedbackGroups : fbReportGroups).map((group) => group.key)
  const fbAllDaysCollapsed = fbCurrentDayKeys.length > 0 && fbCurrentDayKeys.every((key) => fbCollapsedDates.includes(key))
  const fbFilterActive = fbFilter !== 'all'
  const fbFilterLabel = FB_RESULT_FILTERS.find((filter) => filter.id === fbFilter)?.label || ''
  const fbVisibleKeys = fbView === 'timeline'
    ? fbDisplayedTimeline.filter((entry) => entry.type !== 'user').map((entry) => entry.key)
    : fbView === 'feedback'
      ? fbVisibleFeedback.map((item) => `feedback:${item.id}`)
      : fbScopedReports.map((report) => `report:${report.name}`)
  const fbAllVisibleSelected = fbVisibleKeys.length > 0 && fbVisibleKeys.every((key) => fbSelected.includes(key))
  const fbDetailItem = fbDetail?.type === 'feedback' ? fbAllFeedback.find((it) => it.id === fbDetail.id) || null : null
  const fbDetailReport = fbDetail?.type === 'report' ? fbDetail.name : ''
  const switchFbView = (next: FbView) => {
    setFbView(next)
    setFbSelected([])
    setFbConfirmDelete(false)
  }
  const switchFbScope = (next: FbScope) => {
    setFbScope(next)
    setFbSelected([])
    setFbConfirmDelete(false)
    setFbReport(null)
  }
  const switchFbFilter = (next: FbResultFilter) => {
    setFbFilter(next)
    setFbSelected([])
    setFbConfirmDelete(false)
  }
  const toggleFbDate = (key: string) => {
    setFbCollapsedDates((list) => list.includes(key) ? list.filter((item) => item !== key) : [...list, key])
  }
  const toggleAllFbDates = () => {
    setFbCollapsedDates((list) => fbAllDaysCollapsed
      ? list.filter((key) => !fbCurrentDayKeys.includes(key))
      : [...new Set([...list, ...fbCurrentDayKeys])])
  }
  const toggleFbSelected = (key: string) => {
    setFbSelected((list) => list.includes(key) ? list.filter((k) => k !== key) : [...list, key])
    setFbConfirmDelete(false)
  }
  const detailScope = detail
    ? (detail.level === 'workspace' ? '工作空间 · ' + detail.wsName : detail.levelLabel)
      + (detail.mode ? ' · ' + (inv?.modes.find((m) => m.mode === detail.mode)?.label || detail.mode) : '')
    : ''
  // 限制级详情遮蔽：私密保护开着且没点「显示」时，标题 / 摘要 / 正文 / 操作钮都不出
  const detailRestricted = detail ? restrictedOf(detail) : false
  const detailHidden = !!detail && detailRestricted && privacyMasked && !revealed[detail.key]
  // 档位文案与遮蔽判定同源（bookLevelOf）：按路径优先，不按书名另查一份
  const detailLevelText = detail ? bookLevelOf(detail, bookLevels) : ''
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
  const scopeOptions: { id: ScopeView; label: string; count: number }[] = [
    { id: 'all', label: '全部记忆', count: counts.live },
    { id: 'global', label: '全局', count: counts.global },
    { id: 'mode', label: '模式级', count: counts.mode },
    { id: 'workspace', label: '工作空间', count: counts.workspace },
  ]
  const statusOptions: { id: ViewFilter; label: string; count: number }[] = [
    { id: 'all', label: '全部', count: scopedStatusCounts.all },
    { id: 'pinned', label: '已固化', count: scopedStatusCounts.pinned },
    { id: 'invalid', label: '已失效', count: scopedStatusCounts.invalid },
    { id: 'archived', label: '回收站', count: scopedStatusCounts.archived },
  ]
  const liveEntries = (inv?.entries || []).filter((e) => e.status !== 'archived')
  const modeLabelOf = (mode: string) => inv?.modes.find((m) => m.mode === mode)?.label || mode
  const modeCounts = new Map<string, number>()
  for (const e of liveEntries) {
    if (e.level === 'mode') modeCounts.set(e.mode, (modeCounts.get(e.mode) || 0) + 1)
  }
  const modeOrder = new Map((inv?.modes || []).map((m, index) => [m.mode, index]))
  const modeScopeOptions = [...modeCounts.entries()]
    .map(([mode, count]) => ({ value: mode, label: modeLabelOf(mode), count }))
    .sort((a, b) => (modeOrder.get(a.value) ?? 999) - (modeOrder.get(b.value) ?? 999) || a.label.localeCompare(b.label, 'zh-CN'))
  const workspaceCounts = new Map<string, { value: string; label: string; mode: string; count: number }>()
  for (const e of liveEntries) {
    if (e.level !== 'workspace') continue
    const value = workspaceScopeKey(e.mode, e.ws)
    const current = workspaceCounts.get(value)
    if (current) current.count++
    else workspaceCounts.set(value, { value, label: e.wsName || e.ws, mode: modeLabelOf(e.mode), count: 1 })
  }
  const workspaceScopeOptions = [...workspaceCounts.values()]
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN') || a.mode.localeCompare(b.mode, 'zh-CN'))
  const scopeLabel = scopeOptions.find((s) => s.id === scopeView)?.label || '全部记忆'
  const activeDimensionLabel = scopeView === 'mode'
    ? modeScopeOptions.find((option) => option.value === modeScopeFilter)?.label || ''
    : scopeView === 'workspace'
      ? (() => {
        const selected = workspaceScopeOptions.find((option) => option.value === workspaceScopeFilter)
        return selected ? `${selected.label} · ${selected.mode}` : ''
      })()
      : ''
  const effectiveScopeLabel = activeDimensionLabel ? `${scopeLabel} · ${activeDimensionLabel}` : scopeLabel
  const statusLabel = viewFilter === 'pinned' ? '已固化' : viewFilter === 'invalid' ? '已失效' : viewFilter === 'archived' ? '回收站' : ''
  const viewTitle = statusLabel ? `${effectiveScopeLabel} · ${statusLabel}` : effectiveScopeLabel
  const visibleCount = scopedEntries.length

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
            <p>全局、模式与工作空间三层隔离。会话只会看到全局、本模式和本工作空间的记忆。</p>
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
            <span className="gm-btn-label">{privacyMasked ? (counts.restricted > 0 ? `私密保护 ${counts.restricted}` : '私密保护 已开') : '私密保护 已关'}</span>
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
          <aside className="gm-rail" aria-label="记忆导航与工具">
            <section className="gm-rail-block gm-rail-overview">
              <div className="gm-rail-eyebrow">在用记忆</div>
              <div className="gm-rail-total">
                <strong>{counts.live}</strong>
                <span>条</span>
              </div>
            </section>

            <section className="gm-rail-block gm-rail-filters gm-rail-scope">
              <div className="gm-rail-eyebrow">范围</div>
              <div className="gm-filter-list" role="group" aria-label="记忆范围">
                {scopeOptions.map((scope) => (
                  <button
                    key={scope.id}
                    type="button"
                    className={'gm-filter gm-scope-filter' + (scopeView === scope.id ? ' is-active' : '')}
                    aria-pressed={scopeView === scope.id}
                    onClick={() => {
                      showMemoryView()
                      setScopeView(scope.id)
                      setModeScopeFilter('')
                      setWorkspaceScopeFilter('')
                    }}
                  >
                    <span>{scope.label}</span>
                    <span className="gm-filter-count">{scope.count}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="gm-rail-block gm-rail-filters gm-rail-status">
              <div className="gm-rail-eyebrow">状态</div>
              <div className="gm-filter-list" role="group" aria-label="记忆状态">
                {statusOptions.map((status) => (
                  <button
                    key={status.id}
                    type="button"
                    className={'gm-filter' + (viewFilter === status.id ? ' is-active' : '')}
                    aria-pressed={viewFilter === status.id}
                    onClick={() => { showMemoryView(); setViewFilter(status.id) }}
                  >
                    <span>{status.label}</span>
                    <span className="gm-filter-count">{status.count}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="gm-rail-block gm-rail-tools" aria-label="工具与状态">
              <div className="gm-rail-eyebrow">工具</div>
              <button
                type="button"
                className={'gm-tool-link' + (utilityView === 'status' ? ' is-active' : '')}
                onClick={() => openUtility('status')}
              >
                <span><strong>检索引擎</strong><small>向量与精排服务</small></span>
                <em className={'is-' + engineTone}>{engineState}</em>
              </button>
              <button
                type="button"
                className={'gm-tool-link gm-tool-feedback' + (centerView === 'feedback' ? ' is-active' : '')}
                onClick={openFeedbackWorkspace}
              >
                <span><strong>反馈与晨报</strong><small>自我进化的观察面</small></span>
                <em>{feedbackOpenCount === null ? '查看' : `${feedbackOpenCount} 未结`}</em>
              </button>
              <button
                type="button"
                className={'gm-tool-link' + (utilityView === 'preview' ? ' is-active' : '')}
                onClick={() => openUtility('preview')}
              >
                <span><strong>会话视角</strong><small>看会话会带上什么</small></span>
                <IconEye size={14} />
              </button>
            </section>

            <p className="gm-rail-foot" title={inv.root}>
              <span>本地索引 r{inv.revision}</span>
              <code>{inv.root}</code>
            </p>
          </aside>

          <main className="gm-main" id="gm-memory-index">
            {centerView === 'memory' && (
              <>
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
                      <h2 className="gm-section-title">{viewTitle}</h2>
                    </div>
                    <span className="gm-content-note">{visibleCount} 条{scopeView === 'all' && viewFilter === 'all' ? ' · 最近更新优先' : ''}</span>
                  </div>

                  {scopeView === 'mode' && modeScopeOptions.length > 0 && (
                    <div className="gm-dimension-filter">
                      <label>
                        <span>按模式筛选</span>
                        <select aria-label="按模式筛选模式级记忆" value={modeScopeFilter} onChange={(e) => setModeScopeFilter(e.target.value)}>
                          <option value="">全部模式（{counts.mode}）</option>
                          {modeScopeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}（{option.count}）</option>)}
                        </select>
                      </label>
                      {modeScopeFilter && <button type="button" className="gm-btn is-quiet" onClick={() => setModeScopeFilter('')}>清除筛选</button>}
                    </div>
                  )}

                  {scopeView === 'workspace' && workspaceScopeOptions.length > 0 && (
                    <div className="gm-dimension-filter">
                      <label>
                        <span>按工作空间筛选</span>
                        <select aria-label="按工作空间筛选工作空间级记忆" value={workspaceScopeFilter} onChange={(e) => setWorkspaceScopeFilter(e.target.value)}>
                          <option value="">全部工作空间（{counts.workspace}）</option>
                          {workspaceScopeOptions.map((option) => <option key={option.value} value={option.value}>{option.label} · {option.mode}（{option.count}）</option>)}
                        </select>
                      </label>
                      {workspaceScopeFilter && <button type="button" className="gm-btn is-quiet" onClick={() => setWorkspaceScopeFilter('')}>清除筛选</button>}
                    </div>
                  )}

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

                  {viewFilter !== 'all' && visibleCount > 0 && (
                    <div className="gm-filter-note">
                      <span>当前只看{statusLabel}条目</span>
                      <button type="button" className="gm-btn is-quiet" onClick={() => setViewFilter('all')}>返回全部状态</button>
                    </div>
                  )}

                  {visibleCount === 0 && viewFilter !== 'all' && (counts.live > 0 || counts.archived > 0) && (
                    <div className="gm-filter-empty">
                      <span className="gm-filter-empty-mark"><IconBook size={21} /></span>
                      <div>
                        <h3>{effectiveScopeLabel}里没有{statusLabel}记忆</h3>
                        <p>{viewFilter === 'pinned' ? '在条目详情里点「固化」，它的正文就会进入每场会话的记忆块。' : viewFilter === 'invalid' ? '被标为失效的旧口径会收在这里，仍可查阅或恢复。' : '移入回收站的记忆会留在这里，仍可查阅或恢复。'}</p>
                      </div>
                      <button type="button" className="gm-btn" onClick={() => setViewFilter('all')}>返回全部状态</button>
                    </div>
                  )}

                  {visibleCount === 0 && viewFilter === 'all' && (counts.live > 0 || counts.archived > 0) && (
                    <div className="gm-empty gm-scope-empty">
                      <span className="gm-empty-mark"><IconBook /></span>
                      <div>
                        <h3>{effectiveScopeLabel}里还没有记忆</h3>
                        <p>{scopeView === 'global' ? '这里适合放跨板块通用的偏好与纪律。' : scopeView === 'workspace' ? '这里适合放只属于某个项目、某本书或某个工作目录的事实。' : '这里适合放某个板块所有工作空间都适用的规则。'}</p>
                      </div>
                      <button
                        type="button"
                        className="gm-btn is-primary"
                        onClick={() => startComposer(scopeView === 'global'
                          ? { level: 'global' }
                          : scopeView === 'workspace'
                            ? { level: 'workspace', mode: inv.modes[0]?.mode || '' }
                            : { level: 'mode', mode: inv.modes[0]?.mode || '' })}
                      >
                        记一条到这里
                      </button>
                    </div>
                  )}

                  {visibleCount > 0 && (
                    <section className="gm-list gm-flat-list" aria-label={viewTitle}>
                      {scopedEntries.map((e) => renderCard(e, scopeView !== 'global'))}
                    </section>
                  )}
                </div>
              )}
            </div>
              </>
            )}
            {centerView === 'feedback' && (
              <>
                <div className="gm-main-head gm-fb-main-head">
                  <div className="gm-fb-heading">
                    <span className="gm-fb-kicker">自我进化</span>
                    <h2>反馈与晨报</h2>
                  </div>
                  <button type="button" className="gm-btn gm-fb-refresh" onClick={() => void loadFeedback()} disabled={fbLoading || fbBusy}>
                    <IconRefresh />{fbLoading ? '读取中…' : '刷新'}
                  </button>
                </div>
                <div className="gm-main-scroll gm-fb-main-scroll">
                  <div className="gm-fb-workspace">
                    <div className="gm-fb-overview">
                      <div className="gm-fb-overview-top">
                        <div className="gm-fb-view-tabs" role="tablist" aria-label="反馈视图">
                          <button type="button" role="tab" aria-selected={fbView === 'timeline'} className={fbView === 'timeline' ? 'is-active' : ''} onClick={() => switchFbView('timeline')}>时间线 <span>{fbTimeline.length}</span></button>
                          <button type="button" role="tab" aria-selected={fbView === 'feedback'} className={fbView === 'feedback' ? 'is-active' : ''} onClick={() => switchFbView('feedback')}>反馈 <span>{fbScopedFeedback.length}</span></button>
                          <button type="button" role="tab" aria-selected={fbView === 'reports'} className={fbView === 'reports' ? 'is-active' : ''} onClick={() => switchFbView('reports')}>晨报 <span>{fbScopedReports.length}</span></button>
                        </div>
                        <div className="gm-fb-scope-tabs" role="group" aria-label="归档范围">
                          <button type="button" className={fbScope === 'active' ? 'is-active' : ''} aria-pressed={fbScope === 'active'} onClick={() => switchFbScope('active')}>当前</button>
                          <button type="button" className={fbScope === 'archived' ? 'is-active' : ''} aria-pressed={fbScope === 'archived'} onClick={() => switchFbScope('archived')}>已归档 <span>{fbArchivedCount}</span></button>
                        </div>
                      </div>
                      <p>按日期折叠查看反馈、用户原声与晨报；用处理结果快速收窄范围。勾选后可跨类型批量归档或删除，点单条在右侧看详情。</p>
                    </div>

                    {fbStats && (
                      <div className="gm-fb-stats" aria-label="池统计">
                        <span className="gm-fb-stat">未结 <strong>{fbStats.byStatus.new || 0}</strong> 新 · <strong>{fbStats.byStatus.ask || 0}</strong> 白天问 · <strong>{fbStats.byStatus.blocked || 0}</strong> 留人</span>
                        <span className="gm-fb-stat">已修复 <strong>{fbStats.byStatus.fixed || 0}</strong> · 不修 <strong>{fbStats.byStatus.wontfix || 0}</strong> · 归档 <strong>{fbStats.totals.archived}</strong></span>
                        <span className="gm-fb-stat">经验库 <strong>{fbStats.lessons}</strong> 条</span>
                        {fbStats.dupes.length > 0 && (
                          <span
                            className="gm-fb-stat is-dupe"
                            title={fbStats.dupes.map((d) => `${d.titles[0]} ↔ ${d.titles[1]}`).join('\n')}
                          >疑似同题 {fbStats.dupes.length} 组（夜间消化时人工合并）</span>
                        )}
                        <button type="button" className="gm-fb-lessons-toggle" aria-expanded={fbLessonsOpen} onClick={() => setFbLessonsOpen((v) => !v)}>{fbLessonsOpen ? '收起经验库' : '看经验库'}</button>
                      </div>
                    )}
                    {fbLessonsOpen && (
                      <pre className="gm-fb-lessons">{(fbLessons && fbLessons.text) || '（经验库还没有条目——夜间消化 §1.6 萃取后落在这里）'}</pre>
                    )}

                    {fbError && <p className="gm-fb-error">{fbError}</p>}
                    {fbNotice && <p className="gm-fb-notice" role="status">{fbNotice}</p>}
                    {!fbData && fbLoading && (
                      <div className="gm-fb-loading" aria-label="正在读取反馈池">
                        <span className="gm-skeleton is-heading" />
                        <span className="gm-skeleton is-row" />
                        <span className="gm-skeleton is-row is-short" />
                      </div>
                    )}

                    {fbData && (
                      <>
                        {fbView !== 'reports' && (
                          <section className="gm-fb-result-panel" aria-label="处理结果筛选">
                            <div className="gm-fb-result-head">
                              <div>
                                <strong>处理结果</strong>
                                <span>{fbFilterActive ? `当前只看「${fbFilterLabel}」` : '按状态快速收窄反馈'}</span>
                              </div>
                              {fbFilterActive && (
                                <button type="button" className="gm-fb-clear-filter" onClick={() => switchFbFilter('all')}>清除筛选</button>
                              )}
                            </div>
                            <div className="gm-fb-filters" role="group" aria-label="按处理结果筛选">
                              {FB_RESULT_FILTERS.map((filter) => {
                                const count = filter.id === 'all'
                                  ? fbScopedFeedback.length
                                  : fbScopedFeedback.filter((item) => item.status === filter.id).length
                                return (
                                  <button
                                    key={filter.id}
                                    type="button"
                                    data-filter={filter.id}
                                    className={'gm-fb-chip' + (fbFilter === filter.id ? ' is-on' : '') + (count === 0 ? ' is-zero' : '')}
                                    aria-pressed={fbFilter === filter.id}
                                    aria-label={`${filter.label}，${count} 条`}
                                    onClick={() => switchFbFilter(filter.id)}
                                  >
                                    <span className={'gm-fb-filter-dot is-' + filter.id} aria-hidden="true" />
                                    <span>{filter.label}</span>
                                    <span className="gm-fb-chip-count">{count}</span>
                                  </button>
                                )
                              })}
                            </div>
                            {fbFilterActive && (
                              <p className="gm-fb-filter-note">
                                当前只显示处理结果为「{fbFilterLabel}」的反馈{fbView === 'timeline' ? '；晨报与用户原声已暂时收起' : ''}。
                              </p>
                            )}
                          </section>
                        )}

                        <div className="gm-fb-toolbar">
                          <button
                            type="button"
                            className="gm-fb-select-all"
                            disabled={!fbVisibleKeys.length || fbBusy}
                            onClick={() => setFbSelected(fbAllVisibleSelected ? [] : fbVisibleKeys)}
                          >
                            {fbAllVisibleSelected ? '取消全选' : '全选当前结果'}
                          </button>
                          <span className="gm-fb-selected-count">{fbSelected.length ? `已选 ${fbSelected.length} 项` : '可跨反馈与晨报多选'}</span>
                          <button
                            type="button"
                            className="gm-fb-collapse-all"
                            disabled={!fbCurrentDayKeys.length}
                            aria-label={fbAllDaysCollapsed ? '展开全部日期' : '折叠全部日期'}
                            onClick={toggleAllFbDates}
                          >
                            <span className={'gm-fb-collapse-icon' + (fbAllDaysCollapsed ? ' is-expand' : '')} aria-hidden="true" />
                            {fbAllDaysCollapsed ? '展开全部日期' : '折叠全部日期'}
                          </button>
                          <div className="gm-fb-batch-actions">
                            {fbScope === 'active'
                              ? <button type="button" className="gm-btn" disabled={!fbSelected.length || fbBusy} onClick={() => void runFbAction('archive')}>归档</button>
                              : <button type="button" className="gm-btn" disabled={!fbSelected.length || fbBusy} onClick={() => void runFbAction('restore')}>恢复</button>}
                            <button type="button" className="gm-btn is-danger-quiet" disabled={!fbSelected.length || fbBusy} onClick={() => setFbConfirmDelete(true)}>删除</button>
                          </div>
                        </div>

                        {fbConfirmDelete && (
                          <div className="gm-fb-confirm" role="alert">
                            <div><strong>彻底删除已选的 {fbSelected.length} 项？</strong><span>删除后无法恢复；只想隐藏，请用归档。</span></div>
                            <div>
                              <button type="button" className="gm-btn is-danger" disabled={fbBusy} onClick={() => void runFbAction('delete')}>{fbBusy ? '删除中…' : '确认删除'}</button>
                              <button type="button" className="gm-btn" disabled={fbBusy} onClick={() => setFbConfirmDelete(false)}>取消</button>
                            </div>
                          </div>
                        )}

                        {fbView === 'timeline' && (
                          fbDisplayedTimeline.length === 0
                            ? (
                              <FbEmptyState
                                title={fbFilterActive ? `没有处理结果为「${fbFilterLabel}」的反馈` : fbScope === 'archived' ? '归档里还没有记录' : '还没有反馈或晨报'}
                                description={fbFilterActive ? '可以换一个处理结果，或清除筛选查看当前范围的全部记录。' : fbScope === 'archived' ? '归档后的反馈与晨报会收在这里，之后仍可恢复。' : '模型提交反馈、夜间留下晨报后，会按日期出现在这里。'}
                                actionLabel={fbFilterActive ? '查看全部结果' : undefined}
                                onAction={fbFilterActive ? () => switchFbFilter('all') : undefined}
                              />
                            )
                            : (
                              <div className="gm-fb-date-groups" aria-label="反馈与晨报时间线">
                                {fbTimelineGroups.map((group) => (
                                  <FbDateSection
                                    key={group.key}
                                    id={`timeline-${group.key}`}
                                    label={group.label}
                                    summary={fbTimelineGroupSummary(group.entries)}
                                    count={group.entries.length}
                                    unit="条"
                                    collapsed={fbCollapsedDates.includes(group.key)}
                                    onToggle={() => toggleFbDate(group.key)}
                                  >
                                    <ol className="gm-fb-timeline" aria-label={`${group.label}的记录`}>
                                      {group.entries.map((entry) => {
                                        if (entry.type === 'feedback') {
                                          const it = entry.item
                                          const selected = fbSelected.includes(entry.key)
                                          return (
                                            <li key={entry.key} className={'gm-fb-timeline-item is-feedback' + (selected ? ' is-selected' : '') + (it.archived ? ' is-archived' : '')}>
                                              <label className="gm-fb-check" title="选择这条反馈"><input type="checkbox" aria-label={`选择反馈：${it.title}`} checked={selected} onChange={() => toggleFbSelected(entry.key)} /><span aria-hidden="true" /></label>
                                              <span className="gm-fb-event-mark" aria-hidden="true" />
                                              <button type="button" className="gm-fb-timeline-main" onClick={() => openFbFeedback(it.id)}>
                                                <span className="gm-fb-event-meta">
                                                  <time dateTime={fbDateTimeAttr(entry.time)}>{fmtFbClock(entry.time)}</time>
                                                  <span className="gm-fb-event-kind">反馈</span>
                                                  <span className={'gm-fb-badge is-' + it.status}>{FB_STATUS_LABEL[it.status] || it.status}</span>
                                                  {it.archived && <span className="gm-fb-archived">已归档</span>}
                                                </span>
                                                <span className="gm-fb-event-title">{it.title}</span>
                                                <span className="gm-fb-event-summary">{it.detail}</span>
                                                <span className={'gm-fb-event-progress is-' + it.status} title={feedbackProgress(it)}><b>处理情况</b>{feedbackProgress(it)}</span>
                                                <span className="gm-fb-event-foot"><span>{FB_TARGET_LABEL[it.target] || it.target}{it.targetName ? ` · ${it.targetName}` : ''}</span><span>{FB_KIND_LABEL[it.kind] || it.kind} · {it.severity}</span></span>
                                              </button>
                                            </li>
                                          )
                                        }
                                        if (entry.type === 'report') {
                                          const r = entry.report
                                          const selected = fbSelected.includes(entry.key)
                                          return (
                                            <li key={entry.key} className={'gm-fb-timeline-item is-report' + (selected ? ' is-selected' : '') + (r.archived ? ' is-archived' : '')}>
                                              <label className="gm-fb-check" title="选择这份晨报"><input type="checkbox" aria-label={`选择晨报：${r.name}`} checked={selected} onChange={() => toggleFbSelected(entry.key)} /><span aria-hidden="true" /></label>
                                              <span className="gm-fb-event-mark" aria-hidden="true" />
                                              <button type="button" className="gm-fb-timeline-main" onClick={() => void openFbReport(r.name)}>
                                                <span className="gm-fb-event-meta"><span className="gm-fb-event-kind">晨报</span>{r.archived && <span className="gm-fb-archived">已归档</span>}</span>
                                                <span className="gm-fb-event-title">{r.name.replace(/\.md$/, '')}</span>
                                                <span className="gm-fb-event-summary">夜间消化记录与次日交接</span>
                                                <span className="gm-fb-event-foot"><span>{Math.max(1, Math.round(r.size / 1024))} KB</span><span>Markdown</span></span>
                                              </button>
                                            </li>
                                          )
                                        }
                                        return (
                                          <li key={entry.key} className="gm-fb-timeline-item is-user">
                                            <span className="gm-fb-check is-readonly" title="用户原声来自 gaea-desktop，只读">只读</span>
                                            <span className="gm-fb-event-mark" aria-hidden="true" />
                                            <div className="gm-fb-timeline-main">
                                              <span className="gm-fb-event-meta"><time dateTime={fbDateTimeAttr(entry.time)}>{fmtFbClock(entry.time)}</time><span className="gm-fb-event-kind">用户原声</span></span>
                                              <span className="gm-fb-event-summary is-strong">{entry.user.text}</span>
                                              <span className="gm-fb-event-foot"><span>{entry.user.type || '反馈'}{entry.user.preset ? ` · ${entry.user.preset}` : ''}</span></span>
                                            </div>
                                          </li>
                                        )
                                      })}
                                    </ol>
                                  </FbDateSection>
                                ))}
                              </div>
                            )
                        )}

                        {fbView === 'feedback' && (
                          fbVisibleFeedback.length === 0
                            ? (
                              <FbEmptyState
                                title={fbFilterActive ? `没有处理结果为「${fbFilterLabel}」的反馈` : fbScope === 'archived' ? '归档里还没有反馈' : '还没有反馈'}
                                description={fbFilterActive ? '换一个处理结果，或清除筛选查看当前范围的全部反馈。' : fbScope === 'archived' ? '归档后的反馈会出现在这里，仍可恢复或彻底删除。' : '模型提交反馈后会按日期归入这里。'}
                                actionLabel={fbFilterActive ? '查看全部结果' : undefined}
                                onAction={fbFilterActive ? () => switchFbFilter('all') : undefined}
                              />
                            )
                            : (
                              <div className="gm-fb-date-groups" aria-label="反馈池">
                                {fbFeedbackGroups.map((group) => (
                                  <FbDateSection
                                    key={group.key}
                                    id={`feedback-${group.key}`}
                                    label={group.label}
                                    summary={fbFeedbackGroupSummary(group.entries)}
                                    count={group.entries.length}
                                    unit="条"
                                    collapsed={fbCollapsedDates.includes(group.key)}
                                    onToggle={() => toggleFbDate(group.key)}
                                  >
                                    <ul className="gm-fb-list gm-fb-manage-list" aria-label={`${group.label}的反馈`}>
                                      {group.entries.map((it) => {
                                        const key = `feedback:${it.id}`
                                        const selected = fbSelected.includes(key)
                                        return (
                                          <li key={it.id} className={'gm-fb-item is-' + it.status + (selected ? ' is-selected' : '') + (it.archived ? ' is-archived' : '')}>
                                            <label className="gm-fb-check" title="选择这条反馈"><input type="checkbox" aria-label={`选择反馈：${it.title}`} checked={selected} onChange={() => toggleFbSelected(key)} /><span aria-hidden="true" /></label>
                                            <button type="button" className="gm-fb-row-main" onClick={() => openFbFeedback(it.id)}>
                                              <span className="gm-fb-item-top"><span className="gm-fb-item-title">{it.title}</span><span className={'gm-fb-badge is-' + it.status}>{FB_STATUS_LABEL[it.status] || it.status}</span></span>
                                              <span className="gm-fb-item-meta">{FB_TARGET_LABEL[it.target] || it.target}{it.targetName ? ` · ${it.targetName}` : ''} · {FB_KIND_LABEL[it.kind] || it.kind} · {it.severity}{it.occurrences > 1 ? ` · ×${it.occurrences}` : ''} · {fmtFbClock(fbFeedbackTime(it))}</span>
                                              <span className={'gm-fb-item-progress is-' + it.status} title={feedbackProgress(it)}><b>处理情况</b>{feedbackProgress(it)}</span>
                                              <span className="gm-fb-item-detail">{it.detail}</span>
                                            </button>
                                          </li>
                                        )
                                      })}
                                    </ul>
                                  </FbDateSection>
                                ))}
                              </div>
                            )
                        )}

                        {fbView === 'reports' && (
                          fbScopedReports.length === 0
                            ? <FbEmptyState title={fbScope === 'archived' ? '还没有归档的晨报' : '还没有晨报'} description={fbScope === 'archived' ? '归档后的晨报会出现在这里，仍可恢复或彻底删除。' : '夜间消化首跑后，每晚会留一份晨报在这里。'} />
                            : (
                              <div className="gm-fb-date-groups" aria-label="晨报归档">
                                {fbReportGroups.map((group) => (
                                  <FbDateSection
                                    key={group.key}
                                    id={`reports-${group.key}`}
                                    label={group.label}
                                    summary="Markdown · 夜间消化记录"
                                    count={group.entries.length}
                                    unit="份"
                                    collapsed={fbCollapsedDates.includes(group.key)}
                                    onToggle={() => toggleFbDate(group.key)}
                                  >
                                    <ul className="gm-fb-report-manage-list" aria-label={`${group.label}的晨报`}>
                                      {group.entries.map((r) => {
                                        const key = `report:${r.name}`
                                        const selected = fbSelected.includes(key)
                                        return (
                                          <li key={r.name} className={'gm-fb-report-row' + (selected ? ' is-selected' : '') + (r.archived ? ' is-archived' : '')}>
                                            <label className="gm-fb-check" title="选择这份晨报"><input type="checkbox" aria-label={`选择晨报：${r.name}`} checked={selected} onChange={() => toggleFbSelected(key)} /><span aria-hidden="true" /></label>
                                            <button type="button" className="gm-fb-report-main" onClick={() => void openFbReport(r.name)}>
                                              <span><strong>{r.name.replace(/\.md$/, '')}</strong><small>Markdown · {Math.max(1, Math.round(r.size / 1024))} KB{r.archived ? ' · 已归档' : ''}</small></span>
                                              <span>查看详情</span>
                                            </button>
                                          </li>
                                        )
                                      })}
                                    </ul>
                                  </FbDateSection>
                                ))}
                              </div>
                            )
                        )}
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </main>

          <button type="button" className="gm-inspector-scrim" aria-label="收起阅读台" onClick={closeInspector} />

          <aside className="gm-inspector" aria-label={fbDetail ? '反馈详情' : utilityView ? '记忆库工具' : composer ? '新建记忆' : '阅读与编辑'}>
            <div className="gm-inspector-top">
              <span>{fbDetail ? (fbDetail.type === 'report' ? '晨报详情' : '反馈详情') : utilityView === 'status' ? '检索引擎' : utilityView === 'preview' ? '会话视角' : composer ? '新建记忆' : '阅读台'}</span>
              <button type="button" className="gm-btn gm-icon-btn gm-inspector-close" aria-label="关闭侧栏" title="关闭" onClick={closeInspector}>
                <IconClose />
              </button>
            </div>

            {utilityView === 'status' && (
              <section className="gm-utility gm-status-panel" aria-label="检索引擎状态">
                <div className="gm-utility-intro">
                  <h2>检索链路</h2>
                  <p>向量召回与本地精排可以独立启停。这里只报告当前状态，不修改模型配置。</p>
                </div>
                <div className="gm-engine-cards">
                  {arms.map(({ name, arm }) => (
                    <article key={name} className={'gm-engine-card' + (arm.on && arm.ready ? ' is-ready' : '')}>
                      <div className="gm-engine-card-head">
                        <span>{name}</span>
                        <strong>{arm.on && arm.ready ? '就绪' : arm.on ? '未就绪' : '已关闭'}</strong>
                      </div>
                      <code>{arm.model || '未绑定模型'}</code>
                      <p>{arm.lastError || arm.reason || arm.baseUrl || (arm.on ? '正在等待服务响应。' : '当前查询只会使用已启用的检索能力。')}</p>
                    </article>
                  ))}
                </div>
                <dl className="gm-status-facts">
                  <div><dt>待向量化</dt><dd>{status?.pendingVectors ?? inv.pendingVectors}</dd></div>
                  <div><dt>读不出的文件</dt><dd>{inv.problems.length}</dd></div>
                  <div><dt>索引修订</dt><dd>r{inv.revision}</dd></div>
                </dl>
                {inv.problems.length > 0 && (
                  <ul className="gm-problem-list">
                    {inv.problems.map((p) => <li key={p.file}><code>{p.file}</code><span>{p.reason}</span></li>)}
                  </ul>
                )}
                <button type="button" className="gm-btn" onClick={() => void reload()}><IconRefresh />重新检测</button>
              </section>
            )}

            {fbDetail?.type === 'feedback' && (
              fbDetailItem ? (
                <section className="gm-utility gm-fb-detail" aria-label="反馈详情">
                  <div className="gm-fb-detail-head">
                    <span className={'gm-fb-badge is-' + fbDetailItem.status}>{FB_STATUS_LABEL[fbDetailItem.status] || fbDetailItem.status}</span>
                    {fbDetailItem.archived && <span className="gm-fb-archived">已归档</span>}
                    <time>{fmtFbTime(fbDetailItem.updatedAt || fbDetailItem.createdAt)}</time>
                  </div>
                  <h2>{fbDetailItem.title}</h2>
                  <div className="gm-fb-detail-section">
                    <h3>现象与说明</h3>
                    <p>{fbDetailItem.detail}</p>
                  </div>
                  <div className="gm-fb-detail-section is-resolution">
                    <h3>处理情况</h3>
                    <p><strong>{FB_STATUS_LABEL[fbDetailItem.status] || fbDetailItem.status}</strong> · {feedbackProgress(fbDetailItem)}</p>
                  </div>
                  {fbDetailItem.daytimeAnswer && (
                    <section className="gm-fb-answer-saved" aria-label="已提交的白天回答">
                      <div className="gm-fb-answer-saved-head">
                        <span>已提交的回答</span>
                        <time>{fmtFbTime(fbDetailItem.daytimeAnswer.answeredAt)}</time>
                      </div>
                      <strong>{FB_ANSWER_LABEL[fbDetailItem.daytimeAnswer.decision] || fbDetailItem.daytimeAnswer.decision}</strong>
                      <p>{fbDetailItem.daytimeAnswer.text}</p>
                      {fbDetailItem.status === 'new' && <small>已写回反馈池，下一次夜间消化会按这个决定继续。</small>}
                    </section>
                  )}
                  {fbDetailItem.status === 'ask' && !fbDetailItem.archived && (
                    <section className="gm-fb-answer-form" aria-label="回答白天问">
                      <div className="gm-fb-answer-head">
                        <span>等你决定</span>
                        <h3>回答这条「白天问」</h3>
                        <p>你的回答会写进反馈条目并重新进入夜间队列。下一次消化会按你的选择处理，再在晨报里交代结果。</p>
                      </div>
                      <fieldset className="gm-fb-answer-options">
                        <legend>选择处理方向</legend>
                        {FB_ANSWER_OPTIONS.map((option) => (
                          <label key={option.id} className={'gm-fb-answer-option' + (fbAnswerDecision === option.id ? ' is-on' : '')}>
                            <input
                              type="radio"
                              name={`gm-fb-answer-${fbDetailItem.id}`}
                              value={option.id}
                              checked={fbAnswerDecision === option.id}
                              onChange={() => { setFbAnswerDecision(option.id); setFbAnswerError('') }}
                            />
                            <span><strong>{option.label}</strong><small>{option.description}</small></span>
                          </label>
                        ))}
                      </fieldset>
                      <label className="gm-fb-answer-field">
                        <span>{fbAnswerDecision === 'custom' ? '你的决定（必填）' : '补充回答（可选）'}</span>
                        <textarea
                          rows={4}
                          maxLength={800}
                          value={fbAnswerText}
                          aria-invalid={Boolean(fbAnswerError)}
                          placeholder={fbAnswerDecision === 'custom' ? '写清你的选择或方案，例如：选 B，先不要改默认行为。' : fbAnswerDecision === 'decline' ? '可补充不处理的原因，例如：先观察一周。' : '可补充同意范围，例如：只继续处理建议里的第一步。'}
                          onChange={(event) => { setFbAnswerText(event.target.value); setFbAnswerError('') }}
                        />
                        <small>{[...fbAnswerText].length} / 800</small>
                      </label>
                      {fbAnswerError && <p className="gm-fb-answer-error" role="alert">{fbAnswerError}</p>}
                      <div className="gm-fb-answer-actions">
                        <button type="button" className="gm-btn is-primary" disabled={fbAnswerBusy} onClick={() => void submitFbAnswer()}>{fbAnswerBusy ? '提交中…' : '提交回答并重新排队'}</button>
                        <small>只写回决定，不会立刻修改代码。</small>
                      </div>
                    </section>
                  )}
                  <dl className="gm-fb-detail-facts">
                    <div><dt>对象</dt><dd>{FB_TARGET_LABEL[fbDetailItem.target] || fbDetailItem.target}{fbDetailItem.targetName ? ` · ${fbDetailItem.targetName}` : ''}</dd></div>
                    <div><dt>性质</dt><dd>{FB_KIND_LABEL[fbDetailItem.kind] || fbDetailItem.kind} · {fbDetailItem.severity}</dd></div>
                    <div><dt>来源</dt><dd>{fbDetailItem.origin} · 出现 {fbDetailItem.occurrences || 1} 次</dd></div>
                    <div><dt>创建</dt><dd>{fmtFbTime(fbDetailItem.createdAt)}</dd></div>
                    <div><dt>反馈 ID</dt><dd><code>{fbDetailItem.id}</code></dd></div>
                  </dl>
                </section>
              ) : (
                <div className="gm-fb-empty">这条反馈已不存在。</div>
              )
            )}

            {fbDetail?.type === 'report' && (
              <section className="gm-utility gm-fb-detail gm-fb-report-detail" aria-label="晨报详情">
                <div className="gm-fb-detail-head"><span>晨报</span>{fbReports.find((r) => r.name === fbDetail.name)?.archived && <span className="gm-fb-archived">已归档</span>}</div>
                <h2>{fbDetail.name.replace(/\.md$/, '')}</h2>
                {fbReport?.name === fbDetail.name
                  ? <div className="gm-detail-body gm-fb-report-doc">{renderMemoryBody(fbReport.text)}</div>
                  : <div className="gm-fb-loading"><span className="gm-skeleton is-heading" /><span className="gm-skeleton is-row" /><span className="gm-skeleton is-row is-short" /></div>}
              </section>
            )}

            {utilityView === 'preview' && (
              <section className="gm-utility gm-preview-panel" aria-label="会话视角">
                <div className="gm-utility-intro">
                  <h2>会话视角</h2>
                  <p>只预览三层隔离后的结果，不会写入或改变任何记忆。</p>
                </div>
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
                <button type="button" className="gm-btn is-soft gm-preview-run" onClick={() => { setPreviewRevealed(false); void runPreview() }}>预览</button>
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
                      <pre className="gm-pre" tabIndex={0}>{preview.text || '（这个会话没有可见记忆，不注入记忆块）'}</pre>
                    )}
                  </>
                )}
              </section>
            )}

            {centerView === 'memory' && !fbDetail && !utilityView && !composer && selected && (!detail || detail.key !== selected) && (
              <div className="gm-detail-loading" aria-label="正在读取记忆">
                <span className="gm-skeleton is-heading" />
                <span className="gm-skeleton" />
                <span className="gm-skeleton is-row" />
                <span className="gm-skeleton is-short" />
              </div>
            )}

            {centerView === 'memory' && !fbDetail && !utilityView && composer && (
              <section className="gm-composer" aria-label="记一条">
                <div className="gm-panel-head">
                  <div>
                    <span className="gm-content-kicker">便签</span>
                    <h2>记下一条记忆</h2>
                  </div>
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

            {centerView === 'memory' && !fbDetail && !utilityView && !composer && detail && detail.key === selected && (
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

/* 顶部：身份与仅有的两枚动作（尺寸在下方「阅读室」段统一覆写） */
.gm-head{position:relative;z-index:20;flex:none;display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;border-bottom:1px solid var(--gm-line);}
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

/* 主体骨架 */
.gm-workspace{position:relative;flex:1;min-height:0;min-width:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-rail{min-width:0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:24px;padding:22px 16px 20px;border-right:1px solid var(--gm-line);background:linear-gradient(180deg,var(--gm-rail),color-mix(in srgb,var(--gm-rail) 72%,var(--gm-paper)));}
.gm-rail-block{min-width:0;}
.gm-rail-eyebrow{margin:0 0 10px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.09em;}
.gm-rail-total{display:flex;align-items:baseline;gap:7px;margin-bottom:14px;}
.gm-rail-total strong{font-size:36px;font-weight:720;letter-spacing:-.055em;line-height:1;}
.gm-rail-total span{color:var(--gm-muted);font-size:11.5px;}
.gm-filter-list{display:flex;flex-direction:column;gap:3px;}
.gm-filter{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:36px;padding:0 9px;border:0;border-radius:9px;background:transparent;color:var(--gm-secondary);text-align:left;font-size:12px;transition:background .15s ease,color .15s ease;}
.gm-filter:hover{background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-filter.is-active{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);font-weight:660;}
.gm-filter-count{color:var(--gm-muted);font-size:10.5px;font-variant-numeric:tabular-nums;}
.gm-filter.is-active .gm-filter-count{color:var(--gm-accent-ink);}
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
.gm-search kbd{display:inline-grid;place-items:center;min-width:23px;height:23px;padding:0 6px;border:1px solid var(--gm-line-strong);border-bottom-width:2px;border-radius:6px;background:var(--gm-paper);color:var(--gm-muted);font-family:var(--gm-mono);font-size:10.5px;line-height:1;}
.gm-search-state{flex:none;color:var(--gm-muted);font-size:11px;white-space:nowrap;}
.gm-clear{min-height:29px!important;}
.gm-main-scroll{flex:1;min-height:0;overflow-y:auto;scroll-behavior:smooth;padding:22px 22px 52px;}
.gm-content-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:15px;padding:0 2px;}
.gm-content-kicker{display:block;margin-bottom:4px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.08em;}
.gm-section-title{margin:0;font-size:19px;font-weight:700;letter-spacing:-.025em;line-height:1.25;text-wrap:balance;}
.gm-content-note{flex:none;padding-bottom:2px;color:var(--gm-muted);font-size:10.5px;white-space:nowrap;}
.gm-tree{display:flex;flex-direction:column;gap:29px;}
.gm-list{display:flex;flex-direction:column;gap:0;overflow:hidden;border:1px solid var(--gm-line);border-radius:15px;background:var(--gm-panel);box-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 3%,transparent);}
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
.gm-preview-visible{margin:2px 0 0;font-size:10.5px;line-height:1.55;}
.gm-pre{margin:0;max-height:360px;overflow:auto;padding:12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);color:var(--gm-secondary);font-family:var(--gm-mono);font-size:10.5px;line-height:1.62;white-space:pre-wrap;overflow-wrap:anywhere;}

/* 加载 */
.gm-loading{flex:1;min-height:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-loading-rail{padding:24px 18px;border-right:1px solid var(--gm-line);background:var(--gm-rail);}
.gm-loading-main{padding:20px 22px;border-right:1px solid var(--gm-line);}
.gm-loading-reader{padding:34px 22px;}

@keyframes gm-pulse{0%,100%{opacity:.5}50%{opacity:.9}}
@keyframes gm-inspector-in{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:translateX(0)}}

/* 响应式三档（1080 / 760 / 540）与 prefers-reduced-motion 统一收在文件末尾：这里是
   旧重做残留的第二套同名容器块，已删——其中仍独一份活着的规则（关闭钮对齐、窄屏
   命中列表、540 档的馆藏大字与阅读台内距）并进了末尾那套同名块。 */
/* ── 记忆库阅读室：先馆藏，后工具；阅读台按需出现 ───────────────────── */
.gm-head{min-height:72px;padding:14px 20px 13px 24px;background:color-mix(in srgb,var(--gm-panel-strong) 94%,var(--gm-paper));}
.gm-mark{width:38px;height:38px;border-radius:11px;}
.gm-id-text h1{font-size:25px;font-weight:730;letter-spacing:-.04em;}
.gm-id-text p{margin-top:4px;color:var(--gm-muted);font-size:11.5px;}
.gm-revision{min-height:24px;padding:0 4px;font-size:10.5px;}
.gm-refresh{width:36px;padding:0;}
.gm-refresh .gm-btn-label{display:none;}

/* 默认两栏。选中条目、写便签或打开工具时，阅读抽屉才占第三栏。 */
.gm-workspace{grid-template-columns:200px minmax(0,1fr);}
.gm-root.has-inspector .gm-workspace{grid-template-columns:200px minmax(0,1fr) minmax(390px,440px);}
.gm-inspector{display:none;}
.gm-root.has-inspector .gm-inspector{display:flex;animation:gm-inspector-in .2s ease-out;}
.gm-loading{grid-template-columns:200px minmax(0,1fr);}
.gm-loading-reader{display:none;}

/* 左栏只负责馆藏、筛选和工具入口。 */
.gm-rail{gap:22px;padding:22px 14px 16px;background:color-mix(in srgb,var(--gm-rail) 84%,var(--gm-paper));}
.gm-rail-eyebrow{margin-bottom:9px;color:var(--gm-muted);font-size:10px;letter-spacing:.12em;}
.gm-rail-total{gap:5px;margin-bottom:13px;}
.gm-rail-total strong{font-size:40px;font-weight:720;letter-spacing:-.06em;}
.gm-rail-total span{font-size:11px;}
.gm-filter{min-height:38px;padding:0 10px;border-radius:10px;}
.gm-filter.is-active{background:var(--gm-accent-wash-strong);}
.gm-filter-count{font-size:11px;}
.gm-rail-status{padding-top:15px;border-top:1px solid var(--gm-line);}
.gm-rail-status .gm-filter-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;}
.gm-rail-status .gm-filter{min-height:32px;padding:0 8px;border-radius:8px;font-size:11px;}
.gm-rail-status .gm-filter.is-active{background:color-mix(in srgb,var(--gm-ink) 7%,transparent);color:var(--gm-ink);font-weight:660;}
.gm-rail-status .gm-filter.is-active .gm-filter-count{color:var(--gm-secondary);}
.gm-rail-tools{margin-top:-2px;padding-top:18px;border-top:1px solid var(--gm-line);}
.gm-tool-link{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:52px;padding:8px 9px;border:0;border-radius:10px;background:transparent;color:var(--gm-secondary);text-align:left;transition:background .16s ease,color .16s ease;}
.gm-tool-link>span{display:flex;flex-direction:column;gap:2px;min-width:0;}
.gm-tool-link strong{color:var(--gm-secondary);font-size:12px;font-weight:660;line-height:1.4;}
.gm-tool-link small{overflow:hidden;color:var(--gm-muted);font-size:10px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gm-tool-link em{flex:none;color:var(--gm-muted);font-size:10px;font-style:normal;font-weight:650;white-space:nowrap;}
.gm-tool-link em.is-ok{color:var(--gm-ok);}
.gm-tool-link em.is-warn{color:var(--gm-danger);}
.gm-tool-link>svg{flex:none;color:var(--gm-muted);}
.gm-tool-link:hover,.gm-tool-link.is-active{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);}
.gm-tool-link:hover strong,.gm-tool-link.is-active strong,.gm-tool-link.is-active>svg{color:var(--gm-accent-ink);}
.gm-rail-foot{margin-top:auto;padding-top:16px;border-top:1px solid var(--gm-line);font-size:9px;}

/* 中栏像一张索引纸：宽屏限宽，不再把每一条都关进盒子里。 */
.gm-main{background:var(--gm-paper);}
.gm-main-head{padding:16px clamp(20px,3.5vw,52px) 14px;background:color-mix(in srgb,var(--gm-paper) 96%,var(--gm-panel));}
.gm-search{max-width:1040px;min-height:46px;border-radius:12px;background:var(--gm-panel-strong);box-shadow:none;}
.gm-search input{font-size:14px;}
.gm-main-scroll{padding:26px clamp(20px,3.5vw,52px) 64px;}
.gm-tree,.gm-results{width:100%;max-width:1040px;margin-inline:0;}
.gm-tree{gap:0;}
.gm-content-head{align-items:center;margin-bottom:22px;padding:0 0 12px;border-bottom:1px solid var(--gm-line-strong);}
.gm-section-title{font-size:21px;font-weight:720;letter-spacing:-.03em;}
.gm-content-note{font-size:10.5px;}
.gm-dimension-filter{display:flex;align-items:center;gap:8px;margin:-8px 0 14px;padding:9px 10px 9px 12px;border:1px solid var(--gm-line);border-radius:11px;background:var(--gm-panel);}
.gm-dimension-filter label{display:flex;align-items:center;gap:10px;min-width:0;color:var(--gm-secondary);font-size:11px;font-weight:650;}
.gm-dimension-filter select{min-width:220px;max-width:100%;min-height:34px;padding:0 30px 0 10px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:11.5px;}
.gm-dimension-filter .gm-btn{min-height:32px;font-size:11px;}
.gm-list{overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;}
.gm-card{padding:12px 15px 12px 17px;border-bottom:1px solid var(--gm-line);border-radius:0;}
.gm-card::before{top:11px;bottom:11px;width:2px;}
.gm-card-main{gap:3px;}
.gm-card-title strong{font-size:13.5px;font-weight:670;}
.gm-card-summary{display:block;overflow:hidden;color:var(--gm-secondary);font-size:12px;line-height:1.55;text-overflow:ellipsis;white-space:nowrap;}
.gm-card-meta{gap:2px 9px;font-size:10px;}
.gm-card-scope{color:var(--gm-accent-ink);font-weight:660;}
.gm-flat-list{border-top:1px solid var(--gm-line);}
.gm-card:hover{background:color-mix(in srgb,var(--gm-accent-wash) 52%,transparent);border-radius:10px;}
.gm-card.is-selected{border-radius:10px;background:var(--gm-accent-wash-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 20%,transparent);}
.gm-card:last-child{border-bottom:1px solid var(--gm-line);}
.gm-empty,.gm-no-results,.gm-filter-empty{box-shadow:none;background:var(--gm-panel);}
.gm-hit-list{gap:2px;}
.gm-hit{padding:0 2px;}
.gm-hit .gm-card{background:var(--gm-panel);}

/* 右侧统一为抽屉：阅读、便签、检索引擎、反馈、会话预览共用一套边界。 */
.gm-inspector{min-width:0;gap:0;padding:0 0 34px;border-left:1px solid var(--gm-line-strong);background:linear-gradient(180deg,var(--gm-panel-strong),var(--gm-paper) 34%);box-shadow:none;}
.gm-inspector-top{position:sticky;z-index:4;top:0;display:flex;align-items:center;justify-content:space-between;min-height:54px;padding:8px 14px 8px 22px;border-bottom:1px solid var(--gm-line);background:color-mix(in srgb,var(--gm-panel-strong) 94%,transparent);backdrop-filter:blur(10px);}
.gm-inspector-top>span{color:var(--gm-muted);font-size:10px;font-weight:720;letter-spacing:.12em;}
.gm-inspector-close{display:inline-flex!important;width:34px!important;min-height:34px!important;padding:0;border-color:transparent;background:transparent;box-shadow:none;}
.gm-inspector-close:hover{background:var(--gm-accent-wash-strong);}
.gm-inspector>.gm-detail,.gm-inspector>.gm-composer,.gm-inspector>.gm-utility,.gm-inspector>.gm-detail-loading{margin:22px 22px 0;}
.gm-panel-head h2,.gm-detail-head h2{font-size:24px;font-weight:720;letter-spacing:-.035em;}
.gm-detail-kicker,.gm-content-kicker{font-size:10px;letter-spacing:.075em;}
.gm-detail-summary{font-size:12.5px;line-height:1.65;}
.gm-detail-body-wrap{padding:23px 22px 25px;border-radius:14px;background:var(--gm-paper);box-shadow:none;}
.gm-detail-body{font-size:14.5px;line-height:1.82;}
.gm-detail-meta{gap:7px 10px;font-size:10px;}
.gm-detail-actions{gap:8px;padding-top:17px;}
.gm-detail-actions .gm-btn{min-height:36px;}
.gm-composer{gap:16px;}
.gm-composer>textarea{min-height:190px;border-radius:12px;box-shadow:none;}

.gm-utility{display:flex;flex-direction:column;gap:17px;min-width:0;}
.gm-utility-intro{display:flex;flex-direction:column;gap:6px;}
.gm-utility-intro h2{margin:0;font-size:24px;font-weight:720;letter-spacing:-.035em;line-height:1.2;}
.gm-utility-intro p{margin:0;max-width:48ch;color:var(--gm-muted);font-size:12px;line-height:1.68;text-wrap:pretty;}
.gm-engine-cards{display:grid;gap:9px;}
.gm-engine-card{display:flex;flex-direction:column;gap:6px;padding:14px 15px;border:1px solid var(--gm-line);border-radius:12px;background:color-mix(in srgb,var(--gm-panel-strong) 72%,transparent);}
.gm-engine-card.is-ready{border-color:color-mix(in srgb,var(--gm-ok) 25%,var(--gm-line));}
.gm-engine-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.gm-engine-card-head span{font-size:12.5px;font-weight:680;}
.gm-engine-card-head strong{color:var(--gm-danger);font-size:10.5px;font-weight:680;}
.gm-engine-card.is-ready .gm-engine-card-head strong{color:var(--gm-ok);}
.gm-engine-card code{overflow-wrap:anywhere;color:var(--gm-secondary);font-family:var(--gm-mono);font-size:10.5px;}
.gm-engine-card p{margin:0;color:var(--gm-muted);font-size:11px;line-height:1.6;overflow-wrap:anywhere;}
.gm-status-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:0;border-top:1px solid var(--gm-line);border-bottom:1px solid var(--gm-line);}
.gm-status-facts>div{display:flex;flex-direction:column;gap:3px;padding:12px 10px 12px 0;}
.gm-status-facts>div+div{padding-left:12px;border-left:1px solid var(--gm-line);}
.gm-status-facts dt{color:var(--gm-muted);font-size:9.5px;}
.gm-status-facts dd{margin:0;font-size:15px;font-weight:680;font-variant-numeric:tabular-nums;}
.gm-problem-list{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;border-top:1px solid var(--gm-line);}
.gm-problem-list li{display:flex;flex-direction:column;gap:3px;padding:10px 0;border-bottom:1px solid var(--gm-line);font-size:11px;color:var(--gm-secondary);}
.gm-problem-list code{color:var(--gm-danger);font-family:var(--gm-mono);font-size:10px;overflow-wrap:anywhere;}
.gm-status-panel>.gm-btn{align-self:flex-start;}

/* 反馈工作区在主栏；右侧只承接单条详情。 */
.gm-fb-main-head{display:flex;align-items:center;justify-content:space-between;gap:18px;}
.gm-fb-heading{display:flex;flex-direction:column;gap:2px;}
.gm-fb-kicker{color:var(--gm-accent-ink);font-size:10px;font-weight:720;letter-spacing:.12em;}
.gm-fb-heading h2{margin:0;font-size:26px;font-weight:730;letter-spacing:-.04em;line-height:1.16;}
.gm-fb-refresh{min-height:36px!important;margin:0;padding:0 12px;font-size:11.5px;}
.gm-fb-main-scroll{padding-top:25px;}
.gm-fb-workspace{display:flex;flex-direction:column;gap:15px;width:100%;max-width:1040px;}
.gm-fb-overview{display:flex;flex-direction:column;gap:11px;padding-bottom:3px;}
.gm-fb-overview-top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 16px;}
.gm-fb-overview>p{max-width:72ch;margin:0;color:var(--gm-muted);font-size:12px;line-height:1.7;text-wrap:pretty;}
.gm-fb-view-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--gm-line);border-radius:12px;background:color-mix(in srgb,var(--gm-panel) 76%,transparent);}
.gm-fb-view-tabs button{display:inline-flex;align-items:center;gap:7px;min-height:34px;padding:0 12px;border:0;border-radius:9px;background:transparent;color:var(--gm-secondary);font-size:12px;font-weight:650;transition:background .18s ease,color .18s ease,box-shadow .18s ease,transform .12s ease;}
.gm-fb-view-tabs button>span{display:inline-grid;place-items:center;min-width:20px;height:19px;padding:0 5px;border-radius:6px;background:color-mix(in srgb,var(--gm-ink) 6%,transparent);color:var(--gm-muted);font-size:9.5px;font-weight:700;font-variant-numeric:tabular-nums;}
.gm-fb-view-tabs button:hover{background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-fb-view-tabs button:active{transform:translateY(1px);}
.gm-fb-view-tabs button.is-active{background:var(--gm-panel-strong);color:var(--gm-accent-ink);box-shadow:0 1px 5px color-mix(in srgb,var(--gm-ink) 8%,transparent),inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 16%,var(--gm-line));}
.gm-fb-view-tabs button.is-active>span{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);}
.gm-fb-scope-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-panel);}
.gm-fb-scope-tabs button{display:inline-flex;align-items:center;gap:5px;min-height:29px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--gm-muted);font-size:10.5px;font-weight:620;}
.gm-fb-scope-tabs button span{font-variant-numeric:tabular-nums;}
.gm-fb-scope-tabs button.is-active{background:var(--gm-panel-strong);color:var(--gm-ink);box-shadow:0 1px 4px color-mix(in srgb,var(--gm-ink) 8%,transparent);}
.gm-fb-error,.gm-fb-notice{margin:0;padding:10px 12px;border-radius:10px;font-size:11.5px;line-height:1.55;}
.gm-fb-error{border:1px solid color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-fb-notice{border:1px solid color-mix(in srgb,var(--gm-ok) 25%,var(--gm-line));background:color-mix(in srgb,var(--gm-ok) 7%,transparent);color:var(--gm-ok);}
.gm-fb-stats{display:flex;flex-wrap:wrap;align-items:center;gap:5px 14px;margin:0 0 10px;padding:8px 10px;border:1px solid var(--gm-line);border-radius:10px;background:color-mix(in srgb,var(--gm-panel-strong) 45%,transparent);color:var(--gm-muted);font-size:10.5px;}
.gm-fb-stat strong{color:var(--gm-ink);font-weight:720;font-variant-numeric:tabular-nums;}
.gm-fb-stat.is-dupe{color:var(--gm-accent-ink);}
.gm-fb-lessons-toggle{margin-left:auto;flex:none;min-height:26px;padding:0 10px;border:1px solid var(--gm-line);border-radius:8px;background:transparent;color:var(--gm-secondary);font-size:10.5px;font-weight:640;cursor:pointer;transition:border-color .16s ease,color .16s ease;}
.gm-fb-lessons-toggle:hover{border-color:var(--gm-line-strong);color:var(--gm-ink);}
.gm-fb-lessons{max-height:260px;overflow:auto;margin:0 0 10px;padding:10px 12px;border:1px solid var(--gm-line);border-radius:10px;background:color-mix(in srgb,var(--gm-panel-strong) 45%,transparent);color:var(--gm-secondary);font-size:11px;line-height:1.7;white-space:pre-wrap;word-break:break-word;}
.gm-fb-loading{display:flex;flex-direction:column;gap:8px;padding:4px 0;}
.gm-fb-result-panel{display:flex;flex-direction:column;gap:10px;padding:13px 14px 12px;border:1px solid var(--gm-line);border-radius:14px;background:linear-gradient(135deg,var(--gm-panel),color-mix(in srgb,var(--gm-paper) 82%,var(--gm-panel)));}
.gm-fb-result-head{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.gm-fb-result-head>div{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 9px;min-width:0;}
.gm-fb-result-head strong{color:var(--gm-ink);font-size:11.5px;font-weight:710;letter-spacing:.01em;}
.gm-fb-result-head span{color:var(--gm-muted);font-size:10.5px;line-height:1.5;}
.gm-fb-clear-filter{flex:none;min-height:28px;padding:0 6px;border:0;border-radius:7px;background:transparent;color:var(--gm-accent-ink);font-size:10.5px;font-weight:680;transition:background .16s ease,color .16s ease;}
.gm-fb-clear-filter:hover{background:var(--gm-accent-wash-strong);}
.gm-fb-filters{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.gm-fb-chip{display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:0 7px 0 6px;border:1px solid var(--gm-line);border-radius:9px;background:color-mix(in srgb,var(--gm-panel-strong) 58%,transparent);color:var(--gm-secondary);font-size:10.5px;font-weight:620;white-space:nowrap;transition:background .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease,transform .12s ease;}
.gm-fb-chip:hover{border-color:var(--gm-line-strong);background:var(--gm-panel-strong);color:var(--gm-ink);}
.gm-fb-chip:active{transform:translateY(1px);}
.gm-fb-chip.is-zero:not(.is-on){color:var(--gm-muted);}
.gm-fb-chip.is-on{border-color:color-mix(in srgb,var(--gm-accent) 40%,var(--gm-line));background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);font-weight:700;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 7%,transparent);}
.gm-fb-filter-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--gm-muted);box-shadow:0 0 0 2px color-mix(in srgb,var(--gm-muted) 12%,transparent);}
.gm-fb-filter-dot.is-all{background:conic-gradient(var(--gm-accent) 0 25%,var(--gm-ok) 0 50%,var(--gm-secondary) 0 75%,var(--gm-muted) 0);box-shadow:none;}
.gm-fb-filter-dot.is-new,.gm-fb-filter-dot.is-triaging,.gm-fb-filter-dot.is-ask{background:var(--gm-accent);box-shadow:0 0 0 2px var(--gm-accent-wash-strong);}
.gm-fb-filter-dot.is-fixed{background:var(--gm-ok);box-shadow:0 0 0 2px color-mix(in srgb,var(--gm-ok) 12%,transparent);}
.gm-fb-filter-dot.is-blocked{background:var(--gm-danger);box-shadow:0 0 0 2px var(--gm-danger-wash);}
.gm-fb-filter-dot.is-wontfix{background:var(--gm-faint);box-shadow:none;}
.gm-fb-chip-count{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:5px;background:color-mix(in srgb,var(--gm-ink) 6%,transparent);color:var(--gm-muted);font-size:9px;font-weight:720;font-variant-numeric:tabular-nums;}
.gm-fb-chip.is-on .gm-fb-chip-count{background:color-mix(in srgb,var(--gm-accent) 13%,var(--gm-panel-strong));color:var(--gm-accent-ink);}
.gm-fb-filter-note{margin:0;color:var(--gm-muted);font-size:10px;line-height:1.55;}
.gm-fb-toolbar{display:flex;align-items:center;gap:9px;min-height:48px;padding:6px 8px 6px 11px;border:1px solid var(--gm-line);border-radius:13px;background:var(--gm-panel);}
.gm-fb-select-all{min-height:32px;padding:0 10px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-panel-strong);color:var(--gm-secondary);font-size:11px;font-weight:650;}
.gm-fb-select-all:hover:not(:disabled){border-color:color-mix(in srgb,var(--gm-accent) 42%,var(--gm-line));color:var(--gm-accent-ink);}
.gm-fb-select-all:disabled,.gm-fb-collapse-all:disabled,.gm-fb-batch-actions .gm-btn:disabled{opacity:.45;cursor:default;}
.gm-fb-selected-count{margin-right:auto;color:var(--gm-muted);font-size:11px;}
.gm-fb-collapse-all{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--gm-secondary);font-size:10.5px;font-weight:650;white-space:nowrap;transition:background .16s ease,color .16s ease;}
.gm-fb-collapse-all:hover:not(:disabled){background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-fb-collapse-icon{width:7px;height:7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-135deg) translate(-1px,-1px);transition:transform .18s ease;}
.gm-fb-collapse-icon.is-expand{transform:rotate(45deg);}
.gm-fb-batch-actions{display:flex;align-items:center;gap:6px;}
.gm-fb-batch-actions .gm-btn{min-height:32px;padding:0 11px;font-size:11px;}
.gm-fb-confirm{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--gm-danger) 32%,var(--gm-line));border-radius:11px;background:var(--gm-danger-wash);}
.gm-fb-confirm>div:first-child{display:flex;flex-direction:column;gap:2px;}
.gm-fb-confirm strong{color:var(--gm-danger);font-size:12px;}
.gm-fb-confirm span{color:var(--gm-secondary);font-size:10.5px;}
.gm-fb-confirm>div:last-child{display:flex;gap:6px;flex:none;}
.gm-fb-confirm .gm-btn{min-height:32px;padding:0 10px;font-size:11px;}
.gm-fb-check{position:relative;display:grid;place-items:center;flex:none;width:18px;height:18px;cursor:pointer;}
.gm-fb-check input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;}
.gm-fb-check>span{width:16px;height:16px;border:1px solid var(--gm-line-strong);border-radius:5px;background:var(--gm-panel-strong);transition:background .14s ease,border-color .14s ease;}
.gm-fb-check input:checked+span{border-color:var(--gm-accent);background:var(--gm-accent);}
.gm-fb-check input:checked+span::after{content:"";display:block;width:8px;height:4px;margin:-1px 0 0 3px;border-left:1.5px solid var(--gm-on-accent);border-bottom:1.5px solid var(--gm-on-accent);transform:rotate(-45deg);}
.gm-fb-check input:focus-visible+span{outline:2px solid var(--gm-accent);outline-offset:2px;}
.gm-fb-check.is-readonly{display:inline-flex;width:auto;height:auto;padding:2px 5px;border:1px solid var(--gm-line);border-radius:5px;color:var(--gm-muted);font-size:9px;cursor:default;}
.gm-fb-date-groups{display:flex;flex-direction:column;gap:8px;min-width:0;}
.gm-fb-date-group{min-width:0;}
.gm-fb-date-toggle{display:flex;align-items:center;gap:11px;width:100%;min-height:48px;padding:8px 12px;border:1px solid var(--gm-line);border-radius:12px;background:color-mix(in srgb,var(--gm-panel) 72%,transparent);color:inherit;text-align:left;transition:background .16s ease,border-color .16s ease,box-shadow .16s ease;}
.gm-fb-date-toggle:hover{border-color:var(--gm-line-strong);background:var(--gm-panel-strong);}
.gm-fb-date-toggle:active{transform:translateY(1px);}
.gm-fb-date-group.is-collapsed .gm-fb-date-toggle{background:color-mix(in srgb,var(--gm-panel) 58%,transparent);}
.gm-fb-date-chevron{flex:none;width:8px;height:8px;margin-inline:2px 1px;border-right:1.5px solid var(--gm-muted);border-bottom:1.5px solid var(--gm-muted);transform:rotate(45deg) translate(-1px,-1px);transition:transform .18s ease,border-color .18s ease;}
.gm-fb-date-group.is-collapsed .gm-fb-date-chevron{transform:rotate(-45deg);}
.gm-fb-date-toggle:hover .gm-fb-date-chevron{border-color:var(--gm-accent-ink);}
.gm-fb-date-copy{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto;}
.gm-fb-date-title{color:var(--gm-ink);font-size:12.5px;font-weight:710;letter-spacing:-.01em;line-height:1.35;}
.gm-fb-date-summary{overflow:hidden;color:var(--gm-muted);font-size:10px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;}
.gm-fb-date-count{display:inline-flex;align-items:baseline;gap:3px;flex:none;color:var(--gm-secondary);font-size:12px;font-weight:720;font-variant-numeric:tabular-nums;}
.gm-fb-date-count small{color:var(--gm-muted);font-size:9.5px;font-weight:620;}
.gm-fb-date-body{padding-top:5px;animation:gm-fb-day-in .18s ease-out;}
@keyframes gm-fb-day-in{from{opacity:0;transform:translateY(-3px);}to{opacity:1;transform:none;}}
.gm-fb-timeline{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;}
.gm-fb-timeline-item{position:relative;display:grid;grid-template-columns:18px 14px minmax(0,1fr);align-items:start;gap:11px;min-width:0;padding:3px 0;}
.gm-fb-timeline-item:not(:last-child)::before{content:"";position:absolute;left:36px;top:20px;bottom:-12px;width:1px;background:var(--gm-line-strong);}
.gm-fb-timeline-item>.gm-fb-check{margin-top:15px;}
.gm-fb-event-mark{z-index:1;width:9px;height:9px;margin:18px auto 0;border:2px solid var(--gm-accent);border-radius:50%;background:var(--gm-paper);box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-fb-timeline-item.is-report .gm-fb-event-mark{border-color:var(--gm-secondary);box-shadow:0 0 0 3px color-mix(in srgb,var(--gm-ink) 6%,transparent);}
.gm-fb-timeline-item.is-user .gm-fb-event-mark{border-color:var(--gm-muted);background:var(--gm-panel);box-shadow:none;}
.gm-fb-timeline-main{display:flex;flex-direction:column;gap:5px;min-width:0;padding:11px 13px 12px;border:0;border-radius:11px;background:transparent;color:inherit;text-align:left;transition:background .16s ease,box-shadow .16s ease,transform .12s ease;}
button.gm-fb-timeline-main{cursor:pointer;}
.gm-fb-timeline-main:hover{background:color-mix(in srgb,var(--gm-ink) 4%,transparent);}
button.gm-fb-timeline-main:active{transform:translateY(1px);}
.gm-fb-timeline-item.is-selected .gm-fb-timeline-main{background:var(--gm-accent-wash-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 24%,transparent);}
.gm-fb-timeline-item.is-archived .gm-fb-timeline-main{opacity:.72;}
.gm-fb-event-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;color:var(--gm-muted);font-size:10px;line-height:1.4;}
.gm-fb-event-meta time{font-family:var(--gm-mono);font-size:9.5px;}
.gm-fb-event-kind{font-weight:650;letter-spacing:.02em;}
.gm-fb-event-title{color:var(--gm-ink);font-size:14px;font-weight:680;letter-spacing:-.012em;line-height:1.45;overflow-wrap:anywhere;}
.gm-fb-event-summary{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--gm-secondary);font-size:12px;line-height:1.62;overflow-wrap:anywhere;}
.gm-fb-event-summary.is-strong{color:var(--gm-ink);font-weight:560;}
.gm-fb-event-progress,.gm-fb-item-progress{display:flex;align-items:baseline;gap:7px;min-width:0;padding:6px 9px;border-left:2px solid color-mix(in srgb,var(--gm-accent) 55%,var(--gm-line));border-radius:0 7px 7px 0;background:var(--gm-accent-wash);color:var(--gm-secondary);font-size:11px;line-height:1.55;text-align:left;}
.gm-fb-event-progress b,.gm-fb-item-progress b{flex:none;color:var(--gm-accent-ink);font-size:9.5px;font-weight:700;letter-spacing:.04em;}
.gm-fb-event-progress.is-fixed,.gm-fb-item-progress.is-fixed{border-left-color:color-mix(in srgb,var(--gm-ok) 62%,var(--gm-line));background:color-mix(in srgb,var(--gm-ok) 8%,transparent);}
.gm-fb-event-progress.is-fixed b,.gm-fb-item-progress.is-fixed b{color:var(--gm-ok);}
.gm-fb-event-progress.is-blocked,.gm-fb-item-progress.is-blocked{border-left-color:color-mix(in srgb,var(--gm-danger) 55%,var(--gm-line));background:var(--gm-danger-wash);}
.gm-fb-event-progress.is-blocked b,.gm-fb-item-progress.is-blocked b{color:var(--gm-danger);}
.gm-fb-event-progress.is-wontfix,.gm-fb-item-progress.is-wontfix{border-left-color:var(--gm-line-strong);background:color-mix(in srgb,var(--gm-ink) 5%,transparent);}
.gm-fb-event-progress.is-wontfix b,.gm-fb-item-progress.is-wontfix b{color:var(--gm-secondary);}
.gm-fb-event-progress{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gm-fb-item-progress{width:fit-content;max-width:100%;overflow:hidden;white-space:nowrap;}
.gm-fb-event-foot{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin-top:2px;color:var(--gm-muted);font-size:10px;line-height:1.5;}
.gm-fb-archived{padding:1px 5px;border:1px solid var(--gm-line-strong);border-radius:5px;color:var(--gm-muted);font-size:9px;font-weight:650;}
.gm-fb-list{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;border-top:1px solid var(--gm-line);}
.gm-fb-date-body>.gm-fb-list{border-top:0;}
.gm-fb-item{display:grid;grid-template-columns:18px minmax(0,1fr);align-items:start;gap:11px;min-width:0;padding:13px 10px;border-bottom:1px solid var(--gm-line);background:transparent;transition:background .15s ease;}
.gm-fb-list .gm-fb-item:last-child{border-bottom:0;}
.gm-fb-item:hover{background:color-mix(in srgb,var(--gm-ink) 3.5%,transparent);}
.gm-fb-item.is-selected{background:var(--gm-accent-wash-strong);}
.gm-fb-item.is-archived .gm-fb-row-main{opacity:.72;}
.gm-fb-item>.gm-fb-check{margin-top:2px;}
.gm-fb-row-main{display:flex;flex-direction:column;gap:4px;min-width:0;padding:0;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer;}
.gm-fb-item-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;}
.gm-fb-item-title{color:var(--gm-ink);font-size:13px;font-weight:650;line-height:1.5;overflow-wrap:anywhere;}
.gm-fb-item-meta{color:var(--gm-muted);font-size:10px;line-height:1.55;overflow-wrap:anywhere;}
.gm-fb-item-detail{overflow:hidden;color:var(--gm-secondary);font-size:11.5px;line-height:1.6;text-overflow:ellipsis;white-space:nowrap;}
.gm-fb-badge{flex:none;padding:2px 6px;border:1px solid var(--gm-line);border-radius:6px;color:var(--gm-secondary);font-size:9.5px;font-weight:650;white-space:nowrap;}
.gm-fb-badge.is-new,.gm-fb-badge.is-triaging,.gm-fb-badge.is-ask{border-color:color-mix(in srgb,var(--gm-accent) 34%,var(--gm-line));background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-fb-badge.is-triaging{background:color-mix(in srgb,var(--gm-accent) 5%,transparent);}
.gm-fb-badge.is-fixed{border-color:color-mix(in srgb,var(--gm-ok) 28%,var(--gm-line));background:color-mix(in srgb,var(--gm-ok) 8%,transparent);color:var(--gm-ok);}
.gm-fb-badge.is-blocked{border-color:color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-fb-badge.is-wontfix{border-color:var(--gm-line);background:color-mix(in srgb,var(--gm-ink) 4%,transparent);color:var(--gm-muted);}
.gm-fb-empty{margin:0;padding:18px 2px;color:var(--gm-muted);font-size:11.5px;line-height:1.62;}
.gm-fb-empty-state{display:flex;align-items:flex-start;gap:12px;padding:22px 20px;border:1px dashed var(--gm-line-strong);border-radius:14px;background:color-mix(in srgb,var(--gm-panel) 60%,transparent);}
.gm-fb-empty-mark{flex:none;width:28px;height:28px;margin-top:1px;border:1px solid var(--gm-line-strong);border-radius:9px;background:linear-gradient(145deg,var(--gm-panel-strong),var(--gm-panel));position:relative;}
.gm-fb-empty-mark::before,.gm-fb-empty-mark::after{content:"";position:absolute;left:7px;right:7px;height:1px;background:var(--gm-line-strong);}
.gm-fb-empty-mark::before{top:10px;}
.gm-fb-empty-mark::after{top:16px;right:11px;}
.gm-fb-empty-copy{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 auto;}
.gm-fb-empty-copy strong{color:var(--gm-ink);font-size:12.5px;font-weight:690;line-height:1.45;}
.gm-fb-empty-copy span{max-width:56ch;color:var(--gm-muted);font-size:11px;line-height:1.65;text-wrap:pretty;}
.gm-fb-empty-state>.gm-btn{flex:none;min-height:32px;padding:0 11px;font-size:11px;}
.gm-fb-report-manage-list{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;border-top:1px solid var(--gm-line);}
.gm-fb-date-body>.gm-fb-report-manage-list{border-top:0;}
.gm-fb-report-row{display:grid;grid-template-columns:18px minmax(0,1fr);align-items:center;gap:11px;padding:12px 10px;border-bottom:1px solid var(--gm-line);transition:background .15s ease;}
.gm-fb-report-row:last-child{border-bottom:0;}
.gm-fb-report-row:hover{background:color-mix(in srgb,var(--gm-ink) 3.5%,transparent);}
.gm-fb-report-row.is-selected{background:var(--gm-accent-wash-strong);}
.gm-fb-report-row.is-archived .gm-fb-report-main{opacity:.72;}
.gm-fb-report-main{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:2px 0;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer;}
.gm-fb-report-main>span:first-child{display:flex;flex-direction:column;gap:3px;}
.gm-fb-report-main strong{color:var(--gm-ink);font-size:13px;font-weight:650;}
.gm-fb-report-main small,.gm-fb-report-main>span:last-child{color:var(--gm-muted);font-size:10px;}
.gm-fb-report-main:hover>span:last-child{color:var(--gm-accent-ink);}

.gm-fb-detail h2{margin:0;color:var(--gm-ink);font-size:24px;font-weight:720;letter-spacing:-.035em;line-height:1.28;overflow-wrap:anywhere;text-wrap:balance;}
.gm-fb-detail-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--gm-muted);font-size:10px;}
.gm-fb-detail-head time{margin-left:auto;font-family:var(--gm-mono);font-size:9.5px;}
.gm-fb-detail-section{display:flex;flex-direction:column;gap:7px;padding:15px 16px;border:1px solid var(--gm-line);border-radius:12px;background:var(--gm-paper);}
.gm-fb-detail-section h3{margin:0;color:var(--gm-muted);font-size:10px;font-weight:700;letter-spacing:.08em;}
.gm-fb-detail-section p{margin:0;color:var(--gm-secondary);font-size:12.5px;line-height:1.78;white-space:pre-wrap;overflow-wrap:anywhere;}
.gm-fb-detail-section p strong{color:var(--gm-ink);font-weight:680;}
.gm-fb-detail-section.is-resolution{border-left:2px solid color-mix(in srgb,var(--gm-accent) 58%,var(--gm-line));}
.gm-fb-answer-form{display:flex;flex-direction:column;gap:14px;padding:16px;border:1px solid color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));border-radius:14px;background:linear-gradient(155deg,var(--gm-accent-wash),color-mix(in srgb,var(--gm-paper) 86%,var(--gm-panel)));}
.gm-fb-answer-head{display:flex;flex-direction:column;gap:4px;}
.gm-fb-answer-head>span{color:var(--gm-accent-ink);font-size:9.5px;font-weight:720;letter-spacing:.09em;}
.gm-fb-answer-head h3{margin:0;color:var(--gm-ink);font-size:15px;font-weight:720;letter-spacing:-.015em;line-height:1.35;}
.gm-fb-answer-head p{margin:0;color:var(--gm-secondary);font-size:11px;line-height:1.65;text-wrap:pretty;}
.gm-fb-answer-options{display:flex;flex-direction:column;gap:6px;min-width:0;margin:0;padding:0;border:0;}
.gm-fb-answer-options legend{margin-bottom:6px;padding:0;color:var(--gm-muted);font-size:9.5px;font-weight:700;letter-spacing:.06em;}
.gm-fb-answer-option{display:flex;align-items:flex-start;gap:9px;min-width:0;padding:9px 10px;border:1px solid var(--gm-line);border-radius:10px;background:color-mix(in srgb,var(--gm-panel-strong) 58%,transparent);cursor:pointer;transition:background .16s ease,border-color .16s ease,box-shadow .16s ease;}
.gm-fb-answer-option:hover{border-color:var(--gm-line-strong);background:var(--gm-panel-strong);}
.gm-fb-answer-option.is-on{border-color:color-mix(in srgb,var(--gm-accent) 42%,var(--gm-line));background:var(--gm-panel-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 9%,transparent);}
.gm-fb-answer-option input{flex:none;width:15px;height:15px;margin:2px 0 0;accent-color:var(--gm-accent);cursor:pointer;}
.gm-fb-answer-option>span{display:flex;flex-direction:column;gap:2px;min-width:0;}
.gm-fb-answer-option strong{color:var(--gm-ink);font-size:11.5px;font-weight:680;line-height:1.45;}
.gm-fb-answer-option small{color:var(--gm-muted);font-size:10px;line-height:1.5;}
.gm-fb-answer-field{display:flex;flex-direction:column;gap:6px;color:var(--gm-secondary);font-size:10.5px;font-weight:650;}
.gm-fb-answer-field textarea{width:100%;min-height:94px;resize:vertical;padding:10px 11px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:11.5px;font-weight:500;line-height:1.65;}
.gm-fb-answer-field textarea::placeholder{color:var(--gm-faint);}
.gm-fb-answer-field textarea[aria-invalid="true"]{border-color:color-mix(in srgb,var(--gm-danger) 48%,var(--gm-line-strong));}
.gm-fb-answer-field small{align-self:flex-end;color:var(--gm-muted);font-size:9.5px;font-weight:520;font-variant-numeric:tabular-nums;}
.gm-fb-answer-error{margin:0;padding:8px 10px;border:1px solid color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));border-radius:9px;background:var(--gm-danger-wash);color:var(--gm-danger);font-size:10.5px;line-height:1.55;}
.gm-fb-answer-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;}
.gm-fb-answer-actions .gm-btn{min-height:36px;padding:0 13px;font-size:11px;}
.gm-fb-answer-actions>small{flex:1 1 150px;color:var(--gm-muted);font-size:9.5px;line-height:1.5;}
.gm-fb-answer-saved{display:flex;flex-direction:column;gap:6px;padding:14px 15px;border:1px solid color-mix(in srgb,var(--gm-ok) 26%,var(--gm-line));border-radius:13px;background:color-mix(in srgb,var(--gm-ok) 6%,var(--gm-paper));}
.gm-fb-answer-saved-head{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--gm-muted);font-size:9.5px;font-weight:700;letter-spacing:.06em;}
.gm-fb-answer-saved-head time{font-family:var(--gm-mono);font-weight:500;letter-spacing:0;}
.gm-fb-answer-saved>strong{color:var(--gm-ink);font-size:11.5px;font-weight:690;}
.gm-fb-answer-saved>p{margin:0;color:var(--gm-secondary);font-size:11.5px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;}
.gm-fb-answer-saved>small{padding-top:2px;color:var(--gm-ok);font-size:10px;font-weight:620;line-height:1.5;}
.gm-fb-detail-facts{display:flex;flex-direction:column;margin:0;border-top:1px solid var(--gm-line);}
.gm-fb-detail-facts>div{display:grid;grid-template-columns:72px minmax(0,1fr);gap:10px;padding:9px 1px;border-bottom:1px solid var(--gm-line);font-size:10.5px;line-height:1.55;}
.gm-fb-detail-facts dt{color:var(--gm-muted);}
.gm-fb-detail-facts dd{margin:0;color:var(--gm-secondary);overflow-wrap:anywhere;}
.gm-fb-detail-facts code{font-family:var(--gm-mono);font-size:9.5px;}
.gm-fb-report-doc{padding:19px 20px 22px;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-paper);color:var(--gm-secondary);font-size:13px;line-height:1.82;}
.gm-fb-report-doc :is(h3,h4,h5){color:var(--gm-ink);}
.gm-fb-report-doc h3:first-child{margin-top:0;}

.gm-preview-panel{gap:14px;}
.gm-preview-panel .gm-fields{grid-template-columns:1fr;}
.gm-preview-run{align-self:flex-start;}
.gm-preview-visible{margin:2px 0 0;font-size:10.5px;line-height:1.6;}
.gm-pre{white-space:pre-wrap;overflow-wrap:anywhere;}

@container gaea-memory (max-width:1080px){
  .gm-workspace,.gm-root.has-inspector .gm-workspace{grid-template-columns:200px minmax(0,1fr);}
  .gm-loading{grid-template-columns:200px minmax(0,1fr);}
  .gm-inspector{display:none;}
  .gm-root.has-inspector .gm-inspector{position:absolute;z-index:30;inset:0 0 0 auto;display:flex;width:min(460px,88%);border-left:1px solid var(--gm-line-strong);box-shadow:-20px 0 60px color-mix(in srgb,var(--gm-ink) 18%,transparent);animation:gm-inspector-in .2s ease-out;}
  .gm-root.has-inspector .gm-inspector-close{align-self:flex-end;margin:-8px -6px -5px 0;}
  .gm-root.has-inspector .gm-inspector-scrim{position:absolute;z-index:25;inset:0;display:block;width:100%;height:100%;padding:0;border:0;background:color-mix(in srgb,var(--gm-ink) 22%,transparent);backdrop-filter:blur(1.5px);}
}

@container gaea-memory (max-width:760px){
  .gm-head{align-items:flex-start;min-height:0;gap:12px;padding:12px 14px 11px;}
  .gm-mark{width:36px;height:36px;}
  .gm-id-text h1{font-size:22px;}
  .gm-id-text p{margin-top:3px;font-size:10.5px;line-height:1.5;}
  .gm-revision{display:none;}
  .gm-workspace,.gm-root.has-inspector .gm-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}
  .gm-rail{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px 12px;overflow:visible;padding:10px 12px;border-right:0;border-bottom:1px solid var(--gm-line);}
  .gm-rail-overview{display:flex;align-items:center;gap:8px;flex:0 0 auto;}
  .gm-rail-overview .gm-rail-eyebrow,.gm-rail-total span{display:none;}
  .gm-rail-total{gap:0;margin:0;}
  .gm-rail-total strong{font-size:25px;}
  .gm-rail-filters{flex:1 1 auto;}
  .gm-rail-filters .gm-rail-eyebrow{display:none;}
  .gm-filter-list{flex-direction:row;flex-wrap:wrap;gap:6px;}
  .gm-filter{width:auto;min-height:36px;padding:0 11px;border:1px solid var(--gm-line);border-radius:9px;background:var(--gm-panel);font-size:12px;}
  .gm-filter.is-active{border-color:color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));}
  .gm-rail-status{padding-top:0;border-top:0;}
  .gm-rail-tools{display:flex;flex:1 0 100%;gap:6px;margin:0;padding-top:0;border-top:0;overflow-x:auto;}
  .gm-rail-tools>.gm-rail-eyebrow{display:none;}
  .gm-tool-link{flex:none;width:auto;min-height:36px;padding:0 10px;border:1px solid var(--gm-line);background:var(--gm-panel);}
  .gm-tool-link>span{display:block;}
  .gm-tool-link small{display:none;}
  .gm-tool-link strong{font-size:11px;}
  .gm-tool-link em{font-size:9.5px;}
  .gm-rail-foot{display:none;}
  .gm-main-head{padding:11px 14px;}
  .gm-main-scroll{padding:19px 14px 44px;}
  .gm-content-note{display:none;}
  .gm-root.has-inspector .gm-inspector{width:min(460px,92%);}
  .gm-fb-main-scroll{padding-top:20px;}
  .gm-fb-toolbar{flex-wrap:wrap;}
  .gm-fb-selected-count{flex:1 1 140px;}
  .gm-fb-confirm{align-items:flex-start;flex-direction:column;}
  .gm-fb-date-summary{max-width:48ch;}
  .gm-fb-timeline-item{grid-template-columns:18px 12px minmax(0,1fr);gap:9px;}
  .gm-fb-timeline-item:not(:last-child)::before{left:33px;}
}

@container gaea-memory (max-width:540px){
  .gm-head{padding:11px 12px;}
  .gm-identity{gap:9px;}
  .gm-mark{width:34px;height:34px;}
  .gm-title-line{gap:7px;}
  .gm-id-text h1{font-size:21px;}
  .gm-seal{padding:1px 5px;font-size:9.5px;}
  .gm-id-text p{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;}
  .gm-head-actions{gap:6px;}
  .gm-head-actions .is-primary{min-height:36px;padding:0 10px;}
  .gm-rail{padding:9px 11px;}
  .gm-rail-total strong{font-size:21px;}
  .gm-main-head{padding:10px 11px;}
  .gm-main-scroll{padding:16px 11px 38px;}
  .gm-section-title{font-size:18px;}
  .gm-dimension-filter{align-items:stretch;flex-direction:column;margin-top:-6px;}
  .gm-dimension-filter label{align-items:stretch;flex-direction:column;gap:5px;}
  .gm-dimension-filter select{width:100%;min-width:0;min-height:38px;}
  .gm-dimension-filter .gm-btn{align-self:flex-start;}
  .gm-card{padding:12px 11px 11px 15px;}
  .gm-hit{grid-template-columns:minmax(0,1fr);gap:5px;}
  .gm-score{justify-self:end;min-width:0;padding:3px 7px;}
  .gm-empty,.gm-no-results,.gm-filter-empty{flex-wrap:wrap;padding:18px;}
  .gm-empty>.gm-btn,.gm-filter-empty>.gm-btn{margin-left:0;}
  .gm-fields,.gm-detail-actions{grid-template-columns:1fr;}
  .gm-root.has-inspector .gm-inspector{width:100%;padding:16px 14px 28px;box-shadow:none;}
  .gm-root.has-inspector .gm-inspector-scrim{display:none;}
  .gm-inspector-top{padding-left:16px;}
  .gm-inspector>.gm-detail,.gm-inspector>.gm-composer,.gm-inspector>.gm-utility,.gm-inspector>.gm-detail-loading{margin:18px 15px 0;}
  .gm-detail-head h2,.gm-panel-head h2,.gm-utility-intro h2{font-size:22px;}
  .gm-detail-body-wrap{padding:18px 17px 20px;}
  .gm-status-facts{grid-template-columns:1fr;}
  .gm-status-facts>div{flex-direction:row;align-items:center;justify-content:space-between;padding:10px 0;border-left:0!important;}
  .gm-status-facts>div+div{border-top:1px solid var(--gm-line);}
  .gm-fb-heading h2{font-size:21px;}
  .gm-fb-overview-top{align-items:flex-start;}
  .gm-fb-view-tabs{width:100%;}
  .gm-fb-view-tabs button{flex:1;justify-content:center;padding:0 8px;}
  .gm-fb-result-panel{padding:11px 11px 10px;}
  .gm-fb-filters{flex-wrap:nowrap;overflow-x:auto;margin-inline:-3px;padding:2px 3px 5px;scroll-snap-type:x proximity;scrollbar-width:none;}
  .gm-fb-filters::-webkit-scrollbar{display:none;}
  .gm-fb-chip{flex:none;min-height:34px;scroll-snap-align:start;}
  .gm-fb-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 8px;padding:8px;}
  .gm-fb-select-all{grid-column:1;grid-row:1;justify-self:start;}
  .gm-fb-collapse-all{grid-column:2;grid-row:1;justify-self:end;}
  .gm-fb-selected-count{grid-column:1/-1;grid-row:2;min-width:0;flex:none;}
  .gm-fb-batch-actions{grid-column:1/-1;grid-row:3;justify-content:stretch;}
  .gm-fb-batch-actions .gm-btn{flex:1;}
  .gm-fb-confirm>div:last-child{width:100%;}
  .gm-fb-confirm>div:last-child .gm-btn{flex:1;}
  .gm-fb-date-toggle{gap:9px;padding:9px 10px;}
  .gm-fb-date-summary{max-width:34ch;}
  .gm-fb-empty-state{flex-wrap:wrap;padding:18px 16px;}
  .gm-fb-empty-state>.gm-btn{margin-left:40px;}
  .gm-fb-report-doc{padding:16px 16px 18px;}
  .gm-fb-detail h2{font-size:22px;}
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
