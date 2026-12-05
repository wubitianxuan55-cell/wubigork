// GenUI 共享内核导出面（chat / office / wenxue 三板块共用）。
// vendored 切换（2026-12-03）：渲染内核由上游 dsh-genui embed 闭包承载
// （vendor/ 零改动 + adapter/ 桥），自研 guard/renderNode/parse/spec 退役。
// 导出名保持向后兼容：GenuiSpec / GENUI_LIMITS / GenuiBlock（→UpstreamBlock）。

// 上游类型与上限（单一真相源在 vendor，Go 侧由 sync 脚本派生）
export { GENUI_LIMITS } from "./vendor/client/genui-runtime/limits.ts";
export { GENUI_NODE_TYPES } from "./vendor/client/guard.ts";
export type { GenuiSpec, GenuiNode } from "./vendor/client/spec.ts";
export type { GenuiValidation } from "./vendor/client/guard.ts";

// 缝语义（fence 标签 / markdown 切段 / 降级面 / 状态 key）
export {
  GENUI_FENCE_LANGS,
  isGenuiFenceLang,
  extractFence,
  splitGenuiFences,
  GenuiMarkdownFence,
  genuiFenceStateKey,
} from "./markdownFence";
export type { GenuiSegment, GenuiFenceSplit } from "./markdownFence";
export { resolveGenuiFenceBody } from "./adapter/resolve";
export type { GenuiFenceResolution } from "./adapter/resolve";

// 指纹与作用域
export {
  fingerprint,
  genuiStateKey,
  genuiPanelKey,
  genuiPanelStateKey,
  genuiInteractionSchemaKey,
} from "./fingerprint";
export { GenuiScopeProvider, useGenuiScope } from "./scope";
export type { GenuiScope } from "./scope";

// action 通道（宿主 steer/send；缺省 = 纯展示态）
export { GenuiActionProvider, useGenuiAction } from "./GenuiActionContext";
export type { GenuiActionHandler } from "./GenuiActionContext";

// 持久化（native host 模式自管，键 gaea.genui.interaction）
export {
  loadBlockState,
  saveBlockState,
  resetInteractionStore,
  clearBlockStatesForSession,
} from "./interaction";
export type { BlockInteractionState } from "./interaction";

// 渲染壳（vendored 上游 GenuiBlock + gaea action/状态桥；防抖在上游内置）
export { UpstreamBlock as GenuiBlock } from "./adapter/UpstreamBlock";
export { GENUI_ACTION_DEBOUNCE_MS } from "./vendor/client/GenuiBlock.tsx";
export type { UpstreamBlockProps } from "./adapter/UpstreamBlock";
