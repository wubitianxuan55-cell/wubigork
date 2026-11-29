// Wenxue board counterpart: same vendored view and gaea plumbing.
import { useCallback, useState, type ReactElement } from 'react'
import type { ContextTimeline } from '../lib/types/context'
import { app } from '../lib/bridge'
import { useLiveReload } from '../hooks/useLiveReload'
import { ContextViewMount } from '../../gaea/contextui/mount/ContextViewMount'

export interface ContextViewSwitchProps {
  running: boolean
  sessionPath?: string
  fetchTimeline?: () => Promise<ContextTimeline>
  contextWindow?: number
  showAgentNetwork?: boolean
  onViewSubagentContext?: (ref: string) => void
  sessionName?: string
  model?: string
}

export function ContextViewSwitch(props: ContextViewSwitchProps): ReactElement {
  const [tick, setTick] = useState(0)
  const sessionPath = props.sessionPath ?? ''
  useLiveReload(props.running, () => setTick((n) => n + 1))
  const customFetch = props.fetchTimeline
  const fetchTimeline = useCallback(
    (path: string): Promise<ContextTimeline> => (customFetch !== undefined ? customFetch() : app.ContextView(path)),
    [customFetch],
  )
  // wenxue bridge 尚无 ContextHeaders 面：该板块的 headers 投影先降级（空档案）。
  return <ContextViewMount sessionPath={sessionPath} fetchTimeline={fetchTimeline} reloadKey={tick} />
}
