// shim for @deepseek-ai/dsh-llm/assistant-stream —— 助手流压缩记录的读取面。
// 上游 assistant-stream.ts（dsh-v0.2.3-alpha.4）的忠实最小拷贝：record 类型 +
// isTokenDelta + runFirstTokenTime + assistantStreamFirstTokenTime。轨迹助手
// 定义（trajectory-assistant-definition.ts:201）用它从 assistant 事件的
// data.stream 压缩记录读首个 token 时刻（TTFT）。gaea adapter 会为每条助手
// 消息构造同构的 text-chunks/reasoning-chunks 压缩记录（time0+dt 口径一致），
// 时间轴 Overview 的 TTFT/解码分段由此点亮。上游原文件还带 BlockAssembler
// 累加器与可见性读取（./assembler.ts 闭包），gaea 数据路径不消费，不取。

import type { StreamChunk } from './llmTypes.ts'

/** One model chunk paired with its original Session timestamp. */
export interface TimedStreamChunk {
  readonly time: number
  readonly chunk: StreamChunk
}

/** Lossless compact records embedded in durable Assistant attempt events. */
export type AssistantStreamRecord =
  | {
    readonly type: 'text-chunks'
    readonly time0: number
    readonly index: number
    readonly dt: readonly number[]
    readonly texts: readonly string[]
  }
  | {
    readonly type: 'reasoning-chunks'
    readonly time0: number
    readonly index: number
    readonly dt: readonly number[]
    readonly texts: readonly string[]
  }
  | {
    readonly type: 'tool-call-chunks'
    readonly time0: number
    readonly index: number
    readonly dt: readonly number[]
    readonly id: string
    readonly name?: string
    readonly args: readonly string[]
  }
  | { readonly type: 'chunk'; readonly time: number; readonly chunk: StreamChunk }

/** One packed delta run: every compact record except a raw `chunk`. */
export type AssistantStreamRun = Exclude<AssistantStreamRecord, { type: 'chunk' }>

/** Whether one chunk carries the model's first output token for latency measurement. */
export function isTokenDelta(chunk: StreamChunk): boolean {
  switch (chunk.type) {
    case 'text-delta':
    case 'reasoning-delta':
      return chunk.text !== ''
    case 'tool-call-delta':
      return chunk.argumentsDelta !== '' || chunk.name !== undefined
    default:
      return false
  }
}

function firstRunMemberTime(run: AssistantStreamRun, predicate: (fragment: string) => boolean): number | undefined {
  const fragments = run.type === 'tool-call-chunks' ? run.args : run.texts
  let time = run.time0
  for (let index = 0; index < fragments.length; index += 1) {
    if (index > 0) time += run.dt[index - 1] as number
    if (predicate(fragments[index] as string)) return time
  }
  return undefined
}

/** Time of the first member of one packed run that isTokenDelta accepts. */
export function runFirstTokenTime(run: AssistantStreamRun): number | undefined {
  if (run.type === 'tool-call-chunks' && run.name !== undefined) return run.time0
  return firstRunMemberTime(run, (fragment) => fragment !== '')
}

/**
 * Time of the first token in one compact stream, read from the records themselves
 * and stopping at the first qualifying member.
 * @param stream - compact records from one durable Assistant settlement（gaea 侧
 *   允许 undefined：无流记录=首 token 时刻不可用，与上游「无 token」同语义）。
 * @returns the first token's time, or undefined when the stream carries no token.
 */
export function assistantStreamFirstTokenTime(stream: readonly AssistantStreamRecord[] | undefined): number | undefined {
  if (stream === undefined) return undefined
  for (const record of stream) {
    const time = record.type === 'chunk'
      ? (isTokenDelta(record.chunk) ? record.time : undefined)
      : runFirstTokenTime(record)
    if (time !== undefined) return time
  }
  return undefined
}
