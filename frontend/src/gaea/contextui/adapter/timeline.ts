// gaea ContextTimeline -> upstream dsh-context Snapshot (the "contextTimeline" projection).
// Field renames only; per-record shapes are cast for P0 and tightened in P1.
import type { ContextTimeline as GaeaTimeline } from '../../lib/types/context'
import type { Snapshot } from '../vendor/src/shared/types'

function totalOf(c: GaeaTimeline['current']): number {
  return c.system + c.tools + c.user + c.inject + c.skill + c.assistant + c.tool
}

export function toUpstreamTimeline(tl: GaeaTimeline | null): Snapshot | null {
  if (tl === null) return null
  const snapshot = {
    ok: tl.ok,
    nodes: tl.nodes ?? [],
    archive: tl.archive ?? [],
    droppedNodes: tl.nodesDropped ?? 0,
    ...(tl.nodesFloor !== undefined ? { surfaceFloor: tl.nodesFloor } : {}),
    contextWindow: tl.window,
    current: { ...tl.current, total: totalOf(tl.current) },
    requests: tl.requests ?? [],
    events: tl.events ?? [],
    fileOps: tl.files ?? [],
    commands: tl.commands ?? [],
    ...(tl.commandStats !== undefined ? { commandStats: tl.commandStats } : {}),
    ...(tl.timing !== undefined ? { timing: tl.timing } : {}),
    ...(tl.rate !== undefined ? { cost: { rate: tl.rate } } : {}),
  }
  return snapshot as unknown as Snapshot
}
