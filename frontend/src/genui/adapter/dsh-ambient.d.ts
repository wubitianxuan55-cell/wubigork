// dsh-genui vendor 闭包里两个 `import type` 的 DSH 类型只影响编译期（运行时
// 零依赖，sync-dsh-genui.mjs 边界审计兜底）；这里用环境模块声明给出最小形
// 状，vendor 文件本体零改动。
declare module "@deepseek-ai/dsh-session/types" {
  type SessionId = string;
  export type { SessionId };
}

declare module "@deepseek-ai/dsh-api-session-controller/client" {
  interface SessionListState {
    ids: readonly string[];
    [key: string]: unknown;
  }
  export type { SessionListState };
}
