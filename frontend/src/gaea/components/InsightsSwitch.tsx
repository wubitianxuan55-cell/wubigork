// Insights tab A/B switch: ?insights=upstream (or localStorage gaea.insights.upstream=1)
// renders the vendored upstream overview panel; default keeps the native page until
// the bridge is verified on a real walkthrough.
import { useCallback, type ReactElement } from 'react'
import { app } from '../lib/bridge'
import { Insights } from './insights/Insights'
import { InsightsMount } from '../contextui/mount/InsightsMount'

export function upstreamInsightsEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const query = new URLSearchParams(window.location.search).get('insights')?.toLowerCase()
    if (query === 'upstream') return true
    if (query === 'legacy') return false
    if (import.meta.env.MODE === 'test') return false
    return window.localStorage.getItem('gaea.insights.upstream') === '1'
  } catch {
    return false
  }
}

export function InsightsSwitch(props: { running: boolean; onOpenSession: (path: string) => void }): ReactElement {
  const fetchInsights = useCallback((range: string, includeArchived: boolean) => app.ContextInsights(range, includeArchived), [])
  if (upstreamInsightsEnabled()) return <InsightsMount fetchInsights={fetchInsights} />
  return <Insights running={props.running} onOpenSession={props.onOpenSession} />
}
