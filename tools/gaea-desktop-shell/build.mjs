// 出包：把 Electron 运行时 + 壳源码 + 品牌 ico/png 组成绿色目录 runtime\desktop-shell\（不入库）。
//
//   node tools/gaea-desktop-shell/build.mjs
//
// 前置（一次性）：在本目录 npm install（Electron 二进制走 .npmrc 里的 npmmirror）。
// 产物：runtime\desktop-shell\Gaea.exe（electron.exe 改名，再用 rcedit 换上 Gaea 的图标与版本信息——
//       文件属性里不再是 Electron；代价是 Electron 原厂的代码签名随之作废，本机自建件本来也不签名）、
//       resources\app\（壳源码 + package.json）、resources\gaea.ico / gaea-icon.png、version.json。
// 壳在运行时重建：被占用的文件按旁车同款纪律改名 <名>~（Windows 允许改名运行中的映像），
// 下次构建自动清掉——不停别人的进程。

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { rcedit } from 'rcedit'

const toolDir = dirname(fileURLToPath(import.meta.url))
const root = join(toolDir, '..', '..')
const electronDist = join(toolDir, 'node_modules', 'electron', 'dist')
const outDir = join(root, 'runtime', 'desktop-shell')
const staging = join(root, 'runtime', 'desktop-shell.staging')
const pkg = JSON.parse(readFileSync(join(toolDir, 'package.json'), 'utf8'))
const SOURCE_FILES = [
  'src/main.js', 'src/preload.cjs', 'src/config.js', 'src/url-policy.js', 'src/logger.js', 'src/host-ensure.js',
  'src/host-watch.js',
  'src/notify.js', 'src/window-state.js', 'src/settings.js', 'src/connecting.html',
  'src/boards.js', 'src/shortcuts.js', 'src/stale.js', 'src/find.js', 'src/caption.js',
]

function dirSize(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    total += entry.isDirectory() ? dirSize(full) : statSync(full).size
  }
  return total
}

// 删掉旧目录：能删的删，被运行中的壳占着的文件改名让路（下次构建再清）。
// 上次让路留下的 <名>~：还占着就原样留着——再改名会叠成 ~~，而且照样删不掉。
function sweep(dir, renames) {
  if (!existsSync(dir)) return
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      sweep(full, renames)
      try { rmSync(full, { recursive: true, force: true }) } catch { /* 还有占用的子项 */ }
    } else if (entry.name.endsWith('~')) {
      try { unlinkSync(full) } catch { /* 运行中的壳还占着 */ }
    } else {
      try {
        unlinkSync(full)
      } catch {
        try {
          renameSync(full, full + '~')
          renames.push(full)
        } catch { /* 既删不了也改不了名：原样留着 */ }
      }
    }
  }
}

// 1) 品牌 ico / png（gaea-desktop 内嵌 PNG 提取，可重生成）
if (!existsSync(join(root, 'runtime', 'gaea.ico')) || !existsSync(join(root, 'runtime', 'gaea-icon.png'))) {
  const made = spawnSync(process.execPath, [join(root, 'scripts', 'make-gaea-ico.mjs')], { cwd: root, stdio: 'inherit' })
  if (made.status !== 0) throw new Error('品牌 ico/png 生成失败：node scripts/make-gaea-ico.mjs')
}

// 2) Electron 运行时。electron 包不带 postinstall：二进制是它第一次被 require / 调用时按需下载的
//    （走 .npmrc 里的 npmmirror，@electron/get 有缓存）。所以 npm ci 之后 dist 可能还不存在——
//    这里先核，缺了就调它自己的 install.js（干净树验证走的就是这条路）。
const electronExe = join(electronDist, 'electron.exe')
if (!existsSync(electronExe)) {
  const installed = spawnSync(process.execPath, [join(toolDir, 'node_modules', 'electron', 'install.js')], { stdio: 'inherit' })
  if (installed.status !== 0 || !existsSync(electronExe)) {
    throw new Error(`Electron 运行时没装上：先在 ${toolDir} 跑一次 npm install（二进制走 .npmrc 的 npmmirror）`)
  }
}

rmSync(staging, { recursive: true, force: true })
mkdirSync(staging, { recursive: true })
cpSync(electronDist, staging, {
  recursive: true,
  // default_app 是 Electron 自己的欢迎页（没有 app 时才用），壳有自己的 resources\app
  filter: (source) => !source.endsWith('default_app.asar'),
})
renameSync(join(staging, 'electron.exe'), join(staging, 'Gaea.exe'))

// 3) 壳源码 → resources\app
const appDir = join(staging, 'resources', 'app')
mkdirSync(join(appDir, 'src'), { recursive: true })
for (const file of SOURCE_FILES) {
  const target = join(appDir, file)
  mkdirSync(dirname(target), { recursive: true })
  cpSync(join(toolDir, file), target)
}
const appManifest = {
  name: pkg.name,
  productName: 'Gaea',
  version: pkg.version,
  private: true,
  type: 'module',
  main: 'src/main.js',
  description: pkg.description,
}
writeFileSync(join(appDir, 'package.json'), JSON.stringify(appManifest, null, 2) + '\n')

// 4) 品牌 ico / png
const iconIco = join(root, 'runtime', 'gaea.ico')
const iconPng = join(root, 'runtime', 'gaea-icon.png')
cpSync(iconIco, join(staging, 'resources', 'gaea.ico'))
cpSync(iconPng, join(staging, 'resources', 'gaea-icon.png'))

// 4b) exe 自己的图标与版本信息（资源管理器里的文件图标、属性页、开始菜单搜索结果看的都是它）。
//     LegalCopyright 不动：留着 Electron 原厂的版权与随包的 LICENSE，MIT 的署名要求照旧满足。
const exePath = join(staging, 'Gaea.exe')
await rcedit(exePath, {
  icon: iconIco,
  'file-version': `${pkg.version}.0`,
  'product-version': pkg.version,
  'version-string': {
    CompanyName: 'Gaea',
    FileDescription: 'Gaea 桌面端',
    ProductName: 'Gaea',
    InternalName: 'Gaea',
    OriginalFilename: 'Gaea.exe',
  },
})

// 5) 版本信息（壳版本检测与排障用）
const electronVersion = JSON.parse(readFileSync(join(toolDir, 'node_modules', 'electron', 'package.json'), 'utf8')).version
writeFileSync(join(staging, 'version.json'), JSON.stringify({
  name: 'gaea-desktop-shell',
  version: pkg.version,
  electron: electronVersion,
  builtAt: new Date().toISOString(),
}, null, 2) + '\n')

// 6) 换上：旧目录先清扫；整体改名不成（还有占用的子目录）就逐文件覆盖
const renames = []
sweep(outDir, renames)
try {
  renameSync(staging, outDir)
} catch {
  cpSync(staging, outDir, { recursive: true })
  rmSync(staging, { recursive: true, force: true })
}
for (const file of existsSync(outDir) ? readdirSync(outDir) : []) {
  if (!file.endsWith('~')) continue
  try { rmSync(join(outDir, file), { force: true }) } catch { /* 运行中的壳还占着：下次启动 / 构建再清 */ }
}

console.log(`desktop shell built: ${join(outDir, 'Gaea.exe')}`)
console.log(`  shell ${pkg.version} · electron ${electronVersion} · ${(dirSize(outDir) / 1048576).toFixed(0)} MB`)
if (renames.length > 0) console.log(`  壳在运行：${renames.length} 个占用文件已改名让路（下次构建清理）`)
