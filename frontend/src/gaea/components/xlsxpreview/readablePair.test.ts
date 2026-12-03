import { describe, expect, it } from "vitest";
import { readablePair, srgbLuminance } from "./readablePair";

describe("readablePair 文件自带色调和", () => {
  it("只给浅 fill（白/斑马纹）→ 深色字，深色模式下不再浅字落浅底", () => {
    expect(readablePair("FFFFFF")).toEqual({ background: "#FFFFFF", color: "#111111" });
    expect(readablePair("F2F2F2")).toEqual({ background: "#F2F2F2", color: "#111111" });
  });

  it("只给深 fill（深蓝表头）→ 浅色字", () => {
    expect(readablePair("1F4E79")).toEqual({ background: "#1F4E79", color: "#f5f5f5" });
    expect(readablePair("000000")).toEqual({ background: "#000000", color: "#f5f5f5" });
  });

  it("只给深 fontColor（黑/深红）→ 补浅底，深色模式下不再深字落深底", () => {
    expect(readablePair(undefined, "000000")).toEqual({ color: "#000000", background: "#ffffff" });
    expect(readablePair(undefined, "9C0006")).toEqual({ color: "#9C0006", background: "#ffffff" });
  });

  it("只给浅 fontColor（黄/白）→ 补深底", () => {
    expect(readablePair(undefined, "FFFF00")).toEqual({ color: "#FFFF00", background: "#1e1e1e" });
  });

  it("成对给定原样透传（文件自配对不调和）", () => {
    expect(readablePair("1F4E79", "FFFFFF")).toEqual({ background: "#1F4E79", color: "#FFFFFF" });
  });

  it("两者都缺 → 空对象回退主题色，行为不变", () => {
    expect(readablePair()).toEqual({});
    expect(readablePair(undefined, undefined)).toEqual({});
  });

  it("非法 hex 按缺省处理，不透传脏值", () => {
    expect(readablePair("ZZZZZZ")).toEqual({});
    expect(readablePair("FFF")).toEqual({}); // 3 位缩写不支持（类型契约 6 位）
    expect(readablePair("FFFFFF", "12345")).toEqual({ background: "#FFFFFF", color: "#111111" });
  });

  it("srgbLuminance 阈值两侧行为", () => {
    expect(srgbLuminance("FFFFFF")).toBeGreaterThan(0.5);
    expect(srgbLuminance("000000")).toBeLessThan(0.5);
    expect(srgbLuminance("BADHEX")).toBe(0.5);
  });
});
