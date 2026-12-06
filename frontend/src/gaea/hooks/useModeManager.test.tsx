import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useModeManager } from "./useModeManager";

// 2026-12-06 审计 FE5-01：权限条的显示值只来自引擎（store 的 meta.permLevel）。
// 修前是本地 useState、先翻转再吞错：回合中切级被拒，界面显示新级别而引擎按旧
// 级别继续跑；新建会话、恢复存档后引擎级别变了，界面不跟。
describe("useModeManager 权限条读引擎实况（FE5-01）", () => {
  it("切换只是转交引擎，不本地翻转；引擎实况变了才跟着变", () => {
    const setEngine = vi.fn();
    const { result, rerender } = renderHook(
      ({ level }: { level?: string }) => useModeManager(setEngine, async () => {}, level),
      { initialProps: { level: "ask" } },
    );
    expect(result.current.permLevel).toBe("ask");

    result.current.setPermLevel("yolo");
    expect(setEngine).toHaveBeenCalledWith("yolo");
    expect(result.current.permLevel).toBe("ask"); // 引擎还没确认，界面不翻

    rerender({ level: "yolo" });
    expect(result.current.permLevel).toBe("yolo");
  });

  it("引擎值缺失或未知时回落 ask", () => {
    const { result, rerender } = renderHook(
      ({ level }: { level?: string }) => useModeManager(() => {}, async () => {}, level),
      { initialProps: { level: undefined as string | undefined } },
    );
    expect(result.current.permLevel).toBe("ask");
    rerender({ level: "weird" });
    expect(result.current.permLevel).toBe("ask");
    rerender({ level: "auto" });
    expect(result.current.permLevel).toBe("auto");
  });
});
