// memory.test.mjs — 记忆中枢（gaea-memory）宿主半边回归。
//
// 覆盖：三层归属与硬隔离（全局 / 模式 / 工作空间；子代理沿父会话取归属）、会话常驻块
// （固化正文 + 三层索引）、检索（字面 + 假向量 + 假精排）、remember 的审批门（放行 / 拒绝 /
// 完全权限回落问答卡：确认、拒绝、自答、子代理挂根代理、无通道拒、审批没人应答回落 /
// unattendedWrites 放行）、脱敏、撞名、近邻、回收站、移动归属、文件布局与
// 文件头往返、本地引擎绑定（只走本机地址）。全部在临时家里跑，fetch 只放行假引擎。
// 用法：node memory.test.mjs <plugins/gaea-memory/lib 目录>
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const FAKE = 'http://127.0.0.1:9/v1'
// 测试安全网：只放行假引擎地址，其余一律拒绝（宿主半边回归不联网）。
globalThis.fetch = function (url, init) {
  if (!String(url).startsWith(FAKE)) throw new Error('测试安全网：宿主半边回归不联网')
  return fakeEngine(url, init)
}

const home = mkdtempSync(join(tmpdir(), 'gaea-memory-home-'))
const cleanup = () => rmSync(home, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()
process.env.DSH_HOME = home
for (const k of ['GAEA_MEMORY_EMBED_URL', 'GAEA_MEMORY_EMBED_MODEL', 'GAEA_MEMORY_RERANK_URL', 'GAEA_MEMORY_RERANK_MODEL']) delete process.env[k]

// ── 假本地引擎：向量按「关键词袋」构造（不含任何关键词的文本是零向量，彼此不相似），
// 精排看文档含不含查询头两个字 ──
const VOCAB = ['对白', '引号', '小雪', '妹妹', 'pnpm', '构建', '简洁', '结论', 'verify']
const engineCalls = []
async function fakeEngine(url, init) {
  const body = init && init.body ? JSON.parse(init.body) : {}
  engineCalls.push(String(url).slice(FAKE.length))
  if (url.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'bge-m3' }, { id: 'bge-reranker-v2-m3' }] }), { status: 200 })
  if (url.endsWith('/embeddings')) {
    const vec = (text) => Float32Array.from(VOCAB.map((w) => (text.includes(w) ? 1 : 0)))
    return new Response(JSON.stringify({ data: body.input.map((text, index) => ({ index, embedding: Array.from(vec(text)) })) }), { status: 200 })
  }
  if (url.endsWith('/rerank')) {
    const results = body.documents.map((d, index) => ({ index, relevance_score: d.includes(body.query.slice(0, 2)) ? 2 : -3 })).sort((a, b) => b.relevance_score - a.relevance_score)
    return new Response(JSON.stringify({ results }), { status: 200 })
  }
  return new Response('{}', { status: 404 })
}

// ── 模型中心绑定夹具（记忆只认这里的 embed / rerank 绑定）──
const mcDir = join(home, 'storages', 'gaea-modelcenter')
mkdirSync(mcDir, { recursive: true })
const writeBinding = (baseUrl) => {
  writeFileSync(join(mcDir, 'config.json'), JSON.stringify({ version: 1, capabilities: { embed: { engine: 'herdsman', model: 'bge-m3' }, rerank: { engine: 'herdsman', model: 'bge-reranker-v2-m3' } } }), 'utf8')
  writeFileSync(join(mcDir, 'engines.json'), JSON.stringify({ engines: { herdsman: { baseUrl, enabled: true } } }), 'utf8')
}
writeBinding(FAKE)

// ── 假宿主 ──
const wsA = 'C:/Books/日本之家'
const wsB = 'D:/proj/x'
const sessA = { id: 'sA', header: { agentPreset: 'wenxue', cwd: wsA } }
const sessCode = { id: 'sC', header: { agentPreset: 'code', cwd: wsB } }
const agents = { list: () => [], get: (id) => ({ p1: { session: { id: 'p1', header: { agentPreset: 'cost', cwd: 'E:/造价/项目' } } } })[id] }
const approvals = []
// 审批结果由 outcome 控制；每次请求都把卡面摘要记进 approvals（断言用）。
let outcome = 'allowed-once'
const approval = {
  config: { policy: 'ask' },
  overrideOf: () => undefined,
  request: async (req) => {
    approvals.push(req.reason)
    return outcome
  },
}
const tools = []
// 常驻块挂的是 systemPrompt.context（运行期上下文快照），不是 section。
const contexts = []
const handlers = {}
// 每个监听注册时带的 options（ctx.on 第三参）：留作取证，接线断言不再要求 global。
const handlerOptions = {}
const routes = []
const effects = []
const connection = { fetch: { register: (route) => routes.push(route) } }
// 假问答通路（ctx.userQuestions）：记录收到的确认卡，答案由 qReply 控制。
const asks = []
let qReply = { answers: [{ id: 'gaea-memory:confirm', selected: ['确认'] }] }
const userQuestions = { ask: async (req) => { asks.push(req); return qReply } }
const services = { connection, agents, approval, userQuestions }
const ctx = {
  effect: (fn, label) => {
    const d = fn()
    effects.push({ label, dispose: typeof d === 'function' ? d : null })
    return d
  },
  get: (name) => services[name],
  inject: (_deps, cb) => cb({ connection, get: (n) => services[n] }),
  on: (event, handler, options) => { (handlers[event] ||= []).push(handler); (handlerOptions[event] ||= []).push(options) },
  tools: { register: (def) => tools.push(def) },
  systemPrompt: { context: (spec) => { contexts.push(spec); return () => {} } },
}

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
const M = await import(pathToFileURL(join(lib, 'model.js')).href)
await mod.apply(ctx, {})

let pass = 0
let fail = 0
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) }
}
const route = routes.find((r) => r.path === '/api/gaea-memory')
const rpc = async (endpoint, payload = {}) => {
  const res = await route.fetch(new Request('http://gaea.local/api/gaea-memory', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload }),
  }))
  return res.json()
}
const execOf = (session) => ({ agent: { session }, callId: 'c1', signal: new AbortController().signal })
const tool = (name) => tools.find((t) => t.name === name)
const run = (name, args, session) => tool(name).execute(args, execOf(session))
const createAgent = (session) => Promise.all((handlers['agent/created'] || []).map((h) => h({ agent: { session }, source: 'startup' })))
const key = (level, mode, ws, name) => M.keyOf(M.locOf(level, mode, ws), name)
const K = {
  g1: key('global', '', '', '回复要简洁'),
  wm: key('mode', 'wenxue', '', '对白不加引号'),
  ww: key('workspace', 'wenxue', M.workspaceKeyOf(wsA), '日本之家人物'),
  cm: key('mode', 'code', '', '构建命令'),
  cw: key('workspace', 'code', M.workspaceKeyOf(wsB), 'x-仓库口径'),
  wm2: key('mode', 'wenxue', '', '文学提交口径'),
}
const root = join(home, 'storages', 'gaea-memory')

// ── 接线面 ──
check('注册两个工具：remember / memory_search', tools.map((t) => t.name).sort().join(',') === 'memory_search,remember', tools.map((t) => t.name).join(','))
check('remember 的 level 枚举 = 三层（宿主在执行前校验参数）', JSON.stringify(tool('remember').parameters.properties.level.enum) === '["global","mode","workspace"]')
check('remember 的参数清单（V4 remember 同名字段）', ['action', 'level', 'name', 'title', 'description', 'type', 'tags', 'pinned', 'body'].every((k) => tool('remember').parameters.properties[k]), Object.keys(tool('remember').parameters.properties).join(','))
check('memory_search 的参数：query / name / limit', ['query', 'name', 'limit'].every((k) => tool('memory_search').parameters.properties[k]))
// 业务人格是 complete 整份系统提示：宿主拼装后别的 section 全丢，所以常驻块必须走
// context（上游 time-context / skill-catalog 同路）；required：关掉可选运行期上下文时也在。
check('注入块只登记一个 systemPrompt.context（name / order / required / 不插值），不登记 section', contexts.length === 1 && contexts[0].name === 'gaea-memory:index' && contexts[0].order === 150 && contexts[0].required === true && contexts[0].interpolate === false, JSON.stringify(contexts.map((s) => s.name)))
check('监听 agent/created 与 agent/disposed（普通挂法，不需要 global）', (handlers['agent/created'] || []).length === 1 && (handlers['agent/disposed'] || []).length === 1)
check('监听 agent-preset/selected（活体切预设的唯一覆盖）', (handlers['agent-preset/selected'] || []).length === 1)
// 真 cordis + 真 dsh-scope，按上游真实形态对照（2026-12-26 审计勘误：此前这里把 agent 伪造成
// cordis Service、得出「根级普通监听器收不到」，是错模型——上游 ReactLoopAgent 是普通对象）。
// 上游 dsh-agent 的载体 = scopeTarget(agent, agent)：agent 不带 Context.filter，过滤只剩 scope
// 标签匹配——profile 根上的插件（gaea-memory 同位）不带标签，一律放行；挂在某个 agent scope
// 里的监听器只收得到自己那个 scope 链上的事件。上游哪天改了过滤语义，这一条先红。
{
  const repoRoot = join(lib, '..', '..', '..')
  let real = ''
  try {
    const cordis = await import(pathToFileURL(join(repoRoot, 'node_modules', '@deepseek-ai', 'cordis', 'lib', 'index.js')).href)
    const dshScope = await import(pathToFileURL(join(repoRoot, 'node_modules', '@deepseek-ai', 'dsh-scope', 'lib', 'index.js')).href)
    const app = new cordis.Context()
    const seen = []
    const agentsReal = [{ id: 'agent-1' }, { id: 'agent-2' }]
    app.plugin((c) => {
      c.on('agent/created', ({ agent }) => { seen.push(`root:${agent.id}`) })
      // 挂在 agent-1 自己 scope 里的件：只收得到 agent-1 的事件
      dshScope.createScope(c, agentsReal[0]).ctx.on('agent/created', ({ agent }) => { seen.push(`scoped:${agent.id}`) })
    })
    if (typeof app.start === 'function') await app.start()
    await new Promise((r) => setTimeout(r, 30))
    for (const agent of agentsReal) {
      const args = [dshScope.scopeTarget(agent, agent), 'agent/created', { agent, source: 'startup' }]
      for (const cb of app.events.dispatch('emit', args)) cb(...args)
    }
    real = seen.sort().join(',')
    await (typeof app.stop === 'function' ? app.stop() : Promise.resolve())
  } catch (e) {
    real = 'ERR ' + String((e && e.message) || e)
  }
  check('真 cordis：普通对象 agent 的载体派发，根级普通监听器每个 agent 都收得到；挂在某个 agent scope 里的只收自己那个', real === 'root:agent-1,root:agent-2,scoped:agent-1', real)
}
check('RPC 路由 /api/gaea-memory 已挂', !!route && route.methods.join(',') === 'POST')
check('没有会话时不注入（空串）', contexts[0].text({ session: { id: 'nobody' } }) === '')

// ── 存：三层各落一条 ──
const save = async (payload) => (await rpc('save', { force: true, ...payload }))
const r1 = await save({ level: 'global', name: '回复要简洁', description: '用户要短回答，先给结论', body: '先给结论，再给必要的依据。', type: 'user' })
const r2 = await save({ level: 'mode', mode: 'wenxue', name: '对白不加引号', description: '文学板块的所有作品对白不加引号', body: '所有人物对白直接写，不用引号包裹。', pinned: true })
const r3 = await save({ level: 'workspace', mode: 'wenxue', wsPath: wsA, name: '日本之家人物', description: '主角妹妹叫小雪', body: '主角的妹妹叫小雪，住在札幌。' })
const r4 = await save({ level: 'mode', mode: 'code', name: '构建命令', description: '构建走 verify-all', body: '改完跑 node scripts/verify-all.mjs。' })
const r5 = await save({ level: 'workspace', mode: 'code', wsPath: wsB, name: 'x-仓库口径', description: 'x 仓库用 pnpm', body: 'x 仓库装依赖用 pnpm，不用 npm。' })
const r6 = await save({ level: 'mode', mode: 'wenxue', name: '文学提交口径', description: '章节写完先跑字数核对', body: '每章写完跑 wenxue_count 核字数再提交。' })
check('六条都落盘', [r1, r2, r3, r4, r5, r6].every((r) => r.ok && r.value.saved && r.value.entry.key), JSON.stringify([r1, r2, r3, r4, r5, r6].map((r) => r.ok && r.value.entry.key)))
check('键 = 层级/模式/工作区/名称', [r1, r2, r3, r4, r5, r6].map((r) => r.value.entry.key).join('|') === [K.g1, K.wm, K.ww, K.cm, K.cw, K.wm2].join('|'), [r1, r2, r3, r4, r5, r6].map((r) => r.value.entry.key).join('|'))

// ── 文件布局：目录即归属 ──
const tree = readdirSync(root, { recursive: true }).map(String).map((p) => p.replace(/\\/g, '/')).sort()
const has = (p) => tree.includes(p)
check('全局条目落在 _global/', has('_global/回复要简洁.md'))
check('模式级条目落在 <模式>/_mode/', has('wenxue/_mode/对白不加引号.md') && has('code/_mode/构建命令.md'))
check('工作空间条目落在 <模式>/<工作区键>/，带 _workspace.json', has(`wenxue/${M.workspaceKeyOf(wsA)}/日本之家人物.md`) && has(`wenxue/${M.workspaceKeyOf(wsA)}/_workspace.json`))
check('派生索引在 _index/index.db', has('_index/index.db'))
const wsMeta = JSON.parse(readFileSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '_workspace.json'), 'utf8'))
check('工作区元数据记原始路径与展示名', wsMeta.path === wsA && wsMeta.name === '日本之家', JSON.stringify(wsMeta))
// 文件头往返：读出来 → 写回去 → 字节相同
const file2 = readFileSync(join(root, 'wenxue', '_mode', '对白不加引号.md'), 'utf8')
const e2 = M.parseEntry(file2, '对白不加引号')
check('文件头解析：标题缺省回落名称 / 摘要 / 类型 / 固化 / 时间', e2.title === '' && M.displayTitle(e2) === '对白不加引号' && e2.summary === '文学板块的所有作品对白不加引号' && e2.type === 'project' && e2.pinned === true && e2.created > 0 && e2.origin === 'manual', JSON.stringify(e2))
check('文件头往返字节相同', M.renderEntryFile(e2) === file2)
check('用户手加的头行写回时保留', (() => { const t = file2.replace('type: project', 'type: project\nmood: calm'); const e = M.parseEntry(t, 'x'); return e.extra.includes('mood: calm') && M.renderEntryFile(e).includes('mood: calm') })())

// ── 清单与隔离 ──
const inv = (await rpc('inventory')).value
check('inventory 列出全部条目', inv.entries.length === 6 && inv.revision >= 6, String(inv.entries.length))
check('工作区清单带路径', inv.workspaces.length === 2 && inv.workspaces.find((w) => w.mode === 'wenxue').path === wsA, JSON.stringify(inv.workspaces))
check('模式清单给中文名', inv.modes.find((m) => m.mode === 'wenxue')?.label === '文学' && inv.modes.find((m) => m.mode === 'code')?.label === '编程工作台', JSON.stringify(inv.modes))
const namesOf = (scope) => scope.map((e) => e.name).sort().join(',')
const pA = (await rpc('preview', { mode: 'wenxue', wsPath: wsA })).value
check('文学@日本之家：全局 + 文学模式级 + 本工作区', namesOf(pA.visible) === '回复要简洁,对白不加引号,文学提交口径,日本之家人物', namesOf(pA.visible))
const pA2 = (await rpc('preview', { mode: 'wenxue', wsPath: 'C:/Books/别的书' })).value
check('文学@别的书：看不见别的工作区', namesOf(pA2.visible) === '回复要简洁,对白不加引号,文学提交口径', namesOf(pA2.visible))
const pC = (await rpc('preview', { mode: 'code', wsPath: wsB })).value
check('编程@x 仓库：看不见文学条目', namesOf(pC.visible) === 'x-仓库口径,回复要简洁,构建命令', namesOf(pC.visible))
const pN = (await rpc('preview', {})).value
check('无预设：只看得见全局', namesOf(pN.visible) === '回复要简洁', namesOf(pN.visible))
check('工作区键：大小写与斜杠归一', M.workspaceKeyOf('c:\\BOOKS\\日本之家') === M.workspaceKeyOf(wsA))

// ── 常驻块 ──
await createAgent(sessA)
const blockA = contexts[0].text({ session: sessA })
console.log('--- 常驻块（文学@日本之家）---\n' + blockA + '---')
check('会话开头有记忆块', blockA.startsWith('## 记忆'), blockA.slice(0, 40))
// 上游 assembleContextFor 恒带 context.session（agent 兜底分支已删，2026-12-19 审计）：
// text 回调只认 session，没有 session 就给空串，不抛。
check('text 回调只认 context.session（上游恒给；缺了给空串不抛）', contexts[0].text({ session: sessA }) === blockA && contexts[0].text({}) === '' && contexts[0].text({ agent: { session: sessA } }) === '')
check('固化条目正文进块', blockA.includes('【固化记忆】') && blockA.includes('所有人物对白直接写'))
check('三层分组标题（固化条目只列一次，不重进索引）', blockA.includes('### 全局（1）') && blockA.includes('### 模式级 · 文学（1）') && blockA.includes('### 本工作空间（日本之家）（1）'), blockA)
check('固化条目不在索引里重列（只出现一次引用键）', (blockA.match(/\[MEM:对白不加引号\]/g) || []).length === 1)
await createAgent(sessCode)
const blockC = contexts[0].text({ session: sessCode })
check('另一模式的会话拿到另一份块（隔离）', blockC.includes('[MEM:构建命令]') && blockC.includes('[MEM:x-仓库口径]') && !blockC.includes('对白不加引号') && !blockC.includes('日本之家人物'))
check('会话内的块不随库变动重拼（会话内不变）', await (async () => { await save({ level: 'global', name: '后写的全局条目', description: 'd', body: 'b' }); return !contexts[0].text({ session: sessA }).includes('后写的全局条目') })())
for (const h of handlers['agent/disposed']) h({ agent: { session: sessA } })
check('会话销毁后块回收', contexts[0].text({ session: sessA }) === '')
// 现行预设跟上游投影走（2026-12-26 审计）：空白草稿被聊天认领后 header 仍是创建时的板块预设，
// 只有日志里的 agent-preset/selected 变了——可见范围必须按现行预设取，否则认领后的会话一直
// 看得见原板块模式的记忆。
{
  const adopted = { id: 'sAdopt', header: { agentPreset: 'wenxue', cwd: wsA } }
  services.agentPresets = { presetForSession: (s) => (s.id === 'sAdopt' ? 'standard' : null) }
  try {
    await createAgent(adopted)
    const block = contexts[0].text({ session: adopted })
    check('被认领的草稿按现行预设取范围（header 写着文学、现行 standard → 只见全局）', block.includes('[MEM:回复要简洁]') && !block.includes('[MEM:对白不加引号]') && !block.includes('[MEM:日本之家人物]'), block.slice(0, 200))
    const still = { id: 'sStill', header: { agentPreset: 'wenxue', cwd: wsA } }
    await createAgent(still)
    check('没被认领的会话照 header（投影回落）', contexts[0].text({ session: still }).includes('[MEM:对白不加引号]'))
  } finally { delete services.agentPresets }
}

// ── 工具：remember ──
await createAgent(sessA)
const out1 = await run('remember', { name: '章节字数', description: '每章三千字', body: '每章正文三千字左右。' }, sessA)
check('remember 默认归本工作空间并弹卡', out1.text.includes('已存记忆') && out1.text.includes('本工作区') && approvals.length === 1, out1.text)
check('审批卡摘要：写入哪条、落哪层', approvals[0].includes('写入记忆：章节字数') && approvals[0].includes('本工作空间'), approvals[0])
const saved1 = M.parseEntry(readFileSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '章节字数.md'), 'utf8'), '章节字数')
check('模型存的条目记来路与来源会话', saved1.origin === 'agent' && saved1.session === 'sA', JSON.stringify([saved1.origin, saved1.session]))
outcome = 'rejected'
const out2 = await run('remember', { name: '章节字数', description: '每章四千字', body: '每章正文四千字左右。' }, sessA)
check('用户拒绝 → 不落盘', out2.text.includes('用户拒绝') && M.parseEntry(readFileSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '章节字数.md'), 'utf8'), '章节字数').summary === '每章三千字', out2.text)
outcome = 'allowed-once'
const out3 = await run('remember', { name: '章节字数', description: '每章四千字', body: '每章正文四千字左右。' }, sessA)
check('同名 = 就地更新，旧版本留底', out3.text.includes('已更新') && M.parseEntry(readFileSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '章节字数.md'), 'utf8'), '章节字数').summary === '每章四千字' && existsSync(join(root, '_history', 'wenxue', M.workspaceKeyOf(wsA), '章节字数')), out3.text)
const cost = { id: 'sCost', header: { agentPreset: 'cost', cwd: 'E:/造价/项目' } }
const out4 = await run('remember', { name: '取费规矩', description: 'x', body: 'y', type: 'user' }, cost)
check('user 类型默认归模式级', out4.text.includes('本板块') && existsSync(join(root, 'cost', '_mode', '取费规矩.md')), out4.text)
const out5 = await run('remember', { description: '带密钥的事实', body: '部署令牌 --runtime-key 0123456789abcdef0123456789abcdef 且 api_key=abcdefgh12345678', type: 'project' }, cost)
const body5 = readFileSync(join(root, 'cost', M.workspaceKeyOf('E:/造价/项目'), '带密钥的事实.md'), 'utf8')
check('落盘前脱敏（命令行令牌 / key=赋值）', body5.includes('[REDACTED_SECRET]') && !body5.includes('0123456789abcdef') && !body5.includes('abcdefgh12345678'), body5.slice(-160))
let threw = ''
try { await run('remember', { body: '只有正文' }, sessA) } catch (e) { threw = e.message }
check('缺 description：报缺参并回显收到的键', threw.includes('description is required') && threw.includes('本次收到键：body'), threw)
// 撞名：同名条目在本会话看不见、但落下去会与它同时出现在别的会话里（同模式的另一本书）。
await save({ level: 'workspace', mode: 'wenxue', wsPath: 'C:/Books/别的书', name: '别区条目', description: 'd', body: 'b' })
threw = ''
try { await run('remember', { name: '别区条目', description: 'x', body: 'y', type: 'user' }, sessA) } catch (e) { threw = e.message }
check('撞名拒绝：同名条目在别的归属目录', threw.includes('可见范围内已有同名记忆'), threw)
check('撞名时没有落盘', !existsSync(join(root, 'wenxue', '_mode', '别区条目.md')))
// 并发同名 remember 恰一条成功（2026-12-19 审计补 TOCTOU 回归）：两条写入的撞名
// 检查都发生在任何一条落盘之前，靠写队列里的重查兜底——不然两条都过闸，落出两条
// 可同时可见的同名记忆（引用键歧义）。
{
  const [pa, pb] = await Promise.allSettled([
    run('remember', { name: '撞名竞态', description: 'd', body: 'b', level: 'global' }, sessA),
    run('remember', { name: '撞名竞态', description: 'd', body: 'b' }, sessA),
  ])
  const okCount = [pa, pb].filter((p) => p.status === 'fulfilled' && String(p.value && p.value.text).includes('已存记忆')).length
  const rejectedMsg = [pa, pb].filter((p) => p.status === 'rejected' && String(p.reason && p.reason.message).includes('可见范围内已有同名记忆')).length
  check('并发同名 remember 恰一条成功、另一条被撞名拒', okCount === 1 && rejectedMsg === 1, JSON.stringify([pa.status, pb.status, pa.status === 'rejected' ? String(pa.reason).slice(0, 80) : '', pb.status === 'rejected' ? String(pb.reason).slice(0, 80) : '']))
  const landed = existsSync(join(root, '_global', '撞名竞态.md'))
  const landed2 = existsSync(join(root, 'wenxue', '_mode', '撞名竞态.md'))
  check('撞名竞态只落一个文件', landed !== landed2, JSON.stringify([landed, landed2]))
}
const outNear = await run('remember', { name: '对白引号口径', description: '文学板块所有作品对白不加引号', body: '所有人物对白直接写，不用引号包裹。' }, sessA)
check('近邻提示进审批卡与回执', approvals[approvals.length - 1].includes('高度相似') && approvals[approvals.length - 1].includes('[对白不加引号]') && outNear.text.includes('高度相似'), approvals[approvals.length - 1])
// 完全权限会话：审批 seam 恒拒答 → 确认卡回落问答通路（ctx.userQuestions）
approval.config = { policy: 'never' }
const n1 = await run('remember', { name: '完全权限写入', description: 'd', body: 'b' }, sessA)
check('完全权限会话：确认卡走问答通路，确认 → 落盘', n1.text.includes('已存记忆') && asks.length === 1 && existsSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '完全权限写入.md')), n1.text)
check('问答卡：卡面摘要进 detail，确认/拒绝两选项', asks[0].questions[0].detail.includes('写入记忆：完全权限写入') && asks[0].questions[0].options.map((o) => o.label).join(',') === '确认,拒绝', JSON.stringify(asks[0].questions[0]))
qReply = { answers: [{ id: 'gaea-memory:confirm', selected: ['拒绝'] }] }
const n2 = await run('remember', { name: '完全权限写入', description: 'd2', body: 'b2' }, sessA)
check('问答卡拒绝 → 不落盘', n2.text.includes('用户拒绝') && M.parseEntry(readFileSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '完全权限写入.md'), 'utf8'), '完全权限写入').summary === 'd', n2.text)
qReply = { answers: [{ id: 'gaea-memory:confirm', selected: [], custom: '先别记这个' }] }
const n3 = await run('remember', { name: '完全权限写入', description: 'd3', body: 'b3' }, sessA)
check('问答卡「其他」自答 → 不落盘并把答复带给模型', n3.text.includes('未保存') && n3.text.includes('先别记这个') && M.parseEntry(readFileSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '完全权限写入.md'), 'utf8'), '完全权限写入').summary === 'd', n3.text)
qReply = { answers: [{ id: 'gaea-memory:confirm', selected: ['拒绝'] }] }
const n4 = await run('remember', { action: 'forget', name: '日本之家人物' }, sessA)
check('完全权限下 forget 同样走问答卡，拒绝 → 不删', n4.text.includes('用户拒绝') && (await rpc('preview', { mode: 'wenxue', wsPath: wsA })).value.visible.some((e) => e.name === '日本之家人物'), n4.text)
// 子代理发起的写入：userQuestions 拒收子代理 → 确认卡挂 live 根代理（p1）
const sub = { id: 'sub1', header: { parentSession: 'p1', agentPreset: 'redteam-worker', cwd: 'Z:/' } }
qReply = { answers: [{ id: 'gaea-memory:confirm', selected: ['确认'] }] }
const n5 = await run('remember', { name: '子代理代写', description: 'd', body: 'b' }, sub)
check('子代理发起的写入：确认卡挂到根代理，确认 → 落盘', n5.text.includes('已存记忆') && asks[asks.length - 1].agent && asks[asks.length - 1].agent.session.id === 'p1' && existsSync(join(root, 'cost', M.workspaceKeyOf('E:/造价/项目'), '子代理代写.md')), n5.text)
// 问答通路也不在 → 拒绝写入（红线不破）
delete services.userQuestions
const n6 = await run('remember', { name: '没通道写入', description: 'd', body: 'b' }, sessA)
check('两条通路都不在 → 拒绝写入并指路 unattendedWrites', n6.text.includes('未保存') && n6.text.includes('unattendedWrites') && !existsSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '没通道写入.md')), n6.text)
services.userQuestions = userQuestions
// ask 策略下审批没人应答 → 回落问答通路
approval.config = { policy: 'ask' }
outcome = 'unavailable'
const ua1 = await run('remember', { name: '审批没人应', description: 'd', body: 'b' }, sessA)
check('审批没人应答 → 回落问答通路确认后落盘', ua1.text.includes('已存记忆') && asks.length === 6, ua1.text)
// cancelled = 用户把审批卡关了（已表态）——按拒绝收场，不再弹第二张问答卡
//（2026-12-19 审计：旧行为回落问答通路，用户取消后还要再确认一次）
outcome = 'cancelled'
const uc1 = await run('remember', { name: '审批被取消', description: 'd', body: 'b' }, sessA)
check('审批被取消 → 按拒绝收场，不弹第二张问答卡', uc1.text.includes('用户拒绝') && asks.length === 6 && !existsSync(join(root, 'wenxue', M.workspaceKeyOf(wsA), '审批被取消.md')), JSON.stringify([uc1, asks.length]))
outcome = 'allowed-once'
qReply = { answers: [{ id: 'gaea-memory:confirm', selected: ['确认'] }] }
const outF = await run('remember', { action: 'forget', name: '日本之家人物' }, sessA)
check('forget：进回收站，会话不再可见', outF.text.includes('已删除') && !(await rpc('preview', { mode: 'wenxue', wsPath: wsA })).value.visible.some((e) => e.name === '日本之家人物'), outF.text)

// ── 工具：memory_search ──
const full = await run('memory_search', { name: '对白不加引号' }, sessA)
check('按名读全文（带引用键与低权威声明）', full.text.includes('[MEM:对白不加引号]') && full.text.includes('所有人物对白直接写') && full.text.includes('低权威'), full.text)
const q = await run('memory_search', { query: '对白的引号怎么处理' }, sessA)
check('检索：字面 + 向量 + 精排后命中对白条目，带正文', q.text.includes('找到') && q.text.includes('[MEM:对白不加引号]') && q.text.includes('所有人物对白直接写'), q.text)
check('检索走到了假引擎的向量与精排', engineCalls.includes('/embeddings') && engineCalls.includes('/rerank'), engineCalls.join(' '))
const q2 = await run('memory_search', { query: '取费' }, sessA)
check('检索隔离：文学会话搜不到造价条目', q2.text.startsWith('没有相关的记忆。'), q2.text)
const q3 = await run('memory_search', { query: '取费' }, cost)
check('造价会话搜得到自己的条目', q3.text.includes('[MEM:取费规矩]'), q3.text)
// 精排略偏负（假精排：文档不含查询头两个字给 -3）但向量余弦很高 → 保留（denseRescue）。
const q4 = await run('memory_search', { query: '什么是结论' }, sessA)
check('精排偏负但向量余弦高：仍召回（按需检索重召回）', q4.text.includes('[MEM:回复要简洁]'), q4.text)
const ex = await rpc('explain', { query: '什么是结论' })
check('诊断端点：逐段给出字面分 / 余弦 / 精排原始分 / 保留结果', ex.ok && ex.value.trace.rerank[0].score === -3 && ex.value.trace.cosine['global///回复要简洁'] >= 0.7 && ex.value.hits.length === 1 && ex.value.hits[0] === 'global///回复要简洁' && ex.value.params.denseRescue === 0.6, JSON.stringify(ex))
const usage = (await rpc('read', { key: K.wm })).value
check('使用痕迹：按名读 + 检索命中都计次', usage.entry.useCount >= 2, JSON.stringify(usage.entry.useCount))
threw = ''
try { await run('memory_search', { name: '不存在的名字' }, sessA) } catch (e) { threw = e.message }
check('按名读不到时报错并说明范围', threw.includes('不存在') && threw.includes('本会话可见范围'), threw)

// ── 子代理沿父会话取归属（sub 已在审批门一节声明）──
const subView = await run('memory_search', { query: '取费', limit: 10 }, sub)
check('子代理看得到父会话（造价）的记忆', subView.text.includes('[MEM:取费规矩]'), subView.text)
// limit 钳制如实注明（2026-12-27 文学场极限测试 fbmy5frv3z③：传 0 / 11 此前静默接受）。
const over = await run('memory_search', { query: '取费', limit: 11 }, sub)
check('limit 越界：钳到上限并注明', over.text.includes('[MEM:取费规矩]') && over.text.includes('limit=11') && over.text.includes('按 10 条'), over.text)
const zero = await run('memory_search', { query: '取费', limit: 0 }, sub)
check('limit=0：按缺省 5 条并注明', zero.text.includes('limit=0') && zero.text.includes('按 5 条'), zero.text)
check('limit 在范围内不注', !subView.text.includes('（注：limit='), subView.text)

// ── 面板写链 ──
const mv = (await rpc('move', { key: K.cm, level: 'global' })).value
check('移动归属：编程模式级 → 全局', mv.entry.level === 'global' && !existsSync(join(root, 'code', '_mode', '构建命令.md')) && existsSync(join(root, '_global', '构建命令.md')), JSON.stringify(mv))
const st = (await rpc('setStatus', { key: key('global', '', '', '构建命令'), action: 'invalidate', reason: '已被新规矩取代' })).value
check('标为失效', st.entry.status === 'invalid' && st.entry.invalidReason === '已被新规矩取代', JSON.stringify(st.entry))
check('失效条目不进常驻块', !(await rpc('preview', { mode: 'code', wsPath: wsB })).value.text.includes('[MEM:构建命令]'))
check('失效条目按名读得到但带失效说明', (await run('memory_search', { name: '构建命令' }, sessCode)).text.includes('已失效'))
await rpc('setStatus', { key: key('global', '', '', '构建命令'), action: 'restore' })
await rpc('setStatus', { key: key('global', '', '', '构建命令'), action: 'archive' })
check('归档后不进常驻块', !(await rpc('preview', { mode: 'code', wsPath: wsB })).value.text.includes('[MEM:构建命令]'))
const purge = await rpc('purge', { key: key('global', '', '', '构建命令') })
check('彻底删除：文件与历史一起没', purge.ok && !existsSync(join(root, '_global', '构建命令.md')) && !existsSync(join(root, '_history', '_global', '构建命令')), JSON.stringify(purge))
const near = await rpc('save', { level: 'mode', mode: 'wenxue', name: '对白引号口径二', description: '文学板块所有作品对白不加引号', body: '所有人物对白直接写，不用引号包裹。' })
check('面板存前查近邻：相似先不落盘，把选择交回面板', near.ok && near.value.saved === false && near.value.near[0].name === '对白不加引号', JSON.stringify(near).slice(0, 220))
const up = await rpc('update', { key: K.ww, body: '' })
check('编辑正文不许清空', up.ok === false && String(up.error.message).includes('不能为空'), JSON.stringify(up))
const bad = await rpc('nope')
check('未知 endpoint 包成 ok:false', bad.ok === false && /未知 endpoint/.test(bad.error.message))
await rpc('rebuildVectors')
const status = (await rpc('status')).value
check('状态面：向量与精排就绪、模型名如实、写入门口径在列', status.embed.on && status.embed.ready && status.embed.model === 'bge-m3' && status.rerank.ready && status.rerank.model === 'bge-reranker-v2-m3' && status.pendingVectors === 0 && status.gate && status.gate.unattendedWrites === false, JSON.stringify(status))

// ── 导入来路 + 工作空间空壳收走 ──
const imp = await save({ level: 'mode', mode: 'wenxue', name: '迁入条目', description: 'd', body: 'b', origin: 'imported' })
check('面板可标 imported 来路（迁入的旧记忆）', imp.ok && imp.value.entry.origin === 'imported' && M.parseEntry(readFileSync(join(root, 'wenxue', '_mode', '迁入条目.md'), 'utf8'), '迁入条目').origin === 'imported', JSON.stringify(imp).slice(0, 200))
const imp2 = await save({ level: 'mode', mode: 'wenxue', name: '手写条目', description: 'd', body: 'b', origin: 'agent' })
check('面板路径冒充不了 agent 来路（只认 imported，其余按手写）', imp2.ok && imp2.value.entry.origin === 'manual', JSON.stringify(imp2.value.entry.origin))
const wsKeyB = M.workspaceKeyOf(wsB)
await rpc('purge', { key: K.cw })
const invAfter = await rpc('inventory')
check('彻底删除工作空间最后一条：空壳目录与 _workspace.json 一起收走，不再列为工作区', !existsSync(join(root, 'code', wsKeyB)) && !invAfter.value.workspaces.some((w) => w.mode === 'code' && w.ws === wsKeyB), JSON.stringify(invAfter.value.workspaces))
check('模式最后一条删掉后不留空目录（模式目录与留底目录一起收走；固定目录还在）', !existsSync(join(root, 'code')) && !existsSync(join(root, '_history', 'code')) && existsSync(join(root, '_history')) && existsSync(join(root, '_index')))
mkdirSync(join(root, 'code', '空壳工作区'), { recursive: true })
writeFileSync(join(root, 'code', '空壳工作区', '_workspace.json'), JSON.stringify({ path: 'D:/空壳', name: '空壳' }), 'utf8')
check('手删条目后只剩 _workspace.json 的目录不算工作区', !(await rpc('inventory')).value.workspaces.some((w) => w.ws === '空壳工作区'))

// ── unattendedWrites：完全权限会话里由插件自决放行 ──
approval.config = { policy: 'never' }
const svc2 = mod.createService({ home, config: { unattendedWrites: true }, getService: (n) => (n === 'approval' ? approval : undefined) })
await svc2.ready
const u1 = await svc2.remember({ name: '无人值守写入', description: 'd', body: 'b' }, execOf(cost))
check('unattendedWrites=true 时完全权限会话可写', u1.includes('已存记忆'), u1)
svc2.close()
approval.config = { policy: 'ask' }

// ── 只走本地引擎 ──
const { resolveBindings } = await import(pathToFileURL(join(lib, 'engine.js')).href)
writeBinding('https://api.example.com/v1')
const remote = resolveBindings({ home, env: {}, cache: {} })
check('绑定不是本机地址 → 向量与精排都关（记忆不出这台机器）', !remote.embed.on && !remote.rerank.on && remote.embed.reason.includes('本地'), JSON.stringify(remote.embed))
// 裸本机地址（无路径无尾斜杠）也算本机——2026-12-19 审计：旧正则要求尾斜杠，误关
writeBinding('http://127.0.0.1:8080')
const bare = resolveBindings({ home, env: {}, cache: {} })
check('裸地址 http://127.0.0.1:8080 判本机（两路都开）', bare.embed.on && bare.rerank.on && bare.embed.baseUrl === 'http://127.0.0.1:8080/v1', JSON.stringify(bare.embed))
writeBinding(FAKE)
writeFileSync(join(mcDir, 'config.json'), JSON.stringify({ capabilities: { rerank: { engine: 'herdsman', model: 'bge-reranker-v2-m3' } } }), 'utf8')
const unbound = resolveBindings({ home, env: {}, cache: {} })
check('模型中心没绑定向量 → 关并说明原因', !unbound.embed.on && unbound.embed.reason.includes('未绑定') && unbound.rerank.on, JSON.stringify(unbound.embed))

// ── 按需引擎唤醒与降级如实（2026-12-26：向量 / 精排改由模型中心托管，不再借用 Herdsman）──
{
  const wakes = []
  const svc3 = mod.createService({
    home,
    getService: (n) => (n === 'approval' ? approval : n === 'gaeaLocalEngines' ? {
      wake: async (kinds, opts) => { wakes.push([kinds.join('+'), opts && opts.waitMs]); return kinds.map((k) => ({ ok: false, kind: k, reason: 'timeout' })) },
    } : undefined),
  })
  await svc3.ready
  // 此刻绑定：向量未绑、精排在假引擎上——唤醒等不到（timeout），检索照常走完
  const r = await svc3.memorySearch({ query: '取费' }, execOf(cost))
  check('检索前唤醒向量与精排两种（带等待上限）', wakes.length === 1 && wakes[0][0] === 'embed+rerank' && wakes[0][1] > 0, JSON.stringify(wakes))
  check('向量没用上：结果照给，并如实注明', r.includes('[MEM:取费规矩]') && r.includes('向量引擎未就绪') && !r.includes('精排引擎未就绪'), r)
  // 唤醒服务抛错 / 不存在：检索不受影响
  wakes.length = 0
  const svc4 = mod.createService({ home, getService: (n) => (n === 'approval' ? approval : n === 'gaeaLocalEngines' ? { wake: async () => { throw new Error('boom') } } : undefined) })
  await svc4.ready
  const r4 = await svc4.memorySearch({ query: '取费' }, execOf(cost))
  check('唤醒服务出错：检索照常完成', r4.includes('[MEM:取费规矩]'), r4)
  const svc5 = mod.createService({ home, getService: (n) => (n === 'approval' ? approval : undefined) })
  await svc5.ready
  const r5 = await svc5.memorySearch({ query: '取费' }, execOf(cost))
  check('宿主没有按需引擎服务（模型中心未装）：检索照常完成', r5.includes('[MEM:取费规矩]'), r5)
  svc3.close(); svc4.close(); svc5.close()
  writeBinding(FAKE)
  // 精排结果显式按分降序：不依赖服务端的返回顺序
  const { createEngine } = await import(pathToFileURL(join(lib, 'engine.js')).href)
  const shuffled = createEngine({ home, fetchImpl: async () => new Response(JSON.stringify({ results: [{ index: 0, relevance_score: -2 }, { index: 2, relevance_score: 3.5 }, { index: 1, relevance_score: 1 }] }), { status: 200 }), log: { log() {}, warn() {}, error() {} } })
  const ranked = await shuffled.rerank('q', ['a', 'b', 'c'])
  check('精排显式按分降序（服务端乱序回也排好）', ranked.map((x) => x.index).join(',') === '2,1,0', JSON.stringify(ranked))
}

// ── 卸载 ──
const closeFx = effects.find((e) => e.label === 'gaea-memory: store.close')
check('卸载时关库', !!closeFx && typeof closeFx.dispose === 'function')

for (const e of effects) { try { if (e.dispose) e.dispose() } catch { /* 已关 */ } }
cleanup()
console.log(`memory host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
