// workspace-scaffold.test.mjs — gaea-workspace 播种器回归：按模式设计的文件树（造价 /
// 方案各自分层、编程不建目录、聊天退役）、共享工作空间多模式并存（各模式一块规范块、
// 互不覆盖）、AGENTS.md 三态（新建/按模式刷新/用户文件不碰）、v5→v6 存量升级只增不搬、
// 聊天遗留清理（旧 chat 块清掉、空目录才删）、根台账共享、幂等、硬边界（文学书/DSH home/
// 盘根/缺目录）。全程临时目录，不碰真实工作空间。
// 用法：node workspace-scaffold.test.mjs <plugins/gaea-workspace/lib 目录>
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
if (!lib) { console.error('用法: node workspace-scaffold.test.mjs <plugins/gaea-workspace/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-workspace-smoke-'))
const cleanup = () => rmSync(work, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60_000).unref()

const ws = await import(pathToFileURL(join(lib, 'index.js')).href)
const V = ws.CONVENTIONS_VERSION

let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }
const fresh = (name) => { const p = join(work, name); mkdirSync(p, { recursive: true }); return p }
// 假 DSH home：一个与各测试工作空间互不嵌套的目录，供 home 守卫判定；专测「home 之内」
// 的那条再用 work 本身当 home。
const homeProbe = fresh('fake-dsh-home')
const readAgents = (root) => readFileSync(join(root, 'AGENTS.md'), 'utf8')
const modeBlocks = (root) => (readAgents(root).match(/<!-- gaea:conventions v\d+ mode=[a-z]+ -->/g) || [])
const has = (root, rel) => existsSync(join(root, ...rel.split('/')))
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
// 目录表的用途列对齐是给人看的——量具自己先会量显示宽度（CJK 两列），再量每行用途列的
// 起点列（路径 + 补的空格之后的第一个非空格字符所在列）；路径与用途之间不足两个空格记 -1。
const displayWidth = (text) => [...text].reduce((w, ch) => w + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1), 0)
const docColumn = (line) => { const lead = line.match(/^.*? {2,}(?=\S)/); return lead ? displayWidth(lead[0]) : -1 }
const tableRows = (root) => readAgents(root).split('\n').filter((l) => /^(造价\/|方案\/|\.gaea\/|项目文件台账)/.test(l))
// 递归列出工作区里每个文件（相对路径 :: 内容），核对「存量文件一个没动、一个没搬」用。
const snapshot = (root, skip = () => false) => { const out = []; const walk = (d, rel) => { for (const e of readdirSync(d, { withFileTypes: true })) { const r = rel ? `${rel}/${e.name}` : e.name; if (e.isDirectory()) walk(join(d, e.name), r); else if (!skip(r)) out.push(`${r} :: ${readFileSync(join(d, e.name), 'utf8')}`) } }; walk(root, ''); return out.sort() }

const COST_TREE = ['造价/交付', '造价/交互文件', '造价/原始文件', '造价/原始文件/招标与清单', '造价/原始文件/图纸', '造价/原始文件/技术资料',
  '造价/参考资料/询价与信息价', '造价/参考资料/历史测算', '造价/工作底稿/口径与假设', '造价/工作底稿/资料梳理', '造价/工作底稿/复核与修订', '造价/入库记录', '.gaea/work']
const PROPOSAL_TREE = ['方案/交付', '方案/交互文件', '方案/原始文件', '方案/原始文件/招标与任务书', '方案/原始文件/图纸', '方案/原始文件/技术资料',
  '方案/参考资料/历史方案', '方案/参考资料/模板与样例', '方案/编制', '方案/编制/章节', '方案/编制/图件', '方案/编制/草稿', '方案/方案库录入']
const block = (mode, version, note) => [`<!-- gaea:conventions v${version} mode=${mode} -->`, `## 文件存放规范（Gaea · ${mode}）〔${note}〕`, '<!-- /gaea:conventions -->'].join('\n')

// ── 预设映射 ──────────────────────────────────────────────────
check('modeOf: 造价 / 方案 / 编程在表', ['cost', 'proposal', 'code'].every((m) => ws.modeOf(m) === m))
check('modeOf: standard（上游默认预设，带全套文件工具的编码代理）按编程对待', ws.modeOf('standard') === 'code')
// 聊天板块固定在 default-workspace、工具白名单没有任何文件工具、也不装 AGENTS.md 注入件——
// 给它种的树模型写不进、规范块看不到。chat 不在表里 = 不播种；check-patch-yaml 钉住前提。
check('modeOf: chat 不在表（聊天没有文件工具，不建树）', ws.modeOf('chat') === null)
check('modeOf: wenxue/pantheon/acp 不在表', ['wenxue', 'pantheon', 'pantheon-gaea', 'acp:pantheon-codex'].every((p) => ws.modeOf(p) === null))

// ── 造价：全新工作空间播种按造价工作方式分层的树 ──────────────
const cost = fresh('cost-ws')
const r1 = ws.ensureWorkspace(cost, 'cost', { home: homeProbe })
check('cost: 播种 ok 且有变更', r1.ok === true && r1.changed.length > 0, JSON.stringify(r1))
check('cost: 树=原始文件(3)·参考资料(2)·工作底稿(3)·交付·交互文件·入库记录 + 共用 .gaea/work', COST_TREE.every((d) => has(cost, d)))
check('cost: 模式根下只有这六个目录（没有方案式的目录，也没有多余目录）', sameSet(readdirSync(join(cost, '造价')), ['交互文件', '入库记录', '原始文件', '参考资料', '工作底稿', '交付']), JSON.stringify(readdirSync(join(cost, '造价'))))
check('cost: 工作区根只有 造价/ .gaea/ AGENTS.md 台账（不在根上另起目录）', sameSet(readdirSync(cost), ['.gaea', '造价', 'AGENTS.md', '项目文件台账.md']), JSON.stringify(readdirSync(cost)))
check('cost: AGENTS.md 一块造价规范', modeBlocks(cost).length === 1 && readAgents(cost).includes(`v${V} mode=cost`) && readAgents(cost).includes('文件存放规范（Gaea · 造价）'))
check('cost: 规范块带目录表（每个目录一行：路径 + 用途）', COST_TREE.filter((d) => !d.startsWith('.gaea')).every((d) => readAgents(cost).includes(`${d}/`)) && readAgents(cost).includes('```text'))
check('cost: 目录表 19 行、用途列逐行对齐', tableRows(cost).length === 19 && new Set(tableRows(cost).map(docColumn)).size === 1, JSON.stringify(tableRows(cost).map(docColumn)))
check('cost: 规范含共同纪律（过程件进 .gaea/work）与造价交付纪律（只放最终版 + 归档）', readAgents(cost).includes('.gaea/work/<任务名>') && readAgents(cost).includes('造价/交付/归档-<日期>'))
check('cost: 规范写明参考资料只取价格、工作底稿不进交付', readAgents(cost).includes('只取价格，范围与工程量不从这里取') && readAgents(cost).includes('不进 `造价/交付/`'))
check('cost: 规范写明入库留痕', readAgents(cost).includes('造价/入库记录/'))
check('cost: 规范含混合协作指路（方案树 + 价格墙）', readAgents(cost).includes('方案/交付/') && readAgents(cost).includes('价格一律不取'))
check('cost: 根台账已建', has(cost, '项目文件台账.md') && readFileSync(join(cost, '项目文件台账.md'), 'utf8').includes('| 日期 | 文件 | 说明 |'))
// 台账模板带「现行版本」标记约定（2026-12-26 审计：方案块与 proposal-longform 技能都引用它，
// 此前模板里没有——按模板登记的台账装不下这些字段）。
const ledgerText = readFileSync(join(cost, '项目文件台账.md'), 'utf8')
check('cost: 台账模板写明「现行版本」标记约定', ledgerText.includes('**现行版本**') && ledgerText.includes('新增一行、不删旧行') && ledgerText.includes('已被 <日期> 版替代'))
check('cost: 规范块台账行带改版标记挪行', readAgents(cost).includes('把 **现行版本** 标记挪到新行'))

// ── 幂等：再跑一遍零变更、单块、内容逐字不变 ──────────────────
const beforeAgents = readAgents(cost)
const r2 = ws.ensureWorkspace(cost, 'cost', { home: homeProbe })
check('幂等: 二次播种零变更', r2.ok === true && r2.changed.length === 0, JSON.stringify(r2))
check('幂等: AGENTS.md 逐字不变', readAgents(cost) === beforeAgents)

// ── 共享工作空间：同目录再进方案，两棵树各自分层、两块规范并存 ───
const shared = fresh('shared-ws')
ws.ensureWorkspace(shared, 'cost', { home: homeProbe })
const costOnly = readAgents(shared)
ws.ensureWorkspace(shared, 'proposal', { home: homeProbe })
check('共享: 方案树=原始文件(3)·参考资料(2)·编制(3)·交付·交互文件·方案库录入', PROPOSAL_TREE.every((d) => has(shared, d)))
check('共享: 方案与造价两棵树不同（方案有编制/方案库录入，造价有工作底稿/入库记录，互不出现）', has(shared, '方案/编制') && has(shared, '方案/方案库录入') && has(shared, '造价/工作底稿') && has(shared, '造价/入库记录') && !has(shared, '方案/工作底稿') && !has(shared, '造价/编制'))
check('共享: 两块规范并存', modeBlocks(shared).length === 2 && readAgents(shared).includes('mode=cost') && readAgents(shared).includes('mode=proposal'))
check('共享: 后进模式不改先模式的块', readAgents(shared).includes(costOnly.slice(costOnly.indexOf('mode=cost'), costOnly.indexOf('<!-- /gaea:conventions -->'))))
check('共享: 台账只一本', existsSync(join(shared, '项目文件台账.md')))
check('共享: 方案块写明编制区（清单 json 放编制层 / 章节目录 / 图件相对引用）', readAgents(shared).includes('_manifest.json') && readAgents(shared).includes('方案/编制/章节/') && readAgents(shared).includes('../图件/'))
check('共享: 方案块写明方案库录入备源落点', readAgents(shared).includes('方案/方案库录入/<方案名>/'))
check('共享: 方案块含混合协作指路（造价交付 + 禁自编）', readAgents(shared).includes('造价/交付/') && readAgents(shared).includes('只从造价成果取'))
check('共享: 方案块含改版口径（底稿口径 + 保长不扩写）', readAgents(shared).includes('唯一底稿与最终口径') && readAgents(shared).includes('保长不扩写'))
check('共享: 方案块含「正文只引用正式依据」（内部口吻扫描）', readAgents(shared).includes('正文只引用正式依据') && readAgents(shared).includes('tone=true') && readAgents(shared).includes('checks=[tone]'))
check('共享: 方案块点明台账现行版本怎么读（带标记优先、无标记退回候选卡）', readAgents(shared).includes('台账里带 **现行版本** 标记的登记优先') && readAgents(shared).includes('最后一行登记放进候选卡'))
const r4 = ws.ensureWorkspace(shared, 'proposal', { home: homeProbe })
check('共享: 台账不重复登记、二次播种零变更', r4.changed.length === 0, JSON.stringify(r4))

// ── 聊天：退役——不建树、不建块 ────────────────────────────────
const chat = fresh('chat-ws')
const rChat = ws.ensureWorkspace(chat, 'chat', { home: homeProbe })
check('chat: 不再是可播种的模式', rChat.ok === false && rChat.reason === 'unknown mode: chat', JSON.stringify(rChat))
check('chat: 不建 聊天/ 任何子目录、不建台账、不建 AGENTS.md', readdirSync(chat).length === 0, JSON.stringify(readdirSync(chat)))

// ── 编程：有用户 AGENTS.md 的仓库零足迹 ───────────────────────
const repo = fresh('code-repo')
writeFileSync(join(repo, 'AGENTS.md'), '# My repo rules\n\nkeep it clean\n', 'utf8')
const r5 = ws.ensureWorkspace(repo, 'code', { home: homeProbe })
check('code: 用户 AGENTS.md 逐字不碰', readAgents(repo) === '# My repo rules\n\nkeep it clean\n')
check('code: 仓库里不播种目录', r5.changed.length === 0 && sameSet(readdirSync(repo), ['AGENTS.md']), JSON.stringify(r5))

// ── 编程：无 AGENTS.md 的目录补最小壳（不带任何目录） ──────────
const codeFresh = fresh('code-fresh')
ws.ensureWorkspace(codeFresh, 'code', { home: homeProbe })
check('code: 无 AGENTS.md 时建壳带编程规范', readAgents(codeFresh).includes('Gaea · 编程') && readAgents(codeFresh).includes('不建模式目录'))
check('code: 规范块只说明 .gaea/work 一个去处，不真建目录', readAgents(codeFresh).includes('.gaea/work/<任务名>/') && sameSet(readdirSync(codeFresh), ['AGENTS.md']))

// ── 用户自己的 AGENTS.md（无标记）：造价模式也不碰文件、只建树 ─
const userWs = fresh('user-agents-ws')
writeFileSync(join(userWs, 'AGENTS.md'), '# Project memory\n\n我的项目规矩，别动。\n', 'utf8')
ws.ensureWorkspace(userWs, 'cost', { home: homeProbe })
check('用户 AGENTS.md: 一字不碰', readAgents(userWs) === '# Project memory\n\n我的项目规矩，别动。\n')
check('用户 AGENTS.md: 树与台账照常播种', has(userWs, '造价/交付') && has(userWs, '造价/工作底稿/口径与假设') && has(userWs, '项目文件台账.md'))

// ── 聊天遗留清理（v5 及以前给聊天 / standard 会话种下的东西）──────
const LEGACY_CHAT = block('chat', 5, 'v5 旧块，应清掉')
const legacy = fresh('legacy-ws')
mkdirSync(join(legacy, '聊天', '交付'), { recursive: true })
writeFileSync(join(legacy, 'AGENTS.md'), ['# Project memory', '', LEGACY_CHAT, '', block('cost', 5, 'v5 旧块'), '', '## Notes'].join('\n') + '\n', 'utf8')
const rLegacy = ws.ensureWorkspace(legacy, 'proposal', { home: homeProbe })
const legacyAgents = readAgents(legacy)
check('遗留: chat 规范块清掉、其余模式的块一字不动', !legacyAgents.includes('mode=chat') && legacyAgents.includes(block('cost', 5, 'v5 旧块')) && modeBlocks(legacy).length === 2)
check('遗留: 空的 聊天/交付 与 聊天/ 删掉', !has(legacy, '聊天') && rLegacy.changed.includes('-聊天\\交付') && rLegacy.changed.includes('-聊天'), JSON.stringify(rLegacy))
check('遗留: 清块后块与块之间仍只隔一个空行（没留一串空行）', !legacyAgents.includes('\n\n\n') && legacyAgents.includes('<!-- /gaea:conventions -->\n\n## Notes'))
check('遗留: 本模式块还没有时第一处 chat 块原地换成新块，回执记明', legacyAgents.indexOf(`v${V} mode=proposal`) < legacyAgents.indexOf('v5 mode=cost') && rLegacy.changed.includes('AGENTS.md(-chat→+proposal)'), JSON.stringify(rLegacy))
check('遗留: 再播种零变更（幂等）', ws.ensureWorkspace(legacy, 'proposal', { home: homeProbe }).changed.length === 0)
// 只有 chat 块：原地换成新块，外壳还在、不是空壳
const legacyOnly = fresh('legacy-only-ws')
mkdirSync(join(legacyOnly, '聊天', '交付'), { recursive: true })
writeFileSync(join(legacyOnly, 'AGENTS.md'), `# Project memory\n\n${LEGACY_CHAT}\n\n## Notes\n\n<!-- 在这里记录项目约定。 -->\n`, 'utf8')
const rOnly = ws.ensureWorkspace(legacyOnly, 'code', { home: homeProbe })
const onlyAgents = readAgents(legacyOnly)
check('遗留独块: 原地换成编程块（外壳还在、Notes 还在）', onlyAgents.startsWith('# Project memory\n\n<!-- gaea:conventions') && onlyAgents.includes(`v${V} mode=code`) && !onlyAgents.includes('mode=chat') && onlyAgents.includes('## Notes\n\n<!-- 在这里记录项目约定。 -->') && modeBlocks(legacyOnly).length === 1 && rOnly.changed.includes('AGENTS.md(-chat→+code)'), JSON.stringify(rOnly))
check('遗留独块: 编程模式仍不建目录', !has(legacyOnly, '聊天') && !has(legacyOnly, '.gaea'))
// 聊天/ 里有用户文件：目录一字不动，只清规范块
const legacyKept = fresh('legacy-kept-ws')
mkdirSync(join(legacyKept, '聊天', '交付'), { recursive: true })
writeFileSync(join(legacyKept, '聊天', '交付', '用户自己的文件.md'), '别删我\n', 'utf8')
writeFileSync(join(legacyKept, '聊天', '聊天记录.txt'), '别删我\n', 'utf8')
writeFileSync(join(legacyKept, 'AGENTS.md'), `# Project memory\n\n${LEGACY_CHAT}\n`, 'utf8')
const rKept = ws.ensureWorkspace(legacyKept, 'cost', { home: homeProbe })
check('遗留有文件: 聊天/ 里有文件就一个不动（只清规范块）', readFileSync(join(legacyKept, '聊天', '交付', '用户自己的文件.md'), 'utf8') === '别删我\n' && readFileSync(join(legacyKept, '聊天', '聊天记录.txt'), 'utf8') === '别删我\n' && !rKept.changed.some((c) => c.startsWith('-')) && !readAgents(legacyKept).includes('mode=chat'), JSON.stringify(rKept))
// 负向对照：无标记的用户 AGENTS.md 旁边有空 聊天/——空壳目录可以清，AGENTS.md 没有标记就一字不碰
const legacyUser = fresh('legacy-user-ws')
mkdirSync(join(legacyUser, '聊天', '交付'), { recursive: true })
writeFileSync(join(legacyUser, 'AGENTS.md'), '# 我的规矩\n', 'utf8')
ws.ensureWorkspace(legacyUser, 'cost', { home: homeProbe })
check('遗留负向: 无标记的用户 AGENTS.md 一字不碰', readAgents(legacyUser) === '# 我的规矩\n' && !has(legacyUser, '聊天'))

// ── v5 → v6 存量升级：老树形状的工作区只增目录、不搬家、不动文件 ──
// 照丰宁皮革现场搭：v5 的三格树里有交付文件与归档、根台账已有人工登记、三块旧版规范
//（含 chat）、.gaea/work 里有过程件、根上有用户自己放的 原始文件/。
const upgrade = fresh('upgrade-ws')
for (const d of ['造价/交付', '造价/交互文件', '造价/原始文件', '造价/交付/归档-20261224', '方案/交付', '方案/交互文件', '方案/原始文件', '原始文件', '.gaea/work/丰宁皮革测算', '聊天/交付']) mkdirSync(join(upgrade, ...d.split('/')), { recursive: true })
writeFileSync(join(upgrade, '造价', '交付', '成本测算表_丰宁皮革土壤修复.xlsx'), 'xlsx-bytes', 'utf8')
writeFileSync(join(upgrade, '造价', '交付', '归档-20261224', '丰宁皮革项目投资可行性分析报告.docx'), 'docx-bytes', 'utf8')
writeFileSync(join(upgrade, '原始文件', '招标文件20261221100655.docx'), '用户放在根的原始文件', 'utf8')
writeFileSync(join(upgrade, '.gaea', 'work', '丰宁皮革测算', '_probe.py'), 'print(1)', 'utf8')
writeFileSync(join(upgrade, '项目文件台账.md'), '# 项目文件台账\n\n| 日期 | 文件 | 说明 |\n| --- | --- | --- |\n| 2026-12-24 | 造价/交付/成本测算表_丰宁皮革土壤修复.xlsx | **现行版本** 初版 |\n', 'utf8')
writeFileSync(join(upgrade, 'AGENTS.md'), ['# Project memory', '', block('cost', 5, 'v5 旧块'), '', block('proposal', 4, 'v4 旧块'), '', LEGACY_CHAT, '', '## Notes', '', '- 用户自己记的一条项目约定'].join('\n') + '\n', 'utf8')
const beforeFiles = snapshot(upgrade, (r) => r === 'AGENTS.md')
const rUp1 = ws.ensureWorkspace(upgrade, 'cost', { home: homeProbe })
const rUp2 = ws.ensureWorkspace(upgrade, 'proposal', { home: homeProbe })
const upAgents = readAgents(upgrade)
check('升级: 两个旧版本块都换新', upAgents.includes(`v${V} mode=cost`) && upAgents.includes(`v${V} mode=proposal`) && !upAgents.includes('〔v5 旧块〕') && !upAgents.includes('〔v4 旧块〕'))
check('升级: 变更回执记版本', rUp1.changed.includes('AGENTS.md(cost v5→v6)') && rUp2.changed.includes('AGENTS.md(proposal v4→v6)'), JSON.stringify([rUp1.changed, rUp2.changed]))
check('升级: chat 旧块清掉', !upAgents.includes('mode=chat'))
check('升级: 用户写在 Notes 里的约定还在', upAgents.includes('- 用户自己记的一条项目约定'))
check('升级: 新目录全部补齐', COST_TREE.every((d) => has(upgrade, d)) && PROPOSAL_TREE.every((d) => has(upgrade, d)))
check('升级: 存量文件一个没动、一个没搬（交付件 / 归档 / 根上的原始文件 / 过程件 / 台账）', JSON.stringify(snapshot(upgrade, (r) => r === 'AGENTS.md')) === JSON.stringify(beforeFiles))
check('升级: 旧目录名没改、原样还在', has(upgrade, '造价/交付') && has(upgrade, '造价/交互文件') && has(upgrade, '方案/原始文件'))
check('升级: 空 聊天/ 清掉', !has(upgrade, '聊天'))
check('升级: 升级后再播种零变更', ws.ensureWorkspace(upgrade, 'cost', { home: homeProbe }).changed.length === 0 && ws.ensureWorkspace(upgrade, 'proposal', { home: homeProbe }).changed.length === 0)

// ── 按模式刷新：旧版本块只换自己那块，别的模式块一字不动 ──────
const refresh = fresh('refresh-ws')
writeFileSync(join(refresh, 'AGENTS.md'), [
  '# Project memory',
  '',
  '<!-- gaea:conventions v0 mode=cost -->',
  '## 旧版造价规范（应被替换）',
  '<!-- /gaea:conventions -->',
  '',
  '<!-- gaea:conventions v0 mode=code -->',
  '## 旧版编程规范（应保持不动）',
  '<!-- /gaea:conventions -->',
  '',
  '## Notes',
].join('\n') + '\n', 'utf8')
ws.ensureWorkspace(refresh, 'cost', { home: homeProbe })
const afterCost = readAgents(refresh)
check('刷新: 造价块换新', afterCost.includes(`v${V} mode=cost`) && afterCost.includes('Gaea · 造价') && !afterCost.includes('旧版造价规范'))
check('刷新: 编程块保持旧版不动', afterCost.includes('v0 mode=code') && afterCost.includes('旧版编程规范'))
ws.ensureWorkspace(refresh, 'code', { home: homeProbe })
const afterCode = readAgents(refresh)
check('刷新: 编程块随后换新', afterCode.includes(`v${V} mode=code`) && !afterCode.includes('旧版编程规范'))

// ── 同模式两份旧块（手工粘贴出的异常文件）：全换，不留旧块 ─────
const dup = fresh('dup-ws')
writeFileSync(join(dup, 'AGENTS.md'), [
  '# Project memory',
  '',
  '<!-- gaea:conventions v0 mode=cost -->',
  '## 旧版造价规范（第一份）',
  '<!-- /gaea:conventions -->',
  '',
  '<!-- gaea:conventions v0 mode=cost -->',
  '## 旧版造价规范（第二份）',
  '<!-- /gaea:conventions -->',
  '',
  '## Notes',
].join('\n') + '\n', 'utf8')
const rDup = ws.ensureWorkspace(dup, 'cost', { home: homeProbe })
const dupAgents = readAgents(dup)
check('双块: 两份旧块都换新，旧文一个不剩', !dupAgents.includes('v0 mode=cost') && !dupAgents.includes('旧版造价规范') && (dupAgents.match(new RegExp(`v${V} mode=cost`, 'g')) || []).length === 2, JSON.stringify(rDup))
check('双块: 变更回执记版本', rDup.changed.includes(`AGENTS.md(cost v0→v${V})`), JSON.stringify(rDup))
check('双块: 再播种零变更（幂等）', ws.ensureWorkspace(dup, 'cost', { home: homeProbe }).changed.length === 0)

// ── 台账不覆盖已有人工台账 ────────────────────────────────────
const ledgerKeep = fresh('ledger-keep')
writeFileSync(join(ledgerKeep, '项目文件台账.md'), '# 人工台账\n\n我自己记的。\n', 'utf8')
ws.ensureWorkspace(ledgerKeep, 'cost', { home: homeProbe })
check('台账: 已有人工台账不覆盖', readFileSync(join(ledgerKeep, '项目文件台账.md'), 'utf8') === '# 人工台账\n\n我自己记的。\n')

// ── 硬边界 ───────────────────────────────────────────────────
const book = fresh('book-ws')
writeFileSync(join(book, '书籍信息.md'), '# 一本书\n', 'utf8')
check('边界: 文学书工作区跳过', ws.ensureWorkspace(book, 'cost', { home: homeProbe }).reason === 'wenxue book workspace' && !has(book, '造价'))
check('边界: 目录不存在跳过', ws.ensureWorkspace(join(work, 'no-such-dir'), 'cost', { home: homeProbe }).reason === 'dir missing')
check('边界: 盘根跳过', ws.ensureWorkspace('C:\\', 'cost', { home: homeProbe }).reason === 'volume root')
const homeWs = fresh('inside-home')
check('边界: DSH home 之内跳过', ws.ensureWorkspace(homeWs, 'cost', { home: work }).reason === 'inside DSH home' && !has(homeWs, '造价'))
check('边界: 空 cwd 拒绝', ws.ensureWorkspace('', 'cost', { home: homeProbe }).reason === 'no cwd')

// ── apply 接线（2026-12-26 审计）──
// agent/created 的载体是 scopeTarget(agent, agent)：agent 是普通对象不是 cordis Service，过滤
// 只看监听器有没有别的 agent 的 scope 标签——profile 根上的插件不带标签，普通 ctx.on 就收得到
// （12-23 记的「收不到」是误诊，见 apply 内注记）。这里用假 ctx 抓注册的处理器再手动派发，
// 钉住「三个挂点都在 + 收到就播种 + 模式取现行预设 + 不在表的预设不动」。
{
  const handlers = new Map()
  const mkCtx = (services = {}) => ({
    get: (name) => services[name],
    on: (event, handler) => { handlers.set(event, handler) },
    effect: (fn) => fn(),
    systemPrompt: { context: () => () => {} },
  })
  ws.apply(mkCtx())
  check('接线: agent/created / agent-preset/selected 两个监听都在', typeof handlers.get('agent/created') === 'function' && typeof handlers.get('agent-preset/selected') === 'function')
  const info = console.info
  console.info = () => {}
  try {
    const viaCreated = fresh('created-ws')
    handlers.get('agent/created')({ agent: { session: { header: { cwd: viaCreated, agentPreset: 'cost' } } } })
    // 处理器里 setImmediate 让一拍：等一轮宏任务再验
    await new Promise((r) => setTimeout(r, 30))
    check('接线: agent/created 收到即播种该会话工作区', has(viaCreated, '造价/交付') && has(viaCreated, '造价/工作底稿/口径与假设') && readAgents(viaCreated).includes(`v${V} mode=cost`))
    const subAgentWs = fresh('subagent-ws')
    handlers.get('agent/created')({ agent: { session: { header: { cwd: subAgentWs, agentPreset: 'pantheon-gaea' } } } })
    await new Promise((r) => setTimeout(r, 30))
    check('接线: 不在表的预设（席/子代理）不播种', !has(subAgentWs, '造价') && !has(subAgentWs, 'AGENTS.md'))
    const chatWs = fresh('chat-created-ws')
    handlers.get('agent/created')({ agent: { session: { header: { cwd: chatWs, agentPreset: 'chat' } } } })
    await new Promise((r) => setTimeout(r, 30))
    check('接线: 聊天会话不播种（没有 聊天/ 目录、没有 AGENTS.md）', readdirSync(chatWs).length === 0, JSON.stringify(readdirSync(chatWs)))
    const standardWs = fresh('standard-ws')
    handlers.get('agent/created')({ agent: { session: { header: { cwd: standardWs, agentPreset: 'standard' } } } })
    await new Promise((r) => setTimeout(r, 30))
    check('接线: standard 会话按编程对待——工作区根不再长出 聊天/ 与 .gaea/', !has(standardWs, '聊天') && !has(standardWs, '.gaea') && readAgents(standardWs).includes(`v${V} mode=code`))
    // 现行预设取上游投影，不取创建时的 header：header 写着文学（不在表里），投影说它是造价
    handlers.clear()
    const adoptedWs = fresh('adopted-ws')
    ws.apply(mkCtx({ agentPresets: { presetForSession: (s) => (s.header.cwd === adoptedWs ? 'cost' : null) } }))
    handlers.get('agent/created')({ agent: { session: { header: { cwd: adoptedWs, agentPreset: 'wenxue' } } } })
    await new Promise((r) => setTimeout(r, 30))
    check('接线: 模式取现行预设（header=文学、投影=造价 → 种造价树）', has(adoptedWs, '造价/交付') && has(adoptedWs, 'AGENTS.md') && readAgents(adoptedWs).includes(`v${V} mode=cost`), has(adoptedWs, 'AGENTS.md') ? readAgents(adoptedWs).slice(0, 80) : '(没播种)')
  } finally { console.info = info }
}

console.log(`\nworkspace-scaffold: ${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
