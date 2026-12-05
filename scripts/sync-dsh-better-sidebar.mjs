// dsh-better-sidebar 官方产物接入同步脚本。
//
// gaea 右栏直接运行上游发布的 npm 构建产物（不 vendor 源码、不自己编译）：
// 升级 = 换一份 lib/ + 跑本脚本 + 过门禁。本脚本负责四件事：
//   1. 取包：npm pack 官方包（或 --tgz 指定已下载的 tarball），解到
//      C:\AI\re\dsh-better-sidebar\work\npm-<版本>\（逆向/取证数据一律在仓外）；
//   2. 入库：只拷 gaea 要带的五个产物到 frontend/public/vendor/dsh-better-sidebar/lib/
//      （核心包 + 四个懒块），整体替换，逐文件记 SHA256；
//   3. 抽契约：从产物里抽出 UI 半调用的全部方法名、原始路由、WebSocket 与懒块名，
//      写进 vendor.meta.json——Go 侧的宿主契约测试拿它对账，上游新增方法而
//      gaea 没实现时测试变红，这就是「每版还要对齐什么」的唯一清单；
//   4. 审计：产物读取的 --dsw-* 令牌必须都在 gaea 的令牌桥里声明，缺了就报错退出
//      （primitives 导出覆盖由 vitest 运行时断言，见 betterSidebar/primitives.test.ts）。
//
// 用法：
//   node scripts/sync-dsh-better-sidebar.mjs                      # 同步 npm latest
//   node scripts/sync-dsh-better-sidebar.mjs --version 0.33.0     # 指定版本
//   node scripts/sync-dsh-better-sidebar.mjs --tgz <tarball路径>   # 用已下载的官方包
//   node scripts/sync-dsh-better-sidebar.mjs --check               # 只核对，不联网、不改文件
//
// 规划与调研证据：C:\AI\re\dsh-better-sidebar\（克隆保留 .git）。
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

const PKG = 'dsh-better-sidebar'
const UPSTREAM = 'omdsh-dev/DSH-better-sidebar'
const CLONE = 'C:/AI/re/dsh-better-sidebar'
const DATA_ROOT = 'C:/AI/re/dsh-better-sidebar/work'
const VENDOR_DIR = path.join(repoRoot, 'frontend', 'public', 'vendor', PKG, 'lib')
const META_FILE = path.join(repoRoot, 'frontend', 'src', 'gaea', 'betterSidebar', 'vendor.meta.json')
const TOKEN_FILES = [
  path.join(repoRoot, 'frontend', 'src', 'gaea', 'contextui', 'dswTokens.css'),
  path.join(repoRoot, 'frontend', 'src', 'gaea', 'betterSidebar', 'dswTokens.css'),
]
/** gaea 带的产物：核心包（模块加载器闭包）+ 四个懒块。client-registry.js 与 index.js 不带。 */
const SHIPPED = ['client.js', 'client-editor.js', 'client-locale.js', 'client-mermaid.js', 'client-terminal.js']
const PRIMITIVES_SPEC = '@deepseek-ai/dsh-client-ui-primitives'

function fail(msg) {
  if (jsonOut) {
    console.log(JSON.stringify({ ok: false, error: msg }))
  } else {
    console.error(`sync-dsh-better-sidebar: ${msg}`)
  }
  process.exit(1)
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const read = (file) => fs.readFileSync(file, 'utf8')

/** 产物里 UI 半调用的契约面（方法 / 原始路由 / WebSocket / 懒块 / primitive 名 / 令牌）。 */
function extractContract(texts) {
  const methods = new Set()
  const routes = new Set()
  const websockets = new Set()
  const primitives = new Set()
  const tokens = new Set()
  for (const text of texts) {
    // JSON 方法：api.ts 的 call("x.y") 与 writeTask("x.y") 两处出口。
    for (const m of text.matchAll(/\b(?:call|writeTask)\("([a-z]+\.[a-zA-Z-]+)"/g)) methods.add(m[1])
    // 路由：/sidebar/ 下真正会发请求的八族（源码路径注释、CSS 模块名里的
    // sidebar/xxx 不是路由，不收）。
    for (const m of text.matchAll(/[`"']sidebar\/(api|file|html|write|upload|archive|bundle|ws)(?=[`?"'/])/g)) routes.add(`sidebar/${m[1]}`)
    for (const m of text.matchAll(/sidebar\/ws\/([a-z-]+)/g)) websockets.add(`sidebar/ws/${m[1]}`)
    // primitives：每个文件里 require 到的别名，及别名身上读到的成员名。
    const aliases = new Set()
    for (const m of text.matchAll(new RegExp(`\\b(?:var|let|const)\\s+([\\w$]+)\\s*=\\s*require\\("${PRIMITIVES_SPEC.replace(/[.*+?^${}()|[\]\\/@-]/g, '\\$&')}"\\)`, 'g'))) {
      aliases.add(m[1])
    }
    for (const alias of aliases) {
      for (const m of text.matchAll(new RegExp(`\\b${alias.replace(/\$/g, '\\$')}\\.([A-Za-z_$][\\w$]*)`, 'g'))) primitives.add(m[1])
    }
    // 令牌：只收完整名。模板里拼接的前缀（`--dsw-alias-${x}-primary`）后面紧跟 "-$"，
    // 不是任何变量名，滤掉。
    for (const m of text.matchAll(/--dsw-[a-z0-9]+(?:-[a-z0-9]+)*/g)) {
      if (/^-[^a-z0-9]/.test(text.slice(m.index + m[0].length))) continue
      tokens.add(m[0])
    }
  }
  return {
    methods: [...methods].sort(),
    routes: [...routes].sort(),
    websockets: [...websockets].sort(),
    primitives: [...primitives].sort(),
    tokens: [...tokens].sort(),
  }
}

function bundleTexts(dir, names) {
  return names.map((name) => {
    const file = path.join(dir, name)
    if (!fs.existsSync(file)) fail(`产物缺失：${file}`)
    return read(file)
  })
}

function fileRecords(dir, names) {
  return names.map((name) => {
    const buf = fs.readFileSync(path.join(dir, name))
    return { name, bytes: buf.length, sha256: sha256(buf) }
  })
}

/** 从已入库的产物目录重算一份元数据（--check 与写盘共用同一口径）。 */
function buildMeta(version, commit, tarballSha256, dir, extra) {
  const contract = extractContract(bundleTexts(dir, SHIPPED))
  return {
    upstream: UPSTREAM,
    package: PKG,
    version,
    ...(commit === undefined ? {} : { commit }),
    syncedAt: extra.syncedAt ?? null,
    tarballSha256: tarballSha256 ?? null,
    files: fileRecords(dir, SHIPPED),
    contract: {
      methods: contract.methods,
      routes: contract.routes,
      websockets: contract.websockets,
      chunks: SHIPPED.filter((n) => n.startsWith('client-')).map((n) => n.slice('client-'.length, -3)).sort(),
    },
    primitives: contract.primitives,
    tokens: contract.tokens,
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
  const fresh = buildMeta(meta.version, meta.commit, meta.tarballSha256, VENDOR_DIR, { syncedAt: meta.syncedAt })
  const drift = []
  if (!sameJson(fresh.files, meta.files)) drift.push('产物文件哈希与 vendor.meta.json 不一致（产物被手改，或元数据没跟上）')
  for (const key of ['methods', 'routes', 'websockets', 'chunks']) {
    if (!sameJson(fresh.contract[key], meta.contract[key])) drift.push(`contract.${key} 与产物不一致`)
  }
  if (!sameJson(fresh.primitives, meta.primitives)) drift.push('primitives 清单与产物不一致')
  if (!sameJson(fresh.tokens, meta.tokens)) drift.push('tokens 清单与产物不一致')
  const present = fs.readdirSync(VENDOR_DIR).filter((n) => n.endsWith('.js')).sort()
  if (!sameJson(present, [...SHIPPED].sort())) drift.push(`产物目录文件清单不符：${present.join(', ')}`)
  if (drift.length > 0) fail(`核对失败：\n  ${drift.join('\n  ')}`)
  const msg = `核对通过：${meta.version}，${SHIPPED.length} 个产物哈希一致，契约 ${meta.contract.methods.length} 方法 / ${meta.contract.websockets.length} WebSocket`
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
// 版本来源的优先级：--version 参数 →（未给 --tgz 时）现有元数据 → npm latest。
// 给了 --tgz 而没给 --version 时，以包内 package.json 为准（离线也能跑）。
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
// 版本未知时按 tarball 内容哈希落目录：同一份包总解到同一处。
const dataDir = version !== undefined
  ? path.join(DATA_ROOT, `npm-${String(version).replace(/^v/, '')}`)
  : path.join(DATA_ROOT, `tgz-${tarballSha256.slice(0, 12)}`)
const { packDir, packVersion } = extractTarball(tgz, path.join(dataDir, 'extracted'))
if (version !== undefined && String(version).replace(/^v/, '') !== packVersion) {
  fail(`包版本不符：tarball 是 ${packVersion}，期望 ${version}`)
}
version = packVersion

// ── 3. 入库（整体替换）──
fs.rmSync(VENDOR_DIR, { recursive: true, force: true })
fs.mkdirSync(VENDOR_DIR, { recursive: true })
for (const name of SHIPPED) {
  const src = path.join(packDir, 'lib', name)
  if (!fs.existsSync(src)) fail(`官方包里没有 ${name}（上游产物结构变了，核对 SHIPPED 清单）`)
  fs.copyFileSync(src, path.join(VENDOR_DIR, name))
}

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

const meta = buildMeta(version, commit, tarballSha256, VENDOR_DIR, { syncedAt: today() })
fs.mkdirSync(path.dirname(META_FILE), { recursive: true })
fs.writeFileSync(META_FILE, `${JSON.stringify(meta, null, 2)}\n`)

// ── 5. 令牌审计 ──
const declared = new Set()
for (const file of TOKEN_FILES) {
  if (!fs.existsSync(file)) continue
  for (const m of read(file).matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) declared.add(m[1])
}
const missingTokens = meta.tokens.filter((token) => !declared.has(token))
const totalBytes = meta.files.reduce((sum, f) => sum + f.bytes, 0)
const summary = {
  ok: missingTokens.length === 0,
  version: meta.version,
  commit: meta.commit ?? null,
  files: meta.files.length,
  totalBytes,
  methods: meta.contract.methods.length,
  websockets: meta.contract.websockets,
  chunks: meta.contract.chunks,
  primitives: meta.primitives.length,
  tokens: meta.tokens.length,
  missingTokens,
}
if (missingTokens.length > 0) {
  fail(`令牌审计失败：产物读取了 ${missingTokens.length} 个 gaea 尚未声明的 --dsw-* 令牌，请补进 frontend/src/gaea/betterSidebar/dswTokens.css：\n  ${missingTokens.join('\n  ')}`)
}
console.log(jsonOut
  ? JSON.stringify(summary)
  : [
      `同步完成：${PKG}@${meta.version}` + (meta.commit ? `（${meta.commit.slice(0, 8)}）` : ''),
      `  产物 ${meta.files.length} 个 / ${(totalBytes / 1024 / 1024).toFixed(2)} MB → frontend/public/vendor/${PKG}/lib/`,
      `  契约：${meta.contract.methods.length} 个 JSON 方法，${meta.contract.routes.length} 条路由，${meta.contract.websockets.length} 条 WebSocket，${meta.contract.chunks.length} 个懒块`,
      `  宿主面：读取 ${meta.primitives.length} 个 primitive，${meta.tokens.length} 个 --dsw-* 令牌（令牌桥已全覆盖）`,
    ].join('\n'))
