// llama-proc.js — 自管 Llama 引擎（llama-server，8124）进程生命周期：规格与三个口；生命周期在
// engine-proc.js（拉起 / 幂等 / 就绪等待 / 两级停止）。
//
// 来历（2026-12-22，用户令「接入llama引擎」）：V5 的引擎注册表里 llama 一直只有卡位没有托管
// 也没有对话路由（注册表注释「strata/llama 进程托管待后续同构迁入」）。本件与对话路由
// （profile 补丁 llm-pi-ai-llama）同批落地，把 llama 做成 whirl 同款的「托管卡 + 路由」完整接入。
// V4 蓝本：internal/app/qwen35_proc.go（llamaProfiles 两档 + llamaServerArgs 纯函数逐条迁移）。
//
// 口径（V4 对齐）：
//   - 装机：C:\AI\gaea-OCR\uocr2-llama（GAEA_LLAMA_ROOT 可覆写）——bin\llama-server.exe
//     （GAEA_LLAMA_BIN 可指定确切 exe；官方 ggml-org/llama.cpp v1.3.0〔构建 b13865，Vulkan〕，
//     2027-01-02 自 b13598 换装——bench 结论与换装法见 docs/gaea-vendor-roster.md「本地推理引擎」，
//     旧件留 bin-1.2.0-b13598 作回退位；对话 8124 与嵌入 8741 / 精排 8742 共用这一个 exe）；
//     模型统一根 C:\AI\models（单副本原则——qwen35 档与 WHIRL 8126 服务同一份 GGUF）。
//   - 两档（llamaServerArgs 纯函数，V4 llamaServerArgs 逐条迁移；旗面对 v1.3.0 b13865 的 help 复核过，与 b13598 同名同义）：
//     qwen35 = Qwen3.6-35B MTP-r2 whirlfix2 + mmproj 识图，ctx 32768，服务级 --reasoning off
//     （V4 现役语义：缺省不思考，显式开走请求 chat_template_kwargs.enable_thinking）；
//     qwen4 = **无限制版**（2026-12-22 用户令）HauhauCS Aggressive Q4_K_P 单文件 42.8 GB
//     （与 qwen35 同家同款量化命名；官方 UD-Q4_K_M 已按用户令删除，2026-12-22），
//     MTP 头内嵌（Qwen 2026-12 新版权重，--spec-type draft-mtp 深度 2〔README 通用档〕，
//     无外挂 draft），ctx 131072，思考原生（--reasoning auto + --reasoning-format deepseek
//     + 官方思考套件采样旗面）。引擎升级 b13598（1.2.0-dev，2026-12-22 release）后
//     qwen4 双路径真机验通（route-probe：high=思考块在场、默认=纯 text）。
//   - 拉起：--host 127.0.0.1 --port 8124 --jinja -m <GGUF> -ngl 99 --ctx-size <档位> --reasoning
//     <off|auto> -np 1 --cache-reuse 256 --alias <档位 id>（路由模型 id = --alias）+ 档位附加
//     项；cwd = bin 目录（DLL 同驻）。
//   - 就绪：轮询 /v1/models 至多 900 秒（START_WAIT_MS；35B 加载慢，D 盘 USB 冷装 42.8GB
//     实测 260–360s，300s 必超时），超时自动停并如实报。
//   - 协议：OpenAI /v1 免鉴权（引擎不校验），对话路由行必须带占位 headers.Authorization
//     （2026-12-22 规矩，check-patch-yaml 守）；思考档线格式 qwen-chat-template
//     （enable_thinking），对引擎实测后才声明。
// 与 V4 的偏离（声明）：空闲自动停（idle reaper）不做——V4 的 TouchEngine 来自其自研聊天链，
// V5 对话走 DSH pi-ai 路由，宿主侧看不到请求无法记账；停止一律面板显式操作。
// 内存事实：63.6 GB 机器上 WHIRL（约 40 GB，128K ctx）与本引擎 qwen35 档（实测就绪 19.2s，
// ctx 32K 较小，约 19 GB）可并存（2026-12-22 真机同跑验过）；qwen4 档 42.8 GB + 128K 独跑
// （真机验通 46.5s 就绪）——跑它之前先停 WHIRL（llamaStart 的互斥卫会拦，见下）。两份 35B
// 全驻会顶满物理内存进页面文件，长留二选一，验证完就停。
import { accessSync, constants as fsConstants } from 'node:fs'
import http from 'node:http'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { createEngineProc, claimStart, releaseStart, engineOccupied, inflightStart, conflictResult } from './engine-proc.js'

export const LLAMA_PORT = 8124
const PROBE_TIMEOUT_MS = 1500
// D 盘（USB 硬盘）冷装 42.8GB 实测 260–360s，300s 必超时（2026-12-25 联接挪移后钉死）——给 900s
const START_WAIT_MS = 900 * 1000
// 导出给回归真断言（此前测试拿档位数冒充「启动等待」断言，改错也照样绿——2026-12-26 审计）。
export const LLAMA_START_WAIT_MS = START_WAIT_MS
const LOG_FILE = join(tmpdir(), 'gaea-voice-v2', 'llama-server.exe.log')
const MODELS_ROOT_DEFAULT = 'C:\\AI\\models'

// V4 llamaProfiles（qwen35_proc.go）逐档迁移：ctx / reasoning / spec / mmproj / 采样。
export const LLAMA_PROFILES = [
  {
    id: 'qwen35',
    label: 'qwen3.6-35b-a3b-mtp（自管 llama）',
    modelDir: 'qwen35-uncensored',
    modelFile: 'Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_P-MTP-r2-whirlfix2.gguf',
    mmproj: 'mmproj-Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-f16.gguf',
    ctxSize: 32768,
    reasoning: 'off', // V4：服务级关思考，显式开走请求 chat_template_kwargs
    specType: 'draft-mtp', // MTP 内嵌于 GGUF（whirl 同款），无外挂 draft 文件
    specDraftNMax: 3,
  },
  {
    id: 'qwen4',
    label: 'qwen4-35b-a3b 无限制 + MTP（自管 llama）',
    // 2026-12-22 用户令换无限制版：HauhauCS Aggressive（与 qwen35 whirlfix2 同家同款
    // 量化命名），单文件 GGUF、MTP 头内嵌（Qwen 2026-12 新版 MTP 权重）——无外挂
    // draft 文件，--spec-type draft-mtp 即可；README 通用档建议 draft 深度 2（编码 3）。
    // 官方 UD-Q4_K_M（35.5 GB）已按用户令删除（2026-12-22）。ctx 262144：原生 1M 在
    // 本机装不下（KV f16 ~25KB/token，1M=25GB + 权重 42.8GB > 63.6GB 物理）——256K
    // 是 f16 KV 不降质的最大安全档（KV 6.4GB，独跑合计 ~51GB，实测 2026-12-22）。
    modelDir: 'qwen4-35b-a3b-gguf\\HauhauCS-Aggressive',
    modelFile: 'Qwen4-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_P.gguf',
    mmproj: 'mmproj-Qwen4-35B-A3B-Uncensored-HauhauCS-Aggressive-f16.gguf',
    ctxSize: 262144,
    reasoning: 'auto', // 思考原生：模板缺省开思考；关思考走请求 enable_thinking=false（README 同口径）
    reasoningFormat: 'deepseek', // 思考进 message.reasoning_content
    specType: 'draft-mtp', // MTP 头内嵌于 GGUF（无外挂 draft）
    specDraftNMax: 2, // README：通用/创作 2、编码 3——本档默认通用档
    samplingArgs: '--temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0 --presence-penalty 0.0',
  },
]

function exists(path) {
  if (!path) return false
  try {
    accessSync(path, fsConstants.F_OK)
    return true
  } catch {
    return false
  }
}

const root = () => (process.env.GAEA_LLAMA_ROOT || 'C:\\AI\\gaea-OCR\\uocr2-llama').trim()

/**
 * 装机解析（纯函数，测试直接调）：exe 与各档位 GGUF / mmproj / draft 的路径与在位情况。
 * @param rootEnv - Llama 装机根。
 * @param env - 环境变量（GAEA_LLAMA_BIN 覆写确切 exe；GAEA_LLAMA_MODELS 覆写模型根）。
 * @param modelsRoot - 模型统一根（缺省 C:\AI\models；测试传临时目录）。
 */
export function resolveInstall(rootEnv, env = process.env, modelsRoot = String(env.GAEA_LLAMA_MODELS || '').trim() || MODELS_ROOT_DEFAULT) {
  const binDir = join(rootEnv, 'bin')
  const bin = String(env.GAEA_LLAMA_BIN || '').trim() || join(binDir, 'llama-server.exe')
  const profiles = LLAMA_PROFILES.map((p) => {
    const dir = join(modelsRoot, p.modelDir)
    const model = join(dir, p.modelFile)
    const mmproj = p.mmproj ? join(dir, p.mmproj) : ''
    const draft = p.draftModel ? join(dir, p.draftModel) : ''
    return {
      id: p.id,
      label: p.label,
      model,
      modelExists: exists(model),
      mmproj: exists(mmproj) ? mmproj : null, // 缺文件降级纯文本启动（V4 同口径）
      draft: exists(draft) ? draft : null,
    }
  })
  return { root: rootEnv, binDir, bin, binExists: exists(bin), modelsRoot, profiles, log: LOG_FILE }
}

export function llamaPaths() {
  return resolveInstall(root())
}

function getJson(pathname) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: LLAMA_PORT, path: pathname, timeout: PROBE_TIMEOUT_MS }, (res) => {
      let body = ''
      res.on('data', (c) => { body += c })
      res.on('end', () => {
        try { resolve(JSON.parse(body)) } catch (e) { reject(e) }
      })
    })
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
    req.on('error', reject)
  })
}

/** /v1/models 应答 = 就绪；served id 取首个（llama-server 单档位服务）。 */
async function probe() {
  const doc = await getJson('/v1/models')
  const served = (doc && Array.isArray(doc.data) ? doc.data : []).map((m) => m && m.id).filter(Boolean)
  if (!served.length) return null
  return { served, activeProfile: profileFromServed(served) }
}

// served id（= --alias，或未设 alias 时的 GGUF 绝对路径）映射回档位 id（V4 llamaProfileFromModels 简化）。
// 导出供回归测试；probe 与 status 经它报 activeProfile。
export function profileFromServed(served) {
  for (const id of served) {
    const norm = String(id).toLowerCase().trim()
    if (!norm) continue
    for (const p of LLAMA_PROFILES) {
      const base = p.modelFile.replace(/\.gguf$/i, '').toLowerCase()
      for (const candidate of [p.id, base]) {
        if (norm.includes(candidate)) return p.id
      }
    }
  }
  return ''
}

/**
 * 启动计划（纯函数，测试直接调）：程序 / 参数 / cwd，V4 llamaServerArgs 逐条迁移。
 * @param profileId - 档位 id（qwen35 / qwen4）。
 * @param paths - resolveInstall 的返回。
 */
export function buildCommand(profileId, paths) {
  const p = LLAMA_PROFILES.find((x) => x.id === (profileId || '').trim())
  if (!p) {
    return { problem: { reason: 'unknown-model', error: `未知档位 ${profileId}（可选 ${LLAMA_PROFILES.map((x) => x.id).join('/')}）` }, paths }
  }
  if (!paths.binExists) {
    return { problem: { reason: 'bin-not-found', error: `llama-server.exe 缺失（${paths.bin}）` }, paths }
  }
  const inst = paths.profiles.find((x) => x.id === p.id)
  if (!inst || !inst.modelExists) {
    return { problem: { reason: 'model-not-found', error: `档位 GGUF 缺失（${inst ? inst.model : p.modelDir + '\\' + p.modelFile}）` }, paths }
  }
  const args = [
    '--host', '127.0.0.1', '--port', String(LLAMA_PORT), '--jinja',
    '-m', inst.model, '-ngl', '99',
    '--ctx-size', String(p.ctxSize),
    '--reasoning', p.reasoning || 'off',
    '-np', '1', '--cache-reuse', '256',
    // 本机 A/B（2026-12-22，qwen35 + 14K-token 提示，b13598）：-cram 0 是主赢——
    // RAM 侧提示缓存（默认 8192MiB）在 UMA 上就是显存池的重复占驻，关掉后冷启动
    // 26.9s→9s、暖响应 4.5s→0.6–1.7s、PP 447→1160 tok/s；-ub 2048 白捡 ~15% PP
    // （8060S 社区同口径， discussion #31839）。-ctxcp 0 反而破坏暖缓存命中，不采。
    '-cram', '0', '-ub', '2048', '-b', '2048',
    '--alias', p.id,
  ]
  if (p.reasoningFormat) args.push('--reasoning-format', p.reasoningFormat)
  if (p.specType) {
    args.push('--spec-type', p.specType)
    if (inst.draft) args.push('-md', inst.draft, '--spec-draft-ngl', '99')
    if (p.specDraftNMax > 0) args.push('--spec-draft-n-max', String(p.specDraftNMax))
  }
  if (inst.mmproj) args.push('--mmproj', inst.mmproj)
  if (p.samplingArgs) args.push(...p.samplingArgs.split(/\s+/))
  return { program: paths.bin, args, cwd: dirname(paths.bin), paths }
}

// engine-proc 的 command() 不带参——在途档位记在这里（llamaStart 时落定，缺省 qwen35）。
let stateProfile = ''

const proc = createEngineProc({
  id: 'llama',
  label: 'Llama',
  port: LLAMA_PORT,
  processName: /llama-server\.exe/i,
  paths: llamaPaths,
  command: () => buildCommand(stateProfile || 'qwen35', llamaPaths()),
  probe,
  logFile: LOG_FILE,
  startWaitMs: START_WAIT_MS,
})

export async function llamaStatus() {
  const s = await proc.status()
  return { ...s, profiles: LLAMA_PROFILES.map((p) => ({ id: p.id, label: p.label })), activeProfile: (s.facts && s.facts.activeProfile) || '' }
}

// 互斥卫（2026-12-26 审计定稿）：Qwenox ↔ Llama 全档互拦；WHIRL 只拦 qwen4 档（42.8GB +
// 128K KV 与 WHIRL 约 40GB 同驻约 91GB）——qwen3.6 档约 19GB，与 WHIRL 可同跑。卫 = 端口
// 探活 + 在途登记（engine-proc.js engineOccupied）：只探 8731 的话，Qwenox 加载的那几分钟
// （start_win.sh 引擎加载完才起 API）整段是盲窗。
export async function llamaStart(profileId) {
  const want = (profileId || '').trim() || 'qwen35'
  // 另一档正在加载时换档：不并进同一次拉起（否则回执会把这个档的名贴到那次拉起上）。
  const pending = inflightStart('llama')
  if (pending && pending.profile && pending.profile !== want) {
    return { ok: false, started: false, reason: 'starting', error: `Llama 的 ${pending.profile} 档正在启动——等它就绪或点「停止」后再换 ${want} 档` }
  }
  claimStart('llama', want) // 先登记再过卫：两边同时点启动时至少一边会被拦
  let blocked = null
  try {
    const qwenox = await engineOccupied('qwenox')
    if (qwenox) blocked = conflictResult(qwenox, '两份 35B 同驻会顶满物理内存，先停 Qwenox 再启动本档')
    if (!blocked && want === 'qwen4') {
      const whirl = await engineOccupied('whirl')
      if (whirl) blocked = conflictResult(whirl, 'qwen4 档（42.8GB + 128K KV）与 WHIRL（约 40GB）同驻约 91GB，超过物理内存——先停 WHIRL，或改启动 qwen3.6 档（可与 WHIRL 同跑）')
    }
  } catch (e) {
    blocked = { ok: false, started: false, reason: 'engine-conflict', error: `互斥检查失败：${String((e && e.message) || e)}` }
  }
  if (blocked) {
    releaseStart('llama')
    return blocked
  }
  stateProfile = want
  return proc.start(want).then((r) => ({ ...r, profile: want, activeProfile: (r.facts && r.facts.activeProfile) || want }))
}

export const llamaStop = () => proc.stop()
