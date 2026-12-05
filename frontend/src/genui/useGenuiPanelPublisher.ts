import { useEffect, useRef } from "react";
import { collectGenuiPanelPublishes } from "./markdownFence";
import { genuiNeedsWidePanel } from "./panelLayout";
import type { GenuiSpec } from "./vendor/client/spec.ts";

interface UseGenuiPanelPublisherOptions {
  /** 用于实时面板扫描的完整消息文本，不受 MemoMarkdown 稳定段切分影响。 */
  text: string;
  sourceKey: string | undefined;
  sessionKey: string | null | undefined;
  /** 仅在当前回合仍在流式生成时自动展开面板。 */
  autoOpen: boolean;
  publish: (
    sessionKey: string,
    sourceKey: string,
    spec: GenuiSpec,
    options?: { live?: boolean },
  ) => void;
  openPanel: (options?: { wide?: boolean }) => boolean;
}

/**
 * 把 panel:true 围栏投递到会话面板。同一条消息最多自动展开一次；历史重放与
 * 重复导航只更新内容，不反复抢用户正在看的面板。
 */
export function useGenuiPanelPublisher({
  text,
  sourceKey,
  sessionKey,
  autoOpen,
  publish,
  openPanel,
}: UseGenuiPanelPublisherOptions): void {
  const autoOpenedRef = useRef(false);

  useEffect(() => {
    if (sessionKey === null || sessionKey === undefined || sourceKey === undefined) return;
    for (const panel of collectGenuiPanelPublishes(text)) {
      publish(sessionKey, `${sourceKey}#${panel.fenceNo}`, panel.spec, { live: panel.live });
      if (autoOpen && !autoOpenedRef.current && openPanel({ wide: genuiNeedsWidePanel(panel.spec) })) {
        autoOpenedRef.current = true;
      }
    }
  }, [autoOpen, openPanel, publish, sessionKey, sourceKey, text]);
}
