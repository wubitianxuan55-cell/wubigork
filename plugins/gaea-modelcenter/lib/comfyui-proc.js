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
//   - 停止：先杀本宿主登记的进程树，再兜底杀 8188 端口监听 PID（外部实例也
//     能停）；至多 5 秒确认。
//   - 端口被占但未就绪（实例启动中）：复用现有进程不重复拉起（V4 同防线，
//     避免双实例抢端口/SQLite 锁）。
import { spawn, exec } from 'node:child_process'
import { accessSync, constants as fsConstants, mkdirSync, openSync } from 'node:fs'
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
  if (state.pid !== null) {
    const alive = await probeSystemStats()
    if (alive) return { ok: true, started: false, reason: 'already-running', ready: true }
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
  try {
    child = spawn(paths.python, args, {
      cwd: COMFY_DIR,
      detached: true,
      stdio: ['ignore', logFd, logFd],
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', TQDM_DISABLE: '1' },
    })
  } catch (e) {
    return { ok: false, reason: 'spawn-failed', error: `拉起失败: ${String((e && e.message) || e)}`, paths }
  }
  child.unref()
  state.pid = child.pid
  state.startedAt = Date.now()

  const startedAt = Date.now()
  for (;;) {
    await new Promise((r) => setTimeout(r, 1500))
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
  if (state.pid) pids.add(state.pid)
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
