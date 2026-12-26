#!/usr/bin/env node
// host-cpu-profile.mjs — 给运行中的 3094 宿主挂 Node 采样剖析器，回答「宿主为什么卡/单核满载」。
//
//   node scripts/host-cpu-profile.mjs [seconds=45] [--pid <pid>] [--json <out.json>]
//
// 做法：按身份找到 3094 回环监听进程（命令行须是本仓库的 dsh web 宿主，认不出就拒），
// process._debugProcess(pid) 让它在 9229 口开 inspector → CDP Profiler 采样（只采样、
// 不暂停进程；结束后让宿主自己关掉 inspector）。输出三张表：按包的包含耗时、按函数的
// 自耗时、最热的几条调用栈。
//
// 来历（2026-12-20）：桌面与手机端页面首字节 4–20 秒、宿主单核 100% 阵发满载。RPC 单发
// 只要几十毫秒、重启前的 CPU 采样又常常恰好落在空闲段——靠猜定位不了。挂剖析器抓 90 秒，
// 80% 采样落在 dsh-ops 的 session-shells reconcile（每轮把会话 bash 层撤下再重发布，
// 连带全量工具面重算），当次钉死根因、用户令摘除该插件。以后再遇到「整体变慢」先跑它。
//
// 注意：
// - 事件循环被卡死时连 inspector 的 Runtime.evaluate 都可能超时——那就直接重启 3094。
// - 9229 口若被别的 Node 进程的 inspector 占着，_debugProcess 开不出来，换机器/换时间再跑。
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const seconds = Number(args.find((a) => /^\d+$/.test(a)) || 45)
const pidArg = args.includes('--pid') ? Number(args[args.indexOf('--pid') + 1]) : 0
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : ''
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function findHostPid() {
  // netstat -ano：取「127.0.0.1:3094 LISTENING」那一行的 pid（手机线有 per-NIC portproxy，只认回环行）
  const out = execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' })
  const row = out.split(/\r?\n/u).map((l) => l.trim().split(/\s+/u)).find((c) => c[0] === 'TCP' && c[1] === '127.0.0.1:3094' && c[3] === 'LISTENING')
  return row ? Number(row[4]) : 0
}
function commandLineOf(pid) {
  const out = execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`], { encoding: 'utf8' })
  return out.trim()
}

const pid = pidArg || findHostPid()
if (!pid) {
  console.error('no loopback listener on 127.0.0.1:3094')
  process.exit(2)
}
const command = commandLineOf(pid)
if (!/[\\/]@deepseek-ai[\\/]dsh[\\/]lib[\\/]bin\.js"?\s+web\s+--host 127\.0\.0\.1\s+--port 3094/u.test(command)) {
  console.error(`pid ${pid} is not the dsh web host on 3094 -- refusing to attach: ${command.slice(0, 160)}`)
  process.exit(2)
}
console.log(`host pid ${pid}; sampling for ${seconds}s ...`)

execFileSync(process.execPath, ['-e', `process._debugProcess(${pid})`], { stdio: 'ignore' })
// attach 之后的每一条退出路径（没探到 target 的早退、WebSocket 握手失败、剖析中途
// 抛错）都必须尽力把宿主的 9229 inspector 关回去——只有 process._debugEnd() 关得掉
// （见 finally 里的说明），落在 try/finally 之外就会把调试口一直留在宿主上。
let ws = null
let profile
try {
  let target = null
  for (let i = 0; i < 60 && !target; i += 1) {
    try {
      const list = await (await fetch('http://127.0.0.1:9229/json', { signal: AbortSignal.timeout(1000) })).json()
      target = list[0] || null
    } catch { /* 还没开 */ }
    if (!target) await sleep(250)
  }
  if (!target) throw new Error('inspector did not open on 127.0.0.1:9229')
  ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws ' + (e.message || ''))) })
  let seq = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result)
    }
  }
  const send = (method, params = {}, timeoutMs = 15000) => new Promise((res, rej) => {
    const id = ++seq
    const t = setTimeout(() => { pending.delete(id); rej(new Error(method + ' timeout')) }, timeoutMs)
    pending.set(id, { res: (v) => { clearTimeout(t); res(v) }, rej: (e) => { clearTimeout(t); rej(e) } })
    ws.send(JSON.stringify({ id, method, params }))
  })

  await send('Profiler.enable')
  await send('Profiler.setSamplingInterval', { interval: 2000 })
  await send('Profiler.start')
  for (let i = 0; i < seconds; i += 1) await sleep(1000)
  ;({ profile } = await send('Profiler.stop', {}, 30000))
} catch (err) {
  console.error(String(err.message || err))
  process.exitCode = 2
} finally {
  // 让宿主自己收掉调试口，再断开。signal 式开出来的主线程 inspector 上 inspector.close()
  // 不起作用（2026-12-20 实测 9229 口还开着）；process._debugEnd() 才关得掉——连得上
  // 就发。早退路径（没探到 target / 握手失败）手上的 socket 不可用：再探一次 9229，
  // inspector 其实已开的话补发一次；还连不上就是没开成，没什么可关的。
  try {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ id: 99999, method: 'Runtime.evaluate', params: { expression: 'process._debugEnd()' } }))
      await sleep(800)
      ws.close()
    } else {
      const list = await (await fetch('http://127.0.0.1:9229/json', { signal: AbortSignal.timeout(2000) })).json()
      const target = list[0] || null
      if (target) {
        const late = new WebSocket(target.webSocketDebuggerUrl)
        await new Promise((res, rej) => {
          late.onopen = res
          late.onerror = () => rej(new Error('ws'))
          setTimeout(() => rej(new Error('ws timeout')), 3000)
        })
        late.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'process._debugEnd()' } }))
        await sleep(800)
        late.close()
        console.error('closed the inspector left open by an early exit')
      }
    }
  } catch { /* 关不掉就直说不了什么——宿主侧回环调试口留着只能靠重启 3094 收 */ }
}
if (jsonOut && profile) writeFileSync(jsonOut, JSON.stringify(profile))
if (profile) report(profile)

function report(p) {
  const nodes = new Map(p.nodes.map((n) => [n.id, n]))
  const parent = new Map()
  for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id)
  const pkgOf = (url) => {
    const m = /(?:^|[\\/])node_modules[\\/](?:@[^\\/]+[\\/])?([^\\/]+)[\\/](.*)$/u.exec(url)
    if (!m) return url ? url.split(/[\\/]/u).pop().slice(0, 40) : '(native)'
    return `${m[1]} :: ${m[2].split(/[\\/]/u).slice(0, 2).join('/')}`
  }
  const frameKey = (cf) => `${cf.functionName || '(anonymous)'}  ${cf.url ? cf.url.split(/[\\/]/u).slice(-3).join('/') : ''}:${cf.lineNumber + 1}`
  const self = new Map()
  const pack = new Map()
  const groups = new Map()
  const total = p.samples.length
  const pct = (n) => `${(100 * n / total).toFixed(1)}%`
  for (const id of p.samples) {
    const chain = []
    for (let cur = id; cur !== undefined; cur = parent.get(cur)) chain.unshift(nodes.get(cur).callFrame)
    const leaf = chain[chain.length - 1]
    const k = frameKey(leaf)
    self.set(k, (self.get(k) || 0) + 1)
    for (const pkg of new Set(chain.map((cf) => (cf.url ? pkgOf(cf.url) : `(no url) ${cf.functionName || ''}`)))) pack.set(pkg, (pack.get(pkg) || 0) + 1)
    const gk = chain.slice(0, 9).map((cf) => cf.functionName || '(anon)').join('>')
    if (!groups.has(gk)) groups.set(gk, { n: 0, chain })
    groups.get(gk).n += 1
  }
  console.log(`\nsamples ${total} (2ms each = ~${Math.round(total * 2 / 1000)}s of main-thread time)`)
  console.log('\n== inclusive by package ==')
  for (const [name, n] of [...pack.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16)) console.log(pct(n).padStart(7), name)
  console.log('\n== self time by function ==')
  for (const [k, n] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(pct(n).padStart(7), k.slice(0, 150))
  console.log('\n== hottest stacks (root -> leaf) ==')
  for (const [gk, v] of [...groups.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 3)) {
    console.log(`--- ${v.n} samples`)
    v.chain.slice(0, 22).forEach((cf, i) => console.log(`${String(i).padStart(3)} ${(cf.functionName || '(anon)')}@${(cf.url || '').split(/[\\/]/u).slice(-3).join('/')}:${cf.lineNumber + 1}`.slice(0, 140)))
  }
}
