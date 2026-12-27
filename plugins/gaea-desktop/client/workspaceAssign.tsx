// 工作区归属面板（2026-12-27 用户令「像工具箱这种一样，把工作空间归属做成一个面板」）。
//
// 主区整面打开，管理工作区 ↔ 板块的归属：每个工作区一行，点板块标签勾选或取消（可多板块共用）。
// 归属数据与左列工作区树是同一份——localStorage 的 gaea.board-workspaces.v1
// （{ version: 2, assignments: { [workspaceId]: 板块名[] }, settled: { [workspaceId]: true } }），键名、
// 事件名同 scripts/fork-sidebar.mjs 逐字一致（check-desktop-shell 对账）。写后广播 gaea-board-assignments-changed，
// 左列过滤器即时重算。settled 栏记「归属已定过」，左列启动时的自动归入只碰没定过的——否则取消掉的归属
// 重启就会被扫回当前板块。
// 入口在一级导轨（fork 的 RAIL / __GAEA_BOARD_META），这里只登记面板本体。
//
// 主槽的标准 props 里带 useWorkspaces（与左列同一个快照钩子），不需要宿主侧新路由。
import { useEffect, useMemo, useState } from 'react'
import { LAUNCHER_BOARDS, BoardGlyph } from './boardHomes.tsx'

export const ASSIGN_PANEL_ID = 'gaea-assign'
export const ASSIGN_STORAGE_KEY = 'gaea.board-workspaces.v1'
export const ASSIGN_CHANGED_EVENT = 'gaea-board-assignments-changed'
// 可归入的工作区型板块；聊天固定用 default-workspace，不在这里管
export const ASSIGN_BOARD_LABELS = ['编程', '造价', '方案', '文学', '众神殿'] as const

const LIBRARY_ROOT = 'c:/ai/tuwen'

type WorkspaceItem = { workspaceId: string; title?: string; path?: string }
type Assignments = Record<string, string[]>
// settled：这个工作区的归属已经定过（用户设的，或此前自动归入过）。左列启动时的自动归入只碰没定过的——
// 没有这一栏，取消掉的归属重启就会被扫回当前板块（2026-12-27 用户抓到）。面板里每一次勾选 / 取消都算定过。
type Settled = Record<string, true>
type Store = { assignments: Assignments; settled: Settled }

function normalizePath(value: unknown): string {
  let p = String(value || '').replace(/\\/g, '/').toLowerCase()
  while (p.endsWith('/')) p = p.slice(0, -1)
  return p
}

// 与 fork 的 __gaeaLoadAssignments / __gaeaLoadSettled 同口径：坏数据当空
export function loadStore(): Store {
  const empty: Store = { assignments: {}, settled: {} }
  try {
    const raw = JSON.parse(localStorage.getItem(ASSIGN_STORAGE_KEY) || '{}')
    const src = raw?.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
    const assignments: Assignments = {}
    for (const id of Object.keys(src)) {
      const v = src[id]
      const list = Array.isArray(v) ? v.filter((x) => typeof x === 'string') : typeof v === 'string' ? [v] : []
      if (list.length) assignments[id] = list
    }
    const settled: Settled = {}
    const st = raw?.settled && typeof raw.settled === 'object' ? raw.settled : {}
    for (const id of Object.keys(st)) if (st[id]) settled[id] = true
    return { assignments, settled }
  } catch {
    return empty
  }
}

export function saveStore(next: Store): void {
  try {
    localStorage.setItem(ASSIGN_STORAGE_KEY, JSON.stringify({ version: 2, assignments: next.assignments, settled: next.settled }))
    window.dispatchEvent(new CustomEvent(ASSIGN_CHANGED_EVENT))
  } catch {
    // 存不下（隐私模式 / 配额）：左列这一会儿照旧，下次打开面板会如实显示
  }
}

// 文学树另纳入书库根下的工作区（fork 的路径规则）：它们不靠归属也列在「文学」下，标签画成固定
function libraryFixed(item: WorkspaceItem): boolean {
  const np = normalizePath(item.path)
  return np === LIBRARY_ROOT || np.startsWith(LIBRARY_ROOT + '/') || String(item.title || '').trim() === '文学'
}

const CSS = `
.gwa-root {
  --gwa-text: var(--dsw-alias-label-primary);
  --gwa-copy: var(--dsw-alias-label-secondary);
  --gwa-muted: var(--dsw-alias-label-tertiary);
  --gwa-line: color-mix(in srgb, var(--gwa-text) 10%, transparent);
  --gwa-accent: var(--dsw-alias-state-business-primary);
  --gwa-layer: var(--dsw-alias-bg-layer-1);
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow: auto;
  padding: 28px 32px 40px;
  color: var(--gwa-text);
  font-family: "Noto Sans SC", "Microsoft YaHei UI", "PingFang SC", sans-serif;
  font-variant-numeric: tabular-nums;
  scrollbar-width: thin;
}
.gwa-page { max-width: 1040px; margin: 0 auto; }
.gwa-head { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px 24px; margin-bottom: 18px; }
.gwa-head h1 { margin: 0 0 6px; font-size: 20px; font-weight: 650; letter-spacing: .01em; }
.gwa-head p { margin: 0; font-size: 13px; line-height: 1.6; color: var(--gwa-copy); }
.gwa-stat { margin-left: auto; display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--gwa-copy); white-space: nowrap; }
.gwa-stat b { font-weight: 650; color: var(--gwa-text); }
.gwa-stat .gwa-stat-warn { color: var(--gwa-accent); }
.gwa-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 0 12px; border-bottom: 1px solid var(--gwa-line); margin-bottom: 6px; }
.gwa-filter { display: flex; flex-wrap: wrap; gap: 4px; }
.gwa-filter button {
  height: 28px; padding: 0 11px; border: none; border-radius: 999px; cursor: pointer;
  background: transparent; color: var(--gwa-copy); font-size: 12.5px; font-family: inherit;
  transition: background-color 140ms ease, color 140ms ease;
}
.gwa-filter button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gwa-text); }
.gwa-filter button[aria-pressed="true"] { background: var(--gwa-layer); color: var(--gwa-text); font-weight: 600; box-shadow: inset 0 0 0 .5px var(--gwa-line); }
.gwa-search { margin-left: auto; }
.gwa-search input {
  box-sizing: border-box; width: 220px; height: 28px; padding: 0 11px; border: none; border-radius: 8px;
  background: var(--gwa-layer); color: var(--gwa-text); font-size: 12.5px; font-family: inherit;
  box-shadow: inset 0 0 0 .5px var(--gwa-line); outline: none;
}
.gwa-search input:focus { box-shadow: inset 0 0 0 .5px var(--gwa-accent); }
.gwa-list { display: flex; flex-direction: column; }
.gwa-row {
  display: grid; grid-template-columns: minmax(220px, 1fr) auto; align-items: center; gap: 16px;
  padding: 11px 10px; border-bottom: 1px solid color-mix(in srgb, var(--gwa-text) 5%, transparent);
  border-radius: 8px; transition: background-color 140ms ease;
}
.gwa-row:hover { background: color-mix(in srgb, var(--gwa-layer) 55%, transparent); }
.gwa-name { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.gwa-name strong { font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwa-name span { font-size: 11.5px; color: var(--gwa-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwa-row[data-unassigned="true"] .gwa-name strong::after {
  content: "未归属"; margin-left: 8px; padding: 1px 7px; border-radius: 999px; vertical-align: 1px;
  font-size: 10.5px; font-weight: 600; color: var(--gwa-accent); background: color-mix(in srgb, var(--gwa-accent) 10%, transparent);
}
.gwa-boards { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.gwa-chip {
  display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px 0 8px; cursor: pointer;
  border: none; border-radius: 8px; background: transparent; color: var(--gwa-muted); font-size: 12.5px; font-family: inherit;
  box-shadow: inset 0 0 0 .5px var(--gwa-line);
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}
.gwa-chip svg { opacity: .8; }
.gwa-chip:hover { color: var(--gwa-text); background: var(--dsw-alias-interactive-bg-hover); }
.gwa-chip[aria-pressed="true"] {
  color: var(--gwa-text); font-weight: 600;
  background: color-mix(in srgb, var(--gwa-accent) 11%, transparent);
  box-shadow: inset 0 0 0 .5px color-mix(in srgb, var(--gwa-accent) 45%, transparent);
}
.gwa-chip[aria-pressed="true"] svg { color: var(--gwa-accent); opacity: 1; }
.gwa-chip:disabled { cursor: default; opacity: .75; }
.gwa-chip:disabled:hover { background: color-mix(in srgb, var(--gwa-accent) 11%, transparent); color: var(--gwa-text); }
.gwa-chip:focus-visible, .gwa-filter button:focus-visible { outline: 2px solid var(--gwa-accent); outline-offset: 1px; }
.gwa-empty { padding: 36px 10px; font-size: 13px; color: var(--gwa-muted); text-align: center; }
.gwa-foot { margin-top: 16px; font-size: 11.5px; line-height: 1.6; color: var(--gwa-muted); }
.gwa-foot kbd { font-family: inherit; }
@media (max-width: 768px) {
  .gwa-root { padding: 16px 14px 28px; }
  .gwa-row { grid-template-columns: 1fr; gap: 8px; padding: 12px 6px; }
  .gwa-boards { justify-content: flex-start; }
  .gwa-chip, .gwa-filter button { height: 36px; }
  .gwa-search { margin-left: 0; width: 100%; }
  .gwa-search input { width: 100%; height: 36px; }
}
@media (prefers-reduced-motion: reduce) { .gwa-row, .gwa-chip, .gwa-filter button { transition: none; } }
`

export function WorkspaceAssignPanel(props: { useWorkspaces?: (selector: (snapshot: any) => unknown) => unknown }) {
  const items: WorkspaceItem[] = typeof props.useWorkspaces === 'function'
    ? ((props.useWorkspaces((s: any) => s?.items) as WorkspaceItem[]) || []).filter((w) => w && typeof w.workspaceId === 'string')
    : []
  const [store, setStore] = useState<Store>(loadStore)
  const assignments = store.assignments
  const [filter, setFilter] = useState<string>('all')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const sync = () => setStore(loadStore())
    window.addEventListener(ASSIGN_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(ASSIGN_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const boards = useMemo(
    () => LAUNCHER_BOARDS.filter((board) => (ASSIGN_BOARD_LABELS as readonly string[]).includes(board.label)),
    [],
  )

  // 每个工作区实际列在哪些板块下：归属 + 书库工作区的「文学」（路径规则）
  const managed = useMemo(
    () => items.filter((w) => !((assignments[w.workspaceId] || []).includes('聊天'))),
    [items, assignments],
  )
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return managed
      .map((w) => {
        const assigned = assignments[w.workspaceId] || []
        const fixed = libraryFixed(w) && !assigned.includes('文学')
        const effective = fixed ? assigned.concat('文学') : assigned
        return { w, fixed, effective }
      })
      .filter(({ w, effective }) => {
        if (filter === 'unassigned') return effective.length === 0
        if (filter !== 'all' && !effective.includes(filter)) return false
        if (!q) return true
        return String(w.title || '').toLowerCase().includes(q) || String(w.path || '').toLowerCase().includes(q)
      })
  }, [managed, assignments, filter, query])

  const unassigned = useMemo(
    () => managed.filter((w) => (assignments[w.workspaceId] || []).length === 0 && !libraryFixed(w)).length,
    [managed, assignments],
  )

  const toggle = (workspaceId: string, board: string) => {
    const cur = assignments[workspaceId] || []
    const next = cur.includes(board) ? cur.filter((b) => b !== board) : cur.concat([board])
    const out = { ...assignments }
    if (next.length) out[workspaceId] = next
    else delete out[workspaceId]
    const nextStore = { assignments: out, settled: { ...store.settled, [workspaceId]: true as const } }
    setStore(nextStore)
    saveStore(nextStore)
  }

  return (
    <div className="gwa-root" data-gaea-assign-panel="">
      <style>{CSS}</style>
      <div className="gwa-page">
        <header className="gwa-head">
          <div>
            <h1>工作区归属</h1>
            <p>工作区按归属列在各板块左侧的工作区树里；未归属的工作区不出现在任何板块下。点标签勾选或取消，可归入多个板块。</p>
          </div>
          <div className="gwa-stat" aria-live="polite">
            <span><b>{managed.length}</b> 个工作区</span>
            <span>·</span>
            <span className={unassigned > 0 ? 'gwa-stat-warn' : undefined}><b>{unassigned}</b> 个未归属</span>
          </div>
        </header>
        <div className="gwa-bar">
          <nav className="gwa-filter" aria-label="筛选">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>全部</button>
            <button type="button" aria-pressed={filter === 'unassigned'} onClick={() => setFilter('unassigned')}>未归属</button>
            {boards.map((board) => (
              <button key={board.label} type="button" aria-pressed={filter === board.label} onClick={() => setFilter(board.label)}>
                {board.label}
              </button>
            ))}
          </nav>
          <label className="gwa-search">
            <input
              type="search"
              value={query}
              placeholder="搜索工作区"
              aria-label="搜索工作区"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <section className="gwa-list" aria-label="工作区">
          {managed.length === 0 ? <div className="gwa-empty">还没有工作区。</div> : null}
          {managed.length > 0 && rows.length === 0 ? <div className="gwa-empty">没有符合条件的工作区。</div> : null}
          {rows.map(({ w, fixed, effective }) => (
            <article className="gwa-row" key={w.workspaceId} data-unassigned={effective.length === 0 ? 'true' : 'false'}>
              <div className="gwa-name" title={w.path}>
                <strong>{w.title || w.workspaceId}</strong>
                <span>{w.path || w.workspaceId}</span>
              </div>
              <div className="gwa-boards">
                {boards.map((board) => {
                  const on = effective.includes(board.label)
                  const locked = fixed && board.label === '文学'
                  return (
                    <button
                      key={board.label}
                      type="button"
                      className="gwa-chip"
                      aria-pressed={on}
                      aria-label={`${on ? '取消' : '把'}「${w.title || w.workspaceId}」${on ? '移出' : '归入'}「${board.label}」`}
                      disabled={locked}
                      title={locked ? '书库工作区固定列在「文学」下' : undefined}
                      onClick={() => toggle(w.workspaceId, board.label)}
                    >
                      <BoardGlyph path={board.icon} size={14} />
                      {board.label}
                    </button>
                  )
                })}
              </div>
            </article>
          ))}
        </section>
        <p className="gwa-foot">
          归属保存在本机当前浏览器（桌面壳与浏览器各存一份）。「聊天」固定使用 default-workspace，不在这里管理。
        </p>
      </div>
    </div>
  )
}

// 与一级导轨、首页卡片同一枚图标（文件夹 + 对勾）
const ASSIGN_GLYPH = 'M3.6 17.4V7.6a2 2 0 0 1 2-2h3.9l1.9 2.1h6.9a2 2 0 0 1 2 2v7.7a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2Z M8.9 13.7l2.1 2.1 4-4.3'

export function AssignPanelIcon() {
  return <BoardGlyph path={ASSIGN_GLYPH} size={18} />
}
