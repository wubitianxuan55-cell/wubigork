// dream-speech.test.mjs — Gaea xAI grok-tts 临时目录回归。
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const home = mkdtempSync(join(tmpdir(), 'gaea-dream-speech-'))
process.env.DSH_HOME = home
const mc = join(home, 'storages', 'gaea-modelcenter')
mkdirSync(mc, { recursive: true })
const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(61, 0x55)])
const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(48, 0x22)])
let seen = null
let breezeSeen = null
let auth = ''
const server = createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    if (req.method === 'POST' && req.url === '/v1/tts') {
      seen = JSON.parse(body)
      auth = req.headers.authorization || ''
      res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': String(mp3.length) })
      res.end(mp3)
      return
    }
    if (req.method === 'POST' && req.url === '/breeze/v1/audio/speech') {
      breezeSeen = JSON.parse(body)
      res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': String(wav.length) })
      res.end(wav)
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: { message: 'not found' } }))
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/v1`
const breezeBase = `http://127.0.0.1:${server.address().port}/breeze/v1`
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input && input.url || ''
  return (url.startsWith(base + '/') || url.startsWith(breezeBase + '/'))
    ? realFetch(input, init) : Promise.reject(new Error(`测试安全网拒绝 ${url.slice(0, 60)}`))
}
writeFileSync(join(home, 'xai-oauth.json'), JSON.stringify({ credential: { access: 'speech-test-token' } }))
writeFileSync(join(mc, 'engines.json'), JSON.stringify({ order: ['breeze', 'xai'], engines: {
  xai: { type: 'xai', baseUrl: base, enabled: true, models: [{ id: 'grok-tts', kind: 'tts' }] },
  breeze: { type: 'breeze', baseUrl: breezeBase, enabled: true, models: [{ id: 'breeze-tts-2', kind: 'tts' }] },
} }))
writeFileSync(join(mc, 'config.json'), JSON.stringify({ capabilities: { tts: { engine: 'breeze', model: 'breeze-tts-2' } } }))
const mod = await import(pathToFileURL(join(lib, 'speech-runtime.js')).href)
let pass = 0, fail = 0
const check = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
try {
  const item = await mod.synthesizeSpeech({}, {
    engine: 'xai',
    text: '一念初醒。万象，由此生长。盖亚——让想象，成为世界。',
    voiceId: 'orion', language: 'zh', speed: 0.92,
  })
  check('grok-tts 请求体中文/音色/语速', seen.text.startsWith('一念初醒') && seen.voice_id === 'orion' && seen.language === 'zh' && seen.speed === 0.92, JSON.stringify(seen))
  check('请求高质量 MP3 输出', seen.output_format.codec === 'mp3' && seen.output_format.sample_rate === 44100 && seen.output_format.bit_rate === 192000, JSON.stringify(seen.output_format))
  check('OAuth 令牌以 Bearer 发送', auth === 'Bearer speech-test-token')
  check('音频落盘且字节一致', item.file.startsWith('audio/speech-') && item.file.endsWith('.mp3') && existsSync(join(home, 'storages', 'gaea-dream', item.file)) && readFileSync(join(home, 'storages', 'gaea-dream', item.file)).equals(mp3), JSON.stringify(item))
  const idx = JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'speech.json'), 'utf8'))
  check('speech.json 保存来源与参数', idx.items.length === 1 && idx.items[0].model === 'grok-tts' && idx.items[0].voiceId === 'orion' && !JSON.stringify(idx).includes('speech-test-token'))
  const local = await mod.synthesizeSpeech({}, {
    text: '一念初醒。万象，由此生长。盖亚，让想象，成为世界。',
    voiceId: 'gaea_bright_v1',
    instructions: '克制、庄重、温暖而坚定的电影旁白',
  })
  check('默认跟随模型中心 tts 绑定到本地 Breeze', local.engine === 'breeze' && local.model === 'breeze-tts-2' && local.voiceId === 'gaea_bright_v1', JSON.stringify(local))
  check('Breeze 请求含克隆音色/执导/cfg_scale/WAV', breezeSeen.voice === 'gaea_bright_v1' && breezeSeen.instructions.includes('电影旁白') && breezeSeen.cfg_scale === 2.5 && breezeSeen.response_format === 'wav', JSON.stringify(breezeSeen))
  check('本地 WAV 落盘并登记第二项', local.file.endsWith('.wav') && existsSync(join(home, 'storages', 'gaea-dream', local.file)) && JSON.parse(readFileSync(join(home, 'storages', 'gaea-dream', 'speech.json'), 'utf8')).items.length === 2)
  let empty = ''
  try { await mod.synthesizeSpeech({}, { text: ' ' }) } catch (e) { empty = e.message }
  check('空文案拒绝', /不能为空/.test(empty), empty)
  let voice = ''
  try { await mod.synthesizeSpeech({}, { engine: 'xai', text: 'x', voiceId: 'bad' }) } catch (e) { voice = e.message }
  check('未知音色拒绝', /未知 xAI 音色/.test(voice), voice)

  console.log('索引写入工序与元数据')
  const dir = join(home, 'storages', 'gaea-dream')
  const speechJson = join(dir, 'speech.json')
  // 并发配音：旧实现的索引 tmp 名只带 pid、读-改-写不串行——撞同名 tmp 且后写者盖掉前写者的条目
  const trio = await Promise.all(['并发一', '并发二', '并发三'].map((text) => mod.synthesizeSpeech({}, { engine: 'xai', text, voiceId: 'orion' })))
  const afterConcurrent = JSON.parse(readFileSync(speechJson, 'utf8')).items
  check('三路并发全部落盘、索引不丢更新', trio.every((x) => x.file) && afterConcurrent.length === 5, String(afterConcurrent.length))
  const tmpLeft = readdirSync(dir).filter((f) => f.endsWith('.tmp'))
  check('并发后无残留 tmp', tmpLeft.length === 0, tmpLeft.join(','))
  writeFileSync(speechJson, '{"items": [ broken')
  await mod.synthesizeSpeech({}, { engine: 'xai', text: '坏索引之后的新条', voiceId: 'orion' })
  const kept = readdirSync(dir).filter((f) => f.startsWith('speech.json.corrupt-'))
  check('损坏的 speech.json 改名留底、不被静默盖掉', kept.length === 1 && kept.some((f) => readFileSync(join(dir, f), 'utf8').includes('broken')), kept.join(','))
  check('留底后新索引从空表起', JSON.parse(readFileSync(speechJson, 'utf8')).items.length === 1)
  check('格式夹具不合规格时不臆造采样率', local.format && local.format.codec === 'wav' && local.format.sample_rate === undefined, JSON.stringify(local.format))
  const wavHead = Buffer.alloc(44)
  wavHead.write('RIFF', 0); wavHead.writeUInt32LE(36, 4); wavHead.write('WAVE', 8)
  wavHead.write('fmt ', 12); wavHead.writeUInt32LE(16, 16); wavHead.writeUInt16LE(1, 20); wavHead.writeUInt16LE(2, 22)
  wavHead.writeUInt32LE(48000, 24); wavHead.writeUInt32LE(192000, 28); wavHead.writeUInt16LE(4, 32); wavHead.writeUInt16LE(16, 34)
  const sg = await import(pathToFileURL(join(lib, 'speech-gen.js')).href)
  const fmt = sg.sniffWavFormat(wavHead)
  check('WAV 头的 fmt 块读出真实采样率/位深/声道', fmt && fmt.sample_rate === 48000 && fmt.bit_rate === 1536000 && fmt.channels === 2 && fmt.bits_per_sample === 16, JSON.stringify(fmt))
  check('找不到 fmt 块回 null', sg.sniffWavFormat(wav) === null)

  console.log('默认引擎跟随模型中心绑定（不靠巧合的默认值）')
  // 上面的「跟随绑定到本地 Breeze」与兜底默认（breeze）同值——配置读失败也绿。这里把绑定
  // 改成 xAI 再不带 engine 调一次：读到配置才会走 xAI（2026-12-19 审计：readFile 导入被
  // 误删时 try/catch 吞成 {}，旧断言照样通过）。
  writeFileSync(join(mc, 'config.json'), JSON.stringify({ capabilities: { tts: { engine: 'xai', model: 'grok-tts' } } }))
  const bound = await mod.synthesizeSpeech({}, { text: '绑定生效。', voiceId: 'orion' })
  check('模型中心绑 xAI 时不带 engine 的调用走 xAI', bound.engine === 'xai' && bound.model === 'grok-tts', JSON.stringify({ engine: bound.engine, model: bound.model }))
} finally {
  globalThis.fetch = realFetch
  server.closeAllConnections?.()
  await new Promise((r) => server.close(r))
  rmSync(home, { recursive: true, force: true })
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
