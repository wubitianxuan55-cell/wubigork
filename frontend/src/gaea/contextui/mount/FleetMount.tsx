// Fleet tab: the vendored upstream fleet view over gaea's agent network.
import { useMemo, useState, type ReactElement } from 'react'
import { makeAgentHeads } from '../vendor/src/client/agentHeads'
import { makeFleetView } from '../vendor/src/client/components/fleetView'
import { makeFleetFace } from '../adapter/fleetFace'
import { makeHost, makeTranslate } from '../adapter/host'
import { installFamilyService, installRouteTransport, installRunsService, installTimelineService } from '../adapter/overviewBridge'
import '../vendorStyles'
import './context-view-shim.css'
import type { AgentNetwork } from '../../lib/types'

export function FleetMount(props: {
  sessionPath: string
  network: AgentNetwork | null
  fetchTimeline: (sessionPath: string) => Promise<import('../../lib/types/context').ContextTimeline>
  fetchFamily: (sessionPath: string) => Promise<unknown>
  fetchRuns: (sessionPath: string) => Promise<unknown>
}): ReactElement {
  useState(() => installRouteTransport())
  useState(() => installTimelineService(props.fetchTimeline))
  useState(() => installFamilyService(props.fetchFamily))
  useState(() => installRunsService(props.fetchRuns))
  const face = useMemo(() => makeFleetFace(props.network, props.sessionPath), [props.network, props.sessionPath])
  const host = useMemo(() => makeHost(makeTranslate(), { sessions: face }), [face])
  const heads = useMemo(() => makeAgentHeads(), [])
  const Body = useMemo(() => makeFleetView(host.ctx, host.kit, heads), [host, heads])
  return (
    <div className="ctx-up">
      <Body sessionId={props.sessionPath} />
    </div>
  )
}
