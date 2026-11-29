// The seven projection keys the vendored context view reads.
// P0 maps the main timeline; the side projections return null until P1 wires
// them (upstream degrades to its empty/skeleton states).
import type { ContextTimeline as GaeaTimeline } from '../../lib/types/context'
import { toUpstreamTimeline } from './timeline'

export function makeProjections(tl: GaeaTimeline | null, family: unknown): (key: string) => unknown {
  const timeline = toUpstreamTimeline(tl)
  return (key: string): unknown => {
    switch (key) {
      case 'contextTimeline':
        return timeline
      case 'contextHeaders':
        return null
      case 'contextBreakdown':
        return null
      case 'tokenUsage':
        return null
      case 'contextPressure':
        return null
      case 'agentTeam':
        return family ?? null
      case 'subagentCatalog':
        return null
      default:
        return null
    }
  }
}
