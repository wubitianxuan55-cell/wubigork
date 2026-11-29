// Wenxue board counterpart of the office switch: same vendored view, same flag.
import { useState, type ComponentProps } from 'react'
import { app } from '../lib/bridge'
import { useLiveReload } from '../hooks/useLiveReload'
import { ContextView } from './ContextView'
import { ContextViewMount } from '../../gaea/contextui/mount/ContextViewMount'
import { upstreamContextEnabled } from '../../gaea/contextui/mount/upstreamFlag'

export function ContextViewSwitch(props: ComponentProps<typeof ContextView>) {
  const [tick, setTick] = useState(0)
  useLiveReload(props.running, () => setTick((n) => n + 1))
  if (props.fetchTimeline === undefined && upstreamContextEnabled()) {
    return <ContextViewMount sessionPath={props.sessionPath ?? ''} fetchTimeline={app.ContextView} reloadKey={tick} />
  }
  return <ContextView {...props} />
}
