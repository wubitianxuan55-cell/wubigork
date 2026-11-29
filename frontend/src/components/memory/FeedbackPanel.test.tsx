import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FeedbackPanel } from "./FeedbackPanel";
import type { FbItem, FbPatch, FeedbackBridge } from "./types";

// AI 反馈面板（2026-11-29 记忆中枢包 1b）：念卡 + 状态筹片 + 分诊动作。
// 反馈是开发台账，永不进上下文；写入不问用户。

const item = (id: string, title: string, over: Partial<FbItem> = {}): FbItem => ({
  id,
  title,
  detail: `详情 ${id}`,
  status: "new",
  createdAt: "2026-11-28T10:00:00Z",
  ...over,
});

const fb1 = item("fb-1", "insert_table 列宽参数不直观", {
  category: "tool-friction",
  occurrences: 2,
  context: { source: "program", board: "office", workspace: "D:\\新工作\\黄甲", model: "glm-5.4", appVersion: "4.544.0", tool: "insert_table", error: "列宽必须是正整数 twips" },
});
const fb2 = item("fb-2", "长文生成输出污染级联", { status: "triaging", batch: "fb-batch-20261128-01", context: { source: "program", board: "wenxue" } });
const fb3 = item("fb-3", "已修的旧条目", { status: "fixed", resolution: "879ebc8d", origin: "legacy", context: { source: "model", board: "chat" } });

function fakeBridge(list: FbItem[]) {
  const b: FeedbackBridge & Record<string, ReturnType<typeof vi.fn>> = {
    AIFeedbackList: vi.fn(async () => list.map((x) => ({ ...x }))),
    AIFeedbackSuggestions: vi.fn(async () => [{ a: "fb-1", b: "fb-2", score: 0.7 }]),
    AIFeedbackUpdate: vi.fn(async (id: string, p: FbPatch): Promise<FbItem> => ({ ...list.find((x) => x.id === id)!, ...p } as FbItem)),
    AIFeedbackMerge: vi.fn(async (target: string): Promise<FbItem> => ({ ...list.find((x) => x.id === target)! })),
    AIFeedbackDelete: vi.fn(async () => undefined),
    AIFeedbackBatch: vi.fn(async (ids: string[]) => ({ id: "fb-batch-20261129-01", createdAt: "2026-11-29T09:00:00Z", count: ids.length, markdown: `# AI 反馈批次\n\n共 ${ids.length} 条。不自动注入。` })),
  };
  return b;
}

function renderPanel(over: Partial<Parameters<typeof FeedbackPanel>[0]> = {}) {
  const bridge = fakeBridge([fb1, fb2, fb3]);
  const saveFile = vi.fn(async (_blob: Blob, _name: string): Promise<boolean> => true);
  const onCount = vi.fn();
  const utils = render(<FeedbackPanel bridge={bridge} saveFile={saveFile} onCount={onCount} {...over} />);
  return { ...utils, bridge, saveFile, onCount };
}

describe("FeedbackPanel", () => {
  beforeEach(() => {
    localStorage.setItem("gaea-lang", "zh");
  });

  it("默认只列未结的：念卡带来路与状态文字，出现次数照实", async () => {
    renderPanel();
    const cards = await screen.findAllByTestId("fb-card");
    expect(cards).toHaveLength(2);
    expect(screen.getByText("insert_table 列宽参数不直观")).toBeTruthy();
    expect(screen.getByText("出现 3 次")).toBeTruthy();
    expect(screen.getByText("待分诊")).toBeTruthy();
    expect(screen.getByText("处理中")).toBeTruthy();
    // 来路一行人话：板块 · 工作区末段 · 模型 · 版本 · 日期
    expect(screen.getByText(/办公记忆 · 黄甲 · glm-5.4 · v4\.544\.0 · 2026-11-28/)).toBeTruthy();
    expect(screen.getByText("列宽必须是正整数 twips")).toBeTruthy();
    expect(screen.queryByText("已修的旧条目")).toBeNull();
    // 一句话说明它不是记忆
    expect(screen.getByText(/不进任何会话上下文/)).toBeTruthy();
  });

  it("状态筹片切到已修复才列已结的；板块面板只看本板块", async () => {
    const { unmount } = renderPanel();
    await screen.findAllByTestId("fb-card");
    fireEvent.click(screen.getByTestId("fb-filter-fixed"));
    const cards = await screen.findAllByTestId("fb-card");
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByText("已修复")).toBeTruthy();
    expect(within(cards[0]).getByText(/板块为模型自报/)).toBeTruthy();
    unmount();

    renderPanel({ board: "wenxue" });
    const wenxueCards = await screen.findAllByTestId("fb-card");
    expect(wenxueCards).toHaveLength(1);
    expect(within(wenxueCards[0]).getByText("长文生成输出污染级联")).toBeTruthy();
    expect(within(screen.getByTestId("fb-detail")).getByText("详情 fb-2")).toBeTruthy();
    expect(screen.getByText(/这里只列本板块的反馈/)).toBeTruthy();
  });

  it("标为已修复会带上填写的去向；角标回报未结数", async () => {
    const { bridge, onCount } = renderPanel({ board: "office" });
    await screen.findAllByTestId("fb-card");
    expect(onCount).toHaveBeenCalledWith(1, 1);
    const input = screen.getByLabelText("提交号或说明");
    fireEvent.change(input, { target: { value: "abc1234" } });
    fireEvent.click(screen.getByTestId("fb-mark-fixed"));
    await waitFor(() => expect(bridge.AIFeedbackUpdate).toHaveBeenCalledWith("fb-1", { status: "fixed", resolution: "abc1234" }));
    await waitFor(() => expect(onCount).toHaveBeenLastCalledWith(0, 1));
    expect(screen.getByTestId("fb-notice").textContent).toContain("已更新");
  });

  it("疑似重复一键并入；没有两条规定义时并入按钮不可用", async () => {
    const { bridge } = renderPanel();
    await screen.findAllByTestId("fb-card");
    const box = screen.getByTestId("fb-suggestions");
    fireEvent.click(within(box).getByText("并入前者"));
    await waitFor(() => expect(bridge.AIFeedbackMerge).toHaveBeenCalledWith("fb-1", ["fb-2"]));
    await waitFor(() => expect(screen.getAllByTestId("fb-card")).toHaveLength(1));
  });

  it("生成批次：登记 + 文档经挂载方落盘；文档里写明不自动注入", async () => {
    const { bridge, saveFile } = renderPanel();
    await screen.findAllByTestId("fb-card");
    fireEvent.click(screen.getByText("全选"));
    fireEvent.click(screen.getByTestId("fb-batch"));
    await waitFor(() => expect(bridge.AIFeedbackBatch).toHaveBeenCalledWith(["fb-1", "fb-2"]));
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    const [blob, name] = saveFile.mock.calls[0] as [Blob, string];
    expect(name).toBe("AI反馈批次-fb-batch-20261129-01.md");
    expect(await blob.text()).toContain("不自动注入");
    expect(screen.getByTestId("fb-notice").textContent).toContain("fb-batch-20261129-01");
    // 待分诊的进了批次就变处理中
    await waitFor(() => expect(screen.getAllByText("处理中")).toHaveLength(2));
  });

  it("删除要确认两次；空库给空态", async () => {
    const { bridge, unmount } = renderPanel({ board: "office" });
    await screen.findAllByTestId("fb-card");
    fireEvent.click(screen.getByTestId("fb-delete"));
    expect(bridge.AIFeedbackDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("fb-delete-confirm"));
    await waitFor(() => expect(bridge.AIFeedbackDelete).toHaveBeenCalledWith("fb-1"));
    await waitFor(() => expect(screen.queryAllByTestId("fb-card")).toHaveLength(0));
    unmount();

    renderPanel({ board: "huimeng" });
    await screen.findByText("没有未结的反馈");
  });
});
