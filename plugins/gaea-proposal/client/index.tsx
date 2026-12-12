// gaea-proposal — 方案库真面板（M3.5）。浏览三级数据（方案清单 → 标题树 →
// 小节阅读）+ 检索 + 元数据编辑/删除（面板即确认，写动作落证据卡 actor=panel）
// + 运维日志。数据经同源 /gaea/papi/*（宿主路由代理旁车 -http 面，见
// lib/index.js；/gaea/api 已被造价面板占用，方案走独立命名空间）。
// 同时注册 conversation.view「方案库」标签——按会话预设动态挂/摘（与造价
// 数据库标签同款门卫；只在方案预设会话出现）。注意：jsx 自动运行时第三参是
// key——children 一律放 props。
import { jsx, jsxs } from 'react/jsx-runtime'
import { useEffect, useState } from 'react'

const PANEL_ID = 'gaea-proposal'
const API = '/gaea/papi'

async function api(path, opts) {
  const r = await fetch(API + path, opts)
  const j = await r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }))
  if (!j.ok) throw new Error(j.error || '请求失败')
  return j
}

const btn = {
  border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 6, padding: '3px 10px',
  background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)',
  fontSize: 12, cursor: 'pointer',
}
const input = {
  border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 6, padding: '3px 8px',
  background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
  fontSize: 12, width: '100%', boxSizing: 'border-box',
}
const card = {
  border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8, padding: '10px 12px',
  background: 'var(--dsw-alias-bg-layer-1)', display: 'flex', flexDirection: 'column', gap: 6,
}
const rowLine = { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, minWidth: 0 }

function Btn({ onClick, children }) {
  return jsx('button', { style: btn, onClick, children })
}

function Field({ label, value, onChange }) {
  return jsxs('label', { style: { display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: [
    label,
    jsx('input', { style: input, value: value ?? '', onChange: (e) => onChange(e.target.value) }),
  ] })
}

function orDash(v) { return v ? v : '—' }

// ── 标题树 + 阅读 ────────────────────────────────────────────────────

function ProposalDetail({ name, onBack }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [cur, setCur] = useState(null)
  const [read, setRead] = useState(null)
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(null)

  const loadOutline = () => api('/outline?name=' + encodeURIComponent(name)).then((j) => {
    setData(j)
    setCur(null); setRead(null)
  }).catch((e) => setErr(String(e)))
  useEffect(() => { loadOutline() }, [name])

  const openSection = (id, nextOffset) => {
    setCur(id)
    api('/section?id=' + id + '&offset=' + (nextOffset || 0)).then((j) => {
      setRead(j.read); setOffset(nextOffset || 0); setErr('')
    }).catch((e) => setErr(String(e)))
  }

  const startEdit = () => {
    const p = data.proposal
    setForm({ title: p.Title, project_type: p.ProjectType, year: p.Year, summary: p.Summary, workspace: p.Workspace })
    setEditing(true)
  }
  const saveMeta = async () => {
    try {
      await api('/meta/update', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, ...form }) })
      setEditing(false); setErr(''); loadOutline()
    } catch (e) { setErr(String(e)) }
  }
  const del = async () => {
    if (!confirm('删除方案《' + name + '》？（标题节点与索引一并清除，不可恢复；可回滚）')) return
    try {
      await api('/proposal/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) })
      onBack()
    } catch (e) { setErr(String(e)) }
  }

  if (err && !data) return jsxs('div', { children: [
    jsx('div', { style: { color: 'var(--dsw-state-danger)' }, children: err }),
    jsx(Btn, { onClick: onBack, children: '返回' }),
  ] })
  if (!data) return jsx('div', { children: '加载中…' })
  const p = data.proposal
  const secs = data.sections || []
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx(Btn, { onClick: onBack, children: '← 方案列表' }),
      jsx('strong', { style: { fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: p.Title }),
      editing
        ? jsxs('div', { style: { display: 'flex', gap: 6 }, children: [
          jsx(Btn, { onClick: saveMeta, children: '保存' }),
          jsx(Btn, { onClick: () => setEditing(false), children: '取消' }),
        ] })
        : jsx(Btn, { onClick: startEdit, children: '编辑信息' }),
      jsx(Btn, { onClick: del, children: '删除' }),
    ] }),
    editing && jsxs('div', { style: { ...card, background: 'var(--dsw-alias-bg-layer-2)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }, children: [
      jsx(Field, { label: '标题', value: form.title, onChange: (v) => setForm({ ...form, title: v }) }),
      jsx(Field, { label: '类型', value: form.project_type, onChange: (v) => setForm({ ...form, project_type: v }) }),
      jsx(Field, { label: '年度', value: form.year, onChange: (v) => setForm({ ...form, year: v }) }),
      jsx(Field, { label: '落点（工作区）', value: form.workspace, onChange: (v) => setForm({ ...form, workspace: v }) }),
      jsx(Field, { label: '摘要', value: form.summary, onChange: (v) => setForm({ ...form, summary: v }) }),
    ] }),
    jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }, children: `${orDash(p.ProjectType)} / ${orDash(p.Year)}｜${p.Status}｜${secs.length} 节｜来源 ${orDash(p.Source)}` }),
    jsx('div', { style: card, children: jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 420, overflowY: 'auto' }, children: secs.map((s) => jsx('div', {
      style: { ...rowLine, cursor: 'pointer', borderRadius: 6, padding: '2px 6px', background: cur === s.ID ? 'var(--dsw-alias-state-business-primary)' : 'transparent', color: cur === s.ID ? 'var(--dsw-alias-label-primary-inverted)' : 'inherit' },
      onClick: () => openSection(s.ID),
      children: jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: `${'　'.repeat(Math.max(0, s.Level - 1))}[${s.ID}] ${s.Title}` },
    ) }, s.ID)) }) }),
    read && jsxs('div', { style: card, children: [
      jsxs('div', { style: { fontSize: 13, fontWeight: 600 }, children: [read.Section.Title, '（', read.Total, ' 字）'] }),
      jsx('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', marginBottom: 4 }, children: read.Section.TitlePath }),
      jsx('pre', { style: { margin: 0, fontSize: 12, whiteSpace: 'pre-wrap', lineHeight: 1.55, maxHeight: 420, overflowY: 'auto', fontFamily: 'inherit' }, children: read.Text || '（本节标题下没有正文）' }),
      jsxs('div', { style: { display: 'flex', gap: 6, marginTop: 4 }, children: [
        read.HasMore && jsx(Btn, { onClick: () => openSection(cur, offset + (read.Text || '').length), children: '续读' }),
        read.HasMore && jsx('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', alignSelf: 'center' }, children: `已读到第 ${offset + (read.Text || '').length} 字 / 共 ${read.Total}` }),
      ] }),
    ] }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

// ── 检索 ─────────────────────────────────────────────────────────────

function SearchTab() {
  const [kw, setKw] = useState('')
  const [res, setRes] = useState(null)
  const [err, setErr] = useState('')
  const run = (q) => {
    api('/search?limit=20&query=' + encodeURIComponent(q ?? kw)).then((j) => { setRes(j.result); setErr('') }).catch((e) => setErr(String(e)))
  }
  useEffect(() => { run('') }, [])
  const hits = res ? (res.hits || []) : []
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx('input', { style: input, placeholder: '搜方案库（关键词空格分隔都需出现；空=看清单）', value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') run() } }),
      jsx(Btn, { onClick: () => run(), children: '搜' }),
    ] }),
    res && jsx('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: `命中 ${hits.length} 条${res.Total ? ' / 共 ' + res.Total : ''}${res.Note ? '｜' + res.Note : ''}` }),
    jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 460, overflowY: 'auto' }, children: hits.map((hh, i) => jsxs('div', { style: card, children: [
      jsxs('div', { style: { fontSize: 12.5, fontWeight: 600 }, children: [hh.ProposalTitle] }),
      jsx('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: `L${hh.Level}｜${hh.TitlePath}｜${hh.Chars} 字｜section_id=${hh.SectionID}` }),
      jsx('pre', { style: { margin: 0, fontSize: 11.5, whiteSpace: 'pre-wrap', color: 'var(--dsw-alias-label-secondary)', fontFamily: 'inherit' }, children: hh.Snippet }),
    ] }, i)) }),
    res && hits.length === 0 && jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '未命中。换词（两字以上专业词最稳）或清空看清单。' }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

// ── 运维日志 ─────────────────────────────────────────────────────────

function LogTab() {
  const [entries, setEntries] = useState([])
  const [err, setErr] = useState('')
  const load = () => api('/logs?limit=150').then((j) => { setEntries(j.entries || []); setErr('') }).catch((e) => setErr(String(e)))
  useEffect(() => { load() }, [])
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', flex: 1 }, children: '旁车调用日志（MCP + HTTP 面，新→旧）' }),
      jsx(Btn, { onClick: () => load(), children: '刷新' }),
    ] }),
    jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 420, overflowY: 'auto', fontSize: 11, fontFamily: 'monospace' }, children: entries.map((e, i) => jsxs('div', { style: { ...rowLine, borderTop: '1px solid var(--dsw-alias-border-l2)', paddingTop: 2 }, children: [
      jsx('span', { style: { flex: 'none', color: 'var(--dsw-alias-label-tertiary)' }, children: (e.ts || '').slice(5, 22) }),
      jsx('span', { style: { flex: 'none', width: 34, color: e.ok ? 'var(--dsw-alias-label-tertiary)' : 'var(--dsw-state-danger)' }, children: e.ok ? '✓' : '✗' }),
      jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: `${e.transport} ${e.tool}${e.action ? ' · ' + e.action : ''}` }),
      jsx('span', { style: { flex: 'none', width: 56, textAlign: 'right', color: 'var(--dsw-alias-label-tertiary)' }, children: e.durMs + 'ms' }),
      jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--dsw-state-danger)' }, children: e.err || '' }),
    ] }, i)) }),
    entries.length === 0 && jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '暂无记录。' }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

// ── 主面板 ───────────────────────────────────────────────────────────

function ProposalPanel() {
  const [tab, setTab] = useState('proposals')
  const [openName, setOpenName] = useState(null)
  const [proposals, setProposals] = useState([])
  const [err, setErr] = useState('')
  useEffect(() => {
    if (tab === 'proposals' && openName === null) {
      api('/proposals').then((j) => { setProposals(j.proposals || []); setErr('') }).catch((e) => setErr(String(e)))
    }
  }, [tab, openName])
  const tabBtn = (k, label) => jsx('button', {
    style: { ...btn, background: tab === k ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-bg-layer-2)', color: tab === k ? 'var(--dsw-alias-label-primary-inverted)' : 'var(--dsw-alias-label-primary)', border: 'none' },
    onClick: () => { setTab(k); setOpenName(null) },
    children: label,
  })
  return jsxs('div', {
    style: { height: '100%', width: '100%', padding: '18px 16px', overflowY: 'auto', background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)', boxSizing: 'border-box' },
    children: [
      jsxs('div', { style: { maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }, children: [
        jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [
          jsx('div', { style: { fontSize: 18, fontWeight: 650, flex: 1 }, children: '方案库' }),
          tabBtn('proposals', '方案'),
          tabBtn('search', '检索'),
          tabBtn('logs', '日志'),
        ] }),
        tab === 'proposals' && openName !== null && jsx(ProposalDetail, { name: openName, onBack: () => setOpenName(null) }),
        tab === 'proposals' && openName === null && jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 }, children: [
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '点开方案看标题树与正文；录入走方案板块会话（proposal_save，按标题层级）。' }),
          proposals.map((p) => jsxs('div', { style: { ...card, cursor: 'pointer' }, onClick: () => setOpenName(p.Name), children: [
            jsx('strong', { children: p.Status === '录入中' ? '〔录入中〕' : '✓' }),
            jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: p.Title }),
            jsx('span', { style: { color: 'var(--dsw-alias-label-tertiary)', fontSize: 11, flex: 'none' }, children: `${orDash(p.ProjectType)} ${orDash(p.Year)} · ${p.Sections} 节` }),
          ] }, p.Name)),
          proposals.length === 0 && jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '方案库为空——在方案板块会话里用 proposal_save 录入历史方案。' }),
        ] }),
        tab === 'search' && jsx(SearchTab, {}),
        tab === 'logs' && jsx(LogTab, {}),
        err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
        jsx('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: '元数据编辑与删除在此确认即生效（每笔落证据卡，方案板块会话可用 rollback 回滚）；正文修订走会话工具 proposal_update；批量录入走 proposal_save。' }),
      ] }),
    ],
  })
}

function PanelIcon() {
  return jsx('svg', {
    width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
    children: [
      jsx('path', { d: 'M7 3h8l4 4v14H7V3Z' }),
      jsx('path', { d: 'M15 3v4h4' }),
      jsx('path', { d: 'M10 12h6 M10 16h6' }),
    ],
  })
}

// ── 会话中心「方案库」标签门卫（按会话预设显隐，与造价数据库标签同款）──

let gateCtx = null
let disposeDbTab = null

function syncProposalDbTab(visible) {
  if (gateCtx === null) return
  if (visible && disposeDbTab === null) {
    disposeDbTab = gateCtx.slots.register(
      { name: 'conversation.view', id: 'proposal-db', order: 36, label: () => '方案库' },
      ProposalPanel,
    )
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab()
    disposeDbTab = null
  }
}

function ProposalTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.((state) => {
    const row = sessionId !== undefined ? state.byId[sessionId] : undefined
    const values = row && row.projectionValues
    return values && typeof values.agentPreset === 'string' ? values.agentPreset : undefined
  })
  useEffect(() => {
    syncProposalDbTab(preset === 'proposal')
  }, [preset])
  return null
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ProposalPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 41, label: '方案' }, PanelIcon),
  )
  gateCtx = ctx
  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register({ name: 'conversation.session.header.actions', id: 'proposal-db-gate', order: 901 }, ProposalTabGate),
  )
}

export const inject = ['slots']
export { apply }
