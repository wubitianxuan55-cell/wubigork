// Route bridge for the vendored overview panel.
// Upstream fetches `api/dsh-context/overview` over HTTP; inside gaea those routes
// do not exist, so the patched route.ts dispatches through this module and we
// synthesize the four overview parts from GaeaContextInsights.
import type { ContextInsightsView, InsightsSession } from '../../lib/types/context'

export type InsightsFetcher = (range: string, includeArchived: boolean) => Promise<ContextInsightsView>

interface OverviewScope {
  range?: string
  day?: string | null
  calendar?: { from: string; to: string }
  coverage?: string
  group?: string | null
  query?: string
}

let fetcher: InsightsFetcher | null = null
const CACHE_TTL_MS = 4000
const cache = new Map<string, { at: number; view: ContextInsightsView }>()

export function installOverviewBridge(next: InsightsFetcher): () => void {
  fetcher = next
  cache.clear()
  // The patched vendored route.ts dispatches POSTs through this global.
  ;(globalThis as unknown as { __gaeaRouteFetch?: unknown }).__gaeaRouteFetch = gaeaRouteFetch
  return () => {
    if (fetcher === next) {
      fetcher = null
      delete (globalThis as unknown as { __gaeaRouteFetch?: unknown }).__gaeaRouteFetch
    }
  }
}

function includeArchivedOf(scope: OverviewScope): boolean {
  return scope.coverage !== 'active'
}

function rangeOf(scope: OverviewScope): string {
  const range = scope.range
  return range === 'today' || range === '30d' || range === 'all' ? range : '7d'
}

async function viewFor(scope: OverviewScope): Promise<ContextInsightsView | null> {
  if (fetcher === null) return null
  const range = rangeOf(scope)
  const includeArchived = includeArchivedOf(scope)
  const key = range + '|' + String(includeArchived)
  const hit = cache.get(key)
  if (hit !== undefined && Date.now() - hit.at < CACHE_TTL_MS) return hit.view
  const view = await fetcher(range, includeArchived)
  cache.set(key, { at: Date.now(), view })
  return view
}

function sessionsOf(view: ContextInsightsView, scope: OverviewScope): InsightsSession[] {
  const query = (scope.query ?? '').trim().toLowerCase()
  return view.sessions.filter((session) => {
    if (scope.coverage === 'archived' && session.archived !== true) return false
    if (scope.coverage === 'active' && session.archived === true) return false
    if (scope.group !== null && scope.group !== undefined && (session.spaceId ?? '') !== scope.group) return false
    if (query !== '') {
      const hay = ((session.title ?? '') + ' ' + (session.preview ?? '') + ' ' + session.path).toLowerCase()
      if (!hay.includes(query)) return false
    }
    return true
  })
}

function partsOf(session: InsightsSession): { key: string; value: number }[] {
  const c = session.composition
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

function summaryValue(view: ContextInsightsView, scope: OverviewScope) {
  const sessions = sessionsOf(view, scope)
  const tokens = sessions.reduce((n, s) => n + s.tokens, 0)
  const turns = sessions.reduce((n, s) => n + s.turns, 0)
  const cost = sessions.reduce((n, s) => n + (s.cost ?? 0), 0)
  const archived = sessions.filter((s) => s.archived === true).length
  const kpi = view.kpi
  return {
    summary: {
      sessions: sessions.length,
      sessionsTotal: kpi.sessions,
      sessionsArchived: kpi.archived ?? archived,
      archivedScoped: archived,
      tokens,
      turns,
      costUsd: cost > 0 ? cost : null,
      costSessions: sessions.filter((s) => (s.cost ?? 0) > 0).length,
      usageSessions: sessions.filter((s) => s.requests > 0).length,
      cacheHit: typeof kpi.cacheHitPercent === 'number' ? kpi.cacheHitPercent.toFixed(2) + '%' : null,
      tokenParts: null,
      timing: null,
      windowTiming: {
        calls: kpi.calls ?? kpi.requests,
        toolCalls: kpi.toolCalls,
        toolsMs: kpi.toolsMs ?? 0,
        wallMs: kpi.wallMs ?? 0,
      },
      coverage: {
        complete: true,
        running: false,
        covered: view.scanned,
        remaining: 0,
        failed: 0,
        unsupported: 0,
        unreadable: 0,
        total: Math.max(view.scanned, 1),
      },
    },
    pricingReady: false,
  }
}

function daysValue(view: ContextInsightsView) {
  return {
    days: view.days.map((day) => ({
      key: day.date,
      tokens: day.tokens,
      sessions: day.sessions ?? 0,
      costUsd: day.cost === undefined ? null : day.cost,
    })),
    pricingReady: false,
  }
}

function pageValue(view: ContextInsightsView, scope: OverviewScope) {
  const sessions = sessionsOf(view, scope).slice().sort((a, b) => b.lastActive - a.lastActive)
  const items = sessions.map((session) => ({
    id: session.path,
    title: session.title ?? session.preview ?? session.path,
    updatedAt: session.lastActive * 1000,
    running: false,
    archived: session.archived === true,
    ...(session.spaceId === undefined ? {} : { group: session.spaceId }),
    tokens: session.tokens,
    turns: session.turns,
    steps: session.steps ?? 0,
    parts: partsOf(session),
    total: session.tokens,
    lastUser: session.lastMessage ?? session.preview ?? '',
  }))
  const groups = new Map<string, number>()
  for (const session of sessions) {
    const key = session.spaceId ?? ''
    groups.set(key, (groups.get(key) ?? 0) + 1)
  }
  return {
    page: {
      items,
      index: 0,
      count: items.length,
      total: items.length,
      scopeTotal: items.length,
      groups: [...groups.entries()].map(([id, n]) => ({ key: id, id, n, count: n })),
    },
    pricingReady: false,
  }
}

function tallyValue(view: ContextInsightsView, field: string) {
  const source = field === 'tools' ? view.tools : field === 'cmds' ? view.programs : view.skills
  return {
    tally: {
      field,
      stats: source.map((row) => ({ name: row.name, n: row.count, sessions: 0, last: row.last ?? 0 })),
    },
    pricingReady: false,
  }
}

function projectsValue(view: ContextInsightsView) {
  const groups = new Map<string, { tokens: number; sessions: number }>()
  for (const session of view.sessions) {
    const key = session.spaceId ?? ''
    const row = groups.get(key) ?? { tokens: 0, sessions: 0 }
    row.tokens += session.tokens
    row.sessions += 1
    groups.set(key, row)
  }
  return {
    projects: [...groups.entries()].map(([key, row]) => ({ key, tokens: row.tokens, sessions: row.sessions })),
    pricingReady: false,
  }
}

function valueFor(view: ContextInsightsView, part: string, scope: OverviewScope): unknown {
  switch (part) {
    case 'summary':
      return summaryValue(view, scope)
    case 'days':
      return daysValue(view)
    case 'page':
      return pageValue(view, scope)
    case 'tally':
      return tallyValue(view, String((scope as { tally?: string }).tally ?? 'skills'))
    case 'projects':
      return projectsValue(view)
    default:
      return null
  }
}

async function overviewResponse(init: RequestInit | undefined): Promise<Response> {
  const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as { part?: string; scope?: OverviewScope }) : {}
  const part = String(body.part ?? 'summary')
  const scope: OverviewScope = body.scope ?? {}
  const view = await viewFor(scope)
  if (view === null) return new Response(JSON.stringify({ ok: false, error: 'insights bridge not installed' }), { status: 503 })
  const partValue = valueFor(view, part, scope)
  if (partValue === null) return new Response(JSON.stringify({ ok: false, error: 'unknown part ' + part }), { status: 400 })
  // Decoder expects revision + pricingReady INSIDE the value envelope (upstream contract).
  const value = { revision: String(view.generatedAt), pricingReady: false, ...(partValue as object) }
  return new Response(JSON.stringify({ ok: true, value }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

async function fleetResponse(init: RequestInit | undefined): Promise<Response> {
  // Fleet detail/summary/batch: gaea has no per-subagent transcript page yet, so the
  // panel gets an empty batch (rows render from projections, details stay absent).
  const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as { batch?: unknown }) : {}
  if (body.batch !== undefined) {
    return new Response(JSON.stringify({ ok: true, value: { rows: {}, missing: [], total: 0 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }
  return new Response(JSON.stringify({ ok: true, value: null }), { status: 200, headers: { 'content-type': 'application/json' } })
}

/** Install the fetch hook the patched vendored route.ts dispatches through. */
export function installRouteTransport(): () => void {
  ;(globalThis as unknown as { __gaeaRouteFetch?: unknown }).__gaeaRouteFetch = gaeaRouteFetch
  return () => {
    delete (globalThis as unknown as { __gaeaRouteFetch?: unknown }).__gaeaRouteFetch
  }
}

/** fetch-compatible POST transport used by the vendored route.ts. */
export async function gaeaRouteFetch(route: string, init?: RequestInit): Promise<Response> {
  if (route.endsWith('/overview')) return overviewResponse(init)
  if (route.endsWith('/fleet')) return fleetResponse(init)
  return new Response(JSON.stringify({ ok: false, error: 'route not bridged: ' + route }), { status: 404 })
}
