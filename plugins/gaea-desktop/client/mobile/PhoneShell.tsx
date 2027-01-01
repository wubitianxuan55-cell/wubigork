// Gaea 手机模式（2026-12-19）：视口 <768px 时启用的一层外壳适配，桌面端零影响。
//
// 手机上原先没有常驻的板块切换——要换板块得点左上角 28px 的小图标拉开抽屉，再点
// 左缘一列无文字的图标；编程 / 众神殿这类工作区板块切过去后抽屉还停着不收。这一层
// 补上手机该有的导航：
//   底部板块栏 —— 挂上游布局的根级插槽 shell.bottom（此前没有任何插件登记）。它占
//     真实布局高度而不是浮在内容上，所以输入框与各面板不会被盖住。首页 + 三个固定
//     板块 + 更多；软键盘弹出时收起。再点一下当前工作区板块 = 打开它的会话抽屉。
//   「更多」面板 —— 底部面板列出全部板块，点图钉固定到底栏（localStorage，最多三个）；
//     系统面板（插件 / 市场 / 自动化任务 / 上下文洞察）也在里面；「设置」直达 = 替用户
//     开抽屉 → 点账号菜单 → 点「设置」，再把抽屉收回去（见 openSettings）。
//   外壳样式 —— PHONE_CSS：顶栏座命中区 44px、放宽抽屉（抽屉里是官方侧栏的宽版布局，
//     2027-01-01 起左列交还官方 ui-sidebar）、会话页头让标题露出。
//   沉浸申请 —— 面板自带全屏面（如文学阅读室）时经 window 事件 gaea-immerse 申请收掉
//     外壳：detail = { on, panel, chrome: 'top' | 'all' }。top 收顶栏座与 48px 让位区，all
//     再收底部板块栏。只认当前活动面板的申请，面板被切走自动挂起、切回自动恢复；面板
//     自己卸载或退出时发 on:false。<html data-gaea-immersive="top|all"> 是给样式看的标记。
// 切板块走的是既有事件桥 gaea-open-board（gaea-sidebar 监听并执行 openBoard；2027-01-01 起
// 左列是官方 ui-sidebar、导轨是它的悬浮导航条），这里不另造一套打开逻辑。openBoard 会在
// 折叠态顺手展开侧栏，手机上那一展就是整个抽屉盖上来，所以板块一变（gaea-board-changed）
// 就由 ensureDrawerClosed 收回去。
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BoardGlyph, LAUNCHER_BOARDS, useActiveBoard } from '../boardHomes.tsx'
import { usePhoneMode } from './media.ts'
import { MOBILE_PANEL_CSS } from './panelStyles.ts'
import { PHONE_BAR_CSS, PHONE_CSS } from './shellStyles.ts'

const HOME_LABEL = 'Gaea 首页'
const HOME_PANEL = 'gaea-home'
// 入口面板型板块的 main 槽 id（gaea-sidebar client/boards.ts 的 RAIL id）：当前板块状态只跟
// 工作区型板块走，面板型板块要从活动面板反推
const PANEL_OF_BOARD: Record<string, string> = {
  绘梦: 'gaea-dream',
  模型中心: 'gaea-modelcenter',
  工具箱: 'gaea-toolbox',
  记忆库: 'gaea-memory',
  工作区归属: 'gaea-assign',
}
const SYSTEM_LABELS = ['插件', '插件市场', '自动化任务', '上下文洞察']
const BOARD_CATALOG = LAUNCHER_BOARDS.filter((board) => !SYSTEM_LABELS.includes(board.label))
const SYSTEM_BOARDS = LAUNCHER_BOARDS.filter((board) => SYSTEM_LABELS.includes(board.label))

// 底栏与「更多」面板的杂项图标（与首页卡片同一套线稿写法：竖线前描边、竖线后实心）
const HOME_GLYPH = 'M4 10.5L12 3.8l8 6.7v8a2 2 0 0 1-2 2h-4v-5.2h-4V20H6a2 2 0 0 1-2-2v-7.5Z'
const MORE_GLYPH = '|M5 10.75a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z M12 10.75a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z M19 10.75a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z'
const PIN_GLYPH = '|M12 2.6l2.4 2.4-.7 4.8 3.5 2.8v1.6h-4.4v5.2L12 21.6l-.8-2.2v-5.2H6.8v-1.6l3.5-2.8-.7-4.8L12 2.6Z'
// 设置：两道滑杆（描边）+ 两个滑块（实心）
const SETTINGS_GLYPH = 'M4 7.5h16 M4 16.5h16|M9 7.5m-2.3 0a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0Z M15.5 16.5m-2.3 0a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0Z'

const PINS_KEY = 'gaea.phone.pins.v1'
const PIN_MAX = 3
const DEFAULT_PINS = ['聊天', '编程', '文学']
const SHEET_HISTORY_KEY = 'gaeaPhoneSheet'
// 沉浸申请（事件名是跨插件契约，文学阅读室等面板在用）
const IMMERSE_EVENT = 'gaea-immerse'
type ImmerseState = { panel: string; chrome: 'top' | 'all' }

function Glyph({ spec, size = 22 }: { spec: string; size?: number }) {
  const [line, accent] = spec.split('|')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {line ? <path d={line} /> : null}
      {accent ? <path d={accent} fill="currentColor" stroke="none" /> : null}
    </svg>
  )
}

function readLayout(ctx: any): any {
  try {
    const service = typeof ctx.get === 'function' ? ctx.get('layout') : null
    // 只要到 panelInfo 才算到手（服务可能比本插件晚一拍就位）
    return service && service.panelInfo && typeof service.panelInfo.getSnapshot === 'function' ? service : null
  } catch {
    return null
  }
}

function useLayoutService(ctx: any): any {
  const [layout, setLayout] = useState(() => readLayout(ctx))
  useEffect(() => {
    if (layout) return
    let tries = 0
    const timer = setInterval(() => {
      const service = readLayout(ctx)
      if (service) setLayout(service)
      else if ((tries += 1) > 80) clearInterval(timer)
    }, 120)
    return () => clearInterval(timer)
  }, [ctx, layout])
  return layout
}

function useActivePanel(layout: any): string {
  const info = layout ? layout.panelInfo : null
  const subscribe = useCallback((listener: () => void) => {
    if (!info || typeof info.subscribe !== 'function') return () => {}
    const stop = info.subscribe(listener)
    return typeof stop === 'function' ? stop : () => {}
  }, [info])
  const getSnapshot = useCallback(() => {
    try {
      return String((info && info.getSnapshot().activePanelId) || '')
    } catch {
      return ''
    }
  }, [info])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function loadPins(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PINS_KEY) || 'null')
    if (Array.isArray(raw)) {
      const valid = raw.filter((x) => typeof x === 'string' && BOARD_CATALOG.some((b) => b.label === x))
      if (valid.length) return [...new Set(valid)].slice(0, PIN_MAX)
    }
  } catch {
    // 读不出按默认固定项
  }
  return DEFAULT_PINS
}

function savePins(pins: string[]): void {
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify(pins))
  } catch {
    // 存不下只影响下次启动的固定项
  }
}

function shellFrame(): HTMLElement | null {
  return document.querySelector('[class*="_frame"][data-sidebar-drawer]')
}

// 官方抽屉的开关钮（上游 ui-layout 的 button[data-sidebar-toggle]）。收起态那一枚在主区
//（aria-label「打开侧边栏」），展开态那一枚在侧栏列里（「收起侧边栏」）；优先取列外的那枚。
function drawerToggle(): HTMLButtonElement | null {
  const frame = shellFrame()
  if (!frame) return null
  const toggles = [...frame.querySelectorAll<HTMLButtonElement>('button[data-sidebar-toggle]')]
  return toggles.find((button) => !button.closest('[class*="_sidebarCol"]')) || toggles[0] || null
}

// 这两段轮询用短定时器、不用 rAF：rAF 在不绘制的页面里不跑（被遮挡的窗格 / 后台的 webview，
// 2027-01-01 内置浏览器窗格实测 1.5 秒零触发），抽屉就永远收不回去、设置也点不到。
const POLL_MS = 50

// 抽屉正开着就点它自己的收起钮。openBoard 是异步的（建工作区 / 开会话），抽屉可能
// 晚几百毫秒才展开，所以盯两秒：看到展开就收。
function ensureDrawerClosed(): void {
  const start = performance.now()
  let clicks = 0
  const tick = () => {
    const frame = shellFrame()
    if (!frame || frame.hasAttribute('data-sidebar-collapsed') || performance.now() - start > 2000) return
    const toggle = drawerCloseToggle()
    if (toggle && clicks < 4) {
      clicks += 1
      toggle.click()
    }
    setTimeout(tick, POLL_MS)
  }
  setTimeout(tick, POLL_MS)
}

// 开抽屉：优先走布局服务（官方顶栏座那枚「打开侧边栏」同一条路），不再依赖屏外抽屉列里
// 那枚 data-sidebar-toggle 的 DOM 形态——收起态唯一的开关钮在抽屉自身里面（2027-01-01 活体），
// 上游一改行装它就落空。服务不在（早期 boot）再落到 DOM。
function openDrawer(layout?: { toggleSidebar?: () => void }): void {
  const frame = shellFrame()
  if (!frame) return
  if (!frame.hasAttribute('data-sidebar-collapsed')) return
  if (layout && typeof layout.toggleSidebar === 'function') {
    try {
      layout.toggleSidebar()
      return
    } catch (error) {
      console.warn('[gaea-desktop] 布局服务开抽屉失败，落到开关钮：', error)
    }
  }
  drawerToggle()?.click()
}

// 抽屉展开态的收起钮：官方在展开时只渲染侧栏列里的那一枚；万一两枚都在（上游改了形态），
// 要点列里的——主区那枚是「打开」，点了等于没点
function drawerCloseToggle(): HTMLButtonElement | null {
  const frame = shellFrame()
  if (!frame) return null
  const toggles = [...frame.querySelectorAll<HTMLButtonElement>('button[data-sidebar-toggle]')]
  return toggles.find((button) => !!button.closest('[class*="_sidebarCol"]')) || toggles[0] || null
}

// 侧栏列里的账号菜单钮：列里最后一枚不是行菜单的 aria-haspopup="menu" 钮（设置席在脚部）。
function accountTrigger(): HTMLButtonElement | null {
  const frame = shellFrame()
  const column = frame ? frame.querySelector<HTMLElement>('[class*="_sidebarCol"]') : null
  if (!column) return null
  const triggers = [...column.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]')]
    .filter((button) => !button.hasAttribute('data-context-menu-trigger'))
  return triggers.length ? triggers[triggers.length - 1] : null
}

// 弹出的账号菜单里的「设置」项：菜单是页级的（不在侧栏列里）。键盘打开时上游给自动聚焦项打
// data-dsh-automatic-focus；指针打开不打（2027-01-01 官方 ui-sidebar 活体），所以再按文案认——
//「设置」后面不接另一个汉字（真机文本是「设置Ctrl+Alt…」，快捷键提示连在后面）。
function settingsMenuItem(): HTMLButtonElement | null {
  for (const menu of document.querySelectorAll<HTMLElement>('[role="menu"]')) {
    if (menu.closest('[class*="_sidebarCol"]')) continue
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')]
    const focused = items.find((item) => item.hasAttribute('data-dsh-automatic-focus'))
    if (focused) return focused
    const byText = items.find((item) => /^设置(?![\u4e00-\u9fa5])/.test((item.textContent || '').trim()))
    if (byText) return byText
  }
  return null
}

export function PhoneBar(props: any) {
  const ctx = props?.ctx
  const phone = usePhoneMode()
  const board = useActiveBoard()
  const layout = useLayoutService(ctx)
  const activePanel = useActivePanel(layout)
  const [pins, setPins] = useState(loadPins)
  const [sheet, setSheet] = useState(false)
  const [keyboard, setKeyboard] = useState(false)
  const [immerse, setImmerse] = useState<ImmerseState | null>(null)
  const activePanelRef = useRef(activePanel)
  useEffect(() => {
    activePanelRef.current = activePanel
  }, [activePanel])

  // 沉浸只对当前活动面板生效：面板被切走自动挂起，切回自动恢复
  const immersed = phone && !!immerse && immerse.panel === activePanel
  useEffect(() => {
    if (immersed) document.documentElement.setAttribute('data-gaea-immersive', immerse?.chrome || 'top')
    else document.documentElement.removeAttribute('data-gaea-immersive')
    return () => document.documentElement.removeAttribute('data-gaea-immersive')
  }, [immersed, immerse?.chrome])

  useEffect(() => {
    if (!phone) return
    const onImmerse = (event: Event) => {
      const detail = (event as CustomEvent).detail as { on?: boolean; panel?: string; chrome?: string } | undefined
      if (!detail?.panel) return
      if (detail.on) {
        if (detail.panel !== activePanelRef.current) return
        setImmerse({ panel: detail.panel, chrome: detail.chrome === 'all' ? 'all' : 'top' })
      } else {
        setImmerse((prev) => (prev && prev.panel === detail.panel ? null : prev))
      }
    }
    window.addEventListener(IMMERSE_EVENT, onImmerse)
    return () => window.removeEventListener(IMMERSE_EVENT, onImmerse)
  }, [phone])

  useEffect(() => {
    if (!phone) return
    // 板块一变抽屉就该收（底栏切的、抽屉横条里切的都算）——手机上抽屉盖着整个页面
    const onBoard = () => ensureDrawerClosed()
    window.addEventListener('gaea-board-changed', onBoard)
    return () => window.removeEventListener('gaea-board-changed', onBoard)
  }, [phone])

  useEffect(() => {
    // 软键盘：视口高度比本方向上到过的最大高度矮出这么多就当作弹出，底栏让位
    const viewport = window.visualViewport
    let tallest = 0
    let lastWidth = window.innerWidth
    const measure = () => {
      const height = viewport ? viewport.height : window.innerHeight
      if (window.innerWidth !== lastWidth) {
        lastWidth = window.innerWidth
        tallest = 0
      }
      tallest = Math.max(tallest, height)
      setKeyboard(tallest - height > 180)
    }
    measure()
    window.addEventListener('resize', measure)
    if (viewport) viewport.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure)
      if (viewport) viewport.removeEventListener('resize', measure)
    }
  }, [])

    // 滚动探测用轮询（350ms 读一次 scrollTop 增量）：实测这台机上会话滚容器改 scrollTop
    // 不派发 scroll 事件（capture / 节点监听都收不到，2026-12-31 对照实验钉死），轮询读
    // 回来的位置对任何滚动实现都成立。方向映射：打开会话停在最底部（最新一条），往上滚
    // = 回看内容 = 在读，收输入框；滚回底部附近或明确往下赶 = 要交互，输入框回来。
    // 流式回复的自动跟滚贴着底部，正好恒在场。键盘弹出与聚焦输入（快捷开始预填）强制回来。
    // 只在手机档生效：面板 / 首页没有 composer，轮询被 seat 过滤掉，什么都不做。
    const [reading, setReading] = useState(false)
    const readingRef = useRef(false)
    useEffect(() => {
      const reset = () => {
        readingRef.current = false
        setReading(false)
        document.documentElement.removeAttribute('data-gaea-reading')
      }
      if (!phone) {
        reset()
        return
      }
      let lastScroller: Element | null = null
      let lastTop = 0
      let shownAt = 0
      const apply = (on: boolean) => {
        if (readingRef.current === on) return
        readingRef.current = on
        if (!on) shownAt = Date.now()
        setReading(on)
      }
      const onPoll = () => {
        const seat = document.querySelector('[data-composer-seat]')
        if (!seat) {
          lastScroller = null
          apply(false)
          return
        }
        let el: HTMLElement | null = seat
        while (el && el !== document.body) {
          const oy = getComputedStyle(el).overflowY
          if (oy === 'auto' || oy === 'scroll') break
          el = el.parentElement
        }
        const sc = el && el !== document.body ? el : null
        if (!sc) return
        const top = sc.scrollTop
        const dy = sc === lastScroller ? top - lastTop : 0
        lastScroller = sc
        lastTop = top
        const max = sc.scrollHeight - sc.clientHeight
        const nearBottom = max - top < 140
        // 宽限护栏：显示（布局长回 196px）会引来上游滚动位置回拽（负增量），800ms 内不许
        // 再判成「阅读」，否则显示→回拽→再隐藏会打振荡
        if (dy < -10 && !nearBottom && Date.now() - shownAt > 800) apply(true)
        else if (nearBottom || dy > 30) apply(false)
      }
      const onFocusIn = (event: Event) => {
        const seat = document.querySelector('[data-composer-seat]')
        if (seat && event.target instanceof Node && seat.contains(event.target)) apply(false)
      }
      const timer = setInterval(onPoll, 350)
      document.addEventListener('focusin', onFocusIn)
      return () => {
        clearInterval(timer)
        document.removeEventListener('focusin', onFocusIn)
        reset()
      }
    }, [phone])
  // 键盘弹出 = 正在输入：composer 必须在场
  useEffect(() => {
    if (keyboard) {
      readingRef.current = false
      setReading(false)
    }
  }, [keyboard])

  useEffect(() => {
    if (reading) document.documentElement.setAttribute('data-gaea-reading', '')
    else document.documentElement.removeAttribute('data-gaea-reading')
  }, [reading])

  useEffect(() => {
    // 「更多」面板占一条历史记录：系统返回键收面板而不是退出壳
    const onPop = () => setSheet(!!(history.state && history.state[SHEET_HISTORY_KEY]))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const dismissSheet = useCallback(() => {
    setSheet(false)
    try {
      if (history.state && history.state[SHEET_HISTORY_KEY]) history.back()
      else setSheet(false)
    } catch {
      setSheet(false)
    }
  }, [])

  const activeKey = ((): string => {
    if (activePanel === HOME_PANEL) return HOME_LABEL
    const panelBoard = Object.keys(PANEL_OF_BOARD).find((label) => PANEL_OF_BOARD[label] === activePanel)
    return panelBoard || board
  })()

  const openBoard = useCallback((label: string) => {
    dismissSheet()
    window.dispatchEvent(new CustomEvent('gaea-open-board', { detail: { label } }))
    ensureDrawerClosed()
  }, [dismissSheet])

  const openHome = useCallback(() => {
    dismissSheet()
    if (layout && typeof layout.selectPanel === 'function') {
      try {
        layout.selectPanel(HOME_PANEL)
      } catch (error) {
        console.warn('[gaea-desktop] 打开 Gaea 首页失败：', error)
      }
    }
    ensureDrawerClosed()
  }, [dismissSheet, layout])

  const togglePin = useCallback((label: string) => {
    setPins((prev) => {
      const next = prev.includes(label)
        ? prev.filter((x) => x !== label)
        : [...prev, label].slice(-PIN_MAX) // 满了就顶掉最早固定的那个
      savePins(next)
      return next
    })
  }, [])

  const openSheet = () => {
    setSheet(true)
    try {
      history.pushState({ [SHEET_HISTORY_KEY]: 1 }, '')
    } catch {
      // 推不进历史就只靠点遮罩收
    }
  }

  // 系统设置：上游把入口放在侧栏底部的账号菜单里（列里最后一枚 aria-haspopup="menu" 钮 →
  // 页级菜单里的「设置」项 → 全屏模态的设置面板）。手机上账号钮在抽屉的最底下，「更多」里给个
  // 直达：替用户 开抽屉 → 点账号钮 → 点「设置」。点完把抽屉收起来——设置面板是页级模态、不在
  // 侧栏列里（2027-01-01 官方 ui-sidebar 活体），抽屉收了它照样在，关掉设置直接回到页面。
  // 账号钮不连点；期限按「进展」算：抽屉开了 / 账号钮点了之后各再等两秒（菜单弹出慢的页面——
  // 被遮挡、后台的 webview——也走得到），从链一开始总上限六秒，等不到就收手，不报错。
  const openSettings = useCallback(() => {
    dismissSheet()
    openDrawer(layout)
    const start = performance.now()
    let progressAt = start
    let askedAt = 0
    let sawOpen = false
    const tick = () => {
      const now = performance.now()
      if (now - progressAt > 2000 || now - start > 6000) return
      const item = settingsMenuItem()
      if (item) {
        item.click()
        // 趁设置模态还没挂上来先同步收抽屉：模态的焦点陷阱会给侧栏列打 inert，之后再点它的钮
        // 不动（2027-01-01 活体时间线：轮询那一刀要等上游自己放开 inert，晚约一秒）；
        // 没收到（抽屉开得晚之类）再由 ensureDrawerClosed 兜底
        const frame = shellFrame()
        const toggle = frame && !frame.hasAttribute('data-sidebar-collapsed') ? drawerCloseToggle() : null
        if (toggle) toggle.click()
        ensureDrawerClosed()
        return
      }
      const frame = shellFrame()
      if (frame && !frame.hasAttribute('data-sidebar-collapsed') && !sawOpen) {
        sawOpen = true
        progressAt = now
      }
      // 菜单是异步弹出的，aria-expanded 要等 React 提交才翻——逐帧点等于开了又关
      //（真机 2026-12-20 踩到）。点过一次就等；四百毫秒还没弹出来才算没点上。
      const trigger = accountTrigger()
      if (trigger && trigger.getAttribute('aria-expanded') !== 'true' && now - askedAt > 400) {
        askedAt = now
        progressAt = now
        trigger.click()
      }
      setTimeout(tick, POLL_MS)
    }
    setTimeout(tick, POLL_MS)
  }, [dismissSheet, layout])

  if (!phone) return null

  const tabs: Array<{ key: string; label: string; icon: string; active: boolean; onClick: () => void }> = [
    { key: HOME_LABEL, label: '首页', icon: HOME_GLYPH, active: activeKey === HOME_LABEL, onClick: openHome },
    ...pins.map((label) => {
      const meta = BOARD_CATALOG.find((b) => b.label === label)
      const panelBoard = label in PANEL_OF_BOARD
      return {
        key: label,
        label,
        icon: meta ? meta.icon : '',
        active: activeKey === label,
        // 再点一下当前工作区板块 = 看它的会话列表；入口面板型板块再点不动
        onClick: activeKey === label && !panelBoard ? () => openDrawer(layout) : () => openBoard(label),
      }
    }),
  ]
  // 当前板块不在固定页签里（「更多」里的面板型板块、系统页）就让「更多」格亮着——
  // 否则打开绘梦 / 模型中心这些板块时底栏一格都不亮，看不出自己在哪
  const moreActive = activeKey !== HOME_LABEL && !tabs.some((tab) => tab.key === activeKey)

  return (
    <>
      <style>{PHONE_CSS}</style>
      <style>{PHONE_BAR_CSS}</style>
      <style>{MOBILE_PANEL_CSS}</style>
      <nav
        className={`gph-bar${keyboard ? ' is-kb' : ''}${immersed && immerse.chrome === 'all' ? ' is-immersive' : ''}`}
        data-gaea-phone-bar=""
        aria-label="板块导航"
      >
        {tabs.map((tab) => (
          <button
            type="button"
            key={tab.key}
            className="gph-tab"
            data-gaea-phone-tab={tab.key}
            aria-current={tab.active ? 'page' : undefined}
            onClick={tab.onClick}
          >
            <span className="gph-tab-ico"><Glyph spec={tab.icon} /></span>
            <span>{tab.label}</span>
          </button>
        ))}
        <button
          type="button"
          className="gph-tab"
          data-gaea-phone-tab="更多"
          aria-haspopup="dialog"
          aria-expanded={sheet}
          aria-current={moreActive ? 'page' : undefined}
          onClick={openSheet}
        >
          <span className="gph-tab-ico"><Glyph spec={MORE_GLYPH} /></span>
          <span>更多</span>
        </button>
      </nav>
      {sheet ? (
        <div className="gph-layer" data-gaea-phone-sheet="">
          <div className="gph-scrim" onClick={dismissSheet} />
          <div className="gph-sheet" role="dialog" aria-modal="true" aria-label="全部板块">
            <div className="gph-grab" aria-hidden="true" />
            <header className="gph-sheet-head">
              <div>
                <strong>全部板块</strong>
                <span>点右侧图钉，固定到下方导航</span>
              </div>
              <span className="gph-sheet-count">{BOARD_CATALOG.length + SYSTEM_BOARDS.length + 1} 个入口</span>
            </header>
            <div className="gph-grid">
              {BOARD_CATALOG.map((item) => {
                const pinned = pins.includes(item.label)
                return (
                  <div className={`gph-cell${activeKey === item.label ? ' is-active' : ''}`} key={item.id}>
                    <button
                      type="button"
                      className="gph-board"
                      data-gaea-phone-board={item.label}
                      aria-current={activeKey === item.label ? 'page' : undefined}
                      onClick={() => openBoard(item.label)}
                    >
                      <span className="gph-board-ico"><BoardGlyph path={item.icon} size={22} /></span>
                      <span className="gph-board-copy">
                        <strong>{item.label}</strong>
                        <small>{item.title}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`gph-pin${pinned ? ' is-on' : ''}`}
                      aria-pressed={pinned}
                      aria-label={`${pinned ? '取消固定' : '固定到底栏'}：${item.label}`}
                      onClick={() => togglePin(item.label)}
                    >
                      <Glyph spec={PIN_GLYPH} size={16} />
                    </button>
                  </div>
                )
              })}
            </div>
            <header className="gph-sheet-sub">系统</header>
            <div className="gph-tools">
              {SYSTEM_BOARDS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="gph-tool"
                  data-gaea-phone-board={item.label}
                  onClick={() => openBoard(item.label)}
                >
                  <BoardGlyph path={item.icon} size={19} />
                  <span>{item.label}</span>
                </button>
              ))}
              <button
                type="button"
                className="gph-tool"
                data-gaea-phone-tool="settings"
                onClick={openSettings}
              >
                <Glyph spec={SETTINGS_GLYPH} size={19} />
                <span>设置</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

export function phoneApply(ctx: any): void {
  try {
    ctx.slots.inject('shell.bottom', () =>
      ctx.slots.register({ name: 'shell.bottom', id: 'gaea-phone-bar' }, function PhoneBarSlot() {
        return <PhoneBar ctx={ctx} />
      }),
    )
  } catch (error) {
    // 插槽被别的件占了不拖累品牌 / 首页 / 反馈
    console.warn('[gaea-desktop] 手机板块栏未能挂载：', error)
  }
}
