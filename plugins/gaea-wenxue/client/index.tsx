// gaea-wenxue — 文学真面板（M4.3）。书架（tuwen 书库根扫描，逐书轻统计）+
// 角色库（只读红线：清单/详情/立绘，与 V4 同口径——库的写入仍由 V4 维护）+
// 运维日志。数据经同源 /gaea/wapi/*（宿主路由代理旁车 -http 面，见
// lib/index.js；命名空间独立——/gaea/api 造价、/gaea/papi 方案已占）。
// 同时注册 conversation.view「文学库」标签——按会话预设动态挂/摘（与造价/
// 方案数据库标签同款门卫；只在文学预设会话出现）。注意：jsx 自动运行时第三
// 参是 key——children 一律放 props。
import { jsx, jsxs } from 'react/jsx-runtime'
import { useEffect, useState } from 'react'

const PANEL_ID = 'gaea-wenxue'
const API = '/gaea/wapi'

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

function orDash(v) { return v ? v : '—' }

// useCurrentBook 绑定当前小说工作区：优先当前会话（sessionId / 主视图保留会话）
// 的 cwd 末段（书=工作区目录名），回退 fork 全局当前工作区名（__GAEA_BOARD_WS_NAME__）。
function useCurrentBook(sessionId, useSessions) {
  const [book, setBook] = useState(() => (typeof window !== 'undefined' && window.__GAEA_BOARD_WS_NAME__) || '')
  const cwd = typeof useSessions === 'function'
    ? useSessions((state) => {
        let row
        if (sessionId !== undefined && state.byId && state.byId[sessionId]) row = state.byId[sessionId]
        if (!row && state.ids) {
          for (const id of state.ids) {
            const cand = state.byId[id]
            if (cand && cand.retainedBy && cand.retainedBy.mainView) { row = cand; break }
          }
        }
        return row ? String(row.cwd || '') : ''
      })
    : ''
  useEffect(() => {
    let name = ''
    if (cwd) {
      const segs = cwd.replace(/[\\/]+$/, '').split(/[\\/]/)
      name = segs[segs.length - 1] || ''
    } else if (typeof window !== 'undefined' && window.__GAEA_BOARD_WS_NAME__) {
      name = window.__GAEA_BOARD_WS_NAME__
    }
    setBook(name)
  }, [cwd])
  return book
}

// ── 书架 ─────────────────────────────────────────────────────────────

function ShelfTab({ onPickBook }) {
  const [books, setBooks] = useState(null)
  const [root, setRoot] = useState('')
  const [err, setErr] = useState('')
  const load = () => api('/shelf').then((j) => { setBooks(j.books || []); setRoot(j.root || ''); setErr('') }).catch((e) => setErr(String(e)))
  useEffect(() => { load() }, [])
  if (err) return jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err })
  if (!books) return jsx('div', { children: '加载中…' })
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 }, children: [
    jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: `书库根 ${root}（新书=文学板块「添加工作区」，强制建在此根下）。写作/录入走文学板块会话；设定/阅读页签先在下方选书。` }),
    books.map((bk) => jsxs('div', { style: { ...card, cursor: 'pointer' }, onClick: () => onPickBook(bk.name), children: [
      jsxs('div', { style: rowLine, children: [
        jsx('strong', { style: { fontSize: 13.5, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: bk.name }),
        bk.adultLevel ? jsx('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', flex: 'none', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 4, padding: '1px 6px' }, children: bk.adultLevel }) : null,
      ] }),
      jsx('div', { style: { fontSize: 11.5, color: 'var(--dsw-alias-label-secondary)' }, children: `章节 ${bk.chapters}（${bk.words} 字）｜定稿 ${bk.finals}｜书内角色卡 ${bk.characters}${bk.hasInfo ? '｜书籍信息.md ✓' : '｜缺 书籍信息.md'}` }),
    ] }, bk.name)),
    books.length === 0 && jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '书库为空——文学板块「添加工作区」新建第一本书。' }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

// ── 角色库（双层：Gaea 共用库 + 本书角色卡·单向） ────────────────────

function kindLabel(k) {
  return k === 'builtin' ? '内置' : k === 'assistant' ? '助手' : '自建'
}

function CharacterDetail({ id, onBack }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [portrait, setPortrait] = useState('')
  useEffect(() => {
    api('/character?id=' + encodeURIComponent(id)).then((j) => { setData(j.character); setErr('') }).catch((e) => setErr(String(e)))
    api('/portrait?id=' + encodeURIComponent(id)).then((j) => setPortrait(j.url || '')).catch(() => setPortrait(''))
  }, [id])
  if (err) return jsxs('div', { children: [
    jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
    jsx(Btn, { onClick: onBack, children: '返回' }),
  ] })
  if (!data) return jsx('div', { children: '加载中…' })
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx(Btn, { onClick: onBack, children: '← 角色库' }),
      jsx('strong', { style: { fontSize: 14, flex: 1 }, children: data.name }),
      jsx('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: kindLabel(data.kind) }),
    ] }),
    jsxs('div', { style: { display: 'flex', gap: 10 }, children: [
      portrait ? jsx('img', { src: portrait, style: { width: 120, height: 120, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--dsw-alias-border-l2)', flex: 'none' } }) : null,
      jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12, minWidth: 0 }, children: [
        jsx('div', { children: `定位：${orDash(data.roleType)}｜性别：${orDash(data.gender)}｜年龄：${orDash(data.age)}` }),
        data.Tags && data.Tags.length > 0 ? jsx('div', { children: `标签：${data.Tags.join('、')}` }) : null,
        data.Background ? jsxs('div', { style: { color: 'var(--dsw-alias-label-secondary)' }, children: ['背景：', data.Background] }) : null,
        data.Personality ? jsxs('div', { style: { color: 'var(--dsw-alias-label-secondary)' }, children: ['性格：', data.Personality] }) : null,
        data.Arc ? jsxs('div', { style: { color: 'var(--dsw-alias-label-secondary)' }, children: ['弧线：', data.Arc] }) : null,
        data.Notes ? jsxs('div', { style: { color: 'var(--dsw-alias-label-secondary)' }, children: ['备注：', data.Notes] }) : null,
      ] }),
    ] }),
    data.DialogueSamples && data.DialogueSamples.length > 0 ? jsxs('div', { style: card, children: [
      jsx('div', { style: { fontSize: 12.5, fontWeight: 600 }, children: '台词样例' }),
      jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 3 }, children: data.DialogueSamples.map((t, i) => jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }, children: '- ' + t }, i)) }),
    ] }) : null,
    jsx('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: 'Gaea 角色库只读（V4 同红线）：写入仍由 V4 角色面板维护；小说内用卡走文学会话 wenxue_character_import（同名命中即导入再本地化）。' }),
  ] })
}

function GaeaLibSection({ onOpen }) {
  const [kw, setKw] = useState('')
  const [items, setItems] = useState([])
  const [err, setErr] = useState('')
  const search = (q) => api('/characters?query=' + encodeURIComponent(q ?? kw ?? '')).then((j) => { setItems(j.characters || []); setErr('') }).catch((e) => setErr(String(e)))
  useEffect(() => { search('') }, [])
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: rowLine, children: [
      jsx('input', { style: input, placeholder: '搜 Gaea 角色库（名称/标签/性格）', value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') search() } }),
      jsx(Btn, { onClick: () => search(), children: '搜' }),
    ] }),
    jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 440, overflowY: 'auto' }, children: items.map((c) => jsx('div', { style: { ...rowLine, cursor: 'pointer', borderRadius: 6, padding: '3px 6px' }, onClick: () => onOpen(c.id), children: jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: `${c.name}（${kindLabel(c.kind)}${c.gender ? '·' + c.gender : ''}${c.age ? '·' + c.age : ''}）${c.roleType ? '｜' + c.roleType : ''}` }) }, c.id)) }),
    items.length === 0 && jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: 'Gaea 角色库为空——V4 角色面板建卡后经 -migrate-charlib-from 同步到 V5。' }),
    err && jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err }),
  ] })
}

function BookCardsSection({ book }) {
  const [cards, setCards] = useState(null)
  const [err, setErr] = useState('')
  const [cur, setCur] = useState(null)
  const [content, setContent] = useState('')
  const load = () => {
    if (!book) { setCards([]); return }
    api('/book-characters?book=' + encodeURIComponent(book)).then((j) => { setCards(j.cards || []); setErr(''); setCur(null); setContent('') }).catch((e) => setErr(String(e)))
  }
  useEffect(() => { load() }, [book])
  const open = (path) => {
    setCur(path)
    api('/book-character?book=' + encodeURIComponent(book) + '&path=' + encodeURIComponent(path)).then((j) => { setContent(j.content || ''); setErr('') }).catch((e) => setErr(String(e)))
  }
  if (!book) return jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '先在上方填书名（或书架点选）——本书角色卡在 书目录/角色/ 下。' })
  if (err) return jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err })
  if (!cards) return jsx('div', { children: '加载中…' })
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsx('div', { style: { fontSize: 11.5, color: 'var(--dsw-alias-label-tertiary)' }, children: `《${book}》角色卡（单向：从 Gaea 库导入或自写落卡，不回写共用库；编辑走文学会话 wenxue_character_write）。` }),
    jsxs('div', { style: { display: 'flex', gap: 10 }, children: [
      jsx('div', { style: { width: 240, flex: 'none', display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 420, overflowY: 'auto' }, children: cards.length === 0 ? jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '本书还没有角色卡——文学会话 wenxue_character_write 写卡，或 wenxue_character_import 从 Gaea 库导入。' }) : cards.map((c) => jsx('div', { style: { ...rowLine, cursor: 'pointer', borderRadius: 6, padding: '4px 6px', background: cur === c.path ? 'var(--dsw-alias-state-business-primary)' : 'transparent', color: cur === c.path ? 'var(--dsw-alias-label-primary-inverted)' : 'inherit' }, onClick: () => open(c.path), children: jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12 }, children: `${c.name}（${c.words}）` }) }, c.path)) }),
      content ? jsx('pre', { style: { flex: 1, minWidth: 0, margin: 0, fontSize: 12.5, whiteSpace: 'pre-wrap', lineHeight: 1.6, maxHeight: 440, overflowY: 'auto', fontFamily: 'inherit', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8, padding: '10px 12px', background: 'var(--dsw-alias-bg-layer-1)' }, children: content }) : jsx('div', { style: { flex: 1, fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '左侧选一张卡查看全文。' }),
    ] }),
  ] })
}

function CharactersTab({ book }) {
  const [section, setSection] = useState('gaea')
  const [detailId, setDetailId] = useState(null)
  const subBtn = (k, label) => jsx('button', {
    style: { ...btn, background: section === k ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-bg-layer-2)', color: section === k ? 'var(--dsw-alias-label-primary-inverted)' : 'var(--dsw-alias-label-primary)', border: 'none' },
    onClick: () => { setSection(k); setDetailId(null) },
    children: label,
  })
  if (section === 'gaea' && detailId !== null) return jsx(CharacterDetail, { id: detailId, onBack: () => setDetailId(null) })
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsxs('div', { style: { ...rowLine, flexWrap: 'wrap' }, children: [
      subBtn('gaea', 'Gaea 库（共用）'),
      subBtn('book', '本书角色卡（单向）'),
      section === 'book' ? jsx('span', { style: { fontSize: 11.5, color: 'var(--dsw-alias-label-tertiary)', flex: 'none' }, children: `书：${book || '（未绑定——顶部下拉选择）'}` }) : null,
    ] }),
    section === 'gaea' && jsx(GaeaLibSection, { onOpen: setDetailId }),
    section === 'book' && jsx(BookCardsSection, { book }),
  ] })
}

// ── 设定（书内设定/ 文档浏览） ───────────────────────────────────────

function SettingsTab({ book }) {
  const [docs, setDocs] = useState(null)
  const [dir, setDir] = useState('')
  const [err, setErr] = useState('')
  const [cur, setCur] = useState(null)
  const [content, setContent] = useState('')
  const load = () => {
    if (!book) { setDocs([]); return }
    api('/settings?book=' + encodeURIComponent(book)).then((j) => { setDocs(j.settings || []); setDir(j.dir || ''); setErr(''); setCur(null); setContent('') }).catch((e) => setErr(String(e)))
  }
  useEffect(() => { load() }, [book])
  const open = (path) => {
    setCur(path)
    api('/setting?book=' + encodeURIComponent(book) + '&path=' + encodeURIComponent(path)).then((j) => { setContent(j.content || ''); setErr('') }).catch((e) => setErr(String(e)))
  }
  if (!book) return jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '先在上方填书名，或到书架点选一本书。' })
  if (err) return jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err })
  if (!docs) return jsx('div', { children: '加载中…' })
  return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 }, children: [
    jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: `《${book}》设定目录：${dir || '未找到（设定/、worldview/、设定集/）'}` }),
    docs.length === 0 ? jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '设定目录为空——世界观/体系/势力/地理文档放 书目录/设定/ 下即可被识别。' }) : jsx('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 200, overflowY: 'auto' }, children: docs.map((d) => jsx('div', { style: { ...rowLine, cursor: 'pointer', borderRadius: 6, padding: '3px 6px', background: cur === d.path ? 'var(--dsw-alias-state-business-primary)' : 'transparent', color: cur === d.path ? 'var(--dsw-alias-label-primary-inverted)' : 'inherit' }, onClick: () => open(d.path), children: `${d.name}（${d.words} 字）` }, d.path)) }),
    content ? jsx('pre', { style: { ...card, margin: 0, fontSize: 12.5, whiteSpace: 'pre-wrap', lineHeight: 1.6, maxHeight: 420, overflowY: 'auto', fontFamily: 'inherit' }, children: content }) : null,
  ] })
}

// ── 阅读（按定稿目录生成阅读窗，V4 WenxueReadingHub 同款） ──────────

function ReadTab({ book }) {
  const [chapters, setChapters] = useState(null)
  const [err, setErr] = useState('')
  const [cur, setCur] = useState(null)
  const [content, setContent] = useState('')
  const load = () => {
    if (!book) { setChapters([]); return }
    api('/finals?book=' + encodeURIComponent(book)).then((j) => { setChapters(j.chapters || []); setErr(''); setCur(null); setContent('') }).catch((e) => setErr(String(e)))
  }
  useEffect(() => { load() }, [book])
  const open = (idx) => {
    if (idx < 0 || idx >= (chapters || []).length) return
    const c = chapters[idx]
    setCur(idx)
    api('/final?book=' + encodeURIComponent(book) + '&path=' + encodeURIComponent(c.path)).then((j) => { setContent(j.content || ''); setErr('') }).catch((e) => setErr(String(e)))
  }
  if (!book) return jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '先在上方填书名，或到书架点选一本书（阅读窗按 定稿/ 目录生成）。' })
  if (err) return jsx('div', { style: { color: 'var(--dsw-state-danger)', fontSize: 12 }, children: err })
  if (!chapters) return jsx('div', { children: '加载中…' })
  return jsxs('div', { style: { display: 'flex', gap: 10 }, children: [
    jsx('div', { style: { width: 220, flex: 'none', display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 520, overflowY: 'auto' }, children: chapters.length === 0 ? jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '定稿目录为空——阅读窗按 定稿/ 目录生成，先在文学会话里 wenxue_final_write 入库。' }) : chapters.map((c, idx) => jsx('div', { style: { ...rowLine, cursor: 'pointer', borderRadius: 6, padding: '4px 6px', background: cur === idx ? 'var(--dsw-alias-state-business-primary)' : 'transparent', color: cur === idx ? 'var(--dsw-alias-label-primary-inverted)' : 'inherit' }, onClick: () => open(idx), children: jsx('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12 }, children: `${c.number > 0 ? c.number + '. ' : ''}${c.title}（${c.words}）` }) }, c.path)) }),
    jsxs('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }, children: [
      cur !== null && chapters[cur] ? jsx('div', { style: { fontSize: 15, fontWeight: 650 }, children: chapters[cur].title }) : null,
      content ? jsx('pre', { style: { margin: 0, fontSize: 13.5, whiteSpace: 'pre-wrap', lineHeight: 1.8, fontFamily: 'inherit', maxHeight: 480, overflowY: 'auto' }, children: content }) : jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: '左侧选一章开始阅读。' }),
      cur !== null && jsxs('div', { style: { display: 'flex', gap: 6 }, children: [
        jsx(Btn, { onClick: () => open(cur - 1), children: '上一章' }),
        jsx(Btn, { onClick: () => open(cur + 1), children: '下一章' }),
      ] }),
    ] }),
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

function WenxuePanel(props) {
  const [tab, setTab] = useState('read')
  const [bookOverride, setBookOverride] = useState(null)
  const [books, setBooks] = useState([])
  const autoBook = useCurrentBook(props && props.sessionId, props && props.useSessions)
  const book = bookOverride !== null ? bookOverride : autoBook
  useEffect(() => { api('/shelf').then((j) => setBooks(j.books || [])).catch(() => {}) }, [])
  const selectBook = jsx('select', {
    style: { ...btn, maxWidth: 160, fontSize: 12 },
    value: book,
    onChange: (e) => setBookOverride(e.target.value),
    children: [
      jsx('option', { value: '', disabled: !autoBook, children: autoBook ? '跟随当前工作区' : '（无绑定——打开书工作区后自动跟随）' }),
      books.map((bk) => jsx('option', { value: bk.name, children: bk.name }, bk.name)),
      autoBook && !books.some((bk) => bk.name === autoBook) ? jsx('option', { value: autoBook, children: autoBook + '（当前工作区）' }) : null,
    ],
  })
  const tabBtn = (k, label) => jsx('button', {
    style: { ...btn, background: tab === k ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-bg-layer-2)', color: tab === k ? 'var(--dsw-alias-label-primary-inverted)' : 'var(--dsw-alias-label-primary)', border: 'none' },
    onClick: () => setTab(k),
    children: label,
  })
  return jsxs('div', {
    style: { height: '100%', width: '100%', padding: '18px 16px', overflowY: 'auto', background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)', boxSizing: 'border-box' },
    children: [
      jsxs('div', { style: { maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }, children: [
        jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, children: [
          jsx('div', { style: { fontSize: 18, fontWeight: 650, flex: 1 }, children: '文学' }),
          tabBtn('shelf', '书架'),
          tabBtn('characters', '角色库'),
          tabBtn('settings', '设定'),
          tabBtn('read', '阅读'),
          tabBtn('logs', '日志'),
        ] }),
        jsxs('div', { style: { ...rowLine, flexWrap: 'wrap' }, children: [
          jsx('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', flex: 'none' }, children: '当前书' }),
          selectBook,
          jsx('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: book ? '' : '打开书工作区后自动跟随' }),
        ] }),
        tab === 'shelf' && jsx(ShelfTab, { onPickBook: (name) => { setBookOverride(name); setTab('read') } }),
        tab === 'characters' && jsx(CharactersTab, {}),
        tab === 'settings' && jsx(SettingsTab, { book }),
        tab === 'read' && jsx(ReadTab, { book }),
        tab === 'logs' && jsx(LogTab, {}),
        jsx('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: '角色库只读（写入仍由 V4 角色面板维护）；写作/录入/成册走文学板块会话（wenxue_* 工具，书库根 C:/AI/tuwen）。' }),
      ] }),
    ],
  })
}

function PanelIcon() {
  return jsx('svg', {
    width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
    children: [
      jsx('path', { d: 'M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2V5Z' }),
      jsx('path', { d: 'M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6' }),
      jsx('path', { d: 'M7 7h2 M7 11h2' }),
    ],
  })
}

// ── 会话中心「角色库」标签门卫（按会话预设显隐，同造价/方案款）────────

let gateCtx = null
let disposeDbTab = null

function syncWenxueDbTab(visible) {
  if (gateCtx === null) return
  if (visible && disposeDbTab === null) {
    disposeDbTab = gateCtx.slots.register(
      { name: 'conversation.view', id: 'wenxue-charlib', order: 37, label: () => '文学库' },
      WenxuePanel,
    )
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab()
    disposeDbTab = null
  }
}

function WenxueTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.((state) => {
    const row = sessionId !== undefined ? state.byId[sessionId] : undefined
    const values = row && row.projectionValues
    return values && typeof values.agentPreset === 'string' ? values.agentPreset : undefined
  })
  useEffect(() => {
    syncWenxueDbTab(preset === 'wenxue')
  }, [preset])
  return null
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, WenxuePanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 42, label: '文学' }, PanelIcon),
  )
  gateCtx = ctx
  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register({ name: 'conversation.session.header.actions', id: 'wenxue-db-gate', order: 902 }, WenxueTabGate),
  )
}

export const inject = ['slots']
export { apply }
