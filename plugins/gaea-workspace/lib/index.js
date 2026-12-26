// gaea-workspace 宿主半边 — 工作空间文件存放规范（V4 文件落盘规范的 V5 回归）。
//
// 背景（2026-12-23 用户令）：V5 丢了 V4 的落盘纪律，文件随意新建保存——过程件散在
// 工作区根、交付物与源文件混放（D:\新工作 四个项目现场即证）。本插件把「哪类文件进
// 哪个目录」按板块模式固化，并在会话创建时播种到工作空间。用户同日补令：**各模式的
// 文件树要单独设计——一个工作空间会被不同模式共同使用**，所以不是一套通用树，而是
// 每个模式一棵以模式名命名的树，在同一工作空间里并存、互不混放：
//   造价 → 造价/交付 造价/交互文件 造价/原始文件      （+共用 .gaea/work/<任务名>/）
//   方案 → 方案/交付 方案/交互文件 方案/原始文件      （共用根 台账）
//   聊天 → 聊天/交付                                  （+共用 .gaea/work/<任务名>/）
//   编程 → 不建模式目录（仓库就是成品域），过程件走 .gaea/work/<任务名>/
// 造价/方案首次播种时附根目录 项目文件台账.md 模板（用户在太化南厂手工维护过，
// 改为随产出登记，全工作空间一本）。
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
// 硬边界（一律跳过）：预设不在四模式表（文学/众神殿/ACP 席/子代理杂 preset）；目录
// 不存在；盘根；DSH_HOME 之内（会话日志/席位工作等宿主数据域）；有 书籍信息.md 的
// 文学书工作区（书的骨架归 gaea-wenxue 建书链路 /gaea/wapi/book/create）。
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const name = 'gaea-workspace'
export const inject = ['systemPrompt']

const MARKER_START = (version, mode) => `<!-- gaea:conventions v${version} mode=${mode} -->`
const MARKER_END = '<!-- /gaea:conventions -->'
const CONVENTIONS_VERSION = 5 // v5（2026-12-26）：台账「现行版本」标记约定写进模板与规范块（此前只有规则行引用它）

// 该模式的规范块标记对（含区间内容）。mode 是白名单词，无正则元字符。
const modeBlockRe = (mode, flags = '') => new RegExp(`<!-- gaea:conventions v(\\d+) mode=${mode} -->[\\s\\S]*?<!-- /gaea:conventions -->`, flags)
const ANY_MARKER_RE = /<!-- gaea:conventions v\d+ mode=[a-z]+ -->/

// 各模式规范块正文。共同纪律在前（多模式并存、源文件原位、过程件进 .gaea/work/、
// 交付回执带链接），模式差异在后。改文案时同步 bump CONVENTIONS_VERSION，已播种的
// 该模式块在下次会话整块刷新（其余模式块不动）。
const COMMON_LINES = [
  '- 一个工作空间可能被多个模式共同使用：**每个模式有自己的文件树**（`造价/`、`方案/`、`聊天/` 等，以模式名命名的顶层目录），按当前会话的模式用对应的树，不要混进别的模式树或根目录。',
  '- 源文件原位不动：用户放进的资料（图纸/清单/文档/数据/照片）不移动、不重命名、不覆盖。',
  '- 过程件（脚本、中间表、提取文本、临时图、草稿）一律写 `.gaea/work/<任务名>/`，目录不存在先建；不散落工作区根、不与源文件混放。',
  '- `.gaea/` 是 Gaea 工作数据目录，不做手动整理。',
  '- 交付回执给可点击链接：`[文件名](相对路径)`，别只报文件名。',
]

const LEDGER_LINE = '- 交付产出同步登记**根目录** `项目文件台账.md`（全工作空间一本，各模式共用）：一行一条 `日期 · 相对路径 · 一句话说明`；同一份成果改版新增一行，并把 **现行版本** 标记挪到新行。'

// dirs=播种的标准树（相对工作区根）；ledger=是否附根台账模板。
export const MODE_SPECS = {
  cost: {
    label: '造价',
    tree: '造价',
    dirs: [join('造价', '交付'), join('造价', '交互文件'), join('造价', '原始文件'), join('.gaea', 'work')],
    ledger: true,
    lines: [
      '- 本工作空间用于造价项目，本模式文件树在 `造价/`：正式交付物（测算簿、报告、清单整理件、汇报材料）写 `造价/交付/`，可按标段/主题分子目录；只放最终版，一次用最终文件名写对，被替代的过程版移 `造价/交付/归档-<日期>/`。',
      '- 批量新收资料建议归 `造价/原始文件/`；WPS/Office 实时交互稿（office_open 编辑的活文档）保存进 `造价/交互文件/`，按任务主题命名。',
      '- 混合需求（同一项目还要编制方案文档）：范围、工艺、工程量以方案文档为准——先查根目录台账里登记的方案交付，文档在 `方案/` 树（`方案/交付/`、`方案/原始文件/`）；**方案与投资估算里的价格一律不取**（口径见 cost-estimate 技能「投资估算是另一套口径」）。',
      LEDGER_LINE,
    ],
  },
  proposal: {
    label: '方案',
    tree: '方案',
    dirs: [join('方案', '交付'), join('方案', '交互文件'), join('方案', '原始文件'), join('.gaea', 'work')],
    ledger: true,
    lines: [
      '- 本工作空间用于方案项目，本模式文件树在 `方案/`：正式交付物（可研/评估报告、标书长文、导出件）写 `方案/交付/`，可按标段/主题分子目录；只放最终版，一次用最终文件名写对，被替代的过程版移 `方案/交付/归档-<日期>/`。',
      '- 批量新收资料建议归 `方案/原始文件/`；WPS/Office 实时交互稿（office_open 编辑的活文档）保存进 `方案/交互文件/`，按任务主题命名。',
      '- 混合需求（同一项目还要造价测算）：投资估算 / 造价章节的数字只从造价成果取——先查根目录台账里登记的造价交付（`造价/交付/`），关键数字读其 README，整簿对账用 format_convert 转读费用汇总表；**不在方案档内自编或重算造价数字**；造价改版后按其 README 修订记录同步本方案引用的数字。',
      '- 改版 / 精编既有报告：动工前先锁**唯一底稿与最终口径**（候选底稿卡请用户确认；台账里带 **现行版本** 标记的登记优先，台账没有标记就把最后一行登记放进候选卡；用户口述与台账冲突时停下一句话确认），口径卡写进交付 README；**篇幅先定预算，默认保长不扩写**；交付前过口径纯度门（禁用旧版本号/旧估算数扫正文、表格、页眉、页脚，图内文字按 chart_gen / diagram_gen 回执的图中文本清单核对）。',
      '- **正文只引用正式依据**：正式文本（正文、表格、题注、图内文字）不写内部过程口径——「按用户确认」「与用户沟通后」类对话痕迹、内部版本代号、归纳底稿都不进交付件；依据写成文件名/标准号/条款号。交稿前 longdoc_verify provenance 带 `tone=true` 与 md_validate `checks=[tone]` 清零（细则见 proposal-longform 技能「质量纪律」）。',
      LEDGER_LINE,
    ],
  },
  chat: {
    label: '聊天',
    tree: '聊天',
    dirs: [join('聊天', '交付'), join('.gaea', 'work')],
    ledger: false,
    lines: [
      '- 本模式的文件树在 `聊天/`：用户要的成品文件写 `聊天/交付/`（可按主题分子目录）；一次性中间产物写 `.gaea/work/<任务名>/`。',
    ],
  },
  code: {
    label: '编程',
    tree: '',
    dirs: [],
    ledger: false,
    lines: [
      '- 本模式在代码仓库里工作，不建模式目录：改动按仓库既有惯例直接进行；一次性脚本/补丁/中间件写 `.gaea/work/<任务名>/`（目录不存在先建），`.gaea/` 不提交进仓库。',
    ],
  },
}

// 预设 → 模式。预设真 id 以补丁行 config.id 为准（preset-standard 是行 id，会话头里
// 记的是 standard——2026-12-23 真机日志钉死）。无板块默认预设 standard 按聊天规范对待。
// 只认白名单：文学/众神殿/ACP 席位等其余预设一律不动别人的工作区。
export const PRESET_MODE = {
  cost: 'cost',
  proposal: 'proposal',
  chat: 'chat',
  standard: 'chat',
  code: 'code',
}

export function modeOf(preset) {
  return PRESET_MODE[preset] || null
}

function blockOf(mode) {
  const spec = MODE_SPECS[mode]
  return [
    MARKER_START(CONVENTIONS_VERSION, mode),
    `## 文件存放规范（Gaea · ${spec.label}）`,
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

// ensureWorkspace：向一个工作空间播种 mode 的文件树与规范块。幂等；返回
// {ok, changed:[...]} 或 {ok:false, reason}（边界跳过不算错误）。只写缺的东西：
// 目录 mkdir recursive；台账只补模板不覆盖；AGENTS.md 按模式块三态——文件不存在=
// 建壳+本模式块；有本模式块=同版本跳过、旧版本只换那块；只有别的模式块=在本块之后
// 追加本模式块；无任何标记（用户自己的）=一字不碰。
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
    const current = readFileSync(agents, 'utf8')
    // 同模式的块可能不止一份（手工粘贴出的异常文件）：全找出来，有一份旧版就全换——
    // 只换第一份的话，第二份旧块会永久残留并随 AGENTS.md 整份注入（2026-12-26 审计）。
    const found = [...current.matchAll(modeBlockRe(mode, 'g'))]
    if (found.length) {
      const versions = [...new Set(found.map((m) => Number(m[1])))]
      if (versions.some((v) => v !== CONVENTIONS_VERSION)) {
        // 同模式旧版本：只替换这一个模式的块，其余模式块一字不动。
        // 函数替换：块文本里将来出现 `$&` / `$1` 这类序列也不当替换模式展开。
        atomicWrite(agents, current.replace(modeBlockRe(mode, 'g'), () => block))
        changed.push(`${AGENTS_NAME}(${mode} v${versions.join('/')}→v${CONVENTIONS_VERSION})`)
      }
      // 同版本：无操作。
    } else if (ANY_MARKER_RE.test(current)) {
      // 别的模式块已在：接在最后一个规范块后面追加本模式块。
      const at = current.lastIndexOf(MARKER_END)
      if (at >= 0) {
        const at2 = at + MARKER_END.length
        atomicWrite(agents, current.slice(0, at2) + '\n\n' + block + current.slice(at2))
        changed.push(`${AGENTS_NAME}(+${mode})`)
      }
      // 有起始标记却找不到收尾（被用户截坏）：不硬修，留给用户。
    }
    // 无任何标记：用户自己维护的 AGENTS.md，一字不碰。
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
//     之前都经它（ctx.serial 逐个 await 监听器）。非四模式预设（文学/众神殿/席/子代理）在
//     ensureSync 里按预设表跳过，幂等、毫秒级；setImmediate 不占发布边界。
//   ② agent-preset/selected——活体切预设：presets.select 作用在已存在的空白 agent 上，不发
//     agent/created，只落这条日志事件（注册表把它转成发布边界外的总线事件，插件收得到）。
//     现行预设变了模式就变（聊天认领造价草稿 → 该种聊天树），带着新预设重播一次；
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
