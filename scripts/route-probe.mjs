#!/usr/bin/env node
// route-probe.mjs — 3094 宿主上「一条对话路由到底通不通」的最小探针：建会话 → 选模型 → 发一句话
// → 等收口 → 读事件日志 → 打印出话或失败原因 → 归档会话。
//
//   node scripts/route-probe.mjs <provider> <model> [prompt]   走一条路由发一句话
//   选项：--preset <id>        会话预设（缺省=会话默认预设 standard）
//         --cwd <dir>          会话工作区目录（session/create 的 cwd，与 workspaceId 互斥；
//                              缺省落默认工作区）——验工作区级播种/规范块刷新用
//         --effort <level>     推理档（随 session/selectModel 一并下发）
//         --timeout-ms <n>     等收口上限（缺省 180000；到点如实报 timeout）
//         --keep               探针会话不归档（留着到界面上看）
//         --json               另存完整事件记录到系统临时目录并打印路径
//   node scripts/route-probe.mjs --archive <sessionId>...       归档若干探针会话（清理 --keep 留下的）
//
// 来历（2026-12-22，「No API key for provider: whirl」）：host-smoke / panel-smoke 盖的是插件
// 宿主半边，路由这一层（补丁里的路由档案 → dsh-llm-pi-ai → pi-ai → 引擎）此前没有量具——whirl /
// herdsman 两条自托管路由 12-13 上线当天只验了引擎直连，路由本身从没被真实对话走过，九天后才被
// 用户踩到。验路由改动（补丁里的路由行、引擎端口、鉴权）一律先跑它：修前复现、修后对照。
//
// 读法：
// - 失败认 turn/end 的 reason.kind === "error"（助手尝试帧 assistant/attempt 里同一条带 code）；
//   出话认 assistant/attempt 流里的文本块。两者都在 session/events 读回的事件日志里，不看
//   session/wait 的输出窗口（它只带助手消息，失败时是空的）。
// - 「实际选型」打印的是会话记下的 model/selection，与会话头预设默认可能不同，以它为准。
//
// 注意：
// - 这是真发：会在会话默认工作区留一个探针会话（默认跑完即归档），模型真的会答一句话。
// - session/selectModel 选完会顺手把默认模型写回 profile 补丁（界面里选模型也是这条路），
//   所以探针开跑前记下默认、跑完在同一会话里选回去、等到落盘再退——默认模型不动。没还原成功
//   退出码 2 并点名。2026-12-22 首版没做这一步，一次对照把用户默认从 whirl 改成了 herdsman。
// - 配对用 home/run/web-url.txt 里的启动令牌；cookie 只落系统临时目录、跑完即删，全程不打印
//   令牌与 cookie 名。curl 失败只报退出码与 HTTP 状态。
// - 带中文的提示词别经命令行传（Git Bash 会按代码页转码），缺省提示词写在本文件里。
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.env.GAEA_HOST_BASE || 'http://127.0.0.1:3094'
const devNull = process.platform === 'win32' ? 'NUL' : '/dev/null'
const DEFAULT_PROMPT = '只回复两个字：好的。不要调用任何工具。'

const work = mkdtempSync(join(tmpdir(), 'gaea-route-probe-'))
const jar = join(work, 'jar')
let cookie = ''

const require = createRequire(join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))
const yaml = require('yaml')
const parseYaml = (text) => yaml.parse(text, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })

// 当前默认模型：profile 补丁的 agent-default-model 条目，home 层同名条目若在场则它说了算。
function currentDefault() {
  let found = null
  for (const file of ['home/profiles/web/cordis.patch.yml', 'home/cordis.patch.yml']) {
    let rows
    try { rows = parseYaml(readFileSync(join(root, file), 'utf8')) || [] } catch { continue }
    const row = Array.isArray(rows) ? rows.find((e) => e && e.id === 'agent-default-model') : undefined
    if (row && row.config && row.config.provider && row.config.model) {
      found = { provider: row.config.provider, model: row.config.model }
      if (row.config.reasoningEffort !== undefined && row.config.reasoningEffort !== null) found.reasoningEffort = String(row.config.reasoningEffort)
    }
  }
  return found
}
const sameSelection = (a, b) => !!a && !!b && a.provider === b.provider && a.model === b.model
  && (a.reasoningEffort ?? '') === (b.reasoningEffort ?? '')
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
// 轮询到条件成立或超时；返回是否成立。
function settle(predicate, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (!predicate() && Date.now() < deadline) sleep(400)
  return predicate()
}

const curl = (args) => {
  try { return execFileSync('curl', ['-s', ...args], { maxBuffer: 64 * 1024 * 1024 }) }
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

function rpc(method, request) {
  const bodyFile = join(work, 'body.json')
  writeFileSync(bodyFile, JSON.stringify({ type: 'client-request', rpcId: 'route-probe', method, payload: { args: { request } } }))
  const raw = curl(['-b', cookie, '-X', 'POST', `${base}/api/${method}`, '-H', 'content-type: application/json',
    '--data-binary', '@' + bodyFile, '-w', '\n%{http_code}']).toString()
  const cut = raw.lastIndexOf('\n')
  const status = raw.slice(cut + 1).trim()
  const text = raw.slice(0, cut)
  if (status !== '200') throw new Error(`${method} HTTP ${status}: ${text.slice(0, 300)}`)
  // 信封两层：网关 {type:'server-response',result|error} 里再包 Remote 层 {ok:true,value}；
  // 失败 {ok:false,error:{code,message,...}}。
  let doc = JSON.parse(text)
  if (doc && doc.type === 'server-response') doc = doc.error !== undefined ? { ok: false, error: doc.error } : doc.result
  for (let depth = 0; depth < 4; depth += 1) {
    if (doc && doc.ok === false) throw new Error(`${method} 报错: ${JSON.stringify(doc.error ?? doc).slice(0, 400)}`)
    if (doc && doc.ok === true && doc.value !== undefined) doc = doc.value
  }
  return doc
}

const argv = process.argv.slice(2)
const flags = { preset: '', cwd: '', effort: '', timeoutMs: 180_000, keep: false, json: false }
const positional = []
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i]
  if (arg === '--keep') flags.keep = true
  else if (arg === '--json') flags.json = true
  else if (arg === '--preset') flags.preset = argv[++i] || ''
  else if (arg === '--cwd') flags.cwd = argv[++i] || ''
  else if (arg === '--effort') flags.effort = argv[++i] || ''
  else if (arg === '--timeout-ms') flags.timeoutMs = Number(argv[++i]) || 180_000
  else positional.push(arg)
}
const [provider, model, promptArg] = positional
const prompt = promptArg || DEFAULT_PROMPT

if (argv[0] === '--archive') {
  const ids = argv.slice(1).filter(Boolean)
  if (ids.length === 0) { console.error('用法: node scripts/route-probe.mjs --archive <sessionId>...'); rmSync(work, { recursive: true, force: true }); process.exit(2) }
  // 退出码先记账、清理完再退：别在 try 里 process.exit——它不走 finally，cookie 罐会留在临时目录。
  let code = 2
  try {
    pair()
    cookie = cookieHeader()
    for (const id of ids) { rpc('workspace/archiveSession', { sessionId: id }); console.log(`已归档 ${id}`) }
    code = 0
  } catch (error) {
    console.error(`归档中断：${error instanceof Error ? error.message : String(error)}`)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
  process.exit(code)
}
if (!provider || !model) {
  console.error('用法: node scripts/route-probe.mjs <provider> <model> [prompt] [--preset <id>] [--effort <level>] [--timeout-ms <n>] [--keep] [--json]')
  console.error('      node scripts/route-probe.mjs --archive <sessionId>...')
  rmSync(work, { recursive: true, force: true })
  process.exit(2)
}

// 事件日志里与本探针有关的几样：实际选型、助手文本（含用量与首块时延）、收口时的失败、重试次数。
// 成功 = assistant/message（data.message.content[].text，data.stream 记流块）+ turn/end reason.kind
// "completed"；失败 = turn/end reason.kind "error"（data.reason.error.message/code，助手尝试帧
// assistant/attempt 的 finish 块里同一条带 code）。
function summarize(records) {
  let selection = ''
  let failure = ''
  let failureCode = ''
  let usage = ''
  let retries = 0
  let firstBlockMs = null
  let turnStart = null
  const texts = []
  const types = []
  for (const record of records) {
    // session/events 的每条是 {type:'event', event:{type,seq,time,data}}，事件本体在 event 里。
    // （读历史一律走 session/events：rc.4 起 session/page 已弃用，DSH 0.4.0 移除。）
    const entry = record && record.type === 'event' && record.event ? record.event : record
    if (!entry || typeof entry !== 'object') continue
    const type = String(entry.type || '?')
    types.push(type)
    const data = entry.data
    if (type === 'model/selection') selection = JSON.stringify(data)
    if (type === 'turn/start' && typeof entry.time === 'number') turnStart = entry.time
    if (type === 'llm/retry-started') retries += 1
    if (type === 'turn/end' && data && data.reason && data.reason.kind === 'error') {
      failure = (data.reason.error && data.reason.error.message) || JSON.stringify(data.reason)
      failureCode = (data.reason.error && data.reason.error.code) || ''
    }
    const stream = data && Array.isArray(data.stream) ? data.stream : []
    for (const item of stream) {
      if (!item || typeof item !== 'object') continue
      if (item.type === 'text-chunks') {
        if (firstBlockMs === null && typeof item.time0 === 'number' && turnStart !== null) firstBlockMs = item.time0 - turnStart
        for (const text of Array.isArray(item.texts) ? item.texts : []) if (typeof text === 'string') texts.push(text)
      }
      const chunk = item.chunk
      if (!chunk) continue
      if (chunk.type === 'text' && typeof chunk.text === 'string') texts.push(chunk.text)
      else if (chunk.type === 'text_end' && typeof chunk.content === 'string' && texts.length === 0) texts.push(chunk.content)
      else if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'error' && !failure) {
        failure = (chunk.reason.failure && chunk.reason.failure.message) || JSON.stringify(chunk.reason)
        failureCode = (chunk.reason.failure && chunk.reason.failure.code) || ''
      }
    }
    if (type === 'assistant/message' && data && data.message && Array.isArray(data.message.content)) {
      // 成功帧的正文是权威的；流块只为算时延，不重复进正文。
      texts.length = 0
      for (const part of data.message.content) if (part && part.type === 'text' && typeof part.text === 'string') texts.push(part.text)
      if (data.usage) usage = `入 ${data.usage.inputTokens} / 出 ${data.usage.outputTokens} tok`
    }
  }
  return { selection, failure, failureCode, answer: texts.join('').trim(), usage, retries, firstBlockMs, types: [...new Set(types)] }
}

const target = { provider, model, ...flags.effort ? { reasoningEffort: flags.effort } : {} }
let sessionId = ''
let previous = null
let exitCode = 1
try {
  pair()
  cookie = cookieHeader()

  previous = currentDefault()
  if (!previous) throw new Error('读不到当前默认模型（补丁里没有 agent-default-model 条目）——选模型会改写默认模型，不还原不能跑')

  const created = rpc('session/create', {
    ...(flags.cwd ? { cwd: flags.cwd } : {}),
    ...(flags.preset ? { agentPreset: flags.preset } : {}),
  })
  sessionId = created.sessionId
  if (!sessionId) throw new Error(`session/create 没回 sessionId: ${JSON.stringify(created).slice(0, 200)}`)
  console.log(`会话 ${sessionId}${created.agentPreset ? `（预设 ${created.agentPreset}）` : ''}`)

  const selected = rpc('session/selectModel', { sessionId, ...target })
  console.log(`选型 ${JSON.stringify(selected.selected || selected)}`)
  if (!sameSelection(previous, target)) {
    // 等这次的默认落盘再往下走，免得还原写与它撞车（落盘失败不影响探针，收尾核实的是还原）。
    settle(() => sameSelection(currentDefault(), target), 10_000)
  }

  const started = Date.now()
  rpc('session/prompt', { requestId: `probe-${randomUUID()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: prompt }] })

  let reason = ''
  while (reason !== 'idle' && reason !== 'input-required' && Date.now() - started < flags.timeoutMs) {
    const left = flags.timeoutMs - (Date.now() - started)
    reason = rpc('session/wait', { sessionId, timeoutMs: Math.max(1, Math.min(15_000, left)) }).reason
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1)

  const page = rpc('session/events', { address: { kind: 'session', sessionId }, maxMessages: 400 })
  const records = Array.isArray(page && page.records) ? page.records : []
  if (flags.json) {
    const out = join(work, 'records.json')
    writeFileSync(out, JSON.stringify(records, null, 2))
    console.log(`完整记录 ${out}`)
  }
  const { selection, failure, failureCode, answer, usage, retries, firstBlockMs, types } = summarize(records)
  console.log(`收口 reason=${reason || 'timeout'} 用时 ${elapsed}s 事件 ${records.length} 条${retries ? ` 重试 ${retries} 次` : ''}`)
  if (selection) console.log(`实际选型 ${selection}`)
  if (types.length) console.log(`事件类型 ${types.join(' / ')}`)
  if (answer) console.log(`出话 ${JSON.stringify(answer.slice(0, 300))}${usage ? `（${usage}` : ''}`)
  if (firstBlockMs !== null) console.log(`首块 ${firstBlockMs} ms（turn/start → 首个文本块）`)

  if (reason !== 'idle' && reason !== 'input-required') {
    console.log(`路由 ${provider}/${model} → ${reason === 'input-required' ? '等输入' : '超时未收口'}（--keep --json 看现场）`)
    exitCode = 1
  } else if (failure) {
    console.log(`路由 ${provider}/${model} → 失败：${failure}${failureCode ? `（${failureCode}）` : ''}`)
    exitCode = 1
  } else if (answer) {
    console.log(`路由 ${provider}/${model} → 通`)
    exitCode = 0
  } else {
    console.log(`路由 ${provider}/${model} → 收口了但未出话也未报错（--keep --json 看现场）`)
    exitCode = 1
  }
} catch (error) {
  console.error(`探针中断：${error instanceof Error ? error.message : String(error)}`)
  exitCode = 2
} finally {
  if (sessionId && previous && !sameSelection(previous, target)) {
    const label = `${previous.provider}/${previous.model}`
    try {
      // 归档前还原：selectModel 要会话还在。
      rpc('session/selectModel', { sessionId, ...previous })
      if (!settle(() => sameSelection(currentDefault(), previous), 15_000)) throw new Error('等了 15 秒补丁里没见它落盘')
      console.log(`默认模型已还原为 ${label}`)
    } catch (error) {
      console.error(`默认模型没能还原为 ${label}（现在是 ${JSON.stringify(currentDefault())}）：${error instanceof Error ? error.message : String(error)}`)
      exitCode = 2
    }
  }
  if (sessionId && !flags.keep) {
    try {
      rpc('workspace/archiveSession', { sessionId })
      console.log('探针会话已归档（--keep 可保留）')
    } catch (error) {
      console.error(`归档失败（会话 ${sessionId} 留在默认工作区）：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  // --json 留着记录文件，但 cookie 罐无论如何都删。
  rmSync(jar, { force: true })
  if (!flags.json) rmSync(work, { recursive: true, force: true })
}
process.exit(exitCode)
