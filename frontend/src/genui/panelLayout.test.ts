import { describe, expect, it } from "vitest";
import { genuiNeedsWidePanel } from "./panelLayout";

describe("GenUI 面板宽度判定", () => {
  it("卡片与表单保持默认窄栏", () => {
    expect(genuiNeedsWidePanel({
      items: [
        { type: "input", id: "name", label: "名称" },
        { type: "button", label: "提交", action: "submit" },
      ],
    })).toBe(false);
  });

  it("表格、图表、甘特与图解请求宽栏", () => {
    expect(genuiNeedsWidePanel({
      items: [{ type: "table", columns: ["A"], rows: [["1"]] }],
    })).toBe(true);
  });
});
