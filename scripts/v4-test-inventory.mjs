// v4-test-inventory.mjs — V4 工具测试 → V5 旁车的移植对账（按测试函数名，文件名会变：
// editfile_seek_test.go → seek_test.go）。只读。
//
//   node scripts/v4-test-inventory.mjs            全量（按 V5 包汇总 + 逐文件明细）
//   node scripts/v4-test-inventory.mjs --summary  只看按包汇总表
//   node scripts/v4-test-inventory.mjs --json     机器可读（台账脚本 v4-test-ledger.mjs 消费）
//   node scripts/v4-test-inventory.mjs <包名>     只看某个 V5 包的明细（如 workcost）
//
// 被移植进旁车的 V4 源在 PORTS 里逐项登记（V5 包 → V4 源目录与文件前缀）。没登记的 V4 源
// （宿主壳、聊天服务、agent 循环这类 V5 没有对应物的）不在对账范围。
// 判读：按函数名对得上=已移植；对不上=缺（可能是没移、也可能是移了但改了名——明细里人工核）。
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const V4 = process.env.V4_ROOT || 'C:/AI/wubigrok/internal'
const V5 = process.env.GAEA_ROOT ? process.env.GAEA_ROOT + '/sidecar' : 'C:/AI/Gaea/sidecar'

// V5 包 → [V4 相对目录, 文件名前缀正则]
//
// 边界核过（2026-12-27，按顶层函数名在 V5 sidecar 的重合度）：app/ 层这些 V4 宿主封装**没有**移植
// 进旁车，不在范围——gaea_xlsx_edit（1/10）、gaea_docx_edit（1/7）、gaea_cad（0/8）、
// gaea_office_batch_task（0/2）、gaea_workcost*（0/29、0/4）、office_runmode（0/12）、
// office_handler（0/8）、gaea_cost_search / cost_indexer / semantic_search / retrieval_eval /
// cost_library_export（≤1/11）、gaea_listdir（0/2）、gaea_verify（0/10）、gaea_diagram（只有
// Name/Description 这类接口方法名重合）。已移植的 app 封装三件在 officetools 行里：office_tools
// （30/33）、office_selection_tool（8/9）、gaea_ocr（5/7）。新移植一个 V4 源先在这里加行。
const PORTS = {
  filetools: [['gaea/tool/builtin', /^(readfile|editfile|writefile|movefile|revision|filelock|seek|bash|grep|credential_fence|sessiondir_fence)/], ['gaea/tool', /^(seek|write_scope|workspace_root)_test/]],
  officetools: [['gaea/tool/builtin', /^(md_validate|format_convert|docrender|vision|cad_ask|aifeedback|diagram_gen|chart_gen|site_plan|figure_layout)/], ['app', /^(office_com|office_tools|office_selection_tool|gaea_ocr)/]],
  diagtools: [['gaea/tool/builtin', /^(diagram_gen|chart_gen|site_plan|figure_layout|pyresolve)/]],
  proposaltools: [['gaea/tool/builtin', /^proposal/]],
  proposal: [['gaea/proposal', /.*/]],
  longdocs: [['app', /^(office_longdoc|gaea_export|docx_script_caps|bundled_skills|gaea_pdf|gaea_pptx)/]],
  costtools: [['app', /^office_cost/]],
  costlib: [['app', /^office_cost/]],
  workcost: [['gaea/workcost', /.*/]],
  vecindex: [['gaea/vecindex', /.*/]],
  retrieval: [['gaea/retrieval', /.*/]],
  db: [['gaea/db', /.*/]],
  strutil: [['gaea/strutil', /.*/]],
  wspath: [['gaea/wspath', /.*/]],
  fileutil: [['gaea/fileutil', /.*/]],
  docmd: [['docmd', /.*/]],
  vision: [['gaea/vision', /.*/]],
  characterlib: [['gaea', /^characterlib/], ['app', /^characterlib/], ['characterlib', /.*/]], // V4 瘦客户端 store 在 internal/characterlib
  wenxues: [['app', /^wenxue_/]],
  xlsxedit: [['office/xlsxedit', /.*/]],
  docxedit: [['office/docxedit', /.*/]],
  ooxml: [['office/ooxml', /.*/]],
  pptxedit: [['office/pptxedit', /.*/]],
  omml: [['office/omml', /.*/]],
  comhelper: [['office/comhelper', /.*/]],
  ocr: [['ocr', /.*/]],
  anchor: [['gaea/anchor', /.*/], ['office/anchor', /.*/]],
}

function walk(dir, out = []) {
  let entries
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return out }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git') continue
    const p = join(dir, e.name).replace(/\\/g, '/')
    if (e.isDirectory()) walk(p, out)
    else if (/_test\.go$/.test(e.name)) out.push(p)
  }
  return out
}
const testNames = (file) => [...readFileSync(file, 'utf8').matchAll(/^func (Test\w+)\(/gm)].map((m) => m[1])

const v5Index = new Map() // 测试函数名 → V5 文件
const v5ByPkg = new Map() // V5 包 → 测试函数数
for (const f of walk(V5)) {
  const parts = f.slice(V5.length + 1).split('/')
  const pkg = parts.length > 1 ? parts[parts.length - 2] : parts[0].replace(/_test\.go$/, '') // 所在目录名=包名
  const names = testNames(f)
  v5ByPkg.set(pkg, (v5ByPkg.get(pkg) || 0) + names.length)
  for (const n of names) v5Index.set(n, f)
}

const summaryOnly = process.argv.includes('--summary')
const only = process.argv.slice(2).find((a) => !a.startsWith('--'))
const table = []
for (const [pkg, sources] of Object.entries(PORTS)) {
  const seen = new Set()
  const files = []
  for (const [dir, re] of sources) {
    for (const f of walk(V4 + '/' + dir)) {
      if (seen.has(f) || !re.test(f.split('/').pop())) continue
      seen.add(f)
      files.push(f)
    }
  }
  let total = 0, have = 0
  const detail = []
  for (const f of files) {
    const names = testNames(f)
    if (!names.length) continue
    total += names.length
    const missing = names.filter((n) => !v5Index.has(n))
    have += names.length - missing.length
    detail.push({ file: f.replace(V4 + '/', ''), total: names.length, missing })
  }
  table.push({ pkg, files: detail.length, total, have, v5: v5ByPkg.get(pkg) || 0, detail })
}
table.sort((a, b) => (b.total - b.have) - (a.total - a.have))
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(table.map((r) => ({
    pkg: r.pkg,
    total: r.total,
    have: r.have,
    missing: r.detail.flatMap((d) => d.missing.map((name) => ({ file: d.file, name }))),
  }))))
  process.exit(0)
}
let T = 0, H = 0
for (const r of table) {
  T += r.total; H += r.have
  const pct = r.total ? Math.round((r.have / r.total) * 100) : 100
  if (!summaryOnly && (!only || r.pkg === only)) {
    console.log(`\n■ ${r.pkg}  V4 测试 ${r.total} / 已在 V5 ${r.have}（${pct}%）/ V5 现有测试函数 ${r.v5}`)
    for (const d of r.detail.sort((a, b) => b.missing.length - a.missing.length)) {
      const mark = d.missing.length === 0 ? '✓' : d.missing.length === d.total ? '✗' : '◐'
      console.log(`  ${mark} ${String(d.missing.length).padStart(3)}/${String(d.total).padEnd(3)}  ${d.file}${d.missing.length && d.missing.length <= 5 ? '   缺: ' + d.missing.join(', ') : ''}`)
    }
  }
}
console.log(`\n按 V5 包汇总（V4 测试 ${T} 个，已在 V5 ${H} 个 = ${Math.round((H / T) * 100)}%，缺 ${T - H} 个）`)
console.log('  包              V4测试  已移植   缺   V5现有   ')
for (const r of table) console.log(`  ${r.pkg.padEnd(14)} ${String(r.total).padStart(6)} ${String(r.have).padStart(7)} ${String(r.total - r.have).padStart(5)} ${String(r.v5).padStart(7)}`)
