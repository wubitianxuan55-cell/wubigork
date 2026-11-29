// Insights tab: the vendored upstream overview panel over gaea's insights payload.
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { makeHost, makeTranslate } from '../adapter/host'
import { installOverviewBridge, type InsightsFetcher } from '../adapter/overviewBridge'
import { makeOverviewPanel } from '../vendor/src/client/components/overviewPanel'
import '../vendorStyles'
import './context-view-shim.css'

export function InsightsMount(props: { fetchInsights: InsightsFetcher; sessionPath?: string }): ReactElement {
  // Install during render: the panel's data hooks fire in child effects, which run
  // before this component's effect — a 503 on that first fetch would stick as error.
  useState(() => installOverviewBridge(props.fetchInsights))
  useEffect(() => installOverviewBridge(props.fetchInsights), [props.fetchInsights])
  const host = useMemo(() => makeHost(makeTranslate()), [])
  const Body = useMemo(() => makeOverviewPanel(host.ctx, host.kit, host.settings), [host])
  return (
    <div className="ctx-up">
      <Body />
    </div>
  )
}
