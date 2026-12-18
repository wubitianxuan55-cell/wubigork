// video-runtime.js — Gaea 绘梦视频作业：显式 xAI 引擎解析、异步作业态、成片落盘。
//
// 与生图的单槽 job 分开：视频生成动辄数分钟，不应堵住绘梦图片工作台。
// 视频产物落 $DSH_HOME/storages/gaea-dream/videos/，索引 videos.json；
// 当前接口只做显式 engine=xai 的视频生成，不改模型中心既有 image 能力绑定。
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { galleryDir } from './gallery.js'
import { resolveCredential, resolveEngineById } from './binding.js'
import { generateXaiVideo, normalizeVideoPayload } from './video-gen.js'

const EMPTY_JOB = () => ({
  id: '', active: false, status: 'idle', requestId: '', engine: '', model: '',
  prompt: '', duration: 0, aspectRatio: '', resolution: '', startedAt: 0, finishedAt: 0,
  polls: 0, file: '', mime: '', bytes: 0, error: '',
})

let videoJob = EMPTY_JOB()

function view(job = videoJob) {
  return { ...job }
}

function newId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `video-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${Math.random().toString(36).slice(2, 8)}`
}

async function readIndex(path) {
  try {
    const doc = JSON.parse(await readFile(path, 'utf8'))
    return doc && Array.isArray(doc.items) ? doc.items : []
  } catch {
    return []
  }
}

async function saveVideoAsset(buffer, meta) {
  const root = galleryDir()
  if (!root) throw new Error('DSH_HOME 未设置，视频生成无落盘目录')
  const dir = join(root, 'videos')
  const indexPath = join(root, 'videos.json')
  const id = newId()
  const file = `videos/${id}.${meta.ext}`
  await mkdir(dir, { recursive: true })
  const target = join(root, file)
  const tmp = target + '.' + process.pid + '.tmp'
  await writeFile(tmp, buffer)
  await rename(tmp, target)
  const items = await readIndex(indexPath)
  const item = {
    id, file, mime: meta.mime, bytes: buffer.length,
    prompt: meta.prompt, engine: 'xai', model: meta.model,
    duration: meta.duration, resolution: meta.resolution, aspectRatio: meta.aspectRatio,
    requestId: meta.requestId, createdAt: new Date().toISOString(),
    source: 'grok-imagine-video', params: {
      duration: meta.durationRequested,
      aspectRatio: meta.aspectRatio,
      resolution: meta.resolution,
      generateAudio: meta.request && meta.request.generate_audio === true,
      imageToVideo: !!(meta.request && meta.request.image),
    },
  }
  items.unshift(item)
  const out = JSON.stringify({ version: 1, items }, null, 2)
  const indexTmp = indexPath + '.' + process.pid + '.tmp'
  await writeFile(indexTmp, out, 'utf8')
  await rename(indexTmp, indexPath)
  return item
}

function assertStartable() {
  if (videoJob.active) throw new Error('已有视频生成任务在进行中，请等待当前任务结束')
}

async function execute(ctx, payload, local, hooks) {
  try {
    const engineId = String(payload.engine || 'xai').trim()
    const row = await resolveEngineById(engineId)
    if (!row) throw new Error(`视频引擎 ${engineId} 未启用或不存在`)
    if (String(row.type || '') !== 'xai') throw new Error(`视频生成当前只接入 xAI 订阅引擎；${engineId} 的类型是 ${row.type || '未知'}`)
    const available = Array.isArray(row.models) ? row.models.map((m) => String(m && m.id || '')) : []
    const model = String(payload.model || videoJob.model || '').trim() || 'grok-imagine-video-1.5'
    const normalized = normalizeVideoPayload({ ...payload, model }, model)
    if (available.length && !available.includes(model)) throw new Error(`xAI 引擎目录里没有视频模型 ${model}`)
    Object.assign(local, {
      status: 'submitting', engine: engineId, model,
      prompt: normalized.prompt, duration: normalized.duration,
      aspectRatio: normalized.aspect_ratio || 'source-image', resolution: normalized.resolution,
    })
    const apiKey = await resolveCredential(ctx, engineId)
    const out = await generateXaiVideo({
      baseUrl: row.baseUrl,
      apiKey,
      payload: { ...payload, model },
      hooks: {
        ...hooks,
        onProgress: (p) => {
          Object.assign(local, { status: p.status || 'pending', requestId: p.requestId || local.requestId, polls: p.polls || local.polls })
          if (typeof hooks.onProgress === 'function') hooks.onProgress(view(local))
        },
      },
    })
    Object.assign(local, { requestId: out.requestId, status: 'saving', polls: Math.max(local.polls, 1) })
    const asset = await saveVideoAsset(out.buffer, {
      ...out, prompt: normalized.prompt, requestId: out.requestId,
    })
    Object.assign(local, {
      status: 'done', requestId: out.requestId, file: asset.file, mime: asset.mime,
      bytes: asset.bytes, duration: asset.duration, resolution: asset.resolution,
      aspectRatio: asset.aspectRatio, finishedAt: Date.now(),
    })
    return asset
  } catch (e) {
    local.status = 'failed'
    local.error = String((e && e.message) || e)
    local.finishedAt = Date.now()
    throw e
  } finally {
    local.active = false
  }
}

/** 非阻塞开单：立即回作业快照，后台继续提交/轮询/下载。 */
export function startVideoGeneration(ctx, payload = {}, hooks = {}) {
  assertStartable()
  const prompt = String(payload.prompt || '').trim()
  if (!prompt) throw new Error('视频提示词不能为空')
  const id = newId()
  const local = {
    ...EMPTY_JOB(), id, active: true, status: 'queued', prompt,
    engine: String(payload.engine || 'xai'), model: String(payload.model || 'grok-imagine-video-1.5'),
    duration: Number(payload.duration) || 8,
    aspectRatio: String(payload.aspectRatio || payload.aspect_ratio || '16:9'),
    resolution: String(payload.resolution || '1080p').toLowerCase(),
    startedAt: Date.now(),
  }
  videoJob = local
  void execute(ctx, payload, local, hooks).catch(() => {})
  return view(local)
}

/** 测试/脚本可等待版本：仍通过同一单槽作业，返回最终快照。 */
export async function runVideoGeneration(ctx, payload = {}, hooks = {}) {
  const started = startVideoGeneration(ctx, payload, hooks)
  const deadline = Date.now() + Math.max(5000, Number(hooks.timeoutMs) || 15 * 60 * 1000) + 30000
  while (videoJob.id === started.id && videoJob.active) {
    if (Date.now() > deadline) throw new Error('等待视频作业结束超时')
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  const done = view(videoJob)
  if (done.status !== 'done') throw new Error(done.error || '视频生成失败')
  return done
}

export function videoJobView() {
  return view()
}
