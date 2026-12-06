// 权限管理 hook — V10.19: 统一 ask/auto/yolo 三级权限
// 主题统一：跟随主应用（老栈）darkMode，gaea 不再维护独立主题。
import { useState, useCallback, useMemo } from "react";
import type { PermLevel } from "../lib/types";
import { app } from "../lib/bridge";

const THINK_TEMPS: Record<string, number> = { fast: 0.1, normal: 0.3, deep: 0.7 };

function toPermLevel(raw: string | undefined): PermLevel {
  return raw === "auto" || raw === "yolo" ? raw : "ask";
}

export function useModeManager(
  // 引擎侧切换（store 的 setPermLevel：引擎接受后才重拉 meta，失败可见化）
  setEnginePermLevel: (level: PermLevel) => void,
  setModel: (name: string) => Promise<void>,
  // 引擎实况（store 的 meta.permLevel）：权限条只读它。
  // 2026-12-06 审计 FE5-01：此前是本地 useState、先翻转再吞错，从不回读——回合中
  // 切级被拒、新建会话复位为 ask、恢复存档按快照设级，三种情况界面都与引擎脱节。
  enginePermLevel?: string,
) {
  const permLevel = useMemo(() => toPermLevel(enginePermLevel), [enginePermLevel]);
  const [thinkLevel, setThinkLevel] = useState<"fast" | "normal" | "deep">("normal");
  const [switchingModel, setSwitchingModel] = useState(false);

  const setPermLevel = useCallback((level: PermLevel) => { setEnginePermLevel(level); }, [setEnginePermLevel]);

  const handleThinkLevelChange = useCallback(async (level: string) => {
    setThinkLevel(level as "fast" | "normal" | "deep");
    const temp = THINK_TEMPS[level] ?? 0.3;
    try {
      const settings = await app.Settings();
      app.SetAgentParams(temp, settings.agent.maxSteps, settings.agent.systemPrompt).catch(() => {});
    } catch {
      app.SetAgentParams(temp, 0, "").catch(() => {});
    }
  }, []);

  const switchModel = useCallback(
    async (name: string) => {
      setSwitchingModel(true);
      await setModel(name);
      setSwitchingModel(false);
    },
    [setModel],
  );

  return {
    permLevel, setPermLevel, thinkLevel, switchingModel, handleThinkLevelChange, switchModel,
  };
}
