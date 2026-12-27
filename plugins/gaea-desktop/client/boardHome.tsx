// 板块首页（2026-12-27 用户令「点击板块不再新建会话，切到各自板块的首页」）。
//
// 此前点导轨上的工作区型板块 = 开（甚至建）一个空白会话：点一次落两个 0 轮会话，用户一晚上
// 点出几十个（造价 / 方案还各自有一张「启动器」面板，一挂出来就按板块预设再起一个）。现在点板块
// 只切板块 + 开这一面：板块的标题、快捷开始、名下的工作区与最近会话都在这里；要会话就点
// 「新会话」、点快捷开始（预填进输入框，不直接发），或在左列工作区树里选一个——左列也不再跟着
// 折叠（用户令「工作空间列不用折叠」）。
//
// 哪些板块拿这一面当首页见 BOARD_HOME_LABELS：会话型的四个（聊天 / 编程 / 造价 / 方案）。文学
// （书架）与众神殿自带主区面板，那就是它们的首页；造价 / 方案原来的启动器面板（CostLaunch /
// ProposalLaunch）随之撤下。fork-sidebar 的 openBoard 只负责切板块 + selectPanel。
// 归属读的是各端共用的那一份（_shared/client/boardAssignments.ts）。
import { useMemo, useState } from 'react'
import { CONVERSATION_BOARDS, LAUNCHER_BOARDS, BoardGlyph, useActiveBoard } from './boardHomes.tsx'
import { useBoardAssignments } from '../../_shared/client/boardAssignments.ts'
import { ASSIGN_PANEL_ID } from './workspaceAssign.tsx'

export const BOARD_HOME_PANEL_ID = 'gaea-board-home'
// 拿这一面当首页的板块：会话型的四个（聊天 / 编程 / 造价 / 方案）。文学（书架）与众神殿自带
// 主区面板，那就是它们的首页；入口面板型板块本来就只开面板。fork-sidebar 的
// __GAEA_BOARD_HOME_IDS 与这一份同值（check-desktop-shell 对账）。
export const BOARD_HOME_LABELS = ['聊天', '编程', '造价', '方案'] as const
// 这些板块新建会话用的预设（与 fork 的 __GAEA_BOARD_META 同值）
const BOARD_PRESET: Record<string, string> = { 聊天: 'chat', 编程: 'code', 造价: 'cost', 方案: 'proposal' }
const RECENT_LIMIT = 4

type WorkspaceItem = { workspaceId: string; title?: string; path?: string; sessionIds?: string[] }
type SessionRow = {
  id: string
  displayTitle?: string
  title?: string
  blank?: boolean
  updatedAt?: number
  parentId?: string
  cwd?: string
}

// 由 index.tsx 的 boardHomeApply 注入；取服务只走 ctx.get（没 get 的桩对象退回读属性）
let homeCtx: any = null
export function setBoardHomeCtx(ctx: any): void {
  homeCtx = ctx
}
const service = (name: string) => (typeof homeCtx?.get === 'function' ? homeCtx.get(name) : homeCtx?.[name])

// 板块名下的工作区：与左列工作区树同一口径（归属里有这个板块的）；聊天在谁都没归属时
// 退回 default-workspace（fork 的 openBoard 也是这条规则）
function boardWorkspaces(board: string, items: WorkspaceItem[], assignments: Record<string, string[]>): WorkspaceItem[] {
  const assigned = items.filter((w) => (assignments[w.workspaceId] || []).includes(board))
  if (board !== '聊天' || assigned.length) return assigned
  const fixed = items.find((w) => w.title === 'default-workspace' || /default-workspace/i.test(w.path || ''))
  return fixed ? [fixed] : []
}

function relativeTime(ts: number): string {
  if (!ts) return ''
  const minutes = Math.round((Date.now() - ts) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.round(hours / 24)
  if (days <= 30) return `${days} 天前`
  const d = new Date(ts)
  return `${d.getMonth() + 1}-${d.getDate()}`
}

const CSS = `
.gbm-root {
  --gbm-text: var(--dsw-alias-label-primary);
  --gbm-copy: var(--dsw-alias-label-secondary);
  --gbm-muted: var(--dsw-alias-label-tertiary);
  --gbm-line: color-mix(in srgb, var(--gbm-text) 10%, transparent);
  --gbm-line-soft: color-mix(in srgb, var(--gbm-text) 5%, transparent);
  --gbm-accent: var(--dsw-alias-state-business-primary);
  --gbm-layer: var(--dsw-alias-bg-layer-1);
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow: auto;
  padding: 44px 32px 48px;
  color: var(--gbm-text);
  font-family: "Noto Sans SC", "Microsoft YaHei UI", "PingFang SC", sans-serif;
  font-variant-numeric: tabular-nums;
  scrollbar-width: thin;
}
.gbm-page { max-width: 880px; margin: 0 auto; }
.gbm-kicker { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 14px; font-size: 12px; letter-spacing: .08em; color: var(--gbm-muted); }
.gbm-kicker svg { color: var(--gbm-accent); }
.gbm-hero h1 { margin: 0; font-size: 30px; font-weight: 650; line-height: 1.2; letter-spacing: .01em; }
.gbm-hero p { margin: 8px 0 0; max-width: 560px; font-size: 13.5px; line-height: 1.65; color: var(--gbm-copy); }
.gbm-primary { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 22px; }
.gbm-new, .gbm-resume {
  display: inline-flex; align-items: center; gap: 7px; height: 38px; padding: 0 16px; cursor: pointer;
  border-radius: 9px; font-size: 13px; font-weight: 600; font-family: inherit; white-space: nowrap;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, transform 140ms ease;
}
.gbm-new { border: none; background: var(--gbm-text); color: var(--dsw-alias-bg-base); box-shadow: 0 14px 26px -22px color-mix(in srgb, var(--gbm-text) 80%, transparent); }
.gbm-new:hover { filter: brightness(1.06); }
.gbm-resume { border: 1px solid var(--gbm-line); background: var(--gbm-layer); color: var(--gbm-text); max-width: 360px; }
.gbm-resume span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gbm-resume:hover { border-color: color-mix(in srgb, var(--gbm-accent) 45%, transparent); }
.gbm-new:active, .gbm-resume:active { transform: scale(.985); }
.gbm-new:focus-visible, .gbm-resume:focus-visible, .gbm-quick:focus-visible, .gbm-session:focus-visible, .gbm-empty button:focus-visible {
  outline: 2px solid var(--gbm-accent); outline-offset: 2px;
}
.gbm-quick-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
.gbm-quick {
  display: inline-flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 14px; cursor: pointer;
  border: 1px solid var(--gbm-line); border-radius: 9px; background: transparent; color: var(--gbm-copy);
  font-size: 12.5px; font-family: inherit; text-align: left;
  transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease, transform 140ms ease;
}
.gbm-quick svg { color: var(--gbm-muted); flex: none; }
.gbm-quick:hover { color: var(--gbm-text); background: var(--dsw-alias-interactive-bg-hover); border-color: color-mix(in srgb, var(--gbm-accent) 40%, transparent); }
.gbm-quick:hover svg { color: var(--gbm-accent); }
.gbm-quick:active { transform: scale(.985); }
.gbm-section { margin-top: 34px; }
.gbm-section-head { display: flex; align-items: baseline; gap: 10px; padding-bottom: 8px; border-bottom: 1px solid var(--gbm-line); }
.gbm-section-head h2 { margin: 0; font-size: 13px; font-weight: 650; }
.gbm-section-head span { font-size: 12px; color: var(--gbm-muted); }
.gbm-ws { padding: 14px 10px 12px; border-bottom: 1px solid var(--gbm-line-soft); border-radius: 8px; transition: background-color 140ms ease; }
.gbm-ws:hover { background: color-mix(in srgb, var(--gbm-layer) 55%, transparent); }
.gbm-ws-head { display: flex; align-items: center; gap: 12px; min-width: 0; }
.gbm-ws-copy { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.gbm-ws-copy strong { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gbm-ws-copy span { font-size: 11.5px; color: var(--gbm-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gbm-ws-start {
  flex: none; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; cursor: pointer;
  border: 1px solid var(--gbm-line); border-radius: 8px; background: transparent; color: var(--gbm-text);
  font-size: 12.5px; font-weight: 600; font-family: inherit; transition: background-color 140ms ease, border-color 140ms ease;
}
.gbm-ws-start:hover { background: var(--dsw-alias-interactive-bg-hover); border-color: color-mix(in srgb, var(--gbm-accent) 40%, transparent); }
.gbm-sessions { display: flex; flex-direction: column; gap: 2px; margin-top: 10px; }
.gbm-session {
  display: flex; align-items: center; gap: 12px; min-height: 32px; padding: 4px 8px; cursor: pointer;
  border: none; border-radius: 7px; background: transparent; color: var(--gbm-copy); font-size: 12.5px; font-family: inherit;
  text-align: left; transition: background-color 140ms ease, color 140ms ease;
}
.gbm-session:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gbm-text); }
.gbm-session-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gbm-session time { flex: none; font-size: 11.5px; color: var(--gbm-muted); }
.gbm-session[data-running="true"] .gbm-session-title::before {
  content: ""; display: inline-block; width: 6px; height: 6px; margin-right: 7px; border-radius: 50%;
  background: var(--gbm-accent); vertical-align: 1px;
}
.gbm-more { font-size: 11.5px; color: var(--gbm-muted); padding: 6px 8px 0; }
.gbm-empty { padding: 28px 10px; display: flex; flex-direction: column; align-items: flex-start; gap: 12px; font-size: 13px; line-height: 1.6; color: var(--gbm-copy); }
.gbm-empty-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.gbm-empty button {
  height: 32px; padding: 0 14px; cursor: pointer; border: 1px solid var(--gbm-line); border-radius: 8px;
  background: var(--gbm-layer); color: var(--gbm-text); font-size: 12.5px; font-weight: 600; font-family: inherit;
}
.gbm-empty button:hover { border-color: color-mix(in srgb, var(--gbm-accent) 40%, transparent); }
.gbm-empty button:disabled { cursor: default; opacity: .7; }
.gbm-foot { margin-top: 26px; font-size: 11.5px; line-height: 1.6; color: var(--gbm-muted); }
@media (max-width: 768px) {
  .gbm-root { padding: 20px 14px 96px; }
  .gbm-hero h1 { font-size: 24px; }
  .gbm-quick, .gbm-ws-start, .gbm-session { min-height: 36px; }
  .gbm-quick { flex: 1 1 100%; }
  .gbm-resume { max-width: 100%; }
}
@media (prefers-reduced-motion: reduce) { .gbm-new, .gbm-resume, .gbm-quick, .gbm-session, .gbm-ws { transition: none; } }
`

export function BoardHomePanel(props: { useWorkspaces?: any; useSessions?: any }) {
  const board = useActiveBoard()
  const store = useBoardAssignments()
  const rawItems = typeof props.useWorkspaces === 'function'
    ? (props.useWorkspaces((s: any) => s?.items) as WorkspaceItem[])
    : []
  const rawArchived = typeof props.useWorkspaces === 'function'
    ? (props.useWorkspaces((s: any) => s?.archivedSessionIds) as string[])
    : []
  const sessions = typeof props.useSessions === 'function' ? (props.useSessions((s: any) => s) as any) : null
  const [creating, setCreating] = useState(false)
  const items = useMemo(() => (rawItems || []).filter((w) => w && typeof w.workspaceId === 'string'), [rawItems])
  const archived = useMemo(() => rawArchived || [], [rawArchived])

  const meta = LAUNCHER_BOARDS.find((entry) => entry.label === board)
  const prompts = (CONVERSATION_BOARDS as Record<string, { prompts: Array<{ label: string; prompt: string; icon: string }> }>)[board]?.prompts || []

  // 每个工作区名下最近的顶层会话（空白会话不算；子代理 / 旁路会话不算）
  const view = useMemo(() => {
    const byId = sessions?.byId || {}
    const archivedSet = new Set(archived)
    const rowsOf = (w: WorkspaceItem): SessionRow[] => (w.sessionIds || [])
      .map((id) => byId[id] as SessionRow | undefined)
      .filter((s): s is SessionRow => !!s && !s.blank && !s.parentId && !archivedSet.has(s.id))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    const workspaces = boardWorkspaces(board, items, store.assignments).map((w) => {
      const rows = rowsOf(w)
      return { w, rows, latest: rows[0] || null, count: (w.sessionIds || []).filter((id) => byId[id] && !byId[id].parentId).length }
    })
    // 「新会话」默认落在最近用过的工作区（名下有最近更新的会话），否则第一个
    const ranked = workspaces.slice().sort((a, b) => (b.latest?.updatedAt || 0) - (a.latest?.updatedAt || 0))
    return { workspaces, defaultWorkspace: ranked[0] || null, latest: ranked[0]?.latest || null }
  }, [board, items, archived, sessions, store.assignments])

  const start = (workspaceId: string | undefined, prompt?: string) => {
    const uw = service('uiWorkspace')
    if (!workspaceId || typeof uw?.startSession !== 'function') {
      openAssign()
      return
    }
    const options: Record<string, unknown> = {}
    if (BOARD_PRESET[board]) options.agentPreset = BOARD_PRESET[board]
    if (prompt !== undefined) {
      // 快捷开始：预填进输入框（不直接发），输入框里已有的草稿被它替换
      options.prompt = prompt
      options.whenDraftExists = 'replace'
    }
    try {
      uw.startSession(workspaceId, options)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页新建会话失败：', error)
    }
  }
  const openSession = (sessionId: string) => {
    try {
      service('uiWorkspace')?.openSession?.(sessionId)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页打开会话失败：', error)
    }
  }
  const openAssign = () => {
    try {
      service('layout')?.selectPanel?.(ASSIGN_PANEL_ID)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页打不开工作区归属面板：', error)
    }
  }
  // 空态里的「新建工作区」：fork-sidebar 把板块默认工作区的首建桥挂在这个全局名上（板块名同名的
  // 目录不在默认工作区根下就建一个、注册成工作区并归入本板块）。桥不在（侧栏包没起）就退回去归属。
  const createWorkspace = async () => {
    const create = (window as unknown as { __gaeaBoardCreateWorkspace?: (label: string) => Promise<string> }).__gaeaBoardCreateWorkspace
    if (typeof create !== 'function') {
      openAssign()
      return
    }
    setCreating(true)
    try {
      const workspaceId = await create(board)
      if (typeof workspaceId === 'string' && workspaceId) start(workspaceId)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页新建工作区失败：', error)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="gbm-root" data-gaea-board-home-panel="" data-board={board}>
      <style>{CSS}</style>
      <div className="gbm-page">
        <section className="gbm-hero" aria-labelledby="gbm-title">
          <p className="gbm-kicker">
            {meta ? <BoardGlyph path={meta.icon} size={15} /> : null}
            <span>板块</span>
          </p>
          <h1 id="gbm-title">{board}</h1>
          {meta ? <p>{meta.title}——{meta.copy}</p> : null}
          <div className="gbm-primary">
            <button
              type="button"
              className="gbm-new"
              data-gaea-board-home-new=""
              disabled={!view.defaultWorkspace}
              title={view.defaultWorkspace ? `在「${view.defaultWorkspace.w.title || view.defaultWorkspace.w.workspaceId}」新建会话` : '这个板块还没有归属的工作区'}
              onClick={() => start(view.defaultWorkspace?.w.workspaceId)}
            >
              <BoardGlyph path="M12 5v14|M5 12h14" size={15} />
              <span>新会话</span>
            </button>
            {view.latest ? (
              <button type="button" className="gbm-resume" onClick={() => openSession(view.latest!.id)} title={view.latest.displayTitle || view.latest.title || ''}>
                <span>继续「{view.latest.displayTitle || view.latest.title || '未命名会话'}」</span>
              </button>
            ) : null}
          </div>
          {prompts.length ? (
            <div className="gbm-quick-row" role="group" aria-label={`${board}快捷开始`}>
              {prompts.map((item) => (
                <button
                  type="button"
                  key={item.label}
                  className="gbm-quick"
                  data-gaea-board-home-quick=""
                  title={item.prompt}
                  disabled={!view.defaultWorkspace}
                  onClick={() => start(view.defaultWorkspace?.w.workspaceId, item.prompt)}
                >
                  <BoardGlyph path={item.icon} size={15} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="gbm-section" aria-label="工作区">
          <div className="gbm-section-head">
            <h2>工作区</h2>
            <span>{view.workspaces.length ? `${view.workspaces.length} 个` : '还没有'}</span>
          </div>
          {view.workspaces.length === 0 ? (
            <div className="gbm-empty">
              <span>「{board}」名下还没有工作区。把已有工作区归到这个板块，或者新建一个——它的会话就会列在这里和左列的工作区树里。</span>
              <div className="gbm-empty-actions">
                <button type="button" onClick={openAssign}>去归属</button>
                {board !== '聊天' ? (
                  <button type="button" data-gaea-board-home-create="" disabled={creating} onClick={() => { void createWorkspace() }}>
                    {creating ? '正在新建…' : `新建「${board}」工作区`}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
          {view.workspaces.map(({ w, rows, count }) => (
            <article className="gbm-ws" key={w.workspaceId} data-workspace={w.workspaceId}>
              <div className="gbm-ws-head">
                <div className="gbm-ws-copy" title={w.path}>
                  <strong>{w.title || w.workspaceId}</strong>
                  <span>{w.path || w.workspaceId}{count ? ` · ${count} 个会话` : ''}</span>
                </div>
                <button type="button" className="gbm-ws-start" onClick={() => start(w.workspaceId)}>
                  <BoardGlyph path="M12 5v14|M5 12h14" size={14} />
                  <span>新会话</span>
                </button>
              </div>
              {rows.length ? (
                <>
                  <div className="gbm-sessions">
                    {rows.slice(0, RECENT_LIMIT).map((s) => (
                      <button
                        type="button"
                        key={s.id}
                        className="gbm-session"
                        data-gaea-board-home-session=""
                        data-running={(s as any).running ? 'true' : 'false'}
                        onClick={() => openSession(s.id)}
                      >
                        <span className="gbm-session-title">{s.displayTitle || s.title || '未命名会话'}</span>
                        <time dateTime={s.updatedAt ? new Date(s.updatedAt).toISOString() : undefined}>{relativeTime(s.updatedAt || 0)}</time>
                      </button>
                    ))}
                  </div>
                  {rows.length > RECENT_LIMIT ? <p className="gbm-more">还有 {rows.length - RECENT_LIMIT} 个，在左列工作区树里</p> : null}
                </>
              ) : null}
            </article>
          ))}
        </section>

        <p className="gbm-foot">
          点板块只切到这一页，不会自动新建会话。左列的工作区树照旧可用，直接点一个会话就能接着做。
        </p>
      </div>
    </div>
  )
}
