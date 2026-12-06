// tool_icons.ts — 工具图标的兜底出口（ToolCard.tsx 用）：mcp 工具名一律给扳手。
// 原先这里的 ICONS「工具名→图标」映射表已无消费方，2026-12-06 审计删除。
import { Wrench, type Icon } from "../icons";

export function mcpOr(name: string): Icon {
  return name.startsWith("mcp__") ? Wrench : Wrench;
}
