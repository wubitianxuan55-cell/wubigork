// bridge.js — 本地 Breeze-TTS-2 合成 Provider（上游 SynthesisProvider 契约的实现）。
//
// 本插件只做一座桥（用户 2026-12-20 令「使用 dsh 自带插件，我们做桥」）：朗读的界面、切段、播放
// 全是上游朗读 bundle（@deepseek-ai/dsh-read-aloud-bundle）的，这里一概不做。桥做的事 = 上游合成
// 服务 text-to-speech 与本机 Breeze-TTS-2 之间的方言翻译：那张表是一份 Provider 注册表，谁按
// ctx.textToSpeech.register({ info, availability, synthesize }) 登记、默认 Provider 指向谁，回复下方
// 的喇叭按钮就由谁合成。上游只带 DeepSeek 云端一件（只讲 /v1/tools/tts 的 DeepSeek 方言）；这里
// 登记第二件 breeze-local，把文本按 OpenAI 方言交给本机 Breeze，音频不出本机、不按字符计费。
//
// 契约要点（上游 packages/experimental/text-to-speech/src/types.ts）：
//   info         id / 名称 / host-local / 音频格式（pcm-s16le 单声道与采样率）/ 单次字数上限 /
//                音色清单（首项为默认音色；登记后不可变——清单变了就注销重登）
//   availability 可用状态源：ready | failed（带宿主诊断）；朗读按钮只在 ready 时出现
//   synthesize   一段文本 → 异步迭代出 PCM 字节块（可在任意字节处切，已产出的块在后续失败时
//                仍有效）；失败抛 SpeechSynthesisError（code 供界面本地化，message 只进宿主诊断）
//
// Breeze 侧（breeze-server v0.1.6，docs/server.md）：
//   GET  /health        {"status":"ok","sample_rate":24000,...}（模型加载完才应答）
//   GET  /voices        [{id, description, saved, ...}]（缓存声线随服务重启消失，保存声线常驻）
//   POST /audio/speech  OpenAI 兼容 JSON：{input, voice, response_format:"pcm"} → 边生成边流的
//                        裸 PCM（本机 2026-12-20 实测：首包约 0.2 秒、实时率约 1.7，够边合成边播）
//   400 文本被拒 / 404 音色不存在 / 409 生成槽被占（默认单槽：上一路合成没完就回它，稍候重试）
//
// 地址来源：条目配置 baseUrl → 模型中心 breeze 引擎行（engines.json 的地址与启用位）→ 种子
// http://127.0.0.1:8012/v1。模型中心里停用该引擎 = 本 Provider 不可用。
//
// 引擎进程不归桥管（桥只做桥）：breeze-server 默认不跑，由模型中心「本地引擎进程托管」位
// 启停（plugins/gaea-modelcenter/lib/breeze-proc.js，2026-12-22 用户令）。它没在跑时本桥把可用性
// 标成 failed、按 probeIntervalMs 重探——上游朗读件在非 ready 时不画喇叭按钮——启动后最多
// probeIntervalMs 就回来。failed 的文案里给出去哪启动。
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SpeechSynthesisError } from '@deepseek-ai/dsh-text-to-speech'

/** 条目配置缺省值（cordis.patch.yml 条目行可覆盖）。 */
export const DEFAULTS = {
  providerId: 'breeze-local',
  displayName: 'Breeze-TTS-2（本地）',
  /** 显式服务地址（含 /v1）；留空跟随模型中心 breeze 引擎行。 */
  baseUrl: '',
  /** 请求体里的 model 字段——服务端忽略，与绘梦配音请求同形。 */
  model: 'breeze-tts-2',
  /** 默认音色（清单首位；用户在朗读详情里选过的音色优先）。 */
  defaultVoice: 'char_artistic',
  maxCharacters: 5000,
  /** 等下一段音频字节的最长时间，首包也计入。 */
  idleTimeoutMs: 30000,
  /** 服务不可用时重新探测的间隔。 */
  probeIntervalMs: 15000,
  /** 服务可用时刷新音色清单的间隔（新克隆的声线不用重启宿主就能选到）。 */
  refreshIntervalMs: 300000,
  /** /health 与 /voices 单次探测的超时。 */
  probeTimeoutMs: 3000,
  /** 409（生成槽被占）的重试间隔。 */
  busyRetryMs: 300,
}

const SEED_BASE_URL = 'http://127.0.0.1:8012/v1'
const DEFAULT_SAMPLE_RATE = 24000
/** 每块音频的时长（毫秒）：与上游朗读 Remote 的帧长一致。 */
const FRAME_MS = 200
const LOG = '[gaea-speech]'
/** 服务没在跑时的去处（文案只进宿主诊断与宿主日志）。 */
const START_HINT = '——引擎默认不跑，到模型中心「本地引擎进程托管（Breeze TTS）」点启动'

/** 首包 / 段内空闲超时的标记原因（只在本模块内判别）。 */
class IdleTimeout extends Error {
  constructor() { super('idle timeout'); this.name = 'IdleTimeout' }
}

/** 响应头已到、音频流中途断掉的标记（与「连不上服务」分开分类）。 */
class StreamInterrupted extends Error {
  constructor(cause) { super('stream interrupted', { cause }); this.name = 'StreamInterrupted' }
}

const describe = (error) => {
  if (!(error instanceof Error)) return String(error)
  const code = error.cause && typeof error.cause.code === 'string' ? error.cause.code : ''
  return code ? `${error.message} (${code})` : error.message
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    const onAbort = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function getJson(url, timeoutMs) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return await response.json()
}

/** 服务端错误体里的一句话（OpenAI 错误形状 `{error:{message}}` 或 `{error:"..."}`），最多留 200 字。 */
async function serviceMessage(response) {
  try {
    const body = await response.text()
    const doc = JSON.parse(body)
    const message = doc && doc.error && (typeof doc.error === 'string' ? doc.error : doc.error.message)
    return typeof message === 'string' && message.trim() ? `: ${message.trim().slice(0, 200)}` : ''
  } catch {
    return ''
  }
}

/** 地址与启用位：显式 baseUrl → 模型中心 breeze 引擎行 → 种子。 */
async function resolveBase(options, env) {
  const explicit = String(options.baseUrl || '').trim().replace(/\/+$/, '')
  if (explicit) return { base: explicit, enabled: true }
  let row = null
  const home = String(env.DSH_HOME || '').trim()
  if (home) {
    try {
      const doc = JSON.parse(await readFile(join(home, 'storages', 'gaea-modelcenter', 'engines.json'), 'utf8'))
      const state = doc && doc.engines && doc.engines.breeze
      if (state && typeof state === 'object') row = state
    } catch {
      // 没有模型中心文件 = 用种子地址
    }
  }
  return {
    base: String((row && row.baseUrl) || SEED_BASE_URL).replace(/\/+$/, ''),
    enabled: !row || row.enabled !== false,
  }
}

/** 默认音色排首位，其余保持服务端顺序。 */
function orderVoices(ids, defaultVoice) {
  const unique = [...new Set(ids)]
  return unique.includes(defaultVoice) ? [defaultVoice, ...unique.filter((id) => id !== defaultVoice)] : unique
}

/**
 * 建一座本地合成桥：探测 Breeze、维护音色清单、向注册表登记 Provider。
 * @param config - 条目配置（叠在 DEFAULTS 上）。
 * @returns availability 状态源、attach / start / stop / refresh 四个生命周期口。
 */
export function createBreezeBridge(config = {}) {
  const options = { ...DEFAULTS, ...config }
  let registry = null
  let stopped = false
  let timer = null
  let probing = false
  let base = SEED_BASE_URL
  let sampleRate = DEFAULT_SAMPLE_RATE
  let state = { phase: 'failed', message: '等待探测本地 Breeze-TTS 服务' }
  let disposeRegistration = null
  let registeredKey = ''
  let pendingFacts = null
  let inFlight = 0
  const listeners = new Set()
  const availability = {
    snapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }

  function publish(next) {
    if (next.phase === state.phase && next.message === state.message) return
    state = next
    if (next.phase === 'ready') console.log(`${LOG} Breeze 就绪：${base}（${next.voices.length} 条音色，默认 ${next.voices[0]}）`)
    else console.warn(`${LOG} 本地语音合成不可用：${next.message}`)
    for (const listener of [...listeners]) listener()
  }

  async function probe(env) {
    const { base: next, enabled } = await resolveBase(options, env)
    if (!enabled) return { phase: 'failed', message: '模型中心里 Breeze 引擎已停用' }
    try {
      // /health 在根路径（不在 /v1 下），/voices 在 /v1 下。
      const [health, voices] = await Promise.all([
        getJson(new URL(next).origin + '/health', options.probeTimeoutMs),
        getJson(next + '/voices', options.probeTimeoutMs),
      ])
      const ids = Array.isArray(voices) ? voices.map((voice) => (voice && typeof voice.id === 'string' ? voice.id : '')) : []
      const list = orderVoices(ids.filter(Boolean), options.defaultVoice)
      if (!list.length) return { phase: 'failed', message: `Breeze 没有登记任何音色（${next}）` }
      return { phase: 'ready', base: next, sampleRate: Number(health && health.sample_rate) || DEFAULT_SAMPLE_RATE, voices: list }
    } catch (error) {
      return { phase: 'failed', message: `本地 Breeze-TTS 服务无应答（${next}）：${describe(error)}${START_HINT}` }
    }
  }

  /** 把就绪事实登记进注册表；清单与采样率没变则不动。 */
  function registerFacts(facts) {
    if (stopped || !registry) return Promise.resolve()
    // 朗读进行中不换登记（注销会中止在途合成）：记下，等这一路收尾再换。
    if (inFlight > 0) { pendingFacts = facts; return Promise.resolve() }
    const key = JSON.stringify([facts.sampleRate, facts.voices])
    if (disposeRegistration && key === registeredKey) return Promise.resolve()
    const previous = disposeRegistration
    const run = async () => {
      await previous?.()
      if (stopped || !registry) return
      sampleRate = facts.sampleRate
      disposeRegistration = registry.register({
        info: {
          id: options.providerId, name: options.displayName, location: 'host-local',
          audio: { encoding: 'pcm-s16le', sampleRate }, maxCharacters: options.maxCharacters, voices: facts.voices,
        },
        availability,
        synthesize,
      })
      registeredKey = key
    }
    return run().catch((error) => { console.warn(`${LOG} 登记 Provider 失败：${describe(error)}`) })
  }

  function schedule(delay) {
    clearTimeout(timer)
    if (stopped) return
    timer = setTimeout(() => { void refresh() }, delay)
    if (typeof timer.unref === 'function') timer.unref()
  }

  /** 连不上服务：可用性转 failed，并按短间隔重新探测，等服务回来。 */
  function markDown(error) {
    publish({ phase: 'failed', message: `本地 Breeze-TTS 服务不可达（${base}）：${describe(error)}${START_HINT}` })
    schedule(options.probeIntervalMs)
  }

  /** 探测一轮：发布可用性、按需换登记、排下一轮。 */
  async function refresh() {
    if (stopped || probing) return
    probing = true
    try {
      const facts = await probe(process.env)
      if (stopped) return
      base = facts.base || base
      publish(facts)
      if (facts.phase === 'ready') await registerFacts(facts)
      schedule(facts.phase === 'ready' ? options.refreshIntervalMs : options.probeIntervalMs)
    } finally {
      probing = false
    }
  }

  /** 一段文本 → 整采样帧的 PCM 字节块；取消与分类失败见文件头。 */
  async function* synthesize(input, caller) {
    const started = Date.now()
    let served = 0
    let outcome = '完成'
    let released = false
    const release = () => {
      if (released) return
      released = true
      inFlight--
      caller.removeEventListener('abort', release)
      // 被推迟的换登记（音色清单变了）等到没有在途合成再做。
      if (inFlight === 0 && pendingFacts) { const facts = pendingFacts; pendingFacts = null; void registerFacts(facts) }
    }
    inFlight++
    caller.addEventListener('abort', release, { once: true })
    try {
      for await (const frame of stream(input, caller)) {
        served += frame.byteLength
        yield frame
      }
    } catch (error) {
      outcome = caller.aborted ? '已取消' : `失败 ${error instanceof SpeechSynthesisError ? error.code : describe(error)}`
      throw error
    } finally {
      release()
      // 一路合成一行账（只记字数、字节数与结果，不含文本）：排障时看得出朗读确实走了本机 Breeze。
      console.log(`${LOG} 合成 ${input.text.length} 字 → ${served} 字节 PCM，${outcome}（${Date.now() - started}ms，音色 ${input.voice}）`)
    }
  }

  async function* stream(input, caller) {
    const ctl = new AbortController()
    const signal = AbortSignal.any([caller, ctl.signal])
    const frameBytes = Math.round(sampleRate * FRAME_MS / 1000) * 2
    let timer = null
    let received = 0
    // 计时器只在等下一段字节时走着：使用方拿着已产出的音频慢慢播，不算服务空闲。
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(new IdleTimeout()), options.idleTimeoutMs) }
    try {
      let response
      // 首包超时只计一次：409 重试期间不重新计时（槽被占多久都算「还没等到音频」）。
      arm()
      for (;;) {
        response = await fetch(base + '/audio/speech', {
          method: 'POST', redirect: 'error', signal,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: options.model, input: input.text, voice: input.voice, response_format: 'pcm', stream_format: 'audio',
          }),
        })
        if (response.status !== 409) break
        // 生成槽被占（上一路合成还没收尾）：稍候重试，直到首包超时。
        await response.body?.cancel().catch(() => {})
        await sleep(options.busyRetryMs, signal)
      }
      if (!response.ok || response.headers.get('content-type')?.startsWith('application/json') === true) {
        const detail = await serviceMessage(response)
        const status = response.status
        if (status === 400) throw new SpeechSynthesisError('text-rejected', `Breeze rejected the text (HTTP 400${detail})`)
        if (status === 404) {
          // 音色在服务端已不在（缓存声线随 Breeze 重启消失）：清单立即刷新，本次如实失败。
          void refresh()
          throw new SpeechSynthesisError('service-error', `Breeze has no voice "${input.voice}" (HTTP 404)`)
        }
        if (status === 429 || status === 503) throw new SpeechSynthesisError('rate-limited', `Breeze is busy (HTTP ${status}${detail})`)
        throw new SpeechSynthesisError('service-error', `Breeze failed (HTTP ${status}${detail})`)
      }
      const rate = Number(response.headers.get('x-sample-rate')) || 0
      if (rate && rate !== sampleRate) {
        void refresh()
        throw new SpeechSynthesisError('service-error', `Breeze now serves ${rate} Hz audio; the provider is being refreshed`)
      }
      const reader = response.body.getReader()
      let pending = Buffer.alloc(0)
      for (;;) {
        arm()
        let chunk
        try { chunk = await reader.read() } catch (error) { throw new StreamInterrupted(error) } finally { clearTimeout(timer) }
        if (chunk.done === true) break
        received += chunk.value.byteLength
        pending = pending.length === 0 ? Buffer.from(chunk.value) : Buffer.concat([pending, chunk.value])
        for (; pending.length >= frameBytes; pending = pending.subarray(frameBytes)) {
          yield pending.subarray(0, frameBytes)
          // 使用方在产出间隙取消了：已缓冲的帧也不再给（取消先于一切）。
          caller.throwIfAborted()
        }
      }
      if (received === 0) throw new SpeechSynthesisError('service-error', 'Breeze returned no audio')
      // 尾块只留整采样（奇数尾巴是半截采样，丢弃）。
      const whole = pending.length - pending.length % 2
      if (whole > 0) yield pending.subarray(0, whole)
    } catch (error) {
      caller.throwIfAborted()
      if (ctl.signal.reason instanceof IdleTimeout) throw new SpeechSynthesisError('timeout', `No audio arrived within ${options.idleTimeoutMs} ms`, { cause: error })
      if (error instanceof StreamInterrupted) {
        console.warn(`${LOG} 音频流中途断开（已收 ${received} 字节）：${describe(error.cause)}`)
        throw new SpeechSynthesisError('service-error', `Audio stream ended early after ${received} bytes: ${describe(error.cause)}`, { cause: error.cause })
      }
      if (error instanceof SpeechSynthesisError) throw error
      markDown(error)
      throw new SpeechSynthesisError('service-unavailable', `Local synthesis request failed: ${describe(error)}`, { cause: error })
    } finally {
      clearTimeout(timer)
      // 结束这一路请求：使用方提前停止时服务端随之停止生成。
      ctl.abort()
    }
  }

  return {
    availability,
    /** 挂上注册表；之前已探测到就绪事实的，立即登记。 */
    attach(next) {
      registry = next
      if (state.phase === 'ready') void registerFacts({ phase: 'ready', base, sampleRate, voices: state.voices })
    },
    start: refresh,
    refresh,
    async stop() {
      stopped = true
      clearTimeout(timer)
      const dispose = disposeRegistration
      disposeRegistration = null
      registry = null
      listeners.clear()
      await dispose?.()
    },
  }
}
