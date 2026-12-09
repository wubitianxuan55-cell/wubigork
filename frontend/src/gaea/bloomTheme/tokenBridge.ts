// 上游 → gaea 的数据桥（令牌面）。
//
// 上游皮肤（bloom.css）按「配色 × 明暗」把 100 多个 --dsw-* / --bloom-* 令牌写在 body 上，
// 那是主题颜色的唯一真源——gaea 不再自己从色板推一套平行实现，只做三件事：
//   1. read：读 body 上的计算值（已含上游 overrideTokens 压进来的内联覆盖）；
//   2. resolve：把值算成 sRGB + alpha——纯 JS 按 CSS Color 4 解析（theme/cssColor.ts），
//      不碰 canvas 像素读回（2026-12-09 事故：同一段读回代码无头 Edge 正常、真机
//      WebView2 读回全零，整套主题被压成 #000000）；
//   3. map：换名成 gaea 语义令牌（ThemeTokens）。上游有精确对应物的直接取（边线四档、
//      标签四档、状态色…），没有的（M3 台阶、阴影、圆角、对比度保障）由
//      theme/tokens 的 deriveThemeTokens 从映射来的骨架色派生。
// 上游没接上（首帧、插件加载失败）或骨架色解不出来时本桥不出声，App 退回色板兜底。
import { parseCssColor, type RgbaColor } from '../../theme/cssColor'
import { deriveThemeTokens, type ThemeSource, type ThemeTokens } from '../../theme/tokens'
import { subscribeBloomOverrides } from './themeService'

/** 解析后的颜色：sRGB 0~255 + alpha 0~1（见 theme/cssColor.ts）。 */
type Rgba = RgbaColor
export type { Rgba }

/** 令牌名 → 解析后的颜色。 */
export type ResolvedTokens = Record<string, Rgba>

const asHex = (c: Rgba): string =>
  `#${[c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

const asCss = (c: Rgba): string =>
  c.a >= 0.999 ? asHex(c) : `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${Number(c.a.toFixed(3))})`

/** 'r, g, b' 裸三元组（--bloom-morandi 就是这个形态，给 rgba(var()) 直接拼）——不是颜色串，按数字读。 */
function parseRgbTuple(raw: string): Rgba | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/.exec(raw)
  if (!match) return undefined
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: 1 }
}

const asRgbTuple = (c: Rgba): string => `${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)}`

/** 骨架色在上游令牌表里的名字（按序取第一个解得出的）。 */
const SOURCE_NAMES = {
  accent: ['--dsw-alias-brand-primary', '--bloom-accent'],
  text: ['--dsw-alias-label-primary'],
  base: ['--dsw-alias-bg-base'],
  layer1: ['--dsw-alias-bg-layer-1'],
  layer2: ['--dsw-alias-bg-layer-2'],
  layer3: ['--dsw-alias-bg-layer-3', '--dsw-alias-bg-layer-2'],
  sidebar: ['--dsw-specific-sidebar-fill', '--dsw-alias-bg-base'],
  morandi: ['--bloom-morandi'],
} as const

const MOTION_NAMES = ['--bloom-motion-1', '--bloom-motion-2', '--bloom-motion-3'] as const

/** gaea 令牌里上游有精确对应物的那些（直接换名取值，alpha 原样保留）。 */
const DIRECT_NAMES = {
  colorSuccess: '--dsw-alias-state-success-primary',
  colorWarning: '--dsw-alias-state-warn-primary',
  colorDestructive: '--dsw-alias-state-error-primary',
  stateWarningLabel: '--dsw-alias-state-warn-label',
  stateSuccessTertiary: '--dsw-alias-state-success-tertiary',
  stateWarningTertiary: '--dsw-alias-state-warn-tertiary',
  stateDangerSecondary: '--dsw-alias-state-error-secondary',
  stateDangerHoverBg: '--dsw-alias-interactive-bg-hover-danger',
  labelSecondary: '--dsw-alias-label-secondary',
  labelTertiary: '--dsw-alias-label-tertiary',
  labelCaption: '--dsw-alias-label-caption',
  labelDimmed: '--dsw-alias-label-dimmed',
  bloomGlow: '--bloom-glow',
} as const

const BORDER_NAMES = ['--dsw-alias-border-l1', '--dsw-alias-border-l2', '--dsw-alias-border-l3', '--dsw-alias-border-l4'] as const

/** 本桥要读的上游令牌全集（sync 脚本对账的 contract.tokens 的子集）。 */
export const BRIDGE_TOKEN_NAMES: readonly string[] = [
  ...Object.values(SOURCE_NAMES).flat(),
  ...MOTION_NAMES,
  ...Object.values(DIRECT_NAMES),
  ...BORDER_NAMES,
]

/** 读 body 上游令牌的计算值并逐个解色；皮肤还没落到 body 上时回 undefined。 */
export function readUpstreamTheme(
  resolve: (value: string) => Rgba | undefined = parseCssColor,
  doc: Document = document,
): ResolvedTokens | undefined {
  const body = doc.body
  // data-bloom-variant 由上游 installSkin 写入：没有它说明皮肤没装上，body 上的值不是上游的。
  if (!body || !body.dataset.bloomVariant) return undefined
  const computed = doc.defaultView?.getComputedStyle(body)
  if (!computed) return undefined
  const inherited = doc.defaultView?.getComputedStyle(doc.documentElement)
  const out: ResolvedTokens = {}
  for (const name of BRIDGE_TOKEN_NAMES) {
    const raw = computed.getPropertyValue(name).trim()
    if (raw === '') continue
    // :root 上 dswTokens.css 把同名令牌链到 gaea 自己的令牌：body 值与 :root 值相同＝上游没在
    // body 上写这个令牌（改了名/半装）。这种不读——读了就是把 gaea 的值回灌给自己、把它冻在
    // 兜底值上；跳过后这一项走派生层的回落。
    if (inherited?.getPropertyValue(name).trim() === raw) continue
    const color = parseRgbTuple(raw) ?? resolve(raw)
    if (color !== undefined) out[name] = color
  }
  return Object.keys(out).length === 0 ? undefined : out
}

/**
 * 上游令牌 → gaea 语义令牌（纯函数）。
 * 骨架色缺任何一项、或解出来是半透明的（上游改了令牌名/皮肤半装/解色器读了空值），
 * 就回 undefined，调用方继续用兜底——绝不拿透明的墨色和面底凑一套「全黑」主题。
 */
export function mapUpstreamTheme(resolved: ResolvedTokens, dark: boolean): ThemeTokens | undefined {
  const pick = (names: readonly string[]): Rgba | undefined => {
    for (const name of names) {
      const color = resolved[name]
      if (color !== undefined) return color
    }
    return undefined
  }
  const opaque = (color: Rgba | undefined): Rgba | undefined =>
    color !== undefined && color.a >= 0.999 ? color : undefined
  const accent = opaque(pick(SOURCE_NAMES.accent))
  const text = opaque(pick(SOURCE_NAMES.text))
  const base = opaque(pick(SOURCE_NAMES.base))
  const layer1 = opaque(pick(SOURCE_NAMES.layer1))
  const layer2 = opaque(pick(SOURCE_NAMES.layer2))
  if (!accent || !text || !base || !layer1 || !layer2) return undefined

  const morandi = pick(SOURCE_NAMES.morandi)
  const accentHex = asHex(accent)
  const motionColor = (index: number): string => {
    const color = resolved[MOTION_NAMES[index]]
    return color ? asHex(color) : accentHex
  }
  const mood = morandi ?? accent
  const source: ThemeSource = {
    dark,
    accent: accentHex,
    text: asHex(text),
    base: asHex(base),
    layer1: asHex(layer1),
    layer2: asHex(layer2),
    layer3: asHex(pick(SOURCE_NAMES.layer3) ?? layer2),
    sidebar: asHex(pick(SOURCE_NAMES.sidebar) ?? base),
    // 上游 morandi 是 'r, g, b' 三元组：hex 供派生层取色，三元组原样下发 --gaea-ambience-rgb。
    // 上游每个配色都写这个值（与 --bloom-accent 同一段模板）；缺了就在调子内退回主色。
    morandi: asHex(mood),
    morandiRgb: asRgbTuple(mood),
    motion: [motionColor(0), motionColor(1), motionColor(2)],
  }
  const derived = deriveThemeTokens(source)

  const direct: Partial<ThemeTokens> = {}
  const override = direct as Record<string, string>
  for (const [token, name] of Object.entries(DIRECT_NAMES)) {
    const color = resolved[name]
    if (color !== undefined) override[token] = asCss(color)
  }
  const borders = BORDER_NAMES.map((name) => resolved[name])
  if (borders.every((color): color is Rgba => color !== undefined)) {
    const [b1, b2, b3, b4] = (borders as Rgba[]).map(asCss)
    Object.assign(override, { border1: b1, border2: b2, border3: b3, border4: b4, outline: b2, outlineVariant: b1, colorBorder: b1 })
  }
  return { ...derived, ...direct }
}

export interface BridgedTheme {
  tokens: ThemeTokens
  /** 这套令牌是按哪个明暗解析的（body 当前的深色标记）。 */
  dark: boolean
  variant: string
}

interface BridgeSnapshot {
  version: number
  theme: BridgedTheme | undefined
}

let snapshot: BridgeSnapshot = { version: 0, theme: undefined }
const listeners = new Set<() => void>()

/** 当前桥接主题；上游没接上时 undefined。 */
export function getBridgedTheme(): BridgedTheme | undefined {
  return snapshot.theme
}

export function getBridgedThemeVersion(): number {
  return snapshot.version
}

export function subscribeBridgedTheme(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function sameTheme(a: BridgedTheme | undefined, b: BridgedTheme | undefined): boolean {
  if (a === b) return true
  if (!a || !b || a.dark !== b.dark || a.variant !== b.variant) return false
  const left = a.tokens as unknown as Record<string, string>
  const right = b.tokens as unknown as Record<string, string>
  return Object.keys(left).every((key) => left[key] === right[key])
}

function computeBridgedTheme(resolve: (value: string) => Rgba | undefined): BridgedTheme | undefined {
  if (typeof document === 'undefined') return undefined
  const resolved = readUpstreamTheme(resolve)
  if (!resolved) return undefined
  const body = document.body
  const dark = body.hasAttribute('data-ds-dark-theme')
  const tokens = mapUpstreamTheme(resolved, dark)
  if (!tokens) return undefined
  return { tokens, dark, variant: body.dataset.bloomVariant ?? '' }
}

/** 重读上游令牌并发布（值没变就不发）。触发点：上游激活、body 配色/明暗标记变化、覆盖层变化。 */
export function refreshBridgedTheme(resolve: (value: string) => Rgba | undefined = parseCssColor): void {
  const next = computeBridgedTheme(resolve)
  if (sameTheme(next, snapshot.theme)) return
  snapshot = { version: snapshot.version + 1, theme: next }
  for (const listener of [...listeners]) {
    try {
      listener()
    } catch (error) {
      console.error('[bloomTheme] bridged theme listener threw:', error)
    }
  }
}

/**
 * 挂桥：观察 body 的配色/明暗标记与上游覆盖层，变化即重映射。返回卸载函数。
 * resolver 只为测试注入（换成记下调用值的桩）；真实宿主用默认的纯 JS 解析器。
 */
export function mountThemeBridge(resolver?: (value: string) => Rgba | undefined): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {}
  const resolve = resolver ?? parseCssColor
  const observer = new MutationObserver(() => refreshBridgedTheme(resolve))
  observer.observe(document.body, { attributes: true, attributeFilter: ['data-bloom-variant', 'data-ds-dark-theme'] })
  const unsubscribeOverrides = subscribeBloomOverrides(() => refreshBridgedTheme(resolve))
  refreshBridgedTheme(resolve)
  return () => {
    observer.disconnect()
    unsubscribeOverrides()
  }
}

/** 仅测试用：清掉模块级快照。 */
export function resetThemeBridgeForTests(): void {
  snapshot = { version: 0, theme: undefined }
  listeners.clear()
}
