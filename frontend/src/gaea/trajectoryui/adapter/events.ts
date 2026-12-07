// adapter/events.ts — gaea 会话日志条目 → 上游 SessionEvent 流（轨迹直译器）。
//
// 数据源：TrajectoryEvents 绑定分页（Go trajectory.PageEvents：页内已合并
// 增量段、去重请求头、略去 phase/steer）。本文件是唯一的形状翻译点，逐事件
// 对齐上游 dsh-v0.2.3-alpha.4 的 SessionEventMap
// （packages/core/session/src/types.ts:274-420）。
//
// 直译器有状态：首开页建立绝对轮/步号基数（TurnBase/StepBase），之后的
// 增量页沿用同一实例续译——轮/步号、请求头去重基准、工具调用归属跨批连续。
//
// 与上游日志的三处结构差异及处理（2026-12-07 真实语料实证）：
//  ① 上游把工具行挂在「助手消息的 tool-call 块」下（layout.ts expandAssistant），
//     没有块的工具结果会被当孤儿并进第 1 轮。gaea 的工具调用是消息之后单独
//     落盘的 tool_dispatch——所以本步消息先扣住不发，等本批的工具调用凑齐
//     再连消息一起按 seq 发出；消息已发出后本步又有新调用/用量（跨批），
//     就补一条带全量块的修订消息（上游重试场景同一步多条 assistant/message
//     是合法的，轨迹定义只取最后一条）。
//  ② gaea 没有步边界事件：在下一个请求头 / 回合结束处合成 step/end。
//  ③ gaea 的系统提示随每个请求头落盘：首次出现与变化时合成 system/message
//     （走上游 inspectSystemPrompt 原生路径），去重标记在此还原。
//
// 不映射的条目：approval_auto（自动放行账本，真实语料 9483 条全部是
// headless 模式的 gate 放行——每次特权调用一条，单独成行只会把账本翻倍；
// 被放行的调用本身已作为工具行可见）、phase/steer（Go 侧已略去）、未知 kind。

import type { TrajectoryLogEntry } from '../../lib/types/trajectory'
import type { SessionEvent } from '../shim/sessionTypes'
import type { AssistantStreamRecord } from '../shim/llmAssistantStream'
import type { ContentBlock } from '../shim/llmTypes'

type Json = Record<string, unknown>

/** 合成事件的保序步进（日志 seq 是整数，小数位留给合成事件）。 */
const GAP = 0.001

export interface TranslatorInit {
  /** 页首之前已出现的 turn_started 数（页内首个未闭合轮的绝对轮号）。 */
  turnBase: number
  /** 该轮内页首之前已出现的 request_header 数。 */
  stepBase: number
  /** 页首是否落在一个尚未 turn_done 的轮内。 */
  turnOpen: boolean
  /** 页首是否就是日志头（决定首个请求头的 reason）。 */
  atLogHead: boolean
}

interface DeltaRun {
  index: number | undefined
  times: number[]
  texts: string[]
}

interface UsageValue {
  /** 未命中缓存的输入（上游互斥桶：输入 = 缓存读取 + 缓存写入 + 其他）。 */
  inputTokens: number
  outputTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  reasoningTokens?: number
}

/** 本步的助手消息（连同它的 tool-call 块；发出前可继续累积）。 */
interface StepMessage {
  seq: number
  time: number
  turn: number
  step: number
  content: ContentBlock[]
  stream: AssistantStreamRecord[]
  usage?: UsageValue
  /** 已发进输出；之后再累积（新调用/用量）要先重开成修订消息。 */
  live: boolean
}

/** 子代理派发的工具调用（挂父调用树）。 */
interface ChildCall {
  root: string
  parent: string
  name: string
  args: unknown
}

function payloadOf(entry: TrajectoryLogEntry): Json {
  const p = entry.payload
  return typeof p === 'object' && p !== null && !Array.isArray(p) ? (p as Json) : {}
}

/** 非空字符串 → 自身；其余 undefined。 */
function str(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined
}

function list(value: unknown): Json[] {
  return Array.isArray(value) ? value.filter((item): item is Json => typeof item === 'object' && item !== null && !Array.isArray(item)) : []
}

function isJson(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** 稳定 JSON（对象键排序），给伪工具调用的参数与子调用用。 */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner) =>
    isJson(inner) ? Object.fromEntries(Object.keys(inner).sort().map((key) => [key, inner[key]])) : inner)
}

function textBlocks(text: string): ContentBlock[] {
  return text === '' ? [] : [{ type: 'text', text }]
}

/** 上游 ToolSchema（request/header.tools[] 的成员）。 */
export interface HeaderTool {
  name: string
  description: string
  parameters: Json
}

/**
 * gaea request_header.tools[]（{name, schema: JSON 字符串, source}）→ 上游
 * ToolSchema（{name, description, parameters}）。schema 是整份工具定义
 * （name/description/parameters）；解析不出时给最小诚实形状。
 */
export function toolSchemaOf(tool: unknown): HeaderTool | undefined {
  if (!isJson(tool)) return undefined
  const name = str(tool.name)
  if (name === undefined) return undefined
  const schema = str(tool.schema)
  if (schema !== undefined) {
    const parsed = parseJson(schema)
    if (isJson(parsed)) {
      return {
        name: str(parsed.name) ?? name,
        description: str(parsed.description) ?? '',
        parameters: isJson(parsed.parameters) ? parsed.parameters : {},
      }
    }
  }
  return { name, description: '', parameters: {} }
}

function toolsOf(value: unknown): HeaderTool[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.map(toolSchemaOf).filter((tool): tool is HeaderTool => tool !== undefined)
}

/**
 * gaea usage → 上游用量桶。上游口径是**互斥桶**（视图把 输入 = 缓存读取 +
 * 缓存写入 + 其他 相加，TrajectoryTable.tsx inputTotal）；gaea 的 promptTokens
 * 是含缓存命中的总量，所以要扣掉命中部分放「其他」。日志不记缓存写入量
 * （cacheMissTokens 是「未命中」，不是写入），不映射。
 */
function usageOf(payload: Json): UsageValue {
  const prompt = finiteOr(payload.promptTokens, 0)
  const cacheRead = finiteOr(payload.cacheHitTokens, 0)
  const reasoning = finiteOr(payload.reasoningTokens, 0)
  return {
    inputTokens: Math.max(0, prompt - cacheRead),
    outputTokens: finiteOr(payload.completionTokens, 0),
    ...(cacheRead > 0 ? { cacheReadTokens: cacheRead } : {}),
    ...(reasoning > 0 ? { reasoningTokens: reasoning } : {}),
  }
}

function finiteOr(value: unknown, fallback: number): number {
  const number = Number(value ?? 0)
  return Number.isFinite(number) ? number : fallback
}

/** 回合结束原因：gaea 的 err 文本 → 上游 TurnEndReason。 */
export function turnEndReason(err: string | undefined): Json {
  if (err === undefined) return { kind: 'completed' }
  if (/context canceled|cancelled|canceled/i.test(err)) return { kind: 'aborted', reason: { kind: 'user' } }
  return { kind: 'error', error: { message: err } }
}

/** 增量缓冲 → 上游压缩流记录（time0 + 逐片间隔；TTFT 由此读首 token 时刻）。 */
function streamRecordsOf(run: DeltaRun, type: 'reasoning-chunks' | 'text-chunks'): AssistantStreamRecord | undefined {
  if (run.texts.length === 0 || run.index === undefined) return undefined
  const time0 = run.times[0] ?? 0
  const dt: number[] = []
  for (let i = 1; i < run.times.length; i += 1) dt.push((run.times[i] ?? time0) - (run.times[i - 1] ?? time0))
  return { type, time0, index: run.index, dt, texts: [...run.texts] } as AssistantStreamRecord
}

/**
 * 条目直译器。一批 = 一次 translate（首开页或一个增量批），输出升序事件。
 * 轮/步号为日志绝对值；合成事件用小数 seq 保序。
 */
export class TrajectoryTranslator {
  private readonly init: TranslatorInit
  private turn: number
  private step: number
  private turnOpen: boolean
  private stepOpen = false
  /** 刚出现 retrying：下一个请求头是同一步的再次请求（不收步、不另起步）。 */
  private retrying = false
  private headerCount = 0
  private systemSeen = false
  private lastSystem: string | undefined
  private lastTools: HeaderTool[] | undefined
  private provider = ''
  private model: string | undefined
  private pendingUser: SessionEvent | undefined
  private reasoning: DeltaRun = freshRun()
  private text: DeltaRun = freshRun()
  private nextBlockIndex = 0
  /** 本步出现过流式增量（有增量而无消息的尝试要落 assistant/attempt）。 */
  private stepStreamTouched = false
  private message: StepMessage | undefined
  private held: SessionEvent[] = []
  /** tool-call 块所在的消息（调用 ID → 消息），防同一调用在两条消息里各挂一块。 */
  private readonly blockIn = new Map<string, StepMessage>()
  private readonly emittedCalls = new Set<string>()
  /** 调用 ID → 所派发树的根调用 ID（子代理调用挂树）。 */
  private readonly rootOf = new Map<string, string>()
  private readonly childOf = new Map<string, ChildCall>()
  private compactionId = ''
  private endSeeded = false
  private readonly usedSeqs = new Set<number>()
  private lastSeq = 0
  private lastTime = 0
  private out: SessionEvent[] = []

  constructor(init: TranslatorInit) {
    this.init = init
    this.turn = init.turnBase
    this.step = init.stepBase
    this.turnOpen = init.turnOpen
    // 页首落在未闭合轮的某一步里（步号 > 0）：那一步在本页里是开着的，
    // 下一个请求头/回合结束时照常收步。
    this.stepOpen = init.turnOpen && init.stepBase > 0
  }

  /** 直译一批升序条目。 */
  translate(entries: readonly TrajectoryLogEntry[]): SessionEvent[] {
    this.out = []
    for (const entry of entries) this.visit(entry)
    this.flushMessage()
    return this.out
  }

  /**
   * 会话静止时给日志尾部收口（上游口径：崩溃遗留的孤儿轮在冷读时补
   * interrupted 收尾），再补 session/end-seed（「已恢复历史」边界：此前
   * 未闭合的 compaction/start 按已中断收尾，不再显示「压缩中」）。
   * 幂等；运行边沿上整窗重建会撤掉。空=尾部没有悬而未决的东西。
   */
  endSeed(): SessionEvent[] {
    this.out = []
    if (this.endSeeded || this.lastSeq <= 0) return []
    this.endSeeded = true
    if (this.stepOpen) this.closeStep(this.lastSeq + 0.08, this.lastSeq + 0.1)
    if (this.turnOpen) {
      this.turnOpen = false
      this.push({
        type: 'turn/end', seq: this.lastSeq + 0.1, time: this.lastTime,
        data: { turn: this.turn, reason: { kind: 'interrupted' } },
      })
    }
    this.push({ type: 'session/end-seed', seq: this.lastSeq + 0.1, time: this.lastTime, data: {} })
    return this.out
  }

  // ── 条目分派 ──────────────────────────────────────────────────

  private visit(entry: TrajectoryLogEntry): void {
    // 用户输入恒延迟到下一个 turn/start 之后（写端口序：user_message 先于
    // turn_started 落盘且与之同 seq）；遇到别的条目先把它放出，不让它无声消失。
    if (this.pendingUser !== undefined && entry.kind !== 'turn_started') this.flushPendingUser()
    const payload = payloadOf(entry)
    const seq = entry.seq
    const time = entry.ts * 1000
    switch (entry.kind) {
      case 'turn_started': return this.onTurnStarted(seq, time)
      case 'user_message': return this.onUserMessage(seq, time, str(payload.content) ?? '')
      case 'system_message': return this.onSystemMessage(seq, time, str(payload.content) ?? '')
      case 'request_header': return this.onRequestHeader(seq, time, payload)
      case 'reasoning':
      case 'text':
      case 'assistant_delta':
        return this.onDelta(entry.kind, seq, time, str(payload.text) ?? '')
      case 'message':
      case 'assistant_message':
        return this.onMessage(seq, time, payload, entry.kind === 'assistant_message')
      case 'usage': return this.onUsage(seq, time, payload)
      case 'tool_call':
      case 'tool_dispatch':
        return this.onToolCall(seq, time, payload)
      case 'tool_result': return this.onToolResult(seq, time, payload)
      case 'approval_request': return this.onApprovalRequest(seq, time, payload)
      case 'approval_resolved': return this.onApprovalResolved(seq, time, payload)
      case 'ask_request': return this.onAskRequest(seq, time, payload)
      case 'ask_resolved': return this.onAskResolved(seq, time, payload)
      case 'subagent_message': return this.onSubagentMessage(seq, time, payload)
      case 'notice': return this.onNotice(seq, time, payload)
      case 'retrying': return this.onRetrying(seq, time, payload)
      case 'compaction_started': return this.onCompactionStarted(seq, time)
      case 'compaction_done': return this.onCompactionDone(seq, time, payload)
      case 'turn_done': return this.onTurnDone(seq, time, str(payload.err))
      default:
        return // approval_auto / 未知 kind：不映射（新 kind 不炸）
    }
  }

  // ── 回合与步 ──────────────────────────────────────────────────

  private onTurnStarted(seq: number, time: number): void {
    this.flushMessage()
    if (this.turnOpen) {
      // 上一轮没有 turn_done 就开了新轮（崩溃/断电后继续）：按上游口径补
      // interrupted 收尾——先收悬着的步，再收轮。
      if (this.stepOpen) this.closeStep(seq - 0.08, seq - 0.06)
      this.push({
        type: 'turn/end', seq: seq - 0.05, time: this.lastTime,
        data: { turn: this.turn, reason: { kind: 'interrupted' } },
      })
    }
    this.turn += 1
    this.step = 0
    this.stepOpen = false
    this.retrying = false
    this.turnOpen = true
    this.push({ type: 'turn/start', seq, time, data: { turn: this.turn } })
    this.flushPendingUser(seq + 0.05)
    this.message = undefined
    this.resetDelta()
  }

  private onUserMessage(seq: number, time: number, text: string): void {
    this.pendingUser = {
      type: 'user/message', seq, time, surfaceOp: 'append',
      data: {
        id: `u:${seq}`, role: 'user',
        content: textBlocks(text),
        source: { kind: 'user' },
      },
    }
  }

  private flushPendingUser(minSeq?: number): void {
    const pending = this.pendingUser
    if (pending === undefined) return
    this.pendingUser = undefined
    // seq 只读：需要挪到 turn/start 之后时发一份改过 seq 的副本。
    this.push(minSeq !== undefined && pending.seq < minSeq ? { ...pending, seq: minSeq } : pending)
  }

  private systemMessage(seq: number, time: number, text: string): SessionEvent {
    return {
      type: 'system/message', seq, time, surfaceOp: 'append',
      data: {
        turn: this.turn,
        step: this.step,
        message: {
          id: `sys:${seq}`, role: 'system',
          content: textBlocks(text),
          source: { kind: 'system-prompt' },
        },
      },
    }
  }

  /** 旧格式迁移落盘的 system 消息（system_message 条目）。 */
  private onSystemMessage(seq: number, time: number, text: string): void {
    this.push(this.systemMessage(seq, time, text))
    this.lastSystem = text
    this.systemSeen = true
  }

  private onRequestHeader(seq: number, time: number, payload: Json): void {
    this.flushMessage()
    // 步边界：上一个步在这里收尾（gaea 没有步结束事件）。重试后的再次请求
    // 例外——上游的重试发生在同一步内（llm/retry 是该步的更新事件），不另起步。
    const sameStep = this.stepOpen && this.retrying
    if (this.stepOpen && !this.retrying) this.closeStep(seq - 0.99, seq - 0.98)
    if (!sameStep) this.step += 1
    this.retrying = false
    this.stepOpen = true
    this.headerCount += 1
    // 去重标记还原（页内首条请求头恒为完整，Go 侧保证）。
    const system = payload.systemSame === true ? this.lastSystem : str(payload.system)
    const tools = payload.toolsSame === true ? this.lastTools : toolsOf(payload.tools)
    if (system !== undefined && (!this.systemSeen || system !== this.lastSystem)) {
      this.push(this.systemMessage(seq - 0.95, time, system))
      this.lastSystem = system
      this.systemSeen = true
    }
    this.lastTools = tools
    const provider = str(payload.provider) ?? this.provider
    const model = str(payload.model) ?? this.model
    this.provider = provider
    this.model = model
    if (!sameStep) {
      this.push({ type: 'step/start', seq: seq - 0.9, time, data: { turn: this.turn, step: this.step } })
    }
    this.push({
      type: 'request/header', seq, time,
      data: {
        header: {
          config: { provider, ...(model === undefined ? {} : { model }) },
          ...(tools === undefined ? {} : { tools }),
        },
        reason: this.headerCount === 1 ? (this.init.atLogHead ? 'initial' : 'resume') : 'change',
      },
    })
    this.message = undefined
    this.resetDelta()
  }

  private onDelta(kind: string, seq: number, time: number, text: string): void {
    if (text === '') return
    const reasoning = kind === 'reasoning'
    const run = reasoning ? this.reasoning : this.text
    // 块序按首次出现的类型动态分配（先推理后正文 = 0/1，只有正文 = 0）。
    if (run.index === undefined) run.index = this.nextBlockIndex
    this.nextBlockIndex = Math.max(this.nextBlockIndex, run.index + 1)
    run.times.push(time)
    run.texts.push(text)
    this.stepStreamTouched = true
    this.emit({
      type: 'assistant/live-chunk', seq, time,
      data: {
        turn: this.turn,
        step: this.step,
        chunk: { type: reasoning ? 'reasoning-delta' : 'text-delta', index: run.index, text },
      },
    })
  }

  private onMessage(seq: number, time: number, payload: Json, legacy: boolean): void {
    const content: ContentBlock[] = []
    const reasoning = str(payload.reasoning)
    const text = str(payload.text)
    if (reasoning !== undefined) content.push({ type: 'reasoning', text: reasoning })
    if (text !== undefined) content.push({ type: 'text', text })
    const message: StepMessage = {
      seq, time, turn: this.turn, step: this.step, content,
      stream: this.streamRecords(), live: false,
    }
    if (this.message !== undefined && !this.message.live) this.flushMessage()
    this.message = message
    // 旧格式迁移的完整助手消息内嵌工具调用（运行期事件流用 tool_dispatch）。
    if (legacy) {
      for (const call of list(payload.tool_calls)) {
        const id = str(call.id)
        if (id !== undefined) this.addCallBlock(seq, time, id, str(call.name) ?? '', str(call.args) ?? '')
      }
    }
    this.resetDelta()
    this.stepStreamTouched = false
  }

  private onUsage(seq: number, time: number, payload: Json): void {
    const usage = usageOf(payload)
    const message = this.message
    if (message !== undefined && message.turn === this.turn && message.step === this.step) {
      // 用量随助手消息走（上游契约：usage 是 assistant/message 的字段）。
      message.usage = usage
      if (message.live) this.reopen(seq + 0.1)
    } else if (this.stepStreamTouched) {
      // 有增量而没有消息的尝试（失败/被打断）：attempt 保存这段流的时序。
      this.push(this.attemptEvent(seq + 0.1, time))
    }
    this.resetDelta()
  }

  private onRetrying(seq: number, time: number, payload: Json): void {
    this.flushMessage()
    if (this.stepStreamTouched) this.push(this.attemptEvent(seq - 0.05, this.lastTime))
    const retry = Number(payload.attempt ?? 0)
    const max = Number(payload.max ?? 0)
    this.push({
      type: 'llm/retry', seq, time,
      data: {
        turn: this.turn,
        step: this.step,
        provider: this.provider,
        mode: 'normal',
        retry: Number.isFinite(retry) ? retry : 0,
        maxRetries: Number.isFinite(max) ? max : 0,
        delayMs: 0,
        failure: { message: `retry ${String(payload.attempt ?? 0)}/${String(payload.max ?? 0)}` },
      },
    })
    this.retrying = true
    this.resetDelta()
  }

  private onTurnDone(seq: number, time: number, err: string | undefined): void {
    this.flushMessage()
    this.closeStep(seq - 0.07, seq - 0.05)
    this.push({ type: 'turn/end', seq, time, data: { turn: this.turn, reason: turnEndReason(err) } })
    this.turnOpen = false
    this.stepOpen = false
    this.retrying = false
    this.step = 0
  }

  // ── 工具调用 ──────────────────────────────────────────────────

  private onToolCall(seq: number, time: number, payload: Json): void {
    const id = str(payload.id) ?? `call:${String(seq)}`
    const name = str(payload.name) ?? ''
    const args = typeof payload.args === 'string' ? payload.args : stableJson(payload.args ?? {})
    const parentId = str(payload.parentId)
    const root = parentId !== undefined ? this.rootOf.get(parentId) : undefined
    if (parentId !== undefined && root !== undefined) {
      // 子代理发出的调用：挂父调用树（上游 tool/ptc-dispatch 的子调用）。
      const parsed = parseJson(args)
      this.rootOf.set(id, root)
      this.childOf.set(id, { root, parent: parentId, name, args: isJson(parsed) ? parsed : {} })
      this.emit({
        type: 'tool/ptc-dispatch-start', seq, time,
        data: { rootCallId: root, parentCallId: parentId, subCallId: id, name, arguments: isJson(parsed) ? parsed : {} },
      })
      return
    }
    this.rootOf.set(id, id)
    this.addCallBlock(seq, time, id, name, args)
    if (this.emittedCalls.has(id)) return // 同一调用 ID 重复派发：只保留首个
    this.emittedCalls.add(id)
    this.emit({ type: 'tool/call', seq, time, data: { turn: this.turn, step: this.step, callId: id, name, arguments: args } })
  }

  private onToolResult(seq: number, time: number, payload: Json): void {
    const id = str(payload.id) ?? ''
    if (id === '') return
    const output = typeof payload.output === 'string' ? payload.output : stableJson(payload.output ?? '')
    const err = str(payload.err)
    const error = err === undefined ? {} : { name: 'ToolError', code: 'error', reason: err }
    const child = this.childOf.get(id)
    if (child !== undefined) {
      this.emit({
        type: 'tool/ptc-dispatch', seq, time,
        data: {
          rootCallId: child.root, parentCallId: child.parent, subCallId: id,
          name: child.name, arguments: child.args, isError: err !== undefined,
          content: textBlocks(output), ...error,
        },
      })
      return
    }
    // 调用不在窗口内（页首落在派发之后）：补一个块，结果才挂得进本步。
    if (!this.blockIn.has(id)) this.addCallBlock(seq, time, id, str(payload.name) ?? id, '')
    this.emit({
      type: 'tool/result', seq, time, surfaceOp: 'append',
      data: {
        turn: this.turn,
        step: this.step,
        message: {
          id: `r:${String(seq)}`, role: 'tool',
          source: { kind: 'tool', callId: id },
          toolCallId: id,
          content: textBlocks(output),
          isError: err !== undefined,
        },
        ...error,
        ...(payload.truncated === true ? { meta: { truncated: true } } : {}),
      },
    })
  }

  /** 把一次调用登记为本步助手消息的 tool-call 块（上游布局的工具行锚点）。 */
  private addCallBlock(seq: number, time: number, callId: string, name: string, args: string): void {
    if (this.blockIn.has(callId)) return
    const message = this.ensureMessage(seq, time)
    message.content.push({ type: 'tool-call', id: callId, name, arguments: args })
    this.blockIn.set(callId, message)
  }

  /** 取本步的助手消息；没有（页首落在消息之后）就合成一条只含工具块的消息。 */
  private ensureMessage(callSeq: number, callTime: number): StepMessage {
    let message = this.message
    if (message === undefined || message.turn !== this.turn || message.step !== this.step) {
      if (message !== undefined && !message.live) this.flushMessage()
      message = {
        seq: this.seqBetween(this.lastSeq, callSeq), time: callTime,
        turn: this.turn, step: this.step, content: [], stream: [], live: false,
      }
      this.message = message
    } else if (message.live) {
      this.reopen(callSeq)
    }
    return message
  }

  /** 消息已发出后本步又有新内容：重开成修订消息（seq 落在新事件之前）。 */
  private reopen(nextSeq: number): void {
    const message = this.message
    if (message === undefined || !message.live) return
    message.seq = this.seqBetween(this.lastSeq, nextSeq)
    message.live = false
  }

  // ── 注意力事务（审批 / 提问）：合成工具调用对，完整问答进检查器 ──

  private onApprovalRequest(seq: number, time: number, payload: Json): void {
    const callId = `approval:${str(payload.id) ?? String(seq)}`
    const args = stableJson({
      tool: payload.tool, subject: payload.subject, source: payload.source,
      reason: payload.reason, request: payload.request,
    })
    this.pseudoCall(seq, time, callId, 'approval', args)
  }

  private onApprovalResolved(seq: number, time: number, payload: Json): void {
    const callId = `approval:${str(payload.id) ?? String(seq)}`
    const decision = str(payload.decision) ?? ''
    this.pseudoResult(seq, time, callId, stableJson({
      decision, outcome: payload.outcome, latency_ms: payload.latency_ms,
    }), /deny|reject|block|cancel/i.test(decision))
  }

  private onAskRequest(seq: number, time: number, payload: Json): void {
    const callId = `ask:${str(payload.id) ?? String(seq)}`
    this.pseudoCall(seq, time, callId, 'ask', stableJson({ questions: payload.questions }))
  }

  private onAskResolved(seq: number, time: number, payload: Json): void {
    const callId = `ask:${str(payload.id) ?? String(seq)}`
    this.pseudoResult(seq, time, callId, stableJson({
      outcome: payload.outcome, answered: payload.answered, latency_ms: payload.latency_ms,
    }), false)
  }

  private pseudoCall(seq: number, time: number, callId: string, name: string, args: string): void {
    this.addCallBlock(seq, time, callId, name, args)
    this.emit({ type: 'tool/call', seq, time, data: { turn: this.turn, step: this.step, callId, name, arguments: args } })
  }

  private pseudoResult(seq: number, time: number, callId: string, text: string, isError: boolean): void {
    if (!this.blockIn.has(callId)) this.addCallBlock(seq, time, callId, callId.split(':')[0] ?? 'call', '')
    this.emit({
      type: 'tool/result', seq, time, surfaceOp: 'append',
      data: {
        turn: this.turn,
        step: this.step,
        message: {
          id: `r:${String(seq)}`, role: 'tool',
          source: { kind: 'tool', callId }, toolCallId: callId,
          content: textBlocks(text), isError,
        },
      },
    })
  }

  // ── 子代理回投 / 通知 ─────────────────────────────────────────

  private onSubagentMessage(seq: number, time: number, payload: Json): void {
    const text = str(payload.text) ?? ''
    const parentId = str(payload.parentId)
    const root = parentId !== undefined ? this.rootOf.get(parentId) : undefined
    if (parentId !== undefined && root !== undefined) {
      // 最终答复挂父 task 调用（subtool 行，ref 进参数）。
      this.emit({
        type: 'tool/ptc-dispatch', seq, time,
        data: {
          rootCallId: root, parentCallId: parentId, subCallId: `subagent:${String(seq)}`,
          name: 'subagent', arguments: { ref: str(payload.ref) ?? '' }, isError: false,
          content: textBlocks(text),
        },
      })
      return
    }
    // 父调用不在窗口内：降级成一条上下文输入，不丢文本。
    this.contextMessage(seq, time, text, { kind: 'subagent', ref: str(payload.ref) ?? '' })
  }

  private onNotice(seq: number, time: number, payload: Json): void {
    const level = str(payload.level) ?? 'info'
    const text = str(payload.text) ?? ''
    this.contextMessage(seq, time, level === 'info' ? text : `[${level}] ${text}`, { kind: 'notice', level, form: 'notice' })
  }

  /** 注入上下文（上游 user/message 的非 user 来源 → 轨迹的 context 行）。 */
  private contextMessage(seq: number, time: number, text: string, source: Json): void {
    this.emit({
      type: 'user/message', seq, time, surfaceOp: 'append',
      data: { id: `ctx:${String(seq)}`, role: 'user', content: textBlocks(text), source },
    })
  }

  // ── 压缩 ──────────────────────────────────────────────────────

  private onCompactionStarted(seq: number, time: number): void {
    this.flushMessage()
    this.compactionId = `compact:${String(seq)}`
    // 回合内的压缩归该轮；轮间手动压缩是独立段（上游 turn: null）。
    this.push({
      type: 'compaction/start', seq, time,
      data: { compactionId: this.compactionId, turn: this.turnOpen ? this.turn : null },
    })
  }

  private onCompactionDone(seq: number, time: number, payload: Json): void {
    const compactionId = this.compactionId !== '' ? this.compactionId : `compact:${String(seq)}`
    this.compactionId = ''
    const summary = str(payload.summary) ?? ''
    this.push({
      type: 'compaction/summary', seq: seq - 0.05, time,
      data: {
        compactionId,
        summary: textBlocks(summary),
        provider: this.provider,
        ...(this.model === undefined ? {} : { model: this.model }),
      },
    })
    this.push({ type: 'compaction/end', seq, time, data: { compactionId } })
  }

  // ── 输出缓冲 ──────────────────────────────────────────────────

  /** 本步消息未发出时，其后的步内事件先扣住，随消息一起按 seq 发出。 */
  private emit(event: SessionEvent): void {
    if (this.message !== undefined && !this.message.live) this.held.push(event)
    else this.push(event)
  }

  /** 发出本步消息（含 tool-call 块与用量），再按 seq 发出扣住的步内事件。 */
  private flushMessage(): void {
    const message = this.message
    if (message !== undefined && !message.live) {
      message.live = true
      this.push({
        type: 'assistant/message', seq: message.seq, time: message.time, surfaceOp: 'append',
        data: {
          turn: message.turn,
          step: message.step,
          message: {
            id: `a:${String(message.seq)}`, role: 'assistant',
            content: message.content,
            // 日志不记模型名时省略 model（视图只在有值时显示「模型」行）。
            source: {
              kind: 'model', provider: this.provider,
              ...(this.model === undefined ? {} : { model: this.model }),
            },
          },
          stream: message.stream,
          ...(message.usage === undefined ? {} : { usage: message.usage }),
        },
      })
    }
    const held = this.held
    this.held = []
    held.sort((left, right) => left.seq - right.seq)
    for (const event of held) this.push(event)
  }

  /** 保序发出：合成事件恒在已发事件之后，重复 seq 小步进让开。 */
  private push(event: SessionEvent): void {
    const e = event as { seq: number }
    if (!Number.isFinite(e.seq) || e.seq <= this.lastSeq) e.seq = this.lastSeq + GAP
    while (this.usedSeqs.has(e.seq)) e.seq += GAP
    this.usedSeqs.add(e.seq)
    this.lastSeq = e.seq
    this.lastTime = Math.max(this.lastTime, event.time)
    this.out.push(event)
  }

  /** (lo, hi) 之间的空闲 seq；优先取中点，占用时向 hi 逼近。 */
  private seqBetween(lo: number, hi: number): number {
    let seq = hi - lo > 1 ? (lo + hi) / 2 : hi - 0.45
    for (let guard = 0; guard < 40 && (seq <= lo || this.usedSeqs.has(seq)); guard += 1) seq = (seq + hi) / 2
    return seq
  }

  /**
   * 收步：有增量而没有落消息的尝试（失败/被打断）先落 assistant/attempt
   * （上游口径：attempt 保存这段流的时序），再 step/end。
   */
  private closeStep(attemptSeq: number, endSeq: number): void {
    if (!this.stepOpen) return
    if (this.stepStreamTouched) this.push(this.attemptEvent(attemptSeq, this.lastTime))
    this.push(this.stepEnd(endSeq, this.lastTime))
  }

  private stepEnd(seq: number, time: number): SessionEvent {
    this.stepOpen = false
    this.stepStreamTouched = false
    return { type: 'step/end', seq, time, data: { turn: this.turn, step: this.step } }
  }

  /** 没有落消息的一次模型尝试：上游 assistant/attempt 保存这段流（TTFT 等）。 */
  private attemptEvent(seq: number, time: number): SessionEvent {
    const event: SessionEvent = { type: 'assistant/attempt', seq, time, data: { turn: this.turn, step: this.step, stream: this.streamRecords() } }
    this.stepStreamTouched = false
    return event
  }

  private streamRecords(): AssistantStreamRecord[] {
    const records: AssistantStreamRecord[] = []
    const reasoning = streamRecordsOf(this.reasoning, 'reasoning-chunks')
    const text = streamRecordsOf(this.text, 'text-chunks')
    if (reasoning !== undefined) records.push(reasoning)
    if (text !== undefined) records.push(text)
    return records
  }

  private resetDelta(): void {
    this.reasoning = freshRun()
    this.text = freshRun()
    this.nextBlockIndex = 0
  }
}

function freshRun(): DeltaRun {
  return { index: undefined, times: [], texts: [] }
}
