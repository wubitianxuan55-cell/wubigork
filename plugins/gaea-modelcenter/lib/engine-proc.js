// engine-proc.js — 本地引擎进程托管的共用生命周期：拉起（幂等）/ 就绪等待 / 两级停止。
//
// 来历（2026-12-22）：whirl-proc.js 与 comfyui-proc.js 是两份同构拷贝（各约 150 行相同的拉起 /
// 等待 / 停止代码），都没有测试——它们的逻辑一启动就是真引擎。Breeze 进托管位（用户令
// 「breeze-server 不要常驻，改成引擎位置启动停止」）时不再抄第三份：生命周期收进这里，规格由
// 调用方给。Breeze 是第一个用户（breeze-proc.js）；whirl / ComfyUI 两份同构件没动（它们刚在
// 真机验过），下次动它们时迁到这上面。
// 回归：scripts/host-smoke/breeze-proc.test.mjs 用假引擎进程在临时端口上跑完整生命周期，不碰
// 真实引擎。
//
// 口径：
//   - 一个端口上同一时刻一个实例：已在跑（能应答就绪探测）如实返回 already-running，不静默换
//     档位、不重复拉起；拉起进行中再点「启动」复用同一次（模型加载的几分钟里不会因「未就绪」
//     被误判成进程已死而拉起第二个实例抢端口/内存）。
//   - 就绪等待：轮询规格给的 probe()，至多 startWaitMs；子进程在就绪前退出（GGUF 损毁 / DLL
//     缺失）或 spawn 出错时立即返回，不对着死进程干等；超时按 stopOnTimeout 处置并如实报。
//   - 两级停止：先杀本宿主登记的进程树——登记的 PID 先核进程名、再核命令行里的启动标记（PID
//     被系统复用成别的进程时不动它）；再兜底杀端口监听 PID（外部启动的实例也能停——它占着
//     本引擎端口，按定义该停）。
//   - 进程 detached：宿主重启不连坐（宿主重启后它成了「外部实例」，仍能停）。
//   - stop 与 start 同窗（2026-12-26 审计）：startOnce 在最后一次「端口空」之后、spawn 之前
//     是同步段，中间不再有 await——stop() 起手置 stopRequested，startOnce 走到 spawn 前看到
//     它就放弃（reason 'stopped'），不会出现「报了已停、引擎却正在起来」。
//   - start 等在途的 stop（2026-12-26，embed-proc 回归钉出）：stop() 从置位到收尾（杀进程 /
//     等端口释放，Windows 上一两秒）之间有多次 await，期间进来的 start() 先等它结束——否则那次
//     停止的「端口监听 PID 兜底杀」会杀掉刚起的新实例（空闲自停撞上下一次按需拉起）。等待期间
//     又被点了「停止」的，stopRequested 保持 true，startOnce 照旧放弃——后来的操作赢。多次 stop()
//     串行执行，同理（交错时后一次的 netstat 可能认到前一次之后新起的实例）。
//
// 跨引擎互斥卫（2026-12-26 审计）：三个对话引擎（Llama 8124 / WHIRL 8126 / Qwenox 8731）
// 都是 35B 级驻留，两份同驻顶满 63.6GB 物理内存。卫 = 端口探活 + 在途登记：只探端口有
// 盲窗——Qwenox 的 start_win.sh 是「引擎加载完才起 API 8731」，加载的几分钟里 8731 不监听
// （8730 引擎口要等引擎就绪）；llama 冷装 260–360s。本宿主发起的拉起在下面的 inflight
// 表里记账（start() 入口同步登记、结束即撤），engineOccupied 两条都查。只覆盖本宿主发起的
// 拉起；外部手起的实例仍靠端口探活。口径：Qwenox ↔ Llama（全档）、Qwenox ↔ WHIRL、
// WHIRL ↔ Llama qwen4 档互拦；Llama qwen3.6 档（约 19GB）与 WHIRL 可同跑（2026-12-22 真机）。
import { spawn, exec } from 'node:child_process'
import { appendFileSync, closeSync, mkdirSync, openSync } from 'node:fs'
import net from 'node:net'
import { dirname } from 'node:path'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const message = (e) => String((e && e.message) || e)
// 排障追踪：环境变量 GAEA_ENGINE_PROC_TRACE 给了文件路径时，每次拉起 / 杀进程追加一行——查「谁在什么时候杀了谁」
//（回归里出现过实例被外部强杀，靠它钉到是哪次停止）。不给就零开销。
const trace = (line) => {
  const file = String(process.env.GAEA_ENGINE_PROC_TRACE || '').trim()
  if (!file) return
  try {
    appendFileSync(file, `${new Date().toISOString()} [${process.pid}] ${line}\n`)
  } catch { /* 追踪写不进去不影响主流程 */ }
}

// 三个对话引擎的端口表（互斥卫查端口用；各 proc 文件从这里取，三份 proc 不互相 import）。
export const ENGINE_PORTS = {
  llama: { label: 'Llama', ports: [8124] },
  whirl: { label: 'WHIRL', ports: [8126] },
  // Qwenox 两个口：8731 OpenAI 兼容 API、8730 引擎行协议（引擎一就绪就听——API 进程死了
  // 引擎还活着时 8731 不听、8730 在听，卫靠它认出来）。
  qwenox: { label: 'Qwenox', ports: [8731, 8730] },
}

const inflight = new Map() // engineId → { profile, since }

/** 登记一次在途拉起（start() 入口与各 *Start 的卫之前同步调用）。 */
export function claimStart(engineId, profile) {
  inflight.set(engineId, { profile: String(profile || ''), since: Date.now() })
}

/** 撤登记（拉起结束 / 卫拒启时调用）。 */
export function releaseStart(engineId) {
  inflight.delete(engineId)
}

/** 某引擎在本宿主的在途拉起：{ profile, since } 或 null。 */
export function inflightStart(engineId) {
  return inflight.get(engineId) || null
}

/**
 * 某引擎是否占着内存（互斥卫共用）：本宿主正在拉起它，或它的任一端口在听。
 * @returns null（不占）或 { engine, profile, how: 'starting' | 'listening', port }。
 */
export async function engineOccupied(engineId, timeoutMs = 600) {
  const pending = inflightStart(engineId)
  if (pending) return { engine: engineId, profile: pending.profile, how: 'starting', port: null }
  for (const port of ENGINE_PORTS[engineId]?.ports || []) {
    if (await tcpUp(port, timeoutMs)) return { engine: engineId, profile: '', how: 'listening', port }
  }
  return null
}

/** 互斥卫的统一拒启回执（三份 proc 同款形状；面板按 ok=false 分支如实显示 error）。 */
export function conflictResult(occ, hint) {
  const label = ENGINE_PORTS[occ.engine]?.label || occ.engine
  const verb = occ.how === 'starting' ? '正在启动（模型加载中）' : '正在运行'
  return {
    ok: false,
    started: false,
    reason: 'engine-conflict',
    conflict: { engine: occ.engine, how: occ.how, profile: occ.profile || '', port: occ.port ?? null },
    error: `${label} ${verb}${occ.profile ? `（档位 ${occ.profile}）` : ''}——${hint}`,
  }
}

export function tcpUp(port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port })
    const done = (v) => { s.removeAllListeners(); s.destroy(); resolve(v) }
    s.once('connect', () => done(true))
    s.once('error', () => done(false))
    s.setTimeout(timeoutMs, () => done(false))
  })
}

// maxBuffer：netstat -ano 在长跑机器上可过 1MB 默认上限，超限回空串会让端口兜底杀退化成
// 「停止后端口仍有监听」的误报（不会误杀，只是停不下来）。
function execOut(cmd) {
  return new Promise((resolve) => {
    exec(cmd, { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => resolve(err ? '' : String(stdout || '')))
  })
}

/** `netstat -ano -p tcp` 输出里监听 port 的 PID：只认本地地址恰以 :port 结尾的 LISTENING 行。 */
export function listenerPidFromNetstat(text, port) {
  const suffix = ':' + port
  for (const line of String(text).split(/\r?\n/)) {
    const cols = line.trim().split(/\s+/)
    if (cols.length < 5 || cols[0] !== 'TCP' || cols[3] !== 'LISTENING') continue
    if (!cols[1].endsWith(suffix)) continue
    const pid = Number(cols[4])
    if (Number.isInteger(pid) && pid > 0) return pid
  }
  return null
}

/**
 * 建一个本地引擎的托管实例。
 * @param spec - id（日志用）/ label（错误文案里的名字）/ port / processName（RegExp，登记进程的
 *   进程名）/ cmdlineMarks（命令行里必须出现的启动标记，缺省 ['--port', 端口]）/ paths()（诊断
 *   路径，状态里原样带回）/ command()（→ {program,args,cwd,env,paths} 或 {problem:{reason,error},
 *   paths}）/ probe()（→ 就绪事实或 null）/ logFile / startWaitMs / pollMs / stopWaitMs /
 *   stopOnTimeout（缺省 true）。
 * @returns status / start / stop 三个口。
 */
export function createEngineProc(spec) {
  const { id, port } = spec
  const label = spec.label || id
  const startWaitMs = spec.startWaitMs ?? 180_000
  const pollMs = spec.pollMs ?? 1000
  const stopWaitMs = spec.stopWaitMs ?? 5_000
  const marks = spec.cmdlineMarks || ['--port', String(port)]
  const state = { pid: null, startedAt: 0 }
  let starting = null
  let stopping = null
  let stopRequested = false

  // 登记的 PID 是否仍是本实例：只核进程名挡不住 PID 复用——再核命令行里的启动标记才放行。
  async function ownedAlive() {
    if (!state.pid) return false
    const out = await execOut(`tasklist /FI "PID eq ${state.pid}" /FO CSV /NH`)
    if (!spec.processName.test(out)) return false
    const cmdline = await execOut(`powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=${state.pid}').CommandLine"`)
    return marks.every((mark) => cmdline.includes(mark))
  }

  async function portListenerPid() {
    return listenerPidFromNetstat(await execOut('netstat -ano -p tcp'), port)
  }

  async function probeOrNull() {
    try { return await spec.probe() } catch { return null }
  }

  async function status() {
    const [facts, tcp] = await Promise.all([probeOrNull(), tcpUp(port)])
    return {
      port,
      tcp,
      running: tcp,
      ready: !!facts,
      facts: facts || null,
      owned: state.pid !== null,
      pid: state.pid, // 登记的自有进程 PID（没有 null）——按实例看护的调用方拿它核对「在看的还是不是同一个」
      startedAt: state.startedAt ? new Date(state.startedAt).toISOString() : null,
      paths: spec.paths(),
    }
  }

  /**
   * 拉起（幂等）。profile 是在途档位（互斥卫用：别的引擎要知道这边正在起哪个档）；
   * start() 入口同步登记在途，拉起结束（成功 / 失败 / 超时）即撤。
   */
  function start(profile) {
    if (starting) return starting
    stopRequested = false
    claimStart(id, profile)
    const pendingStop = stopping
    starting = (pendingStop ? pendingStop.catch(() => {}).then(() => startOnce()) : startOnce()).finally(() => {
      starting = null
      releaseStart(id)
    })
    return starting
  }

  async function startOnce() {
    if (state.pid !== null) {
      const facts = await probeOrNull()
      if (facts) return { ok: true, started: false, reason: 'already-running', facts, paths: spec.paths() }
      if (await ownedAlive()) {
        return { ok: false, started: false, reason: 'starting', error: `${label} 仍在加载（端口 ${port} 已监听但未就绪），请稍候再点「刷新」查看状态`, paths: spec.paths() }
      }
      state.pid = null // 登记的进程死了：清登记
    }
    const facts = await probeOrNull()
    if (facts) return { ok: true, started: false, reason: 'already-running', facts, external: true, paths: spec.paths() }
    if (await tcpUp(port)) {
      return { ok: false, started: false, reason: 'starting', error: `端口 ${port} 已有监听但未就绪（可能正在加载），稍候再试`, paths: spec.paths() }
    }
    // 从这里到 spawn 没有 await：stop() 在本拉起的任何一次 await 期间被调过都会被这一行看到。
    if (stopRequested) {
      return { ok: false, started: false, reason: 'stopped', error: `${label} 的启动已被「停止」取消`, paths: spec.paths() }
    }
    const plan = spec.command()
    if (plan.problem) return { ok: false, started: false, reason: plan.problem.reason, error: plan.problem.error, paths: plan.paths }

    mkdirSync(dirname(spec.logFile), { recursive: true })
    // stdio==='pipe-ignore'（选装）：不把文件 fd 当子进程 stdio——MSYS 系子进程（bash）
    // 的 msys-2.0.dll 启动期校验继承句柄，撞上父进程稍后关闭/状态异常的 fd 会静默秒退
    // （2026-12-25 Qwenox bash 接入实测钉死；MSVC 子进程如 llama-server 不受影响）。
    // 该模式下日志由 command() 自己在命令行里重定向进 spec.logFile。
    const pipeIgnore = spec.stdio === 'pipe-ignore'
    const logFd = pipeIgnore ? null : openSync(spec.logFile, 'a')
    let child
    try {
      child = spawn(plan.program, plan.args, {
        cwd: plan.cwd,
        detached: true,
        stdio: pipeIgnore ? ['ignore', 'ignore', 'ignore'] : ['ignore', logFd, logFd],
        windowsHide: true,
        env: plan.env || process.env,
      })
    } catch (e) {
      if (logFd !== null) closeSync(logFd)
      return { ok: false, started: false, reason: 'spawn-failed', error: `拉起失败: ${message(e)}`, paths: plan.paths }
    }
    // 父进程这份日志句柄用完即关（子进程持有自己的副本）；spawn 的异步 error（ENOENT 等）
    // 必须有人接，否则作为未处理 error 事件直接带走宿主进程。
    if (logFd !== null) closeSync(logFd)
    let spawnError = null
    let spawnExited = false
    let spawnExit = ""
    child.on('error', (e) => {
      spawnError = message(e)
      state.pid = null
    })
    // 就绪前退出要终止等待；就绪后退出生效的进程也及时清登记（状态不再显示「宿主托管」）。
    // 退出码 / 信号带进回执：被外部杀掉（taskkill /F → 代码 1）与自身崩溃（段错误的大负数）要分得开。
    child.on('exit', (code, signal) => {
      spawnExited = true
      spawnExit = signal ? `信号 ${signal}` : `代码 ${code}`
      if (state.pid === child.pid) state.pid = null
    })
    child.unref()
    state.pid = child.pid || null
    state.startedAt = Date.now()
    trace(`spawn id=${id} port=${port} pid=${state.pid}`)

    const began = Date.now()
    for (;;) {
      await sleep(pollMs)
      if (spawnError) return { ok: false, started: false, reason: 'spawn-failed', error: `拉起失败: ${spawnError}`, paths: plan.paths }
      if (spawnExited) return { ok: false, started: false, reason: 'spawn-exited', error: `${label} 进程在就绪前退出（退出${spawnExit}；日志 ${spec.logFile}）`, paths: plan.paths }
      const ready = await probeOrNull()
      if (ready) return { ok: true, started: true, waitedMs: Date.now() - began, facts: ready, paths: plan.paths }
      if (Date.now() - began > startWaitMs) {
        if (spec.stopOnTimeout !== false) await stop()
        return { ok: false, started: false, reason: 'timeout', error: `${label} ${Math.round(startWaitMs / 1000)}s 未就绪（日志 ${spec.logFile}）`, paths: plan.paths }
      }
    }
  }

  /**
   * @param {{ ownedOnly?: boolean }} [options] ownedOnly：只停登记的自有进程、不走端口兜底（按实例看护的
   *   调用方用：端口上此刻可能是别的实例）。登记的进程已经不在就什么都不杀，回 skipped。
   */
  function stop(options) {
    stopRequested = true
    const ownedOnly = !!(options && options.ownedOnly)
    const run = () => runStop(ownedOnly)
    const next = (stopping || Promise.resolve()).then(run, run)
    stopping = next
    const settle = () => { if (stopping === next) stopping = null }
    next.then(settle, settle)
    return next
  }

  async function runStop(ownedOnly) {
    let killed = false
    const pids = new Set()
    let portPid = null
    if (ownedOnly) {
      if (!state.pid || !(await ownedAlive())) {
        state.pid = null
        return { ok: true, stopped: false, skipped: true, portPid: null }
      }
      pids.add(state.pid)
    } else {
      if (state.pid && (await ownedAlive())) pids.add(state.pid) // PID 被复用成别的进程就不动它
      portPid = await portListenerPid()
      if (portPid) pids.add(portPid)
    }
    for (const pid of pids) {
      trace(`kill id=${id} port=${port} pid=${pid} owned=${state.pid} viaPort=${portPid}`)
      await execOut(`taskkill /PID ${pid} /T /F`)
      killed = true
    }
    state.pid = null
    const deadline = Date.now() + stopWaitMs
    while (Date.now() < deadline) {
      if (!(await tcpUp(port))) return { ok: true, stopped: killed, portPid: portPid || null }
      await sleep(500)
    }
    return { ok: false, stopped: false, error: `停止后端口 ${port} 仍有监听` }
  }

  // listenerPid：端口上此刻的监听者 PID（没有 null）；ownedPid：登记的自有进程 PID（没有 null）——
  // 调用方拿它们核对「在看的还是不是同一个实例」
  return { id, port, status, start, stop, listenerPid: portListenerPid, ownedPid: () => state.pid }
}
