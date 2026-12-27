// board-assignments.test.mjs — 工作区归属宿主半边回归（gaea-desktop lib，2026-12-28 用户令「归属要各端
// 共用」）：GET/POST /api/gaea-board-assignments 的读写口径——
//   空家空表、assign 按键整替（空表删键）、settle 记已定、import 只补宿主为空的键、旧形态归一
//   （单个字符串 / 重复项）、越界整单拒（坏 id / 形状不对 / 不是 JSON / 不支持的方法）、回的是合并后的
//   整表、落盘 tmp+rename（跑完不留临时文件）、坏文件挪开从空表重来、缺 DSH_HOME 如实 503。
// 服务全是假的，DSH_HOME 指临时目录，全程不联网。
// 用法：node board-assignments.test.mjs <plugins/gaea-desktop/lib 目录>
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))
const home = mkdtempSync(join(tmpdir(), 'gaea-board-assign-home-'))
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); process.exit(3) }, 60000).unref()
process.env.DSH_HOME = home

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const file = join(home, 'storages', 'gaea-desktop', 'board-assignments.json')
const dir = join(home, 'storages', 'gaea-desktop')

const routes = {}
const fakeConnection = { fetch: { register: (route) => { routes[route.methods.join(',') + ' ' + route.path] = route.fetch } } }
const fakeWebServer = { register: () => () => {}, tapIndex: () => () => {} }
mod.apply({
  effect: (fn) => fn(),
  inject: (_deps, cb) => cb({ connection: fakeConnection }),
  get: () => undefined,
  webServer: fakeWebServer,
})

const handler = routes['GET,POST /api/gaea-board-assignments']
check('路由登记：GET + POST /api/gaea-board-assignments', typeof handler === 'function', Object.keys(routes).join(' | '))
const call = async (method, body) => {
  const request = { method, url: 'http://gaea.local/api/gaea-board-assignments', text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) }
  const response = await handler(request)
  return { status: response.status, data: await response.json() }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

if (handler) {
  let r = await call('GET')
  check('空家：空表 + ok，不落文件', r.status === 200 && r.data.ok === true && same(r.data.assignments, {}) && same(r.data.settled, {}) && r.data.updatedAt === 0 && !existsSync(file), JSON.stringify(r.data))

  r = await call('POST', { assign: { wsA: ['造价'] }, settle: ['wsA'] })
  check('assign 按键写入 + settle 记已定，回整表', r.status === 200 && same(r.data.assignments, { wsA: ['造价'] }) && same(r.data.settled, { wsA: true }) && r.data.updatedAt > 0, JSON.stringify(r.data))
  check('落盘 tmp+rename：version 2 的 JSON、目录里不留临时文件', existsSync(file) && JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8')).version === 2
    && same(readdirSync(dir).filter((name) => name !== 'board-assignments.json'), []), readdirSync(dir).join(','))

  r = await call('POST', { assign: { wsA: [] } })
  check('空表 = 移出所有板块（删键），settled 不动', same(r.data.assignments, {}) && same(r.data.settled, { wsA: true }), JSON.stringify(r.data))

  await call('POST', { assign: { wsB: ['编程'] } })
  r = await call('POST', { import: { assignments: { wsB: ['方案'], wsC: ['方案'] }, settled: { wsC: true, wsB: true } } })
  check('import：宿主有值的键不盖、为空的键才采纳，settled 取并', same(r.data.assignments, { wsB: ['编程'], wsC: ['方案'] }) && same(Object.keys(r.data.settled).sort(), ['wsA', 'wsB', 'wsC']), JSON.stringify(r.data))

  r = await call('POST', { assign: { wsD: '文学', wsE: ['文学', '文学', ' 造价 '] } })
  check('旧形态归一：单个字符串认成一项、重复去重、首尾空白剪掉', same(r.data.assignments.wsD, ['文学']) && same(r.data.assignments.wsE, ['文学', '造价']), JSON.stringify(r.data.assignments))

  const before = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8'))
  r = await call('POST', { assign: { 'bad id!': ['造价'] } })
  check('越界：工作区 id 不合法 → 400，整单不写', r.status === 400 && r.data.ok === false && typeof r.data.error === 'string' && same(JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8')), before), JSON.stringify(r.data))
  r = await call('POST', { settle: 'wsA' })
  check('越界：settle 不是数组 → 400', r.status === 400 && r.data.ok === false, JSON.stringify(r.data))
  r = await call('POST', { assign: [] })
  check('越界：assign 不是对象 → 400', r.status === 400, JSON.stringify(r.data))
  r = await call('POST', '{not json')
  check('越界：请求体不是 JSON → 400', r.status === 400, JSON.stringify(r.data))
  r = await call('DELETE')
  check('只支持 GET / POST：DELETE → 405', r.status === 405, JSON.stringify(r.data))

  const [r1, r2] = await Promise.all([call('POST', { assign: { wsX: ['造价'] } }), call('POST', { assign: { wsY: ['方案'] }, settle: ['wsY'] })])
  r = await call('GET')
  check('两端同时改不同的键：互不覆盖（串行段里读-改-写，各自回写后那一刻的整表）', same(r1.data.assignments.wsX, ['造价']) && same(r2.data.assignments.wsX, ['造价'])
    && same(r2.data.assignments.wsY, ['方案']) && same(r.data.assignments.wsX, ['造价']) && same(r.data.assignments.wsY, ['方案']) && r.data.settled.wsY === true, JSON.stringify([r1.data.assignments, r2.data.assignments]))

  writeFileSync(file, '{corrupt!!')
  r = await call('GET')
  check('坏文件：挪到 .corrupt-* 留档，从空表重来（不 500）', r.status === 200 && r.data.ok === true && same(r.data.assignments, {}) && readdirSync(dir).some((name) => name.startsWith('board-assignments.json.corrupt-')), readdirSync(dir).join(','))

  const savedHome = process.env.DSH_HOME
  delete process.env.DSH_HOME
  r = await call('GET')
  const r2b = await call('POST', { assign: { wsZ: ['造价'] } })
  process.env.DSH_HOME = savedHome
  check('缺 DSH_HOME：GET / POST 如实 503', r.status === 503 && r2b.status === 503, `${r.status} ${r2b.status}`)
}

rmSync(home, { recursive: true, force: true })
console.log(`board-assignments host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
