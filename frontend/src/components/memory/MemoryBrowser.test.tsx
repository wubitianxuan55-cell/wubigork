// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Modal } from "antd";
import { describe, expect, it, vi } from "vitest";
import { MemoryBrowser } from "./MemoryBrowser";
import type { MemEntry, MemFilter, MemPage } from "./types";

const office = (over: Partial<MemEntry> = {}): MemEntry => ({
  source: "office", id: "qufei-koujing", title: "取费口径", summary: "二类工程按 2020 定额",
  body: "取费按 2020 版定额，二次搬运费单独列项。", type: "project", kind: "semantic",
  board: "office", workspace: "/ws/a", workspaceName: "2630合并沧州", workspaceCurrent: true,
  mode: "cost", modeLabel: "造价", space: "work", status: "active", sourceSession: "session-1",
  ...over,
});

const profile = (over: Partial<MemEntry> = {}): MemEntry => ({
  source: "profile", id: "user-role", title: "用户是造价工程师", summary: "做市政造价",
  board: "main", space: "shared", status: "active", ...over,
});

const page = (entries: MemEntry[], total = entries.length): MemPage => ({
  entries, total, limit: 200, offset: 0, truncated: total > entries.length,
});

function loader(entries: MemEntry[], total?: number) {
  return vi.fn(async (f: MemFilter): Promise<MemPage> => {
    let rows = entries;
    if (f.sources) rows = rows.filter((e) => f.sources?.includes(e.source));
    if (f.ids) rows = rows.filter((e) => f.ids?.includes(e.id));
    if (f.status) rows = rows.filter((e) => e.status === f.status);
    if (f.query) rows = rows.filter((e) => `${e.title}${e.summary}${e.body ?? ""}`.includes(f.query ?? ""));
    return page(rows, total ?? rows.length);
  });
}

const row = (name: string) => screen.getByRole("option", { name: new RegExp(name) });

describe("MemoryBrowser", () => {
  it("按固定范围取数，选中一条后详情给出归属、正文与来源", async () => {
    const load = loader([office(), office({ id: "other", title: "别的规矩", mode: undefined, modeLabel: "通用", sourceSession: undefined })]);
    render(<MemoryBrowser load={load} base={{ sources: ["office"], space: "work" }} />);
    await screen.findByText("取费口径");
    expect(load).toHaveBeenCalledWith(expect.objectContaining({ sources: ["office"], space: "work", limit: 200 }));

    expect(screen.queryByText("办公记忆")).toBeNull(); // 单来源列表不带来源徽章
    fireEvent.click(row("取费口径"));
    expect(screen.getByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
    expect(screen.getByText(/取费按 2020 版定额/)).toBeTruthy();
    expect(screen.getAllByText("2630合并沧州 · 当前").length).toBeGreaterThanOrEqual(1); // 列表行与详情各一枚
    expect(screen.getAllByText("造价").length).toBeGreaterThanOrEqual(2); // 徽章与模式行
    expect(screen.getByText(/session-1/)).toBeTruthy();
  });

  it("搜索词防抖后带着 query 重取，清空立即撤回条件", async () => {
    const load = loader([office(), profile()]);
    render(<MemoryBrowser load={load} base={{ sources: ["office", "profile"] }} filters={{ query: true }} />);
    await screen.findByText("取费口径");
    const input = screen.getByLabelText("搜索标题、摘要、正文");
    fireEvent.change(input, { target: { value: "市政" } });
    await waitFor(() => expect(load).toHaveBeenCalledWith(expect.objectContaining({ query: "市政" })));
    expect(await screen.findByText("用户是造价工程师")).toBeTruthy();
    expect(screen.queryByText("取费口径")).toBeNull();
    fireEvent.click(screen.getByLabelText("清空搜索词"));
    await screen.findByText("取费口径");
    expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ sources: ["office", "profile"], limit: 200 }));
  });

  it("四态分明：加载、失败带重试、筛选后无命中、本来就空", async () => {
    // 加载中
    const never = vi.fn(() => new Promise<MemPage>(() => undefined));
    const first = render(<MemoryBrowser load={never} />);
    expect(screen.getByText("正在读取记忆…")).toBeTruthy();
    first.unmount();

    // 失败：原文 + 重试，不伪装成空
    const flaky = vi.fn()
      .mockRejectedValueOnce(new Error("办公记忆库不可用"))
      .mockResolvedValue(page([office()]));
    const second = render(<MemoryBrowser load={flaky} />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("读取失败")).toBeTruthy();
    expect(screen.getByText("办公记忆库不可用")).toBeTruthy();
    expect(screen.queryByText("这里还没有记忆")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByText("取费口径")).toBeTruthy();
    second.unmount();

    // 空库 vs 筛选后无命中是两句不同的话
    const empty = loader([]);
    render(<MemoryBrowser load={empty} />);
    expect(await screen.findByText("这里还没有记忆")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("状态"), { target: { value: "pinned" } });
    expect(await screen.findByText("没有符合条件的记忆")).toBeTruthy();
  });

  it("操作按来源声明：能写的条目给动作，执行后通知刷新；危险动作先确认", async () => {
    const pin = vi.fn(async (_entry: MemEntry) => undefined);
    const del = vi.fn(async (_entry: MemEntry) => undefined);
    const load = loader([office(), profile()]);
    const onChanged = vi.fn();
    render(
      <MemoryBrowser
        load={load}
        base={{ sources: ["office", "profile"] }}
        onChanged={onChanged}
        actions={(e) => (e.source === "office"
          ? [
            { id: "pin", label: "固化", run: pin },
            { id: "del", label: "删除", danger: true, confirm: "确定删除这条记忆？", run: del },
          ]
          : [])}
      />,
    );
    await screen.findByText("取费口径");
    fireEvent.click(row("取费口径"));
    fireEvent.click(screen.getByRole("button", { name: "固化" }));
    await waitFor(() => expect(pin).toHaveBeenCalledTimes(1));
    expect(pin.mock.calls[0][0]).toMatchObject({ source: "office", id: "qufei-koujing" });
    expect(onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(load.mock.calls.length).toBeGreaterThanOrEqual(2)); // 成功后重取

    const confirm = vi.spyOn(Modal, "confirm").mockImplementation((cfg) => {
      cfg.onOk?.(() => undefined);
      return { destroy: () => undefined, update: () => undefined };
    });
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0].content).toBe("确定删除这条记忆？");
    await waitFor(() => expect(del).toHaveBeenCalledTimes(1));
    confirm.mockRestore();
  });

  it("操作失败把原因摆出来，不吞", async () => {
    const load = loader([office()]);
    render(
      <MemoryBrowser
        load={load}
        actions={() => [{ id: "pin", label: "固化", run: async () => { throw new Error("引擎未就绪"); } }]}
      />,
    );
    await screen.findByText("取费口径");
    fireEvent.click(row("取费口径"));
    fireEvent.click(screen.getByRole("button", { name: "固化" }));
    expect(await screen.findByText("操作失败：引擎未就绪")).toBeTruthy();
  });

  it("没有声明操作的来源显示只读说明，而不是一排灰按钮", async () => {
    const load = loader([profile()]);
    render(
      <MemoryBrowser
        load={load}
        actions={() => []}
        readonlyNote={(e) => (e.source === "profile" ? "只读：画像的修改在办公板块。" : null)}
      />,
    );
    await screen.findByText("用户是造价工程师");
    fireEvent.click(row("用户是造价工程师"));
    expect(screen.getByText("只读：画像的修改在办公板块。")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "操作" })).toBeNull();
  });

  it("editor 动作打开挂载方的行内编辑器，关闭后回到详情", async () => {
    const load = loader([office()]);
    render(
      <MemoryBrowser
        load={load}
        actions={() => [{ id: "edit", label: "编辑", editor: true }]}
        renderEditor={(entry, close) => (
          <div>
            <p>{`编辑中：${entry.title}`}</p>
            <button type="button" onClick={close}>完成</button>
          </div>
        )}
      />,
    );
    await screen.findByText("取费口径");
    fireEvent.click(row("取费口径"));
    fireEvent.click(screen.getByRole("button", { name: "编辑" }));
    expect(screen.getByText("编辑中：取费口径")).toBeTruthy();
    expect(screen.queryByText(/取费按 2020 版定额/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "完成" }));
    expect(screen.getByText(/取费按 2020 版定额/)).toBeTruthy();
  });

  it("从外部点名打开：按来源与 id 取一条并选中，处理完通知挂载方", async () => {
    const load = loader([office(), profile()]);
    const onPendingOpened = vi.fn();
    render(
      <MemoryBrowser
        load={load}
        base={{ sources: ["office"], space: "work" }}
        pendingOpen={{ source: "profile", id: "user-role" }}
        onPendingOpened={onPendingOpened}
      />,
    );
    expect(await screen.findByRole("heading", { level: 3, name: "用户是造价工程师" })).toBeTruthy();
    expect(load).toHaveBeenCalledWith({ sources: ["profile"], ids: ["user-role"], limit: 1 });
    expect(onPendingOpened).toHaveBeenCalled();
  });

  it("堆叠布局：先列表，选中后看详情，返回回到列表", async () => {
    const load = loader([office()]);
    render(<MemoryBrowser load={load} layout="stacked" />);
    await screen.findByText("取费口径");
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    fireEvent.click(row("取费口径"));
    expect(screen.getByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));
    expect(within(screen.getByRole("listbox")).getByRole("option", { name: /取费口径/ })).toBeTruthy();
  });

  it("服务端还有更多时给「再显示」，点击后放大 limit 重取", async () => {
    const load = loader([office()], 450);
    render(<MemoryBrowser load={load} />);
    await screen.findByText("取费口径");
    expect(screen.getByText("显示 1 / 450 条")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "再显示 449 条" }));
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 400 })));
  });

  it("locale 切到英文时标签跟着换", async () => {
    const load = loader([office()]);
    render(<MemoryBrowser load={load} locale="en" />);
    await screen.findByText("取费口径");
    expect(screen.getByText("Showing 1 of 1")).toBeTruthy();
    expect(within(screen.getByLabelText("Status")).getByText("All statuses")).toBeTruthy();
  });

  it("列表里方向键在行间移动焦点", async () => {
    const load = loader([office(), office({ id: "second", title: "第二条" }), office({ id: "third", title: "第三条" })]);
    render(<MemoryBrowser load={load} />);
    await screen.findByText("取费口径");
    const first = row("取费口径");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(row("第二条"));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "End" });
    expect(document.activeElement).toBe(row("第三条"));
  });
});
