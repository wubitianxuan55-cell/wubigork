// v4-test-ledger.mjs — V4 测试移植台账：对账、处置登记、守门。
//
// 规矩（2026-12-27 用户令「V4 的工具测试要一起移植过来，方便后续 V5 独立演进」）：把 V4 的
// 代码移植进旁车时，它的测试一起移——V4 测试函数名原样保留（对账按函数名，文件名可以变）。
// 确实移不了的（V4 宿主壳的接线、V5 没有对应物的功能、需要外部二进制且本机无法在测试里
// 稳定跑的）逐条登记处置，不许静默丢。
//
//   node scripts/v4-test-ledger.mjs                          报告：按包列 已移植 / 缺·无处置 / 缺·有处置
//   node scripts/v4-test-ledger.mjs <包名>                   列该包全部「缺」的测试（含处置）
//   node scripts/v4-test-ledger.mjs --set <pkg>/<TestName> <na|blocked|renamed> "<理由>" [--to <V5 测试名>]
//   node scripts/v4-test-ledger.mjs --unset <pkg>/<TestName>
//   node scripts/v4-test-ledger.mjs --budget <n>             把守门上限改成 n（只能往下调）
//   node scripts/v4-test-ledger.mjs --strict                 「缺且无处置」> budget → exit 1（verify-all 接链）
//   node scripts/v4-test-ledger.mjs --self-test              量具自测（临时 V4/V5 树 + 负向对照，不碰真台账）
//
// 处置类型：na=不适用（V4 宿主接线 / V5 无对应物 / V5 口径有意改变，理由里写清依据）；
// blocked=该移但此刻移不了（需要外部二进制、在途施工），写清卡在哪；renamed=已移植但改了名（--to 指名）。
// 台账文件 sidecar/v4-test-ledger.json：{ budget, entries: { "<pkg>/<TestName>": {status, reason, to?} } }。
// 分片：sidecar/v4-test-ledger.d/<包>.json 是同一格式的 entries 映射——并行施工各写各的分片，
// 不抢同一个文件；读取时合并（主文件优先）。--set / --unset 只动主文件。
// GAEA_ROOT 可把仓库根改指别处（自测用）；V4_ROOT 同 inventory 脚本。
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const selfPath = fileURLToPath(import.meta.url)
const root = process.env.GAEA_ROOT ? resolve(process.env.GAEA_ROOT) : join(dirname(selfPath), '..')
const ledgerPath = join(root, 'sidecar/v4-test-ledger.json')
const fragmentsDir = join(root, 'sidecar/v4-test-ledger.d')
const inventory = join(dirname(selfPath), 'v4-test-inventory.mjs')

// 主文件与分片分开读：loadMain 只读主文件（--set / --unset / --budget 只改写它）。
// 2026-12-27 第一版在这里写错过：把「合并视图」写回主文件，一句 --budget 把当时
// 199 条分片处置全抄进了主文件——自测「--set 只写主文件」钉住这个形态。
// loadLedger = 分片先落、主文件覆盖（主文件是人工定稿的口径），只读报告用。
const loadMain = () => {
  // 没有台账文件 = budget 尚未标定（首次可任意设；标定之后只能往下调）
  try { return JSON.parse(readFileSync(ledgerPath, 'utf8')) } catch { return { entries: {} } }
}
const loadShards = () => {
  const entries = {}
  try {
    for (const f of readdirSync(fragmentsDir).filter((n) => n.endsWith('.json')).sort()) {
      try { Object.assign(entries, JSON.parse(readFileSync(join(fragmentsDir, f), 'utf8')).entries || {}) } catch { /* 坏分片跳过，报告里体现为「缺·无处置」 */ }
    }
  } catch { /* 没有分片目录 */ }
  return entries
}
const loadLedger = () => { const main = loadMain(); return { ...main, entries: { ...loadShards(), ...(main.entries || {}) } } }
const saveLedger = (main) => writeFileSync(ledgerPath, JSON.stringify(main, null, 2) + '\n')

function inventoryTable() {
  const out = execFileSync(process.execPath, [inventory, '--json'], { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, GAEA_ROOT: root } })
  return JSON.parse(out)
}

const argv = process.argv.slice(2)
const flag = argv.find((a) => a.startsWith('--'))
const positional = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--to')

// 自测：临时 V4 树（docmd 三个测试）+ 临时 V5 树（只移了 TestA）+ 临时台账，把自己当子进程
// 跑各个分支。每个用例都带「必须红」的对照——量具先自证有牙。
if (flag === '--self-test') {
  const tmp = mkdtempSync(join(tmpdir(), 'v4-ledger-selftest-'))
  const V4 = join(tmp, 'v4'), G5 = join(tmp, 'v5')
  mkdirSync(join(V4, 'docmd'), { recursive: true })
  mkdirSync(join(G5, 'sidecar', 'internal', 'docmd'), { recursive: true })
  writeFileSync(join(V4, 'docmd', 'x_test.go'), 'package docmd\nfunc TestA(t *testing.T) {}\nfunc TestB(t *testing.T) {}\nfunc TestC(t *testing.T) {}\n')
  writeFileSync(join(G5, 'sidecar', 'internal', 'docmd', 'a_test.go'), 'package docmd\nfunc TestA(t *testing.T) {}\n')
  const mainLedger = join(G5, 'sidecar', 'v4-test-ledger.json')
  const shardDir = join(G5, 'sidecar', 'v4-test-ledger.d')
  const run = (args) => spawnSync(process.execPath, [selfPath, ...args], { encoding: 'utf8', env: { ...process.env, V4_ROOT: V4, GAEA_ROOT: G5 } })
  const putMain = (o) => writeFileSync(mainLedger, JSON.stringify(o))
  const putShard = (o) => { mkdirSync(shardDir, { recursive: true }); writeFileSync(join(shardDir, 'docmd.json'), JSON.stringify(o)) }
  const dropShard = () => rmSync(shardDir, { recursive: true, force: true })
  const cases = []
  const check = (name, ok, r) => cases.push([name, ok, ok ? '' : `exit=${r.status}\nstdout:\n${r.stdout}\nstderr:\n${r.stderr}`])

  putMain({ budget: 1, entries: { 'docmd/TestB': { status: 'na', reason: 'V5 无对应物' } } })
  let r = run(['--strict'])
  check('缺 2、处置 1、budget 1 → 过', r.status === 0, r)
  r = run(['docmd'])
  check('按包列缺项并带处置标记', r.status === 0 && /\[na\]\s+TestB/.test(r.stdout) && /\[缺\]\s+TestC/.test(r.stdout), r)
  putShard({ entries: { 'docmd/TestC': { status: 'blocked', reason: 'from-shard' } } })
  r = run(['--strict'])
  check('分片处置并入 → 过', r.status === 0, r)
  putMain({ budget: 1, entries: { 'docmd/TestB': { status: 'na', reason: 'V5 无对应物' }, 'docmd/TestC': { status: 'blocked', reason: 'from-main' } } })
  r = run(['docmd'])
  check('主文件优先于分片', /from-main/.test(r.stdout) && !/from-shard/.test(r.stdout), r)
  dropShard()
  putMain({ budget: 1, entries: {} })
  r = run(['--strict'])
  check('负向：处置全撤 → 缺且无处置 2 > budget 1 → 红', r.status === 1 && /FAIL/.test(r.stderr), r)
  putMain({ budget: 1, entries: { 'docmd/TestB': { status: 'na', reason: 'V5 无对应物' } } })
  r = run(['--set', 'docmd/TestC', 'renamed', '改了名'])
  check('renamed 缺 --to → 拒', r.status === 2, r)
  r = run(['--set', 'docmd/TestC', 'renamed', '改了名', '--to', 'TestCPorted'])
  check('renamed 带 --to → 登记', r.status === 0 && JSON.parse(readFileSync(mainLedger, 'utf8')).entries['docmd/TestC'].to === 'TestCPorted', r)
  r = run(['--budget', '2'])
  check('负向：budget 只能往下调 → 拒', r.status === 2, r)
  r = run(['--budget', '0'])
  check('budget 下调 → 过', r.status === 0 && JSON.parse(readFileSync(mainLedger, 'utf8')).budget === 0, r)
  r = run(['--unset', 'docmd/TestC'])
  check('--unset 撤销处置', r.status === 0 && !JSON.parse(readFileSync(mainLedger, 'utf8')).entries['docmd/TestC'], r)
  // 分片在场时改写主文件：只许落主文件自己的条目，不许把分片抄进来。
  putShard({ entries: { 'docmd/TestC': { status: 'na', reason: 'from-shard' } } })
  r = run(['--set', 'docmd/TestA', 'renamed', '改了名', '--to', 'TestAPorted'])
  const savedKeys = Object.keys(JSON.parse(readFileSync(mainLedger, 'utf8')).entries).sort().join()
  check('负向：分片在场时 --set 只写主文件、不抄分片', r.status === 0 && savedKeys === 'docmd/TestA,docmd/TestB', { ...r, stdout: `主文件键=${savedKeys}\n${r.stdout}` })
  dropShard()
  r = run(['--strict'])
  check('负向：budget 0 时哪怕只缺 1 个无处置 → 红', r.status === 1, r)
  rmSync(tmp, { recursive: true, force: true })

  const bad = cases.filter(([, ok]) => !ok)
  for (const [name, ok, detail] of cases) console.log(`${ok ? '✓' : '✗'} ${name}${detail ? '\n' + detail : ''}`)
  console.log(bad.length ? `v4-test-ledger self-test: ${cases.length - bad.length} passed, ${bad.length} FAILED` : `v4-test-ledger self-test: ${cases.length} passed`)
  process.exit(bad.length ? 1 : 0)
}

if (flag === '--set' || flag === '--unset' || flag === '--budget') {
  const ledger = loadMain() // 只读主文件：写回时不许带上分片条目
  if (!ledger.entries) ledger.entries = {}
  if (flag === '--set') {
    const [key, status, reason] = positional
    if (!key || !status || !reason) { console.error('用法：--set <pkg>/<TestName> <na|blocked|renamed> "<理由>" [--to <V5 测试名>]'); process.exit(2) }
    if (!['na', 'blocked', 'renamed'].includes(status)) { console.error('status 只能是 na / blocked / renamed'); process.exit(2) }
    const to = argv[argv.indexOf('--to') + 1]
    if (status === 'renamed' && (!argv.includes('--to') || !to)) { console.error('renamed 必须 --to <V5 测试名>'); process.exit(2) }
    ledger.entries[key] = { status, reason, ...(argv.includes('--to') && to ? { to } : {}) }
    console.log(`已登记 ${key} → ${status}`)
  } else if (flag === '--unset') {
    delete ledger.entries[positional[0]]
    console.log(`已撤销 ${positional[0]}`)
  } else {
    const n = Number(positional[0])
    if (!Number.isInteger(n) || n < 0) { console.error('budget 须为非负整数'); process.exit(2) }
    if (ledger.budget !== undefined && n > ledger.budget) { console.error(`budget 只能往下调（现 ${ledger.budget}）`); process.exit(2) }
    ledger.budget = n
    console.log(`budget → ${n}`)
  }
  saveLedger(ledger)
  process.exit(0)
}

const table = inventoryTable()
const ledger = loadLedger()
const only = positional[0]
// costlib 与 costtools 映射同一组 V4 源（app/office_cost*），测试名完全相同——合计只算一份
// （别名包的行照常打印，按包看仍各有其数；按包查 costlib 时把 costtools 一并列入）。
const ALIAS_OF = { costtools: 'costlib' }
const pkgsPresent = new Set(table.map((r) => r.pkg))
let open = 0, T = 0, H = 0, openAll = 0
const rows = []
for (const r of table) {
  const undisposed = r.missing.filter((m) => !ledger.entries[`${r.pkg}/${m.name}`])
  const isTarget = r.pkg === only || (only === 'costlib' && r.pkg === 'costtools')
  if (isTarget) open = undisposed.length
  rows.push({ pkg: r.pkg, total: r.total, have: r.have, disposed: r.missing.length - undisposed.length, open: undisposed.length })
  if (isTarget && only) {
    for (const m of r.missing) {
      const e = ledger.entries[`${r.pkg}/${m.name}`]
      console.log(`  ${e ? `[${e.status}]` : '[缺]   '} ${m.name}  (${m.file})${e ? '  ' + e.reason : ''}`)
    }
  }
  const alias = ALIAS_OF[r.pkg]
  if (alias && pkgsPresent.has(alias)) continue // 别名包：合计里已由主名包计过
  T += r.total; H += r.have; openAll += undisposed.length
}
if (only) {
  const mine = rows.filter((x) => x.pkg === only || (only === 'costlib' && x.pkg === 'costtools'))
  console.log(`\n${only}：V4 测试 ${mine.reduce((a, x) => a + x.total, 0)}，已移植 ${mine.reduce((a, x) => a + x.have, 0)}，缺且无处置 ${open}`)
  process.exit(0)
}
console.log('V4 测试移植对账（按函数名；台账 sidecar/v4-test-ledger.json；合计不重复计 costtools〔与 costlib 同一组 V4 源〕）')
console.log('  包              V4测试  已移植  缺·有处置  缺·无处置')
for (const r of rows.filter((x) => x.total)) console.log(`  ${r.pkg.padEnd(14)} ${String(r.total).padStart(6)} ${String(r.have).padStart(7)} ${String(r.disposed).padStart(9)} ${String(r.open).padStart(9)}`)
console.log(`  合计 V4 测试 ${T}，已移植 ${H}（${Math.round((H / T) * 100)}%），缺且无处置 ${openAll}（守门上限 ${ledger.budget ?? 0}）`)
if (argv.includes('--strict') && openAll > (ledger.budget ?? 0)) {
  console.error(`FAIL: V4 测试「缺且无处置」${openAll} 个，超过守门上限 ${ledger.budget ?? 0}——移植 V4 代码时测试要一起移；移不了的用 v4-test-ledger.mjs --set 逐条登记处置`)
  process.exit(1)
}
