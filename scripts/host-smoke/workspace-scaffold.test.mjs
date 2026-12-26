// workspace-scaffold.test.mjs — gaea-workspace 播种器回归：四模式独立文件树（模式名
// 顶层目录）、共享工作空间多模式并存（各模式一块规范块、互不覆盖）、AGENTS.md 三态
// （新建/按模式刷新/用户文件不碰）、根台账共享、幂等、硬边界（文学书/DSH home/盘根/
// 缺目录）。全程临时目录，不碰真实工作空间。
// 用法：node workspace-scaffold.test.mjs <plugins/gaea-workspace/lib 目录>
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
if (!lib) { console.error('用法: node workspace-scaffold.test.mjs <plugins/gaea-workspace/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-workspace-smoke-'))
const cleanup = () => rmSync(work, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60_000).unref()

const ws = await import(pathToFileURL(join(lib, 'index.js')).href)

let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }
const fresh = (name) => { const p = join(work, name); mkdirSync(p, { recursive: true }); return p }
// 假 DSH home：一个与各测试工作空间互不嵌套的目录，供 home 守卫判定；专测「home 之内」
// 的那条再用 work 本身当 home。
const homeProbe = fresh('fake-dsh-home')
const readAgents = (root) => readFileSync(join(root, 'AGENTS.md'), 'utf8')
const modeBlocks = (root) => (readAgents(root).match(/<!-- gaea:conventions v\d+ mode=[a-z]+ -->/g) || [])

// ── 预设映射 ──────────────────────────────────────────────────
check('modeOf: 四模式在表', ['cost', 'proposal', 'chat', 'code'].every((m) => ws.modeOf(m) === m))
check('modeOf: standard（无板块默认预设）视作聊天', ws.modeOf('standard') === 'chat')
check('modeOf: wenxue/pantheon/acp 不在表', [ 'wenxue', 'pantheon', 'pantheon-gaea', 'acp:pantheon-codex' ].every((p) => ws.modeOf(p) === null))

// ── 造价：全新工作空间播种独立树 ──────────────────────────────
const cost = fresh('cost-ws')
const r1 = ws.ensureWorkspace(cost, 'cost', { home: homeProbe })
check('cost: 播种 ok 且有变更', r1.ok === true && r1.changed.length > 0, JSON.stringify(r1))
check('cost: 树=造价/ 下三目录 + 共用 .gaea/work', ['造价/交付', '造价/交互文件', '造价/原始文件', '.gaea/work'].every((d) => existsSync(join(cost, d))))
check('cost: AGENTS.md 一块造价规范', modeBlocks(cost).length === 1 && readAgents(cost).includes('mode=cost') && readAgents(cost).includes('文件存放规范（Gaea · 造价）'))
check('cost: 规范含共同纪律与造价交付纪律', readAgents(cost).includes('.gaea/work/<任务名>') && readAgents(cost).includes('造价/交付/归档-<日期>'))
check('cost: 规范含混合协作指路（方案树 + 价格墙）', readAgents(cost).includes('方案/交付/') && readAgents(cost).includes('价格一律不取'))
check('cost: 根台账已建', existsSync(join(cost, '项目文件台账.md')) && readFileSync(join(cost, '项目文件台账.md'), 'utf8').includes('| 日期 | 文件 | 说明 |'))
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

// ── 共享工作空间：同目录再进方案、聊天，各自树与块并存 ─────────
const shared = fresh('shared-ws')
ws.ensureWorkspace(shared, 'cost', { home: homeProbe })
const costOnly = readAgents(shared)
const r3 = ws.ensureWorkspace(shared, 'proposal', { home: homeProbe })
ws.ensureWorkspace(shared, 'chat', { home: homeProbe })
check('共享: 三棵模式树并存', ['造价/交付', '方案/交付', '方案/交互文件', '聊天/交付'].every((d) => existsSync(join(shared, d))))
check('共享: 三块规范并存', modeBlocks(shared).length === 3 && readAgents(shared).includes('mode=cost') && readAgents(shared).includes('mode=proposal') && readAgents(shared).includes('mode=chat'))
check('共享: 后进模式不改先模式的块', readAgents(shared).includes(costOnly.slice(costOnly.indexOf('mode=cost'), costOnly.indexOf('<!-- /gaea:conventions -->'))))
check('共享: 台账只一本', (readAgents(shared) ? existsSync(join(shared, '项目文件台账.md')) : false))
check('共享: 方案块含混合协作指路（造价交付 + 禁自编）', readAgents(shared).includes('造价/交付/') && readAgents(shared).includes('只从造价成果取'))
check('共享: 方案块含改版口径（底稿口径 + 保长不扩写）', readAgents(shared).includes('唯一底稿与最终口径') && readAgents(shared).includes('保长不扩写'))
check('共享: 方案块含「正文只引用正式依据」（内部口吻扫描）', readAgents(shared).includes('正文只引用正式依据') && readAgents(shared).includes('tone=true') && readAgents(shared).includes('checks=[tone]'))
check('共享: 方案块点明台账现行版本怎么读（带标记优先、无标记退回候选卡）', readAgents(shared).includes('台账里带 **现行版本** 标记的登记优先') && readAgents(shared).includes('最后一行登记放进候选卡'))
const r4 = ws.ensureWorkspace(shared, 'chat', { home: homeProbe })
check('共享: 台账不重复登记（变更里无台账项）', r4.changed.every((c) => !c.includes('台账')), JSON.stringify(r4))

// ── 聊天：独立树，无 原始文件/交互文件 ────────────────────────
const chat = fresh('chat-ws')
ws.ensureWorkspace(chat, 'chat', { home: homeProbe })
check('chat: 聊天/交付 与 .gaea/work 齐', existsSync(join(chat, '聊天', '交付')) && existsSync(join(chat, '.gaea', 'work')))
check('chat: 不建 造价式目录与台账', !existsSync(join(chat, '原始文件')) && !existsSync(join(chat, '交互文件')) && !existsSync(join(chat, '项目文件台账.md')))

// ── 编程：有用户 AGENTS.md 的仓库零足迹 ───────────────────────
const repo = fresh('code-repo')
writeFileSync(join(repo, 'AGENTS.md'), '# My repo rules\n\nkeep it clean\n', 'utf8')
const r5 = ws.ensureWorkspace(repo, 'code', { home: homeProbe })
check('code: 用户 AGENTS.md 逐字不碰', readAgents(repo) === '# My repo rules\n\nkeep it clean\n')
check('code: 仓库里不播种目录', !existsSync(join(repo, '聊天')) && !existsSync(join(repo, '.gaea')) && r5.changed.length === 0, JSON.stringify(r5))

// ── 编程：无 AGENTS.md 的目录补最小壳 ────────────────────────
const codeFresh = fresh('code-fresh')
ws.ensureWorkspace(codeFresh, 'code', { home: homeProbe })
check('code: 无 AGENTS.md 时建壳带编程规范', readAgents(codeFresh).includes('Gaea · 编程') && readAgents(codeFresh).includes('不建模式目录'))

// ── 用户自己的 AGENTS.md（无标记）：造价模式也不碰文件、只建树 ─
const userWs = fresh('user-agents-ws')
writeFileSync(join(userWs, 'AGENTS.md'), '# Project memory\n\n我的项目规矩，别动。\n', 'utf8')
ws.ensureWorkspace(userWs, 'cost', { home: homeProbe })
check('用户 AGENTS.md: 一字不碰', readAgents(userWs) === '# Project memory\n\n我的项目规矩，别动。\n')
check('用户 AGENTS.md: 树与台账照常播种', existsSync(join(userWs, '造价', '交付')) && existsSync(join(userWs, '项目文件台账.md')))

// ── 按模式刷新：旧版本块只换自己那块，别的模式块一字不动 ──────
const refresh = fresh('refresh-ws')
writeFileSync(join(refresh, 'AGENTS.md'), [
  '# Project memory',
  '',
  '<!-- gaea:conventions v0 mode=cost -->',
  '## 旧版造价规范（应被替换）',
  '<!-- /gaea:conventions -->',
  '',
  '<!-- gaea:conventions v0 mode=chat -->',
  '## 旧版聊天规范（应保持不动）',
  '<!-- /gaea:conventions -->',
  '',
  '## Notes',
].join('\n') + '\n', 'utf8')
ws.ensureWorkspace(refresh, 'cost', { home: homeProbe })
const afterCost = readAgents(refresh)
check('刷新: 造价块换新', afterCost.includes('v5 mode=cost') && afterCost.includes('Gaea · 造价') && !afterCost.includes('旧版造价规范'))
check('刷新: 聊天块保持旧版不动', afterCost.includes('v0 mode=chat') && afterCost.includes('旧版聊天规范'))
ws.ensureWorkspace(refresh, 'chat', { home: homeProbe })
const afterChat = readAgents(refresh)
check('刷新: 聊天块随后换新', afterChat.includes('v5 mode=chat') && !afterChat.includes('旧版聊天规范'))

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
check('双块: 两份旧块都换新，旧文一个不剩', !dupAgents.includes('v0 mode=cost') && !dupAgents.includes('旧版造价规范') && (dupAgents.match(/v5 mode=cost/g) || []).length === 2, JSON.stringify(rDup))
check('双块: 变更回执记版本', rDup.changed.some((c) => c === 'AGENTS.md(cost v0→v5)'), JSON.stringify(rDup))
check('双块: 再播种零变更（幂等）', ws.ensureWorkspace(dup, 'cost', { home: homeProbe }).changed.length === 0)

// ── 台账不覆盖已有人工台账 ────────────────────────────────────
const ledgerKeep = fresh('ledger-keep')
writeFileSync(join(ledgerKeep, '项目文件台账.md'), '# 人工台账\n\n我自己记的。\n', 'utf8')
ws.ensureWorkspace(ledgerKeep, 'cost', { home: homeProbe })
check('台账: 已有人工台账不覆盖', readFileSync(join(ledgerKeep, '项目文件台账.md'), 'utf8') === '# 人工台账\n\n我自己记的。\n')

// ── 硬边界 ───────────────────────────────────────────────────
const book = fresh('book-ws')
writeFileSync(join(book, '书籍信息.md'), '# 一本书\n', 'utf8')
check('边界: 文学书工作区跳过', ws.ensureWorkspace(book, 'cost', { home: homeProbe }).reason === 'wenxue book workspace' && !existsSync(join(book, '造价')))
check('边界: 目录不存在跳过', ws.ensureWorkspace(join(work, 'no-such-dir'), 'cost', { home: homeProbe }).reason === 'dir missing')
check('边界: 盘根跳过', ws.ensureWorkspace('C:\\', 'cost', { home: homeProbe }).reason === 'volume root')
const homeWs = fresh('inside-home')
check('边界: DSH home 之内跳过', ws.ensureWorkspace(homeWs, 'cost', { home: work }).reason === 'inside DSH home' && !existsSync(join(homeWs, '造价')))
check('边界: 空 cwd 拒绝', ws.ensureWorkspace('', 'cost', { home: homeProbe }).reason === 'no cwd')

// ── apply 接线（2026-12-26 审计）──
// agent/created 的载体是 scopeTarget(agent, agent)：agent 是普通对象不是 cordis Service，过滤
// 只看监听器有没有别的 agent 的 scope 标签——profile 根上的插件不带标签，普通 ctx.on 就收得到
// （12-23 记的「收不到」是误诊，见 apply 内注记）。这里用假 ctx 抓注册的处理器再手动派发，
// 钉住「三个挂点都在 + 收到就播种 + 模式取现行预设 + 非四模式预设不动」。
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
  const viaCreated = fresh('created-ws')
  const info = console.info
  console.info = () => {}
  try {
    handlers.get('agent/created')({ agent: { session: { header: { cwd: viaCreated, agentPreset: 'cost' } } } })
    // 处理器里 setImmediate 让一拍：等一轮宏任务再验
    await new Promise((r) => setTimeout(r, 30))
    check('接线: agent/created 收到即播种该会话工作区', existsSync(join(viaCreated, '造价', '交付')) && readAgents(viaCreated).includes('v5 mode=cost'))
    const subAgentWs = fresh('subagent-ws')
    handlers.get('agent/created')({ agent: { session: { header: { cwd: subAgentWs, agentPreset: 'pantheon-gaea' } } } })
    await new Promise((r) => setTimeout(r, 30))
    check('接线: 非四模式预设（席/子代理）不播种', !existsSync(join(subAgentWs, '造价')) && !existsSync(join(subAgentWs, 'AGENTS.md')))
    // 现行预设取上游投影，不取创建时的 header：header 写着文学（不在表里），投影说它是造价
    handlers.clear()
    const adoptedWs = fresh('adopted-ws')
    ws.apply(mkCtx({ agentPresets: { presetForSession: (s) => (s.header.cwd === adoptedWs ? 'cost' : null) } }))
    handlers.get('agent/created')({ agent: { session: { header: { cwd: adoptedWs, agentPreset: 'wenxue' } } } })
    await new Promise((r) => setTimeout(r, 30))
    check('接线: 模式取现行预设（header=文学、投影=造价 → 种造价树）', existsSync(join(adoptedWs, '造价', '交付')) && existsSync(join(adoptedWs, 'AGENTS.md')) && readAgents(adoptedWs).includes('v5 mode=cost'), existsSync(join(adoptedWs, 'AGENTS.md')) ? readAgents(adoptedWs).slice(0, 80) : '(没播种)')
  } finally { console.info = info }
}

console.log(`\nworkspace-scaffold: ${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
