/**
 * voice/runtime/useVoiceChatV2.test.ts — 会话运行时钩子测试（哑线缆 + 桩桥）。
 */
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVoiceChatV2, type VoiceV2Turn } from './useVoiceChatV2'
import type { VoiceTransport } from '../client/VoiceClientV2'
import { FIXTURE_BARGEIN, FIXTURE_TURN } from '../session/fixtures'
import { app } from '../../gaea/lib/bridge'
import { saveMicDeviceId } from '../../utils/micDevices'

class FakeTransport implements VoiceTransport {
  sent: string[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onerror: ((err: unknown) => void) | null = null
  onmessage: ((data: string) => void) | null = null
  send(data: string): void {
    this.sent.push(data)
  }
  close(): void {
    this.onclose?.()
  }
}

// 桥：只桩钩子消费的三个方法
vi.mock('../../gaea/lib/bridge', () => ({
  app: {
    VoiceV2Status: vi.fn(async () => ({
      realtime: true, breeze: true, ready: true,
      error: '',
    })),
    VoiceV2Ensure: vi.fn(async () => ({ ready: true, starting: false })),
    ChatAppendMessages: vi.fn(async () => undefined),
  },
}))

// jsdom 无 audioWorklet：AudioContext 构造前拦截（本测不开麦不播）
class FakeAudioCtx {
  sampleRate = 16000
  audioWorklet = { addModule: async () => undefined }
  destination = {}
  close = async () => undefined
  resume = async () => undefined
  state = 'running'
  createMediaStreamSource() { return { connect: () => undefined } }
}
vi.stubGlobal('AudioContext', FakeAudioCtx)
const sinkMessages: unknown[] = []
const sinkNodes: { port: { onmessage: ((e: { data: unknown }) => void) | null } }[] = []
vi.stubGlobal('AudioWorkletNode', class {
  port = {
    onmessage: null,
    postMessage: (message: unknown) => sinkMessages.push(message),
    close: () => undefined,
  }
  connect() {}
  disconnect() {}
  constructor() {
    sinkNodes.push(this)
  }
})

describe('useVoiceChatV2', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sinkMessages.length = 0
    sinkNodes.length = 0
  })

  it('connect 走注入工厂并发 session.update', async () => {
    let t: FakeTransport | null = null
    const { result } = renderHook(() => useVoiceChatV2({
      url: 'ws://test/realtime',
      voice: 'char_gaea',
      transportFactory: () => { t = new FakeTransport(); return t },
    }))
    await act(async () => { await result.current.connect() })
    expect(result.current.connected).toBe(false) // 只有 transport.onopen 才算真连上
    expect(result.current.note).toContain('连接中')
    act(() => { t!.onopen?.() })
    expect(result.current.connected).toBe(true)
    expect(t!.sent).toHaveLength(1)
    expect(JSON.parse(t!.sent[0]).type).toBe('session.update')
    expect(JSON.parse(t!.sent[0]).session.audio.input.turn_detection.type).toBe('server_vad')
    // 人格音色进 session.update.audio.output.voice（声色固定根修）
    expect(JSON.parse(t!.sent[0]).session.audio.output.voice).toBe('char_gaea')
  })

  it('回放实录：状态到 idle + 轮完成回执带用户转写与助手文本', async () => {
    const turns: VoiceV2Turn[] = []
    const { result } = renderHook(() => useVoiceChatV2({
      makeReplayTransport: () => new FakeTransport(),
      onTurnComplete: (t) => turns.push(t),
    }))
    await act(async () => { await result.current.replayEvents(FIXTURE_TURN, 0) })
    expect(result.current.phase).toBe('idle')
    expect(result.current.transcripts).toEqual(['你好请用两句话介绍一下你自己'])
    expect(result.current.dialogue.map(({ role }) => role)).toEqual(['user', 'assistant'])
    expect(result.current.assistantText).toContain('语音助手')
    expect(turns).toEqual([{
      user: '你好请用两句话介绍一下你自己',
      assistant: '你好呀，我是你的语音助手gaea。很高兴跟你聊天，有什么想聊的尽管说！',
      responseId: 'resp_turn_1',
      itemId: 'item_user_1',
    }])
  })

  it('bargein 回放：被取消轮不产生写回回执', async () => {
    const turns: VoiceV2Turn[] = []
    const { result } = renderHook(() => useVoiceChatV2({
      makeReplayTransport: () => new FakeTransport(),
      onTurnComplete: (t) => turns.push(t),
    }))
    await act(async () => { await result.current.replayEvents(FIXTURE_BARGEIN, 0) })
    // 只有第二轮 completed 产生回执（第一轮 cancelled/turn_detected）
    expect(turns.map((t) => t.responseId)).toEqual(['resp_barge_2'])
    expect(turns[0].user).toContain('天气')
    expect(sinkMessages).toContainEqual({ type: 'flush' })
  })

  it('依赖链就绪经桥上报', async () => {
    const { result } = renderHook(() => useVoiceChatV2({}))
    await waitFor(() => expect(result.current.services.ready).toBe(true))
  })

  it('后端终止错误立即结束启动等待并显示原因', async () => {
    vi.mocked(app.VoiceV2Ensure).mockResolvedValueOnce({
      ready: false,
      starting: false,
      error: 'Go realtime 启动失败: 原生引擎装配失败（测试桩）',
    })
    const { result } = renderHook(() => useVoiceChatV2({}))
    let ready = true
    await act(async () => {
      ready = await result.current.ensureServices()
    })
    expect(ready).toBe(false)
    expect(result.current.ensuring).toBe(false)
    expect(result.current.note).toContain('Go realtime 启动失败')
  })

  it('异常断线清掉旧 client，允许原地重连', async () => {
    const transports: FakeTransport[] = []
    const { result } = renderHook(() => useVoiceChatV2({
      transportFactory: () => {
        const t = new FakeTransport()
        transports.push(t)
        return t
      },
    }))
    await act(async () => { await result.current.connect() })
    act(() => { transports[0].onopen?.() })
    expect(result.current.connected).toBe(true)
    act(() => { transports[0].onclose?.() })
    expect(result.current.connected).toBe(false)
    expect(result.current.note).toContain('重连')
    expect(sinkMessages).toContainEqual({ type: 'flush' })
    await act(async () => { await result.current.connect() })
    expect(transports).toHaveLength(2)
  })

  it('P1 意外掉线按指数退避自动重连，稳定后计数复位', async () => {
    vi.useFakeTimers()
    try {
      const transports: FakeTransport[] = []
      const { result } = renderHook(() => useVoiceChatV2({
        transportFactory: () => {
          const t = new FakeTransport()
          transports.push(t)
          return t
        },
      }))
      await act(async () => { await result.current.connect() })
      act(() => { transports[0].onopen?.() })
      expect(result.current.connected).toBe(true)
      act(() => { transports[0].onclose?.() })
      expect(result.current.note).toContain('自动重连')
      expect(result.current.note).toContain('1/5')
      await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
      expect(transports).toHaveLength(2) // 服务探活 ready → 直接重连
      act(() => { transports[1].onopen?.() })
      expect(result.current.connected).toBe(true)
      // 重连计数不随 open 立即复位（闪断链路每次 open 清零=1s 循环永不耗尽，
      // 2026-11-04 卡死根因③）；稳定保持 10s 才视为恢复复位。
      act(() => { transports[1].onclose?.() })
      expect(result.current.note).toContain('2/5')
      await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
      expect(transports).toHaveLength(3)
      // 稳定 10s 后计数复位：再掉线从 1/5 重来
      act(() => { transports[2].onopen?.() })
      await act(async () => { await vi.advanceTimersByTimeAsync(10000) })
      act(() => { transports[2].onclose?.() })
      expect(result.current.note).toContain('1/5')
    } finally {
      vi.useRealTimers()
    }
  })

  it('并发 connect 去重：同 tick 三路调用只建一条 transport（2026-11-04 卡死根因①回归）', async () => {
    const transports: FakeTransport[] = []
    const { result } = renderHook(() => useVoiceChatV2({
      transportFactory: () => {
        const t = new FakeTransport()
        transports.push(t)
        return t
      },
    }))
    await act(async () => {
      await Promise.all([result.current.connect(), result.current.connect(), result.current.connect()])
    })
    expect(transports).toHaveLength(1)
    expect(result.current.note).toContain('连接中')
  })

  it('闪断链路计数不复位：退避链正常耗尽交还手动（2026-11-04 卡死根因③回归）', async () => {
    vi.useFakeTimers()
    try {
      const transports: FakeTransport[] = []
      const { result } = renderHook(() => useVoiceChatV2({
        transportFactory: () => {
          const t = new FakeTransport()
          transports.push(t)
          return t
        },
      }))
      await act(async () => { await result.current.connect() })
      act(() => { transports[0].onopen?.() })
      act(() => { transports[0].onclose?.() })
      expect(result.current.note).toContain('1/5')
      // 闪断循环：每次 open 后立即 close（未达稳定窗），计数必须递增不归零
      const delays = [1000, 2000, 4000, 8000, 15000]
      for (let i = 0; i < 5; i++) {
        await act(async () => { await vi.advanceTimersByTimeAsync(delays[i]) })
        const idx = i + 1
        expect(transports).toHaveLength(idx + 1)
        act(() => { transports[idx].onopen?.() })
        act(() => { transports[idx].onclose?.() })
        if (idx < 5) expect(result.current.note).toContain(`${idx + 1}/5`)
        else expect(result.current.note).toContain('自动重连未成功')
      }
      await act(async () => { await vi.advanceTimersByTimeAsync(30000) })
      expect(transports).toHaveLength(6) // 链耗尽，不再尝试
    } finally {
      vi.useRealTimers()
    }
  })

  it('P1 退避耗尽停链，手动重连复位并恢复', async () => {
    vi.useFakeTimers()
    try {
      const status = app.VoiceV2Status as unknown as ReturnType<typeof vi.fn>
      const ensure = app.VoiceV2Ensure as unknown as ReturnType<typeof vi.fn>
      status.mockResolvedValue({ realtime: false, breeze: false, ready: false, error: '依赖未就绪' })
      ensure.mockRejectedValue(new Error('bridge down'))
      const transports: FakeTransport[] = []
      const { result } = renderHook(() => useVoiceChatV2({
        transportFactory: () => {
          const t = new FakeTransport()
          transports.push(t)
          return t
        },
      }))
      await act(async () => { await result.current.connect() })
      act(() => { transports[0].onopen?.() })
      act(() => { transports[0].onclose?.() })
      // 5 次退避总时长 1+2+4+8+15=30s；服务始终不可用 → 只耗链不重连
      await act(async () => { await vi.advanceTimersByTimeAsync(30000) })
      expect(result.current.note).toContain('自动重连未成功')
      expect(transports).toHaveLength(1)
      await act(async () => { await vi.advanceTimersByTimeAsync(60000) })
      expect(transports).toHaveLength(1) // 链已耗尽，不再尝试
      // 服务恢复 + 手动重连：计数复位、能连上
      status.mockResolvedValue({ realtime: true, breeze: true, ready: true, error: '' })
      await act(async () => { await result.current.connect() })
      act(() => { transports[1].onopen?.() })
      expect(result.current.connected).toBe(true)
      act(() => { transports[1].onclose?.() })
      expect(result.current.note).toContain('1/5') // 从头计
    } finally {
      vi.useRealTimers()
    }
  })

  it('P1 有意断开（关台/手动）不触发自动重连', async () => {
    vi.useFakeTimers()
    try {
      const transports: FakeTransport[] = []
      const { result } = renderHook(() => useVoiceChatV2({
        transportFactory: () => {
          const t = new FakeTransport()
          transports.push(t)
          return t
        },
      }))
      await act(async () => { await result.current.connect() })
      act(() => { transports[0].onopen?.() })
      act(() => { result.current.disconnect() })
      expect(result.current.connected).toBe(false)
      await act(async () => { await vi.advanceTimersByTimeAsync(30000) })
      expect(transports).toHaveLength(1)
      expect(result.current.note).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  // ── 2026-11-07 重叠线修复钉（tap 落盘声纹解析定罪：泵双灌→ring 逐样本
  // 顶替=中段 26.5~35.7s 字被顶替残缺=「语速加快+杂音」）──

  /** 灌一段 response 音频进 PlaybackQueue（20 块 × 1600 样本@16k） */
  function feedAudio(t: FakeTransport, responseId: string, blocks: number) {
    const ev = (type: string, extra: Record<string, unknown> = {}) =>
      t.onmessage?.(JSON.stringify({ type, response_id: responseId, ...extra }))
    ev('response.created', { response: { id: responseId } })
    for (let b = 0; b < blocks; b++) {
      const pcm = new Int16Array(1600).fill(8000 + b)
      let bin = ''
      const bytes = new Uint8Array(pcm.buffer)
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
      ev('response.output_audio.delta', { delta: btoa(bin) })
    }
    ev('response.done', { response: { id: responseId, status: 'completed' } })
  }

  const pcmPosted = () => sinkMessages.filter((m) => (m as { type?: string }).type === 'pcm')

  it('泵记账：fill 报告迟到期间已达水位零渗漏，报告到达才续灌（修复 A）', async () => {
    vi.useFakeTimers()
    try {
      const t = new FakeTransport()
      const { result } = renderHook(() => useVoiceChatV2({
        transportFactory: () => t,
      }))
      await act(async () => { await result.current.connect() })
      act(() => { t.onopen?.() })
      // 120 块 × 100ms = 12s 音频。高水位 8s=128000 样本@16k→首 tick 灌 80 块
      // 达水位 break，queue 留 40 块
      feedAudio(t, 'resp_ledger', 120)
      await act(async () => { await vi.advanceTimersByTimeAsync(150) })
      const first = pcmPosted().length
      expect(first).toBe(80)
      // 报告迟到期间连推 5 个 tick（500ms）：fill 估计=0+记账 8s≥高水位→零渗漏
      await act(async () => { await vi.advanceTimersByTimeAsync(500) })
      expect(pcmPosted().length).toBe(first)
      // fill 报告到达（播放消费了 2s）：记账清零→下一 tick 续灌剩余 40 块
      act(() => { sinkNodes[0]?.port.onmessage?.({ data: { buffered: 32000 } }) })
      await act(async () => { await vi.advanceTimersByTimeAsync(150) })
      expect(pcmPosted().length).toBe(120)
    } finally {
      vi.useRealTimers()
    }
  })

  it('onPlayLevel 节流：60ms 内连续 delta 只首次 setState，归零立即放行（修复 D）', async () => {
    const t = new FakeTransport()
    const { result } = renderHook(() => useVoiceChatV2({
      transportFactory: () => t,
    }))
    await act(async () => { await result.current.connect() })
    act(() => { t.onopen?.() })
    const deltaOf = (amp: number) => {
      const pcm = new Int16Array(1600).fill(amp)
      let bin = ''
      const bytes = new Uint8Array(pcm.buffer)
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
      t.onmessage?.(JSON.stringify({ type: 'response.output_audio.delta', response_id: 'resp_lvl', delta: btoa(bin) }))
    }
    act(() => { t.onmessage?.(JSON.stringify({ type: 'response.created', response: { id: 'resp_lvl' } })) })
    // 同 tick 两个 delta：幅值 16000（RMS→cap 1）与 8000（RMS≈0.73）——
    // 节流下第二块被挡，终值=第一块的 1
    act(() => { deltaOf(16000) })
    act(() => { deltaOf(8000) })
    expect(result.current.playLevel).toBe(1)
    // done 归零立即放行（不受 60ms 窗约束）
    act(() => { t.onmessage?.(JSON.stringify({ type: 'response.done', response: { id: 'resp_lvl', status: 'completed' } })) })
    expect(result.current.playLevel).toBe(0)
  })

  it('声卡外放电平进 playLevel/ref：星团跟耳朵听到的声音同步', async () => {
    const t = new FakeTransport()
    const { result } = renderHook(() => useVoiceChatV2({
      transportFactory: () => t,
    }))
    await act(async () => { await result.current.connect() })
    act(() => { t.onopen?.() })
    act(() => { sinkNodes[0]?.port.onmessage?.({ data: { __gaeaPlayLevel: 0.72 } }) })
    expect(result.current.playLevel).toBe(0.72)
    expect(result.current.playLevelRef?.current).toBe(0.72)
    act(() => { sinkNodes[0]?.port.onmessage?.({ data: { __gaeaPlayLevel: 0 } }) })
    expect(result.current.playLevel).toBe(0)
    expect(result.current.playLevelRef?.current).toBe(0)
  })
})

// 2026-12-06 审计 FE11-01：设置页「录音设备」只把所选设备存进 localStorage，
// 开麦的采集约束从不读它——选了真麦克风，对话仍采系统默认（可能是零信号
// 虚拟设备），设置页那句「下次语音对话生效」是空话。
describe('useVoiceChatV2 开麦读所选录音设备（FE11-01）', () => {
  const gumCalls: Array<MediaStreamConstraints | undefined> = []
  let exactUnavailable = false // 所选设备拔了的现场
  const mediaDesc = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')

  const gum = async (c?: MediaStreamConstraints): Promise<MediaStream> => {
    gumCalls.push(c)
    const want = (c?.audio as MediaTrackConstraints | undefined)?.deviceId
    const exact = (want as { exact?: string } | undefined)?.exact || ''
    if (exactUnavailable && exact) throw new DOMException('unavailable', 'OverconstrainedError')
    const track = { stop() {}, getSettings: () => ({ deviceId: exact || 'mic-default' }) }
    return { getAudioTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream
  }

  // startMic 的特性检测看原型上有无 audioWorklet（真浏览器是原型 getter），
  // 文件头的 FakeAudioCtx 把它放在实例上、只够不开麦的用例用。
  class MicCtx {
    sampleRate = 16000
    destination = {}
    close = async () => undefined
    resume = async () => undefined
    state = 'running'
    get audioWorklet() { return { addModule: async () => undefined } }
    createMediaStreamSource() { return { connect: () => undefined } }
  }

  beforeEach(() => {
    gumCalls.length = 0
    exactUnavailable = false
    localStorage.clear()
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: gum } })
    vi.stubGlobal('AudioContext', MicCtx)
  })
  afterEach(() => {
    vi.stubGlobal('AudioContext', FakeAudioCtx)
    if (mediaDesc) Object.defineProperty(navigator, 'mediaDevices', mediaDesc)
    else delete (navigator as { mediaDevices?: unknown }).mediaDevices
    localStorage.clear()
  })

  const openMic = async () => {
    const t = new FakeTransport()
    const { result } = renderHook(() => useVoiceChatV2({ transportFactory: () => t }))
    await act(async () => { await result.current.connect() })
    act(() => { t.onopen?.() })
    await act(async () => { await result.current.startMic() })
    return result
  }
  const EC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }

  it('未选设备：采集约束与修前逐字相同', async () => {
    const result = await openMic()
    expect(result.current.micOn).toBe(true)
    expect(gumCalls).toEqual([{ audio: { ...EC, channelCount: 1 } }])
    act(() => { result.current.stopMic() })
  })

  it('已选设备：首档约束带所选 deviceId，回声消除/降噪/单声道照保', async () => {
    saveMicDeviceId('mic-real')
    const result = await openMic()
    expect(gumCalls).toEqual([{ audio: { ...EC, channelCount: 1, deviceId: { exact: 'mic-real' } } }])
    expect(result.current.note).toBe('')
    expect(result.current.tail.join('\n')).not.toContain('所选麦克风不可用')
    act(() => { result.current.stopMic() })
  })

  it('所选设备不在：落回阶梯采系统默认，并在状态尾条里说出来', async () => {
    saveMicDeviceId('mic-real')
    exactUnavailable = true
    const result = await openMic()
    expect(gumCalls).toEqual([{ audio: { ...EC, channelCount: 1, deviceId: { exact: 'mic-real' } } }, { audio: EC }])
    expect(result.current.micOn).toBe(true)
    expect(result.current.tail.join('\n')).toContain('所选麦克风不可用')
    act(() => { result.current.stopMic() })
  })
})

// 2026-12-06 审计 FE11-04：播放诊断 tap 是 2026-11-07 的排障刀，worklet 默认开、
// 主线程从不发关闭消息——音频线程逐样本 Int16 化、每秒一条消息、每 500ms 一次
// 磁盘写，整段外放音频一直落进用户配置目录。现在默认关，诊断开关打开才通知
// worklet 回传。
describe('useVoiceChatV2 播放诊断 tap 默认关（FE11-04）', () => {
  const tapOns = () =>
    sinkMessages.filter(
      (m) => (m as { type?: string; on?: boolean }).type === 'tap' && (m as { on?: boolean }).on === true,
    ).length
  // 连上并等 onopen；返回卸载函数（调用方负责卸载，卸载会停掉 POST 泵）
  const connectOnce = async (opts: Parameters<typeof useVoiceChatV2>[0]) => {
    const t = new FakeTransport()
    const view = renderHook(() => useVoiceChatV2({ ...opts, transportFactory: () => t }))
    await act(async () => { await view.result.current.connect() })
    act(() => { t.onopen?.() })
    return view
  }

  beforeEach(() => { sinkMessages.length = 0 })
  afterEach(() => { window.history.replaceState(null, '', '/') })

  it('缺省不通知 worklet 回传', async () => {
    const view = await connectOnce({})
    expect(tapOns()).toBe(0)
    view.unmount()
  })

  it('URL 带 ?voicediag=1 才通知；diagTap 选项可显式打开', async () => {
    window.history.replaceState(null, '', '/?voicediag=0')
    const off = await connectOnce({})
    expect(tapOns()).toBe(0)
    window.history.replaceState(null, '', '/?voicediag=1')
    const byURL = await connectOnce({})
    expect(tapOns()).toBe(1)
    const byOption = await connectOnce({ diagTap: true })
    expect(tapOns()).toBe(2)
    off.unmount(); byURL.unmount(); byOption.unmount()
  })

  it('缺省不落盘：worklet 即便回传 tap 批，POST 泵也不发；打开后才发到 /v1/diag/playback', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response)
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const feedTap = () =>
        act(() => { sinkNodes.at(-1)?.port.onmessage?.({ data: { type: 'tap', rate: 48000, buffer: new ArrayBuffer(8) } }) })
      const posted = () => fetchSpy.mock.calls.filter(([url]) => String(url).endsWith('/v1/diag/playback')).length

      const off = await connectOnce({})
      feedTap()
      act(() => { vi.advanceTimersByTime(1600) })
      expect(posted()).toBe(0)

      const on = await connectOnce({ diagTap: true })
      feedTap()
      act(() => { vi.advanceTimersByTime(1600) })
      expect(posted()).toBe(1)
      const call = fetchSpy.mock.calls.find(([url]) => String(url).endsWith('/v1/diag/playback'))
      const headers = (call?.[1]?.headers ?? {}) as Record<string, string>
      expect(headers['X-Gaea-Diag-File']).toMatch(/^[0-9a-f]{16}$/)
      off.unmount(); on.unmount()
    } finally {
      vi.useRealTimers()
      fetchSpy.mockRestore()
    }
  })
})
