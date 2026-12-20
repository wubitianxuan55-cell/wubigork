// gaea-dream 缩略图（2026-12-20，手机端流量）：图库条目在卡片 /「最近画面」里只显示
// 一两百像素宽，原来却直接下原图（单张 0.9–3.6MB 的 PNG），且资产流是 no-store——面板
// 每开一次整个列表重下一遍；走隧道时四张图约 27 秒。
//
// 做法：GET /api/gaea-dream?asset=<id>&w=<宽度> 要缩略图，用 sharp 按宽度缩、转 WebP
// （保透明通道，同画质比 JPEG 小），落 <图库>/thumbs/（images/ 之外，不进图库重建的
// 扫描范围）；第一次请求现生成，之后直接读盘。文件名带原图字节数——原图被同名的另一份
// 覆盖时不会拿旧缩略图。
//
// sharp 是上游依赖链带进来的库（@deepseek-ai/dsh → dsh-attachment-local），仓库根
// package.json 已显式声明同一版本；这里仍动态引入：哪天它不在了，缩略图整体退回原图
// （不报错、不挡面板）。
import { readFile, writeFile, rename, mkdir, readdir, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { galleryDir, sniffImageType } from './gallery.js'

// 允许的缩略图宽度（白名单：不让任意宽度把盘写满）
const THUMB_WIDTHS = new Set([320, 640, 1280])
// 这几种静态图才做缩略图（gif 动图缩了会丢帧；视频流不走这里）
const THUMBABLE = new Set(['image/png', 'image/jpeg', 'image/webp'])
// 同一张缩略图并发出现在多个 <img> 里时只生成一次
const inflight = new Map()

// 请求里的 w 合法就回宽度，否则 0（= 要原图）
export function thumbWidthOf(params) {
  const width = Number(params.get('w'))
  return THUMB_WIDTHS.has(width) ? width : 0
}

const thumbsDir = () => (galleryDir() ? join(galleryDir(), 'thumbs') : null)

async function loadSharp() {
  try {
    return (await import('sharp')).default
  } catch {
    return null
  }
}

async function build(target, sourcePath, width) {
  const sharp = await loadSharp()
  if (!sharp) return null
  try {
    const input = await readFile(sourcePath)
    // 类型按字节认，不取索引里的 mime；字节认不出图来的坏文件由 sharp 解码失败兜回 null
    if (!THUMBABLE.has(sniffImageType(input).mime)) return null
    const buffer = await sharp(input)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer()
    await mkdir(dirname(target), { recursive: true })
    const tmp = `${target}.${process.pid}.tmp`
    await writeFile(tmp, buffer)
    await rename(tmp, target)
    return buffer
  } catch {
    return null
  }
}

// 回一张缩略图的字节；做不出来（不是静态图 / sharp 不可用 / 原图坏了）回 null，调用方退回原图
export async function ensureThumbnail(store, item, sourcePath, sourceBytes, width) {
  const dir = thumbsDir()
  if (!dir || !THUMB_WIDTHS.has(width)) return null
  const target = join(dir, `${item.id}-${width}-${sourceBytes}.webp`)
  try {
    return await readFile(target)
  } catch {
    // 还没生成
  }
  let job = inflight.get(target)
  if (!job) {
    job = build(target, sourcePath, width).finally(() => inflight.delete(target))
    inflight.set(target, job)
  }
  return job
}

// 条目删除时把它的缩略图一并清掉（尽力而为：清不掉只占几十 KB，不挡删除）
export async function removeThumbs(id) {
  const dir = thumbsDir()
  if (!dir) return 0
  let names
  try {
    names = await readdir(dir)
  } catch {
    return 0
  }
  let removed = 0
  for (const name of names) {
    if (name.startsWith(`${id}-`)) {
      try {
        await unlink(join(dir, name))
        removed += 1
      } catch { /* 已不在 */ }
    }
  }
  return removed
}
