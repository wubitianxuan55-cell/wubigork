// pages/memory-hub/neuralLayout.ts — 神经网络视图的纯几何：把节点排成「按归属聚成
// 的一簇簇」，以及命中测试。不依赖 React / canvas，单测直接打。
//
// 排法（确定性，同一份数据每次都排成同一个样子）：
//   · 节点先按「板块 + 归属分组」聚成簇（板块级 / 某个工作区 / 待认领）；
//   · 簇心按向日葵序（黄金角）从画布中心散开，簇越大越靠里；
//   · 簇内节点再按向日葵序排，起点角由节点 id 的哈希决定——同一批节点在数据
//     增删时位置基本不动。
// 不做物理模拟：条目少时不乱飘，条目多时不卡。

import type { MemGraphNodeView } from "../../gaea/lib/types";

export interface LaidNode {
  id: string;
  x: number;
  y: number;
  r: number;
}

export interface GroupSlot {
  /** 板块 + 归属分组的组合键。 */
  key: string;
  board: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  count: number;
}

export interface NetworkLayout {
  nodes: Map<string, LaidNode>;
  groups: GroupSlot[];
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** FNV-1a 32 位 → [0, 1)：给节点一个稳定的起始角。 */
export function hash01(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0) / 4294967296;
}

/** 节点半径：使用次数越多越大，固化再加一点。 */
export function nodeRadius(n: Pick<MemGraphNodeView, "useCount" | "pinned" | "current">): number {
  const use = Math.log2(1 + (n.useCount ?? 0)) * 0.9;
  return 3.2 + Math.min(4, use) + (n.pinned ? 1.6 : 0) + (n.current ? 0.6 : 0);
}

export function groupKey(n: Pick<MemGraphNodeView, "board" | "group">): string {
  return `${n.board}\u0000${n.group}`;
}

/**
 * layoutNetwork 把节点排进 w × h 的画布。
 * @param boardOrder 板块顺序（簇心落位的次序），不在表里的板块排在最后。
 */
export function layoutNetwork(
  nodes: MemGraphNodeView[],
  w: number,
  h: number,
  boardOrder: readonly string[] = [],
): NetworkLayout {
  const out: NetworkLayout = { nodes: new Map(), groups: [] };
  if (nodes.length === 0 || w <= 0 || h <= 0) return out;

  const byGroup = new Map<string, MemGraphNodeView[]>();
  for (const n of nodes) {
    const k = groupKey(n);
    const list = byGroup.get(k);
    if (list) list.push(n);
    else byGroup.set(k, [n]);
  }
  const groups = [...byGroup.entries()].map(([key, list]) => ({ key, list }));
  const rank = (b: string) => {
    const i = boardOrder.indexOf(b);
    return i < 0 ? boardOrder.length : i;
  };
  groups.sort((a, b) => {
    const ra = rank(a.list[0].board);
    const rb = rank(b.list[0].board);
    if (ra !== rb) return ra - rb;
    // 同板块里大的簇排前面（落位更靠里）。
    return b.list.length - a.list.length;
  });

  const cx = w / 2;
  const cy = h / 2;
  const pad = Math.max(36, Math.min(w, h) * 0.08);
  const maxR = Math.min(w, h) / 2 - pad;
  // 节点间距：总面积对节点数开方，留一半余量给连线呼吸；夹在 10–26px。
  const spacing = Math.max(10, Math.min(26, (Math.sqrt(Math.PI * maxR * maxR) / Math.sqrt(nodes.length)) * 0.5));
  // 稀疏放大：条目少时光点与簇按「人均间距」放大（上限 2.6 倍），不然五个光点缩在
  // 画布中间一小团；人均间距 ≥ 40px（约 180 条以上）时为 1。按画布短边算，宽屏下
  // 不至于拉成一条线。
  const sparse = Math.min(2.6, Math.max(1, Math.sqrt((Math.min(w, h) ** 2 * 0.62) / nodes.length) / 40));
  const G = groups.length;
  const slots: GroupSlot[] = groups.map(({ key, list }, i) => {
    const radius = Math.max(14, spacing * Math.sqrt(list.length / Math.PI)) * sparse;
    // 簇心到画布中心的距离：第一簇在正中，其余按黄金角散开；越靠外的簇留出自身半径。
    const t = G === 1 ? 0 : Math.sqrt(i / (G - 1));
      const dist = Math.max(0, maxR - radius * 1.15) * t;
    const angle = i * GOLDEN;
    return {
      key,
      board: list[0].board,
      label: list[0].group,
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist * 0.82, // 略压扁，宽屏下更舒展
      radius,
      count: list.length,
    };
  });

  slots.forEach((slot, i) => {
    const list = groups[i].list;
    list.forEach((n, j) => {
      const a = j * GOLDEN + hash01(n.id) * Math.PI * 2;
      const d = slot.radius * Math.sqrt((j + 0.5) / list.length);
      out.nodes.set(n.id, {
        id: n.id,
        x: slot.x + Math.cos(a) * d,
        y: slot.y + Math.sin(a) * d,
        r: nodeRadius(n) * sparse,
      });
    });
  });
  out.groups = slots;
  return out;
}

/** 最近的节点；超出 maxDist 视为没点中。 */
export function hitTest(layout: NetworkLayout, x: number, y: number, maxDist = 14): LaidNode | null {
  let best: LaidNode | null = null;
  let bestD = maxDist * maxDist;
  for (const n of layout.nodes.values()) {
    const dx = n.x - x;
    const dy = n.y - y;
    const d = dx * dx + dy * dy;
    if (d <= bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}
