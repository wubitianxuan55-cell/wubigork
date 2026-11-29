// Insights tab: the vendored upstream overview panel over gaea's insights data.
import { useCallback, type ReactElement } from 'react'
import { app } from '../lib/bridge'
import { InsightsMount } from '../contextui/mount/InsightsMount'

export function InsightsSwitch(): ReactElement {
  const fetchInsights = useCallback((range: string, includeArchived: boolean) => app.ContextInsights(range, includeArchived), [])
  return <InsightsMount fetchInsights={fetchInsights} />
}
