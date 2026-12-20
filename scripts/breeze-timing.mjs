#!/usr/bin/env node
// breeze-timing.mjs — 量本机 Breeze-TTS-2 的出声时间（直接打服务，不经宿主与页面）。
//
//   node scripts/breeze-timing.mjs timeline [repeat=2]     一段 80 字的段落：首包、总时长、实时率、稳态到达速度
//   node scripts/breeze-timing.mjs idle <秒,秒,...>        每闲置一段秒数后发一句短句，记首包——看「隔一会儿的第一句」多慢
//   node scripts/breeze-timing.mjs spaced <间隔秒> <次数>   固定间隔连发短句，记每次首包——看波动
//   环境变量 BREEZE_BASE 可改服务地址（默认 http://127.0.0.1:8012/v1）
//
// 来历（2026-12-20，docs/gaea-voice-2026-12-20.md §2.5–2.6）：接上游朗读时用户要本机与云端的速度对比。云端只能
// 经宿主量（走真实页面的喇叭按钮，计时法见该文 §2.4）；本机可以先直接打服务量基线：这段文字的首包多快、
// 出声比播放快多少（低于 1 倍实时就会卡）、隔一会儿再点第一句要等多久。首包在 0.2 秒与 2 秒多之间跳时，
// 先查 GPU 上还有谁（ZCode 界面、远程桌面、出图任务都在同一块 GPU 上），Breeze 文档 performance.md 同此说法。
//
// 注意：Breeze 默认单生成槽——Gaea 正在朗读时别跑（会与朗读抢槽，服务回 409）。输出一行一个 JSON。
const base = (process.env.BREEZE_BASE || 'http://127.0.0.1:8012/v1').replace(/\/+$/, '')
const voice = 'char_artistic'
const [cmd, ...rest] = process.argv.slice(2)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const paragraph = '语音朗读现在已经接到本机模型上了。麦克风负责把你说的话转成文字，喇叭按钮负责把回复念出来，' +
  '两头的界面和调度都是上游自带的件，Gaea 只在中间做了一座很薄的桥。'

/** 发一次合成，返回到达时间线（每块的到达时刻与累计字节）。 */
async function speak(text) {
  const t0 = Date.now()
  const response = await fetch(base + '/audio/speech', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'breeze-tts-2', input: text, voice, response_format: 'pcm', stream_format: 'audio' }),
  })
  if (!response.ok) throw new Error(`Breeze HTTP ${response.status} ${(await response.text()).slice(0, 200)}`)
  const marks = []
  let bytes = 0
  const reader = response.body.getReader()
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done === true) break
    bytes += chunk.value.byteLength
    marks.push({ t: Date.now() - t0, bytes })
  }
  return { marks, totalMs: Date.now() - t0 }
}

const round = (n, digits = 2) => Number(n.toFixed(digits))
const clock = () => new Date().toTimeString().slice(0, 8)

async function timeline(repeat) {
  for (let run = 1; run <= repeat; run++) {
    const { marks, totalMs } = await speak(paragraph)
    const bytes = marks.at(-1).bytes
    const seconds = bytes / 48000
    const a = marks.find((m) => m.bytes >= bytes * 0.25), b = marks.find((m) => m.bytes >= bytes * 0.75)
    let maxGap = 0
    for (let i = 1; i < marks.length; i++) maxGap = Math.max(maxGap, marks[i].t - marks[i - 1].t)
    // 稳态 = 音频的 25% 到 75% 之间的到达速度；48000 字节/秒 = 实时。
    const steady = a && b ? (b.bytes - a.bytes) / ((b.t - a.t) / 1000) : 0
    console.log(JSON.stringify({
      cmd, run, chars: paragraph.length, firstPacketMs: marks[0].t, audioSeconds: round(seconds), totalTimeMs: totalMs,
      overallRtf: round(totalMs / 1000 / seconds), steadyRealTimeRatio: round(steady / 48000), maxGapMs: Math.round(maxGap), at: clock(),
    }))
  }
}

async function idle(list) {
  for (const idleSeconds of list) {
    await sleep(idleSeconds * 1000)
    const { marks, totalMs } = await speak('你好。')
    console.log(JSON.stringify({ cmd, idleSeconds, firstPacketMs: marks[0].t, totalMs, at: clock() }))
  }
}

async function spaced(gapSeconds, count) {
  for (let i = 1; i <= count; i++) {
    await sleep(gapSeconds * 1000)
    const { marks, totalMs } = await speak('你好。')
    console.log(JSON.stringify({ cmd, gapSeconds, i, firstPacketMs: marks[0].t, totalMs, at: clock() }))
  }
}

const usage = '用法：timeline [repeat] | idle <秒,秒,...> | spaced <间隔秒> <次数>'
if (cmd === 'timeline') await timeline(Math.max(1, Number(rest[0]) || 2))
else if (cmd === 'idle' && rest[0]) await idle(rest[0].split(',').map(Number).filter((n) => n >= 0))
else if (cmd === 'spaced' && rest[0] && rest[1]) await spaced(Number(rest[0]), Number(rest[1]))
else {
  console.log(usage)
  process.exitCode = 2
}
