// wenxue-progress.test.mjs — 文学阅读进度宿主侧存档（/gaea/wapi/progress 全链）回归。
// 此前零自动化测试（2026-12-26 审计发现 5）。覆盖：方法门（非 GET/PUT 拒）、非 JSON 拒、
// 超限（PROGRESS_BODY_MAX）拒、键名消毒/钳值/裁剪、并发串行（写者锁内读-改-写）、坏档自愈、
// 服务端合并（W1：lastPath 比记录级 openedAt 定位时间定胜负，不比 updatedAt，晚到的旧页
// 补交不夺 lastPath；旧形状无 openedAt 回退比 updatedAt）、PUT 请求体按字节累积解码
// （W3：中文路径骑在 64KB 块界上不被劈成 U+FFFD）。
// 自带临时家（DSH_HOME 指临时目录）、假 req/res 就地驱动 handler，不起真宿主、不碰真实存储。
// 用法：node wenxue-progress.test.mjs <plugins/gaea-wenxue/lib 目录>
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { EventEmitter } from 'node:events'

const lib = process.argv[2]
// 假旁车：EXE 指到不存在的路径、端口指死——progress 之外的路径放行给代理时，
// ensureFace 走「旁车未构建」短路，绝不 ping 真端口、绝不拉起真进程。
process.env.GAEA_WENXUE_SIDECAR_EXE = 'Z:/not-built/gaea-wenxue-sidecar.exe'
process.env.GAEA_WENXUE_HTTP_PORT = '1'
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

// 宿主进程级安全账：任何未处理 rejection / 未捕获异常都记下，收口时必须为 0（installFailLoud）
let unhandled = 0, uncaught = 0
process.on('unhandledRejection', (e) => { unhandled += 1; console.log('  (unhandledRejection)', String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')) })
process.on('uncaughtException', (e) => { uncaught += 1; console.log('  (uncaughtException)', String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')) })

const home = mkdtempSync(join(tmpdir(), 'gaea-wenxue-progress-home-'))
process.env.DSH_HOME = home
const cleanup = () => rmSync(home, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
let handler = null
mod.apply({ effect: (fn) => fn(), webServer: { register: (spec) => { handler = spec.handler; return () => {} } } })
check('注册 /gaea/wapi prefix 路由', typeof handler === 'function')

// ── 假 req/res：handleProgressRoute 只用 method/url/on/destroy 与 statusCode/setHeader/end ──
const fakeReq = ({ method = 'GET', url = '/' }) => {
  const req = new EventEmitter()
  req.method = method
  req.url = url
  req.headers = {}
  req.destroyed = false
  req.destroy = () => { req.destroyed = true }
  req.pipe = () => {}
  return req
}
const fakeRes = () => {
  const res = new EventEmitter()
  res.statusCode = 0
  res.headers = {}
  res.body = null
  res.finished = false
  res.setHeader = (k, v) => { res.headers[String(k).toLowerCase()] = v }
  res.end = (chunk) => { res.finished = true; res.body = chunk == null ? '' : String(chunk) }
  return res
}
// chunks 按原样分块发（W3 要精确控制块界）；destroy 后不再喂也不再发 end（真连接如此）
const request = ({ method = 'GET', url = '/', chunks = null }) => new Promise((resolve) => {
  const req = fakeReq({ method, url })
  const res = fakeRes()
  handler(req, res)
  if (chunks) {
    for (const chunk of chunks) {
      if (req.destroyed) break
      req.emit('data', Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    if (!req.destroyed) req.emit('end')
  }
  // GET/PUT 都异步落账：轮询到应答或断连为止
  const started = Date.now()
  const poll = setInterval(() => {
    if (res.finished || req.destroyed || Date.now() - started > 5000) { clearInterval(poll); resolve({ req, res }) }
  }, 5)
})
const bodyOf = (res) => JSON.parse(res.body || '{}')
const put = (book, record, chunks) => request({
  method: 'PUT',
  url: `/gaea/wapi/progress?book=${encodeURIComponent(book)}`,
  chunks: chunks || [JSON.stringify(record)],
})
const get = (book) => request({ method: 'GET', url: `/gaea/wapi/progress?book=${encodeURIComponent(book)}` })
const progressFileOf = () => join(home, 'storages', 'gaea-wenxue', 'reading-progress.json')
const storeOnDisk = () => JSON.parse(readFileSync(progressFileOf(), 'utf8'))

// ── 方法门与参数 ──
{
  const { res } = await request({ method: 'POST', url: '/gaea/wapi/progress?book=x' })
  check('非 GET/PUT 拒 405', res.statusCode === 405 && bodyOf(res).ok === false && /只认 GET\/PUT/.test(bodyOf(res).error), `${res.statusCode} ${res.body}`)
  const { res: resDel } = await request({ method: 'DELETE', url: '/gaea/wapi/progress?book=x' })
  check('DELETE 同样拒 405', resDel.statusCode === 405, String(resDel.statusCode))
  const { res: resNoBook } = await request({ url: '/gaea/wapi/progress' })
  check('缺 book 拒 400', resNoBook.statusCode === 400 && /book/.test(bodyOf(resNoBook).error), `${resNoBook.statusCode} ${resNoBook.body}`)
  const { res: resLong } = await request({ url: `/gaea/wapi/progress?book=${'长'.repeat(201)}` })
  check('book 过长拒 400', resLong.statusCode === 400, String(resLong.statusCode))
  const passThrough = handler(fakeReq({ url: '/gaea/wapi/shelf' }), fakeRes())
  check('progress 之外的路径不就地接住（交给旁车代理）', passThrough !== true, String(passThrough))
}
{
  const { res } = await get('空书')
  check('GET 没存过的书：200 + progress:null', res.statusCode === 200 && bodyOf(res).ok === true && bodyOf(res).progress === null, res.body)
}

// ── 非 JSON 与超限 ──
{
  const { res } = await request({ method: 'PUT', url: '/gaea/wapi/progress?book=坏账书', chunks: ['这不是JSON'] })
  check('body 不是 JSON 拒 400', res.statusCode === 400 && /不是 JSON/.test(bodyOf(res).error), `${res.statusCode} ${res.body}`)
}
{
  const big = 'x'.repeat(512 * 1024 + 1)
  const { req, res } = await request({ method: 'PUT', url: '/gaea/wapi/progress?book=超限书', chunks: [big] })
  check('超过 PROGRESS_BODY_MAX：掐断连接、不落盘、不回包', req.destroyed && !res.finished && !existsSync(progressFileOf()), `destroyed=${req.destroyed} finished=${res.finished}`)
}

// ── 消毒：键名、钳值、裁剪 ──
{
  const record = {
    lastPath: 'x'.repeat(600),
    junk: '不许进来',
    positions: {
      '定稿/好章.md': { top: -5, ratio: 7, updatedAt: '不是数' },
      ['长'.repeat(520)]: { top: 1, ratio: 0.5, updatedAt: 5 },
      '': { top: 1, ratio: 0.5, updatedAt: 5 },
      '定稿/不是对象.md': '字符串',
    },
  }
  const { res } = await put('消毒书', record)
  check('PUT 消毒样本 200', res.statusCode === 200 && bodyOf(res).ok === true, `${res.statusCode} ${res.body}`)
  const doc = bodyOf((await get('消毒书')).res)
  const p = doc.progress
  check('lastPath 裁到 512', p.lastPath.length === 512, String(p.lastPath.length))
  check('杂键不进账', p.junk === undefined && !('定稿/不是对象.md' in p.positions) && !('' in p.positions) && !('长'.repeat(520) in p.positions), JSON.stringify(Object.keys(p.positions)))
  check('钳值：top≥0、ratio≤1、坏 updatedAt 归 0', p.positions['定稿/好章.md'].top === 0 && p.positions['定稿/好章.md'].ratio === 1 && p.positions['定稿/好章.md'].updatedAt === 0, JSON.stringify(p.positions['定稿/好章.md']))
}

// ── openedAt 保真（W1 宿主半边：sanitize 不许丢字段）──
{
  await put('定位书', { lastPath: '定稿/第30章.md', openedAt: 1766900000000, updatedAt: 1766900000000, positions: { '定稿/第30章.md': { top: 10, ratio: 0.2, updatedAt: 1766900000000 } } })
  const doc = bodyOf((await get('定位书')).res)
  check('PUT 带 openedAt：GET 原样带回', doc.progress.openedAt === 1766900000000, JSON.stringify(doc.progress))
}

// ── 服务端合并（W1 核心场景：晚到的旧页补交不许夺 lastPath）──
{
  const T1 = 1766900000000          // 手机读到第 30 章（主动定位）的时刻
  const T2 = T1 + 60 * 1000         // 停在第一章的旧页面关页补交的时刻（更晚，但不是主动定位）
  await put('合并书', { lastPath: '定稿/第30章.md', openedAt: T1, updatedAt: T1, positions: { '定稿/第30章.md': { top: 10, ratio: 0.2, updatedAt: T1 } } })
  await put('合并书', { lastPath: '定稿/第1章.md', openedAt: T1 - 86400000, updatedAt: T2, positions: { '定稿/第1章.md': { top: 0, ratio: 0, updatedAt: T2 } } })
  const doc = bodyOf((await get('合并书')).res).progress
  check('晚到的旧页补交不夺 lastPath（比 openedAt 定位时间）', doc.lastPath === '定稿/第30章.md' && doc.openedAt === T1, JSON.stringify({ lastPath: doc.lastPath, openedAt: doc.openedAt }))
  check('位置仍逐条比 updatedAt 取新（两章都在、各取各的新）', doc.positions['定稿/第1章.md']?.updatedAt === T2 && doc.positions['定稿/第30章.md']?.updatedAt === T1, JSON.stringify(doc.positions))
  // 旧形状（无 openedAt）：回退比记录级 updatedAt
  await put('合并书', { lastPath: '定稿/第2章.md', updatedAt: T2 + 60000, positions: { '定稿/第2章.md': { top: 0, ratio: 0, updatedAt: T2 + 60000 } } })
  const doc2 = bodyOf((await get('合并书')).res).progress
  check('旧形状账没有 openedAt：回退比记录级 updatedAt', doc2.lastPath === '定稿/第2章.md' && doc2.positions['定稿/第30章.md']?.updatedAt === T1, JSON.stringify({ lastPath: doc2.lastPath, keys: Object.keys(doc2.positions) }))
}

// ── 并发串行：同书两笔并发 PUT，锁内读-改-写不许互相吞账 ──
{
  const p1 = put('并发书', { lastPath: '定稿/a.md', openedAt: 1, updatedAt: 1, positions: { '定稿/a.md': { top: 0, ratio: 0, updatedAt: 1 } } })
  const p2 = put('并发书', { lastPath: '定稿/b.md', openedAt: 2, updatedAt: 2, positions: { '定稿/b.md': { top: 0, ratio: 0, updatedAt: 2 } } })
  const results = await Promise.all([p1, p2])
  check('并发 PUT 都 200', results.every((r) => r.res.statusCode === 200), JSON.stringify(results.map((r) => r.res.statusCode)))
  const doc = bodyOf((await get('并发书')).res).progress
  check('并发两笔的位置都在（读-改-写整段进锁）', !!doc.positions['定稿/a.md'] && !!doc.positions['定稿/b.md'] && doc.lastPath === '定稿/b.md', JSON.stringify(doc))
}

// ── W3：中文路径骑在 64KB 块界上不被劈成 U+FFFD ──
{
  // 前缀凑成 65535 个 ASCII 字节，让「定」字的首字节恰好落在第 65536 字节的块界上
  const PATH = '定稿/第007章-拼酒.md'
  const head = '{"pad":"' + 'x'.repeat(65535 - 8 - 14) + '","lastPath":"'
  const rest = '","openedAt":5,"updatedAt":5,"positions":{"' + PATH + '":{"top":3,"ratio":0.4,"updatedAt":5}}}'
  const full = Buffer.from(head + PATH + rest, 'utf8')
  const boundary = Buffer.from(head, 'utf8').length + 1 // 「定」的首字节下标
  const chunks = [full.subarray(0, boundary), full.subarray(boundary)]
  check('夹具：块界恰好劈在「定」字中间', boundary === 65536 && full[boundary - 1] === 0xe5 && full[boundary] !== 0xe5, `boundary=${boundary} b0=${full[boundary - 1]} b1=${full[boundary]}`)
  const { res } = await put('块界书', null, chunks)
  check('跨块 PUT 200', res.statusCode === 200, `${res.statusCode} ${res.body}`)
  const doc = bodyOf((await get('块界书')).res).progress
  check('中文路径跨 64KB 块界无损（键与 lastPath 都不是 U+FFFD）',
    doc.lastPath === PATH && !!doc.positions[PATH] && doc.positions[PATH].top === 3 && !JSON.stringify(doc).includes('\uFFFD'),
    JSON.stringify(doc).slice(0, 200))
  check('凑长度的 pad 键被消毒掉', !('pad' in doc), JSON.stringify(Object.keys(doc)))
}

// ── DSH_HOME 未设置：PUT 500 带说明，不炸进程 ──
{
  const savedHome = process.env.DSH_HOME
  process.env.DSH_HOME = ''
  const { res } = await put('无处放书', { lastPath: 'x', updatedAt: 1, positions: {} })
  process.env.DSH_HOME = savedHome
  check('DSH_HOME 未设置：PUT 500 带说明', res.statusCode === 500 && /DSH_HOME/.test(bodyOf(res).error), `${res.statusCode} ${res.body}`)
}

// ── 落盘形态 ──
{
  const store = storeOnDisk()
  check('存档按书做键、只含落过账的书', ['消毒书', '定位书', '合并书', '并发书', '块界书'].every((k) => store[k]) && !store['超限书'] && !store['坏账书'] && !store['无处放书'] && !store['空书'], JSON.stringify(Object.keys(store)))
}

// ── 坏档自愈（读失败回空账，下次写重建整档——代价是档里其它书的账一并没了，单书内自愈）──
{
  writeFileSync(progressFileOf(), '{这不是完整JSON', 'utf8')
  const { res } = await put('自愈书', { lastPath: '定稿/第1章.md', updatedAt: 9, positions: { '定稿/第1章.md': { top: 0, ratio: 0, updatedAt: 9 } } })
  const doc = bodyOf((await get('自愈书')).res).progress
  check('坏档：PUT 自愈重建、GET 读回', res.statusCode === 200 && doc.lastPath === '定稿/第1章.md', `${res.statusCode} ${res.body}`)
  const other = bodyOf((await get('合并书')).res).progress
  check('自愈的代价如实：坏档里其它书的账没了（读不到不炸）', other === null, JSON.stringify(other))
}

cleanup()
check('全程无未处理 rejection / 未捕获异常', unhandled === 0 && uncaught === 0, `unhandled=${unhandled} uncaught=${uncaught}`)
console.log(`wenxue-progress host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
