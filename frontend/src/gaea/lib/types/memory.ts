import type { WireShape } from "./shared";
import type { app as AppModels, mnemo as MnemoModels } from "../../../../wailsjs/go/models";

// ── 记忆系统（2026-11-29 记忆体系从零重建：internal/gaea/mnemo）──────────
// 一条记忆一个 Markdown 文件，目录即归属，索引可重建。后端唯一读写面是
// MemoryB 门面的 GaeaMemory*（internal/app/gaea_mnemo_bindings.go）；中枢与
// 办公 / 文学 / 绘梦面板吃同一组绑定，只是取数范围不同。
// 线格式 = WireShape<AppModels.Mem*>（Go 结构体带 json 标签，TestWireShapeGuard
// 钉着 camelCase）；共享浏览组件 components/memory 自带一份字段同名、可选性更宽
// 的接口，靠结构兼容对接。

/** 一个板块作为记忆来源的可用性与规模（板块键 office / wenxue / huimeng / chat）。 */
export type MemSourceView = WireShape<AppModels.MemSourceView>;

/** 一条记忆：id = 引用键（文件名，`[MEM:id]` 用）；dir = 归属目录键（空 = 板块级）；
 *  level = board / workspace / unclaimed；status = active / pinned / invalid /
 *  archived（详情里的旧版本为 history）。 */
export type MemEntryView = WireShape<AppModels.MemEntryView>;

/** 取数范围：sources 空 = 全部板块；workspace 给工作区路径或目录键，对不回已知
 *  归属时返回空页；dirs 直接给目录键（"" = 板块级）。limit 默认 200、上限 1000。 */
export type MemFilterView = WireShape<AppModels.MemFilterView>;

/** 一页记忆；空页的 entries / notes 也是 []（不是 null）。 */
export type MemPageView = WireShape<AppModels.MemPageView>;

/** 一个归属目录（板块级 / 待认领 / 某个工作区）及其规模。 */
export type MemWorkspaceView = WireShape<AppModels.MemWorkspaceView>;

/** 一条记忆的全文、旧版本与近邻。 */
export type MemEntryDetailView = WireShape<AppModels.MemEntryDetailView>;

/** 一次检索的命中：score 是融合分，dense / denseRank / sparseRank / coverage /
 *  rerankScore 是各臂归因（面板解释「为什么命中」用）。 */
export type MemHitView = WireShape<AppModels.MemHitView>;

/** 一次检索的结果与降级说明（semantic / rerank 如实标注本次有没有用上）。 */
export type MemRecallView = WireShape<AppModels.MemRecallView>;

/** 一个板块的规模。 */
export type MemBoardStatView = WireShape<AppModels.MemBoardStatView>;

/** 中枢汇总：各板块计数、待认领、检索后端健康，以及同住中枢的两个非记忆库
 *  规模（项目资料数 / 会话数 / 附件数）。 */
export type MemOverviewView = WireShape<AppModels.MemOverviewView>;

/** 一个板块引擎此刻的记忆会话状态（工作区、模式、可见数、最近召回轨迹）。 */
export type MemBoardSessionView = WireShape<AppModels.MemBoardSessionView>;

/** 记忆系统状态：检索后端健康 + 各板块会话。 */
export type MemStatusView = WireShape<AppModels.MemStatusView>;

/** 一份规则文档（AGENTS.md 层级；保持文件、留在原位）。 */
export type MemDocView = WireShape<AppModels.MemDocView>;
export type MemDocScopeView = WireShape<AppModels.MemDocScopeView>;
export type MemDocsView = WireShape<AppModels.MemDocsView>;

/** 神经网络视图：节点是在用记忆（id = 板块|目录键|名称），连线是向量相似度。 */
export type MemGraphNodeView = WireShape<AppModels.MemGraphNodeView>;
export type MemGraphLinkView = WireShape<AppModels.MemGraphLinkView>;
export type MemGraphView = WireShape<AppModels.MemGraphView>;

/** 检索后端健康：向量 / 精排模型是否配置、此刻是否可用，索引与向量条数。 */
export type MemHealth = WireShape<MnemoModels.Health>;

/** 一次逐轮召回的轨迹。Go 侧 at 是 time.Time（wails 生成 any），线上是 RFC3339
 *  串或空。 */
export type MemRecallTrace = Omit<WireShape<MnemoModels.RecallTrace>, "at"> & { at?: string };

/** 派生索引重建的统计。 */
export type MemSyncStats = WireShape<MnemoModels.SyncStats>;

// ── AI 反馈（ai_feedback 工具入库；2026-11-29 包 1b 加强）──────────────────
// 反馈是开发台账，不是记忆：独立库 <userDir>/feedback/，一条一个文件，永不进任何
// 会话上下文。写入不问用户（模型自己决定，循环守卫触发时系统提醒它）；面板是
// 分诊面——改状态与去向、并重复、生成批次。手写类型：不挂 wails 生成件命名。

// AIFeedbackContext 一条反馈当时的运行环境。板块 / 工作区 / 模型在引擎装配期定下，
// 会话 id 与最近一次失败的工具报错由程序从会话历史读（source=program）；旧库导入
// 的条目是模型自报的板块（source=model，可能不准）。
export interface AIFeedbackContext {
  source?: string;
  board?: string;
  workspace?: string;
  sessionId?: string;
  model?: string;
  appVersion?: string;
  tool?: string;
  error?: string;
  /** 本轮里同一工具同一报错出现过的次数 */
  failCount?: number;
}

// new 待分诊 / triaging 处理中（已登记进批次）/ fixed 已修复 / wontfix 不做 / duplicate 已并入
export type AIFeedbackStatus = "new" | "triaging" | "fixed" | "wontfix" | "duplicate";

// AIFeedbackItem AI 反馈条目（记忆中枢「反馈」层与各板块面板展示 / 分诊 / 批次导出）。
export interface AIFeedbackItem {
  id: string;
  title: string;
  detail?: string;
  /** tool-friction | bug | missing-capability | workflow | other */
  category?: string;
  /** low | medium | high */
  severity?: string;
  status: AIFeedbackStatus;
  /** 去向：提交号或说明（已修复 / 不做时写） */
  resolution?: string;
  /** 已并入哪一条 */
  mergedInto?: string;
  /** 最近一次登记进的批次号 */
  batch?: string;
  /** model = 模型提交；legacy = 从旧库导入 */
  origin?: string;
  /** 同一工具同一报错第几次出现（0 = 首次） */
  occurrences?: number;
  context: AIFeedbackContext;
  /** RFC3339 */
  createdAt: string;
  updatedAt?: string;
}

// AIFeedbackPatch 一次修改：缺省 = 不改。
export interface AIFeedbackPatch {
  status?: AIFeedbackStatus;
  resolution?: string;
  category?: string;
  severity?: string;
  title?: string;
  detail?: string;
}

// AIFeedbackBatch 一次批次交接的产物（markdown 由前端另存，不自动注入任何会话）。
export interface AIFeedbackBatch {
  id: string;
  createdAt: string;
  count: number;
  markdown: string;
}

// AIFeedbackPair 一对疑似重复（token 重合度，面板一键并入用）。
export interface AIFeedbackPair {
  a: string;
  b: string;
  score: number;
}

// ── 数据库存档（v4.479：本设备聊天记录与上传文件管理）────────────────
// 手写接口（不依赖 wailsjs 生成物，防包环）。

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

// ── 流程蒸馏（阶段七 7.2-2：journal 历史挖掘 → 技能结晶建议）──────────

// SkillDistillCandidateView 是一条跨会话重复流程候选（GaeaSkillDistillCandidates）：
// pattern 为 PatternLine 步骤行（如 "edit_file .md"，视图层直显）；repeat 为出现
// 该模式的不同会话数；evidence 为人类可读证据行。手写接口（不依赖 wailsjs
// 生成物，防包环）。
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
