#!/usr/bin/env node
// speech-probe.mjs — 3094 宿主语音链的只读探针：列条目运行态、看识别目录与模型准备进度、送一段录音去识别。
//
//   node scripts/speech-probe.mjs plugins                        语音相关条目的运行态（enabled / fiberPhase）
//   node scripts/speech-probe.mjs catalog                         语音输入目录：识别器、本地/云端、模型准备进度
//   node scripts/speech-probe.mjs prepare [sensevoice-local]      开始/并入识别模型的准备任务（上游下载流程）
//   node scripts/speech-probe.mjs fixture <任意音频> <out.wav>     重采样成上游认的规范 16k 单声道 PCM16 WAV
//   node scripts/speech-probe.mjs transcribe <out.wav> [json]     送去识别，打印转写与耗时（json = 其余请求字段）
//   node scripts/speech-probe.mjs raw <method> [jsonArgs] [out]   任意 RPC 信封；out 存原始响应体
//
// 来历（2026-12-20，docs/gaea-voice-2026-12-20.md §4）：接上游语音输入 bundle 时摸索出来的几处——
// RPC 信封是 POST /api/<裸路由> + {type:'client-request', rpcId, method, payload:{args:{<参数名>}}}；
// 语音路由 speech/catalog、speech/prepare、speech/transcribe（参数名 providerId / request.audioBase64）；
// 上游只认规范 44 字节头的 WAV（ffmpeg 默认输出的扩展头会被拒），所以让它只出裸 PCM、这里包头；
// 带音频的请求体远超 Windows 命令行长度上限，必须走文件；流式 Remote（readAloud/*、speech/follow）
// 网关要求 stream carrier，普通 POST 打不开。
//
// 注意：
// - 配对用 home/run/web-url.txt 里的启动令牌；cookie 只落系统临时目录、跑完即删，全程不打印令牌与 cookie 名。
// - curl 失败只报退出码与 HTTP 状态：命令行里带令牌，异常消息一律不回显。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = 'http://127.0.0.1:3094'
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const work = mkdtempSync(join(tmpdir(), 'gaea-speech-probe-'))
const jar = join(work, 'jar')

// curl 失败时只报退出码与 HTTP 状态：命令行里带令牌，异常消息一律不回显。
const curl = (args) => {
  try { return execFileSync('curl', ['-s', ...args], { maxBuffer: 256 * 1024 * 1024 }) }
  catch (error) { throw new Error(`curl 退出码 ${error.status}（HTTP ${String(error.stdout || '').trim().slice(-3)}）`) }
}

function pair() {
  const url = readFileSync(join(root, 'home/run/web-url.txt'), 'utf8').trim().split(/\r?\n/).filter(Boolean).at(-1)
  const code = curl(['-o', devNull, '-c', jar, '-L', '-w', '%{http_code}', url]).toString()
  if (code !== '200') throw new Error(`配对失败 HTTP ${code}（3094 没起，或 web-url.txt 里的启动令牌已随重启作废）`)
}
function cookieHeader() {
  // Netscape cookie 文件里 HttpOnly cookie 的行以 #HttpOnly_ 开头，不是注释。
  const lines = readFileSync(jar, 'utf8').split(/\r?\n/).map((line) => line.replace(/^#HttpOnly_/, ''))
    .filter((line) => line && !line.startsWith('#'))
  return lines.map((line) => line.split('\t')).filter((f) => f.length >= 7).map((f) => `${f[5]}=${f[6]}`).join('; ')
}
let cookie = ''
function rpcRaw(method, args, outFile) {
  // 请求体走文件：带 base64 音频时远超 Windows 命令行长度上限。
  const bodyFile = join(work, 'body.json')
  writeFileSync(bodyFile, JSON.stringify({ type: 'client-request', rpcId: 'probe', method, payload: { args } }))
  const out = ['-b', cookie, '-X', 'POST', `${base}/api/${method}`, '-H', 'content-type: application/json', '--data-binary', '@' + bodyFile]
  if (outFile) {
    out.push('-o', outFile, '-w', '%{http_code} %{content_type} %{size_download} %{time_total}')
    return curl(out).toString()
  }
  out.push('-w', '\n%{http_code}')
  return curl(out).toString()
}
function rpc(method, args = {}) {
  const raw = rpcRaw(method, args)
  const cut = raw.lastIndexOf('\n')
  const status = raw.slice(cut + 1).trim()
  const text = raw.slice(0, cut)
  if (status !== '200') throw new Error(`${method} HTTP ${status}: ${text.slice(0, 200)}`)
  const doc = JSON.parse(text)
  const result = doc.result || {}
  if (!result.ok) throw new Error(`${method} 失败: ${JSON.stringify(result.error).slice(0, 400)}`)
  return result.value
}

function wrapWav(pcm, rate) {
  const wav = Buffer.alloc(44 + pcm.length)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length, 4); wav.write('WAVE', 8)
  wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40)
  pcm.copy(wav, 44)
  return wav
}
function toFixture(src, dst) {
  // 上游只认规范 44 字节头（fmt 16 字节后紧跟 data）；ffmpeg 默认带扩展头与 LIST 块，
  // 所以让它只做重采样输出裸 PCM，这里包规范头。
  const raw = execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', '16000', '-sample_fmt', 's16', '-f', 's16le', '-'], { maxBuffer: 64 * 1024 * 1024 })
  writeFileSync(dst, wrapWav(raw, 16000))
  return raw.length / 32000
}

const [cmd, ...rest] = process.argv.slice(2)
try {
  pair()
  cookie = cookieHeader()
  if (cmd === 'plugins') {
    const value = rpc('pluginManager/listPlugins')
    const rows = Array.isArray(value) ? value : (value && value.plugins) || []
    console.log('total', rows.length)
    for (const row of rows) {
      if (/speech|voice|read-aloud|text-to-speech/i.test(JSON.stringify([row.entryId, row.moduleName, row.id, row.name]))) {
        console.log(`${row.entryId || row.id} | ${row.moduleName || row.name} | enabled=${row.enabled} | phase=${row.fiberPhase}`)
      }
    }
  } else if (cmd === 'catalog') {
    const value = rpc('speech/catalog')
    for (const key of Object.keys(value)) if (key !== 'providers') console.log(`${key}:`, JSON.stringify(value[key]))
    for (const p of value.providers || []) {
      const prep = p.preparation || {}
      console.log(`- ${p.id} (${p.name}) location=${p.location} languages=${JSON.stringify(p.languages)} prep=${prep.phase}` +
        (prep.resource ? ` ${prep.resource} ${prep.completedBytes}/${prep.totalBytes}` : '') +
        (prep.steps ? ' steps=' + prep.steps.map((s) => `${s.kind}:${s.status}`).join(',') : '') +
        (prep.message ? ` message=${prep.message}` : ''))
    }
  } else if (cmd === 'prepare') {
    rpc('speech/prepare', { providerId: rest[0] || 'sensevoice-local' })
    console.log('prepare 已受理；进度看 catalog')
  } else if (cmd === 'fixture') {
    if (rest.length < 2) throw new Error('用法：fixture <任意音频> <out.wav>')
    console.log(`${rest[1]} | ${toFixture(rest[0], rest[1]).toFixed(2)}s @16000Hz 单声道 PCM16（规范头）`)
  } else if (cmd === 'transcribe') {
    if (!rest[0]) throw new Error('用法：transcribe <out.wav> [json]')
    const audio = readFileSync(rest[0]).toString('base64')
    const extra = rest[1] ? JSON.parse(rest[1]) : {}
    const t0 = Date.now()
    const value = rpc('speech/transcribe', { request: { audioBase64: audio, ...extra } })
    console.log(JSON.stringify({ ...value, wallMs: Date.now() - t0 }))
  } else if (cmd === 'raw') {
    if (!rest[0]) throw new Error('用法：raw <method> [jsonArgs] [outFile]')
    console.log(rpcRaw(rest[0], rest[1] ? JSON.parse(rest[1]) : {}, rest[2]))
  } else {
    console.log('子命令：plugins | catalog | prepare [id] | fixture <in> <out.wav> | transcribe <wav> [json] | raw <method> [args] [out]')
    process.exitCode = 2
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
