// pages/memory-hub/logic.ts — 记忆中枢的纯逻辑：层、板块口径、召回命中归一、网络
// 节点到条目的映射。不依赖 React，单测直接打。
//
// 2026-11-29 记忆体系从零重建：中枢从「四套库的聚合器」改成一套记忆系统的
// 管理面——板块（办公 / 文学 / 绘梦 / 聊天）各记各的，中枢跨板块、跨工作区地看。

import type { MemRecallView, UnifiedSearchView } from "../../gaea/lib/types";
import type { MemGraphNodeView } from "../../gaea/lib/types";

/** 中枢的层：网络是场景（首页本身），其余四层浮在场景之上。 */
export type HubLayer = "neural" | "memories" | "solid" | "feedback" | "materials";

/** 板块的固定顺序与展示名（与后端 mnemo.Boards 一致）。 */
export const BOARD_ORDER = ["office", "wenxue", "huimeng", "chat"] as const;

export const BOARD_LABEL: Record<string, string> = {
  office: "办公",
  wenxue: "文学",
  huimeng: "绘梦",
  chat: "聊天",
};

export interface EntryRef {
  source: string;
  dir?: string;
  id: string;
}

export interface HubHit {
  key: string;
  group: "memory" | "file";
  label: string;
  title: string;
  text: string;
  path?: string;
  /** 各臂归因的人话（稠密 / 字面 / 精排）。 */
  arms?: string[];
  score?: number;
  /** 能对回条目的命中给引用；对不回（文件命中）的不给。 */
  ref?: EntryRef;
}

function semanticLabel(kind: string): string {
  if (kind === "cost") return "语义 · 造价";
  if (kind === "file") return "语义 · 资料";
  return "语义 · 办公";
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function armsOf(h: { dense: number; sparseRank: number; coverage: number; reranked: boolean; rerankScore: number }): string[] {
  const out: string[] = [];
  if (h.dense > 0) out.push(`向量 ${h.dense.toFixed(2)}`);
  if (h.sparseRank > 0) out.push(`字面第 ${h.sparseRank}`);
  if (h.coverage > 0) out.push(`覆盖 ${(h.coverage * 100).toFixed(0)}%`);
  if (h.reranked) out.push(`精排 ${h.rerankScore.toFixed(1)}`);
  return out;
}

/**
 * normalizeHits 把一次检索的几组结果归一成命中行：记忆命中（面板检索与统一检索的
 * memory 组去重合并）在前、文件命中在后。能对回条目的都带 ref，点了打开真实记忆。
 */
export function normalizeHits(v: UnifiedSearchView | null | undefined, recall: MemRecallView | null | undefined): HubHit[] {
  const out: HubHit[] = [];
  const seen = new Set<string>();
  const push = (h: HubHit) => {
    if ((!h.title && !h.text) || seen.has(h.key)) return;
    seen.add(h.key);
    out.push(h);
  };
  for (const h of recall?.hits ?? []) {
    const e = h.entry;
    push({
      key: `mem:${e.source}|${e.dir ?? ""}|${e.id}`,
      group: "memory",
      label: `${BOARD_LABEL[e.source] ?? e.source}记忆`,
      title: e.title || e.id,
      text: e.summary || (e.body ?? "").slice(0, 160),
      arms: armsOf(h),
      score: h.score,
      ref: { source: e.source, dir: e.dir, id: e.id },
    });
  }
  for (const h of v?.memory ?? []) {
    const e = h.entry;
    push({
      key: `mem:${e.source}|${e.dir ?? ""}|${e.id}`,
      group: "memory",
      label: `${BOARD_LABEL[e.source] ?? e.source}记忆`,
      title: e.title || e.id,
      text: e.summary || (e.body ?? "").slice(0, 160),
      arms: armsOf(h),
      score: h.score,
      ref: { source: e.source, dir: e.dir, id: e.id },
    });
  }
  for (const h of v?.keyword ?? []) {
    push({ key: `kw:${h.path}`, group: "file", label: "文件", title: h.name, text: h.snippet || h.path, path: h.path });
  }
  for (const h of v?.semantic ?? []) {
    push({ key: `sem:${h.kind}:${h.name}`, group: "file", label: semanticLabel(h.kind), title: h.name, text: h.text });
  }
  for (const h of v?.files ?? []) {
    push({ key: `semfile:${h.path}`, group: "file", label: "语义 · 文件", title: baseName(h.path), text: h.snippet, path: h.path });
  }
  return out;
}

/** 节点 id 的三段：板块 | 目录键 | 名称（后端 memNodeID）。目录键本身可带连字符，
 *  名称可带「|」以外的任意字符，所以先切板块、再从右侧切名称。 */
export function parseNodeID(id: string): { board: string; dir: string; name: string } | null {
  const first = id.indexOf("|");
  const last = id.lastIndexOf("|");
  if (first <= 0 || last <= first) return null;
  return { board: id.slice(0, first), dir: id.slice(first + 1, last), name: id.slice(last + 1) };
}

/** 网络节点对回条目。 */
export function nodeToEntryRef(node: Pick<MemGraphNodeView, "id"> | null | undefined): EntryRef | null {
  if (!node?.id) return null;
  const p = parseNodeID(node.id);
  return p ? { source: p.board, dir: p.dir, id: p.name } : null;
}

export function formatCount(n: number | null | undefined): string {
  return n == null ? "···" : n.toLocaleString();
}

/** 相似度的百分数写法（0.62 → 62%）。 */
export function simPercent(sim: number): string {
  return `${Math.round(sim * 100)}%`;
}

/** 引用键 → 网络节点 id（后端 memNodeID：板块|目录键|名称；板块级目录键为空）。 */
export function nodeIDOf(ref: { source: string; dir?: string; id: string }): string {
  return `${ref.source}|${ref.dir ?? ""}|${ref.id}`;
}
