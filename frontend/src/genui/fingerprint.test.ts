import { describe, expect, it } from "vitest";
import { genuiInteractionSchemaKey, genuiPanelStateKey } from "./fingerprint";
import type { GenuiSpec } from "./vendor/client/spec.ts";

const form = (value: string, field = "amount"): GenuiSpec => ({
  title: "预算表单",
  items: [
    { type: "input", id: field, label: "金额", value },
    { type: "button", label: "提交", action: "submit-budget" },
  ],
});

describe("GenUI 面板交互状态签名", () => {
  it("数据值变化沿用同一表单状态", () => {
    expect(genuiInteractionSchemaKey(form("100"))).toBe(genuiInteractionSchemaKey(form("200")));
  });

  it("字段身份或动作变化时切换到新状态，避免旧答案串入", () => {
    const base = genuiInteractionSchemaKey(form("100"));
    expect(genuiInteractionSchemaKey(form("100", "tax"))).not.toBe(base);
    expect(genuiPanelStateKey("office", "s1", form("100"))).not.toBe(
      genuiPanelStateKey("office", "s1", form("100", "tax")),
    );
  });
});
