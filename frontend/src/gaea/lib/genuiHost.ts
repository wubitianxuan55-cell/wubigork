// 办公面板/消息区的 GenUI action 全局宿主（App 注册，面板 Tab 复用同一出口）。
import type { GenuiActionHandler } from "../../genui/GenuiActionContext";

let actionHandler: GenuiActionHandler | undefined;
export interface GenuiPanelOpenOptions {
  readonly wide?: boolean;
}
let panelOpenHandler: ((options?: GenuiPanelOpenOptions) => void) | undefined;
let panelOpenPending: GenuiPanelOpenOptions | undefined;

export function setGenuiActionHandler(handler: GenuiActionHandler | undefined): void {
  actionHandler = handler;
}

export function getGenuiActionHandler(): GenuiActionHandler | undefined {
  return actionHandler;
}

/** App 右栏注册的“展开并聚焦交互面板”入口；未挂载时返回 false。 */
export function setGenuiPanelOpenHandler(
  handler: ((options?: GenuiPanelOpenOptions) => void) | undefined,
): void {
  panelOpenHandler = handler;
  if (handler !== undefined && panelOpenPending !== undefined) {
    const pending = panelOpenPending;
    panelOpenPending = undefined;
    handler(pending);
  }
}

/** 让交互面板可见。模型首次生成 / 刷新 panel:true 时由 Markdown 宿主调用。 */
export function openGenuiPanel(options?: GenuiPanelOpenOptions): boolean {
  if (panelOpenHandler === undefined) {
    panelOpenPending = options ?? {};
    return true;
  }
  panelOpenHandler(options);
  return true;
}
