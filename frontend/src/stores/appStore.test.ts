import { describe, expect, it } from 'vitest'
import {
  getThemeTokens,
  useAppStore,
  type ThemePreset,
} from './appStore'
import { VARIANTS, VARIANT_LABELS } from '../gaea/bloomTheme/vendor/vendorPalette'
import { relativeLuminance } from '../theme/color'

const PRESETS: ThemePreset[] = VARIANTS as ThemePreset[]
const HEX = /^#[0-9a-fA-F]{6}$/

describe('上游配色注册表与 gaea 派生令牌完整性', () => {
  it('上游 15 套变体齐全，国风标签随生成件走', () => {
    expect(VARIANTS).toHaveLength(15)
    expect(new Set(PRESETS).size).toBe(15)
    expect(PRESETS).toEqual(expect.arrayContaining(['stone', 'amber', 'sage']))
    for (const preset of PRESETS) {
      expect(VARIANT_LABELS[preset]?.zh, `${preset} 中文标签`).toBeTruthy()
    }
  })

  it('15 × 明暗全部产出完整派生令牌集', () => {
    for (const preset of PRESETS) {
      for (const dark of [true, false]) {
        const tokens = getThemeTokens(preset, dark)
        expect(tokens.colorPrimary, `${preset}${dark ? 'D' : 'L'}.colorPrimary`).toMatch(HEX)
        expect(tokens.surface, `${preset}.surface`).toMatch(HEX)
        expect(tokens.colorText, `${preset}.colorText`).toMatch(HEX)
        expect(tokens.accentRgb, `${preset}.accentRgb`).toMatch(/^\d+,\d+,\d+$/)
        expect(tokens.ambienceRgb, `${preset}.ambienceRgb`).toMatch(/^\d+,\d+,\d+$/)
      }
    }
  })

  it('亮色不再被统一暖纸覆盖，15 套画布保持独立色相', () => {
    const lightLayouts = new Set(PRESETS.map((preset) => getThemeTokens(preset, false).colorBgLayout))
    const darkLayouts = new Set(PRESETS.map((preset) => getThemeTokens(preset, true).colorBgLayout))
    expect(lightLayouts.size).toBe(PRESETS.length)
    expect(darkLayouts.size).toBe(PRESETS.length)
  })

  it('danger 与 tertiary 语义完整，主色前景自动取高对比侧', () => {
    for (const preset of PRESETS) {
      for (const dark of [true, false]) {
        const tokens = getThemeTokens(preset, dark)
        expect(tokens.colorDestructive).toMatch(HEX)
        expect(tokens.tertiaryContainer).toMatch(HEX)
        expect(tokens.onTertiaryContainer).toMatch(HEX)
        expect(tokens.onPrimary).not.toBe(tokens.colorPrimary)
      }
    }
  })

  it('明暗共享圆角与动效常量的节奏一致', () => {
    const dark = getThemeTokens('ripple', true)
    const light = getThemeTokens('ripple', false)
    expect(dark.radiusMd).toBe(light.radiusMd)
    expect(dark.transitionNormal).toBe(light.transitionNormal)
  })

  it('15 套主题各有五个可区分表面层，并与明暗方向一致', () => {
    for (const preset of PRESETS) {
      const light = getThemeTokens(preset, false)
      const dark = getThemeTokens(preset, true)
      const lightLevels = [
        light.surface,
        light.surfaceContainerLow,
        light.surfaceContainer,
        light.surfaceContainerHigh,
        light.surfaceContainerHighest,
      ]
      expect(new Set(lightLevels).size, `${preset} light levels`).toBe(lightLevels.length)
      expect(relativeLuminance(light.surfaceContainerHighest), `${preset} light depth`)
        .toBeLessThan(relativeLuminance(light.surface))

      expect(new Set([
        dark.surface,
        dark.surfaceContainerLow,
        dark.surfaceContainer,
        dark.surfaceContainerHigh,
        dark.surfaceContainerHighest,
      ]).size, `${preset} dark levels`).toBe(5)
      expect(relativeLuminance(dark.surfaceContainerHighest), `${preset} dark lift`)
        .toBeGreaterThan(relativeLuminance(dark.surface))
      expect(new Set([dark.surfaceTint1, dark.surfaceTint2, dark.surfaceTint3]).size)
        .toBe(3)
    }
  })
})

describe('主题镜像与表面持久化', () => {
  it('setThemeMirror 只写内存镜像，持久化归上游插件键', () => {
    localStorage.clear()
    useAppStore.getState().setThemeMirror('lapis')
    expect(useAppStore.getState().baseTheme).toBe('lapis')
    // gaea 不再写主题键：真源是 dsh-bloom-variant（由上游插件维护）
    expect(localStorage.getItem('gaea-theme')).toBeNull()
  })

  it('setThemeMirror 拒绝非上游变体名', () => {
    useAppStore.getState().setThemeMirror('not-a-variant')
    expect(useAppStore.getState().baseTheme).not.toBe('not-a-variant')
  })

  it('一键玻璃态保存并恢复此前的非玻璃表面', () => {
    localStorage.clear()
    useAppStore.setState({ surfaceStyle: 'solid', surfaceStyleBeforeGlass: 'veil' })
    useAppStore.getState().toggleGlassMode()
    expect(useAppStore.getState().surfaceStyle).toBe('soft')
    expect(useAppStore.getState().surfaceStyleBeforeGlass).toBe('solid')
    expect(localStorage.getItem('gaea-surface-style')).toBe('soft')
    expect(localStorage.getItem('gaea-surface-style-restore')).toBe('solid')

    useAppStore.getState().toggleGlassMode()
    expect(useAppStore.getState().surfaceStyle).toBe('solid')
    expect(localStorage.getItem('gaea-surface-style')).toBe('solid')
  })
})

describe('useAppStore.space', () => {
  it('默认工位 work，setSpace 可持久化', () => {
    localStorage.removeItem('gaea.shell.space')
    expect(useAppStore.getState().space).toBe('work')
    useAppStore.getState().setSpace('play')
    expect(useAppStore.getState().space).toBe('play')
    expect(localStorage.getItem('gaea.shell.space')).toBe('play')
    useAppStore.getState().setSpace('work')
    expect(localStorage.getItem('gaea.shell.space')).toBe('work')
  })
})
