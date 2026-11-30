import { describe, expect, it } from "vitest";
import type { MemGraphNodeView } from "../../gaea/lib/types";
import { BOARD_ORDER, nodeIDOf, nodeToEntryRef, normalizeHits, parseNodeID, simPercent } from "./logic";
import { groupKey, hash01, hitTest, layoutNetwork, nodeRadius } from "./neuralLayout";
import {
  INITIAL_NETWORK_VIEW,
  MAX_SCALE,
  MIN_SCALE,
  clampScale,
  normalizeRotation,
  rotateBy,
  screenToView,
  viewToScreen,
  zoomAtPoint,
} from "./viewTransform";

const node = (p: Partial<MemGraphNodeView> & { id: string }): MemGraphNodeView => ({
  board: "office", title: p.id, group: "板块级", type: "project", ...p,
});

describe("parseNodeID / nodeIDOf（节点 id 三段）", () => {
  it("目录键可带连字符、名称可带任意字符：先切板块、再从右侧切名称", () => {
    expect(parseNodeID("office|D--新工作-2630合并沧州|取费口径")).toEqual({ board: "office", dir: "D--新工作-2630合并沧州", name: "取费口径" });
    expect(parseNodeID("office||板块级的条目")).toEqual({ board: "office", dir: "", name: "板块级的条目" });
    expect(parseNodeID("wenxue|_unclaimed|旧笔记")).toEqual({ board: "wenxue", dir: "_unclaimed", name: "旧笔记" });
    expect(parseNodeID("坏id")).toBeNull();
  });

  it("引用键与节点 id 互逆：板块级条目没有目录键（线格式省略）也落回同一个节点", () => {
    expect(nodeIDOf({ source: "office", id: "x" })).toBe("office||x");
    expect(nodeIDOf({ source: "office", dir: "d", id: "x" })).toBe("office|d|x");
    expect(nodeToEntryRef({ id: "office|d|x" })).toEqual({ source: "office", dir: "d", id: "x" });
    expect(nodeToEntryRef(null)).toBeNull();
  });
});

describe("normalizeHits（召回命中归一）", () => {
  const hit = (id: string) => ({
    entry: { source: "office", id, board: "office", title: `标题${id}`, summary: `摘要${id}`, level: "workspace", status: "active" },
    score: 0.03, dense: 0.8, denseRank: 1, sparseRank: 2, coverage: 0.5, rerankScore: 3.2, reranked: true,
  });

  it("记忆命中在前、文件在后；两路里的同一条去重；带各臂归因", () => {
    const hits = normalizeHits(
      {
        keyword: [{ path: "a.md", name: "a.md", snippet: "片段" }],
        semantic: [{ kind: "file", name: "资料", score: 0.5, text: "文本" }],
        files: [{ path: "docs/b.md", score: 0.4, snippet: "片段b" }],
        memory: [hit("b")],
      } as never,
      { hits: [hit("a") as never, hit("b") as never], semantic: true, rerank: true, ms: 12 } as never,
    );
    expect(hits.map((h) => h.key)).toEqual([
      "mem:office||a", "mem:office||b", "kw:a.md", "sem:file:资料", "semfile:docs/b.md",
    ]);
    expect(hits[0].group).toBe("memory");
    expect(hits[0].label).toBe("办公记忆");
    expect(hits[0].arms).toEqual(["向量 0.80", "字面第 2", "覆盖 50%", "精排 3.2"]);
    expect(hits[0].ref).toEqual({ source: "office", dir: undefined, id: "a" });
    expect(hits[2].group).toBe("file");
    expect(hits[2].path).toBe("a.md");
    expect(hits[2].ref).toBeUndefined();
  });

  it("两路都没有结果时给空数组，不报错", () => {
    expect(normalizeHits(null, null)).toEqual([]);
  });
});

describe("neuralLayout（网络的纯几何）", () => {
  it("确定性：同一份数据两次排位一致；换了画布尺寸落点跟着变", () => {
    const nodes = Array.from({ length: 40 }, (_, i) => node({ id: `office||n${i}`, group: i < 20 ? "甲工作区" : "乙工作区" }));
    const a = layoutNetwork(nodes, 1200, 800, BOARD_ORDER);
    const b = layoutNetwork(nodes, 1200, 800, BOARD_ORDER);
    expect([...a.nodes.values()]).toEqual([...b.nodes.values()]);
    const c = layoutNetwork(nodes, 600, 400, BOARD_ORDER);
    expect(c.nodes.get("office||n0")).not.toEqual(a.nodes.get("office||n0"));
  });

  it("全部落点都在画布内；簇按板块 + 归属分组；空输入给空布局", () => {
    const nodes = [
      ...Array.from({ length: 12 }, (_, i) => node({ id: `office||a${i}`, group: "办公工作区一" })),
      ...Array.from({ length: 7 }, (_, i) => node({ id: `wenxue||b${i}`, board: "wenxue", group: "雾港纪事" })),
    ];
    const lay = layoutNetwork(nodes, 900, 600, BOARD_ORDER);
    expect(lay.nodes.size).toBe(nodes.length);
    for (const n of lay.nodes.values()) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(900);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(600);
    }
    expect(lay.groups.map((g) => g.label)).toEqual(["办公工作区一", "雾港纪事"]); // 按板块顺序
    expect(lay.groups[0].count).toBe(12);
    expect(layoutNetwork([], 900, 600).nodes.size).toBe(0);
  });

  it("节点半径：用得越多越大、固化再加一点，有上限", () => {
    const plain = nodeRadius({ useCount: 0, pinned: false, current: false });
    expect(nodeRadius({ useCount: 50, pinned: false, current: false })).toBeGreaterThan(plain);
    expect(nodeRadius({ useCount: 0, pinned: true, current: false })).toBeGreaterThan(plain);
    expect(nodeRadius({ useCount: 99999, pinned: true, current: true })).toBeLessThanOrEqual(3.2 + 4 + 1.6 + 0.6 + 1e-9);
  });

  it("命中测试：取最近的光点，太远算没点中", () => {
    const far = {
      nodes: new Map([
        ["office||a", { id: "office||a", x: 10, y: 10, r: 4 }],
        ["office||b", { id: "office||b", x: 400, y: 300, r: 4 }],
      ]),
      groups: [],
    };
    expect(hitTest(far, 12, 12)?.id).toBe("office||a");
    expect(hitTest(far, 380, 290)).toBeNull(); // 离 b 约 22px，超过 14px 的命中半径
    expect(hitTest(far, 395, 298)?.id).toBe("office||b");
  });

  it("hash01 稳定且落在 [0,1)；groupKey 把板块和分组拼成簇键", () => {
    expect(hash01("x")).toBe(hash01("x"));
    expect(hash01("x")).not.toBe(hash01("y"));
    expect(hash01("x")).toBeGreaterThanOrEqual(0);
    expect(hash01("x")).toBeLessThan(1);
    expect(groupKey({ board: "office", group: "甲" })).not.toBe(groupKey({ board: "wenxue", group: "甲" }));
  });

  it("simPercent", () => {
    expect(simPercent(0.62)).toBe("62%");
  });
});

describe("viewTransform（网络视角缩放 / 旋转 / 平移）", () => {
  it("屏幕与布局坐标互逆，缩放和旋转后仍能准确命中", () => {
    const view = { scale: 1.8, rotation: 0.73, panX: -34, panY: 51 };
    const world = { x: 371, y: 228 };
    const screen = viewToScreen(world.x, world.y, 1000, 640, view);
    const roundtrip = screenToView(screen.x, screen.y, 1000, 640, view);
    expect(roundtrip.x).toBeCloseTo(world.x, 8);
    expect(roundtrip.y).toBeCloseTo(world.y, 8);
  });

  it("围绕指针缩放时，指针下的布局点保持不动", () => {
    const before = { scale: 1, rotation: -0.42, panX: 18, panY: -27 };
    const anchor = { x: 735, y: 211 };
    const worldBefore = screenToView(anchor.x, anchor.y, 1100, 720, before);
    const after = zoomAtPoint(before, 2.25, anchor.x, anchor.y, 1100, 720);
    const worldAfter = screenToView(anchor.x, anchor.y, 1100, 720, after);
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 8);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 8);
  });

  it("缩放夹在安全范围内，旋转归一，复位值稳定", () => {
    expect(clampScale(0.1)).toBe(MIN_SCALE);
    expect(clampScale(99)).toBe(MAX_SCALE);
    expect(clampScale(Number.NaN)).toBe(1);
    expect(normalizeRotation(Math.PI * 5)).toBeCloseTo(-Math.PI, 8);
    const turned = rotateBy(INITIAL_NETWORK_VIEW, Math.PI * 2);
    expect(turned.rotation).toBeCloseTo(0, 8);
    expect(INITIAL_NETWORK_VIEW).toEqual({ scale: 1, rotation: 0, panX: 0, panY: 0 });
  });
});
