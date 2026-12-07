// shim for 轨迹栈 vendored 闭包里纯类型导入的零散上游包（运行时零消费，
// esbuild 消除；本文件只为 tsc paths 提供落点，成员面按 vendored 引用名
// 全部放宽）。覆盖：dsh-agent/types、dsh-api-gateway/client、
// dsh-api-workspace-controller/client、dsh-brand、dsh-client-file-upload/client、
// dsh-client-ui-layout/client、dsh-commands/types、dsh-compaction/types、
// dsh-llm-retry/types、dsh-tool-registry-ptc(+ /client)、dsh-tool-todo/client、
// dsh-tools、dsh-workspace/types。

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AgentEventRef = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ClientRemote = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $stream: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  toolResults?: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WorkspaceAddress = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Brand = string
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type UploadSession = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LayoutService = Record<string, any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CommandSpec = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CompactionRequest = any
export type LlmRetryEventData = {
  readonly attempt: number
  readonly max?: number
  readonly delayMs?: number
  readonly error?: string
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PtcRegistry = Record<string, any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TodoEntry = { readonly text?: string; readonly status?: string; readonly [key: string]: any }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ToolSchema = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WorkspaceRef = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ToolResultMeta = Record<string, any>
