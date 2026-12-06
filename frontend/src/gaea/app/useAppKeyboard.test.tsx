import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useAppKeyboard } from "./useAppKeyboard";
import { initialState } from "../lib/store";
import { notifyBoardActive, resetBoardActive } from "../../lib/boardActive";

function pressEscape() {
  act(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

function params(overrides: Partial<Parameters<typeof useAppKeyboard>[0]> = {}) {
  return {
    state: initialState,
    closeTopmost: vi.fn(() => true),
    anyOpen: false,
    cancel: vi.fn(() => undefined),
    workspacePanelOpen: false,
    previewFile: null,
    toggleFocus: vi.fn(),
    closeFilePreview: vi.fn(),
    newSessionAndReset: vi.fn(async () => {}),
    openHistory: vi.fn(async () => {}),
    toggleSidebar: vi.fn(),
    toggleWorkspacePanel: vi.fn(),
    setPaletteOpen: vi.fn(),
    ...overrides,
  };
}

describe("useAppKeyboard Esc ladder", () => {
  it("idle outside input enters the guarded backtrack point without stopping", () => {
    const p = params();
    renderHook(() => useAppKeyboard(p));
    pressEscape();
    expect(p.cancel).not.toHaveBeenCalled();
    cleanup();
  });

  it("running outside input stops the active turn", () => {
    const p = params({ state: { ...initialState, running: true } });
    renderHook(() => useAppKeyboard(p));
    pressEscape();
    expect(p.cancel).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it("overlay closes before turn stop", () => {
    const p = params({ anyOpen: true, state: { ...initialState, running: true } });
    renderHook(() => useAppKeyboard(p));
    pressEscape();
    expect(p.closeTopmost).toHaveBeenCalledTimes(1);
    expect(p.cancel).not.toHaveBeenCalled();
    cleanup();
  });

  it("approval modal owns Esc; global handler does not double-close", () => {
    const p = params({
      anyOpen: true,
      state: {
        ...initialState,
        running: true,
        approval: { id: "a1", tool: "bash", subject: "rm" },
      },
    });
    renderHook(() => useAppKeyboard(p));
    pressEscape();
    expect(p.closeTopmost).not.toHaveBeenCalled();
    expect(p.cancel).not.toHaveBeenCalled();
    cleanup();
  });
});

// 2026-12-06 审计 FE5-02：壳层对访问过的板块 keepAlive（display:none），document
// 级监听在别的板块里照样触发——Esc 取消隐藏板块的回合、Ctrl+N 静默新建会话。
function press(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, ...init }));
  });
}

describe("useAppKeyboard keepAlive 隐藏态门控（FE5-02）", () => {
  afterEach(() => resetBoardActive());

  it("别的板块可见时：Esc 不取消隐藏板块的回合，Ctrl+N / Ctrl+K 也不响应", () => {
    notifyBoardActive("chat");
    const p = params({ state: { ...initialState, running: true } });
    renderHook(() => useAppKeyboard(p));
    pressEscape();
    press("n");
    press("k");
    expect(p.cancel).not.toHaveBeenCalled();
    expect(p.newSessionAndReset).not.toHaveBeenCalled();
    expect(p.setPaletteOpen).not.toHaveBeenCalled();
    cleanup();
  });

  it("切回本板块后恢复响应", () => {
    notifyBoardActive("chat");
    const p = params({ state: { ...initialState, running: true } });
    renderHook(() => useAppKeyboard(p));
    notifyBoardActive("gaea");
    pressEscape();
    expect(p.cancel).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it("文学树传 boardId=wenxue：只在文学板块可见时响应", () => {
    notifyBoardActive("wenxue");
    const running = { ...initialState, running: true };
    const office = params({ state: running });
    const lit = params({ state: running, boardId: "wenxue" });
    renderHook(() => useAppKeyboard(office));
    renderHook(() => useAppKeyboard(lit));
    pressEscape();
    expect(office.cancel).not.toHaveBeenCalled();
    expect(lit.cancel).toHaveBeenCalledTimes(1);
    cleanup();
  });
});
