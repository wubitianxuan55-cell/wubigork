// wenxue/lib/types/memory.ts — 文学树的记忆 / 反馈 / 存档类型。
//
// 2026-11-29 记忆体系从零重建后，文学面板与中枢、办公面板共用同一组 GaeaMemory*
// 绑定和同一个浏览组件，线格式只有一份（gaea/lib/types/memory.ts）。这里是纯类型
// 转述（type-only，运行期零跨树依赖）：文学树自己的桥与面板按短名引用。
export type {
  AIFeedbackBatch,
  AIFeedbackContext,
  AIFeedbackItem,
  AIFeedbackPair,
  AIFeedbackPatch,
  DatabaseOverview,
  DatabaseProjectStats,
  MemBoardSessionView,
  MemBoardStatView,
  MemDocScopeView,
  MemDocView,
  MemDocsView,
  MemEntryDetailView,
  MemEntryView,
  MemFilterView,
  MemGraphLinkView,
  MemGraphNodeView,
  MemGraphView,
  MemHealth,
  MemHitView,
  MemOverviewView,
  MemPageView,
  MemRecallTrace,
  MemRecallView,
  MemSourceView,
  MemStatusView,
  MemSyncStats,
  MemWorkspaceView,
  SkillDistillCandidateView,
  SkillDistillView,
  SkillStatView,
  UploadFileRow,
} from "../../../gaea/lib/types/memory";
