// engine-guards.test.mjs — 模型中心三个对话引擎的内存互斥卫 + engine-proc 缺口分支回归
//（2026-12-26 审计补）。
//
// 卫这一半：互斥口径（Qwenox ↔ Llama 全档、Qwenox ↔ WHIRL、WHIRL ↔ Llama qwen4 档）与在途
// 登记（只探端口有盲窗——Qwenox 加载完才起 API 8731）。全部不起真引擎：三个引擎的装机根在
// 测试里指向不存在的临时目录，过了卫的启动一律停在 bin/pkg-not-found（这台机器上真引擎
// 恰好开着时停在 already-running，同样没拉起任何东西）。engineOccupied 读的是 engine-proc
// 导出的端口表——测试在本进程里把 Qwenox 的两个口指到临时口，真 Qwenox 开着也不干扰用例；
// 「对方在听」用本测试自己的 TCP 监听冒充（Llama 8124 / WHIRL 8126 被真引擎占着时按「已在听」算）。
//
// engine-proc 那一半：breeze-proc.test.mjs 没盖到的四条——stopOnTimeout:false、spawn 异步
// error、在途复用与两种 'starting'、stop 与 start 同窗。用假引擎进程在系统随机分配的空闲口上
// 跑。「停止失败」（杀完端口仍在听）不测：要造一个杀不死的监听者只能拿本测试进程自己顶上，
// taskkill 会把测试带走。
//
// 用法：node engine-guards.test.mjs <plugins/gaea-modelcenter/lib 目录>
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
if (!lib) { console.error('用法: node engine-guards.test.mjs <plugins/gaea-modelcenter/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-engine-guards-smoke-'))
const spawned = new Set()
const listeners = new Set()
let savedQwenoxPorts = null
const cleanup = () => {
  if (savedQwenoxPorts) ep.ENGINE_PORTS.qwenox.ports = savedQwenoxPorts
  for (const s of listeners) { try { s.close() } catch { /* 已关 */ } }
  for (const pid of spawned) { try { process.kill(pid) } catch { /* 已退出 */ } }
  try { rmSync(work, { recursive: true, force: true }) } catch { /* 目录还被谁占着：留给系统临时目录清理，不遮测试结果 */ }
}
setTimeout(() => { console.error('WATCHDOG: 测试 90s 内没跑完'); cleanup(); process.exit(3) }, 90_000).unref()

// 三个引擎都指向不存在的装机根：过了卫的启动停在缺件，绝不拉起真引擎。
process.env.GAEA_LLAMA_ROOT = join(work, 'no-llama')
process.env.GAEA_WHIRL_PATH = join(work, 'no-whirl')
process.env.GAEA_QWENOX_ROOT = join(work, 'no-qwenox')
delete process.env.GAEA_LLAMA_BIN

const ep = await import(pathToFileURL(join(lib, 'engine-proc.js')).href)
const llama = await import(pathToFileURL(join(lib, 'llama-proc.js')).href)
const whirl = await import(pathToFileURL(join(lib, 'whirl-proc.js')).href)
const qwenox = await import(pathToFileURL(join(lib, 'qwenox-proc.js')).href)

let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }
// 「卫放行了」的判据：回执不是 engine-conflict，且走到缺件（本测试的装机根都不存在）——
// 这台机器上真引擎恰好开着时，过了卫会停在 already-running，同样算放行（没有拉起任何东西）。
const passed = (missing) => (r) => r.reason !== 'engine-conflict' && (r.reason === missing || r.reason === 'already-running')
const passedLlama = passed('bin-not-found')
const passedWhirl = passed('bin-not-found')
const passedQwenox = passed('pkg-not-found')
const until = async (predicate, timeoutMs) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await predicate()) return true
    await new Promise((r) => setTimeout(r, 150))
  }
  return predicate()
}
const clearInflight = () => { for (const id of ['llama', 'whirl', 'qwenox']) ep.releaseStart(id) }
const freePort = () => new Promise((r, j) => {
  const s = net.createServer()
  s.once('error', j)
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) })
})
// 在端口上冒充「对方引擎在听」。被占（真引擎在跑）回 ours=false，用例按「已在听」算。
async function pretend(port, handler) {
  const server = handler ? http.createServer(handler) : net.createServer((s) => s.destroy())
  await new Promise((resolve) => {
    server.once('error', () => resolve(false))
    server.listen(port, '127.0.0.1', () => { listeners.add(server); resolve(true) })
  })
  const ours = listeners.has(server)
  const close = async () => { listeners.delete(server); await new Promise((r) => server.close(() => r())) }
  return { ours, close }
}
const servedBy = (id) => (req, res) => {
  if (req.url === '/v1/models') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ data: [{ id }] })) }
  else { res.writeHead(404); res.end() }
}

say('① 端口表与在途登记（engine-proc）')
savedQwenoxPorts = ep.ENGINE_PORTS.qwenox.ports
const qApi = await freePort()
const qEngine = await freePort()
ep.ENGINE_PORTS.qwenox.ports = [qApi, qEngine]
{
  check('端口表：Llama 8124 / WHIRL 8126 / Qwenox API+引擎两口', ep.ENGINE_PORTS.llama.ports.join() === '8124' && ep.ENGINE_PORTS.whirl.ports.join() === '8126'
    && savedQwenoxPorts.join() === '8731,8730' && ep.ENGINE_PORTS.qwenox.ports.join() === `${qApi},${qEngine}`, JSON.stringify(ep.ENGINE_PORTS))
  clearInflight()
  const quiet = !(await ep.tcpUp(8124, 600)) && !(await ep.tcpUp(8126, 600))
  if (quiet) check('没人登记、端口没听：Llama / WHIRL 都不算占着', (await ep.engineOccupied('whirl')) === null && (await ep.engineOccupied('llama')) === null)
  else say('       （8124 / 8126 上有真引擎在听，「都不算占着」按现场跳过）')
  check('Qwenox 两个口都空：不算占着', (await ep.engineOccupied('qwenox')) === null)
  ep.claimStart('qwenox', 'qwen4-heretic')
  const occ = await ep.engineOccupied('qwenox')
  check('登记后即算占着：how=starting、带档位', occ && occ.how === 'starting' && occ.profile === 'qwen4-heretic', JSON.stringify(occ))
  ep.releaseStart('qwenox')
  check('撤登记后不再占', (await ep.engineOccupied('qwenox')) === null)
  const fApi = await pretend(qApi)
  const occApi = await ep.engineOccupied('qwenox')
  check('API 口在听：how=listening、port 记第一口', occApi && occApi.how === 'listening' && occApi.port === qApi, JSON.stringify(occApi))
  await fApi.close()
  const fEng = await pretend(qEngine)
  const occEng = await ep.engineOccupied('qwenox')
  check('只有引擎口在听（API 进程死了）：也算占着', occEng && occEng.how === 'listening' && occEng.port === qEngine, JSON.stringify(occEng))
  await fEng.close()
  const r1 = ep.conflictResult({ engine: 'qwenox', how: 'starting', profile: 'qwen4-heretic', port: null }, '先停它')
  const r2 = ep.conflictResult({ engine: 'whirl', how: 'listening', profile: '', port: 8126 }, '先停它')
  check('拒启回执：reason=engine-conflict、ok=false、在途与在听两套说法', r1.ok === false && r1.reason === 'engine-conflict' && r1.error.includes('Qwenox 正在启动（模型加载中）（档位 qwen4-heretic）')
    && r2.error.startsWith('WHIRL 正在运行') && r1.conflict.engine === 'qwenox' && r2.conflict.port === 8126, JSON.stringify([r1.error, r2.error]))
}

say('② llamaStart：Qwenox 全档拦、WHIRL 只拦 qwen4 档、在途登记算数')
{
  clearInflight()
  ep.claimStart('qwenox', 'qwen4-heretic')
  const a = await llama.llamaStart('qwen35')
  check('Qwenox 在途（API 还没起）→ qwen35 档也被拦', a.ok === false && a.reason === 'engine-conflict' && a.conflict?.engine === 'qwenox' && a.conflict.how === 'starting' && a.error.includes('先停 Qwenox'), JSON.stringify(a))
  check('被拦后不在途登记里留下 llama', ep.inflightStart('llama') === null)
  ep.releaseStart('qwenox')

  ep.claimStart('whirl', 'qwen35_whirl')
  const b = await llama.llamaStart('qwen4')
  check('WHIRL 在途 → qwen4 档被拦（42.8GB + 约 40GB 装不下）', b.ok === false && b.reason === 'engine-conflict' && b.conflict?.engine === 'whirl' && b.error.includes('qwen4 档'), JSON.stringify(b))
  const c = await llama.llamaStart('qwen35')
  check('WHIRL 在途 → qwen3.6 档放行（约 19GB 可同跑），不拉起任何东西', passedLlama(c), JSON.stringify(c))
  ep.releaseStart('whirl')

  ep.claimStart('llama', 'qwen35')
  const d = await llama.llamaStart('qwen4')
  check('另一档正在加载时换档：不并进同一次拉起', d.ok === false && d.reason === 'starting' && d.error.includes('qwen35'), JSON.stringify(d))
  ep.releaseStart('llama')

  check('启动等待常量 = 900s（真断言，不拿档位数冒充）', llama.LLAMA_START_WAIT_MS === 900_000, String(llama.LLAMA_START_WAIT_MS))
}

say('③ qwenoxStart：Llama / WHIRL 任一在途都拦')
{
  clearInflight()
  ep.claimStart('llama', 'qwen35')
  const a = await qwenox.qwenoxStart()
  check('Llama 在途 → 拦', a.ok === false && a.reason === 'engine-conflict' && a.conflict?.engine === 'llama' && a.error.includes('Llama 正在启动'), JSON.stringify(a))
  check('被拦后不留下 qwenox 在途登记', ep.inflightStart('qwenox') === null)
  ep.releaseStart('llama')

  ep.claimStart('whirl', 'qwen35_whirl')
  const b = await qwenox.qwenoxStart('qwen4-heretic')
  check('WHIRL 在途 → 拦', b.ok === false && b.reason === 'engine-conflict' && b.conflict?.engine === 'whirl' && !!b.paths, JSON.stringify(b))
  ep.releaseStart('whirl')

  const c = await qwenox.qwenoxStart()
  check('无人占着 → 放行，不拉起任何东西', passedQwenox(c), JSON.stringify(c))
  check('启动等待常量 = 600s（真断言）', qwenox.QWENOX_START_WAIT_MS === 600_000, String(qwenox.QWENOX_START_WAIT_MS))

  // PATH 兜底的 bash 在位与否要如实报（此前回 'bash' 时恒报在位）。
  const fakeBin = join(work, 'fake-bin')
  mkdirSync(fakeBin)
  const pathNoBash = `${join(work, 'no-such-dir')};${fakeBin}`
  check('PATH 上没有 bash.exe → 空串（bashExists 如实报 false）', qwenox.bashOnPath({ Path: pathNoBash }) === '')
  writeFileSync(join(fakeBin, 'bash.exe'), '')
  check('放了 bash.exe 之后（换一条 PATH 串，不吃缓存）→ 认出确切路径', qwenox.bashOnPath({ Path: pathNoBash + ';' }) === join(fakeBin, 'bash.exe'), qwenox.bashOnPath({ Path: pathNoBash + ';' }))
}

say('④ whirlStart：Qwenox 拦；Llama 看档位（qwen4 拦、qwen3.6 放行、认不出按大的算）')
{
  clearInflight()
  ep.claimStart('qwenox', 'qwen4-heretic')
  const a = await whirl.whirlStart('qwen35_whirl')
  check('Qwenox 在途 → 拦（此前 WHIRL 这一侧没有任何卫）', a.ok === false && a.reason === 'engine-conflict' && a.conflict?.engine === 'qwenox', JSON.stringify(a))
  ep.releaseStart('qwenox')

  ep.claimStart('llama', 'qwen4')
  const b = await whirl.whirlStart('qwen35_whirl')
  check('Llama qwen4 档在途 → 拦，回执点名档位', b.ok === false && b.reason === 'engine-conflict' && b.conflict?.engine === 'llama' && b.conflict.profile === 'qwen4' && b.error.includes('qwen4'), JSON.stringify(b))
  ep.releaseStart('llama')

  ep.claimStart('llama', 'qwen35')
  const c = await whirl.whirlStart('qwen35_whirl')
  check('Llama qwen3.6 档在途 → 放行，不拉起任何东西', passedWhirl(c), JSON.stringify(c))
  ep.releaseStart('llama')

  const u = await whirl.whirlStart('no-such-profile')
  check('未知档位：unknown-model（在过卫之前就回）', u.ok === false && u.reason === 'unknown-model', JSON.stringify(u))

  // Llama「在听」：档位从 /v1/models 读。8124 被真引擎占着时冒充不了，这三条按现场跳过。
  const f4 = await pretend(8124, servedBy('qwen4'))
  if (f4.ours) {
    const d = await whirl.whirlStart('qwen35_whirl')
    check('Llama 在听且是 qwen4 档 → 拦', d.ok === false && d.reason === 'engine-conflict' && d.conflict?.how === 'listening' && d.conflict.profile === 'qwen4', JSON.stringify(d))
    check('此时 llamaStatus 的 activeProfile = qwen4', (await llama.llamaStatus()).activeProfile === 'qwen4')
    await f4.close()
    const f35 = await pretend(8124, servedBy('qwen35'))
    const e = await whirl.whirlStart('qwen35_whirl')
    check('Llama 在听且是 qwen3.6 档 → 放行，不拉起任何东西', passedWhirl(e), JSON.stringify(e))
    await f35.close()
    const mystery = await pretend(8124, servedBy('something-else'))
    const g = await whirl.whirlStart('qwen35_whirl')
    check('Llama 在听但档位认不出 → 按装不下处理', g.ok === false && g.reason === 'engine-conflict' && g.error.includes('档位认不出'), JSON.stringify(g))
    await mystery.close()
  } else {
    say('       （8124 已被真引擎占用，Llama 在听的三条按现场跳过）')
  }
}

say('⑤ 端口在听也算占着（外部手起的实例没有在途登记，靠端口）')
{
  clearInflight()
  const f = await pretend(8126)
  const a = await llama.llamaStart('qwen4')
  check('WHIRL 端口在听 → qwen4 档被拦', a.ok === false && a.reason === 'engine-conflict' && a.conflict?.engine === 'whirl' && a.conflict?.how === 'listening', JSON.stringify(a))
  const b = await qwenox.qwenoxStart()
  check('WHIRL 端口在听 → Qwenox 被拦', b.ok === false && b.reason === 'engine-conflict' && b.conflict?.engine === 'whirl', JSON.stringify(b))
  if (f.ours) await f.close()
  const fq = await pretend(qApi)
  const c = await whirl.whirlStart('qwen35_whirl')
  check('Qwenox API 端口在听 → WHIRL 被拦', c.ok === false && c.reason === 'engine-conflict' && c.conflict?.engine === 'qwenox' && c.conflict?.how === 'listening', JSON.stringify(c))
  await fq.close()
  const fe = await pretend(qEngine)
  const d = await llama.llamaStart('qwen35')
  check('只有 Qwenox 引擎口在听（API 进程死了引擎还活着）→ 也算占着', d.ok === false && d.reason === 'engine-conflict' && d.conflict?.engine === 'qwenox' && d.conflict?.port === qEngine, JSON.stringify(d))
  await fe.close()
}

say('⑥ qwenoxStatus 的 activeProfile（probe 产这个字段，不再恒空）')
{
  ep.ENGINE_PORTS.qwenox.ports = savedQwenoxPorts
  const healthHandler = (req, res) => {
    if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ status: 'ok', model: 'Qwen4-35B-A3B', version: '0.1.9' })) }
    else if (req.url === '/v1/models') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ data: [{ id: 'Qwen4-35B-A3B-Uncensored-Heretic-v3' }] })) }
    else { res.writeHead(404); res.end() }
  }
  const probe8731 = await pretend(8731)
  if (!probe8731.ours) {
    // 本机真 Qwenox 在跑：只读探活（面板每拍都在做的事），断言它报得出档位。
    const s = await qwenox.qwenoxStatus()
    check('（真 Qwenox 在跑）状态里 activeProfile = qwen4-heretic', s.ready === true && s.activeProfile === 'qwen4-heretic', JSON.stringify(s))
  } else {
    await probe8731.close()
    const down = await qwenox.qwenoxStatus()
    check('引擎没跑：ready=false、activeProfile 空串', down.ready === false && down.activeProfile === '', JSON.stringify(down))
    const up = await pretend(8731, healthHandler)
    const s = await qwenox.qwenoxStatus()
    check('就绪事实里带档位：activeProfile = qwen4-heretic', s.ready === true && s.activeProfile === 'qwen4-heretic', JSON.stringify(s))
    await up.close()
  }
}

// ── engine-proc 缺口分支（假引擎进程，系统随机分配的空闲口）──────────────
say('⑦ engine-proc 缺口分支')
const fakeScript = join(work, 'fake-engine.mjs')
// node fake-engine.mjs --port N [--delay-ms X] [--slow-health X]：--delay-ms 推迟开始监听（模拟
// 加载）；--slow-health 监听照常、/health 迟迟不应（模拟「端口已听但没就绪」）。
writeFileSync(fakeScript, [
  "import http from 'node:http'",
  "const arg = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : '' }",
  "const port = Number(arg('--port'))",
  "const delay = Number(arg('--delay-ms') || 0)",
  "const slowHealth = Number(arg('--slow-health') || 0)",
  "const start = () => http.createServer((req, res) => {",
  "  const ok = () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ status: 'ok' })) }",
  "  if (req.url === '/health') { if (slowHealth) setTimeout(ok, slowHealth); else ok() }",
  "  else { res.writeHead(404); res.end() }",
  "}).listen(port, '127.0.0.1')",
  "if (delay) setTimeout(start, delay); else start()",
].join('\n'))
const getHealth = (port) => new Promise((resolvePromise, reject) => {
  const req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: 800 }, (res) => {
    let body = ''
    res.on('data', (c) => { body += c })
    res.on('end', () => { try { resolvePromise(JSON.parse(body)) } catch (e) { reject(e) } })
  })
  req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
  req.on('error', reject)
})
const pathsOf = { bin: fakeScript, binExists: true }
const makeProc = (port, overrides = {}) => ep.createEngineProc({
  id: 'fake',
  label: '假引擎',
  port,
  processName: /node\.exe/i,
  cmdlineMarks: [fakeScript, '--port', String(port)],
  paths: () => pathsOf,
  command: () => ({ program: process.execPath, args: [fakeScript, '--port', String(port)], cwd: work, paths: pathsOf }),
  probe: () => getHealth(port),
  logFile: join(work, `fake-${port}.log`),
  startWaitMs: 15_000,
  pollMs: 300,
  stopWaitMs: 3_000,
  ...overrides,
})

const p1 = await freePort()
{
  // stopOnTimeout:false（comfyui 语义）：超时只报不杀；加载中的登记进程不算死。
  const slow = makeProc(p1, {
    startWaitMs: 900,
    pollMs: 200,
    stopOnTimeout: false,
    command: () => ({ program: process.execPath, args: [fakeScript, '--port', String(p1), '--delay-ms', '6000'], cwd: work, paths: pathsOf }),
  })
  const r = await slow.start()
  check('stopOnTimeout=false：迟迟不就绪 → timeout，如实报', r.ok === false && r.reason === 'timeout', JSON.stringify(r))
  check('超时后在途登记已撤', ep.inflightStart('fake') === null)
  const again = await slow.start()
  check('已登记的进程还在加载：再点启动 → starting，不当成已死再拉一个', again.ok === false && again.reason === 'starting' && again.started === false, JSON.stringify(again))
  check('端口随后起来 = 超时没杀它', (await until(() => ep.tcpUp(p1), 10_000)) === true)
  const stopped = await slow.stop()
  check('显式停止收干净', stopped.ok === true && stopped.stopped === true && (await until(async () => !(await ep.tcpUp(p1)), 5_000)) === true, JSON.stringify(stopped))
}

const p2 = await freePort()
{
  // 外部实例「端口已听、/health 迟迟不应」→ starting。
  const ext = spawn(process.execPath, [fakeScript, '--port', String(p2), '--slow-health', '6000'], { detached: true, stdio: 'ignore', windowsHide: true })
  ext.unref()
  spawned.add(ext.pid)
  check('外部实例端口已听', await until(() => ep.tcpUp(p2), 8_000))
  const proc = makeProc(p2)
  const r = await proc.start()
  check('外部实例加载中（端口在听但未就绪）→ starting，不拉第二个', r.ok === false && r.reason === 'starting', JSON.stringify(r))
  const stopped = await proc.stop()
  check('端口兜底把外部实例停掉', stopped.ok === true && (await until(async () => !(await ep.tcpUp(p2)), 5_000)) === true, JSON.stringify(stopped))
  spawned.clear()
}

const p3 = await freePort()
{
  // spawn 异步 error（ENOENT）→ spawn-failed，不带走宿主。
  const missing = makeProc(p3, { processName: /no-such-engine\.exe/i, cmdlineMarks: [], command: () => ({ program: join(work, 'no-such-engine.exe'), args: ['--port', String(p3)], cwd: work, paths: pathsOf }) })
  const r = await missing.start()
  check('程序不存在（spawn 异步 error）→ spawn-failed + 拉起失败', r.ok === false && r.reason === 'spawn-failed' && r.error.includes('拉起失败'), JSON.stringify(r))
  check('失败后在途登记已撤', ep.inflightStart('fake') === null)
}

const p4 = await freePort()
{
  // stop 与 start 同窗：start 起手 → 立刻 stop → start 在 spawn 前放弃。command() 只记账、
  // 回缺件——守卫万一没拦住也不会真拉起进程（负向对照时测试仍能干净收场）。
  let commandCalled = false
  const proc = ep.createEngineProc({
    id: 'fake-window', label: '假引擎', port: p4, processName: /node\.exe/i,
    paths: () => ({}), probe: () => Promise.resolve(null), logFile: join(work, 'fake-window.log'), pollMs: 200,
    command: () => { commandCalled = true; return { problem: { reason: 'bin-not-found', error: '只记账' }, paths: {} } },
  })
  const starting = proc.start('x')
  const stopped = await proc.stop()
  const r = await starting
  check('start 起手后立刻 stop：start 以 stopped 放弃，没有走到 spawn', r.ok === false && r.reason === 'stopped' && commandCalled === false, JSON.stringify(r))
  check('stop 正常收口', stopped.ok === true, JSON.stringify(stopped))
  check('同窗结束后在途登记已撤', ep.inflightStart('fake-window') === null)
}

clearInflight()
cleanup()
console.log(`engine-guards host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
