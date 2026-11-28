import type { WireShape } from "./shared";
import type { app as AppModels, memhub as MemHubModels } from "../../../../wailsjs/go/models";

// Memory panel payloads (desktop/app.go MemoryView).
export type MemoryDoc = WireShape<AppModels.MemoryDoc>;

export type MemoryFact = WireShape<AppModels.MemoryFact>;

export type MemoryScope = WireShape<AppModels.MemoryScope>;

export interface MemoryView {
  docs: MemoryDoc[];
  facts: MemoryFact[];
  scopes: MemoryScope[];
  storeDir: string;
  available: boolean;
  enabled?: boolean; // 记忆开关（当前生效值）
  dreamMode?: string; // 自动做梦模式（off/suggest/auto，v4.377 建议制默认 suggest）
  archives?: MemoryArchive[];
}
export interface MemoryArchive {
  name: string;
  title?: string;
  description: string;
  type: string;
  body: string;
  path?: string;
  archivedAt?: string;
}

// MemoryArchivedView 是办公记忆归档列表中的一条（GaeaMemoryArchivedList）：
// 归档超过 90 天的事实为硬删除候选（GaeaMemoryCleanupArchived 清理）。
export type MemoryArchivedView = WireShape<AppModels.MemoryArchivedView>;


export type MemoryLifecycleView = WireShape<AppModels.MemoryLifecycleView>;

// MemoryRecallHit / MemoryRecallView 星云召回（GaeaMemoryRecall，Nebula Memory
// 蒸馏 P1 四臂融合）：词法 lexical / 语义 semantic / 图谱 graph / 置顶 pinned，
// 命中带臂归因（可解释 wire 面）；degraded 如实标注本次降级臂（无 embedder 等）。
// 手写接口（MemoryEvalReport 先例：不依赖 wailsjs 生成物，防包环）。
export interface MemoryRecallHit {
  name: string;
  title: string;
  kind: string;
  type: string;
  space: string;
  preview: string;
  score: number;
  arms: string[];
  pinned: boolean;
}
export interface MemoryRecallView {
  query: string;
  total: number;
  hits: MemoryRecallHit[];
  degraded?: Record<string, string>;
}

// MemoryEvalReport 是记忆注入体检报告（GaeaMemoryEvalRun，市场调研候选2）。
// 手写接口（wailsjs models 为生成物不随源入库，MemoryArchivedPage 同口径）。
// 2026-11-25：体检对象收成记忆索引一块（晨报预载/项目本体两块已停注）。
export interface MemoryEvalReport {
  memoryEnabled: boolean;
  spaceModeOn: boolean;
  indexPresent: boolean;
  indexBytes: number;
  indexBudget: number;
  entryCount: number;
  truncated: boolean;
  pinnedTotal: number;
  pinnedInIndex: number;
  missingPinned?: string[];
  violations?: string[];
  passed: boolean;
  note?: string;
}

// MemoryArchivedPage 是归档列表分页结果（GaeaMemoryArchivedList）。
export interface MemoryArchivedPage {
  items: MemoryArchivedView[];
  total: number;
  limit: number;
  offset: number;
  /** 归档保留期（天），后端 gaea_memory_lifecycle.go RetentionDays 下发；mock 未带时 UI 回退 90 */
  retentionDays?: number;
}

export interface MemorySuggestion {
  id: string;
  name: string;
  title?: string;
  description: string;
  type: string;
  body: string;
  reason: string;
  evidence: string[];
}

export interface SkillSuggestion {
  id: string;
  name: string;
  description: string;
  scope: string;
  body: string;
  reason: string;
  evidence: string[];
}

export type MemorySuggestionsView = WireShape<AppModels.MemorySuggestionsView>;

// ── 记忆中枢（Memory Hub）类型 ──────────────────────────────────────

// ProfileFactView 主脑全局画像事实（跨板块共享的用户画像）。
export type ProfileFactView = WireShape<AppModels.ProfileFactView>;
// MemoryHubOverview 记忆中枢聚合总览。
export type MemoryHubOverview = WireShape<AppModels.MemoryHubOverview>;

// ── 数据库存档（v4.479：本设备聊天记录与上传文件管理）────────────────
// 手写接口（MemoryEvalReport 先例：不依赖 wailsjs 生成物，防包环）。

// DatabaseProjectStats 一个工作区的数据库存档统计。
export interface DatabaseProjectStats {
  path: string;
  name: string;
  current: boolean;
  sessionCount: number; // 活跃会话（.jsonl，不含归档）
  archivedCount: number; // 归档会话（archive/ 子树）
  sessionBytes: number;
  uploadCount: number; // .gaea/uploads 文件数
  uploadBytes: number;
  latestMod: number; // 会话+附件最近 mtime（UnixMilli；0=无记录）
}

// DatabaseOverview 本设备数据库存档总览。
export interface DatabaseOverview {
  projects: DatabaseProjectStats[];
  totalSessions: number;
  totalArchived: number;
  totalUploads: number;
  totalBytes: number;
}

// UploadFileRow 一条上传文件（.gaea/uploads 内）。
export interface UploadFileRow {
  name: string;
  path: string;
  size: number;
  modTime: number;
  kind: "attach" | "paste" | "other"; // attach=上传附件 paste=粘贴图片
}

// ── 记忆图谱 ────────────────────────────────────────────────────────
export type GraphNode = WireShape<AppModels.GraphNode>;
export type GraphLink = WireShape<AppModels.GraphLink>;
export type MemoryGraphView = WireShape<AppModels.MemoryGraphView>;

// SemanticGraphView 是记忆语义图谱（事件日志投影，GaeaMemorySemanticGraph）：
// 与 MemoryGraphView 同渲染面（GraphView source="semantic"），节点 type 取
// entity/event/source，另带日志/悬空统计。
export type SemanticGraphView = WireShape<AppModels.SemanticGraphView>;
// 办公记忆疑似重复对（keep 为建议保留项）。
export type MemoryDuplicateView = WireShape<AppModels.MemoryDuplicateView>;

// ── 流程蒸馏（阶段七 7.2-2：journal 历史挖掘 → 技能结晶建议）──────────

// SkillDistillCandidateView 是一条跨会话重复流程候选（GaeaSkillDistillCandidates）：
// pattern 为 PatternLine 步骤行（如 "edit_file .md"，视图层直显）；repeat 为出现
// 该模式的不同会话数；evidence 为人类可读证据行。手写接口（MemoryEvalReport
// 先例：不依赖 wailsjs 生成物，防包环）。
export interface SkillDistillCandidateView {
  id: string;
  pattern: string[];
  repeat: number;
  sessions: string[];
  evidence: string[];
  lastAt: number;
}

// SkillDistillView 是流程蒸馏视图：候选列表（至多 3 条）+ journal 可用性
// （available=false 表示历史执行数据不可读/无沉淀）+ 生成时间。
export interface SkillDistillView {
  candidates: SkillDistillCandidateView[];
  available: boolean;
  generatedAt: string;
}

// SkillStatView 是技能调用计数视图（7.2-2 判据②）：calls 降序；成功率=工具级
// （read_skill 交付正文 / run_skill 管线无错=ok）。
export interface SkillStatView {
  name: string;
  calls: number;
  ok: number;
  lastAt: number;
}

// WenxueMemoryFactView 图文脑记忆事实只读视图（记忆中枢图文库，2026-11-16）。
export type WenxueMemoryFactView = WireShape<AppModels.WenxueMemoryFactView>;

// WenxueMemoryBrowseView 图文脑记忆只读浏览回执（Available=false=无图文脑）。
export type WenxueMemoryBrowseView = WireShape<AppModels.WenxueMemoryBrowseView>;

// AIFeedbackItem AI 反馈条目（ai_feedback 工具入库 <userDir>/ai-feedback.jsonl；
// 记忆面板「AI 反馈」区展示/删除/导出 md。手写类型：字段简单稳定，不挂
// wails 生成件命名）。
export interface AIFeedbackItem {
  id: string;
  /** 提交板块（模型自报）：chat | office | wenxue */
  board?: string;
  /** tool-friction | bug | missing-capability | workflow | other */
  category?: string;
  /** low | medium | high */
  severity?: string;
  title: string;
  detail?: string;
  /** RFC3339 */
  createdAt: string;
}

// ── 记忆中枢只读服务（2026-11-28 记忆中枢重构·包1）────────────────
// 后端 internal/gaea/memhub：四个记忆库（办公 / 板块脑文档 / 画像 / 图文 / 聊天）
// 归一成同一种条目，归属（工作区 / 模式 / 空间）与隐私过滤在服务端强制。
// 别名统一走 WireShape<AppModels.memhub.X>。共享浏览组件 components/memory 自带
// 一份字段同名、可选性更宽的接口，靠结构兼容对接。

export type MemSourceView = WireShape<MemHubModels.SourceView>;
export type MemEntry = WireShape<MemHubModels.Entry>;
export type MemFilter = WireShape<MemHubModels.Filter>;
export type MemPage = WireShape<MemHubModels.Page>;
export type MemSummary = WireShape<MemHubModels.SummaryView>;
