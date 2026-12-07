// ─── 轨迹视图（对齐 DSH ui-trajectory 事件账本）────────────────

export interface Trajectory {
  ok: boolean;
  turns: TrajectoryTurn[];
  betweenTurns?: TrajectoryRecord[];
}

export interface TrajectoryTurn {
  turn: number;
  startedAt?: number;
  // v4.31 轮级耗时（ms，= (turn_done.Ts − turn_started.Ts) × 1000，后端
  // fold.go 在 turn_done 分支计算）：收 v4.26「WorkHeader 历史轮无耗时数据源」
  // 欠账——历史轮读盘折叠自带耗时，轨迹轮次头在轮结束时展示「用时 Ns」。
  // omitempty 语义：悬挂轮/时钟异常/旧日志缺省（老后端不下发该字段）。
  durationMs?: number;
  end?: TrajectoryTurnEnd;
  records: TrajectoryRecord[];
}

export interface TrajectoryTurnEnd {
  seq: number;
  ts: number;
  err?: string;
}

export type TrajectoryRecordKind =
  | "user" | "header" | "assistant" | "tool" | "compact" | "ask" | "approval" | "approval_auto" | "subagent";

export interface TrajectoryRecord {
  seq: number;
  kind: TrajectoryRecordKind;
  ts: number;
  durationMs?: number;
  step?: number;
  user?: TrajectoryUserRec;
  header?: TrajectoryHeaderRec;
  assistant?: TrajectoryAssistantRec;
  tool?: TrajectoryToolRec;
  compact?: TrajectoryCompactRec;
  ask?: TrajectoryAskRec;
  approval?: TrajectoryApprovalRec;
  subagent?: TrajectorySubagentRec;
}

export interface TrajectoryUserRec {
  text: string;
}

export interface TrajectoryHeaderRec {
  system?: string;
  toolCount: number;
  tokens: number;
  change?: "initial" | "system" | "tools" | "system-and-tools";
}

export interface TrajectoryAssistantRec {
  text?: string;
  reasoning?: string;
  usage?: TrajectoryUsage;
}

export interface TrajectoryToolRec {
  id: string;
  name: string;
  args?: string;
  output?: string;
  err?: string;
  truncated?: boolean;
  readOnly?: boolean;
  status: "ok" | "error" | "running";
  parentId?: string;
}

export interface TrajectoryCompactRec {
  trigger?: string;
  summary?: string;
}

export interface TrajectoryAskRec {
  question?: string;
}

export interface TrajectoryApprovalRec {
  tool?: string;
  subject?: string;
  // approval_auto 专有（2026-11-12）：无人值守放行留痕的来源与决定值。
  source?: string;
  decided?: string;
}

// 子代理完成回投记录（v4.26，对齐后端 trajectory.SubagentRec）：task 子代理
// 完成时把最终答复文本回投父回合。ref 为子代理 transcript 引用（临时子代理
// 为空）；parentId 是父 task 调用 ID；text 展示级截断（最长 2000 rune）。
export interface TrajectorySubagentRec {
  ref?: string;
  text?: string;
  parentId?: string;
}

export interface TrajectoryUsage {
  promptTokens?: number;
  completionTokens?: number;
  cacheHitTokens?: number;
  cacheMissTokens?: number;
  reasoningTokens?: number;
}

// ─── 日志条目分页（上游 dsh-client-ui-trajectory 适配数据源，2026-12-07）──
// 与 Trajectory 折叠投影相对：TrajectoryEvents 不经折叠按页取条目，由
// trajectoryui/adapter 条目级直译成上游 SessionEvent 流（折叠会丢工具
// schema/重试/流式 delta/无损文本）。payload 对齐 Go session.LogEntry 的
// json.RawMessage（按 kind 解析，形状见 internal/gaea/agent/session/log.go）。

export interface TrajectoryLogEntry {
  seq: number;
  /** Unix 秒（Go 写端口径；adapter 直译时 ×1000 转上游 ms）。 */
  ts: number;
  kind: string;
  space?: string;
  payload: unknown;
}

// 分页查询（口径见 Go trajectory.PageEvents）：三种模式互斥——缺省=尾窗；
// beforeIndex>0 向更旧翻页；afterIndex>0 增量追平。游标是日志下标不是 seq
// （真实日志有重复 seq）。limit 按「非增量条目」计。
export interface TrajectoryEventsQuery {
  beforeIndex?: number;
  afterIndex?: number;
  limit?: number;
}

export interface TrajectoryEventsPage {
  entries: TrajectoryLogEntry[];
  /** 尾窗/翻页=仍有更旧条目；增量=仍有更新条目未取。 */
  hasMore: boolean;
  /** 本页首/末条在日志中的下标（-1=空页）。增量下一游标=endIndex+1。 */
  startIndex: number;
  endIndex: number;
  /** 日志末条下标（-1=空日志）；比上次小=日志被改写，应整窗重建。 */
  logEndIndex: number;
  /** 页首之前已出现的 turn_started 数（页内首个未闭合轮的绝对轮号）。 */
  turnBase: number;
  /** 该轮内页首之前已出现的 request_header 数。 */
  stepBase: number;
  /** 页首是否落在一个尚未 turn_done 的轮内（崩溃遗留的孤儿轮据此补收尾）。 */
  turnOpen: boolean;
}
