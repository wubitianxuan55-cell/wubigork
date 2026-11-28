import { describe, expect, it } from "vitest";
import {
  normalizeHits, nodeKindLabel, nodeToEntryRef, sourcesForScope, sourceVisibleInScope, viewForNode,
} from "./logic";
import type { MemSource } from "../../components/memory/types";

const src = (key: string, space: string, available = true): MemSource =>
  ({ key, board: key, label: key, space, available, writable: true, count: 0 });

describe("sourcesForScope / sourceVisibleInScope", () => {
  const sources = [
    src("office", "work"), src("office-docs", "work"), src("profile", "shared"),
    src("wenxue", "work"), src("whisper", "play"),
  ];

  it("工位范围：不给乐园来源；画像（共享）与办公都在", () => {
    expect(sourcesForScope("work", sources)).toEqual(["office", "profile", "wenxue"]);
  });

  it("乐园范围：聊天与画像在；图文不在；办公两个空间都有行所以也在", () => {
    expect(sourcesForScope("play", sources)).toEqual(["office", "profile", "whisper"]);
  });

  it("显式「全部」才跨空间；不可用的不列；板块脑文档不进条目列表", () => {
    expect(sourcesForScope("", sources)).toEqual(["office", "profile", "wenxue", "whisper"]);
    expect(sourcesForScope("", [src("whisper", "play", false)])).toEqual([]);
  });

  it("左轨可见性同口径", () => {
    expect(sourceVisibleInScope("work", "whisper")).toBe(false);
    expect(sourceVisibleInScope("work", "wenxue")).toBe(true);
    expect(sourceVisibleInScope("play", "wenxue")).toBe(false);
    expect(sourceVisibleInScope("play", "whisper")).toBe(true);
    expect(sourceVisibleInScope("", "whisper")).toBe(true);
  });
});

describe("normalizeHits", () => {
  it("能对回条目的命中带引用；文件命中带路径；同一键去重", () => {
    const hits = normalizeHits(
      {
        keyword: [{ path: "a/b.md", name: "b.md", snippet: "片段", size: 1, modTime: 0, score: 1, truncated: false, skipped: false }],
        semantic: [{ kind: "office", name: "qufei", score: 0.9, text: "取费正文" }, { kind: "cost", name: "定额", score: 0.8, text: "定额正文" }],
        brain: [
          { brain: "brain.left", entity: "qufei", text: "左脑正文" },
          { brain: "brain.main", entity: "user-role", text: "主脑正文" },
          { brain: "brain.right", entity: "某实体", text: "右脑正文" },
        ],
        files: [{ path: "c/d.docx", score: 0.7, snippet: "文档片段" }],
      } as never,
      { query: "q", total: 2, hits: [
        { name: "qufei", title: "取费口径", kind: "semantic", type: "project", space: "work", preview: "预览", score: 0.91, arms: ["lexical", "graph"], pinned: false },
      ] },
    );
    const byKey = Object.fromEntries(hits.map((h) => [h.key, h]));
    expect(byKey["recall:qufei"]).toMatchObject({ group: "recall", label: "星云召回", title: "取费口径", ref: { source: "office", id: "qufei" }, arms: ["lexical", "graph"] });
    expect(byKey["brain:brain.left:qufei"].ref).toEqual({ source: "office", id: "qufei" });
    expect(byKey["brain:brain.main:user-role"].ref).toEqual({ source: "profile", id: "user-role" });
    expect(byKey["brain:brain.right:某实体"].ref).toBeUndefined(); // 右脑实体对不回条目 id
    expect(byKey["sem:office:qufei"].ref).toEqual({ source: "office", id: "qufei" });
    expect(byKey["sem:cost:定额"].ref).toBeUndefined();
    expect(byKey["kw:a/b.md"]).toMatchObject({ group: "file", path: "a/b.md" });
    expect(byKey["semfile:c/d.docx"]).toMatchObject({ title: "d.docx", path: "c/d.docx" });
    expect(hits.length).toBe(8);
  });

  it("两路都没数据时是空数组，不抛", () => {
    expect(normalizeHits(null, null)).toEqual([]);
  });
});

describe("nodeToEntryRef / nodeKindLabel / viewForNode", () => {
  it("o:/p:/w: 前缀与事件图谱实体对回条目；资料与三元组实体不对", () => {
    expect(nodeToEntryRef({ id: "o:qufei", name: "x", type: "office", desc: "", val: 1 })).toEqual({ source: "office", id: "qufei" });
    expect(nodeToEntryRef({ id: "p:user-role", name: "x", type: "profile", desc: "", val: 1 })).toEqual({ source: "profile", id: "user-role" });
    expect(nodeToEntryRef({ id: "w:f1", name: "x", type: "whisper", desc: "", val: 1 })).toEqual({ source: "whisper", id: "f1" });
    expect(nodeToEntryRef({ id: "mem:C--ws/name-1", name: "x", type: "entity", desc: "", val: 1 })).toEqual({ source: "office", id: "name-1" });
    expect(nodeToEntryRef({ id: "m:docs/a.md", name: "x", type: "material", desc: "", val: 1 })).toBeNull();
    expect(nodeToEntryRef({ id: "t:某实体", name: "x", type: "whisper", desc: "", val: 1 })).toBeNull();
    expect(nodeToEntryRef(null)).toBeNull();
  });

  it("节点类型标签不再把什么都叫「聊天记忆」", () => {
    expect(nodeKindLabel({ id: "t:a", name: "a", type: "whisper", desc: "", val: 1 })).toBe("轻语图谱实体");
    expect(nodeKindLabel({ id: "ev:3", name: "e", type: "event", desc: "", val: 1 })).toBe("记忆事件");
    expect(nodeKindLabel({ id: "o:x", name: "x", type: "office", desc: "", val: 1 })).toBe("办公记忆");
  });

  it("只有资料节点有归属视图", () => {
    expect(viewForNode({ id: "m:a", name: "a", type: "material", desc: "", val: 1 })).toBe("materials");
    expect(viewForNode({ id: "o:a", name: "a", type: "office", desc: "", val: 1 })).toBeNull();
  });
});
