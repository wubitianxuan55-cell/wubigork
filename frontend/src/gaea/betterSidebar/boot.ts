// 启动入口：把官方 dsh-better-sidebar 客户端半在 gaea 里激活。
// 步骤：搭 cordis 子集的 ctx 与各服务面 → 装 transport 与模块加载器 → 加载官方产物脚本 →
// 调它的 apply(ctx)。此后插件的 tab 类型与槽位登记都落在 gaea 的注册表里，
// 右栏与设置页读这些注册表渲染。
import { app } from '../lib/bridge'
import { createSidebarContext, type SidebarContext } from './context'
import { createSidebarLocale } from './locale'
import { importRegistered, installModuleLoader, isModuleRegistered } from './moduleLoader'
import { createModuleTable, requireFromTable, type ModuleTable } from './moduleTable'
import { createNativeTabRegistry, createSidebarRight, type NativeTabRegistry, type SidebarRightController } from './sidebarRight'
import { createSidebarSessions, type SidebarSessionsFace } from './sessions'
import { createSlotsService, type SlotsService } from './slots'

/** 官方包 client.js 登记的模块 id（package.json 的 name，产物里写死）。 */
export const PLUGIN_MODULE_ID = 'dsh-better-sidebar'
/** 官方产物在 gaea 资产里的位置（scripts/sync-dsh-better-sidebar.mjs 入库）。 */
export const PLUGIN_SCRIPT_URL = '/vendor/dsh-better-sidebar/lib/client.js'

/**
 * gaea 作为宿主声明、会渲染的槽位。开始页接管槽（sidebar.right.tab.guide）不声明：
 * gaea 有自己的首页，插件的登记会一直挂着不生效。
 */
export const HOST_DECLARED_SLOTS = [
  'sidebar.right.pane.tab',
  'sidebar.right.pane.tab.title',
  'settings.section',
  'settings.section.icon',
] as const

/** 官方产物启动前声明要有的服务；缺了就不该激活（激活了也是半身不遂）。 */
const REQUIRED_SERVICES = ['slots', 'sessions', 'locale', 'modules'] as const

interface PluginModule {
  inject?: readonly string[]
  apply: (ctx: SidebarContext) => void
}

export interface SidebarHostOptions {
  /** gaea 应用语言（zh-CN / en / zh-TW …），直接作为插件的 active locale。 */
  locale: string
  /**
   * 回环基地址，按上游 __DSH_TRANSPORT__.streamBaseUrl 的契约给 http(s) 源
   * （http://127.0.0.1:端口）；产物的 /sidebar/ws/* 换协议后连到这里。
   * 不传就向 Go 宿主取（GaeaSidebarHostInfo）。
   */
  wsBaseUrl?: string
  /** 连接状态面（侧聊的断线横幅读）：state.getSnapshot / subscribe，reconnect()。 */
  connection?: unknown
  /** 宿主 Remote 命名空间（设置文档更新事件、用本地应用打开）。 */
  remote?: unknown
  scriptUrl?: string
}

export interface SidebarActivation {
  ctx: SidebarContext
  registry: NativeTabRegistry
  sidebarRight: SidebarRightController
  sessions: SidebarSessionsFace
  slots: SlotsService
  locale: ReturnType<typeof createSidebarLocale>
  moduleTable: ModuleTable
  dispose(): void
}

let scriptPromise: Promise<void> | undefined

/** 加载官方产物脚本（经典脚本，整页只加载一次）；产物已登记过就不再加载。 */
export function loadPluginScript(url: string = PLUGIN_SCRIPT_URL): Promise<void> {
  if (scriptPromise !== undefined) return scriptPromise
  if (isModuleRegistered(PLUGIN_MODULE_ID)) return Promise.resolve()
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = url
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(`[betterSidebar] 官方产物脚本加载失败：${url}`))
    document.head.appendChild(script)
  })
  return scriptPromise
}

/**
 * 向 Go 宿主取回环基地址；不在壳内、宿主没起来或监听失败都回 undefined。
 * Go 给的是 WebSocket 基地址（ws://127.0.0.1:端口）；上游把 streamBaseUrl 定义成宿主的
 * http 源（它自己换 ws: 协议，见 host-route-url.ts 的 hostWebSocketUrl），这里按上游契约换过去。
 */
export async function fetchSidebarWsBaseUrl(): Promise<string | undefined> {
  try {
    return toTransportBase((await app.GaeaSidebarHostInfo())?.wsBaseUrl)
  } catch {
    return undefined
  }
}

/** ws(s):// 基地址 → 上游 streamBaseUrl 契约的 http(s) 源；空值原样回 undefined。 */
export function toTransportBase(loopback: string | undefined): string | undefined {
  if (loopback === undefined || loopback === '') return undefined
  return loopback.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://')
}

export async function activateBetterSidebar(options: SidebarHostOptions): Promise<SidebarActivation> {
  const registry = createNativeTabRegistry()
  const sidebarRight = createSidebarRight(registry)
  const sessions = createSidebarSessions()
  const locale = createSidebarLocale(options.locale)
  const ctx = createSidebarContext({
    sessions,
    locale,
    sidebarRight,
    sidebarRightTabs: registry,
    ...(options.connection === undefined ? {} : { connection: options.connection }),
    ...(options.remote === undefined ? {} : { remote: options.remote }),
  })
  const slots = createSlotsService(ctx)
  ctx.provide('slots', slots)
  // cordis 与 ui-slots 在 v0.33.0 产物里只是类型依赖；留运行时占位，懒块将来 require 到也不至于断。
  const moduleTable = createModuleTable(slots, { Context: class Context {} })
  ctx.provide('modules', {
    import: async (spec: string): Promise<unknown> => requireFromTable(moduleTable)(spec),
  })
  for (const slotName of HOST_DECLARED_SLOTS) slots.declare(slotName)
  const wsBaseUrl = options.wsBaseUrl ?? (await fetchSidebarWsBaseUrl())
  if (wsBaseUrl !== undefined && wsBaseUrl !== '') {
    window.__DSH_TRANSPORT__ = { streamBaseUrl: wsBaseUrl }
  }
  installModuleLoader(moduleTable)

  await loadPluginScript(options.scriptUrl)
  const plugin = importRegistered(PLUGIN_MODULE_ID) as PluginModule
  if (typeof plugin.apply !== 'function') throw new Error('[betterSidebar] 官方产物没有 apply 导出（产物结构变了）')
  const missing = REQUIRED_SERVICES.filter((name) => ctx.get(name) === undefined)
  if (missing.length > 0) throw new Error(`[betterSidebar] 宿主缺服务：${missing.join(', ')}`)
  plugin.apply(ctx)

  return {
    ctx,
    registry,
    sidebarRight,
    sessions,
    slots,
    locale,
    moduleTable,
    dispose: () => ctx.dispose(),
  }
}
