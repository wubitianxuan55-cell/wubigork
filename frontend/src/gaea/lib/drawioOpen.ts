// drawioOpen — 办公板块「打开 drawio 图面」的统一路由（2026-11-29 用户令：
// 右侧面板加入 drawio viewer，生成后可以打开流程图）。
//
// Why: diagram_gen/site_plan 的 .drawio 产物是 mxGraphModel XML，pane 文件
// tab 只会把它当 XML 文本展示；用户点开图面文件应落右栏「图面」面板由
// vendored drawio viewer（public/vendor/drawio/viewer.min.js，Apache 2.0）
// 渲染，而不是开一个源码预览 tab。
//
// How: isDrawioFilePath 判扩展名（叶模块 drawioExt）；openDrawioPaneFile =
// 启用可选卡（显式打开=用户意图，与右栏＋下拉「点击即启用」同语义）+ 请求
// 总线投递 + 开 pane 视图 tab。DrawioPanel 订阅请求总线按 nonce 消费（面板
// 未挂载时请求先落总线，挂载后首个 effect 消费；卸载重挂不重放旧请求）。
// 路由模式与 lib/cadOpen.ts 逐件对齐（可选卡红线同款：defaultEnabled:false，
// 三处入口点击即启用）。

import { create } from "zustand";
import { WORKSPACE_TABS } from "./workspaceTabs";
import { usePaneEnabledStore } from "./paneEnabled";
import { usePaneTabsStore } from "./paneTabs";

export { DRAWIO_FILE_EXTS, isDrawioFilePath } from "./drawioExt";
import { isDrawioFilePath as isDrawioPath } from "./drawioExt";

export interface DrawioOpenRequest {
  path: string;
  name: string;
  nonce: number;
}

interface DrawioOpenBusState {
  request: DrawioOpenRequest | null;
  requestOpen: (path: string) => void;
}

let drawioOpenNonce = 0;

/** 图面打开请求总线：DrawioPanel 订阅消费（面板未挂载时请求暂存，挂载后消费）。 */
export const useDrawioOpenBus = create<DrawioOpenBusState>()((set) => ({
  request: null,
  requestOpen: (path) => {
    const name = path.split(/[\\/]/).pop() || path;
    drawioOpenNonce += 1;
    set({ request: { path, name, nonce: drawioOpenNonce } });
  },
}));

function drawioTabLabel(): string {
  return WORKSPACE_TABS.find((t) => t.id === "drawio")?.label ?? "图面";
}

/** drawio 文件打开的统一落点：启用可选卡 + 请求总线 + 开 pane 视图 tab。
 *  调用方（usePreviewPanel.openPaneFile）先 isDrawioFilePath 判定再进本函数；
 *  面板未开时本函数只落 store——pane 视图 tab 在 WorkspacePane 渲染，右栏
 *  开合由调用方处理（工作台语境右栏已开）。 */
export function openDrawioPaneFile(rel: string): void {
  if (!isDrawioPath(rel)) return;
  if (!usePaneEnabledStore.getState().enabled.drawio) {
    usePaneEnabledStore.getState().setEnabled("drawio", true);
  }
  useDrawioOpenBus.getState().requestOpen(rel);
  usePaneTabsStore.getState().openView("drawio", drawioTabLabel());
}
