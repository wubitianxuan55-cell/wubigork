// Validate the V5 profile patch layer parses and key entries are as expected.
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire('C:/AI/Gaea/node_modules/@deepseek-ai/dsh/lib/bin.js')
const yaml = require('yaml')
const doc = yaml.parse(fs.readFileSync('C:/AI/Gaea/home/profiles/web/cordis.patch.yml', 'utf8'))
console.log('patch entries:', doc.length)

const ins = doc.find((e) => e.insert)
const preset = ins.insert.find((p) => p.config && p.config.id === 'gaea-test')
console.log('gaea-test rows:', preset.config.plugins.map((p) => p.id ?? p.name).join(', '))

// 造价预设（M2.1）：persona complete 整份替换 + mcp-cost 只读旁车行
const costPreset = ins.insert.find((p) => p.config && p.config.id === 'cost')
if (!costPreset) {
  console.error('FAIL: preset-cost missing')
  process.exit(1)
}
console.log('cost rows:', costPreset.config.plugins.map((p) => p.id ?? p.name).join(', '))
const costPersona = costPreset.config.plugins.find((p) => p.id === 'persona')
if (!costPersona?.config?.prefix?.includes('mcp__gaea-cost__cost_project') || costPersona.config.prefix !== 'complete') {
  if (!costPersona?.config?.complete) {
    console.error('FAIL: cost persona must be complete:true (整份替换)')
    process.exit(1)
  }
}
// M2.7：工具面说明必须随开通状态走（八工具含 xlsx 三件套 + confirm 纪律 + 办公栈未开通如实告知）
for (const needle of ['mcp__gaea-cost__cost_project_apply', '，开放八个', 'cad_ask（读图轻形态', 'cost_library', 'confirm:true', 'xlsx_apply（对既有 .xlsx 应用操作集', 'xlsx_recalc（LibreOffice 公式重算写回缓存值——第 1 道门）', 'office_edit / format_convert / move_file 未开通', 'cost-estimation-playbook']) {
  if (!costPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: cost persona missing M2.4 tool-face note: ' + needle)
    process.exit(1)
  }
}
const mcpCost = costPreset.config.plugins.find((p) => p.id === 'mcp-cost')
if (
  !mcpCost ||
  mcpCost.config?.serverName !== 'gaea-cost' ||
  mcpCost.config?.transport !== 'stdio' ||
  mcpCost.config?.failOnStartupError !== true ||
  !mcpCost.config?.env?.GAEA_COST_DB ||
  !String(mcpCost.config?.command).endsWith('gaea-cost-sidecar.exe')
) {
  console.error('FAIL: mcp-cost row malformed (只读旁车 exe / env / failOnStartupError)')
  process.exit(1)
}
console.log('mcp-cost:', mcpCost.config.command, 'db:', mcpCost.config.env.GAEA_COST_DB)

// 方案预设（M3.2）：persona complete 整份替换 + mcp-proposal 方案旁车行
const propPreset = ins.insert.find((p) => p.config && p.config.id === 'proposal')
if (!propPreset) {
  console.error('FAIL: preset-proposal missing')
  process.exit(1)
}
console.log('proposal rows:', propPreset.config.plugins.map((p) => p.id ?? p.name).join(', '))
const propPersona = propPreset.config.plugins.find((p) => p.id === 'persona')
if (!propPersona?.config?.complete) {
  console.error('FAIL: proposal persona must be complete:true (整份替换)')
  process.exit(1)
}
// M3.2 工具面说明：六工具 + 写入闸 + 路径口径 + 未开通清单（长文 M3.4/图件 M3.3/
// 办公栈 M5/生图 M5/进度族已裁撤）+ 技能引用
for (const needle of ['mcp__gaea-proposal__proposal_save', '开放十二个', 'diagram_gen（框架图/流程图', 'chart_gen（matplotlib 统计图', 'site_plan（平面布置图', 'longdoc_manifest（章节清单', 'longdoc_build（按清单序组装', 'longdoc_verify（五门机检', 'confirm', 'proposal_search', 'proposal_read', 'proposal_update', 'proposal_delete', 'proposal_export', 'detect_headings', 'confirm:true', '建议一律给绝对路径', 'schedule_*（已裁撤', 'proposal-longform', 'soil-remediation-proposal']) {
  if (!propPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: proposal persona missing M3.2 tool-face note: ' + needle)
    process.exit(1)
  }
}
const mcpProp = propPreset.config.plugins.find((p) => p.id === 'mcp-proposal')
if (
  !mcpProp ||
  mcpProp.config?.serverName !== 'gaea-proposal' ||
  mcpProp.config?.transport !== 'stdio' ||
  mcpProp.config?.failOnStartupError !== true ||
  !mcpProp.config?.env?.GAEA_PROPOSAL_DB ||
  !String(mcpProp.config?.command).endsWith('gaea-proposal-sidecar.exe')
) {
  console.error('FAIL: mcp-proposal row malformed (旁车 exe / env / failOnStartupError)')
  process.exit(1)
}
const propSkills = propPreset.config.plugins.find((p) => p.id === 'skill-filesystem')
if (!JSON.stringify(propSkills?.config?.customSkillDirs || []).includes('gaea-proposal/skills')) {
  console.error('FAIL: proposal preset must mount plugins/gaea-proposal/skills')
  process.exit(1)
}
console.log('mcp-proposal:', mcpProp.config.command, 'db:', mcpProp.config.env.GAEA_PROPOSAL_DB)

// 文学预设（M4.2）：persona complete + mcp-wenxue 行 + 技能目录；**无命令行**（文学不挂 bash/pwsh）
const wxPreset = ins.insert.find((p) => p.config && p.config.id === 'wenxue')
if (!wxPreset) {
  console.error('FAIL: preset-wenxue missing')
  process.exit(1)
}
console.log('wenxue rows:', wxPreset.config.plugins.map((p) => p.id ?? p.name).join(', '))
const wxPersona = wxPreset.config.plugins.find((p) => p.id === 'persona')
if (!wxPersona?.config?.complete) {
  console.error('FAIL: wenxue persona must be complete:true')
  process.exit(1)
}
for (const needle of ['mcp__wenxue__wenxue_chapter_write', '开放二十一个', 'wenxue_final_write', 'wenxue_candidate_promote', 'wenxue_character_import', 'wenxue_timeline_append', 'wenxue_book_build', 'confirm=true', 'wenxue_quality_check', 'wenxue-workbench', 'novel-chapter-branches', '唯一恒守线：涉未成年角色的性内容一律禁止', '深度成人（无限制）', '建议一律给绝对路径']) {
  if (!wxPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: wenxue persona missing M4.2 note: ' + needle)
    process.exit(1)
  }
}
if (JSON.stringify(wxPreset.config.plugins).includes('tool-pwsh')) {
  console.error('FAIL: wenxue preset must NOT mount command line (tool-pwsh)')
  process.exit(1)
}
const mcpWx = wxPreset.config.plugins.find((p) => p.id === 'mcp-wenxue')
if (
  !mcpWx ||
  mcpWx.config?.serverName !== 'wenxue' ||
  mcpWx.config?.transport !== 'stdio' ||
  mcpWx.config?.failOnStartupError !== true ||
  !mcpWx.config?.env?.GAEA_WENXUE_CHARLIB_DB ||
  !String(mcpWx.config?.command).endsWith('gaea-wenxue-sidecar.exe')
) {
  console.error('FAIL: mcp-wenxue row malformed')
  process.exit(1)
}
const wxSkills = wxPreset.config.plugins.find((p) => p.id === 'skill-filesystem')
if (!JSON.stringify(wxSkills?.config?.customSkillDirs || []).includes('gaea-wenxue/skills')) {
  console.error('FAIL: wenxue preset must mount plugins/gaea-wenxue/skills')
  process.exit(1)
}
console.log('mcp-wenxue:', mcpWx.config.command, 'charlib:', mcpWx.config.env.GAEA_WENXUE_CHARLIB_DB)

// preset-model 是宿主级条目（v0.3）：bindings 按预设 id 配绑定
const pm = doc.find((e) => e.id === 'preset-model' && !e.insert)
console.log('preset-model bindings:', JSON.stringify(pm?.config?.bindings))
if (!pm?.config?.bindings?.['gaea-test'] || pm.config.bindings['gaea-test'].model !== 'deepseek-chat') {
  console.error('FAIL: preset-model host entry missing or wrong')
  process.exit(1)
}
if (!pm?.config?.bindings?.cost || pm.config.bindings.cost.model !== 'deepseek-chat') {
  console.error('FAIL: preset-model bindings.cost missing')
  process.exit(1)
}
if (!pm?.config?.bindings?.proposal || pm.config.bindings.proposal.model !== 'deepseek-chat') {
  console.error('FAIL: preset-model bindings.proposal missing (M3.2)')
  process.exit(1)
}
if (!pm?.config?.bindings?.wenxue || pm.config.bindings.wenxue.model !== 'deepseek-chat') {
  console.error('FAIL: preset-model bindings.wenxue missing (M4.2)')
  process.exit(1)
}

// dsh-ops 必须处于有意禁用（挂起等上游）
const ops = doc.filter((e) => e.id === 'dsh-ops')
console.log('dsh-ops entries:', ops.length, 'disabled:', ops.map((o) => !!o.disabled).join(','))
if (ops.length !== 1 || !ops[0].disabled) {
  console.error('FAIL: dsh-ops should be exactly one disabled (suspended) entry')
  process.exit(1)
}
// ── M6 产物 / 插图 ──
// 三个板块预设都挂产物交付卡（present）：模型正式交付产出文件时在回合尾部出卡片，
// 与右栏「产物」页签同看。
for (const [label, target] of [['cost', costPreset], ['proposal', propPreset], ['wenxue', wxPreset]]) {
  if (target.config.plugins.find((p) => p.id === 'present')?.name !== '@deepseek-ai/dsh-tool-present') {
    console.error('FAIL: preset-' + label + ' must mount present (@deepseek-ai/dsh-tool-present)')
    process.exit(1)
  }
}
// 会话侧生图挂在文学预设的插件清单里（tools 是 agent 作用域服务，根级挂不上）
if (wxPreset.config.plugins.find((p) => p.id === 'gaea-imagegen')?.name !== 'gaea-imagegen') {
  console.error('FAIL: preset-wenxue must mount gaea-imagegen (image_gen)')
  process.exit(1)
}
if (ins.insert.some((p) => p.id === 'gaea-imagegen')) {
  console.error('FAIL: gaea-imagegen must NOT be a root entry (挂预设清单)')
  process.exit(1)
}
// persona 的工具面随开通状态走：image_gen 已开通，不得再列进「未开通」
const wxPrefix = wxPersona?.config?.prefix || ''
if (/未开通（如实告知）：[^。]*image_gen/.test(wxPrefix)) {
  console.error('FAIL: wenxue persona still lists image_gen as 未开通')
  process.exit(1)
}
for (const needle of ['生图已开通：原生工具 image_gen', '带「第N章」段']) {
  if (!wxPrefix.includes(needle)) {
    console.error('FAIL: wenxue persona missing M6 image_gen note: ' + needle)
    process.exit(1)
  }
}

// ── 长期记忆（2026-12-13 社区件 dsh-nebula-memory + nebula-memory-mcp）──
// 五预设都挂 agent-memory MCP 行：双面同源（与面板服务同一数据目录）+
// WATCH_EXTERNAL_WRITES；业务三预设 DEFAULT_NAMESPACE 子库，chat/standard 个人默认库；
// failOnStartupError 必须 false（记忆属增强面，起不来不拖死会话）。
const chatPresetRow = doc.find((e) => e.id === 'preset-chat')
const stdPresetRow = doc.find((e) => e.id === 'preset-standard')
for (const [label, plugins, ns] of [
  ['chat', chatPresetRow?.config?.plugins, ''],
  ['standard', stdPresetRow?.config?.plugins, ''],
  ['cost', costPreset.config.plugins, 'cost'],
  ['proposal', propPreset.config.plugins, 'proposal'],
  ['wenxue', wxPreset.config.plugins, 'wenxue'],
]) {
  const row = (plugins || []).find((p) => p.id === 'agent-memory')
  if (!row || row.config?.serverName !== 'agent-memory' || row.config?.transport !== 'stdio') {
    console.error('FAIL: preset-' + label + ' missing agent-memory MCP row')
    process.exit(1)
  }
  const env = row.config?.env || {}
  if (env.NEBULA_DATA_DIR !== 'C:\\AI\\Gaea\\home\\memory-nebula-data' || env.NEBULA_WATCH_EXTERNAL_WRITES !== '1') {
    console.error('FAIL: preset-' + label + ' agent-memory env malformed (DATA_DIR 双面同源 / WATCH_EXTERNAL_WRITES)')
    process.exit(1)
  }
  if ((env.NEBULA_DEFAULT_NAMESPACE || '') !== ns) {
    console.error('FAIL: preset-' + label + ' DEFAULT_NAMESPACE must be "' + ns + '"')
    process.exit(1)
  }
  if (row.config?.failOnStartupError !== false) {
    console.error('FAIL: preset-' + label + ' agent-memory must failOnStartupError:false (增强面不拖死会话)')
    process.exit(1)
  }
  if (!String(row.config?.command).endsWith('node.exe') || !String(row.config?.args?.[0] || '').includes('nebula-memory-mcp')) {
    console.error('FAIL: preset-' + label + ' agent-memory command malformed (runtime node + nebula-memory-mcp)')
    process.exit(1)
  }
}
console.log('agent-memory rows: 5 presets wired (cost/proposal/wenxue namespaces + chat/standard default)')
// business personas 必须带记忆口径（工具面随开通状态走）
for (const [label, persona] of [['cost', costPersona], ['proposal', propPersona], ['wenxue', wxPersona]]) {
  for (const needle of ['长期记忆已开通', 'agent-memory']) {
    if (!persona?.config?.prefix?.includes(needle)) {
      console.error('FAIL: ' + label + ' persona missing memory note: ' + needle)
      process.exit(1)
    }
  }
}
// wenxue persona 不得再写「记忆工具未装配」（记忆已接线）
if ((wxPersona?.config?.prefix || '').includes('记忆工具未装配')) {
  console.error('FAIL: wenxue persona still says 记忆工具未装配 (memory now wired)')
  process.exit(1)
}
// standard 预设=官方清单整表复刻的最小锚（delegation 组在）——防漂移断言，DSH 升级时复核
if (!stdPresetRow?.config?.plugins?.some((p) => p.id === 'delegation')) {
  console.error('FAIL: preset-standard must mirror official plugin list (delegation group present)')
  process.exit(1)
}
// profile 四处接线：bundle 清单 + 两个依赖 + 版本豁免（engines.dsh >=0.2 <0.3 vs 宿主 0.3.0-alpha.1，peer API 已核对）
const profilePkg = JSON.parse(fs.readFileSync('C:/AI/Gaea/home/profiles/web/package.json', 'utf8'))
if (!profilePkg.dsh?.profile?.bundles?.includes('dsh-nebula-memory') || !profilePkg.dependencies?.['dsh-nebula-memory'] || !profilePkg.dependencies?.['nebula-memory-mcp']) {
  console.error('FAIL: profile package.json must carry dsh-nebula-memory bundle + both memory deps')
  process.exit(1)
}
const compat = JSON.parse(fs.readFileSync('C:/AI/Gaea/home/profiles/web/compatibility.json', 'utf8'))
if (!(compat['dsh-nebula-memory@2.11.5'] || []).includes('0.3.0-alpha.1')) {
  console.error('FAIL: compatibility.json missing dsh-nebula-memory@2.11.5 exemption')
  process.exit(1)
}

console.log('patch check OK')
