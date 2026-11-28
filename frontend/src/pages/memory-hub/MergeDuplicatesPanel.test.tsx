// MergeDuplicatesPanel.test.tsx — 办公记忆「查重合并」的行为守卫。
// 查重合并用例自 gaea/components/memoryhub/OfficeMemoryLibrary.test.tsx 迁入（意图不变）。
// mock 方式：只 mock bridge 的 app；antd message 走真实实现并挂透传 spy 供断言调用
// （其容器是跨用例常驻的模块级单例，「不该提示」一律断言调用、不断言容器文本）。
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { message } from "antd";
import { MergeDuplicatesPanel } from "./MergeDuplicatesPanel";
import type { MemoryDuplicateView } from "../../gaea/lib/types";

const { dupsMock, mergeMock } = vi.hoisted(() => ({ dupsMock: vi.fn(), mergeMock: vi.fn() }));

vi.mock("../../gaea/lib/bridge", () => ({
  app: { MemoryDuplicates: dupsMock, MemoryMerge: mergeMock },
}));

const PAIRS: MemoryDuplicateView[] = [
  { keep: "pile", keepTitle: "桩基施工要点", dup: "pile-v2", dupTitle: "桩基施工 要点（修订）", score: 0.87 },
  { keep: "hammer", keepTitle: "振动锤选型", dup: "hammer-2", dupTitle: "振动锤选型（旧）", score: 0.91, source: "vector" },
  { keep: "cost", keepTitle: "台班价口径", dup: "cost-old", dupTitle: "台班价口径说明", score: 0.724, source: "textsim" },
];

const MERGE_PILE = "把「桩基施工 要点（修订）」合并进「桩基施工要点」（标签并集、来源删除）";
const MERGE_HAMMER = "把「振动锤选型（旧）」合并进「振动锤选型」（标签并集、来源删除）";

let errorSpy: MockInstance;

describe("MergeDuplicatesPanel 查重合并", () => {
  beforeEach(() => {
    dupsMock.mockReset().mockResolvedValue(PAIRS);
    mergeMock.mockReset().mockImplementation(async (target: string) => target);
    errorSpy = vi.spyOn(message, "error");
  });
  afterEach(() => {
    errorSpy.mockRestore();
  });

  it("挂载即查重：MemoryDuplicates(0.55) → 逐对列出 保留 ⇄ 重复、相似度、来源徽标", async () => {
    const onChanged = vi.fn();
    const { container } = render(<MergeDuplicatesPanel onChanged={onChanged} />);
    expect(await screen.findByText("桩基施工要点")).toBeTruthy();
    expect(dupsMock).toHaveBeenCalledTimes(1);
    expect(dupsMock).toHaveBeenCalledWith(0.55);
    expect(screen.getByText("桩基施工 要点（修订）")).toBeTruthy();
    expect(screen.getByText("87%")).toBeTruthy();
    expect(screen.getByText("91%")).toBeTruthy();
    expect(screen.getByText("72%")).toBeTruthy();
    // 来源徽标：向量 / 词法各带一句说明；没有来源的对不出徽标
    expect(screen.getByText("向量").getAttribute("title")).toBe(
      "语义向量同义（Nebula 蒸馏向量臂 ≥0.85，词法抓不到的换说法重复）",
    );
    expect(screen.getByText("词法").getAttribute("title")).toBe("词法相似（textsim）");
    expect(screen.getByText("3 对疑似重复")).toBeTruthy();
    expect(screen.getByRole("button", { name: /全部合并（3 对）/ })).toBeTruthy();
    expect(screen.getByText("查重合并：疑似重复记忆")).toBeTruthy();
    expect(within(container).queryByRole("alert")).toBeNull();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("单对合并：一键调 MemoryMerge(保留项, [重复项]) → 该对移除、提示、onChanged（同旧弹窗，无二次确认）", async () => {
    dupsMock.mockResolvedValue([PAIRS[0]]);
    const onChanged = vi.fn();
    render(<MergeDuplicatesPanel onChanged={onChanged} />);
    fireEvent.click(await screen.findByTitle(MERGE_PILE));
    await waitFor(() => expect(mergeMock).toHaveBeenCalledWith("pile", ["pile-v2"]));
    // 合并完列表为空：提示出现在横幅与空态正文两处
    expect((await screen.findAllByText(/已合并「pile-v2」→「pile」/)).length).toBeGreaterThan(0);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(screen.queryByTitle(MERGE_PILE)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    // 没有可合并的了：全部合并钮与计数收起；有结果消息时不再显示「没有发现重复」
    expect(screen.queryByRole("button", { name: /全部合并/ })).toBeNull();
    expect(screen.queryByText("没有发现重复")).toBeNull();
  });

  it("单对合并失败：不静默——message.error 给出原因，该对保留，onChanged 不触发", async () => {
    dupsMock.mockResolvedValue([PAIRS[0]]);
    mergeMock.mockRejectedValueOnce(new Error("target missing"));
    const onChanged = vi.fn();
    render(<MergeDuplicatesPanel onChanged={onChanged} />);
    fireEvent.click(await screen.findByTitle(MERGE_PILE));
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith("合并失败：target missing"));
    expect(screen.getByText("桩基施工 要点（修订）")).toBeTruthy();
    expect(screen.queryByText(/已合并/)).toBeNull();
    expect(onChanged).not.toHaveBeenCalled();
    // busy 复位：可以再点
    expect((screen.getByTitle(MERGE_PILE) as HTMLButtonElement).disabled).toBe(false);
  });

  it("单对合并期间 busy：该行显示「合并中…」，全部合并钮与各行的合并钮禁用", async () => {
    let finish: () => void = () => {};
    mergeMock.mockImplementation(() => new Promise<string>((resolve) => { finish = () => resolve("pile"); }));
    render(<MergeDuplicatesPanel />);
    const btn = (await screen.findByTitle(MERGE_PILE)) as HTMLButtonElement;
    fireEvent.click(btn);
    expect(mergeMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /合并中…/ })).toBeTruthy();
    expect(btn.disabled).toBe(true);
    expect((screen.getByTitle(MERGE_HAMMER) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /全部合并（3 对）/ }) as HTMLButtonElement).disabled).toBe(true);
    finish();
    await waitFor(() => expect(screen.queryByRole("button", { name: /合并中…/ })).toBeNull());
    // 这一合并完：剩 2 对
    expect(screen.getByText("2 对疑似重复")).toBeTruthy();
    expect((screen.getByTitle(MERGE_HAMMER) as HTMLButtonElement).disabled).toBe(false);
  });

  it("全部合并：逐对串行调 MemoryMerge，全部成功后清空并报「已合并 N 对」", async () => {
    const onChanged = vi.fn();
    render(<MergeDuplicatesPanel onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole("button", { name: /全部合并（3 对）/ }));
    expect((await screen.findAllByText(/已合并 3 对重复记忆/)).length).toBeGreaterThan(0);
    expect(mergeMock).toHaveBeenCalledTimes(3);
    expect(mergeMock).toHaveBeenNthCalledWith(1, "pile", ["pile-v2"]);
    expect(mergeMock).toHaveBeenNthCalledWith(2, "hammer", ["hammer-2"]);
    expect(mergeMock).toHaveBeenNthCalledWith(3, "cost", ["cost-old"]);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /全部合并/ })).toBeNull();
  });

  it("全部合并部分失败：失败对留在列表里可重试，如实分报「已合并 N 对，M 对失败」", async () => {
    mergeMock.mockImplementation(async (target: string) => {
      if (target === "hammer") throw new Error("db busy");
      return target;
    });
    const onChanged = vi.fn();
    render(<MergeDuplicatesPanel onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole("button", { name: /全部合并（3 对）/ }));
    expect((await screen.findAllByText(/已合并 2 对，1 对失败，请重试/)).length).toBeGreaterThan(0);
    expect(mergeMock).toHaveBeenCalledTimes(3);
    expect(screen.getByText("振动锤选型")).toBeTruthy();
    expect(screen.queryByText("桩基施工要点")).toBeNull();
    expect(screen.getByText("1 对疑似重复")).toBeTruthy();
    expect(screen.getByRole("button", { name: /全部合并（1 对）/ })).toBeTruthy();
    // 有合并成功的对，仍通知挂载方刷新
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("全部合并全部失败：列表原样保留、报「已合并 0 对，N 对失败」；期间钮显示「合并中…」", async () => {
    // 第一对挂在途（看 busy 态），其余各对立即失败
    let failFirst: (e: Error) => void = () => {};
    let calls = 0;
    mergeMock.mockImplementation(() => {
      calls += 1;
      if (calls === 1) return new Promise<string>((_resolve, reject) => { failFirst = reject; });
      return Promise.reject(new Error("db busy"));
    });
    const onChanged = vi.fn();
    render(<MergeDuplicatesPanel onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole("button", { name: /全部合并（3 对）/ }));
    const busy = await screen.findByRole("button", { name: /合并中…/ });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTitle(MERGE_PILE) as HTMLButtonElement).disabled).toBe(true);
    failFirst(new Error("db busy"));
    expect((await screen.findAllByText(/已合并 0 对，3 对失败，请重试/)).length).toBeGreaterThan(0);
    expect(mergeMock).toHaveBeenCalledTimes(3);
    expect(screen.getByText("3 对疑似重复")).toBeTruthy();
    expect(screen.getByText("桩基施工要点")).toBeTruthy();
    // 逐对失败由批量结果消息分报（旧库口径），不走 message.error
    expect(errorSpy).not.toHaveBeenCalled();
    // 同旧库：逐对跑完一律刷新
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("空态：没有重复 →「没有发现重复」（不是错误，也没有合并钮）", async () => {
    dupsMock.mockResolvedValue([]);
    const { container } = render(<MergeDuplicatesPanel />);
    expect(await screen.findByText("没有发现重复")).toBeTruthy();
    expect(within(container).queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: /全部合并/ })).toBeNull();
  });

  it("空态：Go 侧 nil 切片序列化成 null → 同样按「没有发现重复」处理", async () => {
    dupsMock.mockResolvedValue(null);
    render(<MergeDuplicatesPanel />);
    expect(await screen.findByText("没有发现重复")).toBeTruthy();
  });

  it("读取失败：与空态区分——显示原因 + 重试，不出「没有发现重复」；重试成功后出列表", async () => {
    dupsMock.mockRejectedValueOnce(new Error("embedding service down")).mockResolvedValueOnce([PAIRS[0]]);
    const { container } = render(<MergeDuplicatesPanel />);
    const alert = await within(container).findByRole("alert");
    expect(alert.textContent).toContain("查重失败：embedding service down");
    expect(screen.queryByText("没有发现重复")).toBeNull();
    fireEvent.click(within(alert).getByRole("button", { name: /重试/ }));
    expect(await screen.findByText("桩基施工要点")).toBeTruthy();
    expect(dupsMock).toHaveBeenCalledTimes(2);
    expect(dupsMock).toHaveBeenLastCalledWith(0.55);
    expect(within(container).queryByRole("alert")).toBeNull();
  });

  it("compact：不出分区标题、列表不设内滚高度；缺省档保留弹窗时期的 46vh 内滚", async () => {
    const full = render(<MergeDuplicatesPanel />);
    expect(await screen.findByText("查重合并：疑似重复记忆")).toBeTruthy();
    expect((full.container.querySelector(".space-y-1\\.5") as HTMLElement).className).toContain("max-h-[46vh]");
    full.unmount();

    const compact = render(<MergeDuplicatesPanel compact />);
    expect(await compact.findByText("桩基施工要点")).toBeTruthy();
    expect(screen.queryByText("查重合并：疑似重复记忆")).toBeNull();
    expect((compact.container.querySelector(".space-y-1\\.5") as HTMLElement).className).not.toContain("max-h-[46vh]");
  });
});
