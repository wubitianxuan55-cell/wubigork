// 官方右栏导航参数的宿主侧映照。
//
// 上游把资源类型参数与页类参数都塞在 `navigation.params` 里（JSON 形状，不做
// 运行时校验）。gaea 的 paneTabs 需要把这个对象持久化；控制器重建记录时再按同一
// 字段送回。已知字段用于覆盖，未知字段也保留，避免上游升级后旧宿主静默吞参数。
import type { SidebarPaneTabLike, SidebarPaneTabMeta } from './board'
import type { NativeTabRecord } from './sidebarRight'

/**
 * 上游 `NativeTabParams` 的宿主镜像。已知字段给类型提示，未知字段继续透传：
 * 上游参数是开放 JSON 形状，新版本新增种子时旧宿主不应把它们静默吃掉。
 */
export type NativeTabParams = {
  readonly title?: string
  readonly path?: string
  readonly url?: string
  readonly diff?: unknown
  readonly meta?: unknown
  readonly line?: number
} & Record<string, unknown>

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** 复制 JSON 形状的参数，同时把不可序列化值挡在持久化边界外。 */
export function cloneJSONValue(value: unknown, depth = 0): unknown | undefined {
  if (depth > 12) return undefined
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (Array.isArray(value)) {
    const next: unknown[] = []
    for (const item of value) {
      const cloned = cloneJSONValue(item, depth + 1)
      if (cloned !== undefined) next.push(cloned)
    }
    return next
  }
  if (!isPlainRecord(value)) return undefined
  const next: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    const cloned = cloneJSONValue(item, depth + 1)
    if (cloned !== undefined) next[key] = cloned
  }
  return next
}

export function cloneNativeParams(value: unknown): Record<string, unknown> | undefined {
  const cloned = cloneJSONValue(value)
  return isPlainRecord(cloned) ? cloned : undefined
}

/** paneTabs tab → 控制器 `navigation.params`；标题与 gaea 自己维护的 URL 覆盖旧种子。 */
export function navigationParamsOfPaneTab(tab: SidebarPaneTabLike): NativeTabParams | undefined {
  const params: Record<string, unknown> = { ...(cloneNativeParams(tab.meta?.nativeParams) ?? {}) }
  const url = tab.meta?.url?.trim()
  if (url !== undefined && url !== '') {
    params.url = url
    params.path = url
  }
  if (tab.kind === 'view' && tab.title.trim() !== '') params.title = tab.title
  return Object.keys(params).length === 0 ? undefined : params as NativeTabParams
}

/**
 * 控制器导航记录 → paneTabs 附加状态。
 *
 * contentId 也要保存：页类 tab 的上游身份不是 kind，侧聊绑定与持久化都靠它。资源
 * tab 的 contentId 本来就是地址，保存它是无副作用的完整镜像。
 */
export function paneMetaOfNative(record: NativeTabRecord): SidebarPaneTabMeta | undefined {
  const nativeParams = cloneNativeParams(record.navigation.params)
  const params = nativeParams ?? {}
  const url = typeof params.url === 'string'
    ? params.url
    : record.kind === 'browser' && typeof params.path === 'string'
      ? params.path
      : undefined
  const meta: SidebarPaneTabMeta = {
    ...(url === undefined || url === '' ? {} : { url }),
    ...(nativeParams === undefined ? {} : { nativeParams }),
    ...(record.contentId === '' ? {} : { nativeContentId: record.contentId }),
  }
  return Object.keys(meta).length === 0 ? undefined : meta
}
