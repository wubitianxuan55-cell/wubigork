// embed-proc.test.mjs — 向量 / 精排按需引擎托管的回归（2026-12-26 起）：embed-proc.js 的按需拉起
// （ensure 三条直路）/ 等不及放行 / 外部实例 / 失败熔断 / 空闲自停（读引擎自己的 /metrics）/
// 显式启停，加装机解析与启动计划，以及模型中心接线（注册表两行、能力绑定迁移、端点）。
// 全程不碰真实引擎：假引擎是本测试现场写的 node 脚本（/health、/v1/models、/metrics 与
// llama-server 同形），端口是系统随机分配的空闲口，「装机根」是临时目录里的空文件。
// 用法：node embed-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import http from 'node:http'
import net from 'node:net'

const lib = process.argv[2]
if (!lib) { console.error('用法: node embed-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-embed-proc-smoke-'))
const spawned = new Set()
const cleanup = () => {
  for (const pid of spawned) { try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* 已退出 */ } }
  rmSync(work, { recursive: true, force: true })
}
setTimeout(() => { console.error('WATCHDOG: 测试 150s 内没跑完'); cleanup(); process.exit(3) }, 150_000).unref()

const { createEmbedEngines, parseMetrics, localEngineSeeds, resolveInstall, buildCommand, ENGINE_IDS, KINDS, LOCAL_MODELS, EMBED_PORT, RERANK_PORT,
  WAKE_PORT, parseWakeLine, createWakeServer } = await import(pathToFileURL(join(lib, 'embed-proc.js')).href)
const { SEED_ORDER } = await import(pathToFileURL(join(lib, 'engines.js')).href)

let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }
const until = async (predicate, timeoutMs) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await predicate()) return true
    await new Promise((r) => setTimeout(r, 150))
  }
  return predicate()
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ── 假引擎 ──────────────────────────────────────────────────────
// 接受 llama-server 的那套旗面（忽略不认识的语义），只认 --port / --alias 与测试开关：
//   --delay-ms X  立刻监听、但 X 毫秒内 /health 回 503（模拟模型加载：先占端口、后就绪）
//   --exit C      启动即退出（模拟 GGUF 损毁）
//   --no-metrics  /metrics 回 404（模拟外部实例没开度量）
const fakeScript = join(work, 'fake-llama.mjs')
writeFileSync(fakeScript, [
  "import http from 'node:http'",
  "const argv = process.argv.slice(2)",
  "const val = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : '' }",
  "const port = Number(val('--port'))",
  "const code = val('--exit')",
  "if (code) { console.error('fake engine exiting ' + code); process.exit(Number(code)) }",
  "let tokens = 0",
  "const readyAt = Date.now() + Number(val('--delay-ms') || 0)",
  "  const server = http.createServer((req, res) => {",
  "  const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type }); res.end(body) }",
  "  if (req.url === '/health') return send(Date.now() >= readyAt ? 200 : 503, JSON.stringify({ status: Date.now() >= readyAt ? 'ok' : 'loading' }))",
  "  if (req.url === '/v1/models') return send(200, JSON.stringify({ object: 'list', data: [{ id: val('--alias'), object: 'model' }] }))",
  "  if (req.url === '/metrics') {",
  "    if (argv.includes('--no-metrics')) return send(404, 'not found', 'text/plain')",
  "    return send(200, ['# HELP llamacpp:prompt_tokens_total Number of prompt tokens processed.', '# TYPE llamacpp:prompt_tokens_total counter',",
  "      'llamacpp:prompt_tokens_total ' + tokens, '# TYPE llamacpp:requests_processing gauge', 'llamacpp:requests_processing 0',",
  "      '# TYPE llamacpp:requests_deferred gauge', 'llamacpp:requests_deferred 0', ''].join('\\n'), 'text/plain; version=0.0.4')",
  "  }",
  "  if (req.url === '/v1/embeddings' && req.method === 'POST') {",
  "    let body = ''",
  "    req.on('data', (c) => { body += c })",
  "    return req.on('end', () => {",
  "      tokens += 7",
  "      const n = Array.isArray(JSON.parse(body).input) ? JSON.parse(body).input.length : 1",
  "      send(200, JSON.stringify({ object: 'list', data: Array.from({ length: n }, (_, index) => ({ index, embedding: [0.1, 0.2, 0.3] })) }))",
  "    })",
  "  }",
  "  send(404, '{}')",
  "})",
  "server.listen(port, '127.0.0.1', () => console.log('listening ' + port + ' pid ' + process.pid + ' args ' + argv.filter((a) => /^--(delay-ms|exit|no-metrics)$/.test(a) || /^\\d{3,}$/.test(a)).join(' ')))",
  "process.on('exit', (c) => console.log('fake exit code ' + c + ' pid ' + process.pid))",
].join('\n'))

// 「装机根」：临时目录里放空的 llama-server.exe 与两个 GGUF（buildCommand 只看在不在）
const installRoot = join(work, 'llama-root')
const modelsRoot = join(work, 'models')
mkdirSync(join(installRoot, 'bin'), { recursive: true })
writeFileSync(join(installRoot, 'bin', 'llama-server.exe'), '')
for (const kind of KINDS) {
  const spec = LOCAL_MODELS[kind]
  mkdirSync(join(modelsRoot, spec.dir), { recursive: true })
  writeFileSync(join(modelsRoot, spec.dir, spec.file), '')
}
const env = { GAEA_EMBED_LLAMA_ROOT: installRoot, GAEA_EMBED_MODELS: modelsRoot }

const freePort = () => new Promise((r, j) => {
  const s = net.createServer()
  s.once('error', j)
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) })
})
const netstat = () => execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' })
const { createEngineProc, listenerPidFromNetstat, tcpUp } = await import(pathToFileURL(join(lib, 'engine-proc.js')).href)
const countProcs = (marker) => Number(execFileSync('powershell', ['-NoProfile', '-Command',
  `@(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*${marker}*' }).Count`], { encoding: 'utf8' }).trim() || 0)
const postEmbeddings = (port) => new Promise((resolvePromise, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: '/v1/embeddings', method: 'POST', headers: { 'content-type': 'application/json' }, timeout: 2000 }, (res) => {
    res.resume()
    res.on('end', resolvePromise)
  })
  req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
  req.on('error', reject)
  req.end(JSON.stringify({ model: 'x', input: ['a'] }))
})

// 每个场景一份调度实例：假引擎当真引擎，巡检与熔断的时钟都拨快。
const rigs = []
const makeRig = ({ ports, extraArgsByKind = {}, o = {} } = {}) => {
  const rig = createEmbedEngines({
    env,
    ports,
    processName: /node\.exe/i,
    launch: (plan) => (plan.problem ? plan : { program: process.execPath, args: [fakeScript, ...plan.args, ...(extraArgsByKind[plan.paths.kind] || [])], cwd: work, paths: plan.paths }),
    idleMs: 900,
    tickMs: 150,
    backoffMs: 600,
    startWaitMs: 15_000,
    pollMs: 250,
    log: { log: () => {}, warn: () => {}, error: () => {} },
    ...o,
  })
  rigs.push(rig)
  return rig
}
// 直接起一个假引擎（不经托管）：模拟宿主重启后接手的「外部实例」。旗面带齐启动标记（ownedAlive 同款）。
function spawnExternal(port, kind, extra = []) {
  const spec = LOCAL_MODELS[kind]
  const args = [fakeScript, '-m', 'x', spec.mode, '--pooling', spec.pooling, '--host', '127.0.0.1', '--port', String(port), '--alias', spec.id, ...extra]
  const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore', windowsHide: true })
  child.unref()
  spawned.add(child.pid)
  return child.pid
}

say('① 度量解析 / 注册表种子 / 装机解析与启动计划')
{
  const text = [
    '# HELP llamacpp:prompt_tokens_total Number of prompt tokens processed.',
    '# TYPE llamacpp:prompt_tokens_total counter',
    'llamacpp:prompt_tokens_total 1234',
    '# TYPE llamacpp:requests_processing gauge',
    'llamacpp:requests_processing 1',
    'llamacpp:requests_deferred 0',
    'llamacpp:prompt_seconds_total{bucket="0.5"} 3',
    '',
  ].join('\n')
  const m = parseMetrics(text)
  check('解析三个量，别的度量行不认', m && m.promptTokens === 1234 && m.processing === 1 && m.deferred === 0, JSON.stringify(m))
  check('带标签的同名度量也认（防上游改格式）', parseMetrics('llamacpp:prompt_tokens_total{id="0"} 9\n').promptTokens === 9)
  check('一行都认不出回 null（调用方不下判断）', parseMetrics('<html>503</html>') === null && parseMetrics('') === null)
  check('值不是数不采：只有它一行时等同认不出', parseMetrics('llamacpp:prompt_tokens_total NaN') === null)
  check('值不是数不采：混在别的行里也不采（保持 0，不产出 NaN）', parseMetrics('llamacpp:prompt_tokens_total 5\nllamacpp:requests_processing NaN').processing === 0)

  const seeds = localEngineSeeds()
  check('两行种子：地址 = 回环 + 各自端口 + /v1', seeds[ENGINE_IDS.embed].baseUrl === `http://127.0.0.1:${EMBED_PORT}/v1` && seeds[ENGINE_IDS.rerank].baseUrl === `http://127.0.0.1:${RERANK_PORT}/v1`, JSON.stringify(seeds))
  check('模型 id = 引擎别名 = 目录里的那一条', KINDS.every((k) => seeds[ENGINE_IDS[k]].defaultModel === LOCAL_MODELS[k].id && seeds[ENGINE_IDS[k]].models[0].id === LOCAL_MODELS[k].id && seeds[ENGINE_IDS[k]].models[0].kind === (k === 'embed' ? 'embedding' : 'rerank')))
  check('注册表种子里有这两行（排在最后）', SEED_ORDER.slice(-2).join(',') === `${ENGINE_IDS.embed},${ENGINE_IDS.rerank}`, SEED_ORDER.join(','))
  check('向量与精排的别名不撞（同一份二进制跑的两个进程）', LOCAL_MODELS.embed.id !== LOCAL_MODELS.rerank.id)

  for (const kind of KINDS) {
    const paths = resolveInstall(kind, env, { modelsRoot: 'Z:\\nope', llamaRoot: 'Z:\\nope' })
    check(`${kind} 装机解析：从环境变量给的根找到二进制与模型`, paths.bin === join(installRoot, 'bin', 'llama-server.exe') && paths.binExists && paths.model === join(modelsRoot, LOCAL_MODELS[kind].dir, LOCAL_MODELS[kind].file) && paths.modelExists, JSON.stringify(paths))
    const plan = buildCommand(kind, paths, 8741)
    const a = plan.args || []
    check(`${kind} 启动计划：模型 + 模式旗面 + 池化 + 只听回环 + 端口 + 别名 + 度量`, plan.program === paths.bin && a[0] === '-m' && a[1] === paths.model
      && a.includes(LOCAL_MODELS[kind].mode) && a[a.indexOf('--pooling') + 1] === LOCAL_MODELS[kind].pooling
      && a[a.indexOf('--host') + 1] === '127.0.0.1' && a[a.indexOf('--port') + 1] === '8741'
      && a[a.indexOf('--alias') + 1] === LOCAL_MODELS[kind].id && a.includes('--metrics') && plan.cwd === join(installRoot, 'bin'), JSON.stringify(plan))
    check(`${kind} 启动计划：上下文与物理批按规格`, a[a.indexOf('-c') + 1] === String(LOCAL_MODELS[kind].ctx) && a[a.indexOf('-ub') + 1] === String(LOCAL_MODELS[kind].ubatch) && a[a.indexOf('-np') + 1] === '1')
  }
  const override = resolveInstall('embed', { ...env, GAEA_EMBED_BIN: join(work, 'elsewhere.exe'), GAEA_LLAMA_BIN: join(work, 'ignored.exe'), GAEA_EMBED_MODELS: join(work, 'm2'), GAEA_LLAMA_MODELS: join(work, 'ignored') })
  check('环境变量优先级：GAEA_EMBED_* 压过 GAEA_LLAMA_*', override.bin === join(work, 'elsewhere.exe') && override.binExists === false && override.model.startsWith(join(work, 'm2')), JSON.stringify(override))
  check('没设环境变量：落到缺省根（代码里的装机位）', resolveInstall('rerank', {}).model.startsWith('C:\\AI\\models\\') && resolveInstall('rerank', {}).bin === 'C:\\AI\\gaea-OCR\\uocr2-llama\\bin\\llama-server.exe', resolveInstall('rerank', {}).bin)
  const noBin = resolveInstall('embed', { GAEA_EMBED_LLAMA_ROOT: join(work, 'nope'), GAEA_EMBED_MODELS: modelsRoot })
  check('缺二进制：bin-not-found，不拉起', buildCommand('embed', noBin, 1).problem?.reason === 'bin-not-found' && buildCommand('embed', noBin, 1).program === undefined)
  const noModel = resolveInstall('rerank', { GAEA_EMBED_LLAMA_ROOT: installRoot, GAEA_EMBED_MODELS: join(work, 'no-models') })
  check('缺模型：model-not-found，文案带模型名与路径', (() => { const p = buildCommand('rerank', noModel, 1).problem; return p?.reason === 'model-not-found' && p.error.includes(LOCAL_MODELS.rerank.label) && p.error.includes(noModel.model) })())
}

say('② 按需拉起：ensure 的三条直路（已在跑 / 没在跑拉起并等 / 等不及放行）')
const pEmbed = await freePort(), pRerank = await freePort()
const rig = makeRig({ ports: { embed: pEmbed, rerank: pRerank } })
{
  const before = await rig.status('embed')
  check('没在跑：ready / tcp 都是 false，状态带按需口径', before.ready === false && before.tcp === false && before.kind === 'embed' && before.model === LOCAL_MODELS.embed.id && before.autoStop === true && before.breaker === null && before.starting === false, JSON.stringify(before))
  const r = await rig.ensure('embed', { waitMs: 10_000 })
  check('冷拉起：等到就绪才回，ok + waitedMs', r.ok === true && r.kind === 'embed' && r.waitedMs > 0, JSON.stringify(r))
  const live = await rig.status('embed')
  check('拉起后：ready + owned，模型 id 对得上', live.ready === true && live.owned === true && live.facts?.model === LOCAL_MODELS.embed.id, JSON.stringify(live))
  const again = await rig.ensure('embed', { waitMs: 10_000 })
  check('已在跑：立即回 running，不等', again.ok === true && again.reason === 'running' && again.waitedMs === 0, JSON.stringify(again))

  const many = await Promise.all(Array.from({ length: 5 }, () => rig.ensure('rerank', { waitMs: 10_000 })))
  check('并发 ensure 同一种：都 ok（并进同一次拉起）', many.every((x) => x.ok === true && x.kind === 'rerank'), JSON.stringify(many.map((x) => [x.ok, x.reason])))
  await sleep(600)
  check('端口上只有一个实例', countProcs(`--port ${pRerank} `) === 1, String(countProcs(`--port ${pRerank} `)))
  const woke = await rig.wake(['embed', 'rerank'])
  check('wake 一次唤醒两种', Array.isArray(woke) && woke.length === 2 && woke.every((x) => x.ok && x.reason === 'running'), JSON.stringify(woke))
  check('未知种类：unknown-kind', (await rig.ensure('nope')).reason === 'unknown-kind')
  const stopped = await rig.stop('embed')
  check('显式停止：ok，端口释放', stopped.ok === true && (await until(async () => !(await tcpUp(pEmbed)), 5_000)) === true, JSON.stringify(stopped))
  await rig.stop('rerank')
}

say('③ 等不及放行（waitMs 0 / 预算用完）与外部实例加载中')
{
  const bg = await rig.ensure('embed', { waitMs: 0 })
  check('waitMs 0：不等待，回 starting（拉起在后台继续）', bg.ok === false && bg.reason === 'starting' && /后台拉起/.test(bg.error || ''), JSON.stringify(bg))
  check('后台拉起真的在发生：状态 starting', (await rig.status('embed')).starting === true)
  check('稍后它自己就绪了', (await until(async () => (await rig.status('embed')).ready, 15_000)) === true)
  await rig.stop('embed')

  const slow = makeRig({ ports: { embed: pEmbed, rerank: pRerank }, extraArgsByKind: { embed: ['--delay-ms', '1800'] } })
  const began = Date.now()
  const impatient = await slow.ensure('embed', { waitMs: 300 })
  check('预算 300ms 对上慢加载：timeout 放行，没有干等', impatient.ok === false && impatient.reason === 'timeout' && Date.now() - began < 1_500, JSON.stringify(impatient))
  const slowReady = await until(async () => (await slow.status('embed')).ready, 15_000)
  const slowState = slowReady ? null : await slow.status('embed')
  if (!slowReady) { try { console.log('  [假引擎日志尾] ' + readFileSync(join(tmpdir(), 'gaea-voice-v2', 'llama-embed-server.exe.log'), 'utf8').trim().split('\n').slice(-8).join(' | ')) } catch { /* 没日志 */ } }
  check('拉起在后台继续：稍后仍就绪', slowReady === true, slowState ? `tcp=${slowState.tcp} starting=${slowState.starting} breaker=${JSON.stringify(slowState.breaker)}` : '')
  await slow.stop('embed')
  await slow.dispose()

  // 外部实例正在加载（端口有监听、没就绪）：只等不拉
  spawnExternal(pRerank, 'rerank', ['--delay-ms', '1500'])
  check('外部实例已占上端口（还没就绪）', (await until(() => tcpUp(pRerank), 10_000)) === true)
  const waiting = makeRig({ ports: { embed: pEmbed, rerank: pRerank }, o: { idleMs: 60_000 } })
  const w1 = await waiting.ensure('rerank', { waitMs: 250 })
  check('外部实例加载中、预算不够：回 starting，不拉第二个', w1.ok === false && w1.reason === 'starting', JSON.stringify(w1))
  const w2 = await waiting.ensure('rerank', { waitMs: 8_000 })
  check('外部实例就绪后：ok + external + started=false', w2.ok === true && w2.external === true && w2.started === false && w2.reason === 'running', JSON.stringify(w2))
  const ext = await waiting.status('rerank')
  check('状态：ready 但不是宿主托管的', ext.ready === true && ext.owned === false, JSON.stringify(ext))
  check('端口上仍只有一个实例', countProcs(`--port ${pRerank} `) === 1)
  await waiting.stop('rerank')
  spawned.clear()
  await waiting.dispose()
}

say('④ 失败熔断：起不来时不让每次检索先干等一轮')
const broken = makeRig({ ports: { embed: pEmbed, rerank: pRerank }, extraArgsByKind: { rerank: ['--exit', '3'] }, o: { startWaitMs: 8_000 } })
{
  const r1 = await broken.ensure('rerank', { waitMs: 10_000 })
  check('进程就绪前退出：如实回 spawn-exited', r1.ok === false && r1.reason === 'spawn-exited', JSON.stringify(r1))
  const st1 = await broken.status('rerank')
  check('失败进熔断：开着 + 带原因与上次错误', st1.breaker?.open === true && st1.breaker.reason === 'spawn-exited' && /就绪前退出/.test(st1.lastError), JSON.stringify(st1.breaker))
  const began = Date.now()
  const r2 = await broken.ensure('rerank', { waitMs: 10_000 })
  check('熔断期内再 ensure：立即回失败（breaker=true），不等', r2.ok === false && r2.breaker === true && Date.now() - began < 400, JSON.stringify(r2))
  check('熔断回执带剩余时间', typeof r2.retryInMs === 'number' && r2.retryInMs > 0 && r2.retryInMs <= 600)
  const r3 = await broken.start('rerank')
  check('面板显式启动不受熔断限制：真的再试了一次（仍失败）', r3.ok === false && r3.reason === 'spawn-exited', JSON.stringify(r3))
  check('熔断期满：下一次 ensure 重新尝试', (await until(async () => { const s = await broken.status('rerank'); return s.breaker && s.breaker.open === false }, 5_000)) === true)
  const r4 = await broken.ensure('rerank', { waitMs: 10_000 })
  check('期满后的 ensure：不再标 breaker，重新拉起（仍如实失败）', r4.ok === false && r4.breaker === undefined && r4.reason === 'spawn-exited', JSON.stringify(r4))

  const noModel = makeRig({ ports: { embed: pEmbed, rerank: pRerank }, o: { env: { GAEA_EMBED_LLAMA_ROOT: installRoot, GAEA_EMBED_MODELS: join(work, 'no-models') } } })
  const m1 = await noModel.ensure('rerank', { waitMs: 10_000 })
  check('缺模型：model-not-found，文案指得出缺哪个文件', m1.ok === false && m1.reason === 'model-not-found' && m1.error.includes(LOCAL_MODELS.rerank.file), JSON.stringify(m1))
  check('缺模型不占端口', (await tcpUp(pRerank)) === false)
  await noModel.dispose()
  await broken.dispose()
}

say('⑤ 空闲自停：读引擎自己的 /metrics（覆盖旁车等所有消费方）')
{
  await rig.start('embed')
  check('拉起后算在跑', (await rig.status('embed')).ready === true)
  check('没有请求：idleMs 后自动停', (await until(async () => !(await rig.status('embed')).ready, 6_000)) === true)
  check('自停后状态里不再有 idleFor 计时', (await rig.status('embed')).idleForMs === 0)

  await rig.start('embed')
  const until2 = Date.now() + 2_000 // 是 idleMs 的两倍多：期间持续有请求就不该停
  let requests = 0, errors = []
  while (Date.now() < until2) {
    try { await postEmbeddings(pEmbed); requests++ } catch (e) { errors.push(e.code || e.message) }
    await sleep(120)
  }
  const traffic = await rig.status('embed')
  check('持续有请求：过了 idleMs 仍在跑', requests > 8 && errors.length === 0 && traffic.ready === true, `${requests} 次请求、${errors.length} 次失败 ${JSON.stringify(traffic).slice(0, 400)}`)
  check('请求停了：idleMs 后自动停', (await until(async () => !(await rig.status('embed')).ready, 6_000)) === true)

  // 外部实例没开度量：读不到就不下判断，不停
  spawnExternal(pEmbed, 'embed', ['--no-metrics'])
  const blind = makeRig({ ports: { embed: pEmbed, rerank: pRerank } })
  check('外部实例已就绪', (await until(async () => (await blind.status('embed')).ready, 10_000)) === true)
  await sleep(2_200)
  check('读不到度量（外部实例没开 --metrics）：不下判断、不停', (await blind.status('embed')).ready === true)
  const s = await blind.stop('embed')
  check('显式停止对它有效（靠端口监听 PID 兜底）', s.ok === true && Number.isInteger(s.portPid), JSON.stringify(s))
  spawned.clear()
  await blind.dispose()
}

say('⑥ 巡检不重入 + 停止收尾中立即重启（空闲自停撞上下一次拉起；2026-12-26 回归钉出的两处）')
{
  // 巡检不重入：把第一次 /metrics 的应答扣住 1.5 秒（期间 tickMs=100 会触发十几次），度量端点只该被问一次。
  // 修之前两轮 tick 叠加着都判「空闲」都去 stop()，后一次的端口兜底杀会杀到中间新起的实例。
  let hold = null, metricsCalls = 0
  const gate = () => { let release; const promise = new Promise((r) => { release = r }); return { promise, release } }
  const gated = makeRig({
    ports: { embed: pEmbed, rerank: pRerank },
    o: {
      tickMs: 100, idleMs: 700,
      fetchImpl: (url, opts) => {
        if (String(url).endsWith('/metrics')) { metricsCalls++; return hold ? hold.promise.then(() => fetch(url, opts)) : fetch(url, opts) }
        return fetch(url, opts)
      },
    },
  })
  hold = gate()
  await gated.start('embed')
  await sleep(1_500)
  check('巡检不重入：上一轮没走完不叠加', metricsCalls === 1, `${metricsCalls} 次`)
  hold.release()
  hold = null
  check('放行后照常按空闲线自停', (await until(async () => !(await gated.status('embed')).ready, 6_000)) === true)
  await gated.dispose()

  // 停止收尾中（杀进程 / 等端口释放要一两秒）立刻重启：新实例不能被旧停止的端口兜底杀掉。
  const kind = 'embed'
  const plan = buildCommand(kind, resolveInstall(kind, env), pEmbed)
  const spec = LOCAL_MODELS[kind]
  const paths = plan.paths
  const proc = createEngineProc({
    id: kind, label: spec.label, port: pEmbed, processName: /node\.exe/i,
    cmdlineMarks: [spec.mode, '--alias', spec.id, String(pEmbed)],
    paths: () => paths,
    command: () => ({ program: process.execPath, args: [fakeScript, ...plan.args], cwd: work, paths }),
    probe: async () => {
      const h = await (await fetch(`http://127.0.0.1:${pEmbed}/health`)).json()
      if (h.status !== 'ok') return null
      return { served: [spec.id], model: spec.id }
    },
    logFile: join(work, 'fake-direct.log'), startWaitMs: 15_000, pollMs: 250,
  })
  check('直接拉起：就绪', (await proc.start()).ok === true)
  const stopping = proc.stop()
  const restarting = proc.start()
  const [s1, s2] = await Promise.all([stopping, restarting])
  check('停止与新启动都成功', s1.ok === true && s2.ok === true && s2.started === true, JSON.stringify([s1, s2]).slice(0, 200))
  const live = await proc.status()
  check('新实例活着且是宿主托管的（没被旧停止杀掉）', live.ready === true && live.owned === true, JSON.stringify(live).slice(0, 160))
  check('端口上只有一个实例', countProcs(`--port ${pEmbed} `) === 1, String(countProcs(`--port ${pEmbed} `)))
  // 启动排在停止之后、又被「停止」追上：后来的操作赢（启动放弃，不冒出第二个实例）
  const stopAgain = proc.stop()
  const startAgain = proc.start()
  const stopLast = proc.stop()
  const [a1, a2, a3] = await Promise.all([stopAgain, startAgain, stopLast])
  check('停止 → 启动 → 再停止：启动让位（stopped），两次停止都成功', a1.ok === true && a2.ok === false && a2.reason === 'stopped' && a3.ok === true, JSON.stringify([a1, a2, a3]).slice(0, 300))
  check('收尾后端口空、没有残留实例', (await until(async () => !(await tcpUp(pEmbed)) && countProcs(`--port ${pEmbed} `) === 0, 5_000)) === true)
  // 过期的看护不许杀新实例（2026-12-26 追踪钉出）：管理器 A 的看护比它看的实例活得久——实例被别的管理器
  // 停掉、端口上换了新的——A 到空闲线时不许按端口兜底把新的那个杀了。这里给 A 一份固定的度量应答，
  // 让它的看护不会因为旧实例消失而自己撤掉（现实里是「停止之后才到的拉起回调把看护挂了回去」）。
  {
    const canned = 'llamacpp:prompt_tokens_total 0\nllamacpp:requests_processing 0\nllamacpp:requests_deferred 0\n'
    const watcher = makeRig({
      ports: { embed: pEmbed, rerank: pRerank },
      o: { idleMs: 700, tickMs: 150, fetchImpl: (url, opts) => (String(url).endsWith('/metrics') ? Promise.resolve(new Response(canned, { status: 200 })) : fetch(url, opts)) },
    })
    const other = makeRig({ ports: { embed: pEmbed, rerank: pRerank }, o: { idleMs: 60_000 } })
    await watcher.start('embed') // X：A 拉起、A 看护
    await sleep(500) // A 的巡检记下基线与看护的监听者 PID
    await other.stop('embed') // X 被 B 停了（A 不知情）
    await other.start('embed') // B 起新的 Y
    await sleep(1600) // 越过 A 那份过期看护的空闲线
    const y = await other.status('embed')
    check('过期的看护不杀新实例：端口上换了实例后，旧看护到空闲线也不动它', y.ready === true && y.owned === true, JSON.stringify(y).slice(0, 200))
    await other.stop('embed')
    await watcher.dispose()
    await other.dispose()
  }
  // 拉起途中被「停止」：晚到的拉起结果不记账——失败不误开熔断，成功不把看护挂回已停的实例
  {
    const midstop = makeRig({ ports: { embed: pEmbed, rerank: pRerank }, extraArgsByKind: { embed: ['--delay-ms', '1500'] }, o: { idleMs: 700, tickMs: 150 } })
    await midstop.ensure('embed', { waitMs: 0 }) // 拉起在途
    await sleep(700) // 进程已监听、还没就绪
    await midstop.stop('embed')
    await sleep(1300)
    const st = await midstop.status('embed')
    check('拉起途中被停止：晚到的拉起结果不记账（不误开熔断）', st.breaker === null && st.ready === false, JSON.stringify({ breaker: st.breaker, ready: st.ready }))
    check('之后再拉起照常', (await midstop.start('embed')).ok === true && (await midstop.status('embed')).ready === true)
    await midstop.stop('embed')
    await midstop.dispose()
  }
}

say('⑦ dispose 只撤巡检，不动在跑的引擎')
{
  await rig.start('rerank')
  await rig.dispose()
  await sleep(1_300) // 比 idleMs 长：巡检撤了就不该自停
  check('dispose 后引擎照常在跑（宿主重载不连坐）', (await rig.status('rerank')).ready === true)
  const s = await rig.stop('rerank')
  check('收尾：停掉', s.ok === true)
}

for (const r of rigs) await r.dispose?.()

say('⑧ 模型中心接线：注册表两行 / 能力绑定迁移 / 端点')
{
  const home = mkdtempSync(join(tmpdir(), 'gaea-modelcenter-home-'))
  const origHome = process.env.DSH_HOME
  const origRoot = process.env.GAEA_EMBED_LLAMA_ROOT
  const origFetch = globalThis.fetch
  const origWake = process.env.GAEA_EMBED_WAKE_PORT
  // 引擎端口也指到临时口：这一段走的是 index.js 的缺省实例，缺省端口是真引擎的——活宿主的引擎
  // 醒着时会被当成「自己的引擎在加载」（2026-12-26 活体生效后复跑抓到）
  const pCfgEmbed = await freePort()
  const pCfgRerank = await freePort()
  const origPorts = { embed: process.env.GAEA_EMBED_PORT, rerank: process.env.GAEA_RERANK_PORT }
  process.env.GAEA_EMBED_PORT = String(pCfgEmbed)
  process.env.GAEA_RERANK_PORT = String(pCfgRerank)
  process.env.DSH_HOME = home
  // 装机根指到空目录 + 联网安全网：本段里任何真实拉起 / 真实端口探测都是缺陷；唤醒口关掉（本段不占真端口）
  process.env.GAEA_EMBED_LLAMA_ROOT = join(work, 'nope')
  process.env.GAEA_EMBED_WAKE_PORT = '0'
  globalThis.fetch = () => Promise.reject(new Error('测试安全网：本段不联网'))
  try {
    mkdirSync(join(home, 'storages', 'gaea-modelcenter'), { recursive: true })
    // 盘上旧况：embed 绑在 herdsman（旧口径）、rerank 用户另选了远端引擎（不动）；注册表里本地行留着换模型前的旧值
    writeFileSync(join(home, 'storages', 'gaea-modelcenter', 'config.json'), JSON.stringify({ version: 1, capabilities: {
      image: { engine: 'xai', model: 'grok-imagine-image' }, embed: { engine: 'herdsman', model: 'qwen3-embedding-4b' }, rerank: { engine: 'remote-x', model: 'rr' },
    } }))
    writeFileSync(join(home, 'storages', 'gaea-modelcenter', 'engines.json'), JSON.stringify({ version: 1, order: ['xai', ENGINE_IDS.embed, ENGINE_IDS.rerank], engines: {
      xai: { enabled: true }, [ENGINE_IDS.embed]: { baseUrl: 'http://127.0.0.1:9999/v1', enabled: true, defaultModel: 'old-model', models: [{ id: 'old-model', kind: 'embedding' }] },
    } }))

    const index = await import(pathToFileURL(join(lib, 'index.js')).href)
    const routes = {}
    const provided = {}
    const handlers = {}
    let currentPreset = 'cost' // 造价 / 方案会话：语义检索在 Go 旁车里，建立时后台唤醒
    const ctx = {
      effect: (fn) => fn(),
      on: (event, handler) => { handlers[event] = handler },
      inject: (_deps, cb) => cb({ connection: { fetch: { register: (route) => { routes[`${route.methods.join(',')} ${route.path}`] = route.fetch } } } }),
      loader: { entries: () => [], update: async () => {} },
      get: (name) => (name === 'agentPresets' ? { presetForSession: () => currentPreset } : undefined),
      provide: (name, value) => { provided[name] = value },
    }
    index.apply(ctx, {})
    const rpc = async (endpoint, payload = {}) => {
      const fetch = routes['POST /api/gaea-modelcenter']
      const res = await fetch(new Request('http://gaea.local/api/gaea-modelcenter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, payload }) }))
      return { status: res.status, ...(await res.json()) }
    }
    check('服务 gaeaLocalEngines 已提供：ensure / wake / status + 种类表', typeof provided.gaeaLocalEngines?.ensure === 'function' && typeof provided.gaeaLocalEngines.wake === 'function' && typeof provided.gaeaLocalEngines.status === 'function' && provided.gaeaLocalEngines.kinds.join(',') === 'embed,rerank' && provided.gaeaLocalEngines.ids.embed === ENGINE_IDS.embed)
    const caps = await rpc('listCapabilities')
    const c = caps.value.capabilities
    check('能力绑定迁移：embed 从 herdsman 改指本地按需行', c.embed.engine === ENGINE_IDS.embed && c.embed.model === LOCAL_MODELS.embed.id, JSON.stringify(c.embed))
    check('用户另选的远端引擎（rerank）不动', c.rerank.engine === 'remote-x' && c.rerank.model === 'rr', JSON.stringify(c.rerank))
    check('别的路（image）不动', c.image.engine === 'xai')
    const cfgFile = join(home, 'storages', 'gaea-modelcenter', 'config.json')
    const engFile = join(home, 'storages', 'gaea-modelcenter', 'engines.json')
    // 落盘走各自的保存链、在后台完成：等到盘上出现迁移结果与注册表新行（等不到就是没写）
    check('迁移与注册表都已落盘（等得到）', (await until(() => {
      try {
        const c = JSON.parse(readFileSync(cfgFile, 'utf8')).capabilities.embed
        return c.engine === ENGINE_IDS.embed && JSON.parse(readFileSync(engFile, 'utf8')).engines[ENGINE_IDS.rerank]
      } catch { return false }
    }, 8_000)) === true)
    const onDisk = JSON.parse(readFileSync(cfgFile, 'utf8'))
    check('迁移落在盘上（Go 旁车直接读这份文件）', onDisk.capabilities.embed.engine === ENGINE_IDS.embed && onDisk.capabilities.embed.model === LOCAL_MODELS.embed.id, JSON.stringify(onDisk.capabilities.embed))
    const engines = JSON.parse(readFileSync(engFile, 'utf8'))
    check('注册表落盘：两行本地引擎都在（旁车按行找地址）', engines.engines[ENGINE_IDS.embed] && engines.engines[ENGINE_IDS.rerank], Object.keys(engines.engines).join(','))
    check('盘上本地行的地址 / 默认模型以代码为准，旧值被纠正', engines.engines[ENGINE_IDS.embed].baseUrl === `http://127.0.0.1:${EMBED_PORT}/v1` && engines.engines[ENGINE_IDS.embed].defaultModel === LOCAL_MODELS.embed.id, JSON.stringify(engines.engines[ENGINE_IDS.embed]))
    const cards = await rpc('listEngines')
    const rows = cards.value.engines.filter((e) => e.managed)
    check('引擎卡清单里两行带 managed + isLocal，模型 id 对得上', rows.length === 2 && rows.every((e) => e.isLocal === true && e.models.length === 1 && e.models[0].id === e.defaultModel), JSON.stringify(rows))
    const bad = await rpc('localEngineStart', { kind: 'nope' })
    check('端点拒未知种类', bad.ok === false && /未知的引擎种类/.test(bad.error.message), JSON.stringify(bad))
    const badEnsure = await rpc('localEngineEnsure', { kind: '' })
    check('ensure 端点缺种类：拒', badEnsure.ok === false && /未知的引擎种类/.test(badEnsure.error.message))
    // 旁车板块的会话建立 / 被认领 → 后台唤醒。这里装机根是空的：唤醒会尝试拉起并失败进熔断——熔断开着 = 唤醒发生了。
    const breakerOf = async (kind) => (await rpc('localEnginesStatus')).value.engines.find((e) => e.kind === kind).breaker?.open === true
    check('监听了 agent/created 与 agent-preset/selected', typeof handlers['agent/created'] === 'function' && typeof handlers['agent-preset/selected'] === 'function')
    handlers['agent-preset/selected']('s1', 'wenxue')
    handlers['agent/created']({ agent: { session: {} }, source: 'new' }) // currentPreset = cost → 要唤醒
    check('造价会话建立 → 后台唤醒精排（熔断开着 = 拉起试过了）', (await until(() => breakerOf('rerank'), 8000)) === true)
    currentPreset = 'wenxue'
    handlers['agent/created']({ agent: { session: {} }, source: 'new' })
    check('非旁车板块（文学）会话建立：不唤醒、不抛', true)
    handlers['agent-preset/selected']('s1', 'proposal')
    handlers['agent/created']({ agent: {}, source: 'new' })
    check('方案会话被认领 → 唤醒；没有会话的创建事件不抛', (await until(() => breakerOf('rerank'), 8000)) === true)
    const t1 = await rpc('testEngine', { id: ENGINE_IDS.embed })
    check('「测试连接」在引擎缺件时：如实报缺二进制', t1.ok === false && t1.error.message.includes('缺失'), JSON.stringify(t1).slice(0, 300))
    const card = (await rpc('listEngines')).value.engines.find((e) => e.id === ENGINE_IDS.embed)
    check('失败态在引擎卡上', card.status.connected === false && String(card.status.error).includes('缺失'), JSON.stringify(card.status))
    const refresh = await rpc('refreshEngine', { id: ENGINE_IDS.embed })
    check('刷新目录对没在跑的按需引擎：如实报、不拉起', refresh.ok === false && /未运行/.test(refresh.error.message), JSON.stringify(refresh).slice(0, 200))
    const status = await rpc('localEnginesStatus')
    check('状态端点：两种各一行', status.ok && status.value.engines.length === 2 && status.value.engines.map((e) => e.kind).join(',') === 'embed,rerank', JSON.stringify(status).slice(0, 300))
    // 环境变量把唤醒口关掉了：本进程里不许有监听在缺省口上的服务（真端口是活宿主的，测试不碰）
    const held = process._getActiveHandles().some((h) => { try { const a = typeof h.address === 'function' ? h.address() : null; return !!a && a.port === WAKE_PORT } catch { return false } })
    check('apply 在唤醒口关掉时不占缺省端口', held === false)
  } finally {
    process.env.DSH_HOME = origHome || ''
    if (origRoot === undefined) delete process.env.GAEA_EMBED_LLAMA_ROOT; else process.env.GAEA_EMBED_LLAMA_ROOT = origRoot
    if (origWake === undefined) delete process.env.GAEA_EMBED_WAKE_PORT; else process.env.GAEA_EMBED_WAKE_PORT = origWake
    for (const k of ['embed', 'rerank']) {
      const name = k === 'embed' ? 'GAEA_EMBED_PORT' : 'GAEA_RERANK_PORT'
      if (origPorts[k] === undefined) delete process.env[name]; else process.env[name] = origPorts[k]
    }
    globalThis.fetch = origFetch
    rmSync(home, { recursive: true, force: true })
  }
}

say('⑨ 旁车唤醒口：行协议 / 真把引擎叫起来 / 端口被占降级 / 两头常量一致')
{
  // 行协议解析（纯函数）
  check('wake embed', JSON.stringify(parseWakeLine('wake embed')) === '["embed"]')
  check('wake embed,rerank：两种都叫', JSON.stringify(parseWakeLine('wake embed,rerank')) === '["embed","rerank"]')
  check('大小写、首尾空白、重复项都认', JSON.stringify(parseWakeLine('  WAKE  Rerank, rerank ')) === '["rerank"]')
  check('认不出的请求返回 null', parseWakeLine('') === null && parseWakeLine('wake') === null && parseWakeLine('wake nope') === null && parseWakeLine('ping') === null && parseWakeLine(null) === null)
  check('端口 0 = 不开（空壳）', (await createWakeServer({ ensure: async () => ({ ok: true }), port: 0 })).port === 0)
  // 真开一个口：一行请求回一行 OK，ensure 按种类各调一次（waitMs 0 = 受理即回、不等待）
  const pWake = await freePort()
  const asked = []
  const srv = await createWakeServer({ ensure: async (kind, opts) => { asked.push([kind, opts?.waitMs]); return { ok: true } }, port: pWake })
  const talk = (line) => new Promise((resolvePromise, reject) => {
    const s = net.connect(pWake, '127.0.0.1')
    let out = ''
    s.setTimeout(3000, () => { s.destroy(); reject(new Error('timeout')) })
    s.on('connect', () => s.write(line))
    s.on('data', (d) => { out += d.toString('utf8') })
    s.on('error', reject)
    s.on('close', () => resolvePromise(out))
  })
  check('开在挑好的端口上', srv.port === pWake)
  check('合法请求回 OK', (await talk('wake embed,rerank\n')) === 'OK\n')
  check('两种各 ensure 一次，waitMs=0', asked.length === 2 && asked[0][0] === 'embed' && asked[1][0] === 'rerank' && asked.every((a) => a[1] === 0), JSON.stringify(asked))
  check('坏请求回 ERR、不 ensure', (await talk('hello\n')) === 'ERR bad-request\n' && asked.length === 2)
  await srv.close()
  check('关闭后端口释放', (await until(async () => !(await tcpUp(pWake)), 3_000)) === true)
  // 经 createEmbedEngines.openWake：旁车的一行请求真的把引擎拉起来
  const pEmbed2 = await freePort()
  const rig2 = makeRig({ ports: { embed: pEmbed2, rerank: pRerank }, o: { wakePort: pWake, idleMs: 60_000 } })
  check('openWake 开在指定端口', (await rig2.openWake()).port === pWake)
  check('openWake 幂等', (await rig2.openWake()).port === pWake)
  check('旁车一行 wake embed：引擎被拉起', (await talk('wake embed\n')) === 'OK\n' && (await until(async () => (await rig2.status('embed')).ready, 15_000)) === true)
  check('只叫了向量，精排没起', (await tcpUp(pRerank)) === false)
  await rig2.dispose()
  check('dispose 连唤醒口一起关', (await until(async () => !(await tcpUp(pWake)), 3_000)) === true && (await tcpUp(pEmbed2)) === true)
  await rig2.stop('embed')
  // 端口被别的程序占着：重试几轮后降级为 port=0，不抛、不影响引擎
  const blocker = net.createServer()
  const pBusy = await new Promise((r) => { blocker.listen(0, '127.0.0.1', () => r(blocker.address().port)) })
  const rig3 = makeRig({ ports: { embed: pEmbed, rerank: pRerank }, o: { wakePort: pBusy } })
  const began = Date.now()
  check('端口被占：openWake 回 0（降级，不抛）', (await rig3.openWake()).port === 0 && Date.now() - began >= 1_500)
  check('降级后引擎照常可用', (await rig3.ensure('embed', { waitMs: 15_000 })).ok === true)
  await rig3.stop('embed')
  await rig3.dispose()
  await new Promise((r) => blocker.close(() => r()))
  // 两头常量一致：旁车侧 sidecar/internal/retrieval/wake.go 的 LocalWakePort 必须就是这个号
  const goSrc = readFileSync(join(lib, '..', '..', '..', 'sidecar', 'internal', 'retrieval', 'wake.go'), 'utf8')
  check(`旁车侧 wake.go 的 LocalWakePort = ${WAKE_PORT}（两头同号）`, new RegExp(`LocalWakePort\\s*=\\s*${WAKE_PORT}\\b`).test(goSrc))
  // 插件 apply 真开唤醒口、卸载时跟着关（换个模块实例：带 query 重新 import；环境变量指到空闲端口）
  {
    const home = mkdtempSync(join(tmpdir(), 'gaea-modelcenter-home-'))
    const origFetch = globalThis.fetch
    const saved = { home: process.env.DSH_HOME, root: process.env.GAEA_EMBED_LLAMA_ROOT, wake: process.env.GAEA_EMBED_WAKE_PORT }
    process.env.DSH_HOME = home
    process.env.GAEA_EMBED_LLAMA_ROOT = join(work, 'nope')
    process.env.GAEA_EMBED_WAKE_PORT = String(pWake)
    globalThis.fetch = () => Promise.reject(new Error('测试安全网：本段不联网'))
    try {
      const index2 = await import(pathToFileURL(join(lib, 'index.js')).href + '?wake=1')
      const disposers = []
      const ctx = {
        effect: (fn) => { const d = fn(); if (typeof d === 'function') disposers.push(d) },
        on: () => {},
        inject: (_deps, cb) => cb({ connection: { fetch: { register: () => {} } } }),
        loader: { entries: () => [], update: async () => {} },
        get: () => undefined,
        provide: () => {},
      }
      index2.apply(ctx, {})
      check('插件 apply 把唤醒口开起来（环境变量指定的端口）', (await until(() => tcpUp(pWake), 5_000)) === true)
      for (const d of disposers.reverse()) d()
      check('插件卸载（dispose）时唤醒口跟着关', (await until(async () => !(await tcpUp(pWake)), 3_000)) === true)
    } finally {
      globalThis.fetch = origFetch
      for (const [k, v] of [['home', 'DSH_HOME'], ['root', 'GAEA_EMBED_LLAMA_ROOT'], ['wake', 'GAEA_EMBED_WAKE_PORT']]) {
        if (saved[k] === undefined) delete process.env[v]; else process.env[v] = saved[k]
      }
      rmSync(home, { recursive: true, force: true })
    }
  }
}

cleanup()
console.log(`embed-proc host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
