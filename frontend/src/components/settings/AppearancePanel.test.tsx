import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  BloomAppearanceSection,
  DarkModePanel,
  DensityPanel,
  MotionPanel,
  SurfacePanel,
} from './AppearancePanel'
import { useAppStore } from '../../stores/appStore'
import { createSidebarContext } from '../../gaea/betterSidebar/context'
import { createSlotsService } from '../../gaea/betterSidebar/slots'
import { createSidebarLocale } from '../../gaea/betterSidebar/locale'
import { __setBloomActivationForTests } from '../../gaea/bloomTheme/host'
import { LocaleProvider } from '../../gaea/lib/i18n'

const wrap = (node: React.ReactNode) => <LocaleProvider>{node}</LocaleProvider>

const directText = (element: Element): string =>
  Array.from(element.childNodes)
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent ?? '')
    .join('')
    .trim()

const byDirectText = (text: string) => (_content: string, element: Element | null): boolean => {
  if (!element) return false
  const value = directText(element)
  return value.length > 0 && (value === text || value.endsWith(text))
}

beforeEach(() => {
  localStorage.clear()
  useAppStore.setState({
    baseTheme: 'ripple',
    mode: 'dark',
    density: 'standard',
    motion: 'full',
  })
  Object.defineProperty(navigator, 'language', { value: 'zh-CN', configurable: true })
  __setBloomActivationForTests(undefined)
})

describe('外观设置页签（上游插件接管后）', () => {
  it('显示模式切换', () => {
    render(wrap(<DarkModePanel />))
    fireEvent.click(screen.getByText(byDirectText('亮色模式')))
    expect(useAppStore.getState().mode).toBe('light')
    expect(localStorage.getItem('gaea-display-mode')).toBe('light')
  })

  it('密度切换', () => {
    render(wrap(<DensityPanel />))
    fireEvent.click(screen.getByText(byDirectText('紧凑')))
    expect(useAppStore.getState().density).toBe('compact')
    expect(localStorage.getItem('gaea-density')).toBe('compact')
  })

  it('动效切换（自动换色已归官方插件设置节）', () => {
    render(wrap(<MotionPanel />))
    fireEvent.click(screen.getByText(byDirectText('减弱动态')))
    expect(useAppStore.getState().motion).toBe('reduced')
    expect(localStorage.getItem('gaea-motion')).toBe('reduced')
  })

  it('表面材质切换', () => {
    useAppStore.setState({ surfaceStyle: 'veil' })
    render(wrap(<SurfacePanel />))
    fireEvent.click(screen.getByText(byDirectText('磨砂玻璃')))
    expect(useAppStore.getState().surfaceStyle).toBe('matte')
    expect(localStorage.getItem('gaea-surface-style')).toBe('matte')
    fireEvent.click(screen.getByText(byDirectText('液态玻璃')))
    expect(useAppStore.getState().surfaceStyle).toBe('soft')
    expect(localStorage.getItem('gaea-surface-style')).toBe('soft')
  })
})

describe('BloomAppearanceSection（官方设置节出口）', () => {
  it('插件未激活时出口渲染 null（壳不空崩）', () => {
    const { container } = render(wrap(<BloomAppearanceSection />))
    expect(container.querySelector('.bloom-settings-section')).toBeNull()
  })

  it('官方 settings.section 登记（dsh-bloom-theme.appearance）渲染进出口', async () => {
    const ctx = createSidebarContext({})
    const slots = createSlotsService(ctx)
    ctx.provide('slots', slots)
    slots.declare('settings.section')
    slots.register(
      { name: 'settings.section', id: 'dsh-bloom-theme.appearance' },
      () => <div data-testid="bloom-official-section">官方偏好面板</div>,
    )
    __setBloomActivationForTests({
      ctx,
      slots,
      locale: createSidebarLocale('zh-CN'),
      themeService: {
        getTheme: () => ({ preference: 'dark', active: { colorScheme: 'dark' } }),
        setTheme: () => {},
        overrideTokens: () => () => {},
      },
      watchVariant: () => () => {},
      emitThemeChange: () => {},
      dispose: () => {},
    })
    render(wrap(<BloomAppearanceSection />))
    expect(await screen.findByTestId('bloom-official-section')).toBeTruthy()
    await act(async () => {
      __setBloomActivationForTests(undefined)
    })
  })
})
