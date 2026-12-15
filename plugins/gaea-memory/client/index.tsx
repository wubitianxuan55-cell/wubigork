// gaea-memory 客户端半边 — 记忆库（挂一级导轨）。
//
// 按「全局 → 模式 → 工作空间」三层浏览与管理的记忆中枢。信息架构取自 V4 记忆中枢的
// 念卡 / 笔记卡 / 便签三件（design-system/gaea/pages/memoryhub.md 2026-11-29 条），
// 外观沿用 Gaea 面板令牌（gaea-toolbox 同款派生）：
//   念卡  标题、一句钩子、一行来路；左侧一条层级色细线；状态靠形态——固化带图钉、
//         失效虚线褪色、回收整体淡下去，不挂徽章排。
//   笔记卡 点开念卡展开：正文当文章读、行迹一行（用过几次 · 最近一次 · 怎么来的），
//         操作是安静的文字钮，彻底删除收在两步确认里。
//   便签  「记一条」：第一行是标题、紧接的短句是摘要、其余是正文；类型 / 固化 / 落点
//         是一排小开关。存前查近邻，近邻摆在便签下面（「仍存为新条」/「改为编辑那条」）。
// 面板是管理面：不限会话可见范围。模型看到什么，底部「会话视角」可以预览。
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const PANEL_ID = 'gaea-memory'
const ROUTE = '/api/gaea-memory'

type Level = 'global' | 'mode' | 'workspace'
type Entry = {
  key: string
  name: string
  title: string
  summary: string
  type: string
  typeLabel: string
  pinned: boolean
  tags: string[]
  origin: string
  status: 'active' | 'pinned' | 'invalid' | 'archived'
  level: Level
  levelLabel: string
  mode: string
  modeLabel: string
  ws: string
  wsName: string
  wsPath: string
  created: number
  updated: number
  useCount: number
  lastUsed: number
  invalidReason: string
  supersededBy: string
  archivedAt: number
  session: string
}
type Detail = Entry & { body: string; path: string }
type Workspace = { mode: string; ws: string; path: string; name: string; count: number }
type Inventory = {
  root: string
  revision: number
  entries: Entry[]
  workspaces: Workspace[]
  problems: { file: string; reason: string }[]
  modes: { mode: string; label: string }[]
  engine: { embed: { on: boolean; model: string; reason: string }; rerank: { on: boolean; model: string; reason: string } }
  pendingVectors: number
}
type Arm = { on: boolean; ready: boolean; model: string; baseUrl: string; reason: string; lastError: string }
type Status = { embed: Arm; rerank: Arm; pendingVectors: number }
type Hit = Entry & { score: number; dense: number; coverage: number; reranked: boolean }

async function rpc<T>(endpoint: string, payload?: unknown): Promise<T> {
  const res = await fetch(ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload: payload ?? {} }),
  })
  const json = await res.json().catch(() => null)
  if (!json) throw new Error('响应不是 JSON')
  if (json.ok) return json.value as T
  throw new Error((json.error && json.error.message) || '请求失败')
}

const ORIGIN_LABEL: Record<string, string> = { manual: '手写', agent: '模型存入', imported: '导入' }
const TYPE_OPTIONS = [
  { id: 'user', label: '用户' },
  { id: 'feedback', label: '反馈' },
  { id: 'project', label: '项目' },
  { id: 'reference', label: '资源' },
]

function fmtDate(ts: number) {
  if (!ts) return ''
  const d = new Date(ts)
  const now = new Date()
  const opts: Intl.DateTimeFormatOptions = d.getFullYear() === now.getFullYear()
    ? { month: '2-digit', day: '2-digit' }
    : { year: 'numeric', month: '2-digit', day: '2-digit' }
  return d.toLocaleDateString('zh-CN', opts)
}

/** 便签正文拆三段：第一行标题、第二行摘要、其余正文。只写两行时第二行当正文，摘要回落成标题。 */
function splitNote(text: string) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const title = (lines[0] || '').trim()
  const rest = lines.slice(1)
  while (rest.length && !rest[0].trim()) rest.shift()
  let summary = (rest[0] || '').trim()
  let body = rest.slice(1).join('\n').replace(/^\n+|\n+$/g, '')
  if (!body && summary) {
    body = summary
    summary = title
  }
  return { title, summary, body }
}

type IconProps = { size?: number }
function IconPin({ size = 13 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6Z" />
      <path d="M12 15v5" />
    </svg>
  )
}
function IconChevron({ open, size = 14 }: IconProps & { open: boolean }) {
  return (
    <svg className={'gm-chevron' + (open ? ' is-open' : '')} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}
function IconMark({ size = 26 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" />
      <path d="M7 8.5h10M7 12h10M7 15.5h5" />
      <circle cx="16.6" cy="15.5" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}

function PanelIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" />
      <path d="M7 8.5h10M7 12h10M7 15.5h5" />
    </svg>
  )
}

// ── 念卡 ─────────────────────────────────────────────────────────────────

type CardProps = {
  entry: Entry
  selected: boolean
  badge?: boolean
  onSelect: (key: string) => void
}

function EntryCard({ entry, selected, badge, onSelect }: CardProps) {
  const invalid = entry.status === 'invalid'
  const archived = entry.status === 'archived'
  return (
    <button
      type="button"
      className={'gm-card is-' + entry.level + (selected ? ' is-selected' : '') + (invalid ? ' is-invalid' : '') + (archived ? ' is-archived' : '')}
      data-key={entry.key}
      aria-pressed={selected}
      onClick={() => onSelect(entry.key)}
    >
      <span className="gm-card-main">
        <span className="gm-card-title">
          <strong>{entry.title}</strong>
          {entry.pinned && <span className="gm-pin" title="固化：正文进每场会话的记忆块"><IconPin />固化</span>}
          {invalid && <span className="gm-state">已失效</span>}
          {archived && <span className="gm-state">回收站</span>}
        </span>
        {entry.summary && <span className="gm-card-summary">{entry.summary}</span>}
        <span className="gm-card-meta">
          <span>{entry.typeLabel}</span>
          {badge && <span>{entry.level === 'workspace' ? '工作空间 · ' + entry.wsName : entry.levelLabel}</span>}
          <span>{ORIGIN_LABEL[entry.origin] || entry.origin}</span>
          {entry.useCount > 0 && <span>用过 {entry.useCount} 次</span>}
          <span>更新 {fmtDate(entry.updated)}</span>
          {invalid && entry.invalidReason && <span className="gm-state-reason">{entry.invalidReason}</span>}
        </span>
      </span>
    </button>
  )
}

// ── 面板 ─────────────────────────────────────────────────────────────────

type Composer = {
  level: Level
  mode: string
  ws: string
  wsPath: string
  text: string
  type: string
  pinned: boolean
  name: string
  tags: string
  near: Entry[] | null
  error: string
  busy: boolean
}

function MemoryPanel() {
  const [inv, setInv] = useState<Inventory | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [composer, setComposer] = useState<Composer | null>(null)
  const [editing, setEditing] = useState(false)
  const [moving, setMoving] = useState(false)
  const [invalidating, setInvalidating] = useState(false)
  const [purgeKey, setPurgeKey] = useState<string | null>(null)
  const [previewMode, setPreviewMode] = useState('')
  const [previewWs, setPreviewWs] = useState('')
  const [preview, setPreview] = useState<{ text: string; visible: Entry[] } | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [moveLevel, setMoveLevel] = useState<Level>('global')
  const [moveMode, setMoveMode] = useState('')
  const [moveWs, setMoveWs] = useState('')
  const seq = useRef(0)
  const selectedRef = useRef<string | null>(null)

  const fail = (e: unknown) => setError(String((e && (e as Error).message) || e))

  // selected 用 ref 读：reload 的依赖保持为空，写链里拿到的是最新选中项。
  const reload = useCallback(async () => {
    const n = ++seq.current
    try {
      const next = await rpc<Inventory>('inventory')
      if (n !== seq.current) return
      setInv(next)
      setError('')
      rpc<Status>('status').then((s) => { if (n === seq.current) setStatus(s) }).catch(() => { /* 状态面尽力而为 */ })
      if (selectedRef.current) {
        rpc<{ entry: Detail }>('read', { key: selectedRef.current }).then((r) => { if (n === seq.current) setDetail(r.entry) }).catch(() => { /* 条目可能已被删 */ })
      }
    } catch (e) {
      if (n === seq.current) fail(e)
    }
  }, [])

  useEffect(() => { void reload() }, [reload])

  // 检索：输入停 250ms 再查；清空即回到树。
  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setHits(null)
      return
    }
    let alive = true
    setSearching(true)
    const timer = setTimeout(() => {
      rpc<{ hits: Hit[] }>('search', { query: q })
        .then((r) => { if (alive) { setHits(r.hits); setError('') } })
        .catch((e) => { if (alive) fail(e) })
        .finally(() => { if (alive) setSearching(false) })
    }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [query])

  const openEntry = useCallback(async (key: string) => {
    selectedRef.current = key
    setSelected(key)
    setEditing(false)
    setMoving(false)
    setInvalidating(false)
    setPurgeKey(null)
    try {
      const r = await rpc<{ entry: Detail }>('read', { key })
      setDetail(r.entry)
    } catch (e) {
      setDetail(null)
      fail(e)
    }
  }, [])

  // ── 树 ──
  const tree = useMemo(() => {
    const all = (inv?.entries || []).filter((e) => e.status !== 'archived')
    const globalEntries = all.filter((e) => e.level === 'global')
    const byMode = new Map<string, { modeEntries: Entry[]; workspaces: Map<string, Entry[]> }>()
    for (const e of all) {
      if (e.level === 'global') continue
      let node = byMode.get(e.mode)
      if (!node) {
        node = { modeEntries: [], workspaces: new Map() }
        byMode.set(e.mode, node)
      }
      if (e.level === 'mode') node.modeEntries.push(e)
      else {
        const list = node.workspaces.get(e.ws) || []
        list.push(e)
        node.workspaces.set(e.ws, list)
      }
    }
    const order = new Map((inv?.modes || []).map((m, i) => [m.mode, i]))
    const label = new Map((inv?.modes || []).map((m) => [m.mode, m.label]))
    const modes = [...byMode.entries()].sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99) || a[0].localeCompare(b[0])).map(([mode, node]) => ({
      mode,
      label: label.get(mode) || mode,
      modeEntries: node.modeEntries,
      workspaces: [...node.workspaces.entries()].map(([ws, entries]) => ({
        ws,
        entries,
        name: entries[0]?.wsName || ws,
        path: entries[0]?.wsPath || '',
      })).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    }))
    const archived = (inv?.entries || []).filter((e) => e.status === 'archived')
    return { globalEntries, modes, archived }
  }, [inv])

  const counts = useMemo(() => {
    const all = inv?.entries || []
    return {
      live: all.filter((e) => e.status !== 'archived').length,
      global: all.filter((e) => e.level === 'global' && e.status !== 'archived').length,
      mode: all.filter((e) => e.level === 'mode' && e.status !== 'archived').length,
      workspace: all.filter((e) => e.level === 'workspace' && e.status !== 'archived').length,
      archived: all.filter((e) => e.status === 'archived').length,
    }
  }, [inv])

  const toggle = (id: string) => setCollapsed((c) => ({ ...c, [id]: !c[id] }))
  const isOpen = (id: string) => !collapsed[id]

  // ── 写链 ──
  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn()
      setNotice(done)
      await reload()
    } catch (e) {
      fail(e)
    }
  }

  const startComposer = (init?: Partial<Composer>) => {
    setError('')
    setComposer({
      level: 'global', mode: inv?.modes[0]?.mode || '', ws: '', wsPath: '', text: '', type: 'project', pinned: false,
      name: '', tags: '', near: null, error: '', busy: false,
      ...init,
    })
  }
  const patchComposer = (patch: Partial<Composer>) => setComposer((c) => (c ? { ...c, ...patch } : c))

  const submitComposer = async (force = false) => {
    if (!composer) return
    const { title, summary, body } = splitNote(composer.text)
    if (!title || !body) {
      patchComposer({ error: '便签至少要两行：第一行标题，其余是正文。' })
      return
    }
    patchComposer({ busy: true, error: '' })
    try {
      const r = await rpc<{ saved: boolean; entry: Detail; near: Entry[] }>('save', {
        level: composer.level,
        mode: composer.mode,
        ws: composer.ws === '__new__' ? '' : composer.ws,
        wsPath: composer.ws === '__new__' ? composer.wsPath : '',
        name: composer.name,
        title,
        description: summary || title,
        body,
        type: composer.type,
        tags: composer.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        pinned: composer.pinned,
        force,
      })
      if (!r.saved) {
        // 存前查近邻撞上了：把选择交回用户（V4 同款）。
        patchComposer({ near: r.near, busy: false })
        return
      }
      setComposer(null)
      setNotice('已存记忆「' + r.entry.title + '」')
      await reload()
      await openEntry(r.entry.key)
    } catch (e) {
      patchComposer({ error: String((e && (e as Error).message) || e), busy: false })
    }
  }

  const saveEdit = async () => {
    if (!detail) return
    const title = (document.getElementById('gm-edit-title') as HTMLInputElement | null)?.value ?? detail.title
    const summary = (document.getElementById('gm-edit-summary') as HTMLInputElement | null)?.value ?? detail.summary
    const body = (document.getElementById('gm-edit-body') as HTMLTextAreaElement | null)?.value ?? detail.body
    const tags = (document.getElementById('gm-edit-tags') as HTMLInputElement | null)?.value ?? detail.tags.join(', ')
    await act(() => rpc('update', {
      key: detail.key, title, summary, body,
      tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
    }), '已保存修改')
    setEditing(false)
  }

  const runPreview = async () => {
    try {
      const ws = inv?.workspaces.find((w) => w.mode === previewMode && w.ws === previewWs)
      const r = await rpc<{ text: string; visible: Entry[] }>('preview', { mode: previewMode, wsPath: ws?.path || '' })
      setPreview(r)
      setError('')
    } catch (e) {
      fail(e)
    }
  }

  const arms = status
    ? [
      { name: '向量检索', arm: status.embed },
      { name: '精排', arm: status.rerank },
    ]
    : [
      { name: '向量检索', arm: { on: inv?.engine.embed.on, ready: false, model: inv?.engine.embed.model, reason: inv?.engine.embed.reason } as Arm },
      { name: '精排', arm: { on: inv?.engine.rerank.on, ready: false, model: inv?.engine.rerank.model, reason: inv?.engine.rerank.reason } as Arm },
    ]

  const renderCard = (e: Entry, badge = false) => {
    const card = <EntryCard key={e.key} entry={e} badge={badge} selected={selected === e.key} onSelect={(k) => void openEntry(k)} />
    if (selected !== e.key || !detail || detail.key !== e.key) return card
    return (
      <div key={e.key} className="gm-card-wrap">
        {card}
        <section className="gm-detail" aria-label="记忆详情">
          {editing ? (
            <div className="gm-form">
              <label>标题<input id="gm-edit-title" defaultValue={detail.title} /></label>
              <label>一句摘要<input id="gm-edit-summary" defaultValue={detail.summary} placeholder="索引里给未来会话看的那句" /></label>
              <label>正文<textarea id="gm-edit-body" rows={8} defaultValue={detail.body} /></label>
              <label>标签（逗号分隔）<input id="gm-edit-tags" defaultValue={detail.tags.join(', ')} /></label>
              <div className="gm-actions">
                <button type="button" className="gm-btn is-primary" onClick={() => void saveEdit()}>保存修改</button>
                <button type="button" className="gm-btn" onClick={() => setEditing(false)}>取消</button>
              </div>
            </div>
          ) : (
            <>
              <p className="gm-detail-body">{detail.body}</p>
              <p className="gm-detail-meta">
                <code>[MEM:{detail.name}]</code>
                <span>{detail.level === 'workspace' ? '工作空间 · ' + detail.wsName : detail.levelLabel}{detail.mode ? ' · ' + (inv?.modes.find((m) => m.mode === detail.mode)?.label || detail.mode) : ''}</span>
                {detail.tags.length > 0 && <span>{detail.tags.join(' · ')}</span>}
                <span>{ORIGIN_LABEL[detail.origin] || detail.origin} · {fmtDate(detail.created)} 建</span>
                <span title={detail.path}>文件 {detail.path.split(/[\\/]/).slice(-2).join('/')}</span>
              </p>
              {detail.status === 'invalid' && (
                <p className="gm-detail-warn">这条记忆已失效{detail.invalidReason ? '：' + detail.invalidReason : ''}{detail.supersededBy ? '；取代它的是 ' + detail.supersededBy : ''}。注入与检索都不再带它。</p>
              )}
              {moving ? (
                <div className="gm-form gm-inline">
                  <label>移到
                    <select value={moveLevel} onChange={(e) => setMoveLevel(e.target.value as Level)}>
                      <option value="global">全局</option>
                      <option value="mode">模式级</option>
                      <option value="workspace">工作空间</option>
                    </select>
                  </label>
                  {moveLevel !== 'global' && (
                    <label>模式
                      <select value={moveMode} onChange={(e) => { setMoveMode(e.target.value); setMoveWs('') }}>
                        {(inv?.modes || []).map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
                      </select>
                    </label>
                  )}
                  {moveLevel === 'workspace' && (
                    <label>工作空间
                      <select value={moveWs} onChange={(e) => setMoveWs(e.target.value)}>
                        {(inv?.workspaces || []).filter((w) => w.mode === moveMode).map((w) => <option key={w.ws} value={w.ws}>{w.name}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="gm-actions">
                    <button type="button" className="gm-btn is-primary" onClick={() => void act(() => rpc('move', { key: detail.key, level: moveLevel, mode: moveMode, ws: moveWs }), '已移动归属').then(() => setMoving(false))}>确认移动</button>
                    <button type="button" className="gm-btn" onClick={() => setMoving(false)}>取消</button>
                  </div>
                </div>
              ) : invalidating ? (
                <div className="gm-form gm-inline">
                  <label>失效原因<input id="gm-invalidate-reason" placeholder="为什么不再成立（可留空）" /></label>
                  <div className="gm-actions">
                    <button type="button" className="gm-btn is-primary" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'invalidate', reason: (document.getElementById('gm-invalidate-reason') as HTMLInputElement | null)?.value || '' }), '已标为失效').then(() => setInvalidating(false))}>确认失效</button>
                    <button type="button" className="gm-btn" onClick={() => setInvalidating(false)}>取消</button>
                  </div>
                </div>
              ) : (
                <div className="gm-actions">
                  {detail.status !== 'archived' && <button type="button" className="gm-btn" onClick={() => setEditing(true)}>编辑</button>}
                  <button type="button" className="gm-btn" onClick={() => void act(() => rpc('setPinned', { key: detail.key, pinned: !detail.pinned }), detail.pinned ? '已取消固化' : '已固化')}>
                    {detail.pinned ? '取消固化' : '固化'}
                  </button>
                  {detail.status === 'invalid'
                    ? <button type="button" className="gm-btn" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'restore' }), '已恢复有效')}>恢复有效</button>
                    : detail.status !== 'archived' && <button type="button" className="gm-btn" onClick={() => setInvalidating(true)}>标为失效</button>}
                  {detail.status === 'archived'
                    ? <button type="button" className="gm-btn" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'unarchive' }), '已移出回收站')}>移出回收站</button>
                    : <button type="button" className="gm-btn" onClick={() => void act(() => rpc('setStatus', { key: detail.key, action: 'archive' }), '已移入回收站')}>移入回收站</button>}
                  {detail.status !== 'archived' && <button type="button" className="gm-btn" onClick={() => { setMoveLevel(detail.level); setMoveMode(detail.mode || inv?.modes[0]?.mode || ''); setMoveWs(detail.ws); setMoving(true) }}>移动归属</button>}
                  {detail.status === 'archived' && (
                    purgeKey === detail.key
                      ? <button type="button" className="gm-btn is-danger" onClick={() => void act(() => rpc('purge', { key: detail.key }), '已彻底删除').then(() => { selectedRef.current = null; setSelected(null); setDetail(null) })}>确认彻底删除</button>
                      : <button type="button" className="gm-btn is-danger" onClick={() => setPurgeKey(detail.key)}>彻底删除…</button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    )
  }
  const groupHead = (id: string, title: string, count: number, onAdd?: () => void) => (
    <div className="gm-group-head">
      <button type="button" className="gm-group-toggle" aria-expanded={isOpen(id)} onClick={() => toggle(id)}>
        <IconChevron open={isOpen(id)} />
        <h3>{title}</h3>
        <span className="gm-count">{count}</span>
      </button>
      {onAdd && <button type="button" className="gm-btn is-quiet" onClick={onAdd}>记一条到这里</button>}
    </div>
  )

  return (
    <div className="gm-root">
      <style>{STYLES}</style>
      <div className="gm-scroll">
        <header className="gm-head">
          <div className="gm-topbar">
            <div className="gm-identity">
              <span className="gm-mark"><IconMark /></span>
              <div className="gm-id-text">
                <h1>记忆库</h1>
                <p>全局 → 模式 → 工作空间 三层隔离；一条记忆一个 Markdown 文件，目录即归属。会话只看得到：全局 + 本模式 + 本工作空间。</p>
              </div>
            </div>
            <div className="gm-head-actions">
              <button type="button" className="gm-btn" onClick={() => void reload()}>刷新</button>
              <button type="button" className="gm-btn is-primary" onClick={() => startComposer()}>记一条</button>
            </div>
          </div>
          <div className="gm-status" role="status" aria-live="polite">
            <span className="gm-chip"><strong>{counts.live}</strong> 在用</span>
            <span className="gm-chip">全局 <strong>{counts.global}</strong></span>
            <span className="gm-chip">模式 <strong>{counts.mode}</strong></span>
            <span className="gm-chip">工作空间 <strong>{counts.workspace}</strong></span>
            {counts.archived > 0 && <span className="gm-chip">回收站 <strong>{counts.archived}</strong></span>}
            {arms.map(({ name, arm }) => (
              <span key={name} className={'gm-chip is-arm' + (arm.on && arm.ready ? ' is-on' : '')} title={arm.reason || arm.baseUrl || ''}>
                <i aria-hidden="true" />
                {name} {arm.model || '未绑定'}
                {arm.on && !arm.ready ? '（未就绪' + (status ? '' : '…') + '）' : ''}
              </span>
            ))}
            {(status?.pendingVectors || inv?.pendingVectors || 0) > 0 && <span className="gm-chip">待向量化 {status?.pendingVectors ?? inv?.pendingVectors}</span>}
            {(inv?.problems.length || 0) > 0 && (
              <span className="gm-chip is-warn" title={inv?.problems.map((p) => p.file + '：' + p.reason).join('\n')}>有 {inv?.problems.length} 个文件读不出</span>
            )}
          </div>
          <div className="gm-search">
            <input
              type="search"
              aria-label="搜索记忆"
              placeholder="搜索记忆（字面 + 本地向量）；留空看三层目录"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && <button type="button" className="gm-btn is-quiet" onClick={() => setQuery('')}>清除</button>}
            {searching && <span className="gm-muted">检索中…</span>}
          </div>
          {notice && <p className="gm-notice" role="status">{notice}</p>}
          {error && <p className="gm-error" role="alert">出错：{error}</p>}
        </header>

        {!inv && !error && <p className="gm-muted">加载中…</p>}

        {composer && (
          <section className="gm-composer" aria-label="记一条">
            <h2>记一条</h2>
            <textarea
              aria-label="便签"
              rows={6}
              autoFocus
              placeholder={'第一行：标题\n第二行：一句摘要（索引里给未来会话看的那句）\n其余：正文'}
              value={composer.text}
              onChange={(e) => patchComposer({ text: e.target.value, near: null, error: '' })}
            />
            <div className="gm-switches">
              <div className="gm-seg" role="group" aria-label="类型">
                {TYPE_OPTIONS.map((t) => (
                  <button key={t.id} type="button" className={'gm-seg-item' + (composer.type === t.id ? ' is-active' : '')} aria-pressed={composer.type === t.id} onClick={() => patchComposer({ type: t.id })}>{t.label}</button>
                ))}
              </div>
              <label className="gm-check">
                <input type="checkbox" checked={composer.pinned} onChange={(e) => patchComposer({ pinned: e.target.checked })} />
                固化（正文进每场会话的记忆块）
              </label>
            </div>
            <div className="gm-switches">
              <label className="gm-field">落点
                <select value={composer.level} onChange={(e) => patchComposer({ level: e.target.value as Level, ws: '' })}>
                  <option value="global">全局</option>
                  <option value="mode">模式级</option>
                  <option value="workspace">工作空间</option>
                </select>
              </label>
              {composer.level !== 'global' && (
                <label className="gm-field">模式
                  <select value={composer.mode} onChange={(e) => patchComposer({ mode: e.target.value, ws: '' })}>
                    {(inv?.modes || []).map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
                  </select>
                </label>
              )}
              {composer.level === 'workspace' && (
                <label className="gm-field">工作空间
                  <select value={composer.ws} onChange={(e) => patchComposer({ ws: e.target.value })}>
                    <option value="">选一个已有工作区</option>
                    {(inv?.workspaces || []).filter((w) => w.mode === composer.mode).map((w) => <option key={w.ws} value={w.ws}>{w.name}（{w.path || w.ws}）</option>)}
                    <option value="__new__">新工作区（填路径）…</option>
                  </select>
                </label>
              )}
              {composer.level === 'workspace' && composer.ws === '__new__' && (
                <label className="gm-field">工作区路径
                  <input value={composer.wsPath} onChange={(e) => patchComposer({ wsPath: e.target.value })} placeholder="D:\项目\某本书" />
                </label>
              )}
            </div>
            <details className="gm-more">
              <summary>更多选项</summary>
              <div className="gm-switches">
                <label className="gm-field">引用键（不给则从标题派生）
                  <input value={composer.name} onChange={(e) => patchComposer({ name: e.target.value })} placeholder="如 取费规矩" />
                </label>
                <label className="gm-field">标签（逗号分隔）
                  <input value={composer.tags} onChange={(e) => patchComposer({ tags: e.target.value })} />
                </label>
              </div>
            </details>
            {composer.near && (
              <div className="gm-near" role="alert">
                <p>与已有记忆高度相似——存之前确认一下：</p>
                {composer.near.map((n) => (
                  <p key={n.key} className="gm-near-row">
                    「{n.title}」<code>[MEM:{n.name}]</code>
                    <span className="gm-muted">{n.summary}</span>
                  </p>
                ))}
              </div>
            )}
            {composer.error && <p className="gm-error" role="alert">{composer.error}</p>}
            <div className="gm-actions">
              {composer.near
                ? <button type="button" className="gm-btn is-primary" disabled={composer.busy} onClick={() => void submitComposer(true)}>仍存为新条</button>
                : <button type="button" className="gm-btn is-primary" disabled={composer.busy} onClick={() => void submitComposer(false)}>保存</button>}
              {composer.near && (
                <button type="button" className="gm-btn" onClick={() => { const k = composer.near?.[0]?.key; setComposer(null); if (k) { void openEntry(k).then(() => setEditing(true)) } }}>改为编辑那条</button>
              )}
              <button type="button" className="gm-btn" onClick={() => setComposer(null)}>取消</button>
            </div>
          </section>
        )}

        {inv && hits && (
          <section className="gm-results" aria-label="检索结果">
            <h2 className="gm-section-title">{searching ? '检索中…' : `「${query.trim()}」的命中 ${hits.length} 条`}</h2>
            {hits.length === 0 && !searching && <p className="gm-muted">没有相关的记忆。</p>}
            <div className="gm-list">{hits.map((h) => (
              <div key={h.key} className="gm-hit">
                {renderCard(h, true)}
                <span className="gm-score" title={`融合分 ${h.score} · 向量余弦 ${h.dense} · 字面命中 ${h.coverage}${h.reranked ? ' · 已精排' : ''}`}>{h.reranked ? '精排' : '相关度'} {h.reranked ? h.score.toFixed(2) : h.dense > 0 ? h.dense.toFixed(2) : h.coverage.toFixed(2)}</span>
              </div>
            ))}</div>
          </section>
        )}

        {inv && !hits && (
          <div className="gm-tree">
            {counts.live === 0 && counts.archived === 0 && (
              <div className="gm-empty">
                <p>记忆库是空的。会话里模型会用 <code>remember</code> 提出要存的记忆（弹确认卡，你确认才落盘）；也可以在这里手写一条。</p>
                <button type="button" className="gm-btn is-primary" onClick={() => startComposer()}>记一条</button>
              </div>
            )}
            <section className="gm-group" aria-label="全局">
              {groupHead('global', '全局', tree.globalEntries.length, () => startComposer({ level: 'global' }))}
              {isOpen('global') && <div className="gm-list">{tree.globalEntries.map((e) => renderCard(e))}{tree.globalEntries.length === 0 && <p className="gm-muted gm-empty-line">还没有全局记忆。放这里的是跨板块通用的偏好与纪律。</p>}</div>}
            </section>
            {tree.modes.map((m) => (
              <section key={m.mode} className="gm-group" aria-label={'模式 ' + m.label}>
                {groupHead('mode:' + m.mode, `模式 · ${m.label}`, m.modeEntries.length + m.workspaces.reduce((n, w) => n + w.entries.length, 0), () => startComposer({ level: 'mode', mode: m.mode }))}
                {isOpen('mode:' + m.mode) && (
                  <>
                    <div className="gm-subhead"><span>模式级</span><span className="gm-count">{m.modeEntries.length}</span><span className="gm-muted">本板块全部工作空间生效</span></div>
                    <div className="gm-list">{m.modeEntries.map((e) => renderCard(e))}{m.modeEntries.length === 0 && <p className="gm-muted gm-empty-line">无</p>}</div>
                    <div className="gm-subhead"><span>工作空间</span><span className="gm-count">{m.workspaces.length}</span></div>
                    {m.workspaces.map((w) => (
                      <div key={w.ws} className="gm-ws">
                        <button type="button" className="gm-ws-toggle" aria-expanded={isOpen('ws:' + m.mode + '/' + w.ws)} onClick={() => toggle('ws:' + m.mode + '/' + w.ws)}>
                          <IconChevron open={isOpen('ws:' + m.mode + '/' + w.ws)} />
                          <span className="gm-ws-name">{w.name}</span>
                          <span className="gm-count">{w.entries.length}</span>
                          <span className="gm-ws-path" title={w.path}>{w.path || w.ws}</span>
                        </button>
                        {isOpen('ws:' + m.mode + '/' + w.ws) && <div className="gm-list">{w.entries.map((e) => renderCard(e))}</div>}
                      </div>
                    ))}
                  </>
                )}
              </section>
            ))}
            {tree.archived.length > 0 && (
              <section className="gm-group" aria-label="回收站">
                {groupHead('archived', '回收站', tree.archived.length)}
                {isOpen('archived') && <div className="gm-list">{tree.archived.map((e) => renderCard(e, true))}</div>}
              </section>
            )}
          </div>
        )}

        {inv && (
          <details className="gm-preview" open={previewOpen} onToggle={(e) => setPreviewOpen((e.target as HTMLDetailsElement).open)}>
            <summary>会话视角：某个会话开头会带上的记忆块</summary>
            <div className="gm-switches">
              <label className="gm-field">模式
                <select value={previewMode} onChange={(e) => { setPreviewMode(e.target.value); setPreviewWs('') }}>
                  <option value="">（无预设：只看全局）</option>
                  {inv.modes.map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
                </select>
              </label>
              <label className="gm-field">工作空间
                <select value={previewWs} onChange={(e) => setPreviewWs(e.target.value)}>
                  <option value="">（无工作区）</option>
                  {inv.workspaces.filter((w) => w.mode === previewMode).map((w) => <option key={w.ws} value={w.ws}>{w.name}（{w.path || w.ws}）</option>)}
                </select>
              </label>
              <button type="button" className="gm-btn" onClick={() => void runPreview()}>预览</button>
            </div>
            {preview && (
              <>
                <p className="gm-muted">{preview.visible.length} 条可见：{preview.visible.map((e) => e.title).join('、') || '无'}</p>
                <pre className="gm-pre">{preview.text || '（这个会话没有可见记忆，不注入记忆块）'}</pre>
              </>
            )}
          </details>
        )}
        {inv && <p className="gm-foot" title={inv.root}>记忆根：{inv.root}</p>}
      </div>
    </div>
  )
}

const STYLES = `
.gm-root{
  --gm-paper:var(--dsw-alias-bg-base);
  --gm-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--gm-paper));
  --gm-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 93%,var(--gm-paper));
  --gm-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gm-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);
  --gm-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 64%,var(--gm-paper));
  --gm-accent-bright:var(--dsw-alias-state-business-primary);
  --gm-accent:color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,var(--dsw-alias-label-primary));
  --gm-accent-wash:color-mix(in srgb,var(--dsw-alias-state-business-primary) 9%,transparent);
  --gm-global:var(--dsw-alias-state-business-primary);
  --gm-mode:var(--dsw-alias-state-success-primary);
  --gm-ws:color-mix(in srgb,var(--dsw-alias-label-primary) 55%,transparent);
  --gm-danger:var(--dsw-alias-state-error-primary);
  --gm-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gm-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  position:relative;width:100%;height:100%;min-height:0;overflow:hidden;
  container-type:inline-size;container-name:gaea-memory;
  color:var(--dsw-alias-label-primary);font-family:var(--gm-sans);font-size:13px;line-height:1.5;
  background:linear-gradient(180deg,color-mix(in srgb,var(--gm-accent-bright) 5%,var(--gm-paper)),var(--gm-paper) 42%);
}
.gm-root *,.gm-root *::before,.gm-root *::after{box-sizing:border-box;}
.gm-root button,.gm-root input,.gm-root select,.gm-root textarea{font:inherit;color:inherit;}
.gm-root :is(button,input,select,textarea,summary,[tabindex]):focus-visible{outline:2px solid var(--gm-accent);outline-offset:2px;}
.gm-scroll{position:relative;width:min(100%,1180px);height:100%;min-height:0;margin:0 auto;overflow-y:auto;padding:20px 26px 26px;display:flex;flex-direction:column;gap:14px;}
.gm-head{position:sticky;top:0;z-index:5;display:flex;flex-direction:column;gap:10px;margin:-20px -26px 0;padding:18px 26px 10px;background:linear-gradient(180deg,var(--gm-paper) 78%,transparent);}
.gm-topbar{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;min-width:0;}
.gm-identity{min-width:0;display:flex;align-items:flex-start;gap:12px;}
.gm-mark{flex:none;width:44px;height:44px;display:grid;place-items:center;border:1px solid var(--gm-line-strong);border-radius:14px;background:var(--gm-surface-strong);color:var(--gm-accent);}
.gm-id-text{min-width:0;}
.gm-id-text h1{margin:0;font-size:24px;font-weight:700;letter-spacing:-.02em;line-height:1.2;}
.gm-id-text p{margin:3px 0 0;max-width:68ch;color:var(--gm-muted);font-size:12px;line-height:1.5;text-wrap:pretty;}
.gm-head-actions{display:flex;gap:8px;flex:none;}
.gm-status{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;font-size:11.5px;color:var(--gm-muted);}
.gm-chip{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}
.gm-chip strong{color:var(--dsw-alias-label-primary);font-weight:660;}
.gm-chip.is-arm i{width:7px;height:7px;border-radius:50%;background:var(--gm-line-strong);display:inline-block;}
.gm-chip.is-arm.is-on i{background:var(--gm-mode);}
.gm-chip.is-warn{color:var(--gm-danger);}
.gm-search{display:flex;align-items:center;gap:8px;}
.gm-search input{flex:1;min-width:0;min-height:36px;padding:0 12px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-surface-strong);}
.gm-search input::placeholder{color:var(--gm-muted);}
.gm-notice,.gm-error{margin:0;font-size:12px;}
.gm-notice{color:var(--gm-accent);}
.gm-error{color:var(--gm-danger);}
.gm-muted{color:var(--gm-muted);}
.gm-btn{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;border:1px solid var(--gm-line-strong);border-radius:9px;background:var(--gm-surface-strong);font-size:12.5px;cursor:pointer;white-space:nowrap;}
.gm-btn:hover{border-color:var(--gm-accent);color:var(--gm-accent);}
.gm-btn:disabled{opacity:.55;cursor:default;}
.gm-btn.is-primary{background:var(--gm-accent);border-color:var(--gm-accent);color:var(--gm-paper);}
.gm-btn.is-primary:hover{filter:brightness(1.08);color:var(--gm-paper);}
.gm-btn.is-quiet{background:transparent;border-color:transparent;color:var(--gm-muted);min-height:28px;padding:0 8px;}
.gm-btn.is-danger{color:var(--gm-danger);border-color:color-mix(in srgb,var(--gm-danger) 45%,transparent);}
.gm-count{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:18px;padding:0 7px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);font-size:10.5px;font-weight:640;color:var(--gm-muted);}
.gm-composer{display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--gm-line-strong);border-radius:16px;background:var(--gm-surface-strong);box-shadow:0 10px 30px color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);}
.gm-composer h2,.gm-section-title{margin:0;font-size:14px;font-weight:660;}
.gm-composer textarea{width:100%;resize:vertical;padding:10px 12px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-paper);line-height:1.6;}
.gm-switches{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;}
.gm-seg{display:inline-flex;padding:3px;border:1px solid var(--gm-line);border-radius:11px;background:var(--gm-paper);}
.gm-seg-item{min-height:26px;padding:0 11px;border:0;border-radius:8px;background:transparent;font-size:12px;color:var(--gm-muted);cursor:pointer;}
.gm-seg-item.is-active{background:var(--gm-accent-wash);color:var(--gm-accent);font-weight:640;}
.gm-check,.gm-field{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:var(--gm-muted);}
.gm-field select,.gm-field input{min-height:30px;padding:0 9px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-paper);font-size:12.5px;color:var(--dsw-alias-label-primary);min-width:150px;}
.gm-more summary{cursor:pointer;font-size:12px;color:var(--gm-muted);}
.gm-near{padding:10px 12px;border:1px dashed color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);border-radius:10px;background:var(--gm-accent-wash);font-size:12px;}
.gm-near p{margin:0 0 4px;}
.gm-near-row code{margin:0 6px;}
.gm-actions{display:flex;flex-wrap:wrap;gap:8px;}
.gm-form{display:flex;flex-direction:column;gap:8px;}
.gm-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--gm-muted);}
.gm-form input,.gm-form textarea{padding:7px 10px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-paper);line-height:1.55;}
.gm-form textarea{resize:vertical;}
.gm-inline{flex-direction:row;flex-wrap:wrap;align-items:flex-end;gap:10px;}
.gm-inline label{gap:6px;}
.gm-group{display:flex;flex-direction:column;gap:6px;}
.gm-group-head,.gm-subhead{display:flex;align-items:center;gap:10px;min-height:32px;}
.gm-group-head{justify-content:space-between;padding:0 2px;border-bottom:1px solid var(--gm-line);}
.gm-group-toggle,.gm-ws-toggle{display:flex;align-items:center;gap:8px;min-width:0;padding:4px 2px;border:0;background:transparent;cursor:pointer;text-align:left;}
.gm-group-toggle h3{margin:0;font-size:15px;font-weight:680;letter-spacing:-.01em;}
.gm-chevron{flex:none;color:var(--gm-muted);transition:transform .18s ease;}
.gm-chevron.is-open{transform:rotate(90deg);}
.gm-subhead{padding:8px 4px 0 20px;font-size:12px;font-weight:640;}
.gm-subhead .gm-muted{font-weight:400;}
.gm-list{display:flex;flex-direction:column;gap:6px;padding:4px 0 6px 8px;}
.gm-card-wrap{display:flex;flex-direction:column;gap:6px;}
.gm-card{position:relative;display:block;width:100%;text-align:left;padding:10px 12px 10px 16px;border:1px solid var(--gm-line);border-radius:12px;background:var(--gm-surface);cursor:pointer;}
.gm-card::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:2px;background:var(--gm-ws);}
.gm-card.is-global::before{background:var(--gm-global);}
.gm-card.is-mode::before{background:var(--gm-mode);}
.gm-card:hover{border-color:var(--gm-line-strong);background:var(--gm-surface-strong);}
.gm-card.is-selected{border-color:var(--gm-accent);background:var(--gm-surface-strong);}
.gm-card.is-invalid{border-style:dashed;opacity:.72;}
.gm-card.is-archived{opacity:.55;}
.gm-card-main{display:flex;flex-direction:column;gap:3px;min-width:0;}
.gm-card-title{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;}
.gm-card-title strong{font-size:13.5px;font-weight:660;overflow-wrap:anywhere;}
.gm-pin{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:var(--gm-accent);}
.gm-state{font-size:10.5px;padding:0 6px;border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);color:var(--gm-muted);}
.gm-card-summary{color:var(--dsw-alias-label-primary);font-size:12.5px;overflow-wrap:anywhere;}
.gm-card-meta{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:11px;color:var(--gm-muted);}
.gm-state-reason{color:var(--gm-danger);}
.gm-detail{display:flex;flex-direction:column;gap:10px;padding:12px 14px 12px 20px;border:1px solid var(--gm-line);border-left:3px solid var(--gm-accent);border-radius:12px;background:var(--gm-surface-strong);}
.gm-detail-body{margin:0;white-space:pre-wrap;font-size:13px;line-height:1.7;overflow-wrap:anywhere;}
.gm-detail-meta{display:flex;flex-wrap:wrap;gap:2px 12px;margin:0;font-size:11px;color:var(--gm-muted);}
.gm-detail-meta code{font-family:var(--gm-mono);font-size:11px;padding:0 5px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}
.gm-detail-warn{margin:0;font-size:12px;color:var(--gm-danger);}
.gm-hit{display:flex;align-items:center;gap:10px;}
.gm-hit .gm-card{flex:1;min-width:0;}
.gm-score{flex:none;font-family:var(--gm-mono);font-size:10.5px;color:var(--gm-muted);white-space:nowrap;}
.gm-ws{display:flex;flex-direction:column;gap:2px;margin-left:12px;padding-left:10px;border-left:1px solid var(--gm-line);}
.gm-ws-name{font-size:12.5px;font-weight:640;}
.gm-ws-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--gm-mono);font-size:10.5px;color:var(--gm-muted);}
.gm-empty{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:22px;border:1px dashed var(--gm-line-strong);border-radius:14px;color:var(--gm-muted);}
.gm-empty p{margin:0;max-width:64ch;}
.gm-empty code,.gm-foot code{font-family:var(--gm-mono);}
.gm-empty-line{margin:0;padding:2px 4px;font-size:12px;}
.gm-preview{padding:12px 14px;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-surface);}
.gm-preview summary{cursor:pointer;font-size:12.5px;font-weight:640;}
.gm-preview .gm-switches{margin-top:10px;}
.gm-pre{margin:8px 0 0;padding:10px 12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);font-family:var(--gm-mono);font-size:11.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow-y:auto;}
.gm-foot{margin:0;font-family:var(--gm-mono);font-size:10.5px;color:var(--gm-muted);overflow-wrap:anywhere;}
@container gaea-memory (max-width:560px){
  .gm-scroll{padding:16px 12px 20px;}
  .gm-head{margin:-16px -12px 0;padding:14px 12px 8px;}
  .gm-topbar{flex-direction:column;gap:10px;}
  .gm-id-text h1{font-size:20px;}
  .gm-hit{flex-direction:column;align-items:stretch;}
  .gm-hit .gm-score{text-align:right;}
}
@media (prefers-reduced-motion:reduce){
  .gm-root *,.gm-root *::before,.gm-root *::after{transition:none!important;}
}
`

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, MemoryPanel))
  // 面板注册表来源=sidebar.panellist 登记（id/label/order）：不登记这条，
  // 导轨 selectPanel(key) 找不到面板。main + sidebar.panellist 双登记。
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 54, label: '记忆库' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
