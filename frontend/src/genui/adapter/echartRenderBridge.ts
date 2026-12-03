// echart_render 事件桥的前端半边：监听 genui:echart:render，用上游自带的
// createChart（vendor/client/echarts-lazy.ts，按需装载已随包的 echarts-full.js）
// 离屏渲染（animation 关），dataURL 经 App.GenuiEchartRenderResult 绑定回传给
// 等待中的 Go 工具。生产壳不开 CDP 调试口（9333 只在 dev/debug 构建存在），
// 这条事件桥是 echart_render 的唯一渲染通道（2026-12-03 实弹改道）。
// 根 App 挂载一次（mountEchartRenderBridge 幂等）。
//
// 纪律：监听者跑在事件回调里，任何失败都必须落到 gaea.log——往外抛只会变成
// 无人接的 rejection，工具侧干等 60 秒（2026-12-03 实弹：回传绑定没挂到 Wails
// 门面，app.GenuiEchartRenderResult 是 undefined，三单全超时且全程零日志）。
// 渲染必须走上游 createChart，不自己 eval 资产包：随包的 echarts-full.js 不是
// ECharts 的 UMD 版，它把引擎登记在 globalThis.__GenuiAssets__.echartsFull 上、
// 不定义 window.echarts（同日装机探针实抓「echarts 装载失败」）。同一装载器=
// 对话面板与文档图同一渲染内核。
import { app } from "../../gaea/lib/bridge";
import { setGenuiAssetBase } from "../vendor/client/asset-loader.ts";
import { createChart } from "../vendor/client/echarts-lazy.ts";

interface RenderJob {
  id: string;
  option: string;
  width: number;
  height: number;
  pixelRatio: number;
  background: string;
}

declare global {
  interface Window {
    __echartsBridgeMounted?: boolean;
  }
}

/** 上游 createChart 返回的实例之外，本桥还用到真 ECharts 实例的三个成员。 */
interface RenderChart {
  setOption(option: Record<string, unknown>): void;
  getDataURL(opts: { type: string; pixelRatio: number; backgroundColor: string }): string;
  dispose(): void;
  once(event: "finished", handler: () => void): void;
  getZr?(): { flush?(): void };
}

/** 等渲染真正落到画布上：ECharts 的绘制走 zrender 动画帧，不是 setOption 同步
 * 完成，紧跟其后的 getDataURL 会拿到空白图。优先等 finished 事件；兜底定时 +
 * 强制 flush（窗口不可见时动画帧被挂起，finished 可能不来）。 */
async function settled(chart: RenderChart, option: Record<string, unknown>): Promise<void> {
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 3000);
    try {
      chart.once("finished", () => {
        window.clearTimeout(timer);
        resolve();
      });
      // 上游 createChart 内部已 setOption 过一次；监听挂好后再设一次同一份
      // option（无数据变化）只为触发一轮渲染并让 finished 可被等到。
      chart.setOption(option);
    } catch {
      window.clearTimeout(timer);
      resolve();
    }
  });
  try {
    chart.getZr?.().flush?.();
  } catch {
    // flush 不是硬依赖：旧实例没有该方法时按已渲染处理
  }
}

async function renderJob(job: RenderJob): Promise<string> {
  const option = JSON.parse(job.option) as Record<string, unknown>;
  option.animation = false;
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:-99999px;top:0;width:${job.width}px;height:${job.height}px;`;
  el.style.background = job.background;
  document.body.appendChild(el);
  let chart: RenderChart | undefined;
  try {
    chart = (await createChart(el, option, undefined, "full")) as unknown as RenderChart;
    await settled(chart, option);
    return chart.getDataURL({ type: "png", pixelRatio: job.pixelRatio, backgroundColor: job.background });
  } finally {
    try {
      chart?.dispose();
    } catch {
      // dispose 失败不影响回传
    }
    el.remove();
  }
}

/** 上报到 gaea.log（LogFrontendError）；日志通道自身不可用时静默。 */
function logFrontend(message: string): void {
  const lfe = app.LogFrontendError;
  if (typeof lfe !== "function") return;
  try {
    void Promise.resolve()
      .then(() => lfe(message))
      .catch(() => {});
  } catch {
    // 日志通道自身故障：静默降级
  }
}

/** 回传给 Go（GenuiEchartRenderResult）。绑定缺失或调用失败只上报，绝不外抛。 */
function reportToGo(id: string, body: Record<string, unknown>, stage: string): void {
  const send = app.GenuiEchartRenderResult;
  if (typeof send !== "function") {
    logFrontend(`echart 渲染桥回传失败（${stage}，job=${id}）：回传绑定 GenuiEchartRenderResult 不存在（Wails 门面未生成该绑定）`);
    return;
  }
  void Promise.resolve()
    .then(() => send(JSON.stringify({ id, ...body })))
    .catch((e: unknown) => {
      logFrontend(`echart 渲染桥回传失败（${stage}，job=${id}）：${String((e as Error)?.message ?? e)}`);
    });
}

async function handleJob(raw: unknown): Promise<void> {
  const job = raw as RenderJob;
  if (typeof job?.id !== "string" || typeof job?.option !== "string") {
    logFrontend(`echart 渲染桥收到形状不符的事件（缺 id/option 字符串字段）：${JSON.stringify(raw)?.slice(0, 200)}`);
    return;
  }
  try {
    const dataUrl = await renderJob(job);
    reportToGo(job.id, { dataUrl }, "渲染成功回传");
  } catch (e) {
    reportToGo(job.id, { error: String((e as Error)?.message ?? e) }, "渲染失败回传");
  }
}

/** 根 App 挂载一次；无 Wails runtime（纯浏览器/测试）时静默跳过。 */
export function mountEchartRenderBridge(): void {
  if (typeof window === "undefined" || window.__echartsBridgeMounted) return;
  const rt = (window as unknown as { runtime?: { EventsOn(name: string, fn: (data: unknown) => void): () => void } }).runtime;
  if (typeof rt?.EventsOn !== "function") return;
  // 回传口缺失 = 接线没完成：不标记挂载（Go 侧据此快失败并如实报「监听者未挂载」），
  // 只上报日志。标记了挂载却回传不了，就是「三单干等 60 秒零日志」的旧病。
  if (typeof app.GenuiEchartRenderResult !== "function") {
    logFrontend("echart 渲染桥未挂载：回传绑定 GenuiEchartRenderResult 不存在（Wails 门面未生成该绑定）");
    return;
  }
  window.__echartsBridgeMounted = true;
  // 资产基址与对话面板同源（public/genui-assets/，sync 脚本拷入）；幂等赋值。
  setGenuiAssetBase("/genui-assets/");
  rt.EventsOn("genui:echart:render", (data: unknown) => {
    void handleJob(data);
  });
  // 挂载哨兵：证明「前端已订阅且回传口通」这一环（桥侧按未知 job 只计数）。
  reportToGo("__mount_ping__", {}, "挂载哨兵");
}
