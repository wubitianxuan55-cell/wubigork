// imagegen.js — 会话侧 image_gen 工具（V4 image_gen 的 V5 形态；原 gaea-imagegen
// 插件，2026-12-13 并入 gaea-dream）。
//
// 生图链不在这里：复用绘梦宿主半边的运行时（./runtime.js——引擎绑定、凭据、
// ComfyUI 原生链 / OpenAI 兼容链、单作业位都是同一份；面板正在出图时这一单同样
// 被拒，反之亦然）。本模块只做三件事：解析会话工作区 → 把出图落进
// <工作区>/.gaea/uploads/ → 回执（相对路径 + 实际像素）。
//
// 挂法：tools / agents / workingDirectory 是 agent 作用域服务，根级拿不到——由
// lib/index.js 的 apply(ctx, config) 在 config.face === 'tool' 时经懒 inject 调
// registerImageGenTool(ctx)。预设插件清单行带 `config: { face: 'tool' }`（见
// home/profiles/web/cordis.patch.yml 的 preset-wenxue）；要给别的预设开生图
//（如方案配图），在那个预设的 plugins 里加同样一行即可。
//
// 与 V4 的偏离（声明）：
//   - 新增可选参数 name：给了就按它命名（含「第N章」段即被章节插图自动配对），
//     V4 一律 gen-<时间戳>、要配对得靠事后改名。同名不覆盖，自动加序号。
//   - ref_images 只取第一张作垫底图，且仅 ComfyUI 引擎支持（V4 是 herdsman 也支持
//     多张）；引擎不符时如实拒绝，不静默降级成文生图。
//   - size 对 OpenAI 兼容引擎也透传（V4 仅 ComfyUI 消费）；steps/lora/denoise 只有
//     ComfyUI 链消费，其余引擎忽略。
import { mkdir, open, readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { defineTool, ToolArgsError, ToolContextUnavailableError, validateArgs } from '@deepseek-ai/dsh-tools'
import { bindingView, runGeneration } from './runtime.js'
import { sniffImageSize, sniffImageType } from './gallery.js'

const UPLOADS_DIR = ['.gaea', 'uploads']
const MAX_REF_BYTES = 8 * 1024 * 1024
const MAX_STEM_CHARS = 60
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
const IMAGE_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp' }

const PARAMETERS = {
  prompt: { type: 'string', required: true, description: '图片内容描述（主体、构图、风格、光线；中文可用，英文细节通常更稳）' },
  name: {
    type: 'string',
    description: '可选：文件名主干（不含扩展名）。含「第N章」段即被章节插图自动配对，如「第03章-桔园晨雾」；不给则落 gen-<时间戳>。同名已存在不覆盖，自动加序号。',
  },
  negative: { type: 'string', description: '可选：负面提示词，描述不希望出现的内容' },
  ref_images: {
    type: 'array',
    items: { type: 'string' },
    description: '可选：参考图（图生图垫底图），最多 4 张；工作区相对/绝对路径或 data URL。仅 ComfyUI 引擎支持，只有第一张作垫底图。',
  },
  denoise: { type: 'number', description: '可选：图生图重绘幅度 0-1（默认 0.55，低值更贴近参考图；仅 ComfyUI 消费）' },
  size: { type: 'string', description: '可选：尺寸，如 1024x1024 / 1024x1792' },
  model: { type: 'string', description: '可选：图片模型名（模型中心目录里的档，如 z-image-turbo / krea2），默认用生图能力绑定的模型' },
  n: { type: 'integer', description: '可选：生成数量（默认 1，最多 4）' },
  seed: { type: 'integer', description: '可选：随机种子（仅 ComfyUI 引擎生效；相同种子+提示词可复现结果）' },
  lora: { type: 'string', description: '可选：LoRA 文件名（逗号分隔多个；仅 ComfyUI 消费）' },
}

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    engine: { type: 'string', required: true },
    model: { type: 'string', required: true },
    mode: { type: 'string', required: true },
    files: {
      type: 'array', required: true,
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          width: { type: 'integer', required: true },
          height: { type: 'integer', required: true },
          bytes: { type: 'integer', required: true },
        },
      },
    },
    warning: { type: 'string' },
    note: { type: 'string' },
  },
}

const fmtBytes = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

// sanitizeStem 把调用方给的文件名主干收成安全形态：去路径分隔符与 Windows 非法
// 字符、压空白与连续连字符、去首尾的空白/点/连字符、限长、拒保留名。收完为空回 ''
//（调用方落默认名）。`../../evil<>:"` 这类进来出去是 `evil`。
function sanitizeStem(raw) {
  let s = String(raw ?? '')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.\s]+|[-.\s]+$/g, '')
  if ([...s].length > MAX_STEM_CHARS) s = [...s].slice(0, MAX_STEM_CHARS).join('').replace(/[-.\s]+$/, '')
  if (!s || s === '.' || s === '..' || WINDOWS_RESERVED.test(s)) return ''
  return s
}

// toDataUrl 参考图统一成 data URL：data: 直通；否则按工作区解析成文件读出。
// 找不到/过大如实报错——不静默降级成文生图（V4 同口径）。
async function toDataUrl(ref, cwd) {
  const value = String(ref || '').trim()
  if (!value) throw new ToolArgsError(['ref_images 含空项'])
  if (/^data:image\//i.test(value)) return value
  const abs = isAbsolute(value) ? value : join(cwd, ...value.split(/[\\/]+/))
  let info
  try {
    info = await stat(abs)
  } catch {
    throw new Error(`参考图不存在: ${value}`)
  }
  if (!info.isFile()) throw new Error(`参考图不是文件: ${value}`)
  if (info.size > MAX_REF_BYTES) throw new Error(`参考图超过 8MB 上限: ${value}`)
  const mime = IMAGE_MIME[abs.toLowerCase().slice(abs.lastIndexOf('.'))] || ''
  if (!mime) throw new Error(`参考图不是图片（支持 png/jpg/jpeg/webp/gif/bmp）: ${value}`)
  return `data:${mime};base64,${(await readFile(abs)).toString('base64')}`
}

// writeUnique 落一张图：同名已存在不覆盖，依次试 -2、-3…；用 'wx' 独占创建，
// 并发下也不会盖掉别人刚写的文件。
async function writeUnique(dir, stem, ext, buffer) {
  for (let attempt = 1; ; attempt++) {
    const file = join(dir, attempt === 1 ? `${stem}.${ext}` : `${stem}-${attempt}.${ext}`)
    let handle
    try {
      handle = await open(file, 'wx')
    } catch (e) {
      if (e && e.code === 'EEXIST') continue
      throw e
    }
    try {
      await handle.writeFile(buffer)
    } finally {
      await handle.close()
    }
    return file
  }
}

const toSlash = (p) => p.split(sep).join('/')

// 连接类失败的指纹：引擎没启动 / 地址不对 / 中途断开。
const CONNECT_FAIL = /生图请求失败|fetch failed|ECONNREFUSED|ECONNRESET|ENOTFOUND|ECONNABORTED|ETIMEDOUT|UND_ERR|连不上/

// hostOf 引擎地址里给模型看的那一段：主机名:端口（不含路径，更不含任何 Key）。
function hostOf(baseUrl) {
  try { return new URL(String(baseUrl || '')).host } catch { return String(baseUrl || '').slice(0, 60) }
}

/**
 * enrichImageGenError 生图失败的回执带引擎名 / 地址 / 配置状态。
 * 2026-12-27 文学场自测（fbmy5f63tb-0）：引擎没启动时只回「生图请求失败: fetch
 * failed」——分不清是没配置还是没启动，模型只能让用户自己排查。连接类失败改写成
 * 「绑定的是谁、请求的哪里、底层原因码、怎么处理」；其它错误原样透传。
 */
export function enrichImageGenError(e, binding) {
  const msg = String((e && e.message) || e)
  if (!CONNECT_FAIL.test(msg)) return e
  const engine = binding && binding.engine
    ? `${binding.engine}${binding.model ? ` / ${binding.model}` : ''}`
    : '（未解析到引擎）'
  const cause = e && e.cause && e.cause.cause && (e.cause.cause.code || e.cause.cause.message)
  const detail = (cause ? `${cause}；` : '') + msg
  const err = new Error(`生图引擎没有在运行（或地址不对）：本会话生图能力绑定的是「${engine}」，请求地址 ${hostOf(binding && binding.baseUrl)}——连接失败（${detail}）。`
    + '处理：到 模型中心 → 引擎管理 启动该引擎后重试；绑错引擎到 模型中心 → 生图能力 改绑定。')
  err.cause = e
  return err
}

/**
 * Register image_gen in the agent scope that mounts this plugin.
 * @param ctx - agent-scoped services: tools, agents, workingDirectory.
 */
export function registerImageGenTool(ctx) {
  ctx.tools.register(defineTool({
    name: 'image_gen',
    description: 'Generate images (covers, scene illustrations, character art) with the image engine bound in '
      + '模型中心 → 生图能力 (the same chain the 绘梦 panel uses). Files land in the Session workspace under '
      + '.gaea/uploads/ and the receipt lists each file with its pixel size. Not for pictures that must carry '
      + 'text (diagrams, layouts): the text comes out garbled. When the image engine is not configured or not '
      + 'running, report that honestly instead of describing a picture in words.',
    parameters: PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => {
        const lines = value.files.map((f) => `- ${f.path}（${f.width}×${f.height}，${fmtBytes(f.bytes)}）`)
        const head = value.warning
          ? `已生成 ${value.files.length} 张，${value.warning}（${value.engine} / ${value.model}，${value.mode === 'img2img' ? '图生图' : '文生图'}）：`
          : `已生成 ${value.files.length} 张（${value.engine} / ${value.model}，${value.mode === 'img2img' ? '图生图' : '文生图'}）：`
        return [{ type: 'text', text: [head, ...lines, value.note || ''].filter(Boolean).join('\n') }]
      },
    },
    async execute(args, exec) {
      const violations = validateArgs(PARAMETERS, args)
      if (violations.length) throw new ToolArgsError(violations)
      if (exec.agent === undefined) throw new ToolContextUnavailableError('image_gen requires an agent Session')
      const prompt = String(args.prompt || '').trim()
      if (!prompt) throw new ToolArgsError(['image_gen requires a non-empty prompt'])
      const count = args.n === undefined ? 1 : Number(args.n)
      if (!Number.isInteger(count) || count < 1 || count > 4) throw new ToolArgsError(['n 应为 1..4 的整数'])
      if (args.denoise !== undefined && !(Number(args.denoise) >= 0 && Number(args.denoise) <= 1)) throw new ToolArgsError(['denoise 应在 0..1 之间'])
      const refs = Array.isArray(args.ref_images) ? args.ref_images.map((x) => String(x ?? '').trim()).filter(Boolean) : []
      if (refs.length > 4) throw new ToolArgsError(['ref_images 最多 4 张'])

      const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      exec.signal.throwIfAborted()
      const outDir = join(cwd, ...UPLOADS_DIR)
      const binding = await bindingView(ctx)

      let note = ''
      let initImage = ''
      if (refs.length) {
        if (binding.type !== 'comfyui') {
          throw new Error(`参考图（图生图）当前只有 ComfyUI 引擎支持；本会话生图能力绑定的是「${binding.engine}」。`
            + '到模型中心把生图能力切到 ComfyUI，或去掉 ref_images 走文生图。')
        }
        initImage = await toDataUrl(refs[0], cwd)
        if (refs.length > 1) note = `ref_images 给了 ${refs.length} 张，只有第一张作垫底图。`
      }

      await mkdir(outDir, { recursive: true })
      const stem = sanitizeStem(args.name)
      const files = []
      let out
      try {
        out = await runGeneration(ctx, {
          prompt,
          negative: args.negative,
          count,
          model: args.model,
          size: args.size,
          seed: args.seed,
          loras: typeof args.lora === 'string' && args.lora.trim() ? args.lora.split(/[,，]/).map((x) => x.trim()).filter(Boolean).slice(0, 6) : [],
          mode: initImage ? 'img2img' : 'txt2img',
          initImage,
          denoise: args.denoise,
        }, {
          signal: exec.signal,
          onImage: async (buffer) => {
            const { ext } = sniffImageType(buffer)
            const real = sniffImageSize(buffer) || {}
            const file = await writeUnique(outDir, stem || `gen-${Date.now()}`, ext, buffer)
            files.push({
              path: toSlash(relative(cwd, file)),
              width: real.width || 0,
              height: real.height || 0,
              bytes: buffer.length,
            })
          },
        })
      } catch (e) {
        throw enrichImageGenError(e, binding)
      }

      if (!note) {
        note = stem && /第\d{1,4}章/.test(stem)
          ? '文件名含「第N章」：阅读页会把它自动配对为该章插图。'
          : '挂到章节：文件名含「第N章」会自动配对为该章插图；或在章节文件头 front-matter 写 `插图:` 清单（工作区相对路径）。'
      }
      return {
        engine: out.binding.engine,
        model: out.binding.model,
        mode: initImage ? 'img2img' : 'txt2img',
        files,
        ...(out.warning ? { warning: out.warning } : {}),
        note,
      }
    },
  }))
}
