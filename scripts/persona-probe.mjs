#!/usr/bin/env node
// persona-probe.mjs — persona 补丁改动的活体量具：真开一个指定预设的会话，让模型从自己的系统提示里
// 原样背出目标段落，核对关键短语在不在——钉死「补丁改了、静默重组了、但新会话没拿到」这条静默链
// （dsh-hmr 的重组成功时不打任何日志，补丁守门只验文件结构，都到不了模型上下文这一层）。
//
//   node scripts/persona-probe.mjs --preset <id> --needle <段落开头词> --expect <短语,短语,…>
//                                  [--cwd <dir>] [--timeout-ms <n>] [--keep] [--json]
//
// 例：node scripts/persona-probe.mjs --preset proposal --needle 构图纪律 --expect 删减至上,节点超 9 个
//
// 读法：
// - 出话是模型逐字背出的段落原文（要求从 needle 开头整段输出到下一个加粗段落之前）。--expect 逐条
//   在出话里找，缺哪条点哪条；needle 本身不在出话里 = 段落根本没进系统提示 = 改动没送达。
// - 假阴性自查：若只缺个别短语，先看出话是不是被截断（模型只背了半段）——把出话长度与段落实际长度
//   对一下，别急着判「没送达」。真没送达的形态是出话为空、模型明说找不到、或背出的文本不含 needle。
//
// 注意：
// - 这是真发：会真开一个会话、真花一次模型回合（默认模型在跑才通），跑完默认归档（--keep 留现场）。
//   不做 session/selectModel——用户的默认模型不动。
// - 配对与 cookie 同 route-probe：home/run/web-url.txt 启动令牌，罐落系统临时目录跑完即删。
// - 带中文的参数经命令行传（Git Bash 代码页转码）在本机实测可用，但短语里别带逗号（--expect 按逗号切分）。
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const base = process.env.GAEA_HOST_BASE || 'http://127.0.0.1:3094'
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const work = mkdtempSync(join(tmpdir(), 'gaea-persona-probe-'))
const jar = join(work, 'jar')
let cookie = ''

const argv = process.argv.slice(2)
const flags = { preset: '', cwd: '', needle: '', expect: [], timeoutMs: 180_000, keep: false, json: false }
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i]
  if (arg === '--keep') flags.keep = true
  else if (arg === '--json') flags.json = true
  else if (arg === '--preset') flags.preset = argv[++i] || ''
  else if (arg === '--cwd') flags.cwd = argv[++i] || ''
  else if (arg === '--needle') flags.needle = argv[++i] || ''
  else if (arg === '--expect') flags.expect = (argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean)
  else if (arg === '--timeout-ms') flags.timeoutMs = Number(argv[++i]) || 180_000
}
if (!flags.preset || !flags.needle) {
  console.error('用法: node scripts/persona-probe.mjs --preset <id> --needle <段落开头词> --expect <短语,短语,…> [--cwd <dir>] [--timeout-ms <n>] [--keep] [--json]')
  rmSync(work, { recursive: true, force: true })
  process.exit(2)
}
const PROMPT = `请只做这一件事：在你的系统提示里找到以「${flags.needle}」开头的加粗段落，从该段开头原样逐字输出整段（到下一个加粗段落开始前为止，不要改写、不要总结、不要省略），不要调用任何工具。`

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const curl = (args) => {
  try { return execFileSync('curl', ['-s', ...args], { maxBuffer: 64 * 1024 * 1024 }) }
  catch (error) { throw new Error(`curl 退出码 ${error.status}（HTTP ${String(error.stdout || '').trim().slice(-3)}）`) }
}
function pair() {
  const url = readFileSync(join(root, 'home/run/web-url.txt'), 'utf8').trim().split(/\r?\n/).filter(Boolean).at(-1)
  const code = curl(['-o', devNull, '-c', jar, '-L', '-w', '%{http_code}', url]).toString()
  if (code !== '200') throw new Error(`配对失败 HTTP ${code}（3094 没起，或启动令牌已随重启作废）`)
}
function cookieHeader() {
  const lines = readFileSync(jar, 'utf8').split(/\r?\n/).map((l) => l.replace(/^#HttpOnly_/, ''))
    .filter((l) => l && !l.startsWith('#'))
  return lines.map((l) => l.split('\t')).filter((f) => f.length >= 7).map((f) => `${f[5]}=${f[6]}`).join('; ')
}
function rpc(method, request) {
  const bodyFile = join(work, 'body.json')
  writeFileSync(bodyFile, JSON.stringify({ type: 'client-request', rpcId: 'persona-probe', method, payload: { args: { request } } }))
  const raw = curl(['-b', cookie, '-X', 'POST', `${base}/api/${method}`, '-H', 'content-type: application/json',
    '--data-binary', '@' + bodyFile, '-w', '\n%{http_code}']).toString()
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

let sessionId = ''
let exitCode = 1
try {
  pair()
  cookie = cookieHeader()
  const created = rpc('session/create', { ...(flags.cwd ? { cwd: flags.cwd } : {}), ...(flags.preset ? { agentPreset: flags.preset } : {}) })
  sessionId = created.sessionId
  if (!sessionId) throw new Error(`session/create 没回 sessionId: ${JSON.stringify(created).slice(0, 200)}`)
  console.log(`探针会话 ${sessionId}（预设 ${created.agentPreset || flags.preset}）`)

  const started = Date.now()
  rpc('session/prompt', { requestId: `probe-${randomUUID()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: PROMPT }] })
  let reason = ''
  while (reason !== 'idle' && reason !== 'input-required' && Date.now() - started < flags.timeoutMs) {
    const left = flags.timeoutMs - (Date.now() - started)
    reason = rpc('session/wait', { sessionId, timeoutMs: Math.max(1, Math.min(15_000, left)) }).reason
  }
  console.log(`收口 reason=${reason || 'timeout'} 用时 ${((Date.now() - started) / 1000).toFixed(1)}s`)

  const page = rpc('session/events', { address: { kind: 'session', sessionId }, maxMessages: 400 })
  const records = Array.isArray(page && page.records) ? page.records : []
  let answer = ''
  for (const record of records) {
    const entry = record && record.type === 'event' && record.event ? record.event : record
    if (entry && entry.type === 'assistant/message' && entry.data && entry.data.message && Array.isArray(entry.data.message.content)) {
      answer = entry.data.message.content.filter((p) => p && p.type === 'text' && typeof p.text === 'string').map((p) => p.text).join('').trim()
    }
  }
  console.log(`出话（${answer.length} 字）${JSON.stringify(answer.slice(0, 300))}`)
  if (flags.json) {
    const out = join(work, 'records.json')
    writeFileSync(out, JSON.stringify(records, null, 2))
    console.log(`完整记录 ${out}`)
  }
  if (reason !== 'idle' && reason !== 'input-required') {
    console.log(`未收口（${reason === 'input-required' ? '等输入' : '超时'}）——改没送达没法判，先看会话现场`)
  } else if (!answer.includes(flags.needle)) {
    console.log(`判定：未送达——出话里没有「${flags.needle}」，段落没进系统提示（补丁守门只验文件，这一步才是真到达）`)
  } else {
    const missing = flags.expect.filter((e) => !answer.includes(e))
    if (missing.length === 0) {
      console.log('判定：已送达——模型从系统提示原样背出目标段落，全部关键短语在场')
      exitCode = 0
    } else {
      console.log(`判定：部分到达——缺 ${JSON.stringify(missing)}。先对照出话长度与段落实际长度排除截断假阴性，再判没送达`)
    }
  }
} catch (error) {
  console.error(`探针中断：${error instanceof Error ? error.message : String(error)}`)
} finally {
  if (sessionId && !flags.keep) {
    try { cookie = cookieHeader(); rpc('workspace/archiveSession', { sessionId }); console.log(`已归档 ${sessionId}`) }
    catch (e) { console.error(`归档失败（手动处理）：${sessionId} — ${e instanceof Error ? e.message : String(e)}`) }
  } else if (sessionId) {
    console.log(`会话保留在界面上（--keep）：${sessionId}`)
  }
  rmSync(work, { recursive: true, force: true })
}
process.exit(exitCode)
