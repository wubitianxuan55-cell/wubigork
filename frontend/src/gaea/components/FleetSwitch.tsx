// Fleet tab: the vendored upstream fleet view over gaea's agent network + family events.
import { useEffect, useState, type ReactElement } from 'react'
import { app } from '../lib/bridge'
import { subscribeAgentNetwork } from '../lib/agentNetworkStore'
import type { AgentNetwork } from '../lib/types'
import { FleetMount } from '../contextui/mount/FleetMount'

export function FleetSwitch(props: { sessionPath?: string }): ReactElement {
  const [network, setNetwork] = useState<AgentNetwork | null>(null)
  const sessionPath = props.sessionPath ?? ''
  useEffect(() => subscribeAgentNetwork((net) => setNetwork(net), { path: sessionPath, live: false }), [sessionPath])
  return (
    <FleetMount
      sessionPath={sessionPath}
      network={network}
      fetchTimeline={app.ContextView}
      fetchFamily={app.FamilyEvents}
      fetchRuns={app.SubagentRuns}
    />
  )
}
