import { describe, expect, it } from "vitest";
import {
  buildGenuiActionEnvelope,
  GENUI_ACTION_MAX_CHARS,
} from "./actionEnvelope";

describe("GenUI 动作消息", () => {
  it("正常 payload 完整保留 JSON", () => {
    const result = buildGenuiActionEnvelope("submit", {
      fields: { amount: "128", note: "保持完整" },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw).toContain('"amount":"128"');
      expect(result.raw).toContain('"note":"保持完整"');
    }
  });

  it("超限拒绝发送，不产生截断 JSON", () => {
    const result = buildGenuiActionEnvelope("submit", {
      note: "x".repeat(GENUI_ACTION_MAX_CHARS),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("未发送");
      expect(result.size).toBeGreaterThan(GENUI_ACTION_MAX_CHARS);
    }
  });
});
