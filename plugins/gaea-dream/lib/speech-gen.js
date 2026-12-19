// speech-gen.js — Gaea 配音宿主生成链：本地 Breeze /v1/audio/speech + xAI /v1/tts。
//
// Breeze 是模型中心能力绑定的首选：克隆音色/语气执导走本机 WAV。
// xAI 作为显式 engine=xai 的备用同步分支，凭据不把 token 透给调用方。
const MAX_AUDIO_BYTES = 64 * 1024 * 1024

export const XAI_VOICES = [
  'eve', 'ara', 'rex', 'sal', 'leo',
  'altair', 'atlas', 'carina', 'castor', 'celeste',
  'cosmo', 'helios', 'helix', 'iris', 'kepler',
  'lumen', 'luna', 'lux', 'naksh', 'orion',
  'perseus', 'rigel', 'sirius', 'ursa', 'zagan', 'zenith',
]

function bases(baseUrl) {
  const configured = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!configured) return []
  const out = [configured]
  try {
    if (new URL(configured).hostname === 'api.x.ai') out.push('https://api.grok.com/v1')
  } catch { /* fetch 会报非法 URL */ }
  return [...new Set(out)]
}

function errorMessage(doc, raw, status) {
  const e = doc && doc.error
  if (e && typeof e.message === 'string' && e.message.trim()) return e.message.trim()
  if (typeof e === 'string' && e.trim()) return e.trim()
  const text = raw.toString('utf8').trim()
  return text.slice(0, 300) || `HTTP ${status}`
}

export function normalizeSpeechPayload(payload = {}) {
  const text = String(payload.text || '').trim()
  if (!text) throw new Error('配音文案不能为空')
  if ([...text].length > 60000) throw new Error('配音文案超过 xAI 60000 字符上限')
  const voiceId = String(payload.voiceId || payload.voice_id || 'orion').trim().toLowerCase()
  if (!XAI_VOICES.includes(voiceId)) throw new Error(`未知 xAI 音色: ${voiceId}`)
  const language = String(payload.language || 'zh').trim()
  if (!/^(?:auto|[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?)$/.test(language)) throw new Error(`语言代码无效: ${language}`)
  const speed = payload.speed === undefined || payload.speed === null || payload.speed === '' ? 1 : Number(payload.speed)
  if (!Number.isFinite(speed) || speed < 0.7 || speed > 1.5) throw new Error('配音语速应在 0.7..1.5')
  const codec = String(payload.codec || 'mp3').toLowerCase()
  if (!['mp3'].includes(codec)) throw new Error('当前 Gaea 配音落盘只启用 mp3')
  const sampleRate = Number(payload.sampleRate || 44100)
  if (![24000, 44100, 48000].includes(sampleRate)) throw new Error('采样率可选 24000 / 44100 / 48000')
  const bitRate = Number(payload.bitRate || 192000)
  if (bitRate < 64000 || bitRate > 320000) throw new Error('MP3 码率应在 64000..320000')
  return {
    text,
    voice_id: voiceId,
    language,
    speed,
    output_format: { codec, sample_rate: sampleRate, bit_rate: bitRate },
  }
}

export function normalizeBreezePayload(payload = {}) {
  const text = String(payload.text || payload.input || '').trim()
  if (!text) throw new Error('配音文案不能为空')
  if ([...text].length > 60000) throw new Error('配音文案过长')
  const voice = String(payload.voiceId || payload.voice_id || payload.voice || '').trim()
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(voice)) throw new Error('Breeze 音色 id 不合法')
  const instructions = String(payload.instructions || payload.style || '').trim()
  if ([...instructions].length > 2000) throw new Error('Breeze 语气执导最多 2000 字符')
  const cfgScale = payload.cfgScale === undefined ? (instructions ? 2.5 : undefined) : Number(payload.cfgScale)
  if (cfgScale !== undefined && (!Number.isFinite(cfgScale) || cfgScale < 1 || cfgScale > 5)) {
    throw new Error('Breeze cfgScale 应在 1..5')
  }
  return {
    model: 'breeze-tts-2',
    input: text,
    response_format: 'wav',
    voice,
    ...(instructions ? { instructions } : {}),
    ...(cfgScale !== undefined ? { cfg_scale: cfgScale } : {}),
  }
}

export function sniffAudioType(buffer) {
  if (!buffer || buffer.length < 4) return null
  if (buffer.subarray(0, 3).toString('latin1') === 'ID3') return { ext: 'mp3', mime: 'audio/mpeg' }
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return { ext: 'mp3', mime: 'audio/mpeg' }
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WAVE') return { ext: 'wav', mime: 'audio/wav' }
  return null
}

// sniffWavFormat 从 WAV 头的 fmt 块读真实采样率/位深/声道（索引元数据按事实记，
// 不写臆造值）；头不合规格式（找不到 fmt 块）回 null，调用方不带数值字段落索引。
export function sniffWavFormat(buffer) {
  if (!buffer || buffer.length < 12 || buffer.subarray(0, 4).toString('latin1') !== 'RIFF' || buffer.subarray(8, 12).toString('latin1') !== 'WAVE') return null
  let off = 12
  while (off + 8 <= buffer.length) {
    const id = buffer.subarray(off, off + 4).toString('latin1')
    const size = buffer.readUInt32LE(off + 4)
    if (id === 'fmt ') {
      if (off + 8 + 16 > buffer.length) return null
      const channels = buffer.readUInt16LE(off + 10)
      const sampleRate = buffer.readUInt32LE(off + 12)
      const byteRate = buffer.readUInt32LE(off + 16)
      const bitsPerSample = buffer.readUInt16LE(off + 22)
      if (!sampleRate || !channels) return null
      return { codec: 'wav', sample_rate: sampleRate, bit_rate: byteRate ? byteRate * 8 : sampleRate * channels * Math.max(bitsPerSample, 8), channels, bits_per_sample: bitsPerSample }
    }
    off += 8 + size + (size % 2)
  }
  return null
}

export async function generateXaiSpeech({ baseUrl, apiKey, payload, signal }) {
  const body = normalizeSpeechPayload(payload)
  const apiBases = bases(baseUrl)
  if (!apiBases.length) throw new Error('xAI 引擎地址为空')
  if (!apiKey) throw new Error('xAI 未接入：请先完成本机 xAI 订阅登录或配置 API Key')

  let lastError = null
  for (let i = 0; i < apiBases.length; i++) {
    const base = apiBases[i]
    if (signal && signal.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('配音生成已取消')
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(new Error('xAI TTS 请求超时')), 120000)
    const combined = signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal
    try {
      const resp = await fetch(base + '/tts', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal: combined,
      })
      if ([404, 405].includes(resp.status) && i < apiBases.length - 1) {
        lastError = new Error(`xAI TTS 地址不可用（HTTP ${resp.status}）`)
        continue
      }
      const raw = Buffer.from(await resp.arrayBuffer())
      if (raw.length > MAX_AUDIO_BYTES) throw new Error('配音响应超过 64MB 上限')
      if (!resp.ok) {
        let doc = null
        try { doc = JSON.parse(raw.toString('utf8')) } catch { /* 保留原文 */ }
        throw new Error(`xAI TTS 失败（HTTP ${resp.status}）: ${errorMessage(doc, raw, resp.status)}`)
      }
      const kind = sniffAudioType(raw)
      if (!kind) throw new Error('xAI TTS 返回的不是可识别音频')
      return {
        buffer: raw, ...kind, request: body,
        meta: {
          voiceId: body.voice_id, language: body.language, speed: body.speed,
          format: body.output_format, instructions: '',
        },
      }
    } catch (e) {
      if (e && /xAI TTS 失败|返回的不是可识别音频|超过 64MB|请求超时/.test(e.message || '')) throw e
      lastError = e
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastError || new Error('xAI TTS 请求失败')
}

export async function generateBreezeSpeech({ baseUrl, payload, signal }) {
  const body = normalizeBreezePayload(payload)
  const base = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!base) throw new Error('Breeze 引擎地址为空')
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(new Error('Breeze TTS 请求超时')), 180000)
  const combined = signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal
  try {
    const resp = await fetch(base + '/audio/speech', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: combined,
    })
    const raw = Buffer.from(await resp.arrayBuffer())
    if (raw.length > MAX_AUDIO_BYTES) throw new Error('Breeze 配音响应超过 64MB 上限')
    if (!resp.ok) {
      let doc = null
      try { doc = JSON.parse(raw.toString('utf8')) } catch { /* 保留原文 */ }
      throw new Error(`Breeze TTS 失败（HTTP ${resp.status}）: ${errorMessage(doc, raw, resp.status)}`)
    }
    const kind = sniffAudioType(raw)
    if (!kind) throw new Error('Breeze TTS 返回的不是可识别音频')
    return {
      buffer: raw, ...kind, request: body,
      meta: {
        voiceId: body.voice, language: String(payload.language || 'zh'), speed: null,
        format: { codec: kind.ext, ...(sniffWavFormat(raw) || {}) },
        instructions: body.instructions || '',
      },
    }
  } catch (e) {
    if (e && /Breeze TTS 失败|返回的不是可识别音频|超过 64MB|请求超时/.test(e.message || '')) throw e
    throw new Error(`Breeze TTS 请求失败: ${String((e && e.message) || e)}`)
  } finally {
    clearTimeout(timer)
  }
}
