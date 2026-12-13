// make-gaea-ico.mjs — 从 brand-gaea 插件提取内嵌品牌 PNG，包成单图标 ICO 写
// runtime/gaea.ico（桌面快捷方式的图标源；runtime 不入库，脚本可重生成）。
//
// ICO 容器用 PNG-in-ICO 形态（Vista+ 支持）：6 字节 ICONDIR + 16 字节
// ICONDIRENTRY + 原样 PNG 字节；宽高取自 PNG IHDR（>255 记 0，即 256 惯例）。
// 用法：node scripts/make-gaea-ico.mjs [输出路径，缺省 runtime/gaea.ico]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const outArg = process.argv[2]
const outPath = outArg ? join(root, outArg) : join(root, 'runtime', 'gaea.ico')

const clientJs = readFileSync(join(root, 'home/profiles/web/node_modules/gaea-desktop/lib/client.js'), 'utf8')
const match = clientJs.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/)
if (!match) {
  console.error('brand-gaea client.js 里没找到内嵌 PNG（data:image/png;base64,）')
  process.exit(1)
}
const png = Buffer.from(match[1], 'base64')
if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) {
  console.error('解码结果不是 PNG')
  process.exit(1)
}
const width = png.readUInt32BE(16)
const height = png.readUInt32BE(20)
if (width !== height) console.warn(`注意：logo 非正方形 ${width}x${height}，按原样嵌入`)

// PNG-in-ICO 的目录项宽高用 0 表示 256；非零直接写实际值（字节上限 255）。
const dim = (n) => (n >= 255 ? 0 : n)
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0) // reserved
header.writeUInt16LE(1, 2) // type: icon
header.writeUInt16LE(1, 4) // count
const entry = Buffer.alloc(16)
entry.writeUInt8(dim(width), 0)
entry.writeUInt8(dim(height), 1)
entry.writeUInt8(0, 2) // palette
entry.writeUInt8(0, 3) // reserved
entry.writeUInt16LE(1, 4) // planes
entry.writeUInt16LE(32, 6) // bit count
entry.writeUInt32LE(png.length, 8) // bytes in resource
entry.writeUInt32LE(22, 12) // offset = 6 + 16

mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, Buffer.concat([header, entry, png]))
// 同源 PNG 一并落盘（dsh-pwa-icon 的 manifest 图标要 image/png，不吃 ICO）。
const pngPath = join(dirname(outPath), 'gaea-icon.png')
writeFileSync(pngPath, png)
console.log(`${outPath} written (${width}x${height} png, ${png.length} bytes); ${pngPath}`)
