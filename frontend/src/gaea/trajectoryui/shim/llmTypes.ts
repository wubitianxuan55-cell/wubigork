/* eslint-disable @typescript-eslint/ban-ts-comment -- 上游类型原样拷贝（vendored 轨迹/引擎消费的类型面），@ts-nocheck 是拷贝完整性的一部分 */
// shim for @deepseek-ai/dsh-llm（root + /types + /brand）。
// vendored trajectory/引擎消费的类型面：ContentBlock/Message/StreamChunk/
// AssistantProviderMetadata/LlmRetryData 等。宽松结构面（vendored 侧
// @ts-nocheck，精度要求在 adapter 构造侧）。运行时零依赖。
// 上游 dsh-v0.2.3-alpha.4：packages/llm/llm/src/{types,message}.ts。

/** 内容块（上游 ContentBlock 宽松面）。 */
export interface ContentBlock {
  readonly type: string
  readonly text?: string
  readonly blockType?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly block?: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly [key: string]: any
}

/** 流块（上游 StreamChunk 宽松面）。 */
export interface StreamChunk {
  readonly type: string
  readonly index?: number
  readonly text?: string
  readonly argumentsDelta?: string
  readonly name?: string
  readonly blockType?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly block?: any
  readonly usage?: unknown
}

/** 消息（上游 Message 宽松面）：role + content blocks。 */
export interface Message {
  readonly role: 'system' | 'user' | 'assistant' | 'tool'
  readonly content: readonly ContentBlock[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly [key: string]: any
}

export type MessageId = string
export type ToolCallId = string

/** 上游 AssistantProviderMetadata（trajectory request 检查消费 provider/model）。 */
export interface AssistantProviderMetadata {
  readonly provider: string
  readonly model: string
  readonly replayState?: unknown
}

/** 重试面（trajectory assistant 定义消费 llm/retry 事件数据）。 */
export interface LlmRetryData {
  readonly attempt: number
  readonly max?: number
  readonly delayMs?: number
  readonly error?: string
}

/** brand 面（上游 brandString 的品牌键类型，宽松直通）。 */
 
export type Brand<Out, In = string> = In & { readonly __brand: Out }
