// Fleet tab: the vendored upstream fleet view over gaea's agent family. Same plumbing
// as the context tab (live network poll, event-driven reload, language).
import { useEffect, useState, type ReactElement } from 'react'
import type { AgentNetwork } from '../lib/types'
import { useI18n } from '../lib/i18n'
import { useAppStore } from '../../stores/appStore'
import { useLiveReload } from '../hooks/useLiveReload'
import { subscribeAgentNetwork } from '../lib/agentNetworkStore'
import { hasRunningAgent } from '../contextui/mount/useContextSession'
import { FleetMount } from '../contextui/mount/FleetMount'
import { useOfficeContextSource } from './contextSource'

export interface FleetSwitchProps {
  sessionPath?: string
  /** 主回合是否在跑（编队随主回合的事件一起刷新）。 */
  running?: boolean
  /** 点开某个子代理 → 它的上下文（App 的居中弹层）。 */
  onViewSubagentContext?: (ref: string) => void
}

export function FleetSwitch(props: FleetSwitchProps): ReactElement {
  const { locale } = useI18n()
  const dark = useAppStore((state) => state.darkMode)
  const [tick, setTick] = useState(0)
  const [network, setNetwork] = useState<AgentNetwork | null>(null)
  const sessionPath = props.sessionPath ?? ''
  const source = useOfficeContextSource({ sessionPath, onViewSubagentContext: props.onViewSubagentContext })
  useLiveReload(props.running === true || hasRunningAgent(network), () => setTick((n) => n + 1))
  useEffect(() => subscribeAgentNetwork(setNetwork, { path: sessionPath, live: true }), [sessionPath])
  return <FleetMount sessionPath={sessionPath} source={source} reloadKey={tick} network={network} locale={locale} dark={dark} />
}
