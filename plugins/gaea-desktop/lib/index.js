// gaea-desktop — Gaea 桌面端品牌整合（纯宿主半边，无旁车）。
//
// 参考 dsh-pwa-icon / dsh-pwa-ui 的做法，自建三件事（用户拍板：自建，不装社区件）：
//   1. 接管精确路由 `/manifest.webmanifest`：返回 Gaea 名字 + Gaea 图标的 PWA 清单
//      （display: standalone）——从 Edge/Chrome「安装此站点为应用」后，任务栏图标
//      与应用名都是 Gaea（浏览器取 manifest 图标不带凭据，路由显式 auth:'anonymous'）；
//   2. 图标路由 `/gaea-desktop/icon-256.png`：随包品牌 logo（assets/gaea-icon-256.png，
//      由 scripts/make-gaea-ico.mjs 的同源 base64 PNG 落盘）；
//   3. `webServer.tapIndex` 改写页面头：剥掉 dist 自带的 manifest / apple-touch-icon /
//      favicon 链接，注入指向 Gaea 资产的三条（品牌整合进页面头；favicon 一并换成 Gaea）。
//
// 窗口标题后缀（「— DeepSeek Harness」→「— Gaea」）在 gaea-titlebar 里做。
//
// 命名空间纪律不涉及本插件（webServer 直接注册，不经 connection 分发器）。
// 三个宿主接口都是 0.3.0-alpha.1 实证在位：webServer.register（gaea-cost 同款）、
// webServer.tapIndex、kind:'exact' + auth:'anonymous' 公开静态路由（dsh-pwa-icon 同款）。
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'gaea-desktop'

export const inject = ['webServer']

const MANIFEST_ROUTE = '/manifest.webmanifest'
const ICON_ROUTE = '/gaea-desktop/icon-256.png'
const ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets')
const ICON_FILE = join(ASSETS_DIR, 'gaea-icon-256.png')
const ICON_HREF = './gaea-icon-256.png'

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

export function apply(ctx) {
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
}
