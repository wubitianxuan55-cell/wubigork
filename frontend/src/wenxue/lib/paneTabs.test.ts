// paneTabs — 子代理会话 pane（2026-11-26 文学同步批，镜像办公 06b2b3fd / 73d1a906）：
// 每 ref 单实例去重激活；持久化净化认 viewId=subagent 并保留 meta.subagentRef
// （丢它=页签在而窗渲染不出）。办公版 paneTabs.test.ts 的其余用例依赖 CAD /
// 进度计划等办公页签，不随拷；本文件只钉文学新增的这一面。
import { beforeEach, describe, expect, it } from "vitest";
import { sanitizePaneTabsSnapshot, usePaneTabsStore } from "./paneTabs";

const reset = () => usePaneTabsStore.setState({
  tabs: [], active: null, order: [],
  splitOpen: false, splitTabs: [], splitActive: null, focusedPane: "primary", splitRatio: 0.5,
  fullscreen: false, sessionKey: null, reloadTicks: {},
});

describe("usePaneTabsStore.openSubagentPane（文学）", () => {
  beforeEach(reset);

  it("每 ref 单实例：重复打开只激活不追加，标题保留首次", () => {
    const s = usePaneTabsStore.getState();
    s.openSubagentPane("sa_1", "核对第三章时间线");
    s.openSubagentPane("sa_1", "标题变了");
    s.openSubagentPane("sa_2", "梳理角色卡");
    const st = usePaneTabsStore.getState();
    expect(st.tabs.map((t) => t.id)).toEqual(["sub:sa_1", "sub:sa_2"]);
    expect(st.active).toBe("sub:sa_2");
    expect(st.tabs[0]).toEqual({
      id: "sub:sa_1", kind: "view", viewId: "subagent", title: "核对第三章时间线", meta: { subagentRef: "sa_1" },
    });
    // 回到已开的 ref：只激活
    st.openSubagentPane("sa_1", "ignored");
    expect(usePaneTabsStore.getState().active).toBe("sub:sa_1");
    expect(usePaneTabsStore.getState().tabs).toHaveLength(2);
  });

  it("空 ref 不开页签", () => {
    usePaneTabsStore.getState().openSubagentPane("", "空");
    expect(usePaneTabsStore.getState().tabs).toEqual([]);
  });
});

describe("usePaneTabsStore.openViewInstance（文学接官方插件）", () => {
  beforeEach(reset);

  it("同一插件页每次开新实例，id 单调且各自可激活", () => {
    const s = usePaneTabsStore.getState();
    const first = s.openViewInstance("dsh-better-sidebar:sidechat", "侧聊 1");
    const second = s.openViewInstance("dsh-better-sidebar:sidechat", "侧聊 2");
    expect(first).not.toBe(second);
    expect(usePaneTabsStore.getState().tabs.map((tab) => tab.title)).toEqual(["侧聊 1", "侧聊 2"]);
    usePaneTabsStore.getState().activate(first);
    expect(usePaneTabsStore.getState().active).toBe(first);
  });
});

describe("usePaneTabsStore 双格分栏（文学）", () => {
  beforeEach(reset);

  it("当前页进入右格，焦点格决定后续打开位置，合并后恢复单格", () => {
    const s = usePaneTabsStore.getState();
    s.openView("files", "文件");
    s.openView("gallery", "插图");
    s.activate("view:files");
    expect(s.splitPane()).toBe(true);
    expect(usePaneTabsStore.getState().splitTabs.map((tab) => tab.id)).toEqual(["view:files"]);
    usePaneTabsStore.getState().openView("ui", "交互面板");
    expect(usePaneTabsStore.getState().splitTabs.map((tab) => tab.id)).toEqual(["view:files", "view:ui"]);
    usePaneTabsStore.getState().setFullscreen(true);
    expect(usePaneTabsStore.getState().fullscreen).toBe(true);
    usePaneTabsStore.getState().mergeSplit();
    expect(usePaneTabsStore.getState().tabs.map((tab) => tab.id)).toEqual(["view:gallery", "view:files", "view:ui"]);
    expect(usePaneTabsStore.getState().splitOpen).toBe(false);
  });
});

describe("sanitizePaneTabsSnapshot 子代理页签（文学）", () => {
  it("保留 viewId=subagent 与 meta.subagentRef", () => {
    const out = sanitizePaneTabsSnapshot({
      v: 1,
      active: "sub:sa_1",
      order: ["sub:sa_1"],
      tabs: [{ id: "sub:sa_1", kind: "view", viewId: "subagent", title: "核对第三章时间线", meta: { subagentRef: "sa_1" } }],
    });
    expect(out.tabs).toEqual([
      { id: "sub:sa_1", kind: "view", viewId: "subagent", title: "核对第三章时间线", meta: { subagentRef: "sa_1" } },
    ]);
  });

  it("办公页签 id 在文学树仍被净化丢弃（右栏一级视图清单不变）", () => {
    const out = sanitizePaneTabsSnapshot({
      v: 1,
      active: "view:cad",
      order: ["view:cad", "view:gallery"],
      tabs: [
        { id: "view:cad", kind: "view", viewId: "cad", title: "CAD 图纸" },
        { id: "view:gallery", kind: "view", viewId: "gallery", title: "插图" },
      ],
    });
    expect(out.tabs.map((t) => t.id)).toEqual(["view:gallery"]);
  });

  it("保留官方插件命名空间页签，但继续丢弃退役 / 手改的内置 id", () => {
    const out = sanitizePaneTabsSnapshot({
      v: 1,
      active: "view:dsh-better-sidebar:sidechat#1",
      order: ["view:dsh-better-sidebar:sidechat#1", "view:cost"],
      tabs: [
        { id: "view:dsh-better-sidebar:sidechat#1", kind: "view", viewId: "dsh-better-sidebar:sidechat", title: "侧聊" },
        { id: "view:cost", kind: "view", viewId: "cost", title: "旧造价页" },
      ],
    });
    expect(out.tabs).toEqual([
      { id: "view:dsh-better-sidebar:sidechat#1", kind: "view", viewId: "dsh-better-sidebar:sidechat", title: "侧聊" },
    ]);
    expect(out.active).toBe("view:dsh-better-sidebar:sidechat#1");
  });
});
