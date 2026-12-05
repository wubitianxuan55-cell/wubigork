// sessions 服务面：官方产物从 ctx.sessions 读会话清单（byId[会话].cwd 是文件地址的基）、
// 订阅清单变化、给侧聊线程 fork 新会话。
// 清单的构建复用 contextui 的会话面（同一套「根会话 + 子代理成员」快照），
// gaea 宿主在会话切换、子代理增减时调 update() 喂数据。
import { createSessionsFace, type SessionsInput, type SessionsSnapshot } from '../contextui/adapter/sessionsFace'

/** 会话清单里的一行（产物读的字段）。 */
export interface SidebarSessionRow {
  readonly title: string
  readonly displayTitle?: string
  readonly cwd?: string
  readonly running?: boolean
  readonly parentId?: string
  readonly origin?: 'subagent'
  readonly blank?: boolean
  readonly updatedAt?: number
  readonly projectionValues?: Record<string, unknown>
}

export interface SidebarSessionsSnapshot {
  readonly ids: readonly string[]
  readonly byId: Readonly<Record<string, SidebarSessionRow>>
  readonly projectionsBySession: Readonly<Record<string, {
    readonly values: Readonly<Record<string, unknown>>
    readonly state: 'idle' | 'ready' | 'error'
    readonly error?: string | null
  }>>
}

export interface SidebarSessionsFace {
  list: {
    /** 引用稳定：清单没变就返回同一个对象（产物把它交给 useSyncExternalStore）。 */
    getSnapshot(): SidebarSessionsSnapshot
    subscribe(listener: () => void): () => void
  }
  /** 会话作用域：gaea 不提供主对话草稿面，恒回 undefined（产物据此跳过「引用到对话」）。 */
  scope(sessionId: string): unknown
  refreshSubagents(parentSessionId: string): Promise<unknown>
  subagentAddress(id: string): unknown
  /** gaea 宿主喂数：同一份输入不重复通知。 */
  update(input: SessionsInput, now?: number): { changed: boolean; changedMembers: string[] }
  has(id: string): boolean
  get(id: string): { header: { cwd?: string } } | undefined
  /** 把一个会话 fork 成新会话（侧聊「另存为新会话」）。 */
  fork(input: { sessionId: string; increaseTitle?: boolean }): Promise<string>
  /** 宿主面：fork 的实现由宿主接（没接就如实拒绝）。 */
  setForkImpl(impl: ((input: { sessionId: string; increaseTitle?: boolean }) => Promise<string>) | null): void
  /**
   * 宿主面：任务页「刷新」按钮的实现由宿主接（上游按根会话 id 回调）。没接时那次
   * 点击是静默空操作。
   */
  setRefresher(fn: ((rootId: string) => void) | null): void
}

export function createSidebarSessions(): SidebarSessionsFace {
  const face = createSessionsFace()
  let forkImpl: ((input: { sessionId: string; increaseTitle?: boolean }) => Promise<string>) | null = null
  // 快照缓存：基础面的快照对象只在 update 真变了时才换；这里跟着那个引用走。
  // 基础面为了贴合上游的 ClientCtx 把快照类型写成 unknown，这里按它真实的形状读。
  let baseSnapshot: unknown
  let wrapped: SidebarSessionsSnapshot | undefined
  const snapshotOf = (): SidebarSessionsSnapshot => {
    const current = face.list.getSnapshot()
    if (wrapped !== undefined && current === baseSnapshot) return wrapped
    baseSnapshot = current
    const snapshot = current as SessionsSnapshot
    const byId = snapshot.byId as unknown as Record<string, SidebarSessionRow>
    wrapped = {
      byId,
      ids: Object.keys(byId),
      projectionsBySession: snapshot.projectionsBySession,
    }
    return wrapped
  }
  return {
    list: {
      getSnapshot: snapshotOf,
      subscribe: (listener) => face.list.subscribe(listener),
    },
    scope: () => undefined,
    refreshSubagents: (parentSessionId) => face.refreshSubagents(parentSessionId),
    subagentAddress: (id) => face.subagentAddress?.(id),
    update: (input, now) => face.update(input, now),
    has: (id) => snapshotOf().byId[id] !== undefined,
    get: (id) => {
      const row = snapshotOf().byId[id]
      return row === undefined ? undefined : { header: row.cwd === undefined ? {} : { cwd: row.cwd } }
    },
    fork: (input) => {
      if (forkImpl === null) return Promise.reject(new Error('[betterSidebar] 宿主未提供会话 fork'))
      return forkImpl(input)
    },
    setForkImpl: (impl) => {
      forkImpl = impl
    },
    setRefresher: (fn) => {
      face.setRefresher(fn)
    },
  }
}
