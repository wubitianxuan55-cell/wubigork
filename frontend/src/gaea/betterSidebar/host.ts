// host.ts — 官方 dsh-better-sidebar 在 gaea 里的宿主单例。
//
// 办公与文学是两份 keepAlive 的前端树，共用同一份官方插件产物。这里只激活一次插件，
// 再为每个板块建一条 paneTabs ⇄ 控制器对账桥；壳层当前可见板块变化时切桥，插件控制器
// 的 mounted 席位也切到该板块的命名空间会话。这样：
//   · 两边文件 / Git 页都由同一份官方 UI 画；
//   · 两个 paneTabs store 互不覆盖、不会互相关页签；
//   · 同一磁盘会话即使同时出现在办公和文学，也有各自独立的插件 tab 席位；
//   · Office / PDF / 图片仍由各板块自己的 FilePreview 画，CAD / drawio 只给办公认领。

import { useSyncExternalStore } from 'react'
import { app } from '../lib/bridge'
import type { SidebarBoard } from './board'
import { sidebarSessionId } from './board'
import { activateBetterSidebar, type SidebarActivation } from './boot'
import {
  createPaneBridge,
  GAEA_PREVIEW_KIND,
  type PaneBridge,
} from './paneBridge'
import { fileTitleOf } from './address'
import type { SidebarRootLive } from './members'
import type { NativeTabRegistry } from './sidebarRight'

export interface SidebarSessionInfo {
  /** 该板块当前会话的工作根。 */
  cwd?: string
  /** 磁盘会话文件；侧聊父历史 seed 与 transcript 冷恢复使用。 */
  sessionPath?: string
  title?: string
  running?: boolean
  /** 当前主会话下的子代理运行快照（含嵌套 parentId）。 */
  members?: readonly SidebarMemberInfo[]
  /** 主会话自己的实时行（任务树拓扑根节点卡片的文字与状态条）。 */
  rootLive?: SidebarRootLive
}

export interface SidebarMemberInfo {
  id: string
  name: string
  /** 与 gaea SubagentRunView.status 同词表。 */
  status: string
  task?: string
  model?: string
  mode?: 'one-shot' | 'continuable'
  parentId?: string
  /** unix 秒。 */
  firstTs?: number
  lastTs?: number
  lastText?: string
  lastTool?: string
}

export interface SidebarHost {
  readonly activation: SidebarActivation
  /** 登记一个板块（幂等）；插件尚未激活时先入队。 */
  registerBoard(board: SidebarBoard): void
  /** 壳层可见板块切换。active=false 不主动清场，等下一个板块成为可见方。 */
  setBoardActive(boardId: string, active: boolean): void
  /** 登记板块当前会话；插件从会话清单取工作根。 */
  setSession(boardId: string, sessionKey: string | undefined, info: SidebarSessionInfo): void
  /** 把板块当前登记的子代理快照（含主会话实时行）重推给宿主半。 */
  refreshSubagents(boardId: string): void
  /** 取板块的对账桥；右栏正文 / 标题与关闭钩子都经它。 */
  bridgeOf(boardId: string): PaneBridge | undefined
  /** 当前可见板块的对账桥（兼容只关心眼前右栏的调用方）。 */
  readonly bridge: PaneBridge | undefined
  setLocale(locale: string): void
  dispose(): void
}

export interface SidebarHostSnapshot {
  readonly host: SidebarHost | undefined
  readonly loading: boolean
  readonly failure: string | undefined
}

interface BoardRuntime {
  board: SidebarBoard
  bridge: PaneBridge
}

interface SessionRegistration {
  sessionKey: string
  info: SidebarSessionInfo
}

const IDLE: SidebarHostSnapshot = Object.freeze({ host: undefined, loading: false, failure: undefined })
/** 上游让给宿主、而 gaea 没有更好预览的几种格式交还给插件编辑器。 */
const EDITOR_TEXT_EXTS: readonly string[] = ['csv', 'tsv', 'fods', 'ppt']

let snapshot: SidebarHostSnapshot = IDLE
let inflight: Promise<SidebarHost> | undefined
let locale = 'zh'
let activeBoardId: string | undefined
const registeredBoards = new Map<string, SidebarBoard>()
const registeredSessions = new Map<string, SessionRegistration>()
const openHandlers = new Map<string, () => void>()
/** 各板块右栏的展开状态面（useBetterSidebar 按板块登记）。 */
const panelStates = new Map<string, SidebarPanelState>()
/** 各板块「重拉子代理台账」的入口（任务页刷新按钮用）。 */
const subagentRefreshers = new Map<string, () => void>()
const listeners = new Set<() => void>()

/** 一个板块右栏「开着吗 / 怎么开关」的面；控制器经它回答上游对宿主栏的两问。 */
export interface SidebarPanelState {
  isOpen(): boolean
  toggle(): void
}

const publish = (next: SidebarHostSnapshot): void => {
  snapshot = next
  for (const listener of [...listeners]) listener()
}

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const filePatterns = (exts: readonly string[]): string[] =>
  exts.map((ext) => `dsh-resource://file/**/*.${ext}`)

interface HostTypeRegistration {
  refreshNative(board: SidebarBoard | undefined): void
  dispose(): void
}

/**
 * 基础类型常驻：宿主预览兜底与文本编辑器。专用文件视图随可见板块刷新——文学不注册
 * CAD / drawio，办公切换回来时再恢复；旧控制器记录不受注销影响，切回仍能重新认领。
 */
function registerHostTypes(
  registry: NativeTabRegistry,
  activeBoard: () => SidebarBoard | undefined,
): HostTypeRegistration {
  const baseDisposers: Array<() => void> = []
  let nativeDisposers: Array<() => void> = []
  const fileName = (address: string): string => fileTitleOf(address) ?? '文件'

  baseDisposers.push(registry.register({
    id: 'gaea:preview',
    kind: GAEA_PREVIEW_KIND,
    priority: 'fallback',
    patterns: ['dsh-resource://file/**'],
    canOpen: () => true,
    title: fileName,
  }))
  baseDisposers.push(registry.register({
    id: 'gaea:editor-text',
    kind: 'editor',
    priority: 'extension',
    keepMounted: true,
    patterns: filePatterns(EDITOR_TEXT_EXTS),
    title: fileName,
  }))
  // 官方子代理任务页点节点时，用这个宿主类型把子会话 transcript 落到
  // gaea 现有的右栏子代理聊天页；没有它时插件只能退化成重开任务拓扑页。
  baseDisposers.push(registry.register({
    id: 'gaea:subagentchat',
    kind: 'subagentchat',
    priority: 'extension',
    patterns: ['dsh-resource://subagentchat/**'],
    title: () => '子代理会话',
  }))

  const disposeNative = (): void => {
    for (const dispose of nativeDisposers.reverse()) dispose()
    nativeDisposers = []
  }

  return {
    refreshNative(board) {
      disposeNative()
      if (board === undefined) return
      for (const [kind, viewId] of Object.entries(board.nativeFileViews)) {
        const exts = board.nativeFilePatterns[kind]
        if (exts === undefined || exts.length === 0) continue
        nativeDisposers.push(registry.register({
          id: `gaea:${kind}`,
          kind,
          priority: 'extension',
          patterns: filePatterns(exts),
          title: (address) => activeBoard()?.labelOf(viewId) ?? fileName(address),
        }))
      }
    },
    dispose() {
      disposeNative()
      for (const dispose of baseDisposers.reverse()) dispose()
    },
  }
}

async function build(): Promise<SidebarHost> {
  const activation = await activateBetterSidebar({ locale, previewPlugins: true })
  const rootCwd = new Map<string, string>()
  const runtimes = new Map<string, BoardRuntime>()

  const currentBoard = (): SidebarBoard | undefined =>
    activeBoardId === undefined ? undefined : registeredBoards.get(activeBoardId)
  const currentPanel = (): SidebarPanelState | undefined =>
    activeBoardId === undefined ? undefined : panelStates.get(activeBoardId)

  const types = registerHostTypes(activation.registry, currentBoard)
  // 任务页「刷新」：上游按根会话 id 回调，这里认回它属于哪个板块，让该板块重拉子代理台账。
  activation.sessions.setRefresher((rootId) => {
    const boardId = [...registeredBoards.keys()].find((id) => rootId === id || rootId.startsWith(`${id}:`))
    const refresh = (boardId === undefined ? activeBoardId : boardId) ?? activeBoardId
    if (refresh === undefined) return
    subagentRefreshers.get(refresh)?.()
  })
  // 上游问的是「壳层当前可见板块的右栏」：面板面按激活板块现取，不绑死某一个板块。
  activation.sidebarRight.bindPanel({
    isExpanded: () => currentPanel()?.isOpen(),
    active: () => (activeBoardId === undefined ? undefined : runtimes.get(activeBoardId)?.bridge.activeFace()),
    toggleExpanded: () => {
      currentPanel()?.toggle()
    },
  })

  /** 子代理快照（随带主会话实时行）推给宿主半：宿主只留最新一份供 subagents.live 读。 */
  const pushSubagents = (boardId: string, registration: SessionRegistration): void => {
    const board = registeredBoards.get(boardId)
    if (board === undefined) return
    const controllerSessionId = sidebarSessionId(boardId, registration.sessionKey)
    const { rootLive } = registration.info
    void app
      .GaeaSidebarSetSessionSubagents(
        controllerSessionId,
        JSON.stringify({
          members: registration.info.members ?? [],
          // 根的运行态随行带上：宿主只在主会话运行中给根节点出状态条。
          ...(rootLive === undefined ? {} : { root: { status: registration.info.running === true ? 'running' : 'idle', ...rootLive } }),
        }),
      )
      .catch((error: unknown) => {
        console.error('[betterSidebar] 登记子代理树失败：', error)
      })
  }

  const applySession = (boardId: string, registration: SessionRegistration): void => {
    const board = registeredBoards.get(boardId)
    if (board === undefined) return
    const controllerSessionId = sidebarSessionId(boardId, registration.sessionKey)
    activation.sessions.update({
      rootId: controllerSessionId,
      title: registration.info.title ?? '会话',
      cwd: registration.info.cwd,
      running: registration.info.running ?? false,
      enableTeamProjection: false,
      catalogMode: 'parent',
      members: (registration.info.members ?? []).map((member) => ({
        id: member.id,
        name: member.name,
        status: member.status,
        ...(member.task === undefined ? {} : { task: member.task }),
        ...(member.model === undefined ? {} : { model: member.model }),
        ...(member.mode === undefined ? {} : { mode: member.mode }),
        ...(member.parentId === undefined ? {} : { parentId: member.parentId }),
        ...(member.firstTs === undefined ? {} : { firstTs: member.firstTs }),
        ...(member.lastTs === undefined ? {} : { lastTs: member.lastTs }),
      })),
    })
    pushSubagents(boardId, registration)
    if (registration.info.cwd !== undefined && registration.info.cwd !== '') {
      rootCwd.set(controllerSessionId, registration.info.cwd)
      void app
        .GaeaSidebarSetSessionRoot(controllerSessionId, registration.info.cwd)
        .catch((error: unknown) => {
          console.error('[betterSidebar] 登记会话工作根失败：', error)
        })
    } else {
      rootCwd.delete(controllerSessionId)
    }
    if (registration.info.sessionPath !== undefined && registration.info.sessionPath !== '') {
      void app
        .GaeaSidebarSetSessionContext(
          controllerSessionId,
          boardId,
          registration.info.sessionPath,
          registration.info.title ?? '',
        )
        .catch((error: unknown) => {
          console.error('[betterSidebar] 登记会话上下文失败：', error)
        })
    }
  }

  const activateBoard = (boardId: string): void => {
    const board = registeredBoards.get(boardId)
    if (board === undefined) return
    activeBoardId = boardId
    types.refreshNative(board)
    const registration = registeredSessions.get(boardId)
    if (registration !== undefined) applySession(boardId, registration)
    runtimes.get(boardId)?.bridge.sync()
  }

  const host: SidebarHost = {
    activation,
    registerBoard(board) {
      registeredBoards.set(board.id, board)
      const previous = runtimes.get(board.id)
      if (previous !== undefined && previous.board === board) return
      previous?.bridge.dispose()
      const bridge = createPaneBridge({
        board,
        controller: activation.sidebarRight,
        registry: activation.registry,
        isActive: () => activeBoardId === board.id,
        cwdOf: (sessionId) => rootCwd.get(sessionId),
        labelOf: board.labelOf,
        onPluginOpen: () => openHandlers.get(board.id)?.(),
        onError: (error) => {
          console.error('[betterSidebar] 右栏对账：', error)
        },
      })
      runtimes.set(board.id, { board, bridge })
      if (activeBoardId === undefined) activeBoardId = board.id
      if (activeBoardId === board.id) activateBoard(board.id)
    },
    setBoardActive(boardId, active) {
      if (active) activateBoard(boardId)
    },
    setSession(boardId, sessionKey, info) {
      const previous = registeredSessions.get(boardId)
      if (previous !== undefined && (sessionKey === undefined || sessionKey === '' || previous.sessionKey !== sessionKey)) {
        void app
          .GaeaSidebarRemoveSession(sidebarSessionId(boardId, previous.sessionKey))
          .catch((error: unknown) => {
            console.error('[betterSidebar] 注销旧会话失败：', error)
          })
      }
      if (sessionKey === undefined || sessionKey === '') {
        registeredSessions.delete(boardId)
        return
      }
      const registration = { sessionKey, info }
      registeredSessions.set(boardId, registration)
      if (activeBoardId === boardId) {
        applySession(boardId, registration)
        runtimes.get(boardId)?.bridge.sync()
      }
    },
    refreshSubagents(boardId) {
      const registration = registeredSessions.get(boardId)
      if (registration !== undefined) pushSubagents(boardId, registration)
    },
    bridgeOf: (boardId) => runtimes.get(boardId)?.bridge,
    get bridge() {
      return activeBoardId === undefined ? undefined : runtimes.get(activeBoardId)?.bridge
    },
    setLocale(next) {
      locale = next
      activation.locale.setLocale(next)
    },
    dispose() {
      for (const runtime of runtimes.values()) runtime.bridge.dispose()
      runtimes.clear()
      types.dispose()
      activation.dispose()
      rootCwd.clear()
    },
  }

  // 右栏宿主通常先于第一个 App effect 完成激活；把已登记的板块一次性挂上。
  for (const board of registeredBoards.values()) host.registerBoard(board)
  if (activeBoardId === undefined && registeredBoards.size > 0) {
    activeBoardId = registeredBoards.keys().next().value
  }
  if (activeBoardId !== undefined) activateBoard(activeBoardId)
  return host
}

/** 取宿主；没激活过的这次激活（幂等，并发调用共用同一次）。失败时 Promise 拒绝，原因进快照。 */
export function ensureSidebarHost(): Promise<SidebarHost> {
  if (snapshot.host !== undefined) return Promise.resolve(snapshot.host)
  if (inflight !== undefined) return inflight
  publish({ host: undefined, loading: true, failure: undefined })
  inflight = build()
    .then((host) => {
      inflight = undefined
      publish({ host, loading: false, failure: undefined })
      return host
    })
    .catch((error: unknown) => {
      inflight = undefined
      publish({ host: undefined, loading: false, failure: describe(error) })
      throw error
    })
  return inflight
}

/** 登记板块；宿主还没激活只更新待挂表，激活后统一建桥。 */
export function registerSidebarBoard(board: SidebarBoard): void {
  registeredBoards.set(board.id, board)
  snapshot.host?.registerBoard(board)
}

/** 壳层可见板块变化；只有 active=true 才切桥。 */
export function setSidebarBoardActive(boardId: string, active: boolean): void {
  if (active) activeBoardId = boardId
  snapshot.host?.setBoardActive(boardId, active)
}

/** 登记板块当前会话；宿主还没激活就先记着。 */
export function setSidebarSession(
  boardId: string,
  sessionId: string | undefined,
  info: SidebarSessionInfo,
): void {
  if (sessionId === undefined || sessionId === '') {
    registeredSessions.delete(boardId)
    snapshot.host?.setSession(boardId, undefined, info)
    return
  }
  registeredSessions.set(boardId, { sessionKey: sessionId, info })
  snapshot.host?.setSession(boardId, sessionId, info)
}

const sameRootLive = (left: SidebarRootLive | undefined, right: SidebarRootLive | undefined): boolean =>
  left?.lastText === right?.lastText && left?.lastTool === right?.lastTool
  && left?.lastToolArgs === right?.lastToolArgs && left?.toolRunning === right?.toolRunning

/**
 * 主会话实时行变了：只重推子代理快照（随带 root），不动会话登记，也不碰插件会话面
 * （实时行不在会话快照的内容签名里，推了也不会让任务树重取）。值没变是 no-op。
 */
export function setSidebarRootLive(boardId: string, rootLive: SidebarRootLive | undefined): void {
  const registration = registeredSessions.get(boardId)
  if (registration === undefined || sameRootLive(registration.info.rootLive, rootLive)) return
  registeredSessions.set(boardId, { ...registration, info: { ...registration.info, rootLive } })
  snapshot.host?.refreshSubagents(boardId)
}

export function setSidebarLocale(next: string): void {
  locale = next
  snapshot.host?.setLocale(next)
}

/** 插件侧自己开了 tab 时的回调（宿主据此展开对应板块右栏）。 */
export function setSidebarOpenHandler(boardId: string, handler: (() => void) | undefined): void {
  if (handler === undefined) openHandlers.delete(boardId)
  else openHandlers.set(boardId, handler)
}

/** 登记（或注销）一个板块右栏的展开状态面：控制器据它回答上游「栏开着吗 / 前台哪页」并代为开关。 */
export function setSidebarPanelState(boardId: string, state: SidebarPanelState | undefined): void {
  if (state === undefined) panelStates.delete(boardId)
  else panelStates.set(boardId, state)
}

/** 登记（或注销）一个板块「重拉子代理台账」的入口：官方任务页的刷新按钮经它触发。 */
export function setSidebarSubagentRefresher(boardId: string, refresh: (() => void) | undefined): void {
  if (refresh === undefined) subagentRefreshers.delete(boardId)
  else subagentRefreshers.set(boardId, refresh)
}

export function getSidebarHost(): SidebarHost | undefined {
  return snapshot.host
}

/**
 * 把一条打开/定位请求交给官方 agent-opens 通道。宿主未就绪时先激活；Go 侧
 * 按会话根解析相对路径，侧栏未连接时请求排队、连接后补发。
 */
export async function pushSidebarOpen(
  boardId: string,
  sessionKey: string,
  kind: 'file' | 'folder' | 'url' | 'locate',
  target: string,
  title = '',
): Promise<void> {
  await ensureSidebarHost()
  await app.GaeaSidebarPushOpen(
    sidebarSessionId(boardId, sessionKey),
    kind,
    target,
    title,
  )
}

/**
 * 用户手势的「树中定位」：经插件自己的服务开一个以该目录为根的文件窗口——与上游收到
 * agent-opens 的 folder 帧后所做的是同一个调用。
 *
 * 不走 agent-opens 推送：那条通道被插件的 agentOpenTools 偏好挡着（上游缺省关，本意是
 * 「模型发起的打开」的开关），拿它送用户手势会在缺省设置下静默失效——文件页打开了，
 * 定位却没发生。
 *
 * @param folder 工作区相对目录；插件按会话工作根解析成资源地址（fileAddress），宿主半的
 *   文件路由只放行会话根以内的路径。
 */
export async function openSidebarFolder(boardId: string, sessionKey: string, folder: string): Promise<void> {
  await ensureSidebarHost()
  const service = getSidebarHost()?.activation.ctx.get('betterSidebar') as
    { openTab?(seed: Record<string, unknown>, scope: unknown): void } | undefined
  if (typeof service?.openTab !== 'function') throw new Error('[betterSidebar] 官方产物没有 betterSidebar 服务')
  service.openTab(
    { type: 'editor', path: folder, id: `editor:${folder}`, meta: { dir: true } },
    { sessionId: sidebarSessionId(boardId, sessionKey) },
  )
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** React 消费入口：宿主 / 激活中 / 失败原因。快照引用只在状态变化时换。 */
export function useSidebarHost(): SidebarHostSnapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}

/** 仅测试用：卸掉宿主并清空登记。 */
export function disposeSidebarHostForTests(): void {
  inflight = undefined
  activeBoardId = undefined
  registeredBoards.clear()
  registeredSessions.clear()
  openHandlers.clear()
  panelStates.clear()
  subagentRefreshers.clear()
  const host = snapshot.host
  publish(IDLE)
  host?.dispose()
}
