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
// gaea/dsh 通道（2026-12-18 后端自驱编排拍板）：DSH 官方无头模式 `dsh headless`——
// 同一 DSH_HOME 起 headless profile（dsh-base + dsh-headless，挂全套工作工具），
// `--json` 流式事件（session/final/status step_end 与 zcode 同族）、`--session-id`
// 跨轮续接（同席续接同一引擎会话）、`--approval-policy never` 免审批停车。模型取
// headless 进程自己的 agentDefaultModel（DeepSeek 本尊）。事件族：
//   {"type":"session","sessionId":…}                → 引擎会话 ID（续接凭证）
//   {"type":"text","text":…}                        → 已提交消息文本（直播重装用）
//   {"type":"status","phase":"step_end","usage":{…}} → 步账
//   {"type":"final","sessionId":…,"text":…}         → 权威全文+完成门
//
// zcode 通道（2026-12-18 社区路线转正）：
//   原生 ACP → 社区 zcode-acp-server 驱动官方 `zcode app-server --stdio`。桥兼容桌面
//              0.18.4；保留原生模型目录/会话/工具/技能与跨轮续接。席位用 ACP client
//              走 initialize → session/new|resume → set_config_option(model/mode) →
//              session/prompt，sessionId 落 seatSessions；不回写桌面 provider 配置。
//   旧降级 → 桥缺件才用种子会话 --resume 或 GLM anthropic-messages 直连；直连无工具、
//            无 ZCode 会话，只作显式/应急回落，不冒充原生席位。

import { spawn } from 'node:child_process'
import { writeFileSync, mkdirSync, existsSync, rmSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { clampRunes, LIMITS } from './brief.js'
import { isScript, resolveOnPath, zcodeEntryCandidates, zcodePersonalProvider, zcodeBuiltinProvider, zcodeApiConfig, zcodeSeedSession, zcodeTransport, zcodeAcpState, zcodeAcpSpawnEnv, zcodeAcpModelTarget, grokExe, grokAuthState, grokAuthHelperCommand, dshBin, deepseekApiKey } from './seats.js'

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
    traceSeq: 0,
    traceFallback: {},
  }
}

const asStr = (v) => (typeof v === 'string' ? v : '')
const asInt = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0 }
const emitTrace = (o, event) => {
  try { o?.onTrace?.(event) } catch { /* 轨迹是旁路观测，不能打断席位 */ }
}
const traceText = (value, max = 360) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  return [...text].length > max ? [...text].slice(0, max).join('') + '…' : text
}
const traceAcpStatus = (status) => {
  const s = String(status || '').toLowerCase()
  if (['completed', 'success', 'succeeded', 'done'].includes(s)) return 'completed'
  if (['failed', 'error', 'rejected'].includes(s)) return 'failed'
  if (['cancelled', 'canceled'].includes(s)) return 'cancelled'
  return s ? 'running' : 'info'
}
const traceAcpDetail = (u) => {
  const parts = []
  if (u?.rawInput !== undefined) parts.push(String(u.rawInput))
  const content = Array.isArray(u?.content) ? u.content : []
  for (const block of content.slice(0, 4)) {
    if (block?.type === 'content' && block.content?.type === 'text') parts.push(traceText(block.content.text, 280))
    else if (block?.type === 'diff' && block.path) parts.push('文件：' + block.path)
    else if (block?.type === 'terminal' && block.terminalId) parts.push('终端：' + block.terminalId)
  }
  return traceText(parts.filter(Boolean).join(' · '), 420)
}

function applyEvent(st, obj, onEvent) {
  const type = asStr(obj.type).toLowerCase()
  const payload = obj.payload && typeof obj.payload === 'object' ? obj.payload : null
  const payloadKind = payload ? asStr(payload.kind).toLowerCase() : ''

  // 会话 ID（zcode：session/result；codex：thread.started；dsh headless：session/final）
  if (type === 'session' || type === 'result') {
    const id = asStr(obj.sessionId) || asStr(payload?.sessionId)
    if (id) st.engineSessionId = id
  }
  if (type === 'thread.started') {
    const id = asStr(obj.thread_id)
    if (id) st.engineSessionId = id
  }

  // dsh headless：已提交消息文本块（直播重装用；权威全文在 final）
  if (type === 'text') {
    const t = asStr(obj.text)
    if (t) {
      st.sawDelta = true
      st.deltaReassembly += t
    }
  }

  // dsh headless：final = 无损终局契约（权威全文 + sessionId + 完成门）
  if (type === 'final') {
    st.completed = true
    const t = asStr(obj.text).trim()
    if (t) st.text = t
    const id = asStr(obj.sessionId)
    if (id) st.engineSessionId = id
  }

  // 直播增量（zcode text_delta；其余通道常见 delta 键名一并认）
  if (payloadKind === 'text_delta') {
    const delta = asStr(payload.delta)
    if (delta) {
      st.sawDelta = true
      st.deltaReassembly += delta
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
      onEvent?.({
        id: 'step:' + st.usage.steps, type: 'step', status: 'completed', label: '引擎步骤 ' + st.usage.steps + ' 完成',
        detail: '输入 ' + asInt(u.inputTokens) + ' · 缓存 ' + asInt(u.cacheReadTokens) + ' · 输出 ' + asInt(u.outputTokens),
      })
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
    if (itemType && !['agent_message', 'assistant_message', 'error', 'reasoning', 'thinking'].includes(itemType)) {
      const failed = type === 'item.completed' && (item?.status === 'failed' || (Number.isFinite(Number(item?.exit_code)) && Number(item.exit_code) !== 0))
      const command = item?.command || item?.cmd || ''
      const name = item?.name || item?.tool_name || ''
      const label = command
        ? '执行命令：' + traceText(Array.isArray(command) ? command.join(' ') : command, 150)
        : name ? '调用工具：' + traceText(name, 120) : traceText(itemType.replace(/_/g, ' '), 140)
      const detail = [
        Number.isFinite(Number(item?.exit_code)) ? '退出码 ' + item.exit_code : '',
        item?.cwd ? '目录 ' + traceText(item.cwd, 120) : '',
        item?.aggregated_output ? traceText(item.aggregated_output, 260) : '',
      ].filter(Boolean).join(' · ')
      let traceId = item?.id || item?.call_id
      if (!traceId) {
        if (type === 'item.started' || !st.traceFallback[itemType]) traceId = itemType + '-' + (++st.traceSeq)
        else traceId = st.traceFallback[itemType]
        if (type === 'item.started') st.traceFallback[itemType] = traceId
      }
      onEvent?.({
        id: 'tool:' + String(traceId),
        type: /command|shell|exec|bash|pwsh/.test(itemType) ? 'command' : /tool|mcp/.test(itemType) ? 'tool' : 'step',
        status: type === 'item.started' ? 'running' : failed ? 'failed' : 'completed',
        label, detail, kind: itemType,
      })
    }
  }
}

function consumeStreamLine(state, line, onEvent) {
  const t = String(line || '').trim()
  if (!t.startsWith('{')) return
  try { applyEvent(state, JSON.parse(t), onEvent) } catch { /* 半行/噪声：忽略 */ }
}

function parseStream(state, chunk, onEvent) {
  state.rawTail = (state.rawTail + chunk).slice(-4000)
  // JSON-lines：按行拆，残行留缓冲；进程关闭时 flushStream 再消费末行。
  let buffer = state.lineBuf || ''
  const lines = (buffer + chunk).split('\n')
  state.lineBuf = lines.pop() || ''
  for (const line of lines) consumeStreamLine(state, line, onEvent)
}

function flushStream(state, onEvent) {
  const tail = String(state.lineBuf || '').trim()
  state.lineBuf = ''
  if (tail) {
    state.rawTail = (state.rawTail + tail).slice(-4000)
    consumeStreamLine(state, tail, onEvent)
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

/** zcode：V4 zcodeCommandSpec 移植（yolo 模式、禁派生、stream-json、provider env）。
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
      '这是议事讨论，不是代码实施计划，也不是等待批准的实施方案。不要派生 subagent、并行助手或 Workflow，不二次委派。工具只用于本轮陈词的核验与取证；材料足够后立即输出任务书要求的完整陈词，把未核验项写进置信度或遗留项。',
    ].join('\n')
  }
  const args = []
  for (const img of images) args.push('--attach', img)
  // 2026-12-18 用户令「zcode 取消 plan 模式」：与原生 ACP 席位桥同取 yolo。
  args.push('--prompt', promptArg, '--cwd', seatWorkDir, '--mode', 'yolo',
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

// ── ZCode 原生 ACP 席位（社区桥）────────────────────────────────────────────

function terminateChildTree(child) {
  const pid = child?.pid
  if (!pid || child.exitCode !== null || child.signalCode !== null) return
  if (process.platform === 'win32') {
    try {
      const killer = spawn('taskkill', ['/pid', String(pid), '/t', '/f'], { shell: false, windowsHide: true, stdio: 'ignore' })
      killer.on('error', () => { try { child.kill() } catch { /* 已退出 */ } })
    } catch { try { child.kill() } catch { /* 已退出 */ } }
  } else {
    try { child.kill('SIGKILL') } catch { /* 已退出 */ }
  }
}

function waitChildExit(child, ms) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true)
  return new Promise((resolve) => {
    let done = false
    const finish = (ok) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), ms)
    child.once('exit', () => finish(true))
  })
}

/** zcode-acp 把额度/回合失败降级成成功 stopReason 下的中文提示；宿主不能把它
 * 当正式陈词落档（本机 1005 Start Plan 余额不足实证），先识别再返回失败。 */
export function zcodeAcpEmbeddedFailure(text) {
  const value = String(text || '').trim()
  if (!/^\[(?:回合失败|Turn failed)[:：]/.test(value) || !/本次回复未完成|reply was not completed/i.test(value)) return ''
  return value.replace(/^\[/, '').replace(/\]$/, '').replace(/[。.]?\s*本次回复未完成[\s\S]*$/, '').trim()
}

/**
 * 一轮 ACP：initialize → session/new|resume → 收口 yolo（非 plan）→ 选择桌面已授权模型 →
 * session/prompt，边收 `agent_message_chunk` 边直播。一轮一桥进程；ACP sessionId
 * 持久化在 Pantheon seatSessions，下一轮 `session/resume` 由社区桥恢复原生上下文
 * 与原生工具。桥的 stdout 只承载 ACP JSON-RPC，stderr 留诊断尾部。
 */
export async function runZcodeAcpSeat(o, startedAt = Date.now(), acp = zcodeAcpState()) {
  const { prompt, resumeId = '', seatWorkDir, onDelta, timeoutMs = DEFAULT_ROUND_TIMEOUT_MS, signal } = o
  const usage = zeroUsage()
  if (!acp?.available) return { ok: false, error: acp?.reason || 'zcode-acp-server 未就绪', durationMs: Date.now() - startedAt, usage, engineSessionId: '' }
  mkdirSync(seatWorkDir, { recursive: true })
  emitTrace(o, {
    id: 'engine', type: 'engine', status: 'running',
    label: String(resumeId || '').trim() ? '恢复 ZCode 原生会话' : '建立 ZCode 原生会话',
    detail: '连接官方 app-server',
  })
  const child = spawn(process.execPath, [acp.entry], {
    cwd: seatWorkDir,
    env: zcodeAcpSpawnEnv(acp),
    windowsHide: true,
    shell: false,
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  let nextId = 1
  let lineBuf = ''
  let stderrTail = ''
  let fatal = null
  let closing = false
  let sessionId = ''
  let text = ''
  let configOptions = []
  let sawThought = false
  let sawOutput = false
  const pending = new Map()
  const seenTools = new Set()

  const send = (message) => {
    if (closing || !child.stdin || child.stdin.destroyed) return false
    try { child.stdin.write(JSON.stringify(message) + '\n'); return true } catch { return false }
  }
  const rejectPending = (error) => {
    for (const p of pending.values()) {
      clearTimeout(p.timer)
      p.reject(error)
    }
    pending.clear()
  }
  const fail = (error, hard = false) => {
    if (!fatal) fatal = error instanceof Error ? error : new Error(String(error))
    rejectPending(fatal)
    if (hard) terminateChildTree(child)
  }
  const request = (method, params, timeout = timeoutMs) => {
    if (fatal) return Promise.reject(fatal)
    const id = nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error('zcode-acp 请求超时：' + method))
      }, Math.max(1000, timeout))
      pending.set(id, { resolve, reject, timer })
      if (!send({ jsonrpc: '2.0', id, method, params })) {
        clearTimeout(timer)
        pending.delete(id)
        reject(fatal || new Error('zcode-acp stdin 已关闭'))
      }
    })
  }
  const reply = (id, result) => send({ jsonrpc: '2.0', id, result })
  const replyError = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } })

  child.stdout?.setEncoding('utf8')
  child.stdout?.on('data', (chunk) => {
    lineBuf += chunk
    let newline
    while ((newline = lineBuf.indexOf('\n')) >= 0) {
      const line = lineBuf.slice(0, newline).trim()
      lineBuf = lineBuf.slice(newline + 1)
      if (!line) continue
      let msg
      try { msg = JSON.parse(line) } catch {
        fail(new Error('zcode-acp stdout 不是合法 JSON-RPC'))
        return
      }
      if (msg.id !== undefined && msg.method === undefined) {
        const p = pending.get(msg.id)
        if (!p) continue
        pending.delete(msg.id)
        clearTimeout(p.timer)
        if (msg.error) p.reject(new Error(String(msg.error.code ?? 'error') + ': ' + String(msg.error.message || 'zcode-acp error')))
        else p.resolve(msg.result)
        continue
      }
      if (msg.id !== undefined && typeof msg.method === 'string') {
        // 席位没有审批 UI：任何 ZCode 原生工具授权请求都 fail-closed。
        if (msg.method === 'session/request_permission') reply(msg.id, { outcome: { outcome: 'cancelled' } })
        else replyError(msg.id, -32601, 'Gaea Pantheon ACP client does not implement ' + msg.method)
        continue
      }
      if (msg.method !== 'session/update') continue
      const params = msg.params && typeof msg.params === 'object' ? msg.params : {}
      if (sessionId && params.sessionId && params.sessionId !== sessionId) continue
      const update = params.update && typeof params.update === 'object' ? params.update : {}
      if (update.sessionUpdate === 'config_option_update' && Array.isArray(update.configOptions)) configOptions = update.configOptions
      if (update.sessionUpdate === 'agent_thought_chunk' && !sawThought) {
        sawThought = true
        emitTrace(o, { id: 'model', type: 'model', status: 'running', label: '模型处理中', detail: '可观察阶段；不记录隐藏思维内容' })
      }
      if (update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text' && typeof update.content.text === 'string') {
        text += update.content.text
        if (!sawOutput) {
          sawOutput = true
          emitTrace(o, { id: 'model', type: 'model', status: 'completed', label: '模型处理完成', detail: '' })
          emitTrace(o, { id: 'output', type: 'output', status: 'running', label: '模型开始收声', detail: '' })
        }
        if (onDelta && text) onDelta({ deltaReassembly: text, engineSessionId: sessionId })
      } else if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
        const id = String(update.toolCallId || '')
        if (id) seenTools.add(id)
        emitTrace(o, {
          id: 'tool:' + (id || 'unknown'),
          type: update.kind === 'execute' ? 'command' : 'tool',
          kind: update.kind || undefined,
          status: traceAcpStatus(update.status),
          label: update.title || undefined,
          detail: traceAcpDetail(update),
        })
      }
    }
  })
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk) => { stderrTail = (stderrTail + String(chunk)).slice(-4000) })
  child.once('error', (e) => fail(new Error('zcode-acp 启动失败：' + String(e?.message || e))))
  child.once('exit', (code, sig) => {
    if (closing || fatal) return
    const detail = stderrTail.trim() ? '：' + stderrTail.trim().slice(-600) : ''
    fail(new Error('zcode-acp 提前退出（code=' + String(code) + (sig ? ', signal=' + sig : '') + '）' + detail))
  })

  const overall = setTimeout(() => fail(new Error('席位轮超时（' + Math.round(timeoutMs / 60000) + ' 分钟）——已终止'), true), timeoutMs)
  const onAbort = () => {
    if (sessionId) send({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId } })
    fail(new Error('已被终止'), true)
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    if (signal?.aborted) onAbort()
    await request('initialize', {
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: 'Gaea Pantheon', version: '5.0.11' },
    })
    let session
    let resumedUsingId = ''
    if (String(resumeId || '').trim()) {
      const wanted = String(resumeId).trim()
      try {
        session = await request('session/resume', { sessionId: wanted, cwd: seatWorkDir, mcpServers: [] })
        resumedUsingId = wanted
      } catch (resumeError) {
        if (fatal || signal?.aborted) throw resumeError
        // 社区桥对已删除/淘汰的 ZCode 会话给错误；换新会话自愈，新 sessionId 随结果回写。
        session = await request('session/new', { cwd: seatWorkDir, mcpServers: [] })
      }
    } else {
      session = await request('session/new', { cwd: seatWorkDir, mcpServers: [] })
    }
    sessionId = String(session?.sessionId || resumedUsingId || '')
    if (!sessionId) throw new Error('zcode-acp 未返回 sessionId')
    if (Array.isArray(session.configOptions)) configOptions = session.configOptions

    // 用户级 zcode-acp 配置优先级高于环境变量；这里再显式收口到 yolo（2026-12-18
    // 用户令「zcode 取消 plan 模式」），避免桌面配置把席位带回 plan。
    const modeOption = configOptions.find((x) => x?.id === 'mode')
    const modeNow = String(session?.modes?.currentModeId || modeOption?.currentValue || '')
    if (modeNow !== 'yolo') {
      const changed = await request('session/set_config_option', { sessionId, configId: 'mode', value: 'yolo' })
      if (Array.isArray(changed?.configOptions)) configOptions = changed.configOptions
    }

    const modelOption = configOptions.find((x) => x?.id === 'model')
    let targetModel = ''
    if (Array.isArray(modelOption?.options) && modelOption.options.length) {
      targetModel = zcodeAcpModelTarget(modelOption.options, acp.preference || {}, String(modelOption.currentValue || ''))
      if (targetModel && targetModel !== String(modelOption.currentValue || '')) {
        const changed = await request('session/set_config_option', { sessionId, configId: 'model', value: targetModel })
        if (Array.isArray(changed?.configOptions)) configOptions = changed.configOptions
      }
    } else if (acp.preference?.explicit) {
      throw new Error('ZCode 模型菜单为空，无法兑现显式模型偏好')
    }
    emitTrace(o, {
      id: 'engine', type: 'engine', status: 'completed',
      label: resumedUsingId ? 'ZCode 原生会话已恢复' : 'ZCode 原生会话已建立',
      detail: (targetModel || String(modelOption?.currentValue || '')) + ' · yolo · 原生工具可用',
    })

    const answer = await request('session/prompt', {
      sessionId,
      prompt: [{ type: 'text', text: clampRunes(prompt) }],
    })
    const u = answer?.usage && typeof answer.usage === 'object' ? answer.usage : {}
    const extra = answer?._meta?.zcode?.usage && typeof answer._meta.zcode.usage === 'object' ? answer._meta.zcode.usage : {}
    usage.steps = Math.max(0, asInt(extra.modelRequestCount)) || (asInt(u.inputTokens) || asInt(u.outputTokens) ? 1 : 0)
    usage.inputTokens = asInt(u.inputTokens)
    usage.cacheReadTokens = asInt(u.cachedReadTokens)
    usage.outputTokens = asInt(u.outputTokens)
    const cleanText = text.trim()
    const embeddedError = zcodeAcpEmbeddedFailure(cleanText)
    const stopReason = String(answer?.stopReason || '')
    if (embeddedError) return { ok: false, error: embeddedError, durationMs: Date.now() - startedAt, usage, engineSessionId: sessionId }
    if (stopReason !== 'end_turn') {
      const detail = String(answer?.error?.message || cleanText || '').slice(0, 600)
      const error = stopReason === 'cancelled' ? '已被终止' : 'ZCode 回合未完成（' + (stopReason || '无 stopReason') + '）' + (detail ? '：' + detail : '')
      return { ok: false, error, durationMs: Date.now() - startedAt, usage, engineSessionId: sessionId }
    }
    if (!cleanText) return { ok: false, error: 'ZCode 席位无可读输出（原生引擎未产出消息）', durationMs: Date.now() - startedAt, usage, engineSessionId: sessionId }
    return { ok: true, text: cleanText, usage, engineSessionId: sessionId, durationMs: Date.now() - startedAt, toolsUsed: seenTools.size, zcodeModel: targetModel }
  } catch (e) {
    const rawReason = String(e?.message || e)
    const reason = /^已被终止/.test(rawReason) ? '已被终止' : rawReason
    const tail = stderrTail.trim() ? '（' + stderrTail.trim().slice(-600) + '）' : ''
    return { ok: false, error: reason + (reason === '已被终止' || /zcode-acp|ZCode 模型/.test(reason) ? '' : tail), durationMs: Date.now() - startedAt, usage, engineSessionId: sessionId }
  } finally {
    clearTimeout(overall)
    signal?.removeEventListener('abort', onAbort)
    closing = true
    rejectPending(fatal || new Error('zcode-acp 已收尾'))
    try { child.stdin?.end() } catch { /* 已关闭 */ }
    const exited = await waitChildExit(child, 2500)
    if (!exited) terminateChildTree(child)
  }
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
    // 与 ACP 席（seats.js armGrokAcpAuth）同一个外接鉴权助手、同一个命令串
    env.GROK_AUTH_PROVIDER_COMMAND = grokAuthHelperCommand(auth.tokenFile)
    env.GROK_AUTH_TOKEN_TTL = '300'
  }
  return { exe, args, env, cleanupPaths: [promptFile], jsonObject: true }
}

// ── gaea 席：DSH 官方无头单轮（`dsh headless`，2026-12-18 后端自驱编排拍板）──

/** gaea 席命令：DSH 官方无头单轮。任务走词参数（`-` stdin 形态在启动器里被污染成
 * 多参数实测拒绝："`-` must be the only task argument"）；超长任务书落临时文件 +
 * 短读取指令（zcode 同款，Windows argv 32K 硬顶）；--session-id 跨轮续接（同席续接
 * 同一引擎会话）；--approval-policy never 免审批停车。headless profile 挂 dsh-base
 * 全套工作工具（核验取证可用）；模型=headless 进程默认路由 deepseek-official/
 * deepseek-flash（DeepSeek 本尊），DEEPSEEK_API_KEY 从 codex 引擎同款 key 注入
 * （seats.js deepseekApiKey，env GAEA_PANTHEON_GAEA_KEY 可覆盖）。 */
export function dshHeadlessCommand({ prompt, resumeId, seatWorkDir }) {
  const bin = dshBin()
  if (!bin) throw new Error('未找到 dsh CLI（node_modules/@deepseek-ai/dsh/lib/bin.js；DSH_BASE 未设且仓库路径不可推）')
  const key = deepseekApiKey()
  if (!key) throw new Error('gaea 席无 DeepSeek key：配 GAEA_PANTHEON_GAEA_KEY 或 ~/.codex/config.toml 的 experimental_bearer_token')
  let promptArg = clampRunes(prompt)
  const cleanupPaths = []
  if ([...promptArg].length > LIMITS.zcodeInlineRunes) {
    mkdirSync(seatWorkDir, { recursive: true })
    const taskFile = join(seatWorkDir, 'prompt-' + Date.now() + '.md')
    writeFileSync(taskFile, promptArg, 'utf8')
    cleanupPaths.push(taskFile)
    promptArg = [
      '先完整读取这个文件：' + taskFile,
      '该文件是本轮议事任务书（议题/材料/已发生的讨论/陈词契约），读完再按文件里的要求完成本轮陈词。',
      '这是议事讨论，不是代码实施计划。不要派生 subagent、并行助手或 Workflow。工具只用于本轮陈词的核验与取证；材料足够后立即输出任务书要求的完整陈词，把未核验项写进置信度或遗留项。',
    ].join('\n')
  }
  const args = [bin, '--profile', 'headless', 'headless', '--json', '--approval-policy', 'never']
  const effectiveResume = String(resumeId || '').trim()
  if (effectiveResume) args.push('--session-id', effectiveResume)
  args.push(promptArg)
  return {
    exe: process.execPath,
    args,
    stdin: null,
    env: { ...process.env, NO_COLOR: '1', DEEPSEEK_API_KEY: key },
    cleanupPaths,
  }
}

/**
 * 跑一席一轮。返回 { ok, text, usage, engineSessionId, durationMs, error? }。
 * 执行中经 onDelta( SeatLive ) 汇报直播（增量 + 阶段），由调用方节流落盘。
 * signal（AbortSignal）可用于终止。
 */
export async function runSeatRound(o) {
  const { seat, prompt, resumeId = '', seatWorkDir, images = [], onDelta, timeoutMs = DEFAULT_ROUND_TIMEOUT_MS, signal } = o
  const startedAt = Date.now()
  const traceEvent = (event) => emitTrace(o, event)
  let command
  try {
    if (seat.channel === 'grok') {
      // 引擎通道（官方 CLI）优先；CLI 缺位/未鉴权时回落 xAI API（需 env 配置）。
      try {
        command = grokCommand({ prompt, resumeId, seatWorkDir })
      } catch (cliErr) {
        const apiBase = String(process.env.GAEA_PANTHEON_GROK_API || '').trim().replace(/\/+$/, '')
        const key = String(process.env.GAEA_PANTHEON_GROK_KEY || '').trim()
        if (apiBase && key) return await runOpenAiCompatSeat(o, startedAt, apiBase, key, String(process.env.GAEA_PANTHEON_GROK_MODEL || 'grok-4'), 'xAI API')
        return { ok: false, error: String(cliErr?.message || cliErr), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
      }
    }
    else if (seat.id === 'codex') command = codexCommand({ prompt, resumeId })
    else if (seat.channel === 'dsh') {
      // 引擎通道（dsh headless：真工具体 + 同席续接）优先；CLI 缺位/无 key 时回落
      // DeepSeek OpenAI 兼容直连（grok 席「引擎不通走 API」同款先例；直连无工具，
      // 会话续接靠简报里的「已发生的讨论」承载）。
      try {
        command = dshHeadlessCommand({ prompt, resumeId, seatWorkDir })
      } catch (cliErr) {
        const key = deepseekApiKey()
        if (!key) return { ok: false, error: String(cliErr?.message || cliErr), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
        return await runOpenAiCompatSeat(o, startedAt, 'https://api.deepseek.com/v1', key, String(process.env.GAEA_PANTHEON_GAEA_MODEL || 'deepseek-flash'), 'DeepSeek API')
      }
    }
    else if (seat.id === 'zcode') {
      // 原生 ACP 优先：社区桥在场就始终走原生会话/工具，运行期失败直接如实返回，
      // 不静默降级到无工具直连。只有桥/zcode.cjs 缺件（或显式 api）才走旧通道。
      const transport = zcodeTransport()
      const acp = transport === 'api' ? null : zcodeAcpState()
      if (acp?.available) return await runZcodeAcpSeat(o, startedAt, acp)
      if (transport === 'acp') {
        return { ok: false, error: acp?.reason || 'zcode-acp-server 未就绪', durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
      }
      // 旧降级：有续接凭证（用户续接 ID / 种子会话）走 CLI；否则 GLM 直连。
      if (!(String(resumeId || '').trim() || zcodeSeedSession())) return await runZcodeApiSeat(o, startedAt)
      command = zcodeCommand({ prompt, resumeId, seatWorkDir, images })
    }
    else throw new Error('席位无 CLI 通道：' + seat.id)
  } catch (e) {
    return { ok: false, error: String(e?.message || e), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
  }
  mkdirSync(seatWorkDir, { recursive: true })
  emitTrace(o, {
    id: 'engine', type: 'engine', status: 'running', label: (seat.name || seat.id || '席位') + ' 引擎启动',
    detail: '通道 ' + String(seat.channel || seat.id || 'cli') + (resumeId ? ' · 续接会话' : ' · 新会话'),
  })
  const st = makeStreamState()
  if (resumeId && !command.stdin) st.engineSessionId = String(resumeId).trim()
  await new Promise((resolve) => {
    const child = startProcess(command.exe, command.args, { cwd: seatWorkDir, env: command.env || process.env, stdin: command.stdin })
    let finished = false
    let timer = null
    const onAbort = () => finish(new Error('已被终止'))
    const finish = (err) => {
      if (finished) return
      finished = true
      if (timer) clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (err) terminateChildTree(child)
      resolve(err ? { err } : null)
    }
    timer = setTimeout(() => finish(new Error('席位轮超时（' + Math.round(timeoutMs / 60000) + ' 分钟）——已终止')), timeoutMs)
    signal?.addEventListener('abort', onAbort, { once: true })
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => {
      // grok CLI --output-format json 是单个 pretty JSON 对象（非 JSONL）：整段攒好收尾解析
      if (command.jsonObject) { st.jsonRaw = (st.jsonRaw || '') + chunk; return }
      parseStream(st, String(chunk), traceEvent)
      if (onDelta && st.sawDelta) onDelta({ deltaReassembly: st.deltaReassembly, engineSessionId: st.engineSessionId || '' })
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk) => { st.errTail = ((st.errTail || '') + chunk).slice(-800) })
    child.on('error', (e) => finish(e))
    child.on('close', (code, closeSignal) => {
      if (code && code !== 0 && !st.completed) {
        finish(new Error('席位进程异常退出（code=' + code + (closeSignal ? ', signal=' + closeSignal : '') + '）' + (st.errTail ? '：' + st.errTail.trim() : '')))
      } else finish(null)
    })
  }).then((r) => { if (r?.err && !st.failed && !st.completed) { st.failed = true; st.failReason = String(r.err.message || r.err) } })
  flushStream(st, traceEvent)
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
  if (st.failed) {
    return { ok: false, error: st.failReason || '席位无输出', durationMs: Date.now() - startedAt, usage: st.usage, engineSessionId }
  }
  if (!text) {
    return { ok: false, error: '席位无可读输出（事件流未能解析出发言）', durationMs: Date.now() - startedAt, usage: st.usage, engineSessionId }
  }
  emitTrace(o, { id: 'engine', type: 'engine', status: 'completed', label: (seat.name || seat.id || '席位') + ' 引擎执行完成', detail: engineSessionId ? '引擎会话 ' + String(engineSessionId).slice(0, 18) + '…' : '' })
  return { ok: true, text, usage: st.usage, engineSessionId, durationMs: Date.now() - startedAt }
}

const zeroUsage = () => ({ steps: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 })

// ── grok 回落通道（xAI API；引擎通道 grokCommand 不可用时才走）──

/** OpenAI 兼容回落通道（非流式单发；会话续接靠全量重放——首期够用）。 */
async function runOpenAiCompatSeat(o, startedAt, apiBase, key, model, label = '兼容 API') {
  const { prompt, resumeId = '', onDelta, signal } = o
  const history = Array.isArray(o.historyMessages) ? o.historyMessages : []
  const messages = resumeId
    ? [...history, { role: 'user', content: clampRunes(prompt) }]
    : [{ role: 'user', content: clampRunes(prompt) }]
  emitTrace(o, { id: 'engine', type: 'engine', status: 'running', label: label + ' 请求已发送', detail: '模型 ' + model })
  try {
    const res = await fetch(apiBase + '/chat/completions', {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, messages }),
    })
    if (!res.ok) throw new Error(label + ' ' + res.status + ': ' + (await res.text()).slice(0, 300))
    const data = await res.json()
    const text = String(data?.choices?.[0]?.message?.content || '').trim()
    if (!text) throw new Error(label + ' 空回复')
    const u = data?.usage || {}
    if (onDelta) onDelta({ deltaReassembly: text, engineSessionId: '' })
    emitTrace(o, { id: 'engine', type: 'engine', status: 'completed', label: label + ' 响应完成', detail: '模型 ' + model })
    return {
      ok: true, text,
      usage: { steps: 1, inputTokens: asInt(u.prompt_tokens), cacheReadTokens: asInt(u.prompt_tokens_details?.cached_tokens), outputTokens: asInt(u.completion_tokens) },
      engineSessionId: '',
      durationMs: Date.now() - startedAt,
    }
  } catch (e) {
    if (String(e?.name || '') === 'AbortError') return { ok: false, error: '已被终止', durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
    emitTrace(o, { id: 'engine', type: 'engine', status: 'failed', label: label + ' 请求失败', detail: String(e?.message || e) })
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
      error: 'zcode 席当前只能降级：原生 ACP 不可用（或 GAEA_PANTHEON_ZCODE_TRANSPORT=api），旧种子会话 GAEA_PANTHEON_ZCODE_SEED_SESSION 未配，GLM 直连 Key 也未发现（GAEA_PANTHEON_ZCODE_API_KEY 未配，桌面端 ZCode 的 ~/.zcode/v2/config.json 里也没有 builtin:zai Key）',
      durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '',
    }
  }
  const maxTokens = Math.max(256, Math.min(65536, Math.round(Number(process.env.GAEA_PANTHEON_ZCODE_MAX_TOKENS) || 16384)))
  emitTrace(o, { id: 'engine', type: 'engine', status: 'running', label: 'GLM 直连请求已发送', detail: '模型 ' + cfg.model })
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
    emitTrace(o, { id: 'engine', type: 'engine', status: 'completed', label: 'GLM 直连响应完成', detail: '模型 ' + cfg.model })
    const u = data?.usage || {}
    return {
      ok: true, text,
      usage: { steps: 1, inputTokens: asInt(u.input_tokens), cacheReadTokens: asInt(u.cache_read_input_tokens), outputTokens: asInt(u.output_tokens) },
      engineSessionId: '',
      durationMs: Date.now() - startedAt,
    }
  } catch (e) {
    if (String(e?.name || '') === 'AbortError') return { ok: false, error: '已被终止', durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
    emitTrace(o, { id: 'engine', type: 'engine', status: 'failed', label: 'GLM 直连请求失败', detail: String(e?.message || e) })
    return { ok: false, error: String(e?.message || e), durationMs: Date.now() - startedAt, usage: zeroUsage(), engineSessionId: '' }
  }
}
