// CLI 席执行器 —— spawn + JSON-lines 流解析 + 增量落盘回调 + 续接（批 1）。
//
// 解析契约蒸馏自 V4 runner.go / seatguard.go（本机 codex-cli 0.165 与桌面端
// zcode.cjs 实锤事件族）：
//   codex exec --json：
//     {"type":"thread.started","thread_id":…}        → 引擎会话 ID（续接凭证）
//     {"type":"item.completed","item":{"type":"agent_message","text":…}} → 权威全文
//     {"type":"turn.completed","usage":{"input_tokens","cached_input_tokens","output_tokens"}} → 完成门+账目
//   zcode（stream-json）：
//     {"type":"session","sessionId":…} / {"type":"result","sessionId":…} → 会话 ID
//     payload.kind="text_delta" + payload.delta      → 直播增量
//     type="turn.completed"（或旧信封 payload.kind）+ payload.response → 权威全文
//     {"type":"status","phase":"step_end","usage":{…}} → 步账
//
// grok 通道（2026-12-18 打通）：官方 Grok Build CLI（xai-org/grok-build——与桌面应用
// 同款 agent harness 的官方无头面，装 ~/.grok/bin）。引擎通道优先；CLI 缺位/未鉴权时
// 回落 xAI API（grok 席原有回落口）。此前 spike 的「桌面引擎自起 + 命名管道 RPC」路线
// 撤销——官方 CLI 就是同一 harness 的正规打包（daemon.log 里的 agent harness 与 CLI
// 同源），无需逆向桌面应用的私有管道协议。
//
// zcode 通道（2026-12-17 定稿，双通道）：
//   CLI   → 种子会话续接（GAEA_PANTHEON_ZCODE_SEED_SESSION 给出 TUI 里 /model 建好的
//           sess_…，席位每轮 --resume 它）；没配种子则走直连。
//   直连  → Z.ai anthropic-messages 端点直供 GLM（grok 席同款「引擎通道不通走 API 回落」
//           先例）。上游 CLI 0.18.4 无头选模是硬缺口：--prompt 与 app-server 同墙——
//           standalone 模式 Provider Registry 恒空（个人 provider 规则不装载，控针
//           work/zc-probe2–9 存档），send 的 modelSelection 参数也过不了注册表校验。
//           Key 用桌面端 ZCode 已配的 GLM Key（~/.zcode/v2/config.json builtin:zai），
//           或 env GAEA_PANTHEON_ZCODE_API_KEY / GAEA_PANTHEON_ZCODE_API 覆盖。

import { spawn } from 'node:child_process'
import { writeFileSync, mkdirSync, existsSync, rmSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { clampRunes, LIMITS } from './brief.js'
import { isScript, resolveOnPath, zcodeEntryCandidates, zcodePersonalProvider, zcodeBuiltinProvider, zcodeApiConfig, zcodeSeedSession, grokExe, grokAuthState } from './seats.js'

export const DEFAULT_ROUND_TIMEOUT_MS = 10 * 60 * 1000

const cmdJoin = (exe, args) => [exe, ...args.map((a) => /[\s"]/i.test(a) ? '"' + String(a).replace(/"/g, '""') + '"' : a)].join(' ')

/** 起 CLI 进程：.cmd/.bat 包 cmd /d /s /c（Node 直接 spawn 脚本会 EINVAL）。 */
function startProcess(exe, args, { cwd, env, stdin }) {
  const useScript = isScript(exe)
  const child = useScript
    ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmdJoin(exe, args)], { cwd, env, windowsHide: true, windowsVerbatimArguments: true })
    : spawn(exe, args, { cwd, env, windowsHide: true })
  if (stdin != null && child.stdin) {
    child.stdin.on('error', () => { /* EPIPE：进程提前退出属正常 */ })
    child.stdin.end(stdin, 'utf8')
  } else if (child.stdin) {
    child.stdin.end()
  }
  return child
}

// ── 流式解析状态机（codex / zcode 共用骨架） ──

function makeStreamState() {
  return {
    text: '',            // 权威全文（收尾事件优先）
    deltaReassembly: '', // 逐段增量重装（收尾缺失时的兜底）
    engineSessionId: '',
    usage: { steps: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 },
    completed: false,
    failed: false,
    failReason: '',
    rawTail: '',         // 原始输出尾部环（事件全对不上时救场用）
    sawDelta: false,
  }
}

const asStr = (v) => (typeof v === 'string' ? v : '')
const asInt = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0 }

function applyEvent(st, obj, onDelta) {
  const type = asStr(obj.type).toLowerCase()
  const payload = obj.payload && typeof obj.payload === 'object' ? obj.payload : null
  const payloadKind = payload ? asStr(payload.kind).toLowerCase() : ''

  // 会话 ID（zcode：session/result；codex：thread.started）
  if (type === 'session' || type === 'result') {
    const id = asStr(obj.sessionId) || asStr(payload?.sessionId)
    if (id) st.engineSessionId = id
  }
  if (type === 'thread.started') {
    const id = asStr(obj.thread_id)
    if (id) st.engineSessionId = id
  }

  // 直播增量（zcode text_delta；其余通道常见 delta 键名一并认）
  if (payloadKind === 'text_delta') {
    const delta = asStr(payload.delta)
    if (delta) {
      st.sawDelta = true
      st.deltaReassembly += delta
      if (onDelta) onDelta(delta)
    }
  }

  // 步账（zcode status/step_end）
  if (type === 'status' && asStr(obj.phase).toLowerCase() === 'step_end') {
    const u = obj.usage && typeof obj.usage === 'object' ? obj.usage : null
    if (u) {
      st.usage.steps += 1
      st.usage.inputTokens += asInt(u.inputTokens)
      st.usage.cacheReadTokens += asInt(u.cacheReadTokens)
      st.usage.outputTokens += asInt(u.outputTokens)
    }
  }

  // 收尾账目（codex turn.completed：input_tokens 含 cached，须扣除）
  if (type === 'turn.completed') {
    st.completed = true
    const u = obj.usage && typeof obj.usage === 'object' ? obj.usage : null
    if (u) {
      st.usage.steps += 1
      let input = asInt(u.input_tokens ?? u.inputTokens)
      let cached = asInt(u.cached_input_tokens ?? u.cacheReadTokens)
      if (cached > input) cached = input
      st.usage.inputTokens += input - cached
      st.usage.cacheReadTokens += cached
      st.usage.outputTokens += asInt(u.output_tokens ?? u.outputTokens)
    }
    // zcode 新信封：权威全文在 payload.response
    const resp = asStr(payload?.response).trim()
    if (resp) st.text = resp
  }
  if (type === 'turn.failed' || payloadKind === 'turn.failed') {
    st.failed = true
    st.failReason = asStr(payload?.error || payload?.message || '席位引擎回合失败')
  }

  // 权威全文载体：顶层 agent_message/assistant_message/result（zcode 旧信封/DSH 形态）
  // 与 codex item.completed 的 item.agent_message。
  const topKind = ['agent_message', 'assistant_message', 'result'].includes(type)
  if (topKind && !st.text) {
    for (const key of ['text', 'response', 'result', 'message', 'output']) {
      const t = asStr(obj[key]).trim()
      if (t) { st.text = t; break }
    }
  }
  if ((type === 'item.started' || type === 'item.completed')) {
    const item = obj.item && typeof obj.item === 'object' ? obj.item : null
    const itemType = asStr(item?.type).toLowerCase()
    if (itemType === 'agent_message' || itemType === 'assistant_message') {
      const t = asStr(item?.text).trim()
      if (t && (type === 'item.completed' || !st.text)) st.text = t
    }
    if (itemType === 'error' && type === 'item.completed') {
      st.failed = true
      st.failReason = asStr(item?.text || item?.message || '席位引擎报错')
    }
  }
}

function parseStream(state, chunk) {
  state.rawTail = (state.rawTail + chunk).slice(-4000)
  // JSON-lines：按行拆，残行留缓冲
  let buffer = state.lineBuf || ''
  const lines = (buffer + chunk).split('\n')
  state.lineBuf = lines.pop() || ''
  for (const line of lines) {
    const t = line.trim()
    if (!t.startsWith('{')) continue
    try {
      applyEvent(state, JSON.parse(t))
    } catch { /* 半行/噪声：忽略 */ }
  }
}

function finalizeStream(state) {
  if (state.completed && state.text) return state.text
  if (!state.completed && state.text) return state.text
  if (state.sawDelta && state.deltaReassembly.trim()) return state.deltaReassembly.trim()
  // 事件全对不上（异构 CLI 输出兜底）：原始输出尾环里的可读文本
  const salvage = state.rawTail.split('\n').filter((l) => !l.trim().startsWith('{')).join('\n').trim()
  return salvage
}

// ── 席位命令构造 ──

/** codex：V4 codexExecSpec 移植。prompt 走 stdin（'-'），resume 走 `exec resume <id>`。 */
export function codexCommand({ prompt, resumeId }) {
  const exe = resolveOnPath('codex')
  if (!exe) throw new Error('未找到 codex 命令')
  const args = []
  if (String(resumeId || '').trim()) args.push('exec', 'resume', String(resumeId).trim(), '--json')
  else args.push('exec', '--json')
  args.push(
    '-c', 'sandbox_mode="workspace-write"',
    '-c', 'sandbox_workspace_write.network_access=true',
    '-c', 'web_search="live"',
    '--skip-git-repo-check',
  )
  args.push('-')
  return { exe, args, stdin: clampRunes(prompt) }
}

/** zcode：V4 zcodeCommandSpec 移植（plan 模式、禁派生、stream-json、provider env）。
 * 只在有续接凭证（用户续接 ID 或种子会话）时可用——裸无头 --prompt 撞上游选模缺口。 */
export function zcodeCommand({ prompt, resumeId, seatWorkDir, images = [] }) {
  const exe = resolveOnPath('node')
  if (!exe) throw new Error('未找到 Node.js')
  const entry = zcodeEntryCandidates().find((p) => existsSync(p))
  if (!entry) throw new Error('未找到桌面端内置 zcode.cjs')
  let promptArg = clampRunes(prompt)
  let cleanupPath = ''
  if ([...promptArg].length > LIMITS.zcodeInlineRunes) {
    // Windows argv 32K 硬顶：长任务书落临时文件，只给短指令（V4 prepareZCodePrompt）
    cleanupPath = join(seatWorkDir, 'prompt-' + Date.now() + '.md')
    mkdirSync(dirname(cleanupPath), { recursive: true })
    writeFileSync(cleanupPath, promptArg, 'utf8')
    promptArg = [
      '先完整读取这个文件：' + cleanupPath,
      '该文件是本轮议事任务书（议题/材料/已发生的讨论/陈词契约），读完再按文件里的要求完成本轮陈词。',
      '这是议事讨论，不是代码实施计划，也不是等待批准的实施方案。不要派生 subagent、并行助手或 Workflow，不要写文件。只使用完成本轮陈词所必需的只读工具；材料足够后立即输出任务书要求的完整陈词，把未核验项写进置信度或遗留项。',
    ].join('\n')
  }
  const args = []
  for (const img of images) args.push('--attach', img)
  args.push('--prompt', promptArg, '--cwd', seatWorkDir, '--mode', 'plan',
    // 一席必须代表一个独立判断主体：禁派生子代理/工作流（V4 席位契约）
    '--disallowed-tools', 'Agent', 'Workflow',
    '--output-format', 'stream-json', '--no-color')
  // 模型选择解锁（上游无头缺口）：种子会话由用户在 TUI 里 /model 一次性建好，
  // env GAEA_PANTHEON_ZCODE_SEED_SESSION 给出 sess_…；席位每轮 --resume 它——
  // 与「同席跨轮续接同一引擎会话」语义一致，用户自己的续接 ID 优先。
  const effectiveResume = String(resumeId || '').trim() || zcodeSeedSession()
  if (effectiveResume) args.push('--resume', effectiveResume)
  const env = { ...process.env, NO_COLOR: '1' }
  // 注：V4 的「内置目录缺省模型覆盖」已被上游 CDN 目录权威破解（2026-12-17 实测
  // 判 stale），zcode 席位当前卡在无头模型选择缺口——探针如实报不可用，适配器
  // 保留待上游补通道。
  const builtin = zcodeBuiltinProvider()
  const personal = zcodePersonalProvider()
  if (existsSync(builtin)) env.ZCODE_BUILTIN_PROVIDER_CONFIG_FILE = builtin
  if (existsSync(personal)) env.ZCODE_PERSONAL_PROVIDER_CONFIG_FILE = personal
  const cleanups = cleanupPath ? [cleanupPath] : []
  return { exe, args: [entry, ...args], env, cleanupPaths: cleanups }
}

/** grok：官方 Grok Build CLI 无头单轮。任务书恒走 --prompt-file（原生支持，无 argv 上限）；
 * plan 模式只读 + --no-subagents 禁派生（席位契约）；--resume 跨轮续接（UUIDv7 会话）。
 * 鉴权链见 seats.js grokAuthState：CLI 登录免配置；订阅 OAuth 走外接鉴权助手（读
 * dsh-xai-oauth 的令牌文件，TTL 300s 勤续）——与桌面应用同一把令牌。 */
export function grokCommand({ prompt, resumeId, seatWorkDir }) {
  const exe = grokExe()
  if (!exe) throw new Error('未找到 grok CLI（官方安装：irm https://x.ai/cli/install.ps1 | iex，装在 ~/.grok/bin）')
  const auth = grokAuthState()
  if (!auth) throw new Error('grok CLI 未鉴权——在终端跑一次 grok 完成浏览器登录，或完成 xAI 订阅 OAuth（Gaea 设置→模型提供方→xAI），或配 XAI_API_KEY')
  mkdirSync(seatWorkDir, { recursive: true })
  const promptFile = join(seatWorkDir, 'prompt-' + Date.now() + '.md')
  writeFileSync(promptFile, clampRunes(prompt), 'utf8')
  const args = ['--prompt-file', promptFile, '--output-format', 'json', '--permission-mode', 'plan', '--no-subagents', '--cwd', seatWorkDir]
  if (String(resumeId || '').trim()) args.push('--resume', String(resumeId).trim())
  const model = String(process.env.GAEA_PANTHEON_GROK_MODEL || '').trim()
  if (model) args.push('-m', model)
  const env = { ...process.env, NO_COLOR: '1' }
  if (auth.via === 'subscription-oauth') {
    const helper = join(seatWorkDir, 'grok-auth-helper.mjs')
    writeFileSync(helper, GROK_AUTH_HELPER_MJS, 'utf8')
    env.GROK_AUTH_PROVIDER_COMMAND = 'node ' + helper.replace(/\\/g, '/') + ' ' + auth.tokenFile.replace(/\\/g, '/')
    env.GROK_AUTH_TOKEN_TTL = '300'
  }
  return { exe, args, env, cleanupPaths: [promptFile], jsonObject: true }
}

const GROK_AUTH_HELPER_MJS = [
  "import { readFileSync } from 'node:fs'",
  "try { const t = JSON.parse(readFileSync(process.argv[2], 'utf8'))?.credential?.access || ''; if (!t) process.exit(3); process.stdout.write(t) } catch { process.exit(3) }",
  '',
].join('\n')

/**
 * 跑一席一轮。返回 { ok, text, usage, engineSessionId, durationMs, error? }。
 * 执行中经 onDelta( SeatLive ) 汇报直播（增量 + 阶段），由调用方节流落盘。
 * signal（AbortSignal）可用于终止。
 */
export async function runSeatRound(o) {
  const { seat, prompt, resumeId = '', seatWorkDir, images = [], onDelta, timeoutMs = DEFAULT_ROUND_TIMEOUT_MS, signal } = o
  const startedAt = Date.now()
  let command
  try {
    if (seat.channel === 'grok') {
      // 引擎通道（官方 CLI）优先；CLI 缺位/未鉴权时回落 xAI API（需 env 配置）。
      try {
        command = grokCommand({ prompt, resumeId, seatWorkDir })
      } catch (cliErr) {
        const apiBase = String(process.env.GAEA_PANTHEON_GROK_API || '').trim().replace(/\/+$/, '')
        const key = String(process.env.GAEA_PANTHEON_GROK_KEY || '').trim()
        if (apiBase && key) return await runOpenAiCompatSeat(o, startedAt, apiBase, key, String(process.env.GAEA_PANTHEON_GROK_MODEL || 'grok-4'))
        return { ok: false, error: String(cliErr?.message || cliErr), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
      }
    }
    else if (seat.id === 'codex') command = codexCommand({ prompt, resumeId })
    else if (seat.id === 'zcode') {
      // 双通道：有续接凭证（用户续接 ID / 种子会话）走 CLI——真代理引擎 + 同席跨轮
      // 续接；没有就走 GLM 直连（续接语义由简报里的「已发生的讨论」承载，grok 同款）。
      if (!(String(resumeId || '').trim() || zcodeSeedSession())) return await runZcodeApiSeat(o, startedAt)
      command = zcodeCommand({ prompt, resumeId, seatWorkDir, images })
    }
    else throw new Error('席位无 CLI 通道：' + seat.id)
  } catch (e) {
    return { ok: false, error: String(e?.message || e), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
  }
  mkdirSync(seatWorkDir, { recursive: true })
  const st = makeStreamState()
  if (resumeId && !command.stdin) st.engineSessionId = String(resumeId).trim()
  await new Promise((resolve) => {
    const child = startProcess(command.exe, command.args, { cwd: seatWorkDir, env: command.env || process.env, stdin: command.stdin })
    let timer = setTimeout(() => finish(new Error('席位轮超时（' + Math.round(timeoutMs / 60000) + ' 分钟）——已终止')), timeoutMs)
    const finish = (err) => {
      clearTimeout(timer)
      timer = null
      try { child.kill() } catch { /* 已退出 */ }
      resolve(err ? { err } : null)
    }
    signal?.addEventListener('abort', () => finish(new Error('已被终止')), { once: true })
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => {
      // grok CLI --output-format json 是单个 pretty JSON 对象（非 JSONL）：整段攒好收尾解析
      if (command.jsonObject) { st.jsonRaw = (st.jsonRaw || '') + chunk; return }
      parseStream(st, String(chunk))
      if (onDelta && st.sawDelta) onDelta({ deltaReassembly: st.deltaReassembly, engineSessionId: st.engineSessionId || '' })
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk) => { st.errTail = ((st.errTail || '') + chunk).slice(-800) })
    child.on('error', (e) => finish(e))
    child.on('close', () => finish(null))
  }).then((r) => { if (r?.err && !st.failed && !st.completed) { st.failed = true; st.failReason = String(r.err.message || r.err) } })
  if (command.jsonObject) {
    // grok CLI 单对象回包：{ text, stopReason, sessionId, usage{…双格式} }
    try {
      const j = JSON.parse(st.jsonRaw || '{}')
      st.text = String(j.text || '').trim()
      st.engineSessionId = String(j.sessionId || '')
      const u = j.usage && typeof j.usage === 'object' ? j.usage : {}
      st.usage.steps = 1
      st.usage.inputTokens = asInt(u.input_tokens ?? u.inputTokens)
      st.usage.cacheReadTokens = asInt(u.cache_read_input_tokens ?? u.cacheReadTokens)
      st.usage.outputTokens = asInt(u.output_tokens ?? u.outputTokens)
      if (!st.text && j.stopReason && j.stopReason !== 'end_turn') {
        st.failed = true
        st.failReason = 'grok CLI 提前停止（' + j.stopReason + '）' + (st.errTail ? '：' + st.errTail.trim() : '')
      }
    } catch {
      st.failed = true
      st.failReason = 'grok CLI 输出无法解析为 JSON' + (st.errTail ? '：' + st.errTail.trim() : '：' + String(st.jsonRaw || '').slice(0, 200))
    }
  }
  for (const p of command.cleanupPaths || []) { try { rmSync(p, { force: true }) } catch { /* 忽略 */ } }
  const text = finalizeStream(st)
  const engineSessionId = st.engineSessionId
  if (st.failed && !text) {
    return { ok: false, error: st.failReason || '席位无输出', durationMs: Date.now() - startedAt, usage: st.usage, engineSessionId }
  }
  if (!text) {
    return { ok: false, error: '席位无可读输出（事件流未能解析出发言）', durationMs: Date.now() - startedAt, usage: st.usage, engineSessionId }
  }
  return { ok: true, text, usage: st.usage, engineSessionId, durationMs: Date.now() - startedAt }
}

const zeroUsage = () => ({ steps: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 })

// ── grok 回落通道（xAI API；引擎通道 grokCommand 不可用时才走）──

/** OpenAI 兼容回落通道（非流式单发；会话续接靠全量重放——首期够用）。 */
async function runOpenAiCompatSeat(o, startedAt, apiBase, key, model) {
  const { prompt, resumeId = '', onDelta, signal } = o
  const history = Array.isArray(o.historyMessages) ? o.historyMessages : []
  const messages = resumeId
    ? [...history, { role: 'user', content: clampRunes(prompt) }]
    : [{ role: 'user', content: clampRunes(prompt) }]
  try {
    const res = await fetch(apiBase + '/chat/completions', {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, messages }),
    })
    if (!res.ok) throw new Error('xAI API ' + res.status + ': ' + (await res.text()).slice(0, 300))
    const data = await res.json()
    const text = String(data?.choices?.[0]?.message?.content || '').trim()
    if (!text) throw new Error('xAI API 空回复')
    const u = data?.usage || {}
    if (onDelta) onDelta({ deltaReassembly: text, engineSessionId: '' })
    return {
      ok: true, text,
      usage: { steps: 1, inputTokens: asInt(u.prompt_tokens), cacheReadTokens: asInt(u.prompt_tokens_details?.cached_tokens), outputTokens: asInt(u.completion_tokens) },
      engineSessionId: '',
      durationMs: Date.now() - startedAt,
    }
  } catch (e) {
    if (String(e?.name || '') === 'AbortError') return { ok: false, error: '已被终止', durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
    return { ok: false, error: String(e?.message || e), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
  }
}

// ── zcode 席 GLM 直连通道（anthropic-messages）──

/** GLM 直连一轮（非流式单发；上限 env GAEA_PANTHEON_ZCODE_MAX_TOKENS，默认 16384）。
 * 鉴权/端点/模型见 seats.js 的 zcodeApiConfig；thinking 块丢弃、只取 text 块拼接。 */
export async function runZcodeApiSeat(o, startedAt) {
  const cfg = zcodeApiConfig()
  if (!cfg) {
    return {
      ok: false,
      error: 'zcode 席无可用通道：CLI 无头选模是上游缺口（未配种子会话 GAEA_PANTHEON_ZCODE_SEED_SESSION），GLM 直连 Key 也未发现（GAEA_PANTHEON_ZCODE_API_KEY 未配，桌面端 ZCode 的 ~/.zcode/v2/config.json 里也没有 builtin:zai Key）',
      durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '',
    }
  }
  const maxTokens = Math.max(256, Math.min(65536, Math.round(Number(process.env.GAEA_PANTHEON_ZCODE_MAX_TOKENS) || 16384)))
  try {
    const res = await fetch(cfg.base + '/v1/messages', {
      method: 'POST',
      signal: o.signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: cfg.model, max_tokens: maxTokens, messages: [{ role: 'user', content: clampRunes(o.prompt) }] }),
    })
    if (!res.ok) throw new Error('GLM 直连 ' + res.status + ': ' + (await res.text()).slice(0, 300))
    const data = await res.json()
    const text = (Array.isArray(data?.content) ? data.content : [])
      .filter((b) => b?.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('')
      .trim()
    if (!text) throw new Error('GLM 直连空回复（content 无 text 块）')
    if (o.onDelta) o.onDelta({ deltaReassembly: text, engineSessionId: '' })
    const u = data?.usage || {}
    return {
      ok: true, text,
      usage: { steps: 1, inputTokens: asInt(u.input_tokens), cacheReadTokens: asInt(u.cache_read_input_tokens), outputTokens: asInt(u.output_tokens) },
      engineSessionId: '',
      durationMs: Date.now() - startedAt,
    }
  } catch (e) {
    if (String(e?.name || '') === 'AbortError') return { ok: false, error: '已被终止', durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
    return { ok: false, error: String(e?.message || e), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
  }
}
