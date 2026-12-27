// gaea-pantheon — 众神殿面板（客户端半边）：主区面板 + 会场页签 + 会话停靠件。
//   · 主区（导轨「众神殿」）：V5Home 议题列表 / 开议题 → V5IssueCanvas 场次画布
//     （圆桌泳道、每席可点开的真实子会话、台账与回执、结构化 Verdict、终局收口）；
//   · 会场页签：主席根会话（预设 pantheon）的会话头挂 PantheonTabGate，确认是会场后
//     动态登记 conversation.view「众神殿」页签（conversation.view-preset-gate 做法）；
//   · 会话停靠件（PantheonComposerDock / PantheonHeroSeatPortal）：主席会话里的席位直达。
// 数据走同源 POST /api/gaea-pantheon {endpoint, payload}（gaea-memory 同款 RPC 契约）。
// 直播口径：running/waiting_input 场次 1.5s 轮询（页面不可见即停）——宿主半边在
// 席位执行中增量落盘 live 快照，这里只读；席位探针的降频在宿主半边（60s TTL）。
//
// 架构（2026-12-18 深夜终态）：主席=独立根会话，四席=根的真实 Child Session；主持目标由
// 宿主托管（DSH 原生 goal 栈），面板只读态 + 少量 RPC（start / prepareSeat / remove /
// 回合操作）。旧 V4 PantheonPanel / SessionView 一族（2026-12-18 以 V4 PantheonPage 为蓝本
// 做的五页签场次详情）2026-12-19 审计按 AST 可达性判定为死代码已删。
//
// 面上如实标注的口径（沿用 2026-12-18 前端完善批）：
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
// 首页清单的载入兜底时限：到点还在载入就露出「重新连接」（接口挂住时不至于永远停在占位卡上）
const PANTHEON_LOAD_WAIT_MS = 12000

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
  /** 同室续议：本场收口后开的续议场次 id（宿主写入；一场只续一次，链式续议顺着走） */
  continuedBy?: string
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
const SEAT_HUE: Record<string, string> = {
  codex: 'var(--dsw-alias-state-success-primary)',
  gaea: 'var(--dsw-alias-state-business-primary)',
  grok: 'var(--dsw-alias-state-done-primary)',
  zcode: 'var(--dsw-alias-state-warn-primary)',
  chairman: 'var(--dsw-alias-brand-primary)',
  user: 'var(--dsw-alias-link)',
}
const ACTIVE_STATUSES: SessionStatus[] = ['briefing', 'running', 'waiting_input', 'paused']

// 席位圆牌（SeatMedal）的样式：主区画布与会话停靠件共用。颜色全取 DSH 语义令牌——--gp-* 是
// V4 面板沿用下来的内部变量名，映射表在 V5_STYLE 的 .gp5-root 上；主题切换时随宿主一起变。
// 旧 V4 面板整套主题（626 条）已随死代码删除（2026-12-19 审计），这里只剩圆牌四条。
const THEME_STYLE = `
.gp-medal{
  display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:28px;height:28px;border-radius:50%;
  color:var(--gp-ink-inverse);font-size:10px;font-weight:750;letter-spacing:.02em;
  background:var(--seat-hue,var(--gp-gold));
  box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 24%,transparent),inset 0 1px 0 var(--gp-shine);
  text-shadow:0 1px 2px var(--gp-shadow);
}
.gp-medal.sm{width:23px;height:23px;font-size:9px}
.gp-medal.live{animation:gp-breathe 1.8s var(--gp-ease) infinite}
@keyframes gp-breathe{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 48%,transparent)}50%{box-shadow:0 0 0 7px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 8%,transparent)}}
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
const fmtTraceSpan = (ms: number) => {
  const value = Math.max(0, Math.round(Number(ms) || 0))
  if (value < 1000) return value + ' ms'
  if (value < 60000) return (value / 1000).toFixed(value < 10000 ? 1 : 0) + ' 秒'
  return Math.floor(value / 60000) + ' 分 ' + Math.round((value % 60000) / 1000) + ' 秒'
}
const cleanMarkdownLine = (line: string) => line
  .replace(/^#{1,6}\s+/, '')
  .replace(/^[-*+]\s+/, '')
  .replace(/^>\s*/, '')
  .replace(/\*\*/g, '')
  .replace(/`/g, '')
  .trim()

// MarkdownText 的 labels 用模块级常量：行内对象字面量每次渲染都是新引用。
const MD_LABELS = { code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }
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

/**
 * 把议题使用的工作空间归入「众神殿」板块，原生工作空间栏才会显示这些会话。
 * 同一个键里还有一栏 settled（哪些工作区的归属已定过——fork-sidebar 与 gaea-desktop 的工作区归属面板
 * 都靠它让启动时的自动归入不去改用户设的归属）：写回时必须原样带上，归入的这几个也记成已定。
 */
const assignPantheonWorkspaces = (workspaceIds: string[]): void => {
  const ids = [...new Set(workspaceIds.map((id) => String(id || '').trim()).filter(Boolean))]
  if (!ids.length) return
  try {
    const raw = JSON.parse(window.localStorage.getItem(pantheonBoardAssignmentsKey) || '{}')
    const source = raw && raw.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
    const sourceSettled = raw && raw.settled && typeof raw.settled === 'object' ? raw.settled : {}
    const assignments: Record<string, string[]> = {}
    const settled: Record<string, true> = {}
    for (const [id, value] of Object.entries(source)) {
      const list = Array.isArray(value) ? value.map(String).filter(Boolean) : []
      assignments[id] = list
    }
    for (const [id, flag] of Object.entries(sourceSettled)) {
      if (flag) settled[id] = true
    }
    let changed = false
    for (const id of ids) {
      if (!settled[id]) {
        settled[id] = true
        changed = true
      }
      const list = assignments[id] || []
      if (list.includes(pantheonBoardLabel)) continue
      assignments[id] = [...list, pantheonBoardLabel]
      changed = true
    }
    if (!changed) return
    window.localStorage.setItem(pantheonBoardAssignmentsKey, JSON.stringify({ version: 2, assignments, settled }))
    window.dispatchEvent(new CustomEvent('gaea-board-assignments-changed'))
  } catch { /* 无 localStorage（隐私模式）时原生工作空间栏退化为未归属状态 */ }
}

type ConversationPurpose = 'opening' | 'discussion' | 'moderation' | 'verdict'

// ═════════════════════════════════════════════════
// V5 Agent Canvas — 众神殿主界面
// 议题不是文档页，而是一张实时执行拓扑；Agent 不是卡片属性，而是可进入的会话。
// 旧 V4 PantheonPanel / SessionView 一族（开议题表单、名册、五页签场次详情）2026-12-19
// 审计按 AST 可达性判定为死代码已删——主区只挂 PantheonV5Panel，会场只挂 V5IssueCanvas。
// ═════════════════════════════════════════════════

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
.gp5-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:11.5px;font-weight:600;white-space:nowrap}
.gp5-btn:hover:not(:disabled){border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-btn.is-primary{border-color:var(--gp5-brand);color:var(--gp-ink-inverse);background:var(--gp5-brand)}
.gp5-btn.is-primary:hover:not(:disabled){filter:brightness(1.07);background:var(--gp5-brand)}
.gp5-btn.is-quiet{border-color:transparent;background:transparent;color:var(--gp5-muted)}
.gp5-btn.is-danger{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 34%,var(--gp5-line))}
.gp5-btn:disabled{opacity:.46}
.gp5-home{min-height:0;flex:1;overflow:auto;padding:28px clamp(18px,4vw,54px) 44px}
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
.gp5-unbound{margin-top:24px}
.gp5-unbound>header{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:10px}
.gp5-unbound h2{margin:0;color:var(--gp5-ink);font-size:14px;font-weight:680}
.gp5-unbound header p{margin:0;color:var(--gp5-faint);font-size:10.5px}
.gp5-unbound-list{display:grid;gap:8px}
.gp5-unbound-row{position:relative;display:flex;align-items:stretch;border:1px solid var(--gp5-line);border-radius:12px;background:var(--gp5-panel);transition:border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease)}
.gp5-unbound-row:hover{border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-unbound-main{min-width:0;flex:1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:12px;padding:12px 44px 12px 14px;border:0;border-radius:12px;color:inherit;text-align:left;background:transparent}
.gp5-unbound-main strong{overflow:hidden;color:var(--gp5-ink);font-size:12px;font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.gp5-unbound-main>span:last-child{color:var(--gp5-muted);font-size:10px;white-space:nowrap}
.gp5-unbound-row .gp5-card-del{right:8px;top:50%;transform:translateY(-50%)}
.gp5-unbound-row:hover .gp5-card-del,.gp5-unbound-row .gp5-card-del:focus-visible{opacity:1}
.gp5-issue-card{position:relative;display:flex;flex-direction:column;min-width:0;min-height:170px;padding:16px;border:1px solid var(--gp5-line);border-radius:15px;color:inherit;text-align:left;background:var(--gp5-panel);transition:border-color 180ms var(--gp-ease),transform 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease)}
.gp5-issue-card:hover{border-color:var(--gp5-strong);transform:translateY(-1px);box-shadow:0 10px 26px var(--gp-shadow)}
.gp5-status{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border:1px solid var(--gp5-line);border-radius:999px;color:var(--gp5-muted);background:var(--gp5-raised);font-size:9.5px;font-weight:650;white-space:nowrap}
.gp5-status i{width:6px;height:6px;border-radius:50%;background:currentColor}
.gp5-status.is-running{color:var(--gp5-info)};.gp5-status.is-completed{color:var(--gp5-ok)};.gp5-status.is-failed{color:var(--gp5-danger)};.gp5-status.is-warn{color:var(--gp5-warn)}
.gp5-issue-card h3{margin:0;color:var(--gp5-ink);font-size:15px;font-weight:680;line-height:1.45}
.gp5-issue-card p{display:-webkit-box;margin:6px 0 12px;overflow:hidden;color:var(--gp5-muted);font-size:11px;line-height:1.65;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.gp5-card-del{position:absolute;right:10px;top:10px;display:grid;place-items:center;width:28px;height:28px;padding:0;border:1px solid transparent;border-radius:8px;color:var(--gp5-faint);background:transparent;opacity:0}
.gp5-issue-card:hover .gp5-card-del,.gp5-card-del:focus-visible{opacity:1}
.gp5-card-del:hover{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 30%,var(--gp5-line))}
.gp5-empty{display:grid;place-items:center;min-height:280px;border:1px dashed var(--gp5-strong);border-radius:16px;color:var(--gp5-muted);text-align:center}
.gp5-empty h3{margin:0;color:var(--gp5-ink);font-size:15px}
.gp5-empty p{max-width:420px;margin:7px 0 15px;font-size:11.5px;line-height:1.7}
  .gp5-toggle{display:flex;align-items:flex-start;gap:8px;padding:8px 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.5}
.gp5-toggle b{display:block;color:var(--gp5-ink);font-size:11px}.gp5-toggle small{display:block;margin-top:2px}
.gp5-issue-head{display:flex;align-items:center;gap:10px;min-height:62px;padding:9px 16px;border-bottom:1px solid var(--gp5-line);background:var(--gp5-panel)}
.gp5-back{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:0 9px 0 6px;border:1px solid transparent;border-radius:9px;color:var(--gp5-muted);background:transparent;font-size:11px}
.gp5-back:hover{color:var(--gp5-ink);border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-issue-title{min-width:0;flex:1;display:flex;align-items:center;gap:9px}
.gp5-issue-title h1{margin:0;overflow:hidden;color:var(--gp5-ink);font-size:15px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}
.gp5-issue-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp5-canvas{min-height:0;flex:1;overflow:auto;padding:18px clamp(14px,2vw,26px) 16px}
.gp5-canvas-inner{max-width:1160px;margin:0 auto}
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
@media (max-width:1100px){.gp5-root.has-session-pane{grid-template-columns:minmax(0,1fr)}.gp5-root.has-session-pane>.gp5-shell{display:none}}
@media (max-width:760px){
  .gp5-root,.gp5-root.has-session-pane{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
          .gp5-unbound>header{align-items:flex-start;flex-direction:column}
  .gp5-unbound-main{grid-template-columns:minmax(0,1fr)}
  .gp5-unbound-main>span:last-child{white-space:normal}
    .gp5-flow{padding:16px 12px;overflow:auto}
  .gp5-flow-grid{min-width:660px}
  .gp5-round-dock,.gp5-verdict-band{grid-template-columns:minmax(0,1fr)}
  .gp5-arguments-head{flex-direction:column}
  .gp5-argument-card>header{flex-wrap:wrap}
  .gp5-argument-card>header code{order:4;flex-basis:100%;margin-left:0}
  .gp5-issue-actions{justify-content:flex-start}
  .gp5-issue-head{align-items:flex-start;flex-wrap:wrap}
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
function V5IssueCanvas({
  session, seats, agentSeat, onAgentSeat, onBack, onRefresh, onOpenIssue,
}: {
  session: SessionDetail
  seats: SeatRow[]
  agentSeat: string
  onAgentSeat: (id: string) => void
  onBack: () => void
  onRefresh: () => void
  /** 打开另一场（同室续议的父场 / 续议场次之间的跳转） */
  onOpenIssue?: (id: string) => void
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
          {session.parentId && onOpenIssue ? (
            <button type="button" className="gp5-btn is-quiet" data-testid="gp5-open-parent" disabled={busy}
              title="本场是续议：承接自父场的结论"
              onClick={() => onOpenIssue(session.parentId as string)}>承接的上一场</button>
          ) : null}
          {session.continuedBy && onOpenIssue ? (
            <button type="button" className="gp5-btn is-quiet" data-testid="gp5-open-continued" disabled={busy}
              title="本场收口后已在同一会场续议：主席根与四席会话不变"
              onClick={() => onOpenIssue(session.continuedBy as string)}>查看续议场次</button>
          ) : null}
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
                              <span className="gp5-node-copy"><strong>{v5SeatName(seats, id, session)}</strong><span>{subline}</span><small>{run ? '正在执行 · ' + fmtTraceSpan(Math.max(0, now - run.startedAt)) : stateText + ' · ' + (row?.model || all.length + ' 次发言')}</small></span>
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
                              <div className="gp5-argument-body"><MarkdownText text={c.content} labels={MD_LABELS} /></div>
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
              <div className="gp5-seat-dock-group">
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
  const [view, setView] = useState<'home' | 'issue'>('home')
  const [agentSeat, setAgentSeat] = useState('')
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading')
  // 载入兜底：清单接口挂住时占位卡不能永远转下去——超时后露出重连入口（与造价 / 方案面板的做法一致）
  const [slow, setSlow] = useState(false)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [workspaces, setWorkspaces] = useState<PantheonWorkspace[]>(readPantheonWorkspaces())
  const selectedRef = useRef('')
  const workspaceSyncedRef = useRef(false)
  selectedRef.current = selected
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), [])
  useEffect(() => {
    setSlow(false)
    // 兜底钟不挑阶段（2026-12-26 审计）：首页首拉与议题详情（get）都可能挂住不回——
    // 此前只有 phase=loading（首页首拉）才武装，议题视图连钟都没有、永久转圈。钟只在
    // 两个载入分支里渲染，其余阶段到点置位也不可见。
    const timer = window.setTimeout(() => setSlow(true), PANTHEON_LOAD_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [phase, refreshKey])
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
            if (!cancelled) setDetail(d.session)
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
    selectedRef.current = id; setSelected(id); setDetail(null); setAgentSeat(''); setView('issue'); setRefreshKey((k) => k + 1)
  }, [roomRootId])
  const back = () => { selectedRef.current = ''; setSelected(''); setDetail(null); setAgentSeat(''); setView('home') }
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
  }, [roomRootId])
  return (
    <div className="gp5-root">
      <style>{THEME_STYLE + V5_STYLE + V5_DESK_STYLE}</style>
      {phase === 'failed' ? (
        <div className="gp5-shell"><div className="gp5-home"><div className="gp5-empty" data-testid="gp5-error"><div><h3>众神殿数据面不可用</h3><p>{error}</p><button type="button" className="gp5-btn is-primary" onClick={refresh}>重新连接</button></div></div></div></div>
      ) : phase === 'loading' && view === 'home' ? (
        <div className="gp5-shell"><div className="gp5-home"><div className="gp5-empty"><div><h3>正在载入众神殿…</h3><p>读取议题、会话和 Agent 状态。</p>{slow && <button type="button" className="gp5-btn is-primary" onClick={refresh}>重新连接</button>}</div></div></div></div>
      ) : view === 'issue' && detail ? <V5IssueCanvas session={detail} seats={seats} agentSeat={agentSeat} onAgentSeat={(id) => void openSeat(id)} onBack={goHome} onRefresh={refresh} onOpenIssue={open} />
          : view === 'issue' && selected ? <div className="gp5-shell"><div className="gp5-empty"><div><h3>正在载入议题…</h3><p>读取议题内容与席位状态。</p>{slow && <button type="button" className="gp5-btn is-primary" onClick={refresh}>重新连接</button>}</div></div></div>
            : <V5Home sessions={sessions} seats={seats} workspaces={workspaces} onOpen={open} onStart={startFromLobby} onRemove={(row) => void remove(row)} onRefresh={refresh} />}
    </div>
  )
}

// ── 会话头门卫（照 wenxue）：pantheon 预设的主席根会话自动挂「众神殿」会场页签 ──

let disposeDbTab: (() => void) | null = null
// 这一轮「要页签」里登记已经失败过：门卫在轮询里反复调 syncPantheonTab(true)，同一个原因
// 不重试、不刷屏；下一次页签被摘掉（visible=false）时重新给一次机会。
let tabRegisterBroken = false

function syncPantheonTab(visible: boolean) {
  if (gateCtx === null) return
  const ctx = gateCtx as { slots?: { register: (...a: unknown[]) => unknown } } | null
  if (visible && disposeDbTab === null && ctx?.slots) {
    if (tabRegisterBroken) return
    try {
      const dispose = ctx.slots.register(
        // dsh-context 的「编队」是 order 30；众神殿固定排在它右侧相邻位置。
        { name: 'conversation.view', id: 'pantheon-v5-room', order: 31, label: () => '众神殿' },
        PantheonV5Panel,
      )
      disposeDbTab = typeof dispose === 'function' ? dispose : null
    } catch (error) {
      // 槽位登记 / 注销都经调用方 ctx.effect 走：本包的 fiber 已被回收（热重载、插件页关掉）
      // 时这里同步抛 INACTIVE_EFFECT。兜住并留痕——漏进 React 的提交阶段会让整棵界面卸掉。
      tabRegisterBroken = true
      console.warn('[gaea-pantheon] 众神殿页签登记失败（本插件的槽位上下文可能已回收）：', error)
    }
  } else if (!visible && disposeDbTab !== null) {
    const dispose = disposeDbTab
    disposeDbTab = null
    tabRegisterBroken = false
    try {
      dispose()
    } catch (error) {
      console.warn('[gaea-pantheon] 众神殿页签注销失败（句柄所属的插件上下文可能已回收）：', error)
    }
  } else if (!visible) {
    tabRegisterBroken = false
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
    // 进行中的会场 700ms（拓扑要跟得上子席的生灭）；已收口 / 已终止 / 停车等人的会场没有直播
    // 可看，降到 4s——此前不论会场什么状态都 700ms 轮到标签页关掉为止（2026-12-19 审计）。
    let fast = true
    const startTimer = () => {
      if (timer !== undefined) return
      timer = window.setInterval(() => {
        if (document.visibilityState !== 'hidden') void inspect()
      }, fast ? 700 : 4000)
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
      // 只有确认是众神殿会场才开始轮询；普通会话挂载时只探一次 room。
      const nextFast = session.status === 'running'
      if (timer === undefined) {
        fast = nextFast
        startTimer()
      } else if (nextFast !== fast) {
        stopTimer()
        fast = nextFast
        startTimer()
      }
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
  // 众神殿场地的页签门卫：主席根会话（预设 pantheon）的会话头挂 PantheonTabGate，
  // 确认是会场后动态登记 conversation.view「众神殿」页签（conversation.view-preset-gate 做法）。
  c.slots.inject('conversation.session.header.actions', () =>
    c.slots!.register({ name: 'conversation.session.header.actions', id: 'pantheon-db-gate', order: 904 }, PantheonTabGate),
  )
}

export const inject = ['slots', 'uiWorkspace']
export { apply }
