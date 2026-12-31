// gaea-sidebar 悬浮导轨 + 板块行为层（客户端半边）。
//
// 2027-01-01 用户令「左侧面板改成官方插件，导轨变成单独的悬浮导航条，同时保留工作空间的筛选」：
// 此前整条左列是 scripts/fork-sidebar.mjs 对官方 @deepseek-ai/dsh-client-ui-sidebar 压缩包做
// 字符串手术得来的 fork（基座每升一次都要重新找锚点）。现在左列交还官方 ui-sidebar——品牌行
//（Gaea 标 + 名字走 sidebar.brand.* 槽）、新会话、面板清单、工作区树、底部设置全是官方件；
// 本包只留三样，全走上游正式扩展点、不碰官方包一个字节：
//   ① 悬浮导轨 —— 登记进上游布局的壳层槽 shell.overlay（「frame-wide floating layer… the
//      additive seat for a frame-wide surface of your own」），固定在视口左缘、独立于左列的
//      展开 / 收起；默认隐藏、鼠标到左缘弹入（2026-12-31 用户令）。
//   ② 板块标签 —— 新会话行的 hoc 槽 sidebar.session.action：官方新会话钮旁边标出当前板块
//      （新会话按板块预设建档，得看得出在哪个板块）。本体在 chip.tsx。
//   ③ 板块行为（本文件）—— 工作空间树按归属过滤（CSS 规则层，认官方树的 data-row-key）、
//      归属自动归入、板块上下文跟随活动面板、全幅视图进场折左列、文学板块「添加工作区」= 新建书。
// 新会话按板块预设建档在 policy.ts（uiWorkspace.startSession 一处收口）。
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { IconPanelLeftOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { boardAssignments, commitBoardAssignments, useBoardAssignments } from '../../_shared/client/boardAssignments.ts'
import {
  BOARD_HOME_IDS, BOARD_META, BOARD_OPEN_EVENT, DSH, GLYPHS, PANEL_BOARD_MAP, RAIL, WORKSPACE_TITLE_MAP,
  getBoard, setBoard, subscribeBoard,
} from './boards.ts'
import { Glyph } from './glyph.tsx'
import { createBoardWorkspace, createBookWorkspace, notifyError, service } from './policy.ts'

const FRAME = '[class*="_frame"]'
const FRAME_COLLAPSED = '[class*="_frame"][data-sidebar-collapsed]'
const SIDEBAR_COLUMN = '[class*="_sidebarCol"]'

// 官方面板清单里不列的 Gaea 面板：入口在悬浮导轨上，列里再列一遍是重复（2026-12-27 用户令的
// 口径不变）。官方侧栏没有「默认不钉」的口子（钉选表在它内存里、不持久），登记了就进清单；
// 这里按行上我们自己登记的可访问名 + 面板行专有的 aria-describedby 把它们从清单里摘掉。
// 选择器锚在「nav 的直接子 div 的直接子钮」上：上游改了行结构最坏是这几行重新露出来，不会多藏。
const RAIL_ONLY_PANELS = ['Gaea 首页', '文学', '绘梦', '众神殿', '模型中心', '工具箱', '记忆库', '工作区归属']

const CSS = `
[data-gaea-rail-dock]{position:absolute;inset:0;pointer-events:none;}
[data-gaea-rail-home]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}
@media (hover:hover) and (pointer:fine){[data-gaea-rail-home]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-layer-1))!important;transform:translateY(-1px);}}
[data-gaea-rail-home]:active{transform:scale(.94);}
[data-gaea-rail-item]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),color 200ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}
[data-gaea-rail-item] svg{display:block;transition:transform 320ms cubic-bezier(.22,.78,.22,1),opacity 220ms cubic-bezier(.22,.78,.22,1);}
@media (hover:hover) and (pointer:fine){[data-gaea-rail-item]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5.5%,transparent)!important;color:var(--dsw-alias-label-primary)!important;}[data-gaea-rail-item]:hover svg{transform:translateY(-1px) scale(1.045);}}
[data-gaea-rail-item]:active{transform:scale(.94);}
[data-gaea-rail-item]:focus-visible,[data-gaea-rail-home]:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;}
[data-gaea-rail-item][data-gaea-rail-active=true]{color:var(--dsw-alias-label-primary)!important;}
@media (hover:hover) and (pointer:fine){[data-gaea-rail-item][data-gaea-rail-active=true]:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,var(--dsw-alias-bg-layer-1))!important;}}
[data-gaea-rail-item][data-gaea-rail-active=true] svg{transform:scale(1.035);}
[data-gaea-rail-divider]{height:1px;width:24px;background:linear-gradient(90deg,transparent,var(--dsw-alias-border-l2) 24%,var(--dsw-alias-border-l2) 76%,transparent);margin:6px 0;flex:none;}
@media (prefers-reduced-motion:reduce){[data-gaea-rail-home],[data-gaea-rail-item],[data-gaea-rail-item] svg{transition:none!important;}}
/* 左缘触发带：9% 墨色渐变，防导轨隐藏后完全无迹可寻 */
[data-gaea-rail-hover]{position:absolute;left:0;bottom:0;width:10px;background:linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent),transparent 75%);}
/* 悬停弹入：显示侧 0 延时；收回走导轨自己的 300ms transition-delay（防鼠标斜向移动误收） */
[data-gaea-rail-dock]:hover [data-gaea-rail]{transform:translateX(0)!important;transition:transform 190ms cubic-bezier(.22,.78,.22,1) 0ms;}
/* 手机档（视口 <768，与上游抽屉断点同线）：板块切换由 gaea-desktop 的底部板块栏承担 */
@media (max-width:767px){[data-gaea-rail-dock]{display:none!important;}}
${RAIL_ONLY_PANELS.map((label) => `[class*="_frame"] nav > div:has(> button[aria-describedby][aria-label="${label}"]){display:none!important;}`).join('\n')}
/* 固定工作区的板块（聊天）：列里不提供「添加工作区」——新加的工作区不会归进固定板块，列里看不见 */
html[data-gaea-fixed-board] [data-sidebar-workspace-header] button[aria-label="添加工作区"]{display:none!important;}
/* 全幅对话视图（造价数据库 / 方案库 / 文学库）在场时收掉对话区的输入席 */
html:is([data-gaea-cost-view=active],[data-gaea-proposal-view=active],[data-gaea-wenxue-view=active]) [data-conversation-content] [data-composer-seat]{display:none!important;}
`

/** 当前板块（外部状态，跨包经 window 全局 + 事件同步） */
export function useBoard(): string {
  return useSyncExternalStore(subscribeBoard, getBoard, getBoard)
}

/** 左列是否收起：认上游布局框的 data-sidebar-collapsed（壳 / 浏览器两模式同一标记） */
function useSidebarCollapsed(): boolean {
  const [collapsed, setCollapsed] = useState(() => !!document.querySelector(FRAME_COLLAPSED))
  useEffect(() => {
    const frame = document.querySelector(FRAME)
    const apply = () => setCollapsed(!!document.querySelector(FRAME_COLLAPSED))
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(frame || document.body, { attributes: true, subtree: !frame, attributeFilter: ['data-sidebar-collapsed'] })
    return () => observer.disconnect()
  }, [])
  return collapsed
}

function RailButton({ itemKey, label, active, onClick, children }: { itemKey: string; label: string; active: boolean; onClick: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-gaea-rail-item={itemKey}
      data-gaea-rail-active={active ? 'true' : 'false'}
      onClick={onClick}
      style={{
        width: 42, height: 42, margin: '2px auto', display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 13, border: 'none',
        background: active
          ? 'color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,var(--dsw-alias-bg-layer-1))'
          : 'transparent',
        color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
        cursor: 'pointer', flexShrink: 0, position: 'relative',
        boxShadow: active
          ? 'inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 24%,var(--dsw-alias-border-l2)),0 10px 20px -18px color-mix(in srgb,var(--dsw-alias-state-business-primary) 70%,transparent)'
          : 'none',
      }}
    >
      {children}
      {active ? (
        <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 10, bottom: 10, width: 2, borderRadius: 4, background: 'var(--dsw-alias-state-business-primary)', boxShadow: '0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent)' }} />
      ) : null}
    </button>
  )
}

const normalizePath = (value: string): string => {
  let p = String(value || '').replace(/\\/g, '/').toLowerCase()
  while (p.endsWith('/')) p = p.slice(0, -1)
  return p
}
const dirName = (path: unknown): string | null => String(path || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || null

// 下一帧执行。rAF 在不绘制的页面里不跑（后台标签页、被遮挡的窗口——2027-01-01 活体验收时
// 内置浏览器窗格就是这态：visibility 是 visible、rAF 一次不跑，DOM 里后到的行等不到重算），
// 所以并排挂一个短定时器：谁先到谁执行，另一条作废。回取消函数。
function scheduleFrame(run: () => void): () => void {
  let done = false
  const go = () => { if (done) return; done = true; run() }
  const frame = requestAnimationFrame(go)
  const timer = setTimeout(go, 200)
  return () => { done = true; cancelAnimationFrame(frame); clearTimeout(timer) }
}

// ── 文学：新建书弹框 ─────────────────────────────────────────────────────
// 文学板块「添加工作区」与书架「新建书籍」= 新建书：强制建在 C:\AI\tuwen 下（M4.2 用户拍板，
// 方便管理）。两步：①旁车建书骨架 + 落盘书籍信息.md（宿主侧 mkdir/写盘——web 端无原生能力，
// /gaea/wapi/book/create）；②createBookWorkspace 注册工作区，再带 wenxue 板块预设打开
//（新书工作区里直接起 wenxue 空白会话，不带预设会落一个默认档会话进书工作区）。
// 成人等级决定三件事：书籍信息的分级口径与恒守线行、无限制档的执行契约节、隐私遮罩是否武装。
const NEWBOOK_HINTS: Record<string, string> = {
  '全年龄': '无成人内容；亲密与暴力不直接呈现。',
  '轻度（暗示级）': '亲密与暴力以暗示、淡出处理，无直接描写。',
  '成人（限制级）': '可直接描写成人内容与暴力，以叙事必要为度。',
  '深度成人（无限制）': '零限制档：题材零限制正面直写；本书武装失焦遮罩，会话注入执行契约。',
}

function openWxNewbookDialog(ctx: any, openWorkspace: (id: string, preset: string) => void): void {
  if (document.getElementById('gaea-wx-newbook')) return
  // 原生 <dialog>+showModal（2026-12-31 审计）：手搓 div 遮罩没有对话框语义，showModal 全自带；
  // Esc 走 cancel 事件，点背景走 click target===ov
  const ov = document.createElement('dialog')
  ov.id = 'gaea-wx-newbook'
  ov.setAttribute('aria-label', '新建书')
  ov.style.cssText = 'max-width:none;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:16px;width:380px;font-size:13px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)'
  // 弹框文案里的路径在普通字符串里写两个反斜杠（运行时一个）；写单个会被 \A/\t 吃成「C:AI uwen」
  ov.innerHTML = '<div style="margin-bottom:8px;font-weight:600">新书名（将建在 C:\\AI\\tuwen 下）</div>'
    + '<label for="gaea-wx-newbook-name" style="display:block;margin-top:6px;font-size:12px;color:var(--dsw-alias-label-secondary)">书名</label>'
    + '<input id="gaea-wx-newbook-name" placeholder="如 孺子帝" style="width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:13px;color:inherit;background:transparent"/>'
    + '<div style="margin-top:10px;display:flex;align-items:center;gap:8px">'
    + '<label for="gaea-wx-newbook-level" style="flex:none;font-size:12px;color:var(--dsw-alias-label-secondary)">成人等级</label>'
    + '<select id="gaea-wx-newbook-level" style="flex:1;min-width:0;padding:5px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent">'
    + '<option>全年龄</option><option>轻度（暗示级）</option><option>成人（限制级）</option><option>深度成人（无限制）</option>'
    + '</select></div>'
    + '<div id="gaea-wx-newbook-hint" style="margin-top:6px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))"></div>'
    + '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary)">更多设定（可留空）</summary>'
    + '<input id="gaea-wx-newbook-genre" aria-label="题材" placeholder="题材，如 都市异闻" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/>'
    + '<input id="gaea-wx-newbook-words" aria-label="目标字数" placeholder="目标字数，如 80 万" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/>'
    + '<textarea id="gaea-wx-newbook-intro" rows="3" aria-label="一句话简介" placeholder="一句话简介" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent;resize:vertical;font-family:inherit"></textarea>'
    + '</details>'
    + '<div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end">'
    + '<button id="gaea-wx-newbook-cancel" style="padding:4px 12px;border-radius:6px">取消</button>'
    + '<button id="gaea-wx-newbook-ok" style="padding:4px 12px;border-radius:6px">创建</button></div>'
  document.body.appendChild(ov)
  const bk = document.createElement('style')
  bk.id = 'gaea-wx-newbook-backdrop'
  bk.textContent = '#gaea-wx-newbook::backdrop{background:var(--dsw-alias-bg-mask-1)}'
  document.head.appendChild(bk)
  if (typeof ov.showModal === 'function') ov.showModal()
  else ov.setAttribute('open', '')
  const inp = document.getElementById('gaea-wx-newbook-name') as HTMLInputElement | null
  const level = document.getElementById('gaea-wx-newbook-level') as HTMLSelectElement | null
  const hint = document.getElementById('gaea-wx-newbook-hint')
  const showHint = () => {
    if (hint) hint.textContent = NEWBOOK_HINTS[(level && level.value) || ''] || ''
    if (hint) hint.style.color = ''
  }
  showHint()
  if (level) level.onchange = showHint
  // 空书名报错后，重新输入即撤红（2026-12-31 审计 #4）
  if (inp) inp.addEventListener('input', () => { inp.removeAttribute('aria-invalid'); showHint() })
  if (inp) inp.focus()
  const close = () => {
    const node = document.getElementById('gaea-wx-newbook')
    if (node) { try { if ((node as HTMLDialogElement).open) (node as HTMLDialogElement).close() } catch { /* 不是对话框形态 */ } node.remove() }
    const backdrop = document.getElementById('gaea-wx-newbook-backdrop')
    if (backdrop) backdrop.remove()
  }
  // 原生 dialog 自己接 Esc（cancel 事件）：拦下转 close（节点与 backdrop 样式一并摘）
  ov.addEventListener('cancel', (ev) => { ev.preventDefault(); close() })
  const cancel = document.getElementById('gaea-wx-newbook-cancel')
  if (cancel) cancel.onclick = close
  ov.addEventListener('click', (ev) => { if (ev.target === ov) close() })
  const create = (clean: string, fields: Record<string, string>) => {
    Promise.resolve(fetch('/gaea/wapi/book/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: clean, ...fields }) }))
      .then(async (response) => {
        const doc = await response.json().catch(() => ({ ok: false, error: 'HTTP ' + response.status }))
        if (!doc.ok) throw new Error(doc.error || ('HTTP ' + response.status))
        return createBookWorkspace(ctx, clean)
      })
      .then(async (wid) => {
        await new Promise((resolve) => setTimeout(resolve, 300))
        void commitBoardAssignments({ assign: { [wid]: ['文学'] }, settle: [wid] })
        openWorkspace(wid, 'wenxue')
      })
      .catch((error: unknown) => { console.warn('[gaea-sidebar] 新建书失败', error); notifyError(ctx, '新建书失败', error && (error as Error).message || error) })
  }
  const ok = document.getElementById('gaea-wx-newbook-ok')
  if (ok) {
    ok.onclick = () => {
      const name = inp ? inp.value : ''
      const clean = name.replace(/[\\/:*?"<>|]/g, '_').trim()
      if (!clean) {
        if (hint) { hint.textContent = '请输入书名'; hint.style.color = 'var(--dsw-alias-state-error-primary)' }
        if (inp) { inp.setAttribute('aria-invalid', 'true'); inp.focus() }
        return
      }
      const genre = document.getElementById('gaea-wx-newbook-genre') as HTMLInputElement | null
      const words = document.getElementById('gaea-wx-newbook-words') as HTMLInputElement | null
      const intro = document.getElementById('gaea-wx-newbook-intro') as HTMLTextAreaElement | null
      const fields = {
        adultLevel: (level && level.value) || '全年龄',
        genre: genre ? genre.value.trim() : '',
        targetWords: words ? words.value.trim() : '',
        intro: intro ? intro.value.trim() : '',
      }
      close()
      create(clean, fields)
    }
  }
  if (inp) inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ok) ok.onclick() })
}

/**
 * 悬浮导轨（shell.overlay 条目 gaea-rail）+ 板块行为层的挂载点。标准运行时属性
 *（useWorkspaces / useSessions / usePanelInfo）由槽系统注入；冒烟台没有时退回空快照。
 */
export function RailDock(props: any) {
  const ctx = props.ctx
  const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : () => ({ items: [] })
  const useSessions = typeof props.useSessions === 'function' ? props.useSessions : () => ({ ids: [], byId: {} })
  const usePanelInfo = typeof props.usePanelInfo === 'function' ? props.usePanelInfo : () => ''
  const workspaceSnapshot = useWorkspaces((state: any) => state) || { items: [] }
  const sessionSnapshot = useSessions((state: any) => state) || { ids: [], byId: {} }
  const activePanelId: string = usePanelInfo((info: any) => (info && info.activePanelId) || '') || ''
  const board = useBoard()
  const boardMeta = BOARD_META[board] || { label: board, mode: 'panel' as const, icon: GLYPHS.folder }
  const boardMode = boardMeta.mode || 'panel'
  const store = useBoardAssignments()
  const assignments = store.assignments
  // 第一次同步做完之前不做任何自动归入（见 _shared/client/boardAssignments.ts 文件头 synced 一段）
  const assignReady = boardAssignments().synced()
  const collapsed = useSidebarCollapsed()

  const selectPanel = (id: string) => {
    try {
      const layout = service(ctx, 'layout')
      if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(id)
    } catch (error) {
      console.warn('[gaea-sidebar] selectPanel 失败：' + id, error)
    }
  }
  const toggleSidebar = () => {
    try {
      const layout = service(ctx, 'layout')
      if (layout && typeof layout.toggleSidebar === 'function') layout.toggleSidebar()
    } catch (error) {
      console.warn('[gaea-sidebar] toggleSidebar 失败', error)
    }
  }
  const collapsedRef = useRef(collapsed)
  const toggleSidebarRef = useRef(toggleSidebar)
  collapsedRef.current = collapsed
  toggleSidebarRef.current = toggleSidebar

  // 全幅对话视图（造价数据库 / 方案库 / 文学库 / 上下文 / 编队）一进场就把左列折起来；
  // 同一视图下用户手动重新展开不被打扰。顺带给 html 打 data-gaea-*-view 标记（样式据此收输入席）。
  useEffect(() => {
    let lastViewKey = ''
    let pending: (() => void) | null = null
    const mark = (attr: string, on: boolean) => {
      if (on) document.documentElement.setAttribute(attr, 'active')
      else document.documentElement.removeAttribute(attr)
    }
    const check = () => {
      if (pending) return
      pending = scheduleFrame(() => {
        pending = null
        const labels = Array.from(document.querySelectorAll('[role="tab"][aria-selected="true"]'))
          .filter((el) => { const rect = el.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 })
          .map((el) => String(el.textContent || '').replace(/\s+/g, ''))
        const on = (name: string) => labels.some((label) => label.startsWith(name))
        mark('data-gaea-cost-view', on('造价数据库'))
        mark('data-gaea-proposal-view', on('方案库'))
        mark('data-gaea-wenxue-view', on('文学库'))
        const selected = labels.find((label) => ['上下文', '编队', '造价数据库', '方案库', '文学库'].some((name) => label.startsWith(name))) || ''
        if (!selected) { lastViewKey = ''; return }
        const session = document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') || ''
        const key = session + '::' + selected
        if (key === lastViewKey) return
        lastViewKey = key
        if (!collapsedRef.current) toggleSidebarRef.current()
      })
    }
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected'] })
    return () => {
      observer.disconnect()
      if (pending) pending()
      for (const attr of ['data-gaea-cost-view', 'data-gaea-proposal-view', 'data-gaea-wenxue-view']) document.documentElement.removeAttribute(attr)
    }
  }, [])

  const wsSnapRef = useRef<any>(workspaceSnapshot)
  wsSnapRef.current = workspaceSnapshot
  const items: any[] = workspaceSnapshot.items || []
  const currentSession = (sessionSnapshot.ids || []).map((id: string) => sessionSnapshot.byId?.[id]).find((s: any) => s && s.retainedBy?.mainView)
  const currentWorkspace = currentSession?.cwd
    ? items.find((w: any) => { const root = normalizePath(w.path); const cwd = normalizePath(currentSession.cwd); return cwd === root || cwd.startsWith(root + '/') })
    : undefined

  // 板块首页（gaea-desktop client/boardHome.tsx）空态里的「新建工作区」：建板块默认工作区并归入本板块。
  // 板块首页在别的包里，经这个全局名调进来（跨包契约，名字与 fork 时代相同）。
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__gaeaBoardCreateWorkspace = async (label: string) => {
      const wid = await createBoardWorkspace(ctx, label)
      if (wid) void commitBoardAssignments({ assign: { [wid]: [label] }, settle: [wid] })
      return wid
    }
    return () => { delete w.__gaeaBoardCreateWorkspace }
  }, [ctx])

  const openBoardRef = useRef<(entry: { id: string; label: string }) => void>(() => {})
  // 点板块 = 切板块 + 开它的首页，仅此而已（2026-12-28 用户令）：不开工作区、不建会话、
  // 不动左列的展开 / 收起。会话型的 聊天 / 编程 / 造价 / 方案 开板块首页，文学 / 众神殿
  // 自带的面板就是首页，入口面板型只开面板。板块状态里带的名下第一个工作区只是给
  // gaea-wenxue 的「当前书」兜底用的（没有会话时才读它）。
  openBoardRef.current = (entry) => {
    const mode = (BOARD_META[entry.label] || {}).mode || 'panel'
    if (mode !== 'workspace') { selectPanel(entry.id); return }
    const first = (wsSnapRef.current.items || []).find((w: any) => (boardAssignments().read().assignments[w.workspaceId] || []).includes(entry.label))
    setBoard(entry.label, first ? dirName(first.path) : null, first ? first.workspaceId : null)
    selectPanel(BOARD_HOME_IDS.has(entry.id) ? 'gaea-board-home' : entry.id)
  }

  const openWxNewbookDialogRef = useRef(() => {})
  // gaea-open-board 事件由 gaea-desktop 板块首页 / 手机底栏 / 壳桥派发；文学新建书的两个入口
  //（主区书架的「新建书籍」钮在宿主主区，左列的「添加工作区」在官方树头部）挂 document 捕获。
  useEffect(() => {
    const onOpen = (event: Event) => {
      const label = (event as CustomEvent).detail?.label
      const target = RAIL.find((b) => b.label === label)
      if (target) { openBoardRef.current(target); return }
      const tool = DSH.find((p) => p.label === label)
      if (tool) selectPanel(tool.id)
    }
    const onNewbookClick = (event: Event) => {
      const target = event.target as Element | null
      const button = target && target.closest ? target.closest('[data-gaea-newbook]') : null
      if (!button) return
      event.preventDefault()
      event.stopPropagation()
      openWxNewbookDialogRef.current()
    }
    const onAddWorkspaceClick = (event: Event) => {
      const target = event.target as Element | null
      const button = target && target.closest ? target.closest('button[aria-label="添加工作区"]') : null
      // 只接管左列里（官方工作空间树头部）的那一枚、且只在文学板块；对话起始页工作区选择器里的同名项走官方流程
      if (!button || getBoard() !== '文学' || !button.closest(SIDEBAR_COLUMN)) return
      event.preventDefault()
      event.stopPropagation()
      openWxNewbookDialogRef.current()
    }
    window.addEventListener(BOARD_OPEN_EVENT, onOpen)
    document.addEventListener('click', onNewbookClick, true)
    document.addEventListener('click', onAddWorkspaceClick, true)
    return () => {
      window.removeEventListener(BOARD_OPEN_EVENT, onOpen)
      document.removeEventListener('click', onNewbookClick, true)
      document.removeEventListener('click', onAddWorkspaceClick, true)
    }
  }, [ctx])
  openWxNewbookDialogRef.current = () => {
    openWxNewbookDialog(ctx, (wid, preset) => {
      const uiWorkspace = service(ctx, 'uiWorkspace')
      void uiWorkspace.openWorkspace(wid, undefined, { agentPreset: preset })
    })
  }

  // 板块上下文跟随面板切换（2026-12-31 用户报「更多里切板块，工作空间没跟着切」）：
  // 官方面板清单 / 更多菜单走上游 selectPanel，不经过导轨的 openBoard。活动面板变到已知
  // 板块面板时反推板块并写回（工作区型带名下第一个工作区的目录名，与 openBoard 同口径）。
  useEffect(() => {
    const label = PANEL_BOARD_MAP[activePanelId]
    if (!label || label === getBoard()) return
    const meta = BOARD_META[label] || {}
    if ((meta.mode || 'panel') !== 'workspace') { setBoard(label, null, null); return }
    const first = (wsSnapRef.current.items || []).find((w: any) => (boardAssignments().read().assignments[w.workspaceId] || []).includes(label))
    setBoard(label, first ? dirName(first.path) : null, first ? first.workspaceId : null)
  }, [activePanelId])

  // 固定工作区的板块：给 html 打标，样式据此收掉左列的「添加工作区」
  useEffect(() => {
    if (boardMeta.fixedWorkspace) document.documentElement.setAttribute('data-gaea-fixed-board', '')
    else document.documentElement.removeAttribute('data-gaea-fixed-board')
    return () => document.documentElement.removeAttribute('data-gaea-fixed-board')
  }, [boardMeta.fixedWorkspace, board])

  // 进入板块时侧栏若被收起（上游对全幅面板自动收起）就展开一次——每个板块的左列都要可见；
  // 同板块内用户手动收起不打扰（板块没变早退）。
  const boardExpandedRef = useRef('')
  useEffect(() => {
    if (boardExpandedRef.current === board) return
    boardExpandedRef.current = board
    if (collapsed) toggleSidebarRef.current()
  }, [board, collapsed])

  // ── 归属自动归入（读表 → 决定写什么的三处，都等共享模块跟宿主对过第一次）──
  const knownWorkspaceIds = useRef<Set<string> | null>(null)
  const assignmentsSeeded = useRef(false)
  // 名字恰好是板块名的默认工作区按名字归入；这一刻在册的工作区全部记成已定
  //（此后自动归入只对此后新出现的工作区生效）。
  useLayoutEffect(() => {
    if (assignmentsSeeded.current) return
    if (!assignReady) return
    if (!items.length) return
    assignmentsSeeded.current = true
    const snapshot = boardAssignments().read()
    const additions: Record<string, string[]> = {}
    for (const w of items) {
      const owner = WORKSPACE_TITLE_MAP[w.title]
      if (owner && !((snapshot.assignments[w.workspaceId] || []).length) && !snapshot.settled[w.workspaceId]) additions[w.workspaceId] = [owner]
    }
    void commitBoardAssignments({ assign: additions, settle: items.map((w) => w.workspaceId) })
  }, [items, assignReady])
  // 列表里新出现的工作区：归入当时所在的板块，并记成已定
  useLayoutEffect(() => {
    if (!assignReady) return
    const ids = new Set(items.map((w) => w.workspaceId))
    if (knownWorkspaceIds.current === null) { knownWorkspaceIds.current = ids; return }
    const snapshot = boardAssignments().read()
    const additions: Record<string, string[]> = {}
    const settle: string[] = []
    for (const id of ids) {
      if (!knownWorkspaceIds.current.has(id) && boardMode === 'workspace' && !boardMeta.fixedWorkspace && !((snapshot.assignments[id] || []).length) && !snapshot.settled[id]) {
        additions[id] = [board]
        settle.push(id)
      }
    }
    knownWorkspaceIds.current = ids
    void commitBoardAssignments({ assign: additions, settle })
  }, [items, board, boardMode, assignReady])
  // 正在用的工作区没归属、也没定过：归入当前板块
  useLayoutEffect(() => {
    if (!assignReady) return
    if (boardMode !== 'workspace' || boardMeta.fixedWorkspace || !currentWorkspace) return
    const snapshot = boardAssignments().read()
    const wid = currentWorkspace.workspaceId
    if ((snapshot.assignments[wid] || []).length) return
    if (snapshot.settled[wid]) return
    void commitBoardAssignments({ assign: { [wid]: [board] }, settle: [wid] })
  }, [board, boardMode, currentWorkspace?.workspaceId, assignReady])

  // ── 工作空间树列过滤器 ──CSS 规则表（不是逐行改 style——那要在渲染后跑，官方树重绘
  // 也会冲掉内联隐藏）。规则按 data-row-key 生成进常驻 <style>：行一挂载就被既有规则盖住，
  // 展开「其余会话」不闪其它板块或隐私行。三类行都按所属工作区判定：
  //   workspace:<wid> / session:<sid> / overflow:<wid>（「展开其余 N 个会话」按钮，键就是
  //   所属工作区 id）。①隐私：书架隐藏清单里的书，其工作区行 + 会话行 + 展开钮任何板块都摘
  //（清单读 window.__gaeaWenxuePrivacy.hiddenList——gaea-wenxue 暴露，同源同键）；
  //   ②板块：工作区型板块只列归入当前板块的工作区；文学另纳入 tuwen 根 / 名为「文学」的书库
  //   工作区；面板型板块不限制。归属表变了规则要重算：按内容键触发，共享模块每次同步
  //   都回一个新对象，直接拿对象当依赖会每帧重算。
  const assignmentsKey = JSON.stringify(assignments)
  const allowedWorkspaceKey = items.filter((w) => (assignments[w.workspaceId] || []).includes(board)).map((w) => 'workspace:' + w.workspaceId).sort().join('|')
  const allowedSessionKey = items.filter((w) => (assignments[w.workspaceId] || []).includes(board)).flatMap((w) => w.sessionIds || []).map((id: string) => 'session:' + id).sort().join('|')
  useEffect(() => {
    const styleEl = document.createElement('style')
    styleEl.setAttribute('data-gaea-tree-filter', '')
    document.head.appendChild(styleEl)
    const known = new Map<string, boolean>()
    const applyTreeFilter = () => {
      const privacy = (window as unknown as { __gaeaWenxuePrivacy?: { hiddenList?: () => string[] } }).__gaeaWenxuePrivacy
      const hiddenList = (privacy && privacy.hiddenList ? privacy.hiddenList() : null) || []
      const currentBoard = board
      const wenxueBoard = currentBoard === '文学'
      const boardRestricted = ((BOARD_META[currentBoard] || {}).mode || 'panel') === 'workspace'
      const snapshot = (wsSnapRef.current && wsSnapRef.current.items) || []
      const hiddenWids = new Set<string>()
      const lit = new Set<string>()
      const boardAllowedWids = new Set<string>()
      for (const w of snapshot) {
        const wid = String(w.workspaceId)
        const title = String(w.title || '').trim()
        if (hiddenList.includes(title)) hiddenWids.add(wid)
        if (wenxueBoard) {
          const np = normalizePath(w.path)
          if (np === 'c:/ai/tuwen' || np.startsWith('c:/ai/tuwen/') || title === '文学' || (assignments[w.workspaceId] || []).includes('文学')) lit.add(wid)
        }
        if ((assignments[w.workspaceId] || []).includes(currentBoard) || lit.has(wid)) boardAllowedWids.add(wid)
      }
      const selected = document.querySelector('[data-row-key^="session:"][aria-selected="true"]')
      let activeWid = ''
      let walker: Element | null = selected
      while (walker && walker.getAttribute) {
        const k = walker.getAttribute('data-row-key')
        if (k && k.indexOf('workspace:') === 0) { activeWid = k.slice(10); break }
        walker = walker.parentElement
      }
      const rows = document.querySelectorAll('[data-row-key^="workspace:"],[data-row-key^="session:"],[data-row-key^="overflow:"]')
      let curWid = ''
      let curHide = false
      rows.forEach((row) => {
        const key = row.getAttribute('data-row-key') || ''
        if (key.indexOf('workspace:') === 0) {
          curWid = key.slice(10)
          curHide = hiddenWids.has(curWid) || (wenxueBoard && curWid !== activeWid && !lit.has(curWid))
          if (curWid === activeWid) curHide = false
        }
        const rowWid = key.indexOf('workspace:') === 0 ? key.slice(10) : key.indexOf('overflow:') === 0 ? key.slice(9) : curWid
        const boardHide = boardRestricted && !boardAllowedWids.has(rowWid)
        known.set(key, curHide || boardHide)
      })
      let css = ''
      known.forEach((hide, key) => { if (hide) css += '[data-row-key="' + key + '"]{display:none!important}' })
      styleEl.textContent = css
    }
    let pending: (() => void) | null = null
    const schedule = () => {
      if (pending) pending()
      pending = scheduleFrame(() => { pending = null; applyTreeFilter() })
    }
    applyTreeFilter()
    const observer = new MutationObserver(schedule)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-row-key', 'aria-selected'] })
    window.addEventListener('gaea.wenxue.privacy', schedule)
    window.addEventListener('focus', schedule)
    return () => {
      observer.disconnect()
      window.removeEventListener('gaea.wenxue.privacy', schedule)
      window.removeEventListener('focus', schedule)
      if (pending) pending()
      styleEl.remove()
    }
  }, [board, assignmentsKey, allowedWorkspaceKey, allowedSessionKey])

  const home = activePanelId === 'gaea-home'
  const top = 'var(--dsh-frame-top-clearance, 0px)'
  return (
    <div data-gaea-rail-dock="" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <style>{CSS}</style>
      <div data-gaea-rail-hover="" aria-hidden="true" style={{ position: 'absolute', left: 0, top, bottom: 0, width: 10, pointerEvents: 'auto' }} />
      <div
        data-gaea-rail=""
        style={{
          position: 'absolute', left: 0, top, bottom: 0, width: 56, pointerEvents: 'auto',
          display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '9px 0 10px', gap: 2,
          overflowY: 'auto', boxSizing: 'border-box', flexShrink: 0,
          borderRight: '1px solid var(--dsw-alias-border-l2)',
          transform: 'translateX(-103%)',
          transition: 'transform 220ms cubic-bezier(.22,.78,.22,1) 300ms',
          background: 'linear-gradient(180deg,var(--dsw-alias-bg-layer-2),var(--dsw-alias-bg-base))',
          boxShadow: 'inset -1px 0 0 var(--dsw-alias-border-l2),14px 0 30px -22px color-mix(in srgb,var(--dsw-alias-label-primary) 55%,transparent)',
        }}
      >
        {collapsed ? (
          <RailButton itemKey="sidebar-expand" label="展开侧边栏" active={false} onClick={toggleSidebar}>
            <IconPanelLeftOutlineRegular size={19} />
          </RailButton>
        ) : null}
        <button
          type="button"
          data-gaea-rail-home=""
          title="Gaea 首页"
          aria-label="Gaea 首页"
          aria-current={home ? 'page' : undefined}
          data-gaea-rail-active={home ? 'true' : 'false'}
          onClick={() => selectPanel('gaea-home')}
          style={{
            width: 42, height: 42, margin: '0 auto 6px', display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: 'none', borderRadius: 14, cursor: 'pointer', flexShrink: 0, color: 'var(--dsw-alias-label-primary)',
            background: home
              ? 'color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,var(--dsw-alias-bg-layer-1))'
              : 'color-mix(in srgb,var(--dsw-alias-bg-layer-1) 86%,transparent)',
            boxShadow: home
              ? 'inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,var(--dsw-alias-border-l2)),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,transparent)'
              : 'inset 0 0 0 1px var(--dsw-alias-border-l2),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent)',
          }}
        >
          <Glyph spec={GLYPHS.home} size={21} name="gaea-home" />
        </button>
        {RAIL.map((entry) => (
          <RailButton key={entry.id} itemKey={entry.id} label={entry.label} active={activePanelId === entry.id || board === entry.label} onClick={() => openBoardRef.current(entry)}>
            <Glyph spec={entry.icon} size={21} name={entry.id} />
          </RailButton>
        ))}
        <div data-gaea-rail-divider="" aria-hidden="true" />
        {DSH.map((entry) => (
          <RailButton key={entry.id} itemKey={entry.id} label={entry.label} active={activePanelId === entry.id} onClick={() => selectPanel(entry.id)}>
            <Glyph spec={entry.icon} size={21} name={entry.id} />
          </RailButton>
        ))}
        <div style={{ flex: 1, minHeight: 8 }} />
      </div>
    </div>
  )
}
