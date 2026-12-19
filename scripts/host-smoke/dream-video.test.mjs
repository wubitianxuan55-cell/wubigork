// dream-video.test.mjs — Gaea 绘梦 xAI 视频链临时目录回归。
// 假 xAI 只监听本机：POST /v1/videos/generations → GET /v1/videos/<id> → 下载 MP4。
// 验请求体、图生视频首帧透传、异步落盘、失败收场与并发单槽。
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const home = mkdtempSync(join(tmpdir(), 'gaea-dream-video-'))
process.env.DSH_HOME = home
const mc = join(home, 'storages', 'gaea-modelcenter')
mkdirSync(mc, { recursive: true })

// 最小 MP4 容器头（足以过字节判型；不是可播放成片）。
const mp4 = Buffer.alloc(24)
mp4.writeUInt32BE(24, 0)
mp4.write('ftypisom', 4, 'ascii')
mp4.write('mp42', 12, 'ascii')

let submits = []
const polls = new Map()
let headersSeen = {}
const server = createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    if (req.method === 'POST' && req.url === '/v1/videos/generations') {
      submits.push(JSON.parse(body || '{}'))
      headersSeen.start = req.headers.authorization || ''
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ request_id: `req-${submits.length}` }))
      return
    }
    if (req.method === 'GET' && /^\/v1\/videos\/req-\d+$/.test(req.url)) {
      const n = Number(req.url.split('-').pop())
      const submitted = submits[n - 1] || {}
      const seen = (polls.get(n) || 0) + 1
      polls.set(n, seen)
      // 轮询容错夹具：flaky poll 首次查询 503、dead poll 每次查询 503
      if (/dead poll/.test(submitted.prompt || '') || (/flaky poll/.test(submitted.prompt || '') && seen === 1)) {
        res.writeHead(503, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: { message: 'transient fixture' } }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      if (/this one fails/.test(submitted.prompt || '')) {
        res.end(JSON.stringify({ status: 'failed', error: { message: 'policy fixture' } }))
      } else if (seen < 2) {
        res.end(JSON.stringify({ status: 'pending' }))
      } else {
        res.end(JSON.stringify({ status: 'done', model: 'grok-imagine-video-1.5', video: { url: `${origin}/media/out.mp4`, duration: submitted.duration || 8 } }))
      }
      return
    }
    if (req.method === 'GET' && req.url === '/media/out.mp4') {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': String(mp4.length) })
      res.end(mp4)
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: { message: 'not found' } }))
  })
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
const base = origin + '/v1'

const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : (input && input.url) || ''
  if (!url.startsWith(origin + '/')) return Promise.reject(new Error(`测试安全网：拒绝访问假 xAI 之外的地址 ${url.slice(0, 60)}`))
  return realFetch(input, init)
}

writeFileSync(join(home, 'xai-oauth.json'), JSON.stringify({ version: 1, credential: { access: 'test-video-token' } }))
writeFileSync(join(mc, 'engines.json'), JSON.stringify({
  order: ['xai'],
  engines: {
    xai: {
      type: 'xai', baseUrl: base, enabled: true, defaultModel: 'grok-imagine-video-1.5',
      models: [{ id: 'grok-imagine-video-1.5', kind: 'llm' }, { id: 'grok-imagine-video-1.5-lite', kind: 'llm' }],
    },
  },
}))

const vr = await import(pathToFileURL(join(lib, 'video-runtime.js')).href)
let pass = 0, fail = 0
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log('  ok  ', name) }
  else { fail += 1; console.log('  FAIL', name, extra) }
}

try {
  console.log('xAI 文生视频：提交、轮询、下载、落盘')
  let progress = []
  const done = await vr.runVideoGeneration({}, {
    prompt: 'Cinematic storm becoming a bright world',
    duration: 8,
    aspectRatio: '16:9',
    resolution: '1080p',
    generateAudio: false,
  }, {
    pollIntervalMs: 5,
    timeoutMs: 5000,
    onProgress: (j) => progress.push(j.status),
  })
  check('最终作业完成且释放', done.status === 'done' && done.active === false, JSON.stringify(done))
  check('按官方形状提交 grok-imagine-video-1.5', submits[0].model === 'grok-imagine-video-1.5', JSON.stringify(submits[0]))
  check('透传 8 秒 / 16:9 / 1080p / 静音', submits[0].duration === 8 && submits[0].aspect_ratio === '16:9' && submits[0].resolution === '1080p' && submits[0].generate_audio === false, JSON.stringify(submits[0]))
  check('xAI OAuth 令牌进入 Bearer 头（不回显）', headersSeen.start === 'Bearer test-video-token')
  check('轮询先 pending 再 done（至少两次查询）', progress.filter((x) => x === 'pending').length >= 1 && progress.includes('done') && polls.get(1) >= 2, JSON.stringify(progress))
  const saved = join(home, 'storages', 'gaea-dream', done.file)
  check('成片按作业 file 落到 videos 目录', done.file.startsWith('videos/video-') && done.file.endsWith('.mp4') && existsSync(saved), done.file)
  check('落盘字节与下载字节一致', existsSync(saved) && readFileSync(saved).equals(mp4))
  const index = JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'videos.json'), 'utf8'))
  check('videos.json 索引一项且带生成参数', index.items.length === 1 && index.items[0].params.duration === 8 && index.items[0].requestId === 'req-1', JSON.stringify(index.items[0]))

  console.log('xAI 图生视频：首帧 data URI 透传')
  const frame = 'data:image/png;base64,iVBORw0KGgo='
  const imageDone = await vr.runVideoGeneration({}, {
    prompt: 'Let the glass emblem breathe', image: frame, duration: 5, resolution: '720p', aspectRatio: '9:16',
  }, { pollIntervalMs: 5, timeoutMs: 5000 })
  const body = submits[1]
  check('image 字段保真为 {url:dataURI}', body.image && body.image.url === frame, JSON.stringify(body.image))
  check('图生视频不带 aspect_ratio（由首帧决定）', body.aspect_ratio === undefined, JSON.stringify(body))
  check('图生视频完成并落第二项', imageDone.status === 'done' && JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'videos.json'), 'utf8')).items.length === 2)

  console.log('输入校验与并发单槽')
  let empty = ''
  try { vr.startVideoGeneration({}, { prompt: '   ' }) } catch (e) { empty = e.message }
  check('空提示词同步拒绝', /不能为空/.test(empty), empty)
  let badDuration = ''
  try { await vr.runVideoGeneration({}, { prompt: 'x', duration: 16 }, { pollIntervalMs: 5, timeoutMs: 5000 }) } catch (e) { badDuration = e.message }
  check('16 秒超出 1..15 被拒', /1\.\.15/.test(badDuration), badDuration)
  let badAspect = ''
  try { await vr.runVideoGeneration({}, { prompt: 'x', aspectRatio: '2:1' }, { pollIntervalMs: 5, timeoutMs: 5000 }) } catch (e) { badAspect = e.message }
  check('非法画幅在提交前被拒', /画幅比无效/.test(badAspect), badAspect)
  const running = vr.startVideoGeneration({}, { prompt: 'slow concurrent' }, { pollIntervalMs: 50, timeoutMs: 5000 })
  let busy = ''
  try { vr.startVideoGeneration({}, { prompt: 'second' }) } catch (e) { busy = e.message }
  check('进行中第二单被单槽拒绝', /已有视频生成任务/.test(busy), busy)
  while (vr.videoJobView().active) await new Promise((r) => setTimeout(r, 10))
  check('第一单最终完成', vr.videoJobView().status === 'done', JSON.stringify(vr.videoJobView()))

  console.log('远端失败收场')
  // req-2 固定 failed；让它成为下一次提交编号。
  let failed = ''
  try {
    await vr.runVideoGeneration({}, { prompt: 'this one fails' }, { pollIntervalMs: 5, timeoutMs: 5000 })
  } catch (e) { failed = e.message }
  check('failed 状态带远端原因且作业释放', /视频生成失败/.test(failed) && vr.videoJobView().status === 'failed' && vr.videoJobView().active === false, failed + ' ' + JSON.stringify(vr.videoJobView()))
  check('失败不伪造索引项', JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'videos.json'), 'utf8')).items.length === 3)

  console.log('轮询抖动容错')
  // 单次查询失败不判死：xAI 侧任务仍在跑并计费，一失败就重开一单 = 重复花钱
  const flaky = await vr.runVideoGeneration({}, { prompt: 'flaky poll' }, { pollIntervalMs: 5, timeoutMs: 5000 })
  check('首次查询 503 后继续轮询并完成', flaky.status === 'done' && polls.get(5) >= 2, JSON.stringify(flaky.status) + ' polls=' + polls.get(5))
  check('抖动后照常落索引', JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'videos.json'), 'utf8')).items.length === 4)
  let dead = ''
  try { await vr.runVideoGeneration({}, { prompt: 'dead poll' }, { pollIntervalMs: 5, timeoutMs: 5000 }) } catch (e) { dead = e.message }
  check('连续失败到上限才放弃、带最后错误、作业释放', /查询视频任务失败/.test(dead) && vr.videoJobView().status === 'failed' && vr.videoJobView().active === false, dead)
  check('容错失败不伪造索引项', JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'videos.json'), 'utf8')).items.length === 4)
} finally {
  globalThis.fetch = realFetch
  server.closeAllConnections?.()
  await new Promise((resolve) => server.close(resolve))
  rmSync(home, { recursive: true, force: true })
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
