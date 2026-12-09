import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contrastRatio } from '../../theme/color'
import {
  mapUpstreamTheme,
  mountThemeBridge,
  readUpstreamTheme,
  resetThemeBridgeForTests,
  subscribeBridgedTheme,
  getBridgedTheme,
  getBridgedThemeVersion,
  type Rgba,
} from './tokenBridge'

// 天青（ripple）浅色档在真实页面上的解析值取样（2026-12-09，浏览器 canvas 取样）。
// 当桥接器的桩数据用：正文墨色、状态色、透明混色的 alpha 与 CSS Color 4 算法一致；
// 面底色几项是 overrideTokens 生效前采的（对应 palette 的 bgL 而非彩度归一值），
// 别拿它们当换算基准——换算的对账在 theme/cssColor.test.ts。
const RIPPLE_LIGHT: Record<string, Rgba> = {
  '--dsw-alias-brand-primary': { r: 0, g: 102, b: 103, a: 1 },
  '--dsw-alias-label-primary': { r: 22, g: 37, b: 37, a: 1 },
  '--dsw-alias-bg-base': { r: 235, g: 244, b: 244, a: 1 },
  '--dsw-alias-bg-layer-1': { r: 248, g: 251, b: 251, a: 1 },
  '--dsw-alias-bg-layer-2': { r: 228, g: 240, b: 240, a: 1 },
  '--dsw-alias-bg-layer-3': { r: 228, g: 240, b: 240, a: 1 },
  '--dsw-specific-sidebar-fill': { r: 240, g: 249, b: 249, a: 1 },
  '--bloom-morandi': { r: 95, g: 168, b: 178, a: 1 },
  '--bloom-motion-1': { r: 0, g: 102, b: 103, a: 1 },
  '--bloom-motion-2': { r: 0, g: 107, b: 123, a: 1 },
  '--bloom-motion-3': { r: 0, g: 102, b: 118, a: 1 },
  '--dsw-alias-border-l1': { r: 22, g: 37, b: 37, a: 0.1 },
  '--dsw-alias-border-l2': { r: 22, g: 37, b: 37, a: 0.2 },
  '--dsw-alias-border-l3': { r: 22, g: 37, b: 37, a: 0.3 },
  '--dsw-alias-border-l4': { r: 22, g: 37, b: 37, a: 0.4 },
  '--dsw-alias-label-secondary': { r: 22, g: 37, b: 37, a: 0.72 },
  '--dsw-alias-label-tertiary': { r: 22, g: 37, b: 37, a: 0.68 },
  '--dsw-alias-label-caption': { r: 22, g: 37, b: 37, a: 0.65 },
  '--dsw-alias-label-dimmed': { r: 22, g: 37, b: 37, a: 0.63 },
  '--dsw-alias-state-success-primary': { r: 0, g: 105, b: 37, a: 1 },
  '--dsw-alias-state-warn-primary': { r: 120, g: 74, b: 0, a: 1 },
  '--dsw-alias-state-error-primary': { r: 155, g: 30, b: 34, a: 1 },
  '--dsw-alias-state-warn-label': { r: 120, g: 74, b: 0, a: 1 },
  '--dsw-alias-state-success-tertiary': { r: 120, g: 180, b: 140, a: 0.2 },
  '--dsw-alias-state-warn-tertiary': { r: 180, g: 150, b: 80, a: 0.2 },
  '--dsw-alias-state-error-secondary': { r: 155, g: 30, b: 34, a: 1 },
  '--dsw-alias-interactive-bg-hover-danger': { r: 155, g: 30, b: 34, a: 0.14 },
  '--bloom-glow': { r: 95, g: 168, b: 178, a: 0.2 },
}

const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** 某个上游令牌取样值的 hex 写法——断言直接点名「gaea 令牌 ← 上游令牌」的对应关系。 */
const hexOf = (name: string): string => {
  const color = RIPPLE_LIGHT[name]
  return hex(color.r, color.g, color.b)
}

beforeEach(() => {
  resetThemeBridgeForTests()
  document.body.removeAttribute('data-bloom-variant')
  document.body.removeAttribute('data-ds-dark-theme')
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('mapUpstreamTheme：上游令牌 → gaea 语义令牌', () => {
  it('骨架色换名：主色 / 墨色 / 四个面 / 侧栏 / 页面底', () => {
    const tokens = mapUpstreamTheme(RIPPLE_LIGHT, false)
    expect(tokens).toBeDefined()
    expect(tokens?.colorPrimary).toBe(hexOf('--dsw-alias-brand-primary'))
    expect(tokens?.colorText).toBe(hexOf('--dsw-alias-label-primary'))
    expect(tokens?.bodyBackground).toBe(hexOf('--dsw-alias-bg-base'))
    expect(tokens?.colorBgLayout).toBe(hexOf('--dsw-alias-bg-base'))
    // 阅读面取上游第一层面，容器取第二层面——不再给面染强调色。
    expect(tokens?.surface).toBe(hexOf('--dsw-alias-bg-layer-1'))
    expect(tokens?.colorBgContainer).toBe(hexOf('--dsw-alias-bg-layer-1'))
    expect(tokens?.surfaceContainer).toBe(hexOf('--dsw-alias-bg-layer-2'))
    expect(tokens?.shellSidebar).toBe(hexOf('--dsw-specific-sidebar-fill'))
    expect(tokens?.onPrimary).toBe(hexOf('--dsw-alias-bg-base'))
  })

  it('上游有精确对应物的直接取值，alpha 原样保留', () => {
    const tokens = mapUpstreamTheme(RIPPLE_LIGHT, false)
    expect(tokens?.border1).toBe('rgba(22,37,37,0.1)')
    expect(tokens?.border4).toBe('rgba(22,37,37,0.4)')
    expect(tokens?.outline).toBe('rgba(22,37,37,0.2)')
    expect(tokens?.outlineVariant).toBe('rgba(22,37,37,0.1)')
    expect(tokens?.colorBorder).toBe('rgba(22,37,37,0.1)')
    expect(tokens?.labelSecondary).toBe('rgba(22,37,37,0.72)')
    expect(tokens?.labelDimmed).toBe('rgba(22,37,37,0.63)')
    expect(tokens?.colorSuccess).toBe(hexOf('--dsw-alias-state-success-primary'))
    expect(tokens?.colorWarning).toBe(hexOf('--dsw-alias-state-warn-primary'))
    expect(tokens?.colorDestructive).toBe(hexOf('--dsw-alias-state-error-primary'))
    expect(tokens?.stateWarningLabel).toBe(hexOf('--dsw-alias-state-warn-label'))
    expect(tokens?.stateSuccessTertiary).toBe('rgba(120,180,140,0.2)')
    expect(tokens?.stateDangerHoverBg).toBe('rgba(155,30,34,0.14)')
    expect(tokens?.bloomGlow).toBe('rgba(95,168,178,0.2)')
    expect(tokens?.motion1).toBe(hexOf('--bloom-motion-1'))
    expect(tokens?.motion2).toBe(hexOf('--bloom-motion-2'))
    // 气质轨是 'r,g,b' 三元组（供 rgba() 直接拼），不是 hex
    expect(tokens?.ambienceRgb).toBe('95,168,178')
  })

  it('上游缺的项回落派生：没有动效色时用主色，没有边线时按墨色/气质轨算', () => {
    const minimal: Record<string, Rgba> = {
      '--dsw-alias-brand-primary': RIPPLE_LIGHT['--dsw-alias-brand-primary'],
      '--dsw-alias-label-primary': RIPPLE_LIGHT['--dsw-alias-label-primary'],
      '--dsw-alias-bg-base': RIPPLE_LIGHT['--dsw-alias-bg-base'],
      '--dsw-alias-bg-layer-1': RIPPLE_LIGHT['--dsw-alias-bg-layer-1'],
      '--dsw-alias-bg-layer-2': RIPPLE_LIGHT['--dsw-alias-bg-layer-2'],
    }
    const tokens = mapUpstreamTheme(minimal, false)
    expect(tokens?.motion1).toBe(hexOf('--dsw-alias-brand-primary'))
    // 气质轨缺了在调子内退回主色
    expect(tokens?.ambienceRgb).toBe('0,102,103')
    // 状态色走 deriveThemeTokens 的常量档（亮色 success = oklch(45% 0.14 150)）
    expect(tokens?.colorSuccess).toBe(hex(0, 105, 37))
    expect(tokens?.border1).toBe('color-mix(in oklch, #162525, transparent 90%)')
    // 缺侧栏面时回落页面底
    expect(tokens?.shellSidebar).toBe(hexOf('--dsw-alias-bg-base'))
  })

  it('骨架色缺任何一项就回 undefined（上游改了令牌名时不产出半套主题）', () => {
    for (const name of ['--dsw-alias-brand-primary', '--dsw-alias-label-primary', '--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2']) {
      const partial = { ...RIPPLE_LIGHT }
      delete partial[name]
      expect(mapUpstreamTheme(partial, false), name).toBeUndefined()
    }
  })

  it('正文与次级文字在各个面上都过 WCAG AA（浅色 / 深色）', async () => {
    const { contrastRatio } = await import('../../theme/color')
    const dark: Record<string, Rgba> = {
      '--dsw-alias-brand-primary': { r: 61, g: 199, b: 208, a: 1 },
      '--dsw-alias-label-primary': { r: 236, g: 248, b: 248, a: 1 },
      '--dsw-alias-bg-base': { r: 18, g: 41, b: 46, a: 1 },
      '--dsw-alias-bg-layer-1': { r: 27, g: 56, b: 61, a: 1 },
      '--dsw-alias-bg-layer-2': { r: 39, g: 74, b: 80, a: 1 },
    }
    for (const [resolved, isDark] of [[RIPPLE_LIGHT, false], [dark, true]] as const) {
      const tokens = mapUpstreamTheme(resolved, isDark)
      const planes = [tokens!.surface, tokens!.surfaceContainer, tokens!.surfaceContainerHighest, tokens!.shellSidebar]
      for (const plane of planes) {
        expect(contrastRatio(tokens!.colorText, plane), `正文 on ${plane}`).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(tokens!.colorTextSecondary, plane), `次级 on ${plane}`).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(tokens!.colorTextTertiary, plane), `三级 on ${plane}`).toBeGreaterThanOrEqual(4.5)
      }
      expect(contrastRatio(tokens!.colorPrimary, tokens!.bodyBackground), '主色 on 页面底').toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('readUpstreamTheme / 桥的快照店', () => {
  /**
   * body = 上游在皮肤里写的值；:root = dswTokens.css 把同名令牌链到 gaea 自己的令牌
   * （这里给空串＝上游每个名字都在 body 上写了）。
   */
  const tokenStub = (inherited: Record<string, string> = {}): void => {
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
      if (el !== document.body) {
        return { getPropertyValue: (prop: string) => inherited[prop] ?? '' } as unknown as CSSStyleDeclaration
      }
      const values: Record<string, string> = {}
      for (const [name, color] of Object.entries(RIPPLE_LIGHT)) {
        // --bloom-morandi 在真实页面上是裸三元组（给 rgba(var()) 直接拼），不是颜色串
        values[name] = name === '--bloom-morandi'
          ? `${color.r}, ${color.g}, ${color.b}`
          : color.a < 1 ? `rgba(${color.r},${color.g},${color.b},${color.a})` : `rgb(${color.r}, ${color.g}, ${color.b})`
      }
      return {
        getPropertyValue: (prop: string) => values[prop] ?? '',
      } as unknown as CSSStyleDeclaration
    })
  }
  const fakeResolver = (value: string): Rgba | undefined => {
    const match = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(value)
    if (!match) return undefined
    return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) }
  }

  it('皮肤没落到 body 上（无 data-bloom-variant）时不读', () => {
    tokenStub()
    expect(readUpstreamTheme(fakeResolver)).toBeUndefined()
  })

  it('body 值与 :root 相同的名字不读（上游没写；读了会把 gaea 自己的值回灌给自己）', () => {
    tokenStub({ '--dsw-alias-border-l1': 'rgba(22,37,37,0.1)' })
    document.body.dataset.bloomVariant = 'ripple'
    const resolved = readUpstreamTheme(fakeResolver) ?? {}
    expect(resolved['--dsw-alias-border-l1']).toBeUndefined()
    expect(resolved['--dsw-alias-border-l2']).toBeDefined()
    // 边线四档不全 → 整组回落派生；其余直接取值的项不受影响
    const tokens = mapUpstreamTheme(resolved, false)
    expect(tokens?.border1).toBe('color-mix(in oklch, #162525, transparent 90%)')
    expect(tokens?.labelSecondary).toBe('rgba(22,37,37,0.72)')
  })

  it('挂桥后发布桥接主题；body 换配色后重映射；退订与卸载生效', async () => {
    tokenStub()
    document.body.dataset.bloomVariant = 'ripple'
    const versions: number[] = []
    const unsubscribe = subscribeBridgedTheme(() => versions.push(getBridgedThemeVersion()))
    const unmount = mountThemeBridge(fakeResolver)
    expect(getBridgedTheme()?.dark).toBe(false)
    expect(getBridgedTheme()?.variant).toBe('ripple')
    expect(getBridgedTheme()?.tokens.colorPrimary).toBe(hexOf('--dsw-alias-brand-primary'))
    // 裸三元组不走解色器，按数字读：气质轨是上游的 morandi，不是主色
    expect(getBridgedTheme()?.tokens.ambienceRgb).toBe('95,168,178')
    expect(versions).toEqual([1])

    // 值没变（例如无关的覆盖层重发）不重复发布
    document.body.dataset.bloomVariant = 'ripple'
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(versions).toEqual([1])

    // 换配色 → 变体变了就重新发布
    document.body.dataset.bloomVariant = 'cinnabar'
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(getBridgedTheme()?.variant).toBe('cinnabar')
    expect(versions).toEqual([1, 2])

    unsubscribe()
    document.body.dataset.bloomVariant = 'mist'
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(versions).toEqual([1, 2])

    unmount()
    document.body.dataset.bloomVariant = 'ripple'
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(getBridgedTheme()?.variant).toBe('mist')
  })

  it('明暗标记翻转后按新模式记录 dark', async () => {
    tokenStub()
    document.body.dataset.bloomVariant = 'ripple'
    const unmount = mountThemeBridge(fakeResolver)
    expect(getBridgedTheme()?.dark).toBe(false)
    document.body.setAttribute('data-ds-dark-theme', '')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(getBridgedTheme()?.dark).toBe(true)
    unmount()
    document.body.removeAttribute('data-ds-dark-theme')
  })

})

// 2026-12-09 装机版暗色「深字压深底」事故回归。
//
// 事故：桥靠「1×1 canvas 画一笔读回像素」解色，这段代码在无头 Edge 里正常、在真机
// WebView2 里读回全零，整套 gaea 令牌被压成 #000000；而 jsdom 没有 canvas，桥在单测里
// 一直是哑的，所以事故前这条路径没有任何测试覆盖。解色改为纯 JS（theme/cssColor.ts）
// 之后，这里用上游在 body 上写的**原始字符串**（不是取样好的数字）走默认解色器。
describe('真机事故回归：默认解色器直接吃上游原始令牌串', () => {
  /** 天青（ripple）暗色档在真机 body 上的原值（2026-12-09 探针快照，含 overrideTokens 的内联面底色）。 */
  const RIPPLE_DARK_RAW: Record<string, string> = {
    '--dsw-alias-brand-primary': 'oklch(75% 0.12 195)',
    '--dsw-alias-label-primary': 'oklch(96% 0.01 195)',
    '--dsw-alias-bg-base': 'oklch(18.00% 0.006 195)',
    '--dsw-alias-bg-layer-1': 'oklch(23.00% 0.006 195)',
    '--dsw-alias-bg-layer-2': 'oklch(27.00% 0.006 195)',
    '--dsw-alias-bg-layer-3': 'oklch(27.00% 0.006 195)',
    '--dsw-specific-sidebar-fill': 'oklch(17.00% 0.006 195)',
    '--bloom-morandi': '95, 168, 178',
    '--bloom-motion-1': 'oklch(75% 0.12 195)',
    '--bloom-motion-2': 'oklch(76% 0.14 225)',
    '--bloom-motion-3': 'oklch(77% 0.12 165)',
    '--dsw-alias-border-l1': 'rgba(95, 168, 178, 0.10)',
    '--dsw-alias-border-l2': 'rgba(95, 168, 178, 0.18)',
    '--dsw-alias-border-l3': 'rgba(95, 168, 178, 0.28)',
    '--dsw-alias-border-l4': 'rgba(95, 168, 178, 0.40)',
    '--dsw-alias-label-secondary': 'color-mix(in oklch, oklch(96% 0.01 195), transparent 30%)',
    '--dsw-alias-label-tertiary': 'color-mix(in oklch, oklch(96% 0.01 195), transparent 35%)',
    '--dsw-alias-label-caption': 'color-mix(in oklch, oklch(96% 0.01 195), transparent 40%)',
    '--dsw-alias-label-dimmed': 'color-mix(in oklch, oklch(96% 0.01 195), transparent 43%)',
    '--bloom-glow': 'rgba(95, 168, 178, 0.34)',
  }
  const rawStub = (): void => {
    // body = 上游原值；:root 给空串（上游每个名字都在 body 上写了，回灌守卫不触发）
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
      if (el !== document.body) {
        return { getPropertyValue: () => '' } as unknown as CSSStyleDeclaration
      }
      return { getPropertyValue: (prop: string) => RIPPLE_DARK_RAW[prop] ?? '' } as unknown as CSSStyleDeclaration
    })
  }

  it('暗色天青：墨色是浅字、面底是深底，正文在每个面上都过 WCAG AA', () => {
    rawStub()
    document.body.dataset.bloomVariant = 'ripple'
    document.body.setAttribute('data-ds-dark-theme', '')
    const tokens = mapUpstreamTheme(readUpstreamTheme() ?? {}, true)
    document.body.removeAttribute('data-ds-dark-theme')
    expect(tokens).toBeDefined()
    // 上游 oklch(96% 0.01 195)（浏览器取样 rgb(235, 244, 244)）——不是事故里的全黑
    expect(tokens?.colorText).toBe(hex(235, 244, 244))
    expect(tokens?.onSurface).toBe(hex(235, 244, 244))
    expect(tokens?.colorPrimary).toBe(hex(44, 197, 197))
    expect(tokens?.bodyBackground).toBe(hex(15, 18, 18))
    expect(tokens?.surface).toBe(hex(26, 30, 30))
    expect(tokens?.shellSidebar).toBe(hex(12, 16, 16))
    // 直接取值的项带着上游的透明度：混透明的标签阶梯、气质轨边线
    expect(tokens?.labelSecondary).toBe('rgba(235,244,244,0.7)')
    expect(tokens?.labelDimmed).toBe('rgba(235,244,244,0.57)')
    expect(tokens?.border1).toBe('rgba(95,168,178,0.1)')
    expect(tokens?.bloomGlow).toBe('rgba(95,168,178,0.34)')
    expect(tokens?.ambienceRgb).toBe('95,168,178')
    for (const surface of [tokens?.surface, tokens?.surfaceContainer, tokens?.surfaceContainerHigh, tokens?.shellSidebar]) {
      expect(contrastRatio(tokens!.onSurface, surface!), 'onSurface vs ' + surface).toBeGreaterThanOrEqual(4.5)
    }
    // 事故当时桥接快照的墨色：上游值正确、桥读回全零时就是它
    expect(tokens?.onSurface).not.toBe(hex(0, 0, 0))
  })

  it('挂桥不注入解色器也出主题（jsdom 没有 canvas——事故前这条路径在单测里是哑的）', () => {
    rawStub()
    document.body.dataset.bloomVariant = 'ripple'
    document.body.setAttribute('data-ds-dark-theme', '')
    const unmount = mountThemeBridge()
    const bridged = getBridgedTheme()
    unmount()
    document.body.removeAttribute('data-ds-dark-theme')
    expect(bridged?.dark).toBe(true)
    expect(bridged?.variant).toBe('ripple')
    expect(bridged?.tokens.colorText).toBe(hex(235, 244, 244))
  })

  it('骨架色解出来是半透明的不出半套主题（读回空值的形状就是透明黑）', () => {
    const blank = { r: 0, g: 0, b: 0, a: 0 }
    for (const name of ['--dsw-alias-brand-primary', '--dsw-alias-label-primary', '--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2']) {
      const resolved: Record<string, Rgba> = { ...RIPPLE_LIGHT, [name]: blank }
      expect(mapUpstreamTheme(resolved, true), name).toBeUndefined()
    }
  })
})
