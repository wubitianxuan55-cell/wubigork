// echartRenderBridge 集成测试：模拟 Wails 事件投递 → 捕获监听者 → 上游
// createChart（资产已登记形态，对应宿主内联 bundle）→ 全链走到绑定回传。传输链
// 是本模块存在的理由（2026-12-03 CDP 假设未实测翻车的教训），这条链必须有测试守着。
// 同日第二批教训：①回传绑定没挂到 Wails 门面时前端拿到 undefined，旧实现把
// TypeError 吞进 try/catch——三单干等 60 秒零日志；②随包 echarts-full.js 不是 UMD、
// 不定义 window.echarts，自己 eval 的装载假设在装机探针里才被抓到。渲染必须走
// 上游 createChart（同一装载器=与对话面板同一内核）。
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountEchartRenderBridge } from "./echartRenderBridge";
import { createChart } from "../vendor/client/echarts-lazy.ts";

vi.mock("../vendor/client/echarts-lazy.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../vendor/client/echarts-lazy.ts")>();
  // 包一层 spy：缺省走上游真实实现，个别用例可注入「装包失败」。
  return { ...actual, createChart: vi.fn(actual.createChart) };
});

interface Captured {
  handler: (data: unknown) => void;
  off: () => void;
}

const results: Array<Record<string, unknown>> = [];
const logs: string[] = [];
let captured: Captured | null = null;

// 资产已登记形态：上游 loadGenuiAsset 见 __GenuiAssets__.echartsFull 已在就不再
// 注 <script>（jsdom 不执行外链脚本）。假引擎记录收到的 option 与像素比。
const seen: Array<{ option: Record<string, unknown>; engine: string }> = [];
function installAsset(): void {
  (window as unknown as { __GenuiAssets__?: unknown }).__GenuiAssets__ = {
    echartsFull: {
      createChart(el: HTMLElement, option: Record<string, unknown>) {
        seen.push({ option, engine: "full" });
        const w = Number(/width:\s*(\d+)px/.exec(el.style.cssText)?.[1] ?? 0);
        const h = Number(/height:\s*(\d+)px/.exec(el.style.cssText)?.[1] ?? 0);
        return {
          setOption() {},
          getDataURL(o: { pixelRatio: number }) {
            return `data:image/png;base64,${btoa(`${w}x${h}@${o.pixelRatio}`)}`;
          },
          dispose() {},
          once(_event: string, handler: () => void) {
            handler(); // 真实例在渲染完成后异步触发；这里同步触发
          },
        };
      },
    },
  };
}

type Backend = "ok" | "fail" | "missing-bundle";

function installShell(backend: Backend, binding: "ok" | "missing" | "rejects" = "ok"): void {
  if (backend === "ok") installAsset();
  if (backend === "fail") vi.mocked(createChart).mockRejectedValueOnce(new Error("boom"));
  if (backend === "missing-bundle") vi.mocked(createChart).mockRejectedValueOnce(new Error("genui asset 'echarts-full.js' failed to load"));
  (window as unknown as { runtime?: unknown }).runtime = {
    EventsOn(_name: string, handler: (data: unknown) => void): () => void {
      captured = { handler, off: () => {} };
      return captured.off;
    },
  };
  const app: Record<string, unknown> = {
    // 真机 window.go.* 上挂的是 Go 方法名：代理层把前端名 LogFrontendError 映射成
    // GaeaLogFrontendError 再查（mappings.ts）。mock 用前端名会让日志通道「静默不可用」。
    GaeaLogFrontendError: vi.fn(async (message: string) => {
      logs.push(message);
      return {};
    }),
  };
  if (binding === "ok") {
    app.GenuiEchartRenderResult = vi.fn(async (argsJson: string) => {
      results.push(JSON.parse(argsJson) as Record<string, unknown>);
      return { ok: true };
    });
  } else if (binding === "rejects") {
    app.GenuiEchartRenderResult = vi.fn(async () => {
      throw new Error("binding down");
    });
  }
  (window as unknown as { go?: unknown }).go = { app: { App: app } };
}

function fire(id: string, option = "{}"): void {
  captured!.handler({ id, option, width: 400, height: 300, pixelRatio: 1, background: "white" });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(createChart).mockReset();
  delete (window as unknown as { runtime?: unknown }).runtime;
  delete (window as unknown as { go?: unknown }).go;
  delete (window as unknown as { __GenuiAssets__?: unknown }).__GenuiAssets__;
  delete (window as unknown as { __echartsBridgeMounted?: boolean }).__echartsBridgeMounted;
  captured = null;
  results.length = 0;
  logs.length = 0;
  seen.length = 0;
});

describe("echartRenderBridge 事件桥全链", () => {
  it("事件→上游 createChart（full 引擎）→绑定回传 dataURL", async () => {
    installShell("ok");
    mountEchartRenderBridge();
    expect(captured).not.toBeNull();

    captured!.handler({
      id: "job-1",
      option: '{"series":[{"type":"bar","data":[1,2]}]}',
      width: 605,
      height: 340,
      pixelRatio: 3,
      background: "white",
    });
    await vi.waitFor(() => {
      expect(results.filter((r) => r.id === "job-1")).toHaveLength(1);
    });
    // 挂载哨兵（__mount_ping__）随订阅回执一次；按 job id 过滤断言。
    expect(results[0]?.id).toBe("__mount_ping__");
    expect(results[1]?.id).toBe("job-1");
    // 画布与像素比原样交给渲染器（文档契约：605×340px@x3）
    expect(results[1]?.dataUrl).toBe(`data:image/png;base64,${btoa("605x340@3")}`);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0]?.engine).toBe("full");
    expect(seen[0]?.option.animation).toBe(false); // 静态图必须关动画
    expect((seen[0]?.option.series as unknown[]).length).toBe(1);
    // 幂等：二次挂载不重复订阅
    mountEchartRenderBridge();
    expect(typeof captured!.off).toBe("function");
  });

  it("渲染异常经 binding 回传 error，不静默吞", async () => {
    installShell("fail");
    mountEchartRenderBridge();
    fire("job-2");
    await vi.waitFor(() => {
      expect(results.filter((r) => r.id === "job-2")).toHaveLength(1);
    });
    const job2 = results.find((r) => r.id === "job-2")!;
    expect(String(job2.error)).toContain("boom");
  });

  it("bundle 缺失同样回传 error 而非挂死", async () => {
    installShell("missing-bundle");
    mountEchartRenderBridge();
    fire("job-3");
    await vi.waitFor(() => {
      expect(results.filter((r) => r.id === "job-3")).toHaveLength(1);
    });
    const job3 = results.find((r) => r.id === "job-3")!;
    expect(String(job3.error)).toContain("echarts-full.js");
  });

  it("回传绑定缺失：不标记挂载、不订阅、上报日志（Go 侧据此快失败）", async () => {
    installShell("ok", "missing");
    mountEchartRenderBridge();
    expect((window as unknown as { __echartsBridgeMounted?: boolean }).__echartsBridgeMounted).toBeUndefined();
    expect(captured).toBeNull();
    // 日志通道经微任务上报（与 proxy.ts 的 invoke 同款时序）
    await vi.waitFor(() => {
      expect(logs.some((l) => l.includes("GenuiEchartRenderResult 不存在"))).toBe(true);
    });
  });

  it("回传调用被拒：上报日志，不产生未处理拒绝", async () => {
    installShell("ok", "rejects");
    mountEchartRenderBridge();
    expect((window as unknown as { __echartsBridgeMounted?: boolean }).__echartsBridgeMounted).toBe(true);
    fire("job-5");
    await vi.waitFor(() => {
      expect(logs.some((l) => l.includes("job=job-5") && l.includes("binding down"))).toBe(true);
    });
  });

  it("事件形状不符：上报日志而不是静默丢弃", async () => {
    installShell("ok");
    mountEchartRenderBridge();
    captured!.handler({ nope: 1 });
    await vi.waitFor(() => {
      expect(logs.some((l) => l.includes("形状不符"))).toBe(true);
    });
  });

  it("无 Wails runtime（纯浏览器）时挂载静默跳过", () => {
    delete (window as unknown as { runtime?: unknown }).runtime;
    mountEchartRenderBridge();
    expect((window as unknown as { __echartsBridgeMounted?: boolean }).__echartsBridgeMounted).toBeUndefined();
  });
});
