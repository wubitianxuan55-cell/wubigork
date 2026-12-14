// gaea-desktop — Gaea 桌面端整合（宿主半边）：品牌整合 + 应用级意见反馈 + 开机动画宿主面。
// 2026-12-13 用户拍板「小插件并入 gaea-desktop，收敛插件数」，gaea-feedback 的
// 宿主半边并入本包（客户端半边在 lib/client.js，build.mjs 产出）。
// 开机动画（市场件 dsh-boot-video）同批并入：原包在 node_modules 里零改动，降级为
// 纯库（profile 的 bundles 清单不再列它——不再作为插件激活/单列），宿主半边由本包
// apply 代为激活（动态 import，bare 解析失败回退 DSH_HOME 路径）；assets/转码/自检
// 全在原位。客户端半边是 client/bootvideo.client.js 的工厂体内嵌。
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
//                                          无则落 home/storages/gaea-feedback/exports/）
// /api 前缀纪律：connection.fetch.register 的所有路由都由 webServer 上唯一的 /api
// 前缀共享 handler 按 pathname 精确查表分发（dsh-client-connection API_PATH），挂在
// 别的命名空间进不了分发器——webServer 直接回空 404（gaea-sidepanel 真机实证）。
//
// 反馈落盘是用户数据口径：home/storages/gaea-feedback/feedback.jsonl（追加制 JSONL，
// 删除/整写 tmp+rename 原子换）。不进 home/logs（那是运维日志）；不做任何外发——
// 反馈与导出的 md 都留在本机。写盘串行化（审查批惯例）：并发提交/撤回排队执行。
import { randomBytes } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const name = 'gaea-desktop'

export const inject = ['webServer']

const MANIFEST_ROUTE = '/manifest.webmanifest'
const ICON_ROUTE = '/gaea-desktop/icon-256.png'
const ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets')
const ICON_FILE = join(ASSETS_DIR, 'gaea-icon-256.png')
// 页面头（tapIndex）与清单里的图标地址必须就是上面注册的那条路由（同一个常量，免得
// 再错开）。2026-12-14 审计：此前写的是 './gaea-icon-256.png'——没有任何路由应答，
// 标签页图标 / apple-touch / 清单图标全是 404，真图标路由挂在那儿没人引用。
const ICON_HREF = ICON_ROUTE

const MANIFEST = {
  name: 'Gaea',
  short_name: 'Gaea',
  description: 'Gaea — 工程与创作智能工作台',
  start_url: './',
  scope: './',
  display: 'standalone',
  background_color: '#101418',
  theme_color: '#101418',
  icons: [{ src: ICON_HREF, sizes: '256x256', type: 'image/png', purpose: 'any' }],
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
  const close = /<\/head\s*>/i.exec(out)
  if (close !== null) return `${out.slice(0, close.index)}${markup}${out.slice(close.index)}`
  const open = /<head(?:\s[^>]*)?>/i.exec(out)
  if (open !== null) {
    const at = open.index + open[0].length
    return `${out.slice(0, at)}${markup}${out.slice(at)}`
  }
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
      } catch (error) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end(`brand asset not found: ${filePath} — ${String((error && error.message) || error)}`)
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
  return join(home, 'storages', 'gaea-feedback', 'feedback.jsonl')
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
      if (scope && scope.workspaceRoot) target = join(resolve(scope.workspaceRoot), '.gaea', 'exports', name)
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

// ── 开机素材防再冲（2026-12-14）─────────────────────────────────────
//
// dsh-boot-video 的导入片存在包目录里（node_modules/.../assets/user/）——依赖一
// 重装整目录换新，用户导入的片子就没了（2026-12-13 实录：Gaea 成片被冲，源片在
// work/brand 才捞回）。本包激活时做一次单向保护，备份区放数据家（不入库、不怕
// 重装）：
//   · 包目录 user/ 在 → 增量同步进备份（新增/内容变化才拷，不删备份里的）
//   · 重装冲掉 → 整体还原。只认重装的两种落法：user 目录整个没了；或包换了而
//     user 空着。「包换了」看 assets 目录的身份（文件索引 + 创建时间，底账记在
//     备份区 .pkg-stamp）——重装出来的是新建目录，这两样必变；目录里增删条目不变。
//   · 包没装（assets 目录不在）→ 什么都不做，不凭空造 node_modules 目录树。
// 不按「user 空」直接还原（2026-12-14 合并审计改）：上游的删除只摘那一个文件、
// 目录留着，用户在设置页删光片子后下次激活会被整体复活。
// 本函数是尽力而为的旁务，出错由调用点兜底告警。

function protectBootVideoUserAssets() {
  const home = process.env.DSH_HOME
  if (!home) return
  const assetsDir = join(home, 'profiles', 'web', 'node_modules', 'dsh-boot-video', 'assets')
  if (!existsSync(assetsDir)) return
  const userDir = join(assetsDir, 'user')
  const backupDir = join(home, 'storages', 'gaea-boot-video', 'user-backup')
  const stampFile = join(backupDir, '.pkg-stamp')
  const SMALL_FILE = 1 << 20
  const listMp4 = (dir) => {
    try {
      return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.mp4')).map((e) => e.name)
    } catch {
      return []
    }
  }
  mkdirSync(backupDir, { recursive: true })
  const userExisted = existsSync(userDir)
  const userFiles = listMp4(userDir)
  const backupFiles = listMp4(backupDir)
  const assets = statSync(assetsDir)
  const stampNow = `${assets.ino}:${Math.round(assets.birthtimeMs)}`
  let stampWas = ''
  try {
    stampWas = readFileSync(stampFile, 'utf8').trim()
  } catch { /* 没有底账（本保护头一回跑） */ }
  const reinstalled = stampWas !== '' && stampWas !== stampNow

  if (backupFiles.length > 0 && (!userExisted || (reinstalled && userFiles.length === 0))) {
    // 逐个文件各自兜底：一个拷不动（被占用、杀软拦截）不该连带其余的都不还原。
    mkdirSync(userDir, { recursive: true })
    const wanted = [...backupFiles, ...(existsSync(join(backupDir, 'labels.json')) ? ['labels.json'] : [])]
    let restored = 0
    for (const f of wanted) {
      try {
        copyFileSync(join(backupDir, f), join(userDir, f))
        restored += 1
      } catch (error) {
        console.warn(`[gaea-desktop] boot-video user asset "${f}" restore skipped:`, (error && error.message) || error)
      }
    }
    console.log(`[gaea-desktop] boot-video user assets restored from backup (reinstall wipe detected): ${restored} file(s)`)
  } else if (userExisted) {
    const mirror = (srcName) => {
      const src = join(userDir, srcName)
      const dst = join(backupDir, srcName)
      try {
        const s = statSync(src)
        let need = true
        try {
          const d = statSync(dst)
          // 大小不同要拷；小文件再看内容——labels.json 改成等长的名字时大小不变
          need = d.size !== s.size || (s.size <= SMALL_FILE && !readFileSync(src).equals(readFileSync(dst)))
        } catch { /* 备份没有（或读不了）→ 要拷 */ }
        if (need) copyFileSync(src, dst)
      } catch { /* 源消失（被删）→ 不动备份 */ }
    }
    for (const f of userFiles) mirror(f)
    if (existsSync(join(userDir, 'labels.json'))) mirror('labels.json')
  }
  writeFileSync(stampFile, stampNow)
}

// ── 入口 ────────────────────────────────────────────────────────────

export function apply(ctx) {
  // 开机素材防再冲是尽力而为的旁务：它抛错（数据家只读、目录被占、杀软拦拷贝…）
  // 不能把本包其余职责一起带走——品牌路由、反馈、片头全挂在这儿。出错只告警。
  try {
    protectBootVideoUserAssets()
  } catch (error) {
    console.warn('[gaea-desktop] 开机素材防再冲检查失败（不影响其余功能）：', (error && error.message) || error)
  }
  // 开机动画宿主面（原 dsh-boot-video 插件）：动态激活原包的 apply（index 注入
  // 首帧、导入/转码路由、自检全在原包里，ctx 同构直通）。bare 解析失败（本包在
  // plugins/ 下，node 上溯够不到 profile 的 node_modules）回退 DSH_HOME 路径。
  // index 注入表宿主是每次 index 响应现收集（frontend-static → renderIndex），
  // 晚这几毫秒注册的行下一页就在。等 import 的窗口里本插件若被停用/热重载，作用域
  // 已回收：不再把 ctx 交给上游（cordis 对已回收 fiber 上的 effect/on 会抛
  // INACTIVE_EFFECT，原本会落一条误导性的「activation failed」）——标记后静默退场。
  let scopeDisposed = false
  ctx.effect(() => {
    void (async () => {
      let bootVideoHost
      try {
        bootVideoHost = await import('dsh-boot-video')
      } catch {
        const home = process.env.DSH_HOME
        if (!home) throw new Error('dsh-boot-video 解析失败且 DSH_HOME 未设')
        bootVideoHost = await import(
          pathToFileURL(join(home, 'profiles', 'web', 'node_modules', 'dsh-boot-video', 'lib', 'index.js')).href
        )
      }
      if (scopeDisposed) return
      bootVideoHost.apply(ctx)
      console.log('[gaea-desktop] boot-video host activated (merged 2026-12-13)')
    })().catch((e) => {
      console.error('[gaea-desktop] boot-video host activation failed:', (e && e.message) || e)
    })
    return () => { scopeDisposed = true }
  }, 'gaea-desktop: boot-video host')
  registerFileRoute(ctx, ICON_ROUTE, ICON_FILE, 'image/png')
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
}
