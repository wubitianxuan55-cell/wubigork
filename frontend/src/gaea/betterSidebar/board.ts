// board.ts — 官方右栏插件与 gaea 各板块之间的宿主适配面。
//
// 办公和文学是两份独立的前端树，各自有 paneTabs store 与面板注册表，但共用同一个
// WebView 和同一份官方插件产物。这里不放任何板块业务，只声明插件宿主需要的窄接口：
// 读当前页签快照、执行页签动作、把文件地址认领到板块自己的预览面板。host.ts 为每个
// 板块建一条对账桥，同一时刻只有壳层可见板块的那条桥广播变化。

export interface SidebarPaneTabLike {
  readonly id: string;
  readonly kind: "view" | "file";
  readonly viewId?: string;
  readonly path?: string;
  readonly title: string;
  readonly meta?: SidebarPaneTabMeta;
}

/**
 * paneTabs 里跨宿主保存的 tab 附加状态。
 *
 * `url / subagentRef` 是 gaea 自己渲染器消费的业务字段；`nativeParams` 与
 * `nativeContentId` 是官方插件导航记录的完整镜像。后者不参与身份判定，只在上游
 * 记录被关闭、重新认领或应用重启后重建时原样送回，避免只找回标题却丢掉侧聊线程、
 * diff 目标或文件落点行。
 */
export interface SidebarPaneTabMeta {
  readonly url?: string;
  readonly subagentRef?: string;
  readonly nativeParams?: Record<string, unknown>;
  readonly nativeContentId?: string;
}

export interface SidebarPaneSnapshotLike {
  readonly tabs: readonly SidebarPaneTabLike[];
  readonly active: string | null;
  readonly splitOpen: boolean;
  readonly splitTabs: readonly SidebarPaneTabLike[];
  readonly splitActive: string | null;
  readonly focusedPane: "primary" | "secondary";
  readonly sessionKey: string | null;
  /** 与用户点 tab / 卡片同款的页签动作（Zustand store 把动作放在 state 上）。 */
  openView(viewId: string, title: string): void;
  /** 官方插件的多实例页类（例如侧聊多页）；没有该能力的板块可省略。 */
  openViewInstance?(viewId: string, title: string, meta?: SidebarPaneTabMeta): string;
  /** 打开一个子代理 transcript 侧栏页（官方 subagentchat 资源落到这里）。 */
  openSubagentPane?(ref: string, title: string): void;
  openFile(path: string, title: string): void;
  /** 合并一条 tab 附加状态；不存在时 no-op。 */
  updateTabMeta?(id: string, patch: SidebarPaneTabMeta): void;
  close(id: string): void;
  activate(id: string): void;
}

/**
 * 板块 paneTabs store 的最小结构面。Zustand 的两个 store 都天然满足，且这里不暴露
 * setState —— 插件宿主只能经用户动作同款的 open / close / activate 入口改页签。
 */
export interface SidebarPaneStoreLike {
  getState(): SidebarPaneSnapshotLike;
  subscribe(listener: () => void): () => void;
}

/**
 * 一个板块交给官方插件宿主的完整边界。
 *
 * nativeFileViews / nativeFilePatterns 只登记“该板块真能画、插件不该接管”的专用文件
 * 类型；普通 Office / PDF / 图片仍由各板块的 FilePreview 兜底。
 */
export interface SidebarBoard {
  readonly id: string;
  readonly paneStore: SidebarPaneStoreLike;
  readonly labelOf: (viewId: string) => string | undefined;
  readonly nativeFileViews: Readonly<Record<string, string>>;
  readonly nativeFilePatterns: Readonly<Record<string, readonly string[]>>;
  readonly openNativeViewFile?: (viewId: string, path: string) => void;
  readonly openSubagentPane?: (ref: string, title: string) => void;
}

/**
 * 控制器里的会话 id 必须带板块前缀：办公与文学可能打开同一个 .jsonl 会话文件，
 * 直接用 paneTabs 的 sessionKey 会让两边落到同一个插件席位。前缀只在 IPC / 插件
 * 宿主内部使用，不改变磁盘会话身份。
 */
export function sidebarSessionId(boardId: string, sessionKey: string): string {
  return `${boardId}:${sessionKey}`;
}
