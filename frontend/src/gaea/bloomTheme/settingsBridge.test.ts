import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '../../stores/appStore'
import {
  motionFromUpstream,
  mountSettingsBridge,
  setUpstreamGlass,
  setUpstreamMotion,
  surfaceStyleFromUpstream,
} from './settingsBridge'

const GLASS_KEY = 'dsh-bloom-variant-glass-mode'
const MOTION_KEY = 'dsh-bloom-motion'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** 官方设置节的替身：只实现上游点击处理器的落点（材质/动效按钮 → body 标记 + 存储）。 */
function officialDetail(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'dsh-bloom-detail'
  el.innerHTML = ['frosted', 'matte', 'liquid', 'off']
    .map((mode) => `<button type="button" data-glass="${mode}"></button>`).join('')
    + '<button type="button" data-motion="on"></button><button type="button" data-motion="off"></button>'
  el.addEventListener('click', (event) => {
    const glass = (event.target as HTMLElement).closest<HTMLElement>('[data-glass]')?.dataset.glass
    const motion = (event.target as HTMLElement).closest<HTMLElement>('[data-motion]')?.dataset.motion
    if (glass) {
      localStorage.setItem(GLASS_KEY, glass)
      document.body.setAttribute('data-bloom-glass', glass === 'off' ? 'solid' : glass)
    }
    if (motion) {
      if (motion === 'off') localStorage.setItem(MOTION_KEY, 'off')
      else localStorage.removeItem(MOTION_KEY)
      document.body.toggleAttribute('data-bloom-motion', motion === 'off')
    }
  })
  document.body.appendChild(el)
  return el
}

beforeEach(() => {
  localStorage.clear()
  document.body.removeAttribute('data-bloom-glass')
  document.body.removeAttribute('data-bloom-motion')
  document.querySelectorAll('.dsh-bloom-detail').forEach((node) => node.remove())
  useAppStore.setState({ surfaceStyle: 'soft', surfaceStyleBeforeGlass: 'veil', motion: 'full' })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('上游设置 → gaea 档位', () => {
  it('材质四档 + auto（缺省）的映射', () => {
    expect(surfaceStyleFromUpstream()).toBe('soft')
    for (const [attr, surface] of [['frosted', 'veil'], ['matte', 'matte'], ['liquid', 'soft'], ['solid', 'solid']] as const) {
      document.body.setAttribute('data-bloom-glass', attr)
      expect(surfaceStyleFromUpstream(), attr).toBe(surface)
    }
  })

  it('auto 档在系统要求降透明度时落 solid（对齐上游 effectiveGlassMode）', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-transparency: reduce)',
    }) as unknown as MediaQueryList)
    expect(surfaceStyleFromUpstream()).toBe('solid')
    document.body.setAttribute('data-bloom-glass', 'liquid')
    expect(surfaceStyleFromUpstream()).toBe('soft')
  })

  it('动效开关：off 标记 → 减弱，无标记 → 完整', () => {
    expect(motionFromUpstream()).toBe('full')
    document.body.setAttribute('data-bloom-motion', 'off')
    expect(motionFromUpstream()).toBe('reduced')
  })
})

describe('挂桥后的双向联动', () => {
  it('上游 → gaea：挂桥即对齐，body 标记变化跟着走', async () => {
    document.body.setAttribute('data-bloom-glass', 'matte')
    document.body.setAttribute('data-bloom-motion', 'off')
    const unmount = mountSettingsBridge()
    expect(useAppStore.getState().surfaceStyle).toBe('matte')
    expect(useAppStore.getState().motion).toBe('reduced')

    document.body.setAttribute('data-bloom-glass', 'liquid')
    document.body.removeAttribute('data-bloom-motion')
    await tick()
    expect(useAppStore.getState().surfaceStyle).toBe('soft')
    expect(useAppStore.getState().motion).toBe('full')
    unmount()
  })

  it('gaea → 上游：官方设置节在页面上时点它的按钮（上游自己收尾）', async () => {
    const detail = officialDetail()
    const unmount = mountSettingsBridge()
    useAppStore.getState().setSurfaceStyle('veil')
    useAppStore.getState().setMotion('reduced')
    await tick()
    expect(localStorage.getItem(GLASS_KEY)).toBe('frosted')
    expect(document.body.getAttribute('data-bloom-glass')).toBe('frosted')
    expect(localStorage.getItem(MOTION_KEY)).toBe('off')
    expect(document.body.hasAttribute('data-bloom-motion')).toBe(true)
    // 面板读的还是 store，上游回写不改变它
    expect(useAppStore.getState().surfaceStyle).toBe('veil')
    expect(detail.isConnected).toBe(true)
    unmount()
  })

  it('gaea → 上游：设置节没挂载时按上游落点直接写', () => {
    const unmount = mountSettingsBridge()
    useAppStore.getState().setSurfaceStyle('matte')
    useAppStore.getState().setMotion('reduced')
    expect(localStorage.getItem(GLASS_KEY)).toBe('matte')
    expect(document.body.getAttribute('data-bloom-glass')).toBe('matte')
    expect(localStorage.getItem(MOTION_KEY)).toBe('off')
    expect(document.body.getAttribute('data-bloom-motion')).toBe('off')

    useAppStore.getState().setMotion('full')
    expect(localStorage.getItem(MOTION_KEY)).toBeNull()
    expect(document.body.hasAttribute('data-bloom-motion')).toBe(false)
    unmount()
  })

  it('系统降级成的 solid 不回写成用户的「关闭玻璃」', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-transparency: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as MediaQueryList)
    const unmount = mountSettingsBridge()
    expect(useAppStore.getState().surfaceStyle).toBe('solid')
    // 回写会把上游从 auto 固化成 off——必须没有发生
    expect(document.body.hasAttribute('data-bloom-glass')).toBe(false)
    expect(localStorage.getItem(GLASS_KEY)).toBeNull()
    unmount()
  })

  it('首次接管：上游没存过档位时把 gaea 明确选过的档位搬过去，之后以上游为准', () => {
    localStorage.setItem('gaea-surface-style', 'matte')
    localStorage.setItem('gaea-motion', 'reduced')
    useAppStore.setState({ surfaceStyle: 'matte', motion: 'reduced' })
    const first = mountSettingsBridge()
    expect(localStorage.getItem(GLASS_KEY)).toBe('matte')
    expect(localStorage.getItem(MOTION_KEY)).toBe('off')
    first()

    // 上游已有档：gaea 这边换成别的值也不搬，挂桥后被上游对齐回来
    useAppStore.setState({ surfaceStyle: 'soft', motion: 'full' })
    const second = mountSettingsBridge()
    expect(localStorage.getItem(GLASS_KEY)).toBe('matte')
    expect(localStorage.getItem(MOTION_KEY)).toBe('off')
    expect(useAppStore.getState().surfaceStyle).toBe('matte')
    expect(useAppStore.getState().motion).toBe('reduced')
    second()
  })
})

describe('直写口', () => {
  it('setUpstreamGlass / setUpstreamMotion 与上游一致时不重复写', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    setUpstreamGlass('liquid')   // auto 的生效档就是 liquid，但上游没有显式档 → 要写
    expect(document.body.getAttribute('data-bloom-glass')).toBe('liquid')
    expect(localStorage.getItem(GLASS_KEY)).toBe('liquid')
    setItem.mockClear()
    setUpstreamGlass('liquid')   // 已一致 → 不写
    expect(setItem).not.toHaveBeenCalled()
    setUpstreamMotion(true)      // 已是开 → 不写
    expect(setItem).not.toHaveBeenCalled()
    expect(document.body.hasAttribute('data-bloom-motion')).toBe(false)
  })
})
