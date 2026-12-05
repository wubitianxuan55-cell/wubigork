// 模块加载器门面：官方产物末尾调用 window.__ModuleLoader__.load({ id, factory })，把 CJS 闭包
// 登记进 DSH 的加载器，随后由宿主 import 触发执行。gaea 提供这个加载器的最小实现。
// 懒块（client-editor.js 等）不走加载器：脚本自己写 globalThis.__dshChunks__[name]，
// 由产物内置的 chunk-loader 用 ctx.modules 解析外部模块后执行——这里只需要让
// __dshChunks__ 这个全局存在。
import { requireFromTable, type ModuleTable } from './moduleTable'

type Factory = (require: (spec: string) => unknown) => unknown

interface LoaderEntry {
  id: string
  factory: Factory
}

export interface ModuleLoaderFacade {
  load(entry: LoaderEntry): void
}

declare global {
  interface Window {
    __ModuleLoader__?: ModuleLoaderFacade
    __dshChunks__?: Record<string, unknown>
    __DSH_TRANSPORT__?: { streamBaseUrl?: string }
  }
}

const registered = new Map<string, Factory>()
const evaluated = new Map<string, unknown>()
const scripts = new Map<string, Promise<void>>()

/** 安装加载器门面（幂等）；每次调用都换上最新的模块表。 */
export function installModuleLoader(table: ModuleTable): void {
  window.__dshChunks__ = window.__dshChunks__ ?? {}
  window.__ModuleLoader__ = {
    load(entry: LoaderEntry) {
      if (registered.has(entry.id)) return
      registered.set(entry.id, entry.factory)
    },
  }
  loaderTable = table
}

let loaderTable: ModuleTable | undefined

/** 某个模块是否已登记（产物脚本已加载）。 */
export function isModuleRegistered(id: string): boolean {
  return registered.has(id)
}

/** 取某个已登记模块的导出（首次调用才执行 factory，之后缓存）。 */
export function importRegistered(id: string): unknown {
  const cached = evaluated.get(id)
  if (cached !== undefined) return cached
  const factory = registered.get(id)
  if (factory === undefined) throw new Error(`[betterSidebar] 模块 ${id} 尚未登记（产物脚本没加载，或 id 变了）`)
  if (loaderTable === undefined) throw new Error('[betterSidebar] 模块表未安装')
  const exports = factory(requireFromTable(loaderTable))
  evaluated.set(id, exports)
  return exports
}

/**
 * 按经典脚本方式加载一个 DSH client bundle。加载完成只代表 bundle 已调用
 * `window.__ModuleLoader__.load(...)` 登记模块；factory 仍要由 `importRegistered`
 * 首次执行。失败会清掉缓存，允许 UI 重试。
 */
export function loadModuleScript(id: string, url: string): Promise<void> {
  if (isModuleRegistered(id)) return Promise.resolve()
  const existing = scripts.get(url)
  if (existing !== undefined) return existing
  const pending = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = url
    script.async = true
    script.onload = () => {
      if (isModuleRegistered(id)) resolve()
      else reject(new Error(`[betterSidebar] 脚本已加载但没有登记模块 ${id}：${url}`))
    }
    script.onerror = () => reject(new Error(`[betterSidebar] 插件脚本加载失败：${url}`))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    scripts.delete(url)
    throw error
  })
  scripts.set(url, pending)
  return pending
}

/** 仅测试用：清空登记与求值缓存。 */
export function resetModuleLoaderForTests(): void {
  registered.clear()
  evaluated.clear()
  scripts.clear()
  loaderTable = undefined
}
