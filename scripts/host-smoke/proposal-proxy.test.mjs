// proposal-proxy.test.mjs — 方案宿主半边（/gaea/papi 代理 + 旁车守护拉起）回归。
// 不 spawn 真旁车：上游是测试内自起的假 daemon（顶住 GAEA_PROPOSAL_HTTP_PORT 端口，
// ping 成功就不会走 spawn）；「拉起失败」路用假启动器（.cmd，Node 会同步拒起）。
// 自带临时家（DSH_HOME 指临时目录）、fetch 安全网只放行本测试的前置假源。
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import http from 'node:http'

const lib = process.argv[2]
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

// 宿主进程级安全账：任何未处理 rejection / 未捕获异常都记下，收口时必须为 0
//（2026-12-13 审查加固的核心就是「不能带走宿主进程」）。
let unhandled = 0, uncaught = 0
process.on('unhandledRejection', () => { unhandled += 1 })
process.on('uncaughtException', () => { uncaught += 1 })

const tmpHome = mkdtempSync(join(tmpdir(), 'gaea-proposal-proxy-home-'))
process.env.DSH_HOME = tmpHome

// ── 假上游 daemon：记录收到的请求，回一份可核对的 JSON ──
const seen = []
let slowAbortSeen = false
let upstream = null
function startUpstream() {
  return new Promise((resolve) => {
    upstream = http.createServer((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const body = Buffer.concat(chunks)
        seen.push({ url: req.url, method: req.method, headers: req.headers, body: body.toString('utf8') })
        if (req.url.startsWith('/api/slow')) {
          // 不收尾的流式回包：客户端断开时应看到本请求被掐断
          res.writeHead(200, { 'content-type': 'application/json', 'x-custom-probe': 'yes' })
          const timer = setInterval(() => res.write('{"tick":1}'), 100)
          res.on('close', () => { clearInterval(timer); slowAbortSeen = true })
          return
        }
        if (req.url.startsWith('/api/missing')) {
          res.writeHead(404, { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="x.docx"' })
          res.end(JSON.stringify({ ok: false, error: 'no such thing' }))
          return
        }
        res.writeHead(200, { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="y.json"', 'x-custom-probe': 'yes' })
        res.end(JSON.stringify({ ok: true, saw: { url: req.url, method: req.method, body } }))
      })
    })
    upstream.listen(0, '127.0.0.1', () => resolve(upstream.address().port))
  })
}

const upstreamPort = await startUpstream()
process.env.GAEA_PROPOSAL_HTTP_PORT = String(upstreamPort)

// 假启动器：存在的 .cmd 文件（Node ≥20.12 无 shell 拒起 .cmd → 同步 EINVAL，
// 正好走「spawn 的异步 error 必须有人接」的加固路径，且不会真的起进程）。
const launcherDir = mkdtempSync(join(tmpdir(), 'gaea-proposal-launcher-'))
const launcher = join(launcherDir, 'fake-proposal-sidecar.cmd')
writeFileSync(launcher, '@echo off\r\nexit /b 1\r\n')
process.env.GAEA_PROPOSAL_SIDECAR_EXE = launcher

// fetch 安全网：本回归只许打本测试的前置假源，任何别的联网都是缺陷。
const realFetch = globalThis.fetch
let frontPort = 0
const allowed = () => `http://127.0.0.1:${frontPort}`
globalThis.fetch = (input, init) => {
  const url = String(typeof input === 'string' ? input : input.url)
  if (new URL(url).origin !== allowed()) {
    return Promise.reject(new Error(`fetch 安全网：只放行 ${allowed()}，收到 ${new URL(url).origin}`))
  }
  return realFetch(input, init)
}

// spawn 计数：冷却节流断言用（模块每次经 process.getBuiltinModule 取 cp，补丁生效）。
const cp = process.getBuiltinModule('node:child_process')
const origSpawn = cp.spawn
let spawnCalls = 0
cp.spawn = function (...args) { spawnCalls += 1; return origSpawn.apply(this, args) }

// 前置假源：宿主半边经 webServer.register 挂的路由由它驱动。
let handler = null
const front = http.createServer((req, res) => handler(req, res))
await new Promise((resolve) => front.listen(0, '127.0.0.1', resolve))
frontPort = front.address().port

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
const disposers = []
const ctx = {
  effect: (fn, _label) => { const d = fn(); disposers.push(d); return d },
  webServer: { register: (spec) => { handler = spec.handler; return () => { handler = null } } },
}
mod.apply(ctx)

check('注册 /gaea/papi prefix 路由', handler !== null)
try {
  // 透传：GET + 路径改写 + 回包头
  const res = await fetch(`${allowed()}/gaea/papi/proposals?keyword=`)
  const doc = await res.json()
  check('GET 200 且回包 JSON', res.status === 200 && doc.ok === true)
  check('路径改写为上游 /api/*', seen.at(-1)?.url === '/api/proposals?keyword=', seen.at(-1)?.url)
  check('回包头全量透传（content-disposition / x-custom-probe）', res.headers.get('content-disposition')?.includes('y.json') && res.headers.get('x-custom-probe') === 'yes')
  check('GET 缺 content-type 时给上游缺省 application/json', seen.at(-1)?.headers['content-type'] === 'application/json')

  // 透传：POST + 请求体
  const payload = JSON.stringify({ title: '测试方案', mode: 'append' })
  const post = await fetch(`${allowed()}/gaea/papi/proposal`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload })
  const postDoc = await post.json()
  check('POST 200', post.status === 200 && postDoc.ok === true)
  check('请求体原样到达上游', seen.at(-1)?.body === payload, seen.at(-1)?.body)
  check('content-type / content-length 透传', seen.at(-1)?.headers['content-type'] === 'application/json' && Number(seen.at(-1)?.headers['content-length']) === Buffer.byteLength(payload))

  // 上游非 200 状态码原样回传
  const miss = await fetch(`${allowed()}/gaea/papi/missing`)
  check('上游 404 原样回传', miss.status === 404)

  // 客户端中途断开 → 上游同断（2026-12-13 加固：不白跑到结束）。
  // 注意 fetch 在响应头就 resolve，要读 body 到底才会等到 abort。
  const aborting = fetch(`${allowed()}/gaea/papi/slow`, { signal: AbortSignal.timeout(400) })
    .then((res) => res.text().then(() => 'completed', () => 'aborted'))
    .catch(() => 'aborted')
  const outcome = await aborting
  check('客户端断开不炸前置请求', outcome === 'aborted', String(outcome))
  for (let i = 0; i < 30 && !slowAbortSeen; i++) await new Promise((r) => setTimeout(r, 100))
  check('上游感知客户端断开', slowAbortSeen)

  // 上游断线：缓存还热 → 502；下一请求重探 → 假启动器「拉起失败」；紧接的请求落在冷却窗内不再拉起
  await new Promise((resolve) => {
    upstream.closeAllConnections?.()
    upstream.close(() => resolve())
  })
  upstream = null
  const dead = await fetch(`${allowed()}/gaea/papi/proposals`)
  const deadDoc = await dead.json()
  check('上游断线当拍 502', dead.status === 502 && deadDoc.ok === false && deadDoc.error === 'proposal face proxy error', JSON.stringify(deadDoc))
  check('502 带 no-store', dead.headers.get('cache-control') === 'no-store')
  const spawnsAfter502 = spawnCalls
  const un = await fetch(`${allowed()}/gaea/papi/proposals`)
  const unDoc = await un.json()
  check('重探失败 503 unavailable', un.status === 503 && unDoc.ok === false && unDoc.error === 'proposal http face unavailable', JSON.stringify(unDoc))
  check('detail 记录拉起失败（假启动器被拒起，没起真进程）', typeof unDoc.detail === 'string' && (unDoc.detail.includes('拉起失败') || unDoc.detail.includes('未就绪')), unDoc.detail)
  check('失败当拍确实尝试过拉起', spawnCalls > spawnsAfter502, String(spawnCalls))
  const cd = await fetch(`${allowed()}/gaea/papi/proposals`)
  const cdDoc = await cd.json()
  check('冷却窗内的紧接请求 503 且不再拉起', cd.status === 503 && cdDoc.ok === false && spawnCalls === spawnsAfter502 + 1, `spawnCalls=${spawnCalls}`)
} finally {
  for (const d of disposers) { try { d?.() } catch { /* 收尾不挡结果 */ } }
  cp.spawn = origSpawn
  globalThis.fetch = realFetch
  await new Promise((resolve) => front.close(() => resolve()))
  front.closeAllConnections?.()
  if (upstream) await new Promise((resolve) => { upstream.closeAllConnections?.(); upstream.close(() => resolve()) })
}

// 换一份模块实例（EXE 指到不存在路径）：「旁车未构建」路，且全程没拉过进程
{
  const missingExe = join(launcherDir, 'not-built.exe')
  process.env.GAEA_PROPOSAL_SIDECAR_EXE = missingExe
  const mod2 = await import(pathToFileURL(join(lib, 'index.js')).href + '?not-built')
  let handler2 = null
  const front2 = http.createServer((req, res) => handler2(req, res))
  await new Promise((resolve) => front2.listen(0, '127.0.0.1', resolve))
  const allowed2 = `http://127.0.0.1:${front2.address().port}`
  globalThis.fetch = (input, init) => {
    const url = String(typeof input === 'string' ? input : input.url)
    if (new URL(url).origin !== allowed2) return Promise.reject(new Error(`fetch 安全网：只放行 ${allowed2}`))
    return realFetch(input, init)
  }
  try {
    mod2.apply({ effect: (fn) => fn(), webServer: { register: (spec) => { handler2 = spec.handler; return () => {} } } })
    const res = await fetch(`${allowed2}/gaea/papi/proposals`)
    const doc = await res.json()
    check('旁车未构建 → 503 带 detail', res.status === 503 && doc.ok === false && doc.error === 'proposal http face unavailable' && doc.detail.includes('旁车未构建'), JSON.stringify(doc))
  } finally {
    globalThis.fetch = realFetch
    await new Promise((resolve) => front2.close(() => resolve()))
    front2.closeAllConnections?.()
  }
}

rmSync(launcherDir, { recursive: true, force: true })
rmSync(tmpHome, { recursive: true, force: true })
check('全程无未处理 rejection / 未捕获异常', unhandled === 0 && uncaught === 0, `unhandled=${unhandled} uncaught=${uncaught}`)
console.log(`\nproposal-proxy host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
