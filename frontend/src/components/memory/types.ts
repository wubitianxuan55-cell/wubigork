// components/memory/types.ts — 共享记忆浏览组件的类型（2026-11-28 记忆中枢重构·包1）。
//
// 「记忆」此前被写了四遍：办公面板、文学面板、聊天弹窗、中枢三个库页各有一套
// 列表与详情。本目录是那一个共享组件：中枢与各板块都只是挂载点（板块 = 本来源、
// 本工作区；中枢 = 跨来源、跨工作区）。
//
// 本文件刻意不依赖任何板块的 lib（gaea/、wenxue/ 各有一份桥与类型），只描述数据
// 形状。字段名与后端 internal/gaea/memhub 的 JSON 一致，可选性更宽——挂载方把
// WireShape 别名（gaea/lib/types 的 MemEntry 等）直接传进来即可，靠结构兼容对接。

/** 记忆来源键（与后端 memhub.Source* 常量一致，closed set）。 */
export type MemSourceKey = "office" | "office-docs" | "profile" | "wenxue" | "whisper";

/** 条目状态（后端 memhub.Status* 的 closed set）。 */
export type MemStatus = "active" | "pinned" | "decaying" | "invalid" | "archived";

export type MemSpace = "work" | "play" | "shared";
/** 与 gaea/lib/i18n 的 Locale 同值；挂载方把自己的 locale 传进来。 */
export type MemLocale = "zh" | "en" | "zh-TW";

export interface MemSource {
  key: string;
  board: string;
  label: string;
  space: string;
  available: boolean;
  /** 来源能力声明：这个库本身支持写。某次挂载是否放开写由挂载点决定。 */
  writable: boolean;
  count: number;
  storeDir?: string;
  note?: string;
}

/** 各来源归一后的记忆条目。 */
export interface MemEntry {
  source: string;
  id: string;
  title: string;
  summary: string;
  body?: string;
  type?: string;
  kind?: string;
  tags?: string[];
  board: string;
  /** 归属：工作区路径与名称；对不回已知工作区时只有桶键。 */
  workspace?: string;
  workspaceName?: string;
  workspaceCurrent?: boolean;
  workspaceBucket?: string;
  workspaceUnknown?: boolean;
  mode?: string;
  modeLabel?: string;
  space?: string;
  /** active / pinned / decaying / invalid / archived（后端 closed set；这里留宽以兼容线格式的 string）。 */
  status: string;
  pinned?: boolean;
  /** 聊天来源专属。 */
  persona?: string;
  personaName?: string;
  domain?: string;
  subcategory?: string;
  weight?: number;
  confidence?: number;
  tier?: string;
  createdAt?: string;
  updatedAt?: string;
  lastUsedAt?: string;
  archivedAt?: string;
  sourceSession?: string;
  sourceMessage?: string;
}

export interface MemFilter {
  sources?: string[];
  workspace?: string;
  mode?: string;
  space?: string;
  status?: string;
  type?: string;
  kind?: string;
  query?: string;
  ids?: string[];
  persona?: string;
  limit?: number;
  offset?: number;
}

export interface MemPage {
  entries: MemEntry[];
  total: number;
  limit: number;
  offset: number;
  truncated: boolean;
  notes?: string[];
}

/** MemAction 是挂载方为一条记忆声明的一个操作。操作按来源声明一次（见各挂载点
 * 的 actions 表），哪里显示哪条记忆，哪里就有它支持的操作。 */
export interface MemAction {
  id: string;
  label: string;
  /** 危险动作（删除等）：按钮用语义 danger 色，并与其它动作拉开距离。 */
  danger?: boolean;
  /** 非空表示执行前弹确认，值为确认文案。 */
  confirm?: string;
  disabled?: boolean;
  /** 禁用时给用户看的原因。 */
  reason?: string;
  /** editor=true：这个动作打开行内编辑器，由挂载方的 renderEditor 承接。 */
  editor?: boolean;
  run?: (entry: MemEntry) => void | Promise<void>;
}

export type MemEntriesStatus = "loading" | "empty" | "error" | "ready";

export interface MemEntriesState {
  status: MemEntriesStatus;
  /** 已有数据、正在按新条件重取。 */
  fetching: boolean;
  entries: MemEntry[];
  total: number;
  /** 服务端的降级与不可用说明，原样展示。 */
  notes: string[];
  error: string;
  reload: () => void;
}

/** 条目的稳定键：id 只在来源内唯一。 */
export function entryKey(source: string | undefined, id: string | undefined): string {
  return `${source ?? ""}:${id ?? ""}`;
}

export function entryKeyOf(e: MemEntry): string {
  return entryKey(e.source, e.id);
}
