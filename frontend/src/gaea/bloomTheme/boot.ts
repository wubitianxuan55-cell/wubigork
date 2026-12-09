// 启动入口：把官方 dsh-bloom-theme 客户端半在 gaea 里激活（外观主题直挂批，2026-12-08）。
// 步骤：迁移旧主题存储 → 搭 cordis 子集 ctx 与服务面（slots/locale/theme）→
// 装模块加载器 → 加载官方产物脚本 → 调 apply(ctx)。此后插件的顶栏 Switcher、
// 氛围 Decorations、设置节都登记进 gaea 的槽位注册表，宿主各出口读表渲染。
// 上游对宿主的硬依赖只有 slots，locale/theme/layout/remote 全部可选注入——
// gaea 提供 locale 与 theme 两面，其余不供（上游自行降级，等同官方老宿主）。
import { createSidebarContext, type SidebarContext } from '../betterSidebar/context'
import { createSidebarLocale } from '../betterSidebar/locale'
import { importRegistered, installModuleLoader, loadModuleScript } from '../betterSidebar/moduleLoader'
import { createModuleTable, requireFromTable } from '../betterSidebar/moduleTable'
import { createSlotsService, type SlotsService } from '../betterSidebar/slots'
import { createBloomThemeService, type BloomThemeServiceFace, type BloomThemeStoreFace } from './themeService'

/** 官方包 client.js 登记的模块 id（上游 src/meta.ts PLUGIN_ID，产物里写死）。 */
export const PLUGIN_MODULE_ID = 'dsh-bloom-theme'
/** 官方产物在 gaea 资产里的位置（scripts/sync-dsh-bloom-theme.mjs 入库）。 */
export const PLUGIN_SCRIPT_URL = '/vendor/dsh-bloom-theme/client.js'

/** gaea 作为宿主声明、会渲染的槽位（0.32.1 产物登记面，vendor.meta.json 对账）。 */
export const HOST_DECLARED_SLOTS = [
  'conversation.session.header.utilities',
  'shell.overlay',
  'settings.section',
  'settings.section.icon',
] as const

/** 上游变体持久化键（src/meta.ts STORAGE_KEY）；gaea-theme 是 v4 仿制版的旧键。 */
export const BLOOM_VARIANT_KEY = 'dsh-bloom-variant'
const LEGACY_THEME_KEY = 'gaea-theme'

interface PluginModule {
  inject?: readonly string[]
  apply: (ctx: SidebarContext) => void
}

export interface BloomHostOptions {
  /** gaea 应用语言（zh-CN / en …），直接作为插件的 active locale。 */
  locale: string
  /** 明暗档存取面（boot 由宿主单例用 appStore 实现；测试可注入桩）。 */
  store: BloomThemeStoreFace
  scriptUrl?: string
}

export interface BloomActivation {
  ctx: SidebarContext
  slots: SlotsService
  locale: ReturnType<typeof createSidebarLocale>
  themeService: BloomThemeServiceFace
  /** 变体切换观察（body[data-bloom-variant]，上游 applyVariant 的官方状态落点）。 */
  watchVariant(listener: (variant: string) => void): () => void
  /** 宿主明暗切换广播（上游契约：'theme/change' → 插件全层跟随）。 */
  emitThemeChange(): void
  dispose(): void
}

/** 加载官方产物脚本（经典脚本，整页只加载一次）；产物已登记过就不再加载。 */
export function loadBloomPluginScript(url: string = PLUGIN_SCRIPT_URL): Promise<void> {
  return loadModuleScript(PLUGIN_MODULE_ID, url)
}

/**
 * 旧存储迁移：v4 仿制版把变体存在 gaea-theme（键名不同、值域相同——15 个变体 id
 * 本来就是从上游抄的）。在产物加载**之前**把值搬进上游键，readVariant() 首读即命中；
 * 上游键已有合法值时不动。一次性：之后变体持久化全归上游。
 */
export function migrateLegacyThemeStorage(): boolean {
  try {
    const current = localStorage.getItem(BLOOM_VARIANT_KEY)
    if (typeof current === 'string' && current !== '') return false
    const legacy = localStorage.getItem(LEGACY_THEME_KEY)
    if (typeof legacy === 'string' && legacy !== '') {
      localStorage.setItem(BLOOM_VARIANT_KEY, legacy)
      return true
    }
  } catch {
    // localStorage 不可用（隐私态等）：跳过迁移，上游走默认变体。
  }
  return false
}

/** 变体观察：上游 applyVariant 把当前变体写 body dataset + localStorage。
 * dataset 是它自己 CSS 的开关，也是宿主能依赖的官方状态面——MutationObserver 挂上
 * 就能拿到每次切换（含上游 Switcher、换季 season、轮换 timer 的全部来源）。 */
function createVariantWatcher(): (listener: (variant: string) => void) => () => void {
  const listeners = new Set<(variant: string) => void>()
  let observer: MutationObserver | undefined
  let last: string | undefined

  const read = (): string | undefined => document.body.dataset.bloomVariant

  const notify = (): void => {
    const current = read()
    if (current === undefined || current === last) return
    last = current
    for (const listener of [...listeners]) {
      try {
        listener(current)
      } catch (error) {
        console.error('[bloomTheme] variant listener threw:', error)
      }
    }
  }

  return (listener) => {
    listeners.add(listener)
    if (observer === undefined) {
      observer = new MutationObserver(notify)
      observer.observe(document.body, { attributes: true, attributeFilter: ['data-bloom-variant'] })
      last = read()
    }
    // 已有值先补发一次（观察晚于产物首写也不丢当前变体）。
    const current = read()
    if (current !== undefined && current !== last) notify()
    else if (current !== undefined) listener(current)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0 && observer !== undefined) {
        observer.disconnect()
        observer = undefined
        last = undefined
      }
    }
  }
}

export async function activateBloomTheme(options: BloomHostOptions): Promise<BloomActivation> {
  migrateLegacyThemeStorage()
  const locale = createSidebarLocale(options.locale)
  const themeService = createBloomThemeService(options.store)
  const ctx = createSidebarContext({ locale, theme: themeService })
  // 宿主持有深浅的官方标记：上游 hostBootOwnsScheme() 读它决定不走 legacy 路径
  // （legacy 会按浏览器 prefers-color-scheme 抢写 body 属性，与 gaea 明暗脱钩）。
  document.documentElement.dataset.dsThemeSource = 'gaea'
  const slots = createSlotsService(ctx)
  ctx.provide('slots', slots)
  const moduleTable = createModuleTable(slots, { Context: class Context {} })
  ctx.provide('modules', {
    import: async (spec: string): Promise<unknown> => requireFromTable(moduleTable)(spec),
  })
  for (const slotName of HOST_DECLARED_SLOTS) slots.declare(slotName)
  installModuleLoader(moduleTable)

  await loadBloomPluginScript(options.scriptUrl)
  const plugin = importRegistered(PLUGIN_MODULE_ID) as PluginModule
  if (typeof plugin.apply !== 'function') throw new Error('[bloomTheme] 官方产物没有 apply 导出（产物结构变了）')
  plugin.apply(ctx)

  return {
    ctx,
    slots,
    locale,
    themeService,
    watchVariant: createVariantWatcher(),
    emitThemeChange: () => ctx.emit('theme/change'),
    dispose: () => ctx.dispose(),
  }
}
