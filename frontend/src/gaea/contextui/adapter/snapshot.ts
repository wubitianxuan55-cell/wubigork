// gaea ContextTimeline → upstream dsh-context Snapshot (the "contextTimeline" seat
// projection) and its sibling seats. This is the single place where gaea's shapes are
// translated, so three conventions meet here:
//  - time: gaea logs unix seconds; the upstream view formats with new Date(t), i.e.
//    milliseconds. Every time field is converted here, once.
//  - request seq: upstream keys a request by its RESPONSE message seq (header.seq <
//    request.seq picks that step's own header; nodes with seq < request.seq are what
//    the model saw). gaea's RequestRecord.seq is the header seq; responseSeq is the
//    response row.
//  - system prompt nodes are keyed "header seq − 1": the browser fetches system text
//    and tool schemas by two different seqs (system node seq and header seq); in gaea
//    both live on the request_header row, so the system node borrows the row before
//    (always between the previous response and this header — usage follows message).
//  - system / tools surface nodes are dropped from `nodes`: upstream draws them from
//    `systems` + `contextHeaders`, and its node categories exclude them.
import type {
  ContextCategory,
  ContextCommandPage,
  ContextCommandRecord,
  ContextCommandStats,
  ContextEvent,
  ContextHeaders,
  ContextRequestRecord,
  ContextSurfaceNode,
  ContextTimeline,
  ContextTiming,
  FileActivity,
} from '../../lib/types/context'
import type {
  CommandRecord,
  CommandStats,
  ContextBreakdown,
  ContextEventRecord,
  ContextPressure,
  FileOpRecord,
  HeaderRecord,
  HeaderTool,
  RequestRecord,
  SessionCostRead,
  SessionCostUsage,
  Snapshot,
  SurfaceNode,
  SystemPromptNode,
  TimingSpan,
  TimingTotals,
  TokenUsage,
  TimelineCounts,
} from '../vendor/src/shared/types'

const SYSTEM_KEY_OFFSET = 1
/** gaea 预览截断长度（折叠层常量）：达到即视为被截断。 */
const CMD_PREVIEW_MAX = 240
/** 美元兑人民币固定汇率，与上游 shared/pricing.ts 的 USD_PER_CNY 同值（上游未导出；
 * snapshot.test 用 toCurrency 往返钉住两者一致）。 */
export const USD_PER_CNY = 0.15

/** unix 秒 → 毫秒；未知 / 非法时间返回 undefined。 */
export function msOf(sec: number | null | undefined): number | undefined {
  return typeof sec === 'number' && Number.isFinite(sec) && sec > 0 ? sec * 1000 : undefined
}

/** 系统提示词节点的读取键（见文件头）。 */
export function systemSeqOf(headerSeq: number): number {
  return Math.max(0, headerSeq - SYSTEM_KEY_OFFSET)
}

export function totalOf(c: ContextCategory): number {
  return c.system + c.tools + c.user + c.inject + c.skill + c.assistant + c.tool
}

function messageTokensOf(c: ContextCategory): number {
  return c.user + c.inject + c.skill + c.assistant + c.tool
}

export function requestOf(r: ContextRequestRecord): RequestRecord {
  const c = r.category
  const tps = r.outputTokens !== undefined && r.activeMs !== undefined && r.activeMs > 0
    ? Math.round((r.outputTokens * 10_000) / r.activeMs) / 10
    : undefined
  return {
    seq: r.responseSeq !== undefined && r.responseSeq > 0 ? r.responseSeq : r.seq,
    time: msOf(r.ts) ?? 0,
    turn: r.turn,
    step: r.step,
    total: totalOf(c),
    system: c.system,
    tools: c.tools,
    user: c.user,
    inject: c.inject,
    assistant: c.assistant,
    tool: c.tool,
    ...(c.skill > 0 ? { skill: c.skill } : {}),
    ...(r.promptTokens !== undefined ? { prompt: r.promptTokens } : {}),
    ...(r.cacheHitTokens !== undefined ? { cacheRead: r.cacheHitTokens } : {}),
    ...(r.outputTokens !== undefined ? { output: r.outputTokens } : {}),
    ...(r.activeMs !== undefined ? { activeMs: r.activeMs } : {}),
    ...(tps !== undefined ? { tps } : {}),
  }
}

export function eventOf(e: ContextEvent): ContextEventRecord {
  const kind: ContextEventRecord['kind'] = e.kind === 'compact' ? 'compaction' : e.kind === 'switch' ? 'model' : e.kind
  const tokens = e.delta ?? 0
  const detail = e.detail !== undefined && e.detail !== '' ? e.detail : e.source
  return {
    seq: e.seq,
    time: msOf(e.ts) ?? 0,
    kind,
    ...(e.form !== undefined && e.form !== '' ? { form: e.form } : {}),
    ...(tokens !== 0 ? { tokens, grossTokens: Math.abs(tokens) } : {}),
    ...(e.count ? { count: e.count } : {}),
    ...(e.sub ? { sub: e.sub } : {}),
    ...(e.name ? { name: e.name } : {}),
    ...(e.agent ? { agent: e.agent } : {}),
    ...(detail ? { detail } : {}),
    ...(e.items !== undefined && e.items.length > 0 ? { items: e.items } : {}),
    ...(e.from ? { from: e.from } : {}),
    ...(e.to ? { to: e.to } : {}),
    turn: e.turn,
    step: e.step,
  }
}

/** inject 节点的源形态在事件流里（同一 seq 的 inject 事件），节点本身只带文本。 */
function injectFormsOf(events: ContextEvent[]): Map<number, string> {
  const forms = new Map<number, string>()
  for (const e of events) {
    if (e.kind === 'inject' && e.form !== undefined && e.form !== '' && !forms.has(e.seq)) forms.set(e.seq, e.form)
  }
  return forms
}

export function nodeOf(n: ContextSurfaceNode, injectForms?: Map<number, string>): SurfaceNode | null {
  if (n.cat === 'system' || n.cat === 'tools') return null
  const time = msOf(n.ts)
  const form = n.cat === 'inject' ? injectForms?.get(n.seq) : undefined
  return {
    seq: n.seq,
    ...(time !== undefined ? { time } : {}),
    cat: n.cat,
    tokens: n.tokens,
    ...(n.reasoning ? { reasoning: n.reasoning } : {}),
    ...(n.answerTokens ? { answerTokens: n.answerTokens } : {}),
    ...(n.callTokens ? { callTokens: n.callTokens } : {}),
    ...(n.gone !== undefined && n.gone !== null ? { gone: n.gone } : {}),
    ...(form !== undefined ? { form } : {}),
    ...(n.text ? { text: n.text } : {}),
    ...(n.tool ? { tool: n.tool } : {}),
    ...(n.err ? { err: true } : {}),
    ...(n.name ? { skill: n.name } : {}),
  }
}

function fileKindOf(tool: string, action: string): FileOpRecord['kind'] {
  if (action === 'write' || action === 'move') return 'write'
  return tool === 'grep' ? 'search' : 'read'
}

export function fileOpOf(f: FileActivity): FileOpRecord {
  return {
    seq: f.seq,
    path: f.path,
    kind: fileKindOf(f.tool, f.action),
    tool: f.tool,
    time: msOf(f.ts) ?? 0,
    err: false,
    added: f.added ?? 0,
    removed: f.removed ?? 0,
    ...(f.hits !== undefined ? { hits: f.hits } : {}),
  }
}

export function commandOf(c: ContextCommandRecord): CommandRecord {
  const cmd = c.cmd ?? ''
  const end = msOf(c.end)
  return {
    seq: c.seq,
    ...(c.resultSeq ? { resultSeq: c.resultSeq } : {}),
    time: msOf(c.time) ?? 0,
    tool: c.tool,
    ...(cmd !== '' ? { cmd, ...(cmd.length >= CMD_PREVIEW_MAX ? { cmdTruncated: true as const } : {}) } : {}),
    turn: c.turn,
    step: c.step,
    start: msOf(c.start) ?? 0,
    ...(end !== undefined ? { end } : {}),
    status: c.status,
    ...(c.exit !== undefined && c.exit !== 0 ? { exit: c.exit } : {}),
    err: c.err === true,
    ...(c.outChars ? { outChars: c.outChars } : {}),
    ...(c.truncated ? { outTruncated: true as const } : {}),
    ...(c.background ? { background: true as const } : {}),
    ...(c.derived ? { derived: true as const } : {}),
  }
}

export function commandStatsOf(s: ContextCommandStats | undefined): CommandStats | undefined {
  if (s === undefined) return undefined
  return { runs: s.runs ?? 0, failed: s.failed ?? 0, ms: s.ms ?? 0, bg: s.bg ?? 0 }
}

export function commandPageOf(page: ContextCommandPage): { commands: CommandRecord[]; atStart: boolean; total: number } {
  return { commands: (page.commands ?? []).map(commandOf), atStart: page.atStart === true, total: page.total ?? 0 }
}

export function timingOf(t: ContextTiming | undefined): TimingTotals | null {
  if (t === undefined) return null
  // gaea 用有序数组承载「按耗时降序」的排行；上游要 {名字: {calls, ms}} 字典。
  const tools: Record<string, { calls: number; ms: number }> = {}
  for (const row of t.tools ?? []) tools[row.name] = { calls: row.calls, ms: row.ms }
  const out: TimingTotals = {
    wallMs: t.wallMs ?? 0,
    ttftMs: t.ttftMs ?? 0,
    genMs: t.genMs ?? 0,
    calls: t.calls ?? 0,
    toolsMs: t.toolsMs ?? 0,
    toolCalls: t.toolCalls ?? 0,
    tools,
    ...(t.reasoningMs !== undefined ? { reasoningMs: t.reasoningMs } : {}),
    ...(t.reasoningBlocks !== undefined ? { reasoningBlocks: t.reasoningBlocks } : {}),
    ...(t.textMs !== undefined ? { textMs: t.textMs } : {}),
    ...(t.textBlocks !== undefined ? { textBlocks: t.textBlocks } : {}),
    // 输出速度 = 输出 token / 生成时长（上游 speedTokens / speedMs）。
    ...(t.outputTokens !== undefined && t.outputTokens > 0 && t.genMs !== undefined && t.genMs > 0
      ? { speedTokens: t.outputTokens, speedMs: t.genMs }
      : {}),
  }
  return out
}

/** 会话用量四桶（上游 tokenUsage 座位）：按请求记录累加，范围 = 保留窗口内的请求。 */
export function tokenUsageOf(tl: ContextTimeline): TokenUsage {
  let uncachedInputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  for (const r of tl.requests ?? []) {
    uncachedInputTokens += r.cacheMissTokens ?? 0
    cacheReadTokens += r.cacheHitTokens ?? 0
    outputTokens += r.outputTokens ?? 0
  }
  // gaea 日志不记缓存写入用量：如实为 0，不估算。
  return { uncachedInputTokens, outputTokens, cacheReadTokens, cacheWriteTokens: 0 }
}

/** 按「厂商 / 模型」归桶的用量（上游 SessionCostUsage）；没有用量的请求不入桶。 */
export function costOf(tl: ContextTimeline): SessionCostUsage | undefined {
  let any = false
  const out: SessionCostUsage = {}
  for (const r of tl.requests ?? []) {
    if (r.promptTokens === undefined && r.outputTokens === undefined) continue
    const provider = r.provider || tl.provider || 'gaea'
    const model = r.model || tl.model || 'default'
    const branch = (out[provider] ??= {})
    const usage = (branch[model] ??= {})
    const off = (usage.off ??= { uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0 })
    off.uncached += r.cacheMissTokens ?? 0
    off.cacheRead += r.cacheHitTokens ?? 0
    off.output += r.outputTokens ?? 0
    any = true
  }
  return any ? out : undefined
}

/**
 * 定价读取面（上游 SessionCostRead）：费率来自 gaea 的 usage 单价快照。没有单价
 * （本地引擎 / 提供方没配价格）时整体不给——上游拿到 ready:false 会重试三次去
 * 等定价，对永远没有定价的会话是无谓抖动。
 *
 * 币种：上游内部一律按美元记账（usd 字段），显示时再按固定汇率折成人民币
 * （shared/pricing.ts 的 toCurrency）。gaea 的费用是单价快照自带的币种（默认
 * 人民币），这里先按同一汇率换成美元，否则显示时会多折一次。
 */
export function costReadOf(tl: ContextTimeline): SessionCostRead | undefined {
  const rate = tl.rate
  if (rate === undefined || rate === null) return undefined
  const provider = tl.provider || 'gaea'
  const model = tl.model || 'default'
  const currency = (rate.currency || 'CNY').toUpperCase()
  const estimate = tl.stats?.costEstimate
  const amount = typeof estimate === 'number' && Number.isFinite(estimate) ? estimate : 0
  return {
    usd: currency === 'USD' ? amount : amount * USD_PER_CNY,
    ready: true,
    faces: [{
      provider,
      model,
      rate: { hit: rate.cacheHitPer1M ?? 0, miss: rate.inputPer1M ?? 0, write: 0, out: rate.outputPer1M ?? 0 },
      via: 'usage',
      confidence: 'high',
    }],
  }
}

function countsOf(tl: ContextTimeline, events: ContextEventRecord[]): TimelineCounts {
  const s = tl.stats
  return {
    turns: s.turns ?? 0,
    steps: s.steps ?? 0,
    // 上游把技能装载也计作一次注入（inject 事件 sub=skill）。
    injects: (s.injects ?? 0) + (s.skills ?? 0),
    compactions: s.compacts ?? 0,
    prunes: s.prunes ?? 0,
    ...(s.skills !== undefined ? { skills: s.skills } : {}),
    events: events.length,
    modelSwitches: events.filter((e) => e.kind === 'model').length,
  }
}

/** 系统提示词节点序列（上游 systems）：每个请求头一条，键 = 请求头序号 − 1。 */
export function systemsOf(headers: ContextHeaders | null | undefined): SystemPromptNode[] | undefined {
  const list = headers?.headers
  if (list === undefined || list === null || list.length === 0) return undefined
  const out: SystemPromptNode[] = []
  for (const h of list) {
    if (h.systemTokens === undefined || !(h.systemTokens > 0)) continue
    out.push({ seq: systemSeqOf(h.seq), time: msOf(h.time) ?? 0, tokens: h.systemTokens })
  }
  return out.length > 0 ? out : undefined
}

/** 请求头档案（上游 contextHeaders 座位）：系统 token + 逐工具 token。 */
export function toUpstreamHeaders(headers: ContextHeaders | null | undefined): import('../vendor/src/shared/types').ContextHeaders | null {
  if (headers === undefined || headers === null) return null
  const out: HeaderRecord[] = []
  for (const h of headers.headers ?? []) {
    const tools: HeaderTool[] = (h.tools ?? []).map((t) => ({
      name: t.name,
      tokens: t.tokens ?? 0,
      ...(t.plugin ? { plugin: t.plugin } : {}),
    }))
    out.push({
      seq: h.seq,
      time: msOf(h.time) ?? 0,
      ...(h.systemTokens !== undefined ? { systemTokens: h.systemTokens } : {}),
      tools,
    })
  }
  return { headers: out }
}

/** 上游 contextPressure 座位：当前占用 + 窗口。 */
export function toContextPressure(tl: ContextTimeline | null): ContextPressure | null {
  if (tl === null || !tl.window) return null
  return { pressureTokens: totalOf(tl.current), contextWindow: tl.window }
}

/** 上游 contextBreakdown 座位：系统 / 工具 / 消息三大块。 */
export function toContextBreakdown(tl: ContextTimeline | null): ContextBreakdown | null {
  if (tl === null) return null
  return { systemTokens: tl.current.system, toolsTokens: tl.current.tools, messageTokens: messageTokensOf(tl.current) }
}

/** 时间线的修订号：各集合里最大的日志行序号——日志增长才变，同一份数据恒定。 */
export function timelineRevOf(tl: ContextTimeline | null | undefined): number {
  if (tl === undefined || tl === null) return 0
  let rev = 0
  const see = (seq: number | undefined): void => {
    if (seq !== undefined && seq > rev) rev = seq
  }
  for (const r of tl.requests ?? []) see(r.seq)
  for (const e of tl.events ?? []) see(e.seq)
  for (const n of tl.nodes ?? []) see(n.seq)
  for (const f of tl.files ?? []) see(f.seq)
  for (const c of tl.commands ?? []) see(c.seq)
  return rev
}

const upstreamCache = new WeakMap<ContextTimeline, Snapshot>()

/** gaea 时间线 → 上游 Snapshot；同一份 gaea 对象只换算一次（下游按对象身份做派生缓存）。 */
export function toUpstreamTimeline(tl: ContextTimeline | null): Snapshot | null {
  if (tl === null) return null
  const cached = upstreamCache.get(tl)
  if (cached !== undefined) return cached
  const gaeaEvents = tl.events ?? []
  const injectForms = injectFormsOf(gaeaEvents)
  const events = gaeaEvents.map(eventOf)
  const requests = (tl.requests ?? []).map(requestOf)
  const nodes = (tl.nodes ?? []).map((n) => nodeOf(n, injectForms)).filter((n): n is SurfaceNode => n !== null)
  const archive = (tl.archive ?? []).map((n) => nodeOf(n, injectForms)).filter((n): n is SurfaceNode => n !== null)
  const lastRequest = requests[requests.length - 1]
  const c = tl.current
  const s = tl.stats
  const timing = timingOf(tl.timing)
  const cost = costOf(tl)
  const costRead = costReadOf(tl)
  const spans: TimingSpan[] | undefined = tl.spans !== undefined && tl.spans.length > 0
    ? tl.spans.map((span) => ({ kind: span.kind, start: span.start * 1000, end: span.end * 1000 }))
    : undefined
  const snapshot = {
    ok: tl.ok !== false,
    ...(tl.model ? { model: tl.model } : {}),
    ...(tl.provider ? { provider: tl.provider } : {}),
    contextWindow: tl.window,
    // 助手三拆进 current（上游 Token 圆环把「助手」拆成思考 / 回复 / 调用参数三段）。
    current: {
      ...c,
      total: totalOf(c),
      ...(tl.currentAssistant
        ? {
          assistantReasoning: tl.currentAssistant.reasoning,
          assistantAnswerTokens: tl.currentAssistant.answerTokens,
          assistantCallTokens: tl.currentAssistant.callTokens,
        }
        : {}),
    },
    ...(s.images ? { images: s.images } : {}),
    ...(s.assistantReasoning ? { generatedReasoning: s.assistantReasoning } : {}),
    ...(s.assistantAnswerTokens ? { generatedAnswerTokens: s.assistantAnswerTokens } : {}),
    ...(s.assistantCallTokens ? { generatedCallTokens: s.assistantCallTokens } : {}),
    ...(s.toolCalls ? { toolCalls: s.toolCalls } : {}),
    ...(tl.toolTally ? { toolTally: tl.toolTally } : {}),
    ...(tl.programTally ? { programTally: tl.programTally } : {}),
    ...(tl.humanInputs ? { humanInputs: tl.humanInputs } : {}),
    ...(tl.answers ? { answers: tl.answers } : {}),
    ...(tl.lastUser ? { lastUser: tl.lastUser } : {}),
    counts: countsOf(tl, events),
    ...(lastRequest === undefined ? {} : { last: { seq: lastRequest.seq, total: lastRequest.total, ...(lastRequest.prompt === undefined ? {} : { prompt: lastRequest.prompt }) } }),
    requests,
    events,
    nodes,
    droppedNodes: tl.nodesDropped ?? 0,
    archive,
    ...(tl.nodesFloor !== undefined ? { surfaceFloor: tl.nodesFloor } : {}),
    ...(timing !== null ? { timing } : {}),
    ...(cost !== undefined ? { cost } : {}),
    ...(costRead !== undefined ? { costRead } : {}),
    ...(spans !== undefined ? { spans } : {}),
    fileOps: (tl.files ?? []).map(fileOpOf),
    commands: (tl.commands ?? []).map(commandOf),
    ...(tl.commandStats !== undefined && tl.commandStats !== null ? { commandStats: commandStatsOf(tl.commandStats) } : {}),
  } as unknown as Snapshot
  // systems 取决于请求头档案（独立取数），不进这份缓存——由调用方按需叠加。
  upstreamCache.set(tl, snapshot)
  return snapshot
}

const headCache = new WeakMap<ContextTimeline, { headers: unknown; head: Snapshot }>()

/**
 * 带系统提示词序列的完整头（座位投影 `contextTimeline` 用）。没有请求头档案时
 * 退回不带 systems 的头（上游按 contextHeaders 兜底）。按（时间线, 请求头档案）
 * 对记忆：下游按头的对象身份做派生缓存，同一对数据必须给同一个头。
 */
export function toUpstreamHead(tl: ContextTimeline | null, headers: ContextHeaders | null | undefined): Snapshot | null {
  if (tl === null) return null
  const base = toUpstreamTimeline(tl)
  const systems = systemsOf(headers)
  if (systems === undefined) return base
  const key = headers ?? null
  const hit = headCache.get(tl)
  if (hit !== undefined && hit.headers === key) return hit.head
  const head = { ...base, systems } as Snapshot
  headCache.set(tl, { headers: key, head })
  return head
}
