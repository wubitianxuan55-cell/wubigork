import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetPaneTabsForTest, usePaneTabsStore } from "../lib/paneTabs";
import { usePreviewStore } from "../lib/store";
import { openGenuiPanel } from "../lib/genuiHost";
import { usePreviewPanel } from "./usePreviewPanel";

describe("usePreviewPanel 主区文本预览分流", () => {
  beforeEach(() => {
    resetPaneTabsForTest();
    usePreviewStore.setState({ previewFile: null, previewList: [], previewIndex: -1 });
  });

  it("通用代码文件从主区预览定向到右栏官方编辑器", async () => {
    const { result } = renderHook(() => usePreviewPanel({
      effectiveSidebarWidth: 260,
      setRightTab: vi.fn(),
      handleWorkspacePreviewModeChange: vi.fn(),
      handleAutoWidenWorkspace: vi.fn(),
    }));

    act(() => {
      usePreviewStore.getState().openFilePreview("src/main.ts");
    });

    await waitFor(() => {
      expect(usePreviewStore.getState().previewFile).toBeNull();
      expect(usePaneTabsStore.getState().tabs).toContainEqual(expect.objectContaining({
        kind: "file",
        path: "src/main.ts",
      }));
    });
    expect(result.current.workspacePanelOpen).toBe(true);
  });

  it("Markdown 专用阅读面仍留在主区预览", async () => {
    renderHook(() => usePreviewPanel({
      effectiveSidebarWidth: 260,
      setRightTab: vi.fn(),
      handleWorkspacePreviewModeChange: vi.fn(),
      handleAutoWidenWorkspace: vi.fn(),
    }));

    act(() => {
      usePreviewStore.getState().openFilePreview("docs/guide.md");
    });

    expect(usePreviewStore.getState().previewFile).toBe("docs/guide.md");
    expect(usePaneTabsStore.getState().tabs).toEqual([]);
  });

  it("GenUI 投递会展开右栏并聚焦交互面板", () => {
    const widen = vi.fn();
    const { result } = renderHook(() => usePreviewPanel({
      effectiveSidebarWidth: 260,
      setRightTab: vi.fn(),
      handleWorkspacePreviewModeChange: vi.fn(),
      handleAutoWidenWorkspace: widen,
    }));

    act(() => {
      expect(openGenuiPanel({ wide: true })).toBe(true);
    });

    expect(widen).toHaveBeenCalledTimes(1);
    expect(result.current.workspacePanelOpen).toBe(true);
    expect(usePaneTabsStore.getState().tabs).toEqual([
      expect.objectContaining({
        id: "view:ui",
        kind: "view",
        viewId: "ui",
        title: "交互面板",
      }),
    ]);
  });
});
