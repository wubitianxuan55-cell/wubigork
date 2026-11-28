// OfficeArchivePanel.test.tsx — 办公记忆库「归档」页的行为守卫。
// 归档 tab 相关用例自 gaea/components/memoryhub/OfficeMemoryLibrary.test.tsx 迁入（意图不变）。
// mock 方式沿用原测试的 bridge 替身做法，但改成显式替身（原测试走 dev mock 桩）：只 mock
// bridge 的 app，EmptyState / antd Modal.confirm / antd message 走真实实现——这样才断言得到
// 调用参数与失败态。antd message 另挂透传 spy：其容器是跨用例常驻的模块级单例，上一条
// toast 的 DOM 不会同步清掉，「不该提示」一律断言调用、不断言容器文本。
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { message } from "antd";
import { OfficeArchivePanel } from "./OfficeArchivePanel";
import type { MemoryArchivedPage, MemoryArchivedView } from "../../gaea/lib/types";

const { listMock, cleanupMock, unarchiveMock, unarchiveBatchMock, setRetentionMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  cleanupMock: vi.fn(),
  unarchiveMock: vi.fn(),
  unarchiveBatchMock: vi.fn(),
  setRetentionMock: vi.fn(),
}));

vi.mock("../../gaea/lib/bridge", () => ({
  app: {
    MemoryArchivedList: listMock,
    MemoryCleanupArchived: cleanupMock,
    MemoryUnarchive: unarchiveMock,
    MemoryUnarchiveBatch: unarchiveBatchMock,
    MemorySetRetentionDays: setRetentionMock,
  },
}));

const ARCHIVED: MemoryArchivedView[] = [
  {
    name: "pile-v2",
    title: "桩基施工 要点（修订）",
    description: "振动锤选型需匹配地质条件（旧版重复归档）",
    type: "reference",
    kind: "semantic",
    archivedAt: "2026-11-25T08:00:00+08:00",
  },
  {
    name: "cost-2025",
    title: "2025 年机械台班价（已过期）",
    description: "过期的价格快照，保留期内待清理",
    type: "project",
    kind: "episodic",
    archivedAt: "2026-10-19T08:00:00+08:00",
  },
];

function page(items: MemoryArchivedView[], total = items.length, retentionDays = 90): MemoryArchivedPage {
  return { items, total, limit: 50, offset: 0, retentionDays };
}

/** n 条占位归档：名字 a-<序号>、标题「归档 <序号>」，序号从 from 起。 */
function archived(n: number, from = 0): MemoryArchivedView[] {
  return Array.from({ length: n }, (_, i) => ({
    name: `a-${from + i}`,
    title: `归档 ${from + i}`,
    description: "",
    type: "project",
    kind: "semantic",
    archivedAt: "",
  }));
}

/** 打开「清理超期归档」确认框，返回最新的那个 dialog（上一例关掉的确认框在 jsdom 里可能还留在 DOM）。 */
async function openCleanupConfirm(): Promise<HTMLElement> {
  const before = screen.queryAllByRole("dialog").length;
  fireEvent.click(screen.getByRole("button", { name: /清理超期归档/ }));
  return waitFor(() => {
    const dialogs = screen.queryAllByRole("dialog");
    expect(dialogs.length).toBeGreaterThan(before);
    return dialogs[dialogs.length - 1];
  });
}

let successSpy: MockInstance;
let errorSpy: MockInstance;

describe("OfficeArchivePanel 归档", () => {
  beforeEach(() => {
    listMock.mockReset().mockResolvedValue(page(ARCHIVED));
    cleanupMock.mockReset().mockResolvedValue(0);
    unarchiveMock.mockReset().mockResolvedValue(undefined);
    unarchiveBatchMock.mockReset().mockImplementation(async (names: string[]) => names.length);
    setRetentionMock.mockReset().mockResolvedValue(undefined);
    successSpy = vi.spyOn(message, "success");
    errorSpy = vi.spyOn(message, "error");
  });
  afterEach(() => {
    successSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("挂载即读第一页：列出归档条目 +「归档保留 N 天」（天数取自后端响应）", async () => {
    listMock.mockResolvedValue(page(ARCHIVED, 2, 45));
    const onChanged = vi.fn();
    const { container } = render(<OfficeArchivePanel onChanged={onChanged} />);
    expect(await screen.findByText("桩基施工 要点（修订）")).toBeTruthy();
    expect(screen.getByText("2025 年机械台班价（已过期）")).toBeTruthy();
    expect(screen.getByText(/归档保留 45 天，超期可清理/)).toBeTruthy();
    expect(screen.getByText(/全选（2）/)).toBeTruthy();
    expect(listMock).toHaveBeenCalledTimes(1);
    expect(listMock).toHaveBeenCalledWith(50, 0);
    // 纯读取不惊动挂载方
    expect(onChanged).not.toHaveBeenCalled();
    expect(within(container).queryByRole("alert")).toBeNull();
  });

  it("恢复单条：MemoryUnarchive(名字) → 提示已恢复 → 回到第一页重载 → onChanged", async () => {
    const onChanged = vi.fn();
    render(<OfficeArchivePanel onChanged={onChanged} />);
    fireEvent.click(await screen.findByTitle("把「桩基施工 要点（修订）」恢复回活跃记忆"));
    await waitFor(() => expect(unarchiveMock).toHaveBeenCalledWith("pile-v2"));
    expect(await screen.findByText(/已恢复「pile-v2」回活跃记忆/)).toBeTruthy();
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    // 恢复后回到第一页重载（不是追加）
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
    expect(listMock).toHaveBeenLastCalledWith(50, 0);
  });

  it("单条恢复期间 busy：该行显示「恢复中…」且恢复钮禁用；结束后恢复", async () => {
    let finish: () => void = () => {};
    unarchiveMock.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(<OfficeArchivePanel />);
    fireEvent.click(await screen.findByTitle("把「桩基施工 要点（修订）」恢复回活跃记忆"));
    expect(unarchiveMock).toHaveBeenCalledTimes(1);
    const active = () => screen.getByTitle("把「桩基施工 要点（修订）」恢复回活跃记忆") as HTMLButtonElement;
    expect(active().disabled).toBe(true);
    expect(screen.getByRole("button", { name: /恢复中…/ })).toBeTruthy();
    expect(successSpy).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(screen.queryByRole("button", { name: /恢复中…/ })).toBeNull());
    expect(active().disabled).toBe(false);
  });

  it("批量恢复期间 busy：批量钮显示「恢复中…」，每一行的恢复钮与批量钮都禁用", async () => {
    let finish: (n: number) => void = () => {};
    unarchiveBatchMock.mockImplementation(() => new Promise<number>((resolve) => { finish = resolve; }));
    render(<OfficeArchivePanel />);
    await screen.findByText("桩基施工 要点（修订）");
    fireEvent.click(screen.getByRole("checkbox", { name: /选择归档 桩基施工 要点（修订）/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /选择归档 2025 年机械台班价（已过期）/ }));
    fireEvent.click(screen.getByRole("button", { name: /恢复选中（2）/ }));
    expect(unarchiveBatchMock).toHaveBeenCalledWith(["pile-v2", "cost-2025"]);
    expect(screen.getAllByRole("button", { name: /恢复中…/ }).length).toBe(1);
    expect((screen.getByRole("button", { name: /恢复中…/ }) as HTMLButtonElement).disabled).toBe(true);
    // 行上的恢复钮文字不变，但同样禁用
    for (const title of [
      "把「桩基施工 要点（修订）」恢复回活跃记忆",
      "把「2025 年机械台班价（已过期）」恢复回活跃记忆",
    ]) {
      const btn = screen.getByTitle(title) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
      expect(btn.textContent).toBe("恢复");
    }
    finish(2);
    await waitFor(() => expect(screen.queryByRole("button", { name: /恢复中…/ })).toBeNull());
  });

  it("恢复失败：不报成功，message.error 给出原因，条目保留，onChanged 不触发", async () => {
    unarchiveMock.mockRejectedValueOnce(new Error("store locked"));
    const onChanged = vi.fn();
    render(<OfficeArchivePanel onChanged={onChanged} />);
    fireEvent.click(await screen.findByTitle("把「桩基施工 要点（修订）」恢复回活跃记忆"));
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith("恢复失败：store locked"));
    expect(successSpy).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByText("桩基施工 要点（修订）")).toBeTruthy();
    // busy 复位：可以再点
    await waitFor(() =>
      expect((screen.getByTitle("把「桩基施工 要点（修订）」恢复回活跃记忆") as HTMLButtonElement).disabled).toBe(false),
    );
  });

  it("批量恢复：多选 → 恢复选中（N）→ MemoryUnarchiveBatch(名单) → 提示 → 清空选择 → onChanged", async () => {
    const onChanged = vi.fn();
    render(<OfficeArchivePanel onChanged={onChanged} />);
    await screen.findByText("桩基施工 要点（修订）");
    // 没选时批量钮禁用
    expect((screen.getByRole("button", { name: /恢复选中（0）/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /选择归档 桩基施工 要点（修订）/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /选择归档 2025 年机械台班价（已过期）/ }));
    // 全选框同步为选中态
    expect((screen.getByRole("checkbox", { name: "全选归档" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /恢复选中（2）/ }));
    await waitFor(() => expect(unarchiveBatchMock).toHaveBeenCalledWith(["pile-v2", "cost-2025"]));
    // 提示文案按调用断言：上一例同名 toast 的 DOM 在 jsdom 里还留着
    await waitFor(() => expect(successSpy).toHaveBeenCalledWith("已批量恢复 2 条归档记忆"));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    // 成功后清空选择
    await waitFor(() => expect((screen.getByRole("button", { name: /恢复选中（0）/ }) as HTMLButtonElement).disabled).toBe(true));
    expect((screen.getByRole("checkbox", { name: "全选归档" }) as HTMLInputElement).checked).toBe(false);
  });

  it("清理超期归档：两步确认——确认框出现时尚未调用清理，确认后才调 MemoryCleanupArchived 并提示", async () => {
    cleanupMock.mockResolvedValue(3);
    const onChanged = vi.fn();
    render(<OfficeArchivePanel onChanged={onChanged} />);
    await screen.findByText(/归档保留 90 天/);
    const dialog = await openCleanupConfirm();
    // 确认框写明天数与不可撤销（标题在 ant-modal-title 与 confirm-title 各渲染一次）
    expect(within(dialog).getAllByText("清理 90 天前归档？").length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText(/此操作不可撤销/).length).toBeGreaterThan(0);
    expect(cleanupMock).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: /清\s*理/ }));
    await waitFor(() => expect(cleanupMock).toHaveBeenCalledTimes(1));
    expect(successSpy).toHaveBeenCalledWith("已清理 3 条超期归档");
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    // 清理后回到第一页重载
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
    expect(listMock).toHaveBeenLastCalledWith(50, 0);
  });

  it("清理：确认框点「取消」→ 不调用清理、不提示", async () => {
    render(<OfficeArchivePanel />);
    await screen.findByText(/归档保留 90 天/);
    const dialog = await openCleanupConfirm();
    fireEvent.click(within(dialog).getByRole("button", { name: /取\s*消/ }));
    await act(async () => {});
    expect(cleanupMock).not.toHaveBeenCalled();
    expect(successSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("清理失败：message.error 给出原因，不报「已清理」，onChanged 不触发", async () => {
    cleanupMock.mockRejectedValueOnce(new Error("disk full"));
    const onChanged = vi.fn();
    render(<OfficeArchivePanel onChanged={onChanged} />);
    await screen.findByText(/归档保留 90 天/);
    const dialog = await openCleanupConfirm();
    fireEvent.click(within(dialog).getByRole("button", { name: /清\s*理/ }));
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith("清理失败：disk full"));
    expect(successSpy).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("保留期编辑：修改 → 保存 → MemorySetRetentionDays(天数) → 提示 + 文案更新 + onChanged", async () => {
    const onChanged = vi.fn();
    render(<OfficeArchivePanel onChanged={onChanged} />);
    await screen.findByText(/归档保留 90 天/);
    fireEvent.click(screen.getByRole("button", { name: /修改保留期/ }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /归档保留期天数/ }), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: /^保存$/ }));
    await waitFor(() => expect(setRetentionMock).toHaveBeenCalledWith(30));
    expect(successSpy).toHaveBeenCalledWith("归档保留期已设为 30 天");
    expect(await screen.findByText(/归档保留 30 天，超期可清理/)).toBeTruthy();
    expect(onChanged).toHaveBeenCalledTimes(1);
    // 保存后退出编辑态
    expect(screen.queryByRole("spinbutton", { name: /归档保留期天数/ })).toBeNull();
  });

  it("保留期输入钳制 1–730；「取消」退出编辑且不调绑定", async () => {
    const { container } = render(<OfficeArchivePanel />);
    await screen.findByText(/归档保留 90 天/);
    fireEvent.click(screen.getByRole("button", { name: /修改保留期/ }));
    const input = () => screen.getByRole("spinbutton", { name: /归档保留期天数/ }) as HTMLInputElement;
    // 进入编辑时预填当前值
    expect(input().value).toBe("90");
    fireEvent.change(input(), { target: { value: "5000" } });
    expect(input().value).toBe("730");
    fireEvent.change(input(), { target: { value: "0" } });
    expect(input().value).toBe("1");
    fireEvent.change(input(), { target: { value: "" } });
    expect(input().value).toBe("1");
    fireEvent.change(input(), { target: { value: "45" } });
    expect(input().value).toBe("45");
    // 限定在本面板内找：上一例的确认框（也有「取消」）在 jsdom 里可能还留在 body
    fireEvent.click(within(container).getByRole("button", { name: /^取\s*消$/ }));
    expect(screen.queryByRole("spinbutton", { name: /归档保留期天数/ })).toBeNull();
    expect(setRetentionMock).not.toHaveBeenCalled();
  });

  it("保留期保存期间显示「保存中…」且钮禁用；失败时留在编辑态并提示原因", async () => {
    let fail: (e: Error) => void = () => {};
    setRetentionMock.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
    render(<OfficeArchivePanel />);
    await screen.findByText(/归档保留 90 天/);
    fireEvent.click(screen.getByRole("button", { name: /修改保留期/ }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /归档保留期天数/ }), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: /^保存$/ }));
    const saving = await screen.findByRole("button", { name: /保存中…/ });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    fail(new Error("config readonly"));
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith("保存失败：config readonly"));
    expect(successSpy).not.toHaveBeenCalled();
    // 失败：编辑态保留，文案仍是旧天数（没被误记为已保存）
    expect((screen.getByRole("spinbutton", { name: /归档保留期天数/ }) as HTMLInputElement).value).toBe("30");
    expect((screen.getByRole("button", { name: /^保存$/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText(/归档保留 90 天，超期可清理/)).toBeTruthy();
  });

  it("分页：没取完时出「加载更多（已取/总数）」，点击以 (50, 50) 续取并追加", async () => {
    listMock.mockImplementation(async (_limit: number, offset: number) =>
      offset === 0 ? page(archived(50), 120) : page(archived(20, 50), 120),
    );
    render(<OfficeArchivePanel />);
    const more = await screen.findByRole("button", { name: "加载更多（50/120）" });
    fireEvent.click(more);
    expect(await screen.findByText("归档 50")).toBeTruthy();
    // 追加而非替换：首页条目仍在
    expect(screen.getByText("归档 0")).toBeTruthy();
    expect(screen.getByText("归档 49")).toBeTruthy();
    expect(screen.getByText(/全选（70）/)).toBeTruthy();
    expect(listMock).toHaveBeenCalledTimes(2);
    expect(listMock).toHaveBeenLastCalledWith(50, 50);
    // 70 < 120：还没取完，续取钮按「已取/总数」更新
    expect(screen.getByRole("button", { name: "加载更多（70/120）" })).toBeTruthy();
  });

  it("续取失败：已读到的条目保留并提示可重试；重试原样重发续取请求", async () => {
    listMock
      .mockResolvedValueOnce(page(archived(50), 120))
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(page(archived(20, 50), 120));
    const { container } = render(<OfficeArchivePanel />);
    fireEvent.click(await screen.findByRole("button", { name: "加载更多（50/120）" }));
    const alert = await within(container).findByRole("alert");
    expect(alert.textContent).toContain("读取归档失败：network down");
    expect(screen.getByText("归档 0")).toBeTruthy();
    fireEvent.click(within(alert).getByRole("button", { name: /重试/ }));
    expect(await screen.findByText("归档 50")).toBeTruthy();
    // 重发的仍是 (50, 50) 续取，不是首页重载
    expect(listMock).toHaveBeenCalledTimes(3);
    expect(listMock).toHaveBeenLastCalledWith(50, 50);
    expect(within(container).queryByRole("alert")).toBeNull();
  });

  it("首页读取失败：不伪装成「暂无归档」——显示原因 + 重试，重试成功后出列表", async () => {
    listMock.mockRejectedValueOnce(new Error("归档列表: database is locked"));
    const onChanged = vi.fn();
    const { container } = render(<OfficeArchivePanel onChanged={onChanged} />);
    const alert = await within(container).findByRole("alert");
    expect(alert.textContent).toContain("读取归档失败：归档列表: database is locked");
    expect(screen.queryByText(/暂无归档/)).toBeNull();
    // 天数未知：不拿默认 90 天的保留期横幅冒充
    expect(screen.queryByText(/归档保留 90 天/)).toBeNull();
    expect(onChanged).not.toHaveBeenCalled();
    fireEvent.click(within(alert).getByRole("button", { name: /重试/ }));
    expect(await screen.findByText("桩基施工 要点（修订）")).toBeTruthy();
    expect(screen.getByText(/归档保留 90 天，超期可清理/)).toBeTruthy();
    expect(listMock).toHaveBeenCalledTimes(2);
    expect(within(container).queryByRole("alert")).toBeNull();
  });

  it("空页：后端返回 0 条 →「暂无归档」提示，不算错误", async () => {
    listMock.mockResolvedValue(page([], 0));
    const { container } = render(<OfficeArchivePanel />);
    expect(await screen.findByText(/暂无归档 — 办公 agent 用 forget\/删除操作归档的事实会出现在这里/)).toBeTruthy();
    expect(within(container).queryByRole("alert")).toBeNull();
    expect(screen.getByText(/归档保留 90 天，超期可清理/)).toBeTruthy();
  });

  it("迟到的旧响应不覆盖新结果：续取未回时发生重载，旧页丢弃", async () => {
    let resolveMore: (p: MemoryArchivedPage) => void = () => {};
    let resolveReload: (p: MemoryArchivedPage) => void = () => {};
    listMock
      .mockResolvedValueOnce(page(archived(50), 120))
      .mockImplementationOnce(() => new Promise<MemoryArchivedPage>((resolve) => { resolveMore = resolve; }))
      .mockImplementationOnce(() => new Promise<MemoryArchivedPage>((resolve) => { resolveReload = resolve; }));
    render(<OfficeArchivePanel />);
    fireEvent.click(await screen.findByRole("button", { name: "加载更多（50/120）" }));
    // 续取在途时恢复一条 → 触发首页重载
    fireEvent.click(screen.getByTitle("把「归档 0」恢复回活跃记忆"));
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(3));
    // 旧的续取响应后到：丢弃
    await act(async () => { resolveMore(page(archived(20, 50), 120)); });
    expect(screen.queryByText("归档 50")).toBeNull();
    // 新的重载响应生效：归档 0 已恢复，不在列表里
    await act(async () => { resolveReload(page(archived(49, 1), 49)); });
    expect(await screen.findByText("归档 1")).toBeTruthy();
    expect(screen.queryByText("归档 0")).toBeNull();
    expect(screen.queryByText("归档 50")).toBeNull();
  });
});
