// feedback.test.mjs — 反馈宿主半边的临时家回归（2026-12-13 起 lib 归属 plugins/gaea-desktop）：提交落盘（字段齐全）、
// 列表新→旧、撤回物理移除、多选导出 md（无会话落数据家 / 带会话落工作区
// .gaea/exports、ids 过滤、未知 id 跳过）、越界拒绝（非法 type / 空文本 / 超长 /
// 缺 id / 未知 id / 空 ids）、缺 DSH_HOME 如实 503。服务全是假的，全程不联网。
// 用法：node feedback.test.mjs <plugins/gaea-desktop/lib 目录>
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
// 安全网：本回归里任何联网都是缺陷（宿主半边的路由只碰本地文件）。
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))
const home = mkdtempSync(join(tmpdir(), 'gaea-feedback-home-'))
const wsDir = mkdtempSync(join(tmpdir(), 'gaea-feedback-ws-'))
const cleanup = () => { rmSync(home, { recursive: true, force: true }); rmSync(wsDir, { recursive: true, force: true }) }
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()
process.env.DSH_HOME = home

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const file = join(home, 'storages', 'gaea-feedback', 'feedback.jsonl')

const routes = {}
const fakeConnection = { fetch: { register: (route) => { routes[route.methods.join(',') + ' ' + route.path] = route.fetch } } }
// gaea-desktop 合并后 apply 还会注册品牌三路由（webServer 面）：给个记录桩，
// 并断言它们确实注册到（合并回归的一部分）。
const webRoutes = []
const fakeWebServer = {
  register: (def) => { webRoutes.push(def.path) },
  tapIndex: (fn) => { webRoutes.push('tapIndex') },
}
mod.apply({
  effect: (fn, _name) => fn(),
  inject: (_deps, cb) => cb({ connection: fakeConnection }),
  webServer: fakeWebServer,
  workspaceFiles: { scopeOf: async () => ({ workspaceRoot: wsDir }) },
})
check('品牌三路由同包注册（manifest/icon/tapIndex）', webRoutes.includes('/manifest.webmanifest') && webRoutes.includes('/gaea-desktop/icon-256.png') && webRoutes.includes('tapIndex'), webRoutes.join(' | '))

const call = (method, url, body) => routes['GET,POST,DELETE /api/gaea-feedback'](
  new Request(`http://gaea.local/api/gaea-feedback${url}`, {
    method,
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json' } } : {}),
  }),
)
const doc = async (promise) => { const res = await promise; return { status: res.status, body: await res.json() } }

// 缺路由注册直接失败
check('两条路由注册（/api/gaea-feedback 与 /export）', !!routes['GET,POST,DELETE /api/gaea-feedback'] && !!routes['POST /api/gaea-feedback/export'], Object.keys(routes).join(' | '))

// 提交：字段齐全 + 落盘
let res = await doc(call('POST', '', { type: 'suggestion', text: '  希望支持导出  ' }))
check('提交：200 且返回记录（文本已去空白）', res.status === 200 && res.body.ok && res.body.item.text === '希望支持导出', JSON.stringify(res.body))
check('提交：记录带 id/ts/type', /^fb-/.test(res.body.item.id || '') && typeof res.body.item.ts === 'number' && res.body.item.type === 'suggestion', '')
check('提交：落盘 JSONL 一行', readFileSync(file, 'utf8').trim().split('\n').length === 1, '')

// 再提交两条（一条带会话/预设），列表新→旧
await doc(call('POST', '', { type: 'bug', text: '面板偶发空白', sessionId: 's1', preset: 'wenxue' }))
await doc(call('POST', '', { type: 'other', text: '第三条' }))
res = await doc(call('GET', ''))
check('列表：三条、新→旧', res.status === 200 && res.body.total === 3 && res.body.items[0].text === '第三条' && res.body.items[2].text === '希望支持导出', JSON.stringify(res.body.items.map((x) => x.text)))
check('列表：会话与预设随记录带出', res.body.items[1].sessionId === 's1' && res.body.items[1].preset === 'wenxue', '')

// 撤回：物理移除
const victim = res.body.items[1].id
res = await doc(call('DELETE', `?id=${encodeURIComponent(victim)}`))
check('撤回：200 且回 id', res.status === 200 && res.body.ok && res.body.id === victim, JSON.stringify(res.body))
check('撤回：盘上物理移除', readFileSync(file, 'utf8').includes(victim) === false, '')
res = await doc(call('GET', ''))
check('撤回后列表剩两条', res.body.total === 2, '')

// 拒绝面
res = await doc(call('POST', '', { type: 'nope', text: 'x' }))
check('非法 type：400', res.status === 400, JSON.stringify(res.body))
res = await doc(call('POST', '', { type: 'bug', text: '   ' }))
check('空文本：400', res.status === 400, '')
res = await doc(call('POST', '', { type: 'bug', text: '长'.repeat(4001) }))
check('超长文本：400', res.status === 400, '')
res = await doc(call('POST', '', 'not json'))
check('非 JSON 体：400', res.status === 400, '')
res = await doc(call('DELETE', ''))
check('缺 id：400', res.status === 400, '')
res = await doc(call('DELETE', '?id=fb-none'))
check('未知 id：404', res.status === 404, '')
res = await doc(call('PUT', ''))
check('其它方法：405', res.status === 405, '')

// 多选导出：无会话 → 数据家 exports；带会话 → 工作区 .gaea/exports；ids 过滤
const after = await doc(call('GET', ''))
const twoIds = after.body.items.map((x) => x.id)
res = await doc(call('POST', '/export', { ids: twoIds }))
check('导出（无会话）：200 且落数据家 exports', res.status === 200 && res.body.ok && res.body.count === 2 && String(res.body.path).includes(join(home, 'storages', 'gaea-feedback', 'exports')), JSON.stringify(res.body))
{
  const files = readdirSync(join(home, 'storages', 'gaea-feedback', 'exports')).filter((f) => f.endsWith('.md'))
  const md = readFileSync(join(home, 'storages', 'gaea-feedback', 'exports', files[0]), 'utf8')
  check('导出 md：头部统计+正文+id 齐', md.startsWith('# Gaea 反馈导出') && md.includes('共 2 条') && md.includes('希望支持导出') && md.includes('## [建议]') && md.includes(`（id: ${twoIds[1]}）`), md.slice(0, 200))
}
res = await doc(call('POST', '/export', { ids: [after.body.items[0].id], sessionId: 's1' }))
check('导出（带会话）：落工作区 .gaea/exports 且 ids 过滤生效', res.status === 200 && res.body.count === 1 && String(res.body.path).includes(join(wsDir, '.gaea', 'exports')), JSON.stringify(res.body))
{
  const files = readdirSync(join(wsDir, '.gaea', 'exports')).filter((f) => f.endsWith('.md'))
  const md = readFileSync(join(wsDir, '.gaea', 'exports', files[0]), 'utf8')
  check('导出 md（会话）：只含所选那条', md.includes(after.body.items[0].text) && !md.includes(after.body.items[1].text) && !md.includes('> 会话'), md.slice(0, 200))
}
res = await doc(call('POST', '/export', { ids: ['fb-none', after.body.items[0].id] }))
check('导出：未知 id 跳过并如实回 skipped', res.status === 200 && res.body.count === 1 && res.body.skipped === 1, JSON.stringify(res.body))
res = await doc(call('POST', '/export', { ids: [] }))
check('导出：空 ids 400', res.status === 400, '')
res = await doc(call('POST', '/export', { ids: ['fb-x', 'fb-y'] }))
check('导出：全部未知 404', res.status === 404, '')
res = await doc(call('GET', '/export'))
check('导出：GET 405', res.status === 405, '')

// 缺 DSH_HOME：503 如实
delete process.env.DSH_HOME
res = await doc(call('GET', ''))
check('缺 DSH_HOME：503 并说明', res.status === 503 && /DSH_HOME/.test(res.body.error || ''), JSON.stringify(res.body))
process.env.DSH_HOME = home

console.log(`\n${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
