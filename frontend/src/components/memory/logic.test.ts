import { describe, expect, it } from "vitest";
import { buildMemActions } from "./actions";
import { capturePreview, parseCapture } from "./capture";
import type { MemBridge, MemEntry } from "./types";
import { draftEntry, entryKeyOf, sameEntry, suggestName } from "./types";

describe("parseCapture（便签解析）", () => {
  it("第一行标题、紧接的短句摘要、空行后的正文", () => {
    expect(parseCapture("取费口径\n二类工程按 2020 定额\n\n二次搬运费单独列项。")).toEqual({
      title: "取费口径", summary: "二类工程按 2020 定额", body: "二次搬运费单独列项。",
    });
  });

  it("标题后直接换行接长正文（没有可当摘要的短句）→ 整段是正文", () => {
    const c = parseCapture("交付前自检\n这是一段很长很长的正文，明显超过摘要的八十个字上限，所以不应该被当成摘要，而是老老实实作为正文的一部分留在下面继续写。\n第二行正文");
    expect(c.title).toBe("交付前自检");
    expect(c.summary).toBe("");
    expect(c.body).toContain("第二行正文");
  });

  it("只有一行 → 只有标题；列表项 / 小标题不当摘要；空文本三空", () => {
    expect(parseCapture("一句话")).toEqual({ title: "一句话", summary: "", body: "" });
    expect(parseCapture("规矩\n- 要点一\n- 要点二")).toEqual({ title: "规矩", summary: "", body: "- 要点一\n- 要点二" });
    expect(parseCapture("   \n\n")).toEqual({ title: "", summary: "", body: "" });
  });

  it("去掉 Markdown 标题符号；CRLF 与 LF 等价；标题超长截到 120", () => {
    expect(parseCapture("## 带井号的标题\r\n摘要\r\n\r\n正文").title).toBe("带井号的标题");
    expect(parseCapture("## 带井号的标题\n摘要\n\n正文")).toEqual(parseCapture("## 带井号的标题\r\n摘要\r\n\r\n正文"));
    expect(parseCapture("长".repeat(200)).title).toHaveLength(120);
  });

  it("预览：标题 › 摘要；没摘要只给标题；空草稿给空串", () => {
    expect(capturePreview(parseCapture("甲\n乙"))).toBe("甲 › 乙");
    expect(capturePreview(parseCapture("甲"))).toBe("甲");
    expect(capturePreview(parseCapture(""))).toBe("");
  });
});

describe("types 小工具", () => {
  it("稳定键含归属目录：不同工作区同名不是同一条", () => {
    const a = draftEntry("office", { id: "规矩", dir: "d-a" });
    const b = draftEntry("office", { id: "规矩", dir: "d-b" });
    expect(entryKeyOf(a)).not.toBe(entryKeyOf(b));
    expect(sameEntry(a, b)).toBe(false);
    expect(sameEntry(a, { ...a })).toBe(true);
  });

  it("从标题派生引用键：汉字 / 小写字母 / 数字保留，其余压成连字符", () => {
    expect(suggestName("取费口径 2020！")).toBe("取费口径-2020");
    expect(suggestName("  Prefers Concise Answers  ")).toBe("prefers-concise-answers");
    expect(suggestName("，，，，")).toBe("");
  });
});

describe("buildMemActions（操作表）", () => {
  const bridge = new Proxy({}, { get: () => async () => undefined }) as MemBridge;
  const actions = buildMemActions(bridge, "zh");
  const base: MemEntry = { source: "office", id: "x", title: "t", summary: "", board: "office", level: "workspace", status: "active" };

  it("在用条目：编辑 / 固化 / 标失效 / 删除（进回收站）/ 彻底删除（危险）", () => {
    expect(actions(base).find((a) => a.id === "archive")?.label).toBe("删除");
    expect(actions(base).find((a) => a.id === "archive")?.danger).toBeFalsy();
    const ids = actions(base).map((a) => a.id);
    expect(ids).toEqual(["edit", "pin", "invalidate", "archive", "purge"]);
    expect(actions(base).find((a) => a.id === "purge")?.danger).toBe(true);
    expect(actions(base).find((a) => a.id === "edit")?.editor).toBe(true);
  });

  it("已固化的给「取消固化」；失效的给「恢复有效」；回收站里的给「恢复」；旧版本只读", () => {
    expect(actions({ ...base, pinned: true, status: "pinned" }).map((a) => a.id)).toContain("unpin");
    expect(actions({ ...base, status: "invalid" }).map((a) => a.id)).toEqual(["restore", "purge"]);
    expect(actions({ ...base, status: "archived" }).map((a) => a.id)).toEqual(["unarchive", "purge"]);
    expect(actions({ ...base, status: "history" })).toEqual([]);
  });

  it("只读挂载不给任何操作；标失效必须补话", () => {
    expect(buildMemActions(bridge, "zh", { readOnly: true })(base)).toEqual([]);
    expect(actions(base).find((a) => a.id === "invalidate")?.prompt?.required).toBe(true);
  });
});
