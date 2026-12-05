// 右栏原生的「tab 类型注册表 + tab 控制器」。
// 在 DSH 里右栏属于宿主：插件只登记 tab 类型（sidebarRightTabs.register），开 / 关 / 聚焦
// tab 都经控制器（ctx.sidebarRight）。gaea 当宿主，这一面就由这里提供；
// gaea 右栏的 tab 条状态源是 lib/paneTabs，两者经 paneBridge.ts 双向对账，正文与标题
// chip 由 PluginTabStack.tsx 从插件的槽位登记里取出来渲染。
//
// 记录形状是插件体读取的契约（native/tab-adapter.tsx 的 NativeTabInfo）：
// id / kind / title / contentId / visible / navigation{address, params, revision} / signal。
// contentId 在资源 tab 上就是资源地址本身：插件从它读回文件地址、解出编辑器的种子 params
// （上游 native/index.ts 的 fileParamsOf 解析的是 info.tab.contentId，不看 navigation.address）。

export type NativeTabPriority = 'extension' | 'builtin' | 'fallback'

export interface NativeGuideEntry {
  readonly id: string
  readonly order: number
  readonly title: () => string
  readonly description?: () => string
  readonly icon?: unknown
}

export interface NativeTabType {
  readonly id: string
  readonly kind: string
  /** 多实例类型每次 open 都开新 tab（侧聊多页模式）；否则同类已开就复用。 */
  readonly multiple?: boolean
  readonly keepMounted?: boolean
  /** 能打开的资源地址通配（如 dsh-resource://file/**）；不声明的类型不认领地址。 */
  readonly patterns?: readonly string[]
  readonly priority?: NativeTabPriority
  readonly canOpen?: (address: string) => boolean
  readonly title: (address: string) => string
  readonly guide?: readonly NativeGuideEntry[]
}

export interface NativeTabRecord {
  readonly sessionId: string
  readonly id: string
  readonly kind: string
  readonly title: string
  readonly contentId: string
  readonly visible: boolean
  readonly navigation: { readonly address: string; readonly params: unknown; readonly revision: number }
  readonly signal: AbortSignal
}

export interface OpenTabRow {
  readonly sessionId: string
  readonly tabId: string
  readonly kind: string
  readonly contentId: string
}

export type NativeCloseHandler = (sessionId: string, tab: { id: string; kind: string; contentId: string }) => void

export interface NativeGuideCard {
  readonly id: string
  readonly kind: string
  /** 贡献这张卡的类型实现 id。 */
  readonly providerId: string
  readonly title: () => string
  readonly description?: () => string
  readonly icon?: unknown
}

export interface NativeTabRegistry {
  register(definition: NativeTabType): () => void
  /** 会认领某个地址的类型，优者在前：优先级档 → 命中的通配更长 → 登记先后。 */
  candidates(address: string): readonly { readonly id: string; readonly kind?: string }[]
  /** 宿主引导卡清单：全部类型的 guide 条目摊平（插件的引导目录与设置分区读它）。 */
  guide(): readonly NativeGuideCard[]
  /** 宿主面。 */
  types(): readonly NativeTabType[]
  typeByKind(kind: string): NativeTabType | undefined
  /** 官方插件兼容别名：按 kind 取类型（如 subagentchat 能力探测）。 */
  get(kind: string): NativeTabType | undefined
  typeById(id: string): NativeTabType | undefined
  subscribe(listener: () => void): () => void
}

export interface NativeOpenOptions {
  params?: unknown
  revealIfOpened?: boolean
  preferNewPane?: boolean
  /**
   * 页类 tab 的恢复身份。上游公开接口没有这项（页类 contentId 通常由宿主 mint），
   * gaea 从持久化快照重建时为同一个侧聊 / 页签保留原 contentId，插件内存中的
   * occurrence 绑定才能重新认回。
   */
  contentId?: string
}

export interface SidebarRightController {
  openTabs: { getSnapshot(): readonly OpenTabRow[]; subscribe(listener: () => void): () => void }
  /** tab 被移除前先跑同类的 close handler；handler 抛错即否决这次关闭。 */
  registerCloseHandler(kind: string, handler: NativeCloseHandler): () => void
  openTab(kind: string, options?: NativeOpenOptions): void
  openResource(address: string, options?: NativeOpenOptions): void
  close(tabId: string): void
  closeIn(sessionId: string, tabId: string): void
  focus(tabId: string): void
  /**
   * 宿主面：只让这一个 tab 可见；undefined = 全部收起（宿主自己的面板被激活时——
   * 插件的页类只是 gaea 右栏 tab 条的一部分，浏览器 / CAD 这些页在前台时插件页都是 parked）。
   * 要让一个不存在的 tab 可见是 no-op。
   */
  setActive(tabId: string | undefined): void
  /** 当前在屏的席位会话；undefined = 没挂任何席位。 */
  mounted: { getSnapshot(): string | undefined; subscribe(listener: () => void): () => void }
  /** 宿主面。 */
  setMounted(sessionId: string | undefined): void
  tabsOf(sessionId: string): readonly NativeTabRecord[]
  activeTabOf(sessionId: string): NativeTabRecord | undefined
  /** 只保留这些会话的 tab（会话被删后不留悬空记录）。 */
  retainSessions(live: ReadonlySet<string>): void
  version(): number
  subscribe(listener: () => void): () => void
}

interface Seat {
  tabs: NativeTabRecord[]
  counter: number
}

const PRIORITY_BAND: Record<NativeTabPriority, number> = { extension: 0, builtin: 1, fallback: 2 }

/** 通配 → 正则：`**` 跨 / 匹配，`*` 匹配单段。 */
export function globToRegExp(pattern: string): RegExp {
  let source = ''
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index]
    if (char === '*') {
      if (pattern[index + 1] === '*') {
        if (pattern[index + 2] === '/') {
          source += '(?:.*/)?'
          index += 2
        } else {
          source += '.*'
          index += 1
        }
      } else {
        source += '[^/]*'
      }
    } else {
      source += char.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`^${source}$`)
}

const globCache = new Map<string, RegExp>()
const globOf = (pattern: string): RegExp => {
  const cached = globCache.get(pattern)
  if (cached !== undefined) return cached
  const created = globToRegExp(pattern)
  globCache.set(pattern, created)
  return created
}

let instanceCounter = 0
const freshId = (): string => {
  instanceCounter += 1
  return `${Date.now().toString(36)}-${instanceCounter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** 资源地址的 `#L131` / `#L131-L200` 行锚点（DSH 的 markdown 文件链接文法）。 */
const LINE_FRAGMENT = /#L([1-9]\d{0,8})(?:-L?[1-9]\d{0,8})?$/i

/**
 * 开资源地址时随记录下发的种子 params：地址带行锚点就给 line（上游 fileParamsOf 的注释写明
 * `#L` 形式是宿主解析片段后经 navigation.params.line 下发的；`path:131` 形式由插件自己从
 * 地址里解）。调用方显式给的 params 优先。
 */
function resourceParamsOf(address: string, explicit: unknown): unknown {
  const fragment = LINE_FRAGMENT.exec(address)
  const seed = fragment === null ? {} : { line: Number(fragment[1]) }
  if (explicit === undefined || explicit === null) return fragment === null ? undefined : seed
  if (typeof explicit !== 'object' || Array.isArray(explicit)) return explicit
  return { ...seed, ...(explicit as Record<string, unknown>) }
}

export function createNativeTabRegistry(): NativeTabRegistry {
  const types: NativeTabType[] = []
  const listeners = new Set<() => void>()
  const notify = (): void => {
    for (const listener of [...listeners]) listener()
  }
  return {
    register(definition) {
      if (types.some((type) => type.id === definition.id)) {
        throw new Error(`sidebarRightTabs: duplicate tab type id "${definition.id}"`)
      }
      types.push(definition)
      notify()
      return () => {
        const index = types.indexOf(definition)
        if (index >= 0) types.splice(index, 1)
        notify()
      }
    },
    candidates(address) {
      const hits: Array<{ type: NativeTabType; band: number; longest: number; order: number }> = []
      types.forEach((type, order) => {
        if (type.patterns === undefined) return
        let longest = -1
        for (const pattern of type.patterns) {
          if (globOf(pattern).test(address)) longest = Math.max(longest, pattern.length)
        }
        if (longest < 0) return
        if (type.canOpen !== undefined) {
          try {
            if (!type.canOpen(address)) return
          } catch {
            return
          }
        }
        hits.push({ type, band: PRIORITY_BAND[type.priority ?? 'builtin'], longest, order })
      })
      hits.sort((a, b) => a.band - b.band || b.longest - a.longest || a.order - b.order)
      return hits.map((hit) => ({ id: hit.type.id, kind: hit.type.kind }))
    },
    guide: () => types.flatMap((type) => (type.guide ?? []).map((entry) => ({
      id: entry.id,
      kind: type.kind,
      providerId: type.id,
      title: entry.title,
      ...(entry.description === undefined ? {} : { description: entry.description }),
      ...(entry.icon === undefined ? {} : { icon: entry.icon }),
    }))),
    types: () => [...types],
    typeByKind: (kind) => types.find((type) => type.kind === kind),
    get: (kind) => types.find((type) => type.kind === kind),
    typeById: (id) => types.find((type) => type.id === id),
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export function createSidebarRight(registry: NativeTabRegistry): SidebarRightController {
  const seats = new Map<string, Seat>()
  const aborts = new Map<string, AbortController>()
  const closeHandlers = new Map<string, Set<NativeCloseHandler>>()
  const listeners = new Set<() => void>()
  const mountedListeners = new Set<() => void>()
  let rowsCache: OpenTabRow[] | null = null
  let mounted: string | undefined
  let version = 0

  const notify = (): void => {
    rowsCache = null
    version += 1
    for (const listener of [...listeners]) listener()
  }
  const keyOf = (sessionId: string, tabId: string): string => `${sessionId}::${tabId}`
  const seatOf = (sessionId: string): Seat => {
    const existing = seats.get(sessionId)
    if (existing !== undefined) return existing
    const created: Seat = { tabs: [], counter: 0 }
    seats.set(sessionId, created)
    return created
  }

  const createTab = (
    sessionId: string,
    kind: string,
    title: string,
    address: string,
    params: unknown,
    restoredContentId?: string,
  ): NativeTabRecord => {
    const seat = seatOf(sessionId)
    seat.counter += 1
    const id = `tab${seat.counter}`
    const controller = new AbortController()
    aborts.set(keyOf(sessionId, id), controller)
    for (const tab of seat.tabs) {
      if (tab.visible) seat.tabs[seat.tabs.indexOf(tab)] = { ...tab, visible: false }
    }
    const record: NativeTabRecord = {
      sessionId,
      id,
      kind,
      title,
      // 资源 tab 的身份 = 资源地址（DSH 宿主如此）：插件从 contentId 读回文件地址再解出种子
      // params（fileParamsOf 解析的是 info.tab.contentId）。发随机 id 它就认不出路径，编辑器
      // 会退成「无路径的文件管理器」。页类 tab 每次打开是一个新身份。
      contentId: address !== ''
        ? address
        : restoredContentId !== undefined
          && restoredContentId !== ''
          && !seat.tabs.some((tab) => tab.contentId === restoredContentId)
          ? restoredContentId
          : freshId(),
      visible: true,
      navigation: { address, params, revision: 0 },
      signal: controller.signal,
    }
    seat.tabs.push(record)
    return record
  }

  const navigate = (seat: Seat, tab: NativeTabRecord, params: unknown): NativeTabRecord => {
    const index = seat.tabs.indexOf(tab)
    const next: NativeTabRecord = { ...tab, navigation: { address: tab.navigation.address, params: params ?? tab.navigation.params, revision: tab.navigation.revision + 1 } }
    seat.tabs[index] = next
    return next
  }

  /** 只留这一个 tab 可见。 */
  const reveal = (seat: Seat, tabId: string): NativeTabRecord | undefined => {
    const target = seat.tabs.find((tab) => tab.id === tabId)
    if (target === undefined) return undefined
    for (const tab of seat.tabs) {
      if (tab.id !== tabId && tab.visible) seat.tabs[seat.tabs.indexOf(tab)] = { ...tab, visible: false }
    }
    if (!target.visible) seat.tabs[seat.tabs.indexOf(target)] = { ...target, visible: true }
    return seat.tabs.find((tab) => tab.id === tabId)
  }

  const removeTab = (sessionId: string, tabId: string, viaHandler: boolean): boolean => {
    const seat = seats.get(sessionId)
    const tab = seat?.tabs.find((entry) => entry.id === tabId)
    if (seat === undefined || tab === undefined) return false
    if (viaHandler) {
      for (const handler of closeHandlers.get(tab.kind) ?? []) {
        // 抛错 = 否决关闭（未保存草稿刷新失败等）。
        handler(sessionId, { id: tab.id, kind: tab.kind, contentId: tab.contentId })
      }
    }
    seat.tabs.splice(seat.tabs.indexOf(tab), 1)
    aborts.get(keyOf(sessionId, tabId))?.abort()
    aborts.delete(keyOf(sessionId, tabId))
    if (tab.visible && seat.tabs.length > 0) reveal(seat, seat.tabs[seat.tabs.length - 1].id)
    if (seat.tabs.length === 0 && sessionId !== mounted) seats.delete(sessionId)
    return true
  }

  // 快照缓存 rowsCache 在 notify() 里置空：只在状态真的变了之后才重算，
  // 两次变化之间引用稳定——产物把快照交给 useSyncExternalStore，每次返回新数组会让它无限重渲染。
  const openTabsRows = (): OpenTabRow[] => {
    if (rowsCache !== null) return rowsCache
    const rows: OpenTabRow[] = []
    for (const [sessionId, seat] of seats) {
      for (const tab of seat.tabs) rows.push({ sessionId, tabId: tab.id, kind: tab.kind, contentId: tab.contentId })
    }
    rowsCache = rows
    return rows
  }

  const controller: SidebarRightController = {
    openTabs: {
      getSnapshot: () => openTabsRows(),
      subscribe: (listener) => controller.subscribe(listener),
    },
    registerCloseHandler(kind, handler) {
      const set = closeHandlers.get(kind) ?? new Set<NativeCloseHandler>()
      set.add(handler)
      closeHandlers.set(kind, set)
      return () => {
        set.delete(handler)
      }
    },
    openTab(kind, options) {
      if (mounted === undefined) return
      const seat = seatOf(mounted)
      const type = registry.typeByKind(kind)
      if (type?.multiple !== true) {
        const existing = seat.tabs.find((tab) => tab.kind === kind)
        if (existing !== undefined) {
          if (options?.revealIfOpened === false) return
          navigate(seat, existing, options?.params)
          reveal(seat, existing.id)
          notify()
          return
        }
      }
      createTab(mounted, kind, type?.title('') ?? kind, '', options?.params, options?.contentId)
      notify()
    },
    openResource(address, options) {
      if (mounted === undefined) return
      const seat = seatOf(mounted)
      const existing = seat.tabs.find((tab) => tab.navigation.address === address)
      if (existing !== undefined) {
        if (options?.revealIfOpened === false) return
        navigate(seat, existing, options?.params)
        reveal(seat, existing.id)
        notify()
        return
      }
      const claimed = registry.candidates(address)[0]
      if (claimed === undefined) return
      const type = registry.typeById(claimed.id)
      createTab(mounted, type?.kind ?? claimed.kind ?? '', type?.title(address) ?? address, address, resourceParamsOf(address, options?.params))
      notify()
    },
    close(tabId) {
      if (mounted === undefined) return
      if (removeTab(mounted, tabId, true)) notify()
    },
    closeIn(sessionId, tabId) {
      if (removeTab(sessionId, tabId, true)) notify()
    },
    focus(tabId) {
      if (mounted === undefined) return
      const seat = seats.get(mounted)
      if (seat === undefined) return
      if (reveal(seat, tabId) === undefined) return
      notify()
    },
    setActive(tabId) {
      if (mounted === undefined) return
      const seat = seats.get(mounted)
      if (seat === undefined) return
      const before = [...seat.tabs]
      if (tabId === undefined) {
        for (const tab of seat.tabs) {
          if (tab.visible) seat.tabs[seat.tabs.indexOf(tab)] = { ...tab, visible: false }
        }
      } else if (reveal(seat, tabId) === undefined) {
        return
      }
      // 只有可见性真的变了才通知：对账层每次 paneTabs 变化都会调到这里。
      if (seat.tabs.some((tab, index) => tab !== before[index])) notify()
    },
    mounted: {
      getSnapshot: () => mounted,
      subscribe: (listener) => {
        mountedListeners.add(listener)
        return () => {
          mountedListeners.delete(listener)
        }
      },
    },
    setMounted(sessionId) {
      if (sessionId === mounted) return
      mounted = sessionId
      for (const listener of [...mountedListeners]) listener()
      notify()
    },
    tabsOf: (sessionId) => seats.get(sessionId)?.tabs ?? [],
    activeTabOf: (sessionId) => seats.get(sessionId)?.tabs.find((tab) => tab.visible),
    retainSessions(live) {
      let dropped = false
      for (const sessionId of [...seats.keys()]) {
        if (live.has(sessionId) || sessionId === mounted) continue
        for (const tab of seats.get(sessionId)?.tabs ?? []) {
          aborts.get(keyOf(sessionId, tab.id))?.abort()
          aborts.delete(keyOf(sessionId, tab.id))
        }
        seats.delete(sessionId)
        dropped = true
      }
      if (dropped) notify()
    },
    version: () => version,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
  return controller
}
