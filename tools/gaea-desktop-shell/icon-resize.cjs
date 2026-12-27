// Electron 小工具：把一张 PNG 缩成多档尺寸，每档落两份——<尺寸>.png 与 <尺寸>.rgba（原始 BGRA，行自上而下）。
// 给 scripts/make-gaea-ico.mjs 拼多尺寸 ICO 用（仓库里没有图像库，借用 Electron 自带的 Chromium 重采样）。
//
//   <electron.exe> tools/gaea-desktop-shell/icon-resize.cjs <输入 png> <输出目录> <尺寸,逗号分隔>
const { app, nativeImage } = require('electron')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const [input, outDir, sizeList] = process.argv.slice(2)
if (!input || !outDir || !sizeList) {
  console.error('usage: electron icon-resize.cjs <input png> <out dir> <sizes>')
  process.exit(2)
}

app.disableHardwareAcceleration()
app.whenReady().then(() => {
  try {
    const image = nativeImage.createFromPath(input)
    if (image.isEmpty()) throw new Error('cannot read image: ' + input)
    mkdirSync(outDir, { recursive: true })
    for (const size of sizeList.split(',').map(Number)) {
      // 逐级对半缩到目标的两倍以内再收尾：512 一步缩到 16 会糊，分级缩边缘更干净
      let current = image
      while (Math.min(current.getSize().width, current.getSize().height) > size * 2) {
        const { width, height } = current.getSize()
        const floor = size * 2
        current = current.resize({ width: Math.max(floor, Math.round(width / 2)), height: Math.max(floor, Math.round(height / 2)), quality: 'best' })
      }
      const final = current.resize({ width: size, height: size, quality: 'best' })
      writeFileSync(join(outDir, `${size}.png`), final.toPNG())
      writeFileSync(join(outDir, `${size}.rgba`), final.toBitmap())
    }
    app.exit(0)
  } catch (error) {
    console.error((error && error.stack) || error)
    app.exit(1)
  }
})
