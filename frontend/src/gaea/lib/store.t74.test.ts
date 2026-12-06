// T7-4（v2.37.0）store 写路径错误可见性 + reconcileFinalAnswer 完整文本比较。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { initialState, isFinalAnswerRendered, useComposerInsertStore, useController, useStore } from "./store";
import type { Item } from "./store";

// 假 Wails 门面：让 realApp() 命中 CoreB；LogFrontendError 用 vi.fn 断言。
function facade(): Record<string, unknown> {
  return {
    GaeaLogFrontendError: vi.fn(async () => {}),
    GaeaMeta: async () => ({ version: "test", app: "gaea" }),
    GaeaContext: async () => ({ used: 0, window: 0 }),
    GaeaHistory: async () => [],
    GaeaBalance: async () => ({ available: true, display: "CNY 0.00" }),
    GaeaJobs: async () => [],
    GaeaFactBase: async () => ({ facts: [], markdown: "", count: 0, path: "" }),
  };
}

type Facade = ReturnType<typeof facade>;
type G = { go?: { app?: Record<string, unknown> } };

function inject(f: Facade): void {
  (window as unknown as G).go = { app: { CoreB: f } };
}
function clearInject(): void {
  delete (window as unknown as G).go;
}
function lfeOf(f: Facade): ReturnType<typeof vi.fn> {
  return f.GaeaLogFrontendError as ReturnType<typeof vi.fn>;
}
async function flush(): Promise<void> {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
function notices(): Item[] {
  return useStore.getState().items.filter((it) => it.kind === "notice");
}
function noticeText(): string {
  const n = notices().find((it) => it.kind === "notice");
  return n?.kind === "notice" ? n.text : "";
}

describe("isFinalAnswerRendered（T7-4 完整文本比较）", () => {
  it("只渲染了前缀（流式丢尾）→ 未渲染，需要补发", () => {
    const final = "这是最终回答的完整正文内容，一共超过一百二十个字会触发旧启发式的前缀命中。";
    const rendered = "这是最终回答的完整正文内容，一共超过一百二十个字"; // 前缀，缺尾巴
    expect(isFinalAnswerRendered(rendered, final)).toBe(false);
  });

  it("渲染文本以完整正文结尾 → 已渲染", () => {
    const final = "你好，有什么可以帮你？";
    expect(isFinalAnswerRendered("第一轮回答\n你好，有什么可以帮你？", final)).toBe(true);
    expect(isFinalAnswerRendered("你好，有什么可以帮你？", final)).toBe(true);
  });

  it("完整正文出现在中间但结尾不同（更早的相同回答）→ 未渲染", () => {
    const final = "最终答案 ABC";
    expect(isFinalAnswerRendered("最终答案 ABC\n上一轮残留文字", final)).toBe(false);
  });

  it("无正文（纯推理/纯工具轮）→ 视为已渲染，不误补", () => {
    expect(isFinalAnswerRendered("", "")).toBe(true);
    expect(isFinalAnswerRendered("anything", "   ")).toBe(true);
  });

  it("渲染为空但正文非空 → 未渲染", () => {
    expect(isFinalAnswerRendered("", "答案")).toBe(false);
  });

  it("末尾空白差异不影响判定（trim 归一）", () => {
    expect(isFinalAnswerRendered("回答内容  ", "回答内容")).toBe(true);
  });
});

describe("regenerate 重新生成编排（v4.232）", () => {
  beforeEach(() => {
    useStore.setState({ ...initialState, _dispatch: useStore.getState()._dispatch });
  });
  afterEach(() => {
    clearInject();
  });

  function seedTwoTurns(): void {
    useStore.setState({
      items: [
        { kind: "user", id: "u1", text: "第一轮问题" },
        { kind: "assistant", id: "a1", text: "第一轮回答", reasoning: "", streaming: false },
        { kind: "user", id: "u2", text: "第二轮问题" },
        { kind: "assistant", id: "a2", text: "第二轮回答", reasoning: "", streaming: false },
      ] as Item[],
    });
  }

  it("最后一轮：rewind(conversation) 成功后原样重发该轮用户文本", async () => {
    const f = facade();
    const rewindSpy = vi.fn(async () => {});
    const sendSpy = vi.fn(async () => {});
    f.GaeaRewind = rewindSpy;
    f.GaeaSend = sendSpy;
    f.GaeaResyncEvents = vi.fn(async () => null);
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    seedTwoTurns();

    let ok = false;
    await act(async () => { ok = await result.current.regenerate(1); });

    expect(ok).toBe(true);
    expect(rewindSpy).toHaveBeenCalledWith(1, "conversation");
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith("第二轮问题");
  });

  it("rewind 失败：不重发、返回 false、失败可见（回退对话）", async () => {
    const f = facade();
    f.GaeaRewind = vi.fn(async () => { throw new Error("truncate boom"); });
    f.GaeaSend = vi.fn(async () => {});
    f.GaeaResyncEvents = vi.fn(async () => null);
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    seedTwoTurns();

    let ok = true;
    await act(async () => { ok = await result.current.regenerate(1); });

    expect(ok).toBe(false);
    expect(f.GaeaSend).not.toHaveBeenCalled();
    expect(noticeText()).toContain("回退对话");
    expect(noticeText()).toContain("truncate boom");
  });

  it("非最后一轮拒绝：不触碰后端（语义上交给回退）", async () => {
    const f = facade();
    const rewindSpy = vi.fn(async () => {});
    f.GaeaRewind = rewindSpy;
    f.GaeaSend = vi.fn(async () => {});
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    seedTwoTurns();

    let ok = true;
    await act(async () => { ok = await result.current.regenerate(0); });

    expect(ok).toBe(false);
    expect(rewindSpy).not.toHaveBeenCalled();
  });

  it("运行中拒绝：running 或有排队未决消息时不编排", async () => {
    const f = facade();
    const rewindSpy = vi.fn(async () => {});
    f.GaeaRewind = rewindSpy;
    f.GaeaSend = vi.fn(async () => {});
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    seedTwoTurns();
    useStore.setState({ running: true });

    let ok = true;
    await act(async () => { ok = await result.current.regenerate(1); });

    expect(ok).toBe(false);
    expect(rewindSpy).not.toHaveBeenCalled();
  });
});

describe("useController 写路径失败可见化（T7-4）", () => {
  beforeEach(() => {
    // 重置共享 store，避免用例间状态污染（保留工作 _dispatch）
    useStore.setState({ ...initialState, _dispatch: useStore.getState()._dispatch });
  });
  afterEach(() => {
    clearInject();
  });

  it("send 失败：提示发送消息失败（含错误原因），不再静默", async () => {
    const f = facade();
    f.GaeaSend = vi.fn(async () => { throw new Error("network down"); });
    inject(f);
    const lfe = lfeOf(f);
    const { result } = renderHook(() => useController());
    await flush();

    act(() => { result.current.send("你好"); });
    await flush();

    expect(noticeText()).toContain("发送消息失败");
    expect(noticeText()).toContain("network down");
    expect(lfe).toHaveBeenCalledWith(expect.stringContaining("发送消息"));
  });

  it("send 失败：乐观上屏的用户消息保留（可复制重发）", async () => {
    const f = facade();
    f.GaeaSend = vi.fn(async () => { throw new Error("boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();

    act(() => { result.current.send("保留我"); });
    await flush();

    const user = useStore.getState().items.find((it) => it.kind === "user");
    expect(user?.kind === "user" && user.text).toBe("保留我");
  });

  it("approve 失败：保留审批弹窗（approval 不清除）并提示重试", async () => {
    const f = facade();
    f.GaeaApprove = vi.fn(async () => { throw new Error("approve boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();

    act(() => {
      useStore.getState()._dispatch({ type: "event", e: { kind: "approval_request", approval: { id: "a1", tool: "edit_file", subject: "x.md" } } });
    });
    expect(useStore.getState().approval?.id).toBe("a1");

    act(() => { result.current.approve("a1", "deny"); });
    await flush();

    expect(useStore.getState().approval?.id).toBe("a1"); // 弹窗保留
    expect(noticeText()).toContain("审批提交失败");
  });

  it("approve 成功：审批弹窗正常关闭", async () => {
    const f = facade();
    f.GaeaApprove = vi.fn(async () => {});
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();

    act(() => {
      useStore.getState()._dispatch({ type: "event", e: { kind: "approval_request", approval: { id: "a2", tool: "edit_file", subject: "y.md" } } });
    });
    act(() => { result.current.approve("a2", "allow_once"); });
    await flush();

    expect(useStore.getState().approval).toBeUndefined();
  });

  it("answerQuestion 失败：保留提问弹窗（ask 不清除）并提示", async () => {
    const f = facade();
    f.GaeaAnswer = vi.fn(async () => { throw new Error("ask boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();

    act(() => {
      useStore.getState()._dispatch({
        type: "event",
        e: { kind: "ask_request", ask: { id: "q1", questions: [{ id: "qq", prompt: "选哪个？", options: [{ label: "A" }] }] } },
      });
    });
    expect(useStore.getState().ask?.id).toBe("q1");

    act(() => { result.current.answerQuestion("q1", [{ questionId: "qq", selected: ["A"] }]); });
    await flush();

    expect(useStore.getState().ask?.id).toBe("q1");
    expect(noticeText()).toContain("回答提交失败");
  });

  it("cancel 失败：取消失败可见化", async () => {
    const f = facade();
    f.GaeaCancel = vi.fn(async () => { throw new Error("cancel boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();

    act(() => { result.current.cancel(); });
    await flush();

    expect(noticeText()).toContain("取消失败");
  });

  it("setPermLevel 失败：可见化", async () => {
    const f = facade();
    f.GaeaSetPermLevel = vi.fn(async () => { throw new Error("perm boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();

    act(() => { result.current.setPermLevel("auto"); });
    await flush();

    expect(noticeText()).toContain("切换权限级别失败");
  });

  // 2026-12-06 审计 FE5-01：权限条的真相是引擎（meta.permLevel）。切换成功才重拉
  // meta；新会话把级别复位为 ask、恢复存档按快照设级（controller_session.go），两处
  // 之后都要重拉——此前界面本地翻转、从不回读，显示与引擎实况脱节。
  it("setPermLevel 成功：重拉 meta，权限条读引擎实况", async () => {
    const f = facade();
    let engineLevel = "ask";
    f.GaeaSetPermLevel = vi.fn(async (level: string) => { engineLevel = level; });
    f.GaeaMeta = vi.fn(async () => ({ label: "Hephaestus", ready: true, eventChannel: "gaea-event", cwd: "C:/ws", permLevel: engineLevel }));
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    await act(async () => { await result.current.refreshMeta(); });
    await flush();
    expect(useStore.getState().meta?.permLevel).toBe("ask");

    act(() => { void result.current.setPermLevel("yolo"); });
    await flush();
    await flush();
    expect(useStore.getState().meta?.permLevel).toBe("yolo");
  });

  it("setPermLevel 被引擎拒绝：不重拉 meta，级别不变", async () => {
    const f = facade();
    const engineLevel = "ask";
    f.GaeaSetPermLevel = vi.fn(async () => { throw new Error("回合进行中不能切换权限级别"); });
    f.GaeaMeta = vi.fn(async () => ({ label: "Hephaestus", ready: true, eventChannel: "gaea-event", cwd: "C:/ws", permLevel: engineLevel }));
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    await act(async () => { await result.current.refreshMeta(); });
    await flush();
    const pullsBefore = (f.GaeaMeta as ReturnType<typeof vi.fn>).mock.calls.length;

    act(() => { void result.current.setPermLevel("yolo"); });
    await flush();
    await flush();

    expect(useStore.getState().meta?.permLevel).toBe("ask");
    expect((f.GaeaMeta as ReturnType<typeof vi.fn>).mock.calls.length).toBe(pullsBefore);
    expect(noticeText()).toContain("回合进行中不能切换权限级别");
  });

  it("newSession / resumeSession 之后重拉 meta：权限条跟随引擎复位与快照", async () => {
    const f = facade();
    let engineLevel = "yolo";
    f.GaeaNewSession = vi.fn(async () => { engineLevel = "ask"; }); // 新会话复位为 ask
    f.GaeaResumeSession = vi.fn(async () => { engineLevel = "auto"; }); // 恢复存档按快照设级
    f.GaeaSessionStats = vi.fn(async () => undefined); // 恢复流程会回填会话统计
    f.GaeaListSessions = vi.fn(async () => []);
    f.GaeaListProjectSessions = vi.fn(async () => []);
    f.GaeaMeta = vi.fn(async () => ({ label: "Hephaestus", ready: true, eventChannel: "gaea-event", cwd: "C:/ws", permLevel: engineLevel }));
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    engineLevel = "yolo"; // 挂载时的自动新建会话已过；模拟用户此前把级别切到了 yolo
    await act(async () => { await result.current.refreshMeta(); });
    await flush();
    expect(useStore.getState().meta?.permLevel).toBe("yolo");

    await act(async () => { await result.current.newSession(); });
    await flush();
    await flush();
    expect(useStore.getState().meta?.permLevel).toBe("ask"); // 修前：界面仍显示 yolo

    await act(async () => { await result.current.resumeSession("C:/ws/.gaea/sessions/a.jsonl"); });
    await flush();
    await flush();
    expect(useStore.getState().meta?.permLevel).toBe("auto"); // 修前：界面仍显示 ask
  });

  it("newSession 失败：提示且不重置界面", async () => {
    const f = facade();
    f.GaeaNewSession = vi.fn(async () => { throw new Error("session boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    const nonceBefore = useStore.getState().sessionNonce;

    await act(async () => { await result.current.newSession(); });

    expect(noticeText()).toContain("新建会话失败");
    expect(useStore.getState().sessionNonce).toBe(nonceBefore); // 未触发 reset
  });

  it("deleteSession 失败：可见化", async () => {
    const f = facade();
    f.GaeaDeleteSession = vi.fn(async () => { throw new Error("del boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();

    await act(async () => { await result.current.deleteSession("s1"); });

    expect(noticeText()).toContain("删除会话失败");
  });

  it("rewind 失败：可见化", async () => {
    const f = facade();
    f.GaeaRewind = vi.fn(async () => { throw new Error("rewind boom"); });
    inject(f);
    const { result } = renderHook(() => useController());
    await flush();
    useComposerInsertStore.setState({ pendingText: null });
    useStore.setState({
      items: [
        { kind: "user", id: "u1", text: "第一轮" },
        { kind: "user", id: "u2", text: "回退后应回到输入框" },
      ],
    });

    await act(async () => { await result.current.rewind(1, "code"); });

    expect(noticeText()).toContain("回退对话失败");
    expect(useComposerInsertStore.getState().pendingText).toBe("回退后应回到输入框");
  });

  it("listSessions 失败：预期降级返回 []，仅记日志不弹窗", async () => {
    const f = facade();
    f.GaeaListSessions = vi.fn(async () => { throw new Error("list boom"); });
    inject(f);
    const lfe = lfeOf(f);
    const { result } = renderHook(() => useController());
    await flush();

    const list = await result.current.listSessions();

    expect(list).toEqual([]);
    expect(lfe).toHaveBeenCalledWith(expect.stringContaining("listSessions"));
    expect(notices()).toHaveLength(0); // 降级路径不弹窗
  });
});
