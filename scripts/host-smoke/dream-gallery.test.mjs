// 绘梦图库临时目录回归：尺寸嗅探、落库参数、坏索引留底+重建、并发写
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, mkdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
// 安全网：本回归只碰临时目录，任何联网都是缺陷。
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))
const { createGalleryStore, sniffImageSize } = await import(pathToFileURL(join(lib, 'gallery.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

const png = (w, h) => { const b = Buffer.alloc(64); Buffer.from('89504e470d0a1a0a', 'hex').copy(b, 0); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b }
const gif = (w, h) => { const b = Buffer.alloc(64); b.write('GIF89a', 0, 'latin1'); b.writeUInt16LE(w, 6); b.writeUInt16LE(h, 8); return b }
const jpeg = (w, h) => { // SOI + APP0(16B) + SOF0
  const b = Buffer.alloc(64, 0)
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]).copy(b, 0)
  b[26] = 0xff; b[27] = 0xc0; b.writeUInt16BE(17, 28); b.writeUInt16BE(h, 31); b.writeUInt16BE(w, 33)
  b[40] = 0xff; b[41] = 0xda; b.writeUInt16BE(8, 42)
  return b
}
const webp = (fourcc, w, h) => {
  const b = Buffer.alloc(64, 0)
  b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(64 - 8, 4); b.write('WEBP', 8, 'latin1'); b.write(fourcc, 12, 'latin1')
  if (fourcc === 'VP8X') { b.writeUInt32LE(10, 16); b[20] = (w - 1) & 255; b[21] = ((w - 1) >> 8) & 255; b[23] = (h - 1) & 255; b[24] = ((h - 1) >> 8) & 255 }
  if (fourcc === 'VP8L') { b.writeUInt32LE(64 - 20, 16); b[16] = 0x2f; const bits = ((h - 1) * 16384) + (w - 1); b.writeUInt32LE(bits, 17) }
  if (fourcc === 'VP8 ') { b.writeUInt32LE(64 - 20, 16); b.writeUInt16LE(w, 22); b.writeUInt16LE(h, 24) }
  return b
}
console.log('sniffImageSize')
check('png', JSON.stringify(sniffImageSize(png(1024, 1536))) === '{"width":1024,"height":1536}')
check('gif', JSON.stringify(sniffImageSize(gif(640, 480))) === '{"width":640,"height":480}')
check('jpeg SOF0 after APP0', JSON.stringify(sniffImageSize(jpeg(768, 1024))) === '{"width":768,"height":1024}', JSON.stringify(sniffImageSize(jpeg(768, 1024))))
check('webp VP8X', JSON.stringify(sniffImageSize(webp('VP8X', 1200, 800))) === '{"width":1200,"height":800}')
check('webp VP8L', JSON.stringify(sniffImageSize(webp('VP8L', 1200, 800))) === '{"width":1200,"height":800}')
check('webp VP8 lossy', JSON.stringify(sniffImageSize(webp('VP8 ', 1200, 800))) === '{"width":1200,"height":800}')
check('garbage -> null', sniffImageSize(Buffer.alloc(64, 7)) === null)
check('short -> null', sniffImageSize(Buffer.alloc(10)) === null)

const dir = mkdtempSync(join(tmpdir(), 'gaea-dream-test-'))
try {
  const s = createGalleryStore(dir)
  await s.load()
  const a = await s.add({ buffer: png(1024, 1536), prompt: 'p1', engine: 'comfyui', model: 'krea2', size: '', ms: 1200, params: { mode: 'txt2img', steps: 8, seed: 42 } })
  console.log('store')
  check('size 落真实宽高', a.size === '1024x1536', a.size)
  check('params 透出', a.params && a.params.seed === 42 && a.params.steps === 8)
  check('file 名 png', /^images\/.+-[a-z0-9]{6}\.png$/.test(a.file), a.file)
  check('recovered=false', a.recovered === false)
  const b = await Promise.all([1, 2, 3, 4, 5].map((i) => s.add({ buffer: png(512, 512), prompt: 'c' + i })))
  check('并发 5 张全登记', s.list({ limit: 200 }).items.length === 6)
  const idx = JSON.parse(readFileSync(join(dir, 'gallery.json'), 'utf8'))
  check('索引文件完整（并发写未交错）', idx.items.length === 6)
  check('无残留 tmp', !readdirSync(dir).some((n) => n.endsWith('.tmp')), readdirSync(dir).join())

  // 坏索引：留底 + 按盘上图片重建
  writeFileSync(join(dir, 'gallery.json'), '{ this is not json')
  const s2 = createGalleryStore(dir)
  await s2.load()
  const rel = readdirSync(dir)
  check('坏索引改名留底', rel.some((n) => n.startsWith('gallery.json.corrupt-')), rel.join())
  const back = s2.list({ limit: 200 })
  check('按盘上图片重建 6 行', back.items.length === 6, String(back.items.length))
  check('重建行标 recovered', back.items.every((x) => x.recovered === true))
  check('重建行尺寸来自文件头', back.items.some((x) => x.size === '1024x1536'))
  check('重建后新→旧（最早那张垫底）', back.items[back.items.length - 1].size === '1024x1536', back.items.map((x) => x.size).join())

  // 索引整体丢失：同样重建
  rmSync(join(dir, 'gallery.json'))
  const s3 = createGalleryStore(dir)
  await s3.load()
  check('索引丢失后重建 6 行', s3.list({ limit: 200 }).items.length === 6)
  check('重建后索引已落盘', existsSync(join(dir, 'gallery.json')))

  // 删除：文件+索引双删
  const victim = s3.list({ limit: 200 }).items[0]
  await s3.remove(victim.id)
  check('删除后索引 5 行', s3.list({ limit: 200 }).items.length === 5)
  check('删除后图片文件不在', !existsSync(join(dir, victim.file)))
  // pathOf 越界防护仍在
  check('pathOf 拒越界名', s3.pathOf({ file: 'images/../../x.png' }) === null)

  // 老索引补真实宽高：「size 落真实宽高」之前登记的行（size 空 / 图生图标记）加载时补记
  const dir2 = mkdtempSync(join(tmpdir(), 'gaea-dream-old-'))
  try {
    mkdirSync(join(dir2, 'images'))
    writeFileSync(join(dir2, 'images', 'old-a.png'), jpeg(1280, 720))
    writeFileSync(join(dir2, 'images', 'old-b.png'), png(1536, 768))
    writeFileSync(join(dir2, 'images', 'old-c.png'), Buffer.alloc(64, 7)) // 读不出尺寸的坏头
    writeFileSync(join(dir2, 'images', 'old-d.png'), png(1024, 1024))
    writeFileSync(join(dir2, 'gallery.json'), JSON.stringify({ version: 1, items: [
      { id: 'old-a', file: 'images/old-a.png', prompt: 'a', engine: 'comfyui', model: 'z-image-turbo', size: '1152x768', createdAt: '2026-12-13T01:12:33.000Z', ms: 58000 },
      { id: 'old-b', file: 'images/old-b.png', prompt: 'b', engine: 'comfyui', model: 'z-image-turbo', size: 'img2img', createdAt: '2026-12-13T01:12:59.000Z', ms: 17000 },
      { id: 'old-c', file: 'images/old-c.png', prompt: 'c', engine: 'xai', model: 'grok-imagine-image', size: '', createdAt: '2026-12-13T01:05:00.000Z', ms: 0 },
      { id: 'old-d', file: 'images/old-d.png', prompt: 'd', engine: 'xai', model: 'grok-imagine-image', size: '', createdAt: '2026-12-13T01:05:01.000Z', ms: 0 },
      { id: 'gone', file: 'images/gone.png', prompt: 'g', size: '' },
    ] }, null, 1))
    console.log('backfillSizes')
    const s4 = createGalleryStore(dir2)
    await s4.load()
    const got = Object.fromEntries(s4.list({ limit: 200 }).items.map((x) => [x.id, x.size]))
    check('size 空的老行补真实宽高', got['old-d'] === '1024x1024', JSON.stringify(got))
    check('size=img2img 的老行补真实宽高', got['old-b'] === '1536x768')
    check('已有 WxH 的行不动', got['old-a'] === '1152x768')
    check('img2img 老行的模式挪进 params（「复用参数」靠它认图生图）', s4.get('old-b').params && s4.get('old-b').params.mode === 'img2img', JSON.stringify(s4.get('old-b').params))
    check('size 空的老行不凭空生 params', s4.get('old-d').params === null)
    check('读不出尺寸/文件缺失的保持空、不崩', got['old-c'] === '' && got['gone'] === '', JSON.stringify(got))
    const saved = JSON.parse(readFileSync(join(dir2, 'gallery.json'), 'utf8'))
    check('补记结果已落盘', saved.items.find((x) => x.id === 'old-b').size === '1536x768')
    check('补记不动其它字段', saved.items.find((x) => x.id === 'old-b').prompt === 'b' && saved.items.find((x) => x.id === 'old-b').ms === 17000 && saved.items.length === 5)
    const before = statSync(join(dir2, 'gallery.json')).mtimeMs
    await new Promise((r) => setTimeout(r, 40))
    const s5 = createGalleryStore(dir2)
    await s5.load()
    check('已补齐后再次加载不重写索引', statSync(join(dir2, 'gallery.json')).mtimeMs === before)
  } finally { rmSync(dir2, { recursive: true, force: true }) }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
