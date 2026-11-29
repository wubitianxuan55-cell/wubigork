// Insights tab: the vendored upstream overview panel over gaea's cross-session
// insights. The panel posts to /overview (and /skills, /version) with no session
// id, so the source is registered at board level; the route hub is refcounted and
// released on unmount.
import { useEffect, useLayoutEffect, useMemo, type ReactElement } from 'react'
import { makeContextPrefsScope } from '../../lib/contextPrefs'
import { makeOverviewPanel } from '../vendor/src/client/components/overviewPanel'
import { makeHost } from '../adapter/host'
import { installRouteHub, registerBoard, type ContextSource } from '../adapter/routeHub'
import { useUpstreamTheme } from './upstreamTheme'
import '../vendorStyles'
import './context-view-shim.css'

export interface InsightsMountProps {
  source: ContextSource
  locale?: string
  dark?: boolean
}

export function InsightsMount(props: InsightsMountProps): ReactElement {
  useUpstreamTheme(props.dark)
  const settingsScope = useMemo(() => makeContextPrefsScope(), [])
  const locale = props.locale ?? 'zh'
  const host = useMemo(() => makeHost({ locale, settingsScope }), [locale, settingsScope])
  const source = props.source
  // 注册先于面板的取数副作用（父级 layout effect 早于子级 passive effect）。
  useLayoutEffect(() => {
    const unregister = registerBoard(source)
    const uninstall = installRouteHub()
    return () => {
      uninstall()
      unregister()
    }
  }, [source])
  useEffect(() => () => host.dispose(), [host])
  const Body = useMemo(() => makeOverviewPanel(host.ctx, host.kit, host.settings), [host])
  return (
    <div className="ctx-up">
      <Body />
    </div>
  )
}
