// Minimal host faces for the vendored context view (P0).
// ctx is only read for workspace/locale/sessions; kit supplies t/fmt; settings
// drives the view's default toggles; heads feeds the agent graph (P1).
import type { ClientCtx, LocaleService } from '../vendor/src/client/services'
import type { ContextSettings } from '../vendor/src/client/settings'
import type { ViewKit } from '../vendor/src/client/viewkit'
import type { AgentHeads } from '../vendor/src/client/agentHeads'
import { DICTS } from '../vendor/src/client/i18n'
import { makeViewKit } from '../vendor/src/client/viewkit'

const DICT: Record<string, string> = (DICTS.zh ?? {}) as Record<string, string>

/** Upstream keys use {name} interpolation; fall back to the raw key like the plugin does. */
export function makeTranslate(): (key: string, params?: Record<string, string | number>) => string {
  return (key, params) => {
    const raw = DICT[key] ?? key
    if (params === undefined) return raw
    return raw.replace(/\{(\w+)\}/g, (m, name: string) => (params[name] === undefined ? m : String(params[name])))
  }
}

export function makeHost(
  t: (key: string, params?: Record<string, string | number>) => string,
  services: Record<string, unknown> = {},
): {
  ctx: ClientCtx
  kit: ViewKit
  settings: ContextSettings
  heads: AgentHeads
} {
  const locale: LocaleService = {
    register: () => () => {},
    bind: () => t,
    getLocale: () => ({ active: 'zh' }),
    subscribe: () => () => {},
  }
  const ctx = {
    get: (name: string): unknown => (name in services ? services[name] : name === 'locale' ? locale : undefined),
    locale,
    slots: { inject: () => undefined, register: () => undefined, entries: () => [] },
    on: () => () => {},
    effect: (fn: () => void) => {
      fn()
      return () => {}
    },
    inject: () => undefined,
    provide: () => undefined,
  } as unknown as ClientCtx

  const settings = {
    store: { subscribe: () => () => {}, getSnapshot: () => ({ status: 'ready', value: {}, writable: false }) },
    defaultPlacement: () => 'sidebar',
    defaultGranularity: () => 'step',
    defaultTimelineMode: () => 'total',
    defaultDeltaBase: () => 'previous',
    defaultToolSort: () => 'calls',
    defaultFileSort: () => 'ops',
    insightsEntry: () => 'auto',
    overviewAutoSteps: () => 0,
    overviewRange: () => '7d',
    defaultOverviewRange: () => '7d',
    set: async () => {},
    fleetTab: () => 'team',
    balanceSource: () => 'auto',
  } as unknown as ContextSettings

  const heads = {} as unknown as AgentHeads
  return { ctx, kit: makeViewKit(t, locale), settings, heads }
}
