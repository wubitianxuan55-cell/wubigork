import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { Modal } from "antd";
import { WorkspacePane } from "./WorkspacePane";
import { ToastProvider } from "./Toast";
import { resetPaneTabsForTest, usePaneTabsStore } from "../lib/paneTabs";
import {
  registerFileViewer,
  registerWorkspaceTab,
  type WorkspacePanelContext,
} from "../lib/sidebarRegistry";
import type { PreviewResult } from "../lib/types";
import { registerEditorDraft, unregisterEditorDraft } from "../lib/editorDrafts";

const mocks = vi.hoisted(() => ({
  preview: vi.fn(async (rel: string): Promise<PreviewResult> => ({
    path: rel,
    name: rel.split("/").pop() ?? rel,
    ext: "",
    size: 3,
    kind: "text",
    body: `内容 of ${rel}`,
    dataUrl: "",
    error: "",
  })),
}));

vi.mock("../lib/bridge", () => ({
  app: {
    ListDir: vi.fn(async () => []),
    Preview: (rel: string) => mocks.preview(rel),
    WriteFile: vi.fn(async () => {}),
    OpenWorkspacePath: vi.fn(async () => {}),
    RevealWorkspacePath: vi.fn(async () => {}),
    FileSearch: vi.fn(async () => []),
  },
  onEvent: () => () => {},
}));

beforeEach(() => {
  resetPaneTabsForTest();
  mocks.preview.mockClear();
});
afterEach(() => {
  for (const dispose of registryDisposers.splice(0)) dispose();
  resetPaneTabsForTest();
  localStorage.clear();
  vi.restoreAllMocks();
});

const registryDisposers: Array<() => void> = [];

// 最小渲染上下文（本文件只开文件 / Git / 产物之外的页，产物清单留空）
const ctx: WorkspacePanelContext = {
  cwd: "C:/proj",
  sessionDeliverables: [],
  sessionChanges: [],
  freshDeliverablePaths: [],
  onClosePanel: vi.fn(),
  onLocateSource: vi.fn(),
};

const renderPane = () =>
  render(
    <ToastProvider>
      <WorkspacePane context={ctx} />
    </ToastProvider>,
  );

// 2026-12-05 起右栏的文件 / Git 两页与代码类文件页签的正文由官方 dsh-better-sidebar 插件画
// （本文件不拉起宿主：插件栈停在「正在载入」占位）。这里锁的是宿主这一侧的行为：页签归属、
// 分流规则（Office / PDF / 图片归 gaea 的 FilePreview，其中 Office 再挂上游 viewer）、关闭与焦点，插件正文本体在
// betterSidebar/ 下的测试里验。
describe("WorkspacePane pane 工作台（对标 better-sidebar）", () => {
  it("运行时注册的 tab 自动进入欢迎页、＋菜单与内容渲染", async () => {
    registryDisposers.push(registerWorkspaceTab({
      id: "test:probe",
      label: "探针面板",
      icon: ({ size }) => <span data-testid="probe-icon">{size}</span>,
      order: 15,
      defaultEnabled: true,
      description: "运行时插件页",
      keywords: ["probe", "探针"],
      render: () => <div>运行时候选内容</div>,
    }));
    renderPane();

    fireEvent.click(screen.getByRole("button", { name: "打开探针面板" }));
    expect(await screen.findByText("运行时候选内容")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "探针面板" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "新建标签页" })).toBeTruthy();
  });

  it("空态 = 欢迎卡片；点「文件」卡片开视图 tab，正文归官方插件（宿主侧只出占位）", async () => {
    const { container } = renderPane();
    expect(screen.getByText("选择要打开的工作台页面")).toBeTruthy();
    expect(container.querySelector(".workspace-illustration")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "任务" })).toBeNull();

    fireEvent.click(screen.getByText("文件", { exact: true }));
    const fileTab = await screen.findByRole("tab", { name: "文件" });
    expect(fileTab.closest("[data-tab-kind]")?.getAttribute("data-tab-kind")).toBe("view");
    expect(fileTab.closest("[data-view-id]")?.getAttribute("data-view-id")).toBe("files");
    // 页签带插件标记；正文是插件栈（宿主未拉起 → 载入占位），自研文件树与旧上下文条不再渲染
    expect(fileTab.closest("[data-plugin]")).not.toBeNull();
    const stack = document.querySelector<HTMLElement>("[data-workspace-plugin-stack]");
    expect(stack).not.toBeNull();
    expect(stack?.hidden).toBe(false);
    expect(await within(stack!).findByText("正在载入文件面板…")).toBeTruthy();
    expect(container.querySelector(".workspace-view-context")).toBeNull();
    expect(mocks.preview).not.toHaveBeenCalled();
  });

  it("Office 文件由 FilePreview 内的上游 viewer 承接：不回退原生预览，关闭回上一个页签", async () => {
    const store = usePaneTabsStore.getState();
    store.openView("files", "文件");
    store.openFile("交付/报告.docx", "报告.docx");
    renderPane();

    const fileTab = await screen.findByRole("tab", { name: "文件 报告.docx" });
    expect(fileTab.getAttribute("aria-selected")).toBe("true");
    expect(fileTab.closest("[data-plugin]")).toBeNull();
    expect(mocks.preview).not.toHaveBeenCalled();
    expect(await screen.findByText("Office Preview 插件未能载入")).toBeTruthy();
    expect(screen.queryByText("内容 of 交付/报告.docx")).toBeNull();
    // 前台是 gaea 自己的面板：插件栈整栈隐藏
    expect(document.querySelector<HTMLElement>("[data-workspace-plugin-stack]")?.hidden).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "关闭 报告.docx" }));
    await waitFor(() => expect(screen.queryByRole("tab", { name: "文件 报告.docx" })).toBeNull());
    expect(usePaneTabsStore.getState().tabs.map((t) => t.id)).toEqual(["view:files"]);
    expect(usePaneTabsStore.getState().active).toBe("view:files");
  });

  it("运行时文件 viewer 是宿主的显式认领：优先于插件编辑器；注销后该文件回到插件栈", async () => {
    const dispose = registerFileViewer({
      id: "test:probe-viewer",
      exts: ["probe"],
      order: 10,
      render: ({ relPath }) => <div>自定义 viewer：{relPath}</div>,
    });
    registryDisposers.push(dispose);
    usePaneTabsStore.getState().openFile("docs/sample.probe", "sample.probe");
    const { rerender } = renderPane();
    expect(await screen.findByText("自定义 viewer：docs/sample.probe")).toBeTruthy();
    expect(document.querySelector<HTMLElement>("[data-workspace-plugin-stack]")?.hidden).toBe(true);

    dispose();
    rerender(
      <ToastProvider>
        <WorkspacePane context={ctx} />
      </ToastProvider>,
    );
    await waitFor(() =>
      expect(document.querySelector<HTMLElement>("[data-workspace-plugin-stack]")?.hidden).toBe(false),
    );
    expect(screen.queryByText("自定义 viewer：docs/sample.probe")).toBeNull();
  });

  it("关闭有未保存草稿的文件页先确认，取消时保留 tab", async () => {
    const owner = Symbol("dirty");
    registerEditorDraft("交付/报告.docx", owner);
    let confirmConfig: Parameters<typeof Modal.confirm>[0] | null = null;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmConfig = config;
      return { destroy: vi.fn(), update: vi.fn() } as never;
    });
    try {
      usePaneTabsStore.getState().openFile("交付/报告.docx", "报告.docx");
      renderPane();
      await screen.findByRole("tab", { name: "文件 报告.docx" });
      fireEvent.click(screen.getByRole("button", { name: "关闭 报告.docx" }));
      expect(confirmConfig).not.toBeNull();
      expect((confirmConfig as unknown as { title: string }).title).toBe("有未保存的修改");
      expect(screen.getByRole("tab", { name: "文件 报告.docx" })).toBeTruthy();
    } finally {
      unregisterEditorDraft("交付/报告.docx", owner);
    }
  });

  it("页签使用 roving focus，方向键/End 切换且关闭钮不与 tab 嵌套", async () => {
    const store = usePaneTabsStore.getState();
    store.openView("git", "Git");
    store.openView("ui", "交互面板");
    store.activate("view:git");
    renderPane();

    const first = screen.getByRole("tab", { name: "Git" });
    const second = screen.getByRole("tab", { name: "交互面板" });
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(-1);
    expect(first.querySelector("button")).toBeNull();
    const tablist = screen.getByRole("tablist", { name: "工作台标签页" });
    expect(within(tablist).queryByRole("button", { name: "新建标签页" })).toBeNull();
    expect(screen.getByRole("button", { name: "新建标签页" })).toBeTruthy();

    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(second.getAttribute("aria-selected")).toBe("true"));
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(second, { key: "End" });
    expect(second.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(second);
  });

  it("分栏把当前页移入右格，两格各自渲染并可合并", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, width: 900, height: 600,
      top: 0, right: 900, bottom: 600, left: 0,
      toJSON: () => ({}),
    } as DOMRect);
    registryDisposers.push(registerWorkspaceTab({
      id: "test:split-left",
      label: "左格探针",
      icon: () => <span />,
      order: 20,
      defaultEnabled: true,
      description: "左格",
      keywords: [],
      render: () => <div>左格正文</div>,
    }));
    registryDisposers.push(registerWorkspaceTab({
      id: "test:split-right",
      label: "右格探针",
      icon: () => <span />,
      order: 21,
      defaultEnabled: true,
      description: "右格",
      keywords: [],
      render: () => <div>右格正文</div>,
    }));
    const store = usePaneTabsStore.getState();
    store.openView("test:split-left", "左格探针");
    usePaneTabsStore.getState().openView("test:split-right", "右格探针");
    usePaneTabsStore.getState().activate("view:test:split-left");
    renderPane();

    fireEvent.click(await screen.findByRole("button", { name: "分栏" }));
    await waitFor(() => expect(document.querySelectorAll("[data-workspace-pane]")).toHaveLength(2));
    expect(await screen.findByText("左格正文")).toBeTruthy();
    expect(await screen.findByText("右格正文")).toBeTruthy();
    const state = usePaneTabsStore.getState();
    expect(state.tabs.map((tab) => tab.id)).toEqual(["view:test:split-right"]);
    expect(state.splitTabs.map((tab) => tab.id)).toEqual(["view:test:split-left"]);
    fireEvent.keyDown(screen.getByRole("separator", { name: "调整分栏宽度" }), { key: "ArrowRight" });
    expect(usePaneTabsStore.getState().splitRatio).toBeCloseTo(0.53);

    fireEvent.click(screen.getByRole("button", { name: "合并分栏" }));
    await waitFor(() => expect(usePaneTabsStore.getState().splitOpen).toBe(false));
    expect(document.querySelectorAll("[data-workspace-pane]")).toHaveLength(1);
  });

  it("全屏按钮更新工作台模式并提供退出状态", () => {
    usePaneTabsStore.getState().openView("ui", "交互面板");
    renderPane();
    fireEvent.click(screen.getByRole("button", { name: "全屏" }));
    expect(usePaneTabsStore.getState().fullscreen).toBe(true);
    const exit = screen.getByRole("button", { name: "退出全屏" });
    expect(exit.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(exit);
    expect(usePaneTabsStore.getState().fullscreen).toBe(false);
  });
});
