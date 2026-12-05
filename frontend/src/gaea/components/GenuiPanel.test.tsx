import { afterEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { GenuiPanel } from "./GenuiPanel";
import { useGenuiPanelStore } from "../lib/genuiPanel";
import type { GenuiSpec } from "../../genui/vendor/client/spec.ts";

const spec: GenuiSpec = {
  title: "订单看板",
  items: [
    { type: "stat", label: "营收", value: "¥128k" },
    { type: "button", label: "刷新", action: "refresh" },
  ],
};

afterEach(() => {
  useGenuiPanelStore.setState({ sessions: {} });
});

describe("GenuiPanel 会话 UI 面板", () => {
  it("空态提示；有内容时渲染 GenUI 块", () => {
    const { unmount } = render(<GenuiPanel sessionPath="s1" />);
    expect(screen.getByText(/生成时会自动打开这里/)).toBeTruthy();
    unmount();

    useGenuiPanelStore.getState().publish("s1", "m1#0", spec);
    render(<GenuiPanel sessionPath="s1" />);
    expect(screen.getByText("订单看板")).toBeTruthy();
    expect(screen.getByText("营收")).toBeTruthy();
    // 无宿主 action（测试环境未注册）→ 按钮诚实禁用
    expect((screen.getByRole("button", { name: "刷新" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("清空需两击确认", () => {
    useGenuiPanelStore.getState().publish("s2", "m1#0", spec);
    render(<GenuiPanel sessionPath="s2" />);
    const clear = screen.getByRole("button", { name: "清空交互面板" });
    fireEvent.click(clear);
    expect(screen.getByText("确认清空？")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "确认清空交互面板" }));
    expect(screen.queryByText("订单看板")).toBeNull();
    expect(useGenuiPanelStore.getState().sessions["s2"]).toBeUndefined();
  });

  it("流式生成时头部明确显示生成状态，内容区标记 aria-busy", () => {
    useGenuiPanelStore.getState().publish("s3", "m1#0", spec, { live: true });
    const { container } = render(<GenuiPanel sessionPath="s3" />);
    expect(screen.getByText("模型正在生成，内容会逐步刷新")).toBeTruthy();
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
  });

  it("有稳定旧版时可从头部撤销", () => {
    useGenuiPanelStore.getState().publish("s4", "m1#0", spec);
    useGenuiPanelStore.getState().publish("s4", "m2#0", {
      title: "新版",
      items: [{ type: "text", content: "新内容" }],
    });
    render(<GenuiPanel sessionPath="s4" />);
    fireEvent.click(screen.getByRole("button", { name: "撤销上次面板更新" }));
    expect(screen.getByText("订单看板")).toBeTruthy();
    expect(screen.queryByText("新内容")).toBeNull();
  });
});
