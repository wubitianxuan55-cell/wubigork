import type { WireShape } from "./shared";
import type { app as AppModels } from "../../../../wailsjs/go/models";


export type ContextInfo = WireShape<AppModels.ContextInfo>;

// ─── 上下文视图（dsh-context Go 移植 Phase A）────────────────────

export interface ContextCategory {
  system: number;
  tools: number;
  user: number;
  inject: number;
  skill: number;
  assistant: number;
  tool: number;
}

export interface ContextStats {
  turns: number;
  steps: number;
  injects: number;
  compacts: number;
  prunes: number;
  toolCalls: number;
  images: number;
  skills?: number;
  cacheHitPercent?: number;
  costEstimate?: number;
  // assistant 三拆子计数（v4.542 刀1）：思考/正文/工具调用参数会话合计。
  assistantReasoning?: number;
  assistantAnswerTokens?: number;
  assistantCallTokens?: number;
  // 父子分流（2026-12-11）：steps/cacheHitPercent/costEstimate 与 assistant 三拆
  // 只算主代理自己的请求；toolCalls/images 是会话级活动面。subagent* 是子代理
  // 用量单列（无子代理用量时省略）——上下文视图恒为主代理口径。
  subagentRequests?: number;
  subagentPromptTokens?: number;
  subagentOutputTokens?: number;
  subagentCacheHitTokens?: number;
  subagentCostEstimate?: number;
}

// ContextCatDelta 是「对比上一步」中单个分类的净变化（有变化才出现在 byCat）。
export interface ContextCatDelta {
  cat: ContextSurfaceNode["cat"];
  items?: number;
  tokens: number;
}

// ContextRequestDelta 是请求间模型可见 surface 差分（v4.79）：+=新增/膨胀、
// −=移除/瘦身；first=首个请求（基线=空）；approx=跨压缩（基线结构性改写，近似）。
export interface ContextRequestDelta {
  items: number;
  tokens: number;
  byCat?: ContextCatDelta[];
  approx?: boolean;
  first?: boolean;
}

export interface ContextRequestRecord {
  seq: number;
  ts: number;
  turn: number;
  step: number;
  category: ContextCategory;
  briefUser?: string;
  briefIn?: string[];
  briefResp?: string;
  // brief 行在浏览器里的跳转锚点（对应 SurfaceNode.seq；2.5d 趋势→浏览器联动）。
  // 0/缺省=无锚点，不渲染跳转。
  briefUserSeq?: number;
  briefRespSeq?: number;
  promptTokens?: number;
  outputTokens?: number;
  cacheHitTokens?: number;
  cacheMissTokens?: number;
  // 请求估算成本（usage 带价格时计得；洞察逐日成本归因数据源）。
  cost?: number;
  // 请求活跃耗时（usage 关闭 − header 发出；趋势 Duration 曲线数据源）。
  activeMs?: number;
  estimated?: boolean; // 回合末未见 usage，按估算分类关闭（旧日志/无用量提供方）
  delta?: ContextRequestDelta; // 较上一步净变化（首个请求 first=true）
  prefix?: ContextPrefixVerdict; // 相邻请求前缀稳定判定（未计算时缺席）
  // 响应消息行序号（上游 dsh-context 的请求记录以它为序号；缺省=无响应消息行）。
  responseSeq?: number;
  provider?: string; // 供应商实例名（request_header 戳）
  model?: string; // 模型 id（request_header 戳；提供方条目没配 model 时缺席）
}

// ContextPrefixVerdict 是一次相邻请求的前缀稳定判定（request_header 编译摘要）。
export interface ContextPrefixVerdict {
  stable: boolean;
  prefixBytes?: number;
  appendCount?: number;
  rewriteCount?: number;
  hash?: string;
  prevHash?: string;
}

export interface ContextEvent {
  kind: "inject" | "compact" | "prune" | "switch" | "mode" | "agent" | "ask";
  seq: number;
  delta?: number;
  source?: string;
  // 刀13（1:1 上游 inject 事件 form 细分）：注入源机器键——file|dir|image|
  // session|resource|mixed（由引用块标签解析；无标签旧格式留空）。
  form?: string;
  turn: number;
  step: number;
  ts: number;
  from?: string; // kind=switch 专有：切换前标签（模型 id，没戳则是供应商实例名）
  to?: string; // kind=switch 专有：切换后标签
  sub?: string; // 事件子类（inject 事件 sub=skill：技能指令装载）
  name?: string; // 事件主体名（技能名 / 派生代理的任务摘要 / ask 的题面）
  count?: number; // 涉及条数（压缩=归档节点数）
  items?: string[]; // 涉及的条目名（ask 的选项）
  detail?: string; // 明细（派生代理按调用指定的模型等）
  agent?: string; // 所属子代理引用
}

export interface FileActivity {
  seq: number;
  ts: number;
  turn: number;
  step: number;
  tool: string;
  action: "read" | "write" | "move" | "dir";
  path: string;
  added?: number; // v4.81 行级增量：写类工具从参数确定性提取（+行）
  removed?: number; // −行（edit/multi_edit/edit_lines 被替换区间）
  hits?: number; // grep 命中行数近似（写入端截断时为下界）
}

export interface ContextSurfaceNode {
  seq: number;
  ts?: number; // 事件时间戳（洞察逐日归因/DNA 模式；旧日志缺省）
  cat: "system" | "tools" | "user" | "inject" | "skill" | "assistant" | "tool";
  tokens: number;
  text?: string;
  gone?: number;
  tool?: string; // 产生该结果的工具名（cat=tool/skill 专有，来源 chip）
  err?: boolean; // 工具结果为错误返回（error 语义点）
  name?: string; // 技能名（cat=skill 专有，来自 run_skill 参数）
  // assistant 三拆子计数（cat=assistant 专有；tokens=三者合计）。
  reasoning?: number;
  answerTokens?: number;
  callTokens?: number;
}

// ContextNodeImage 是详情里一张图片引用的缩略卡数据（2.5b 后半；Go App 层
// 解析：绝对路径 + 尺寸 + 官方 patch 口径 token 估算）。
export interface ContextNodeImage {
  ref: string; // 日志中出现的原始引用
  path: string; // 解析后的绝对路径（供 AttachmentDataURL 加载）
  refCwd?: string; // 相对引用所依据的 cwd
  exists?: boolean; // 文件不存在=false（灰态）
  width?: number; // 像素；0/缺省=解码失败（尺寸未知）
  height?: number;
  scaledW?: number; // 标准档缩放后尺寸
  scaledH?: number;
  stdTokens?: number; // 标准档估算 token
  highTokens?: number; // 高分辨率档估算（悬停详情）
}

// ContextNodeDetailView 是浏览器节点「完整调用」详情（v4.80 懒加载：
// GaeaContextNodeDetail 按 seq 回读当前会话日志）。
export interface ContextNodeDetailView {
  seq: number;
  kind: "tool_result" | "user_message" | "assistant_message" | "header";
  ts?: number;
  tool?: string;
  args?: string;
  output?: string;
  err?: string;
  truncated?: boolean; // 日志写入端即已截断
  text?: string;
  tools?: ContextNodeToolDetail[];
  lines?: number;
  clamped?: boolean; // 详情超返回上限被截断
  imageRefs?: string[]; // 详情文本/参数里提取的图片引用（纯函数层）
  images?: ContextNodeImage[]; // 解析结果（App 层 I/O；与 imageRefs 对应）
  attachmentRefs?: string[];
  attachments?: ContextNodeAttachment[];
}

export interface ContextNodeToolDetail {
  name: string;
  schema?: string;
  tokens?: number;
  source?: string;
}

export interface ContextNodeAttachment {
  ref: string;
  path: string;
  name: string;
  mimeType?: string;
  size?: number;
  exists?: boolean;
}

// ContextCostRate 是成本费率快照（2.5e 成本 hover；每 1M tokens，供应商口径）。
export interface ContextCostRate {
  inputPer1M?: number;
  outputPer1M?: number;
  cacheHitPer1M?: number;
  currency?: string;
}

// ContextCompactTiers 是内核生效的三层压缩水位（窗口占比 0~1）：
// soft=一次性增长提醒 / ratio=触发摘要压缩 / force=强制压缩。
// 窗口未知或内核未初始化时整体缺席——前端退回静态阈值呈现。
export interface ContextCompactTiers {
  soft: number;
  ratio: number;
  force: number;
}

// ContextCommandRecord 是一次 shell 命令执行的生命周期（v4.542 刀1，
// 对齐 dsh-context CommandRecord 诚实子集）。
export interface ContextCommandRecord {
  seq: number;
  resultSeq?: number;
  time: number;
  tool: string;
  cmd?: string; // 截断预览（全文在日志）
  turn: number;
  step: number;
  start: number;
  end?: number;
  status: "completed" | "failed" | "killed";
  err?: boolean;
  exit?: number; // 仅 bash JSON 信封可提取；plain 输出留零不猜
  signal?: string;
  outChars?: number;
  truncated?: boolean;
  background?: boolean; // run_in_background 派发
  derived?: boolean; // 恒 true：从 bash 工具调用推导
}

// ContextCommandStats 是会话级命令执行摘要。
export interface ContextCommandStats {
  runs: number;
  failed: number;
  ms?: number;
  bg?: number;
}

export interface ContextCommandPage {
  commands: ContextCommandRecord[];
  atStart: boolean;
  total: number;
}


// 请求头档案（contextHeaders 投影，对齐 dsh-context HeaderRecord）：schema 正文
// 不在这里，展开时仍走 ContextNodeDetail 的 header 详情。
export interface ContextHeaderTool {
  name: string;
  tokens: number;
  plugin?: string;
}

export interface ContextHeaderRecord {
  seq: number;
  time: number;
  systemTokens?: number;
  tools: ContextHeaderTool[];
}

export interface ContextHeaders {
  headers: ContextHeaderRecord[];
}

export interface ContextTimeline {
  ok: boolean;
  window: number;
  current: ContextCategory;
  stats: ContextStats;
  requests: ContextRequestRecord[];
  events: ContextEvent[];
  nodes: ContextSurfaceNode[];
  archive: ContextSurfaceNode[];
  files: FileActivity[];
  commands: ContextCommandRecord[]; // shell 命令执行时间线（上限 400 条）
  commandStats?: ContextCommandStats; // 命令执行摘要（无命令时缺席）
  nodesDropped?: number; // 浏览器节点因上限丢弃数（诚实边界）
  nodesFloor?: number; // 幸存节点最小 seq（跳转判界）
  timing?: ContextTiming;
  rate?: ContextCostRate; // 最近一次用量上报的单价快照（成本 hover 用）
  compact?: ContextCompactTiers; // 压缩水位块（窗口未知时缺席）
  model?: string; // 最新一次请求的模型 id（没戳的旧日志缺席）
  provider?: string; // 最新一次请求的供应商实例名
  toolTally?: Record<string, number>; // 逐工具名调用次数
  programTally?: Record<string, number>; // 逐命令程序名调用次数
  humanInputs?: number; // 用户消息条数（不含引用块注入）
  answers?: number; // 带正文的助手消息条数
  lastUser?: string; // 最近一条用户消息的开头（≤200 字）
  spans?: ContextTimingSpan[]; // 逐步计时段（步详情时间轴条带）
  currentAssistant?: ContextAssistantSplit; // 当前仍在上下文里的助手三拆
}

// ContextAssistantSplit 是当前仍在上下文里的助手消息 token 三拆：思考 / 正文 /
// 工具调用参数（上游 Token 圆环按它把「助手」拆成三段画）。
export interface ContextAssistantSplit {
  reasoning: number;
  answerTokens: number;
  callTokens: number;
}

// ContextTimingSpan 是一段计时区间（对齐上游 TimingSpan）。kind ∈ ttft |
// reasoning | text | tools；start/end 是 unix 秒（日志即秒级，不伪造毫秒）。
export interface ContextTimingSpan {
  kind: "ttft" | "reasoning" | "text" | "tools";
  start: number;
  end: number;
}

// ConversationRecord 是会话分页里的一条记录，对齐上游 dsh-context 的历史分页
// 契约（GaeaContextConversationPage 返回值）。type ∈ user/message |
// assistant/message | tool/call | tool/result | request/header | system/message |
// compaction/summary；seq 是日志行序号；data 是该类型的载荷。
export interface ConversationRecord {
  type: string;
  seq: number;
  data: unknown;
}

export interface ConversationPage {
  records: ConversationRecord[];
}

// ContextSurfaceSnapshot 是历史 request_header 时点的模型可见 surface。
// Go 从日志前缀确定性重折叠，不允许前端用当前节点或 seq 大小猜历史内容。
export interface ContextSurfaceSnapshot {
  ok: boolean;
  seq: number;
  nodes: ContextSurfaceNode[];
  archive: ContextSurfaceNode[];
  nodesDropped?: number;
  nodesFloor?: number;
}

// ContextDnaBand 是趋势 DNA 中按模型读取顺序排列的一段。system 聚合为
// 单段；request_header 的每个工具 schema 各自成段；其余来源节点保留
// nodeSeq 与工具/技能原始标签。
export interface ContextDnaBand {
  key: string;
  cat: ContextSurfaceNode["cat"];
  tokens: number;
  nodeSeq?: number;
  label?: string;
}

export interface ContextDnaSample {
  ok: boolean;
  seq: number;
  bands: ContextDnaBand[];
}

// 耗时统计条目：单个工具名的调用次数与执行时长合计（timing.tools 排行项）。
export interface ContextToolTiming {
  name: string;
  calls: number;
  ms: number;
}

// 耗时统计（对齐 dsh-context TimingTotals 的诚实近似版）：
// wallMs=各轮次活跃时长合计；ttftMs=模型等待（步骤起点→首 token）；
// genMs=生成（首 token→assistant 消息收尾）；calls=模型调用次数；
// toolsMs/toolCalls=工具执行时长合计/配对数（并行重复计，与 dsh 同口径）；
// tools=每工具名 {calls, ms} 排行，按 ms 降序截断 20（数组承载排行序）。
// 日志时间戳为秒级：所有 ms 为秒粒度近似；日志无法支撑的指标整体省略。
export interface ContextTiming {
  wallMs?: number;
  ttftMs?: number;
  genMs?: number;
  calls?: number;
  toolsMs?: number;
  toolCalls?: number;
  tools?: ContextToolTiming[];
  // 1:1 上游六行拆分（思考/回复分段+内容块数+输出量=TPS 数据源）。
  reasoningMs?: number;
  reasoningBlocks?: number;
  textMs?: number;
  textBlocks?: number;
  outputTokens?: number;
}

// ─── 跨会话洞察（v4.542 刀2/刀3，对标 dsh-context Context Insights）──

export type InsightsRangeKey = "today" | "7d" | "30d" | "all";

// InsightsKpi：Tokens/Cost/Requests/缓存命中率按范围内请求归因；Turns 按
// 范围内轮次去重；ToolCalls/Skills 为会话全生命周期合计；ToolsMs/WallMs
// 为会话生命周期合计（日志不支持按日切分）。estimatedTokens 诚实分列。
export interface InsightsKpi {
  sessions: number;
  tokens: number;
  requests: number;
  turns: number;
  toolCalls: number;
  skills: number;
  cost?: number;
  cacheHitPercent?: number;
  toolsMs?: number;
  wallMs?: number;
  estimatedTokens?: number;
  // 1:1 补齐（上游 KPI 卡副行 + Token/耗时统计卡数据面）。
  archived?: number;
  billed?: number;
  calls?: number;
  steps?: number;
  assistantReasoning?: number;
  assistantAnswers?: number;
  assistantCallArgs?: number;
  outputTokens?: number;
  ttftMs?: number;
  genMs?: number;
}

export interface InsightsDay {
  date: string; // 本地时区 YYYY-MM-DD
  tokens: number;
  requests: number;
  turns?: number;
  toolCalls?: number;
  skills?: number;
  cost?: number;
  sessions?: number; // 当日活跃会话数（活跃度 toggle 会话档）
}

export interface InsightsTally {
  name: string;
  count: number;
  last?: number;
}

export interface InsightsSession {
  path: string;
  title?: string;
  preview?: string;
  spaceId?: string;
  archived?: boolean;
  modTime: number;
  lastActive: number;
  tokens: number;
  requests: number;
  turns: number;
  cost?: number;
  cacheHitPercent?: number;
  composition: ContextCategory;
  // 会话卡「N 轮 M 步」的 M 与「最后消息」行（1:1 对齐上游会话卡）。
  steps?: number;
  lastMessage?: string;
  // 名称清单（刀8；统计行点击过滤会话的依据；空=范围内无对应事件）。
  skills?: string[];
  tools?: string[];
  programs?: string[];
  estimated?: boolean; // 范围内全部请求均为估算关闭
}

// 家族事件流（刀10，对标 dsh-context Fleet 事件检查完全体）。
export type FamilyAgentKind = "message" | "dispatch" | "report";

export interface FamilyEventView {
  seq: number;
  ts: number;
  agent: string; // "main" 或 sa_ 引用
  kind: FamilyAgentKind;
  role?: "user" | "assistant"; // message 专有
  text?: string; // 截断预览
  ref?: string; // report 专有
}

export interface FamilyTotalsView {
  rootTokens: number;
  rootCost?: number;
  subTokens: number;
  subCost?: number;
  subCount: number;
  outputTokens?: number;
}

// FamilyAgentRowView 是成员卡行（刀11，1:1 上游 Fleet 成员卡树）：每 Agent
// 用量/费用/任务与消息计数（Go FamilyAgentRow 镜像）。
export interface FamilyAgentRowView {
  ref: string; // "main" 或 sa_ 引用
  tokens: number;
  cost?: number;
  output?: number;
  dispatches: number;
  messages: number;
  reports?: number;
}

export interface FamilyEventStreamView {
  ok: boolean;
  events: FamilyEventView[]; // Ts 升序，上限 400
  scanned: number;
  truncated?: number;
  refs: string[]; // agent 筛选 chips 单源（main 在前）
  totals: FamilyTotalsView; // 编队费用行数据源（1:1 上游）
  agents?: FamilyAgentRowView[]; // 成员卡行（main 在前，子按首条消息时间）
}

export interface ContextInsightsView {
  ok: boolean;
  range: InsightsRangeKey;
  generatedAt: number;
  kpi: InsightsKpi;
  days: InsightsDay[]; // 按日升序，仅含范围内有活动的日子
  skills: InsightsTally[];
  tools: InsightsTally[];
  programs: InsightsTally[];
  sessions: InsightsSession[];
  scanned: number;
  truncated?: number; // 因上限未折叠的会话数（诚实边界）
}
