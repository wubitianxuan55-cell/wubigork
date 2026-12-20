// dream-assets.test.mjs — 绘梦资产流回归（lib/index.js serveAsset + lib/thumbs.js）：
// 原图的校验缓存（ETag / 304）、缩略图（白名单宽度、WebP、透明保留、小图不放大、
// 动图 / 坏图退回原图、并发只落一份、读盘复用）、删除连带清缩略图、404 不泄路径，
// 末段走一遍真 HTTP（fetch Response → 状态行 / 头 / 体）确认 304 与缓存头原样出网。
// 用法：node dream-assets.test.mjs <plugins/gaea-dream/lib 目录>
import { createServer } from 'node:http'
import { mkdtempSync, readdirSync, rmSync, existsSync, readFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

const lib = process.argv[2]
const home = mkdtempSync(join(tmpdir(), 'gaea-dream-assets-'))
process.env.DSH_HOME = home
const galleryRoot = join(home, 'storages', 'gaea-dream')
const thumbsDir = join(galleryRoot, 'thumbs')

// 安全网：本回归只碰临时目录，任何联网都是缺陷（末段真 HTTP 的 127.0.0.1 环回除外）。
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : (input && input.url) || ''
  if (url.startsWith('http://127.0.0.1:')) return realFetch(input, init)
  return Promise.reject(new Error(`测试安全网：宿主半边回归不联网 ${url.slice(0, 60)}`))
}

const host = await import(pathToFileURL(join(lib, 'index.js')).href)
const rt = await import(pathToFileURL(join(lib, 'runtime.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

const ORIGINAL_CACHE = 'private, max-age=0, must-revalidate'
const THUMB_CACHE = 'private, max-age=31536000, immutable'

// 不可压缩的噪声图（xorshift）：PNG 存不下，原图体积才有「几 MB」的量级
const noisy = async (w, h) => {
  const px = Buffer.alloc(w * h * 3)
  let seed = 20261220
  for (let i = 0; i < px.length; i += 1) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
    px[i] = seed & 255
  }
  return sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer()
}

try {
  let route = null
  host.apply({ effect: (fn) => fn(), inject: (deps, cb) => cb({ connection: { fetch: { register: (r) => { route = r } } } }) }, undefined)
  check('资产流与 RPC 同在 /api/gaea-dream、收 GET+POST', route && route.path === '/api/gaea-dream' && route.methods.join() === 'POST,GET', route && `${route.path} ${route.methods}`)
  const get = (query, headers) => route.fetch(new Request(`http://gaea.local/api/gaea-dream?${query}`, { headers }))
  const post = (body) => route.fetch(new Request('http://gaea.local/api/gaea-dream', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }))
  const bytes = async (r) => Buffer.from(await r.arrayBuffer())
  const store = await rt.ensureGallery()
  const add = (buffer, prompt) => store.add({ buffer, prompt, engine: 'fake', model: 'm1', size: '', ms: 1, params: { mode: 'txt2img' } })

  console.log('原图：校验缓存')
  const big = await add(await noisy(1200, 900), 'big')
  const bigPath = join(galleryRoot, big.file)
  const bigBytes = readFileSync(bigPath)
  const r1 = await get(`asset=${big.id}`)
  check('200', r1.status === 200)
  check('content-type 按字节嗅探', r1.headers.get('content-type') === 'image/png', r1.headers.get('content-type'))
  check('缓存口径=可存但须校验（不再是 no-store）', r1.headers.get('cache-control') === ORIGINAL_CACHE, r1.headers.get('cache-control'))
  const etag = r1.headers.get('etag')
  check('带 ETag（大小+修改时间）', /^W\/"\d+-\d+"$/.test(etag || ''), etag)
  check('content-length 与实际一致', r1.headers.get('content-length') === String(bigBytes.length) && (await bytes(r1)).equals(bigBytes))
  const r304 = await get(`asset=${big.id}`, { 'if-none-match': etag })
  check('If-None-Match 命中 → 304 无体', r304.status === 304 && (await bytes(r304)).length === 0, String(r304.status))
  check('304 仍带 ETag 与缓存口径', r304.headers.get('etag') === etag && r304.headers.get('cache-control') === ORIGINAL_CACHE)
  const rStale = await get(`asset=${big.id}`, { 'if-none-match': 'W/"0-0"' })
  check('ETag 不符 → 200 全量', rStale.status === 200 && (await bytes(rStale)).equals(bigBytes))
  check('不带 If-None-Match → 200 全量', (await get(`asset=${big.id}`)).status === 200)

  console.log('缩略图')
  const r640 = await get(`asset=${big.id}&w=640`)
  const thumb = await bytes(r640)
  check('200 WebP', r640.status === 200 && r640.headers.get('content-type') === 'image/webp', `${r640.status} ${r640.headers.get('content-type')}`)
  check('长缓存（文件名按内容寻址）', r640.headers.get('cache-control') === THUMB_CACHE, r640.headers.get('cache-control'))
  check('content-length 与实际一致', r640.headers.get('content-length') === String(thumb.length))
  check('比原图小一个量级', thumb.length * 10 < bigBytes.length, `${thumb.length} vs ${bigBytes.length}`)
  const meta = await sharp(thumb).metadata()
  check('宽 640、高按比例', meta.width === 640 && meta.height === 480, `${meta.width}x${meta.height}`)
  const thumbName = `${big.id}-640-${bigBytes.length}.webp`
  check('落 thumbs/（images/ 之外，不进图库重建扫描）', existsSync(join(thumbsDir, thumbName)) && readdirSync(join(galleryRoot, 'images')).length === 1)
  check('第二次请求字节一致（读盘复用）', (await bytes(await get(`asset=${big.id}&w=640`))).equals(thumb))
  check('图库列表不因缩略图多出行', store.list({ limit: 200 }).items.length === 1)

  console.log('退回原图的几种')
  const isOriginal = async (r, src) => r.status === 200 && r.headers.get('cache-control') === ORIGINAL_CACHE && (await bytes(r)).equals(src)
  check('宽度不在白名单（w=999）→ 原图', await isOriginal(await get(`asset=${big.id}&w=999`), bigBytes))
  check('宽度不是数（w=abc）→ 原图', await isOriginal(await get(`asset=${big.id}&w=abc`), bigBytes))
  const smallBytes = await sharp({ create: { width: 200, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0.25 } } }).png().toBuffer()
  const small = await add(smallBytes, 'small')
  const smallThumb = await bytes(await get(`asset=${small.id}&w=640`))
  const smallMeta = await sharp(smallThumb).metadata()
  check('小图不放大（宽仍 200）', smallMeta.width === 200 && smallMeta.height === 100, `${smallMeta.width}x${smallMeta.height}`)
  check('透明通道保留', smallMeta.hasAlpha === true)
  const smallRaw = await sharp(smallThumb).ensureAlpha().raw().toBuffer()
  check('半透明像素仍是半透明', Math.abs(smallRaw[3] - 64) <= 4, String(smallRaw[3]))
  const gifBytes = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')
  const gif = await add(gifBytes, 'gif')
  const rGif = await get(`asset=${gif.id}&w=640`)
  check('动图不做缩略图 → 原图原样', rGif.headers.get('content-type') === 'image/gif' && (await bytes(rGif)).equals(gifBytes), rGif.headers.get('content-type'))
  const badBytes = Buffer.alloc(256, 7)
  const bad = await add(badBytes, 'bad')
  check('坏图做不出缩略图 → 原图原样', await isOriginal(await get(`asset=${bad.id}&w=640`), badBytes))
  check('坏图不留残留', !readdirSync(thumbsDir).some((n) => n.startsWith(`${bad.id}-`)), readdirSync(thumbsDir).join())

  console.log('并发')
  const many = await add(await noisy(900, 900), 'many')
  const burst = await Promise.all(Array.from({ length: 5 }, () => get(`asset=${many.id}&w=640`)))
  const burstBytes = await Promise.all(burst.map((r) => bytes(r)))
  check('并发 5 次全 200 WebP 且字节一致', burst.every((r) => r.status === 200 && r.headers.get('content-type') === 'image/webp') && burstBytes.every((b) => b.equals(burstBytes[0])), burst.map((r) => r.status).join())
  check('只落一份缩略图', readdirSync(thumbsDir).filter((n) => n.startsWith(`${many.id}-`)).length === 1)
  check('无残留 tmp', !readdirSync(thumbsDir).some((n) => n.endsWith('.tmp')), readdirSync(thumbsDir).join())

  console.log('删除 / 缺失')
  const del = await post({ endpoint: 'deleteAsset', payload: { id: many.id } })
  check('deleteAsset 回 ok', del.status === 200 && (await del.json()).ok === true)
  check('缩略图一并清掉', !readdirSync(thumbsDir).some((n) => n.startsWith(`${many.id}-`)), readdirSync(thumbsDir).join())
  const gone = await get(`asset=${many.id}`)
  check('删除后原图 404（缓存里那份再校验即失效）', gone.status === 404, String(gone.status))
  check('删除后缩略图 404', (await get(`asset=${many.id}&w=640`)).status === 404)
  check('404 文案不带路径', (await gone.text()) === 'asset not found')
  check('未知 id 404', (await get('asset=nope')).status === 404)
  check('无 asset 参数 404', (await get('')).status === 404)
  unlinkSync(join(galleryRoot, small.file))
  check('索引在、文件没了 → 404 asset file missing', (await get(`asset=${small.id}`)).status === 404 && (await (await get(`asset=${small.id}&w=640`)).text()) === 'asset file missing')

  console.log('真 HTTP 出网')
  const server = createServer(async (req, res) => {
    try {
      const response = await route.fetch(new Request(`http://127.0.0.1:${server.address().port}${req.url}`, { headers: req.headers, method: req.method }))
      const body = Buffer.from(await response.arrayBuffer())
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(body)
    } catch (e) {
      res.writeHead(500); res.end(String(e && e.message))
    }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}/api/gaea-dream`
  try {
    const http304 = await fetch(`${base}?asset=${big.id}`, { headers: { 'if-none-match': etag } })
    check('条件 GET 出网是 304、无体', http304.status === 304 && (await http304.arrayBuffer()).byteLength === 0, String(http304.status))
    check('304 的 ETag 原样出网', http304.headers.get('etag') === etag)
    const httpThumb = await fetch(`${base}?asset=${big.id}&w=640`)
    check('缩略图出网：WebP + 长缓存 + 体完整', httpThumb.status === 200 && httpThumb.headers.get('content-type') === 'image/webp' && httpThumb.headers.get('cache-control') === THUMB_CACHE && (await httpThumb.arrayBuffer()).byteLength === thumb.length)
    const httpOrig = await fetch(`${base}?asset=${big.id}`)
    check('原图出网：须校验 + ETag + 体完整', httpOrig.status === 200 && httpOrig.headers.get('cache-control') === ORIGINAL_CACHE && httpOrig.headers.get('etag') === etag && (await httpOrig.arrayBuffer()).byteLength === bigBytes.length)
  } finally { await new Promise((r) => server.close(r)) }
} finally {
  globalThis.fetch = realFetch
  rmSync(home, { recursive: true, force: true })
}
console.log(`\n${pass} passed, ${fail} failed`)
// 不用 process.exit：sharp 的 libvips 线程池还没收完就强退，Windows 上 libuv 断言崩溃
//（断言把退出码带成 127，全绿也会被 all.mjs 记成 FAIL）。
if (fail) process.exitCode = 1
