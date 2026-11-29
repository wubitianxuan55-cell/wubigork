// pages/memory-hub/NeuralView.tsx — 神经网络视图（Canvas 2D）。
//
// 数据诚实：只有真实的记忆节点（GaeaMemoryGraph：在用条目）才成为光点，连线
// 只来自后端算出的向量相似度；没有向量引擎时只有节点，界面如实标注。簇 = 板块 +
// 归属分组，排法见 neuralLayout.ts（确定性，不做物理模拟）。最近一次召回命中的
// 节点被点亮（召回轨迹实时可见）。
//
// 性能：DPR ≤ 2、30fps 上限、页面不可见或板块不在前台时停画、减少动态时静止。
// 可访问性：画布本身 role=img 带摘要；逐条浏览走「记忆」列表（键盘可达）。

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { PauseOutlined, CaretRightOutlined, ReloadOutlined } from "@ant-design/icons";
import type { MemGraphView } from "../../gaea/lib/types";
import { resolveThemeColor, resolveThemeColorRGB } from "../../utils/theme";
import { BOARD_LABEL, BOARD_ORDER, simPercent } from "./logic";
import { hitTest, layoutNetwork, type NetworkLayout } from "./neuralLayout";

export interface NeuralViewProps {
  data: MemGraphView | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  /** 最近一次召回命中的节点 id（点亮）。 */
  lit: ReadonlySet<string>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  minSim: number;
  onMinSim: (v: number) => void;
  /** 板块在前台（keepAlive 下后台不画）。 */
  active: boolean;
}

interface RGB { r: number; g: number; b: number }
const FALLBACK: RGB = { r: 140, g: 150, b: 160 };

function rgba(c: RGB, a: number): string {
  return `rgba(${c.r},${c.g},${c.b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

/** 主题令牌可能是 color() / oklch() / color-mix() 等任何写法，正则认不全：交给
 *  canvas 画一个像素再读回来，任何合法 CSS 颜色都能归一成 RGB。 */
function pixelRGB(cssColor: string): RGB | null {
  if (typeof document === "undefined") return null;
  try {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = cssColor;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    if (d[3] === 0) return null;
    return { r: d[0], g: d[1], b: d[2] };
  } catch {
    return null;
  }
}

/** 板块识别色：走主题的领域色板（--gaea-chart-*，与关系图谱同一来源），令牌缺失时
 *  回落成强调色掺前景色。 */
const BOARD_COLOR_SPEC: Record<string, string> = {
  office: "var(--gaea-chart-1, var(--accent))",
  wenxue: "var(--gaea-chart-9, color-mix(in srgb, var(--accent) 46%, var(--fg)))",
  huimeng: "var(--gaea-chart-4, color-mix(in srgb, var(--accent) 64%, var(--fg)))",
  chat: "var(--gaea-chart-6, color-mix(in srgb, var(--accent) 24%, var(--fg)))",
};

function readPalette(): { boards: Record<string, RGB>; fg: RGB } {
  const get = (spec: string) => {
    const resolved = resolveThemeColor(spec);
    return resolveThemeColorRGB(resolved) ?? pixelRGB(resolved) ?? FALLBACK;
  };
  const boards: Record<string, RGB> = {};
  for (const [k, spec] of Object.entries(BOARD_COLOR_SPEC)) boards[k] = get(spec);
  return { boards, fg: get("var(--fg)") };
}

const FRAME_MS = 1000 / 30;

export function NeuralView(p: NeuralViewProps) {
  const { data, lit, selectedId, minSim, active } = p;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const reducedRef = useRef(false);

  const nodeSource = data?.nodes;
  const nodes = useMemo(() => nodeSource ?? [], [nodeSource]);
  const multiBoard = useMemo(
    () => new Set(nodes.map((n) => n.board)).size > 1,
    [nodes],
  );
  const layout: NetworkLayout = useMemo(
    () => layoutNetwork(nodes, size.w, size.h, BOARD_ORDER),
    [nodes, size.w, size.h],
  );

  // 容器尺寸。
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // 减少动态：跟随壳层 class，设置变化时跟上。
  useEffect(() => {
    if (typeof document === "undefined") return;
    const check = () => {
      reducedRef.current = !!document.querySelector(".ui-reduced-motion")
        || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    };
    check();
    const root = document.getElementById("root");
    if (!root || typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(check);
    obs.observe(root, { attributes: true, subtree: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  // 绘制循环。最新输入都放 ref，循环体不重建。
  const input = useRef({ layout, links: data?.links ?? [], lit, selectedId, hoverId, paused, active, multiBoard, byId: new Map(nodes.map((n) => [n.id, n])) });
  input.current = { layout, links: data?.links ?? [], lit, selectedId, hoverId, paused, active, multiBoard, byId: new Map(nodes.map((n) => [n.id, n])) };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || size.w <= 0 || size.h <= 0) return;
    let raf = 0;
    let last = 0;
    let stopped = false;
    const dpr = Math.min(2, (typeof devicePixelRatio === "number" && devicePixelRatio) || 1);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    let palette = readPalette();

    const draw = (now: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(draw);
      if (now - last < FRAME_MS) return;
      last = now;
      if (document.hidden || !input.current.active) return;
      const cur = input.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);

      const t = now / 1000;
      const still = cur.paused || reducedRef.current;
      const pos = (id: string) => {
        const n = cur.layout.nodes.get(id);
        if (!n) return null;
        // 呼吸漂移：幅度 1.5px，每点相位不同；静止模式为 0。
        const amp = still ? 0 : 1.5;
        const ph = (id.length * 0.37) % 6.283;
        return { x: n.x + Math.sin(t * 0.6 + ph) * amp, y: n.y + Math.cos(t * 0.5 + ph * 1.3) * amp, r: n.r };
      };
      const focus = cur.hoverId ?? cur.selectedId;
      const neighbors = new Set<string>();
      if (focus) for (const l of cur.links) {
        if (l.source === focus) neighbors.add(l.target);
        if (l.target === focus) neighbors.add(l.source);
      }

      // 连线：透明度随相似度；与焦点相连的高亮。
      for (const l of cur.links) {
        const a = pos(l.source);
        const b = pos(l.target);
        if (!a || !b) continue;
        const on = focus && (l.source === focus || l.target === focus);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        // 轻微弧线：控制点向簇心外侧偏一点，避免全部连成直线网。
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        ctx.quadraticCurveTo(mx - dy * 0.08, my + dx * 0.08, b.x, b.y);
        ctx.strokeStyle = on ? rgba(palette.fg, 0.55) : rgba(palette.fg, 0.06 + l.sim * 0.16);
        ctx.lineWidth = on ? 1.4 : 0.8 + l.sim * 0.6;
        ctx.stroke();
      }

      // 节点。
      for (const n of cur.layout.nodes.values()) {
        const meta = cur.byId.get(n.id);
        const c = palette.boards[meta?.board ?? ""] ?? palette.fg;
        const q = pos(n.id);
        if (!q) continue;
        const isLit = cur.lit.has(n.id);
        const isSel = n.id === cur.selectedId;
        const isHov = n.id === cur.hoverId;
        const dim = focus && focus !== n.id && !neighbors.has(n.id) && !isLit;
        const pulse = still ? 0.5 : (Math.sin(t * 3 + n.x * 0.05) + 1) / 2;
        if (isLit || isSel || isHov) {
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r + 5 + (isLit ? pulse * 3 : 0), 0, Math.PI * 2);
          ctx.strokeStyle = rgba(c, isLit ? 0.35 + pulse * 0.3 : 0.7);
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
        ctx.fillStyle = rgba(c, dim ? 0.28 : isLit ? 1 : 0.82);
        if (isLit || meta?.pinned) {
          ctx.shadowColor = rgba(c, 0.8);
          ctx.shadowBlur = isLit ? 10 + pulse * 8 : 6;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
        if (meta?.pinned) {
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r + 2.2, 0, Math.PI * 2);
          ctx.strokeStyle = rgba(c, dim ? 0.25 : 0.75);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // 簇标签：归属分组名，小字、淡色，写在簇心上方。
      ctx.font = "500 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const g of cur.layout.groups) {
        if (cur.layout.groups.length <= 1) break;
        ctx.fillStyle = rgba(palette.fg, 0.55);
        // 「板块级 / 待认领」每个板块都可能有：多板块时写明是哪个板块的。
        const generic = g.label === "板块级" || g.label === "待认领";
        const text = generic && cur.multiBoard ? `${BOARD_LABEL[g.board] ?? g.board} · ${g.label}` : g.label;
        const name = text.length > 18 ? `${text.slice(0, 17)}…` : text;
        ctx.fillText(name, g.x, g.y - g.radius - 8 < 10 ? g.y + g.radius + 10 : g.y - g.radius - 8);
      }

      // 悬浮 / 选中的节点标签。
      const labelId = cur.hoverId ?? cur.selectedId;
      const labelNode = labelId ? cur.layout.nodes.get(labelId) : null;
      if (labelNode) {
        const meta = labelId ? cur.byId.get(labelId) : undefined;
        const text = meta?.title || "";
        ctx.font = "600 12px system-ui, sans-serif";
        const tw = ctx.measureText(text).width;
        const bx = Math.max(6, Math.min(size.w - tw - 20, labelNode.x - tw / 2 - 7));
        const by = labelNode.y - labelNode.r - 28 < 6 ? labelNode.y + labelNode.r + 10 : labelNode.y - labelNode.r - 28;
        ctx.fillStyle = rgba(palette.fg, 0.08);
        ctx.strokeStyle = rgba(palette.fg, 0.22);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw + 14, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = rgba(palette.fg, 0.92);
        ctx.fillText(text, bx + 7 + tw / 2, by + 11);
      }
    };

    // 主题色在壳层令牌变化后重读（探针很便宜，跟着壳层 class 变化走）。
    let themeObs: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined" && document.documentElement) {
      themeObs = new MutationObserver(() => {
        palette = readPalette();
      });
      themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    }
    palette = readPalette();
    raf = requestAnimationFrame(draw);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      themeObs?.disconnect();
    };
  }, [size.w, size.h]);

  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const hit = hitTest(layout, e.clientX - rect.left, e.clientY - rect.top);
    setHoverId(hit?.id ?? null);
    e.currentTarget.style.cursor = hit ? "pointer" : "default";
  };

  const total = nodes.length;
  const summary = data
    ? `${total} 条记忆，${data.links.length} 条相似连线${data.semantic ? "" : "（语义连线不可用）"}`
    : "网络读取中";

  return (
    <div className="neural" data-testid="memory-neural">
      <div className="neural-stage" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="neural-canvas"
          role="img"
          aria-label={`记忆网络：${summary}`}
          onPointerMove={onMove}
          onPointerLeave={() => setHoverId(null)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const hit = hitTest(layout, e.clientX - rect.left, e.clientY - rect.top);
            p.onSelect(hit?.id ?? null);
          }}
        />
        {p.loading && !data && (
          <div className="neural-state" role="status">正在读取记忆网络…</div>
        )}
        {p.error && (
          <div className="neural-state neural-state--error" role="alert">
            <span>{p.error}</span>
            <button type="button" className="mh-btn" onClick={p.onRetry}>
              <ReloadOutlined aria-hidden="true" />重新加载
            </button>
          </div>
        )}
        {data && total === 0 && !p.error && (
          <div className="neural-state" role="status">还没有记忆。在「记忆」里新建，或等模型经确认卡记下第一条。</div>
        )}
        {data && data.note && total > 0 && (
          <div className="neural-note" role="status">{data.note}</div>
        )}
      </div>

      <footer className="neural-foot">
        <div className="neural-legend" aria-label="图例">
          {BOARD_ORDER.filter((b) => nodes.some((n) => n.board === b)).map((b) => (
            <span key={b} className="neural-key" data-board={b}>
              <i aria-hidden="true" />
              {BOARD_LABEL[b]}
              <small>{nodes.filter((n) => n.board === b).length}</small>
            </span>
          ))}
          <span className="neural-key">
            <i className="is-ring" aria-hidden="true" />
            外环 = 已固化
          </span>
          <span className="neural-key">
            <i className="is-lit" aria-hidden="true" />
            亮起 = 最近一次召回命中
          </span>
        </div>
        <div className="neural-ctl" role="group" aria-label="网络显示">
          <label className="neural-range">
            连线阈值 {simPercent(minSim)}
            <input
              type="range"
              min={30}
              max={80}
              step={5}
              value={Math.round(minSim * 100)}
              onChange={(e) => p.onMinSim(Number(e.target.value) / 100)}
              aria-label="连线相似度阈值"
            />
          </label>
          <button
            type="button"
            className={`mh-btn mh-btn--ghost${paused ? "" : " is-on"}`}
            aria-pressed={paused}
            onClick={() => setPaused((v) => !v)}
            title={paused ? "继续呼吸" : "暂停呼吸"}
          >
            {paused ? <CaretRightOutlined aria-hidden="true" /> : <PauseOutlined aria-hidden="true" />}
            {paused ? "继续" : "暂停"}
          </button>
        </div>
      </footer>
    </div>
  );
}
