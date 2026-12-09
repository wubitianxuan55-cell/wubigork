/**
 * CSS 颜色串 → sRGB + alpha，纯 JS（不碰 canvas / getComputedStyle）。
 *
 * 上游 dsh-bloom-theme 写在 body 上的令牌只有四种写法：
 *   oklch(L% C H) · color-mix(in oklch, X, transparent N%) ·
 *   color-mix(in oklch, X 88%, black) · rgba(r, g, b, a)
 * 这里按 CSS Color 4 的定义把它们算成数值，供需要数值的派生层与 antd 主题对象用
 * （antd 不认 oklch，WCAG 对比度也要算通道）。颜色本身在级联里怎么画是浏览器的事，
 * 这里只在「必须拿到数字」的那几处出手。
 *
 * 为什么不用 canvas 画一笔再读像素：2026-12-09 装机版暗色「深字压深底」事故——
 * 同一段读回代码在无头 Edge 里正常、在本机真 WebView2 里读回全零，令牌桥把整套
 * 主题压成了 #000000。像素读回依赖运行环境的渲染状态，不该出现在主题真源的链路上。
 */

export interface RgbaColor {
  /** 0~255，不取整（中间值参与混色，只在落成字符串时取整）。 */
  r: number
  g: number
  b: number
  /** 0~1。 */
  a: number
}

type Oklab = { l: number; a: number; b: number }
type Oklch = { l: number; c: number; h: number }

const NAMED: Record<string, RgbaColor> = {
  transparent: { r: 0, g: 0, b: 0, a: 0 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  white: { r: 255, g: 255, b: 255, a: 1 },
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

const linearToSrgb = (value: number): number => {
  const c = clamp01(value)
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

const srgbToLinear = (value: number): number => {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function oklabToLinearSrgb({ l, a, b }: Oklab): [number, number, number] {
  const lPrime = l + 0.3963377774 * a + 0.2158037573 * b
  const mPrime = l - 0.1055613458 * a - 0.0638541728 * b
  const sPrime = l - 0.0894841775 * a - 1.291485548 * b
  const l3 = lPrime ** 3
  const m3 = mPrime ** 3
  const s3 = sPrime ** 3
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ]
}

function linearSrgbToOklab(r: number, g: number, b: number): Oklab {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
  const lCube = Math.cbrt(l)
  const mCube = Math.cbrt(m)
  const sCube = Math.cbrt(s)
  return {
    l: 0.2104542553 * lCube + 0.793617785 * mCube - 0.0040720468 * sCube,
    a: 1.9779984951 * lCube - 2.428592205 * mCube + 0.4505937099 * sCube,
    b: 0.0259040371 * lCube + 0.7827717662 * mCube - 0.808675766 * sCube,
  }
}

const toOklch = ({ l, a, b }: Oklab): Oklch => ({
  l,
  c: Math.hypot(a, b),
  h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
})

/** OKLCH → sRGB。超出 sRGB 色域的按 CSS Color 4 降彩度（保明度保色相），不是逐通道硬裁。 */
function oklchToRgba(l: number, c: number, h: number, alpha: number): RgbaColor {
  const radians = (h * Math.PI) / 180
  const paint = (chroma: number): [number, number, number] =>
    oklabToLinearSrgb({ l, a: chroma * Math.cos(radians), b: chroma * Math.sin(radians) })
  const inGamut = ([r, g, b]: [number, number, number]): boolean =>
    r >= -1e-4 && r <= 1 + 1e-4 && g >= -1e-4 && g <= 1 + 1e-4 && b >= -1e-4 && b <= 1 + 1e-4
  let linear = paint(c)
  if (!inGamut(linear)) {
    // 二分找仍在色域内的最大彩度：灰轴上彩度 0 必在域内。
    let low = 0
    let high = c
    for (let step = 0; step < 24; step++) {
      const mid = (low + high) / 2
      if (inGamut(paint(mid))) low = mid
      else high = mid
    }
    linear = paint(low)
  }
  return {
    r: linearToSrgb(linear[0]) * 255,
    g: linearToSrgb(linear[1]) * 255,
    b: linearToSrgb(linear[2]) * 255,
    a: alpha,
  }
}

function toOklchColor(color: RgbaColor): Oklch {
  return toOklch(
    linearSrgbToOklab(srgbToLinear(color.r), srgbToLinear(color.g), srgbToLinear(color.b)),
  )
}

/** 数字或百分比；`none` 当 0（色相/彩度的缺省写法）。 */
function numberOrPercent(token: string | undefined, percentScale: number): number | undefined {
  if (token === undefined) return undefined
  if (token === 'none') return 0
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(%)?$/.exec(token)
  if (!match) return undefined
  const value = Number(match[1])
  return match[2] === '%' ? (value / 100) * percentScale : value
}

function parseHex(input: string): RgbaColor | undefined {
  const match = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(input)
  if (!match) return undefined
  let digits = match[1]
  if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join('')
  const channel = (index: number): number => Number.parseInt(digits.slice(index * 2, index * 2 + 2), 16)
  return {
    r: channel(0),
    g: channel(1),
    b: channel(2),
    a: digits.length === 8 ? channel(3) / 255 : 1,
  }
}

/** rgb() / rgba()：逗号与空格两种写法、斜杠 alpha、百分比通道都认。 */
function parseRgb(body: string): RgbaColor | undefined {
  const [channelPart, alphaPart] = body.split('/')
  const parts = channelPart.trim().split(/[\s,]+/).filter(Boolean)
  // 旧写法 rgba(r, g, b, a)：alpha 是第 4 个逗号参数；新写法 alpha 走斜杠。
  const legacyAlpha = alphaPart === undefined && parts.length === 4 ? parts[3] : undefined
  const channels = parts.slice(0, 3).map((part) => numberOrPercent(part, 255))
  if (channels.length !== 3 || channels.some((channel) => channel === undefined)) return undefined
  const alphaToken = alphaPart?.trim() ?? legacyAlpha
  let alpha = 1
  if (alphaToken !== undefined) {
    const parsed = numberOrPercent(alphaToken, 1)
    if (parsed === undefined) return undefined
    alpha = parsed
  }
  const [r, g, b] = channels as [number, number, number]
  return { r, g, b, a: clamp01(alpha) }
}

/** oklch(L C H [/ alpha])：L 带百分号或 0~1 数值（浏览器序列化用后者）都认。 */
function parseOklch(body: string): RgbaColor | undefined {
  if (/^\s*from\b/i.test(body)) return undefined
  const [colorPart, alphaPart] = body.split('/')
  const parts = colorPart.trim().split(/\s+/).filter(Boolean)
  if (parts.length !== 3) return undefined
  const lightness = numberOrPercent(parts[0], 1)
  const chroma = numberOrPercent(parts[1], 0.4)
  const hue = numberOrPercent(parts[2], 360)
  if (lightness === undefined || chroma === undefined || hue === undefined) return undefined
  let alpha = 1
  if (alphaPart !== undefined) {
    const parsed = numberOrPercent(alphaPart.trim(), 1)
    if (parsed === undefined) return undefined
    alpha = parsed
  }
  return oklchToRgba(lightness, chroma, hue, clamp01(alpha))
}

/** 按顶层逗号切分（括号内的逗号不切）。 */
function splitTopLevel(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '(') depth++
    else if (char === ')') depth--
    else if (char === ',' && depth === 0) {
      parts.push(text.slice(start, index))
      start = index + 1
    }
  }
  parts.push(text.slice(start))
  return parts.map((part) => part.trim()).filter(Boolean)
}

/** 一段混色成分：颜色串 + 可选的尾随百分比（`oklch(…) 88%`）。没写百分比时为 undefined。 */
function parseMixPart(part: string): { color: RgbaColor; percent: number | undefined } | undefined {
  const match = /^(.*?)\s+([\d.]+)%$/.exec(part)
  const color = parseCssColor(match ? match[1] : part)
  if (!color) return undefined
  return { color, percent: match ? Number(match[2]) : undefined }
}

/**
 * color-mix(in <space>, A [p%], B [q%])。上游只用 oklch；透明一侧的成分按规范取另一侧
 * 的颜色（混透明只降不透明度、不染黑）。别的色彩空间没有对应的上游令牌，不猜——回 undefined。
 */
function parseColorMix(body: string): RgbaColor | undefined {
  const head = /^in\s+([a-z-]+)\s*,\s*([\s\S]+)$/i.exec(body.trim())
  if (!head) return undefined
  const space = head[1].toLowerCase()
  const parts = splitTopLevel(head[2])
  if (parts.length !== 2) return undefined
  const first = parseMixPart(parts[0])
  const second = parseMixPart(parts[1])
  if (!first || !second) return undefined
  // 只写一侧的百分比时，另一侧补成 100% 减去它（CSS Color 5）；两侧都没写就是各半。
  const firstPercent = first.percent ?? (second.percent === undefined ? 100 : 100 - second.percent)
  const secondPercent = second.percent ?? (first.percent === undefined ? 100 : 100 - first.percent)
  // 某一侧超过 100% 时两侧同比例缩回去。
  const scale = 100 / Math.max(firstPercent, secondPercent, 100)
  const total = (firstPercent + secondPercent) * scale
  if (total <= 0) return undefined
  const weight = (secondPercent * scale) / total
  const a = first.color
  const b = second.color
  const alpha = a.a * (1 - weight) + b.a * weight
  // 一侧全透明时，它的颜色成分没有意义：按另一侧算（CSS Color 5 的透明插值规则）。
  const left = a.a === 0 ? { ...b, a: 0 } : a
  const right = b.a === 0 ? { ...a, a: 0 } : b
  if (space === 'srgb') {
    return {
      r: left.r + (right.r - left.r) * weight,
      g: left.g + (right.g - left.g) * weight,
      b: left.b + (right.b - left.b) * weight,
      a: alpha,
    }
  }
  if (space !== 'oklch') return undefined
  const leftOklch = toOklchColor(left)
  const rightOklch = toOklchColor(right)
  // 色相 powerless（彩度≈0）的一侧取另一侧的色相，再做短弧插值。
  const leftHue = leftOklch.c < 1e-4 ? rightOklch.h : leftOklch.h
  const rightHue = rightOklch.c < 1e-4 ? leftOklch.h : rightOklch.h
  const hueDelta = ((rightHue - leftHue + 540) % 360) - 180
  return oklchToRgba(
    leftOklch.l + (rightOklch.l - leftOklch.l) * weight,
    leftOklch.c + (rightOklch.c - leftOklch.c) * weight,
    (leftHue + hueDelta * weight + 360) % 360,
    alpha,
  )
}

/**
 * 解析一个 CSS 颜色串。认 hex / rgb / oklch / color-mix(in oklch|srgb) / black、white、transparent；
 * var()、相对色、hsl 等没见过的写法回 undefined，由调用方决定跳过还是回落。
 */
export function parseCssColor(value: string): RgbaColor | undefined {
  const input = value.trim()
  const named = NAMED[input.toLowerCase()]
  if (named) return named
  if (input.startsWith('#')) return parseHex(input)
  const call = /^([a-z-]+)\(([\s\S]*)\)$/i.exec(input)
  if (!call) return undefined
  switch (call[1].toLowerCase()) {
    case 'rgb':
    case 'rgba':
      return parseRgb(call[2])
    case 'oklch':
      return parseOklch(call[2])
    case 'color-mix':
      return parseColorMix(call[2])
    default:
      return undefined
  }
}
