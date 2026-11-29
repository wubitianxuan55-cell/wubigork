// The seven projection keys the vendored context view reads.
// gaea feeds them from one ContextTimeline payload; upstream narrowers validate
// each shape and fall back to null when a key is absent.
import type { ContextHeaders as GaeaHeaders, ContextTimeline as GaeaTimeline } from '../../lib/types/context'
import { toUpstreamTimeline } from './timeline'
import { toAgentTeam, toSubagentCatalog } from './team'

function totalOf(c: GaeaTimeline['current']): number {
  return c.system + c.tools + c.user + c.inject + c.skill + c.assistant + c.tool
}

function messageTokensOf(c: GaeaTimeline['current']): number {
  return c.user + c.inject + c.skill + c.assistant + c.tool
}

function usageOf(tl: GaeaTimeline): { uncachedInputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number } {
  let uncachedInputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  for (const request of tl.requests ?? []) {
    uncachedInputTokens += request.cacheMissTokens ?? 0
    cacheReadTokens += request.cacheHitTokens ?? 0
    outputTokens += request.outputTokens ?? 0
  }
  // gaea 目前不记 cache write 用量；上游拿它算成本，缺省按 0 不虚构。
  return { uncachedInputTokens, outputTokens, cacheReadTokens, cacheWriteTokens: 0 }
}

export function makeProjections(tl: GaeaTimeline | null, family: unknown, headers?: GaeaHeaders | null): (key: string) => unknown {
  const timeline = toUpstreamTimeline(tl)
  return (key: string): unknown => {
    switch (key) {
      case 'contextTimeline':
        return timeline
      case 'contextBreakdown':
        return tl === null
          ? null
          : { systemTokens: tl.current.system, toolsTokens: tl.current.tools, messageTokens: messageTokensOf(tl.current) }
      case 'tokenUsage':
        return tl === null ? null : usageOf(tl)
      case 'contextPressure':
        return tl === null || !tl.window
          ? null
          : { pressureTokens: totalOf(tl.current), contextWindow: tl.window }
      case 'contextHeaders':
        return headers !== null && headers !== undefined && headers.headers.length > 0
          ? { headers: headers.headers }
          : null
      case 'agentTeam':
        return toAgentTeam(family)
      case 'subagentCatalog':
        return toSubagentCatalog(family)
      default:
        return null
    }
  }
}
