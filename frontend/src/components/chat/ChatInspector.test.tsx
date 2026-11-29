// @vitest-environment jsdom
// ChatInspector.test.tsx — 聊天右栏的「记忆」入口（2026-11-29 记忆体系重建·包 2）。
//
// 这是聊天板块记忆工具的主入口：一张小卡说明本会话的记忆落在哪里，点开是共享的
// 板块记忆面板。普通对话与角色模式按各自的角色键认自己的会话行。
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatInspector } from "./ChatInspector";

const { memoryStatus, memoryWorkspaces, memoryEntries } = vi.hoisted(() => ({
  memoryStatus: vi.fn(),
  memoryWorkspaces: vi.fn(),
  memoryEntries: vi.fn(),
}));

vi.mock("../../gaea/lib/bridge", () => ({
  app: {
    MemoryStatus: memoryStatus,
    MemoryWorkspaces: memoryWorkspaces,
    MemorySources: vi.fn(async () => [{ key: "chat", label: "聊天", count: 3 }]),
    // 反馈页角标（包 1b）在面板挂载时取一次本板块未结数。
    AIFeedbackList: vi.fn(async () => []),
    AIFeedbackSuggestions: vi.fn(async () => []),
    MemoryEntries: memoryEntries,
    MemoryNeighbors: vi.fn(async () => []),
    MemorySave: vi.fn(),
    SetMemoryEnabled: vi.fn(),
  },
}));

vi.mock("../../hooks/useFeatureModel", () => ({
  useFeatureModel: () => ({ engine: "", model: "", enabled: false }),
}));

const statusWith = (rows: Array<Record<string, unknown>>) => ({
  enabled: true,
  root: "C:\\mem",
  health: {},
  boards: [
    { board: "office", ready: false },
    ...rows,
  ],
});

function renderInspector(mode: string) {
  return render(
    <ChatInspector
      mode={mode}
      personalities={mode === "plain" ? [] : [{ id: mode, label: "傲娇", gender: "female", dims: { T: 30, I: 50, S: 70, O: 40, R: 50 } }]}
      activePersonality={mode === "plain" ? "" : mode}
      companionName="小傲"
      emoColor="var(--gaea-glow)"
      messages={[]}
      speaking={false}
      thinking={false}
      quickReplies={[]}
      collapsed={false}
      onToggle={() => undefined}
      onFillInput={() => undefined}
      onSwitchPersonality={() => undefined}
      onExport={() => undefined}
      onClear={() => undefined}
      onOpenVoiceSettings={() => undefined}
      onNavigateLib={() => undefined}
    />,
  );
}

describe("ChatInspector 的记忆入口", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    memoryEntries.mockResolvedValue({ entries: [], total: 0, limit: 200, offset: 0, truncated: false, notes: [] });
    memoryWorkspaces.mockResolvedValue([
      { board: "chat", key: "", path: "", name: "板块级（全部工作区）", level: "board", live: 1, total: 1 },
      { board: "chat", key: "plain", path: "plain", name: "普通对话", level: "workspace", live: 2, total: 2 },
      { board: "chat", key: "tsundere", path: "tsundere", name: "傲娇", level: "workspace", live: 0, total: 0 },
    ]);
  });

  it("普通对话：按 plain 认自己的会话行，写出可见数与上一轮用到的记忆", async () => {
    memoryStatus.mockResolvedValue(statusWith([
      { board: "chat", ready: true, workspacePath: "gaea", label: "gaea", visible: 9, prefixBytes: 0, lastRecall: { query: "x", names: ["别的角色"], candidates: 1, reranked: false } },
      { board: "chat", ready: true, workspacePath: "plain", label: "普通对话", visible: 3, prefixBytes: 120, lastRecall: { query: "咖啡", names: ["咖啡加糖"], candidates: 2, reranked: false } },
    ]));
    renderInspector("plain");
    expect(await screen.findByText(/这一场看得见 3 条记忆/)).toBeTruthy();
    // 别的角色那行不能串进来
    expect(screen.queryByText(/9 条记忆/)).toBeNull();
    expect(screen.getByText(/上一轮用到：咖啡加糖/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "打开记忆面板" })).toBeTruthy();
  });

  it("角色模式：按角色键认会话行，写角色名", async () => {
    memoryStatus.mockResolvedValue(statusWith([
      { board: "chat", ready: true, workspacePath: "tsundere", label: "傲娇", visible: 1, prefixBytes: 0, lastRecall: { query: "", names: [], candidates: 0, reranked: false } },
    ]));
    renderInspector("tsundere");
    await waitFor(() => {
      expect(screen.getByTestId("chat-memory-section").textContent).toMatch(/傲娇.*这一场看得见 1 条记忆/);
    });
  });

  it("还没有会话行时如实说明；总开关关着时说明不注入", async () => {
    memoryStatus.mockResolvedValue(statusWith([{ board: "chat", ready: false }]));
    const first = renderInspector("plain");
    await waitFor(() => {
      expect(screen.getByTestId("chat-memory-section").textContent).toMatch(/普通对话.*的记忆是独立的一份/);
    });
    first.unmount();

    memoryStatus.mockResolvedValue({ ...statusWith([{ board: "chat", ready: true, workspacePath: "plain", visible: 5 }]), enabled: false });
    renderInspector("plain");
    expect(await screen.findByText(/记忆总开关已关闭/)).toBeTruthy();
  });

  it("点开是共享的记忆面板，按本会话的角色键作用域", async () => {
    memoryStatus.mockResolvedValue(statusWith([
      { board: "chat", ready: true, workspacePath: "tsundere", label: "傲娇", visible: 0, prefixBytes: 0, lastRecall: { query: "", names: [], candidates: 0, reranked: false } },
    ]));
    renderInspector("tsundere");
    fireEvent.click(await screen.findByRole("button", { name: "打开记忆面板" }));
    expect(await screen.findByTestId("board-memory")).toBeTruthy();
    expect(screen.getByText("记忆 · 傲娇")).toBeTruthy();
    expect(memoryWorkspaces).toHaveBeenCalledWith("chat");
    // 面板的取数范围 = 板块级 + 本角色（不是全部角色）
    await waitFor(() => expect(memoryEntries).toHaveBeenCalled());
    const scope = memoryEntries.mock.calls[memoryEntries.mock.calls.length - 1][0] as { sources?: string[]; dirs?: string[] };
    expect(scope.sources).toEqual(["chat"]);
    expect(scope.dirs).toEqual(["", "tsundere"]);
  });
});
