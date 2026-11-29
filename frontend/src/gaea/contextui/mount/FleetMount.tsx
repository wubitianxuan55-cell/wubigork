// Fleet tab: the vendored upstream fleet view over gaea's agent network.
import { useMemo, useState, type ReactElement } from 'react'
import { makeAgentHeads } from '../vendor/src/client/agentHeads'
import { makeFleetView } from '../vendor/src/client/components/fleetView'
import { makeFleetFace } from '../adapter/fleetFace'
import { makeHost, makeTranslate } from '../adapter/host'
import { installRouteTransport } from '../adapter/overviewBridge'
import '../vendorStyles'
import './context-view-shim.css'
import type { AgentNetwork } from '../../lib/types'

export function FleetMount(props: { sessionPath: string; network: AgentNetwork | null }): ReactElement {
  useState(() => installRouteTransport())
  const face = useMemo(() => makeFleetFace(props.network), [props.network])
  const host = useMemo(() => makeHost(makeTranslate(), { sessions: face }), [face])
  const heads = useMemo(() => makeAgentHeads(), [])
  const Body = useMemo(() => makeFleetView(host.ctx, host.kit, heads), [host, heads])
  return (
    <div className="ctx-up">
      <Body sessionId={props.sessionPath} />
    </div>
  )
}
