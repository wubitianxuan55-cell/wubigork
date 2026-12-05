// Wenxue board counterpart: same vendored view, wenxue plumbing (live network poll,
// event-driven reload, app language).
import { useEffect, useState, type ReactElement } from 'react'
import type { AgentNetwork } from '../lib/types'
import type { ContextTimeline } from '../lib/types/context'
import { useI18n } from '../lib/i18n'
import { useAppStore } from '../../stores/appStore'
import { useLiveReload } from '../hooks/useLiveReload'
import { subscribeAgentNetwork } from '../lib/agentNetworkStore'
import { hasRunningAgent } from '../../gaea/contextui/mount/useContextSession'
import { ContextViewMount } from '../../gaea/contextui/mount/ContextViewMount'
import { useWenxueContextSource } from './contextSource'

export interface ContextViewSwitchProps {
  running: boolean
  sessionPath?: string
  /** Right-side pane uses dsh-context's compact sidebar seat. */
  host?: 'sidebar'
  /** 点开某个子代理的上下文（App 的居中弹层）。 */
  onViewSubagentContext?: (ref: string) => void
  /** 弹层里看某个子代理：时间线取数换成它的。 */
  fetchTimeline?: () => Promise<ContextTimeline>
}

export function ContextViewSwitch(props: ContextViewSwitchProps): ReactElement {
  const { locale } = useI18n()
  const dark = useAppStore((state) => state.darkMode)
  const [tick, setTick] = useState(0)
  const [network, setNetwork] = useState<AgentNetwork | null>(null)
  const sessionPath = props.sessionPath ?? ''
  const source = useWenxueContextSource({
    sessionPath,
    onViewSubagentContext: props.onViewSubagentContext,
    fetchTimelineOverride: props.fetchTimeline,
  })
  // 忙碌 = 主回合在跑，或有子代理在跑：后台子代理跑完的那一下也要刷新。
  useLiveReload(props.running || hasRunningAgent(network), () => setTick((n) => n + 1))
  useEffect(() => subscribeAgentNetwork(setNetwork, { path: sessionPath, live: true }), [sessionPath])
  return <ContextViewMount sessionPath={sessionPath} source={source} host={props.host} reloadKey={tick} network={network} locale={locale} dark={dark} />
}
