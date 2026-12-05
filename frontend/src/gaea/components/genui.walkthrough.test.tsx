// GenUI 蒸馏 · 办公验收走查（?mock=1 视觉通道不可用时的 jsdom DOM 等价路径）：
// 回答内嵌 genui → 消息流渲染 → action 回调 → panel 投递右栏 → 历史重放幂等。
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { GenuiScopeProvider } from "../../genui/scope";
import { GenuiActionProvider, type GenuiActionHandler } from "../../genui/GenuiActionContext";
import { MemoMarkdown } from "./MemoMarkdown";
import { GenuiPanel } from "./GenuiPanel";
import { useGenuiPanelStore } from "../lib/genuiPanel";
import {
  getGenuiActionHandler,
  setGenuiActionHandler,
  setGenuiPanelOpenHandler,
} from "../lib/genuiHost";

vi.mock("../lib/bridge", () => ({
  app: new Proxy({}, { get: () => () => Promise.resolve({}) }),
  openExternal: vi.fn(),
  onEvent: () => () => {},
}));

afterEach(() => {
  vi.useRealTimers();
  useGenuiPanelStore.setState({ sessions: {} });
  setGenuiActionHandler(undefined);
  setGenuiPanelOpenHandler(undefined);
});

describe("办公 GenUI 验收走查", () => {
  it("回答内嵌 genui：消息流渲染组件，点击按钮经 action 宿主回调", () => {
    vi.useFakeTimers();
    const onAction = vi.fn<GenuiActionHandler>();
    const fence =
      '```genui\n{"title":"订单","items":[{"type":"stat","label":"营收","value":"¥128k"},{"type":"button","label":"刷新","action":"refresh"}]}\n```';
    render(
      <GenuiScopeProvider scope={{ scope: "office", sessionKey: "s1" }}>
        <GenuiActionProvider onAction={onAction}>
          <MemoMarkdown text={`看板如下\n${fence}`} streaming={false} genuiKey="a1" />
        </GenuiActionProvider>
      </GenuiScopeProvider>,
    );
    expect(screen.getByText("订单")).toBeTruthy();
    expect(screen.getByText("¥128k")).toBeTruthy();
    const btn = screen.getByRole("button", { name: "刷新" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith("refresh", { label: "刷新", type: "button" });
  });

  it("panel:true 投递右栏 UI 面板；右栏可展示；重放同一消息不重复变更", () => {
    const fence =
      '```genui\n{"panel":true,"title":"成本看板","items":[{"type":"stat","label":"造价","value":"¥8.2万"}]}\n```';
    const shell = (
      <GenuiScopeProvider scope={{ scope: "office", sessionKey: "s1" }}>
        <MemoMarkdown text={fence} streaming={false} genuiKey="a2" />
      </GenuiScopeProvider>
    );
    const first = render(shell);
    expect(first.getByRole("button", { name: "打开交互面板" })).toBeTruthy();
    expect(useGenuiPanelStore.getState().sessions["s1"]?.content?.items[0]).toMatchObject({
      type: "stat",
      label: "造价",
    });
    // 右栏 UI Tab 展示同一内容
    const panel = render(<GenuiPanel sessionPath="s1" />);
    expect(panel.getByText("成本看板")).toBeTruthy();
    expect(panel.getByText("造价")).toBeTruthy();
    // 历史重放（恢复会话/React 重挂）幂等：去重集合不增长、内容不被清空
    render(shell);
    expect(useGenuiPanelStore.getState().sessions["s1"]?.seen.size).toBe(1);
    expect(useGenuiPanelStore.getState().sessions["s1"]?.content?.items[0]).toMatchObject({
      label: "造价",
    });
  });

  it("右栏面板按钮经全局 action 宿主可点（App 注册后）", () => {
    vi.useFakeTimers();
    const host = vi.fn<GenuiActionHandler>();
    setGenuiActionHandler(host);
    useGenuiPanelStore.getState().publish("s2", "m1#0", {
      items: [{ type: "button", label: "重算", action: "recalc" }],
    });
    render(<GenuiPanel sessionPath="s2" />);
    const btn = screen.getByRole("button", { name: "重算" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(host).toHaveBeenCalledWith("recalc", { label: "重算", type: "button" });
    expect(getGenuiActionHandler()).toBe(host);
  });

  it("当前回合首次生成 panel:true 时自动展开交互面板", async () => {
    const reveal = vi.fn();
    setGenuiPanelOpenHandler(reveal);
    const fence =
      '```genui\n{"panel":true,"title":"自动展开","items":[{"type":"stat","label":"状态","value":"可见"}]}\n```';
    render(
      <GenuiScopeProvider scope={{ scope: "office", sessionKey: "s3" }}>
        <MemoMarkdown text={fence} streaming genuiKey="a3" />
      </GenuiScopeProvider>,
    );
    await vi.waitFor(() => expect(reveal).toHaveBeenCalledTimes(1));
    expect(useGenuiPanelStore.getState().sessions["s3"]?.content?.title).toBe("自动展开");
  });

  it("未闭合面板围栏也能边生成边刷新并自动可见", async () => {
    const reveal = vi.fn();
    setGenuiPanelOpenHandler(reveal);
    const partial = '```genui\n{"panel":true,"title":"生成中","items":[{"type":"stat","label":"进度","value":"42%"}],';
    render(
      <GenuiScopeProvider scope={{ scope: "office", sessionKey: "s4" }}>
        <MemoMarkdown text={partial} streaming genuiKey="a4" />
      </GenuiScopeProvider>,
    );
    await vi.waitFor(() => expect(reveal).toHaveBeenCalledTimes(1));
    expect(useGenuiPanelStore.getState().sessions["s4"]).toMatchObject({
      live: true,
      content: { title: "生成中" },
    });
  });

  it("已有面板的后续更新不抢右栏前台", async () => {
    const reveal = vi.fn();
    setGenuiPanelOpenHandler(reveal);
    useGenuiPanelStore.getState().publish("s5", "old#0", {
      panel: true,
      items: [{ type: "text", content: "已有" }],
    });
    const fence =
      '```genui\n{"panel":true,"items":[{"type":"text","content":"后台更新"}]}\n```';
    render(
      <GenuiScopeProvider scope={{ scope: "office", sessionKey: "s5" }}>
        <MemoMarkdown text={fence} streaming genuiKey="a5" />
      </GenuiScopeProvider>,
    );
    await vi.waitFor(() => {
      expect(useGenuiPanelStore.getState().sessions["s5"]?.content?.items[0]).toMatchObject({
        content: "后台更新",
      });
    });
    expect(reveal).not.toHaveBeenCalled();
  });

  it("普通内联组件可一键固定为右侧面板", () => {
    const reveal = vi.fn();
    setGenuiPanelOpenHandler(reveal);
    const fence =
      '```genui\n{"title":"候选方案","items":[{"type":"table","columns":["方案","得分"],"rows":[["A","90"],["B","85"]]}]}\n```';
    render(
      <GenuiScopeProvider scope={{ scope: "office", sessionKey: "s6" }}>
        <MemoMarkdown text={fence} streaming={false} genuiKey="a6" />
      </GenuiScopeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "固定到右侧交互面板" }));
    expect(reveal).toHaveBeenCalledWith({ wide: true });
    expect(useGenuiPanelStore.getState().sessions["s6"]?.content?.title).toBe("候选方案");
  });
});
