// components/memory/i18n.ts — 共享记忆浏览组件自带的三语言词典。
//
// 为什么不挂到各板块的 locale 文件：办公（gaea/）与文学（wenxue/）各有一份 i18n
// 拷贝，中枢页面又是硬编码中文。组件自带词典、挂载方只传 locale，三处挂载零改动
// 就能同一种语言；占位符沿用仓内约定的单花括号 {n}。

import type { MemLocale } from "./types";

type Dict = Record<string, string>;

const zh: Dict = {
  allTypes: "全部类型",
  allStatus: "全部状态",
  allModes: "全部模式",
  allPersonas: "全部人格",
  searchPlaceholder: "搜索标题、摘要、正文",
  clearQuery: "清空搜索词",
  clearFilters: "清除筛选",
  loading: "正在读取记忆…",
  refreshing: "正在刷新…",
  emptyFiltered: "没有符合条件的记忆",
  emptyPlain: "这里还没有记忆",
  errorTitle: "读取失败",
  retry: "重试",
  showing: "显示 {shown} / {total} 条",
  countAll: "共 {total} 条",
  loadMore: "再显示 {more} 条",
  listLabel: "记忆列表",
  detailEmptyTitle: "未选中记忆",
  detailEmptyHint: "在列表里选一条记忆，这里显示归属、正文与来源。",
  backToList: "返回列表",
  readonlyNote: "只读：这里只能查看，修改请到所属板块。",
  workspace: "工作区",
  unknownWorkspace: "对不回已知工作区",
  currentTag: "当前",
  mode: "模式",
  generalMode: "通用",
  space: "空间",
  status: "状态",
  type: "类型",
  kind: "类别",
  tags: "标签",
  summary: "摘要",
  body: "正文",
  provenance: "来源",
  createdAt: "创建",
  updatedAt: "更新",
  lastUsedAt: "最近使用",
  archivedAt: "归档于",
  persona: "人格",
  domain: "领域",
  confidence: "置信度",
  weight: "权重",
  tier: "层级",
  notes: "说明",
  actions: "操作",
  openInList: "在列表中查看",
  actionFailed: "操作失败",
  confirmOk: "确认",
  confirmCancel: "取消",
  modeCost: "造价",
  modeProposal: "方案",

  stActive: "活跃",
  stPinned: "已固化",
  stDecaying: "衰减中",
  stInvalid: "已失效",
  stArchived: "已归档",

  spWork: "工位",
  spPlay: "乐园",
  spShared: "共享",

  tyUser: "用户",
  tyFeedback: "反馈",
  tyProject: "项目",
  tyReference: "参考",

  kdSemantic: "事实",
  kdEpisodic: "经历",
  kdProcedural: "规矩",
  kdDoc: "文档",

  srcOffice: "办公记忆",
  srcDocs: "板块脑文档",
  srcProfile: "用户画像",
  srcWenxue: "图文记忆",
  srcWhisper: "聊天记忆",
};

const en: Dict = {
  allTypes: "All types",
  allStatus: "All statuses",
  allModes: "All modes",
  allPersonas: "All personas",
  searchPlaceholder: "Search title, summary, body",
  clearQuery: "Clear search",
  clearFilters: "Clear filters",
  loading: "Loading memories…",
  refreshing: "Refreshing…",
  emptyFiltered: "No memories match these filters",
  emptyPlain: "No memories here yet",
  errorTitle: "Failed to load",
  retry: "Retry",
  showing: "Showing {shown} of {total}",
  countAll: "{total} in total",
  loadMore: "Show {more} more",
  listLabel: "Memory list",
  detailEmptyTitle: "No memory selected",
  detailEmptyHint: "Pick a memory from the list to see its ownership, body and origin.",
  backToList: "Back to list",
  readonlyNote: "Read-only here. Make changes in the board that owns this memory.",
  workspace: "Workspace",
  unknownWorkspace: "Not a known workspace",
  currentTag: "Current",
  mode: "Mode",
  generalMode: "General",
  space: "Space",
  status: "Status",
  type: "Type",
  kind: "Kind",
  tags: "Tags",
  summary: "Summary",
  body: "Body",
  provenance: "Origin",
  createdAt: "Created",
  updatedAt: "Updated",
  lastUsedAt: "Last used",
  archivedAt: "Archived",
  persona: "Persona",
  domain: "Domain",
  confidence: "Confidence",
  weight: "Weight",
  tier: "Tier",
  notes: "Notes",
  actions: "Actions",
  openInList: "Open in list",
  actionFailed: "Action failed",
  confirmOk: "Confirm",
  confirmCancel: "Cancel",
  modeCost: "Cost",
  modeProposal: "Proposal",

  stActive: "Active",
  stPinned: "Pinned",
  stDecaying: "Decaying",
  stInvalid: "Invalidated",
  stArchived: "Archived",

  spWork: "Work",
  spPlay: "Play",
  spShared: "Shared",

  tyUser: "User",
  tyFeedback: "Feedback",
  tyProject: "Project",
  tyReference: "Reference",

  kdSemantic: "Fact",
  kdEpisodic: "Episode",
  kdProcedural: "Rule",
  kdDoc: "Document",

  srcOffice: "Office memory",
  srcDocs: "Board brain docs",
  srcProfile: "User profile",
  srcWenxue: "Wenxue memory",
  srcWhisper: "Chat memory",
};

const zhTW: Dict = {
  ...zh,
  allTypes: "全部類型",
  allStatus: "全部狀態",
  allModes: "全部模式",
  allPersonas: "全部人格",
  searchPlaceholder: "搜尋標題、摘要、正文",
  clearQuery: "清空搜尋詞",
  clearFilters: "清除篩選",
  loading: "正在讀取記憶…",
  refreshing: "正在重新整理…",
  emptyFiltered: "沒有符合條件的記憶",
  emptyPlain: "這裡還沒有記憶",
  errorTitle: "讀取失敗",
  retry: "重試",
  showing: "顯示 {shown} / {total} 條",
  countAll: "共 {total} 條",
  loadMore: "再顯示 {more} 條",
  listLabel: "記憶列表",
  detailEmptyTitle: "未選中記憶",
  detailEmptyHint: "在列表裡選一條記憶，這裡顯示歸屬、正文與來源。",
  backToList: "返回列表",
  readonlyNote: "唯讀：這裡只能檢視，修改請到所屬板塊。",
  workspace: "工作區",
  unknownWorkspace: "對不回已知工作區",
  currentTag: "目前",
  mode: "模式",
  generalMode: "通用",
  space: "空間",
  status: "狀態",
  type: "類型",
  kind: "類別",
  tags: "標籤",
  summary: "摘要",
  body: "正文",
  provenance: "來源",
  createdAt: "建立",
  updatedAt: "更新",
  lastUsedAt: "最近使用",
  archivedAt: "封存於",
  persona: "人格",
  domain: "領域",
  confidence: "信心度",
  weight: "權重",
  tier: "層級",
  notes: "說明",
  actions: "操作",
  openInList: "在列表中檢視",
  actionFailed: "操作失敗",
  stActive: "活躍",
  stPinned: "已固化",
  stDecaying: "衰減中",
  stInvalid: "已失效",
  stArchived: "已封存",
  tyUser: "使用者",
  tyFeedback: "回饋",
  tyProject: "專案",
  tyReference: "參考",
  kdSemantic: "事實",
  kdEpisodic: "經歷",
  kdProcedural: "規矩",
  kdDoc: "文件",
  srcOffice: "辦公記憶",
  srcDocs: "板塊腦文件",
  srcProfile: "使用者畫像",
  srcWenxue: "圖文記憶",
  srcWhisper: "聊天記憶",
};

const dicts: Record<MemLocale, Dict> = { zh, en, "zh-TW": zhTW };

/** t 取词条；缺词条时回落中文，再回落键名（不让界面出现空标签）。 */
export function t(locale: MemLocale | undefined, key: string, vars?: Record<string, string | number>): string {
  const d = dicts[locale ?? "zh"] ?? zh;
  let s = d[key] ?? zh[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}

export function statusLabel(locale: MemLocale | undefined, status: string | undefined): string {
  switch (status) {
    case "pinned": return t(locale, "stPinned");
    case "decaying": return t(locale, "stDecaying");
    case "invalid": return t(locale, "stInvalid");
    case "archived": return t(locale, "stArchived");
    default: return t(locale, "stActive");
  }
}

export function spaceLabel(locale: MemLocale | undefined, space: string | undefined): string {
  switch (space) {
    case "play": return t(locale, "spPlay");
    case "shared": return t(locale, "spShared");
    default: return t(locale, "spWork");
  }
}

export function typeLabel(locale: MemLocale | undefined, type: string | undefined): string {
  switch (type) {
    case "user": return t(locale, "tyUser");
    case "feedback": return t(locale, "tyFeedback");
    case "project": return t(locale, "tyProject");
    case "reference": return t(locale, "tyReference");
    default: return type ?? "";
  }
}

export function kindLabel(locale: MemLocale | undefined, kind: string | undefined): string {
  switch (kind) {
    case "semantic": return t(locale, "kdSemantic");
    case "episodic": return t(locale, "kdEpisodic");
    case "procedural": return t(locale, "kdProcedural");
    case "doc": return t(locale, "kdDoc");
    default: return kind ?? "";
  }
}

export function sourceFallbackLabel(locale: MemLocale | undefined, key: string | undefined): string {
  switch (key) {
    case "office": return t(locale, "srcOffice");
    case "office-docs": return t(locale, "srcDocs");
    case "profile": return t(locale, "srcProfile");
    case "wenxue": return t(locale, "srcWenxue");
    case "whisper": return t(locale, "srcWhisper");
    default: return key ?? "";
  }
}

/** fmtTime 把 RFC3339 时间串换成简短的本地写法；空值给回 em dash。 */
export function fmtTime(iso: string | undefined, locale: MemLocale | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(locale ?? "zh", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}
