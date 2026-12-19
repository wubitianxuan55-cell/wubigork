// runtime.js — 绘梦生成运行时：面板 RPC（index.js）与 image_gen 工具（本包
// lib/imagegen.js）共用的一条生成链。图库句柄、单作业位、进度作业态、绑定视图都收在这里，
// 两个调用方拿到的是同一份状态（面板正在出图时工具那一单同样被拒，反之亦然）。
import { createGalleryStore, galleryDir } from './gallery.js'
import { resolveBinding, resolveCredential } from './binding.js'
import { generateImage, normalizeCount, normalizeSize } from './gen.js'
import { comfyGenerate, COMFY_PROFILES } from './comfyui.js'

let gallery = null
let ready = null

// ensureGallery 图库句柄（进程内单例；首次调用建目录 + 读索引）。
export function ensureGallery() {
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

// 生成进度作业态（面板轮询消费；单作业位——绘梦一次一张的既定交互）。error 是
// 上一单的失败原因（面板重开后接续查看时用）。
const job = { active: false, percent: -1, node: '', status: '', error: '', engine: '', model: '', startedAt: 0, index: 0 }

// jobView 作业态快照（回给面板的副本，调用方改不到内部状态）。
export function jobView() {
  return { ...job }
}

// bindingView 面板读口视图（永不回 Key 明文；models 只给生图档）。type 是引擎
// 协议类型（comfyui/herdsman/…）——面板按类型而不是按 id 判链路，自定义的
// comfyui 类型引擎才走得通原生链。
export async function bindingView(ctx) {
  const b = await resolveBinding(ctx)
  return {
    engine: b.engine,
    type: (b.engineRow && b.engineRow.type) || '',
    model: b.model,
    baseUrl: b.baseUrl,
    models: b.models,
    source: b.source,
  }
}

// runGeneration 跑一单生成：按引擎类型分链（comfyui 走原生协议，其余走 OpenAI
// 兼容口），每张出图先过 hooks.onImage（工具在这里把字节落到书目录），再落图库。
//   payload: {prompt, negative?, count?, model?, size?, seed?, steps?, loras?,
//             mode?: 'txt2img'|'img2img', initImage?, denoise?}
//   hooks:   {onProgress?(p), onImage?(buffer, meta), signal?}
// 返回 {assets, binding, warning?}；一张都没落库才整单抛错，前几张已落库则带
// warning 返回（否则用户看不到已出的图）。signal 中止按同样的口径收场。
export async function runGeneration(ctx, payload = {}, hooks = {}) {
  const store = await ensureGallery()
  // 单作业位（绘梦一次一张）：并发生成会让两单的作业态互相覆盖——前一单的
  // 收尾把后一单标成「完成」，ComfyUI 那头也只是排队。直接拒并如实说。
  if (job.active) throw new Error('已有生成任务在进行中，请等当前任务结束')
  // 检查与占位之间不能有 await：开单前还要 await resolveBinding / resolveCredential，
  // 而面板 generate 与会话 image_gen 共用这一个作业位——两个并发请求会在这个窗口里
  // 互相插队、双双开单。这里同步占位，整单在外层 finally 释放（预检抛错同样释放）。
  job.active = true
  try {
    return await generateLocked(ctx, payload, hooks, store)
  } finally {
    job.active = false
  }
}

async function generateLocked(ctx, payload, hooks, store) {
  const n = normalizeCount(payload.count)
  const prompt = String(payload.prompt || '').trim()
  if (!prompt) throw new Error('提示词不能为空') // ComfyUI 链没有自带这道校验，空提示词照样吃一轮显存
  const b = await resolveBinding(ctx)
  const model = String(payload.model || '').trim() || b.model
  const started = Date.now()
  const saved = []
  let warning = ''
  // 作业位开张：清上一单的进度/状态（否则新单一开始顶着上次的「完成」与 100%）
  const begin = (status) => Object.assign(job, { active: true, percent: -1, node: '', status, error: '', engine: b.engine, model, startedAt: started, index: 0 })
  // settle 一单收场
  const settle = (e) => {
    if (e && !saved.length) {
      job.status = '失败'
      job.error = String((e && e.message) || e)
      throw e
    }
    if (e) {
      warning = `部分张数失败：${String((e && e.message) || e)}`
      job.error = warning
    }
    job.status = warning ? '部分失败' : '完成'
    if (saved.length) job.percent = 100
  }
  const done = async () => ({ assets: saved, binding: await bindingView(ctx), ...(warning ? { warning } : {}) })
  // emit 每张出图的旁路钩子（工具在这里把字节落到书目录）；await 同步/异步两种实现。
  const emit = async (buffer, meta) => {
    if (typeof hooks.onImage === 'function') await hooks.onImage(buffer, meta)
  }
  // guard 取消检查：调用方 signal（工具被用户停掉）在每张开跑前看一眼。
  const guard = () => {
    const signal = hooks.signal
    if (signal && signal.aborted) {
      throw (signal.reason instanceof Error && signal.reason.message) ? signal.reason : new Error('生成已取消')
    }
  }
  const progress = (p) => {
    // -1=未知/阶段态：不冲掉已报出的真实百分比；百分比只进不退
    if (typeof p.percent === 'number' && p.percent >= 0) job.percent = Math.max(job.percent, p.percent)
    if (p.node) job.node = p.node
    if (p.status) job.status = p.status
    if (typeof hooks.onProgress === 'function') hooks.onProgress({ ...job })
  }

  if (b.engineRow && b.engineRow.type === 'comfyui') {
    // ComfyUI 原生协议链：mode txt2img/img2img + steps/seed/LoRA/参考图。
    // 负向词不进 z-image/krea2 采样（ConditioningZeroOut，V4 历史行为）。
    const profileRow = COMFY_PROFILES[model]
    if (!profileRow) throw new Error(`未知 ComfyUI 工作流档 ${model}（可选 ${Object.keys(COMFY_PROFILES).join('/')}）`)
    // 档默认 LoRA（如 krea2-yumme-fast 的 4 步蒸馏）叠调用方 loras：去重封顶 6。
    const requestedLoras = Array.isArray(payload.loras) ? payload.loras.filter((x) => typeof x === 'string' && x) : []
    const loras = [...new Set([...(profileRow.defaultLoras || []), ...requestedLoras])].slice(0, 6)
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
    let requested = ''
    if (!initBuffer && payload.size) {
      requested = normalizeSize(payload.size) // 校验 + 规范化
      if (requested) {
        const [w, h] = requested.split('x').map(Number)
        width = w
        height = h
      }
    }
    const seedBase = Number(payload.seed)
    begin('准备中…')
    let failure = null
    try {
      for (let i = 0; i < n; i++) {
        guard()
        if (i > 0) Object.assign(job, { percent: -1, node: '', status: `第 ${i + 1}/${n} 张…`, index: i }) // 换张：进度从零重计（面板按 index 识别）
        const seed = Number.isFinite(seedBase) && seedBase > 0 ? seedBase + i : Math.floor(Math.random() * 2 ** 31)
        const out = await comfyGenerate({
          baseUrl: b.baseUrl,
          profileId: model,
          prompt,
          width, height,
          seed, steps: payload.steps, loras,
          initImageBuffer: initBuffer,
          denoise: payload.denoise,
          onProgress: progress,
        })
        for (const buffer of out.images) {
          // params 供面板「复用参数」还原（mode/步数/种子/LoRA/重绘幅度/请求画幅）；
          // size 字段由图库落真实宽高（图生图随参考图，嗅探字节头才准）。
          const params = {
            mode: initBuffer ? 'img2img' : 'txt2img', steps: out.steps, seed, loras,
            ...(initBuffer ? { denoise: out.denoise } : requested ? { size: requested } : {}),
          }
          await emit(buffer, { engine: b.engine, model, prompt, ...params })
          saved.push(await store.add({ buffer, prompt, negative: '', engine: b.engine, model, size: requested, ms: Date.now() - started, params }))
        }
      }
    } catch (e) {
      failure = e
    }
    settle(failure) // 成功也要收场：状态落「完成」、进度落 100%（此前成功路径从不 settle）
    return done()
  }

  const apiKey = await resolveCredential(ctx, b.engine)
  const requested = normalizeSize(payload.size) // 提前校验，失败即拒（不发请求）
  begin('生成中…')
  try {
    const buffers = await generateImage({
      baseUrl: b.baseUrl, apiKey, model,
      prompt, negative: payload.negative, size: requested, n,
    })
    const ms = Date.now() - started
    for (const buffer of buffers) {
      const params = { mode: 'txt2img', ...(requested ? { size: requested } : {}) }
      await emit(buffer, { engine: b.engine, model, prompt, negative: payload.negative, ...params })
      saved.push(await store.add({
        buffer, prompt, negative: payload.negative,
        engine: b.engine, model, size: requested, ms,
        params,
      }))
    }
  } catch (e) {
    settle(e)
  }
  settle(null)
  return done()
}
