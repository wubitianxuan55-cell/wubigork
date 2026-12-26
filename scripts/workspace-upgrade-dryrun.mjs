#!/usr/bin/env node
// workspace-upgrade-dryrun.mjs — 改文件树之后的存量升级预演：把一个真实工作空间的**骨架**
// 拷到系统临时目录（目录结构照搬；AGENTS.md 与 项目文件台账.md 原文拷贝；其余文件用同名
// 占位桩代替），拿工作树上的 gaea-workspace 跑一遍 ensureWorkspace，报告到底动了什么。
// 源目录全程只读，沙箱跑完即删——「只增目录、不搬文件、不动台账与用户 Notes」在真实形状的
// 工作空间上过一遍，比只看临时目录里的回归踏实（2026-12-26 文件树重设计首跑：丰宁皮革 /
// 太化南厂 / 葫芦岛三个现场各新增 22～26 个目录、只少了空的 聊天/、三千多个桩一个没动）。
//
//   node scripts/workspace-upgrade-dryrun.mjs <工作空间路径> [模式,模式] [--keep]
//     模式缺省 cost,proposal（造价与方案同一工作空间并存是常态）；--keep 保留沙箱并打印路径
//
// 退出码：0=预演跑通；1=有文件被动了 / 台账或用户 Notes 变了 / 规范块没换到现行版本。
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const keep = args.includes('--keep')
const [src, modes = 'cost,proposal'] = args.filter((a) => !a.startsWith('--'))
if (!src || !existsSync(src)) { console.error('用法: node scripts/workspace-upgrade-dryrun.mjs <工作空间路径> [模式,模式] [--keep]'); process.exit(2) }
const ws = await import(pathToFileURL(join(root, 'plugins/gaea-workspace/lib/index.js')).href)
const V = ws.CONVENTIONS_VERSION

const box = mkdtempSync(join(tmpdir(), 'gaea-ws-upgrade-'))
const posix = (p) => p.split('\\').join('/')
const stubs = new Set()
let dirs = 0, copied = 0
// 骨架拷贝：目录全建；两份小文件拷原文；其余落占位桩（内容=原相对路径，核对「没被搬」用）。
const walk = (from, to) => {
  mkdirSync(to, { recursive: true }); dirs++
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const f = join(from, e.name), t = join(to, e.name)
    if (e.isDirectory()) { walk(f, t); continue }
    if (e.name === 'AGENTS.md' || e.name === '项目文件台账.md') { cpSync(f, t); copied++; continue }
    writeFileSync(t, `STUB ${posix(relative(src, f))}\n`, 'utf8'); stubs.add(posix(relative(box, t)))
  }
}
walk(src, box)
const listAll = (dir) => { const out = []; const w = (d, rel) => { for (const e of readdirSync(d, { withFileTypes: true })) { const r = rel ? `${rel}/${e.name}` : e.name; if (e.isDirectory()) { out.push(r + '/'); w(join(d, e.name), r) } else out.push(r) } }; w(dir, ''); return out.sort() }
const markers = (text) => (text.match(/<!-- gaea:conventions v\d+ mode=[a-z]+ -->/g) || []).map((m) => m.match(/v\d+ mode=[a-z]+/)[0])
// 规范块之外的内容（用户自己写的 Notes 等）——块可以换、壳必须一字不变。
const outside = (text) => text.replace(/<!-- gaea:conventions v\d+ mode=[a-z]+ -->[\s\S]*?<!-- \/gaea:conventions -->\n*/g, '').replace(/\n{3,}/g, '\n\n')

const before = listAll(box)
const ledgerBefore = existsSync(join(box, '项目文件台账.md')) ? readFileSync(join(box, '项目文件台账.md'), 'utf8') : null
const agentsBefore = existsSync(join(box, 'AGENTS.md')) ? readFileSync(join(box, 'AGENTS.md'), 'utf8') : null
console.log(`源：${src}\n沙箱：${box}\n骨架：${dirs} 个目录、${copied} 份原文、${stubs.size} 个占位桩`)
console.log(`升级前规范块：${agentsBefore ? markers(agentsBefore).join(', ') || '（无）' : '（没有 AGENTS.md）'}`)

let bad = 0
const fail = (msg) => { bad++; console.log(`   !! ${msg}`) }
for (const mode of modes.split(',').map((m) => m.trim()).filter(Boolean)) {
  const r = ws.ensureWorkspace(box, mode, { home: join(box, '__no_home__') })
  if (!r.ok) { fail(`[${mode}] 没播种：${r.reason}`); continue }
  console.log(`\n[${mode}] 变更 ${r.changed.length} 项：`)
  for (const c of r.changed) console.log('   ' + c)
}
const after = listAll(box)
const added = after.filter((x) => !before.includes(x))
const gone = before.filter((x) => !after.includes(x))
const agentsAfter = existsSync(join(box, 'AGENTS.md')) ? readFileSync(join(box, 'AGENTS.md'), 'utf8') : null
console.log(`\n升级后规范块：${agentsAfter ? markers(agentsAfter).join(', ') || '（无）' : '（没有 AGENTS.md）'}`)
console.log(`新增 ${added.length} 项：\n   ${added.join('\n   ')}`)
console.log(`消失 ${gone.length} 项：${gone.length ? '\n   ' + gone.join('\n   ') : '（无）'}`)
for (const g of gone) if (!/\/$/.test(g)) fail(`有文件消失了：${g}`)
for (const g of gone) if (g.split('/').filter(Boolean).length > 2) fail(`消失的不只是顶层的空目录：${g}`)
for (const s of stubs) { const p = join(box, ...s.split('/')); if (!existsSync(p) || !readFileSync(p, 'utf8').startsWith('STUB ')) fail(`占位桩被动了：${s}`) }
if (ledgerBefore !== null && readFileSync(join(box, '项目文件台账.md'), 'utf8') !== ledgerBefore) fail('台账被改写了')
if (agentsBefore !== null && outside(agentsBefore) !== outside(agentsAfter ?? '')) fail('规范块之外的内容（用户 Notes）变了')
for (const mode of modes.split(',').map((m) => m.trim()).filter(Boolean)) {
  if (agentsAfter && !agentsAfter.includes(`v${V} mode=${mode}`)) fail(`[${mode}] 规范块没换到现行版本 v${V}`)
}
console.log(`\n结论：${bad ? `${bad} 处不对` : '只增目录、文件与台账没动、用户 Notes 没变、规范块已到现行版本'}`)
console.log(bad ? '预演 FAIL' : '预演 OK')
if (keep) console.log(`沙箱保留：${box}`)
else { rmSync(box, { recursive: true, force: true }); console.log('沙箱已清。') }
process.exit(bad ? 1 : 0)
