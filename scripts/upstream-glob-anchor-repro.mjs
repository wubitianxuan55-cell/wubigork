// 上游 DSH glob 的锚定缺陷复现量具（只读：只跑 rg --files；样本树建在系统临时目录，仓库零写入）。
//
// 缺陷（2026-12-27 钉死，dsh-v0.3.0-rc.4 与当日 master 同病）：tool-fs-search 的 glob 把 rg 的
// cwd 设成「会话工作目录」（search-core.ts runRipgrep），搜索根另用 `path` 当位置参数；而带中段
// 斜杠的 --glob（gitignore 语义）按 cwd 相对路径锚定匹配。两者不是同一个根时，`图件/*.png`
// 这类「目录段/文件名」pattern 恒回 No files found——与中文无关，ASCII 目录名一样挂。
// 现场：fbmy4em0f7-0（path=…\方案\编制，pattern=图件/*.png 回 No files，目录实有 21 张图）。
//
// 用法：
//   node scripts/upstream-glob-anchor-repro.mjs            # 临时样本树，16 组对照
//   node scripts/upstream-glob-anchor-repro.mjs --field <会话cwd> <path> <pattern>
//                                                          # 真实目录只读复核（--field 之后可多组）
// rg 取仓库 node_modules/@vscode/ripgrep-win32-x64/bin/rg.exe（与上游打包的同件）。
// 预期：A/C/D/G/H 零命中，其余命中——上游哪天修了，这里的「预期」要跟着改。
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const rg = resolve(here, '..', 'node_modules', '@vscode', 'ripgrep-win32-x64', 'bin', 'rg.exe')
const VCS = ['.git', '.svn', '.hg', '.bzr', '.jj', '.sl']

// 照上游 glob.ts buildGlobCommand 拼回（path 给了就当位置参数放在 -- 之后）。
function argvFor(pattern, withPath) {
  return [
    '--no-config', '--files', `--glob=${pattern}`, '--sort=modified', '--no-ignore', '--hidden',
    ...VCS.flatMap((n) => [`--glob=!**/${n}`, `--glob=!**/${n}/**`]),
    ...(withPath ? ['--', PATH_ARG] : []),
  ]
}
let PATH_ARG = ''

function run(label, pattern, { path, cwd, expect }) {
  PATH_ARG = path ?? ''
  const argv = argvFor(pattern, path !== undefined)
  const r = spawnSync(rg, argv, { cwd, encoding: 'utf8' })
  const hits = (r.stdout || '').trim().split('\n').filter(Boolean)
  const ok = expect === undefined ? '' : hits.length > 0 === expect ? '  ✓' : '  ✗ 与预期不符'
  console.log(`${label.padEnd(44)} pattern=${JSON.stringify(pattern).padEnd(26)} path=${path === undefined ? '无  ' : path.includes(':') || path.length > 40 ? '绝对' : '相对'} cwd=${cwd === ROOT ? '=根' : cwd === ANC ? '祖先' : '异处'} → exit ${r.status}  ${hits.length} hit${ok}`)
  return hits.length
}

if (process.argv[2] === '--field') {
  // 真实目录只读复核：node … --field <会话cwd> <path> <pattern> [更多 cwd path pattern 三元组]
  const rest = process.argv.slice(3)
  for (let i = 0; i + 2 < rest.length; i += 3) {
    const [cwd, path, pattern] = rest.slice(i, i + 3)
    PATH_ARG = path
    const r = spawnSync(rg, argvFor(pattern, true), { cwd, encoding: 'utf8' })
    const n = (r.stdout || '').trim().split('\n').filter(Boolean).length
    console.log(`cwd=${cwd}  path=${path}  pattern=${pattern} → exit ${r.status}  ${n} hit`)
  }
  process.exit(0)
}

const ROOT = join(tmpdir(), 'gaea-glob-anchor-repro', '方案', '编制')
const ANC = dirname(dirname(ROOT))
for (const rel of ['图件/fig10_1_应急响应流程.png', '图件/a.png', 'assets/53c25df6.jpg', '章节/第三章.md']) {
  mkdirSync(join(ROOT, rel, '..'), { recursive: true })
  writeFileSync(join(ROOT, rel), 'x')
}
const UNRELATED = here

console.log(`rg ${spawnSync(rg, ['--version'], { encoding: 'utf8' }).stdout.split('\n')[0]}`)
console.log(`样本树 ${ROOT}（图件/ 两张 png、assets/ 一张 jpg、章节/ 一份 md）\n`)
console.log('— 给了 path，rg 的 cwd 在别处（上游现场形态）')
run('A 现场形态：中文目录段', '图件/*.png', { path: ROOT, cwd: UNRELATED, expect: false })
run('B 对照：无目录段', '*.png', { path: ROOT, cwd: UNRELATED, expect: true })
run('C 对照：纯 ASCII 目录段（同病）', 'assets/*.jpg', { path: ROOT, cwd: UNRELATED, expect: false })
run('D 两段中文', '编制/图件/*.png', { path: ROOT, cwd: UNRELATED, expect: false })
run('E **/ 前缀（绕法）', '**/图件/*.png', { path: ROOT, cwd: UNRELATED, expect: true })
run('F 中文文件名无目录段', '*应急*.png', { path: ROOT, cwd: UNRELATED, expect: true })
console.log('— 给了 path，rg 的 cwd 是 path 的祖先')
run('G path 绝对 + 目录段', '图件/*.png', { path: ROOT, cwd: ANC, expect: false })
run('H path 相对 + 目录段', '图件/*.png', { path: '方案\\编制', cwd: ANC, expect: false })
run('I 相对 cwd 的全路径 pattern（绕法）', '方案/编制/图件/*.png', { path: ROOT, cwd: ANC, expect: true })
console.log('— rg 的 cwd = path 本身（上游没这么做）')
run('J 无 path + 目录段', '图件/*.png', { path: undefined, cwd: ROOT, expect: true })
run('K path="." + 目录段', '图件/*.png', { path: '.', cwd: ROOT, expect: true })
console.log('— 不给 path（上游默认根 = cwd，正常）')
run('L 中文目录段', '图件/*.png', { path: undefined, cwd: ROOT, expect: true })
