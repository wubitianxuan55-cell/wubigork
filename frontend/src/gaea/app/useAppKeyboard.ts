// useAppKeyboard — 全局快捷键（新建/命令面板/历史/知识库/侧栏/工作台/专注）。
// 单一 keydown effect 按原 deps 数组原样迁自 App.tsx，事件监听/清理不变。
import { useEffect } from "react";
import type { ControllerState } from "../lib/store";
import { escOwner } from "../lib/escLadder";
import { isBoardActive } from "../../lib/boardActive";
import type { BoardId } from "../../boards/manifests";

interface UseAppKeyboardParams {
  /**
   * 本 App 所属板块（办公缺省 "gaea"；文学树传 "wenxue"）。壳层对访问过的板块
   * keepAlive（display:none），document 级监听在别的板块里照样触发：Esc 取消
   * 隐藏板块的回合、Ctrl+N 静默新建会话、Ctrl+B 改看不见的侧栏。非本板块可见
   * 时整段不响应（2026-12-06 审计 FE5-02）。
   */
  boardId?: BoardId;
  state: Pick<ControllerState, "running" | "approval" | "ask">;
  closeTopmost: () => boolean;
  anyOpen: boolean;
  cancel: () => string | undefined;
  workspacePanelOpen: boolean;
  previewFile: string | null;
  toggleFocus: () => void;
  closeFilePreview: () => void;
  newSessionAndReset: () => Promise<void>;
  openHistory: () => Promise<void>;

  toggleSidebar: () => void;
  toggleWorkspacePanel: () => void;
  setPaletteOpen: (open: boolean) => void;
}

export function useAppKeyboard(params: UseAppKeyboardParams) {
  const {
    state, closeTopmost, workspacePanelOpen, previewFile, toggleFocus,
    closeFilePreview, newSessionAndReset, openHistory,
    toggleSidebar, toggleWorkspacePanel, setPaletteOpen, anyOpen, cancel,
  } = params;
  const boardId = params.boardId ?? "gaea";

  // 全局快捷键
  useEffect(() => {
    const onKey = (e: Event) => {
      if (!isBoardActive(boardId)) return;
      const ke = e as globalThis.KeyboardEvent;
      const mod = ke.ctrlKey || ke.metaKey, t = ke.target as HTMLElement;
      const inInput = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable;
      if (ke.key === "Escape") {
        const owner = escOwner({
          modalOpen: state.approval != null || state.ask != null,
          previewOpen: previewFile !== null,
          overlayOpen: anyOpen,
          inInput,
          running: state.running,
          composerEmpty: true,
        });
        if (owner === "preview") {
          ke.preventDefault();
          closeFilePreview();
          return;
        }
        if (owner === "overlay" && closeTopmost()) {
          ke.preventDefault();
          return;
        }
        if (owner === "stop") {
          ke.preventDefault();
          cancel();
          return;
        }
        if (owner === "backtrack") {
          ke.preventDefault();
          return;
        }
        if (owner === "modal" || owner === "warnings" || owner === "questions" || owner === "banner" || owner === "composer") {
          return;
        }
      }
      if (!mod) return;
      if (ke.key === "n" && !state.running) { ke.preventDefault(); void newSessionAndReset(); return; }
      if (ke.key === "k") { ke.preventDefault(); setPaletteOpen(true); return; }
      if (ke.key === "H" && ke.shiftKey) { ke.preventDefault(); void openHistory(); return; }
      if (ke.key === "b") { ke.preventDefault(); toggleSidebar(); return; }
      if (ke.key === "j") { ke.preventDefault(); toggleWorkspacePanel(); return; }
      if (ke.key === "F" && ke.shiftKey) { ke.preventDefault(); toggleFocus(); return; }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setPaletteOpen 为 React dispatch（稳定引用），原 deps 数组语义保留
  }, [state.running, state.approval, state.ask, anyOpen, cancel, closeTopmost, workspacePanelOpen, previewFile, toggleFocus, closeFilePreview, newSessionAndReset, openHistory, toggleSidebar, toggleWorkspacePanel]);
}
