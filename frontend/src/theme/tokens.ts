import { PALETTE } from '../gaea/bloomTheme/vendor/vendorPalette'
import {
  contrastRatio,
  hexToRgbTuple,
  mixOklchHex,
  oklchToHex,
  rgba,
} from './color'

/** 上游变体名即主题预设名（数据跟随 vendorPalette 生成件）。 */
type ThemePreset = keyof typeof PALETTE

/** 共享对比端点与语义状态色（主题无关的 gaea 常量，原 bloomPalette 层随移）。 */
const NEUTRAL_PALETTE = {
  black: 'oklch(0% 0 0)',
  white: 'oklch(100% 0 0)',
  darkInk: 'oklch(22% 0.006 250)',
} as const

const STATE_PALETTE = {
  success: {
    light: 'oklch(45% 0.14 150)',
    dark: 'oklch(72% 0.12 150)',
  },
  warning: {
    light: 'oklch(45% 0.11 75)',
    dark: 'oklch(80% 0.12 75)',
  },
  warningLabel: {
    light: 'oklch(40% 0.09 75)',
    dark: 'oklch(88% 0.1 75)',
  },
  danger: {
    light: 'oklch(45% 0.16 25)',
    dark: 'oklch(72% 0.16 25)',
  },
} as const

export interface ThemeTokens {
  colorPrimary: string
  onPrimary: string
  primaryContainer: string
  onPrimaryContainer: string
  surface: string
  bodyBackground: string
  onSurface: string
  surfaceVariant: string
  onSurfaceVariant: string
  surfaceContainer: string
  surfaceContainerLow: string
  surfaceContainerHigh: string
  surfaceContainerHighest: string
  surfaceTint1: string
  surfaceTint2: string
  surfaceTint3: string
  surfaceDim: string
  surfaceBright: string
  outline: string
  outlineVariant: string
  colorBgContainer: string
  colorBgLayout: string
  colorText: string
  colorTextSecondary: string
  colorTextTertiary: string
  colorBorder: string
  colorSuccess: string
  colorWarning: string
  colorInfo: string
  colorDestructive: string
  accentReadable: string
  labelSecondary: string
  labelTertiary: string
  labelCaption: string
  labelDimmed: string
  border1: string
  border2: string
  border3: string
  border4: string
  bloomGlow: string
  stateSuccessTertiary: string
  stateWarningTertiary: string
  stateWarningLabel: string
  stateDangerSecondary: string
  stateDangerHoverBg: string
  elevation1: string
  elevation2: string
  elevation3: string
  elevation4: string
  elevation5: string
  radiusSm: string
  radiusMd: string
  radiusLg: string
  radiusXl: string
  transitionFast: string
  transitionNormal: string
  transitionSlow: string
  accentRgb: string
  ambienceRgb: string
  motion1: string
  motion2: string
  motion3: string
  glow: string
  glassBg: string
  auroraBg: string
  tertiaryContainer: string
  onTertiaryContainer: string
  shellSidebar: string
}

const BLACK = oklchToHex(NEUTRAL_PALETTE.black)
const WHITE = oklchToHex(NEUTRAL_PALETTE.white)
const DARK_INK = oklchToHex(NEUTRAL_PALETTE.darkInk)
const SUCCESS_DARK = oklchToHex(STATE_PALETTE.success.dark)
const SUCCESS_LIGHT = oklchToHex(STATE_PALETTE.success.light)
const WARNING_DARK = oklchToHex(STATE_PALETTE.warning.dark)
const WARNING_LIGHT = oklchToHex(STATE_PALETTE.warning.light)
const WARNING_LABEL_DARK = oklchToHex(STATE_PALETTE.warningLabel.dark)
const WARNING_LABEL_LIGHT = oklchToHex(STATE_PALETTE.warningLabel.light)
const ERROR_DARK = oklchToHex(STATE_PALETTE.danger.dark)
const ERROR_LIGHT = oklchToHex(STATE_PALETTE.danger.light)

function rgbTuple(hex: string): string {
  return hexToRgbTuple(hex).join(',')
}

function rgbTupleToHex(tuple: string): string {
  const channels = tuple.split(',').map((part) => Math.max(0, Math.min(255, Number(part.trim()) || 0)))
  return `#${channels.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`
}

function mixTransparent(color: string, transparentPercent: number): string {
  return `color-mix(in oklch, ${color}, transparent ${transparentPercent}%)`
}

function mixBackground(color: string, background: string, backgroundPercent: number): string {
  return `color-mix(in oklch, ${color}, ${background} ${backgroundPercent}%)`
}

function ensureTextContrast(
  text: string,
  surfaces: string[],
  dark: boolean,
  white: string,
  darkInk: string,
): string {
  let candidate = text
  for (let step = 0; step < 12; step++) {
    if (surfaces.every((surface) => contrastRatio(candidate, surface) >= 4.5)) return candidate
    candidate = mixOklchHex(candidate, dark ? white : darkInk, 0.04)
  }
  return dark ? white : darkInk
}

function elevationTokens(dark: boolean, morandi: string): Pick<ThemeTokens,
'elevation1' | 'elevation2' | 'elevation3' | 'elevation4' | 'elevation5'> {
  const tint = `rgba(${morandi},${dark ? 0.18 : 0.08})`
  const shade = dark ? 'rgba(0,0,0,0.24)' : 'rgba(35,42,44,0.055)'
  return {
    elevation1: `0 1px 2px ${shade}`,
    elevation2: `0 1px 2px ${shade}, 0 8px 22px ${tint}`,
    elevation3: `0 2px 4px ${shade}, 0 14px 34px ${tint}`,
    elevation4: `0 4px 10px ${shade}, 0 22px 54px ${tint}`,
    elevation5: `0 8px 18px ${shade}, 0 34px 84px ${tint}`,
  }
}

/**
 * 一张主题的骨架色——派生层的全部输入（不透明 hex / 'r,g,b' 三元组）。
 *
 * 两个来源给出同一形状：
 *   · 上游皮肤解析值（bloomTheme/tokenBridge 读 body 上已按配色×明暗算好的令牌）；
 *   · 色板推导（sourceFromPalette，只在上游还没接上/加载失败时兜底）。
 * 派生规则只写一份，两个来源换进去得到同一套 gaea 语义令牌。
 */
export interface ThemeSource {
  dark: boolean
  /** 可读强调轨：主色、主按钮填充（上游 readableAccent）。 */
  accent: string
  /** 正文墨色（上游 label-primary）。 */
  text: string
  /** 页面底（上游 bg-base）。 */
  base: string
  /** 阅读面 / 容器（上游 bg-layer-1）。 */
  layer1: string
  /** 次级面（上游 bg-layer-2）。 */
  layer2: string
  /** 三级面（上游 bg-layer-3）。 */
  layer3: string
  /** 壳层侧栏底（上游 specific-sidebar-fill）。 */
  sidebar: string
  /** 气质轨（上游 morandi）：hex 供 rgba() 取三元组，morandiRgb 是 'r,g,b' 原样下发。 */
  morandi: string
  morandiRgb: string
  /** 动效三色（上游 motion 谱）。 */
  motion: readonly [string, string, string]
}

/** a 与 b 是同一个颜色时，让 a 从 b 往 step 方向再走一小步（保证相邻台阶可区分）。 */
function stepIfSame(a: string, b: string, step: string): string {
  return a.toLowerCase() === b.toLowerCase() ? mixOklchHex(b, step, 0.03) : a
}

/** gaea 语义令牌派生：M3 台阶、对比度保障、阴影、圆角、过渡——上游没有对应物的都在这里算。 */
export function deriveThemeTokens(s: ThemeSource): ThemeTokens {
  const { dark, accent, text, morandi, morandiRgb, motion } = s
  const black = BLACK
  const white = WHITE
  // 阅读面取上游的第一层面：底色干净、强调色只留在主色与氛围上。
  const surface = s.layer1
  const bodyBackground = s.base
  const container = s.layer2
  // 上游的第 3 层默认与第 2 层同值（tokens.ts 的 bg-layer-3 = sf2）；gaea 的表面台阶
  // 要求 surface / low / container / high / highest 层层可分，第 3 层同值时按第 2 层
  // 往「更深」的方向（亮色压暗、暗色提亮）再走一小步。
  const containerHigh = stepIfSame(s.layer3, container, dark ? white : black)
  const containerHighest = mixOklchHex(
    mixOklchHex(containerHigh, dark ? white : black, dark ? 0.075 : 0.045),
    morandi,
    dark ? 0.045 : 0.022,
  )
  const surfaceContainerLow = mixOklchHex(surface, container, dark ? 0.52 : 0.46)
  const surfaceTint1 = container
  const surfaceTint2 = containerHigh
  const surfaceTint3 = containerHighest
  const textSurfaces = [surface, container, containerHigh, containerHighest, s.sidebar]
  const secondary = ensureTextContrast(
    mixOklchHex(text, bodyBackground, dark ? 0.30 : 0.28),
    textSurfaces,
    dark,
    white,
    DARK_INK,
  )
  const tertiary = ensureTextContrast(
    mixOklchHex(text, bodyBackground, dark ? 0.35 : 0.32),
    textSurfaces,
    dark,
    white,
    DARK_INK,
  )
  const labelSecondary = mixTransparent(text, dark ? 30 : 28)
  const labelTertiary = mixTransparent(text, dark ? 35 : 32)
  const labelCaption = mixTransparent(text, dark ? 40 : 35)
  const labelDimmed = mixTransparent(text, dark ? 43 : 37)
  // 暗色边线走气质轨（前景色混透明在暗底上是一圈白雾），亮色仍用墨色混。
  const border1 = dark ? rgba(morandi, 0.10) : mixTransparent(text, 90)
  const border2 = dark ? rgba(morandi, 0.18) : mixTransparent(text, 80)
  const border3 = dark ? rgba(morandi, 0.28) : mixTransparent(text, 70)
  const border4 = dark ? rgba(morandi, 0.40) : mixTransparent(text, 60)
  const success = dark ? SUCCESS_DARK : SUCCESS_LIGHT
  const warning = dark ? WARNING_DARK : WARNING_LIGHT
  const destructive = dark ? ERROR_DARK : ERROR_LIGHT
  const stateSuccessTertiary = mixBackground(success, bodyBackground, dark ? 78 : 88)
  const stateWarningTertiary = mixBackground(warning, bodyBackground, dark ? 78 : 88)
  const stateWarningLabel = dark ? WARNING_LABEL_DARK : WARNING_LABEL_LIGHT
  const stateDangerHoverBg = mixTransparent(destructive, dark ? 86 : 90)
  const accentContainer = mixOklchHex(accent, bodyBackground, dark ? 0.78 : 0.88)
  const tertiaryContainer = mixOklchHex(motion[1], surface, dark ? 0.80 : 0.86)
  const auroraBg = dark
    ? [
        `radial-gradient(1200px circle at 8% -6%, ${rgba(morandi, 0.12)}, transparent 58%)`,
        `radial-gradient(1000px circle at 95% 0%, ${rgba(morandi, 0.085)}, transparent 60%)`,
        `radial-gradient(900px circle at 96% 100%, ${rgba(morandi, 0.065)}, transparent 64%)`,
        `linear-gradient(155deg, ${surface} 0%, ${mixOklchHex(surface, container, 0.40)} 54%, ${mixOklchHex(surface, black, 0.075)} 100%)`,
      ].join(', ')
    : [
        `linear-gradient(180deg, ${mixOklchHex(surface, white, 0.34)} 0%, ${surface} 44%, ${mixOklchHex(surface, white, 0.48)} 100%)`,
        `radial-gradient(1100px circle at 94% -8%, ${rgba(morandi, 0.075)}, transparent 64%)`,
        `radial-gradient(900px circle at 8% 10%, ${rgba(morandi, 0.045)}, transparent 66%)`,
      ].join(', ')

  return {
    colorPrimary: accent,
    onPrimary: bodyBackground,
    primaryContainer: accentContainer,
    onPrimaryContainer: text,
    surface,
    bodyBackground,
    onSurface: text,
    surfaceVariant: mixOklchHex(surface, container, 0.70),
    onSurfaceVariant: secondary,
    surfaceContainer: container,
    surfaceContainerLow,
    surfaceContainerHigh: containerHigh,
    surfaceContainerHighest: containerHighest,
    surfaceTint1,
    surfaceTint2,
    surfaceTint3,
    surfaceDim: mixOklchHex(surface, black, dark ? 0.14 : 0.04),
    surfaceBright: mixOklchHex(surface, white, dark ? 0.14 : 0.28),
    outline: border2,
    outlineVariant: border1,
    colorBgContainer: surface,
    colorBgLayout: bodyBackground,
    colorText: text,
    colorTextSecondary: secondary,
    colorTextTertiary: tertiary,
    colorBorder: border1,
    colorSuccess: success,
    colorWarning: warning,
    colorInfo: accent,
    colorDestructive: destructive,
    accentReadable: accent,
    labelSecondary,
    labelTertiary,
    labelCaption,
    labelDimmed,
    border1,
    border2,
    border3,
    border4,
    bloomGlow: rgba(morandi, dark ? 0.34 : 0.20),
    stateSuccessTertiary,
    stateWarningTertiary,
    stateWarningLabel,
    stateDangerSecondary: destructive,
    stateDangerHoverBg,
    ...elevationTokens(dark, morandiRgb),
    // iOS-inspired compact web scale. Continuous curvature is applied by
    // appearance/corner-shape.css; these remain plain-radius fallbacks.
    radiusSm: '6px',
    radiusMd: '8px',
    radiusLg: '10px',
    radiusXl: '12px',
    // Short, interruptible state transitions. Exit animations opt into the
    // faster end of this range instead of inheriting a long global duration.
    transitionFast: '100ms cubic-bezier(0.22, 1, 0.36, 1)',
    transitionNormal: '160ms cubic-bezier(0.22, 1, 0.36, 1)',
    transitionSlow: '220ms cubic-bezier(0.22, 1, 0.36, 1)',
    accentRgb: rgbTuple(accent),
    ambienceRgb: morandiRgb,
    motion1: motion[0],
    motion2: motion[1],
    motion3: motion[2],
    glow: accent,
    glassBg: rgba(container, dark ? 0.74 : 0.68),
    auroraBg,
    tertiaryContainer,
    onTertiaryContainer: text,
    shellSidebar: s.sidebar,
  }
}

/**
 * 上游 surfacePalette（dsh-bloom-theme src/theme-tokens.ts）的兜底镜像：面底色取色板
 * 的色相、彩度归一（亮 0.004 / 暗 0.006），底色比 bg 再压暗一档——"颜色集中在强调与
 * 氛围上，阅读/导航/输入各占独立平面"。上游在线时不用这条（tokenBridge 直接读它的
 * 解析值），只让首帧与插件失败时的兜底和上游同一观感。
 */
function flatPlanes(spec: string, dark: boolean): { base: string; layer1: string; layer2: string; sidebar: string } {
  const match = /^oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)$/.exec(spec)
  const lightness = match ? Number(match[1]) : dark ? 24 : 97
  const hue = match ? Number(match[3]) : 240
  const base = dark ? Math.max(18, Math.min(23, lightness - 5)) : lightness
  const colour = (l: number): string => oklchToHex(`oklch(${l.toFixed(2)}% ${dark ? 0.006 : 0.004} ${hue})`)
  return {
    base: colour(base),
    layer1: colour(Math.min(99.2, base + (dark ? 5 : 1.5))),
    layer2: colour(base + (dark ? 9 : -2.2)),
    sidebar: colour(base - (dark ? 1 : 1.7)),
  }
}

/** 色板 → 骨架色（兜底来源）：强调轨/墨色取色板可读轨，面底色走 flatPlanes。 */
export function sourceFromPalette(base: ThemePreset, darkMode: boolean): ThemeSource {
  const palette = PALETTE[base]
  const planes = flatPlanes(darkMode ? palette.bgD : palette.bgL, darkMode)
  const accentRaw = oklchToHex(darkMode ? palette.accentD : palette.accentL)
  const [motion1, motion2, motion3] = darkMode ? palette.motionD : palette.motionL
  return {
    dark: darkMode,
    // 上游 readableAccent：暗色用 accentD 原值，亮色先把 accentL 压深 12% 再当界面墨色。
    accent: darkMode ? accentRaw : mixOklchHex(accentRaw, BLACK, 0.12),
    text: oklchToHex(darkMode ? palette.txD : palette.txL),
    base: planes.base,
    layer1: planes.layer1,
    layer2: planes.layer2,
    layer3: planes.layer2,
    sidebar: planes.sidebar,
    morandi: rgbTupleToHex(palette.morandi),
    morandiRgb: palette.morandi.replace(/\s+/g, ''),
    motion: [oklchToHex(motion1), oklchToHex(motion2), oklchToHex(motion3)],
  }
}

export function getBloomThemeTokens(base: ThemePreset, darkMode: boolean): ThemeTokens {
  return deriveThemeTokens(sourceFromPalette(base, darkMode))
}
