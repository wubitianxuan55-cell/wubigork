// sidepanel.test.mjs — gaea-sidepanel 宿主半边的临时目录回归：产出清单走查（类型分档/
// 交付区/隐藏目录/深度/条数上限）、图片字节面（围栏/上限）、系统打开与定位（路径核验
// 顺序与各档拒绝）。服务全是假的，全程不联网：全局 fetch 一律拒。
// 用法：node sidepanel.test.mjs <plugins/gaea-sidepanel/lib 目录>
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, statSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
// 安全网：本回归里任何联网都是缺陷（宿主半边的路由只碰本地文件与宿主服务）。
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))
const root = mkdtempSync(join(tmpdir(), 'gaea-sidepanel-ws-'))
const cleanup = () => rmSync(root, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

const put = (rel, data = 'x', mtimeSec = 1767300000) => {
  const abs = join(root, ...rel.split('/'))
  mkdirSync(join(abs, '..'), { recursive: true })
  writeFileSync(abs, data)
  const t = new Date(mtimeSec * 1000)
  utimesSync(abs, t, t)
  return abs
}
const PNG = Buffer.from('89504e470d0a1a0a', 'binary') // 8 字节 PNG 魔数

try {
  console.log('产出清单走查')
  const files = {
    '交付/投标报价表.xlsx': put('交付/投标报价表.xlsx', 'x', 1767300120),
    '交付/说明.txt': put('交付/说明.txt', 'x', 1767300119),
    '交付/附件.bin': put('交付/附件.bin', 'x', 1767300118),
    '成果.docx': put('成果.docx', 'x', 1767300117),
    '效果图/a.PNG': put('效果图/a.PNG', PNG, 1767300116),
    '资料.zip': put('资料.zip', 'x', 1767300115),
    'gen.png': put('.gaea/uploads/gen-1.png', 'x', 1767300114),
  }
  put('.gaea/sessions/x.png')      // .gaea 下只有 uploads 可见
  put('.hidden/x.docx')            // 隐藏目录
  put('node_modules/pkg/a.docx')   // 依赖目录
  put('__pycache__/x.pyc')         // 缓存目录
  put('src/main.js')               // 非产出类型、不在交付区
  put('深度/'.repeat(12) + 'x.docx') // 超过深度上限
  let out = await mod.collectArtifacts(root)
  const paths = out.files.map((f) => f.path)
  const pairs = out.files.map((f) => `${f.kind} ${f.path}`).sort()
  check('文档/表格/图片/压缩包按扩展名分档（大小写不敏感）', pairs.join(' | ') === [
    'archive 资料.zip', 'doc 交付/说明.txt', 'doc 成果.docx', 'image .gaea/uploads/gen-1.png', 'image 效果图/a.PNG', 'other 交付/附件.bin', 'sheet 交付/投标报价表.xlsx',
  ].join(' | '), pairs.join(' | '))
  check('交付区下任何文件都算产物，带交付区标记', out.files.some((f) => f.path === '交付/附件.bin' && f.kind === 'other' && f.zone === '交付') && out.files.filter((f) => f.path.startsWith('交付/')).every((f) => f.zone === '交付'))
  check('.gaea 只有 uploads 可见；隐藏/依赖/缓存目录与超深路径不收', !paths.some((p) => p.startsWith('.gaea/sessions') || p.startsWith('.hidden') || p.startsWith('node_modules') || p.startsWith('__pycache__') || p.split('/').length > 11), JSON.stringify(paths))
  check('非产出类型且不在交付区的文件不收', !paths.includes('src/main.js'))
  check('按修改时间倒序', paths.slice(0, 3).join() === '交付/投标报价表.xlsx,交付/说明.txt,交付/附件.bin', paths.join(' | '))
  check('没触上限', out.truncated === false && out.files.length === 7, String(out.files.length))
  check('字节与修改时间如实', out.files[0].bytes === 1 && out.files[0].mtime === 1767300120, JSON.stringify(out.files[0]))
  for (let i = 0; i < 600; i++) put(`批量/f${String(i).padStart(4, '0')}.docx`, 'x', 1767200000 + i)
  out = await mod.collectArtifacts(root)
  check('超过上限：截到 600 条并如实标 truncated（最新的在场）', out.files.length === 600 && out.truncated === true && out.files[0].path === '交付/投标报价表.xlsx' && out.files.some((f) => f.path === '批量/f0599.docx') && !out.files.some((f) => f.path === '批量/f0000.docx'), `${out.files.length} ${out.truncated} ${out.files[0].path}`)

  console.log('路由接线')
  const routes = {}
  let injected = null
  const opens = []
  const services = {
    workspaceFiles: {
      scopeOf: async (sessionId) => (sessionId === 's1' ? { sessionId, workspaceRoot: root } : undefined),
      stat: async (scope, path) => {
        const abs = resolve(scope.workspaceRoot, path)
        if (abs !== root && !abs.startsWith(root + sep)) throw new Error('workspace-file/outside')
        const info = statSync(abs) // 不存在即抛（宿主同款：调用方翻译成 404）
        return { absolutePath: abs, version: 'v1', bytes: info.size }
      },
    },
    fs: { processPathFromHostPath: (p) => p, processPath: (p) => p, resolve: async (p) => p },
    desktopFiles: { hostDesktop: () => ({ available: true }), open: async (opts) => { opens.push(opts) } },
  }
  const ctx = {
    effect: (fn) => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
    inject: (deps, cb) => { injected = deps; cb({ connection: ctx.connection, get: (name) => services[name] }) },
    connection: { fetch: { register: (spec) => { routes[`${spec.methods.join(',')} ${spec.path}`] = spec } } },
    get: (name) => services[name],
  }
  mod.apply(ctx)
  check('等 connection 就绪后登记两条路由（清单/打开 + 图片字节）', Array.isArray(injected) && injected[0] === 'connection' && Object.keys(routes).sort().join(' | ') === 'GET /api/gaea-sidepanel/artifacts/file | GET,POST /api/gaea-sidepanel/artifacts', Object.keys(routes).join(' | '))
  const list = routes['GET,POST /api/gaea-sidepanel/artifacts'].fetch
  const call = (method, url, body) => list(new Request(`http://gaea.local${url}`, { method, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) }) }))
  const doc = async (response) => ({ status: response.status, body: await response.json() })

  console.log('清单')
  let res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts?session=s1'))
  check('清单：ok、根目录、条目带宿主绝对路径', res.status === 200 && res.body.ok === true && res.body.root === resolve(root) && res.body.files.length === 600 && res.body.files[0].abs === join(resolve(root), '交付', '投标报价表.xlsx'), JSON.stringify(res.body).slice(0, 200))
  check('清单：回包不缓存', (await call('GET', '/api/gaea-sidepanel/artifacts?session=s1')).headers.get('cache-control') === 'no-store')
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts'))
  check('缺 session → 400', res.status === 400 && res.body.ok === false, JSON.stringify(res))
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts?session=nope'))
  check('会话不存在 → 404', res.status === 404, JSON.stringify(res))

  console.log('图片字节')
  const serve = routes['GET /api/gaea-sidepanel/artifacts/file'].fetch
  const image = (query) => serve(new Request(`http://gaea.local/api/gaea-sidepanel/artifacts/file?${query}`))
  let response = await image('session=s1&path=' + encodeURIComponent('效果图/a.PNG'))
  check('图片：回原字节 + MIME + 不长缓存 + nosniff', response.status === 200 && Buffer.from(await response.arrayBuffer()).equals(PNG) && response.headers.get('content-type') === 'image/png' && response.headers.get('cache-control') === 'private, no-cache' && response.headers.get('x-content-type-options') === 'nosniff', `${response.status} ${response.headers.get('content-type')}`)
  put('效果图/a.PNG', 'y')
  response = await image('session=s1&path=' + encodeURIComponent('效果图/a.PNG'))
  check('图片内容换了：字节跟着换（不留长缓存）', response.status === 200 && Buffer.from(await response.arrayBuffer()).toString() === 'y')
  response = await image('session=s1&path=' + encodeURIComponent('成果.docx'))
  check('非图片不给字节（415）', response.status === 415)
  response = await image('session=s1&path=' + encodeURIComponent('../outside.png'))
  check('越出工作区不给（404）', response.status === 404)
  response = await image('session=s1&path=' + encodeURIComponent('没有这张.png'))
  check('不存在（404）', response.status === 404)
  response = await image('session=nope&path=a.png')
  check('会话不存在（404）', response.status === 404)
  put('巨图.png', Buffer.alloc(12 * 1024 * 1024 + 2))
  response = await image('session=s1&path=' + encodeURIComponent('巨图.png'))
  check('超过 12MB 不给（413）', response.status === 413, String(response.status))

  console.log('系统打开 / 定位')
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '交付/投标报价表.xlsx' }))
  check('打开：核过路径后交宿主桌面（默认动作不带 action）', res.status === 200 && res.body.ok === true && res.body.action === 'open' && opens.length === 1 && opens[0].path === files['交付/投标报价表.xlsx'] && !('action' in opens[0]), JSON.stringify({ res, opens }))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '交付/投标报价表.xlsx', action: 'reveal' }))
  check('定位：action=reveal 透传', res.status === 200 && opens.length === 2 && opens[1].action === 'reveal', JSON.stringify(opens))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', '{bad json'))
  check('请求体不是 JSON → 400', res.status === 400)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '../../etc/passwd' }))
  check('越出工作区的路径：到不了桌面（404，不开）', res.status === 404 && opens.length === 2, JSON.stringify(res))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '没有这个.docx' }))
  check('文件不存在：404，不开', res.status === 404 && opens.length === 2)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 'nope', path: '成果.docx' }))
  check('会话不存在：404', res.status === 404)
  services.desktopFiles.hostDesktop = () => ({ available: false })
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '成果.docx' }))
  check('宿主桌面不可用（远程/无桌面）：409 并说明原因，不开', res.status === 409 && /宿主桌面不可用/.test(res.body.error) && opens.length === 2, JSON.stringify(res))
  services.desktopFiles.hostDesktop = () => ({ available: true })
  services.fs.processPathFromHostPath = () => undefined
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '成果.docx' }))
  check('宿主真实路径映射不上（沙箱/远程执行器）：422，不放行', res.status === 422 && opens.length === 2, JSON.stringify(res))
  services.fs.processPathFromHostPath = (p) => p
  services.fs.processPath = () => 'C:\\别处\\x.docx'
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '成果.docx' }))
  check('解析回来的真实路径与原路径不一致：422，不放行', res.status === 422 && opens.length === 2, JSON.stringify(res))
  services.fs.processPath = (p) => p
  services.desktopFiles.open = async () => { throw new Error('shell failed') }
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts', { session: 's1', path: '成果.docx' }))
  check('宿主打开失败：500 带原因', res.status === 500 && /shell failed/.test(res.body.error), JSON.stringify(res))
  delete services.workspaceFiles
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts?session=s1'))
  check('宿主缺 workspaceFiles 服务：503 如实说', res.status === 503, JSON.stringify(res))
} finally {
  cleanup()
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
