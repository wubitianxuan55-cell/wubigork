// gaea-pantheon — 众神殿面板（名册 / 议题列表 / 开议题 / 场次详情五页签：
// 圆桌图（拓扑） · 圆桌直播 · 席位 · 台账与回执 · 纪要；席位节点/卡片点开
// 席位详情抽屉：观点 / 轨迹 / 上下文）。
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

interface Contribution {
  id: string
  phase: 'opening' | 'discussion' | 'moderation'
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
    rounds: number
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
  brief: { topic: string; context?: string; successCriteria?: string; materials?: { name: string; content: string }[] }
  contributions: Contribution[]
  issues: Issue[]
  notes: Note[]
  verdict?: VerdictObj | null
  signoff?: { at: number; note: string; verdictSha256: string } | null
  pendingQuestion?: { questionId: string; seatName: string; question: string; default: string; origin?: string } | null
  live: Record<string, { startedAt: number; buffer: string }>
}

interface SessionRow {
  id: string
  title: string
  status: SessionStatus
  createdAt: number
  rounds: number
  seats: string[]
  mode?: string
  path?: string
  contributions: number
  openIssues: number
  hasVerdict: boolean
  signedOff: boolean
}

interface StopSignal {
  round: number
  untilConsensus: boolean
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
.gp-main{min-width:0;min-height:0;overflow:auto;padding:20px clamp(18px,2.6vw,38px) 38px;container-type:inline-size;container-name:gp-main;scrollbar-width:thin}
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
.gp-drawer{display:flex;flex-direction:column;gap:12px;width:min(480px,96vw);height:100%;padding:20px;border-left:1px solid var(--gp-line-strong);color:var(--gp-ink);background:var(--gp-layout);box-shadow:-24px 0 70px var(--gp-shadow-strong);animation:gp-drawer-in 300ms var(--gp-ease) both}
.gp-drawer-head{display:flex;align-items:center;gap:10px;padding-bottom:13px;border-bottom:1px solid var(--gp-line)}
.gp-drawer-identity{min-width:0;flex:1}
.gp-drawer-identity strong{display:block;color:var(--seat-hue,var(--gp-ink));font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:19px;font-weight:650}
.gp-drawer-identity small{display:block;margin-top:3px;color:var(--gp-muted);font-size:10.5px}
.gp-drawer-tabs [role="tablist"]{display:flex;gap:3px;padding:3px;border:1px solid var(--gp-line);border-radius:11px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent)}
.gp-drawer-tabs [role="tab"],.gp-drawer-tabs [role="tablist"] button{flex:1;min-height:34px;border:0;border-radius:8px;color:var(--gp-muted);background:transparent;font-size:11.5px}
.gp-drawer-tabs [aria-selected="true"]{color:var(--gp-ink)!important;background:var(--gp-selected-fill)!important;box-shadow:inset 0 0 0 1px var(--gp-selected-border)}
.gp-drawer-body{min-height:0;flex:1;overflow:auto;display:flex;flex-direction:column;gap:9px;padding-right:2px;scrollbar-width:thin}
.gp-track-card{overflow:hidden;border:1px solid var(--gp-line);border-radius:12px;background:var(--gp-surface)}
.gp-track-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:10px 12px;list-style:none;cursor:pointer;user-select:none;font-size:11px;background:var(--gp-panel)}
.gp-track-head:hover{background:var(--gp-hover)}
.gp-track-card[open] .gp-track-head{border-bottom:1px solid var(--gp-line)}
.gp-track-bar{width:78px;height:4px;margin-left:auto;border-radius:4px;background:color-mix(in srgb,var(--gp-ink) 8%,transparent);overflow:hidden}
.gp-track-bar i{display:block;height:100%;background:var(--seat-hue,var(--gp-ink))}
.gp-track-toggle{color:var(--gp-faint);font-size:9.5px}
.gp-track-body{padding:2px 12px 7px}
.gp-track-item{padding:7px 0;border-top:1px solid var(--gp-line);color:var(--gp-muted);font-size:11.5px;line-height:1.6;white-space:pre-wrap}
.gp-track-item:first-child{border-top:0}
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
@keyframes gp-breathe{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 48%,transparent)}50%{box-shadow:0 0 0 7px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 8%,transparent)}}
@keyframes gp-topo-dash{to{stroke-dashoffset:-22}}
@keyframes gp-shimmer{from{background-position:100% 0}to{background-position:-100% 0}}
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
}
@media (prefers-reduced-motion:reduce){
  .gp-root *,.gp-root *::before,.gp-root *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important;transition-duration:.01ms!important}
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


// ── 开议题表单 ──

function Composer({ onDone, onCancel, seatRows }: { onDone: (id: string) => void; onCancel: () => void; seatRows: SeatRow[] }) {
  const [title, setTitle] = useState('')
  const [context, setContext] = useState('')
  const [successCriteria, setSuccessCriteria] = useState('')
  const [materials, setMaterials] = useState('')
  const [rounds, setRounds] = useState(4)
  const [seats, setSeats] = useState<string[]>(['codex', 'gaea', 'grok', 'zcode'])
  const [chairman, setChairman] = useState('codex')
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
      if (!chairman || !next.includes(chairman)) setChairman(next.includes('codex') ? 'codex' : (next[0] || ''))
      return
    }
    const next = seats.filter((x) => x !== id)
    setSeats(next)
    if (chairman === id) setChairman(next.includes('codex') ? 'codex' : (next[0] || ''))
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
      const chair = seats.includes(chairman) ? chairman : (seats.includes('codex') ? 'codex' : (seats[0] || ''))
      const out = await api<{ session: SessionDetail }>('start', {
        title, context, successCriteria, materials: list, rounds, seats, chairman: chair,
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

  const effectiveChair = seats.includes(chairman) ? chairman : (seats.includes('codex') ? 'codex' : (seats[0] || ''))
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
            <p className="gp-truth-note">开启共识停机后，未达一致时主席不能直接收口；若已无新的可执行核验动作，或轮次用尽，才可带缺口说明收口并标记为部分共识。</p>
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
              <span>{rounds} 轮</span>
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
            <label className="gp-config-control gp-chair-control">
              <span>主席（轮间汇总席）</span>
              <select
                data-testid="gp-chairman"
                className="gp-select"
                value={seats.includes(chairman) ? chairman : (seats.includes('codex') ? 'codex' : (seats[0] || ''))}
                onChange={(e) => setChairman(e.target.value)}
                disabled={!seats.length}
                aria-label="主席"
              >
                {seats.map((id) => <option key={id} value={id}>{seatLabel(id)} 席 · 负责汇总</option>)}
              </select>
            </label>
            <div className="gp-field-help">主席负责轮间小结、对齐判定与下轮派工；其他席位照常独立发言。</div>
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
                      <small>{index === 0 ? '本轮首位' : `本轮第 ${index + 1} 位`}{chairman === id ? ' · 主席' : ''}</small>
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
            <div className="gp-field-help">后续轮次顺移首位；主席仍按参会席正常发言，不挤出名册。</div>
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
                <span>轮数上限</span>
                <input
                  className="gp-number"
                  type="number" min={1} max={20} value={rounds}
                  onChange={(e) => setRounds(Math.min(Math.max(Number(e.target.value) || 4, 1), 20))}
                />
              </label>
              <label className="gp-config-control">
                <span>墙钟预算（分钟，0 为不限）</span>
                <input
                  className="gp-number"
                  type="number" min={0} max={720} value={budgetMinutes}
                  onChange={(e) => setBudgetMinutes(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                />
              </label>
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
            <span>主席 {seatLabel(effectiveChair) || '未选'}</span>
            <span>{modeText} · {pathText}</span>
            <span>{rounds} 轮{Number(budgetMinutes) > 0 ? ` · ${budgetMinutes} 分预算` : ''}</span>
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

// ── 议程进度（开场 → N 轮 → 收口，V4 phase-track 的轻量版） ──

function PhaseTrack({ session }: { session: SessionDetail }) {
  const cs = session.contributions || []
  const maxRound = cs.reduce((m, c) => Math.max(m, c.round || 0), 0)
  const hasOpening = cs.some((c) => c.phase === 'opening')
  const done = session.status === 'completed'
  const pct = done ? 100 : Math.min(100, Math.round((maxRound / Math.max(1, session.config.rounds)) * 100))
  return (
    <div className="gp-phase" data-testid="gp-phase">
      <span className="gp-muted">议程</span>
      <span className={'gp-chip ' + (hasOpening ? 'is-warm' : '')} style={hasOpening ? { color: 'var(--dsw-alias-state-success-primary)' } : undefined}>
        {hasOpening ? '开场完成' : '待开场'}
      </span>
      <div className="gp-phase-track" aria-hidden="true">
        <i style={{ transform: `scaleX(${pct / 100})`, background: done ? 'var(--dsw-alias-state-success-primary)' : undefined }} />
      </div>
      <span className="gp-muted">{done ? '已收口' : maxRound > 0 ? `讨论 ${maxRound}/${session.config.rounds} 轮` : `轮数上限 ${session.config.rounds}`}</span>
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
        <span className="gp-chip is-warm">{stop.untilConsensus ? '共识停机' : '轮次预算'}</span>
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
  const maxRoundOut = Math.max(1, ...rounds.map((r) => cs.filter((c) => c.round === r).reduce((a, c) => a + (c.usage?.outputTokens || 0), 0)))
  const row = seats.find((s) => s.id === (seatId === 'chairman' ? (session.config.chairman || '') : seatId))
  const filtered = q.trim() ? cs.filter((c) => c.content.includes(q.trim())) : cs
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
          <SeatMedal seatId={seatId} live={Object.prototype.hasOwnProperty.call(session.live || {}, seatId)} />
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
            <>
              <div className="gp-field"><Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="在本席发言里搜…" /></div>
              {rounds.length === 0 ? <div className="gp-empty"><h3>还没有轨迹</h3><p>本席尚未公开发言。</p></div> : null}
              {rounds.map((r) => {
                const own = filtered.filter((c) => c.round === r)
                const out = cs.filter((c) => c.round === r).reduce((a, c) => a + (c.usage?.outputTokens || 0), 0)
                if (q.trim() && own.length === 0) return null
                return (
                  <details key={r} className="gp-track-card" data-testid="gp-track-round" open={Boolean(q.trim()) || r === rounds[rounds.length - 1]}>
                    <summary className="gp-track-head">
                      <b>第 {r} 轮</b>
                      <span className="gp-muted">发言 {cs.filter((c) => c.round === r).length} 条</span>
                      {out > 0 ? <span className="gp-muted">↓{fmtTokens(out)}</span> : null}
                      <span className="gp-track-bar" aria-hidden="true"><i style={{ width: Math.round((out / maxRoundOut) * 100) + '%' }} /></span>
                      <span className="gp-track-toggle">开合</span>
                    </summary>
                    <div className="gp-track-body">
                      {own.length ? own.map((c) => (
                        <div key={c.id} className="gp-track-item">
                          {plainPreview(c.content, 360)}
                        </div>
                      )) : <div className="gp-track-item">搜索无命中。</div>}
                    </div>
                  </details>
                )
              })}
            </>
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
  session, reply, seats, onRefresh, onBack, onOpen,
}: {
  session: SessionDetail
  reply: GetReply | null
  seats: SeatRow[]
  onRefresh: () => void
  onBack: () => void
  onOpen: (id: string) => void
}) {
  const [tab, setTab] = useState<TabId>(session.status === 'completed' ? 'minutes' : 'live')
  const [answer, setAnswer] = useState('')
  const [note, setNote] = useState('')
  const [askSeat, setAskSeat] = useState(session.config.seats[0] || '')
  const [askText, setAskText] = useState('')
  const [closing, setClosing] = useState(false)
  const [drawerSeat, setDrawerSeat] = useState('')
  const [closeSummary, setCloseSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [roundOpen, setRoundOpen] = useState<Record<string, boolean>>({})
  useEffect(() => {
    // 换场重置页签与表单（不因状态流转自动跳页——直播 watching 不被打断）
    setTab(session.status === 'completed' ? 'minutes' : 'live')
    setClosing(false)
    setDrawerSeat('')
    setCloseSummary('')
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
        chairman: cfg.chairman || (cfg.seats.includes('codex') ? 'codex' : (cfg.seats[0] || '')),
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
            <span className="gp-chip">轮数上限 {cfg.rounds}</span>
            <span className="gp-chip">名册 {cfg.seats.map(seatName).join(' / ')}</span>
            {cfg.chairman ? <span className="gp-chip is-warm">主席 {seatName(cfg.chairman)}</span> : null}
            {cfg.workspaceTitle || cfg.workspaceId ? <span className="gp-chip">工作空间 {cfg.workspaceTitle || cfg.workspaceId}</span> : null}
            {modeLabel ? <span className="gp-chip">{modeLabel}</span> : null}
            {pathLabel ? <span className="gp-chip">{pathLabel}</span> : null}
            {budgetLabel ? <span className="gp-chip">预算 {budgetLabel} 分</span> : null}
            {cfg.untilConsensus ? <span className="gp-chip is-warm">共识停机</span> : null}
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
            手动收口（与主席收口同一道共识门）：小结将作为终局 Verdict 的 summary 落档；
            untilConsensus 场未达一致且未到轮上限会被拒绝，轮次用尽后放行但标记部分共识。
          </div>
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
                await api('complete', { id: session.id, verdict: { summary: closeSummary.trim() } })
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
              放行后宿主自驱编排自动开{suggested ? `第 ${suggested} 轮` : '下一轮'}——无需再做任何操作。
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
                <p>点击右侧按钮开场：宿主自驱编排直接开跑——各席按名册顺序自动点名，进度在下方时间线与圆桌图实时可见。</p>
              </div>
              <Button onClick={() => { void act(async () => { await api('resume', { id: session.id }) }) }}>唤主席开场</Button>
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
        <TopologyView session={session} seats={seats} seatName={seatName} onSeat={setDrawerSeat} />
      ) : null}

      {tab === 'seats' ? (
        <SeatWall session={session} seats={seats} seatName={seatName} onSeat={setDrawerSeat} />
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

      {drawerSeat ? (
        <SeatDetailDrawer session={session} seatId={drawerSeat} seats={seats} seatName={seatName} onClose={() => setDrawerSeat('')} />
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
  }
  const backToHall = () => {
    setSelected('')
    setDetail(null)
    setReply(null)
    setComposing(false)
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
    <div className={'gp-root' + (railCollapsed ? ' is-rail-collapsed' : '')}>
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
          />
        ) : selected ? (
          <PantheonSkeleton />
        ) : phase === 'ready' ? (
          <WelcomeHall seats={seats} onCompose={openComposer} />
        ) : (
          <PantheonSkeleton />
        )}
      </main>
    </div>
  )
}

// ── 会话头门卫（照 wenxue：pantheon 预设会话自动开「圆桌纪要」页签） ──

let gateCtx: unknown = null
let disposeDbTab: (() => void) | null = null

function syncPantheonTab(visible: boolean) {
  if (gateCtx === null) return
  const ctx = gateCtx as { slots?: { register: (...a: unknown[]) => unknown } } | null
  if (visible && disposeDbTab === null && ctx?.slots) {
    disposeDbTab = ctx.slots.register(
      { name: 'conversation.view', id: 'pantheon-minutes', order: 39, label: () => '圆桌纪要' },
      PantheonPanel,
    ) as () => void
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab()
    disposeDbTab = null
  }
}

function PantheonTabGate({ sessionId, useSessions }: { sessionId?: string; useSessions?: (selector: (state: unknown) => unknown) => unknown }) {
  const preset = useSessions?.(((state: { byId?: Record<string, { projectionValues?: { agentPreset?: string } }> }) => {
    const row = sessionId !== undefined ? state.byId?.[sessionId] : undefined
    const values = row && row.projectionValues
    return values && typeof values.agentPreset === 'string' ? values.agentPreset : undefined
  }) as never)
  useEffect(() => {
    syncPantheonTab(preset === 'pantheon')
  }, [preset, sessionId])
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
  c.slots.inject('main', () => c.slots!.register({ name: 'main', key: PANEL_ID }, PantheonPanel))
  c.slots.inject('sidebar.panellist', () =>
    c.slots!.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 43, label: '众神殿' }, PanelIcon),
  )
  gateCtx = ctx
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
