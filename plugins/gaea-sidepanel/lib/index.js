// gaea-sidepanel — 会话右栏「产物」「插图」页签的宿主半边。
//
// 两条路由，挂在宿主连接层的鉴权栅栏内（照 dsh-client-ui-deliverables 的
// present-open：浏览器带应用会话凭证同源请求，鉴权不在这里做）：
//   GET  /api/gaea-sidepanel/artifacts?session=              会话工作区的产出清单
//   GET  /api/gaea-sidepanel/artifacts/file?session=&path=   图片字节（缩略图/灯箱）
//   POST /api/gaea-sidepanel/artifacts                       {session, path, action} 用默认程序打开 / 在文件夹中显示
//
// 命名空间必须是 /api/*：connection.fetch.register 的所有路由都由 webServer 上
// 唯一的 /api 前缀共享 handler 按 pathname 精确查表分发（dsh-client-connection
// API_PATH），挂在别的命名空间（如最初的 /gaea/gapi）进不了分发器——webServer
// 直接回空 404（2026-12-13 真机实证；宿主冒烟的 connection 桩当时没暴露这一点）。
//
// 服务是取用式（ctx.get）：connection 可能晚于本插件激活，照 gaea-dream 的做法用
// ctx.inject 等它；workspaceFiles / fs / desktopFiles 到请求时才取，缺了如实回 503。
// 路径围栏走 workspaceFiles.stat（限在该会话工作区内）；打开前再照 present-open
// 核一遍宿主真实路径（沙箱/远程执行器上映射不上就回 422，不放行）。
import { Buffer } from 'node:buffer'
import { open as openFile, readdir, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'

export const name = 'gaea-sidepanel'

const ROUTE = '/api/gaea-sidepanel/artifacts'
const FILE_ROUTE = '/api/gaea-sidepanel/artifacts/file'
// 清单上限：按修改时间倒序截断（最新的产出永远在场）。
const MAX_FILES = 600
const MAX_DEPTH = 10
const MAX_ENTRIES = 30000
const MAX_IMAGE_BYTES = 12 * 1024 * 1024
const SKIP_DIRS = new Set(['.git', 'node_modules', '__pycache__', '.venv', 'venv', '.idea', '.vscode', '.svn', '.pytest_cache', '__macosx'])
// 交付区：这些顶层目录下的任何文件都算产物（不限扩展名）。
const ZONES = new Set(['交付', '成果', '产出', 'output', 'out', 'deliverables', 'deliverable'])
const KIND_EXTS = new Map([
  ...['docx', 'doc', 'pdf', 'pptx', 'ppt', 'md', 'txt', 'docmd', 'wps', 'rtf', 'odt'].map((x) => [x, 'doc']),
  ...['xlsx', 'xls', 'csv', 'et', 'ods'].map((x) => [x, 'sheet']),
  ...['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].map((x) => [x, 'image']),
  ...['zip', '7z', 'rar', 'tar', 'gz'].map((x) => [x, 'archive']),
])
const IMAGE_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp' }

const service = (ctx, name) => (ctx && typeof ctx.get === 'function' ? ctx.get(name) : undefined) ?? ctx?.[name]

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

const fail = (status, error) => json({ ok: false, error }, status)

// collectArtifacts 走查工作区（广度优先，深度/条目/文件数三重有界）。隐藏条目里
// 只放行 .gaea/uploads（image_gen / 粘贴图的落点）；符号链接与目录联不下钻。
export async function collectArtifacts(root) {
  const files = []
  let entries = 0
  let capped = false
  const queue = [{ dir: root, rel: '', depth: 0 }]
  while (queue.length) {
    const { dir, rel, depth } = queue.shift()
    let dirents
    try {
      dirents = await readdir(dir, { withFileTypes: true })
    } catch {
      continue // 单个目录读不了（被占用/权限）：跳过，清单是尽力面
    }
    for (const entry of dirents) {
      if (++entries > MAX_ENTRIES) {
        capped = true
        queue.length = 0
        break
      }
      const name = entry.name
      if (name.startsWith('.')) {
        if (entry.isDirectory() && name === '.gaea' && depth < MAX_DEPTH) {
          queue.push({ dir: join(dir, name, 'uploads'), rel: '.gaea/uploads', depth: depth + 2 })
        }
        continue
      }
      const childRel = rel ? `${rel}/${name}` : name
      if (entry.isDirectory()) {
        if (depth >= MAX_DEPTH || SKIP_DIRS.has(name.toLowerCase())) continue
        queue.push({ dir: join(dir, name), rel: childRel, depth: depth + 1 })
        continue
      }
      const zone = ZONES.has(childRel.split('/')[0]) ? childRel.split('/')[0] : ''
      const kind = KIND_EXTS.get(extname(name).slice(1).toLowerCase())
      if (!kind && !zone) continue
      try {
        const info = await stat(join(dir, name))
        if (!info.isFile()) continue
        files.push({ path: childRel, name, bytes: info.size, mtime: Math.floor(info.mtimeMs / 1000), kind: kind || 'other', zone })
      } catch {
        // 走查途中被移走：跳过
      }
    }
  }
  files.sort((a, b) => (a.mtime !== b.mtime ? b.mtime - a.mtime : a.path.localeCompare(b.path)))
  if (files.length > MAX_FILES) return { files: files.slice(0, MAX_FILES), truncated: true }
  return { files, truncated: capped }
}

async function scopeFor(ctx, request, sessionId) {
  const workspaceFiles = service(ctx, 'workspaceFiles')
  if (!workspaceFiles || typeof workspaceFiles.scopeOf !== 'function') return { error: fail(503, '宿主没有 workspaceFiles 服务') }
  const scope = await workspaceFiles.scopeOf(sessionId, request.signal)
  if (!scope || !scope.workspaceRoot) return { error: fail(404, '会话不存在或没有工作区') }
  return { scope, workspaceFiles }
}

async function listArtifacts(ctx, request) {
  const sessionId = new URL(request.url).searchParams.get('session') || ''
  if (!sessionId) return fail(400, '缺 session')
  const scoped = await scopeFor(ctx, request, sessionId)
  if (scoped.error) return scoped.error
  const root = resolve(scoped.scope.workspaceRoot)
  let collected
  try {
    collected = await collectArtifacts(root)
  } catch (error) {
    return fail(500, `工作区读取失败: ${String((error && error.message) || error)}`)
  }
  return json({
    ok: true,
    root,
    files: collected.files.map((file) => ({ ...file, abs: join(root, ...file.path.split('/')) })),
    truncated: collected.truncated,
  })
}

async function serveImage(ctx, request) {
  const params = new URL(request.url).searchParams
  const sessionId = params.get('session') || ''
  const path = params.get('path') || ''
  if (!sessionId || !path) return fail(400, '缺 session 或 path')
  const mime = IMAGE_MIME[extname(path).toLowerCase()]
  if (!mime) return fail(415, '只提供图片字节')
  const scoped = await scopeFor(ctx, request, sessionId)
  if (scoped.error) return scoped.error
  let target
  try {
    target = await scoped.workspaceFiles.stat(scoped.scope, path, request.signal)
  } catch {
    return fail(404, '文件不存在或不在工作区内')
  }
  if (target.bytes !== undefined && target.bytes > MAX_IMAGE_BYTES) return fail(413, '图片超过 12MB 上限')
  let handle
  try {
    handle = await openFile(target.absolutePath, 'r')
  } catch {
    return fail(404, '文件不存在或读不了')
  }
  try {
    // 多读 1 字节判超限（stat 之后文件还可能长个头）；大小已知就按需分配。
    const capacity = Math.min((target.bytes ?? MAX_IMAGE_BYTES) + 1, MAX_IMAGE_BYTES + 1)
    const buffer = Buffer.alloc(capacity)
    const { bytesRead } = await handle.read(buffer, 0, capacity, 0)
    if (bytesRead > MAX_IMAGE_BYTES) return fail(413, '图片超过 12MB 上限')
    return new Response(buffer.subarray(0, bytesRead), {
      headers: { 'content-type': mime, 'cache-control': 'private, no-cache', 'x-content-type-options': 'nosniff' },
    })
  } catch {
    return fail(404, '文件读不了')
  } finally {
    await handle.close().catch(() => {})
  }
}

async function openArtifact(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, '请求体必须是 JSON')
  }
  const sessionId = String((body && body.session) || '')
  const path = String((body && body.path) || '')
  const action = body && body.action === 'reveal' ? 'reveal' : 'open'
  if (!sessionId || !path) return fail(400, '缺 session 或 path')
  const scoped = await scopeFor(ctx, request, sessionId)
  if (scoped.error) return scoped.error
  const fs = service(ctx, 'fs')
  const desktopFiles = service(ctx, 'desktopFiles')
  if (!fs || !desktopFiles) return fail(503, '宿主没有文件服务')
  if (!desktopFiles.hostDesktop || !desktopFiles.hostDesktop().available) return fail(409, '宿主桌面不可用，无法用系统程序打开')
  let target
  try {
    target = await scoped.workspaceFiles.stat(scoped.scope, path, request.signal)
  } catch {
    return fail(404, '文件不存在或不在工作区内')
  }
  const file = target.absolutePath
  const mapped = typeof fs.processPathFromHostPath === 'function' ? fs.processPathFromHostPath(file) : file
  if (mapped === undefined) return fail(422, '该路径在宿主上没有可验证的真实路径')
  if (typeof fs.resolve === 'function' && typeof fs.processPath === 'function') {
    let real
    try {
      real = fs.processPath(await fs.resolve(mapped, { signal: request.signal }))
    } catch {
      real = undefined
    }
    if (real !== file) return fail(422, '该路径在宿主上没有可验证的真实路径')
  }
  try {
    await desktopFiles.open({ path: file, ...(action === 'reveal' ? { action } : {}) }, request.signal)
  } catch (error) {
    return fail(500, `打开失败: ${String((error && error.message) || error)}`)
  }
  return json({ ok: true, action })
}

async function handle(ctx, request) {
  try {
    // 两条精确路由；这里按路径分流（同一处理函数、同一套错误出口）。
    const pathname = new URL(request.url, 'http://gaea.local').pathname
    if (pathname === FILE_ROUTE) return await serveImage(ctx, request)
    return request.method === 'GET' ? await listArtifacts(ctx, request) : await openArtifact(ctx, request)
  } catch (error) {
    return fail(500, String((error && error.message) || error))
  }
}

function registerRoutes(ctx) {
  const wire = (connection) => {
    if (!connection || typeof connection.fetch?.register !== 'function') return
    connection.fetch.register({ path: ROUTE, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: (request) => handle(ctx, request) })
    connection.fetch.register({ path: FILE_ROUTE, methods: ['GET'], requestBody: 'buffered', fetch: (request) => handle(ctx, request) })
  }
  // connection 晚于本插件激活：ctx.inject 挂（gaea-dream 同款）。
  ctx.inject(['connection'], (cctx) => {
    wire(cctx.connection ?? cctx.get?.('connection'))
  })
}

export function apply(ctx) {
  ctx.effect(() => registerRoutes(ctx), 'gaea-sidepanel: artifacts routes')
}
