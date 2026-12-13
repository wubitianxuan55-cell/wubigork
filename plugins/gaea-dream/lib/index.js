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
import { resolveBinding, resolveCredential } from './binding.js'
import { generateImage, normalizeCount, normalizeSize } from './gen.js'

export const name = 'gaea-dream'

const ROUTE = '/api/gaea-dream'

let gallery = null
let ready = null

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

  const store = await ensureGallery()

  if (endpoint === 'generate') {
    const n = normalizeCount(payload.count)
    normalizeSize(payload.size) // 提前校验，失败即拒（不发请求）
    const b = await resolveBinding(ctx)
    const model = String(payload.model || '').trim() || b.model
    const apiKey = await resolveCredential(ctx, b.engine)
    const started = Date.now()
    const buffers = await generateImage({
      baseUrl: b.baseUrl, apiKey, model,
      prompt: payload.prompt, negative: payload.negative, size: payload.size, n,
    })
    const ms = Date.now() - started
    const saved = []
    for (const buffer of buffers) {
      saved.push(await store.add({
        buffer, prompt: payload.prompt, negative: payload.negative,
        engine: b.engine, model, size: payload.size || '', ms,
      }))
    }
    return { assets: saved, binding: await bindingView(ctx) }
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
