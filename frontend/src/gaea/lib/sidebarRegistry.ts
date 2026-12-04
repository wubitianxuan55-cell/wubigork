// 工作台面板注册表（v4.23 A0「框架先行」，蒸馏 dsh-better-sidebar registerTab 服务化理念）。
//
// Why: 右侧面板此前「元数据（lib/workspaceTabs 清单）」与「渲染接线（App.tsx
// 渲染分支）」分居两处，面板框架与 tab 内容未解耦——新增面板要同步改清单与
// App 分支，未来扩展 tab（A2 浏览器观察窗 / A3 编辑器 tab）没有平等挂载点。
// 本文件把全部内置面板以统一形状登记（元数据复用清单 + render 接线），App
// 右栏与命令面板一律经注册表派生：内置 tab 与未来扩展能力对等（gaea 无插件
// 系统，先做代码级注册点，为板块 Manifest 化留缝）。
//
// How to apply: 新增面板 → lib/workspaceTabs.ts 对应组追加清单项（含
// defaultEnabled），再在本文件 RENDERERS 补一条 render 接线；按钮条 / 设置
// 卡片 / 命令面板零改动。面板组件本体不感知注册表（学 better-sidebar：框架
// 与 tab 内容解耦）。用 createElement 而非 JSX：注册表是 .ts 数据模块。

import { Suspense, createElement, lazy, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { PreviewResult } from "./types";
import { DeliverablesPanel, type SessionDeliverable } from "../components/DeliverablesPanel";
import { ChangesPanel } from "../components/ChangesPanel";
import { GitPanel } from "../components/GitPanel";
import { BrowserPanel } from "../components/BrowserPanel";
import { MergedPanel } from "../components/MergedPanel";
import { ExplorerView } from "../components/ExplorerView";
import { usePaneTabsStore } from "./paneTabs";
import { isCadFilePath, openCadPaneFile } from "./cadOpen";
import { GenuiPanel } from "../components/GenuiPanel";

// 2026-11-14 CAD/进度计划回归右栏一级 Tab（退役 ToolSheet 承载）：保持既有
// React.lazy 代码切分——注册表经 lazy 引用面板组件，激活对应视图 tab 才拉 chunk。
const LazyCadPanel = lazy(() => import("../components/cad/CadPanel").then((m) => ({ default: m.CadPanel })));
const LazyDrawioPanel = lazy(() => import("../components/drawio/DrawioPanel").then((m) => ({ default: m.DrawioPanel })));
const LazyScheduleTool = lazy(() => import("../components/schedule/ScheduleTool").then((m) => ({ default: m.ScheduleTool })));

function workspaceLoading(label: string): ReactNode {
  return createElement(
    "div",
    { className: "workspace-view-loading", role: "status", "aria-live": "polite" },
    createElement("span", { className: "workspace-view-loading__mark", "aria-hidden": true }),
    createElement("span", null, label),
  );
}

import type { SessionChange } from "./changes";
import type { Icon } from "../icons";
import {
  WORKSPACE_TABS,
  isNamespacedWorkspaceViewId,
  type WorkspaceTabId,
} from "./workspaceTabs";

/** 注册表渲染上下文：App 右栏注入的面板公共依赖（面板 props 与旧渲染分支逐一对应）。 */
export interface WorkspacePanelContext {
  /** 工作区根目录（文件面板 / 变更面板）。 */
  cwd?: string;
  /** 当前预览中的文件（文件面板选中态）。 */
  selectedFile?: string;
  /** 文件树刷新键（编辑回写后 +1）。 */
  refreshKey: number;
  /** 当前会话路径（需按会话取数的面板共享）。 */
  currentSessionPath?: string;
  /** 会话产物清单（产物面板）。 */
  sessionDeliverables: SessionDeliverable[];
  /** v4.30 产物自动置前：本会话新出现（尚未查看）的产物路径（产物 tab 角标
   *  与面板「新」徽标同源；激活产物 tab 后 App 清零）。 */
  freshDeliverablePaths?: string[];
  /** 会话文件变更清单（变更面板）。 */
  sessionChanges: SessionChange[];
  /** 打开文件 → 主区预览（Codex 式）。 */
  onOpenFile: (rel: string) => void;
  /** 收起右栏（文件面板头部 X / 产物定位回正文）。 */
  onClosePanel: () => void;
  /** 刷新文件树。 */
  onRefreshPanel: () => void;
  /** 产物定位来源轮次（收起右栏并滚动到对应消息）。 */
  onLocateSource: (turn: number) => void;
  /** 产物行「树中定位」（v4.25 A3 reveal）：亮文件 tab 并高亮该行。 */
  onRevealInTree?: (rel: string) => void;
  /** 树中定位请求体（nonce 变化触发一次：文件树展开父链 + 滚动 + 闪烁）。 */
  revealRequest?: { rel: string; nonce: number } | null;
  /** 打开第一个文件时自动加宽右栏到舒适阅读宽度（v4.27 Codex 式）。 */
  onAutoWidenPanel?: () => void;
  /** 工具面板回话通道（CAD「问图纸/交 AI 算量」、进度计划「问这个计划」）：
   *  关右栏收焦点回对话并发送（App 接 send；v4.524 曾以此接 CadPanel，工具化
   *  期间由 ToolSheet 分支消费，2026-11-14 回归右栏后回到本上下文）。 */
  onAsk?: (text: string) => void;
}

export interface WorkspaceTabRegistration {
  readonly id: string;
  readonly label: string;
  readonly icon: Icon;
  /** 面板顺序（升序；同值时按注册先后稳定排序）。 */
  readonly order: number;
  /** 声明式设置卡的默认启用态。 */
  readonly defaultEnabled: boolean;
  /** 欢迎卡片与面板管理器的说明。 */
  readonly description: string;
  /** CommandPalette 模糊搜索关键词。 */
  readonly keywords: readonly string[];
  /** 面板渲染器：右栏激活时调用（每次只挂载激活面板，与旧行为一致）。 */
  readonly render: (ctx: WorkspacePanelContext) => ReactNode;
}

export interface WorkspaceFileViewerProps {
  relPath: string;
  embedded: boolean;
  onClose: () => void;
  /** 宿主统一读取入口：viewer 不直接接触 Wails bridge 或文件权限。 */
  loadPreview: () => Promise<PreviewResult>;
}

export interface WorkspaceFileViewerRegistration {
  readonly id: string;
  /** 小写扩展名，不含点；`*` 表示兜底 viewer。 */
  readonly exts: readonly string[];
  /** 数值越小优先级越高；同优先级按注册先后。 */
  readonly order: number;
  readonly render: (props: WorkspaceFileViewerProps) => ReactNode;
}

const WORKSPACE_TAB_COPY: Record<WorkspaceTabId, string> = {
  files: "浏览项目文件与目录",
  deliverables: "查看交付物与文件变更",
  browser: "观察网页操作与截图",
  git: "状态、暂存与提交",
  ui: "生成式交互面板与看板",
  cad: "图纸解析、文本与识图",
  schedule: "甘特、网络图与计划体检",
  drawio: "drawio viewer 渲染流程图与布置图",
};

// 渲染接线（面板组件本体零改动；v4.53 起产物/变更经 MergedPanel 上下分区
// 直接合并为一个面板；任务与 Agent 编队已迁主区「编队」）。
const RENDERERS: Record<WorkspaceTabId, (ctx: WorkspacePanelContext) => ReactNode> = {
  // 行内「打开文件」统一走 pane 文件 tab（better-sidebar：多个文件 tab 并存，
  // 同路径去重激活）。资源管理器与产物视图共用同一入口。
  files: (ctx) =>
    createElement(ExplorerView, {
      cwd: ctx.cwd,
      refreshKey: ctx.refreshKey,
      revealRequest: ctx.revealRequest,
      openFileTab: openPaneFileTab,
      openMainPreview: ctx.onOpenFile,
    }),
  deliverables: (ctx) =>
    createElement(MergedPanel, {
      primary: createElement(DeliverablesPanel, {
        items: ctx.sessionDeliverables,
        sessionPath: ctx.currentSessionPath,
        onOpenFile: openPaneFileTab,
        onLocateSource: ctx.onLocateSource,
        onRevealInTree: ctx.onRevealInTree,
        freshPaths: ctx.freshDeliverablePaths,
      }),
      secondary: createElement(ChangesPanel, {
        changes: ctx.sessionChanges,
        cwd: ctx.cwd,
        onOpenFile: openPaneFileTab,
      }),
    }),
  // v4.28 A2 浏览器观察窗：数据自取（GaeaBrowserObserve + Trajectory 过滤
  // browser_* 工具记录），不依赖 ctx —— 被动观察面与工作区/会话路径解耦。
  browser: () => createElement(BrowserPanel),
  // 2b Git 面板：数据自取（GaeaGit*，仓库=工作区 cwd）；onOpenFile 复用 pane 文件 tab。
  git: (ctx) => createElement(GitPanel, {
    onOpenFile: openPaneFileTab,
    changes: ctx.sessionChanges,
    cwd: ctx.cwd,
  }),
  // GenUI 会话面板：数据自取（genuiPanel store，按会话隔离）。
  ui: (ctx) => createElement(GenuiPanel, { sessionPath: ctx.currentSessionPath }),
  // CAD 图纸面板（pane 变体即本源形态；打开请求经 lib/cadOpen 总线投递，
  // 文件树/交付卡/Git 行点 dwg/dxf 直达本面板）。
  cad: (ctx) =>
    createElement(
      Suspense,
      { fallback: workspaceLoading("正在载入图纸工作台…") },
      createElement(LazyCadPanel, { onAsk: ctx.onAsk }),
    ),
  // 进度计划工具面：视图/检查器复用 schedule/ 既有件，与 SchedulePage 共享
  // useScheduleStore（agent schedule_* 写入即时可见）。
  schedule: (ctx) =>
    createElement(
      Suspense,
      { fallback: workspaceLoading("正在载入进度工作台…") },
      createElement(LazyScheduleTool, { onAsk: ctx.onAsk }),
    ),
  // 图面面板（drawio viewer）：打开请求经 lib/drawioOpen 总线投递，文件树/
  // 交付卡/chat 链点 .drawio 直达本面板；viewer 资产 vendored（public/
  // vendor/drawio/）只读，布局几何由 diagram_gen 写入 XML。
  drawio: () =>
    createElement(
      Suspense,
      { fallback: workspaceLoading("正在载入图面…") },
      createElement(LazyDrawioPanel, null),
    ),
};

/** 打开 pane 文件 tab（行内打开的统一入口）：路径去重、追加到工作台 tab 条。
 *  dwg/dxf 例外：统一落 CAD 图纸面板（lib/cadOpen），不开坏预览 tab。 */
function openPaneFileTab(rel: string): void {
  if (!rel) return;
  if (isCadFilePath(rel)) {
    openCadPaneFile(rel);
    return;
  }
  const name = rel.split(/[\\/]/).pop() || rel;
  usePaneTabsStore.getState().openFile(rel, name);
}

/** 单一数据源：内置面板注册表（v4.28 起含浏览器观察窗，顺序即展示序）。
 *  stats 曾迁主区「概览」tab（v4.23 A4），v4.72 随 tab 删除（统计入上下文页）；
 *  materials/cost 标签已删除（v4.27）。 */
const BUILTIN_REGISTRATIONS: readonly WorkspaceTabRegistration[] = WORKSPACE_TABS.map(
  (tab, index): WorkspaceTabRegistration => ({
    id: tab.id,
    label: tab.label,
    icon: tab.icon,
    order: index * 10,
    defaultEnabled: tab.defaultEnabled !== false,
    description: WORKSPACE_TAB_COPY[tab.id],
    keywords: tab.keywords,
    render: RENDERERS[tab.id],
  }),
);

/** 内置面板快照（兼容旧消费方；动态面板请用 getWorkspaceRegistrations / hook）。 */
export const SIDEBAR_REGISTRY = BUILTIN_REGISTRATIONS;

interface WorkspaceRegistryEntry {
  readonly registration: WorkspaceTabRegistration;
  readonly sequence: number;
}

const registrations = new Map<string, WorkspaceRegistryEntry>();
const fileViewers = new Map<string, {
  readonly registration: WorkspaceFileViewerRegistration;
  readonly sequence: number;
}>();
const registryListeners = new Set<() => void>();
let registrationSequence = 0;
let registrationSnapshot: readonly WorkspaceTabRegistration[] = [];
let fileViewerSnapshot: readonly WorkspaceFileViewerRegistration[] = [];

function notifyRegistry(): void {
  for (const listener of registryListeners) listener();
}

function rebuildRegistrationSnapshot(): void {
  registrationSnapshot = [...registrations.values()]
    .sort((a, b) =>
      a.registration.order - b.registration.order
      || a.sequence - b.sequence)
    .map((entry) => entry.registration);
}

function rebuildFileViewerSnapshot(): void {
  fileViewerSnapshot = [...fileViewers.values()]
    .sort((a, b) =>
      a.registration.order - b.registration.order
      || a.sequence - b.sequence)
    .map((entry) => entry.registration);
}

function normalizedKeywords(value: readonly string[] | undefined): readonly string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value ?? []) {
    const key = item.trim();
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

function addRegistration(
  descriptor: WorkspaceTabRegistration,
  builtin: boolean,
): () => void {
  const id = descriptor.id.trim();
  if (id === "" || (!builtin && !isNamespacedWorkspaceViewId(id))) {
    throw new Error("外部右栏 Tab id 必须使用命名空间，例如 plugin-id:tab-id");
  }
  if (!Number.isFinite(descriptor.order)) {
    throw new Error(`右栏 Tab ${id} 的 order 必须是有限数字`);
  }
  if (!descriptor.label.trim()) {
    throw new Error(`右栏 Tab ${id} 缺少 label`);
  }
  const registration: WorkspaceTabRegistration = Object.freeze({
    ...descriptor,
    id,
    order: descriptor.order,
    description: descriptor.description.trim(),
    keywords: Object.freeze(normalizedKeywords(descriptor.keywords)),
  });
  const previous = registrations.get(id);
  if (previous && !builtin) {
    throw new Error(`右栏 Tab ${id} 已注册`);
  }
  registrations.set(id, { registration, sequence: previous?.sequence ?? registrationSequence++ });
  rebuildRegistrationSnapshot();
  notifyRegistry();
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    const current = registrations.get(id);
    if (current?.registration !== registration) return;
    registrations.delete(id);
    rebuildRegistrationSnapshot();
    notifyRegistry();
  };
}

/** 注册一个运行时右栏 Tab；返回幂等 disposer。外部 id 必须带命名空间。 */
export function registerWorkspaceTab(descriptor: WorkspaceTabRegistration): () => void {
  return addRegistration(descriptor, false);
}

/** 注册一个右栏文件 viewer；只消费宿主统一 Preview 载荷，不自行越权读盘。 */
export function registerFileViewer(
  descriptor: WorkspaceFileViewerRegistration,
): () => void {
  const id = descriptor.id.trim();
  if (!isNamespacedWorkspaceViewId(id)) {
    throw new Error("外部文件 Viewer id 必须使用命名空间，例如 plugin-id:viewer-id");
  }
  if (!Number.isFinite(descriptor.order)) {
    throw new Error(`文件 Viewer ${id} 的 order 必须是有限数字`);
  }
  const exts = [...new Set(descriptor.exts.map((ext) =>
    ext.trim().toLowerCase().replace(/^\./, "")).filter(Boolean))];
  if (exts.length === 0) throw new Error(`文件 Viewer ${id} 至少声明一个扩展名`);
  const registration: WorkspaceFileViewerRegistration = Object.freeze({
    ...descriptor,
    id,
    exts: Object.freeze(exts),
    order: descriptor.order,
  });
  if (fileViewers.has(id)) throw new Error(`文件 Viewer ${id} 已注册`);
  fileViewers.set(id, { registration, sequence: registrationSequence++ });
  rebuildFileViewerSnapshot();
  notifyRegistry();
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    if (fileViewers.get(id)?.registration !== registration) return;
    fileViewers.delete(id);
    rebuildFileViewerSnapshot();
    notifyRegistry();
  };
}

for (const registration of BUILTIN_REGISTRATIONS) addRegistration(registration, true);

/** 当前注册快照：内置与运行时 Tab 统一按 order/注册序排序。 */
export function getWorkspaceRegistrations(): readonly WorkspaceTabRegistration[] {
  return registrationSnapshot;
}

export function getFileViewerRegistrations(): readonly WorkspaceFileViewerRegistration[] {
  return fileViewerSnapshot;
}

/** React 消费入口：运行时注册/注销后右栏、命令面板同步刷新。 */
export function useWorkspaceTabRegistrations(): readonly WorkspaceTabRegistration[] {
  return useSyncExternalStore(
    (listener) => {
      registryListeners.add(listener);
      return () => { registryListeners.delete(listener); };
    },
    getWorkspaceRegistrations,
    getWorkspaceRegistrations,
  );
}

function viewerForPath(path: string | null | undefined): WorkspaceFileViewerRegistration | undefined {
  if (!path) return undefined;
  const match = /\.([^.\\/]+)$/.exec(path);
  const ext = match?.[1]?.toLowerCase() ?? "";
  return fileViewerSnapshot.find((viewer) => viewer.exts.includes(ext))
    ?? fileViewerSnapshot.find((viewer) => viewer.exts.includes("*"));
}

export function useWorkspaceFileViewer(path: string | null | undefined): WorkspaceFileViewerRegistration | undefined {
  return useSyncExternalStore(
    (listener) => {
      registryListeners.add(listener);
      return () => { registryListeners.delete(listener); };
    },
    () => viewerForPath(path),
    () => viewerForPath(path),
  );
}

/** 按 id 取当前注册项；插件卸载或旧快照引用未知 id 时返回 undefined。 */
export function getWorkspaceRegistration(id: string): WorkspaceTabRegistration | undefined {
  return registrations.get(id)?.registration;
}


