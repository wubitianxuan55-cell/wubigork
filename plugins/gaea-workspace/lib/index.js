// gaea-workspace 宿主半边 — 工作空间文件存放规范（V4 文件落盘规范的 V5 回归）。
//
// 背景（2026-12-23 用户令）：V5 丢了 V4 的落盘纪律，文件随意新建保存——过程件散在
// 工作区根、交付物与源文件混放（D:\新工作 四个项目现场即证）。本插件把「哪类文件进
// 哪个目录」按板块模式固化，并在会话创建时播种到工作空间。用户同日补令：**各模式的
// 文件树要单独设计——一个工作空间会被不同模式共同使用**，所以不是一套通用树，而是
// 每个模式一棵以模式名命名的树，在同一工作空间里并存、互不混放。
//
// 2026-12-26 重设计（用户令「各模式的预设文件树过于简单和单一」）：v5 及以前造价 /
// 方案两棵树逐字相同（交付·交互文件·原始文件三格），照两个模式真实的工作方式重画：
//   造价（测算簿为中心）
//     造价/原始文件/{招标与清单·图纸·技术资料}   本项目原件：范围·工艺·工程量的依据
//     造价/参考资料/{询价与信息价·历史测算}       只取价格的参照件
//     造价/工作底稿/{口径与假设·资料梳理·复核与修订}  测算过程文档
//     造价/交付  造价/交互文件  造价/入库记录
//   方案（章节源稿为中心）
//     方案/原始文件/{招标与任务书·图纸·技术资料}  本项目原件
//     方案/参考资料/{历史方案·模板与样例}         只取骨架与写法的参照件
//     方案/编制/{章节·图件·草稿} + 清单 json        交付件的源（先清单后正文）
//     方案/交付  方案/交互文件  方案/方案库录入
//   编程 / standard：不建模式目录（仓库就是成品域），过程件走 .gaea/work/<任务名>/
//   聊天：不建树（见下文「聊天为什么没有树」）
// 两棵树头尾同形（原始文件 → … → 交付 / 交互文件）不是偷懒：两个模式读的是同一批项目
// 资料、交付是同一种形态、同一工作空间里还要互相指路；差别在中间——造价多出来的是
// 过程文档与入库留痕，方案多出来的是交付件的源与录入备源。设计依据 = 技能里的工作流 +
// 旁车工具的真实落点 + D:\新工作 现场：丰宁皮革的模型在 造价/交付/ 下手工建「参考资料」
// 放口径卡与复核说明（过程文档没有家，只能污染交付目录）；沧州 / 沿江 / 包1 各有
// 「入库记录」没处放；南岸 / 包1 的方案工作区都有「编制工作区」「方案库录入」。
// 既有目录名（交付 / 交互文件 / 原始文件）一律不改名：已播种的存量工作区只增目录、
// 不搬家、不动文件（CONVENTIONS_VERSION bump 后该模式的规范块整块刷新）。
//
// 聊天为什么没有树：聊天板块固定在 default-workspace（fork-sidebar 板块元数据的
// fixedWorkspace），预设 chat 的工具白名单只有联网 / 记忆 / 出卡 / 反馈六件——没有任何
// 文件工具，也不装 dsh-agent-instructions（AGENTS.md 根本不注入）。v5 给它种的
// 聊天/交付/ 模型写不进、规范块模型看不到，是纯死目录。另一头，上游默认预设 standard
// （带全套文件工具的编码代理）此前按聊天对待，ZCode 起的 standard 会话于是把空的
// 聊天/交付/ 种进了 C:\AI\Gaea、C:\AI\tuwen\文学 这类仓库根——现改按编程对待。存量
// 工作区里 v5 及以前留下的 chat 规范块与空 聊天/ 目录由 retireLegacy 顺手清掉（规范块
// 只删 chat 的；目录只在为空时删，里面有文件一字不动）。
//
// 载体：工作区 AGENTS.md——上游 dsh-agent-instructions 每会话自动注入，模型开局就
// 看到。标记 gaea:conventions 区间由本插件维护，**按模式一块一格**：该模式块缺失=
// 追加；同版本=跳过；旧版本=只替换那一个模式的块（其余模式的块不动）；用户自己写的
// AGENTS.md（无任何标记）一律一字不碰。
//
// 挂点：agent/created 接住新建 / 恢复 / 清空 / 压缩各路（普通 ctx.on 即可，见 apply 内取证
// 注记），agent-preset/selected 接住活体切预设（空白草稿被别的板块认领——presets.select
// 作用在已存在的 agent 上，不走 agent/created），systemPrompt.context 回调兜底（首条消息
// 装配时 cwd 已定，同步播种），加载时对在场会话补播。模式一律取会话的**现行**预设
// （上游 agentPresets 投影），不取创建时的 header。播种是毫秒级本地 fs，首条消息就带规范。
//
// 硬边界（一律跳过）：预设不在模式表（文学/众神殿/ACP 席/子代理杂 preset/聊天）；目录
// 不存在；盘根；DSH_HOME 之内（会话日志/席位工作等宿主数据域）；有 书籍信息.md 的
// 文学书工作区（书的骨架归 gaea-wenxue 建书链路 /gaea/wapi/book/create）。
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const name = 'gaea-workspace'
export const inject = ['systemPrompt']

const MARKER_START = (version, mode) => `<!-- gaea:conventions v${version} mode=${mode} -->`
const MARKER_END = '<!-- /gaea:conventions -->'
export const CONVENTIONS_VERSION = 6 // v6（2026-12-26）：按模式重设计文件树（造价/方案各自分层），聊天退役、standard 改按编程对待；v5=台账「现行版本」标记约定

// 该模式的规范块标记对（含区间内容）。mode 是白名单词，无正则元字符。
const modeBlockRe = (mode, flags = '') => new RegExp(`<!-- gaea:conventions v(\\d+) mode=${mode} -->[\\s\\S]*?<!-- /gaea:conventions -->`, flags)
const ANY_MARKER_RE = /<!-- gaea:conventions v\d+ mode=[a-z]+ -->/

// 各模式规范块正文。共同纪律在前（多模式并存、源文件原位、过程件进 .gaea/work/、
// 交付回执带链接），模式差异在后。改文案时同步 bump CONVENTIONS_VERSION，已播种的
// 该模式块在下次会话整块刷新（其余模式块不动）。
const COMMON_LINES = [
  '- 一个工作空间可能被多个模式共同使用：**每个模式有自己的文件树**（`造价/`、`方案/` 等，以模式名命名的顶层目录），按当前会话的模式用对应的树，不要混进别的模式树或根目录。',
  '- 源文件原位不动：用户放进的资料（图纸/清单/文档/数据/照片）不移动、不重命名、不覆盖；目录是给**新进**与**新产出**的文件归位用的。',
  '- 过程件（脚本、中间表、提取文本、临时图、草稿）一律写 `.gaea/work/<任务名>/`，目录不存在先建；不散落工作区根、不与源文件混放。',
  '- `.gaea/` 是 Gaea 工作数据目录，不做手动整理。',
  '- 交付回执给可点击链接：`[文件名](相对路径)`，别只报文件名。',
]

const LEDGER_LINE = '- 交付产出同步登记**根目录** `项目文件台账.md`（全工作空间一本，各模式共用）：一行一条 `日期 · 相对路径 · 一句话说明`；同一份成果改版新增一行，并把 **现行版本** 标记挪到新行。'

const LEDGER_DOC = '全工作空间一本，各模式共用——各模式的正式交付都登记在这里'

// 树的声明。nodes=[{ name, doc, children? }]：name 是目录名、doc 是一句话用途（渲染进规范块
// 的目录表）；gaea=[['.gaea/…', '用途', 要建的目录或 null]]：说明 .gaea/ 里有哪些落点，
// 第三个元素给了才真建目录（带 <占位符> 的只说明不建）。ledger=是否附根台账模板。
export const MODE_SPECS = {
  cost: {
    label: '造价',
    intro: '本工作空间用于造价项目，本模式的文件树在 `造价/`（目录已建好，新文件按下表归位）：',
    tree: '造价',
    doc: '造价模式的文件树',
    nodes: [
      { name: '原始文件', doc: '本项目原件——范围、工艺、工程量的依据；只进不改', children: [
        { name: '招标与清单', doc: '招标文件、工程量清单、答疑补遗、投标报价清单、控制价' },
        { name: '图纸', doc: 'DWG/DXF、施工图、平面布置图、GIS 图件' },
        { name: '技术资料', doc: '技术方案、设计说明、详调 / 风险评估报告、可研' },
      ] },
      { name: '参考资料', doc: '只取价格的参照件——范围与工程量不从这里取', children: [
        { name: '询价与信息价', doc: '厂家报价单、询价回复、各地信息价（CJZ / Excel / PDF）' },
        { name: '历史测算', doc: '以往项目的测算簿、报价表、结算书' },
      ] },
      { name: '工作底稿', doc: '测算过程文档——给人复核看的半成品，不是交付件', children: [
        { name: '口径与假设', doc: '口径卡、对照基准、含量真源、假设与待确认事项' },
        { name: '资料梳理', doc: '关键信息摘录、清单整理件、CAD 算量表、信息价清洗表' },
        { name: '复核与修订', doc: '复核说明、对照表底稿、修订记录、自检报告' },
      ] },
      { name: '交付', doc: '正式交付——只放最终版' },
      { name: '交互文件', doc: 'WPS/Office 实时交互稿（office_open 编辑的活文档）' },
      { name: '入库记录', doc: '测算簿导回造价库的留痕' },
    ],
    gaea: [
      ['.gaea/work/<任务名>/', '过程件：脚本、xlsx ops / 导入行 / 回执 JSON、提取文本、临时图、样表副本与在填的簿', join('.gaea', 'work')],
      ['.gaea/renders/', 'doc_render 渲染的页图（工具自建）', null],
      ['.gaea/exports/', '工具的缺省落点（取测算样表没给路径时落这里）——不作交付', null],
    ],
    ledger: true,
    lines: [
      '- **资料归位**：新收的项目原件按类进 `造价/原始文件/` 的三个子目录（招标与清单 / 图纸 / 技术资料）；测算范围、工艺、工程量以原始文件里的设计文件为准。厂家报价、信息价、以往项目的测算簿进 `造价/参考资料/`（询价与信息价 / 历史测算）——**只取价格，范围与工程量不从这里取**。',
      '- **测算过程文档写 `造价/工作底稿/`**：口径卡开工即建、用户确认后更新（口径与假设）；关键信息摘录、清单整理件、CAD 算量表、信息价清洗表进 资料梳理；复核说明、修订记录逐轮追加进 复核与修订。这些是给人复核看的半成品——**不进 `造价/交付/`**。',
      '- **正式交付写 `造价/交付/`**：测算簿、报价表、可研 / 测算报告（docx / pdf）、汇报材料、清单对照表。单文件成果直接放；一套成果（报告 + 测算簿 + 图表）按 `<成果名>/` 分文件夹，可按标段 / 主题再分。只放最终版，一次用最终文件名写对，被替代的过程版移 `造价/交付/归档-<日期>/`。每份交付配一份交付说明（文件清单 / 口径与基准 / 关键数字〔从簿现算〕/ 待办 / 修订记录），与成果放一起。',
      '- 样表副本与在填的簿放 `.gaea/work/<任务名>/`；过了两道门（xlsx_recalc、import_project 演练）再按最终文件名落到 `造价/交付/`。',
      '- WPS/Office 实时交互稿（office_open 编辑的活文档）保存进 `造价/交互文件/`，按任务主题命名。',
      '- **入库留痕**：测算簿正式导入造价库后，把入库记录（导入了哪一版、编码消歧映射、定额修订留痕）写 `造价/入库记录/`；要留档的演练 / 正式回执 JSON 也放这里。',
      '- 混合需求（同一项目还要编制方案文档）：范围、工艺、工程量以方案文档为准——先查根目录台账里登记的方案交付，文档在 `方案/` 树（`方案/交付/`、`方案/原始文件/`）；**方案与投资估算里的价格一律不取**（口径见 cost-estimate 技能「投资估算是另一套口径」）。',
      LEDGER_LINE,
    ],
  },
  proposal: {
    label: '方案',
    intro: '本工作空间用于方案项目，本模式的文件树在 `方案/`（目录已建好，新文件按下表归位）：',
    tree: '方案',
    doc: '方案模式的文件树',
    nodes: [
      { name: '原始文件', doc: '本项目原件——评分点、工程内容、工程量的依据；只进不改', children: [
        { name: '招标与任务书', doc: '招标文件、任务书、评分办法、答疑补遗、投标格式要求' },
        { name: '图纸', doc: '施工图、附图附件、项目底图（site_plan 用）' },
        { name: '技术资料', doc: '详调 / 风险评估报告、设计文件、规范标准' },
      ] },
      { name: '参考资料', doc: '只取骨架与写法的参照件——别的项目的数据不照搬', children: [
        { name: '历史方案', doc: '别的项目的标书、实施方案、调查报告' },
        { name: '模板与样例', doc: '客户 / 公司版式模板、格式样例' },
      ] },
      { name: '编制', doc: '编制工作区——交付件的源；章节清单（<成果名>_manifest.json）放这一层', children: [
        { name: '章节', doc: '每章一个 md，文件名与清单一致' },
        { name: '图件', doc: 'chart_gen / diagram_gen / site_plan / map_figure 的出图（png / drawio）' },
        { name: '草稿', doc: '共享事实卡、精简大纲、口径卡、评审记录' },
      ] },
      { name: '交付', doc: '正式交付——只放最终版' },
      { name: '交互文件', doc: 'WPS/Office 实时交互稿（office_open 编辑的活文档）' },
      { name: '方案库录入', doc: '往方案库录入历史方案的工作件' },
    ],
    gaea: [
      ['.gaea/work/<任务名>/', '过程件：脚本、章节验收脚本、提取文本、临时图', join('.gaea', 'work')],
      ['.gaea/renders/', 'doc_render 渲染的页图（工具自建）', null],
      ['.gaea/templates/docx/', '登记的格式模板 JSON（客户 / 方案类型专用版式）', null],
    ],
    ledger: true,
    lines: [
      '- **资料归位**：新收的项目原件按类进 `方案/原始文件/`（招标与任务书 / 图纸 / 技术资料）；别的项目的标书、版式模板进 `方案/参考资料/`（历史方案 / 模板与样例）——**只取骨架与写法**，别的项目里的工程量、工期、人员、设备等专属数据不得照搬。',
      '- **编制走 `方案/编制/`**：章节清单 `<成果名>_manifest.json` 放这一层（longdoc_manifest 维护，章节路径相对清单目录写 `章节/…`）；每章一个 md 放 `方案/编制/章节/`，文件名与清单一致；chart_gen / diagram_gen / site_plan / map_figure 的出图放 `方案/编制/图件/`，章节里用相对路径 `../图件/xxx.png` 引用（路径含空格用尖括号包）；共享事实卡、精简大纲、口径卡、评审记录放 `方案/编制/草稿/`。多套成果（技术标 + 实施方案）时清单各带成果名，三个子目录下按成果名再分一层。',
      '- **正式交付写 `方案/交付/`**：整册 docx / pdf / md（longdoc_build 的 output_path 给绝对路径）、报告、汇报材料。可按标段 / 主题分子目录；只放最终版，一次用最终文件名写对，被替代的过程版移 `方案/交付/归档-<日期>/`。交付说明（文件清单 / 口径 / 页数 / 待办）与成稿放一起。',
      '- WPS/Office 实时交互稿（office_open 编辑的活文档）保存进 `方案/交互文件/`，按任务主题命名。',
      '- **往方案库录入历史方案**：备源 docx（待用户在 Word / WPS 修正）、转出的 md 与同名 `-assets/`、outline 草稿都放 `方案/方案库录入/<方案名>/`；录入期间源文件不改、不重转（分批录入靠行号定位）。',
      '- 混合需求（同一项目还要造价测算）：投资估算 / 造价章节的数字只从造价成果取——先查根目录台账里登记的造价交付（`造价/交付/`），关键数字读其 README，整簿对账用 format_convert 转读费用汇总表；**不在方案档内自编或重算造价数字**；造价改版后按其 README 修订记录同步本方案引用的数字。',
      '- 改版 / 精编既有报告：动工前先锁**唯一底稿与最终口径**（候选底稿卡请用户确认；台账里带 **现行版本** 标记的登记优先，台账没有标记就把最后一行登记放进候选卡；用户口述与台账冲突时停下一句话确认），口径卡写进交付 README；**篇幅先定预算，默认保长不扩写**；交付前过口径纯度门（禁用旧版本号/旧估算数扫正文、表格、页眉、页脚，图内文字按 chart_gen / diagram_gen 回执的图中文本清单核对）。',
      '- **正文只引用正式依据**：正式文本（正文、表格、题注、图内文字）不写内部过程口径——「按用户确认」「与用户沟通后」类对话痕迹、内部版本代号、归纳底稿都不进交付件；依据写成文件名/标准号/条款号。交稿前 longdoc_verify provenance 带 `tone=true` 与 md_validate `checks=[tone]` 清零（细则见 proposal-longform 技能「质量纪律」）。',
      LEDGER_LINE,
    ],
  },
  code: {
    label: '编程',
    intro: '本模式在仓库 / 工程目录里工作，不建模式目录（仓库就是成品域，改动按仓库既有惯例落位）。只有过程件有固定去处：',
    tree: '',
    nodes: [],
    gaea: [
      ['.gaea/work/<任务名>/', '过程件：探针脚本、临时补丁、分析笔记、中间产物（目录不存在先建）', null],
    ],
    ledger: false,
    lines: [
      '- `.gaea/` 不提交进仓库（仓库自己在用 `.gaea/` 的，以仓库的 .gitignore 为准）；过程件不散落仓库根、不混进正式目录。',
      '- 交付文件落用户指定位置；没指定就先问一句再动手。',
    ],
  },
}

// 预设 → 模式。预设真 id 以补丁行 config.id 为准（preset-standard 是行 id，会话头里
// 记的是 standard——2026-12-23 真机日志钉死）。standard=上游默认预设（带全套文件工具的
// 编码代理），按编程对待——此前按聊天对待，会把空的 聊天/交付/ 种进仓库根。只认白名单：
// 文学/众神殿/ACP 席位/聊天等其余预设一律不动别人的工作区（聊天为什么不建树见文件头）。
export const PRESET_MODE = {
  cost: 'cost',
  proposal: 'proposal',
  code: 'code',
  standard: 'code',
}

// 退役的模式：v5 及以前聊天按一棵树对待（聊天/交付 + chat 规范块）。其规范块从工作区
// AGENTS.md 里清掉；目录按「深的在前」只在为空时删——里面有文件一字不动。
export const RETIRED_MODES = {
  chat: { dirs: [join('聊天', '交付'), '聊天'] },
}
const RETIRED_LABEL = Object.keys(RETIRED_MODES).join('/')
const RETIRED_BLOCK_RE = new RegExp(`(\\n\\n)?<!-- gaea:conventions v\\d+ mode=(?:${RETIRED_LABEL}) -->[\\s\\S]*?<!-- /gaea:conventions -->`, 'g')
const RETIRED_DIRS = Object.values(RETIRED_MODES).flatMap((m) => m.dirs)

export function modeOf(preset) {
  return PRESET_MODE[preset] || null
}

// —— 树的渲染 ————————————————————————————————————————————————

// 规范块目录表的一行：[路径, 用途]。路径带尾斜杠、从工作区根写起（模型照抄就能用）。
export function treeRows(spec) {
  const rows = []
  const walk = (prefix, nodes) => {
    for (const node of nodes) {
      const path = `${prefix}${node.name}/`
      rows.push([path, node.doc])
      if (node.children) walk(path, node.children)
    }
  }
  if (spec.tree) walk('', [{ name: spec.tree, doc: spec.doc, children: spec.nodes }])
  for (const [path, doc] of spec.gaea ?? []) rows.push([path, doc])
  if (spec.ledger) rows.push([LEDGER_NAME, LEDGER_DOC])
  return rows
}

// 播种时要建的目录（相对工作区根，随平台分隔符）。
function seededDirs(spec) {
  const out = []
  const walk = (base, nodes) => {
    for (const node of nodes) {
      const dir = join(base, node.name)
      out.push(dir)
      if (node.children) walk(dir, node.children)
    }
  }
  if (spec.tree) {
    out.push(spec.tree)
    walk(spec.tree, spec.nodes)
  }
  for (const [, , seed] of spec.gaea ?? []) if (seed) out.push(seed)
  return out
}
for (const spec of Object.values(MODE_SPECS)) spec.dirs = seededDirs(spec)

// 东亚宽字符在等宽字体里占两列——按显示宽度补空格，目录表的用途列才对得齐。
const WIDE_CHAR = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/
function displayWidth(text) {
  let width = 0
  for (const ch of text) width += WIDE_CHAR.test(ch) ? 2 : 1
  return width
}

function treeBlock(spec) {
  const rows = treeRows(spec)
  const pad = Math.max(...rows.map(([path]) => displayWidth(path))) + 2
  return ['```text', ...rows.map(([path, doc]) => path + ' '.repeat(pad - displayWidth(path)) + doc), '```']
}

export function blockOf(mode) {
  const spec = MODE_SPECS[mode]
  return [
    MARKER_START(CONVENTIONS_VERSION, mode),
    `## 文件存放规范（Gaea · ${spec.label}）`,
    '',
    spec.intro,
    ...treeBlock(spec),
    '',
    ...COMMON_LINES,
    ...spec.lines,
    '- 本节由 Gaea 自动维护（gaea:conventions 标记区间，各模式一块）；项目专属约定写在下方 Notes，别删标记。',
    MARKER_END,
  ].join('\n')
}

// 台账模板只随首次播种落盘；已存在的台账（含人工维护的）一字不碰——旧台账没有
// 「现行版本」标记时，方案会话按规范块退回「最后一行登记进候选卡请用户确认」。
const LEDGER_MD = [
  '# 项目文件台账',
  '',
  '> 会话每产出一份正式交付物（各模式 `交付/` 下）同步登记一行：`日期 · 相对路径 · 一句话说明`。',
  '> 同一份成果改版：新增一行、不删旧行，说明开头写 `**现行版本**`，被替代那一行的标记改成 `已被 <日期> 版替代`；找当前有效的那份，看同一文件最后一行带 **现行版本** 的登记。',
  '',
  '| 日期 | 文件 | 说明 |',
  '| --- | --- | --- |',
].join('\n') + '\n'

const AGENTS_NAME = 'AGENTS.md'
const LEDGER_NAME = '项目文件台账.md'

function isVolumeRoot(path) {
  return /^[a-zA-Z]:[\\/]?$/.test(String(path).trim())
}

function norm(p) {
  try {
    return realpathSync(p)
  } catch {
    return String(p).replace(/[\\/]+$/, '')
  }
}

// shouldSkip：播种前的硬边界。返回跳过原因（字符串）或 null（放行）。
// home 参数默认取 DSH_HOME（宿主数据域：会话日志、席位工作、各插件 storages——
// 这些目录即使被当成 cwd 也不是用户工作空间）。
export function shouldSkip(root, home) {
  const raw = home === undefined ? (process.env.DSH_HOME || '').trim() : home
  if (raw && raw.length > 3) {
    const realHome = norm(raw)
    const rootN = norm(root)
    if (rootN === realHome || rootN.startsWith(realHome + '\\') || rootN.startsWith(realHome + '/')) return 'inside DSH home'
  }
  if (isVolumeRoot(root)) return 'volume root'
  if (existsSync(join(root, '书籍信息.md'))) return 'wenxue book workspace'
  return null
}

// retireLegacy：清退役模式留下的空目录（只删得掉的空目录；非目录 / 非空 / 占用都不动）。
function retireLegacyDirs(real, changed) {
  for (const dir of RETIRED_DIRS) {
    const target = join(real, dir)
    if (!existsSync(target)) continue
    try {
      if (readdirSync(target).length === 0) {
        rmdirSync(target)
        changed.push(`-${dir}`)
      }
    } catch { /* 不是目录或被占用：不动 */ }
  }
}

// retireLegacyBlocks：从 AGENTS.md 正文里清掉退役模式的规范块。本模式的块已在=只清；
// 本模式的块还没有=第一处退役块原地换成新块（外壳是我们建的，别留一个空壳）。
// 起首的空行随块一起吃掉，块与块之间始终隔一个空行。返回新正文。
function retireLegacyBlocks(current, block, hasOwn) {
  if (!current.match(RETIRED_BLOCK_RE)) return current
  let first = true
  return current.replace(RETIRED_BLOCK_RE, (match, blank) => {
    if (hasOwn || !first) return ''
    first = false
    return (blank ? '\n\n' : '') + block
  })
}

// ensureWorkspace：向一个工作空间播种 mode 的文件树与规范块。幂等；返回
// {ok, changed:[...]} 或 {ok:false, reason}（边界跳过不算错误）。只写缺的东西：
// 目录 mkdir recursive；台账只补模板不覆盖；AGENTS.md 按模式块三态——文件不存在=
// 建壳+本模式块；有本模式块=同版本跳过、旧版本只换那块；只有别的模式块=在本块之后
// 追加本模式块；无任何标记（用户自己的）=一字不碰。顺手清退役模式（聊天）的规范块
// 与空目录。
export function ensureWorkspace(rootRaw, mode, opts = {}) {
  const root = String(rootRaw || '').trim()
  if (!root) return { ok: false, reason: 'no cwd' }
  if (!MODE_SPECS[mode]) return { ok: false, reason: `unknown mode: ${mode}` }
  let real = root
  try {
    real = realpathSync(root)
  } catch {
    return { ok: false, reason: 'dir missing' }
  }
  const skip = shouldSkip(real, opts.home)
  if (skip) return { ok: false, reason: skip }
  const spec = MODE_SPECS[mode]
  const changed = []
  retireLegacyDirs(real, changed)
  for (const dir of spec.dirs) {
    const target = join(real, dir)
    if (!existsSync(target)) {
      mkdirSync(target, { recursive: true })
      changed.push(dir)
    }
  }
  if (spec.ledger) {
    const ledger = join(real, LEDGER_NAME)
    if (!existsSync(ledger)) {
      writeFileSync(ledger, LEDGER_MD, 'utf8')
      changed.push(LEDGER_NAME)
    }
  }
  const agents = join(real, AGENTS_NAME)
  const block = blockOf(mode)
  if (!existsSync(agents)) {
    writeFileSync(agents, `# Project memory\n\n${block}\n\n## Notes\n\n<!-- 在这里记录项目约定、架构决策、编码规范等。每个项目独立。 -->\n`, 'utf8')
    changed.push(AGENTS_NAME)
  } else {
    const original = readFileSync(agents, 'utf8')
    let current = original
    // 同模式的块可能不止一份（手工粘贴出的异常文件）：全找出来，有一份旧版就全换——
    // 只换第一份的话，第二份旧块会永久残留并随 AGENTS.md 整份注入（2026-12-26 审计）。
    let found = [...current.matchAll(modeBlockRe(mode, 'g'))]
    const retired = Boolean(current.match(RETIRED_BLOCK_RE))
    if (retired) {
      const inPlace = found.length === 0
      current = retireLegacyBlocks(current, block, !inPlace)
      found = [...current.matchAll(modeBlockRe(mode, 'g'))]
      changed.push(inPlace ? `${AGENTS_NAME}(-${RETIRED_LABEL}→+${mode})` : `${AGENTS_NAME}(-${RETIRED_LABEL})`)
    }
    if (found.length) {
      const versions = [...new Set(found.map((m) => Number(m[1])))]
      if (versions.some((v) => v !== CONVENTIONS_VERSION)) {
        // 同模式旧版本：只替换这一个模式的块，其余模式块一字不动。
        // 函数替换：块文本里将来出现 `$&` / `$1` 这类序列也不当替换模式展开。
        current = current.replace(modeBlockRe(mode, 'g'), () => block)
        changed.push(`${AGENTS_NAME}(${mode} v${versions.join('/')}→v${CONVENTIONS_VERSION})`)
      }
      // 同版本：无操作。
    } else if (ANY_MARKER_RE.test(current)) {
      // 别的模式块已在：接在最后一个规范块后面追加本模式块。
      const at = current.lastIndexOf(MARKER_END)
      if (at >= 0) {
        const at2 = at + MARKER_END.length
        current = current.slice(0, at2) + '\n\n' + block + current.slice(at2)
        changed.push(`${AGENTS_NAME}(+${mode})`)
      }
      // 有起始标记却找不到收尾（被用户截坏）：不硬修，留给用户。
    }
    // 无任何标记：用户自己维护的 AGENTS.md，一字不碰。
    if (current !== original) atomicWrite(agents, current)
  }
  return { ok: true, changed }
}

function atomicWrite(target, text) {
  const tmp = target + '.gaea-tmp'
  writeFileSync(tmp, text, 'utf8')
  renameSync(tmp, target)
}

// apply：挂点四件。所有异常就地吞掉（console.warn）——播种失败绝不能影响会话创建。
//
// 挂点的取证经过（2026-12-26 审计勘误，更正 12-23 的记录）：agent/created 的载体是
// scopeTarget(agent, agent)，cordis _resolve 按载体的 Context.filter 过滤监听器——但 agent
// （上游 ReactLoopAgent）是普通对象、不是 cordis Service，载体上没有服务隔离过滤；dsh-scope
// 的过滤只看监听器有没有别的 agent 的 scope 标签，挂在 profile 根上的插件不带标签、一律
// 收得到（上游 cua 件给每个新 agent 挂工具就是这个挂法；12-22～12-25 的会话日志里，没有
// agent-preset/selected 事件的新建会话首轮上下文照样带记忆块）。12-23 记的「普通 ctx.on
// 收不到、第一版单挂它不播种」是误诊，当次另有缘故（同一节就记着 fiber 因缺 inject 声明
// 整支 failed、profile 读盘被炸两起）。所以：
//   ① agent/created——新建 / resume / clear / compaction 各路在 agent-loop 工厂里交出 agent
//     之前都经它（ctx.serial 逐个 await 监听器）。不在模式表的预设（文学/众神殿/席/子代理/
//     聊天）在 ensureSync 里按预设表跳过，幂等、毫秒级；setImmediate 不占发布边界。
//   ② agent-preset/selected——活体切预设：presets.select 作用在已存在的空白 agent 上，不发
//     agent/created，只落这条日志事件（注册表把它转成发布边界外的总线事件，插件收得到）。
//     现行预设变了模式就变（造价草稿被编程认领 → 按编程规范对待，造价树不再补播），
//     带着新预设重播一次；
//     setImmediate 让一拍（发布边界内 session append 禁重入，gaea-modelcenter 同款纪律）。
//   ③ systemPrompt.context 回调——兜底：上下文装配时（首条消息/刷新）cwd 已定，同步播种
//     保证首回合就带规范；文本恒空串，只借调用时机。
//   ④ 加载时对在场会话补播（热重载/宿主后起）。
//
// 模式取现行预设：上游约定「读 agentPreset 投影，不单看 header」（agent-preset-registry/
// session.ts）——header 记的是创建时的预设且不可变，空白草稿被别的板块认领后只有日志在变；
// 本机日志里带选档事件的根会话九成 header ≠ 现行。此前读 header，认领后的会话在 resume /
// 清空 / 压缩时会按原板块再播一遍（2026-12-26 审计）。
export function apply(ctx) {
  const getService = (name) => {
    try {
      return ctx.get(name)
    } catch {
      return undefined
    }
  }
  const presetOf = (session) => {
    try {
      const svc = getService('agentPresets')
      const v = svc && typeof svc.presetForSession === 'function' ? svc.presetForSession(session) : undefined
      if (typeof v === 'string' && v) return v
    } catch { /* 服务形态异常：回落 header */ }
    return typeof session?.header?.agentPreset === 'string' ? session.header.agentPreset : undefined
  }
  const cwdOf = (session) => {
    const headerCwd = typeof session?.header?.cwd === 'string' ? session.header.cwd.trim() : ''
    try {
      const svc = getService('workingDirectory')
      const v = svc && typeof svc.get === 'function' ? svc.get(session) : undefined
      if (typeof v === 'string' && v.trim()) return v.trim()
    } catch { /* 服务形态异常：回落 header cwd */ }
    return headerCwd
  }
  const ensureSync = (session, presetOverride) => {
    try {
      const current = cwdOf(session)
      if (!current) return
      const mode = modeOf(presetOverride ?? presetOf(session))
      if (!mode) return
      const result = ensureWorkspace(current, mode)
      if (result.ok && result.changed.length) {
        console.info(`[gaea-workspace] 已播种（${MODE_SPECS[mode].label}）：${current} -> ${result.changed.join(', ')}`)
      }
      return result
    } catch (e) {
      console.warn(`[gaea-workspace] 播种失败: ${String((e && e.message) || e)}`)
    }
  }
  const ensureBySessionId = (sessionId, presetOverride) => {
    try {
      if (!sessionId) return
      const agent = getService('agents')?.get?.(sessionId)
      if (agent?.session) ensureSync(agent.session, presetOverride)
    } catch (e) {
      console.warn(`[gaea-workspace] 播种前置失败: ${String((e && e.message) || e)}`)
    }
  }

  ctx.on('agent-preset/selected', (sessionId, presetId) => {
    setImmediate(() => ensureBySessionId(sessionId, presetId))
  })
  ctx.on('agent/created', (payload) => {
    setImmediate(() => ensureSync(payload?.agent?.session))
  })
  // 兜底回调：上下文装配时 cwd 必已定，同步播种（幂等、毫秒级），首回合就带规范。
  ctx.effect(() => ctx.systemPrompt.context({
    name: 'gaea-workspace',
    order: 4200,
    required: true,
    interpolate: false,
    text: (context) => {
      try {
        ensureSync(context?.session)
      } catch { /* 回调里绝不抛 */ }
      return ''
    },
  }), 'gaea-workspace: conventions ensure')
  // 已在场的会话（插件热重载、宿主后起）先补上；之后的会话走上面三个挂点。
  for (const agent of getService('agents')?.list?.() ?? []) {
    try {
      ensureSync(agent?.session)
    } catch { /* 单个失败不拦别人 */ }
  }
}
