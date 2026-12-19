// gallery.js — 绘梦图库存储（宿主内）：图片落盘 + gallery.json 索引。
//
//   $DSH_HOME/storages/gaea-dream/images/<id>.png|jpg|webp
//   $DSH_HOME/storages/gaea-dream/gallery.json
//
// 索引只存可变面（元数据），图片是事实源；索引丢失/损坏/写盘失败后，加载时
// 按盘上图片重建（rescan 收编未登记的图，收编行没有生成参数、标 recovered）。
// 坏索引文件改名留底（.corrupt-<戳>），不当「不存在」静默盖掉。写盘串行化 +
// 原子写（tmp+rename）。删除=文件+索引双删；导出/下载由面板直接消费 GET 资产
// 路由（宿主流出字节）。
import { open, readFile, readdir, stat, writeFile, rename, mkdir, unlink } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

const IMAGE_NAME_RE = /^([A-Za-z0-9_-]+)\.(png|jpg|webp|gif)$/
const IMAGE_FILE_RE = /^images\/[A-Za-z0-9_-]+\.(png|jpg|webp|gif)$/ // 索引里的 file 字段（相对存储目录）
const MIME_OF = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
const HEAD_BYTES = 256 * 1024 // 尺寸头都在文件头部；JPEG 的 SOF 偶尔埋得深，给到 256KB

// sniffImageType 从字节头判型（引擎可能回 PNG/JPEG/WEBP，扩展名跟事实走）。
export function sniffImageType(buf) {
  const b = buf
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' }
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: 'webp', mime: 'image/webp' }
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { ext: 'gif', mime: 'image/gif' }
  return { ext: 'png', mime: 'image/png' } // 默认按 PNG（OpenAI 兼容链主流）
}

// sniffImageSize 从字节头读真实宽高（PNG/JPEG/WEBP/GIF），读不出回 null。
export function sniffImageSize(buf) {
  if (!buf || buf.length < 24) return null
  if (buf[0] === 0x89 && buf[1] === 0x50) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) }
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[8] === 0x57) {
    if (buf.length < 30) return null
    const fourcc = buf.toString('latin1', 12, 16)
    if (fourcc === 'VP8 ') return { width: buf.readUInt16LE(22) & 0x3fff, height: buf.readUInt16LE(24) & 0x3fff }
    if (fourcc === 'VP8L') {
      const bits = buf.readUInt32LE(17)
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
    }
    if (fourcc === 'VP8X') {
      return { width: 1 + (buf[20] | (buf[21] << 8) | (buf[22] << 16)), height: 1 + (buf[23] | (buf[24] << 8) | (buf[25] << 16)) }
    }
    return null
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    // JPEG：扫到 SOFn（C0–CF，除 C4/C8/CC）读高宽；SOS（DA）之后没有尺寸头
    let off = 2
    while (off + 4 <= buf.length) {
      if (buf[off] !== 0xff) { off += 1; continue }
      const marker = buf[off + 1]
      if (marker === 0xff) { off += 1; continue }
      if (marker === 0xd9 || marker === 0xda) break
      if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue }
      if (off + 8 > buf.length) break
      const len = buf.readUInt16BE(off + 2)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) }
      }
      off += 2 + Math.max(len, 2)
    }
  }
  return null
}

// sizeText 条目的 size 字段：真实宽高优先（嗅探得出），否则用请求画幅兜底。
function sizeText(buffer, fallback) {
  const real = sniffImageSize(buffer)
  if (real && real.width > 0 && real.height > 0) return `${real.width}x${real.height}`
  return String(fallback || '')
}

// readHead 只读文件头（rescan 用：不为读尺寸把整张图载进内存）。
async function readHead(path) {
  const fh = await open(path, 'r')
  try {
    const buf = Buffer.alloc(HEAD_BYTES)
    const { bytesRead } = await fh.read(buf, 0, HEAD_BYTES, 0)
    return buf.subarray(0, bytesRead)
  } finally {
    await fh.close()
  }
}

export function createGalleryStore(dir) {
  const imagesDir = join(dir, 'images')
  const indexPath = join(dir, 'gallery.json')
  let items = []
  let loaded = false

  // 写盘串行化（口径同模型中心 engines.js）：并发 add/remove 同写一个 tmp 会交错。
  let saveChain = Promise.resolve()
  const save = () => {
    const run = async () => {
      await mkdir(dir, { recursive: true })
      const payload = JSON.stringify({ version: 1, items }, null, 1)
      const tmp = `${indexPath}.${process.pid}.tmp`
      await writeFile(tmp, payload, 'utf8')
      await rename(tmp, indexPath)
    }
    const next = saveChain.then(run, run)
    saveChain = next.catch(() => {})
    return next
  }

  // rescan 把盘上未登记的图片收编回索引（索引丢失/损坏/写盘失败后重建）。
  // 收编行没有生成参数（prompt 等为空、recovered=true），图片本体不丢。
  const rescan = async () => {
    let names
    try {
      names = await readdir(imagesDir)
    } catch {
      return 0
    }
    const known = new Set(items.map((x) => x.file))
    const adopted = []
    for (const name of names) {
      const m = IMAGE_NAME_RE.exec(name)
      if (!m || known.has(`images/${name}`)) continue
      try {
        const path = join(imagesDir, name)
        const [st, head] = [await stat(path), await readHead(path)]
        if (!st.isFile() || st.size < 64) continue
        const real = sniffImageSize(head)
        adopted.push({
          id: m[1], file: `images/${name}`, mime: MIME_OF[m[2]], bytes: st.size,
          prompt: '', negative: '', engine: '', model: '', size: real ? `${real.width}x${real.height}` : '',
          createdAt: st.mtime.toISOString(), ms: 0, recovered: true,
        })
      } catch { /* 单个文件读不了不影响其余 */ }
    }
    if (!adopted.length) return 0
    adopted.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) // 新→旧，与 add 的头部插入同序
    items = [...adopted, ...items]
    await save()
    return adopted.length
  }

  // backfillSizes 给索引里没记真实宽高的条目补 size：「size 落真实宽高」之前登记的
  // 条目（图生图、不带请求画幅的引擎）size 是空的，面板缩略卡只能排成方框裁切显示。
  // 只读文件头，读不出/文件缺失的保持原样；有补记才写一次盘。
  const backfillSizes = async () => {
    let filled = 0
    for (const it of items) {
      if (/^\d+x\d+$/i.test(String(it.size || ''))) continue
      const rel = String(it.file || '').replace(/\\/g, '/')
      if (!IMAGE_FILE_RE.test(rel)) continue
      try {
        const real = sniffImageSize(await readHead(join(imagesDir, rel.slice('images/'.length))))
        if (real && real.width > 0 && real.height > 0) {
          // 老条目靠 size='img2img' 记图生图模式（面板「复用参数」靠它认）；换成真实宽高后把模式挪进 params
          if (it.size === 'img2img' && !(it.params && typeof it.params === 'object')) it.params = { mode: 'img2img' }
          it.size = `${real.width}x${real.height}`
          filled += 1
        }
      } catch { /* 文件缺失/读不了：保持原样 */ }
    }
    if (filled) await save()
    return filled
  }

  const load = async () => {
    if (loaded) return
    loaded = true
    let raw = null
    try {
      raw = await readFile(indexPath, 'utf8')
    } catch { /* 无索引：直接按盘上图片重建 */ }
    if (raw !== null) {
      try {
        const doc = JSON.parse(raw)
        if (Array.isArray(doc.items)) {
          items = doc.items.filter((it) => it && typeof it.id === 'string' && typeof it.file === 'string')
        }
      } catch {
        // 坏索引改名留底，不当「不存在」——否则下一次保存就盖掉它。
        const keep = `${indexPath}.corrupt-${Date.now()}`
        try {
          await rename(indexPath, keep)
          console.warn(`[gaea-dream] gallery.json 解析失败，已改名留底：${keep}`)
        } catch { /* 留底失败也只能按图片重建 */ }
      }
    }
    const n = await rescan()
    if (n > 0) console.warn(`[gaea-dream] 图库索引补登 ${n} 张未登记图片`)
    const filled = await backfillSizes()
    if (filled > 0) console.warn(`[gaea-dream] 图库索引补记 ${filled} 张的真实宽高`)
  }

  const viewOf = (it) => ({
    id: it.id, prompt: it.prompt || '', negative: it.negative || '',
    engine: it.engine || '', model: it.model || '', size: it.size || '',
    file: it.file, mime: it.mime || 'image/png', bytes: it.bytes || 0,
    createdAt: it.createdAt || '', ms: it.ms || 0,
    params: it.params && typeof it.params === 'object' ? it.params : null,
    recovered: !!it.recovered,
  })

  return {
    load,
    list({ offset = 0, limit = 60 } = {}) {
      const start = Math.max(0, Number(offset) || 0)
      const cap = Math.min(200, Math.max(1, Number(limit) || 60))
      return { total: items.length, items: items.slice(start, start + cap).map(viewOf) }
    },
    get(id) {
      const it = items.find((x) => x.id === id)
      return it ? { ...viewOf(it) } : null
    },
    pathOf(it) {
      // file 是索引里的相对名（images/<id>.<ext>）；越界防护圈定在存储目录内。
      const rel = String(it.file || '').replace(/\\/g, '/')
      if (!IMAGE_FILE_RE.test(rel)) return null
      return join(imagesDir, rel.slice('images/'.length))
    },
    // add 落盘单图并登记索引（新→旧头部插入）。params 是生成参数（mode/steps/
    // seed/loras/denoise/请求画幅），供面板「复用参数」还原；size 落真实宽高。
    // 返回登记后的条目视图。
    async add({ buffer, prompt, negative, engine, model, size, ms, params }) {
      const { ext, mime } = sniffImageType(buffer)
      const d = new Date()
      const p = (n) => String(n).padStart(2, '0')
      const id = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${Math.random().toString(36).slice(2, 8)}`
      const file = `images/${id}.${ext}`
      await mkdir(imagesDir, { recursive: true })
      await writeFile(join(imagesDir, `${id}.${ext}`), buffer)
      const item = {
        id, file, mime,
        prompt: String(prompt || ''), negative: String(negative || ''),
        engine: String(engine || ''), model: String(model || ''), size: sizeText(buffer, size),
        bytes: buffer.length,
        createdAt: d.toISOString(),
        ms: Number(ms) || 0,
        ...(params && typeof params === 'object' ? { params } : {}),
      }
      items.unshift(item)
      await save()
      return viewOf(item)
    },
    // remove 删索引+删文件；文件缺失不阻塞索引摘除（盘上清理过的残留行）。
    async remove(id) {
      const i = items.findIndex((x) => x.id === id)
      if (i < 0) throw new Error(`图库条目 ${id} 不存在`)
      const [it] = items.splice(i, 1)
      const path = this.pathOf(it)
      if (path) {
        try {
          await unlink(path)
        } catch { /* 文件已不在：照常摘索引 */ }
      }
      await save()
      return true
    },
  }
}

// galleryDir 默认存储根：$DSH_HOME/storages/gaea-dream。
export function galleryDir() {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) return null
  return join(home, 'storages', 'gaea-dream')
}

// ── 旁车索引（videos.json / speech.json）的读写工序 ──
// 这两份索引没有图库那套「按盘重建」：索引丢了，文件本体还在但元数据永久找不回。
//   读：不存在回空表；损坏（解析失败 / items 不是数组）改名留底（.corrupt-<戳>）后
//       回空表——不当「不存在」静默盖掉（同 gallery.json 口径）。
//   写：读-改-写整段进同一路径的串行链 + 唯一 tmp + 原子 rename。并发调用各写各的
//       tmp、后写者在前写者落盘后的基础上改——不撞同名 tmp，也不丢更新。
const sideIndexChains = new Map()

export async function readSideIndex(indexPath) {
  let raw = null
  try {
    raw = await readFile(indexPath, 'utf8')
  } catch {
    return []
  }
  try {
    const doc = JSON.parse(raw)
    if (doc && Array.isArray(doc.items)) return doc.items
  } catch { /* 落到下面留底 */ }
  const keep = `${indexPath}.corrupt-${Date.now()}`
  try {
    await rename(indexPath, keep)
    console.warn(`[gaea-dream] ${basename(indexPath)} 解析失败，已改名留底：${keep}`)
  } catch { /* 留底失败也只能按空表走 */ }
  return []
}

// writeSideIndex mutate(items) 回写后的整表；返回的 promise 在落盘完成后结算。
export function writeSideIndex(indexPath, mutate) {
  const previous = sideIndexChains.get(indexPath) || Promise.resolve()
  const run = async () => {
    const items = await mutate(await readSideIndex(indexPath))
    await mkdir(dirname(indexPath), { recursive: true })
    const tmp = `${indexPath}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`
    await writeFile(tmp, JSON.stringify({ version: 1, items }, null, 2), 'utf8')
    await rename(tmp, indexPath)
  }
  const next = previous.then(run, run)
  sideIndexChains.set(indexPath, next.catch(() => {}))
  return next
}
