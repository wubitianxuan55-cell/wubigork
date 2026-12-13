// gallery.js — 绘梦图库存储（宿主内）：图片落盘 + gallery.json 索引。
//
//   $DSH_HOME/storages/gaea-dream/images/<id>.png|jpg|webp
//   $DSH_HOME/storages/gaea-dream/gallery.json
//
// 索引只存可变面（元数据），图片是事实源；索引坏了按空表重建（图片仍在盘，
// 下轮 rescan 可回收）。与模型中心 engines.json 同款原子写（tmp+rename）。
// 删除=文件+索引双删；导出/下载由面板直接消费 GET 资产路由（宿主流出字节）。
import { readFile, writeFile, rename, mkdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'

// sniffImageType 从字节头判型（引擎可能回 PNG/JPEG/WEBP，扩展名跟事实走）。
export function sniffImageType(buf) {
  const b = buf
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' }
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: 'webp', mime: 'image/webp' }
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { ext: 'gif', mime: 'image/gif' }
  return { ext: 'png', mime: 'image/png' } // 默认按 PNG（OpenAI 兼容链主流）
}

export function createGalleryStore(dir) {
  const imagesDir = join(dir, 'images')
  const indexPath = join(dir, 'gallery.json')
  let items = []
  let loaded = false

  const save = async () => {
    await mkdir(dir, { recursive: true })
    const payload = JSON.stringify({ version: 1, items }, null, 1)
    const tmp = indexPath + '.tmp'
    await writeFile(tmp, payload, 'utf8')
    await rename(tmp, indexPath)
  }

  const load = async () => {
    if (loaded) return
    loaded = true
    let raw
    try {
      raw = await readFile(indexPath, 'utf8')
    } catch {
      return
    }
    try {
      const doc = JSON.parse(raw)
      if (Array.isArray(doc.items)) {
        items = doc.items.filter((it) => it && typeof it.id === 'string' && typeof it.file === 'string')
      }
    } catch { /* 脏文件沿用空表 */ }
  }

  const viewOf = (it) => ({
    id: it.id, prompt: it.prompt || '', negative: it.negative || '',
    engine: it.engine || '', model: it.model || '', size: it.size || '',
    file: it.file, mime: it.mime || 'image/png', bytes: it.bytes || 0,
    createdAt: it.createdAt || '', ms: it.ms || 0,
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
      if (!/^images\/[A-Za-z0-9_-]+\.(png|jpg|webp|gif)$/.test(rel)) return null
      return join(imagesDir, rel.slice('images/'.length))
    },
    // add 落盘单图并登记索引（新→旧头部插入）。返回登记后的条目视图。
    async add({ buffer, prompt, negative, engine, model, size, ms }) {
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
        engine: String(engine || ''), model: String(model || ''), size: String(size || ''),
        bytes: buffer.length,
        createdAt: d.toISOString(),
        ms: Number(ms) || 0,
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
