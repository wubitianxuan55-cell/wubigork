// Office context tab: the vendored dsh-context view, wired to gaea data. Owns the
// gaea plumbing: the live agent-network poll (the vendored view reads membership,
// per-member projections and running state from the sessions face), the event-driven
// reload tick, and the app language the upstream dictionary follows.
import { useEffect, useState, type ReactElement } from 'react'
import type { AgentNetwork } from '../lib/types'
import type { ContextTimeline } from '../lib/types/context'
import { useI18n } from '../lib/i18n'
import { useAppStore } from '../../stores/appStore'
import { useLiveReload } from '../hooks/useLiveReload'
import { subscribeAgentNetwork } from '../lib/agentNetworkStore'
import { hasRunningAgent } from '../contextui/mount/useContextSession'
import { ContextViewMount } from '../contextui/mount/ContextViewMount'
import { useOfficeContextSource } from './contextSource'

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
  const source = useOfficeContextSource({
    sessionPath,
    onViewSubagentContext: props.onViewSubagentContext,
    fetchTimelineOverride: props.fetchTimeline,
  })
  // 忙碌 = 主回合在跑，或有子代理在跑：后台子代理跑完的那一下也要刷新，
  // 否则画面停在它还在跑的时候。
  useLiveReload(props.running || hasRunningAgent(network), () => setTick((n) => n + 1))
  // 挂载期间驱动智能体网络的 5 秒轮询（页面不可见时轮询器自己跳过）；卸载即停。
  useEffect(() => subscribeAgentNetwork(setNetwork, { path: sessionPath, live: true }), [sessionPath])
  return <ContextViewMount sessionPath={sessionPath} source={source} host={props.host} reloadKey={tick} network={network} locale={locale} dark={dark} />
}
