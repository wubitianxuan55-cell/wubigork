// P0 shim for @deepseek-ai/cordis: only the type surface the vendored tree reads.
export interface Context {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(name: string): any
  locale?: unknown
  slots?: unknown
  on(...args: unknown[]): () => void
  effect(fn: () => void, label?: string): () => void
  inject(...args: unknown[]): unknown
  provide(...args: unknown[]): unknown
}
export type ContextOf<K extends string> = { get(name: K): unknown }
