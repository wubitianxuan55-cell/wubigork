import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { createElement } from "react";
import { FilePreview } from "./FilePreview";
import { ToastProvider } from "./Toast";
import { LocaleProvider } from "../lib/i18n";
import type { PreviewResult } from "../lib/types";

vi.mock("./CodeEditor.tsx", () => ({
  CodeEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (next: string) => void;
  }) => createElement("textarea", {
    "aria-label": "文本编辑",
    value,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  }),
}));

const mocks = vi.hoisted(() => ({
  preview: null as PreviewResult | null,
  writeFile: vi.fn(async (_rel: string, _content: string) => {}),
  writeWorkspaceFile: vi.fn(async (rel: string, content: string, _mtimeMs: number) => ({
    path: rel,
    size: content.length,
    mtimeMs: Date.now(),
  })),
  readText: vi.fn(async (rel: string) => ({
    path: rel,
    text: "完整内容",
    size: 12,
    mtimeMs: 0,
    encoding: "utf-8",
    eol: "lf" as const,
  })),
  readPage: vi.fn(async (rel: string, offset: number) => ({
    path: rel,
    text: "第一页\n",
    offset,
    nextOffset: 128,
    size: 256,
    encoding: "utf-8",
    eol: "lf" as const,
    eof: false,
  })),
  previewCall: vi.fn(async (_rel: string): Promise<PreviewResult> => mocks.preview ?? emptyPreview()),
}));

const sidebarHostState = vi.hoisted(() => ({
  current: null as null | Record<string, unknown>,
}));

vi.mock("../betterSidebar/host", () => ({
  useSidebarHost: () => sidebarHostState.current ?? {
    host: undefined,
    loading: false,
    failure: undefined,
  },
}));

function emptyPreview(): PreviewResult {
  return { path: "", name: "", ext: "", size: 0, kind: "text", body: "", dataUrl: "", error: "" };
}

vi.mock("../lib/bridge", () => ({
  app: {
    Preview: (rel: string) => mocks.previewCall(rel),
    WriteFile: (rel: string, content: string) => mocks.writeFile(rel, content),
    GaeaReadTextFile: (rel: string) => mocks.readText(rel),
    GaeaWriteWorkspaceFile: (rel: string, content: string, mtimeMs: number) => mocks.writeWorkspaceFile(rel, content, mtimeMs),
    GaeaReadFilePage: (rel: string, offset: number) => mocks.readPage(rel, offset),
    RevealWorkspacePath: async () => {},
    OpenWorkspacePath: async () => {},
  },
  onEvent: () => () => {},
}));

const wrap = (node: React.ReactNode) => <ToastProvider>{node}</ToastProvider>;

function markdownPreview(over: Partial<PreviewResult> = {}): PreviewResult {
  return {
    path: "notes/a.md",
    name: "a.md",
    ext: ".md",
    size: 12,
    kind: "markdown",
    body: "旧内容",
    dataUrl: "",
    error: "",
    ...over,
  };
}

beforeEach(() => {
  sidebarHostState.current = null;
  mocks.preview = markdownPreview();
  mocks.writeFile.mockClear();
  mocks.writeWorkspaceFile.mockClear();
  mocks.readText.mockClear();
  mocks.readPage.mockClear();
  mocks.previewCall.mockClear();
  mocks.previewCall.mockImplementation(async (_rel: string) => mocks.preview ?? emptyPreview());
});

describe("FilePreview 上游插件优先", () => {
  it("Office 文件默认直接渲染 DSH 插件，不再先请求 Gaea 原生预览", async () => {
    const ensure = vi.fn(async () => {});
    const component = () => createElement("div", { "data-testid": "upstream-office" }, "DSH Office");
    sidebarHostState.current = {
      host: {
        activation: {
          ctx: {},
          sidebarRight: {
            mounted: {
              subscribe: () => () => {},
              getSnapshot: () => "session-1",
            },
          },
          previewPlugins: {
            enabled: true,
            ensure,
            descriptorFor: () => ({
              id: "xlsx",
              exts: ["xlsx"],
              fetchStrategy: "mediaUrl",
              component,
            }),
            failureOf: () => undefined,
          },
        },
      },
      loading: false,
      failure: undefined,
    };

    render(wrap(<FilePreview relPath="exports/清单.xlsx" onClose={() => {}} />));

    expect(await screen.findByTestId("upstream-office")).toBeTruthy();
    expect(ensure).toHaveBeenCalledWith("office");
    expect(mocks.previewCall).not.toHaveBeenCalled();
    expect(screen.queryByTestId("preview-plugin-toggle")).toBeNull();
  });

  it("Office 插件不可用时不回退 Gaea 手写预览", async () => {
    render(wrap(<FilePreview relPath="exports/清单.xlsx" onClose={() => {}} />));

    expect(await screen.findByText("Office Preview 插件未能载入")).toBeTruthy();
    expect(screen.queryByText("切回 Gaea 原生预览")).toBeNull();
    expect(mocks.previewCall).not.toHaveBeenCalled();
  });

  it("PDF 默认使用浏览器原生 PDF 视图，保留字体、矢量与分页", async () => {
    sidebarHostState.current = {
      host: {
        activation: {
          ctx: {},
          sidebarRight: {
            mounted: {
              subscribe: () => () => {},
              getSnapshot: () => "session-1",
            },
          },
          previewPlugins: { enabled: false },
        },
      },
      loading: false,
      failure: undefined,
    };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(4),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const createObjectURL = vi.fn(() => "blob:pdf-test");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });

    const { container, unmount } = render(
      wrap(<FilePreview relPath="reports/方案.pdf" onClose={() => {}} />),
    );

    await waitFor(() => expect(container.querySelector('iframe[title="方案.pdf"]')).toBeTruthy());
    expect(container.querySelector('iframe[title="方案.pdf"]')?.getAttribute("src")).toBe("blob:pdf-test");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(mocks.previewCall).not.toHaveBeenCalled();
    unmount();
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith("blob:pdf-test"));
  });
});

describe("FilePreview 工作区内联编辑（C5）", () => {
  it("文本/markdown 预览显示「编辑」按钮，图片预览不显示", async () => {
    const { rerender } = render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    expect(await screen.findByText("旧内容")).toBeTruthy();
    expect(screen.getByText("编辑")).toBeTruthy();

    mocks.preview = { ...markdownPreview(), kind: "image", dataUrl: "data:image/png;base64,x", body: "" };
    rerender(wrap(<FilePreview relPath="pic.png" onClose={() => {}} />));
    await waitFor(() => expect(screen.queryByText("编辑")).toBeNull());
  });

  it(".doc/.xls/.pdf 的转换 markdown 不提供编辑（写回会覆盖原二进制文件）", async () => {
    for (const path of ["交付/报告.doc", "台账.xls", "方案.pdf"]) {
      const { unmount } = render(wrap(<FilePreview relPath={path} onClose={() => {}} />));
      expect(await screen.findByText("旧内容")).toBeTruthy();
      expect(screen.queryByText("编辑")).toBeNull();
      unmount();
    }
  });

  it("截断的预览通过完整读取进入编辑，不拿截断正文写回", async () => {
    mocks.preview = { ...markdownPreview(), truncated: true, size: 5 * 1024 * 1024 };
    render(wrap(<FilePreview relPath="big.md" onClose={() => {}} />));
    await screen.findByText("旧内容");
    fireEvent.click(screen.getByText("编辑"));
    expect(await screen.findByLabelText("文本编辑")).toBeTruthy();
    await waitFor(() => expect(mocks.readText).toHaveBeenCalledWith("big.md"));
    expect((screen.getByLabelText("文本编辑") as HTMLTextAreaElement).value).toBe("完整内容");
  });

  it("进入编辑 → 修改显示脏标记 → 保存调用 WriteFile 并刷新预览", async () => {
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");

    fireEvent.click(screen.getByText("编辑"));
    const textarea = await screen.findByLabelText("文本编辑");
    fireEvent.change(textarea, { target: { value: "新内容\n第二行" } });
    expect(document.querySelector(".bg-amber-400")).toBeTruthy(); // 脏标记

    // 保存时后端会重读文件 → mock 预置保存后的内容
    mocks.preview = { ...markdownPreview(), body: "新内容\n第二行" };
    fireEvent.click(screen.getByText("保存"));
    await waitFor(() => expect(mocks.writeFile).toHaveBeenCalledWith("notes/a.md", "新内容\n第二行"));
    // 保存后脏标记消失（仍停留在编辑器），预览已重读
    await waitFor(() => expect(document.querySelector(".bg-amber-400")).toBeNull());
    expect(screen.getByLabelText("文本编辑")).toBeTruthy();
  });

  it("有 mtime 基线时保存走 GaeaWriteWorkspaceFile（外部改动会被后端拦下）", async () => {
    mocks.preview = markdownPreview({ mtimeMs: 123 });
    mocks.readText.mockResolvedValueOnce({
      path: "notes/a.md",
      text: "旧内容",
      size: 12,
      mtimeMs: 123,
      encoding: "utf-8",
      eol: "lf",
    });
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");
    fireEvent.click(screen.getByText("编辑"));
    const textarea = await screen.findByLabelText("文本编辑");
    fireEvent.change(textarea, { target: { value: "并发安全内容" } });
    fireEvent.click(screen.getByText("保存"));
    await waitFor(() =>
      expect(mocks.writeWorkspaceFile).toHaveBeenCalledWith("notes/a.md", "并发安全内容", 123),
    );
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });

  it("脏状态下取消编辑弹内联确认，确认后退出编辑", async () => {
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");

    fireEvent.click(screen.getByText("编辑"));
    const textarea = await screen.findByLabelText("文本编辑");
    fireEvent.change(textarea, { target: { value: "改了一半" } });

    fireEvent.click(screen.getByText("取消"));
    expect(await screen.findByText(/有未保存的修改/)).toBeTruthy();
    fireEvent.click(screen.getByText("放弃修改"));
    await waitFor(() => expect(screen.queryByLabelText("文本编辑")).toBeNull());
  });

  it("Ctrl+S 触发保存", async () => {
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");

    fireEvent.click(screen.getByText("编辑"));
    const textarea = await screen.findByLabelText("文本编辑");
    fireEvent.change(textarea, { target: { value: "Ctrl+S 保存内容" } });

    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    await waitFor(() => expect(mocks.writeFile).toHaveBeenCalledWith("notes/a.md", "Ctrl+S 保存内容"));
  });
});

// v4.25 A3 右栏编辑器 tab 嵌入式渲染：embedded 只收窄头部（文件名由 tab 条
// 展示），预览/编辑能力原样保留；默认 false 行为完全不变（上方用例即回归）。
describe("FilePreview 嵌入式渲染（v4.25 A3 embedded）", () => {
  it("embedded：隐藏头部文件名，预览内容与编辑按钮保留", async () => {
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} embedded />));
    expect(await screen.findByText("旧内容")).toBeTruthy();
    expect(screen.queryByText("a.md")).toBeNull(); // 头部文件名不重复展示
    expect(screen.getByText("编辑")).toBeTruthy(); // 编辑能力保留
    expect(screen.getByTitle("在外部程序中打开")).toBeTruthy(); // 操作区保留
  });

  it("v4.29 化繁为简：打开/定位按钮图标化（无文字，title/aria-label 保留），编辑文字保留", async () => {
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");
    const openBtn = screen.getByTitle("在外部程序中打开");
    expect(openBtn.textContent).toBe(""); // 图标化：不再占文字宽度
    expect(openBtn.getAttribute("aria-label")).toBe("在外部程序中打开");
    expect(screen.getByTitle("在文件管理器中定位").textContent).toBe("");
    expect(screen.getByText("编辑")).toBeTruthy(); // 状态语义动作保留文字
  });

  it("默认（非 embedded）：头部文件名照常展示（向后兼容）", async () => {
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");
    expect(screen.getByText("a.md")).toBeTruthy();
  });

  it("v4.30 预览两档：不传 onToggleMaximize 时不渲染按钮（向后兼容）", async () => {
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");
    expect(screen.queryByTitle("最大化预览（占满可用宽度）")).toBeNull();
    expect(screen.queryByTitle("还原半幅（占当前宽度）")).toBeNull();
  });

  it("v4.30 预览两档：半幅态显示「最大化」按钮，点击回调；最大化态切换为「还原」", async () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} maximized={false} onToggleMaximize={onToggle} />),
    );
    await screen.findByText("旧内容");
    const maxBtn = screen.getByTitle("最大化预览（占满可用宽度）");
    expect(maxBtn.getAttribute("aria-label")).toBe("最大化预览");
    fireEvent.click(maxBtn);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(
      wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} maximized onToggleMaximize={onToggle} />),
    );
    expect(screen.getByTitle("还原半幅（占当前宽度）")).toBeTruthy();
    expect(screen.queryByTitle("最大化预览（占满可用宽度）")).toBeNull();
  });
});

describe("FilePreview HTML 沙箱预览（1c）", () => {
  function htmlPreview(over: Partial<PreviewResult> = {}): PreviewResult {
    return {
      path: "reports/r.html",
      name: "r.html",
      ext: ".html",
      size: 120,
      kind: "html",
      body: "<html><body><h1>季报</h1></body></html>",
      dataUrl: "",
      error: "",
      ...over,
    };
  }

  beforeEach(() => {
    mocks.preview = htmlPreview();
  });

  it("kind=html 渲染沙箱 iframe（无同源 + 原文 srcDoc）与沙箱标注条", async () => {
    render(wrap(<FilePreview relPath="reports/r.html" onClose={() => {}} />));
    const iframe = await screen.findByTestId("sandboxed-html");
    expect(iframe.getAttribute("sandbox")).toBe("allow-scripts");
    // 无 allow-same-origin：通过属性串断言（Chromium csp 属性经 attribute 落 DOM）
    expect(iframe.getAttribute("csp")).toContain("default-src 'none'");
    expect(iframe.getAttribute("srcdoc")).toContain("<h1>季报</h1>");
    expect(screen.getByTestId("sandbox-html-note")).toBeTruthy();
  });

  it("截断的 html 显示截断提示", async () => {
    mocks.preview = htmlPreview({ truncated: true });
    render(wrap(<FilePreview relPath="reports/r.html" onClose={() => {}} />));
    await screen.findByTestId("sandboxed-html");
    expect(screen.getByText(/预览已截断/)).toBeTruthy();
  });
});

describe("FilePreview markdown 导图视图（M1）", () => {
  beforeEach(() => {
    localStorage.removeItem("gaea.preview.mdView");
  });

  it("markdown 预览出现文档/导图切换；点导图渲染交互节点，可切回", async () => {
    mocks.preview = markdownPreview({ body: "# 标题\n- 甲\n- 乙\n" });
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("标题");
    fireEvent.click(screen.getByTestId("md-view-mindmap"));
    expect(await screen.findByTestId("mind-map")).toBeTruthy();
    expect(screen.getByText("甲")).toBeTruthy();
    // 编辑能力保留红线：导图态「编辑」入口常驻（点击进文本编辑器）
    expect(screen.getByText("编辑")).toBeTruthy();
    fireEvent.click(screen.getByTestId("md-view-doc"));
    await waitFor(() => expect(screen.queryByTestId("mind-map")).toBeNull());
  });

  it("导图偏好持久化：切到导图后重挂载仍为导图态", async () => {
    mocks.preview = markdownPreview({ body: "# 标题\n- 甲\n" });
    const { unmount } = render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("标题");
    fireEvent.click(screen.getByTestId("md-view-mindmap"));
    expect(await screen.findByTestId("mind-map")).toBeTruthy();
    unmount();
    render(wrap(<FilePreview relPath="notes/b.md" onClose={() => {}} />));
    await waitFor(() => expect(screen.queryByTestId("mind-map")).not.toBeNull());
    localStorage.removeItem("gaea.preview.mdView");
  });

  it("text 等非 markdown 文件不显示视图切换", async () => {
    mocks.preview = { ...markdownPreview(), kind: "text" };
    render(wrap(<FilePreview relPath="notes/a.txt" onClose={() => {}} />));
    await screen.findByText("旧内容");
    expect(screen.queryByTestId("md-view-mindmap")).toBeNull();
  });
});

describe("FilePreview F3 文档阅读增强", () => {
  it("JSONL 文件渲染记录卡，而不是整段原始 JSON 文本", async () => {
    mocks.preview = {
      ...markdownPreview(),
      path: "logs/events.jsonl",
      name: "events.jsonl",
      ext: ".jsonl",
      kind: "text",
      body: '{"type":"event","status":"ok"}\n{bad}\n',
    };
    render(wrap(<FilePreview relPath="logs/events.jsonl" onClose={() => {}} />));
    expect(await screen.findByTestId("jsonl-preview")).toBeTruthy();
    expect(screen.getByText(/type: event/)).toBeTruthy();
    expect(screen.getByText("无效 JSON")).toBeTruthy();
  });

  it("Markdown 文档视图生成可跳转目录", async () => {
    mocks.preview = markdownPreview({
      body: "# 总览\n\n正文\n\n## 安装\n\n步骤\n\n### 验证\n\n结果",
    });
    render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    expect(await screen.findByTestId("markdown-toc")).toBeTruthy();
    expect(screen.getByRole("button", { name: /目录 · 3/ })).toBeTruthy();
  });
});

// U4 写后预览实时跟随（docs/gaea-u4-render-evidence-inventory-2026-09.md §3）：
// reloadSignal 递增（App 从 office 写类工具成功回执派生，800ms 防抖后递增
// paneTabs.reloadTicks）→ 静默重读 app.Preview：不重挂、不进 loading、滚动位
// 保持；编辑态跳过（绝不拿旧草稿覆盖 agent 新写入的内容）；未接线调用方
// （不传 reloadSignal）行为完全不变。
describe("FilePreview U4 写后预览实时跟随（reloadSignal 静默重载）", () => {
  it("reloadSignal 递增 → 重读 app.Preview、内容更新并亮「已自动刷新」徽标", async () => {
    const { rerender } = render(
      wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={0} />),
    );
    await screen.findByText("旧内容");
    expect(mocks.previewCall).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("office-auto-refreshed")).toBeNull();

    mocks.preview = markdownPreview({ body: "新内容", size: 15 });
    rerender(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={1} />));
    expect(await screen.findByText("新内容")).toBeTruthy();
    expect(mocks.previewCall).toHaveBeenCalledTimes(2); // 静默重读恰好一次
    expect(screen.getByTestId("office-auto-refreshed")).toBeTruthy();
    // 刷新是内容更新而非重新打开：无 loading 占位（旧内容被新内容原位替换）
    expect(screen.queryByText("加载中…")).toBeNull();
  });

  it("同序号重渲染不重读（reloadSignal 未变 = 无新信号）", async () => {
    const { rerender } = render(
      wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={3} />),
    );
    await screen.findByText("旧内容");
    expect(mocks.previewCall).toHaveBeenCalledTimes(1);
    rerender(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={3} />));
    await act(async () => { await Promise.resolve(); });
    expect(mocks.previewCall).toHaveBeenCalledTimes(1);
  });

  it("编辑态跳过刷新（不打断输入，退出后下一次信号仍跟随）", async () => {
    const { rerender } = render(
      wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={0} />),
    );
    await screen.findByText("旧内容");
    fireEvent.click(screen.getByText("编辑")); // 进入编辑态
    mocks.preview = markdownPreview({ body: "新内容" });
    rerender(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={1} />));
    await act(async () => { await Promise.resolve(); });
    expect(mocks.previewCall).toHaveBeenCalledTimes(1); // 编辑中不重读
    expect(screen.queryByTestId("office-auto-refreshed")).toBeNull();
  });

  it("未接线（reloadSignal 缺省）行为不变：重渲染不触发额外重读", async () => {
    const { rerender } = render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");
    expect(mocks.previewCall).toHaveBeenCalledTimes(1);
    rerender(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await act(async () => { await Promise.resolve(); });
    expect(mocks.previewCall).toHaveBeenCalledTimes(1);
  });
});

// ── 瘦身 P2 刀2 补验（审计 G-5）：.gsched.json 在办公文件面走进度计划摘要卡 ──
// 分发核心 = isScheduleFilePath + parseSchedSummary（FilePreview.tsx:618-627），
// 既有组件级测试只到 ScheduleFileCard.test.tsx，本用例锁「分发」本身。
// 合法 .gsched JSON → sched-file-card 渲染；坏 JSON → 回落 <pre> 文本视图。
// 注意：ScheduleFileCard 内部 useT()（gdata/i18n），此处需 LocaleProvider 包裹
//（同 ScheduleFileCard.test.tsx:44 先例；FilePreview 主测试其他分支不触发）。
describe("FilePreview .gsched 分发（瘦身刀2 补验 G-5）", () => {
  const wrapSched = (node: React.ReactNode) => (
    <LocaleProvider>
      <ToastProvider>{node}</ToastProvider>
    </LocaleProvider>
  );
  const gschedPreview: PreviewResult = {
    path: "进度计划/当前计划.gsched.json",
    name: "当前计划.gsched.json",
    ext: ".gsched.json",
    size: 100,
    kind: "text",
    body: JSON.stringify({
      startDate: "2026-01-05", // 周一；parseSchedSummary 要求 YYYY-MM-DD 才出 hasSchedule
      tasks: [{ id: "t1", name: "开挖", duration: 5, level: 1 }],
      links: [],
      meta: {},
    }),
    dataUrl: "",
    error: "",
  };

  beforeEach(() => {
    mocks.preview = gschedPreview;
  });

  it("合法 .gsched.json → 摘要卡（sched-file-card）出现，不吐 JSON 原文", async () => {
    render(wrapSched(<FilePreview relPath="进度计划/当前计划.gsched.json" onClose={() => {}} />));
    const card = await screen.findByTestId("sched-file-card");
    expect(card).toBeTruthy();
    expect(screen.queryByText((_, el) => el?.textContent === gschedPreview.body)).toBeNull();
    expect(mocks.previewCall).toHaveBeenCalledWith("进度计划/当前计划.gsched.json");
  });

  it("坏 JSON body → 回落原始文本视图（宁回落勿误报）", async () => {
    mocks.preview = { ...gschedPreview, body: "not a valid project json" };
    render(wrapSched(<FilePreview relPath="进度计划/当前计划.gsched.json" onClose={() => {}} />));
    await screen.findByText(/not a valid project json/);
    expect(screen.queryByTestId("sched-file-card")).toBeNull();
  });
});

describe("FilePreview 换文件滚动回顶", () => {
  // 外层滚动容器（markdown/text/image/html/error 共用）选择器：容器唯一带
  // flex-1 + overflow-auto 组合（见 FilePreview 内容区）。
  const scrollerOf = (container: HTMLElement) =>
    container.querySelector("div.flex-1.overflow-auto") as HTMLElement;

  it("换文件（relPath 变化）滚动容器强制归零，不等加载完成", async () => {
    const { rerender, container } = render(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} />));
    await screen.findByText("旧内容");
    const scroller = scrollerOf(container);
    expect(scroller).toBeTruthy();
    scroller.scrollTop = 500;

    mocks.preview = markdownPreview({ path: "notes/b.md", name: "b.md", body: "下一份" });
    rerender(wrap(<FilePreview relPath="notes/b.md" onClose={() => {}} />));
    expect(scroller.scrollTop).toBe(0); // effect 同步归零
    expect(await screen.findByText("下一份")).toBeTruthy();
  });

  it("原地静默刷新（reloadSignal）保持滚动位 —— 归零只属换文件，U4 语义不变", async () => {
    const { rerender, container } = render(
      wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={0} />),
    );
    await screen.findByText("旧内容");
    const scroller = scrollerOf(container);
    scroller.scrollTop = 400;

    mocks.preview = markdownPreview({ body: "新内容" });
    rerender(wrap(<FilePreview relPath="notes/a.md" onClose={() => {}} reloadSignal={1} />));
    expect(await screen.findByText("新内容")).toBeTruthy();
    expect(scroller.scrollTop).toBe(400);
  });
});
