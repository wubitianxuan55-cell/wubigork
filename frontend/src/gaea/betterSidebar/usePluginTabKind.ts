// usePluginTabKind.ts — 读一个 pane tab 最终被插件控制器认领成的类型。
//
// WorkspacePane 用它在「扩展名预判」之后再用真实认领类型校正：例如文学没有 CAD
// 视图时，dwg 最终落到 gaea-preview，正文应回 FilePreview；只看扩展名会误画插件空栈。

import { useSyncExternalStore } from 'react'
import { useSidebarHost } from './host'

const EMPTY_SUBSCRIBE = (): (() => void) => () => {}

/** 宿主未就绪 / 尚未对账时 undefined。 */
export function usePluginTabKind(scope: string, paneId: string | undefined): string | undefined {
  const { host } = useSidebarHost()
  const controller = host?.activation.sidebarRight
  return useSyncExternalStore(
    controller?.subscribe ?? EMPTY_SUBSCRIBE,
    () => paneId === undefined || host === undefined
      ? undefined
      : host.bridgeOf(scope)?.nativeTabOf(paneId)?.kind,
    () => undefined,
  )
}
