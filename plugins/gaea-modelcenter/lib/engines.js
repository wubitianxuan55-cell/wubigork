// engines.js — 模型中心引擎注册表（宿主内，node 重写自 V4 internal/modelengine
// 的面板所需子集；V4 源：engine.go 种子 / engine_models.go 分类与 glmPing /
// engine_connect.go 测试口径 / engine_state.json 存储布局思想）。
//
// 口径：
//   - 引擎种子与 V4 预置一致（xai/herdsman/deepseek/glm/breeze/opencode-go/mimo/strata/
//     llama/qwenox/whirl/comfyui + custom-*；清单以 SEED_ORDER 为准，别处不再数数）；
//     engines.json 只存可变面（地址/启停/默认模型/目录/状态），种子在代码里。
//   - Key 恒不进 engines.json（V4 红线）；宿主内存取用经 keys.js
//     （ctx.credentials 引用半边），此处只收 apiKeyFor(id) 回调。
//   - GLM 无 /models：探活走 glmPing 最小 chat，目录用 assets/glm_catalog.json
//     静态清单（V4 内嵌目录随包迁入）。
//   - 分类关键词表逐条自 V4 ClassifyModelKind 迁移（llm/tts/stt/ocr/rerank/
//     embedding/image）。
//   - 本地引擎 TCP 探活与目录刷新；未装时如实显示 down。进程托管与跨引擎内存互斥卫
//     不在本文件——各引擎一份 *-proc.js（whirl / comfyui / breeze / llama / qwenox），生命周期
//     核与互斥卫在 lib/engine-proc.js；哪些引擎有托管以 index.js dispatch 的 *Start 端点为准。
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import net from 'node:net'

import { ENGINE_IDS, localEngineSeeds } from './embed-proc.js'

export const GLM_BASE_STD = 'https://open.bigmodel.cn/api/paas/v4'
export const GLM_BASE_CODING = 'https://open.bigmodel.cn/api/coding/paas/v4'

const HTTP_TIMEOUT_MS = 15000

// ── 种子（V4 NewManager 预置） ─────────────────────────────────────

export const SEED_ORDER = ['xai', 'herdsman', 'deepseek', 'glm', 'breeze', 'opencode-go', 'mimo', 'strata', 'llama', 'qwenox', 'whirl', 'comfyui', ENGINE_IDS.embed, ENGINE_IDS.rerank]

function seeds() {
  const list = [
    { id: 'xai', name: 'xAI (Grok)', type: 'xai', label: 'xAI 云端', icon: 'cloud', baseUrl: 'https://api.x.ai/v1', enabled: true, defaultModel: 'grok-4.20' },
    { id: 'herdsman', name: 'Herdsman', type: 'herdsman', label: 'Herdsman 本地', icon: 'rocket', isLocal: true, baseUrl: 'http://localhost:8080/v1', enabled: true, defaultModel: '' },
    { id: 'deepseek', name: 'DeepSeek', type: 'deepseek', label: 'DeepSeek 云端', icon: 'key', baseUrl: 'https://api.deepseek.com', enabled: true, defaultModel: 'deepseek-v4-pro' },
    { id: 'glm', name: 'GLM (智谱)', type: 'glm', label: 'GLM 云端', icon: 'key', baseUrl: GLM_BASE_STD, enabled: true, defaultModel: 'glm-5.3' },
    {
      id: 'breeze', name: 'Breeze-TTS-2 (本地)', type: 'breeze', label: 'Breeze-TTS 本地', icon: 'rocket', isLocal: true,
      // OpenAI 兼容 /v1/audio/speech 但无 /v1/models，探活走 /health；模型名
      // 服务端忽略，恒 breeze-tts-2（V4 breeze 引擎注释口径）。
      baseUrl: 'http://127.0.0.1:8012/v1', enabled: true, defaultModel: 'breeze-tts-2',
      models: [{ id: 'breeze-tts-2', kind: 'tts', name: 'Breeze-TTS-2' }],
    },
    { id: 'opencode-go', name: 'OpenCode Go (云端)', type: 'opencode-go', label: 'OpenCode Go 云端', icon: 'global', baseUrl: 'https://opencode.ai/zen/go/v1', enabled: true, defaultModel: 'deepseek-v4-pro' },
    // V4 agent 侧 provider（config.go Providers）收编：小米 MiMo Token Plan CN
    { id: 'mimo', name: 'Xiaomi MiMo', type: 'mimo', label: 'MiMo 云端', icon: 'key', baseUrl: 'https://token-plan-cn.xiaomimimo.com/v1', enabled: true, defaultModel: 'mimo-v2.5-pro' },
    // strata/llama/whirl：本地推理引擎（本机未装如实 down）；默认模型随刷新
    // /models 后取首个（V4 TestConnection 同口径）。
    { id: 'strata', name: 'Strata', type: 'strata', label: 'Strata 本地', icon: 'desktop', isLocal: true, baseUrl: 'http://127.0.0.1:8091/v1', enabled: true, defaultModel: '' },
    { id: 'llama', name: 'Llama', type: 'llama', label: 'Llama 本地', icon: 'desktop', isLocal: true, baseUrl: 'http://127.0.0.1:8124/v1', enabled: true, defaultModel: 'qwen35' },
    { id: 'whirl', name: 'WHIRL', type: 'whirl', label: 'WHIRL 本地', icon: 'desktop', isLocal: true, baseUrl: 'http://127.0.0.1:8126/v1', enabled: true, defaultModel: '' },
    // Qwenox：Strix Halo ROCm/HIP 推理引擎（Laika/Qwenox fork，AGPL-3.0），Windows
    // 原生吃 GGUF。进程托管 lib/qwenox-proc.js（bash start_win.sh，双端口 8730/8731）；
    // 与 llama/WHIRL 互斥（35B 级两份同驻顶满物理内存，两侧启动卫对称拦）。
    { id: 'qwenox', name: 'Qwenox', type: 'qwenox', label: 'Qwenox 本地', icon: 'desktop', isLocal: true, baseUrl: 'http://127.0.0.1:8731/v1', enabled: true, defaultModel: 'qwen4-heretic' },
    // comfyui：V4 绘梦 ComfyUI 后端收编（C:\AI\ComfyUI standalone ROCm 安装，
    // 进程托管 lib/comfyui-proc.js）。无 OpenAI /models——静态目录 = 本机
    // 扩散模型工作流档（V4 comfyQwenProfiles 两族 + 2026-12-15 选型新增
    // krea2-yumme；探活走 /system_stats）。
    { id: 'comfyui', name: 'ComfyUI', type: 'comfyui', label: 'ComfyUI 本地', icon: 'desktop', isLocal: true, baseUrl: 'http://127.0.0.1:8188', enabled: true, defaultModel: 'z-image-turbo',
      // 静态目录与下方 comfyCatalogModels 同一份（此前两处内嵌同表，改一处漏一
      // 处——2026-12-19 审计合流）。
      models: comfyCatalogModels() },
  ]
  // 向量 / 精排：模型中心自持的本地引擎（lib/embed-proc.js 托管：按需拉起、空闲自停）。模型 id、端口
  // 与别名从 embed-proc.js 取，能力绑定（embed / rerank）缺省指向这两行（index.js migrateLocalBindings）。
  const local = localEngineSeeds()
  list.push(
    { id: ENGINE_IDS.embed, name: '本地向量引擎', type: 'embedding', label: '向量引擎 本地', icon: 'desktop', isLocal: true, managed: true, enabled: true, ...local[ENGINE_IDS.embed] },
    { id: ENGINE_IDS.rerank, name: '本地精排引擎', type: 'rerank', label: '精排引擎 本地', icon: 'desktop', isLocal: true, managed: true, enabled: true, ...local[ENGINE_IDS.rerank] },
  )
  return list
}

// ── 分类（V4 ClassifyModelKind 关键词表逐条迁移） ─────────────────

export function classifyModelKind(engineType, modelID) {
  const l = String(modelID).toLowerCase()
  if (engineType === 'breeze' ||
    l.includes('tts') || l.includes('voice') ||
    l.includes('edge') || l.includes('speech') ||
    l.includes('voxcpm')) return 'tts'
  if (l.includes('sherpa') || l.includes('whisper') ||
    l.includes('zipformer') || l.includes('asr') ||
    l.includes('funasr')) return 'stt'
  if (l.includes('paddleocr') || l.includes('ocr') || l.includes('mineru')) return 'ocr'
  if (l.includes('rerank')) return 'rerank'
  if (l.includes('embedding') || l.includes('bge-m3') || l.includes('bge')) return 'embedding'
  // GLM 官方静态目录优先判型：glm-image 系为生图，其余 glm-* 为对话/视觉
  //（通用 turbo 关键词曾把 glm-5-turbo 误判生图，V4 v4.10.0 回归口径）。
  if (engineType === 'glm' && l.startsWith('glm-')) {
    if (l.startsWith('glm-image')) return 'image'
    return 'llm'
  }
  if (l.includes('image') || l.includes('zimage') ||
    l.includes('flux') || l.includes('cogview') ||
    l.includes('turbo') ||
    l.includes('sd') || l.includes('dalle') || l.includes('krea')) return 'image'
  return 'llm'
}

// ── GLM 静态目录（assets/glm_catalog.json，V4 内嵌目录随包迁入） ───

// comfyCatalogModels ComfyUI 静态工作流档目录（V4 comfyQwenProfiles 两族
// + 2026-12-15 选型新增 krea2-yumme；本机 models/diffusion_models 实盘就位）。
function comfyCatalogModels() {
  return [
    { id: 'z-image-turbo', kind: 'image', name: 'Z-Image-Turbo' },
    { id: 'z-image-turbo-fast', kind: 'image', name: 'Z-Image-Turbo·快' },
    { id: 'krea2', kind: 'image', name: 'Krea2 Turbo' },
    { id: 'krea2-yumme', kind: 'image', name: 'Krea2 Yumme 写实' },
    { id: 'krea2-yumme-fast', kind: 'image', name: 'Krea2 Yumme 写实·快' },
  ]
}

let glmCatalogCache = null
function glmCatalogModels() {
  if (glmCatalogCache) return glmCatalogCache
  try {
    const url = fileURLToPath(new URL('../assets/glm_catalog.json', import.meta.url))
    const doc = JSON.parse(readFileSync(url, 'utf8'))
    glmCatalogCache = (doc.models || []).map((m) => {
      const id = String(m.id || '')
      const kind = id.startsWith('glm-image') ? 'image' : 'llm'
      return {
        id, kind, name: id,
        ...(m.context_length ? { contextLength: m.context_length } : {}),
        ...(m.max_output ? { maxOutput: m.max_output } : {}),
        ...(Array.isArray(m.caps) ? { caps: m.caps } : {}),
        ...(m.points_in !== undefined ? { pointsIn: m.points_in } : {}),
        ...(m.points_out !== undefined ? { pointsOut: m.points_out } : {}),
      }
    })
  } catch {
    glmCatalogCache = []
  }
  return glmCatalogCache
}

// ── 引擎存储 ─────────────────────────────────────────────────────

export function nowStamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function validBaseUrl(u) {
  return /^https?:\/\//.test(String(u || '').trim())
}

export function createEngineStore(dir) {
  const state = new Map()
  const order = [...SEED_ORDER]
  for (const s of seeds()) state.set(s.id, { ...s, models: s.models ? [...s.models] : [], status: { connected: false, modelCount: 0 } })
  let loaded = false

  // 写盘串行化：并发保存（测试连接回填目录 + 面板改地址 + 绘梦切引擎写能力）
  // 此前各自写同一个 tmp 再 rename，交错时会 ENOENT 或写出半截文件；坏文件在
  // 下次启动被当「不存在」静默重置成种子、再被下一次保存盖掉——自定义引擎、
  // 目录、能力绑定无声丢失。链上前一个失败不拖累后一个。
  let saveChain = Promise.resolve()
  const save = () => {
    const run = async () => {
      const engines = {}
      for (const id of order) {
        const e = state.get(id)
        if (!e) continue
        engines[id] = {
          ...(e.baseUrl !== undefined ? { baseUrl: e.baseUrl } : {}),
          ...(e.type ? { type: e.type } : {}), // 落盘类型（绘梦等直读文件消费方需要）
          enabled: e.enabled,
          ...(e.defaultModel ? { defaultModel: e.defaultModel } : {}),
          ...(e.models && e.models.length ? { models: e.models } : {}),
          ...(e.status && (e.status.lastChecked || e.status.connected) ? { status: e.status } : {}),
          ...(e.userPriceIn !== undefined ? { userPriceIn: e.userPriceIn } : {}),
          ...(e.userPriceOut !== undefined ? { userPriceOut: e.userPriceOut } : {}),
        }
      }
      await mkdir(dir, { recursive: true })
      const payload = JSON.stringify({ version: 1, order, engines }, null, 1)
      const tmp = join(dir, `engines.json.${process.pid}.tmp`)
      await writeFile(tmp, payload, 'utf8')
      await rename(tmp, join(dir, 'engines.json'))
    }
    const next = saveChain.then(run, run)
    saveChain = next.catch(() => {})
    return next
  }

  const load = async () => {
    if (loaded) return
    loaded = true
    let raw
    try {
      raw = await readFile(join(dir, 'engines.json'), 'utf8')
    } catch {
      return // 首次启动：沿用种子
    }
    let doc
    try {
      doc = JSON.parse(raw)
    } catch {
      // 坏文件：改名留底，不当作「不存在」——否则下一次保存就把它盖掉，
      // 自定义引擎/目录/状态无声丢失，且无从追查。
      const keep = join(dir, `engines.json.corrupt-${nowStamp().replace(/[^0-9]/g, '')}`)
      try {
        rename(join(dir, 'engines.json'), keep)
        console.warn(`[gaea-modelcenter] engines.json 解析失败，已改名留底：${keep}`)
      } catch { /* 留底失败也只能沿用种子 */ }
      return
    }
    if (Array.isArray(doc.order)) {
      for (const id of doc.order) {
        if (!order.includes(id) && id.startsWith('custom-')) order.push(id)
      }
    }
    for (const [id, st] of Object.entries(doc.engines || {})) {
      const e = state.get(id)
      if (!e) {
        // custom- 前缀条目重启重建（与 V4 同防线：类型必须 custom、地址合法或空）
        if (id.startsWith('custom-') && st.type === 'custom' && (st.baseUrl === '' || validBaseUrl(st.baseUrl))) {
          state.set(id, {
            id, name: 'custom', type: 'custom', label: st.label || '自定义',
            baseUrl: st.baseUrl || '', enabled: !!st.enabled, defaultModel: '',
            models: Array.isArray(st.models) ? st.models : [], status: { connected: false, modelCount: 0 },
          })
        } else {
          continue
        }
      }
      const cur = state.get(id)
      if (st.baseUrl !== undefined && st.baseUrl !== '' && validBaseUrl(st.baseUrl)) cur.baseUrl = st.baseUrl
      if (typeof st.enabled === 'boolean') cur.enabled = st.enabled
      if (st.defaultModel) cur.defaultModel = st.defaultModel
      if (Array.isArray(st.models)) cur.models = st.models
      if (st.status && st.status.lastChecked) cur.status = st.status
      if (st.userPriceIn !== undefined) cur.userPriceIn = st.userPriceIn
      if (st.userPriceOut !== undefined) cur.userPriceOut = st.userPriceOut
    }
    // 按需托管的向量 / 精排两行：地址（端口）、默认模型与目录由代码定（embed-proc.js），不随盘上旧值
    // 走——换模型后盘上留的旧模型 id 会让能力绑定与旁车对不上号。
    for (const [id, seed] of Object.entries(localEngineSeeds())) {
      const cur = state.get(id)
      if (!cur) continue
      cur.baseUrl = seed.baseUrl
      cur.defaultModel = seed.defaultModel
      cur.models = seed.models.map((m) => ({ ...m }))
    }
  }

  const publicList = () => order.map((id) => {
    const e = state.get(id)
    return e && {
      id: e.id, name: e.name, type: e.type, label: e.label, icon: e.icon,
      isLocal: !!e.isLocal, managed: !!e.managed, baseUrl: e.baseUrl, enabled: e.enabled,
      defaultModel: e.defaultModel, models: e.models || [], status: e.status || { connected: false, modelCount: 0 },
      userPriceIn: e.userPriceIn, userPriceOut: e.userPriceOut,
    }
  }).filter(Boolean)

  const get = (id) => state.get(id)

  return {
    load,
    list: publicList,
    get,
    async savePatch(patch) {
      const e = state.get(patch.id)
      if (!e) throw new Error(`引擎 ${patch.id} 不存在`)
      if (patch.baseUrl !== undefined && patch.baseUrl !== '') {
        const u = String(patch.baseUrl).trim()
        if (!validBaseUrl(u)) throw new Error('引擎地址无效：必须以 http:// 或 https:// 开头')
        e.baseUrl = u
      }
      if (typeof patch.enabled === 'boolean') e.enabled = patch.enabled
      if (patch.defaultModel !== undefined && patch.defaultModel !== '') e.defaultModel = patch.defaultModel
      if (patch.label !== undefined && patch.label !== '') e.label = patch.label
      await save()
    },
    // 把当前注册表整体落盘（种子新增行后需要：Go 旁车读 engines.json 找引擎行，等不到下一次保存）
    flush: save,
    async setModels(id, models) {
      const e = state.get(id)
      if (!e) throw new Error(`引擎 ${id} 不存在`)
      e.models = Array.isArray(models) ? models : []
      // 目录整体替换后修复悬空默认（V4 repairDanglingDefaultLocked 口径）
      if (e.defaultModel && !e.models.some((m) => m.id === e.defaultModel)) {
        e.defaultModel = e.models.length ? e.models[0].id : ''
      }
      await save()
    },
    async setStatus(id, status) {
      const e = state.get(id)
      if (!e) return
      e.status = status
      await save()
    },
    async addCustom({ name, baseUrl, label }) {
      const n = String(name || '').trim()
      if (!n) throw new Error('引擎名称不能为空')
      const u = String(baseUrl || '').trim()
      if (!validBaseUrl(u)) throw new Error('引擎地址无效：必须以 http:// 或 https:// 开头')
      const slug = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'engine'
      let id = `custom-${slug}`
      let i = 2
      while (state.has(id)) id = `custom-${slug}-${i++}`
      state.set(id, { id, name: 'custom', type: 'custom', label: n, baseUrl: u, enabled: true, defaultModel: '', models: [], status: { connected: false, modelCount: 0 } })
      order.push(id)
      await save()
      return id
    },
    async removeCustom(id) {
      const e = state.get(id)
      if (!e || e.type !== 'custom') throw new Error(`自定义引擎 ${id} 不存在`)
      state.delete(id)
      const i = order.indexOf(id)
      if (i >= 0) order.splice(i, 1)
      await save()
    },
  }
}

// ── 探测（fetchModels / test / glmPing / localProbe） ──────────────

// maxChars 响应体读取上限。默认 8KB 只够放错误体；目录类响应（/models 几百个
// 模型）此前也被截到 8KB 再解析——JSON 截断解析失败，引擎「连通但 0 模型」，
// 还把已存的目录清空。
const BODY_MAX = {
  error: 8192,
  catalog: 4 * 1024 * 1024,
}

async function fetchJSON(url, { method = 'GET', key = '', body = null, timeoutMs = HTTP_TIMEOUT_MS, maxChars = BODY_MAX.error } = {}) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const headers = { 'content-type': 'application/json' }
    if (key) headers.authorization = `Bearer ${key}`
    const resp = await fetch(url, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}), signal: ctl.signal })
    const text = await resp.text()
    return { status: resp.status, text: text.slice(0, maxChars) }
  } finally {
    clearTimeout(timer)
  }
}

// fetchModels 拉 /models 并分类（OpenAI 兼容形态 {data:[{id,owned_by}]}）。
// 解析失败按失败处理（此前回空目录：测试回「连通 0 模型」并把已存目录清空）。
export async function fetchModels(engine, apiKey) {
  const base = String(engine.baseUrl || '').replace(/\/+$/, '')
  let resp
  try {
    resp = await fetchJSON(base + '/models', { key: apiKey || '', maxChars: BODY_MAX.catalog })
  } catch (e) {
    throw new Error(`请求失败: ${String((e && e.message) || e)}`)
  }
  if (resp.status !== 200) {
    throw new Error(`HTTP ${resp.status}`)
  }
  let doc
  try {
    doc = JSON.parse(resp.text)
  } catch {
    throw new Error('目录响应不是 JSON（地址可能不是 OpenAI 兼容的 /v1 根）——已存的模型目录保持不变')
  }
  if (!resp.text.trim()) {
    throw new Error('目录响应为空——已存的模型目录保持不变')
  }
  const rows = Array.isArray(doc && doc.data) ? doc.data : []
  const models = rows.filter((d) => d && typeof d.id === 'string').map((d) => ({
    id: d.id,
    kind: classifyModelKind(engine.type, d.id),
    ...(d.owned_by ? { ownedBy: d.owned_by } : {}),
  }))
  if (engine.type === 'xai') {
    // V4 app.go EnsureModel("xai","grok-tts") 口径：xAI 内置语音模型不返回在
    // /v1/models 列表（/v1/tts 专用），始终补进目录。
    if (!models.some((m) => m.id === 'grok-tts')) {
      models.push({ id: 'grok-tts', kind: 'tts', name: 'grok-tts', ownedBy: 'xai' })
    }
  }
  return models
}

// glmPing 智谱探活：最小 chat 校验 Key（无 /models；V4 同载荷）。
async function glmPing(engine, apiKey) {
  if (!apiKey) throw new Error('GLM API Key 未配置，请在模型中心 GLM 卡片保存 Key（open.bigmodel.cn 获取）')
  const base = String(engine.baseUrl || '').replace(/\/+$/, '')
  let resp
  try {
    resp = await fetchJSON(base + '/chat/completions', {
      method: 'POST',
      key: apiKey,
      body: { model: engine.defaultModel || 'glm-5.3', messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 },
    })
  } catch (e) {
    throw new Error(`请求失败: ${String((e && e.message) || e)}`)
  }
  if (resp.status === 200) return
  let msg = ''
  try {
    const e = JSON.parse(resp.text)
    msg = (e && e.error && e.error.message) || ''
  } catch { /* 保持空 */ }
  if (msg) {
    // Coding Plan 分诊（V4 口径）：订阅挂 coding 端点计费域，标准端点查不到
    // 即 429「无可用资源包」——不是 Key 坏，是端点没切。
    if (resp.status === 429 && engine.baseUrl !== GLM_BASE_CODING) {
      msg += '（提示：若您订阅的是 GLM Coding Plan 编码套餐，请把端点切换为「编码套餐」后重连）'
    }
    throw new Error(`GLM Key 校验失败（HTTP ${resp.status}）：${msg}`)
  }
  throw new Error(`GLM Key 校验失败：HTTP ${resp.status}`)
}

// testEngine 连接测试：GLM→glmPing+静态目录；breeze→/health+预置单模型；
// 其余→/models 全量。成功回填目录与状态（V4 TestConnection 口径）。
export async function testEngine(store, id, apiKeyFor) {
  const e = store.get(id)
  if (!e) throw new Error(`引擎 ${id} 不存在`)
  // apiKeyFor 可能是异步解析（xai 走订阅 token 链、其余走凭据缝）——先解出
  // 真值再传（2026-12-13 修：此前把 Promise 本体当 key 传下去，请求头成了
  // 「Bearer [object Promise]」，严格网关（api.x.ai）回 400；宽松服务端
  // （herdsman）忽略鉴权头所以从未暴露）。
  const apiKey = await apiKeyFor(id)
  const started = Date.now()
  const fail = (error) => {
    const status = { id, connected: false, modelCount: 0, error: String(error.message || error), lastChecked: nowStamp(), latencyMs: Date.now() - started }
    store.setStatus(id, status)
    return status
  }
  try {
    let models = []
    if (e.type === 'glm') {
      await glmPing(e, apiKey)
      models = glmCatalogModels()
    } else if (e.type === 'breeze') {
      const base = e.baseUrl.replace(/\/+$/, '')
      const root = base.replace(/\/v1$/, '')
      const resp = await fetchJSON(root + '/health', { timeoutMs: 5000 })
      if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`)
      models = [{ id: 'breeze-tts-2', kind: 'tts', name: 'Breeze-TTS-2' }]
    } else if (e.type === 'comfyui') {
      // ComfyUI 无 /models：探活 /system_stats，目录用静态工作流档。
      const base = e.baseUrl.replace(/\/+$/, '')
      const resp = await fetchJSON(base + '/system_stats', { timeoutMs: 5000 })
      if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`)
      models = comfyCatalogModels()
    } else {
      models = await fetchModels(e, apiKey)
    }
    const status = { id, connected: true, modelCount: models.length, lastChecked: nowStamp(), latencyMs: Date.now() - started }
    await store.setModels(id, models)
    if (!e.defaultModel && models.length) await store.savePatch({ id, defaultModel: models[0].id })
    await store.setStatus(id, status)
    return status
  } catch (err) {
    throw Object.assign(new Error(String((err && err.message) || err)), { status: fail(err) })
  }
}

// probeLocal 本地引擎 TCP 探活（1s 预算；不替代完整测试连接）。
export async function probeLocal(store) {
  const out = []
  for (const e of store.list()) {
    if (!e.isLocal) continue
    const row = { id: e.id, label: e.label, baseUrl: e.baseUrl, enabled: e.enabled, up: false, latencyMs: 0 }
    const addr = hostPortOf(e.baseUrl)
    if (addr) {
      const started = Date.now()
      try {
        await dial(addr.hostname, addr.port, 1000)
        row.up = true
      } catch (err) {
        row.error = String((err && err.message) || err)
      }
      row.latencyMs = Date.now() - started
    } else {
      row.error = '地址无效'
    }
    out.push(row)
  }
  return out
}

function hostPortOf(baseURL) {
  try {
    const u = new URL(String(baseURL || '').trim())
    if (!u.hostname) return null
    const port = u.port ? Number(u.port) : (u.protocol === 'https:' ? 443 : 80)
    return { hostname: u.hostname, port }
  } catch {
    return null
  }
}

function dial(hostname, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const s = net.connect({ hostname, port })
    const done = (fn, arg) => {
      s.removeAllListeners()
      s.destroy()
      fn(arg)
    }
    s.once('connect', () => done(resolve, true))
    s.once('error', (e) => done(reject, e))
    s.setTimeout(timeoutMs, () => done(reject, new Error(`连接超时（${timeoutMs}ms）`)))
  })
}

/**
 * 本地引擎探活（testEngine / refreshEngine 的路由感知分支用，2026-12-26 审计）：对话路由
 * 是纯配置、恒在册，「路由在线」对本地引擎不等于「引擎在线」——自托管四条路由的
 * listModels 走声明模型，不碰引擎。所以 isLocal 引擎先探 TCP。
 * @returns 在听 / 非本地 / 地址不可解析 → null（不拦）；没在听 → 给用户看的一句。
 */
export async function localEngineDown(engine) {
  if (!engine || !engine.isLocal) return null
  const addr = hostPortOf(engine.baseUrl)
  if (!addr) return null
  try {
    await dial(addr.hostname, addr.port, 1000)
    return null
  } catch {
    if (engine.managed) return null // 按需引擎：没在听是常态，测试连接时顺手拉起（index.js）
    return `本地引擎未运行（${addr.hostname}:${addr.port} 无监听）——先在「引擎管理」页启动它，再测试连接`
  }
}
