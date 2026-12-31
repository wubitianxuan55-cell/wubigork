// modelcenter.test.mjs — 模型中心宿主半边的绑定回归（2026-12-14 起）：预设绑定的目录闸
//（preset-bind.js：绑定钉的模型不在目录里→跳过并只告警一次）与绑定读写链的体检
//（index.js：getBindings 回 issues、setBindings 拒判得了的无效绑定、判不了的不拦）。
// 由来：DeepSeek 账号目录把 deepseek-chat 换成 deepseek-v4-pro，钉旧 id 的新会话
// select() 不报错、界面却落到「请选择模型」。服务全是桩，全程不联网、不碰真实存储。
// 用法：node modelcenter.test.mjs <plugins/gaea-modelcenter/lib 目录>
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
// 安全网：本回归里任何联网都是缺陷（llm 服务是桩，绑定读写只碰 loader 桩与临时家）。
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))
const home = mkdtempSync(join(tmpdir(), 'gaea-modelcenter-home-'))
const cleanup = () => rmSync(home, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()
process.env.DSH_HOME = home

const { bindPresets } = await import(pathToFileURL(join(lib, 'preset-bind.js')).href)
const index = await import(pathToFileURL(join(lib, 'index.js')).href)
let pass = 0, fail = 0
const say = console.log.bind(console)
// 桩会临时换掉 console.*，结果行一律走开机时的原始 console.log
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }

// ── ① preset-bind.js 目录闸 ──────────────────────────────────────
// 桩 ctx：on 收监听器、get 发服务；console 收日志（断言告警条数）。
const tick = () => new Promise((r) => setTimeout(r, 30))
const makeRig = (llm) => {
  const handlers = {}
  const selected = []
  const logs = []
  const agent = {
    id: 'session-a',
    options: {},
    session: {},
    model: { select: async (wanted) => { selected.push(wanted) } },
  }
  const ctx = {
    on: (event, handler) => { handlers[event] = handler },
    get: (name) => name === 'llm' ? llm
      : name === 'agents' ? { get: () => agent, turnBoundaryOf: () => ({ openTurnStartSeq: null, lastTurn: 0 }) }
        : name === 'sessions' ? { get: () => ({}) }
          : name === 'agentPresets' ? { presetForSession: () => 'cost' } : undefined,
  }
  const origWarn = console.warn, origLog = console.log, origErr = console.error
  console.warn = (...a) => logs.push(['warn', a.join(' ')])
  console.log = (...a) => logs.push(['log', a.join(' ')])
  console.error = (...a) => logs.push(['error', a.join(' ')])
  return {
    handlers, selected, logs, agent, ctx,
    restore: () => { console.warn = origWarn; console.log = origLog; console.error = origErr },
  }
}
const DEAD = { provider: 'p1', model: 'deepseek-chat', reasoningEffort: 'high' }
const LIVE = { provider: 'p1', model: 'deepseek-v4-pro', reasoningEffort: 'high' }
const catalog = (table, throwFor) => ({
  isModelInCatalog: async (provider, model) => {
    if (throwFor && model === throwFor) throw new Error('目录读取失败')
    return table.includes(`${provider}/${model}`)
  },
})

console.log('preset-bind 目录闸')
{
  const rig = makeRig(catalog(['p1/deepseek-v4-pro']))
  bindPresets(rig.ctx, { bindings: { cost: DEAD } })
  rig.handlers['agent-preset/selected']('session-a', 'cost')
  await tick()
  rig.handlers['agent-preset/selected']('session-a', 'cost')
  await tick()
  const warns = rig.logs.filter(([k, m]) => k === 'warn' && m.includes('绑定无效已跳过') && m.includes('cost->p1/deepseek-chat'))
  check('切预设钉目录外模型：不 select（会话留在默认模型上）', rig.selected.length === 0, JSON.stringify(rig.selected))
  check('同一 预设+模型 只告警一次', warns.length === 1, `${warns.length} 条`)
  check('告警指路模型中心「板块绑定」', warns[0] && warns[0][1].includes('板块绑定'), warns[0] && warns[0][1])
  rig.restore()
}
{
  // agent/created（开机/恢复）路径同样过闸
  const rig = makeRig(catalog(['p1/deepseek-v4-pro']))
  bindPresets(rig.ctx, { bindings: { cost: DEAD } })
  await rig.handlers['agent/created']({ agent: rig.agent, source: 'resume' })
  check('恢复路径钉目录外模型：不 select', rig.selected.length === 0, JSON.stringify(rig.selected))
  rig.restore()
}
{
  const rig = makeRig(catalog(['p1/deepseek-v4-pro']))
  bindPresets(rig.ctx, { bindings: { cost: LIVE } })
  rig.handlers['agent-preset/selected']('session-a', 'cost')
  await tick()
  check('在位模型照常 select（带推理档）', rig.selected.length === 1 && rig.selected[0].model === 'deepseek-v4-pro' && rig.selected[0].reasoningEffort === 'high', JSON.stringify(rig.selected))
  check('在位模型：落一条生效日志、无告警', rig.logs.some(([k, m]) => k === 'log' && m.includes('cost -> p1/deepseek-v4-pro')) && !rig.logs.some(([k]) => k === 'warn'), JSON.stringify(rig.logs))
  rig.restore()
}
{
  // 目录读不出 / 没有 llm 服务：判不了，交给 select() 自己把关（不因体检误伤）
  for (const [label, llm] of [['目录读取抛错', catalog([], 'deepseek-chat')], ['宿主没有 llm 服务', undefined], ['llm 无 isModelInCatalog', {}]]) {
    const rig = makeRig(llm)
    bindPresets(rig.ctx, { bindings: { cost: DEAD } })
    rig.handlers['agent-preset/selected']('session-a', 'cost')
    await tick()
    check(`${label}：照旧 select`, rig.selected.length === 1 && rig.selected[0].model === 'deepseek-chat', JSON.stringify(rig.selected))
    rig.restore()
  }
}
{
  // select() 自己失败：非 locked 记失败日志，locked（会话已开始）静默
  for (const [label, message, expectFailLog] of [['模型被路由拒', 'agent: no such model', true], ['会话已开始', 'agent-preset/locked: session started', false]]) {
    const rig = makeRig(catalog(['p1/deepseek-v4-pro', 'p1/deepseek-chat']))
    rig.agent.model.select = async () => { throw new Error(message) }
    bindPresets(rig.ctx, { bindings: { cost: LIVE } })
    rig.handlers['agent-preset/selected']('session-a', 'cost')
    await tick()
    const failLogs = rig.logs.filter(([k, m]) => k === 'log' && m.includes('bind failed'))
    check(`select 抛「${label}」：${expectFailLog ? '记 bind failed' : '不记失败'}`, failLogs.length === (expectFailLog ? 1 : 0), JSON.stringify(rig.logs))
    rig.restore()
  }
}
{
  // 子代理不绑；未配置的预设不绑；非 startup/resume 的 agent/created 不绑
  const rig = makeRig(catalog(['p1/deepseek-v4-pro']))
  bindPresets(rig.ctx, { bindings: { cost: LIVE } })
  rig.handlers['agent-preset/selected']('session-a', 'standard')
  rig.agent.options.subagentDepth = 1
  rig.handlers['agent-preset/selected']('session-a', 'cost')
  await tick()
  await rig.handlers['agent/created']({ agent: rig.agent, source: 'new' })
  check('未配置预设 / 子代理 / 新建事件：都不 select', rig.selected.length === 0, JSON.stringify(rig.selected))
  rig.restore()
}

// ── ② index.js 绑定读写链体检 ────────────────────────────────────
console.log('绑定读写链体检')
const routes = {}
const rpc = async (endpoint, payload = {}) => {
  const fetch = routes['POST /api/gaea-modelcenter']
  const res = await fetch(new Request('http://gaea.local/api/gaea-modelcenter', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, payload }),
  }))
  return { status: res.status, ...(await res.json()) }
}
// 预设条目夹具：直接读被检树的两份补丁（主补丁顶层 + gaea-pantheon 补丁的 insert
// 列表）里全部 preset-* 预设行，照 loader Entry 的形状（options.* + disabled getter）
// 造条目——板块清单的事实源是运行树，夹具不再手搭（2026-12-19 审计复核：手搭的八行
// 漏了 pantheon-codex/grok/zcode 三席，真实运行树会把它们枚举出来）。
const repoRoot = resolve(lib, '..', '..', '..')
const requireHere = createRequire(join(repoRoot, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))
const parsePatch = (file) => requireHere('yaml').parse(readFileSync(join(repoRoot, file), 'utf8'), { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })
// 预设行在补丁里的嵌套深度不一（preset-chat/standard 在顶层，其余在 insert 等子列表
// 里——真 loader.entries() 同样连子树一起遍历），夹具递归收集全部预设行。
const collectPresetRows = (node, out = []) => {
  if (Array.isArray(node)) { for (const item of node) collectPresetRows(item, out); return out }
  if (!node || typeof node !== 'object') return out
  if (typeof node.id === 'string' && /^preset-/.test(node.id) && node.name === '@deepseek-ai/dsh-agent-preset') out.push(node)
  for (const value of Object.values(node)) collectPresetRows(value, out)
  return out
}
const PRESET_ROWS = [
  'home/profiles/web/cordis.patch.yml',
  'plugins/gaea-pantheon/cordis.patch.yml',
].flatMap((file) => collectPresetRows(parsePatch(file)))
const PRESET_ENTRIES = PRESET_ROWS.map((row) => {
  const options = { id: row.id, name: row.name, config: row.config }
  if (row.disabled !== undefined) options.disabled = row.disabled
  // 真 Entry 的 disabled 是含父链的 getter：夹具照样给 getter，不给裸字段
  return { id: row.id, options, get disabled() { return !!options.disabled } }
})
const entriesOf = (bindings, defaultModel, presets = PRESET_ENTRIES) => [
  ...presets,
  { id: 'include:gaea-modelcenter', name: 'gaea-modelcenter', options: { config: { bindings } } },
  { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model', options: { config: defaultModel } },
]
const makeHost = ({ bindings, defaultModel = { provider: 'p1', model: 'deepseek-flash' }, listed, registered = ['p1', 'p2'], throwsFor, presets }) => {
  const updates = []
  const llm = {
    listProviders: () => registered.map((id) => ({ id })),
    isModelInCatalog: async (provider, model) => {
      if (throwsFor && provider === throwsFor) throw new Error('目录超时')
      return (listed[provider] || []).includes(model)
    },
    listModels: async (provider) => (listed[provider] || []).map((id) => ({ id })),
  }
  const ctx = {
    effect: (fn, _name) => fn(),
    on: () => () => {},
    inject: (_deps, cb) => cb({ connection: { fetch: { register: (route) => { routes[`${route.methods.join(',')} ${route.path}`] = route.fetch } } } }),
    loader: {
      entries: () => entriesOf(bindings, defaultModel, presets),
      update: async (id, patch) => { updates.push({ id, patch }); const e = entriesOf(bindings, defaultModel).find((x) => x.id === id); if (e) e.options.config = { ...e.options.config, ...patch.config } },
    },
    get: (name) => (name === 'llm' ? llm : undefined),
  }
  return { ctx, updates, llm }
}
const LIVE_SET = { p1: ['deepseek-flash', 'deepseek-v4-pro'], p2: ['m2'] }
const SAVED = { chat: { provider: 'p1', model: 'deepseek-v4-pro', reasoningEffort: 'high' }, cost: { provider: 'p2', model: 'm2' } }

{
  const host = makeHost({ bindings: { ...SAVED, chat: { provider: 'p1', model: 'deepseek-chat', reasoningEffort: 'high' }, wenxue: { provider: 'nope', model: 'x' } }, listed: LIVE_SET })
  index.apply(host.ctx, { bindings: SAVED })
  const res = await rpc('getBindings')
  check('getBindings：200 且带 issues', res.status === 200 && res.ok && Array.isArray(res.value.issues), JSON.stringify(res.value).slice(0, 200))
  const byPreset = Object.fromEntries(res.value.issues.map((i) => [i.preset, i]))
  check('钉目录外模型 → not-in-catalog + 现有候选', byPreset.chat?.kind === 'not-in-catalog' && byPreset.chat.model === 'deepseek-chat' && byPreset.chat.candidates.join(',') === 'deepseek-flash,deepseek-v4-pro', JSON.stringify(byPreset.chat))
  check('路由未注册 → provider-unregistered（只告警）', byPreset.wenxue?.kind === 'provider-unregistered', JSON.stringify(byPreset.wenxue))
  check('在位绑定与在位默认模型不出 issue', !byPreset.cost && !byPreset['(default)'], Object.keys(byPreset).join(','))
  // 板块清单=运行树预设（夹具读真实两份补丁的 13 行预设）：八个可绑预设全进、与
  // 预设选择器同序（声明 order 升序，同序按 id），disabled 红队两行与 ACP 接管席
  // 三行（pantheon-codex/grok/zcode：模型由席位绑定声明，绑 DSH 模型不起作用）不进
  //（2026-12-19 审计；同日复核：手搭夹具曾漏掉三席）。
  const boards = res.value.boards
  const boardPresets = boards.map((b) => b.preset)
  check('预设夹具读到真实补丁里的 14 行预设', PRESET_ENTRIES.length === 14, String(PRESET_ENTRIES.length))
  check('板块清单照运行树预设（同序，红队与 ACP 席不进）', res.value.defaultModel.model === 'deepseek-flash'
    && boardPresets.join(',') === 'standard,chat,code,cost,pantheon,proposal,proposal-gis,wenxue,pantheon-gaea', JSON.stringify(boards))
  check('板块展示名：同板块多预设可区分', boards.map((b) => b.board).join(',') === '编程·标准,聊天,编程,造价,众神殿,方案,方案 · GIS,文学,众神殿·Gaea', JSON.stringify(boards.map((b) => b.board)))
  // 手搭边角：没见过的预设亮声明 name、没声明亮 id；disabled 只经 getter（父链禁用）
  // 也认；非预设条目与别的插件名不进；没 loader.entries 时回空清单
  {
    const mk = (id, config, extra = {}) => ({ id, options: { id, name: '@deepseek-ai/dsh-agent-preset', config, ...extra }, disabled: false })
    const named = mk('preset-mine', { name: ' 我的助手 ', order: 60 })
    const bare = mk('preset-bare', {})
    const chained = mk('preset-child', {}); Object.defineProperty(chained, 'disabled', { get: () => true })
    const presets = [
      named, bare, chained,
      { id: 'tool-x', options: { id: 'tool-x', name: '@deepseek-ai/dsh-agent-preset', config: {} }, disabled: false },
      { id: 'preset-other', options: { id: 'preset-other', name: 'other-plugin', config: {} }, disabled: false },
      { id: 'group-a', options: { id: 'group-a', name: 'cordis:group', group: true, config: [] }, disabled: false },
    ]
    const h = makeHost({ bindings: SAVED, listed: LIVE_SET, presets })
    index.apply(h.ctx, { bindings: SAVED })
    const r = await rpc('getBindings')
    check('手搭边角：亮声明 name / 亮 id / getter 禁用不进 / 非预设不进',
      JSON.stringify(r.value.boards) === JSON.stringify([{ board: '我的助手', preset: 'mine' }, { board: 'bare', preset: 'bare' }]), JSON.stringify(r.value.boards))
  }

  // 写链：判得了的无效绑定当场拒，不碰 loader、不落盘
  const dead = await rpc('setBindings', { bindings: { ...SAVED, chat: { provider: 'p1', model: 'deepseek-chat' } } })
  check('setBindings 钉目录外模型：拒', dead.status === 200 && dead.ok === false && dead.error.message.includes('chat') && dead.error.message.includes('不在当前模型目录') && dead.error.message.includes('deepseek-v4-pro'), JSON.stringify(dead))
  check('拒绝时不热更新、不写 home 覆盖块', host.updates.length === 0 && !existsSync(join(home, 'cordis.patch.yml')), JSON.stringify(host.updates))

  // 判不了的（路由未注册 / 目录读不出 / 目录为空）不拦
  for (const [label, bindings, extra] of [
    ['路由未注册', { ...SAVED, wenxue: { provider: 'nope', model: 'x' } }, {}],
    ['目录读取抛错', { ...SAVED, chat: { provider: 'p1', model: 'deepseek-chat' } }, { throwsFor: 'p1' }],
  ]) {
    const h = makeHost({ bindings: SAVED, listed: LIVE_SET, ...extra })
    index.apply(h.ctx, { bindings: SAVED })
    const r = await rpc('setBindings', { bindings })
    check(`setBindings ${label}：不拦，照常热更新 + 落盘`, r.ok && r.value.homePatch === join(home, 'cordis.patch.yml') && h.updates.length === 1 && existsSync(join(home, 'cordis.patch.yml')), JSON.stringify(r))
    rmSync(join(home, 'cordis.patch.yml'), { force: true })
  }
  {
    const h = makeHost({ bindings: SAVED, listed: { ...LIVE_SET, p3: [] }, registered: ['p1', 'p2', 'p3'] })
    index.apply(h.ctx, { bindings: SAVED })
    const g = await rpc('getBindings')
    const r = await rpc('setBindings', { bindings: { ...SAVED, wenxue: { provider: 'p3', model: 'anything' } } })
    check('目录为空的路由：getBindings 报 catalog-empty、setBindings 不拦', g.value.issues.length === 0 && r.ok, JSON.stringify([g.value.issues, r]))
  }
  {
    // 没有 llm 服务（早期启动 / 宿主无此服务）：读写链都不受影响
    const h = makeHost({ bindings: SAVED, listed: LIVE_SET })
    h.ctx.get = () => undefined
    index.apply(h.ctx, { bindings: SAVED })
    const g = await rpc('getBindings')
    const r = await rpc('setBindings', { bindings: { ...SAVED, chat: { provider: 'p1', model: 'deepseek-chat' } } })
    check('无 llm 服务：issues 为空、写链照常', g.ok && g.value.issues.length === 0 && r.ok, JSON.stringify([g.value.issues, r]))
    rmSync(join(home, 'cordis.patch.yml'), { force: true })
  }
  // 全局默认模型钉了目录外模型也要报出来（未绑定的板块新会话会落空）
  {
    const h = makeHost({ bindings: SAVED, defaultModel: { provider: 'p1', model: 'deepseek-chat' }, listed: LIVE_SET })
    index.apply(h.ctx, { bindings: SAVED })
    const g = await rpc('getBindings')
    const d = g.value.issues.find((i) => i.preset === '(default)')
    check('全局默认模型钉目录外 → (default) 行 not-in-catalog', d?.kind === 'not-in-catalog' && d.candidates.length === 2, JSON.stringify(g.value.issues))
  }
}

// ── ③ 引擎卡：本地引擎停着时不回「经路由连通」（2026-12-26 审计）────────
// 对话路由是纯配置、恒在册；此前路由感知分支对本地引擎恒回 connected:true，引擎停着也
// 「连通」，假状态还落进 engines.json。现在 isLocal 引擎先探 TCP。
console.log('引擎卡：本地引擎探活')
{
  // 找一个此刻没人听的本地口当 llama 的地址——不依赖本机哪个真引擎开着。
  const freePort = () => new Promise((r, j) => {
    const s = net.createServer()
    s.once('error', j)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) })
  })
  const port = await freePort()
  const listed = { ...LIVE_SET, llama: ['qwen35', 'qwen4'], 'deepseek-account': ['deepseek-v4-pro'] }
  const h = makeHost({ bindings: SAVED, listed, registered: ['p1', 'p2', 'llama', 'deepseek-account'] })
  index.apply(h.ctx, { bindings: SAVED })
  await rpc('saveEngine', { id: 'llama', baseUrl: `http://127.0.0.1:${port}/v1` })

  const down = await rpc('testEngine', { id: 'llama' })
  check('本地引擎没在听：testEngine 不回「经路由连通」，如实报未运行', down.ok === false && down.error.message.includes('本地引擎未运行') && down.error.message.includes(`127.0.0.1:${port}`), JSON.stringify(down).slice(0, 300))
  const cards = await rpc('listEngines')
  const llamaCard = cards.value.engines.find((e) => e.id === 'llama')
  check('失败态落在引擎卡上（connected=false + 错误文案）', llamaCard?.status?.connected === false && String(llamaCard?.status?.error || '').includes('本地引擎未运行'), JSON.stringify(llamaCard?.status))
  const refreshDown = await rpc('refreshEngine', { id: 'llama' })
  check('本地引擎没在听：refreshEngine 如实报、不拿路由档冒充目录', refreshDown.ok === false && refreshDown.error.message.includes('本地引擎未运行'), JSON.stringify(refreshDown).slice(0, 200))

  // 同一地址上起了监听（引擎在跑）：路由感知分支照旧回连通、目录取路由档
  const up = net.createServer((s) => s.destroy())
  await new Promise((r) => up.listen(port, '127.0.0.1', r))
  try {
    const ok = await rpc('testEngine', { id: 'llama' })
    check('本地引擎在跑：testEngine 经路由连通（原行为不变）', ok.ok && ok.value.status.connected === true && String(ok.value.status.via).startsWith('route:'), JSON.stringify(ok).slice(0, 200))
    const ref = await rpc('refreshEngine', { id: 'llama' })
    check('本地引擎在跑：目录取路由档', ref.ok && ref.value.via === 'route' && ref.value.models.some((m) => m.id === 'qwen4'), JSON.stringify(ref).slice(0, 200))
  } finally {
    await new Promise((r) => up.close(() => r()))
  }

  // 非本地引擎（云端账号路由）：不探端口，原行为不变
  const cloud = await rpc('testEngine', { id: 'deepseek' })
  check('云端账号路由：照旧经路由连通，不探端口', cloud.ok && cloud.value.status.connected === true && cloud.value.status.via === 'route:deepseek-account', JSON.stringify(cloud).slice(0, 200))
}

cleanup()
console.log(`modelcenter host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
