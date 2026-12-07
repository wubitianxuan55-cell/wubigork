// adapter/events 直译单测：日志条目 → 上游 SessionEvent 流的形状/顺序断言。
// 覆盖：轮/步边界与合成 seq 保序、工具调用并入助手消息的 tool-call 块、
// 页首落在步中间的续译、崩溃遗留孤儿轮收尾、子代理挂父调用树、压缩三连、
// 重试、注意力事务伪调用、错误/中止的回合收尾、session/end-seed。
import { describe, expect, it } from 'vitest'
import { TrajectoryTranslator, toolSchemaOf, turnEndReason, type TranslatorInit } from './events'
import type { TrajectoryLogEntry } from '../../lib/types/trajectory'
import type { SessionEvent } from '../shim/sessionTypes'

const BASE = 1750000000
const HEAD: TranslatorInit = { turnBase: 0, stepBase: 0, turnOpen: false, atLogHead: true }

function entry(seq: number, sec: number, kind: string, payload: unknown): TrajectoryLogEntry {
  return { seq, ts: BASE + sec, kind, payload }
}

const SCHEMA = JSON.stringify({
  name: 'bash',
  description: '执行一条 shell 命令',
  parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
})
const HEADER = { system: '你是办公助手', tools: [{ name: 'bash', schema: SCHEMA, source: 'builtin' }], provider: 'gaea' }

/** 一段完整的一步：请求头 → 推理/正文增量 → 消息 → 用量。 */
function step(seq: number, reasoning: string, text: string, header: unknown = { systemSame: true, toolsSame: true }): TrajectoryLogEntry[] {
  return [
    entry(seq, seq, 'request_header', header),
    entry(seq + 1, seq, 'reasoning', { reasoning: '', text: reasoning }),
    entry(seq + 2, seq, 'text', { reasoning: '', text }),
    entry(seq + 3, seq, 'message', { reasoning, text }),
    entry(seq + 4, seq, 'usage', { promptTokens: 100, completionTokens: 20, totalTokens: 120, cacheHitTokens: 60 }),
  ]
}

function types(events: readonly SessionEvent[]): string[] {
  return events.map((event) => event.type)
}

function of(events: readonly SessionEvent[], type: string): SessionEvent[] {
  return events.filter((event) => event.type === type)
}

function data(event: SessionEvent | undefined): Record<string, unknown> {
  return (event as unknown as { data: Record<string, unknown> } | undefined)?.data ?? {}
}

function seqs(events: readonly SessionEvent[]): number[] {
  return events.map((event) => event.seq as number)
}

/** 一轮两步：两步之间夹一对工具调用（真实日志的典型形态）。 */
function oneTurn(): TrajectoryLogEntry[] {
  return [
    entry(1, 0, 'user_message', { content: '看看工作区里有哪些材料' }),
    entry(1, 0, 'turn_started', { trigger: 'user' }),
    ...step(2, '先列目录', '我先看一下工作区。', HEADER),
    entry(7, 7, 'tool_dispatch', { id: 'c1', name: 'bash', args: '{"command":"ls"}', turn: 1 }),
    entry(8, 8, 'tool_result', { id: 'c1', name: 'bash', output: '方案说明.md', turn: 1 }),
    ...step(9, '整理', '工作区里有方案说明。'),
    entry(14, 20, 'turn_done', { err: '' }),
  ]
}

describe('TrajectoryTranslator', () => {
  it('一轮两步：事件形状与顺序对齐上游契约', () => {
    const events = new TrajectoryTranslator(HEAD).translate(oneTurn())
    expect(types(events)).toEqual([
      'turn/start',
      'user/message',
      'system/message',
      'step/start',
      'request/header',
      'assistant/live-chunk',
      'assistant/live-chunk',
      'assistant/message',
      'tool/call',
      'tool/result',
      'step/end',
      'step/start',
      'request/header',
      'assistant/live-chunk',
      'assistant/live-chunk',
      'assistant/message',
      'step/end',
      'turn/end',
    ])
    // 合成事件保序：输出 seq 严格递增。
    const outSeqs = seqs(events)
    for (let i = 1; i < outSeqs.length; i += 1) expect(outSeqs[i]).toBeGreaterThan(outSeqs[i - 1] as number)

    expect(data(events[0])).toEqual({ turn: 1 })
    // 用户输入延迟到 turn/start 之后（写端口序：user_message 先落且同 seq）；
    // 载荷是上游的扁平 UserMessage。
    expect(data(of(events, 'user/message')[0])).toMatchObject({
      role: 'user',
      content: [{ type: 'text', text: '看看工作区里有哪些材料' }],
      source: { kind: 'user' },
    })
    // 系统提示走原生 system/message（turn/step 坐标齐备）。
    expect(data(of(events, 'system/message')[0])).toMatchObject({
      turn: 1, step: 1,
      message: { role: 'system', content: [{ type: 'text', text: '你是办公助手' }], source: { kind: 'system-prompt' } },
    })
    // 请求头：config.provider、tools 是 {name, description, parameters} 对象。
    const headers = of(events, 'request/header')
    expect(data(headers[0]).header).toEqual({
      config: { provider: 'gaea' },
      tools: [{ name: 'bash', description: '执行一条 shell 命令', parameters: JSON.parse(SCHEMA).parameters }],
    })
    expect(data(headers[0]).reason).toBe('initial')
    expect(data(headers[1]).reason).toBe('change')
    // 步号是轮内绝对序：1、2；step/end 与下一个 step/start 交错。
    expect(of(events, 'step/start').map((event) => data(event))).toEqual([
      { turn: 1, step: 1 }, { turn: 1, step: 2 },
    ])
    expect(of(events, 'step/end').map((event) => data(event))).toEqual([
      { turn: 1, step: 1 }, { turn: 1, step: 2 },
    ])
    // 时间戳：日志秒 → 毫秒。
    expect(events[0]?.time).toBe(BASE * 1000)
  })

  it('工具调用并入助手消息的 tool-call 块，消息发出后才是 tool/call 与 tool/result', () => {
    const events = new TrajectoryTranslator(HEAD).translate(oneTurn())
    const messages = of(events, 'assistant/message')
    expect(messages).toHaveLength(2)
    const first = data(messages[0]) as { message: { content: unknown[]; source: unknown }; usage: unknown; stream: unknown[] }
    expect(first.message.content).toEqual([
      { type: 'reasoning', text: '先列目录' },
      { type: 'text', text: '我先看一下工作区。' },
      { type: 'tool-call', id: 'c1', name: 'bash', arguments: '{"command":"ls"}' },
    ])
    // 日志不记模型名：source 只带 provider（视图据此不显示「模型」行）。
    expect(first.message.source).toEqual({ kind: 'model', provider: 'gaea' })
    // 用量是互斥桶：promptTokens(100) 扣掉缓存命中(60) 放「输入/其他」；日志不记缓存写入。
    expect(first.usage).toEqual({ inputTokens: 40, outputTokens: 20, cacheReadTokens: 60 })
    // 压缩流记录：推理/正文各一条，块序 0/1（本例两段增量同秒落盘）。
    expect(first.stream).toEqual([
      { type: 'reasoning-chunks', time0: (BASE + 2) * 1000, index: 0, dt: [], texts: ['先列目录'] },
      { type: 'text-chunks', time0: (BASE + 2) * 1000, index: 1, dt: [], texts: ['我先看一下工作区。'] },
    ])
    // tool/call 紧随消息；tool/result 带 callId 与 source.kind=tool。
    const [call, result] = of(events, 'tool/call').concat(of(events, 'tool/result'))
    expect(data(call)).toEqual({ turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"ls"}' })
    expect(data(result)).toMatchObject({
      turn: 1, step: 1,
      message: { role: 'tool', toolCallId: 'c1', source: { kind: 'tool', callId: 'c1' }, content: [{ type: 'text', text: '方案说明.md' }], isError: false },
    })
    expect((call as { seq: number }).seq).toBeLessThan((result as { seq: number }).seq)
    expect((messages[0] as { seq: number }).seq).toBeLessThan((call as { seq: number }).seq)
    // 回合收尾。
    expect(data(of(events, 'turn/end')[0])).toEqual({ turn: 1, reason: { kind: 'completed' } })
  })

  it('页首落在步中间：沿绝对轮/步号续译，首个请求头 reason=resume', () => {
    const init: TranslatorInit = { turnBase: 3, stepBase: 2, turnOpen: true, atLogHead: false }
    const events = new TrajectoryTranslator(init).translate([
      ...step(900, '想', '答', HEADER),
      entry(905, 905, 'turn_done', { err: '' }),
    ])
    expect(of(events, 'step/start').map((event) => data(event))).toEqual([{ turn: 3, step: 3 }])
    expect(data(of(events, 'request/header')[0]).reason).toBe('resume')
    expect(data(of(events, 'turn/end')[0])).toEqual({ turn: 3, reason: { kind: 'completed' } })
  })

  it('页首落在消息之后：只见到工具结果时补一个 tool-call 块，结果挂得进本步', () => {
    const init: TranslatorInit = { turnBase: 1, stepBase: 1, turnOpen: true, atLogHead: false }
    const events = new TrajectoryTranslator(init).translate([
      entry(50, 50, 'tool_result', { id: 'c9', name: 'bash', output: 'ok', turn: 1 }),
      entry(51, 51, 'turn_done', { err: '' }),
    ])
    const messages = of(events, 'assistant/message')
    expect(messages).toHaveLength(1)
    expect(data(messages[0])).toMatchObject({
      turn: 1, step: 1,
      message: { content: [{ type: 'tool-call', id: 'c9', name: 'bash', arguments: '' }] },
    })
    expect(data(of(events, 'tool/result')[0])).toMatchObject({ turn: 1, step: 1 })
    expect(types(events)).toEqual(['assistant/message', 'tool/result', 'step/end', 'turn/end'])
  })

  it('崩溃遗留的孤儿轮：下一个 turn_started 处补 interrupted 收尾', () => {
    const init: TranslatorInit = { turnBase: 2, stepBase: 1, turnOpen: true, atLogHead: false }
    const events = new TrajectoryTranslator(init).translate([
      entry(30, 30, 'user_message', { content: '继续' }),
      entry(30, 30, 'turn_started', { trigger: 'user' }),
      ...step(31, '想', '答'),
    ])
    expect(types(events).slice(0, 4)).toEqual(['step/end', 'turn/end', 'turn/start', 'user/message'])
    expect(data(events[1])).toEqual({ turn: 2, reason: { kind: 'interrupted' } })
    expect(data(events[2])).toEqual({ turn: 3 })
    expect(data(of(events, 'step/start')[0])).toEqual({ turn: 3, step: 1 })
  })

  it('回合出错/中止：turn/end 的 reason 形状对齐上游', () => {
    const failed = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      ...step(2, '', '答了一半', HEADER),
      entry(7, 7, 'turn_done', { err: 'upstream timeout' }),
    ])
    expect(data(of(failed, 'turn/end')[0])).toEqual({ turn: 1, reason: { kind: 'error', error: { message: 'upstream timeout' } } })
    const aborted = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      ...step(2, '', '答了一半', HEADER),
      entry(7, 7, 'turn_done', { err: 'context canceled' }),
    ])
    expect(data(of(aborted, 'turn/end')[0])).toEqual({ turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } })
    expect(turnEndReason(undefined)).toEqual({ kind: 'completed' })
  })

  it('子代理的调用挂父调用树：ptc-dispatch 带 rootCallId', () => {
    const events = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      ...step(2, '', '我派个子代理', HEADER),
      entry(7, 7, 'tool_dispatch', { id: 'task1', name: 'subagent', args: '{"task":"核对"}', turn: 1 }),
      entry(8, 8, 'tool_dispatch', { id: 'child1', name: 'read_file', args: '{"path":"a.md"}', parentId: 'task1', turn: 1 }),
      entry(9, 9, 'tool_result', { id: 'child1', name: 'read_file', output: '内容', parentId: 'task1', turn: 1 }),
      entry(10, 10, 'subagent_message', { text: '核对完成', ref: 'sa_1', parentId: 'task1' }),
      entry(11, 11, 'tool_result', { id: 'task1', name: 'subagent', output: 'done', turn: 1 }),
      entry(12, 12, 'turn_done', { err: '' }),
    ])
    // 子调用不另起顶层 tool/call：只有根调用 task1 一条。
    expect(of(events, 'tool/call').map((event) => data(event).callId)).toEqual(['task1'])
    expect(data(of(events, 'tool/ptc-dispatch-start')[0])).toEqual({
      rootCallId: 'task1', parentCallId: 'task1', subCallId: 'child1', name: 'read_file', arguments: { path: 'a.md' },
    })
    const dispatches = of(events, 'tool/ptc-dispatch').map((event) => data(event))
    expect(dispatches).toHaveLength(2)
    expect(dispatches[0]).toMatchObject({ rootCallId: 'task1', parentCallId: 'task1', subCallId: 'child1', isError: false })
    expect(dispatches[1]).toMatchObject({ rootCallId: 'task1', subCallId: 'subagent:10', name: 'subagent', arguments: { ref: 'sa_1' } })
    // 根调用的 tool-call 块仍在助手消息里（工具行锚点）。
    const message = data(of(events, 'assistant/message')[0]) as { message: { content: unknown[] } }
    expect(message.message.content).toEqual([
      { type: 'text', text: '我派个子代理' },
      { type: 'tool-call', id: 'task1', name: 'subagent', arguments: '{"task":"核对"}' },
    ])
  })

  it('重试：llm/retry 带重试位；有增量而无消息的尝试落 assistant/attempt，重试仍在同一步', () => {
    const events = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      entry(2, 2, 'request_header', HEADER),
      entry(3, 3, 'text', { text: '断在半' }),
      entry(4, 4, 'retrying', { attempt: 1, max: 3 }),
      ...step(5, '', '重试成功'),
      entry(10, 10, 'turn_done', { err: '' }),
    ])
    const retry = of(events, 'llm/retry')
    expect(retry).toHaveLength(1)
    expect(data(retry[0])).toMatchObject({ turn: 1, step: 1, mode: 'normal', retry: 1, maxRetries: 3 })
    // 首次失败的尝试：attempt 保存这段流；retry 之后开始新尝试（块序归零）。
    const attempts = of(events, 'assistant/attempt')
    expect(attempts).toHaveLength(1)
    expect(data(attempts[0])).toMatchObject({ turn: 1, step: 1 })
    expect(data(attempts[0]).stream).toEqual([{ type: 'text-chunks', time0: (BASE + 3) * 1000, index: 0, dt: [], texts: ['断在半'] }])
    expect(data(of(events, 'assistant/message')[0])).toMatchObject({ turn: 1, step: 1 })
    // 上游口径：重试发生在同一步内——不另起 step/start、中间不插 step/end。
    expect(of(events, 'step/start')).toHaveLength(1)
    expect(of(events, 'step/end')).toHaveLength(1)
    expect(types(events)).toEqual([
      'turn/start', 'system/message', 'step/start', 'request/header', 'assistant/live-chunk',
      'assistant/attempt', 'llm/retry', 'request/header', 'assistant/live-chunk', 'assistant/message',
      'step/end', 'turn/end',
    ])
  })

  it('注意力事务合成工具调用对：审批/提问完整问答进检查器', () => {
    const events = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      entry(2, 2, 'request_header', HEADER),
      entry(3, 3, 'approval_request', { id: 'ap1', tool: 'write_file', subject: 'a.txt', source: 'gate' }),
      entry(4, 4, 'approval_resolved', { id: 'ap1', decision: 'deny', outcome: 'denied', latency_ms: 80 }),
      entry(5, 5, 'ask_request', { id: 'q1', questions: [{ q: '选哪个？' }] }),
      entry(6, 6, 'ask_resolved', { id: 'q1', outcome: 'answered', latency_ms: 500 }),
      entry(7, 7, 'turn_done', { err: '' }),
    ])
    expect(of(events, 'tool/call').map((event) => data(event).name)).toEqual(['approval', 'ask'])
    const results = of(events, 'tool/result').map((event) => data(event).message as Record<string, unknown>)
    expect(results[0]).toMatchObject({ isError: true, toolCallId: 'approval:ap1' })
    expect(JSON.stringify(results[0]?.content)).toContain('deny')
    expect(results[1]).toMatchObject({ isError: false, toolCallId: 'ask:q1' })
    // 两个伪调用都挂在同一条（合成的）助手消息上。
    const message = data(of(events, 'assistant/message')[0]) as { message: { content: Array<{ id: string }> } }
    expect(message.message.content.map((block) => block.id)).toEqual(['approval:ap1', 'ask:q1'])
  })

  it('压缩三连：回合内归该轮，轮间 turn=null；摘要带 provider', () => {
    const events = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      entry(2, 2, 'request_header', HEADER),
      entry(3, 3, 'compaction_started', { trigger: 'auto' }),
      entry(4, 4, 'compaction_done', { summary: '压缩摘要', trigger: 'auto' }),
      entry(5, 5, 'turn_done', { err: '' }),
      entry(6, 6, 'compaction_started', { trigger: 'manual' }),
      entry(7, 7, 'compaction_done', { summary: '手动摘要' }),
    ])
    const starts = of(events, 'compaction/start').map((event) => data(event))
    expect(starts[0]).toMatchObject({ turn: 1 })
    expect(starts[1]).toMatchObject({ turn: null })
    const summaries = of(events, 'compaction/summary').map((event) => data(event))
    expect(summaries[0]).toMatchObject({ summary: [{ type: 'text', text: '压缩摘要' }], provider: 'gaea' })
    expect(of(events, 'compaction/end')).toHaveLength(2)
    expect(starts[0]?.compactionId).toBe(summaries[0]?.compactionId)
    expect(starts[1]?.compactionId).toBe(summaries[1]?.compactionId)
  })

  it('注入上下文：notice 与父调用不在窗口内的子代理回投降级成 user/message 上下文行', () => {
    const events = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      entry(2, 2, 'notice', { level: 'warn', text: '工作区已切换' }),
      entry(3, 3, 'subagent_message', { text: '孤儿回投', ref: 'sa_x' }),
      entry(4, 4, 'turn_done', { err: '' }),
    ])
    const messages = of(events, 'user/message').map((event) => data(event) as { content: { text: string }[]; source: Record<string, unknown> })
    expect(messages[0]).toMatchObject({ content: [{ type: 'text', text: '[warn] 工作区已切换' }], source: { kind: 'notice', level: 'warn' } })
    expect(messages[1]).toMatchObject({ content: [{ type: 'text', text: '孤儿回投' }], source: { kind: 'subagent', ref: 'sa_x' } })
  })

  it('重复 seq 与未知 kind：输出 seq 恒严格递增，未知条目不炸', () => {
    const events = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'turn_started', {}),
      entry(1, 1, 'some_future_kind', { foo: 1 }),
      entry(1, 1, 'request_header', HEADER),
      entry(1, 1, 'message', { text: '答' }),
      entry(1, 1, 'turn_done', { err: '' }),
    ])
    const outSeqs = seqs(events)
    for (let i = 1; i < outSeqs.length; i += 1) expect(outSeqs[i]).toBeGreaterThan(outSeqs[i - 1] as number)
    expect(new Set(outSeqs).size).toBe(outSeqs.length)
    expect(types(events)).not.toContain('some_future_kind')
  })

  it('跨批续译：增量批沿用步号与请求头去重基准，消息已发出后新调用重开修订消息', () => {
    const translator = new TrajectoryTranslator(HEAD)
    const first = translator.translate([
      entry(1, 1, 'turn_started', {}),
      ...step(2, '想', '答', HEADER),
    ])
    expect(types(first)).toEqual([
      'turn/start', 'system/message', 'step/start', 'request/header',
      'assistant/live-chunk', 'assistant/live-chunk', 'assistant/message',
    ])
    // 增量批：同一步里迟到的工具调用与结果（消息已发出）。
    const second = translator.translate([
      entry(7, 7, 'tool_dispatch', { id: 'c2', name: 'bash', args: '{"command":"pwd"}', turn: 1 }),
      entry(8, 8, 'tool_result', { id: 'c2', name: 'bash', output: '/ws', turn: 1 }),
      ...step(9, '', '好了'),
      entry(14, 14, 'turn_done', { err: '' }),
    ])
    expect(types(second)).toEqual([
      'assistant/message', 'tool/call', 'tool/result', 'step/end',
      'step/start', 'request/header', 'assistant/live-chunk', 'assistant/message', 'step/end', 'turn/end',
    ])
    // 修订消息：原有推理/正文块保留，追加迟到的 tool-call 块（工具行才挂得进本步）。
    const revised = data(of(second, 'assistant/message')[0]) as { step: number; message: { content: unknown[] } }
    expect(revised.step).toBe(1)
    expect(revised.message.content).toEqual([
      { type: 'reasoning', text: '想' },
      { type: 'text', text: '答' },
      { type: 'tool-call', id: 'c2', name: 'bash', arguments: '{"command":"pwd"}' },
    ])
    // 增量批首条请求头带 toolsSame（Go 侧以页首之前的请求头为基准）→ 沿用上一批的工具表。
    const header = data(of(second, 'request/header')[0]).header as { tools: unknown[] }
    expect(header.tools).toEqual([{ name: 'bash', description: '执行一条 shell 命令', parameters: JSON.parse(SCHEMA).parameters }])
    // 跨批 seq 不回退。
    expect(seqs(second)[0]).toBeGreaterThan(seqs(first).at(-1) as number)
  })

  it('endSeed：静止态给尾部收口（孤儿轮 interrupted + end-seed），幂等且空日志不动', () => {
    const translator = new TrajectoryTranslator(HEAD)
    expect(translator.endSeed()).toEqual([])
    translator.translate([
      entry(1, 1, 'turn_started', {}),
      entry(2, 2, 'request_header', HEADER),
      entry(3, 3, 'text', { text: '还在写' }),
    ])
    const seed = translator.endSeed()
    expect(types(seed)).toEqual(['assistant/attempt', 'step/end', 'turn/end', 'session/end-seed'])
    expect(data(seed[2])).toEqual({ turn: 1, reason: { kind: 'interrupted' } })
    expect(translator.endSeed()).toEqual([])
  })

  it('toolSchemaOf：整份定义 JSON → {name, description, parameters}；残缺给最小诚实形状', () => {
    expect(toolSchemaOf({ name: 'bash', schema: SCHEMA })).toEqual({
      name: 'bash', description: '执行一条 shell 命令', parameters: JSON.parse(SCHEMA).parameters,
    })
    expect(toolSchemaOf({ name: 'x', schema: '{}' })).toEqual({ name: 'x', description: '', parameters: {} })
    expect(toolSchemaOf({ name: 'y' })).toEqual({ name: 'y', description: '', parameters: {} })
    expect(toolSchemaOf('nope')).toBeUndefined()
  })

  it('旧格式条目：system_message 与内嵌 tool_calls 的 assistant_message', () => {
    const events = new TrajectoryTranslator(HEAD).translate([
      entry(1, 1, 'system_message', { content: '系统提示' }),
      entry(2, 2, 'turn_started', {}),
      entry(3, 3, 'request_header', { systemSame: true, toolsSame: true }),
      entry(4, 4, 'assistant_message', { text: '答', tool_calls: [{ id: 'c1', name: 'bash', args: '{}' }] }),
      entry(5, 5, 'turn_done', { err: '' }),
    ])
    expect(data(of(events, 'system/message')[0]).message).toMatchObject({ content: [{ type: 'text', text: '系统提示' }] })
    const message = data(of(events, 'assistant/message')[0]) as { message: { content: unknown[] } }
    expect(message.message.content).toEqual([{ type: 'text', text: '答' }, { type: 'tool-call', id: 'c1', name: 'bash', arguments: '{}' }])
  })
})
