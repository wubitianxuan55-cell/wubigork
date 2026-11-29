// Route hub: the one `__gaeaRouteFetch` the patched vendored route.ts posts through.
//
// The first bridge kept module-level fetchers and a single global slot, so two
// mounted views overwrote each other and an unmount could pull the hook out from
// under a sibling. This hub is a registry instead:
//  - one entry per mounted session (root session path → latest data + its source);
//  - a member index (subagent ref → entry), so /heads and /fleet resolve child ids;
//  - a stack of board sources for the session-less routes (/overview, /skills).
// Mounts register on mount and unregister on unmount; the global hook is refcounted.
//
// Every route answers with upstream's envelope `{ok: true, value}`; a non-2xx is a
// RouteError upstream, so unknown routes stay 404 and failures are 500.
import type { AgentNetwork } from '../../lib/types'
import type {
  ContextCommandPage,
  ContextHeaders,
  ContextInsightsView,
  ContextTimeline,
  ConversationPage,
  FamilyEventStreamView,
} from '../../lib/types/context'
import type { SubagentRunsView, SubagentTranscriptView } from '../../lib/types/subagent'
import type { FleetDetail } from '../vendor/src/shared/types'
import { PLUGIN_VERSION } from '../vendor/src/client/meta'
import { commandPageOf, toUpstreamTimeline } from './snapshot'
import { detailValue, factsValue, historyValue, revOf, type FactWindow, type TimelineBundle } from './timelineRoutes'
import { fleetBatchValue, fleetDetailValue, fleetSummaryValue, type FleetSource } from './fleet'
import { includeArchivedOf, overviewPartValue, rangeKeyOf, type OverviewRequest } from './overview'
import { membersOfNetwork } from './sessionsFace'

export type BoardKey = 'office' | 'wenxue'

/**
 * 挂载方（办公 / 文学两棵树的 Switch）提供的数据源：全部是身份稳定的函数
 * （useMemo / useCallback）——桥的 Proxy 每次取属性都会生成新函数，不能直接传。
 */
export interface ContextSource {
  board: BoardKey
  /** 工作区目录（命令面板按它解析相对路径）。 */
  workspace?: string
  fetchTimeline(sessionPath: string): Promise<ContextTimeline>
  fetchSubagentTimeline(sessionPath: string, ref: string): Promise<ContextTimeline>
  fetchHeaders(sessionPath: string): Promise<ContextHeaders>
  fetchConversationPage(sessionPath: string, ref: string, throughSeq: number): Promise<ConversationPage>
  fetchCommands?(sessionPath: string, beforeSeq: number, limit: number): Promise<ContextCommandPage>
  fetchRunning?(): Promise<boolean>
  fetchFamily?(sessionPath: string): Promise<FamilyEventStreamView>
  fetchRuns?(sessionPath: string): Promise<SubagentRunsView>
  fetchTranscript?(sessionPath: string, ref: string): Promise<SubagentTranscriptView>
  fetchInsights?(range: string, includeArchived: boolean): Promise<ContextInsightsView>
  fetchSkills?(): Promise<Array<Record<string, unknown>>>
  /** 上游要求刷新子代理时触发（gaea：让智能体网络轮询器立刻拉一次）。 */
  refreshNetwork?(sessionPath: string): void
  openPath?(path: string): void
  openSession?(id: string): void
  /** 在侧栏打开某个子代理的对话（上游编队视图点成员卡的动作）。 */
  openSubagentAside?(ref: string): void
  openSettings?(): void
}

export interface SessionData {
  timeline: ContextTimeline | null
  headers: ContextHeaders | null
  network: AgentNetwork | null
  memberTimelines: ReadonlyMap<string, ContextTimeline>
  running: boolean
}

export interface SessionEntry {
  readonly rootId: string
  readonly source: ContextSource
  data(): SessionData
  setData(patch: Partial<SessionData>): void
  dispose(): void
}

const GLOBAL_KEY = '__gaeaRouteFetch'
const FAMILY_TTL_MS = 1500
const INSIGHTS_TTL_MS = 4000

type RouteFetch = (route: string, init?: RequestInit) => Promise<Response>

interface FamilyCache {
  family: FamilyEventStreamView | null
  runs: SubagentRunsView | null
  transcripts: Map<string, SubagentTranscriptView>
  at: number
  inflight: Promise<void> | null
}

interface EntryInternals {
  data: SessionData
  family: FamilyCache
}

const sessions = new Map<string, SessionEntry>()
const memberIndex = new Map<string, SessionEntry>()
const boards: ContextSource[] = []
const internalsOf = new WeakMap<SessionEntry, EntryInternals>()
const insightsBySource = new WeakMap<ContextSource, Map<string, { at: number; view: ContextInsightsView }>>()
let users = 0
let restoreGlobal: (() => void) | null = null

const EMPTY_TIMELINE: ContextTimeline = {
  ok: true,
  window: 0,
  current: { system: 0, tools: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 },
  stats: { turns: 0, steps: 0, injects: 0, compacts: 0, prunes: 0, toolCalls: 0, images: 0 },
  requests: [],
  events: [],
  nodes: [],
  archive: [],
  files: [],
  commands: [],
}

/** 注册一个会话的数据源；返回的句柄用来推数据与注销。 */
export function registerSession(source: ContextSource, rootId: string): SessionEntry {
  const internals: EntryInternals = {
    data: { timeline: null, headers: null, network: null, memberTimelines: new Map(), running: false },
    family: { family: null, runs: null, transcripts: new Map(), at: 0, inflight: null },
  }
  const entry: SessionEntry = {
    rootId,
    source,
    data: () => internals.data,
    setData: (patch) => {
      const prevMembers = internals.data.memberTimelines
      internals.data = { ...internals.data, ...patch }
      const members = internals.data.memberTimelines
      // 子代理 id → 会话 的索引跟着成员表走；主会话自己的 id 不进索引。
      if (members !== prevMembers) {
        for (const ref of prevMembers.keys()) {
          if (!members.has(ref) && memberIndex.get(ref) === entry) memberIndex.delete(ref)
        }
      }
      for (const ref of members.keys()) {
        if (!sessions.has(ref)) memberIndex.set(ref, entry)
      }
      for (const m of membersOfNetwork(internals.data.network, internals.family.runs)) {
        if (!sessions.has(m.id)) memberIndex.set(m.id, entry)
      }
    },
    dispose: () => {
      if (sessions.get(rootId) === entry) sessions.delete(rootId)
      for (const [ref, owner] of memberIndex) {
        if (owner === entry) memberIndex.delete(ref)
      }
    },
  }
  internalsOf.set(entry, internals)
  sessions.set(rootId, entry)
  return entry
}

/** 注册板块级数据源（洞察 / 技能目录没有会话参数）；返回注销函数。 */
export function registerBoard(source: ContextSource): () => void {
  boards.push(source)
  return () => {
    const index = boards.lastIndexOf(source)
    if (index >= 0) boards.splice(index, 1)
  }
}

/** 安装路由钩子（引用计数）；最后一个卸载时摘掉全局钩子。 */
export function installRouteHub(): () => void {
  users++
  if (users === 1) {
    const g = globalThis as unknown as Record<string, unknown>
    const previous = g[GLOBAL_KEY]
    g[GLOBAL_KEY] = dispatch as RouteFetch
    restoreGlobal = () => {
      if (previous === undefined) delete g[GLOBAL_KEY]
      else g[GLOBAL_KEY] = previous
    }
  }
  let released = false
  return () => {
    if (released) return
    released = true
    users--
    if (users === 0 && restoreGlobal !== null) {
      restoreGlobal()
      restoreGlobal = null
    }
  }
}

/** 测试与热重置用：清空注册表（不动已安装的全局钩子）。 */
export function resetRouteHub(): void {
  sessions.clear()
  memberIndex.clear()
  boards.length = 0
}

// ─── 工具 ───

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(status === 200 ? { ok: true, value } : { ok: false, error: value }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function bodyOf(init: RequestInit | undefined): Record<string, unknown> {
  if (typeof init?.body !== 'string') return {}
  try {
    const parsed: unknown = JSON.parse(init.body)
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function entryOf(id: unknown): SessionEntry | undefined {
  return typeof id === 'string' && id !== '' ? sessions.get(id) ?? memberIndex.get(id) : undefined
}

function timelineOf(entry: SessionEntry, id: unknown): ContextTimeline | null {
  if (id === undefined || id === '' || id === entry.rootId) return entry.data().timeline
  return entry.data().memberTimelines.get(String(id)) ?? null
}

function bundleOf(entry: SessionEntry, id: unknown): TimelineBundle {
  return { tl: timelineOf(entry, id) ?? EMPTY_TIMELINE, headers: entry.data().headers, live: entry.data().running }
}

function familyOf(entry: SessionEntry): FamilyCache {
  return internalsOf.get(entry)?.family ?? { family: null, runs: null, transcripts: new Map(), at: 0, inflight: null }
}

/** 读家族事件流与运行台账（短缓存 + 在途合并）；没有取数面的数据源直接回空。 */
async function loadFamily(entry: SessionEntry): Promise<FamilyCache> {
  const cache = familyOf(entry)
  const source = entry.source
  if (source.fetchFamily === undefined && source.fetchRuns === undefined) return cache
  if (cache.inflight !== null) {
    await cache.inflight
    return cache
  }
  if (Date.now() - cache.at < FAMILY_TTL_MS) return cache
  cache.inflight = (async () => {
    try {
      const [family, runs] = await Promise.all([
        source.fetchFamily ? source.fetchFamily(entry.rootId) : Promise.resolve(null),
        source.fetchRuns ? source.fetchRuns(entry.rootId) : Promise.resolve(null),
      ])
      cache.family = family
      cache.runs = runs
      cache.at = Date.now()
    } catch {
      cache.at = 0
    } finally {
      cache.inflight = null
    }
  })()
  await cache.inflight
  return cache
}

async function loadTranscript(entry: SessionEntry, ref: string): Promise<void> {
  const cache = familyOf(entry)
  if (entry.source.fetchTranscript === undefined || cache.transcripts.has(ref)) return
  try {
    const transcript = await entry.source.fetchTranscript(entry.rootId, ref)
    if (transcript !== undefined && transcript !== null) cache.transcripts.set(ref, transcript)
  } catch {
    // 读不到 transcript：委派任务退回事件流里的预览，不阻塞详情。
  }
}

function fleetSourceOf(entry: SessionEntry): FleetSource {
  const cache = familyOf(entry)
  return { network: entry.data().network, family: cache.family, runs: cache.runs, transcripts: cache.transcripts }
}

function stableKey(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  const rec = value as Record<string, unknown>
  return '{' + Object.keys(rec).sort().map((k) => JSON.stringify(k) + ':' + stableKey(rec[k])).join(',') + '}'
}

// ─── 各路由 ───

async function overviewResponse(init: RequestInit | undefined): Promise<Response> {
  const body = bodyOf(init) as OverviewRequest
  const source = boards[boards.length - 1]
  if (source === undefined || source.fetchInsights === undefined) return jsonResponse('insights source not registered', 503)
  const scope = body.scope ?? {}
  const rangeKey = rangeKeyOf(scope)
  const includeArchived = includeArchivedOf(scope)
  // 洞察缓存按数据源挂：一个板块同时只服务一张总览面板。
  let perSource = insightsBySource.get(source)
  if (perSource === undefined) {
    perSource = new Map()
    insightsBySource.set(source, perSource)
  }
  const cacheKey = rangeKey + '|' + String(includeArchived)
  const hit = perSource.get(cacheKey)
  let view: ContextInsightsView
  if (hit !== undefined && Date.now() - hit.at < INSIGHTS_TTL_MS) {
    view = hit.view
  } else {
    try {
      view = await source.fetchInsights(rangeKey, includeArchived)
    } catch {
      return jsonResponse('insights read failed', 500)
    }
    perSource.set(cacheKey, { at: Date.now(), view })
  }
  // 修订号 = 数据生成时刻 + 请求形状：同样的请求在数据没变时回 unchanged，
  // 换了范围 / 排序 / 过滤则一定重算。
  const revision = String(view.generatedAt ?? 0) + ':' + stableKey({ p: body.part, s: scope, so: body.sort, pg: body.page, ta: body.tally, pi: body.pick })
  if (body.revision === revision) return jsonResponse({ revision, unchanged: true })
  const part = overviewPartValue(view, body)
  if (part === null) return jsonResponse('unknown overview part ' + String(body.part), 400)
  return jsonResponse({ revision, pricingReady: view.kpi?.cost !== undefined, ...part })
}

async function fleetResponse(init: RequestInit | undefined): Promise<Response> {
  const body = bodyOf(init)
  const batch = body.batch as { ids?: unknown; rootId?: unknown; mode?: unknown } | undefined
  if (batch !== undefined) {
    const ids = Array.isArray(batch.ids) ? (batch.ids as unknown[]).filter((id): id is string => typeof id === 'string' && id !== '') : []
    const rootEntry = entryOf(batch.rootId)
    const byEntry = new Map<SessionEntry, string[]>()
    for (const id of ids) {
      const entry = entryOf(id) ?? rootEntry
      if (entry === undefined) continue
      byEntry.set(entry, [...(byEntry.get(entry) ?? []), id])
    }
    const full = batch.mode !== 'preview'
    const rows: Record<string, FleetDetail> = {}
    const missing = new Set<string>(ids)
    for (const [entry, entryIds] of byEntry) {
      await loadFamily(entry)
      if (full) await Promise.all(entryIds.map((id) => (id !== entry.rootId ? loadTranscript(entry, id) : Promise.resolve())))
      const value = fleetBatchValue(fleetSourceOf(entry), entry.rootId, entryIds, full)
      Object.assign(rows, value.rows)
      for (const id of Object.keys(value.rows)) missing.delete(id)
    }
    return jsonResponse({ rows, missing: [...missing], total: ids.length })
  }
  const entry = entryOf(body.sessionId)
  if (entry === undefined) return jsonResponse(null)
  await loadFamily(entry)
  const id = String(body.sessionId)
  const full = body.full === true || body.history === true
  if (full && id !== entry.rootId) await loadTranscript(entry, id)
  const source = fleetSourceOf(entry)
  if (body.summary === true) return jsonResponse(fleetSummaryValue(source, entry.rootId))
  return jsonResponse(fleetDetailValue(source, entry.rootId, id, full))
}

async function skillsResponse(): Promise<Response> {
  const source = boards[boards.length - 1]
  let skills: Array<Record<string, unknown>> = []
  if (source?.fetchSkills !== undefined) {
    try {
      skills = await source.fetchSkills()
    } catch {
      skills = []
    }
  }
  return jsonResponse({
    skills: skills
      .map((s) => ({
        name: String(s.name ?? ''),
        description: String(s.description ?? ''),
        ...(typeof s.path === 'string' && s.path !== '' ? { path: s.path } : {}),
        ...(typeof s.source === 'string' && s.source !== '' ? { source: s.source } : {}),
      }))
      .filter((s) => s.name !== ''),
  })
}

async function dispatch(route: string, init?: RequestInit | undefined): Promise<Response> {
  try {
    if (route.endsWith('/overview')) return await overviewResponse(init)
    if (route.endsWith('/fleet')) return await fleetResponse(init)
    if (route.endsWith('/version')) {
      return jsonResponse({ ready: true, failed: false, checkedAt: Date.now(), current: PLUGIN_VERSION, updateAvailable: false })
    }
    if (route.endsWith('/backfill')) {
      return jsonResponse({ complete: true, running: false, remaining: 0, failed: 0, total: 0, covered: 0, unsupported: 0, unreadable: 0 })
    }
    if (route.endsWith('/balance')) return jsonResponse(null)
    if (route.endsWith('/skills')) return await skillsResponse()

    const body = bodyOf(init)
    const entry = entryOf(body.sessionId)
    if (route.endsWith('/heads')) {
      const ids = Array.isArray(body.ids) ? (body.ids as unknown[]).filter((id): id is string => typeof id === 'string' && id !== '') : []
      const heads: Record<string, { head: unknown }> = {}
      for (const id of ids) {
        const owner = entryOf(id)
        const tl = owner === undefined ? null : timelineOf(owner, id)
        const head = tl === null ? null : toUpstreamTimeline(tl)
        if (head !== null) heads[id] = { head }
      }
      return jsonResponse(heads)
    }
    if (route.endsWith('/commands')) {
      if (entry === undefined || entry.source.fetchCommands === undefined) return jsonResponse({ commands: [], atStart: true, total: 0 })
      const beforeSeq = typeof body.beforeSeq === 'number' ? body.beforeSeq : 0
      const limit = typeof body.limit === 'number' && body.limit > 0 ? body.limit : 200
      return jsonResponse(commandPageOf(await entry.source.fetchCommands(entry.rootId, beforeSeq, limit)))
    }
    if (entry === undefined) return jsonResponse('session not registered', 404)
    const bundle = bundleOf(entry, body.sessionId)
    if (route.endsWith('/detail')) {
      if (body.head === true) {
        const tl = timelineOf(entry, body.sessionId)
        return jsonResponse({ head: tl === null ? null : toUpstreamTimeline(tl) })
      }
      return jsonResponse(detailValue(bundle))
    }
    if (route.endsWith('/facts')) {
      const parts = Array.isArray(body.parts) ? (body.parts as string[]) : []
      const window = (body.window ?? undefined) as FactWindow | undefined
      return jsonResponse({ rev: revOf(bundle), live: bundle.live, asOfSeq: revOf(bundle), parts: factsValue(bundle, parts, window) })
    }
    if (route.endsWith('/history')) {
      const cursor = { beforeSeq: body.beforeSeq as number | undefined, beforeIndex: body.beforeIndex as number | undefined }
      const page = historyValue(bundle, String(body.part ?? ''), cursor, typeof body.limit === 'number' ? body.limit : undefined)
      return page === null ? jsonResponse('unknown history part', 400) : jsonResponse(page)
    }
    return jsonResponse('route not bridged: ' + route, 404)
  } catch (error) {
    return jsonResponse(error instanceof Error ? error.message : 'route failed', 500)
  }
}
