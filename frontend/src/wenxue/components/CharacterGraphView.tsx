import { useEffect, useMemo, useRef } from "react";
import { createChart } from "../../genui/vendor/client/echarts-lazy";
import { buildCharacterGraph } from "../lib/characterGraph";

// CharacterGraphView — 人物关系拓扑图（fb2 T7）：角色卡「关系」节纯前端解析
// （lib/characterGraph.ts），vendored echarts force graph 渲染。资产随包在
// public/genui-assets/，必须走官方懒加载器（createChart），不走 window.echarts
//（echartRenderBridge 纪律注释：随包产物非 UMD）。运行时实例支持 .on（渲染桥
// 自己就在用 .once）——消费侧放宽类型，vendored 零改动。
//
// v1 边界：无卡关系对象（薛家/已故未立卡）不建虚节点防误边；hover 高亮邻居
// 并亮出双向关系句；点击节点回档案选中该卡。

interface RuntimeECharts {
  setOption: (opt: unknown, notMerge?: boolean) => void;
  resize: () => void;
  dispose: () => void;
  on?: (event: string, cb: (params: { name?: string; dataType?: string }) => void) => void;
}

interface Props {
  cards: Array<{ path: string; name: string; text: string }>;
  onOpenCard: (path: string) => void;
}

export function CharacterGraphView({ cards, onOpenCard }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const graph = useMemo(() => buildCharacterGraph(cards), [cards]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || graph.nodes.length === 0) return;
    let disposed = false;
    let instance: RuntimeECharts | null = null;
    let ro: ResizeObserver | null = null;
    void createChart(
      el,
      {
        tooltip: {
          formatter: (p: { dataType?: string; name?: string; data?: { value?: number; value2?: string } }) => {
            if (p.dataType === "edge") return p.data?.value2 ?? "";
            if (p.dataType === "node") return `${p.name ?? ""}：${p.data?.value ?? 0} 条关系线`;
            return "";
          },
        },
        series: [
          {
            type: "graph",
            layout: "force",
            roam: true,
            draggable: true,
            data: graph.nodes.map((n) => ({
              name: n.name,
              path: n.path,
              symbolSize: 16 + Math.min(30, n.degree * 7),
              value: n.degree,
            })),
            links: graph.edges.map((e) => ({
              source: e.source,
              target: e.target,
              value2: e.labels.join("\n"),
            })),
            label: { show: true, fontSize: 11, color: "#9aa3af" }, // hex-exempt（echarts canvas 不解 CSS 变量）
            edgeLabel: {
              show: false,
              fontSize: 10,
              color: "#9aa3af", // hex-exempt（echarts canvas 不解 CSS 变量）
              formatter: (p: { data?: { value2?: string } }) => p.data?.value2 ?? "",
            },
            emphasis: {
              focus: "adjacency",
              label: { show: true, fontWeight: 700, fontSize: 12 },
              edgeLabel: { show: true },
            },
            force: { repulsion: 300, edgeLength: [70, 170], gravity: 0.08 },
            lineStyle: { color: "#6b7280", opacity: 0.5, width: 1.2, curveness: 0.08 }, // hex-exempt（echarts canvas 不解 CSS 变量）
          },
        ],
      } as unknown,
      undefined,
      "full",
    )
      .then((inst) => {
        if (disposed) {
          inst.dispose();
          return;
        }
        instance = inst as RuntimeECharts;
        ro = new ResizeObserver(() => instance?.resize());
        ro.observe(el);
        instance.on?.("click", (params) => {
          if (params.dataType !== "node") return;
          const hit = graph.nodes.find((n) => n.name === params.name);
          if (hit) onOpenCard(hit.path);
        });
      })
      .catch(() => {
        // 资产装载失败：面板如实降级为文字提示（上游 EChartNode 同纪律）。
        if (!disposed) {
          el.textContent =
            "关系图引擎装载失败（echarts 资产不可用）——关系内容仍可在各卡「关系」节查看。";
        }
      });
    return () => {
      disposed = true;
      ro?.disconnect();
      instance?.dispose();
      instance = null;
    };
  }, [graph, onOpenCard]);

  if (cards.length === 0) return null;
  return (
    <div
      className="flex flex-col"
      style={{ height: "calc(100vh - 300px)", minHeight: 380 }}
      data-testid="wenxue-character-graph"
    >
      <div className="px-1 pb-2 text-[11px] leading-relaxed text-fg-faint">
        拓扑图由各卡「关系」节即时解析（别名=文件名/一级标题/括号备注）；点节点回档案，滚轮缩放、节点可拖拽。
        {graph.edges.length === 0
          ? " 当前未解析出关系线：在角色卡「关系」节按「- 角色名：关系描述」逐行登记即可。"
          : ""}
      </div>
      <div ref={hostRef} className="min-h-0 flex-1" />
    </div>
  );
}
