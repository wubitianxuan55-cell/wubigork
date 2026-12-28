#!/usr/bin/env node
// blank-sessions.mjs — 列出并归档「空白会话」：没有回合、没有人发过消息的根会话。
//
//   node scripts/blank-sessions.mjs              # 只列不动（默认）
//   node scripts/blank-sessions.mjs --archive    # 归档列出来的那批
//   node scripts/blank-sessions.mjs --json       # 机器可读
//
// 上游没有「永久删除会话」的口：会话的出口只有归档（workspace/archiveSession；已归档的在
// 侧栏「仅显示已归档」里可以取消归档）。点板块 / 深链实测曾经一次留下两个 0 轮空白会话，
// 清它们用这一把。
//
// 只动两道关都过的会话：① 宿主自己标了 blank、是根会话（没有 parentSessionId）、不在跑；
// ② 独立读它的事件日志——没有 turn/start、没有任何 user/message / assistant 帧。只过第一道的
// 列出来不动（「宿主标了空白、日志里却有内容」）。子代理会话只计数。归档请求不带强停旗标，
// 宿主对还有活在干的会话自己会拒（workspace/session-active）。
//
// 配对照 host-call.mjs：令牌取 home/run/web-url.txt、cookie 只落系统临时目录、跑完即删，
// 全程不打印令牌与 cookie 名。别在 try 里 process.exit——它不走 finally，cookie 罐会留在临时目录。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.env.GAEA_HOST_BASE || 'http://127.0.0.1:3094'
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const argv = process.argv.slice(2)
if (argv.some((arg) => !['--archive', '--json'].includes(arg))) {
  console.error('用法: node scripts/blank-sessions.mjs [--archive] [--json]')
  process.exit(2)
}
const doArchive = argv.includes('--archive')
const asJson = argv.includes('--json')

const work = mkdtempSync(join(tmpdir(), 'gaea-blank-sessions-'))
const jar = join(work, 'jar')
const curl = (args) => {
  try { return execFileSync('curl', ['-s', ...args], { maxBuffer: 64 * 1024 * 1024 }) }
  catch (error) { throw new Error(`curl 退出码 ${error.status}（HTTP ${String(error.stdout || '').trim().slice(-3)}）`) }
}
// 信封两层：网关 {type:'server-response',result|error} 里再包 Remote 层 {ok:true,value}；
// 失败 {ok:false,error:{code,message,...}}。
// args 是网关信封里的具名参数对象：多数方法第一个形参叫 request（{ request: {...} }），
// session/list 的叫 _request（{ _request: {} }）——名字对不上网关回 arguments-invalid。
function rpc(method, args) {
  const bodyFile = join(work, 'body.json')
  writeFileSync(bodyFile, JSON.stringify({ type: 'client-request', rpcId: 'blank-sessions', method, payload: { args } }))
  const raw = curl(['-b', cookie, '-X', 'POST', `${base}/api/${method}`, '-H', 'content-type: application/json',
    '--data-binary', '@' + bodyFile, '-w', '\n%{http_code}', '--max-time', process.env.GAEA_HOST_CALL_MAX_TIME || '120']).toString()
  const cut = raw.lastIndexOf('\n')
  const status = raw.slice(cut + 1).trim()
  const text = raw.slice(0, cut)
  if (status !== '200') throw new Error(`${method} HTTP ${status}: ${text.slice(0, 300)}`)
  let doc = JSON.parse(text)
  if (doc && doc.type === 'server-response') doc = doc.error !== undefined ? { ok: false, error: doc.error } : doc.result
  for (let depth = 0; depth < 4; depth += 1) {
    if (doc && doc.ok === false) throw new Error(`${method} 报错: ${JSON.stringify(doc.error ?? doc).slice(0, 400)}`)
    if (doc && doc.ok === true && doc.value !== undefined) doc = doc.value
  }
  return doc
}
let cookie = ''

// 工作区登记表的底账落在家目录 storages/workspace.json（global 段：已归档集合、置顶集合）。
// 归档在落盘之后才回执，所以归档一回、这里就是现行值；形态不对就停，别盲归。
function readRegistry() {
  let state
  try { state = JSON.parse(readFileSync(join(root, 'home/storages/workspace.json'), 'utf8')) }
  catch { state = null }
  const global = state && state.global
  if (!global || !Array.isArray(global.archivedSessionIds) || !Array.isArray(global.pinnedSessionIds)) {
    throw new Error('home/storages/workspace.json 里没有 global.archivedSessionIds / pinnedSessionIds——登记表的落盘形态变了，先看清再归档')
  }
  return global
}

// 事件日志里的「有过内容」：回合、人发的消息、助手的帧。任何一样在场就不算空白。
function hasContent(records) {
  for (const record of Array.isArray(records) ? records : []) {
    // session/events 的每条是 {type:'event', event:{type,seq,time,data}}，事件本体在 event 里。
    // （读历史一律走 session/events：rc.4 起 session/page 已弃用，DSH 0.4.0 移除。）
    const entry = record && record.type === 'event' && record.event ? record.event : record
    const type = String((entry && entry.type) || '')
    if (type === 'turn/start' || type === 'user/message' || type.startsWith('assistant/')) return type
  }
  return ''
}

const stamp = (ms) => new Date(ms).toLocaleString('zh-CN', { hour12: false })
const short = (id) => String(id).replace(/^session-/, '').slice(0, 12)

let exitCode = 2
try {
  const url = readFileSync(join(root, 'home/run/web-url.txt'), 'utf8').trim().split(/\r?\n/).filter(Boolean).at(-1)
  const code = curl(['-o', devNull, '-c', jar, '-L', '-w', '%{http_code}', url]).toString()
  if (code !== '200') throw new Error(`配对失败 HTTP ${code}（3094 没起，或 web-url.txt 里的启动令牌已随重启作废）`)
  // Netscape cookie 文件里 HttpOnly cookie 的行以 #HttpOnly_ 开头，不是注释。
  cookie = readFileSync(jar, 'utf8').split(/\r?\n/).map((line) => line.replace(/^#HttpOnly_/, ''))
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t')).filter((f) => f.length >= 7).map((f) => `${f[5]}=${f[6]}`).join('; ')

  // 工作区登记表的底账：已归档集合与置顶集合。置顶过的空白会话不动——归档会在同一次写入里
  // 顺手摘掉置顶，置顶是人有意为之的动作。
  const before = readRegistry()
  const archivedBefore = new Set(before.archivedSessionIds || [])
  const pinned = new Set(before.pinnedSessionIds || [])
  const live = (list) => list.filter((item) => item && item.blank === true && !item.parentSessionId && !archivedBefore.has(item.sessionId))
  const items = (rpc('session/list', { _request: {} }) || {}).items || []
  const children = items.filter((item) => item && item.blank === true && item.parentSessionId).length
  const roots = live(items)
  const running = roots.filter((item) => item.running === true)
  const pinnedBlanks = roots.filter((item) => pinned.has(item.sessionId))
  const ready = []
  const contentful = []
  for (const item of roots.filter((entry) => entry.running !== true && !pinned.has(entry.sessionId))) {
    let mark = ''
    try {
      const page = rpc('session/events', { request: { address: { kind: 'session', sessionId: item.sessionId }, maxMessages: 400 } })
      mark = hasContent(page && page.records)
    } catch (error) {
      mark = `读不出日志：${error instanceof Error ? error.message : String(error)}`
    }
    const row = { sessionId: item.sessionId, cwd: item.cwd || '', updatedAt: item.updatedAt, agentAvailable: item.agentAvailable === true }
    if (mark) contentful.push({ ...row, why: mark })
    else ready.push(row)
  }

  const archived = []
  const failed = []
  let confirmed = null
  if (doArchive) {
    for (const row of ready) {
      try { rpc('workspace/archiveSession', { request: { sessionId: row.sessionId } }); archived.push(row.sessionId) }
      catch (error) { failed.push({ ...row, error: error instanceof Error ? error.message : String(error) }) }
    }
    // 复核看底账：归进去的每一条都该出现在已归档集合里。
    const archivedAfter = new Set(readRegistry().archivedSessionIds || [])
    confirmed = archived.filter((id) => archivedAfter.has(id)).length
  }

  if (asJson) {
    console.log(JSON.stringify({ total: items.length, blankRoots: roots.length, blankChildren: children, ready, contentful, running, pinnedBlanks, archived, failed, confirmed }, null, 2))
  } else {
    const line = (row) => `  ${short(row.sessionId)}  ${stamp(row.updatedAt)}  ${row.agentAvailable ? '[挂着 agent]' : '            '}  ${row.cwd}${row.why ? `  ← ${row.why}` : ''}${row.error ? `  ← ${row.error}` : ''}`
    console.log(`会话共 ${items.length} 条；没归档过的空白根会话 ${roots.length} 条（另有空白子代理会话 ${children} 条，不动）`)
    console.log(`可归档 ${ready.length} 条（宿主标空白 + 日志零回合零消息）：`)
    for (const row of ready) console.log(line(row))
    console.log(`在跑、不动 ${running.length} 条：`)
    for (const row of running) console.log(line(row))
    console.log(`置顶过、不动 ${pinnedBlanks.length} 条：`)
    for (const row of pinnedBlanks) console.log(line(row))
    console.log(`宿主标了空白但日志里有内容、不动 ${contentful.length} 条：`)
    for (const row of contentful) console.log(line(row))
    if (doArchive) {
      console.log(`已归档 ${archived.length} 条；失败 ${failed.length} 条`)
      for (const row of failed) console.log(line(row))
      console.log(`复核：其中 ${confirmed} 条已在宿主的已归档集合里`)
    } else if (ready.length) {
      console.log('（只列不动。要归档：node scripts/blank-sessions.mjs --archive）')
    }
  }
  exitCode = doArchive && (failed.length > 0 || confirmed !== archived.length) ? 1 : 0
} catch (error) {
  console.error(`中断：${error instanceof Error ? error.message : String(error)}`)
} finally {
  try { rmSync(work, { recursive: true, force: true }) } catch { /* 临时目录清理失败不影响结果 */ }
}
process.exitCode = exitCode
