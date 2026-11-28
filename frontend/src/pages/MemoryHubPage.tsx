// MemoryHubPage.tsx — 记忆中枢（一级板块）。2026-11-28 重构：与方案库 / 造价库同款
// 外壳（页头 → 状态条 → 左轨｜内容｜检查器），星图是默认视图，装在同一个外壳里。
//
// 结构：一套服务、一个组件、四处挂载。
//   - 列表与详情统一走共享浏览组件 components/memory/MemoryBrowser，数据来自只读
//     记忆服务（app.MemorySources / MemoryEntries / MemorySummary）；
//   - 操作按来源声明一次（memory-hub/actions.tsx）：办公只有当前工作区可写，画像
//     可写，图文与聊天只读；
//   - 检索命中能对回条目的都带引用，点了打开真实记忆；文件命中保留预览与 @ 引用；
//   - 「汇总」承接原「保养」功能（重复、冲突、生命周期、注入体检）。

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  AimOutlined, CaretRightOutlined, CloseOutlined, PauseOutlined, SettingOutlined, SyncOutlined,
} from "@ant-design/icons";
import { AlertCircle, Loader2, RefreshCw, Search, X } from "../gaea/icons";
import { GaeaMemoryIcon } from "../boards/boardIcons";
import { useBoardActive } from "../lib/boardActive";
import { LocaleProvider } from "../gaea/lib/i18n";
import { app } from "../gaea/lib/bridge";
import { SCOPE_OPTIONS, useSpaceScope } from "../gaea/lib/useSpaceScope";
import type {
  GraphLink, GraphNode, MemEntry as WireEntry, MemSourceView, MemSummary, SearchScope,
} from "../gaea/lib/types";
import { EntryDetail } from "../components/memory/EntryDetail";
import { MemoryBrowser } from "../components/memory/MemoryBrowser";
import type { MemEntry, MemFilter, MemPage, MemSource } from "../components/memory/types";
import { MemoryEvalSection } from "../gaea/components/memoryhub/MemoryEvalSection";
import { hubActions, hubReadonlyNote, hubRenderEditor } from "./memory-hub/actions";
import { HubSearch } from "./memory-hub/HubSearch";
import {
  RAIL_GROUPS, SOURCE_LABEL, VIEW_FOR_SOURCE, formatCount, nodeKindLabel, nodeToEntryRef,
  normalizeHits, sourcesForScope, sourceVisibleInScope, viewForNode, type EntryRef, type HubHit, type HubView,
} from "./memory-hub/logic";
import { OfficeArchivePanel } from "./memory-hub/OfficeArchivePanel";
import { OfficeDocsPanel, type HubDocEntry } from "./memory-hub/OfficeDocsPanel";
import { SummaryView } from "./memory-hub/SummaryView";
import { WhisperExtras } from "./memory-hub/WhisperExtras";
import { ProfileConflictBanner } from "./memory-hub/ProfileConflictBanner";
import { ProfileFactModal } from "./memory-hub/ProfileFactModal";
import { Modal } from "antd";
import "../gaea/styles.css";
import "../gaea/tailwind.css";
import "../gaea/components/memoryhub/hub.css";
import "../gaea/components/memoryhub/atlas.css";
import "./memory-hub/memory-hub.css";

// ── 重件懒加载（主 chunk 不背 3D 网格 / 力导图 / 文件预览）───────────────
const MemoryAtlasStage = React.lazy(() =>
  import("../gaea/components/memoryhub/MemoryAtlasStage").then((m) => ({ default: m.MemoryAtlasStage })),
);

// ── 重件懒加载（主 chunk 不背 3D 力导图 / 文件预览）────────────────────
const GraphView = React.lazy(() =>
  import("../gaea/components/memoryhub/GraphView").then((m) => ({ default: m.GraphView })),
);
const MaterialsLibrary = React.lazy(() =>
  import("../gaea/components/memoryhub/MaterialsLibrary").then((m) => ({ default: m.MaterialsLibrary })),
);
const DigitalLifeLibrary = React.lazy(() =>
  import("../gaea/components/memoryhub/DigitalLifeLibrary").then((m) => ({ default: m.DigitalLifeLibrary })),
);
const DatabaseLibrary = React.lazy(() =>
  import("../gaea/components/memoryhub/DatabaseLibrary").then((m) => ({ default: m.DatabaseLibrary })),
);
const FilePreviewModal = React.lazy(() =>
  import("../gaea/components/FilePreviewModal").then((m) => ({ default: m.FilePreviewModal })),
);

type OfficeTab = "facts" | "docs" | "archive";
type WhisperTab = "facts" | "episodes" | "anchors";

const BROWSER_VIEWS: HubView[] = ["all", "office", "profile", "wenxue", "whisper"];

const loadEntries = (f: MemFilter): Promise<MemPage> => app.MemoryEntries(f);

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** 星图 / 关联图上代表一条记忆的节点 id。 */
function nodeIdFor(entry: MemEntry): string | null {
  if (entry.source === "office") return `o:${entry.id}`;
  if (entry.source === "profile") return `p:${entry.id}`;
  if (entry.source === "whisper") return `w:${entry.id}`;
  return null;
}

function ViewFallback({ label }: { label: string }) {
  return (
    <div className="mh-empty" role="status" aria-label={`${label}加载中`}>
      <Loader2 className="mh-spin" aria-hidden="true" /> {label}加载中…
    </div>
  );
}

/** OfficeDocsTab 是「办公记忆 › 文档」：板块脑文档走只读服务取，保存与快捷添加走
 *  既有绑定。 */
function OfficeDocsTab({ onChanged }: { onChanged: () => void }) {
  const [state, setState] = useState<{
    status: "loading" | "ready" | "error";
    docs: HubDocEntry[];
    scopes: { scope: string; path: string }[];
    error: string;
  }>({ status: "loading", docs: [], scopes: [], error: "" });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: "loading", error: "" }));
    try {
      const [page, view] = await Promise.all([
        app.MemoryEntries({ sources: ["office-docs"], limit: 500 }),
        app.Memory().catch(() => null),
      ]);
      setState({
        status: "ready",
        scopes: (view?.scopes ?? []).map((s) => ({ scope: s.scope, path: s.path })),
        error: "",
        docs: (page?.entries ?? []).map((e) => ({ id: e.id, title: e.title, scope: e.summary, body: e.body ?? "" })),
      });
    } catch (err) {
      setState((s) => ({ ...s, status: "error", error: errorMessage(err) }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mh-sheet">
      <OfficeDocsPanel
        docs={state.docs}
        loading={state.status === "loading"}
        error={state.status === "error" ? state.error : null}
        onRetry={() => void load()}
        scopes={state.scopes}
        onSaveDoc={async (path: string, body: string) => {
          await app.SaveDoc(path, body);
        }}
        onRemember={async (scope: string, note: string) => {
          await app.Remember(scope, note);
        }}
        onChanged={() => {
          onChanged();
          void load();
        }}
      />
    </div>
  );
}

/** ProfileConflictsBar 读画像与办公事实的冲突清单并给出裁决入口。裁决会删掉一边
 *  （原文不可恢复），所以先二次确认——旧库点即生效。 */
function ProfileConflictsBar({ onChanged, tick }: { onChanged: () => void; tick: number }) {
  const [conflicts, setConflicts] = useState<string[] | null>(null);
  const load = useCallback(() => {
    app.ProfileConflicts()
      .then((c) => setConflicts(Array.isArray(c) ? c : []))
      .catch(() => setConflicts([]));
  }, []);
  useEffect(() => {
    load();
  }, [load, tick]);
  if (!conflicts || conflicts.length === 0) return null;
  return (
    <ProfileConflictBanner
      conflicts={conflicts}
      onChanged={() => {
        onChanged();
        load();
      }}
      onResolve={(name, prefer) => new Promise<void>((resolve, reject) => {
        Modal.confirm({
          title: "按这个说法裁决？",
          content: prefer === "profile"
            ? `以画像为准：删除办公事实里的「${name}」。`
            : `以办公事实为准：删除画像里的「${name}」。`,
          okText: "确认",
          cancelText: "取消",
          okButtonProps: { danger: true },
          onOk: () => app.ProfileResolveConflict(name, prefer).then(resolve, reject),
          onCancel: () => resolve(),
        });
      })}
    />
  );
}

export default function MemoryHubPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const boardActive = useBoardActive("memoryhub");
  const { active: spaceActive } = useSpaceScope();

  // ── 外壳状态 ──
  const [view, setViewState] = useState<HubView>("atlas");
  const [scope, setScope] = useState<SearchScope>("work");
  const scopeTouched = useRef(false);
  const [workspace, setWorkspace] = useState("");
  const [officeTab, setOfficeTab] = useState<OfficeTab>("facts");
  const [whisperTab, setWhisperTab] = useState<WhisperTab>("facts");
  const [narrow, setNarrow] = useState(false);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((v) => v + 1), []);

  // ── 来源清单 / 工作区清单 ──
  const [sources, setSources] = useState<MemSource[] | null>(null);
  const [sourcesError, setSourcesError] = useState("");
  const [workspaces, setWorkspaces] = useState<NonNullable<MemSummary["workspaces"]>>([]);

  // ── 星图 / 关联图 ──
  const [graphNodes, setGraphNodes] = useState<GraphNode[]>([]);
  const [graphLinks, setGraphLinks] = useState<GraphLink[]>([]);
  const [graphError, setGraphError] = useState(false);
  const [graphSource, setGraphSource] = useState<"cloud" | "semantic">("cloud");

  // ── 选中与检索 ──
  const [pinned, setPinned] = useState<MemEntry | null>(null);
  const [node, setNode] = useState<GraphNode | null>(null);
  const [pendingOpen, setPendingOpen] = useState<EntryRef | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState<{ q: string; phase: "loading" | "ready" | "failed"; hits: HubHit[]; error: string } | null>(null);
  const searchSeq = useRef(0);

  // ── 星图显示控制 ──
  const [reducedMotion] = useState(() => typeof document !== "undefined" && !!document.querySelector(".ui-reduced-motion"));
  const [paused, setPaused] = useState(reducedMotion);
  const [autoRotate, setAutoRotate] = useState(!reducedMotion);
  const [resetSignal, setResetSignal] = useState(0);
  const [showRings, setShowRings] = useState(true);
  const [showDust, setShowDust] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [evalOpen, setEvalOpen] = useState(false);
  const [profileCreateOpen, setProfileCreateOpen] = useState(false);

  // 空间范围：默认 = 当前生效空间；用户点过之后不再跟随。
  useEffect(() => {
    if (spaceActive && !scopeTouched.current) {
      setScope(spaceActive.space === "play" ? "play" : "work");
    }
  }, [spaceActive]);

  // 减少动态：页面常驻（keepAlive），设置变化时跟上壳层 class。
  useEffect(() => {
    const root = typeof document !== "undefined" ? document.getElementById("root") : null;
    if (!root || typeof MutationObserver === "undefined") return;
    const sync = () => {
      if (document.querySelector(".ui-reduced-motion")) setPaused(true);
    };
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, subtree: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  // 窄容器。
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? el.clientWidth;
      setNarrow(w < 920);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // 来源与工作区清单：任何一次改动后重取。
  useEffect(() => {
    let cancelled = false;
    app.MemorySources()
      .then((s: MemSourceView[]) => {
        if (cancelled) return;
        setSources(s ?? []);
        setSourcesError("");
      })
      .catch((err: unknown) => {
        if (!cancelled) setSourcesError(errorMessage(err));
      });
    app.MemorySummary({ sources: ["office", "wenxue"] })
      .then((s: MemSummary) => {
        if (!cancelled) setWorkspaces(s?.workspaces ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [tick]);

  // 星图 / 关联图的真实节点。
  const loadGraph = useCallback(() => {
    setGraphError(false);
    app.MemoryGraph()
      .then((g) => {
        setGraphNodes(g?.nodes ?? []);
        setGraphLinks(g?.links ?? []);
      })
      .catch(() => {
        setGraphNodes([]);
        setGraphLinks([]);
        setGraphError(true);
      });
  }, []);
  useEffect(() => {
    loadGraph();
  }, [tick, loadGraph]);

  const runSearch = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) {
      setSearch(null);
      return;
    }
    const seq = ++searchSeq.current;
    setSearch({ q, phase: "loading", hits: [], error: "" });
    try {
      // 两路各自兜底：统一检索失败不拖垮星云召回，反之亦然；全失败才算失败。
      const [v, recall] = await Promise.all([
        app.UnifiedSearch(q, 8, scope).catch(() => null),
        app.MemoryRecall(q, 6).catch(() => null),
      ]);
      if (seq !== searchSeq.current) return;
      if (!v && !recall) {
        setSearch({ q, phase: "failed", hits: [], error: "两个检索面都没有返回" });
        return;
      }
      setSearch({ q, phase: "ready", hits: normalizeHits(v, recall), error: "" });
    } catch (err) {
      if (seq === searchSeq.current) setSearch({ q, phase: "failed", hits: [], error: errorMessage(err) });
    }
  }, [scope]);

  // 打开一条记忆：按来源与 id 取真实条目，进检查器。
  const openEntry = useCallback(async (ref: EntryRef) => {
    try {
      const page = await app.MemoryEntries({ sources: [ref.source], ids: [ref.id], limit: 1 });
      const entry: WireEntry | undefined = page?.entries?.[0];
      if (entry) setNode(null);
      setPinned(entry ?? null);
    } catch {
      setPinned(null);
    }
  }, []);

  const closeSearch = useCallback(() => {
    searchSeq.current += 1;
    setSearch(null);
    setSearchInput("");
  }, []);

  const selectView = (next: HubView) => {
    setViewState(next);
    searchSeq.current += 1;
    setSearch(null);
    setSearchInput("");
    setPinned(null);
    setNode(null);
    setPendingOpen(null);
    setSettingsOpen(false);
    if (next === "office") setOfficeTab("facts");
    if (next === "whisper") setWhisperTab("facts");
  };

  // 检索命中：切到它所在的列表视图并点名选中。
  const openHit = (ref: EntryRef) => {
    setPendingOpen(ref);
    setViewState(VIEW_FOR_SOURCE[ref.source] ?? "all");
    searchSeq.current += 1;
    setSearch(null);
    setPinned(null);
    setNode(null);
  };

  // 键盘：/ 聚焦检索框，Esc 关闭检索结果。
  useEffect(() => {
    if (!boardActive) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && search) {
        closeSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boardActive, search, closeSearch]);

  const isBrowserView = BROWSER_VIEWS.includes(view)
    && !(view === "office" && officeTab !== "facts")
    && !(view === "whisper" && whisperTab !== "facts");
  const span = isBrowserView && !search;

  // 当前视图在所选空间范围下不可见（工位范围下的聊天来源）→ 回全部记忆。
  useEffect(() => {
    if (BROWSER_VIEWS.includes(view) && view !== "all" && !sourceVisibleInScope(scope, view)) {
      setViewState("all");
    }
  }, [scope, view]);

  const sourceByKey = (key: string) => sources?.find((s) => s.key === key);
  const listSources = view === "all" ? sourcesForScope(scope, sources) : [view];
  // listSources 每次渲染是新数组；取数钩子按内容指纹判等，这里不必 memo。
  const browserBase: MemFilter = {
    sources: listSources,
    ...(scope ? { space: scope } : {}),
    ...(workspace ? { workspace } : {}),
  };
  const currentSource = view === "all" ? null : sourceByKey(view);
  const sourceUnavailable = isBrowserView && view !== "all" && currentSource && !currentSource.available
    ? currentSource.note || "这个来源当前不可用"
    : null;

  const selectedNodeId = node?.id ?? (pinned ? nodeIdFor(pinned) : null);
  const handleStageSelect = (id: string | null) => {
    // 节点对象可能还没进 graphNodes（图谱与星图各自异步）：有 id 就先按 id 对回条目。
    const n = id ? graphNodes.find((x) => x.id === id) ?? { id, name: id, type: "", desc: "", val: 0 } : null;
    setNode(graphNodes.some((x) => x.id === id) ? n : null);
    const ref = nodeToEntryRef(n);
    if (ref) void openEntry(ref);
    else setPinned(null);
  };

  const visibleRail = RAIL_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((it) => !it.source || sourceVisibleInScope(scope, it.source)),
  }));
  const totalKnown = sources ? sources.filter((s) => s.available).reduce((n, s) => n + s.count, 0) : null;

  const browser = (
    <MemoryBrowser
      key={`${view}|${scope}|${workspace}|${officeTab}|${whisperTab}`}
      load={loadEntries}
      base={browserBase}
      filters={{
        query: true,
        status: true,
        type: view === "all" || view === "office" || view === "profile",
        mode: view === "all" || view === "office",
        persona: view === "whisper",
      }}
      actions={hubActions}
      readonlyNote={hubReadonlyNote}
      renderEditor={(entry, close) => hubRenderEditor(entry, close, refresh)}
      sourceLabel={(k) => SOURCE_LABEL[k]}
      label={view === "all" ? "全部记忆" : SOURCE_LABEL[view] ?? undefined}
      pendingOpen={pendingOpen}
      onPendingOpened={() => setPendingOpen(null)}
      onChanged={refresh}
      toolbarExtra={view === "profile" ? (
        <button type="button" className="mh-btn" onClick={() => setProfileCreateOpen(true)}>新建</button>
      ) : undefined}
      testId="memory-hub-browser"
    />
  );

  const tabs = (
    <div className="mh-tabs" role="tablist">
      {view === "office" && (["facts", "docs", "archive"] as OfficeTab[]).map((tb) => (
        <button
          key={tb}
          type="button"
          role="tab"
          aria-selected={officeTab === tb}
          onClick={() => setOfficeTab(tb)}
        >
          {{ facts: "事实", docs: "文档", archive: "归档" }[tb]}
        </button>
      ))}
      {view === "whisper" && (["facts", "episodes", "anchors"] as WhisperTab[]).map((tb) => (
        <button
          key={tb}
          type="button"
          role="tab"
          aria-selected={whisperTab === tb}
          onClick={() => setWhisperTab(tb)}
        >
          {{ facts: "事实", episodes: "情节", anchors: "纪念日" }[tb]}
        </button>
      ))}
    </div>
  );

  const tabBar = view === "office" || view === "whisper" ? tabs : null;

  const sheet = (title: string, hint: string, body: React.ReactNode) => (
    <div className="mh-sheet">
      <div className="mh-sheet-head">
        <h2>{title}</h2>
        <p>{hint}</p>
      </div>
      {body}
    </div>
  );

  const graphSourceSwitch = (
    <div className="hub-source-switch" role="group" aria-label="图谱事实源">
      {([["cloud", "关联图"], ["semantic", "事件图谱"]] as const).map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={graphSource === v}
          onClick={() => setGraphSource(v)}
          className={graphSource === v ? "is-active" : undefined}
        >
          {label}
        </button>
      ))}
    </div>
  );

  let main: React.ReactNode;
  if (view === "atlas") {
    main = (
      <div className="atlas-page mh-atlas">
        <Suspense fallback={<div className="atlas-stage mh-stage-loading" role="status" aria-label="星图加载中">正在构建 3D 脑网格…</div>}>
          <MemoryAtlasStage
            nodes={graphNodes}
            links={graphLinks}
            selectedId={selectedNodeId}
            paused={paused}
            autoRotate={autoRotate}
            resetSignal={resetSignal}
            showRings={showRings}
            showDust={showDust}
            onSelect={handleStageSelect}
          />
        </Suspense>
        <div className="atlas-bloom" aria-hidden="true" />
        <div className="atlas-vignette" aria-hidden="true" />
        <div className="atlas-grain" aria-hidden="true" />
        <div className="atlas-lobe-labels" aria-hidden="true">
          <div className="atlas-lobe-label is-left">
            <span>LEFT HEMISPHERE</span>
            <strong>事实 · 知识 · 办公</strong>
          </div>
          <div className="atlas-lobe-label is-right">
            <span>RIGHT HEMISPHERE</span>
            <strong>自我 · 画像 · 聊天</strong>
          </div>
        </div>
        {graphError && (
          <div className="mh-atlas-error" role="alert">
            <AlertCircle aria-hidden="true" />
            图谱读取失败，星图停在氛围态。
            <button type="button" className="mh-btn" onClick={loadGraph}><RefreshCw aria-hidden="true" />重新加载</button>
          </div>
        )}
        {settingsOpen && (
          <div className="atlas-settings" role="group" aria-label="显示设置">
            <div className="atlas-settings-head">
              <span>显示设置</span>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="关闭显示设置">
                <CloseOutlined aria-hidden="true" />
              </button>
            </div>
            <button type="button" className={`atlas-toggle${showRings ? " is-on" : ""}`} aria-pressed={showRings} onClick={() => setShowRings((v) => !v)}>
              <i aria-hidden="true" /><span>轨道环</span><small>ORBIT RINGS</small>
            </button>
            <button type="button" className={`atlas-toggle${showDust ? " is-on" : ""}`} aria-pressed={showDust} onClick={() => setShowDust((v) => !v)}>
              <i aria-hidden="true" /><span>星尘</span><small>STARDUST</small>
            </button>
            <button type="button" className={`atlas-toggle${autoRotate ? " is-on" : ""}`} aria-pressed={autoRotate} onClick={() => setAutoRotate((v) => !v)}>
              <i aria-hidden="true" /><span>自动旋转</span><small>AUTO SPIN</small>
            </button>
            <p>拖拽旋转 · 滚轮缩放 · 点击星辰</p>
            <p className="atlas-settings-credit">
              脑网格 ·{" "}
              <a href="https://3d.nih.gov/entries/3DPX-021161" target="_blank" rel="noreferrer">NIH 3D 3DPX-021161</a>
              {" "}· Johnson J · CC BY 4.0
            </p>
          </div>
        )}
        <div className="atlas-dock" role="toolbar" aria-label="星图控制">
          <button type="button" className={paused ? "is-on" : undefined} aria-pressed={paused} onClick={() => setPaused((v) => !v)} title={paused ? "继续流转" : "暂停流转"}>
            {paused ? <CaretRightOutlined aria-hidden="true" /> : <PauseOutlined aria-hidden="true" />}
            <span>{paused ? "继续流转" : "暂停流转"}</span>
          </button>
          <button type="button" className={autoRotate && !paused ? "is-on" : undefined} aria-pressed={autoRotate} onClick={() => setAutoRotate((v) => !v)} title={autoRotate ? "停止自动旋转" : "开始自动旋转"}>
            <SyncOutlined className={autoRotate && !paused ? "is-spinning" : undefined} aria-hidden="true" />
            <span>{autoRotate ? "旋转视角" : "视角锁定"}</span>
          </button>
          <button type="button" onClick={() => { setResetSignal((v) => v + 1); setAutoRotate(true); }} title="重置视角">
            <AimOutlined aria-hidden="true" />
            <span>重置视角</span>
          </button>
          <button type="button" className={settingsOpen ? "is-on" : undefined} aria-pressed={settingsOpen} onClick={() => setSettingsOpen((v) => !v)} title="显示设置">
            <SettingOutlined aria-hidden="true" />
            <span>显示设置</span>
          </button>
        </div>
        <div className="atlas-stage-foot">
          <span className="atlas-stage-foot-right">
            <span className="atlas-live" aria-hidden="true" />
            LOCAL ATLAS
            <span className="atlas-foot-sep" aria-hidden="true">·</span>
            {formatCount(graphNodes.length)} NODES
          </span>
        </div>
      </div>
    );
  } else if (isBrowserView) {
    main = (
      <>
        {tabBar}
        {sourceUnavailable ? (
          <div className="mh-sheet">
            <div className="mh-empty" role="status">{sourceUnavailable}</div>
          </div>
        ) : (
          <>
            {view === "profile" && <ProfileConflictsBar onChanged={refresh} tick={tick} />}
            {browser}
          </>
        )}
      </>
    );
  } else if (view === "office") {
    main = (
      <>
        {tabBar}
        {officeTab === "docs"
          ? <OfficeDocsTab onChanged={refresh} />
          : <div className="mh-sheet"><OfficeArchivePanel onChanged={refresh} /></div>}
      </>
    );
  } else if (view === "whisper") {
    main = (
      <>
        {tabBar}
        <div className="mh-sheet">
          <WhisperExtras key={whisperTab} initialTab={whisperTab === "anchors" ? "anchors" : "episodes"} />
        </div>
      </>
    );
  } else if (view === "summary") {
    main = (
      <SummaryView
        scope={scope}
        workspace={workspace}
        sources={sources ?? []}
        onPickWorkspace={setWorkspace}
        onOpenEntry={(ref) => { setPinned(null); void openEntry(ref); }}
        onChanged={refresh}
        onOpenArchive={() => { setViewState("office"); setOfficeTab("archive"); }}
        onOpenEval={() => setEvalOpen(true)}
      />
    );
  } else if (view === "graph") {
    main = (
      <div className="mh-sheet">
        <Suspense fallback={<ViewFallback label="记忆图谱" />}>
          <GraphView
            variant="page"
            source={graphSource}
            sourceSwitch={graphSourceSwitch}
            onSelect={(n) => {
              setNode(n);
              const ref = nodeToEntryRef(n);
              if (ref) void openEntry(ref);
              else setPinned(null);
            }}
          />
        </Suspense>
      </div>
    );
  } else if (view === "materials") {
    main = sheet("项目资料", "固定常用文件，新会话自动带入上下文", (
      <Suspense fallback={<ViewFallback label="项目资料" />}><LocaleProvider><MaterialsLibrary /></LocaleProvider></Suspense>
    ));
  } else if (view === "digitallife") {
    main = sheet("数字生命", "Herdsman 虚拟人格的记忆总览（只读）", (
      <Suspense fallback={<ViewFallback label="数字生命" />}><LocaleProvider><DigitalLifeLibrary /></LocaleProvider></Suspense>
    ));
  } else {
    main = sheet("数据库", "本设备聊天记录与上传文件", (
      <Suspense fallback={<ViewFallback label="数据库" />}><LocaleProvider><DatabaseLibrary /></LocaleProvider></Suspense>
    ));
  }

  const inspector = search ? (
    <HubSearch
      query={search.q}
      phase={search.phase}
      hits={search.hits}
      error={search.error}
      onClose={closeSearch}
      onRetry={() => void runSearch(search.q)}
      onOpenEntry={openHit}
    />
  ) : pinned ? (
    <>
      <EntryDetail
        entry={pinned}
        actions={hubActions(pinned)}
        readonlyNote={hubReadonlyNote(pinned)}
        renderEditor={(entry, close) => hubRenderEditor(entry, close, refresh)}
        onChanged={refresh}
      />
      <div className="mh-inspector-tools">
        <button
          type="button"
          className="mh-btn mh-btn--ghost"
          onClick={() => {
            const ref = { source: pinned.source, id: pinned.id };
            setPendingOpen(ref);
            setViewState(VIEW_FOR_SOURCE[pinned.source] ?? "all");
            setPinned(null);
          }}
        >
          在列表中查看
        </button>
      </div>
    </>
  ) : node ? (
    <div className="mh-card" data-testid="memory-hub-node">
      <h3>{node.name}</h3>
      <dl className="mh-rows">
        <dt>类型</dt><dd>{nodeKindLabel(node)}</dd>
        <dt>关联</dt><dd>{graphLinks.filter((l) => String(l.source) === node.id || String(l.target) === node.id).length} 条</dd>
        <dt>ID</dt><dd>{node.id}</dd>
      </dl>
      {node.desc && <p className="mh-node-desc">{node.desc}</p>}
      {viewForNode(node) && (
        <div className="mh-inspector-tools">
          <button type="button" className="mh-btn" onClick={() => selectView(viewForNode(node) as HubView)}>打开所属库</button>
          <button type="button" className="mh-btn mh-btn--ghost" onClick={() => selectView("graph")}>在图谱中查看</button>
        </div>
      )}
    </div>
  ) : (
    <div className="mh-card" data-testid="memory-hub-overview">
      <h3>{view === "atlas" ? "星图" : SOURCE_LABEL[view] ?? "概览"}</h3>
      {view === "atlas" && (
        <p>
          {graphError ? "图谱没读出来。" : `星图上 ${formatCount(graphNodes.length)} 个节点 · ${formatCount(graphLinks.length)} 条关联。点一颗星辰，这里显示它是什么。`}
        </p>
      )}
      {sources === null && !sourcesError && <p>正在读取来源…</p>}
      <div className="mh-composition">
        {(sources ?? []).filter((s) => sourceVisibleInScope(scope, s.key)).map((s) => (
          <div key={s.key} className="mh-composition-row">
            <span>{SOURCE_LABEL[s.key] ?? s.label ?? s.key}</span>
            <span className="mh-bar" aria-hidden="true">
              <span style={{ width: `${totalKnown ? Math.round((s.count / totalKnown) * 100) : 0}%` }} />
            </span>
            <strong>{s.available ? formatCount(s.count) : "不可用"}</strong>
          </div>
        ))}
      </div>
      {(sources ?? []).filter((s) => !s.available && s.note).map((s) => (
        <p key={s.key}>{SOURCE_LABEL[s.key] ?? s.key}：{s.note}</p>
      ))}
    </div>
  );

  return (
    <div ref={rootRef} className="memory-hub" data-narrow={narrow ? "true" : "false"} data-testid="memory-hub">
      <a className="mh-skip-link" href="#memory-hub-main">跳到记忆中枢内容</a>

      <header className="mh-masthead">
        <div className="mh-brand">
          <span className="mh-mark" aria-hidden="true"><GaeaMemoryIcon /></span>
          <div>
            <div className="mh-kicker">MEMORY HUB</div>
            <h1 className="mh-title">记忆中枢</h1>
            <div className="mh-sub">办公 · 画像 · 图文 · 聊天，一处看全</div>
          </div>
        </div>
        <div className="mh-search" role="search">
          <div className="mh-search-box">
            <Search size={14} aria-hidden="true" />
            <input
              ref={searchRef}
              aria-label="检索记忆与资料"
              placeholder="搜记忆、文件；回车检索"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void runSearch(searchInput);
              }}
            />
            {searchInput && (
              <button type="button" className="mh-icon-btn" aria-label="清空检索词" onClick={() => { setSearchInput(""); closeSearch(); }}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="mh-seg" role="group" aria-label="范围">
            {SCOPE_OPTIONS.map((o) => (
              <button
                key={o.value || "all"}
                type="button"
                aria-pressed={scope === o.value}
                title={o.title}
                onClick={() => { scopeTouched.current = true; setScope(o.value); }}
              >
                {o.label}
              </button>
            ))}
          </div>
          <select
            className="mh-select"
            aria-label="工作区"
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value)}
          >
            <option value="">全部工作区</option>
            {workspaces.filter((w) => w.path).map((w) => (
              <option key={w.path} value={w.path as string}>
                {w.name || w.path}{w.current ? "（当前）" : ""}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="mh-status" aria-live="polite" data-testid="memory-hub-status">
        {sourcesError ? (
          <span role="alert">
            <AlertCircle aria-hidden="true" /> 来源清单读取失败：{sourcesError}{" "}
            <button type="button" className="mh-btn mh-btn--ghost" onClick={refresh}>重试</button>
          </span>
        ) : sources === null ? (
          <span>正在读取来源…</span>
        ) : (
          <>
            <span>共 <strong>{formatCount(totalKnown)}</strong> 条记忆</span>
            <span className="mh-status-note">
              {sources.filter((s) => s.available && sourceVisibleInScope(scope, s.key)).map((s) => `${SOURCE_LABEL[s.key] ?? s.key} ${s.count}`).join(" · ")}
            </span>
            {workspace && <span className="mh-status-note">工作区：{workspaces.find((w) => w.path === workspace)?.name ?? workspace}</span>}
          </>
        )}
      </div>

      <div className="mh-body" data-span={span ? "true" : "false"}>
        <nav className="mh-rail" aria-label="记忆中枢导航">
          {visibleRail.map((g) => (
            <div key={g.title} className="mh-rail-group">
              <div className="mh-rail-title">{g.title}</div>
              {g.items.map((it) => {
                const src = it.source ? sourceByKey(it.source) : null;
                return (
                  <button
                    key={it.id}
                    type="button"
                    className="mh-rail-item"
                    aria-current={view === it.id ? "page" : undefined}
                    title={it.hint}
                    onClick={() => selectView(it.id)}
                  >
                    <span className="mh-rail-label">{it.label}</span>
                    {src && <span className="mh-rail-count">{src.available ? formatCount(src.count) : "—"}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <main id="memory-hub-main" className="mh-main">
          {main}
        </main>

        {!span && <aside className="mh-inspector" aria-label="检查器">{inspector}</aside>}
      </div>

      <Suspense fallback={null}>
        <FilePreviewModal />
      </Suspense>
      <MemoryEvalSection open={evalOpen} onClose={() => setEvalOpen(false)} />
      <ProfileFactModal
        open={profileCreateOpen}
        initial={null}
        onClose={() => setProfileCreateOpen(false)}
        onSave={async (f) => {
          await app.ProfileSave(f);
          refresh();
        }}
      />
    </div>
  );
}
