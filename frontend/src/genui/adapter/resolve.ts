// 围栏体 → 可渲染 spec：走上游统一解析管线（shared/fence-resolve）。
// settled=true（gaea 缝只在围栏闭合后渲染，MemoMarkdown findStableCut 把
// 未闭合围栏留在 pending 段），tier-2/3 结构修复因此可用——与上游完成态
// 行为对齐（全角标点、非法转义、["key"]:、缺括号补全、尾随正文检测）。
import { resolveFence } from "../vendor/shared/fence-resolve.ts";
import type { GenuiSpec } from "../vendor/client/spec.ts";

export interface GenuiFenceResolution {
  /** 通过上游守卫的可渲染 spec；不可渲染为 null（宿主降级）。 */
  spec: GenuiSpec | null;
  /** 守卫诊断（spec 为 null 时非空）。 */
  errors: string[];
  /** JSON 根之后未被消费的尾随文本（上游 #418 契约：不静默吞内容）。 */
  unconsumedText?: string;
}

/** 解析一段完整（已闭合）的围栏体。 */
export function resolveGenuiFenceBody(body: string): GenuiFenceResolution {
  const r = resolveFence(body, { settled: true });
  return {
    spec: r.spec,
    errors: r.processed?.errors ?? [],
    unconsumedText: r.unconsumedText,
  };
}

/**
 * 流式中的未闭合围栏：只允许 tier-1 解析与已完整节点的局部修复，不采用回合结束
 * 才合法的 tier-2 补全。面板可据此边生成边刷新，append 仍只认闭合后的最终体。
 */
export function resolveGenuiFenceBodyStreaming(body: string): GenuiFenceResolution {
  const r = resolveFence(body, { settled: false });
  return {
    spec: r.spec,
    errors: r.processed?.errors ?? [],
    unconsumedText: r.unconsumedText,
  };
}
