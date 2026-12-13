// gaea-proposal host half: registers the /gaea/papi prefix route and proxies it to the
// proposal HTTP face daemon (gaea-proposal-sidecar.exe -http, one for the
// whole app). The daemon spawns lazily on first request; loopback only.
// The browser panel calls same-origin /gaea/papi/* with the app session cookie — this route
// keeps the default `required` auth (same fence as the app's own /api bridge).
//
// 加固（2026-12-13 审查）：spawn 的异步 error 必须接（否则带走宿主进程）；就绪探测
// 失败不永久缓存（此前一次冷启动超时就 503 到宿主重启）；守护退出后重探；客户端
// 断开同断上游；上游空闲超时；回包头全量透传（下载类响应的 content-disposition）。
export const name = 'gaea-proposal'

const PREFIX = '/gaea/papi'
const PORT = process.env['GAEA_PROPOSAL_HTTP_PORT'] || '30967'
const EXE = process.env['GAEA_PROPOSAL_SIDECAR_EXE'] || 'C:\\AI\\Gaea\\runtime\\bin\\gaea-proposal-sidecar.exe'
const START_WAIT_MS = 12 * 1000
const RETRY_COOLDOWN_MS = 5000
const UPSTREAM_IDLE_MS = 3 * 60 * 1000

// 就绪态：null=未探测/已失效（下一次请求重新探测），否则是进行中的探测 Promise
//（成功的结果留在里面；失败的会清回 null）。
let faceReady = null
let lastFailAt = 0
let lastFailWhy = ''
let childHandle = null // 本宿主拉起的守护（只为听它退出）

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function ping(port) {
  return new Promise((resolve) => {
    const net = process.getBuiltinModule('node:net')
    const s = net.connect(Number(port), '127.0.0.1')
    const done = (ok) => {
      s.removeAllListeners()
      s.destroy()
      resolve(ok)
    }
    s.once('connect', () => done(true))
    s.once('error', () => done(false))
    s.setTimeout(1500, () => done(false))
  })
}

function exists(path) {
  try {
    return process.getBuiltinModule('node:fs').existsSync(path)
  } catch {
    return false
  }
}

// daemonEnv 守护进程环境。工作根对齐会话侧旁车：MCP 子进程的 DSH_* 会被宿主
// 剥掉，旁车实际以宿主进程 cwd 为根落证据卡/回滚基线；面板守护原先继承 DSH_HOME
// 落在另一处，两边的证据卡互不可见（会话写的回滚卡在面板里回滚找不到基线）。
// 显式设过 GAEA_PROPOSAL_WORKDIR 的照旧。
function daemonEnv() {
  const env = { ...process.env, 'GAEA_PROPOSAL_HTTP_PORT': PORT }
  if (!env['GAEA_PROPOSAL_WORKDIR']) env['GAEA_PROPOSAL_WORKDIR'] = process.cwd()
  return env
}

// invalidate 就绪态作废（守护退出/上游断开）：下一次请求重新探测，必要时重拉。
function invalidate() {
  faceReady = null
}

// ensureFace 首次请求时探测端口，没起就拉起常驻守护（detached，随 App 存活）。
// 失败不缓存：冷启动超过 12 秒、守护起来又崩，都只是这一次失败，下一次请求重探；
// 连续失败按冷却节流，不给「每个请求拉一个新进程」的机会。
function ensureFace() {
  if (faceReady) return faceReady
  const attempt = (async () => {
    if (await ping(PORT)) return true
    if (lastFailAt && Date.now() - lastFailAt < RETRY_COOLDOWN_MS) return false
    lastFailWhy = ''
    let spawnError = null
    if (!exists(EXE)) {
      lastFailWhy = `旁车未构建（${EXE}）`
      return false
    }
    try {
      const cp = process.getBuiltinModule('node:child_process')
      const child = cp.spawn(EXE, ['-http', `127.0.0.1:${PORT}`], { detached: true, stdio: 'ignore', env: daemonEnv() })
      // spawn 的异步 error（ENOENT/EACCES）必须有人接：没有监听器的 error 事件是
      // 未捕获异常，直接带走宿主进程。exe 是不入库的构建产物，干净检出就会触发。
      child.on('error', (e) => {
        spawnError = String((e && e.message) || e)
        if (childHandle === child) childHandle = null
      })
      child.on('exit', () => {
        if (childHandle === child) childHandle = null
        invalidate()
      })
      childHandle = child
      child.unref()
    } catch (e) {
      spawnError = String((e && e.message) || e)
    }
    const started = Date.now()
    while (!spawnError && Date.now() - started < START_WAIT_MS) {
      await sleep(300)
      if (await ping(PORT)) return true
    }
    lastFailWhy = spawnError ? `拉起失败: ${spawnError}` : `${START_WAIT_MS / 1000} 秒内未就绪`
    return false
  })()
  faceReady = attempt
  attempt.then((ok) => {
    if (faceReady === attempt && ok !== true) faceReady = null
    if (ok !== true) {
      lastFailAt = Date.now()
      console.warn(`[gaea-proposal] http face not ready: ${lastFailWhy}`)
    }
  }, (e) => {
    lastFailWhy = String((e && e.message) || e)
    if (faceReady === attempt) faceReady = null
    lastFailAt = Date.now()
  })
  return attempt
}

function proxy(req, res) {
  const http = process.getBuiltinModule('node:http')
  const inner = req.url.startsWith(PREFIX) ? '/api' + req.url.slice(PREFIX.length) : req.url
  const headers = { 'content-type': req.headers['content-type'] || 'application/json' }
  if (req.headers['content-length']) headers['content-length'] = req.headers['content-length']
  const up = http.request({ host: '127.0.0.1', port: Number(PORT), path: inner, method: req.method, headers }, (pr) => {
    for (const [key, value] of Object.entries(pr.headers)) {
      if (key !== 'transfer-encoding' && key !== 'connection') res.setHeader(key, value)
    }
    res.statusCode = pr.statusCode || 500
    pr.pipe(res)
  })
  const fail = (code, error) => {
    invalidate() // 上游断了：下一次请求重新探测，必要时重拉
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.statusCode = code
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(JSON.stringify({ ok: false, error }))
  }
  up.on('error', () => fail(502, 'proposal face proxy error'))
  up.setTimeout(UPSTREAM_IDLE_MS, () => up.destroy(new Error('upstream idle timeout')))
  // 客户端中途断开（面板取消/关页）同断上游：守护侧 r.Context() 随之取消，
  // 出图/长文构建不再白跑到结束才丢结果。
  res.on('close', () => {
    if (!res.writableFinished) up.destroy()
  })
  req.pipe(up)
}

function unavailable(response) {
  response.statusCode = 503
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.setHeader('cache-control', 'no-store')
  response.end(JSON.stringify({ ok: false, error: 'proposal http face unavailable', detail: lastFailWhy || '' }))
}

function registerRoutes(ctx) {
  const webServer = ctx.webServer
  if (webServer === undefined) return () => {}
  return webServer.register({
    kind: 'prefix',
    path: PREFIX,
    handler: (request, response) => {
      ensureFace().then((ok) => {
        if (ok !== true) {
          unavailable(response)
          return
        }
        proxy(request, response)
      }, () => unavailable(response))
    },
  })
}

/** Services required before mounting: the webserver carries the proxy route. */
export const inject = ['webServer']

export function apply(ctx) {
  ctx.effect(() => registerRoutes(ctx), 'gaea-proposal: api proxy route')
}
