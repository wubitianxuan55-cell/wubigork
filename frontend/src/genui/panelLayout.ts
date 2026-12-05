import type { GenuiSpec } from "./vendor/client/spec.ts";

/** 在默认 340px 窄栏中明显吃亏、值得首次打开时自动抬宽的组件族。 */
const WIDE_NODE_TYPES = new Set([
  "table",
  "chart",
  "echart",
  "compare",
  "gantt",
  "schedule",
  "timeline",
  "map",
  "diagram",
  "mermaid",
  "svg",
  "scene3d",
  "visual",
  "image-group",
  "carousel",
  "grid",
]);

/** 面板内容是否需要更宽的默认工作区。 */
export function genuiNeedsWidePanel(spec: GenuiSpec): boolean {
  let wide = false;
  const walk = (value: unknown, depth: number): void => {
    if (wide || depth > 12 || value === null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    const row = value as Record<string, unknown>;
    if (typeof row.type === "string" && WIDE_NODE_TYPES.has(row.type)) {
      wide = true;
      return;
    }
    for (const item of Object.values(row)) walk(item, depth + 1);
  };
  walk(spec, 0);
  return wide;
}
