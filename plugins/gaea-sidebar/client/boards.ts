// gaea-sidebar 板块目录与板块状态——左列交还官方 ui-sidebar 后，本包只剩「板块」这一层
//（2027-01-01 用户令「左侧面板改成官方插件，导轨变成单独的悬浮导航条，同时保留工作空间的筛选」）。
//
// 这里是三处手工清单之一，另两处：gaea-desktop client/boardHomes.tsx 的 LAUNCHER_BOARDS、
// client/mobile/PhoneShell.tsx 的 PANEL_OF_BOARD / SYSTEM_LABELS。check-phone-entries 按固定形态
// 解析本文件的 RAIL / DSH / BOARD_META（引号键值、一行一项）——改写法前先看那把尺子。
//
// 板块状态（当前在哪个板块）的对外契约与 fork 时代逐字相同，别的插件照旧读：
//   window.__GAEA_BOARD__ / __GAEA_BOARD_WS__ / __GAEA_BOARD_WS_NAME__
//   localStorage gaea.board-current.v2
//   事件 gaea-board-changed（detail = { label, suffix, workspaceId }）
//   事件 gaea-open-board（detail = { label }）——派发方是首页卡片 / 手机底栏 / 壳桥，本包监听并执行 openBoard
//
// 导轨图标 v3（2026-12-31 定稿）：实心剪影 + evenodd 镂空负形，`实心|衬层|点睛` 三段。

export interface BoardMeta {
  label: string
  /** workspace = 有名下工作区、左列树按归属过滤；panel = 入口面板型，树不过滤 */
  mode: 'workspace' | 'panel'
  /** 板块默认工作区的目录名（新建会话 / 新建工作区时用） */
  workspace?: string
  /** 固定工作区（聊天 = default-workspace）：新会话不按归属找，列里不提供「添加工作区」 */
  fixedWorkspace?: boolean
  /** 板块内新建会话用的预设 */
  preset?: string
  icon: string
}

export const GLYPHS = {
  home: 'M4.8 10.9 12 4.6l7.2 6.3v6.5a2.2 2.2 0 0 1-2.2 2.2H7a2.2 2.2 0 0 1-2.2-2.2v-6.5Z M10.3 19.6v-4.5a1.5 1.5 0 0 1 1.5-1.5h.4a1.5 1.5 0 0 1 1.5 1.5v4.5Z M12 8.2a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z||',
  chat: 'M5.1 7.6A3.4 3.4 0 0 1 8.5 4.2h7a3.4 3.4 0 0 1 3.4 3.4v5a3.4 3.4 0 0 1-3.4 3.4h-2.9l-4.4 3.5.9-3.5a3.4 3.4 0 0 1-3-3.4v-5Z M9.2 9.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z M14.8 9.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z||',
  code: 'M4.4 7a2.6 2.6 0 0 1 2.6-2.6h10A2.6 2.6 0 0 1 19.6 7v10a2.6 2.6 0 0 1-2.6 2.6H7A2.6 2.6 0 0 1 4.4 17V7Z M8.8 9l3 2.5-3 2.5a.9.9 0 0 1-.9-.9v-3.2a.9.9 0 0 1 .9-.9Z M13.1 13.9h3.4a.8.8 0 0 1 0 1.6h-3.4a.8.8 0 0 1 0-1.6Z||',
  cost: 'M8.4 3.9h7.2a2.2 2.2 0 0 1 2.2 2.2v11.8a2.2 2.2 0 0 1-2.2 2.2H8.4a2.2 2.2 0 0 1-2.2-2.2V6.1a2.2 2.2 0 0 1 2.2-2.2Z M8.5 6.2h7a1.05 1.05 0 0 1 0 2.1h-7a1.05 1.05 0 0 1 0-2.1Z M9.3 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M12 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M14.7 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M8.5 14.6h7a1.05 1.05 0 0 1 0 2.1h-7a1.05 1.05 0 0 1 0-2.1Z||',
  proposal: 'M5.3 3.9h11.4a2.2 2.2 0 0 1 2.2 2.2v11.8a2.2 2.2 0 0 1-2.2 2.2H5.3a1.4 1.4 0 0 1-1.4-1.4V5.3a1.4 1.4 0 0 1 1.4-1.4Z M7.2 3.9h1.3v16.2H7.2Z M9.9 6.8h6.4a.8.8 0 0 1 0 1.6H9.9a.8.8 0 0 1 0-1.6Z M9.9 9.6h4.2a.8.8 0 0 1 0 1.6H9.9a.8.8 0 0 1 0-1.6Z||',
  wenxue: 'M4.4 6.9c2.5-.7 4.9-.2 7.1 1.5v10.3c-2.2-1.6-4.6-2.1-7.1-1.5V6.9Z M19.6 6.9c-2.5-.7-4.9-.2-7.1 1.5v10.3c2.2-1.6 4.6-2.1 7.1-1.5V6.9Z||',
  dream: 'M4.4 8.2A2.6 2.6 0 0 1 7 5.6h10a2.6 2.6 0 0 1 2.6 2.6v7.6a2.6 2.6 0 0 1-2.6 2.6H7a2.6 2.6 0 0 1-2.6-2.6V8.2Z M15.9 8.1a1.35 1.35 0 1 1 0 2.7 1.35 1.35 0 0 1 0-2.7Z M4.4 16.9c.6-.7 3.3-3.4 4-4.1l2.6 2.6 1.8-1.8 5.8 5.5v.3H7a2.6 2.6 0 0 1-2.5-2Z|M19.6 2.6c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7Z',
  modelcenter: 'M12 7.2a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6Z M12 9.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2Z|M12 3.4a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2Z M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z|M12 2.3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z M4.7 15.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z M19.3 15.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z',
  toolbox: 'M3.6 9.2a2 2 0 0 1 2-2h1.7V6.3a2 2 0 0 1 2-2h5.4a2 2 0 0 1 2 2v.9h1.7a2 2 0 0 1 2 2v7.2a2.2 2.2 0 0 1-2.2 2.2H5.8a2.2 2.2 0 0 1-2.2-2.2V9.2Z M10.7 12.1h2.6v2.7h-2.6Z M3.6 12.7h5.9v1.4H3.6Z M14.5 12.7h5.9v1.4h-5.9Z||',
  memory: 'M5.3 7.4c0-1.6 3-2.9 6.7-2.9s6.7 1.3 6.7 2.9v9.2c0 1.6-3 2.9-6.7 2.9s-6.7-1.3-6.7-2.9V7.4Z M5.3 8.9c0 1.55 3 2.8 6.7 2.8s6.7-1.25 6.7-2.8v1.3c0 1.55-3 2.8-6.7 2.8s-6.7-1.25-6.7-2.8V8.9Z M5.3 12.4c0 1.55 3 2.8 6.7 2.8s6.7-1.25 6.7-2.8v1.3c0 1.55-3 2.8-6.7 2.8s-6.7-1.25-6.7-2.8V12.4Z||',
  pantheon: 'M3.6 10.6 12 4.2l8.4 6.4v1.5H3.6v-1.5Z M4.6 12.7h14.8v1H4.6Z M5.9 14.5h2.1v4.7H5.9Z M10.95 14.5h2.1v4.7h-2.1Z M16 14.5h2.1v4.7H16Z M4.3 19.9h15.4v1.1H4.3Z||',
  assign: 'M3.7 8a2.1 2.1 0 0 1 2.1-2.1h3.8l1.9 2.1h6.7a2.1 2.1 0 0 1 2.1 2.1v7.4a2.1 2.1 0 0 1-2.1 2.1H5.8a2.1 2.1 0 0 1-2.1-2.1V8Z M9.2 13.35h4.6a.75.75 0 0 1 0 1.5H9.2a.75.75 0 0 1 0-1.5Z M13.7 11.8l3.1 2.3-3.1 2.3Z||',
  plugins: 'M7.8 8.7h8.4v3.6a4.2 4.2 0 0 1-4.2 4.2 4.2 4.2 0 0 1-4.2-4.2V8.7Z M12 9.7l1.6 1.8-1.6 1.8-1.6-1.8Z M9.5 3.6h1.5v3.2H9.5Z M13 3.6h1.5v3.2H13Z M11.4 16.5h1.2v3.9h-1.2Z||',
  market: 'M5.4 8.6h13.2l1.2 11H4.2l1.2-11Z M9.1 8.4V7.3a2.9 2.9 0 0 1 5.8 0v1.1h-1.5V7.3a1.4 1.4 0 0 0-2.8 0v1.1H9.1Z||M19.2 2.6c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7Z',
  schedules: 'M12 4.3a7.7 7.7 0 1 1 0 15.4 7.7 7.7 0 0 1 0-15.4Z M11.25 8.2h1.5v4.3h-1.5Z M12.15 11.3l1.5-1.5 1.05 1.05-1.5 1.5Z||',
  context: 'M10.2 4.5a5.9 5.9 0 1 1 0 11.8 5.9 5.9 0 0 1 0-11.8Z M10.2 7.1a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6Z M14.3 15.4l3.9 3.9a.8.8 0 0 1-1.13 1.13l-3.9-3.9a.8.8 0 0 1 1.13-1.13Z|M10.2 9.9a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z',
  folder: 'M3.7 8a2.1 2.1 0 0 1 2.1-2.1h3.9l1.9 2.1h6.6a2.1 2.1 0 0 1 2.1 2.1v7.4a2.1 2.1 0 0 1-2.1 2.1H5.8a2.1 2.1 0 0 1-2.1-2.1V8Z M3.7 10.7h16.6v1.3H3.7Z||',
}

export const BOARD_META: Record<string, BoardMeta> = {
  '聊天': { label: '聊天', mode: 'workspace', workspace: 'default-workspace', fixedWorkspace: true, preset: 'chat', icon: GLYPHS.chat },
  '编程': { label: '编程', mode: 'workspace', workspace: '编程', preset: 'code', icon: GLYPHS.code },
  '造价': { label: '造价', mode: 'workspace', workspace: '造价', preset: 'cost', icon: GLYPHS.cost },
  '方案': { label: '方案', mode: 'workspace', workspace: '方案', preset: 'proposal', icon: GLYPHS.proposal },
  '文学': { label: '文学', mode: 'workspace', workspace: '文学', preset: 'wenxue', icon: GLYPHS.wenxue },
  '绘梦': { label: '绘梦', mode: 'panel', icon: GLYPHS.dream },
  '模型中心': { label: '模型中心', mode: 'panel', icon: GLYPHS.modelcenter },
  'Gaea 首页': { label: 'Gaea 首页', mode: 'panel', icon: GLYPHS.home },
  '工具箱': { label: '工具箱', mode: 'panel', icon: GLYPHS.toolbox },
  '记忆库': { label: '记忆库', mode: 'panel', icon: GLYPHS.memory },
  '众神殿': { label: '众神殿', mode: 'workspace', workspace: '众神殿', preset: 'pantheon', icon: GLYPHS.pantheon },
  '工作区归属': { label: '工作区归属', mode: 'panel', icon: GLYPHS.assign },
}

export interface RailEntry {
  /** main 槽面板 id */
  id: string
  label: string
  icon: string
}

// 悬浮导轨上的板块（一级导航）。会话型的四个（聊天 / 编程 / 造价 / 方案）点开板块首页
//（见 BOARD_HOME_IDS），其余开各自的主区面板。
export const RAIL: RailEntry[] = [
  { id: 'chat', label: '聊天', icon: GLYPHS.chat },
  { id: 'code', label: '编程', icon: GLYPHS.code },
  { id: 'gaea-cost', label: '造价', icon: GLYPHS.cost },
  { id: 'gaea-proposal', label: '方案', icon: GLYPHS.proposal },
  { id: 'gaea-wenxue', label: '文学', icon: GLYPHS.wenxue },
  { id: 'gaea-dream', label: '绘梦', icon: GLYPHS.dream },
  { id: 'gaea-modelcenter', label: '模型中心', icon: GLYPHS.modelcenter },
  { id: 'gaea-toolbox', label: '工具箱', icon: GLYPHS.toolbox },
  { id: 'gaea-memory', label: '记忆库', icon: GLYPHS.memory },
  { id: 'gaea-pantheon', label: '众神殿', icon: GLYPHS.pantheon },
  // 工作区归属（2026-12-27 用户令「像工具箱这种一样做成一个面板」）：面板本体在
  // plugins/gaea-desktop/client/workspaceAssign.tsx（主区 main 槽 gaea-assign），这里只放入口。
  { id: 'gaea-assign', label: '工作区归属', icon: GLYPHS.assign },
]

// DSH 面板（插件 / 插件市场 / 自动化任务 / 上下文洞察）：各自由自己的包登记进官方侧栏的
// 面板清单（工作区树上方），悬浮导轨上并列一份——导轨独立于左列的展开 / 收起，一处凑齐。
export const DSH: RailEntry[] = [
  { id: 'plugins', label: '插件', icon: GLYPHS.plugins },
  { id: 'dsh-market', label: '插件市场', icon: GLYPHS.market },
  { id: 'schedules', label: '自动化任务', icon: GLYPHS.schedules },
  { id: 'dsh-context', label: '上下文洞察', icon: GLYPHS.context },
]

// 拿板块首页（gaea-desktop client/boardHome.tsx，main 槽 gaea-board-home）当首页的板块：
// 聊天 / 编程 / 造价 / 方案。文学（书架）与众神殿自带的主区面板就是它们的首页。
export const BOARD_HOME_IDS: ReadonlySet<string> = new Set(['chat', 'code', 'gaea-cost', 'gaea-proposal'])

// main 面板 id → 板块名：左列的板块上下文跟着活动面板走（官方面板清单 / 更多菜单切板块时反推）。
// gaea-home 与 gaea-board-home 不映射——首页无板块上下文，板块首页本就带着当前板块。
export const PANEL_BOARD_MAP: Record<string, string> = {
  chat: '聊天',
  code: '编程',
  'gaea-cost': '造价',
  'gaea-proposal': '方案',
  'gaea-wenxue': '文学',
  'gaea-dream': '绘梦',
  'gaea-modelcenter': '模型中心',
  'gaea-toolbox': '工具箱',
  'gaea-memory': '记忆库',
  'gaea-pantheon': '众神殿',
  'gaea-assign': '工作区归属',
}

// 名字恰好是板块名的工作区，启动时按名字归入对应板块（只对没定过归属的生效）
export const WORKSPACE_TITLE_MAP: Record<string, string> = {
  'default-workspace': '聊天',
  '编程': '编程',
  '造价': '造价',
  '方案': '方案',
  '文学': '文学',
}

// ── 板块状态 ───────────────────────────────────────────────────────────

export const BOARD_CURRENT_KEY = 'gaea.board-current.v2'
export const BOARD_CHANGED_EVENT = 'gaea-board-changed'
export const BOARD_OPEN_EVENT = 'gaea-open-board'
// 首页不是一个可停留的板块上下文，不进恢复清单
const RESTORABLE = Object.keys(BOARD_META).filter((label) => label !== 'Gaea 首页')

function readSaved(): string {
  const w = window as unknown as Record<string, unknown>
  const candidates = [w.__GAEA_BOARD__, safeGet(BOARD_CURRENT_KEY)]
  for (const value of candidates) {
    const label = String(value || '')
    if (RESTORABLE.includes(label)) return label
  }
  return '聊天'
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

let current = readSaved()
;(window as unknown as Record<string, unknown>).__GAEA_BOARD__ = current
const listeners = new Set<() => void>()

/** 当前板块名 */
export function getBoard(): string {
  return current
}

/**
 * 切板块状态并广播。suffix / workspaceId 是名下第一个工作区的目录名与 id——只给
 * gaea-wenxue 的「当前书」兜底用（没有会话时才读它）。
 */
export function setBoard(label: string, suffix: string | null, workspaceId: string | null): void {
  current = label
  const w = window as unknown as Record<string, unknown>
  w.__GAEA_BOARD__ = label
  w.__GAEA_BOARD_WS__ = workspaceId
  w.__GAEA_BOARD_WS_NAME__ = suffix || ''
  try {
    localStorage.setItem(BOARD_CURRENT_KEY, label)
    window.dispatchEvent(new CustomEvent(BOARD_CHANGED_EVENT, { detail: { label, suffix: suffix || '', workspaceId: workspaceId || null } }))
  } catch {
    // 存不下 / 没有 CustomEvent：内存状态与订阅照旧生效
  }
  listeners.forEach((listener) => listener())
}

export function subscribeBoard(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
