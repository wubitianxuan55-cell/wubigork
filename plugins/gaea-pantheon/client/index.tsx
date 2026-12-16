// gaea-pantheon — 众神殿面板（名册 / 议题列表 / 开议题 / 议题详情·直播·纪要·签注）。
// 数据走同源 POST /api/gaea-pantheon {endpoint, payload}（gaea-memory 同款 RPC 契约）。
// 直播口径：running/waiting_input 场次 1.5s 轮询（页面不可见即停）——宿主半边在
// 席位执行中增量落盘 live 快照，这里只读。
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Button,
  IconPlusOutlineRegular,
  IconRefreshOutlineRegular,
  IconWarningTriangleOutlineRegular,
  Input,
  MarkdownText,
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
}

interface Issue {
  id: string
  round: number
  seatName?: string
  origin: string
  summary: string
  status: 'open' | 'resolved' | 'dissent'
  evidence?: string
  flipCondition?: string
  verification?: string
  targetContributionId?: string
}

interface Note {
  id: string
  kind: 'note' | 'answer'
  text: string
  createdAt: number
}

type SessionStatus = 'briefing' | 'running' | 'waiting_input' | 'paused' | 'completed' | 'cancelled' | 'failed'
interface SessionDetail {
  id: string
  title: string
  status: SessionStatus
  gatePending?: boolean
  parentId?: string
  createdAt: number
  config: { rounds: number; seats: string[] }
  brief: { topic: string; context?: string; successCriteria?: string; materials?: { name: string; content: string }[] }
  contributions: Contribution[]
  issues: Issue[]
  notes: Note[]
  verdict?: Record<string, unknown> | null
  signoff?: { at: number; note: string; verdictSha256: string } | null
  pendingQuestion?: { questionId: string; seatName: string; question: string; default: string } | null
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

const STATUS_LABEL: Record<SessionStatus, string> = {
  briefing: '待开议',
  running: '议事中',
  waiting_input: '等用户输入',
  paused: '轮间停车',
  completed: '已收口',
  cancelled: '已取消',
  failed: '失败',
}

const STATUS_HUE: Record<SessionStatus, string> = {
  briefing: 'var(--dsw-alias-label-secondary, #8a8f99)',
  running: '#3b82f6',
  waiting_input: '#f59e0b',
  paused: '#f59e0b',
  completed: '#22c55e',
  cancelled: '#8a8f99',
  failed: '#ef4444',
}

const SEAT_HUE: Record<string, string> = {
  codex: '#10b981',
  gaea: '#3b82f6',
  grok: '#a855f7',
  zcode: '#f59e0b',
  chairman: '#64748b',
  user: '#e11d48',
}

const ACT_LABEL: Record<string, string> = {
  claim: '主张', challenge: '质疑', respond: '回应', revise: '修正', reinforce: '补强', broaden: '拓宽',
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
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 起一条 pantheon 预设会话（apply 在壳上挂的 __gaeaPantheonStart；shell 通道缺席时只建档）。 */
async function startChairmanSession(): Promise<void> {
  const fn = (window as unknown as { __gaeaPantheonStart?: (label: string) => Promise<void> }).__gaeaPantheonStart
  if (typeof fn === 'function') await fn('众神殿')
}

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const toggleSeat = (id: string) => {
    setSeats((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  }

  const selectStyle: CSSProperties = {
    background: 'transparent', color: 'inherit', border: '1px solid var(--dsw-alias-border-l2, #333)', borderRadius: 8, padding: '4px 8px', fontSize: 12,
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
      const out = await api<{ session: SessionDetail }>('start', { title, context, successCriteria, materials: list, rounds, seats, mode, path, budgetMinutes, pauseEachRound })
      onDone(out.session.id)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 15, fontWeight: 600 }}>开议题</div>
      <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="议题（一句话，必填）" />
      <Input value={context} onChange={(event) => setContext(event.target.value)} placeholder="背景与约束（可选，多行）" />
      <Input value={successCriteria} onChange={(event) => setSuccessCriteria(event.target.value)} placeholder="成功标准（可选，一行一条——终局逐条核对）" />
      <Input value={materials} onChange={(event) => setMaterials(event.target.value)} placeholder={'材料（可选）：多块用一行 --- 分隔，块首行「名：xxx」为材料名'} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, opacity: 0.8 }}>上场席位</span>
        {seatRows.map((sr) => (
          <label key={sr.id} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, opacity: sr.available ? 1 : 0.55 }} title={sr.available ? sr.detail : sr.reason}>
            <input type="checkbox" checked={seats.includes(sr.id)} onChange={() => toggleSeat(sr.id)} />
            {sr.name}
          </label>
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
          style={{ width: 60, background: 'transparent', color: 'inherit', border: '1px solid var(--dsw-alias-border-l2, #333)', borderRadius: 8, padding: '4px 8px' }}
        />
        <span style={{ fontSize: 12, opacity: 0.8 }}>墙钟预算(分)</span>
        <input
          type="number" min={0} max={720} value={budgetMinutes}
          onChange={(e) => setBudgetMinutes(Math.max(0, Math.round(Number(e.target.value) || 0)))}
          style={{ width: 60, background: 'transparent', color: 'inherit', border: '1px solid var(--dsw-alias-border-l2, #333)', borderRadius: 8, padding: '4px 8px' }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
          <input type="checkbox" checked={pauseEachRound} onChange={(e) => setPauseEachRound(e.target.checked)} />
          每轮之间停一次（决策门）
        </label>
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
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {seats.map((s) => (
        <div
          key={s.id}
          title={s.available ? (s.detail || s.model) : (s.reason || '不可用')}
          style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 12,
            border: '1px solid var(--dsw-alias-border-l2, #333)', opacity: s.available ? 1 : 0.55,
          }}
        >
          <span
            style={{
              width: 10, height: 10, borderRadius: 999,
              background: s.available ? (SEAT_HUE[s.id] || '#3b82f6') : 'var(--dsw-alias-label-secondary, #8a8f99)',
              boxShadow: s.available ? `0 0 0 3px color-mix(in srgb, ${SEAT_HUE[s.id] || '#3b82f6'} 18%, transparent)` : 'none',
            }}
          />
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

function ContributionCard({ c, live }: { c: Contribution; live?: string }) {
  const hue = SEAT_HUE[c.seatId] || '#64748b'
  const phaseLabel = c.phase === 'moderation' ? '主席小结' : c.phase === 'opening' ? '开场' : '讨论'
  return (
    <div style={{
      border: '1px solid var(--dsw-alias-border-l2, #333)', borderRadius: 12, padding: '10px 12px',
      borderLeft: `3px solid ${hue}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: hue }}>{c.seatName}</span>
        <span style={{ fontSize: 11, opacity: 0.6 }}>第 {c.round} 轮 · {phaseLabel} · {fmtTime(c.createdAt)}</span>
        {c.usage && c.usage.inputTokens ? (
          <span style={{ fontSize: 11, opacity: 0.45 }}>tokens ↑{c.usage.inputTokens ?? 0} ↓{c.usage.outputTokens ?? 0}{c.usage.cacheReadTokens ? `（缓存 ${c.usage.cacheReadTokens}）` : ''}</span>
        ) : null}
      </div>
      {live ? (
        <div style={{ fontSize: 12, whiteSpace: 'pre-wrap', opacity: 0.85, maxHeight: 160, overflow: 'hidden' }}>
          <span style={{ fontSize: 11, color: '#3b82f6' }}>● 发言中…{'\n'}</span>
          {live.slice(-1600)}
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, lineHeight: 1.6 }}>
            <MarkdownText content={c.content} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} />
          </div>
          <ProtocolChips p={c.protocol} />
          {c.protocol?.needsInput ? (
            <div style={{ marginTop: 6, fontSize: 12, color: '#f59e0b' }}>NEEDS INPUT：{c.protocol.needsInput.question}</div>
          ) : null}
        </>
      )}
    </div>
  )
}

// ── 议题详情 ──

function SessionView({
  session, seats, onRefresh, onBack, onOpen,
}: {
  session: SessionDetail
  seats: SeatRow[]
  onRefresh: () => void
  onBack: () => void
  onOpen: (id: string) => void
}) {
  const [answer, setAnswer] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const seatName = (id: string) => seats.find((s) => s.id === id)?.name || (id === 'chairman' ? '主席' : id)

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

  const modeLabel = ({ roundtable: '圆桌会诊', inquiry: '定向质询', redteam: '红队评审' } as Record<string, string>)[String(session.config.mode)] || ''
  const pathLabel = ({ round_robin: '圆桌接力', independent: '独立开场', blind: '互盲驳论' } as Record<string, string>)[String((session.config as Record<string, unknown>).path)] || ''
  const budgetLabel = Number((session.config as Record<string, unknown>).budgetMinutes) > 0 ? String((session.config as Record<string, unknown>).budgetMinutes) : ''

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
      void startChairmanSession()
    })
  }

  const startFollowUp = async () => {
    await act(async () => {
      const out = await api<{ session: SessionDetail }>('start', {
        title: '【续议】' + session.title,
        context: '',
        successCriteria: session.brief.successCriteria || '',
        materials: session.brief.materials || [],
        rounds: session.config.rounds,
        seats: session.config.seats,
        mode: session.config.mode,
        path: (session.config as Record<string, unknown>).path,
        budgetMinutes: (session.config as Record<string, unknown>).budgetMinutes,
        pauseEachRound: Boolean((session.config as Record<string, unknown>).pauseEachRound),
        parentId: session.id,
      })
      onOpen(out.session.id)
      await startChairmanSession()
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Button onClick={onBack}>← 议题列表</Button>
        <span style={{
          fontSize: 12, padding: '2px 10px', borderRadius: 999,
          color: STATUS_HUE[session.status], border: `1px solid color-mix(in srgb, ${STATUS_HUE[session.status]} 40%, transparent)`,
        }}>{STATUS_LABEL[session.status]}</span>
        <span style={{ fontSize: 12, opacity: 0.6 }}>
          {session.id} · 轮数上限 {session.config.rounds} · 名册 {session.config.seats.map(seatName).join('/')}
          {modeLabel ? ` · ${modeLabel}` : ''}{pathLabel ? ` · ${pathLabel}` : ''}{budgetLabel ? ` · 预算 ${budgetLabel} 分` : ''}
          {session.parentId ? ` · 续议自 ${session.parentId}` : ''}
        </span>
        <span style={{ flex: 1 }} />
        <Button onClick={exportMd}>导出纪要</Button>
        <Button onClick={exportJson}>导出 JSON</Button>
        {session.status === 'completed' ? <Button onClick={startFollowUp} disabled={busy}>续议新场</Button> : null}
        {session.status === 'completed' && !session.signoff ? (
          <Button onClick={() => void act(async () => { await api('signoff', { id: session.id }) })} disabled={busy}>签注本小结</Button>
        ) : null}
        {['running', 'waiting_input', 'briefing'].includes(session.status) ? (
          <Button onClick={() => void act(async () => { await api('cancel', { id: session.id }) })} disabled={busy}>终止本场</Button>
        ) : null}
        <Button onClick={() => void act(async () => { await api('remove', { id: session.id }); onBack() })} disabled={busy}>删除</Button>
      </div>

      <div style={{ border: '1px solid var(--dsw-alias-border-l2, #333)', borderRadius: 12, padding: '10px 12px' }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{session.title}</div>
        {session.brief.successCriteria ? <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}><b>成功标准：</b>{session.brief.successCriteria}</div> : null}
        {session.brief.context ? <div style={{ fontSize: 12, opacity: 0.8 }}><b>背景：</b>{session.brief.context}</div> : null}
        {session.brief.materials?.length ? <div style={{ fontSize: 12, opacity: 0.6 }}>材料 {session.brief.materials.length} 块</div> : null}
      </div>

      {session.gatePending ? (
        <div style={{ border: '1px solid #f59e0b', borderRadius: 12, padding: '10px 12px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f59e0b', marginBottom: 6 }}>轮间决策门待放行（每轮之间停一次）</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button onClick={() => void releaseGate()} disabled={busy}>放行下一轮</Button>
            <span style={{ fontSize: 12, opacity: 0.6, alignSelf: 'center' }}>放行后自动唤起主席会话——在其输入框发任意消息（如「继续」）即开下一轮。</span>
          </div>
        </div>
      ) : null}

      {session.pendingQuestion ? (
        <div style={{ border: '1px solid #f59e0b', borderRadius: 12, padding: '10px 12px' }}>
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

      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="向全场插话（下一轮全体可见、必须回应）…" />
        </div>
        <Button
          disabled={!note.trim() || busy}
          onClick={() => void act(async () => { await api('note', { id: session.id, kind: 'note', text: note }); setNote('') })}
        >插话</Button>
      </div>

      {(session.issues || []).length ? (
        <div style={{ border: '1px solid var(--dsw-alias-border-l2, #333)', borderRadius: 12, padding: '10px 12px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>分歧台账（open {openIssues.length}/{session.issues.length}）</div>
          {session.issues.map((i) => (
            <div key={i.id} style={{ fontSize: 12, padding: '4px 0', borderTop: '1px solid var(--dsw-alias-border-l3, #222)' }}>
              <span style={{ fontWeight: 600 }}>{i.id}</span>
              <span style={{ opacity: 0.55 }}> · 第 {i.round} 轮 {i.seatName || i.seatId} · </span>
              <span style={{ color: i.status === 'open' ? '#f59e0b' : i.status === 'dissent' ? '#a855f7' : '#22c55e' }}>
                {i.status === 'open' ? '未闭合' : i.status === 'dissent' ? '保留异议' : '已闭合'}
              </span>
              <div style={{ opacity: 0.85 }}>{i.summary}{i.targetContributionId ? `（对象 ${i.targetContributionId}）` : ''}</div>
              {i.status === 'open' && i.verification ? <div style={{ opacity: 0.55 }}>下一步核验：{i.verification}</div> : null}
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {runningSeats.map((sid) => (
          <ContributionCard
            key={'live-' + sid}
            c={{ id: 'live', phase: 'discussion', round: 0, seatId: sid, seatName: seatName(sid), content: '', protocol: {}, createdAt: Date.now() }}
            live={session.live[sid]?.buffer || ''}
          />
        ))}
        {(session.contributions || []).length === 0 && runningSeats.length === 0 ? (
          <div style={{ fontSize: 13, opacity: 0.6 }}>
            待开议：点下面按钮唤主席开场（起一条「众神殿」预设会话，主席自动取件本议题开始第 1 轮），或去「众神殿」板块开新会话。
            <div style={{ marginTop: 8 }}><Button onClick={() => void startChairmanSession()}>唤主席开场</Button></div>
          </div>
        ) : null}
        {(session.contributions || []).map((c) => <ContributionCard key={c.id} c={c} />)}
      </div>

      {session.verdict ? (
        <div style={{ border: '1px solid #22c55e', borderRadius: 12, padding: '10px 12px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#22c55e', marginBottom: 6 }}>
            终局小结（Verdict）{session.signoff ? ' · 已签注' : ' · 待签注'}
          </div>
          <div style={{ fontSize: 13 }}>
            <MarkdownText content={'```json\n' + JSON.stringify(session.verdict, null, 2) + '\n```'} labels={{ code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '脚注' }} />
          </div>
          {session.signoff ? (
            <div style={{ fontSize: 11, opacity: 0.6, marginTop: 6 }}>
              签注 {fmtTime(session.signoff.at)} · SHA256 {session.signoff.verdictSha256.slice(0, 16)}…{session.signoff.note ? ' · ' + session.signoff.note : ''}
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <div style={{ color: '#ef4444', fontSize: 12 }}>{error}</div> : null}
    </div>
  )
}

// ── 主面板 ──

function PantheonPanel() {
  const [seats, setSeats] = useState<SeatRow[]>([])
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [selected, setSelected] = useState<string>('')
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [composing, setComposing] = useState(false)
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
            const d = await api<{ session: SessionDetail }>('get', { id: want })
            if (!cancelled) setDetail(d.session)
          } catch {
            if (!cancelled) { setDetail(null); setSelected('') }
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%', padding: '14px 16px', overflow: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>众神殿</div>
        <span style={{ fontSize: 12, opacity: 0.6 }}>本机异构四席圆桌 · 议事台</span>
        <span style={{ flex: 1 }} />
        <Button onClick={refresh}><IconRefreshOutlineRegular /></Button>
        <Button onClick={() => { setComposing(true); setSelected(''); setDetail(null) }}>
          <IconPlusOutlineRegular /> 开议题
        </Button>
      </div>

      <Roster seats={seats} />

      {phase === 'failed' ? (
        <div style={{ color: '#ef4444', fontSize: 13 }}>
          <IconWarningTriangleOutlineRegular /> 数据面不可用：{error}
        </div>
      ) : null}

      {composing ? (
        <Composer onDone={(id) => { setComposing(false); void onStart(id) }} onCancel={() => setComposing(false)} seatRows={seats} />
      ) : null}

      {detail ? (
        <SessionView session={detail} seats={seats} onRefresh={refresh} onBack={() => { setSelected(''); setDetail(null) }} onOpen={(id) => void open(id)} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sessions.length === 0 && phase === 'ready' ? (
            <div style={{ fontSize: 13, opacity: 0.6 }}>还没有议题——点右上「开议题」立一场。</div>
          ) : null}
          {sessions.map((s) => (
            <div
              key={s.id}
              onClick={() => void open(s.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, cursor: 'pointer',
                border: '1px solid var(--dsw-alias-border-l2, #333)',
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: 999, background: STATUS_HUE[s.status], flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title || s.id}</div>
                <div style={{ fontSize: 11, opacity: 0.6 }}>
                  {STATUS_LABEL[s.status]} · {fmtTime(s.createdAt)} · 发言 {s.contributions} · open 台账 {s.openIssues}{s.hasVerdict ? ' · 已出小结' : ''}{s.signedOff ? ' · 已签注' : ''}
                </div>
              </div>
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
