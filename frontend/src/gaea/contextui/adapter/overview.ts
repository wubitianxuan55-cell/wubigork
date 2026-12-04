// gaea cross-session insights → the five /overview parts (summary, days, page,
// tally, projects). gaea's GaeaContextInsights already aggregates per range; the
// upstream panel additionally asks for single days, custom calendars, coverage,
// grouping, search, sort, click-through filters and paging — all resolved here on
// the session rows.
import type { ContextInsightsView, InsightsSession } from '../../lib/types/context'
import type {
  OverviewCoverage,
  OverviewDay,
  OverviewPage,
  OverviewPageRow,
  OverviewProjectStat,
  OverviewSort,
  OverviewSummary,
  OverviewTally,
  TimingTotals,
} from '../vendor/src/shared/types'
import { USD_PER_CNY, msOf } from './snapshot'

/** gaea 洞察接口支持的范围键：today|7d|30d|all|custom:YYYY-MM-DD[:YYYY-MM-DD]。 */
export type InsightsRangeKey = 'today' | '7d' | '30d' | 'all' | `custom:${string}`

export interface OverviewScope {
  range?: unknown
  day?: string | null
  calendar?: { from?: string; to?: string } | null
  coverage?: OverviewCoverage
  group?: string | null
  query?: string
  sort?: OverviewSort
  pick?: { field?: string; name?: string } | null
}

export interface OverviewRequest {
  part?: string
  revision?: string | null
  scope?: OverviewScope
  sort?: OverviewSort
  page?: number
  tally?: string
  pick?: { field?: string; name?: string } | null
}

/** 上游不传页大小（由服务端定）；一页 30 张会话卡。 */
export const OVERVIEW_PAGE_ROWS = 30
const UNGROUPED = '__ungrouped__'
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 本地时区的日键（上游日柱 / 热力图的 x 轴键）。 */
export function dayKeyOf(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function dayStartOf(key: string): number | null {
  if (!DAY_KEY.test(key)) return null
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}

function endOfDay(key: string): number | null {
  const start = dayStartOf(key)
  return start === null ? null : start + 86_400_000 - 1
}

/** 请求范围 → gaea 范围键：预设原样；单日 / 自定义日历 / {start,end} 毫秒区间折成 custom。 */
export function rangeKeyOf(scope: OverviewScope): InsightsRangeKey {
  if (typeof scope.day === 'string' && DAY_KEY.test(scope.day)) return `custom:${scope.day}`
  const cal = scope.calendar
  if (cal !== undefined && cal !== null && typeof cal.from === 'string' && DAY_KEY.test(cal.from)) {
    return typeof cal.to === 'string' && DAY_KEY.test(cal.to) ? `custom:${cal.from}:${cal.to}` : `custom:${cal.from}`
  }
  const range = scope.range
  if (typeof range === 'string') return range === 'today' || range === '7d' || range === '30d' || range === 'all' ? range : '7d'
  if (range !== null && typeof range === 'object') {
    const { start, end } = range as { start?: unknown; end?: unknown }
    if (typeof start === 'number' && Number.isFinite(start)) {
      const from = dayKeyOf(start)
      return typeof end === 'number' && Number.isFinite(end) && dayKeyOf(end) !== from ? `custom:${from}:${dayKeyOf(end)}` : `custom:${from}`
    }
  }
  return '7d'
}

export function includeArchivedOf(scope: OverviewScope): boolean {
  return scope.coverage !== 'active'
}

/** 会话所在工作区（日志路径里 .gaea/sessions 之前的那一段）；取不到返回空串。 */
export function workspacePathOf(session: InsightsSession): string {
  const path = session.path ?? ''
  const index = path.search(/[\\/]\.gaea[\\/]/i)
  return index > 0 ? path.slice(0, index) : ''
}

/** 分组键：工作区名；没有工作区路径的会话按板块（工位 / 乐园），再不行归「未分组」。 */
export function workspaceKeyOf(session: InsightsSession): string {
  const ws = workspacePathOf(session)
  if (ws !== '') {
    const parts = ws.split(/[\\/]/).filter(Boolean)
    return parts[parts.length - 1] ?? ws
  }
  if (session.spaceId === 'work') return '工位'
  if (session.spaceId === 'play') return '乐园'
  return UNGROUPED
}

function listHas(session: InsightsSession, field: string | undefined, name: string | undefined): boolean {
  if (name === undefined || name === '') return true
  const list = field === 'tools' ? session.tools : field === 'cmds' ? session.programs : session.skills
  return (list ?? []).includes(name)
}

/** 按范围 / 归档 / 分组 / 搜索 / 点选过滤会话行。 */
export function sessionsOf(sessions: InsightsSession[], scope: OverviewScope): InsightsSession[] {
  const query = (scope.query ?? '').trim().toLowerCase()
  const group = scope.group
  return sessions.filter((session) => {
    if (scope.coverage === 'archived' && session.archived !== true) return false
    if (scope.coverage === 'active' && session.archived === true) return false
    if (group !== undefined && group !== null && group !== '') {
      const key = group === UNGROUPED ? UNGROUPED : group
      if (workspaceKeyOf(session) !== key) return false
    }
    if (query !== '') {
      const hay = `${session.title ?? ''} ${session.preview ?? ''} ${session.lastMessage ?? ''} ${session.path}`.toLowerCase()
      if (!hay.includes(query)) return false
    }
    const pick = scope.pick
    if (pick !== undefined && pick !== null && !listHas(session, pick.field, pick.name)) return false
    return true
  })
}

function compositionTotalOf(session: InsightsSession): number {
  const c = session.composition
  return c.system + c.tools + c.user + c.inject + c.skill + c.assistant + c.tool
}

export function sortSessions(sessions: InsightsSession[], sort: string | undefined): InsightsSession[] {
  const out = [...sessions]
  switch (sort) {
    case 'tokens':
      out.sort((a, b) => b.tokens - a.tokens)
      break
    case 'context':
      out.sort((a, b) => compositionTotalOf(b) - compositionTotalOf(a))
      break
    default:
      out.sort((a, b) => b.lastActive - a.lastActive)
  }
  return out
}

/** gaea 费用按人民币记（单价快照的默认币种）；上游内部按美元记账。 */
export function usdOf(amount: number | undefined | null): number | null {
  return typeof amount === 'number' && Number.isFinite(amount) ? amount * USD_PER_CNY : null
}

function partsOf(c: InsightsSession['composition']): { key: string; value: number }[] {
  return [
    { key: 'system', value: c.system },
    { key: 'tools', value: c.tools },
    { key: 'user', value: c.user },
    { key: 'inject', value: c.inject },
    { key: 'skill', value: c.skill },
    { key: 'assistant', value: c.assistant },
    { key: 'tool', value: c.tool },
  ]
}

function resolvedWindowOf(scope: OverviewScope): OverviewSummary['window'] {
  const key = rangeKeyOf(scope)
  const now = Date.now()
  if (key.startsWith('custom:')) {
    const [, from, to] = key.split(':')
    const start = dayStartOf(from)
    const end = to !== undefined ? endOfDay(to) : endOfDay(from)
    return { start: start ?? now, end, from, to: to ?? from }
  }
  if (key === 'today') {
    const from = dayKeyOf(now)
    return { start: dayStartOf(from) ?? now, end: null, from, to: null }
  }
  if (key === '30d') {
    const start = now - 29 * 86_400_000
    return { start, end: null, from: dayKeyOf(start), to: null }
  }
  if (key === 'all') return { start: 0, end: null, from: null, to: null }
  const start = now - 6 * 86_400_000
  return { start, end: null, from: dayKeyOf(start), to: null }
}

function timingOf(view: ContextInsightsView): TimingTotals | null {
  const kpi = view.kpi
  if (kpi.ttftMs === undefined && kpi.genMs === undefined && kpi.wallMs === undefined) return null
  return {
    wallMs: kpi.wallMs ?? 0,
    ttftMs: kpi.ttftMs ?? 0,
    genMs: kpi.genMs ?? 0,
    calls: kpi.calls ?? kpi.requests ?? 0,
    toolsMs: kpi.toolsMs ?? 0,
    toolCalls: kpi.toolCalls ?? 0,
    tools: {},
  }
}

/** summary 部分。 */
export function summaryValue(view: ContextInsightsView, scope: OverviewScope): OverviewSummary {
  const sessions = sessionsOf(view.sessions ?? [], scope)
  const kpi = view.kpi
  let tokens = 0
  let turns = 0
  let cost = 0
  let costSessions = 0
  const totals = { system: 0, tools: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 }
  for (const s of sessions) {
    tokens += s.tokens
    turns += s.turns
    if (s.cost !== undefined && s.cost > 0) {
      cost += s.cost
      costSessions++
    }
    totals.system += s.composition.system
    totals.tools += s.composition.tools
    totals.user += s.composition.user
    totals.inject += s.composition.inject
    totals.skill += s.composition.skill
    totals.assistant += s.composition.assistant
    totals.tool += s.composition.tool
  }
  const archived = sessions.filter((s) => s.archived === true).length
  // gaea 的 truncated 是「超出扫描上限被丢掉的会话数」：为 0 即覆盖完整。
  const dropped = view.truncated ?? 0
  const scanned = view.scanned ?? 0
  return {
    sessions: sessions.length,
    sessionsTotal: kpi.sessions ?? view.sessions.length,
    sessionsArchived: kpi.archived ?? view.sessions.filter((s) => s.archived === true).length,
    archivedScoped: archived,
    tokens,
    turns,
    costUsd: kpi.cost !== undefined ? usdOf(cost) : null,
    costSessions: kpi.cost !== undefined ? costSessions : 0,
    usageSessions: sessions.filter((s) => s.requests > 0).length,
    cacheHit: typeof kpi.cacheHitPercent === 'number' && Number.isFinite(kpi.cacheHitPercent)
      ? kpi.cacheHitPercent.toFixed(2) + '%'
      : null,
    tokenParts: Object.entries(totals).map(([key, value]) => ({ key, value })),
    timing: timingOf(view),
    windowTiming: {
      calls: kpi.calls ?? kpi.requests ?? 0,
      toolCalls: kpi.toolCalls ?? 0,
      toolsMs: kpi.toolsMs ?? 0,
      wallMs: kpi.wallMs ?? 0,
    },
    window: resolvedWindowOf(scope),
    coverage: {
      complete: dropped === 0,
      running: false,
      remaining: 0,
      failed: 0,
      total: Math.max(scanned + dropped, view.sessions.length, 1),
      covered: scanned,
      unsupported: 0,
      unreadable: 0,
    },
  }
}

/** days 部分：近 7 天 / 30 天的逐日柱与热力图。 */
export function daysValue(view: ContextInsightsView): OverviewDay[] {
  return (view.days ?? []).map((day) => ({
    key: day.date,
    tokens: day.tokens,
    sessions: day.sessions ?? 0,
    costUsd: view.kpi.cost !== undefined ? usdOf(day.cost ?? 0) : null,
  }))
}

function rowOf(session: InsightsSession): OverviewPageRow {
  const cwd = workspacePathOf(session)
  return {
    id: session.path,
    title: session.title ?? session.preview ?? session.path,
    ...(cwd !== '' ? { cwd } : {}),
    updatedAt: msOf(session.lastActive) ?? 0,
    running: false,
    archived: session.archived === true,
    group: workspaceKeyOf(session),
    tokens: session.tokens,
    turns: session.turns,
    steps: session.steps ?? 0,
    parts: partsOf(session.composition),
    total: compositionTotalOf(session),
    lastUser: session.lastMessage ?? session.preview ?? '',
    costUsd: usdOf(session.cost),
    createdDay: dayKeyOf(msOf(session.modTime) ?? 0),
  }
}

/** page 部分：过滤 + 排序 + 分页（页大小见 OVERVIEW_PAGE_ROWS；不传 page 给全部）。 */
export function pageValue(sessions: InsightsSession[], scope: OverviewScope, page: number | undefined): OverviewPage {
  const filtered = sortSessions(sessionsOf(sessions, scope), scope.sort)
  const groups = new Map<string, number>()
  for (const s of filtered) {
    const key = workspaceKeyOf(s)
    groups.set(key, (groups.get(key) ?? 0) + 1)
  }
  const total = filtered.length
  if (page === undefined || !Number.isFinite(page) || page < 0) {
    return { items: filtered.map(rowOf), index: 0, count: 1, total, scopeTotal: total, groups: [...groups.entries()].map(([key, count]) => ({ key, count })) }
  }
  const pageCount = Math.max(1, Math.ceil(total / OVERVIEW_PAGE_ROWS))
  const index = Math.min(page, pageCount - 1)
  const items = filtered.slice(index * OVERVIEW_PAGE_ROWS, (index + 1) * OVERVIEW_PAGE_ROWS).map(rowOf)
  return { items, index, count: pageCount, total, scopeTotal: total, groups: [...groups.entries()].map(([key, count]) => ({ key, count })) }
}

/** tally 部分：技能 / 工具 / 命令程序的使用次数与会话数。 */
export function tallyValue(view: ContextInsightsView, field: string): OverviewTally {
  const source = field === 'tools' ? view.tools : field === 'cmds' ? view.programs : view.skills
  const stats = (source ?? []).map((row) => ({
    name: row.name,
    n: row.count ?? 0,
    sessions: (view.sessions ?? []).filter((s) => listHas(s, field, row.name)).length,
    last: msOf(row.last) ?? 0,
  }))
  return { field: field === 'tools' || field === 'cmds' ? field : 'skills', stats }
}

/** projects 部分：按工作区汇总。 */
export function projectsValue(view: ContextInsightsView, scope: OverviewScope): OverviewProjectStat[] {
  const groups = new Map<string, { tokens: number; sessions: number }>()
  for (const session of sessionsOf(view.sessions ?? [], scope)) {
    const key = workspaceKeyOf(session)
    const row = groups.get(key) ?? { tokens: 0, sessions: 0 }
    row.tokens += session.tokens
    row.sessions += 1
    groups.set(key, row)
  }
  return [...groups.entries()].map(([key, row]) => ({ key, tokens: row.tokens, sessions: row.sessions }))
}

/** 五个部分的统一入口；范围沿用视图已取的那一份（days 请求不带范围）。 */
export function overviewPartValue(view: ContextInsightsView, body: OverviewRequest): Record<string, unknown> | null {
  const scope = body.scope ?? {}
  switch (body.part ?? 'summary') {
    case 'summary':
      return { summary: summaryValue(view, scope) }
    case 'days':
      return { days: daysValue(view), today: dayKeyOf(Date.now()) }
    case 'page':
      return { page: pageValue(view.sessions ?? [], scope, body.page) }
    case 'tally':
      return { tally: tallyValue(view, String(body.tally ?? 'skills')) }
    case 'projects':
      return { projects: projectsValue(view, scope) }
    default:
      return null
  }
}

export const OVERVIEW_UNGROUPED_KEY = UNGROUPED
