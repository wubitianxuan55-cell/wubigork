// modelcenter.test.mjs — 模型中心宿主半边的绑定回归（2026-12-14 起）：预设绑定的目录闸
//（preset-bind.js：绑定钉的模型不在目录里→跳过并只告警一次）与绑定读写链的体检
//（index.js：getBindings 回 issues、setBindings 拒判得了的无效绑定、判不了的不拦）。
// 由来：DeepSeek 账号目录把 deepseek-chat 换成 deepseek-v4-pro，钉旧 id 的新会话
// select() 不报错、界面却落到「请选择模型」。服务全是桩，全程不联网、不碰真实存储。
// 用法：node modelcenter.test.mjs <plugins/gaea-modelcenter/lib 目录>
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
const entriesOf = (bindings, defaultModel) => [
  { id: 'include:gaea-modelcenter', name: 'gaea-modelcenter', options: { config: { bindings } } },
  { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model', options: { config: defaultModel } },
]
const makeHost = ({ bindings, defaultModel = { provider: 'p1', model: 'deepseek-flash' }, listed, registered = ['p1', 'p2'], throwsFor }) => {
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
      entries: () => entriesOf(bindings, defaultModel),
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
  check('五板块清单照旧', res.value.boards.length === 5 && res.value.defaultModel.model === 'deepseek-flash', '')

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

cleanup()
console.log(`modelcenter host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
