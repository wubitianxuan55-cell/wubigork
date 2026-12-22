// comfyui-proc.js — 自管 ComfyUI 引擎（Windows ROCm standalone，8188）进程生命周期。
// whirl-proc.js 同构（V4 internal/app/image_comfyui_proc.go 的 node 移植口径）。
//
// 口径（V4 对齐）：
//   - 拉起：<standalone-env>/python.exe main.py --listen 127.0.0.1 --port 8188
//     --windows-standalone-build（standalone-env 是 ROCm PyTorch 环境，Z-Image/
//     Krea2 必需；系统 Python 为 CPU-only——V4 findPython + standalone 判定同款）；
//     cwd=ComfyUI 源码根（main.py 同驻）；env PYTHONIOENCODING=utf-8、
//     TQDM_DISABLE=1。装机位 C:\AI\ComfyUI（GAEA_COMFYUI_ROOT 可覆写）。
//   - 就绪：轮询 /system_stats 至多 180 秒（ROCm 初始化慢），超时不自动停
//     （进程可能仍在加载，如实报）。
//   - 幂等：拉起进行中再点「启动」复用同一次（不重复拉起）；登记的 PID 停止
//     前先核进程名（PID 被系统复用成别的进程时不动它）。
//   - 停止：先杀本宿主登记的进程树，再兜底杀 8188 端口监听 PID（外部实例也
//     能停）；至多 5 秒确认。
//   - 端口被占但未就绪（实例启动中）：复用现有进程不重复拉起（V4 同防线，
//     避免双实例抢端口/SQLite 锁）。
// 2026-12-22：生命周期已收进 lib/engine-proc.js（Breeze 进托管位时新建，带假引擎回归
// scripts/host-smoke/breeze-proc.test.mjs）；本件是它之前的同构件，下次动时迁到那上面。
import { spawn, exec } from 'node:child_process'
import { accessSync, closeSync, constants as fsConstants, mkdirSync, openSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// 装机根：其下 ComfyUI/ 是源码（main.py），standalone-env/ 是 ROCm python。
const COMFY_ROOT = (process.env.GAEA_COMFYUI_ROOT || 'C:\\AI\\ComfyUI').trim()
const COMFY_DIR = join(COMFY_ROOT, 'ComfyUI')
const COMFY_PORT = 8188
const START_WAIT_MS = 180 * 1000
const STOP_WAIT_MS = 5 * 1000
const PROBE_TIMEOUT_MS = 1500

function exists(path) {
  try {
    accessSync(path, fsConstants.F_OK)
    return true
  } catch {
    return false
  }
}

function findPython() {
  // V4 findPython 口径收窄到本安装：standalone-env 优先（ROCm PyTorch），
  // 回落 ComfyUI 内嵌 python_embeded，最后系统 PATH（CPU-only，如实标注）。
  const candidates = [
    join(COMFY_ROOT, 'standalone-env', 'python.exe'),
    join(COMFY_DIR, 'python_embeded', 'python.exe'),
  ]
  for (const p of candidates) {
    if (exists(p)) return { path: p, standalone: true }
  }
  return { path: 'python.exe', standalone: false }
}

function probeSystemStats() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: COMFY_PORT, path: '/system_stats', timeout: PROBE_TIMEOUT_MS }, (res) => {
      let body = ''
      res.on('data', (c) => { body += c })
      res.on('end', () => {
        try {
          const doc = JSON.parse(body)
          resolve(doc && doc.system ? doc : null)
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
    const s = net.connect({ host: '127.0.0.1', port: COMFY_PORT })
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
  const out = await execOut(`netstat -ano -p tcp | findstr ":${COMFY_PORT}"`)
  for (const line of out.split(/\r?\n/)) {
    if (!line.includes('LISTENING')) continue
    const cols = line.trim().split(/\s+/)
    const pid = Number(cols[cols.length - 1])
    if (Number.isInteger(pid) && pid > 0) return pid
  }
  return null
}

// ── 单例状态：本宿主登记的进程 ─────────────────────────────────

const state = { pid: null, startedAt: 0 }
// starting 进行中的拉起（幂等：ROCm 初始化的两三分钟里再点「启动」复用同一次，
// 不再因「/system_stats 未就绪」被误判成进程已死而拉起第二个实例抢端口/显存）。
let starting = null

// ownedAlive 本宿主登记的 PID 是否仍是本实例的 ComfyUI python。只核进程名挡不住
// PID 复用：旧 PID 被系统分给另一个 python.exe（比如用户自跑的脚本）时 tasklist
// 照样认——再核命令行里的启动标记（main.py --port 8188）才放行（2026-12-19 审计）。
async function ownedAlive() {
  if (!state.pid) return false
  const out = await execOut(`tasklist /FI "PID eq ${state.pid}" /FO CSV /NH`)
  if (!/python(w)?\.exe/i.test(out)) return false
  const cmdline = await execOut(`powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=${state.pid}').CommandLine"`)
  return cmdline.includes('main.py') && cmdline.includes(`--port ${COMFY_PORT}`)
}

export function comfyPaths() {
  const python = findPython()
  return {
    root: COMFY_ROOT,
    dir: COMFY_DIR,
    dirExists: exists(join(COMFY_DIR, 'main.py')),
    python: python.path,
    pythonStandalone: python.standalone,
    log: join(tmpdir(), 'gaea-dream', 'comfyui.log'),
  }
}

export async function comfyStatus() {
  const [stats, tcp] = await Promise.all([probeSystemStats(), tcpUp()])
  return {
    port: COMFY_PORT,
    tcp,
    running: tcp,
    ready: !!stats,
    owned: state.pid !== null,
    startedAt: state.startedAt ? new Date(state.startedAt).toISOString() : null,
    paths: comfyPaths(),
  }
}

export async function comfyStart() {
  if (starting) return starting
  starting = comfyStartOnce().finally(() => {
    starting = null
  })
  return starting
}

async function comfyStartOnce() {
  if (state.pid !== null) {
    const alive = await probeSystemStats()
    if (alive) return { ok: true, started: false, reason: 'already-running', ready: true }
    if (await ownedAlive()) {
      return { ok: false, started: false, reason: 'starting', error: 'ComfyUI 仍在初始化（/system_stats 未就绪），请稍候再点「刷新」查看状态' }
    }
    state.pid = null // 进程死了：清登记
  }
  const stats = await probeSystemStats()
  if (stats) return { ok: true, started: false, reason: 'already-running', ready: true, external: true }
  if (await tcpUp()) {
    return { ok: false, started: false, reason: 'starting', error: `8188 已有监听但 /system_stats 未就绪（可能正在初始化 ROCm），稍候再试` }
  }
  const paths = comfyPaths()
  if (!paths.dirExists) return { ok: false, reason: 'dir-not-found', error: `ComfyUI 源码缺失（${paths.dir}/main.py）`, paths }
  if (!exists(paths.python)) return { ok: false, reason: 'python-not-found', error: `Python 解释器缺失（${paths.python}）`, paths }

  const args = ['main.py', '--listen', '127.0.0.1', '--port', String(COMFY_PORT)]
  // standalone-env / python_embeded：V4 同款 flag（ROCm 环境识别必需）
  if (paths.pythonStandalone) args.push('--windows-standalone-build')
  mkdirSync(join(tmpdir(), 'gaea-dream'), { recursive: true })
  const logFd = openSync(paths.log, 'a')
  let child
  let spawnError = null
  try {
    child = spawn(paths.python, args, {
      cwd: COMFY_DIR,
      detached: true,
      stdio: ['ignore', logFd, logFd],
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', TQDM_DISABLE: '1' },
    })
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
  // 子进程退出（含非零码，如 ROCm 初始化崩溃）也必须终止就绪等待，否则循环
  // 会对着一个死进程干等满 180s（2026-12-19 审计补）。
  let spawnExited = false
  child.on('exit', () => {
    spawnExited = true
  })
  child.unref()
  state.pid = child.pid || null
  state.startedAt = Date.now()

  const startedAt = Date.now()
  for (;;) {
    await new Promise((r) => setTimeout(r, 1500))
    if (spawnError) {
      return { ok: false, started: false, reason: 'spawn-failed', error: `拉起失败: ${spawnError}`, paths }
    }
    if (spawnExited) {
      state.pid = null
      return { ok: false, started: false, reason: 'spawn-exited', error: `ComfyUI 进程在就绪前退出（日志 ${paths.log}）`, paths }
    }
    const ready = await probeSystemStats()
    if (ready) {
      return { ok: true, started: true, waitedMs: Date.now() - startedAt, ready: true }
    }
    if (Date.now() - startedAt > START_WAIT_MS) {
      return { ok: false, started: false, reason: 'timeout', error: `ComfyUI ${Math.round(START_WAIT_MS / 1000)}s 未就绪（日志 ${paths.log}）`, paths }
    }
  }
}

export async function comfyStop() {
  let killed = false
  const pids = new Set()
  if (state.pid && (await ownedAlive())) pids.add(state.pid) // PID 被复用成别的进程就不动它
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
  return { ok: false, stopped: false, error: '停止后 8188 仍有监听' }
}
