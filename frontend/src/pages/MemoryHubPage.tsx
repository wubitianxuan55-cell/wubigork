// MemoryHubPage.tsx — 记忆中枢（一级板块）。2026-11-29 记忆体系从零重建，界面按
// 「脑舞台」设计简报重做（design-system/gaea/pages/memoryhub.md）：
//
//   · 场景优先：神经网络铺满整页当底——板块是脑区、工作区是簇、一条记忆是一个
//     光点，连线来自后端算出的向量相似度。它不是页签之一，而是首页本身。
//   · 悬浮层，不是栏：没有左轨 / 状态条 / 检查器三件套。左上是召回框（问一件事，
//     命中的光点亮起来），右上是一排贴边状态，右侧浮出笔记卡，底部一排层切换
//     （网络 / 记忆 / 固化 / 反馈 / 资料）。
//   · 内容即界面：记忆是念卡与笔记卡，不是表格行；正文当文章读；「记一条」是便签。
//   · 数据诚实：只有真实条目才成为光点；没有向量引擎时只有节点并如实标注；
//     读取失败显示原因和重试，不伪造。
//
// 数据面全是 GaeaMemory*（internal/app/gaea_mnemo_bindings.go），本页不写任何
// 不经后端的业务规则。

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "antd";
import {
  ClusterOutlined, CommentOutlined, FolderOutlined, PlusOutlined, PushpinOutlined, ReadOutlined, ReloadOutlined,
} from "@ant-design/icons";
import { X } from "../gaea/icons";
import { app } from "../gaea/lib/bridge";
import { useBoardActive } from "../lib/boardActive";
import { LocaleProvider, useI18n } from "../gaea/lib/i18n";
import { useSpaceScope } from "../gaea/lib/useSpaceScope";
import type {
  MemEntryView, MemFilterView, MemGraphView, MemOverviewView, MemStatusView, UnifiedSearchView, MemRecallView,
} from "../gaea/lib/types";
import { GaeaMemoryIcon } from "../boards/boardIcons";
import { buildMemActions } from "../components/memory/actions";
import { EntryDetail } from "../components/memory/EntryDetail";
import { EntryEditor } from "../components/memory/EntryEditor";
import { EntryExtras } from "../components/memory/EntryExtras";
import { MemoryBrowser } from "../components/memory/MemoryBrowser";
import { UnclaimedPanel } from "../components/memory/UnclaimedPanel";
import { useEntryActions } from "../components/memory/useEntryActions";
import { sourceFallbackLabel as srcLabel } from "../components/memory/i18n";
import type { MemFilter, MemPage } from "../components/memory/types";
import { entryKeyOf } from "../components/memory/types";
import { MemoMarkdown } from "../gaea/components/MemoMarkdown";
import { FeedbackPanel } from "../components/memory/FeedbackPanel";
import { saveExportBlob } from "../gaea/lib/saveFile";
import { FRONTEND_EVENTS, MEMORY_HUB_LAYER_FLAG } from "../events";
import { NeuralView } from "./memory-hub/NeuralView";
import { DocsView } from "./memory-hub/DocsView";
import { HubSearch } from "./memory-hub/HubSearch";
import { BOARD_LABEL, formatCount, nodeIDOf, nodeToEntryRef, normalizeHits, type EntryRef, type HubHit, type HubLayer } from "./memory-hub/logic";
import "../gaea/styles.css";
import "../gaea/tailwind.css";
import "./memory-hub/mind.css";

// ── 重件懒加载（主 chunk 不背文件预览 / 三个资料库）────────────────────
const MaterialsLibrary = React.lazy(() => import("../gaea/components/memoryhub/MaterialsLibrary").then((m) => ({ default: m.MaterialsLibrary })));
const DigitalLifeLibrary = React.lazy(() => import("../gaea/components/memoryhub/DigitalLifeLibrary").then((m) => ({ default: m.DigitalLifeLibrary })));
const DatabaseLibrary = React.lazy(() => import("../gaea/components/memoryhub/DatabaseLibrary").then((m) => ({ default: m.DatabaseLibrary })));
const FilePreviewModal = React.lazy(() => import("../gaea/components/FilePreviewModal").then((m) => ({ default: m.FilePreviewModal })));

const loadEntries = (f: MemFilter): Promise<MemPage> => app.MemoryEntries(f);
const renderMarkdown = (text: string) => <MemoMarkdown text={text} streaming={false} />;

const LAYERS: { id: HubLayer; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: "neural", label: "网络", hint: "记忆的神经网络：点一个光点看这条记忆", icon: <ClusterOutlined aria-hidden="true" /> },
  { id: "memories", label: "记忆", hint: "跨板块、跨工作区的全部记忆", icon: <ReadOutlined aria-hidden="true" /> },
  { id: "solid", label: "固化", hint: "规则文档、已固化的记忆、技能结晶", icon: <PushpinOutlined aria-hidden="true" /> },
  { id: "feedback", label: "反馈", hint: "模型主动提交的 AI 反馈", icon: <CommentOutlined aria-hidden="true" /> },
  { id: "materials", label: "资料", hint: "项目资料、数字生命、数据库", icon: <FolderOutlined aria-hidden="true" /> },
];

/** 记忆层里的板块筹片：办公 / 文学 / 绘梦 / 聊天四个板块，都走同一条 MemoryBrowser
 *  （2026-11-29 旧人格记忆退役：聊天以角色为工作区，一个角色一个归属，没有
 *  「当前工作区」，所以不再有单独的只读面）。 */
const MEMORY_BOARDS = ["", "office", "wenxue", "huimeng", "chat"] as const;
type MemoryBoard = (typeof MEMORY_BOARDS)[number];

const STATUS_POLL_MS = 12000;

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function ViewFallback({ label }: { label: string }) {
  return <div className="mind-fallback" role="status">{label}加载中…</div>;
}

export default function MemoryHubPage() {
  return (
    <LocaleProvider>
      <MindStage />
    </LocaleProvider>
  );
}

function MindStage() {
  const { locale } = useI18n();
  const boardActive = useBoardActive("memoryhub");
  const { active: spaceActive } = useSpaceScope();

  // ── 层与选中 ──
  const [layer, setLayer] = useState<HubLayer>("neural");
  // 跨板块入口（各板块面板「去记忆中枢处理全部」）：已挂载时听事件，冷启时读标记。
  useEffect(() => {
    const open = (value: unknown) => {
      const l = typeof value === "string" ? value : (value as { layer?: unknown } | null)?.layer;
      if (typeof l === "string" && LAYERS.some((x) => x.id === l)) setLayer(l as HubLayer);
    };
    let flag: string | null = null;
    try {
      flag = sessionStorage.getItem(MEMORY_HUB_LAYER_FLAG);
      if (flag) sessionStorage.removeItem(MEMORY_HUB_LAYER_FLAG);
    } catch {
      flag = null;
    }
    if (flag) open(flag);
    const onEvent = (e: Event) => {
      try {
        sessionStorage.removeItem(MEMORY_HUB_LAYER_FLAG);
      } catch {
        /* 存取不了标记也无妨 */
      }
      open((e as CustomEvent).detail);
    };
    window.addEventListener(FRONTEND_EVENTS.OPEN_MEMORY_HUB_LAYER, onEvent);
    return () => window.removeEventListener(FRONTEND_EVENTS.OPEN_MEMORY_HUB_LAYER, onEvent);
  }, []);
  const [selectedRef, setSelectedRef] = useState<EntryRef | null>(null);
  const [selected, setSelected] = useState<MemEntryView | null>(null);
  const [creating, setCreating] = useState(false);
  const noteHandler = useEntryActions(locale);

  // ── 召回 ──
  const [recallInput, setRecallInput] = useState("");
  const [search, setSearch] = useState<{ q: string; phase: "loading" | "ready" | "failed"; hits: HubHit[]; error: string; note: string } | null>(null);
  const recallRef = useRef<HTMLInputElement>(null);
  const searchSeq = useRef(0);

  // ── 数据 ──
  const [tick, setTick] = useState(0);
  const [overview, setOverview] = useState<MemOverviewView | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [status, setStatus] = useState<MemStatusView | null>(null);
  const [graph, setGraph] = useState<MemGraphView | null>(null);
  const [graphLoading, setGraphLoading] = useState(true);
  const [graphError, setGraphError] = useState("");
  const [minSim, setMinSim] = useState(0.5);
  const [memoriesBoard, setMemoriesBoard] = useState<MemoryBoard>("");
  const [unclaimedOpen, setUnclaimedOpen] = useState(false);
  const [materialTab, setMaterialTab] = useState<"materials" | "digitallife" | "database">("materials");
  const [busy, setBusy] = useState(false);
  const [hudNotice, setHudNotice] = useState("");
  // 开关的即时值：点了就先按点击结果显示，不等汇总重取（汇总回来后以它为准）。
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null);

  const refresh = useCallback(() => setTick((v) => v + 1), []);

  // 汇总（各板块计数、待认领、后端健康）：任一次改动后重取。
  useEffect(() => {
    let cancelled = false;
    app.MemoryOverview()
      .then((v) => {
        if (cancelled) return;
        setOverview(v ?? null);
        setOverviewError("");
      })
      .catch((err: unknown) => {
        if (!cancelled) setOverviewError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  // 各板块会话（召回轨迹、可见数）：挂载取一次，板块在前台时每 12 秒对一次钟。
  // 后端的可用性探针有 60 秒缓存，这一步很便宜。
  useEffect(() => {
    let cancelled = false;
    const pull = () => {
      app.MemoryStatus().then((v) => {
        if (!cancelled) setStatus(v ?? null);
      }).catch(() => undefined);
    };
    pull();
    if (!boardActive) return () => {
      cancelled = true;
    };
    const timer = setInterval(pull, STATUS_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [boardActive, tick]);

  // 网络。
  useEffect(() => {
    let cancelled = false;
    setGraphLoading(true);
    app.MemoryGraph({}, minSim, 6)
      .then((g) => {
        if (cancelled) return;
        setGraph(g ?? null);
        setGraphError("");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setGraph(null);
        setGraphError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setGraphLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick, minSim]);

  useEffect(() => {
    if (!hudNotice) return;
    const timer = setTimeout(() => setHudNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [hudNotice]);

  // ── 召回：记忆命中 + 文件命中 ──
  const runRecall = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) {
      setSearch(null);
      return;
    }
    const seq = ++searchSeq.current;
    setSearch({ q, phase: "loading", hits: [], error: "", note: "" });
    try {
      // 两路各自兜底：统一检索失败不拖垮记忆召回，反之亦然；全失败才算失败。
      const scope = spaceActive?.space === "play" ? "play" : "work";
      const [v, recall] = await Promise.all([
        app.UnifiedSearch(q, 8, scope).catch(() => null),
        app.MemoryRecall({}, q, 8).catch(() => null),
      ]);
      if (seq !== searchSeq.current) return;
      if (!v && !recall) {
        setSearch({ q, phase: "failed", hits: [], error: "两个检索面都没有返回", note: "" });
        return;
      }
      setSearch({
        q, phase: "ready", hits: normalizeHits(v as UnifiedSearchView | null, recall as MemRecallView | null | undefined),
        error: "", note: recall?.note ?? "",
      });
    } catch (err) {
      if (seq === searchSeq.current) setSearch({ q, phase: "failed", hits: [], error: errorMessage(err), note: "" });
    }
  }, [spaceActive]);

  const closeRecall = useCallback(() => {
    searchSeq.current += 1;
    setSearch(null);
    setRecallInput("");
  }, []);

  // 打开一条记忆：按引用取真实条目，浮出笔记卡。
  const pick = useCallback(async (ref: EntryRef) => {
    setSelectedRef(ref);
    noteHandler.closeEditor();
    setCreating(false);
    try {
      const page = await app.MemoryEntries({
        sources: [ref.source],
        ...(ref.dir !== undefined ? { dirs: [ref.dir] } : {}),
        ids: [ref.id],
        limit: 1,
      } as MemFilterView);
      setSelected((page?.entries ?? [])[0] ?? null);
    } catch {
      setSelected(null);
    }
    // noteHandler 每次渲染是新对象，这里只用得到稳定的方法。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearSelected = useCallback(() => {
    setSelectedRef(null);
    setSelected(null);
    setCreating(false);
    noteHandler.closeEditor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectLayer = (next: HubLayer) => {
    setLayer(next);
    // 结果栈是压在场景上的浮层：换层就收起，不然挡住新层的面板。
    closeRecall();
    if (next !== "neural") {
      setSelectedRef(null);
      setSelected(null);
      setCreating(false);
      noteHandler.closeEditor();
    }
  };

  // 点到召回框与结果栈以外的地方也收起结果栈（栈里的命中行照常可点）。
  useEffect(() => {
    if (!search) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest(".mind-recall")) return;
      closeRecall();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [search, closeRecall]);

  // 键盘：/ 聚焦召回框，Esc 依次关掉召回结果 / 笔记卡。
  useEffect(() => {
    if (!boardActive) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        setLayer("neural");
        recallRef.current?.focus();
      } else if (e.key === "Escape") {
        if (search) closeRecall();
        else if (selectedRef || creating) clearSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boardActive, search, closeRecall, selectedRef, creating, clearSelected]);

  // ── 场景上被点亮的光点：召回命中的 + 各板块会话最近一次召回命中的 ──
  const lit = useMemo(() => {
    const out = new Set<string>();
    for (const h of search?.hits ?? []) if (h.ref) out.add(nodeIDOf(h.ref));
    const nodes = graph?.nodes ?? [];
    for (const b of status?.boards ?? []) {
      for (const name of b.lastRecall?.names ?? []) {
        const hit = nodes.find((n) => n.board === b.board && n.id.endsWith(`|${name}`));
        if (hit) out.add(hit.id);
      }
    }
    return out;
  }, [search, graph, status]);

  const enabled = enabledOverride ?? overview?.enabled ?? status?.enabled ?? true;
  const liveTotal = (overview?.boards ?? []).reduce((n, b) => n + b.live, 0);
  const unclaimed = overview?.unclaimed ?? 0;
  const health = overview?.health ?? status?.health ?? null;
  const latest = overview?.latestUpdated ?? "";

  const toggleEnabled = async () => {
    if (busy) return;
    const next = !enabled;
    setBusy(true);
    try {
      await app.SetMemoryEnabled(next);
      setEnabledOverride(next);
      setHudNotice(next ? "记忆已开启" : "记忆已关闭：不注入也不召回（磁盘上的记忆保留）");
      refresh();
    } catch (err) {
      setHudNotice(`设置失败，已还原：${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const rebuild = async () => {
    if (busy) return;
    Modal.confirm({
      title: "重建记忆索引？",
      content: "清空派生索引（文件指纹、向量）后全量重建；记忆文件与使用计数不动。条目多时向量要重算一会儿，期间语义检索短暂不可用。",
      okText: "重建",
      cancelText: "取消",
      onOk: async () => {
        setBusy(true);
        try {
          const st = await app.MemoryRebuild();
          setHudNotice(`索引已重建：扫描 ${st.scanned} 条，重算向量 ${st.embedded} 条`);
          refresh();
        } catch (err) {
          setHudNotice(`重建失败：${errorMessage(err)}`);
        } finally {
          setBusy(false);
        }
      },
    });
  };

  // ── 场景选中 → 笔记卡 ──
  const selectedKey = selected ? nodeIDOf(selected) : null;
  const onSceneSelect = (id: string | null) => {
    const ref = id ? nodeToEntryRef({ id }) : null;
    if (ref) void pick(ref);
    else clearSelected();
  };

  const openUnclaimed = () => {
    setLayer("memories");
    setMemoriesBoard("");
    setUnclaimedOpen(true);
    closeRecall();
  };

  const noteActions = useMemo(() => buildMemActions(app, locale), [locale]);
  const editing = noteHandler.editing;

  const neuralLit = layer === "neural" ? lit : new Set<string>();

  return (
    <div className="mind" data-layer={layer} data-testid="memory-hub">
      <a className="mind-skip" href="#mind-main">跳到记忆中枢内容</a>

      {/* 场景 */}
      <div className="mind-scene" aria-hidden={layer !== "neural"}>
        <NeuralView
          data={graph}
          loading={graphLoading}
          error={graphError}
          onRetry={refresh}
          lit={neuralLit}
          selectedId={selectedKey}
          onSelect={onSceneSelect}
          minSim={minSim}
          onMinSim={setMinSim}
          active={boardActive && layer === "neural"}
        />
      </div>

      {/* 顶层固定为两段：身份与召回同排，状态操作独占下一排。这样 1280 宽度下
          第二排不会压进画布，也不会盖住内容层的标题。身份是玻璃胶囊：里头的名字
          可点（回到网络），「待认领」「重试」仍是各自独立的小按钮。 */}
      <header className="mind-top">
        <div className="mind-top-main">
          <div className="mind-brand">
            <button type="button" className="mind-brand-btn" onClick={() => selectLayer("neural")} title="回到网络" aria-label="记忆中枢">
              <span className="mind-mark" aria-hidden="true"><GaeaMemoryIcon /></span>
              <span className="mind-brand-name">记忆中枢</span>
            </button>
            <span className="mind-brand-sub" data-testid="memory-hub-status">
              {overviewError ? (
                <span role="alert">汇总读取失败：{overviewError}{" "}
                  <button type="button" className="mind-link" onClick={refresh}>重试</button>
                </span>
              ) : overview ? (
                <>
                  在用 <strong>{formatCount(liveTotal)}</strong> 条
                  {unclaimed > 0 && <><span className="mind-sep">·</span><button type="button" className="mind-link" onClick={openUnclaimed} data-testid="memory-hub-unclaimed-link">待认领 {formatCount(unclaimed)}</button></>}
                  {latest && <><span className="mind-sep">·</span>最近 {latest}</>}
                </>
              ) : "正在读取…"}
            </span>
          </div>

          <div className="mind-recall" role="search">
            <input
              ref={recallRef}
              type="text"
              aria-label="召回记忆与资料"
              placeholder="召回：问一件事，命中的光点会亮起来；回车检索"
              value={recallInput}
              onChange={(e) => setRecallInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void runRecall(recallInput);
              }}
            />
            {recallInput && (
              <button type="button" className="mind-icon" aria-label="清空召回词" onClick={closeRecall}>
                <X aria-hidden="true" />
              </button>
            )}
            {search && (
              <div className="mind-recall-pop">
                <HubSearch
                  query={search.q}
                  phase={search.phase}
                  hits={search.hits}
                  error={search.error}
                  note={search.note}
                  onClose={closeRecall}
                  onRetry={() => void runRecall(search.q)}
                  onOpenEntry={(ref) => {
                    void pick(ref);
                  }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="mind-hud" role="group" aria-label="记忆状态与操作">
          {hudNotice && <span className="mind-hud-note" role="status">{hudNotice}</span>}
          {health && (
            <span
              className="mind-chip mind-chip--health mind-hud-secondary is-static"
              title={`向量 ${health.embedModel || "未配置"} · 精排 ${health.rerankModel || "未配置"} · 索引 ${health.indexed} 条 / 向量 ${health.vectorized} 条`}
              role="status"
              aria-label={`语义索引 ${health.vectorized}/${health.indexed} 条`}
            >
              <span className="mind-signals" aria-hidden="true">
                <i className={health.embedAvailable ? "on" : ""} />
                <i className={health.rerankAvailable ? "on" : ""} />
              </span>
              <span className="mind-chip-label">索引</span>
              <span className="mind-chip-value">{formatCount(health.vectorized)}/{formatCount(health.indexed)}</span>
            </span>
          )}
          {overview && (overview.pinnedMaterials > 0 || overview.sessionCount > 0 || overview.uploadCount > 0) && (
            <button
              type="button"
              className="mind-chip mind-hud-secondary"
              onClick={() => { setLayer("materials"); setMaterialTab("database"); }}
              title={`项目资料 ${overview.pinnedMaterials} · 会话 ${overview.sessionCount} · 附件 ${overview.uploadCount}`}
              aria-label={`项目资料 ${overview.pinnedMaterials}，会话 ${overview.sessionCount}，附件 ${overview.uploadCount}`}
            >
              <FolderOutlined aria-hidden="true" />
              <span className="mind-chip-label">资料</span>
              <span className="mind-chip-value">{formatCount(overview.pinnedMaterials)}</span>
              <span className="mind-chip-detail">· 会话 {formatCount(overview.sessionCount)} · 附件 {formatCount(overview.uploadCount)}</span>
            </button>
          )}
          <button
            type="button"
            className={`mind-chip${enabled ? " is-on" : ""}`}
            aria-pressed={enabled}
            disabled={busy}
            onClick={() => void toggleEnabled()}
            title={enabled ? "点击关闭记忆注入" : "点击开启记忆注入"}
            data-testid="memory-hub-toggle"
          >
            <i className={enabled ? "on" : ""} aria-hidden="true" />
            <span className="mind-chip-label">记忆</span>
            <span className="mind-chip-value">{enabled ? "开" : "关"}</span>
          </button>
          <button
            type="button"
            className="mind-chip mind-hud-secondary"
            disabled={busy}
            onClick={() => void rebuild()}
            title="清空派生索引后全量重建（向量按当前模型重算，使用计数保留）"
            aria-label="重建索引"
          >
            <ReloadOutlined aria-hidden="true" /><span className="mind-chip-label">重建索引</span>
          </button>
          <button
            type="button"
            className="mind-chip is-primary mind-hud-new"
            onClick={() => {
              setSelectedRef(null);
              setSelected(null);
              setCreating(true);
              noteHandler.closeEditor();
            }}
            data-testid="memory-hub-new"
          >
            <PlusOutlined aria-hidden="true" /><span>记一条</span>
          </button>
        </div>
      </header>

      {/* 层内容（浮在场景上） */}
      <main id="mind-main" className="mind-layer" data-testid={`memory-hub-layer-${layer}`}>
        {layer === "memories" && (
          <section className="mind-panel" aria-label="记忆">
            <div className="mind-panel-bar">
              <h2 className="mind-panel-title">记忆</h2>
              <span className="mind-chiprow" role="group" aria-label="板块">
                {MEMORY_BOARDS.map((b) => (
                  <button
                    key={b || "all"}
                    type="button"
                    className={`mind-chip${memoriesBoard === b ? " is-on" : ""}`}
                    aria-pressed={memoriesBoard === b}
                    onClick={() => setMemoriesBoard(b)}
                  >
                    {b === "" ? "全部" : BOARD_LABEL[b]}
                  </button>
                ))}
              </span>
            </div>
            {unclaimed > 0 && (memoriesBoard === "" || (overview?.boards ?? []).some((x) => x.board === memoriesBoard && x.unclaimed > 0)) && (
              <details className="mind-unclaimed" open={unclaimedOpen} onToggle={(e) => setUnclaimedOpen((e.target as HTMLDetailsElement).open)}>
                <summary>待认领 {formatCount(unclaimed)} 条</summary>
                <UnclaimedPanel
                  bridge={app}
                  sources={memoriesBoard ? [memoriesBoard] : undefined}
                  locale={locale}
                  onChanged={refresh}
                  onPick={(e) => void pick({ source: e.source, dir: e.dir, id: e.id })}
                />
              </details>
            )}
            <MemoryBrowser
              key={memoriesBoard}
              load={loadEntries}
              base={memoriesBoard ? { sources: [memoriesBoard] } : {}}
              layout="stacked"
              selected={null}
              onSelectedChange={(e) => {
                if (e) void pick({ source: e.source, dir: e.dir, id: e.id });
              }}
              actions={noteActions}
              editor={{ bridge: app, draftSource: memoriesBoard || "office", draftLevel: "workspace", onSaved: refresh }}
              renderMarkdown={renderMarkdown}
              locale={locale}
              sourceLabel={(k) => srcLabel(locale, k)}
              label="全部记忆"
              onChanged={refresh}
              testId="memory-hub-browser"
            />
          </section>
        )}

        {layer === "solid" && (
          <section className="mind-panel mind-panel--wide" aria-label="固化" data-testid="memory-hub-solid">
            <div className="mind-solid">
              <div className="mind-solid-pin">
                <h2 className="mind-panel-title">已固化</h2>
                <p className="mind-panel-hint">正文进每场会话的前缀。读一遍，别让它过期。</p>
                <MemoryBrowser
                  load={loadEntries}
                  base={{ status: "pinned" }}
                  layout="stacked"
                  selected={null}
                  onSelectedChange={(e) => {
                    if (e) void pick({ source: e.source, dir: e.dir, id: e.id });
                }}
                  actions={noteActions}
                  renderMarkdown={renderMarkdown}
                  locale={locale}
                  sourceLabel={(k) => srcLabel(locale, k)}
                  label="已固化的记忆"
                  filters={{ query: true, type: true }}
                  emptyHint="还没有固化的记忆。在笔记卡上点「固化」，它就会进每场会话的前缀。"
                  testId="memory-hub-pinned"
                />
              </div>
              <DocsView onDocsChanged={refresh} />
            </div>
          </section>
        )}

        {layer === "feedback" && (
          <section className="mind-panel" aria-label="反馈" data-testid="memory-hub-feedback">
            <FeedbackPanel bridge={app} locale={locale} saveFile={saveExportBlob} testId="memory-hub-feedback-panel" />
          </section>
        )}

        {layer === "materials" && (
          <section className="mind-panel mind-panel--wide" aria-label="资料" data-testid="memory-hub-materials">
            <div className="mind-panel-bar">
              <h2 className="mind-panel-title">资料</h2>
              <span className="mind-chiprow" role="group" aria-label="资料库">
                {([
                  ["materials", "项目资料"],
                  ["digitallife", "数字生命"],
                  ["database", "数据库"],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`mind-chip${materialTab === id ? " is-on" : ""}`}
                    aria-pressed={materialTab === id}
                    onClick={() => setMaterialTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </div>
            <div className="mind-materials">
              <Suspense fallback={<ViewFallback label="资料" />}>
                {materialTab === "materials" && <MaterialsLibrary />}
                {materialTab === "digitallife" && <DigitalLifeLibrary />}
                {materialTab === "database" && <DatabaseLibrary />}
              </Suspense>
            </div>
          </section>
        )}
      </main>

      {/* 笔记卡（浮在右侧） */}
      {(selected || creating || editing) && (
        <aside className="mind-card" aria-label="记忆笔记卡" data-testid="memory-hub-note">
          {creating && !editing ? (
            <EntryEditor
              key="__hub_new"
              bridge={app}
              locale={locale}
              entry={null}
              draftSource="office"
              draftLevel="workspace"
              allowModes
              onDone={(saved) => {
                setCreating(false);
                if (!saved) return;
                refresh();
                void pick({ source: saved.source, dir: saved.dir, id: saved.id });
              }}
            />
          ) : selected ? (
            <EntryDetail
              entry={selected}
              locale={locale}
              actions={noteActions(selected)}
              handler={noteHandler}
              renderMarkdown={renderMarkdown}
              renderEditor={(entry, close) => (
                <EntryEditor
                  key={entryKeyOf(entry)}
                  bridge={app}
                  locale={locale}
                  entry={entry}
                  draftSource={entry.source}
                  onDone={(saved) => {
                    close();
                    if (!saved) return;
                    refresh();
                    void pick({ source: saved.source, dir: saved.dir, id: saved.id });
                  }}
                />
              )}
              sourceLabel={srcLabel(locale, selected.source)}
              onClose={clearSelected}
              onChanged={refresh}
            >
              <EntryExtras
                bridge={app}
                entry={selected}
                locale={locale}
                onPick={(n) => void pick({ source: n.source, dir: n.dir, id: n.id })}
              />
            </EntryDetail>
          ) : null}
        </aside>
      )}

      {/* 停靠条 */}
      <nav className="mind-dock" aria-label="记忆中枢的层">
        {LAYERS.map((l) => (
          <button
            key={l.id}
            type="button"
            className={`mind-dock-item${layer === l.id ? " is-on" : ""}`}
            aria-current={layer === l.id ? "page" : undefined}
            title={l.hint}
            onClick={() => selectLayer(l.id)}
            data-testid={`memory-hub-dock-${l.id}`}
          >
            {l.icon}
            <span>{l.label}</span>
          </button>
        ))}
      </nav>

      <Suspense fallback={null}>
        <FilePreviewModal />
      </Suspense>
    </div>
  );
}
