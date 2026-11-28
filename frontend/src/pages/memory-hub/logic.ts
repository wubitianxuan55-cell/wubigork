// pages/memory-hub/logic.ts — 记忆中枢的纯逻辑：左轨、空间范围下的来源、检索命中
// 归一、星图节点到条目的映射。不依赖 React，单测直接打。

import type { GraphNode, MemoryRecallView, UnifiedSearchView } from "../../gaea/lib/types";
import type { MemSource } from "../../components/memory/types";

export type HubView =
  | "atlas" | "all" | "office" | "profile" | "wenxue" | "whisper"
  | "summary" | "graph" | "materials" | "digitallife" | "database";

export interface RailItem {
  id: HubView;
  label: string;
  hint: string;
  /** 对应的记忆来源键（有计数的条目）。 */
  source?: string;
}

export const RAIL_GROUPS: { title: string; items: RailItem[] }[] = [
  {
    title: "记忆集合",
    items: [
      { id: "atlas", label: "星图", hint: "记忆关系的 3D 星图" },
      { id: "all", label: "全部记忆", hint: "跨来源、跨工作区" },
      { id: "office", label: "办公记忆", hint: "含造价、方案两个模式", source: "office" },
      { id: "profile", label: "用户画像", hint: "跨板块共享", source: "profile" },
      { id: "wenxue", label: "图文记忆", hint: "只读", source: "wenxue" },
      { id: "whisper", label: "聊天记忆", hint: "乐园 · 只读", source: "whisper" },
    ],
  },
  {
    title: "探索",
    items: [
      { id: "graph", label: "记忆图谱", hint: "关联图与事件图谱" },
      { id: "materials", label: "项目资料", hint: "固定常用文件" },
      { id: "digitallife", label: "数字生命", hint: "Herdsman 虚拟人格" },
      { id: "database", label: "数据库", hint: "聊天记录与上传文件" },
    ],
  },
  {
    title: "保养",
    items: [{ id: "summary", label: "汇总", hint: "计数、重叠、重复、冲突、体检" }],
  },
];

export const SOURCE_LABEL: Record<string, string> = {
  office: "办公记忆",
  "office-docs": "板块脑文档",
  profile: "用户画像",
  wenxue: "图文记忆",
  whisper: "聊天记忆",
};

/** 来源 → 左轨上管它的视图。 */
export const VIEW_FOR_SOURCE: Record<string, HubView> = {
  office: "office",
  profile: "profile",
  wenxue: "wenxue",
  whisper: "whisper",
};

/**
 * 某个空间范围下进列表的来源。不可用的不列；工位范围不给乐园来源（双空间红线：
 * 工位面板的缺省视图里看不到乐园记忆）。办公库在两个空间都有行，两个范围都参与。
 * 板块脑文档不进条目列表（它在「办公记忆 › 文档」里单独管理）。
 */
export function sourcesForScope(scope: string, sources: MemSource[] | null | undefined): string[] {
  return (sources ?? [])
    .filter((s) => s.available && s.key !== "office-docs")
    .filter((s) => scope === "" || s.key === "office" || s.space === "shared" || s.space === scope)
    .map((s) => s.key);
}

/** 左轨上某个来源当前是否可见（工位范围下聊天来源整条隐藏）。 */
export function sourceVisibleInScope(scope: string, key: string): boolean {
  if (scope === "" || key === "office" || key === "profile") return true;
  return (key === "whisper") === (scope === "play");
}

export const RECALL_ARM_LABEL: Record<string, string> = {
  lexical: "词法",
  semantic: "语义",
  graph: "图谱",
  pinned: "置顶",
};

export interface EntryRef {
  source: string;
  id: string;
}

export interface HubHit {
  key: string;
  group: "recall" | "brain" | "semantic" | "file";
  label: string;
  title: string;
  text: string;
  path?: string;
  arms?: string[];
  score?: number;
  /** 能对回条目的命中给引用；对不回（文件、造价语义命中）的不给。 */
  ref?: EntryRef;
}

function brainLabel(brain: string): string {
  if (brain === "brain.left") return "左脑";
  if (brain === "brain.right") return "右脑";
  if (brain === "brain.main") return "主脑";
  return brain;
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

/**
 * normalizeHits 把一次检索的几组结果归一成命中行。此前页面里把它们拼成一种
 * 「合成命中」——点开只有一个标题和预览，回不到原条目。现在能对回条目的都带 ref。
 */
export function normalizeHits(v: UnifiedSearchView | null | undefined, recall: MemoryRecallView | null | undefined): HubHit[] {
  const out: HubHit[] = [];
  const seen = new Set<string>();
  const push = (h: HubHit) => {
    if ((!h.title && !h.text) || seen.has(h.key)) return;
    seen.add(h.key);
    out.push(h);
  };
  for (const h of recall?.hits ?? []) {
    push({
      key: `recall:${h.name}`, group: "recall", label: "星云召回", title: h.title || h.name, text: h.preview,
      arms: h.arms ?? [], score: h.score, ref: { source: "office", id: h.name },
    });
  }
  for (const h of v?.brain ?? []) {
    const ref = h.brain === "brain.left"
      ? { source: "office", id: h.entity }
      : h.brain === "brain.main" ? { source: "profile", id: h.entity } : undefined;
    push({ key: `brain:${h.brain}:${h.entity}`, group: "brain", label: brainLabel(h.brain), title: h.entity, text: h.text, ref });
  }
  for (const h of v?.keyword ?? []) {
    push({ key: `kw:${h.path}`, group: "file", label: "文件", title: h.name, text: h.snippet || h.path, path: h.path });
  }
  for (const h of v?.semantic ?? []) {
    push({
      key: `sem:${h.kind}:${h.name}`, group: "semantic", label: semanticLabel(h.kind), title: h.name, text: h.text,
      ref: h.kind === "office" ? { source: "office", id: h.name } : undefined,
    });
  }
  for (const h of v?.files ?? []) {
    push({ key: `semfile:${h.path}`, group: "file", label: "语义 · 文件", title: baseName(h.path), text: h.snippet, path: h.path });
  }
  return out;
}

/**
 * nodeToEntryRef 把星图 / 图谱节点对回条目：o: 办公、p: 画像、w: 聊天；事件图谱的
 * 实体节点 mem:<项目桶>/<名字> 也是办公条目。资料节点与三元组实体不是条目，返回 null。
 */
export function nodeToEntryRef(node: GraphNode | null | undefined): EntryRef | null {
  if (!node?.id) return null;
  const colon = node.id.indexOf(":");
  if (colon < 0) return null;
  const prefix = node.id.slice(0, colon);
  const rest = node.id.slice(colon + 1);
  if (!rest) return null;
  if (prefix === "o") return { source: "office", id: rest };
  if (prefix === "p") return { source: "profile", id: rest };
  if (prefix === "w") return { source: "whisper", id: rest };
  if (prefix === "mem") {
    const name = rest.slice(rest.lastIndexOf("/") + 1);
    return name ? { source: "office", id: name } : null;
  }
  return null;
}

const NODE_TYPE_LABEL: Record<string, string> = {
  profile: "用户画像", office: "办公记忆", whisper: "聊天记忆", material: "项目资料",
  entity: "实体", event: "事件", source: "来源",
};

/** 节点类型的人话标签；此前除了画像 / 办公 / 资料以外的节点一律被标成「聊天记忆」。 */
export function nodeKindLabel(node: GraphNode): string {
  if (node.id.startsWith("t:")) return "轻语图谱实体";
  if (node.id.startsWith("mem:")) return "办公记忆";
  if (node.id.startsWith("ev:")) return "记忆事件";
  return NODE_TYPE_LABEL[node.type] ?? node.type;
}

/** 资料节点在左轨上有归属视图（项目资料）。 */
export function viewForNode(node: GraphNode): HubView | null {
  return node.type === "material" ? "materials" : null;
}

export function formatCount(n: number | null | undefined): string {
  return n == null ? "···" : n.toLocaleString();
}
