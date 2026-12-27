// make-gaea-ico.mjs — 生成 Gaea 的应用图标：多尺寸 ICO（runtime/gaea.ico）+ 256 PNG（runtime/gaea-icon.png）。
// runtime 不入库，脚本可重生成。消费方：桌面快捷方式与桌面壳（build.mjs 拷进 resources）、
// dsh-pwa-icon 的 manifest 图标（要 image/png，不吃 ICO）。
//
//   node scripts/make-gaea-ico.mjs [输出路径，缺省 runtime/gaea.ico]
//   node scripts/make-gaea-ico.mjs --self-test     多尺寸 ICO 的拼装与回读自检（不需要 Electron）
//
// 底图 = plugins/gaea-desktop/assets/gaea-icon-512.png（玻璃质感 G，透明底）。缩放借用 Electron 的
// nativeImage（Chromium 的重采样，逐级对半缩，小尺寸更锐；仓库里没有图像库）——需要
// tools/gaea-desktop-shell 下的 Electron 运行时在位，不在就先调它自己的 install.js 补下。
// ICO 里的档位（Windows 资源管理器 / 任务栏 / 标题栏各取所需）：
//   16 / 20 / 24 / 32 / 40 / 48  未压缩的 32 位 DIB——所有 Windows 版本都认；
//   64 / 128 / 256              PNG——体积小，Vista 以后都认。
// 2026-12-27 之前是单档 256 的 PNG-in-ICO，小尺寸全靠系统硬缩，任务栏与列表视图里发虚。
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = join(root, 'plugins', 'gaea-desktop', 'assets', 'gaea-icon-512.png')
const SHELL_DIR = join(root, 'tools', 'gaea-desktop-shell')
const DIB_SIZES = [16, 20, 24, 32, 40, 48]
const PNG_SIZES = [64, 128, 256]
const SIZES = [...DIB_SIZES, ...PNG_SIZES]

// ---- ICO 拼装（纯函数） ----------------------------------------------------------------

// 一档 32 位 DIB：BITMAPINFOHEADER + 自下而上的 BGRA 行 + 全 0 的 AND 掩码（透明由 alpha 说话）。
// Skia 的位图是预乘 alpha，ICO 的 DIB 要直通 alpha——半透明边缘不还原的话会发暗。
function dibEntry(size, bgraTopDown) {
  const rowBytes = size * 4
  const expected = rowBytes * size
  if (bgraTopDown.length !== expected) throw new Error(`bitmap for ${size} is ${bgraTopDown.length} bytes, expected ${expected}`)
  let premultiplied = false
  for (let i = 0; i < expected; i += 4) {
    // 直通 alpha 的亮边缘总有「通道 > alpha」的像素；预乘数据里通道恒 ≤ alpha
    if (bgraTopDown[i] > bgraTopDown[i + 3] || bgraTopDown[i + 1] > bgraTopDown[i + 3] || bgraTopDown[i + 2] > bgraTopDown[i + 3]) { premultiplied = false; break }
    premultiplied = true
  }
  const xor = Buffer.alloc(expected)
  for (let y = 0; y < size; y += 1) {
    const src = y * rowBytes
    const dst = (size - 1 - y) * rowBytes
    for (let x = 0; x < rowBytes; x += 4) {
      const a = bgraTopDown[src + x + 3]
      if (!premultiplied || a === 0 || a === 255) {
        bgraTopDown.copy(xor, dst + x, src + x, src + x + 4)
        continue
      }
      for (let c = 0; c < 3; c += 1) xor[dst + x + c] = Math.min(255, Math.round((bgraTopDown[src + x + c] * 255) / a))
      xor[dst + x + 3] = a
    }
  }
  const header = Buffer.alloc(40)
  header.writeUInt32LE(40, 0)
  header.writeInt32LE(size, 4)
  header.writeInt32LE(size * 2, 8)
  header.writeUInt16LE(1, 12)
  header.writeUInt16LE(32, 14)
  header.writeUInt32LE(expected, 20)
  const mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size)
  return { data: Buffer.concat([header, xor, mask]), premultiplied }
}

// entries: [{ size, data }]，data = 该档的 DIB 或 PNG 字节
export function buildIco(entries) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(entries.length, 4)
  let offset = 6 + entries.length * 16
  const directory = Buffer.alloc(entries.length * 16)
  entries.forEach((entry, index) => {
    const at = index * 16
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, at)
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, at + 1)
    directory.writeUInt8(0, at + 2)
    directory.writeUInt8(0, at + 3)
    directory.writeUInt16LE(1, at + 4)
    directory.writeUInt16LE(32, at + 6)
    directory.writeUInt32LE(entry.data.length, at + 8)
    directory.writeUInt32LE(offset, at + 12)
    offset += entry.data.length
  })
  return Buffer.concat([header, directory, ...entries.map((entry) => entry.data)])
}

export function parseIco(buffer) {
  if (buffer.length < 6 || buffer.readUInt16LE(2) !== 1) throw new Error('not an ICO')
  const count = buffer.readUInt16LE(4)
  return Array.from({ length: count }, (_, index) => {
    const at = 6 + index * 16
    const length = buffer.readUInt32LE(at + 8)
    const offset = buffer.readUInt32LE(at + 12)
    return { size: buffer.readUInt8(at) || 256, bits: buffer.readUInt16LE(at + 6), length, offset, data: buffer.subarray(offset, offset + length) }
  })
}

function selfTest() {
  const size = 4
  // 4×4：左上角一个半透明的亮像素（预乘形态：alpha 128、通道 64），其余全透明
  const topDown = Buffer.alloc(size * size * 4)
  topDown[0] = 64; topDown[1] = 64; topDown[2] = 64; topDown[3] = 128
  const { data: dib } = dibEntry(size, topDown)
  const xorAt = 40 + (size - 1) * size * 4
  const round = (n) => Math.min(255, Math.round(n))
  const checks = [
    ['DIB 头高是两倍（XOR + AND）', dib.readInt32LE(8) === size * 2],
    ['行序自下而上：原图首行落在 XOR 数据的最后一行', dib[xorAt + 3] === 128],
    ['预乘 alpha 还原成直通（64 / 128 → 127）', dib[xorAt] === round((64 * 255) / 128)],
    ['AND 掩码全 0', dib.subarray(dib.length - Math.ceil(size / 32) * 4 * size).every((byte) => byte === 0)],
  ]
  const png = Buffer.from('89504e470d0a1a0a', 'hex')
  const ico = buildIco([{ size, data: dib }, { size: 256, data: png }])
  const parsed = parseIco(ico)
  checks.push(
    ['目录项数与档位尺寸', parsed.length === 2 && parsed[0].size === 4 && parsed[1].size === 256],
    ['偏移首尾相接', parsed[0].offset === 6 + 32 && parsed[1].offset === 6 + 32 + dib.length && parsed[1].offset + parsed[1].length === ico.length],
    ['回读字节一致', parsed[0].data.equals(dib) && parsed[1].data.equals(png)],
  )
  const bad = checks.filter(([, ok]) => !ok)
  for (const [name, ok] of checks) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  console.log(bad.length ? `make-gaea-ico self-test FAILED（${bad.length}）` : 'make-gaea-ico self-test OK')
  process.exit(bad.length ? 1 : 0)
}

if (process.argv.includes('--self-test')) selfTest()

// ---- 生成 --------------------------------------------------------------------------------

const outArg = process.argv.slice(2).find((arg) => !arg.startsWith('--'))
const outPath = outArg ? join(root, outArg) : join(root, 'runtime', 'gaea.ico')
const workDir = join(root, 'work', 'desktop-shell-test', `icon-${process.pid}`)

const electronExe = join(SHELL_DIR, 'node_modules', 'electron', 'dist', 'electron.exe')
if (!existsSync(electronExe)) {
  const installed = spawnSync(process.execPath, [join(SHELL_DIR, 'node_modules', 'electron', 'install.js')], { stdio: 'inherit' })
  if (installed.status !== 0 || !existsSync(electronExe)) throw new Error('Electron 运行时没装上：先在 tools/gaea-desktop-shell 跑一次 npm install')
}
rmSync(workDir, { recursive: true, force: true })
const resized = spawnSync(electronExe, [join(SHELL_DIR, 'icon-resize.cjs'), SOURCE, workDir, SIZES.join(',')], { stdio: 'inherit' })
if (resized.status !== 0) throw new Error('缩放失败')

const entries = []
for (const size of SIZES) {
  const data = size <= 48 ? dibEntry(size, readFileSync(join(workDir, `${size}.rgba`))).data : readFileSync(join(workDir, `${size}.png`))
  entries.push({ size, data })
}
const ico = buildIco(entries)
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, ico)
writeFileSync(join(dirname(outPath), 'gaea-icon.png'), readFileSync(join(workDir, '256.png')))
rmSync(workDir, { recursive: true, force: true })
console.log(`${outPath} written (${SIZES.join(' / ')} · ${ico.length} bytes); ${join(dirname(outPath), 'gaea-icon.png')}`)
