// Office context tab: the vendored dsh-context view, wired to gaea data.
// The hand-written ContextView was removed in the same change; this file keeps the
// call-site shape (running/sessionPath/...) and owns the gaea plumbing.
import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type { ContextTimeline } from '../lib/types/context'
import { app } from '../lib/bridge'
import { useLiveReload } from '../hooks/useLiveReload'
import { subscribeAgentNetwork } from '../lib/agentNetworkStore'
import { ContextViewMount } from '../contextui/mount/ContextViewMount'

export interface ContextViewSwitchProps {
  running: boolean
  sessionPath?: string
  /** 子代理弹层的自定义时间线（GaeaSubagentContextView）；缺省走主会话绑定。 */
  fetchTimeline?: () => Promise<ContextTimeline>
  // 兼容旧调用面：上游视图不消费以下字段（保留以免调用点大改）。
  contextWindow?: number
  showAgentNetwork?: boolean
  onViewSubagentContext?: (ref: string) => void
  sessionName?: string
  model?: string
}

export function ContextViewSwitch(props: ContextViewSwitchProps): ReactElement {
  const [tick, setTick] = useState(0)
  const [family, setFamily] = useState<unknown>(null)
  const sessionPath = props.sessionPath ?? ''
  useLiveReload(props.running, () => setTick((n) => n + 1))
  useEffect(() => {
    if (props.fetchTimeline !== undefined) return undefined
    return subscribeAgentNetwork((net) => setFamily(net), { path: sessionPath, live: false })
  }, [props.fetchTimeline, sessionPath])

  const customFetch = props.fetchTimeline
  const fetchTimeline = useCallback(
    (path: string): Promise<ContextTimeline> => (customFetch !== undefined ? customFetch() : app.ContextView(path)),
    [customFetch],
  )

  return (
    <ContextViewMount
      sessionPath={sessionPath}
      fetchTimeline={fetchTimeline}
      fetchHeaders={customFetch === undefined ? app.ContextHeaders : undefined}
      reloadKey={tick}
      family={family}
    />
  )
}
