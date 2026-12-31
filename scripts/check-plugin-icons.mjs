// 插件图标守门（2026-12-31 用户令「给自建的每个插件增加图标，不要现在这种全一个样」）：
// 每件入库插件必须声明 package.json `icon` 字段（宿主 dsh-app-boot package-meta.ts 的官方通道：
// 相对路径 → 读文件 → base64 data URI 下发；未声明 = 插件页落到全一个样的默认件）。
// 校验照宿主自己的规则：相对路径且留在包目录内、扩展名 SVG/PNG/JPEG/WebP、≤256KiB、文件在盘。
// 自测覆盖七种负向 + 一种正向（夹具写在 os.tmpdir 一次性目录，不碰真目录——[[junction-sandbox-writes-hit-real-tree]]）。
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { mkdtempSync } from 'node:fs'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const MODES = new Set(['svg', 'png', 'jpg', 'jpeg', 'webp'])
const MAX_BYTES = 256 * 1024
const SKIP = new Set(['@goodjin2', 'dsh-logo-swap']) // 第三方 vendored / gitignore 本地件（与版本守门同口径）

function trackedPluginManifests() {
  const run = spawnSync('git', ['ls-files', 'plugins/*/package.json'], { cwd: root, encoding: 'utf8' })
  if (run.status !== 0) throw new Error('git ls-files failed: ' + run.stderr)
  return run.stdout.split('\n').filter(Boolean)
}

const fsIo = { existsSync, readFileSync, statSync }

/** 校验单个插件包的 icon 声明，返回问题列表（空数组 = 通过）。io 可注入供自测使用。 */
export function validateIcon(manifestPath, io = fsIo) {
  let manifest
  try {
    manifest = JSON.parse(io.readFileSync(manifestPath, 'utf8'))
  } catch (error) {
    return [`package.json 不可读：${String(error)}`]
  }
  const pkgDir = dirname(manifestPath)
  const icon = manifest.icon
  if (typeof icon !== 'string' || icon.trim() === '') {
    return ['package.json 缺 `icon` 字段（插件页会落到全一个样的默认件）']
  }
  if (/^[A-Za-z][A-Za-z\d+.-]*:/u.test(icon) || /^[A-Za-z]:[\\/]/u.test(icon) || icon.startsWith('\\')) {
    return ['icon 必须是相对文件路径（宿主禁止绝对路径与 URL）']
  }
  const file = resolve(pkgDir, icon)
  const local = file.slice(pkgDir.length + sep.length)
  if (local.startsWith('..')) return ['icon 必须留在包目录内']
  const ext = local.split('.').pop()?.toLowerCase() ?? ''
  if (!MODES.has(ext)) return [`icon 扩展名须是 ${[...MODES].join('/')}，现在是 .${ext}`]
  if (!io.existsSync(file)) return [`icon 文件不存在：${local}`]
  let size = 0
  try { size = io.statSync(file).size } catch (error) { return [`icon 文件不可读：${String(error)}`] }
  if (size > MAX_BYTES) return [`icon 超过宿主上限 256KiB（${size} 字节）`]
  return []
}

function report() {
  const manifests = trackedPluginManifests().filter((p) => !SKIP.has(p.split('/')[1]))
  const problems = []
  for (const rel of manifests) {
    for (const problem of validateIcon(resolve(root, rel))) problems.push(`${rel}: ${problem}`)
  }
  if (problems.length === 0) {
    console.log(`plugin icons OK（${manifests.length} 件入库插件全部声明 icon 且文件在盘）`)
    return 0
  }
  for (const problem of problems) console.log('问题：', problem)
  console.log(`共 ${problems.length} 处 / ${manifests.length} 件`)
  return 1
}

function selfTest() {
  const base = mkdtempSync(join(tmpdir(), 'gaea-icons-test-'))
  const cases = []
  const pkg = (name, files, manifest) => {
    const dir = join(base, name)
    mkdirSync(dir, { recursive: true })
    for (const [file, body] of Object.entries(files)) writeFileSync(join(dir, file), body)
    writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest))
    cases.push([name, join(dir, 'package.json')])
  }
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>'
  const BIG = 'x'.repeat(MAX_BYTES + 1)
  pkg('ok', { 'icon.svg': SVG }, { name: 'ok', icon: 'icon.svg' })
  pkg('missing-field', {}, { name: 'missing-field' })
  pkg('absolute-path', { 'icon.svg': SVG }, { name: 'absolute-path', icon: 'C:\\abs\\icon.svg' })
  pkg('url-icon', { 'icon.svg': SVG }, { name: 'url-icon', icon: 'https://example.com/i.svg' })
  pkg('traversal', { 'icon.svg': SVG }, { name: 'traversal', icon: '../out.svg' })
  pkg('bad-ext', { 'icon.gif': SVG }, { name: 'bad-ext', icon: 'icon.gif' })
  pkg('file-missing', {}, { name: 'file-missing', icon: 'icon.svg' })
  pkg('oversize', { 'icon.svg': BIG }, { name: 'oversize', icon: 'icon.svg' })

  const expect = new Map([
    ['ok', 0], ['missing-field', 1], ['absolute-path', 1], ['url-icon', 1],
    ['traversal', 1], ['bad-ext', 1], ['file-missing', 1], ['oversize', 1],
  ])
  let failed = 0
  for (const [name, manifestPath] of cases) {
    const problems = validateIcon(manifestPath)
    const want = expect.get(name)
    if (problems.length !== want) {
      console.log(`自测失败：${name} 期望 ${want} 条问题，实得 ${problems.length}：`, problems)
      failed++
    }
  }
  rmSync(base, { recursive: true, force: true })
  if (failed === 0) console.log(`plugin icons self-test OK（8 夹具：1 正向 + 7 负向全中）`)
  return failed === 0 ? 0 : 1
}

const mode = process.argv[2] ?? 'report'
if (mode === '--strict' || mode === 'report') process.exit(report())
else if (mode === '--self-test') process.exit(selfTest())
else { console.log('用法：check-plugin-icons.mjs [report|--strict|--self-test]'); process.exit(2) }
