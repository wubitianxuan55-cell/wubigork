// gaea-wenxue host half: registers the /gaea/wapi prefix route and proxies it to the
// wenxue HTTP face daemon (gaea-wenxue-sidecar.exe -http, one for the
// whole app). The daemon spawns lazily on first request; loopback only.
// The browser panel calls same-origin /gaea/wapi/* with the app session cookie — this route
// keeps the default `required` auth (same fence as the app's own /api bridge).
//
// 加固（2026-12-13 审查）：spawn 的异步 error 必须接（否则带走宿主进程）；就绪探测
// 失败不永久缓存（此前一次冷启动超时就 503 到宿主重启）；守护退出后重探；客户端
// 断开同断上游；上游空闲超时；回包头全量透传（下载类响应的 content-disposition）。
import { readFile } from 'node:fs/promises'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'

export const name = 'gaea-wenxue'

const PREFIX = '/gaea/wapi'
const PORT = process.env['GAEA_WENXUE_HTTP_PORT'] || '30968'
const EXE = process.env['GAEA_WENXUE_SIDECAR_EXE'] || 'C:\\AI\\Gaea\\runtime\\bin\\gaea-wenxue-sidecar.exe'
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

// daemonEnv 守护进程环境。工作根不动：GAEA_WENXUE_WORKDIR 是「书库根」而不是
// 证据/基线根，按宿主 cwd 改写会把书库指到代码仓。
function daemonEnv() {
  return { ...process.env, 'GAEA_WENXUE_HTTP_PORT': PORT }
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
      console.warn(`[gaea-wenxue] http face not ready: ${lastFailWhy}`)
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
  up.on('error', () => fail(502, 'wenxue face proxy error'))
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
  response.end(JSON.stringify({ ok: false, error: 'wenxue http face unavailable', detail: lastFailWhy || '' }))
}

// ── 阅读进度存档（宿主侧）────────────────────────────────────
// 进度真账放宿主：storages/gaea-wenxue/reading-progress.json（写者锁 + 原子替换，
// modelcenter 存档同款）。此前进度只存浏览器 localStorage——它按「浏览器 × 入口源」
// 隔离：手机壳局域网 / 直连 / 隧道三个基底、桌面各是一本账，换网换设备就「回到第一
// 章」。localStorage 降级为离线缓存；GET/PUT 在前缀路由里就地接住、不进旁车代理
//（exe 缺席也照常读写），鉴权沿用 /gaea/wapi 自带的栅栏。
const PROGRESS_PATH = `${PREFIX}/progress`
const PROGRESS_MAX_BOOKS = 200
const PROGRESS_MAX_POSITIONS = 1200
const PROGRESS_BODY_MAX = 512 * 1024

function progressFile() {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) return null
  return join(home, 'storages', 'gaea-wenxue', 'reading-progress.json')
}

function finiteOr(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

// sanitizeProgressRecord 收敛单书账：只认已知字段，位置逐条钳值、限量——防一笔坏账
// 把存档写爆或读崩客户端。openedAt（最近一次主动定位到 lastPath 的时刻，2026-12-26 W1）
// 是可选字段：旧形状的账没有它就保持没有，合并处回退比 updatedAt。
function sanitizeProgressRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const positions = {}
  const source = value.positions && typeof value.positions === 'object' && !Array.isArray(value.positions) ? value.positions : {}
  for (const [path, pos] of Object.entries(source)) {
    if (typeof path !== 'string' || !path || path.length > 512) continue
    if (!pos || typeof pos !== 'object') continue
    positions[path] = {
      top: Math.max(0, finiteOr(pos.top, 0)),
      ratio: Math.min(1, Math.max(0, finiteOr(pos.ratio, 0))),
      updatedAt: Math.max(0, finiteOr(pos.updatedAt, 0)),
    }
    if (Object.keys(positions).length >= PROGRESS_MAX_POSITIONS) break
  }
  const record = {
    lastPath: typeof value.lastPath === 'string' ? value.lastPath.slice(0, 512) : '',
    positions,
    updatedAt: Math.max(0, finiteOr(value.updatedAt, 0)),
  }
  if (value.openedAt !== undefined && value.openedAt !== null) record.openedAt = Math.max(0, finiteOr(value.openedAt, 0))
  return record
}

// progressOrderKey 定 lastPath 胜负的排序键：openedAt（最近一次主动定位）优先，旧形状
// 的账没有它就回退记录级 updatedAt。与客户端 mergeBookProgress 同口径（2026-12-26 W1：
// lastPath 不许按「updatedAt 最新的一条」定——停在旧章的旧页面关页补交，时间戳比真正
// 在读的那台新，lastPath 就被拉回旧章）。
function progressOrderKey(record) {
  return record.openedAt !== undefined && record.openedAt > 0 ? record.openedAt : record.updatedAt
}

// mergeProgressRecord 服务端合并（2026-12-26 W1，与客户端 mergeBookProgress 同口径）：
// 位置逐条比 updatedAt 取新、只添不删；lastPath 比 progressOrderKey；记录级 updatedAt 取
// 两边最大。PUT 不再整账替换——旧页面的窄账（还没同步到别台的新位置）盖不掉别人的账。
function mergeProgressRecord(a, b) {
  if (!a) return b
  if (!b) return a
  const positions = { ...a.positions }
  for (const [path, pos] of Object.entries(b.positions)) {
    const prev = positions[path]
    if (!prev || pos.updatedAt >= prev.updatedAt) positions[path] = pos
  }
  const winner = progressOrderKey(b) >= progressOrderKey(a) ? b : a
  return {
    lastPath: winner.lastPath,
    positions,
    updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
    openedAt: progressOrderKey(winner),
  }
}

async function readProgressStore() {
  const file = progressFile()
  if (!file) return {}
  try {
    const value = JSON.parse(await readFile(file, 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

async function writeBookProgress(book, record) {
  const file = progressFile()
  if (!file) throw new Error('DSH_HOME 未设置，阅读进度无处存档')
  const clean = sanitizeProgressRecord(record)
  if (!clean) throw new Error('进度账格式不认')
  mkdirSync(dirname(file), { recursive: true })
  await withFileLock(file, async () => {
    // 读-改-写整段进锁：并发写不互相吞账，宿主也读不到半截文件。落账按合并收（W1，
    // 2026-12-26）：与已存的那份按 openedAt/updatedAt 合并，后写的窄账不抹掉先写的位置
    const store = await readProgressStore()
    store[book] = mergeProgressRecord(store[book], clean)
    const recent = Object.fromEntries(
      Object.entries(store)
        .sort(([, a], [, b]) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, PROGRESS_MAX_BOOKS),
    )
    await writeFileAtomic(file, JSON.stringify(recent), { mode: 0o600 })
  })
}

function sendJson(response, code, payload) {
  response.statusCode = code
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.setHeader('cache-control', 'no-store')
  response.end(JSON.stringify(payload))
}

// handleProgressRoute 就地接住 GET/PUT /gaea/wapi/progress?book=<书名>，接住了返回
// true（不再进旁车代理）。只认恰好这一段路径；读写失败都不打断面板（客户端另有
// localStorage 缓存兜底）。
function handleProgressRoute(request, response) {
  const url = request.url || ''
  if (url !== PROGRESS_PATH && !url.startsWith(`${PROGRESS_PATH}?`)) return false
  const query = new URLSearchParams(url.slice(PROGRESS_PATH.length).replace(/^\?/, ''))
  const book = (query.get('book') || '').trim()
  if (!book || book.length > 200) {
    sendJson(response, 400, { ok: false, error: 'progress: book 参数缺失或过长' })
    return true
  }
  if (request.method === 'GET') {
    void (async () => {
      const store = await readProgressStore()
      sendJson(response, 200, { ok: true, progress: sanitizeProgressRecord(store[book]) })
    })().catch((e) => sendJson(response, 500, { ok: false, error: String((e && e.message) || e) }))
    return true
  }
  if (request.method === 'PUT') {
    // 请求体按字节累积、最后一次性解码（2026-12-26 W3）：章节路径几乎全中文，
    // `body += chunk` 会把骑在 64KB 块界上的多字节字符劈成 U+FFFD——JSON.parse 不报错、
    // 坏键静默入库
    const chunks = []
    let overflow = false
    let bodyBytes = 0
    request.on('data', (chunk) => {
      chunks.push(chunk)
      bodyBytes += chunk.length
      if (bodyBytes > PROGRESS_BODY_MAX) {
        overflow = true
        request.destroy()
      }
    })
    request.on('end', () => {
      if (overflow) return
      let record
      try {
        record = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        sendJson(response, 400, { ok: false, error: 'progress: body 不是 JSON' })
        return
      }
      void writeBookProgress(book, record)
        .then(() => sendJson(response, 200, { ok: true }))
        .catch((e) => sendJson(response, 500, { ok: false, error: String((e && e.message) || e) }))
    })
    return true
  }
  sendJson(response, 405, { ok: false, error: 'progress: 只认 GET/PUT' })
  return true
}

function registerRoutes(ctx) {
  const webServer = ctx.webServer
  if (webServer === undefined) return () => {}
  return webServer.register({
    kind: 'prefix',
    path: PREFIX,
    handler: (request, response) => {
      if (handleProgressRoute(request, response)) return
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
  ctx.effect(() => registerRoutes(ctx), 'gaea-wenxue: api proxy route')
}
