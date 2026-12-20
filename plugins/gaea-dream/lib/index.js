// gaea-dream host half (M5 收尾，纯宿主——模型中心同构，无旁车)。
//
// 双通道（同一注册路径分流）：
//   POST /api/gaea-dream  {endpoint, payload} —— JSON RPC（gaea-modelcenter
//     同款 connection.fetch.register）。
//   GET  /api/gaea-dream?asset=<id> —— 图库图片字节流（plugin-manager
//     serveDetailFile 同款 GET + searchParams；面板 <img src> 直接消费）。
//     &w=<320|640|1280> 要缩略图（WebP，图库旁 thumbs/ 现生成，见 lib/thumbs.js）。
//
// 域三块：
//   ① 绑定读口 getBinding：读模型中心共享文件（lib/binding.js，与 portraitgen
//      同消费端口径），面板展示生图引擎/模型与目录；绑定的写口在模型中心
//      「能力包」页签（能力单写点，不在此重复）。
//   ② 生成 generate：链在 lib/runtime.js（图库句柄、单作业位、进度作业态、
//      comfyui 原生链与 OpenAI 兼容链都在那里），产物落图库并回条目。
//   ③ 图库 listGallery/deleteAsset + GET 资产流。
//
// 与 V4 的偏离（声明）：ComfyUI 原生链已迁（lib/comfyui.js：工作流族/LoRA/图生图/
// WS 进度），进程托管在模型中心；抠图/扩图/识图试用/导演 不入首增量
//（能力消费方接线域，后续增量）。视频与配音的宿主链已入（2026-12-18，
// lib/video-gen.js + video-runtime.js：xAI 异步链；lib/speech-gen.js +
// speech-runtime.js：本地 Breeze 默认、xAI 备用）——供 dsh-boot-suite 开机片，
// 只走 RPC，面板未出工作台。会话侧 image_gen 工具原在 gaea-imagegen 插件
//（挂预设里），2026-12-13 并入本包：lib/imagegen.js 复用 lib/runtime.js 这同一条
// 生成链——两边共用一个作业位。双激活靠 config.face 区分：根级（bundle patch 行）
// 走面板/图库面；预设插件清单行带 `config: { face: 'tool' }` 走会话工具面
//（tools 是 agent 作用域服务，根级拿不到，反向亦然——两面的服务互不越界）。
// 作业位单槽：同时只跑一单生成（并发生成被拒），图库条目带 params（复用参数）。
import { readFile, stat } from 'node:fs/promises'
import { ensureGallery, jobView, runGeneration, bindingView } from './runtime.js'
import { listImageEngines, resolveBinding } from './binding.js'
import { listLoras } from './comfyui.js'
import { sniffImageType } from './gallery.js'
import { thumbWidthOf, ensureThumbnail, removeThumbs } from './thumbs.js'
import { registerImageGenTool } from './imagegen.js'
import { startVideoGeneration, videoJobView } from './video-runtime.js'
import { synthesizeSpeech } from './speech-runtime.js'

export const name = 'gaea-dream'

const ROUTE = '/api/gaea-dream'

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

  // 配音是同步请求（默认本地 Breeze，显式 engine=xai 为备用）：落 audio/ 并记 speech.json。
  if (endpoint === 'generateSpeech') {
    return { asset: await synthesizeSpeech(ctx, payload) }
  }

  const store = await ensureGallery()

  if (endpoint === 'generate') return runGeneration(ctx, payload)

  if (endpoint === 'getProgress') {
    return { job: jobView() }
  }

  // xAI 视频是独立单槽（不占生图作业位）。start 立即回快照，调用方轮询
  // getVideoProgress；成片落 storages/gaea-dream/videos，供 dsh-boot-suite 导入。
  if (endpoint === 'startVideoGeneration') {
    return { job: startVideoGeneration(ctx, payload) }
  }

  if (endpoint === 'getVideoProgress') {
    return { job: videoJobView() }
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
    await removeThumbs(id)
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
  // connection 晚于本插件激活：ctx.inject 挂（gaea-modelcenter 同款）。
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? cctx.get?.('connection')
    if (connection) wire(connection)
  })
}

function jsonFail(message) {
  return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message } }), { headers: { 'content-type': 'application/json' } })
}

// serveAsset GET 资产流：?asset=<id>[&w=<宽度>]。
//   &w= … 缩略图（lib/thumbs.js 做得出就回 WebP，做不出——视频流、动图、sharp 不可用——退回原图）。
//   原图：未命中/越界 404 文本——不回路径细节（存储布局不外泄）。
//
// 原图的缓存口径（2026-12-20 起不再是 no-store）：可以存，但每次用之前必须校验——
// ETag 取文件大小 + 修改时间。原来是 no-store，面板每开一次整个图库重下一遍（手机端
// 实测「最近画面」四张原图 7MB）。「删除后立即失效」的意图不变：条目删掉后索引里没了，
// 再校验拿到 404。缩略图按内容寻址（文件名带原图字节数），可以长缓存。
const ORIGINAL_CACHE = 'private, max-age=0, must-revalidate'
const THUMB_CACHE = 'private, max-age=31536000, immutable'

async function etagOf(path) {
  try {
    const s = await stat(path)
    return `W/"${s.size}-${Math.floor(s.mtimeMs)}"`
  } catch {
    return ''
  }
}

async function serveAsset(request) {
  const url = new URL(request.url)
  const params = url.searchParams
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
  const width = thumbWidthOf(params)
  if (width > 0) {
    const thumb = await ensureThumbnail(store, item, path, bytes.byteLength, width)
    if (thumb) {
      return new Response(thumb, {
        headers: {
          'content-type': 'image/webp',
          'cache-control': THUMB_CACHE,
          'content-length': String(thumb.byteLength),
        },
      })
    }
  }
  // 类型按字节嗅探、不取索引里的 mime：索引是盘上可改的 JSON，取它回 content-type
  // 等于让索引决定这段字节在源内以什么类型渲染。
  const etag = await etagOf(path)
  if (etag && request.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers: { etag, 'cache-control': ORIGINAL_CACHE } })
  }
  const headers = {
    'content-type': sniffImageType(buffer).mime,
    'cache-control': ORIGINAL_CACHE,
    'content-length': String(bytes.byteLength),
  }
  if (etag) headers.etag = etag
  return new Response(bytes, { headers })
}

// inject 收空：本包现在双作用域激活（根级面板 + 预设会话工具面），根级专属服务
//（loader/connection）与 agent 作用域服务（tools 等）都改为各自面内懒 inject——
// 在对侧作用域恒 pending、零副作用，不会拖死任何一面的激活。
export const inject = []

export function apply(ctx, config) {
  // 预设会话工具面：注册 image_gen（原 gaea-imagegen apply）。
  if (config && config.face === 'tool') {
    // 把注入作用域的 ctx 原样交给工具：除了 tools/agents/workingDirectory，生成链还要靠
    // 它的 ctx.get('credentials') 取模型中心贴的引擎 Key。2026-12-13 并插件时这里包了一层
    // 只有三个属性的裸对象，Key 永远取不到——要 Key 的云端引擎一律 401（本地引擎不要 Key，
    // 当时的真机验证没暴露；2026-12-14 审计补的回归才抓到）。
    ctx.inject(['tools', 'agents', 'workingDirectory'], (cctx) => registerImageGenTool(cctx))
    return
  }
  // 根级面板/图库面（缺省）。
  ctx.effect(() => registerRpc(ctx), 'gaea-dream: gallery rpc')
  void ensureGallery().catch((e) => {
    console.warn('[gaea-dream] gallery init failed:', e?.message || e)
  })
}
