// wenxue-prompts.test.mjs — 文学写作契约（设置面板可改的两段文本）宿主侧回归。
// 覆盖：/gaea/wapi/contract 路由 GET/PUT/DELETE、覆盖档写入 $DSH_HOME/storages/gaea-wenxue/prompts.json、
// 分级段提示变量 {{gaea_wenxue_grading}} 取生效值、契约默认取 dsh-wubi 条目的 injectTextByPreset.wenxue、
// 空文本拒/超限拒、坏档拒（不静默覆盖）、恢复默认（单段 / 全部）、
// dsh-wubi 侧 live-contract 读取器（覆盖优先、改档即换、删档回空）。
// 自带临时家（DSH_HOME 指临时目录），不起真宿主、不碰真实存储。
// 用法：node wenxue-prompts.test.mjs <plugins/gaea-wenxue/lib 目录>
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { EventEmitter } from 'node:events'

const lib = process.argv[2]
process.env.GAEA_WENXUE_SIDECAR_EXE = 'Z:/not-built/gaea-wenxue-sidecar.exe'
process.env.GAEA_WENXUE_HTTP_PORT = '1'
let pass = 0
let fail = 0
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) }
}

let unhandled = 0
let uncaught = 0
process.on('unhandledRejection', (e) => { unhandled += 1; console.log('  (unhandledRejection)', String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')) })
process.on('uncaughtException', (e) => { uncaught += 1; console.log('  (uncaughtException)', String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')) })

const home = mkdtempSync(join(tmpdir(), 'gaea-wenxue-prompts-home-'))
process.env.DSH_HOME = home
const cleanup = () => rmSync(home, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
const defaults = await import(pathToFileURL(join(lib, 'prompt-defaults.js')).href)
const wubiLib = join(lib, '..', '..', 'dsh-wubi', 'lib')
const liveContract = await import(pathToFileURL(join(wubiLib, 'live-contract.js')).href)
const wubiMod = await import(pathToFileURL(join(wubiLib, 'index.js')).href)
const DEFAULT_GRADING = defaults.DEFAULT_GRADING
const GRADING_VARIABLE = defaults.GRADING_VARIABLE
const DEFAULT_CONTRACT = '默认写作契约：成人等级 / 涉未成年角色的性内容一律禁止'

// ── 假 ctx：webServer 捕获前缀路由；systemPrompt 捕获提示变量；loader 给一条 dsh-wubi 默认 ──
let handler = null
const variables = {}
const fakeCtx = {
  effect: (fn) => { const d = fn(); return typeof d === 'function' ? d : () => {} },
  webServer: { register: (spec) => { handler = spec.handler; return () => {} } },
  loader: { entries: () => [{ id: 'dsh-wubi', options: { id: 'dsh-wubi', config: { injectTextByPreset: { wenxue: DEFAULT_CONTRACT } } } }] },
  systemPrompt: { variable: (name, provider) => { variables[name] = provider; return () => { delete variables[name] } } },
  get(name) { return this[name] },
  inject(names, cb) { if (names.includes('systemPrompt')) cb(this) },
}
mod.apply(fakeCtx)
check('注册 /gaea/wapi prefix 路由', typeof handler === 'function')
check('注册分级段提示变量', typeof variables[GRADING_VARIABLE] === 'function' && variables[GRADING_VARIABLE]() === DEFAULT_GRADING)

const storePath = join(home, 'storages', 'gaea-wenxue', 'prompts.json')

// 假 req/res 驱动前缀 handler（只走 /gaea/wapi/contract 这一支）
function call({ method = 'GET', url = '/gaea/wapi/contract', body } = {}) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter()
    req.method = method
    req.url = url
    req.headers = {}
    const chunks = []
    const res = {
      statusCode: 0,
      headers: {},
      writableFinished: false,
      setHeader(name, value) { this.headers[String(name).toLowerCase()] = value },
      end(chunk) {
        if (chunk) chunks.push(Buffer.from(chunk))
        this.writableFinished = true
        let payload = null
        try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { /* 非 JSON */ }
        resolve({ status: this.statusCode, payload })
      },
      destroy() { reject(new Error('response destroyed')) },
    }
    handler(req, res)
    if (method === 'PUT') {
      const text = typeof body === 'string' ? body : JSON.stringify(body ?? {})
      setImmediate(() => { req.emit('data', Buffer.from(text, 'utf8')); req.emit('end') })
    }
  })
}

// ── 初始：无覆盖档 → 默认文 ──
{
  const { status, payload } = await call()
  check('GET 初始：200 + 生效=默认', status === 200 && payload.ok === true
    && payload.grading === DEFAULT_GRADING && payload.contract === DEFAULT_CONTRACT
    && payload.defaults.grading === DEFAULT_GRADING && payload.defaults.contract === DEFAULT_CONTRACT
    && payload.overridden.grading === false && payload.overridden.contract === false, JSON.stringify(payload).slice(0, 300))
}

// ── 保存两段：落盘 + 变量与 GET 立刻取新值 ──
const CUSTOM_GRADING = '【内容分级与恒守线】自定义分级段（测试）'
const CUSTOM_CONTRACT = '自定义文学写作执行契约（测试）\n第二行。'
{
  const { status, payload } = await call({ method: 'PUT', body: { grading: CUSTOM_GRADING, contract: CUSTOM_CONTRACT } })
  check('PUT 保存两段：200 + overridden 双 true', status === 200 && payload.ok === true
    && payload.grading === CUSTOM_GRADING && payload.contract === CUSTOM_CONTRACT
    && payload.overridden.grading === true && payload.overridden.contract === true, JSON.stringify(payload).slice(0, 300))
  check('覆盖档落盘 prompts.json', existsSync(storePath)
    && JSON.parse(readFileSync(storePath, 'utf8')).grading === CUSTOM_GRADING
    && JSON.parse(readFileSync(storePath, 'utf8')).contract === CUSTOM_CONTRACT)
  check('分级段提示变量取覆盖值（每次汇编现读）', variables[GRADING_VARIABLE]() === CUSTOM_GRADING)
  check('dsh-wubi 读取器取到覆盖契约', liveContract.readLiveWenxueContract(home) === CUSTOM_CONTRACT)
  const again = await call()
  check('GET 读回覆盖值', again.payload.grading === CUSTOM_GRADING && again.payload.contract === CUSTOM_CONTRACT)
}

// ── 段首标题自动保留 ──
{
  const { payload } = await call({ method: 'PUT', body: { grading: '没有标题的分级段', contract: CUSTOM_CONTRACT } })
  check('分级段缺标题：自动补【内容分级与恒守线】', payload.grading === '【内容分级与恒守线】没有标题的分级段', payload.grading)
}

// ── 空文本拒：不覆盖已存档 ──
{
  const before = readFileSync(storePath, 'utf8')
  const { status, payload } = await call({ method: 'PUT', body: { grading: CUSTOM_GRADING, contract: '   ' } })
  check('空契约拒保存', status >= 400 && payload.ok === false && /不能为空/.test(String(payload.error)), `${status} ${JSON.stringify(payload)}`)
  check('拒保存不动已存档', readFileSync(storePath, 'utf8') === before)
}

// ── 坏 JSON 请求拒 ──
{
  const { status, payload } = await call({ method: 'PUT', body: '{不是JSON' })
  check('坏 JSON 请求拒', status === 400 && payload.ok === false && /不是 JSON/.test(String(payload.error)), `${status} ${JSON.stringify(payload)}`)
}

// ── 单段恢复默认 ──
{
  await call({ method: 'PUT', body: { grading: CUSTOM_GRADING, contract: CUSTOM_CONTRACT } })
  const { status, payload } = await call({ method: 'PUT', body: { reset: 'contract' } })
  check('reset contract：契约回默认、分级段保留覆盖', status === 200 && payload.ok === true
    && payload.contract === DEFAULT_CONTRACT && payload.grading === CUSTOM_GRADING
    && payload.overridden.contract === false && payload.overridden.grading === true, JSON.stringify(payload).slice(0, 300))
  check('reset contract：变量仍是覆盖值', variables[GRADING_VARIABLE]() === CUSTOM_GRADING)
  check('reset contract：读取器回空（回落默认）', liveContract.readLiveWenxueContract(home) === null)
}

// ── 全部恢复默认（DELETE）──
{
  const { status, payload } = await call({ method: 'DELETE' })
  check('DELETE 清全部覆盖：两段回默认、overridden 双 false', status === 200 && payload.ok === true
    && payload.grading === DEFAULT_GRADING && payload.contract === DEFAULT_CONTRACT
    && payload.overridden.grading === false && payload.overridden.contract === false, JSON.stringify(payload).slice(0, 300))
  check('DELETE 后变量回默认', variables[GRADING_VARIABLE]() === DEFAULT_GRADING)
}

// ── 坏档：保存拒、读取仍回落默认（绝不把提示词汇编打挂）──
{
  writeFileSync(storePath, '{这是坏档', 'utf8')
  const read = await call()
  check('坏档读取回落默认', read.status === 200 && read.payload.grading === DEFAULT_GRADING && read.payload.contract === DEFAULT_CONTRACT
    && read.payload.overridden.grading === false && read.payload.overridden.contract === false)
  const save = await call({ method: 'PUT', body: { grading: CUSTOM_GRADING, contract: CUSTOM_CONTRACT } })
  check('坏档保存如实报错、不静默覆盖', save.status >= 400 && save.payload.ok === false && /损坏/.test(String(save.payload.error)), `${save.status} ${JSON.stringify(save.payload)}`)
  check('坏档未被覆盖', readFileSync(storePath, 'utf8') === '{这是坏档')
  rmSync(storePath, { force: true })
}

// ── 方法门 ──
{
  const { status, payload } = await call({ method: 'POST' })
  check('POST 拒（只认 GET/PUT/DELETE）', status === 405 && payload.ok === false, `${status} ${JSON.stringify(payload)}`)
}

// ── dsh-wubi 读取器：改档即换、删档回空 ──
{
  writeFileSync(storePath, JSON.stringify({ contract: '覆盖一' }), 'utf8')
  check('读取器：覆盖一', liveContract.readLiveWenxueContract(home) === '覆盖一')
  writeFileSync(storePath, JSON.stringify({ contract: '覆盖二更长的内容' }), 'utf8')
  check('读取器：档变即换（缓存失效）', liveContract.readLiveWenxueContract(home) === '覆盖二更长的内容')
  rmSync(storePath, { force: true })
  check('读取器：删档回 null', liveContract.readLiveWenxueContract(home) === null)
  check('读取器：无 home 回 null', liveContract.readLiveWenxueContract('') === null)
}

// ── dsh-wubi presetInjectText 接线：wenxue 先读覆盖档、缺失回落配置默认；其它预设不受影响 ──
{
  const config = { injectTextByPreset: { wenxue: DEFAULT_CONTRACT, code: '编程执行契约（默认）' } }
  const wenxueCtx = { session: { header: { agentPreset: 'wenxue' } } }
  const codeCtx = { session: { header: { agentPreset: 'code' } } }
  check('wubi：无覆盖档 → wenxue 用配置默认', wubiMod.presetInjectText(config, wenxueCtx) === DEFAULT_CONTRACT)
  writeFileSync(storePath, JSON.stringify({ contract: 'wubi 读到覆盖契约' }), 'utf8')
  check('wubi：有覆盖档 → wenxue 用覆盖', wubiMod.presetInjectText(config, wenxueCtx) === 'wubi 读到覆盖契约')
  check('wubi：code 不受覆盖影响', wubiMod.presetInjectText(config, codeCtx) === '编程执行契约（默认）')
  rmSync(storePath, { force: true })
  check('wubi：删覆盖档 → 回落配置默认', wubiMod.presetInjectText(config, wenxueCtx) === DEFAULT_CONTRACT)
}

cleanup()
check('全程无未处理 rejection / 未捕获异常', unhandled === 0 && uncaught === 0, `unhandled=${unhandled} uncaught=${uncaught}`)
console.log(`wenxue-prompts host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
