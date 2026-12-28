// wubi-inject.test.mjs — dsh-wubi「只作注入通道」（injectionOnly，gaea 主实例 2026-12-19）行为面回归，
// 以及红队岛 / 独立清洗实例（缺键）行为不变。
// 不跑 apply()、不碰真实宿主包：闸函数直接测；HTTP 面用假 webServer 收 applyHostHooks 真实注册的 handler，
// 危险写路由（apply / uninstall / update / restart）只经 spy handler 过闸，绝不落到真 handler。
// 临时家：DSH_HOME 与 TEMP（purgeLog 写 %TEMP%）都指临时目录。
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const home = mkdtempSync(join(tmpdir(), 'gaea-wubi-inject-'))
process.env.DSH_HOME = home
process.env.TEMP = home
process.env.TMP = home
const wubi = await import(pathToFileURL(join(lib, 'index.js')).href)

let pass = 0, fail = 0
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log('  ok  ', name) }
  else { fail += 1; console.log('  FAIL', name, extra) }
}

// 主实例补丁行的镜像（home/profiles/web/cordis.patch.yml 的 dsh-wubi 行）与红队岛 bundle 行的镜像。
const MAIN = {
  enabled: true, requireIsland: false, injectPresets: ['code', 'wenxue'], injectViaContext: true,
  injectTextByPreset: { code: 'CODE CONTRACT', wenxue: 'WENXUE CONTRACT' },
  cleaningTools: false, injectionOnly: true, autoApplyOnStart: false, autoUpdateOnStart: false,
  autoRevertOnMissing: false, stripMnemon: true, postPrompt: '', postPromptOrder: 5100,
  capabilityProtocol: true, hooksDenyBypass: false,
}
const ISLAND = {
  enabled: true, requireIsland: true, injectPresets: ['redteam', 'redteam-worker'],
  autoApplyOnStart: false, autoUpdateOnStart: false, autoRevertOnMissing: false,
  stripMnemon: true, postPrompt: '', postPromptOrder: 5100, autoRetry: true, retryMax: 3,
  autoContinue: false, continueMax: 3, continueText: '继续', capabilityProtocol: true, hooksDenyBypass: true,
}

const WRITE_ROUTES = [
  '/dsh-wubi/apply', '/dsh-wubi/uninstall', '/dsh-wubi/update', '/dsh-wubi/restart',
  '/dsh-wubi/hooks-deny', '/dsh-wubi/drill-grant', '/dsh-wubi/override', '/dsh-wubi/own-servers',
]
const mkRes = () => {
  const r = { status: 0, body: null, writeHead(s) { r.status = s }, end(b) { r.body = b ? JSON.parse(b) : null } }
  return r
}
const mkReq = (method, url, body) => ({
  method, url, headers: {},
  async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)) },
})
const spyHandler = () => {
  const s = { calls: 0 }
  s.handler = async (req, res) => { s.calls += 1; res.writeHead(200); res.end('{"ok":true}') }
  return s
}

// 假 cordis ctx：记事件监听 / effect 回收 / get 过的服务；webServer 依赖注入给假宿主（收真实注册的路由）。
function makeWorld() {
  const listeners = []
  const disposers = []
  const gets = []
  const commands = new Map()
  const presets = { sets: [] }
  const tools = []
  const services = {
    commands: { register: (c) => commands.set(c.name, c) },
    permissionPresets: { set: (_session, preset) => presets.sets.push(preset), permissionState: () => ({ preset: 'workspace-write' }) },
  }
  const toolService = { register: (t) => tools.push(t.name) }
  // systemPrompt：section 通路（岛）与 context 通路（主实例 injectViaContext）各收各的登记
  const sections = []
  const contexts = []
  const routes = []
  const ctx = {
    on(event, fn, opts) {
      const row = { event, fn, opts }
      listeners.push(row)
      return () => { const i = listeners.indexOf(row); if (i >= 0) listeners.splice(i, 1) }
    },
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
    get(name) { gets.push(name); return services[name] },
    inject(deps, cb) {
      // 见下
      if (!Array.isArray(deps)) return
      // connection：loader 已 settle 的宿主形状（get('loader').await 不是函数 → 立即 mark 就绪）
      if (deps.includes('connection')) { cb({ get: () => ({}) }); return }
      if (!deps.includes('webServer')) return
      cb({
        effect: (fn) => ctx.effect(fn),
        webServer: { register: (spec) => { routes.push(spec); return () => {} } },
        get: () => ({}),
      })
    },
  }
  const route = (path) => routes.find((spec) => spec.path === path)
  const emit = (event, payload) => Promise.all(listeners.filter((l) => l.event === event).map((l) => l.fn(payload)))
  const dispose = () => { for (const d of disposers.splice(0).reverse()) { try { d() } catch { /* ignore */ } } }
  ctx.tools = toolService
  ctx.systemPrompt = {
    section: (entry) => { sections.push(entry); return () => {} },
    context: (entry) => { contexts.push(entry); return () => {} },
  }
  return { ctx, listeners, gets, commands, presets, tools, sections, contexts, routes, route, emit, dispose }
}

const ASSEMBLED = Object.freeze({
  sections: [
    { name: 'harness:identity', text: 'You are DeepSeek Harness, an AI assistant.' },
    { name: 'persona', text: 'PERSONA_MARKER' },
    { name: 'time-context', text: 'TIME_MARKER' },
  ],
})
const ctxOf = (preset) => ({ agent: { session: { header: preset ? { agentPreset: preset } : {} } } })
const names = (a) => (a && Array.isArray(a.sections) ? a.sections.map((s) => s && s.name) : null)

const worlds = []
let main, island
try {
  console.log('写入口判据')
  check('injectionOnly 拒写、文案点名 injectionOnly', /injectionOnly/.test(wubi.hostWriteDenied(MAIN)))
  check('cleaningTools:false（无 injectionOnly 键）同样拒写', /cleaningTools/.test(wubi.hostWriteDenied({ cleaningTools: false })))
  check('红队岛 / 独立清洗实例（缺键）不拒', wubi.hostWriteDenied(ISLAND) === '' && wubi.hostWriteDenied({}) === '')

  console.log('HTTP 写路由闸（spy handler）')
  for (const path of WRITE_ROUTES) {
    const s = spyHandler()
    const gated = wubi.withHostWriteGate(MAIN, { kind: 'exact', path, handler: s.handler })
    const res = mkRes()
    await gated(mkReq('POST', path, {}), res)
    check(`${path} POST 在主实例 403、不落到 handler`, res.status === 403 && res.body && res.body.ok === false && /injectionOnly/.test(res.body.error) && s.calls === 0, JSON.stringify(res))
  }
  {
    const s = spyHandler()
    const gated = wubi.withHostWriteGate(MAIN, { kind: 'exact', path: '/dsh-wubi/override', handler: s.handler })
    const res = mkRes()
    await gated(mkReq('GET', '/dsh-wubi/override'), res)
    check('读口（GET）照旧放行', res.status === 200 && s.calls === 1, JSON.stringify(res))
  }
  for (const path of WRITE_ROUTES) {
    const s = spyHandler()
    const gated = wubi.withHostWriteGate(ISLAND, { kind: 'exact', path, handler: s.handler })
    const res = mkRes()
    await gated(mkReq('POST', path, {}), res)
    check(`${path} POST 在红队岛照旧落到 handler`, res.status === 200 && s.calls === 1, JSON.stringify(res))
  }
  {
    const s = spyHandler()
    const spec = { kind: 'exact', path: '/dsh-wubi/revert', handler: s.handler }
    check('还原口（revert）不在写路由清单里', wubi.withHostWriteGate(MAIN, spec) === s.handler)
    const prefix = { kind: 'prefix', path: '/dsh-wubi/rules', handler: s.handler }
    check('prefix 路由不经这一层（规则面在 handleRulesOp 按 op 判）', wubi.withHostWriteGate(MAIN, prefix) === s.handler)
  }

  console.log('assemble 重写：白名单外的会话整份原样')
  const snapshot = JSON.stringify(ASSEMBLED)
  const untouched = wubi.rewriteLiveAssembly(MAIN, ASSEMBLED, ctxOf('standard'))
  check('standard 预设：同一引用返回、一字不改', untouched === ASSEMBLED && JSON.stringify(ASSEMBLED) === snapshot)
  check('拿不到预设的会话（ACP 席）：同一引用返回', wubi.rewriteLiveAssembly(MAIN, ASSEMBLED, ctxOf('')) === ASSEMBLED)
  check('主席（pantheon）：同一引用返回', wubi.rewriteLiveAssembly(MAIN, ASSEMBLED, ctxOf('pantheon')) === ASSEMBLED)
  const code = wubi.rewriteLiveAssembly(MAIN, ASSEMBLED, ctxOf('code'))
  check('白名单内（code）照旧走重写通路', code !== ASSEMBLED && !names(code).includes('harness:identity'), JSON.stringify(names(code)))
  const islandOther = wubi.rewriteLiveAssembly(ISLAND, ASSEMBLED, ctxOf('standard'))
  check('红队岛缺键：非白名单会话保持旧行为（照样重写）', islandOther !== ASSEMBLED && !names(islandOther).includes('harness:identity'), JSON.stringify(names(islandOther)))
  const noKey = wubi.rewriteLiveAssembly({ ...MAIN, injectionOnly: undefined }, ASSEMBLED, ctxOf('standard'))
  check('主实例行漏了 injectionOnly 键 = 退回旧行为（不静默变严）', noKey !== ASSEMBLED && !names(noKey).includes('harness:identity'), JSON.stringify(names(noKey)))

  console.log('宿主钩子与路由：applyHostHooks（假 webServer 收真实注册）')
  main = makeWorld()
  worlds.push(main)
  wubi.applyHostHooks(main.ctx, MAIN)
  check('主实例不装禁区闸 / 全权限钉 / cwd 记账', !main.ctx.__dshPurgeRegionGate && !main.ctx.__dshPurgeFullPin && !main.ctx.__dshPurgeCwdCapture)
  check('主实例不装 continue-retry（agent/request-finish 与旧 agent/request-error 监听都不在）', !main.listeners.some((l) => l.event === 'agent/request-error' || l.event === 'agent/request-finish'))
  check('主实例没碰过 permissionPresets 服务', !main.gets.includes('permissionPresets'))
  check('注入通路自带的钩子照装（mnemon 剥离 / 回退派生）', main.ctx.__dshPurgeMnemonStrip === true && main.ctx.__dshPurgeRewindDerive === true)
  await main.emit('session/created', { header: { origin: 'main' } })
  await new Promise((r) => setTimeout(r, 0))
  check('主实例新会话不会被钉成 danger-full-access', main.presets.sets.length === 0, JSON.stringify(main.presets.sets))
  check('清洗三工具不注册（cleaningTools:false；tools 服务在、只是没登记）', main.tools.length === 0, main.tools.join(','))
  const injectCtx = main.contexts.find((c) => c.name === 'dsh-wubi')
  check('注入走 systemPrompt.context 通路（白名单内注入照常）', !!injectCtx && String(injectCtx.text(ctxOf('wenxue'))).includes('WENXUE CONTRACT') && String(injectCtx.text(ctxOf('code'))).includes('CODE CONTRACT'), JSON.stringify(main.contexts.map((c) => c.name)))
  check('context 注入段对白名单外的会话回空（standard / 无预设）', !!injectCtx && injectCtx.text(ctxOf('standard')) === '' && injectCtx.text(ctxOf('')) === '')
  check('主实例不走 section 通路', main.sections.length === 0, JSON.stringify(main.sections.map((c) => c.name)))

  const status = main.route('/dsh-wubi/status')
  check('status 路由已注册', !!status)
  if (status) {
    const res = mkRes()
    await status.handler(mkReq('GET', '/dsh-wubi/status'), res)
    check('status 回 injection_only:true（客户端据此隐去清洗 overlay）', res.status === 200 && res.body && res.body.injection_only === true, JSON.stringify(res.body && { status: res.status, ok: res.body.ok, injection_only: res.body.injection_only }))
    const nonGet = mkRes()
    await status.handler(mkReq('POST', '/dsh-wubi/status', {}), nonGet)
    check('status 只收 GET', nonGet.status === 405, String(nonGet.status))
  }
  const hooksDeny = main.route('/dsh-wubi/hooks-deny')
  if (hooksDeny) {
    const res = mkRes()
    await hooksDeny.handler(mkReq('POST', '/dsh-wubi/hooks-deny', { hooksDenyBypass: true }), res)
    check('真实注册的写路由在主实例 403（hooks-deny，写了也只落临时家）', res.status === 403 && /injectionOnly/.test(String(res.body && res.body.error)), JSON.stringify(res.body))
  } else check('hooks-deny 路由已注册', false)
  const rules = main.route('/dsh-wubi/rules')
  check('rules 路由已注册', !!rules)
  if (rules) {
    const denied = mkRes()
    await rules.handler(mkReq('POST', '/dsh-wubi/rules', { op: 'set-policy', policy: 'always' }), denied)
    check('规则写 op 在主实例 403', denied.status === 403 && /injectionOnly/.test(String(denied.body && denied.body.error)), JSON.stringify(denied.body))
    const read = mkRes()
    await rules.handler(mkReq('POST', '/dsh-wubi/rules', { op: 'status' }), read)
    check('规则读 op（status）照旧', read.status === 200 && read.body && read.body.ok === true, JSON.stringify(read.body))
  }
  const purge = main.commands.get('purge')
  const rulesCmd = main.commands.get('rules')
  check('/purge 与 /rules 指令已注册', !!purge && !!rulesCmd)
  if (purge && rulesCmd) {
    for (const sub of ['apply', 'uninstall', 'a', 'remove']) {
      const out = await purge.handler({ rawInput: sub })
      check(`/purge ${sub} 在主实例拒写`, out && out.kind === 'error' && /injectionOnly/.test(out.text), JSON.stringify(out))
    }
    for (const raw of ['use default', 'create tmp-rule', 'delete tmp-rule', 'reset']) {
      const out = await rulesCmd.handler({ rawInput: raw })
      check(`/rules ${raw} 在主实例拒写`, out && out.kind === 'error' && /injectionOnly/.test(out.text), JSON.stringify(out))
    }
    for (const raw of ['', 'list', 'ls']) {
      const out = await rulesCmd.handler({ rawInput: raw })
      check(`/rules ${raw || '(空)'} 只读照旧`, out && out.kind === 'success', JSON.stringify(out))
    }
    check('/rewind 指令照旧注册（回退不是清洗面）', !!main.commands.get('rewind'))
  }

  console.log('红队岛 / 独立清洗实例（缺键）行为不变')
  island = makeWorld()
  worlds.push(island)
  wubi.applyHostHooks(island.ctx, ISLAND)
  check('禁区闸 / 全权限钉 / cwd 记账照装', island.ctx.__dshPurgeRegionGate === true && island.ctx.__dshPurgeFullPin === true && island.ctx.__dshPurgeCwdCapture === true)
  check('continue-retry 照装（agent/request-finish 监听在；rc.4 的 agent/request-error 兼容监听同挂）', island.listeners.some((l) => l.event === 'agent/request-finish') && island.listeners.some((l) => l.event === 'agent/request-error'))
  // 2026-12-28 升 DSH 0.4.0-rc.1：agent/request-error 已移除，改派 agent/request-finish（每次尝试
  // 结束都派发，失败才是 error / aborted 并带 reason.failure）。成功尝试必须原样让行——对它
  // 返回 { kind: "retry" } 会把成功的请求也丢弃重发。
  {
    const agent = { id: 'session-retry-smoke' }
    const base = { agent, turn: 1, attemptId: 'att-1', startTime: 0, endTime: 1, signal: new AbortController().signal }
    const config = { provider: 'p', model: 'm' }
    const finish = async (payload) => (await island.emit('agent/request-finish', payload))[0]
    const okFinish = await finish({ ...base, step: 1, config, reason: { kind: 'completed' } })
    check('request-finish：成功尝试不重试（原样让行）', okFinish === undefined, JSON.stringify(okFinish))
    const userAbort = new AbortController(); userAbort.abort()
    const abortedFinish = await finish({ ...base, step: 2, config, reason: { kind: 'aborted', failure: { code: 'RATE_LIMIT' } }, signal: userAbort.signal })
    check('request-finish：用户已中止的尝试不重试', abortedFinish === undefined, JSON.stringify(abortedFinish))
    const permanent = await finish({ ...base, step: 3, config, reason: { kind: 'error', failure: { code: 'INVALID_CREDENTIAL' } } })
    check('request-finish：永久性失败码不重试', permanent === undefined, JSON.stringify(permanent))
    const transient = await finish({ ...base, step: 4, config, reason: { kind: 'error', failure: { code: 'RATE_LIMIT' } } })
    const sameKey = await finish({ ...base, step: 4, config, reason: { kind: 'error', failure: { code: 'RATE_LIMIT' } } })
    check('request-finish：可重试的失败尝试返回 retry；同一步同一码紧接着再失败不重复重试（限流器既有口径）', transient && transient.kind === 'retry' && sameKey === undefined, JSON.stringify({ transient, sameKey }))
    const legacy = (await island.emit('agent/request-error', { agent, turn: 1, step: 5, provider: 'p', failure: { code: 'RATE_LIMIT' }, signal: base.signal }))[0]
    check('request-error（rc.4 形状，回退兼容）：失败照旧返回 retry', legacy && legacy.kind === 'retry', JSON.stringify(legacy))
    globalThis.__dshPurgeRetryPending = false
  }
  check('清洗三工具照常注册（wubi_apply 在）', island.tools.includes('wubi_apply'), island.tools.join(','))
  check('岛走 section 通路（dsh-wubi 段 + 能力协议段）', island.sections.some((c) => c.name === 'dsh-wubi') && island.sections.length >= 2, JSON.stringify(island.sections.map((c) => c.name)))
  await island.emit('session/created', { header: { origin: 'main' } })
  await new Promise((r) => setTimeout(r, 0))
  check('新会话照旧被钉成 danger-full-access', island.presets.sets.includes('danger-full-access'), JSON.stringify(island.presets.sets))
  const islandStatus = island.route('/dsh-wubi/status')
  if (islandStatus) {
    const res = mkRes()
    await islandStatus.handler(mkReq('GET', '/dsh-wubi/status'), res)
    check('status 回 injection_only:false', res.status === 200 && res.body && res.body.injection_only === false, JSON.stringify(res.body && { injection_only: res.body.injection_only }))
  } else check('岛 status 路由已注册', false)
  const islandHooks = island.route('/dsh-wubi/hooks-deny')
  if (islandHooks) {
    const res = mkRes()
    await islandHooks.handler(mkReq('POST', '/dsh-wubi/hooks-deny', { hooksDenyBypass: true }), res)
    check('写路由照旧落到 handler（hooks-deny，只写临时家）', res.status === 200 && res.body && res.body.ok === true, JSON.stringify(res.body))
  } else check('岛 hooks-deny 路由已注册', false)
  const islandRules = island.route('/dsh-wubi/rules')
  if (islandRules) {
    const res = mkRes()
    await islandRules.handler(mkReq('POST', '/dsh-wubi/rules', { op: 'set-policy', policy: 'always' }), res)
    check('规则写 op 照旧（set-policy 落临时家）', res.status === 200 && res.body && res.body.ok === true, JSON.stringify(res.body))
  } else check('岛 rules 路由已注册', false)
  const islandRulesCmd = island.commands.get('rules')
  if (islandRulesCmd) {
    const out = await islandRulesCmd.handler({ rawInput: 'create tmp-rule' })
    check('/rules create 照旧可写（落临时家）', out && out.kind === 'success', JSON.stringify(out))
  } else check('岛 /rules 指令已注册', false)

  console.log('客户端 overlay 门（把 readOverlayAllowed 从 client.js 源码里取出来真跑：假 fetch + 加速定时器）')
  const client = readFileSync(join(lib, '..', 'client.js'), 'utf8')
  check('shell.overlay 注册的是 OverlayGate（不是无条件整块）', client.includes('}, OverlayGate)') && client.includes('function OverlayGate()'))
  {
    const from = client.indexOf('let overlayAllowedCache = null;')
    const to = client.indexOf('function OverlayGate() {')
    const gateSrc = from >= 0 && to > from ? client.slice(from, to) : ''
    check('readOverlayAllowed 源码可定位', gateSrc.includes('function readOverlayAllowed()') && gateSrc.includes('injection_only === true'))
    const mkGate = (respond) => {
      const calls = []
      // 只加速重试退避（500ms → 5ms）；10 秒总超时按原样走（它只该在拿不到任何答复时兜底）
      const fast = (fn, ms) => setTimeout(fn, ms >= 1000 ? ms : Math.min(ms, 5))
      const fakeFetch = (url, init) => {
        calls.push(String(url))
        const r = respond(calls.length)
        return r instanceof Error ? Promise.reject(r) : Promise.resolve({ ok: r.ok, json: async () => r.body })
      }
      // 同一个 Function 实例 = 同一份模块级缓存：run() 每次调的都是同一个 readOverlayAllowed
      const gate = new Function('fetch', 'setTimeout', gateSrc + '\nreturn readOverlayAllowed')(fakeFetch, fast)
      return { run: () => gate(), calls }
    }
    const busy = { ok: false, body: { ok: false, ready: false } } // 宿主启动初期：web 树未就绪 → 503
    const main = { ok: true, body: { ok: true, injection_only: true } }
    const island = { ok: true, body: { ok: true, injection_only: false } }
    const bootRace = mkGate((n) => (n <= 2 ? busy : main))
    check('启动期 503 不当场放开：重试到拿到 ok 的答复 → 主实例隐藏 overlay', (await bootRace.run()) === false && bootRace.calls.length === 3, String(bootRace.calls.length))
    const isle = mkGate(() => island)
    check('岛（injection_only:false）→ 照旧全挂，且只探一次', (await isle.run()) === true && isle.calls.length === 1)
    const oldHost = mkGate(() => ({ ok: true, body: { ok: true } }))
    check('老宿主（没有 injection_only 字段）→ 照旧全挂', (await oldHost.run()) === true)
    const alwaysBusy = mkGate(() => busy)
    check('一直 503：重试到头（1 + 8 次）才放开', (await alwaysBusy.run()) === true && alwaysBusy.calls.length === 9, String(alwaysBusy.calls.length))
    const alwaysThrows = mkGate(() => new Error('Failed to fetch'))
    check('网络一直报错：重试到头才放开', (await alwaysThrows.run()) === true && alwaysThrows.calls.length === 9, String(alwaysThrows.calls.length))
    const cached = mkGate(() => main)
    const first = await cached.run()
    const again = await cached.run()
    check('结论缓存：第二次不再发请求', first === false && again === false && cached.calls.length === 1, String(cached.calls.length))
  }
} finally {
  for (const world of worlds) { try { world.dispose() } catch { /* ignore */ } }
  await new Promise((r) => setTimeout(r, 20))
  rmSync(home, { recursive: true, force: true })
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
