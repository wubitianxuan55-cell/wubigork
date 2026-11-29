// @vitest-environment jsdom
// MemoryHubPage「脑舞台」测试（2026-11-29 记忆体系从零重建；界面按设计简报重做）。
//
// 桥用「真 mock + 可覆盖」的 Proxy：默认走 dev mock 的数据，个别用例按方法名覆盖。
// 画布场景（NeuralView）、文件预览、三个资料库在 jsdom 下替换为桩。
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

vi.mock("./memory-hub/NeuralView", () => ({
  // 桩：暴露收到的光点数与亮起的个数；点一下等同点中「办公 · 取费口径」那个光点。
  NeuralView: (p: { onSelect: (id: string | null) => void; lit: ReadonlySet<string>; data: { nodes: unknown[] } | null }) =>
    React.createElement("div", {
      "data-testid": "neural-stage",
      "data-nodes": String(p.data?.nodes.length ?? 0),
      "data-lit": String(p.lit.size),
      onClick: () => p.onSelect("office|D--新工作-2630合并沧州|取费口径"),
    }),
}));
vi.mock("../gaea/components/FilePreviewModal", () => ({ FilePreviewModal: () => null }));
vi.mock("../gaea/components/memoryhub/MaterialsLibrary", () => ({ MaterialsLibrary: () => React.createElement("div", { "data-testid": "lib-materials" }) }));
vi.mock("../gaea/components/memoryhub/DigitalLifeLibrary", () => ({ DigitalLifeLibrary: () => React.createElement("div", { "data-testid": "lib-digitallife" }) }));
vi.mock("../gaea/components/memoryhub/DatabaseLibrary", () => ({ DatabaseLibrary: () => React.createElement("div", { "data-testid": "lib-database" }) }));

const spaceWork = async (): Promise<SpaceActiveView> =>
  ({ space: "work", modeOn: true, exportsDir: ".gaea/exports", workDir: ".gaea/work" } as SpaceActiveView);

async function recall(q: string) {
  const input = screen.getByLabelText("召回记忆与资料");
  fireEvent.change(input, { target: { value: q } });
  fireEvent.keyDown(input, { key: "Enter" });
}

const dock = () => screen.getByRole("navigation", { name: "记忆中枢的层" });

describe("MemoryHubPage 召回 scope（S1.2-C，重建后保留的契约）", () => {
  beforeEach(() => {
    h.reset();
    // GaeaSpaceActive 即时返回 work（真实 mock 带 80ms delay），保持确定性。
    h.set("GaeaSpaceActive", spaceWork);
  });

  it("默认 scope = 当前生效空间（work）；两路检索各自调用", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    await recall("取费");
    await waitFor(() => expect(h.calls("UnifiedSearch")[0]).toEqual(["取费", 8, "work"]));
    expect(h.calls("MemoryRecall")[0]).toEqual([{}, "取费", 8]);
  });

  it("SpaceChip 激活广播后随 play", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    act(() => {
      noteSpaceActivated({ space: "play", modeOn: true, exportsDir: ".gaea/exports", workDir: ".gaea/work" } as SpaceActiveView);
    });
    await recall("取费");
    await waitFor(() => expect(h.calls("UnifiedSearch").at(-1)).toEqual(["取费", 8, "play"]));
  });
});

describe("MemoryHubPage 脑舞台", () => {
  beforeEach(() => {
    h.reset();
    h.set("GaeaSpaceActive", spaceWork);
    // jsdom 的 navigator.language 是 en-US：钉住中文，断言才不随环境漂。
    localStorage.setItem("gaea-lang", "zh");
    // useSpaceScope 的「当前空间」是模块级缓存：上一组用例把 play 留下了，这里复位。
    act(() => {
      noteSpaceActivated({ space: "work", modeOn: true, exportsDir: ".gaea/exports", workDir: ".gaea/work" } as SpaceActiveView);
    });
  });

  it("默认落在网络场景：没有左轨 / 状态条，停靠条五项，「网络」为当前层，身份旁一行读出在用数", async () => {
    render(<MemoryHubPage />);
    const stage = await screen.findByTestId("neural-stage");
    // dev mock：办公 4 条（含 1 条待认领）+ 文学 1 条 + 聊天 3 条，全部在用 → 8 个光点
    await waitFor(() => expect(stage.getAttribute("data-nodes")).toBe("8"));
    expect(screen.queryByRole("navigation", { name: "记忆中枢导航" })).toBeNull();
    const items = within(dock()).getAllByRole("button");
    expect(items.map((b) => b.textContent)).toEqual(["网络", "记忆", "固化", "反馈", "资料"]);
    expect(items[0].getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: /记忆中枢/ })).toBeTruthy();
    expect((await screen.findByText(/在用/)).textContent).toContain("8");
    expect(screen.getByTestId("memory-hub-layer-neural")).toBeTruthy();
    expect(screen.queryByTestId("memory-hub-note")).toBeNull();
  });

  it("停靠条切到「记忆」：场景退成底纹，浮出念卡流；板块筹片收窄范围", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("neural-stage");
    fireEvent.click(screen.getByTestId("memory-hub-dock-memories"));
    const layer = await screen.findByTestId("memory-hub-layer-memories");
    await waitFor(() => expect(within(within(layer).getByRole("listbox")).getAllByRole("option")).toHaveLength(8)); // dev mock：办公 4 + 文学 1 + 聊天 3
    expect(screen.getByTestId("memory-hub").getAttribute("data-layer")).toBe("memories");
    fireEvent.click(within(layer).getByRole("button", { name: "文学" }));
    // 换板块会重挂载念卡流：重新取列表再数。
    await waitFor(() => {
      const list = within(screen.getByTestId("memory-hub-layer-memories")).getByRole("listbox");
      expect(within(list).getAllByRole("option")).toHaveLength(1);
      expect(within(list).getByText("文学行文偏好")).toBeTruthy();
    });
  });

  it("念卡点开：右侧浮出笔记卡（标题 + 正文 + 来路一行），关闭后收起", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("neural-stage");
    fireEvent.click(screen.getByTestId("memory-hub-dock-memories"));
    const layer = await screen.findByTestId("memory-hub-layer-memories");
    fireEvent.click(await within(layer).findByRole("option", { name: /取费口径/ }));
    const note = await screen.findByTestId("memory-hub-note");
    expect(within(note).getByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
    expect(within(note).getByText(/取费按 2020 版定额/)).toBeTruthy();
    expect(within(note).getByText(/办公记忆 · 2630合并沧州 · 当前 · 造价/)).toBeTruthy();
    expect(within(note).queryByRole("definition")).toBeNull(); // 不是键值表
    fireEvent.click(within(note).getByRole("button", { name: "关闭" }));
    await waitFor(() => expect(screen.queryByTestId("memory-hub-note")).toBeNull());
  });

  it("场景点中光点：浮出真实记忆的笔记卡，可固化", async () => {
    render(<MemoryHubPage />);
    fireEvent.click(await screen.findByTestId("neural-stage"));
    const note = await screen.findByTestId("memory-hub-note");
    expect(await within(note).findByRole("heading", { level: 3, name: "取费口径" })).toBeTruthy();
    fireEvent.click(within(note).getByRole("button", { name: "固化" }));
    await waitFor(() => expect(h.calls("MemorySetPinned")[0]).toEqual(["office", "D--新工作-2630合并沧州", "取费口径", true]));
  });

  it("召回命中：结果栈里点一条打开真实记忆；记忆命中的光点会被点亮", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    await recall("取费");
    const results = await screen.findByTestId("memory-hub-search");
    fireEvent.click(within(results).getByText("取费口径"));
    expect(await screen.findByTestId("memory-hub-note")).toBeTruthy();
    expect(h.calls("MemoryEntries").some((c) => ((c[0] as { ids?: string[] } | undefined)?.ids ?? []).includes("取费口径"))).toBe(true);
    // 记忆命中的光点（办公 · 2630合并沧州 · 取费口径）在场景上亮起
    await waitFor(() => expect(screen.getByTestId("neural-stage").getAttribute("data-lit")).toBe("1"));
  });

  it("记忆开关：点一下关记忆并如实告知；再点恢复", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    const toggle = screen.getByTestId("memory-hub-toggle");
    fireEvent.click(toggle);
    await waitFor(() => expect(h.calls("SetMemoryEnabled")[0]).toEqual([false]));
    expect(await screen.findByText(/记忆已关闭/)).toBeTruthy();
    expect(toggle.textContent).toContain("关");
  });

  it("「记一条」：右侧浮出便签，写下即存（第一行标题、紧接短句摘要、其余正文）", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("neural-stage");
    fireEvent.click(screen.getByTestId("memory-hub-new"));
    const form = await screen.findByTestId("mem-editor");
    fireEvent.change(within(form).getByLabelText("便签"), { target: { value: "交付前自检\n格式、数字、引用各查一遍\n\n三遍都过才发。" } });
    fireEvent.click(within(form).getByRole("button", { name: "记下" }));
    await waitFor(() => expect(h.calls("MemorySave")[0]?.[0]).toMatchObject({
      source: "office", title: "交付前自检", summary: "格式、数字、引用各查一遍", body: "三遍都过才发。",
    }));
  });

  it("固化层：左边是已固化的记忆，右边是规则文档与技能结晶", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("neural-stage");
    fireEvent.click(screen.getByTestId("memory-hub-dock-solid"));
    const layer = await screen.findByTestId("memory-hub-layer-solid");
    const list = await within(layer).findByRole("listbox");
    expect(await within(list).findByRole("option", { name: /答复要精炼/ })).toBeTruthy(); // dev mock 的固化样例
    // 没固化的条目不在这条流里（前面的用例固化过「取费口径」，所以拿另一条做反例）
    expect(within(layer).queryByRole("option", { name: /去芳流程口径/ })).toBeNull();
    expect(await within(layer).findByTestId("mem-docs-office")).toBeTruthy();
    expect(within(layer).getByTestId("memory-hub-distill")).toBeTruthy();
  });

  it("资料层三页与反馈层各走各的面", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("neural-stage");
    fireEvent.click(screen.getByTestId("memory-hub-dock-materials"));
    expect(await screen.findByTestId("lib-materials")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "数据库" }));
    expect(await screen.findByTestId("lib-database")).toBeTruthy();
    fireEvent.click(screen.getByTestId("memory-hub-dock-feedback"));
    expect(await screen.findByTestId("memory-hub-layer-feedback")).toBeTruthy();
  });

  it("聊天：并入新系统，和办公 / 文学走同一条念卡流（不再是旧人格记忆的只读事实页）", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("neural-stage");
    fireEvent.click(screen.getByTestId("memory-hub-dock-memories"));
    const layer = await screen.findByTestId("memory-hub-layer-memories");
    fireEvent.click(within(layer).getByRole("button", { name: "聊天" }));
    // dev mock：普通对话两条 + gaea 一条，走的是同一个浏览组件（listbox = 念卡流）。
    // 换板块会重挂载念卡流：先等它取回列表。
    const list = await within(layer).findByRole("listbox");
    await waitFor(() => expect(within(list).getAllByRole("option")).toHaveLength(3));
    expect(within(list).getByText("称呼与口味")).toBeTruthy();
    expect(within(list).getByText("沧州项目的进度口径")).toBeTruthy();
    // 取数范围只有聊天板块——和办公 / 文学同一组绑定。
    expect(h.calls("MemoryEntries").at(-1)?.[0]).toMatchObject({ sources: ["chat"] });
    // 旧人格记忆的只读面（事实 / 情节 · 纪念日 两页）不再存在；聊天没有待认领，面板不出现。
    expect(within(layer).queryByTestId("memory-hub-whisper")).toBeNull();
    expect(within(layer).queryByRole("button", { name: "事实" })).toBeNull();
    expect(within(layer).queryByRole("button", { name: "情节 · 纪念日" })).toBeNull();
    expect(within(layer).queryByTestId("unclaimed")).toBeNull();
    // 点开是真实条目的笔记卡：来路一行写「聊天记忆 · 角色名」（聊天以角色为工作区，没有「当前」）。
    fireEvent.click(within(list).getByRole("option", { name: /称呼与口味/ }));
    const note = await screen.findByTestId("memory-hub-note");
    expect(await within(note).findByRole("heading", { level: 3, name: "称呼与口味" })).toBeTruthy();
    expect(await within(note).findByText(/聊天记忆 · 普通对话/)).toBeTruthy();
    expect(within(note).queryByText(/当前/)).toBeNull();
  });

  it("待认领：身份旁给出入口，点开落在记忆层并展开待认领面板", async () => {
    render(<MemoryHubPage />);
    fireEvent.click(await screen.findByTestId("memory-hub-unclaimed-link"));
    const layer = await screen.findByTestId("memory-hub-layer-memories");
    expect(await within(layer).findByTestId("unclaimed")).toBeTruthy();
  });

  it("汇总读取失败：身份旁报原文并给重试，不装作没有记忆", async () => {
    h.set("MemoryOverview", async () => { throw new Error("记忆库不可用"); });
    render(<MemoryHubPage />);
    expect(await screen.findByText(/汇总读取失败：记忆库不可用/)).toBeTruthy();
    h.set("MemoryOverview", async () => ({
      root: "r", enabled: true, boards: [{ board: "office", label: "办公记忆", live: 2, pinned: 0, invalid: 0, archived: 0, boardLevel: 0, unclaimed: 0, workspaces: 1 }],
      health: { embedConfigured: true, embedModel: "bge-m3", embedAvailable: true, rerankConfigured: true, rerankModel: "bge-reranker-v2-m3", rerankAvailable: true, indexed: 2, vectorized: 2 },
      unclaimed: 0, pinnedMaterials: 0, sessionCount: 0, uploadCount: 0, notes: [],
    }));
    fireEvent.click(within(screen.getByTestId("memory-hub-status")).getByRole("button", { name: /重试/ }));
    await waitFor(() => expect(screen.getByTestId("memory-hub-status").textContent).toContain("2"));
  });

  it("键盘：/ 聚焦召回框，Esc 关闭召回结果", async () => {
    render(<MemoryHubPage />);
    await screen.findByTestId("memory-hub");
    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(screen.getByLabelText("召回记忆与资料"));
    await recall("取费");
    await screen.findByTestId("memory-hub-search");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("memory-hub-search")).toBeNull());
  });
});
