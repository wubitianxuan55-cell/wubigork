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

function buildTeam(input: SessionsInput): { enabled: boolean; members: TeamMember[]; tasks: never[] } {
  const members: TeamMember[] = [{ id: input.rootId, name: input.title || 'lead', role: 'lead', phase: 'active' }]
  for (const m of input.members) {
    members.push({ id: m.id, name: m.name || m.id, role: 'teammate', phase: phaseOf(m.status) })
  }
  return { enabled: members.length > 1, members, tasks: [] }
}

function buildCatalog(input: SessionsInput): { id: string; name: string; mode: 'one-shot' | 'continuable' }[] {
  return input.members.map((m) => ({ id: m.id, name: m.name || m.id, mode: m.mode ?? 'continuable' }))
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
  const catalog = buildCatalog(input)
  const byId: Record<string, SessionRow> = {}
  const rootTimeline = input.rootTimeline ?? null
  byId[input.rootId] = {
    title: input.title,
    displayTitle: input.title,
    running: input.running,
    blank: false,
    updatedAt: stampOf(input.rootTs, input.running, now),
    ...(input.cwd ? { cwd: input.cwd } : {}),
    projectionValues: projectionsOf(rootTimeline, team, catalog),
  }
  for (const m of input.members) {
    const timeline = m.timeline ?? null
    const running = m.status === 'running'
    const since = msOf(m.firstTs)
    const through = msOf(m.lastTs)
    const settledMs = !running && since !== undefined && through !== undefined && through > since ? through - since : undefined
    byId[m.id] = {
      title: m.name || m.id,
      displayTitle: m.name || m.id,
      parentId: input.rootId,
      origin: 'subagent',
      running,
      blank: false,
      updatedAt: stampOf(m.lastTs, running, now),
      ...(input.cwd ? { cwd: input.cwd } : {}),
      projectionValues: {
        ...projectionsOf(timeline, team, catalog),
        ...(settledMs !== undefined || (running && since !== undefined)
          ? {
            subagentTiming: {
              ...(settledMs !== undefined ? { settledMs } : {}),
              ...(running && since !== undefined ? { active: { since, through: now } } : {}),
            },
          }
          : {}),
        subagent: { mode: m.mode ?? 'continuable', ...(m.task ? { label: m.task } : {}) },
      },
    }
  }
  return { byId }
}

/** 快照的内容签名（不含运行中成员的「当前时间」戳）：同样的数据 → 同样的签名。 */
export function sessionsKeyOf(input: SessionsInput): string {
  const parts: string[] = [`${input.rootId}|${input.running ? 1 : 0}|${timelineRevOf(input.rootTimeline ?? null)}|${input.rootTs ?? 0}`]
  for (const m of input.members) {
    parts.push(`${m.id}|${m.status}|${timelineRevOf(m.timeline ?? null)}|${m.firstTs ?? 0}|${m.lastTs ?? 0}`)
  }
  return parts.join('\n')
}

export function createSessionsFace(): GaeaSessionsFace {
  let snapshot: SessionsSnapshot = { byId: {} }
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
