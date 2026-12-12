// gaea-proposal host half: registers the /gaea/papi prefix route and proxies it
// to the proposal HTTP face daemon (gaea-proposal-sidecar.exe -http, one for
// the whole app). The daemon spawns lazily on first request; loopback only.
// The browser panel calls same-origin /gaea/papi/* with the app session cookie —
// this route keeps the default `required` auth (same fence as the app's own
// /api bridge). (M3.5, 照 gaea-cost 同款。)
export const name = 'gaea-proposal'

const PORT = process.env.GAEA_PROPOSAL_HTTP_PORT || '30967'
const EXE = process.env.GAEA_PROPOSAL_SIDECAR_EXE || 'C:\\AI\\Gaea\\runtime\\bin\\gaea-proposal-sidecar.exe'
let faceReady = null

function ping(port) {
  return new Promise((resolve) => {
    const net = process.getBuiltinModule('node:net')
    const s = net.connect(Number(port), '127.0.0.1')
    s.once('connect', () => { s.destroy(); resolve(true) })
    s.once('error', () => { s.destroy(); resolve(false) })
  })
}

// ensureFace 首次请求时探测端口，没起就拉起常驻守护（detached，随 App 存活）。
function ensureFace() {
  if (faceReady) return faceReady
  faceReady = (async () => {
    if (await ping(PORT)) return true
    try {
      const cp = process.getBuiltinModule('node:child_process')
      const child = cp.spawn(EXE, ['-http', `127.0.0.1:${PORT}`], {
        detached: true,
        stdio: 'ignore',
        env: { ...process.env, GAEA_PROPOSAL_HTTP_PORT: PORT },
      })
      child.unref()
    } catch (e) {
      console.warn('[gaea-proposal] spawn http face failed:', e?.message || e)
      return false
    }
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 300))
      if (await ping(PORT)) return true
    }
    return false
  })()
  return faceReady
}

function proxy(req, res) {
  const http = process.getBuiltinModule('node:http')
  const inner = req.url.startsWith('/gaea/papi') ? '/api' + req.url.slice('/gaea/papi'.length) : req.url
  const up = http.request(
    { host: '127.0.0.1', port: Number(PORT), path: inner, method: req.method, headers: { 'content-type': req.headers['content-type'] || 'application/json' } },
    (pr) => {
      res.statusCode = pr.statusCode || 500
      res.setHeader('content-type', pr.headers['content-type'] || 'application/json; charset=utf-8')
      pr.pipe(res)
    },
  )
  up.on('error', () => {
    res.statusCode = 502
    res.end(JSON.stringify({ ok: false, error: 'proposal face proxy error' }))
  })
  req.pipe(up)
}

function registerRoutes(ctx) {
  const webServer = ctx.webServer
  if (webServer === undefined) return () => {}
  return webServer.register({
    kind: 'prefix',
    path: '/gaea/papi',
    handler: (request, response) => {
      ensureFace().then((ok) => {
        if (!ok) {
          response.statusCode = 503
          response.end(JSON.stringify({ ok: false, error: 'proposal http face unavailable' }))
          return
        }
        proxy(request, response)
      })
    },
  })
}

/** Services required before mounting: the webserver carries the proxy route. */
export const inject = ['webServer']

export function apply(ctx) {
  ctx.effect(() => registerRoutes(ctx), 'gaea-proposal: api proxy route')
}
