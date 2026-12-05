// gaea AgentNetwork + per-member timelines → the DSH "sessions" service the vendored
// fleet model and agent graph read (ctx.get('sessions')).
//
// The face is long-lived per session and mutable through `update()`: the vendored
// tree re-reads it with useSyncExternalStore, so a changed snapshot must be a new
// object and listeners must be notified — rebuilding the face itself would remount
// the view and drop its state. Unchanged input keeps the same snapshot object (no
// re-render, no refetch): the vendored model decides what to refetch from each row's
// `updatedAt` stamp and from invalidations.
import type { AgentNetwork, AgentNode } from '../../lib/types'
import type { ContextTimeline } from '../../lib/types/context'
import type { SubagentRunView, SubagentRunsView } from '../../lib/types/subagent'
import {
  msOf,
  timelineRevOf,
  toContextBreakdown,
  toContextPressure,
  toUpstreamTimeline,
  tokenUsageOf,
} from './snapshot'

export type TeamPhase = 'provisioning' | 'active' | 'failed'

export interface SessionMemberInput {
  id: string
  name: string
  /** Parent session id; absent/empty = the root session. */
  parentId?: string
  /** queued | running | completed | error | failed | aborted */
  status: string
  task?: string
  model?: string
  mode?: 'one-shot' | 'continuable'
  /** unix 秒 */
  firstTs?: number
  lastTs?: number
  timeline?: ContextTimeline | null
}

export interface SessionsInput {
  rootId: string
  title: string
  cwd?: string
  running: boolean
  /**
   * 是否把成员投影成官方 Agent Team。contextui 的既有网络视图默认保留；
   * better-sidebar 的子代理页只消费 subagentCatalog，显式关掉以免伪造团队板。
   */
  enableTeamProjection?: boolean
  /**
   * `flat` 保留 contextui 的旧语义（所有成员都挂在根目录）；`parent` 按
   * parentId 生成每层直属目录，供 better-sidebar 的官方子代理树使用。
   */
  catalogMode?: 'flat' | 'parent'
  /** 主会话最近活动时间（unix 秒） */
  rootTs?: number
  rootTimeline?: ContextTimeline | null
  members: SessionMemberInput[]
}

export interface SessionRow {
  [key: string]: unknown
}

export interface SessionsSnapshot {
  byId: Record<string, SessionRow>
  projectionsBySession: Record<string, {
    values: Record<string, unknown>
    state: 'idle' | 'ready' | 'error'
    error?: string | null
  }>
}

export interface SessionsUpdate {
  changed: boolean
  /** 时间线内容有变化的成员（含主会话 id）：用来发 heads / fleet 失效。 */
  changedMembers: string[]
}

export interface GaeaSessionsFace {
  list: {
    getSnapshot(): unknown
    subscribe(listener: () => void): () => void
  }
  refreshSubagents(parentSessionId: string): Promise<unknown>
  subagentAddress?(id: string): { parentSessionId: string; childSessionId: string; mode: string } | undefined
  scope?(id: string): unknown
  /** 推入最新数据；返回是否有变化。 */
  update(input: SessionsInput, now?: number): SessionsUpdate
  /** 上游主动要求刷新子代理时（切会话 / 显式 refresh）回调。 */
  setRefresher(fn: ((rootId: string) => void) | null): void
}

/** 状态 → 上游成员阶段：排队中 = 还在供给；失败三类归 failed；其余 active。 */
export function phaseOf(status: string | undefined): TeamPhase {
  if (status === 'queued') return 'provisioning'
  if (status === 'error' || status === 'failed' || status === 'aborted') return 'failed'
  return 'active'
}

/** 单轮模型工具（vision / summarize_file…）是一次性的；真子代理可追问。 */
export function modeOfRun(run: SubagentRunView | undefined): 'one-shot' | 'continuable' {
  return run?.kind === 'model_tool' ? 'one-shot' : 'continuable'
}

/** 把智能体网络的子节点（跳过折叠聚合卡）与运行台账按 ref 对起来。 */
export function membersOfNetwork(net: AgentNetwork | null | undefined, runs: SubagentRunsView | null | undefined): SessionMemberInput[] {
  const byRef = new Map<string, SubagentRunView>()
  for (const run of runs?.runs ?? []) byRef.set(run.ref, run)
  const out: SessionMemberInput[] = []
  const walk = (node: AgentNode): void => {
    for (const child of node.children ?? []) {
      if (child.kind === 'fold') {
        walk(child)
        continue
      }
      const run = byRef.get(child.id)
      out.push({
        id: child.id,
        name: child.name || run?.task || child.id,
        status: child.status || run?.status || 'completed',
        task: child.task || run?.task,
        model: child.model || run?.model,
        mode: modeOfRun(run),
        firstTs: child.firstTs,
        lastTs: child.lastTs,
      })
      walk(child)
    }
  }
  if (net?.root) walk(net.root)
  return out
}

interface TeamMember {
  id: string
  name: string
  role: 'lead' | 'teammate'
  phase: TeamPhase
  error?: string
}

/** 子会话创建时间：上游目录条目要 epoch ms；gaea 的 firstTs 是 unix 秒，缺失记 0。 */
const createdAtOf = (member: SessionMemberInput): number =>
  typeof member.firstTs === 'number' && Number.isFinite(member.firstTs) ? member.firstTs * 1000 : 0

interface CatalogEntry {
  id: string
  createdAt: number
  name: string
  label: string
  mode: 'one-shot' | 'continuable'
}

function buildFlatCatalog(input: SessionsInput): CatalogEntry[] {
  return input.members.map((member) => ({
    id: member.id,
    createdAt: createdAtOf(member),
    name: member.name || member.id,
    label: member.name || member.id,
    mode: member.mode ?? 'continuable',
  }))
}

function buildTeam(input: SessionsInput): { enabled: boolean; members: TeamMember[]; tasks: never[] } {
  if (input.enableTeamProjection === false) return { enabled: false, members: [], tasks: [] }
  const members: TeamMember[] = [{ id: input.rootId, name: input.title || 'lead', role: 'lead', phase: 'active' }]
  for (const m of input.members) {
    members.push({ id: m.id, name: m.name || m.id, role: 'teammate', phase: phaseOf(m.status) })
  }
  return { enabled: members.length > 1, members, tasks: [] }
}

/**
 * Resolve every member to an existing parent. Missing/dangling/self parents fall
 * back to the root; a parent cycle is also cut at the root so nobody disappears
 * from the official tree.
 */
function buildMemberParents(input: SessionsInput): Map<string, string> {
  const byId = new Map(input.members.map((member) => [member.id, member]))
  const rawParentOf = (member: SessionMemberInput): string =>
    member.parentId !== undefined && member.parentId !== '' ? member.parentId : input.rootId
  const parents = new Map<string, string>()
  for (const member of input.members) {
    let parentId = rawParentOf(member)
    if (parentId === member.id || !byId.has(parentId)) parentId = input.rootId
    if (parentId !== input.rootId) {
      const seen = new Set<string>([member.id])
      let cursor = parentId
      while (cursor !== input.rootId && byId.has(cursor)) {
        if (seen.has(cursor)) {
          parentId = input.rootId
          break
        }
        seen.add(cursor)
        cursor = rawParentOf(byId.get(cursor) as SessionMemberInput)
      }
    }
    parents.set(member.id, parentId)
  }
  return parents
}

/** The official catalog is per parent: only direct children belong in it. */
function buildCatalogs(
  input: SessionsInput,
  parents: ReadonlyMap<string, string>,
): Map<string, CatalogEntry[]> {
  const catalogs = new Map<string, CatalogEntry[]>()
  catalogs.set(input.rootId, [])
  for (const member of input.members) catalogs.set(member.id, [])
  for (const member of input.members) {
    const parentId = parents.get(member.id) ?? input.rootId
    catalogs.get(parentId)?.push({
      id: member.id,
      createdAt: createdAtOf(member),
      name: member.name || member.id,
      label: member.name || member.id,
      mode: member.mode ?? 'continuable',
    })
  }
  return catalogs
}

function projectionsOf(timeline: ContextTimeline | null | undefined, team: unknown, catalog: unknown): Record<string, unknown> {
  const base: Record<string, unknown> = { agentTeam: team, subagentCatalog: catalog }
  if (timeline === undefined || timeline === null) return base
  return {
    ...base,
    contextTimeline: toUpstreamTimeline(timeline),
    contextPressure: toContextPressure(timeline),
    contextBreakdown: toContextBreakdown(timeline),
    tokenUsage: tokenUsageOf(timeline),
  }
}

/** 行的时间戳：上游按它判断要不要重取该成员的详情与头。运行中的成员用当前时间，
 * 让上游每个轮询周期都重取；已结束的成员停在最后一次活动。 */
function stampOf(lastTs: number | undefined, running: boolean, now: number): number {
  const through = msOf(lastTs) ?? 0
  return running ? Math.max(through, now) : through
}

export function buildSessionsSnapshot(input: SessionsInput, now: number): SessionsSnapshot {
  const team = buildTeam(input)
  const hierarchical = input.catalogMode === 'parent'
  const parents = hierarchical ? buildMemberParents(input) : undefined
  const catalogs = parents === undefined ? undefined : buildCatalogs(input, parents)
  const flatCatalog = buildFlatCatalog(input)
  const catalogFor = (sessionId: string): CatalogEntry[] =>
    catalogs === undefined ? flatCatalog : catalogs.get(sessionId) ?? []
  const byId: Record<string, SessionRow> = {}
  const projectionsBySession: SessionsSnapshot['projectionsBySession'] = {}
  const rootTimeline = input.rootTimeline ?? null
  const rootProjections = projectionsOf(rootTimeline, team, catalogFor(input.rootId))
  projectionsBySession[input.rootId] = { values: rootProjections, state: 'ready', error: null }
  byId[input.rootId] = {
    id: input.rootId,
    title: input.title,
    displayTitle: input.title,
    running: input.running,
    blank: false,
    updatedAt: stampOf(input.rootTs, input.running, now),
    ...(input.cwd ? { cwd: input.cwd } : {}),
    projectionValues: rootProjections,
  }
  for (const m of input.members) {
    const timeline = m.timeline ?? null
    // 排队中（等并行槽）也算没结算：上游任务树在没有团队投影时只认这一个运行位，
    // 如实报 false 会让等槽的成员画成「已完成」。
    const running = m.status === 'running' || m.status === 'queued'
    const since = msOf(m.firstTs)
    const through = msOf(m.lastTs)
    const settledMs = !running && since !== undefined && through !== undefined && through > since ? through - since : 0
    const open = running && since !== undefined ? { since, through: now } : undefined
    const projections = {
      ...projectionsOf(timeline, team, catalogFor(m.id)),
      // settledMs 是上游的必填位（session-metrics 的 elapsedMs 直接拿它相加）：没有已结算
      // 的时长也要给 0，漏了它运行中成员的 Duration 会算成 NaN 而整行不显示。
      ...(settledMs > 0 || open !== undefined
        ? { subagentTiming: { settledMs, ...(open === undefined ? {} : { active: open }) } }
        : {}),
      subagent: { mode: m.mode ?? 'continuable', ...(m.task ? { label: m.task } : {}) },
    }
    projectionsBySession[m.id] = { values: projections, state: 'ready', error: null }
    byId[m.id] = {
      id: m.id,
      title: m.name || m.id,
      displayTitle: m.name || m.id,
      parentId: parents?.get(m.id) ?? (m.parentId !== undefined && m.parentId !== '' ? m.parentId : input.rootId),
      origin: 'subagent',
      running,
      blank: false,
      updatedAt: stampOf(m.lastTs, running, now),
      ...(input.cwd ? { cwd: input.cwd } : {}),
      projectionValues: projections,
    }
  }
  return { byId, projectionsBySession }
}

/** 快照的内容签名（不含运行中成员的「当前时间」戳）：同样的数据 → 同样的签名。 */
export function sessionsKeyOf(input: SessionsInput): string {
  const parts: string[] = [
    `${input.rootId}|${input.title}|${input.cwd ?? ''}|${input.running ? 1 : 0}|${input.enableTeamProjection === false ? 0 : 1}|${input.catalogMode ?? 'flat'}|${timelineRevOf(input.rootTimeline ?? null)}|${input.rootTs ?? 0}`,
  ]
  for (const m of input.members) {
    parts.push([
      m.id, m.name, m.status, m.task ?? '', m.model ?? '', m.mode ?? '',
      m.parentId ?? '', timelineRevOf(m.timeline ?? null), m.firstTs ?? 0, m.lastTs ?? 0,
    ].join('|'))
  }
  return parts.join('\n')
}

export function createSessionsFace(): GaeaSessionsFace {
  let snapshot: SessionsSnapshot = { byId: {}, projectionsBySession: {} }
  let key: string | null = null
  let lastRevs = new Map<string, number>()
  const listeners = new Set<() => void>()
  let refresher: ((rootId: string) => void) | null = null
  return {
    list: {
      getSnapshot: () => snapshot,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    refreshSubagents: async (parentSessionId) => {
      refresher?.(parentSessionId)
      return undefined
    },
    subagentAddress: (id) => {
      const row = snapshot.byId[id]
      if (row === undefined || row.origin !== 'subagent') return undefined
      const mode = (row.projectionValues as Record<string, unknown> | undefined)?.subagent
      const modeValue = (mode as { mode?: unknown } | undefined)?.mode
      return {
        parentSessionId: String(row.parentId),
        childSessionId: id,
        mode: modeValue === 'one-shot' || modeValue === 'continuable' ? modeValue : 'unknown',
      }
    },
    scope: () => undefined,
    update: (input, now = Date.now()) => {
      const nextKey = sessionsKeyOf(input)
      if (nextKey === key) return { changed: false, changedMembers: [] }
      const changedMembers: string[] = []
      const revs = new Map<string, number>()
      const rootRev = timelineRevOf(input.rootTimeline ?? null)
      revs.set(input.rootId, rootRev)
      if (lastRevs.get(input.rootId) !== rootRev) changedMembers.push(input.rootId)
      for (const m of input.members) {
        const rev = timelineRevOf(m.timeline ?? null)
        revs.set(m.id, rev)
        if (lastRevs.get(m.id) !== rev) changedMembers.push(m.id)
      }
      lastRevs = revs
      key = nextKey
      snapshot = buildSessionsSnapshot(input, now)
      for (const listener of [...listeners]) listener()
      return { changed: true, changedMembers }
    },
    setRefresher: (fn) => {
      refresher = fn
    },
  }
}
