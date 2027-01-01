// qwenox-proc.js — Qwenox 引擎进程托管（engine-proc.js 核上的规格，llama-proc.js 同构）。
//
// 来历（2026-12-25）：用户令「把 Qwenox 接入 gaea」。Qwenox（Laika/Qwenox fork，
// AGPL-3.0）是 Strix Halo 上的 ROCm/HIP 推理引擎，Windows 原生，直接吃 GGUF
//（官方目标格式即 Unsloth 系 UD-Q4_K_XL）——本机实测同一份 Heretic GGUF 比现役
// llama.cpp 预填快 ~2.2×、decode 快 ~25%（见 2026-12-25 progress）。运行包在
// C:\AI\gaea-ENGINES\qwenox\pkg\qwenox-0.1.9-win64（fork 补丁 start_win.sh：
// 64GB 级内存闸自适应 + tokenizer 包内兜底，FORK-NOTES.md 在 C:\AI\qwenox-src）。
//
// 2027-01-01 引擎升级（用户令「优化升级，速度至少提高 20%」）：fork 合并上游 main
// 8c07c72（merge 08841ab——128K 预填充优化 / MTP 验证投影与专家复用 / Q2 草稿粗筛
// QWENOX_DRAFT_Q2 / 草稿 K/V 漏写修复〔正中 UD-Q4_K_XL+BF16 MTP〕/ DENSE_SHADOW
// 增量预填缓存 / QSA 4096 加速），经 TheRock windows gfx1151 10.1.0（E:\therock-…）
// 在 fork 仓库重编译，exe 原位换装进运行包（版本仍报 0.1.9、build 哈希随 fork）。
// 换装对照与生产旋钮结论见 2027-01-01 progress 与 FORK-NOTES「2027-01-01 合并」节。
//
// 与 llama-proc 的结构差：
//   - Qwenox 不是单 exe 带参：经 fork 版 start_win.sh（bash）拉起引擎
//    （qwenox-engine-win.exe，行协议 8730）+ API（qwenox-win.exe，OpenAI 兼容
//     8731）两个子进程；托管登记的是 bash PID，taskkill /T 整树带走；8730 引擎
//     孤儿由 qwenoxStop 的第二端口兜底补杀。
//   - 思考控制走请求体顶层 enable_thinking / reasoning_effort（Qwenox 不解析
//     llama.cpp 的 chat_template_kwargs——2026-12-25 源码+实测双向钉死），路由行
//     用 pi-ai 的 openai 思考格式（顶层 reasoning_effort）。
//   - 内存互斥（2026-12-26 审计定稿，三份 proc 同口径）：Qwenox ↔ Llama（全档）、Qwenox ↔
//     WHIRL 互拦——三份都是 35B 级驻留，两份同驻顶满物理内存。卫 = 端口探活 + 在途登记
//     （engine-proc.js engineOccupied）：本件的 API 8731 要等引擎加载完才起，别的引擎只探
//     端口在本件加载的几分钟里是盲窗，所以在途登记是主、端口是辅（外部手起的实例靠它）。
import { createEngineProc, listenerPidFromNetstat, claimStart, releaseStart, engineOccupied, conflictResult } from './engine-proc.js'
import { exec } from 'node:child_process'
import http from 'node:http'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export const QWENOX_PORT = 8731
// 引擎行协议口（start_win.sh 先起引擎、引擎就绪后才起 API）。
export const QWENOX_ENGINE_PORT = 8730
// 互斥卫要探的两个口（与 engine-proc.js ENGINE_PORTS 同源；导出给回归与脚本读）。
export const QWENOX_CONFLICT_PORTS = [
  { port: 8124, name: 'Llama' },
  { port: 8126, name: 'WHIRL' },
]
const PROBE_TIMEOUT_MS = 1500
const START_WAIT_MS = 600_000 // C: NVMe 上 Heretic 36.2GB 冷装 + 首次 repack ~20s，实测 ≤2 分钟；USB 盘档位留余量
// 导出给回归真断言（此前测试拿档位数冒充「启动等待 600s」的断言——2026-12-26 审计）。
export const QWENOX_START_WAIT_MS = START_WAIT_MS
const LOG_FILE = join(tmpdir(), 'gaea-voice-v2', 'qwenox-start.log')
const ROOT_DEFAULT = 'C:\\AI\\gaea-ENGINES\\qwenox'

// 单档位（后续 hgn 原生权重等档在这里扩）。
export const QWENOX_PROFILES = [
  {
    id: 'qwen4-heretic',
    label: 'qwen4-35b-a3b Heretic v3（Qwenox 自管）',
    // OS-Software/Qwen4-35B-A3B-Uncensored-Heretic-v3-GGUF 的 v3 UD-Q4_K_XL
    // （SHA256 对 HF LFS oid 逐字节过，2026-12-25）。ctx 262144 与现役 llama 档同口径；
    // KV q8 + 分页池 524288（fork start_win.sh 的 64GB 级自适应压回值——2026-12-25 KV 池
    // 400 批由 262144 提到 524288；service.conf 默认 1048576，经它钳下来）。
    ggufDir: 'C:\\AI\\models\\qwen4-35b-a3b-gguf\\Heretic-v3',
    ggufFile: 'Qwen4-35B-A3B-Uncensored-Heretic-v3-UD-Q4_K_XL-00001-of-00002.gguf',
    ctxSize: 262144,
  },
]

const root = () => (process.env.GAEA_QWENOX_ROOT || ROOT_DEFAULT).trim()

/** bash.exe 解析：fork 的 start_win.sh 是 Git Bash 脚本（环境变量优先）。
 *  规范路径都不在时回落 PATH 上的 bash——在位与否由 resolveInstall 查 PATH 如实报
 *  （此前回 'bash' 时恒报在位，真缺 bash 要到 spawn ENOENT 才露头，文案还不如
 *  bash-not-found 有用——2026-12-26 审计）。 */
export function resolveBash(env = process.env) {
  const candidates = [
    String(env.GAEA_QWENOX_BASH || '').trim(),
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files\\Git\\usr\\bin\\bash.exe',
  ]
  for (const c of candidates) if (c && existsSync(c)) return c
  return 'bash' // PATH 兜底
}

// PATH 上找 bash.exe（同步、按 PATH 串缓存——resolveInstall 在每次 status 里都跑）。
// 导出给回归：规范路径都不在的机器上，PATH 兜底的在位与否要如实报。
const pathCache = new Map()
export function bashOnPath(env) {
  const key = String(env.Path || env.PATH || '')
  if (pathCache.has(key)) return pathCache.get(key)
  let hit = ''
  for (const dir of key.split(';')) {
    const d = dir.trim().replace(/^"|"$/g, '')
    if (d && existsSync(join(d, 'bash.exe'))) { hit = join(d, 'bash.exe'); break }
  }
  pathCache.set(key, hit)
  return hit
}

/**
 * 装机解析（纯函数，测试直接调）：bash / 运行包 / 档位 GGUF 的路径与在位情况。
 * @param rootEnv - Qwenox 运行包根（缺省 C:\AI\gaea-ENGINES\qwenox）。
 * @param env - 环境变量（GAEA_QWENOX_ROOT 覆写根；GAEA_QWENOX_BASH 覆写 bash）。
 */
export function resolveInstall(rootEnv = root(), env = process.env) {
  const pkg = join(rootEnv, 'pkg', 'qwenox-0.1.9-win64')
  const bash = resolveBash(env)
  const profiles = QWENOX_PROFILES.map((p) => {
    const model = join(p.ggufDir, p.ggufFile)
    return { id: p.id, label: p.label, model, modelExists: existsSync(model) }
  })
  return {
    root: rootEnv,
    pkg,
    pkgExists: existsSync(join(pkg, 'start_win.sh')),
    bash,
    bashExists: bash !== 'bash' ? existsSync(bash) : !!bashOnPath(env),
    profiles,
  }
}

export function qwenoxPaths() {
  return resolveInstall(root())
}

function getJson(pathname) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: QWENOX_PORT, path: pathname, timeout: PROBE_TIMEOUT_MS }, (res) => {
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

/** /health 应答 = 就绪；served 取 /v1/models 的模型 id（Qwenox 恒 Qwen4-35B-A3B）。 */
async function probe() {
  const health = await getJson('/health')
  if (!health || health.status !== 'ok') return null
  let served = []
  try {
    const doc = await getJson('/v1/models')
    served = (doc && Array.isArray(doc.data) ? doc.data : []).map((m) => m && m.id).filter(Boolean)
  } catch { /* health 已 ok，models 列表取不到不挡就绪 */ }
  return { served: served.length ? served : [String(health.model || '')].filter(Boolean), version: health.version || '', build: health.build || '', activeProfile: profileFromServed(served) }
}

// served id 映射回档位 id（导出供回归测试；Qwenox 单档，按模型名认）。
export function profileFromServed(served) {
  for (const id of served) {
    const norm = String(id).toLowerCase().trim()
    if (norm && norm.includes('qwen4-35b-a3b')) return 'qwen4-heretic'
  }
  return ''
}

/**
 * 启动计划（纯函数，测试直接调）：bash + fork 启动脚本 + 环境面。
 * 内存互斥卫不在本函数（它是异步探活），在 qwenoxStart() 里挡。
 */
export function buildCommand(profileId, paths) {
  const p = QWENOX_PROFILES.find((x) => x.id === (profileId || '').trim())
  if (!p) {
    return { problem: { reason: 'unknown-model', error: `未知档位 ${profileId}（可选 ${QWENOX_PROFILES.map((x) => x.id).join('/')}）` }, paths }
  }
  if (!paths.pkgExists) {
    return { problem: { reason: 'pkg-not-found', error: `Qwenox 运行包缺失（${paths.pkg}\\start_win.sh）——运行包应装在 ${paths.root}\\pkg\\`, paths } }
  }
  if (!paths.bashExists) {
    return { problem: { reason: 'bash-not-found', error: '找不到 bash.exe（Git Bash）——设 GAEA_QWENOX_BASH 指向确切 bash', paths } }
  }
  const inst = paths.profiles.find((x) => x.id === p.id)
  if (!inst || !inst.modelExists) {
    return { problem: { reason: 'model-not-found', error: `档位 GGUF 缺失（${inst ? inst.model : p.ggufDir + '\\' + p.ggufFile}）`, paths } }
  }
  const env = {
    ...process.env,
    WEIGHTS: 'gguf',
    GGUF_FILE: inst.model, // 首分卷；其余分卷同目录由 start_win.sh 核齐
    GGUF_MTP_FILE: '', // Heretic GGUF 内嵌 MTP 头，MTP=1 自动启用
    GGUF_VISION_FILE: '',
    MTP: '1',
    // 并行路数钉 4（生产口径）：fork bash 缺省 1 是单会话口径；两支 250K 级长会话
    // 并发不互挤要 4 路共享 524288 池（现役托盘实例即 conf 默认 4，2027-01-01 对齐）。
    PARALLEL: '4',
    API_HOST: '127.0.0.1',
  }
  // 日志重定向在命令行里做（pipe-ignore 模式）：外层 bash 即刻 exec 成启动脚本，
  // 输出全量落 LOG_FILE；引擎/API 自身日志另见运行包 logs\。
  const logRedirect = LOG_FILE.replace(/\\/g, '/')
  return { program: paths.bash, args: ['-c', `exec bash start_win.sh >> "${logRedirect}" 2>&1`], cwd: paths.pkg, env, paths }
}

// engine-proc 的 command() 不带参——在途档位记在这里（单档恒 qwen4-heretic）。
let stateProfile = ''

const proc = createEngineProc({
  id: 'qwenox',
  label: 'Qwenox',
  port: QWENOX_PORT,
  processName: /bash\.exe/i,
  cmdlineMarks: ['start_win.sh'],
  paths: qwenoxPaths,
  command: () => buildCommand(stateProfile || 'qwen4-heretic', qwenoxPaths()),
  probe,
  logFile: LOG_FILE,
  startWaitMs: START_WAIT_MS,
  stdio: 'pipe-ignore', // MSYS bash 不能吃父进程的文件 fd（见 engine-proc 注记），日志走命令行重定向
})

export async function qwenoxStatus() {
  const s = await proc.status()
  return { ...s, profiles: QWENOX_PROFILES.map((p) => ({ id: p.id, label: p.label })), activeProfile: (s.facts && s.facts.activeProfile) || '' }
}

export async function qwenoxStart(profileId) {
  const want = (profileId || '').trim() || 'qwen4-heretic'
  claimStart('qwenox', want) // 先登记再过卫：两边同时点启动时至少一边会被拦
  let blocked = null
  try {
    for (const other of ['llama', 'whirl']) {
      const occ = await engineOccupied(other)
      if (occ) {
        blocked = conflictResult(occ, '两份 35B 同驻会顶满物理内存，先在引擎管理页停掉它再启动 Qwenox')
        break
      }
    }
  } catch (e) {
    blocked = { ok: false, started: false, reason: 'engine-conflict', error: `互斥检查失败：${String((e && e.message) || e)}` }
  }
  if (blocked) {
    releaseStart('qwenox')
    return { ...blocked, paths: qwenoxPaths() }
  }
  stateProfile = want
  return proc.start(want).then((r) => ({ ...r, profile: want, activeProfile: (r.facts && r.facts.activeProfile) || want }))
}

/** 两级停止的第三兜底：引擎行协议口 8730 的孤儿（bash 树没带走它时）。 */
export const qwenoxStop = async () => {
  const r = await proc.stop()
  const out = await new Promise((resolve) => {
    exec('netstat -ano -p tcp', { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      const pid = err ? null : listenerPidFromNetstat(String(stdout || ''), QWENOX_ENGINE_PORT)
      if (!pid) return resolve(r)
      exec(`taskkill /PID ${pid} /T /F`, { windowsHide: true }, () => resolve({ ...r, engineOrphanKilled: pid }))
    })
  })
  return out
}
