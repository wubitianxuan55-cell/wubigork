#!/usr/bin/env node
// gaea-selfevo-probe.mjs — ai_feedback 真机探针（2026-12-25，自我进化采集件；2027-01-01 随插件改名）：
//   1. 建会话发一句话，要求模型调 ai_feedback 提交一条探针反馈（detail 里故意埋
//      sk- 假密钥验脱敏），等收口，读答案；
//   2. 扫反馈池 model/ 目录，验新条目落盘：字段齐、上下文程序附带、假密钥已换 [REDACTED]；
//   3. 归档探针会话。全程不选模型（走会话预设默认绑定），不碰默认模型写回。
//
// 装载判据说明（2026-12-25 实证）：pluginManager/listPlugins 列的是插件页 UI 组件，
// 宿主半边-only 的 bundle（gaea-selfevo / gaea-speech 同形）不进那张表——装载看启动
// 日志的 [gaea-selfevo] applied 行，注册看模型真调到工具（本探针的硬证据是落盘）。
//
// 用法：node scripts/gaea-selfevo-probe.mjs [--subagent] [--timeout-ms n] [--keep]
//   --subagent  走子代理档：让主代理派一个子代理去调 ai_feedback（验父子代理链路
//               与根会话归属），其余同默认档。
//   --keep  探针会话不归档（留到界面上看）；默认跑完即归档。
// 读法：退出码 0=全链通；1=落盘/脱敏有一项没过；2=宿主探针失败。
// 注意：这是真发——会花一次云端模型调用（约 1 分钱内），会话默认工作区留一条
// 已归档的探针会话记录。

import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const work = mkdtempSync(join(tmpdir(), 'gaea-selfevo-probe-'))
const jar = join(work, 'cookies.txt')
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const base = 'http://127.0.0.1:3094'

const flags = { timeoutMs: 180_000, keep: false, subagent: false }
for (const a of process.argv.slice(2)) {
  if (a === '--keep') flags.keep = true
  else if (a === '--subagent') flags.subagent = true
  else if (a.startsWith('--timeout-ms=')) flags.timeoutMs = Number(a.slice('--timeout-ms='.length)) || flags.timeoutMs
}

let cookie = ''
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const curl = (args) => {
  try { return execFileSync('curl', ['-s', ...args], { maxBuffer: 64 * 1024 * 1024 }) }
  catch (error) { throw new Error(`curl 退出码 ${error.status}（HTTP ${String(error.stdout || '').trim().slice(-3)}）`) }
}
function pair() {
  const url = readFileSync(join(root, 'home/run/web-url.txt'), 'utf8').trim().split(/\r?\n/).filter(Boolean).at(-1)
  const code = curl(['-o', devNull, '-c', jar, '-L', '-w', '%{http_code}', url]).toString()
  if (code !== '200') throw new Error(`配对失败 HTTP ${code}（3094 没起，或 web-url.txt 启动令牌已随重启作废）`)
}
function cookieHeader() {
  const lines = readFileSync(jar, 'utf8').split(/\r?\n/).map((l) => l.replace(/^#HttpOnly_/, ''))
    .filter((l) => l && !l.startsWith('#'))
  return lines.map((l) => l.split('\t')).filter((f) => f.length >= 7).map((f) => `${f[5]}=${f[6]}`).join('; ')
}
function rpcArgs(method, args) {
  const bodyFile = join(work, 'body.json')
  writeFileSync(bodyFile, JSON.stringify({ type: 'client-request', rpcId: 'feedback-probe', method, payload: { args } }))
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
/** 会话族方法：request 对象壳。 */
const rpc = (method, request) => rpcArgs(method, { request })

const POOL = join(root, 'home', 'storages', 'gaea-selfevo', 'model')
const PROMPT = '请调用 ai_feedback 工具提交一条反馈，参数照给：'
  + 'title=「探针自检：采集件真机验证」；'
  + 'detail=「这是 gaea-selfevo 采集件的真机自检反馈。假密钥应被脱敏：sk-probe1234567890abcdef。'
  + '现象：工具链路验证；期望：本条落盘且密钥被换成 [REDACTED]。」；'
  + 'target=tool；targetName=ai_feedback；kind=other；severity=low。'
  + '提交完成后只回复提交结果原文，不要做别的。'
const PROMPT_SUBAGENT = '请派一个子代理（subagent/delegation），让子代理调用 ai_feedback 工具提交一条反馈，参数照给：'
  + 'title=「子代理链路探针」；'
  + 'detail=「子代理提交链路验证：父代理派发、子代理调用、根会话归属应记录在 context.rootSessionId。」；'
  + 'target=tool；targetName=ai_feedback；kind=other；severity=low。'
  + '子代理完成后只回复它的提交结果原文，不要做别的。'

let sessionId = ''
let exitCode = 1
try {
  pair()
  cookie = cookieHeader()

  {
    // ── 真实一轮：要求模型调 ai_feedback ─────────────────────────
    const created = rpc('session/create', {})
    sessionId = created.sessionId
    if (!sessionId) throw new Error(`session/create 没回 sessionId: ${JSON.stringify(created).slice(0, 200)}`)
    console.log(`会话 ${sessionId}（预设 ${created.agentPreset || '默认'}）`)

    const started = Date.now()
    const prompt = flags.subagent ? PROMPT_SUBAGENT : PROMPT
    rpc('session/prompt', { requestId: `fbprobe-${randomUUID()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: prompt }] })
    let reason = ''
    while (reason !== 'idle' && reason !== 'input-required' && Date.now() - started < flags.timeoutMs) {
      const left = flags.timeoutMs - (Date.now() - started)
      reason = rpc('session/wait', { sessionId, timeoutMs: Math.max(1, Math.min(15_000, left)) }).reason
    }
    const elapsed = ((Date.now() - started) / 1000).toFixed(1)

    const page = rpc('session/events', { address: { kind: 'session', sessionId }, maxMessages: 400 })
    const records = Array.isArray(page?.records) ? page.records : []
    const toolHit = records.some((r) => JSON.stringify(r ?? {}).includes('ai_feedback'))
    const texts = []
    for (const r of records) {
      const m = r?.data?.message
      if (r?.type === 'assistant/message' && m && Array.isArray(m.content)) {
        for (const part of m.content) if (part?.type === 'text' && part.text) texts.push(part.text)
      }
    }
    const answer = texts.join('').trim()
    console.log(`收口 reason=${reason || 'timeout'} 用时 ${elapsed}s 事件 ${records.length} 条${toolHit ? '，事件流见到 ai_feedback' : '，事件流未见 ai_feedback'}`)
    if (answer) console.log(`出话 ${JSON.stringify(answer.slice(0, 240))}`)
    if (reason !== 'idle' && reason !== 'input-required') { console.error('未收口'); exitCode = 1 }

    // ── 3. 池文件核验 ────────────────────────────────────────────
    sleep(600)
    let names = []
    try { names = readdirSync(POOL).filter((n) => n.endsWith('.json') && !n.endsWith('.tmp')) } catch { /* 目录还没建 */ }
    if (!names.length) { console.error('池里没有任何条目——提交没落盘'); exitCode = 1 }
    else {
      let newest = null
      for (const n of names) {
        try {
          const item = JSON.parse(readFileSync(join(POOL, n), 'utf8'))
          if (!newest || String(item.createdAt) > String(newest.createdAt)) newest = item
        } catch { /* 坏文件跳过 */ }
      }
      const wantTitle = flags.subagent ? '子代理链路探针' : '探针自检：采集件真机验证'
      if (!newest || newest.title !== wantTitle) {
        console.error(`池里最新条目不是本探针的（期望「${wantTitle}」）：${JSON.stringify(newest).slice(0, 200)}`)
        exitCode = 1
      } else {
        const leak = JSON.stringify(newest).includes('sk-probe1234567890abcdef')
        const redacted = JSON.stringify(newest).includes('[REDACTED]')
        console.log(`落盘 ${newest.id}：target=${newest.target} targetName=${newest.targetName || '-'} kind=${newest.kind} severity=${newest.severity} origin=${newest.origin} occurrences=${newest.occurrences}`)
        console.log(`上下文附带：preset=${newest.context.preset || '-'} sessionId=${(newest.context.sessionId || '-').slice(0, 18)}… rootSessionId=${(newest.context.rootSessionId || '-').slice(0, 18)}… model=${newest.context.model || '-'}`)
        if (leak) { console.error('脱敏失败：假密钥原文还在落盘文件里'); exitCode = 1 }
        else if (!redacted && !flags.subagent) { console.error('没见到 [REDACTED]——脱敏形同虚设'); exitCode = 1 }
        else { if (!flags.subagent) console.log('脱敏 ok：假密钥已换 [REDACTED]'); if (exitCode === 1) exitCode = 0 }
      }
    }
  }
} catch (error) {
  console.error(`探针中断：${error instanceof Error ? error.message : String(error)}`)
  exitCode = 2
} finally {
  if (sessionId && !flags.keep) {
    try { rpc('workspace/archiveSession', { sessionId }); console.log(`已归档 ${sessionId}`) } catch { /* 归档失败不影响结论 */ }
  }
  rmSync(work, { recursive: true, force: true })
}
process.exit(exitCode)
