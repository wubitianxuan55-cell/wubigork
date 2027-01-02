// bump-version.mjs — Gaea V5 升版的代码侧字样（固定流程第 2 步，全流程见 docs/gaea-v5-release-process.md）。
//   node scripts/release/bump-version.mjs V5.0.24             升版（下面五处）
//   node scripts/release/bump-version.mjs V5.0.24 --dry      只列出要改的地方，不写盘
//   node scripts/release/bump-version.mjs --self-test        自测（临时目录里跑正反两例，不碰仓库）
// 改五处，锚点计数不符整批不写盘：
//   1. 根 package.json 的 version
//   2. 根 package-lock.json 的两处 version（顶层与 packages[""]）——按位置找、不按旧值找：
//      V5.0.20～V5.0.22 三版都漏升过它（停在 5.0.21），按旧值找会直接漏掉
//   3. plugins/gaea-dream/client/index.tsx 的 kicker「CREATIVE STUDIO · V5.0.N」+ 从仓库根重建 gaea-dream
//      （esbuild 注释里的相对路径按 cwd 取，从插件目录跑会出假 diff；--no-build 跳过）
//   4. plugins/gaea-pantheon/lib/pantheon/runner.js 的 ACP clientInfo version（随下次 3094 重启上报）
//   5. gaea-dream / gaea-pantheon 两个插件 package.json 的 patch +1（插件版本守门：升版提交动了它们的目录）
// 两份 AGENTS / README / .gaea 笔记里的发布线段是散文，脚本不改——跑完按打印出来的清单手改。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const here = path.dirname(fileURLToPath(import.meta.url))
const ROOT = process.env.GAEA_ROOT || path.resolve(here, '..', '..')

const semver = (s) => /^\d+\.\d+\.\d+$/.test(String(s))
const bumpPatch = (s) => { const [a, b, c] = s.split('.').map(Number); return `${a}.${b}.${c + 1}` }
const cmp = (x, y) => { const a = x.split('.').map(Number), b = y.split('.').map(Number); for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] - b[i] } return 0 }
const pluginVersion = (text) => (text.match(/^\s*"version": "([^"]+)",?$/m) || [])[1]

/** 把 regex 的第一个匹配换掉；找不到返回 null。 */
const replaceFirst = (text, regex, repl) => {
  const m = text.match(regex)
  if (!m) return null
  return text.slice(0, m.index) + repl(m[0]) + text.slice(m.index + m[0].length)
}
/** 精确子串替换，要求恰好 count 处，否则抛错。 */
const replaceExact = (text, from, to, count = 1) => {
  const n = text.split(from).length - 1
  if (n !== count) throw new Error(`anchor count ${n} != ${count}: ${from}`)
  return text.split(from).join(to)
}

/**
 * 算出一次升版的全部改动，不写盘。
 * @returns {{ current: string, target: string, files: { file: string, text: string, notes: string[] }[] }}
 */
export function planBump(root, targetRaw) {
  const target = String(targetRaw || '').trim().replace(/^V/, '')
  if (!semver(target)) throw new Error(`目标版本格式不对：${targetRaw}（要 V5.0.24 或 5.0.24）`)
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
  const current = pluginVersion(read('package.json'))
  if (!semver(current)) throw new Error(`根 package.json 读不出现行版本：${current}`)
  if (cmp(target, current) <= 0) throw new Error(`目标 ${target} 不高于现行 ${current}`)
  const files = []
  const push = (file, text, notes) => files.push({ file, text, notes })

  // 1. 根 package.json
  {
    const file = 'package.json'
    push(file, replaceExact(read(file), `"version": "${current}"`, `"version": "${target}"`), [`版本 ${current} → ${target}`])
  }
  // 2. package-lock.json 两处（按位置）
  {
    const file = 'package-lock.json', text = read(file)
    const topRe = /^  "version": "([^"]+)",(?=\r?\n)/m
    const top = text.match(topRe)
    if (!top) throw new Error('package-lock.json：找不到顶层 version 行')
    const at = text.indexOf('\n    "": {')
    if (at < 0) throw new Error('package-lock.json：找不到 packages[""] 块')
    const head = text.slice(0, at), rest = text.slice(at)
    const rootRe = /^      "version": "([^"]+)",(?=\r?\n)/m
    const rootPkg = rest.match(rootRe)
    if (!rootPkg) throw new Error('package-lock.json：packages[""] 块里找不到 version 行')
    const next = replaceFirst(text, topRe, () => `  "version": "${target}",`)
    const out = next.slice(0, at) + replaceFirst(next.slice(at), rootRe, () => `      "version": "${target}",`)
    push(file, out, [`顶层版本 ${top[1]} → ${target}`, `packages[""] 版本 ${rootPkg[1]} → ${target}`])
  }
  // 3. 绘梦 kicker
  {
    const file = 'plugins/gaea-dream/client/index.tsx'
    push(file, replaceExact(read(file), `CREATIVE STUDIO · V${current}`, `CREATIVE STUDIO · V${target}`), [`kicker V${current} → V${target}；随后从仓库根重建 lib/client.js`])
  }
  // 4. 众神殿 ACP clientInfo
  {
    const file = 'plugins/gaea-pantheon/lib/pantheon/runner.js'
    push(file, replaceExact(read(file), `name: 'Gaea Pantheon', version: '${current}'`, `name: 'Gaea Pantheon', version: '${target}'`), [`clientInfo version ${current} → ${target}`])
  }
  // 5. 两个插件的 package.json patch +1
  for (const name of ['gaea-dream', 'gaea-pantheon']) {
    const file = `plugins/${name}/package.json`, text = read(file)
    const old = pluginVersion(text)
    if (!semver(old)) throw new Error(`${file} 读不出现行版本：${old}`)
    const next = bumpPatch(old)
    push(file, replaceExact(text, `"version": "${old}"`, `"version": "${next}"`), [`${name} ${old} → ${next}（patch）`])
  }
  return { current, target, files }
}

export function applyBump(root, plan) {
  for (const f of plan.files) fs.writeFileSync(path.join(root, f.file), f.text)
}

const PROSE_CHECKLIST = [
  '根 AGENTS.md：「当前分支」行换成新版本线（发布线摘要 + 发布记录路径），上一线降为「上一发布线」；顶部加新的「当前交接」段',
  '.gaea/AGENTS.md：头部「当前发布线」',
  'README.md：「当前版本」段（V5.0.20～22 漏更过三版）与「当前方向」日期',
  '.gaea/progress.md：发版节',
  'docs/gaea-v5.0.N-release-notes-<日期>.md：新写（卷首 / 各批内容 / 随包配置现状 / 验证 / 待用户）',
  '全树扫残留：git grep "5.0.<上一版>" -- . ":!docs/gaea-v5.0.*-release-notes-*" ":!.gaea/progress.md"（历史笔记里的旧版本号不算）',
]

function main(argv) {
  const target = argv.find((a) => !a.startsWith('--'))
  if (!target) { console.error('用法：node scripts/release/bump-version.mjs V5.0.<N> [--dry] [--no-build] | --self-test'); return 2 }
  const plan = planBump(ROOT, target)
  for (const f of plan.files) {
    console.log(f.file)
    for (const n of f.notes) console.log(`  - ${n}`)
  }
  if (argv.includes('--dry')) { console.log(`（--dry：不写盘）${plan.current} → ${plan.target}`); return 0 }
  applyBump(ROOT, plan)
  console.log(`applied ${plan.files.length} files：${plan.current} → ${plan.target}`)
  if (!argv.includes('--no-build')) {
    const out = execFileSync(process.execPath, ['plugins/gaea-dream/build.mjs'], { cwd: ROOT, encoding: 'utf8' })
    process.stdout.write(out.split('\n').slice(-2).join('\n') + '\n')
  }
  console.log('\n散文侧还要手改（脚本不动）：')
  for (const line of PROSE_CHECKLIST) console.log(`  - ${line}`)
  return 0
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gaea-bump-selftest-'))
  const write = (file, text) => { const p = path.join(dir, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text) }
  const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8')
  const FILES = ['package.json', 'package-lock.json', 'plugins/gaea-dream/client/index.tsx', 'plugins/gaea-pantheon/lib/pantheon/runner.js', 'plugins/gaea-dream/package.json', 'plugins/gaea-pantheon/package.json']
  const snap = () => JSON.stringify(Object.fromEntries(FILES.map((f) => [f, read(f)])))
  // 锁文件故意让旧值停在 5.0.21（现行 5.0.23）——按位置找才改得到；依赖条目里的 5.0.21 不能被动
  const lock = ['{', '  "name": "gaea",', '  "version": "5.0.21",', '  "lockfileVersion": 3,', '  "packages": {', '    "": {', '      "name": "gaea",', '      "version": "5.0.21",', '      "dependencies": {', '        "left-pad": {', '          "version": "5.0.21",', '        },', '      },', '    },', '  },', '}', ''].join('\n')
  write('package.json', '{\n  "name": "gaea",\n  "version": "5.0.23",\n}\n')
  write('package-lock.json', lock)
  write('plugins/gaea-dream/client/index.tsx', 'const KICKER = "CREATIVE STUDIO · V5.0.23";\n')
  write('plugins/gaea-pantheon/lib/pantheon/runner.js', "clientInfo: { name: 'Gaea Pantheon', version: '5.0.23' },\n")
  write('plugins/gaea-dream/package.json', '{\n  "name": "gaea-dream",\n  "version": "1.5.1",\n}\n')
  write('plugins/gaea-pantheon/package.json', '{\n  "name": "gaea-pantheon",\n  "version": "1.6.1",\n}\n')
  let pass = 0
  const check = (ok, what) => { if (!ok) throw new Error('self-test FAIL: ' + what); pass++ }
  const throws = (fn) => { try { fn(); return false } catch { return true } }

  const before = snap()
  const plan = planBump(dir, 'V5.0.24')
  const text = Object.fromEntries(plan.files.map((f) => [f.file, f.text]))
  check(plan.files.length === 6, '六份文件')
  check(text['package.json'].includes('"version": "5.0.24"'), '根 package.json')
  const lines = text['package-lock.json'].split('\n')
  check(lines[2] === '  "version": "5.0.24",', '锁文件顶层（旧值 5.0.21 也改到）')
  check(lines[7] === '      "version": "5.0.24",', '锁文件 packages[""]')
  check(lines[10] === '          "version": "5.0.21",', '锁文件依赖条目不动')
  check(text['plugins/gaea-dream/client/index.tsx'].includes('CREATIVE STUDIO · V5.0.24'), 'kicker')
  check(text['plugins/gaea-pantheon/lib/pantheon/runner.js'].includes("version: '5.0.24'"), 'clientInfo')
  check(text['plugins/gaea-dream/package.json'].includes('"version": "1.5.2"'), 'dream patch')
  check(text['plugins/gaea-pantheon/package.json'].includes('"version": "1.6.2"'), 'pantheon patch')
  check(snap() === before, 'planBump 不写盘')
  check(text['package-lock.json'].split('\n').length === lock.split('\n').length, '锁文件行数不变')
  applyBump(dir, plan)
  check(FILES.every((f) => read(f) === text[f]), 'applyBump 落盘 = 计划')
  check(throws(() => planBump(dir, 'V5.0.24')), '再升同一版应拒绝（已是 5.0.24）')
  check(throws(() => planBump(dir, 'V5.0.23')), '往回升应拒绝')
  check(throws(() => planBump(dir, 'banana')), '版本格式不对应拒绝')
  // 反例：kicker 缺锚点 → 整批抛错、盘上零改动
  write('plugins/gaea-dream/client/index.tsx', 'const KICKER = "something else";\n')
  const broken = snap()
  check(throws(() => planBump(dir, 'V5.0.25')), '缺锚点应抛错')
  check(snap() === broken, '缺锚点时盘上零改动')
  // 反例：锁文件缺 packages[""] 块 → 抛错
  write('plugins/gaea-dream/client/index.tsx', 'const KICKER = "CREATIVE STUDIO · V5.0.24";\n')
  write('package-lock.json', '{\n  "name": "gaea",\n  "version": "5.0.24",\n}\n')
  check(throws(() => planBump(dir, 'V5.0.25')), '锁文件缺 packages[""] 应抛错')
  fs.rmSync(dir, { recursive: true, force: true })
  console.log(`bump-version self-test OK（${pass} 项）`)
  return 0
}

const argv = process.argv.slice(2)
process.exit(argv.includes('--self-test') ? selfTest() : main(argv))
