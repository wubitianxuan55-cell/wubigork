// gaea-feedback — 应用级意见反馈的宿主半边。
//
// 两条路由，挂在宿主连接层的鉴权栅栏内（同源请求，鉴权不在这里做）：
//   GET    /api/gaea-feedback            我的反馈列表（新→旧，截 500 条）
//   POST   /api/gaea-feedback            提交 {type:'suggestion'|'bug'|'other', text, sessionId?, preset?}
//   DELETE /api/gaea-feedback?id=        撤回一条（物理移除，文件小整写）
//   POST   /api/gaea-feedback/export     多选导出 {ids:[...], sessionId?} → Markdown 文档
//                                         （有 sessionId 落该会话 .gaea/exports（产物页签可见），
//                                          无则落 home/storages/gaea-feedback/exports/）
//
// 命名空间必须在 /api/*：connection.fetch.register 的所有路由都由 webServer 上
// 唯一的 /api 前缀共享 handler 按 pathname 精确查表分发（dsh-client-connection
// API_PATH），挂在别的命名空间进不了分发器——webServer 直接回空 404（2026-12-13
// gaea-sidepanel 真机实证）。
//
// 落盘是用户数据口径：home/storages/gaea-feedback/feedback.jsonl（追加制 JSONL，
// 删除/整写 tmp+rename 原子换）。不进 home/logs（那是运维日志）；不做任何
// 外发——反馈与导出的 md 都留在本机。写盘串行化（审查批惯例）：并发提交/撤回排队执行。
import { randomBytes } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

export const name = 'gaea-feedback'

const ROUTE = '/api/gaea-feedback'
const EXPORT_ROUTE = '/api/gaea-feedback/export'
const TYPES = new Set(['suggestion', 'bug', 'other'])
const TYPE_LABEL = { suggestion: '建议', bug: '缺陷', other: '其他' }
const MAX_TEXT = 4000
const MAX_ITEMS = 500
const MAX_EXPORT = 500

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

const fail = (status, error) => json({ ok: false, error }, status)

const service = (ctx, name) => (ctx && typeof ctx.get === 'function' ? ctx.get(name) : undefined) ?? ctx?.[name]

function storeFile() {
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
  const raw = await readFile(file, 'utf8')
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
  return items.length > MAX_ITEMS ? items.slice(0, MAX_ITEMS) : items
}

const pad2 = (n) => String(n).padStart(2, '0')
function formatTime(ts) {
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
  lines.push(`- 导出时间：${formatTime(exportedAt)}`)
  lines.push(`- 共 ${items.length} 条（建议 ${counts.suggestion} / 缺陷 ${counts.bug} / 其他 ${counts.other}）`)
  for (const item of items) {
    lines.push('')
    lines.push(`## [${TYPE_LABEL[item.type] || item.type}] ${formatTime(item.ts)}`)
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

const pad = (n) => String(n).padStart(2, '0')
function stamp(d) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

async function exportMarkdown(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, '请求体必须是 JSON')
  }
  const ids = Array.isArray(body && body.ids) ? body.ids.map(String) : null
  if (!ids || ids.length === 0) return fail(400, 'ids 不能为空')
  if (ids.length > MAX_EXPORT) return fail(400, `一次最多导出 ${MAX_EXPORT} 条`)
  const file = storeFile()
  if (!file) return fail(503, '宿主没有数据家（DSH_HOME 未设）')
  const all = await listRecords(file)
  const wanted = new Set(ids)
  const items = all.filter((item) => wanted.has(item.id))
  if (items.length === 0) return fail(404, '所选反馈都不存在（可能已撤回）')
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
  return json({ ok: true, count: items.length, skipped: ids.length - items.length, path: target, abs: target })
}

async function submit(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, '请求体必须是 JSON')
  }
  const type = String((body && body.type) || '')
  const text = String((body && body.text) || '').trim()
  if (!TYPES.has(type)) return fail(400, 'type 必须是 suggestion | bug | other')
  if (!text) return fail(400, '反馈内容不能为空')
  if (text.length > MAX_TEXT) return fail(400, `反馈内容超过 ${MAX_TEXT} 字上限`)
  const file = storeFile()
  if (!file) return fail(503, '宿主没有数据家（DSH_HOME 未设）')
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
  return json({ ok: true, item: record })
}

async function list(ctx, request) {
  const file = storeFile()
  if (!file) return fail(503, '宿主没有数据家（DSH_HOME 未设）')
  const items = await listRecords(file)
  return json({ ok: true, items, total: items.length })
}

async function withdraw(ctx, request) {
  const id = new URL(request.url).searchParams.get('id') || ''
  if (!id) return fail(400, '缺 id')
  const file = storeFile()
  if (!file) return fail(503, '宿主没有数据家（DSH_HOME 未设）')
  const removed = await serialized(() => rewriteWithout(file, id))
  if (!removed) return fail(404, '没有这条反馈（可能已撤回）')
  return json({ ok: true, id: removed.id })
}

async function handle(ctx, request) {
  try {
    const pathname = new URL(request.url, 'http://gaea.local').pathname
    if (pathname === EXPORT_ROUTE) return request.method === 'POST' ? await exportMarkdown(ctx, request) : fail(405, '导出只支持 POST')
    const method = request.method
    if (method === 'GET') return await list(ctx, request)
    if (method === 'POST') return await submit(ctx, request)
    if (method === 'DELETE') return await withdraw(ctx, request)
    return fail(405, '只支持 GET / POST / DELETE')
  } catch (error) {
    return fail(500, String((error && error.message) || error))
  }
}

function registerRoutes(ctx) {
  const wire = (connection) => {
    if (!connection || typeof connection.fetch?.register !== 'function') return
    connection.fetch.register({ path: ROUTE, methods: ['GET', 'POST', 'DELETE'], requestBody: 'buffered', fetch: (request) => handle(ctx, request) })
    connection.fetch.register({ path: EXPORT_ROUTE, methods: ['POST'], requestBody: 'buffered', fetch: (request) => handle(ctx, request) })
  }
  // connection 晚于本插件激活：ctx.inject 挂（gaea-dream/sidepanel 同款）。
  ctx.inject(['connection'], (cctx) => {
    wire(cctx.connection ?? cctx.get?.('connection'))
  })
}

export function apply(ctx) {
  ctx.effect(() => registerRoutes(ctx), 'gaea-feedback: feedback route')
}
