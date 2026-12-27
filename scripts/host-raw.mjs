#!/usr/bin/env node
// host-raw.mjs — 对宿主发原始 HTTP（GET / POST / DELETE），路径与请求体自定，打印状态码与回包。
// host-call.mjs 是面板路由的 {endpoint,payload} 信封专用；有些宿主半边路由收的就是裸 JSON
// （如 gaea-desktop 的 /api/gaea-board-assignments：GET 读整表、POST {assign,settle,import}），
// 这类路由用这一把。
//
//   node scripts/host-raw.mjs GET    /api/gaea-board-assignments
//   node scripts/host-raw.mjs POST   /api/gaea-board-assignments @work/payload.json
//   node scripts/host-raw.mjs DELETE /api/gaea-feedback?id=…        （带中文的 query 落文件用 @ 引用）
//
// Git Bash 会把以 / 开头的参数改写成 Windows 路径：路径前加 MSYS_NO_PATHCONV=1，或写成
// 不带前导斜杠的 api/...（脚本会补上）。请求体只收合法 JSON（不是就别发）。
// 端点会不会改状态脚本不替你拦：调用前自己看清。
//
// 配对照 host-call.mjs：令牌取 home/run/web-url.txt、cookie 只落系统临时目录、跑完即删，
// 全程不打印令牌与 cookie 名。别在 try 里 process.exit——它不走 finally，cookie 罐会留在临时目录。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.env.GAEA_HOST_BASE || 'http://127.0.0.1:3094'
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const [methodArg, pathArg, bodyArg] = process.argv.slice(2)
const method = String(methodArg || '').toUpperCase()
if (!['GET', 'POST', 'DELETE', 'PUT', 'PATCH'].includes(method)) {
  console.error('用法: node scripts/host-raw.mjs <GET|POST|DELETE> </path/> [json | @file]')
  process.exit(2)
}
let path = String(pathArg || '')
if (!path.startsWith('/')) path = '/' + path
if (!path.startsWith('/api/')) {
  console.error('只调 /api/ 前缀的路由（宿主连接层分发器的口径）')
  process.exit(2)
}
let body = null
if (bodyArg) {
  body = bodyArg.startsWith('@') ? readFileSync(resolve(root, bodyArg.slice(1)), 'utf8') : bodyArg
  try { JSON.parse(body) } catch { console.error('请求体不是合法 JSON'); process.exit(2) }
}
if (method === 'GET' && body) {
  console.error('GET 不带请求体')
  process.exit(2)
}

const work = mkdtempSync(join(tmpdir(), 'gaea-host-raw-'))
const jar = join(work, 'jar')
const curl = (args, maxBuffer = 64 * 1024 * 1024) => {
  try { return execFileSync('curl', ['-s', ...args], { maxBuffer }) }
  catch (error) { throw new Error(`curl 退出码 ${error.status}（HTTP ${String(error.stdout || '').trim().slice(-3)}）`) }
}
let exitCode = 2
try {
  const url = readFileSync(join(root, 'home/run/web-url.txt'), 'utf8').trim().split(/\r?\n/).filter(Boolean).at(-1)
  const code = curl(['-o', devNull, '-c', jar, '-L', '-w', '%{http_code}', url]).toString()
  if (code !== '200') throw new Error(`配对失败 HTTP ${code}（3094 没起，或 web-url.txt 里的启动令牌已随重启作废）`)
  // Netscape cookie 文件里 HttpOnly cookie 的行以 #HttpOnly_ 开头，不是注释。
  const cookie = readFileSync(jar, 'utf8').split(/\r?\n/).map((line) => line.replace(/^#HttpOnly_/, ''))
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t')).filter((f) => f.length >= 7).map((f) => `${f[5]}=${f[6]}`).join('; ')
  const args = ['-b', cookie, '-X', method, `${base}${path}`, '--max-time', process.env.GAEA_HOST_CALL_MAX_TIME || '120', '-w', '\n%{http_code} %{time_total}']
  if (body !== null) {
    const bodyFile = join(work, 'body.json')
    writeFileSync(bodyFile, body)
    args.push('-H', 'content-type: application/json', '--data-binary', '@' + bodyFile)
  }
  const raw = curl(args).toString()
  const cut = raw.lastIndexOf('\n')
  const [status, seconds] = raw.slice(cut + 1).trim().split(/\s+/)
  const text = raw.slice(0, cut)
  console.log(`HTTP ${status}（${seconds}s）`)
  try { console.log(JSON.stringify(JSON.parse(text), null, 2)) } catch { console.log(text.slice(0, 2000)) }
  exitCode = status === '200' ? 0 : 1
} catch (error) {
  console.error(`调用中断：${error instanceof Error ? error.message : String(error)}`)
} finally {
  try { rmSync(work, { recursive: true, force: true }) } catch { /* 临时目录清理失败不影响结果 */ }
}
process.exitCode = exitCode
