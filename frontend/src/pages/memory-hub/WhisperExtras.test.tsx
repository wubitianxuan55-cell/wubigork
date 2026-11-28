// WhisperExtras.test.tsx — 聊天记忆库「情节 / 纪念日」两页的行为守卫。
// 情节 / 纪念日相关用例自 gaea/components/memoryhub/WhisperMemoryLibrary.test.tsx
// 迁入（意图不变）；mock 方式沿用原测试：只 mock bridge 的 app，子组件
// （WhisperGraphPanel / EmptyState / antd Modal / antd message）走真实实现。
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { message } from "antd";
import { WhisperExtras } from "./WhisperExtras";

// antd message 的调用 spy（透传真实实现，不替换）：其容器是跨用例常驻的模块级
// 单例，上一条 toast 的 DOM 不会同步清掉，所以「不该提示」一律断言调用、不断言容器文本。
let successSpy: MockInstance;
let errorSpy: MockInstance;

const { memMock, epMock, replayMock, anchorsMock, anchorReplayMock, retellMock, pickDirMock, exportMock, graphMock } = vi.hoisted(() => ({
  // WhisperMemories 属「事实」页（已移交共享浏览组件）：保留 spy 以断言本组件不再调用。
  memMock: vi.fn(),
  epMock: vi.fn(),
  replayMock: vi.fn(),
  anchorsMock: vi.fn(),
  anchorReplayMock: vi.fn(),
  retellMock: vi.fn(),
  pickDirMock: vi.fn(),
  exportMock: vi.fn(),
  graphMock: vi.fn(),
}));

vi.mock("../../gaea/lib/bridge", () => ({
  app: {
    WhisperMemories: memMock,
    WhisperEpisodes: epMock,
    WhisperEpisodeReplay: replayMock,
    WhisperAnchors: anchorsMock,
    WhisperAnchorReplay: anchorReplayMock,
    WhisperMemoryRetell: retellMock,
    PickDirectory: pickDirMock,
    WhisperExportArchive: exportMock,
    WhisperGraphSubgraph: graphMock,
  },
  openExternal: vi.fn(),
}));

const EPISODES = [
  { id: "e1", summary: "深夜一起改 bug 到天亮", dominantEmotion: "兴奋", emotionalIntensity: 0.85, keywords: ["debug", "熬夜"], startTurn: 3, endTurn: 8, createdAt: "2026-08-05T02:00:00+08:00", sourceSessionId: "s1" },
  { id: "e2", summary: "爬山途中的闲聊", dominantEmotion: "平静", emotionalIntensity: 0.4, keywords: ["爬山", "风景"], startTurn: 0, endTurn: 0, createdAt: "2026-08-03T09:30:00+08:00", sourceSessionId: "s2" },
];

const REPLAY = {
  id: "e1",
  summary: "深夜一起改 bug 到天亮",
  dominantEmotion: "兴奋",
  emotionalIntensity: 0.85,
  keywords: ["debug", "熬夜"],
  createdAt: "2026-08-05T02:00:00+08:00",
  sourceSessionId: "s1",
  startTurn: 3,
  endTurn: 8,
  replayable: true,
  dialogue: [
    { turnIndex: 3, role: "user", text: "这个 bug 搞不定了" },
    { turnIndex: 3, role: "assistant", text: "把报错贴给我看看" },
    { turnIndex: 4, role: "user", text: "找到了，是时区问题" },
  ],
};

const ANCHORS = [
  {
    id: "a1",
    anchorDate: "2026-05-20",
    anchorType: "recurring",
    recurrenceRule: "",
    domain: "user_profile",
    summary: "我的生日是 5 月 20 日",
    emotionalValence: 0.4,
    emotionalIntensity: 0.6,
    linkedFactIds: ["factBirthday"],
  },
];

const ANCHOR_REPLAY = {
  anchorId: "a1",
  anchorDate: "2026-05-20",
  anchorType: "recurring",
  domain: "user_profile",
  summary: "我的生日是 5 月 20 日",
  emotionalValence: 0.4,
  emotionalIntensity: 0.6,
  linkedFactSummaries: ["我的生日是 5 月 20 日"],
  replayable: true,
  episodeReplay: {
    id: "epAnchorA",
    summary: "聊到生日那天",
    dominantEmotion: "开心",
    emotionalIntensity: 0.6,
    keywords: ["生日"],
    createdAt: "2026-05-20T20:00:00+08:00",
    sourceSessionId: "s1",
    startTurn: 2,
    endTurn: 4,
    replayable: true,
    dialogue: [
      { turnIndex: 3, role: "user", text: "其实是 5 月 20 日" },
      { turnIndex: 3, role: "assistant", text: "我记下了" },
    ],
  },
};

const EP1 = EPISODES[0].summary;
const EP2 = EPISODES[1].summary;

/** 手动落地的 Promise（控制加载时序）。 */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

/** antd message 静态容器挂在 body 下（模块级单例）：正向断言按本用例独有文案 contains，
 *  容器里可能还留着上一条 toast，所以不能拿它做「没提示」的否定断言。 */
const toastText = () => document.querySelector(".ant-message")?.textContent ?? "";

/** 渲染并等首屏（默认「情节」页）数据落地。 */
async function renderLoaded() {
  render(<WhisperExtras />);
  await screen.findByText(EP1);
}

/** 打开指定情节的详情弹窗，返回 dialog。 */
async function openEpisode(summary: string = EP1): Promise<HTMLElement> {
  await renderLoaded();
  fireEvent.click(screen.getByText(summary));
  return screen.findByRole("dialog");
}

/** 切到「纪念日」页并打开 a1 回放弹窗，返回 dialog。 */
async function openAnchor(): Promise<HTMLElement> {
  await renderLoaded();
  fireEvent.click(screen.getByRole("button", { name: /纪念日/ }));
  await screen.findByText("2026-05-20");
  fireEvent.click(screen.getByText("2026-05-20"));
  return screen.findByRole("dialog");
}

const epTab = () => screen.getByRole("button", { name: /情节/ });
const anchorTab = () => screen.getByRole("button", { name: /纪念日/ });

describe("WhisperExtras 聊天记忆库 · 情节 / 纪念日", () => {
  beforeEach(() => {
    for (const m of [memMock, epMock, replayMock, anchorsMock, anchorReplayMock, retellMock, pickDirMock, exportMock, graphMock]) {
      m.mockReset();
    }
    window.localStorage.clear();
    successSpy = vi.spyOn(message, "success");
    errorSpy = vi.spyOn(message, "error");
    epMock.mockResolvedValue(EPISODES);
    replayMock.mockResolvedValue({ ...REPLAY, dialogue: [], replayable: false });
    anchorsMock.mockResolvedValue(ANCHORS);
    anchorReplayMock.mockResolvedValue({ ...ANCHOR_REPLAY, episodeReplay: undefined, replayable: false });
    retellMock.mockResolvedValue("（mock）那天的雨声、你说话的样子，我都还记得。");
    graphMock.mockResolvedValue({ nodes: [], edges: [] });
  });

  afterEach(() => {
    successSpy.mockRestore();
    errorSpy.mockRestore();
  });

  // ── tab 切换 / 列表 ──────────────────────────────────────────────

  it("默认落在「情节」tab：列出情节（情绪色点 / 强度条 / 关键词 chips / 轮次，v4.416 emoji→色点）", async () => {
    await renderLoaded();

    // 两页 tab 各带条数角标；「事实」页已移交共享浏览组件，本组件不再拉取事实。
    expect(epTab().textContent).toBe("情节2");
    expect(anchorTab().textContent).toBe("纪念日1");
    expect(epTab().className).toContain("bg-bg-elev");
    expect(anchorTab().className).not.toContain("bg-bg-elev");
    expect(screen.queryByRole("button", { name: /^事实/ })).toBeNull();
    expect(memMock).not.toHaveBeenCalled();

    expect(screen.getByText(EP2)).toBeTruthy();
    expect(screen.getByText("兴奋")).toBeTruthy();
    expect(screen.getByText("平静")).toBeTruthy();
    // 强度条（title 带百分比）
    expect(screen.getByTitle("情绪强度 85%")).toBeTruthy();
    expect(screen.getByTitle("情绪强度 40%")).toBeTruthy();
    // 关键词 chips（摘要文本是独立节点，精确匹配只命中 chip 本身）
    expect(screen.getByText("debug")).toBeTruthy();
    expect(screen.getAllByText("爬山").length).toBeGreaterThanOrEqual(1);
    // 轮次标注（仅 startTurn > 0）
    expect(screen.getByText(/第3-8轮/)).toBeTruthy();
    // 未打开详情前不触发回放
    expect(replayMock).not.toHaveBeenCalled();
  });

  it("tab 切换：情节 ↔ 纪念日，列表与搜索占位符随页切换", async () => {
    await renderLoaded();
    expect(screen.getByPlaceholderText("搜索情节…")).toBeTruthy();

    fireEvent.click(anchorTab());

    expect(await screen.findByText("2026-05-20")).toBeTruthy();
    expect(screen.queryByText(EP1)).toBeNull();
    expect(screen.getByPlaceholderText("搜索纪念日…")).toBeTruthy();
    expect(anchorTab().className).toContain("bg-bg-elev");
    expect(epTab().className).not.toContain("bg-bg-elev");

    fireEvent.click(epTab());

    expect(await screen.findByText(EP1)).toBeTruthy();
    expect(screen.queryByText("2026-05-20")).toBeNull();
    expect(screen.getByPlaceholderText("搜索情节…")).toBeTruthy();
    // 切页不重复拉取
    expect(epMock).toHaveBeenCalledTimes(1);
    expect(anchorsMock).toHaveBeenCalledTimes(1);
  });

  it("initialTab=\"anchors\" 直接落在「纪念日」页", async () => {
    render(<WhisperExtras initialTab="anchors" />);

    expect(await screen.findByText("2026-05-20")).toBeTruthy();
    expect(screen.queryByText(EP1)).toBeNull();
    expect(anchorTab().className).toContain("bg-bg-elev");
  });

  it("切到「纪念日」tab 显示时间锚点：日期/类型徽标/摘要/情绪强度", async () => {
    await renderLoaded();
    fireEvent.click(anchorTab());

    expect(await screen.findByText("2026-05-20")).toBeTruthy();
    expect(screen.getByText("周期纪念日")).toBeTruthy();
    expect(screen.getByText("我的生日是 5 月 20 日")).toBeTruthy();
    expect(screen.getByText(/情绪 60%/)).toBeTruthy();
  });

  it("首屏加载中显示「加载中…」，两页数据到齐后才出列表", async () => {
    const ep = deferred<typeof EPISODES>();
    const an = deferred<typeof ANCHORS>();
    epMock.mockReturnValue(ep.promise);
    anchorsMock.mockReturnValue(an.promise);
    render(<WhisperExtras />);

    expect(screen.getByText("加载中…")).toBeTruthy();

    // 只到一页仍是加载态（Promise.all 等齐）
    await act(async () => { an.resolve(ANCHORS); });
    expect(screen.getByText("加载中…")).toBeTruthy();
    expect(screen.queryByText(EP1)).toBeNull();

    await act(async () => { ep.resolve(EPISODES); });
    expect(screen.getByText(EP1)).toBeTruthy();
  });

  it("列表加载失败不吞：原文摆出来并给重试，重试成功后正常显示", async () => {
    epMock.mockRejectedValueOnce(new Error("hermes.db 被占用"));
    anchorsMock.mockRejectedValueOnce(new Error("hermes.db 被占用"));
    render(<WhisperExtras />);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText(/hermes\.db 被占用/)).toBeTruthy();
    expect(screen.queryByText(/暂无情节记忆/)).toBeNull();

    epMock.mockResolvedValueOnce(EPISODES);
    anchorsMock.mockResolvedValueOnce(ANCHORS);
    fireEvent.click(screen.getByRole("button", { name: /重试/ }));
    expect(await screen.findByText(EP1)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("情节为空时展示「暂无情节记忆」空态", async () => {
    epMock.mockResolvedValue([]);
    render(<WhisperExtras />);

    expect(await screen.findByText(/暂无情节记忆/)).toBeTruthy();
  });

  it("纪念日为空时展示「暂无时间锚点」空态", async () => {
    anchorsMock.mockResolvedValue([]);
    await renderLoaded();
    fireEvent.click(anchorTab());

    expect(await screen.findByText(/暂无时间锚点/)).toBeTruthy();
  });

  it("刷新按钮重新拉取情节与纪念日两页列表", async () => {
    await renderLoaded();
    expect(epMock).toHaveBeenCalledTimes(1);
    expect(anchorsMock).toHaveBeenCalledTimes(1);

    epMock.mockResolvedValue([...EPISODES, { ...EPISODES[0], id: "e3", summary: "一起看日出" }]);
    fireEvent.click(screen.getByTitle("刷新"));

    expect(await screen.findByText("一起看日出")).toBeTruthy();
    expect(epMock).toHaveBeenCalledTimes(2);
    expect(anchorsMock).toHaveBeenCalledTimes(2);
  });

  it("搜索框按 summary / 情绪过滤情节", async () => {
    await renderLoaded();
    const input = screen.getByPlaceholderText("搜索情节…");

    // summary 命中
    fireEvent.change(input, { target: { value: "爬山" } });
    expect(screen.getByText(EP2)).toBeTruthy();
    expect(screen.queryByText(EP1)).toBeNull();

    // 情绪命中
    fireEvent.change(input, { target: { value: "兴奋" } });
    expect(screen.getByText(EP1)).toBeTruthy();
    expect(screen.queryByText(EP2)).toBeNull();

    // 清空恢复全量
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByText(EP1)).toBeTruthy();
    expect(screen.getByText(EP2)).toBeTruthy();
  });

  it("搜索框按日期 / 类型标签 / 摘要过滤纪念日，无命中落回空态", async () => {
    await renderLoaded();
    fireEvent.click(anchorTab());
    await screen.findByText("2026-05-20");
    const input = screen.getByPlaceholderText("搜索纪念日…");

    for (const kw of ["2026-05", "周期", "生日"]) {
      fireEvent.change(input, { target: { value: kw } });
      expect(screen.getByText("2026-05-20")).toBeTruthy();
    }

    fireEvent.change(input, { target: { value: "里程碑" } });
    expect(screen.queryByText("2026-05-20")).toBeNull();
    expect(screen.getByText(/暂无时间锚点/)).toBeTruthy();
  });

  // ── 情节详情 / 回放 ──────────────────────────────────────────────

  it("点击情节打开详情 Modal：含 summary 与情绪/强度/关键词/会话", async () => {
    const dialog = await openEpisode();

    expect(dialog.textContent).toContain("情节记忆");
    expect(dialog.textContent).toContain(EP1);
    // 列表中已有「兴奋」，弹窗内又有一份 → 用 dialog 容器断言
    expect(dialog.textContent).toContain("兴奋");
    expect(dialog.textContent).toContain("85%");
    expect(dialog.textContent).toContain("第 3-8 轮");
    expect(dialog.textContent).toContain("debug、熬夜");
    expect(dialog.textContent).toContain("s1");
    expect(replayMock).toHaveBeenCalledTimes(1);
    expect(replayMock).toHaveBeenCalledWith("e1");
  });

  it("点击情节打开详情并回放原始对话（用户/gaea 气泡 + 轮次标注）", async () => {
    replayMock.mockResolvedValue(REPLAY);
    const dialog = await openEpisode();

    expect(dialog.textContent).toContain("回放原始对话");
    expect(await within(dialog).findByText("这个 bug 搞不定了")).toBeTruthy();
    expect(within(dialog).getByText("把报错贴给我看看")).toBeTruthy();
    expect(within(dialog).getByText("找到了，是时区问题")).toBeTruthy();
    // 第 3 轮出现两次（你 + gaea 两行），用 getAllByText
    expect(within(dialog).getAllByText(/第3轮/).length).toBeGreaterThanOrEqual(2);
    expect(replayMock).toHaveBeenCalledWith("e1");
  });

  it("回放进行中显示「正在重建这段记忆…」，重建完成后才出气泡", async () => {
    const rp = deferred<typeof REPLAY>();
    replayMock.mockReturnValue(rp.promise);
    await renderLoaded();
    fireEvent.click(screen.getByText(EP1));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("正在重建这段记忆…")).toBeTruthy();
    expect(within(dialog).queryByText("这个 bug 搞不定了")).toBeNull();

    await act(async () => { rp.resolve(REPLAY); });
    expect(await within(dialog).findByText("这个 bug 搞不定了")).toBeTruthy();
    expect(within(dialog).queryByText("正在重建这段记忆…")).toBeNull();
  });

  it("无原始对话的情节显示摘要回退提示（不可逐字回放）", async () => {
    const dialog = await openEpisode(EP2);

    expect(await within(dialog).findByText(/原始对话已超出保留范围/)).toBeTruthy();
    expect(replayMock).toHaveBeenCalledWith("e2");
  });

  it("回放返回空（后端 null）时显示「暂无可回放的原始对话」", async () => {
    replayMock.mockResolvedValue(null);
    const dialog = await openEpisode();

    expect(await within(dialog).findByText("暂无可回放的原始对话。")).toBeTruthy();
  });

  it("回放失败不吞错：弹窗内显示「回放失败：…」，不落回空态文案", async () => {
    replayMock.mockRejectedValue("hermes.db 已锁");
    const dialog = await openEpisode();

    expect(await within(dialog).findByText("回放失败：hermes.db 已锁")).toBeTruthy();
    expect(within(dialog).queryByText(/原始对话已超出保留范围/)).toBeNull();
    expect(within(dialog).queryByText("暂无可回放的原始对话。")).toBeNull();
  });

  it("关闭详情后再开另一情节：回放按新 ID 重建，不残留上一次对话", async () => {
    replayMock.mockResolvedValue(REPLAY);
    await renderLoaded();
    fireEvent.click(screen.getByText(EP1));
    const first = await screen.findByRole("dialog");
    expect(await within(first).findByText("这个 bug 搞不定了")).toBeTruthy();

    fireEvent.click(within(first).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    replayMock.mockResolvedValue({ ...REPLAY, id: "e2", dialogue: [{ turnIndex: 5, role: "assistant", text: "山顶的风很舒服" }] });
    fireEvent.click(screen.getByText(EP2));
    const second = await screen.findByRole("dialog");
    expect(await within(second).findByText("山顶的风很舒服")).toBeTruthy();
    expect(within(second).queryByText("这个 bug 搞不定了")).toBeNull();
    expect(replayMock.mock.calls.map((c) => c[0])).toEqual(["e1", "e2"]);
  });

  // ── 纪念日详情 / 回放 ────────────────────────────────────────────

  it("点击纪念日打开回放：日期 / 类型徽标 + 锚点摘要 + 关联事实 + 原始对话气泡", async () => {
    anchorReplayMock.mockResolvedValue(ANCHOR_REPLAY);
    const dialog = await openAnchor();

    expect(dialog.textContent).toContain("纪念日回放");
    expect(within(dialog).getByText("2026-05-20")).toBeTruthy();
    expect(within(dialog).getByText("周期纪念日")).toBeTruthy();
    // 锚点摘要正文 + 关联事实 chip 同文案，各一份
    expect(within(dialog).getAllByText("我的生日是 5 月 20 日").length).toBe(2);
    expect(await within(dialog).findByText("回放原始对话")).toBeTruthy();
    expect(within(dialog).getByText("其实是 5 月 20 日")).toBeTruthy();
    expect(within(dialog).getByText("我记下了")).toBeTruthy();
    expect(anchorReplayMock).toHaveBeenCalledTimes(1);
    expect(anchorReplayMock).toHaveBeenCalledWith("a1");
  });

  it("纪念日有关联事实但无可回放情节：显示关联事实 chip +「暂无可回放的原始对话」", async () => {
    // 默认 mock：linkedFactSummaries 仍在、episodeReplay 缺省
    const dialog = await openAnchor();

    // 回放落地后：锚点摘要正文 + 关联事实 chip 同文案，各一份
    expect(await within(dialog).findByText("暂无可回放的原始对话。")).toBeTruthy();
    expect(within(dialog).getAllByText("我的生日是 5 月 20 日").length).toBe(2);
  });

  it("纪念日无关联事实时不渲染 chip 行，仅剩锚点摘要正文", async () => {
    anchorReplayMock.mockResolvedValue({ ...ANCHOR_REPLAY, linkedFactSummaries: [], episodeReplay: undefined, replayable: false });
    const dialog = await openAnchor();

    expect(await within(dialog).findByText("暂无可回放的原始对话。")).toBeTruthy();
    expect(within(dialog).getAllByText("我的生日是 5 月 20 日").length).toBe(1);
  });

  it("纪念日回放失败不吞错：弹窗内显示「回放失败：…」", async () => {
    anchorReplayMock.mockRejectedValue("anchor not found");
    const dialog = await openAnchor();

    expect(await within(dialog).findByText("回放失败：anchor not found")).toBeTruthy();
    expect(within(dialog).queryByText("暂无可回放的原始对话。")).toBeNull();
  });

  // ── 重述 ─────────────────────────────────────────────────────────

  it("情节详情中点击「让 gaea 重述这段记忆」展示 LLM 叙事（kind/id/当前人格）", async () => {
    retellMock.mockResolvedValue("那晚的雨声，我一直记得。");
    const dialog = await openEpisode();

    fireEvent.click(await within(dialog).findByRole("button", { name: /让 gaea 重述这段记忆/ }));

    expect(await within(dialog).findByText("那晚的雨声，我一直记得。")).toBeTruthy();
    expect(retellMock).toHaveBeenCalledTimes(1);
    expect(retellMock).toHaveBeenCalledWith("episode", "e1", "gaea");
  });

  it("纪念日详情中点击重述展示 LLM 叙事（kind/id/当前人格）", async () => {
    retellMock.mockResolvedValue("你的生日，我怎么会忘。");
    const dialog = await openAnchor();

    fireEvent.click(await within(dialog).findByRole("button", { name: /让 gaea 重述这段记忆/ }));

    expect(await within(dialog).findByText("你的生日，我怎么会忘。")).toBeTruthy();
    expect(retellMock).toHaveBeenCalledTimes(1);
    expect(retellMock).toHaveBeenCalledWith("anchor", "a1", "gaea");
  });

  it("重述带当前轻语人格 ID（localStorage gaea_whisper_personality，与聊天页同源）", async () => {
    window.localStorage.setItem("gaea_whisper_personality", "persona-x");
    const dialog = await openEpisode();

    fireEvent.click(await within(dialog).findByRole("button", { name: /让 gaea 重述这段记忆/ }));

    await waitFor(() => expect(retellMock).toHaveBeenCalledWith("episode", "e1", "persona-x"));
  });

  it("重述进行中按钮转「gaea 正在回忆…」并禁用，返回后出叙事", async () => {
    const rt = deferred<string>();
    retellMock.mockReturnValue(rt.promise);
    const dialog = await openEpisode();

    fireEvent.click(await within(dialog).findByRole("button", { name: /让 gaea 重述这段记忆/ }));

    const busy = within(dialog).getByRole("button", { name: /gaea 正在回忆/ });
    expect((busy as HTMLButtonElement).disabled).toBe(true);

    await act(async () => { rt.resolve("那晚的雨声，我一直记得。"); });
    expect(await within(dialog).findByText("那晚的雨声，我一直记得。")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: /让 gaea 重述这段记忆/ })).toBeTruthy();
  });

  it("重述失败不吞错：弹窗内显示「重述失败：…」", async () => {
    retellMock.mockRejectedValue("模型不可用");
    const dialog = await openEpisode();

    fireEvent.click(await within(dialog).findByRole("button", { name: /让 gaea 重述这段记忆/ }));

    expect(await within(dialog).findByText("重述失败：模型不可用")).toBeTruthy();
  });

  // ── 关系图谱 / 导出归档 ───────────────────────────────────────────

  it("「关系图谱」打开 WhisperGraphPanel（带当前人格 ID），关闭后收起", async () => {
    await renderLoaded();
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /关系图谱/ }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("关系图谱");
    const entityInput = within(dialog).getByPlaceholderText("实体名，如「阿黎」");
    fireEvent.change(entityInput, { target: { value: "阿黎" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /查询/ }));
    await waitFor(() => expect(graphMock).toHaveBeenCalledWith("gaea", "阿黎", 1));

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("导出归档：PickDirectory 后调用 WhisperExportArchive(dir) 并提示成功", async () => {
    pickDirMock.mockResolvedValue("/tmp/out");
    exportMock.mockResolvedValue(2);
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: /导出归档/ }));

    await waitFor(() => expect(exportMock).toHaveBeenCalledWith("/tmp/out"));
    // 先选目录、后导出
    expect(pickDirMock).toHaveBeenCalledTimes(1);
    expect(pickDirMock.mock.invocationCallOrder[0]).toBeLessThan(exportMock.mock.invocationCallOrder[0]);
    expect(successSpy).toHaveBeenCalledWith("已导出 2 个 Markdown 档案到 /tmp/out");
    expect(errorSpy).not.toHaveBeenCalled();
    // toast 走真实渲染（antd message 静态容器）
    await waitFor(() => expect(toastText()).toContain("已导出 2 个 Markdown 档案到 /tmp/out"));
  });

  it("导出归档：目录对话框取消（返回空串）时不导出、不提示", async () => {
    pickDirMock.mockResolvedValue("");
    exportMock.mockResolvedValue(2);
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: /导出归档/ }));

    await waitFor(() => expect(pickDirMock).toHaveBeenCalledTimes(1));
    // 等 PickDirectory 的 Promise 落地（宏任务一跳）后再断言「什么都没发生」
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(exportMock).not.toHaveBeenCalled();
    expect(successSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("导出归档：导出报错提示「导出失败: …」，不出成功提示", async () => {
    pickDirMock.mockResolvedValue("/tmp/out");
    exportMock.mockRejectedValue("磁盘已满");
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: /导出归档/ }));

    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith("导出失败: 磁盘已满"));
    expect(successSpy).not.toHaveBeenCalled();
    await waitFor(() => expect(toastText()).toContain("导出失败: 磁盘已满"));
  });
});
