import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runWithThemeTransition } from './viewTransition'

type Update = () => void | Promise<void>

// jsdom 没有 startViewTransition；lib.dom 里它是必选方法，装/拆都走 defineProperty。
function installStartViewTransition(impl?: (update: Update) => unknown): void {
  Object.defineProperty(document, 'startViewTransition', {
    value: impl,
    configurable: true,
    writable: true,
    enumerable: true,
  })
}

beforeEach(() => {
  document.body.removeAttribute('data-bloom-motion')
  installStartViewTransition(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  installStartViewTransition(undefined)
})

describe('runWithThemeTransition：明暗翻转的整页过渡', () => {
  it('不支持 View Transition 时同步执行', () => {
    const apply = vi.fn()
    runWithThemeTransition(apply)
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('支持时把状态翻转放进过渡回调：拍「旧」快照之前不动状态', async () => {
    let update: Update | undefined
    const start = vi.fn((callback: Update) => {
      update = callback
      return {}
    })
    installStartViewTransition(start)
    const apply = vi.fn()
    runWithThemeTransition(apply)
    expect(apply).not.toHaveBeenCalled()
    expect(start).toHaveBeenCalledTimes(1)
    await update!()
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('上游动效停用时不进过渡（与上游换配色的行为一致）', () => {
    const start = vi.fn((callback: Update) => {
      callback()
      return {}
    })
    installStartViewTransition(start)
    document.body.setAttribute('data-bloom-motion', 'off')
    const apply = vi.fn()
    runWithThemeTransition(apply)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()
  })

  it('系统要求减弱动效时不进过渡', () => {
    const start = vi.fn((callback: Update) => {
      callback()
      return {}
    })
    installStartViewTransition(start)
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
    }) as unknown as MediaQueryList)
    const apply = vi.fn()
    runWithThemeTransition(apply)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()
  })
})
