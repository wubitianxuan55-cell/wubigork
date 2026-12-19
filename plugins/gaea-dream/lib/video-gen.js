// video-gen.js — xAI /videos/generations REST 链（Gaea 绘梦的视频生成后端）。
//
// 官方接口是异步的：POST 提交返回 request_id，GET 轮询到 done 后给临时视频 URL。
// 本模块只做协议、下载与字节判型；落盘/作业态在 video-runtime.js。
// 官方文档（2026-12-16）：
//   POST https://api.grok.com/v1/videos/generations
//   GET  https://api.grok.com/v1/videos/{request_id}
// 模型 grok-imagine-video-1.5：1..15 秒，480p/720p/1080p，16:9 等；
// 带 image 时是图生视频（首帧），text-to-video 则由模型先生成首帧再动画化。

const MAX_JSON_BYTES = 1024 * 1024
const MAX_VIDEO_BYTES = 512 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000
const DEFAULT_POLL_MS = 5000
const MAX_POLL_FAILURES = 3 // 状态轮询连续失败上限（单次失败不判死，见轮询循环）

export const VIDEO_MODEL_RE = /^grok-imagine-video(?:-[a-z0-9.]+)*$/
export const VIDEO_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9', '5:2']
export const VIDEO_RESOLUTIONS = ['480p', '720p', '1080p']

function abortError(signal) {
  if (signal && signal.reason instanceof Error) return signal.reason
  return new Error('视频生成已取消')
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(abortError(signal))
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort)
      resolve()
    }, Math.max(1, Number(ms) || 1))
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortError(signal))
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
  })
}

function errorMessage(doc, fallback) {
  const err = doc && doc.error
  if (typeof err === 'string' && err.trim()) return err.trim()
  if (err && typeof err.message === 'string' && err.message.trim()) return err.message.trim()
  if (doc && typeof doc.message === 'string' && doc.message.trim()) return doc.message.trim()
  return fallback
}

async function responseJson(resp) {
  const raw = Buffer.from(await resp.arrayBuffer())
  if (raw.length > MAX_JSON_BYTES) throw new Error('视频接口 JSON 响应超过 1MB 读上限')
  try {
    return JSON.parse(raw.toString('utf8'))
  } catch {
    throw new Error('视频接口响应解析失败（非 JSON）')
  }
}

function defaultBases(baseUrl) {
  const configured = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!configured) return []
  const out = [configured]
  try {
    const u = new URL(configured)
    // 本机引擎种子仍是旧的 api.x.ai；官方 2026-12-16 文档已迁 api.grok.com。
    // 先走模型中心配置地址，仅在其明确 404/405 时再试官方新址，不改全局设置。
    if (u.hostname === 'api.x.ai') out.push('https://api.grok.com/v1')
  } catch { /* 非法地址留给 fetch 报错 */ }
  return [...new Set(out)]
}

export function normalizeVideoPayload(payload = {}, model = 'grok-imagine-video-1.5') {
  const prompt = String(payload.prompt || '').trim()
  if (!prompt) throw new Error('视频提示词不能为空')
  if (prompt.length > 12000) throw new Error('视频提示词过长（最多 12000 字符）')

  const chosenModel = String(model || payload.model || 'grok-imagine-video-1.5').trim()
  if (!VIDEO_MODEL_RE.test(chosenModel)) throw new Error(`不支持的视频模型: ${chosenModel}`)

  const duration = payload.duration === undefined || payload.duration === null || payload.duration === ''
    ? 8 : Number(payload.duration)
  if (!Number.isInteger(duration) || duration < 1 || duration > 15) {
    throw new Error('视频时长应为 1..15 秒的整数')
  }

  const aspectRatio = String(payload.aspectRatio || payload.aspect_ratio || '16:9').trim()
  if (!VIDEO_ASPECT_RATIOS.includes(aspectRatio)) {
    throw new Error(`画幅比无效: ${aspectRatio}（可选 ${VIDEO_ASPECT_RATIOS.join(' / ')}）`)
  }

  const resolution = String(payload.resolution || '1080p').trim().toLowerCase()
  if (!VIDEO_RESOLUTIONS.includes(resolution)) {
    throw new Error(`视频分辨率无效: ${resolution}（可选 ${VIDEO_RESOLUTIONS.join(' / ')}）`)
  }

  const image = String(payload.image || '').trim()
  if (image) {
    const isData = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\r\n]+$/i.test(image)
    let isHttp = false
    try { isHttp = ['http:', 'https:'].includes(new URL(image).protocol) } catch { /* 非 URL */ }
    if (!isData && !isHttp) throw new Error('视频首帧应为 http(s) 图片 URL 或 png/jpeg/webp data URI')
    if (Buffer.byteLength(image, 'utf8') > 20 * 1024 * 1024) throw new Error('视频首帧数据超过 20MB 上限')
  }

  return {
    model: chosenModel,
    prompt,
    duration,
    ...(image ? { image: { url: image } } : { aspect_ratio: aspectRatio }),
    resolution,
    generate_audio: payload.generateAudio === true,
  }
}

export function sniffVideoType(buffer) {
  if (!buffer || buffer.length < 16) return null
  if (buffer.toString('latin1', 4, 8) === 'ftyp') return { ext: 'mp4', mime: 'video/mp4' }
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { ext: 'webm', mime: 'video/webm' }
  }
  return null
}

async function downloadVideo(url, { timeoutMs, signal }) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(new Error('视频下载超时')), timeoutMs)
  const combined = signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal
  try {
    const resp = await fetch(url, { signal: combined })
    if (!resp.ok) throw new Error(`下载成片失败（HTTP ${resp.status}）`)
    const declared = Number(resp.headers.get('content-length') || 0)
    if (declared > MAX_VIDEO_BYTES) throw new Error(`成片超过 ${Math.round(MAX_VIDEO_BYTES / 1024 / 1024)}MB 上限`)
    const buffer = Buffer.from(await resp.arrayBuffer())
    if (buffer.length > MAX_VIDEO_BYTES) throw new Error(`成片超过 ${Math.round(MAX_VIDEO_BYTES / 1024 / 1024)}MB 上限`)
    if (!sniffVideoType(buffer)) throw new Error('下载结果不是可识别的 MP4/WebM 视频')
    return buffer
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 提交 xAI 视频生成并轮询到成片。返回 bytes 与元数据，不把临时 URL 当长期存储。
 * hooks.pollIntervalMs / timeoutMs 只供测试和宿主内部调优，不来自 HTTP payload。
 */
export async function generateXaiVideo({
  baseUrl,
  apiKey,
  payload,
  hooks = {},
}) {
  const body = normalizeVideoPayload(payload, payload && payload.model)
  const bases = defaultBases(baseUrl)
  if (!bases.length) throw new Error('视频引擎地址为空')
  if (!apiKey) throw new Error('xAI 未接入：请先完成本机 xAI 订阅登录或配置 API Key')

  const signal = hooks.signal
  const timeoutMs = Math.max(1000, Number(hooks.timeoutMs) || DEFAULT_TIMEOUT_MS)
  const pollMs = Math.max(1, Number(hooks.pollIntervalMs) || DEFAULT_POLL_MS)
  const deadline = Date.now() + timeoutMs
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${apiKey}`,
  }
  const authHeaders = { authorization: `Bearer ${apiKey}` }

  let base = ''
  let started = null
  let lastStartError = null
  for (const candidate of bases) {
    if (signal && signal.aborted) throw abortError(signal)
    const remaining = Math.max(1000, deadline - Date.now())
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(new Error('视频提交超时')), Math.min(120000, remaining))
    const combined = signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal
    try {
      const resp = await fetch(candidate + '/videos/generations', {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: combined,
      })
      if ([404, 405].includes(resp.status) && candidate !== bases[bases.length - 1]) {
        lastStartError = new Error(`视频接口不可用（HTTP ${resp.status}）`)
        continue
      }
      const doc = await responseJson(resp)
      if (!resp.ok) {
        const msg = errorMessage(doc, `HTTP ${resp.status}`)
        throw new Error(`提交视频生成失败（HTTP ${resp.status}）: ${msg}`)
      }
      const requestId = String((doc && doc.request_id) || '').trim()
      if (!requestId) throw new Error('视频接口未返回 request_id')
      base = candidate
      started = doc
      break
    } catch (e) {
      if (signal && signal.aborted) throw abortError(signal)
      lastStartError = e
      if (e && /提交视频生成失败|未返回 request_id|响应解析失败/.test(e.message || '')) throw e
    } finally {
      clearTimeout(timer)
    }
  }
  if (!started) throw lastStartError || new Error('提交视频生成失败')

  const requestId = String(started.request_id).trim()
  let status = 'pending'
  let result = null
  let polls = 0
  let pollFailures = 0
  while (Date.now() < deadline) {
    if (signal && signal.aborted) throw abortError(signal)
    if (polls > 0) await wait(pollMs, signal)
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(new Error('视频状态查询超时')), Math.min(60000, Math.max(1000, deadline - Date.now())))
    const combined = signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal
    let doc
    try {
      const resp = await fetch(base + '/videos/' + encodeURIComponent(requestId), { headers: authHeaders, signal: combined })
      doc = await responseJson(resp)
      if (!resp.ok) throw new Error(`查询视频任务失败（HTTP ${resp.status}）: ${errorMessage(doc, `HTTP ${resp.status}`)}`)
    } catch (e) {
      if (signal && signal.aborted) throw abortError(signal)
      // 轮询抖动容错：单次查询失败（网络错 / 超时 / 5xx）不判死——xAI 那头任务仍在跑
      // 并计费，这里一失败用户只能重开一单 = 重复提交重复花钱。连续失败到上限才放弃。
      pollFailures += 1
      if (pollFailures >= MAX_POLL_FAILURES) throw e
      continue
    } finally {
      clearTimeout(timer)
    }
    pollFailures = 0
    status = String(doc && doc.status || '').toLowerCase()
    polls += 1
    if (typeof hooks.onProgress === 'function') {
      hooks.onProgress({ status: status || 'pending', requestId, polls })
    }
    if (status === 'done') {
      result = doc
      break
    }
    if (['failed', 'cancelled', 'canceled', 'expired'].includes(status)) {
      throw new Error(`视频生成${status === 'failed' ? '失败' : `已${status}`}: ${errorMessage(doc, status)}`)
    }
  }
  if (!result) throw new Error('视频生成超时')

  const url = String(result.video && result.video.url || '').trim()
  if (!url) throw new Error('视频任务完成但未返回 video.url')
  const buffer = await downloadVideo(url, { timeoutMs: Math.max(1000, deadline - Date.now()), signal })
  const { mime, ext } = sniffVideoType(buffer)
  return {
    buffer,
    mime,
    ext,
    requestId,
    model: String(result.model || body.model),
    duration: Number(result.video && result.video.duration) || body.duration,
    resolution: body.resolution,
    aspectRatio: body.aspect_ratio || 'source-image',
    durationRequested: body.duration,
    request: body,
  }
}
