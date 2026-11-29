// drawioOpen.test.ts — 办公板块「打开 drawio 图面」路由（文件树/交付卡/chat
// 链点 .drawio → 右栏图面面板）契约锁：扩展名判定、可选卡自动启用、视图 tab
// 打开、请求总线投递与 nonce 递增（2026-11-29 用户令刀④，cadOpen 同款）。
import { beforeEach, describe, expect, it } from "vitest";
import { DRAWIO_FILE_EXTS, isDrawioFilePath, openDrawioPaneFile, useDrawioOpenBus } from "./drawioOpen";
import { resetPaneTabsForTest, usePaneTabsStore } from "./paneTabs";
import { usePaneEnabledStore } from "./paneEnabled";

describe("drawioOpen 文件路由（2026-11-29 图面面板）", () => {
  beforeEach(() => {
    resetPaneTabsForTest();
    useDrawioOpenBus.setState({ request: null });
  });

  it("DRAWIO_FILE_EXTS 契约：只承接 .drawio（mxGraphModel XML），png/docx 不在内", () => {
    expect(DRAWIO_FILE_EXTS).toEqual(["drawio"]);
  });

  it("isDrawioFilePath：大小写不敏感命中；其它扩展名不归本面板", () => {
    expect(isDrawioFilePath("chapters/流程图.DRAWIO")).toBe(true);
    expect(isDrawioFilePath("交付\\总平面布置图.drawio")).toBe(true);
    expect(isDrawioFilePath("docs/图.png")).toBe(false);
    expect(isDrawioFilePath("docs/报告.docx")).toBe(false);
    expect(isDrawioFilePath("无扩展名")).toBe(false);
  });

  it("openDrawioPaneFile：停用的可选卡自动启用 + 开 drawio 视图 tab + 请求总线投递", () => {
    usePaneEnabledStore.getState().setEnabled("drawio", false);
    expect(usePaneEnabledStore.getState().enabled.drawio).toBe(false);

    openDrawioPaneFile("chapters/图3-1_施工总流程.drawio");

    expect(usePaneEnabledStore.getState().enabled.drawio).toBe(true);
    const { tabs, active } = usePaneTabsStore.getState();
    const tab = tabs.find((t) => t.kind === "view" && t.viewId === "drawio");
    expect(tab).toBeTruthy();
    expect(tab!.title).toBe("图面");
    expect(active).toBe(tab!.id);
    const req = useDrawioOpenBus.getState().request;
    expect(req?.path).toBe("chapters/图3-1_施工总流程.drawio");
    expect(req?.name).toBe("图3-1_施工总流程.drawio");
    expect(typeof req?.nonce).toBe("number");
  });

  it("已启用时直接开 tab 投递（不写覆盖集）；重复打开 nonce 递增驱动重放", () => {
    usePaneEnabledStore.getState().setEnabled("drawio", true);
    const overridesBefore = usePaneEnabledStore.getState().overrides.drawio;
    openDrawioPaneFile("a.drawio");
    const first = useDrawioOpenBus.getState().request!.nonce;
    openDrawioPaneFile("b.drawio");
    const second = useDrawioOpenBus.getState().request!.nonce;
    expect(second).toBeGreaterThan(first);
    expect(usePaneEnabledStore.getState().overrides.drawio).toBe(overridesBefore);
  });
});
