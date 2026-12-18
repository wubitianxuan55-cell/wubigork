// dream-speech.test.mjs — Gaea xAI grok-tts 临时目录回归。
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
} finally {
  globalThis.fetch = realFetch
  server.closeAllConnections?.()
  await new Promise((r) => server.close(r))
  rmSync(home, { recursive: true, force: true })
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
