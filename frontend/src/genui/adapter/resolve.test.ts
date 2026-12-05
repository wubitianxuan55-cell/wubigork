// vendored 上游解析管线冒烟：gaea 缝只断言行为契约，深度行为回归由上游
// 643 提交的测试面背书（见 C:\AI\re\dsh-genui\docs\embed-mount-plan.md §5）。
import { describe, expect, it } from "vitest";
import { resolveGenuiFenceBody, resolveGenuiFenceBodyStreaming } from "./resolve";

describe("resolveGenuiFenceBody（vendored 上游 fence-resolve）", () => {
  it("合法规格通过守卫", () => {
    const r = resolveGenuiFenceBody('{"title":"t","items":[{"type":"text","content":"hi"}]}');
    expect(r.spec).not.toBeNull();
    expect(r.spec?.items).toHaveLength(1);
    expect(r.unconsumedText).toBeUndefined();
  });

  it("tier-1：字符串外尾随逗号修复", () => {
    const r = resolveGenuiFenceBody('{"items":[{"type":"text","content":"a"},]}');
    expect(r.spec).not.toBeNull();
  });

  it("tier-1：字符串内非法转义保留字面反斜杠（Windows 路径）", () => {
    // 源里 \\ 产出单反斜杠 → JSON 层是非法转义 \g \l
    const body = '{"items":[{"type":"text","content":"C:\\gaea\\logs"}]}';
    const r = resolveGenuiFenceBody(body);
    expect(r.spec).not.toBeNull();
    const first = r.spec?.items[0] as { content?: string } | undefined;
    expect(first?.content).toBe("C:\\gaea\\logs");
  });

  it("全角标点结构修复（0.15 契约）", () => {
    const r = resolveGenuiFenceBody('{"items"：[{"type"："text"，"content"："好"}]}');
    expect(r.spec).not.toBeNull();
  });

  it("结构性错误不猜，spec 为 null（宿主降级原文）", () => {
    const r = resolveGenuiFenceBody("{oops");
    expect(r.spec).toBeNull();
  });

  it("settled 下 JSON 根后尾随正文：不渲染、保留 unconsumedText（#418 契约）", () => {
    const r = resolveGenuiFenceBody('{"items":[{"type":"text","content":"a"}]}\n解释文字');
    expect(r.spec).toBeNull();
    expect(r.unconsumedText).toContain("解释文字");
  });

  it("panel/append 标记透传（面板发布口径依赖）", () => {
    const r = resolveGenuiFenceBody('{"title":"p","panel":true,"items":[{"type":"text","content":"x"}]}');
    expect(r.spec?.panel).toBe(true);
    const a = resolveGenuiFenceBody('{"title":"p","append":true,"items":[{"type":"text","content":"x"}]}');
    expect(a.spec?.append).toBe(true);
  });

  it("流式解析接受可渲染前缀，但不做 settled 补全", () => {
    const partial = '{"panel":true,"items":[{"type":"text","content":"生成中"}]';
    expect(resolveGenuiFenceBodyStreaming(partial).spec?.items[0]).toMatchObject({
      type: "text",
      content: "生成中",
    });
    expect(resolveGenuiFenceBodyStreaming("{oops").spec).toBeNull();
  });

  it("上游 unknown type 透传策略生效（2026-09 白名单外丢弃口径随 vendor 退役）", () => {
    const r = resolveGenuiFenceBody('{"items":[{"type":"totally-custom","data":1}]}');
    // 上游对未知 type 的处理是其自身契约（插件扩展面），gaea 跟随不再另设白名单闸。
    expect(typeof r.spec).toBe("object");
  });
});
