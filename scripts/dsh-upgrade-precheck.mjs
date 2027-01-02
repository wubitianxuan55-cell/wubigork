#!/usr/bin/env node
// DSH 基座升级预检（只读）——2026-12-22 随 rc.2→rc.4 固化，方法出处
// docs/gaea-v5-base-upgrade-rc2-2026-12-14.md「预检方法」（下次升级照做）。
//
// 用法：
//   node scripts/dsh-upgrade-precheck.mjs gate <目标宿主版本>
//       版本闸：对两个 profile（web、redteam）的全部插件清单调宿主自己的
//       evaluatePluginCompatibility(manifest, exemptions, 目标版本)，
//       不兼容且未豁免的非零退出。
//   node scripts/dsh-upgrade-precheck.mjs tarballs <基线版本> <目标版本> [--only a,b,c]
//       内容比对：把「源码与补丁按名字引用到的上游包 + 平台件 + 主包」两个版本的
//       npm tarball 下载解包逐文件比。registry 的 dist.integrity 判断不了内容
//       （monorepo 锁步升版每个包哈希都变）。输出按包分类：
//       identical / metadata-only（只有 package.json 变）/ content-changed（列文件）。
//       包名清单每次现算（写死会漂）。工作目录 work/tmp-dsh-precheck/，可整目录删。
//
// 本机坑（沿用上次记录）：解包用 System32 的 bsdtar（吃 Windows 路径），
// 别用 execFileSync('tar', 'C:\\…')——那会落到 Git Bash 的 GNU tar，把 C:\ 当远程主机。

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL, fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WORK = path.join(ROOT, 'work', 'tmp-dsh-precheck')

const PROFILES = [
  { name: 'web', dir: path.join(ROOT, 'home', 'profiles', 'web') },
  { name: 'redteam', dir: path.join(ROOT, 'redteam', 'home', 'profiles', 'web') },
]

// 平台件：会话库、会话投影、bundle 登记、home 路径、HMR（上次模板定的六个）。
const PLATFORM_PACKAGES = [
  '@deepseek-ai/dsh-session-persistence-sqlite',
  '@deepseek-ai/dsh-session-store',
  '@deepseek-ai/dsh-session-projection',
  '@deepseek-ai/dsh-session-projection-cache',
  '@deepseek-ai/dsh-package-manifest',
  '@deepseek-ai/dsh-home-paths',
]

function satisfiesRange(version, range) {
  // 只认预检用得到的两种：精确版、^x.y.z、~x.y.z（registry 上都是 x.y.z 数字版）。
  const m = range.match(/^[\^~]?(\d+)\.(\d+)\.(\d+)/)
  if (!m) return version === range
  const [, mj, mn, pt] = m.map(Number)
  const [a, b, c] = version.split('.').map(Number)
  if (range.startsWith('^')) return a === mj && (b > mn || (b === mn && c >= pt))
  if (range.startsWith('~')) return a === mj && b === mn && c >= pt
  return a === mj && b === mn && c === pt
}

async function resolveCordisVersion(dshVer) {
  // cordis 不随 dsh 锁步升版——从 dsh 主包声明里取范围，挑 registry 上满足的最新版。
  const doc = await (await fetch(`https://registry.npmjs.org/@deepseek-ai/dsh/${dshVer}`)).json()
  const range = doc?.dependencies?.['@deepseek-ai/cordis']
  if (!range) throw new Error(`dsh@${dshVer} 没声明 cordis 依赖`)
  const pack = await (await fetch('https://registry.npmjs.org/@deepseek-ai/cordis')).json()
  const candidates = Object.keys(pack.versions).filter((v) => satisfiesRange(v, range) && !v.includes('-'))
  if (candidates.length === 0) throw new Error(`cordis 没有满足 ${range} 的正式版`)
  return candidates.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop()
}

function referencedPackages() {
  // 源码与补丁按名字引用到的上游包，每次现算。
  const globs = [
    'plugins/*/lib', 'plugins/*/client', 'plugins/*/src',
    'scripts/*.mjs',
    'home/cordis.patch.yml', 'home/profiles/web/cordis.patch.yml',
  ]
  const hits = new Set()
  for (const g of globs) {
    let out
    try {
      out = execFileSync('grep', ['-rhoE', `@deepseek-ai/(dsh|cordis)[a-z0-9-]*`, ...g.split(' ')],
        { cwd: ROOT, encoding: 'utf8' })
    } catch { continue } // grep 无命中返回 1
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/@deepseek-ai\/(dsh|cordis)[a-z0-9-]*/)
      if (m) hits.add(m[0])
    }
  }
  hits.add('@deepseek-ai/dsh')
  hits.delete('@deepseek-ai/cordis') // 单独处理：cordis 的名字引用常是 cordis:group 前缀
  for (const p of PLATFORM_PACKAGES) hits.add(p)
  hits.add('@deepseek-ai/cordis')
  return [...hits].sort()
}

// ── gate ─────────────────────────────────────────────────────────────────
async function gate(target) {
  const boot = await import(pathToFileURL(path.join(ROOT, 'node_modules', '@deepseek-ai', 'dsh-app-boot', 'lib', 'index.js')).href)
  const evaluate = boot.evaluatePluginCompatibility
  if (typeof evaluate !== 'function') {
    console.error('FAIL: dsh-app-boot 导出里没有 evaluatePluginCompatibility（导出面变了，先核签名）')
    process.exit(2)
  }
  let bad = 0
  for (const profile of PROFILES) {
    const pkgPath = path.join(profile.dir, 'package.json')
    if (!fs.existsSync(pkgPath)) continue
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
    const deps = pkg.dependencies || {}
    let compatJson = {}
    const compatPath = path.join(profile.dir, 'compatibility.json')
    if (fs.existsSync(compatPath)) compatJson = JSON.parse(fs.readFileSync(compatPath, 'utf8'))
    console.log(`── profile ${profile.name}（目标宿主 ${target}）──`)
    for (const [name, spec] of Object.entries(deps).sort(([a], [b]) => a.localeCompare(b))) {
      let manifestPath
      if (/^(link|file):/.test(spec)) {
        const rel = spec.replace(/^(link|file):/, '').replace(/\//g, path.sep)
        manifestPath = path.resolve(profile.dir, rel, 'package.json')
      } else {
        manifestPath = path.join(profile.dir, 'node_modules', name, 'package.json')
      }
      if (!fs.existsSync(manifestPath)) {
        console.log(`  ? ${name} —— 清单不在 ${path.relative(ROOT, manifestPath)}（未安装？）`)
        continue
      }
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      const verdict = evaluate(manifest, compatJson, target)
      if (!verdict) {
        console.log(`  OK ${name}@${manifest.version}`)
      } else if (verdict.exempted) {
        console.log(`  豁免 ${name}@${manifest.version}（compatibility.json 登记在案）`)
      } else {
        bad++
        console.log(`  拦 ${name}@${manifest.version} —— ${JSON.stringify(verdict.requirements)}`)
      }
    }
  }
  if (bad > 0) {
    console.error(`FAIL: ${bad} 件被版本闸拦下（要么升件、要么按精确宿主版本登记豁免；dsh-ops 不得豁免）`)
    process.exit(1)
  }
  console.log(`版本闸全过：目标 ${target}`)
}

// ── tarballs ────────────────────────────────────────────────────────────
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')

function hashFile(p) {
  const h = crypto.createHash('sha256')
  h.update(fs.readFileSync(p))
  return h.digest('hex')
}

function walk(dir, prefix = '', out = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name
    if (e.isDirectory()) walk(path.join(dir, e.name), rel, out)
    else out[rel] = path.join(dir, e.name)
  }
  return out
}

async function fetchTarballUrl(pkg, ver) {
  // registry 的 tarball 路径是固定式：<scope 端>/<名>-<版>.tgz；拿不到再退 packument。
  const base = pkg.replace('/', '%2f')
  const direct = `https://registry.npmjs.org/${base}/-/${pkg.split('/')[1]}-${ver}.tgz`
  let res = await fetch(direct)
  if (res.ok) return direct
  const doc = await (await fetch(`https://registry.npmjs.org/${base}/${ver}`)).json()
  if (!doc || !doc.dist || !doc.dist.tarball) throw new Error(`registry 上没有 ${pkg}@${ver}`)
  return doc.dist.tarball
}

async function packAndExtract(pkg, ver, dest) {
  // 下载 tarball 到 dest，解到 dest/package（tarball 顶层就是 package/）。
  fs.mkdirSync(dest, { recursive: true })
  const url = await fetchTarballUrl(pkg, ver)
  const tgz = path.join(dest, `${pkg.replace('/', '_')}-${ver}.tgz`)
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      fs.writeFileSync(tgz, Buffer.from(await res.arrayBuffer()))
      break
    } catch (err) {
      if (attempt >= 3) throw err
      console.error(`  registry 抖动，重试 ${attempt}/2：${pkg}@${ver}`)
    }
  }
  execFileSync(TAR, ['-xzf', tgz, '-C', dest], { stdio: 'ignore' })
  const inner = path.join(dest, 'package')
  if (!fs.existsSync(inner)) throw new Error(`${pkg}@${ver} 解包后没有 package/ 目录`)
  return inner
}

function compareTree(a, b) {
  const fa = walk(a); const fb = walk(b)
  const changed = []; const added = []; const removed = []
  for (const [rel, pa] of Object.entries(fa)) {
    const pb = fb[rel]
    if (!pb) { removed.push(rel); continue }
    if (hashFile(pa) !== hashFile(pb)) changed.push(rel)
  }
  for (const rel of Object.keys(fb)) if (!fa[rel]) added.push(rel)
  return { changed, added, removed }
}

function classify(diff) {
  const content = [...diff.changed, ...diff.added, ...diff.removed].filter((f) => f !== 'package.json')
  return content.length === 0 ? 'metadata-only' : 'content-changed'
}

async function tarballs(baseVer, targetVer, only) {
  const dl = path.join(WORK, 'dl')
  const xa = path.join(WORK, 'x', baseVer)
  const xb = path.join(WORK, 'x', targetVer)
  fs.mkdirSync(dl, { recursive: true }); fs.mkdirSync(xa, { recursive: true }); fs.mkdirSync(xb, { recursive: true })
  let packages = referencedPackages()
  if (only) {
    const set = new Set(only.split(',').map((s) => s.trim()).filter(Boolean))
    packages = packages.filter((p) => set.has(p))
  }
  console.log(`比对 ${packages.length} 个包：${baseVer} vs ${targetVer}`)
  const result = { identical: [], 'metadata-only': [], 'content-changed': {} }
  for (const pkg of packages) {
    // cordis（及同名族）独立升版，按 dsh 主包的声明现解；其余锁步同版。
    let verA = baseVer; let verB = targetVer
    if (pkg === '@deepseek-ai/cordis') {
      try {
        verA = await resolveCordisVersion(baseVer)
        verB = await resolveCordisVersion(targetVer)
      } catch (err) {
        console.log(`  ! ${pkg} 版本解析失败：${err.message}`)
        continue
      }
    }
    const dirA = path.join(xa, pkg.replace('/', '_'))
    const dirB = path.join(xb, pkg.replace('/', '_'))
    let pa; let pb
    try {
      pa = await packAndExtract(pkg, verA, dirA)
      pb = await packAndExtract(pkg, verB, dirB)
    } catch (err) {
      console.log(`  ! ${pkg} 下载/解包失败：${String(err.message).split('\n')[0]}`)
      continue
    }
    const diff = compareTree(pa, pb)
    const kind = diff.changed.length + diff.added.length + diff.removed.length === 0
      ? 'identical' : classify(diff)
    if (kind === 'identical') result.identical.push(pkg)
    else if (kind === 'metadata-only') result['metadata-only'].push(pkg)
    else result['content-changed'][pkg] = diff
    // 该包目录清掉省盘（tgz 留着没意义，也删）。
    fs.rmSync(dirA, { recursive: true, force: true })
    fs.rmSync(dirB, { recursive: true, force: true })
  }
  console.log(`\n== 汇总 ==`)
  console.log(`逐字节一致：${result.identical.length}`)
  console.log(`仅元数据（只 package.json 变）：${result['metadata-only'].length}`)
  console.log(`内容有变：${Object.keys(result['content-changed']).length}`)
  for (const [pkg, diff] of Object.entries(result['content-changed'])) {
    console.log(`\n── ${pkg}`)
    for (const f of diff.changed) console.log(`  ~ ${f}`)
    for (const f of diff.added) console.log(`  + ${f}`)
    for (const f of diff.removed) console.log(`  - ${f}`)
  }
  console.log(`\n工作目录（可整目录删）：${path.relative(ROOT, WORK)}`)
}

// 目标版本不传 = 仓库当前钉的基座版本（2026-12-28 升 0.4.0-rc.1；2027-01-02 升 0.4.0-rc.2；升级时随根 package.json 一起改）。
const PINNED_DSH = '0.4.0-rc.2'

const [cmd, ...rest] = process.argv.slice(2)
if (cmd === 'gate') await gate(rest[0] || PINNED_DSH)
else if (cmd === 'tarballs') {
  const onlyIdx = rest.indexOf('--only')
  const only = onlyIdx >= 0 ? rest[onlyIdx + 1] : undefined
  const positional = onlyIdx >= 0
    ? rest.filter((r, i) => i !== onlyIdx && i !== onlyIdx + 1)
    : rest
  await tarballs(positional[0], positional[1], only)
} else {
  console.error('用法：dsh-upgrade-precheck.mjs gate <目标版本> | tarballs <基线> <目标> [--only a,b]')
  process.exit(2)
}
