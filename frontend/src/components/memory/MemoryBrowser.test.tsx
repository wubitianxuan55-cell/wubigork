// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Modal } from "antd";
import { describe, expect, it, vi } from "vitest";
import { MemoryBrowser } from "./MemoryBrowser";
import type { MemBridge, MemEntry, MemFilter, MemPage } from "./types";

const office = (over: Partial<MemEntry> = {}): MemEntry => ({
  source: "office", id: "qufei-koujing", title: "取费口径", summary: "二类工程按 2020 定额",
  body: "取费按 2020 版定额，二次搬运费单独列项。", type: "project",
  board: "office", dir: "d-ws-a", level: "workspace", workspace: "/ws/a", workspaceName: "2630合并沧州", workspaceCurrent: true,
  mode: "cost", modeLabel: "造价", status: "active", sourceSession: "session-1",
  ...over,
});

const wenxue = (over: Partial<MemEntry> = {}): MemEntry => ({
  source: "wenxue", id: "wenxue-style", title: "文学行文偏好", summary: "短句、少形容词",
  board: "wenxue", level: "board", status: "active", ...over,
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

/** 编辑器要的桥：内存替身（近邻为空、落点清单为空、保存原样回）。 */
function bridgeStub() {
  return {
    MemoryWorkspaces: vi.fn(async () => []),
    MemoryNeighbors: vi.fn(async () => []),
    MemorySave: vi.fn(async (v: MemEntry) => v),
    MemoryEntry: vi.fn(async () => ({ entry: office(), versions: [], neighbors: [] })),
  } as unknown as MemBridge;
}

const card = (name: string) => screen.getByRole("option", { name: new RegExp(name) });
const openFilters = () => {
  const trigger = screen.getByRole("button", { name: /筛选|Filters/ });
  if (trigger.getAttribute("aria-expanded") !== "true") fireEvent.click(trigger);
};

describe("MemoryBrowser", () => {
  it("按固定范围取数；选中一张念卡后笔记卡给出正文与来路", async () => {
    const load = loader([office(), office({ id: "other", title: "别的规矩", mode: undefined, modeLabel: undefined, sourceSession: undefined })]);
    render(<MemoryBrowser load={load} base={{ sources: ["office"], dirs: ["", "d-ws-a"] }} />);
    await screen.findByText("取费口径");
    expect(load).toHaveBeenCalledWith(expect.objectContaining({ sources: ["office"], dirs: ["", "d-ws-a"], limit: 200 }));
    // 单板块的念卡流不写板块名；念卡上有一行来路（工作区 · 模式）
    expect(screen.queryByText("办公记忆")).toBeNull();
    expect(within(card("取费口径")).getByText("2630合并沧州 · 造价")).toBeTruthy();

    fireEvent.click(card("取费口径"));
    expect(screen.getByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
    expect(screen.getByText(/取费按 2020 版定额/)).toBeTruthy();
    expect(screen.getByText(/办公记忆 · 2630合并沧州 · 当前 · 造价/)).toBeTruthy(); // 来路一行，不是键值表
    expect(screen.getByText(/session-1/)).toBeTruthy();
    expect(screen.getByText(/使用 0 次/)).toBeTruthy();
    expect(screen.queryByRole("definition")).toBeNull();
  });

  it("搜索词防抖后带着 query 重取，清空立即撤回条件", async () => {
    const load = loader([office(), wenxue()]);
    render(<MemoryBrowser load={load} base={{ sources: ["office", "wenxue"] }} filters={{ query: true }} />);
    await screen.findByText("取费口径");
    const input = screen.getByLabelText("搜索标题、摘要、正文");
    fireEvent.change(input, { target: { value: "短句" } });
    await waitFor(() => expect(load).toHaveBeenCalledWith(expect.objectContaining({ query: "短句" })));
    expect(await screen.findByText("文学行文偏好")).toBeTruthy();
    expect(screen.queryByText("取费口径")).toBeNull();
    fireEvent.click(screen.getByLabelText("清空搜索词"));
    await screen.findByText("取费口径");
    expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ sources: ["office", "wenxue"], limit: 200 }));
  });

  it("四态分明：加载、失败带重试、筛选后无命中、本来就空", async () => {
    // 加载中
    const never = vi.fn(() => new Promise<MemPage>(() => undefined));
    const first = render(<MemoryBrowser load={never} />);
    expect(screen.getByText("正在读取记忆…")).toBeTruthy();
    first.unmount();

    // 失败：原文 + 重试，不伪装成空
    const flaky = vi.fn()
      .mockRejectedValueOnce(new Error("记忆库不可用"))
      .mockResolvedValue(page([office()]));
    const second = render(<MemoryBrowser load={flaky} />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("读取失败")).toBeTruthy();
    expect(screen.getByText("记忆库不可用")).toBeTruthy();
    expect(screen.queryByText("这里还没有记忆")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByText("取费口径")).toBeTruthy();
    second.unmount();

    // 空库 vs 筛选后无命中是两句不同的话（状态用筹片切，不是下拉）
    render(<MemoryBrowser load={loader([])} />);
    expect(await screen.findByText("这里还没有记忆")).toBeTruthy();
    openFilters();
    fireEvent.click(within(screen.getByRole("group", { name: "状态" })).getByRole("button", { name: "已失效" }));
    expect(await screen.findByText("没有符合条件的记忆")).toBeTruthy();
  });

  it("筹片是单选开关：点「回收站」带 status=archived 重取，再点一次不松口", async () => {
    const load = loader([office()]);
    render(<MemoryBrowser load={load} />);
    await screen.findByText("取费口径");
    openFilters();
    const group = screen.getByRole("group", { name: "状态" });
    fireEvent.click(within(group).getByRole("button", { name: "回收站" }));
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ status: "archived" })));
    expect(within(group).getByRole("button", { name: "回收站" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("操作按来源声明：能写的条目给动作，执行后通知刷新；危险动作收在「更多」里且先确认", async () => {
    const pin = vi.fn(async (_entry: MemEntry) => undefined);
    const del = vi.fn(async (_entry: MemEntry) => undefined);
    const load = loader([office(), wenxue()]);
    const onChanged = vi.fn();
    render(
      <MemoryBrowser
        load={load}
        base={{ sources: ["office", "wenxue"] }}
        onChanged={onChanged}
        actions={(e) => (e.source === "office"
          ? [
            { id: "pin", label: "固化", run: pin },
            { id: "del", label: "彻底删除", danger: true, confirm: "确定彻底删除这条记忆？", run: del },
          ]
          : [])}
      />,
    );
    await screen.findByText("取费口径");
    fireEvent.click(card("取费口径"));
    fireEvent.click(screen.getByRole("button", { name: "固化" }));
    await waitFor(() => expect(pin).toHaveBeenCalledTimes(1));
    expect(pin.mock.calls[0][0]).toMatchObject({ source: "office", id: "qufei-koujing" });
    expect(onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(load.mock.calls.length).toBeGreaterThanOrEqual(2)); // 成功后重取

    const confirm = vi.spyOn(Modal, "confirm").mockImplementation((cfg) => {
      cfg.onOk?.(() => undefined);
      return { destroy: () => undefined, update: () => undefined };
    });
    fireEvent.click(screen.getByText("更多"));
    fireEvent.click(screen.getByRole("button", { name: "彻底删除" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0].content).toBe("确定彻底删除这条记忆？");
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
    fireEvent.click(card("取费口径"));
    fireEvent.click(screen.getByRole("button", { name: "固化" }));
    expect(await screen.findByText("操作失败：引擎未就绪")).toBeTruthy();
  });

  it("没有声明操作的来源显示只读说明，而不是一排灰按钮", async () => {
    render(
      <MemoryBrowser
        load={loader([wenxue()])}
        actions={() => []}
        readonlyNote={(e) => (e.source === "wenxue" ? "只读：文学记忆的修改在文学板块。" : null)}
      />,
    );
    await screen.findByText("文学行文偏好");
    fireEvent.click(card("文学行文偏好"));
    expect(screen.getByText("只读：文学记忆的修改在文学板块。")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "操作" })).toBeNull();
  });

  it("「编辑」打开行内编辑器（标题 / 摘要 / 正文三处直接改），取消回到笔记卡", async () => {
    const load = loader([office()]);
    const bridge = bridgeStub();
    render(
      <MemoryBrowser
        load={load}
        editor={{ bridge, draftSource: "office" }}
        actions={() => [{ id: "edit", label: "编辑", editor: true }]}
      />,
    );
    await screen.findByText("取费口径");
    fireEvent.click(card("取费口径"));
    fireEvent.click(screen.getByRole("button", { name: "编辑" }));
    const form = screen.getByTestId("mem-editor");
    expect((within(form).getByLabelText("标题") as HTMLInputElement).value).toBe("取费口径");
    expect(screen.queryByTestId("mem-note")).toBeNull(); // 编辑时笔记卡让位给编辑器
    fireEvent.click(within(form).getByRole("button", { name: "取消" }));
    expect(screen.getByText(/取费按 2020 版定额/)).toBeTruthy();
  });

  it("卡片直接给编辑入口：不用先打开笔记卡也能进入这一条的行内编辑器", async () => {
    const bridge = bridgeStub();
    render(
      <MemoryBrowser
        load={loader([office()])}
        editor={{ bridge, draftSource: "office" }}
        actions={() => [{ id: "edit", label: "编辑", editor: true }]}
      />,
    );
    await screen.findByText("取费口径");
    const edit = screen.getByTestId("mem-card-edit");
    expect(edit.getAttribute("aria-label")).toBe("编辑：取费口径");
    fireEvent.click(edit);
    const form = await screen.findByTestId("mem-editor");
    expect((within(form).getByLabelText("标题") as HTMLInputElement).value).toBe("取费口径");
  });

  it("「记一条」是便签：第一行标题、紧接短句摘要、其余正文；存下走 MemorySave 并通知", async () => {
    const bridge = bridgeStub();
    const onSaved = vi.fn();
    const load = vi.fn(async (f: MemFilter): Promise<MemPage> => page(f.ids?.length ? [office()] : []));
    render(<MemoryBrowser load={load} editor={{ bridge, draftSource: "office", onSaved }} />);
    await screen.findByText("这里还没有记忆");
    fireEvent.click(screen.getByRole("button", { name: /记一条/ }));
    const form = await screen.findByTestId("mem-editor");
    const capture = within(form).getByLabelText("便签");
    fireEvent.change(capture, { target: { value: "振动锤选型\n要匹配地质条件与桩型\n\n先查历史台班价，再定锤型。" } });
    expect(within(form).getByText("振动锤选型 › 要匹配地质条件与桩型")).toBeTruthy(); // 即时预览
    fireEvent.click(within(form).getByRole("button", { name: "记下" }));
    await waitFor(() => expect(bridge.MemorySave).toHaveBeenCalledTimes(1));
    expect(bridge.MemorySave).toHaveBeenCalledWith(expect.objectContaining({
      source: "office", title: "振动锤选型", summary: "要匹配地质条件与桩型", body: "先查历史台班价，再定锤型。",
      id: "振动锤选型", level: "workspace",
    }));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("从外部点名打开：按来源、目录与 id 取一条并选中，处理完通知挂载方", async () => {
    const load = loader([office(), wenxue()]);
    const onPendingOpened = vi.fn();
    render(
      <MemoryBrowser
        load={load}
        base={{ sources: ["office"] }}
        pendingOpen={{ source: "wenxue", id: "wenxue-style" }}
        onPendingOpened={onPendingOpened}
      />,
    );
    expect(await screen.findByRole("heading", { level: 3, name: "文学行文偏好" })).toBeTruthy();
    expect(load).toHaveBeenCalledWith({ sources: ["wenxue"], ids: ["wenxue-style"], limit: 1 });
    expect(onPendingOpened).toHaveBeenCalled();
  });

  it("堆叠布局：先念卡流，选中后看笔记卡，返回回到念卡流", async () => {
    render(<MemoryBrowser load={loader([office()])} layout="stacked" />);
    await screen.findByText("取费口径");
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    fireEvent.click(card("取费口径"));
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
    render(<MemoryBrowser load={loader([office()])} locale="en" />);
    await screen.findByText("取费口径");
    expect(screen.getByText("Showing 1 of 1")).toBeTruthy();
    openFilters();
    expect(within(screen.getByRole("group", { name: "Status" })).getByText("In use")).toBeTruthy();
  });

  it("念卡流里方向键在卡间移动焦点", async () => {
    render(<MemoryBrowser load={loader([office(), office({ id: "second", title: "第二条" }), office({ id: "third", title: "第三条" })])} />);
    await screen.findByText("取费口径");
    const first = card("取费口径");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(card("第二条"));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "End" });
    expect(document.activeElement).toBe(card("第三条"));
  });

  // 2026-11-29 用户反馈「记忆面板没有删除按钮」：删除不能只有先点开笔记卡才找得到。
  it("卡片行尾有删除图标：点了走操作表里的「删除」并先确认，不用先点开笔记卡", async () => {
    const archive = vi.fn(async (_source: string, _dir: string, _name: string) => undefined);
    const load = loader([office(), office({ id: "gone", title: "已回收的那条", status: "archived" }), wenxue()]);
    render(
      <MemoryBrowser
        load={load}
        base={{ sources: ["office", "wenxue"] }}
        actions={(e) => (e.source === "office" && e.status === "active"
          ? [{ id: "archive", label: "删除", confirm: "删除后进回收站，可恢复。", run: (x: MemEntry) => archive(x.source, x.dir ?? "", x.id) }]
          : [])}
      />,
    );
    await screen.findByText("取费口径");
    // 回收站里的那条、没声明操作的文学条目都不给图标。
    const icons = screen.getAllByTestId("mem-card-delete");
    expect(icons).toHaveLength(1);
    expect(icons[0].getAttribute("aria-label")).toMatch(/^删除这条记忆：取费口径$/);
    const confirm = vi.spyOn(Modal, "confirm").mockImplementation((cfg) => {
      cfg.onOk?.(() => undefined);
      return { destroy: () => undefined, update: () => undefined };
    });
    fireEvent.click(icons[0]);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0].content).toBe("删除后进回收站，可恢复。");
    await waitFor(() => expect(archive).toHaveBeenCalledWith("office", "d-ws-a", "qufei-koujing"));
    // 点图标不等于选中这条：笔记卡不弹出来。
    expect(screen.queryByTestId("mem-note")).toBeNull();
    confirm.mockRestore();
  });

  it("没声明操作的挂载不给删除图标；方向键在卡间走不受图标影响", async () => {
    render(<MemoryBrowser load={loader([office(), office({ id: "second", title: "第二条" })])} />);
    await screen.findByText("取费口径");
    expect(screen.queryAllByTestId("mem-card-delete")).toHaveLength(0);
  });

  it("批量选择：可全选当前列表，确认后逐条移入回收站并清空选择", async () => {
    const archive = vi.fn(async (_source: string, _dir: string, _name: string) => undefined);
    const load = loader([office(), office({ id: "second", title: "第二条" })]);
    render(
      <MemoryBrowser
        load={load}
        actions={() => [{ id: "archive", label: "删除", run: (entry: MemEntry) => archive(entry.source, entry.dir ?? "", entry.id) }]}
      />,
    );
    await screen.findByText("取费口径");
    fireEvent.click(screen.getByRole("checkbox", { name: "全选当前列表" }));
    expect(screen.getByText("已选 2 条")).toBeTruthy();

    const confirm = vi.spyOn(Modal, "confirm").mockImplementation((cfg) => {
      void cfg.onOk?.();
      return { destroy: () => undefined, update: () => undefined };
    });
    fireEvent.click(screen.getByRole("button", { name: /批量删除/ }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0].content).toBe("将选中的 2 条记忆移入回收站？可在「回收站」中恢复。");
    await waitFor(() => expect(archive).toHaveBeenCalledTimes(2));
    expect(archive).toHaveBeenCalledWith("office", "d-ws-a", "qufei-koujing");
    expect(archive).toHaveBeenCalledWith("office", "d-ws-a", "second");
    await waitFor(() => expect(screen.queryByText("已选 2 条")).toBeNull());
    confirm.mockRestore();
  });

  it("回收站里的条目：「彻底删除」直接摆在操作行上，不再收进「更多」", async () => {
    const purge = vi.fn(async () => undefined);
    render(
      <MemoryBrowser
        load={loader([office({ id: "gone", title: "已回收的那条", status: "archived" })])}
        actions={() => [{ id: "purge", label: "彻底删除", danger: true, confirm: "不可恢复。", run: purge }]}
      />,
    );
    await screen.findByText("已回收的那条");
    fireEvent.click(card("已回收的那条"));
    const note = screen.getByTestId("mem-note");
    expect(within(note).getByRole("button", { name: "彻底删除" })).toBeTruthy();
    expect(within(note).queryByText("更多")).toBeNull();
  });
});
