#!/usr/bin/env node
// gaea-selfevo-resolve.mjs — 把一批处置结论回写进反馈池（home/storages/gaea-selfevo/model/<id>.json）。
// （2027-01-01 由 gaea-feedback-resolve.mjs 改名随插件 gaea-selfevo。）
// 夜间消化与白天批共用；别再手改 JSON——这里带三道闸：
//   ① 状态迁移白名单：只动「现行状态在 --from 里」的条目（缺省只动 new）——已冻结的
//      blocked / 待用户定的 ask 不会被顺手改掉，除非显式 --from blocked,...；
//   ② 回执里的提交号占位 {{标签}} 必须在 --commits 里给全，缺一个整批不写（免得池里
//      留下「commit undefined」）；
//   ③ 先全量校验再落盘，逐条 tmp + rename 原子写，序列化与插件 core.js 同款
//      （JSON.stringify(item, null, 2)，无尾换行）。
//
//   node scripts/gaea-selfevo-resolve.mjs --map <map.json> [--dry-run]
//        [--pool <dir>] [--from new,ask] [--commits 造价线=abc1234,文档=def5678]
//   node scripts/gaea-selfevo-resolve.mjs --self-test
//
// map.json：{ "<id>": { "status": "fixed|blocked|wontfix|ask|new", "resolution": "…{{造价线}}…" ,
//                       "append": false } }
//   append=true：不动现行 status，把 resolution 追加到既有 resolution 末尾（给待定条目补进展用）。
//   resolution 里的 {{标签}} 用 --commits 的值替换。
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_POOL = join(root, 'home', 'storages', 'gaea-selfevo', 'model')
const STATUSES = new Set(['fixed', 'blocked', 'wontfix', 'ask', 'new'])

function arg(name) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null
}
const flags = new Set(process.argv.filter((a) => a.startsWith('--')))

// apply 是纯函数式的「算出要写哪些文件」：返回 { writes:[{file,text,id,from,to}], errors:[…], tally }。
// errors 非空时调用方一个文件都不写。自测与真跑走同一份代码。
export function apply(poolDir, map, { from, commits, dryRead = readFileSync }) {
  const writes = [], errors = []
  const tally = {}
  for (const [id, spec] of Object.entries(map)) {
    const file = join(poolDir, `${id}.json`)
    let item
    try {
      item = JSON.parse(dryRead(file, 'utf8'))
    } catch {
      errors.push(`${id}: 读不到或不是 JSON（${file}）`)
      continue
    }
    if (item.id !== id) { errors.push(`${id}: 文件内 id 是 ${item.id}`); continue }
    if (!spec || typeof spec !== 'object') { errors.push(`${id}: 处置不是对象`); continue }
    const appendOnly = spec.append === true
    const to = appendOnly ? item.status : spec.status
    if (to == null || !STATUSES.has(to)) { errors.push(`${id}: status「${to}」不在 ${[...STATUSES].join('/')}`); continue }
    if (typeof spec.resolution !== 'string' || !spec.resolution.trim()) { errors.push(`${id}: resolution 为空`); continue }
    if (!from.has(item.status)) { errors.push(`${id}: 现行状态「${item.status}」不在允许迁移的 --from 里（${[...from].join(',')}）——冻结条目要动须显式 --from`); continue }
    if (!appendOnly && to === item.status && item.status !== 'new') { errors.push(`${id}: ${item.status} → ${to} 是原地打转`); continue }
    let resolution = spec.resolution
    for (const [, label] of resolution.matchAll(/\{\{([^}]+)\}\}/g)) {
      if (!commits[label]) { errors.push(`${id}: 占位 {{${label}}} 没有对应 --commits 值`); continue }
      resolution = resolution.split(`{{${label}}}`).join(commits[label])
    }
    const prev = item.status
    item.resolution = appendOnly && item.resolution ? `${item.resolution} ${resolution}` : resolution
    if (!appendOnly) item.status = to
    item.updatedAt = new Date().toISOString()
    writes.push({ file, text: JSON.stringify(item, null, 2), id, from: prev, to })
    const k = appendOnly ? `${prev}(补注)` : `${prev}→${to}`
    tally[k] = (tally[k] || 0) + 1
  }
  return { writes, errors, tally }
}

function main() {
  if (flags.has('--self-test')) return selfTest()
  const mapPath = arg('map')
  if (!mapPath) { console.error('用法：node scripts/gaea-feedback-resolve.mjs --map <map.json> [--dry-run] [--from new,ask] [--commits 标签=哈希,…]'); return 2 }
  const poolDir = arg('pool') || DEFAULT_POOL
  const from = new Set((arg('from') || 'new').split(',').map((s) => s.trim()).filter(Boolean))
  const commits = {}
  for (const pair of (arg('commits') || '').split(',')) {
    const [k, v] = pair.split('=').map((s) => (s || '').trim())
    if (k && v) commits[k] = v
  }
  const map = JSON.parse(readFileSync(mapPath, 'utf8'))
  const { writes, errors, tally } = apply(poolDir, map, { from, commits })
  console.log(`池 ${poolDir}`)
  console.log(`处置 ${Object.keys(map).length} 条：${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join('，') || '（无）'}`)
  for (const w of writes) console.log(`  ${w.id}: ${w.from}${w.from === w.to ? '' : ` → ${w.to}`}`)
  if (errors.length) {
    console.error(`校验不过，一个文件都没写（${errors.length} 处）：`)
    for (const e of errors) console.error(`  ✗ ${e}`)
    return 1
  }
  if (flags.has('--dry-run')) { console.log('--dry-run：没写。'); return 0 }
  for (const w of writes) {
    const tmp = `${w.file}.tmp-${process.pid}`
    writeFileSync(tmp, w.text, 'utf8')
    renameSync(tmp, w.file)
  }
  console.log(`已写 ${writes.length} 个条目。`)
  return 0
}

// 自测：临时池里验四件事——正常迁移写盘且字段序列化同款；冻结条目（不在 --from）被拒且整批不写；
// 占位缺 --commits 被拒；append 只补注不改状态。
function selfTest() {
  const dir = join(tmpdir(), `gaea-feedback-resolve-selftest-${process.pid}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const seed = (id, status, resolution = '') => writeFileSync(join(dir, `${id}.json`), JSON.stringify({ id, status, resolution, createdAt: '2026-12-27T00:00:00.000Z', updatedAt: '2026-12-27T00:00:00.000Z' }, null, 2))
  seed('a-0', 'new'); seed('b-0', 'blocked', '冻结'); seed('c-0', 'ask', '待定')
  const results = []
  const check = (label, ok) => results.push({ label, ok })

  let r = apply(dir, { 'a-0': { status: 'fixed', resolution: '修了 {{x}}' } }, { from: new Set(['new']), commits: { x: 'abc1234' } })
  check('正常迁移无错', r.errors.length === 0 && r.writes.length === 1 && r.writes[0].to === 'fixed' && r.writes[0].text.includes('修了 abc1234'))
  check('序列化无尾换行两空格缩进', r.writes[0].text === JSON.stringify(JSON.parse(r.writes[0].text), null, 2) && !r.writes[0].text.endsWith('\n'))
  check('updatedAt 被刷新', JSON.parse(r.writes[0].text).updatedAt !== '2026-12-27T00:00:00.000Z')

  r = apply(dir, { 'a-0': { status: 'fixed', resolution: 'ok' }, 'b-0': { status: 'fixed', resolution: '顺手' } }, { from: new Set(['new']), commits: {} })
  check('冻结 blocked 不在 --from 被拒', r.errors.some((e) => e.startsWith('b-0:') && /不在允许迁移/.test(e)))
  r = apply(dir, { 'a-0': { status: 'fixed', resolution: '修了 {{y}}' } }, { from: new Set(['new']), commits: { x: 'abc1234' } })
  check('占位缺值被拒', r.errors.some((e) => e.includes('{{y}}')))
  r = apply(dir, { 'c-0': { status: 'ask', append: true, resolution: 'B 路已落地。' } }, { from: new Set(['new', 'ask']), commits: {} })
  const c = r.writes[0]
  check('append 只补注不改状态', r.errors.length === 0 && JSON.parse(c.text).status === 'ask' && JSON.parse(c.text).resolution === '待定 B 路已落地。')
  r = apply(dir, { 'b-0': { status: 'blocked', resolution: '原地' } }, { from: new Set(['new', 'blocked']), commits: {} })
  check('原地打转被拒', r.errors.some((e) => e.includes('原地打转')))
  r = apply(dir, { 'zz-0': { status: 'fixed', resolution: 'x' } }, { from: new Set(['new']), commits: {} })
  check('不存在的条目被拒', r.errors.some((e) => e.startsWith('zz-0:')))

  // 真写一次（子进程跑 main），再读回核对落盘形态
  const mapFile = join(dir, 'map.json')
  writeFileSync(mapFile, JSON.stringify({ 'a-0': { status: 'fixed', resolution: '修了 {{x}}' } }))
  const p = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--map', mapFile, '--pool', dir, '--commits', 'x=abc1234'], { encoding: 'utf8' })
  const a = JSON.parse(readFileSync(join(dir, 'a-0.json'), 'utf8'))
  check('CLI 落盘生效', p.status === 0 && a.status === 'fixed' && a.resolution === '修了 abc1234')
  const p2 = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--map', mapFile, '--pool', dir], { encoding: 'utf8' })
  check('已不是 new 再写会被拒（exit 1）且文件不变', p2.status === 1 && readFileSync(join(dir, 'a-0.json'), 'utf8') === JSON.stringify(a, null, 2))

  rmSync(dir, { recursive: true, force: true })
  for (const { label, ok } of results) console.log(`  ${ok ? '✓' : '✗'} ${label}`)
  const bad = results.filter((x) => !x.ok).length
  console.log(bad ? `自测失败 ${bad} 项` : `自测通过 ${results.length} 项`)
  return bad ? 1 : 0
}

process.exit(main())
