// P0 shim for @deepseek-ai/cordis: only the type surface the vendored tree reads.
// 2026-12-07 trajectoryui 扩展：加最小 Service 基类——ui-conversation 引擎的
// UiConversation extends Service（assembly.ts），只需要 ctx 持有 + 名字，无
// 生命周期语义（宿主装配即活、随宿主丢弃）。
export interface Context {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(name: string): any
  // locale/uiSession 等成员由各 shim 的 declare module 增补（localeModule.ts 等），
  // 此处不再兜底声明——同名成员类型不同会 TS2687。
  slots?: unknown
  on(...args: unknown[]): () => void
  effect(fn: () => void, label?: string): () => void
  inject(...args: unknown[]): unknown
  provide(...args: unknown[]): unknown
}
export type ContextOf<K extends string> = { get(name: K): unknown }

export class Service {
  readonly ctx: Context
  readonly name: string
  constructor(ctx: Context, name?: string) {
    this.ctx = ctx
    this.name = name ?? this.constructor.name
  }
}
