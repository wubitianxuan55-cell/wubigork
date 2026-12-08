// dsh-bloom-theme 官方产物接入同步脚本（外观主题直挂批，2026-12-08）。
//
// gaea 外观主题直接运行上游发布的 npm 构建产物（不 vendor 源码、不自己编译，
// 同 dsh-better-sidebar 口径）：升级 = 换一份产物 + 跑本脚本 + 过门禁。
// 本脚本负责四件事：
//   1. 取包：npm pack 官方包（或 --tgz 指定已下载的 tarball），解到
//      C:\AI\re\dsh-bloom-theme\work\npm-<版本>\（取证数据一律在仓外）；
//   2. 入库：lib/client.js（自包含闭包，零懒块）拷到
//      frontend/public/vendor/dsh-bloom-theme/，附 LICENSE，逐文件记 SHA256；
//   3. 生成件：lib/palette.js（纯数据 ESM：15 套配色 + 国风名/印记/诗句标签）
//      原样转录成 frontend/src/gaea/bloomTheme/vendorPalette.ts——配色数据
//      跟上游走，gaea 只保留消费层派生（禁止手改生成件）；
//   4. 审计：产物 CSS 读取的 --dsw-* 令牌必须都在 gaea 的令牌桥
//      （bloomTheme/dswTokens.css + 既有两座桥）里声明，缺了就报错退出；
//      槽位/inject 依赖清单写进 vendor.meta.json 作宿主接线对账面。
//
// 用法：
//   node scripts/sync-dsh-bloom-theme.mjs                      # 同步 npm latest
//   node scripts/sync-dsh-bloom-theme.mjs --version 0.32.1     # 指定版本
//   node scripts/sync-dsh-bloom-theme.mjs --tgz <tarball路径>   # 用已下载的官方包
//   node scripts/sync-dsh-bloom-theme.mjs --check               # 只核对，不联网、不改文件
import { createHash } from 'node:crypto'
import { execFileSync, execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const argOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined)
const checkOnly = args.includes('--check')
const jsonOut = args.includes('--json')

const PKG = 'dsh-bloom-theme'
const UPSTREAM = 'webkubor/dsh-bloom-theme'
const CLONE = 'C:/AI/wubigrok/plugins/dsh-bloom-theme'
const DATA_ROOT = 'C:/AI/re/dsh-bloom-theme/work'
const VENDOR_DIR = path.join(repoRoot, 'frontend', 'public', 'vendor', PKG)
const META_FILE = path.join(repoRoot, 'frontend', 'src', 'gaea', 'bloomTheme', 'vendor.meta.json')
const PALETTE_GEN = path.join(repoRoot, 'frontend', 'src', 'gaea', 'bloomTheme', 'vendor', 'vendorPalette.ts')
/** gaea 的 --dsw-* 令牌桥（bloom 自带一座；既有两座也参与对账——令牌可能已在那里声明）。 */
const TOKEN_FILES = [
  path.join(repoRoot, 'frontend', 'src', 'gaea', 'bloomTheme', 'dswTokens.css'),
  path.join(repoRoot, 'frontend', 'src', 'gaea', 'contextui', 'dswTokens.css'),
  path.join(repoRoot, 'frontend', 'src', 'gaea', 'betterSidebar', 'dswTokens.css'),
]
/** gaea 带的产物：客户端半是自包含闭包（零懒块、locale 内联），只此一件。 */
const SHIPPED = ['client.js']

function fail(msg) {
  if (jsonOut) {
    console.log(JSON.stringify({ ok: false, error: msg }))
  } else {
    console.error(`sync-dsh-bloom-theme: ${msg}`)
  }
  process.exit(1)
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const read = (file) => fs.readFileSync(file, 'utf8')

/** 产物对宿主的依赖面：读的 --dsw-* 令牌、登记的槽位、可选注入的服务、存储键。 */
function extractContract(text) {
  const tokens = new Set()
  for (const m of text.matchAll(/--dsw-[a-z0-9]+(?:-[a-z0-9]+)*/g)) {
    // 模板里拼接的前缀（`--dsw-alias-${x}`）后面紧跟 "-$"，不是任何变量名，滤掉。
    if (/^-[^a-z0-9]/.test(text.slice(m.index + m[0].length))) continue
    tokens.add(m[0])
  }
  const slots = new Set()
  for (const m of text.matchAll(/slots\.inject\("([a-z.]+)"/g)) slots.add(m[1])
  const injectDeps = new Set()
  for (const m of text.matchAll(/inject\(\[([^\]]+)\]/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().replace(/^["']|["']$/g, '')
      if (name) injectDeps.add(name)
    }
  }
  const storageKeys = new Set()
  for (const m of text.matchAll(/(?:STORAGE[A-Z_]*|LEGACY[A-Z_]*)\s*=\s*"([^"]+)"/g)) storageKeys.add(m[1])
  return {
    tokens: [...tokens].sort(),
    slots: [...slots].sort(),
    injectDeps: [...injectDeps].sort(),
    storageKeys: [...storageKeys].sort(),
  }
}

function fileRecords(dir, names) {
  return names.map((name) => {
    const buf = fs.readFileSync(path.join(dir, name))
    return { name, bytes: buf.length, sha256: sha256(buf) }
  })
}

/** 从已入库的产物重算一份元数据（--check 与写盘共用同一口径）。 */
function buildMeta(version, commit, tarballSha256, dir, paletteText, extra) {
  const contract = extractContract(read(path.join(dir, 'client.js')))
  const variants = [...paletteText.matchAll(/^    ([a-z]+): \{$/gm)].map((m) => m[1])
  return {
    upstream: UPSTREAM,
    package: PKG,
    version,
    ...(commit === undefined ? {} : { commit }),
    syncedAt: extra.syncedAt ?? null,
    tarballSha256: tarballSha256 ?? null,
    files: fileRecords(dir, SHIPPED),
    palette: {
      /** vendorPalette.ts 的哈希——生成件必须与产物 palette 同源。 */
      sha256: sha256(Buffer.from(paletteText, 'utf8')),
      variants,
    },
    contract: {
      tokens: contract.tokens,
      slots: contract.slots,
      injectDeps: contract.injectDeps,
      storageKeys: contract.storageKeys,
    },
  }
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

// ── --check：只核对 ──
if (checkOnly) {
  if (!fs.existsSync(META_FILE)) fail(`元数据不存在：${META_FILE}（先跑一次同步）`)
  const meta = JSON.parse(read(META_FILE))
  if (!fs.existsSync(VENDOR_DIR)) fail(`产物目录不存在：${VENDOR_DIR}`)
  if (!fs.existsSync(PALETTE_GEN)) fail(`生成件不存在：${PALETTE_GEN}（先跑一次同步）`)
  const paletteText = read(PALETTE_GEN).replace(/^[\s\S]*?── 以下为上游原文 ──\n/, '')
  const fresh = buildMeta(meta.version, meta.commit, meta.tarballSha256, VENDOR_DIR, paletteText, { syncedAt: meta.syncedAt })
  const drift = []
  if (!sameJson(fresh.files, meta.files)) drift.push('产物文件哈希与 vendor.meta.json 不一致（产物被手改，或元数据没跟上）')
  if (!sameJson(fresh.palette, meta.palette)) drift.push('palette 生成件与产物不一致（生成件被手改或没跟上游同步）')
  for (const key of ['tokens', 'slots', 'injectDeps', 'storageKeys']) {
    if (!sameJson(fresh.contract[key], meta.contract[key])) drift.push(`contract.${key} 与产物不一致`)
  }
  const present = fs.readdirSync(VENDOR_DIR).filter((n) => n.endsWith('.js')).sort()
  if (!sameJson(present, [...SHIPPED].sort())) drift.push(`产物目录文件清单不符：${present.join(', ')}`)
  if (drift.length > 0) fail(`核对失败：\n  ${drift.join('\n  ')}`)
  const msg = `核对通过：${meta.version}，${SHIPPED.length} 个产物哈希一致，palette ${meta.palette.variants.length} 变体，${meta.contract.tokens.length} 个 --dsw-* 令牌`
  console.log(jsonOut ? JSON.stringify({ ok: true, version: meta.version, message: msg }) : msg)
  process.exit(0)
}

// Windows 下显式用系统自带的 bsdtar：Git 自带的 GNU tar 会把 C:/… 当成远程主机名。
const TAR = process.platform === 'win32'
  ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  : 'tar'

/** 解包到独立目录（每次整目录重解，杜绝旧版本残留）。 */
function extractTarball(tgz, extractDir) {
  fs.rmSync(extractDir, { recursive: true, force: true })
  fs.mkdirSync(extractDir, { recursive: true })
  try {
    execFileSync(TAR, ['-xzf', path.resolve(tgz), '-C', extractDir], { stdio: 'pipe' })
  } catch (error) {
    fail(`解包失败：${error.message}`)
  }
  const packDir = path.join(extractDir, 'package')
  const packJson = JSON.parse(read(path.join(packDir, 'package.json')))
  if (packJson.name !== PKG) fail(`包名不符：${packJson.name}`)
  return { packDir, packVersion: String(packJson.version) }
}

// ── 1. 定版本、取包 ──
let version = argOf('--version')
let tgz = argOf('--tgz')
if (tgz === undefined) {
  if (version === undefined && fs.existsSync(META_FILE)) {
    version = JSON.parse(read(META_FILE)).version
  }
  if (version === undefined || args.includes('--latest')) {
    try {
      version = String(JSON.parse(execSync(`npm view ${PKG} dist-tags.latest --json`, { encoding: 'utf8', shell: true })))
    } catch (error) {
      fail(`无法查询 npm latest（离线可用 --version / --tgz）：${error.message}`)
    }
  }
  version = String(version).replace(/^v/, '')
  fs.mkdirSync(path.join(DATA_ROOT, `npm-${version}`), { recursive: true })
  tgz = path.join(DATA_ROOT, `npm-${version}`, `${PKG}-${version}.tgz`)
  if (!fs.existsSync(tgz)) {
    try {
      execSync(`npm pack ${PKG}@${version} --pack-destination "${path.dirname(tgz)}"`, { encoding: 'utf8', shell: true, stdio: 'pipe' })
    } catch (error) {
      fail(`npm pack 失败：${error.message}`)
    }
  }
  if (!fs.existsSync(tgz)) fail(`npm pack 没有产出 tarball：${tgz}`)
}
const tarballSha256 = sha256(fs.readFileSync(tgz))
const dataDir = version !== undefined
  ? path.join(DATA_ROOT, `npm-${String(version).replace(/^v/, '')}`)
  : path.join(DATA_ROOT, `tgz-${tarballSha256.slice(0, 12)}`)
const { packDir, packVersion } = extractTarball(tgz, path.join(dataDir, 'extracted'))
if (version !== undefined && String(version).replace(/^v/, '') !== packVersion) {
  fail(`包版本不符：tarball 是 ${packVersion}，期望 ${version}`)
}
version = packVersion

// ── 2. 入库（整体替换）──
fs.rmSync(VENDOR_DIR, { recursive: true, force: true })
fs.mkdirSync(VENDOR_DIR, { recursive: true })
for (const name of SHIPPED) {
  const src = path.join(packDir, 'lib', name)
  if (!fs.existsSync(src)) fail(`官方包里没有 ${name}（上游产物结构变了，核对 SHIPPED 清单）`)
  fs.copyFileSync(src, path.join(VENDOR_DIR, name))
}
const licenseSrc = path.join(packDir, 'LICENSE')
if (fs.existsSync(licenseSrc)) fs.copyFileSync(licenseSrc, path.join(VENDOR_DIR, 'LICENSE'))

// ── 3. palette 生成件：lib/palette.js 原样转录（唯一改写 = 文件头）。 ──
const paletteSrc = read(path.join(packDir, 'lib', 'palette.js'))
const paletteText = paletteSrc
fs.mkdirSync(path.dirname(PALETTE_GEN), { recursive: true })
fs.writeFileSync(
  PALETTE_GEN,
  [
    '// @ts-nocheck',
    `// 生成件：由 scripts/sync-dsh-bloom-theme.mjs 从 dsh-bloom-theme@${version} 的 lib/palette.js 原样转录。`,
    '// 配色/国风名/印记/诗句全部跟上游走，禁止手改；升级只跑同步脚本。──────── 以下为上游原文 ──',
    paletteText,
  ].join('\n'),
)

// ── 4. 元数据 ──
let commit
try {
  commit = execSync(`git -C "${CLONE}" rev-parse "v${version}^{commit}"`, { encoding: 'utf8', stdio: 'pipe' }).trim()
} catch {
  commit = undefined // 克隆里没有这个 tag：元数据不记 commit，不算失败。
}
const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const meta = buildMeta(version, commit, tarballSha256, VENDOR_DIR, paletteText, { syncedAt: today() })
fs.mkdirSync(path.dirname(META_FILE), { recursive: true })
fs.writeFileSync(META_FILE, `${JSON.stringify(meta, null, 2)}\n`)

// ── 5. 令牌审计 ──
const declared = new Set()
for (const file of TOKEN_FILES) {
  if (!fs.existsSync(file)) continue
  for (const m of read(file).matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) declared.add(m[1])
}
const missingTokens = meta.contract.tokens.filter((token) => !declared.has(token))
const totalBytes = meta.files.reduce((sum, f) => sum + f.bytes, 0)
const summary = {
  ok: missingTokens.length === 0,
  version: meta.version,
  commit: meta.commit ?? null,
  files: meta.files.length,
  totalBytes,
  variants: meta.palette.variants.length,
  tokens: meta.contract.tokens.length,
  slots: meta.contract.slots,
  injectDeps: meta.contract.injectDeps,
  missingTokens,
}
if (missingTokens.length > 0) {
  fail(`令牌审计失败：产物读取了 ${missingTokens.length} 个 gaea 尚未声明的 --dsw-* 令牌，请补进 frontend/src/gaea/bloomTheme/dswTokens.css：\n  ${missingTokens.join('\n  ')}`)
}
console.log(jsonOut
  ? JSON.stringify(summary)
  : [
      `同步完成：${PKG}@${meta.version}` + (meta.commit ? `（${meta.commit.slice(0, 8)}）` : ''),
      `  产物 ${meta.files.length} 个 / ${(totalBytes / 1024).toFixed(0)} KB → frontend/public/vendor/${PKG}/`,
      `  palette 生成件：${meta.palette.variants.length} 变体（${meta.palette.variants.slice(0, 5).join('/')}…）`,
      `  宿主面：读 ${meta.contract.tokens.length} 个 --dsw-* 令牌（桥已全覆盖）；槽位 ${meta.contract.slots.join(' / ')}`,
      `  可选注入：${meta.contract.injectDeps.join(' / ')}`,
    ].join('\n'))
