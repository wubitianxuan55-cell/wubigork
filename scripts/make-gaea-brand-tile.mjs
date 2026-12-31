// make-gaea-brand-tile.mjs — 给 Gaea 玻璃 G 加底色瓦片并放大主体（2026-12-31 用户令
// 「给gaea的logo加底色，感觉现在的logo有点小，特别是任务栏上的logo」）。
//
//   node scripts/make-gaea-brand-tile.mjs [--source <2048 png>]
//
// 产物（覆盖写）：
//   plugins/gaea-desktop/assets/gaea-icon-512.png / -256 / -192   exe 图标链与 PWA manifest 的底图
//   work/brand/mark-256.png                                        gaea-desktop build.mjs 烘 mark.ts 用
// 之后跑 node scripts/make-gaea-ico.mjs 重出 runtime/gaea.ico（多尺寸 ICO）。
//
// 合成在像素层做（Electron nativeImage 只管解码 / 重采样 / 编码，仓库没有图像库）：
//   底 = 512×512 暖纸渐变瓦片（对角线性渐变 + 中央微光 + 顶缘高光），圆角半径 100（19.5%）；
//   主 = V4 玻璃 G（透明底 2048）重采样到 G 高约 84% 版心，按不透明包围盒居中，预乘 alpha 直叠。
// 预乘空间合成（源与底都预乘）：out = src + dst·(1−a_src)，无除零、无光晕发暗。
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const argSource = process.argv.includes('--source') ? process.argv[process.argv.indexOf('--source') + 1] : null
const SOURCE = argSource || 'C:/AI/wubigrok/build/brand/gaea-mark-2048.png'
const SIZE = 512
const RADIUS = 100 // 圆角半径（Windows 11 Fluent 应用图标约 18–22%）
const G_HEIGHT_RATIO = 0.84 // G 包围盒高占瓦片比例（此前 0.66 显小）

// ---- Electron 运行时（借 tools/gaea-desktop-shell 的，跟 make-gaea-ico 同款） ----
const electronExe = join(root, 'tools', 'gaea-desktop-shell', 'node_modules', 'electron', 'dist', 'electron.exe')
if (!existsSync(electronExe)) {
  console.error('缺 Electron 运行时：tools/gaea-desktop-shell/node_modules/electron 不在（先装壳依赖）')
  process.exit(2)
}

const worker = `
const { app, nativeImage } = require('electron')
app.disableHardwareAcceleration()
app.whenReady().then(() => {
  const src = nativeImage.createFromPath(${JSON.stringify(SOURCE)})
  if (src.isEmpty()) { console.error('SOURCE-FAIL'); app.exit(3) }
  const { width: sw, height: sh } = src.getSize()

  // 1) 源图不透明包围盒（预乘 BGRA）
  const sb = src.toBitmap()
  let minX = sw, minY = sh, maxX = -1, maxY = -1
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    if (sb[(y * sw + x) * 4 + 3] < 8) continue
    if (x < minX) minX = x; if (x > maxX) maxX = x
    if (y < minY) minY = y; if (y > maxY) maxY = y
  }
  const gw = maxX - minX + 1, gh = maxY - minY + 1
  if (maxX < 0) { console.error('SOURCE-EMPTY'); app.exit(3) }

  // 2) 重采样到 G 高 = 84% 瓦片
  const target = Math.round(${SIZE} * ${G_HEIGHT_RATIO} * sh / gh)
  const img = src.resize({ width: target, height: target, quality: 'best' })
  const iw = target
  const ib = img.toBitmap()
  const k = iw / sw
  const cx = ((minX + maxX + 1) / 2) * k   // G 包围盒中心在缩放图上的位置
  const cy = ((minY + maxY + 1) / 2) * k
  const ox = Math.round(${SIZE} / 2 - cx)  // 平移量：把 G 中心钉到瓦片中心
  const oy = Math.round(${SIZE} / 2 - cy)

  // 3) 瓦片 + 合成（预乘空间）
  const out = Buffer.alloc(${SIZE} * ${SIZE} * 4)
  const radius = ${RADIUS}, S = ${SIZE}
  const cTop = [0x78, 0x52, 0x1b]   // BGRA 顺序取 BGR：#1b5273 → B=0x73?（下循环按 RGB 定义换算）
  // 用 RGB 定义，写像素时倒序
  const rgbTop = [0xf6, 0xef, 0xe2]   // RGB #f6efe2（左上，暖纸）
  const rgbBot = [0xe7, 0xd9, 0xbd]   // RGB #e7d9bd（右下，深一档米色）
  const rgbGlow = [0xff, 0xfd, 0xf8]  // RGB #fffdf8（中央微暖光，弱）
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4
      // 圆角 SDF（标准式）：q = |p−c| − (half−r)；d = len(max(q,0)) + min(max(qx,qy),0) − r；1px 羽化
      const qx = Math.abs(x - (S - 1) / 2) - (S / 2 - radius)
      const qy = Math.abs(y - (S - 1) / 2) - (S / 2 - radius)
      const d = Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2) + Math.min(Math.max(qx, qy), 0) - radius
      let tileA = d <= -0.5 ? 255 : d >= 0.5 ? 0 : Math.round(255 * (0.5 - d))
      if (tileA === 0) { out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 0; continue }
      // 对角线性渐变 t = (x+y)/(2S)
      const t = (x + y) / (2 * S)
      let r = rgbTop[0] + (rgbBot[0] - rgbTop[0]) * t
      let g = rgbTop[1] + (rgbBot[1] - rgbTop[1]) * t
      let b = rgbTop[2] + (rgbBot[2] - rgbTop[2]) * t
      // 中央微光（椭圆衰减，抬亮 G 背后的中心区）
      const dx = (x - S / 2) / (S * 0.52), dy = (y - S / 2) / (S * 0.58)
      const fall = Math.max(0, 1 - (dx * dx + dy * dy) * 1.6)
      r += (rgbGlow[0] - r) * fall * 0.35
      g += (rgbGlow[1] - g) * fall * 0.55
      b += (rgbGlow[2] - b) * fall * 0.55
      // 顶缘高光（前 8% 高度线性淡出）
      const sheen = Math.max(0, 1 - y / (S * 0.08)) * 0.10
      r += (255 - r) * sheen; g += (255 - g) * sheen; b += (255 - b) * sheen
      let R = Math.min(255, Math.round(r)), G = Math.min(255, Math.round(g)), B = Math.min(255, Math.round(b))
      // 瓦片预乘（alpha=tileA）
      let pr = R * tileA / 255, pg = G * tileA / 255, pb = B * tileA / 255, pa = tileA
      // 叠玻璃 G（预乘直叠）：sx = x-ox, sy = y-oy
      const sx = x - ox, sy = y - oy
      if (sx >= 0 && sx < iw && sy >= 0 && sy < iw) {
        const so = (sy * iw + sx) * 4
        const sa = ib[so + 3]
        if (sa > 0) {
          // ib 是 BGRA：ib[so]=B、ib[so+1]=G、ib[so+2]=R
          pr = ib[so + 2] + pr * (255 - sa) / 255
          pg = ib[so + 1] + pg * (255 - sa) / 255
          pb = ib[so] + pb * (255 - sa) / 255
          pa = sa + pa * (255 - sa) / 255
        }
      }
      out[o] = Math.round(pb); out[o + 1] = Math.round(pg); out[o + 2] = Math.round(pr); out[o + 3] = Math.round(pa)
    }
  }
  const tiled = nativeImage.createFromBitmap(out, { width: ${SIZE}, height: ${SIZE} })
  const png = tiled.toPNG()
  console.log('TILED ' + png.length)
  require('node:fs').writeFileSync(${JSON.stringify(join(root, 'work', 'tmp-tile-512.png'))}, png)
  app.exit(0)
})
`
mkdirSync(join(root, 'work'), { recursive: true })
writeFileSync(join(root, 'work', 'tmp-tile-worker.cjs'), worker)

console.log('合成瓦片（Electron 像素层）…')
const run = spawnSync(electronExe, [join(root, 'work', 'tmp-tile-worker.cjs')], { cwd: root, encoding: 'utf8' })
if (run.status !== 0 || !run.stdout.includes('TILED')) {
  console.error('合成失败：', run.stdout, run.stderr)
  process.exit(1)
}

// 4) 变体：512 → 256（assets + mark.ts 源）→ 192
const resizer = join(root, 'tools', 'gaea-desktop-shell', 'icon-resize.cjs')
const tile = join(root, 'work', 'tmp-tile-512.png')
const assetsDir = join(root, 'plugins', 'gaea-desktop', 'assets')
const runResize = (outDir, sizes) => {
  const r = spawnSync(electronExe, [resizer, tile, outDir, sizes.join(',')], { cwd: root, encoding: 'utf8' })
  if (r.status !== 0) { console.error('缩放失败：', r.stdout, r.stderr); process.exit(1) }
}
runResize(assetsDir, [512, 256, 192])
runResize(join(root, 'work', 'brand'), [256])
const { copyFileSync, rmSync } = await import('node:fs')
// icon-resize 落的是 <尺寸>.png，回拷到资产名（覆盖＝本管线自己的产物换代）
copyFileSync(join(assetsDir, '512.png'), join(assetsDir, 'gaea-icon-512.png'))
copyFileSync(join(assetsDir, '256.png'), join(assetsDir, 'gaea-icon-256.png'))
copyFileSync(join(assetsDir, '192.png'), join(assetsDir, 'gaea-icon-192.png'))
copyFileSync(join(assetsDir, '256.png'), join(root, 'work', 'brand', 'mark-256.png'))
rmSync(join(assetsDir, '512.png'), { force: true })
rmSync(join(assetsDir, '256.png'), { force: true })
rmSync(join(assetsDir, '192.png'), { force: true })
rmSync(join(root, 'work', 'tmp-tile-worker.cjs'), { force: true })
console.log('产物：assets/gaea-icon-{512,256,192}.png + work/brand/mark-256.png（玻璃 G 放大到高 84%、暖纸瓦片底）')
