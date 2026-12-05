// 注册表测试（v4.23 A0 框架先行）：完整性 + 每项可经 render 挂载。
// 面板组件本体在各自测试文件已有覆盖，这里只验证「经注册表渲染」接线成立。
// 2026-12-05：文件 / Git 两页正文归官方 better-sidebar 插件（render 返回 null），产物页保留。
import { afterEach, describe, expect, it } from "vitest";
import { Fragment } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { LocaleProvider } from "./i18n";
import {
  SIDEBAR_REGISTRY,
  getWorkspaceRegistration,
  getWorkspaceRegistrations,
  registerFileViewer,
  registerWorkspaceTab,
  type WorkspacePanelContext,
} from "./sidebarRegistry";
import { WORKSPACE_TABS, WORKSPACE_TAB_IDS } from "./workspaceTabs";
import { resetPaneTabsForTest, usePaneTabsStore } from "./paneTabs";
import { useCadOpenBus } from "./cadOpen";
import { usePaneEnabledStore } from "./paneEnabled";
import { ToastProvider } from "../components/Toast";

const ctx: WorkspacePanelContext = {
  sessionDeliverables: [],
  sessionChanges: [],
  onClosePanel: () => {},
  onLocateSource: () => {},
};

describe("sidebarRegistry 注册表完整性（蒸馏 dsh-better-sidebar registerTab 形状）", () => {
  it("全部内置面板注册且与清单 id 一一对应（v4.28 起含浏览器观察窗）", () => {
    expect(SIDEBAR_REGISTRY).toHaveLength(WORKSPACE_TAB_IDS.length);
    const ids = SIDEBAR_REGISTRY.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...WORKSPACE_TAB_IDS].sort());
    // v4.27 已删除的资料/成本库不在注册表
    expect(SIDEBAR_REGISTRY.some((r) => (r.id as string) === "materials" || (r.id as string) === "cost")).toBe(false);
    // v4.28 A2：浏览器观察窗注册项（渲染接线 + 元数据同源）
    const browser = SIDEBAR_REGISTRY.find((r) => r.id === "browser");
    expect(browser).toBeTruthy();
    expect(browser!.label).toBe("浏览器");
    expect(browser!.defaultEnabled).toBe(true);
    expect(typeof browser!.render).toBe("function");
    // GenUI 会话面板（panel:true 投递目标）
    const ui = SIDEBAR_REGISTRY.find((r) => r.id === "ui");
    expect(ui).toBeTruthy();
    expect(ui!.label).toBe("交互面板");
    expect(typeof ui!.render).toBe("function");
    const context = SIDEBAR_REGISTRY.find((r) => r.id === "context");
    expect(context).toBeTruthy();
    expect(context!.label).toBe("上下文");
    expect(context!.defaultEnabled).toBe(true);
    expect(typeof context!.render).toBe("function");
    // 2026-11-14 CAD 图纸/进度计划回归右栏（ToolSheet 承载退役）
    const cad = SIDEBAR_REGISTRY.find((r) => r.id === "cad");
    expect(cad).toBeTruthy();
    expect(cad!.label).toBe("CAD 图纸");
    expect(cad!.defaultEnabled).toBe(false);
    expect(typeof cad!.render).toBe("function");
    // 2026-12-05 进度计划页删除（改走完整工作台页）
    expect(SIDEBAR_REGISTRY.some((r) => (r.id as string) === "schedule")).toBe(false);
  });

  it("文件 / Git 两页：入口登记保留，正文不归注册表画（官方插件在 WorkspacePane 里接管）", () => {
    const { container } = render(
      <>{getWorkspaceRegistration("files")!.render(ctx)}{getWorkspaceRegistration("git")!.render(ctx)}</>,
    );
    expect(container.children.length).toBe(0);
  });

  it("元数据复用清单（单一数据源）：label/icon/keywords/defaultEnabled 同源", () => {
    for (const entry of SIDEBAR_REGISTRY) {
      expect(entry.label.trim().length).toBeGreaterThan(0);
      expect(entry.icon).toBeTypeOf("function");
      expect(entry.keywords.length).toBeGreaterThan(0);
      // v4.23 行为基线：面板默认启用；例外=cad/drawio 可选卡（「可选使用」
      // 红线，defaultEnabled:false，经管理开关/＋下拉/文件打开链启用）。
      expect(entry.defaultEnabled).toBe(entry.id === "cad" || entry.id === "drawio" ? false : true);
      const def = WORKSPACE_TABS.find((t) => t.id === entry.id);
      expect(def).toBeTruthy();
    }
  });

  it("顺序与清单声明顺序一致（顺序即展示序）", () => {
    expect(SIDEBAR_REGISTRY.map((r) => r.id)).toEqual(WORKSPACE_TABS.map((t) => t.id));
    expect(SIDEBAR_REGISTRY.map((r) => r.order)).toEqual(
      SIDEBAR_REGISTRY.map((_, index) => index * 10),
    );
  });

  it("getWorkspaceRegistration 按 id 命中", () => {
    for (const entry of SIDEBAR_REGISTRY) {
      expect(getWorkspaceRegistration(entry.id)?.id).toBe(entry.id);
    }
  });
});

describe("sidebarRegistry 运行时注册服务", () => {
  const disposers: Array<() => void> = [];
  afterEach(() => {
    for (const dispose of disposers.splice(0)) dispose();
  });

  const probe = {
    id: "test:probe",
    label: "探针面板",
    icon: SIDEBAR_REGISTRY[0]!.icon,
    order: 15,
    defaultEnabled: true,
    description: "运行时注册测试",
    keywords: ["probe", "探针"],
    render: () => <div>probe</div>,
  } as const;

  it("动态注册进入稳定排序快照，disposer 幂等注销", () => {
    const dispose = registerWorkspaceTab(probe);
    disposers.push(dispose);
    expect(getWorkspaceRegistration("test:probe")?.label).toBe("探针面板");
    expect(getWorkspaceRegistrations().map((entry) => entry.id)).toContain("test:probe");

    dispose();
    dispose();
    expect(getWorkspaceRegistration("test:probe")).toBeUndefined();
  });

  it("拒绝无命名空间/重复 id；未知注册项不再回落首项", () => {
    expect(() => registerWorkspaceTab({ ...probe, id: "probe" })).toThrow(/命名空间/);
    const dispose = registerWorkspaceTab(probe);
    disposers.push(dispose);
    expect(() => registerWorkspaceTab(probe)).toThrow(/已注册/);
    expect(getWorkspaceRegistration("plugin:missing")).toBeUndefined();
  });

  it("文件 viewer 按扩展名注册并注销", () => {
    const dispose = registerFileViewer({
      id: "test:viewer",
      exts: [".PROBE"],
      order: 10,
      render: ({ relPath }) => <div>{relPath}</div>,
    });
    disposers.push(dispose);
    expect(getWorkspaceRegistration("test:probe")).toBeUndefined();
    // viewer 单独账本，不污染 tab 注册表
    expect(getWorkspaceRegistrations().some((entry) => entry.id === "test:viewer")).toBe(false);
    dispose();
    const disposeAgain = registerFileViewer({
      id: "test:viewer",
      exts: ["probe"],
      order: 10,
      render: () => null,
    });
    disposers.push(disposeAgain);
    expect(() => registerFileViewer({
      id: "test:viewer",
      exts: ["probe"],
      order: 10,
      render: () => null,
    })).toThrow(/已注册/);
  });
});

describe("sidebarRegistry 渲染接线（右栏经注册表渲染，面板组件本体零改动）", () => {
  it("每个注册项的 render 均可调用；自画的面板挂载产出内容，插件接管的页产出空", () => {
    // 面板组件接了 useT（i18n 批），裸渲染会抛——包 Provider 并钉 zh
    localStorage.setItem("gaea-lang", "zh");
    const pluginBodied = new Set(["files", "git"]);
    const { container } = render(
      <LocaleProvider><>{SIDEBAR_REGISTRY.map((entry) => <Fragment key={entry.id}>{entry.render(ctx)}</Fragment>)}</></LocaleProvider>,
    );
    expect(container.children.length).toBe(SIDEBAR_REGISTRY.filter((entry) => !pluginBodied.has(entry.id)).length);
  });
});

describe("sidebarRegistry 产物行打开接线（better-sidebar pane 文件 tab）", () => {
  it("点击产物行 → 新增/激活 pane 文件 tab，不回落大预览回调", async () => {
    localStorage.setItem("gaea-lang", "zh");
    resetPaneTabsForTest();
    const deliverCtx: WorkspacePanelContext = {
      ...ctx,
      cwd: "/mock",
      sessionDeliverables: [{ path: "docs/竞品调研报告.md", sourceId: "a1", turn: 1, versions: 2 }],
    };
    render(
      <LocaleProvider>
        <ToastProvider>
          {getWorkspaceRegistration("deliverables")!.render(deliverCtx)}
        </ToastProvider>
      </LocaleProvider>,
    );

    // 会话产物列表与权威登记均渲染同名行（mock 登记表含同路径），任一行为
    // 同一 open 注入 → pane 文件 tab；取第一个即可。
    const row = screen.getAllByRole("button", { name: /竞品调研报告\.md/ })[0];
    fireEvent.click(row);

    const { tabs, active } = usePaneTabsStore.getState();
    expect(tabs.some((t) => t.kind === "file" && t.path === "docs/竞品调研报告.md")).toBe(true);
    expect(active).toBe("file:docs/竞品调研报告.md");
  });

  it("变更行「打开文件预览」→ 同样开 pane 文件 tab", async () => {
    localStorage.setItem("gaea-lang", "zh");
    resetPaneTabsForTest();
    const deliverCtx: WorkspacePanelContext = {
      ...ctx,
      cwd: "/mock",
      sessionChanges: [{ path: "/mock/docs/成本测算.xlsx", count: 1, lastTouched: 5 }],
    };
    render(
      <LocaleProvider>
        <ToastProvider>
          {getWorkspaceRegistration("deliverables")!.render(deliverCtx)}
        </ToastProvider>
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByLabelText(/展开 .*成本测算\.xlsx 的改动 diff/));
    fireEvent.click(screen.getByTitle("打开文件预览"));

    const { tabs, active } = usePaneTabsStore.getState();
    expect(tabs.some((t) => t.kind === "file" && t.path === "/mock/docs/成本测算.xlsx")).toBe(true);
    expect(active).toBe("file:/mock/docs/成本测算.xlsx");
  });

  it("产物行为 dwg 图纸 → 统一路由右栏 CAD 面板（不开坏预览文件 tab；2026-11-14）", async () => {
    localStorage.setItem("gaea-lang", "zh");
    resetPaneTabsForTest();
    useCadOpenBus.setState({ request: null });
    usePaneEnabledStore.getState().setEnabled("cad", false);
    const deliverCtx: WorkspacePanelContext = {
      ...ctx,
      cwd: "/mock",
      sessionDeliverables: [{ path: "prod/结构平面图.dwg", sourceId: "c1", turn: 2, versions: 1 }],
    };
    render(
      <LocaleProvider>
        <ToastProvider>
          {getWorkspaceRegistration("deliverables")!.render(deliverCtx)}
        </ToastProvider>
      </LocaleProvider>,
    );

    const row = screen.getAllByRole("button", { name: /结构平面图\.dwg/ })[0];
    fireEvent.click(row);

    const { tabs, active } = usePaneTabsStore.getState();
    // 不开文件 tab，开 cad 视图 tab 且可选卡自动启用
    expect(tabs.some((t) => t.kind === "file" && t.path === "prod/结构平面图.dwg")).toBe(false);
    const cadTab = tabs.find((t) => t.kind === "view" && t.viewId === "cad");
    expect(cadTab).toBeTruthy();
    expect(active).toBe(cadTab!.id);
    expect(usePaneEnabledStore.getState().enabled.cad).toBe(true);
    // 请求总线投递（CadPanel 挂载后按 nonce 消费装载）
    expect(useCadOpenBus.getState().request?.path).toBe("prod/结构平面图.dwg");
  });
});
