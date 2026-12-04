import { describe, expect, it, vi } from "vitest";
import {
  getFileViewerRegistrations,
  getWorkspaceRegistration,
  SIDEBAR_REGISTRY,
} from "./sidebarRegistry";
import { installWorkspaceExtension } from "./workspaceExtension";

describe("workspaceExtension 原生扩展安装器", () => {
  it("注册的 tab/viewer 由组合 disposer 统一释放", () => {
    const teardown = vi.fn();
    const dispose = installWorkspaceExtension((host) => {
      host.registerTab({
        id: "test:extension-tab",
        label: "扩展页",
        icon: SIDEBAR_REGISTRY[0]!.icon,
        order: 150,
        defaultEnabled: true,
        description: "扩展测试",
        keywords: ["extension", "扩展"],
        render: () => null,
      });
      host.registerFileViewer({
        id: "test:extension-viewer",
        exts: ["probe"],
        order: 20,
        render: () => null,
      });
      return teardown;
    });

    expect(getWorkspaceRegistration("test:extension-tab")?.label).toBe("扩展页");
    expect(getFileViewerRegistrations().some((viewer) => viewer.id === "test:extension-viewer")).toBe(true);
    dispose();
    dispose();
    expect(teardown).toHaveBeenCalledTimes(1);
    expect(getWorkspaceRegistration("test:extension-tab")).toBeUndefined();
    expect(getFileViewerRegistrations().some((viewer) => viewer.id === "test:extension-viewer")).toBe(false);
  });

  it("安装中途抛错时回滚已完成的注册", () => {
    expect(() => installWorkspaceExtension((host) => {
      host.registerTab({
        id: "test:partial",
        label: "半装",
        icon: SIDEBAR_REGISTRY[0]!.icon,
        order: 160,
        defaultEnabled: true,
        description: "部分安装",
        keywords: ["partial"],
        render: () => null,
      });
      throw new Error("install failed");
    })).toThrow("install failed");
    expect(getWorkspaceRegistration("test:partial")).toBeUndefined();
  });
});
