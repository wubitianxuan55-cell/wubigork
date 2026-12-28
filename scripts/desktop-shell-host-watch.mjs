#!/usr/bin/env node
// desktop-shell-host-watch.mjs — 桌面壳「宿主守望」的活体验证（2026-12-28），全程假宿主 + 假启动器，
// 不碰 3094 上的真宿主、不碰真启动器；探针壳以自启模式起（窗口不出、留在托盘），不打扰正在用电脑的人。
//
// 背景：页面在位而宿主整个没了时，页面里的网关断开不触发 did-fail-load，壳此前停在离线页不自愈
// （08:51 事故）。修法 src/host-watch.js：页面就位时每 15 秒探一次匿名图标路由，连续 3 次不应答
// 就 scheduleReconnect(0) → openGaea → 启动器。本量具把这条链在真壳上走一遍：
//   1. 假宿主在随机端口服务 / 与 /gaea-desktop/icon-256.png；探针壳（DSH_WEB_PORT=该端口、
//      GAEA_SHELL_LAUNCHER=记录型假启动器）冷启动连上它——启动器第 1 次被调用；
//   2. 等 36 秒对照：宿主活着时守望不误触发（启动器仍只调了 1 次、misses=0）；
//   3. 场景 A：关假宿主，记 T0；守望应在 T0 + 30~45s（15s × 3，相位不定）触发重新交接 → 启动器第 2 次
//      被调用（假启动器写标记、睡 4 秒，量具按原端口重开假宿主，模拟「启动器把宿主拉起来」）→
//      壳「已连接（启动器）」；
//   4. 断言：本轮壳日志有「宿主连续 3 次不应答」、第 2 次调用落在 T0+30~60s、壳回到已连接态、启动器停在 2 次；
//   5. 场景 B：宿主再没了而启动器拉不起来（量具不重开）——壳应在数次后停在失败页（重连上限生效），不无限转。
//
//   node scripts/desktop-shell-host-watch.mjs
//   需要 runtime\desktop-shell\Gaea.exe 是含 host-watch 的新包（壳版本 ≥ 0.2.3）。
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const probe = join(root, 'scripts', 'desktop-shell-probe.mjs')
const shellLog = join(root, 'home', 'logs', 'desktop-shell.log')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const logLines = () => (existsSync(shellLog) ? readFileSync(shellLog, 'utf8').split(/\r?\n/) : [])

// ---- 版本门：旧包没有守望，跑了也是白跑 ------------------------------------------------
const manifest = JSON.parse(readFileSync(join(root, 'runtime', 'desktop-shell', 'version.json'), 'utf8'))
const [maj, min, patch] = String(manifest.version).split('.').map(Number)
const hasWatch = maj > 0 || min > 2 || (min === 2 && patch >= 3)
if (!hasWatch) { console.log(`FAIL 壳 ${manifest.version} 没有宿主守望（≥ 0.2.3 才有）：先 node tools\\gaea-desktop-shell\\build.mjs`); process.exit(1) }

// ---- 假宿主 ------------------------------------------------------------------------------
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><title>fake gaea host</title></head><body><h1 id="fake">fake gaea host</h1></body></html>'
let server = null
let hostPort = 0
let iconHits = 0
// port=0 首次拿随机端口；重开时必须绑回同一个端口——假启动器给壳的地址写死了它
const startFakeHost = (port = 0) => new Promise((resolve, reject) => {
  server = createServer((request, response) => {
    if (request.url.startsWith('/gaea-desktop/icon-256.png')) { iconHits++; response.writeHead(200, { 'content-type': 'image/png' }); response.end(Buffer.alloc(2048, 7)); return }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); response.end(PAGE)
  })
  server.on('error', reject)
  server.listen(port, '127.0.0.1', () => { hostPort = server.address().port; resolve() })
})
const stopFakeHost = () => new Promise((resolve) => { if (server) { server.closeAllConnections?.(); server.close(() => resolve()) } else resolve() })

// ---- 记录型假启动器：每次调用追加一行时间戳；第 2 次起多睡 4 秒给量具重开假宿主的时间窗 ----------
// 端口在假宿主起来之后才知道，所以文件在 startFakeHost() 之后生成（writeFakeLauncher）。
const work = join(tmpdir(), `gaea-host-watch-${Date.now()}`)
mkdirSync(work, { recursive: true })
const calls = join(work, 'calls.log')
const fakeLauncher = join(work, 'fake-launcher.ps1')
const writeFakeLauncher = () => writeFileSync(fakeLauncher, [
  "$ErrorActionPreference = 'Stop'",
  `$lines = @(Get-Content '${calls}' -ErrorAction SilentlyContinue | Where-Object { $_ })`,
  '$n = $lines.Count + 1',
  `Add-Content -Path '${calls}' -Value (('{0} {1}' -f $n, [DateTimeOffset]::Now.ToUnixTimeMilliseconds()))`,
  "if ($n -ge 2) { Start-Sleep -Seconds 4 }",
  "Write-Output 'fake launcher: bringing the host up'",
  `Write-Output 'GAEA_URL=http://127.0.0.1:${hostPort}/?token=faketoken'`,
  '',
].join('\r\n'))
const callCount = () => (existsSync(calls) ? readFileSync(calls, 'utf8').split(/\r?\n/).filter(Boolean).length : 0)
const callTimes = () => (existsSync(calls) ? readFileSync(calls, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => Number(line.split(' ')[1])) : [])

const shellProbe = (cmd, args = [], env = {}) => spawnSync(process.execPath, [probe, cmd, ...args], { cwd: root, encoding: 'utf8', timeout: 60000, env: { ...process.env, ...env } })
const redact = (text) => String(text).replace(/token=[A-Za-z0-9_-]+/g, 'token=<redacted>')
// 探针壳主进程里读状态（经 inspect 口）；壳没了 / 口不通回 null
const shellState = () => {
  const r = shellProbe('eval', ['JSON.stringify({ booting: __gaeaShellDebug.state.booting, onConnectingPage: __gaeaShellDebug.state.onConnectingPage, lastUrl: !!__gaeaShellDebug.state.lastUrl, misses: __gaeaShellDebug.hostWatch.misses, running: __gaeaShellDebug.hostWatch.running })'])
  try { return JSON.parse((r.stdout || '').trim()) } catch { return null }
}
// 等到谓词成立或超时；中途探针壳没了就早退（别对着一个不存在的壳傻等）
async function waitState(pred, ms, stepMs = 1000) {
  const until = Date.now() + ms
  let last = null
  while (Date.now() < until) {
    last = shellState()
    if (!last) return { state: null, lost: true }
    if (pred(last)) return { state: last, lost: false }
    await sleep(stepMs)
  }
  return { state: last, lost: false }
}

let launched = false
let logStart = logLines().length
try {
  await startFakeHost()
  writeFakeLauncher()
  console.log(`fake host on 127.0.0.1:${hostPort}`)

  // 1. 探针壳冷启动（自启模式：不出窗口）→ 假启动器第 1 次被调用 → 连上假宿主
  logStart = logLines().length
  const launch = shellProbe('launch', ['--no-url', '--cold', fakeLauncher, '--autostart'], { DSH_WEB_PORT: String(hostPort) })
  console.log(redact((launch.stdout || launch.stderr || '').trim()))
  launched = true
  let r = await waitState((s) => s.lastUrl && !s.booting && callCount() >= 1, 60000)
  check('1a 壳经启动器连上假宿主（冷启动路径）', !r.lost && r.state.lastUrl && !r.state.booting && !r.state.onConnectingPage, JSON.stringify(r.state))
  check('1b 守望已在跑', !r.lost && r.state.running, JSON.stringify(r.state))
  check('1c 启动器只被调了 1 次', callCount() === 1, `calls=${callCount()}`)
  const windows = redact((shellProbe('eval', ['JSON.stringify(__gaeaShellDebug.windows())']).stdout || '').trim())
  check('1d 探针壳没出窗口（自启模式，不打扰人）', /"visible":false/.test(windows) || /\[\]/.test(windows), windows.slice(0, 160))

  // 2. 对照：宿主活着时守望不误触发
  const before = iconHits
  await sleep(36000)
  r = await waitState(() => true, 5000)
  check('2 宿主活着时守望不误触发：36 秒内探测在跑、启动器仍是 1 次、misses=0', !r.lost && iconHits > before && callCount() === 1 && r.state.misses === 0, `iconHits ${before}->${iconHits}, calls=${callCount()}, state=${JSON.stringify(r.state)}`)
  if (r.lost) throw new Error('探针壳不在了（被关掉了？）')

  // 3. 场景 A：关假宿主，守望应在 ~30~45s 后重新交接
  await stopFakeHost()
  const t0 = Date.now()
  console.log('fake host stopped at T0; waiting for the watch to hand over...')
  let handedAt = 0
  for (let i = 0; i < 140; i++) { await sleep(500); if (callCount() >= 2) { handedAt = Date.now(); break } }
  check('3a 宿主没了之后壳自动重新交接（启动器第 2 次被调用）', handedAt > 0, `calls=${callCount()} after ${Math.round((Date.now() - t0) / 1000)}s`)
  const second = callTimes()[1] || 0
  const gap = second ? (second - t0) / 1000 : -1
  // 探测是 15 秒一拍、相位不定：关宿主那一刻离下一拍 0~15 秒，三拍失败 = T0 + 30~45 秒，加启动器进程起来的一两秒
  check('3b 重新交接落在 T0 + 30~60 秒（15s × 3 次不应答，相位不定）', gap >= 30 && gap <= 60, `gap=${gap.toFixed(1)}s`)
  if (handedAt > 0) {
    // 启动器在多睡的窗口里：量具把假宿主按原端口重开（模拟启动器把宿主拉起来），再等它吐地址、壳加载
    await startFakeHost(hostPort)
    await sleep(5000)
    r = await waitState((s) => s.lastUrl && !s.booting && !s.onConnectingPage, 60000)
    check('3c 壳经启动器给的地址重新连上（已连接态）', !r.lost && r.state.lastUrl && !r.state.booting && !r.state.onConnectingPage, JSON.stringify(r.state))
    await sleep(20000)
    check('3d 没有再误触发（启动器停在 2 次）', callCount() === 2, `calls=${callCount()}`)
  }

  // 4. 本轮壳日志（只看探针壳启动之后写的行：日志是追加的，上一轮的记录还在尾部）
  const log = logLines().slice(logStart).join('\n')
  check('4a 壳日志记了「宿主连续 3 次不应答…重新交接」', /宿主连续 3 次不应答/.test(log))
  check('4b 壳日志记了交给启动器与重新连上', /宿主不在位或凭据已失效，交给启动器/.test(log) && /已连接（启动器）/.test(log))

  // 5. 场景 B：宿主又没了、这次「启动器也拉不起来」（量具不重开假宿主）——壳应停在失败页，不无限转。
  //    两分钟三次的保护要在页面真加载成之后才清计数（2026-12-28 修：此前清在加载前，首轮活体里转了 11 次）。
  //    预期：守望 → 启动器 #2 → 加载失败 → 重连 → #3 → 失败 → 重连 → #4 → 失败 → 第 4 次重连被拒 → 停。
  await stopFakeHost()
  console.log('fake host stopped again (launcher will not bring it back); waiting for the shell to settle on the failed page...')
  // 失败页按设计一定会弹出来给人看（藏着错误没有出路）；探针壳的这扇窗每 2 秒收一次，别让它留在人眼前
  const settleUntil = Date.now() + 100000
  while (Date.now() < settleUntil) { await sleep(2000); shellProbe('eval', ['(() => { if (__gaeaShellDebug.windows().some((w) => w.visible)) __gaeaShellDebug.hide(); return 1 })()']) }
  const callsEnd = callCount()
  await sleep(12000)
  r = await waitState(() => true, 5000)
  check('5a 壳停在失败页（onConnectingPage 且 booting=false），不再转', !r.lost && r.state.onConnectingPage && !r.state.booting, JSON.stringify(r.state))
  check('5b 启动器共 4 次（冷启动 1 + 守望 1 + 重连上限 3 − 1）且 12 秒内没再涨', callsEnd === 4 && callCount() === 4, `calls=${callCount()}`)
  const logEnd = logLines().slice(logStart).join('\n')
  check('5c 壳日志记了「两分钟内自动重连已达三次，停止自动重连」', /两分钟内自动重连已达三次/.test(logEnd))
} finally {
  if (launched) { const q = shellProbe('quit'); console.log(redact((q.stdout || q.stderr || '').trim())) }
  await stopFakeHost()
  rmSync(work, { recursive: true, force: true })
}
console.log(`desktop-shell-host-watch: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
