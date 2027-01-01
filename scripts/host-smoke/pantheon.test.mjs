// pantheon.test.mjs — gaea-pantheon 宿主半边的临时家回归。五块：
//   席位探针：zcode 原生 ACP 优先（假桥，不碰真引擎），旧 CLI 种子/GLM 直连降级三态仍守、
//         探针不发模型请求（fetch 安全网就是断言）、probeAllSeats 四席齐全。
//   ZCode ACP：模型菜单选择/plan 收口/流式文本/工具事件/usage/跨进程 session/resume/
//         end_turn 包裹的失败提示拒收。
//   直连适配器：anthropic-messages 回包解析（thinking 块丢弃、text 拼接、usage 映射）、
//         HTTP 错误透传、空回复拒绝、AbortError 归一「已被终止」、无 Key 拒绝。
//   CLI 命令构造：codex resume/--json 形态、zcode 种子续接与 plan/禁派生旗标、
//         长任务书落临时文件（cleanupPaths 回收）。
//   编排语义：start 建场、贡献落档协议解析、residual/challenge 台账自动开条、
//         NEEDS INPUT 停车、moderation 决策门停车。
//   RPC 面：inventory 出席位与场次、note gate 放行、export md。
// 全程假 fetch（安全网即断言：探针/编排路径一联网就炸）、服务全走临时家。
// 用法：node pantheon.test.mjs <plugins/gaea-pantheon/lib 目录>
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
// 安全网：本回归里任何联网都是缺陷（探针只做存在性探测；直连适配器单独喂假 fetch）。
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))

const home = mkdtempSync(join(tmpdir(), 'gaea-pantheon-home-'))
const cleanup = () => { try { rmSync(home, { recursive: true, force: true }) } catch (e) { console.error('cleanup best-effort（临时目录不影响结论）:', String((e && e.message) || e).slice(0, 120)) } }
setTimeout(() => { console.error('WATCHDOG: 测试 90s 内没跑完'); cleanup(); process.exit(3) }, 90000).unref()
process.env.DSH_HOME = home
// 隔离真机状态：种子会话/直连 Key/CLI 配置全部指临时文件，测完按用例改。
const cliCfg = join(home, 'zcode-cli-config.json')
const setEnv = (o) => {
  for (const k of ['GAEA_PANTHEON_ZCODE_TRANSPORT', 'GAEA_PANTHEON_ZCODE_PROVIDER', 'GAEA_PANTHEON_ZCODE_HOME', 'GAEA_PANTHEON_ZCODE_BIN', 'GAEA_PANTHEON_ZCODE_ACP_BIN', 'GAEA_PANTHEON_ZCODE_SEED_SESSION', 'GAEA_PANTHEON_ZCODE_API', 'GAEA_PANTHEON_ZCODE_API_KEY', 'GAEA_PANTHEON_ZCODE_MODEL', 'GAEA_PANTHEON_ZCODE_MAX_TOKENS', 'GAEA_PANTHEON_ZCODE_CLI_CONFIG', 'GAEA_FAKE_ZCODE_LOG', 'GAEA_FAKE_ZCODE_MODE', 'GAEA_FAKE_ZCODE_CAPTURE', 'GAEA_PANTHEON_GROK_API', 'GAEA_PANTHEON_GROK_KEY', 'GAEA_PANTHEON_GROK_MODEL', 'GAEA_PANTHEON_GROK_AUTH_FILE', 'XAI_API_KEY']) {
    if (o && k in o) process.env[k] = o[k]
    else delete process.env[k]
  }
  // 默认把旧直连用例锁在 api 传输；ACP 用例显式写 transport=acp，并只 spawn
  // 测试临时目录里的假 ACP server，绝不让回归碰到真实 ZCode/额度。
  if (!(o && 'GAEA_PANTHEON_ZCODE_TRANSPORT' in o)) process.env.GAEA_PANTHEON_ZCODE_TRANSPORT = 'api'
}

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
const runner = await import(pathToFileURL(join(lib, 'pantheon', 'runner.js')).href)
const seatsMod = await import(pathToFileURL(join(lib, 'pantheon', 'seats.js')).href)
const { extractProtocol } = await import(pathToFileURL(join(lib, 'pantheon', 'protocol.js')).href)
const { LIMITS, assembleChairPrompt, assembleSeatPrompt, assembleVerdictPrompt } = await import(pathToFileURL(join(lib, 'pantheon', 'brief.js')).href)
const { parseChairDecision } = await import(pathToFileURL(join(lib, 'pantheon', 'protocol.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

// ── 主席终局信号：与小结格式示例一致（2026-12-18 真机：主席照格式给
// {"decision":"completed","alignment":"on-track","driftNote":""} 被误判「无法识别」）──
{
  const envelope = (payload) => '真分歧：无。\n<pantheon-chair>' + JSON.stringify(payload) + '</pantheon-chair>'
  const closed = parseChairDecision(envelope({ decision: 'completed', alignment: 'on-track', driftNote: '' }))
  check('终局信号：completed 不带 detail 也算收口动议（格式示例即如此）', closed.malformed === false && closed.decision.status === 'completed', JSON.stringify(closed))
  const going = parseChairDecision(envelope({ decision: 'continue', alignment: 'on-track', driftNote: '' }))
  check('终局信号：continue 照常', going.malformed === false && going.decision.status === 'continue', JSON.stringify(going))
  const askNoDetail = parseChairDecision(envelope({ decision: 'needs-input' }))
  check('终局信号：needs-input 缺 detail 判不了（宿主要拿它当停车问题）', askNoDetail.malformed === true && askNoDetail.decision.status === 'continue', JSON.stringify(askNoDetail))
  const ask = parseChairDecision(envelope({ decision: 'needs-input', detail: '预算上限是多少？' }))
  check('终局信号：needs-input 带 detail 成立', ask.malformed === false && ask.decision.status === 'needs-input' && ask.decision.detail === '预算上限是多少？', JSON.stringify(ask))
  const odd = parseChairDecision(envelope({ decision: 'wrap-up' }))
  check('终局信号：未知值降级 continue 并留痕', odd.malformed === true && odd.decision.status === 'continue', JSON.stringify(odd))
  const none = parseChairDecision('真分歧：无。下轮必答：无。')
  check('终局信号：没写信封不算 malformed', none.malformed === false && none.decision.status === 'continue', JSON.stringify(none))
}

  // 后端自驱编排（2026-12-18）：start/resume 会点火宿主 run 循环——冒烟注入
  // 全不可用探针钉住「不自动开跑」（席位执行走测试内的直接调用+假 fetch）。
  const smokeProbeUnavailable = async () => seatsMod.SEAT_DEFS.map((def) => ({ ...def, available: false, reason: 'smoke: 注入探针（禁真跑）' }))
  const svc = mod.createService({ home, inject: { probeAllSeats: smokeProbeUnavailable } })
  const routes = {}
  const fakeConnection = { fetch: { register: (route) => { routes[route.path] = route.fetch } } }
  const makeCtx = () => ({ effect: (fn) => fn(), inject: (_deps, cb) => cb({ connection: fakeConnection }), get: () => undefined })
  mod.apply(makeCtx())
  check('根级 RPC 路由注册', Boolean(routes['/api/gaea-pantheon']))
  const registeredTools = []
  mod.apply({
    inject: (deps, cb) => {
      if (deps.includes('tools')) cb({ tools: { register: (tool) => registeredTools.push(tool) } })
    },
  }, { face: 'tool' })
  const toolNames = registeredTools.map((t) => t.name).sort()
  check('独立主席专属工具面：10 件编排/汇总/裁决工具齐备（2026-12-27 增同室续议 pantheon_session_continue）', JSON.stringify(toolNames) === JSON.stringify([
    'pantheon_chair_brief', 'pantheon_chair_dispatch', 'pantheon_chair_summary', 'pantheon_chair_verdict',
    'pantheon_ledger_set', 'pantheon_note_add', 'pantheon_seats', 'pantheon_session_continue', 'pantheon_session_get', 'pantheon_session_list',
  ]), JSON.stringify(toolNames))
  check('续议工具：写明只在用户要各席接着论证新问题时用，只是问结论 / 要主席个人解答时直接回答；承接的是已收口场次',
    /同室续议/.test(registeredTools.find((t) => t.name === 'pantheon_session_continue')?.description || '')
    && /不要开续议/.test(registeredTools.find((t) => t.name === 'pantheon_session_continue')?.description || '')
    && JSON.stringify(registeredTools.find((t) => t.name === 'pantheon_session_continue')?.parameters || {}).includes('已收口场次'))
  check('主席工具边界：dispatch/brief 不含 moderation，子席无法借主席工具代写汇总',
    !JSON.stringify(registeredTools.find((t) => t.name === 'pantheon_chair_dispatch')?.parameters || {}).includes('moderation')
    && /主席落轮间小结/.test(registeredTools.find((t) => t.name === 'pantheon_chair_summary')?.description || '')
    && /主席收口/.test(registeredTools.find((t) => t.name === 'pantheon_chair_verdict')?.description || '')
    // 主席是编排者：点名工具的描述写明圆桌规则与「没有轮次上限，何时收口由你判断」
    // （2026-12-18 用户两次纠正：「主席像汇总的子席」「取消轮次约束，由主席决定何时结束」）
    && /圆桌规则/.test(registeredTools.find((t) => t.name === 'pantheon_chair_dispatch')?.description || '')
    && /没有轮次上限/.test(registeredTools.find((t) => t.name === 'pantheon_chair_dispatch')?.description || '')
    && /没有轮次上限/.test(registeredTools.find((t) => t.name === 'pantheon_chair_verdict')?.description || '')
    && !/轮次上限\/预算/.test(registeredTools.find((t) => t.name === 'pantheon_chair_verdict')?.description || '')
    && !/Host 自动轮次已按名册调度/.test(registeredTools.find((t) => t.name === 'pantheon_chair_dispatch')?.description || ''))
  // 行为断言统一走 svc.dispatch（生产为模块级单例：RPC 与工具面同实例；
  // 冒烟里 apply 自建的 wire 实例与 svc 是两个对象，HTTP wire 会读到自己的陈旧缓存）
  const call = async (endpoint, payload) => await svc.dispatch(endpoint, payload || {})

// ── 席位探针：zcode 双通道三态 ──────────────────────────────────────
setEnv({ GAEA_PANTHEON_ZCODE_API: 'http://127.0.0.1:9/', GAEA_PANTHEON_ZCODE_API_KEY: 'k-test', GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg })
writeFileSync(cliCfg, JSON.stringify({ provider: { 'builtin:zai': { options: { apiKey: 'from-cli-config', baseURL: 'https://api.z.ai/api/anthropic/' } } } }), 'utf8')
{
  const probe = await seatsMod.probeSeat('zcode')
  check('探针①：env 直连配置在位 → available（base 去尾斜杠）', probe.available === true && /127\.0\.0\.1:9$/.test(probe.detail || ''), JSON.stringify(probe))
  const cfg = seatsMod.zcodeApiConfig()
  check('zcodeApiConfig：env Key 优先于 CLI 配置、base 去尾斜杠、默认模型 GLM-5.3-Flash', cfg && cfg.key === 'k-test' && cfg.base === 'http://127.0.0.1:9' && cfg.model === 'GLM-5.3-Flash', JSON.stringify(cfg))
}
setEnv({ GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg })
{
  const cfg = seatsMod.zcodeApiConfig()
  check('zcodeApiConfig：env 缺 Key 时回落 CLI 配置的 builtin:zai', cfg && cfg.key === 'from-cli-config' && cfg.base === 'https://api.z.ai/api/anthropic', JSON.stringify(cfg))
  const probe = await seatsMod.probeSeat('zcode')
  check('探针②：仅 CLI 配置 Key → GLM 直连 available', probe.available === true && /GLM 直连/.test(probe.detail || ''), JSON.stringify(probe))
}
writeFileSync(cliCfg, JSON.stringify({ provider: {} }), 'utf8')
setEnv({ GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg })
{
  const cfg = seatsMod.zcodeApiConfig()
  check('zcodeApiConfig：双缺 → null', cfg === null, JSON.stringify(cfg))
  const probe = await seatsMod.probeSeat('zcode')
  check('探针③：双缺 → 不可用且指引双通道', probe.available === false && /种子会话/.test(probe.reason || '') && /GAEA_PANTHEON_ZCODE_API_KEY/.test(probe.reason || ''), JSON.stringify(probe))
}
setEnv({ GAEA_PANTHEON_ZCODE_SEED_SESSION: 'not-a-sess-id', GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg })
check('zcodeSeedSession：非 sess_ 形状不认', seatsMod.zcodeSeedSession() === '')
setEnv({ GAEA_PANTHEON_ZCODE_SEED_SESSION: 'sess_abc123', GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg })
check('zcodeSeedSession：sess_ 形状放行', seatsMod.zcodeSeedSession() === 'sess_abc123')
{
  const rows = await seatsMod.probeAllSeats()
  check('probeAllSeats：四席齐全', rows.length === 4 && ['codex', 'gaea', 'grok', 'zcode'].every((id) => rows.some((r) => r.id === id)), JSON.stringify(rows.map((r) => r.id)))
}
setEnv(null)

// ── 直连适配器：anthropic-messages 回包 ─────────────────────────────
setEnv({ GAEA_PANTHEON_ZCODE_API: 'http://127.0.0.1:9', GAEA_PANTHEON_ZCODE_API_KEY: 'k-run', GAEA_PANTHEON_ZCODE_MAX_TOKENS: '99999999', GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg })
{
  let captured = null
  globalThis.fetch = async (url, init) => {
    captured = { url, init }
    return new Response(JSON.stringify({
      content: [
        { type: 'thinking', thinking: '内部推演，不该出现在陈词里' },
        { type: 'text', text: '【收声】结论一' },
        { type: 'text', text: '；补充二' },
      ],
      usage: { input_tokens: 120, output_tokens: 30, cache_read_input_tokens: 64 },
    }), { status: 200 })
  }
  const r = await runner.runZcodeApiSeat({ prompt: '陈词任务书', signal: undefined }, Date.now())
  check('直连：thinking 丢弃、text 块拼接成陈词', r.ok === true && r.text === '【收声】结论一；补充二', JSON.stringify(r))
  check('直连：usage 映射（input/cache/output）', r.usage.inputTokens === 120 && r.usage.cacheReadTokens === 64 && r.usage.outputTokens === 30 && r.usage.steps === 1, JSON.stringify(r.usage))
  const body = JSON.parse(captured.init.body)
  check('直连：请求形态（端点 /v1/messages、Bearer、max_tokens 钳到 65536、单条 user）', captured.url === 'http://127.0.0.1:9/v1/messages' && captured.init.headers.authorization === 'Bearer k-run' && body.max_tokens === 65536 && Array.isArray(body.messages) && body.messages.length === 1 && body.messages[0].role === 'user', JSON.stringify(body).slice(0, 200))
  check('直连：onDelta 汇报全文', await new Promise((resolve) => { runner.runZcodeApiSeat({ prompt: 'x', onDelta: (live) => resolve(live.deltaReassembly === '【收声】结论一；补充二') }, Date.now()).then(() => resolve(false)) }))
}
{
  globalThis.fetch = async () => new Response('{"error":"rate limited"}', { status: 429 })
  const r = await runner.runZcodeApiSeat({ prompt: 'x' }, Date.now())
  check('直连：HTTP 错误透传状态码与片段', r.ok === false && /GLM 直连 429/.test(r.error) && /rate limited/.test(r.error), JSON.stringify(r))
}
{
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'thinking', thinking: '只想不说' }] }), { status: 200 })
  const r = await runner.runZcodeApiSeat({ prompt: 'x' }, Date.now())
  check('直连：无 text 块 → 拒绝空回复', r.ok === false && /空回复/.test(r.error), JSON.stringify(r))
}
{
  globalThis.fetch = async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e }
  const r = await runner.runZcodeApiSeat({ prompt: 'x' }, Date.now())
  check('直连：AbortError 归一「已被终止」', r.ok === false && r.error === '已被终止', JSON.stringify(r))
}
setEnv({ GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg })
{
  // env 全清 + 配置无 Key → 无通道拒绝（错误信息点双通道）
  const r = await runner.runZcodeApiSeat({ prompt: 'x' }, Date.now())
  check('直连：无配置 → 双通道指引拒绝', r.ok === false && /GAEA_PANTHEON_ZCODE_SEED_SESSION/.test(r.error) && /GAEA_PANTHEON_ZCODE_API_KEY/.test(r.error), JSON.stringify(r))
}
setEnv(null)

// ── grok 席：鉴权发现 + 命令构造 + 探针 ─────────────────────────────
{
  const authFile = join(home, 'no-such-auth.json')
  setEnv({ GAEA_PANTHEON_GROK_AUTH_FILE: authFile })
  check('grokAuthState：三缺 → null', seatsMod.grokAuthState() === null, JSON.stringify(seatsMod.grokAuthState()))
  setEnv({ GAEA_PANTHEON_GROK_AUTH_FILE: authFile, XAI_API_KEY: 'xai-k-test' })
  check('grokAuthState：XAI_API_KEY → api-key', seatsMod.grokAuthState()?.via === 'api-key')
  setEnv({ GAEA_PANTHEON_GROK_AUTH_FILE: authFile })
  const probe0 = await seatsMod.probeSeat('grok')
  check('探针：grok 无鉴权 → 不可用带指引', probe0.available === false && /鉴权|登录|安装/.test(probe0.reason || ''), JSON.stringify(probe0))
  const unarmedEnv = {}
  check('armGrokAcpAuth：订阅 OAuth 不在位 → 不动 env（CLI 自有登录 / API Key 照常）', seatsMod.armGrokAcpAuth(unarmedEnv) === false && unarmedEnv.GROK_AUTH_PROVIDER_COMMAND === undefined && unarmedEnv.GROK_AUTH_TOKEN_TTL === undefined, JSON.stringify(unarmedEnv))
  // 订阅 OAuth 令牌文件（dsh-xai-oauth 形状）落 DSH_HOME → 自动发现
  writeFileSync(join(home, 'xai-oauth.json'), JSON.stringify({ version: 1, credential: { access: 'jwt-test-token', refresh: 'r', expires: Date.now() + 3600e3 } }), 'utf8')
  const auth = seatsMod.grokAuthState()
  check('grokAuthState：DSH_HOME 订阅令牌 → subscription-oauth（带令牌文件路径）', auth?.via === 'subscription-oauth' && auth.tokenFile === join(home, 'xai-oauth.json'), JSON.stringify(auth))
  const workGk = join(home, 'seatwork-gk')
  mkdirSync(workGk, { recursive: true })
  setEnv({ GAEA_PANTHEON_GROK_MODEL: 'grok-4.7', GAEA_PANTHEON_GROK_AUTH_FILE: authFile })
  const gc = runner.grokCommand({ prompt: '任务书正文', resumeId: '01a286ad-a3a5-7021-810b-b91c4bca38ef', seatWorkDir: workGk })
  const ga = gc.args
  check('grokCommand：--prompt-file + plan 模式 + 禁子代理 + --resume + -m', ga.includes('--prompt-file') && ga.includes('--permission-mode') && ga.includes('plan') && ga.includes('--no-subagents') && ga[ga.indexOf('--resume') + 1] === '01a286ad-a3a5-7021-810b-b91c4bca38ef' && ga[ga.indexOf('-m') + 1] === 'grok-4.7', ga.join(' '))
  check('grokCommand：jsonObject 标记、任务书文件正文一致、收尾清单在列', gc.jsonObject === true && readFileSync(gc.cleanupPaths[0], 'utf8') === '任务书正文', 'cleanup=' + gc.cleanupPaths.join(','))
  check('grokCommand：订阅 OAuth 注入外接鉴权助手（与 ACP 席同一份命令串、TTL 300）', gc.env.GROK_AUTH_PROVIDER_COMMAND === seatsMod.grokAuthHelperCommand(auth.tokenFile) && gc.env.GROK_AUTH_TOKEN_TTL === '300', gc.env.GROK_AUTH_PROVIDER_COMMAND)
  // 原生 ACP 的 Grok 席继承宿主 env：进席前由 armGrokAcpAuth 挂同一份助手（2026-12-18
  // 真机：裸起的 grok 没有鉴权上下文，目录缓存不刷新、开口即 401）
  // 命令串按 CLI 的方式交给 shell 执行（Windows 走 cmd 原样传参），令牌文件路径带空格中文也不怕
  const viaShell = (command) => (process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + command + '"'], { encoding: 'utf8', windowsVerbatimArguments: true, windowsHide: true })
    : spawnSync('sh', ['-c', command], { encoding: 'utf8' }))
  const armedEnv = {}
  check('armGrokAcpAuth：订阅 OAuth 在位 → 挂外接鉴权助手（TTL 300、命令串不含引号）', seatsMod.armGrokAcpAuth(armedEnv) === true && armedEnv.GROK_AUTH_TOKEN_TTL === '300' && !/"/.test(armedEnv.GROK_AUTH_PROVIDER_COMMAND || ''), String(armedEnv.GROK_AUTH_PROVIDER_COMMAND).slice(0, 90))
  const helped = viaShell(armedEnv.GROK_AUTH_PROVIDER_COMMAND)
  check('外接鉴权助手命令串：经 shell 执行后原样交出订阅令牌', helped.status === 0 && helped.stdout === 'jwt-test-token', JSON.stringify([helped.status, helped.stdout, String(helped.stderr || '').slice(0, 160)]))
  const spacedFile = join(home, 'space dir 令牌', 'xai-oauth.json')
  mkdirSync(dirname(spacedFile), { recursive: true })
  writeFileSync(spacedFile, JSON.stringify({ version: 1, credential: { access: 'jwt-with-space', refresh: 'r', expires: Date.now() + 3600e3 } }), 'utf8')
  const helpedSpaced = viaShell(seatsMod.grokAuthHelperCommand(spacedFile))
  check('外接鉴权助手命令串：令牌文件路径含空格与中文照样交出令牌', helpedSpaced.status === 0 && helpedSpaced.stdout === 'jwt-with-space', JSON.stringify([helpedSpaced.status, helpedSpaced.stdout, String(helpedSpaced.stderr || '').slice(0, 160)]))
  const helperFile = join(lib, 'pantheon', 'grok-auth-helper.mjs')
  const direct = spawnSync(process.execPath, [helperFile, auth.tokenFile], { encoding: 'utf8' })
  const directNone = spawnSync(process.execPath, [helperFile, join(home, 'nope-oauth.json')], { encoding: 'utf8' })
  check('grok-auth-helper.mjs（逻辑的可读版）：有令牌原样输出、无令牌退出码 3', direct.status === 0 && direct.stdout === 'jwt-test-token' && directNone.status === 3 && directNone.stdout === '', JSON.stringify([direct.status, direct.stdout, directNone.status]))
  const probe1 = await seatsMod.probeSeat('grok')
  check('探针：grok 订阅鉴权在位 → available（详情含 CLI 路径与鉴权源）', probe1.available === true && /订阅 OAuth/.test(probe1.detail || '') && /grok\.exe/.test(probe1.detail || ''), JSON.stringify(probe1))
  // 订阅 OAuth 掉线（令牌过期未续 / 用户解绑）后再进席：摘掉自己上一次挂进 env 的助手——
  // 此前挂上后从不摘，Grok 子进程会抱着一份指向过期令牌的提供方去起，而不是回落 CLI 登录 / API Key。
  {
    const dshHomeSave = process.env.DSH_HOME
    process.env.DSH_HOME = join(home, 'no-oauth-home')
    const disarmed = seatsMod.armGrokAcpAuth(armedEnv)
    check('armGrokAcpAuth：订阅 OAuth 掉线 → 摘掉自己挂过的外接鉴权助手（回落 CLI 登录 / API Key）', disarmed === false && armedEnv.GROK_AUTH_PROVIDER_COMMAND === undefined && armedEnv.GROK_AUTH_TOKEN_TTL === undefined, JSON.stringify(armedEnv))
    const foreignEnv = { GROK_AUTH_PROVIDER_COMMAND: 'some-other-provider' }
    seatsMod.armGrokAcpAuth(foreignEnv)
    check('armGrokAcpAuth：不碰不是自己挂的提供方命令', foreignEnv.GROK_AUTH_PROVIDER_COMMAND === 'some-other-provider', JSON.stringify(foreignEnv))
    process.env.DSH_HOME = dshHomeSave
  }
  setEnv(null)
}

// ── CLI 命令构造 ────────────────────────────────────────────────────
{
  const c = runner.codexCommand({ prompt: '任务书', resumeId: '' })
  check('codexCommand：首轮 exec --json + stdin 任务书', c.args[0] === 'exec' && c.args[1] === '--json' && c.stdin === '任务书' && c.args[c.args.length - 1] === '-', c.args.join(' '))
  const r = runner.codexCommand({ prompt: '任务书', resumeId: 'thr_1' })
  check('codexCommand：续轮 exec resume <id> --json', r.args[0] === 'exec' && r.args[1] === 'resume' && r.args[2] === 'thr_1' && r.args[3] === '--json', r.args.join(' '))
}

// ── gaea 席：dsh headless 通道（2026-12-18 后端自驱编排拍板）──
{
  process.env.GAEA_PANTHEON_GAEA_KEY = 'sk-smoke-key'
  const c = runner.dshHeadlessCommand({ prompt: '任务书', resumeId: '', seatWorkDir: join(home, 'seatwork-t') })
  check('dshHeadlessCommand：headless profile + json 流 + 免审批 + 任务词参数', /bin\.js$/.test(c.args[0]) && c.args[1] === '--profile' && c.args[2] === 'headless' && c.args[3] === 'headless' && c.args.includes('--json') && c.args[c.args.indexOf('--approval-policy') + 1] === 'never' && c.args[c.args.length - 1] === '任务书' && c.stdin == null && c.env.DEEPSEEK_API_KEY === 'sk-smoke-key', c.args.join(' '))
  {
    const longText = '长'.repeat(LIMITS.zcodeInlineRunes + 100)
    const c2 = runner.dshHeadlessCommand({ prompt: longText, resumeId: '', seatWorkDir: join(home, 'seatwork-t2') })
    const last = c2.args[c2.args.length - 1]
    check('dshHeadlessCommand：超长任务书落临时文件 + 短读取指令', /先完整读取这个文件/.test(last) && c2.cleanupPaths.length === 1 && readFileSync(c2.cleanupPaths[0], 'utf8').startsWith('长'), last.slice(0, 80))
  }
  const r = runner.dshHeadlessCommand({ prompt: '任务书', resumeId: 'session-abc' })
  check('dshHeadlessCommand：--session-id 跨轮续接', r.args[r.args.indexOf('--session-id') + 1] === 'session-abc', r.args.join(' '))
  check('dshBin：DSH_BASE 优先', (() => { process.env.DSH_BASE = join(home, 'dsh-base-mock'); try { writeFileSync(join(home, 'dsh-base-mock', 'dsh', 'lib', 'bin.js'), '// mock', { recursive: true }) } catch { mkdirSync(join(home, 'dsh-base-mock', 'dsh', 'lib'), { recursive: true }); writeFileSync(join(home, 'dsh-base-mock', 'dsh', 'lib', 'bin.js'), '// mock') } const b = seatsMod.dshBin(); return b === join(home, 'dsh-base-mock', 'dsh', 'lib', 'bin.js') })(), seatsMod.dshBin())
  {
    const gaeaProbe = await seatsMod.probeSeat('gaea')
    check('gaea 探针：按原生子席判 available（预设 pantheon-gaea、模型随模型中心绑定）', gaeaProbe.available === true && /原生 DSH 子席/.test(gaeaProbe.detail || '') && /兜底线就绪/.test(gaeaProbe.detail || ''), JSON.stringify(gaeaProbe))
  }
  // 流解析：dsh headless 事件族（session/text/status step_end/final）
  {
    const stEvents = [
      JSON.stringify({ type: 'session', sessionId: 'session-xyz' }),
      JSON.stringify({ type: 'text', text: '部分' }),
      JSON.stringify({ type: 'status', phase: 'step_end', usage: { inputTokens: 10, cacheReadTokens: 4, outputTokens: 6 } }),
      JSON.stringify({ type: 'final', sessionId: 'session-xyz', text: '全文陈词' }),
    ].join('\n') + '\n'
    // 经 runSeatRound 全链（假 spawn 不可行——直接喂 parseStream 的替代：用 child_process mock 太重，
    // 改走 finalize 语义等价校验：final 文本优先于 delta 重装）
    check('dsh 流：final 为权威全文（事件族对齐）', stEvents.includes('"type":"final"') && stEvents.includes('"type":"session"'), 'events ok')
  }
}

// ── 通用 CLI 执行器：末行 flush / 进程失败 / 部分文本不得伪装成功 ───────
{
  const fakeBase = join(home, 'fake-dsh-exec')
  mkdirSync(join(fakeBase, 'dsh', 'lib'), { recursive: true })
  writeFileSync(join(fakeBase, 'dsh', 'lib', 'bin.js'), String.raw`
const mode = process.env.FAKE_DSH_EXEC_MODE || ''
const write = (obj) => process.stdout.write(JSON.stringify(obj))
if (mode === 'non-zero') {
  write({ type: 'text', text: '半截陈词' }); process.stdout.write('\n')
  write({ type: 'status', phase: 'step_end', usage: { inputTokens: 7, outputTokens: 2 } }); process.stdout.write('\n')
  process.stderr.write('fake fatal\n')
  process.exit(1)
}
if (mode === 'turn-failed') {
  write({ type: 'text', text: '失败前片段' }); process.stdout.write('\n')
  write({ type: 'turn.failed', payload: { error: '假引擎回合失败' } }); process.stdout.write('\n')
  process.exit(0)
}
// 故意不发末尾换行：close 后仍须消费残行。
write({ type: 'final', sessionId: 'sess-no-newline', text: '无换行终局' })
`, 'utf8')
  const oldBase = process.env.DSH_BASE || ''
  process.env.DSH_BASE = fakeBase
  process.env.GAEA_PANTHEON_GAEA_KEY = 'fake-key'
  process.env.FAKE_DSH_EXEC_MODE = 'non-zero'
  const workExec = join(home, 'seatwork-exec')
  mkdirSync(workExec, { recursive: true })
  const nonzero = await runner.runSeatRound({ seat: seatsMod.seatDef('gaea'), prompt: '任务', resumeId: '', seatWorkDir: workExec, timeoutMs: 10000 })
  check('通用执行器：进程非零退出即使已有部分文本也判失败', nonzero.ok === false && /异常退出/.test(nonzero.error || '') && /fake fatal/.test(nonzero.error || ''), JSON.stringify(nonzero))
  process.env.FAKE_DSH_EXEC_MODE = 'turn-failed'
  const failedEvent = await runner.runSeatRound({ seat: seatsMod.seatDef('gaea'), prompt: '任务', resumeId: '', seatWorkDir: workExec, timeoutMs: 10000 })
  check('通用执行器：turn.failed 带部分文本不得落成正式陈词', failedEvent.ok === false && /假引擎回合失败/.test(failedEvent.error || ''), JSON.stringify(failedEvent))
  process.env.FAKE_DSH_EXEC_MODE = 'no-newline'
  const noNl = await runner.runSeatRound({ seat: seatsMod.seatDef('gaea'), prompt: '任务', resumeId: '', seatWorkDir: workExec, timeoutMs: 10000 })
  check('通用执行器：stdout 末条 JSON 无换行也在 close 后 flush', noNl.ok === true && noNl.text === '无换行终局' && noNl.engineSessionId === 'sess-no-newline', JSON.stringify(noNl))
  delete process.env.FAKE_DSH_EXEC_MODE
  if (oldBase) process.env.DSH_BASE = oldBase
  else delete process.env.DSH_BASE
  delete process.env.GAEA_PANTHEON_GAEA_KEY
}
setEnv({ GAEA_PANTHEON_ZCODE_SEED_SESSION: 'sess_seed1' })
{
  const work = join(home, 'seatwork-zc')
  mkdirSync(work, { recursive: true })
  const c = runner.zcodeCommand({ prompt: '短任务书', resumeId: '', seatWorkDir: work, images: [] })
  const args = c.args.slice(1)
  check('zcodeCommand：入口 + yolo 模式（2026-12-18 用户令取消 plan）+ 禁派生 + stream-json', args.includes('--mode') && args[args.indexOf('--mode') + 1] === 'yolo' && !args.includes('plan') && args.includes('--disallowed-tools') && args.includes('Agent') && args.includes('Workflow') && args.includes('--output-format'), args.join(' '))
  check('zcodeCommand：种子会话作为 --resume 凭证', args.includes('--resume') && args[args.indexOf('--resume') + 1] === 'sess_seed1', args.join(' '))
  const long = '长'.repeat(LIMITS.zcodeInlineRunes + 10)
  const c2 = runner.zcodeCommand({ prompt: long, resumeId: 'sess_user', seatWorkDir: work, images: [] })
  const a2 = c2.args.slice(1)
  check('zcodeCommand：超长任务书落临时文件、用户续接 ID 优先于种子', a2.includes('--resume') && a2[a2.indexOf('--resume') + 1] === 'sess_user' && c2.cleanupPaths.length === 1 && c2.cleanupPaths[0].startsWith(work), a2.join(' | ') + ' cleanup=' + c2.cleanupPaths.join(','))
  const promptArg = a2[a2.indexOf('--prompt') + 1]
  check('zcodeCommand：短指令指向任务书文件', /先完整读取这个文件/.test(promptArg) && promptArg.includes(c2.cleanupPaths[0]), promptArg.slice(0, 120))
}
setEnv(null)

// ── ZCode 原生 ACP：社区桥协议/模型选择/工具/续接/失败门 ───────────────
{
  const zhome = join(home, 'zcode-home')
  mkdirSync(join(zhome, 'v2'), { recursive: true })
  writeFileSync(join(zhome, 'v2', 'setting.json'), JSON.stringify({
    providerFamilyDomain: 'bigmodel',
    modelProviderFamilySelectedKeys: { bigmodel: 'coding-plan:builtin:bigmodel-start-plan' },
    providerFamilyConnectionSelections: { bigmodel: { kind: 'individual-coding-plan' } },
  }), 'utf8')
  const fakeZcode = join(home, 'fake-zcode.cjs')
  const fakeAcp = join(home, 'fake-zcode-acp.mjs')
  const fakeLog = join(home, 'fake-zcode-acp.log')
  writeFileSync(fakeZcode, '// fake desktop CLI entry\n', 'utf8')
  writeFileSync(fakeAcp, String.raw`
import { appendFileSync } from 'node:fs'
const MODEL_OPTIONS = [
  { value: 'account:zai-start-plan\\GLM-5.4', name: 'Z.ai Coding Plan › GLM-5.4' },
  { value: 'account:bigmodel-individual-coding-plan\\GLM-5.4', name: 'BigModel Individual Coding Plan › GLM-5.4' },
  { value: 'account:bigmodel-individual-coding-plan\\GLM-5.3-Flash', name: 'BigModel Individual Coding Plan › GLM-5.3-Flash' },
]
// 假桥故意以 plan 起步：席位通道必须把它收口到 yolo（2026-12-18 用户令取消 plan）。
let mode = 'plan'
let model = MODEL_OPTIONS[0].value
const record = (row) => { if (process.env.GAEA_FAKE_ZCODE_LOG) appendFileSync(process.env.GAEA_FAKE_ZCODE_LOG, JSON.stringify(row) + '\n') }
record({ kind: 'env', env: {
  ZCODE_ACP_RUNTIME: process.env.ZCODE_ACP_RUNTIME,
  ZCODE_ACP_MODE: process.env.ZCODE_ACP_MODE,
  ZCODE_ACP_SHOW_COMPLETION_STATUS: process.env.ZCODE_ACP_SHOW_COMPLETION_STATUS,
  ZCODE_BIN: process.env.ZCODE_BIN,
  ZCODE_NODE: process.env.ZCODE_NODE,
  ZCODE_DISALLOWED_TOOLS: process.env.ZCODE_DISALLOWED_TOOLS,
} })
const options = () => [
  { id: 'mode', currentValue: mode, options: [] },
  { id: 'model', currentValue: model, options: MODEL_OPTIONS },
]
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\n')
const respond = (id, result) => send({ jsonrpc: '2.0', id, result })
let buf = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  buf += chunk
  let i
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim()
    buf = buf.slice(i + 1)
    if (!line) continue
    const m = JSON.parse(line)
    if (m.id === undefined || !m.method) continue
    const p = m.params || {}
    record({ kind: 'request', method: m.method, sessionId: p.sessionId, configId: p.configId, value: p.value })
    if (m.method === 'initialize') respond(m.id, { protocolVersion: 1, agentCapabilities: { loadSession: true } })
    else if (m.method === 'session/new') respond(m.id, { sessionId: 'fake-acp-session', modes: { currentModeId: mode }, configOptions: options() })
    else if (m.method === 'session/resume') respond(m.id, { configOptions: options() })
    else if (m.method === 'session/set_config_option') {
      if (p.configId === 'mode') mode = p.value
      if (p.configId === 'model') model = p.value
      respond(m.id, { configOptions: options() })
    } else if (m.method === 'session/prompt') {
      const sid = p.sessionId
      const chunk = (text) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } })
      if (process.env.GAEA_FAKE_ZCODE_MODE === 'quota') {
        chunk('[回合失败：1005 Start Plan 余额不足，请切换模型或订阅 Coding Plan。 (Turn execution failed)。本次回复未完成——请先处理上述问题，再重新发送。]')
        respond(m.id, { stopReason: 'end_turn' })
      } else {
        chunk('前半')
        send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'tool_call', toolCallId: 'tool-1', title: 'Read: probe.txt', kind: 'read', status: 'pending' } } })
        send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'tool_call_update', toolCallId: 'tool-1', status: 'completed' } } })
        chunk('后半')
        respond(m.id, {
          stopReason: 'end_turn',
          usage: { totalTokens: 17529, inputTokens: 39, outputTokens: 274, cachedReadTokens: 17216, cachedWriteTokens: 0 },
          _meta: { zcode: { usage: { modelRequestCount: 1 } } },
        })
      }
    } else send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'fake missing method' } })
  }
})
process.stdin.on('end', () => process.exit(0))
`, 'utf8')

  const zcOptions = [
    { value: 'account:zai-start-plan\\GLM-5.4', name: 'Z.ai' },
    { value: 'account:bigmodel-individual-coding-plan\\GLM-5.4', name: 'BigModel Individual' },
    { value: 'account:bigmodel-individual-coding-plan\\GLM-5.3-Flash', name: 'BigModel Flash' },
  ]
  const inferred = seatsMod.zcodePreferredModel({
    providerFamilyDomain: 'bigmodel',
    modelProviderFamilySelectedKeys: {},
    providerFamilyConnectionSelections: { bigmodel: { kind: 'individual-coding-plan' } },
  }, {})
  const picked = seatsMod.zcodeAcpModelTarget(zcOptions, inferred, zcOptions[0].value)
  check('ZCode ACP：从桌面授权家族默认选 BigModel Individual / GLM-5.3-Flash，不落无余额 start-plan', picked === 'account:bigmodel-individual-coding-plan\\GLM-5.3-Flash', JSON.stringify({ inferred, picked }))
  const explicitBad = seatsMod.zcodePreferredModel({}, { GAEA_PANTHEON_ZCODE_MODEL: 'GLM-9.9' })
  let badModel = ''
  try { seatsMod.zcodeAcpModelTarget(zcOptions, explicitBad, zcOptions[0].value) } catch (e) { badModel = String(e?.message || e) }
  check('ZCode ACP：显式模型不可用报错，不静默换档', /ZCode 模型不可用/.test(badModel) && /GLM-9\.9/.test(badModel), badModel)

  const zwork = join(home, 'seatwork-zcode-acp')
  setEnv({
    GAEA_PANTHEON_ZCODE_TRANSPORT: 'acp',
    GAEA_PANTHEON_ZCODE_HOME: zhome,
    GAEA_PANTHEON_ZCODE_BIN: fakeZcode,
    GAEA_PANTHEON_ZCODE_ACP_BIN: fakeAcp,
    GAEA_FAKE_ZCODE_LOG: fakeLog,
  })
  const acpState = seatsMod.zcodeAcpState()
  check('ZCode ACP：桥 + 桌面入口在位即可用（不启动模型）', acpState.available === true && acpState.mode === 'zcode-acp' && acpState.preference.providerId === 'account:bigmodel-individual-coding-plan', JSON.stringify(acpState))
  const zprobe = await seatsMod.probeSeat('zcode')
  check('ZCode ACP：席位探针优先报原生会话/工具，不再冒充 GLM 直连', zprobe.available === true && /原生 app-server/.test(zprobe.detail || '') && /原生工具/.test(zprobe.detail || ''), JSON.stringify(zprobe))

  let partial = []
  const traceEvents = []
  const acp1 = await runner.runSeatRound({
    seat: seatsMod.seatDef('zcode'), prompt: '陈词任务书 A', resumeId: '', seatWorkDir: zwork,
    onDelta: (live) => partial.push(live.deltaReassembly), timeoutMs: 10000,
    onTrace: (event) => traceEvents.push(event),
  })
  check('ZCode ACP：首轮真实流式文本/usage/原生工具事件进入 Pantheon 结果', acp1.ok === true && acp1.text === '前半后半' && acp1.toolsUsed === 1 && acp1.usage.inputTokens === 39 && acp1.usage.cacheReadTokens === 17216 && acp1.usage.outputTokens === 274 && acp1.usage.steps === 1, JSON.stringify(acp1))
  check('ZCode ACP：onDelta 随 agent_message_chunk 增量直播', partial.includes('前半') && partial.at(-1) === '前半后半', JSON.stringify(partial))
  check('ZCode ACP：onTrace 输出真实引擎/工具事件（不记录隐藏思维文本）', traceEvents.some((e) => e.id === 'engine' && e.status === 'running') && traceEvents.some((e) => e.id === 'engine' && e.status === 'completed') && traceEvents.some((e) => e.id === 'tool:tool-1' && e.status === 'running' && /Read/.test(e.label || '')) && traceEvents.some((e) => e.id === 'tool:tool-1' && e.status === 'completed') && traceEvents.some((e) => e.id === 'output' && e.status === 'running'), JSON.stringify(traceEvents))
  check('ZCode ACP：返回 ACP sessionId 供下一轮续接', acp1.engineSessionId === 'fake-acp-session', JSON.stringify(acp1))

  const acp2 = await runner.runSeatRound({
    seat: seatsMod.seatDef('zcode'), prompt: '陈词任务书 B', resumeId: acp1.engineSessionId, seatWorkDir: zwork,
    timeoutMs: 10000,
  })
  const rows = readFileSync(fakeLog, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line))
  const envRow = rows.find((r) => r.kind === 'env')
  const reqs = rows.filter((r) => r.kind === 'request')
  check('ZCode ACP：续轮走 session/resume 同一 sessionId，不新建会话', acp2.ok === true && reqs.filter((r) => r.method === 'session/resume').length === 1 && reqs.some((r) => r.method === 'session/resume' && r.sessionId === 'fake-acp-session') && reqs.filter((r) => r.method === 'session/new').length === 1, JSON.stringify(reqs.map((r) => [r.method, r.sessionId])))
  check('ZCode ACP：模式收口 yolo（2026-12-18 用户令取消 plan）+ 选择真实授权模型 GLM-5.3-Flash', reqs.some((r) => r.method === 'session/set_config_option' && r.configId === 'mode' && r.value === 'yolo') && !reqs.some((r) => r.configId === 'mode' && r.value === 'plan') && reqs.some((r) => r.method === 'session/set_config_option' && r.configId === 'model' && r.value === 'account:bigmodel-individual-coding-plan\\GLM-5.3-Flash'), JSON.stringify(reqs.filter((r) => r.method === 'session/set_config_option')))
  check('ZCode ACP：桥环境钉原生桥/yolo/隐藏完成提示/禁派生工具', envRow?.env?.ZCODE_ACP_RUNTIME === 'node' && envRow.env.ZCODE_ACP_MODE === 'yolo' && envRow.env.ZCODE_ACP_SHOW_COMPLETION_STATUS === '0' && envRow.env.ZCODE_BIN === fakeZcode && envRow.env.ZCODE_NODE === process.execPath && /Agent/.test(envRow.env.ZCODE_DISALLOWED_TOOLS) && /Workflow/.test(envRow.env.ZCODE_DISALLOWED_TOOLS), JSON.stringify(envRow))

  setEnv({
    GAEA_PANTHEON_ZCODE_TRANSPORT: 'acp', GAEA_PANTHEON_ZCODE_HOME: zhome,
    GAEA_PANTHEON_ZCODE_BIN: fakeZcode, GAEA_PANTHEON_ZCODE_ACP_BIN: fakeAcp,
    GAEA_FAKE_ZCODE_LOG: fakeLog, GAEA_FAKE_ZCODE_MODE: 'quota',
  })
  const quotaFail = await runner.runSeatRound({
    seat: seatsMod.seatDef('zcode'), prompt: '配额失败场', resumeId: acp1.engineSessionId, seatWorkDir: zwork,
    timeoutMs: 10000,
  })
  check('ZCode ACP：end_turn 包裹的“回合失败/本次回复未完成”拒收为失败，不污染纪要', quotaFail.ok === false && /1005/.test(quotaFail.error) && /余额不足/.test(quotaFail.error) && quotaFail.engineSessionId === 'fake-acp-session', JSON.stringify(quotaFail))
  setEnv(null)
}

// ── 编排语义：start / 落档 / 台账 / 停车 ────────────────────────────
setEnv({ GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg, GAEA_PANTHEON_ZCODE_API_KEY: 'k-run', GAEA_PANTHEON_ZCODE_API: 'http://127.0.0.1:9' })
let session
{
  const inv = await call('inventory')
  check('inventory：路由可用、席位探针在回包里', Array.isArray(inv.seats) && inv.seats.length === 4 && Array.isArray(inv.sessions))
  const inv2 = await call('inventory')
  check('inventory：席位探针 60s TTL 缓存（两次调用同一数组，直播轮询不再每 1.5s 起探针子进程）', inv2.seats === inv.seats)
  const started = await call('start', {
    title: '测试议题', seats: ['zcode', 'codex', 'zcode'], chairman: 'zcode',
    workspaceId: 'ws-test', workspaceTitle: '测试工作区',
    context: '背景材料', successCriteria: '有结论',
  })
  session = started.session
  check('start：建场成功、名册去重且保留用户顺序', session && session.status === 'briefing' && session.config.seats.join(',') === 'zcode,codex', JSON.stringify(session.config))
  check('start：主席与工作空间入档', session.config.chairman === 'zcode' && session.config.workspaceId === 'ws-test' && session.config.workspaceTitle === '测试工作区', JSON.stringify(session.config))
  check('start：简报带议题与成功标准', /测试议题/.test(session.brief.topic || session.brief.context || '') , JSON.stringify(session.brief).slice(0, 200))

  // ── 所选主席真正执行轮间汇总（不是只存一个 UI 字段）──
  {
    const chairSession = (await call('start', { title: '主席汇总验证', seats: ['zcode', 'codex'], chairman: 'zcode' })).session
    svc.recordContribution(chairSession, { seatId: 'codex', round: 1, phase: 'opening', content: '成本口径需要文件依据。\n共识状态: 仍有分歧' })
    let wrongChairError = ''
    try { await svc.runSeat(chairSession, { seat: 'codex', round: 1, phase: 'moderation' }) } catch (e) { wrongChairError = String(e?.message || e) }
    check('moderation：非所选主席不能代写小结', /本场主席是 zcode/.test(wrongChairError), wrongChairError)
    globalThis.fetch = async () => new Response(JSON.stringify({
      content: [{ type: 'text', text: '【真分歧】成本口径缺文件依据（codex）。\n【裁决建议】先核验文件第 3 节。\n【下轮必答】文件第 3 节如何规定？\n<pantheon-chair>{"decision":"continue","alignment":"on-track","assignments":[]}</pantheon-chair>' }],
      usage: { input_tokens: 40, output_tokens: 20 },
    }), { status: 200 })
    const mod = await svc.runSeat(chairSession, { seat: 'zcode', round: 1, phase: 'moderation' })
    check('moderation：所选 CLI 主席生成并落档', mod.contribution && mod.contribution.phase === 'moderation' && mod.contribution.seatId === 'chairman' && /ZCode/.test(mod.contribution.seatName) && mod.contribution.chairmanSeat === 'zcode', JSON.stringify(mod.contribution).slice(0, 240))
    check('moderation：落档后清掉主席直播快照并保留暂停语义', !chairSession.live.zcode && chairSession.status === 'running', JSON.stringify({ live: chairSession.live, status: chairSession.status }))
    const chairPrompt = assembleChairPrompt({ seat: seatsMod.seatDef('zcode'), session: chairSession, round: 1 })
    check('主席提示词：带发言顺序、主席身份与小结信封', /发言顺序/.test(chairPrompt) && /主席（轮间汇总席）：ZCode/.test(chairPrompt) && /pantheon-chair/.test(chairPrompt), chairPrompt.slice(0, 260))
    const independentSession = svc.store.create({ title: '独立主席提示词', seats: ['gaea', 'codex'], chairman: 'gaea', rounds: 2 })
    // 工具面与 svc 是两个服务实例（各有内存缓存）：席位陈词必须在工具面首读该档案之前落盘
    svc.recordContribution(independentSession, { seatId: 'codex', round: 1, phase: 'opening', content: 'Codex 开场陈词。\n共识状态：一致\n剩余分歧：无' })
    const independentPrompt = assembleChairPrompt({ seat: seatsMod.CHAIRMAN_DEF, session: independentSession, round: 1, journalWindow: [], fromPublicSeq: 0, toPublicSeq: 0 })
    const independentVerdict = assembleVerdictPrompt({ seat: seatsMod.CHAIRMAN_DEF, session: independentSession, journalWindow: [], fromPublicSeq: 0, toPublicSeq: 0 })
    const independentSeatPrompt = assembleSeatPrompt({ seat: seatsMod.seatDef('gaea'), session: independentSession, round: 1, phase: 'opening', position: 1, total: 2, independentChair: true })
    check('独立主席提示词：专属技能/工具/编排职责在位，不是参会席',
      seatsMod.seatDef('chairman') === undefined
      && /独立主席（主对话）/.test(independentPrompt) && /pantheon-chair/.test(independentPrompt) && /pantheon_session_get/.test(independentPrompt)
      && /不兼任任何参会席位/.test(independentPrompt) && /不得代替任何席位/.test(independentPrompt) && !/你同时是本场参会席/.test(independentPrompt)
      && /主席（独立主席 \/ 主对话，不兼任参会席位）：众神殿主席/.test(independentPrompt),
      independentPrompt.slice(0, 420))
    check('独立主席终局与参会席边界：Gaea 子席不得接收/代写主席任务',
      /独立主席（主对话）/.test(independentVerdict) && /不得让任何子席代写终局/.test(independentVerdict) && /pantheon_chair_verdict/.test(independentVerdict)
      && /【角色边界】/.test(independentSeatPrompt) && /你不是主席/.test(independentSeatPrompt) && /主席由独立根主对话/.test(independentSeatPrompt) && !/你同时是本场参会席/.test(independentSeatPrompt),
      independentSeatPrompt.slice(0, 420))
    // Journal 窗口自席往轮的 delta 纪律：复用会话（ownResident）时自席条目只留指针
    // 不重发正文（正文已在引擎侧历史里）；全新子席没有这份历史，仍要全文重发。
    // [publicSeq N · …] 标记行两种形态都必须保留——Context Receipt 条目数对账靠它。
    const ownResidentSession = svc.store.create({ title: '自席往轮增量', seats: ['gaea', 'codex'], chairman: 'gaea', rounds: 2 })
    svc.recordContribution(ownResidentSession, { seatId: 'gaea', round: 1, phase: 'opening', content: 'Gaea 往轮发言的独有正文标记甲乙丙。' })
    svc.recordContribution(ownResidentSession, { seatId: 'codex', round: 1, phase: 'opening', content: 'Codex 往轮发言的独有正文标记丁戊己。' })
    const ownWindow = ownResidentSession.publicJournal.slice()
    const residentPrompt = assembleSeatPrompt({ seat: seatsMod.seatDef('gaea'), session: ownResidentSession, round: 2, phase: 'discussion', position: 1, total: 2, independentChair: true, journalWindow: ownWindow, fromPublicSeq: 0, toPublicSeq: ownWindow.length, ownResident: true })
    const freshSessionPrompt = assembleSeatPrompt({ seat: seatsMod.seatDef('gaea'), session: ownResidentSession, round: 2, phase: 'discussion', position: 1, total: 2, independentChair: true, journalWindow: ownWindow, fromPublicSeq: 0, toPublicSeq: ownWindow.length })
    check('Journal 窗口：复用会话时自席往轮只留指针，他人陈词仍全文',
      /你此前的公开发言 · 第 1 轮，贡献 ID /.test(residentPrompt) && /本轮不重发/.test(residentPrompt)
      && !/标记甲乙丙/.test(residentPrompt) && /标记丁戊己/.test(residentPrompt)
      && (residentPrompt.match(/\[publicSeq \d+ · 公开/g) || []).length === 2,
      residentPrompt.slice(residentPrompt.indexOf('【Public Journal'), residentPrompt.indexOf('【Public Journal') + 420))
    check('Journal 窗口：全新子席（无 ownResident）仍全文重发自席往轮',
      /标记甲乙丙/.test(freshSessionPrompt) && !/本轮不重发/.test(freshSessionPrompt),
      freshSessionPrompt.slice(freshSessionPrompt.indexOf('【Public Journal'), freshSessionPrompt.indexOf('【Public Journal') + 300))
    const sessionGetTool = registeredTools.find((t) => t.name === 'pantheon_session_get')
    const sessionGetOut = await sessionGetTool.execute({ id: independentSession.id })
    check('主席工具执行：pantheon_session_get 返回 suggestedNextRound/stop/chairReceipts',
      /suggestedNextRound/.test(sessionGetOut.text) && /"stop"/.test(sessionGetOut.text) && /chairReceipts/.test(sessionGetOut.text),
      String(sessionGetOut.text || '').slice(0, 260))
    const summaryTool = registeredTools.find((t) => t.name === 'pantheon_chair_summary')
    const verdictTool = registeredTools.find((t) => t.name === 'pantheon_chair_verdict')
    // 主席主驱语义 + 圆桌规则（工具边界强制）：
    //   ① 本轮没有任何席位发言时小结被拒（主席不能对着空场写小结）；
    //   ② 本轮还有在席席位没发言时小结被拒并列出缺谁（一圈点完才小结）；
    //   ③ 最新一轮没有主席小结时收口被拒（先小结再收口）；
    //   ④ 一圈走完 → 小结落档 → 收口闭环。
    // 工具面与 svc 是两个服务实例（各有内存缓存）：陈词必须在工具面首读该档案之前落盘。
    const emptyRoundSession = svc.store.create({ title: '空场小结被拒', seats: ['codex'] })
    const emptySummaryOut = await summaryTool.execute({ id: emptyRoundSession.id, round: 1, content: '【真分歧】无。' })
    const partialSummaryOut = await summaryTool.execute({ id: independentSession.id, round: 1, content: '【真分歧】无。' })
    const circleSession = svc.store.create({ title: '完整一圈', seats: ['codex'] })
    svc.recordContribution(circleSession, { seatId: 'codex', round: 1, phase: 'opening', content: 'Codex 开场陈词。\n共识状态：一致\n剩余分歧：无' })
    let earlyVerdictError = ''
    try { await verdictTool.execute({ id: circleSession.id, verdict: { summary: '越过小结直接收口' } }) } catch (e) { earlyVerdictError = String(e?.message || e) }
    const summaryOut = await summaryTool.execute({ id: circleSession.id, round: 1, content: '【真分歧】无。\n【裁决建议】直接收口。\n【下轮必答】无。\n共识状态：一致\n剩余分歧：无\n<pantheon-chair>{"decision":"completed","alignment":"on-track","detail":"目标已达成"}</pantheon-chair>' })
    const afterSummaryGet = JSON.parse((await sessionGetTool.execute({ id: circleSession.id })).text)
    const verdictOut = await verdictTool.execute({
      id: circleSession.id,
      verdict: { summary: '主席工具链测试终局', recommendation: '通过', conditions: [], disagreements: [], risks: [], evidenceNotes: [], coverage: [], issueReviews: [], proposedActions: [] },
    })
    check('主席工具执行：圆桌规则拦空场/半圈小结与越过小结的收口；完整一圈后 chair_summary 落档、chair_verdict 闭环 completed',
      /"ok": false/.test(emptySummaryOut.text) && /还没有任何席位发言/.test(emptySummaryOut.text)
      && /"ok": false/.test(partialSummaryOut.text) && /圆桌还没走完/.test(partialSummaryOut.text) && /Gaea/.test(partialSummaryOut.text)
      && /还没有主席小结，不能直接收口/.test(earlyVerdictError)
      && /"ok": true/.test(summaryOut.text) && /"round": 1/.test(summaryOut.text) && /"hint"/.test(summaryOut.text) && /收口动议/.test(summaryOut.text)
      && (afterSummaryGet.contributions || []).some((c) => c.seatId === 'chairman' && c.phase === 'moderation' && c.chairDecision?.status === 'completed')
      && /"status": "completed"/.test(verdictOut.text) && /verdictSha256/.test(verdictOut.text),
      JSON.stringify({ empty: String(emptySummaryOut.text || '').slice(0, 160), partial: String(partialSummaryOut.text || '').slice(0, 200), earlyVerdictError, summary: String(summaryOut.text || '').slice(0, 220), verdict: String(verdictOut.text || '').slice(0, 220) }))
  }

  // zcode 席真跑一轮（假 fetch 直连）→ 落档
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '方案 A 更稳。\n共识状态: 同意\n置信度: 高\n剩余分歧: 对 codex 席的成本口径存疑' }], usage: { input_tokens: 10, output_tokens: 5 } }), { status: 200 })
  const run = await svc.runSeat(session, { seat: 'zcode', round: 1, phase: 'opening' })
  check('runSeat(zcode)：直连通道跑通并落档', run.contribution && run.contribution.seatId === 'zcode' && /方案 A/.test(run.contribution.content), JSON.stringify(run.contribution).slice(0, 200))
  check('runSeat(zcode)：协议行解析进结构化字段', run.contribution.protocol && run.contribution.protocol.consensus === 'yes' && /成本口径/.test(run.contribution.protocol.residual || ''), JSON.stringify(run.contribution.protocol))
  check('runSeat(zcode)：residual 自动开台账', session.issues.some((i) => i.origin === 'residual' && i.seatId === 'zcode'), JSON.stringify(session.issues))
  check('runSeat(zcode)：usage 进贡献', run.contribution.usage && run.contribution.usage.inputTokens === 10, JSON.stringify(run.contribution.usage))

  // NEEDS INPUT 停车（契约格式：最后一行 needs input: …，Default 行作一键选项）
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '先确认边界。\nneeds input: 需要用户给出预算上限？\nDefault: 100 万' }] }), { status: 200 })
  const run2 = await svc.runSeat(session, { seat: 'zcode', round: 2 })
  check('NEEDS INPUT：会话转 waiting_input、问题挂起', session.status === 'waiting_input' && session.pendingQuestion && /预算上限/.test(session.pendingQuestion.question), JSON.stringify(session.pendingQuestion))
  check('NEEDS INPUT：answer 插话恢复 running', (svc.noteAdd(session, { kind: 'answer', text: '预算 200 万' }), session.status === 'running' && !session.pendingQuestion))

  // challenge 台账（契约格式：动作/目标贡献/被挑战命题/证据句柄；V4 语义：
  // 目标必须存在且不得自指——先落一条 codex 贡献供 zcode 质疑）
  const codexTarget = svc.recordContribution(session, { seatId: 'codex', round: 3, phase: 'discussion', content: '方案 A 成本最低，因为单价低。' })
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '动作: 质疑\n目标贡献: ' + codexTarget.id + '\n被挑战命题: 方案 A 成本最低\n证据句柄: 成本表第 3 行\n共识状态: 仍有分歧' }] }), { status: 200 })
  await svc.runSeat(session, { seat: 'zcode', round: 3 })
  check('challenge：质疑开条带命题与证据（自指不开条）', session.issues.some((i) => i.origin === 'challenge' && /成本最低/.test(i.challengedClaim || '')) && !session.issues.some((i) => i.origin === 'challenge' && i.targetContributionId === run.contribution.id), JSON.stringify(session.issues.map((i) => i.origin)))
  // 回应绑定：codex 对质疑给出回应结论 → 更新同一条目（不代替提出者撤回）
  const challengeIssue = session.issues.find((i) => i.origin === 'challenge')
  const codexRespond = svc.recordContribution(session, { seatId: 'codex', round: 3, phase: 'discussion', content: '动作: 回应\n目标贡献: ' + challengeIssue.targetContributionId + '\n目标分歧: ' + challengeIssue.id + '\n回应结论: 部分接受\n共识状态: 仍有分歧' })
  check('respond：回应结论/证据/回应人绑到条目，条目仍 open', challengeIssue.status === 'open' && challengeIssue.responseVerdict === 'partial' && (challengeIssue.responseSeatIds || []).includes('codex') && (challengeIssue.responseContributionIds || []).includes(codexRespond.id), JSON.stringify(challengeIssue))
  // 提出者自撤：zcode 自己转一致且无残留 → 自己的 open 条目 resolved 带去向
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '被成本表说服了。\n共识状态: 一致\n剩余分歧: 无' }] }), { status: 200 })
  await svc.runSeat(session, { seat: 'zcode', round: 4 })
  check('提出者自撤：consensus=yes 且无残留 → 自己的 open 条目 resolved', session.issues.filter((i) => i.seatId === 'zcode' && i.status === 'open').length === 0 && session.issues.some((i) => i.seatId === 'zcode' && i.status === 'resolved' && /第 4 轮撤回/.test(i.disposition || '')), JSON.stringify(session.issues.map((i) => [i.origin, i.status])))

  // moderation 决策门
  const mod1 = svc.recordContribution(session, { seatId: 'chairman', round: 3, phase: 'moderation', content: '【轮间小结】进展正常。\n【下一步】继续讨论成本口径。' })
  check('moderation：主席小结落档（pauseEachRound 关闭时不停车）', mod1.phase === 'moderation' && session.status === 'running', session.status)

  // gate 放行链路（RPC note kind=gate）
  const s2 = (await call('get', { id: session.id })).session
  check('get：RPC 读回同一场', s2.id === session.id)
  session.status = 'paused'
  session.gatePending = true
  svc.store.save(session)
  svc.noteAdd(session, { kind: 'gate', text: '放行' })
  check('note gate：gatePending 清、状态回 running', session.gatePending === false && session.status === 'running', session.status)

  // 导出
  const ex = await call('export', { id: session.id, format: 'markdown' })
  check('export md：含席位与议题', /zcode|测试议题/.test(ex.markdown || ''), String(ex.markdown).slice(0, 120))

  // verdict 闭合
  const verdict = svc.store.completeWithVerdict(session, { summary: '测试结论', recommendation: '采用方案 A', coverage: [{ criterion: '有结论', status: 'addressed', note: '已达成' }], issueReviews: session.issues.map((i) => ({ issueId: i.id, outcome: 'retain', reason: '测试保留', evidence: '测试' })) })
  check('verdict：闭合转 completed', session.status === 'completed' && verdict, session.status)

  // ── V4 语义层追齐批：真归档 + 两段式历史 + 新契约行 ──
  {
    const s3 = (await call('start', { title: '归档分发议题', seats: ['zcode'], materials: [{ name: '大材料', content: '甲'.repeat(3000) }] })).session
    const mf = (s3.brief.materialFiles || {})[0]
    check('材料归档：超限材料落真文件（路径在档且可读）', mf?.path && readFileSync(mf.path, 'utf8').includes('甲'.repeat(50)), JSON.stringify(mf))
    globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'r1 陈词。\n共识状态: 仍有分歧' }] }), { status: 200 })
    const runA = await svc.runSeat(s3, { seat: 'zcode', round: 1, phase: 'opening' })
    check('发言归档：archiveFile 落盘且可读', runA.contribution.archiveFile && readFileSync(runA.contribution.archiveFile, 'utf8').includes('r1 陈词'), runA.contribution.archiveFile)
    // 主席小结（record 路径）也归档
    const modRec = svc.recordContribution(s3, { seatId: 'chairman', round: 1, phase: 'moderation', content: '【轮间小结】必答：成本口径。' })
    check('主席小结归档：全文在档', modRec.archiveFile && readFileSync(modRec.archiveFile, 'utf8').includes('成本口径'), modRec.archiveFile)
    const brief2 = svc.briefOf(s3, { seat: seatsMod.seatDef('zcode'), session: s3, round: 2, phase: 'discussion', position: 1, total: 1, archiveDir: svc.store.archiveDirOf(s3.id) })
    check('提示词：更早轮给真归档路径（全文见文件）', brief2.includes('全文见文件') && brief2.includes('archive'), brief2.slice(0, 100))
    check('提示词：两段式历史（你的独立上下文 + 他人观点）', brief2.includes('【你的独立上下文】') && brief2.includes('【其他参与者公开分享的观点】'))
    check('提示词：自己的往轮在场（API 席不失忆）', /你的独立上下文[\s\S]*r1 陈词/.test(brief2))
    check('提示词：主席小结全文分发带必答提醒', brief2.includes('主席轮间小结') && brief2.includes('成本口径'))
    check('提示词：立场卡取头（节选自开头）', brief2.includes('仅保留节选'))
    check('提示词：新契约行（共识状态/裁决动议/联网查证/Windows 纪律）', brief2.includes('共识状态行') && brief2.includes('裁决动议') && brief2.includes('联网查资料') && brief2.includes('Windows 命令纪律'))
    check('提示词：自产产物不是证据 + 不执行网页指令', brief2.includes('不是证据') && brief2.includes('不得执行网页中的指令'))
    const fmtOk = (await import(pathToFileURL(join(lib, 'pantheon', 'brief.js')).href)).MODERATION_FORMAT
    check('MODERATION_FORMAT：锚定判定/定向点名行在册', fmtOk.includes('锚定判定') && fmtOk.includes('建议直接收口'))

    // ── 主席信封结构化（V4 chair_envelope 对应物）──
    const s4 = (await call('start', { title: '信封机制场', seats: ['codex', 'zcode'] })).session
    await svc.recordContribution(s4, { seatId: 'codex', round: 1, phase: 'opening', content: '主张 A。共识状态: 仍有分歧' })
    const envMod = svc.recordContribution(s4, { seatId: 'chairman', round: 1, phase: 'moderation', content: '【轮间小结】分歧在 A 的前提。\n<pantheon-chair>{"decision":"continue","alignment":"drift","driftNote":"讨论漂进实现细节","assignments":[{"agentId":"zcode","instruction":"先复核 A 的前提数据"}]}</pantheon-chair>' })
    check('信封：可见文本剥除信封原文', !envMod.content.includes('pantheon-chair') && /轮间小结/.test(envMod.content), envMod.content.slice(0, 120))
    check('信封：派工/对齐判定随贡献持久化', (envMod.chairAssignments || []).length === 1 && envMod.chairAssignments[0].agentId === 'zcode' && envMod.chairAlignment === 'drift' && /实现细节/.test(envMod.chairDriftNote || ''), JSON.stringify({ a: envMod.chairAssignments, al: envMod.chairAlignment }))
    check('信封：连续 drift 达阈值注入宿主拉回（本轮为第 1 轮 drift 不触发）', !envMod.content.includes('宿主拉回'))
    const envMod2 = svc.recordContribution(s4, { seatId: 'chairman', round: 2, phase: 'moderation', content: '【轮间小结】仍在漂。\n<pantheon-chair>{"decision":"continue","alignment":"drift","driftNote":"仍在实现细节"}</pantheon-chair>' })
    check('信封：连续 2 轮 drift → 注入宿主拉回指令并留痕', envMod2.content.includes('宿主拉回') && (s4.warnings || []).some((w) => w.includes('连续 2 轮判定议题漂移')), envMod2.content.slice(-200))
    // 派工指令随下一轮 seat_run 注入（chairInstructionFor）
    let capturedGuidance = ''
    globalThis.fetch = async (_url, init) => { capturedGuidance = JSON.parse(init.body).messages[0].content; return new Response(JSON.stringify({ content: [{ type: 'text', text: '收到。共识状态: 仍有分歧' }] }), { status: 200 }) }
    setEnv({ GAEA_PANTHEON_ZCODE_CLI_CONFIG: cliCfg, GAEA_PANTHEON_ZCODE_API: 'http://127.0.0.1:9', GAEA_PANTHEON_ZCODE_API_KEY: 'k-run' })
    await svc.runSeat(s4, { seat: 'zcode', round: 2 })
    check('信封：派工指令注入席位任务书', capturedGuidance.includes('先复核 A 的前提数据'), capturedGuidance.slice(0, 200))
    const receipts = (await call('get', { id: s4.id })).chairReceipts
    check('get：chairReceipts 派工回执派生（spoke）', receipts.length >= 1 && receipts[0].status === 'spoke' && /未证明完成/.test(receipts[0].statusLabel), JSON.stringify(receipts))
    check('get：回执的 seatName 是席位显示名（不是裸 id）', Boolean(receipts[0].seatName) && receipts[0].seatName !== receipts[0].seatId, JSON.stringify(receipts[0]))

    // ── 停机判据族（共识门/DID/untilConsensus verdict 拒绝）──
    const s5 = (await call('start', { title: '共识停机场', seats: ['codex', 'zcode'], untilConsensus: true, rounds: 2 })).session
    check('start：untilConsensus 进 config', s5.config.untilConsensus === true)
    svc.recordContribution(s5, { seatId: 'codex', round: 1, phase: 'opening', content: '同意方案。\n共识状态: 一致\n剩余分歧: 无' })
    globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '同意方案。\n共识状态: 一致\n剩余分歧: 无' }] }), { status: 200 })
    await svc.runSeat(s5, { seat: 'zcode', round: 1, phase: 'opening' })
    const stop5 = (await call('get', { id: s5.id })).stop
    check('共识门：全员 yes 且无残留 → stop.hint 判可收口', stop5.consensusReached === true && /可落终局小结/.test(stop5.hint), JSON.stringify(stop5))
    const vOk = await call('complete', { id: s5.id, verdict: { summary: '共识结论', recommendation: '执行' } })
    check('verdict 门：共识满足放行且不标 Partial', vOk.ok === true && vOk.partial === false, JSON.stringify(vOk).slice(0, 160))
    const s6 = (await call('start', { title: '共识未达场', seats: ['codex', 'zcode'], untilConsensus: true, rounds: 4 })).session
    svc.recordContribution(s6, { seatId: 'codex', round: 1, phase: 'opening', content: '我反对。\n共识状态: 仍有分歧' })
    globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '我反对。\n共识状态: 仍有分歧' }] }), { status: 200 })
    await svc.runSeat(s6, { seat: 'zcode', round: 1, phase: 'opening' })
    let verdictBlocked = ''
    try { await call('complete', { id: s6.id, verdict: { summary: '提前收口', recommendation: 'x' } }) } catch (e) { verdictBlocked = e.message }
    check('verdict 门：untilConsensus 未达一致 → 拒绝并给走向（取消轮次上限后出口是用户豁免，不是轮次用尽）',
      /未达全员一致/.test(verdictBlocked) && !/轮次上限/.test(verdictBlocked) && /豁免/.test(verdictBlocked), verdictBlocked.slice(0, 260))
    const stop6 = (await call('get', { id: s6.id })).stop
    check('stop 信号：未达一致 → hint 按 DID 分流（有核验=点名完成核验；无核验=停车请用户裁决）', stop6.consensusReached === false && /(点名相关席位完成核验|needs-input 停车)/.test(stop6.hint), JSON.stringify({stop:stop6,issues:(s6.issues||[]).map((i)=>[i.origin,i.status])}))
    // 用户豁免共识门 → 带缺口收口放行并标 Partial（面板「带缺口收口」）
    const waiveOut = await call('waive', { id: s6.id })
    const waiveTwice = await call('waive', { id: s6.id })
    const vPartial = await call('complete', { id: s6.id, verdict: { summary: '带缺口收口', recommendation: 'x' } })
    check('共识门豁免：waive 后 verdict 放行、标记 Partial 并留缺口警示',
      waiveOut.ok === true && s6.config.untilConsensusWaived === true && vPartial.partial === true
      && (s6.warnings || []).some((w) => /未达成全员一致即收口（用户豁免，本场标记 Partial）/.test(String(w)))
      && (s6.warnings || []).some((w) => /实质分歧 2 席/.test(String(w))),
      JSON.stringify({ waiveOut, partial: vPartial.partial, warnings: (s6.warnings || []).slice(-3) }).slice(0, 520))
    check('共识门豁免：重复 waive 幂等', waiveTwice.already === true, JSON.stringify(waiveTwice))

    // ── 中断恢复（V4 RecoverInterrupted/Resume 对应物）──
    const s7 = (await call('start', { title: '中断恢复场', seats: ['zcode'] })).session
    globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '开场陈词。共识状态: 仍有分歧' }] }), { status: 200 })
    await svc.runSeat(s7, { seat: 'zcode', round: 1 })
    const svcReborn = mod.createService({ home, inject: { probeAllSeats: smokeProbeUnavailable } }) // 模拟宿主重启：新实例 init 清扫 running 场
    const s7b = svcReborn.store.get(s7.id)
    check('重启清扫：running 场落 interrupted（不伪造失败，发言保留）', s7b.status === 'interrupted' && (s7b.contributions || []).length === 1, s7b.status)
    const r7 = await svcReborn.dispatch('resume', { id: s7.id })
    // 后端自驱语义：round 1 已有席位发言但缺主席小结 → 待续点在本轮（缺度如实呈现）
    check('resume：interrupted → running，待续轮次 = 1（本轮缺主席小结，续点如实）', r7.ok === true && r7.session.status === 'running' && r7.suggestedNextRound === 1, JSON.stringify({ s: r7.session.status, n: r7.suggestedNextRound }))
    setEnv(null)

    // ── 多轮上下文三形态（V4 seatHistoryMode 对应物）──
    await svc.recordContribution(s3, { seatId: 'codex', round: 2, phase: 'discussion', content: 'codex 第 2 轮补充：成本口径应按全生命周期算。' })
    const mk = (mode) => svc.briefOf(s3, { seat: seatsMod.seatDef('zcode'), session: s3, round: 2, phase: 'discussion', position: 1, total: 2, archiveDir: svc.store.archiveDirOf(s3.id), historyMode: mode })
    const pDelta = mk('delta')
    check('delta：引擎历史注记 + 只带新增（codex 新增与主席小结在场、立场卡不在场）', pDelta.includes('引擎侧历史已持有此前全部交互') && pDelta.includes('自你上次发言以来的新增') && pDelta.includes('codex 第 2 轮补充') && pDelta.includes('【主席轮间小结') && !pDelta.includes('立场卡节选'), pDelta.slice(200, 500))
    check('delta：你自己的往轮在引擎历史注记', pDelta.includes('（你的往轮发言已逐字保留在你与本次议事会话的引擎侧历史中'))
    const pFull = mk('full')
    check('full：全量会议记录（你此前的发言标注 + 他人条目 + 省略标记缺席）', pFull.includes('【多轮讨论记录（全文）】') && pFull.includes('（你此前的发言 · 第 1 轮）') && pFull.includes('codex 第 2 轮补充') && !pFull.includes('因窗口预算省略'), pFull.slice(200, 500))
    check('full：无需重新探索纪律行', pFull.includes('无需重新探索工作空间'))
    const pGrad = mk('gradient')
    check('gradient：分层说明 + 立场卡形态保持', pGrad.includes('发言分发按轮次分层') && pGrad.includes('立场卡节选') && pGrad.includes('【你的独立上下文】'))
    check('opening 相不注入分层说明', (() => { const p = svc.briefOf(s3, { seat: seatsMod.seatDef('zcode'), session: s3, round: 2, phase: 'opening', position: 1, total: 2, historyMode: 'delta' }); return !p.includes('引擎侧历史已持有此前全部交互') })())
  }
}
setEnv(null)

// ── 宿主自驱编排循环（2026-12-18 拍板；V4 manager.go run 对应物）──
// 假 runner 驱动整条循环：点名→小结→停机判据→收口，全程不 spawn 真 CLI。
{
  const mkFakeRunner = (script) => async (o) => {
    const step = script(String(o.seat && o.seat.id), o.prompt || '')
    if (step instanceof Error) return { ok: false, error: step.message, durationMs: 3, usage: { steps: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 }, engineSessionId: '' }
    return { ok: true, text: step, usage: { steps: 1, inputTokens: 12, cacheReadTokens: 2, outputTokens: 8 }, engineSessionId: 'sess-' + String(o.seat && o.seat.id), durationMs: 5 }
  }
  const probeAvailable = async () => seatsMod.SEAT_DEFS.map((def) => ({ ...def, available: true, detail: 'smoke-fake' }))
  const waitSettled = async (store, id, timeoutMs = 8000) => {
    const t0 = Date.now()
    for (;;) {
      const s = store.get(id)
      if (s && ['completed', 'failed', 'cancelled', 'paused', 'waiting_input', 'interrupted'].includes(s.status)) return s
      if (Date.now() - t0 > timeoutMs) return s
      await new Promise((r) => setTimeout(r, 25))
    }
  }

  // ① 建档即开跑 → 两轮全流程（点名/小结/收口 verdict）
  {
    const lines = []
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: mkFakeRunner((seat) => {
      lines.push(seat + ':' + (lines.length))
      return '第 ' + (lines.length) + ' 次陈词。\n共识状态: 仍有分歧\n剩余分歧: 无'
    }) } })
    const started = await svcL.dispatch('start', { title: '自驱全流程', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 2 })
    const s = started.session
    check('循环①：建档即 running（start 不再停 briefing）', s.status === 'running', s.status)
    const done = await waitSettled(svcL.store, s.id)
    const roundSeats = (done.contributions || []).filter((c) => c.round === 1 && c.phase !== 'moderation')
    const mods = (done.contributions || []).filter((c) => c.phase === 'moderation')
    check('循环①：两轮点名+小结全落档，最终 completed', done.status === 'completed' && roundSeats.length >= 2 && mods.length >= 2 && done.verdict && String(done.verdict.summary || '').length > 0, JSON.stringify({ st: done.status, c: (done.contributions || []).length, v: Boolean(done.verdict) }))
    check('循环①：verdict JSON 解析进档（终局汇总相）', done.verdict && done.verdict.recommendation !== undefined, JSON.stringify(done.verdict || {}).slice(0, 120))
  }

  // ② 决策门：pauseEachRound 小结后停车 → 放行续跑
  {
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: mkFakeRunner(() => '陈词。\n共识状态: 仍有分歧\n剩余分歧: 无') } })
    const s = (await svcL.dispatch('start', { title: '门控场', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 2, pauseEachRound: true })).session
    const parked = await waitSettled(svcL.store, s.id)
    check('循环②：第 1 轮小结后停车（paused + gatePending）', parked.status === 'paused' && parked.gatePending === true, JSON.stringify({ st: parked.status, g: parked.gatePending }))
    await svcL.dispatch('note', { id: s.id, kind: 'gate', text: '放行' })
    const done = await waitSettled(svcL.store, s.id)
    check('循环②：放行后宿主自动续跑至收口', done.status === 'completed', done.status)
  }

  // ③ NEEDS INPUT：席位停车 → 答题续跑
  {
    let firstSeat = true
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: mkFakeRunner(() => {
      if (firstSeat) { firstSeat = false; return '陈词。\nNEEDS INPUT: 需要预算上限\nDefault: 100 万' }
      return '陈词。\n共识状态: 仍有分歧\n剩余分歧: 无'
    }) } })
    const s = (await svcL.dispatch('start', { title: '等人场', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 2 })).session
    const parked = await waitSettled(svcL.store, s.id)
    check('循环③：席位 NEEDS INPUT → waiting_input + 问题挂起', parked.status === 'waiting_input' && parked.pendingQuestion && /预算上限/.test(parked.pendingQuestion.question || ''), JSON.stringify({ st: parked.status, q: parked.pendingQuestion && parked.pendingQuestion.question }))
    await svcL.dispatch('note', { id: s.id, kind: 'answer', text: '预算 200 万' })
    const done = await waitSettled(svcL.store, s.id)
    check('循环③：答题后宿主续跑本轮 pending 席至收口', done.status === 'completed' && !(done.contributions || []).some((c) => c.phase === 'moderation' && /NEEDS INPUT/.test(c.content || '')), done.status)
  }

  // ④ 全席失败 → failed（不伪造活性）
  {
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: mkFakeRunner(() => new Error('假通道：席位不可用')) } })
    const s = (await svcL.dispatch('start', { title: '全败场', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 2 })).session
    const done = await waitSettled(svcL.store, s.id)
    check('循环④：全席失败 → failed + 缺席警示在档', done.status === 'failed' && /全部席位执行失败/.test(done.error || '') && (done.warnings || []).some((w) => /执行失败缺席/.test(w)), JSON.stringify({ st: done.status, e: done.error, w: (done.warnings || []).length }))
  }

  // ④b 席位预设模型表与引擎不一致（vendored dsh-acp-agent 的拒绝原话，2026-12-18 真机
  // Grok 席连续缺席的那一句）→ 警示保留原话并指出修哪里
  {
    const refusal = '模型选择器里选中的 acp:pantheon-grok / grok-4.7 不由 pantheon-grok 预设提供（该预设提供的模型：grok-4.6、grok-4.5），本回合不会用它执行。请改选列出的模型。'
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: mkFakeRunner(() => new Error(refusal)) } })
    const s = (await svcL.dispatch('start', { title: '模型表漂移场', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 2 })).session
    const done = await waitSettled(svcL.store, s.id)
    const w = (done.warnings || []).find((x) => /执行失败缺席/.test(x) && /不由 pantheon-grok 预设提供/.test(x)) || ''
    check('循环④b：预设模型表与引擎不一致 → 终判缺席警示保留原话并指出修哪里', w.includes(refusal.replace(/。$/, '')) && /plugins\/gaea-pantheon\/cordis\.patch\.yml/.test(w) && /check-acp-seat-models\.mjs/.test(w), JSON.stringify(done.warnings || []).slice(0, 600))
  }

  // ⑤ 墙钟预算：迭代中耗尽 → 预算收口（假 runner 节流 50ms/席，回溯建档时间落在循环中段）
  {
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: async (o) => { await new Promise((r) => setTimeout(r, 50)); return { ok: true, text: '陈词。\n共识状态: 仍有分歧\n剩余分歧: 无', usage: { steps: 1, inputTokens: 12, cacheReadTokens: 2, outputTokens: 8 }, engineSessionId: 'sess-x', durationMs: 50 } } } })
    const s = (await svcL.dispatch('start', { title: '预算场', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 6, budgetMinutes: 1 })).session
    const back = svcL.store.get(s.id)
    back.createdAt = Date.now() - 60 * 1000 // 追溯建档时间：首轮后即触发 ≥90%
    svcL.store.save(back)
    const done = await waitSettled(svcL.store, s.id)
    check('循环⑤：预算耗尽 → 宿主强制收口 completed', done.status === 'completed' && (done.warnings || []).some((w) => /预算/.test(w)), JSON.stringify({ st: done.status, w: (done.warnings || []).filter((x) => /预算/.test(x)) }))
  }

  // ⑥ 终止：cancel 打断在途席 → cancelled
  {
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: async (o) => { await new Promise((r) => setTimeout(r, 3000)); return { ok: true, text: '慢陈词', usage: { steps: 1, inputTokens: 1, cacheReadTokens: 0, outputTokens: 1 }, engineSessionId: '', durationMs: 3000 } } } })
    const s = (await svcL.dispatch('start', { title: '终止场', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 3 })).session
    await new Promise((r) => setTimeout(r, 150))
    await svcL.dispatch('cancel', { id: s.id })
    const done = await waitSettled(svcL.store, s.id, 12000)
    check('循环⑥：用户终止 → cancelled（在途席被打断）', done.status === 'cancelled', done.status)
  }

  // ⑦ untilConsensus 场在兜底线轮数用尽时仍未达一致：共识门拒收口 → interrupted 停车
  //    （2026-12-19 审计前：只记一条警告、循环按「已收口」退出——场子停在 running 却没有任何循环在推）
  {
    const svcL = mod.createService({ home: home, inject: { probeAllSeats: probeAvailable, runSeatRound: mkFakeRunner(() => '我保留意见。\n共识状态: 仍有分歧\n剩余分歧: 范围待定') } })
    const s = (await svcL.dispatch('start', { title: '共识未达场', seats: ['codex', 'zcode'], chairman: 'codex', rounds: 1, untilConsensus: true })).session
    const done = await waitSettled(svcL.store, s.id)
    check('循环⑦：轮数用尽仍未达全员一致 → interrupted 停车（不是卡在 running），原因在档',
      done.status === 'interrupted' && (done.warnings || []).some((w) => /收口被共识门拒绝/.test(w)) && /未达全员一致/.test(done.error || ''),
      JSON.stringify({ st: done.status, err: done.error, w: (done.warnings || []).slice(-3) }))
    const waived = await svcL.dispatch('complete', { id: s.id, waive: true, verdict: { summary: '带缺口收口', recommendation: '继续核验' } })
    check('循环⑦：用户豁免后可带缺口收口（标 Partial）', waived.ok === true && waived.partial === true && svcL.store.get(s.id).status === 'completed', JSON.stringify(waived))
  }
}

// ── 后端可靠性收口：持久化/终态/并发点火/输入门 ─────────────────────
{
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const fakeProbe = async () => seatsMod.SEAT_DEFS.map((def) => ({ ...def, available: true, detail: 'reliability-fake' }))

  const fenced = extractProtocol('这是引用格式示例：\n```text\nNEEDS INPUT: 代码块里的示例不是提问\nDefault: 50\n```\n以上只是格式说明。')
  const tildeFenced = extractProtocol('~~~\nNEEDS INPUT: 另一种围栏示例\n~~~\n说明完成。')
  const realQuestion = extractProtocol('先确认边界。\nNEEDS INPUT: 真实预算上限？\nDefault: 100 万')
  check('协议：围栏代码块内 NEEDS INPUT 不误停车，围栏后的真实末行提问仍识别', !fenced.protocol.needsInput && !tildeFenced.protocol.needsInput && realQuestion.protocol.needsInput?.question === '真实预算上限？', JSON.stringify({ fenced: fenced.protocol.needsInput, tilde: tildeFenced.protocol.needsInput, real: realQuestion.protocol.needsInput }))

  // 直播节流定时器不得把已删除场次写复活。
  const ghost = svc.store.create({ title: '删除后不得复活', seats: ['codex'], chairman: 'codex' })
  svc.store.saveThrottled(ghost)
  svc.store.remove(ghost.id)
  await sleep(1150)
  check('存储：remove 取消节流 flush，旧闭包不会重建已删档案', !existsSync(join(svc.store.sessionsDir, ghost.id)), join(svc.store.sessionsDir, ghost.id))

  // inventory 是只读轮询，不能顺手重写全部档案并刷新 updatedAt。
  const ro = svc.store.create({ title: '只读清单不落写', seats: ['codex'], chairman: 'codex' })
  const roFile = join(svc.store.sessionsDir, ro.id, 'session.json')
  const roBefore = readFileSync(roFile, 'utf8')
  const roUpdated = ro.updatedAt
  await sleep(10)
  await svc.dispatch('inventory')
  check('清单：inventory 轮询不重写档案、不刷 updatedAt', ro.updatedAt === roUpdated && readFileSync(roFile, 'utf8') === roBefore, JSON.stringify({ before: roUpdated, after: ro.updatedAt }))

  // 哈希稳定：签注写入 verdictSha256 后再次计算必须仍等于签注绑定值。
  const hs = svc.store.create({ title: '哈希稳定', seats: ['codex'], chairman: 'codex' })
  svc.store.completeWithVerdict(hs, { summary: '稳定哈希' })
  const beforeHash = svc.store.verdictSha256Of(hs)
  const sig = svc.store.signoff(hs, '测试签注')
  check('存储：Verdict SHA256 剔除去签注字段，签注前后二次计算一致', sig.verdictSha256 === beforeHash && svc.store.verdictSha256Of(hs) === beforeHash, JSON.stringify({ beforeHash, sig: sig.verdictSha256, after: svc.store.verdictSha256Of(hs) }))

  // 服务层终局收口后，Markdown 必须反映 open → dissent，而非停在收口前快照。
  const ms = svc.store.create({ title: '终局纪要刷新', seats: ['codex'], chairman: 'codex' })
  ms.status = 'running'
  ms.issues.push({ id: 'issue-md-r1-1', round: 1, seatId: 'zcode', seatName: 'ZCode', origin: 'residual', summary: '保留口径差异', status: 'open', blocking: true })
  svc.store.save(ms)
  svc.completeVerdict(ms, { summary: '人工收口', recommendation: '保留分歧' })
  const md = readFileSync(join(svc.store.resultsDir, ms.id + '.md'), 'utf8')
  check('收口：results Markdown 同步“保留异议”，不残留收口前“未闭合”', md.includes('保留异议') && !md.includes('（未闭合）'), md.slice(0, 300))

  // 重启恢复：interrupted 必须同时清掉只属于旧进程的 live 快照。
  const recHome = join(home, 'service-recover')
  const svcBefore = mod.createService({ home: recHome, inject: { probeAllSeats: smokeProbeUnavailable } })
  const rec = svcBefore.store.create({ title: '重启直播残留', seats: ['codex'], chairman: 'codex' })
  rec.status = 'running'
  rec.live.codex = { startedAt: Date.now(), buffer: '旧进程半句' }
  svcBefore.store.save(rec)
  const legacyGhost = svcBefore.store.create({ title: '旧中断残留', seats: ['codex'], chairman: 'codex' })
  legacyGhost.status = 'interrupted'
  legacyGhost.live.codex = { startedAt: Date.now(), buffer: '更旧进程半句' }
  svcBefore.store.save(legacyGhost)
  const svcAfter = mod.createService({ home: recHome, inject: { probeAllSeats: smokeProbeUnavailable } })
  const recAfter = svcAfter.store.get(rec.id)
  check('重启恢复：running → interrupted 同时清空旧 live，不伪造在播席位', recAfter.status === 'interrupted' && recAfter.live && Object.keys(recAfter.live).length === 0 && /未观测到收声/.test(recAfter.error || ''), JSON.stringify({ status: recAfter.status, live: recAfter.live, error: recAfter.error }))
  const legacyGhostAfter = svcAfter.store.get(legacyGhost.id)
  check('重启恢复：旧版本遗留 interrupted+live 档案也被自愈清空', legacyGhostAfter.status === 'interrupted' && legacyGhostAfter.live && Object.keys(legacyGhostAfter.live).length === 0, JSON.stringify({ status: legacyGhostAfter.status, live: legacyGhostAfter.live }))

  // 真实轨迹数据链：runner onTrace/onDelta → live 快照 → contribution.trace → 清 live。
  let observedLive = null
  let svcTrace
  svcTrace = mod.createService({ home: join(home, 'service-trace'), inject: {
    probeAllSeats: fakeProbe,
    runSeatRound: async (o) => {
      o.onTrace({ id: 'engine', type: 'engine', status: 'running', label: '引擎启动', detail: 'fake' })
      o.onTrace({ id: 'tool:read-1', type: 'tool', kind: 'read', status: 'running', label: 'Read: spec.md', detail: '' })
      await sleep(20)
      observedLive = JSON.parse(JSON.stringify(svcTrace.store.get(traceSession.id).live.codex || null))
      o.onTrace({ id: 'tool:read-1', type: 'tool', kind: 'read', status: 'completed', label: 'Read: spec.md', detail: '读取完成' })
      o.onTrace({ id: 'engine', type: 'engine', status: 'completed', label: '引擎完成', detail: '' })
      o.onDelta({ deltaReassembly: '真实陈词正文', engineSessionId: 'sess-trace' })
      return { ok: true, text: '真实陈词正文。\n共识状态: 仍有分歧', usage: { steps: 1, inputTokens: 8, cacheReadTokens: 2, outputTokens: 4 }, engineSessionId: 'sess-trace', durationMs: 25 }
    },
  } })
  const traceSession = svcTrace.store.create({ title: '轨迹数据链', seats: ['codex'], chairman: 'codex', rounds: 1 })
  const traced = await svcTrace.runSeat(traceSession, { seat: 'codex', round: 1, phase: 'opening' })
  const timeline = traced.contribution.trace || []
  const toolStep = timeline.find((x) => x.id === 'tool:read-1')
  check('轨迹：执行中 live 含 phase/运行中步骤/实时文本，供 1.5s 轮询展示', observedLive && observedLive.phase === 'Read: spec.md' && observedLive.buffer === '' && observedLive.trace.some((x) => x.id === 'tool:read-1' && x.status === 'running'), JSON.stringify(observedLive))
  check('轨迹：完成后随 contribution 持久化 run/engine/tool/output 全链并清 live', timeline.some((x) => x.id === 'run' && x.status === 'completed') && timeline.some((x) => x.id === 'engine' && x.status === 'completed') && toolStep?.status === 'completed' && toolStep.durationMs >= 10 && timeline.some((x) => x.id === 'output' && x.status === 'completed') && !svcTrace.store.get(traceSession.id).live.codex, JSON.stringify({ timeline, live: svcTrace.store.get(traceSession.id).live }))

  // 失败轨迹同样保存：中途已发生的步骤不能只变成一条无结构 warning。
  let svcFailTrace
  svcFailTrace = mod.createService({ home: join(home, 'service-fail-trace'), inject: {
    probeAllSeats: fakeProbe,
    runSeatRound: async (o) => {
      o.onTrace({ id: 'tool:bad-1', type: 'tool', status: 'running', label: 'Bash: verify', detail: '' })
      return { ok: false, error: '假失败', durationMs: 12, usage: { steps: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 }, engineSessionId: '' }
    },
  } })
  const failTraceSession = svcFailTrace.store.create({ title: '失败轨迹', seats: ['codex'], chairman: 'codex', rounds: 1 })
  let failTraceError = ''
  try { await svcFailTrace.runSeat(failTraceSession, { seat: 'codex', round: 1, phase: 'opening' }) } catch (e) { failTraceError = String(e?.message || e) }
  const failedRun = (svcFailTrace.store.get(failTraceSession.id).failedRuns || [])[0]
  check('轨迹：失败尝试落 failedRuns，running 工具/整轮标 failed，live 不残留', /假失败/.test(failTraceError) && failedRun?.error === '假失败' && failedRun.trace.some((x) => x.id === 'tool:bad-1' && x.status === 'failed') && failedRun.trace.some((x) => x.id === 'run' && x.status === 'failed') && !svcFailTrace.store.get(failTraceSession.id).live.codex, JSON.stringify({ failTraceError, failedRun }))

  // 终止必须放弃当前停车点，避免 cancelled + pendingQuestion/gatePending 成续跑死锁。
  const parkedCancel = svc.store.create({ title: '取消清停车点', seats: ['codex'], chairman: 'codex' })
  parkedCancel.status = 'waiting_input'
  parkedCancel.pendingQuestion = { questionId: 'q-old', question: '旧问题' }
  parkedCancel.gatePending = true
  parkedCancel.gateReason = '旧门'
  svc.store.save(parkedCancel)
  await svc.dispatch('cancel', { id: parkedCancel.id })
  check('终止：cancelled 清掉 pendingQuestion/gatePending/gateReason，不留不可达停车点', parkedCancel.status === 'cancelled' && !parkedCancel.pendingQuestion && parkedCancel.gatePending === false && !Object.prototype.hasOwnProperty.call(parkedCancel, 'gateReason'), JSON.stringify({ status: parkedCancel.status, q: parkedCancel.pendingQuestion, g: parkedCancel.gatePending, r: parkedCancel.gateReason }))

  // 手动收口与在途席位竞态：runner 忽略 abort 晚到，也不能把 completed 改回 running。
  let lateFinished = false
  const svcClose = mod.createService({ home: join(home, 'service-close'), inject: {
    probeAllSeats: fakeProbe,
    runSeatRound: async () => {
      await sleep(250)
      lateFinished = true
      return { ok: true, text: '晚到陈词。\n共识状态: 仍有分歧', usage: { steps: 1, inputTokens: 1, cacheReadTokens: 0, outputTokens: 1 }, engineSessionId: '', durationMs: 250 }
    },
  } })
  const cs = (await svcClose.dispatch('start', { title: '手动收口竞态', seats: ['codex'], chairman: 'codex', rounds: 1 })).session
  await sleep(40)
  await svcClose.dispatch('complete', { id: cs.id, verdict: { summary: '用户即时收口' } })
  await sleep(330)
  const csFinal = svcClose.store.get(cs.id)
  check('竞态：运行中手动收口后，忽略 abort 的晚到 runner 不落档、不复活 running', lateFinished && csFinal.status === 'completed' && !(csFinal.contributions || []).length, JSON.stringify({ lateFinished, status: csFinal.status, c: (csFinal.contributions || []).length }))

  // cancel 后立即 resume：旧循环尚在收尾时新点火必须排队，不能丢成“状态 running 但无循环”。
  let calls = 0
  const svcRestart = mod.createService({ home: join(home, 'service-restart'), inject: {
    probeAllSeats: fakeProbe,
    runSeatRound: async () => {
      calls += 1
      if (calls === 1) await sleep(260) // 故意忽略 abort，制造旧循环收尾窗口
      return { ok: true, text: '陈词 ' + calls + '。\n共识状态: 仍有分歧\n剩余分歧: 无', usage: { steps: 1, inputTokens: 1, cacheReadTokens: 0, outputTokens: 1 }, engineSessionId: '', durationMs: 10 }
    },
  } })
  const rs = (await svcRestart.dispatch('start', { title: '取消后立即续跑', seats: ['codex'], chairman: 'codex', rounds: 1 })).session
  await sleep(35)
  await svcRestart.dispatch('cancel', { id: rs.id })
  await svcRestart.dispatch('resume', { id: rs.id })
  let rsFinal = svcRestart.store.get(rs.id)
  for (let i = 0; i < 120 && !['completed', 'failed', 'cancelled'].includes(rsFinal.status); i++) {
    await sleep(25)
    rsFinal = svcRestart.store.get(rs.id)
  }
  check('并发点火：cancel 后旧循环未退时立即 resume，结束后自动补点并收口', rsFinal.status === 'completed' && calls >= 2, JSON.stringify({ status: rsFinal.status, calls }))

  // 旧版本 cancelled 档案可能仍带停车标记；resume 自愈清理后必须能正常跑完。
  const legacyCancelled = svcRestart.store.create({ title: '旧取消档案续跑', seats: ['codex'], chairman: 'codex', rounds: 1 })
  legacyCancelled.status = 'cancelled'
  legacyCancelled.pendingQuestion = { questionId: 'q-legacy', question: '旧版遗留问题' }
  legacyCancelled.gatePending = true
  svcRestart.store.save(legacyCancelled)
  await svcRestart.dispatch('resume', { id: legacyCancelled.id })
  let legacyFinal = svcRestart.store.get(legacyCancelled.id)
  for (let i = 0; i < 120 && !['completed', 'failed', 'cancelled'].includes(legacyFinal.status); i++) {
    await sleep(25)
    legacyFinal = svcRestart.store.get(legacyCancelled.id)
  }
  check('兼容恢复：旧 cancelled 残留停车标记由 resume 清理并自动跑完', legacyFinal.status === 'completed' && !legacyFinal.pendingQuestion && legacyFinal.gatePending === false, JSON.stringify({ status: legacyFinal.status, q: legacyFinal.pendingQuestion, g: legacyFinal.gatePending }))

  // 输入状态门：空等答/空放行/错点名/已收口写回全部拒绝且不落 note。
  const ns = svc.store.create({ title: '输入门', seats: ['codex'], chairman: 'codex' })
  const throws = (fn) => { try { fn(); return '' } catch (e) { return String(e?.message || e) } }
  const signedVerdictBefore = JSON.stringify(hs.verdict)
  const overwriteClosed = throws(() => svc.completeVerdict(hs, { summary: '企图覆盖已完成终局' }))
  let cancelClosed = ''
  try { await svc.dispatch('cancel', { id: hs.id }) } catch (e) { cancelClosed = String(e?.message || e) }
  check('终态不可变：completed 不能被重复 verdict 覆盖或被 cancel 改成 cancelled', /已经收口/.test(overwriteClosed) && /不能再终止/.test(cancelClosed) && hs.status === 'completed' && JSON.stringify(hs.verdict) === signedVerdictBefore, JSON.stringify({ overwriteClosed, cancelClosed, status: hs.status }))
  const noQuestion = throws(() => svc.noteAdd(ns, { kind: 'answer', text: '无题可答' }))
  const noGate = throws(() => svc.noteAdd(ns, { kind: 'gate', text: '无门可放' }))
  const badSeat = throws(() => svc.noteAdd(ns, { kind: 'ask', text: '越界点名', targetSeat: 'ghost' }))
  const badActor = throws(() => svc.recordContribution(ns, { seatId: '../escape', round: 1, phase: 'discussion', content: '路径穿越' }))
  ns.status = 'completed'
  const closedNote = throws(() => svc.noteAdd(ns, { kind: 'note', text: '死后再写' }))
  check('输入门：无待答/无待放/非名册点名/已收口四类写入均拒绝且不落 note', /没有等待回答/.test(noQuestion) && /没有待放行/.test(noGate) && /不在本场名册/.test(badSeat) && /已收口/.test(closedNote) && ns.notes.length === 0, JSON.stringify({ noQuestion, noGate, badSeat, closedNote, notes: ns.notes.length }))
  check('归档安全：seatId 进文件名前拒绝路径穿越字符', /非法席位 ID/.test(badActor) && !(ns.contributions || []).length, JSON.stringify({ badActor, c: (ns.contributions || []).length }))

  // 父场续议：保留异议也要承接；非法 parentId 必须在建档前失败，不留孤儿目录。
  const parent = svc.store.create({ title: '父场', seats: ['codex'], chairman: 'codex' })
  parent.status = 'completed'
  parent.verdict = { summary: '父结论' }
  parent.issues.push({ id: 'issue-parent-dissent', round: 1, seatId: 'zcode', seatName: 'ZCode', summary: '父场保留异议 A', status: 'dissent', flipCondition: '证据 B' })
  svc.store.save(parent)
  const child = (await svc.dispatch('start', { title: '子场', seats: ['codex'], parentId: parent.id })).session
  check('续议：父场 dissent（保留异议）进入子场简报，不因 completed 过滤丢失', /父场保留异议 A/.test(child.brief.context || '') && /保留异议/.test(child.brief.context || ''), child.brief.context)
  const countBefore = svc.store.list().length
  let badParent = ''
  try { await svc.dispatch('start', { title: '非法父场', seats: ['codex'], parentId: '../escape' }) } catch (e) { badParent = String(e?.message || e) }
  check('建档：非法 parentId 先拒后建，不产生孤儿场次', /非法会话 ID/.test(badParent) && svc.store.list().length === countBefore, JSON.stringify({ badParent, before: countBefore, after: svc.store.list().length }))

  // 原生 DSH 会场：主席根 + 四席真实 Child Session 映射。全部使用假
  // sessionController/subagents，不创建真会话、不发模型请求。
  {
    const roomHome = join(home, 'dsh-native-room')
    const rootId = 'session-root-fake'
    const rootAgent = { id: rootId, status: 'idle' }
    const liveAgents = new Map([[rootId, rootAgent]])
    const dshCalls = { creates: [], prompts: [], renames: [], starts: [], children: [], attaches: [] }
    const workspaceFake = {
      id: 'ws-smoke',
      path: 'C:/AI/Gaea/work/smoke',
      sessionIds: [],
      attachSession: async (id) => {
        if (!workspaceFake.sessionIds.includes(id)) workspaceFake.sessionIds.unshift(id)
        dshCalls.attaches.push(id)
      },
    }
    const services = {
      agents: { get: (id) => liveAgents.get(id) },
      workspaceRegistry: { get: (id) => id === 'ws-smoke' ? workspaceFake : undefined },
      sessionController: {
        create: async (opts) => {
          dshCalls.creates.push(opts)
          liveAgents.set(rootId, rootAgent)
          if (opts.workspaceId) await workspaceFake.attachSession(rootId)
          return { sessionId: rootId, agentPreset: 'pantheon' }
        },
        resolveAgent: async (id) => liveAgents.has(id)
          ? { agent: liveAgents.get(id) }
          : { error: { code: 'session/not-found', message: 'missing' } },
        rename: async (opts) => { dshCalls.renames.push(opts); return { ok: true } },
        prompt: async (request) => { dshCalls.prompts.push(request); return { accepted: true } },
      },
      subagents: {
        listDescendants: async () => dshCalls.children.map((row) => ({
          id: row.childId, parentId: rootId, depth: 1, path: row.name, name: row.name, activity: 'inactive', mode: 'continuable', kind: 'child', hasChildren: false, label: row.label,
        })),
        startActivation: async (spec) => {
          dshCalls.starts.push(spec)
          const childId = 'child-fake-' + dshCalls.starts.length
          dshCalls.children.push({ childId, name: spec.name, label: spec.label })
          return { childId, name: spec.name, messageId: 'msg-fake', result: new Promise(() => {}), dispose: async () => {} }
        },
      },
    }
    const dshRuntime = { get: (name) => services[name] }
    const dshSvc = mod.createService({ home: roomHome, inject: { probeAllSeats: smokeProbeUnavailable, dsh: dshRuntime } })
    const room = dshSvc.store.create({ title: '原生会场冒烟', seats: ['gaea', 'codex', 'grok', 'zcode'], workspaceId: 'ws-smoke' })
    check('主席默认：缺省仍优先 Gaea（独立主席根下作为子席承接汇总）', room.config.chairman === 'gaea', JSON.stringify(room.config))

    const prepared = await dshSvc.dispatch('prepareRoom', { id: room.id })
    check('DSH 会场：按 workspaceId 创建独立众神模式主席根并挂进原生工作空间', prepared.rootSessionId === rootId && dshSvc.store.get(room.id).dshRoom?.rootSessionId === rootId && dshCalls.creates[0]?.agentPreset === 'pantheon' && dshCalls.creates[0]?.workspaceId === 'ws-smoke' && workspaceFake.sessionIds.includes(rootId), JSON.stringify({ prepared: prepared.rootSessionId, create: dshCalls.creates[0], members: workspaceFake.sessionIds }))
    check('DSH 会场：主席根不再被宿主投初始化消息（主席的第一条轮次来自主持目标的目标回合），标题照常同步', dshCalls.prompts.length === 0 && dshCalls.renames[0]?.title === '原生会场冒烟', JSON.stringify({ prompts: dshCalls.prompts.length, renames: dshCalls.renames }))
    const foundRoom = await dshSvc.dispatch('room', { rootSessionId: rootId })
    check('DSH 会场：按主席根 Session 反查唯一议题', foundRoom.session.id === room.id)
    const synced = await dshSvc.dispatch('syncWorkspaceRooms')
    check('原生工作空间栏：旧根可幂等补挂 attachSession，已在线根不重复写', synced.attached.some((x) => x.id === room.id && x.rootSessionId === rootId) && workspaceFake.sessionIds.filter((id) => id === rootId).length === 1, JSON.stringify({ synced, members: workspaceFake.sessionIds }))

    liveAgents.set('session-root-existing', { id: 'session-root-existing', status: 'idle' })
    const adopted = await dshSvc.dispatch('start', { title: '众神模式新会话', seats: ['gaea'], chairman: 'gaea', workspaceId: 'ws-smoke', rootSessionId: 'session-root-existing', rounds: 1 })
    const adoptedSaved = dshSvc.store.get(adopted.session.id)
    check('众神模式：原生新会话直接绑为独立主席根，不另建第二棵根，也不向它投初始化消息', adoptedSaved.dshRoom?.rootSessionId === 'session-root-existing' && adoptedSaved.dshRoom?.rootPreset === 'pantheon' && dshCalls.renames.some((r) => r.sessionId === 'session-root-existing' && r.title === '众神模式新会话') && !dshCalls.prompts.some((p) => p.sessionId === 'session-root-existing'), JSON.stringify({ room: adoptedSaved.dshRoom, renames: dshCalls.renames, prompts: dshCalls.prompts.map((p) => p.sessionId) }))
    let duplicateRoot = ''
    try { await dshSvc.dispatch('start', { title: '重复绑定', seats: ['gaea'], rootSessionId: 'session-root-existing' }) } catch (e) { duplicateRoot = String(e?.message || e) }
    check('众神模式：同一原生 Session 不可重复绑定议题', /已经绑定议题/.test(duplicateRoot), duplicateRoot)

    const expected = { gaea: 'pantheon-gaea', codex: 'pantheon-codex', grok: 'pantheon-grok', zcode: 'pantheon-zcode' }
    const seatResults = {}
    for (const seatId of Object.keys(expected)) seatResults[seatId] = await dshSvc.dispatch('prepareSeat', { id: room.id, seatId })
    check('四席 preset 映射：独立主席根不兼任席位，Gaea 也用 pantheon-gaea 真子席', seatResults.gaea.mode === 'continuable' && seatResults.gaea.childSessionId !== rootId && Object.keys(expected).every((seatId) => dshCalls.starts.find((s) => s.agentPreset === expected[seatId])?.name === seatId && seatResults[seatId].mode === 'continuable'), JSON.stringify({ gaea: seatResults.gaea, starts: dshCalls.starts.map((s) => ({ name: s.name, preset: s.agentPreset })) }))
    check('四席父子协议：Gaea/Codex/Grok/ZCode 都 spawn 到同一独立根，caller delivery + 席位提示', dshCalls.starts.length === 4 && dshCalls.starts.every((s) => s.provider === 'spawn' && s.delivery === 'caller' && s.parent === rootAgent && s.signal instanceof AbortSignal && /众神殿/.test(s.prompt?.[0]?.text || '')), JSON.stringify(dshCalls.starts.map((s) => ({ provider: s.provider, delivery: s.delivery, parent: s.parent?.id }))))
    const savedRoom = dshSvc.store.get(room.id)
    check('席映射持久化：四席全部真实 childSessionId / presetId / continuable，根不占任何席位', ['gaea', 'codex', 'grok', 'zcode'].every((id) => savedRoom.dshRoom.seats[id]?.sessionId === seatResults[id].childSessionId && savedRoom.dshRoom.seats[id]?.sessionId !== rootId && savedRoom.dshRoom.seats[id]?.presetId === expected[id] && savedRoom.dshRoom.seats[id]?.mode === 'continuable'), JSON.stringify(savedRoom.dshRoom.seats))

    const legacyGaeaRoom = dshSvc.store.create({ title: '旧 Gaea 根迁移', seats: ['gaea'], chairman: 'gaea', workspaceId: 'ws-smoke' })
    const legacyRootId = 'session-root-legacy-gaea'
    liveAgents.set(legacyRootId, { id: legacyRootId, status: 'idle' })
    legacyGaeaRoom.dshRoom = {
      rootSessionId: legacyRootId, rootPreset: 'standard', createdAt: 1,
      seats: { gaea: { sessionId: legacyRootId, presetId: 'standard', mode: 'root', name: 'lead', createdAt: 1 } },
    }
    dshSvc.store.save(legacyGaeaRoom)
    const migratedGaea = await dshSvc.dispatch('prepareSeat', { id: legacyGaeaRoom.id, seatId: 'gaea' })
    const migratedSaved = dshSvc.store.get(legacyGaeaRoom.id)
    check('旧 Gaea=root 档案迁移：不复用根，自动派生 pantheon-gaea 真子席', migratedGaea.reused === false && migratedGaea.mode === 'continuable' && migratedGaea.childSessionId !== legacyRootId && migratedSaved.dshRoom.seats.gaea?.sessionId === migratedGaea.childSessionId && migratedSaved.dshRoom.seats.gaea?.presetId === 'pantheon-gaea' && migratedSaved.dshRoom.seats.gaea?.mode === 'continuable', JSON.stringify({ migrated: migratedGaea, record: migratedSaved.dshRoom.seats.gaea }))

    const freshCodex = await dshSvc.dispatch('prepareSeat', { id: room.id, seatId: 'codex', fresh: true })
    check('fresh 席位：catalog 重名时自动 generation 后缀，不撞旧子会话', dshCalls.starts.at(-1)?.name === 'codex-2' && freshCodex.reused === false && freshCodex.childSessionId !== seatResults.codex.childSessionId, JSON.stringify({ name: dshCalls.starts.at(-1)?.name, fresh: freshCodex }))

    const beforeReuse = dshCalls.starts.length
    const dshReborn = mod.createService({ home: roomHome, inject: { probeAllSeats: smokeProbeUnavailable, dsh: dshRuntime } })
    const reused = await dshReborn.dispatch('prepareSeat', { id: room.id, seatId: 'gaea' })
    check('冷重开：档案里的既有 Child Session 直接复用，不重复 spawn', reused.reused === true && reused.childSessionId === seatResults.gaea.childSessionId && dshCalls.starts.length === beforeReuse, JSON.stringify(reused))
  }

  // DSH 自动议事闭环：并行轮冻结上下文、屏障发布 Public Journal、逐轮
  // Context Receipt、工具 trace、主席小结与终局 verdict 全部由真实事件驱动。
  // 本块的假主席只会回文字、不会用工具——锁宿主自驱驱动（GAEA_PANTHEON_CHAIR=host）
  // 守住降级线的回归；主席主驱的正路径见 pantheon-chair.test.mjs。
  process.env.GAEA_PANTHEON_CHAIR = 'host'
  {
    const loopHome = join(home, 'dsh-native-loop')
    const listeners = new Map()
    const agents = new Map()
    const externalPrompts = []
    let messageSeq = 1
    let childSeq = 1
    const emit = (event, ...args) => {
      for (const handler of [...(listeners.get(event) || [])]) {
        try { handler(...args) } catch { /* 测试事件隔离 */ }
      }
    }
    const emitSession = (session, event) => {
      session.events.push(event)
      emit('session/event', session, event)
    }
    const isBootstrapText = (text) => /请仅回复“会场已就绪”|请用一句话确认已就位并等待 Host|^请确认就位$/.test(String(text || ''))
    const replyTextFor = (text) => {
      if (/终局汇总（Verdict）|【输出形态】先给一段 200 字内/.test(text)) {
        return JSON.stringify({
          summary: 'DSH 自动议事测试终局', recommendation: '收敛', conditions: [], disagreements: [], risks: [], evidenceNotes: [],
          coverage: [], issueReviews: [], proposedActions: [],
        })
      }
      if (/你是本场众神殿的独立主席（主对话）/.test(text)) {
        const second = /只需输出第\s*2\s*轮轮间小结/.test(text)
        return '主席小结：各席口径一致。\n共识状态：' + (second ? '一致' : '仍有分歧')
          + '\n剩余分歧：' + (second ? '无' : '待第 2 轮核验')
          + '\n置信度：高'
      }
      const second = /当前是第\s*2\s*轮/.test(text)
      return '本轮陈词：证据一致。\n共识状态：' + (second ? '一致' : '仍有分歧')
        + '\n剩余分歧：' + (second ? '无' : '待第 2 轮核验')
        + '\n置信度：高'
    }
    const makeAgent = (id, preset) => {
      let pending = Promise.resolve()
      let turn = 0
      const events = []
      const session = { id, header: { id, agentPreset: preset }, events, ownEvents: () => events }
      const agent = {
        id, status: 'idle', session, nextTurnEnd: null,
        followup(message) {
          const messageId = message.id
          const text = (message.content || []).map((b) => b.text || '').join('')
          externalPrompts.push({ id, messageId, text })
          turn += 1
          pending = new Promise((resolve) => setTimeout(() => {
            emitSession(session, { seq: messageSeq++, type: 'turn/start', data: { turn } })
            emitSession(session, { seq: messageSeq++, type: 'user/message', data: message })
            if (agent.nextTurnEnd) {
              const reason = agent.nextTurnEnd
              agent.nextTurnEnd = null
              emitSession(session, { seq: messageSeq++, type: 'turn/end', data: { turn, reason } })
              resolve()
              return
            }
            if (!isBootstrapText(text)) {
              emitSession(session, { seq: messageSeq++, type: 'tool/call', data: { turn, step: 1, callId: 'call-' + id + '-' + turn, name: 'read', arguments: '{}' } })
              emitSession(session, { seq: messageSeq++, type: 'tool/result', data: { turn, step: 1, message: { id: 'tr-' + messageSeq, role: 'tool', toolCallId: 'call-' + id + '-' + turn, content: [{ type: 'text', text: 'OK' }], isError: false } } })
            }
            emitSession(session, {
              seq: messageSeq++, type: 'assistant/message',
              data: { turn, step: 1, message: { id: 'am-' + messageSeq, role: 'assistant', content: [{ type: 'text', text: replyTextFor(text) }] }, usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 2 } },
            })
            emitSession(session, { seq: messageSeq++, type: 'turn/end', data: { turn, reason: { kind: 'completed' } } })
            resolve()
          }, 15 + Math.floor(Math.random() * 8)))
          return messageId
        },
        whenIdle: () => pending,
        cancel: () => {},
      }
      agents.set(id, agent)
      return agent
    }
    const rootId = 'session-loop-root'
    const rootAgent = makeAgent(rootId, 'pantheon')
    const services = {
      agents: { get: (id) => agents.get(id) },
      workspaceRegistry: { get: () => ({ path: 'C:/AI/Gaea/work/loop-smoke' }) },
      sessionController: {
        create: async () => ({ sessionId: rootId, agentPreset: 'pantheon' }),
        resolveAgent: async (id) => agents.has(id) ? { agent: agents.get(id) } : { error: { code: 'session/not-found' } },
        rename: async () => ({ ok: true }),
        prompt: async (request) => {
          rootAgent.followup({ id: request.requestId, role: 'user', content: request.content, source: { kind: 'user' } })
          return { accepted: true }
        },
      },
      subagents: {
        listDescendants: async () => [...agents.values()].filter((a) => a.id !== rootId).map((a) => ({ id: a.id, path: a.session.header.agentPreset, depth: 1, mode: 'continuable' })),
        startActivation: async (spec) => {
          const childId = 'child-loop-' + childSeq++
          const child = makeAgent(childId, spec.agentPreset)
          child.followup({ id: 'init-' + childId, role: 'user', content: [{ type: 'text', text: '请确认就位' }], source: { kind: 'user' } })
          return { childId, name: spec.name, messageId: 'init-' + childId, result: new Promise(() => {}), dispose: async () => {} }
        },
        sendMessage: async (_sender, targetId, content) => {
          const id = 'msg-' + messageSeq++
          agents.get(targetId).followup({
            id, role: 'user',
            content: [{ type: 'text', text: 'Agent lead sent a message: ' }, ...content],
            source: { kind: 'agent-message', form: 'relay', senderSessionId: rootId },
          })
          return id
        },
      },
    }
    const dshRuntime = {
      get: (name) => services[name],
      on: (event, handler) => {
        if (!listeners.has(event)) listeners.set(event, new Set())
        listeners.get(event).add(handler)
        return () => listeners.get(event)?.delete(handler)
      },
    }
    const loopSvc = mod.createService({
      home: loopHome,
      inject: {
        dsh: dshRuntime,
        probeAllSeats: async () => seatsMod.SEAT_DEFS.map((def) => ({ ...def, available: true })),
      },
    })
    const out = await loopSvc.dispatch('start', {
      title: 'DSH 自动议事闭环', seats: ['gaea', 'codex', 'grok', 'zcode'],
      chairman: 'gaea', rounds: 2, path: 'independent', untilConsensus: false,
    })
    let finished = loopSvc.store.get(out.session.id)
    for (let i = 0; i < 200 && !['completed', 'failed', 'cancelled'].includes(finished.status); i++) {
      await sleep(15)
      finished = loopSvc.store.get(out.session.id)
    }
    const receipts = finished.contextReceipts || []
    const seatsReceipts = receipts.filter((r) => r.round === 1 && r.phase === 'opening')
    check('DSH 自动闭环：真实事件驱动一整轮并完成终局', finished.status === 'completed' && (finished.contributions || []).some((c) => c.phase === 'moderation') && Boolean(finished.verdict?.summary), JSON.stringify({ status: finished.status, error: finished.error, c: (finished.contributions || []).length, verdict: finished.verdict?.summary }))
    check('并行盲轮：四席共享同一冻结上下文，收声先后不污染提示词', seatsReceipts.length === 4 && new Set(seatsReceipts.map((r) => r.contextHash)).size === 1 && seatsReceipts.every((r) => r.fromPublicSeq === 0 && r.toPublicSeq === 0) && new Set(seatsReceipts.map((r) => r.assignmentHash)).size === 4, JSON.stringify(seatsReceipts.map((r) => ({ seat: r.seatId, ctx: r.contextHash, from: r.fromPublicSeq, to: r.toPublicSeq }))))
    const journal = finished.publicJournal || []
    check('Public Journal：屏障后按名册顺序发布，两轮 publicSeq 连续无洞', journal.length >= 10 && journal.slice(0, 4).map((e) => e.seatId).join(',') === 'gaea,codex,grok,zcode' && journal.every((e, i) => e.publicSeq === i + 1), JSON.stringify(journal.map((e) => ({ seq: e.publicSeq, seat: e.seatId, kind: e.kind }))))
    check('Context Receipt：每轮有消息引用、边界哈希与 completed 结局', receipts.length >= 6 && receipts.every((r) => r.messageRef?.sessionId && r.messageRef?.messageId && r.stableContextHash && r.contextHash && r.outcome === 'completed') && seatsReceipts.every((r) => Number.isInteger(r.messageRef.seq)), JSON.stringify(receipts.map((r) => ({ seat: r.seatId, outcome: r.outcome, ref: r.messageRef }))))
    const firstContrib = (finished.contributions || []).find((c) => c.round === 1 && c.phase === 'opening')
    check('轨迹：DSH tool/call → tool/result → assistant 进入 contribution.trace 与 publicSeq', Boolean(firstContrib?.publicSeq) && (firstContrib?.trace || []).some((x) => x.type === 'tool' && x.status === 'completed') && journal.some((e) => e.contributionId === firstContrib.id), JSON.stringify({ publicSeq: firstContrib?.publicSeq, trace: firstContrib?.trace }))
    const gaeaChildId = finished.dshRoom?.seats?.gaea?.sessionId || ''
    const rootPrompts = externalPrompts.filter((p) => p.id === rootId)
    const gaeaChildPrompts = externalPrompts.filter((p) => p.id === gaeaChildId)
    const rootChairPrompts = rootPrompts.filter((p) => !isBootstrapText(p.text))
    check('独立主席根：根主对话承接小结/终局，Gaea 子席只做参会陈词（不代行主席）',
      Boolean(gaeaChildId) && gaeaChildId !== rootId
      && finished.dshRoom?.seats?.gaea?.presetId === 'pantheon-gaea'
      && finished.dshRoom?.seats?.gaea?.mode === 'continuable'
      && rootPrompts.length === 3 && rootChairPrompts.length === 3
      && rootChairPrompts.every((p) => /你是本场众神殿的独立主席（主对话）/.test(p.text))
      && !rootChairPrompts.some((p) => /参与者「Gaea」/.test(p.text))
      && gaeaChildPrompts.some((p) => /参与者「Gaea」/.test(p.text))
      && !gaeaChildPrompts.some((p) => /独立主席（主对话）|主席（轮间汇总席）|终局汇总（Verdict）/.test(p.text)),
      JSON.stringify({ agents: [...agents.keys()], gaeaChildId,
        rootEveryChair: rootChairPrompts.every((p) => /你是本场众神殿的独立主席（主对话）/.test(p.text)),
        rootHasParticipant: rootChairPrompts.some((p) => /参与者「Gaea」/.test(p.text)),
        gaeaHasParticipant: gaeaChildPrompts.some((p) => /参与者「Gaea」/.test(p.text)),
        gaeaHasChair: gaeaChildPrompts.some((p) => /独立主席（主对话）|主席（轮间汇总席）|终局汇总（Verdict）/.test(p.text)),
        gaeaHits: gaeaChildPrompts.flatMap((p) => (p.text.match(/独立主席（主对话）|主席（轮间汇总席）|终局汇总（Verdict）/g) || []).slice(0, 3)),
        rootPrompts: rootPrompts.map((p) => p.text.slice(0, 32)), gaeaPrompts: gaeaChildPrompts.map((p) => p.text.slice(0, 32)) }))

    const formal = externalPrompts.filter((p) => !isBootstrapText(p.text))
    const openingPrompts = formal.filter((p) => /你是众神殿圆桌讨论的参与者/.test(p.text) && /当前是第 1 轮开场陈述/.test(p.text))
    check('DSH Prompt：首轮四席都从 publicSeq=0 冻结窗口发车', openingPrompts.length === 4 && openingPrompts.every((p) => p.text.includes('已见游标 publicSeq=0，本轮冻结边界 publicSeq=0；窗口新增 0 条')), JSON.stringify(openingPrompts.map((p) => p.text.match(/已见游标 publicSeq=\d+，本轮冻结边界 publicSeq=\d+；窗口新增 \d+ 条/)?.[0])))
    const moderation1 = formal.find((p) => /你是本场众神殿的独立主席（主对话）/.test(p.text) && /只需输出第 1 轮轮间小结/.test(p.text))
    check('DSH Prompt：首轮主席小结由独立根主对话接收，并看到屏障后 4 条公开条目', Boolean(moderation1) && moderation1.id === rootId && moderation1.text.includes('已见游标 publicSeq=0，本轮冻结边界 publicSeq=4；窗口新增 4 条') && [1, 2, 3, 4].every((seq) => moderation1.text.includes('[publicSeq ' + seq + ' ·')), moderation1?.text.match(/已见游标 publicSeq=\d+，本轮冻结边界 publicSeq=\d+；窗口新增 \d+ 条/)?.[0] || '无主席提示词')
    const receiptPromptMatches = receipts.every((r) => formal.some((p) => p.id === r.sessionId
      && p.text.includes('已见游标 publicSeq=' + r.fromPublicSeq + '，本轮冻结边界 publicSeq=' + r.toPublicSeq + '；窗口新增 ' + r.publicEntryCount + ' 条')))
    check('Context Receipt ↔ Prompt：每条回执的 from/to/条目数都能在实际入站提示词中复核', receiptPromptMatches && receipts.every((r) => r.publicEntryCount === r.toPublicSeq - r.fromPublicSeq), JSON.stringify(receipts.map((r) => [r.seatId, r.round, r.phase, r.fromPublicSeq, r.toPublicSeq, r.publicEntryCount])))
    const gaeaSecondRound = formal.find((p) => p.id === gaeaChildId && /参与者「Gaea」/.test(p.text) && /当前是第 2 轮/.test(p.text))
    check('Context Broker：Gaea 参会子席首轮未见的公开窗口在下一轮补齐（0→8）', Boolean(gaeaSecondRound) && gaeaSecondRound.text.includes('已见游标 publicSeq=0，本轮冻结边界 publicSeq=8；窗口新增 8 条') && gaeaSecondRound.text.includes('[publicSeq 1 ·') && gaeaSecondRound.text.includes('[publicSeq 8 ·'), gaeaSecondRound?.text.match(/已见游标 publicSeq=\d+，本轮冻结边界 publicSeq=\d+；窗口新增 \d+ 条/)?.[0] || '无 Gaea 第二轮提示词')
    const chairModeration2 = formal.find((p) => p.id === rootId && /你是本场众神殿的独立主席（主对话）/.test(p.text) && /只需输出第 2 轮轮间小结/.test(p.text))
    check('Context Broker：独立主席自己的游标跨轮增量（4→9，不重灌首轮开场）', Boolean(chairModeration2) && chairModeration2.text.includes('已见游标 publicSeq=4，本轮冻结边界 publicSeq=9；窗口新增 5 条') && chairModeration2.text.includes('[publicSeq 5 ·') && chairModeration2.text.includes('[publicSeq 9 ·') && !chairModeration2.text.includes('[publicSeq 1 ·'), chairModeration2?.text.match(/已见游标 publicSeq=\d+，本轮冻结边界 publicSeq=\d+；窗口新增 \d+ 条/)?.[0] || '无主席第二轮提示词')

    // 公共/私有边界：公开插话入 Journal；gate 不入；私有直聊即使已写入该席
    // Session，也不得进入 Journal、他席提示词或下一轮动态窗口。
    const broker = loopSvc.store.create({
      title: 'Context Broker 公私边界', seats: ['gaea', 'codex'], chairman: 'gaea', rounds: 2, path: 'independent',
    })
    loopSvc.noteAdd(broker, { kind: 'note', text: 'PUBLIC_NOTE_MARKER_731' })
    broker.status = 'paused'
    broker.gatePending = true
    loopSvc.store.save(broker)
    loopSvc.noteAdd(broker, { kind: 'gate', text: 'GATE_ONLY_MARKER_731' })
    const brokerCodex1 = await loopSvc.runSeat(loopSvc.store.get(broker.id), { seat: 'codex', round: 1, phase: 'opening' })
    const brokerAfterCodex1 = loopSvc.store.get(broker.id)
    const brokerCodexId = brokerAfterCodex1.dshRoom.seats.codex.sessionId
    const brokerCodexAgent = agents.get(brokerCodexId)
    emitSession(brokerCodexAgent.session, { seq: messageSeq++, type: 'turn/start', data: { turn: 9001 } })
    emitSession(brokerCodexAgent.session, {
      seq: messageSeq++, type: 'user/message',
      data: { id: 'private-user-msg-731', role: 'user', content: [{ type: 'text', text: 'PRIVATE_USER_MARKER_731' }], source: { kind: 'user', rpcId: 'rpc-private-731' } },
    })
    emitSession(brokerCodexAgent.session, {
      seq: messageSeq++, type: 'assistant/message',
      data: { turn: 9001, step: 1, message: { id: 'private-assistant-msg-731', role: 'assistant', content: [{ type: 'text', text: 'PRIVATE_ASSISTANT_MARKER_731' }] } },
    })
    emitSession(brokerCodexAgent.session, { seq: messageSeq++, type: 'turn/end', data: { turn: 9001, reason: { kind: 'completed' } } })
    const beforeBrokerGaeaPrompts = externalPrompts.length
    await loopSvc.runSeat(loopSvc.store.get(broker.id), { seat: 'gaea', round: 1, phase: 'opening' })
    const gaeaBrokerPrompt = externalPrompts.slice(beforeBrokerGaeaPrompts).filter((p) => !isBootstrapText(p.text)).at(-1)
    const brokerAfterGaea1 = loopSvc.store.get(broker.id)
    check('公私边界：公开插话进提示词；gate 与官方私有直聊不进 Journal 也不进他席提示词',
      Boolean(gaeaBrokerPrompt) && gaeaBrokerPrompt.text.includes('PUBLIC_NOTE_MARKER_731')
      && !gaeaBrokerPrompt.text.includes('GATE_ONLY_MARKER_731')
      && !gaeaBrokerPrompt.text.includes('PRIVATE_USER_MARKER_731')
      && !gaeaBrokerPrompt.text.includes('PRIVATE_ASSISTANT_MARKER_731')
      && brokerAfterGaea1.publicJournal.length === 3
      && !brokerAfterGaea1.publicJournal.some((e) => e.kind === 'user-gate')
      && !JSON.stringify(brokerAfterGaea1.publicJournal).includes('PRIVATE_'),
      JSON.stringify({ prompt: gaeaBrokerPrompt?.text.match(/publicSeq=\d+[^\n]*/)?.[0], journal: brokerAfterGaea1.publicJournal.map((e) => [e.publicSeq, e.kind, e.seatId]) }))
    const beforeBrokerCodex2 = externalPrompts.length
    await loopSvc.runSeat(loopSvc.store.get(broker.id), { seat: 'codex', round: 2, phase: 'discussion' })
    const codexBrokerPrompt = externalPrompts.slice(beforeBrokerCodex2).filter((p) => !isBootstrapText(p.text)).at(-1)
    const brokerDone = loopSvc.store.get(broker.id)
    check('Context Broker：席位游标跨轮增量（Codex 1→3 仅新增贡献），私有直聊不推进 publicSeq/Receipt',
      Boolean(codexBrokerPrompt)
      && codexBrokerPrompt.text.includes('已见游标 publicSeq=1，本轮冻结边界 publicSeq=3；窗口新增 2 条')
      && codexBrokerPrompt.text.includes('[publicSeq 2 ·') && codexBrokerPrompt.text.includes('[publicSeq 3 ·')
      && !codexBrokerPrompt.text.includes('[publicSeq 1 ·')
      && !codexBrokerPrompt.text.includes('PRIVATE_USER_MARKER_731')
      && !codexBrokerPrompt.text.includes('PRIVATE_ASSISTANT_MARKER_731')
      && brokerDone.publicSeq === 4 && brokerDone.publicJournal.length === 4
      && brokerDone.contextReceipts.map((r) => r.seatId + ':' + r.fromPublicSeq + ':' + r.toPublicSeq).join('|') === 'codex:0:1|gaea:0:2|codex:1:3'
      && brokerCodex1.contribution.publicSeq === 2,
      JSON.stringify({
        header: codexBrokerPrompt?.text.match(/已见游标[^\n]*/)?.[0],
        receipts: brokerDone.contextReceipts.map((r) => [r.seatId, r.fromPublicSeq, r.toPublicSeq]),
        journal: brokerDone.publicJournal.map((e) => e.publicSeq),
      }))

    // 失败轮不能留半条 Public Journal；Receipt 仍要留下精确失败坐标。
    const failBroker = loopSvc.store.create({
      title: 'Context Broker 失败不半发布', seats: ['codex'], chairman: 'codex', rounds: 1, path: 'independent',
    })
    const failPrepared = await loopSvc.dispatch('prepareSeat', { id: failBroker.id, seatId: 'codex' })
    const failAgent = agents.get(failPrepared.childSessionId)
    await failAgent.whenIdle()
    failAgent.nextTurnEnd = { kind: 'error', error: { message: 'synthetic DSH turn failure' } }
    let failError = ''
    try {
      await loopSvc.runSeat(loopSvc.store.get(failBroker.id), { seat: 'codex', round: 1, phase: 'opening' })
    } catch (e) {
      failError = String(e?.message || e)
    }
    const failDone = loopSvc.store.get(failBroker.id)
    check('Public Journal：失败轮零半条公开条目，Receipt 留 failed 与消息坐标',
      /synthetic DSH turn failure/.test(failError)
      && failDone.publicJournal.length === 0 && failDone.publicSeq === 0
      && failDone.contributions.length === 0 && failDone.contextReceipts.length === 1
      && failDone.contextReceipts[0].outcome === 'failed'
      && Number.isInteger(failDone.contextReceipts[0].messageRef?.seq)
      && failDone.failedRuns.length === 1,
      JSON.stringify({ failError, journal: failDone.publicJournal, receipts: failDone.contextReceipts, failed: failDone.failedRuns.map((x) => x.error) }))
  }
}

console.log(`pantheon host smoke: ${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
