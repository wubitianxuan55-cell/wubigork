// gaea-dream host half (M5 收尾，纯宿主——模型中心同构，无旁车)。
//
// 双通道（同一注册路径分流）：
//   POST /api/gaea-dream  {endpoint, payload} —— JSON RPC（skill-mcp-center /
//     gaea-modelcenter 同款 connection.fetch.register）。
//   GET  /api/gaea-dream?asset=<id> —— 图库图片字节流（plugin-manager
//     serveDetailFile 同款 GET + searchParams；面板 <img src> 直接消费）。
//
// 域三块：
//   ① 绑定读口 getBinding：读模型中心共享文件（lib/binding.js，与 portraitgen
//      同消费端口径），面板展示生图引擎/模型与目录；绑定的写口在模型中心
//      「能力包」页签（能力单写点，不在此重复）。
//   ② 生成 generate：OpenAI 兼容 /images/generations（lib/gen.js），产物落
//      图库（lib/gallery.js）并回条目。
//   ③ 图库 listGallery/deleteAsset + GET 资产流。
//
// 与 V4 的偏离（声明）：ComfyUI 专属链（WS 任务进度/LoRA/工作流/启停预热）
// 不迁——V5 本地引擎走 herdsman OpenAI 兼容口，进程托管在模型中心；图生图/
// 文生视频/抠图/扩图/识图试用/导演 不入首增量（能力消费方接线域，后续增量）；
// 会话侧 image_gen 工具不在面板域（工具面随预设开放，后续增量）。
import { readFile } from 'node:fs/promises'
import { createGalleryStore, galleryDir } from './gallery.js'
import { resolveBinding, resolveCredential, listImageEngines } from './binding.js'
import { generateImage, normalizeCount, normalizeSize } from './gen.js'
import { comfyGenerate, listLoras, COMFY_PROFILES } from './comfyui.js'

export const name = 'gaea-dream'

const ROUTE = '/api/gaea-dream'

let gallery = null
let ready = null

// 生成进度作业态（面板轮询消费；单作业位——绘梦一次一张的既定交互）。
const job = { active: false, percent: 0, node: '', status: '', engine: '', model: '', startedAt: 0 }

function ensureGallery() {
  if (!ready) {
    ready = (async () => {
      const dir = galleryDir()
      if (!dir) throw new Error('DSH_HOME 未设置，绘梦无存储根')
      gallery = createGalleryStore(dir)
      await gallery.load()
      return gallery
    })()
    ready.catch(() => {
      ready = null
    })
  }
  return ready
}

// bindingView 面板读口视图（永不回 Key 明文；models 只给生图档）。
async function bindingView(ctx) {
  const b = await resolveBinding(ctx)
  return {
    engine: b.engine,
    model: b.model,
    baseUrl: b.baseUrl,
    models: b.models,
    source: b.source,
  }
}

async function dispatch(ctx, body) {
  const endpoint = body && body.endpoint
  const payload = (body && body.payload) || {}

  if (endpoint === 'getBinding') {
    return { binding: await bindingView(ctx) }
  }

  // 面板直选引擎：注册表枚举（启用引擎 + image 档）。切换写链走模型中心
  // setCapability（面板浏览器半边直调 /api/gaea-modelcenter，能力单写点不变）。
  if (endpoint === 'listEngines') {
    return { engines: await listImageEngines() }
  }

  const store = await ensureGallery()

  if (endpoint === 'generate') {
    const n = normalizeCount(payload.count)
    const b = await resolveBinding(ctx)
    const model = String(payload.model || '').trim() || b.model
    const started = Date.now()
    const saved = []
    if (b.engineRow && b.engineRow.type === 'comfyui') {
      // ComfyUI 原生协议链：mode txt2img/img2img + steps/seed/LoRA/参考图。
      // 负向词不进 z-image/krea2 采样（ConditioningZeroOut，V4 历史行为）。
      if (!COMFY_PROFILES[model]) throw new Error(`未知 ComfyUI 工作流档 ${model}（可选 ${Object.keys(COMFY_PROFILES).join('/')}）`)
      const loras = Array.isArray(payload.loras) ? payload.loras.filter((x) => typeof x === 'string' && x).slice(0, 6) : []
      let initBuffer = null
      if (payload.mode === 'img2img') {
        const dataUrl = String(payload.initImage || '')
        const comma = dataUrl.indexOf(',')
        if (!dataUrl.startsWith('data:image/') || comma < 0) throw new Error('图生图需要参考图（data URL 图片）')
        initBuffer = Buffer.from(dataUrl.slice(comma + 1), 'base64')
        if (initBuffer.length < 64) throw new Error('参考图数据无效')
      }
      // txt2img 画幅：size WxH 解析（img2img 画幅随参考图，忽略 size）
      let width = 1024
      let height = 1024
      if (!initBuffer && payload.size) {
        const sz = normalizeSize(payload.size) // 校验 + 规范化
        if (sz) {
          const [w, h] = sz.split('x').map(Number)
          width = w
          height = h
        }
      }
      const seedBase = Number(payload.seed)
      job.active = true
      job.engine = b.engine
      job.model = model
      job.startedAt = started
      try {
        for (let i = 0; i < n; i++) {
          const seed = Number.isFinite(seedBase) && seedBase > 0 ? seedBase + i : Math.floor(Math.random() * 2 ** 31)
          const buffers = await comfyGenerate({
            baseUrl: b.baseUrl,
            profileId: model,
            prompt: payload.prompt,
            width, height,
            seed, steps: payload.steps, loras,
            initImageBuffer: initBuffer,
            denoise: payload.denoise,
            onProgress: (p) => {
              job.percent = typeof p.percent === 'number' ? p.percent : job.percent
              job.node = p.node || job.node
              job.status = p.status || job.status
            },
          })
          for (const buffer of buffers) {
            saved.push(await store.add({
              buffer, prompt: payload.prompt, negative: '',
              engine: b.engine, model, size: payload.mode === 'img2img' ? 'img2img' : payload.size || '', ms: Date.now() - started,
            }))
          }
        }
      } finally {
        job.active = false
        job.percent = 100
        job.status = saved.length ? '完成' : '失败'
      }
      return { assets: saved, binding: await bindingView(ctx) }
    }
    const apiKey = await resolveCredential(ctx, b.engine)
    normalizeSize(payload.size) // 提前校验，失败即拒（不发请求）
    const buffers = await generateImage({
      baseUrl: b.baseUrl, apiKey, model,
      prompt: payload.prompt, negative: payload.negative, size: payload.size, n,
    })
    const ms = Date.now() - started
    for (const buffer of buffers) {
      saved.push(await store.add({
        buffer, prompt: payload.prompt, negative: payload.negative,
        engine: b.engine, model, size: payload.size || '', ms,
      }))
    }
    return { assets: saved, binding: await bindingView(ctx) }
  }

  if (endpoint === 'getProgress') {
    return { job: { ...job } }
  }

  if (endpoint === 'listLoras') {
    // LoRA 清单代理（引擎为 comfyui 时面板多选用）；未绑 comfyui 回空表。
    const b = await resolveBinding(ctx)
    if (!(b.engineRow && b.engineRow.type === 'comfyui')) return { loras: [] }
    return { loras: await listLoras(b.baseUrl) }
  }

  if (endpoint === 'listGallery') {
    return store.list(payload)
  }

  if (endpoint === 'deleteAsset') {
    const id = String(payload.id || '')
    await store.remove(id)
    return { ok: true }
  }

  throw new Error(`未知端点: ${endpoint}`)
}

function registerRpc(ctx) {
  const wire = (connection) => {
    if (connection && typeof connection.fetch?.register === 'function') {
      connection.fetch.register({
        path: ROUTE,
        methods: ['POST', 'GET'],
        requestBody: 'buffered',
        fetch: async (request) => {
          if (request.method === 'GET') return serveAsset(request)
          let body
          try {
            body = await request.json()
          } catch {
            return jsonFail('request body must be JSON')
          }
          try {
            const value = await dispatch(ctx, body)
            return new Response(JSON.stringify({ ok: true, value }), { headers: { 'content-type': 'application/json' } })
          } catch (e) {
            return jsonFail(String((e && e.message) || e))
          }
        },
      })
      return
    }
    if (connection && typeof connection.rpc?.handle === 'function') {
      connection.rpc.handle('/gaea-dream', (endpoint, payload) => dispatch(ctx, { endpoint, payload }))
    }
  }
  // connection 晚于本插件激活：ctx.inject 挂（skill-mcp-center 同款）。
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? cctx.get?.('connection')
    if (connection) wire(connection)
  })
}

function jsonFail(message) {
  return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message } }), { headers: { 'content-type': 'application/json' } })
}

// serveAsset GET 资产流：?asset=<id>。命中 200 图片字节（no-store，删除后
// 立即失效）；未命中/越界 404 文本——不回路径细节（存储布局不外泄）。
async function serveAsset(request) {
  const params = new URL(request.url).searchParams
  const id = params.get('asset') || ''
  const store = await ensureGallery()
  const item = store.get(id)
  const path = item && store.pathOf(item)
  if (!item || !path) {
    return new Response('asset not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  }
  let buffer
  try {
    buffer = await readFile(path)
  } catch {
    return new Response('asset file missing', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  }
  const bytes = new Uint8Array(buffer)
  return new Response(bytes, {
    headers: {
      'content-type': item.mime || 'image/png',
      'cache-control': 'no-store',
      'content-length': String(bytes.byteLength),
    },
  })
}

export const inject = ['loader']

export function apply(ctx) {
  ctx.effect(() => registerRpc(ctx), 'gaea-dream: gallery rpc')
  void ensureGallery().catch((e) => {
    console.warn('[gaea-dream] gallery init failed:', e?.message || e)
  })
}
