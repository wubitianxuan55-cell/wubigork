// 缝组件冒烟（vendored 切换后）：渲染走 vendor GenuiBlock，降级面/chip/
// 超限闸是 gaea 缝语义，必须继续成立。
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GenuiMarkdownFence } from "./markdownFence";

afterEach(cleanup);

describe("GenuiMarkdownFence（vendored 缝）", () => {
  it("合法规格渲染 vendor 组件内容", () => {
    const { container } = render(
      <GenuiMarkdownFence code={'{"title":"本月","items":[{"type":"text","content":"营收好"}]}'} />,
    );
    expect(container.textContent).toContain("营收好");
    expect(container.querySelector("[data-genui-fallback], .gui-fence-fallback")).toBeNull();
  });

  it("坏围栏折叠降级并保留原文（2026-11-11 契约）", () => {
    render(<GenuiMarkdownFence code="{oops" />);
    const details = document.querySelector(".gui-fence-fallback");
    expect(details).not.toBeNull();
    expect(details?.querySelector("pre")?.textContent).toBe("{oops");
  });

  it("panel:true + chip 模式只渲染占位 chip", () => {
    const { container } = render(
      <GenuiMarkdownFence
        code={'{"panel":true,"items":[{"type":"text","content":"面板内容"}]}'}
        panelRender="chip"
      />,
    );
    expect(container.querySelector(".gui-panel-chip")?.textContent).toContain("已更新 UI 面板");
    expect(container.textContent).not.toContain("面板内容");
  });

  it("panel:true + block 模式原地渲染（聊天线口径）", () => {
    const { container } = render(
      <GenuiMarkdownFence code={'{"panel":true,"items":[{"type":"text","content":"面板内容"}]}' } />,
    );
    expect(container.textContent).toContain("面板内容");
    expect(container.querySelector(".gui-panel-chip")).toBeNull();
  });

  it("超限围栏拒绝渲染", () => {
    const big = `{"items":[{"type":"text","content":"${"x".repeat(3 * 1024 * 1024)}"}]}`;
    const { container } = render(<GenuiMarkdownFence code={big} />);
    expect(container.querySelector(".gui-fence-placeholder")?.textContent).toContain("2 MiB");
    expect(screen.queryByText("已更新 UI 面板")).toBeNull();
  });
});
