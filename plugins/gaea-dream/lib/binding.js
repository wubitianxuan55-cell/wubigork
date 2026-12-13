// binding.js — 绘梦的生图引擎解析：模型中心消费端。
//
// 与 portraitgen（Go 旁车）同口径：能力绑定读模型中心共享文件
//   $DSH_HOME/storages/gaea-modelcenter/config.json  → capabilities.image {engine, model}
//   $DSH_HOME/storages/gaea-modelcenter/engines.json → 引擎地址/模型目录
// 未绑定时兜底首个启用且带生图模型的引擎；全空再退默认 herdsman/zimage-turbo
// （portraitgen 同款默认）。Key 兜底链（不落盘、不回显明文）：
//   GAEA_MC_KEY_<引擎>（模型中心 Key 缝，ctx.credentials）
//   → XAI_OAUTH_TOKEN（dsh-xai-oauth 订阅注入，仅 xai）
//   → xai-oauth.json access_token（插件 token 文件，仅 xai）
//   → GAEA_DREAM_API_KEY env。
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const MC_DIR = () => {
  const home = (process.env.DSH_HOME || '').trim()
  return home ? join(home, 'storages', 'gaea-modelcenter') : null
}

function keyRefFor(engineId) {
  return 'GAEA_MC_KEY_' + String(engineId).toUpperCase().replace(/-/g, '_')
}

async function credGet(ctx, ref) {
  const credentials = ctx && ctx.get ? ctx.get('credentials') : null
  if (!credentials || typeof credentials.resolve !== 'function') return ''
  try {
    const resolved = await credentials.resolve(ref)
    return (resolved && resolved.value) || ''
  } catch {
    return ''
  }
}

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

// engineFromDoc 从 engines.json 还原引擎行（文件只存可变面；种子在模型中心
// lib/engines.js——这里只需要地址/目录/启用面，缺省种子值就地补）。
function engineFromDoc(doc, id) {
  const st = doc && doc.engines && doc.engines[id]
  if (!st || typeof st !== 'object') return null
  return {
    id,
    ...(st.baseUrl ? { baseUrl: String(st.baseUrl) } : {}),
    ...(typeof st.enabled === 'boolean' ? { enabled: st.enabled } : {}),
    ...(Array.isArray(st.models) ? { models: st.models } : {}),
    ...(st.defaultModel ? { defaultModel: String(st.defaultModel) } : {}),
  }
}

// imageModelsOf 引擎行里的生图模型清单（kind 字段由模型中心目录刷新时落盘）。
function imageModelsOf(engine) {
  return (engine.models || []).filter((m) => m && m.kind === 'image').map((m) => ({ id: m.id, label: m.name || m.id }))
}

// resolveBinding 返回 {engine, engineRow, model, models, baseUrl, source}。
// source: 'capability'（模型中心绑定）| 'fallback-engine'（首个启用带生图模型）| 'default'（herdsman 种子）。
export async function resolveBinding(ctx) {
  const mc = MC_DIR()
  const capDoc = mc ? await readJson(join(mc, 'config.json')) : null
  const enginesDoc = mc ? await readJson(join(mc, 'engines.json')) : null
  const order = (enginesDoc && Array.isArray(enginesDoc.order) ? enginesDoc.order : []).slice()
  for (const seed of ['xai', 'herdsman', 'deepseek', 'glm', 'breeze', 'opencode-go', 'mimo', 'strata', 'llama', 'whirl']) {
    if (!order.includes(seed)) order.push(seed)
  }

  const wantEngine = capDoc && capDoc.capabilities && capDoc.capabilities.image && String(capDoc.capabilities.image.engine || '')
  const wantModel = capDoc && capDoc.capabilities && capDoc.capabilities.image && String(capDoc.capabilities.image.model || '')

  if (wantEngine) {
    const row = engineFromDoc(enginesDoc, wantEngine)
    if (row && row.enabled !== false && row.baseUrl) {
      return {
        source: 'capability',
        engine: wantEngine,
        model: wantModel || row.defaultModel || imageModelsOf(row)[0]?.id || '',
        models: imageModelsOf(row),
        baseUrl: row.baseUrl,
        engineRow: row,
      }
    }
  }

  // 兜底：按序首个启用且目录里有生图模型的引擎
  for (const id of order) {
    const row = engineFromDoc(enginesDoc, id)
    if (!row || row.enabled === false || !row.baseUrl) continue
    const models = imageModelsOf(row)
    if (models.length === 0) continue
    return {
      source: 'fallback-engine',
      engine: id,
      model: wantModel && models.some((m) => m.id === wantModel) ? wantModel : row.defaultModel && models.some((m) => m.id === row.defaultModel) ? row.defaultModel : models[0].id,
      models,
      baseUrl: row.baseUrl,
      engineRow: row,
    }
  }

  // 全空：portraitgen 同款默认（herdsman 种子地址 + zimage-turbo）
  const herdsman = engineFromDoc(enginesDoc, 'herdsman')
  return {
    source: 'default',
    engine: 'herdsman',
    model: 'zimage-turbo',
    models: [],
    baseUrl: (herdsman && herdsman.baseUrl) || 'http://localhost:8080/v1',
    engineRow: null,
  }
}

// resolveCredential 引擎取 Key（绘梦消费链，永不回显明文给面板）。
// xai 订阅 token 以插件文件为第一源（$DSH_HOME/xai-oauth.json credential.access
// ——dsh-xai-oauth 巡检续期直写，永远最新；凭据缝注入值实测可能滞留旧 token）。
export async function resolveCredential(ctx, engineId) {
  if (engineId === 'xai') {
    const home = (process.env.DSH_HOME || '').trim()
    if (home) {
      try {
        const doc = JSON.parse(await readFile(join(home, 'xai-oauth.json'), 'utf8'))
        const token = doc && doc.credential && doc.credential.access
        if (typeof token === 'string' && token) return token
      } catch { /* 未登录或文件不可读：走缝 */ }
    }
    const sub = await credGet(ctx, 'XAI_OAUTH_TOKEN')
    if (sub) return sub
    const envSub = String(process.env.XAI_OAUTH_TOKEN || '').trim()
    if (envSub) return envSub
  }
  const manual = await credGet(ctx, keyRefFor(engineId))
  if (manual) return manual
  return String(process.env.GAEA_DREAM_API_KEY || '').trim()
}
