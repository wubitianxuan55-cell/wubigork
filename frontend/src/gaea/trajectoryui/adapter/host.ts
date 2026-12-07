// adapter/host.ts — shim ctx 装配：把 vendored 轨迹插件（apply）接到 gaea。
//
// 装配面（上游 apply 的 inject 契约，dsh-v0.2.3-alpha.4 ui-trajectory/index.ts:43）：
//   inject = ['slots', 'sessions', 'uiSession', 'uiConversation', 'locale',
//             'remote', 'remote.toolResults']
//   - slots/locale/uiSession：本文件的服务实现（捕获注册表/字典注册表/
//     hooks 提供者捕获）。
//   - sessions：会话对象层桩（binding→{session.loadOlder, eventSource, ctx}）。
//   - uiConversation：vendored UiConversation 引擎实例（vendor/ui-conversation）。
//   - remote：降级桩（$stream 立即收尾 → live tool-result 检查不可用，视图按
//     窗口里已存的结果渲染）。上游用它向网关订阅「选中行的完整工具结果」，
//     gaea 的结果已整份随 tool/result 事件进窗口，不需要这条通道。
//
// apply(ctx) 跑真身：locale 字典注册、8 个事件定义、视图注册、slot 注册全走
// vendored 代码路径。视图 props 对照上游宿主逐项合成；hook 身份在装配时绑定
// 一次、跨渲染恒定（bindSnapshotSelector），不随渲染重建——否则每次渲染都
// 重订阅、选择器缓存失效。useTrajectory 取 apply 自己登记的数据源
// （uiSession.provide 的 hooks.trajectory，上游 trajectorySource 同一对象）。

import type { ComponentType } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import { bindSnapshotSelector } from '../shim/uiRendererModule'
import { UiConversation } from '../vendor/ui-conversation/src/client/conversation/assembly'
import type { SessionBinding, SessionEventSource, ISessions } from '../shim/apiSessionController'
import type { Translate } from '../shim/localeModule'
import type { SnapshotSelectorHook } from '../shim/uiSlots'
import { apply as applyTrajectory } from '../vendor/ui-trajectory/src/client/index'
import type { TrajectoryViewInjected } from '../vendor/ui-trajectory/src/client/TrajectoryView'
import { TrajectoryFeed, type TrajectoryPageFetcher, type TrajectoryFeedState } from './feed'

/** 捕获的 slot：描述符 + 视图组件。 */
export interface CapturedSlot {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly descriptor: Record<string, any>
  readonly Component: ComponentType<Record<string, unknown>>
}

export interface TrajectoryHostOptions {
  /** 会话路径（feed 数据源键）。 */
  sessionPath: string
  /** 条目分页拉取（板桥绑定：GaeaTrajectoryEvents / WenxueTrajectoryEvents）。 */
  fetchPage: TrajectoryPageFetcher
  /** 上游字典语言（zh/en），装配前设定。 */
  locale: string
  /** 图片引用读取（路径 → base64）；缺省 = 图片不可解析（语料里没有图片引用）。 */
  fetchImageB64?: (path: string) => Promise<string>
}

/** 装配好的视图：组件 + 恒定 props（mount 直接展开渲染）。 */
export interface TrajectoryViewSlot {
  readonly Component: ComponentType<Record<string, unknown>>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly props: Record<string, any>
}

/** 装配好的宿主：feed + 引擎绑定 + 视图。 */
export interface TrajectoryHost {
  readonly feed: TrajectoryFeed
  readonly sessionId: string
  readonly view: TrajectoryViewSlot
  /**
   * 轨迹快照源（apply 登记的 hooks.trajectory，视图 useTrajectory 的同一
   * 数据源）。首个订阅者激活目标——测试与探针据此断言引擎折叠结果。
   */
  readonly trajectorySource: ObservableSnapshot<unknown>
  /**
   * tick 刷新（Switch 的 useLiveReload 回调）。running 边沿整窗重建：
   * 静止→运行撤掉尾部的收尾/边界标记，运行→静止先追平再收尾。
   */
  refresh(running: boolean): Promise<boolean>
  dispose(): void
}

// ── slots 捕获注册表（宿主内一份）────────────────────────────────
function createSlotsService() {
  const registered = new Map<string, CapturedSlot>()
  return {
    // 上游 apply：ctx.slots.inject(name, factory) —— factory 延迟注册。
    inject(_name: string, factory: () => unknown): void {
      void factory()
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    register(descriptor: Record<string, any>, Component: ComponentType<Record<string, unknown>>): unknown {
      registered.set(String(descriptor.id), { descriptor, Component })
      return { dispose: () => registered.delete(String(descriptor.id)) }
    },
    /** 渲染面：renderSlot(name, props)——轨迹只用 images 子插槽，gaea 未注册。 */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    renderSlot(_name: string, _props?: Record<string, any>): null {
      return null
    },
    get(id: string): CapturedSlot | undefined {
      return registered.get(id)
    },
  }
}

// ── locale 字典注册表 ────────────────────────────────────────────
function createLocaleService(initial: string) {
  const dicts = new Map<string, Record<string, Record<string, string>>>()
  const active = initial
  const translate: Translate = (key: string, vars?: Record<string, unknown>) => {
    const template = dicts.get('trajectory')?.[active]?.[key]
      ?? dicts.get('trajectory')?.en?.[key]
      ?? key
    if (vars === undefined) return template
    return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
      vars[name] === undefined ? whole : String(vars[name]))
  }
  return {
    register(ns: string, nsDicts: Record<string, Record<string, string>>): void {
      dicts.set(ns, nsDicts)
    },
    bind(ns: string): Translate {
      if (ns !== 'trajectory') throw new Error(`trajectoryui: 未登记的字典命名空间 ${ns}`)
      return translate
    },
    getLocale(): string {
      return active
    },
  }
}

// ── uiSession hooks 提供者捕获 ───────────────────────────────────
function createUiSessionService() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let resolve: ((binding: SessionBinding) => any) | undefined
  return {
    provide(provider: { hooks: readonly string[]; resolve: (binding: SessionBinding) => unknown }): void {
      void provider.hooks
      resolve = provider.resolve
    },
    /** apply 登记的 hooks 解析器：取回某会话的 trajectory 数据源。 */
    trajectorySource(binding: SessionBinding): ObservableSnapshot<unknown> {
      if (resolve === undefined) throw new Error('trajectoryui: uiSession 尚无 hooks 提供者（apply 未跑？）')
      const hooks = (resolve(binding) as { hooks: Record<string, unknown> }).hooks
      const source = hooks?.trajectory
      if (source === undefined) throw new Error('trajectoryui: hooks 提供者缺 trajectory 数据源')
      return source as ObservableSnapshot<unknown>
    },
  }
}

// ── remote 降级桩：$stream 返回立即收尾的空流 ────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createRemoteStub(): Record<string, any> {
  return {
    // 契约（watch-tool-result.ts）：open(signal) 起 watch；迭代体即刻收尾时
    // finally → publish(undefined)，视图按窗口里已存的结果渲染。
     
    $stream(): AsyncIterable<never> & { dispose(): Promise<void> } {
      return {
         
        [Symbol.asyncIterator]() {
          return { next: async () => ({ done: true as const, value: undefined }) }
        },
        dispose: () => Promise.resolve(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any
    },
    toolResults: {},
  }
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon',
}

function imageDataUrl(path: string, b64: string): string {
  const dot = path.lastIndexOf('.')
  const ext = dot >= 0 ? path.slice(dot + 1).toLowerCase() : ''
  return `data:${IMAGE_MIME_BY_EXT[ext] ?? 'application/octet-stream'};base64,${b64}`
}

/**
 * 装配宿主。一次装配 = 一个视图实例（板×会话×语言）；dispose 清图片缓存
 * 并解绑 feed 监听（引擎/注册表随 ctx 丢弃，无显式生命周期）。
 */
export function createTrajectoryHost(options: TrajectoryHostOptions): TrajectoryHost {
  const feed = new TrajectoryFeed(options.fetchPage, options.sessionPath)
  const slots = createSlotsService()
  const locale = createLocaleService(options.locale)
  const uiSession = createUiSessionService()
  const remote = createRemoteStub()

  // shim ctx：effect 立即执行（装配即活、丢弃即灭——引擎只用它挂绑定级
  // disposal）；apply 走属性访问取服务。
  const ctx: Context = {
    get: () => undefined,
    on() {
      return () => {}
    },
    effect(fn: () => unknown) {
      void fn()
      return () => {}
    },
    inject() {
      return undefined
    },
    provide() {
      return undefined
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    logger: { warn: (..._args: unknown[]) => {}, error: (..._args: unknown[]) => {}, info: (..._args: unknown[]) => {} } as any,
     
  } as unknown as Context

  // sessions 桩：单会话绑定（轨迹页一次挂一个会话）。
  const sessionId = options.sessionPath
  const binding: SessionBinding = {
    sessionId,
    session: {
      loadOlder: async () => {
        await feed.loadOlder()
      },
    },
    eventSource: feed as SessionEventSource,
    ctx,
  }
  const sessions: ISessions = {
    binding(id: string) {
      return id === sessionId ? binding : undefined
    },
    // 引擎 retainedConversation：gaea 侧绑定常驻（facets 恒 1，无释放语义）。
    retainInfo(id: string) {
      return {
        getSnapshot: () => (id === sessionId ? { retainedFacets: { conversation: 1 } } : {}),
        subscribe: () => () => {},
      }
    },
  }

  // 引擎实例 + gaea seam（图片引用 → data URL；上游 HistoricalImageCache 读的是
  // DSH 的附件服务，gaea 不具备——实例方法直接改道）。
  const uiConversation = new UiConversation(ctx, sessions)
  const imageCache = new Map<string, string>()
  if (options.fetchImageB64 !== undefined) {
    const fetchImageB64 = options.fetchImageB64
    uiConversation.imageUrl = async (_sessionId: string, attachment: ImageAttachmentRef) => {
      const cached = imageCache.get(attachment.path)
      if (cached !== undefined) return cached
      const url = imageDataUrl(attachment.path, await fetchImageB64(attachment.path))
      imageCache.set(attachment.path, url)
      return url
    }
    uiConversation.peekImageUrl = (_sessionId: string, attachment: ImageAttachmentRef) =>
      imageCache.get(attachment.path)
  }

  Object.assign(ctx, { locale, slots, uiSession, uiConversation, remote, sessions })

  // 跑 vendored apply：locale 字典 + 8 定义 + 视图 + slot 注册全走真身。
  applyTrajectory(ctx)
  const slot = slots.get('trajectory')
  if (slot === undefined) {
    throw new Error('trajectoryui: apply() 未注册 trajectory slot（vendored 版本漂移？）')
  }
  const descriptor = slot.descriptor as {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    inject?: (id: string) => TrajectoryViewInjected & Record<string, any>
  }
  const injected = descriptor.inject?.(sessionId)
  if (injected === undefined) {
    throw new Error('trajectoryui: trajectory slot 缺 inject 工厂（vendored 版本漂移？）')
  }

  // ── 视图 props：对照上游宿主逐项合成，hook 身份在此绑定一次 ──
  const trajectorySource = uiSession.trajectorySource(binding)
  const useTrajectory: SnapshotSelectorHook<unknown> = bindSnapshotSelector(trajectorySource)
  const sessionState = (): Pick<TrajectoryFeedState, 'loadingOlder' | 'hasMore'> & {
    readonly openState: 'loading' | 'open'
  } => ({
    loadingOlder: feed.state.loadingOlder,
    hasMore: feed.state.hasMore,
    // 上游会话快照 openState（cold|loading|open|error）里视图只消费 'loading'：
    // 首开在途时表格先出「正在加载轨迹…」，数据到位才初始化滚动（锚到最新一轮）。
    openState: feed.state.opening ? 'loading' : 'open',
  })
  const useSession: SnapshotSelectorHook<unknown> = bindSnapshotSelector({
    getSnapshot: sessionState,
    subscribe: (listener: () => void) => feed.subscribe(listener),
  })
  const duration = injected.hooks?.duration
  if (duration === undefined) {
    throw new Error('trajectoryui: trajectory slot 缺 hooks.duration（vendored 版本漂移？）')
  }
  const useDuration: SnapshotSelectorHook<boolean> = bindSnapshotSelector(duration)

  const view: TrajectoryViewSlot = {
    Component: slot.Component,
    props: {
      ...injected,
      useSession,
      useTrajectory,
      useDuration,
      // 跨视图聚焦/检查请求（上游 DefaultConversationViews 的宿主值）：gaea
      // 轨迹页是独立面板，没有别的视图会发请求。
      viewRequest: null,
      completeViewRequest: () => {},
      renderSlot: (name: string) => slots.renderSlot(name),
      t: locale.bind('trajectory'),
    },
  }

  return {
    feed,
    sessionId,
    view,
    trajectorySource,
    refresh(running: boolean): Promise<boolean> {
      return feed.tick(running)
    },
    dispose(): void {
      imageCache.clear()
      feed.dispose()
    },
  }
}
