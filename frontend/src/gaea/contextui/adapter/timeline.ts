// gaea ContextTimeline -> upstream dsh-context Snapshot ("contextTimeline" projection).
// gaea keeps per-request composition nested in `category` and uses ts/turn/step; upstream
// flattens system/tools/... onto the record and names the timestamp `time`. Passing gaea
// records through unchanged left the timeline chart with no bars (all fields undefined).
import type { ContextEvent as GaeaEvent, ContextRequestRecord as GaeaRequest, ContextTimeline as GaeaTimeline } from '../../lib/types/context'
import type { ContextEventRecord, RequestRecord, Snapshot, TimelineCounts, TimelineLast } from '../vendor/src/shared/types'

function totalOf(c: GaeaTimeline['current']): number {
  return c.system + c.tools + c.user + c.inject + c.skill + c.assistant + c.tool
}

function requestOf(r: GaeaRequest): RequestRecord {
  const c = r.category
  return {
    seq: r.seq,
    time: r.ts,
    turn: r.turn,
    step: r.step,
    total: c.system + c.tools + c.user + c.inject + c.skill + c.assistant + c.tool,
    system: c.system,
    tools: c.tools,
    user: c.user,
    inject: c.inject,
    assistant: c.assistant,
    tool: c.tool,
    ...(c.skill > 0 ? { skill: c.skill } : {}),
    ...(r.promptTokens !== undefined ? { prompt: r.promptTokens } : {}),
    ...(r.cacheHitTokens !== undefined ? { cacheRead: r.cacheHitTokens } : {}),
    ...(r.outputTokens !== undefined ? { output: r.outputTokens } : {}),
    ...(r.activeMs !== undefined ? { activeMs: r.activeMs } : {}),
  }
}

function eventKindOf(kind: GaeaEvent['kind']): ContextEventRecord['kind'] {
  if (kind === 'compact') return 'compaction'
  if (kind === 'switch') return 'model'
  return kind
}

function eventOf(e: GaeaEvent): ContextEventRecord {
  return {
    seq: e.seq,
    time: e.ts,
    kind: eventKindOf(e.kind),
    ...(e.form !== undefined ? { form: e.form } : {}),
    ...(e.delta !== undefined ? { tokens: e.delta, grossTokens: Math.abs(e.delta) } : {}),
    ...(e.source !== undefined ? { detail: e.source } : {}),
  }
}

function countsOf(tl: GaeaTimeline, events: ContextEventRecord[]): TimelineCounts {
  const s = tl.stats
  return {
    turns: s.turns,
    steps: s.steps,
    injects: s.injects,
    compactions: s.compacts,
    prunes: s.prunes,
    ...(s.skills !== undefined ? { skills: s.skills } : {}),
    events: events.length,
    modelSwitches: events.filter((e) => e.kind === 'model').length,
  }
}

export function toUpstreamTimeline(tl: GaeaTimeline | null): Snapshot | null {
  if (tl === null) return null
  const requests = (tl.requests ?? []).map(requestOf)
  const events = (tl.events ?? []).map(eventOf)
  const lastRequest = requests[requests.length - 1]
  const last: TimelineLast | undefined =
    lastRequest === undefined ? undefined : { seq: lastRequest.seq, total: lastRequest.total, ...(lastRequest.prompt === undefined ? {} : { prompt: lastRequest.prompt }) }
  const snapshot = {
    ok: tl.ok,
    nodes: tl.nodes ?? [],
    archive: tl.archive ?? [],
    droppedNodes: tl.nodesDropped ?? 0,
    ...(tl.nodesFloor !== undefined ? { surfaceFloor: tl.nodesFloor } : {}),
    contextWindow: tl.window,
    current: { ...tl.current, total: totalOf(tl.current) },
    requests,
    events,
    counts: countsOf(tl, events),
    ...(last === undefined ? {} : { last }),
    fileOps: tl.files ?? [],
    commands: tl.commands ?? [],
    ...(tl.commandStats !== undefined ? { commandStats: tl.commandStats } : {}),
    ...(tl.timing !== undefined ? { timing: tl.timing } : {}),
    ...(tl.rate !== undefined ? { cost: { rate: tl.rate } } : {}),
  }
  return snapshot as unknown as Snapshot
}
