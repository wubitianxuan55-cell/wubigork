// gaea-pantheon — 众神殿面板（名册 / 议题列表 / 开议题 / 场次详情五页签：
// 圆桌图（拓扑） · 圆桌直播 · 席位 · 台账与回执 · 纪要；席位节点/卡片点开
// 右侧 agent 会话：点席位与主厅并排打开完整对话，过程事件嵌入助手消息）。
// 数据走同源 POST /api/gaea-pantheon {endpoint, payload}（gaea-memory 同款 RPC 契约）。
// 直播口径：running/waiting_input 场次 1.5s 轮询（页面不可见即停）——宿主半边在
// 席位执行中增量落盘 live 快照，这里只读；席位探针的降频在宿主半边（60s TTL）。
//
// 前端完善批（2026-12-18，信息架构以 V4 PantheonPage/PantheonRecord 为蓝本做的
// V5 适配）。此批把「后端已有但此前没画」的能力全部接上：
//   · interrupted 状态与 resume 续跑、complete 手动收口（与主席同一道共识门）；
//   · stop 停机信号（共识达成 / 剩余可执行核验 DID / hint）、停滞警示（活性未知）；
//   · 主席派工回执（「已发言（未证明完成）」诚实口径）、gateReason、suggestedNextRound；
//   · untilConsensus 共识停机开项、点名提问（ask+targetSeat）、插话/回答历史进时间线；
//   · 台账完整审计字段（依据/翻转条件/下一步核验/处置/归属/回应，缺项如实标注）；
//   · 结构化 Verdict（覆盖度逐条/行动提案/台账复核/风险，原始 JSON 折叠）、签注附注；
//   · 主席信封派工 / 议题对齐 / 终局信号在时间线上可见。
import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import {
  Button,
  Checkbox,
  IconCloseOutlineMedium,
  IconPlusOutlineRegular,
  IconRefreshOutlineRegular,
  IconWarningTriangleOutlineRegular,
  Input,
  MarkdownText,
  SegmentedTabs,
  StateDot,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'

// 主区面板 id（导轨 openBoard 对本 id selectPanel；panellist 同键登记）
const PANEL_ID = 'gaea-pantheon'
const ROUTE = '/api/gaea-pantheon'

interface SeatRow {
  id: string
  name: string
  title: string
  model: string
  channel: string
  blurb?: string
  available: boolean
  detail?: string
  reason?: string
}

interface PantheonWorkspace {
  workspaceId: string
  title: string
  path: string
  assigned: boolean
}

interface Protocol {
  confidence?: string
  consensus?: string
  residual?: string
  discussionAct?: string
  targetContributionId?: string
  responseVerdict?: string
  needsInput?: { question: string; default: string } | null
}

interface ChairAssignment { agentId: string; instruction: string }

type TraceStatus = 'running' | 'completed' | 'failed' | 'cancelled' | 'info'
type TraceType = 'run' | 'engine' | 'tool' | 'command' | 'model' | 'output' | 'retry' | 'step' | 'plan' | 'error'

interface TraceItem {
  id: string
  type: TraceType
  status: TraceStatus
  label: string
  detail?: string
  kind?: string
  at: number
  elapsedMs: number
  updatedAt: number
  durationMs: number
}

interface FailedRun {
  id: string
  seatId: string
  seatName?: string
  round: number
  phase: 'opening' | 'discussion' | 'moderation'
  purpose?: ConversationPurpose
  startedAt: number
  finishedAt: number
  durationMs: number
  error: string
  trace: TraceItem[]
}

interface Contribution {
  id: string
  phase: 'opening' | 'discussion' | 'moderation'
  purpose?: 'opening' | 'discussion' | 'moderation' | 'verdict'
  round: number
  seatId: string
  seatName: string
  content: string
  protocol: Protocol
  createdAt: number
  usage?: { steps?: number; inputTokens?: number; cacheReadTokens?: number; outputTokens?: number } | null
  // 主席信封解析产物（仅 moderation 相）：定向派工 / 议题对齐 / 终局信号
  chairAssignments?: ChairAssignment[]
  chairAlignment?: string
  chairDriftNote?: string
  chairDecision?: { status: string; detail: string }
  archiveFile?: string
  durationMs?: number
  engineSessionId?: string
  error?: string
  startedAt?: number
  trace?: TraceItem[]
}

interface Issue {
  id: string
  round: number
  seatId?: string
  seatName?: string
  origin: string
  summary: string
  status: 'open' | 'resolved' | 'dissent'
  evidence?: string
  flipCondition?: string
  verification?: string
  targetContributionId?: string
  challengedClaim?: string
  disposition?: string
  blocking?: boolean
  lastSeenIn?: number
  resolvedAt?: number
  resolvedIn?: number
  resolutionEvidence?: string
  responseVerdict?: string
  responseEvidence?: string
  claimSeatNames?: string[]
  dissentSeatNames?: string[]
}

interface Note {
  id: string
  kind: 'note' | 'answer' | 'ask' | 'gate'
  text: string
  createdAt: number
  targetSeat?: string
  questionId?: string
  deliveredRound?: number
}

type SessionStatus = 'briefing' | 'running' | 'waiting_input' | 'paused' | 'completed' | 'cancelled' | 'failed' | 'interrupted'

interface VerdictObj {
  summary?: string
  recommendation?: string
  conditions?: string[]
  disagreements?: string[]
  risks?: string[]
  evidenceNotes?: string[]
  coverage?: { criterion?: string; status?: string; note?: string }[]
  issueReviews?: { issueId?: string; outcome?: string; reason?: string; evidence?: string }[]
  proposedActions?: { id?: string; action?: string; rationale?: string; dependsOn?: string | string[]; acceptanceEvidence?: string; suggestedOwner?: string; risk?: string }[]
  partial?: boolean
  [key: string]: unknown
}

interface DshSeatSession {
  sessionId: string
  presetId: string
  mode: 'root' | 'continuable' | 'one-shot' | 'unknown'
  name?: string
  createdAt?: number
}

interface DshRoom {
  rootSessionId: string
  rootPreset?: string
  seats?: Record<string, DshSeatSession>
  createdAt?: number
}

interface SessionDetail {
  id: string
  title: string
  status: SessionStatus
  gatePending?: boolean
  gateReason?: string
  parentId?: string
  createdAt: number
  updatedAt?: number
  error?: string
  warnings?: string[]
  config: {
    // 0 / 缺省 = 不设轮数上限（2026-12-18 用户令：何时收口由主席判断）；旧场的非 0 值只对兜底线生效
    rounds?: number
    seats: string[]
    chairman?: string
    workspaceId?: string
    workspaceTitle?: string
    mode?: string
    path?: string
    budgetMinutes?: number
    pauseEachRound?: boolean
    untilConsensus?: boolean
  }
  rootSessionId?: string
  dshRoom?: DshRoom
  brief: { topic: string; context?: string; successCriteria?: string; materials?: { name: string; content: string }[] }
  contributions: Contribution[]
  issues: Issue[]
  notes: Note[]
  verdict?: VerdictObj | null
  signoff?: { at: number; note: string; verdictSha256: string } | null
  pendingQuestion?: { questionId: string; seatName: string; question: string; default: string; origin?: string } | null
  live: Record<string, {
    startedAt: number
    buffer: string
    phase?: string
    phaseCode?: 'opening' | 'discussion' | 'moderation'
    purpose?: 'opening' | 'discussion' | 'moderation' | 'verdict'
    trace?: TraceItem[]
    updatedAt?: number
    round?: number
  }>
  failedRuns?: FailedRun[]
  // 编排驱动：chairman=主席主驱（主席用工具亲自点名）；plan=点名单（主席根是外部代理
  // 模型时降级，主席点名、宿主执行）；host=宿主自驱（回退线）
  orchestration?: { driver?: 'chairman' | 'plan' | 'host'; reason?: string; updatedAt?: number }
  // 本轮缺席席位：`seatId@round` → 失败原因（运行状态，不是弃权）
  seatAbsent?: Record<string, string>
}

const DRIVER_LABEL: Record<string, string> = {
  chairman: '主席主驱 · 主席用编排工具亲自点名',
  plan: '点名单驱动 · 主席点名、宿主执行',
  host: '宿主自驱 · 主席只做轮间小结',
}

interface SessionRow {
  id: string
  title: string
  status: SessionStatus
  createdAt: number
  rounds?: number
  seats: string[]
  mode?: string
  path?: string
  contributions: number
  openIssues: number
  hasVerdict: boolean
  signedOff: boolean
  workspaceId?: string
  workspaceTitle?: string
}

interface StopSignal {
  round: number
  untilConsensus: boolean
  untilConsensusWaived?: boolean
  consensusReached: boolean
  didRemaining: number
  didLabels: string[]
  hint: string
}

interface ChairReceipt {
  round: number
  seatId: string
  seatName: string
  instruction: string
  status: string
  statusLabel?: string
  contributionId?: string
  detail?: string
}

interface GetReply {
  session: SessionDetail
  suggestedNextRound?: number
  stop?: StopSignal | null
  chairReceipts?: ChairReceipt[]
}

const STATUS_LABEL: Record<SessionStatus, string> = {
  briefing: '待开议',
  running: '议事中',
  waiting_input: '等用户输入',
  paused: '轮间停车',
  completed: '已收口',
  cancelled: '已取消',
  failed: '失败',
  interrupted: '中断',
}

const STATUS_HUE: Record<SessionStatus, string> = {
  briefing: 'var(--dsw-alias-state-idle-primary)',
  running: 'var(--dsw-alias-state-business-primary)',
  waiting_input: 'var(--dsw-alias-state-warn-primary)',
  paused: 'var(--dsw-alias-state-warn-primary)',
  completed: 'var(--dsw-alias-state-success-primary)',
  cancelled: 'var(--dsw-alias-state-idle-primary)',
  failed: 'var(--dsw-alias-state-error-primary)',
  interrupted: 'var(--dsw-alias-state-warn-primary)',
}

const SEAT_HUE: Record<string, string> = {
  codex: 'var(--dsw-alias-state-success-primary)',
  gaea: 'var(--dsw-alias-state-business-primary)',
  grok: 'var(--dsw-alias-state-done-primary)',
  zcode: 'var(--dsw-alias-state-warn-primary)',
  chairman: 'var(--dsw-alias-brand-primary)',
  user: 'var(--dsw-alias-link)',
}

const ACT_LABEL: Record<string, string> = {
  claim: '主张', challenge: '质疑', respond: '回应', revise: '修正', reinforce: '补强', broaden: '拓宽',
}

const ORIGIN_LABEL: Record<string, string> = {
  challenge: '定向质疑', residual: '剩余分歧', user: '用户插话',
}

const ISSUE_STATUS_LABEL: Record<string, string> = {
  open: '未闭合', resolved: '已撤回', dissent: '保留异议',
}
const ISSUE_STATUS_HUE: Record<string, string> = {
  open: 'var(--dsw-alias-state-warn-primary)',
  resolved: 'var(--dsw-alias-state-success-primary)',
  dissent: 'var(--dsw-alias-state-done-primary)',
}

const COVERAGE_LABEL: Record<string, string> = { addressed: '已覆盖', partial: '部分覆盖', unaddressed: '未覆盖' }
const COVERAGE_HUE: Record<string, string> = {
  addressed: 'var(--dsw-alias-state-success-primary)',
  partial: 'var(--dsw-alias-state-warn-primary)',
  unaddressed: 'var(--dsw-alias-state-error-primary)',
}

const OUTCOME_LABEL: Record<string, string> = { resolved: '已闭合', retain: '保留', user_decision: '交用户决策', needs_verification: '待核验' }

const CHAIR_DECISION_LABEL: Record<string, string> = {
  continue: '', completed: '主席宣布收口', 'needs-input': '主席请求用户输入', blocked: '主席判定阻塞',
}
const ALIGN_LABEL: Record<string, string> = { 'on-track': '议题对齐', drift: '议题漂移' }

const RECEIPT_HUE: Record<string, string> = {
  spoke: 'var(--dsw-alias-state-success-primary)',
  silent: 'var(--dsw-alias-state-warn-primary)',
  pending: 'var(--dsw-alias-state-idle-primary)',
  failed: 'var(--dsw-alias-state-error-primary)',
  skipped: 'var(--dsw-alias-state-idle-primary)',
  unavailable: 'var(--dsw-alias-state-idle-primary)',
}

const ACTIVE_STATUSES: SessionStatus[] = ['briefing', 'running', 'waiting_input', 'paused']

const MUTED = 'var(--dsw-alias-label-secondary)'

// 殿下制：档案栏是索引，主厅负责立题、观看和判断。所有颜色均取 DSH 语义令牌，
// 不维护独立的金色或状态色；主题切换时，背景、边框、文字、状态与席位色一起变化。
// gp-gold-* 仅为历史内部变量名，实际值全部映射到系统品牌色与状态色。
const THEME_STYLE = `
.gp-root{
  --gp-gold:var(--dsw-alias-brand-primary);
  --gp-gold-strong:var(--dsw-alias-brand-primary);
  --gp-gold-soft:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);
  --gp-gold-faint:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);
  --gp-ink:var(--dsw-alias-label-primary);
  --gp-muted:var(--dsw-alias-label-secondary);
  --gp-faint:var(--dsw-alias-label-tertiary);
  --gp-line:var(--dsw-alias-border-l2);
  --gp-line-strong:var(--dsw-alias-border-l4);
  --gp-surface:var(--dsw-alias-bg-layer-1);
  --gp-layout:var(--dsw-alias-bg-base);
  --gp-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--dsw-alias-bg-base));
  --gp-raised:var(--dsw-alias-bg-layer-2);
  --gp-hover:var(--dsw-alias-interactive-bg-hover);
  --gp-selected-fill:var(--dsw-alias-appearance-selected-fill);
  --gp-selected-border:var(--dsw-alias-appearance-selected-border);
  --gp-ink-inverse:var(--dsw-alias-label-primary-inverted);
  --gp-info:var(--dsw-alias-state-business-primary);
  --gp-ok:var(--dsw-alias-state-success-primary);
  --gp-warn:var(--dsw-alias-state-warn-primary);
  --gp-warn-label:var(--dsw-alias-state-warn-label);
  --gp-danger:var(--dsw-alias-state-error-primary);
  --gp-done:var(--dsw-alias-state-done-primary);
  --gp-shadow:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 16%,transparent);
  --gp-shadow-strong:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 24%,transparent);
  --gp-shine:color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 26%,transparent);
  --gp-radius-panel:20px;
  --gp-radius-soft:14px;
  --gp-radius-control:10px;
  --gp-ease:cubic-bezier(.22,1,.36,1);
  position:relative;
  display:grid;
  grid-template-columns:280px minmax(0,1fr);
  transition:grid-template-columns 220ms var(--gp-ease);
  width:100%;
  height:100%;
  min-width:0;
  min-height:0;
  overflow:hidden;
  isolation:isolate;
  border-radius:18px;
  color:var(--gp-ink);
  font-family:var(--font-sans,"Noto Sans SC","Microsoft YaHei UI",sans-serif);
  background:
    radial-gradient(760px 420px at 86% -8%,var(--gp-gold-soft),transparent 68%),
    radial-gradient(560px 420px at 20% 112%,color-mix(in srgb,var(--gp-gold) 8%,transparent),transparent 70%),
    var(--gp-layout);
}
.gp-root *,.gp-root *::before,.gp-root *::after,.gp-drawer-layer,.gp-drawer-layer *,.gp-drawer-layer *::before,.gp-drawer-layer *::after{box-sizing:border-box}
.gp-root button,.gp-root input,.gp-root textarea,.gp-root select,.gp-drawer-layer button,.gp-drawer-layer input,.gp-drawer-layer textarea,.gp-drawer-layer select{font:inherit}
.gp-root button,.gp-drawer-layer button{cursor:pointer}
.gp-root button:disabled,.gp-drawer-layer button:disabled{cursor:not-allowed}
.gp-root button:focus-visible,.gp-root summary:focus-visible,.gp-root input:focus-visible,.gp-root textarea:focus-visible,.gp-root select:focus-visible,.gp-root [role="tab"]:focus-visible,.gp-drawer-layer button:focus-visible,.gp-drawer-layer summary:focus-visible,.gp-drawer-layer input:focus-visible{
  outline:2px solid var(--gp-selected-border);
  outline-offset:3px;
}
.gp-root::before{
  content:'';position:absolute;inset:0;z-index:0;pointer-events:none;
  background:
    linear-gradient(90deg,transparent 49.8%,color-mix(in srgb,var(--gp-gold) 8%,transparent) 50%,transparent 50.2%),
    linear-gradient(0deg,transparent 49.8%,color-mix(in srgb,var(--gp-gold) 8%,transparent) 50%,transparent 50.2%);
  background-size:88px 88px;
  -webkit-mask-image:radial-gradient(circle at 74% 30%,var(--gp-ink),transparent 72%);
  mask-image:radial-gradient(circle at 74% 30%,var(--gp-ink),transparent 72%);
}
.gp-root>*{position:relative;z-index:1}
.gp-gold-word{
  color:var(--gp-gold-strong);
  background:var(--gp-gold-strong);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
}
.gp-serif{font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif)}
.gp-eyebrow{
  display:inline-flex;align-items:center;gap:8px;color:var(--gp-gold-strong);
  font-size:11px;font-weight:650;letter-spacing:.16em;text-transform:uppercase;
}
.gp-eyebrow::before{content:'';width:18px;height:1px;background:currentColor;opacity:.7}
.gp-muted{color:var(--gp-muted)}
.gp-chip{
  display:inline-flex;align-items:center;gap:5px;min-height:23px;padding:2px 8px;border-radius:6px;
  color:var(--gp-muted);border:1px solid var(--gp-line);background:var(--gp-surface);
  font-size:11px;line-height:1.25;white-space:nowrap;font-variant-numeric:tabular-nums;
}
.gp-chip.is-warm{color:var(--gp-gold-strong);border-color:var(--gp-selected-border);background:var(--gp-selected-fill)}
.gp-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 15px;
  border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);color:var(--gp-ink);
  background:var(--gp-raised);font-size:13px;font-weight:600;
  transition:transform 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),color 180ms var(--gp-ease);
}
.gp-btn:hover:not(:disabled){border-color:var(--gp-line-strong);background:var(--gp-hover)}
.gp-btn:active:not(:disabled){transform:translateY(1px) scale(.985)}
.gp-btn:disabled{opacity:.45}
.gp-btn.is-primary{
  color:var(--gp-ink-inverse);border-color:var(--dsw-alias-brand-primary);
  background:var(--dsw-alias-button-primary-fill);
  box-shadow:0 8px 22px var(--gp-shadow),inset 0 1px 0 var(--gp-shine);
}
.gp-btn.is-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover);border-color:var(--dsw-alias-button-primary-hover)}
.gp-btn.is-quiet{min-height:34px;padding:0 11px;font-size:12px;background:transparent}
.gp-btn.is-danger{color:var(--gp-danger)}
.gp-record-actions [data-testid="gp-resume"],.gp-start-call>button,.gp-ops-row>button,.gp-notice-actions>button:first-child,.gp-signoff>button{
  min-height:38px;padding:0 14px;border-radius:10px;color:var(--gp-ink-inverse)!important;border-color:var(--dsw-alias-brand-primary)!important;
  background:var(--dsw-alias-button-primary-fill)!important;box-shadow:0 8px 20px var(--gp-shadow),inset 0 1px 0 var(--gp-shine);
  font-size:12px;font-weight:650;
}
.gp-record-actions [data-testid="gp-resume"]:hover:not(:disabled),.gp-start-call>button:hover:not(:disabled),.gp-ops-row>button:hover:not(:disabled),.gp-notice-actions>button:first-child:hover:not(:disabled),.gp-signoff>button:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)!important}
.gp-icon-btn{
  display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0;
  border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);color:var(--gp-muted);
  background:var(--gp-raised);
  transition:transform 180ms var(--gp-ease),color 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease);
}
.gp-icon-btn:hover{border-color:var(--gp-line-strong);color:var(--gp-ink);background:var(--gp-hover)}
.gp-icon-btn:active{transform:scale(.96)}
.gp-rail{
  display:flex;min-width:0;min-height:0;flex-direction:column;overflow:hidden;
  border-right:1px solid var(--gp-line);
  background:
    linear-gradient(180deg,var(--gp-gold-faint),transparent 22%),
    var(--gp-surface);
}
.gp-rail-head{display:flex;align-items:center;gap:12px;padding:20px 18px 14px}
.gp-brand-mark{
  display:grid;place-items:center;width:46px;height:46px;flex:0 0 auto;padding:0;
  border:1px solid color-mix(in srgb,var(--gp-gold) 48%,var(--gp-line));
  border-radius:16px 5px 16px 5px;color:var(--gp-gold-strong);
  background:linear-gradient(145deg,var(--gp-gold-soft),transparent 62%),var(--gp-raised);
  box-shadow:inset 0 1px 0 var(--gp-shine),0 8px 22px var(--gp-shadow);
  transition:transform 260ms var(--gp-ease),border-color 260ms var(--gp-ease);
}
.gp-brand-mark:hover{transform:translateY(-2px);border-color:var(--gp-gold)}
.gp-brand-copy{min-width:0;flex:1}
.gp-brand-copy .gp-gold-word{margin:1px 0 0;font-size:23px;font-weight:750;line-height:1.15;letter-spacing:.04em}
.gp-brand-copy p{margin:4px 0 0;overflow:hidden;color:var(--gp-muted);font-size:11px;text-overflow:ellipsis;white-space:nowrap}
.gp-rail-create{padding:0 16px 12px}
.gp-rail-create .gp-btn{width:100%}
.gp-rail-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 18px 13px;color:var(--gp-muted);font-size:11px;font-variant-numeric:tabular-nums}
.gp-rail-meta strong{color:var(--gp-gold-strong);font-size:12px}
.gp-rail-toggle{width:32px;height:32px;flex:0 0 auto;border-color:transparent;background:transparent}
.gp-fold-chevron{display:block;width:8px;height:8px;border-left:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform 200ms var(--gp-ease)}
.gp-collapsed-shortcut{display:none}
.gp-collapsed-seats{display:none}
.gp-rail-scroll{min-height:0;flex:1;padding:0 10px 12px;overflow:auto;scrollbar-width:thin}
.gp-rail-section-head{display:flex;align-items:center;justify-content:space-between;padding:8px 7px 9px;color:var(--gp-muted);font-size:11px;font-weight:650;letter-spacing:.06em}
.gp-rail-count{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 7px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-gold-strong);font:600 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-rail-tools{display:flex;flex-direction:column;gap:8px;padding:0 5px 11px}
.gp-search{position:relative;display:flex;align-items:center}
.gp-search::before{content:'';position:absolute;left:11px;width:10px;height:10px;border:1.5px solid var(--gp-muted);border-radius:50%;pointer-events:none}
.gp-search::after{content:'';position:absolute;left:21px;top:23px;width:6px;height:1.5px;background:var(--gp-muted);transform:rotate(45deg);pointer-events:none}
.gp-search input{
  width:100%;height:38px;padding:0 10px 0 34px;border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);
  color:var(--gp-ink);background:var(--gp-raised);font-size:12px;outline:none;
  transition:border-color 180ms var(--gp-ease),background 180ms var(--gp-ease);
}
.gp-search input::placeholder{color:var(--gp-faint)}
.gp-search input:focus{border-color:var(--gp-selected-border);background:var(--gp-surface)}
.gp-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.gp-filter{
  min-width:0;min-height:31px;padding:0 5px;border:1px solid transparent;border-radius:8px;
  color:var(--gp-muted);background:transparent;font-size:11px;white-space:nowrap;
  transition:color 180ms var(--gp-ease),background 180ms var(--gp-ease),border-color 180ms var(--gp-ease);
}
.gp-filter:hover{color:var(--gp-ink);background:var(--gp-gold-faint)}
.gp-filter.is-active{border-color:var(--gp-line);color:var(--gp-ink);background:color-mix(in srgb,var(--gp-surface) 76%,transparent);font-weight:650}
.gp-filter span{margin-left:4px;color:var(--gp-gold-strong);font-variant-numeric:tabular-nums}
.gp-session-list{display:flex;flex-direction:column;gap:6px}
.gp-session-row{
  position:relative;display:grid;grid-template-columns:7px minmax(0,1fr) auto;align-items:start;gap:9px;
  width:100%;min-width:0;padding:11px 9px 11px 10px;border:1px solid transparent;border-radius:12px;
  color:inherit;text-align:left;background:transparent;
  transition:transform 220ms var(--gp-ease),border-color 220ms var(--gp-ease),background 220ms var(--gp-ease);
}
.gp-session-row:hover{border-color:color-mix(in srgb,var(--gp-gold) 34%,var(--gp-line));background:var(--gp-gold-faint);transform:translateX(2px)}
.gp-session-row:active{transform:translateX(1px) scale(.992)}
.gp-session-row.is-active{border-color:color-mix(in srgb,var(--gp-gold) 46%,var(--gp-line));background:linear-gradient(110deg,var(--gp-gold-soft),var(--gp-gold-faint) 70%)}
.gp-session-row.is-active::before{content:'';position:absolute;left:-1px;top:12px;bottom:12px;width:2px;border-radius:2px;background:var(--gp-gold)}
.gp-session-dot{width:7px;height:7px;margin-top:5px;border-radius:50%;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 14%,transparent)}
.gp-session-copy{min-width:0}
.gp-session-title{display:block;overflow:hidden;color:var(--gp-ink);font-size:13px;font-weight:650;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp-session-summary{display:block;margin-top:3px;overflow:hidden;color:var(--gp-muted);font-size:10.5px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.gp-session-side{display:flex;align-items:flex-end;flex-direction:column;gap:5px}
.gp-session-time{color:var(--gp-faint);font-size:9.5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.gp-session-rowwrap{position:relative}
.gp-session-del{
  position:absolute;right:6px;top:7px;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;
  border:1px solid transparent;border-radius:7px;color:var(--gp-faint);background:color-mix(in srgb,var(--gp-surface) 82%,transparent);
  opacity:0;cursor:pointer;padding:0;font-size:12px;line-height:1;
  transition:opacity 160ms var(--gp-ease),color 160ms var(--gp-ease),border-color 160ms var(--gp-ease),background 160ms var(--gp-ease);
}
.gp-session-rowwrap:hover .gp-session-del,.gp-session-del:focus-visible{opacity:1}
.gp-session-del:hover{color:#c0392b;border-color:color-mix(in srgb,#c0392b 36%,transparent);background:color-mix(in srgb,#c0392b 10%,transparent)}
.gp-rail-empty{padding:26px 14px;color:var(--gp-muted);text-align:center;font-size:12px;line-height:1.7}
.gp-rail-roster{padding:13px 14px 16px;border-top:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 46%,transparent)}
.gp-rail-roster-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:9px;color:var(--gp-muted);font-size:10.5px}
.gp-rail-roster-head strong{color:var(--gp-ink);font-size:11px;font-weight:650}
.gp-roster{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.gp-seat-roster{
  display:flex;align-items:center;gap:7px;min-width:0;padding:7px 8px;border:1px solid var(--gp-line);border-radius:10px;
  background:color-mix(in srgb,var(--gp-surface) 60%,transparent);
}
.gp-seat-roster.is-off{opacity:.58;background:transparent}
.gp-roster-copy{min-width:0;line-height:1.25}
.gp-roster-name{display:block;font-size:11.5px;font-weight:650;white-space:nowrap}
.gp-roster-model{display:block;margin-top:2px;overflow:hidden;color:var(--gp-muted);font-size:9.5px;text-overflow:ellipsis;white-space:nowrap}
.gp-medal{
  display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:28px;height:28px;border-radius:50%;
  color:var(--gp-ink-inverse);font-size:10px;font-weight:750;letter-spacing:.02em;
  background:var(--seat-hue,var(--gp-gold));
  box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 24%,transparent),inset 0 1px 0 var(--gp-shine);
  text-shadow:0 1px 2px var(--gp-shadow);
}
.gp-medal.sm{width:23px;height:23px;font-size:9px}
.gp-medal.live{animation:gp-breathe 1.8s var(--gp-ease) infinite}
.gp-root.has-agent-pane{grid-template-columns:280px minmax(0,1fr) clamp(440px,42vw,680px)}
.gp-root.is-rail-collapsed.has-agent-pane{grid-template-columns:72px minmax(0,1fr) clamp(440px,42vw,680px)}
.gp-main{min-width:0;min-height:0;overflow:auto;padding:20px clamp(18px,2.6vw,38px) 38px;container-type:inline-size;container-name:gp-main;scrollbar-width:thin}
.gp-agent-pane{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border-left:1px solid var(--gp-line-strong);color:var(--gp-ink);background:linear-gradient(180deg,color-mix(in srgb,var(--gp-surface) 46%,var(--gp-layout)),var(--gp-layout) 28%);box-shadow:-14px 0 34px color-mix(in srgb,var(--gp-shadow) 55%,transparent);animation:gp-agent-pane-in 240ms var(--gp-ease) both}
.gp-agent-head{display:flex;align-items:center;gap:8px;min-height:58px;padding:9px 11px 9px 12px;border-bottom:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 82%,transparent)}
.gp-agent-back{display:inline-flex;align-items:center;gap:3px;min-height:36px;padding:0 8px 0 5px;border:1px solid transparent;border-radius:9px;color:var(--gp-muted);background:transparent;font-size:11px;white-space:nowrap}
.gp-agent-back:hover{color:var(--gp-ink);border-color:var(--gp-line);background:var(--gp-hover)}
.gp-agent-crumb-sep{color:var(--gp-faint);font-size:11px}
.gp-agent-title{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.gp-agent-title strong{overflow:hidden;color:var(--gp-ink);font-size:13px;font-weight:680;text-overflow:ellipsis;white-space:nowrap}
.gp-agent-title span{overflow:hidden;color:var(--gp-muted);font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.gp-agent-tool{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;padding:0;border:1px solid transparent;border-radius:9px;color:var(--gp-muted);background:transparent}
.gp-agent-tool:hover,.gp-agent-tool[aria-pressed="true"]{color:var(--gp-ink);border-color:var(--gp-line);background:var(--gp-hover)}
.gp-agent-search{padding:9px 12px;border-bottom:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 52%,transparent)}
.gp-agent-search label{display:block}
.gp-agent-search label>span{display:block;margin:0 0 5px 2px;color:var(--gp-muted);font-size:10px;font-weight:620}
.gp-agent-facts{display:flex;align-items:center;gap:5px 12px;flex-wrap:wrap;min-height:34px;padding:6px 14px;border-bottom:1px solid var(--gp-line);color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--gp-layout) 74%,var(--gp-surface))}
.gp-agent-facts span{white-space:nowrap}
.gp-agent-facts b{color:var(--gp-ink);font-weight:650}
.gp-agent-conversation{min-height:0;flex:1;overflow:auto;padding:16px 14px 24px;scrollbar-width:thin;scroll-behavior:smooth}
.gp-agent-conversation:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:-2px}
.gp-agent-turn{display:flex;flex-direction:column;gap:10px;max-width:840px;margin:0 auto 22px}
.gp-agent-turn:last-of-type{margin-bottom:4px}
.gp-chat-user{align-self:flex-end;max-width:90%;padding:10px 12px;border:1px solid color-mix(in srgb,var(--gp-info) 26%,var(--gp-line));border-radius:14px 14px 4px 14px;background:color-mix(in srgb,var(--gp-info) 7%,var(--gp-surface));box-shadow:0 1px 0 var(--gp-shine)}
.gp-chat-user>span{display:block;margin-bottom:3px;color:var(--gp-info);font-size:9.5px;font-weight:680;letter-spacing:.04em}
.gp-chat-user>b{display:block;color:var(--gp-ink);font-size:12.5px;font-weight:660}
.gp-chat-user p{margin:4px 0 0;color:var(--gp-muted);font-size:11.5px;line-height:1.58;white-space:pre-wrap}
.gp-chat-assistant{display:grid;grid-template-columns:29px minmax(0,1fr);align-items:start;gap:9px}
.gp-chat-avatar{padding-top:2px}
.gp-chat-message{min-width:0;padding:0 1px}
.gp-chat-message-head{display:flex;align-items:center;gap:6px 9px;flex-wrap:wrap;min-height:25px;color:var(--gp-muted);font-size:9.5px}
.gp-chat-message-head strong{color:var(--gp-ink);font-size:12px;font-weight:680}
.gp-chat-message-head time,.gp-chat-message-head span{white-space:nowrap}
.gp-chat-markdown{margin-top:7px;color:var(--gp-ink);font-size:13px;line-height:1.76;overflow-wrap:anywhere}
.gp-chat-markdown>:first-child{margin-top:0}
.gp-chat-markdown>:last-child{margin-bottom:0}
.gp-chat-assistant.is-live .gp-chat-message{padding:10px 11px 11px;border:1px solid color-mix(in srgb,var(--gp-info) 34%,var(--gp-line));border-radius:4px 14px 14px 14px;background:color-mix(in srgb,var(--gp-info) 4%,var(--gp-surface))}
.gp-chat-stream{padding-left:2px}
.gp-chat-thinking{display:flex;align-items:center;gap:7px;margin-top:9px;color:var(--gp-muted);font-size:11px}
.gp-chat-thinking i{width:7px;height:7px;border-radius:50%;background:var(--gp-info);animation:gp-trace-pulse 1.5s ease-in-out infinite}
.gp-agent-process{margin-top:8px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent);overflow:hidden}
.gp-agent-process summary{display:flex;align-items:center;gap:6px 8px;min-height:36px;padding:7px 9px;color:var(--gp-muted);font-size:10px;list-style:none;cursor:pointer;user-select:none}
.gp-agent-process summary::-webkit-details-marker{display:none}
.gp-agent-process summary:hover{color:var(--gp-ink);background:var(--gp-hover)}
.gp-agent-process summary b{color:var(--gp-ink);font-weight:650}
.gp-agent-process summary i{margin-left:auto;color:var(--gp-faint);font-style:normal}
.gp-agent-process[open] summary{border-bottom:1px solid var(--gp-line)}
.gp-agent-process[open] summary i{font-size:0}
.gp-agent-process[open] summary i::after{content:'收起';font-size:10px}
.gp-agent-process .gp-trace-list{padding:3px 9px 4px}
.gp-agent-process.is-empty{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;color:var(--gp-muted);font-size:10px}
.gp-agent-process.is-empty small{white-space:nowrap}
.gp-agent-empty{max-width:360px;margin:64px auto;text-align:center;color:var(--gp-muted)}
.gp-agent-empty .gp-medal{margin:0 auto 10px}
.gp-agent-empty h3{margin:0;color:var(--gp-ink);font-size:14px;font-weight:660}
.gp-agent-empty p{margin:7px 0 0;font-size:11.5px;line-height:1.7}
.gp-agent-composer{display:grid;grid-template-columns:minmax(0,1fr) 42px;gap:8px;padding:10px 12px 12px;border-top:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 88%,var(--gp-layout))}
.gp-agent-composer textarea{width:100%;min-height:54px;max-height:140px;resize:vertical;padding:9px 10px;border:1px solid var(--gp-line);border-radius:12px;color:var(--gp-ink);background:var(--gp-raised);font-size:12px;line-height:1.55;outline:none}
.gp-agent-composer textarea:focus{border-color:var(--gp-selected-border);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp-selected-border) 12%,transparent)}
.gp-agent-composer textarea::placeholder{color:var(--gp-faint)}
.gp-agent-composer>button{display:grid;place-items:center;width:42px;height:42px;align-self:end;padding:0;border:0;border-radius:12px;color:var(--gp-ink-inverse);background:var(--gp-gold);box-shadow:0 6px 16px var(--gp-shadow)}
.gp-agent-composer>button:hover:not(:disabled){filter:brightness(1.06);transform:translateY(-1px)}
.gp-agent-composer>button:disabled{opacity:.38;box-shadow:none}
.gp-agent-send-error{grid-column:1/-1;color:var(--gp-danger);font-size:10.5px;line-height:1.5}
.gp-agent-compose-off{grid-column:1/-1;display:flex;flex-direction:column;gap:2px;padding:4px 2px;color:var(--gp-muted);font-size:10.5px}
.gp-agent-compose-off b{color:var(--gp-ink);font-size:11.5px;font-weight:640}
.gp-main-top{display:flex;align-items:center;gap:10px;min-height:40px;margin-bottom:18px;color:var(--gp-muted);font-size:11.5px}
.gp-main-top strong{color:var(--gp-ink);font-size:12px;font-weight:650}
.gp-main-top .gp-crumbs{display:flex;align-items:center;gap:7px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.gp-main-top .gp-crumbs i{width:3px;height:3px;border-radius:50%;background:var(--gp-gold);opacity:.7}
.gp-main-top .gp-spacer{flex:1}
.gp-main-top .gp-icon-btn{width:34px;height:34px}
.gp-view{width:100%;max-width:1160px;margin:0 auto;animation:gp-enter 360ms var(--gp-ease) both}
.gp-welcome-hero{
  display:grid;grid-template-columns:minmax(0,1.04fr) minmax(330px,.86fr);align-items:end;gap:clamp(28px,4vw,58px);
  padding:22px 0 32px;border-bottom:1px solid var(--gp-line);
}
.gp-welcome-copy h1{margin:15px 0 0;max-width:660px;font-size:clamp(38px,4.8vw,58px);font-weight:650;line-height:1.08;letter-spacing:-.045em;text-wrap:balance}
.gp-welcome-copy h1 span{display:block}
.gp-welcome-copy h1 span:last-child{color:var(--gp-gold-strong);font-weight:520}
.gp-welcome-copy>p{max-width:52ch;margin:18px 0 0;color:var(--gp-muted);font-size:14px;line-height:1.85;text-wrap:pretty}
.gp-welcome-actions{display:flex;align-items:center;gap:14px;margin-top:24px;flex-wrap:wrap}
.gp-welcome-actions .gp-btn{min-height:46px;padding:0 20px;font-size:14px}
.gp-readiness{display:inline-flex;align-items:center;gap:8px;color:var(--gp-muted);font-size:11.5px;font-variant-numeric:tabular-nums}
.gp-readiness i{width:7px;height:7px;border-radius:50%;background:var(--gp-ok);box-shadow:0 0 0 4px color-mix(in srgb,var(--gp-ok) 14%,transparent)}
.gp-bevel{padding:6px;border:1px solid var(--gp-line);border-radius:24px;background:color-mix(in srgb,var(--gp-surface) 44%,transparent)}
.gp-core{border:1px solid var(--gp-line);border-radius:18px;background:linear-gradient(145deg,color-mix(in srgb,var(--gp-surface) 94%,var(--gp-gold) 6%),var(--gp-panel));box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-council-preview{position:relative;overflow:hidden}
.gp-council-preview .gp-core{padding:17px}
.gp-council-preview::after{content:'議';position:absolute;right:-8px;bottom:-34px;color:color-mix(in srgb,var(--gp-gold) 7%,transparent);font:700 128px/1 var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);pointer-events:none}
.gp-preview-head{position:relative;z-index:1;display:flex;align-items:center;gap:10px;margin-bottom:14px}
.gp-preview-head .gp-brand-mark{width:36px;height:36px;border-radius:12px 4px 12px 4px}
.gp-preview-head strong{display:block;font-size:13px;font-weight:680}
.gp-preview-head small{display:block;margin-top:2px;color:var(--gp-muted);font-size:10.5px}
.gp-preview-head .gp-chip{margin-left:auto}
.gp-preview-grid{position:relative;z-index:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.gp-preview-seat{display:flex;align-items:center;gap:9px;min-width:0;padding:11px;border:1px solid var(--gp-line);border-radius:12px;background:color-mix(in srgb,var(--gp-surface) 74%,transparent)}
.gp-preview-seat.is-ready{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 34%,var(--gp-line))}
.gp-preview-seat-copy{min-width:0;flex:1}
.gp-preview-seat-copy strong{display:block;font-size:12.5px;font-weight:660}
.gp-preview-seat-copy small{display:block;margin-top:2px;overflow:hidden;color:var(--gp-muted);font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.gp-seat-state{display:inline-flex;align-items:center;gap:5px;color:var(--gp-muted);font-size:10px;white-space:nowrap}
.gp-seat-state i{width:6px;height:6px;border-radius:50%;background:currentColor}
.gp-preview-seat.is-ready .gp-seat-state{color:var(--gp-ok)}
.gp-preview-foot{position:relative;z-index:1;display:flex;align-items:center;gap:8px;margin-top:13px;color:var(--gp-muted);font-size:10.5px}
.gp-preview-foot i{width:20px;height:1px;background:var(--gp-gold);opacity:.55}
.gp-stage{gap:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:28px;border-top:1px solid var(--gp-line);border-bottom:1px solid var(--gp-line)}
.gp-stage-step{position:relative;padding:20px 22px 22px 0}
.gp-stage-step+.gp-stage-step{padding-left:24px;border-left:1px solid var(--gp-line)}
.gp-stage-step span{display:block;color:var(--gp-gold-strong);font:600 10px/1 var(--font-mono,"JetBrains Mono",monospace);letter-spacing:.1em}
.gp-stage-step strong{display:block;margin-top:8px;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:18px;font-weight:620}
.gp-stage-step p{max-width:30ch;margin:6px 0 0;color:var(--gp-muted);font-size:11.5px;line-height:1.7}
.gp-stage-note{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 2px 0;color:var(--gp-muted);font-size:10.5px}
.gp-stage-note b{color:var(--gp-gold-strong);font-weight:600}
.gp-page-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin:0 0 15px}
.gp-page-head h1{margin:10px 0 0;font-size:clamp(30px,3.2vw,42px);font-weight:640;line-height:1.12;letter-spacing:-.035em}
.gp-page-head p{max-width:58ch;margin:8px 0 0;color:var(--gp-muted);font-size:12.5px;line-height:1.75}
.gp-composer-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(340px,.9fr);gap:20px;align-items:stretch;margin-top:16px}
.gp-paper{border:1px solid var(--gp-line);border-radius:var(--gp-radius-panel);background:var(--gp-panel);box-shadow:0 18px 60px var(--gp-shadow)}
.gp-workspace-bar{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(260px,380px);align-items:center;gap:12px;padding:11px 14px;border:1px solid var(--gp-line);border-radius:16px;background:var(--gp-panel);box-shadow:0 10px 30px var(--gp-shadow)}
.gp-workspace-mark{display:grid;place-items:center;width:38px;height:38px;border:1px solid var(--gp-line-strong);border-radius:12px 4px 12px 4px;color:var(--gp-gold-strong);background:var(--gp-raised)}
.gp-workspace-copy{min-width:0}
.gp-workspace-copy strong{display:block;margin-top:3px;font-size:12.5px;font-weight:680}
.gp-workspace-copy small{display:block;margin-top:2px;overflow:hidden;color:var(--gp-muted);font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.gp-workspace-field{min-width:0}
.gp-workspace-field .gp-select{width:100%;min-height:40px}
.gp-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.gp-compose-paper{padding:clamp(18px,2.2vw,28px);display:flex;flex-direction:column;gap:18px;min-width:0}
.gp-brief-section,.gp-brief-guards{display:flex;flex-direction:column;gap:13px;padding-top:16px;border-top:1px solid var(--gp-line)}
.gp-brief-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.gp-brief-section-head h3{margin:6px 0 0;font-size:19px;font-weight:640;line-height:1.15}
.gp-brief-fields{display:flex;flex-direction:column;gap:14px}
.gp-brief-guards .gp-switches{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.gp-compose-footnote{display:flex;align-items:flex-start;gap:8px;padding:2px 2px 0;color:var(--gp-muted);font-size:10.5px;line-height:1.65}
.gp-compose-footnote svg{width:16px;height:16px;flex:0 0 auto;margin-top:1px;color:var(--gp-gold-strong)}
.gp-field{display:flex;flex-direction:column;gap:7px;min-width:0}
.gp-field>label,.gp-field-label{display:flex;align-items:center;justify-content:space-between;color:var(--gp-muted);font-size:11px;font-weight:650;letter-spacing:.02em}
.gp-field>label small,.gp-field-label small{color:var(--gp-faint);font-size:10px;font-weight:500}
.gp-field input,.gp-field textarea{
  width:100%;border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);color:var(--gp-ink);
  background:color-mix(in srgb,var(--gp-panel) 72%,transparent);outline:none;
  transition:border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease);
}
.gp-field input{padding:0 13px;min-height:42px;font-size:13px}
.gp-field textarea{padding:11px 13px;font-size:13px;line-height:1.65;resize:vertical}
.gp-field input::placeholder,.gp-field textarea::placeholder{color:var(--gp-faint)}
.gp-field input:focus,.gp-field textarea:focus{border-color:color-mix(in srgb,var(--gp-gold) 62%,var(--gp-line));background:var(--gp-panel);box-shadow:0 0 0 3px var(--gp-gold-faint)}
.gp-topic-field .gp-field>label{color:var(--gp-gold-strong)}
.gp-topic-field textarea{min-height:108px!important;padding:14px 16px!important;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:20px!important;line-height:1.55!important;font-weight:600}
.gp-field-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.gp-config-paper{padding:18px;display:flex;flex-direction:column;gap:16px;min-width:0}
.gp-config-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--gp-line)}
.gp-config-head h2{margin:8px 0 0;font-size:22px;font-weight:640;line-height:1.15}
.gp-config-badges{display:flex;align-items:center;justify-content:flex-end;gap:4px;flex-wrap:wrap}
.gp-config-badges span{padding:3px 7px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-muted);font-size:9.5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.gp-config-section{display:flex;flex-direction:column;gap:10px}
.gp-config-title{display:flex;align-items:center;justify-content:space-between;color:var(--gp-muted);font-size:10.5px;font-weight:650;letter-spacing:.08em}
.gp-config-title span{color:var(--gp-gold-strong);font:600 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-seat-checks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp-seat-check{min-width:0;padding:9px 9px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent)}
.gp-seat-check.is-off{opacity:.58}
.gp-select,.gp-number{
  width:100%;min-height:38px;border:1px solid var(--gp-line);border-radius:9px;color:var(--gp-ink);
  background:color-mix(in srgb,var(--gp-panel) 76%,transparent);padding:0 10px;outline:none;
}
.gp-select:focus,.gp-number:focus{border-color:color-mix(in srgb,var(--gp-gold) 58%,var(--gp-line))}
.gp-field-help{color:var(--gp-faint);font-size:9.8px;line-height:1.55;overflow-wrap:anywhere}
.gp-config-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.gp-config-control{display:flex;flex-direction:column;gap:5px}
.gp-config-control span{color:var(--gp-muted);font-size:10.5px}
.gp-chair-control{margin-top:9px;padding-top:10px;border-top:1px solid var(--gp-line)}
.gp-order-list{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}
.gp-order-item{display:flex;align-items:center;gap:7px;min-width:0;padding:6px 8px;border:1px solid var(--gp-line);border-radius:10px;background:var(--gp-raised)}
.gp-order-item+.gp-order-item{box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-order-no{width:22px;flex:0 0 auto;color:var(--gp-faint);font:600 9.5px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-order-copy{display:flex;align-items:baseline;gap:6px;min-width:0;flex:1}
.gp-order-copy strong{display:block;font-size:11.5px;font-weight:650}
.gp-order-copy small{display:block;margin-top:0;color:var(--gp-muted);font-size:9.5px;white-space:nowrap}
.gp-order-actions{display:flex;gap:4px;flex:0 0 auto}
.gp-order-move{display:grid;place-items:center;width:27px;height:27px;padding:0;border:1px solid var(--gp-line);border-radius:7px;color:var(--gp-muted);background:var(--gp-surface);font-size:11px;font-weight:700;transition:transform 160ms var(--gp-ease),background 160ms var(--gp-ease),color 160ms var(--gp-ease)}
.gp-order-move:hover:not(:disabled){color:var(--gp-ink);background:var(--gp-hover)}
.gp-order-move:active:not(:disabled){transform:scale(.94)}
.gp-order-move:disabled{opacity:.32}
.gp-order-empty{padding:12px;border:1px dashed var(--gp-line-strong);border-radius:10px;color:var(--gp-muted);font-size:10.5px;text-align:center}
.gp-switches{display:flex;flex-direction:column;gap:8px}
.gp-switch-row{padding:9px 10px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 48%,transparent)}
.gp-truth-note{margin:0;padding:10px 12px;border-left:2px solid color-mix(in srgb,var(--gp-gold) 62%,transparent);color:var(--gp-muted);font-size:10.5px;line-height:1.7;background:var(--gp-gold-faint)}
.gp-compose-footer{position:relative;display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:16px;padding:12px 14px;border:1px solid var(--gp-line);border-radius:16px;background:var(--gp-panel);box-shadow:0 12px 36px var(--gp-shadow)}
.gp-compose-footer>.gp-notice{flex:1 1 240px}
.gp-compose-summary{min-width:0;flex:1}
.gp-compose-summary-title{display:block;color:var(--gp-muted);font-size:10.5px}
.gp-compose-summary-title b{color:var(--gp-gold-strong);font-size:13px;font-variant-numeric:tabular-nums}
.gp-compose-summary-chips{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:6px}
.gp-compose-summary-chips span{padding:2px 7px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-muted);font-size:9.5px;white-space:nowrap}
.gp-compose-actions{display:flex;align-items:center;gap:8px;flex:0 0 auto}
.gp-compose-actions .gp-btn{min-height:42px}
.gp-compose-go{min-width:158px!important}
.gp-compose-cancel{min-width:76px}
.gp-record{display:flex;flex-direction:column;gap:13px;min-width:0}
.gp-record-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding-bottom:3px}
.gp-record-title{min-width:0;flex:1}
.gp-record-kicker{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--gp-muted);font-size:11px}
.gp-record-title h2{max-width:760px;margin:9px 0 0;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:clamp(28px,3.2vw,42px);font-weight:630;line-height:1.2;letter-spacing:-.025em;text-wrap:balance}
.gp-record-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px;color:var(--gp-muted);font-size:10.5px}
.gp-record-actions{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;max-width:460px}
.gp-record-actions>button,.gp-record-actions .gp-btn{min-height:36px;padding:0 11px;border-radius:9px;font-size:11.5px}
.gp-record-actions .gp-action-danger{color:var(--gp-danger)}
.gp-brief-card{position:relative;overflow:hidden;padding:18px 20px 16px;border:1px solid color-mix(in srgb,var(--gp-gold) 28%,var(--gp-line));border-radius:18px;background:linear-gradient(112deg,color-mix(in srgb,var(--gp-surface) 86%,var(--gp-gold) 6%),var(--gp-panel));box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-brief-card::after{content:'';position:absolute;right:-60px;top:-90px;width:260px;height:260px;border:1px solid color-mix(in srgb,var(--gp-gold) 18%,transparent);border-radius:50%;box-shadow:0 0 0 28px color-mix(in srgb,var(--gp-gold) 3%,transparent),0 0 0 56px color-mix(in srgb,var(--gp-gold) 2%,transparent);pointer-events:none}
.gp-brief-grid{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1.35fr) minmax(240px,.65fr);gap:22px;align-items:start}
.gp-brief-copy h3{margin:0 0 8px;font-size:11px;color:var(--gp-gold-strong);font-weight:650;letter-spacing:.08em}
.gp-brief-copy p{margin:0;color:var(--gp-muted);font-size:12px;line-height:1.75;white-space:pre-wrap}
.gp-brief-copy p+p{margin-top:7px}
.gp-brief-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp-fact{padding:9px 10px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 62%,transparent)}
.gp-fact span{display:block;color:var(--gp-muted);font-size:9.5px}
.gp-fact strong{display:block;margin-top:3px;font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}
.gp-phase{position:relative;z-index:1;display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px;padding-top:13px;border-top:1px solid var(--gp-line);font-size:11px}
.gp-phase-track{flex:1;min-width:120px;height:4px;border-radius:4px;background:color-mix(in srgb,var(--gp-ink) 9%,transparent);overflow:hidden}
.gp-phase-track i{display:block;height:100%;border-radius:inherit;background:var(--gp-gold-strong);transition:transform 420ms var(--gp-ease);transform-origin:left}
.gp-notice{padding:13px 15px;border:1px solid var(--gp-line);border-left:3px solid var(--gp-gold);border-radius:12px;background:color-mix(in srgb,var(--gp-surface) 68%,transparent);font-size:12px;line-height:1.65}
.gp-notice--warn{border-left-color:var(--gp-warn);background:color-mix(in srgb,var(--gp-warn) 7%,var(--gp-surface))}
.gp-notice--danger{border-left-color:var(--gp-danger);background:color-mix(in srgb,var(--gp-danger) 6%,var(--gp-surface))}
.gp-notice--good{border-left-color:var(--gp-ok);background:color-mix(in srgb,var(--gp-ok) 6%,var(--gp-surface))}
.gp-notice-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;font-weight:680}
.gp-notice-body{color:var(--gp-muted)}
.gp-notice-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
.gp-viewbar{position:sticky;top:-20px;z-index:8;display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:10px 0 8px;background:linear-gradient(to bottom,var(--gp-layout) 72%,transparent)}
.gp-viewbar [role="tablist"]{display:flex;align-items:center;gap:3px;max-width:100%;padding:4px;border:1px solid var(--gp-line);border-radius:13px;background:color-mix(in srgb,var(--gp-surface) 82%,transparent);overflow:auto;scrollbar-width:none}
.gp-viewbar [role="tablist"]::-webkit-scrollbar{display:none}
.gp-viewbar [role="tab"],.gp-viewbar [role="tablist"] button{
  min-height:34px;padding:0 13px;border:0;border-radius:9px;color:var(--gp-muted);background:transparent;font-size:11.5px;font-weight:600;white-space:nowrap;
  transition:color 180ms var(--gp-ease),background 180ms var(--gp-ease),transform 180ms var(--gp-ease);
}
.gp-viewbar [role="tab"]:hover,.gp-viewbar [role="tablist"] button:hover{color:var(--gp-ink);background:var(--gp-gold-faint)}
.gp-viewbar [aria-selected="true"]{color:var(--gp-ink)!important;background:var(--gp-selected-fill)!important;box-shadow:inset 0 0 0 1px var(--gp-selected-border),inset 0 1px 0 var(--gp-shine)}
.gp-tab-body{animation:gp-enter 280ms var(--gp-ease) both}
.gp-panel{padding:16px;border:1px solid var(--gp-line);border-radius:16px;background:color-mix(in srgb,var(--gp-surface) 72%,transparent)}
.gp-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:11px}
.gp-panel-head h3{margin:0;font-size:13px;font-weight:680}
.gp-panel-head p{margin:3px 0 0;color:var(--gp-muted);font-size:10.5px}
.gp-ops{display:flex;flex-direction:column;gap:9px;padding:14px;border:1px solid color-mix(in srgb,var(--gp-gold) 28%,var(--gp-line));border-radius:15px;background:linear-gradient(120deg,var(--gp-gold-faint),color-mix(in srgb,var(--gp-surface) 68%,transparent))}
.gp-ops-row{display:flex;align-items:center;gap:8px;min-width:0}
.gp-ops-row>label{width:58px;flex:0 0 auto;color:var(--gp-muted);font-size:10.5px}
.gp-ops-field{min-width:0;flex:1}
.gp-ops-field input{width:100%!important;min-height:39px}
.gp-ops-row .gp-select{width:105px;flex:0 0 auto}
.gp-ops-row .gp-btn{min-width:68px;min-height:39px}
.gp-timeline{display:flex;flex-direction:column;gap:9px;min-width:0}
.gp-round-section{overflow:hidden;border:1px solid var(--gp-line);border-radius:14px;background:var(--gp-surface)}
.gp-round-summary{display:flex;align-items:center;gap:10px;padding:10px 12px;list-style:none;cursor:pointer;user-select:none;background:var(--gp-panel);transition:background 180ms var(--gp-ease)}
.gp-round-summary::-webkit-details-marker,.gp-track-head::-webkit-details-marker{display:none}
.gp-round-summary:hover{background:var(--gp-hover)}
.gp-round-index{display:grid;place-items:center;width:29px;height:29px;flex:0 0 auto;border:1px solid var(--gp-line-strong);border-radius:8px;color:var(--gp-gold-strong);background:var(--gp-raised);font:650 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-round-copy{min-width:0;flex:1}
.gp-round-copy strong{display:block;font-size:12px;font-weight:680}
.gp-round-copy small{display:block;margin-top:2px;color:var(--gp-muted);font-size:10px}
.gp-round-toggle{display:inline-flex;align-items:center;gap:6px;color:var(--gp-muted);font-size:10px;white-space:nowrap}
.gp-round-toggle i{width:7px;height:7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform 180ms var(--gp-ease)}
.gp-round-section[open] .gp-round-toggle i{transform:rotate(225deg)}
.gp-round-body{display:flex;flex-direction:column;gap:8px;padding:10px;border-top:1px solid var(--gp-line)}
.gp-contribution{
  position:relative;min-width:0;padding:13px 15px 14px 17px;border:1px solid var(--gp-line);border-radius:14px;
  background:color-mix(in srgb,var(--gp-surface) 72%,transparent);
  box-shadow:inset 3px 0 0 var(--seat-hue,var(--gp-gold));
  transition:border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),transform 180ms var(--gp-ease);
}
.gp-contribution:hover{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 34%,var(--gp-line));background:color-mix(in srgb,var(--gp-surface) 86%,transparent)}
.gp-contribution-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:7px}
.gp-contribution-seat{color:var(--seat-hue,var(--gp-ink));font-size:12.5px;font-weight:680}
.gp-contribution-meta time,.gp-contribution-meta .gp-cost{color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums}
.gp-contribution-meta .gp-cost{margin-left:auto}
.gp-contribution-body{color:var(--gp-ink);font-size:13px;line-height:1.72;overflow-wrap:anywhere}
.gp-contribution-body pre{margin:0;white-space:pre-wrap;font:inherit}
.gp-contribution-preview{display:-webkit-box;margin:0;overflow:hidden;color:var(--gp-muted);font-size:12.5px;line-height:1.72;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gp-fold-btn{display:inline-flex;align-items:center;min-height:25px;margin-top:8px;padding:0 9px;border:1px solid var(--gp-line);border-radius:7px;color:var(--gp-muted);background:var(--gp-raised);font-size:10px;font-weight:600;transition:color 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease)}
.gp-fold-btn:hover{color:var(--gp-ink);border-color:var(--gp-line-strong);background:var(--gp-hover)}
.gp-live-buffer{padding:10px 11px;border-left:2px solid var(--gp-info);border-radius:0 8px 8px 0;background:color-mix(in srgb,var(--gp-info) 6%,transparent);color:var(--gp-muted);font-size:12px;line-height:1.65;white-space:pre-wrap}
.gp-live-label{display:inline-flex;align-items:center;gap:6px;margin-bottom:5px;color:var(--gp-info);font-size:10.5px;font-weight:650}
.gp-protocol{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.gp-protocol span{display:inline-flex;align-items:center;min-height:22px;padding:2px 7px;border:1px solid color-mix(in srgb,var(--chip-hue,var(--gp-muted)) 35%,transparent);border-radius:6px;color:var(--chip-hue,var(--gp-muted));background:color-mix(in srgb,var(--chip-hue,var(--gp-muted)) 7%,transparent);font-size:10px}
.gp-chair-extra{display:flex;flex-direction:column;gap:5px;margin-top:9px;padding-top:8px;border-top:1px dashed var(--gp-line);font-size:11px;line-height:1.6}
.gp-chair-extra b{font-weight:650}
.gp-user-note{padding:11px 13px;border:1px solid color-mix(in srgb,var(--dsw-alias-link) 25%,var(--gp-line));border-left:3px solid var(--dsw-alias-link);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-link) 4%,var(--gp-surface))}
.gp-user-note header{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-bottom:5px;color:var(--gp-muted);font-size:10.5px}
.gp-user-note header b{color:var(--dsw-alias-link);font-weight:680}
.gp-user-note p{margin:0;font-size:12.5px;line-height:1.65;white-space:pre-wrap}
.gp-empty{padding:46px 20px;border:1px dashed var(--gp-line-strong);border-radius:16px;text-align:center;background:color-mix(in srgb,var(--gp-surface) 36%,transparent)}
.gp-empty-mark{display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;margin-bottom:12px;border:1px solid color-mix(in srgb,var(--gp-gold) 36%,var(--gp-line));border-radius:15px 5px 15px 5px;color:var(--gp-gold-strong);background:var(--gp-gold-faint)}
.gp-empty h3{margin:0;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:19px;font-weight:620}
.gp-empty p{max-width:46ch;margin:7px auto 14px;color:var(--gp-muted);font-size:12px;line-height:1.7}
.gp-start-call{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 18px;border:1px solid color-mix(in srgb,var(--gp-gold) 36%,var(--gp-line));border-radius:15px;background:linear-gradient(115deg,var(--gp-gold-soft),var(--gp-gold-faint) 65%)}
.gp-start-call h3{margin:0;font-size:13px;font-weight:680}
.gp-start-call p{margin:4px 0 0;color:var(--gp-muted);font-size:11px;line-height:1.65}
.gp-topology{
  position:relative;height:570px;min-height:570px;overflow:hidden;border:1px solid var(--gp-line);border-radius:20px;
  background:
    radial-gradient(circle at 50% 50%,color-mix(in srgb,var(--gp-gold) 13%,transparent),transparent 34%),
    repeating-radial-gradient(circle at 50% 50%,transparent 0 56px,color-mix(in srgb,var(--gp-gold) 7%,transparent) 57px 58px),
    color-mix(in srgb,var(--gp-surface) 66%,transparent);
}
.gp-topology::before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent 49.9%,var(--gp-line) 50%,transparent 50.1%),linear-gradient(0deg,transparent 49.9%,var(--gp-line) 50%,transparent 50.1%);opacity:.45;pointer-events:none}
.gp-topology-links{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.gp-topology-node{
  position:absolute;display:flex;flex-direction:column;gap:6px;width:184px;min-width:0;padding:12px;
  border:1px solid color-mix(in srgb,var(--seat-hue,var(--gp-muted)) 34%,var(--gp-line));border-radius:14px;color:var(--gp-ink);text-align:left;
  background:color-mix(in srgb,var(--gp-surface) 94%,var(--seat-hue,var(--gp-muted)) 6%);
  box-shadow:0 10px 28px var(--gp-shadow),inset 0 1px 0 var(--gp-shine);
  transform:translate(-50%,-50%);
  transition:transform 240ms var(--gp-ease),border-color 240ms var(--gp-ease),box-shadow 240ms var(--gp-ease),background 240ms var(--gp-ease);
}
.gp-topology-node:hover{z-index:2;border-color:var(--seat-hue,var(--gp-gold));background:color-mix(in srgb,var(--gp-surface) 92%,var(--seat-hue,var(--gp-gold)) 8%);transform:translate(-50%,-52%);box-shadow:0 14px 34px color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 16%,transparent)}
.gp-topology-node:active{transform:translate(-50%,-50%) scale(.985)}
.gp-topology-node.is-live{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-info)) 72%,var(--gp-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 13%,transparent),0 12px 30px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 15%,transparent)}
.gp-topology-node.is-chairman{left:50%;top:13%;width:168px;border-color:color-mix(in srgb,var(--gp-gold) 48%,var(--gp-line));background:linear-gradient(140deg,var(--gp-gold-soft),color-mix(in srgb,var(--gp-surface) 85%,var(--gp-gold) 5%))}
.gp-topology-node[data-pos="0"]{left:81%;top:24%}
.gp-topology-node[data-pos="1"]{left:81%;top:77%}
.gp-topology-node[data-pos="2"]{left:19%;top:77%}
.gp-topology-node[data-pos="3"]{left:19%;top:24%}
.gp-topology-node-head{display:flex;align-items:center;gap:7px;min-width:0}
.gp-topology-node-name{min-width:0;font-size:12px;font-weight:680;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp-topology-node-order{margin-left:auto;color:var(--gp-faint);font:600 9px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-topology-node-state{display:inline-flex;align-items:center;gap:4px;color:var(--gp-muted);font-size:9.5px}
.gp-topology-node-state i{width:5px;height:5px;border-radius:50%;background:var(--seat-hue,var(--gp-muted))}
.gp-topology-node.is-live .gp-topology-node-state{color:var(--seat-hue,var(--gp-info));font-weight:650}
.gp-topology-preview{min-height:18px;overflow:hidden;color:var(--gp-muted);font-size:10px;line-height:1.55;text-overflow:ellipsis;white-space:nowrap}
.gp-topology-context{display:flex;align-items:center;gap:7px;color:var(--gp-faint);font-size:9.5px;font-variant-numeric:tabular-nums}
.gp-topology-load{height:3px;flex:1;border-radius:3px;background:color-mix(in srgb,var(--gp-ink) 8%,transparent);overflow:hidden}
.gp-topology-load i{display:block;height:100%;border-radius:inherit;background:var(--seat-hue,var(--gp-gold))}
.gp-topo-hub{
  position:absolute;left:50%;top:50%;width:258px;padding:17px 18px 15px;border:1px solid color-mix(in srgb,var(--gp-gold) 58%,var(--gp-line));border-radius:18px;
  color:var(--gp-ink);background:radial-gradient(180px 100px at 50% 0%,var(--gp-gold-soft),transparent 76%),color-mix(in srgb,var(--gp-surface) 90%,var(--gp-gold) 8%);
  box-shadow:0 0 0 5px var(--gp-gold-faint),0 18px 46px color-mix(in srgb,var(--gp-gold) 16%,transparent),inset 0 1px 0 var(--gp-shine);
  transform:translate(-50%,-50%);text-align:center;
}
.gp-topo-hub-title{display:flex;align-items:center;justify-content:center;gap:7px;color:var(--gp-gold-strong);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:16px;font-weight:680}
.gp-topo-hub-live{margin-top:5px;color:var(--gp-muted);font-size:10px}
.gp-topo-hub-live.is-live{color:var(--gp-info);font-weight:650}
.gp-topo-hub-latest{margin:9px 0 0;padding:8px 9px;border:1px solid var(--gp-line);border-radius:9px;color:var(--gp-muted);font-size:10px;line-height:1.55;background:color-mix(in srgb,var(--gp-surface) 54%,transparent);text-align:left}
.gp-topo-hub-counts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-top:9px}
.gp-topo-hub-counts span{padding:6px 4px;border:1px solid var(--gp-line);border-radius:8px;color:var(--gp-muted);font-size:9px}
.gp-topo-hub-counts b{display:block;margin-bottom:2px;color:var(--gp-ink);font-size:12px;font-variant-numeric:tabular-nums}
.gp-topo-hub-foot{margin-top:9px;color:var(--gp-faint);font-size:9.5px}
.gp-topo-link-live{stroke-dasharray:6 5;animation:gp-topo-dash 1.6s var(--gp-ease) infinite}
.gp-seat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.gp-seat-card{display:flex;flex-direction:column;min-width:0;padding:14px;border:1px solid var(--gp-line);border-radius:15px;background:color-mix(in srgb,var(--gp-surface) 70%,transparent);box-shadow:inset 3px 0 0 var(--seat-hue,var(--gp-gold));cursor:pointer;transition:transform 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease)}
.gp-seat-card:hover{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 44%,var(--gp-line));background:color-mix(in srgb,var(--gp-surface) 88%,var(--seat-hue,var(--gp-gold)) 5%);transform:translateY(-2px);box-shadow:inset 3px 0 0 var(--seat-hue,var(--gp-gold)),0 10px 24px var(--gp-shadow)}
.gp-seat-card:active{transform:translateY(0) scale(.993)}
.gp-seat-card:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:3px}
.gp-seat-card-head{display:flex;align-items:center;gap:9px;width:100%;min-width:0;color:inherit;text-align:left}
.gp-seat-card-copy{min-width:0;flex:1}
.gp-seat-card-copy strong{display:block;color:var(--seat-hue,var(--gp-ink));font-size:13px}
.gp-seat-card-copy small{display:block;margin-top:2px;color:var(--gp-muted);font-size:10px}
.gp-seat-card-arrow{color:var(--gp-faint);font-size:16px;transition:transform 180ms var(--gp-ease)}
.gp-seat-card:hover .gp-seat-card-arrow{color:var(--gp-gold-strong);transform:translate(2px,-2px)}
.gp-seat-card-metrics{display:flex;gap:5px;flex-wrap:wrap;margin-top:9px}
.gp-seat-card-preview{display:-webkit-box;margin-top:9px;overflow:hidden;color:var(--gp-muted);font-size:11.5px;line-height:1.65;-webkit-line-clamp:3;-webkit-box-orient:vertical}
.gp-seat-card-cta{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:11px;border-top:1px solid var(--gp-line);color:var(--gp-faint);font-size:9.5px}
.gp-seat-card-cta b{color:var(--gp-muted);font-size:10px;font-weight:600;white-space:nowrap}
.gp-seat-card:hover .gp-seat-card-cta b{color:var(--gp-ink)}
.gp-ledger-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px}
.gp-ledger-stat{padding:10px 11px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 54%,transparent)}
.gp-ledger-stat b{display:block;font-size:18px;line-height:1;font-variant-numeric:tabular-nums}
.gp-ledger-stat span{display:block;margin-top:4px;color:var(--gp-muted);font-size:10px}
.gp-issue{padding:12px 0;border-top:1px solid var(--gp-line)}
.gp-issue:first-of-type{border-top:0;padding-top:0}
.gp-issue-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.gp-issue-id{font:650 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-issue-summary{margin-top:6px;font-size:13px;line-height:1.65}
.gp-issue-meta{margin-top:4px;color:var(--gp-muted);font-size:10.5px}
.gp-issue details{margin-top:7px}
.gp-issue details summary{cursor:pointer;color:var(--gp-muted);font-size:10.5px}
.gp-audit{display:grid;grid-template-columns:88px minmax(0,1fr);gap:5px 12px;margin-top:9px;padding:10px 12px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 48%,transparent);font-size:11px;line-height:1.6}
.gp-audit dt{color:var(--gp-faint)}
.gp-audit dd{margin:0;color:var(--gp-ink);overflow-wrap:anywhere}
.gp-audit dd.is-missing{color:var(--gp-warn-label)}
.gp-receipt{padding:10px 0;border-top:1px solid var(--gp-line);font-size:11.5px;line-height:1.65}
.gp-receipt:first-of-type{border-top:0;padding-top:0}
.gp-receipt-status{font-size:10px;font-weight:650}
.gp-verdict{position:relative;overflow:hidden;padding:20px;border:1px solid color-mix(in srgb,var(--gp-gold) 46%,var(--gp-line));border-radius:18px;background:linear-gradient(145deg,var(--gp-gold-faint),var(--gp-panel) 42%);box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-verdict::before{content:'断';position:absolute;right:18px;top:14px;display:grid;place-items:center;width:42px;height:42px;border:1px solid color-mix(in srgb,var(--gp-gold) 36%,var(--gp-line));border-radius:14px 5px 14px 5px;color:var(--gp-gold-strong);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:18px;background:var(--gp-gold-faint)}
.gp-verdict-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;max-width:calc(100% - 56px);margin-bottom:13px}
.gp-verdict-title{color:var(--gp-gold-strong);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:16px;font-weight:680}
.gp-verdict-summary{max-width:78ch;margin:0;font-size:15px;font-weight:520;line-height:1.85;white-space:pre-wrap;text-wrap:pretty}
.gp-recommendation{max-width:80ch;margin-top:12px;padding:12px 14px;border-left:2px solid var(--gp-gold);border-radius:0 10px 10px 0;background:var(--gp-gold-faint);font-size:13px;line-height:1.75;white-space:pre-wrap}
.gp-verdict-section{margin-top:16px;padding-top:13px;border-top:1px solid var(--gp-line)}
.gp-verdict-section h4{margin:0 0 8px;color:var(--gp-muted);font-size:10.5px;font-weight:680;letter-spacing:.06em}
.gp-verdict-row{padding:8px 0;border-top:1px solid var(--gp-line);font-size:12px;line-height:1.65}
.gp-verdict-row:first-of-type{border-top:0;padding-top:0}
.gp-action-card{padding:10px 11px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 54%,transparent)}
.gp-action-card+.gp-action-card{margin-top:7px}
.gp-action-card b{font-size:12.5px}
.gp-action-meta{display:flex;gap:5px 12px;flex-wrap:wrap;margin-top:6px;color:var(--gp-muted);font-size:10.5px;line-height:1.55}
.gp-signoff{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:15px;padding-top:14px;border-top:1px solid var(--gp-line)}
.gp-signoff>div{min-width:220px;flex:1}
.gp-drawer-layer{
  --gp-gold:var(--dsw-alias-brand-primary);
  --gp-gold-strong:var(--dsw-alias-brand-primary);
  --gp-gold-soft:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);
  --gp-gold-faint:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);
  --gp-ink:var(--dsw-alias-label-primary);
  --gp-muted:var(--dsw-alias-label-secondary);
  --gp-faint:var(--dsw-alias-label-tertiary);
  --gp-line:var(--dsw-alias-border-l2);
  --gp-line-strong:var(--dsw-alias-border-l4);
  --gp-surface:var(--dsw-alias-bg-layer-1);
  --gp-layout:var(--dsw-alias-bg-base);
  --gp-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--dsw-alias-bg-base));
  --gp-raised:var(--dsw-alias-bg-layer-2);
  --gp-hover:var(--dsw-alias-interactive-bg-hover);
  --gp-selected-fill:var(--dsw-alias-appearance-selected-fill);
  --gp-selected-border:var(--dsw-alias-appearance-selected-border);
  --gp-ink-inverse:var(--dsw-alias-label-primary-inverted);
  --gp-info:var(--dsw-alias-state-business-primary);
  --gp-ok:var(--dsw-alias-state-success-primary);
  --gp-warn:var(--dsw-alias-state-warn-primary);
  --gp-warn-label:var(--dsw-alias-state-warn-label);
  --gp-danger:var(--dsw-alias-state-error-primary);
  --gp-done:var(--dsw-alias-state-done-primary);
  --gp-shadow:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 16%,transparent);
  --gp-shadow-strong:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 24%,transparent);
  --gp-shine:color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 26%,transparent);
  --gp-ease:cubic-bezier(.22,1,.36,1);
  position:fixed;inset:0;z-index:70;display:flex;justify-content:flex-end;background:var(--dsw-alias-bg-mask-1);animation:gp-fade 180ms var(--gp-ease) both;
}
.gp-drawer{display:flex;flex-direction:column;gap:12px;width:min(580px,97vw);height:100%;padding:20px;border-left:1px solid var(--gp-line-strong);color:var(--gp-ink);background:var(--gp-layout);box-shadow:-24px 0 70px var(--gp-shadow-strong);animation:gp-drawer-in 300ms var(--gp-ease) both}
.gp-drawer-head{display:flex;align-items:center;gap:10px;padding-bottom:13px;border-bottom:1px solid var(--gp-line)}
.gp-drawer-identity{min-width:0;flex:1}
.gp-drawer-identity strong{display:block;color:var(--seat-hue,var(--gp-ink));font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:19px;font-weight:650}
.gp-drawer-identity small{display:block;margin-top:3px;color:var(--gp-muted);font-size:10.5px}
.gp-drawer-tabs [role="tablist"]{display:flex;gap:3px;padding:3px;border:1px solid var(--gp-line);border-radius:11px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent)}
.gp-drawer-tabs [role="tab"],.gp-drawer-tabs [role="tablist"] button{flex:1;min-height:34px;border:0;border-radius:8px;color:var(--gp-muted);background:transparent;font-size:11.5px}
.gp-drawer-tabs [aria-selected="true"]{color:var(--gp-ink)!important;background:var(--gp-selected-fill)!important;box-shadow:inset 0 0 0 1px var(--gp-selected-border)}
.gp-drawer-body{min-height:0;flex:1;overflow:auto;display:flex;flex-direction:column;gap:9px;padding-right:2px;scrollbar-width:thin}
.gp-track-panel{display:flex;flex-direction:column;gap:12px;padding-bottom:8px}
.gp-track-search{position:sticky;top:-1px;z-index:3;padding:1px 0 8px;background:linear-gradient(var(--gp-layout) 78%,transparent)}
.gp-track-search-label{display:block;margin:0 0 5px 2px;color:var(--gp-muted);font-size:10px;font-weight:620;letter-spacing:.04em}
.gp-track-overview{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.gp-track-stat{min-width:0;padding:10px 9px;border:1px solid var(--gp-line);border-radius:12px;background:linear-gradient(145deg,color-mix(in srgb,var(--gp-surface) 78%,transparent),color-mix(in srgb,var(--seat-hue,var(--gp-info)) 5%,transparent))}
.gp-track-stat>span{display:block;color:var(--gp-muted);font-size:10px;letter-spacing:.04em}
.gp-track-stat b{display:block;margin-top:3px;overflow:hidden;color:var(--gp-ink);font-size:14px;font-weight:690;font-variant-numeric:tabular-nums;text-overflow:ellipsis;white-space:nowrap}
.gp-track-stat small{display:block;margin-top:2px;overflow:hidden;color:var(--gp-faint);font-size:9.5px;text-overflow:ellipsis;white-space:nowrap}
.gp-track-card{overflow:hidden;border:1px solid var(--gp-line);border-radius:14px;background:var(--gp-surface);box-shadow:0 1px 0 var(--gp-shine)}
.gp-track-head{display:flex;align-items:center;gap:8px;min-height:44px;padding:9px 12px;list-style:none;cursor:pointer;user-select:none;font-size:11px;background:linear-gradient(90deg,color-mix(in srgb,var(--seat-hue,var(--gp-info)) 6%,var(--gp-panel)),var(--gp-panel) 60%)}
.gp-track-head::-webkit-details-marker{display:none}
.gp-track-head:hover{background:var(--gp-hover)}
.gp-track-card[open] .gp-track-head{border-bottom:1px solid var(--gp-line)}
.gp-track-round-no{color:var(--gp-ink);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:13px;font-weight:680}
.gp-track-bar{width:70px;height:4px;margin-left:auto;border-radius:4px;background:color-mix(in srgb,var(--gp-ink) 8%,transparent);overflow:hidden}
.gp-track-bar i{display:block;height:100%;border-radius:inherit;background:var(--seat-hue,var(--gp-ink));transition:width 240ms var(--gp-ease)}
.gp-track-toggle{color:var(--gp-faint);font-size:9.5px}
.gp-track-body{display:flex;flex-direction:column;gap:10px;padding:10px}
.gp-track-turn,.gp-track-failed,.gp-track-live{padding:11px;border:1px solid var(--gp-line);border-radius:12px;background:color-mix(in srgb,var(--gp-surface) 72%,var(--gp-layout))}
.gp-track-turn-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding-bottom:9px;border-bottom:1px solid var(--gp-line)}
.gp-track-turn-head>div:first-child{display:flex;flex-direction:column;gap:2px;min-width:0}
.gp-track-turn-kicker{color:var(--seat-hue,var(--gp-info));font-size:10.5px;font-weight:690;letter-spacing:.05em}
.gp-track-turn-head b{color:var(--gp-ink);font-size:12.5px;font-weight:620}
.gp-track-turn-metrics{display:flex;align-items:center;justify-content:flex-end;gap:5px 8px;flex-wrap:wrap;color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums}
.gp-trace-state{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:999px;font-size:9.5px;font-weight:680;line-height:1.35;white-space:nowrap}
.gp-trace-state.is-running{color:var(--gp-info);background:color-mix(in srgb,var(--gp-info) 12%,transparent)}
.gp-trace-state.is-completed{color:var(--gp-ok);background:color-mix(in srgb,var(--gp-ok) 12%,transparent)}
.gp-trace-state.is-failed{color:var(--gp-danger);background:color-mix(in srgb,var(--gp-danger) 12%,transparent)}
.gp-trace-state.is-cancelled{color:var(--gp-muted);background:color-mix(in srgb,var(--gp-muted) 10%,transparent)}
.gp-trace-state.is-info{color:var(--gp-warn);background:color-mix(in srgb,var(--gp-warn) 12%,transparent)}
.gp-trace-list{display:flex;flex-direction:column;padding-top:5px}
.gp-trace-item{position:relative;display:grid;grid-template-columns:30px minmax(0,1fr);gap:8px;padding:7px 0;min-height:48px}
.gp-trace-item:not(:last-child)::before{content:'';position:absolute;left:14px;top:33px;bottom:-12px;width:1px;background:var(--gp-line-strong)}
.gp-trace-node{position:relative;z-index:1;display:grid;place-items:center;width:29px;height:29px;border:1px solid var(--gp-line);border-radius:9px;color:var(--gp-muted);background:var(--gp-raised)}
.gp-trace-item.is-running .gp-trace-node{color:var(--gp-info);border-color:color-mix(in srgb,var(--gp-info) 42%,var(--gp-line));background:color-mix(in srgb,var(--gp-info) 10%,var(--gp-raised));box-shadow:0 0 0 4px color-mix(in srgb,var(--gp-info) 6%,transparent)}
.gp-trace-item.is-completed .gp-trace-node{color:var(--gp-ok);border-color:color-mix(in srgb,var(--gp-ok) 32%,var(--gp-line))}
.gp-trace-item.is-failed .gp-trace-node{color:var(--gp-danger);border-color:color-mix(in srgb,var(--gp-danger) 38%,var(--gp-line));background:color-mix(in srgb,var(--gp-danger) 8%,var(--gp-raised))}
.gp-trace-content{min-width:0;padding-top:1px}
.gp-trace-title{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.gp-trace-title b{min-width:0;color:var(--gp-ink);font-size:12px;font-weight:620;line-height:1.5;overflow-wrap:anywhere}
.gp-trace-title time{flex:none;color:var(--gp-faint);font-size:9.5px;font-variant-numeric:tabular-nums}
.gp-trace-content p{margin:3px 0 0;color:var(--gp-muted);font-size:10.5px;line-height:1.55;overflow-wrap:anywhere}
.gp-trace-meta{display:flex;gap:4px 8px;flex-wrap:wrap;align-items:center;margin-top:4px;color:var(--gp-faint);font-size:9.5px;line-height:1.45}
.gp-trace-meta .gp-trace-state{padding:1px 5px}
.gp-trace-legacy{display:flex;flex-direction:column;gap:2px;margin-top:8px;padding:8px 9px;border:1px dashed var(--gp-line-strong);border-radius:9px;color:var(--gp-muted);background:color-mix(in srgb,var(--gp-surface) 52%,transparent);font-size:10.5px;line-height:1.55}
.gp-trace-legacy b{color:var(--gp-ink);font-size:11px}
.gp-trace-output{margin-top:7px;border-top:1px solid var(--gp-line)}
.gp-trace-output summary{min-height:36px;padding:9px 0 2px;color:var(--gp-muted);font-size:10.5px;cursor:pointer}
.gp-trace-output summary:hover{color:var(--gp-ink)}
.gp-trace-output-body{padding:7px 2px 2px;color:var(--gp-ink);font-size:12px;line-height:1.7}
.gp-track-live{border-color:color-mix(in srgb,var(--gp-info) 42%,var(--gp-line));background:linear-gradient(145deg,color-mix(in srgb,var(--gp-info) 8%,var(--gp-surface)),var(--gp-surface) 58%)}
.gp-track-live>header{display:flex;align-items:center;gap:7px;padding-bottom:8px;border-bottom:1px solid color-mix(in srgb,var(--gp-info) 20%,var(--gp-line))}
.gp-track-live>header b{min-width:0;flex:1;color:var(--gp-ink);font-size:12px;font-weight:650}
.gp-track-live>header span:last-child{color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums}
.gp-track-live-pulse{width:8px;height:8px;flex:none;border-radius:50%;background:var(--gp-info);box-shadow:0 0 0 4px color-mix(in srgb,var(--gp-info) 14%,transparent);animation:gp-trace-pulse 1.5s ease-in-out infinite}
.gp-track-live-buffer{margin-top:7px;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--gp-info) 6%,var(--gp-layout))}
.gp-track-live-buffer span{display:block;color:var(--gp-info);font-size:9.5px;font-weight:680;letter-spacing:.05em}
.gp-track-live-buffer p{margin:3px 0 0;color:var(--gp-ink);font-size:11.5px;line-height:1.6;white-space:pre-wrap}
.gp-track-failed{border-color:color-mix(in srgb,var(--gp-danger) 34%,var(--gp-line));background:color-mix(in srgb,var(--gp-danger) 4%,var(--gp-surface))}
.gp-track-failed>header{display:flex;align-items:center;gap:6px 8px;flex-wrap:wrap;color:var(--gp-muted);font-size:10px}
.gp-track-failed>header b{color:var(--gp-ink);font-size:12px}
.gp-track-failed-reason{margin:8px 0 0;color:var(--gp-danger);font-size:11.5px;line-height:1.6;overflow-wrap:anywhere}
.gp-metrics-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.gp-metric{padding:9px 8px;border:1px solid var(--gp-line);border-radius:9px;background:color-mix(in srgb,var(--gp-surface) 58%,transparent);text-align:center}
.gp-metric span{display:block;color:var(--gp-muted);font-size:9px}
.gp-metric b{display:block;margin-top:3px;font-size:12px;font-variant-numeric:tabular-nums}
.gp-context-table{width:100%;border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums}
.gp-context-table th{padding:5px 7px 5px 0;color:var(--gp-faint);font-weight:600;text-align:left}
.gp-context-table td{padding:6px 7px 6px 0;border-top:1px solid var(--gp-line);color:var(--gp-muted)}
.gp-context-table td:first-child{color:var(--gp-ink)}
.gp-skeleton{display:flex;flex-direction:column;gap:12px}
.gp-skeleton-bar{height:12px;border-radius:6px;background:linear-gradient(90deg,color-mix(in srgb,var(--gp-ink) 6%,transparent),color-mix(in srgb,var(--gp-ink) 12%,transparent),color-mix(in srgb,var(--gp-ink) 6%,transparent));background-size:200% 100%;animation:gp-shimmer 1.5s var(--gp-ease) infinite}
.gp-skeleton-card{height:112px;border:1px solid var(--gp-line);border-radius:16px;background:color-mix(in srgb,var(--gp-surface) 46%,transparent)}
.gp-error-state{display:flex;align-items:flex-start;gap:11px;padding:15px 16px;border:1px solid color-mix(in srgb,var(--gp-danger) 36%,var(--gp-line));border-radius:14px;color:var(--gp-danger);background:color-mix(in srgb,var(--gp-danger) 6%,var(--gp-surface));font-size:12px;line-height:1.7}
.gp-fade-in{animation:gp-enter 320ms var(--gp-ease) both}
@keyframes gp-enter{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes gp-fade{from{opacity:0}to{opacity:1}}
@keyframes gp-drawer-in{from{opacity:.7;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes gp-agent-pane-in{from{opacity:.72;transform:translateX(22px)}to{opacity:1;transform:none}}
@keyframes gp-breathe{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 48%,transparent)}50%{box-shadow:0 0 0 7px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 8%,transparent)}}
@keyframes gp-topo-dash{to{stroke-dashoffset:-22}}
@keyframes gp-shimmer{from{background-position:100% 0}to{background-position:-100% 0}}
@keyframes gp-trace-pulse{0%,100%{transform:scale(.9);opacity:.72}50%{transform:scale(1.12);opacity:1}}
@media (max-width:560px){
  .gp-track-overview{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp-track-head{flex-wrap:wrap}
  .gp-track-bar{display:none}
  .gp-track-turn-head{flex-direction:column}
  .gp-track-turn-metrics{justify-content:flex-start}
}
@container gp-main (max-width:880px){
  .gp-welcome-hero{grid-template-columns:minmax(0,1fr);align-items:start;gap:28px}
  .gp-welcome-copy h1{max-width:720px}
  .gp-composer-layout{grid-template-columns:minmax(0,1fr);align-items:start}
  .gp-workspace-bar{grid-template-columns:auto minmax(0,1fr)}
  .gp-workspace-field{grid-column:1/-1}
  .gp-brief-grid{grid-template-columns:minmax(0,1fr)}
  .gp-record-head{flex-direction:column}
  .gp-record-actions{justify-content:flex-start;max-width:none}
  .gp-topology{height:auto;min-height:0;padding:18px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;background:radial-gradient(circle at 50% 25%,color-mix(in srgb,var(--gp-gold) 12%,transparent),transparent 46%),color-mix(in srgb,var(--gp-surface) 60%,transparent)}
  .gp-topology-links{display:none}
  .gp-topology-node,.gp-topo-hub{position:relative!important;left:auto!important;top:auto!important;width:auto!important;transform:none!important}
  .gp-topology-node:hover{transform:translateY(-2px)!important}
  .gp-topology-node:active{transform:scale(.985)!important}
  .gp-topology-node.is-chairman{grid-column:1/-1;justify-self:center;width:min(100%,320px)!important}
  .gp-topo-hub{grid-column:1/-1;grid-row:2;justify-self:center;width:min(100%,420px)!important}
  .gp-topology-node[data-pos="0"],.gp-topology-node[data-pos="1"],.gp-topology-node[data-pos="2"],.gp-topology-node[data-pos="3"]{grid-row:auto}
}
@container gp-main (max-width:620px){
  .gp-page-head{display:block}
  .gp-stage{grid-template-columns:minmax(0,1fr)}
  .gp-stage-step,.gp-stage-step+.gp-stage-step{padding:16px 0;border-left:0}
  .gp-stage-step+.gp-stage-step{border-top:1px solid var(--gp-line)}
  .gp-preview-grid,.gp-seat-grid,.gp-seat-checks,.gp-field-pair,.gp-brief-guards .gp-switches{grid-template-columns:minmax(0,1fr)}
  .gp-brief-facts{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp-ops-row{align-items:stretch;flex-direction:column}
  .gp-ops-row>label{width:auto}
  .gp-ops-row .gp-select{width:100%}
  .gp-ops-row .gp-btn{width:100%}
  .gp-topology{grid-template-columns:minmax(0,1fr)}
  .gp-topology-node.is-chairman,.gp-topo-hub{grid-column:auto;width:100%!important}
  .gp-seat-grid{grid-template-columns:minmax(0,1fr)}
  .gp-ledger-summary{grid-template-columns:repeat(3,minmax(0,1fr))}
  .gp-audit{grid-template-columns:minmax(0,1fr);gap:1px}
  .gp-audit dd{margin-bottom:7px}
  .gp-metrics-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .gp-start-call{align-items:flex-start;flex-direction:column}
  .gp-compose-footer{align-items:stretch;flex-direction:column}
  .gp-compose-actions{width:100%}
  .gp-compose-actions .gp-btn{flex:1}
}
@media (min-width:981px){
  .gp-root.is-rail-collapsed{grid-template-columns:72px minmax(0,1fr)}
  .gp-root.is-rail-collapsed .gp-rail-head{flex-direction:column;gap:9px;padding:16px 8px 10px}
  .gp-root.is-rail-collapsed .gp-brand-copy{display:none}
  .gp-root.is-rail-collapsed .gp-rail-toggle{width:30px;height:30px;color:var(--gp-muted)}
  .gp-root.is-rail-collapsed .gp-rail-toggle .gp-fold-chevron{transform:rotate(225deg)}
  .gp-root.is-rail-collapsed .gp-rail-create{padding:0 10px 10px}
  .gp-root.is-rail-collapsed .gp-rail-create .gp-btn{width:44px;min-width:44px;min-height:44px;margin:0 auto;padding:0;border-radius:12px}
  .gp-root.is-rail-collapsed .gp-create-label{display:none}
  .gp-root.is-rail-collapsed .gp-rail-meta,
  .gp-root.is-rail-collapsed .gp-rail-scroll,
  .gp-root.is-rail-collapsed .gp-rail-roster{display:none}
  .gp-root.is-rail-collapsed .gp-collapsed-shortcut{
    display:flex;align-items:center;flex-direction:column;gap:4px;width:46px;margin:3px auto 0;padding:9px 0;
    border:1px solid var(--gp-line);border-radius:10px;color:var(--gp-muted);background:var(--gp-raised);font-size:9px;
  }
  .gp-root.is-rail-collapsed .gp-collapsed-shortcut:hover{color:var(--gp-ink);border-color:var(--gp-line-strong);background:var(--gp-hover)}
  .gp-root.is-rail-collapsed .gp-collapsed-shortcut b{color:var(--gp-gold-strong);font-size:10px;font-variant-numeric:tabular-nums}
  .gp-root.is-rail-collapsed .gp-collapsed-seats{display:flex;align-items:center;flex-direction:column;gap:8px;margin-top:auto;padding:12px 0 14px}
  .gp-root.is-rail-collapsed .gp-collapsed-seats-label{padding:2px 5px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-muted);font-size:9px;font-variant-numeric:tabular-nums}
  .gp-root.is-rail-collapsed .gp-collapsed-seat{display:inline-flex}
}
@media (max-width:980px){
  .gp-root{display:block;height:100%;overflow:auto;border-radius:14px}
  .gp-rail{max-height:none;border-right:0;border-bottom:1px solid var(--gp-line);overflow:visible}
  .gp-rail-toggle{display:none}
  .gp-rail-head{padding:16px 16px 11px}
  .gp-rail-create{padding:0 16px 10px}
  .gp-rail-meta{padding-bottom:10px}
  .gp-rail-scroll{max-height:190px;padding-bottom:8px}
  .gp-session-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp-rail-roster{display:none}
  .gp-main{overflow:visible;padding:17px 16px 28px}
  .gp-main-top{margin-bottom:12px}
  .gp-viewbar{top:-17px}
  .gp-root.has-agent-pane,.gp-root.is-rail-collapsed.has-agent-pane{display:block}
  .gp-agent-pane{position:fixed;z-index:90;right:0;top:0;bottom:0;width:min(660px,100vw);box-shadow:-24px 0 70px var(--gp-shadow-strong)}
}
@media (max-width:720px){
  .gp-rail{display:grid;grid-template-columns:minmax(0,1fr) auto}
  .gp-rail-head{grid-column:1;padding:12px 10px 9px 14px}
  .gp-rail-create{grid-column:2;align-self:center;padding:0 12px 0 0}
  .gp-rail-create .gp-btn{padding:0 12px}
  .gp-rail-meta{grid-column:1/-1;padding:0 14px 8px}
  .gp-rail-scroll{grid-column:1/-1;max-height:176px;padding:0 8px 8px}
  .gp-session-list,.gp-roster{grid-template-columns:minmax(0,1fr)}
  .gp-rail-roster{display:none}
  .gp-root{padding:0}
  .gp-main-top .gp-crumbs span:last-child{display:none}
  .gp-record-actions{width:100%}
  .gp-record-actions>button,.gp-record-actions .gp-btn{flex:1 1 auto}
  .gp-viewbar{position:static;padding-top:3px}
  .gp-welcome-copy h1{font-size:36px}
  .gp-agent-back span,.gp-agent-crumb-sep{display:none}
  .gp-agent-conversation{padding:13px 10px 20px}
  .gp-chat-user{max-width:96%}
  .gp-agent-facts{gap:4px 9px;padding-inline:11px}
  .gp-agent-composer{padding:9px 10px 10px}
}
@media (prefers-reduced-motion:reduce){
  .gp-root *,.gp-root *::before,.gp-root *::after,.gp-drawer-layer *,.gp-drawer-layer *::before,.gp-drawer-layer *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important;transition-duration:.01ms!important}
}
`

// 席位圆牌：零资产的品牌牌（席位字母组合 + identity 色环），live 时呼吸光环。
const MONOGRAM: Record<string, string> = { codex: 'Co', gaea: 'Ga', grok: 'Gr', zcode: 'Zc', chairman: '主', user: '你' }
const monogramOf = (id: string) => MONOGRAM[id] || String(id[0] || '?').toUpperCase()

function SeatMedal({ seatId, size, live }: { seatId: string; size?: 'sm'; live?: boolean }) {
  return (
    <span
      className={'gp-medal' + (size === 'sm' ? ' sm' : '') + (live ? ' live' : '')}
      style={{ '--seat-hue': SEAT_HUE[seatId] || 'var(--gp-muted)' } as CSSProperties}
    >
      {monogramOf(seatId)}
    </span>
  )
}

async function api<T>(endpoint: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload }),
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body || body.ok !== true) {
    throw new Error((body && body.error && body.error.message) || ('HTTP ' + res.status))
  }
  return body.value as T
}

const syncPantheonNativeWorkspaces = async (): Promise<void> => {
  try {
    const inv = await api<{ sessions: SessionRow[] }>('inventory')
    assignPantheonWorkspaces(inv.sessions.map((s) => s.workspaceId || ''))
    await api('syncWorkspaceRooms')
  } catch { /* Host 未就绪时由面板挂载后的加载流程再试 */ }
}

const fmtTime = (ts: number) => {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  const year = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/'
  return `${year}${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

const fmtDur = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 90) return s + ' 秒'
  return Math.floor(s / 60) + ' 分 ' + (s % 60) + ' 秒'
}

const fmtTraceSpan = (ms: number) => {
  const value = Math.max(0, Math.round(Number(ms) || 0))
  if (value < 1000) return value + ' ms'
  if (value < 60000) return (value / 1000).toFixed(value < 10000 ? 1 : 0) + ' 秒'
  return Math.floor(value / 60000) + ' 分 ' + Math.round((value % 60000) / 1000) + ' 秒'
}

const fmtTraceOffset = (ms: number) => '+' + fmtTraceSpan(ms).replace(' 秒', 's').replace(' ms', 'ms')

// usage 未上报显示「—」——不伪造占用（V4 诚实口径）。
const fmtTokens = (n?: number) => {
  if (n == null) return '—'
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万'
  return String(n)
}

const cleanMarkdownLine = (line: string) => line
  .replace(/^#{1,6}\s+/, '')
  .replace(/^[-*+]\s+/, '')
  .replace(/^>\s*/, '')
  .replace(/\*\*/g, '')
  .replace(/`/g, '')
  .trim()

const plainPreview = (text: string, max: number) => {
  const clean = text.split(/\r?\n/).map((line) => cleanMarkdownLine(line.trim())).filter(Boolean).join(' ')
  return clean.length > max ? clean.slice(0, max) + '…' : clean
}

const readPantheonWorkspaces = (): PantheonWorkspace[] => {
  const fn = (window as unknown as { __gaeaPantheonWorkspaces?: () => PantheonWorkspace[] }).__gaeaPantheonWorkspaces
  if (typeof fn !== 'function') return []
  try { return fn() } catch { return [] }
}

const pantheonBoardAssignmentsKey = 'gaea.board-workspaces.v1'
const pantheonBoardLabel = '众神殿'

/** 把议题使用的工作空间归入「众神殿」板块，原生工作空间栏才会显示这些会话。 */
const assignPantheonWorkspaces = (workspaceIds: string[]): void => {
  const ids = [...new Set(workspaceIds.map((id) => String(id || '').trim()).filter(Boolean))]
  if (!ids.length) return
  try {
    const raw = JSON.parse(window.localStorage.getItem(pantheonBoardAssignmentsKey) || '{}')
    const source = raw && raw.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
    const assignments: Record<string, string[]> = {}
    let changed = false
    for (const [id, value] of Object.entries(source)) {
      const list = Array.isArray(value) ? value.map(String).filter(Boolean) : []
      assignments[id] = list
    }
    for (const id of ids) {
      const list = assignments[id] || []
      if (list.includes(pantheonBoardLabel)) continue
      assignments[id] = [...list, pantheonBoardLabel]
      changed = true
    }
    if (!changed) return
    window.localStorage.setItem(pantheonBoardAssignmentsKey, JSON.stringify({ version: 2, assignments }))
    window.dispatchEvent(new CustomEvent('gaea-board-assignments-changed'))
  } catch { /* 无 localStorage（隐私模式）时原生树退化为未归属状态 */ }
}


// ── 开议题表单 ──

function Composer({ onDone, onCancel, seatRows }: { onDone: (id: string) => void; onCancel: () => void; seatRows: SeatRow[] }) {
  const [title, setTitle] = useState('')
  const [context, setContext] = useState('')
  const [successCriteria, setSuccessCriteria] = useState('')
  const [materials, setMaterials] = useState('')
  const [seats, setSeats] = useState<string[]>(['codex', 'gaea', 'grok', 'zcode'])
  // 主席固定为独立主席（根主对话，不兼任参会席）；config.chairman 只作旧 CLI 回退线的兼容字段
  const [chairman, setChairman] = useState('gaea')
  const [workspaces, setWorkspaces] = useState<PantheonWorkspace[]>(() => readPantheonWorkspaces())
  const [workspaceId, setWorkspaceId] = useState(() => {
    const rows = readPantheonWorkspaces()
    return (rows.find((w) => w.assigned) || rows[0])?.workspaceId || ''
  })
  const [mode, setMode] = useState('roundtable')
  const [path, setPath] = useState('independent')
  const [budgetMinutes, setBudgetMinutes] = useState(0)
  const [pauseEachRound, setPauseEachRound] = useState(false)
  const [untilConsensus, setUntilConsensus] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let timer = 0
    const sync = () => {
      const rows = readPantheonWorkspaces()
      if (!rows.length || cancelled) return false
      setWorkspaces(rows)
      setWorkspaceId((cur) => (cur && rows.some((w) => w.workspaceId === cur) ? cur : (rows.find((w) => w.assigned) || rows[0]).workspaceId))
      return true
    }
    if (sync()) return () => { cancelled = true }
    timer = window.setInterval(() => {
      if (sync()) window.clearInterval(timer)
    }, 300)
    const stop = window.setTimeout(() => window.clearInterval(timer), 6000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.clearTimeout(stop)
    }
  }, [])

  const toggleSeat = (id: string, on: boolean) => {
    if (on) {
      if (seats.includes(id)) return
      const next = [...seats, id]
      setSeats(next)
      if (!chairman || !next.includes(chairman)) setChairman(next.includes('gaea') ? 'gaea' : (next[0] || ''))
      return
    }
    const next = seats.filter((x) => x !== id)
    setSeats(next)
    if (chairman === id) setChairman(next.includes('gaea') ? 'gaea' : (next[0] || ''))
  }

  const moveSeat = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= seats.length) return
    const next = [...seats]
    const [picked] = next.splice(index, 1)
    next.splice(target, 0, picked)
    setSeats(next)
  }

  const seatLabel = (id: string) => {
    const row = seatRows.find((s) => s.id === id)
    return row ? row.name : (id === 'codex' ? 'Codex' : id === 'gaea' ? 'Gaea' : id === 'grok' ? 'Grok' : id === 'zcode' ? 'ZCode' : id)
  }

  const submit = async () => {
    if (!title.trim() || busy || seats.length === 0) return
    setBusy(true)
    setError('')
    try {
      // 材料分块：一行「---」分隔；每块首行「名：xxx」取为材料名。
      const list = materials.split(/^\s*---\s*$/m).map((block) => block.trim()).filter(Boolean).map((block) => {
        const lines = block.split('\n')
        const head = /^名[:：]\s*(.+)$/.exec(lines[0] || '')
        return head
          ? { name: head[1].trim(), content: lines.slice(1).join('\n').trim() }
          : { name: '材料', content: block }
      })
      const pickedWorkspace = workspaces.find((w) => w.workspaceId === workspaceId)
      const chair = seats.includes(chairman) ? chairman : (seats.includes('gaea') ? 'gaea' : (seats[0] || ''))
      const out = await api<{ session: SessionDetail }>('start', {
        title, context, successCriteria, materials: list, seats, chairman: chair,
        workspaceId: pickedWorkspace?.workspaceId || '',
        workspaceTitle: pickedWorkspace?.title || '',
        mode, path, budgetMinutes, pauseEachRound, untilConsensus,
      })
      onDone(out.session.id)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(false)
    }
  }

  const pickedWorkspace = workspaces.find((w) => w.workspaceId === workspaceId)
  const filledExtras = [context, successCriteria, materials].filter((value) => value.trim()).length
  const guardCount = Number(pauseEachRound) + Number(untilConsensus)
  const modeText = ({ roundtable: '圆桌会诊', inquiry: '定向质询', redteam: '红队评审' } as Record<string, string>)[mode] || mode
  const pathText = ({ independent: '独立开场', round_robin: '圆桌接力', blind: '互盲驳论' } as Record<string, string>)[path] || path

  return (
    <section className="gp-view gp-fade-in" data-testid="gp-composer">
      <header className="gp-page-head">
        <div>
          <span className="gp-eyebrow">新建议事</span>
          <h1 className="gp-serif">立题卷</h1>
          <p>把问题、边界与成功标准说清。四席只围绕这一卷议事，后续每个判断都能回到你写下的目标。</p>
        </div>
        <span className="gp-chip is-warm">本机议事 · 人工主持</span>
      </header>

      <section className="gp-workspace-bar" aria-label="工作空间">
        <div className="gp-workspace-mark"><PanelIcon /></div>
        <div className="gp-workspace-copy">
          <span className="gp-eyebrow">Workspace</span>
          <strong>工作空间</strong>
          <small title={pickedWorkspace?.path || ''}>{pickedWorkspace?.path || '选择本场议事归档所属的工作空间'}</small>
        </div>
        <label className="gp-workspace-field">
          <span className="gp-sr-only">工作空间</span>
          <select
            data-testid="gp-workspace"
            className="gp-select"
            value={workspaceId}
            onChange={(e) => setWorkspaceId(e.target.value)}
            disabled={!workspaces.length}
            aria-label="工作空间"
          >
            {workspaces.length ? workspaces.map((w) => (
              <option key={w.workspaceId} value={w.workspaceId}>
                {w.title || w.path || w.workspaceId}{w.assigned ? ' · 众神殿' : ''}
              </option>
            )) : <option value="">暂无可用工作空间（使用默认归属）</option>}
          </select>
        </label>
      </section>

      <div className="gp-composer-layout">
        <div className="gp-paper gp-compose-paper">
          <div className="gp-field gp-topic-field">
            <label htmlFor="gp-topic">议题 <small>一句话，必须能判断是否回答</small></label>
            <textarea
              id="gp-topic"
              data-testid="gp-topic"
              value={title}
              rows={3}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="例如：是否应采用新的造价取费口径？"
            />
          </div>
          <section className="gp-brief-section" data-testid="gp-brief-section">
            <header className="gp-brief-section-head">
              <div>
                <span className="gp-eyebrow">Additional Brief</span>
                <h3 className="gp-serif">补充议题简报</h3>
              </div>
              <span className="gp-chip">{filledExtras ? `${filledExtras}/3 已填写` : '可选 · 3 项'}</span>
            </header>
            <div className="gp-brief-fields">
              <div className="gp-field">
                <label htmlFor="gp-context">背景与约束 <small>让席位知道所处现场</small></label>
                <textarea
                  id="gp-context"
                  data-testid="gp-context"
                  value={context}
                  rows={3}
                  onChange={(e) => setContext(e.target.value)}
                  placeholder="可选。写清现状、限制、已知事实，以及哪些内容不在本次讨论范围内。"
                />
              </div>
              <div className="gp-field">
                <label htmlFor="gp-success">成功标准 <small>一行一条，终局会逐条核对</small></label>
                <textarea
                  id="gp-success"
                  value={successCriteria}
                  rows={3}
                  onChange={(e) => setSuccessCriteria(e.target.value)}
                  placeholder={'口径可执行\n关键结论有依据'}
                />
              </div>
              <div className="gp-field">
                <label htmlFor="gp-materials">材料 <small>用单独一行 --- 分块；块首可写「名：xxx」</small></label>
                <textarea
                  id="gp-materials"
                  value={materials}
                  rows={4}
                  onChange={(e) => setMaterials(e.target.value)}
                  placeholder={'名：测算底稿\n粘贴原文或关键数据\n---\n名：现行口径\n粘贴另一份材料'}
                />
              </div>
            </div>
          </section>
          <section className="gp-brief-guards" data-testid="gp-brief-guards">
            <header className="gp-brief-section-head">
              <div>
                <span className="gp-eyebrow">Human Gates</span>
                <h3 className="gp-serif">停车与收口</h3>
              </div>
              <span className="gp-chip">{guardCount ? `${guardCount} 项已开` : '默认不启用'}</span>
            </header>
            <div className="gp-switches">
              <div className="gp-switch-row">
                <Checkbox checked={pauseEachRound} label="每轮之间停一次（决策门）" onChange={setPauseEachRound} />
              </div>
              <div className="gp-switch-row">
                <Checkbox checked={untilConsensus} label="共识停机（全员一致且无剩余分歧才收口）" onChange={setUntilConsensus} />
              </div>
            </div>
            <p className="gp-truth-note">开启共识停机后，未达全员一致时主席不能直接收口：会议会继续讨论，或由主席停车请你裁决；只有你在本场选择「带缺口收口」（或墙钟预算耗尽）后才会收口并标记为部分共识。会议不设轮次上限，何时结束由主席判断。</p>
          </section>
          <div className="gp-compose-footnote">
            <PanelIcon />
            <span>材料与正文只进入本机众神殿档案。没有提供的依据不会由席位代写；终局会如实标注缺口。</span>
          </div>
        </div>

        <aside className="gp-paper gp-config-paper" aria-label="议事配置">
          <header className="gp-config-head">
            <div>
              <span className="gp-eyebrow">Council Setup</span>
              <h2 className="gp-serif">议事配置</h2>
            </div>
            <div className="gp-config-badges" aria-hidden="true">
              <span>{seats.length} 席</span>
              <span>不限轮次</span>
              {guardCount ? <span>{guardCount} 道闸</span> : null}
            </div>
          </header>
          <section className="gp-config-section">
            <div className="gp-config-title">参会席位 <span>01 · {seats.length}/{[...seatRows].length || 4}</span></div>
            <div className="gp-seat-checks">
              {seatRows.map((sr) => {
                const on = seats.includes(sr.id)
                return (
                  <div
                    key={sr.id}
                    className={'gp-seat-check' + (on ? '' : ' is-off')}
                    title={sr.available ? (sr.detail || sr.model) : (sr.reason || '不可用')}
                  >
                    <Checkbox
                      checked={on}
                      label={sr.name + '席'}
                      title={sr.available ? (sr.detail || sr.model) : (sr.reason || '不可用')}
                      onChange={(next) => toggleSeat(sr.id, next)}
                    />
                  </div>
                )
              })}
            </div>
            <div className="gp-field-help" data-testid="gp-chairman">主席固定为独立主席（根主对话，Gaea 自己的 DeepSeek）：负责主持、点名、轮间小结与终局小结，不兼任任何参会席；以上席位都是它的子席，每轮各发言一次。</div>
          </section>

          <section className="gp-config-section">
            <div className="gp-config-title">发言顺序 <span>02 · 第 1 位起</span></div>
            {seats.length ? (
              <ol className="gp-order-list" data-testid="gp-order-list">
                {seats.map((id, index) => (
                  <li key={id} className="gp-order-item" data-testid={'gp-order-' + id} style={{ '--seat-hue': SEAT_HUE[id] || 'var(--gp-muted)' } as CSSProperties}>
                    <span className="gp-order-no">{String(index + 1).padStart(2, '0')}</span>
                    <SeatMedal seatId={id} size="sm" />
                    <span className="gp-order-copy">
                      <strong>{seatLabel(id)}</strong>
                      <small>{index === 0 ? '开场首位' : `开场第 ${index + 1} 位`}</small>
                    </span>
                    <span className="gp-order-actions">
                      <button
                        type="button"
                        className="gp-order-move"
                        data-testid={'gp-order-up-' + id}
                        aria-label={`${seatLabel(id)}前移`}
                        title="前移"
                        disabled={index === 0 || busy}
                        onClick={() => moveSeat(index, -1)}
                      >↑</button>
                      <button
                        type="button"
                        className="gp-order-move"
                        data-testid={'gp-order-down-' + id}
                        aria-label={`${seatLabel(id)}后移`}
                        title="后移"
                        disabled={index === seats.length - 1 || busy}
                        onClick={() => moveSeat(index, 1)}
                      >↓</button>
                    </span>
                  </li>
                ))}
              </ol>
            ) : <div className="gp-order-empty">至少选择一位上场席位后，才能安排发言顺序。</div>}
            <div className="gp-field-help">第 1 轮开场按此顺序（圆桌接力逐席接力；独立开场 / 互盲驳论各席隔离、同时作答）。此后每一轮由主席定点名顺序，但每位在席席位每轮都发言一次——圆桌不跳席。</div>
          </section>

          <section className="gp-config-section">
            <div className="gp-config-title">议事方法 <span>03 · 形态 × 路径</span></div>
            <div className="gp-config-row">
              <label className="gp-config-control">
                <span>形态</span>
                <select value={mode} onChange={(e) => setMode(e.target.value)} className="gp-select" aria-label="议事形态">
                  <option value="roundtable">圆桌会诊</option>
                  <option value="inquiry">定向质询</option>
                  <option value="redteam">红队评审</option>
                </select>
              </label>
              <label className="gp-config-control">
                <span>路径</span>
                <select value={path} onChange={(e) => setPath(e.target.value)} className="gp-select" aria-label="议事路径">
                  <option value="independent">独立开场</option>
                  <option value="round_robin">圆桌接力</option>
                  <option value="blind">互盲驳论</option>
                </select>
              </label>
            </div>
            <div className="gp-config-row">
              <label className="gp-config-control">
                <span>墙钟预算（分钟，0 为不限）</span>
                <input
                  className="gp-number"
                  type="number" min={0} max={720} value={budgetMinutes}
                  onChange={(e) => setBudgetMinutes(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                />
              </label>
              <div className="gp-config-control">
                <span>收口时机</span>
                <div className="gp-field-help" data-testid="gp-no-round-cap">不设轮次上限：每一轮完整一圈圆桌发言 + 主席小结，由主席判断何时收口。</div>
              </div>
            </div>
          </section>

        </aside>
      </div>

      <footer className="gp-compose-footer" data-testid="gp-compose-footer">
        <div className="gp-compose-summary">
          <span className="gp-compose-summary-title">
            <b>{seats.length}</b> 席准备就绪
          </span>
          <div className="gp-compose-summary-chips">
            <span>{pickedWorkspace?.title || pickedWorkspace?.path || '默认工作空间'}</span>
            <span>独立主席（主对话）</span>
            <span>{modeText} · {pathText}</span>
            <span data-testid="gp-round-cap-chip">{Number(budgetMinutes) > 0 ? `${budgetMinutes} 分预算 · 不限轮次` : '不限轮次 · 主席定收口'}</span>
          </div>
        </div>
        {error ? <div className="gp-notice gp-notice--danger" role="alert">{error}</div> : null}
        <div className="gp-compose-actions">
          <button type="button" className="gp-btn gp-compose-cancel" onClick={onCancel} disabled={busy}>取消</button>
          <button type="button" className="gp-btn is-primary gp-compose-go" onClick={() => void submit()} disabled={!title.trim() || seats.length === 0 || busy}>
            {busy ? '建档中…' : '建档并开场'}
          </button>
        </div>
      </footer>
    </section>
  )
}

// ── 神位名册 ──

function Roster({ seats }: { seats: SeatRow[] }) {
  return (
    <div className="gp-roster" data-testid="gp-roster">
      {seats.map((s) => (
        <div
          key={s.id}
          data-testid="gp-seat"
          className={'gp-seat-roster' + (s.available ? '' : ' is-off')}
          title={s.available ? (s.detail || s.model) : (s.reason || '不可用')}
          style={{
            '--seat-hue': SEAT_HUE[s.id] || 'var(--gp-muted)',
          } as CSSProperties}
        >
          <SeatMedal seatId={s.id} size="sm" />
          <div className="gp-roster-copy">
            <span className="gp-roster-name">{s.name}席</span>
            <span className="gp-roster-model">{s.available ? s.model : (s.reason || '不可用')}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── 贡献卡 ──

function ProtocolChips({ p }: { p: Protocol }) {
  const chips: { text: string; hue: string }[] = []
  if (p.discussionAct) chips.push({ text: ACT_LABEL[p.discussionAct] || p.discussionAct + (p.targetContributionId ? ' → ' + p.targetContributionId : ''), hue: 'var(--dsw-alias-state-done-primary)' })
  if (p.confidence) chips.push({ text: '置信度 ' + p.confidence, hue: p.confidence.startsWith('未验证') ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-state-success-primary)' })
  if (p.consensus) chips.push({ text: p.consensus === 'yes' ? '共识：一致' : '共识：仍有分歧', hue: p.consensus === 'yes' ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-warn-primary)' })
  if (p.residual && !['无', '没有', 'none', 'no', '无分歧', '无剩余分歧'].includes(String(p.residual).trim())) chips.push({ text: '剩余分歧', hue: 'var(--dsw-alias-state-error-primary)' })
  if (p.responseVerdict) chips.push({ text: '回应：' + ({ accept: '接受', partial: '部分接受', reject: '拒绝' } as Record<string, string>)[p.responseVerdict], hue: 'var(--dsw-alias-state-business-primary)' })
  if (chips.length === 0) return null
  return (
    <div className="gp-protocol">
      {chips.map((c, i) => (
        <span key={i} style={{ '--chip-hue': c.hue } as CSSProperties}>{c.text}</span>
      ))}
    </div>
  )
}

function ChairExtras({ c, seatName }: { c: Contribution; seatName: (id: string) => string }) {
  const decisionLabel = c.chairDecision ? CHAIR_DECISION_LABEL[c.chairDecision.status] : ''
  if (!(c.chairAssignments || []).length && !c.chairAlignment && !decisionLabel) return null
  return (
    <div className="gp-chair-extra">
      {c.chairAlignment ? (
        <div>
          <span className={'gp-chip ' + (c.chairAlignment === 'drift' ? '' : 'is-warm')} style={{ marginRight: 6, color: c.chairAlignment === 'drift' ? 'var(--dsw-alias-state-error-primary)' : undefined }}>
            {ALIGN_LABEL[c.chairAlignment] || c.chairAlignment}
          </span>
          {c.chairDriftNote ? <span className="gp-muted">{c.chairDriftNote}</span> : null}
        </div>
      ) : null}
      {(c.chairAssignments || []).length ? (
        <div>
          <b className="gp-muted">主席派工</b>
          {c.chairAssignments!.map((a, i) => (
            <div key={i} style={{ paddingLeft: 10 }}>
              <span style={{ color: SEAT_HUE[a.agentId] || 'var(--gp-muted)', fontWeight: 600 }}>{seatName(a.agentId)}</span>
              <span className="gp-muted"> → {a.instruction}</span>
            </div>
          ))}
        </div>
      ) : null}
      {decisionLabel ? (
        <div style={{ color: 'var(--dsw-alias-state-warn-label)' }}>
          主席终局信号：{decisionLabel}{c.chairDecision?.detail ? ' → ' + c.chairDecision.detail : ''}
        </div>
      ) : null}
    </div>
  )
}

function ContributionCard({ c, live, seatName }: { c: Contribution; live?: string; seatName: (id: string) => string }) {
  const hue = SEAT_HUE[c.seatId] || 'var(--gp-muted)'
  const phaseLabel = c.phase === 'moderation' ? '主席小结' : c.phase === 'opening' ? '开场' : '讨论'
  const shouldFold = !live && (c.content.length > 180 || c.content.split(/\r?\n/).length > 4)
  const [expanded, setExpanded] = useState(false)
  return (
    <article className="gp-contribution" data-testid="gp-contribution" style={{ '--seat-hue': hue } as CSSProperties}>
      <div className="gp-contribution-meta">
        <SeatMedal seatId={c.seatId} size="sm" />
        <span className="gp-contribution-seat">{c.seatName}</span>
        <span className="gp-chip">{c.round > 0 ? `第 ${c.round} 轮` : '实时'} · {phaseLabel}</span>
        <time dateTime={new Date(c.createdAt).toISOString()}>{fmtTime(c.createdAt)}</time>
        {c.usage && (c.usage.inputTokens || c.usage.outputTokens) ? (
          <span className="gp-cost">
            tokens ↑{fmtTokens(c.usage.inputTokens)} ↓{fmtTokens(c.usage.outputTokens)}{c.usage.cacheReadTokens ? `（缓存 ${fmtTokens(c.usage.cacheReadTokens)}）` : ''}
            {c.durationMs ? ` · ${fmtDur(c.durationMs)}` : ''}
          </span>
        ) : c.durationMs ? (
          <span className="gp-cost">用时 {fmtDur(c.durationMs)}</span>
        ) : null}
        {c.archiveFile ? <span className="gp-chip" title={c.archiveFile}>全文已归档</span> : null}
      </div>
      {live ? (
        <div className="gp-live-buffer" data-testid="gp-live-buffer">
          <div className="gp-live-label">● 发言中…</div>
          {live.slice(-1600)}
        </div>
      ) : (
        <>
          {shouldFold && !expanded ? (
            <p className="gp-contribution-preview">{plainPreview(c.content, 220)}</p>
          ) : (
            <div className="gp-contribution-body">
              <MarkdownText text={c.content} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} />
            </div>
          )}
          {shouldFold ? (
            <button
              type="button"
              className="gp-fold-btn"
              aria-expanded={expanded}
              data-testid="gp-contribution-fold"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? '收起' : '展开全文'}
            </button>
          ) : null}
          <ProtocolChips p={c.protocol} />
          {c.error ? <div className="gp-notice gp-notice--danger" style={{ marginTop: 8, padding: '8px 10px' }}>执行异常：{c.error}</div> : null}
          <ChairExtras c={c} seatName={seatName} />
          {c.protocol?.needsInput ? (
            <div className="gp-truth-note" style={{ marginTop: 8 }}>NEEDS INPUT：{c.protocol.needsInput.question}</div>
          ) : null}
        </>
      )}
    </article>
  )
}

// ── 用户插话/回答/点名/放行卡（notes 历史——此前插话后面板上看不到自己说过什么） ──

function UserNoteCard({ n, seatName }: { n: Note; seatName: (id: string) => string }) {
  const head = n.kind === 'answer' ? '你（回答提问）'
    : n.kind === 'ask' ? `你点名问 ${n.targetSeat ? seatName(n.targetSeat) : '全场'}`
    : n.kind === 'gate' ? '你（放行决策门）'
    : '你（插话）'
  return (
    <article className="gp-user-note" data-testid="gp-user-note">
      <header>
        <b>{head}</b>
        <span>{fmtTime(n.createdAt)}{n.deliveredRound ? ` · 第 ${n.deliveredRound} 轮送达` : ''}</span>
      </header>
      <p>{n.text}</p>
    </article>
  )
}

// ── 议程进度（开场 → N 轮 → 收口，V4 phase-track 的轻量版；不设轮数上限，轨道只标已走过的轮数） ──

function PhaseTrack({ session }: { session: SessionDetail }) {
  const cs = session.contributions || []
  const maxRound = cs.reduce((m, c) => Math.max(m, c.round || 0), 0)
  const hasOpening = cs.some((c) => c.phase === 'opening')
  const moderated = cs.some((c) => c.phase === 'moderation')
  const done = session.status === 'completed'
  return (
    <div className="gp-phase" data-testid="gp-phase">
      <span className="gp-muted">议程</span>
      <span className={'gp-chip ' + (hasOpening ? 'is-warm' : '')} style={hasOpening ? { color: 'var(--dsw-alias-state-success-primary)' } : undefined}>
        {hasOpening ? '开场完成' : '待开场'}
      </span>
      <div className="gp-phase-track" aria-hidden="true">
        <i style={{ transform: `scaleX(${done ? 100 : moderated ? 50 : 0}%)`, background: done ? 'var(--dsw-alias-state-success-primary)' : undefined }} />
      </div>
      <span className="gp-muted" data-testid="gp-phase-rounds">{done ? '已收口' : maxRound > 0 ? `已讨论 ${maxRound} 轮 · 不限轮次，主席定收口` : '不限轮次 · 主席定收口'}</span>
    </div>
  )
}

// ── 停机信号条（get 回包 stop：共识达成 / DID 剩余 / hint）+ 停滞警示 ──

function StopBanner({ stop, session }: { stop?: StopSignal | null; session: SessionDetail }) {
  if (!stop || !ACTIVE_STATUSES.includes(session.status)) return null
  const idleMs = Date.now() - (session.updatedAt || session.createdAt)
  const stale = session.status === 'running' && idleMs > 120000
  return (
    <div className="gp-notice gp-notice--warn" data-testid="gp-stop">
      <div className="gp-notice-head" style={{ color: 'var(--dsw-alias-state-warn-label)' }}>
        <span>停机信号</span>
        <span className="gp-chip is-warm">{stop.untilConsensus ? (stop.untilConsensusWaived ? '共识门已豁免' : '共识停机') : '主席定收口'}</span>
        <span>{stop.consensusReached ? `第 ${stop.round} 轮全员共识达成` : `第 ${stop.round} 轮未达全员一致`}</span>
        <span className="gp-muted">
          {stop.didRemaining > 0 ? `剩余可执行核验 ${stop.didRemaining} 项（${(stop.didLabels || []).join('、')}）` : '无未消费的核验动作'}
        </span>
      </div>
      <div className="gp-notice-body">{stop.hint}</div>
      {stale ? (
        <div className="gp-notice-body" style={{ color: 'var(--dsw-alias-state-warn-label)' }} data-testid="gp-stale">
          已 {Math.round(idleMs / 1000)} 秒无新动静（最后动静 {fmtTime(session.updatedAt || session.createdAt)}）——席位可能仍在长输出，也可能已静默卡住；活性未知，不替进程担保。
        </div>
      ) : null}
    </div>
  )
}

// ── 台账条目（V4 IssueLedger 的审计口径：显式缺项提示） ──

function LedgerItem({ i }: { i: Issue }) {
  const hue = ISSUE_STATUS_HUE[i.status] || MUTED
  const auditRows: { k: string; v?: string | number | boolean }[] = [
    { k: '依据', v: i.evidence || (i.status === 'resolved' ? i.resolutionEvidence : '') },
    { k: '翻转条件', v: i.flipCondition },
    { k: '下一步核验', v: i.verification },
    { k: '处置', v: i.disposition },
    { k: '回应结论', v: i.responseVerdict ? ({ accept: '接受', partial: '部分接受', reject: '拒绝' } as Record<string, string>)[i.responseVerdict] || i.responseVerdict : '' },
    { k: '回应依据', v: i.responseEvidence },
    { k: '对象', v: i.targetContributionId },
    { k: '命题', v: i.challengedClaim },
    { k: '主张方', v: (i.claimSeatNames || []).join('、') },
    { k: '异议方', v: (i.dissentSeatNames || []).join('、') || i.seatName },
    { k: '最后出现', v: i.lastSeenIn ? '第 ' + i.lastSeenIn + ' 轮' : '' },
  ]
  return (
    <article className="gp-issue" data-testid="gp-issue">
      <div className="gp-issue-head">
        <span className="gp-issue-id">{i.id}</span>
        <span className="gp-chip" style={{ color: hue, borderColor: `color-mix(in srgb, ${hue} 38%, transparent)` }}>{ISSUE_STATUS_LABEL[i.status] || i.status}</span>
        {i.blocking && i.status === 'open' ? <Tag tone="danger">阻塞</Tag> : null}
        <span className="gp-issue-meta">第 {i.round} 轮 · {i.seatName || i.seatId}{i.origin && ORIGIN_LABEL[i.origin] ? ` · ${ORIGIN_LABEL[i.origin]}` : ''}</span>
        {i.status === 'resolved' && i.resolvedIn ? <span className="gp-issue-meta">第 {i.resolvedIn} 轮闭合</span> : null}
      </div>
      <div className="gp-issue-summary">
        {i.summary}{i.targetContributionId ? `（对象 ${i.targetContributionId}）` : ''}
      </div>
      {i.status === 'open' ? (
        <details>
          <summary>展开审计字段</summary>
          <dl className="gp-audit">
            {auditRows.map((r) => (
              <Fragment key={r.k}>
                <dt>{r.k}</dt>
                <dd className={r.v ? '' : 'is-missing'}>{r.v ? String(r.v) : '未提供，下一轮需补齐'}</dd>
              </Fragment>
            ))}
          </dl>
        </details>
      ) : (
        <div className="gp-issue-meta">
          {i.status === 'resolved'
            ? '已闭合' + (i.resolutionEvidence ? '：' + i.resolutionEvidence : '')
            : '保留异议——收口不等于消灭分歧'}
        </div>
      )}
    </article>
  )
}

// ── 主席派工回执（诚实口径：「已发言」只证明发言过，不证明完成指令） ──

function ChairReceiptsCard({ receipts, seatName }: { receipts: ChairReceipt[]; seatName: (id: string) => string }) {
  if (!receipts.length) return null
  return (
    <section className="gp-panel" data-testid="gp-receipts">
      <div className="gp-panel-head">
        <div>
          <h3>主席派工回执</h3>
          <p>最近两轮 · 回执只证明「发言过」，不证明指令被执行，完成情况以发言内容为准。</p>
        </div>
        <span className="gp-chip">最近两轮</span>
      </div>
      {receipts.map((r, idx) => {
        const hue = RECEIPT_HUE[r.status] || MUTED
        return (
          <div key={idx} className="gp-receipt">
            <span className="gp-muted">第 {r.round} 轮</span>
            <b style={{ color: SEAT_HUE[r.seatId] || 'var(--gp-muted)', marginLeft: 6 }}>{seatName(r.seatId)}</b>
            <span className="gp-muted"> · {r.instruction}</span>
            <span className="gp-receipt-status" style={{ marginLeft: 8, color: hue }}>{r.statusLabel || r.status}</span>
          </div>
        )
      })}
    </section>
  )
}

// ── 席位视图（V4 席位窗口墙的轻量版：发言账 + 最新观点 + 展开全部发言） ──

function SeatWall({ session, seats, seatName, onSeat }: { session: SessionDetail; seats: SeatRow[]; seatName: (id: string) => string; onSeat: (id: string) => void }) {
  const cs = session.contributions || []
  const ids = [...new Set([...(session.config.seats || []), 'chairman', ...cs.map((c) => c.seatId)])]
  return (
    <div className="gp-seat-grid gp-tab-body" data-testid="gp-seatwall">
      {ids.map((sid) => {
        const own = cs.filter((c) => c.seatId === sid)
        const tokens = own.reduce(
          (acc, c) => ({
            in: acc.in + (c.usage?.inputTokens || 0),
            out: acc.out + (c.usage?.outputTokens || 0),
            cache: acc.cache + (c.usage?.cacheReadTokens || 0),
            steps: acc.steps + (c.usage?.steps || 0),
            ms: acc.ms + (c.durationMs || 0),
          }),
          { in: 0, out: 0, cache: 0, steps: 0, ms: 0 },
        )
        const reported = own.some((c) => c.usage && (c.usage.inputTokens || c.usage.outputTokens))
        const latest = own.length ? own[own.length - 1] : null
        const hue = SEAT_HUE[sid] || 'var(--gp-muted)'
        const row = seats.find((s) => s.id === (sid === 'chairman' ? (session.config.chairman || '') : sid))
        return (
          <article
            key={sid}
            className="gp-seat-card"
            data-testid="gp-seatcard"
            role="button"
            tabIndex={0}
            title="点开席位详情"
            aria-label={`${seatName(sid)}席位，${own.length} 条发言，打开席位详情`}
            style={{ '--seat-hue': hue } as CSSProperties}
            onClick={() => onSeat(sid)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              onSeat(sid)
            }}
          >
            <div className="gp-seat-card-head">
              <StateDot state={row ? (row.available ? 'done' : 'error') : 'idle'} size={7} />
              <SeatMedal seatId={sid} size="sm" live={Object.prototype.hasOwnProperty.call(session.live || {}, sid)} />
              <span className="gp-seat-card-copy">
                <strong>{seatName(sid)}</strong>
                <small>{sid === 'chairman' ? '主持 · 轮间小结与派工' : row ? `${row.model} · ${row.available ? '在位' : (row.reason || '不可用')}` : '参会席'}</small>
              </span>
              <span className="gp-seat-card-arrow" aria-hidden="true">↗</span>
            </div>
            <div className="gp-seat-card-metrics">
              <span className="gp-chip">
                发言 {own.length}{reported ? ` · tokens ↑${fmtTokens(tokens.in)} ↓${fmtTokens(tokens.out)}${tokens.cache ? `（缓存 ${fmtTokens(tokens.cache)}）` : ''}` : ' · tokens —（未上报）'}
                {tokens.ms ? ` · 累计 ${fmtDur(tokens.ms)}` : ''}
              </span>
            </div>
            {latest ? (
              <div className="gp-seat-card-preview">
                {plainPreview(latest.content, 200)}
              </div>
            ) : (
              <div className="gp-seat-card-preview">{sid === 'chairman' ? '还没有轮间小结' : '本席还没有发言'}</div>
            )}
            <div className="gp-seat-card-cta">
              <span>点击任意位置查看席位详情</span>
              <b>{own.length ? `全部发言 ${own.length}` : '暂无发言'} →</b>
            </div>
          </article>
        )
      })}
    </div>
  )
}

// ── 圆桌拓扑图（V4 topology 视图的 V5 适配：中心共享讨论 hub + 主席/席位节点，
//    连线随在播席位点亮流动；点节点开席位详情抽屉） ──

function TopologyView({ session, seats, seatName, onSeat }: { session: SessionDetail; seats: SeatRow[]; seatName: (id: string) => string; onSeat: (id: string) => void }) {
  const cs = session.contributions || []
  const maxRound = cs.reduce((m, c) => Math.max(m, c.round || 0), 0)
  const openIssues = (session.issues || []).filter((i) => i.status === 'open').length
  const liveSeats = Object.keys(session.live || {})
  const seatIds = [...new Set([...(session.config.seats || []), ...cs.map((c) => c.seatId)])].filter((id) => id !== 'chairman')
  const lastOf = (sid: string) => {
    const own = cs.filter((c) => c.seatId === sid)
    return own.length ? own[own.length - 1] : null
  }
  const latest = cs.length ? cs[cs.length - 1] : null
  const previewOf = (c: Contribution | null, fallback: string, max = 54) => {
    if (!c) return fallback
    const raw = c.content.split(/\r?\n/).map((x) => x.trim()).find(Boolean) || fallback
    const line = cleanMarkdownLine(raw) || fallback
    return line.length > max ? line.slice(0, max) + '…' : line
  }
  const usageOf = (sid: string) =>
    cs.filter((c) => c.seatId === sid).reduce(
      (a, c) => ({ out: a.out + (c.usage?.outputTokens || 0) }),
      { out: 0 },
    ).out
  const maxOut = Math.max(1, ...seatIds.map(usageOf))
  const modLive = cs.length > 0 && cs[cs.length - 1].phase === 'moderation'
  const returned = seatIds.filter((sid) => lastOf(sid)).length
  // 四席固定落在四角，另加窄画布下的线性回落。少于四席时保留空位，
  // 不把剩余席拉成不平衡的三角，避免位置本身暗示席位权重。
  const positions = [{ x: 81, y: 24 }, { x: 81, y: 77 }, { x: 19, y: 77 }, { x: 19, y: 24 }]
  const posOf = (i: number) => positions[i % positions.length]
  const nodeBox = (sid: string, i: number | null) => {
    const hue = SEAT_HUE[sid] || 'var(--gp-muted)'
    const live = liveSeats.includes(sid)
    const pos = i === null ? { x: 50, y: 13 } : posOf(i)
    const last = lastOf(sid)
    const out = usageOf(sid)
    const row = seats.find((s) => s.id === (sid === 'chairman' ? (session.config.chairman || '') : sid))
    const isChairman = i === null
    const state = live
      ? '正在发言'
      : last
        ? `已返回${last.round ? ` · 第 ${last.round} 轮` : ''}`
        : row && !row.available
          ? '缺席'
          : '候场'
    return (
      <button
        key={sid}
        type="button"
        data-testid="gp-topo-node"
        data-pos={i === null ? undefined : i}
        onClick={() => onSeat(sid)}
        title="点开席位详情"
        aria-label={`${seatName(sid)}，${state}，点开席位详情`}
        className={'gp-topology-node' + (live ? ' is-live' : '') + (isChairman ? ' is-chairman' : '')}
        style={{
          left: pos.x + '%',
          top: pos.y + '%',
          '--seat-hue': isChairman ? 'var(--dsw-alias-brand-primary)' : hue,
          opacity: row && !row.available && !last ? 0.64 : 1,
        }}
      >
        <div className="gp-topology-node-head">
          <SeatMedal seatId={sid} size="sm" live={live} />
          <span className="gp-topology-node-name">{seatName(sid)}</span>
          <span className="gp-topology-node-order">{isChairman ? '主持' : String((i || 0) + 1).padStart(2, '0')}</span>
        </div>
        <div className="gp-topology-node-state"><i />{state}</div>
        <div className="gp-topology-preview">{previewOf(last, isChairman ? '还没有轮间小结' : '尚无公开观点', 46)}</div>
        <div className="gp-topology-context">
          <span>观点 {cs.filter((c) => c.seatId === sid).length}</span>
          {!isChairman && out > 0 ? (
            <>
              <span>↓{fmtTokens(out)}</span>
              <span className="gp-topology-load" aria-hidden="true"><i style={{ width: Math.max(8, Math.round((out / maxOut) * 100)) + '%' }} /></span>
            </>
          ) : (
            <span>{isChairman ? '轮间小结与派工' : row?.model || '参会席'}</span>
          )}
        </div>
      </button>
    )
  }
  return (
    <div className="gp-topology gp-tab-body" data-testid="gp-panel-map">
      <svg className="gp-topology-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {/* 主席（顶部）到 hub 的虚线使用系统品牌色，小结刚落时点亮 */}
        <line x1="50" y1="15" x2="50" y2="50" stroke="var(--dsw-alias-brand-primary)" strokeWidth={modLive ? 1.8 : 1} strokeOpacity={modLive ? 0.95 : 0.38} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        {seatIds.map((sid, i) => {
          const p = posOf(i)
          const live = liveSeats.includes(sid)
          const hue = SEAT_HUE[sid] || 'var(--gp-muted)'
          const mx = (50 + p.x) / 2 + (p.y - 50) / 10
          const my = (50 + p.y) / 2 - (p.x - 50) / 10
          return (
            <path
              key={sid}
              d={`M 50 50 Q ${mx} ${my} ${p.x} ${p.y}`}
              fill="none" stroke={hue} strokeWidth={live ? 2 : 1.3}
              strokeOpacity={live ? 0.95 : 0.45}
              className={live ? 'gp-topo-link-live' : undefined}
              vectorEffect="non-scaling-stroke"
            />
          )
        })}
      </svg>
      <div data-testid="gp-topo-hub" className="gp-topo-hub">
        <div className="gp-topo-hub-title"><PanelIcon />共享讨论</div>
        <div className={'gp-topo-hub-live' + (liveSeats.length ? ' is-live' : '')}>
          {liveSeats.length
            ? `${liveSeats.map(seatName).join('、')} 正在发言`
            : session.status === 'completed' ? '讨论已经收口' : '四席候场 · 等待下一声'}
        </div>
        <p className="gp-topo-hub-latest">
          {latest ? `${seatName(latest.seatId)}：${previewOf(latest, '已落档', 74)}` : '还没有公开观点。开场后，各席发言会汇入这里。'}
        </p>
        <div className="gp-topo-hub-counts">
          <span><b>{returned}/{seatIds.length || 0}</b>已返回</span>
          <span><b>{liveSeats.length}</b>在播</span>
          <span><b>{openIssues}</b>待收口</span>
        </div>
        <div className="gp-topo-hub-foot">第 {maxRound} 轮 · {cs.length} 次公开发言 · 点击席位查看独立窗口</div>
      </div>
      {nodeBox('chairman', null)}
      {seatIds.map((sid, i) => nodeBox(sid, i))}
    </div>
  )
}

// ── 执行轨迹：可观察过程事件（启动 / 引擎 / 工具 / 步骤 / 收声 / 失败） ──

const TRACE_TYPE_LABEL: Record<TraceType, string> = {
  run: '轮次', engine: '引擎', tool: '工具', command: '命令', model: '模型', output: '收声',
  retry: '重试', step: '步骤', plan: '计划', error: '错误',
}

const traceStatusText = (status: TraceStatus) => ({
  running: '进行中', completed: '完成', failed: '失败', cancelled: '已终止', info: '记录',
}[status] || status)

function TraceGlyph({ type, kind }: { type: TraceType; kind?: string }) {
  const k = String(kind || '').toLowerCase()
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === 'run' ? <path d="M8 5.5v13l10-6.5-10-6.5Z" /> : null}
      {type === 'engine' ? <><path d="M8 8h8v8H8z" /><path d="M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3" /></> : null}
      {type === 'tool' ? (k === 'read' || k === 'search' ? <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /></> : <path d="M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17l3 3 5.3-5.3a4 4 0 0 0 5.2-5.2l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z" />) : null}
      {type === 'command' ? <><path d="M4 6h16v12H4z" /><path d="m7 10 2 2-2 2m5 0h5" /></> : null}
      {type === 'model' ? <><path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z" /><path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" /></> : null}
      {type === 'output' ? <><path d="M4 5h16v12H9l-5 4V5Z" /><path d="M8 9h8m-8 4h5" /></> : null}
      {type === 'retry' ? <><path d="M20 7v5h-5" /><path d="M18.2 16a7 7 0 1 1 .8-8l1 4" /></> : null}
      {type === 'plan' ? <><path d="M8 6h12M8 12h12M8 18h12" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></> : null}
      {type === 'error' ? <><path d="m12 3 10 18H2L12 3Z" /><path d="M12 9v5m0 3h.01" /></> : null}
      {type === 'step' ? <><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" fill="currentColor" /></> : null}
    </svg>
  )
}

function TraceTimeline({ items }: { items: TraceItem[] }) {
  return (
    <div className="gp-trace-list" role="list" aria-label="执行步骤">
      {items.map((item, index) => (
        <div
          key={item.id + '-' + index}
          className={'gp-trace-item is-' + item.status + ' is-type-' + item.type}
          data-testid="gp-trace-item"
          data-trace-type={item.type}
          data-trace-status={item.status}
          role="listitem"
        >
          <span className="gp-trace-node"><TraceGlyph type={item.type} kind={item.kind} /></span>
          <div className="gp-trace-content">
            <div className="gp-trace-title">
              <b>{item.label}</b>
              <time title={item.at ? new Date(item.at).toLocaleString() : ''}>{fmtTraceOffset(item.elapsedMs)}</time>
            </div>
            {item.detail ? <p>{item.detail}</p> : null}
            <div className="gp-trace-meta">
              <span>{TRACE_TYPE_LABEL[item.type] || item.type}</span>
              {item.kind && item.kind !== item.type ? <span>{item.kind}</span> : null}
              <span className={'gp-trace-state is-' + item.status}>{traceStatusText(item.status)}</span>
              {item.durationMs > 0 && item.status !== 'running' ? <span>耗时 {fmtTraceSpan(item.durationMs)}</span> : null}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function TraceTurn({ c, phaseLabel }: { c: Contribution; phaseLabel: (p: string) => string }) {
  const trace = Array.isArray(c.trace) ? c.trace : []
  const out = c.usage?.outputTokens || 0
  const tools = trace.filter((x) => x.type === 'tool' || x.type === 'command').length
  return (
    <article className="gp-track-turn" data-testid="gp-track-turn">
      <header className="gp-track-turn-head">
        <div>
          <span className="gp-track-turn-kicker">{phaseLabel(c.phase)}</span>
          <b>{fmtTime(c.createdAt)}</b>
        </div>
        <div className="gp-track-turn-metrics">
          <span className="gp-trace-state is-completed">已落档</span>
          {c.durationMs ? <span>{fmtTraceSpan(c.durationMs)}</span> : null}
          {tools ? <span>{tools} 次工具</span> : null}
          {out ? <span>↓{fmtTokens(out)}</span> : null}
        </div>
      </header>
      {trace.length ? (
        <TraceTimeline items={trace} />
      ) : (
        <div className="gp-trace-legacy" data-testid="gp-trace-legacy">
          <b>只有落档结果</b>
          <span>本轮来自旧档案或未提供过程事件的通道；不补造步骤与工具。</span>
        </div>
      )}
      <details className="gp-trace-output" open={false}>
        <summary>查看本轮陈词原文 · {[...String(c.content || '')].length} 字</summary>
        <div className="gp-trace-output-body"><MarkdownText text={c.content} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} /></div>
      </details>
    </article>
  )
}

function TraceFailedRun({ run, phaseLabel }: { run: FailedRun; phaseLabel: (p: string) => string }) {
  return (
    <article className="gp-track-failed" data-testid="gp-track-failed">
      <header>
        <span className="gp-trace-state is-failed">失败尝试</span>
        <b>{phaseLabel(run.phase)}</b>
        <span>{fmtTime(run.finishedAt)}</span>
        <span>{fmtTraceSpan(run.durationMs)}</span>
      </header>
      <p className="gp-track-failed-reason">{run.error}</p>
      {run.trace?.length ? <TraceTimeline items={run.trace} /> : <div className="gp-trace-legacy"><b>未捕获过程事件</b><span>仅有失败结论，不补造步骤。</span></div>}
    </article>
  )
}

function SeatTrackPanel({ session, seatId, actorId, q }: { session: SessionDetail; seatId: string; actorId: string; q: string }) {
  const [now, setNow] = useState(Date.now())
  const cs = (session.contributions || []).filter((c) => c.seatId === seatId).slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  const live = session.live?.[actorId]
  const failed = (session.failedRuns || []).filter((x) => x.seatId === actorId)
  const rounds = [...new Set([
    ...cs.map((c) => c.round),
    ...failed.map((x) => x.round),
    ...(live?.round ? [live.round] : []),
  ])].sort((a, b) => a - b)
  const needle = q.trim().toLowerCase()
  const hit = (value: unknown) => !needle || String(value || '').toLowerCase().includes(needle)
  const traceHit = (trace?: TraceItem[]) => !needle || (trace || []).some((x) => hit(x.label) || hit(x.detail) || hit(x.kind) || hit(TRACE_TYPE_LABEL[x.type]))
  const contributionHit = (c: Contribution) => hit(c.content) || traceHit(c.trace)
  const failedHit = (f: FailedRun) => hit(f.error) || traceHit(f.trace)
  const liveHit = !needle || hit(live?.phase) || hit(live?.buffer) || traceHit(live?.trace)
  const phaseLabel = (p: string) => p === 'moderation' ? '主席小结' : p === 'opening' ? '开场陈述' : '补充讨论'

  useEffect(() => {
    if (!live) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [Boolean(live), live?.startedAt])

  const allTrace = [
    ...cs.flatMap((c) => c.trace || []),
    ...failed.flatMap((f) => f.trace || []),
    ...(live?.trace || []),
  ]
  const toolCount = allTrace.filter((x) => x.type === 'tool' || x.type === 'command').length
  const failedCount = failed.length
    + cs.flatMap((c) => c.trace || []).filter((x) => x.status === 'failed').length
    + (live?.trace || []).filter((x) => x.status === 'failed').length
  const totalMs = cs.reduce((n, c) => n + (c.durationMs || 0), 0)
    + failed.reduce((n, f) => n + (f.durationMs || 0), 0)
    + (live ? Math.max(0, now - live.startedAt) : 0)
  const maxSteps = Math.max(1, ...rounds.map((r) => (
    cs.filter((c) => c.round === r).reduce((n, c) => n + Math.max(1, (c.trace || []).length), 0)
    + failed.filter((f) => f.round === r).reduce((n, f) => n + Math.max(1, (f.trace || []).length), 0)
    + (live?.round === r ? Math.max(1, (live.trace || []).length) : 0)
  )))

  if (!rounds.length) return <div className="gp-empty"><h3>还没有执行轨迹</h3><p>席位开始执行后，这里会按轮记录真实步骤、工具和收声过程。</p></div>
  const latestRound = rounds[rounds.length - 1]
  const visibleRounds = rounds.filter((r) => {
    if (!needle) return true
    return cs.some((c) => c.round === r && contributionHit(c))
      || failed.some((f) => f.round === r && failedHit(f))
      || (live?.round === r && liveHit)
  })

  return (
    <div className="gp-track-panel" data-testid="gp-track-panel">
      <div className="gp-track-overview" data-testid="gp-track-summary">
        <div className="gp-track-stat"><span>已落档</span><b>{cs.length}</b><small>轮陈词</small></div>
        <div className="gp-track-stat"><span>过程事件</span><b>{allTrace.length}</b><small>{cs.some((c) => c.trace?.length) ? '可观测步骤' : '旧档案仅结果'}</small></div>
        <div className="gp-track-stat"><span>工具 / 命令</span><b>{toolCount}</b><small>真实调用</small></div>
        <div className="gp-track-stat"><span>累计执行</span><b>{fmtTraceSpan(totalMs)}</b><small>{failedCount ? failedCount + ' 项失败' : '无失败记录'}</small></div>
      </div>
      {!visibleRounds.length ? <div className="gp-empty"><h3>搜索无命中</h3><p>没有步骤、工具或陈词匹配“{q.trim()}”。</p></div> : null}
      {visibleRounds.map((r) => {
        const own = cs.filter((c) => c.round === r && contributionHit(c))
        const fails = failed.filter((f) => f.round === r && failedHit(f))
        const liveHere = live?.round === r && liveHit ? live : null
        const steps = own.reduce((n, c) => n + Math.max(1, (c.trace || []).length), 0)
          + fails.reduce((n, f) => n + Math.max(1, (f.trace || []).length), 0)
          + (liveHere ? Math.max(1, (liveHere.trace || []).length) : 0)
        const roundMs = own.reduce((n, c) => n + (c.durationMs || 0), 0)
          + fails.reduce((n, f) => n + (f.durationMs || 0), 0)
          + (liveHere ? Math.max(0, now - liveHere.startedAt) : 0)
        const roundTools = [...own.flatMap((c) => c.trace || []), ...fails.flatMap((f) => f.trace || []), ...(liveHere?.trace || [])]
          .filter((x) => x.type === 'tool' || x.type === 'command').length
        return (
          <details key={r} className="gp-track-card" data-testid="gp-track-round" open={Boolean(needle) || r === latestRound}>
            <summary className="gp-track-head">
              <span className="gp-track-round-no">第 {r} 轮</span>
              <span className="gp-muted">{own.length} 次陈述</span>
              {roundTools ? <span className="gp-muted">{roundTools} 工具</span> : null}
              {roundMs ? <span className="gp-muted">{fmtTraceSpan(roundMs)}</span> : null}
              {liveHere ? <span className="gp-trace-state is-running">进行中</span> : null}
              <span className="gp-track-bar" aria-hidden="true"><i style={{ width: Math.max(8, Math.round((steps / maxSteps) * 100)) + '%' }} /></span>
              <span className="gp-track-toggle">开合</span>
            </summary>
            <div className="gp-track-body">
              {liveHere ? (
                <section className="gp-track-live" data-testid="gp-track-live">
                  <header>
                    <span className="gp-track-live-pulse" aria-hidden="true" />
                    <b aria-live="polite">{liveHere.phase || '正在执行'}</b>
                    <span>已运行 {fmtTraceSpan(Math.max(0, now - liveHere.startedAt))}</span>
                  </header>
                  {liveHere.trace?.length ? <TraceTimeline items={liveHere.trace} /> : <div className="gp-trace-legacy"><b>尚未收到过程事件</b><span>执行器仍在启动，界面不补造步骤。</span></div>}
                  {liveHere.buffer ? <div className="gp-track-live-buffer"><span>实时收声</span><p>{plainPreview(liveHere.buffer, 360)}</p></div> : null}
                </section>
              ) : null}
              {own.map((c) => <TraceTurn key={c.id} c={c} phaseLabel={phaseLabel} />)}
              {fails.map((f) => <TraceFailedRun key={f.id} run={f} phaseLabel={phaseLabel} />)}
              {needle && !own.length && !fails.length && !liveHere ? <div className="gp-trace-legacy"><b>本轮无命中</b><span>其他轮次仍有匹配项。</span></div> : null}
            </div>
          </details>
        )
      })}
    </div>
  )
}

// ── 席位详情抽屉（V4 AgentDetailPanel 的三页签适配：观点 / 轨迹 / 上下文） ──

function SeatDetailDrawer({ session, seatId, seats, seatName, onClose }: { session: SessionDetail; seatId: string; seats: SeatRow[]; seatName: (id: string) => string; onClose: () => void }) {
  const [tab, setTab] = useState<'views' | 'track' | 'ctx'>('views')
  const [q, setQ] = useState('')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const cs = (session.contributions || []).filter((c) => c.seatId === seatId)
  const rounds = [...new Set(cs.map((c) => c.round))].sort((a, b) => a - b)
  const totals = cs.reduce(
    (a, c) => ({
      in: a.in + (c.usage?.inputTokens || 0),
      out: a.out + (c.usage?.outputTokens || 0),
      cache: a.cache + (c.usage?.cacheReadTokens || 0),
      steps: a.steps + (c.usage?.steps || 0),
      ms: a.ms + (c.durationMs || 0),
    }),
    { in: 0, out: 0, cache: 0, steps: 0, ms: 0 },
  )
  const reported = cs.some((c) => c.usage && (c.usage.inputTokens || c.usage.outputTokens))
  const row = seats.find((s) => s.id === (seatId === 'chairman' ? (session.config.chairman || '') : seatId))
  const actorId = seatId === 'chairman' ? String(session.config.chairman || 'chairman') : seatId
  const hue = SEAT_HUE[seatId] || 'var(--gp-muted)'
  return createPortal((
    <div className="gp-drawer-layer" onClick={onClose}>
      <aside
        className="gp-drawer"
        data-testid="gp-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`${seatName(seatId)}席位详情`}
        onClick={(e) => e.stopPropagation()}
        style={{ '--seat-hue': hue } as CSSProperties}
      >
        <header className="gp-drawer-head">
          <SeatMedal seatId={seatId} live={Object.prototype.hasOwnProperty.call(session.live || {}, actorId)} />
          <div className="gp-drawer-identity">
            <strong>{seatName(seatId)}</strong>
            <small>{seatId === 'chairman' ? '主持 · 轮间小结与派工' : row ? `${row.model} · ${row.available ? '在位' : (row.reason || '不可用')}` : '参会席'} · 公开观点 {cs.length} 条</small>
          </div>
          <button type="button" className="gp-icon-btn" onClick={onClose} data-testid="gp-drawer-close" aria-label="关闭席位详情"><IconCloseOutlineMedium /></button>
        </header>
        <div className="gp-drawer-tabs">
          <SegmentedTabs
            label="席位详情视图"
            value={tab}
            onChange={(id: string) => setTab(id as 'views' | 'track' | 'ctx')}
            items={[
              { value: 'views', id: 'gp-dtab-views', panelId: 'gp-dpanel-views', label: '观点' },
              { value: 'track', id: 'gp-dtab-track', panelId: 'gp-dpanel-track', label: '轨迹' },
              { value: 'ctx', id: 'gp-dtab-ctx', panelId: 'gp-dpanel-ctx', label: '上下文' },
            ]}
          />
        </div>
        <div className="gp-drawer-body">
          {tab === 'views' ? (
            cs.length
              ? cs.slice().reverse().map((c) => <ContributionCard key={c.id} c={c} seatName={seatName} />)
              : <div className="gp-empty"><h3>还没有公开观点</h3><p>本席发言落档后会按时间倒序出现在这里。</p></div>
          ) : null}
          {tab === 'track' ? (
            <div data-testid="gp-track">
              <div className="gp-field gp-track-search">
                <span className="gp-track-search-label">搜索轨迹、工具或陈词</span>
                <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="搜索步骤、工具、文件或陈词…" />
              </div>
              <SeatTrackPanel session={session} seatId={seatId} actorId={actorId} q={q} />
            </div>
          ) : null}
          {tab === 'ctx' ? (
            <div data-testid="gp-ctx">
              {!reported ? (
                <div className="gp-notice"><div className="gp-notice-body">该席没有上报 usage（CLI 未给账目）。这里不伪造占用。</div></div>
              ) : (
                <>
                  <div className="gp-metrics-grid">
                    <div className="gp-metric"><span>输入</span><b>{fmtTokens(totals.in)}</b></div>
                    <div className="gp-metric"><span>输出</span><b>{fmtTokens(totals.out)}</b></div>
                    <div className="gp-metric"><span>缓存</span><b>{fmtTokens(totals.cache)}</b></div>
                    <div className="gp-metric"><span>步数</span><b>{fmtTokens(totals.steps)}</b></div>
                    <div className="gp-metric"><span>累计用时</span><b>{fmtDur(totals.ms)}</b></div>
                  </div>
                  {totals.in > 0 ? (
                    <div className="gp-notice">
                      <div className="gp-notice-head">缓存率 {Math.round((totals.cache / totals.in) * 100)}%</div>
                      <div className="gp-notice-body">按「缓存命中量 / 输入量」计算；未上报的轮次不参与估算。</div>
                    </div>
                  ) : null}
                  <div className="gp-panel">
                    <table className="gp-context-table" data-testid="gp-ctx-table">
                      <thead>
                        <tr>{['轮次', '输入', '缓存', '输出', '步数', '用时'].map((h) => <th key={h}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {rounds.map((r) => {
                          const agg = cs.filter((c) => c.round === r).reduce(
                            (a, c) => ({
                              in: a.in + (c.usage?.inputTokens || 0),
                              cache: a.cache + (c.usage?.cacheReadTokens || 0),
                              out: a.out + (c.usage?.outputTokens || 0),
                              steps: a.steps + (c.usage?.steps || 0),
                              ms: a.ms + (c.durationMs || 0),
                            }),
                            { in: 0, cache: 0, out: 0, steps: 0, ms: 0 },
                          )
                          return (
                            <tr key={r} data-testid="gp-ctx-row">
                              <td>第 {r} 轮</td>
                              <td>{fmtTokens(agg.in)}</td>
                              <td>{fmtTokens(agg.cache)}</td>
                              <td>{fmtTokens(agg.out)}</td>
                              <td>{agg.steps || '—'}</td>
                              <td>{agg.ms ? fmtDur(agg.ms) : '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  ), document.body)
}

// DSH 子代理式呈现：席位是“会话节点”，右侧并排打开完整 agent 对话；
// 过程轨迹嵌进对应助手消息，不再用 V4 的三页签详情抽屉。

type ConversationPurpose = 'opening' | 'discussion' | 'moderation' | 'verdict'

interface ConversationTurn {
  key: string
  round: number
  purpose: ConversationPurpose
  contributions: Contribution[]
  failed: FailedRun[]
  live: SessionDetail['live'][string] | null
}

const purposeOf = (c: Contribution): ConversationPurpose => (
  c.purpose === 'verdict' ? 'verdict' : c.phase
)

const purposeLabel = (purpose: ConversationPurpose) => ({
  opening: '开场陈述',
  discussion: '继续讨论',
  moderation: '轮间小结',
  verdict: '终局汇总',
}[purpose])

function taskForTurn(session: SessionDetail, actorId: string, turn: ConversationTurn): { title: string; notes: string[] } {
  const title = purposeLabel(turn.purpose)
  const notes: string[] = []
  if (turn.purpose === 'opening') notes.push('请按本场议题与材料完成独立开场陈述。')
  else if (turn.purpose === 'discussion') notes.push('请阅读新增讨论，回应未闭合分歧并给出本轮独立判断。')
  else if (turn.purpose === 'moderation') notes.push('请作为本场主席汇总本轮讨论、提炼分歧并给出下一步安排。')
  else notes.push('请基于全部公开讨论与台账生成终局 Verdict。')

  if (actorId !== 'chairman' && turn.purpose !== 'moderation' && turn.purpose !== 'verdict') {
    for (let i = (session.contributions || []).length - 1; i >= 0; i--) {
      const c = session.contributions[i]
      if (c.phase !== 'moderation' || c.round !== turn.round - 1) continue
      const assignment = (c.chairAssignments || []).find((a) => a.agentId === actorId)
      if (assignment) {
        notes.push('主席定向要求：' + assignment.instruction)
        break
      }
    }
    const delivered = (session.notes || []).filter((n) => Math.max(1, Number(n.deliveredRound) || 1) === turn.round)
    for (const n of delivered) {
      if (n.kind === 'ask' && n.targetSeat === actorId) notes.push('用户点名提问：' + n.text)
      else if (n.kind === 'note') notes.push('用户补充指令：' + n.text)
      else if (n.kind === 'answer') notes.push('用户回答：' + n.text)
    }
  }
  return { title: '第 ' + turn.round + ' 轮 · ' + title, notes }
}

function AgentProcess({ c, defaultOpen }: { c: Contribution; defaultOpen: boolean }) {
  const trace = Array.isArray(c.trace) ? c.trace : []
  const tools = trace.filter((x) => x.type === 'tool' || x.type === 'command').length
  if (!trace.length) {
    return (
      <div className="gp-agent-process is-empty" data-testid="gp-trace-legacy">
        <span>旧档案未保存过程事件，只保留本轮落档陈词</span>
        {c.durationMs ? <small>{fmtTraceSpan(c.durationMs)}</small> : null}
      </div>
    )
  }
  return (
    <details className="gp-agent-process" data-testid="gp-agent-process" open={defaultOpen}>
      <summary>
        <span>执行过程</span>
        <b>{trace.length} 事件</b>
        {tools ? <span>{tools} 次工具</span> : null}
        {c.durationMs ? <span>{fmtTraceSpan(c.durationMs)}</span> : null}
        <i aria-hidden="true">展开</i>
      </summary>
      <TraceTimeline items={trace} />
    </details>
  )
}

function AgentAssistantMessage({ c, avatarId, seatName, defaultOpen }: { c: Contribution; avatarId: string; seatName: (id: string) => string; defaultOpen: boolean }) {
  const out = c.usage?.outputTokens || 0
  return (
    <article className="gp-chat-assistant" data-testid="gp-chat-assistant">
      <div className="gp-chat-avatar"><SeatMedal seatId={avatarId} size="sm" /></div>
      <div className="gp-chat-message">
        <header className="gp-chat-message-head">
          <strong>{seatName(c.seatId)}</strong>
          <time dateTime={new Date(c.createdAt).toISOString()}>{fmtTime(c.createdAt)}</time>
          <span>{purposeLabel(purposeOf(c))}</span>
          {out ? <span>输出 {fmtTokens(out)}</span> : null}
        </header>
        <AgentProcess c={c} defaultOpen={defaultOpen} />
        <div className="gp-chat-markdown" data-testid="gp-chat-markdown">
          <MarkdownText text={c.content} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} />
        </div>
      </div>
    </article>
  )
}

function SeatConversationPane({
  session, seatId, seats, seatName, onClose, onRefresh,
}: {
  session: SessionDetail
  seatId: string
  seats: SeatRow[]
  seatName: (id: string) => string
  onClose: () => void
  onRefresh: () => void
}) {
  const actorId = seatId === 'chairman' ? String(session.config.chairman || 'chairman') : seatId
  const row = seats.find((s) => s.id === actorId)
  const cs = (session.contributions || []).filter((c) => c.seatId === seatId).slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  const failed = (session.failedRuns || []).filter((f) => f.seatId === actorId).slice().sort((a, b) => a.startedAt - b.startedAt)
  const live = session.live?.[actorId] || null
  const [q, setQ] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [ask, setAsk] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [now, setNow] = useState(Date.now())
  const bodyRef = useRef<HTMLDivElement>(null)
  const followRef = useRef(true)
  const hue = SEAT_HUE[seatId] || 'var(--gp-muted)'

  useEffect(() => {
    setQ('')
    setSearchOpen(false)
    setAsk('')
    setSendError('')
    followRef.current = true
  }, [session.id, seatId])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => {
    if (!live) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [Boolean(live), live?.startedAt])
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    if (followRef.current) el.scrollTop = el.scrollHeight
  }, [session.id, seatId, cs.length, failed.length, live?.updatedAt, live?.buffer])

  const turns = new Map<string, ConversationTurn>()
  const ensureTurn = (round: number, purpose: ConversationPurpose): ConversationTurn => {
    const key = round + ':' + purpose
    let turn = turns.get(key)
    if (!turn) {
      turn = { key, round, purpose, contributions: [], failed: [], live: null }
      turns.set(key, turn)
    }
    return turn
  }
  cs.forEach((c) => ensureTurn(c.round, purposeOf(c)).contributions.push(c))
  failed.forEach((f) => ensureTurn(f.round, f.purpose || f.phase).failed.push(f))
  if (live) {
    const purpose = (live.purpose || live.phaseCode || 'discussion') as ConversationPurpose
    ensureTurn(Number(live.round) || Math.max(1, cs.length ? cs[cs.length - 1].round : 1), purpose).live = live
  }
  const orderedTurns = [...turns.values()].sort((a, b) => a.round - b.round || {
    opening: 0, discussion: 1, moderation: 2, verdict: 3,
  }[a.purpose] - {
    opening: 0, discussion: 1, moderation: 2, verdict: 3,
  }[b.purpose])
  const needle = q.trim().toLowerCase()
  const hit = (value: unknown) => !needle || String(value || '').toLowerCase().includes(needle)
  const traceHit = (trace?: TraceItem[]) => !needle || (trace || []).some((x) => hit(x.label) || hit(x.detail) || hit(x.kind))
  const visibleTurns = orderedTurns.filter((turn) => {
    if (!needle) return true
    const task = taskForTurn(session, actorId, turn)
    return hit(task.title) || task.notes.some(hit)
      || turn.contributions.some((c) => hit(c.content) || traceHit(c.trace))
      || turn.failed.some((f) => hit(f.error) || traceHit(f.trace))
      || (turn.live && (hit(turn.live.buffer) || hit(turn.live.phase) || traceHit(turn.live.trace)))
  })
  const totals = cs.reduce((a, c) => ({
    input: a.input + (c.usage?.inputTokens || 0),
    output: a.output + (c.usage?.outputTokens || 0),
    steps: a.steps + (c.usage?.steps || 0),
    ms: a.ms + (c.durationMs || 0),
  }), { input: 0, output: 0, steps: 0, ms: 0 })
  const toolCount = [
    ...cs.flatMap((c) => c.trace || []),
    ...failed.flatMap((f) => f.trace || []),
    ...(live?.trace || []),
  ].filter((x) => x.type === 'tool' || x.type === 'command').length
  const canAsk = seatId !== 'chairman' && (session.config.seats || []).includes(actorId) && session.status !== 'completed'
  const sendAsk = async () => {
    const text = ask.trim()
    if (!text || !canAsk || sending) return
    setSending(true)
    setSendError('')
    try {
      await api('note', { id: session.id, kind: 'ask', targetSeat: actorId, text })
      setAsk('')
      followRef.current = true
      onRefresh()
    } catch (e) {
      setSendError(String((e as Error).message || e))
    } finally {
      setSending(false)
    }
  }
  const liveStatus = live ? (live.phase || '正在发言') : session.status === 'completed' ? '本轮议事已结束' : row?.available === false ? (row.reason || '席位不可用') : '等待下一次点名'

  return (
    <aside className="gp-agent-pane" data-testid="gp-agent-pane" aria-label={seatName(seatId) + '完整会话'} style={{ '--seat-hue': hue } as CSSProperties}>
      <header className="gp-agent-head">
        <button type="button" className="gp-agent-back" onClick={onClose} aria-label="返回议事主厅" data-testid="gp-agent-close">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
          <span>众神殿</span>
        </button>
        <span className="gp-agent-crumb-sep" aria-hidden="true">/</span>
        <SeatMedal seatId={seatId} live={Boolean(live)} />
        <div className="gp-agent-title">
          <strong>{seatName(seatId)}</strong>
          <span>{row?.model || (seatId === 'chairman' ? '本场主席' : '参会席位')} · {liveStatus}</span>
        </div>
        <button type="button" className="gp-agent-tool" onClick={() => setSearchOpen((v) => !v)} aria-label="搜索当前会话" aria-pressed={searchOpen}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /></svg>
        </button>
        <button type="button" className="gp-agent-tool" onClick={onClose} aria-label="关闭席位会话"><IconCloseOutlineMedium /></button>
      </header>
      {searchOpen ? (
        <div className="gp-agent-search">
          <label>
            <span>搜索当前会话</span>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜指令、过程、工具或陈词…" />
          </label>
        </div>
      ) : null}
      <div className="gp-agent-facts" aria-label="当前席位会话摘要">
        <span><b>{cs.length}</b> 次公开发言</span>
        <span><b>{toolCount}</b> 次工具/命令</span>
        <span><b>{fmtTokens(totals.input + totals.output)}</b> tokens</span>
        <span><b>{fmtTraceSpan(totals.ms + (live ? Math.max(0, now - live.startedAt) : 0))}</b> 用时</span>
      </div>
      <div
        className="gp-agent-conversation"
        data-testid="gp-agent-conversation"
        ref={bodyRef}
        tabIndex={0}
        aria-label="完整对话记录"
        onScroll={(e) => {
          const el = e.currentTarget
          followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140
        }}
      >
        {!orderedTurns.length ? (
          <div className="gp-agent-empty">
            <SeatMedal seatId={seatId} size="sm" />
            <h3>{seatName(seatId)} 还没有对话</h3>
            <p>本场开始点名后，发给它的任务、过程步骤、失败重试和完整陈词会按时间进入这里。</p>
          </div>
        ) : null}
        {orderedTurns.length > 0 && !visibleTurns.length ? (
          <div className="gp-agent-empty"><h3>当前会话没有匹配内容</h3><p>换个关键词再搜。</p></div>
        ) : null}
        {visibleTurns.map((turn) => {
          const task = taskForTurn(session, actorId, turn)
          const isLiveTurn = Boolean(turn.live)
          return (
            <section key={turn.key} className="gp-agent-turn" data-testid="gp-agent-turn">
              <div className="gp-chat-user" data-testid="gp-chat-task">
                <span>第 {turn.round} 轮 · 发给 {seatName(seatId)}</span>
                <b>{task.title}</b>
                {task.notes.map((line, i) => <p key={i}>{line}</p>)}
              </div>
              {turn.failed.map((run) => <TraceFailedRun key={run.id} run={run} phaseLabel={(p) => p === 'opening' ? '开场陈述' : p === 'moderation' ? '轮间小结' : '继续讨论'} />)}
              {turn.contributions.map((c, i) => (
                <AgentAssistantMessage key={c.id} c={c} avatarId={seatId} seatName={seatName} defaultOpen={Boolean(turn.live)} />
              ))}
              {turn.live ? (
                <article className="gp-chat-assistant is-live" data-testid="gp-chat-live">
                  <div className="gp-chat-avatar"><SeatMedal seatId={seatId} size="sm" live /></div>
                  <div className="gp-chat-message">
                    <header className="gp-chat-message-head">
                      <strong>{seatName(seatId)}</strong>
                      <span className="gp-trace-state is-running" aria-live="polite">{turn.live.phase || '正在执行'}</span>
                      <span>已运行 {fmtTraceSpan(Math.max(0, now - turn.live.startedAt))}</span>
                    </header>
                    {turn.live.trace?.length ? (
                      <details className="gp-agent-process" data-testid="gp-agent-process" open>
                        <summary><span>实时过程</span><b>{turn.live.trace.length} 事件</b><i aria-hidden="true">展开</i></summary>
                        <TraceTimeline items={turn.live.trace} />
                      </details>
                    ) : null}
                    {turn.live.buffer ? (
                      <div className="gp-chat-markdown gp-chat-stream"><MarkdownText text={turn.live.buffer} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} /></div>
                    ) : <div className="gp-chat-thinking"><i /><span>等待模型返回第一段可见内容…</span></div>}
                  </div>
                </article>
              ) : null}
            </section>
          )
        })}
        <div aria-hidden="true" />
      </div>
      <footer className="gp-agent-composer" data-testid="gp-agent-composer">
        {sendError ? <div className="gp-agent-send-error" role="alert">{sendError}</div> : null}
        {canAsk ? (
          <>
            <textarea
              rows={2}
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void sendAsk()
                }
              }}
              placeholder={'点名 ' + seatName(actorId) + '，这条指令会进入下一轮议程…'}
              aria-label={'给 ' + seatName(actorId) + ' 发送指令'}
              disabled={sending}
            />
            <button type="button" onClick={() => void sendAsk()} disabled={!ask.trim() || sending} aria-label="发送给当前席位">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 4 17 8-17 8 3-8-3-8Z" /><path d="M7 12h14" /></svg>
            </button>
          </>
        ) : (
          <div className="gp-agent-compose-off">
            <b>{seatId === 'chairman' ? '主席由主持目标自主续跑' : '本场已经收口'}</b>
            <span>{seatId === 'chairman' ? '主席自己点名、落轮间小结与终局；会议停车等用户回答时，在这里回答它。' : '需要继续追问时，从本场终局发起续议新场。'}</span>
          </div>
        )}
      </footer>
    </aside>
  )
}

// ── 结构化 Verdict 卡（覆盖度逐条 / 行动提案 / 台账复核 / 原始 JSON 折叠） ──

function VerdictCard({ session, busy, onSignoff }: { session: SessionDetail; busy: boolean; onSignoff: (note: string) => Promise<void> }) {
  const v = session.verdict || {}
  const [note, setNote] = useState('')
  const signoff = session.signoff
  return (
    <section className="gp-verdict" data-testid="gp-verdict">
      <div className="gp-verdict-head">
        <span className="gp-verdict-title">终局小结（Verdict）</span>
        {v.partial ? <Tag tone="warning">部分共识收口（未达全员一致）</Tag> : null}
        {signoff ? <Tag tone="info">已签注</Tag> : <Tag tone="warning">待签注</Tag>}
      </div>
      {v.summary ? <p className="gp-verdict-summary" data-testid="gp-verdict-summary">{v.summary}</p> : null}
      {v.recommendation ? (
        <div className="gp-recommendation">
          <b className="gp-eyebrow" style={{ marginBottom: 4 }}>建议</b>
          <div>{v.recommendation}</div>
        </div>
      ) : null}

      {(v.coverage || []).length ? (
        <div className="gp-verdict-section" data-testid="gp-coverage">
          <h4>成功标准覆盖</h4>
          {v.coverage!.map((row, i) => {
            const hue = COVERAGE_HUE[row.status || ''] || MUTED
            return (
              <div key={i} className="gp-verdict-row">
                <span className="gp-chip" style={{ color: hue, borderColor: `color-mix(in srgb, ${hue} 36%, transparent)`, marginRight: 7 }}>
                  {COVERAGE_LABEL[row.status || ''] || row.status || '未判定'}
                </span>
                <b>{row.criterion}</b>
                {row.note ? <span className="gp-muted"> · {row.note}</span> : null}
              </div>
            )
          })}
        </div>
      ) : null}

      {(v.proposedActions || []).length ? (
        <div className="gp-verdict-section">
          <h4>行动提案（只读——是否采纳由你定）</h4>
          {v.proposedActions!.map((a, i) => (
            <div key={a.id || i} className="gp-action-card">
              <b>{a.action}</b>
              <div className="gp-muted" style={{ marginTop: 3, fontSize: 12, lineHeight: 1.65 }}>{a.rationale}</div>
              <div className="gp-action-meta">
                {a.suggestedOwner ? <span>建议负责：{a.suggestedOwner}</span> : null}
                {a.dependsOn ? <span>依赖：{Array.isArray(a.dependsOn) ? a.dependsOn.join('、') : a.dependsOn}</span> : null}
                {a.acceptanceEvidence ? <span>验收证据：{a.acceptanceEvidence}</span> : null}
                {a.risk ? <span>风险：{a.risk}</span> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {(v.issueReviews || []).length ? (
        <div className="gp-verdict-section">
          <h4>分歧台账复核</h4>
          {v.issueReviews!.map((r, i) => (
            <div key={i} className="gp-verdict-row">
              <b>{r.issueId}</b>
              <span className="gp-chip is-warm" style={{ margin: '0 7px' }}>{OUTCOME_LABEL[r.outcome || ''] || r.outcome}</span>
              {r.reason ? <span className="gp-muted">{r.reason}</span> : null}
            </div>
          ))}
        </div>
      ) : null}

      {(['conditions', 'disagreements', 'risks', 'evidenceNotes'] as const).map((key) => {
        const list = v[key]
        const labels: Record<string, string> = { conditions: '条件', disagreements: '保留分歧', risks: '风险', evidenceNotes: '证据注记' }
        if (!Array.isArray(list) || !list.length) return null
        return (
          <details key={key} className="gp-verdict-section">
            <summary className="gp-muted" style={{ cursor: 'pointer', fontSize: 11 }}>{labels[key]}（{list.length}）</summary>
            {list.map((x, i) => <div key={i} className="gp-verdict-row">· {String(x)}</div>)}
          </details>
        )
      })}

      <details className="gp-verdict-section gp-verdict-raw">
        <summary className="gp-muted" style={{ cursor: 'pointer', fontSize: 11 }}>原始 JSON</summary>
        <div style={{ fontSize: 12, marginTop: 8 }}>
          <MarkdownText text={'```json\n' + JSON.stringify(v, null, 2) + '\n```'} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} />
        </div>
      </details>

      {signoff ? (
        <div className="gp-notice gp-notice--good" style={{ marginTop: 15 }}>
          签注 {fmtTime(signoff.at)} · SHA256 {signoff.verdictSha256.slice(0, 16)}…{signoff.note ? ' · ' + signoff.note : ''}
        </div>
      ) : (
        <div className="gp-signoff" data-testid="gp-signoff">
          <div><Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="签注附注（可选）" /></div>
          <Button onClick={() => void onSignoff(note)} disabled={busy}>签注本小结</Button>
        </div>
      )}
    </section>
  )
}

// ── 议题详情 ──

type TabId = 'map' | 'live' | 'seats' | 'ledger' | 'minutes'

function SessionView({
  session, reply, seats, onRefresh, onBack, onOpen, agentSeat, onAgentSeat,
}: {
  session: SessionDetail
  reply: GetReply | null
  seats: SeatRow[]
  onRefresh: () => void
  onBack: () => void
  onOpen: (id: string) => void
  agentSeat: string
  onAgentSeat: (id: string) => void
}) {
  const [tab, setTab] = useState<TabId>(session.status === 'completed' ? 'minutes' : 'live')
  const [answer, setAnswer] = useState('')
  const [note, setNote] = useState('')
  const [askSeat, setAskSeat] = useState(session.config.seats[0] || '')
  const [askText, setAskText] = useState('')
  const [closing, setClosing] = useState(false)
  const [closeSummary, setCloseSummary] = useState('')
  const [closeWaive, setCloseWaive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [roundOpen, setRoundOpen] = useState<Record<string, boolean>>({})
  useEffect(() => {
    // 换场重置页签与表单（不因状态流转自动跳页——直播 watching 不被打断）
    setTab(session.status === 'completed' ? 'minutes' : 'live')
    setClosing(false)
    setCloseSummary('')
    setCloseWaive(false)
    setAnswer('')
    setNote('')
    setAskText('')
    setAskSeat(session.config.seats[0] || '')
    setRoundOpen({})
  }, [session.id])
  const seatName = useCallback((id: string) => {
    if (id === 'chairman') {
      const chairId = session.config.chairman || ''
      const name = chairId ? seats.find((s) => s.id === chairId)?.name : ''
      return name ? `${name} · 主席` : '主席'
    }
    return seats.find((s) => s.id === id)?.name || id
  }, [seats, session.config.chairman])

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      onRefresh()
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(false)
    }
  }

  const cfg = session.config
  const chairWorkspaceId = cfg.workspaceId || ''
  const modeLabel = ({ roundtable: '圆桌会诊', inquiry: '定向质询', redteam: '红队评审' } as Record<string, string>)[String(cfg.mode)] || ''
  const pathLabel = ({ round_robin: '圆桌接力', independent: '独立开场', blind: '互盲驳论' } as Record<string, string>)[String(cfg.path)] || ''
  const budgetLabel = Number(cfg.budgetMinutes) > 0 ? String(cfg.budgetMinutes) : ''

  const exportJson = async () => {
    try {
      const out = await api<{ json: unknown }>('export', { id: session.id, format: 'json' })
      const blob = new Blob([JSON.stringify(out.json, null, 2)], { type: 'application/json;charset=utf-8' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = session.id + '.json'
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e) {
      setError(String((e as Error).message || e))
    }
  }

  const releaseGate = async () => {
    // 2026-12-18 后端自驱编排：放行登记后宿主 run 循环服务端续跑
    await act(async () => {
      await api('note', { id: session.id, kind: 'gate', text: '放行，继续下一轮' })
    })
  }

  const resume = async () => {
    // 2026-12-18 后端自驱编排：resume 后宿主 run 循环服务端续跑（无需起任何会话）
    await act(async () => {
      await api('resume', { id: session.id })
    })
  }

  const startFollowUp = async () => {
    await act(async () => {
      const out = await api<{ session: SessionDetail }>('start', {
        title: '【续议】' + session.title,
        context: '',
        successCriteria: session.brief.successCriteria || '',
        materials: session.brief.materials || [],
        rounds: cfg.rounds,
        seats: cfg.seats,
        chairman: cfg.chairman || (cfg.seats.includes('gaea') ? 'gaea' : (cfg.seats[0] || '')),
        workspaceId: chairWorkspaceId,
        workspaceTitle: cfg.workspaceTitle || '',
        mode: cfg.mode,
        path: cfg.path,
        budgetMinutes: cfg.budgetMinutes,
        pauseEachRound: Boolean(cfg.pauseEachRound),
        untilConsensus: Boolean(cfg.untilConsensus),
        parentId: session.id,
      })
      onOpen(out.session.id)
    })
  }

  const exportMd = async () => {
    try {
      const out = await api<{ markdown: string }>('export', { id: session.id })
      const blob = new Blob([out.markdown], { type: 'text/markdown;charset=utf-8' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = session.id + '.md'
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e) {
      setError(String((e as Error).message || e))
    }
  }

  const openIssues = (session.issues || []).filter((i) => i.status === 'open')
  const runningSeats = Object.keys(session.live || {})
  const receipts = reply?.chairReceipts || []
  const stop = reply?.stop || null
  const suggested = reply?.suggestedNextRound
  const canInterject = ACTIVE_STATUSES.includes(session.status)
  const resumable = ['interrupted', 'cancelled', 'failed'].includes(session.status)
  const blockNote = resumable && (session.pendingQuestion ? '有未回答的问题——先回答再续跑' : session.gatePending ? '有一道决策门没放行——先放行再续跑' : '')

  // 时间线：贡献与用户输入按时间交错，按轮分节。
  const lines: ({ at: number; kind: 'c'; c: Contribution } | { at: number; kind: 'n'; n: Note })[] = [
    ...(session.contributions || []).map((c) => ({ at: c.createdAt, kind: 'c' as const, c })),
    ...(session.notes || []).map((n) => ({ at: n.createdAt, kind: 'n' as const, n })),
  ].sort((a, b) => a.at - b.at)
  const timelineSections: {
    key: string
    round: number | null
    items: typeof lines
  }[] = []
  const sectionByKey = new Map<string, typeof timelineSections[number]>()
  for (const line of lines) {
    const round = line.kind === 'c' ? line.c.round : (line.n.deliveredRound ?? null)
    const key = round == null ? 'extra' : 'round-' + round
    let section = sectionByKey.get(key)
    if (!section) {
      section = { key, round, items: [] }
      sectionByKey.set(key, section)
      timelineSections.push(section)
    }
    section.items.push(line)
  }
  timelineSections.sort((a, b) => {
    if (a.round == null) return 1
    if (b.round == null) return -1
    return a.round - b.round
  })
  const latestRound = (session.contributions || []).reduce((m, c) => Math.max(m, c.round || 0), 0)
  const latestTimelineKey = latestRound > 0 ? 'round-' + latestRound : (timelineSections[timelineSections.length - 1]?.key || '')

  return (
    <section className="gp-view gp-record" data-testid="gp-record">
      <header className="gp-record-head">
        <div className="gp-record-title">
          <div className="gp-record-kicker">
            <button type="button" className="gp-btn is-quiet" onClick={onBack}>← 议题列表</button>
            <span
              className="gp-chip"
              style={{ color: STATUS_HUE[session.status], borderColor: `color-mix(in srgb, ${STATUS_HUE[session.status]} 38%, transparent)` }}
              data-testid="gp-status"
            >
              {STATUS_LABEL[session.status]}
            </span>
            <span>{session.id}</span>
          </div>
          <h2>{session.title}</h2>
          <div className="gp-record-meta">
            <span className="gp-chip" data-testid="gp-round-cap">不限轮次 · 主席定收口</span>
            <span className="gp-chip">名册 {cfg.seats.map(seatName).join(' / ')}</span>
            <span className="gp-chip is-warm">独立主席（主对话）</span>
            {cfg.workspaceTitle || cfg.workspaceId ? <span className="gp-chip">工作空间 {cfg.workspaceTitle || cfg.workspaceId}</span> : null}
            {modeLabel ? <span className="gp-chip">{modeLabel}</span> : null}
            {pathLabel ? <span className="gp-chip">{pathLabel}</span> : null}
            {budgetLabel ? <span className="gp-chip">预算 {budgetLabel} 分</span> : null}
            {cfg.untilConsensus ? <span className="gp-chip is-warm">{cfg.untilConsensusWaived ? '共识门已豁免' : '共识停机'}</span> : null}
            {cfg.pauseEachRound ? <span className="gp-chip is-warm">每轮停车</span> : null}
            {session.parentId ? <span className="gp-chip">续议自 {session.parentId}</span> : null}
          </div>
        </div>
        <div className="gp-record-actions">
          <Button variant="outline" onClick={exportMd}>导出纪要</Button>
          <Button variant="outline" onClick={exportJson}>导出 JSON</Button>
          {session.status === 'completed' ? <Button variant="outline" onClick={startFollowUp} disabled={busy}>续议新场</Button> : null}
        {resumable ? (
            <Button onClick={() => void resume()} disabled={busy} title={blockNote || '保留全部发言，主席从下一轮继续'} data-testid="gp-resume">续跑本场</Button>
        ) : null}
        {ACTIVE_STATUSES.includes(session.status) ? (
            <Button variant="outline" onClick={() => setClosing((v) => !v)} disabled={busy}>手动收口…</Button>
        ) : null}
        {ACTIVE_STATUSES.includes(session.status) ? (
          <Button variant="outline" onClick={() => void act(async () => { await api('cancel', { id: session.id }) })} disabled={busy}>终止本场</Button>
        ) : null}
        {cfg.untilConsensus && !cfg.untilConsensusWaived && session.status === 'running' ? (
          <Button
            variant="outline"
            data-testid="gp-waive"
            disabled={busy}
            title="未达全员一致也可收口：豁免后主席会带缺口落终局，本场标记为部分共识"
            onClick={() => void act(async () => { await api('waive', { id: session.id }) })}
          >豁免共识门（带缺口收口）</Button>
        ) : null}
          <Button variant="outline" onClick={() => {
            if (!window.confirm(session.status === 'running'
              ? '「' + session.title + '」正在议事——删除将终止本场并清档（发言与归档一并清除），确定？'
              : '删除「' + session.title + '」？该场档案与归档将一并清除，不可恢复。')) return
            void act(async () => { await api('remove', { id: session.id }); onBack() })
          }} disabled={busy || session.status === 'running'} title={session.status === 'running' ? '先终止本场再删除' : ''}>删除</Button>
        </div>
      </header>

      {resumable && blockNote ? <div className="gp-notice gp-notice--warn">{blockNote}</div> : null}

      {closing && ACTIVE_STATUSES.includes(session.status) ? (
        <section className="gp-notice gp-notice--good" data-testid="gp-closing">
          <div className="gp-notice-head">手动收口</div>
          <div className="gp-notice-body" style={{ marginBottom: 9 }}>
            手动收口（与主席收口同一道共识门）：小结将作为终局 Verdict 的 summary 落档。
            共识停机场未达全员一致时会被拒绝——勾选下方「带缺口收口」豁免后放行，本场标记为部分共识。
          </div>
          {cfg.untilConsensus && !cfg.untilConsensusWaived ? (
            <div className="gp-switch-row" style={{ marginBottom: 9 }}>
              <Checkbox checked={closeWaive} label="带缺口收口（豁免共识门，标记为部分共识）" onChange={setCloseWaive} />
            </div>
          ) : null}
          <div className="gp-field">
            <textarea
              value={closeSummary} rows={3} data-testid="gp-close-summary"
              onChange={(e) => setCloseSummary(e.target.value)} placeholder="收口小结（必填）"
            />
          </div>
          <div className="gp-notice-actions">
            <Button
              disabled={!closeSummary.trim() || busy}
              onClick={() => void act(async () => {
                await api('complete', { id: session.id, verdict: { summary: closeSummary.trim() }, waive: closeWaive })
                setClosing(false)
                setCloseSummary('')
              })}
            >确认收口</Button>
            <Button variant="outline" onClick={() => setClosing(false)}>取消</Button>
          </div>
        </section>
      ) : null}

      <div className="gp-brief-card">
        <div className="gp-brief-grid">
          <div className="gp-brief-copy">
            <h3>议题卷</h3>
            {session.brief.topic ? <p><b>议题：</b>{session.brief.topic}</p> : null}
            {session.brief.successCriteria ? <p><b>成功标准：</b>{session.brief.successCriteria}</p> : null}
            {session.brief.context ? <p><b>背景：</b>{session.brief.context}</p> : null}
            {!session.brief.topic && !session.brief.successCriteria && !session.brief.context ? <p>本场没有附加背景；判断以席位公开观点与最终 Verdict 为准。</p> : null}
          </div>
          <div className="gp-brief-facts">
            <div className="gp-fact"><span>公开观点</span><strong>{(session.contributions || []).length}</strong></div>
            <div className="gp-fact"><span>席位</span><strong>{cfg.seats.length}</strong></div>
            <div className="gp-fact"><span>待收口分歧</span><strong>{openIssues.length}</strong></div>
            <div className="gp-fact"><span>材料</span><strong>{session.brief.materials?.length || 0} 块</strong></div>
          </div>
        </div>
        <PhaseTrack session={session} />
      </div>

      {session.error ? (
        <div className="gp-notice gp-notice--danger" data-testid="gp-session-error">{session.error}</div>
      ) : null}

      {session.gatePending ? (
        <section className="gp-notice gp-notice--warn" data-testid="gp-gate">
          <div className="gp-notice-head" style={{ color: 'var(--dsw-alias-state-warn-label)' }}>轮间决策门待放行（每轮之间停一次）</div>
          {session.gateReason ? <div className="gp-notice-body">{session.gateReason}</div> : null}
          <div className="gp-notice-actions">
            <Button onClick={() => void releaseGate()} disabled={busy}>放行下一轮</Button>
            <span className="gp-muted" style={{ fontSize: 11 }}>
              放行后主席的主持目标自动恢复，接着主持{suggested ? `第 ${suggested} 轮` : '下一轮'}——无需再做任何操作。
            </span>
          </div>
        </section>
      ) : null}

      {session.pendingQuestion ? (
        <section className="gp-notice gp-notice--warn" data-testid="gp-question">
          <div className="gp-notice-head" style={{ color: 'var(--dsw-alias-state-warn-label)' }}>
            {session.pendingQuestion.seatName} 提问（全场已停车等回答）
          </div>
          <div style={{ fontSize: 13, marginBottom: 8 }}>{session.pendingQuestion.question}</div>
          {session.pendingQuestion.default ? <div className="gp-muted" style={{ fontSize: 11, marginBottom: 8 }}>建议默认：{session.pendingQuestion.default}</div> : null}
          <div className="gp-ops-row">
            <div className="gp-ops-field"><Input value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="你的回答…" /></div>
            <Button
              disabled={!answer.trim() || busy}
              onClick={() => void act(async () => { await api('note', { id: session.id, kind: 'answer', text: answer }); setAnswer('') })}
            >回答并继续</Button>
          </div>
        </section>
      ) : null}

      <StopBanner stop={stop} session={session} />

      <div className="gp-viewbar">
        <SegmentedTabs
          label="场次视图"
          value={tab}
          onChange={(id: string) => setTab(id as TabId)}
          items={[
            { value: 'map', id: 'gp-tab-map', panelId: 'gp-panel-map', label: '圆桌图' },
            { value: 'live', id: 'gp-tab-live', panelId: 'gp-panel-live', label: '圆桌直播' },
            { value: 'seats', id: 'gp-tab-seats', panelId: 'gp-panel-seats', label: '席位' },
            { value: 'ledger', id: 'gp-tab-ledger', panelId: 'gp-panel-ledger', label: '台账与回执' },
            { value: 'minutes', id: 'gp-tab-minutes', panelId: 'gp-panel-minutes', label: '纪要' },
          ]}
        />
        {openIssues.length && session.status !== 'completed' ? <Tag tone="warning">{openIssues.length} 项待收口</Tag> : null}
      </div>

      {tab === 'live' ? (
        <div className="gp-tab-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="gp-panel-live">
          {canInterject ? (
            <section className="gp-ops" aria-label="议事操作台">
              <div className="gp-ops-row">
                <label>全场插话</label>
                <div className="gp-ops-field">
                  <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="向全场插话（下一轮全体可见、必须回应）…" />
                </div>
                <Button
                  disabled={!note.trim() || busy}
                  onClick={() => void act(async () => { await api('note', { id: session.id, kind: 'note', text: note }); setNote('') })}
                >插话</Button>
              </div>
              <div className="gp-ops-row">
                <label>点名提问</label>
                <select value={askSeat} onChange={(e) => setAskSeat(e.target.value)} className="gp-select" data-testid="gp-ask-seat">
                  {cfg.seats.map((sid) => <option key={sid} value={sid}>{seatName(sid)}</option>)}
                </select>
                <div className="gp-ops-field">
                  <Input value={askText} onChange={(event) => setAskText(event.target.value)} placeholder="向该席点名提问（下一轮它的第一段必须回答）…" />
                </div>
                <Button
                  disabled={!askText.trim() || !askSeat || busy}
                  onClick={() => void act(async () => { await api('note', { id: session.id, kind: 'ask', targetSeat: askSeat, text: askText }); setAskText('') })}
                >点名</Button>
              </div>
            </section>
          ) : null}

          {runningSeats.map((sid) => (
            <ContributionCard
              key={'live-' + sid}
              c={{ id: 'live', phase: 'discussion', round: 0, seatId: sid, seatName: seatName(sid), content: '', protocol: {}, createdAt: Date.now() }}
              live={session.live[sid]?.buffer || ''}
              seatName={seatName}
            />
          ))}
          {(session.contributions || []).length === 0 && runningSeats.length === 0 && (session.notes || []).length === 0 ? (
            <div className="gp-start-call">
              <div>
                <h3>本场还在等候开场</h3>
                <p>点击右侧按钮开场：主席的主持目标建立后自主主持——第 1 轮全员开场陈述，此后每轮完整一圈圆桌发言 + 主席小结，由主席判断何时收口；进度在下方时间线与圆桌图实时可见。</p>
              </div>
              <Button onClick={() => { void act(async () => { await api('resume', { id: session.id }) }) }}>开场</Button>
            </div>
          ) : null}

          <div className="gp-timeline">
            {timelineSections.map((section) => {
              const open = roundOpen[section.key] ?? section.key === latestTimelineKey
              const contributions = section.items.filter((line): line is Extract<typeof line, { kind: 'c' }> => line.kind === 'c').map((line) => line.c)
              const noteCount = section.items.length - contributions.length
              const phaseText = contributions.length
                ? contributions.every((c) => c.phase === 'moderation')
                  ? '主席小结'
                  : contributions.some((c) => c.phase === 'opening')
                    ? '开场'
                    : '讨论'
                : '用户输入'
              const title = section.round == null ? '补充记录' : `第 ${section.round} 轮`
              return (
                <details
                  key={section.key}
                  className={'gp-round-section' + (open ? ' is-open' : '')}
                  open={open}
                  data-testid={'gp-round-section-' + (section.round ?? 'extra')}
                >
                  <summary
                    className="gp-round-summary"
                    aria-label={`${title}，${phaseText}，${contributions.length} 条发言${open ? '，收起' : '，展开'}`}
                    onClick={(event) => {
                      event.preventDefault()
                      setRoundOpen((cur) => ({ ...cur, [section.key]: !open }))
                    }}
                  >
                    <span className="gp-round-index" aria-hidden="true">{section.round == null ? '补' : String(section.round).padStart(2, '0')}</span>
                    <span className="gp-round-copy">
                      <strong>{title}</strong>
                      <small>{phaseText} · {contributions.length} 条发言{noteCount ? ` · ${noteCount} 条用户记录` : ''}</small>
                    </span>
                    <span className="gp-round-toggle">{open ? '收起' : '展开'}<i aria-hidden="true" /></span>
                  </summary>
                  <div className="gp-round-body">
                    {section.items.map((line) => line.kind === 'n'
                      ? <UserNoteCard key={line.n.id} n={line.n} seatName={seatName} />
                      : <ContributionCard key={line.c.id} c={line.c} seatName={seatName} />)}
                  </div>
                </details>
              )
            })}
          </div>
        </div>
      ) : null}

      {tab === 'map' ? (
        <TopologyView session={session} seats={seats} seatName={seatName} onSeat={onAgentSeat} />
      ) : null}

      {tab === 'seats' ? (
        <SeatWall session={session} seats={seats} seatName={seatName} onSeat={onAgentSeat} />
      ) : null}

      {tab === 'ledger' ? (
        <div className="gp-tab-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="gp-panel-ledger">
          <section className="gp-panel">
            <div className="gp-panel-head">
              <div>
                <h3>分歧台账（open {openIssues.length}/{(session.issues || []).length}）</h3>
                <p>分歧不因收口消失。每条都保留提出轮次、当前状态与去向。</p>
              </div>
              {openIssues.length ? <span className="gp-chip is-warm">{openIssues.length} 项待收口</span> : <span className="gp-chip">当前无待收口</span>}
            </div>
            <div className="gp-ledger-summary">
              <div className="gp-ledger-stat"><b>{openIssues.length}</b><span>未闭合</span></div>
              <div className="gp-ledger-stat"><b>{(session.issues || []).filter((i) => i.status === 'resolved').length}</b><span>已撤回</span></div>
              <div className="gp-ledger-stat"><b>{(session.issues || []).filter((i) => i.status === 'dissent').length}</b><span>保留异议</span></div>
            </div>
            {(session.issues || []).length === 0 ? (
              <div className="gp-empty">
                <span className="gp-empty-mark"><PanelIcon /></span>
                <h3>台账还是空的</h3>
                <p>席位声明剩余分歧、定向质疑或用户插话形成待办命题时，会自动在这里入账。</p>
              </div>
            ) : session.issues.map((i) => <LedgerItem key={i.id} i={i} />)}
          </section>
          <ChairReceiptsCard receipts={receipts} seatName={seatName} />
        </div>
      ) : null}

      {tab === 'minutes' ? (
        <div className="gp-tab-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="gp-panel-minutes">
          {session.verdict ? (
            <VerdictCard
              session={session}
              busy={busy}
              onSignoff={async (noteText) => {
                await act(async () => { await api('signoff', { id: session.id, note: noteText }) })
              }}
            />
          ) : (
            <div className="gp-empty" data-testid="gp-no-verdict">
              <span className="gp-empty-mark"><PanelIcon /></span>
              <h3>{session.status === 'completed' ? '已结束，尚未落终局小结' : '终局小结尚未生成'}</h3>
              <p>{session.status === 'completed' ? '可用上方「手动收口…」补落，仍走同一道共识门。' : '收口后将在这里呈现核心结论、建议、成功标准覆盖、行动提案与分歧复核。'}</p>
            </div>
          )}
          {(session.warnings || []).length ? (
            <details className="gp-panel" data-testid="gp-warnings">
              <summary className="gp-muted" style={{ cursor: 'pointer', fontSize: 11.5 }}>审计与警示（{session.warnings!.length}，新在上）</summary>
              {[...session.warnings!].reverse().map((w, i) => (
                <div key={i} className="gp-issue-meta" style={{ padding: '7px 0', borderTop: `1px solid var(--gp-line)` }}>· {w}</div>
              ))}
            </details>
          ) : null}
        </div>
      ) : null}

      {error ? <div className="gp-notice gp-notice--danger" role="alert">{error}</div> : null}
    </section>
  )
}

// ── 主面板 ──

type FilterId = 'all' | 'active' | 'done' | 'interrupted' | 'closed'

const FILTER_LABEL: Record<FilterId, string> = {
  all: '全部', active: '进行中', done: '已收口', interrupted: '中断', closed: '取消与失败',
}

const filterOf = (s: SessionRow): FilterId =>
  ACTIVE_STATUSES.includes(s.status) ? 'active' : s.status === 'completed' ? 'done' : s.status === 'interrupted' ? 'interrupted' : 'closed'

const RAIL_COLLAPSED_KEY = 'gaea.pantheon.rail-collapsed.v1'
const readRailCollapsed = () => {
  try { return localStorage.getItem(RAIL_COLLAPSED_KEY) === '1' } catch { return false }
}

function PantheonSkeleton() {
  return (
    <div className="gp-view gp-skeleton" aria-label="正在读取众神殿">
      <div className="gp-skeleton-bar" style={{ width: '18%' }} />
      <div className="gp-skeleton-bar" style={{ width: '54%', height: 34 }} />
      <div className="gp-skeleton-bar" style={{ width: '38%' }} />
      <div className="gp-skeleton-card" />
      <div className="gp-skeleton-card" style={{ height: 180 }} />
    </div>
  )
}

function WelcomeHall({ seats, onCompose }: { seats: SeatRow[]; onCompose: () => void }) {
  const ready = seats.filter((s) => s.available).length
  return (
    <div className="gp-view gp-fade-in" data-testid="gp-welcome">
      <section className="gp-welcome-hero" aria-labelledby="gp-welcome-title">
        <div className="gp-welcome-copy">
          <span className="gp-eyebrow">Gaea Council · 本机议事厅</span>
          <h1 id="gp-welcome-title" className="gp-serif">
            <span>一问入殿，</span>
            <span>四席共议，落笔成断。</span>
          </h1>
          <p>让异构模型围绕同一个议题公开交锋。每一步发言、分歧、证据与收口都留档可查，最后由你签注。</p>
          <div className="gp-welcome-actions">
            <button type="button" className="gp-btn is-primary" onClick={onCompose}>立题开议</button>
            <span className="gp-readiness"><i />{ready}/{seats.length || 4} 席已就绪 · 只在本机议事</span>
          </div>
        </div>

        <div className="gp-council-preview gp-bevel">
          <div className="gp-core">
            <div className="gp-preview-head">
              <span className="gp-brand-mark"><PanelIcon /></span>
              <div>
                <strong>本机席次</strong>
                <small>清点此刻能入席的引擎</small>
              </div>
              <span className="gp-chip is-warm">{ready}/{seats.length || 0} 在位</span>
            </div>
            <div className="gp-preview-grid">
              {seats.length ? seats.map((s) => (
                <div
                  key={s.id}
                  className={'gp-preview-seat' + (s.available ? ' is-ready' : '')}
                  style={{ '--seat-hue': SEAT_HUE[s.id] || 'var(--gp-gold)' } as CSSProperties}
                  title={s.available ? (s.detail || s.model) : (s.reason || '不可用')}
                >
                  <SeatMedal seatId={s.id} size="sm" />
                  <div className="gp-preview-seat-copy">
                    <strong>{s.name}席</strong>
                    <small>{s.available ? s.model : (s.reason || '不可用')}</small>
                  </div>
                  <span className="gp-seat-state"><i />{s.available ? '在位' : '缺席'}</span>
                </div>
              )) : (
                <div className="gp-preview-seat"><div className="gp-preview-seat-copy"><strong>等待席位探针</strong><small>稍后刷新名册</small></div></div>
              )}
            </div>
            <div className="gp-preview-foot"><i />开场陈述 <i />补充论证 <i />协作综合</div>
          </div>
        </div>
      </section>

      <section className="gp-stage" aria-label="议事流程">
        <div className="gp-stage-step">
          <span>01 / 立题</span>
          <strong className="gp-serif">把问题钉住</strong>
          <p>写下背景、边界和成功标准。议题不清，席位再多也只会热闹。</p>
        </div>
        <div className="gp-stage-step">
          <span>02 / 众议</span>
          <strong className="gp-serif">让分歧露面</strong>
          <p>每席公开给判断、依据与翻转条件；你能随时插话、点名或叫停。</p>
        </div>
        <div className="gp-stage-step">
          <span>03 / 汇断</span>
          <strong className="gp-serif">把结论签实</strong>
          <p>主席汇总时不抹平异议。行动提案只供你审阅，不会自动执行或写盘。</p>
        </div>
      </section>
      <div className="gp-stage-note">
        <span><b>档案优先</b> · 左侧每一场都可回到原始发言、台账与 Verdict</span>
        <span>圆桌议事 / 独立开场 / 互盲驳论</span>
      </div>
    </div>
  )
}

function PantheonPanel() {
  const [seats, setSeats] = useState<SeatRow[]>([])
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [selected, setSelected] = useState<string>('')
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [reply, setReply] = useState<GetReply | null>(null)
  const [composing, setComposing] = useState(false)
  const [filter, setFilter] = useState<FilterId>('all')
  const [query, setQuery] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [railCollapsed, setRailCollapsed] = useState(readRailCollapsed)
  const [agentSeat, setAgentSeat] = useState('')
  const selectedRef = useRef('')
  selectedRef.current = selected

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), [])
  useEffect(() => {
    try { localStorage.setItem(RAIL_COLLAPSED_KEY, railCollapsed ? '1' : '0') } catch { /* 存储不可用时只保留当前会话状态 */ }
  }, [railCollapsed])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const inv = await api<{ sessions: SessionRow[]; seats: SeatRow[] }>('inventory')
        if (cancelled) return
        setSeats(inv.seats)
        setSessions(inv.sessions)
        setPhase('ready')
        setError('')
        const want = selectedRef.current
        if (want) {
          try {
            const d = await api<GetReply>('get', { id: want })
            if (!cancelled) { setDetail(d.session); setReply(d) }
          } catch {
            if (!cancelled) { setDetail(null); setReply(null); setSelected('') }
          }
        }
      } catch (e) {
        if (!cancelled) { setPhase('failed'); setError(String((e as Error).message || e)) }
      }
    }
    void load()
    return () => { cancelled = true }
  }, [refreshKey])

  // 直播轮询：有进行中的场次才轮（1.5s，页面不可见即停）。
  const liveActive = sessions.some((s) => s.status === 'running' || s.status === 'waiting_input')
  useEffect(() => {
    if (!liveActive) return
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      setRefreshKey((k) => k + 1)
    }, 1500)
    return () => clearInterval(timer)
  }, [liveActive])

  const open = useCallback(async (id: string) => {
    setSelected(id)
    setDetail(null)
    setReply(null)
    setComposing(false)
    setAgentSeat('')
    setRefreshKey((k) => k + 1)
  }, [])

  // 2026-12-18 后端自驱编排：建档即开场（宿主 run 循环服务端开跑）——面板只管刷新与进详情。
  const onStart = async (id: string) => {
    refresh()
    void open(id)
  }

  const shown = sessions
    .filter((s) => filter === 'all' || filterOf(s) === filter)
    .filter((s) => {
      const q = query.trim().toLowerCase()
      if (!q) return true
      return s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    })
  const counts = Object.fromEntries(
    (Object.keys(FILTER_LABEL) as FilterId[]).map((f) => [f, f === 'all' ? sessions.length : sessions.filter((s) => filterOf(s) === f).length]),
  ) as Record<FilterId, number>
  const readySeats = seats.filter((s) => s.available).length
  const openComposer = () => {
    setComposing(true)
    setSelected('')
    setDetail(null)
    setReply(null)
    setAgentSeat('')
  }
  const backToHall = () => {
    setSelected('')
    setDetail(null)
    setReply(null)
    setComposing(false)
    setAgentSeat('')
  }

  // 档案栏删除（2026-12-18 议题删除功能）：confirm 确认 → remove（宿主先终止在途循环再清档）。
  // 正在看的场被删 → 回议事厅；失败入 Panel 错误条（不静默）。
  const removeSession = async (row: SessionRow) => {
    const label = row.title || row.id
    const running = ACTIVE_STATUSES.includes(row.status)
    const ok = window.confirm(running
      ? '「' + label + '」正在议事——删除将终止本场并清档（发言与归档一并清除），确定？'
      : '删除「' + label + '」？该场档案与归档将一并清除，不可恢复。')
    if (!ok) return
    try {
      await api('remove', { id: row.id })
      if (selectedRef.current === row.id) backToHall()
      refresh()
    } catch (e) {
      setError(String((e as Error).message || e))
    }
  }

  return (
    <div className={'gp-root' + (railCollapsed ? ' is-rail-collapsed' : '') + (detail && agentSeat ? ' has-agent-pane' : '')}>
      <style>{THEME_STYLE}</style>
      <aside className={'gp-rail' + (railCollapsed ? ' is-collapsed' : '')} aria-label="众神殿档案栏">
        <header className="gp-rail-head">
          <button type="button" className="gp-brand-mark" onClick={backToHall} aria-label="返回众神殿议事厅"><PanelIcon /></button>
          <div className="gp-brand-copy">
            <span className="gp-eyebrow" style={{ fontSize: 9 }}>Gaea Council</span>
            <div className="gp-gold-word gp-serif">众神殿</div>
            <p>异构四席 · 本机议事台</p>
          </div>
          <button
            type="button"
            className="gp-icon-btn gp-rail-toggle"
            onClick={() => setRailCollapsed((v) => !v)}
            aria-label={railCollapsed ? '展开讨论档案' : '折叠讨论档案'}
            aria-expanded={!railCollapsed}
            aria-controls="gp-rail-content"
            data-testid="gp-rail-toggle"
            title={railCollapsed ? '展开讨论档案' : '折叠讨论档案'}
          >
            <span className="gp-fold-chevron" aria-hidden="true" />
          </button>
        </header>
        <div className="gp-rail-create">
          <button type="button" className="gp-btn is-primary" onClick={openComposer} aria-label="开议题" title="开议题">
            <IconPlusOutlineRegular /><span className="gp-create-label">开议题</span>
          </button>
        </div>
        <div className="gp-rail-meta">
          <span><strong>{readySeats}</strong> / {seats.length || 0} 席在位</span>
          <span>{sessions.length} 场档案</span>
        </div>
        <button
          type="button"
          className="gp-collapsed-shortcut"
          onClick={() => setRailCollapsed(false)}
          aria-label={`展开讨论档案，共 ${sessions.length} 场`}
          aria-controls="gp-rail-content"
          aria-expanded={false}
          data-testid="gp-rail-shortcut"
          title="展开讨论档案"
        >
          <PanelIcon />
          <span>档案</span>
          <b>{sessions.length}</b>
        </button>
        <div className="gp-collapsed-seats" aria-label="本机席位状态">
          <span className="gp-collapsed-seats-label">{readySeats}/{seats.length || 0}</span>
          {seats.map((seat) => (
            <span
              key={seat.id}
              className="gp-collapsed-seat"
              title={`${seat.name}席 · ${seat.available ? '在位' : (seat.reason || '不可用')}`}
            >
              <SeatMedal seatId={seat.id} size="sm" />
            </span>
          ))}
        </div>
        <div id="gp-rail-content" className="gp-rail-scroll">
          <div className="gp-rail-section-head">
            <span>议事档案</span>
            <span className="gp-rail-count">{shown.length}</span>
          </div>
          <div className="gp-rail-tools">
            <label className="gp-search">
              <input
                type="search"
                data-testid="gp-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜标题 / 场次 ID"
                aria-label="搜索议事档案"
              />
            </label>
            <div className="gp-filters" role="group" aria-label="讨论状态筛选">
              {(Object.keys(FILTER_LABEL) as FilterId[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  data-testid={'gp-filter-' + f}
                  className={'gp-filter' + (filter === f ? ' is-active' : '')}
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                >
                  {FILTER_LABEL[f]}<span>{counts[f]}</span>
                </button>
              ))}
            </div>
          </div>

          {phase === 'ready' && sessions.length === 0 ? (
            <div className="gp-rail-empty">档案还是空的。<br />点上方「开议题」立第一场。</div>
          ) : null}
          {sessions.length > 0 && shown.length === 0 ? (
            <div className="gp-rail-empty">没有符合当前筛选的场次。<br />换个关键词或状态看看。</div>
          ) : null}
          {shown.length ? (
            <nav className="gp-session-list" aria-label="议事场次" data-testid="gp-list">
              {shown.map((s) => (
                <div key={s.id} className="gp-session-rowwrap">
                  <button
                    type="button"
                    data-testid="gp-row"
                    aria-current={selected === s.id ? 'true' : undefined}
                    className={'gp-session-row' + (selected === s.id ? ' is-active' : '')}
                    onClick={() => void open(s.id)}
                  >
                    <span className="gp-session-dot" style={{ background: STATUS_HUE[s.status], color: STATUS_HUE[s.status] }} />
                    <span className="gp-session-copy">
                      <span className="gp-session-title">{s.title || s.id}</span>
                      <span className="gp-session-summary">
                        {STATUS_LABEL[s.status]} · 发言 {s.contributions} · 台账 {s.openIssues}{s.hasVerdict ? ' · 已出小结' : ''}{s.signedOff ? ' · 已签注' : ''}
                      </span>
                    </span>
                    <span className="gp-session-side">
                      <time className="gp-session-time" dateTime={new Date(s.createdAt).toISOString()}>{fmtTime(s.createdAt)}</time>
                      {s.status === 'interrupted' ? <span className="gp-chip is-warm">可续跑</span> : null}
                      {s.openIssues > 0 && ACTIVE_STATUSES.includes(s.status) ? <span className="gp-chip">待收口 {s.openIssues}</span> : null}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="gp-row-del"
                    className="gp-session-del"
                    aria-label={'删除场次：' + (s.title || s.id)}
                    title={ACTIVE_STATUSES.includes(s.status) ? '删除（将先终止本场）' : '删除本场档案'}
                    onClick={() => void removeSession(s)}
                  >✕</button>
                </div>
              ))}
            </nav>
          ) : null}
        </div>
        <footer className="gp-rail-roster">
          <div className="gp-rail-roster-head"><strong>本机席次</strong><span>探针 {readySeats}/{seats.length || 0} 在位</span></div>
          <Roster seats={seats} />
        </footer>
      </aside>

      <main className="gp-main">
        <header className="gp-main-top">
          <div className="gp-crumbs">
            <strong>众神殿</strong><i /><span>{composing ? '立题卷' : detail ? '议事纪要' : '议事厅'}</span>
          </div>
          <span className="gp-spacer" />
          <span>{detail ? detail.id : '本机 · 档案只读'}</span>
          <button type="button" className="gp-icon-btn" onClick={refresh} aria-label="刷新名册与档案" title="刷新名册与档案">
            <IconRefreshOutlineRegular />
          </button>
        </header>

        {error && phase !== 'failed' ? <div className="gp-notice gp-notice--danger" role="alert">{error}</div> : null}

        {phase === 'failed' ? (
          <div className="gp-view gp-error-state" data-testid="gp-failed" role="alert">
            <IconWarningTriangleOutlineRegular />
            <div>
              <b>数据面不可用：{error}</b>
              <div className="gp-muted" style={{ marginTop: 3 }}>档案目录或本机服务暂时不可读。已有内容不会被这次失败覆盖，可稍后重试。</div>
            </div>
          </div>
        ) : composing ? (
          <Composer
            onDone={(id) => { setComposing(false); void onStart(id) }}
            onCancel={() => setComposing(false)}
            seatRows={seats}
          />
        ) : detail ? (
          <SessionView
            session={detail}
            reply={reply}
            seats={seats}
            onRefresh={refresh}
            onBack={backToHall}
            onOpen={(id) => void open(id)}
            agentSeat={agentSeat}
            onAgentSeat={setAgentSeat}
          />
        ) : selected ? (
          <PantheonSkeleton />
        ) : phase === 'ready' ? (
          <WelcomeHall seats={seats} onCompose={openComposer} />
        ) : (
          <PantheonSkeleton />
        )}
      </main>
      {detail && agentSeat ? (
        <SeatConversationPane
          session={detail}
          seatId={agentSeat}
          seats={seats}
          seatName={(id) => {
            if (id === 'chairman') {
              const chairId = detail.config.chairman || ''
              const name = chairId ? seats.find((x) => x.id === chairId)?.name : ''
              return name ? name + ' · 主席' : '主席'
            }
            return seats.find((x) => x.id === id)?.name || id
          }}
          onClose={() => setAgentSeat('')}
          onRefresh={refresh}
        />
      ) : null}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// V5 Agent Canvas — 众神殿主界面
// 议题不是文档页，而是一张实时执行拓扑；Agent 不是卡片属性，而是可进入的会话。
// 旧 V4 PantheonPanel/SessionView 仅保留源码兼容，不再挂载到 UI。
// ═══════════════════════════════════════════════════════════════════════════

const V5_STYLE = `
.gp5-root{
  --gp-gold:var(--dsw-alias-brand-primary);--gp-gold-strong:var(--dsw-alias-brand-primary);
  --gp-gold-soft:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);
  --gp-gold-faint:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);
  --gp-ink:var(--dsw-alias-label-primary);--gp-muted:var(--dsw-alias-label-secondary);--gp-faint:var(--dsw-alias-label-tertiary);
  --gp-line:var(--dsw-alias-border-l2);--gp-line-strong:var(--dsw-alias-border-l4);
  --gp-surface:var(--dsw-alias-bg-layer-1);--gp-layout:var(--dsw-alias-bg-base);
  --gp-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--dsw-alias-bg-base));
  --gp-raised:var(--dsw-alias-bg-layer-2);--gp-hover:var(--dsw-alias-interactive-bg-hover);
  --gp-selected-fill:var(--dsw-alias-appearance-selected-fill);--gp-selected-border:var(--dsw-alias-appearance-selected-border);
  --gp-ink-inverse:var(--dsw-alias-label-primary-inverted);--gp-info:var(--dsw-alias-state-business-primary);
  --gp-ok:var(--dsw-alias-state-success-primary);--gp-warn:var(--dsw-alias-state-warn-primary);
  --gp-warn-label:var(--dsw-alias-state-warn-label);--gp-danger:var(--dsw-alias-state-error-primary);
  --gp-done:var(--dsw-alias-state-done-primary);--gp-shadow:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 16%,transparent);
  --gp-shadow-strong:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 24%,transparent);
  --gp-shine:color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 26%,transparent);--gp-ease:cubic-bezier(.22,1,.36,1);
  --gp5-bg:var(--dsw-alias-bg-base);--gp5-panel:var(--dsw-alias-bg-layer-1);--gp5-raised:var(--dsw-alias-bg-layer-2);
  --gp5-line:var(--dsw-alias-border-l2);--gp5-strong:var(--dsw-alias-border-l4);
  --gp5-ink:var(--dsw-alias-label-primary);--gp5-muted:var(--dsw-alias-label-secondary);--gp5-faint:var(--dsw-alias-label-tertiary);
  --gp5-brand:var(--dsw-alias-brand-primary);--gp5-info:var(--dsw-alias-state-business-primary);
  --gp5-ok:var(--dsw-alias-state-success-primary);--gp5-warn:var(--dsw-alias-state-warn-primary);--gp5-danger:var(--dsw-alias-state-error-primary);
  --gp5-shadow:var(--gp-shadow);--gp5-shine:var(--gp-shine);
  position:relative;display:grid;grid-template-columns:minmax(0,1fr);width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;
  border-radius:14px;color:var(--gp5-ink);background:var(--gp5-bg);font-family:var(--font-sans,"Noto Sans SC","Microsoft YaHei UI",sans-serif);
}
.gp5-root.has-session-pane{grid-template-columns:236px minmax(0,1fr) clamp(440px,42vw,680px)}
.gp5-root *,.gp5-root *::before,.gp5-root *::after{box-sizing:border-box}
.gp5-root button,.gp5-root input,.gp5-root textarea,.gp5-root select{font:inherit}
.gp5-root button{cursor:pointer}
.gp5-root button:disabled{cursor:not-allowed}
.gp5-root button:focus-visible,.gp5-root input:focus-visible,.gp5-root textarea:focus-visible,.gp5-root select:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:2px}
.gp5-shell{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.gp5-issue-rail{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border-right:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 86%,var(--gp5-bg))}
.gp5-rail-head{display:flex;align-items:center;gap:9px;padding:13px 12px 10px}
.gp5-rail-head .gp5-brand-mark{width:32px;height:32px;border-radius:9px}
.gp5-rail-head strong{display:block;color:var(--gp5-ink);font-size:13px;font-weight:700;line-height:1.2}
.gp5-rail-head span{display:block;margin-top:2px;color:var(--gp5-muted);font-size:9.5px}
.gp5-rail-new{padding:0 10px 10px}
.gp5-rail-new .gp5-btn{width:100%;justify-content:center;min-height:38px}
.gp5-rail-tools{padding:0 10px 9px}
.gp5-rail-search{position:relative;display:block;margin-bottom:7px}
.gp5-rail-search input{width:100%;height:34px;padding:0 9px 0 30px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:10.5px}
.gp5-rail-search svg{position:absolute;left:9px;top:9px;color:var(--gp5-faint);pointer-events:none}
.gp5-rail-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:3px;border:1px solid var(--gp5-line);border-radius:9px;background:var(--gp5-raised)}
.gp5-rail-filters button{min-height:27px;padding:0 3px;border:0;border-radius:6px;color:var(--gp5-muted);background:transparent;font-size:9.5px}
.gp5-rail-filters button.is-active{color:var(--gp5-ink);background:var(--gp-selected-fill);box-shadow:inset 0 0 0 1px var(--gp-selected-border);font-weight:650}
.gp5-rail-list{min-height:0;flex:1;overflow:auto;padding:0 7px 10px;scrollbar-width:thin}
.gp5-rail-section{display:flex;align-items:center;justify-content:space-between;padding:7px 5px 6px;color:var(--gp5-faint);font-size:9px;font-weight:650;letter-spacing:.06em}
.gp5-rail-rowwrap{position:relative}
.gp5-rail-row{display:grid;grid-template-columns:7px minmax(0,1fr);align-items:start;gap:8px;width:100%;min-width:0;padding:9px 28px 9px 8px;border:1px solid transparent;border-radius:10px;color:inherit;text-align:left;background:transparent}
.gp5-rail-row:hover{border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-rail-row.is-active{border-color:color-mix(in srgb,var(--gp5-brand) 38%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-brand) 8%,var(--gp5-panel))}
.gp5-rail-dot{width:7px;height:7px;margin-top:5px;border-radius:50%;background:var(--gp5-faint)}
.gp5-rail-dot.is-running{background:var(--gp5-info);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 14%,transparent)}
.gp5-rail-dot.is-completed{background:var(--gp5-ok)}.gp5-rail-dot.is-failed{background:var(--gp5-danger)}.gp5-rail-dot.is-warn{background:var(--gp5-warn)}
.gp5-rail-row strong{display:block;overflow:hidden;color:var(--gp5-ink);font-size:11px;font-weight:640;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp5-rail-row small{display:block;margin-top:2px;overflow:hidden;color:var(--gp5-muted);font-size:9px;line-height:1.4;text-overflow:ellipsis;white-space:nowrap}
.gp5-rail-del{position:absolute;right:5px;top:7px;display:grid;place-items:center;width:23px;height:23px;padding:0;border:1px solid transparent;border-radius:7px;color:var(--gp5-faint);background:transparent;opacity:0}
.gp5-rail-rowwrap:hover .gp5-rail-del,.gp5-rail-del:focus-visible{opacity:1}
.gp5-rail-del:hover{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 28%,var(--gp5-line))}
.gp5-rail-empty{padding:24px 10px;color:var(--gp5-muted);text-align:center;font-size:10.5px;line-height:1.65}
.gp5-rail-foot{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:10px 11px 12px;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:9px}
.gp5-rail-foot .gp-medal{width:20px;height:20px;font-size:8px}
.gp5-rail-foot .is-off{opacity:.42}
.gp5-topbar{display:flex;align-items:center;gap:10px;min-height:56px;padding:9px 18px;border-bottom:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 88%,transparent)}
.gp5-brand{display:flex;align-items:center;gap:10px;min-width:0}
.gp5-brand-mark{display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-brand);background:var(--gp5-raised)}
.gp5-brand strong{display:block;color:var(--gp5-ink);font-size:14px;font-weight:690;line-height:1.2}
.gp5-brand span{display:block;margin-top:2px;color:var(--gp5-muted);font-size:10px}
.gp5-topbar-space{flex:1}
.gp5-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:11.5px;font-weight:600;white-space:nowrap}
.gp5-btn:hover:not(:disabled){border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-btn.is-primary{border-color:var(--gp5-brand);color:var(--gp-ink-inverse);background:var(--gp5-brand)}
.gp5-btn.is-primary:hover:not(:disabled){filter:brightness(1.07);background:var(--gp5-brand)}
.gp5-btn.is-quiet{border-color:transparent;background:transparent;color:var(--gp5-muted)}
.gp5-btn.is-danger{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 34%,var(--gp5-line))}
.gp5-btn:disabled{opacity:.46}
.gp5-home{min-height:0;flex:1;overflow:auto;padding:28px clamp(18px,4vw,54px) 44px}
.gp5-home-inner{max-width:1160px;margin:0 auto}
.gp5-launcher-inner{max-width:920px}
.gp5-launch-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:24px;padding:24px;border:1px solid var(--gp5-line);border-radius:16px;background:var(--gp5-panel)}
.gp5-launch-copy{min-width:0}
.gp5-launch-label{display:inline-flex;padding:3px 8px;border:1px solid color-mix(in srgb,var(--gp5-brand) 30%,var(--gp5-line));border-radius:6px;color:var(--gp5-brand);background:var(--gp5-raised);font-size:10px;font-weight:650}
.gp5-launch-card h1{margin:12px 0 0;color:var(--gp5-ink);font-size:25px;font-weight:710;letter-spacing:-.025em;line-height:1.25}
.gp5-launch-card p{max-width:600px;margin:8px 0 0;color:var(--gp5-muted);font-size:12.5px;line-height:1.75}
.gp5-launch-panel{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-top:12px;padding:14px 16px;border:1px solid var(--gp5-line);border-radius:14px;background:color-mix(in srgb,var(--gp5-panel) 72%,var(--gp5-bg))}
.gp5-launch-stats{display:flex;align-items:center;gap:22px}
.gp5-launch-stats div{display:flex;flex-direction:column;gap:2px}
.gp5-launch-stats strong{color:var(--gp5-ink);font-size:18px;font-weight:680;font-variant-numeric:tabular-nums}
.gp5-launch-stats span{color:var(--gp5-faint);font-size:10px}
.gp5-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.gp5-lobby{position:relative;padding:0;background:radial-gradient(ellipse 72% 48% at 50% -8%,color-mix(in srgb,var(--gp5-brand) 10%,transparent) 0,transparent 74%)}
.gp5-lobby-inner{width:min(100%,920px);margin:0 auto;padding:clamp(58px,10vh,118px) clamp(20px,5vw,56px) 56px}
.gp5-lobby-refresh{position:absolute;right:clamp(14px,2.4vw,30px);top:16px;display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 10px;border:1px solid transparent;border-radius:10px;color:var(--gp5-muted);background:transparent;font-size:10.5px;transition:color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),border-color 160ms var(--gp-ease)}
.gp5-lobby-refresh:hover{color:var(--gp5-ink);border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-lobby-head{display:flex;flex-direction:column;align-items:center;text-align:center}
.gp5-lobby-kicker{display:inline-flex;align-items:center;gap:10px;color:var(--gp5-muted);font-size:11.5px;font-weight:650;letter-spacing:.18em}
.gp5-lobby-kicker>span{display:grid;place-items:center;width:34px;height:34px;border:1px solid color-mix(in srgb,var(--gp5-brand) 32%,var(--gp5-line));border-radius:11px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 7%,var(--gp5-panel));letter-spacing:0}
.gp5-lobby-head h1{margin:26px 0 0;color:var(--gp5-ink);font-size:clamp(38px,5vw,58px);font-weight:720;line-height:1.14;letter-spacing:-.025em;text-wrap:balance}
.gp5-lobby-head h1 span{display:block;color:var(--gp5-brand);font-weight:650}
.gp5-lobby-head p{max-width:690px;margin:20px 0 0;color:var(--gp5-muted);font-size:14px;line-height:1.9;letter-spacing:.005em;text-wrap:pretty}
.gp5-invoke{position:relative;margin-top:38px;overflow:hidden;border:1px solid color-mix(in srgb,var(--gp5-brand) 18%,var(--gp5-line));border-radius:24px;background:var(--gp5-panel);box-shadow:0 28px 72px -50px color-mix(in srgb,var(--gp5-ink) 58%,transparent),inset 0 1px 0 var(--gp5-shine);transition:border-color 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease)}
.gp5-invoke:focus-within{border-color:color-mix(in srgb,var(--gp5-brand) 52%,var(--gp5-line));box-shadow:0 28px 72px -48px color-mix(in srgb,var(--gp5-brand) 34%,transparent),0 0 0 4px color-mix(in srgb,var(--gp5-brand) 8%,transparent),inset 0 1px 0 var(--gp5-shine)}
.gp5-invoke textarea{display:block;width:100%;min-height:158px;max-height:360px;padding:24px 26px 10px;border:0;border-radius:24px 24px 0 0;outline:none;resize:none;color:var(--gp5-ink);background:transparent;font-size:17px;line-height:1.82;letter-spacing:.005em;scrollbar-width:thin}
.gp5-invoke textarea::placeholder{color:var(--gp5-faint);opacity:1}
.gp5-invoke-bar{display:flex;align-items:center;gap:12px;padding:8px 14px 14px 16px}
.gp5-invoke-summary{min-width:0;display:flex;align-items:center;gap:9px;min-height:46px;padding:4px 10px 4px 5px;border:1px solid transparent;border-radius:13px;color:var(--gp5-ink);text-align:left;background:transparent;transition:border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease)}
.gp5-invoke-summary:hover,.gp5-invoke-summary[aria-expanded="true"]{border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-invoke-summary-mark{display:grid;place-items:center;width:36px;height:36px;flex:none;border-radius:10px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 9%,var(--gp5-raised))}
.gp5-invoke-summary-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.gp5-invoke-summary-copy b{font-size:11.5px;font-weight:680;line-height:1.25}
.gp5-invoke-summary-copy small{max-width:250px;overflow:hidden;color:var(--gp5-muted);font-size:9.5px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap}
.gp5-invoke-summary-action{margin-left:2px;color:var(--gp5-brand);font-size:10px;font-weight:660;white-space:nowrap}
.gp5-invoke-keys{display:inline-flex;align-items:center;gap:5px;margin-left:auto;color:var(--gp5-faint);font-size:9.5px;white-space:nowrap}
.gp5-invoke-keys kbd{display:inline-flex;align-items:center;min-height:22px;padding:0 6px;border:1px solid var(--gp5-line);border-radius:6px;color:var(--gp5-muted);background:var(--gp5-raised);font:inherit;font-size:9px;box-shadow:0 1px 0 var(--gp5-line)}
.gp5-invoke-keys span+span{margin-left:5px}
.gp5-invoke-start{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:116px;min-height:46px;padding:0 19px;border:1px solid var(--gp5-brand);border-radius:13px;color:var(--gp-ink-inverse);background:var(--gp5-brand);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gp-ink-inverse) 18%,transparent),0 10px 24px -18px var(--gp5-brand);font-size:12.5px;font-weight:680;white-space:nowrap;transition:transform 160ms var(--gp-ease),filter 160ms var(--gp-ease),box-shadow 160ms var(--gp-ease)}
.gp5-invoke-start:hover:not(:disabled){filter:brightness(1.06);transform:translateY(-1px);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gp-ink-inverse) 18%,transparent),0 14px 28px -18px var(--gp5-brand)}
.gp5-invoke-start:active:not(:disabled){transform:translateY(0) scale(.985)}
.gp5-invoke-start:disabled{opacity:.42}
.gp5-invoke-spinner{width:13px;height:13px;border:1.5px solid color-mix(in srgb,var(--gp-ink-inverse) 36%,transparent);border-top-color:var(--gp-ink-inverse);border-radius:50%;animation:gp5-lobby-spin .8s linear infinite}
.gp5-invoke-settings{padding:22px 24px 20px;border-top:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 90%,var(--gp5-bg));animation:gp5-lobby-settings-in 180ms var(--gp-ease) both}
.gp5-setup-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:18px 20px}
.gp5-setup-field{min-width:0;display:flex;flex-direction:column;gap:8px}
.gp5-setup-field>span{display:flex;align-items:center;gap:7px;color:var(--gp5-muted);font-size:10.5px;font-weight:650;letter-spacing:.035em}
.gp5-setup-field>span small{color:var(--gp5-faint);font-size:9.5px;font-weight:520;letter-spacing:0}
.gp5-setup-field select{width:100%;height:44px;padding:0 12px;border:1px solid var(--gp5-line);border-radius:12px;outline:none;color:var(--gp5-ink);background:var(--gp5-raised);font-size:11.5px}
.gp5-setup-field select:focus{border-color:var(--gp5-brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-brand) 10%,transparent)}
.gp5-setup-seats{grid-column:1/-1}
.gp5-path-picker{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;min-height:44px;padding:4px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-raised)}
.gp5-path-picker button{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:1px;min-width:0;padding:5px 10px;border:1px solid transparent;border-radius:9px;color:var(--gp5-muted);background:transparent;text-align:left}
.gp5-path-picker button:hover{color:var(--gp5-ink)}
.gp5-path-picker button.is-selected{border-color:color-mix(in srgb,var(--gp5-brand) 34%,var(--gp5-line));color:var(--gp5-ink);background:var(--gp5-panel);box-shadow:0 1px 0 var(--gp5-shine)}
.gp5-path-picker b{font-size:11px;font-weight:680;white-space:nowrap}
.gp5-path-picker small{overflow:hidden;color:var(--gp5-faint);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-setup-seat-list{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.gp5-setup-seat{min-width:0;display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 8px;border:1px solid var(--gp5-line);border-radius:12px;color:var(--gp5-muted);background:var(--gp5-raised);text-align:left;transition:border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),opacity 160ms var(--gp-ease)}
.gp5-setup-seat:hover:not(:disabled){border-color:var(--gp5-strong);color:var(--gp5-ink)}
.gp5-setup-seat.is-selected{border-color:color-mix(in srgb,var(--gp5-brand) 48%,var(--gp5-line));color:var(--gp5-ink);background:color-mix(in srgb,var(--gp5-brand) 7%,var(--gp5-panel))}
.gp5-setup-seat:disabled{opacity:.42}
.gp5-setup-seat>.gp-medal{flex:none}
.gp5-setup-seat>span{min-width:0;display:flex;flex-direction:column;gap:2px}
.gp5-setup-seat b,.gp5-setup-seat small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp5-setup-seat b{font-size:10.5px;font-weight:680}
.gp5-setup-seat small{color:var(--gp5-faint);font-size:8.5px}
.gp5-setup-seat>i{position:relative;width:16px;height:16px;flex:none;margin-left:auto;border:1px solid var(--gp5-strong);border-radius:50%;background:var(--gp5-panel)}
.gp5-setup-seat.is-selected>i{border-color:var(--gp5-brand);background:var(--gp5-brand)}
.gp5-setup-seat.is-selected>i::after{content:"";position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid var(--gp-ink-inverse);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.gp5-setup-note{display:flex;align-items:center;gap:10px;margin-top:16px;padding-top:14px;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:10px;line-height:1.65}
.gp5-setup-note>.gp5-seat-dock-chair{display:inline-flex;align-items:center;min-height:26px;flex:none;padding:0 8px;border-radius:7px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:9.5px;font-weight:680;white-space:nowrap}
.gp5-lobby-error{margin:0 18px 16px;padding:10px 12px;border:1px solid color-mix(in srgb,var(--gp5-danger) 35%,var(--gp5-line));border-radius:10px;color:var(--gp5-danger);background:color-mix(in srgb,var(--gp5-danger) 5%,transparent);font-size:10.5px;line-height:1.55}
.gp5-lobby-foot{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:18px 6px 0;color:var(--gp5-faint);font-size:10px;line-height:1.5}
.gp5-lobby-presence{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
.gp5-lobby-presence i{width:6px;height:6px;border-radius:50%;background:var(--gp5-faint)}
.gp5-lobby-presence i.is-online{background:var(--gp5-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-ok) 12%,transparent)}
.gp5-lobby-foot-links{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:15px}
.gp5-lobby-recent{min-width:0;display:inline-flex;align-items:center;gap:6px;max-width:min(48vw,360px);min-height:28px;padding:0 2px;border:0;color:var(--gp5-faint);background:transparent;font-size:10px}
.gp5-lobby-recent:hover{color:var(--gp5-ink)}
.gp5-lobby-recent span{flex:none;color:var(--gp5-muted)}
.gp5-lobby-recent b{overflow:hidden;font-weight:560;text-overflow:ellipsis;white-space:nowrap}
.gp5-legacy-toggle{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:0 2px;border:0;color:var(--gp5-muted);background:transparent;font-size:10px}
.gp5-legacy-toggle:hover{color:var(--gp5-ink)}
.gp5-legacy-toggle span{display:inline-grid;place-items:center;min-width:19px;height:19px;padding:0 5px;border:1px solid var(--gp5-line);border-radius:999px;color:var(--gp5-muted);background:var(--gp5-panel);font-size:8.5px;font-variant-numeric:tabular-nums}
.gp5-lobby-foot-note{text-align:right}
.gp5-lobby .gp5-unbound{margin-top:10px}
.gp5-unbound-list[hidden]{display:none}
@keyframes gp5-lobby-settings-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}
@keyframes gp5-lobby-spin{to{transform:rotate(360deg)}}
.gp5-workspace-hint{margin:12px 2px 0;color:var(--gp5-muted);font-size:11.5px;line-height:1.65}
.gp5-unbound,.gp5-recent{margin-top:24px}
.gp5-unbound>header,.gp5-recent>header{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:10px}
.gp5-unbound h2,.gp5-recent h2{margin:0;color:var(--gp5-ink);font-size:14px;font-weight:680}
.gp5-unbound header p,.gp5-recent header p{margin:0;color:var(--gp5-faint);font-size:10.5px}
.gp5-unbound-list{display:grid;gap:8px}
.gp5-unbound-row{position:relative;display:flex;align-items:stretch;border:1px solid var(--gp5-line);border-radius:12px;background:var(--gp5-panel);transition:border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease)}
.gp5-unbound-row:hover{border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-unbound-main{min-width:0;flex:1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:12px;padding:12px 44px 12px 14px;border:0;border-radius:12px;color:inherit;text-align:left;background:transparent}
.gp5-unbound-main strong{overflow:hidden;color:var(--gp5-ink);font-size:12px;font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.gp5-unbound-main>span:last-child{color:var(--gp5-muted);font-size:10px;white-space:nowrap}
.gp5-unbound-row .gp5-card-del{right:8px;top:50%;transform:translateY(-50%)}
.gp5-unbound-row:hover .gp5-card-del,.gp5-unbound-row .gp5-card-del:focus-visible{opacity:1}
.gp5-home-hero{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:22px}
.gp5-home-hero h1{margin:0;color:var(--gp5-ink);font-size:28px;font-weight:720;letter-spacing:-.025em}
.gp5-home-hero p{max-width:680px;margin:7px 0 0;color:var(--gp5-muted);font-size:12.5px;line-height:1.7}
.gp5-home-tools{display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap}
.gp5-search{position:relative;flex:1;min-width:220px;max-width:420px}
.gp5-search input{width:100%;height:38px;padding:0 11px 0 34px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-ink);background:var(--gp5-panel);font-size:12px}
.gp5-search svg{position:absolute;left:11px;top:11px;color:var(--gp5-faint);pointer-events:none}
.gp5-home-filter{display:flex;gap:4px;padding:3px;border:1px solid var(--gp5-line);border-radius:10px;background:var(--gp5-panel)}
.gp5-home-filter button{min-height:30px;padding:0 10px;border:0;border-radius:7px;color:var(--gp5-muted);background:transparent;font-size:10.5px}
.gp5-home-filter button.is-active{color:var(--gp5-ink);background:var(--gp-selected-fill);box-shadow:inset 0 0 0 1px var(--gp-selected-border)}
.gp5-roster-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto;color:var(--gp5-muted);font-size:10.5px}
.gp5-roster-seat{display:inline-flex;align-items:center;gap:5px;padding:4px 7px 4px 4px;border:1px solid var(--gp5-line);border-radius:999px;background:var(--gp5-panel)}
.gp5-roster-seat.is-off{opacity:.55}
.gp5-roster-seat i{width:6px;height:6px;border-radius:50%;background:var(--gp5-ok)}
.gp5-roster-seat.is-off i{background:var(--gp5-faint)}
.gp5-issue-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.gp5-issue-card{position:relative;display:flex;flex-direction:column;min-width:0;min-height:170px;padding:16px;border:1px solid var(--gp5-line);border-radius:15px;color:inherit;text-align:left;background:var(--gp5-panel);transition:border-color 180ms var(--gp-ease),transform 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease)}
.gp5-issue-card:hover{border-color:var(--gp5-strong);transform:translateY(-1px);box-shadow:0 10px 26px var(--gp-shadow)}
.gp5-issue-card-top{display:flex;align-items:center;gap:8px;margin-bottom:9px}
.gp5-status{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border:1px solid var(--gp5-line);border-radius:999px;color:var(--gp5-muted);background:var(--gp5-raised);font-size:9.5px;font-weight:650;white-space:nowrap}
.gp5-status i{width:6px;height:6px;border-radius:50%;background:currentColor}
.gp5-status.is-running{color:var(--gp5-info)};.gp5-status.is-completed{color:var(--gp5-ok)};.gp5-status.is-failed{color:var(--gp5-danger)};.gp5-status.is-warn{color:var(--gp5-warn)}
.gp5-issue-card h3{margin:0;color:var(--gp5-ink);font-size:15px;font-weight:680;line-height:1.45}
.gp5-card-main{all:unset;display:block;width:100%;height:100%;cursor:pointer}
.gp5-issue-card p{display:-webkit-box;margin:6px 0 12px;overflow:hidden;color:var(--gp5-muted);font-size:11px;line-height:1.65;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.gp5-card-topology{display:flex;align-items:center;gap:5px;margin-top:auto;padding-top:11px;border-top:1px solid var(--gp5-line)}
.gp5-card-topology .gp-medal{width:22px;height:22px;font-size:8px}
.gp5-card-topology i{width:14px;height:1px;background:var(--gp5-line-strong)}
.gp5-card-meta{display:flex;gap:10px;margin-top:9px;color:var(--gp5-faint);font-size:9.5px;font-variant-numeric:tabular-nums}
.gp5-card-del{position:absolute;right:10px;top:10px;display:grid;place-items:center;width:28px;height:28px;padding:0;border:1px solid transparent;border-radius:8px;color:var(--gp5-faint);background:transparent;opacity:0}
.gp5-issue-card:hover .gp5-card-del,.gp5-card-del:focus-visible{opacity:1}
.gp5-card-del:hover{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 30%,var(--gp5-line))}
.gp5-empty{display:grid;place-items:center;min-height:280px;border:1px dashed var(--gp5-strong);border-radius:16px;color:var(--gp5-muted);text-align:center}
.gp5-empty h3{margin:0;color:var(--gp5-ink);font-size:15px}
.gp5-empty p{max-width:420px;margin:7px 0 15px;font-size:11.5px;line-height:1.7}
.gp5-compose{min-height:0;flex:1;overflow:auto;padding:26px clamp(18px,4vw,48px) 40px}
.gp5-compose-inner{max-width:1040px;margin:0 auto}
.gp5-compose-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:18px}
.gp5-compose-head h1{margin:0;font-size:24px;font-weight:720;letter-spacing:-.02em}
.gp5-compose-head p{margin:6px 0 0;color:var(--gp5-muted);font-size:11.5px;line-height:1.65}
.gp5-compose-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(300px,.85fr);gap:14px;align-items:start}
.gp5-paper{padding:17px;border:1px solid var(--gp5-line);border-radius:15px;background:var(--gp5-panel)}
.gp5-paper h3{margin:0 0 13px;color:var(--gp5-ink);font-size:12.5px;font-weight:680}
.gp5-field{display:block;margin-bottom:13px}
.gp5-field>span{display:block;margin-bottom:5px;color:var(--gp5-muted);font-size:10.5px;font-weight:620}
.gp5-field input,.gp5-field textarea,.gp5-field select{width:100%;padding:9px 10px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:12px;line-height:1.55}
.gp5-field textarea{resize:vertical;min-height:82px}
 .gp5-field small{display:block;margin-top:4px;color:var(--gp5-faint);font-size:9.5px;line-height:1.5}
 .gp5-static{margin-top:2px;font-size:12px;font-weight:650;line-height:1.5;color:var(--gp5-ink)}
.gp5-seat-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp5-seat-option{display:flex;align-items:center;gap:8px;min-width:0;padding:8px;border:1px solid var(--gp5-line);border-radius:10px;background:var(--gp5-raised);text-align:left}
.gp5-seat-option.is-on{border-color:color-mix(in srgb,var(--gp5-brand) 55%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-brand) 7%,var(--gp5-panel))}
.gp5-seat-option.is-off{opacity:.5}
.gp5-seat-option b{display:block;font-size:11px;font-weight:650}.gp5-seat-option small{display:block;margin-top:1px;color:var(--gp5-muted);font-size:9px}
.gp5-config-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.gp5-toggle{display:flex;align-items:flex-start;gap:8px;padding:8px 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.5}
.gp5-toggle b{display:block;color:var(--gp5-ink);font-size:11px}.gp5-toggle small{display:block;margin-top:2px}
.gp5-compose-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:14px;padding:12px 2px 0;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:10.5px}
.gp5-issue-shell{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.gp5-issue-head{display:flex;align-items:center;gap:10px;min-height:62px;padding:9px 16px;border-bottom:1px solid var(--gp5-line);background:var(--gp5-panel)}
.gp5-back{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:0 9px 0 6px;border:1px solid transparent;border-radius:9px;color:var(--gp5-muted);background:transparent;font-size:11px}
.gp5-back:hover{color:var(--gp5-ink);border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-issue-title{min-width:0;flex:1;display:flex;align-items:center;gap:9px}
.gp5-issue-title h1{margin:0;overflow:hidden;color:var(--gp5-ink);font-size:15px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}
.gp5-issue-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp5-canvas{min-height:0;flex:1;overflow:auto;padding:18px clamp(14px,2vw,26px) 16px}
.gp5-canvas-inner{max-width:1160px;margin:0 auto}
.gp5-canvas-intro{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:12px}
.gp5-canvas-intro h2{margin:0;color:var(--gp5-ink);font-size:15px;font-weight:680}
.gp5-canvas-intro p{max-width:720px;margin:4px 0 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.6}
.gp5-canvas-meta{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp5-chip{display:inline-flex;align-items:center;gap:4px;min-height:24px;padding:0 8px;border:1px solid var(--gp5-line);border-radius:999px;color:var(--gp5-muted);background:var(--gp5-raised);font-size:9.5px;white-space:nowrap}
.gp5-flow-card{overflow:hidden;border:1px solid var(--gp5-line);border-radius:17px;background:color-mix(in srgb,var(--gp5-panel) 84%,var(--gp5-bg));box-shadow:0 1px 0 var(--gp5-shine)}
.gp5-flow{padding:25px 22px;background-image:radial-gradient(circle,color-mix(in srgb,var(--gp5-ink) 9%,transparent) 1px,transparent 1px);background-size:22px 22px}
.gp5-flow-grid{display:grid;grid-template-columns:minmax(140px,.72fr) minmax(260px,1.7fr) minmax(150px,.8fr);gap:28px;align-items:center}
.gp5-flow-source,.gp5-flow-result{position:relative;min-width:0;padding:13px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-panel);box-shadow:0 6px 18px var(--gp-shadow)}
.gp5-flow-source{border-left:3px solid var(--gp5-brand)}
.gp5-flow-result{border-right:3px solid var(--gp5-ok)}
.gp5-flow-source small,.gp5-flow-result small{display:block;color:var(--gp5-muted);font-size:9px;font-weight:650;letter-spacing:.06em;text-transform:uppercase}
.gp5-flow-source b,.gp5-flow-result b{display:block;margin-top:4px;overflow:hidden;color:var(--gp5-ink);font-size:12px;font-weight:660;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp5-flow-source p,.gp5-flow-result p{margin:5px 0 0;color:var(--gp5-muted);font-size:9.5px;line-height:1.55}
.gp5-flow-source::after,.gp5-flow-result::before{content:'';position:absolute;top:50%;width:29px;height:1px;background:var(--gp5-strong)}
.gp5-flow-source::after{right:-29px}.gp5-flow-result::before{left:-29px}
.gp5-lanes{display:flex;flex-direction:column;gap:10px;min-width:0}
.gp5-lane{position:relative;min-width:0}
.gp5-lane::before,.gp5-lane::after{content:'';position:absolute;top:50%;width:29px;height:1px;background:var(--gp5-strong)}
.gp5-lane::before{left:-29px}.gp5-lane::after{right:-29px}
.gp5-lane.is-live::before,.gp5-lane.is-live::after{height:2px;background:linear-gradient(90deg,transparent,var(--gp5-info),transparent);background-size:200% 100%;animation:gp5-flow-edge 1.2s linear infinite}
.gp5-agent-node{position:relative;display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:9px;width:100%;min-width:0;min-height:64px;padding:9px 10px;border:1px solid var(--gp5-line);border-radius:12px;color:inherit;text-align:left;background:var(--gp5-panel);box-shadow:0 3px 10px color-mix(in srgb,var(--gp5-shadow) 45%,transparent);transition:border-color 180ms var(--gp-ease),transform 180ms var(--gp-ease),background 180ms var(--gp-ease)}
.gp5-agent-node:hover{border-color:var(--gp5-strong);transform:translateY(-1px);background:var(--gp-hover)}
.gp5-agent-node.is-live{border-color:color-mix(in srgb,var(--gp5-info) 58%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-info) 6%,var(--gp5-panel));box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 8%,transparent),0 8px 20px var(--gp-shadow)}
.gp5-agent-node.is-live::before{content:'';position:absolute;left:-4px;top:16px;bottom:16px;width:3px;border-radius:3px;background:var(--gp5-info);box-shadow:0 0 10px color-mix(in srgb,var(--gp5-info) 55%,transparent)}
.gp5-agent-node.is-dissent{border-color:color-mix(in srgb,var(--gp5-warn) 42%,var(--gp5-line))}
.gp5-agent-node.is-off{opacity:.55}
.gp5-node-copy{min-width:0}
.gp5-node-copy strong{display:block;overflow:hidden;color:var(--gp5-ink);font-size:12px;font-weight:680;text-overflow:ellipsis;white-space:nowrap}
.gp5-node-copy span{display:block;margin-top:2px;overflow:hidden;color:var(--gp5-muted);font-size:9.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-node-copy small{display:block;margin-top:3px;overflow:hidden;color:var(--gp5-faint);font-size:9px;text-overflow:ellipsis;white-space:nowrap}
.gp5-node-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.gp5-node-side time{color:var(--gp5-faint);font-size:9px;font-variant-numeric:tabular-nums}
.gp5-node-open{color:var(--gp5-muted);font-size:9px}
.gp5-flow-result.is-ready{border-right-color:var(--gp5-ok)}.gp5-flow-result.is-live{border-right-color:var(--gp5-info);background:color-mix(in srgb,var(--gp5-info) 5%,var(--gp5-panel))}.gp5-flow-result.is-verdict{border-right-color:var(--gp5-warn)}
.gp5-round-dock{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;margin-top:11px;padding:10px 12px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-panel)}
.gp5-rounds{display:flex;align-items:center;gap:4px;min-width:0;overflow:auto;padding-bottom:1px}
.gp5-rounds-label{padding:0 7px 0 2px;color:var(--gp5-muted);font-size:9.5px;font-weight:650;white-space:nowrap}
.gp5-round{display:inline-flex;align-items:center;gap:4px;min-width:34px;min-height:30px;justify-content:center;padding:0 8px;border:1px solid transparent;border-radius:8px;color:var(--gp5-faint);background:transparent;font-size:10px;font-variant-numeric:tabular-nums}
.gp5-round.is-done{color:var(--gp5-muted)}.gp5-round.is-current{color:var(--gp5-info);border-color:color-mix(in srgb,var(--gp5-info) 30%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-info) 8%,transparent)}
.gp5-round.is-selected{box-shadow:inset 0 0 0 1px var(--gp-selected-border);color:var(--gp5-ink);background:var(--gp-selected-fill)}
.gp5-round-summary{color:var(--gp5-muted);font-size:9.5px;white-space:nowrap}
.gp5-arguments{margin-top:12px;padding:14px;border:1px solid var(--gp5-line);border-radius:14px;background:var(--gp5-panel)}
.gp5-arguments-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:10px}
.gp5-arguments-head h2{margin:0;color:var(--gp5-ink);font-size:13.5px;font-weight:690}
.gp5-arguments-head p{max-width:680px;margin:4px 0 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.6}
.gp5-argument-list{display:grid;gap:10px}
.gp5-argument-card{border:1px solid var(--gp5-line);border-radius:12px;background:color-mix(in srgb,var(--gp5-raised) 72%,var(--gp5-panel));overflow:hidden}
.gp5-argument-card>header{display:flex;align-items:center;gap:8px;padding:9px 11px;border-bottom:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 78%,transparent)}
.gp5-argument-card>header>div{min-width:0;display:flex;align-items:baseline;gap:7px}
.gp5-argument-card>header strong{color:var(--gp5-ink);font-size:11.5px;font-weight:670}
.gp5-argument-card>header span{color:var(--gp5-muted);font-size:10px}
.gp5-argument-card>header code{margin-left:auto;color:var(--gp5-faint);font-family:var(--font-mono,"Cascadia Code",Consolas,monospace);font-size:9px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp5-argument-card>header time{color:var(--gp5-faint);font-size:9.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
.gp5-argument-body{padding:11px 13px;color:var(--gp5-ink);font-size:12px;line-height:1.72;overflow-wrap:anywhere}
.gp5-argument-body> :first-child{margin-top:0}.gp5-argument-body> :last-child{margin-bottom:0}
.gp5-argument-body pre,.gp5-argument-body table{max-width:100%;overflow:auto}
.gp5-argument-card>footer{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 10px}
.gp5-arguments-empty{padding:18px 10px;color:var(--gp5-muted);text-align:center;font-size:11px}
.gp5-control{margin-top:11px;padding:12px 13px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-panel)}
.gp5-control.is-warn{border-color:color-mix(in srgb,var(--gp5-warn) 42%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-warn) 5%,var(--gp5-panel))}
.gp5-control.is-good{border-color:color-mix(in srgb,var(--gp5-ok) 36%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-ok) 4%,var(--gp5-panel))}
.gp5-control-head{display:flex;align-items:center;gap:8px;color:var(--gp5-muted);font-size:10px}
.gp5-control-head b{color:var(--gp5-ink);font-size:11.5px}
.gp5-control p{margin:5px 0 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.6}
.gp5-control-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:9px}
.gp5-control textarea{width:100%;min-height:52px;resize:vertical;padding:8px 9px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:11.5px;line-height:1.5}
.gp5-verdict-band{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:start;margin-top:11px;padding:14px;border:1px solid color-mix(in srgb,var(--gp5-ok) 34%,var(--gp5-line));border-radius:13px;background:color-mix(in srgb,var(--gp5-ok) 4%,var(--gp5-panel))}
.gp5-verdict-band h3{margin:0 0 5px;color:var(--gp5-ink);font-size:12.5px;font-weight:680}
.gp5-verdict-band p{margin:0;color:var(--gp5-muted);font-size:11px;line-height:1.65}
.gp5-verdict-facts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp5-error-strip{margin:8px 16px 0;padding:8px 10px;border:1px solid color-mix(in srgb,var(--gp5-danger) 35%,var(--gp5-line));border-radius:9px;color:var(--gp5-danger);background:color-mix(in srgb,var(--gp5-danger) 5%,transparent);font-size:10.5px}
.gp5-signoff{display:flex;gap:7px;align-items:center;min-width:260px}
.gp5-signoff input{min-width:0;flex:1;height:34px;padding:0 9px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:10.5px}
@keyframes gp5-flow-edge{to{background-position:-200% 0}}
@media (max-width:900px){.gp5-invoke-keys{display:none}.gp5-invoke-summary{margin-right:auto}}
@media (max-width:820px){
  .gp5-setup-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-setup-seats{grid-column:auto}
  .gp5-setup-seat-list{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp5-setup-note{align-items:flex-start;flex-direction:column;gap:8px}
}
@media (max-width:1100px){.gp5-root.has-session-pane{grid-template-columns:minmax(0,1fr)}.gp5-root.has-session-pane>.gp5-issue-rail,.gp5-root.has-session-pane>.gp5-shell{display:none}.gp5-root.has-session-pane>.gp-agent-pane{width:100%;position:static}}
@media (max-width:760px){
  .gp5-root,.gp5-root.has-session-pane{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
  .gp5-issue-rail{max-height:196px;border-right:0;border-bottom:1px solid var(--gp5-line)}
  .gp5-rail-head{padding-top:9px}.gp5-rail-new{padding-bottom:7px}.gp5-rail-list{max-height:92px}.gp5-rail-foot{display:none}
  .gp5-home-hero,.gp5-compose-head,.gp5-canvas-intro{flex-direction:column;align-items:flex-start}
  .gp5-launch-card{grid-template-columns:minmax(0,1fr)}
  .gp5-launch-panel,.gp5-unbound>header,.gp5-recent>header{align-items:flex-start;flex-direction:column}
  .gp5-unbound-main{grid-template-columns:minmax(0,1fr)}
  .gp5-unbound-main>span:last-child{white-space:normal}
  .gp5-issue-grid,.gp5-compose-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-flow{padding:16px 12px;overflow:auto}
  .gp5-flow-grid{min-width:660px}
  .gp5-round-dock,.gp5-verdict-band{grid-template-columns:minmax(0,1fr)}
  .gp5-arguments-head{flex-direction:column}
  .gp5-argument-card>header{flex-wrap:wrap}
  .gp5-argument-card>header code{order:4;flex-basis:100%;margin-left:0}
  .gp5-issue-actions{justify-content:flex-start}
  .gp5-issue-head{align-items:flex-start;flex-wrap:wrap}
  .gp5-roster-line{margin-left:0}
  .gp5-lobby-inner{padding:52px 16px 38px}
  .gp5-lobby-refresh{right:10px;top:10px}.gp5-lobby-refresh span{display:none}
  .gp5-lobby-head h1{margin-top:22px;font-size:clamp(34px,9vw,46px)}
  .gp5-lobby-head p{margin-top:16px;font-size:13px;line-height:1.8}
  .gp5-invoke{margin-top:30px;border-radius:20px}
  .gp5-invoke textarea{min-height:150px;padding:20px 18px 8px;border-radius:20px 20px 0 0;font-size:16px;line-height:1.72}
  .gp5-invoke-bar{flex-wrap:wrap;align-items:stretch;gap:8px;padding:6px 12px 12px}
  .gp5-invoke-summary{flex:1 1 100%;padding-left:3px}
  .gp5-invoke-start{width:100%}
  .gp5-invoke-settings{padding:18px 14px 16px}
  .gp5-lobby-foot{align-items:flex-start;flex-wrap:wrap;margin-top:14px}
  .gp5-lobby-foot-links{width:100%;justify-content:space-between}
  .gp5-lobby-recent{max-width:72vw}
  .gp5-lobby-foot-note{text-align:left}
}
@media (max-width:520px){.gp5-setup-seat-list{grid-template-columns:minmax(0,1fr)}.gp5-invoke-summary-copy small{max-width:190px}.gp5-path-picker button{padding-inline:7px}}
@media (prefers-reduced-motion:reduce){.gp5-root *,.gp5-root *::before,.gp5-root *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`

const V5_DESK_STYLE = `
.gp5-root{container-type:inline-size;container-name:gp5-desk}
.gp5-desk-header{min-height:66px;padding:10px clamp(16px,2.4vw,28px);background:color-mix(in srgb,var(--gp5-panel) 92%,var(--gp5-bg))}
.gp5-issue-heading{min-width:0}
.gp5-issue-heading>span{display:block;margin-bottom:2px;color:var(--gp5-brand);font-size:9px;font-weight:720;letter-spacing:.1em}
.gp5-desk-header .gp5-issue-title{align-items:flex-start;flex-direction:column;gap:2px}
.gp5-desk-header .gp5-issue-title h1{max-width:100%;font-size:15.5px;letter-spacing:-.012em}
.gp5-desk-header .gp5-issue-title .gp5-status{margin-top:0}
.gp5-desk-header .gp5-issue-actions{gap:4px;flex-wrap:nowrap}
.gp5-desk-header .gp5-btn{min-height:34px;padding-inline:11px;border-radius:10px}
.gp5-desk-canvas{padding:clamp(18px,2.2vw,30px) clamp(18px,3vw,46px) clamp(176px,19vh,228px)}
.gp5-desk-inner{width:100%;max-width:1480px}
.gp5-command-deck{position:relative;display:grid;grid-template-columns:minmax(0,1.35fr) minmax(370px,.65fr);overflow:hidden;border:1px solid color-mix(in srgb,var(--gp5-brand) 16%,var(--gp5-line));border-radius:22px;background:var(--gp5-panel);box-shadow:0 26px 64px -48px color-mix(in srgb,var(--gp5-ink) 44%,transparent),inset 0 1px 0 var(--gp5-shine)}
.gp5-brief-lead{position:relative;min-width:0;padding:clamp(24px,2.6vw,36px);background:radial-gradient(ellipse 74% 100% at 0 0,color-mix(in srgb,var(--gp5-brand) 8%,transparent) 0,transparent 72%)}
.gp5-brief-lead::before{content:"";position:absolute;left:0;top:30px;bottom:30px;width:3px;border-radius:0 3px 3px 0;background:var(--gp5-brand)}
.gp5-overline{display:flex;align-items:center;gap:8px;color:var(--gp5-muted);font-size:9.5px;font-weight:720;letter-spacing:.11em;line-height:1.3}
.gp5-overline-mark{display:inline-grid;place-items:center;width:24px;height:24px;border:1px solid color-mix(in srgb,var(--gp5-brand) 24%,var(--gp5-line));border-radius:8px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 6%,var(--gp5-panel));letter-spacing:0}
.gp5-live-dot{width:6px;height:6px;flex:none;border-radius:50%;background:var(--gp5-faint)}
.gp5-live-dot.is-live{background:var(--gp5-info);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 13%,transparent);animation:gp5-desk-pulse 1.8s ease-in-out infinite}
.gp5-brief-lead h2{max-width:760px;margin:14px 0 0;color:var(--gp5-ink);font-size:clamp(25px,2.45vw,36px);font-weight:735;line-height:1.23;letter-spacing:-.035em;text-wrap:balance}
.gp5-brief-lead>p{max-width:72ch;margin:13px 0 0;color:var(--gp5-muted);font-size:12.5px;line-height:1.78;text-wrap:pretty}
.gp5-brief-meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:18px}
.gp5-brief-meta .gp5-chip{min-height:25px;background:color-mix(in srgb,var(--gp5-raised) 72%,transparent)}
.gp5-pulse-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;margin:0;padding:1px;border-left:1px solid var(--gp5-line);background:var(--gp5-line)}
.gp5-pulse-item{min-width:0;padding:21px clamp(18px,2vw,26px);background:color-mix(in srgb,var(--gp5-panel) 91%,var(--gp5-bg))}
.gp5-pulse-item dt{color:var(--gp5-muted);font-size:9.5px;font-weight:680;letter-spacing:.05em}
.gp5-pulse-item dd{display:flex;align-items:baseline;gap:4px;margin:6px 0 0;color:var(--gp5-ink);font-variant-numeric:tabular-nums}
.gp5-pulse-item dd strong{font-size:clamp(25px,2.3vw,33px);font-weight:720;letter-spacing:-.04em;line-height:1}
.gp5-pulse-item dd span{color:var(--gp5-muted);font-size:12px;font-weight:620}
.gp5-pulse-item small{display:block;margin-top:7px;overflow:hidden;color:var(--gp5-faint);font-size:9.5px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp5-action-zone{display:grid;gap:10px;margin-top:14px}
.gp5-action-zone:empty{display:none}
.gp5-action-zone .gp5-control{margin-top:0;border-radius:16px;box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-desk-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(310px,354px);gap:18px;align-items:start;margin-top:16px}
.gp5-desk-main{min-width:0;display:flex;flex-direction:column;gap:16px}
.gp5-round-board{border-radius:20px;background:var(--gp5-panel);box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-round-board-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:21px 22px 13px}
.gp5-round-board-head h2,.gp5-arguments-head h2{margin:5px 0 0;color:var(--gp5-ink);font-size:19px;font-weight:710;letter-spacing:-.02em;line-height:1.3}
.gp5-round-board-head .gp5-chip{margin-top:1px;background:color-mix(in srgb,var(--gp5-raised) 72%,transparent)}
.gp5-round-board .gp5-round-dock{gap:14px;margin:0;padding:0 22px 16px;border:0;border-radius:0;background:transparent}
.gp5-round-board .gp5-rounds{gap:3px;padding:3px;border:1px solid var(--gp5-line);border-radius:12px;background:var(--gp5-raised)}
.gp5-round-board .gp5-rounds-label{padding-left:7px}
.gp5-round-board .gp5-round{min-height:28px;border-radius:8px}
.gp5-round-board .gp5-round:hover{color:var(--gp5-ink);background:var(--gp-hover)}
.gp5-round-board .gp5-round.is-current:not(.is-selected){color:var(--gp5-info);background:color-mix(in srgb,var(--gp5-info) 8%,var(--gp5-rail-bg,var(--gp5-panel)))}
.gp5-round-board .gp5-round-summary{max-width:42ch;overflow:hidden;text-overflow:ellipsis}
.gp5-round-board .gp5-flow{overflow:visible;padding:19px 20px 20px;border-top:1px solid var(--gp5-line);background:var(--gp5-panel);background-image:none}
.gp5-round-board .gp5-flow-grid{display:grid;grid-template-columns:minmax(168px,.58fr) minmax(0,2.1fr);gap:10px;align-items:stretch;min-width:0}
.gp5-round-board .gp5-flow-source{display:flex;flex-direction:column;justify-content:center;padding:15px 16px;border-left:3px solid var(--gp5-brand);border-radius:14px;box-shadow:none}
.gp5-round-board .gp5-flow-source::after,.gp5-round-board .gp5-flow-result::before,.gp5-round-board .gp5-lane::before,.gp5-round-board .gp5-lane::after{content:none}
.gp5-round-board .gp5-flow-source small,.gp5-round-board .gp5-flow-result small{color:var(--gp5-brand);font-size:8.5px;letter-spacing:.09em}
.gp5-round-board .gp5-flow-source b{margin-top:7px;font-size:12.5px;line-height:1.55;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gp5-round-board .gp5-flow-source p{margin-top:8px;font-size:9.5px;line-height:1.7}
.gp5-round-board .gp5-lanes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.gp5-round-board .gp5-lane{min-width:0}
.gp5-round-board .gp5-agent-node{min-height:72px;padding:10px 11px;border-radius:14px;box-shadow:none}
.gp5-round-board .gp5-agent-node:hover{transform:translateY(-1px);box-shadow:0 8px 22px -18px color-mix(in srgb,var(--gp5-ink) 48%,transparent)}
.gp5-round-board .gp5-agent-node.is-live{box-shadow:inset 3px 0 0 var(--gp5-info);background:color-mix(in srgb,var(--gp5-info) 6%,var(--gp5-panel))}
.gp5-round-board .gp5-agent-node.is-live::before{display:none}
.gp5-round-board .gp5-node-copy strong{font-size:11.5px}
.gp5-round-board .gp5-node-copy span{font-size:9px;line-height:1.45}
.gp5-round-board .gp5-node-copy small{font-size:8.5px}
.gp5-round-board .gp5-node-side{gap:3px}
.gp5-round-board .gp5-node-side .gp5-status{min-height:21px;padding:1px 6px;font-size:8.5px}
.gp5-round-board .gp5-node-open{font-size:8.5px;white-space:nowrap}
.gp5-round-board .gp5-flow-result{grid-column:1/-1;display:grid;grid-template-columns:minmax(92px,.35fr) minmax(190px,.9fr) minmax(0,1.45fr);align-items:center;gap:14px;padding:13px 15px;border-right:3px solid var(--gp5-ok);border-radius:14px;box-shadow:none}
.gp5-round-board .gp5-flow-result small{font-size:8.5px}
.gp5-round-board .gp5-flow-result b{display:block;margin:0;font-size:11.5px;line-height:1.55;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gp5-round-board .gp5-flow-result p{margin:0;font-size:9.5px;line-height:1.65}
.gp5-round-board .gp5-flow-result.is-verdict{border-right-color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 5%,var(--gp5-panel))}
.gp5-desk-main .gp5-arguments{overflow:hidden;margin-top:0;padding:0;border-radius:20px;background:var(--gp5-panel);box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-arguments-head{align-items:flex-end;margin:0;padding:22px 22px 15px;border-bottom:1px solid var(--gp5-line)}
.gp5-arguments-head p{max-width:74ch;margin-top:5px;font-size:10.5px;line-height:1.65}
.gp5-argument-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 14px;border-bottom:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-raised) 54%,var(--gp5-panel))}
.gp5-argument-lens{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--gp5-line);border-radius:11px;background:var(--gp5-panel)}
.gp5-argument-lens button{min-height:28px;padding:0 10px;border:0;border-radius:8px;color:var(--gp5-muted);background:transparent;font-size:9.5px;font-weight:620;white-space:nowrap;transition:color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),box-shadow 160ms var(--gp-ease)}
.gp5-argument-lens button:hover{color:var(--gp5-ink)}
.gp5-argument-lens button[aria-pressed="true"]{color:var(--gp5-ink);background:var(--gp-selected-fill);box-shadow:inset 0 0 0 1px var(--gp-selected-border);font-weight:690}
.gp5-argument-search{position:relative;flex:0 1 250px;min-width:180px}
.gp5-argument-search svg{position:absolute;left:10px;top:10px;color:var(--gp5-faint);pointer-events:none}
.gp5-argument-search input{width:100%;height:34px;padding:0 10px 0 31px;border:1px solid var(--gp5-line);border-radius:10px;outline:0;color:var(--gp5-ink);background:var(--gp5-panel);font-size:10.5px}
.gp5-argument-search input::placeholder{color:var(--gp5-faint)}
.gp5-argument-search input:focus{border-color:color-mix(in srgb,var(--gp5-brand) 58%,var(--gp5-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-brand) 9%,transparent)}
.gp5-argument-workspace{display:grid;grid-template-columns:minmax(238px,.72fr) minmax(0,1.28fr);min-height:430px}
.gp5-argument-index{min-width:0;max-height:690px;overflow:auto;display:flex;flex-direction:column;gap:4px;padding:9px;border-right:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-raised) 46%,var(--gp5-panel));scrollbar-width:thin}
.gp5-argument-card{position:relative;appearance:none;display:grid;grid-template-columns:28px minmax(0,1fr);align-items:start;gap:9px;width:100%;min-width:0;padding:11px 10px;border:1px solid transparent;border-radius:12px;color:inherit;background:transparent;text-align:left;transition:border-color 170ms var(--gp-ease),background-color 170ms var(--gp-ease),transform 170ms var(--gp-ease)}
.gp5-argument-card:hover{border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-argument-card:active{transform:scale(.992)}
.gp5-argument-card.is-active{border-color:color-mix(in srgb,var(--seat-hue,var(--gp5-brand)) 34%,var(--gp5-line));background:var(--gp5-panel);box-shadow:0 8px 22px -20px color-mix(in srgb,var(--gp5-ink) 50%,transparent)}
.gp5-argument-card.is-active::before{content:"";position:absolute;left:-1px;top:16px;bottom:16px;width:3px;border-radius:0 3px 3px 0;background:var(--seat-hue,var(--gp5-brand))}
.gp5-argument-item-copy{min-width:0;display:block}
.gp5-argument-item-top{display:flex;align-items:baseline;gap:7px;min-width:0}
.gp5-argument-item-top b{overflow:hidden;color:var(--gp5-ink);font-size:10.5px;font-weight:690;text-overflow:ellipsis;white-space:nowrap}
.gp5-argument-item-top em{flex:none;color:var(--gp5-muted);font-size:8.5px;font-style:normal}
.gp5-argument-item-preview{display:-webkit-box;margin-top:5px;overflow:hidden;color:var(--gp5-muted);font-size:10px;line-height:1.6;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.gp5-argument-item-copy small{display:block;margin-top:7px;color:var(--gp5-faint);font-size:8.5px;font-variant-numeric:tabular-nums;line-height:1.35}
.gp5-argument-reader{min-width:0;background:var(--gp5-panel)}
.gp5-argument-document{display:flex;flex-direction:column;min-height:100%;height:100%;background:radial-gradient(ellipse 64% 62% at 100% 0,color-mix(in srgb,var(--seat-hue,var(--gp5-brand)) 5%,transparent) 0,transparent 72%)}
.gp5-document-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:19px 22px 12px}
.gp5-document-identity{display:flex;align-items:center;gap:10px;min-width:0}
.gp5-document-identity>div{min-width:0}
.gp5-document-identity small{display:block;color:var(--gp5-muted);font-size:9px;font-weight:670;letter-spacing:.06em}
.gp5-document-identity h3{overflow:hidden;margin:3px 0 0;color:var(--gp5-ink);font-size:15px;font-weight:720;letter-spacing:-.01em;line-height:1.3;text-overflow:ellipsis;white-space:nowrap}
.gp5-document-actions{display:flex;align-items:center;gap:7px;flex:none}
.gp5-document-actions time{color:var(--gp5-faint);font-size:9px;font-variant-numeric:tabular-nums;white-space:nowrap}
.gp5-document-copy{min-height:29px;padding:0 9px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-muted);background:var(--gp5-panel);font-size:9px;font-weight:620;white-space:nowrap;transition:color 160ms var(--gp-ease),border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease)}
.gp5-document-copy:hover{color:var(--gp5-ink);border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-document-copy:active{transform:scale(.98)}
.gp5-document-origin{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:0 22px 13px;border-bottom:1px solid var(--gp5-line)}
.gp5-document-origin code{max-width:100%;overflow:hidden;color:var(--gp5-faint);font-family:var(--font-mono,"Cascadia Code",Consolas,monospace);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-argument-document .gp5-argument-body{width:100%;max-width:880px;padding:21px 24px 28px;color:var(--gp5-ink);font-size:13px;line-height:1.9;overflow-wrap:anywhere}
.gp5-argument-document .gp5-argument-body h1,.gp5-argument-document .gp5-argument-body h2,.gp5-argument-document .gp5-argument-body h3{letter-spacing:-.015em;text-wrap:balance}
.gp5-argument-document .gp5-argument-body p{margin:0 0 1em}
.gp5-argument-document>footer{display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding:0 23px 21px}
.gp5-argument-document>footer .gp5-chip{background:color-mix(in srgb,var(--gp5-raised) 72%,transparent)}
.gp5-argument-nomatch,.gp5-argument-no-document{padding:28px 18px;color:var(--gp5-muted);font-size:10.5px;line-height:1.7;text-align:center}
.gp5-argument-no-document{display:grid;place-items:center;min-height:280px}
.gp5-decision-rail{position:sticky;top:0;display:flex;flex-direction:column;gap:12px;min-width:0;max-height:calc(100vh - 118px);overflow:auto;padding:0 2px 12px 0;scrollbar-width:thin}
.gp5-rail-card{flex:none;min-width:0;overflow:hidden;border:1px solid var(--gp5-line);border-radius:18px;background:var(--gp5-panel);box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-rail-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:18px 18px 12px}
.gp5-rail-card-head h2{margin:5px 0 0;color:var(--gp5-ink);font-size:16px;font-weight:710;letter-spacing:-.018em;line-height:1.35}
.gp5-rail-card-head .gp5-status,.gp5-rail-card-head>.gp5-chip{margin-top:2px}
.gp5-outcome-card{border-color:color-mix(in srgb,var(--gp5-brand) 24%,var(--gp5-line));background:radial-gradient(ellipse 90% 55% at 100% 0,color-mix(in srgb,var(--gp5-brand) 8%,transparent) 0,transparent 72%),var(--gp5-panel)}
.gp5-outcome-card.gp5-verdict-band{display:block;margin:0;padding:0}
.gp5-verdict-overview{padding:0 18px 18px}
.gp5-verdict-summary h3{margin:0;color:var(--gp5-ink);font-size:14.5px;font-weight:650;line-height:1.76;letter-spacing:-.005em;text-wrap:pretty}
.gp5-verdict-summary:not(.is-expanded) h3{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:5}
.gp5-verdict-toggle{display:inline-flex;align-items:center;min-height:28px;margin:5px 0 0;padding:0;border:0;color:var(--gp5-brand);background:transparent;font-size:9.5px;font-weight:680}
.gp5-verdict-toggle:hover{text-decoration:underline;text-underline-offset:3px}
.gp5-verdict-recommendation{margin-top:13px;padding:12px 13px;border-left:2px solid var(--gp5-brand);border-radius:0 11px 11px 0;background:color-mix(in srgb,var(--gp5-brand) 5%,var(--gp5-raised))}
.gp5-verdict-recommendation span,.gp5-rail-section-title{display:block;color:var(--gp5-muted);font-size:8.5px;font-weight:720;letter-spacing:.08em}
.gp5-verdict-recommendation p{margin:5px 0 0;color:var(--gp5-ink);font-size:10.5px;line-height:1.7}
.gp5-outcome-card .gp5-verdict-facts{justify-content:flex-start;gap:5px;margin-top:12px}
.gp5-outcome-card .gp5-signoff{display:grid;grid-template-columns:minmax(0,1fr) auto;width:100%;min-width:0;margin-top:12px;gap:6px}
.gp5-outcome-card .gp5-signoff input{height:35px;background:var(--gp5-panel)}
.gp5-outcome-card .gp5-signoff .gp5-btn{min-height:35px;padding-inline:10px}
.gp5-action-list{display:flex;flex-direction:column;gap:7px;padding:0 14px 15px}
.gp5-action-item{display:grid;grid-template-columns:23px minmax(0,1fr);gap:9px;padding:10px;border:1px solid var(--gp5-line);border-radius:12px;background:color-mix(in srgb,var(--gp5-raised) 70%,var(--gp5-panel))}
.gp5-action-item>i{display:grid;place-items:center;width:23px;height:23px;border-radius:8px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 9%,var(--gp5-panel));font-size:9px;font-style:normal;font-weight:740;font-variant-numeric:tabular-nums}
.gp5-action-item strong{display:block;color:var(--gp5-ink);font-size:10.5px;font-weight:670;line-height:1.55}
.gp5-action-item p{margin:4px 0 0;color:var(--gp5-muted);font-size:9.5px;line-height:1.6}
.gp5-action-item small{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;color:var(--gp5-faint);font-size:8.5px;line-height:1.45}
.gp5-action-item small span{padding:2px 5px;border:1px solid var(--gp5-line);border-radius:6px;background:var(--gp5-panel)}
.gp5-rail-disclosure{border-top:1px solid var(--gp5-line)}
.gp5-rail-disclosure summary{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px;padding:0 18px;color:var(--gp5-muted);font-size:9.5px;font-weight:650;cursor:pointer;list-style:none;user-select:none}
.gp5-rail-disclosure summary::-webkit-details-marker{display:none}
.gp5-rail-disclosure summary::after{content:"＋";color:var(--gp5-faint);font-size:11px}
.gp5-rail-disclosure[open] summary::after{content:"－"}
.gp5-rail-disclosure summary:hover{color:var(--gp5-ink);background:var(--gp-hover)}
.gp5-rail-disclosure summary:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:-3px;border-radius:8px}
.gp5-rail-disclosure-body{padding:0 18px 16px}
.gp5-fact-list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.gp5-fact-list li{padding:9px 10px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-muted);background:var(--gp5-raised);font-size:9.5px;line-height:1.62}
.gp5-fact-list strong{display:block;margin-bottom:2px;color:var(--gp5-ink);font-size:10px;font-weight:670}
.gp5-coverage-list{display:flex;flex-direction:column;gap:6px}
.gp5-coverage-row{display:grid;grid-template-columns:17px minmax(0,1fr);gap:7px;align-items:start;color:var(--gp5-muted);font-size:9.5px;line-height:1.55}
.gp5-coverage-row::before{content:"";display:block;width:7px;height:7px;margin:4px 0 0 3px;border-radius:50%;background:var(--gp5-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-ok) 11%,transparent)}
.gp5-coverage-row b{display:block;color:var(--gp5-ink);font-weight:650}
.gp5-focus-panel{padding:0 18px 18px}
.gp5-focus-panel>p{margin:0;color:var(--gp5-muted);font-size:11px;line-height:1.75}
.gp5-focus-steps{display:flex;flex-direction:column;margin-top:14px}
.gp5-focus-step{display:grid;grid-template-columns:18px minmax(0,1fr) auto;align-items:center;gap:7px;min-height:39px;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:9.5px}
.gp5-focus-step:first-child{border-top:0}
.gp5-focus-step i{position:relative;display:block;width:11px;height:11px;border:1px solid var(--gp5-strong);border-radius:50%;background:var(--gp5-panel)}
.gp5-focus-step.is-done i{border-color:var(--gp5-ok);background:var(--gp5-ok)}
.gp5-focus-step.is-done i::after{content:"";position:absolute;left:3px;top:1px;width:3px;height:5px;border:solid var(--gp-ink-inverse);border-width:0 1px 1px 0;transform:rotate(45deg)}
.gp5-focus-step.is-live i{border-color:var(--gp5-info);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 11%,transparent)}
.gp5-focus-step b{color:var(--gp5-ink);font-weight:630}
.gp5-focus-step em{color:var(--gp5-faint);font-size:8.5px;font-style:normal;white-space:nowrap}
.gp5-issue-count{display:inline-flex;align-items:center;justify-content:center;min-width:25px;height:25px;padding:0 7px;border-radius:8px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 8%,var(--gp5-panel));font-size:10px;font-weight:740;font-variant-numeric:tabular-nums}
.gp5-issue-list{display:flex;flex-direction:column;gap:8px;padding:0 14px 14px}
.gp5-issue-row{padding:11px 12px;border:1px solid var(--gp5-line);border-radius:12px;background:color-mix(in srgb,var(--gp5-raised) 72%,var(--gp5-panel))}
.gp5-issue-row.is-blocking{border-color:color-mix(in srgb,var(--gp5-warn) 42%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-warn) 4%,var(--gp5-panel))}
.gp5-issue-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.gp5-issue-row-head span:first-child{display:inline-flex;align-items:center;gap:5px;color:var(--gp5-muted);font-size:8.5px;font-weight:690}
.gp5-issue-row.is-blocking .gp5-issue-row-head span:first-child{color:var(--gp5-warn)}
.gp5-issue-row-head span:first-child::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}
.gp5-issue-row-head small{color:var(--gp5-faint);font-size:8.5px;font-variant-numeric:tabular-nums}
.gp5-issue-row>strong{display:block;margin-top:7px;color:var(--gp5-ink);font-size:10.5px;font-weight:670;line-height:1.58}
.gp5-issue-row dl{display:flex;flex-direction:column;gap:4px;margin:8px 0 0}
.gp5-issue-row dl div{display:grid;grid-template-columns:50px minmax(0,1fr);gap:6px;font-size:8.8px;line-height:1.55}
.gp5-issue-row dt{color:var(--gp5-faint)}
.gp5-issue-row dd{margin:0;color:var(--gp5-muted)}
.gp5-issues-empty{display:flex;align-items:flex-start;gap:9px;margin:0 14px 15px;padding:12px;border:1px dashed var(--gp5-line);border-radius:12px;color:var(--gp5-muted);background:color-mix(in srgb,var(--gp5-raised) 48%,transparent)}
.gp5-issues-empty>i{display:grid;place-items:center;width:23px;height:23px;flex:none;border-radius:8px;color:var(--gp5-ok);background:color-mix(in srgb,var(--gp5-ok) 10%,var(--gp5-panel));font-size:10px;font-style:normal;font-weight:760}
.gp5-issues-empty strong{display:block;color:var(--gp5-ink);font-size:10px;font-weight:660}
.gp5-issues-empty p{margin:3px 0 0;font-size:9px;line-height:1.55}
.gp5-rail-compact-list{display:flex;flex-direction:column;gap:8px;padding:0 18px 17px}
.gp5-rail-compact-item{margin:0;color:var(--gp5-muted);font-size:9.5px;line-height:1.65}
.gp5-rail-compact-item b{display:block;margin-bottom:2px;color:var(--gp5-ink);font-size:9px;font-weight:680}
.gp5-rail-warning-list{margin:0;padding:0 18px 16px 30px;color:var(--gp5-muted);font-size:9.5px;line-height:1.7}
.gp5-rail-warning-list li+li{margin-top:4px}
/* 固定视口工作台：页面本身不滚动，内容只在各自面板内滚动。 */
[data-conversation-session]:has(.gp5-root) [data-conversation-region="composer"]{display:none!important}
.gp5-desk-canvas{min-height:0;overflow:hidden;padding:14px clamp(16px,2.4vw,38px)}
.gp5-desk-inner{display:flex;flex-direction:column;width:100%;height:100%;min-height:0;max-width:1480px}
.gp5-command-deck{flex:none;grid-template-columns:minmax(0,1fr) minmax(430px,.62fr);border-radius:16px;box-shadow:0 18px 44px -40px color-mix(in srgb,var(--gp5-ink) 42%,transparent),inset 0 1px 0 var(--gp5-shine)}
.gp5-brief-lead{padding:10px 16px}
.gp5-brief-lead::before{top:15px;bottom:15px}
.gp5-overline-mark{width:21px;height:21px;border-radius:7px}
.gp5-brief-lead h2{margin-top:3px;font-size:20px;line-height:1.26;letter-spacing:-.025em}
.gp5-brief-lead>p{display:-webkit-box;max-width:96ch;margin-top:2px;overflow:hidden;font-size:9.5px;line-height:1.45;-webkit-box-orient:vertical;-webkit-line-clamp:1}
.gp5-brief-meta{display:none;margin-top:10px}
.gp5-pulse-grid{grid-template-columns:repeat(4,minmax(0,1fr));border-top:0;border-left:1px solid var(--gp5-line)}
.gp5-pulse-item{padding:10px 14px}
.gp5-pulse-item dt{font-size:8.5px}
.gp5-pulse-item dd{margin-top:2px}
.gp5-pulse-item dd strong{font-size:22px}
.gp5-pulse-item dd span{font-size:10px}
.gp5-pulse-item small{margin-top:3px;font-size:8.5px;line-height:1.35}
.gp5-action-zone{display:grid;flex:none;gap:8px;max-height:142px;margin-top:10px;overflow:auto;scrollbar-width:thin}
.gp5-workspace-nav{display:flex;flex:none;align-items:center;gap:4px;min-height:42px;margin-top:10px;padding:4px;border:1px solid var(--gp5-line);border-radius:13px;background:color-mix(in srgb,var(--gp5-raised) 64%,var(--gp5-panel))}
.gp5-workspace-tab{display:flex;align-items:center;gap:7px;min-height:32px;padding:0 14px;border:0;border-radius:9px;color:var(--gp5-muted);background:transparent;font-size:10.5px;font-weight:650;white-space:nowrap;transition:color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),box-shadow 160ms var(--gp-ease),transform 160ms var(--gp-ease)}
.gp5-workspace-tab:hover{color:var(--gp5-ink);background:var(--gp-hover)}
.gp5-workspace-tab:active{transform:scale(.985)}
.gp5-workspace-tab[aria-pressed="true"]{color:var(--gp5-ink);background:var(--gp5-panel);box-shadow:inset 0 0 0 1px var(--gp-selected-border),0 4px 12px -10px color-mix(in srgb,var(--gp5-ink) 45%,transparent);font-weight:710}
.gp5-workspace-tab small{padding:1px 6px;border-radius:6px;color:var(--gp5-faint);background:color-mix(in srgb,var(--gp5-raised) 82%,var(--gp5-panel));font-size:8.5px;font-weight:650;font-variant-numeric:tabular-nums}
.gp5-workspace-tab[aria-pressed="true"] small{color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 8%,var(--gp5-panel))}
.gp5-workspace-nav-note{min-width:0;margin-left:auto;padding-right:9px;overflow:hidden;color:var(--gp5-faint);font-size:9px;line-height:1.4;text-overflow:ellipsis;white-space:nowrap}
.gp5-desk-grid{display:grid;flex:1;grid-template-columns:minmax(0,1fr) minmax(310px,354px);gap:16px;align-items:stretch;min-height:0;margin-top:10px;overflow:hidden}
.gp5-desk-main{min-width:0;min-height:0;overflow:hidden}
.gp5-desk-grid.is-decision .gp5-desk-main{display:none}
.gp5-desk-grid.is-decision .gp5-decision-rail{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;gap:12px;height:100%;max-height:none;padding:0 2px 12px 0;overflow:auto}
.gp5-desk-grid.is-decision .gp5-decision-rail>.gp5-outcome-card{grid-column:1/-1}
.gp5-round-board{display:flex;flex-direction:column;height:100%;min-height:0}
.gp5-round-board .gp5-flow{min-height:0;overflow:auto;scrollbar-width:thin}
.gp5-desk-main .gp5-arguments{display:flex;flex-direction:column;height:100%;min-height:0}
.gp5-argument-workspace{display:grid;flex:1;grid-template-columns:minmax(238px,.72fr) minmax(0,1.28fr);min-height:0;overflow:hidden}
.gp5-argument-index{min-height:0;max-height:none;overflow:auto}
.gp5-argument-reader{min-width:0;min-height:0;overflow:hidden}
.gp5-argument-document .gp5-argument-body{flex:1;min-height:0;overflow:auto;scrollbar-width:thin}
.gp5-decision-rail{position:static;top:auto;height:100%;min-height:0;max-height:none;overflow:auto;padding:0 2px 12px 0}
@keyframes gp5-desk-pulse{0%,100%{opacity:.55;transform:scale(.86)}50%{opacity:1;transform:scale(1.08)}}
@container gp5-desk (max-width:1220px){
  .gp5-desk-header{flex-wrap:wrap}
  .gp5-desk-header .gp5-issue-title{flex:1 1 280px}
  .gp5-desk-header .gp5-issue-actions{flex-wrap:wrap;justify-content:flex-end}
  .gp5-command-deck{grid-template-columns:minmax(0,1fr) minmax(330px,.68fr)}
  .gp5-pulse-item{padding:9px 11px}
  .gp5-pulse-item small{display:none}
  .gp5-workspace-nav-note{display:none}
  .gp5-round-board .gp5-flow-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-round-board .gp5-flow-source{flex-direction:row;align-items:center;justify-content:flex-start;gap:8px 12px;flex-wrap:wrap}
  .gp5-round-board .gp5-flow-source b{margin-top:0}
  .gp5-round-board .gp5-flow-source p{margin:0 0 0 auto}
  .gp5-round-board .gp5-flow-result{grid-template-columns:minmax(0,1fr);gap:5px}
  .gp5-argument-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
  .gp5-argument-index{flex-direction:row;overflow:auto;border-right:0;border-bottom:1px solid var(--gp5-line)}
  .gp5-argument-card{flex:0 0 245px}
  .gp5-argument-no-document{min-height:160px}
}
@container gp5-desk (max-width:880px){
  .gp5-desk-header .gp5-issue-actions{flex-wrap:wrap;justify-content:flex-start}
  .gp5-command-deck{grid-template-columns:minmax(0,1fr)}
  .gp5-brief-lead{padding:15px 18px}
  .gp5-brief-lead h2{margin-top:2px;font-size:18px}
  .gp5-brief-lead>p{display:none}
  .gp5-brief-meta{margin-top:8px}
  .gp5-pulse-grid{grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--gp5-line);border-left:0}
  .gp5-pulse-item{padding:10px 12px}
  .gp5-pulse-item small{display:none}
  .gp5-workspace-tab{flex:1;justify-content:center;padding-inline:8px}
  .gp5-workspace-tab small{display:none}
  .gp5-desk-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-decision-rail{display:none}
  .gp5-desk-grid.is-decision .gp5-decision-rail{display:grid;grid-template-columns:minmax(0,1fr)}
  .gp5-desk-grid.is-decision .gp5-decision-rail>.gp5-outcome-card{grid-column:auto}
}
@container gp5-desk (max-width:700px){
  .gp5-desk-canvas{padding-inline:12px}
  .gp5-command-deck{border-radius:18px}
  .gp5-round-board-head{align-items:flex-start;flex-direction:column;padding-inline:17px}
  .gp5-round-board .gp5-round-dock{align-items:flex-start;grid-template-columns:minmax(0,1fr);padding-inline:17px}
  .gp5-round-board .gp5-round-summary{max-width:none;white-space:normal}
  .gp5-round-board .gp5-flow{padding:15px}
  .gp5-round-board .gp5-lanes{grid-template-columns:minmax(0,1fr)}
  .gp5-arguments-head{align-items:flex-start;flex-direction:column;padding:19px 17px 14px}
  .gp5-argument-toolbar{align-items:stretch;flex-direction:column}
  .gp5-argument-search{flex-basis:auto;width:100%}
  .gp5-argument-lens{overflow:auto}
  .gp5-argument-lens button{flex:1}
  .gp5-document-head{padding-inline:17px}
  .gp5-document-origin{padding-inline:17px}
  .gp5-argument-document .gp5-argument-body{padding:18px}
  .gp5-argument-document>footer{padding-inline:18px}
}
`

function V5NetworkIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" />
      <path d="m7.3 11 8.4-4M7.3 13l8.4 4" />
    </svg>
  )
}

const V5_STATUS_LABEL: Record<SessionStatus, string> = {
  briefing: '待开始', running: '运行中', waiting_input: '等待输入', paused: '待放行',
  completed: '已收口', cancelled: '已终止', failed: '执行失败', interrupted: '已中断',
}
const v5StatusClass = (s: SessionStatus) => (
  s === 'running' ? 'is-running' : s === 'completed' ? 'is-completed' : s === 'failed' ? 'is-failed'
    : ['waiting_input', 'paused', 'interrupted'].includes(s) ? 'is-warn' : ''
)
const v5SeatName = (seats: SeatRow[], id: string, session?: SessionDetail) => {
  if (id === 'chairman') return '众神殿独立主席'
  return seats.find((x) => x.id === id)?.name || id
}

type PantheonPath = 'independent' | 'round_robin' | 'blind'

const PANTHEON_PATH_OPTIONS: Array<{ value: PantheonPath; label: string; note: string }> = [
  { value: 'independent', label: '独立开场', note: '先各自判断' },
  { value: 'round_robin', label: '顺序接力', note: '逐席接话' },
  { value: 'blind', label: '互盲驳论', note: '并行作答' },
]

const pantheonPathLabel = (path: PantheonPath) => (
  PANTHEON_PATH_OPTIONS.find((item) => item.value === path)?.label || '独立开场'
)

interface PantheonLobbyStart {
  text: string
  seats: string[]
  path: PantheonPath
  workspaceId: string
  workspaceTitle: string
}

function V5Home({ sessions, seats, workspaces, onOpen, onStart, onRemove, onRefresh }: {
  sessions: SessionRow[]
  seats: SeatRow[]
  workspaces: PantheonWorkspace[]
  onOpen: (id: string) => void
  onStart: (input: PantheonLobbyStart) => Promise<void>
  onRemove: (row: SessionRow) => void
  onRefresh: () => void
}) {
  const availableIds = seats.filter((s) => s.available).map((s) => s.id)
  const [prompt, setPrompt] = useState('')
  const [roster, setRoster] = useState<string[]>(availableIds)
  const [path, setPath] = useState<PantheonPath>('independent')
  const [workspaceId, setWorkspaceId] = useState((workspaces.find((w) => w.assigned) || workspaces[0])?.workspaceId || '')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [legacyOpen, setLegacyOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const rosterHydratedRef = useRef(seats.length > 0)
  const recentBound = sessions.filter((s) => Boolean(s.workspaceId)).slice().sort((a, b) => b.createdAt - a.createdAt)[0]
  const unbound = sessions.filter((s) => !s.workspaceId).slice().sort((a, b) => b.createdAt - a.createdAt)
  const ready = seats.filter((s) => s.available).length
  useEffect(() => {
    if (rosterHydratedRef.current || !seats.length) return
    rosterHydratedRef.current = true
    setRoster(seats.filter((s) => s.available).map((s) => s.id))
  }, [seats])
  useEffect(() => {
    if (!workspaces.length) {
      if (workspaceId) setWorkspaceId('')
      return
    }
    if (workspaces.some((w) => w.workspaceId === workspaceId)) return
    setWorkspaceId((workspaces.find((w) => w.assigned) || workspaces[0]).workspaceId)
  }, [workspaceId, workspaces])
  const selectedWorkspace = workspaces.find((w) => w.workspaceId === workspaceId)
  const toggleSeat = (id: string) => {
    const row = seats.find((seat) => seat.id === id)
    if (!row?.available) return
    setRoster((current) => current.includes(id) ? current.filter((seatId) => seatId !== id) : [...current, id])
  }
  const submit = async () => {
    const text = prompt.trim()
    if (!text) {
      setError('先写下你要讨论或判断的事')
      return
    }
    if (!roster.length) {
      setError('至少保留一个参会席位')
      return
    }
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onStart({
        text,
        seats: roster,
        path,
        workspaceId,
        workspaceTitle: selectedWorkspace?.title || '',
      })
    } catch (cause) {
      setError(String((cause as Error)?.message || cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="gp5-shell" data-testid="gp5-home">
      <main className="gp5-home gp5-lobby">
        <button type="button" className="gp5-lobby-refresh" onClick={onRefresh} aria-label="刷新众神殿">
          <IconRefreshOutlineRegular /><span>刷新</span>
        </button>
        <div className="gp5-lobby-inner">
          <header className="gp5-lobby-head">
            <div className="gp5-lobby-kicker"><span><V5NetworkIcon /></span>众神殿</div>
            <h1 id="gp5-lobby-title">有什么事，<span>值得认真议一议？</span></h1>
            <p id="gp5-lobby-description">写清背景、约束和你要判断的事。四席各自开场，独立主席负责把分歧带到可追溯的结论。</p>
          </header>
          <section className="gp5-invoke" data-testid="gp5-lobby-composer" aria-labelledby="gp5-lobby-title">
            <label className="gp5-sr-only" htmlFor="gp5-lobby-prompt">要讨论或判断的事</label>
            <textarea
              id="gp5-lobby-prompt"
              data-testid="gp5-lobby-prompt"
              value={prompt}
              onChange={(event) => { setPrompt(event.target.value); if (error) setError('') }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void submit()
                }
              }}
              rows={5}
              placeholder="写下你要讨论的事。可以继续补充已知事实、边界，以及希望最终得到什么结论…"
              aria-describedby="gp5-lobby-description gp5-lobby-keys"
            />
            <div className="gp5-invoke-bar">
              <button
                type="button"
                className="gp5-invoke-summary"
                aria-expanded={settingsOpen}
                aria-controls="gp5-lobby-settings"
                onClick={() => setSettingsOpen((open) => !open)}
              >
                <span className="gp5-invoke-summary-mark"><V5NetworkIcon /></span>
                <span className="gp5-invoke-summary-copy">
                  <b>{roster.length} 席圆桌</b>
                  <small>{pantheonPathLabel(path)} · {selectedWorkspace?.title || '未绑定工作空间'}</small>
                </span>
                <span className="gp5-invoke-summary-action">{settingsOpen ? '收起' : '议事设置'}</span>
              </button>
              <span className="gp5-invoke-keys" id="gp5-lobby-keys">
                <kbd>Enter</kbd><span>开始</span><kbd>Shift + Enter</kbd><span>换行</span>
              </span>
              <button
                type="button"
                className="gp5-invoke-start"
                onClick={() => void submit()}
                disabled={busy || !prompt.trim() || !roster.length}
              >
                {busy ? <><i className="gp5-invoke-spinner" aria-hidden="true" />正在开场</> : '开始议事'}
              </button>
            </div>
            {settingsOpen ? (
              <div className="gp5-invoke-settings" id="gp5-lobby-settings">
                <div className="gp5-setup-grid">
                  <label className="gp5-setup-field">
                    <span>工作空间</span>
                    <select value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
                      {workspaces.length ? workspaces.map((workspace) => (
                        <option key={workspace.workspaceId} value={workspace.workspaceId}>
                          {workspace.title || workspace.path || workspace.workspaceId}{workspace.assigned ? '（已归入众神殿）' : ''}
                        </option>
                      )) : <option value="">暂无可用工作空间</option>}
                    </select>
                  </label>
                  <div className="gp5-setup-field">
                    <span>讨论路径</span>
                    <div className="gp5-path-picker" role="group" aria-label="讨论路径">
                      {PANTHEON_PATH_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={path === option.value ? 'is-selected' : ''}
                          aria-pressed={path === option.value}
                          onClick={() => setPath(option.value)}
                        >
                          <b>{option.label}</b><small>{option.note}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="gp5-setup-field gp5-setup-seats">
                    <span>参会席位 <small>{roster.length}/{availableIds.length} 已选</small></span>
                    <div className="gp5-setup-seat-list" role="group" aria-label="参会席位">
                      {seats.map((seat) => {
                        const selected = roster.includes(seat.id)
                        return (
                          <button
                            key={seat.id}
                            type="button"
                            className={'gp5-setup-seat' + (selected ? ' is-selected' : '')}
                            aria-pressed={selected}
                            disabled={!seat.available}
                            title={seat.reason || seat.detail || seat.model}
                            onClick={() => toggleSeat(seat.id)}
                          >
                            <SeatMedal seatId={seat.id} size="sm" />
                            <span><b>{seat.name}</b><small>{seat.available ? seat.model : '当前离线'}</small></span>
                            <i aria-hidden="true" />
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
                <div className="gp5-setup-note">
                  <span className="gp5-seat-dock-chair">独立主席 · 主对话</span>
                  <span>由 Gaea 的 DeepSeek 主席负责点名、小结与收口，不占用参会席位。不限轮次。</span>
                </div>
              </div>
            ) : null}
            {error ? <div className="gp5-lobby-error" role="alert">{error}</div> : null}
          </section>
          <div className="gp5-lobby-foot">
            <span className="gp5-lobby-presence" aria-label="本机席位状态">
              <i className={ready ? 'is-online' : ''} aria-hidden="true" />
              {seats.length && ready === seats.length ? `${seats.length} 席在位` : `${ready}/${seats.length || 4} 席在位`}
            </span>
            <span className="gp5-lobby-foot-links">
              {recentBound ? (
                <button type="button" className="gp5-lobby-recent" data-testid="gp5-recent-issue" onClick={() => onOpen(recentBound.id)}>
                  <span>继续最近</span><b>{recentBound.title || recentBound.id}</b>
                </button>
              ) : null}
              {unbound.length ? (
                <button type="button" className="gp5-legacy-toggle" aria-expanded={legacyOpen} onClick={() => setLegacyOpen((open) => !open)}>
                  旧议题 <span>{unbound.length}</span>
                </button>
              ) : <span className="gp5-lobby-foot-note">已有议题从左侧会话列表进入</span>}
            </span>
          </div>
          {unbound.length ? (
            <section className="gp5-unbound" data-testid="gp5-unbound">
              <div className="gp5-unbound-list" data-testid="gp5-legacy-list" hidden={!legacyOpen}>
                {unbound.map((s) => (
                  <article key={s.id} className="gp5-unbound-row" data-testid="gp5-issue-card">
                    <button type="button" className="gp5-unbound-main" onClick={() => onOpen(s.id)}>
                      <span className={'gp5-status ' + v5StatusClass(s.status)}><i />{V5_STATUS_LABEL[s.status]}</span>
                      <strong>{s.title || s.id}</strong>
                      <span>{s.contributions} 次发言 · {s.openIssues} 条开放分歧 · {s.hasVerdict ? '已有结论' : '尚无结论'} · {fmtTime(s.createdAt)}</span>
                    </button>
                    <button type="button" className="gp5-card-del" aria-label={'删除议题：' + s.title} onClick={() => onRemove(s)}>×</button>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  )
}

function V5Composer({ seats, workspaces, onCancel, onStarted }: {
  seats: SeatRow[]
  workspaces: PantheonWorkspace[]
  onCancel: () => void
  onStarted: (session: SessionDetail) => void
}) {
  const available = seats.filter((s) => s.available).map((s) => s.id)
  const [title, setTitle] = useState('')
  const [context, setContext] = useState('')
  const [criteria, setCriteria] = useState('')
  const [material, setMaterial] = useState('')
  const [roster, setRoster] = useState<string[]>(available.length ? available : seats.map((s) => s.id))
  const [chairman, setChairman] = useState((available.length ? available : seats.map((s) => s.id)).includes('gaea') ? 'gaea' : ((available.length ? available : seats.map((s) => s.id))[0] || ''))
  const rosterHydratedRef = useRef(seats.length > 0)
  useEffect(() => {
    if (rosterHydratedRef.current || !seats.length) return
    rosterHydratedRef.current = true
    const ids = seats.filter((s) => s.available).map((s) => s.id)
    const next = ids.length ? ids : seats.map((s) => s.id)
    setRoster(next)
    setChairman(next.includes('gaea') ? 'gaea' : (next[0] || ''))
  }, [seats])
  const [workspaceId, setWorkspaceId] = useState((workspaces.find((w) => w.assigned) || workspaces[0])?.workspaceId || '')
  const [path, setPath] = useState<'independent' | 'round_robin' | 'blind'>('independent')
  const [budgetMinutes, setBudgetMinutes] = useState(0)
  const [pauseEachRound, setPauseEachRound] = useState(false)
  const [untilConsensus, setUntilConsensus] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toggle = (id: string) => setRoster((cur) => {
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
    if (!next.includes(chairman)) setChairman(next.includes('gaea') ? 'gaea' : (next[0] || ''))
    return next
  })
  const submit = async () => {
    if (!title.trim()) { setError('先写清楚要讨论的议题'); return }
    if (!roster.length) { setError('至少选择一个 Agent'); return }
    setBusy(true); setError('')
    try {
      const ws = workspaces.find((w) => w.workspaceId === workspaceId)
      assignPantheonWorkspaces(workspaceId ? [workspaceId] : [])
      const out = await api<{ session: SessionDetail }>('start', {
        title: title.trim(), context: context.trim(), successCriteria: criteria.trim(),
        materials: material.trim() ? [{ name: '补充材料', content: material.trim() }] : [],
        seats: roster, chairman, workspaceId, workspaceTitle: ws?.title || '',
        mode: 'roundtable', path, budgetMinutes, pauseEachRound, untilConsensus,
      })
      onStarted(out.session)
    } catch (e) { setError(String((e as Error).message || e)) } finally { setBusy(false) }
  }
  return (
    <div className="gp5-shell" data-testid="gp5-composer">
      <header className="gp5-topbar">
        <button type="button" className="gp5-btn is-quiet" onClick={onCancel}><span aria-hidden="true">←</span>返回众神殿</button>
        <span className="gp5-topbar-space" />
        <div className="gp5-brand"><span className="gp5-brand-mark"><V5NetworkIcon /></span><div><strong>新建议题</strong><span>配置完成后立即生成执行拓扑</span></div></div>
      </header>
      <main className="gp5-compose">
        <div className="gp5-compose-inner">
          <div className="gp5-compose-head"><div><h1>发起一个多 Agent 议题</h1><p>选择工作空间后，本场根 Session 会进入左侧原生工作空间栏；开始后直接进入实时执行拓扑。</p></div></div>
          <div className="gp5-compose-grid">
            <section className="gp5-paper">
              <h3>议题卷</h3>
              <label className="gp5-field"><span>要解决什么？</span><textarea rows={3} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：重新核对 025 四标段的措施费口径，并形成可执行结论" /></label>
              <label className="gp5-field"><span>背景与约束</span><textarea value={context} onChange={(e) => setContext(e.target.value)} placeholder="已知事实、边界、不能重复踩的坑…" /></label>
              <label className="gp5-field"><span>成功标准</span><textarea rows={2} value={criteria} onChange={(e) => setCriteria(e.target.value)} placeholder="每行一条，收口时用于核对覆盖度" /></label>
              <label className="gp5-field"><span>补充材料（可选）</span><textarea rows={3} value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="粘贴关键原文、数据或参考材料；大文件仍建议放到工作空间" /><small>材料会归档，并作为各 Agent 的共享事实输入。</small></label>
            </section>
            <section className="gp5-paper">
              <h3>协作拓扑</h3>
              <label className="gp5-field"><span>工作空间</span><select value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)}>{workspaces.length ? workspaces.map((w) => <option key={w.workspaceId} value={w.workspaceId}>{w.assigned ? '★ ' : ''}{w.title || w.workspaceId}</option>) : <option value="">不绑定工作空间</option>}</select><small>开始时会自动把所选工作空间归入「众神殿」原生侧栏。</small></label>
              <div className="gp5-field"><span>参与 Agent</span><div className="gp5-seat-options">
                {seats.map((s) => <button key={s.id} type="button" className={'gp5-seat-option' + (roster.includes(s.id) ? ' is-on' : '') + (s.available ? '' : ' is-off')} aria-pressed={roster.includes(s.id)} onClick={() => toggle(s.id)}><SeatMedal seatId={s.id} size="sm" /><span><b>{s.name}</b><small>{s.available ? s.model : '当前离线'}</small></span></button>)}
              </div></div>
              <div className="gp5-config-row">
                <div className="gp5-field" data-testid="gp5-chairman"><span>主席</span><div className="gp5-static">独立主席（主对话，Gaea 自己的 DeepSeek）</div><small>主持、点名、轮间小结与终局小结；以上 Agent 都是它的子席，每轮各发言一次。</small></div>
                <div className="gp5-field" data-testid="gp5-no-round-cap"><span>收口时机</span><div className="gp5-static">不限轮次 · 主席定收口</div><small>每轮完整一圈圆桌发言 + 主席小结，由主席判断何时收口。</small></div>
              </div>
              <div className="gp5-config-row">
                <label className="gp5-field"><span>讨论路径</span><select value={path} onChange={(e) => setPath(e.target.value as typeof path)}><option value="independent">独立开场 → 顺序讨论</option><option value="round_robin">顺序接力</option><option value="blind">全程互盲并行</option></select></label>
                <label className="gp5-field"><span>墙钟预算（分钟）</span><input type="number" min={0} value={budgetMinutes} onChange={(e) => setBudgetMinutes(Math.max(0, Number(e.target.value) || 0))} /><small>0 表示不限时间</small></label>
              </div>
              <label className="gp5-toggle"><Checkbox checked={untilConsensus} onChange={setUntilConsensus} /><span><b>共识停机</b><small>未达全员一致时继续讨论，或由主席停车请你裁决；需要提前结束时在本场「带缺口收口」。</small></span></label>
              <label className="gp5-toggle"><Checkbox checked={pauseEachRound} onChange={setPauseEachRound} /><span><b>每轮小结后停车</b><small>等人工放行后再进入下一轮。</small></span></label>
            </section>
          </div>
          {error ? <div className="gp5-error-strip" role="alert">{error}</div> : null}
          <div className="gp5-compose-foot">
            <span data-testid="gp5-compose-foot">{roster.length} 个 Agent · 独立主席（主对话） · 不限轮次</span>
            <div style={{ display: 'flex', gap: 8 }}><button type="button" className="gp5-btn" onClick={onCancel} disabled={busy}>取消</button><button type="button" className="gp5-btn is-primary" onClick={() => void submit()} disabled={busy}>{busy ? '正在建立拓扑…' : '开始议事'}</button></div>
          </div>
        </div>
      </main>
    </div>
  )
}

function V5IssueCanvas({
  session, reply, seats, agentSeat, onAgentSeat, onBack, onRefresh,
}: {
  session: SessionDetail
  reply: GetReply | null
  seats: SeatRow[]
  agentSeat: string
  onAgentSeat: (id: string) => void
  onBack: () => void
  onRefresh: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [answer, setAnswer] = useState('')
  const [closing, setClosing] = useState(false)
  const [closeSummary, setCloseSummary] = useState('')
  const [closeWaive, setCloseWaive] = useState(false)
  const [signoffNote, setSignoffNote] = useState('')
  const [selectedRound, setSelectedRound] = useState(0)
  const [focusContributionId, setFocusContributionId] = useState('')
  const [argumentQuery, setArgumentQuery] = useState('')
  const [argumentLens, setArgumentLens] = useState<'all' | 'members' | 'chair'>('all')
  const [copiedContributionId, setCopiedContributionId] = useState('')
  const [verdictExpanded, setVerdictExpanded] = useState(false)
  const [workspaceView, setWorkspaceView] = useState<'arena' | 'arguments' | 'decision'>(() => (
    ['briefing', 'running', 'waiting_input', 'paused'].includes(session.status) ? 'arena' : 'arguments'
  ))
  const [now, setNow] = useState(Date.now())
  const cs = session.contributions || []
  const live = session.live || {}
  const activeRound = Math.max(Number(session.currentRound) || 0, ...cs.map((c) => c.round || 0), ...Object.values(live).map((x) => Number(x.round) || 0), 1)
  const shownRound = selectedRound || activeRound
  const anyLive = Object.keys(live).length > 0
  useEffect(() => {
    setSelectedRound(0)
    setFocusContributionId('')
    setArgumentQuery('')
    setArgumentLens('all')
    setCopiedContributionId('')
    setVerdictExpanded(false)
    setWorkspaceView(['briefing', 'running', 'waiting_input', 'paused'].includes(session.status) ? 'arena' : 'arguments')
    setAnswer('')
    setClosing(false)
    setCloseSummary('')
    setSignoffNote('')
    setError('')
  }, [session.id])
  useEffect(() => {
    if (!anyLive) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [anyLive])
  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setError('')
    try { await fn(); onRefresh() } catch (e) { setError(String((e as Error).message || e)) } finally { setBusy(false) }
  }
  const resume = () => act(async () => { await api('resume', { id: session.id }) })
  const cancel = () => act(async () => { if (window.confirm('终止本场？在途 Agent 会停止，已产生的会话和发言仍保留。')) await api('cancel', { id: session.id }) })
  const complete = () => act(async () => { await api('complete', { id: session.id, verdict: { summary: closeSummary.trim() }, waive: closeWaive }); setClosing(false); setCloseSummary(''); setCloseWaive(false) })
  const gate = () => act(async () => { await api('note', { id: session.id, kind: 'gate', text: '放行下一轮' }) })
  const sendAnswer = () => act(async () => { await api('note', { id: session.id, kind: 'answer', text: answer.trim() }); setAnswer('') })
  const sign = () => act(async () => { await api('signoff', { id: session.id, note: signoffNote.trim() }) })
  const exportMd = () => act(async () => {
    const out = await api<{ markdown: string }>('export', { id: session.id, format: 'markdown' })
    const blob = new Blob([out.markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = session.title + '.md'; a.click(); URL.revokeObjectURL(url)
  })
  const liveCount = Object.keys(live).length
  const replaying = Boolean(selectedRound && selectedRound !== activeRound)
  const dissentSeats = replaying ? new Set<string>() : new Set((session.issues || []).filter((i) => i.status === 'open' || i.status === 'dissent').flatMap((i) => [...(i.claimSeatIds || []), ...(i.dissentSeatIds || [])]))
  // 主席是独立根主对话，不占用任何一个参会席位；Gaea 子席只作为普通席位出现。
  const chairLive = live.chairman || null
  const resumable = ['briefing', 'interrupted', 'cancelled', 'failed'].includes(session.status)
  const doneRounds = new Set(cs.map((c) => c.round))
  const activeNodeCount = session.config.seats.filter((id) => live[id]).length + (chairLive ? 1 : 0)
  const roundContributions = cs.filter((c) => c.round === shownRound)
  const orderedRoundContributions = roundContributions.slice().sort((a, b) => a.createdAt - b.createdAt)
  const lensContributions = orderedRoundContributions.filter((c) => (
    argumentLens === 'all' ? true : argumentLens === 'chair' ? c.phase === 'moderation' : c.phase !== 'moderation'
  ))
  const normalizedArgumentQuery = argumentQuery.trim().toLowerCase()
  const visibleContributions = normalizedArgumentQuery
    ? lensContributions.filter((c) => [
        c.seatName,
        v5SeatName(seats, c.seatId, session),
        c.phase === 'moderation' ? (c.purpose === 'verdict' ? '终局汇总' : '主席小结') : c.phase === 'opening' ? '开场陈词' : '讨论陈词',
        c.content,
        c.protocol?.consensus || '',
      ].join('\n').toLowerCase().includes(normalizedArgumentQuery))
    : lensContributions
  const defaultFocusedContribution = [...orderedRoundContributions].reverse().find((c) => c.phase === 'moderation') || orderedRoundContributions.at(-1) || null
  const focusedContribution = visibleContributions.find((c) => c.id === focusContributionId)
    || visibleContributions.find((c) => c.id === defaultFocusedContribution?.id)
    || visibleContributions.find((c) => c.phase === 'moderation')
    || visibleContributions[0]
    || null
  const verdict: VerdictObj = session.verdict || {}
  const verdictSummary = String(verdict.summary || '').trim()
  const verdictRecommendation = String(verdict.recommendation || '').trim()
  const proposedActions = verdict.proposedActions || []
  const coverage = verdict.coverage || []
  const conditions = verdict.conditions || []
  const risks = verdict.risks || []
  const disagreements = verdict.disagreements || []
  const openIssues = (session.issues || []).filter((issue) => issue.status === 'open' || issue.status === 'dissent')
  const sortedOpenIssues = openIssues.slice().sort((a, b) => Number(Boolean(b.blocking)) - Number(Boolean(a.blocking)) || (b.lastSeenIn || b.round) - (a.lastSeenIn || a.round))
  const resolvedIssues = (session.issues || []).filter((issue) => issue.status === 'resolved')
  const blockingIssueCount = openIssues.filter((issue) => issue.blocking).length
  const roundResponders = new Set(orderedRoundContributions.filter((c) => c.phase !== 'moderation').map((c) => c.seatId)).size
  const totalSeats = session.config.seats.length
  const chairRoundContribution = [...orderedRoundContributions].reverse().find((c) => c.phase === 'moderation')
  const chairSettled = Boolean(chairRoundContribution)
  const addressedCoverage = coverage.filter((item) => item.status === 'addressed').length
  const latestChairContribution = [...cs].reverse().find((c) => c.phase === 'moderation')
  const hasVerdict = Boolean(verdictSummary)
  const memberCount = orderedRoundContributions.filter((c) => c.phase !== 'moderation').length
  const chairCount = orderedRoundContributions.length - memberCount
  const headline = hasVerdict
    ? session.signoff ? '结论已签注，版本已经锁定' : '讨论已收口，结论等待你签注'
    : session.status === 'waiting_input' ? '有一项关键问题正在等你回答'
      : session.status === 'paused' ? '本轮已经停车，等待人工放行'
        : session.status === 'running'
          ? chairLive ? '主席正在形成本轮判断'
            : activeNodeCount > 0 ? `第 ${activeRound} 轮正在持续推进`
              : '主席正在决定下一步'
          : session.status === 'briefing' ? '会场已经就绪，等待点名开场'
            : session.status === 'completed' ? '讨论已经收口，尚未形成结构化结论'
              : V5_STATUS_LABEL[session.status]
  const decisionDetail = hasVerdict
    ? verdictRecommendation || verdictSummary
    : session.pendingQuestion ? session.pendingQuestion.question
      : session.status === 'paused' && session.gateReason ? session.gateReason
        : session.status === 'running' && chairLive ? (chairLive.phase || plainPreview(chairLive.buffer || '', 150) || '主席正在阅读本轮正式陈词并整理下一步。')
          : session.error || (latestChairContribution ? plainPreview(latestChairContribution.content, 170) : '')
            || (session.brief.context || '').trim() || (session.brief.successCriteria || '').trim() || '每个席位只在正式收声后进入公开记录；过程仍保留在各自原生会话中。'
  const copyArgument = async (content: string, id: string) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('当前环境不支持剪贴板')
      await navigator.clipboard.writeText(content)
      setCopiedContributionId(id)
      window.setTimeout(() => setCopiedContributionId((current) => current === id ? '' : current), 1600)
    } catch (cause) {
      setError('复制陈词失败：' + String((cause as Error)?.message || cause))
    }
  }

  return (
    <div className="gp5-shell" data-testid="gp5-issue">
      <header className="gp5-issue-head gp5-desk-header">
        <button type="button" className="gp5-back" onClick={onBack} aria-label="返回众神殿"><span aria-hidden="true">←</span>众神殿</button>
        <div className="gp5-issue-title">
          <div className="gp5-issue-heading"><span>圆桌工作台 · 第 {shownRound} 轮</span><h1>{session.title}</h1></div>
          <span className={'gp5-status ' + v5StatusClass(session.status)}><i />{V5_STATUS_LABEL[session.status]}</span>
        </div>
        <div className="gp5-issue-actions">
          <button type="button" className="gp5-btn is-quiet" onClick={exportMd} disabled={busy}>导出纪要</button>
          {resumable ? <button type="button" className="gp5-btn is-primary" onClick={() => void resume()} disabled={busy}>{session.status === 'briefing' ? '开始' : '继续运行'}</button> : null}
          {!doesNotNeedClose(session.status) ? <button type="button" className="gp5-btn" onClick={() => setClosing((v) => !v)} disabled={busy}>手动收口</button> : null}
          {session.config.untilConsensus && !session.config.untilConsensusWaived && session.status === 'running' ? (
            <button
              type="button" className="gp5-btn" data-testid="gp5-waive" disabled={busy}
              title="未达全员一致也可收口：豁免后主席会带缺口落终局，本场标记为部分共识"
              onClick={() => void act(async () => { await api('waive', { id: session.id }) })}
            >带缺口收口</button>
          ) : null}
          {!['completed', 'cancelled'].includes(session.status) ? <button type="button" className="gp5-btn is-danger" onClick={() => void cancel()} disabled={busy}>终止</button> : null}
        </div>
      </header>
      {error ? <div className="gp5-error-strip" role="alert">{error}</div> : null}
      <main className="gp5-canvas gp5-desk-canvas">
        <div className="gp5-canvas-inner gp5-desk-inner">
          <section className="gp5-command-deck" data-testid="gp5-decision-brief" aria-labelledby="gp5-decision-headline">
            <div className="gp5-brief-lead">
              <div className="gp5-overline">
                <span className="gp5-overline-mark"><V5NetworkIcon /></span>
                <span>场次简报</span>
                <i className={'gp5-live-dot' + (!replaying && anyLive ? ' is-live' : '')} aria-hidden="true" />
                <span>{replaying ? '历史回放' : anyLive ? `${activeNodeCount} 个 Agent 在播` : V5_STATUS_LABEL[session.status]}</span>
              </div>
              <h2 id="gp5-decision-headline" aria-live="polite">{headline}</h2>
              <p>{decisionDetail}</p>
              <div className="gp5-brief-meta">
                <span className="gp5-chip">{session.config.workspaceTitle || '未绑定工作空间'}</span>
                <span className="gp5-chip" data-testid="gp5-round-chip">第 {shownRound} 轮 · 不限轮次</span>
                <span className="gp5-chip">{pantheonPathLabel((session.config.path || 'independent') as PantheonPath)}</span>
                {session.config.budgetMinutes ? <span className="gp5-chip">预算 {session.config.budgetMinutes} 分</span> : null}
              </div>
            </div>
            <dl className="gp5-pulse-grid" aria-label="本场关键指标">
              <div className="gp5-pulse-item">
                <dt>席位回执</dt>
                <dd><strong>{roundResponders}</strong><span>/{totalSeats}</span></dd>
                <small>第 {shownRound} 轮已有正式陈词</small>
              </div>
              <div className="gp5-pulse-item">
                <dt>正式论证</dt>
                <dd><strong>{roundContributions.length}</strong><span>条</span></dd>
                <small>全场累计 {cs.length} 条可追溯记录</small>
              </div>
              <div className="gp5-pulse-item">
                <dt>未解分歧</dt>
                <dd><strong>{openIssues.length}</strong><span>项</span></dd>
                <small>{blockingIssueCount ? `${blockingIssueCount} 项正在阻塞收口` : '当前没有阻塞项'}</small>
              </div>
              {hasVerdict ? (
                <div className="gp5-pulse-item">
                  <dt>建议行动</dt>
                  <dd><strong>{proposedActions.length}</strong><span>项</span></dd>
                  <small>{addressedCoverage ? `验收目标已覆盖 ${addressedCoverage}/${coverage.length}` : '结论已形成，等待执行'}</small>
                </div>
              ) : (
                <div className="gp5-pulse-item">
                  <dt>当前在播</dt>
                  <dd><strong>{activeNodeCount}</strong><span>席</span></dd>
                  <small>{chairLive ? '主席正在汇总本轮判断' : anyLive ? '席位执行进度实时更新' : '等待下一次点名'}</small>
                </div>
              )}
            </dl>
          </section>

          <div className="gp5-action-zone">
            {session.status === 'waiting_input' && session.pendingQuestion ? (
              <section className="gp5-control is-warn" data-testid="gp5-control">
                <div className="gp5-control-head"><span className="gp5-status is-warn"><i />等待用户</span><b>{session.pendingQuestion.seatName || v5SeatName(seats, session.pendingQuestion.seatId || '', session)}</b></div>
                <p>{session.pendingQuestion.question}{session.pendingQuestion.default ? ' · 建议默认：' + session.pendingQuestion.default : ''}</p>
                <div className="gp5-control-row"><textarea rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="回答后，流程会从当前轮继续…" aria-label="回答 Agent 的问题" /><button type="button" className="gp5-btn is-primary" onClick={() => void sendAnswer()} disabled={!answer.trim() || busy}>回答并继续</button></div>
              </section>
            ) : null}
            {session.status === 'paused' && session.gatePending ? (
              <section className="gp5-control is-warn" data-testid="gp5-control">
                <div className="gp5-control-head"><span className="gp5-status is-warn"><i />轮间停车</span><b>等待人工放行</b></div>
                <p>{session.gateReason || '当前轮已经收束，放行后进入下一轮。'}</p>
                <div style={{ marginTop: 9 }}><button type="button" className="gp5-btn is-primary" onClick={() => void gate()} disabled={busy}>放行下一轮</button></div>
              </section>
            ) : null}
            {resumable ? (
              <section className="gp5-control is-warn" data-testid="gp5-control">
                <div className="gp5-control-head"><span className="gp5-status is-warn"><i />流程已停</span><b>{V5_STATUS_LABEL[session.status]}</b></div>
                <p>{session.error || (session.status === 'briefing' ? '本场尚未开始点名。' : '保留已有会话与发言，可以从当前待办位置继续。')}</p>
                <div style={{ marginTop: 9 }}><button type="button" className="gp5-btn is-primary" onClick={() => void resume()} disabled={busy}>{busy ? '正在恢复…' : session.status === 'briefing' ? '开始议事' : '继续运行'}</button></div>
              </section>
            ) : null}
            {closing && !doesNotNeedClose(session.status) ? (
              <section className="gp5-control" data-testid="gp5-manual-close">
                <div className="gp5-control-head"><b>手动收口</b></div><p>小结会成为 Verdict summary，并仍遵守共识门与覆盖度留痕。共识停机场未达全员一致时会被拒绝——勾选「带缺口收口」豁免后放行，本场标记为部分共识。</p>
                {session.config.untilConsensus && !session.config.untilConsensusWaived ? (
                  <label className="gp5-toggle" style={{ marginTop: 8 }}><Checkbox checked={closeWaive} onChange={setCloseWaive} /><span><b>带缺口收口</b><small>豁免共识门，本场标记为部分共识。</small></span></label>
                ) : null}
                <div className="gp5-control-row"><textarea rows={2} value={closeSummary} onChange={(e) => setCloseSummary(e.target.value)} placeholder="写清楚为什么现在收口、核心结论是什么…" aria-label="手动收口小结" /><button type="button" className="gp5-btn is-primary" onClick={() => void complete()} disabled={!closeSummary.trim() || busy}>确认收口</button></div>
              </section>
            ) : null}
          </div>

          <nav className="gp5-workspace-nav" aria-label="众神殿工作区视图">
            <button type="button" className="gp5-workspace-tab" aria-pressed={workspaceView === 'arena'} onClick={() => setWorkspaceView('arena')}>
              <span>会场态势</span><small>{roundResponders}/{totalSeats}</small>
            </button>
            <button type="button" className="gp5-workspace-tab" aria-pressed={workspaceView === 'arguments'} onClick={() => setWorkspaceView('arguments')}>
              <span>论证阅读</span><small>{roundContributions.length} 条</small>
            </button>
            <button type="button" className="gp5-workspace-tab" aria-pressed={workspaceView === 'decision'} onClick={() => setWorkspaceView('decision')}>
              <span>决议与分歧</span><small>{hasVerdict ? (session.signoff ? '已签注' : '待签注') : `${openIssues.length} 未决`}</small>
            </button>
            <span className="gp5-workspace-nav-note">切换视图不会改变轮次；长内容只在当前面板内滚动</span>
          </nav>

          <div className={'gp5-desk-grid is-' + workspaceView}>
            <div className="gp5-desk-main">
              {workspaceView === 'arena' ? (
                <section className="gp5-flow-card gp5-round-board" data-testid="gp5-flow" aria-labelledby="gp5-round-board-title">
                <header className="gp5-round-board-head">
                  <div>
                    <div className="gp5-overline"><i className={'gp5-live-dot' + (!replaying && anyLive ? ' is-live' : '')} aria-hidden="true" /><span>本轮会场</span></div>
                    <h2 id="gp5-round-board-title">第 {shownRound} 轮 · {replaying ? '历史回放' : anyLive ? '实时推进' : '收束状态'}</h2>
                  </div>
                  <span className="gp5-chip">{replaying ? '只还原当轮，不提前显示后续结论' : hasVerdict ? '结论已沉淀' : '点击席位打开完整原生会话'}</span>
                </header>
                <div className="gp5-round-dock">
                  <div className="gp5-rounds" role="group" aria-label="按轮回放">
                    <span className="gp5-rounds-label">轮次轨道</span>
                    {Array.from({ length: activeRound }, (_, i) => i + 1).map((r) => (
                      <button key={r} type="button" className={'gp5-round' + (doneRounds.has(r) ? ' is-done' : '') + (r === activeRound ? ' is-current' : '') + (r === shownRound ? ' is-selected' : '')} data-testid="gp5-round" onClick={() => setSelectedRound(r)}>{r}</button>
                    ))}
                  </div>
                  <span className="gp5-round-summary">{selectedRound && selectedRound !== activeRound ? '回看第 ' + selectedRound + ' 轮 · ' + cs.filter((c) => c.round === selectedRound).length + ' 次发言' : anyLive ? '实时跟随当前轮' : session.status === 'completed' ? '选择轮次查看当时的发言与连线' : '等待下一动作'}</span>
                </div>
                <div className="gp5-flow">
                  <div className="gp5-flow-grid">
                    <div className="gp5-flow-source" data-testid="gp5-source-node">
                      <small>议题输入</small><b>{session.title}</b>
                      <p>{session.config.seats.length} 个参会 Agent · 主席 独立主对话<br />公开观点 {cs.length} · 人工输入 {(session.notes || []).length}</p>
                    </div>
                    <div className="gp5-lanes">
                      {session.config.seats.map((id) => {
                        const row = seats.find((s) => s.id === id)
                        const run = replaying ? null : live[id]
                        const current = cs.filter((c) => c.seatId === id && c.round === shownRound)
                        const all = cs.filter((c) => c.seatId === id)
                        const failed = (session.failedRuns || []).filter((f) => f.seatId === id && f.round === shownRound)
                        const currentTrace = run?.trace || []
                        const runningTool = [...currentTrace].reverse().find((x) => x.status === 'running' && (x.type === 'tool' || x.type === 'command'))
                          || [...currentTrace].reverse().find((x) => x.status === 'running')
                        const latestContent = current.length ? current[current.length - 1].content : ''
                        const absentReason = !run && !current.length ? session.seatAbsent?.[id + '@' + shownRound] : undefined
                        const stateText = run ? (run.phase || '正在执行') : current.length ? '本轮已返回' : replaying ? '本轮无发言' : absentReason ? '本轮缺席' : session.status === 'waiting_input' && session.pendingQuestion?.seatId === id ? '等待用户回答' : failed.length ? '本轮失败' : row?.available === false ? '当前离线' : all.length ? '已有会话记录' : '候场'
                        const subline = run ? (runningTool?.label || run.phase || '正在建立会话') : latestContent ? plainPreview(latestContent, 54) : absentReason ? plainPreview(absentReason, 54) : row?.available === false ? (row.reason || '不可用') : '等待下一次点名'
                        return (
                          <div key={id} className={'gp5-lane' + (run ? ' is-live' : '')} style={{ '--seat-hue': SEAT_HUE[id] || 'var(--gp5-brand)' } as CSSProperties}>
                            <button type="button" className={'gp5-agent-node' + (run ? ' is-live' : '') + (dissentSeats.has(id) ? ' is-dissent' : '') + (row?.available === false ? ' is-off' : '')} data-testid="gp5-agent-node" data-seat-id={id} onClick={() => onAgentSeat(id)} aria-pressed={agentSeat === id}>
                              <SeatMedal seatId={id} live={Boolean(run)} />
                              <span className="gp-node-copy"><strong>{v5SeatName(seats, id, session)}</strong><span>{subline}</span><small>{run ? '正在执行 · ' + fmtTraceSpan(Math.max(0, now - run.startedAt)) : stateText + ' · ' + (row?.model || all.length + ' 次发言')}</small></span>
                              <span className="gp5-node-side"><span className={'gp5-status ' + (run ? 'is-running' : current.length ? 'is-completed' : failed.length ? 'is-failed' : '')}><i />{run ? '执行中' : current.length ? '已返回' : failed.length ? '失败' : absentReason ? '缺席' : '候场'}</span><span className="gp5-node-open">原生会话 →</span></span>
                            </button>
                          </div>
                        )
                      })}
                    </div>
                    <div className={'gp5-flow-result' + (!replaying && chairLive ? ' is-live' : !replaying && hasVerdict ? ' is-verdict' : ' is-ready')} data-testid="gp5-result-node">
                      <small>{replaying ? '历史回放' : hasVerdict ? '终局结论' : '汇总 / 裁决'}</small>
                      <b>{replaying ? '第 ' + shownRound + ' 轮执行切片' : hasVerdict ? String(session.verdict?.summary || '').slice(0, 88) : chairLive ? (chairLive.phase || '主席主持中') : '等待主席主持'}</b>
                      <p title={session.orchestration?.reason || ''}>{replaying ? '只显示该轮真实发言与在途状态，不提前泄漏后续结论。' : hasVerdict ? (session.signoff ? '已签注 · Verdict 已锁定版本' : '待用户确认与签注') : (DRIVER_LABEL[session.orchestration?.driver || 'chairman'] || DRIVER_LABEL.chairman)}<br />保留分歧 {openIssues.length} 条</p>
                    </div>
                  </div>
                </div>
                </section>
              ) : null}

              {workspaceView === 'arguments' ? (
                <section className="gp5-arguments" data-testid="gp5-arguments" aria-labelledby="gp5-arguments-title">
                <header className="gp5-arguments-head">
                  <div>
                    <div className="gp5-overline"><span>论证阅读</span></div>
                    <h2 id="gp5-arguments-title">第 {shownRound} 轮正式陈词</h2>
                    <p>左侧按席位定位观点，右侧阅读 Markdown 全文；完整工具过程仍留在各席原生会话。</p>
                  </div>
                  <span className="gp5-chip">{roundContributions.length} 条正式记录</span>
                </header>
                {roundContributions.length ? (
                  <>
                    <div className="gp5-argument-toolbar">
                      <div className="gp5-argument-lens" role="group" aria-label="筛选陈词类型">
                        <button type="button" aria-pressed={argumentLens === 'all'} onClick={() => setArgumentLens('all')}>全部 {orderedRoundContributions.length}</button>
                        <button type="button" aria-pressed={argumentLens === 'members'} onClick={() => setArgumentLens('members')}>席位陈词 {memberCount}</button>
                        <button type="button" aria-pressed={argumentLens === 'chair'} onClick={() => setArgumentLens('chair')}>主席收声 {chairCount}</button>
                      </div>
                      <label className="gp5-argument-search">
                        <span className="gp5-sr-only">搜索本轮陈词</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.2 4.2" /></svg>
                        <input value={argumentQuery} onChange={(event) => setArgumentQuery(event.target.value)} placeholder="搜索席位、观点或协议…" aria-label="搜索本轮陈词" />
                      </label>
                    </div>
                    <div className="gp5-argument-workspace">
                      <div className="gp5-argument-index" role="list" aria-label="本轮陈词索引">
                        {visibleContributions.length ? visibleContributions.map((c) => {
                          const phaseLabel = c.phase === 'moderation' ? (c.purpose === 'verdict' ? '终局汇总' : '主席小结') : c.phase === 'opening' ? '开场陈词' : '讨论陈词'
                          const active = focusedContribution?.id === c.id
                          const consensus = c.protocol?.consensus ? (c.protocol.consensus === 'yes' ? '共识一致' : '仍有分歧') : ''
                          return (
                            <button
                              key={c.id} type="button" role="listitem"
                              className={'gp5-argument-card' + (active ? ' is-active' : '')}
                              data-testid="gp5-argument-card" data-seat-id={c.seatId}
                              aria-pressed={active} onClick={() => setFocusContributionId(c.id)}
                              style={{ '--seat-hue': SEAT_HUE[c.seatId] || 'var(--gp5-brand)' } as CSSProperties}
                            >
                              <SeatMedal seatId={c.seatId} size="sm" />
                              <span className="gp5-argument-item-copy">
                                <span className="gp5-argument-item-top"><b>{c.seatName || v5SeatName(seats, c.seatId, session)}</b><em>{phaseLabel}</em></span>
                                <span className="gp5-argument-item-preview">{plainPreview(c.content, 116)}</span>
                                <small>{fmtTime(c.createdAt)}{consensus ? ' · ' + consensus : ''}</small>
                              </span>
                            </button>
                          )
                        }) : <div className="gp5-argument-nomatch">没有符合条件的陈词。换个关键词，或切回「全部」。</div>}
                      </div>
                      <div className="gp5-argument-reader">
                        {focusedContribution ? (() => {
                          const c = focusedContribution
                          const phaseLabel = c.phase === 'moderation' ? (c.purpose === 'verdict' ? '终局汇总' : '主席小结') : c.phase === 'opening' ? '开场陈词' : '讨论陈词'
                          const protocol = c.protocol || {}
                          return (
                            <article className="gp5-argument-document" data-testid="gp5-argument-document" data-contribution-id={c.id} data-seat-id={c.seatId} style={{ '--seat-hue': SEAT_HUE[c.seatId] || 'var(--gp5-brand)' } as CSSProperties}>
                              <header className="gp5-document-head">
                                <div className="gp5-document-identity">
                                  <SeatMedal seatId={c.seatId} />
                                  <div><small>{phaseLabel}</small><h3>{c.seatName || v5SeatName(seats, c.seatId, session)}</h3></div>
                                </div>
                                <div className="gp5-document-actions">
                                  <time>{fmtTime(c.createdAt)}</time>
                                  <button type="button" className="gp5-document-copy" onClick={() => void copyArgument(c.content, c.id)}>{copiedContributionId === c.id ? '已复制' : '复制全文'}</button>
                                </div>
                              </header>
                              <div className="gp5-document-origin">
                                <code>{c.id}</code>
                                {c.durationMs ? <span className="gp5-chip">历时 {fmtTraceSpan(c.durationMs)}</span> : null}
                                {c.usage?.steps ? <span className="gp5-chip">{c.usage.steps} 步</span> : null}
                              </div>
                              <div className="gp5-argument-body"><MarkdownText text={c.content} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} /></div>
                              <footer>
                                {protocol.consensus ? <span className="gp5-chip">共识 {protocol.consensus === 'yes' ? '一致' : '仍有分歧'}</span> : null}
                                {protocol.confidence ? <span className="gp5-chip">置信度 {protocol.confidence}</span> : null}
                                {protocol.residual ? <span className="gp5-chip">剩余分歧 {protocol.residual}</span> : null}
                                {protocol.discussionAct ? <span className="gp5-chip">动作 {protocol.discussionAct}</span> : null}
                              </footer>
                            </article>
                          )
                        })() : <div className="gp5-argument-no-document">选择左侧一条陈词开始阅读。</div>}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="gp5-arguments-empty">本轮尚未产生正式陈词。</div>
                )}
                </section>
              ) : null}
            </div>

            <aside className="gp5-decision-rail" aria-label="决策摘要">
              <section
                className={'gp5-rail-card gp5-outcome-card' + (hasVerdict ? ' gp5-verdict-band' : '')}
                data-testid={hasVerdict ? 'gp5-verdict-band' : 'gp5-outcome-live'}
              >
                <header className="gp5-rail-card-head">
                  <div>
                    <div className="gp5-overline"><span>{hasVerdict ? '决议资产' : '场次焦点'}</span></div>
                    <h2>{hasVerdict ? '终局结论' : '当前正在发生什么'}</h2>
                  </div>
                  <span className={'gp5-status ' + v5StatusClass(session.status)}><i />{hasVerdict ? (session.signoff ? '已签注' : '待签注') : V5_STATUS_LABEL[session.status]}</span>
                </header>
                {hasVerdict ? (
                  <>
                    <div className="gp5-verdict-overview">
                      <div className={'gp5-verdict-summary' + (verdictExpanded ? ' is-expanded' : '')}>
                        <h3>{verdictSummary}</h3>
                      </div>
                      {verdictSummary.length > 140 ? (
                        <button type="button" className="gp5-verdict-toggle" onClick={() => setVerdictExpanded((open) => !open)}>{verdictExpanded ? '收起摘要' : '展开完整摘要'}</button>
                      ) : null}
                      {verdictRecommendation ? (
                        <div className="gp5-verdict-recommendation"><span>建议采用</span><p>{verdictRecommendation}</p></div>
                      ) : null}
                      <div className="gp5-verdict-facts">
                        <span className="gp5-chip">覆盖 {coverage.length} 项</span>
                        <span className="gp5-chip">行动 {proposedActions.length} 项</span>
                        {session.signoff ? <span className="gp5-chip">已签注</span> : <span className="gp5-signoff"><input value={signoffNote} onChange={(e) => setSignoffNote(e.target.value)} placeholder="签注附注（可选）" aria-label="签注附注" /><button type="button" className="gp5-btn is-primary" onClick={() => void sign()} disabled={busy}>签注结论</button></span>}
                      </div>
                    </div>
                    {proposedActions.length ? (
                      <>
                        <span className="gp5-rail-section-title" style={{ padding: '0 18px 8px' }}>建议行动</span>
                        <div className="gp5-action-list">
                          {proposedActions.map((item, index) => (
                            <article key={item.id || index} className="gp5-action-item">
                              <i>{String(index + 1).padStart(2, '0')}</i>
                              <div>
                                <strong>{item.action || '未命名行动'}</strong>
                                {item.rationale ? <p>{item.rationale}</p> : null}
                                {(item.suggestedOwner || item.risk || item.acceptanceEvidence) ? (
                                  <small>
                                    {item.suggestedOwner ? <span>负责 {item.suggestedOwner}</span> : null}
                                    {item.risk ? <span>风险 {item.risk}</span> : null}
                                    {item.acceptanceEvidence ? <span>验收 {item.acceptanceEvidence}</span> : null}
                                  </small>
                                ) : null}
                              </div>
                            </article>
                          ))}
                        </div>
                      </>
                    ) : null}
                    {(conditions.length || risks.length || disagreements.length) ? (
                      <details className="gp5-rail-disclosure">
                        <summary>成立条件、风险与未决项 <span>{conditions.length + risks.length + disagreements.length}</span></summary>
                        <div className="gp5-rail-disclosure-body">
                          <ul className="gp5-fact-list">
                            {conditions.map((item, index) => <li key={'condition-' + index}><strong>成立条件</strong>{item}</li>)}
                            {risks.map((item, index) => <li key={'risk-' + index}><strong>风险</strong>{item}</li>)}
                            {disagreements.map((item, index) => <li key={'disagreement-' + index}><strong>保留分歧</strong>{item}</li>)}
                          </ul>
                        </div>
                      </details>
                    ) : null}
                    {coverage.length ? (
                      <details className="gp5-rail-disclosure">
                        <summary>验收覆盖 · {addressedCoverage}/{coverage.length}</summary>
                        <div className="gp5-rail-disclosure-body">
                          <div className="gp5-coverage-list">
                            {coverage.map((item, index) => (
                              <div key={index} className="gp5-coverage-row"><div><b>{item.criterion || '未命名验收项'}</b>{item.note || item.status || '已处理'}</div></div>
                            ))}
                          </div>
                        </div>
                      </details>
                    ) : null}
                  </>
                ) : (
                  <div className="gp5-focus-panel">
                    <p>{decisionDetail}</p>
                    <div className="gp5-focus-steps" aria-label="本轮推进步骤">
                      <div className={'gp5-focus-step' + (roundResponders ? ' is-done' : '')}><i aria-hidden="true" /><b>席位形成正式陈词</b><em>{roundResponders}/{totalSeats} 已回执</em></div>
                      <div className={'gp5-focus-step' + (chairSettled ? ' is-done' : chairLive ? ' is-live' : '')}><i aria-hidden="true" /><b>独立主席收束本轮</b><em>{chairSettled ? '已收声' : chairLive ? '主持中' : '待开始'}</em></div>
                      <div className="gp5-focus-step"><i aria-hidden="true" /><b>形成结论并交由你签注</b><em>{hasVerdict ? '已形成' : '尚未形成'}</em></div>
                    </div>
                  </div>
                )}
              </section>

              <section className="gp5-rail-card" data-testid="gp5-issues">
                <header className="gp5-rail-card-head">
                  <div><div className="gp5-overline"><span>分歧台账</span></div><h2>还没解开的分歧</h2></div>
                  <span className="gp5-issue-count" aria-label={`${openIssues.length} 条未解分歧`}>{openIssues.length}</span>
                </header>
                {sortedOpenIssues.length ? (
                  <div className="gp5-issue-list">
                    {sortedOpenIssues.map((issue) => (
                      <article key={issue.id} className={'gp5-issue-row' + (issue.blocking ? ' is-blocking' : '')}>
                        <div className="gp5-issue-row-head"><span>{issue.blocking ? '阻塞收口' : issue.status === 'dissent' ? '保留异议' : '待闭合'}</span><small>R{issue.lastSeenIn || issue.round} · {issue.seatName || v5SeatName(seats, issue.seatId || '', session)}</small></div>
                        <strong>{issue.summary}</strong>
                        <dl>
                          {issue.disposition ? <div><dt>当前处置</dt><dd>{issue.disposition}</dd></div> : null}
                          {issue.verification ? <div><dt>下一步</dt><dd>{issue.verification}</dd></div> : null}
                          {issue.flipCondition ? <div><dt>翻转条件</dt><dd>{issue.flipCondition}</dd></div> : null}
                          {issue.challengedClaim ? <div><dt>争点</dt><dd>{issue.challengedClaim}</dd></div> : null}
                        </dl>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="gp5-issues-empty"><i aria-hidden="true">✓</i><div><strong>当前没有未闭合分歧</strong><p>新分歧一旦进入台账，会连同阻塞级别、翻转条件和下一步核验出现在这里。</p></div></div>
                )}
                {resolvedIssues.length ? (
                  <details className="gp5-rail-disclosure">
                    <summary>已闭合记录 <span>{resolvedIssues.length}</span></summary>
                    <div className="gp5-rail-disclosure-body">
                      <ul className="gp5-fact-list">
                        {resolvedIssues.map((issue) => <li key={issue.id}><strong>{issue.summary}</strong>{issue.resolutionEvidence || issue.disposition || `已在第 ${issue.resolvedIn || issue.round} 轮闭合`}</li>)}
                      </ul>
                    </div>
                  </details>
                ) : null}
              </section>

              {(session.notes || []).length ? (
                <section className="gp5-rail-card" data-testid="gp5-notes">
                  <header className="gp5-rail-card-head">
                    <div><div className="gp5-overline"><span>人工输入</span></div><h2>你在会中的介入</h2></div>
                    <span className="gp5-issue-count">{session.notes.length}</span>
                  </header>
                  <div className="gp5-rail-compact-list">
                    {session.notes.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 4).map((note) => (
                      <blockquote key={note.id} className="gp5-rail-compact-item">
                        <b>{note.kind === 'answer' ? '回答' : note.kind === 'ask' ? '向席位提问' : note.kind === 'gate' ? '人工放行' : '补充说明'} · {fmtTime(note.createdAt)}</b>
                        {note.text}
                      </blockquote>
                    ))}
                  </div>
                </section>
              ) : null}

              {(session.warnings || []).length ? (
                <section className="gp5-rail-card" data-testid="gp5-warnings">
                  <header className="gp5-rail-card-head">
                    <div><div className="gp5-overline"><span>运行提醒</span></div><h2>需要留意的过程信号</h2></div>
                    <span className="gp5-issue-count">{session.warnings!.length}</span>
                  </header>
                  <ul className="gp5-rail-warning-list">{session.warnings!.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
                </section>
              ) : null}
            </aside>
          </div>
        </div>
      </main>
    </div>
  )
}

const doesNotNeedClose = (status: SessionStatus) => status === 'completed' || status === 'cancelled'

const pantheonRoomIds = new Set<string>()
let gateCtx: unknown = null
const pantheonRoomSubscribers = new Map<string, Set<(session: SessionDetail) => void>>()
const pantheonChildBaselines = new Map<string, number>()
const pantheonTopologyOpened = new Set<string>()
const waitForUi = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function subagentChatAddress(rootSessionId: string, childSessionId: string, mode: DshSeatSession['mode'] = 'continuable') {
  if (mode === 'root') return `dsh-resource://subagentchat/session/${encodeURIComponent(rootSessionId)}`
  const query = new URLSearchParams({ parent: rootSessionId, mode })
  return `dsh-resource://subagentchat/session/${encodeURIComponent(childSessionId)}?${query.toString()}`
}

function subscribePantheonRoom(rootSessionId: string, listener: (session: SessionDetail) => void) {
  let bucket = pantheonRoomSubscribers.get(rootSessionId)
  if (!bucket) {
    bucket = new Set()
    pantheonRoomSubscribers.set(rootSessionId, bucket)
  }
  bucket.add(listener)
  return () => {
    bucket?.delete(listener)
    if (bucket?.size === 0) pantheonRoomSubscribers.delete(rootSessionId)
  }
}

function publishPantheonRoom(session: SessionDetail | null | undefined) {
  const rootSessionId = String(session?.dshRoom?.rootSessionId || '')
  if (!rootSessionId || !session) return
  pantheonRoomIds.add(rootSessionId)
  for (const listener of [...(pantheonRoomSubscribers.get(rootSessionId) || [])]) {
    try { listener(session) } catch { /* 单个订阅方的 UI 错误不影响议题主流程 */ }
  }
}

function armPantheonTopologyWatch(rootSessionId: string) {
  if (!rootSessionId || pantheonTopologyOpened.has(rootSessionId)) return
  // 众神模式新建的会场从 0 个子席开始；若首轮轮询已经看到子席（启动竞态），
  // 也必须把这次「父对话派生子代理」识别成 0 → N 的结果并展开原生拓扑。
  if (!pantheonChildBaselines.has(rootSessionId)) pantheonChildBaselines.set(rootSessionId, 0)
}

function pantheonExternalChildCount(session: SessionDetail, rootSessionId: string) {
  let count = 0
  for (const seat of Object.values(session?.dshRoom?.seats || {})) {
    if (seat && typeof seat.sessionId === 'string' && seat.sessionId && seat.sessionId !== rootSessionId) count += 1
  }
  return count
}

function openNativeSubagentTopology(rootSessionId: string): boolean {
  const ctx = gateCtx as { get?: (name: string) => unknown } | null
  try {
    const better = ctx?.get?.('betterSidebar') as {
      isTabEnabled?: (id: string) => boolean
      openTab?: (seed: { type: string; title?: string }, scope?: { sessionId: string }) => void
    } | undefined
    // 用户明确在 better-sidebar 设置里关掉「任务管理」时尊重其偏好。
    if (better?.isTabEnabled?.('subagent') === false) return false
    if (typeof better?.openTab === 'function') {
      // 不传 reveal:false：众神殿要求父对话派生子席时直接把原生拓扑带到眼前。
      better.openTab({ type: 'subagent', title: '任务管理' }, { sessionId: rootSessionId })
      return true
    }
    const sidebar = ctx?.get?.('sidebarRight') as {
      mounted?: { getSnapshot?: () => string | undefined }
      openResource?: (address: string, options?: Record<string, unknown>) => void
    } | undefined
    if (sidebar?.mounted?.getSnapshot?.() === rootSessionId && typeof sidebar.openResource === 'function') {
      sidebar.openResource('sidebar://subagent', { kind: 'subagent', revealIfOpened: true })
      return true
    }
  } catch (error) {
    console.warn('[gaea-pantheon] 自动打开原生子代理拓扑失败：' + String((error as Error)?.message || error))
  }
  return false
}

function considerPantheonTopology(session: SessionDetail) {
  const rootSessionId = String(session?.dshRoom?.rootSessionId || '')
  if (!rootSessionId) return
  const childCount = pantheonExternalChildCount(session, rootSessionId)
  const baseline = pantheonChildBaselines.get(rootSessionId)
  if (baseline === undefined) {
    // 首次看到存量会场（含重开旧议题）只建立基线，不把历史子席当成刚派发。
    pantheonChildBaselines.set(rootSessionId, childCount)
    return
  }
  if (childCount <= baseline) return
  pantheonChildBaselines.set(rootSessionId, childCount)
  if (pantheonTopologyOpened.has(rootSessionId)) return
  pantheonTopologyOpened.add(rootSessionId)
  openNativeSubagentTopology(rootSessionId)
}

const PANTHEON_DOCK_STYLE = `
[data-composer-dock]:has([data-gp5-seat-dock-host]){flex-wrap:wrap;gap:4px}
[data-gp5-seat-dock-host]{flex:1 1 100%;display:flex;justify-content:center;min-width:0;padding-top:2px}
.gp5-seat-dock{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;width:min(100%,780px);max-width:100%;min-width:0;color:var(--dsw-alias-label-primary);font-family:var(--font-sans,"Noto Sans SC","Microsoft YaHei UI",sans-serif);font-size:11px}
.gp5-seat-dock *{box-sizing:border-box}
.gp5-seat-dock button,.gp5-seat-dock select{font:inherit}
.gp5-seat-dock button{cursor:pointer}
.gp5-seat-dock button:disabled{cursor:not-allowed}
.gp5-seat-dock-summary{min-width:280px;max-width:100%;display:flex;align-items:center;gap:9px;min-height:50px;padding:6px 12px 6px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:18px;color:inherit;background:var(--dsw-alias-bg-layer-1);text-align:left;box-shadow:0 18px 42px -30px color-mix(in srgb,var(--dsw-alias-tooltip-bg) 32%,transparent),inset 0 1px 0 color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 20%,transparent);transition:border-color 160ms cubic-bezier(.22,1,.36,1),background-color 160ms cubic-bezier(.22,1,.36,1),transform 160ms cubic-bezier(.22,1,.36,1)}
.gp5-seat-dock-summary:hover,.gp5-seat-dock-summary[aria-expanded="true"]{border-color:var(--dsw-alias-border-l4);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,var(--dsw-alias-bg-layer-2));transform:translateY(-1px)}
.gp5-seat-dock-summary:active{transform:translateY(0) scale(.99)}
.gp5-seat-dock-summary-mark{display:grid;place-items:center;width:36px;height:36px;flex:none;border-radius:10px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-layer-2))}
.gp5-seat-dock-summary-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.gp5-seat-dock-summary-copy b{font-size:11.5px;font-weight:680;line-height:1.25}
.gp5-seat-dock-summary-copy small{overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:9.5px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap}
.gp5-seat-dock-summary-action{margin-left:4px;color:var(--dsw-alias-brand-primary);font-size:10px;font-weight:660;white-space:nowrap}
.gp5-seat-dock-summary:focus-visible,.gp5-seat-dock-seat:focus-visible,.gp5-seat-dock-paths button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.gp5-seat-dock-panel{flex:1 0 100%;display:flex;flex-direction:column;gap:13px;padding:15px;border:1px solid var(--dsw-alias-border-l2);border-radius:18px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 18px 42px -30px color-mix(in srgb,var(--dsw-alias-tooltip-bg) 32%,transparent),inset 0 1px 0 color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 20%,transparent);animation:gp5-dock-settings-in 180ms cubic-bezier(.22,1,.36,1) both}
.gp5-seat-dock-row{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(260px,.9fr);gap:16px;align-items:start}
.gp5-seat-dock-group{min-width:0;display:flex;flex-direction:column;gap:8px}
.gp5-seat-dock-label{color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.035em}
.gp5-seat-dock-seats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp5-seat-dock-seat{min-width:0;display:flex;align-items:center;gap:7px;min-height:46px;padding:5px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);text-align:left;transition:border-color 160ms cubic-bezier(.22,1,.36,1),background-color 160ms cubic-bezier(.22,1,.36,1),opacity 160ms cubic-bezier(.22,1,.36,1)}
.gp5-seat-dock-seat:hover:not(:disabled){border-color:var(--dsw-alias-border-l4);color:var(--dsw-alias-label-primary)}
.gp5-seat-dock-seat.is-on{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 46%,var(--dsw-alias-border-l2));color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-1))}
.gp5-seat-dock-seat.is-off{opacity:.42}
.gp5-seat-dock-mark{display:grid;place-items:center;width:22px;height:22px;flex:none;border-radius:7px;color:var(--dsw-alias-label-primary-inverted);background:var(--dsw-seat-hue,var(--dsw-alias-brand-primary));font-size:8.5px;font-weight:700}
.gp5-seat-dock-seat>span:last-child{min-width:0;display:flex;flex-direction:column;gap:1px}
.gp5-seat-dock-seat b,.gp5-seat-dock-seat small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp5-seat-dock-seat b{font-size:10px;font-weight:680}
.gp5-seat-dock-seat small{color:var(--dsw-alias-label-tertiary);font-size:8px}
.gp5-seat-dock-paths{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}
.gp5-seat-dock-paths button{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:1px;min-height:38px;padding:5px 7px;border:1px solid transparent;border-radius:8px;color:var(--dsw-alias-label-secondary);background:transparent;text-align:left}
.gp5-seat-dock-paths button:hover{color:var(--dsw-alias-label-primary)}
.gp5-seat-dock-paths button.is-selected{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 34%,var(--dsw-alias-border-l2));color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.gp5-seat-dock-paths b{font-size:9.5px;font-weight:680;white-space:nowrap}
.gp5-seat-dock-paths small{overflow:hidden;max-width:100%;color:var(--dsw-alias-label-tertiary);font-size:7.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-seat-dock-fixed{display:flex;align-items:center;gap:9px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:9.5px;line-height:1.55}
.gp5-seat-dock-chair{display:inline-flex;align-items:center;min-height:25px;flex:none;padding:0 8px;border-radius:7px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);font-size:9px;font-weight:680;white-space:nowrap}
.gp5-seat-dock-error{flex:1 0 100%;padding:6px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l2));border-radius:10px;color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-1);font-size:10px;line-height:1.5;text-align:center}
@keyframes gp5-dock-settings-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}
@media (max-width:720px){.gp5-seat-dock-row{grid-template-columns:minmax(0,1fr)}.gp5-seat-dock-fixed{align-items:flex-start;flex-direction:column}}
@media (max-width:560px){.gp5-seat-dock-summary{min-width:0;width:100%}.gp5-seat-dock-summary-action{margin-left:auto}.gp5-seat-dock-panel{padding:14px 11px}}
@media (prefers-reduced-motion:reduce){.gp5-seat-dock-panel{animation:none}.gp5-seat-dock-summary,.gp5-seat-dock-seat{transition:none}}
`

interface PantheonDockProps {
  sessionId?: string
  useSessions?: (selector: (state: any) => any) => any
  useInput?: (selector: (state: any) => any) => any
  useWorkspaces?: (selector: (state: any) => any) => any
  inputActions?: { setDraft?: (text: string) => void }
}

function PantheonComposerDock(props: PantheonDockProps) {
  const sessionId = String(props.sessionId || '')
  const preset = props.useSessions?.((state: any) => String(state?.byId?.[sessionId]?.projectionValues?.agentPreset || '')) || ''
  const cwd = props.useSessions?.((state: any) => String(state?.byId?.[sessionId]?.cwd || '')) || ''
  const draft = String(props.useInput?.((state: any) => state?.draft || '') || '')
  const workspaceItems = props.useWorkspaces?.((state: any) => Array.isArray(state?.items) ? state.items : []) || []
  const [seats, setSeats] = useState<SeatRow[]>([])
  const [roster, setRoster] = useState<string[]>(['gaea', 'codex', 'grok', 'zcode'])
  const [path, setPath] = useState<PantheonPath>('independent')
  const [setupOpen, setSetupOpen] = useState(false)
  const [bound, setBound] = useState(false)
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitRef = useRef<() => void>(() => {})
  const draftRef = useRef(draft)
  draftRef.current = draft

  useEffect(() => {
    if (preset !== 'pantheon' || !sessionId) return
    let cancelled = false
    setChecking(true)
    setError('')
    void (async () => {
      try {
        await api('room', { rootSessionId: sessionId })
        if (cancelled) return
        pantheonRoomIds.add(sessionId)
        syncPantheonTab(true)
        setBound(true)
      } catch {
        try {
          const inv = await api<{ seats: SeatRow[] }>('inventory')
          if (cancelled) return
          setSeats(inv.seats || [])
          const next = (inv.seats || []).filter((s) => s.available).map((s) => s.id)
          if (next.length) {
            setRoster(next)
          }
        } catch (e) {
          if (!cancelled) setError(String((e as Error).message || e))
        }
      } finally {
        if (!cancelled) setChecking(false)
      }
    })()
    return () => { cancelled = true }
  }, [preset, sessionId])

  const seatMap = new Map(seats.map((s) => [s.id, s]))
  const displayIds = seats.length ? seats.map((s) => s.id) : ['gaea', 'codex', 'grok', 'zcode']
  const seatLabel = (id: string) => seatMap.get(id)?.name || ({ gaea: 'Gaea', codex: 'Codex', grok: 'Grok', zcode: 'ZCode' }[id] || id)
  const toggleSeat = (id: string) => {
    setRoster((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
      return next
    })
  }
  const normalizedPath = (value: string) => String(value || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  const workspace = workspaceItems.find((w: PantheonWorkspace) => {
    const root = normalizedPath(w.path)
    const current = normalizedPath(cwd)
    return root && current && (current === root || current.startsWith(root + '/'))
  }) as PantheonWorkspace | undefined
  const submit = async () => {
    const text = draft.trim()
    if (!text) { setError('先在输入框写下议题，再开始议事'); return }
    if (!roster.length) { setError('至少保留一个参与席位'); return }
    if (busy) return
    setBusy(true); setError('')
    const firstLine = text.split(/\r?\n/).map((x) => x.trim()).find(Boolean) || '未命名议题'
    try {
      const started = await api<{ session: SessionDetail }>('start', {
        title: [...firstLine].slice(0, 120).join(''),
        context: text,
        seats: roster,
        path,
        mode: 'roundtable',
        workspaceId: workspace?.workspaceId || '',
        workspaceTitle: workspace?.title || '',
        rootSessionId: sessionId,
      })
      pantheonRoomIds.add(sessionId)
      armPantheonTopologyWatch(sessionId)
      publishPantheonRoom(started?.session)
      props.inputActions?.setDraft?.('')
      syncPantheonTab(true)
      setBound(true)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(false)
    }
  }
  submitRef.current = () => { if (!busy) void submit() }

  useEffect(() => {
    if (preset !== 'pantheon' || !sessionId || bound || checking) return
    const body = [...document.querySelectorAll<HTMLElement>('[data-conversation-session]')]
      .find((element) => element.getAttribute('data-conversation-session') === sessionId)
    const card = body?.querySelector<HTMLElement>('[data-composer-card]')
    if (!card) return
    // 原生发送箭头和 Enter 都进入同一个开场动作。拦截只在空白根尚未绑定会场时
    // 存在；start 成功后 dock 卸载，后续输入恢复为普通主席对话。
    const interceptClick = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const button = target.closest<HTMLButtonElement>('button[aria-busy]')
      if (!button || button.disabled || !card.contains(button) || !draftRef.current.trim()) return
      event.preventDefault()
      event.stopImmediatePropagation()
      submitRef.current()
    }
    const interceptEnter = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
      const target = event.target
      if (!(target instanceof Element) || !target.closest('[data-composer-input]') || !draftRef.current.trim()) return
      event.preventDefault()
      event.stopImmediatePropagation()
      submitRef.current()
    }
    card.addEventListener('click', interceptClick, true)
    card.addEventListener('keydown', interceptEnter, true)
    return () => {
      card.removeEventListener('click', interceptClick, true)
      card.removeEventListener('keydown', interceptEnter, true)
    }
  }, [preset, sessionId, bound, checking])

  if (preset !== 'pantheon' || !sessionId || bound || checking) return null

  return (
    <>
      <style>{PANTHEON_DOCK_STYLE}</style>
      <section className={'gp5-seat-dock' + (setupOpen ? ' is-open' : '')} data-testid="gp5-seat-dock" aria-label="众神殿议事设置" aria-busy={busy}>
        <button
          type="button"
          className="gp5-seat-dock-summary"
          aria-expanded={setupOpen}
          aria-controls="gp5-seat-dock-settings"
          onClick={() => setSetupOpen((open) => !open)}
        >
          <span className="gp5-seat-dock-summary-mark"><V5NetworkIcon /></span>
          <span className="gp5-seat-dock-summary-copy">
            <b>{busy ? '正在开场…' : '众神圆桌'}</b>
            <small>{roster.length} 席 · {pantheonPathLabel(path)} · 独立主席</small>
          </span>
          <span className="gp5-seat-dock-summary-action">{setupOpen ? '收起设置' : '议事设置'}</span>
        </button>
        {setupOpen ? (
          <div className="gp5-seat-dock-panel" id="gp5-seat-dock-settings">
            <div className="gp5-seat-dock-row">
              <div className="gp5-seat-dock-group">
                <span className="gp5-seat-dock-label">参会席位</span>
                <div className="gp5-seat-dock-seats" role="group" aria-label="参与席位">
                  {displayIds.map((id) => {
                    const row = seatMap.get(id)
                    const available = row?.available !== false
                    const on = roster.includes(id)
                    return (
                      <button key={id} type="button" className={'gp5-seat-dock-seat' + (on ? ' is-on' : '') + (available ? '' : ' is-off')} aria-pressed={on} disabled={!available} title={row?.reason || row?.model || seatLabel(id)} onClick={() => toggleSeat(id)}>
                        <span className="gp5-seat-dock-mark" style={{ '--dsw-seat-hue': SEAT_HUE[id] || 'var(--dsw-alias-brand-primary)' } as CSSProperties}>{monogramOf(id)}</span>
                        <span><b>{seatLabel(id)}</b><small>{available ? (row?.model || '已就位') : '当前离线'}</small></span>
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="gp5-seat-dock-group gp5-seat-dock-path-group">
                <span className="gp5-seat-dock-label">讨论路径</span>
                <div className="gp5-seat-dock-paths" role="group" aria-label="众神殿议事路径">
                  {PANTHEON_PATH_OPTIONS.map((option) => (
                    <button key={option.value} type="button" className={path === option.value ? 'is-selected' : ''} aria-pressed={path === option.value} onClick={() => setPath(option.value)}>
                      <b>{option.label}</b><small>{option.note}</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="gp5-seat-dock-fixed">
              <span className="gp5-seat-dock-chair">独立主席 · 主对话</span>
              <span>由 Gaea 的 DeepSeek 主席负责点名、小结与收口，不占用参会席位。不限轮次。</span>
            </div>
          </div>
        ) : null}
        {error ? <span className="gp5-seat-dock-error" role="alert">{error}</span> : null}
      </section>
    </>
  )
}

/**
 * 空白新会话会使用居中的 hero composer，而官方 composer.dock 只在底部
 * composer 形态渲染。这里借官方 hero.options（会话作用域，带 useInput /
 * inputActions）把同一席位设置 portal 到官方 composer 的 dock 内，仍然挂在
 * 标准输入框正下方，不替换也不重画输入框。
 */
function PantheonHeroSeatPortal(props: PantheonDockProps) {
  const sessionId = String(props.sessionId || '')
  const preset = props.useSessions?.((state: any) => String(state?.byId?.[sessionId]?.projectionValues?.agentPreset || '')) || ''
  const [host, setHost] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (preset !== 'pantheon' || !sessionId) { setHost(null); return }
    let mounted = true
    let node: HTMLElement | null = null
    let observer: MutationObserver | null = null
    const attach = (): boolean => {
      if (!mounted) return false
      const body = [...document.querySelectorAll<HTMLElement>('[data-conversation-session]')]
        .find((el) => el.getAttribute('data-conversation-session') === sessionId)
      const dock = body?.querySelector<HTMLElement>('[data-composer-dock]')
      if (!dock) return false
      node = document.createElement('div')
      node.setAttribute('data-gp5-seat-dock-host', '')
      dock.appendChild(node)
      setHost(node)
      return true
    }
    if (!attach()) {
      observer = new MutationObserver(() => { if (attach()) { observer?.disconnect(); observer = null } })
      observer.observe(document.body, { childList: true, subtree: true })
    }
    return () => {
      mounted = false
      observer?.disconnect()
      node?.remove()
      setHost(null)
    }
  }, [preset, sessionId])
  if (!host || preset !== 'pantheon') return null
  return createPortal(<PantheonComposerDock {...props} />, host)
}

async function openPantheonRoot(rootSessionId: string) {
  pantheonRoomIds.add(rootSessionId)
  syncPantheonTab(true)
  const ctx = gateCtx as {
    get?: (name: string) => unknown
  } | null
  const workspace = ctx?.get?.('uiWorkspace') as { openSession?: (id: string) => void } | undefined
  const layout = ctx?.get?.('layout') as { selectPanel?: (id: string | null) => void } | undefined
  workspace?.openSession?.(rootSessionId)
  layout?.selectPanel?.(null)
  await waitForUi(80)
}

function openPantheonLauncher() {
  const ctx = gateCtx as { get?: (name: string) => unknown } | null
  const layout = ctx?.get?.('layout') as { selectPanel?: (id: string | null) => void } | undefined
  layout?.selectPanel?.(PANEL_ID)
}

async function openPantheonSeatConversation(room: { rootSessionId: string; childSessionId: string; mode?: DshSeatSession['mode'] }) {
  // 用户已主动选择某个席位的完整会话：后续 watcher 不再把右栏抢回拓扑页。
  pantheonTopologyOpened.add(room.rootSessionId)
  await openPantheonRoot(room.rootSessionId)
  const ctx = gateCtx as { get?: (name: string) => unknown } | null
  const sidebar = ctx?.get?.('sidebarRight') as {
    mounted?: { getSnapshot?: () => string | undefined }
    openResource?: (address: string, options?: Record<string, unknown>) => void
  } | undefined
  for (let i = 0; i < 30; i += 1) {
    if (sidebar?.mounted?.getSnapshot?.() === room.rootSessionId) break
    await waitForUi(60)
  }
  if (!sidebar?.openResource) throw new Error('DSH 官方右侧边栏服务不可用')
  if (sidebar.mounted?.getSnapshot?.() !== room.rootSessionId) throw new Error('官方右侧边栏尚未挂到当前主席会话')
  sidebar.openResource(
    subagentChatAddress(room.rootSessionId, room.childSessionId, room.mode || 'continuable'),
    { kind: 'subagentchat', preferNewPane: true },
  )
}

async function openPantheonIssueRoom(issueId: string) {
  const room = await api<{ rootSessionId: string }>('prepareRoom', { id: issueId })
  await openPantheonRoot(room.rootSessionId)
  return room
}

function PantheonV5Panel({ sessionId: roomRootId }: { sessionId?: string } = {}) {
  // 众神殿会单独进入阅读态：首次激活「众神殿」页签时把右侧栏折到边轨，
  // 让论证区拿到完整横向空间。只处理进入页签这一拍；用户随后手动展开时，
  // 后续轮询与会话刷新都不会再把右栏抢回去。
  useEffect(() => {
    if (!roomRootId) return
    const ctx = gateCtx as { get?: (name: string) => unknown } | null
    const sidebar = ctx?.get?.('sidebarRight') as {
      isExpanded?: () => boolean
      toggleExpanded?: () => void
    } | undefined
    try {
      if (sidebar?.isExpanded?.() && typeof sidebar.toggleExpanded === 'function') sidebar.toggleExpanded()
    } catch (cause) {
      console.warn('[gaea-pantheon] 折叠右侧栏失败：' + String((cause as Error)?.message || cause))
    }
  }, [roomRootId])
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [seats, setSeats] = useState<SeatRow[]>([])
  const [selected, setSelected] = useState('')
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [reply, setReply] = useState<GetReply | null>(null)
  const [view, setView] = useState<'home' | 'issue'>('home')
  const [agentSeat, setAgentSeat] = useState('')
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [workspaces, setWorkspaces] = useState<PantheonWorkspace[]>(readPantheonWorkspaces())
  const selectedRef = useRef('')
  const workspaceSyncedRef = useRef(false)
  selectedRef.current = selected
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), [])
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const inv = await api<{ sessions: SessionRow[]; seats: SeatRow[] }>('inventory')
        if (cancelled) return
        setSessions(inv.sessions); setSeats(inv.seats); setPhase('ready'); setError('')
        setWorkspaces(readPantheonWorkspaces())
        if (!workspaceSyncedRef.current) {
          workspaceSyncedRef.current = true
          assignPantheonWorkspaces(inv.sessions.map((s) => s.workspaceId || ''))
          setWorkspaces(readPantheonWorkspaces())
          void api<{ attached: unknown[]; skipped: unknown[] }>('syncWorkspaceRooms').catch(() => {})
        }
        const want = selectedRef.current
        if (want) {
          try {
            const d = await api<GetReply>('get', { id: want })
            if (!cancelled) { setDetail(d.session); setReply(d) }
          } catch {
            if (!cancelled) { selectedRef.current = ''; setSelected(''); setDetail(null); setView('home') }
          }
        }
      } catch (e) { if (!cancelled) { setPhase('failed'); setError(String((e as Error).message || e)) } }
    }
    void load(); return () => { cancelled = true }
  }, [refreshKey])
  useEffect(() => {
    if (!roomRootId) return
    let cancelled = false
    void (async () => {
      try {
        const room = await api<GetReply>('room', { rootSessionId: roomRootId })
        if (cancelled) return
        selectedRef.current = room.session.id
        setSelected(room.session.id)
        setDetail(room.session)
        setReply(room)
        setView('issue')
        setPhase('ready')
        setError('')
      } catch (e) {
        if (!cancelled) setError(String((e as Error).message || e))
      }
    })()
    return () => { cancelled = true }
  }, [roomRootId])
  const liveActive = sessions.some((s) => s.status === 'running' || s.status === 'waiting_input')
  useEffect(() => {
    if (!liveActive) return
    const timer = setInterval(() => { if (document.visibilityState === 'visible') setRefreshKey((k) => k + 1) }, 1500)
    return () => clearInterval(timer)
  }, [liveActive])
  const open = useCallback((id: string) => {
    if (roomRootId && selectedRef.current !== id) {
      void openPantheonIssueRoom(id).catch((e) => setError(String((e as Error).message || e)))
      return
    }
    selectedRef.current = id; setSelected(id); setDetail(null); setReply(null); setAgentSeat(''); setView('issue'); setRefreshKey((k) => k + 1)
  }, [roomRootId])
  const back = () => { selectedRef.current = ''; setSelected(''); setDetail(null); setReply(null); setAgentSeat(''); setView('home') }
  const startFromLobby = async (input: PantheonLobbyStart) => {
    const freshWorkspaces = readPantheonWorkspaces()
    const workspace = freshWorkspaces.find((row) => row.workspaceId === input.workspaceId)
      || freshWorkspaces.find((row) => row.assigned)
      || freshWorkspaces[0]
    if (!workspace) throw new Error('还没有可用的工作空间，请先在左侧添加一个工作空间')
    assignPantheonWorkspaces([workspace.workspaceId])
    const ctx = gateCtx as { get?: (name: string) => unknown } | null
    const uiWorkspace = ctx?.get?.('uiWorkspace') as {
      createNamed?: (options: { workspaceId: string; agentPreset?: string }) => Promise<string>
    } | undefined
    if (typeof uiWorkspace?.createNamed !== 'function') throw new Error('原生工作空间暂时无法创建会话')
    const rootSessionId = await uiWorkspace.createNamed({ workspaceId: workspace.workspaceId, agentPreset: 'pantheon' })
    if (!rootSessionId) throw new Error('原生会话没有返回有效编号')
    const firstLine = input.text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || '未命名议题'
    const started = await api<{ session: SessionDetail }>('start', {
      title: [...firstLine].slice(0, 120).join(''),
      context: input.text,
      seats: input.seats,
      path: input.path,
      mode: 'roundtable',
      workspaceId: workspace.workspaceId,
      workspaceTitle: workspace.title || '',
      rootSessionId,
    })
    pantheonRoomIds.add(rootSessionId)
    armPantheonTopologyWatch(rootSessionId)
    publishPantheonRoom(started?.session)
    syncPantheonTab(true)
    await openPantheonRoot(rootSessionId)
  }
  const goHome = () => { back(); openPantheonLauncher() }
  const remove = async (row: SessionRow) => {
    const running = ACTIVE_STATUSES.includes(row.status)
    if (!window.confirm(running ? '「' + row.title + '」正在运行，删除会终止并清除全部会话与归档，确定？' : '删除「' + row.title + '」及其全部会话归档？')) return
    try { await api('remove', { id: row.id }); if (selectedRef.current === row.id) back(); refresh() } catch (e) { setError(String((e as Error).message || e)) }
  }
  const openSeat = useCallback(async (seatId: string) => {
    const issueId = selectedRef.current
    if (!issueId) return
    if (roomRootId) pantheonTopologyOpened.add(roomRootId)
    setAgentSeat(seatId)
    setError('')
    try {
      const room = await api<{ rootSessionId: string; childSessionId: string; mode?: DshSeatSession['mode']; reused?: boolean }>('prepareSeat', { id: issueId, seatId })
      await openPantheonSeatConversation(room)
    } catch (e) {
      setAgentSeat('')
      setError(String((e as Error).message || e))
    }
  }, [])
  return (
    <div className="gp5-root">
      <style>{THEME_STYLE + V5_STYLE + V5_DESK_STYLE}</style>
      {phase === 'failed' ? (
        <div className="gp5-shell"><div className="gp5-home"><div className="gp5-empty" data-testid="gp5-error"><div><h3>众神殿数据面不可用</h3><p>{error}</p><button type="button" className="gp5-btn is-primary" onClick={refresh}>重新连接</button></div></div></div></div>
      ) : phase === 'loading' && view === 'home' ? (
        <div className="gp5-shell"><div className="gp5-home"><div className="gp5-empty"><div><h3>正在载入众神殿…</h3><p>读取议题、会话和 Agent 状态。</p></div></div></div></div>
      ) : view === 'issue' && detail ? <V5IssueCanvas session={detail} reply={reply} seats={seats} agentSeat={agentSeat} onAgentSeat={(id) => void openSeat(id)} onBack={goHome} onRefresh={refresh} />
          : view === 'issue' && selected ? <div className="gp5-shell"><div className="gp5-empty"><div><h3>正在载入议题…</h3></div></div></div>
            : <V5Home sessions={sessions} seats={seats} workspaces={workspaces} onOpen={open} onStart={startFromLobby} onRemove={(row) => void remove(row)} onRefresh={refresh} />}
    </div>
  )
}

// ── 会话头门卫（照 wenxue：pantheon 预设会话自动开「圆桌纪要」页签） ──

let disposeDbTab: (() => void) | null = null

function syncPantheonTab(visible: boolean) {
  if (gateCtx === null) return
  const ctx = gateCtx as { slots?: { register: (...a: unknown[]) => unknown } } | null
  if (visible && disposeDbTab === null && ctx?.slots) {
    disposeDbTab = ctx.slots.register(
      // dsh-context 的「编队」是 order 30；众神殿固定排在它右侧相邻位置。
      { name: 'conversation.view', id: 'pantheon-v5-room', order: 31, label: () => '众神殿' },
      PantheonV5Panel,
    ) as () => void
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab()
    disposeDbTab = null
  }
}

function PantheonTabGate({ sessionId }: { sessionId?: string }) {
  const [room, setRoom] = useState(() => sessionId !== undefined && pantheonRoomIds.has(sessionId))
  useEffect(() => {
    let cancelled = false
    if (sessionId === undefined) {
      setRoom(false)
      syncPantheonTab(false)
      return
    }
    const cached = pantheonRoomIds.has(sessionId)
    setRoom(cached)
    if (cached) syncPantheonTab(true)
    else syncPantheonTab(false)
    let timer: number | undefined
    const startTimer = () => {
      if (timer !== undefined) return
      timer = window.setInterval(() => {
        if (document.visibilityState !== 'hidden') void inspect()
      }, 700)
    }
    const stopTimer = () => {
      if (timer === undefined) return
      window.clearInterval(timer)
      timer = undefined
    }
    const accept = (session: SessionDetail) => {
      if (cancelled) return
      pantheonRoomIds.add(sessionId)
      setRoom(true)
      syncPantheonTab(true)
      // 只有确认是众神殿会场才开始 700ms 轮询；普通会话挂载时只探一次 room。
      startTimer()
      considerPantheonTopology(session)
    }
    const unsubscribe = subscribePantheonRoom(sessionId, accept)
    const inspect = async () => {
      try {
        const reply = await api<GetReply>('room', { rootSessionId: sessionId })
        accept(reply.session)
      } catch {
        if (cancelled) return
        // 只有从未确认过会场的 Session 才隐藏标签；已确认会场的偶发轮询失败不闪退。
        if (!pantheonRoomIds.has(sessionId)) {
          setRoom(false)
          syncPantheonTab(false)
        }
      }
    }
    if (cached) startTimer()
    void inspect()
    return () => {
      cancelled = true
      unsubscribe()
      stopTimer()
    }
  }, [sessionId])
  useEffect(() => {
    syncPantheonTab(room)
  }, [room])
  return null
}

function PanelIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {/* 圆桌：立柱上的穹顶——神殿剪影 */}
      <path d="M12 3.4 3.6 8.2h16.8L12 3.4Z" />
      <path d="M5.4 8.2v2.4h13.2V8.2" />
      <path d="M7 10.6v6.2 M12 10.6v6.2 M17 10.6v6.2" />
      <path d="M4.6 16.8h14.8 M3.4 19.4h17.2" />
    </svg>
  )
}

function apply(ctx: unknown) {
  const c = ctx as {
    slots?: {
      inject: (slot: string, fn: () => unknown) => void
      register: (spec: Record<string, unknown>, component: unknown) => () => void
    }
    get?: (name: string) => unknown
  }
  if (!c?.slots) return
  c.slots.inject('main', () => c.slots!.register({ name: 'main', key: PANEL_ID }, PantheonV5Panel))
  c.slots.inject('sidebar.panellist', () =>
    c.slots!.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 43, label: '众神殿' }, PanelIcon),
  )
  c.slots.inject('conversation.composer.dock', () =>
    c.slots!.register({ name: 'conversation.composer.dock', id: 'pantheon-seat-dock', order: 20 }, PantheonComposerDock),
  )
  c.slots.inject('conversation.hero.options', () =>
    c.slots!.register({ name: 'conversation.hero.options', id: 'pantheon-seat-dock-hero', order: 20 }, PantheonHeroSeatPortal),
  )
  gateCtx = ctx
  void syncPantheonNativeWorkspaces()
  type UiWorkspace = {
      createNamed?: (opts: { workspaceId: string; agentPreset?: string }) => Promise<string>
      openSession?: (sessionId: string) => Promise<unknown>
      startSession?: (workspaceId: string, opts?: { agentPreset?: string }) => Promise<unknown>
      workspaces?: { list?: { getSnapshot?: () => { items?: { workspaceId: string; title?: string; path?: string }[] } } }
    }
  const uiWorkspaceOf = () => c.get?.('uiWorkspace') as UiWorkspace | undefined
  const assignedFor = (label: string): Set<string> => {
    const out = new Set<string>()
    try {
      const raw = JSON.parse(localStorage.getItem('gaea.board-workspaces.v1') || '{}')
      const src = raw && raw.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
      for (const wid of Object.keys(src)) {
        const list = Array.isArray(src[wid]) ? src[wid] : []
        if (list.includes(label)) out.add(wid)
      }
    } catch { /* 无赋牌表就走默认 */ }
    return out
  }
  const listWorkspaceRows = (): PantheonWorkspace[] => {
    const uw = uiWorkspaceOf()
    const items = uw?.workspaces?.list?.getSnapshot?.()?.items || []
    const assigned = assignedFor('众神殿')
    return items.map((w) => ({
      workspaceId: w.workspaceId,
      title: w.title || '',
      path: w.path || '',
      assigned: assigned.has(w.workspaceId),
    })).sort((a, b) => Number(b.assigned) - Number(a.assigned) || a.title.localeCompare(b.title, 'zh-CN'))
  }
  ;(window as unknown as Record<string, unknown>).__gaeaPantheonWorkspaces = listWorkspaceRows
  // 2026-12-18 后端自驱编排拍板：不再有「主席会话」——建档即开场、续跑/放行/答题
  // 全部走面板 RPC（宿主半边 run 循环自驱），起会话链（createNamed + 派首发指令）
  // 整体撤除。工作区选择只落档案 config.workspaceId（主席席位工作目录不再需要）。
  c.slots.inject('conversation.session.header.actions', () =>
    c.slots!.register({ name: 'conversation.session.header.actions', id: 'pantheon-db-gate', order: 904 }, PantheonTabGate),
  )
}

export const inject = ['slots', 'uiWorkspace']
export { apply }
