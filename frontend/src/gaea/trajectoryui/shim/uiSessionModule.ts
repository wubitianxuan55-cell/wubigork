// shim for @deepseek-ai/dsh-client-ui-session/client。
// vendored trajectory 消费：ctx.uiSession.provide({hooks, resolve}) 服务面 +
// SessionStandardProps 的 useTrajectory/useSession 键增补锚。服务本体由
// adapter/host 装配（provide 捕获 hooks 解析器，mount 侧组装 useSession）。
// 上游 dsh-v0.2.3-alpha.4：packages/client/ui-session/src/client/。

import type { SessionId } from './sessionTypes.ts'
import type { SessionSnapshot, SessionBinding } from './apiSessionController.ts'
import type { SnapshotSelectorHook } from './uiSlots.ts'

/** 上游 uiSession.provide 的 hooks 解析器契约。 */
export interface UiSessionHooksProvider {
  readonly hooks: readonly string[]
  resolve(binding: SessionBinding): {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    readonly hooks: Record<string, any>
  }
}

/** 上游 UiSessionService 的宿主面。 */
export interface UiSessionService {
  provide(provider: UiSessionHooksProvider): void
  /** 会话打开态/翻页态由宿主 feed 驱动（openState/loadingOlder/hasMore）。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  openState?(sessionId: SessionId): any
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    uiSession: UiSessionService
  }
}

/** SessionStandardProps：视图组件的会话 props 行（插件增补 useTrajectory）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface SessionStandardProps {
  useSession?: SnapshotSelectorHook<SessionSnapshot>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any
}
