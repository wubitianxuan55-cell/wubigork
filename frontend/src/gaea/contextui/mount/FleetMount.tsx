// Fleet tab: the vendored upstream fleet view over gaea's agent family. Shares
// useContextSession with the context tab: same timeline head through the seat
// projection (so the mission pulse has requests / events / nodes), same sessions
// face (rows carry each member's own projections), same routes (/fleet, /heads).
import { useMemo, type ReactElement } from 'react'
import type { AgentNetwork } from '../../lib/types'
import { makeFleetView } from '../vendor/src/client/components/fleetView'
import type { ContextSource } from '../adapter/routeHub'
import { useContextSession } from './useContextSession'
import { useUpstreamTheme } from './upstreamTheme'
import '../vendorStyles'
import './context-view-shim.css'

export interface FleetMountProps {
  sessionPath: string
  source: ContextSource
  reloadKey?: number
  network?: AgentNetwork | null
  locale?: string
  dark?: boolean
}

export function FleetMount(props: FleetMountProps): ReactElement {
  useUpstreamTheme(props.dark)
  const session = useContextSession({
    sessionPath: props.sessionPath,
    source: props.source,
    reloadKey: props.reloadKey ?? 0,
    network: props.network ?? null,
    locale: props.locale ?? 'zh',
  })
  const host = session.host
  const Body = useMemo(() => makeFleetView(host.ctx, host.kit, host.heads), [host])
  return (
    <div className="ctx-up">
      <Body sessionId={props.sessionPath} useProjection={session.useProjection} />
    </div>
  )
}
