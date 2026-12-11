import { afterEach, describe, expect, it } from "vitest";
import {
  allowsNativeWindowZoom,
  applyWindowZoomFactor,
  getWindowZoomFactor,
  resetWindowZoom,
  stepWindowZoom,
  WENXUE_READING_HUB_SELECTOR,
  WINDOW_ZOOM_MAX,
  WINDOW_ZOOM_MIN,
} from "./windowZoom";

afterEach(() => {
  document.body.replaceChildren();
  resetWindowZoom();
});

describe("allowsNativeWindowZoom", () => {
  it("文学阅读面可见时放行窗口级缩放", () => {
    const hub = document.createElement("div");
    hub.setAttribute("data-testid", "wenxue-reading-hub");
    Object.defineProperty(hub, "getClientRects", { value: () => [{} as DOMRect] });
    document.body.append(hub);

    expect(document.querySelector(WENXUE_READING_HUB_SELECTOR)).toBe(hub);
    expect(allowsNativeWindowZoom()).toBe(true);
  });

  it("文学阅读面未挂载或不可见时继续锁定窗口缩放", () => {
    expect(allowsNativeWindowZoom()).toBe(false);

    const hub = document.createElement("div");
    hub.setAttribute("data-testid", "wenxue-reading-hub");
    Object.defineProperty(hub, "getClientRects", { value: () => [] });
    document.body.append(hub);

    expect(allowsNativeWindowZoom()).toBe(false);
  });
});

describe("window zoom factor", () => {
  it("按 10% 步进缩放并在边界内夹住", () => {
    applyWindowZoomFactor(1);
    expect(stepWindowZoom(1)).toBe(1.1);
    expect(document.documentElement.style.getPropertyValue("zoom")).toBe("1.1");
    expect(stepWindowZoom(-1)).toBe(1);
    expect(document.documentElement.style.getPropertyValue("zoom")).toBe("");

    applyWindowZoomFactor(WINDOW_ZOOM_MAX + 1);
    expect(getWindowZoomFactor()).toBe(WINDOW_ZOOM_MAX);
    applyWindowZoomFactor(WINDOW_ZOOM_MIN - 1);
    expect(getWindowZoomFactor()).toBe(WINDOW_ZOOM_MIN);
  });

  it("Ctrl+0 的复位入口清掉根节点缩放", () => {
    applyWindowZoomFactor(1.3);
    expect(resetWindowZoom()).toBe(1);
    expect(document.documentElement.style.getPropertyValue("zoom")).toBe("");
  });
});
