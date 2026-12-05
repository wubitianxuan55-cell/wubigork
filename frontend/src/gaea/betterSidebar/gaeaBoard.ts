// gaeaBoard.ts — 办公板块交给官方 better-sidebar 宿主的适配器。
//
// 文件 / Git 页本身由插件画；Office / PDF / 图片继续走 gaea 的 FilePreview；
// CAD / drawio 属于办公板块自己的专用视图，插件只把文件地址交回这里。

import { CAD_FILE_EXTS } from "../lib/cadExt";
import { openCadPaneFile } from "../lib/cadOpen";
import { DRAWIO_FILE_EXTS } from "../lib/drawioExt";
import { openDrawioPaneFile } from "../lib/drawioOpen";
import { usePaneTabsStore } from "../lib/paneTabs";
import { getWorkspaceRegistration } from "../lib/sidebarRegistry";
import type { SidebarBoard } from "./board";

export const GAEA_SIDEBAR_BOARD: SidebarBoard = {
  id: "gaea",
  paneStore: usePaneTabsStore,
  labelOf: (viewId) => {
    const registration = getWorkspaceRegistration(viewId as Parameters<typeof getWorkspaceRegistration>[0]);
    return registration?.id === viewId ? registration.label : undefined;
  },
  nativeFileViews: { cad: "cad", drawio: "drawio" },
  nativeFilePatterns: { cad: CAD_FILE_EXTS, drawio: DRAWIO_FILE_EXTS },
  openNativeViewFile(viewId, path) {
    if (viewId === "cad") openCadPaneFile(path);
    else if (viewId === "drawio") openDrawioPaneFile(path);
  },
  openSubagentPane(ref, title) {
    usePaneTabsStore.getState().openSubagentPane(ref, title);
  },
};
