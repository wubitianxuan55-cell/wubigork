// feedback.test.mjs — gaea-desktop 宿主半边的临时家回归（lib 自 2026-12-13 归属它；反馈
// 部分从原 gaea-feedback 原样带入）。三块：
//   反馈：提交落盘（字段齐全）、列表新→旧、撤回物理移除、多选导出 md（无会话落数据家 /
//         带会话落工作区 .gaea/exports、ids 过滤、未知 id 跳过）、越界拒绝（非法 type /
//         空文本 / 超长 / 缺 id / 未知 id / 空 ids）、缺 DSH_HOME 如实 503、空家撤回 404、
//         工作区服务缺席时导出回落数据家（不 500）。
//   品牌：页面头与清单里写出去的图标地址必须是注册得出的路由，且该路由真出图。
//         （2026-12-14 合并审计：此前写 './gaea-icon-256.png'、路由是
//         '/gaea-desktop/icon-256.png'，三处图标全 404，而「路由注册到了」的断言照样绿——
//         光看注册面不够，要把写出去的地址拿去路由表里对、再真调一遍 handler。）
//   壳更新清单（手机壳阶段 5c）：/gaea-mobile/ 下的匿名面只此一条（版本清单），
//         HAP 下载路由已撤——壳装不了下载到的包，留着只是白开一条匿名口。
//  （开机素材防再冲的测试 2026-12-19 随宿主半边的死代码一并摘除：它保护的
//    dsh-boot-video 已由 dsh-boot-suite@2.16.19 取代、check-patch-yaml 禁其回潮。）
// 服务全是假的，全程不联网。
// 用法：node feedback.test.mjs <plugins/gaea-desktop/lib 目录>
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'

const lib = process.argv[2]
// 安全网：本回归里任何联网都是缺陷（宿主半边的路由只碰本地文件）。
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))
const home = mkdtempSync(join(tmpdir(), 'gaea-feedback-home-'))
const wsDir = mkdtempSync(join(tmpdir(), 'gaea-feedback-ws-'))
const extraHomes = []
const cleanup = () => { for (const d of [home, wsDir, ...extraHomes]) rmSync(d, { recursive: true, force: true }) }
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()
process.env.DSH_HOME = home

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const file = join(home, 'storages', 'gaea-feedback', 'feedback.jsonl')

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
const makeCtx = (scope = { roots: [{ host: { kind: 'local' }, rootDir: wsDir }] }) => {
  const disposers = []
  const ctx = {
    effect: (fn, label) => { const dispose = fn(); if (typeof dispose === 'function') disposers.push({ label, dispose }); return dispose },
    inject: (_deps, cb) => cb({ connection: fakeConnection }),
    get: (name) => (name === 'workspaceFiles' ? ctx.workspaceFiles : undefined),
    webServer: fakeWebServer,
    // DSH 0.4.0 的 scopeOf 形状是 roots 列表（本机 host = { kind: 'local' }）；夹具默认按它给
    workspaceFiles: { scopeOf: async () => scope },
  }
  return { ctx, dispose: (label) => disposers.filter((d) => !label || d.label === label).forEach((d) => d.dispose()) }
}
mod.apply(makeCtx().ctx)
check('品牌三路由同包注册（manifest/icon/tapIndex）', webRoutes.includes('/manifest.webmanifest') && webRoutes.includes('/gaea-desktop/icon-256.png') && taps.length === 1, webRoutes.join(' | '))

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
  // 逐个图标对（阶段 5a 起清单有三档 192/256/512；旧断言只钉 icons[0]，加档后成了假红）
  const manifestIconPaths = manifestDoc.icons.map((icon) => new URL(icon.src, 'http://gaea.local/manifest.webmanifest').pathname)
  check('清单图标地址解析后也是注册得出的路由', manifest.status === 200 && manifestIconPaths.length > 0 && manifestIconPaths.every((p) => webRoutes.includes(p)), manifestIconPaths.join(' '))
  check('清单：Gaea 名字 + standalone', manifestDoc.name === 'Gaea' && manifestDoc.display === 'standalone', JSON.stringify(manifestDoc))
}

// ── 手机不播开机动画：门脚本必须在 <head> 最前，且把上游首屏兜底脚本会读的两个键都
//    预写成「已播」——session 模式读 sessionStorage 的 :shown，daily 模式才读 localStorage
//    的 :day（2026-12-19 鸿蒙壳真机钉死：只写日标记时，宿主现行 session 模式下门形同虚设，
//    12.5MB 视频每次冷开照拉）。判定规则不自己转述：取已装 dsh-boot-suite 的原文，与门
//    脚本放进同一个假 window 真跑——手机 UA 两种模式都必须「不播」，桌面 UA 两种都「照播」。
{
  const tapOut = taps[0]('<!doctype html><html><head><title>t</title></head><body></body></html>')
  const first = /<head(?:\s[^>]*)?><script>([\s\S]*?)<\/script>/i.exec(tapOut)
  check('开机动画门：<head> 开标签后第一个脚本', first !== null && /dsh-startup-screen/.test(first[1]), tapOut.slice(0, 200))
  // 短 head 是「</head> 先找后插门」的照妖镜：下标陈旧时品牌链接会拼进门脚本的正则里
  check('页面头收尾：品牌三条紧贴 </head>（门脚本插完再定位）', /<link rel="manifest"[^>]*><link rel="apple-touch-icon"[^>]*><link rel="icon"[^>]*><\/head>/i.test(tapOut), tapOut)
  const guard = first ? first[1] : '0'
  const bootSuiteHost = join(lib, '..', '..', '..', 'home', 'profiles', 'web', 'node_modules', 'dsh-boot-suite', 'lib', 'host-startup.js')
  if (!existsSync(bootSuiteHost)) {
    console.log('  skip  开机动画门行为：本机没有已装的 dsh-boot-suite（', bootSuiteHost, '），规则对不上无法核对')
  } else {
    const bootSrc = readFileSync(bootSuiteHost, 'utf8')
    // 只取两条判定语句（到第二条 off=true; 为止，语句完整可执行）；「off 即置 SKIP」另钉一句
    const rule = /var c=window\.__DSH_STARTUP__\|\|\{\};[\s\S]*?===new Date\(\)\.toISOString\(\)\.slice\(0,10\)\)off=true;/.exec(bootSrc)
    check('已装 dsh-boot-suite 的首屏判定规则取得（形状变了先核对上游再改这里）', rule !== null && bootSrc.includes('if(off){window.__DSH_STARTUP_SKIP__=true;'), `${bootSrc.length} 字节`)
    if (rule !== null) {
      const decide = (ua, mode) => {
        const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)) } } }
        const sandbox = { navigator: { userAgent: ua }, localStorage: store(), sessionStorage: store(), document: { getElementById: () => null }, window: { __DSH_STARTUP__: { enabled: true, mode } } }
        sandbox.window.localStorage = sandbox.localStorage
        sandbox.window.sessionStorage = sandbox.sessionStorage
        try {
          runInNewContext(`${guard}\n${rule[0]}`, sandbox)
        } catch (err) {
          return `门脚本或上游规则执行抛错：${err.message}`
        }
        return sandbox.off === true
      }
      const phone = 'Mozilla/5.0 (Phone; OpenHarmony 7.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36  ArkWeb/7.0.0.111 Mobile GaeaShell/1.0'
      const desk = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36'
      const phoneS = decide(phone, 'session'), phoneD = decide(phone, 'daily')
      check('手机 UA：session 与 daily 两种模式都不播', phoneS === true && phoneD === true, `${phoneS} | ${phoneD}`)
      const deskS = decide(desk, 'session'), deskD = decide(desk, 'daily')
      check('桌面 UA：两种模式都照播（门不碰桌面）', deskS === false && deskD === false, `${deskS} | ${deskD}`)
    }
  }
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
// scopeOf 的两种形状都认（2026-12-28 升 0.4.0-rc.1）：0.4.0 是 roots 列表（默认夹具走的就是它，
// 上一条断言已覆盖）；rc.4 及以前是单个 workspaceRoot——回退旧基座时拿到的仍是旧形状，落点不能变
{
  mod.apply(makeCtx({ workspaceRoot: wsDir }).ctx)
  res = await doc(call('POST', '/export', { ids: [after.body.items[1].id], sessionId: 's1' }))
  check('导出（带会话·旧形状 workspaceRoot）：仍落工作区 .gaea/exports', res.status === 200 && res.body.ok && String(res.body.path).includes(join(wsDir, '.gaea', 'exports')), JSON.stringify(res.body))
}
// roots 里没有本机绑定（会话在远程执行主机上）：认不出本机根就回落数据家 exports，不乱落盘
{
  mod.apply(makeCtx({ roots: [{ host: { kind: 'exec-host', id: 'build' }, rootDir: '/srv/build' }] }).ctx)
  res = await doc(call('POST', '/export', { ids: [after.body.items[0].id], sessionId: 's1' }))
  check('导出（带会话·无本机绑定）：回落数据家 exports（200，不 500）', res.status === 200 && res.body.ok === true && String(res.body.path).includes(join(home, 'storages', 'gaea-feedback', 'exports')), JSON.stringify(res.body))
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
  res = await doc(call('POST', '/export', { ids: twoIds, sessionId: 's1' }))
  check('工作区服务缺席：带会话导出回落数据家（200，不 500）', res.status === 200 && res.body.ok === true && String(res.body.path).includes(join(home, 'storages', 'gaea-feedback', 'exports')), JSON.stringify(res.body))
}

// ── 壳更新面：/gaea-mobile/ 下五条路由各就各位，读 home\mobile\shell\ 下的文件 ──
// index.js 是单文件模块、路径全由 import.meta.url 推出：拷进临时树再 import，相对路径
// 就落在测试自己的假家里——不读本机 home\mobile\shell（git-ignored，干净树里没有）。
// 两个壳两种口径（2026-12-21 真机实证）：鸿蒙壳走「指定设备发布」，清单与安装包由应用
// 市场的安装器来取——它不带 cookie，两条都必须匿名（包绑了设备 UDID，公开可下不等于可装）；
// 安卓壳自己下载，下载时带着 WebView 的 cookie，安装包那条要配对。
{
  const tree = mkdtempSync(join(tmpdir(), 'gaea-shell-tree-'))
  extraHomes.push(tree)
  const libCopy = join(tree, 'plugins', 'gaea-desktop', 'lib')
  mkdirSync(libCopy, { recursive: true })
  copyFileSync(join(lib, 'index.js'), join(libCopy, 'index.js'))
  const shellMod = await import(pathToFileURL(join(libCopy, 'index.js')).href)
  const shellDefs = []
  shellMod.apply({
    effect: (fn) => fn(),
    inject: (_deps, cb) => cb({ connection: { fetch: { register: () => {} } } }),
    get: () => undefined,
    webServer: { register: (def) => { shellDefs.push(def) }, tapIndex: () => () => {} },
  })
  const mobile = shellDefs.filter((d) => d.path.startsWith('/gaea-mobile/'))
  const versionDef = mobile.find((d) => d.path === '/gaea-mobile/shell-version.json')
  const manifestDef = mobile.find((d) => d.path === '/gaea-mobile/harmony/manifest.json5')
  const harmonyDef = mobile.find((d) => d.path === '/gaea-mobile/harmony')
  const androidPkgDef = mobile.find((d) => d.path === '/gaea-mobile/android')
  const roster = mobile.map((d) => `${d.kind} ${d.auth} ${d.path}`).join(' | ')
  check('壳更新面：/gaea-mobile/ 下恰五条，鉴权各就各位', mobile.length === 5
    && !!versionDef && versionDef.auth === 'anonymous'
    && !!mobile.find((d) => d.path === '/gaea-mobile/shell-android.json' && d.auth === 'anonymous')
    && !!androidPkgDef && androidPkgDef.auth === undefined
    && !!manifestDef && manifestDef.kind === 'exact' && manifestDef.auth === 'anonymous'
    && !!harmonyDef && harmonyDef.kind === 'prefix' && harmonyDef.auth === 'anonymous', roster)
  // 包路由是流式应答（createReadStream().pipe(res)），所以 res 得是个真 Writable
  const hit = async (def, method, url, headers = {}) => {
    const chunks = []
    const res = new Writable({
      write(chunk, _enc, done) { chunks.push(Buffer.from(chunk)); done() },
    })
    res.writeHead = (status, h) => { res.status = status; res.headers = h }
    // handler 的同步抛出（流建立前的分支）也要落到结果里，而不是炸掉整份冒烟
    try {
      await def.handler({ method, url, headers }, res)
    } catch (err) {
      res.error = err
    }
    // 流式应答在 handler 返回之后还在写：等流收尾（或被销毁）再收正文
    if (!res.writableFinished && !res.destroyed) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 2000)
        res.once('finish', () => { clearTimeout(timer); resolve() })
        res.once('close', () => { clearTimeout(timer); resolve() })
      })
    }
    return { status: res.status, headers: res.headers || {}, bytes: Buffer.concat(chunks), error: res.error }
  }
  const urlOf = (def) => def.path
  let shell = await hit(versionDef, 'GET', urlOf(versionDef))
  check('版本清单缺席：404，不 500', shell.status === 404, String(shell.status))
  const shellDir = join(tree, 'home', 'mobile', 'shell')
  mkdirSync(shellDir, { recursive: true })
  writeFileSync(join(shellDir, 'version.json'), '{\n  "versionCode": 1000000,\n  "versionName": "1.0.0"\n}\n')
  shell = await hit(versionDef, 'GET', urlOf(versionDef))
  const shellDoc = JSON.parse(shell.bytes.toString('utf8'))
  check('版本清单在场：200 JSON 原样带出，no-store', shell.status === 200 && /application\/json/.test(shell.headers['content-type'] || '') && shell.headers['cache-control'] === 'no-store' && shellDoc.versionCode === 1000000 && shellDoc.versionName === '1.0.0', `${shell.status} ${JSON.stringify(shell.headers)} ${shell.bytes.length} 字节`)
  shell = await hit(versionDef, 'HEAD', urlOf(versionDef))
  check('版本清单 HEAD：200 无正文', shell.status === 200 && shell.bytes.length === 0, `${shell.status} ${shell.bytes.length} 字节`)
  shell = await hit(versionDef, 'POST', urlOf(versionDef))
  check('版本清单 POST：405 并给出 allow', shell.status === 405 && /GET/.test(shell.headers.allow || ''), `${shell.status} ${shell.headers.allow}`)

  // 鸿蒙壳的发布清单与安装包（scripts\publish-mobile-shell.ps1 的产物形态）
  let out = await hit(manifestDef, 'GET', urlOf(manifestDef))
  check('发布清单缺席：404，不 500', out.status === 404, String(out.status))
  const harmonyDir = join(shellDir, 'harmony')
  mkdirSync(harmonyDir, { recursive: true })
  writeFileSync(join(harmonyDir, 'manifest.json5'), '{"app":{"bundleName":"com.gaea.shell"},"sign":"x"}')
  const hap = Buffer.alloc(5000)
  for (let i = 0; i < hap.length; i++) hap[i] = (i * 7 + 3) % 256
  writeFileSync(join(harmonyDir, 'entry-1000000.hap'), hap)
  out = await hit(manifestDef, 'GET', urlOf(manifestDef))
  let published = null
  try { published = JSON.parse(out.bytes.toString('utf8')) } catch { published = null }
  check('发布清单在场：200 JSON，no-store，原样带出', out.status === 200 && /application\/json/.test(out.headers['content-type'] || '') && out.headers['cache-control'] === 'no-store' && published !== null && published.app.bundleName === 'com.gaea.shell' && published.sign === 'x', `${out.status} ${JSON.stringify(out.headers)} ${out.bytes.length} 字节`)
  out = await hit(manifestDef, 'POST', urlOf(manifestDef))
  check('发布清单 POST：405', out.status === 405, String(out.status))
  const HAP = '/gaea-mobile/harmony/entry-1000000.hap'
  out = await hit(harmonyDef, 'HEAD', HAP)
  check('安装包 HEAD：200 给大小、accept-ranges、attachment、application/hap、无正文', out.status === 200 && out.headers['content-length'] === '5000' && out.headers['accept-ranges'] === 'bytes' && out.headers['content-type'] === 'application/hap' && out.headers['content-disposition'] === 'attachment; filename="entry-1000000.hap"' && out.headers['cache-control'] === 'no-store' && out.bytes.length === 0, `${out.status} ${JSON.stringify(out.headers)} ${out.bytes.length} 字节`)
  out = await hit(harmonyDef, 'GET', HAP, { range: 'bytes=0-999' })
  check('安装包 Range 0-999：206、content-range、正文是那一段', out.status === 206 && out.headers['content-range'] === 'bytes 0-999/5000' && out.headers['content-length'] === '1000' && out.bytes.equals(hap.subarray(0, 1000)), `${out.status} ${out.headers['content-range']} ${out.bytes.length} 字节`)
  out = await hit(harmonyDef, 'GET', HAP, { range: 'bytes=4990-' })
  check('安装包 Range 开区间到尾：206 取末 10 字节', out.status === 206 && out.headers['content-range'] === 'bytes 4990-4999/5000' && out.bytes.equals(hap.subarray(4990)), `${out.status} ${out.headers['content-range']} ${out.bytes.length} 字节`)
  out = await hit(harmonyDef, 'GET', HAP, { range: 'bytes=99999-' })
  check('安装包 Range 越界：416 带 content-range */大小', out.status === 416 && out.headers['content-range'] === 'bytes */5000' && out.bytes.length === 0, `${out.status} ${out.headers['content-range']}`)
  out = await hit(harmonyDef, 'GET', HAP)
  check('安装包整取：200 逐字节一致', out.status === 200 && out.bytes.equals(hap), `${out.status} ${out.bytes.length} 字节`)
  for (const bad of ['/gaea-mobile/harmony/entry.hap', '/gaea-mobile/harmony/sub/entry-1.hap', '/gaea-mobile/harmony/key.p12', '/gaea-mobile/harmony/../key.p12', '/gaea-mobile/harmony/entry-1.hap.exe']) {
    out = await hit(harmonyDef, 'GET', bad)
    check(`安装包负向 ${bad}：404`, out.status === 404 && out.bytes.length === 0, String(out.status))
  }
  out = await hit(harmonyDef, 'POST', HAP)
  check('安装包 POST：404', out.status === 404, String(out.status))
}

console.log(`\n${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
