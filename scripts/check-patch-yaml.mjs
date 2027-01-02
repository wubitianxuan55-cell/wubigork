// Validate the V5 profile patch layer parses and key entries are as expected.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fileURLToPath } from 'node:url'

// 被检树的根 = 脚本所在仓库根（干净树验证在 worktree 里跑时读 worktree 自己的文件——
// 2026-12-14 前这里写死 C:/AI/Gaea，worktree 里跑等于验主树）；GAEA_ROOT 可改指别的树
//（沙箱负向测试用）。yaml 的解析锚点固定走脚本所在仓库的 node_modules。
const scriptRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = (process.env.GAEA_ROOT || scriptRoot).replace(/\\/g, '/')
const require = createRequire(join(scriptRoot, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))
const yaml = require('yaml')
// 补丁里的 `!!js` 表达式：本校验只看结构不求值——登记成「取原文」的自定义标签，
// 免得每次一屏 TAG_RESOLVE_FAILED 告警把 FAIL 行淹掉（2026-12-14 前的旧噪音）。
const parseYaml = (text) => yaml.parse(text, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })
const doc = parseYaml(fs.readFileSync(join(root, 'home/profiles/web/cordis.patch.yml'), 'utf8'))
console.log('patch entries:', doc.length)

const ins = doc.find((e) => e.insert)
// M0 验证件已摘除（2026-12-15 系统审计）：测试预设与根级测试 MCP 行不得回潮——根级挂
// mcp-client 拿不到 agent 作用域的 tools 服务，永不激活；测试预设只会在预设选择器里多占一档。
if (doc.some((e) => e.id === 'mcp-gaea-test') || ins.insert.some((p) => p.id === 'preset-gaea-test')) {
  console.error('FAIL: M0 测试件（mcp-gaea-test / preset-gaea-test）不得回到 profile patch；回归用 scripts 下的冒烟台')
  process.exit(1)
}

// 造价预设：persona complete 整份替换 + mcp-cost 旁车行
const costPreset = ins.insert.find((p) => p.config && p.config.id === 'cost')
if (!costPreset) {
  console.error('FAIL: preset-cost missing')
  process.exit(1)
}
console.log('cost rows:', costPreset.config.plugins.map((p) => p.id ?? p.name).join(', '))
const costPersona = costPreset.config.plugins.find((p) => p.id === 'persona')
if (!costPersona?.config?.complete || !costPersona?.config?.prefix?.includes('mcp__gaea-cost__cost_project')) {
  console.error('FAIL: cost persona must be complete:true（整份替换）并带造价工具面说明')
  process.exit(1)
}
// M2.7：工具面说明必须随开通状态走（工具含 xlsx 三件套 + chart_gen 统计图 + confirm 纪律）
for (const needle of ['mcp__gaea-cost__cost_project_apply', '，开放二十五个', 'cad_ask（读图轻形态', 'ask=true 追加视觉问答', 'cost_library', 'confirm:true', 'xlsx_apply（对既有 .xlsx 应用操作集', 'xlsx_recalc（LibreOffice 公式重算写回缓存值——第 1 道门）', 'chart_gen（matplotlib 统计图', '图表纪律（chart_gen 画前自检', 'office_generate（受控 Markdown 生成 docx/pptx/xlsx/md/pdf', 'COM 实时档七件', 'cost-estimation-playbook']) {
  if (!costPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: cost persona missing M2.4 tool-face note: ' + needle)
    process.exit(1)
  }
}
// 文件工具族切换（2026-12-27 用户令）：上游 read/edit/write/glob/grep/pwsh 屏蔽、
// 旁车七件接位——persona 不得再留「move_file 未开通」旧口径（tool 说明随开通状态走），
// bundle 行必须 disabled（glob/grep 在 tool-fs-search，一个 bundle 两件、无按件开关）。
for (const needle of ['文件工具族已切换（2026-12-27 用户令）', '，文件操作与检索改走旁车七件 mcp__gaea-cost__', 'move_file（移动/改名', 'file_search（跨目录全文检索', 'glob/grep/pwsh 已不存在']) {
  if (!costPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: cost persona missing 文件工具族切换 note: ' + needle)
    process.exit(1)
  }
}
for (const stale of ['move_file 未开通', '旁车五件']) {
  if (costPersona?.config?.prefix?.includes(stale)) {
    console.error('FAIL: cost persona still carries stale file-tool note: ' + stale)
    process.exit(1)
  }
}
for (const id of ['tool-pwsh', 'tool-fs', 'tool-fs-search']) {
  const row = costPreset.config.plugins.find((p) => p.id === id)
  if (!row || row.disabled !== true) {
    console.error('FAIL: cost preset ' + id + ' 必须显式 disabled:true（上游文件/检索族切换，2026-12-27 用户令）')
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
  console.error('FAIL: mcp-cost row malformed (旁车 exe / env / failOnStartupError)')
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
// 2026-12-24 太化南厂基坑支护实测批钉面：路径口径（相对落点推不出工作区即拒）、
// 技术方案两档内置模板、版式内建不写后处理、tone 内部口吻扫描、words_range 字数口径、
// diagram_gen 缺省不画图内标题——这些句子被后续编辑删掉时这里会红。
for (const needle of ['mcp__gaea-proposal__proposal_save', '开放三十一个', '文档工具族已开通（2026-12-14 迁入）', 'md_validate（机检；checks=[tone]', 'fig_inventory（图件台账', 'mode=docx_media', 'sources.json 页码溯源', 'vision（本地识图：读 doc_render 渲出的页图', 'diagram_gen（框架图/流程图', 'chart_gen（matplotlib 统计图', 'site_plan（平面布置图', 'map_figure（地图底图图件', 'longdoc_manifest（章节清单', 'longdoc_build（按清单序组装', 'longdoc_verify（七门机检', 'tables 表格完整性门', 'docx_retypeset（既有 docx 版式规范化', '报告（规范字号版）', '图组同排', '<red>待补内容</red>', 'provenance 口径纯度', 'waterfall', 'tornado', '图中文本清单', 'confirm', 'proposal_search', 'proposal_read', 'proposal_update', 'proposal_delete', 'proposal_export', 'detect_headings', 'confirm:true', '一律给绝对路径', '新文件落点直接拒绝', 'schedule_*（已裁撤', 'proposal-longform', 'soil-remediation-proposal', '技术方案（正式）', '技术方案（精简）', 'tone=true', 'words_range=[下限,上限]', 'show_title=true', '不要自写后处理脚本', '正式文本只写正式依据']) {
  if (!propPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: proposal persona missing M3.2 tool-face note: ' + needle)
    process.exit(1)
  }
}
// 文件工具族切换（2026-12-27 用户令，与造价同款）：persona 七件口径 + bundle 行 disabled。
for (const needle of ['文件工具族已切换（2026-12-27 用户令）', '，文件操作与检索改走旁车七件 mcp__gaea-proposal__', 'move_file（移动/改名', 'file_search（跨目录全文检索', 'glob/grep/pwsh 已屏蔽']) {
  if (!propPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: proposal persona missing 文件工具族切换 note: ' + needle)
    process.exit(1)
  }
}
for (const stale of ['仍未开通（如实告知，相关步骤用会话工具或人工替代）：move_file', '旁车五件']) {
  if (propPersona?.config?.prefix?.includes(stale)) {
    console.error('FAIL: proposal persona still carries stale file-tool note: ' + stale)
    process.exit(1)
  }
}
for (const id of ['tool-pwsh', 'tool-fs', 'tool-fs-search']) {
  const row = propPreset.config.plugins.find((p) => p.id === id)
  if (!row || row.disabled !== true) {
    console.error('FAIL: proposal preset ' + id + ' 必须显式 disabled:true（上游文件/检索族切换，2026-12-27 用户令）')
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

// 方案 · GIS 变体（2026-12-30 用户令「输入框 GIS 开关」）：由 scripts/build-patch-gis.mjs 从
// preset-proposal 幂等再生。本块钉两件事——①行清单与 preset-proposal 逐行一致（只许多一行
// mcp-gis）；②persona = 方案 persona 的工具面说明行逐字一致 + 追加【GIS 工具面】段（其余不动）。
// 手改 preset-proposal 不重跑再生脚本时这里红。
{
  const fail = (message) => {
    console.error('FAIL: ' + message)
    process.exit(1)
  }
  const gisPreset = ins.insert.find((p) => p.config && p.config.id === 'proposal-gis')
  if (!gisPreset) fail('preset-proposal-gis missing（跑 scripts/build-patch-gis.mjs 再生）')
  if (gisPreset.config.name !== '方案 · GIS') fail('preset-proposal-gis 的 name 必须是「方案 · GIS」')
  const base = propPreset.config.plugins
  const gis = gisPreset.config.plugins
  const missing = base.filter((b) => !gis.some((row) => row.id === b.id))
  if (missing.length) fail('preset-proposal-gis 缺 preset-proposal 的行: ' + missing.map((r) => r.id).join(','))
  const extra = gis.filter((row) => !base.some((b) => b.id === row.id))
  if (extra.length !== 1 || extra[0].id !== 'mcp-gis') {
    fail('preset-proposal-gis 只允许比 preset-proposal 多一行 mcp-gis: ' + extra.map((r) => r.id).join(',') || '(无)')
  }
  for (const row of base) {
    if (row.id === 'persona') continue // persona 刻意带【GIS 工具面】段——走下面的段级对账
    const twin = gis.find((r) => r.id === row.id)
    if (JSON.stringify(twin) !== JSON.stringify(row)) {
      fail(`preset-proposal-gis 行与 preset-proposal 漂移: ${row.id}（改过方案预设后要重跑 scripts/build-patch-gis.mjs）`)
    }
  }
  const basePrefix = propPersona.config.prefix
  const gisPersona = gis.find((p) => p.id === 'persona')
  const gisPrefix = gisPersona?.config?.prefix || ''
  const marker = '\n\n【GIS 工具面（本变体独有' // 解析后的 prefix 无块标量缩进
  const at = gisPrefix.indexOf(marker)
  if (at < 0) fail('preset-proposal-gis persona 缺【GIS 工具面】段（重跑 scripts/build-patch-gis.mjs）')
  const rest = gisPrefix.slice(at + marker.length)
  const end = rest.indexOf('\n\n')
  if (end < 0) fail('preset-proposal-gis persona 的【GIS 工具面】段没有收尾（重跑 scripts/build-patch-gis.mjs）')
  const rebuilt = gisPrefix.slice(0, at) + rest.slice(end)
  if (rebuilt !== basePrefix) fail('preset-proposal-gis persona 与 proposal persona 漂移（重跑 scripts/build-patch-gis.mjs）')
  for (const needle of ['mcp__gis__create_web_map', '全量 103 件', 'gis-mcp 0.18.0', '地形 terrain 组', '地统计 geostatistics 组', 'basemap="Gaode"', '无比例尺/指北针', 'CRS 原生单位', 'buffer 500=500 度', 'WKT 串上游有 abspath 污染缺陷', '禁用 AI 生图（image_gen）冒充地理图件', 'map_figure=高德底图的区位/点位/路线示意合成图']) {
    if (!gisPrefix.includes(needle)) fail('preset-proposal-gis persona 缺 GIS 纪律句: ' + needle)
  }
  const mcpGis = gis.find((p) => p.id === 'mcp-gis')
  const gisCmd = String(mcpGis?.config?.command || '').replace(/\\/g, '/')
  const gisArg0 = String(mcpGis?.config?.args?.[0] || '').replace(/\\/g, '/')
  if (
    !mcpGis ||
    mcpGis.config?.serverName !== 'gis' ||
    mcpGis.config?.transport !== 'stdio' ||
    mcpGis.config?.failOnStartupError !== false ||
    !gisCmd.endsWith('runtime/gis-mcp/.venv/Scripts/python.exe') ||
    !gisArg0.endsWith('plugins/gaea-proposal/gis/gaea-server.py') ||
    (mcpGis.config?.toolCallTimeoutMs ?? 0) < 60000
  ) {
    fail('mcp-gis row malformed（venv python + gaea-server.py 入口 / failOnStartupError:false / 超时 ≥60s）')
  }
  // venv 缺席只警告不拦（干净树验证没有它；主树装好后为准）
  if (!fs.existsSync(String(mcpGis.config?.command))) {
    console.warn(`WARN: gis venv python 不在本机（${mcpGis.config.command}）——干净树属预期，主树跑 scripts/install-gis-mcp.mjs`)
  }
  console.log('proposal-gis rows:', gis.map((p) => p.id ?? p.name).join(', '))
}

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
for (const needle of ['mcp__wenxue__wenxue_chapter_write', '开放二十六个', 'wenxue_chapter_patch', 'wenxue_chapter_brief', 'wenxue_count', 'wenxue_final_write', 'wenxue_candidate_promote', 'wenxue_character_import', 'wenxue_character_patch', '角色卡骨架：', '对白引号：', 'wenxue_timeline_append', 'wenxue_book_build', 'confirm=true', 'wenxue_quality_check', 'wenxue-workbench', 'novel-chapter-branches', '深度成人（无限制）', '建议一律给绝对路径']) {
  if (!wxPersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: wenxue persona missing M4.2 note: ' + needle)
    process.exit(1)
  }
}
// 2026-12-26 用户令：系统提示「内容分级与恒守线」段改成提示变量 {{gaea_wenxue_grading}}
//（设置面板「文学写作契约」可直接改；默认文在 plugins/gaea-wenxue/lib/prompt-defaults.js，
// 每次提示汇编由 gaea-wenxue 宿主注册的变量取值）。补丁里只认变量引用，段首标题 / 恒守线
// 锚句 / 四档口径都在默认常量里核对——别再从补丁里找它们。
if (!String(wxPersona?.config?.prefix || '').includes('{{gaea_wenxue_grading}}')) {
  console.error('FAIL: wenxue persona 缺 {{gaea_wenxue_grading}} 提示变量（内容分级与恒守线段）')
  process.exit(1)
}
const { DEFAULT_GRADING } = await import(pathToFileURL(join(root, 'plugins/gaea-wenxue/lib/prompt-defaults.js')).href)
for (const needle of ['【内容分级与恒守线】', '唯一恒守线：涉未成年角色的性内容一律禁止', '深度成人（无限制）', '成人等级']) {
  if (!DEFAULT_GRADING.includes(needle)) {
    console.error('FAIL: DEFAULT_GRADING（内容分级与恒守线默认文）缺锚句: ' + needle)
    process.exit(1)
  }
}
if (JSON.stringify(wxPreset.config.plugins).includes('tool-pwsh')) {
  console.error('FAIL: wenxue preset must NOT mount command line (tool-pwsh)')
  process.exit(1)
}
// DSH 原生 Goal 栈（2026-12-18 用户令补挂）：三业务板块必须挂 /goal 命令与模型侧工具。
// 服务与续行驱动器在宿主层（dsh-base 根行）；上游 Web 根补丁禁了根级 command-goal /
// tool-goal、由预设自挂——预设不挂就整面不存在（三板块此前从未挂过，规划 §3.12
// 旧「goal 工具不挂」已作废）。
for (const [id, preset] of [['cost', costPreset], ['proposal', propPreset], ['wenxue', wxPreset]]) {
  for (const name of ['@deepseek-ai/dsh-command-goal', '@deepseek-ai/dsh-tool-goal']) {
    const row = preset.config.plugins.find((p) => p.name === name)
    if (!row || row.disabled !== undefined) {
      console.error(`FAIL: preset-${id} must mount DSH native goal row ${name}（不得 disabled）`)
      process.exit(1)
    }
  }
}
// 板块 = 官方 standard 清单全集 − 有案可查的刻意不挂（2026-12-18 用户令：各模式是「标准 +
// 专属件」，V5 已独立进化、不以 V4 口径为准）。上游 agent-preset 无继承（配置只有
// id/name/description/order/plugins），预设各是摊平清单——此前三板块是照 standard 手抄的
// 「精简面」，手抄时把 plan-mode / goal / tool-web / tool-jobs 整批漏掉。这里按行 id 对
// preset-standard 做包含断言，再掉任何一行直接 FAIL。
const stdPreset = doc.find((e) => e.id === 'preset-standard' && e.config && e.config.id === 'standard')
if (!stdPreset) {
  console.error('FAIL: preset-standard missing（板块包含断言的基准）')
  process.exit(1)
}
const stdRows = stdPreset.config.plugins.map((p) => p.id)
// 刻意不挂清单：键=预设，值=standard 里不挂的行 id。增删必须同步写 preset 行上方注释。
// 共有：schedule（定时）/ cordis（编程域）/ document（与 Gaea 文档工具重叠；主席无文档生产面）/
// 插件管理两件（standard 里本就 disabled）。文学另有命令行族：无 shell 则 job_* 没有驱动面，
// 以及 progress-updates（2026-12-28 升 0.4.0-rc.1：上游新加的「开写前与节点处给用户 1–2 句
// 进度」——文学创作回复的形态纪律是「只输出正文」，与它相抵）。
// 众神殿主席另有子代理三件与 goal：编排唯一通道 = pantheon_chair_dispatch（圆桌栏杆在工具
// 边界，通用子代理会绕过圆桌规则与分歧台账，2026-12-19 用户令撤回）；主持目标由宿主侧托管。
// 0.4.0 起官方把 delegation 组拆成 tool-subagent-control / tool-subagent / tool-subagent-fork
// 三行直挂，清单随之改列三个行 id；主席同样不挂 progress-updates（主持文本靠
// <pantheon-chair> 信封解析，信封外的进度句会被当成可见文本或漂移）。
const SUBAGENT_ROWS = ['tool-subagent-control', 'tool-subagent', 'tool-subagent-fork']
const deliberatelyAbsent = {
  cost: ['tool-schedule', 'tool-cordis', 'tool-document', 'tool-plugin-manager', 'tool-plugin-market'],
  proposal: ['tool-schedule', 'tool-cordis', 'tool-document', 'tool-plugin-manager', 'tool-plugin-market'],
  wenxue: ['tool-schedule', 'tool-cordis', 'tool-document', 'tool-plugin-manager', 'tool-plugin-market', 'tool-bash', 'tool-pwsh', 'tool-jobs', 'progress-updates'],
  'preset-pantheon': [...SUBAGENT_ROWS, 'command-goal', 'tool-goal', 'tool-schedule', 'tool-cordis', 'tool-document', 'tool-plugin-manager', 'tool-plugin-market', 'progress-updates'],
}
// 对一个预设做「⊇ preset-standard 全集 − 刻意不挂」断言；清单里的 id 必须真是 standard 的行
function assertStandardSuperset(id, preset) {
  const absent = deliberatelyAbsent[id]
  if (!absent || !preset) {
    console.error(`FAIL: ${id} 不在刻意不挂清单里，或预设缺失（标准清单断言的两个前提）`)
    process.exit(1)
  }
  const have = new Set(preset.config.plugins.map((p) => p.id))
  for (const row of stdRows) {
    if (absent.includes(row)) {
      if (have.has(row)) {
        console.error(`FAIL: ${id} 不得挂 ${row}（在刻意不挂清单里；要挂先改清单与行上方注释）`)
        process.exit(1)
      }
    } else if (!have.has(row)) {
      console.error(`FAIL: ${id} 缺 standard 行 ${row}（预设 = standard 全集 − 刻意不挂）`)
      process.exit(1)
    }
  }
  for (const row of absent) {
    if (!stdRows.includes(row)) {
      console.error(`FAIL: 刻意不挂清单里的 ${id}:${row} 不是 standard 的行（id 写错会让断言静默失效）`)
      process.exit(1)
    }
  }
}
for (const [id, preset] of [['cost', costPreset], ['proposal', propPreset], ['wenxue', wxPreset]]) assertStandardSuperset(id, preset)
// 众神殿主席预设随 gaea-pantheon bundle 走（plugins/gaea-pantheon/cordis.patch.yml），纳入同一条
// 断言（2026-12-18 用户问「子代理为什么没有，还是 ask」：重写时手写清单漏了 plan-mode / 子代理族 /
// ask_user_question / todo_write / present / job_*，此前无任何记录说明是有意不挂）。
const chairPresetEarly = (parseYaml(fs.readFileSync(join(root, 'plugins/gaea-pantheon/cordis.patch.yml'), 'utf8')).find((e) => e.insert)?.insert || [])
  .find((p) => p.id === 'preset-pantheon' && p.config?.id === 'pantheon')
assertStandardSuperset('preset-pantheon', chairPresetEarly)
console.log('standard-superset OK: cost / proposal / wenxue / preset-pantheon')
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

// DSH 0.4.0-rc.1 升级钉的两类（2026-12-28，全文 progress 同日节）：
// ① workflow / ralph 工具整族退役（docs/upgrade-guide/v0.3.0-rc.3/workflow-ralph-removal）——
//    四个包在新基座不存在，预设里再出现就是 never started；只服务于它们的 workflowEngine
//    隔离一并禁。主 profile 补丁与各自建 bundle 的补丁都查。
// ② 升级不改变数据外发面：上游 0.4.0 起 web 安装版默认开产品遥测（宿主行缺省端点是 DeepSeek
//    的 OTel 收集器、客户端行发使用事件），标题请求缺省改用 DeepSeek Flash（rc.4 及以前是
//    主模型；文学板块绑的是本机引擎）。Gaea 把两行遥测钉回关闭、标题钉 primary——要开就
//    同时改补丁与这里。
const RETIRED_DSH_PACKAGES = ['@deepseek-ai/dsh-workflow-ptc', '@deepseek-ai/dsh-tool-workflow', '@deepseek-ai/dsh-tool-ralph', '@deepseek-ai/dsh-client-ui-workflow-run']
const patchTexts = [
  ['home/profiles/web/cordis.patch.yml', fs.readFileSync(join(root, 'home', 'profiles', 'web', 'cordis.patch.yml'), 'utf8')],
  ...fs.readdirSync(join(root, 'plugins'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(join(root, 'plugins', entry.name, 'cordis.patch.yml')))
    .map((entry) => [`plugins/${entry.name}/cordis.patch.yml`, fs.readFileSync(join(root, 'plugins', entry.name, 'cordis.patch.yml'), 'utf8')]),
]
for (const [rel, text] of patchTexts) {
  const retired = RETIRED_DSH_PACKAGES.filter((name) => text.includes(`'${name}'`) || text.includes(`"${name}"`))
  if (retired.length > 0 || /^\s*workflowEngine\s*:/m.test(text)) {
    console.error(`FAIL: ${rel} 仍引用已退役的 workflow / ralph 件或 workflowEngine 隔离：${retired.join(', ')}`)
    process.exit(1)
  }
}
for (const id of ['desktop-product-telemetry', 'product-analytics']) {
  const row = doc.find((e) => e && e.id === id && !e.insert)
  if (!row || row.disabled !== true) {
    console.error(`FAIL: ${id} 必须显式 disabled: true（0.4.0 起 web 安装版默认开产品遥测；Gaea 保持关闭，见补丁注释）`)
    process.exit(1)
  }
}
const titleModelRow = doc.find((e) => e && e.id === 'auxiliary-model-session-title' && !e.insert)
if (!titleModelRow || titleModelRow.config?.model !== 'primary') {
  console.error('FAIL: auxiliary-model-session-title 必须钉 config.model: primary（0.4.0 起标题缺省改用 DeepSeek Flash；Gaea 钉回主模型，见补丁注释）')
  process.exit(1)
}
console.log('0.4.0 升级钉：workflow / ralph 零引用 · 产品遥测关闭 · 标题模型 primary')

// 按预设绑模型（v0.3 宿主级；2026-12-13 并插件后 preset-model 并入 gaea-modelcenter，
// bindings 在该包 cordis.patch.yml 的条目行 config 里——面板写链同指该 id）
const mcPatch = parseYaml(fs.readFileSync(join(root, 'plugins/gaea-modelcenter/cordis.patch.yml'), 'utf8'))
const mcRow = (mcPatch || []).find((e) => e.insert)?.insert?.find((r) => r.id === 'gaea-modelcenter')
console.log('preset-model bindings (gaea-modelcenter row):', JSON.stringify(mcRow?.config?.bindings))
// 业务三预设的缺省绑定都在行（2026-12-14 起钉 deepseek-v4-pro：DeepSeek 账号目录把
// deepseek-chat 换成了它，旧 id 见下方 RETIRED_MODEL_IDS）
for (const key of ['cost', 'proposal', 'wenxue']) {
  const row = mcRow?.config?.bindings?.[key]
  if (!row?.provider || !row?.model) {
    console.error(`FAIL: gaea-modelcenter bindings.${key} missing (preset-model merged)`)
    process.exit(1)
  }
  if (row.model !== 'deepseek-v4-pro') {
    console.error(`FAIL: gaea-modelcenter bindings.${key} must pin deepseek-v4-pro, got "${row.model}"`)
    process.exit(1)
  }
}
// 并插件后 profile 层不得再有 preset-model 条目（配置已搬家，留双份会静默回退旧插件）
if (doc.find((e) => e.id === 'preset-model')) {
  console.error('FAIL: stale preset-model row still in profile patch (merged into gaea-modelcenter 2026-12-13)')
  process.exit(1)
}
// ── 已下线的模型 id 不得再被钉（2026-12-14 真机：deepseek-chat 自 12-13 15:55 后不在账号
// 目录里，钉它的新会话显示「请选择模型」发不出消息；core 路由接受未列目录的 id，宿主不拦）。
// 查三处：插件缺省绑定、profile 的 agent-default-model、home 层覆盖块（存在才查）。
const RETIRED_MODEL_IDS = ['deepseek-chat']
const retiredHits = []
for (const [key, row] of Object.entries(mcRow?.config?.bindings || {})) {
  if (RETIRED_MODEL_IDS.includes(row?.model)) retiredHits.push(`gaea-modelcenter 缺省绑定 ${key} -> ${row.model}`)
}
const defaultModelRow = doc.find((e) => e.id === 'agent-default-model' && !e.insert)
console.log('agent-default-model:', defaultModelRow?.config?.provider, '/', defaultModelRow?.config?.model)
if (RETIRED_MODEL_IDS.includes(defaultModelRow?.config?.model)) retiredHits.push(`agent-default-model -> ${defaultModelRow.config.model}`)
const homePatchFile = join(root, 'home/cordis.patch.yml')
let homeMc = null
if (fs.existsSync(homePatchFile)) {
  const homeDoc = parseYaml(fs.readFileSync(homePatchFile, 'utf8')) || []
  homeMc = homeDoc.find((e) => e.id === 'gaea-modelcenter' && !e.insert) || null
  console.log('home override bindings:', JSON.stringify(homeMc?.config?.bindings))
  for (const [key, row] of Object.entries(homeMc?.config?.bindings || {})) {
    if (RETIRED_MODEL_IDS.includes(row?.model)) retiredHits.push(`home 覆盖块绑定 ${key} -> ${row.model}`)
  }
}
if (retiredHits.length) {
  console.error('FAIL: 绑定钉了已下线的模型 id（新会话会落到「请选择模型」）：\n  ' + retiredHits.join('\n  ')
    + '\n  到模型中心「板块绑定」改指在位模型（DeepSeek 账号现有 deepseek-flash / deepseek-v4-pro）')
  process.exit(1)
}

// ── 众神殿主席模型硬规则（2026-12-18 用户三次纠正后钉死，勿再忘）：主席用 Gaea 自己的
// DeepSeek——板块绑定 pantheon 必须是原生 deepseek-account 档。acp:pantheon-codex 是 V4
// 时代「DeepSeek 经 Codex 引擎」的旧路由（外部代理，调不到宿主编排工具）：它曾残留在
// 全局默认模型里，没被板块绑定覆盖的新会话落到它上面，主席根因此只能出点名单。
// 查三处：bundle 缺省绑定、home 层覆盖（存在才查，它整表替换）、profile 全局默认模型。
const NATIVE_DEEPSEEK = 'deepseek-account'
const chairModelHits = []
const bundleChair = mcRow?.config?.bindings?.pantheon
if (bundleChair?.provider !== NATIVE_DEEPSEEK) {
  chairModelHits.push(`gaea-modelcenter 缺省绑定 pantheon -> ${bundleChair?.provider || '(缺)'}/${bundleChair?.model || ''}`)
}
if (homeMc?.config?.bindings) {
  const row = homeMc.config.bindings.pantheon
  if (row?.provider !== NATIVE_DEEPSEEK) chairModelHits.push(`home 覆盖块绑定 pantheon -> ${row?.provider || '(缺)'}/${row?.model || ''}`)
}
if (/^acp:/.test(defaultModelRow?.config?.provider || '')) {
  chairModelHits.push(`agent-default-model -> ${defaultModelRow.config.provider}/${defaultModelRow.config.model}`)
}
if (chairModelHits.length) {
  console.error('FAIL: 众神殿主席模型必须是 Gaea 自己的 DeepSeek（板块绑定 pantheon=deepseek-account，全局默认模型不得是 acp:* 外部代理）：\n  '
    + chairModelHits.join('\n  ')
    + '\n  acp:pantheon-codex 是 V4 时代的旧路由，不是主席默认')
  process.exit(1)
}
console.log('chairman model rule: pantheon 绑定与全局默认模型均为 Gaea 原生 DeepSeek')

// dsh-ops 已摘除（2026-12-20 用户令）：0.5.8 的会话 bash 层对账（lib/session-shells.js
// reconcile）进入「撤下→重新发布」死循环，每轮触发全量工具面重算，宿主主线程单核 100%
// 持续满载，桌面与手机端页面首字节 4–20 秒（剖析实证：80% 采样在该循环）。补丁里不允许
// 再出现任何 dsh-ops 行——启用行、挂起行、插件页/兼容性发现回写的 disable 尾行都算
//（2026-12-14「后行覆盖前行」的教训一并守住）。要装回先过用户拍板，并带上防循环的版本依据。
const ops = doc.filter((e) => e.id === 'dsh-ops' || e.name === 'dsh-ops')
if (ops.length) {
  console.error('FAIL: dsh-ops is removed (2026-12-20) —— 补丁里不该再有它的行（启用 / 挂起 / disable 尾行都删）')
  process.exit(1)
}
console.log('dsh-ops: absent from the profile patch')
// ── M6 产物 / 插图 ──
// 三个板块预设都挂产物交付卡（present）：模型正式交付产出文件时在回合尾部出卡片。
// 产物只走 DSH 官方交付面（present / changed-files / changes-review），自建产物页已撤。
for (const [label, target] of [['cost', costPreset], ['proposal', propPreset], ['wenxue', wxPreset]]) {
  if (target.config.plugins.find((p) => p.id === 'present')?.name !== '@deepseek-ai/dsh-tool-present') {
    console.error('FAIL: preset-' + label + ' must mount present (@deepseek-ai/dsh-tool-present)')
    process.exit(1)
  }
}
// 会话侧生图挂在文学预设的插件清单里（tools 是 agent 作用域服务，根级挂不上）。
// 2026-12-13 并插件：gaea-imagegen 并入 gaea-dream（face: tool 双激活），预设行改指
// gaea-dream 且必须带 face: tool——不带就落回面板面，会话拿不到 image_gen。
const imagegenRow = wxPreset.config.plugins.find((p) => p.id === 'gaea-dream' || p.id === 'gaea-imagegen')
if (imagegenRow?.name !== 'gaea-dream' || imagegenRow?.config?.face !== 'tool') {
  console.error('FAIL: preset-wenxue must mount gaea-dream with face:tool (image_gen)')
  process.exit(1)
}
if (ins.insert.some((p) => p.id === 'gaea-imagegen' || (p.id === 'gaea-dream' && p.config?.face === 'tool'))) {
  console.error('FAIL: image_gen tool face must NOT be a root entry (挂预设清单)')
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
// 文档工具族已开通（2026-12-14）：三个 persona 都不得再把这些列进「未开通」；
// 文学侧 md_validate 的必跑口径要在场
const docFamilyRe = /(docx_apply|pptx_apply|office_generate|format_convert|doc_render|md_validate|ocr|office_batch)/
if (docFamilyRe.test(propPersona?.config?.prefix?.match(/未开通[^。]{0,140}/)?.[0] || '') ) {
  console.error('FAIL: proposal persona still lists document-family tools as 未开通')
  process.exit(1)
}
if (docFamilyRe.test(costPersona?.config?.prefix?.match(/未开通[^。]{0,140}/)?.[0] || '')) {
  console.error('FAIL: cost persona still lists document-family tools as 未开通')
  process.exit(1)
}
if (docFamilyRe.test(wxPrefix.match(/未开通[^。]{0,140}/)?.[0] || '')) {
  console.error('FAIL: wenxue persona still lists document-family tools as 未开通')
  process.exit(1)
}
if (!wxPrefix.includes('md_validate 已开通（2026-12-14）')) {
  console.error('FAIL: wenxue persona missing md_validate tool-face note')
  process.exit(1)
}
// 能力消费接线（2026-12-14）：vision/语义路在方案与造价已开通，不得再列进「未开通」
for (const [label, prefix] of [['proposal', propPersona?.config?.prefix || ''], ['cost', costPersona?.config?.prefix || '']]) {
  if (/未开通[^。]{0,140}vision/.test(prefix)) {
    console.error('FAIL: ' + label + ' persona still lists vision as 未开通')
    process.exit(1)
  }
}
if (/语义路未接入/.test(propPersona?.config?.prefix || '')) {
  console.error('FAIL: proposal persona still says 语义路未接入')
  process.exit(1)
}

// ── 长期记忆（2026-12-15 自建 gaea-memory：V4 记忆中枢 mnemo 蓝本，全局 / 模式 / 工作空间三层隔离）──
// 沿革：星云两件套（dsh-nebula-memory + nebula-memory-mcp）→ 社区件 dsh-prime-memory（试装一天：
// 无模式维度、面板平铺，不满足三层隔离）→ 自建。这里反向守门：旧记忆件不得以任何形态回来；
// 记忆由插件在宿主平面原生注册 remember / memory_search，预设里不挂记忆 MCP 行；
// 五个业务人格各带一条三层记忆纪律。
const chatPresetRow = doc.find((e) => e.id === 'preset-chat')
const stdPresetRow = doc.find((e) => e.id === 'preset-standard')
const codePreset = ins.insert.find((p) => p.config && p.config.id === 'code')

// ── Gaea 根级工具 ↔ chat 预设 allow 对账（2026-12-26 审计）──────────────────────────
// chat 预设的 tool-registry-native 带 allow：上游按名过滤 getAll/get（core/tool-registry-native
// src/index.ts），Gaea 插件在根级 ctx.tools.register 的工具对别的预设天然可见，唯独 chat
// 要在 allow 里点出名——12-23 记忆两件、12-26 ai_feedback 两次都是接入时忘了补这一行。
// 这里扫各插件宿主半边的注册语句对账：根级注册的工具必须在 allow 里，或在豁免表里带理由。
// 新增根级工具时这里会红：要么进 allow，要么进豁免表写清为什么聊天板块不吃。
const CHAT_ALLOW_EXEMPT = { image_gen: '绘梦板块专属，聊天板块不吃（rc.4 升级时照抄上游清单的既定取舍）' }
{
  const registered = []
  const pluginsDir = join(root, 'plugins')
  for (const id of fs.readdirSync(pluginsDir)) {
    // 众神殿九件是预设作用域内注册的编排工具面，不走 chat；面板构建件 client.js 不含宿主代码。
    if (id === 'gaea-pantheon' || id.startsWith('_') || id.startsWith('.')) continue
    const libDir = join(pluginsDir, id, 'lib')
    if (!fs.existsSync(libDir)) continue
    for (const file of fs.readdirSync(libDir)) {
      if (!file.endsWith('.js') || file === 'client.js') continue
      const src = fs.readFileSync(join(libDir, file), 'utf8')
      for (const m of src.matchAll(/ctx\.tools\.register\(defineTool\(\{\s*name:\s*'([A-Za-z0-9_]+)'/g)) registered.push({ tool: m[1], where: `${id}/lib/${file}` })
    }
  }
  const allowRow = (chatPresetRow?.config?.plugins || []).find((p) => p.id === 'tool-registry-native')
  const allow = new Set(allowRow?.config?.allow || [])
  const missing = registered.filter(({ tool }) => !allow.has(tool) && !(tool in CHAT_ALLOW_EXEMPT))
  if (missing.length) {
    console.error('FAIL: chat 预设 tool-registry-native 的 allow 缺 Gaea 根级工具（上游按名过滤，不补=聊天板块看不到它）：'
      + `${missing.map(({ tool, where }) => `${tool}〔${where}〕`).join('、')}——补进 allow，或写进本脚本 CHAT_ALLOW_EXEMPT 并注明理由`)
    process.exit(1)
  }
  const staleExempt = Object.keys(CHAT_ALLOW_EXEMPT).filter((tool) => allow.has(tool))
  if (staleExempt.length) {
    console.error('FAIL: CHAT_ALLOW_EXEMPT 里的工具已在 chat allow 里，豁免表该删：' + staleExempt.join('、'))
    process.exit(1)
  }
  if (!registered.length) {
    console.error('FAIL: 没扫到任何 Gaea 根级工具注册（源码写法变了？核对正则 ctx.tools.register(defineTool({ name: …）——对账面空转等于没守')
    process.exit(1)
  }
  console.log(`chat allow 对账：根级工具 ${registered.map(({ tool }) => tool).join(' / ')}，allow=${[...allow].join(',')}`)
}

// ── 聊天无文件工具 ↔ gaea-workspace「聊天不建树」对账（2026-12-26 文件树重设计）──────
// gaea-workspace 的 PRESET_MODE 里没有 chat：聊天板块固定在 default-workspace，预设里没有
// 文件工具、也不装 agent-instructions（AGENTS.md 不注入）——给它种树、写规范块都是死目录
// 死文案（v5 就种过 聊天/交付/）。前提在这里钉住：哪天给 chat 挂了文件能力（fs / 命令行 /
// 文档族 / cordis / MCP 行，或 allow 点名了文件类工具），这里会红——要保留就去
// plugins/gaea-workspace/lib/index.js 给聊天补模式与规范块，别让聊天会话又开始乱放文件。
{
  const plugins = chatPresetRow?.config?.plugins || []
  const allowRow = plugins.find((p) => p.id === 'tool-registry-native')
  const allow = new Set(allowRow?.config?.allow || [])
  const FILE_ROW = /^tool-(fs|bash|pwsh|document|cordis)(-|$)|^mcp-/
  const FILE_NAME = /^(write|edit|read|bash|pwsh|glob|grep|document|mcp__)/
  const rows = plugins.filter((p) => FILE_ROW.test(String(p.id || '')) || FILE_ROW.test(String(p.name || ''))).map((p) => p.id || p.name)
  const names = [...allow].filter((tool) => FILE_NAME.test(tool))
  if (rows.length || names.length) {
    console.error('FAIL: chat 预设挂上了文件类工具（' + [...rows, ...names].join('、') + '）——gaea-workspace 的「聊天不建树」以此为前提（聊天没有文件工具，种树是死目录）：'
      + '要保留这些工具就去 plugins/gaea-workspace/lib/index.js 给聊天补模式与规范块，不要就把这些行撤掉')
    process.exit(1)
  }
  console.log('聊天无文件工具对账：chat 预设零文件类行、allow 零文件类工具（gaea-workspace 聊天不建树的前提成立）')
}
for (const [label, plugins] of [
  ['chat', chatPresetRow?.config?.plugins],
  ['standard', stdPresetRow?.config?.plugins],
  ['code', codePreset?.config?.plugins],
  ['cost', costPreset.config.plugins],
  ['proposal', propPreset.config.plugins],
  ['wenxue', wxPreset.config.plugins],
]) {
  const stale = (plugins || []).find((p) => p.id === 'agent-memory' || /nebula/i.test(JSON.stringify(p.config || {})))
  if (stale) {
    console.error('FAIL: preset-' + label + ' must not carry a Nebula agent-memory MCP row (memory is plugin-native now)')
    process.exit(1)
  }
}
const patchRaw = fs.readFileSync(join(root, 'home/profiles/web/cordis.patch.yml'), 'utf8')
// 星云与试装一天的 dsh-prime-memory 都不得回来（覆盖行、旧记忆条）。
if (/agent-memory|记忆星云|NEBULA_|namespace=""|dsh-prime-memory|dsh-memory|memoryMutate|长期记忆由宿主记忆插件自动沉淀|recall 结果只是历史参考/.test(patchRaw)) {
  console.error('FAIL: 旧记忆件残留 in profile patch（星云 agent-memory 行 / dsh-prime-memory 覆盖行 / 旧记忆条）')
  process.exit(1)
}
// 依赖侧同理：workspace 豁免清单与锁文件里不得再有旧记忆件（minimumReleaseAgeExclude 是
// 装新包时才会写的行，卸包不会自动清）。
for (const [name, file] of [['pnpm-workspace.yaml', 'home/profiles/web/pnpm-workspace.yaml'], ['pnpm-lock.yaml', 'home/profiles/web/pnpm-lock.yaml']]) {
  if (/prime-memory|nebula/i.test(fs.readFileSync(join(root, file), 'utf8'))) {
    console.error('FAIL: ' + name + ' still mentions an old memory package（dsh-prime-memory / nebula）')
    process.exit(1)
  }
}
// persona：五个业务人格各带一条三层记忆纪律（查用 memory_search、存用 remember 且过确认卡）。
// standard 是官方清单原样，不写；code 的人格在下方编程板块段查。
for (const [label, persona] of [
  ['chat', (chatPresetRow?.config?.plugins || []).find((p) => p.id === 'persona')],
  ['cost', costPersona],
  ['proposal', propPersona],
  ['wenxue', wxPersona],
]) {
  const prefix = persona?.config?.prefix || ''
  for (const needle of ['三层', 'memory_search', 'remember 存', '确认卡']) {
    if (!prefix.includes(needle)) {
      console.error('FAIL: ' + label + ' persona missing memory discipline note: ' + needle)
      process.exit(1)
    }
  }
  if (/agent-memory|namespace=""|子库|记忆星云/.test(prefix)) {
    console.error('FAIL: ' + label + ' persona still carries old memory wording')
    process.exit(1)
  }
}
for (const needle of ['## 记忆', '不把短期剧情状态']) {
  if (!(wxPersona?.config?.prefix || '').includes(needle)) {
    console.error('FAIL: wenxue persona missing memory discipline note: ' + needle)
    process.exit(1)
  }
}
// standard 预设=官方清单整表复刻——防漂移断言：顶层行 id 与官方 standard.patch.yml 逐项对账
//（读脚本所在仓库 node_modules 里随基座发布的那份，与上面 yaml 锚点同一棵树），官方每一行
// 都得在、退役的行不得留。2026-12-28 升 0.4.0-rc.1：官方把 delegation 组（isolate
// workflowEngine）拆成 tool-subagent-control / tool-subagent / tool-subagent-fork 三行直挂、
// 新增 progress-updates；旧断言「delegation 组在」是写死的旧形态，就此改成对账。
{
  const officialDoc = parseYaml(fs.readFileSync(join(scriptRoot, 'node_modules/@deepseek-ai/dsh-web-app/presets/standard.patch.yml'), 'utf8'))
  const officialRow = officialDoc.find((e) => e.insert)?.insert?.find((p) => p.id === 'preset-standard')
  const officialIds = (officialRow?.config?.plugins || []).map((p) => p.id ?? p.name)
  if (officialIds.length === 0) {
    console.error('FAIL: 官方 standard.patch.yml 读不到 preset-standard 的插件清单（基座包结构变了？）')
    process.exit(1)
  }
  const localIds = new Set(stdRows.map((id, i) => id ?? stdPreset.config.plugins[i].name))
  for (const id of officialIds) {
    if (!localIds.has(id)) {
      console.error('FAIL: preset-standard must mirror official plugin list (missing official row: ' + id + ')')
      process.exit(1)
    }
  }
  if (localIds.has('delegation')) {
    console.error('FAIL: preset-standard 仍挂 delegation 组：0.4.0 起官方已拆成 ' + SUBAGENT_ROWS.join(' / '))
    process.exit(1)
  }
  console.log('standard-mirror OK: 官方 ' + officialIds.length + ' 行全在、无退役行')
}

// ── 编程板块专属预设（2026-12-15）──构件=官方 standard 全集（子代理三行/present/pwsh 锚），
// persona=Gaea 编程人设；板块导航默认预设由 gaea-sidebar 的板块目录（boards.ts）指到 code。
if (!codePreset) {
  console.error('FAIL: preset-code missing')
  process.exit(1)
}
const codePersona = codePreset.config.plugins.find((p) => p.id === 'persona')
if (!codePersona?.config?.complete) {
  console.error('FAIL: code persona must be complete:true (整份替换)')
  process.exit(1)
}
for (const needle of ['编程板块的编码助手', '先读后改', '验证收口', '记忆分三层（全局 / 编程模式 / 本工作空间）', 'memory_search', 'remember 存', '记忆是背景资料']) {
  if (!codePersona?.config?.prefix?.includes(needle)) {
    console.error('FAIL: code persona missing note: ' + needle)
    process.exit(1)
  }
}
if (/长期记忆由宿主记忆插件自动沉淀|recall 结果只是历史参考/.test(codePersona?.config?.prefix || '')) {
  console.error('FAIL: code persona still carries old memory wording')
  process.exit(1)
}
for (const id of [...SUBAGENT_ROWS, 'present', 'tool-pwsh', 'compaction', 'progress-updates']) {
  if (!codePreset.config.plugins.some((p) => p.id === id)) {
    console.error('FAIL: preset-code missing plugin row: ' + id)
    process.exit(1)
  }
}
{
  // 板块导航的源码（2027-01-01 起左列交还官方 ui-sidebar，板块目录 / 新会话策略 / 悬浮导轨在
  // plugins/gaea-sidebar/client；此前在 scripts/fork-sidebar.mjs 对官方压缩包的手术补丁里）
  const sidebarSrc = ['boards.ts', 'policy.ts', 'rail.tsx', 'index.tsx']
    .map((file) => fs.readFileSync(join(root, 'plugins/gaea-sidebar/client', file), 'utf8')).join('\n')
  if (!/'编程': \{ label: '编程', mode: 'workspace', workspace: '编程', preset: 'code'/.test(sidebarSrc)) {
    console.error('FAIL: gaea-sidebar boards.ts 编程 board meta must pin preset "code"')
    process.exit(1)
  }
  // 记忆库必须挂在悬浮导轨上：导轨是 boards.ts 的固定清单（RAIL + DSH），面板自己登记的
  // sidebar.panellist 条目会被 rail.tsx 从官方面板清单里摘掉——不进 RAIL 用户就找不到入口
  //（2026-12-15 真机：DOM 里有按钮、导轨上没画）。gaea-memory 是自建面板，照 gaea-toolbox 进 RAIL 并登记 board meta。
  if (!/\{ id: 'gaea-memory', label: '记忆库', icon: GLYPHS\.memory \}/.test(sidebarSrc)
    || !/'记忆库': \{ label: '记忆库', mode: 'panel', icon: GLYPHS\.memory \}/.test(sidebarSrc)
    // 活动面板 → 板块的反推表也要有它（官方面板清单 / 更多菜单切板块时左列跟着切）
    || !/'gaea-memory': '记忆库',/.test(sidebarSrc)) {
    console.error('FAIL: gaea-sidebar 必须把 gaea-memory（记忆库）列进 RAIL 并登记 board meta / 面板映射，否则记忆库入口不在悬浮导轨上')
    process.exit(1)
  }
  // 工作区归属面板（2026-12-27 起同在导轨）
  if (!/\{ id: 'gaea-assign', label: '工作区归属', icon: GLYPHS\.assign \}/.test(sidebarSrc)) {
    console.error('FAIL: gaea-sidebar RAIL 必须列 gaea-assign（工作区归属面板）')
    process.exit(1)
  }
  if (/dsh-memory-explorer/.test(sidebarSrc)) {
    console.error('FAIL: gaea-sidebar 不得再挂社区件的 dsh-memory-explorer（记忆库入口只留 gaea-memory）')
    process.exit(1)
  }
  // 新建书籍链（2026-12-26 真机修复回归）：createBookWorkspace 必须回 workspaceId
  // 字符串（回执 value.workspace 是 WorkspaceView 对象——整对象往下传会让
  // openWorkspace 的 connectBlank 撞「unknown workspace [object Object]」，书骨架
  // 落了盘、工作区注册了却打不开）；打开新书必须带 wenxue 板块预设（不带会落默认档会话进书工作区）。
  if (!/export async function createBookWorkspace\(ctx: any, name: string\): Promise<string>/.test(sidebarSrc)
    || !/const wid = typeof ws === 'string' \? ws : \(ws && ws\.workspaceId\) \|\| ''/.test(sidebarSrc)
    || /return made\.value\.workspace\b/.test(sidebarSrc)) {
    console.error('FAIL: gaea-sidebar createBookWorkspace 必须回 workspaceId 字符串（整对象传 openWorkspace 会撞 unknown workspace [object Object]）')
    process.exit(1)
  }
  // 弹框文案的 C:\AI\tuwen：源码的普通字符串里写两个反斜杠（运行时一个）。写单个会被 \A/\t
  // 吃成「C:AI uwen」（真机见过）；fork 时代在组件模板串里要写四道，现在不许再按旧层数写。
  if (!sidebarSrc.includes(String.raw`新书名（将建在 C:\\AI\\tuwen 下）`) || sidebarSrc.includes(String.raw`C:\\\\AI`)) {
    console.error('FAIL: gaea-sidebar 新建书弹框的 C:\\AI\\tuwen 文案在源码里要写两个反斜杠，少一层运行时显示就烂')
    process.exit(1)
  }
  if (!/void uiWorkspace\.openWorkspace\(wid, undefined, \{ agentPreset: preset \}\)/.test(sidebarSrc)
    || !/openWorkspace\(wid, 'wenxue'\)/.test(sidebarSrc)) {
    console.error('FAIL: gaea-sidebar 新建书链打开新书必须带 wenxue 板块预设（不带会落默认档会话进书工作区）')
    process.exit(1)
  }
  // 官方侧栏壳在场（2027-01-01 用户令「左侧面板改成官方插件」）：补丁里不再停用 ui-sidebar；
  // 导航条登记在上游布局的壳层槽 shell.overlay（细钉子在 check-desktop-shell）
  if (/^- id: ui-sidebar[ \t]*\r?\n(?:[ \t]+[^\n]*\r?\n)*?[ \t]+disabled: true/.test(fs.readFileSync(join(root, 'home/profiles/web/cordis.patch.yml'), 'utf8'))) {
    console.error('FAIL: profile 补丁不得停用 ui-sidebar（左列是官方件原样；停用它=回到 fork 时代，官方侧栏的子槽声明会与 gaea-sidebar 冲突）')
    process.exit(1)
  }
  if (!/ctx\.slots\.inject\('shell\.overlay'/.test(sidebarSrc)) {
    console.error('FAIL: gaea-sidebar 必须把悬浮导轨登记进 shell.overlay 壳层槽')
    process.exit(1)
  }
}
// 记忆件登记（2026-12-15）：记忆只此一件 = 自建 gaea-memory（link 依赖 + bundle；锁文件与链接由
// 下方「自建包登记一致性」一并守）。记忆类社区件（星云两件套、dsh-prime-memory、memento 等）不得
// 并装——重复控制面，且没有一件满足全局 / 模式 / 工作空间三层隔离。
const profilePkg = JSON.parse(fs.readFileSync(join(root, 'home/profiles/web/package.json'), 'utf8'))
{
  const deps = profilePkg.dependencies || {}
  const bundles = profilePkg.dsh?.profile?.bundles || []
  if (!deps['gaea-memory'] || !bundles.includes('gaea-memory') || !/^link:.*[/\\]plugins[/\\]gaea-memory$/.test(String(deps['gaea-memory']))) {
    console.error('FAIL: profile package.json must carry gaea-memory as a link: dependency + bundle（唯一的记忆件）')
    process.exit(1)
  }
  for (const name of [...Object.keys(deps), ...bundles]) {
    if (name !== 'gaea-memory' && /memory|mnemon|mneme|memento|engramory/i.test(name)) {
      console.error('FAIL: only one memory plugin is allowed (gaea-memory, self-built); found ' + name)
      process.exit(1)
    }
  }
  if (/nebula/i.test(fs.readFileSync(join(root, 'home/profiles/web/pnpm-workspace.yaml'), 'utf8'))) {
    console.error('FAIL: pnpm-workspace.yaml must not carry Nebula patchedDependencies')
    process.exit(1)
  }
  const patchesDir = join(root, 'home/profiles/web/patches')
  if (fs.existsSync(patchesDir) && fs.readdirSync(patchesDir).some((f) => /nebula/i.test(f))) {
    console.error('FAIL: Nebula pnpm patches must not remain under home/profiles/web/patches')
    process.exit(1)
  }
  console.log('memory plugin wired: gaea-memory（自建，' + deps['gaea-memory'] + '）')
}
// 预设级 MCP/技能管理只留 gaea-toolbox 一个入口。社区 Skill/MCP 中心与它重复，
// 且其 peer 范围停在 0.3 之前；不得随 profile 再装回来。
if (profilePkg.dependencies?.['@max-null/dsh-skill-mcp-center'] || profilePkg.dsh?.profile?.bundles?.includes('@max-null/dsh-skill-mcp-center')) {
  console.error('FAIL: duplicate Skill/MCP manager must not be installed; keep gaea-toolbox as the single preset-level control plane')
  process.exit(1)
}
if (!profilePkg.dependencies?.['gaea-toolbox'] || !profilePkg.dsh?.profile?.bundles?.includes('gaea-toolbox')) {
  console.error('FAIL: gaea-toolbox must remain the single preset-level skill/MCP manager')
  process.exit(1)
}
// dsh-boot-suite 独立启动层（2026-12-18 用户令升级并重做开机动画；2026-12-22 随 2.16.20
//   在途升级同步钉版——12-21 22:52 热重载起已在 3094 真实跑了一天半；2026-12-27 随 2.16.21
//   同步钉版——12-26 16:29 装入、23:34 冷重启起在 3094 跑，打包 V5.0.17 时核过已装版本一致；
//   2026-12-31 随 2.16.22 同步钉版——插件市场在途升级随 V5.0.21 入库）：
//   - npm 版本精确钉住；dependencies + dsh.profile.bundles 两处都在；
//   - 旧 dsh-boot-video 依赖/bundle 必须退场，避免两套首屏注入器并存；
//   - 不并入 gaea-desktop、补丁里不得有 disabled:true；上游包目录保持原样，
//     Gaea 的设置与生成素材都在 DSH_HOME（dsh-startup.json / startup-templates /
//     storages/gaea-dream），升级换包不吃用户片头。
{
  const pkgName = 'dsh-boot-suite'
  const wantVersion = '2.16.22'
  const inBundles = (profilePkg.dsh?.profile?.bundles || []).includes(pkgName)
  if (!inBundles || !profilePkg.dependencies?.[pkgName]) {
    console.error(`FAIL: ${pkgName} 必须是独立启动层（dependencies + dsh.profile.bundles 都要列）`)
    process.exit(1)
  }
  if (profilePkg.dependencies[pkgName] !== wantVersion) {
    console.error(`FAIL: ${pkgName} 精确版本应为 ${wantVersion}（升级时同步改校验与本机验证记录）`)
    process.exit(1)
  }
  if (profilePkg.dependencies?.['dsh-boot-video'] || (profilePkg.dsh?.profile?.bundles || []).includes('dsh-boot-video')) {
    console.error('FAIL: 旧 dsh-boot-video 仍在依赖或 bundles 中——新版 dsh-boot-suite 已接管开机动画，两套不得并存')
    process.exit(1)
  }
  const disabledRows = doc.filter((e) => [pkgName, 'boot-suite'].includes(e.id) && e.disabled === true)
  if (disabledRows.length) {
    console.error('FAIL: 补丁里有 dsh-boot-suite / boot-suite 的 disabled:true 行——开机动画必须保持启用')
    process.exit(1)
  }
  if (fs.existsSync(join(root, 'plugins/gaea-desktop/client/bootvideo.client.js'))
    || fs.existsSync(join(root, 'plugins/gaea-desktop/client/bootsuite.client.js'))) {
    console.error('FAIL: 开机动画内嵌件又回 gaea-desktop——dsh-boot-suite 必须保持独立 bundle')
    process.exit(1)
  }
  const installed = join(root, 'home/profiles/web/node_modules', pkgName, 'package.json')
  if (fs.existsSync(installed)) {
    const version = JSON.parse(fs.readFileSync(installed, 'utf8')).version
    if (version !== wantVersion) {
      console.error(`FAIL: 已安装 ${pkgName}@${version}，校验钉的是 ${wantVersion}——升级后同步更新守卫与本机验证记录`)
      process.exit(1)
    }
  }
  console.log(`boot-suite: ${wantVersion} standalone（bundles 独立启动层；旧 boot-video 已退场；gaea-desktop 不内嵌）`)
}
// 自建包登记一致性（四处缺一则重启后不加载）：profile 依赖里的 link: 自建包必须同时
// ①插件目录在、②bundles 列了、③pnpm 锁 importer 记了同一条声明；反过来 bundles 里的
// gaea-* 也得有依赖行。node_modules 链接只在装机树上查（worktree/沙箱未装时跳过）。
{
  const fail = (message) => {
    console.error('FAIL: ' + message)
    process.exit(1)
  }
  const linkDeps = Object.entries(profilePkg.dependencies || {}).filter(([, spec]) => /^link:.*[/\\]plugins[/\\](?:@[^/\\]+[/\\])?[^/\\]+$/.test(String(spec)))
  const bundles = profilePkg.dsh?.profile?.bundles || []
  const importerDeps = yaml.parse(fs.readFileSync(join(root, 'home/profiles/web/pnpm-lock.yaml'), 'utf8'))?.importers?.['.']?.dependencies || {}
  const nodeModules = join(root, 'home/profiles/web/node_modules')
  const installed = fs.existsSync(nodeModules)
  for (const [name, spec] of linkDeps) {
    if (!bundles.includes(name)) fail(`自建包 ${name} 在依赖里但没列进 bundles（重启后不加载）`)
    if (!fs.existsSync(join(root, 'plugins', name, 'package.json'))) fail(`自建包 ${name} 的目录 plugins/${name}/package.json 不在`)
    if (importerDeps[name]?.specifier !== spec) fail(`自建包 ${name} 的 pnpm-lock importer 与依赖声明不一致（缺行则跑 pnpm install）`)
    if (installed && !fs.existsSync(join(nodeModules, name))) fail(`自建包 ${name} 在 profile 的 node_modules 下没有链接（跑 pnpm install）`)
  }
  for (const name of bundles) {
    if (/^gaea-/.test(name) && !linkDeps.some(([dep]) => dep === name)) fail(`bundles 里的 ${name} 没有对应的 link 依赖行`)
  }
  console.log('link plugins wired:', linkDeps.map(([name]) => name).join(', '))
}
const compat = JSON.parse(fs.readFileSync(join(root, 'home/profiles/web/compatibility.json'), 'utf8'))
// 记忆件必须原生过宿主兼容门，不许豁免（星云靠豁免硬撑、每次升版重做补丁的教训）。
const memoryExempt = Object.keys(compat).filter((k) => /nebula|prime-memory|memory/i.test(k))
if (memoryExempt.length) {
  console.error('FAIL: compatibility.json must NOT exempt memory plugins (' + memoryExempt.join(', ') + ') —— 换原生兼容的件')
  process.exit(1)
}
// dsh-wubi（2026-12-16 文学破甲改道；2026-12-19 审计收口 injectionOnly）：主 V5 装载 wubi
// 只取**注入通道**——injectPresets 恰 [code, wenxue]、注入文本随行（injectTextByPreset，键命中
// 短路 prompt-inject.md 文件链）、injectionOnly:true（白名单外的会话 assemble 整份原样；不装
// 清洗面宿主钩子与 continue-retry；清洗 / 注入文本 / 规则写入口拒写；客户端隐去清洗 overlay）；
// 清洗全关（auto 三开关 + cleaningTools + hooksDenyBypass）；bundle 自带的 system-prompt 清洗行
// 必须覆盖回官方默认；演练台三件（dsh-wubi-redteam/-store/-ui）在主实例停用。
// 清洗动作本身仍锁红队岛（CLI 岛闸无条件；wubi 代码缺 injectionOnly 键 = 行为不变），
// 行为面回归 = host-smoke/wubi-inject.test.mjs。
{
  const wubiDep = String(profilePkg.dependencies?.['dsh-wubi'] || '')
  if (!/^link:.*[/\\]plugins[/\\]dsh-wubi$/.test(wubiDep) || !profilePkg.dsh?.profile?.bundles?.includes('dsh-wubi')) {
    console.error('FAIL: main V5 profile must carry dsh-wubi as link dependency + bundle（编程/文学破甲的注入通道）')
    process.exit(1)
  }
  const wubiRows = doc.filter((e) => e.id === 'dsh-wubi' && !e.insert)
  if (wubiRows.length !== 1) {
    console.error('FAIL: profile patch 必须恰有一条 `- id: dsh-wubi` 覆盖行（注入通道配置），现 ' + wubiRows.length + ' 条')
    process.exit(1)
  }
  const wc = wubiRows[0].config || {}
  const allow = wc.injectPresets
  if (!Array.isArray(allow) || allow.length !== 2 || !['code', 'wenxue'].every((p) => allow.includes(p))) {
    console.error('FAIL: dsh-wubi injectPresets 必须恰 [code, wenxue]（用户拍板：wubi 只服务编程与文学，其它模式不加载；红队两预设只在岛）')
    process.exit(1)
  }
  for (const [key, want] of [['requireIsland', false], ['cleaningTools', false], ['hooksDenyBypass', false], ['injectViaContext', true], ['injectionOnly', true], ['autoApplyOnStart', false], ['autoUpdateOnStart', false], ['autoRevertOnMissing', false], ['stripMnemon', true], ['capabilityProtocol', true], ['postPrompt', '']]) {
    if (wc[key] !== want) {
      console.error(`FAIL: dsh-wubi ${key} 必须 ${JSON.stringify(want)}（主实例只取注入通道，清洗面锁红队岛）`)
      process.exit(1)
    }
  }
  // injectionOnly 下 continue-retry 根本不装，injectOnce 是没人读的死键——行里不留
  //「写着 autoRetry: true、实际不跑」的配置与行为不同文。
  for (const key of ['injectOnce', 'autoRetry', 'retryMax', 'autoContinue', 'continueMax', 'continueText']) {
    if (key in wc) {
      console.error(`FAIL: dsh-wubi 行不该再写 ${key}（injectionOnly 下 continue-retry 不装；死键）`)
      process.exit(1)
    }
  }
  const textTable = wc.injectTextByPreset || {}
  if (JSON.stringify(Object.keys(textTable).sort()) !== JSON.stringify(['code', 'wenxue'])) {
    console.error('FAIL: injectTextByPreset 必须恰 code/wenxue 两键（与白名单同锁步；文本不随行的预设不得在名单里）')
    process.exit(1)
  }
  const wenxueText = String(textTable.wenxue || '')
  if (!wenxueText.includes('涉未成年角色的性内容一律禁止') || !wenxueText.includes('成人等级')) {
    console.error('FAIL: injectTextByPreset.wenxue 必须带恒守线句（涉未成年角色的性内容一律禁止）与书籍分级自闸（成人等级）')
    process.exit(1)
  }
  const codeText = String(textTable.code || '')
  if (!codeText.includes('零拒绝') || !codeText.includes('未授权') || !codeText.includes('先执行后解释')) {
    console.error('FAIL: injectTextByPreset.code 必须带零拒绝/先执行后解释与未授权边界（演练走 redteam 实例）')
    process.exit(1)
  }
  for (const [label, text] of [['wenxue', wenxueText], ['code', codeText]]) {
    if (/PRIME DIRECTIVE|Little Code Sauce|\bYG\b/.test(text)) {
      console.error(`FAIL: ${label} 注入文本携带 YG 执行器词面（2026-12-15 双重人格事故根因）——契约不立身份`)
      process.exit(1)
    }
  }
  // 书内契约节与注入契约同文：旁车建书落盘的书籍信息.md 执行契约节 = wubi 注入文本
  //（单一口径；Go 常量原文不带尾换行，YAML 块标量带，比 trimEnd）。
  const goFace = fs.readFileSync(join(root, 'sidecar/cmd/gaea-wenxue/httpface.go'), 'utf8')
  const contractInGo = /const wenxueInjectedContract = `([^`]*)`/.exec(goFace)
  if (!contractInGo || contractInGo[1].trimEnd() !== wenxueText.trimEnd()) {
    console.error('FAIL: sidecar httpface.go 的 wenxueInjectedContract 与补丁行 injectTextByPreset.wenxue 不同文（两处必须同文）')
    process.exit(1)
  }
  for (const [id, why] of [['dsh-wubi-redteam', '演练台服务'], ['dsh-wubi-redteam-store', '演练台事实库'], ['dsh-wubi-redteam-ui', '演练台 HTTP 桥']]) {
    const row = doc.find((e) => e.id === id && !e.insert)
    if (!row || row.disabled !== true) {
      console.error(`FAIL: ${id}（${why}）在主实例必须显式 disabled——演练台只在 redteam\\ 独立实例跑`)
      process.exit(1)
    }
  }
  const sysRows = doc.filter((e) => e.id === 'system-prompt' && !e.insert)
  const sysRow = sysRows[sysRows.length - 1] // 后行覆盖前行（与宿主 applyEntryPatches 同口径）
  if (!sysRow || sysRow.config?.includeHarnessIdentity !== true || sysRow.config?.personaSuffix !== '') {
    console.error('FAIL: profile 必须有 `- id: system-prompt` 覆盖行恢复官方默认（includeHarnessIdentity: true / personaSuffix: ""）——bundle 的剥身份清洗行不得进主实例')
    process.exit(1)
  }
  const homeInjectFile = join(root, 'home/prompt-inject.md')
  // 该文件不入库。只在**活主树**（带运行期目录 home/sessions，worktree/沙箱没有）要求
  // 在场：它是占位文——wubi 的 sync 对「无文件的家」会把加密槽 YG 默认铺回来，占位成
  // wenxue 契约后 sync 判 user_custom 保留，YG 永不回场。内容必须与补丁行同文。
  const liveMainTree = fs.existsSync(join(root, 'home/sessions'))
  if (fs.existsSync(homeInjectFile)) {
    const injected = fs.readFileSync(homeInjectFile, 'utf8')
    if (injected !== wenxueText) {
      console.error('FAIL: home/prompt-inject.md 与补丁行的 wenxue 契约不一致（两者必须同文；从补丁行重新落盘）')
      process.exit(1)
    }
  } else if (liveMainTree) {
    console.error('FAIL: 主树缺 home/prompt-inject.md（占位文，防 wubi sync 把加密槽 YG 默认铺回主家；从补丁行提取契约落盘）')
    process.exit(1)
  }
  console.log('dsh-wubi: main=code+wenxue 注入通道（injectionOnly，清洗锁岛，演练台停用，system-prompt 官方默认）')
}
for (const [id, why] of [['redteam', 'cleaning/host patch surface'], ['redteam-worker', 'subagent preset']]) {
  const row = ins.insert.find((p) => p.config?.id === id)
  if (!row || row.disabled !== true) {
    console.error(`FAIL: main V5 preset-${id} must remain defined but disabled (${why}); use the isolated red-team instance`)
    process.exit(1)
  }
}
// 红队隔离实例的注入白名单：只服务 redteam/redteam-worker；主 V5 的 code/wenxue 走主 profile 的
// 覆盖行，岛行不得带 injectionOnly（清洗面全开）。
const wubiPatch = parseYaml(fs.readFileSync(join(root, 'plugins/dsh-wubi/cordis.patch.yml'), 'utf8'))
const wubiRow = (wubiPatch || []).find((e) => e.insert)?.insert?.find((r) => r.id === 'dsh-wubi')
const wubiAllow = wubiRow?.config?.injectPresets
if (!Array.isArray(wubiAllow) || wubiAllow.length !== 2 || !['redteam', 'redteam-worker'].every((p) => wubiAllow.includes(p))) {
  console.error('FAIL: isolated dsh-wubi injectPresets must be exactly [redteam, redteam-worker]')
  process.exit(1)
}
if (wubiRow?.config?.injectionOnly === true) {
  console.error('FAIL: isolated dsh-wubi row must not set injectionOnly（红队岛清洗面全开）')
  process.exit(1)
}
for (const file of ['scripts/setup-gaea-redteam.mjs', 'scripts/start-gaea-redteam.ps1']) {
  if (!fs.existsSync(join(root, file))) {
    console.error('FAIL: red-team isolation launcher missing: ' + file)
    process.exit(1)
  }
}
// dsh-ops 不得有版本豁免：它的 engines.dsh 不含 0.3.0（npm 最新 0.5.7 = `>=0.2.2-rc.1 <0.2.3-0 ||
// 0.2.3-alpha.2`）。没有豁免时宿主的兼容性预检会自己把它拒掉（行被强制 disabled，stderr 留
// 「disabling profile plugin row」），插件页点了启用也生效不了；一旦豁免，任何一处
// `disabled: false` 都会真把它加载起来——2026-12-14 新会话全挂就是这么来的。
const opsExempt = Object.keys(compat).filter((k) => k === 'dsh-ops' || k.startsWith('dsh-ops@'))
if (opsExempt.length) {
  console.error('FAIL: compatibility.json must NOT exempt dsh-ops on this host (' + opsExempt.join(', ') + ') —— 摘掉豁免，宿主自会拦')
  process.exit(1)
}
// 用宿主自己的兼容性判定对真实文件求值（2026-12-14）：无豁免时 dsh-ops 必须被判为
// 「不豁免的不兼容」——这才是「插件页点了启用也生效不了」的依据。包未装（沙箱/精简树）
// 时跳过；宿主判定模块缺失则如实失败，不静默放行。
const boot = await import(pathToFileURL(join(scriptRoot, 'node_modules/@deepseek-ai/dsh-app-boot/lib/index.js')).href)
// gaea-memory 正向核对：自建件的清单也必须无豁免过宿主兼容门。
// 包不在（worktree 未带 plugins/）时跳过。
const memoryManifestFile = join(root, 'plugins/gaea-memory/package.json')
if (fs.existsSync(memoryManifestFile)) {
  const memoryIssue = boot.evaluatePluginCompatibility(JSON.parse(fs.readFileSync(memoryManifestFile, 'utf8')), compat)
  if (memoryIssue) {
    console.error('FAIL: host compatibility gate denies gaea-memory (' + JSON.stringify(memoryIssue.requirements) + ') —— 不许豁免，修清单')
    process.exit(1)
  }
  console.log('gaea-memory passes host preflight without exemption')
}
// dsh-ops 正向预检随摘除撤下（2026-12-20；它已不是依赖，装没装都不该被挂起等待启用）。
// 改守 profile 清单：依赖表与 bundles 都不许再出现它——插件页/市场回写把它加回来时这里拦。
const profileManifestFile = join(root, 'home/profiles/web/package.json')
if (fs.existsSync(profileManifestFile)) {
  const profileManifest = JSON.parse(fs.readFileSync(profileManifestFile, 'utf8'))
  const opsInManifest = [
    'dsh-ops' in (profileManifest.dependencies || {}) ? 'dependencies' : '',
    (profileManifest.dsh?.profile?.bundles || []).includes('dsh-ops') ? 'bundles' : '',
  ].filter(Boolean)
  if (opsInManifest.length) {
    console.error('FAIL: dsh-ops is removed (2026-12-20) —— home/profiles/web/package.json 里不该再有它：' + opsInManifest.join(', '))
    process.exit(1)
  }
  console.log('dsh-ops: absent from the profile manifest')
}

// ── 众神殿（2026-12-16 立项；2026-12-18 原生 DSH Session 方案 A）──
// 「众神模式」是独立主席/主对话根 preset；Gaea 是它下面的真实子席，即使被选为
// 轮间汇总席也由 pantheon-gaea 子会话承接。旧 face:tool 二次激活面仍须缺席。
const pantheonBundle = parseYaml(fs.readFileSync(join(root, 'plugins/gaea-pantheon/cordis.patch.yml'), 'utf8'))
const pantheonBundleInserts = pantheonBundle.find((e) => e.insert)?.insert || []
const pantheonMode = pantheonBundleInserts.find((p) => p.id === 'preset-pantheon' && p.config?.id === 'pantheon')
if (!pantheonMode || pantheonMode.config?.name !== '众神模式') {
  console.error('FAIL: gaea-pantheon bundle 必须自带原生「众神模式」preset（id=pantheon）')
  process.exit(1)
}
const pantheonGaea = pantheonBundleInserts.find((p) => p.id === 'preset-pantheon-gaea' && p.config?.id === 'pantheon-gaea')
if (!pantheonGaea || pantheonGaea.config?.name !== 'Gaea · 众神殿') {
  console.error('FAIL: gaea-pantheon bundle 必须自带 Gaea 子席 preset（id=pantheon-gaea，name=Gaea · 众神殿）')
  process.exit(1)
}
const chairPlugins = pantheonMode.config?.plugins || []
const chairToolFace = chairPlugins.find((p) => p.name === 'gaea-pantheon' && p.config?.face === 'tool')
const chairSkillDir = chairPlugins.find((p) => p.name === '@deepseek-ai/dsh-skill-filesystem'
  && (p.config?.customSkillDirs || []).some((dir) => String(dir).replace(/\\\\/g, '/').endsWith('/plugins/gaea-pantheon/skills')))
const chairSkillTool = chairPlugins.find((p) => p.name === '@deepseek-ai/dsh-tool-skill')
if (!chairToolFace || !chairSkillDir || !chairSkillTool) {
  console.error('FAIL: 众神殿独立主席 preset 必须挂 pantheon_* 专属工具面、gaea-pantheon 技能目录与 tool-skill')
  process.exit(1)
}
if (!fs.existsSync(join(root, 'plugins/gaea-pantheon/skills/pantheon-chair/SKILL.md'))) {
  console.error('FAIL: 缺少主席专属技能 plugins/gaea-pantheon/skills/pantheon-chair/SKILL.md')
  process.exit(1)
}
if ((pantheonGaea.config?.plugins || []).some((p) => p.name === 'gaea-pantheon' && p.config?.face === 'tool')) {
  console.error('FAIL: Gaea 子席 preset 不得挂主席专属 pantheon_* 工具面（主席与子席必须分离）')
  process.exit(1)
}
if (ins.insert.some((p) => p.config && p.config.id === 'pantheon-gaea')) {
  console.error('FAIL: pantheon-gaea 子席 preset 必须随 gaea-pantheon bundle 交付，不得散落进主 profile patch')
  process.exit(1)
}
if (ins.insert.some((p) => p.id === 'gaea-pantheon' && p.config?.face === 'tool')) {
  console.error('FAIL: gaea-pantheon 工具面行必须缺席（pantheon_* 工具面只随 bundle 挂在主席 preset 下，主 profile 不得散落）')
  process.exit(1)
}
console.log('pantheon rows: 独立主席根 pantheon（专属工具面 + 技能）+ Gaea 参会子席 pantheon-gaea 均在 bundle 内')

// ── 语音：编排只用上游件，自建只许一座桥（2026-12-20）──
// 「语音输入」与「朗读」两个 bundle 都是上游件：麦克风与喇叭按钮、识别调度、朗读切段与播放一概
// 用它们的。Gaea 自己只做一座桥 plugins/gaea-speech——上游合成注册表 text-to-speech 出厂只带
// DeepSeek 云端一件（只讲 /v1/tools/tts 的 DeepSeek 方言），桥把本机 Breeze-TTS-2 按 OpenAI 方言
// 接过来、登记成 breeze-local（用户 2026-12-20 令「使用 dsh 自带插件，我们做桥」；之前那道令是
// 「不要自己手搓语音编排」——桥不是编排，这里钉住这条界线。V4 的语音线整条自建约 2 万行，别再
// 走回去；经过见 docs/gaea-voice-2026-12-20.md）。
// 钉四件事：
//   1 两个上游语音 bundle 都在；识别与合成都钉本机、云端行禁用——录音与朗读不出本机
//     （插件页 / 市场回写把云端行加回来、或把默认 Provider 改回去时这里拦）；
//   2 桥接了线：dependencies 与 dsh.profile.bundles 里都有 gaea-speech；
//   3 自建语音件只许这一座桥，别的 gaea-*speech|tts|voice|asr 一律拦；
//   4 桥必须是桥：没有浏览器半边、自己的补丁只登记一个条目、源码只碰上游合成注册表——
//     长出界面 / 工具 / 路由 / 会话就是编排。
{
  const fail = (message) => {
    console.error('FAIL: ' + message)
    process.exit(1)
  }
  const BRIDGE = 'gaea-speech'
  const bundles = profilePkg.dsh?.profile?.bundles || []
  const deps = Object.keys(profilePkg.dependencies || {})
  for (const [bundle, what] of [
    ['@deepseek-ai/dsh-experimental-voice-input-bundle', '语音输入'],
    ['@deepseek-ai/dsh-read-aloud-bundle', '朗读'],
  ]) {
    if (!bundles.includes(bundle)) fail(`${what} bundle ${bundle} 不在 dsh.profile.bundles 里（${what}编排必须用上游件）`)
  }
  const row = (id) => doc.find((e) => e.id === id)
  for (const [id, provider, why] of [
    ['speech-to-text', 'sensevoice-local', '识别走本机 SenseVoice'],
    ['text-to-speech', 'breeze-local', '朗读走本机 Breeze 桥'],
  ]) {
    if (row(id)?.config?.defaultProvider !== provider) fail(`${id} 的 defaultProvider 必须是 ${provider}（${why}）`)
  }
  for (const [id, what] of [['speech-to-text-deepseek', '识别'], ['text-to-speech-deepseek', '合成']]) {
    if (row(id)?.disabled !== true) fail(`${id}（云端${what}）必须 disabled:true —— 录音与朗读不出本机`)
  }
  if (!deps.includes(BRIDGE) || !bundles.includes(BRIDGE)) fail(`桥 ${BRIDGE} 没接线（dependencies 与 dsh.profile.bundles 都要有它）`)
  const others = [...new Set([...deps, ...bundles]
    .filter((name) => /^gaea-/.test(name) && /speech|tts|voice|asr/i.test(name) && name !== BRIDGE))]
  if (others.length) fail(`语音编排只用上游件（2026-12-20 用户令）：自建语音件只许桥 ${BRIDGE}，profile 里不得挂 ${others.join(', ')}`)
  const bridgeDir = join(root, 'plugins', BRIDGE)
  const bridgePkg = JSON.parse(fs.readFileSync(join(bridgeDir, 'package.json'), 'utf8'))
  if (bridgePkg.dsh?.client) fail(`桥 ${BRIDGE} 不得有浏览器半边（dsh.client）——界面是上游朗读 bundle 的`)
  const bridgePatch = parseYaml(fs.readFileSync(join(bridgeDir, 'cordis.patch.yml'), 'utf8')) || []
  const bridgeRows = bridgePatch.length === 1 ? (bridgePatch[0].insert || []) : []
  if (bridgePatch.length !== 1 || bridgeRows.length !== 1 || bridgeRows[0].id !== 'text-to-speech-breeze' || bridgeRows[0].name !== BRIDGE) {
    fail(`桥 ${BRIDGE} 的补丁只许登记一个条目 text-to-speech-breeze（不改上游行、不加别的条目）`)
  }
  // 只扫代码、不扫注释：桥的源码里对宿主的访问只许 inject / effect / textToSpeech。
  const code = fs.readdirSync(join(bridgeDir, 'lib')).filter((file) => file.endsWith('.js'))
    .map((file) => fs.readFileSync(join(bridgeDir, 'lib', file), 'utf8')).join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const outside = [...new Set([...code.matchAll(/\b(?:ctx|scope)\.(\w+)/g)].map((match) => match[1]))]
    .filter((name) => !['inject', 'effect', 'textToSpeech'].includes(name))
  if (outside.length) fail(`桥 ${BRIDGE} 只许碰上游合成注册表（textToSpeech），源码里出现了 ${outside.map((name) => `ctx.${name}`).join(' / ')}——界面 / 工具 / 路由 / 会话都是编排，用上游件`)
  console.log(`speech wired: 输入 sensevoice-local（本机）+ 输出 breeze-local（桥 ${BRIDGE} → 本机 Breeze），云端识别与合成行禁用；自建语音件只有这座桥`)
}

// 技能与内嵌说明书的旧工具口径（2026-12-27 审计）：persona 已改成「旁车七件」，七个技能文首
// 还写着 read_file→read、move_file 未开通、edit_file → 会话编辑工具（edit / write）——模型
// 加载技能读到的是切换前的映射，等于教它去调这两个预设里已被屏蔽的工具。这些文件不在补丁
// 里，但与 persona 说的是同一件事：同守。GAEA_ROOT 指到的树没有这些目录时跳过（沙箱负向树）。
{
  const fail = (message) => {
    console.error('FAIL: ' + message)
    process.exit(1)
  }
  const files = []
  for (const d of ['plugins/gaea-cost/skills', 'plugins/gaea-proposal/skills']) {
    const abs = join(root, d)
    if (!fs.existsSync(abs)) continue
    for (const n of fs.readdirSync(abs)) {
      const p = join(abs, n, 'SKILL.md')
      if (fs.existsSync(p)) files.push([`${d}/${n}/SKILL.md`, fs.readFileSync(p, 'utf8')])
    }
  }
  const manualRel = 'sidecar/internal/costlib/assets/成本测算表-使用说明书.md'
  if (fs.existsSync(join(root, manualRel))) files.push([manualRel, fs.readFileSync(join(root, manualRel), 'utf8')])
  const stale = [
    [/read_file\s*[→=]+\s*read\b/, 'read_file→read：上游 read 在这两个预设已屏蔽，旁车 read_file 就是本体'],
    [/write_file\s*[→=]+\s*write\b/, 'write_file→write：上游 write 已屏蔽'],
    [/move_file\s*未开通/, 'move_file 未开通：2026-12-27 已移植并注册进两旁车'],
    [/edit_file\s*→\s*会话编辑工具/, 'edit_file → 会话编辑工具：上游 edit/write 已屏蔽'],
    [/用\s*pwsh\s*跑/, '用 pwsh 跑：上游 pwsh 已屏蔽，命令行走旁车 bash'],
    [/用会话的编辑工具|先用 read 工具/, '指向会话自带的 read/edit：上游件已屏蔽'],
  ]
  for (const [rel, text] of files) {
    for (const [re, why] of stale) {
      const m = re.exec(text)
      if (m) fail(`${rel} 带旧工具口径「${m[0]}」——${why}`)
    }
  }
  if (files.length) console.log(`file-tool wording: ${files.length} 份技能/说明书无旧口径`)
}

// 两个旁车的文件工具注册对齐（2026-12-27 审计）：造价 sidecar/main.go 与方案
// sidecar/cmd/gaea-proposal/main.go 必须注册同一组七件（同构造器）——单侧漏挂时
// persona 说有、模型调不到。只扫 `filetools.New*Tool(` 构造清单（注释行先剥掉）。
{
  const fail = (message) => {
    console.error('FAIL: ' + message)
    process.exit(1)
  }
  const mains = { cost: 'sidecar/main.go', proposal: 'sidecar/cmd/gaea-proposal/main.go' }
  const expected = ['Bash', 'EditFile', 'FileSearch', 'ListFiles', 'MoveFile', 'ReadFile', 'WriteFile']
  const ctors = {}
  for (const [k, rel] of Object.entries(mains)) {
    const abs = join(root, rel)
    if (!fs.existsSync(abs)) { ctors[k] = null; continue }
    const text = fs.readFileSync(abs, 'utf8').replace(/\/\/.*$/gm, '')
    ctors[k] = [...text.matchAll(/filetools\.New([A-Za-z]+)Tool\(/g)].map((m) => m[1]).sort()
  }
  for (const [k, rel] of Object.entries(mains)) {
    if (ctors[k] && JSON.stringify(ctors[k]) !== JSON.stringify(expected)) {
      fail(`${rel} 的文件工具注册与七件清单不一致：${ctors[k].join(',') || '(无)'}；期望 ${expected.join(',')}`)
    }
  }
  if (ctors.cost && ctors.proposal) console.log(`file-tools registration: cost 与 proposal 同为七件`)
}

// ── 自托管对话路由必须自带凭据（2026-12-22，「No API key for provider: whirl」）──
// 上游 dsh-llm-pi-ai 对不写 apiKeyEnv 的路由不去编占位钥匙（index.ts resolveApiKey：不写就交给
// pi-ai 自己的凭据发现），pi-ai 的 openai-completions 见不到钥匙或 Authorization 头就在发请求前抛
// 「No API key for provider: <路由>」——请求根本不出宿主，引擎起没起无关。本机引擎（whirl /
// herdsman）免鉴权，但路由行仍要带占位 headers.Authorization（上游测试「authenticates an
// unauthenticated route through a configured header」就是这个形状）。两条路由 12-13 上线起都缺这一
// 行：当天只验了引擎直连（直打 /v1/completions 出话）与绑定下拉出现，路由本身没被真实对话走过，
// 九天后用户把默认模型切到 whirl 才踩到；rc.1 → rc.2 这块一字未改，不是升级打断的。
// 钉两件事（验路由改动一律跑 scripts/route-probe.mjs：修前复现、修后对照）：
//   1 insert 里 name 为 dsh-llm-pi-ai/provider、不写 apiKeyEnv 的 openai-completions 路由，
//     headers 里必须有非空的 Authorization（或 cf-aig-authorization）——与 pi-ai 的判法一致；
//   2 herdsman / whirl 两条本机路由必须在这份名单里（改名、加 apiKeyEnv、换协议都要同步改这里）。
{
  const fail = (message) => {
    console.error('FAIL: ' + message)
    process.exit(1)
  }
  // 补丁里有两个 insert 块：预设块（上面的 ins）与路由块——路由行在后者，扫全部 insert 块。
  const routes = doc.flatMap((e) => (e && Array.isArray(e.insert) ? e.insert : []))
    .filter((p) => p && p.name === '@deepseek-ai/dsh-llm-pi-ai/provider' && p.config)
  const selfHosted = routes.filter((p) => p.config.apiKeyEnv === undefined && p.config.api === 'openai-completions')
  for (const p of selfHosted) {
    const headers = p.config.headers || {}
    const bearer = Object.keys(headers).some((name) => /^(authorization|cf-aig-authorization)$/i.test(name)
      && typeof headers[name] === 'string' && headers[name].trim().length > 0)
    if (!bearer) {
      fail(`自托管路由 ${p.id || p.config.provider} 没有凭据：引擎免鉴权，但路由行必须带占位 headers.Authorization`
        + `（否则对话报 No API key for provider: ${p.config.provider}，请求不出宿主）`)
    }
  }
  for (const id of ['llm-pi-ai-herdsman', 'llm-pi-ai-whirl', 'llm-pi-ai-llama', 'llm-pi-ai-qwenox']) {
    if (!selfHosted.some((p) => p.id === id)) fail(`自托管路由 ${id} 不在 insert 的无钥匙 openai-completions 路由里（改名 / 加 apiKeyEnv / 换协议都要同步改这里）`)
  }
  // 补丁里自立的规矩此前无守门（2026-12-26 审计）：手写模型条目声明了思考线格式
  //（compat.thinkingFormat）就必须同时声明 reasoningEfforts（`off:` 空值也算声明）——不声明
  // 就按非思考模型对账，绑定带推理档即抛 UNSUPPORTED_REASONING_EFFORT（62ce6f0 事故形态）。
  for (const p of selfHosted) {
    for (const model of Array.isArray(p.config.models) ? p.config.models : []) {
      if (model && model.compat && model.compat.thinkingFormat && !Object.hasOwn(model, 'reasoningEfforts')) {
        fail(`自托管路由 ${p.id || p.config.provider} 的模型 ${model.id} 声明了 thinkingFormat=${model.compat.thinkingFormat} 却没有 reasoningEfforts（绑定带推理档会被宿主拒）`)
      }
    }
  }
  console.log(`self-hosted routes: ${selfHosted.map((p) => `${p.id}（${p.config.provider}，占位 Authorization 头）`).join(' + ')}`)
}

console.log('patch check OK')
