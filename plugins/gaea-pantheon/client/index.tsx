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
  config: { rounds: number; seats: string[]; mode?: string; path?: string; budgetMinutes?: number; pauseEachRound?: boolean; untilConsensus?: boolean }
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
  briefing: 'var(--dsw-alias-label-secondary, #8a8f99)',
  running: '#3b82f6',
  waiting_input: '#f59e0b',
  paused: '#f59e0b',
  completed: '#22c55e',
  cancelled: '#8a8f99',
  failed: '#ef4444',
  interrupted: '#fb923c',
}

const SEAT_HUE: Record<string, string> = {
  codex: '#10b981',
  gaea: '#3b82f6',
  grok: '#a855f7',
  zcode: '#f59e0b',
  chairman: '#c7a56b', // 主席金——殿堂主题色（V4 众神殿金）
  user: '#e11d48',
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
  open: '#f59e0b', resolved: '#22c55e', dissent: '#a855f7',
}

const COVERAGE_LABEL: Record<string, string> = { addressed: '已覆盖', partial: '部分覆盖', unaddressed: '未覆盖' }
const COVERAGE_HUE: Record<string, string> = { addressed: '#22c55e', partial: '#f59e0b', unaddressed: '#ef4444' }

const OUTCOME_LABEL: Record<string, string> = { resolved: '已闭合', retain: '保留', user_decision: '交用户决策', needs_verification: '待核验' }

const CHAIR_DECISION_LABEL: Record<string, string> = {
  continue: '', completed: '主席宣布收口', 'needs-input': '主席请求用户输入', blocked: '主席判定阻塞',
}
const ALIGN_LABEL: Record<string, string> = { 'on-track': '议题对齐', drift: '议题漂移' }

const RECEIPT_HUE: Record<string, string> = {
  spoke: '#22c55e', silent: '#f59e0b', pending: '#8a8f99', failed: '#ef4444', skipped: '#8a8f99', unavailable: '#8a8f99',
}

const ACTIVE_STATUSES: SessionStatus[] = ['briefing', 'running', 'waiting_input', 'paused']

const BORDER = 'var(--dsw-alias-border-l2, #333)'
const BORDER_L3 = 'var(--dsw-alias-border-l3, #222)'
const MUTED = 'var(--dsw-alias-label-secondary, #8a8f99)'

const CARD: CSSProperties = { border: `1px solid ${BORDER}`, borderRadius: 12, padding: '10px 12px', minWidth: 0 }

const selectStyle: CSSProperties = {
  background: 'transparent', color: 'inherit', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '4px 8px', fontSize: 12,
}

const textareaStyle = (rows: number): CSSProperties => ({
  background: 'transparent', color: 'inherit', border: `1px solid ${BORDER}`, borderRadius: 8,
  padding: '6px 10px', fontSize: 13, lineHeight: 1.5, resize: 'vertical', rows, width: '100%',
  fontFamily: 'inherit',
})

// 殿堂主题（V4 pantheon.css 的质感移植，零资产版）：众神殿金做主色，右上金色
// 光晕 + 88px 网格底纹（mask 渐隐），全部 color-mix 派生、跟随全局明暗主题。
// 注入一次（面板根），类名 gp-* 只作用于本面板。
const THEME_STYLE = `
.gp-root{
  --gp-gold:#c7a56b;
  --gp-gold-strong:color-mix(in srgb,#c7a56b 72%,var(--dsw-alias-label-primary,#1a1a1a));
  --gp-gold-soft:color-mix(in srgb,#c7a56b 16%,transparent);
  --gp-gold-faint:color-mix(in srgb,#c7a56b 6%,transparent);
  position:relative;
}
.gp-root::before{
  content:'';position:absolute;inset:0;pointer-events:none;border-radius:14px;z-index:0;
  background:
    radial-gradient(560px 320px at 88% -6%, color-mix(in srgb,#c7a56b 14%,transparent), transparent 70%),
    repeating-linear-gradient(0deg,transparent,transparent 87px,color-mix(in srgb,#c7a56b 5%,transparent) 87px,color-mix(in srgb,#c7a56b 5%,transparent) 88px),
    repeating-linear-gradient(90deg,transparent,transparent 87px,color-mix(in srgb,#c7a56b 5%,transparent) 87px,color-mix(in srgb,#c7a56b 5%,transparent) 88px);
  -webkit-mask-image:linear-gradient(to bottom,black,transparent 90%);mask-image:linear-gradient(to bottom,black,transparent 90%);
}
.gp-root>*{position:relative;z-index:1}
.gp-medal{
  display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;
  width:26px;height:26px;border-radius:999px;font-size:11px;font-weight:700;color:#fff;
  background:linear-gradient(135deg,var(--seat-hue,#64748b),color-mix(in srgb,var(--seat-hue,#64748b) 52%,#1a1a1a));
  box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,#64748b) 28%,transparent);
  text-shadow:0 1px 2px color-mix(in srgb,black 35%,transparent);
}
.gp-medal.sm{width:21px;height:21px;font-size:10px}
@keyframes gp-breathe{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,#3b82f6) 55%,transparent)}50%{box-shadow:0 0 0 8px color-mix(in srgb,var(--seat-hue,#3b82f6) 12%,transparent)}}
.gp-medal.live{animation:gp-breathe 1.6s ease-in-out infinite}
@keyframes gp-topo-dash{to{stroke-dashoffset:-24}}
.gp-topo-link-live{stroke-dasharray:7 5;animation:gp-topo-dash 1.2s linear infinite}
.gp-hub-gold{
  border:1px solid color-mix(in srgb,#c7a56b 55%,transparent);
  background:
    radial-gradient(180px 110px at 50% 0%, var(--gp-gold-soft), transparent 75%),
    color-mix(in srgb,#c7a56b 7%,transparent);
  box-shadow:0 0 0 4px var(--gp-gold-faint), 0 4px 18px color-mix(in srgb,#c7a56b 14%,transparent);
}
.gp-list-row{transition:border-color .2s,background .2s}
.gp-list-row:hover{border-color:color-mix(in srgb,#c7a56b 60%,transparent)!important;background:var(--gp-gold-faint)}
.gp-gold-word{
  background:linear-gradient(120deg,var(--gp-gold-strong),color-mix(in srgb,#c7a56b 45%,#fff 10%));
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
}
@media (prefers-reduced-motion:reduce){.gp-medal.live,.gp-topo-link-live{animation:none}}
`

// 席位圆牌：零资产的品牌牌（席位字母组合 + identity 色环），live 时呼吸光环。
const MONOGRAM: Record<string, string> = { codex: 'Co', gaea: 'Ga', grok: 'Gr', zcode: 'Zc', chairman: '主', user: '你' }
const monogramOf = (id: string) => MONOGRAM[id] || String(id[0] || '?').toUpperCase()

function SeatMedal({ seatId, size, live }: { seatId: string; size?: 'sm'; live?: boolean }) {
  return (
    <span
      className={'gp-medal' + (size === 'sm' ? ' sm' : '') + (live ? ' live' : '')}
      style={{ '--seat-hue': SEAT_HUE[seatId] || '#64748b' } as CSSProperties}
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

/** 起一条 pantheon 预设会话（apply 在壳上挂的 __gaeaPantheonStart；shell 通道缺席时只建档）。 */
async function startChairmanSession(): Promise<void> {
  const fn = (window as unknown as { __gaeaPantheonStart?: (label: string) => Promise<void> }).__gaeaPantheonStart
  if (typeof fn === 'function') await fn('众神殿')
}

// fire-and-forget 版：起会话通道缺席（无壳/冒烟台）不产生 unhandled rejection
const startChairmanQuiet = () => { startChairmanSession().catch(() => {}) }

// ── 开议题表单 ──

function Composer({ onDone, onCancel, seatRows }: { onDone: (id: string) => void; onCancel: () => void; seatRows: SeatRow[] }) {
  const [title, setTitle] = useState('')
  const [context, setContext] = useState('')
  const [successCriteria, setSuccessCriteria] = useState('')
  const [materials, setMaterials] = useState('')
  const [rounds, setRounds] = useState(4)
  const [seats, setSeats] = useState<string[]>(['codex', 'gaea', 'grok', 'zcode'])
  const [mode, setMode] = useState('roundtable')
  const [path, setPath] = useState('independent')
  const [budgetMinutes, setBudgetMinutes] = useState(0)
  const [pauseEachRound, setPauseEachRound] = useState(false)
  const [untilConsensus, setUntilConsensus] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const toggleSeat = (id: string, on: boolean) => {
    setSeats((cur) => (on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id)))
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
      const out = await api<{ session: SessionDetail }>('start', { title, context, successCriteria, materials: list, rounds, seats, mode, path, budgetMinutes, pauseEachRound, untilConsensus })
      onDone(out.session.id)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="gp-composer">
      <div style={{ fontSize: 15, fontWeight: 600 }}>开议题</div>
      <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="议题（一句话，必填）" />
      <textarea
        data-testid="gp-context" value={context} rows={3} style={textareaStyle(3)}
        onChange={(e) => setContext(e.target.value)} placeholder="背景与约束（可选，多行）"
      />
      <textarea
        value={successCriteria} rows={3} style={textareaStyle(3)}
        onChange={(e) => setSuccessCriteria(e.target.value)} placeholder="成功标准（可选，一行一条——终局逐条核对覆盖率）"
      />
      <textarea
        value={materials} rows={5} style={textareaStyle(5)}
        onChange={(e) => setMaterials(e.target.value)} placeholder={'材料（可选，多块）：块之间用一行 --- 分隔，块首行「名：xxx」为材料名'}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, opacity: 0.8 }}>上场席位</span>
        {seatRows.map((sr) => (
          <Checkbox
            key={sr.id}
            checked={seats.includes(sr.id)}
            label={sr.name + '席'}
            title={sr.available ? (sr.detail || sr.model) : (sr.reason || '不可用')}
            onChange={(next) => toggleSeat(sr.id, next)}
          />
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, opacity: 0.8 }}>形态</span>
        <select value={mode} onChange={(e) => setMode(e.target.value)} style={selectStyle}>
          <option value="roundtable">圆桌会诊</option>
          <option value="inquiry">定向质询</option>
          <option value="redteam">红队评审</option>
        </select>
        <span style={{ fontSize: 12, opacity: 0.8 }}>路径</span>
        <select value={path} onChange={(e) => setPath(e.target.value)} style={selectStyle}>
          <option value="independent">独立开场</option>
          <option value="round_robin">圆桌接力</option>
          <option value="blind">互盲驳论</option>
        </select>
        <span style={{ fontSize: 12, opacity: 0.8 }}>轮数</span>
        <input
          type="number" min={1} max={20} value={rounds}
          onChange={(e) => setRounds(Math.min(Math.max(Number(e.target.value) || 4, 1), 20))}
          style={{ width: 60, background: 'transparent', color: 'inherit', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '4px 8px' }}
        />
        <span style={{ fontSize: 12, opacity: 0.8 }}>墙钟预算(分)</span>
        <input
          type="number" min={0} max={720} value={budgetMinutes}
          onChange={(e) => setBudgetMinutes(Math.max(0, Math.round(Number(e.target.value) || 0)))}
          style={{ width: 60, background: 'transparent', color: 'inherit', border: `1px solid ${BORDER}`, borderRadius: 8, padding: '4px 8px' }}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <Checkbox checked={pauseEachRound} label="每轮之间停一次（决策门）" onChange={setPauseEachRound} />
        <Checkbox checked={untilConsensus} label="共识停机（全员一致且无剩余分歧才收口）" onChange={setUntilConsensus} />
      </div>
      <div style={{ fontSize: 12, opacity: 0.6 }}>
        共识停机开着时：未达一致前主席收口会被拒（除非没有新的可执行核验动作可做）；轮次用尽后收口放行但带缺口警示、标记部分共识。
      </div>
      {error ? <div style={{ color: '#ef4444', fontSize: 12 }}>{error}</div> : null}
      <div style={{ display: 'flex', gap: 8 }}>
        <Button onClick={submit} disabled={!title.trim() || seats.length === 0 || busy}>{busy ? '建档中…' : '建档并唤主席'}</Button>
        <Button onClick={onCancel}>取消</Button>
      </div>
      <div style={{ fontSize: 12, opacity: 0.6 }}>
        建档后自动起一条「众神殿」预设会话（主席开场自动取件本议题并开始第 1 轮独立开场）。
      </div>
    </div>
  )
}

// ── 神位名册 ──

function Roster({ seats }: { seats: SeatRow[] }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} data-testid="gp-roster">
      {seats.map((s) => (
        <div
          key={s.id}
          data-testid="gp-seat"
          title={s.available ? (s.detail || s.model) : (s.reason || '不可用')}
          style={{
            display: 'flex', alignItems: 'center', gap: 9, padding: '7px 12px', borderRadius: 12,
            border: `1px solid ${s.available ? 'color-mix(in srgb, ' + (SEAT_HUE[s.id] || '#3b82f6') + ' 28%, ' + BORDER + ')' : BORDER}`,
            background: s.available ? `color-mix(in srgb, ${SEAT_HUE[s.id] || '#3b82f6'} 4%, transparent)` : undefined,
            opacity: s.available ? 1 : 0.55,
          }}
        >
          <SeatMedal seatId={s.id} />
          <div style={{ lineHeight: 1.2 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{s.name}席</div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>{s.available ? s.model : (s.reason || '不可用')}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── 贡献卡 ──

function ProtocolChips({ p }: { p: Protocol }) {
  const chips: { text: string; hue: string }[] = []
  if (p.discussionAct) chips.push({ text: ACT_LABEL[p.discussionAct] || p.discussionAct + (p.targetContributionId ? ' → ' + p.targetContributionId : ''), hue: '#8b5cf6' })
  if (p.confidence) chips.push({ text: '置信度 ' + p.confidence, hue: p.confidence.startsWith('未验证') ? '#f59e0b' : '#22c55e' })
  if (p.consensus) chips.push({ text: p.consensus === 'yes' ? '共识：一致' : '共识：仍有分歧', hue: p.consensus === 'yes' ? '#22c55e' : '#f59e0b' })
  if (p.residual && !['无', '没有', 'none', 'no', '无分歧', '无剩余分歧'].includes(String(p.residual).trim())) chips.push({ text: '剩余分歧', hue: '#ef4444' })
  if (p.responseVerdict) chips.push({ text: '回应：' + ({ accept: '接受', partial: '部分接受', reject: '拒绝' } as Record<string, string>)[p.responseVerdict], hue: '#3b82f6' })
  if (chips.length === 0) return null
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
      {chips.map((c, i) => (
        <span key={i} style={{
          fontSize: 11, padding: '2px 8px', borderRadius: 999,
          color: c.hue, border: `1px solid color-mix(in srgb, ${c.hue} 40%, transparent)`,
          background: `color-mix(in srgb, ${c.hue} 8%, transparent)`,
        }}>{c.text}</span>
      ))}
    </div>
  )
}

function ChairExtras({ c, seatName }: { c: Contribution; seatName: (id: string) => string }) {
  const decisionLabel = c.chairDecision ? CHAIR_DECISION_LABEL[c.chairDecision.status] : ''
  if (!(c.chairAssignments || []).length && !c.chairAlignment && !decisionLabel) return null
  return (
    <div style={{ marginTop: 8, borderTop: `1px dashed ${BORDER_L3}`, paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {c.chairAlignment ? (
        <div style={{ fontSize: 12 }}>
          <span style={{
            fontSize: 11, padding: '2px 8px', borderRadius: 999, marginRight: 6,
            color: c.chairAlignment === 'drift' ? '#ef4444' : '#22c55e',
            border: `1px solid color-mix(in srgb, ${c.chairAlignment === 'drift' ? '#ef4444' : '#22c55e'} 40%, transparent)`,
          }}>{ALIGN_LABEL[c.chairAlignment] || c.chairAlignment}</span>
          {c.chairDriftNote ? <span style={{ opacity: 0.75 }}>{c.chairDriftNote}</span> : null}
        </div>
      ) : null}
      {(c.chairAssignments || []).length ? (
        <div style={{ fontSize: 12 }}>
          <span style={{ fontSize: 11, opacity: 0.6, fontWeight: 600, marginRight: 6 }}>主席派工</span>
          {c.chairAssignments!.map((a, i) => (
            <div key={i} style={{ paddingLeft: 10 }}>
              <span style={{ color: SEAT_HUE[a.agentId] || '#64748b', fontWeight: 600 }}>{seatName(a.agentId)}</span>
              <span style={{ opacity: 0.85 }}> —— {a.instruction}</span>
            </div>
          ))}
        </div>
      ) : null}
      {decisionLabel ? (
        <div style={{ fontSize: 12, color: '#f59e0b' }}>
          主席终局信号：{decisionLabel}{c.chairDecision?.detail ? ' —— ' + c.chairDecision.detail : ''}
        </div>
      ) : null}
    </div>
  )
}

function ContributionCard({ c, live, seatName }: { c: Contribution; live?: string; seatName: (id: string) => string }) {
  const hue = SEAT_HUE[c.seatId] || '#64748b'
  const phaseLabel = c.phase === 'moderation' ? '主席小结' : c.phase === 'opening' ? '开场' : '讨论'
  return (
    <div style={{ ...CARD, borderLeft: `3px solid ${hue}` }} data-testid="gp-contribution">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
        <SeatMedal seatId={c.seatId} size="sm" />
        <span style={{ fontSize: 13, fontWeight: 600, color: hue }}>{c.seatName}</span>
        <span style={{ fontSize: 11, opacity: 0.6 }}>第 {c.round} 轮 · {phaseLabel} · {fmtTime(c.createdAt)}</span>
        {c.usage && (c.usage.inputTokens || c.usage.outputTokens) ? (
          <span style={{ fontSize: 11, opacity: 0.45 }}>
            tokens ↑{fmtTokens(c.usage.inputTokens)} ↓{fmtTokens(c.usage.outputTokens)}{c.usage.cacheReadTokens ? `（缓存 ${fmtTokens(c.usage.cacheReadTokens)}）` : ''}
            {c.durationMs ? ` · ${fmtDur(c.durationMs)}` : ''}
          </span>
        ) : c.durationMs ? (
          <span style={{ fontSize: 11, opacity: 0.45 }}>用时 {fmtDur(c.durationMs)}</span>
        ) : null}
        {c.archiveFile ? <span style={{ fontSize: 11, opacity: 0.4 }} title={c.archiveFile}>全文已归档</span> : null}
      </div>
      {live ? (
        <div style={{ fontSize: 12, whiteSpace: 'pre-wrap', opacity: 0.85, maxHeight: 160, overflow: 'hidden' }} data-testid="gp-live-buffer">
          <span style={{ fontSize: 11, color: '#3b82f6' }}>● 发言中…{'\n'}</span>
          {live.slice(-1600)}
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, lineHeight: 1.6 }}>
            <MarkdownText text={c.content} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} />
          </div>
          <ProtocolChips p={c.protocol} />
          {c.error ? <div style={{ marginTop: 6, fontSize: 12, color: '#ef4444' }}>执行异常：{c.error}</div> : null}
          <ChairExtras c={c} seatName={seatName} />
          {c.protocol?.needsInput ? (
            <div style={{ marginTop: 6, fontSize: 12, color: '#f59e0b' }}>NEEDS INPUT：{c.protocol.needsInput.question}</div>
          ) : null}
        </>
      )}
    </div>
  )
}

// ── 用户插话/回答/点名/放行卡（notes 历史——此前插话后面板上看不到自己说过什么） ──

function UserNoteCard({ n, seatName }: { n: Note; seatName: (id: string) => string }) {
  const head = n.kind === 'answer' ? '你（回答提问）'
    : n.kind === 'ask' ? `你点名问 ${n.targetSeat ? seatName(n.targetSeat) : '全场'}`
    : n.kind === 'gate' ? '你（放行决策门）'
    : '你（插话）'
  return (
    <div style={{ ...CARD, borderLeft: '3px solid ' + SEAT_HUE.user }} data-testid="gp-user-note">
      <div style={{ fontSize: 12, marginBottom: 4 }}>
        <span style={{ fontWeight: 600, color: SEAT_HUE.user }}>{head}</span>
        <span style={{ opacity: 0.6 }}> · {fmtTime(n.createdAt)}{n.deliveredRound ? ` · 第 ${n.deliveredRound} 轮送达` : ''}</span>
      </div>
      <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{n.text}</div>
    </div>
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
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, flexWrap: 'wrap' }} data-testid="gp-phase">
      <span style={{ opacity: 0.6 }}>议程</span>
      <span style={{
        fontSize: 11, padding: '2px 8px', borderRadius: 999,
        color: hasOpening ? '#22c55e' : MUTED,
        border: `1px solid color-mix(in srgb, ${hasOpening ? '#22c55e' : MUTED} 40%, transparent)`,
      }}>{hasOpening ? '开场 ✓' : '开场'}</span>
      <div style={{ flex: 1, minWidth: 120, height: 6, borderRadius: 999, background: 'color-mix(in srgb, currentColor 10%, transparent)', overflow: 'hidden' }}>
        <div style={{ width: pct + '%', height: '100%', background: done ? '#22c55e' : '#3b82f6', borderRadius: 999 }} />
      </div>
      <span style={{ opacity: 0.7 }}>{done ? '已收口' : maxRound > 0 ? `讨论 ${maxRound}/${session.config.rounds} 轮` : `轮数上限 ${session.config.rounds}`}</span>
    </div>
  )
}

// ── 停机信号条（get 回包 stop：共识达成 / DID 剩余 / hint）+ 停滞警示 ──

function StopBanner({ stop, session }: { stop?: StopSignal | null; session: SessionDetail }) {
  if (!stop || !ACTIVE_STATUSES.includes(session.status)) return null
  const idleMs = Date.now() - (session.updatedAt || session.createdAt)
  const stale = session.status === 'running' && idleMs > 120000
  return (
    <div style={{ ...CARD, borderColor: '#f59e0b' }} data-testid="gp-stop">
      <div style={{ fontSize: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontWeight: 600, color: '#f59e0b' }}>停机信号</span>
        <span style={{ fontSize: 11, opacity: 0.7 }}>{stop.untilConsensus ? '共识停机' : '轮次预算'}</span>
        <span>{stop.consensusReached ? `第 ${stop.round} 轮全员共识达成` : `第 ${stop.round} 轮未达全员一致`}</span>
        <span style={{ opacity: 0.8 }}>
          {stop.didRemaining > 0 ? `剩余可执行核验 ${stop.didRemaining} 项（${(stop.didLabels || []).join('、')}）` : '无未消费的核验动作'}
        </span>
      </div>
      <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>{stop.hint}</div>
      {stale ? (
        <div style={{ fontSize: 12, color: '#f59e0b', marginTop: 4 }} data-testid="gp-stale">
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
    <div style={{ padding: '8px 0', borderTop: `1px solid ${BORDER_L3}` }} data-testid="gp-issue">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
        <span style={{ fontWeight: 600 }}>{i.id}</span>
        <span style={{
          fontSize: 11, padding: '1px 8px', borderRadius: 999, color: hue,
          border: `1px solid color-mix(in srgb, ${hue} 40%, transparent)`,
        }}>{ISSUE_STATUS_LABEL[i.status] || i.status}</span>
        {i.blocking && i.status === 'open' ? <Tag tone="danger">阻塞</Tag> : null}
        <span style={{ opacity: 0.55 }}>第 {i.round} 轮 · {i.seatName || i.seatId}{i.origin && ORIGIN_LABEL[i.origin] ? ` · ${ORIGIN_LABEL[i.origin]}` : ''}</span>
        {i.status === 'resolved' && i.resolvedIn ? <span style={{ opacity: 0.45 }}>第 {i.resolvedIn} 轮闭合</span> : null}
      </div>
      <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
        {i.summary}{i.targetContributionId ? `（对象 ${i.targetContributionId}）` : ''}
      </div>
      {i.status === 'open' ? (
        <details style={{ marginTop: 4 }}>
          <summary style={{ fontSize: 11, opacity: 0.6, cursor: 'pointer' }}>审计字段</summary>
          <table style={{ fontSize: 12, marginTop: 4, borderCollapse: 'collapse', width: '100%' }}>
            <tbody>
              {auditRows.map((r) => (
                <tr key={r.k}>
                  <td style={{ padding: '2px 8px 2px 0', opacity: 0.55, whiteSpace: 'nowrap', verticalAlign: 'top' }}>{r.k}</td>
                  <td style={{ padding: '2px 0', opacity: r.v ? 0.85 : 0.4 }}>
                    {r.v ? String(r.v) : '未提供，下一轮需补齐'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : (
        <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>
          {i.status === 'resolved'
            ? '已闭合' + (i.resolutionEvidence ? '：' + i.resolutionEvidence : '')
            : '保留异议——收口不等于消灭分歧'}
        </div>
      )}
    </div>
  )
}

// ── 主席派工回执（诚实口径：「已发言」只证明发言过，不证明完成指令） ──

function ChairReceiptsCard({ receipts, seatName }: { receipts: ChairReceipt[]; seatName: (id: string) => string }) {
  if (!receipts.length) return null
  return (
    <div style={CARD} data-testid="gp-receipts">
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>主席派工回执（最近两轮）</div>
      {receipts.map((r, idx) => {
        const hue = RECEIPT_HUE[r.status] || MUTED
        return (
          <div key={idx} style={{ fontSize: 12, padding: '4px 0', borderTop: `1px solid ${BORDER_L3}` }}>
            <span style={{ opacity: 0.55 }}>第 {r.round} 轮</span>
            <span style={{ color: SEAT_HUE[r.seatId] || '#64748b', fontWeight: 600 }}> {seatName(r.seatId)}</span>
            <span style={{ opacity: 0.85 }}> —— {r.instruction}</span>
            <span style={{ marginLeft: 8, fontSize: 11, color: hue }}>{r.statusLabel || r.status}</span>
          </div>
        )
      })}
      <div style={{ fontSize: 11, opacity: 0.5, marginTop: 4 }}>回执只证明「发言过」，不证明指令被执行——完成情况以发言内容为准。</div>
    </div>
  )
}

// ── 席位视图（V4 席位窗口墙的轻量版：发言账 + 最新观点 + 展开全部发言） ──

function SeatWall({ session, seats, seatName, onSeat }: { session: SessionDetail; seats: SeatRow[]; seatName: (id: string) => string; onSeat: (id: string) => void }) {
  const cs = session.contributions || []
  const ids = [...new Set([...(session.config.seats || []), 'chairman', ...cs.map((c) => c.seatId)])]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-testid="gp-seatwall">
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
        const hue = SEAT_HUE[sid] || '#64748b'
        const row = seats.find((s) => s.id === sid)
        return (
          <div key={sid} style={{ ...CARD, borderLeft: `3px solid ${hue}` }} data-testid="gp-seatcard">
            <div
              onClick={() => onSeat(sid)}
              title="点开席位详情"
              style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', cursor: 'pointer' }}
            >
              <StateDot state={row ? (row.available ? 'done' : 'error') : 'idle'} size={7} />
              <span style={{ fontSize: 13, fontWeight: 600, color: hue }}>{seatName(sid)}</span>
              <span style={{ fontSize: 11, opacity: 0.6 }}>
                {sid === 'chairman' ? '主持 · 轮间小结与派工' : row ? row.model : '席'}
              </span>
              <span style={{ flex: 1 }} />
              <span style={{ fontSize: 11, opacity: 0.7 }}>
                发言 {own.length}{reported ? ` · tokens ↑${fmtTokens(tokens.in)} ↓${fmtTokens(tokens.out)}${tokens.cache ? `（缓存 ${fmtTokens(tokens.cache)}）` : ''}` : ' · tokens —（未上报）'}
                {tokens.ms ? ` · 累计 ${fmtDur(tokens.ms)}` : ''}
              </span>
            </div>
            {latest ? (
              <div style={{ fontSize: 12, opacity: 0.75, marginTop: 6, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {latest.content.split('\n').slice(0, 4).join(' ').slice(0, 200)}
              </div>
            ) : (
              <div style={{ fontSize: 12, opacity: 0.5, marginTop: 6 }}>{sid === 'chairman' ? '还没有轮间小结' : '本席还没有发言'}</div>
            )}
            {own.length ? (
              <details style={{ marginTop: 6 }}>
                <summary style={{ fontSize: 11, opacity: 0.6, cursor: 'pointer' }}>全部发言（{own.length}）</summary>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                  {own.map((c) => <ContributionCard key={c.id} c={c} seatName={seatName} />)}
                </div>
              </details>
            ) : null}
          </div>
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
  const usageOf = (sid: string) =>
    cs.filter((c) => c.seatId === sid).reduce(
      (a, c) => ({ out: a.out + (c.usage?.outputTokens || 0) }),
      { out: 0 },
    ).out
  const maxOut = Math.max(1, ...seatIds.map(usageOf))
  const modCount = cs.filter((c) => c.phase === 'moderation').length
  const modLive = cs.length > 0 && cs[cs.length - 1].phase === 'moderation'
  const hubLive = liveSeats.length > 0
  // 席位均布整圆并避开正上方（主席位）：n=4 → 数学角 135/225/315/45
  const n = Math.max(seatIds.length, 1)
  const posOf = (i: number) => {
    const a = (90 + 180 / n + (i * 360) / n) * (Math.PI / 180)
    return { x: 50 + 41 * Math.cos(a), y: 50 + 37 * Math.sin(a) }
  }
  const nodeBox = (sid: string, i: number | null) => {
    const hue = SEAT_HUE[sid] || '#64748b'
    const live = liveSeats.includes(sid)
    const pos = i === null ? { x: 50, y: 8 } : posOf(i)
    const last = lastOf(sid)
    const out = usageOf(sid)
    const row = seats.find((s) => s.id === sid)
    return (
      <div
        key={sid}
        data-testid="gp-topo-node"
        onClick={() => onSeat(sid)}
        title="点开席位详情"
        style={{
          position: 'absolute', left: pos.x + '%', top: pos.y + '%', transform: 'translate(-50%,-50%)',
          width: 158, cursor: 'pointer', ...CARD, borderLeft: `3px solid ${hue}`,
          background: `color-mix(in srgb, ${hue} 4%, var(--dsw-alias-surface-l1, Canvas))`,
          boxShadow: live ? `0 0 0 2px color-mix(in srgb, ${hue} 50%, transparent), 0 4px 16px color-mix(in srgb, ${hue} 18%, transparent)` : undefined,
          opacity: row && !row.available && !last ? 0.6 : 1,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <SeatMedal seatId={sid} size="sm" live={live} />
          <span style={{ fontSize: 12, fontWeight: 600, color: hue }}>{seatName(sid)}</span>
          {live ? <span style={{ fontSize: 10, color: '#3b82f6' }}>● 在播</span> : null}
        </div>
        <div style={{ fontSize: 10, opacity: 0.6, marginTop: 2 }}>
          观点 {cs.filter((c) => c.seatId === sid).length}{sid !== 'chairman' && out > 0 ? ` · ↓${fmtTokens(out)}` : ''}
        </div>
        {sid !== 'chairman' ? (
          <div style={{ height: 4, borderRadius: 999, background: 'color-mix(in srgb, currentColor 8%, transparent)', marginTop: 4, overflow: 'hidden' }}>
            <div style={{ width: Math.round((out / maxOut) * 100) + '%', height: '100%', background: hue }} />
          </div>
        ) : null}
        {last ? (
          <div style={{ fontSize: 10, opacity: 0.55, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {last.content.split('\n')[0].slice(0, 46)}
          </div>
        ) : (
          <div style={{ fontSize: 10, opacity: 0.4, marginTop: 4 }}>{sid === 'chairman' ? '还没有轮间小结' : '还没有发言'}</div>
        )}
      </div>
    )
  }
  return (
    <div
      style={{
        position: 'relative', height: 460, border: `1px solid ${BORDER}`, borderRadius: 14, overflow: 'hidden',
        background: 'radial-gradient(460px 260px at 50% 44%, var(--gp-gold-faint), transparent 72%)',
      }}
      data-testid="gp-panel-map"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
        {/* 主席（顶部）到 hub 的虚线（主席金），小结刚落时点亮 */}
        <line x1="50" y1="8" x2="50" y2="50" stroke="#c7a56b" strokeWidth={modLive ? 1.8 : 1} strokeOpacity={modLive ? 0.95 : 0.4} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        {seatIds.map((sid, i) => {
          const p = posOf(i)
          const live = liveSeats.includes(sid)
          const hue = SEAT_HUE[sid] || '#64748b'
          // 二次贝塞尔：控制点取中点并按垂直方向偏移，弧向外
          const mx = (50 + p.x) / 2 + (p.y - 50) / 7
          const my = (50 + p.y) / 2 - (p.x - 50) / 7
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
      {/* 中心 hub：共享讨论实时统计（殿堂金） */}
      <div
        data-testid="gp-topo-hub"
        className="gp-hub-gold"
        style={{
          position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
          width: 192, padding: '10px 14px 11px', borderRadius: 14, textAlign: 'center',
          border: hubLive ? '1px solid #3b82f6' : undefined,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <span style={{ color: 'var(--gp-gold-strong)', display: 'inline-flex' }}><PanelIcon /></span>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gp-gold-strong)' }}>共享讨论</span>
        </div>
        <div style={{ fontSize: 11, opacity: 0.75, marginTop: 3 }}>
          第 {maxRound} 轮 · 发言 {cs.length}
        </div>
        <div style={{ fontSize: 11, opacity: 0.75 }}>
          open 台账 {openIssues}{liveSeats.length ? ` · ${liveSeats.length} 席在播` : ''}
        </div>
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
  const row = seats.find((s) => s.id === seatId)
  const filtered = q.trim() ? cs.filter((c) => c.content.includes(q.trim())) : cs
  return (
    <div
      style={{
        position: 'fixed', top: 76, right: 18, bottom: 18, width: 460, maxWidth: '94vw', zIndex: 60,
        display: 'flex', flexDirection: 'column', gap: 10, ...CARD, padding: 14,
        background: 'var(--dsw-alias-surface-l1, Canvas)', boxShadow: '0 8px 32px color-mix(in srgb, black 22%, transparent)',
      }}
      data-testid="gp-drawer"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: SEAT_HUE[seatId] || '#64748b' }}>{seatName(seatId)}</span>
        <span style={{ fontSize: 11, opacity: 0.6 }}>{seatId === 'chairman' ? '主持 · 轮间小结与派工' : row ? row.model : '席'}</span>
        <span style={{ fontSize: 11, opacity: 0.6 }}>发言 {cs.length}</span>
        <span style={{ flex: 1 }} />
        <Button onClick={onClose} data-testid="gp-drawer-close" aria-label="关闭席位详情"><IconCloseOutlineMedium /></Button>
      </div>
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
      <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        {tab === 'views' ? (
          cs.length ? cs.slice().reverse().map((c) => <ContributionCard key={c.id} c={c} seatName={seatName} />) : <div style={{ fontSize: 12, opacity: 0.5 }}>本席还没有发言。</div>
        ) : null}
        {tab === 'track' ? (
          <>
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="在本席发言里搜…" />
            {rounds.length === 0 ? <div style={{ fontSize: 12, opacity: 0.5 }}>本席还没有发言。</div> : null}
            {rounds.map((r) => {
              const own = filtered.filter((c) => c.round === r)
              const out = cs.filter((c) => c.round === r).reduce((a, c) => a + (c.usage?.outputTokens || 0), 0)
              if (q.trim() && own.length === 0) return null
              return (
                <div key={r} style={CARD} data-testid="gp-track-round">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span style={{ fontWeight: 600 }}>第 {r} 轮</span>
                    <span style={{ opacity: 0.6 }}>发言 {cs.filter((c) => c.round === r).length} 条</span>
                    {out > 0 ? <span style={{ opacity: 0.6 }}>↓{fmtTokens(out)}</span> : null}
                    <span style={{ flex: 1 }} />
                    <div style={{ width: 90, height: 5, borderRadius: 999, background: 'color-mix(in srgb, currentColor 8%, transparent)', overflow: 'hidden' }}>
                      <div style={{ width: Math.round((out / maxRoundOut) * 100) + '%', height: '100%', background: SEAT_HUE[seatId] || '#64748b' }} />
                    </div>
                  </div>
                  {own.length ? own.map((c) => (
                    <div key={c.id} style={{ fontSize: 12, opacity: 0.8, padding: '4px 0', borderTop: `1px solid ${BORDER_L3}`, whiteSpace: 'pre-wrap' }}>
                      {c.content.length > 220 ? c.content.slice(0, 220) + '…' : c.content}
                    </div>
                  )) : (
                    <div style={{ fontSize: 11, opacity: 0.5, paddingTop: 4 }}>搜索无命中。</div>
                  )}
                </div>
              )
            })}
          </>
        ) : null}
        {tab === 'ctx' ? (
          <div data-testid="gp-ctx">
            {!reported ? (
              <div style={{ fontSize: 12, opacity: 0.6 }}>该席没有上报 usage（CLI 未给账目）——不伪造占用。</div>
            ) : (
              <>
                <div style={CARD}>
                  <div style={{ fontSize: 12, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <span>输入 <b>{fmtTokens(totals.in)}</b></span>
                    <span>输出 <b>{fmtTokens(totals.out)}</b></span>
                    <span>缓存 <b>{fmtTokens(totals.cache)}</b></span>
                    <span>步数 <b>{fmtTokens(totals.steps)}</b></span>
                    <span>累计用时 <b>{fmtDur(totals.ms)}</b></span>
                  </div>
                  {totals.in > 0 ? (
                    <div style={{ fontSize: 11, opacity: 0.6, marginTop: 4 }}>
                      缓存率 {Math.round((totals.cache / totals.in) * 100)}%（缓存 / 输入）
                    </div>
                  ) : null}
                </div>
                <table style={{ fontSize: 12, borderCollapse: 'collapse', width: '100%' }} data-testid="gp-ctx-table">
                  <thead>
                    <tr>
                      {['轮次', '输入', '缓存', '输出', '步数', '用时'].map((h) => (
                        <th key={h} style={{ textAlign: 'left', opacity: 0.55, padding: '3px 8px 3px 0', fontWeight: 600 }}>{h}</th>
                      ))}
                    </tr>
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
                          <td style={{ padding: '3px 8px 3px 0' }}>第 {r} 轮</td>
                          <td style={{ padding: '3px 8px 3px 0' }}>{fmtTokens(agg.in)}</td>
                          <td style={{ padding: '3px 8px 3px 0' }}>{fmtTokens(agg.cache)}</td>
                          <td style={{ padding: '3px 8px 3px 0' }}>{fmtTokens(agg.out)}</td>
                          <td style={{ padding: '3px 8px 3px 0' }}>{agg.steps || '—'}</td>
                          <td style={{ padding: '3px 8px 3px 0' }}>{agg.ms ? fmtDur(agg.ms) : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}

// ── 结构化 Verdict 卡（覆盖度逐条 / 行动提案 / 台账复核 / 原始 JSON 折叠） ──

function VerdictCard({ session, busy, onSignoff }: { session: SessionDetail; busy: boolean; onSignoff: (note: string) => Promise<void> }) {
  const v = session.verdict || {}
  const [note, setNote] = useState('')
  const signoff = session.signoff
  return (
    <div style={{ ...CARD, borderColor: '#22c55e' }} data-testid="gp-verdict">
      <div style={{ fontSize: 13, fontWeight: 600, color: '#22c55e', marginBottom: 6, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        终局小结（Verdict）
        {v.partial ? <Tag tone="warning">部分共识收口（未达全员一致）</Tag> : null}
        {signoff ? <Tag tone="info">已签注</Tag> : <Tag tone="warning">待签注</Tag>}
      </div>
      {v.summary ? <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }} data-testid="gp-verdict-summary">{v.summary}</div> : null}
      {v.recommendation ? (
        <div style={{ fontSize: 13, marginTop: 8, padding: '8px 10px', borderRadius: 8, background: 'color-mix(in srgb, #22c55e 8%, transparent)' }}>
          <b style={{ fontSize: 12 }}>建议</b>
          <div style={{ marginTop: 2, whiteSpace: 'pre-wrap' }}>{v.recommendation}</div>
        </div>
      ) : null}

      {(v.coverage || []).length ? (
        <div style={{ marginTop: 10 }} data-testid="gp-coverage">
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.8, marginBottom: 4 }}>成功标准覆盖</div>
          {v.coverage!.map((row, i) => {
            const hue = COVERAGE_HUE[row.status || ''] || MUTED
            return (
              <div key={i} style={{ fontSize: 12, padding: '3px 0', borderTop: `1px solid ${BORDER_L3}` }}>
                <span style={{ fontSize: 11, color: hue }}>{COVERAGE_LABEL[row.status || ''] || row.status || '未判定'}</span>
                <span style={{ opacity: 0.9 }}> {row.criterion}</span>
                {row.note ? <span style={{ opacity: 0.6 }}> —— {row.note}</span> : null}
              </div>
            )
          })}
        </div>
      ) : null}

      {(v.proposedActions || []).length ? (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.8, marginBottom: 4 }}>行动提案（只读——是否采纳由你定）</div>
          {v.proposedActions!.map((a, i) => (
            <div key={a.id || i} style={{ fontSize: 12, padding: '6px 0', borderTop: `1px solid ${BORDER_L3}` }}>
              <div style={{ fontWeight: 600 }}>{a.action}</div>
              <div style={{ opacity: 0.75, marginTop: 2 }}>{a.rationale}</div>
              <div style={{ opacity: 0.55, marginTop: 2, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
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
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.8, marginBottom: 4 }}>分歧台账复核</div>
          {v.issueReviews!.map((r, i) => (
            <div key={i} style={{ fontSize: 12, padding: '3px 0', borderTop: `1px solid ${BORDER_L3}` }}>
              <span style={{ fontWeight: 600 }}>{r.issueId}</span>
              <span style={{ opacity: 0.8 }}> {OUTCOME_LABEL[r.outcome || ''] || r.outcome}</span>
              {r.reason ? <span style={{ opacity: 0.6 }}> —— {r.reason}</span> : null}
            </div>
          ))}
        </div>
      ) : null}

      {(['conditions', 'disagreements', 'risks', 'evidenceNotes'] as const).map((key) => {
        const list = v[key]
        const labels: Record<string, string> = { conditions: '条件', disagreements: '保留分歧', risks: '风险', evidenceNotes: '证据注记' }
        if (!Array.isArray(list) || !list.length) return null
        return (
          <details key={key} style={{ marginTop: 6 }}>
            <summary style={{ fontSize: 12, opacity: 0.7, cursor: 'pointer' }}>{labels[key]}（{list.length}）</summary>
            {list.map((x, i) => <div key={i} style={{ fontSize: 12, opacity: 0.85, padding: '2px 0 2px 10px' }}>· {String(x)}</div>)}
          </details>
        )
      })}

      <details style={{ marginTop: 8 }} className="gp-verdict-raw">
        <summary style={{ fontSize: 11, opacity: 0.5, cursor: 'pointer' }}>原始 JSON</summary>
        <div style={{ fontSize: 12, marginTop: 4 }}>
          <MarkdownText text={'```json\n' + JSON.stringify(v, null, 2) + '\n```'} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} />
        </div>
      </details>

      {signoff ? (
        <div style={{ fontSize: 11, opacity: 0.6, marginTop: 8 }}>
          签注 {fmtTime(signoff.at)} · SHA256 {signoff.verdictSha256.slice(0, 16)}…{signoff.note ? ' · ' + signoff.note : ''}
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }} data-testid="gp-signoff">
          <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="签注附注（可选）" />
          <Button onClick={() => void onSignoff(note)} disabled={busy}>签注本小结</Button>
        </div>
      )}
    </div>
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
  }, [session.id])
  const seatName = useCallback((id: string) => seats.find((s) => s.id === id)?.name || (id === 'chairman' ? '主席' : id), [seats])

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
    await act(async () => {
      await api('note', { id: session.id, kind: 'gate', text: '放行，继续下一轮' })
      startChairmanQuiet()
    })
  }

  const resume = async () => {
    await act(async () => {
      await api('resume', { id: session.id })
      // 唤主席 fire-and-forget：起会话通道缺席时不吞掉已成功的 resume
      startChairmanQuiet()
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
        mode: cfg.mode,
        path: cfg.path,
        budgetMinutes: cfg.budgetMinutes,
        pauseEachRound: Boolean(cfg.pauseEachRound),
        untilConsensus: Boolean(cfg.untilConsensus),
        parentId: session.id,
      })
      onOpen(out.session.id)
      startChairmanQuiet()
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Button onClick={onBack}>← 议题列表</Button>
        <span style={{
          fontSize: 12, padding: '2px 10px', borderRadius: 999,
          color: STATUS_HUE[session.status], border: `1px solid color-mix(in srgb, ${STATUS_HUE[session.status]} 40%, transparent)`,
        }} data-testid="gp-status">{STATUS_LABEL[session.status]}</span>
        <span style={{ fontSize: 12, opacity: 0.6 }}>
          {session.id} · 轮数上限 {cfg.rounds} · 名册 {cfg.seats.map(seatName).join('/')}
          {modeLabel ? ` · ${modeLabel}` : ''}{pathLabel ? ` · ${pathLabel}` : ''}{budgetLabel ? ` · 预算 ${budgetLabel} 分` : ''}
          {cfg.untilConsensus ? ' · 共识停机' : ''}{cfg.pauseEachRound ? ' · 每轮停车' : ''}
          {session.parentId ? ` · 续议自 ${session.parentId}` : ''}
        </span>
        <span style={{ flex: 1 }} />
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
        <Button variant="outline" onClick={() => void act(async () => { await api('remove', { id: session.id }); onBack() })} disabled={busy || session.status === 'running'} title={session.status === 'running' ? '先终止本场再删除' : ''}>删除</Button>
      </div>

      {resumable && blockNote ? <div style={{ fontSize: 12, color: '#f59e0b' }}>{blockNote}</div> : null}

      {closing && ACTIVE_STATUSES.includes(session.status) ? (
        <div style={{ ...CARD, borderColor: '#22c55e' }} data-testid="gp-closing">
          <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>
            手动收口（与主席收口同一道共识门）：小结将作为终局 Verdict 的 summary 落档；
            untilConsensus 场未达一致且未到轮上限会被拒绝，轮次用尽后放行但标记部分共识。
          </div>
          <textarea
            value={closeSummary} rows={3} style={textareaStyle(3)} data-testid="gp-close-summary"
            onChange={(e) => setCloseSummary(e.target.value)} placeholder="收口小结（必填）"
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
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
        </div>
      ) : null}

      <div style={CARD}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{session.title}</div>
        {session.brief.successCriteria ? <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}><b>成功标准：</b>{session.brief.successCriteria}</div> : null}
        {session.brief.context ? <div style={{ fontSize: 12, opacity: 0.8 }}><b>背景：</b>{session.brief.context}</div> : null}
        {session.brief.materials?.length ? <div style={{ fontSize: 12, opacity: 0.6 }}>材料 {session.brief.materials.length} 块</div> : null}
        <div style={{ marginTop: 8 }}>
          <PhaseTrack session={session} />
        </div>
      </div>

      {session.error ? (
        <div style={{ ...CARD, borderColor: '#fb923c', fontSize: 12, color: '#fb923c' }} data-testid="gp-session-error">{session.error}</div>
      ) : null}

      {session.gatePending ? (
        <div style={{ ...CARD, borderColor: '#f59e0b' }} data-testid="gp-gate">
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f59e0b', marginBottom: 4 }}>轮间决策门待放行（每轮之间停一次）</div>
          {session.gateReason ? <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>{session.gateReason}</div> : null}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button onClick={() => void releaseGate()} disabled={busy}>放行下一轮</Button>
            <span style={{ fontSize: 12, opacity: 0.6 }}>
              放行后自动唤起主席会话——在其输入框发任意消息（如「继续」）即开{suggested ? `第 ${suggested} 轮` : '下一轮'}。
            </span>
          </div>
        </div>
      ) : null}

      {session.pendingQuestion ? (
        <div style={{ ...CARD, borderColor: '#f59e0b' }} data-testid="gp-question">
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f59e0b', marginBottom: 4 }}>
            {session.pendingQuestion.seatName} 提问（全场已停车等回答）
          </div>
          <div style={{ fontSize: 13, marginBottom: 8 }}>{session.pendingQuestion.question}</div>
          {session.pendingQuestion.default ? <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 8 }}>建议默认：{session.pendingQuestion.default}</div> : null}
          <div style={{ display: 'flex', gap: 8 }}>
            <Input value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="你的回答…" />
            <Button
              disabled={!answer.trim() || busy}
              onClick={() => void act(async () => { await api('note', { id: session.id, kind: 'answer', text: answer }); setAnswer('') })}
            >回答并继续</Button>
          </div>
        </div>
      ) : null}

      <StopBanner stop={stop} session={session} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="gp-panel-live">
          {canInterject ? (
            <>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="向全场插话（下一轮全体可见、必须回应）…" />
                </div>
                <Button
                  disabled={!note.trim() || busy}
                  onClick={() => void act(async () => { await api('note', { id: session.id, kind: 'note', text: note }); setNote('') })}
                >插话</Button>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 12, opacity: 0.7, whiteSpace: 'nowrap' }}>点名提问</span>
                <select value={askSeat} onChange={(e) => setAskSeat(e.target.value)} style={selectStyle} data-testid="gp-ask-seat">
                  {cfg.seats.map((sid) => <option key={sid} value={sid}>{seatName(sid)}</option>)}
                </select>
                <div style={{ flex: 1 }}>
                  <Input value={askText} onChange={(event) => setAskText(event.target.value)} placeholder="向该席点名提问（下一轮它的第一段必须回答）…" />
                </div>
                <Button
                  disabled={!askText.trim() || !askSeat || busy}
                  onClick={() => void act(async () => { await api('note', { id: session.id, kind: 'ask', targetSeat: askSeat, text: askText }); setAskText('') })}
                >点名</Button>
              </div>
            </>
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
            <div style={{ fontSize: 13, opacity: 0.6 }}>
              待开议：点下面按钮唤主席开场（起一条「众神殿」预设会话，主席自动取件本议题开始第 1 轮）。
              <div style={{ marginTop: 8 }}><Button onClick={startChairmanQuiet}>唤主席开场</Button></div>
            </div>
          ) : null}

          {(() => {
            let lastRound: number | null = null
            return lines.map((line) => {
              if (line.kind === 'n') return <UserNoteCard key={line.n.id} n={line.n} seatName={seatName} />
              const header = lastRound !== line.c.round ? (
                <div key={'h-' + line.c.id} style={{ fontSize: 11, opacity: 0.5, marginTop: 4 }}>
                  ── 第 {line.c.round} 轮{line.c.round === 1 ? '（开场）' : ''} ──
                </div>
              ) : null
              lastRound = line.c.round
              return (
                <Fragment key={line.c.id}>
                  {header}
                  <ContributionCard c={line.c} seatName={seatName} />
                </Fragment>
              )
            })
          })()}
        </div>
      ) : null}

      {tab === 'map' ? (
        <TopologyView session={session} seats={seats} seatName={seatName} onSeat={setDrawerSeat} />
      ) : null}

      {tab === 'seats' ? (
        <SeatWall session={session} seats={seats} seatName={seatName} onSeat={setDrawerSeat} />
      ) : null}

      {tab === 'ledger' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="gp-panel-ledger">
          <div style={CARD}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              分歧台账（open {openIssues.length}/{(session.issues || []).length}）
            </div>
            {(session.issues || []).length === 0 ? (
              <div style={{ fontSize: 12, opacity: 0.6 }}>还没有台账条目——席位声明剩余分歧或定向质疑时自动入账。</div>
            ) : session.issues.map((i) => <LedgerItem key={i.id} i={i} />)}
          </div>
          <ChairReceiptsCard receipts={receipts} seatName={seatName} />
        </div>
      ) : null}

      {tab === 'minutes' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="gp-panel-minutes">
          {session.verdict ? (
            <VerdictCard
              session={session}
              busy={busy}
              onSignoff={async (noteText) => {
                await act(async () => { await api('signoff', { id: session.id, note: noteText }) })
              }}
            />
          ) : (
            <div style={{ ...CARD, fontSize: 13, opacity: 0.6 }} data-testid="gp-no-verdict">
              {session.status === 'completed' ? '本场已结束但还没有终局小结——可用上方「手动收口…」补落（同一道共识门）。' : '收口后这里出终局小结：核心结论、建议、成功标准覆盖、行动提案与分歧复核。'}
            </div>
          )}
          {(session.warnings || []).length ? (
            <details style={CARD} data-testid="gp-warnings">
              <summary style={{ fontSize: 12, opacity: 0.7, cursor: 'pointer' }}>审计与警示（{session.warnings!.length}，新在上）</summary>
              {[...session.warnings!].reverse().map((w, i) => (
                <div key={i} style={{ fontSize: 12, opacity: 0.75, padding: '3px 0', borderTop: `1px solid ${BORDER_L3}` }}>· {w}</div>
              ))}
            </details>
          ) : null}
        </div>
      ) : null}

      {drawerSeat ? (
        <SeatDetailDrawer session={session} seatId={drawerSeat} seats={seats} seatName={seatName} onClose={() => setDrawerSeat('')} />
      ) : null}

      {error ? <div style={{ color: '#ef4444', fontSize: 12 }}>{error}</div> : null}
    </div>
  )
}

// ── 主面板 ──

type FilterId = 'all' | 'active' | 'done' | 'interrupted' | 'closed'

const FILTER_LABEL: Record<FilterId, string> = {
  all: '全部', active: '进行中', done: '已收口', interrupted: '中断', closed: '取消与失败',
}

const filterOf = (s: SessionRow): FilterId =>
  ACTIVE_STATUSES.includes(s.status) ? 'active' : s.status === 'completed' ? 'done' : s.status === 'interrupted' ? 'interrupted' : 'closed'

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
  const selectedRef = useRef('')
  selectedRef.current = selected

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), [])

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

  const startChairman = useCallback(async () => {
    try {
      await startChairmanSession()
    } catch { /* 无壳通道就只建档，用户手动起会话 */ }
  }, [])

  const onStart = async (id: string) => {
    await startChairman()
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

  return (
    <div className="gp-root" style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%', padding: '14px 16px', overflow: 'auto', borderRadius: 14 }}>
      <style>{THEME_STYLE}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div className="gp-gold-word" style={{ fontSize: 17, fontWeight: 800, letterSpacing: 1 }}>众神殿</div>
        <span style={{ fontSize: 12, opacity: 0.6 }}>本机异构四席圆桌 · 议事台</span>
        <span style={{ flex: 1 }} />
        <Button onClick={refresh}><IconRefreshOutlineRegular /></Button>
        <Button onClick={() => { setComposing(true); setSelected(''); setDetail(null) }}>
          <IconPlusOutlineRegular /> 开议题
        </Button>
      </div>

      <Roster seats={seats} />

      {phase === 'failed' ? (
        <div style={{ color: '#ef4444', fontSize: 13 }} data-testid="gp-failed">
          <IconWarningTriangleOutlineRegular /> 数据面不可用：{error}
        </div>
      ) : null}

      {composing ? (
        <Composer onDone={(id) => { setComposing(false); void onStart(id) }} onCancel={() => setComposing(false)} seatRows={seats} />
      ) : null}

      {detail ? (
        <SessionView session={detail} reply={reply} seats={seats} onRefresh={refresh} onBack={() => { setSelected(''); setDetail(null); setReply(null) }} onOpen={(id) => void open(id)} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-testid="gp-list">
          {sessions.length > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {(Object.keys(FILTER_LABEL) as FilterId[]).map((f) => (
                <Button key={f} variant={filter === f ? undefined : 'outline'} onClick={() => setFilter(f)}>{FILTER_LABEL[f]}</Button>
              ))}
              <div style={{ flex: 1 }} />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜标题 / 场次 ID" />
            </div>
          ) : null}
          {sessions.length === 0 && phase === 'ready' ? (
            <div style={{ fontSize: 13, opacity: 0.6 }}>还没有议题——点右上「开议题」立一场。</div>
          ) : null}
          {shown.map((s) => (
            <div
              key={s.id}
              data-testid="gp-row"
              className="gp-list-row"
              onClick={() => void open(s.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, cursor: 'pointer',
                border: `1px solid ${BORDER}`,
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: 999, background: STATUS_HUE[s.status], flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title || s.id}</div>
                <div style={{ fontSize: 11, opacity: 0.6 }}>
                  {STATUS_LABEL[s.status]} · {fmtTime(s.createdAt)} · 发言 {s.contributions} · open 台账 {s.openIssues}{s.hasVerdict ? ' · 已出小结' : ''}{s.signedOff ? ' · 已签注' : ''}
                </div>
              </div>
              {s.status === 'interrupted' ? <Tag tone="warning">可续跑</Tag> : null}
              {s.openIssues > 0 && ACTIVE_STATUSES.includes(s.status) ? <Tag tone="warning">{s.openIssues} 项待收口</Tag> : null}
              <span style={{ fontSize: 11, opacity: 0.5 }}>{s.id}</span>
            </div>
          ))}
        </div>
      )}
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
  // 起会话链（横幅「唤主席开场」/开议题自动起会话）：照 wenxue startEditing——
  // 找赋牌「众神殿」的工作区，回退当前默认；agentPreset=pantheon。
  ;(window as unknown as Record<string, unknown>).__gaeaPantheonStart = async (label: string) => {
    const uw = c.get?.('uiWorkspace') as {
      createNamed?: (opts: { workspaceId: string; agentPreset?: string }) => Promise<string>
      openSession?: (sessionId: string) => Promise<unknown>
      startSession?: (workspaceId: string, opts?: { agentPreset?: string }) => Promise<unknown>
      workspaces?: { list?: { getSnapshot?: () => { items?: { workspaceId: string; title?: string; path?: string }[] } } }
    } | undefined
    if (!uw || typeof uw.createNamed !== 'function' || typeof uw.openSession !== 'function') throw new Error('uiWorkspace 不可用（createNamed/openSession 缺席）')
    const items = uw.workspaces?.list?.getSnapshot?.()?.items || []
    let assigned: string[] = []
    try {
      const raw = JSON.parse(localStorage.getItem('gaea.board-workspaces.v1') || '{}')
      const src = raw && raw.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
      for (const wid of Object.keys(src)) {
        const list = Array.isArray(src[wid]) ? src[wid] : []
        if (list.includes(label)) assigned.push(wid)
      }
    } catch { /* 无赋牌表就走默认 */ }
    const target = items.find((w) => assigned.includes(w.workspaceId))
      || items.find((w) => w.title === label)
      || items.find((w) => w.title === 'default-workspace' || /default-workspace/i.test(w.path || ''))
      || items[0]
    // createNamed 建会话拿 id，再走壳层自己的开会话通道（fork-sidebar 监听
    // gaea-open-session → openSessionById；uw.openSession 真机实测会被当前视图覆盖）。
    const sid = await uw.createNamed({ workspaceId: target.workspaceId, agentPreset: 'pantheon' })
    ;(window as unknown as Record<string, unknown>).__gaeaPantheonLastSid = sid
    window.dispatchEvent(new CustomEvent('gaea-open-session', { detail: { sessionId: sid } }))
  }
  c.slots.inject('conversation.session.header.actions', () =>
    c.slots!.register({ name: 'conversation.session.header.actions', id: 'pantheon-db-gate', order: 904 }, PantheonTabGate),
  )
}

export const inject = ['slots', 'uiWorkspace']
export { apply }
