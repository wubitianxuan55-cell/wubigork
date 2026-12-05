// sidebarBoard.ts — 文学板块交给官方 better-sidebar 宿主的适配器。
//
// 文学没有 CAD / drawio 专用文件视图；文件 / Git / 代码与文本文件交给插件，
// Office / PDF / 图片仍走文学自己的 FilePreview。插图、产物、浏览器、UI 与子代理
// 页签不由插件接管。

import type { SidebarBoard } from "../../gaea/betterSidebar/board";
import { usePaneTabsStore } from "../lib/paneTabs";
import { getWorkspaceRegistration } from "../lib/sidebarRegistry";

export const WENXUE_SIDEBAR_BOARD: SidebarBoard = {
  id: "wenxue",
  paneStore: usePaneTabsStore,
  labelOf: (viewId) => {
    const registration = getWorkspaceRegistration(viewId as Parameters<typeof getWorkspaceRegistration>[0]);
    return registration?.id === viewId ? registration.label : undefined;
  },
  nativeFileViews: {},
  nativeFilePatterns: {},
  openSubagentPane(ref, title) {
    usePaneTabsStore.getState().openSubagentPane(ref, title);
  },
};
