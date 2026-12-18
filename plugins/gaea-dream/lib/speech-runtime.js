// speech-runtime.js — Gaea 配音作业：显式 xAI grok-tts、同步合成、音频与索引落盘。
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { galleryDir } from './gallery.js'
import { resolveCredential, resolveEngineById } from './binding.js'
import { generateBreezeSpeech, generateXaiSpeech } from './speech-gen.js'

function audioId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `speech-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${Math.random().toString(36).slice(2, 8)}`
}

async function readIndex(path) {
  try {
    const doc = JSON.parse(await readFile(path, 'utf8'))
    return doc && Array.isArray(doc.items) ? doc.items : []
  } catch {
    return []
  }
}

async function configuredSpeech() {
  const home = String(process.env.DSH_HOME || '').trim()
  if (!home) return {}
  try {
    const doc = JSON.parse(await readFile(join(home, 'storages', 'gaea-modelcenter', 'config.json'), 'utf8'))
    return doc && doc.capabilities && doc.capabilities.tts && typeof doc.capabilities.tts === 'object'
      ? doc.capabilities.tts : {}
  } catch {
    return {}
  }
}

export async function synthesizeSpeech(ctx, payload = {}, hooks = {}) {
  let engineId = String(payload.engine || '').trim()
  let boundModel = ''
  if (!engineId || engineId === 'auto') {
    const cap = await configuredSpeech()
    engineId = String(cap.engine || 'breeze').trim()
    boundModel = String(cap.model || '').trim()
  }
  const row = await resolveEngineById(engineId)
  if (!row) throw new Error(`配音引擎 ${engineId} 未启用或不存在`)
  const type = String(row.type || '')
  if (!['xai', 'breeze'].includes(type)) throw new Error(`配音当前只接入 xAI 与本地 Breeze，收到 ${type || engineId}`)
  const model = String(payload.model || boundModel || (type === 'xai' ? 'grok-tts' : 'breeze-tts-2')).trim()
  const allowedModel = type === 'xai' ? 'grok-tts' : 'breeze-tts-2'
  if (model !== allowedModel) throw new Error(`${engineId} 配音模型应为 ${allowedModel}，收到 ${model}`)
  const available = Array.isArray(row.models) ? row.models.map((m) => String(m && m.id || '')) : []
  if (available.length && !available.includes(model)) throw new Error(`${engineId} 引擎目录里没有 ${model}`)
  let out
  if (type === 'xai') {
    const apiKey = await resolveCredential(ctx, engineId)
    out = await generateXaiSpeech({ baseUrl: row.baseUrl, apiKey, payload: { ...payload, model }, signal: hooks.signal })
  } else {
    out = await generateBreezeSpeech({ baseUrl: row.baseUrl, payload, signal: hooks.signal })
  }
  if (typeof hooks.onProgress === 'function') hooks.onProgress({ phase: 'saving', bytes: out.buffer.length })
  const root = galleryDir()
  if (!root) throw new Error('DSH_HOME 未设置，配音无落盘目录')
  const dir = join(root, 'audio')
  const id = audioId()
  const file = `audio/${id}.${out.ext}`
  await mkdir(dir, { recursive: true })
  const target = join(root, file)
  const tmp = target + '.' + process.pid + '.tmp'
  await writeFile(tmp, out.buffer)
  await rename(tmp, target)
  const item = {
    id, file, mime: out.mime, bytes: out.buffer.length,
    engine: engineId, model, voiceId: out.meta.voiceId, language: out.meta.language,
    text: out.request.text || out.request.input, speed: out.meta.speed,
    format: out.meta.format, ...(out.meta.instructions ? { instructions: out.meta.instructions } : {}),
    createdAt: new Date().toISOString(),
  }
  const indexPath = join(root, 'speech.json')
  const items = await readIndex(indexPath)
  items.unshift(item)
  const indexTmp = indexPath + '.' + process.pid + '.tmp'
  await writeFile(indexTmp, JSON.stringify({ version: 1, items }, null, 2), 'utf8')
  await rename(indexTmp, indexPath)
  return item
}
