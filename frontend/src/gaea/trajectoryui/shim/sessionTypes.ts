// shim for @deepseek-ai/dsh-session（root + /types + surface 的 gaea 面）。
// vendored 代码消费：SessionId/SessionEvent 类型面 + isSurfaceEvent（运行时，
// 上游 surface.ts 的最小忠实拷贝）。adapter 也从这里取 SessionEvent 类型构造
// 事件流。上游 dsh-v0.2.3-alpha.4：packages/core/session/src/{types,surface}.ts。
// 上游 root 模块还带 node 侧读端（本 shim 不取；web 客户端只用 types 入口）。

/** 会话日志单调序号（上游 SessionSeq 的别名面）。 */
export type SessionId = string
export type SessionSeq = number

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SessionEventData = any

/** 上游 SessionEvent 信封（types.ts:497-520 口径的宽松面）。 */
export interface SessionEvent<K extends string = string> {
  readonly type: K
  readonly seq: SessionSeq
  /** epoch ms。 */
  readonly time: number
  readonly data: SessionEventData
  readonly ignorable?: boolean
  /** surface 层替换/追加标记（系统提示与消息替换解释用）。 */
  readonly surfaceOp?: 'append' | 'replace'
  readonly sourceEventSeqs?: readonly SessionSeq[]
}

/** 上游 types.ts 对 surface.ts 的重导出：消息产出型事件类型集合。 */
const SURFACE_EVENT_TYPES = new Set<string>([
  'system/message',
  'developer/message',
  'user/message',
  'assistant/message',
  'tool/result',
])

export function isSurfaceEligibleType(type: string): boolean {
  return SURFACE_EVENT_TYPES.has(type)
}

/** 上游 surface.ts:72 原样拷贝：surface 事件 = 类型合营 + surfaceOp 标记。 */
export function isSurfaceEvent(event: SessionEvent): event is SessionEvent & { surfaceOp: 'append' | 'replace' } {
  if (!SURFACE_EVENT_TYPES.has(event.type)) return false
  const candidate: { surfaceOp?: unknown } = event
  return candidate.surfaceOp !== undefined
}

export function isAppendSurfaceEvent(event: SessionEvent): event is SessionEvent & { surfaceOp: 'append' } {
  return isSurfaceEvent(event) && event.surfaceOp === 'append'
}

/** 上游 known-event-types 的宽松面（引擎按 map 键匹配，无需枚举全集）。 */
export const KNOWN_SESSION_EVENT_TYPES: readonly string[] = []

// 事件数据形状（adapter 直译时按这里构造；宽松 any 面足够引擎消费）。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SessionEventMap = Record<string, any>
