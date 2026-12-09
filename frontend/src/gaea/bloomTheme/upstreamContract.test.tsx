// upstreamContract.test.tsx — 真官方产物 × gaea 宿主接缝的契约测试。
//
// boot.test 用假插件验宿主装配面；这里把 npm 产物 client.js 原样执行进来（同
// betterSidebar/host.test 的装载方式），锁的是上游 apply 里那几条「可选注入」接线
// 在 gaea 宿主上真的跑通了。2026-12-09 的根因正是这里缺位：注入回调拿到的面没有
// effect，上游的 `scope.effect?.(…)` 整段静默跳过——theme 没绑定（菜单明暗按钮走
// legacy 路径直改 body 属性）、overrideTokens 没压、词典没注册，而假插件测试全绿。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInThisContext } from 'node:vm'
import { createElement, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createModuleTable } from '../betterSidebar/moduleTable'
import { installModuleLoader, resetModuleLoaderForTests } from '../betterSidebar/moduleLoader'
import { activateBloomTheme, type BloomActivation } from './boot'
import type { BloomDisplayMode, BloomThemeStoreFace } from './themeService'

const CLIENT_JS = resolve(__dirname, '../../../public/vendor/dsh-bloom-theme/client.js')

const store: BloomThemeStoreFace & { dark: boolean } = {
  dark: false,
  getMode: () => 'light' as BloomDisplayMode,
  isDark: () => store.dark,
  setMode: vi.fn(),
}

let roots: Root[] = []
let activation: BloomActivation | undefined
let errors: ReturnType<typeof vi.spyOn>

/** 把官方登记在某个槽位里的组件渲染出来（gaea 出口 BloomSlotOutlet 做的就是这件事）。 */
function mountSlot(name: string): void {
  const component = activation?.slots.find(name)?.component as ComponentType | undefined
  if (typeof component !== 'function') throw new Error(`槽位 ${name} 没有登记组件`)
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  roots.push(root)
  act(() => {
    root.render(createElement(component))
  })
}

beforeEach(() => {
  localStorage.clear()
  store.dark = false
  vi.mocked(store.setMode).mockReset()
  document.body.removeAttribute('data-bloom-variant')
  document.body.removeAttribute('data-ds-dark-theme')
  document.body.removeAttribute('style')
  document.documentElement.removeAttribute('data-ds-theme-source')
  errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  // jsdom 没有 canvas / 网络：上游各处都按「拿不到就降级」写，这里把降级路径钉死。
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
  // vitest 的 jsdom 环境只把 window 的一部分成员提升成全局；产物按浏览器习惯裸引用
  // Element / HTMLElement 等（instanceof 判断），IntersectionObserver 则 jsdom 根本没有。
  const dom = window as unknown as Record<string, unknown>
  for (const name of ['Element', 'HTMLElement', 'SVGElement', 'Node', 'Event', 'File',
    'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement']) {
    if (!(name in globalThis)) vi.stubGlobal(name, dom[name])
  }
  vi.stubGlobal('IntersectionObserver', class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): [] { return [] }
  })
  // 官方产物是按 DSH 平台写的：先装 gaea 的模块加载器，再在同一个全局里执行它。
  installModuleLoader(createModuleTable({}, {}))
  runInThisContext(readFileSync(CLIENT_JS, 'utf8'))
})

afterEach(() => {
  for (const root of roots) act(() => root.unmount())
  roots = []
  activation?.dispose()
  activation = undefined
  resetModuleLoaderForTests()
  document.querySelectorAll('style[data-plugin="dsh-bloom-theme"]').forEach((node) => node.remove())
  vi.unstubAllGlobals()
  errors.mockRestore()
})

const boot = async (): Promise<BloomActivation> => {
  activation = await activateBloomTheme({ locale: 'zh', store })
  return activation
}

const bodyVar = (name: string): string => document.body.style.getPropertyValue(name).trim()

describe('官方产物 × gaea 宿主：主题服务接线', () => {
  it('overrideTokens 被压入：四个面底色按当前模式落在 body 内联', async () => {
    await boot()
    // surfacePalette(mist, false)：bgL=oklch(96% 0.01 240) → base=L96、彩度归一 0.004
    expect(bodyVar('--dsw-alias-bg-base')).toBe('oklch(96.00% 0.004 240)')
    expect(bodyVar('--dsw-alias-bg-layer-1')).toBe('oklch(97.50% 0.004 240)')
    expect(bodyVar('--dsw-alias-bg-layer-2')).toBe('oklch(93.80% 0.004 240)')
    expect(bodyVar('--dsw-specific-sidebar-fill')).toBe('oklch(94.30% 0.004 240)')
  })

  it('菜单里换配色 → 上游重压覆盖层，宿主的变体观察收到通知', async () => {
    const active = await boot()
    const seen: string[] = []
    active.watchVariant((variant) => seen.push(variant))
    mountSlot('shell.overlay')
    mountSlot('conversation.session.header.utilities')
    fireEvent.click(document.querySelector('.dsh-bloom-trigger')!)
    // cinnabar bgL=oklch(97% 0.005 25) → base 97、彩度归一 0.004
    fireEvent.click(document.querySelector('.dsh-bloom-option[data-variant="cinnabar"]')!)
    expect(document.body.dataset.bloomVariant).toBe('cinnabar')
    expect(bodyVar('--dsw-alias-bg-base')).toBe('oklch(97.00% 0.004 25)')
    // 宿主观察走 MutationObserver（异步投递），让一拍再断言。
    // 首值 'mist' 是订阅时对当前变体的补发（观察晚于产物首写也不丢当前值）。
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(seen).toEqual(['mist', 'cinnabar'])
  })

  it('明暗切换 → 覆盖层按新模式重解析', async () => {
    const active = await boot()
    store.dark = true
    ;(active.themeService as unknown as { __notifyModeChange(): void }).__notifyModeChange()
    expect(bodyVar('--dsw-alias-bg-base')).toBe('oklch(23.00% 0.006 240)')
  })
})

describe('官方产物 × gaea 宿主：深浅状态归宿主', () => {
  it('菜单里的明暗按钮调宿主 setTheme，不走 legacy 直改 body 属性', async () => {
    await boot()
    mountSlot('shell.overlay')
    mountSlot('conversation.session.header.utilities')
    fireEvent.click(document.querySelector('.dsh-bloom-trigger')!)
    const moon = document.querySelector<HTMLButtonElement>('.dsh-bloom-appearance__btn[data-mode="dark"]')
    expect(moon, '菜单里应有明暗行').not.toBeNull()
    fireEvent.click(moon!)
    expect(store.setMode).toHaveBeenCalledWith('dark')
    // legacy 路径的指纹（appearance.ts applyModeLegacy）：直写 body 属性 + 旧档位键。
    expect(document.body.hasAttribute('data-ds-dark-theme')).toBe(false)
    expect(localStorage.getItem('bloom-appearance-mode')).toBeNull()
  })

  it('模式行选中态读宿主偏好（preference），不是从 body 反推', async () => {
    await boot()
    mountSlot('shell.overlay')
    mountSlot('conversation.session.header.utilities')
    fireEvent.click(document.querySelector('.dsh-bloom-trigger')!)
    const pressed = [...document.querySelectorAll<HTMLButtonElement>('.dsh-bloom-appearance__btn')]
      .filter((button) => button.getAttribute('aria-pressed') === 'true')
      .map((button) => button.dataset.mode)
    expect(pressed).toEqual(['light'])
  })

  it('宿主广播 theme/change 不抛（上游订阅后刷新模式行与氛围层）', async () => {
    const active = await boot()
    expect(() => active.emitThemeChange()).not.toThrow()
  })
})

describe('官方产物 × gaea 宿主：语言', () => {
  it('词典经 locale.register 登记：变体名与面板文案是中文', async () => {
    await boot()
    mountSlot('shell.overlay')
    mountSlot('conversation.session.header.utilities')
    // mist 的中文名（没接上 locale 时上游回落英文 Mist）
    expect(document.querySelector('.dsh-bloom-trigger__name')?.textContent).toBe('黛蓝')
    fireEvent.click(document.querySelector('.dsh-bloom-trigger')!)
    expect(document.querySelector('.dsh-bloom-head__title')?.textContent).toBe('外观')
  })
})

describe('停用收尾', () => {
  it('dispose 收回皮肤样式、body 标记与覆盖层', async () => {
    const active = await boot()
    expect(document.body.dataset.bloomVariant).toBe('mist')
    expect(document.querySelectorAll('style[data-plugin="dsh-bloom-theme"]').length).toBeGreaterThan(0)
    active.dispose()
    expect(document.body.hasAttribute('data-bloom-variant')).toBe(false)
    expect(document.querySelectorAll('style[data-plugin="dsh-bloom-theme"]').length).toBe(0)
    expect(bodyVar('--dsw-alias-bg-base')).toBe('')
    activation = undefined
  })
})
