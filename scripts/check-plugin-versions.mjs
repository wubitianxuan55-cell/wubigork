// check-plugin-versions.mjs — 自建插件版本纪律守门（2026-12-26 用户指出：插件 package.json
// 定版后从没跟着变更走，长期停在 0.1.0 / 1.0.0，插件页上看不出代际）。
// 用法：
//   node scripts/check-plugin-versions.mjs             报告模式：列出版本、定版以来的代码提交数、判定
//   node scripts/check-plugin-versions.mjs --strict    守门模式：有「该升未升」的插件 → exit 1（verify-all 接链）
//   node scripts/check-plugin-versions.mjs --apply     一次性追平：按分档建议就地改掉「该升未升」的 version 行
//   node scripts/check-plugin-versions.mjs --self-test 临时 git 仓库自证量具有牙（好/坏场景）
// 判定（对已提交状态）：插件目录最后一次「非 package.json」提交，晚于最后一次真改 version
// 字段的提交（pickaxe -G 只认 "version": 行，改 description 之类的 package.json 编辑不算升版）
// → 该升版。工作树里 version 已改、与 HEAD 不同 → 视为「升版已改、待提交」，不判红
// （verify-all 在提交前跑也能绿）。守门只看 git 记录，批做到一半（改动未提交）不会误红。
// 升版规矩（semver）：patch=修缺陷 / 文案；minor=新功能批次 / 新工具 / 新面板 / 行为变化；
// major=破坏性（数据格式、工具面移除、语义反转）。升版随批内最后一笔提交（或紧随其后的单独一笔）。
// 不守门：@goodjin2/dsh-acp-agent（vendored 上游件）、_shared（共享客户端源码目录，不是插件）。
// 旁车源码归属（2026-12-27 审计补盲区）：gaea-cost / gaea-proposal / gaea-wenxue 的本体是
// runtime/bin 下的旁车 exe，源码在 sidecar/ 下——此前守门只盯插件目录，文件工具切换批给两个
// 旁车各加七件工具、一件没升版，守门照样全绿。现在这三个插件的「代码」= 插件目录 ∪ 该旁车
// 二进制真正编进去的包（go list -deps，按模块内路径归到仓库相对目录；共享包谁链进去算谁的）。
// 拿不到 go list（没装 go / 临时仓库没有 go.mod）就退回只看插件目录，行为同旧。
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const VENDORED = new Set(['@goodjin2/dsh-acp-agent'])
const SKIP_DIRS = new Set(['_shared'])
// 旁车插件 → 旁车 main 包（相对仓库根）；三个 exe 都在 sidecar 模块里。
const SIDECAR_MAINS = {
  'gaea-cost': 'sidecar',
  'gaea-proposal': 'sidecar/cmd/gaea-proposal',
  'gaea-wenxue': 'sidecar/cmd/gaea-wenxue',
}
const ownedCache = new Map()
// 报告模式的追平建议分档：定版以来代码提交 1–7 笔 +1 个 minor，8–20 +2，21–40 +3，41–70 +4，>70 +5。
// 0.x 的稳定件一律升到 1.x（已随发版线交货）。一次性校准用；之后的增量按上面 semver 规矩走。
const BANDS = [
  [7, 1],
  [20, 2],
  [40, 3],
  [70, 4],
  [Infinity, 5],
]

const git = (dir, args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim()
const posix = (p) => p.replace(/\\/g, '/')

// 枚举 plugins/ 下的插件（scoped 目录下钻一层；没有 package.json 的目录跳过）
function listPlugins() {
  const out = []
  const base = join(root, 'plugins')
  for (const entry of existsSync(base) ? readdirSync(base) : []) {
    if (SKIP_DIRS.has(entry)) { out.push({ name: entry, rel: `plugins/${entry}`, skipped: true }); continue }
    const dirAbs = join(base, entry)
    if (entry.startsWith('@')) {
      for (const sub of readdirSync(dirAbs)) {
        const rel = `plugins/${entry}/${sub}`
        out.push({ name: `${entry}/${sub}`, rel, vendored: VENDORED.has(`${entry}/${sub}`), pkg: existsSync(join(dirAbs, sub, 'package.json')) })
      }
      continue
    }
    out.push({ name: entry, rel: `plugins/${entry}`, pkg: existsSync(join(dirAbs, 'package.json')) })
  }
  return out
}

// ownedPathspecs 插件名对应的旁车源码目录（仓库相对 posix 路径）：go list -deps 列出该
// 旁车 main 包的全部依赖包，只留 sidecar 模块内的，按目录去重。失败返回 []（不拦守门）。
function ownedPathspecs(rootDir, name) {
  const mainRel = SIDECAR_MAINS[name]
  if (!mainRel || !existsSync(join(rootDir, 'sidecar', 'go.mod'))) return []
  if (ownedCache.has(name)) return ownedCache.get(name)
  let out = []
  try {
    const dirs = execFileSync('go', ['list', '-deps', '-f', '{{.Dir}}', `./${mainRel.slice('sidecar/'.length) || '.'}`], {
      cwd: join(rootDir, 'sidecar'),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 60000,
    })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    const moduleRoot = join(rootDir, 'sidecar') + sep
    out = [...new Set(dirs.filter((d) => d.startsWith(moduleRoot)).map((d) => posix(d.slice(moduleRoot.length))))]
    // 只要目录路径：git pathspec 按目录匹配其下全部文件
    out = out.map((p) => (p === '' ? 'sidecar' : `sidecar/${p}`))
  } catch {
    out = []
  }
  ownedCache.set(name, out)
  return out
}

// 审一件：返回 { version, headVersion, lastVer, lastCode, count, verdict, suggest }
// extraSpecs=插件目录之外归它的源码目录（旁车插件传 go list 的结果；自测传手工清单）。
function audit(rootDir, rel, extraSpecs = []) {
  const pkgRel = `${rel}/package.json`
  const pkgAbs = join(rootDir, pkgRel)
  const res = { version: null, headVersion: null, lastVer: null, lastCode: null, count: null, verdict: 'OK', pending: false, suggest: null, extra: extraSpecs.length }
  if (existsSync(pkgAbs)) res.version = JSON.parse(readFileSync(pkgAbs, 'utf8')).version ?? null
  try { res.tracked = Boolean(git(rootDir, ['ls-files', '--', rel])) } catch { res.tracked = false }
  if (!res.tracked) { res.verdict = 'LOCAL'; return res } // 未入库的本地件（如被 .gitignore 的 dsh-logo-swap），不守门
  try { res.headVersion = JSON.parse(git(rootDir, ['show', `HEAD:${pkgRel}`])).version ?? null } catch { /* 未提交的新插件 */ }
  try { res.lastVer = git(rootDir, ['log', '-n', '1', '--format=%H %ad', '--date=short', '-G', '"version"\\s*:', '--', pkgRel]) || null } catch { /* 空 */ }
  const codeSpecs = [rel, ...extraSpecs, `:(exclude)${pkgRel}`]
  try { res.lastCode = git(rootDir, ['log', '-n', '1', '--format=%H %ad', '--date=short', '--', ...codeSpecs]) || null } catch { /* 空 */ }
  if (res.lastVer && res.lastCode) {
    try { res.count = Number(git(rootDir, ['rev-list', '--count', `${res.lastVer.split(' ')[0]}..HEAD`, '--', ...codeSpecs])) } catch { res.count = null }
  }
  if (res.version !== null && res.version !== res.headVersion) {
    res.pending = true // 升版已改、还没提交
  } else if (res.lastCode && (!res.lastVer || !isAncestor(rootDir, res.lastCode.split(' ')[0], res.lastVer.split(' ')[0]))) {
    res.verdict = 'NEEDS-BUMP'
    const count = res.count ?? 0
    const band = BANDS.find(([max]) => count <= max)?.[1] ?? 1
    const [maj, min] = String(res.version ?? '0.0.0').split('.').map(Number)
    // 0.x 的稳定件先扶正到 1.x（minor 直接用档位）；已是 1.x 及以上的在原线上加档
    res.suggest = maj === 0 ? `${1}.${band}.0` : `${maj}.${(min || 0) + band}.0`
  }
  return res
}

function isAncestor(rootDir, a, b) {
  if (a === b) return true
  return spawnSync('git', ['-C', rootDir, 'merge-base', '--is-ancestor', a, b]).status === 0
}

function report() {
  const head = (() => { try { return git(root, ['log', '-n', '1', '--format=%h %ad', '--date=short']) } catch { return '(无 git 记录)' } })()
  const items = listPlugins()
  const audited = new Map()
  const auditOf = (it) => {
    if (!audited.has(it.name)) audited.set(it.name, audit(root, it.rel, ownedPathspecs(root, it.name)))
    return audited.get(it.name)
  }
  const rows = []
  for (const it of items) {
    if (it.skipped) { rows.push(`${it.name}  跳过（共享客户端源码目录，不是插件）`); continue }
    if (it.vendored) { rows.push(`${it.name}  vendored 上游件，不守门`); continue }
    if (!it.pkg) { rows.push(`${it.name}  无 package.json，跳过`); continue }
    const a = auditOf(it)
    const mark = a.verdict === 'NEEDS-BUMP' ? '该升版' : a.verdict === 'LOCAL' ? '本地未入库，不守门' : a.pending ? '升版待提交' : 'OK'
    rows.push(`${it.name}  ${a.version ?? '?'}  定版 ${a.lastVer ? a.lastVer.split(' ')[1] : '?'}  定版以来代码 ${a.count ?? 0} 笔${a.extra ? `（含旁车源码 ${a.extra} 个包）` : ''}  ${mark}${a.suggest ? ` → 建议 ${a.suggest}` : ''}`)
  }
  const need = items.filter((it) => it.pkg && !it.skipped && !it.vendored && auditOf(it).verdict === 'NEEDS-BUMP')
  console.log(`自建插件版本现状（截至 HEAD ${head}）`)
  for (const r of rows) console.log('  ' + r)
  if (need.length) {
    console.log(`该升未升 ${need.length} 件：` + need.map((it) => `${it.name}(${auditOf(it).suggest})`).join('、'))
    console.log('升版规矩：patch=修缺陷/文案；minor=新功能批次/新工具/新面板；major=破坏性。随批内最后一笔提交。追平：node scripts/check-plugin-versions.mjs --apply')
  } else {
    console.log('该升未升 0 件')
  }
  return need
}

// 一次性追平：按建议分档把「该升未升」的插件 package.json version 就地改掉（只动 version 一行）。
function apply() {
  const items = listPlugins().filter((it) => it.pkg && !it.skipped && !it.vendored)
  for (const it of items) {
    const a = audit(root, it.rel, ownedPathspecs(root, it.name))
    if (a.verdict !== 'NEEDS-BUMP') continue
    const pkgAbs = join(root, it.rel, 'package.json')
    const raw = readFileSync(pkgAbs, 'utf8')
    const next = raw.replace(/"version"\s*:\s*"[^"]*"/, `"version": "${a.suggest}"`)
    if (next === raw) { console.error(`  ✗ ${it.name}：version 行没找到，未改`); process.exitCode = 1; continue }
    writeFileSync(pkgAbs, next)
    console.log(`  ${it.name}  ${a.version} → ${a.suggest}`)
  }
}

// 自测：临时 git 仓库里走一遍好/坏场景，证明量具有牙（初始同笔=OK → 只改代码=该升 → 只改
// description 不算升版 → 升版=OK → 工作树升版未提交=不红）。
function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'gaea-plugver-'))
  const assertions = []
  const check = (label, ok) => assertions.push({ label, ok })
  try {
    const g = (...args) => git(dir, args.flat())
    g(['init', '-q', '-b', 'main'])
    g(['config', 'user.email', 't@t'])
    g(['config', 'user.name', 't'])
    g(['config', 'core.autocrlf', 'false'])
    const demo = join(dir, 'plugins', 'demo')
    mkdirSync(join(demo, 'lib'), { recursive: true })
    const pkgPath = join(demo, 'package.json')
    const pkgOf = (version, description = 'demo') => JSON.stringify({ name: 'demo', version, description }, null, 2)
    writeFileSync(pkgPath, pkgOf('1.0.0'))
    writeFileSync(join(demo, 'lib', 'index.js'), 'export const v = 1\n')
    g(['add', '-A']); g(['commit', '-q', '-m', 'init'])
    check('初始同笔（版本与代码一起进）= OK', audit(dir, 'plugins/demo').verdict === 'OK')
    writeFileSync(join(demo, 'lib', 'index.js'), 'export const v = 2\n')
    g(['add', '-A']); g(['commit', '-q', '-m', 'code only'])
    check('之后只改代码 = 该升版', audit(dir, 'plugins/demo').verdict === 'NEEDS-BUMP')
    writeFileSync(pkgPath, pkgOf('1.0.0', 'changed description'))
    g(['add', '-A']); g(['commit', '-q', '-m', 'desc only'])
    check('只改 description 不算升版，仍该升', audit(dir, 'plugins/demo').verdict === 'NEEDS-BUMP')
    writeFileSync(pkgPath, pkgOf('1.1.1', 'changed description'))
    g(['add', '-A']); g(['commit', '-q', '-m', 'bump'])
    check('真升版后 = OK', audit(dir, 'plugins/demo').verdict === 'OK')
    writeFileSync(pkgPath, pkgOf('1.2.0', 'changed description'))
    const pending = audit(dir, 'plugins/demo')
    check('工作树升版未提交 = 不判红（待提交）', pending.verdict === 'OK' && pending.pending)
    // 旁车源码归属：插件目录没动、归它的旁车源码动了 = 该升版（手工清单代替 go list）
    writeFileSync(pkgPath, pkgOf('1.2.0'))
    g(['add', '-A']); g(['commit', '-q', '-m', 'bump 1.2.0'])
    check('升版提交后 = OK', audit(dir, 'plugins/demo', ['sidecar/internal/x']).verdict === 'OK')
    mkdirSync(join(dir, 'sidecar', 'internal', 'x'), { recursive: true })
    writeFileSync(join(dir, 'sidecar', 'internal', 'x', 'a.go'), 'package x\n')
    g(['add', '-A']); g(['commit', '-q', '-m', 'sidecar only'])
    check('只改归它的旁车源码 = 该升版', audit(dir, 'plugins/demo', ['sidecar/internal/x']).verdict === 'NEEDS-BUMP')
    check('不归它的目录动了不算', audit(dir, 'plugins/demo', ['sidecar/internal/y']).verdict === 'OK')
    check('没有 go.mod 时归属清单为空（退回旧行为）', ownedPathspecs(dir, 'gaea-cost').length === 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  const bad = assertions.filter((a) => !a.ok)
  for (const a of assertions) console.log(`  ${a.ok ? '✓' : '✗'} ${a.label}`)
  if (bad.length) { console.error(`插件版本守门自测：${bad.length} 项断言不过`); process.exit(1) }
  console.log(`插件版本守门自测：${assertions.length} 项断言全过`)
}

const strict = process.argv.includes('--strict')
if (process.argv.includes('--self-test')) { selfTest(); process.exit(0) }
if (process.argv.includes('--apply')) apply()
const need = report()
if (strict && need.length) process.exit(1)
