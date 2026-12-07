// shim for @deepseek-ai/dsh-api-session-controller/client。
// vendored 引擎消费（assembly.ts / index.ts 的 inject 面）：SessionBinding、
// SessionEventSource（= SessionEventWindow 的 ObservableSnapshot）、分页条目
// 类型。运行时零依赖（全部内联 type 导入，esbuild 消除）；本文件同时是
// adapter/host 的类型面（gaea 侧据此实现 sessions 桩与事件源）。
// 上游 dsh-v0.2.3-alpha.4：packages/api/session-controller/src/client/。

import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SessionEvent, SessionId, SessionSeq } from './sessionTypes.ts'

/** 上游 events.ts:7-17：流式 live chunk（attemptId 关联一次流式尝试）。
 *  引擎统一按 entry.event.seq/type 比对窗口条目，故事件信封字段齐备。 */
export interface AssistantLiveChunkEvent {
  readonly type: 'assistant/live-chunk'
  readonly seq: SessionSeq
  readonly time: number
  readonly attemptId: string
  readonly turn: number
  readonly step: number
  readonly chunk: unknown
}

/** 上游 events.ts:22-25：分页窗口条目 = 落盘事件或 transient live chunk。 */
export type SessionEventLikeEntry =
  | { readonly type: 'event'; readonly event: SessionEvent }
  | { readonly type: 'transient'; readonly event: AssistantLiveChunkEvent }

/** 上游 events.ts:98-106：窗口变更语义（replace=全量重放）。 */
export type SessionEventChange =
  | { readonly kind: 'replace' }
  | { readonly kind: 'prepend'; readonly entries: readonly SessionEventLikeEntry[] }
  | { readonly kind: 'append'; readonly entries: readonly SessionEventLikeEntry[] }
  | { readonly kind: 'settle-assistant'; readonly attemptId: string; readonly entry?: SessionEventLikeEntry }

/** 上游 events.ts:109-114：引擎消费的事件窗口。 */
export interface SessionEventWindow {
  readonly entries: readonly SessionEventLikeEntry[]
  readonly hasMore: boolean
  readonly revision: number
  readonly change: SessionEventChange
}

/** 上游 events.ts:117：事件源契约 = 窗口的可观察快照。 */
export type SessionEventSource = ObservableSnapshot<SessionEventWindow>

/** 上游 sessions/service.ts:101-106 的引擎消费面：引擎只读 sessionId/eventSource/ctx。 */
export interface SessionBinding {
  readonly sessionId: SessionId
  // 宿主会话面：轨迹页只调 loadOlder()（翻更旧一页）。
  readonly session: {
    loadOlder(): Promise<void>
  }
  readonly eventSource: SessionEventSource
  /** cordis Context：引擎用它挂绑定级 disposal。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly ctx: any
}

/** 会话引用计数信息（引擎 retainedConversation 消费；gaea 恒常驻）。 */
export interface SessionRetainInfo {
  getSnapshot(): { retainedFacets?: Record<string, number> }
  subscribe(listener: () => void): () => void
}

/** 引擎对会话对象层的消费面：binding(id) 查找 + 校验 + retainInfo。 */
export interface ISessions {
  binding(id: SessionId): SessionBinding | undefined
  retainInfo(id: SessionId): SessionRetainInfo
}

/** 会话快照的宽松面（引擎 contract/snapshot.ts 消费 openState 等字段）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SessionSnapshot = any

/** 上游 SessionEventLike：wire 侧事件（与 SessionEvent 同构）。 */
export type SessionEventLike = SessionEvent
