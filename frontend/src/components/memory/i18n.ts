// components/memory/i18n.ts — 共享记忆组件自带的三语言词典。
//
// 为什么不挂到各板块的 locale 文件：办公（gaea/）与文学（wenxue/）各有一份 i18n
// 拷贝，中枢页面又是硬编码中文。组件自带词典、挂载方只传 locale，三处挂载零改动
// 就能同一种语言；占位符沿用仓内约定的单花括号 {n}。

import type { MemLocale } from "./types";

type Dict = Record<string, string>;

const zh: Dict = {
  allTypes: "全部类型",
  allStatus: "全部状态",
  chipLive: "在用",
  allModes: "全部模式",
  searchPlaceholder: "搜索标题、摘要、正文",
  clearQuery: "清空搜索词",
  clearFilters: "清除筛选",
  loading: "正在读取记忆…",
  refreshing: "正在刷新…",
  emptyFiltered: "没有符合条件的记忆",
  emptyPlain: "这里还没有记忆",
  emptyArchived: "回收站是空的",
  emptyInvalid: "没有失效的记忆",
  errorTitle: "读取失败",
  retry: "重试",
  showing: "显示 {shown} / {total} 条",
  countAll: "共 {total} 条",
  loadMore: "再显示 {more} 条",
  listLabel: "记忆列表",
  detailEmptyTitle: "未选中记忆",
  detailEmptyHint: "在列表里选一条记忆，这里显示归属、正文与来源。",
  backToList: "返回列表",
  workspace: "工作区",
  unknownWorkspace: "待认领",
  currentTag: "当前",
  mode: "模式",
  generalMode: "通用",
  allWorkspaces: "全部归属",
  scopeSession: "板块级 + 本工作区",
  scopeAll: "全部",
  status: "状态",
  type: "类型",
  level: "归属",
  tags: "标签",
  provenance: "来源会话",
  createdAt: "创建",
  updatedAt: "更新",
  lastUsedAt: "最近使用",
  neverUsed: "还没被召回过",
  archivedAt: "移入回收站",
  invalidAt: "失效于",
  invalidReason: "失效原因",
  supersededBy: "被取代于",
  useCount: "使用 {n} 次",
  versions: "旧版本",
  noVersions: "还没有旧版本（内容改过才留版）",
  neighbors: "相近记忆",
  noNeighbors: "没有相近的记忆",
  actions: "操作",
  openInList: "在列表中查看",
  close: "关闭",
  actionFailed: "操作失败",
  confirmOk: "确认",
  confirmCancel: "取消",
  modeCost: "造价",
  modeProposal: "方案",

  // 新建 / 编辑
  newEntry: "记一条",
  edit: "编辑",
  save: "保存",
  saving: "正在保存…",
  cancel: "取消",
  discard: "放弃修改",
  fieldTitle: "标题",
  fieldTitlePh: "一句话说清这条记忆是什么",
  fieldSummary: "摘要",
  fieldSummaryPh: "进会话索引的那一行钩子",
  fieldBody: "正文",
  fieldBodyPh: "写绝对日期，不写「今天 / 最近」；保持中文。",
  fieldName: "引用键",
  fieldNamePh: "留空则从标题派生；汉字 / 小写字母 / 数字 / 连字符",
  fieldPinned: "固化：正文进每场会话的前缀",
  nameTaken: "这个名字在可见范围内已被占用",
  neighborHint: "可见范围里已有相近的记忆",
  editNeighbor: "改为编辑这条",
  stillSave: "仍存为新条",
  requiredTitle: "先写标题",
  jotDown: "记下",
  captureLabel: "便签",
  capturePh: "写下要记住的事…\n第一行是标题；紧接的一行短句是摘要（可省，它进会话索引）；其余是正文。",
  captureHint: "第一行会成为标题",
  moreOptions: "更多选项",
  more: "更多",

  // 操作
  actPin: "固化",
  actUnpin: "取消固化",
  actInvalidate: "标为失效",
  actRestore: "恢复有效",
  actArchive: "移入回收站",
  actUnarchive: "恢复到记忆",
  actPurge: "彻底删除",
  confirmArchive: "移入回收站后不再注入，可随时恢复。",
  confirmUnarchive: "恢复后从下一场会话起重新加载。",
  confirmInvalidate: "标为失效后原文保留、不再注入，可撤销。",
  confirmRestore: "恢复后这条记忆重新生效。",
  confirmPurge: "彻底删除后不可恢复：文件、旧版本与使用计数一并删除。",
  promptInvalidateTitle: "这条记忆为什么失效了？",
  promptInvalidatePh: "写一句原因（必填；原文保留、不再注入，可撤销）",
  doneSaved: "已保存",
  donePurged: "已彻底删除",

  // 状态
  stActive: "活跃",
  stPinned: "已固化",
  stInvalid: "已失效",
  stArchived: "已回收",
  stHistory: "旧版本",

  // 归属
  lvBoard: "板块级",
  lvWorkspace: "工作区",
  lvUnclaimed: "待认领",
  lvCurrentWorkspace: "当前工作区",
  boardLevelHint: "板块级：本板块全部工作区生效",

  // 来源
  ogManual: "手写",
  ogAgent: "模型记下",
  ogImported: "导入",

  tyUser: "用户",
  tyFeedback: "反馈",
  tyProject: "项目",
  tyReference: "参考",

  srcOffice: "办公记忆",
  srcWenxue: "文学记忆",
  srcHuimeng: "绘梦记忆",
  srcChat: "聊天记忆",

  // 面板
  memoryOn: "记忆 开",
  memoryOff: "记忆 关",
  memoryOnHint: "规则文档、固化正文与索引会带入每场会话，并按需召回",
  memoryOffHint: "不注入、不召回；磁盘上的记忆原样保留",
  setFailed: "设置失败，已还原",
  enabledOn: "记忆已开启",
  enabledOff: "记忆已关闭：不注入也不召回（磁盘记忆保留）",
  tabMemory: "记忆",
  tabDocs: "规则文档",
  tabFeedback: "反馈",
  sessionVisible: "本工作区会话可见 {n} 条",

  // 规则文档
  docsTitle: "规则文档",
  docsHint: "AGENTS.md 层级：每场会话开头整篇带入。在这里改，立即写盘。",
  docsScopeUser: "用户级（本板块全部工作区）",
  docsScopeProject: "工作区",
  docsScopeLocal: "本工作区·不入库",
  docsEmpty: "这个范围还没有规则文档",
  docsAppendPh: "追加一行笔记，回车提交",
  docsAppendBtn: "追加",
  docsSave: "保存",
  docsSaved: "已保存",
  docsEngineDown: "引擎未就绪：规则文档随会话加载，先建一个会话",

  // 回收站 / 归属
  recycleTitle: "回收站",
  invalidTitle: "已失效",
  unclaimedTitle: "待认领",
  unclaimedHint: "{n} 条记忆对不回已知工作区（导入时留下）。选一个现在的工作区搬过去，它们才会被那个工作区的会话看到。",
  moveTo: "搬到",
  moveBtn: "移动",
  moveDone: "已移动 {n} 条",
  selectAll: "全选",
  clearSel: "清除选择",
  selected: "已选 {n} 条",

  // 检索后端
  healthTitle: "检索后端",
  healthEmbed: "向量",
  healthRerank: "精排",
  healthOk: "可用",
  healthDown: "未起",
  healthNone: "未配置",
  healthIndexed: "索引 {indexed} 条 · 向量 {vectorized} 条",
  recallTitle: "最近一次召回",
  recallEmpty: "本板块这一场还没有召回",
  recallQuery: "问句",
  recallHits: "命中",
  recallCandidates: "候选 {n} 条",
  noWrites: "只读：这里只能查看，修改请到所属板块。",
};

const en: Dict = {
  allTypes: "All types",
  allStatus: "All statuses",
  chipLive: "In use",
  allModes: "All modes",
  searchPlaceholder: "Search title, summary, body",
  clearQuery: "Clear search",
  clearFilters: "Clear filters",
  loading: "Loading memories…",
  refreshing: "Refreshing…",
  emptyFiltered: "No memories match these filters",
  emptyPlain: "No memories here yet",
  emptyArchived: "The recycle bin is empty",
  emptyInvalid: "No invalidated memories",
  errorTitle: "Failed to load",
  retry: "Retry",
  showing: "Showing {shown} of {total}",
  countAll: "{total} in total",
  loadMore: "Show {more} more",
  listLabel: "Memory list",
  detailEmptyTitle: "No memory selected",
  detailEmptyHint: "Pick a memory from the list to see its ownership, body and origin.",
  backToList: "Back to list",
  workspace: "Workspace",
  unknownWorkspace: "Unclaimed",
  currentTag: "Current",
  mode: "Mode",
  generalMode: "General",
  allWorkspaces: "All owners",
  scopeSession: "Board level + this workspace",
  scopeAll: "All",
  status: "Status",
  type: "Type",
  level: "Ownership",
  tags: "Tags",
  provenance: "Source session",
  createdAt: "Created",
  updatedAt: "Updated",
  lastUsedAt: "Last used",
  neverUsed: "Never recalled",
  archivedAt: "Recycled",
  invalidAt: "Invalidated",
  invalidReason: "Why invalid",
  supersededBy: "Superseded by",
  useCount: "Used {n} times",
  versions: "Previous versions",
  noVersions: "No previous versions yet (kept only when content changes)",
  neighbors: "Similar memories",
  noNeighbors: "No similar memories",
  actions: "Actions",
  openInList: "Open in list",
  close: "Close",
  actionFailed: "Action failed",
  confirmOk: "Confirm",
  confirmCancel: "Cancel",
  modeCost: "Cost",
  modeProposal: "Proposal",

  newEntry: "Jot a memory",
  edit: "Edit",
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  discard: "Discard changes",
  fieldTitle: "Title",
  fieldTitlePh: "One line saying what this memory is",
  fieldSummary: "Summary",
  fieldSummaryPh: "The one-line hook that goes into the session index",
  fieldBody: "Body",
  fieldBodyPh: "Use absolute dates, never \"today / recently\".",
  fieldName: "Reference key",
  fieldNamePh: "Derived from the title when empty; Han / lowercase / digits / hyphen",
  fieldPinned: "Pin: body joins every session prefix",
  nameTaken: "This name is already taken in the visible scope",
  neighborHint: "Similar memories already exist in this scope",
  editNeighbor: "Edit that one instead",
  stillSave: "Save as new anyway",
  requiredTitle: "Write a title first",
  jotDown: "Jot down",
  captureLabel: "Note",
  capturePh: "Write down what to remember…\nFirst line is the title; a short line right after is the summary (optional, it joins the session index); the rest is the body.",
  captureHint: "The first line becomes the title",
  moreOptions: "More options",
  more: "More",

  actPin: "Pin",
  actUnpin: "Unpin",
  actInvalidate: "Mark outdated",
  actRestore: "Restore",
  actArchive: "Move to recycle bin",
  actUnarchive: "Restore to memories",
  actPurge: "Delete permanently",
  confirmArchive: "It stops being injected once recycled; you can restore it any time.",
  confirmUnarchive: "It loads again from the next session.",
  confirmInvalidate: "The text is kept but no longer injected; reversible.",
  confirmRestore: "This memory becomes effective again.",
  confirmPurge: "This cannot be undone: file, previous versions and usage counts are deleted.",
  promptInvalidateTitle: "Why is this memory outdated?",
  promptInvalidatePh: "One line of reason (required; the text is kept, no longer injected, reversible)",
  doneSaved: "Saved",
  donePurged: "Deleted permanently",

  stActive: "Active",
  stPinned: "Pinned",
  stInvalid: "Outdated",
  stArchived: "Recycled",
  stHistory: "Previous version",

  lvBoard: "Board level",
  lvWorkspace: "Workspace",
  lvUnclaimed: "Unclaimed",
  lvCurrentWorkspace: "Current workspace",
  boardLevelHint: "Board level: applies to every workspace of this board",

  ogManual: "Manual",
  ogAgent: "Remembered by model",
  ogImported: "Imported",

  tyUser: "User",
  tyFeedback: "Feedback",
  tyProject: "Project",
  tyReference: "Reference",

  srcOffice: "Office memory",
  srcWenxue: "Wenxue memory",
  srcHuimeng: "Huimeng memory",
  srcChat: "Chat memory",

  memoryOn: "Memory on",
  memoryOff: "Memory off",
  memoryOnHint: "Rule docs, pinned bodies and the index join every session, recalled on demand",
  memoryOffHint: "No injection, no recall; memories on disk are kept",
  setFailed: "Setting failed, restored",
  enabledOn: "Memory enabled",
  enabledOff: "Memory disabled: no injection or recall (files kept)",
  tabMemory: "Memories",
  tabDocs: "Rule docs",
  tabFeedback: "Feedback",
  sessionVisible: "{n} visible to this workspace's session",

  docsTitle: "Rule documents",
  docsHint: "The AGENTS.md hierarchy: loaded whole at the start of every session. Edits here write to disk at once.",
  docsScopeUser: "User level (every workspace of this board)",
  docsScopeProject: "Workspace",
  docsScopeLocal: "This workspace · not stored",
  docsEmpty: "No rule document in this scope yet",
  docsAppendPh: "Append one line, Enter to submit",
  docsAppendBtn: "Append",
  docsSave: "Save",
  docsSaved: "Saved",
  docsEngineDown: "Engine not ready: rule docs load with a session — start one first",

  recycleTitle: "Recycle bin",
  invalidTitle: "Outdated",
  unclaimedTitle: "Unclaimed",
  unclaimedHint: "{n} memories cannot be mapped to a known workspace (left over from import). Move them to a current workspace so its sessions can see them.",
  moveTo: "Move to",
  moveBtn: "Move",
  moveDone: "Moved {n}",
  selectAll: "Select all",
  clearSel: "Clear selection",
  selected: "{n} selected",

  healthTitle: "Retrieval backend",
  healthEmbed: "Embedding",
  healthRerank: "Rerank",
  healthOk: "Up",
  healthDown: "Down",
  healthNone: "Not configured",
  healthIndexed: "{indexed} indexed · {vectorized} vectorized",
  recallTitle: "Last recall",
  recallEmpty: "No recall in this board's session yet",
  recallQuery: "Query",
  recallHits: "Hits",
  recallCandidates: "{n} candidates",
  noWrites: "Read-only here. Make changes in the board that owns this memory.",
};

const zhTW: Dict = {
  ...zh,
  allTypes: "全部類型",
  allStatus: "全部狀態",
  allModes: "全部模式",
  searchPlaceholder: "搜尋標題、摘要、正文",
  clearQuery: "清空搜尋詞",
  clearFilters: "清除篩選",
  loading: "正在讀取記憶…",
  refreshing: "正在重新整理…",
  emptyFiltered: "沒有符合條件的記憶",
  emptyPlain: "這裡還沒有記憶",
  emptyArchived: "回收站是空的",
  emptyInvalid: "沒有失效的記憶",
  errorTitle: "讀取失敗",
  retry: "重試",
  showing: "顯示 {shown} / {total} 條",
  countAll: "共 {total} 條",
  loadMore: "再顯示 {more} 條",
  listLabel: "記憶列表",
  detailEmptyTitle: "未選中記憶",
  detailEmptyHint: "在列表裡選一條記憶，這裡顯示歸屬、正文與來源。",
  backToList: "返回列表",
  workspace: "工作區",
  unknownWorkspace: "待認領",
  currentTag: "目前",
  mode: "模式",
  generalMode: "通用",
  allWorkspaces: "全部歸屬",
  scopeSession: "板塊級 + 本工作區",
  scopeAll: "全部",
  status: "狀態",
  type: "類型",
  level: "歸屬",
  tags: "標籤",
  provenance: "來源會話",
  createdAt: "建立",
  updatedAt: "更新",
  lastUsedAt: "最近使用",
  neverUsed: "还没被召回过",
  archivedAt: "移入回收站",
  invalidAt: "失效於",
  invalidReason: "失效原因",
  supersededBy: "被取代於",
  useCount: "使用 {n} 次",
  versions: "舊版本",
  noVersions: "還沒有舊版本（內容改過才留版）",
  neighbors: "相近記憶",
  actions: "操作",
  openInList: "在列表中檢視",
  actionFailed: "操作失敗",
  confirmOk: "確認",
  confirmCancel: "取消",
  stActive: "活躍",
  stPinned: "已固化",
  stInvalid: "已失效",
  stArchived: "已回收",
  stHistory: "舊版本",
  lvBoard: "板塊級",
  lvWorkspace: "工作區",
  lvUnclaimed: "待認領",
  ogManual: "手寫",
  ogAgent: "模型記下",
  ogImported: "匯入",
  tyUser: "使用者",
  tyFeedback: "回饋",
  tyProject: "專案",
  tyReference: "參考",
  srcOffice: "辦公記憶",
  srcWenxue: "文學記憶",
  srcHuimeng: "繪夢記憶",
  srcChat: "聊天記憶",
  memoryOn: "記憶 開",
  memoryOff: "記憶 關",
  newEntry: "記一條",
  captureLabel: "便簽",
  edit: "編輯",
  save: "儲存",
  saving: "正在儲存…",
  cancel: "取消",
  discard: "放棄修改",
  fieldTitle: "標題",
  fieldSummary: "摘要",
  fieldBody: "正文",
  fieldName: "引用鍵",
  fieldPinned: "固化：正文進每場會話的前綴",
  neighborHint: "可見範圍裡已有相近的記憶",
  editNeighbor: "改為編輯這條",
  stillSave: "仍存為新條",
  requiredTitle: "先寫標題",
  jotDown: "記下",
  captureHint: "第一行會成為標題",
  moreOptions: "更多選項",
  tabMemory: "記憶",
  tabDocs: "規則文件",
  tabFeedback: "回饋",
  docsTitle: "規則文件",
  docsScopeUser: "使用者級（本板塊全部工作區）",
  recycleTitle: "回收站",
  invalidTitle: "已失效",
  unclaimedTitle: "待認領",
  moveTo: "搬到",
  moveBtn: "移動",
  selectAll: "全選",
  clearSel: "清除選擇",
  healthTitle: "檢索後端",
  recallTitle: "最近一次召回",
  recallEmpty: "本板塊這一場還沒有召回",
  recallQuery: "問句",
  recallHits: "命中",
  noWrites: "唯讀：這裡只能檢視，修改請到所屬板塊。",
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
    case "invalid": return t(locale, "stInvalid");
    case "archived": return t(locale, "stArchived");
    case "history": return t(locale, "stHistory");
    default: return t(locale, "stActive");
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

export function levelLabel(locale: MemLocale | undefined, entry: { level?: string; workspaceUnknown?: boolean } | null | undefined): string {
  if (!entry) return "";
  if (entry.workspaceUnknown || entry.level === "unclaimed") return t(locale, "lvUnclaimed");
  if (entry.level === "board") return t(locale, "lvBoard");
  return t(locale, "lvWorkspace");
}

export function originLabel(locale: MemLocale | undefined, origin: string | undefined): string {
  switch (origin) {
    case "agent": return t(locale, "ogAgent");
    case "imported": return t(locale, "ogImported");
    case "manual": return t(locale, "ogManual");
    default: return "";
  }
}

export function sourceFallbackLabel(locale: MemLocale | undefined, key: string | undefined): string {
  switch (key) {
    case "office": return t(locale, "srcOffice");
    case "wenxue": return t(locale, "srcWenxue");
    case "huimeng": return t(locale, "srcHuimeng");
    case "chat": return t(locale, "srcChat");
    default: return key ?? "";
  }
}

export function modeLabel(locale: MemLocale | undefined, mode: string | undefined): string {
  switch (mode) {
    case "cost": return t(locale, "modeCost");
    case "proposal": return t(locale, "modeProposal");
    case "": case undefined: return t(locale, "generalMode");
    default: return mode;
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
