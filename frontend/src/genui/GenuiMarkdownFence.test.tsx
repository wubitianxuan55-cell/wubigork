// 缝组件冒烟（vendored 切换后）：渲染走 vendor GenuiBlock，降级面/chip/
// 超限闸是 gaea 缝语义，必须继续成立。
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { collectGenuiPanelPublishes, GenuiMarkdownFence } from "./markdownFence";

afterEach(cleanup);

describe("GenuiMarkdownFence（vendored 缝）", () => {
  it("合法规格渲染 vendor 组件内容", () => {
    const { container } = render(
      <GenuiMarkdownFence code={'{"title":"本月","items":[{"type":"text","content":"营收好"}]}'} />,
    );
    expect(container.textContent).toContain("营收好");
    expect(container.querySelector("[data-genui-fallback], .gui-fence-fallback")).toBeNull();
  });

  it("普通内联组件可一键固定到右侧面板", () => {
    const pin = vi.fn();
    render(
      <GenuiMarkdownFence
        code={'{"title":"对比","items":[{"type":"text","content":"A"}]}'}
        onPinPanel={pin}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "固定到右侧交互面板" }));
    expect(pin).toHaveBeenCalledWith(expect.objectContaining({ title: "对比" }));
  });

  it("坏围栏折叠降级并保留原文（2026-11-11 契约）", () => {
    render(<GenuiMarkdownFence code="{oops" />);
    const details = document.querySelector(".gui-fence-fallback");
    expect(details).not.toBeNull();
    expect(details?.querySelector("pre")?.textContent).toBe("{oops");
  });

  it("panel:true + chip 模式渲染可点击入口", () => {
    const open = vi.fn();
    const { container } = render(
      <GenuiMarkdownFence
        code={'{"panel":true,"items":[{"type":"text","content":"面板内容"}]}'}
        panelRender="chip"
        onOpenPanel={open}
      />,
    );
    expect(container.querySelector(".gui-panel-chip")?.textContent).toContain("已更新交互面板");
    expect(container.textContent).not.toContain("面板内容");
    fireEvent.click(screen.getByRole("button", { name: "打开交互面板" }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("panel:true + block 模式原地渲染（聊天线口径）", () => {
    const { container } = render(
      <GenuiMarkdownFence code={'{"panel":true,"items":[{"type":"text","content":"面板内容"}]}' } />,
    );
    expect(container.textContent).toContain("面板内容");
    expect(container.querySelector(".gui-panel-chip")).toBeNull();
  });

  it("未闭合 replace 面板可局部投递；未闭合 append 仍等待闭合", () => {
    const replace = JSON.stringify({
      panel: true,
      items: [{ type: "text", content: "生成中" }],
    }).slice(0, -1);
    const live = collectGenuiPanelPublishes(`\`\`\`genui\n${replace}`);
    expect(live).toHaveLength(1);
    expect(live[0]?.live).toBe(true);
    expect(live[0]?.spec.items[0]).toMatchObject({ type: "text", content: "生成中" });

    const append = JSON.stringify({
      panel: true,
      append: true,
      items: [{ type: "text", content: "追加中" }],
    }).slice(0, -1);
    expect(collectGenuiPanelPublishes(`\`\`\`genui\n${append}`)).toEqual([]);
  });

  it("超限围栏拒绝渲染", () => {
    const big = `{"items":[{"type":"text","content":"${"x".repeat(3 * 1024 * 1024)}"}]}`;
    const { container } = render(<GenuiMarkdownFence code={big} />);
    expect(container.querySelector(".gui-fence-placeholder")?.textContent).toContain("2 MiB");
    expect(screen.queryByText("已更新交互面板")).toBeNull();
  });
});
