/* eslint-disable react-refresh/only-export-components -- 宿主单例文件：服务面（ensure/useBloomThemeHost 等）
   与出口组件（Bloom*Outlet/Root）同文件是单例封装的一部分，拆文件反而散；对齐 gaea/lib/i18n 的模块惯例 */
// 宿主单例：bloom 主题插件是应用级常驻（顶栏 Switcher / 全局氛围层 / 设置节），
// App 根挂一次；各出口（MainLayout 顶栏、App 氛围层、设置页外观页签）读这里。
// 形态对齐 betterSidebar/host.ts 的单例口径：ensure 幂等、快照给 React 订阅、
// 状态变更走 listeners。变体镜像与明暗通知也接在这里：上游切配色 → appStore.theme
// 镜像更新（gaea 派生令牌跟着重写）；宿主切明暗 → 上游 override 内联值重解析。
import {
  createElement,
  useCallback,
  useEffect,
  useSyncExternalStore,
  type ComponentType,
  type ReactElement,
} from 'react'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { useAppStore } from '../../stores/appStore'
import { useI18n } from '../lib/i18n'
import {
  activateBloomTheme,
  HOST_DECLARED_SLOTS,
  type BloomActivation,
} from './boot'
import type { SlotRegistration } from '../betterSidebar/slots'
import type { BloomDisplayMode } from './themeService'
import './dswTokens.css'
import './bloomSlots.css'

type Listener = () => void

let activation: BloomActivation | undefined
let booting: Promise<void> | undefined
/** gaea 应用语言（BloomThemeRoot 随 useI18n 同步；boot 取当下值作插件 active locale）。 */
let activeLocale = 'zh'
const listeners = new Set<Listener>()

const publish = (): void => {
  for (const listener of [...listeners]) listener()
}

function subscribeHost(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 明暗档存取面：boot 对 appStore 的窄接口（themeService 只见这三个方法）。 */
const storeFace = {
  getMode: (): BloomDisplayMode => useAppStore.getState().mode,
  isDark: (): boolean => useAppStore.getState().darkMode,
  setMode: (mode: BloomDisplayMode): void => {
    useAppStore.getState().setMode(mode)
  },
}

/** 激活宿主（幂等）：boot 失败不抛给调用方——主题退回 gaea 派生层，状态条记原因。 */
export function ensureBloomThemeHost(): Promise<void> {
  if (activation !== undefined || booting !== undefined) return booting ?? Promise.resolve()
  publish()
  booting = (async () => {
    try {
      const next = await activateBloomTheme({ locale: activeLocale, store: storeFace })
      activation = next
      // 宿主明暗切换 → 上游 override 的内联值按新模式重解析。
      useAppStore.subscribe((state, prev) => {
        if (state.darkMode !== prev.darkMode) {
          ;(next.themeService as unknown as { __notifyModeChange(): void }).__notifyModeChange()
        }
      })
      // 上游切配色（Switcher/换季/轮换）→ appStore.theme 镜像，gaea 派生令牌跟着走。
      next.watchVariant((variant) => {
        useAppStore.getState().setThemeMirror(variant)
      })
      publish()
    } catch (error) {
      console.error('[bloomTheme] 官方主题插件激活失败（退回 gaea 派生主题）：', error)
      publish()
    } finally {
      booting = undefined
    }
  })()
  return booting
}

/** 宿主应用语言变化 → 插件 locale（对齐 setSidebarLocale 的同步口）。 */
export function setBloomThemeLocale(next: string): void {
  activeLocale = next
  activation?.locale.setLocale(next)
}

/** 宿主测试注入口（boot.test 用）：真实壳里不要调。 */
export function __setBloomActivationForTests(next: BloomActivation | undefined): void {
  activation = next
  publish()
}

/** 取某槽位的一条登记（显式 id 寻址；不带 id 回第一条）。 */
function findRegistration(name: string, id?: string): SlotRegistration | undefined {
  const slots = activation?.slots
  if (slots === undefined) return undefined
  if (id !== undefined) return slots.find(name, id)
  return slots.registrationsOf(name)[0]
}

/** 槽位登记的 React 订阅：同时挂宿主状态监听与 slots 注册表监听——
 * 组件挂载早于 boot 完成时（activation 还是 undefined），boot 后的首次
 * slots.register 通知也要送达，否则 Switcher/设置节永不出现。 */
function useSlotRegistration(name: string, id?: string): SlotRegistration | undefined {
  const getSnapshot = useCallback(() => findRegistration(name, id), [name, id])
  const subscribe = useCallback((listener: () => void) => {
    const unsubHost = subscribeHost(listener)
    const unsubSlots = activation?.slots?.subscribe(listener)
    return () => {
      unsubHost()
      unsubSlots?.()
    }
  }, [])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** 通用槽位出口：把官方登记的组件渲染进 gaea 的壳（挂错误边界，插件 UI 崩不拖垮壳）。 */
export function BloomSlotOutlet(props: { name: string; id?: string; className?: string }): ReactElement | null {
  const registration = useSlotRegistration(props.name, props.id)
  if (registration === undefined || typeof registration.component !== 'function') return null
  return (
    <ErrorBoundary>
      <div className={props.className} data-bloom-slot={registration.id ?? props.name}>
        {createElement(registration.component as ComponentType<Record<string, unknown>>, {})}
      </div>
    </ErrorBoundary>
  )
}

/** 顶栏出口：官方 Switcher（conversation.session.header.utilities 槽）。 */
export function BloomTopBarSwitcher(): ReactElement | null {
  return <BloomSlotOutlet name={HOST_DECLARED_SLOTS[0]} className="bloom-topbar-switcher" />
}

/** 全局氛围层出口：官方 Decorations（shell.overlay 槽，App 根挂一次）。 */
export function BloomOverlayHost(): ReactElement | null {
  return <BloomSlotOutlet name={HOST_DECLARED_SLOTS[1]} className="bloom-overlay-host" />
}

/** App 根接线件：进 LocaleProvider 挂——boot + 语言同步 + 全局氛围层。 */
export function BloomThemeRoot(): ReactElement | null {
  const { locale } = useI18n()
  useEffect(() => {
    setBloomThemeLocale(locale)
    void ensureBloomThemeHost()
  }, [locale])
  return <BloomOverlayHost />
}
