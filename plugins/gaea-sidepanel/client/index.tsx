// gaea-sidepanel — 会话右栏扩展。
//
// 给右栏挂两种页签：「产物」（当前会话工作区的产出文件）与「插图」（当前作品的
// 图册），并按预设给会话头放一个入口（造价/方案 → 产物，文学 → 插图）。两种页签
// 同时登记在右栏引导页上（空栏时的入口胶囊），不靠会话头也找得到。
//
// 页签内容是共享视图（plugins/_shared/client/illustrations.tsx、artifacts.tsx），
// 造价库/方案库/文学库页签用的是同一份代码；数据面见各共享视图的文件头。
//
// 注册口径照 @deepseek-ai/dsh-client-ui-deliverables 的 changes-review：
//   ctx.sidebarRightTabs.register({ id, kind, title, guide? })            页签类型的静态面
//   ctx.slots.register({ name: 'sidebar.right.pane.tab', key: <id> }, Body) 正文，key=类型 id
import { useEffect, useMemo, useState } from 'react'
import { IconDeliverDocRegular, IconScreenshotOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { ArtifactsView, sessionFileAddress } from '../../_shared/client/artifacts'
import { IllustrationsView, shelfBooks } from '../../_shared/client/illustrations'

const ID = 'gaea-sidepanel'
export const ARTIFACTS_KIND = 'gaea-artifacts'
export const ILLUSTRATIONS_KIND = 'gaea-illustrations'
const ARTIFACTS_ID = `${ID}/artifacts`
const ILLUSTRATIONS_ID = `${ID}/illustrations`

// 预设 → 会话头入口打开的页签。不在表里的预设不出按钮（页签本身仍在引导页上）。
const PRESET_ENTRY: Record<string, { kind: string; label: string; hint: string }> = {
  cost: { kind: ARTIFACTS_KIND, label: '产物', hint: '在右栏查看本会话工作区的产物' },
  proposal: { kind: ARTIFACTS_KIND, label: '产物', hint: '在右栏查看本会话工作区的产物' },
  wenxue: { kind: ILLUSTRATIONS_KIND, label: '插图', hint: '在右栏查看当前作品的插图' },
}

interface ShelfBook {
  name: string
  path: string
}

let sideCtx: any = null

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

function ArtifactsTab(props: any) {
  const tabInfo = props && props.hooks && typeof props.hooks.tabInfo === 'function' ? props.hooks.tabInfo() : null
  const openPreview = (path: string) => {
    const sessionId = props?.sessionId
    if (!sessionId) return
    const address = sessionFileAddress(sessionId, path)
    try {
      // 页签自己的动作表：地址归属到本页签所在的那个会话（分叉会话也各归各的）。
      const openResource = tabInfo?.tab?.actions?.openResource
      if (typeof openResource === 'function') openResource(address)
      else sideCtx?.sidebarRight?.openResource(address)
    } catch (error) {
      console.warn('[gaea-sidepanel] open preview failed:', error)
    }
  }
  return <ArtifactsView sessionId={props?.sessionId} compact onPreview={openPreview} />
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
        {entry.kind === ILLUSTRATIONS_KIND ? <IconScreenshotOutlineRegular size={14} /> : <IconDeliverDocRegular size={14} />}
        <span>{entry.label}</span>
      </button>
    </>
  )
}

export function apply(ctx: any) {
  sideCtx = ctx
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: ARTIFACTS_ID,
    kind: ARTIFACTS_KIND,
    priority: 'extension',
    title: () => '产物',
    guide: [{
      id: 'artifacts', order: 64,
      title: () => '产物',
      description: () => '当前会话工作区的产出文件：预览、打开、定位',
      icon: IconDeliverDocRegular,
    }],
  }), 'gaea-sidepanel: artifacts type')
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: ILLUSTRATIONS_ID,
    kind: ILLUSTRATIONS_KIND,
    priority: 'extension',
    title: () => '插图',
    guide: [{
      id: 'illustrations', order: 65,
      title: () => '插图',
      description: () => '当前作品的图册：按章看图、挂接、上传与生成',
      icon: IconScreenshotOutlineRegular,
    }],
  }), 'gaea-sidepanel: illustrations type')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: ARTIFACTS_ID }, ArtifactsTab,
  ))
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
