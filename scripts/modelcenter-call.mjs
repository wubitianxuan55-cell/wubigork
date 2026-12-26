#!/usr/bin/env node
// modelcenter-call.mjs — 调模型中心面板的后端端点（POST /api/gaea-modelcenter {endpoint,payload}，
// 与面板按钮同一条路），打印返回值。给脚本化验证用：引擎启停 / 探活 / 测试 / 绑定读写。
//
//   node scripts/modelcenter-call.mjs <endpoint> [payloadJson]
//   例：node scripts/modelcenter-call.mjs whirlStatus
//       node scripts/modelcenter-call.mjs whirlStart '{"profile":"qwen35_whirl"}'   （阻塞到就绪或失败；whirl 至多 300 秒）
//       node scripts/modelcenter-call.mjs llamaStart '{"profile":"qwen4"}'          （llama 至多 900 秒、qwenox 600 秒）
//       node scripts/modelcenter-call.mjs whirlStop
//
// 端点清单以 plugins/gaea-modelcenter/lib/index.js 的 dispatch 为准：各引擎成组的
// <engine>Status / <engine>Start / <engine>Stop（whirl / comfy / breeze / llama / qwenox）、
// probeLocal、listEngines / testEngine / refreshEngine / saveEngine、getBindings / setBindings 等。
// 端点名以 status / Status / probe 开头的只读；带 Start / Stop / save / set 的会改状态——脚本
// 不替你拦，调用前自己看清。Start 会把本机引擎拉起来常驻（占内存），验证完记得 Stop。
// 注意：别在 try 里 process.exit——它不走 finally，cookie 罐会留在临时目录（2026-12-22 首版踩过）。
//
// 注意：配对用 home/run/web-url.txt 里的启动令牌；cookie 只落系统临时目录、跑完即删，全程不打印
// 令牌与 cookie 名。带中文的 payload 别经命令行传（Git Bash 会按代码页转码）。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.env.GAEA_HOST_BASE || 'http://127.0.0.1:3094'
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const [endpoint, payloadArg] = process.argv.slice(2)
if (!endpoint) {
  console.error('用法: node scripts/modelcenter-call.mjs <endpoint> [payloadJson]')
  process.exit(2)
}
let payload = {}
if (payloadArg) {
  try { payload = JSON.parse(payloadArg) } catch { console.error('payload 不是合法 JSON'); process.exit(2) }
}
let exitCode = 2

const work = mkdtempSync(join(tmpdir(), 'gaea-mc-call-'))
const jar = join(work, 'jar')
const curl = (args, maxBuffer = 64 * 1024 * 1024) => {
  try { return execFileSync('curl', ['-s', ...args], { maxBuffer }) }
  catch (error) { throw new Error(`curl 退出码 ${error.status}（HTTP ${String(error.stdout || '').trim().slice(-3)}）`) }
}
try {
  const url = readFileSync(join(root, 'home/run/web-url.txt'), 'utf8').trim().split(/\r?\n/).filter(Boolean).at(-1)
  const code = curl(['-o', devNull, '-c', jar, '-L', '-w', '%{http_code}', url]).toString()
  if (code !== '200') throw new Error(`配对失败 HTTP ${code}（3094 没起，或 web-url.txt 里的启动令牌已随重启作废）`)
  // Netscape cookie 文件里 HttpOnly cookie 的行以 #HttpOnly_ 开头，不是注释。
  const cookie = readFileSync(jar, 'utf8').split(/\r?\n/).map((line) => line.replace(/^#HttpOnly_/, ''))
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t')).filter((f) => f.length >= 7).map((f) => `${f[5]}=${f[6]}`).join('; ')
  const bodyFile = join(work, 'body.json')
  writeFileSync(bodyFile, JSON.stringify({ endpoint, payload }))
  // 引擎启动阻塞到就绪：llama 至多 900s、qwenox 600s、whirl 300s（各 proc 的 START_WAIT_MS）。
  // curl 超时给 960s——此前 360s 先于宿主退出，慢装时误报「调用中断」（2026-12-26 审计）。
  // 其余端点 120s 足够。
  const maxTime = /Start$/.test(endpoint) ? '960' : '120'
  const raw = curl(['-b', cookie, '-X', 'POST', `${base}/api/gaea-modelcenter`, '-H', 'content-type: application/json',
    '--data-binary', '@' + bodyFile, '--max-time', maxTime, '-w', '\n%{http_code} %{time_total}']).toString()
  const cut = raw.lastIndexOf('\n')
  const [status, seconds] = raw.slice(cut + 1).trim().split(/\s+/)
  const text = raw.slice(0, cut)
  if (status !== '200') throw new Error(`${endpoint} HTTP ${status}: ${text.slice(0, 300)}`)
  const doc = JSON.parse(text)
  console.log(JSON.stringify(doc.ok ? doc.value : doc, null, 2))
  console.log(`（${endpoint} 用时 ${seconds}s）`)
  exitCode = doc.ok ? 0 : 1
} catch (error) {
  const why = error instanceof Error ? error.message : String(error)
  // curl 28 = 本侧超时：宿主那边多半还在拉起（引擎就绪等待最长 900s），引擎未必失败。
  console.error(`调用中断：${why}${/退出码 28/.test(why) ? '（本侧等待超时——宿主可能仍在拉起引擎，稍后用 <engine>Status 查看，别急着再点 Start）' : ''}`)
  exitCode = 2
} finally {
  // 清理完再退：别在 try 里 process.exit——它不走 finally，cookie 罐会留在临时目录。
  rmSync(work, { recursive: true, force: true })
}
process.exit(exitCode)
