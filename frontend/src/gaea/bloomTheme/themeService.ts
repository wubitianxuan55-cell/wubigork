// 宿主 theme 服务：上游插件经 ctx.inject(['theme']) 拿到的那个面。
//
// 上游契约（dsh-bloom-theme 0.32.1 src/theme-tokens.ts / appearance.ts，已核产物 bundle）：
//   · getTheme() → 'light' | 'dark' | 'system'，插件跟随宿主明暗；
//   · setTheme(mode) → 插件设置节里的明暗切换写回宿主；
//   · overrideTokens(source, tokens) → 上游把 15 套配色按「彩度归一」混出的
//     4 个面底色（--dsw-specific-sidebar-fill / --dsw-alias-bg-base / -layer-1 /
//     -layer-2，各 {light,dark}，值是 color-mix 串）压给宿主，随变体切换重压；
//     返回 disposer，插件 dispose 时必须调用，否则 token 留在宿主上。
//
// DSH 里这些值由 ThemeRuntime 写在 body 内联样式上；gaea 的对应做法：
//   1. 本服务把 4 键的**当前模式解析值**写 body 内联样式（bloom 自己的 UI 直接吃）；
//   2. 同一份快照经下面的 override 快照店发布，App.tsx 的令牌 writer 优先取它
//      写 gaea 的四个对应面变量——gaea 画布与 bloom 面板跟上游染色走。
// 服务缺失时上游全部走可选注入降级（皮肤照常、染色不压），gaea 侧等同官方老宿主。
import { VARIANTS } from './vendor/vendorPalette'

export type BloomDisplayMode = 'light' | 'dark' | 'system'

export interface BloomThemeTokenOverride {
  light: string
  dark: string
}

export interface BloomThemeServiceFace {
  /** 上游 appearance.ts 的快照契约：preference=用户档位，active.colorScheme=解析后明暗。 */
  getTheme(): { preference: BloomDisplayMode; active: { colorScheme: 'light' | 'dark' } }
  setTheme(mode: BloomDisplayMode): void
  overrideTokens(source: string, tokens: Record<string, BloomThemeTokenOverride>): () => void
}

export interface BloomThemeStoreFace {
  getMode(): BloomDisplayMode
  isDark(): boolean
  setMode(mode: BloomDisplayMode): void
  /** 按宿主的系统明暗解析某档位的实际明暗（system 档跟系统走）；缺省按字面档位解析。 */
  resolveDark?(mode: BloomDisplayMode): boolean
}

/** 上游变体名是否有效（读生成件的 VARIANTS，不手维护清单）。
 * 收窄到字面量联合没有意义（上游随时加变体），调用方验证后自行 cast。 */
export function isBloomVariant(value: string | null | undefined): boolean {
  return typeof value === 'string' && (VARIANTS as readonly string[]).includes(value)
}

// ── override 快照店（模块级：boot 一次，令牌桥与本服务共享）──
export interface BloomOverrideSnapshot {
  /** 每次变更自增，供 useSyncExternalStore 作快照原语。 */
  version: number
  byToken: Record<string, BloomThemeTokenOverride>
}

let snapshot: BloomOverrideSnapshot = { version: 0, byToken: {} }
const overrideListeners = new Set<() => void>()

export function getBloomOverrideSnapshot(): BloomOverrideSnapshot {
  return snapshot
}

export function subscribeBloomOverrides(listener: () => void): () => void {
  overrideListeners.add(listener)
  return () => {
    overrideListeners.delete(listener)
  }
}

function publishOverrides(byToken: Record<string, BloomThemeTokenOverride>): void {
  snapshot = { version: snapshot.version + 1, byToken }
  for (const listener of [...overrideListeners]) {
    try {
      listener()
    } catch (error) {
      console.error('[bloomTheme] override listener threw:', error)
    }
  }
}

export function createBloomThemeService(store: BloomThemeStoreFace): BloomThemeServiceFace {
  /** source → tokens；同名再调整体替换该层（上游契约），dispose 摘掉。 */
  const layers = new Map<string, Record<string, BloomThemeTokenOverride>>()
  const modeListeners = new Set<() => void>()

  const resolved = (): Record<string, BloomThemeTokenOverride> => {
    const merged: Record<string, BloomThemeTokenOverride> = {}
    for (const tokens of layers.values()) Object.assign(merged, tokens)
    return merged
  }

  /** 把快照按当前模式解析后写 body 内联（DSH ThemeRuntime 同款落点）。 */
  const applyInline = (): void => {
    const dark = store.isDark()
    const body = document.body
    for (const [name, value] of Object.entries(resolved())) {
      body.style.setProperty(name, dark ? value.dark : value.light)
    }
  }

  /**
   * 已请求、宿主尚未落定的档位。宿主的状态翻转可以带整页过渡（延后一两帧），而上游
   * 在 setTheme 返回后**立刻**回读快照（appearance.ts setMode → notifyAppearanceChange、
   * 菜单模式行重读 preference）——这期间按请求值应答，宿主落定后由 __settleMode 摘掉。
   */
  let pending: { preference: BloomDisplayMode; dark: boolean } | undefined
  const settle = (): void => {
    if (pending && store.getMode() === pending.preference) pending = undefined
  }
  const snapshotOf = (): { preference: BloomDisplayMode; active: { colorScheme: 'light' | 'dark' } } => {
    const dark = pending ? pending.dark : store.isDark()
    return {
      preference: pending ? pending.preference : store.getMode(),
      active: { colorScheme: dark ? ('dark' as const) : ('light' as const) },
    }
  }

  return {
    // 上游 appearance.ts 读 `getTheme()?.preference` 与 `?.active?.colorScheme`
    // （裸字符串会让 preference 解析成 undefined → 落 system 跟随浏览器偏好，
    // 插件面板深浅与宿主脱钩——2026-12-09 实测）。必须回快照形状。
    getTheme: snapshotOf,
    setTheme: (mode) => {
      if (mode !== 'light' && mode !== 'dark' && mode !== 'system') return
      pending = {
        preference: mode,
        dark: store.resolveDark?.(mode) ?? mode === 'dark',
      }
      store.setMode(mode)
      // 没走过渡时宿主已同步落定，别让 pending 多留一拍。
      settle()
    },
    overrideTokens: (source, tokens) => {
      layers.set(source, { ...tokens })
      applyInline()
      publishOverrides(resolved())
      const onModeChange = (): void => applyInline()
      modeListeners.add(onModeChange)
      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        modeListeners.delete(onModeChange)
        layers.delete(source)
        const body = document.body
        for (const name of Object.keys(tokens)) body.style.removeProperty(name)
        publishOverrides(resolved())
      }
    },
    /** 明暗切换时重解析内联值（boot.ts 把 store 变更接到这）。 */
    __notifyModeChange: (): void => {
      applyInline()
    },
    /** 宿主档位落定后摘掉请求值（host.tsx 在 store 的 mode/darkMode 变化时调）。 */
    __settleMode: (): void => {
      settle()
    },
    __subscribeModeChange: (listener: () => void): (() => void) => {
      modeListeners.add(listener)
      return () => {
        modeListeners.delete(listener)
      }
    },
  } as BloomThemeServiceFace & {
    __notifyModeChange(): void
    __settleMode(): void
    __subscribeModeChange(listener: () => void): () => void
  }
}
