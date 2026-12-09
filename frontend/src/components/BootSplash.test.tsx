import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../gaea/lib/i18n'
import BootSplash from './BootSplash'

const BUILTIN_MANIFEST = {
  video: '/boot/video.mp4',
  poster: '/boot/poster.jpg',
  mark: '/boot/mark.png',
  score: '/boot/score.wav',
  voiceAt: 2.0,
}

// 开机动画插件：BootSplash 从 /boot/manifest.json 解析激活包资产（失败回落内置）。
const manifestResponse = (data: unknown) => ({ ok: true, json: async () => data })

function renderSplash(manifest: Record<string, unknown> = BUILTIN_MANIFEST) {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
    void input
    return Promise.resolve(manifestResponse(manifest))
  }))
  return render(
    <LocaleProvider>
      <BootSplash />
    </LocaleProvider>,
  )
}

async function canPlay() {
  await act(async () => {
    fireEvent(video(), new Event('canplay'))
    await Promise.resolve()
    await Promise.resolve()
  })
}

function setReducedMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }))
}

const splash = () => screen.getByTestId('boot-splash') as HTMLElement & { style: CSSStyleDeclaration }
const video = () => screen.getByTestId('boot-video') as HTMLVideoElement
const score = () => screen.getByTestId('boot-score') as HTMLAudioElement

describe('BootSplash', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    localStorage.setItem('gaea-lang', 'zh')
    vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('场景视频与 DOM 品牌层分离，加载后撤下静态首屏', async () => {
    const staticSplash = document.createElement('div')
    staticSplash.id = 'boot-splash'
    document.body.appendChild(staticSplash)

    renderSplash()
    expect(video().getAttribute('src')).toBe('/boot/video.mp4')
    expect(video().getAttribute('poster')).toBe('/boot/poster.jpg')
    expect(video().muted).toBe(true)
    expect(screen.getByTestId('boot-mark').getAttribute('src')).toBe('/boot/mark.png')
    expect(screen.getAllByText('正在启动 · 连接智能世界…').length).toBeGreaterThanOrEqual(2)

    await canPlay()
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('boot-overlay').classList.contains('is-running')).toBe(true)
    expect(staticSplash.classList.contains('is-handing-off')).toBe(true)

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(document.getElementById('boot-splash')).toBeNull()
  })

  it('配乐随场景视频同步起播，声音入口显示已经播放', async () => {
    renderSplash()
    expect(score().src).toContain('/boot/score.wav')
    expect(screen.getByRole('button', { name: '开启启动音效' }).textContent).toContain('PLAY')

    await canPlay()
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    expect(splash().getAttribute('data-audio-state')).toBe('live')
    expect(screen.getByRole('button', { name: '静音启动音效' })).not.toBeNull()
  })

  it('manifest 换包：资产与语音锚点跟随激活包', async () => {
    renderSplash({
      video: '/boot/video.webm',
      poster: '/boot/poster.png',
      mark: '/boot/mark.png',
      score: '/boot/score.mp3',
      voiceAt: null,
    })
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(video().getAttribute('src')).toBe('/boot/video.webm')
    expect(video().getAttribute('poster')).toBe('/boot/poster.png')
    expect(score().getAttribute('src')).toBe('/boot/score.mp3')

    // voiceAt=null（用户包无语音行锚点）：blocked 恢复直接跟当前视频时间，不回卷。
    const play = vi.mocked(window.HTMLMediaElement.prototype.play)
    play.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('blocked')).mockResolvedValueOnce(undefined)
    await canPlay()
    expect(splash().getAttribute('data-audio-state')).toBe('blocked')
    video().currentTime = 1.3
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '开启启动音效' }))
      await Promise.resolve()
    })
    expect(score().currentTime).toBeCloseTo(1.3, 5)
  })

  it('loadedmetadata 把 HUD 时钟对齐到片长，guard 按片长放宽', async () => {
    renderSplash()
    // jsdom 的 duration 是只读 getter，钉值模拟真实元数据。
    Object.defineProperty(video(), 'duration', { value: 9.5, configurable: true })
    await act(async () => {
      fireEvent(video(), new Event('loadedmetadata'))
      await Promise.resolve()
    })
    await canPlay()
    expect(splash().style.getPropertyValue('--bs-run')).toBe('9500ms')
    // guard = max(7000, 9500+1200)：9.5s 片长在 10.7s 前不收束。
    act(() => {
      vi.advanceTimersByTime(10_699)
    })
    expect(splash().classList.contains('is-leaving')).toBe(false)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(splash().classList.contains('is-leaving')).toBe(true)
  })

  it('配乐自动播放被拒绝时，点击声音入口回卷到语音行前恢复', async () => {
    const play = vi.mocked(window.HTMLMediaElement.prototype.play)
    play
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('blocked'))
      .mockResolvedValueOnce(undefined)

    renderSplash()
    await canPlay()
    expect(splash().getAttribute('data-audio-state')).toBe('blocked')

    video().currentTime = 2.4
    const sound = screen.getByRole('button', { name: '开启启动音效' })
    expect(sound.textContent).toContain('PLAY')
    await act(async () => {
      fireEvent.click(sound)
      await Promise.resolve()
    })
    expect(play).toHaveBeenCalledTimes(3)
    // manifest voiceAt=2.0 → 回卷到 2.0-0.15，保语音行完整。
    expect(score().currentTime).toBeCloseTo(1.85, 5)
    expect(splash().getAttribute('data-audio-state')).toBe('live')
  })

  it('声音入口可在播放中静音和恢复', async () => {
    renderSplash()
    await canPlay()

    fireEvent.click(screen.getByRole('button', { name: '静音启动音效' }))
    expect(score().muted).toBe(true)
    expect(splash().getAttribute('data-audio-state')).toBe('muted')

    fireEvent.click(screen.getByRole('button', { name: '开启启动音效' }))
    expect(score().muted).toBe(false)
    expect(splash().getAttribute('data-audio-state')).toBe('live')
  })

  it('Escape 和跳过按钮都立即收束启动序列', () => {
    renderSplash()

    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    expect(splash().classList.contains('is-leaving')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(240)
    })
    expect(screen.queryByTestId('boot-splash')).toBeNull()

    renderSplash()
    fireEvent.click(screen.getByRole('button', { name: /跳过启动.*ESC/i }))
    expect(screen.getByTestId('boot-splash').classList.contains('is-leaving')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(240)
    })
    expect(screen.queryByTestId('boot-splash')).toBeNull()
  })

  it('场景视频自然结束后配乐归位并淡出，不等待兜底计时器', async () => {
    renderSplash()
    await canPlay()
    score().currentTime = 3.2
    fireEvent(video(), new Event('ended'))
    expect(score().currentTime).toBe(0)
    expect(splash().classList.contains('is-leaving')).toBe(true)

    act(() => {
      vi.advanceTimersByTime(439)
    })
    expect(screen.getByTestId('boot-splash')).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByTestId('boot-splash')).toBeNull()
  })

  it('ended 事件丢失时由保护计时器收束', async () => {
    renderSplash()
    await canPlay()

    act(() => {
      vi.advanceTimersByTime(6999)
    })
    expect(splash().classList.contains('is-leaving')).toBe(false)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(splash().classList.contains('is-leaving')).toBe(true)
  })

  it('视频错误时提供可预测的退出路径', () => {
    renderSplash()
    fireEvent(video(), new Event('error'))
    expect(splash().classList.contains('is-leaving')).toBe(true)
    expect(screen.getByRole('button', { name: '开启启动音效' }).hasAttribute('disabled')).toBe(true)
  })

  it('系统关闭动画（prefers-reduced-motion）也照常播成片，不再吞仪式', async () => {
    setReducedMotion(true)
    const staticSplash = document.createElement('div')
    staticSplash.id = 'boot-splash'
    document.body.appendChild(staticSplash)
    renderSplash()

    await canPlay()
    // reduced 不再吞开机仪式：视频+配乐照常起播，静态层照常交接。
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    expect(staticSplash.classList.contains('is-handing-off')).toBe(true)
    expect(splash().getAttribute('data-audio-state')).toBe('live')

    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(splash().classList.contains('is-leaving')).toBe(false)
  })
})
