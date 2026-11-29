// Wenxue insights tab: same vendored overview panel, wenxue bridge.
import { useCallback, type ReactElement } from 'react'
import { app } from '../lib/bridge'
import { InsightsMount } from '../../gaea/contextui/mount/InsightsMount'

export function InsightsSwitch(): ReactElement {
  const fetchInsights = useCallback((range: string, includeArchived: boolean) => app.ContextInsights(range, includeArchived), [])
  return <InsightsMount fetchInsights={fetchInsights} />
}
