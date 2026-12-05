// 深色范围标记 body[data-ds-dark-theme] 由应用级持有，
// 不随上下文视图挂载/卸载而出现或消失。
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useAppStore } from '../../../stores/appStore'
import { UpstreamThemeFlag, useUpstreamTheme } from './upstreamTheme'

const has = () => document.body.hasAttribute('data-ds-dark-theme')

function ContextMount(): null {
  useUpstreamTheme(true)
  return null
}

describe('UpstreamThemeFlag（应用级深色范围标记）', () => {
  afterEach(() => {
    act(() => {
      useAppStore.setState({ darkMode: false })
    })
    document.body.removeAttribute('data-ds-dark-theme')
  })

  it('跟随 darkMode 设置与移除，无需任何上下文视图挂载', () => {
    // 测试环境里 store 初值不定（可能跟随系统深色），显式从浅色起步。
    act(() => {
      useAppStore.setState({ darkMode: false })
    })
    document.body.removeAttribute('data-ds-dark-theme')
    render(<UpstreamThemeFlag />)
    expect(has()).toBe(false)
    act(() => {
      useAppStore.setState({ darkMode: true })
    })
    expect(has()).toBe(true)
    act(() => {
      useAppStore.setState({ darkMode: false })
    })
    expect(has()).toBe(false)
  })

  it('上下文视图卸载后标记保留（此前卸载即清，右栏失去深色范围）', () => {
    act(() => {
      useAppStore.setState({ darkMode: true })
    })
    render(<UpstreamThemeFlag />)
    const view = render(<ContextMount />)
    expect(has()).toBe(true)
    view.unmount()
    expect(has()).toBe(true)
  })
})
