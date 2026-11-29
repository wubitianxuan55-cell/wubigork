// Fleet tab A/B switch: ?fleet=upstream (or localStorage gaea.fleet.upstream=1).
import { useEffect, useState, type ReactElement } from 'react'
import { app } from '../lib/bridge'
import { subscribeAgentNetwork } from '../lib/agentNetworkStore'
import type { AgentNetwork } from '../lib/types'
import { Fleet } from './insights/Fleet'
import { FleetMount } from '../contextui/mount/FleetMount'

export function upstreamFleetEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const query = new URLSearchParams(window.location.search).get('fleet')?.toLowerCase()
    if (query === 'upstream') return true
    if (query === 'legacy') return false
    if (import.meta.env.MODE === 'test') return false
    return window.localStorage.getItem('gaea.fleet.upstream') === '1'
  } catch {
    return false
  }
}

export function FleetSwitch(props: {
  running?: boolean
  sessionPath?: string
  onViewContext?: (ref: string) => void
  onOpenAside?: (ref: string, title?: string) => void
}): ReactElement {
  const [network, setNetwork] = useState<AgentNetwork | null>(null)
  const upstream = upstreamFleetEnabled()
  const sessionPath = props.sessionPath ?? ''
  useEffect(() => {
    if (!upstream) return undefined
    return subscribeAgentNetwork((net) => setNetwork(net), { path: sessionPath, live: false })
  }, [upstream, sessionPath])
  if (upstream) return <FleetMount sessionPath={sessionPath} network={network} fetchTimeline={app.ContextView} />
  return <Fleet {...props} />
}
