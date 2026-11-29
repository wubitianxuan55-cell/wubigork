// components/memory/types.ts — 共享记忆组件的类型（2026-11-29 记忆体系从零重建）。
//
// 一个浏览组件，四处挂载：中枢（跨板块、跨工作区）与办公 / 文学 / 绘梦面板（本
// 板块）只是取数范围不同。本目录不依赖任何板块的 lib（gaea/、wenxue/ 各有一份桥），
// 只描述数据形状；挂载方把自己的桥当作 MemBridge 传进来（两棵树的方法同名同签名，
// 结构兼容）。字段名与后端 internal/app/gaea_mnemo_bindings.go 的 JSON 一致，
// 可选性更宽。

/** 板块键（与后端 mnemo.Boards 一致）。 */
export type MemSourceKey = "office" | "wenxue" | "huimeng" | "chat";

/** 条目状态：active / pinned / invalid / archived；详情里的旧版本为 history。 */
export type MemStatus = "active" | "pinned" | "invalid" | "archived" | "history";

/** 与各板块 i18n 的 Locale 同值；挂载方把自己的 locale 传进来。 */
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

/** 一条记忆。id = 引用键（文件名，`[MEM:id]` 用），同一可见范围内唯一；dir = 归属
 *  目录键（空 = 板块级，"_unclaimed" = 待认领）。 */
export interface MemEntry {
  source: string;
  id: string;
  title: string;
  summary: string;
  body?: string;
  /** user | feedback | project | reference */
  type?: string;
  tags?: string[];
  board: string;
  dir?: string;
  /** board / workspace / unclaimed */
  level: string;
  /** 工作区路径与名称；对不回已知工作区时只有目录键。 */
  workspace?: string;
  workspaceName?: string;
  workspaceCurrent?: boolean;
  workspaceBucket?: string;
  workspaceUnknown?: boolean;
  /** 运行模式：空 = 通用；cost | proposal */
  mode?: string;
  modeLabel?: string;
  status: string;
  /** 固化：正文进每场会话的前缀。 */
  pinned?: boolean;
  /** manual | agent | imported */
  origin?: string;
  sourceSession?: string;
  useCount?: number;
  createdAt?: string;
  updatedAt?: string;
  lastUsedAt?: string;
  archivedAt?: string;
  invalidAt?: string;
  invalidReason?: string;
  supersededBy?: string;
}

export interface MemFilter {
  sources?: string[];
  /** 工作区路径或目录键；对不回已知归属时返回空页。 */
  workspace?: string;
  /** 直接给目录键（"" = 板块级）。 */
  dirs?: string[];
  mode?: string;
  status?: string;
  type?: string;
  query?: string;
  ids?: string[];
  limit?: number;
  offset?: number;
}

export interface MemPage {
  entries: MemEntry[];
  total: number;
  limit: number;
  offset: number;
  truncated: boolean;
  /** 服务端的降级与不可用说明，原样展示。 */
  notes?: string[];
}

/** 一个归属目录（板块级 / 待认领 / 某个工作区）及其规模。 */
export interface MemWorkspace {
  board: string;
  key: string;
  path?: string;
  name: string;
  level: string;
  live: number;
  total: number;
  current?: boolean;
  hidden?: boolean;
}

export interface MemDoc {
  path: string;
  scope: string;
  body: string;
  bytes: number;
  writable: boolean;
}

export interface MemDocs {
  board: string;
  docs: MemDoc[];
  scopes: { scope: string; path: string }[];
  cwd?: string;
  userDir?: string;
}

/** 检索后端健康。 */
export interface MemHealth {
  embedConfigured: boolean;
  embedModel: string;
  embedAvailable: boolean;
  rerankConfigured: boolean;
  rerankModel: string;
  rerankAvailable: boolean;
  indexed: number;
  vectorized: number;
}

/** MemBridge 是共享组件对后端的全部依赖：形状 = 两棵树桥上的 GaeaMemory* 方法。
 * 挂载方传 `app`（或它的 Pick）即可；测试传内存替身。 */
export interface MemBridge {
  MemorySources(): Promise<MemSource[]>;
  MemoryEntries(f: MemFilter): Promise<MemPage>;
  MemoryEntry(source: string, dir: string, name: string): Promise<{ entry: MemEntry; versions: MemEntry[]; neighbors: MemEntry[] }>;
  MemoryWorkspaces(board: string): Promise<MemWorkspace[]>;
  MemorySave(v: MemEntry): Promise<MemEntry>;
  MemoryRename(source: string, dir: string, name: string, newName: string): Promise<MemEntry>;
  MemoryArchive(source: string, dir: string, name: string): Promise<void>;
  MemoryUnarchive(source: string, dir: string, name: string): Promise<void>;
  MemoryInvalidate(source: string, dir: string, name: string, reason: string, supersededBy: string): Promise<void>;
  MemoryRestore(source: string, dir: string, name: string): Promise<void>;
  MemorySetPinned(source: string, dir: string, name: string, pinned: boolean): Promise<void>;
  MemoryPurge(source: string, dir: string, name: string): Promise<void>;
  MemoryNeighbors(draft: MemEntry): Promise<MemEntry[]>;
}

/** MemAction 是挂载方为一条记忆声明的一个操作。哪里显示哪条记忆，哪里就有它
 * 支持的操作（见 buildMemActions）。 */
export interface MemAction {
  id: string;
  label: string;
  /** 危险动作（彻底删除等）：按钮用语义 danger 色，并与其它动作拉开距离。 */
  danger?: boolean;
  /** 非空表示执行前弹确认，值为确认文案。 */
  confirm?: string;
  disabled?: boolean;
  /** 禁用时给用户看的原因。 */
  reason?: string;
  /** editor=true：这个动作打开行内编辑器，由挂载方的 renderEditor 承接。 */
  editor?: boolean;
  /** 需要用户补一句话（失效原因等）时弹输入框；required=true 时空话不放行。 */
  prompt?: { title: string; placeholder: string; required?: boolean };
  run?: (entry: MemEntry, input?: string) => void | Promise<void>;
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

/** 条目的稳定键：id 只在「板块 + 归属目录」内唯一（不同工作区可同名）。 */
export function entryKey(source: string | undefined, dir: string | undefined, id: string | undefined): string {
  return `${source ?? ""}|${dir ?? ""}|${id ?? ""}`;
}

export function entryKeyOf(e: MemEntry): string {
  return entryKey(e.source, e.dir, e.id);
}

/** 同一条记忆的判定（改名后 id 会变，所以编辑中的条目按引用键比）。 */
export function sameEntry(a: MemEntry | null | undefined, b: MemEntry | null | undefined): boolean {
  return !!a && !!b && a.source === b.source && (a.dir ?? "") === (b.dir ?? "") && a.id === b.id;
}

// ── AI 反馈（开发台账，永不进上下文；2026-11-29 包 1b）──────────────────────
// 与各板块 lib/types/memory.ts 的 AIFeedback* 同形；这里只述一遍数据形状，面板
// （FeedbackPanel）不依赖任何板块的 lib。

/** 一条反馈当时的运行环境。source=program 由程序从会话取；model = 旧库导入的
 *  条目，板块是模型自报的（可能不准）。 */
export interface FbContext {
  source?: string;
  board?: string;
  workspace?: string;
  sessionId?: string;
  model?: string;
  appVersion?: string;
  /** 提交前最近一次失败的工具与报错首行；本轮里出现的次数。 */
  tool?: string;
  error?: string;
  failCount?: number;
}

/** new 待分诊 / triaging 处理中（已登记进批次）/ fixed 已修复 / wontfix 不做 /
 *  duplicate 已并入（列表默认不出现）。 */
export type FbStatus = "new" | "triaging" | "fixed" | "wontfix" | "duplicate";

export interface FbItem {
  id: string;
  title: string;
  detail?: string;
  /** tool-friction | bug | missing-capability | workflow | other */
  category?: string;
  /** low | medium | high */
  severity?: string;
  status: FbStatus;
  /** 去向：提交号或说明。 */
  resolution?: string;
  mergedInto?: string;
  /** 最近一次登记进的批次号。 */
  batch?: string;
  /** model = 模型提交；legacy = 从旧库导入 */
  origin?: string;
  /** 同一工具同一报错第几次出现（0 = 首次）。 */
  occurrences?: number;
  context?: FbContext;
  createdAt: string;
  updatedAt?: string;
}

export interface FbPatch {
  status?: FbStatus;
  resolution?: string;
  category?: string;
  severity?: string;
  title?: string;
  detail?: string;
}

/** 一次批次交接的产物：markdown 由挂载方落盘，只生成、不自动注入任何会话。 */
export interface FbBatch {
  id: string;
  createdAt: string;
  count: number;
  markdown: string;
}

/** 一对疑似重复。 */
export interface FbPair {
  a: string;
  b: string;
  score: number;
}

/** FeedbackBridge 是反馈面板对后端的全部依赖：形状 = 两棵树桥上的 AIFeedback* 方法。 */
export interface FeedbackBridge {
  AIFeedbackList(): Promise<FbItem[]>;
  AIFeedbackSuggestions(): Promise<FbPair[]>;
  AIFeedbackUpdate(id: string, p: FbPatch): Promise<FbItem>;
  AIFeedbackMerge(target: string, ids: string[]): Promise<FbItem>;
  AIFeedbackDelete(id: string): Promise<void>;
  AIFeedbackBatch(ids: string[]): Promise<FbBatch>;
}

/** 反馈属于哪个板块：程序带的优先，旧数据退回模型自报的那一栏。 */
export function fbBoardOf(it: FbItem): string {
  return it.context?.board ?? "";
}

/** 未结 = 待分诊或处理中（还会重复出现的反馈往这些条目上累计）。 */
export function fbIsOpen(it: FbItem): boolean {
  return it.status === "new" || it.status === "triaging";
}

/** 工作区路径的末段当展示名；空值原样返回。 */
export function fbWorkspaceName(path: string | undefined): string {
  if (!path) return "";
  const parts = path.replace(/[\\/]+$/, "").split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

/** 新建条目的空草稿。 */
export function draftEntry(source: string, p: Partial<MemEntry> = {}): MemEntry {
  return { source, board: p.board ?? source, id: "", title: "", summary: "", body: "", type: "project", tags: [], level: "workspace", status: "active", ...p };
}

/** 没填引用键时从标题派生一个：汉字 / 小写字母 / 数字保留，其余压成连字符
 * （后端 NormalizeName 的字符集）。 */
export function suggestName(title: string): string {
  const s = title.trim().toLowerCase().replace(/[^\p{Script=Han}a-z0-9]+/gu, "-").replace(/^-+|-+$/g, "");
  return s.slice(0, 48);
}
