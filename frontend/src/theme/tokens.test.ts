import { describe, expect, it } from 'vitest'
import { PALETTE } from '../gaea/bloomTheme/vendor/vendorPalette'
import { deriveThemeTokens, sourceFromPalette, type ThemeSource } from './tokens'

const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

describe('deriveThemeTokens：两个来源共用的派生层', () => {
  const presets = Object.keys(PALETTE) as Array<keyof typeof PALETTE>

  it('每个配色的亮/暗两套令牌里没有非法的 rgba(#hex)：气质轨进 rgba() 的地方必须是 r,g,b 三元组', () => {
    for (const preset of presets) {
      for (const dark of [false, true]) {
        const tokens = deriveThemeTokens(sourceFromPalette(preset, dark))
        for (const [name, value] of Object.entries(tokens)) {
          expect(String(value), `${String(preset)} ${dark ? 'dark' : 'light'} ${name}: ${String(value)}`)
            .not.toMatch(/rgba\(#/)
        }
      }
    }
  })

  it('气质轨与主色不同源：阴影染色、辉光、氛围底纹取气质轨，强调色取主色', () => {
    const base = sourceFromPalette(presets[0], false)
    const source: ThemeSource = {
      ...base,
      accent: hex(0, 102, 103),
      morandi: hex(95, 168, 178),
      morandiRgb: '95,168,178',
    }
    const tokens = deriveThemeTokens(source)
    expect(tokens.colorPrimary).toBe(hex(0, 102, 103))
    expect(tokens.accentRgb).toBe('0,102,103')
    expect(tokens.ambienceRgb).toBe('95,168,178')
    expect(tokens.bloomGlow).toBe('rgba(95,168,178,0.2)')
    expect(tokens.elevation2).toBe('0 1px 2px rgba(35,42,44,0.055), 0 8px 22px rgba(95,168,178,0.08)')
    expect(tokens.auroraBg).toContain('rgba(95,168,178,')
    expect(tokens.auroraBg).not.toContain('rgba(0,102,103,')
  })

  it('表面台阶层层可分：上游第 3 层与第 2 层同值时，high 档仍从 container 再走一步', () => {
    for (const preset of presets) {
      for (const dark of [false, true]) {
        const source = sourceFromPalette(preset, dark)
        expect(source.layer3.toLowerCase()).toBe(source.layer2.toLowerCase())
        const tokens = deriveThemeTokens(source)
        const ladder = [
          tokens.surface,
          tokens.surfaceContainerLow,
          tokens.surfaceContainer,
          tokens.surfaceContainerHigh,
          tokens.surfaceContainerHighest,
        ]
        expect(new Set(ladder).size, `${String(preset)} ${dark ? 'dark' : 'light'}`).toBe(ladder.length)
      }
    }
  })
})
