// 右侧面板 Tab 体系声明（办公工作台装配层的轻量 manifest）。
//
// Why: 评审 docs/gaea3-review/03-office-frontend.md 缺陷 4 —— 右侧面板的
// Tab 入口此前散在四处（rightTab 联合类型、App.tsx Tab 按钮条、渲染分支、
// CommandPalette 面板项），新增/调整一个 Tab 要同步改多处且图标映射曾两处
// 不一致（资料/产物在按钮条与命令面板中图标互换）。本文件收敛为单一数据源：
// App.tsx 的 Tab 按钮条、CommandPalette 面板项、激活态判定全部从这里派生。
//
// v3.0.8 曾把子面板按「文件域 / 成果域 / 运行域」归入主 Tab + 第二级小 Tab
// 两级体系；v4.27 用户拍板扁平化为一级 Tab；
// v4.28 A2 追加「浏览器」观察窗 tab（截图步进流 + 操作时间线）；
// v4.53 用户拍板化繁为简：产物与变更直接合并为一个面板。
// 2026-11-13：Agent 编队与任务拓扑已迁主区「编队」标签，右栏「任务」退役。
//
// How to apply: 新增面板 → 在本文件 WORKSPACE_TABS 追加一项（id/label/icon/
// keywords/defaultEnabled），再在 lib/sidebarRegistry.ts 的 RENDERERS 补渲染接线；
// 按钮条 / 设置卡片 / 命令面板零改动。label 与现状一致使用中文（未接 i18n，
// 与既有行为对齐）。

import type { Icon } from "../icons";
import { Blocks, FileText, FolderTree, Gauge, GitBranch, Globe, Layers } from "../icons";
import { readWorkbenchValue, writeWorkbenchValue } from "./workbenchStorage";
import { loadOptionalLayoutSize, saveLayoutSize } from "./layoutPreferences";

/** 子面板（具体功能页）的稳定 id —— App.tsx 的 rightTab 状态直接消费。
 *  v4.23 起不含 stats（曾迁主区「概览」，v4.72 随 tab 删除）；v4.27 起不含 materials/cost
 *  （资料/成本库标签删除）；v4.28 增 browser（浏览器观察窗）；
 *  v4.53 用户拍板化繁为简：产物与变更合并为一个面板。
 *  2026-11-13：任务与 Agent 编队迁主区「编队」，右栏任务退役；2026-12-05：进度计划
 *  页按用户令删除（走完整工作台页）。已退役的存储值（tasks / subagents / schedule）
 *  经 normalizeWorkspaceTabId 收敛回默认「文件」，changes 经别名表收敛到产物页。 */
// v4.86 2b：追加 git（Git 面板最小集，D3 单仓库无 push）——v4.53 合并后首个新一级 Tab。
// v4.525 工具化：CAD 图纸曾降级为办公「工具」入口打开的临时 ToolSheet。
// 2026-11-14 用户拍板回归：CAD 图纸与进度计划重新升为右栏一级 Tab（同时退役
// 两者的 ToolSheet 承载——「CAD 看图」「进度计划」改右栏标签页，办公板块经
// 文件链可直接打开 CAD，见 lib/cadOpen.ts）。cad 沿用 v4.524「可选使用」红线
// defaultEnabled:false（欢迎网格/＋下拉/文件打开链三处入口点击即启用）。
export const WORKSPACE_TAB_IDS = ["files", "deliverables", "browser", "git", "context", "ui", "cad", "drawio"] as const;
export type WorkspaceTabId = (typeof WORKSPACE_TAB_IDS)[number];

export interface WorkspaceTabDef {
  id: WorkspaceTabId;
  /** 按钮条与命令面板共用的显示名。 */
  label: string;
  /** 图标组件引用（渲染时由消费方决定尺寸）。 */
  icon: Icon;
  /** CommandPalette 模糊搜索关键词（中英文）。 */
  keywords: string[];
  /** v4.23 声明式设置：默认是否启用（缺省视为 true；用户开关覆盖之）。 */
  defaultEnabled?: boolean;
}

/** 单一数据源：右侧面板全部一级 Tab 的声明。
 *  产物面板 = 会话产物 + 文件变更上下分区。
 *  defaultEnabled 全 true：v4.23 行为基线（面板全可见），用户经设置卡片停用
 *  后覆盖。 */
export const WORKSPACE_TABS: WorkspaceTabDef[] = [
  // 文件与 Git 两页 2026-12-05 起正文由官方 dsh-better-sidebar 插件画，入口登记保留。
  { id: "files", label: "文件", icon: FolderTree, keywords: ["files", "文件", "工作区", "树"], defaultEnabled: true },
  { id: "deliverables", label: "产物", icon: FileText, keywords: ["deliverables", "产物", "交付", "成果", "变更", "diff", "修改"], defaultEnabled: true },
  // v4.28 A2 浏览器观察窗：受控 Edge 的截图步进流 + 操作时间线（被动观察，
  // 不拉起浏览器；「新 browser_* 工具自动弹出」由 App 经 browserPrefs 接线）。
  { id: "browser", label: "浏览器", icon: Globe, keywords: ["browser", "浏览器", "观察", "网页"], defaultEnabled: true },
  { id: "git", label: "Git", icon: GitBranch, keywords: ["git", "版本", "提交", "分支", "暂存", "diff", "commit", "history"], defaultEnabled: true },
  { id: "context", label: "上下文", icon: Gauge, keywords: ["context", "上下文", "构成", "统计", "演变", "token"], defaultEnabled: true },
  { id: "ui", label: "交互面板", icon: Blocks, keywords: ["genui", "ui", "面板", "交互", "dashboard", "看板", "表单", "卡片"], defaultEnabled: true },
  // 2026-11-14 回归右栏：CAD 图纸识图（解析/图框/问图纸/算量交 AI，cadOpen.ts
  // 让文件 dwg/dxf 点击直达本面板）。可选使用红线：默认不占右栏位。
  { id: "cad", label: "CAD 图纸", icon: Layers, keywords: ["cad", "图纸", "dwg", "dxf", "图框", "看图"], defaultEnabled: false },
  // 图面面板（2026-11-29 用户令「右侧面板加入 drawio viewer，生成后可以打开
  // 流程图」）：diagram_gen/site_plan 的 .drawio 产物经 lib/drawioOpen 直达
  // 本面板，vendored drawio viewer（public/vendor/drawio/，Apache 2.0 只读
  // 上游资产）渲染。可选使用红线同 CAD：defaultEnabled:false，打开链/＋下拉
  // 点击即启用。
  { id: "drawio", label: "图面", icon: Blocks, keywords: ["drawio", "图面", "流程图", "diagram", "布置图", "viewer"], defaultEnabled: false },
];

// 历史持久化值只保留仍可安全映射的别名。tasks/subagents 随右栏任务退役，
// schedule 随右栏进度计划页退役（2026-12-05，改走完整工作台页），都不再映射到另一个
// 面板，避免旧启用开关误伤别的面板。
export const LEGACY_TAB_ALIASES: Readonly<Record<string, WorkspaceTabId>> = {
  changes: "deliverables",
};

/** 字符串 → WorkspaceTabId：先查旧 id 别名（合并前持久化值），再查现行 id。 */
export function normalizeWorkspaceTabId(value: string): WorkspaceTabId | null {
  const aliased = LEGACY_TAB_ALIASES[value];
  if (aliased) return aliased;
  return isWorkspaceTabId(value) ? value : null;
}

/** 默认激活面板（启动即文件面板）。 */
export const DEFAULT_WORKSPACE_TAB: WorkspaceTabId = "files";

/** 字符串 → WorkspaceTabId 类型守卫（用于外来状态/存储值收敛）。 */
export function isWorkspaceTabId(value: string): value is WorkspaceTabId {
  return (WORKSPACE_TAB_IDS as readonly string[]).includes(value);
}

// Runtime extensions must be namespaced so persisted state can distinguish a
// real plugin tab from retired/hand-edited builtin ids such as "cost".
const NAMESPACED_WORKSPACE_VIEW_RE = /^[a-z0-9][a-z0-9._-]{0,63}:[a-z0-9][a-z0-9._:-]{0,63}$/i;

export function isNamespacedWorkspaceViewId(value: string): boolean {
  return NAMESPACED_WORKSPACE_VIEW_RE.test(value);
}

/** Builtin pane view, special subagent pane, or a registered-plugin namespace. */
export function isWorkspaceViewId(value: string): boolean {
  return value === "subagent" || isWorkspaceTabId(value) || isNamespacedWorkspaceViewId(value);
}

// ── 会话隔离（蒸馏 dsh-better-sidebar 布局持久化）────────────────────
// 记住用户上次选中的右侧面板 Tab：重开办公板块/重启应用后恢复，而不是
// 每次回到「文件」。v3.0.8 起支持**按会话**持久化（C3 升级）：有 sessionKey
// 时写入 `gaea.work.rightPanel.v1:<sessionKey>`（切会话/新建/恢复各自恢复
// 面板关注点）；无 sessionKey 时回退全局 key `gaea.work.workspace.rightTab`。
// S2.2 空间分键：旧 key（`gaea.rightPanel.v1:` / `gaea.workspace.rightTab`）
// 只读回退迁移。损坏/非法值经 isWorkspaceTabId 收敛回默认，写失败静默。
const RIGHT_TAB_KEY = "gaea.workspace.rightTab";
const RIGHT_TAB_SESSION_PREFIX = "gaea.rightPanel.v1:";

/** 旧 key（读回退用）：会话级直接拼接（sessionKey 已由 App 侧清洗非法字符）。 */
function legacyRightTabKey(sessionKey?: string): string {
  return sessionKey ? `${RIGHT_TAB_SESSION_PREFIX}${sessionKey}` : RIGHT_TAB_KEY;
}

/** 读取上次选中的面板；无记录/非法值回退默认「文件」。
 *  sessionKey 提供时按会话读取（C3），否则读全局 key（旧版兼容）。
 *  v4.23 起底层走 loadPersistedRightPanelState（v2 JSON 记录 / v1 裸 id 双形状）。 */
export function loadPersistedRightTab(sessionKey?: string): WorkspaceTabId {
  return loadPersistedRightPanelState(sessionKey).tab;
}

/** 记录当前面板选择（切换时由 App 调用）。sessionKey 语义同上。 */
export function savePersistedRightTab(tab: WorkspaceTabId, sessionKey?: string): void {
  writeWorkbenchValue(legacyRightTabKey(sessionKey), tab);
}

// ── v4.23 工作台外壳（对标 dsh-better-sidebar）────────────────────────────
// 借了三个交互形状（学其键设计，不抄代码）：
//   1. 全局宽度键：宽度是布局偏好而非会话内容，最后一次拖拽胜出、跨会话即时
//      跟随（对应其 `dsh-sidebar:v1:width`；这里落 lib/layoutPreferences 的
//      workspacePanelWidth 尺寸——全局 blob，非会话分键）。
//   2. 声明式设置的启用集：每 tab 一个布尔开关（对应其 prefs.tabsEnabled 的
//      booleanMapOf——只留合法 id 的布尔值，缺省 = 清单 defaultEnabled）。
//      启用集同为布局偏好 → 全局键，跨会话跟随；会话记录仅随存快照。
//   3. 宽容 sanitize：持久化值损坏/非法时收敛回默认而非崩溃（对应其
//      sanitizeState：旧形状可读、坏字段逐项兜底、失效激活指针修正）。

/** 右栏宽度下限（px）。 */
export const WORKSPACE_MIN_WIDTH = 280;
/** 右栏宽度上限（px）。v4.27 起放宽（原 720）：Codex 式右侧面板可拖到很宽，
 *  实际可用上限由 App 侧按视口与对话区最小宽度动态钳制（见 startWorkspaceResize）。 */
export const WORKSPACE_MAX_WIDTH = 1600;
/** 右栏默认宽度：对齐 styles.css `.layout` 的 --workspace-width: 340px 基线。 */
export const WORKSPACE_DEFAULT_WIDTH = 340;

/** 宽度钳制（280–1600 取整；拖拽/读档统一走这里）。 */
export function clampWorkspaceWidth(width: number): number {
  return Math.min(WORKSPACE_MAX_WIDTH, Math.max(WORKSPACE_MIN_WIDTH, Math.round(width)));
}

/** 读全局宽度（最后一次拖拽胜出）。全局无记录时回退会话快照，再回退默认。 */
export function loadWorkspaceWidth(sessionWidth?: number | null): number {
  const global = loadOptionalLayoutSize("workspacePanelWidth", clampWorkspaceWidth);
  if (global !== null) return global;
  if (typeof sessionWidth === "number" && Number.isFinite(sessionWidth) && sessionWidth > 0) {
    return clampWorkspaceWidth(sessionWidth);
  }
  return WORKSPACE_DEFAULT_WIDTH;
}

/** 写全局宽度（拖拽松手时调用；钳制后落 layoutPreferences 全局 blob）。 */
export function saveWorkspaceWidth(width: number): void {
  saveLayoutSize("workspacePanelWidth", width, clampWorkspaceWidth);
}

/** 声明式设置的启用覆盖集：id → 布尔；缺省 id = 注册项 defaultEnabled。 */
export type WorkspaceEnabledMap = Record<string, boolean>;

/** 启用集全局键（无会话后缀——学 better-sidebar 全局宽度键的命名位置）。 */
const RIGHT_ENABLED_KEY = "gaea.rightPanel.v1:tabsEnabled";

/** 启用集净化：只保留合法 id 的布尔值（旧 id 先过别名表；坏值逐项丢弃不崩）。 */
export function sanitizeEnabledTabs(value: unknown): WorkspaceEnabledMap {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
  const out: WorkspaceEnabledMap = {};
  for (const [id, flag] of Object.entries(value as Record<string, unknown>)) {
    if (typeof flag === "boolean") {
      const tabId = normalizeWorkspaceTabId(id);
      if (tabId) out[tabId] = flag;
      else if (isNamespacedWorkspaceViewId(id)) out[id] = flag;
    }
  }
  return out;
}

/** 读启用覆盖集（全局键；损坏/非法值收敛回空覆盖 = 全部按默认启用）。 */
export function loadEnabledTabs(): WorkspaceEnabledMap {
  try {
    const raw = readWorkbenchValue(RIGHT_ENABLED_KEY);
    if (raw) return sanitizeEnabledTabs(JSON.parse(raw) as unknown);
  } catch {
    /* 隐私模式/配额/坏 JSON：回退空覆盖 */
  }
  return {};
}

/** 写启用覆盖集（设置开关切换时调用）。 */
export function saveEnabledTabs(map: WorkspaceEnabledMap): void {
  writeWorkbenchValue(RIGHT_ENABLED_KEY, JSON.stringify(map));
}

/** 覆盖集 + 清单默认 → 全量启用表（渲染与派生的权威入参）。
 *  兜底：全部被禁（手改存储/坏数据）时回默认集，右栏永远至少一个可用面板。 */
export function resolveEnabledTabs(overrides: WorkspaceEnabledMap): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const tab of WORKSPACE_TABS) out[tab.id] = overrides[tab.id] ?? tab.defaultEnabled !== false;
  if (!WORKSPACE_TABS.some((tab) => out[tab.id])) {
    // 兜底按清单默认（而非覆盖集——覆盖集正是全禁的来源）
    for (const tab of WORKSPACE_TABS) out[tab.id] = tab.defaultEnabled !== false;
  }
  return out;
}

export interface WorkspaceEnabledEntry {
  readonly id: string;
  readonly defaultEnabled?: boolean;
}

/**
 * Resolve a live registry snapshot against the persisted overrides. Runtime
 * tabs therefore get their own defaults without teaching the storage layer
 * every currently mounted plugin id.
 */
export function resolveEnabledEntries(
  entries: readonly WorkspaceEnabledEntry[],
  overrides: WorkspaceEnabledMap,
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const entry of entries) {
    out[entry.id] = overrides[entry.id] ?? entry.defaultEnabled !== false;
  }
  if (entries.length > 0 && !entries.some((entry) => out[entry.id])) {
    for (const entry of entries) out[entry.id] = entry.defaultEnabled !== false;
    if (!entries.some((entry) => out[entry.id])) {
      out[entries[0].id] = true;
    }
  }
  return out;
}

/** 第一个启用的面板（激活 tab 被停用时的收敛目标，学 sanitizeState 失效指针修正）。 */
export function firstEnabledTab(enabled: Record<string, boolean>): WorkspaceTabId {
  for (const tab of WORKSPACE_TABS) {
    if (enabled[tab.id]) return tab.id;
  }
  return DEFAULT_WORKSPACE_TAB;
}

// ── 会话记录 v2：激活 tab + 启用集快照 + 宽度快照（向后兼容 v1 裸 id）──────
// 旧值 = 裸 tab id 字符串（v4.22 及之前），必须继续可读；新值 = JSON 记录。
// 宽度/启用集的**权威**在全局键（布局偏好跨会话跟随），会话记录只随存快照：
// 全局键缺省时（首次运行/换机器）用会话快照兜底，语义对齐 better-sidebar 的
// 「session state 自带 width，全局宽度键在读档时胜出」。
export interface WorkspacePanelPersistedState {
  /** 记录形状版本。 */
  v: 1;
  /** 激活面板。 */
  tab: WorkspaceTabId;
  /** 启用集快照（null = 未记录；权威值在 RIGHT_ENABLED_KEY 全局键）。 */
  enabled: WorkspaceEnabledMap | null;
  /** 宽度快照（null = 未记录；权威值在 layoutPreferences 全局键）。 */
  width: number | null;
}

const EMPTY_PERSISTED_STATE: WorkspacePanelPersistedState = {
  v: 1,
  tab: DEFAULT_WORKSPACE_TAB,
  enabled: null,
  width: null,
};

/** 逐字段净化一条持久化记录（学 sanitizeState：坏字段回默认，不整体报废）。 */
function sanitizePersistedState(parsed: unknown): WorkspacePanelPersistedState {
  if (parsed === null || typeof parsed !== "object") {
    // 旧形状：裸 tab id 字符串（changes/subagents 别名收敛到合并宿主）
    const bare = typeof parsed === "string" ? normalizeWorkspaceTabId(parsed) : null;
    return bare ? { ...EMPTY_PERSISTED_STATE, tab: bare } : { ...EMPTY_PERSISTED_STATE };
  }
  const rec = parsed as Record<string, unknown>;
  return {
    v: 1,
    // 旧裸 id / 旧记录的 changes/subagents 经别名表收敛到合并宿主 Tab
    tab: (typeof rec.tab === "string" ? normalizeWorkspaceTabId(rec.tab) : null) ?? DEFAULT_WORKSPACE_TAB,
    enabled: rec.enabled === null || rec.enabled === undefined ? null : sanitizeEnabledTabs(rec.enabled),
    width:
      typeof rec.width === "number" && Number.isFinite(rec.width) && rec.width > 0
        ? clampWorkspaceWidth(rec.width)
        : null,
  };
}

/** 读取该会话的右栏布局记录（v2 JSON 记录 / v1 裸 id 旧值 / 损坏值 → 兜底默认）。 */
export function loadPersistedRightPanelState(sessionKey?: string): WorkspacePanelPersistedState {
  try {
    const raw = readWorkbenchValue(legacyRightTabKey(sessionKey));
    if (raw === null) return { ...EMPTY_PERSISTED_STATE };
    try {
      return sanitizePersistedState(JSON.parse(raw) as unknown);
    } catch {
      // 非 JSON：按旧形状（裸 tab id 字符串）收敛
      return sanitizePersistedState(raw);
    }
  } catch {
    return { ...EMPTY_PERSISTED_STATE };
  }
}

/** 写入该会话的右栏布局记录（激活 tab / 启用集 / 宽度变化时由 App 调用）。 */
export function savePersistedRightPanelState(state: WorkspacePanelPersistedState, sessionKey?: string): void {
  writeWorkbenchValue(legacyRightTabKey(sessionKey), JSON.stringify(state));
}

