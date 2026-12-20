// speech-bridge.test.mjs — 本地语音桥（plugins/gaea-speech）回归：回环 Breeze 替身上过一遍
// Provider 契约——就绪探测与登记、PCM 重帧与流式、取消、409 重试、失败分类、服务掉线恢复、
// 模型中心地址跟随、音色清单变更换登记。
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { SpeechSynthesisError } from '@deepseek-ai/dsh-text-to-speech'

const lib = process.argv[2]
const home = mkdtempSync(join(tmpdir(), 'gaea-speech-'))
process.env.DSH_HOME = home

let voices = ['v_a', 'v_b', 'v_main']
let rate = 24000
let mode = 'ok'
let busyLeft = 0
let voicesHits = 0
const speechSeen = []
const speechHeaders = []
let speechClosedEarly = 0
let gateRelease = null
const pcm = Buffer.alloc(50003)
for (let i = 0; i < pcm.length; i++) pcm[i] = (i * 7 + 3) % 256
const TRUNCATE_AT = 25000
const json = (res, status, doc) => {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(doc))
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// 闸门替身：服务端发完首块后等放行，用来验流式、取消与推迟换登记。
const gated = () => { let release = () => {}; const promise = new Promise((r) => { release = r }); promise.release = release; return promise }
const server = createServer((req, res) => {
  res.on('error', () => {})
  res.on('close', () => { if (req.method === 'POST' && req.url === '/v1/audio/speech' && !res.writableFinished) speechClosedEarly++ })
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    if (req.method === 'GET' && req.url === '/health') return json(res, 200, { status: 'ok', sample_rate: rate })
    if (req.method === 'GET' && req.url === '/v1/voices') {
      voicesHits++
      return json(res, 200, voices.map((id) => ({ id, saved: true })))
    }
    if (req.method === 'POST' && req.url === '/v1/audio/speech') {
      speechSeen.push(JSON.parse(body))
      speechHeaders.push(req.headers['content-type'])
      if (busyLeft > 0) { busyLeft--; return json(res, 409, { error: { message: 'busy' } }) }
      const head = { 'content-type': 'audio/pcm', 'x-sample-rate': String(mode === 'rate' ? 48000 : rate) }
      if (mode === 'reject') return json(res, 400, { error: { message: 'input is required' } })
      if (mode === 'unknown-voice') return json(res, 404, { error: { message: 'unknown voice' } })
      if (mode === 'error') return json(res, 500, { error: { message: 'boom' } })
      if (mode === 'json') return json(res, 200, { error: { message: 'error under 200' } })
      if (mode === 'hang') return
      if (mode === 'truncate') {
        res.writeHead(200, head)
        res.write(pcm.subarray(0, TRUNCATE_AT))
        setTimeout(() => res.destroy(), 60)
        return
      }
      res.writeHead(200, head)
      const pieces = mode === 'gated' ? [[0, 20000], [20000, 40000], [40000, pcm.length]]
        : [[0, 1000], [1000, 6001], [6001, 13778], [13778, 30000], [30000, pcm.length]]
      ;(async () => {
        for (const [from, to] of pieces) {
          res.write(pcm.subarray(from, to))
          if (mode === 'gated' && from === 0 && gateRelease) await gateRelease
          else await sleep(12)
        }
        res.end()
      })()
      return
    }
    json(res, 404, { error: 'not found' })
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const base = `http://127.0.0.1:${port}/v1`
const origin = `http://127.0.0.1:${port}/`
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : (input && input.url) || ''
  return url.startsWith(origin) ? realFetch(input, init) : Promise.reject(new Error(`测试安全网拒绝 ${url.slice(0, 60)}`))
}
const quiet = { log: console.log, warn: console.warn, error: console.error }
const say = (...args) => quiet.log(...args)
console.log = () => {}
console.warn = () => {}

const mod = await import(pathToFileURL(join(lib, 'bridge.js')).href)
const { createBreezeBridge, DEFAULTS } = mod
let pass = 0, fail = 0
const check = (name, ok, extra = '') => { if (ok) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }
const fast = { probeIntervalMs: 120, refreshIntervalMs: 40000, probeTimeoutMs: 1500, idleTimeoutMs: 700, busyRetryMs: 40 }
const registry = () => {
  const providers = new Map()
  return {
    providers, registrations: 0, disposals: 0,
    register(provider) {
      if (providers.has(provider.info.id)) throw new Error('duplicate')
      providers.set(provider.info.id, provider)
      this.registrations++
      return async () => { if (providers.delete(provider.info.id)) this.disposals++ }
    },
  }
}
const fresh = () => new AbortController().signal
const collect = async (iter) => {
  const out = []
  for await (const chunk of iter) out.push(Buffer.from(chunk))
  return Buffer.concat(out)
}
const codeOf = async (iter) => {
  try { for await (const _check of iter) { /* 只看抛错 */ } return 'none' } catch (error) { return error instanceof SpeechSynthesisError ? error.code : `unclassified:${error && error.name}` }
}
const until = async (predicate, ms = 4000) => {
  const end = Date.now() + ms
  while (Date.now() < end) { if (predicate()) return true; await sleep(20) }
  return false
}
const listenAgain = () => new Promise((r) => server.listen(port, '127.0.0.1', r))
const closeServer = () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) })
const voiced = (reg) => JSON.stringify(reg.providers.get('breeze-local').info.voices)

try {
  say('就绪探测与登记')
  const reg = registry()
  const bridge = createBreezeBridge({ baseUrl: base, defaultVoice: 'v_main', ...fast })
  bridge.attach(reg)
  const notifies = []
  bridge.availability.subscribe(() => notifies.push(bridge.availability.snapshot().phase))
  await bridge.start()
  const provider = reg.providers.get('breeze-local')
  check('默认 Provider id / host-local / pcm-s16le 24k / 字数上限', !!provider
    && provider.info.id === DEFAULTS.providerId && provider.info.location === 'host-local'
    && provider.info.audio.encoding === 'pcm-s16le' && provider.info.audio.sampleRate === 24000
    && provider.info.maxCharacters === DEFAULTS.maxCharacters, JSON.stringify(provider && provider.info))
  check('音色清单取自 /voices，默认音色排首位', voiced(reg) === JSON.stringify(['v_main', 'v_a', 'v_b']), voiced(reg))
  check('可用状态 ready，订阅者收到通知', bridge.availability.snapshot().phase === 'ready' && notifies.includes('ready'))
  check('探测不触发合成', speechSeen.length === 0)

  say('合成：请求形状与 PCM 重帧')
  mode = 'ok'
  const text = '你好，这是语音朗读的试听。'
  const whole = pcm.length - pcm.length % 2
  const audio = await collect(provider.synthesize({ text, voice: 'v_a' }, fresh()))
  check('请求体为 OpenAI 兼容 pcm 流式形状', speechSeen.length === 1 && JSON.stringify(speechSeen[0]) === JSON.stringify({
    model: 'breeze-tts-2', input: text, voice: 'v_a', response_format: 'pcm', stream_format: 'audio',
  }), JSON.stringify(speechSeen[0]))
  check('请求头 JSON', speechHeaders[0] === 'application/json')
  check('输出字节与服务端 PCM 逐字节一致（奇数切分处重帧，半截采样丢弃）', audio.equals(pcm.subarray(0, whole)), `${audio.length} vs ${whole}`)
  const frames = []
  for await (const chunk of provider.synthesize({ text, voice: 'v_a' }, fresh())) frames.push(chunk.byteLength)
  check('块长为 200ms 整帧（24k×2×0.2=9600），尾块整采样', frames.length === Math.ceil(whole / 9600) && frames.slice(0, -1).every((n) => n === 9600) && frames.at(-1) % 2 === 0, JSON.stringify(frames))

  say('流式与取消')
  mode = 'gated'
  gateRelease = gated()
  const ctl = new AbortController()
  const iter = provider.synthesize({ text, voice: 'v_a' }, ctl.signal)
  const first = await iter.next()
  check('服务端没发完就有音频产出（边合成边播）', first.done === false && first.value.byteLength === 9600)
  const closedBefore = speechClosedEarly
  ctl.abort()
  let aborted = false
  try { await iter.next() } catch (error) { aborted = error === ctl.signal.reason }
  check('调用方取消后迭代以调用方的取消原因结束', aborted)
  check('取消后服务端连接随之断开（停止生成）', await until(() => speechClosedEarly > closedBefore), `${speechClosedEarly} vs ${closedBefore}`)
  gateRelease.release()
  gateRelease = null

  say('409 生成槽被占')
  mode = 'ok'
  busyLeft = 2
  const seenBefore = speechSeen.length
  const busyAudio = await collect(provider.synthesize({ text, voice: 'v_a' }, fresh()))
  check('409 自动重试，拿到完整音频', busyAudio.equals(pcm.subarray(0, whole)) && speechSeen.length === seenBefore + 3, `${speechSeen.length} vs ${seenBefore + 3}`)
  busyLeft = 99
  const busyStart = Date.now()
  const busyCode = await codeOf(provider.synthesize({ text, voice: 'v_a' }, fresh()))
  busyLeft = 0
  check('一直被占则按首包超时判 timeout（重试不重新计时）', busyCode === 'timeout' && Date.now() - busyStart < 2500, `${busyCode} ${Date.now() - busyStart}ms`)

  say('失败分类')
  const classify = async () => codeOf(provider.synthesize({ text, voice: 'v_a' }, fresh()))
  mode = 'reject'
  check('400 → text-rejected', await classify() === 'text-rejected')
  mode = 'error'
  check('500 → service-error', await classify() === 'service-error')
  mode = 'json'
  check('200 下的 JSON 错误体 → service-error', await classify() === 'service-error')
  mode = 'rate'
  check('采样率变了 → service-error', await classify() === 'service-error')
  mode = 'hang'
  const hangStart = Date.now()
  check('没有音频字节 → timeout', await classify() === 'timeout' && Date.now() - hangStart >= fast.idleTimeoutMs - 50, `${Date.now() - hangStart}ms`)
  mode = 'truncate'
  const cut = []
  let cutCode = 'none'
  try { for await (const chunk of provider.synthesize({ text, voice: 'v_a' }, fresh())) cut.push(Buffer.from(chunk)) }
  catch (error) { cutCode = error instanceof SpeechSynthesisError ? error.code : `unclassified:${error && error.name}` }
  const cutBytes = cut.reduce((n, b) => n + b.length, 0)
  check('流中途断开：已产出的整帧仍有效，随后 service-error', cutCode === 'service-error' && cutBytes === Math.floor(TRUNCATE_AT / 9600) * 9600 && Buffer.concat(cut).equals(pcm.subarray(0, cutBytes)), `${cutCode} ${cutBytes}`)
  check('流中途断开不算服务掉线（可用性仍 ready）', bridge.availability.snapshot().phase === 'ready')
  mode = 'unknown-voice'
  const hitsBefore = voicesHits
  check('404 → service-error', await classify() === 'service-error')
  await until(() => voicesHits > hitsBefore, 2000)
  check('404 立即触发一轮清单刷新（不等刷新间隔）', voicesHits > hitsBefore, `${voicesHits} vs ${hitsBefore}`)
  await sleep(200)
  voices = ['v_a', 'v_b']
  mode = 'ok'
  await bridge.refresh()
  check('清单刷新后已消失的音色被摘掉', voiced(reg) === JSON.stringify(['v_a', 'v_b']), voiced(reg))

  say('服务掉线与恢复')
  voices = ['v_a', 'v_b', 'v_main']
  await bridge.refresh()
  const regsStable = reg.registrations
  await closeServer()
  check('连不上 → service-unavailable', await classify() === 'service-unavailable')
  check('连不上 → 可用性转 failed', bridge.availability.snapshot().phase === 'failed' && notifies.includes('failed'))
  await listenAgain()
  check('服务回来后短间隔探测转回 ready', await until(() => bridge.availability.snapshot().phase === 'ready', 4000))
  await sleep(250)
  check('清单没变：恢复不重登（登记数不变）', reg.registrations === regsStable && reg.providers.has('breeze-local'), `registrations=${reg.registrations} vs ${regsStable}`)

  say('音色清单变更换登记；朗读进行中推迟')
  voices = ['v_new', 'v_a', 'v_b', 'v_main']
  const regs0 = reg.registrations
  const disposals0 = reg.disposals
  await bridge.refresh()
  check('清单变了 → 注销重登，登记信息更新', reg.registrations === regs0 + 1 && reg.disposals === disposals0 + 1 && reg.providers.get('breeze-local').info.voices.includes('v_new'), `registrations=${reg.registrations} disposals=${reg.disposals}`)
  mode = 'gated'
  gateRelease = gated()
  const reading = provider.synthesize({ text, voice: 'v_a' }, fresh())
  await reading.next()
  voices = ['v_later', 'v_new', 'v_a', 'v_b', 'v_main']
  const regsMid = reg.registrations
  await bridge.refresh()
  check('在途合成期间不换登记', reg.registrations === regsMid, `registrations=${reg.registrations}`)
  gateRelease.release()
  gateRelease = null
  mode = 'ok'
  await collect(reading)
  check('合成收尾后补做换登记', await until(() => reg.registrations === regsMid + 1 && voiced(reg).includes('v_later'), 3000), `registrations=${reg.registrations}`)

  say('地址来源：显式 baseUrl > 模型中心引擎行 > 种子；停用引擎即不可用')
  const mc = join(home, 'storages', 'gaea-modelcenter')
  mkdirSync(mc, { recursive: true })
  writeFileSync(join(mc, 'engines.json'), JSON.stringify({ engines: { breeze: { baseUrl: base, enabled: true } } }))
  const reg2 = registry()
  const follow = createBreezeBridge({ ...fast })
  follow.attach(reg2)
  await follow.start()
  check('留空 baseUrl 跟随模型中心 breeze 引擎行', follow.availability.snapshot().phase === 'ready' && reg2.providers.has('breeze-local'))
  await follow.stop()
  writeFileSync(join(mc, 'engines.json'), JSON.stringify({ engines: { breeze: { baseUrl: base, enabled: false } } }))
  const off = createBreezeBridge({ ...fast })
  await off.start()
  check('模型中心停用 Breeze 引擎 → failed，不登记', off.availability.snapshot().phase === 'failed' && /停用/.test(off.availability.snapshot().message))
  await off.stop()
  const explicit = createBreezeBridge({ ...fast, baseUrl: base })
  explicit.attach(registry())
  await explicit.start()
  check('显式 baseUrl 不受模型中心停用影响', explicit.availability.snapshot().phase === 'ready')
  await explicit.stop()

  const regsFinal = reg.registrations
  await bridge.stop()
  check('stop 注销登记', reg.providers.size === 0 && reg.disposals === regsFinal, `size=${reg.providers.size} disposals=${reg.disposals} regs=${regsFinal}`)
} finally {
  console.log = quiet.log
  console.warn = quiet.warn
  console.error = quiet.error
  globalThis.fetch = realFetch
  server.closeAllConnections?.()
  await new Promise((r) => server.close(r))
  rmSync(home, { recursive: true, force: true })
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
