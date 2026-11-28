// @vitest-environment jsdom
// MemoryHubPage 外壳测试（2026-11-28 记忆中枢重构）。
//
// 桥用「真 mock + 可覆盖」的 Proxy：默认走 dev mock 的数据，个别用例按方法名覆盖。
// 3D 星图、力导图、文件预览、体检抽屉在 jsdom 下替换为桩。
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MemoryHubPage from "./MemoryHubPage";
import { noteSpaceActivated } from "../gaea/lib/useSpaceScope";
import type { SpaceActiveView } from "../gaea/lib/types";

const h = vi.hoisted(() => {
  const overrides: Record<string, unknown> = {};
  const calls: Record<string, unknown[][]> = {};
  return {
    set: (name: string, fn: unknown) => {
      overrides[name] = fn;
    },
    reset: () => {
      for (const k of Object.keys(overrides)) delete overrides[k];
      for (const k of Object.keys(calls)) delete calls[k];
    },
    has: (name: string) => name in overrides,
    get: (name: string) => overrides[name],
    calls: (name: string): unknown[][] => (calls[name] ??= []),
  };
});

vi.mock("../gaea/lib/bridge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../gaea/lib/bridge")>();
  return {
    ...actual,
    app: new Proxy(actual.app, {
      get(target, prop, receiver) {
        const name = String(prop);
        if (h.has(name)) return h.get(name);
        const orig = Reflect.get(target, prop, receiver);
        if (typeof orig !== "function") return orig;
        return (...args: unknown[]) => {
          h.calls(name).push(args);
          return orig(...args);
        };
      },
    }),
  };
});

vi.mock("../gaea/components/memoryhub/MemoryAtlasStage", () => ({
  // 桩：点一下等同点中「办公记忆 · 取费口径」那颗星辰。
  MemoryAtlasStage: (p: { onSelect: (id: string | null) => void }) =>
    React.createElement("div", { "data-testid": "atlas-stage", onClick: () => p.onSelect("o:qufei-koujing") }),
}));
vi.mock("../gaea/components/memoryhub/GraphView", () => ({ GraphView: () => React.createElement("div", { "data-testid": "graph-view" }) }));
vi.mock("../gaea/components/FilePreviewModal", () => ({ FilePreviewModal: () => null }));
vi.mock("../gaea/components/memoryhub/MemoryEvalSection", () => ({ MemoryEvalSection: () => null }));
vi.mock("./memory-hub/WhisperExtras", () => ({ WhisperExtras: () => React.createElement("div", { "data-testid": "whisper-extras" }) }));
vi.mock("./memory-hub/OfficeArchivePanel", () => ({ OfficeArchivePanel: () => React.createElement("div", { "data-testid": "office-archive" }) }));
vi.mock("./memory-hub/OfficeDocsPanel", () => ({ OfficeDocsPanel: () => React.createElement("div", { "data-testid": "office-docs" }) }));
vi.mock("./memory-hub/MergeDuplicatesPanel", () => ({ MergeDuplicatesPanel: () => React.createElement("div", { "data-testid": "merge-panel" }) }));

const spaceWork = async (): Promise<SpaceActiveView> =>
  ({ space: "work", modeOn: true, exportsDir: ".gaea/exports", workDir: ".gaea/work" } as SpaceActiveView);

async function search(q: string) {
  const input = screen.getByLabelText("检索记忆与资料");
  fireEvent.change(input, { target: { value: q } });
  fireEvent.keyDown(input, { key: "Enter" });
}

describe("MemoryHubPage 检索 scope（S1.2-C，重构后保留的契约）", () => {
  beforeEach(() => {
    h.reset();
    // GaeaSpaceActive 即时返回 work（真实 mock 带 80ms delay），保持确定性。
    h.set("GaeaSpaceActive", spaceWork);
  });

  it("默认 scope = 当前生效空间（work）", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    await search("取费");
    await waitFor(() => expect(h.calls("UnifiedSearch")[0]).toEqual(["取费", 8, "work"]));
    expect(h.calls("MemoryRecall")[0]).toEqual(["取费", 6]);
  });

  it("SpaceChip 激活广播后随 play；显式切「全部」才传空串", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    act(() => {
      noteSpaceActivated({ space: "play", modeOn: true, exportsDir: ".gaea/exports", workDir: ".gaea/work" } as SpaceActiveView);
    });
    await search("取费");
    await waitFor(() => expect(h.calls("UnifiedSearch").at(-1)).toEqual(["取费", 8, "play"]));
    fireEvent.click(screen.getByRole("button", { name: "全部" }));
    await search("取费");
    await waitFor(() => expect(h.calls("UnifiedSearch").at(-1)).toEqual(["取费", 8, ""]));
  });
});

describe("MemoryHubPage 外壳", () => {
  beforeEach(() => {
    h.reset();
    h.set("GaeaSpaceActive", spaceWork);
    // useSpaceScope 的「当前空间」是模块级缓存：上一组用例把 play 留下了，这里复位。
    act(() => {
      noteSpaceActivated({ space: "work", modeOn: true, exportsDir: ".gaea/exports", workDir: ".gaea/work" } as SpaceActiveView);
    });
  });

  it("默认落在星图；切到「全部记忆」后由共享浏览组件占满两栏", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("atlas-stage");
    expect(screen.getByRole("heading", { level: 1, name: "记忆中枢" })).toBeTruthy();
    expect(screen.getByTestId("memory-hub-overview")).toBeTruthy();

    const nav = screen.getByRole("navigation", { name: "记忆中枢导航" });
    fireEvent.click(within(nav).getByRole("button", { name: /全部记忆/ }));
    await screen.findByTestId("memory-hub-browser");
    const list = screen.getByRole("listbox");
    expect(within(list).getAllByRole("option")).toHaveLength(3); // dev mock：办公 2 + 画像 1
    expect(document.querySelector('.mh-body[data-span="true"]')).toBeTruthy();
    expect(within(nav).getByRole("button", { name: /全部记忆/ }).getAttribute("aria-current")).toBe("page");
  });

  it("工位范围下「聊天记忆」在左轨隐藏，切到乐园才出现", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("atlas-stage");
    const nav = screen.getByRole("navigation", { name: "记忆中枢导航" });
    expect(within(nav).queryByRole("button", { name: /聊天记忆/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "乐园" }));
    await waitFor(() => expect(within(nav).getByRole("button", { name: /聊天记忆/ })).toBeTruthy());
  });

  it("检索命中打开真实记忆：切到它所在的视图并选中", async () => {
    h.set("UnifiedSearch", async () => ({ keyword: [], semantic: [], brain: [], files: [] }));
    h.set("MemoryRecall", async (q: string) => ({
      query: q,
      total: 1,
      hits: [{ name: "qufei-koujing", title: "取费口径", kind: "semantic", type: "project", space: "work", preview: "二类工程按 2020 定额", score: 0.9, arms: ["lexical"], pinned: false }],
      degraded: {},
    }));
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    await search("取费");
    const results = await screen.findByTestId("memory-hub-search");
    fireEvent.click(within(results).getByText("取费口径"));
    // 办公记忆视图 + 详情 + 当前工作区可写（固化按钮在）
    expect(await screen.findByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "固化" })).toBeTruthy();
    expect(screen.queryByTestId("memory-hub-search")).toBeNull();
  });

  it("星图点中星辰：检查器给出真实记忆，可一键转到列表", async () => {
    render(<MemoryHubPage />);
    fireEvent.click(await screen.findByTestId("atlas-stage"));
    expect(await screen.findByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "在列表中查看" }));
    await screen.findByTestId("memory-hub-browser");
    expect(screen.getByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
  });

  it("别的工作区的记忆只读：没有操作按钮，给出去哪改的说明", async () => {
    h.set("MemoryEntries", async () => ({
      entries: [{
        source: "office", id: "other-ws-fact", title: "别的项目的事实", summary: "摘要", board: "office",
        workspace: "/ws/other", workspaceName: "别的项目", workspaceCurrent: false, space: "work", status: "active",
      }],
      total: 1, limit: 200, offset: 0, truncated: false,
    }));
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    const nav = screen.getByRole("navigation", { name: "记忆中枢导航" });
    fireEvent.click(within(nav).getByRole("button", { name: /办公记忆/ }));
    fireEvent.click(await screen.findByRole("option", { name: /别的项目的事实/ }));
    expect(screen.getByText("只读：别的工作区的记忆。到办公板块切到该工作区后再改。")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "固化" })).toBeNull();
  });

  it("来源清单读取失败：状态条报原文并给重试，不装作没有记忆", async () => {
    h.set("MemorySources", async () => { throw new Error("办公记忆库不可用"); });
    render(<MemoryHubPage />);
    expect(await screen.findByText(/来源清单读取失败：办公记忆库不可用/)).toBeTruthy();
    h.set("MemorySources", async () => [
      { key: "office", board: "office", label: "办公记忆", space: "work", available: true, writable: true, count: 2 },
    ]);
    fireEvent.click(screen.getByRole("button", { name: /重试/ }));
    await waitFor(() => expect(screen.getByTestId("memory-hub-status").textContent).toContain("共 2 条记忆"));
  });

  it("键盘：/ 聚焦检索框，Esc 关闭检索结果", async () => {
    h.set("UnifiedSearch", async () => ({ keyword: [], semantic: [], brain: [], files: [] }));
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(screen.getByLabelText("检索记忆与资料"));
    await search("取费");
    await screen.findByTestId("memory-hub-search");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("memory-hub-search")).toBeNull());
  });

  it("办公记忆三个页签：事实走浏览组件，文档与归档各走各的面板", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    const nav = screen.getByRole("navigation", { name: "记忆中枢导航" });
    fireEvent.click(within(nav).getByRole("button", { name: /办公记忆/ }));
    await screen.findByTestId("memory-hub-browser");
    const tabs = screen.getByRole("tablist");
    fireEvent.click(within(tabs).getByRole("tab", { name: "文档" }));
    await screen.findByTestId("office-docs");
    expect(screen.queryByTestId("memory-hub-browser")).toBeNull();
    fireEvent.click(within(tabs).getByRole("tab", { name: "归档" }));
    await screen.findByTestId("office-archive");
  });

  it("聊天记忆：事实走浏览组件，其余页签交给搬出的情节 / 纪念日组件", async () => {
    h.set("MemorySources", async () => [
      { key: "office", board: "office", label: "办公记忆", space: "work", available: true, writable: true, count: 2 },
      { key: "whisper", board: "chat", label: "聊天记忆", space: "play", available: true, writable: true, count: 0 },
    ]);
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    fireEvent.click(screen.getByRole("button", { name: "乐园" }));
    const nav = screen.getByRole("navigation", { name: "记忆中枢导航" });
    fireEvent.click(await within(nav).findByRole("button", { name: /聊天记忆/ }));
    await screen.findByTestId("memory-hub-browser");
    const tabs = screen.getByRole("tablist");
    fireEvent.click(within(tabs).getByRole("tab", { name: /情节/ }));
    await screen.findByTestId("whisper-extras");
  });

  it("汇总页渲染确定性汇总并承接保养功能", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    const nav = screen.getByRole("navigation", { name: "记忆中枢导航" });
    fireEvent.click(within(nav).getByRole("button", { name: /汇总/ }));
    expect(await screen.findByTestId("memory-hub-summary")).toBeTruthy();
    expect(await screen.findByTestId("merge-panel")).toBeTruthy();
    expect(screen.getByRole("button", { name: "记忆注入体检" })).toBeTruthy();
  });
});
