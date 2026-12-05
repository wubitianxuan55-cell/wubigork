import { beforeEach, describe, expect, it } from "vitest";
import { resetPaneTabsForTest, sanitizePaneTabsSnapshot, usePaneTabsStore } from "./paneTabs";
import { clearRecentFilesForTest, loadRecentFiles } from "./recentFiles";

beforeEach(() => {
  resetPaneTabsForTest();
  clearRecentFilesForTest();
});

// v4.439 修复「首页最近文档不更新」：pane 文件页签 = 资源管理器/产物/变更/Git
// 行内打开的统一入口，打开即记 lib/recentFiles 单源（首页卡片订阅同一事件）。
describe("paneTabs 打开文件即记最近文档（v4.439）", () => {
  it("openFile 记入最近文档（路径 + 文件名，置顶）", () => {
    usePaneTabsStore.getState().openFile("docs/方案.docx", "方案.docx");
    const recent = loadRecentFiles();
    expect(recent).toHaveLength(1);
    expect(recent[0]).toMatchObject({ path: "docs/方案.docx", name: "方案.docx", isDir: false });
  });

  it("重复打开同一文件 → 去重置顶，不产生重复条目", () => {
    const api = usePaneTabsStore.getState();
    api.openFile("a.md", "a.md");
    api.openFile("b.md", "b.md");
    usePaneTabsStore.getState().openFile("a.md", "a.md");
    expect(loadRecentFiles().map((e) => e.path)).toEqual(["a.md", "b.md"]);
  });

  it("空路径：不入最近文档（也不开 tab）", () => {
    usePaneTabsStore.getState().openFile("", "");
    expect(loadRecentFiles()).toEqual([]);
  });
});

describe("paneTabs 右栏 pane tab 状态机（对标 better-sidebar）", () => {
  it("初始为空 = 欢迎卡片态", () => {
    const s = usePaneTabsStore.getState();
    expect(s.tabs).toEqual([]);
    expect(s.active).toBeNull();
    expect(s.splitOpen).toBe(false);
    expect(s.splitTabs).toEqual([]);
    expect(s.fullscreen).toBe(false);
  });

  it("点「文件」卡片 → 生成一个视图 tab（不是常驻）", () => {
    usePaneTabsStore.getState().openView("files", "文件");
    const s = usePaneTabsStore.getState();
    expect(s.tabs).toEqual([{ id: "view:files", kind: "view", viewId: "files", title: "文件" }]);
    expect(s.active).toBe("view:files");
  });

  it("再次开同一视图 → 去重聚焦，不新增 tab", () => {
    const api = usePaneTabsStore.getState();
    api.openView("files", "文件");
    api.openView("browser", "浏览器");
    api.openView("files", "文件");
    const s = usePaneTabsStore.getState();
    expect(s.tabs).toHaveLength(2);
    expect(s.active).toBe("view:files");
  });

  it("资源管理器内点文件 → 新增一个文件 tab，两个 tab 并存", () => {
    const api = usePaneTabsStore.getState();
    api.openView("files", "文件");
    api.openFile("README.md", "README.md");
    const s = usePaneTabsStore.getState();
    expect(s.tabs.map((t) => t.id)).toEqual(["view:files", "file:README.md"]);
    expect(s.active).toBe("file:README.md");
  });

  it("打开已开文件 → 去重聚焦", () => {
    const api = usePaneTabsStore.getState();
    api.openFile("a.md", "a.md");
    api.openFile("b.md", "b.md");
    api.openFile("a.md", "a.md");
    const s = usePaneTabsStore.getState();
    expect(s.tabs.map((t) => t.id)).toEqual(["file:a.md", "file:b.md"]);
    expect(s.active).toBe("file:a.md");
  });

  it("关闭激活 tab：先右邻；末位取左邻", () => {
    const api = usePaneTabsStore.getState();
    api.openFile("a.md", "a.md");
    api.openFile("b.md", "b.md");
    api.openFile("c.md", "c.md");
    api.activate("file:b.md");
    api.close("file:b.md");
    expect(usePaneTabsStore.getState().active).toBe("file:c.md");

    api.activate("file:c.md");
    api.close("file:c.md");
    expect(usePaneTabsStore.getState().active).toBe("file:a.md");
  });

  it("关闭全部 tab → 回到欢迎卡片态", () => {
    const api = usePaneTabsStore.getState();
    api.openView("files", "文件");
    api.openFile("README.md", "README.md");
    api.close("file:README.md");
    api.close("view:files");
    const s = usePaneTabsStore.getState();
    expect(s.tabs).toEqual([]);
    expect(s.active).toBeNull();
  });

  it("按会话持久化：切走再切回恢复该会话的 tabs", () => {
    const api = usePaneTabsStore.getState();
    api.setSessionKey("sess-1");
    api.openView("files", "文件");
    api.openFile("README.md", "README.md");
    api.setSessionKey(null);
    expect(usePaneTabsStore.getState().tabs).toEqual([]);
    api.setSessionKey("sess-1");
    const s = usePaneTabsStore.getState();
    expect(s.tabs.map((t) => t.id)).toEqual(["view:files", "file:README.md"]);
    expect(s.active).toBe("file:README.md");
  });
});

// ── U4 写后预览实时跟随：reloadTicks 刷新总线（pane 文件 tab 与主区大预览共用）──
describe("paneTabs reloadTicks 写后预览刷新总线（U4）", () => {
  it("requestReload 递增对应路径序号；未刷过的路径取 0", () => {
    expect(usePaneTabsStore.getState().reloadTicks["docs/a.docx"] ?? 0).toBe(0);
    usePaneTabsStore.getState().requestReload("docs/a.docx");
    usePaneTabsStore.getState().requestReload("docs/a.docx");
    // zustand getState 是快照：断言前重取最新 state
    expect(usePaneTabsStore.getState().reloadTicks["docs/a.docx"]).toBe(2);
  });

  it("键走归一口径：反斜杠/大小写不同的同一文件命中同一序号", () => {
    usePaneTabsStore.getState().requestReload("Docs\\报告.DOCX");
    expect(usePaneTabsStore.getState().reloadTicks["docs/报告.docx"]).toBe(1);
  });

  it("空路径不动作", () => {
    usePaneTabsStore.getState().requestReload("");
    expect(usePaneTabsStore.getState().reloadTicks).toEqual({});
  });

  it("会话切换清空刷新序号（瞬态不跨会话、不落盘）", () => {
    usePaneTabsStore.getState().setSessionKey("sess-1");
    usePaneTabsStore.getState().requestReload("a.docx");
    expect(Object.keys(usePaneTabsStore.getState().reloadTicks).length).toBe(1);
    usePaneTabsStore.getState().setSessionKey("sess-2");
    expect(usePaneTabsStore.getState().reloadTicks).toEqual({});
  });
});

describe("paneTabs 双格分栏与全屏（对齐 DSH）", () => {
  it("分栏把当前 active 页移到右格，后续新页跟随焦点格", () => {
    const api = usePaneTabsStore.getState();
    api.openView("files", "文件");
    api.openView("deliverables", "产物");
    api.activate("view:files");
    expect(api.splitPane()).toBe(true);

    let s = usePaneTabsStore.getState();
    expect(s.splitOpen).toBe(true);
    expect(s.focusedPane).toBe("secondary");
    expect(s.tabs.map((tab) => tab.id)).toEqual(["view:deliverables"]);
    expect(s.splitTabs.map((tab) => tab.id)).toEqual(["view:files"]);
    expect(s.splitActive).toBe("view:files");

    usePaneTabsStore.getState().openView("browser", "浏览器");
    s = usePaneTabsStore.getState();
    expect(s.splitTabs.map((tab) => tab.id)).toEqual(["view:files", "view:browser"]);
    expect(s.splitActive).toBe("view:browser");

    s.focusPane("primary");
    usePaneTabsStore.getState().openView("ui", "交互面板");
    s = usePaneTabsStore.getState();
    expect(s.tabs.map((tab) => tab.id)).toEqual(["view:deliverables", "view:ui"]);
    expect(s.active).toBe("view:ui");
  });

  it("合并分栏把右格页接回左格，全屏状态独立保持", () => {
    const api = usePaneTabsStore.getState();
    api.openView("files", "文件");
    api.openView("ui", "交互面板");
    api.splitPane();
    api.setFullscreen(true);
    usePaneTabsStore.getState().mergeSplit();
    const s = usePaneTabsStore.getState();
    expect(s.splitOpen).toBe(false);
    expect(s.splitTabs).toEqual([]);
    expect(s.tabs.map((tab) => tab.id)).toEqual(["view:files", "view:ui"]);
    expect(s.fullscreen).toBe(true);
    s.setFullscreen(false);
    expect(usePaneTabsStore.getState().fullscreen).toBe(false);
  });

  it("分栏比例限制在 20%–80%，随会话快照持久化", () => {
    const api = usePaneTabsStore.getState();
    api.setSessionKey("split-session");
    api.openView("files", "文件");
    api.splitPane();
    usePaneTabsStore.getState().setSplitRatio(0.05);
    expect(usePaneTabsStore.getState().splitRatio).toBe(0.2);
    usePaneTabsStore.getState().setFullscreen(true);
    usePaneTabsStore.getState().setSessionKey("other");
    usePaneTabsStore.getState().setSessionKey("split-session");
    const s = usePaneTabsStore.getState();
    expect(s.splitOpen).toBe(true);
    expect(s.splitTabs.map((tab) => tab.id)).toEqual(["view:files"]);
    expect(s.splitRatio).toBe(0.2);
    expect(s.fullscreen).toBe(true);
  });
});

describe("paneTabs 文件树改名/删除调解（Go 工作台）", () => {
  it("文件改名同步 tab id/path/title 与刷新键", () => {
    const api = usePaneTabsStore.getState();
    api.openFile("docs/a.md", "a.md");
    api.requestReload("docs/a.md");
    api.renamePath("docs/a.md", "docs/b.md");
    const s = usePaneTabsStore.getState();
    expect(s.tabs).toMatchObject([{ id: "file:docs/b.md", path: "docs/b.md", title: "b.md" }]);
    expect(s.active).toBe("file:docs/b.md");
    expect(s.reloadTicks["docs/b.md"]).toBe(1);
    expect(s.reloadTicks["docs/a.md"]).toBeUndefined();
  });

  it("目录改名按子树改道，删除目录关闭整棵已打开文件页", () => {
    const api = usePaneTabsStore.getState();
    api.openFile("docs/a.md", "a.md");
    api.openFile("docs/sub/b.md", "b.md");
    api.openFile("keep.md", "keep.md");
    api.renamePath("docs", "notes");
    expect(usePaneTabsStore.getState().tabs.map((tab) => tab.path)).toEqual([
      "notes/a.md",
      "notes/sub/b.md",
      "keep.md",
    ]);

    usePaneTabsStore.getState().removePath("notes");
    const s = usePaneTabsStore.getState();
    expect(s.tabs.map((tab) => tab.path)).toEqual(["keep.md"]);
    expect(s.active).toBe("file:keep.md");
  });
});

describe("paneTabs 快照净化（sanitizePaneTabsSnapshot）", () => {
  it("非法形状回空；视图 id 白名单外丢弃", () => {
    expect(sanitizePaneTabsSnapshot(null)).toEqual({
      v: 1,
      tabs: [],
      active: null,
      order: [],
      splitOpen: false,
      splitTabs: [],
      splitActive: null,
      focusedPane: "primary",
      splitRatio: 0.5,
      fullscreen: false,
    });
    expect(sanitizePaneTabsSnapshot({ tabs: "x" }).tabs).toEqual([]);
    const bad = sanitizePaneTabsSnapshot({
      tabs: [
        { id: "view:materials", kind: "view", viewId: "materials", title: "资料" },
        { id: "view:cad", kind: "view", viewId: "cad", title: "CAD 图纸" },
      ],
      active: "view:materials",
      order: ["view:materials", "view:cad"],
    });
    expect(bad.tabs.map((t) => t.id)).toEqual(["view:cad"]);
    expect(bad.active).toBe("view:cad");
  });

  it("命名空间视图 id 可持久化；未知无命名空间值仍丢弃", () => {
    const snap = sanitizePaneTabsSnapshot({
      tabs: [
        { id: "view:test:probe", kind: "view", viewId: "test:probe", title: "探针" },
        { id: "view:nope", kind: "view", viewId: "nope", title: "未知" },
      ],
      active: "view:test:probe",
      order: ["view:test:probe", "view:nope"],
    });
    expect(snap.tabs.map((tab) => tab.viewId)).toEqual(["test:probe"]);
    expect(snap.active).toBe("view:test:probe");
  });

  it("dwg/dxf 文件 tab 是坏预览（2026-11-14 起统一落 CAD 面板）——净化丢弃，active 收敛", () => {
    const snap = sanitizePaneTabsSnapshot({
      tabs: [
        { id: "view:files", kind: "view", viewId: "files", title: "文件" },
        { id: "file:prod/结构平面图.dwg", kind: "file", path: "prod/结构平面图.dwg", title: "结构平面图.dwg" },
        { id: "file:docs/电气图.DXF", kind: "file", path: "docs/电气图.DXF", title: "电气图.DXF" },
        { id: "file:docs/图纸.pdf", kind: "file", path: "docs/图纸.pdf", title: "图纸.pdf" },
        { id: "file:docs/报告.md", kind: "file", path: "docs/报告.md", title: "报告.md" },
      ],
      active: "file:prod/结构平面图.dwg",
      order: ["view:files", "file:prod/结构平面图.dwg", "file:docs/电气图.DXF", "file:docs/报告.md"],
    });
    // dwg/dxf 丢、视图/pdf/md 留；active 指向被丢 tab → 收敛到末位
    expect(snap.tabs.map((t) => t.path ?? t.id)).toEqual(["view:files", "docs/图纸.pdf", "docs/报告.md"]);
    expect(snap.active).toBe("file:docs/报告.md");
  });

  it("保留官方插件的导航参数与页类 contentId；文件参数也随文件 tab 落盘", () => {
    const snap = sanitizePaneTabsSnapshot({
      tabs: [
        {
          id: "view:dsh-better-sidebar:sidechat#1",
          kind: "view",
          viewId: "dsh-better-sidebar:sidechat",
          title: "侧聊 1",
          meta: {
            nativeContentId: "page-occ-1",
            nativeParams: {
              title: "侧聊 1",
              meta: { threadId: "sa_thread_1" },
              diff: { path: "a.md" },
            },
          },
        },
        {
          id: "file:docs/a.md",
          kind: "file",
          path: "docs/a.md",
          title: "a.md",
          meta: {
            nativeContentId: "dsh-resource://file/session/s1/docs/a.md",
            nativeParams: { line: 12, meta: { source: "chat" } },
          },
        },
      ],
      active: "file:docs/a.md",
      order: ["view:dsh-better-sidebar:sidechat#1", "file:docs/a.md"],
    })
    expect(snap.tabs[0]?.meta).toEqual({
      nativeContentId: "page-occ-1",
      nativeParams: {
        title: "侧聊 1",
        meta: { threadId: "sa_thread_1" },
        diff: { path: "a.md" },
      },
    })
    expect(snap.tabs[1]?.meta).toEqual({
      nativeContentId: "dsh-resource://file/session/s1/docs/a.md",
      nativeParams: { line: 12, meta: { source: "chat" } },
    })
  })
});
