// A/B switch for the office context tab.
// Default: the vendored dsh-context view. ?ctx=legacy (or localStorage
// gaea.ctx.upstream=0) falls back to the hand-written view.
// Subagent popovers always keep the legacy view: they feed a custom timeline
// source (GaeaSubagentContextView) that the adapter does not cover yet.
import { useEffect, useState, type ComponentProps } from 'react'
import { app } from '../lib/bridge'
import { useLiveReload } from '../hooks/useLiveReload'
import { subscribeAgentNetwork } from '../lib/agentNetworkStore'
import { ContextView } from './ContextView'
import { ContextViewMount } from '../contextui/mount/ContextViewMount'
import { upstreamContextEnabled } from '../contextui/mount/upstreamFlag'

export { upstreamContextEnabled }

export function ContextViewSwitch(props: ComponentProps<typeof ContextView>) {
  const [tick, setTick] = useState(0)
  const [family, setFamily] = useState<unknown>(null)
  const sessionPath = props.sessionPath ?? ''
  // 与旧视图同一套节流刷新：回合中随事件刷新，turn_done 立即刷新。
  useLiveReload(props.running, () => setTick((n) => n + 1))
  useEffect(() => {
    if (props.fetchTimeline !== undefined || !upstreamContextEnabled()) return undefined
    return subscribeAgentNetwork((net) => setFamily(net), { path: sessionPath, live: false })
  }, [props.fetchTimeline, sessionPath])
  if (props.fetchTimeline === undefined && upstreamContextEnabled()) {
    return (
      <ContextViewMount
        sessionPath={sessionPath}
        fetchTimeline={app.ContextView}
        fetchHeaders={app.ContextHeaders}
        reloadKey={tick}
        family={family}
      />
    )
  }
  return <ContextView {...props} />
}
