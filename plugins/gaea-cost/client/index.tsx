// gaea-cost — 造价库真面板（M2.5）。浏览三级数据 + 单条编辑/调价/删除（面板
// 即确认：用户在界面上点的就是确认；写动作落证据卡 actor=panel）。批量导入、
// 解析归类、算量与案卷工作流仍走会话工具（cost_project/cost_library/cad_ask）。
// 数据经同源 /gaea/api/*（宿主路由代理旁车 -http 面，见 lib/index.js）。
// 同时注册 conversation.view（会话中心「造价数据库」标签，与 对话/轨迹/上下文/
// 编队 同排）。注意：jsx 自动运行时第三参是 key——children 一律放 props。
import { jsx, jsxs } from 'react/jsx-runtime'
import { useEffect, useState } from 'react'

const PANEL_ID = 'gaea-cost'
const h = (n) => `${Math.round(n * 10) / 10}px`
const API = '/gaea/api'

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

function Field({ label, value, onChange, type }) {
  return jsxs('label', { style: { display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: [
    label,
    jsx('input', { style: input, value: value ?? '', type: type || 'text', onChange: (e) => onChange(e.target.value) }),
  ] })
}

function Btn({ onClick, children }) {
  return jsx('button', { style: btn, onClick, children })
}

// ── 项目 ─────────────────────────────────────────────────────────────

function ProjectDetail({ id, onBack }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState(false)
  const [rates, setRates] = useState(null)
  const [summary, setSummary] = useState('')
  const [editRow, setEditRow] = useState(null)

  const load = () => api('/project?id=' + id).then((j) => {
    setData(j)
    const p = j.project
    setRates({
      management_rate: p.managementRate, regulatory_rate: p.regulatoryRate,
      profit_rate: p.profitRate, tax_rate: p.taxRate,
      profit_includes_regulatory: p.profitIncludesRegulatory, control_price: p.controlPrice,
    })
  }).catch((e) => setErr(String(e)))
  useEffect(() => { load() }, [id])
  useEffect(() => { if (data) api('/summary?id=' + id).then((j) => setSummary(j.text)).catch(() => {}) }, [data])

  if (err) return jsxs('div', { children: [
    jsx('div', { style: { color: 'var(--dsw-state-danger)' }, children: err }),
    jsx(Btn, { onClick: onBack, children: '返回' }),
  ] })
  if (!data) return jsx('div', { children: '加载中…' })
  const p = data.project
  const saveRates = async () => {
    try {
      await api('/rates/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project_id: id, ...rates }) })
      setEditing(false); setErr(''); load()
    } catch (e) { setErr(String(e)) }
  }
  const saveRow = async () => {
    try {
      await api('/bill/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ item: editRow }) })
      setEditRow(null); setErr(''); load()
    } catch (e) { setErr(String(e)) }
  }
  const delRow = async (rowId) => {
    if (!confirm('删除这条清单行？（可回滚：造价板块会话里 rollback）')) return
    try {
      await api('/bill/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project_id: id, id: rowId }) })
      load()
    } catch (e) { setErr(String(e)) }
  }
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx(Btn, { onClick: onBack, children: '← 项目列表' }),
      jsx('strong', { style: { fontSize: 14 }, children: '#' + p.id + ' ' + p.name }),
    ] }),
    jsxs('div', { style: card, children: [
      jsxs('div', { style: rowLine, children: [
        jsx('strong', { style: { fontSize: 13 }, children: '封面与费率' }),
        jsx('div', { style: { flex: 1 } }),
        editing
          ? jsxs('div', { style: { display: 'flex', gap: 6 }, children: [
            jsx(Btn, { onClick: saveRates, children: '保存' }),
            jsx(Btn, { onClick: () => setEditing(false), children: '取消' }),
          ] })
          : jsx(Btn, { onClick: () => setEditing(true), children: '编辑费率' }),
      ] }),
      editing
        ? jsxs('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }, children: [
          jsx(Field, { label: '管理费率', value: rates.management_rate, onChange: (v) => setRates({ ...rates, management_rate: Number(v) }), type: 'number' }),
          jsx(Field, { label: '规费费率', value: rates.regulatory_rate, onChange: (v) => setRates({ ...rates, regulatory_rate: Number(v) }), type: 'number' }),
          jsx(Field, { label: '利润费率', value: rates.profit_rate, onChange: (v) => setRates({ ...rates, profit_rate: Number(v) }), type: 'number' }),
          jsx(Field, { label: '税率', value: rates.tax_rate, onChange: (v) => setRates({ ...rates, tax_rate: Number(v) }), type: 'number' }),
          jsx(Field, { label: '控制价（元）', value: rates.control_price, onChange: (v) => setRates({ ...rates, control_price: Number(v) }), type: 'number' }),
          jsx('label', { style: { display: 'flex', alignItems: 'end', gap: 4, fontSize: 11 }, children: [
            jsx('input', { type: 'checkbox', checked: !!rates.profit_includes_regulatory, onChange: (e) => setRates({ ...rates, profit_includes_regulatory: e.target.checked }) }),
            '利润基数含规费',
          ] }),
        ] })
        : jsxs('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }, children: [
          `费率 管=${p.managementRate} 规=${p.regulatoryRate} 利=${p.profitRate} 税=${p.taxRate}（0=显式不计取）`,
          jsx('br', {}),
          `计价=${cl0(p.pricing)}｜地点=${cl0(p.location)}｜专业 ${cl0(p.specialty)}｜地区 ${cl0(p.region)}｜计价期 ${cl0(p.pricePeriod)}｜控制价 ${p.controlPrice > 0 ? p.controlPrice.toFixed(2) : '未给'}`,
        ] }),
    ] }),
    jsxs('div', { style: card, children: [
      jsx('div', { style: { fontSize: 13, fontWeight: 600 }, children: `清单行 ${data.items.length}` }),
      jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 300, overflowY: 'auto' }, children: data.items.map((it) => jsxs('div', { style: { ...rowLine, borderTop: '1px solid var(--dsw-alias-border-l2)', paddingTop: 3 }, children: [
        jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: `[${it.code}] ${it.title}（${it.unit}）量=${it.quantity}` }),
        jsx(Btn, { onClick: () => setEditRow({ ...it }), children: '编辑' }),
        jsx(Btn, { onClick: () => delRow(it.id), children: '删' }),
      ] }, it.id)) }),
      editRow && jsxs('div', { style: { ...card, background: 'var(--dsw-alias-bg-layer-2)' }, children: [
        jsxs('div', { style: { fontSize: 12, fontWeight: 600 }, children: ['编辑行 ', editRow.code || '(自动码)', ' — ', editRow.title] }),
        jsxs('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }, children: [
          jsx(Field, { label: '工程量', value: editRow.quantity, onChange: (v) => setEditRow({ ...editRow, quantity: Number(v) }), type: 'number' }),
          jsx(Field, { label: '分部', value: editRow.division, onChange: (v) => setEditRow({ ...editRow, division: v }) }),
          jsx(Field, { label: '手填单价（0=现算）', value: editRow.priceOverride, onChange: (v) => setEditRow({ ...editRow, priceOverride: Number(v) }), type: 'number' }),
          jsx(Field, { label: '工序特征', value: editRow.feature, onChange: (v) => setEditRow({ ...editRow, feature: v }) }),
        ] }),
        jsxs('div', { style: { display: 'flex', gap: 6 }, children: [
          jsx(Btn, { onClick: saveRow, children: '保存行' }),
          jsx(Btn, { onClick: () => setEditRow(null), children: '取消' }),
        ] }),
      ] }),
    ] }),
    summary && jsxs('div', { style: card, children: [
      jsx('div', { style: { fontSize: 13, fontWeight: 600 }, children: '现算汇总' }),
      jsx('pre', { style: { margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', color: 'var(--dsw-alias-label-secondary)', maxHeight: 260, overflowY: 'auto' }, children: summary }),
    ] }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

function cl0(v) { return v ? v : '未标注' }

// ── 定额 ─────────────────────────────────────────────────────────────

function QuotaTab() {
  const [list, setList] = useState([])
  const [kw, setKw] = useState('')
  const [cur, setCur] = useState(null)
  const [form, setForm] = useState(null)
  const [err, setErr] = useState('')
  const search = (k) => api('/quotas?keyword=' + encodeURIComponent(k ?? kw ?? '')).then((j) => { setList(j.quotas.items); setErr('') }).catch((e) => setErr(String(e)))
  useEffect(() => { search('') }, [])
  const open = (code) => api('/quota?code=' + encodeURIComponent(code)).then((j) => {
    setCur(j.quota)
    setForm({
      code: j.quota.code, title: j.quota.title, unit: j.quota.unit, specialty: j.quota.specialty,
      chapter: j.quota.chapter, category_path: j.quota.categoryPath, note: j.quota.note,
      items_json: JSON.stringify((j.quota.items || []).map((i) => ({ resource_code: i.resourceCode, quantity: i.quantity, loss_rate: i.lossRate })), null, 1),
    })
  }).catch((e) => setErr(String(e)))
  const save = async () => {
    let items
    try { items = JSON.parse(form.items_json || '[]') } catch { setErr('含量行 JSON 解析失败'); return }
    try {
      await api('/quota/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ quota: { code: form.code, title: form.title, unit: form.unit, specialty: form.specialty, chapter: form.chapter, category_path: form.category_path, note: form.note, items } }) })
      setErr(''); open(form.code); search(kw)
    } catch (e) { setErr(String(e)) }
  }
  const del = async () => {
    if (!confirm('删除定额 ' + cur.code + '？（被引用默认拒绝；可回滚）')) return
    try {
      await api('/quota/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: cur.code }) })
      setCur(null); search(kw)
    } catch (e) { setErr(String(e)) }
  }
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx('input', { style: input, placeholder: '搜定额（名称/编码）', value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') search() } }),
      jsx(Btn, { onClick: () => search(), children: '搜' }),
    ] }),
    jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 260, overflowY: 'auto' }, children: list.map((q) => jsx('div', { style: { ...rowLine, cursor: 'pointer', borderRadius: 6, padding: '3px 6px', background: cur?.code === q.code ? 'var(--dsw-alias-bg-layer-2)' : 'transparent' }, onClick: () => open(q.code), children: `${q.code} ${q.title}（${q.unit}，${cl0(q.specialty)}）` }, q.code)) }),
    form && jsxs('div', { style: card, children: [
      jsxs('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }, children: [
        jsx(Field, { label: '编码（只读）', value: form.code, onChange: () => {} }),
        jsx(Field, { label: '名称', value: form.title, onChange: (v) => setForm({ ...form, title: v }) }),
        jsx(Field, { label: '单位', value: form.unit, onChange: (v) => setForm({ ...form, unit: v }) }),
        jsx(Field, { label: '分部', value: form.chapter, onChange: (v) => setForm({ ...form, chapter: v }) }),
        jsx(Field, { label: '分类', value: form.category_path, onChange: (v) => setForm({ ...form, category_path: v }) }),
        jsx(Field, { label: '备注', value: form.note, onChange: (v) => setForm({ ...form, note: v }) }),
      ] }),
      jsx('label', { style: { display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: [
        '含量行 JSON（整组替换；resource_code 必须在库）',
        jsx('textarea', { style: { ...input, minHeight: 90, fontFamily: 'monospace' }, value: form.items_json, onChange: (e) => setForm({ ...form, items_json: e.target.value }) }),
      ] }),
      jsxs('div', { style: { display: 'flex', gap: 6 }, children: [
        jsx(Btn, { onClick: save, children: '保存' }),
        jsx(Btn, { onClick: del, children: '删除' }),
        jsx(Btn, { onClick: () => setForm(null), children: '关闭' }),
      ] }),
    ] }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

// ── 工料机 ───────────────────────────────────────────────────────────

function ResourceTab() {
  const [list, setList] = useState([])
  const [kw, setKw] = useState('')
  const [cur, setCur] = useState(null)
  const [form, setForm] = useState(null)
  const [price, setPrice] = useState({ price: '', period: '', region: '' })
  const [err, setErr] = useState('')
  const search = (k) => api('/resources?keyword=' + encodeURIComponent(k ?? kw ?? '')).then((j) => { setList(j.resources.items); setErr('') }).catch((e) => setErr(String(e)))
  useEffect(() => { search('') }, [])
  const open = (id) => api('/resource?id=' + id).then((j) => {
    setCur(j.resource)
    setForm({
      id: j.resource.id, code: j.resource.code, kind: j.resource.kind, title: j.resource.title,
      spec: j.resource.spec, unit: j.resource.unit, base_price: j.resource.basePrice,
      current_price: j.resource.currentPrice, price_date: j.resource.priceDate,
      region: j.resource.region, category_path: j.resource.categoryPath, note: j.resource.note,
    })
    setPrice({ price: '', period: '', region: j.resource.region || '' })
  }).catch((e) => setErr(String(e)))
  const save = async () => {
    try {
      await api('/resource/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resource: form }) })
      setErr(''); open(form.id); search(kw)
    } catch (e) { setErr(String(e)) }
  }
  const doPrice = async () => {
    try {
      await api('/resource/price', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resource_id: form.id, price: Number(price.price), period: price.period, region: price.region, note: '面板调价' }) })
      setErr(''); open(form.id); search(kw)
    } catch (e) { setErr(String(e)) }
  }
  const del = async () => {
    if (!confirm('删除工料机 ' + cur.code + '「' + cur.title + '」？（被定额引用默认拒绝）')) return
    try {
      await api('/resource/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: cur.id }) })
      setCur(null); search(kw)
    } catch (e) { setErr(String(e)) }
  }
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx('input', { style: input, placeholder: '搜工料机（名称/编码）', value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') search() } }),
      jsx(Btn, { onClick: () => search(), children: '搜' }),
    ] }),
    jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 260, overflowY: 'auto' }, children: list.map((r) => jsx('div', { style: { ...rowLine, cursor: 'pointer', borderRadius: 6, padding: '3px 6px', background: cur?.id === r.id ? 'var(--dsw-alias-bg-layer-2)' : 'transparent' }, onClick: () => open(r.id), children: `[${r.code}] ${r.kind} ${r.title}（${r.unit}，现价 ${r.currentPrice}，${cl0(r.region)}）` }, r.id)) }),
    form && jsxs('div', { style: card, children: [
      jsxs('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }, children: [
        jsx(Field, { label: '编码（只读）', value: form.code, onChange: () => {} }),
        jsx(Field, { label: '名称', value: form.title, onChange: (v) => setForm({ ...form, title: v }) }),
        jsx(Field, { label: '规格', value: form.spec, onChange: (v) => setForm({ ...form, spec: v }) }),
        jsx(Field, { label: '单位', value: form.unit, onChange: (v) => setForm({ ...form, unit: v }) }),
        jsx(Field, { label: '基准价', value: form.base_price, onChange: (v) => setForm({ ...form, base_price: Number(v) }), type: 'number' }),
        jsx(Field, { label: '现行价', value: form.current_price, onChange: (v) => setForm({ ...form, current_price: Number(v) }), type: 'number' }),
        jsx(Field, { label: '价格期（YYYY-MM）', value: form.price_date, onChange: (v) => setForm({ ...form, price_date: v }) }),
        jsx(Field, { label: '地区', value: form.region, onChange: (v) => setForm({ ...form, region: v }) }),
        jsx(Field, { label: '分类', value: form.category_path, onChange: (v) => setForm({ ...form, category_path: v }) }),
        jsx(Field, { label: '备注', value: form.note, onChange: (v) => setForm({ ...form, note: v }) }),
      ] }),
      jsxs('div', { style: { display: 'flex', gap: 6 }, children: [
        jsx(Btn, { onClick: save, children: '保存' }),
        jsx(Btn, { onClick: del, children: '删除' }),
        jsx(Btn, { onClick: () => setForm(null), children: '关闭' }),
      ] }),
      jsxs('div', { style: { borderTop: '1px solid var(--dsw-alias-border-l2)', paddingTop: 6, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, alignItems: 'end' }, children: [
        jsx(Field, { label: '调价新价（元）', value: price.price, onChange: (v) => setPrice({ ...price, price: v }), type: 'number' }),
        jsx(Field, { label: '期（YYYY-MM）', value: price.period, onChange: (v) => setPrice({ ...price, period: v }) }),
        jsx(Field, { label: '地区', value: price.region, onChange: (v) => setPrice({ ...price, region: v }) }),
        jsx(Btn, { onClick: doPrice, children: '调价（写历史）' }),
      ] }),
    ] }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

// ── 运维日志 ─────────────────────────────────────────────────────────

function LogTab() {
  const [entries, setEntries] = useState([])
  const [tool, setTool] = useState('')
  const [err, setErr] = useState('')
  const load = (t) => api('/logs?limit=150&tool=' + encodeURIComponent(t ?? tool ?? '')).then((j) => { setEntries(j.entries || []); setErr('') }).catch((e) => setErr(String(e)))
  useEffect(() => { load('') }, [])
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx('input', { style: input, placeholder: '按工具过滤（如 cost_project / GET /api/projects，空=全部）', value: tool, onChange: (e) => setTool(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') load() } }),
      jsx(Btn, { onClick: () => load(), children: '查' }),
      jsx(Btn, { onClick: () => load(''), children: '全部' }),
    ] }),
    jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 420, overflowY: 'auto', fontSize: 11, fontFamily: 'monospace' }, children: entries.map((e, i) => jsxs('div', { style: { ...rowLine, borderTop: '1px solid var(--dsw-alias-border-l2)', paddingTop: 2 }, children: [
      jsx('span', { style: { flex: 'none', color: 'var(--dsw-alias-label-tertiary)' }, children: e.ts.slice(5, 22) }),
      jsx('span', { style: { flex: 'none', width: 34, color: e.ok ? 'var(--dsw-alias-label-tertiary)' : 'var(--dsw-state-danger)' }, children: e.ok ? '✓' : '✗' }),
      jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: `${e.transport} ${e.tool}${e.action ? ' · ' + e.action : ''}` }),
      jsx('span', { style: { flex: 'none', width: 56, textAlign: 'right', color: 'var(--dsw-alias-label-tertiary)' }, children: e.durMs + 'ms' }),
      jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--dsw-state-danger)' }, children: e.err || '' }),
    ] }, i)) }),
    entries.length === 0 && jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '暂无记录——调几个工具后再来。' }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 } }, err),
  ] })
}

// ── 主面板 ───────────────────────────────────────────────────────────

function CostPanel() {
  const [tab, setTab] = useState('projects')
  const [pid, setPid] = useState(null)
  const [projects, setProjects] = useState([])
  const [err, setErr] = useState('')
  useEffect(() => {
    if (tab === 'projects' && pid === null) {
      api('/projects').then((j) => { setProjects(j.projects); setErr('') }).catch((e) => setErr(String(e)))
    }
  }, [tab, pid])
  const tabBtn = (k, label) => jsx('button', {
    style: { ...btn, background: tab === k ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-bg-layer-2)', color: tab === k ? 'var(--dsw-alias-label-primary-inverted)' : 'var(--dsw-alias-label-primary)', border: 'none' },
    onClick: () => { setTab(k); setPid(null) },
    children: label,
  })
  return jsxs('div', {
    style: { height: '100%', width: '100%', padding: `${h(18)} ${h(16)}`, overflowY: 'auto', background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)', boxSizing: 'border-box' },
    children: [
      jsxs('div', { style: { maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: h(10) }, children: [
        jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: h(8) }, children: [
          jsx('div', { style: { fontSize: 18, fontWeight: 650, flex: 1 }, children: '造价库' }),
          tabBtn('projects', '项目'),
          tabBtn('quotas', '定额'),
          tabBtn('resources', '工料机'),
          tabBtn('logs', '日志'),
        ] }),
        tab === 'projects' && pid !== null && jsx(ProjectDetail, { id: pid, onBack: () => setPid(null) }),
        tab === 'projects' && pid === null && jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 }, children: [
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '点开项目看清单与现算汇总；批量导入与解析归类走会话工具（cost_library）。' }),
          projects.map((p) => jsxs('div', { style: { ...card, cursor: 'pointer' }, onClick: () => setPid(p.id), children: [
            jsx('strong', { children: '#' + p.id }),
            jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: p.name }),
            jsx('span', { style: { color: 'var(--dsw-alias-label-tertiary)', fontSize: 11, flex: 'none' }, children: `清单 ${p.itemCount} 行` }),
          ] }, p.id)),
        ] }),
        tab === 'quotas' && jsx(QuotaTab, {}),
        tab === 'resources' && jsx(ResourceTab, {}),
        tab === 'logs' && jsx(LogTab, {}),
        err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
        jsx('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: '编辑与删除在此确认即生效（每笔落证据卡，造价板块会话可用 rollback 回滚）；批量导入/解析/算量走会话工具。' }),
      ] }),
    ],
  })
}

function RailIcon() {
  return jsx('svg', {
    width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
    children: [
      jsx('path', { d: 'M6 3h12l1 4H5l1-4Z' }),
      jsx('path', { d: 'M5 7h14v3a7 7 0 0 1-14 0V7Z' }),
      jsx('path', { d: 'M12 17v4' }),
    ],
  })
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, CostPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 40, label: '造价' }, RailIcon),
  )
  // 会话中心「造价数据库」标签（与 对话/轨迹/上下文/编队 同排；conversation.view
  // 是官方会话视图扩展点，轨迹插件即此挂法）。
  ctx.slots.inject('conversation.view', () =>
    ctx.slots.register({ name: 'conversation.view', id: 'cost-db', order: 35, label: () => '造价数据库' }, CostPanel),
  )
}

export const inject = ['slots']
export { apply }
