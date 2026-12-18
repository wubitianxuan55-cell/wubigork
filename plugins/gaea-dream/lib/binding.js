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
    // 旧文件行可能缺 type（新版模型中心才落盘）——种子兜底在 engineRowOf 补
    ...(st.type ? { type: String(st.type) } : {}),
    ...(typeof st.enabled === 'boolean' ? { enabled: st.enabled } : {}),
    ...(Array.isArray(st.models) ? { models: st.models } : {}),
    ...(st.defaultModel ? { defaultModel: String(st.defaultModel) } : {}),
  }
}

// SEED_FALLBACK 种子兜底（engines.json 只存改动过的引擎；未改动过的种子引擎
// 文件里没有条目——如新装的 comfyui 静态目录只存在于模型中心代码里）。与
// 模型中心 lib/engines.js seeds() 对齐（绘梦只消费 地址/类型/启用/目录 面）。
const SEED_FALLBACK = {
  xai: { type: 'xai', baseUrl: 'https://api.x.ai/v1', enabled: true, label: 'xAI 云端' },
  herdsman: { type: 'herdsman', baseUrl: 'http://localhost:8080/v1', enabled: true, label: 'Herdsman 本地' },
  deepseek: { type: 'deepseek', baseUrl: 'https://api.deepseek.com', enabled: true, label: 'DeepSeek 云端' },
  glm: { type: 'glm', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', enabled: true, label: 'GLM 云端' },
  breeze: { type: 'breeze', baseUrl: 'http://127.0.0.1:8012/v1', enabled: true, label: 'Breeze-TTS 本地',
    models: [{ id: 'breeze-tts-2', kind: 'tts', name: 'Breeze-TTS-2' }] },
  'opencode-go': { type: 'opencode-go', baseUrl: 'https://opencode.ai/zen/go/v1', enabled: true, label: 'OpenCode Go 云端' },
  mimo: { type: 'mimo', baseUrl: 'https://token-plan-cn.xiaomimimo.com/v1', enabled: true, label: 'MiMo 云端' },
  strata: { type: 'strata', baseUrl: 'http://127.0.0.1:8091/v1', enabled: true, label: 'Strata 本地' },
  llama: { type: 'llama', baseUrl: 'http://127.0.0.1:8124/v1', enabled: true, label: 'Llama 本地' },
  whirl: { type: 'whirl', baseUrl: 'http://127.0.0.1:8126/v1', enabled: true, label: 'WHIRL 本地' },
  comfyui: { type: 'comfyui', baseUrl: 'http://127.0.0.1:8188', enabled: true, label: 'ComfyUI 本地', defaultModel: 'z-image-turbo',
    models: [
      { id: 'z-image-turbo', kind: 'image', name: 'Z-Image-Turbo' },
      { id: 'z-image-turbo-fast', kind: 'image', name: 'Z-Image-Turbo·快' },
      { id: 'krea2', kind: 'image', name: 'Krea2 Turbo' },
      { id: 'krea2-yumme', kind: 'image', name: 'Krea2 Yumme 写实' },
      { id: 'krea2-yumme-fast', kind: 'image', name: 'Krea2 Yumme 写实·快' },
    ] },
}

// engineRowOf 文件行叠在种子上：模型中心只持久化改动过的字段，种子的 label/
// type/静态目录补文件没存的面（此前文件行一存在就整个顶掉种子——引擎下拉里
// 「ComfyUI 本地」退化成裸 id）；地址等仍以文件行为准。两者都没有回 null。
function engineRowOf(doc, id) {
  const seed = SEED_FALLBACK[id]
  const file = engineFromDoc(doc, id)
  if (!seed && !file) return null
  const row = { ...(seed || {}), ...(file || {}), id }
  if (!row.type && seed) row.type = seed.type
  return row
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
  for (const seed of ['xai', 'herdsman', 'deepseek', 'glm', 'breeze', 'opencode-go', 'mimo', 'strata', 'llama', 'whirl', 'comfyui']) {
    if (!order.includes(seed)) order.push(seed)
  }

  const wantEngine = capDoc && capDoc.capabilities && capDoc.capabilities.image && String(capDoc.capabilities.image.engine || '')
  const wantModel = capDoc && capDoc.capabilities && capDoc.capabilities.image && String(capDoc.capabilities.image.model || '')

  if (wantEngine) {
    const row = engineRowOf(enginesDoc, wantEngine)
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
    const row = engineRowOf(enginesDoc, id)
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
  const herdsman = engineRowOf(enginesDoc, 'herdsman')
  return {
    source: 'default',
    engine: 'herdsman',
    model: 'zimage-turbo',
    models: [],
    baseUrl: (herdsman && herdsman.baseUrl) || 'http://localhost:8080/v1',
    engineRow: null,
  }
}

// listImageEngines 引擎注册表枚举（面板直选引擎消费）：启用中的引擎 + 其
// image 档模型（kind==='image'）；无 image 档的引擎不返回。种子顺序与模型中心
// 一致（兜底序同 resolveBinding，两处同步改）。
export async function listImageEngines() {
  const mc = MC_DIR()
  const enginesDoc = mc ? await readJson(join(mc, 'engines.json')) : null
  const order = (enginesDoc && Array.isArray(enginesDoc.order) ? enginesDoc.order : []).slice()
  for (const seed of ['xai', 'herdsman', 'deepseek', 'glm', 'breeze', 'opencode-go', 'mimo', 'strata', 'llama', 'whirl', 'comfyui']) {
    if (!order.includes(seed)) order.push(seed)
  }
  const out = []
  for (const id of order) {
    const row = engineRowOf(enginesDoc, id)
    if (!row || row.enabled === false || !row.baseUrl) continue
    const models = imageModelsOf(row)
    // 生图引擎面只收有 image 档的引擎（无生图能力的引擎是选了也没用的噪音）
    if (models.length === 0) continue
    out.push({
      id,
      label: row.label || id,
      type: row.type || id,
      baseUrl: row.baseUrl,
      models,
    })
  }
  return out
}

// resolveEngineById 按引擎 id 取启用行（视频等显式选引擎的消费端用）。
// 与生图绑定不同：不要求 capabilities.video，也不把未知 kind 强行当生图模型。
export async function resolveEngineById(id) {
  const engineId = String(id || '').trim()
  if (!engineId) return null
  const mc = MC_DIR()
  const enginesDoc = mc ? await readJson(join(mc, 'engines.json')) : null
  const row = engineRowOf(enginesDoc, engineId)
  if (!row || row.enabled === false || !row.baseUrl) return null
  return { id: engineId, ...row }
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
