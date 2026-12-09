import { describe, expect, it } from 'vitest'
import { parseCssColor } from './cssColor'

describe('parseCssColor：上游令牌语法 → sRGB + alpha（纯 JS，不碰 canvas）', () => {
  const near = (actual: number, expected: number, tolerance = 1.5): void => {
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance)
  }

  it('oklch：百分号与 0~1 数值两种写法同值，斜杠 alpha 原样保留', () => {
    const percent = parseCssColor('oklch(96% 0.01 195)')
    const number = parseCssColor('oklch(0.96 0.01 195)')
    expect(percent).toBeDefined()
    expect(number).toEqual(percent)
    // 浏览器 canvas 取样的天青亮色正文墨色（oklch(25% 0.02 195) → rgb(22, 37, 37)）
    const ink = parseCssColor('oklch(25% 0.02 195)')
    near(ink!.r, 22, 1)
    near(ink!.g, 37, 1)
    near(ink!.b, 37, 1)
    expect(ink!.a).toBe(1)
    expect(parseCssColor('oklch(50% 0.1 200 / 0.5)')!.a).toBeCloseTo(0.5)
    // 'none' 是合法的缺省分量（色相 powerless）：彩度 0 = 中性灰（OKLCH 明度 0.5 ≈ rgb(99, 99, 99)）
    expect(parseCssColor('oklch(50% none none)')).toEqual({ r: expect.closeTo(99, 0), g: expect.closeTo(99, 0), b: expect.closeTo(99, 0), a: 1 })
  })

  it('oklch 超出 sRGB 色域：降彩度而不是逐通道硬裁', () => {
    // 浏览器 canvas 取样：oklch(45% 0.16 25) → rgb(155, 30, 34)
    const error = parseCssColor('oklch(45% 0.16 25)')!
    near(error.r, 155, 1)
    near(error.g, 30, 1)
    near(error.b, 34, 1)
    // 降彩度保明度：结果与原色的明度一致（不是被裁成更暗的色块）
    expect(error.r + error.g + error.b).toBeGreaterThan(180)
  })

  it('hex 与 rgb()/rgba()：逗号、空格、斜杠、百分比通道都认', () => {
    expect(parseCssColor('#0f1212')).toEqual({ r: 15, g: 18, b: 18, a: 1 }) // hex-exempt: 解析器的输入样本
    expect(parseCssColor('#abc')).toEqual({ r: 170, g: 187, b: 204, a: 1 }) // hex-exempt: 解析器的输入样本
    expect(parseCssColor('#11223344')!.a).toBeCloseTo(0x44 / 255, 3) // hex-exempt: 解析器的输入样本
    expect(parseCssColor('rgb(1, 2, 3)')).toEqual({ r: 1, g: 2, b: 3, a: 1 })
    // 上游 --bloom-glow 的写法：rgba(95, 168, 178, 0.2)（浏览器取样同值）
    expect(parseCssColor('rgba(95, 168, 178, 0.2)')).toEqual({ r: 95, g: 168, b: 178, a: 0.2 })
    const modern = parseCssColor('rgb(10% 20% 30% / 50%)')!
    near(modern.r, 25.5, 0.01)
    near(modern.g, 51, 0.01)
    expect(modern.a).toBeCloseTo(0.5)
    expect(parseCssColor('black')).toEqual({ r: 0, g: 0, b: 0, a: 1 })
    expect(parseCssColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 })
  })

  it('color-mix 混透明：只降不透明度，颜色不被染黑；只写一侧百分比时另一侧补足', () => {
    // 上游 labelStack：color-mix(in oklch, tx, transparent 28%) → 浏览器取样 rgba(22, 37, 37, 0.72)
    const secondary = parseCssColor('color-mix(in oklch, oklch(25% 0.02 195), transparent 28%)')!
    near(secondary.r, 22, 1)
    near(secondary.g, 37, 1)
    near(secondary.b, 37, 1)
    expect(secondary.a).toBeCloseTo(0.72)
    // 透明写在前、百分比写在透明一侧：另一侧补成 70%
    const reversed = parseCssColor('color-mix(in oklch, transparent 30%, oklch(25% 0.02 195))')!
    expect(reversed.a).toBeCloseTo(0.7)
    near(reversed.g, 37, 1)
  })

  it('color-mix 两个实色：按 OKLCH 插值（明度、彩度线性，色相走短弧）', () => {
    // 上游 readableAccent 亮色档：accent 压深 12%（accent 88% + black 12%，不是 88:100）
    const accent = parseCssColor('color-mix(in oklch, oklch(51% 0.12 195) 88%, black)')!
    near(accent.r, 0, 1.5)
    // 浏览器取样 rgb(0, 102, 103)；降彩度算法落在它附近，远亮于错当 88:100 时的 rgb(0, 37, 37)
    expect(accent.g).toBeGreaterThanOrEqual(95)
    expect(accent.g).toBeLessThanOrEqual(108)
    near(accent.b, accent.g, 1.5)
    // 黑白各半是 OKLCH 明度 0.5 的中性灰
    const gray = parseCssColor('color-mix(in oklch, black, white)')!
    expect(gray.r).toBeCloseTo(99, 0)
    expect(gray.g).toBeCloseTo(gray.r, 2)
    expect(gray.b).toBeCloseTo(gray.r, 2)
    // 色相短弧：350° 与 10° 的中点是 0°（正红一侧），不绕远路经过 180°
    const red = parseCssColor('color-mix(in oklch, oklch(70% 0.1 350), oklch(70% 0.1 10))')!
    expect(red.r).toBeGreaterThan(red.g + 20)
    expect(red.r).toBeGreaterThan(red.b + 20)
    // srgb 空间按通道线性插值
    expect(parseCssColor('color-mix(in srgb, black, white 20%)')).toEqual({ r: 51, g: 51, b: 51, a: 1 })
    // 两层嵌套：透明度逐层相乘
    expect(
      parseCssColor('color-mix(in oklch, color-mix(in oklch, oklch(25% 0.02 195), transparent 50%), transparent 50%)')!.a,
    ).toBeCloseTo(0.25)
  })

  it('认不出的写法回 undefined：var()、相对色、别的色彩空间、空值——交给调用方回落', () => {
    for (const value of [
      '',
      'none',
      'var(--bloom-accent)',
      'color-mix(in oklch, var(--tx), transparent 30%)',
      'oklch(from red l c h)',
      'hsl(10 20% 30%)',
      'color-mix(in oklab, red, blue)',
      'color-mix(in oklch, red)',
      'rgb(1, 2)',
    ]) {
      expect(parseCssColor(value), JSON.stringify(value)).toBeUndefined()
    }
  })
})
