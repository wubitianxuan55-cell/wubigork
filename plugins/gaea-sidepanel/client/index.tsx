// gaea-sidepanel — 会话右栏扩展。
//
// 给右栏挂「插图」页签（当前作品的图册），并按预设在文学会话头放插图入口。
// 产物不在 Gaea 自建列表：只使用 DSH 官方 present / changed-files / changes-review。
// 长期记忆不在这里安家——自建件 gaea-memory 自带「记忆库」面板并挂一级导轨
// （导轨条目登记在 scripts/fork-sidebar.mjs 的 RAIL 清单，id gaea-memory），不在这里挂
// （沿革：2026-12-15 撤下原星云 iframe 页签，社区件 prime 过渡后同日换成自建）。
//
// 插图是共享视图 plugins/_shared/client/illustrations.tsx。
//
// 注册口径照 @deepseek-ai/dsh-client-ui-deliverables 的 changes-review：
//   ctx.sidebarRightTabs.register({ id, kind, title, guide? })            页签类型的静态面
//   ctx.slots.register({ name: 'sidebar.right.pane.tab', key: <id> }, Body) 正文，key=类型 id
import { useEffect, useMemo, useState } from 'react'
import { IconScreenshotOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { IllustrationsView, shelfBooks } from '../../_shared/client/illustrations'

const ID = 'gaea-sidepanel'
export const ILLUSTRATIONS_KIND = 'gaea-illustrations'
const ILLUSTRATIONS_ID = `${ID}/illustrations`

// 预设 → 会话头入口打开的页签。不在表里的预设不出按钮（页签本身仍在引导页上）。
const PRESET_ENTRY: Record<string, { kind: string; label: string; hint: string }> = {
  wenxue: { kind: ILLUSTRATIONS_KIND, label: '插图', hint: '在右栏查看当前作品的插图' },
}

interface ShelfBook {
  name: string
  path: string
}

// 会话工作区目录（与文学库 useCurrentBook 同口径：投影值优先，回落 cwd）。
function useSessionCwd(sessionId: string | undefined, useSessions: any): string {
  const cwd = typeof useSessions === 'function'
    ? useSessions((state: any) => {
        const row = sessionId !== undefined && state && state.byId ? state.byId[sessionId] : undefined
        const value = row && row.projectionValues && row.projectionValues.workingDirectory
        return typeof value === 'string' && value ? value : (row && typeof row.cwd === 'string' ? row.cwd : '')
      })
    : ''
  return typeof cwd === 'string' ? cwd : ''
}

function useSessionPreset(sessionId: string | undefined, useSessions: any): string | undefined {
  return typeof useSessions === 'function'
    ? useSessions((state: any) => {
        const row = sessionId !== undefined && state && state.byId ? state.byId[sessionId] : undefined
        const values = row && row.projectionValues
        return values && typeof values.agentPreset === 'string' ? values.agentPreset : undefined
      })
    : undefined
}

function IllustrationsTab(props: any) {
  const sessionId = props?.sessionId
  const cwd = useSessionCwd(sessionId, props?.useSessions)
  const [books, setBooks] = useState<ShelfBook[]>([])
  const [picked, setPicked] = useState('')

  useEffect(() => {
    let alive = true
    shelfBooks().then((rows) => { if (alive) setBooks(rows) }).catch(() => { /* 文学旁车没起：下拉为空，如实显示「先选一本书」 */ })
    return () => { alive = false }
  }, [])

  // 会话工作区就是某本书的目录 → 默认认这本书；工作区是书库根或别的目录 → 留空让用户选。
  const autoBook = useMemo(() => {
    const norm = (value: string) => value.replace(/[\\/]+$/, '').toLowerCase()
    const last = cwd.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || ''
    const hit = books.find((row) => norm(row.path) === norm(cwd) || row.name === last)
    return hit ? hit.name : ''
  }, [books, cwd])

  return <IllustrationsView book={picked || autoBook} compact books={books} onBookChange={setPicked} />
}

const HEAD_CSS = `
.gsp-head { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.gsp-head:hover { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.gsp-head:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
`

function SidepanelHeaderButton({ sessionId, useSessions, openSideTab }: { sessionId?: string; useSessions?: any; openSideTab?: (sessionId: string, kind: string) => void }) {
  const preset = useSessionPreset(sessionId, useSessions)
  const entry = preset ? PRESET_ENTRY[preset] : undefined
  if (!entry || !sessionId || typeof openSideTab !== 'function') return null
  return (
    <>
      <style>{HEAD_CSS}</style>
      <button type="button" className="gsp-head" title={entry.hint} onClick={() => openSideTab(sessionId, entry.kind)}>
        <IconScreenshotOutlineRegular size={14} />
        <span>{entry.label}</span>
      </button>
    </>
  )
}

export function apply(ctx: any) {
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: ILLUSTRATIONS_ID,
    kind: ILLUSTRATIONS_KIND,
    priority: 'extension',
    title: () => '插图',
    guide: [{
      id: 'illustrations', order: 64,
      title: () => '插图',
      description: () => '当前作品的图册：按章看图、挂接、上传与生成',
      icon: IconScreenshotOutlineRegular,
    }],
  }), 'gaea-sidepanel: illustrations type')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: ILLUSTRATIONS_ID }, IllustrationsTab,
  ))
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register(
    {
      name: 'conversation.session.header.utilities', id: ID, order: 40,
      inject: () => ({ openSideTab: (sessionId: string, kind: string) => ctx.sidebarRight.openTabIn(sessionId, kind) }),
    },
    SidepanelHeaderButton,
  ))
}

export const inject = ['slots', 'sidebarRight', 'sidebarRightTabs']
