import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WireDeniedAction } from "../lib/types";
import { app } from "../lib/bridge";
import { DeniedActionsDock } from "./DeniedActionsDock";

vi.mock("../lib/bridge", () => ({
  app: {
    PendingDeniedActions: vi.fn(),
    ApproveDenied: vi.fn(async () => undefined),
  },
  onEvent: vi.fn(() => () => undefined),
}));

// DeniedActionsDock（文学树，办公树的孪生拷贝）回归钉。2026-12-06 审计
// GA4-03：hardAsk（逐条确认）类动作的追认不放行、只销账；此前账本条目一律写
// 「追认」，等于对这类动作承诺放行。
describe("DeniedActionsDock 按是否放行区分按钮（GA4-03）", () => {
  const rows: WireDeniedAction[] = [
    { id: "d1", tool: "bash", subject: "go test ./...", source: "gate", decision: "deny", reason: "先不改", at: "2026-12-06T00:00:00Z" },
    { id: "d2", tool: "remember", subject: "测试记忆条目", source: "hard_ask", alwaysPrompt: true, decision: "deny", reason: "", at: "2026-12-06T00:00:01Z" },
  ];

  beforeEach(() => {
    vi.mocked(app.PendingDeniedActions).mockResolvedValue(rows);
    vi.mocked(app.ApproveDenied).mockClear();
  });

  it("普通条目写「追认」；逐条确认类写「确认并移除」并说明不放行", async () => {
    render(<DeniedActionsDock />);
    const buttons = await screen.findAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["追认", "确认并移除"]);
    expect(buttons[0].title).toContain("放行");
    expect(buttons[1].title).toContain("不放行");
    expect(buttons[1].title).toContain("仍会弹卡");
  });

  it("两种条目都走 ApproveDenied——逐条确认类只能靠它销账", async () => {
    render(<DeniedActionsDock />);
    const buttons = await screen.findAllByRole("button");
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(app.ApproveDenied).toHaveBeenCalledWith("d2"));
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(app.ApproveDenied).toHaveBeenCalledWith("d1"));
  });
});
