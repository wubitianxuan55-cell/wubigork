// shim for @deepseek-ai/dsh-client-ui-conversation/client。
// vendored trajectory 的 barrel 锚：type-only 导入 + declare module 增补
// （ConversationViewSnapshotMap.trajectory 行）。类型从 vendored 引擎合同
// 文件重导出（引擎本体在 vendor/ui-conversation/，运行时类由 adapter/host
// 直接从 vendor 路径构造）。导出名已对 vendored 源逐一核对。
// 上游 dsh-v0.2.3-alpha.4：packages/client/ui-conversation/src/client/。

export type {
  ConversationNodeDefinition,
  ConversationMatch,
  ConversationMatchResult,
  ConversationViewDefinition,
  ConversationViewBuilder,
  ConversationViewNode,
  ConversationViewSnapshotMap,
  ConversationViewSnapshotStore,
  ConversationLocation,
  TurnLocation,
  StepLocation,
  ConversationContextReader,
  ConversationPublication,
} from '../vendor/ui-conversation/src/client/contract/conversation.ts'
export type { ConversationSnapshot } from '../vendor/ui-conversation/src/client/contract/snapshot.ts'
export { conversationPhase } from '../vendor/ui-conversation/src/client/contract/snapshot.ts'
export type {
  ConversationPromptSnapshot,
  SystemPromptNode,
  RequestPromptInspection,
  RequestView,
  RequestInspectionSnapshot,
} from '../vendor/ui-conversation/src/client/contract/request-inspection.ts'
export type {
  ConversationNode,
  AssistantMessageNode,
  AssistantBlock,
  AssistantTiming,
  UserMessageNode,
  SteeringMessageNode,
  ContextMessageNode,
  ToolResultNode,
  StartedToolCall,
  PreparingToolCall,
  CompactionSummaryNode,
  ModelRetryNode,
  TurnErrorNode,
  TurnMaxTokensNode,
  UnknownSurfaceNode,
  CommandNode,
  AssistantRequestConfig,
  AssistantProviderMetadataView,
} from '../vendor/ui-conversation/src/client/contract/records.ts'
