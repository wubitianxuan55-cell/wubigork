// 上游插件面板单测：清单、官方版本检测、错误解释、全局刷新和命令复制。
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// boot 本土插件卡的包统计直连绑定；mock 掉 bridge 的 app（面板只用 BootPackList）。
const bridgeMocks = vi.hoisted(() => ({
  BootPackList: vi.fn(),
}));
vi.mock("../../lib/bridge", async (importOriginal) => ({
  ...(await importOriginal()),
  app: bridgeMocks,
}));

import { VENDOR_PLUGINS, checkUpstream, compareUrlOf, isBehind } from "./vendorPlugins";
import { VendorPluginsSection } from "./VendorPluginsSection";
import { useAppStore } from "../../../stores/appStore";
import upstreamContext from "../../contextui/vendor/UPSTREAM.json";

afterEach(cleanup);

const response = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});
const latest = (ref: string) => ({ ref, url: "https://github.com/example/repo/tree/" + ref });

describe("vendorPlugins 清单", () => {
  it("登记九件（两克隆 + 三预览 bundle + sidebar 宿主 + trajectory 栈 + bloom 主题 + boot 本土插件），带同步命令与来源位", () => {
    expect(VENDOR_PLUGINS.map((p) => p.id)).toEqual(["genui", "context", "office", "audio", "video", "sidebar", "trajectory", "bloom", "boot"]);
    for (const p of VENDOR_PLUGINS) {
      if (p.kind === "native") continue; // native 无上游/无同步脚本，形态断言单列
      expect(p.syncCommand).toContain("sync-dsh-");
      expect(p.repoUrl).toMatch(/^https:\/\/github\.com\//);
      expect(p.current).not.toBe("");
      expect(p.clonePath).not.toBe("");
    }
    for (const p of VENDOR_PLUGINS.filter((x) => x.kind === "clone")) {
      expect(p.fileCount).toBeGreaterThan(0);
      expect(p.commit).not.toBe("");
    }
    const previews = VENDOR_PLUGINS.filter((x) => x.kind === "bundle" && x.id !== "sidebar" && x.id !== "bloom");
    expect(previews.map((x) => x.id)).toEqual(["office", "audio", "video"]);
    for (const p of previews) {
      expect(p.pkg).not.toBe("");
      expect(p.license).not.toBe("");
      expect(p.syncCommand).toBe("node scripts/sync-dsh-preview-plugins.mjs");
      expect(p.current).toMatch(/^\d+\.\d+\.\d+$/);
    }
    // office 是 gae 增强包（gaePatch 如实声明）；audio/video 是 npm 原包。
    const office = previews[0]!;
    expect(office.patched).toBe("xlsx-style-fidelity");
    expect(office.license).toBe("AGPL-3.0");
    expect(office.clonePath).toContain("plugins/dsh-plugin-better-sidebar-plugin-office");
    expect(previews[1]!.patched).toBeUndefined();
    expect(previews[2]!.pkg).toBe("dsh-video-preview");
    // sidebar=官方 npm 产物直跑；trajectory=源码 vendor（tag 抽取、77 文件级对账）。
    const sidebar = VENDOR_PLUGINS.find((x) => x.id === "sidebar")!;
    expect(sidebar.kind).toBe("bundle");
    expect(sidebar.pkg).toBe("dsh-better-sidebar");
    expect(sidebar.current).toBe("0.33.0");
    expect(sidebar.syncCommand).toBe("node scripts/sync-dsh-better-sidebar.mjs");
    const trajectory = VENDOR_PLUGINS.find((x) => x.id === "trajectory")!;
    expect(trajectory.kind).toBe("vendor-src");
    expect(trajectory.current).toBe("dsh-v0.2.3-alpha.4");
    expect(trajectory.fileCount).toBeGreaterThan(0);
    expect(trajectory.syncCommand).toBe("node scripts/sync-dsh-trajectory.mjs");
    // bloom=官方主题插件产物直跑（外观主题直挂批），克隆在仓内 plugins/ 专夹。
    const bloom = VENDOR_PLUGINS.find((x) => x.id === "bloom")!;
    expect(bloom.kind).toBe("bundle");
    expect(bloom.pkg).toBe("dsh-bloom-theme");
    expect(bloom.license).toBe("MIT");
    expect(bloom.clonePath).toContain("plugins/dsh-bloom-theme");
    expect(bloom.syncCommand).toBe("node scripts/sync-dsh-bloom-theme.mjs");
    expect(bloom.current).toMatch(/^\d+\.\d+\.\d+$/);
    // boot=gaea 本土插件（插件化批）：无上游仓库、无同步脚本，管理入口直达设置分类。
    const boot = VENDOR_PLUGINS.find((x) => x.id === "boot")!;
    expect(boot.kind).toBe("native");
    expect(boot.syncCommand).toBe("");
    expect(boot.repoUrl).toBe("");
    expect(boot.manageCategory).toBe("boot");
    expect(boot.clonePath).toBe("internal/gaea/bootpack");
    expect(VENDOR_PLUGINS[0]?.scheme).toBe("commit");
    expect(VENDOR_PLUGINS[1]?.scheme).toBe("tag");
    expect(VENDOR_PLUGINS[1]).toMatchObject({
      current: upstreamContext.tag.replace(/^v/i, ""),
      syncedAt: upstreamContext.syncedAt.slice(0, 10),
    });
  });

  it("落后判定：commit 口径前缀不符即落后，tag 口径字符串不等即落后", () => {
    const genui = VENDOR_PLUGINS[0]!;
    expect(isBehind(genui, latest(genui.current + "0123456789abcdef0123456789abcdef0"))).toBe(false);
    expect(isBehind(genui, latest("deadbee"))).toBe(true);
    const context = VENDOR_PLUGINS[1]!;
    expect(isBehind(context, latest(context.current))).toBe(false);
    expect(isBehind(context, latest("v99.0.0"))).toBe(true);
    expect(isBehind(context, latest("v" + context.current))).toBe(false);
    expect(compareUrlOf(context, {
      ref: "v99.0.0",
      url: "https://github.com/bowenliang123/dsh-context/releases/tag/v99.0.0",
    })).toBe(
      "https://github.com/bowenliang123/dsh-context/compare/v" + context.current + "...v99.0.0",
    );
  });
});

describe("checkUpstream 官方检测", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("commit 口径返回官方 SHA、日期与直达链接", async () => {
    const genui = VENDOR_PLUGINS[0]!;
    vi.stubGlobal("fetch", vi.fn(async () => response({
      sha: "abcdef1234567890",
      html_url: "https://github.com/omdsh-dev/dsh-genui/commit/abcdef1234567890",
      commit: { committer: { date: "2026-12-04T12:00:00Z" } },
    })));
    await expect(checkUpstream(genui)).resolves.toMatchObject({
      ok: true,
      latest: {
        ref: "abcdef1",
        date: "2026-12-04",
        url: "https://github.com/omdsh-dev/dsh-genui/commit/abcdef1234567890",
      },
    });
  });

  it("tag 口径在无 Release 时回退 tags，限流时保留可解释错误", async () => {
    const context = VENDOR_PLUGINS[1]!;
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/releases/latest")) return response({}, 404);
      if (url.endsWith("/tags")) return response([{ name: "v0.91.0" }]);
      return response({}, 500);
    }));
    await expect(checkUpstream(context)).resolves.toMatchObject({
      ok: true,
      latest: {
        ref: "v0.91.0",
        url: "https://github.com/bowenliang123/dsh-context/releases/tag/v0.91.0",
      },
    });

    vi.stubGlobal("fetch", vi.fn(async () => response({}, 403)));
    await expect(checkUpstream(context)).resolves.toMatchObject({
      ok: false,
      failure: { kind: "rate-limit", message: "GitHub API 已限流，请稍后重试" },
    });
  });

  it("native 形态不发起 GitHub 请求，返回可解释失败", async () => {
    const boot = VENDOR_PLUGINS.find((x) => x.id === "boot")!;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(checkUpstream(boot)).resolves.toMatchObject({
      ok: false,
      failure: { kind: "invalid" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("VendorPluginsSection 重设计面板", () => {
  let writeText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    bridgeMocks.BootPackList.mockResolvedValue([
      { id: "builtin", name: "内置 · 星谷", builtin: true, active: true, slots: {}, voiceAt: 2.0 },
      { id: "pack-aa", name: "自定义银河", builtin: false, active: false, slots: {}, voiceAt: null },
    ]);
    const genui = VENDOR_PLUGINS[0]!;
    const context = VENDOR_PLUGINS[1]!;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("dsh-genui/commits/main")) {
          return response({
            sha: genui.current + "0123456789abcdef0123456789abcdef0",
            html_url: "https://github.com/omdsh-dev/dsh-genui/commit/" + genui.current,
            commit: { committer: { date: genui.syncedAt + "T00:00:00Z" } },
          });
        }
        if (url.includes("dsh-context/releases/latest")) {
          return response({
            tag_name: "v" + context.current,
            html_url: "https://github.com/bowenliang123/dsh-context/releases/tag/v" + context.current,
            published_at: context.syncedAt + "T00:00:00Z",
          });
        }
        // 预览三件 + sidebar：tag 口径按各自当前 ref 对齐。
        for (const p of VENDOR_PLUGINS.filter((x) => x.kind === "bundle" || x.id === "trajectory")) {
          if (url.includes(p.repo + "/releases/latest")) {
            return response({
              tag_name: p.currentRef,
              html_url: p.repoUrl + "/releases/tag/" + p.currentRef,
              published_at: "2026-12-06T00:00:00Z",
            });
          }
        }
        return response({}, 500);
      }),
    );
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("概览、双版本与已对齐状态都渲染", async () => {
    render(<VendorPluginsSection />);
    expect(screen.getByRole("region", { name: "上游插件" })).toBeTruthy();
    expect(screen.getByText("随包内嵌的第三方 UI 与能力，按官方仓库核对版本。")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByText("已对齐")).toHaveLength(8);
    });
    expect(screen.getAllByText("当前内嵌")).toHaveLength(8);
    expect(screen.getAllByText("官方最新")).toHaveLength(8);
    expect(screen.getByText(/检测于 /)).toBeTruthy();
  });

  it("上游领先时显示「可更新」、准确命令与 compare 链接", async () => {
    const genui = VENDOR_PLUGINS[0]!;
    const context = VENDOR_PLUGINS[1]!;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("dsh-genui/commits/main")) {
          return response({
            sha: "fffffff999999999999999999999999999999999",
            html_url: "https://github.com/omdsh-dev/dsh-genui/commit/fffffff999999999999999999999999999999999",
            commit: { committer: { date: "2026-12-04T00:00:00Z" } },
          });
        }
        if (url.includes("dsh-context/releases/latest")) {
          return response({ tag_name: "v" + context.current, html_url: "https://github.com/bowenliang123/dsh-context/releases/tag/v" + context.current });
        }
        return response({}, 500);
      }),
    );
    render(<VendorPluginsSection />);
    await waitFor(() => {
      expect(screen.getByText("可更新")).toBeTruthy();
    });
    expect(screen.getByText(/sync-dsh-genui\.mjs/)).toBeTruthy();
    const compare = screen.getByRole("link", { name: /查看变更/ });
    expect(compare.getAttribute("href")).toBe(
      "https://github.com/omdsh-dev/dsh-genui/compare/" + genui.current + "...fffffff",
    );
  });

  it("复制同步命令会给出成功反馈", async () => {
    render(<VendorPluginsSection />);
    await waitFor(() => {
      expect(screen.getAllByText("已对齐")).toHaveLength(8);
    });
    fireEvent.click(screen.getByRole("button", { name: "复制 dsh-genui 同步命令" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("node scripts/sync-dsh-genui.mjs --go --skill --assets");
    });
    expect(screen.getByText("已复制")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "复制 dsh-context 同步命令" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenLastCalledWith(
        "node scripts/sync-dsh-context.mjs --tag v" + VENDOR_PLUGINS[1]!.current,
      );
    });
  });

  it("全局重新检测会再次请求八个官方版本", async () => {
    render(<VendorPluginsSection />);
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(8));
    fireEvent.click(screen.getByRole("button", { name: "重新检测全部上游插件" }));
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(16));
  });

  it("boot 本土插件卡：包统计与管理入口直达设置分类，不占上游检测", async () => {
    render(<VendorPluginsSection />);
    const card = await waitFor(() => {
      const el = document.querySelector('[data-vp-plugin="boot"]');
      if (el === null) throw new Error("boot card not rendered yet");
      return el as HTMLElement;
    });
    expect(within(card).getByText("本土插件")).toBeTruthy();
    expect(within(card).getByText("2 个动画包")).toBeTruthy();
    expect(within(card).getByText("激活：内置 · 星谷")).toBeTruthy();
    expect(within(card).queryByRole("button", { name: /重新检测/ })).toBeNull();

    useAppStore.setState({ pendingSettingsCategory: null, pendingSettingsTab: null });
    fireEvent.click(within(card).getByRole("button", { name: "管理动画包" }));
    expect(useAppStore.getState().pendingSettingsCategory).toBe("boot");
    useAppStore.setState({ pendingSettingsCategory: null, pendingSettingsTab: null });
  });

  it("限流时显示「未确认」和具体原因，不假装最新", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({}, 403)));
    render(<VendorPluginsSection />);
    await waitFor(() => {
      expect(screen.getAllByText("未确认", { selector: ".vp-badge" })).toHaveLength(8);
    });
    expect(screen.getAllByText("GitHub API 已限流，请稍后重试")).toHaveLength(8);
    expect(screen.queryByText("可更新")).toBeNull();
    expect(screen.queryByText("已对齐")).toBeNull();
  });
});
