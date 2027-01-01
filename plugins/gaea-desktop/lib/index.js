// gaea-desktop — Gaea 桌面端整合（宿主半边）：品牌整合 + 应用级意见反馈。
// 2026-12-13 用户拍板「小插件并入 gaea-desktop，收敛插件数」，gaea-feedback 的
// 宿主半边并入本包（客户端半边在 lib/client.js，build.mjs 产出）。
// 开机动画已由独立上游件 dsh-boot-suite@2.16.19 接管（2026-12-18），旧
// dsh-boot-video 退场且 check-patch-yaml 禁其回潮；本包曾附带的「开机素材防再冲」
// 随之删除（2026-12-19 审计：它保护的包已不可能存在）。
//
// 品牌整合三件事（参考 dsh-pwa-icon / dsh-pwa-ui 自建，用户拍板不装社区件）：
//   1. 接管精确路由 `/manifest.webmanifest`：返回 Gaea 名字 + Gaea 图标的 PWA 清单
//      （display: standalone）——从 Edge/Chrome「安装此站点为应用」后，任务栏图标
//      与应用名都是 Gaea（浏览器取 manifest 图标不带凭据，路由显式 auth:'anonymous'）；
//   2. 图标路由 `/gaea-desktop/icon-256.png`：随包品牌 logo（assets/gaea-icon-256.png，
//      由 scripts/make-gaea-ico.mjs 的同源 base64 PNG 落盘）；
//   3. `webServer.tapIndex` 改写页面头：剥掉 dist 自带的 manifest / apple-touch-icon /
//      favicon 链接，注入指向 Gaea 资产的三条（品牌整合进页面头；favicon 一并换成 Gaea）。
// 命名空间纪律不涉及这三件（webServer 直接注册，不经 connection 分发器）。
//
// 反馈（原 gaea-feedback 宿主半边），挂在宿主连接层的鉴权栅栏内（同源请求，鉴权
// 不在这里做）：
//   GET    /api/gaea-feedback            我的反馈列表（新→旧，截 500 条）
//   POST   /api/gaea-feedback            提交 {type:'suggestion'|'bug'|'other', text, sessionId?, preset?}
//   DELETE /api/gaea-feedback?id=        撤回一条（物理移除，文件小整写）
//   POST   /api/gaea-feedback/export     多选导出 {ids:[...], sessionId?} → Markdown 文档
//                                         （有 sessionId 落该会话 .gaea/exports（产物页签可见），
//                                          无则落 home/storages/gaea-selfevo/exports/〔存储根 2027-01-01
//                                          随反馈插件改名 gaea-selfevo 迁移〕）
// /api 前缀纪律：connection.fetch.register 的所有路由都由 webServer 上唯一的 /api
// 前缀共享 handler 按 pathname 精确查表分发（dsh-client-connection API_PATH），挂在
// 别的命名空间进不了分发器——webServer 直接回空 404（gaea-sidepanel 真机实证）。
//
// 工作区归属（2026-12-27 各端共用）：GET / POST /api/gaea-board-assignments，落
// home/storages/gaea-desktop/board-assignments.json（tmp+rename），见下方「工作区归属」一节。
//
// 反馈落盘是用户数据口径：home/storages/gaea-selfevo/feedback.jsonl（追加制 JSONL，
// 删除/整写 tmp+rename 原子换）。不进 home/logs（那是运维日志）；不做任何外发——
// 反馈与导出的 md 都留在本机。写盘串行化（审查批惯例）：并发提交/撤回排队执行。
import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { appendFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'gaea-desktop'

export const inject = ['webServer']

const MANIFEST_ROUTE = '/manifest.webmanifest'
const ICON_ROUTE = '/gaea-desktop/icon-256.png'
const ICON_192_ROUTE = '/gaea-desktop/icon-192.png'
const ICON_512_ROUTE = '/gaea-desktop/icon-512.png'
const ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets')
const ICON_FILE = join(ASSETS_DIR, 'gaea-icon-256.png')
const ICON_192_FILE = join(ASSETS_DIR, 'gaea-icon-192.png')
const ICON_512_FILE = join(ASSETS_DIR, 'gaea-icon-512.png')
// 页面头（tapIndex）与清单里的图标地址必须就是上面注册的那条路由（同一个常量，免得
// 再错开）。2026-12-14 审计：此前写的是 './gaea-icon-256.png'——没有任何路由应答，
// 标签页图标 / apple-touch / 清单图标全是 404，真图标路由挂在那儿没人引用。
const ICON_HREF = ICON_ROUTE

// 手机端阶段 5a（2026-12-19）：补 theme_color / background_color（与上游页面头
// meta theme-color oklch(0.959 0.004 25) 同源，换算 sRGB=#f4f0f0）与 192/512 两档
// 图标（256 由 256 高质量缩放生成）——华为浏览器「添加到桌面」按 manifest 最大档取图。
const THEME_COLOR = '#f4f0f0'

const MANIFEST = {
  name: 'Gaea',
  short_name: 'Gaea',
  description: 'Gaea — 工程与创作智能工作台',
  start_url: './',
  scope: './',
  display: 'standalone',
  theme_color: THEME_COLOR,
  background_color: THEME_COLOR,
  icons: [
    { src: '/gaea-desktop/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: ICON_HREF, sizes: '256x256', type: 'image/png', purpose: 'any' },
    { src: '/gaea-desktop/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  ],
}

const escapeAttribute = (value) => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')

// 剥掉 dist 自带的同类 <link>（manifest / apple-touch-icon / 各类 favicon），
// 再在 </head> 前（退化时 <head> 后、整段最前）注入 Gaea 的三条。
export function rewriteHeadLinks(html, manifestHref, iconHref) {
  const strip = (htmlText, test) => htmlText.replace(/<link\b[^>]*>/gi, (tag) => (test(tag) ? '' : tag))
  const isRel = (tag, rel) => tag.includes('rel=') && new RegExp(`rel=["']?${rel}`, 'i').test(tag)
  let out = strip(html, (tag) => isRel(tag, 'manifest'))
  out = strip(out, (tag) => isRel(tag, 'apple-touch-icon'))
  out = strip(out, (tag) => isRel(tag, 'icon') || isRel(tag, 'shortcut icon'))
  const markup =
    `<link rel="manifest" href="${escapeAttribute(manifestHref)}">` +
    `<link rel="apple-touch-icon" href="${escapeAttribute(iconHref)}">` +
    `<link rel="icon" type="image/png" href="${escapeAttribute(iconHref)}">`
  // 手机端不播开机动画（2026-12-19 用户令）：播不播由 dsh-boot-suite 的首屏兜底
  // 脚本判定——session 模式看 sessionStorage 的 :shown，daily 模式才看 localStorage
  // 的 :day（2026-12-19 深夜鸿蒙壳真机钉死：只预写日标记时，宿主现行 session 模式
  // 下这道门形同虚设，每次冷开照播、12.5MB 照拉）。手机 UA 在 <head> 最前把两个键
  // 一起预写成「已播」，宿主配在哪种模式都整体跳过——开机视频在手机上永不请求
  // （桌面不受影响）。12.5MB 过 2Mbps 隧道 ≈ 50s，是手机端「每次打开都慢」的主因
  // （bundle 本身走 immutable 缓存）。
  const mobileGuard =
    `<script>try{if(/Android|iPhone|iPad|iPod|Mobile|OpenHarmony|HuaweiBrowser/i.test(navigator.userAgent)){var d=new Date().toISOString().slice(0,10);localStorage.setItem('dsh-startup-screen:day',d);sessionStorage.setItem('dsh-startup-screen:shown','1')}}catch(e){}</script>`
  const open = /<head(?:\s[^>]*)?>/i.exec(out)
  if (open !== null) {
    const at = open.index + open[0].length
    out = `${out.slice(0, at)}${mobileGuard}${out.slice(at)}`
  }
  // </head> 的位置必须在插完门脚本之后找：先找后插，下标就陈旧了，品牌链接会被
  // 拼进门脚本的正则字面量中间（2026-12-19 冒烟钉死；真实 head 很长时只是错位到
  // head 尾部，短 head 里整段门脚本直接成语法错误）。
  const close = /<\/head\s*>/i.exec(out)
  if (close !== null) return `${out.slice(0, close.index)}${markup}${out.slice(close.index)}`
  return `${markup}${out}`
}

// 公开静态路由：GET/HEAD；文件缺失回 404（不阻断启动，文件补上即生效）。
function registerFileRoute(ctx, route, filePath, mime) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: route,
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' })
        res.end()
        return
      }
      let bytes
      try {
        bytes = await readFile(filePath)
      } catch {
        // 404 与壳更新路由同款：空体不回显服务器路径 + no-store（404 落进启发式
        // 缓存的话，文件补上后浏览器还可能吃一段缓存的 404——2026-12-26 审计）。
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end()
        return
      }
      res.writeHead(200, {
        'content-type': mime,
        'content-length': String(bytes.byteLength),
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      })
      if (req.method !== 'HEAD') res.end(bytes)
      else res.end()
    },
  }), `gaea-desktop: file route ${route}`)
}

// ── 反馈宿主半边（原 gaea-feedback）─────────────────────────────────

const FEEDBACK_ROUTE = '/api/gaea-feedback'
const FEEDBACK_EXPORT_ROUTE = '/api/gaea-feedback/export'
const FEEDBACK_TYPES = new Set(['suggestion', 'bug', 'other'])
const FEEDBACK_TYPE_LABEL = { suggestion: '建议', bug: '缺陷', other: '其他' }
const FEEDBACK_MAX_TEXT = 4000
const FEEDBACK_MAX_ITEMS = 500
const FEEDBACK_MAX_EXPORT = 500

const feedbackJson = (payload, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

const feedbackFail = (status, error) => feedbackJson({ ok: false, error }, status)

// 取服务只走 ctx.get（不需要 inject 声明）；没有 get 的才退回直接读属性（冒烟台的桩对象）。
// 别写成 `ctx.get(name) ?? ctx[name]`：真 cordis ctx 上服务缺席时 get 回 undefined，接着
// 读属性会抛「cannot get property … without inject」，本该回落数据家的导出就成了 500。
const service = (ctx, name) => (ctx && typeof ctx.get === 'function' ? ctx.get(name) : ctx?.[name])

function feedbackStoreFile() {
  const home = process.env.DSH_HOME
  if (!home) return null
  return join(home, 'storages', 'gaea-selfevo', 'feedback.jsonl')
}

// 写盘互斥：提交（追加）与撤回（整写）排队执行，避免交错写坏行。
let writeChain = Promise.resolve()
const serialized = (fn) => {
  const run = writeChain.then(fn, fn)
  writeChain = run.catch(() => {})
  return run
}

async function appendRecord(file, record) {
  await mkdir(dirname(file), { recursive: true })
  await appendFile(file, JSON.stringify(record) + '\n', 'utf8')
}

async function rewriteWithout(file, id) {
  let raw
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    // 还一条反馈都没提交过：没有这条，如实 404（不是 500）
    if (error && error.code === 'ENOENT') return null
    throw error
  }
  const lines = raw.split('\n').filter((line) => line.trim())
  const kept = []
  let removed = null
  for (const line of lines) {
    let parsed
    try {
      parsed = JSON.parse(line)
    } catch {
      kept.push(line) // 坏行不吞：原样保留，等人工看
      continue
    }
    if (parsed && parsed.id === id) removed = parsed
    else kept.push(line)
  }
  if (!removed) return null
  await mkdir(dirname(file), { recursive: true })
  const tmp = file + '.tmp'
  await writeFile(tmp, kept.length ? kept.join('\n') + '\n' : '', 'utf8')
  await rename(tmp, file)
  return removed
}

async function listRecords(file) {
  let raw = ''
  try {
    raw = await readFile(file, 'utf8')
  } catch {
    return [] // 还没有任何反馈：空列表
  }
  const items = []
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue
    try {
      items.push(JSON.parse(line))
    } catch {
      // 坏行跳过，列表是尽力面
    }
  }
  items.reverse() // 新→旧
  return items.length > FEEDBACK_MAX_ITEMS ? items.slice(0, FEEDBACK_MAX_ITEMS) : items
}

const pad2 = (n) => String(n).padStart(2, '0')
function feedbackFormatTime(ts) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

// 导出的 md：新→旧（与列表同序），头部带统计，每条含类型/时间/正文/可选来源与 id。
export function buildMarkdown(items, exportedAt) {
  const counts = { suggestion: 0, bug: 0, other: 0 }
  for (const item of items) counts[item.type] = (counts[item.type] || 0) + 1
  const lines = []
  lines.push('# Gaea 反馈导出')
  lines.push('')
  lines.push(`- 导出时间：${feedbackFormatTime(exportedAt)}`)
  lines.push(`- 共 ${items.length} 条（建议 ${counts.suggestion} / 缺陷 ${counts.bug} / 其他 ${counts.other}）`)
  for (const item of items) {
    lines.push('')
    lines.push(`## [${FEEDBACK_TYPE_LABEL[item.type] || item.type}] ${feedbackFormatTime(item.ts)}`)
    lines.push('')
    lines.push(item.text)
    const meta = []
    if (item.sessionId) meta.push(`会话 ${item.sessionId}`)
    if (item.preset) meta.push(`预设 ${item.preset}`)
    if (meta.length) {
      lines.push('')
      lines.push(`> ${meta.join(' · ')}`)
    }
    lines.push('')
    lines.push(`（id: ${item.id}）`)
    lines.push('')
    lines.push('---')
  }
  return lines.join('\n') + '\n'
}

const stamp = (d) =>
  `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`

// 会话的工作区文件范围 → 本机根目录。DSH 0.4.0 起 scopeOf 回的是 roots 列表
// （{ host, rootDir }，本机 host = { kind: 'local' }，取第一条本机绑定）；rc.4 及以前
// 是单个 workspaceRoot。两种形状都认——回退到旧基座时拿到的仍是旧形状。
// 认不出（空、没有本机绑定、字段不是字符串）返回空串，调用方回落数据家 exports。
function scopeLocalRoot(scope) {
  if (!scope || typeof scope !== 'object') return ''
  if (Array.isArray(scope.roots)) {
    const local = scope.roots.find((binding) => binding && typeof binding === 'object'
      && (!binding.host || binding.host.kind === 'local')
      && typeof binding.rootDir === 'string' && binding.rootDir.trim() !== '')
    return local ? local.rootDir : ''
  }
  return typeof scope.workspaceRoot === 'string' && scope.workspaceRoot.trim() !== '' ? scope.workspaceRoot : ''
}

async function exportMarkdown(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return feedbackFail(400, '请求体必须是 JSON')
  }
  const ids = Array.isArray(body && body.ids) ? body.ids.map(String) : null
  if (!ids || ids.length === 0) return feedbackFail(400, 'ids 不能为空')
  if (ids.length > FEEDBACK_MAX_EXPORT) return feedbackFail(400, `一次最多导出 ${FEEDBACK_MAX_EXPORT} 条`)
  const file = feedbackStoreFile()
  if (!file) return feedbackFail(503, '宿主没有数据家（DSH_HOME 未设）')
  const all = await listRecords(file)
  const wanted = new Set(ids)
  const items = all.filter((item) => wanted.has(item.id))
  if (items.length === 0) return feedbackFail(404, '所选反馈都不存在（可能已撤回）')
  const exportedAt = Date.now()
  const markdown = buildMarkdown(items, exportedAt)
  const name = `反馈导出-${stamp(new Date(exportedAt))}.md`

  // 有会话上下文：落该会话工作区 .gaea/exports（产物页签立即可见）；否则落数据家 exports。
  const sessionId = String((body && body.sessionId) || '')
  let target
  if (sessionId) {
    const workspaceFiles = service(ctx, 'workspaceFiles')
    if (workspaceFiles && typeof workspaceFiles.scopeOf === 'function') {
      const scope = await workspaceFiles.scopeOf(sessionId, request.signal)
      const root = scopeLocalRoot(scope)
      if (root) target = join(resolve(root), '.gaea', 'exports', name)
    }
  }
  if (!target) target = join(dirname(file), 'exports', name)

  await mkdir(dirname(target), { recursive: true })
  const tmp = target + '.tmp'
  await writeFile(tmp, markdown, 'utf8')
  await rename(tmp, target)
  return feedbackJson({ ok: true, count: items.length, skipped: ids.length - items.length, path: target, abs: target })
}

async function submitFeedback(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return feedbackFail(400, '请求体必须是 JSON')
  }
  const type = String((body && body.type) || '')
  const text = String((body && body.text) || '').trim()
  if (!FEEDBACK_TYPES.has(type)) return feedbackFail(400, 'type 必须是 suggestion | bug | other')
  if (!text) return feedbackFail(400, '反馈内容不能为空')
  if (text.length > FEEDBACK_MAX_TEXT) return feedbackFail(400, `反馈内容超过 ${FEEDBACK_MAX_TEXT} 字上限`)
  const file = feedbackStoreFile()
  if (!file) return feedbackFail(503, '宿主没有数据家（DSH_HOME 未设）')
  const record = {
    id: `fb-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`,
    ts: Date.now(),
    type,
    text,
  }
  const sessionId = String((body && body.sessionId) || '')
  if (sessionId) record.sessionId = sessionId
  const preset = String((body && body.preset) || '')
  if (preset) record.preset = preset
  await serialized(() => appendRecord(file, record))
  return feedbackJson({ ok: true, item: record })
}

async function listFeedback(ctx, request) {
  const file = feedbackStoreFile()
  if (!file) return feedbackFail(503, '宿主没有数据家（DSH_HOME 未设）')
  const items = await listRecords(file)
  return feedbackJson({ ok: true, items, total: items.length })
}

async function withdrawFeedback(ctx, request) {
  const id = new URL(request.url).searchParams.get('id') || ''
  if (!id) return feedbackFail(400, '缺 id')
  const file = feedbackStoreFile()
  if (!file) return feedbackFail(503, '宿主没有数据家（DSH_HOME 未设）')
  const removed = await serialized(() => rewriteWithout(file, id))
  if (!removed) return feedbackFail(404, '没有这条反馈（可能已撤回）')
  return feedbackJson({ ok: true, id: removed.id })
}

async function handleFeedback(ctx, request) {
  try {
    const pathname = new URL(request.url, 'http://gaea.local').pathname
    if (pathname === FEEDBACK_EXPORT_ROUTE) return request.method === 'POST' ? await exportMarkdown(ctx, request) : feedbackFail(405, '导出只支持 POST')
    const method = request.method
    if (method === 'GET') return await listFeedback(ctx, request)
    if (method === 'POST') return await submitFeedback(ctx, request)
    if (method === 'DELETE') return await withdrawFeedback(ctx, request)
    return feedbackFail(405, '只支持 GET / POST / DELETE')
  } catch (error) {
    return feedbackFail(500, String((error && error.message) || error))
  }
}

function registerFeedbackRoutes(ctx) {
  const wire = (connection) => {
    if (!connection || typeof connection.fetch?.register !== 'function') return
    connection.fetch.register({ path: FEEDBACK_ROUTE, methods: ['GET', 'POST', 'DELETE'], requestBody: 'buffered', fetch: (request) => handleFeedback(ctx, request) })
    connection.fetch.register({ path: FEEDBACK_EXPORT_ROUTE, methods: ['POST'], requestBody: 'buffered', fetch: (request) => handleFeedback(ctx, request) })
  }
  // connection 晚于本插件激活：ctx.inject 挂（gaea-dream/sidepanel 同款）。
  ctx.inject(['connection'], (cctx) => {
    wire(cctx.connection ?? cctx.get?.('connection'))
  })
}

// ── 工作区归属（各端共用，2026-12-27 用户令「归属要各端共用」）────────────────
// 此前归属只存在各浏览器配置的 localStorage（桌面壳 / 浏览器 / 手机各一份）。现在真源在这里：
// home/storages/gaea-desktop/board-assignments.json（tmp+rename 原子换），客户端经同源路由读写：
//   GET  /api/gaea-board-assignments   { ok, assignments, settled, updatedAt }
//   POST /api/gaea-board-assignments   { assign?: { 工作区id: 板块名[] }（按键整替，空表=移出所有板块）,
//                                         settle?: [工作区id]（记成「归属已定过」）,
//                                         import?: { assignments, settled } }（各端首次接入时把本地
//                                         旧数据并进来：宿主这一键为空才采纳，不覆盖别的端写的现行值）
// 回的是合并后的整表，客户端以它为准。settled 的含义见 scripts/fork-sidebar.mjs 的归属持久化注释。
// 挂在宿主连接层的鉴权栅栏内（与反馈路由同一通道），同源请求，鉴权不在这里做。
const ASSIGN_ROUTE = '/api/gaea-board-assignments'
const ASSIGN_MAX_IDS = 2000
const ASSIGN_MAX_BOARDS = 16
const ASSIGN_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/

const assignJson = (store) =>
  new Response(JSON.stringify({ ok: true, assignments: store.assignments, settled: store.settled, updatedAt: store.updatedAt }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

class AssignError extends Error {}

function assignStoreFile() {
  const home = process.env.DSH_HOME
  if (!home) return null
  return join(home, 'storages', 'gaea-desktop', 'board-assignments.json')
}

// 板块名：去空白、去重、丢空串与超长串（归属键里历史上出现过单个字符串的旧形态，一并认）
function cleanBoardList(value) {
  const source = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  const out = []
  for (const item of source) {
    if (typeof item !== 'string') continue
    const label = item.trim()
    if (!label || label.length > 32 || out.includes(label)) continue
    out.push(label)
    if (out.length >= ASSIGN_MAX_BOARDS) break
  }
  return out
}

function sameBoardList(a, b) {
  const left = Array.isArray(a) ? a : []
  return left.length === b.length && left.every((label, index) => label === b[index])
}

function emptyAssignStore() {
  return { version: 2, assignments: {}, settled: {}, updatedAt: 0 }
}

function normalizeAssignStore(raw) {
  const out = emptyAssignStore()
  if (!raw || typeof raw !== 'object') return out
  const source = raw.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
  for (const [id, value] of Object.entries(source)) {
    const list = cleanBoardList(value)
    if (list.length) out.assignments[id] = list
  }
  const flags = raw.settled && typeof raw.settled === 'object' ? raw.settled : {}
  for (const [id, flag] of Object.entries(flags)) {
    if (flag && typeof id === 'string' && id) out.settled[id] = true
  }
  out.updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0
  return out
}

async function readAssignStore(file) {
  let raw
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return emptyAssignStore() // 还没有任何归属：空表
    throw error
  }
  try {
    return normalizeAssignStore(JSON.parse(raw))
  } catch {
    // 坏文件不吞也不盖：挪到一旁留给人看，从空表重来（否则这一键永远读写双 500）
    const aside = `${file}.corrupt-${Date.now()}`
    try {
      await rename(file, aside)
    } catch {
      // 挪不动就让它留着；下一次写入的 rename 会盖掉它（写盘前已把原文留在 aside 之外别无他法）
    }
    console.warn(`[gaea-desktop] 工作区归属文件损坏，已挪到 ${aside}，从空表重来`)
    return emptyAssignStore()
  }
}

async function writeAssignStore(file, store) {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify({ version: 2, assignments: store.assignments, settled: store.settled, updatedAt: store.updatedAt }) + '\n', 'utf8')
  await rename(tmp, file)
}

// 请求体校验：形状不对整单拒（不做半截写入），错误信息原样回给客户端
function parseAssignChange(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AssignError('请求体必须是 JSON 对象')
  const change = { assign: {}, settle: [], import: { assignments: {}, settled: [] } }
  const takeIds = (source, label) => {
    if (source === undefined) return null
    if (!source || typeof source !== 'object' || Array.isArray(source)) throw new AssignError(`${label} 必须是对象`)
    return source
  }
  const assign = takeIds(body.assign, 'assign')
  if (assign) {
    for (const [id, value] of Object.entries(assign)) {
      if (!ASSIGN_ID_PATTERN.test(id)) throw new AssignError(`assign 里的工作区 id 不合法：${id.slice(0, 40)}`)
      change.assign[id] = cleanBoardList(value)
    }
  }
  if (body.settle !== undefined) {
    if (!Array.isArray(body.settle)) throw new AssignError('settle 必须是数组')
    for (const id of body.settle) {
      if (typeof id !== 'string' || !ASSIGN_ID_PATTERN.test(id)) throw new AssignError('settle 里的工作区 id 不合法')
      if (!change.settle.includes(id)) change.settle.push(id)
    }
  }
  const imported = body.import === undefined ? null : body.import
  if (imported !== null) {
    if (!imported || typeof imported !== 'object' || Array.isArray(imported)) throw new AssignError('import 必须是对象')
    const importAssign = takeIds(imported.assignments, 'import.assignments')
    if (importAssign) {
      for (const [id, value] of Object.entries(importAssign)) {
        if (!ASSIGN_ID_PATTERN.test(id)) continue // 旧数据里的坏键：跳过不报错（导入是尽力面）
        change.import.assignments[id] = cleanBoardList(value)
      }
    }
    const importSettled = imported.settled
    if (importSettled !== undefined && importSettled && typeof importSettled === 'object') {
      for (const [id, flag] of Object.entries(importSettled)) {
        if (flag && ASSIGN_ID_PATTERN.test(id) && !change.import.settled.includes(id)) change.import.settled.push(id)
      }
    }
  }
  const total = Object.keys(change.assign).length + change.settle.length
    + Object.keys(change.import.assignments).length + change.import.settled.length
  if (total > ASSIGN_MAX_IDS) throw new AssignError(`一次最多改 ${ASSIGN_MAX_IDS} 个工作区`)
  return change
}

async function readBoardAssignments() {
  const file = assignStoreFile()
  if (!file) return feedbackFail(503, '宿主没有数据家（DSH_HOME 未设）')
  return assignJson(await readAssignStore(file))
}

async function mutateBoardAssignments(request) {
  let body
  try {
    body = JSON.parse(await request.text())
  } catch {
    return feedbackFail(400, '请求体必须是 JSON')
  }
  let change
  try {
    change = parseAssignChange(body)
  } catch (error) {
    if (error instanceof AssignError) return feedbackFail(400, error.message)
    throw error
  }
  const file = assignStoreFile()
  if (!file) return feedbackFail(503, '宿主没有数据家（DSH_HOME 未设）')
  // 整单在一个串行段里读-改-写：两端同时改不同的键互不覆盖，同一个键后写的赢
  const store = await serialized(async () => {
    const current = await readAssignStore(file)
    let changed = false
    for (const [id, list] of Object.entries(change.assign)) {
      if (sameBoardList(current.assignments[id], list)) continue
      if (list.length) current.assignments[id] = list
      else delete current.assignments[id]
      changed = true
    }
    for (const id of change.settle) {
      if (current.settled[id]) continue
      current.settled[id] = true
      changed = true
    }
    for (const [id, list] of Object.entries(change.import.assignments)) {
      if (!list.length || (current.assignments[id] || []).length) continue
      current.assignments[id] = list
      changed = true
    }
    for (const id of change.import.settled) {
      if (current.settled[id]) continue
      current.settled[id] = true
      changed = true
    }
    if (changed) {
      current.updatedAt = Date.now()
      await writeAssignStore(file, current)
    }
    return current
  })
  return assignJson(store)
}

async function handleBoardAssignments(request) {
  try {
    if (request.method === 'GET') return await readBoardAssignments()
    if (request.method === 'POST') return await mutateBoardAssignments(request)
    return feedbackFail(405, '只支持 GET / POST')
  } catch (error) {
    return feedbackFail(500, String((error && error.message) || error))
  }
}

function registerAssignRoutes(ctx) {
  const wire = (connection) => {
    if (!connection || typeof connection.fetch?.register !== 'function') return
    connection.fetch.register({ path: ASSIGN_ROUTE, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: (request) => handleBoardAssignments(request) })
  }
  // connection 晚于本插件激活：ctx.inject 挂（gaea-dream/sidepanel 同款）。
  ctx.inject(['connection'], (cctx) => {
    wire(cctx.connection ?? cctx.get?.('connection'))
  })
}

// 「开机素材防再冲」protectBootVideoUserAssets 已删（2026-12-19 审计）：它备份/还原的
// dsh-boot-video 包 2026-12-18 起由 dsh-boot-suite@2.16.19 取代，check-patch-yaml 禁旧件回潮。

// ── 入口 ────────────────────────────────────────────────────────────

export function apply(ctx) {
  registerFileRoute(ctx, ICON_ROUTE, ICON_FILE, 'image/png')
  registerFileRoute(ctx, ICON_192_ROUTE, ICON_192_FILE, 'image/png')
  registerFileRoute(ctx, ICON_512_ROUTE, ICON_512_FILE, 'image/png')
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: MANIFEST_ROUTE,
    auth: 'anonymous',
    handler: (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' })
        res.end()
        return
      }
      const body = `${JSON.stringify(MANIFEST, null, 2)}\n`
      res.writeHead(200, {
        'content-type': 'application/manifest+json; charset=utf-8',
        'content-length': String(Buffer.byteLength(body)),
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      })
      if (req.method !== 'HEAD') res.end(body)
      else res.end()
    },
  }), 'gaea-desktop: manifest route')
  ctx.effect(() => ctx.webServer.tapIndex((html) => rewriteHeadLinks(html, './manifest.webmanifest', ICON_HREF)), 'gaea-desktop: head brand rewrite')
  ctx.effect(() => registerFeedbackRoutes(ctx), 'gaea-desktop: feedback route')
  ctx.effect(() => registerAssignRoutes(ctx), 'gaea-desktop: board assignments route')
  registerShellRoutes(ctx)
}

// 手机壳更新检测面（2026-12-19 建，mobile 阶段 5c；2026-12-21 起鸿蒙壳走「指定设备发布」）：
// 壳在任意基底上探测 /gaea-mobile/shell-version.json（{versionCode, versionName, manifest}，
// 由 scripts\publish-mobile-shell.ps1 写出），比已装包的 versionCode 高就挂更新卡；点「更新」
// 拉起应用市场，按 manifest 指的发布清单取包安装（见本函数末尾的发布路由）。路由匿名——
// 壳的 http 栈不共享 ArkWeb cookie，匿名让探测最简；清单只有版本号与地址，低敏。文件住
// home\mobile\shell\（/home/* 已 git-ignored）；缺失即 404，不阻断启动。
function registerShellRoutes(ctx) {
  const shellDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'home', 'mobile', 'shell')
  const readShellFile = async (name) => {
    try {
      return await readFile(join(shellDir, name))
    } catch {
      return null
    }
  }
  const serveFile = (res, method, body, mime) => {
    if (body === null) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      res.end()
      return
    }
    res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-store', 'content-length': String(body.length) })
    // HEAD 只回头：正文是否被底层吞掉不该交给运行时去保证
    if (method !== 'HEAD') res.end(body)
    else res.end()
  }
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/gaea-mobile/shell-version.json',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'allow': 'GET, HEAD' })
        res.end()
        return
      }
      serveFile(res, req.method, await readShellFile('version.json'), 'application/json; charset=utf-8')
    },
  }), 'gaea-desktop: shell version route')

  // 安卓壳的远程更新（2026-12-21，真机实证：华为手机的卓易通收自建 APK，装得上也跑得起来）。
  // 与鸿蒙不同，安卓壳能自己把新版本装上，所以这里把包也发出去：
  //   GET /gaea-mobile/shell-android.json   版本号（{versionCode, versionName, apk, sha256, size}，
  //                                          scripts\build-android-shell.ps1 写出），匿名——只有版本号，
  //                                          壳一启动就探，匿名让探测最简（同上）；
  //   GET /gaea-mobile/android/<name>.apk   安装包本身，要配对 cookie（路由不写匿名）——壳下载时
  //                                          带上 WebView 在该基底的 cookie，所以只有配对过的壳能取。
  // 只出 home\mobile\shell\android 顶层的 *.apk，条目名不许带路径；三个基底（局域网 / 直连 / 隧道）
  // 同源，手机在哪个网络都从当前基底取，不依赖它有没有 IPv6。
  const androidDir = join(shellDir, 'android')
  const APK_NAME = /^[A-Za-z0-9._-]+\.apk$/
  const readAndroidFile = async (name) => {
    try {
      return await readFile(join(androidDir, name))
    } catch {
      return null
    }
  }
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/gaea-mobile/shell-android.json',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' })
        res.end()
        return
      }
      serveFile(res, req.method, await readAndroidFile('version.json'), 'application/json; charset=utf-8')
    },
  }), 'gaea-desktop: android shell version route')
  // 路径不带结尾斜杠（上游规定：prefix p 匹配 p 与 p/ 下的任何路径）。
  const ANDROID_ROUTE = '/gaea-mobile/android'
  const ANDROID_PREFIX = ANDROID_ROUTE + '/'
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ANDROID_ROUTE,
    handler: async (req, res) => {
      // 请求行里的路径自己解析（handler 只拿得到原始 req）；查询串、编码过的斜杠、子目录一律不算
      let name = ''
      try {
        const pathname = new URL(req.url || '/', 'http://gaea.local').pathname
        name = pathname.startsWith(ANDROID_PREFIX) ? pathname.slice(ANDROID_PREFIX.length) : ''
      } catch {
        name = ''
      }
      if ((req.method !== 'GET' && req.method !== 'HEAD') || !APK_NAME.test(name)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end()
        return
      }
      let size = 0
      try {
        size = (await stat(join(androidDir, name))).size
      } catch {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end()
        return
      }
      res.writeHead(200, {
        'content-type': 'application/vnd.android.package-archive',
        'content-length': String(size),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      if (req.method === 'HEAD') {
        res.end()
        return
      }
      const stream = createReadStream(join(androidDir, name))
      stream.on('error', () => res.destroy())
      stream.pipe(res)
    },
  }), 'gaea-desktop: android shell package route')

  // 鸿蒙壳的指定设备发布（2026-12-21；原内部测试）。应用市场的安装器不带 cookie 来取
  // 发布清单与安装包，两条都必须匿名：包由发布证书 + 绑了手机 UDID 的 Profile 签，只有
  // 登记过的设备装得上——公开可下不等于可装；清单只有版本号、地址与哈希。
  //   GET|HEAD /gaea-mobile/harmony/manifest.json5   发布清单（publish-mobile-shell.ps1 签过）
  //   GET|HEAD /gaea-mobile/harmony/<name>.hap       安装包：答 HEAD 给大小、答 Range 回 206
  //                                                  （应用市场分片下载，官方文档的服务器要求）
  // 清单的 deployDomain 不许带端口，所以这套只经隧道域名对外；三个基底同源，走哪个都一样。
  // 只出 home\mobile\shell\harmony 顶层的 entry-<版本号>.hap（带版本号：各版本的 URL 不同，
  // 安装器或网关按 URL 缓存也不会拿旧包对新清单），条目名不许带路径。
  const harmonyDir = join(shellDir, 'harmony')
  const HAP_NAME = /^entry-\d+\.hap$/
  const serveHarmony = async (req, res, name, mime, downloadName) => {
    let size = 0
    try {
      size = (await stat(join(harmonyDir, name))).size
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
      res.end()
      return
    }
    const headers = {
      'content-type': mime,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-length': String(size),
    }
    let start = 0
    let end = size - 1
    let partial = false
    if (downloadName !== null) {
      headers['accept-ranges'] = 'bytes'
      headers['content-disposition'] = `attachment; filename="${downloadName}"`
      // 单段 Range（bytes=a-b / a- / -n）；多段或看不懂的一律整包
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
      if (range !== null && (range[1] !== '' || range[2] !== '')) {
        start = range[1] === '' ? Math.max(0, size - Number(range[2])) : Number(range[1])
        if (range[1] !== '' && range[2] !== '') {
          end = Math.min(end, Number(range[2]))
        }
        if (start >= size || start > end) {
          res.writeHead(416, { 'content-range': `bytes */${size}`, 'cache-control': 'no-store' })
          res.end()
          return
        }
        partial = true
      }
    }
    headers['content-length'] = String(end - start + 1)
    if (partial) {
      headers['content-range'] = `bytes ${start}-${end}/${size}`
    }
    res.writeHead(partial ? 206 : 200, headers)
    // HEAD 只回头：正文是否被底层吞掉不该交给运行时去保证
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const stream = createReadStream(join(harmonyDir, name), partial ? { start, end } : undefined)
    stream.on('error', () => res.destroy())
    stream.pipe(res)
  }
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/gaea-mobile/harmony/manifest.json5',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' })
        res.end()
        return
      }
      await serveHarmony(req, res, 'manifest.json5', 'application/json; charset=utf-8', null)
    },
  }), 'gaea-desktop: harmony distribution manifest route')
  // 路径不带结尾斜杠（上游规定：prefix p 匹配 p 与 p/ 下的任何路径）。
  const HARMONY_ROUTE = '/gaea-mobile/harmony'
  const HARMONY_PREFIX = HARMONY_ROUTE + '/'
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: HARMONY_ROUTE,
    auth: 'anonymous',
    handler: async (req, res) => {
      // 请求行里的路径自己解析（handler 只拿得到原始 req）；查询串、编码过的斜杠、子目录一律不算
      let name = ''
      try {
        const pathname = new URL(req.url || '/', 'http://gaea.local').pathname
        name = pathname.startsWith(HARMONY_PREFIX) ? pathname.slice(HARMONY_PREFIX.length) : ''
      } catch {
        name = ''
      }
      if ((req.method !== 'GET' && req.method !== 'HEAD') || !HAP_NAME.test(name)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end()
        return
      }
      await serveHarmony(req, res, name, 'application/hap', name)
    },
  }), 'gaea-desktop: harmony distribution package route')
}
