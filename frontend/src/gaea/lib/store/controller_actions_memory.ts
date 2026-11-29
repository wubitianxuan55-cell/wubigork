// controller_actions_memory.ts — 桥接错误三助手（logBridgeError/errText/failWrite；
// 批 36 FE3-11 hook 分域首刀，自 controller.ts 原位搬移）。文件名沿用，导入路径不变。
//
// useMemoryActions（fetchMemory/remember/forget/saveDoc/updateFact/changeFactType/
// clearFactBase/promoteFactBase）随旧记忆体系退役（2026-11-29 记忆体系从零重建）：
// 长期记忆由办公面板经 app.Memory* 直取直存，写入后后端排一条尾部提示给引擎，
// 不再经会话 store；会话事实库（FactBase*）整体删除。useStore/ensureEventsBound/
// useController 主体见 controller.ts。
import { app } from "../bridge";
import type { Action } from "./controller_state";

// 避免掩盖业务错误。T6-1.2 去静默 catch：错误必须可见。
export function logBridgeError(where: string, err: unknown): void {
  const e = (err ?? {}) as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "BridgeError";
  const message = typeof e.message === "string" ? e.message : String(err);
  const lfe = app.LogFrontendError;
  if (typeof lfe !== "function") return;
  void Promise.resolve(lfe(`[${code}] ${where}: ${message}`)).catch(() => {});
}

// errText 提取用户可读的错误信息（BridgeError/Error/其他值统一字符串化）。
export function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? "未知错误");
}

// failWrite 写路径失败出口（T7-4）：bridge 层 invoke 已把错误记录到 gaea.log，
// 这里再补一条用户可见的 warn notice，保证写/提交/审批失败绝不静默、用户可重试。
export function failWrite(dispatch: (a: Action) => void, what: string, err: unknown): void {
  logBridgeError(what, err);
  dispatch({ type: "event", e: { kind: "notice", level: "warn", text: `${what}失败：${errText(err)}，请重试` } });
}
