// 图文板块的「编队」页：与办公板块同一个上游编队视图、同一个挂载点，数据取图文
// 自己的智能体网络 / 家族事件 / 子代理台账。图文此前没有这一页——用户令
// 「文学板块补上编队页和子代理，后续可以使用」。
import { useEffect, useState, type ReactElement } from "react";
import type { AgentNetwork } from "../lib/types";
import { useI18n } from "../lib/i18n";
import { useAppStore } from "../../stores/appStore";
import { useLiveReload } from "../hooks/useLiveReload";
import { subscribeAgentNetwork } from "../lib/agentNetworkStore";
import { hasRunningAgent } from "../../gaea/contextui/mount/useContextSession";
import { FleetMount } from "../../gaea/contextui/mount/FleetMount";
import { useWenxueContextSource } from "./contextSource";

export interface FleetSwitchProps {
  sessionPath?: string;
  /** 主回合是否在跑（编队随主回合的事件一起刷新）。 */
  running?: boolean;
  /** 点开某个子代理 → 它的上下文（App 的居中弹层）。 */
  onViewSubagentContext?: (ref: string) => void;
}

export function FleetSwitch(props: FleetSwitchProps): ReactElement {
  const { locale } = useI18n();
  const dark = useAppStore((state) => state.darkMode);
  const [tick, setTick] = useState(0);
  const [network, setNetwork] = useState<AgentNetwork | null>(null);
  const sessionPath = props.sessionPath ?? "";
  const source = useWenxueContextSource({ sessionPath, onViewSubagentContext: props.onViewSubagentContext });
  useLiveReload(props.running === true || hasRunningAgent(network), () => setTick((n) => n + 1));
  // 挂载期间驱动智能体网络的 5 秒轮询；卸载即停。
  useEffect(() => subscribeAgentNetwork(setNetwork, { path: sessionPath, live: true }), [sessionPath]);
  return <FleetMount sessionPath={sessionPath} source={source} reloadKey={tick} network={network} locale={locale} dark={dark} />;
}
