#!/usr/bin/env node
// host-call.mjs — 调任意 Gaea 面板的后端端点（POST /api/<route> {endpoint,payload}，与面板按钮
// 同一条路），打印返回值。模型中心专用的 modelcenter-call.mjs 之外的面板（记忆 / 反馈 / 工作空间
// / 书架 …）此前各写一份配对逻辑；这里是通用的一把，给脚本化验证与排障用。
//
//   node scripts/host-call.mjs <route> <endpoint> [payloadJson | @payload.json]
//   例：node scripts/host-call.mjs gaea-memory inventory
//       node scripts/host-call.mjs gaea-memory preview @work/tmp/preview.json
//
// route 是 /api/ 之后的路径（插件 lib 里 ROUTE 常量），端点清单与载荷以该插件 dispatch 为准
// （如 plugins/gaea-memory/lib/index.js 的 dispatch：inventory / status / preview / search / read …）。
// 带中文的 payload 别经命令行传（Git Bash 会按代码页转码）——落 JSON 文件用 @ 引用。
// 端点会不会改状态脚本不替你拦：调用前自己看清（save / update / purge / Start / Stop 这类会改）。
//
// 配对用 home/run/web-url.txt 里的启动令牌；cookie 只落系统临时目录、跑完即删，全程不打印
// 令牌与 cookie 名。别在 try 里 process.exit——它不走 finally，cookie 罐会留在临时目录。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.env.GAEA_HOST_BASE || 'http://127.0.0.1:3094'
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const [route, endpoint, payloadArg] = process.argv.slice(2)
if (!route || !endpoint) {
  console.error('用法: node scripts/host-call.mjs <route> <endpoint> [payloadJson | @payload.json]')
  process.exit(2)
}
let payload = {}
if (payloadArg) {
  const raw = payloadArg.startsWith('@') ? readFileSync(resolve(root, payloadArg.slice(1)), 'utf8') : payloadArg
  try { payload = JSON.parse(raw) } catch { console.error('payload 不是合法 JSON'); process.exit(2) }
}
if (!/^[a-z0-9-]+$/i.test(route)) { console.error('route 只认路径名（如 gaea-memory），不带斜杠'); process.exit(2) }
let exitCode = 2

const work = mkdtempSync(join(tmpdir(), 'gaea-host-call-'))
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
  const maxTime = process.env.GAEA_HOST_CALL_MAX_TIME || '120'
  const raw = curl(['-b', cookie, '-X', 'POST', `${base}/api/${route}`, '-H', 'content-type: application/json',
    '--data-binary', '@' + bodyFile, '--max-time', maxTime, '-w', '\n%{http_code} %{time_total}']).toString()
  const cut = raw.lastIndexOf('\n')
  const [status, seconds] = raw.slice(cut + 1).trim().split(/\s+/)
  const text = raw.slice(0, cut)
  if (status !== '200') throw new Error(`${route}/${endpoint} HTTP ${status}: ${text.slice(0, 300)}`)
  const doc = JSON.parse(text)
  console.log(JSON.stringify(doc.ok ? doc.value : doc, null, 2))
  console.log(`（${route}/${endpoint} 用时 ${seconds}s）`)
  exitCode = doc.ok ? 0 : 1
} catch (error) {
  console.error(`调用中断：${error instanceof Error ? error.message : String(error)}`)
} finally {
  try { rmSync(work, { recursive: true, force: true }) } catch { /* 临时目录清理失败不影响结果 */ }
}
process.exitCode = exitCode
