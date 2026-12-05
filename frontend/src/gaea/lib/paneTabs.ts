// 右栏 pane tab 状态机（对标 dsh-better-sidebar 的 pane 语义）。
//
// Why: 办公右栏此前是「固定模块 tab（文件/产物/任务/浏览器）+ 面板内再开
// 编辑器 tab」的两级结构。用户拍板对齐 better-sidebar 的工作台语义：
//   - 面板刚打开且没有任何 tab 时 = 欢迎卡片（点卡片才开对应视图）；
//   - 点「文件」卡片 → 开一个视图 tab（资源管理器本身只是其中一个 tab，
//     不是常驻 tab）；
//   - 在资源管理器里点文件 → **再新增一个文件 tab** 去浏览/编辑该文件；
//   - 关闭全部 tab → 回到欢迎卡片态。
// 本文件只维护 pane 级 tab 状态（视图 tab + 文件 tab 混在同一 tab 条），
// 渲染由 WorkspacePane 消费；编辑器文件内容仍复用 FilePreview（换壳不换芯）。
//
// How to apply: openView(id) 开视图（单实例：已开则激活）；openFile(path)
// 开文件 tab（按路径去重：已开则激活）；close/activate 规则与既有
// EditorTabs 一致（关激活 tab 先右邻、末位取左邻；激活触碰最近顺序）。

import { create } from "zustand";
import { normalizePreviewPath } from "./officeTurnProjection";
import { isWorkspaceViewId } from "./workspaceTabs";
import { isCadFilePath } from "./cadExt";
import { isDrawioFilePath } from "./drawioExt";
import { recordRecentFile } from "./recentFiles";
import { cloneNativeParams } from "../betterSidebar/tabParams";
import type { SidebarPaneTabMeta } from "../betterSidebar/board";

/** 一个 pane tab：视图（如资源管理器/产物/任务/浏览器）或文件。 */
export interface PaneTab {
  /** 稳定 id：视图 = `view:<viewId>`，文件 = `file:<path>`。 */
  id: string;
  /** 视图 tab / 文件 tab。 */
  kind: "view" | "file";
  /** kind=view 时的视图 id（files | deliverables | browser | git | ui | cad | schedule）。 */
  viewId?: string;
  /** kind=file 时的文件相对路径。 */
  path?: string;
  /** tab 条显示标题（视图名 / 文件名）。 */
  title: string;
  /**
   * 视图级附加状态：浏览器 URL、子代理 pane 的 ref，以及官方插件导航参数与
   * contentId 的完整镜像。后者只用于恢复上游记录，不参与 pane 身份去重。
   */
  meta?: SidebarPaneTabMeta;
}

export type PaneSide = "primary" | "secondary";

export interface PaneTabsState {
  /** 打开顺序 = tab 条顺序；空数组 = 欢迎卡片态。 */
  tabs: PaneTab[];
  /** 当前激活 tab id；不在 tabs 内为坏指针（收敛到末位）。 */
  active: string | null;
  /** 最近激活序（关闭时选邻、未来 LRU 用；单调递增）。 */
  order: string[];
  /** 是否已分栏；最多两格，与 DSH 的 pane 预算一致。 */
  splitOpen: boolean;
  /** 右格页签；splitOpen=false 时恒为空。 */
  splitTabs: PaneTab[];
  /** 右格激活页签。 */
  splitActive: string | null;
  /** 新 tab 的默认落点。 */
  focusedPane: PaneSide;
  /** 左格占分栏宽度的比例，限定 0.2–0.8。 */
  splitRatio: number;
  /** 右栏铺满主内容区（类似 DSH panel fullscreen）。 */
  fullscreen: boolean;
  /** 当前会话 key（null = 未绑定，欢迎态不落盘）。 */
  sessionKey: string | null;
  /**
   * U4 写后预览实时跟随：每路径刷新序号（键 = normalizePreviewPath(path)）。
   * 递增即请求该路径「已打开」的预览静默重载（pane 文件 tab 与主区大预览共用
   * 同一刷新总线；FilePreview 以 reloadSignal prop 消费）。会话瞬态，不落盘。
   */
  reloadTicks: Record<string, number>;
  /** 打开视图 tab：同 viewId 已开则激活，否则追加激活。 */
  openView: (viewId: string, title: string, pane?: PaneSide) => void;
  /** 打开子代理会话 pane tab（2026-11-18，dsh S4「在侧边栏打开」）：每 ref
      单实例去重激活；内容=SubagentThread 右栏形态（WorkspacePane 特例渲染，
      不走静态注册表——本 tab 由目录树按 ref 动态开）。 */
  openSubagentPane: (ref: string, title: string, pane?: PaneSide) => void;
  /**
   * 打开一个多实例视图 tab（官方 better-sidebar 插件的多页类型，如侧聊多页模式）：
   * 同一 viewId 每开一次都是新 tab，id 带 `#序号` 后缀区分；回新 tab 的 id。
   */
  openViewInstance: (viewId: string, title: string, meta?: SidebarPaneTabMeta, pane?: PaneSide) => string;
  /** 打开文件 tab：同路径已开则激活，否则追加激活。 */
  openFile: (path: string, title: string, pane?: PaneSide) => void;
  /** 请求刷新某路径的已打开预览（App 从写类工具成功回执派生，经防抖调度器调进）。 */
  requestReload: (path: string) => void;
  /** 关闭 tab：激活相邻（先右后左）；关唯一 tab 回空（欢迎态）。 */
  close: (id: string, pane?: PaneSide) => void;
  /** 激活已开 tab。 */
  activate: (id: string, pane?: PaneSide) => void;
  /** 聚焦左/右格；新开的 tab 与插件打开链跟随这个落点。 */
  focusPane: (pane: PaneSide) => void;
  /** 把当前可见页签组分成两格（右格从开始页起步）；成功回 true。 */
  splitPane: () => boolean;
  /** 合并右格到左格并退出分栏。 */
  mergeSplit: () => void;
  /** 拖动中栏分隔条。 */
  setSplitRatio: (ratio: number) => void;
  /** 全屏切换。 */
  setFullscreen: (value: boolean) => void;
  /** 绑定会话（key 变化时读档；null = 欢迎态不落盘）。 */
  setSessionKey: (key: string | null) => void;
  /** 更新某 tab 的视图附加状态（浏览器 URL 等；不存在 no-op）。 */
  updateTabUrl: (id: string, url: string) => void;
  /** 合并官方插件导航参数 / contentId 等附加状态（不存在 no-op）。 */
  updateTabMeta: (id: string, patch: SidebarPaneTabMeta) => void;
  /** 文件/目录改名后同步已打开文件 tab（目录按子树改道）。 */
  renamePath: (oldRel: string, newRel: string) => void;
  /** 文件/目录删除后关闭对应已打开文件 tab（目录按子树关闭）。 */
  removePath: (rel: string) => void;
}

function touch(prev: string[], id: string): string[] {
  return [...prev.filter((x) => x !== id), id];
}

/** 多实例视图 tab 的序号发生器（openViewInstance）。 */
let instanceSeq = 0;

/** 两格的完整页签并集（插件对账与持久化按这个集合认身份）。 */
export function allPaneTabs<T>(state: {
  readonly tabs: readonly T[];
  readonly splitTabs: readonly T[];
}): T[] {
  return [...state.tabs, ...state.splitTabs];
}

/** 当前焦点格对应的前台 tab；插件控制器在任一时刻只跟随这个可见前台。 */
export function focusedPaneActive(state: Pick<PaneTabsState, "splitOpen" | "focusedPane" | "active" | "splitActive">): string | null {
  return state.splitOpen && state.focusedPane === "secondary" ? state.splitActive : state.active;
}

function targetPane(state: Pick<PaneTabsState, "splitOpen" | "focusedPane">, requested?: PaneSide): PaneSide {
  return state.splitOpen ? (requested ?? state.focusedPane) : "primary";
}

function tabsOfPane(state: Pick<PaneTabsState, "tabs" | "splitTabs">, pane: PaneSide): PaneTab[] {
  return pane === "secondary" ? state.splitTabs : state.tabs;
}

function activeOfPane(state: Pick<PaneTabsState, "active" | "splitActive">, pane: PaneSide): string | null {
  return pane === "secondary" ? state.splitActive : state.active;
}

function panePatch(
  pane: PaneSide,
  tabs: PaneTab[],
  active: string | null,
  focusedPane: PaneSide,
): Partial<PaneTabsState> {
  return pane === "secondary"
    ? { splitTabs: tabs, splitActive: active, focusedPane }
    : { tabs, active, focusedPane };
}

export const usePaneTabsStore = create<PaneTabsState>()((set, get) => ({
  tabs: [],
  active: null,
  order: [],
  splitOpen: false,
  splitTabs: [],
  splitActive: null,
  focusedPane: "primary",
  splitRatio: 0.5,
  fullscreen: false,
  sessionKey: null,
  reloadTicks: {},

  // U4 写后预览刷新总线：递增序号（而非布尔的置回）让同文件连续刷新的每次
  // 都可被 FilePreview 的 reloadSignal effect 感知；键走归一口径，写类工具
  // 参数路径与 tab 登记路径大小写/分隔符不一致也能命中同一份预览。
  requestReload: (path) => {
    const key = normalizePreviewPath(path);
    if (!key) return;
    set((s) => ({ reloadTicks: { ...s.reloadTicks, [key]: (s.reloadTicks[key] ?? 0) + 1 } }));
  },

  openView: (viewId, title, requestedPane) => {
    if (!viewId) return;
    const state = get();
    const pane = targetPane(state, requestedPane);
    const { order } = state;
    const id = `view:${viewId}`;
    const tabs = tabsOfPane(state, pane);
    const existing = tabs.find((t) => t.id === id);
    if (existing) {
      set({ ...panePatch(pane, tabs, id, pane), order: touch(order, id) });
      return;
    }
    const otherPane: PaneSide = pane === "primary" ? "secondary" : "primary";
    if (state.splitOpen && tabsOfPane(state, otherPane).some((t) => t.id === id)) {
      set({ ...panePatch(otherPane, tabsOfPane(state, otherPane), id, otherPane), order: touch(order, id) });
      return;
    }
    const tab: PaneTab = { id, kind: "view", viewId, title };
    set({
      ...panePatch(pane, [...tabs, tab], id, pane),
      order: touch(order, id),
    });
  },

  openSubagentPane: (ref, title, requestedPane) => {
    if (!ref) return;
    const state = get();
    const pane = targetPane(state, requestedPane);
    const { order } = state;
    const id = `sub:${ref}`;
    const tabs = tabsOfPane(state, pane);
    const existing = tabs.find((t) => t.id === id);
    if (existing) {
      set({ ...panePatch(pane, tabs, id, pane), order: touch(order, id) });
      return;
    }
    const otherPane: PaneSide = pane === "primary" ? "secondary" : "primary";
    if (state.splitOpen && tabsOfPane(state, otherPane).some((t) => t.id === id)) {
      set({ ...panePatch(otherPane, tabsOfPane(state, otherPane), id, otherPane), order: touch(order, id) });
      return;
    }
    const tab: PaneTab = { id, kind: "view", viewId: "subagent", title, meta: { subagentRef: ref } };
    set({
      ...panePatch(pane, [...tabs, tab], id, pane),
      order: touch(order, id),
    });
  },

  openViewInstance: (viewId, title, meta, requestedPane) => {
    if (!viewId) return "";
    const state = get();
    const pane = targetPane(state, requestedPane);
    const { order } = state;
    const tabs = tabsOfPane(state, pane);
    // 序号单调递增（重启后从 1 起），再避开持久化恢复出来的旧 id——不复用已关 tab 的 id，
    // 右栏对账层按 id 记映射，复用会让新 tab 顶到旧映射上。
    let seq = instanceSeq + 1;
    while (tabs.some((t) => t.id === `view:${viewId}#${seq}`)) seq += 1;
    instanceSeq = seq;
    const id = `view:${viewId}#${seq}`;
    const tab: PaneTab = { id, kind: "view", viewId, title, ...(meta === undefined ? {} : { meta }) };
    set({
      ...panePatch(pane, [...tabs, tab], id, pane),
      order: touch(order, id),
    });
    return id;
  },

  openFile: (path, title, requestedPane) => {
    if (!path) return;
    // v4.439 修复「首页最近文档不更新」：pane 文件页签是资源管理器行点击 /
    // 产物 / 变更 / Git 行内打开的统一入口（此前只开页签、不入最近文档，
    // 只有「右键预览 / 引用 @」才记账）——打开即记 lib/recentFiles 单源，
    // 首页卡片与办公「最近」条订阅同一事件即时刷新。
    recordRecentFile(path, title);
    const state = get();
    const pane = targetPane(state, requestedPane);
    const { order } = state;
    const tabs = tabsOfPane(state, pane);
    const id = `file:${path}`;
    const existing = tabs.find((t) => t.id === id);
    if (existing) {
      set({ ...panePatch(pane, tabs, id, pane), order: touch(order, id) });
      return;
    }
    const otherPane: PaneSide = pane === "primary" ? "secondary" : "primary";
    if (state.splitOpen && tabsOfPane(state, otherPane).some((t) => t.id === id)) {
      set({ ...panePatch(otherPane, tabsOfPane(state, otherPane), id, otherPane), order: touch(order, id) });
      return;
    }
    const tab: PaneTab = { id, kind: "file", path, title };
    set({
      ...panePatch(pane, [...tabs, tab], id, pane),
      order: touch(order, id),
    });
  },

  close: (id, requestedPane) => {
    const state = get();
    const pane = requestedPane
      ?? (state.tabs.some((tab) => tab.id === id) ? "primary" : state.splitTabs.some((tab) => tab.id === id) ? "secondary" : "primary");
    const tabs = tabsOfPane(state, pane);
    const active = activeOfPane(state, pane);
    const { order } = state;
    const idx = tabs.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const next = tabs.filter((t) => t.id !== id);
    const stillOpenInOther = pane === "primary" ? state.splitTabs.some((tab) => tab.id === id) : state.tabs.some((tab) => tab.id === id);
    const nextOrder = stillOpenInOther ? order : order.filter((x) => x !== id);
    let nextActive: string | null = null;
    if (active === id && next.length > 0) {
      // 先右邻；原为末位则取左邻（与 EditorTabs 关闭语义一致）
      nextActive = next[Math.min(idx, next.length - 1)]?.id ?? null;
    } else if (active !== id) {
      nextActive = active;
    }
    if (pane === "secondary" && next.length === 0) {
      set({
        splitOpen: false,
        splitTabs: [],
        splitActive: null,
        focusedPane: "primary",
        order: nextOrder,
      });
      return;
    }
    const otherTabs = tabsOfPane(state, pane === "primary" ? "secondary" : "primary");
    const focusedPane = state.splitOpen ? (next.length === 0 && otherTabs.length === 0 ? "primary" : state.focusedPane) : "primary";
    set({ ...panePatch(pane, next, nextActive, focusedPane), order: nextOrder });
  },

  activate: (id, requestedPane) => {
    const state = get();
    const pane: PaneSide | null = requestedPane
      ?? (state.tabs.some((tab) => tab.id === id) ? "primary" : state.splitTabs.some((tab) => tab.id === id) ? "secondary" : null);
    if (pane === null || !tabsOfPane(state, pane).some((tab) => tab.id === id)) return;
    const active = activeOfPane(state, pane);
    if (active !== id || state.focusedPane !== pane) {
      set({ ...panePatch(pane, tabsOfPane(state, pane), id, pane), order: touch(state.order, id) });
    }
  },

  focusPane: (pane) => {
    const state = get();
    if (pane === "secondary" && !state.splitOpen) return;
    if (state.focusedPane !== pane) set({ focusedPane: pane });
  },

  splitPane: () => {
    const state = get();
    if (state.splitOpen || state.tabs.length === 0) return false;
    const moving = state.tabs.find((tab) => tab.id === state.active) ?? state.tabs[state.tabs.length - 1];
    if (moving === undefined) return false;
    const primaryTabs = state.tabs.filter((tab) => tab.id !== moving.id);
    set({
      tabs: primaryTabs,
      active: state.active === moving.id
        ? primaryTabs[primaryTabs.length - 1]?.id ?? null
        : state.active,
      splitOpen: true,
      splitTabs: [moving],
      splitActive: moving.id,
      focusedPane: "secondary",
    });
    return true;
  },

  mergeSplit: () => {
    const state = get();
    if (!state.splitOpen) return;
    const seen = new Set(state.tabs.map((tab) => tab.id));
    const merged = [...state.tabs, ...state.splitTabs.filter((tab) => !seen.has(tab.id))];
    set({
      tabs: merged,
      active: state.active ?? state.splitActive ?? merged[merged.length - 1]?.id ?? null,
      splitOpen: false,
      splitTabs: [],
      splitActive: null,
      focusedPane: "primary",
    });
  },

  setSplitRatio: (ratio) => {
    const next = Math.min(0.8, Math.max(0.2, ratio));
    if (get().splitRatio !== next) set({ splitRatio: next });
  },

  setFullscreen: (value) => {
    if (get().fullscreen !== value) set({ fullscreen: value });
  },

  setSessionKey: (key) => {
    const current = get().sessionKey;
    const norm = key ? key.replace(/[\\/:*?"<>|]/g, "_") : null;
    if (norm === current) return;
    if (norm === null) {
      set({
        tabs: [], active: null, order: [],
        splitOpen: false, splitTabs: [], splitActive: null, focusedPane: "primary", splitRatio: 0.5,
        fullscreen: false, sessionKey: null, reloadTicks: {},
      });
      return;
    }
    const saved = loadPaneTabsSnapshot(norm);
    set({
      tabs: saved.tabs,
      active: saved.active,
      order: saved.order,
      splitOpen: saved.splitOpen,
      splitTabs: saved.splitTabs,
      splitActive: saved.splitActive,
      focusedPane: saved.focusedPane,
      splitRatio: saved.splitRatio,
      fullscreen: saved.fullscreen,
      sessionKey: norm,
      reloadTicks: {}, // 会话切换清刷新序号：新会话文件 tab 全新挂载，无需跟随
    });
  },

  updateTabUrl: (id, url) => {
    const state = get();
    const update = (tabs: PaneTab[]) => tabs.map((t) => (t.id === id ? { ...t, meta: { ...t.meta, url } } : t));
    const tabs = update(state.tabs);
    const splitTabs = update(state.splitTabs);
    if (
      tabs.some((t, i) => t !== state.tabs[i])
      || splitTabs.some((t, i) => t !== state.splitTabs[i])
    ) {
      set({ tabs, splitTabs });
    }
  },

  updateTabMeta: (id, patch) => {
    const state = get();
    let changed = false;
    const update = (tabs: PaneTab[]) => tabs.map((tab) => {
      if (tab.id !== id) return tab;
      const meta = { ...tab.meta, ...patch };
      if (!Object.values(meta).some((value) => value !== undefined)) return tab;
      changed = true;
      return { ...tab, meta };
    });
    const tabs = update(state.tabs);
    const splitTabs = update(state.splitTabs);
    if (changed) set({ tabs, splitTabs });
  },

  renamePath: (oldRel, newRel) => {
    const oldPrefix = oldRel.replace(/\\/g, "/").replace(/\/+$/, "");
    const nextPrefix = newRel.replace(/\\/g, "/").replace(/\/+$/, "");
    if (!oldPrefix || !nextPrefix || oldPrefix === nextPrefix) return;
    const matches = (path: string | undefined): string | null => {
      if (!path) return null;
      const normalized = path.replace(/\\/g, "/");
      if (normalized === oldPrefix) return nextPrefix;
      if (normalized.startsWith(oldPrefix + "/")) return nextPrefix + normalized.slice(oldPrefix.length);
      return null;
    };
    set((s) => {
      let changed = false;
      const remap = new Map<string, string>();
      const remapTabs = (tabs: PaneTab[]) => tabs.map((tab) => {
        if (tab.kind !== "file") return tab;
        const nextPath = matches(tab.path);
        if (!nextPath) return tab;
        changed = true;
        const nextId = `file:${nextPath}`;
        remap.set(tab.id, nextId);
        return {
          ...tab,
          id: nextId,
          path: nextPath,
          title: nextPath.split("/").pop() || nextPath,
        };
      });
      const tabs = remapTabs(s.tabs);
      const splitTabs = remapTabs(s.splitTabs);
      if (!changed) return {};
      const order = s.order.map((id) => remap.get(id) ?? id);
      const active = s.active ? remap.get(s.active) ?? s.active : s.active;
      const splitActive = s.splitActive ? remap.get(s.splitActive) ?? s.splitActive : s.splitActive;
      const reloadTicks: Record<string, number> = {};
      for (const [key, value] of Object.entries(s.reloadTicks)) {
        const nextPath = matches(key);
        reloadTicks[normalizePreviewPath(nextPath ?? key)] = value;
      }
      return { tabs, splitTabs, order, active, splitActive, reloadTicks };
    });
  },

  removePath: (rel) => {
    const prefix = rel.replace(/\\/g, "/").replace(/\/+$/, "");
    if (!prefix) return;
    set((s) => {
      const removed = new Set(
        allPaneTabs(s)
          .filter((tab) => {
            if (tab.kind !== "file" || !tab.path) return false;
            const path = tab.path.replace(/\\/g, "/");
            return path === prefix || path.startsWith(prefix + "/");
          })
          .map((tab) => tab.id),
      );
      if (removed.size === 0) return {};
      const tabs = s.tabs.filter((tab) => !removed.has(tab.id));
      const splitTabs = s.splitTabs.filter((tab) => !removed.has(tab.id));
      let active = s.active;
      if (active && removed.has(active)) {
        const oldIndex = s.tabs.findIndex((tab) => tab.id === active);
        const next = tabs[Math.min(Math.max(oldIndex, 0), tabs.length - 1)];
        active = next?.id ?? null;
      }
      let splitActive = s.splitActive;
      if (splitActive && removed.has(splitActive)) {
        const oldIndex = s.splitTabs.findIndex((tab) => tab.id === splitActive);
        const next = splitTabs[Math.min(Math.max(oldIndex, 0), splitTabs.length - 1)];
        splitActive = next?.id ?? null;
      }
      const reloadTicks: Record<string, number> = {};
      for (const [key, value] of Object.entries(s.reloadTicks)) {
        const normalized = key.replace(/\\/g, "/");
        if (normalized === prefix || normalized.startsWith(prefix + "/")) continue;
        reloadTicks[key] = value;
      }
      return {
        tabs,
        splitTabs,
        order: s.order.filter((id) => !removed.has(id)),
        active,
        splitActive,
        splitOpen: s.splitOpen && splitTabs.length > 0,
        focusedPane: splitTabs.length === 0 ? "primary" : s.focusedPane,
        reloadTicks,
      };
    });
  },
}));

// ── 按会话持久化 ────────────────────────────────────────────────
const PANE_STORAGE_PREFIX = "gaea.paneTabs.v1:";
export interface PaneTabsSnapshot {
  v: 1;
  tabs: PaneTab[];
  active: string | null;
  order: string[];
  splitOpen: boolean;
  splitTabs: PaneTab[];
  splitActive: string | null;
  focusedPane: PaneSide;
  splitRatio: number;
  fullscreen: boolean;
}

/** 持久化边界：只保留宿主与上游都认得的 JSON 形状附加状态。 */
function sanitizePaneTabMeta(value: unknown): SidebarPaneTabMeta | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const nativeParams = cloneNativeParams(raw.nativeParams);
  const meta: SidebarPaneTabMeta = {
    ...(typeof raw.url === "string" ? { url: raw.url } : {}),
    ...(typeof raw.subagentRef === "string" ? { subagentRef: raw.subagentRef } : {}),
    ...(typeof raw.nativeContentId === "string" ? { nativeContentId: raw.nativeContentId } : {}),
    ...(nativeParams === undefined ? {} : { nativeParams }),
  };
  return Object.keys(meta).length === 0 ? undefined : meta;
}

/** 净化一条持久化快照：非法视图 id / 坏形状逐条丢弃，不整体报废。 */
export function sanitizePaneTabsSnapshot(value: unknown): PaneTabsSnapshot {
  const empty: PaneTabsSnapshot = {
    v: 1, tabs: [], active: null, order: [],
    splitOpen: false, splitTabs: [], splitActive: null, focusedPane: "primary", splitRatio: 0.5, fullscreen: false,
  };
  if (value === null || typeof value !== "object" || Array.isArray(value)) return empty;
  const rec = value as Record<string, unknown>;
  if (!Array.isArray(rec.tabs)) return empty;
  const seen = new Set<string>();
  const sanitizeTabs = (list: unknown[]): PaneTab[] => {
    const tabs: PaneTab[] = [];
    for (const item of list) {
      if (item === null || typeof item !== "object") continue;
      const raw = item as Record<string, unknown>;
      if (typeof raw.id !== "string" || typeof raw.title !== "string" || seen.has(raw.id)) continue;
      if (raw.kind === "view" && typeof raw.viewId === "string" && isWorkspaceViewId(raw.viewId)) {
        const meta = sanitizePaneTabMeta(raw.meta);
        tabs.push({ id: raw.id, kind: "view", viewId: raw.viewId, title: raw.title, ...(meta === undefined ? {} : { meta }) });
        seen.add(raw.id);
      } else if (raw.kind === "file" && typeof raw.path === "string" && raw.path !== "") {
        // dwg/dxf 文件 tab 是坏预览（二进制矢量图纸读不出内容；2026-11-14 起
        // 打开链统一落右栏 CAD 面板）——旧快照残留的这类 tab 净化时丢弃，
        // active/order 由下方 seen 过滤自然收敛。
        // .drawio 同理（2026-11-29 起 openPaneFile 统一落右栏图面面板，
        // drawio viewer 渲染；旧快照残留的文件 tab 净化时丢弃）。
        if (isCadFilePath(raw.path) || isDrawioFilePath(raw.path)) continue;
        const meta = sanitizePaneTabMeta(raw.meta);
        tabs.push({ id: raw.id, kind: "file", path: raw.path, title: raw.title, ...(meta === undefined ? {} : { meta }) });
        seen.add(raw.id);
      }
    }
    return tabs;
  };
  const tabs = sanitizeTabs(rec.tabs);
  const splitOpen = rec.splitOpen === true;
  const splitTabs = splitOpen && Array.isArray(rec.splitTabs) ? sanitizeTabs(rec.splitTabs) : [];
  const order = Array.isArray(rec.order)
    ? rec.order.filter((x): x is string => typeof x === "string" && seen.has(x))
    : [...tabs, ...splitTabs].map((t) => t.id);
  const active = typeof rec.active === "string" && seen.has(rec.active) ? rec.active : tabs[tabs.length - 1]?.id ?? null;
  const splitActive = typeof rec.splitActive === "string" && splitTabs.some((tab) => tab.id === rec.splitActive)
    ? rec.splitActive
    : splitTabs[splitTabs.length - 1]?.id ?? null;
  const rawRatio = typeof rec.splitRatio === "number" && Number.isFinite(rec.splitRatio) ? rec.splitRatio : 0.5;
  return {
    v: 1,
    tabs,
    active,
    order,
    splitOpen,
    splitTabs,
    splitActive,
    focusedPane: splitOpen && rec.focusedPane === "secondary" ? "secondary" : "primary",
    splitRatio: Math.min(0.8, Math.max(0.2, rawRatio)),
    fullscreen: rec.fullscreen === true,
  };
}

function loadPaneTabsSnapshot(key: string): PaneTabsSnapshot {
  try {
    const raw = localStorage.getItem(`${PANE_STORAGE_PREFIX}${key}`);
    if (!raw) return sanitizePaneTabsSnapshot(null);
    return sanitizePaneTabsSnapshot(JSON.parse(raw) as unknown);
  } catch {
    return sanitizePaneTabsSnapshot(null);
  }
}

usePaneTabsStore.subscribe((s) => {
  if (!s.sessionKey) return;
  try {
    localStorage.setItem(
      `${PANE_STORAGE_PREFIX}${s.sessionKey}`,
      JSON.stringify({
        v: 1,
        tabs: s.tabs,
        active: s.active,
        order: s.order,
        splitOpen: s.splitOpen,
        splitTabs: s.splitTabs,
        splitActive: s.splitActive,
        focusedPane: s.focusedPane,
        splitRatio: s.splitRatio,
        fullscreen: s.fullscreen,
      } satisfies PaneTabsSnapshot),
    );
  } catch {
    /* 配额/隐私模式静默 */
  }
});

/** 测试辅助：清空状态（vitest 用例间隔离）。 */
export function resetPaneTabsForTest(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PANE_STORAGE_PREFIX)) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
  usePaneTabsStore.setState({
    tabs: [], active: null, order: [],
    splitOpen: false, splitTabs: [], splitActive: null, focusedPane: "primary", splitRatio: 0.5,
    fullscreen: false, sessionKey: null, reloadTicks: {},
  });
  instanceSeq = 0;
}
