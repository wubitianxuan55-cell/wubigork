// pages/memory-hub/NeuralView.tsx — 神经网络视图（Canvas 2D）。
//
// 数据诚实：只有真实的记忆节点（GaeaMemoryGraph：在用条目）才成为光点；语义连线
// 只来自后端算出的向量相似度，虚线只来自真实归属关系。簇 = 板块 + 归属分组，排法
// 见 neuralLayout.ts（确定性，不做物理模拟）。最近一次召回命中的节点被点亮。
//
// 视角：滚轮围绕指针缩放；拖拽旋转；Shift / 中键 / 右键拖拽平移；双击复位。
// 性能：DPR ≤ 2、30fps 上限、页面不可见或板块不在前台时停画、减少动态时静止。
// 可访问性：画布本身 role=img 带摘要；逐条浏览走「记忆」列表（键盘可达）。

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  CaretRightOutlined,
  PauseOutlined,
  RedoOutlined,
  ReloadOutlined,
  UndoOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from "@ant-design/icons";
import type { MemGraphView } from "../../gaea/lib/types";
import { resolveThemeColor, resolveThemeColorRGB } from "../../utils/theme";
import { BOARD_LABEL, BOARD_ORDER, simPercent } from "./logic";
import { groupKey, hitTest, layoutNetwork, type NetworkLayout } from "./neuralLayout";
import {
  INITIAL_NETWORK_VIEW,
  clampScale,
  normalizeRotation,
  rotateBy,
  screenToView,
  viewToScreen,
  zoomAtPoint,
  type NetworkView,
} from "./viewTransform";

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

interface DragState {
  pointerId: number;
  mode: "rotate" | "pan";
  startX: number;
  startY: number;
  base: NetworkView;
  moved: boolean;
}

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

function readPalette(): { boards: Record<string, RGB>; fg: RGB; bg: RGB } {
  const get = (spec: string) => {
    const resolved = resolveThemeColor(spec);
    return resolveThemeColorRGB(resolved) ?? pixelRGB(resolved) ?? FALLBACK;
  };
  const boards: Record<string, RGB> = {};
  for (const [k, spec] of Object.entries(BOARD_COLOR_SPEC)) boards[k] = get(spec);
  return {
    boards,
    fg: get("var(--fg)"),
    bg: get("var(--bg-elev, var(--bg))"),
  };
}

const FRAME_MS = 1000 / 30;

export function NeuralView(p: NeuralViewProps) {
  const { data, lit, selectedId, minSim, active } = p;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [view, setView] = useState<NetworkView>({ ...INITIAL_NETWORK_VIEW });
  const [dragMode, setDragMode] = useState<DragState["mode"] | null>(null);
  const viewRef = useRef(view);
  const dragRef = useRef<DragState | null>(null);
  const reducedRef = useRef(false);

  const updateView = useCallback((next: NetworkView) => {
    viewRef.current = next;
    setView(next);
  }, []);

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
  // 归属脉络：同板块、同工作区/板块级/待认领的条目天然属于同一簇。
  // 它们不是向量相似边，只负责把真实分组画成可读的神经骨架。
  const structuralLinks = useMemo<{ source: string; target: string; kind: "group" | "board" }[]>(() => {
    const groups = new Map<string, { board: string; nodes: MemGraphView["nodes"][number][] }>();
    for (const n of nodes) {
      const key = groupKey(n);
      const group = groups.get(key);
      if (group) group.nodes.push(n);
      else groups.set(key, { board: n.board, nodes: [n] });
    }
    const out: { source: string; target: string; kind: "group" | "board" }[] = [];
    const seen = new Set<string>();
    const add = (kind: "group" | "board", source: string, target: string) => {
      const pair = source < target ? `${source}\u0000${target}` : `${target}\u0000${source}`;
      if (source === target || seen.has(pair)) return;
      seen.add(pair);
      out.push({ kind, source, target });
    };
    for (const group of groups.values()) {
      const ids = group.nodes.map((n) => n.id);
      const ordered = ids.slice().sort();
      if (ordered.length === 2) {
        add("group", ordered[0], ordered[1]);
      } else if (ordered.length > 2) {
        for (let i = 0; i < ordered.length; i++) {
          add("group", ordered[i], ordered[(i + 1) % ordered.length]);
        }
      }
    }
    // 再按真实画布位置补板级近邻线。每条线只表达「同板块」这一结构事实；
    // 每点最多两条，条目多时也不会退化成全连接网。
    const byBoard = new Map<string, MemGraphView["nodes"][number][]>();
    for (const n of nodes) {
      const list = byBoard.get(n.board);
      if (list) list.push(n);
      else byBoard.set(n.board, [n]);
    }
    for (const boardNodes of byBoard.values()) {
      if (boardNodes.length < 2) continue;
      for (const n of boardNodes) {
        const p = layout.nodes.get(n.id);
        if (!p) continue;
        const nearest = boardNodes
          .filter((m) => m.id !== n.id)
          .map((m) => {
            const q = layout.nodes.get(m.id);
            return { id: m.id, d: q ? (q.x - p.x) ** 2 + (q.y - p.y) ** 2 : Number.POSITIVE_INFINITY };
          })
          .sort((a, b) => a.d - b.d || a.id.localeCompare(b.id))
          .slice(0, 2);
        for (const m of nearest) add("board", n.id, m.id);
      }
    }
    return out;
  }, [layout, nodes]);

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
  const input = useRef({ view, layout, links: data?.links ?? [], structuralLinks, lit, selectedId, hoverId, paused, active, multiBoard, byId: new Map(nodes.map((n) => [n.id, n])) });
  input.current = { view, layout, links: data?.links ?? [], structuralLinks, lit, selectedId, hoverId, paused, active, multiBoard, byId: new Map(nodes.map((n) => [n.id, n])) };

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
      const nodeScale = Math.pow(cur.view.scale, 0.65);
      const project = (x: number, y: number) => viewToScreen(x, y, size.w, size.h, cur.view);
      const screenGroups = cur.layout.groups.map((g) => {
        const p = project(g.x, g.y);
        return { ...g, x: p.x, y: p.y, radius: g.radius * cur.view.scale };
      });
      const pos = (id: string) => {
        const n = cur.layout.nodes.get(id);
        if (!n) return null;
        // 呼吸漂移：幅度 1.5px，每点相位不同；静止模式为 0。
        const amp = still ? 0 : 1.5;
        const ph = (id.length * 0.37) % 6.283;
        const p = project(
          n.x + Math.sin(t * 0.6 + ph) * amp,
          n.y + Math.cos(t * 0.5 + ph * 1.3) * amp,
        );
        return { x: p.x, y: p.y, r: n.r * nodeScale };
      };
      const focus = cur.hoverId ?? cur.selectedId;
      const neighbors = new Set<string>();
      if (focus) for (const l of cur.links) {
        if (l.source === focus) neighbors.add(l.target);
        if (l.target === focus) neighbors.add(l.source);
      }

      // 簇的淡光来自真实归属分组，不做假节点。它把散点读成「脑区」，
      // 而不是一串无上下文的坐标；焦点簇只多一圈很轻的边界。
      const focusMeta = focus ? cur.byId.get(focus) : undefined;
      const focusGroup = focusMeta?.group;
      for (const g of screenGroups) {
        const c = palette.boards[g.board] ?? palette.fg;
        const active = focusGroup !== undefined && g.label === focusGroup && g.board === focusMeta?.board;
        ctx.beginPath();
        ctx.arc(g.x, g.y, Math.max(g.radius + 16, 30), 0, Math.PI * 2);
        ctx.fillStyle = rgba(c, active ? 0.075 : focus ? 0.014 : 0.026);
        ctx.fill();
        if (active) {
          ctx.setLineDash([2, 7]);
          ctx.strokeStyle = rgba(c, 0.26);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 归属线连接到真实节点：同组节点画簇内环，单点簇经板级脉络接到主簇。
      // 全部是虚线，和实线语义相似边分开；有焦点时只提亮相关线。
      for (const l of cur.structuralLinks) {
        const a = pos(l.source);
        const b = pos(l.target);
        if (!a || !b) continue;
        const meta = cur.byId.get(l.source);
        const c = palette.boards[meta?.board ?? ""] ?? palette.fg;
        const on = focus !== null && (l.source === focus || l.target === focus);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        ctx.quadraticCurveTo(
          (a.x + b.x) / 2 - dy * 0.07,
          (a.y + b.y) / 2 + dx * 0.07,
          b.x,
          b.y,
        );
        ctx.setLineDash(l.kind === "group" ? [3, 4] : [2, 6]);
        ctx.strokeStyle = rgba(c, focus ? (on ? 0.74 : 0.05) : l.kind === "group" ? 0.58 : 0.28);
        ctx.lineWidth = on ? 1.45 : l.kind === "group" ? 1.15 : 1;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 语义连线：透明度随相似度；与焦点相连的高亮。与上方虚线明确分层。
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
        ctx.strokeStyle = on ? rgba(palette.fg, 0.68) : rgba(palette.fg, 0.12 + l.sim * 0.24);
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

      // 簇标签：先按真实节点数挑最有信息量的几簇，再做四向落位与碰撞避让。
      // 少于预算的簇仍可点开，悬浮/选中时节点标题会单独出现，因此不丢信息。
      ctx.font = "500 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const labelBudget = Math.max(3, Math.min(10, Math.floor(size.w / 145)));
      const groupsByWeight = screenGroups
        .map((group, index) => ({ group, index }))
        .sort((a, b) => b.group.count - a.group.count || a.index - b.index)
        .slice(0, labelBudget);
      const focusSlot = focusGroup === undefined
        ? null
        : screenGroups.find((g) => g.label === focusGroup && g.board === focusMeta?.board) ?? null;
      if (focusSlot && !groupsByWeight.some((x) => x.group.key === focusSlot.key)) {
        groupsByWeight.push({ group: focusSlot, index: screenGroups.indexOf(focusSlot) });
      }
      const labelSlots = groupsByWeight
        .sort((a, b) => a.index - b.index)
        .map((x) => x.group);
      const occupied: { x: number; y: number; w: number; h: number }[] = [];
      const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
        a.x < b.x + b.w + 5 && a.x + a.w + 5 > b.x && a.y < b.y + b.h + 5 && a.y + a.h + 5 > b.y;
      for (const g of labelSlots) {
        // 「板块级 / 待认领」每个板块都可能有：多板块时写明是哪个板块的。
        const generic = g.label === "板块级" || g.label === "待认领";
        const full = generic && cur.multiBoard ? `${BOARD_LABEL[g.board] ?? g.board} · ${g.label}` : g.label;
        let name = full;
        const maxTextWidth = Math.min(176, Math.max(72, size.w * 0.16));
        if (ctx.measureText(name).width > maxTextWidth) {
          while (name.length > 2 && ctx.measureText(`${name}…`).width > maxTextWidth) name = name.slice(0, -1);
          name = `${name}…`;
        }
        const tw = ctx.measureText(name).width;
        const boxW = tw + 29;
        const boxH = 22;
        const aboveY = g.y - g.radius - boxH - 9;
        const belowY = g.y + g.radius + 9;
        const candidates = [
          { x: g.x - boxW / 2, y: aboveY },
          { x: g.x - boxW / 2, y: belowY },
          { x: g.x + g.radius + 9, y: g.y - boxH / 2 },
          { x: g.x - g.radius - boxW - 9, y: g.y - boxH / 2 },
        ].map((p) => ({
          ...p,
          x: Math.max(5, Math.min(size.w - boxW - 5, p.x)),
          y: Math.max(5, Math.min(size.h - boxH - 5, p.y)),
        }));
        const spot = candidates.find((p) => !occupied.some((o) => overlaps({ ...p, w: boxW, h: boxH }, o)));
        if (!spot) continue;
        occupied.push({ ...spot, w: boxW, h: boxH });

        const c = palette.boards[g.board] ?? palette.fg;
        const edgeY = spot.y > g.y ? spot.y : spot.y + boxH;
        const clusterY = spot.y > g.y ? g.y + g.radius : g.y - g.radius;
        ctx.beginPath();
        ctx.moveTo(g.x, clusterY);
        ctx.lineTo(g.x, edgeY);
        ctx.strokeStyle = rgba(c, 0.18);
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.roundRect(spot.x, spot.y, boxW, boxH, 7);
        ctx.fillStyle = rgba(palette.bg, 0.82);
        ctx.fill();
        ctx.strokeStyle = rgba(palette.fg, 0.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(spot.x + 10, spot.y + boxH / 2, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = rgba(c, 0.9);
        ctx.fill();
        ctx.fillStyle = rgba(palette.fg, 0.66);
        ctx.textAlign = "left";
        ctx.fillText(name, spot.x + 18, spot.y + boxH / 2 + 0.5);
        ctx.textAlign = "center";
      }

      // 悬浮 / 选中的节点标签。
      const labelId = cur.hoverId ?? cur.selectedId;
      const labelNode = labelId ? pos(labelId) : null;
      if (labelNode) {
        const meta = labelId ? cur.byId.get(labelId) : undefined;
        let text = (meta?.title || meta?.group || "未命名记忆").replace(/\s+/g, " ").trim();
        ctx.font = "600 12px system-ui, sans-serif";
        const maxTextWidth = Math.min(280, Math.max(100, size.w - 24));
        if (ctx.measureText(text).width > maxTextWidth) {
          while (text.length > 2 && ctx.measureText(`${text}…`).width > maxTextWidth) text = text.slice(0, -1);
          text = `${text}…`;
        }
        const tw = ctx.measureText(text).width;
        const bx = Math.max(6, Math.min(size.w - tw - 28, labelNode.x - tw / 2 - 13));
        const by = labelNode.y - labelNode.r - 28 < 6 ? labelNode.y + labelNode.r + 10 : labelNode.y - labelNode.r - 28;
        const c = palette.boards[meta?.board ?? ""] ?? palette.fg;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw + 25, 22, 7);
        ctx.fillStyle = rgba(palette.bg, 0.94);
        ctx.fill();
        ctx.strokeStyle = rgba(c, 0.48);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bx + 10, by + 11, 2.7, 0, Math.PI * 2);
        ctx.fillStyle = rgba(c, 1);
        ctx.fill();
        ctx.fillStyle = rgba(palette.fg, 0.94);
        ctx.textAlign = "left";
        ctx.fillText(text, bx + 18, by + 11.5);
        ctx.textAlign = "center";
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.w <= 0 || size.h <= 0) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const localX = (e.clientX - rect.left) * (size.w / Math.max(1, rect.width));
      const localY = (e.clientY - rect.top) * (size.h / Math.max(1, rect.height));
      const factor = Math.exp(-e.deltaY * 0.00125);
      updateView(zoomAtPoint(
        viewRef.current,
        clampScale(viewRef.current.scale * factor),
        localX,
        localY,
        size.w,
        size.h,
      ));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [size.h, size.w, updateView]);

  const hitAt = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = (e.clientX - rect.left) * (size.w / Math.max(1, rect.width));
    const localY = (e.clientY - rect.top) * (size.h / Math.max(1, rect.height));
    const current = viewRef.current;
    const world = screenToView(localX, localY, size.w, size.h, current);
    return hitTest(layout, world.x, world.y, 14 / current.scale);
  };

  const zoomBy = (factor: number) => {
    const current = viewRef.current;
    updateView(zoomAtPoint(
      current,
      clampScale(current.scale * factor),
      size.w / 2,
      size.h / 2,
      size.w,
      size.h,
    ));
  };

  const rotateStep = (degrees: number) => {
    updateView(rotateBy(viewRef.current, degrees * Math.PI / 180));
  };

  const resetView = () => {
    updateView({ ...INITIAL_NETWORK_VIEW });
    setHoverId(null);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    const mode: DragState["mode"] = e.button === 0 && !e.shiftKey ? "rotate" : "pan";
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      base: viewRef.current,
      moved: false,
    };
    setDragMode(mode);
    setHoverId(null);
    e.currentTarget.style.cursor = "grabbing";
    e.preventDefault();
  };

  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.mode === "pan") {
        updateView({ ...drag.base, panX: drag.base.panX + dx, panY: drag.base.panY + dy });
      } else {
        updateView({ ...drag.base, rotation: normalizeRotation(drag.base.rotation + dx * 0.006) });
      }
      e.currentTarget.style.cursor = "grabbing";
      return;
    }
    const hit = hitAt(e);
    setHoverId(hit?.id ?? null);
    e.currentTarget.style.cursor = hit ? "pointer" : "grab";
  };

  const finishPointer = (e: ReactPointerEvent<HTMLCanvasElement>, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setDragMode(null);
    const hit = hitAt(e);
    if (!cancelled && !drag.moved && drag.mode === "rotate") {
      p.onSelect(hit?.id ?? null);
    }
    setHoverId(hit?.id ?? null);
    e.currentTarget.style.cursor = hit ? "pointer" : "grab";
  };

  const total = nodes.length;
  const summary = data
    ? `${total} 条记忆，${data.links.length} 条语义连线，${structuralLinks.length} 条归属脉络${data.semantic ? "" : "（语义连线不可用）"}`
    : "网络读取中";

  return (
    <div className="neural" data-testid="memory-neural">
      <div className="neural-stage" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="neural-canvas"
          role="img"
          aria-label={`记忆网络：${summary}。滚轮缩放，拖拽旋转，Shift 拖动平移，双击复位。`}
          data-drag-mode={dragMode ?? "none"}
          onPointerDown={onPointerDown}
          onPointerMove={onMove}
          onPointerUp={(e) => finishPointer(e)}
          onPointerCancel={(e) => finishPointer(e, true)}
          onPointerLeave={() => {
            if (!dragRef.current) setHoverId(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
          onDoubleClick={(e) => {
            e.preventDefault();
            resetView();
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
          <div className="neural-note" role="status">
            {data.note}{structuralLinks.length > 0 ? "；虚线显示真实归属脉络" : ""}
          </div>
        )}
      </div>

      <footer className="neural-foot">
        <div className="neural-legend" aria-label="图例">
          <span className="neural-legend-title" aria-hidden="true">图例</span>
          <div className="neural-legend-boards">
            {BOARD_ORDER.filter((b) => nodes.some((n) => n.board === b)).map((b) => (
              <span key={b} className="neural-key" data-board={b}>
                <i aria-hidden="true" />
                {BOARD_LABEL[b]}
                <small>{nodes.filter((n) => n.board === b).length}</small>
              </span>
            ))}
          </div>
          <div className="neural-legend-marks">
            <span className="neural-key">
              <i className="is-semantic-line" aria-hidden="true" />
              实线 · 语义相似
            </span>
            <span className="neural-key">
              <i className="is-structural-line" aria-hidden="true" />
              虚线 · 归属脉络
            </span>
            <span className="neural-key">
              <i className="is-ring" aria-hidden="true" />
              外环 · 已固化
            </span>
            <span className="neural-key">
              <i className="is-lit" aria-hidden="true" />
              亮起 · 召回命中
            </span>
          </div>
        </div>
        <span className="neural-gesture-hint" aria-hidden="true">
          拖拽旋转 · 滚轮缩放 · Shift 拖动平移
        </span>
        <div className="neural-ctl" role="group" aria-label="网络视角与显示">
          <div className="neural-viewctl" role="group" aria-label="网络视角" data-testid="neural-view-controls">
            <button type="button" className="neural-view-btn" onClick={() => zoomBy(1 / 1.2)} aria-label="缩小网络">
              <ZoomOutOutlined aria-hidden="true" />
            </button>
            <button
              type="button"
              className="neural-view-btn neural-view-readout"
              onClick={resetView}
              title={`复位视角 · 当前旋转 ${Math.round(normalizeRotation(view.rotation) * 180 / Math.PI)}°`}
              aria-label={`复位网络视角，当前缩放 ${Math.round(view.scale * 100)}%`}
            >
              {Math.round(view.scale * 100)}%
            </button>
            <button type="button" className="neural-view-btn" onClick={() => zoomBy(1.2)} aria-label="放大网络">
              <ZoomInOutlined aria-hidden="true" />
            </button>
            <span className="neural-ctl-sep" aria-hidden="true" />
            <button type="button" className="neural-view-btn" onClick={() => rotateStep(-15)} aria-label="向左旋转 15 度">
              <UndoOutlined aria-hidden="true" />
            </button>
            <button type="button" className="neural-view-btn" onClick={() => rotateStep(15)} aria-label="向右旋转 15 度">
              <RedoOutlined aria-hidden="true" />
            </button>
          </div>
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
