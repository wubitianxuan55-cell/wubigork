// comfyui.js — 绘梦 ComfyUI 原生协议链（宿主内，V4 internal/ai/image_comfyui*.go
// 的 node 移植；工作流构建族逐字迁自 image_comfyui_workflows.go）。
//
// 协议链（V4 同口径）：
//   POST /prompt {prompt: workflow} → prompt_id
//   WS   /ws?clientId=<rand>        → 实时进度（progress_state 新版 / progress
//                                     旧版双兼容；尽力而为，失败静默走轮询）
//   GET  /history/<id>              → status.status_str=error 提取 execution_error；
//                                     outputs.images[] 收割文件名
//   GET  /view?filename=&subfolder=&type= → 产物字节
//   POST /upload/image (multipart)  → img2img 参考图（LoadImage 按名引用）
//   GET  /object_info/LoraLoaderModelOnly → LoRA 可选清单（lora_name 枚举）
//
// 工作流（V4 comfyQwenProfile 单点差异表逐字）：UNET→[LoRA 链]→[AuraFlow
// shift]→KSampler(cfg 1.0)→VAEDecode→SaveImage；负向恒 ConditioningZeroOut
// ——两族（z-image/krea2）负向词不进采样，历史行为如实保留。
import { randomUUID } from 'node:crypto'

const GEN_TIMEOUT_MS = 15 * 60 * 1000
const HISTORY_POLL_MS = 2500
const UPLOAD_TIMEOUT_MS = 60 * 1000
const BODY_MAX = { catalog: 8 * 1024 * 1024, history: 8 * 1024 * 1024 }

// PROFILES — V4 comfyQwenProfiles 两族（本机 models/diffusion_models 实盘就位）。
// 差异字段：权重名 / CLIP 名与 type / 空 latent 类 / 采样器 / AuraFlow shift /
// 步数钳制（z-image ≤0 兜底 8、>20 收 20——历史行为；krea2 透传）。
export const COMFY_PROFILES = {
  'z-image-turbo': {
    label: 'Z-Image-Turbo',
    unetName: 'z_image_turbo_bf16_完整版_效果最好.safetensors',
    clipName: 'z-image\\qwen_3_4b.safetensors',
    clipType: 'lumina2',
    vaeName: 'z-image-qwen.safetensors',
    latentClass: 'EmptySD3LatentImage',
    samplerName: 'res_multistep',
    auraShift: 3,
    defaultSteps: 8,
    clampSteps: true,
  },
  // z-image-turbo-fast：上档 + Z-Image Turbo Lightning LoRA（civitai 2409672，
  // models/loras 实盘）。2026-12-15 实测 18-52s/张（8 步 36-69s，p4 热模型
  // 18.1s≈3.3 倍），画质/指令遵循无损。采样器按 LoRA 卡要求 euler。
  'z-image-turbo-fast': {
    label: 'Z-Image-Turbo·快',
    unetName: 'z_image_turbo_bf16_完整版_效果最好.safetensors',
    clipName: 'z-image\\qwen_3_4b.safetensors',
    clipType: 'lumina2',
    vaeName: 'z-image-qwen.safetensors',
    latentClass: 'EmptySD3LatentImage',
    samplerName: 'euler',
    auraShift: 3,
    defaultSteps: 4,
    clampSteps: true,
    defaultLoras: ['Zed_Turbo_Lightning.safetensors'],
  },
  'krea2': {
    label: 'Krea2 Turbo',
    unetName: 'krea2_turbo_fp8_scaled.safetensors',
    clipName: 'qwen3vl_4b_fp8_scaled.safetensors',
    clipType: 'krea2',
    vaeName: 'qwen_image_vae.safetensors',
    latentClass: 'EmptyLatentImage',
    samplerName: 'euler',
    auraShift: 0,
    defaultSteps: 8,
    clampSteps: false,
  },
  // krea2-yumme：2026-12-15 选型实测胜出（亚洲写实人像，5 提示词同种子三方对比
  // 全胜 Tsunamia/现役 krea2_turbo）。文件为本机修复版：原网盘裸 fp8 缺
  // weight_scale/_quantization_metadata，在本机 ROCm 上 krea2 默认 ops 建层即崩，
  // 已补 scaled 布局走 MixedPrecisionOps（数值零变化）。采样器按模型参考值
  // er_sde（实测口径），非 krea2 档的 euler。
  'krea2-yumme': {
    label: 'Krea2 Yumme 写实',
    unetName: 'Krea2-yuumeAsian-Realism-v2_fp8_scaled.safetensors',
    clipName: 'qwen3vl_4b_fp8_scaled.safetensors',
    clipType: 'krea2',
    vaeName: 'qwen_image_vae.safetensors',
    latentClass: 'EmptyLatentImage',
    samplerName: 'er_sde',
    auraShift: 0,
    defaultSteps: 8,
    clampSteps: false,
  },
  // krea2-yumme-fast：上档 + 4-step 蒸馏 LoRA（civitai 2890476，models/loras 实盘），
  // 2026-12-15 实测 42-55s/张（8 步 84-117s 的约一半），画质/指令遵循无损。
  // defaultLoras 由 runtime 并入 payload.loras（去重封顶 6）；显式传 steps 时以调用方为准。
  'krea2-yumme-fast': {
    label: 'Krea2 Yumme 写实·快',
    unetName: 'Krea2-yuumeAsian-Realism-v2_fp8_scaled.safetensors',
    clipName: 'qwen3vl_4b_fp8_scaled.safetensors',
    clipType: 'krea2',
    vaeName: 'qwen_image_vae.safetensors',
    latentClass: 'EmptyLatentImage',
    samplerName: 'er_sde',
    auraShift: 0,
    defaultSteps: 4,
    clampSteps: false,
    defaultLoras: ['krea2_turbo_4step_rank_64_lora.safetensors'],
  },
}

// injectLoras 在工作流注入 LoraLoaderModelOnly 节点链（V4 injectLoraNodes 逐字），
// 返回模型源节点 id（UNETLoader 或最后一个 LoRA 节点）。
function injectLoras(workflow, originalModelNodeID, loras) {
  let currentNodeID = originalModelNodeID
  let i = 0
  for (const loraName of loras || []) {
    const nodeID = String(20 + i++)
    workflow[nodeID] = {
      class_type: 'LoraLoaderModelOnly',
      inputs: { model: [currentNodeID, 0], lora_name: loraName, strength_model: 1.0 },
    }
    currentNodeID = nodeID
  }
  return currentNodeID
}

// buildTxt2Img krea2/z-image 族共享 txt2img 节点表（V4 buildQwenProfileTxt2Img 逐字）。
export function buildTxt2Img(profileId, { prompt, width, height, seed, steps, loras }) {
  const p = COMFY_PROFILES[profileId]
  if (!p) throw new Error(`未知 ComfyUI 工作流档 ${profileId}（可选 ${Object.keys(COMFY_PROFILES).join('/')}）`)
  let st = Number(steps) || 0
  if (p.clampSteps) {
    if (st <= 0) st = p.defaultSteps
    if (st > 20) st = 20
  } else if (st <= 0) {
    st = p.defaultSteps
  }
  const wf = {
    '4': { class_type: 'UNETLoader', inputs: { unet_name: p.unetName, weight_dtype: 'default' } },
    '5': { class_type: 'CLIPLoader', inputs: { clip_name: p.clipName, type: p.clipType } },
    '6': { class_type: 'VAELoader', inputs: { vae_name: p.vaeName } },
    '7': { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['5', 0] } },
    '8': { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['5', 0] } },
    '9': { class_type: p.latentClass, inputs: { width, height, batch_size: 1 } },
    '13': { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['8', 0] } },
  }
  const modelSourceID = injectLoras(wf, '4', loras)
  let modelInput = [modelSourceID, 0]
  if (p.auraShift > 0) {
    wf['14'] = { class_type: 'ModelSamplingAuraFlow', inputs: { model: [modelSourceID, 0], shift: p.auraShift } }
    modelInput = ['14', 0]
  }
  wf['10'] = { class_type: 'KSampler', inputs: {
    seed, steps: st, cfg: 1.0, sampler_name: p.samplerName, scheduler: 'simple', denoise: 1.0,
    model: modelInput, positive: ['7', 0], negative: ['13', 0], latent_image: ['9', 0],
  } }
  wf['11'] = { class_type: 'VAEDecode', inputs: { samples: ['10', 0], vae: ['6', 0] } }
  wf['12'] = { class_type: 'SaveImage', inputs: { filename_prefix: 'gaea', images: ['11', 0] } }
  return { workflow: wf, steps: st }
}

// buildImg2Img krea2/z-image 族共享 img2img 节点表（V4 buildQwenProfileImg2Img 逐字）：
// LoadImage(参考图) → VAEEncode → KSampler(低 denoise) → VAEDecode → SaveImage。
// 画幅随参考图（无空 latent 节点），denoise 0..1。
export function buildImg2Img(profileId, { prompt, seed, steps, loras, imageName, denoise }) {
  const p = COMFY_PROFILES[profileId]
  if (!p) throw new Error(`未知 ComfyUI 工作流档 ${profileId}（可选 ${Object.keys(COMFY_PROFILES).join('/')}）`)
  let st = Number(steps) || 0
  if (st <= 0) st = p.defaultSteps
  const dn = Math.min(1, Math.max(0.05, Number(denoise) || 0.55))
  const wf = {
    '4': { class_type: 'UNETLoader', inputs: { unet_name: p.unetName, weight_dtype: 'default' } },
    '5': { class_type: 'CLIPLoader', inputs: { clip_name: p.clipName, type: p.clipType } },
    '6': { class_type: 'VAELoader', inputs: { vae_name: p.vaeName } },
    '7': { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['5', 0] } },
    '8': { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['5', 0] } },
    '13': { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['8', 0] } },
    '1': { class_type: 'LoadImage', inputs: { image: imageName } },
    '15': { class_type: 'VAEEncode', inputs: { pixels: ['1', 0], vae: ['6', 0] } },
  }
  const modelSourceID = injectLoras(wf, '4', loras)
  let modelInput = [modelSourceID, 0]
  if (p.auraShift > 0) {
    wf['14'] = { class_type: 'ModelSamplingAuraFlow', inputs: { model: [modelSourceID, 0], shift: p.auraShift } }
    modelInput = ['14', 0]
  }
  wf['10'] = { class_type: 'KSampler', inputs: {
    seed, steps: st, cfg: 1.0, sampler_name: p.samplerName, scheduler: 'simple', denoise: dn,
    model: modelInput, positive: ['7', 0], negative: ['13', 0], latent_image: ['15', 0],
  } }
  wf['11'] = { class_type: 'VAEDecode', inputs: { samples: ['10', 0], vae: ['6', 0] } }
  wf['12'] = { class_type: 'SaveImage', inputs: { filename_prefix: 'gaea', images: ['11', 0] } }
  return { workflow: wf, steps: st, denoise: dn }
}

// maxChars 响应体读取上限。此前一律截到 8KB 再解析：/history 响应里带着完整
// 工作流（含提示词），提示词一长 JSON 就被截断——图已经出了，却报「history
// 响应解析失败」；/object_info 的 LoRA 清单一多同样解析失败、清单变空。
const fetchJSON = async (url, { method = 'GET', body = null, timeoutMs = 30000, maxChars = 64 * 1024 } = {}) => {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { method, ...(body ? { body } : {}), signal: ctl.signal })
    const text = await resp.text()
    return { status: resp.status, text: text.slice(0, maxChars) }
  } finally {
    clearTimeout(timer)
  }
}

// fetchBuffer 二进制取物（/view 产物；文本 fetch 会截断+毁编码）。
const fetchBuffer = async (url, { timeoutMs = 120000 } = {}) => {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { signal: ctl.signal })
    if (!resp.ok) {
      const text = await resp.text()
      return { status: resp.status, buffer: null, error: text.slice(0, 300) }
    }
    return { status: resp.status, buffer: Buffer.from(await resp.arrayBuffer()), error: '' }
  } finally {
    clearTimeout(timer)
  }
}

// uploadImage 参考图上传（V4 uploadImage 口径）：multipart field=image，
// overwrite 覆盖同名，回 {name} 供 LoadImage 引用。
export async function uploadImage(baseUrl, buffer, filename) {
  const base = String(baseUrl || '').replace(/\/+$/, '')
  const form = new FormData()
  form.append('image', new Blob([buffer], { type: 'image/png' }), filename)
  form.append('overwrite', 'true')
  const resp = await fetch(base + '/upload/image', { method: 'POST', body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) })
  const text = await resp.text()
  if (resp.status !== 200) throw new Error(`上传参考图失败 HTTP ${resp.status}: ${text.slice(0, 300)}`)
  let name = ''
  try {
    name = JSON.parse(text).name || ''
  } catch { /* 保持空 */ }
  if (!name) throw new Error(`上传参考图响应异常: ${text.slice(0, 200)}`)
  return name
}

// listLoras LoRA 可选清单（V4 ListLoras 口径）：object_info 的
// LoraLoaderModelOnly/LoraLoader 节点 lora_name 枚举——避免硬编码文件名与本地
// models/loras 不一致导致提交 400。
export async function listLoras(baseUrl) {
  const base = String(baseUrl || '').replace(/\/+$/, '')
  const seen = new Set()
  for (const nodeType of ['LoraLoaderModelOnly', 'LoraLoader']) {
    const resp = await fetchJSON(`${base}/object_info/${nodeType}`, { timeoutMs: 8000, maxChars: BODY_MAX.catalog })
    if (resp.status !== 200) continue
    let doc
    try {
      doc = JSON.parse(resp.text)
    } catch {
      continue
    }
    const node = doc && doc[nodeType]
    const required = node && node.input && node.input.required
    const options = required && required.lora_name && required.lora_name[0]
    if (Array.isArray(options)) {
      for (const v of options) {
        if (typeof v === 'string' && v) seen.add(v)
      }
    }
  }
  return [...seen].sort()
}

// openProgressSocket 实时进度通道。优先用 Node 内置 WebSocket（Node 22+），没有
// 才回落 ws 包——它不是本插件的声明依赖，此前能找到全靠根目录依赖恰好被提升，
// 干净安装时实时进度会静默消失。onText 收到的是文本帧内容。
async function openProgressSocket(url, onText) {
  if (typeof globalThis.WebSocket === 'function') {
    const ws = new globalThis.WebSocket(url)
    ws.addEventListener('message', (ev) => {
      if (typeof ev.data === 'string') onText(ev.data) // 二进制帧（预览图等）不是进度消息，忽略
    })
    ws.addEventListener('error', () => { try { ws.close() } catch { /* 忽略 */ } })
    return ws
  }
  const mod = await import('ws')
  const WS = mod.default || mod.WebSocket || mod
  const sock = new WS(url)
  sock.on('message', (raw) => onText(String(raw)))
  sock.on('error', () => { try { sock.close() } catch { /* 忽略 */ } })
  return sock
}

// comfyGenerate 完整生成链：提交 → WS 进度 → 历史轮询 → /view 收割。
// 返回 {images: Buffer[], steps, denoise}（SaveImage 通常 1 张；steps/denoise 是
// 钳制后实际生效的值，供图库落参数）。onProgress({percent, node, status})
// 尽力回调（WS 失败静默，进度由轮询兜底成阶段态）。
export async function comfyGenerate({ baseUrl, profileId, prompt, width, height, seed, steps, loras, initImageBuffer, initImageName, denoise, onProgress }) {
  const base = String(baseUrl || '').replace(/\/+$/, '')
  const report = (percent, node, status) => {
    try {
      if (onProgress) onProgress({ percent, node, status })
    } catch { /* 回调异常不影响主链 */ }
  }

  // img2img：先上传参考图
  let imageName = initImageName || ''
  if (initImageBuffer) {
    report(0, '', '上传参考图…')
    imageName = await uploadImage(base, initImageBuffer, initImageName || `gaea-ref-${randomUUID().slice(0, 8)}.png`)
  }

  const built = initImageBuffer
    ? buildImg2Img(profileId, { prompt, seed, steps, loras, imageName, denoise })
    : buildTxt2Img(profileId, { prompt, width, height, seed, steps, loras })
  report(0, '', '提交工作流…')
  const submit = await fetchJSON(base + '/prompt', {
    method: 'POST',
    body: JSON.stringify({ prompt: built.workflow }),
    timeoutMs: 30000,
  })
  if (submit.status !== 200) throw new Error(`ComfyUI 提交失败 HTTP ${submit.status}: ${submit.text.slice(0, 500)}`)
  let promptId = ''
  try {
    promptId = JSON.parse(submit.text).prompt_id || ''
  } catch { /* 保持空 */ }
  if (!promptId) throw new Error('ComfyUI 提交响应缺 prompt_id')

  // WS 实时进度（尽力而为：断连静默，主路径是历史轮询）。V4 双版本消息兼容：
  // 新版 progress_state {nodes:{id:{value,max,state}}} / 旧版 progress {value,max,node}。
  let ws = null
  const nodeClasses = {}
  for (const [nid, node] of Object.entries(built.workflow)) nodeClasses[nid] = node.class_type
  try {
    ws = await openProgressSocket(base.replace(/^http/, 'ws') + '/ws?clientId=' + randomUUID(), (text) => {
      let msg
      try {
        msg = JSON.parse(text)
      } catch {
        return
      }
      const t = msg.type
      const d = msg.data || {}
      // 只认本单的进度：ComfyUI 的 WS 是广播，别的客户端（浏览器里开着的 ComfyUI 页、
      // 上一单的尾包）的 progress / executing 也走这条连接。消息带 prompt_id 而对不上
      // 就丢（旧版 ComfyUI 的消息不带该字段，照旧放行）。
      if (d.prompt_id && d.prompt_id !== promptId) return
      if (t === 'progress_state' && d.nodes) {
        let value = 0
        let max = 0
        let node = ''
        for (const [nid, st] of Object.entries(d.nodes)) {
          value += Number(st && st.value) || 0
          max += Number(st && st.max) || 0
          node = nodeClasses[nid] || nid
        }
        if (max > 0) report(Math.round((value / max) * 100), node, '采样中')
      } else if (t === 'progress' && Number(d.max) > 0) {
        report(Math.round((Number(d.value) / Number(d.max)) * 100), nodeClasses[d.node] || d.node || '', '采样中')
      } else if (t === 'executing' && d.node === null) {
        report(100, '', '收图中')
      }
    })
  } catch {
    ws = null // 进度通道开不了：退化为轮询阶段态
  }

  try {
    const started = Date.now()
    // 队列/生成阶段态只报一次：轮询节拍不再每拍覆盖状态文字（否则和 WS 报的
    // 「采样中」来回闪）。
    report(-1, '', '排队/生成中…')
    for (;;) {
      await new Promise((r) => setTimeout(r, HISTORY_POLL_MS))
      const hist = await fetchJSON(`${base}/history/${promptId}`, { timeoutMs: 15000, maxChars: BODY_MAX.history })
      if (hist.status === 200) {
        let doc
        try {
          doc = JSON.parse(hist.text)
        } catch {
          throw new Error('ComfyUI history 响应解析失败')
        }
        const entry = doc[promptId]
        if (entry !== undefined) {
          const entryMap = typeof entry === 'object' && entry !== null ? entry : {}
          const status = entryMap.status
          if (status && typeof status === 'object' && status.status_str === 'error') {
            let errMsg = 'ComfyUI 执行错误'
            const msgs = Array.isArray(status.messages) ? status.messages : []
            for (const m of msgs) {
              if (Array.isArray(m) && m.length >= 2 && m[0] === 'execution_error') {
                const details = m[1]
                if (details && typeof details === 'object' && typeof details.exception_message === 'string' && details.exception_message) {
                  errMsg += ': ' + details.exception_message.trim()
                }
              }
            }
            if (errMsg.includes('value_not_in_list')) errMsg += '\n💡 提交的模型/LoRA 不在 ComfyUI 列表中：请重新选择 LoRA 或确认 models 目录'
            throw new Error(errMsg)
          }
          const outputs = entryMap.outputs
          if (outputs && typeof outputs === 'object') {
            const files = []
            for (const output of Object.values(outputs)) {
              if (!output || typeof output !== 'object') continue
              for (const key of ['images', 'gifs', 'videos']) {
                const items = output[key]
                if (!Array.isArray(items)) continue
                for (const item of items) {
                  if (item && typeof item === 'object' && typeof item.filename === 'string' && item.filename) {
                    files.push({ filename: item.filename, subfolder: typeof item.subfolder === 'string' ? item.subfolder : '', type: typeof item.type === 'string' ? item.type : 'output' })
                  }
                }
              }
            }
            if (files.length === 0) throw new Error('ComfyUI 完成但无输出文件')
            report(100, '', '下载产物…')
            const out = []
            for (const f of files) {
              const url = `${base}/view?filename=${encodeURIComponent(f.filename)}&subfolder=${encodeURIComponent(f.subfolder)}&type=${encodeURIComponent(f.type)}`
              const img = await fetchBuffer(url, { timeoutMs: 120000 })
              if (img.status !== 200 || !img.buffer) throw new Error(`下载输出文件失败 HTTP ${img.status} ${img.error}`)
              out.push(img.buffer)
            }
            return { images: out, steps: built.steps, denoise: built.denoise || 1 }
          }
          // entry 在但无 outputs：继续等（status queued/running 的中间态）
        }
      }
      if (Date.now() - started > GEN_TIMEOUT_MS) {
        throw new Error(`ComfyUI 生成超时（${Math.round(GEN_TIMEOUT_MS / 60000)} 分钟）——ROCm 首跑加载权重较慢，可重试`)
      }
    }
  } finally {
    try {
      if (ws) ws.close()
    } catch { /* 忽略 */ }
  }
}
