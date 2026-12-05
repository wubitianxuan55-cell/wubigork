// paneBridge — gaea 右栏 tab 条（lib/paneTabs）与官方插件右栏控制器（./sidebarRight）的对账层。
//
// 在 DSH 里右栏属于宿主：插件只登记 tab 类型，开 / 关 / 聚焦都经宿主控制器
// （ctx.sidebarRight）。gaea 当宿主，tab 条的状态源是 paneTabs（按会话持久化；欢迎卡、
// 命令面板、交付卡都往里开 tab），插件控制器是它在插件那一侧的镜像。两边各有自己的
// 写入方，这里做双向对账：
//
//   paneTabs → 控制器  gaea 开 / 关 tab、切会话、切激活（用户点 gaea 的 tab 条、
//                      命令面板、交付卡……）。此时 paneTabs 是事实源：控制器里对不上的
//                      记录关掉，缺的补上。
//   控制器 → paneTabs  插件自己开 / 关 / 聚焦（文件树点文件、diff 页展开、插件内关闭）。
//                      此时控制器是事实源。
//
// 自己写进去的变化会立刻触发两个 store 的订阅，用 applying 挡掉回声；一次对账结束时
// 两边已经一致，不需要再让另一方向跑一遍。
//
// 身份（一个会话内）：
//   页类   files / git / sidechat / subagent / diff = 类型 kind，同类一条
//          （multiple 类型按开启顺序一一配对）；
//   文件类 = dsh-resource://file/… 地址（address.ts，与插件拼法一致）；拼写不同但指向
//          同一文件的地址也认作同一个（相对 / 绝对两种写法、分隔符、大小写）。
//
// 关闭一律先过控制器：插件登记的关闭钩子（编辑器草稿落盘等）抛错即否决这次关闭。
// gaea 自己的面板（浏览器 / UI / CAD / 图面 / 子代理会话）不在控制器里，不参与对账；
// 例外是 CAD / 图面被插件以文件地址打开时（host.ts 登记的类型认领了 dwg / dxf / drawio），
// 那条控制器记录与右栏的视图 tab 配成一对，用户在 gaea 这边关掉视图 tab 时记录一并关。
//
// 类型注册表认不出的控制器记录（插件被用户停用的页类型留下的）这里不动：既不给它开
// paneTabs tab，也不替用户关。

import { fileAddressFor, parseFileAddress, sessionFileAddress } from './address'
import {
  sidebarSessionId,
  type SidebarBoard,
  type SidebarPaneTabLike,
} from './board'
import type { NativeActivePage, NativeTabRecord, NativeTabRegistry, SidebarRightController } from './sidebarRight'
import { navigationParamsOfPaneTab, paneMetaOfNative } from './tabParams'
import { allPaneTabs, focusedPaneActive } from '../lib/paneTabs'

/** 插件自己的页类在 paneTabs 里的视图 id 前缀（类型 kind 直接跟在后面）。 */
export const PLUGIN_VIEW_PREFIX = 'dsh-better-sidebar:'
/** gaea 自己画文件预览的类型（host.ts 登记进插件类型注册表）：文件 tab 由 FilePreview 画。 */
export const GAEA_PREVIEW_KIND = 'gaea-preview'
/** gaea 的面板类文件类型：kind → 右栏视图 id（dwg / dxf → CAD 图纸，drawio → 图面）。 */
export const GAEA_FILE_VIEW_KINDS: Readonly<Record<string, string>> = { cad: 'cad', drawio: 'drawio' }
/** gaea 内置视图 id 与插件页类型的对应：上游 files 页被插件接管，git 是插件自己的页。 */
const BUILTIN_PAGE_KINDS: Readonly<Record<string, string>> = { files: 'files', git: 'git' }

/**
 * gaea 自己画预览的扩展名 = 上游编辑器让给宿主的那批里，gaea 的 FilePreview 真能画的
 * （Office 文档 / PDF / 图片）。上游让出来的其余几个（csv / tsv / fods / ppt）由
 * host.ts 登记的类型交还给插件编辑器，所以右栏的文件 tab 只分这两类。
 */
export const HOST_PREVIEW_EXTS: ReadonlySet<string> = new Set([
  'doc', 'docx', 'xls', 'xlsx', 'pptx', 'pdf',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico',
])

type Identity =
  | { readonly type: 'page'; readonly kind: string }
  | { readonly type: 'resource'; readonly key: string }
  | { readonly type: 'subagent'; readonly ref: string }

const SUBAGENT_CHAT_PREFIX = 'dsh-resource://subagentchat/session/'

/** 官方 subagentchat 资源地址里的子代理 ref。 */
export function subagentChatRefOf(address: string): string | undefined {
  if (!address.startsWith(SUBAGENT_CHAT_PREFIX)) return undefined
  try {
    const value = decodeURIComponent(address.slice(SUBAGENT_CHAT_PREFIX.length).split(/[?#]/)[0])
    return value === '' ? undefined : value
  } catch {
    return undefined
  }
}

export function subagentChatAddress(ref: string): string {
  return `${SUBAGENT_CHAT_PREFIX}${encodeURIComponent(ref)}`
}

export function pageKindOfViewId(viewId: string | undefined): string | undefined {
  if (viewId === undefined) return undefined
  const builtin = BUILTIN_PAGE_KINDS[viewId]
  if (builtin !== undefined) return builtin
  if (!viewId.startsWith(PLUGIN_VIEW_PREFIX)) return undefined
  const kind = viewId.slice(PLUGIN_VIEW_PREFIX.length)
  return kind === '' ? undefined : kind
}

/** 页类在 paneTabs 里的视图 id。 */
export function viewIdOfPageKind(kind: string): string | undefined {
  const builtin = Object.keys(BUILTIN_PAGE_KINDS).find((id) => BUILTIN_PAGE_KINDS[id] === kind)
  if (builtin !== undefined) return builtin
  return kind === '' ? undefined : `${PLUGIN_VIEW_PREFIX}${kind}`
}

export function isHostPreviewPath(path: string): boolean {
  const dot = path.lastIndexOf('.')
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (dot <= slash + 1 || dot === path.length - 1) return false
  return HOST_PREVIEW_EXTS.has(path.slice(dot + 1).toLowerCase())
}

/**
 * 正文由官方插件画的 pane tab：插件的页类，或没被 gaea 认领的文件。
 * `nativeKind` 是控制器最终认领到的类型；它比扩展名更权威——例如文学没有 CAD
 * 视图时，dwg 会被 fallback 认成 gaea-preview，必须回到 FilePreview 而不是画空栈。
 */
export function isPluginBodyTab(tab: SidebarPaneTabLike, nativeKind?: string): boolean {
  if (tab.kind === 'view') return pageKindOfViewId(tab.viewId) !== undefined
  if (nativeKind !== undefined) return nativeKind !== GAEA_PREVIEW_KIND
  return tab.path !== undefined && tab.path !== '' && !isHostPreviewPath(tab.path)
}

/** 把 `/` 分隔的绝对路径折叠 `.` 与 `..`（不越过盘符段、不越过根）。 */
function normalizeAbsolute(folded: string): string {
  const unc = folded.startsWith('//')
  const out: string[] = []
  for (const segment of (unc ? folded.slice(2) : folded).split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      const last = out[out.length - 1]
      if (last === undefined || /^[A-Za-z]:$/.test(last)) continue
      out.pop()
      continue
    }
    out.push(segment)
  }
  const prefix = unc ? '//' : folded.startsWith('/') && !/^[A-Za-z]:/.test(folded) ? '/' : ''
  return prefix + out.join('/')
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[A-Za-z]:[/\\]/.test(path) || path.startsWith('\\\\')
}

/** 会话作用域地址 → 按 cwd 展开的绝对路径（小写、`/` 分隔），只用来判「同一个文件」。 */
function resolvedKeyOf(key: string, cwd: string | undefined): string {
  const path = (parseFileAddress(key)?.path ?? '').replace(/\\/g, '/')
  if (isAbsolutePath(path)) return normalizeAbsolute(path).toLowerCase()
  const root = (cwd ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
  return normalizeAbsolute(`${root}/${path}`).toLowerCase()
}

export interface PaneBridgeOptions {
  /** 板块页签状态源与专用文件视图；办公 / 文学各一条桥。 */
  board: SidebarBoard
  controller: SidebarRightController
  registry: NativeTabRegistry
  /** 只有壳层当前可见的板块才广播对账，避免两份 App keepAlive 时互相关页签。 */
  isActive?: () => boolean
  /** 会话的工作根：地址里的相对路径按它解析。 */
  cwdOf: (sessionId: string) => string | undefined
  /** 右栏视图 id 的显示名（gaea 注册表里的 label）。 */
  labelOf: (viewId: string) => string | undefined
  /** 插件侧自己开了一个新 tab（右栏收起时宿主据此展开）。 */
  onPluginOpen?: () => void
  /** 对账中吞掉的异常（关闭钩子否决后的补对账失败等），宿主记日志用。 */
  onError?: (error: unknown) => void
}

export interface PaneBridge {
  /** paneTabs tab 对应的控制器记录；不是插件 tab 或还没对上时回 undefined。 */
  nativeTabOf(paneId: string): NativeTabRecord | undefined
  /**
   * 右栏此刻的前台页（控制器回答上游「读者在看哪一页」用）。插件页回它对应的控制器
   * 记录 id 与页类型；gaea 自己的面板回 paneTabs tab id 与 `gaea-preview`（文件
   * 预览）或 `view:<视图 id>`。一页都没有回 undefined。
   */
  activeFace(): NativeActivePage | undefined
  /**
   * 用户在 gaea 的 tab 条上关一个 tab。插件 tab 先过控制器的关闭钩子——钩子抛错即
   * 否决（异常原样抛给调用方，tab 保留）；成功后由控制器那侧的对账把 paneTabs 的 tab
   * 关掉。非插件 tab 直接关。
   */
  close(paneId: string): void
  /** 立即对账一次（宿主激活完成后调）。 */
  sync(): void
  dispose(): void
}

export function createPaneBridge(options: PaneBridgeOptions): PaneBridge {
  const { board, controller, registry } = options
  const { paneStore } = board
  const isActive = (): boolean => options.isActive?.() ?? true
  /** 会话 → (paneTabs tab id → 控制器 tab id)。 */
  const links = new Map<string, Map<string, string>>()
  let applying = false
  let disposed = false
  let paneSignature = ''

  const report = (error: unknown): void => {
    options.onError?.(error)
  }

  /** 跑一步对账；回声（自己写进去的变化触发的订阅）被 applying 挡掉。 */
  const run = (step: () => void): void => {
    if (disposed || applying) return
    applying = true
    try {
      step()
    } catch (error) {
      report(error)
    } finally {
      applying = false
    }
  }

  const linksOf = (sessionId: string): Map<string, string> => {
    let map = links.get(sessionId)
    if (map === undefined) {
      map = new Map()
      links.set(sessionId, map)
    }
    return map
  }
  const paneIdOfNative = (sessionId: string, nativeId: string): string | undefined => {
    for (const [paneId, linked] of linksOf(sessionId)) {
      if (linked === nativeId) return paneId
    }
    return undefined
  }

  const isPageKind = (kind: string): boolean => {
    if (kind === GAEA_PREVIEW_KIND || kind in board.nativeFileViews) return false
    return registry.typeByKind(kind) !== undefined
  }

  /** 把任意文件地址归一成会话作用域的键（absolute 作用域的旧写法也并进来）。 */
  const resourceKeyOf = (address: string, sessionId: string): string | undefined => {
    const parsed = parseFileAddress(address)
    if (parsed === undefined) return undefined
    return sessionFileAddress(sessionId, parsed.path)
  }

  const identityOfPaneTab = (tab: SidebarPaneTabLike, sessionId: string, cwd: string | undefined): Identity | undefined => {
    if (tab.kind === 'view') {
      if (tab.viewId === 'subagent' && tab.meta?.subagentRef !== undefined && tab.meta.subagentRef !== '') {
        return { type: 'subagent', ref: tab.meta.subagentRef }
      }
      const kind = pageKindOfViewId(tab.viewId)
      return kind === undefined ? undefined : { type: 'page', kind }
    }
    if (tab.path === undefined || tab.path === '') return undefined
    return { type: 'resource', key: fileAddressFor(sessionId, cwd, tab.path) }
  }

  const identityOfNative = (record: NativeTabRecord, sessionId: string): Identity | undefined => {
    if (record.kind === 'subagentchat') {
      const ref = subagentChatRefOf(record.navigation.address)
      return ref === undefined ? undefined : { type: 'subagent', ref }
    }
    // gaea 的面板类文件类型带着触发它的文件地址，但它的落点是右栏的一个视图 tab（单实例）。
    if (record.kind in board.nativeFileViews) return { type: 'page', kind: record.kind }
    if (record.navigation.address !== '') {
      const key = resourceKeyOf(record.navigation.address, sessionId)
      return key === undefined ? undefined : { type: 'resource', key }
    }
    return isPageKind(record.kind) ? { type: 'page', kind: record.kind } : undefined
  }

  const sameResource = (left: string, right: string, cwd: string | undefined): boolean =>
    left === right || resolvedKeyOf(left, cwd) === resolvedKeyOf(right, cwd)

  const matches = (
    record: NativeTabRecord,
    identity: Identity,
    sessionId: string,
    cwd: string | undefined,
  ): boolean => {
    const native = identityOfNative(record, sessionId)
    if (native === undefined || native.type !== identity.type) return false
    if (native.type === 'page' && identity.type === 'page') return native.kind === identity.kind
    if (native.type === 'resource' && identity.type === 'resource') return sameResource(native.key, identity.key, cwd)
    if (native.type === 'subagent' && identity.type === 'subagent') return native.ref === identity.ref
    return false
  }

  /** 新建一条控制器记录，回它的 id。新建前后各取一次 id 清单，差集就是新建的那条。 */
  const createNative = (
    identity: Identity,
    sessionId: string,
    paneTab: SidebarPaneTabLike,
  ): string | undefined => {
    const before = new Set(controller.tabsOf(sessionId).map((tab) => tab.id))
    const params = navigationParamsOfPaneTab(paneTab)
    if (identity.type === 'page') {
      const contentId = paneTab.meta?.nativeContentId
      controller.openTab(identity.kind, {
        revealIfOpened: false,
        ...(params === undefined ? {} : { params }),
        ...(contentId === undefined || contentId === '' ? {} : { contentId }),
      })
    } else if (identity.type === 'subagent') {
      controller.openResource(subagentChatAddress(identity.ref), {
        revealIfOpened: false,
        ...(params === undefined ? {} : { params }),
      })
    } else {
      controller.openResource(identity.key, {
        revealIfOpened: false,
        ...(params === undefined ? {} : { params }),
      })
    }
    return controller.tabsOf(sessionId).find((tab) => !before.has(tab.id))?.id
  }

  const attachPaneMeta = (paneId: string, meta: ReturnType<typeof paneMetaOfNative>): void => {
    if (meta === undefined) return
    paneStore.getState().updateTabMeta?.(paneId, meta)
  }

  const sameJSON = (left: unknown, right: unknown): boolean =>
    left === right || JSON.stringify(left ?? null) === JSON.stringify(right ?? null)

  /**
   * 控制器记录的导航参数与身份镜像回 pane tab 的附加状态。paneTabs 的持久化只认 meta：页类
   * 重新打开会换种子（diff 页换目标文件、定位到别的行），记录也可能换 contentId（侧聊页的
   * 旧身份不合规时换带官方前缀的新身份）——不跟着写回去，重启后恢复的就是旧种子 / 旧身份。
   * 值没变不写。
   */
  const mirrorMeta = (paneId: string, native: NativeTabRecord | undefined, paneTab: SidebarPaneTabLike | undefined): void => {
    if (native === undefined || paneTab === undefined) return
    const meta = paneMetaOfNative(native)
    if (meta === undefined) return
    const current = paneTab.meta
    if (
      sameJSON(current?.nativeParams, meta.nativeParams)
      && current?.nativeContentId === meta.nativeContentId
      && (meta.url === undefined || current?.url === meta.url)
    ) return
    attachPaneMeta(paneId, meta)
  }

  /** 控制器新开了一条记录 → 在 paneTabs 里建对应的 tab，回 paneTabs tab id。 */
  const createPane = (
    identity: Identity,
    native: NativeTabRecord,
    sessionId: string,
    cwd: string | undefined,
  ): string | undefined => {
    const pane = paneStore.getState()
    const nativeMeta = paneMetaOfNative(native)
    const rawParams = native.navigation.params
    const seededTitle = typeof rawParams === 'object' && rawParams !== null
      ? (rawParams as { title?: unknown }).title
      : undefined
    const title = typeof seededTitle === 'string' && seededTitle.trim() !== '' ? seededTitle : native.title
    // 后台放进来的页（上游 revealIfOpened: false：记录不可见）不抢前台。paneTabs 的开页
    // 动作一律激活新页，所以开完把前台还给原来的 tab。
    const keepFront = native.visible ? null : focusedPaneActive(pane)
    const paneId = placePane(identity, native, sessionId, cwd, title, nativeMeta)
    if (keepFront !== null && paneId !== undefined && paneId !== keepFront) paneStore.getState().activate(keepFront)
    return paneId
  }

  const placePane = (
    identity: Identity,
    native: NativeTabRecord,
    sessionId: string,
    cwd: string | undefined,
    title: string,
    nativeMeta: ReturnType<typeof paneMetaOfNative>,
  ): string | undefined => {
    const pane = paneStore.getState()
    if (identity.type === 'subagent') {
      if (board.openSubagentPane !== undefined) board.openSubagentPane(identity.ref, title)
      else pane.openSubagentPane?.(identity.ref, title)
      const paneId = `sub:${identity.ref}`
      attachPaneMeta(paneId, nativeMeta)
      return paneId
    }
    if (identity.type === 'page') {
      const nativeViewId = board.nativeFileViews[identity.kind]
      if (nativeViewId !== undefined) {
        // 面板类文件：视图 tab 由这里开（与打开链各开一次，paneTabs 按 id 去重），文件本身
        // 交给宿主的打开链（启用可选卡 + 文件请求）。
        pane.openView(nativeViewId, options.labelOf(nativeViewId) ?? native.title)
        attachPaneMeta(`view:${nativeViewId}`, nativeMeta)
        const path = parseFileAddress(native.navigation.address)?.path
        if (path !== undefined) board.openNativeViewFile?.(nativeViewId, path)
        return `view:${nativeViewId}`
      }
      const viewId = viewIdOfPageKind(identity.kind)
      if (viewId === undefined) return undefined
      const label = options.labelOf(viewId) ?? title
      // 多实例页类（侧聊多页模式）：同类每开一次都是一个新 tab。
      if (registry.typeByKind(identity.kind)?.multiple === true) {
        const paneId = pane.openViewInstance?.(viewId, label, nativeMeta)
          ?? (pane.openView(viewId, label), `view:${viewId}`)
        attachPaneMeta(paneId, nativeMeta)
        return paneId
      }
      pane.openView(viewId, label)
      attachPaneMeta(`view:${viewId}`, nativeMeta)
      return `view:${viewId}`
    }
    const path = parseFileAddress(identity.key)?.path
    if (path === undefined || path === '') return undefined
    // paneTabs 里已有同一文件的 tab（拼写不同）就认它，不再开第二个。
    for (const tab of pane.tabs) {
      if (tab.kind !== 'file' || tab.path === undefined || tab.path === '') continue
      if (sameResource(fileAddressFor(sessionId, cwd, tab.path), identity.key, cwd)) {
        attachPaneMeta(tab.id, nativeMeta)
        return tab.id
      }
    }
    pane.openFile(path, native.title)
    const paneId = `file:${path}`
    attachPaneMeta(paneId, nativeMeta)
    return paneId
  }

  // ── paneTabs → 控制器 ──────────────────────────────────────────────
  const applyPane = (): void => {
    if (!isActive()) return
    const pane = paneStore.getState()
    const sessionId = pane.sessionKey === null ? undefined : sidebarSessionId(board.id, pane.sessionKey)
    controller.setMounted(sessionId)
    if (sessionId === undefined) return
    const cwd = options.cwdOf(sessionId)
    const linkMap = linksOf(sessionId)
    const live = new Set(controller.tabsOf(sessionId).map((tab) => tab.id))
    // ① 控制器记录已经不在的映射摘掉（稍后按身份重认或重建）。
    for (const [paneId, nativeId] of [...linkMap]) {
      if (!live.has(nativeId)) linkMap.delete(paneId)
    }
    // ② paneTabs 里已经关掉的 tab：关它的控制器记录。
    const paneIds = new Set(allPaneTabs(pane).map((tab) => tab.id))
    const vetoed = new Set<string>()
    for (const [paneId, nativeId] of [...linkMap]) {
      if (paneIds.has(paneId)) continue
      linkMap.delete(paneId)
      try {
        controller.closeIn(sessionId, nativeId)
      } catch (error) {
        // 关闭钩子否决：记录还在，等这一轮结束后由控制器那侧把这个 tab 补回来。
        report(error)
        vetoed.add(nativeId)
        queueMicrotask(() => run(applyController))
      }
    }
    // ③ 每个插件 tab 认一条控制器记录：先按身份认领没被认的，没有再新建。
    const claimed = new Set(linkMap.values())
    for (const tab of allPaneTabs(pane)) {
      if (linkMap.has(tab.id)) continue
      const identity = identityOfPaneTab(tab, sessionId, cwd)
      if (identity === undefined) continue
      const found = controller.tabsOf(sessionId).find(
        (record) => !claimed.has(record.id) && matches(record, identity, sessionId, cwd),
      )
      const nativeId = found?.id ?? createNative(identity, sessionId, tab)
      if (nativeId === undefined) continue
      linkMap.set(tab.id, nativeId)
      claimed.add(nativeId)
      mirrorMeta(tab.id, controller.tabsOf(sessionId).find((record) => record.id === nativeId), tab)
    }
    // ④ 控制器里多出来的、认得出身份的记录（paneTabs 没有对应的）：这一轮 paneTabs 是
    //    事实源，关掉。认不出身份的（插件被停用的页类型）与刚被钩子否决的不动。
    for (const record of controller.tabsOf(sessionId)) {
      if (claimed.has(record.id) || vetoed.has(record.id) || identityOfNative(record, sessionId) === undefined) continue
      try {
        controller.closeIn(sessionId, record.id)
      } catch (error) {
        report(error)
      }
    }
    // ⑤ 可见性：前台 tab 是插件 tab 就亮它，否则插件的页全部收起。
    const focusedActive = focusedPaneActive(pane)
    const active = allPaneTabs(pane).find((tab) => tab.id === focusedActive)
    controller.setActive(active === undefined ? undefined : linkMap.get(active.id))
  }

  // ── 控制器 → paneTabs ──────────────────────────────────────────────
  const applyController = (): void => {
    if (!isActive()) return
    const sessionId = controller.mounted.getSnapshot()
    const pane = paneStore.getState()
    const paneSessionId = pane.sessionKey === null ? undefined : sidebarSessionId(board.id, pane.sessionKey)
    // 席位还没跟上 paneTabs 的会话（切会话时 paneTabs 那侧的对账会先把席位切过去）。
    if (sessionId === undefined || sessionId !== paneSessionId) return
    const cwd = options.cwdOf(sessionId)
    const linkMap = linksOf(sessionId)
    const nativeTabs = controller.tabsOf(sessionId)
    const live = new Set(nativeTabs.map((tab) => tab.id))
    // 记录已没了的映射这里不摘：② 靠它找到要关的那个 paneTabs tab。
    const paneIds = new Set(allPaneTabs(pane).map((tab) => tab.id))
    const claimed = new Set(linkMap.values())
    // ① 控制器记录没有对应的 paneTabs tab：先认已有的（身份相同），没有再开。
    let opened = false
    for (const record of nativeTabs) {
      if (claimed.has(record.id)) continue
      const identity = identityOfNative(record, sessionId)
      if (identity === undefined) continue
      let existing: SidebarPaneTabLike | undefined
      for (const tab of allPaneTabs(pane)) {
        if (linkMap.has(tab.id)) continue
        const candidate = identityOfPaneTab(tab, sessionId, cwd)
        if (candidate !== undefined && matches(record, candidate, sessionId, cwd)) {
          existing = tab
          break
        }
      }
      if (existing !== undefined) {
        linkMap.set(existing.id, record.id)
        claimed.add(record.id)
        continue
      }
      const paneId = createPane(identity, record, sessionId, cwd)
      if (paneId === undefined) continue
      linkMap.set(paneId, record.id)
      claimed.add(record.id)
      opened = true
    }
    // ①′ 记录的导航参数 / 身份有变的，镜像回 pane tab 的持久化状态（见 mirrorMeta）。
    const linked = allPaneTabs(pane)
    for (const record of nativeTabs) {
      const linkedPaneId = paneIdOfNative(sessionId, record.id)
      if (linkedPaneId === undefined) continue
      mirrorMeta(linkedPaneId, record, linked.find((tab) => tab.id === linkedPaneId))
    }
    // ② paneTabs tab 的控制器记录没了（插件侧关的）：关 paneTabs 的 tab。
    for (const [paneId, nativeId] of [...linkMap]) {
      if (live.has(nativeId)) continue
      linkMap.delete(paneId)
      if (paneIds.has(paneId)) pane.close(paneId)
    }
    // ③ 可见性：插件聚焦的那个 tab 成为 paneTabs 的前台 tab。
    const active = controller.activeTabOf(sessionId)
    const activePaneId = active === undefined ? undefined : paneIdOfNative(sessionId, active.id)
    const current = paneStore.getState()
    if (
      activePaneId !== undefined && activePaneId !== current.active
      && allPaneTabs(current).some((tab) => tab.id === activePaneId)
    ) {
      current.activate(activePaneId)
    }
    if (opened) options.onPluginOpen?.()
  }

  const signatureOf = (pane: ReturnType<SidebarBoard['paneStore']['getState']>): string =>
    `${pane.sessionKey ?? ''}|${pane.active ?? ''}|${'splitActive' in pane ? pane.splitActive ?? '' : ''}|${'focusedPane' in pane ? pane.focusedPane : ''}|${allPaneTabs(pane).map((tab) => tab.id).join(',')}`

  paneSignature = signatureOf(paneStore.getState())
  const unsubscribePane = paneStore.subscribe(() => {
    const pane = paneStore.getState()
    const signature = signatureOf(pane)
    if (signature === paneSignature) return // 只有 reloadTicks 之类变了，结构没动
    paneSignature = signature
    run(applyPane)
  })
  const unsubscribeController = controller.subscribe(() => run(applyController))

  return {
    nativeTabOf(paneId) {
      const paneSessionKey = paneStore.getState().sessionKey
      if (paneSessionKey === null) return undefined
      const sessionId = sidebarSessionId(board.id, paneSessionKey)
      const nativeId = linksOf(sessionId).get(paneId)
      if (nativeId === undefined) return undefined
      return controller.tabsOf(sessionId).find((tab) => tab.id === nativeId)
    },
    activeFace() {
      const pane = paneStore.getState()
      if (pane.sessionKey === null) return undefined
      const focusedActive = focusedPaneActive(pane)
      const tab = allPaneTabs(pane).find((entry) => entry.id === focusedActive)
      if (tab === undefined) return undefined
      const sessionId = sidebarSessionId(board.id, pane.sessionKey)
      const nativeId = links.get(sessionId)?.get(tab.id)
      if (nativeId !== undefined) {
        const native = controller.tabsOf(sessionId).find((record) => record.id === nativeId)
        if (native !== undefined) return { id: native.id, kind: native.kind }
      }
      // 还没对上控制器记录的（对账没跑到的这一拍，或 gaea 自己的面板）：按 tab 自己认页类型。
      if (tab.kind === 'view') {
        return { id: tab.id, kind: pageKindOfViewId(tab.viewId) ?? `view:${tab.viewId ?? ''}` }
      }
      return { id: tab.id, kind: isPluginBodyTab(tab) ? 'editor' : GAEA_PREVIEW_KIND }
    },
    close(paneId) {
      const pane = paneStore.getState()
      const sessionId = pane.sessionKey === null ? undefined : sidebarSessionId(board.id, pane.sessionKey)
      const nativeId = sessionId === undefined ? undefined : linksOf(sessionId).get(paneId)
      // 非插件 tab 直接关；插件 tab 只经控制器（钩子抛错即否决，异常交给调用方）。
      if (sessionId === undefined || nativeId === undefined) {
        pane.close(paneId)
        return
      }
      controller.close(nativeId)
      // 控制器席位不在当前会话上时 close 是 no-op（钩子没跑）：如实直接关 paneTabs。
      if (controller.tabsOf(sessionId).some((tab) => tab.id === nativeId)) pane.close(paneId)
    },
    sync() {
      run(applyPane)
    },
    dispose() {
      disposed = true
      unsubscribePane()
      unsubscribeController()
      links.clear()
    },
  }
}
