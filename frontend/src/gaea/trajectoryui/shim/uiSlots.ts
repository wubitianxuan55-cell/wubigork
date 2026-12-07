// shim for @deepseek-ai/dsh-client-ui-slots/client。
// vendored trajectory 消费：类型面（SnapshotSelectorHook/InjectFace/PropsLocale/
// PropsRenderSlots/TranslateNS）+ SlotMap/SessionStandardProps 声明合并锚。
// slots 服务本体（inject/register/renderSlot）在 host 装配的对象上（见
// adapter/host.ts + shimSlots 运行时），不经模块导入。
// 上游 dsh-v0.2.3-alpha.4：packages/client/ui-slots/src/client/。

import type { ComponentType } from 'react'
import type { SessionId } from './sessionTypes.ts'

/** 插槽描述（上游 slot descriptor 的宽松面）。 */
export interface SlotDescriptor {
  readonly name: string
  readonly id: string
  readonly order?: number
  /** locale 命名空间（label thunk 经它绑定）。 */
  readonly locale?: string
  readonly label?: () => string
  /** 会话级子插槽（如 conversation.trajectory.images）。 */
  readonly children?: Record<string, { kind: 'single' | 'multi'; scope: 'session' | 'turn' | 'step' }>
  /** 把会话身份解析成组件注入 props。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly inject?: (sessionId: SessionId) => any
}

/** 插槽组件的渲染 props（上游 SlotComponentProps 宽松面）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SlotProps = Record<string, any>

/** SlotMap：插件经 declare module 增补行（conversation.view 等）。
 *  SessionStandardProps 不在此声明——vendored contract/slots.ts 与
 *  trajectory-contract.ts 已向本模块增补（interface 合并），再声明同名成员
 *  会 TS2300。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface SlotMap {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any
}

/** 快照选择 hook 工厂（uiSession.provide 的 hooks 契约）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SnapshotSelectorHook<S = any> = (selector: (snapshot: S) => any) => any

/** 上游 props 注入面。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type InjectFace = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PropsLocale = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PropsRenderSlots = (name: string, props?: SlotProps) => ComponentType<SlotProps> | null
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TranslateNS = any
