// runtime.test.mjs — 绘梦生成运行时（lib/runtime.js）临时目录回归：OpenAI 兼容链出图落库、
// onImage 钩子、单作业位互斥、失败收场、取消、comfyui 档校验。
// 用法：node runtime.test.mjs <plugins/gaea-dream/lib 目录>
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, readdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const home = mkdtempSync(join(tmpdir(), 'gaea-dream-rt-'))
process.env.DSH_HOME = home
const mc = join(home, 'storages', 'gaea-modelcenter')
mkdirSync(mc, { recursive: true })

// 1x1 PNG
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

let mode = 'ok' // ok | slow | fail
let calls = 0
const server = createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    calls += 1
    if (mode === 'fail') { res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: 'boom' } })); return }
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

// 安全网：只放行假引擎源，其余一律拒——绑定解析有「首个可用引擎」兜底，夹具写漏
// 配置就会落到本机真实引擎上真出图（2026-12-13 踩过）。
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : (input && input.url) || ''
  if (!url.startsWith(base)) return Promise.reject(new Error(`测试安全网：拒绝访问假引擎之外的地址 ${url.slice(0, 60)}`))
  return realFetch(input, init)
}

writeFileSync(join(mc, 'config.json'), JSON.stringify({ capabilities: { image: { engine: 'fake', model: 'm1' } } }))
writeFileSync(join(mc, 'engines.json'), JSON.stringify({ order: ['fake', 'comfyui'], engines: {
  fake: { baseUrl: base, type: 'herdsman', enabled: true, models: [{ id: 'm1', kind: 'image', name: 'M1' }] },
  comfyui: { baseUrl: 'http://127.0.0.1:1', type: 'comfyui', enabled: true, models: [{ id: 'z-image-turbo', kind: 'image' }] },
} }))

const rt = await import(pathToFileURL(join(lib, 'runtime.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

try {
  console.log('runGeneration：OpenAI 兼容链')
  const seen = []
  let progress = 0
  const out = await rt.runGeneration({}, { prompt: '  一只猫 ', count: 2, size: '1024x1024' }, {
    onImage: (buffer, meta) => seen.push({ bytes: buffer.length, meta }),
    onProgress: () => { progress += 1 },
  })
  check('回 2 个条目', out.assets.length === 2, String(out.assets.length))
  check('binding 随回执', out.binding.engine === 'fake' && out.binding.model === 'm1')
  check('onImage 每张调一次、带字节', seen.length === 2 && seen.every((x) => x.bytes === png.length), JSON.stringify(seen.map((x) => x.bytes)))
  check('onImage 的 meta 带引擎/模型/提示词/画幅', seen[0].meta.engine === 'fake' && seen[0].meta.model === 'm1' && seen[0].meta.prompt === '一只猫' && seen[0].meta.size === '1024x1024' && seen[0].meta.mode === 'txt2img', JSON.stringify(seen[0].meta))
  check('图库索引已落 2 条', JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'gallery.json'), 'utf8')).items.length === 2)
  check('条目 params 仍只存复用面（不多带 engine/prompt）', JSON.stringify(Object.keys(out.assets[0].params).sort()) === JSON.stringify(['mode', 'size']), JSON.stringify(out.assets[0].params))
  check('条目 size 落真实宽高', out.assets[0].size === '1x1', out.assets[0].size)
  check('作业态：完成、100%、不占用', rt.jobView().status === '完成' && rt.jobView().percent === 100 && rt.jobView().active === false, JSON.stringify(rt.jobView()))
  check('OpenAI 链不产进度回调（progress 仅 comfyui 用）', progress === 0, String(progress))
  check('引擎收到 n=2 一次请求', calls === 1, String(calls))

  console.log('单作业位互斥')
  mode = 'slow'
  const first = rt.runGeneration({}, { prompt: 'slow one' })
  await new Promise((r) => setTimeout(r, 50))
  let rejected = ''
  try { await rt.runGeneration({}, { prompt: 'second' }) } catch (e) { rejected = e.message }
  check('作业进行中第二单被拒', /已有生成任务在进行中/.test(rejected), rejected)
  check('进行中作业态 active', rt.jobView().active === true)
  await first
  check('第一单完成后作业位释放', rt.jobView().active === false && rt.jobView().status === '完成', JSON.stringify(rt.jobView()))

  console.log('单作业位互斥：检查与占位之间没有 await 窗口')
  // 两个调用在同一 tick 发出：旧实现在「查 job.active」与「begin() 置位」之间还隔着
  // await resolveBinding / resolveCredential，两单都会通过检查、双双开单。
  const pair = await Promise.allSettled([
    rt.runGeneration({}, { prompt: 'race a' }),
    rt.runGeneration({}, { prompt: 'race b' }),
  ])
  const rejectedRace = pair.filter((r) => r.status === 'rejected' && /已有生成任务在进行中/.test(String(r.reason && r.reason.message))).length
  check('同一 tick 发两单：恰有一单被拒、一单完成', rejectedRace === 1 && pair.filter((r) => r.status === 'fulfilled').length === 1,
    JSON.stringify(pair.map((r) => r.status + (r.reason ? ':' + r.reason.message : ''))))
  check('预检抛错同样释放作业位（下一单能开）', rt.jobView().active === false && await rt.runGeneration({}, { prompt: 'after race' }).then(() => true, () => false))

  console.log('失败收场')
  mode = 'fail'
  let err = ''
  try { await rt.runGeneration({}, { prompt: 'will fail' }) } catch (e) { err = e.message }
  check('引擎报错原样抛出', /boom/.test(err), err)
  check('失败后作业态：失败、带原因、释放', rt.jobView().status === '失败' && /boom/.test(rt.jobView().error) && rt.jobView().active === false, JSON.stringify(rt.jobView()))

  console.log('取消与参数校验')
  const ctl = new AbortController()
  ctl.abort()
  let cancelled = ''
  try { await rt.runGeneration({}, { prompt: 'x' }, { signal: ctl.signal }) } catch (e) { cancelled = e.message }
  check('已取消的 signal：开跑前即拒', cancelled.length > 0, cancelled)
  check('取消后作业位释放', rt.jobView().active === false)
  mode = 'ok'
  const before = calls
  let empty = ''
  try { await rt.runGeneration({}, { prompt: '   ' }) } catch (e) { empty = e.message }
  check('空提示词被拒且不发请求', /提示词不能为空/.test(empty) && calls === before, empty + ' calls=' + (calls - before))
  let badSize = ''
  try { await rt.runGeneration({}, { prompt: 'x', size: 'abc' }) } catch (e) { badSize = e.message }
  check('画幅非法：发请求前即拒', /画幅参数无效/.test(badSize) && calls === before, badSize)

  console.log('comfyui 档校验')
  writeFileSync(join(mc, 'config.json'), JSON.stringify({ capabilities: { image: { engine: 'comfyui', model: 'nope' } } }))
  let unknownProfile = ''
  try { await rt.runGeneration({}, { prompt: 'x' }) } catch (e) { unknownProfile = e.message }
  check('未知 ComfyUI 工作流档被拒', /未知 ComfyUI 工作流档/.test(unknownProfile), unknownProfile)
  check('拒绝时不开作业位', rt.jobView().active === false)
  let noRef = ''
  writeFileSync(join(mc, 'config.json'), JSON.stringify({ capabilities: { image: { engine: 'comfyui', model: 'z-image-turbo' } } }))
  try { await rt.runGeneration({}, { prompt: 'x', mode: 'img2img' }) } catch (e) { noRef = e.message }
  check('图生图缺参考图被拒（不开作业位）', /图生图需要参考图/.test(noRef) && rt.jobView().active === false, noRef)

  // 实际 tmp 名带 pid（gallery.json.<pid>.tmp）：按后缀扫目录，别写死文件名（旧断言查的是
  // 字面名 gallery.json.tmp，恒为真）
  const leftovers = readdirSync(join(home, 'storages', 'gaea-dream')).filter((f) => f.endsWith('.tmp'))
  check('无残留 tmp', leftovers.length === 0, leftovers.join(','))
} finally {
  globalThis.fetch = realFetch
  mode = 'ok'
  server.closeAllConnections?.()
  await new Promise((r) => server.close(r)) // 先等端口释放再退出（Node 25/Windows 上边关边 exit 会撞 libuv 断言）
  rmSync(home, { recursive: true, force: true })
}
console.log(`\n${pass} passed, ${fail} failed`)

if (fail) process.exitCode = 1
