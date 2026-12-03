// 上游插件面板单测：清单内容、上游比对三态（已对齐/可更新/离线）。
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VENDOR_PLUGINS, isBehind } from "./vendorPlugins";
import { VendorPluginsSection } from "./VendorPluginsSection";

afterEach(cleanup);

describe("vendorPlugins 清单", () => {
  it("登记 genui 与 context 两个 vendored 插件，带同步命令与克隆口径", () => {
    expect(VENDOR_PLUGINS.map((p) => p.id)).toEqual(["genui", "context"]);
    for (const p of VENDOR_PLUGINS) {
      expect(p.syncCommand).toContain("sync-dsh-");
      expect(p.repoUrl).toMatch(/^https:\/\/github\.com\//);
      expect(p.current).not.toBe("");
    }
    expect(VENDOR_PLUGINS[0]?.scheme).toBe("commit");
    expect(VENDOR_PLUGINS[1]?.scheme).toBe("tag");
  });

  it("落后判定：commit 口径前缀不符即落后，tag 口径字符串不等即落后", () => {
    const genui = VENDOR_PLUGINS[0]!;
    expect(isBehind(genui, { ref: "c745951" })).toBe(false);
    expect(isBehind(genui, { ref: "deadbee" })).toBe(true);
    const context = VENDOR_PLUGINS[1]!;
    expect(isBehind(context, { ref: context.current })).toBe(false);
    expect(isBehind(context, { ref: "v99.0.0" })).toBe(true);
    expect(isBehind(context, { ref: "v" + context.current })).toBe(false);
  });
});

describe("VendorPluginsSection 三态", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("dsh-genui/commits/main")) {
          return { ok: true, json: async () => ({ sha: "c745951fffffffffffffffffffffffffffffffff", commit: { committer: { date: "2026-12-03T00:00:00Z" } } }) };
        }
        if (url.includes("dsh-context/releases/latest")) {
          return { ok: true, json: async () => ({ tag_name: "v0.88.0" }) };
        }
        return { ok: false, json: async () => ({}) };
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("两个插件都渲染，上游对齐时显示「已对齐」", async () => {
    render(<VendorPluginsSection />);
    expect(screen.getByRole("region", { name: "上游插件" })).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByText("已对齐")).toHaveLength(2);
    });
  });

  it("上游领先时显示「可更新」并给出同步命令", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("dsh-genui/commits/main")) {
          return { ok: true, json: async () => ({ sha: "fffffff999999999999999999999999999999999", commit: { committer: { date: "2026-12-04T00:00:00Z" } } }) };
        }
        if (url.includes("dsh-context/releases/latest")) {
          return { ok: true, json: async () => ({ tag_name: "v0.88.0" }) };
        }
        return { ok: false, json: async () => ({}) };
      }),
    );
    render(<VendorPluginsSection />);
    await waitFor(() => {
      expect(screen.getByText("可更新")).toBeTruthy();
    });
    expect(screen.getByText(/sync-dsh-genui\.mjs/)).toBeTruthy();
  });

  it("fetch 失败时诚实显示离线，不假装最新", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    render(<VendorPluginsSection />);
    await waitFor(() => {
      expect(screen.getAllByText(/无法获取上游/)).toHaveLength(2);
    });
    expect(screen.queryByText("可更新")).toBeNull();
    expect(screen.queryByText("已对齐")).toBeNull();
  });
});
