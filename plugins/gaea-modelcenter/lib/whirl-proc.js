// whirl-proc.js — 自管 WHIRL 引擎（Windows HIP 推理，8126）进程生命周期。
// V4 internal/app/whirl_proc.go 的 node 移植（首迁单引擎，llama/strata 同构后续）。
//
// 口径（V4 对齐）：
//   - 拉起：whirl-server.exe（默认装机位 C:\AI\gaea-ENGINES\whirl，GAEA_WHIRL_PATH
//     可覆写）+ <模型 GGUF> --port 8126 --balance -np 1 --alias qwen35_whirl
//     [--mmproj <vision 编码器，缺文件降级纯文本启动>]；cwd=装机根（DLL 同驻）。
//   - 就绪：轮询 /v1/models 至多 300 秒（35B 加载慢），超时自动停并如实报。
//   - 停止：先杀本宿主登记的进程树，再兜底杀 8126 端口监听 PID（外部启动的
//     实例也能停）；至多 5 秒确认。
//   - 协议：OpenAI /v1 免鉴权（引擎不校验）。但 pi-ai 不发没有凭据的请求——对话路由行
//     （profile 补丁的 llm-pi-ai-whirl）必须带占位 headers.Authorization，否则对话报
//     「No API key for provider: whirl」且请求不出宿主（2026-12-22 用户报 whirl 不可用，
//     根因即此；check-patch-yaml 守这一条，scripts/route-probe.mjs 验路由）。路由模型
//     id = --alias（qwen35_whirl）；路由常驻模型选择器，与引擎是否在跑无关。
// 与 V4 的偏离（声明）：空闲自动停（idle reaper）不做——V4 的 TouchEngine 来自
// 其自研聊天链的每次调用，V5 对话走 DSH pi-ai 路由，宿主侧看不到请求无法记账；
// 停止一律面板显式操作或宿主重启（detached 进程不连坐）。
// 2026-12-22：生命周期已收进 lib/engine-proc.js（Breeze 进托管位时新建，带假引擎回归
// scripts/host-smoke/breeze-proc.test.mjs）；本件是它之前的同构件，下次动时迁到那上面。
// 2026-12-26 审计：补内存互斥卫（此前这一侧没有任何卫——Qwenox（36.2GB）或 llama qwen4 档
// （42.8GB + 128K KV）在跑时点 WHIRL「启动」直接拉起，合计 76–91GB > 63.6GB 物理）。卫与
// llama-proc / qwenox-proc 同口径：Qwenox ↔ WHIRL 互拦；Llama 只拦 qwen4 档（qwen3.6 档
// 约 19GB，与本引擎可同跑——2026-12-22 真机）；端口探活 + 在途登记（engine-proc.js）。
import { spawn, exec } from 'node:child_process'
import { accessSync, closeSync, constants as fsConstants, mkdirSync, openSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { claimStart, releaseStart, engineOccupied, conflictResult } from './engine-proc.js'
import { llamaStatus } from './llama-proc.js'

const WHIRL_ROOT = (process.env.GAEA_WHIRL_PATH || 'C:\\AI\\gaea-ENGINES\\whirl').trim()
const WHIRL_BIN = join(WHIRL_ROOT, 'whirl-server.exe')
export const WHIRL_PORT = 8126
const MODELS_ROOT = 'C:\\AI\\models'
const START_WAIT_MS = 300 * 1000
const STOP_WAIT_MS = 5 * 1000
const PROBE_TIMEOUT_MS = 1500

export const WHIRL_PROFILES = [
  {
    id: 'qwen35_whirl',
    label: 'qwen3.6-35b-a3b-mtp（WHIRL）',
    modelDir: 'qwen35-uncensored',
    modelFile: 'Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_P-MTP-r2-whirlfix2.gguf',
    mmproj: 'mmproj-Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-f16.gguf',
  },
]

function modelPath(p) {
  return join(MODELS_ROOT, p.modelDir, p.modelFile)
}

function mmprojPath(p) {
  const path = join(MODELS_ROOT, p.modelDir, p.mmproj)
  try {
    accessSync(path, fsConstants.F_OK)
    return path
  } catch {
    return '' // vision 编码器缺失：降级纯文本启动（V4 同口径）
  }
}

function exists(path) {
  try {
    accessSync(path, fsConstants.F_OK)
    return true
  } catch {
    return false
  }
}

function probe() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: WHIRL_PORT, path: '/v1/models', timeout: PROBE_TIMEOUT_MS }, (res) => {
      let body = ''
      res.on('data', (c) => { body += c })
      res.on('end', () => {
        try {
          const doc = JSON.parse(body)
          const ids = (doc.data || []).map((m) => m && m.id).filter(Boolean)
          resolve(ids.length ? ids : null)
        } catch {
          resolve(null)
        }
      })
    })
    req.on('timeout', () => { req.destroy(); resolve(null) })
    req.on('error', () => resolve(null))
  })
}

function tcpUp(timeoutMs = 800) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port: WHIRL_PORT })
    const done = (v) => { s.removeAllListeners(); s.destroy(); resolve(v) }
    s.once('connect', () => done(true))
    s.once('error', () => done(false))
    s.setTimeout(timeoutMs, () => done(false))
  })
}

function execOut(cmd) {
  return new Promise((resolve) => {
    exec(cmd, { windowsHide: true }, (err, stdout) => resolve(err ? '' : String(stdout || '')))
  })
}

async function portListenerPid() {
  const out = await execOut(`netstat -ano -p tcp | findstr ":${WHIRL_PORT}"`)
  for (const line of out.split(/\r?\n/)) {
    if (!line.includes('LISTENING')) continue
    const cols = line.trim().split(/\s+/)
    const pid = Number(cols[cols.length - 1])
    if (Number.isInteger(pid) && pid > 0) return pid
  }
  return null
}

// ── 单例状态：本宿主登记的进程 ─────────────────────────────────

const state = { pid: null, startedAt: 0, profile: '' }
// starting 进行中的拉起（幂等：模型加载的几分钟里再点「启动」复用同一次，
// 不再因「HTTP 未就绪」被误判成进程已死而拉起第二个实例抢端口/显存）。
let starting = null

export function whirlPaths() {
  const p = WHIRL_PROFILES[0]
  const mmproj = mmprojPath(p)
  return {
    root: WHIRL_ROOT,
    bin: WHIRL_BIN,
    binExists: exists(WHIRL_BIN),
    model: modelPath(p),
    modelExists: exists(modelPath(p)),
    mmproj: mmproj || null,
  }
}

export async function whirlStatus() {
  const [served, tcp] = await Promise.all([probe(), tcpUp()])
  return {
    port: WHIRL_PORT,
    tcp,
    running: tcp,
    ready: !!served,
    served: served || [],
    activeProfile: served ? profileFromServed(served) : '',
    owned: state.pid !== null,
    startedAt: state.startedAt ? new Date(state.startedAt).toISOString() : null,
    profiles: WHIRL_PROFILES.map((p) => ({ id: p.id, label: p.label })),
    paths: whirlPaths(),
  }
}

function profileFromServed(served) {
  const p = WHIRL_PROFILES[0]
  const base = p.modelFile.replace(/\.gguf$/i, '').toLowerCase()
  for (const id of served) {
    const norm = String(id).toLowerCase().trim()
    if (!norm) continue
    for (const candidate of [p.id, base]) {
      if (norm.includes(candidate)) return p.id
    }
  }
  return ''
}

// ownedAlive 本宿主登记的 PID 是否仍是本实例的 whirl-server.exe。只核进程名挡不住
// PID 复用：旧 PID 被系统分给另一个同名进程时 tasklist 照样认——再核命令行里的
// 启动标记（--port 8126 + 档位 GGUF 路径）才放行（2026-12-19 审计）。
async function ownedAlive() {
  if (!state.pid) return false
  const out = await execOut(`tasklist /FI "PID eq ${state.pid}" /FO CSV /NH`)
  if (!/whirl-server\.exe/i.test(out)) return false
  const cmdline = await execOut(`powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=${state.pid}').CommandLine"`)
  return cmdline.includes('--port') && cmdline.includes(String(WHIRL_PORT))
}

// whirlStart 幂等拉起（V4 whirlEnsure 语义：同端口一次一个档位；已在跑如实
// 返回不静默换模型）。先过内存互斥卫，再进原来的拉起流程。
export async function whirlStart(profileId) {
  if (starting) return starting
  claimStart('whirl', profileId) // 先登记再过卫：两边同时点启动时至少一边会被拦
  starting = whirlStartOnce(profileId).finally(() => {
    starting = null
    releaseStart('whirl')
  })
  return starting
}

/** 内存互斥卫：null = 放行；否则是拒启回执。 */
async function whirlConflict() {
  try {
    const qwenox = await engineOccupied('qwenox')
    if (qwenox) return conflictResult(qwenox, '两份 35B 同驻约 76GB，超过物理内存——先停 Qwenox 再启动 WHIRL')
    const llamaOcc = await engineOccupied('llama')
    if (!llamaOcc) return null
    // Llama 在跑或在途：qwen3.6 档（约 19GB）可同跑；qwen4 档不行。在途档位看登记，在跑的看 /v1/models。
    const profile = llamaOcc.how === 'starting' ? llamaOcc.profile : (await llamaStatus()).activeProfile
    if (profile === 'qwen35') return null
    return conflictResult({ ...llamaOcc, profile }, profile === 'qwen4'
      ? 'qwen4 档（42.8GB + 128K KV）与 WHIRL（约 40GB）同驻约 91GB，超过物理内存——先停 Llama，或改用它的 qwen3.6 档（可与 WHIRL 同跑）'
      : 'Llama 正在运行但档位认不出（未就绪或别名异常）——按装不下处理，先停 Llama 再启动 WHIRL')
  } catch (e) {
    return { ok: false, started: false, reason: 'engine-conflict', error: `互斥检查失败：${String((e && e.message) || e)}` }
  }
}

async function whirlStartOnce(profileId) {
  const p = WHIRL_PROFILES.find((x) => x.id === (profileId || '').trim()) || null
  if (!p) {
    return { ok: false, reason: 'unknown-model', profiles: WHIRL_PROFILES.map((x) => x.id), error: `未知档位 ${profileId}（可选 ${WHIRL_PROFILES.map((x) => x.id).join('/')}）` }
  }
  const conflict = await whirlConflict()
  if (conflict) return conflict
  if (state.pid !== null) {
    // 本宿主拉起过：确认还活着（登记的 PID 仍是 whirl-server 且 HTTP 已应答；
    // 加载期间 HTTP 未就绪不算死）
    const alive = await probe()
    if (alive) {
      return { ok: true, started: false, reason: 'already-running', served: alive, activeProfile: profileFromServed(alive) }
    }
    if (await ownedAlive()) {
      return { ok: false, started: false, reason: 'starting', error: 'WHIRL 仍在加载模型（HTTP 未就绪），请稍候再点「刷新」查看状态' }
    }
    state.pid = null // 进程死了：清登记
  }
  const served = await probe()
  if (served) {
    return { ok: true, started: false, reason: 'already-running', served, activeProfile: profileFromServed(served), external: true }
  }
  if (await tcpUp()) {
    return { ok: false, started: false, reason: 'starting', error: '8126 已有监听但 /v1/models 未就绪（可能正在加载模型）' }
  }
  const paths = whirlPaths()
  if (!paths.binExists) return { ok: false, reason: 'bin-not-found', error: `whirl-server.exe 缺失（${WHIRL_BIN}）`, paths }
  if (!paths.modelExists) return { ok: false, reason: 'model-not-found', error: `档位 GGUF 缺失（${paths.model}）`, paths }

  const args = [paths.model, '--port', String(WHIRL_PORT), '--balance', '-np', '1', '--alias', p.id]
  if (paths.mmproj) args.push('--mmproj', paths.mmproj)
  const logDir = join(tmpdir(), 'gaea-voice-v2')
  mkdirSync(logDir, { recursive: true })
  const logFd = openSync(join(logDir, 'whirl-server.exe.log'), 'a')
  let child
  let spawnError = null
  try {
    child = spawn(WHIRL_BIN, args, { cwd: WHIRL_ROOT, detached: true, stdio: ['ignore', logFd, logFd], windowsHide: true })
  } catch (e) {
    closeSync(logFd)
    return { ok: false, reason: 'spawn-failed', error: `拉起失败: ${String((e && e.message) || e)}`, paths }
  }
  // 父进程这份日志句柄用完即关（子进程持有自己的副本）；spawn 的异步 error
  //（ENOENT 等）必须有人接，否则作为未处理 error 事件直接带走宿主进程。
  closeSync(logFd)
  child.on('error', (e) => {
    spawnError = String((e && e.message) || e)
    state.pid = null
  })
  // 子进程退出（含非零码，如 GGUF 损毁/DLL 缺失）也必须终止就绪等待，否则循环
  // 会对着一个死进程干等满 300s（2026-12-19 审计补）。
  let spawnExited = false
  child.on('exit', () => {
    spawnExited = true
  })
  child.unref()
  state.pid = child.pid || null
  state.startedAt = Date.now()
  state.profile = p.id

  const startedAt = Date.now()
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000))
    if (spawnError) {
      state.pid = null
      return { ok: false, started: false, reason: 'spawn-failed', error: `拉起失败: ${spawnError}`, paths }
    }
    if (spawnExited) {
      state.pid = null
      return { ok: false, started: false, reason: 'spawn-exited', error: 'whirl-server 进程在就绪前退出（日志 %TEMP%\\gaea-voice-v2\\whirl-server.exe.log）', paths }
    }
    const ready = await probe()
    if (ready) {
      return { ok: true, started: true, waitedMs: Date.now() - startedAt, served: ready, activeProfile: profileFromServed(ready) || p.id }
    }
    if (Date.now() - startedAt > START_WAIT_MS) {
      await whirlStop()
      return { ok: false, started: false, reason: 'timeout', error: `qwen35_whirl 300s 未就绪（日志 %TEMP%\\gaea-voice-v2\\whirl-server.exe.log）`, paths }
    }
  }
}

// whirlStop 两级停止：登记进程树（先核名字，PID 被复用成别的进程就不动它）→
// 8126 端口监听 PID 兜底（外部实例也能停；它占着本引擎端口，按定义该停）。
export async function whirlStop() {
  let killed = false
  const pids = new Set()
  if (state.pid && (await ownedAlive())) pids.add(state.pid)
  const portPid = await portListenerPid()
  if (portPid) pids.add(portPid)
  for (const pid of pids) {
    await execOut(`taskkill /PID ${pid} /T /F`)
    killed = true
  }
  state.pid = null
  const deadline = Date.now() + STOP_WAIT_MS
  while (Date.now() < deadline) {
    if (!(await tcpUp())) return { ok: true, stopped: killed, portPid: portPid || null }
    await new Promise((r) => setTimeout(r, 500))
  }
  return { ok: false, stopped: false, error: '停止后 8126 仍有监听' }
}
