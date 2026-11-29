// Host faces for the vendored context view: the context object (services), the view
// kit (translate + format helpers), settings, locale and the agent-heads reader.
//
// Settings use upstream's own createContextSettings() over gaea's prefs store, so
// the view and the settings card read and write the same keys. Locale follows gaea's
// app language (upstream ships its own dictionaries; zh-TW falls back to zh).
import type { ClientCtx, LocaleService } from '../vendor/src/client/services'
import { createContextSettings, type ContextSettings, type SettingsScopeLike } from '../vendor/src/client/settings'
import { makeViewKit, type ViewKit } from '../vendor/src/client/viewkit'
import { makeAgentHeads, type AgentHeads } from '../vendor/src/client/agentHeads'
import { DICTS, type Translate } from '../vendor/src/client/i18n'

export type UpstreamLocale = 'zh' | 'en'

/** gaea 语言 → 上游字典：中文（含繁体）走 zh，其余走 en。 */
export function upstreamLocaleOf(gaeaLocale: string | undefined | null): UpstreamLocale {
  return typeof gaeaLocale === 'string' && gaeaLocale.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

/** 上游键用 {name} 插值；字典缺键时回退到键本身（与上游插件同口径）。 */
export function makeTranslate(locale: UpstreamLocale): Translate {
  const dict = (DICTS[locale] ?? {}) as Record<string, string>
  return (key, params) => {
    const raw = dict[key] ?? key
    if (params === undefined) return raw
    return raw.replace(/\{(\w+)\}/g, (m, name: string) => (params[name] === undefined ? m : String(params[name])))
  }
}

/** 宿主要提供的动作面；缺哪项，上游对应的入口就如实不可用。 */
export interface HostServices {
  /** sessions 服务（adapter/sessionsFace 的常驻面）。 */
  sessions?: unknown
  /** remote.session 面（adapter/contentPage），步详情正文通道。 */
  remoteSession?: unknown
  /** 用系统默认程序打开工作区文件。 */
  openPath?: (path: string) => void
  /** 打开某个会话（子代理 id → 它的上下文 / 对话）。 */
  openSession?: (id: string) => void
  /** 在侧栏打开某个子代理的对话（上游编队视图的「打开成员」动作）。 */
  openSubagentAside?: (ref: string) => void
  /** 打开插件设置（gaea：设置中心的上下文偏好卡）。 */
  openSettings?: () => void
  /** 图片引用 → 可显示的 URL。 */
  imageUrl?: (sessionId: string, ref: unknown) => Promise<string> | undefined
}

export interface HostOptions {
  /** gaea 应用语言（zh / en / zh-TW）。 */
  locale: string
  settingsScope: SettingsScopeLike
  services?: HostServices
}

export interface ContextHost {
  ctx: ClientCtx
  kit: ViewKit
  settings: ContextSettings
  heads: AgentHeads
  dispose(): void
}

// 头读取器自带失效订阅与保留期清理，进程里留一份即可。
let sharedHeads: AgentHeads | null = null
function sharedAgentHeads(): AgentHeads {
  if (sharedHeads === null) sharedHeads = makeAgentHeads()
  return sharedHeads
}

/** 把点分名的注入面（'remote.session'）搭成上游 ctx.inject 回调要的嵌套对象。 */
export function nestedOf(flat: Record<string, unknown>): Record<string, unknown> {
  const root: Record<string, unknown> = {}
  for (const [path, value] of Object.entries(flat)) {
    const parts = path.split('.')
    let node = root
    for (const part of parts.slice(0, -1)) {
      const next = node[part]
      node = (next !== null && typeof next === 'object' ? next : (node[part] = {})) as Record<string, unknown>
    }
    node[parts[parts.length - 1]] = value
  }
  return root
}

// 上游编队视图打开成员对话用的资源地址（client/dshFaces.ts subagentChatAddressOf）。
const SUBAGENT_CHAT_PREFIX = 'dsh-resource://subagentchat/session/'

/** 从资源地址里取子代理引用；不是这类地址返回 undefined。 */
export function subagentRefOfAddress(address: string): string | undefined {
  if (!address.startsWith(SUBAGENT_CHAT_PREFIX)) return undefined
  const rest = address.slice(SUBAGENT_CHAT_PREFIX.length)
  const query = rest.indexOf('?')
  const ref = decodeURIComponent(query >= 0 ? rest.slice(0, query) : rest)
  return ref === '' ? undefined : ref
}

export function makeHost(options: HostOptions): ContextHost {
  const upstreamLocale = upstreamLocaleOf(options.locale)
  const t = makeTranslate(upstreamLocale)
  const locale: LocaleService = {
    register: () => () => {},
    bind: () => t,
    getLocale: () => ({ active: upstreamLocale }),
    // 语言变化时挂载方会重建宿主，这里不需要再通知。
    subscribe: () => () => {},
  }
  const services: Record<string, unknown> = {}
  const host = options.services ?? {}
  if (host.sessions !== undefined) services.sessions = host.sessions
  if (host.openPath !== undefined) {
    services.connection = {
      isLoopback: true,
      rpc: {
        call: async (_channel: string, endpoint: string, payload: unknown): Promise<unknown> => {
          if (endpoint === 'session/canOpenWorkspacePath') return { ok: true, value: true }
          if (endpoint === 'session/openWorkspacePath') {
            const path = (payload as { args?: { request?: { path?: unknown } } } | null)?.args?.request?.path
            if (typeof path === 'string' && path !== '') host.openPath?.(path)
            return { ok: true }
          }
          return { ok: false }
        },
      },
    }
  }
  if (host.openSession !== undefined) services.uiWorkspace = { openSession: host.openSession }
  if (host.openSubagentAside !== undefined) {
    services.sidebarRight = {
      // 上游只用它打开子代理对话（kind=subagentchat）；别的资源类型如实回 false，
      // 上游会退到「打开会话」那条路。
      openResource: (address: string, options?: { kind?: string }) => {
        const ref = subagentRefOfAddress(address)
        if (ref === undefined) return false
        void options
        host.openSubagentAside?.(ref)
        return true
      },
      openTab: () => {},
    }
  }
  if (host.openSettings !== undefined) services.pluginNavigation = { openBundle: () => host.openSettings?.() }
  if (host.imageUrl !== undefined) services.uiConversation = { imageUrl: host.imageUrl }
  const injected: Record<string, unknown> = {}
  if (host.remoteSession !== undefined) injected['remote.session'] = host.remoteSession

  const ctx = {
    get: (name: string): unknown => (name in services ? services[name] : name === 'locale' ? locale : undefined),
    locale,
    slots: { inject: () => undefined, register: () => undefined, entries: () => [] },
    on: () => () => {},
    effect: (fn: () => void) => {
      fn()
      return () => {}
    },
    inject: (...args: unknown[]) => {
      const deps = Array.isArray(args[0]) ? (args[0] as unknown[]).map(String) : [String(args[0])]
      const callback = args[args.length - 1] as ((c: unknown) => unknown) | undefined
      if (typeof callback !== 'function') return () => {}
      const picked: Record<string, unknown> = {}
      for (const dep of deps) {
        // 'remote' / 'remote.session' 都指同一张注入表；只把点名的那一层交给回调。
        if (dep in injected) picked[dep] = injected[dep]
      }
      const off = callback(nestedOf(picked))
      return typeof off === 'function' ? (off as () => void) : () => {}
    },
    provide: () => undefined,
  } as unknown as ClientCtx

  const settings = createContextSettings()
  const detach = settings.attach(options.settingsScope)
  return {
    ctx,
    kit: makeViewKit(t, locale),
    settings,
    heads: sharedAgentHeads(),
    dispose: () => {
      detach()
    },
  }
}
