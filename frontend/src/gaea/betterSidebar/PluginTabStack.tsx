// PluginTabStack — gaea 右栏里承载官方插件 tab 正文的那一层，外加 tab 条上的标题 chip。
//
// 在 DSH 里这两样由宿主画：tab 类型登记的正文（槽位 sidebar.right.pane.tab）与标题
// （sidebar.right.pane.tab.title），宿主按「这个 tab 属于哪个类型」挑出登记，把框架补的
// 那个 prop——useTabInfo——一并交给它。gaea 当宿主，这两样就落在这里。
//
// keepMounted：上游类型全带 keepMounted（DSH 0.1.7 起访问过的正文切走不卸载），插件的
// React 状态（树展开、滚动位、没保存的草稿）靠它活着。所以栈里每个插件 tab 一层，切走的
// 层只是 display:none；前台是 gaea 自己的面板时整栈隐藏但保持挂载。parked 的层要把
// visible=false 交给插件——它据此停轮询。
import { createElement, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import type { SidebarPaneStoreLike, SidebarPaneTabLike } from './board'
import { GAEA_PREVIEW_KIND, PLUGIN_VIEW_PREFIX, isPluginBodyTab } from './paneBridge'
import { ensureSidebarHost, useSidebarHost, type SidebarHost } from './host'
import type { NativeTabRecord } from './sidebarRight'

/** 插件体读的 tab 记录（上游 native/tab-adapter.tsx 的 NativeTabInfo）。记录是控制器里
 * 不可变的对象，包装对象按记录缓存——useTabInfo 的快照在两次变化之间必须引用稳定。 */
interface NativeTabInfo {
  readonly tab: NativeTabRecord
}
const infoCache = new WeakMap<NativeTabRecord, NativeTabInfo>()
function tabInfoOf(record: NativeTabRecord): NativeTabInfo {
  let info = infoCache.get(record)
  if (info === undefined) {
    info = { tab: record }
    infoCache.set(record, info)
  }
  return info
}

/** 框架补给每个 tab 正文 / 标题的 prop（上游 NativeBodyFrameworkProps）。 */
type SlottedComponent = ComponentType<Record<string, unknown>>

/** paneTabs tab 对应的控制器记录；控制器一变就重渲染。 */
function useNativeTab(
  host: SidebarHost,
  paneStore: SidebarPaneStoreLike,
  scope: string,
  paneId: string,
): NativeTabRecord | undefined {
  const controller = host.activation.sidebarRight
  const sessionId = useSyncExternalStore(
    paneStore.subscribe,
    () => paneStore.getState().sessionKey,
    () => paneStore.getState().sessionKey,
  )
  useSyncExternalStore(controller.subscribe, controller.version)
  if (sessionId === null) return undefined
  return host.bridgeOf(scope)?.nativeTabOf(paneId)
}

function renderSlotted(
  host: SidebarHost,
  slotName: 'sidebar.right.pane.tab' | 'sidebar.right.pane.tab.title',
  record: NativeTabRecord,
): ReactNode {
  // 槽位登记的 key = 类型的实现 id；插件自己的类型恒为 `dsh-better-sidebar:<kind>`
  // （files 页接管的 key 也是这个）。不经类型注册表反查：gaea 登记的类型与插件的 editor
  // 同 kind，按 kind 找会找错。
  const slot = host.activation.slots.find(slotName, `${PLUGIN_VIEW_PREFIX}${record.kind}`)
  if (slot === undefined) return undefined
  const props: Record<string, unknown> = {
    ...(slot.inject?.(record.sessionId) ?? {}),
    useTabInfo: () => tabInfoOf(record),
  }
  return createElement(slot.component as SlottedComponent, props)
}

function PluginPending({ failure }: { failure: string | undefined }) {
  if (failure !== undefined) {
    return (
      <div className="workspace-plugin-pending" role="alert">
        <span>官方文件面板未能加载：{failure}</span>
        <button type="button" className="workspace-icon-button" onClick={() => { void ensureSidebarHost().catch(() => {}) }}>
          重试
        </button>
      </div>
    )
  }
  return (
    <div className="workspace-view-loading" role="status">
      <span className="workspace-view-loading__mark" aria-hidden="true" />
      <span>正在载入文件面板…</span>
    </div>
  )
}

function PluginTabLayer({
  host,
  paneStore,
  scope,
  tab,
  active,
}: {
  host: SidebarHost
  paneStore: SidebarPaneStoreLike
  scope: string
  tab: SidebarPaneTabLike
  active: boolean
}) {
  const record = useNativeTab(host, paneStore, scope, tab.id)
  if (record === undefined || record.kind === GAEA_PREVIEW_KIND) return null
  const body = renderSlotted(host, 'sidebar.right.pane.tab', record)
  return (
    <div className="workspace-plugin-layer" data-pane-layer={tab.id} hidden={!active}>
      {body === undefined ? (
        <div className="workspace-view-loading" role="status">
          <span>官方插件没有登记「{record.kind}」页的正文</span>
        </div>
      ) : body}
    </div>
  )
}

/**
 * 承载全部插件 tab 的正文。hidden = 前台是 gaea 自己的面板（整栈隐藏但保持挂载）；
 * activeId = 前台那个插件 tab。
 */
export function PluginTabStack({ paneStore, scope, hidden, activeId, onlyTabs }: {
  paneStore: SidebarPaneStoreLike
  scope: string
  hidden: boolean
  activeId: string | null
  /** 分栏时只挂载当前格自己拥有的 tab，避免左右两个栈重复渲染同一正文。 */
  onlyTabs?: readonly SidebarPaneTabLike[]
}) {
  const state = useSidebarHost()
  const allTabs = useSyncExternalStore(
    paneStore.subscribe,
    () => paneStore.getState().tabs,
    () => paneStore.getState().tabs,
  )
  const tabs = onlyTabs ?? allTabs
  const bodyTabs = tabs.filter((tab) => isPluginBodyTab(tab))
  if (bodyTabs.length === 0) return null
  return (
    <div className="workspace-plugin-stack" data-workspace-plugin-stack="" hidden={hidden}>
      {state.host === undefined ? (
        <PluginPending failure={state.failure} />
      ) : (
        bodyTabs.map((tab) => (
          <PluginTabLayer
            key={tab.id}
            host={state.host as SidebarHost}
            paneStore={paneStore}
            scope={scope}
            tab={tab}
            active={tab.id === activeId}
          />
        ))
      )}
    </div>
  )
}

function PluginTabChipBody({ host, paneStore, scope, paneId, fallback }: {
  host: SidebarHost
  paneStore: SidebarPaneStoreLike
  scope: string
  paneId: string
  fallback: ReactNode
}) {
  const record = useNativeTab(host, paneStore, scope, paneId)
  const chip = record === undefined ? undefined : renderSlotted(host, 'sidebar.right.pane.tab.title', record)
  return <>{chip ?? fallback}</>
}

/** tab 条上一个插件 tab 的标题：图标 + 标题由插件画（编辑器页内换文件、侧聊起标题后 chip
 *  跟着变）。宿主没就绪时回落到 gaea 自己的图标与标题。 */
export function PluginTabChip({ paneStore, scope, paneId, fallback }: {
  paneStore: SidebarPaneStoreLike
  scope: string
  paneId: string
  fallback: ReactNode
}) {
  const { host } = useSidebarHost()
  if (host === undefined) return <>{fallback}</>
  return <PluginTabChipBody host={host} paneStore={paneStore} scope={scope} paneId={paneId} fallback={fallback} />
}
