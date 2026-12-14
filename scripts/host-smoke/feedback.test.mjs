// feedback.test.mjs — gaea-desktop 宿主半边的临时家回归（lib 自 2026-12-13 归属它；反馈
// 部分从原 gaea-feedback 原样带入）。四块：
//   反馈：提交落盘（字段齐全）、列表新→旧、撤回物理移除、多选导出 md（无会话落数据家 /
//         带会话落工作区 .gaea/exports、ids 过滤、未知 id 跳过）、越界拒绝（非法 type /
//         空文本 / 超长 / 缺 id / 未知 id / 空 ids）、缺 DSH_HOME 如实 503、空家撤回 404、
//         工作区服务缺席时导出回落数据家（不 500）。
//   品牌：页面头与清单里写出去的图标地址必须是注册得出的路由，且该路由真出图。
//         （2026-12-14 合并审计：此前写 './gaea-icon-256.png'、路由是
//         '/gaea-desktop/icon-256.png'，三处图标全 404，而「路由注册到了」的断言照样绿——
//         光看注册面不够，要把写出去的地址拿去路由表里对、再真调一遍 handler。）
//   片头宿主面的动态激活：作用域在世才把 ctx 原样交给上游；等 import 的窗口里作用域回收了
//         就静默退场（不落「activation failed」）。
//   开机素材防再冲：重装的两种落法都还原、用户删光不复活、包没装不造目录、小文件比对看内容、
//         出岔子只告警不拖死 apply。
// 服务全是假的，全程不联网；上游片头包用临时家里的假包顶替（真包零触碰）。
// 用法：node feedback.test.mjs <plugins/gaea-desktop/lib 目录>
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
// 安全网：本回归里任何联网都是缺陷（宿主半边的路由只碰本地文件）。
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))
const home = mkdtempSync(join(tmpdir(), 'gaea-feedback-home-'))
const wsDir = mkdtempSync(join(tmpdir(), 'gaea-feedback-ws-'))
const extraHomes = []
const cleanup = () => { for (const d of [home, wsDir, ...extraHomes]) rmSync(d, { recursive: true, force: true }) }
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()
process.env.DSH_HOME = home

// 告警与报错收进数组：输出保持干净，同时当断言素材。本包自己的 console.log 同理
//（检查结果行照常输出）。
const warns = []
const errors = []
const pluginLogs = []
const rawLog = console.log
console.log = (...args) => { const line = args.map(String).join(' '); if (line.startsWith('[gaea-desktop]')) pluginLogs.push(line); else rawLog(...args) }
console.warn = (...args) => { warns.push(args.map(String).join(' ')) }
console.error = (...args) => { errors.push(args.map(String).join(' ')) }

// 假的 dsh-boot-video 宿主半边：只记「哪个 ctx 被交进来了」，不碰任何真东西。
const installFakeBootVideo = (homeDir) => {
  const pkg = join(homeDir, 'profiles', 'web', 'node_modules', 'dsh-boot-video')
  mkdirSync(join(pkg, 'lib'), { recursive: true })
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'dsh-boot-video', version: '0.0.0-fake', type: 'module' }))
  writeFileSync(join(pkg, 'lib', 'index.js'), [
    'const state = (globalThis.__gaeaFakeBootVideo ||= { applied: [] })',
    'export const name = "fake-boot-video"',
    'export function apply(ctx) { state.applied.push(ctx); ctx.on("webserver/index-inject", () => {}) }',
    '',
  ].join('\n'))
}
installFakeBootVideo(home)
const appliedCount = () => (globalThis.__gaeaFakeBootVideo ? globalThis.__gaeaFakeBootVideo.applied.length : 0)

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const file = join(home, 'storages', 'gaea-feedback', 'feedback.jsonl')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const settle = () => wait(250) // 等异步激活落地（动态 import 一个小文件用不了这么久）

const routes = {}
const fakeConnection = { fetch: { register: (route) => { routes[route.methods.join(',') + ' ' + route.path] = route.fetch } } }
// webServer 桩：把注册的路由定义与 tapIndex 改写函数都留下，后面要真调 handler。
const webDefs = []
const webRoutes = [] // 注册过的路由路径（按注册先后，可重复）
const taps = []
const fakeWebServer = {
  register: (def) => { webDefs.push(def); webRoutes.push(def.path) },
  tapIndex: (fn) => { taps.push(fn) },
}
// 冒烟台的 ctx 桩：effect 立即执行并按标签记下卸载器；inject 直接给假 connection。
const makeCtx = () => {
  const disposers = []
  const ctx = {
    effect: (fn, label) => { const dispose = fn(); if (typeof dispose === 'function') disposers.push({ label, dispose }); return dispose },
    inject: (_deps, cb) => cb({ connection: fakeConnection }),
    on: (name) => { (ctx.listeners ||= []).push(name) },
    get: (name) => (name === 'workspaceFiles' ? ctx.workspaceFiles : undefined),
    webServer: fakeWebServer,
    workspaceFiles: { scopeOf: async () => ({ workspaceRoot: wsDir }) },
  }
  return { ctx, dispose: (label) => disposers.filter((d) => !label || d.label === label).forEach((d) => d.dispose()) }
}
const bootHost = makeCtx()
mod.apply(bootHost.ctx)
check('品牌三路由同包注册（manifest/icon/tapIndex）', webRoutes.includes('/manifest.webmanifest') && webRoutes.includes('/gaea-desktop/icon-256.png') && taps.length === 1, webRoutes.join(' | '))
await settle()
const handedOver = appliedCount()
check('片头宿主面：作用域在世时把本包的 ctx 原样交给上游 apply', handedOver === 1 && globalThis.__gaeaFakeBootVideo.applied[0] === bootHost.ctx, `交出 ${handedOver} 次`)
check('片头宿主面：上游挂的 index 注入监听落在本 ctx 上', (bootHost.ctx.listeners || []).includes('webserver/index-inject'), JSON.stringify(bootHost.ctx.listeners || []))

// ── 品牌：写出去的地址要在路由表里对得上，且真出图 ──────────────────
{
  const tapOut = taps[0]('<!doctype html><html><head><link rel="icon" href="/official.png"><link rel="manifest" href="/official.webmanifest"><title>t</title></head><body></body></html>')
  const hrefOf = (rel) => { const m = new RegExp(`<link rel="${rel}"[^>]*href="([^"]+)"`).exec(tapOut); return m ? m[1] : null }
  const iconHref = hrefOf('icon')
  const touchHref = hrefOf('apple-touch-icon')
  check('页面头 icon / apple-touch-icon 指向本包注册的图标路由', iconHref === '/gaea-desktop/icon-256.png' && touchHref === iconHref && webRoutes.includes(iconHref), `${iconHref} | ${touchHref} | ${webRoutes.join(',')}`)
  check('页面头：dist 自带的同类链接被剥掉', !tapOut.includes('/official.png') && !tapOut.includes('/official.webmanifest') && tapOut.indexOf('rel="manifest"') < tapOut.indexOf('</head>'), tapOut)
  const serve = async (path, method = 'GET') => {
    const def = webDefs.find((d) => d.path === path)
    if (!def) return { status: 0, headers: {}, bytes: Buffer.alloc(0) }
    const chunks = []
    const res = { writeHead: (status, headers) => { res.status = status; res.headers = headers }, end: (chunk) => { if (chunk) chunks.push(Buffer.from(chunk)) } }
    await def.handler({ method, url: path }, res)
    return { status: res.status || 0, headers: res.headers, bytes: Buffer.concat(chunks) }
  }
  const icon = iconHref ? await serve(iconHref) : { status: 0, headers: {}, bytes: Buffer.alloc(0) }
  check('图标路由真出图：200 image/png，PNG 文件头', icon.status === 200 && /image\/png/.test(icon.headers['content-type'] || '') && icon.bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), `${icon.status} ${icon.headers['content-type']} ${icon.bytes.length} 字节`)
  const manifest = await serve('/manifest.webmanifest')
  const manifestDoc = JSON.parse(manifest.bytes.toString('utf8'))
  const manifestIconPath = new URL(manifestDoc.icons[0].src, 'http://gaea.local/manifest.webmanifest').pathname
  check('清单图标地址解析后也是注册得出的路由', manifest.status === 200 && manifestIconPath === '/gaea-desktop/icon-256.png' && webRoutes.includes(manifestIconPath), `${manifestDoc.icons[0].src} → ${manifestIconPath}`)
  check('清单：Gaea 名字 + standalone', manifestDoc.name === 'Gaea' && manifestDoc.display === 'standalone', JSON.stringify(manifestDoc))
}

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

// 空家撤回：还没有任何反馈时撤回是「没有这条」404，不是读文件失败的 500
{
  const emptyHome = mkdtempSync(join(tmpdir(), 'gaea-feedback-empty-'))
  extraHomes.push(emptyHome)
  process.env.DSH_HOME = emptyHome
  res = await doc(call('DELETE', '?id=fb-none'))
  check('空家撤回：404（不是 500）', res.status === 404 && /没有这条/.test(res.body.error || ''), JSON.stringify(res.body))
  process.env.DSH_HOME = home
}

// ── 片头宿主面：等 import 的窗口里作用域回收 → 晚到的激活静默退场 ──────
{
  const late = makeCtx()
  mod.apply(late.ctx)
  late.dispose('gaea-desktop: boot-video host')
  await settle()
  check('作用域已回收：不再把 ctx 交给上游', appliedCount() === handedOver, `交出次数 ${appliedCount()}，原 ${handedOver}`)
  check('作用域已回收：不落「activation failed」', !errors.some((line) => line.includes('activation failed')), errors.join(' | '))
}

// ── 开机素材防再冲（临时家里摆一个假包）─────────────────────────────
const mkHome = (tag, { assets = true, user, backup } = {}) => {
  const h = mkdtempSync(join(tmpdir(), `gaea-desktop-${tag}-`))
  extraHomes.push(h)
  const assetsDir = join(h, 'profiles', 'web', 'node_modules', 'dsh-boot-video', 'assets')
  const userDir = join(assetsDir, 'user')
  const backupDir = join(h, 'storages', 'gaea-boot-video', 'user-backup')
  if (assets) mkdirSync(assetsDir, { recursive: true })
  if (user) { mkdirSync(userDir, { recursive: true }); for (const [name, content] of Object.entries(user)) writeFileSync(join(userDir, name), content) }
  if (backup) { mkdirSync(backupDir, { recursive: true }); for (const [name, content] of Object.entries(backup)) writeFileSync(join(backupDir, name), content) }
  installFakeBootVideo(h)
  return { h, assetsDir, userDir, backupDir, stamp: join(backupDir, '.pkg-stamp') }
}
// 「重装」= 包目录整个换新（新建的 assets 目录身份必变），假包也重装回去
const reinstall = (box) => { rmSync(join(box.h, 'profiles', 'web', 'node_modules', 'dsh-boot-video'), { recursive: true, force: true }); mkdirSync(box.assetsDir, { recursive: true }); installFakeBootVideo(box.h) }
const activate = async (box) => {
  process.env.DSH_HOME = box.h
  const ctx = makeCtx()
  let threw = null
  try { mod.apply(ctx.ctx) } catch (error) { threw = error }
  await settle()
  return threw
}
const names = (dir) => { try { return readdirSync(dir).sort().join(',') } catch { return '（目录不存在）' } }

{
  const box = mkHome('wipe-missing', { backup: { 'a.mp4': 'AAAA', 'labels.json': '{"a":"甲"}' } })
  const threw = await activate(box)
  check('重装落法一（user 目录整个没了）：从备份整体还原', threw === null && names(box.userDir) === 'a.mp4,labels.json' && readFileSync(join(box.userDir, 'a.mp4'), 'utf8') === 'AAAA', `${threw} | ${names(box.userDir)}`)
  check('还原后记下包身份底账', existsSync(box.stamp) && readFileSync(box.stamp, 'utf8').includes(':'), '')
  check('还原留一条日志（写了几个文件）', pluginLogs.some((line) => line.includes('restored from backup') && line.includes('2 file(s)')), pluginLogs.join(' | '))
}
{
  const box = mkHome('wipe-empty', { user: {}, backup: { 'a.mp4': 'AAAA' } })
  await activate(box)
  check('没有底账时 user 空着：不还原（分不清是谁清空的）', names(box.userDir) === '', names(box.userDir))
  reinstall(box)
  mkdirSync(box.userDir, { recursive: true })
  const threw = await activate(box)
  check('重装落法二（包换了、user 还在但空着）：还原', threw === null && names(box.userDir) === 'a.mp4', `${threw} | ${names(box.userDir)}`)
}
{
  const box = mkHome('user-deletes-all', { user: { 'a.mp4': 'AAAA', 'labels.json': '{"a":"甲"}' } })
  await activate(box)
  check('日常：user 有内容 → 增量进备份', names(box.backupDir) === '.pkg-stamp,a.mp4,labels.json', names(box.backupDir))
  rmSync(join(box.userDir, 'a.mp4'))
  writeFileSync(join(box.userDir, 'labels.json'), '{}')
  const threw = await activate(box)
  check('用户在设置页删光片子：下次激活不复活', threw === null && names(box.userDir) === 'labels.json' && readFileSync(join(box.userDir, 'labels.json'), 'utf8') === '{}', `${threw} | ${names(box.userDir)}`)
  check('备份不因用户删除而清空（留作重装时的后手）', existsSync(join(box.backupDir, 'a.mp4')), '')
}
{
  const box = mkHome('not-installed', { assets: false })
  const threw = await activate(box)
  check('包没装：什么都不做，不凭空造 assets/user 目录树', threw === null && !existsSync(box.assetsDir) && !existsSync(box.backupDir), `${threw} | assets ${existsSync(box.assetsDir)} backup ${existsSync(box.backupDir)}`)
}
{
  const box = mkHome('same-size', { user: { 'labels.json': '{"a":"甲"}' } })
  await activate(box)
  writeFileSync(join(box.userDir, 'labels.json'), '{"a":"乙"}')
  await activate(box)
  check('小文件比对看内容：等长改名也同步进备份', readFileSync(join(box.backupDir, 'labels.json'), 'utf8') === '{"a":"乙"}', readFileSync(join(box.backupDir, 'labels.json'), 'utf8'))
  writeFileSync(join(box.userDir, 'b.mp4'), 'BBBB')
  await activate(box)
  check('新增的片子进备份；再激活不重复拷（大小内容都没变）', existsSync(join(box.backupDir, 'b.mp4')), names(box.backupDir))
}
{
  const box = mkHome('readonly-home')
  writeFileSync(join(box.h, 'storages'), '这是个文件，不是目录') // 备份区建不出来
  const before = webRoutes.length
  const warnsBefore = warns.length
  const threw = await activate(box)
  check('防再冲出岔子（备份区建不出来）：apply 不抛', threw === null, String(threw))
  check('防再冲出岔子：品牌路由照常注册、只告警不报错', webRoutes.slice(before).join(',') === '/gaea-desktop/icon-256.png,/manifest.webmanifest' && warns.length > warnsBefore && !errors.length, `${webRoutes.slice(before).join(',')} | warn ${warns.length - warnsBefore} | err ${errors.join(' | ')}`)
}
{
  // 还原时单个文件拷不动：备份两样，user 里用一个同名目录占住 labels.json 的位
  const box = mkHome('restore-blocked', { user: { 'a.mp4': 'AAAA', 'labels.json': '{"a":"甲"}' } })
  await activate(box)
  reinstall(box)
  mkdirSync(join(box.userDir, 'labels.json'), { recursive: true })
  const warnsBefore = warns.length
  const threw = await activate(box)
  check('还原时单个文件拷不动：跳过它、其余照常还原、apply 不抛', threw === null && existsSync(join(box.userDir, 'a.mp4')) && statSync(join(box.userDir, 'labels.json')).isDirectory() && warns.slice(warnsBefore).some((line) => line.includes('restore skipped') && line.includes('labels.json')), `${threw} | ${names(box.userDir)} | ${warns.slice(warnsBefore).join(' | ')}`)
}

check('全程没有「片头宿主面 activation failed」', !errors.some((line) => line.includes('activation failed')), errors.join(' | '))
process.env.DSH_HOME = home

// 工作区服务缺席 + 带 sessionId 导出：回落数据家 exports，不是 500
// （真 cordis ctx 上，没 inject 的服务属性一读就抛——用一样的抛错代理顶上）
{
  const absent = makeCtx()
  delete absent.ctx.workspaceFiles
  const throwing = new Proxy(absent.ctx, {
    get: (target, prop) => {
      if (prop === 'workspaceFiles') throw new Error('cannot get property "workspaceFiles" without inject')
      return Reflect.get(target, prop)
    },
  })
  mod.apply(throwing)
  await settle()
  res = await doc(call('POST', '/export', { ids: twoIds, sessionId: 's1' }))
  check('工作区服务缺席：带会话导出回落数据家（200，不 500）', res.status === 200 && res.body.ok === true && String(res.body.path).includes(join(home, 'storages', 'gaea-feedback', 'exports')), JSON.stringify(res.body))
}

console.log(`\n${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
