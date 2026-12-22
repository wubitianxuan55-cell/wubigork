// breeze-proc.test.mjs — 本地引擎进程托管的回归（2026-12-22 起）：engine-proc.js 的完整生命周期
// 用假引擎进程在临时端口上跑（拉起 → 就绪 → 幂等 → 两级停止 → 外部实例 → 就绪前退出 → 超时 →
// 缺件不拉起），外加 breeze-proc.js 的装机解析与启动计划。全程不碰真实引擎：假引擎是本测试
// 现场写的 node 脚本，端口是系统随机分配的空闲口，真 Breeze 的 8012 不会被探测。
// 用法：node breeze-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import http from 'node:http'
import net from 'node:net'

const lib = process.argv[2]
if (!lib) { console.error('用法: node breeze-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-breeze-proc-smoke-'))
const spawned = new Set()
const cleanup = () => {
  for (const pid of spawned) { try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* 已退出 */ } }
  rmSync(work, { recursive: true, force: true })
}
setTimeout(() => { console.error('WATCHDOG: 测试 90s 内没跑完'); cleanup(); process.exit(3) }, 90_000).unref()

const { createEngineProc, listenerPidFromNetstat, tcpUp } = await import(pathToFileURL(join(lib, 'engine-proc.js')).href)
const breeze = await import(pathToFileURL(join(lib, 'breeze-proc.js')).href)

let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }
const until = async (predicate, timeoutMs) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await predicate()) return true
    await new Promise((r) => setTimeout(r, 150))
  }
  return predicate()
}

// ── 假引擎 ──────────────────────────────────────────────────────
// node fake-engine.mjs --port N [--delay-ms X] [--exit C]：/health 应答与真 Breeze 同形。
const fakeScript = join(work, 'fake-engine.mjs')
writeFileSync(fakeScript, [
  "import http from 'node:http'",
  "const arg = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : '' }",
  "const port = Number(arg('--port'))",
  "const delay = Number(arg('--delay-ms') || 0)",
  "const code = arg('--exit')",
  "if (code) { console.error('fake engine exiting ' + code); process.exit(Number(code)) }",
  "setTimeout(() => {",
  "  http.createServer((req, res) => {",
  "    if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ status: 'ok', sample_rate: 24000, ws_port: port + 1 })) }",
  "    else { res.writeHead(404); res.end() }",
  "  }).listen(port, '127.0.0.1', () => console.log('listening ' + port))",
  "}, delay)",
].join('\n'))

const freePort = () => new Promise((r, j) => {
  const s = net.createServer()
  s.once('error', j)
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) })
})
const getHealth = (port) => new Promise((resolvePromise, reject) => {
  const req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: 800 }, (res) => {
    let body = ''
    res.on('data', (c) => { body += c })
    res.on('end', () => { try { resolvePromise(JSON.parse(body)) } catch (e) { reject(e) } })
  })
  req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
  req.on('error', reject)
})

function makeProc(port, overrides = {}) {
  const paths = { bin: fakeScript, binExists: true }
  const plan = () => ({ program: process.execPath, args: [fakeScript, '--port', String(port)], cwd: work, paths })
  return createEngineProc({
    id: 'fake',
    label: '假引擎',
    port,
    processName: /node\.exe/i,
    cmdlineMarks: [fakeScript, '--port', String(port)],
    paths: () => paths,
    command: () => plan(),
    probe: () => getHealth(port),
    logFile: join(work, `fake-${port}.log`),
    startWaitMs: 15_000,
    pollMs: 300,
    stopWaitMs: 5_000,
    ...overrides,
  })
}

// 直接起一个假引擎（不经托管）：模拟「外部实例」。
function spawnExternal(port) {
  const child = spawn(process.execPath, [fakeScript, '--port', String(port)], { detached: true, stdio: 'ignore', windowsHide: true })
  child.unref()
  spawned.add(child.pid)
  return child.pid
}

say('① netstat 解析：只认本地地址恰以 :端口 结尾的 LISTENING 行')
{
  const text = [
    '',
    '活动连接',
    '',
    '  协议  本地地址          外部地址        状态           PID',
    '  TCP    127.0.0.1:80120        0.0.0.0:0              LISTENING       1111',
    '  TCP    127.0.0.1:8012         0.0.0.0:0              LISTENING       2222',
    '  TCP    127.0.0.1:80121        0.0.0.0:0              LISTENING       3333',
    '  TCP    127.0.0.1:8012         127.0.0.1:5000          ESTABLISHED     4444',
    '  UDP    127.0.0.1:8012         *:*                                    5555',
    '  TCP    [::1]:8012             [::]:0                 LISTENING       6666',
  ].join('\r\n')
  check('取到监听 8012 的 PID，不被 80120 / 80121 冒充', listenerPidFromNetstat(text, 8012) === 2222, String(listenerPidFromNetstat(text, 8012)))
  check('没人监听时回 null', listenerPidFromNetstat(text, 9999) === null)
}

say('② 生命周期：拉起 → 就绪 → 幂等 → 停止')
const port1 = await freePort()
{
  const proc = makeProc(port1)
  const before = await proc.status()
  check('未拉起：running / ready / owned 都是 false', before.running === false && before.ready === false && before.owned === false, JSON.stringify(before))

  const started = await proc.start()
  check('拉起到就绪：ok + started + 就绪事实', started.ok === true && started.started === true && started.facts?.status === 'ok', JSON.stringify(started))
  check('就绪等待有记账（waitedMs）', typeof started.waitedMs === 'number' && started.waitedMs > 0)
  const live = await proc.status()
  check('拉起后：running / ready / owned 都是 true，startedAt 有值', live.running && live.ready && live.owned && typeof live.startedAt === 'string', JSON.stringify(live))

  const again = await proc.start()
  check('再点启动：already-running、不重复拉起', again.ok === true && again.started === false && again.reason === 'already-running', JSON.stringify(again))
  const pid = listenerPidFromNetstat(execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' }), port1)
  check('端口上只有一个监听者', Number.isInteger(pid) && pid > 0, String(pid))

  const stopped = await proc.stop()
  check('停止：ok + stopped，端口不再监听', stopped.ok === true && stopped.stopped === true && (await tcpUp(port1)) === false, JSON.stringify(stopped))
  const after = await proc.status()
  check('停后：running / owned 都是 false', after.running === false && after.owned === false, JSON.stringify(after))
  check('没有残留的假引擎进程', (await until(async () => !listenerPidFromNetstat(execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' }), port1), 5_000)) === true)
}

say('③ 外部实例：已在跑的不重复拉起，占用端口的能停')
const port2 = await freePort()
{
  const proc = makeProc(port2)
  spawnExternal(port2)
  check('外部实例已就绪', await until(() => tcpUp(port2), 10_000))
  const started = await proc.start()
  check('启动：already-running + external，不拉起第二个', started.ok === true && started.started === false && started.reason === 'already-running' && started.external === true, JSON.stringify(started))
  const status = await proc.status()
  check('状态：ready 但不是宿主托管', status.ready === true && status.owned === false, JSON.stringify(status))
  const stopped = await proc.stop()
  check('停止：靠端口监听 PID 兜底杀掉外部实例', stopped.ok === true && stopped.stopped === true && Number.isInteger(stopped.portPid), JSON.stringify(stopped))
  check('端口已释放', (await until(async () => !(await tcpUp(port2)), 5_000)) === true)
  spawned.clear()
}

say('④ 就绪前退出 / 超时 / 缺件不拉起')
const port3 = await freePort()
{
  const exiting = makeProc(port3, { command: () => ({ program: process.execPath, args: [fakeScript, '--port', String(port3), '--exit', '3'], cwd: work, paths: {} }) })
  const r1 = await exiting.start()
  check('进程在就绪前退出：spawn-exited，不等满超时', r1.ok === false && r1.reason === 'spawn-exited', JSON.stringify(r1))
  check('退出后清登记：owned false', (await exiting.status()).owned === false)

  const slow = makeProc(port3, {
    command: () => ({ program: process.execPath, args: [fakeScript, '--port', String(port3), '--delay-ms', '6000'], cwd: work, paths: {} }),
    startWaitMs: 900,
    pollMs: 200,
  })
  const began = Date.now()
  const r2 = await slow.start()
  check('迟迟不就绪：timeout，如实报', r2.ok === false && r2.reason === 'timeout', JSON.stringify(r2))
  check('没有干等满 6 秒的加载', Date.now() - began < 5_000, String(Date.now() - began))
  check('超时自动停：进程已清', (await until(async () => !(await tcpUp(port3)), 5_000)) === true && (await slow.status()).owned === false)

  const missing = makeProc(port3, { command: () => ({ problem: { reason: 'bin-not-found', error: 'fake 缺失' }, paths: { binExists: false } }) })
  const r3 = await missing.start()
  check('缺件：带着原因返回，不拉起', r3.ok === false && r3.reason === 'bin-not-found' && r3.paths?.binExists === false, JSON.stringify(r3))
  check('缺件时端口上什么都没有', (await tcpUp(port3)) === false)
}

say('⑤ Breeze 装机解析与启动计划')
{
  const root = join(work, 'breeze-root')
  const binDir = join(root, 'bin')
  mkdirSync(join(binDir, 'breeze-tts-2-v0.1.5-windows-x64-vulkan'), { recursive: true })
  mkdirSync(join(binDir, 'breeze-tts-2-v0.1.6-windows-x64-vulkan', 'voices'), { recursive: true })
  mkdirSync(join(root, 'model'), { recursive: true })
  writeFileSync(join(binDir, 'breeze-tts-2-v0.1.5-windows-x64-vulkan', 'breeze-server.exe'), '')
  writeFileSync(join(binDir, 'breeze-tts-2-v0.1.6-windows-x64-vulkan', 'breeze-server.exe'), '')
  writeFileSync(join(root, 'model', 'breeze-tts-2-q4_k_m.gguf'), '')

  const found = breeze.resolveInstall(root, {})
  check('多个版本取最高', found.bin.endsWith(join('breeze-tts-2-v0.1.6-windows-x64-vulkan', 'breeze-server.exe')) && found.binExists === true, found.bin)
  check('声线目录在 exe 旁边', found.voicesDirExists === true && found.voicesDir.endsWith(join('v0.1.6-windows-x64-vulkan', 'voices')), found.voicesDir)
  check('没有 q8_0 时回落到目录里的其它 breeze-tts-2 模型', found.modelExists === true && found.model.endsWith('breeze-tts-2-q4_k_m.gguf'), found.model)

  const plan = breeze.buildCommand(found)
  const args = plan.args || []
  check('启动计划：模型 + 回环监听 + 8012 + 声线目录，cwd=exe 目录', plan.program === found.bin && args[0] === found.model
    && args.includes('--host') && args[args.indexOf('--host') + 1] === '127.0.0.1'
    && args[args.indexOf('--port') + 1] === '8012'
    && args[args.indexOf('--voices-dir') + 1] === found.voicesDir && plan.cwd === dirname(found.bin), JSON.stringify(plan))

  const explicit = breeze.resolveInstall(root, { GAEA_BREEZE_BIN: join(binDir, 'breeze-tts-2-v0.1.5-windows-x64-vulkan', 'breeze-server.exe'), GAEA_BREEZE_MODEL: join(root, 'model', 'breeze-tts-2-q4_k_m.gguf') })
  check('环境变量覆写优先', explicit.bin.includes('v0.1.5') && explicit.binExists === true && explicit.modelExists === true, JSON.stringify(explicit))

  const empty = breeze.resolveInstall(join(work, 'nope'), {})
  check('没装：exe / 模型都标缺失', empty.binExists === false && empty.modelExists === false, JSON.stringify(empty))
  check('没装时启动计划给 bin-not-found', breeze.buildCommand(empty).problem?.reason === 'bin-not-found')
  const noModel = { ...found, modelExists: false }
  check('模型缺失时启动计划给 model-not-found', breeze.buildCommand(noModel).problem?.reason === 'model-not-found')
}

cleanup()
console.log(`breeze-proc host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
