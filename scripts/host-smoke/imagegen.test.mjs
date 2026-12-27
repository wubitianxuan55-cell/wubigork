// imagegen.test.mjs — image_gen 工具临时目录回归（2026-12-13 起 lib 归属
// plugins/gaea-dream/lib/imagegen.js）：落盘命名/回执/名称清洗/同名不覆盖/参数校验/
// 参考图引擎门/单作业位。
// 用法：node imagegen.test.mjs <plugins/gaea-dream/lib 目录>
//
// 安全网（2026-12-13 踩过）：本测试把全局 fetch 换成只放行假引擎源的闸——引擎绑定
// 解析有一路「首个可用引擎」兜底，夹具一旦写漏配置就会落到本机真实引擎上真出图。
// 任何测试都不该有碰到真实引擎的可能。
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const home = mkdtempSync(join(tmpdir(), 'gaea-imagegen-home-'))
const book = mkdtempSync(join(tmpdir(), 'gaea-imagegen-book-'))
let blocked = 0
let server = null
const cleanup = async () => {
  if (server) { server.closeAllConnections?.(); await new Promise((r) => server.close(r)); server = null }
  rmSync(home, { recursive: true, force: true })
  rmSync(book, { recursive: true, force: true })
}
setTimeout(async () => { console.error('WATCHDOG: 测试 25s 内没跑完（卡在哪一步见上方最后一条 ok/FAIL）'); await cleanup(); process.exit(3) }, 25000).unref()

process.env.DSH_HOME = home
const mc = join(home, 'storages', 'gaea-modelcenter')
mkdirSync(mc, { recursive: true })
// 2x1 PNG（宽高可嗅探）
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAFUlEQVR42mP8z8AwnGBgYGJgYIAAA0QA/8f9G9EAAAAASUVORK5CYII=', 'base64')

let mode = 'ok'
server = createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
    req.on('end', () => {
      // 'auth' 模式：模拟要 Key 的云端引擎——没带对 Authorization 就 401
      if (mode === 'auth' && req.headers.authorization !== 'Bearer test-key') {
        res.writeHead(401, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: { message: 'missing api key' } }))
        return
      }
      const send = () => {
      const n = JSON.parse(body || '{}').n || 1
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ data: Array.from({ length: n }, () => ({ b64_json: png.toString('base64') })) }))
    }
    if (mode === 'slow') setTimeout(send, 400)
    else send()
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/v1`

// 安全网：只放行假引擎源，其余一律拒（含 127.0.0.1 上的真实引擎）。
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : (input && input.url) || ''
  if (!url.startsWith(base)) { blocked += 1; return Promise.reject(new Error(`测试安全网：拒绝访问假引擎之外的地址 ${url.slice(0, 60)}`)) }
  return realFetch(input, init)
}

// setBinding 写齐两份文件（此前用 && 串两次 writeFileSync——返回 undefined，第二份从没写出去过）。
const setBinding = (engine, model) => {
  writeFileSync(join(mc, 'config.json'), JSON.stringify({ capabilities: { image: { engine, model } } }))
  writeFileSync(join(mc, 'engines.json'), JSON.stringify({ order: ['fake', 'comfyui'], engines: {
    fake: { baseUrl: base, type: 'herdsman', enabled: true, models: [{ id: 'm1', kind: 'image', name: 'M1' }] },
    comfyui: { baseUrl: 'http://127.0.0.1:1', type: 'comfyui', enabled: true, models: [{ id: 'z-image-turbo', kind: 'image' }] },
  } }))
}
setBinding('fake', 'm1')

const mod = await import(pathToFileURL(join(lib, 'imagegen.js')).href)
let tool = null
let ensureCalls = 0
mod.registerImageGenTool({ tools: { register: (def) => { tool = def } }, workingDirectory: { ensure: async () => { ensureCalls += 1; return book } } })
if (!tool) { console.log('FAIL 工具未注册'); await cleanup(); process.exit(1) }

let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const exec = (signal) => ({ agent: { session: { id: 's1' } }, signal: signal || new AbortController().signal, callId: 'c1' })
const bad = async (args, signal) => { try { await tool.execute(args, exec(signal)); return '' } catch (e) { return `${e.constructor.name}: ${e.message}` } }

try {
  console.log('出图落盘与回执')
  const out = await tool.execute({ prompt: '桔园晨雾', name: '第03章-桔园晨雾', size: '1024x1024' }, exec())
  const uploads = join(book, '.gaea', 'uploads')
  check('文件落 .gaea/uploads/ 且按 name 命名', readdirSync(uploads).join() === '第03章-桔园晨雾.png', readdirSync(uploads).join())
  check('回执路径是工作区相对、正斜杠', out.files[0].path === '.gaea/uploads/第03章-桔园晨雾.png', out.files[0].path)
  check('回执带真实像素与字节数', out.files[0].width === 2 && out.files[0].height === 1 && out.files[0].bytes === png.length, JSON.stringify(out.files[0]))
  check('回执引擎/模型/模式（走的是假引擎）', out.engine === 'fake' && out.model === 'm1' && out.mode === 'txt2img', `${out.engine}/${out.model}/${out.mode}`)
  check('文件名含第N章时回执提示自动配对', /自动配对/.test(out.note), out.note)
  check('回执无多余键（output schema additionalProperties:false）', JSON.stringify(Object.keys(out).sort()) === JSON.stringify(['engine', 'files', 'mode', 'model', 'note']), JSON.stringify(Object.keys(out).sort()))
  const text = tool.output.render({ prompt: 'x' }, out).map((b) => b.text).join('\n')
  check('渲染文本逐张给路径+像素', text.includes('- .gaea/uploads/第03章-桔园晨雾.png（2×1') && /已生成 1 张（fake \/ m1，文生图）/.test(text), text)
  check('同步落了一份进绘梦图库（临时家）', JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'gallery.json'), 'utf8')).items.length === 1)

  console.log('命名')
  const again = await tool.execute({ prompt: '再来一张', name: '第03章-桔园晨雾' }, exec())
  check('同名不覆盖，自动加序号', again.files[0].path.endsWith('/第03章-桔园晨雾-2.png') && readdirSync(uploads).length === 2, again.files[0].path)
  const dirty = await tool.execute({ prompt: 'x', name: ' ../../evil<>:"/|?*  ' }, exec())
  check('路径分隔符与非法字符被清掉（不剩分隔符、不剩穿越段）', dirty.files[0].path === '.gaea/uploads/evil.png', dirty.files[0].path)
  check('清洗后仍落在 uploads 内', readdirSync(join(book, '.gaea')).join() === 'uploads', readdirSync(join(book, '.gaea')).join())
  const reserved = await tool.execute({ prompt: 'x', name: 'CON' }, exec())
  check('Windows 保留名回默认名', /gen-\d+\.png$/.test(reserved.files[0].path), reserved.files[0].path)
  const long = await tool.execute({ prompt: 'x', name: '很'.repeat(120) }, exec())
  check('超长名截到 60 字', long.files[0].path.split('/').pop().length <= 60 + 4, String(long.files[0].path.split('/').pop().length))
  const kept = await tool.execute({ prompt: 'x', name: '第12章 夜·渡口' }, exec())
  check('正常中文名、间隔号保留', kept.files[0].path.endsWith('/第12章 夜·渡口.png'), kept.files[0].path)
  const multi = await tool.execute({ prompt: 'x', name: '封面', n: 2 }, exec())
  check('多张依次 -2', multi.files.map((f) => f.path.split('/').pop()).join() === '封面.png,封面-2.png', multi.files.map((f) => f.path).join())
  const beforeInvalid = readdirSync(uploads).length

  console.log('参数校验')
  check('空提示词 → ToolArgsError', /ToolArgsError/.test(await bad({ prompt: '   ' })), await bad({ prompt: '   ' }))
  check('n 超界 → ToolArgsError', /ToolArgsError/.test(await bad({ prompt: 'x', n: 5 })), await bad({ prompt: 'x', n: 5 }))
  check('denoise 越界 → ToolArgsError', /ToolArgsError/.test(await bad({ prompt: 'x', denoise: 2 })), await bad({ prompt: 'x', denoise: 2 }))
  check('ref_images 超 4 张 → ToolArgsError', /ToolArgsError/.test(await bad({ prompt: 'x', ref_images: ['a', 'b', 'c', 'd', 'e'] })), '')
  check('校验失败不落文件', readdirSync(uploads).length === beforeInvalid, String(readdirSync(uploads).length))

  console.log('参考图引擎门')
  const refErr = await bad({ prompt: 'x', ref_images: ['data:image/png;base64,AAAA'] })
  check('非 ComfyUI 引擎给参考图 → 如实拒绝并指路', /只有 ComfyUI 引擎支持/.test(refErr) && /去掉 ref_images/.test(refErr), refErr)
  setBinding('comfyui', 'z-image-turbo')
  const missingRef = await bad({ prompt: 'x', ref_images: ['不存在的图.png'] })
  check('参考图文件不存在 → 报错不降级', /参考图不存在/.test(missingRef), missingRef)
  const refPng = `data:image/png;base64,${png.toString('base64')}` // 真字节的图（≥64B），过得了参考图数据校验，随后被安全网拦住
  const gated = await bad({ prompt: 'x', ref_images: [refPng, refPng] })
  check('ComfyUI 引擎：参考图过得了引擎门（随后被测试安全网拦在假源之外）', !/只有 ComfyUI/.test(gated) && blocked > 0, `${gated} blocked=${blocked}`)
  check('安全网没放过任何真实地址', blocked >= 1, String(blocked))
  setBinding('fake', 'm1')

  console.log('取消与单作业位')
  const ctl = new AbortController()
  ctl.abort()
  const cancelled = await bad({ prompt: 'x' }, ctl.signal)
  check('已取消的调用在开跑前即拒', cancelled.length > 0, cancelled)
  mode = 'slow'
  const first = tool.execute({ prompt: '慢单', name: 'slow' }, exec())
  await new Promise((r) => setTimeout(r, 60))
  const second = await bad({ prompt: '第二单', name: 'second' })
  check('作业进行中第二单被拒（与绘梦面板共用作业位）', /已有生成任务在进行中/.test(second), second)
  await first
  check('慢单落盘', readdirSync(uploads).includes('slow.png'), readdirSync(uploads).join())
  check('会话工作区经 workingDirectory.ensure 解析', ensureCalls >= 10, String(ensureCalls))

  console.log('生产接线（走 gaea-dream index.js 的 apply——2026-12-14 审计补）')
  // 上面各项直接调 registerImageGenTool 塞桩，测不到 apply 里的接线：2026-12-13 并插件时
  // 工具面给 registerImageGenTool 传的是没有 get 的裸对象，取引擎 Key 的 ctx.get('credentials')
  // 永远落空——会话侧 image_gen 碰到要 Key 的云端引擎就 401（当时假引擎不要 Key，冒烟全绿）。
  const host = await import(pathToFileURL(join(lib, 'index.js')).href)
  const credAsks = []
  const fakeCredentials = { resolve: async (ref) => { credAsks.push(ref); return ref === 'GAEA_MC_KEY_FAKE' ? { value: 'test-key' } : undefined } }
  const injects = []
  const scopeCtx = {
    agents: {},
    tools: { register: (def) => { scopeCtx.tool = def } },
    workingDirectory: { ensure: async () => book },
    get: (name) => (name === 'credentials' ? fakeCredentials : undefined),
  }
  const attempt = async (t, name) => { try { await t.execute({ prompt: '带 Key 的引擎', name }, exec()); return '' } catch (e) { return `${e.constructor.name}: ${e.message}` } }
  host.apply({ effect: (fn) => fn(), inject: (deps, cb) => { injects.push(deps); cb(scopeCtx) } }, { face: 'tool' })
  check('工具面：只 inject tools/agents/workingDirectory 三项', injects.length === 1 && injects[0].join() === 'tools,agents,workingDirectory', JSON.stringify(injects))
  check('工具面：image_gen 经作用域 ctx 注册', scopeCtx.tool?.name === 'image_gen', scopeCtx.tool && scopeCtx.tool.name)
  mode = 'auth'
  credAsks.length = 0
  const wiredErr = scopeCtx.tool ? await attempt(scopeCtx.tool, 'auth-ok') : '(工具没注册)'
  check('工具面：引擎 Key 经 ctx.get(credentials) 取到，要 Key 的引擎出图成功', wiredErr === '' && readdirSync(uploads).includes('auth-ok.png'), `${wiredErr} credAsks=${credAsks.join()}`)
  check('取的是模型中心的 Key 引用（GAEA_MC_KEY_<引擎>）', credAsks.includes('GAEA_MC_KEY_FAKE'), credAsks.join())
  // 反例锁形：没有 get 的裸对象 ctx 取不到 Key（合并当时的写法）
  const bare = {}
  mod.registerImageGenTool({ tools: { register: (def) => { bare.tool = def } }, agents: {}, workingDirectory: { ensure: async () => book } })
  const bareErr = await attempt(bare.tool, 'auth-bare')
  check('反例：没有 get 的裸对象 ctx → 取不到 Key，引擎回 401', /HTTP 401/.test(bareErr) && !readdirSync(uploads).includes('auth-bare.png'), bareErr)
  mode = 'ok'
  // 根级面板面：不带 face 时不碰 tools，只挂 RPC
  injects.length = 0
  const routes = []
  host.apply({ effect: (fn) => fn(), inject: (deps, cb) => cb({ connection: { fetch: { register: (route) => routes.push(route.path) } } }) }, undefined)
  check('根级面板面（无 face）：注册 /api/gaea-dream，不 inject tools', routes.join() === '/api/gaea-dream' && !injects.some((d) => d.includes('tools')), `${routes.join()} ${JSON.stringify(injects)}`)
  check('全程只打到假引擎源', blocked === 1, String(blocked))

  console.log('引擎没启动时的失败回执（2026-12-27 文学场自测 fbmy5f63tb-0：此前只有「fetch failed」）')
  // 绑到一个刚释放的端口（没人监听、又是 fetch 允许的端口——1 这类端口被 undici
  // 以「bad port」挡在连接之前，测不到真实的 ECONNREFUSED）。
  const probe = createServer()
  await new Promise((r) => probe.listen(0, '127.0.0.1', r))
  const closedPort = probe.address().port
  await new Promise((r) => probe.close(r))
  const closedBase = `http://127.0.0.1:${closedPort}/v1`
  globalThis.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || ''
    if (url.startsWith(closedBase)) return realFetch(input, init)
    blocked += 1
    return Promise.reject(new Error(`测试安全网：拒绝访问假引擎之外的地址 ${url.slice(0, 60)}`))
  }
  writeFileSync(join(mc, 'config.json'), JSON.stringify({ capabilities: { image: { engine: 'down', model: 'm9' } } }))
  writeFileSync(join(mc, 'engines.json'), JSON.stringify({ order: ['down'], engines: {
    down: { baseUrl: closedBase, type: 'herdsman', enabled: true, models: [{ id: 'm9', kind: 'image', name: 'M9' }] },
  } }))
  const downErr = await bad({ prompt: 'x' })
  check('连接失败 → 回执说「没有在运行」', /没有在运行/.test(downErr), downErr)
  check('带绑定的引擎与模型', /「down \/ m9」/.test(downErr), downErr)
  check('带请求地址（主机:端口）与底层原因码', downErr.includes(`127.0.0.1:${closedPort}`) && /ECONNREFUSED/.test(downErr), downErr)
  check('指路模型中心（启动 / 改绑定）', /引擎管理 启动/.test(downErr) && /生图能力 改绑定/.test(downErr), downErr)
  check('不再只有一句 fetch failed', !/^Error: 生图请求失败: fetch failed$/.test(downErr), downErr)
  // 非连接类错误原样透传（不乱改话术）。
  const passthrough = mod.enrichImageGenError(new Error('生图失败（HTTP 401）: missing api key'), { engine: 'x', baseUrl: 'http://h:1/v1' })
  check('非连接类失败原样透传', passthrough.message === '生图失败（HTTP 401）: missing api key', passthrough.message)
  setBinding('fake', 'm1')
} finally {
  globalThis.fetch = realFetch
  await cleanup()
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
