import { describe, expect, it } from "vitest";
import { parseMemoryPeek } from "./memoryPeek";

describe("parseMemoryPeek（记忆写入弹窗解析；2026-11-29 记忆体系从零重建后的参数面）", () => {
  it("remember：title/type/落点/固化进标签，description 是钩子，body 是正文", () => {
    const p = parseMemoryPeek(
      "remember",
      JSON.stringify({
        name: "prefers-tabs",
        title: "Prefers tabs",
        description: "用户偏好制表符缩进",
        type: "user",
        level: "board",
        pinned: true,
        body: "正文第一行\n正文第二行",
      }),
    );
    expect(p).not.toBeNull();
    expect(p!.title).toBe("Prefers tabs");
    expect(p!.typeLabel).toBe("remember · user · 板块级 · 固化");
    expect(p!.hook).toBe("用户偏好制表符缩进");
    expect(p!.body).toBe("正文第一行\n正文第二行");
    expect(p!.bodyLabel).toBe("body");
  });

  it("remember：工作区级 + 模式 + 通用范围（scope=general 不进标签）", () => {
    const p = parseMemoryPeek(
      "remember",
      JSON.stringify({ title: "取费口径", type: "feedback", level: "workspace", scope: "cost", body: "b" }),
    );
    expect(p!.typeLabel).toBe("remember · feedback · 工作区 · cost");
  });

  it("remember：title 缺省回退 name", () => {
    const p = parseMemoryPeek("remember", JSON.stringify({ name: "slug-x", body: "b" }));
    expect(p!.title).toBe("slug-x");
  });

  it("remember forget：只认名字，标签写明是删除", () => {
    const p = parseMemoryPeek("remember", JSON.stringify({ action: "forget", name: "旧规矩" }));
    expect(p!.title).toBe("旧规矩");
    expect(p!.typeLabel).toBe("remember · forget");
    expect(parseMemoryPeek("remember", JSON.stringify({ action: "forget" }))).toBeNull();
  });

  it("旧工具 fact_add 随会话事实库退役 → null；坏 JSON/空 args/未知工具同样 null", () => {
    expect(parseMemoryPeek("fact_add", JSON.stringify({ key: "工期", value: "90 日历天" }))).toBeNull();
    expect(parseMemoryPeek("remember", "{bad")).toBeNull();
    expect(parseMemoryPeek("remember", undefined)).toBeNull();
    expect(parseMemoryPeek("bash", JSON.stringify({ command: "ls" }))).toBeNull();
    expect(parseMemoryPeek("remember", JSON.stringify({ tags: ["x"] }))).toBeNull();
  });
});
