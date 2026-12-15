// sidepanel.test.mjs — gaea-sidepanel 宿主半边的临时目录回归：产出清单走查（类型分档/
// 交付区/隐藏目录/深度/条数上限）、图片字节面（围栏/上限）、系统打开与定位（路径核验
// 顺序与各档拒绝）、产物页四件（拉取登记版本/验收标记/打包下载/证据卡恢复守卫）。
// 服务全是假的，全程不联网：全局 fetch 一律拒。
// 用法：node sidepanel.test.mjs <plugins/gaea-sidepanel/lib 目录>
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'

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
  check('等 connection 就绪后登记七条路由（清单/图片/meta/标记/恢复/打包/zip 字节）', Array.isArray(injected) && injected[0] === 'connection' && Object.keys(routes).sort().join(' | ') === [
    'GET /api/gaea-sidepanel/artifacts/file',
    'GET /api/gaea-sidepanel/artifacts/meta',
    'GET /api/gaea-sidepanel/artifacts/zip/file',
    'GET,POST /api/gaea-sidepanel/artifacts',
    'POST /api/gaea-sidepanel/artifacts/restore',
    'POST /api/gaea-sidepanel/artifacts/status',
    'POST /api/gaea-sidepanel/artifacts/zip',
  ].join(' | '), Object.keys(routes).join(' | '))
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

  console.log('登记面：拉取即登记版本（观测账本）')
  const ledgerFile = join(root, '.gaea', 'work', 'artifacts', 'ledger.jsonl')
  const ledgerLines = () => readFileSync(ledgerFile, 'utf8').split('\n').filter((l) => l.trim()).length
  const firstList = res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts?session=s1'))
  check('清单行带内容哈希（hash8），首次拉取登记了版本流水', firstList.status === 200 && /^[0-9a-f]{8}$/.test(firstList.body.files[0].hash || '') && statSync(ledgerFile).isFile() && ledgerLines() >= 600, `hash=${firstList.body.files[0].hash} lines=${statSync(ledgerFile).isFile() ? ledgerLines() : 0}`)
  const hashBefore = firstList.body.files[0].hash
  const linesBefore = ledgerLines()
  await doc(await call('GET', '/api/gaea-sidepanel/artifacts?session=s1'))
  check('内容没变：重拉清单不追加版本（touch 也不算）', ledgerLines() === linesBefore, `${linesBefore} -> ${ledgerLines()}`)
  put('交付/投标报价表.xlsx', '第二版内容', 1767300200)
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts?session=s1'))
  const rowAfter = res.body.files.find((f) => f.path === '交付/投标报价表.xlsx')
  check('内容变了：追加一版，哈希前进（旧哈希还在流水里）', rowAfter.hash !== hashBefore && /^[0-9a-f]{8}$/.test(rowAfter.hash || '') && ledgerLines() === linesBefore + 1, `lines=${ledgerLines()} hash=${rowAfter.hash}`)
  const ledgerTail = JSON.parse(readFileSync(ledgerFile, 'utf8').split('\n').filter((l) => l.trim()).pop())
  check('流水行带路径/时间/字节/哈希/来源', ledgerTail.path === '交付/投标报价表.xlsx' && ledgerTail.at === 1767300200 && ledgerTail.bytes === 15 && ledgerTail.src === 'observe', JSON.stringify(ledgerTail))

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
  console.log('验收标记')
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/status', { session: 's1', path: '交付/投标报价表.xlsx', status: 'confirmed' }))
  check('标记验收：落 registry，版本锚=观测到的 mtime+哈希', res.status === 200 && res.body.registry['交付/投标报价表.xlsx']?.status === 'confirmed' && res.body.registry['交付/投标报价表.xlsx'].versionAt === 1767300200 && /^[0-9a-f]{8}$/.test(res.body.registry['交付/投标报价表.xlsx'].versionHash || ''), JSON.stringify(res.body.registry))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/status', { session: 's1', path: '交付/投标报价表.xlsx', status: 'redo' }))
  check('改标要求修改：同一行覆盖', res.status === 200 && res.body.registry['交付/投标报价表.xlsx']?.status === 'redo')
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts/meta?session=s1'))
  check('meta：registry/versions/journal 三段都在，versions 含该路径', res.status === 200 && res.body.registry['交付/投标报价表.xlsx']?.status === 'redo' && (res.body.versions['交付/投标报价表.xlsx'] || []).length >= 2 && Array.isArray(res.body.journal.cards), JSON.stringify(Object.keys(res.body)))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/status', { session: 's1', path: '交付/投标报价表.xlsx', status: 'open' }))
  check('重新查看：标记删除（待验收是缺省不落）', res.status === 200 && !res.body.registry['交付/投标报价表.xlsx'])
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/status', { session: 's1', path: '交付/投标报价表.xlsx', status: 'maybe' }))
  check('状态值不合规 → 400', res.status === 400)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/status', { session: 's1', path: '../../outside.docx', status: 'confirmed' }))
  check('越出工作区 → 404', res.status === 404)

  console.log('打包下载')
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/zip', { session: 's1', paths: ['交付/投标报价表.xlsx', '成果.docx'] }))
  const zipName = res.body.name || ''
  check('打包：zip 落 .gaea/exports/，条目数/字节数如实', res.status === 200 && res.body.ok === true && res.body.entries === 2 && /^gaea-会话产物-\d{8}-\d{6}\.zip$/.test(zipName) && statSync(join(root, '.gaea', 'exports', zipName)).isFile() && res.body.bytes === statSync(join(root, '.gaea', 'exports', zipName)).size, JSON.stringify(res.body))
  const zipBytes = readFileSync(join(root, '.gaea', 'exports', zipName))
  const eocdCount = zipBytes.readUInt16LE(zipBytes.length - 22 + 10)
  check('zip 结构：PK 头 + 中央目录两条 + 条目名保留相对路径', zipBytes.subarray(0, 4).toString('binary') === 'PK\x03\x04' && eocdCount === 2 && zipBytes.includes(Buffer.from('交付/投标报价表.xlsx', 'utf8')) && zipBytes.includes(Buffer.from('成果.docx', 'utf8')), `entries=${eocdCount}`)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/zip', { session: 's1', paths: ['../../x.docx'] }))
  check('穿越路径 → 400', res.status === 400)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/zip', { session: 's1', paths: ['C:\\绝对\\x.docx'] }))
  check('绝对路径 → 400', res.status === 400)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/zip', { session: 's1', paths: ['没有-a.docx', '没有-b.xlsx'] }))
  check('全部不存在 → 404 如实说', res.status === 404 && /不存在/.test(res.body.error))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/zip', { session: 's1', paths: [] }))
  check('空清单 → 400', res.status === 400)
  const serveZip = routes['GET /api/gaea-sidepanel/artifacts/zip/file'].fetch
  const zipResponse = await serveZip(new Request(`http://gaea.local/api/gaea-sidepanel/artifacts/zip/file?session=s1&name=${encodeURIComponent(zipName)}`))
  check('zip 字节：attachment + UTF-8 文件名 + application/zip', zipResponse.status === 200 && zipResponse.headers.get('content-type') === 'application/zip' && /attachment/.test(zipResponse.headers.get('content-disposition') || '') && /filename\*=UTF-8''/.test(zipResponse.headers.get('content-disposition') || ''), String(zipResponse.headers.get('content-disposition')))
  let zipRes = await serveZip(new Request('http://gaea.local/api/gaea-sidepanel/artifacts/zip/file?session=s1&name=..%2Fx.zip'))
  check('zip 名穿越 → 400', zipRes.status === 400)
  zipRes = await serveZip(new Request('http://gaea.local/api/gaea-sidepanel/artifacts/zip/file?session=s1&name=notes.txt'))
  check('zip 名形状闸（只认 gaea-*.zip）→ 400', zipRes.status === 400)

  console.log('证据卡列表与恢复（基线回滚）')
  const journalHome = mkdtempSync(join(tmpdir(), 'gaea-sidepanel-journal-'))
  process.env.DSH_HOME = journalHome
  const journalDir = join(journalHome, '.gaea', 'work', 'journal')
  const rollbackDir = join(journalHome, '.gaea', 'work', 'rollback')
  mkdirSync(journalDir, { recursive: true })
  mkdirSync(rollbackDir, { recursive: true })
  const absTarget = join(root, '交付', '投标报价表.xlsx')
  const baselineAbs = join(rollbackDir, 'xlsx-1.before.json')
  writeFileSync(baselineAbs, '旧版内容-基线A')
  const fileSha = (text) => createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex')
  put('交付/投标报价表.xlsx', '新版内容-B', 1767300300)
  const card = {
    id: 'ev-1001', at: '2026-12-15T10:00:00.000+08:00', tool: 'xlsx_apply', action: 'apply', target: absTarget,
    beforeHash: 'abcd1234', afterHash: 'efef5678', baselineFile: baselineAbs,
    before: JSON.stringify([{ op: 'set' }]), after: JSON.stringify({ path: absTarget, fileHash: fileSha('新版内容-B'), applied: 1 }),
    actor: 'session', note: '应用 1 条修订',
  }
  writeFileSync(join(journalDir, 'cost-20261215-1.jsonl'), JSON.stringify(card) + '\n')
  writeFileSync(join(journalDir, 'cost-20261215-2.jsonl'), JSON.stringify({ id: 'ev-1002', at: '2026-12-15T11:00:00.000+08:00', tool: 'office_generate', action: 'generate', target: join(root, '交付', '新报告.docx'), after: JSON.stringify({ path: join(root, '交付', '新报告.docx'), fileHash: fileSha('x') }) }) + '\n')
  writeFileSync(join(journalDir, 'cost-20261215-3.jsonl'), JSON.stringify({ id: 'ev-1003', at: '2026-12-15T12:00:00.000+08:00', tool: 'cost_library', action: 'save_quota', target: 'quota:C-1001', before: '[]', after: '[]' }) + '\n')
  writeFileSync(join(journalDir, 'cost-20261215-4.jsonl'), JSON.stringify({ id: 'ev-1004', at: '2026-12-15T13:00:00.000+08:00', tool: 'write_file', action: 'write', target: 'D:\\别的工作区\\x.docx', after: JSON.stringify({ path: 'D:\\别的工作区\\x.docx', fileHash: fileSha('x') }) }) + '\n')
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts/meta?session=s1'))
  const cards = res.body.journal.cards
  check('证据卡：只列本工作区内的文件卡（新→旧），库卡/外部卡不进', res.status === 200 && res.body.journal.available === true && cards.length === 2 && cards[0].id === 'ev-1002' && cards[1].id === 'ev-1001', JSON.stringify(cards.map((c) => [c.id, c.tool])))
  check('可恢复判定：带基线的卡 restorable；生成类无基线=如实不可恢复', cards[1].restorable === true && cards[1].fileHash === fileSha('新版内容-B') && cards[1].path === '交付/投标报价表.xlsx' && cards[0].restorable === false && /基线/.test(cards[0].failReason || ''), JSON.stringify(cards.map((c) => [c.id, c.restorable, c.failReason])))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/restore', { session: 's1', cardId: 'ev-9999' }))
  check('恢复：卡不存在 → 404', res.status === 404)
  put('交付/投标报价表.xlsx', '手工改过-C', 1767300400)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/restore', { session: 's1', cardId: 'ev-1001' }))
  check('守卫：记录之后被手工改过 → 409 拒绝覆盖', res.status === 409 && /被改过/.test(res.body.error || ''), JSON.stringify(res.body))
  put('交付/投标报价表.xlsx', '新版内容-B', 1767300400)
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/restore', { session: 's1', cardId: 'ev-1001' }))
  check('恢复：盖回基线 + 落回滚卡 + 恢复前快照已留', res.status === 200 && res.body.ok === true && res.body.rel === '交付/投标报价表.xlsx' && readFileSync(absTarget, 'utf8') === '旧版内容-基线A' && /^ev-/.test(res.body.newCardId || ''), JSON.stringify(res.body))
  const rollbackSnapshot = readdirSync(rollbackDir).find((n) => n.startsWith('panel-') && n.endsWith('.before'))
  check('恢复前快照：内容=恢复前的手工现状，可再撤销', !!rollbackSnapshot && readFileSync(join(rollbackDir, rollbackSnapshot), 'utf8') === '新版内容-B', String(rollbackSnapshot))
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts/meta?session=s1'))
  const rollbackCard = res.body.journal.cards.find((c) => c.tool === 'artifacts')
  check('回滚卡落账（panel 落款，自身可再撤销）', !!rollbackCard && rollbackCard.action === 'rollback' && rollbackCard.restorable === true && rollbackCard.actor === 'panel', JSON.stringify(rollbackCard))
  res = await doc(await call('POST', '/api/gaea-sidepanel/artifacts/restore', { session: 's1', cardId: rollbackCard.id }))
  check('撤销恢复：文件回到恢复前内容（撤销=新版本不丢历史）', res.status === 200 && readFileSync(absTarget, 'utf8') === '新版内容-B', JSON.stringify(res.body))
  delete process.env.DSH_HOME
  rmSync(journalHome, { recursive: true, force: true })
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts/meta?session=s1'))
  check('没有 DSH_HOME：登记面如实降级（卡片空、原因说明）', res.status === 200 && res.body.journal.available === false && res.body.journal.cards.length === 0 && /DSH_HOME/.test(res.body.journal.reason || ''), JSON.stringify(res.body.journal))

  delete services.workspaceFiles
  res = await doc(await call('GET', '/api/gaea-sidepanel/artifacts?session=s1'))
  check('宿主缺 workspaceFiles 服务：503 如实说', res.status === 503, JSON.stringify(res))
} finally {
  cleanup()
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
