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
  /** 视图级附加状态（浏览器当前 URL；子代理 pane=会话 ref）。 */
  meta?: { url?: string; subagentRef?: string };
}

export interface PaneTabsState {
  /** 打开顺序 = tab 条顺序；空数组 = 欢迎卡片态。 */
  tabs: PaneTab[];
  /** 当前激活 tab id；不在 tabs 内为坏指针（收敛到末位）。 */
  active: string | null;
  /** 最近激活序（关闭时选邻、未来 LRU 用；单调递增）。 */
  order: string[];
  /** 当前会话 key（null = 未绑定，欢迎态不落盘）。 */
  sessionKey: string | null;
  /**
   * U4 写后预览实时跟随：每路径刷新序号（键 = normalizePreviewPath(path)）。
   * 递增即请求该路径「已打开」的预览静默重载（pane 文件 tab 与主区大预览共用
   * 同一刷新总线；FilePreview 以 reloadSignal prop 消费）。会话瞬态，不落盘。
   */
  reloadTicks: Record<string, number>;
  /** 打开视图 tab：同 viewId 已开则激活，否则追加激活。 */
  openView: (viewId: string, title: string) => void;
  /** 打开子代理会话 pane tab（2026-11-18，dsh S4「在侧边栏打开」）：每 ref
      单实例去重激活；内容=SubagentThread 右栏形态（WorkspacePane 特例渲染，
      不走静态注册表——本 tab 由目录树按 ref 动态开）。 */
  openSubagentPane: (ref: string, title: string) => void;
  /**
   * 打开一个多实例视图 tab（官方 better-sidebar 插件的多页类型，如侧聊多页模式）：
   * 同一 viewId 每开一次都是新 tab，id 带 `#序号` 后缀区分；回新 tab 的 id。
   */
  openViewInstance: (viewId: string, title: string) => string;
  /** 打开文件 tab：同路径已开则激活，否则追加激活。 */
  openFile: (path: string, title: string) => void;
  /** 请求刷新某路径的已打开预览（App 从写类工具成功回执派生，经防抖调度器调进）。 */
  requestReload: (path: string) => void;
  /** 关闭 tab：激活相邻（先右后左）；关唯一 tab 回空（欢迎态）。 */
  close: (id: string) => void;
  /** 激活已开 tab。 */
  activate: (id: string) => void;
  /** 绑定会话（key 变化时读档；null = 欢迎态不落盘）。 */
  setSessionKey: (key: string | null) => void;
  /** 更新某 tab 的视图附加状态（浏览器 URL 等；不存在 no-op）。 */
  updateTabUrl: (id: string, url: string) => void;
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

export const usePaneTabsStore = create<PaneTabsState>()((set, get) => ({
  tabs: [],
  active: null,
  order: [],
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

  openView: (viewId, title) => {
    if (!viewId) return;
    const { tabs, order } = get();
    const id = `view:${viewId}`;
    const existing = tabs.find((t) => t.id === id);
    if (existing) {
      set({ active: id, order: touch(order, id) });
      return;
    }
    const tab: PaneTab = { id, kind: "view", viewId, title };
    set({
      tabs: [...tabs, tab],
      active: id,
      order: touch(order, id),
    });
  },

  openSubagentPane: (ref, title) => {
    if (!ref) return;
    const { tabs, order } = get();
    const id = `sub:${ref}`;
    const existing = tabs.find((t) => t.id === id);
    if (existing) {
      set({ active: id, order: touch(order, id) });
      return;
    }
    const tab: PaneTab = { id, kind: "view", viewId: "subagent", title, meta: { subagentRef: ref } };
    set({
      tabs: [...tabs, tab],
      active: id,
      order: touch(order, id),
    });
  },

  openViewInstance: (viewId, title) => {
    if (!viewId) return "";
    const { tabs, order } = get();
    // 序号单调递增（重启后从 1 起），再避开持久化恢复出来的旧 id——不复用已关 tab 的 id，
    // 右栏对账层按 id 记映射，复用会让新 tab 顶到旧映射上。
    let seq = instanceSeq + 1;
    while (tabs.some((t) => t.id === `view:${viewId}#${seq}`)) seq += 1;
    instanceSeq = seq;
    const id = `view:${viewId}#${seq}`;
    const tab: PaneTab = { id, kind: "view", viewId, title };
    set({
      tabs: [...tabs, tab],
      active: id,
      order: touch(order, id),
    });
    return id;
  },

  openFile: (path, title) => {
    if (!path) return;
    // v4.439 修复「首页最近文档不更新」：pane 文件页签是资源管理器行点击 /
    // 产物 / 变更 / Git 行内打开的统一入口（此前只开页签、不入最近文档，
    // 只有「右键预览 / 引用 @」才记账）——打开即记 lib/recentFiles 单源，
    // 首页卡片与办公「最近」条订阅同一事件即时刷新。
    recordRecentFile(path, title);
    const { tabs, order } = get();
    const id = `file:${path}`;
    const existing = tabs.find((t) => t.id === id);
    if (existing) {
      set({ active: id, order: touch(order, id) });
      return;
    }
    const tab: PaneTab = { id, kind: "file", path, title };
    set({
      tabs: [...tabs, tab],
      active: id,
      order: touch(order, id),
    });
  },

  close: (id) => {
    const { tabs, active, order } = get();
    const idx = tabs.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const next = tabs.filter((t) => t.id !== id);
    const nextOrder = order.filter((x) => x !== id);
    let nextActive: string | null = null;
    if (active === id && next.length > 0) {
      // 先右邻；原为末位则取左邻（与 EditorTabs 关闭语义一致）
      nextActive = next[Math.min(idx, next.length - 1)]?.id ?? null;
    } else if (active !== id) {
      nextActive = active;
    }
    set({ tabs: next, active: nextActive, order: nextOrder });
  },

  activate: (id) => {
    const { tabs, active, order } = get();
    if (!tabs.some((t) => t.id === id)) return;
    if (active !== id) {
      set({ active: id, order: touch(order, id) });
    }
  },

  setSessionKey: (key) => {
    const current = get().sessionKey;
    const norm = key ? key.replace(/[\\/:*?"<>|]/g, "_") : null;
    if (norm === current) return;
    if (norm === null) {
      set({ tabs: [], active: null, order: [], sessionKey: null, reloadTicks: {} });
      return;
    }
    const saved = loadPaneTabsSnapshot(norm);
    set({
      tabs: saved.tabs,
      active: saved.active,
      order: saved.order,
      sessionKey: norm,
      reloadTicks: {}, // 会话切换清刷新序号：新会话文件 tab 全新挂载，无需跟随
    });
  },

  updateTabUrl: (id, url) => {
    const { tabs } = get();
    const next = tabs.map((t) => (t.id === id ? { ...t, meta: { ...t.meta, url } } : t));
    if (next.some((t, i) => t !== tabs[i])) {
      set({ tabs: next });
    }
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
      const tabs = s.tabs.map((tab) => {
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
      if (!changed) return {};
      const order = s.order.map((id) => remap.get(id) ?? id);
      const active = s.active ? remap.get(s.active) ?? s.active : s.active;
      const reloadTicks: Record<string, number> = {};
      for (const [key, value] of Object.entries(s.reloadTicks)) {
        const nextPath = matches(key);
        reloadTicks[normalizePreviewPath(nextPath ?? key)] = value;
      }
      return { tabs, order, active, reloadTicks };
    });
  },

  removePath: (rel) => {
    const prefix = rel.replace(/\\/g, "/").replace(/\/+$/, "");
    if (!prefix) return;
    set((s) => {
      const removed = new Set(
        s.tabs
          .filter((tab) => {
            if (tab.kind !== "file" || !tab.path) return false;
            const path = tab.path.replace(/\\/g, "/");
            return path === prefix || path.startsWith(prefix + "/");
          })
          .map((tab) => tab.id),
      );
      if (removed.size === 0) return {};
      const tabs = s.tabs.filter((tab) => !removed.has(tab.id));
      let active = s.active;
      if (active && removed.has(active)) {
        const oldIndex = s.tabs.findIndex((tab) => tab.id === active);
        const next = tabs[Math.min(Math.max(oldIndex, 0), tabs.length - 1)];
        active = next?.id ?? null;
      }
      const reloadTicks: Record<string, number> = {};
      for (const [key, value] of Object.entries(s.reloadTicks)) {
        const normalized = key.replace(/\\/g, "/");
        if (normalized === prefix || normalized.startsWith(prefix + "/")) continue;
        reloadTicks[key] = value;
      }
      return {
        tabs,
        order: s.order.filter((id) => !removed.has(id)),
        active,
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
}

/** 净化一条持久化快照：非法视图 id / 坏形状逐条丢弃，不整体报废。 */
export function sanitizePaneTabsSnapshot(value: unknown): PaneTabsSnapshot {
  const empty: PaneTabsSnapshot = { v: 1, tabs: [], active: null, order: [] };
  if (value === null || typeof value !== "object" || Array.isArray(value)) return empty;
  const rec = value as Record<string, unknown>;
  if (!Array.isArray(rec.tabs)) return empty;
  const tabs: PaneTab[] = [];
  const seen = new Set<string>();
  for (const item of rec.tabs) {
    if (item === null || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    if (typeof raw.id !== "string" || typeof raw.title !== "string" || seen.has(raw.id)) continue;
    if (raw.kind === "view" && typeof raw.viewId === "string" && isWorkspaceViewId(raw.viewId)) {
      const rawMeta = raw.meta !== null && typeof raw.meta === "object" ? (raw.meta as Record<string, unknown>) : undefined;
      const meta: { url?: string; subagentRef?: string } = {};
      if (typeof rawMeta?.url === "string") meta.url = rawMeta.url;
      // subagentRef 是 SubagentPaneChat 的取数键——净化丢它=页签在而窗渲染不出。
      if (typeof rawMeta?.subagentRef === "string") meta.subagentRef = rawMeta.subagentRef;
      tabs.push({ id: raw.id, kind: "view", viewId: raw.viewId, title: raw.title, ...(Object.keys(meta).length ? { meta } : {}) });
      seen.add(raw.id);
    } else if (raw.kind === "file" && typeof raw.path === "string" && raw.path !== "") {
      // dwg/dxf 文件 tab 是坏预览（二进制矢量图纸读不出内容；2026-11-14 起
      // 打开链统一落右栏 CAD 面板）——旧快照残留的这类 tab 净化时丢弃，
      // active/order 由下方 seen 过滤自然收敛。
      // .drawio 同理（2026-11-29 起 openPaneFile 统一落右栏图面面板，
      // drawio viewer 渲染；旧快照残留的文件 tab 净化时丢弃）。
      if (isCadFilePath(raw.path) || isDrawioFilePath(raw.path)) continue;
      tabs.push({ id: raw.id, kind: "file", path: raw.path, title: raw.title });
      seen.add(raw.id);
    }
  }
  const order = Array.isArray(rec.order)
    ? rec.order.filter((x): x is string => typeof x === "string" && seen.has(x))
    : tabs.map((t) => t.id);
  const active = typeof rec.active === "string" && seen.has(rec.active) ? rec.active : tabs[tabs.length - 1]?.id ?? null;
  return { v: 1, tabs, active, order };
}

function loadPaneTabsSnapshot(key: string): PaneTabsSnapshot {
  try {
    const raw = localStorage.getItem(`${PANE_STORAGE_PREFIX}${key}`);
    if (!raw) return { v: 1, tabs: [], active: null, order: [] };
    return sanitizePaneTabsSnapshot(JSON.parse(raw) as unknown);
  } catch {
    return { v: 1, tabs: [], active: null, order: [] };
  }
}

usePaneTabsStore.subscribe((s) => {
  if (!s.sessionKey) return;
  try {
    localStorage.setItem(
      `${PANE_STORAGE_PREFIX}${s.sessionKey}`,
      JSON.stringify({ v: 1, tabs: s.tabs, active: s.active, order: s.order } satisfies PaneTabsSnapshot),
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
  usePaneTabsStore.setState({ tabs: [], active: null, order: [], sessionKey: null, reloadTicks: {} });
  instanceSeq = 0;
}
