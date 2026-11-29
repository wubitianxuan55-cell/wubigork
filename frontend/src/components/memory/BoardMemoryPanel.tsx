// components/memory/BoardMemoryPanel.tsx — 一个板块的记忆面板（办公 / 文学 / 绘梦共用）。
//
// 记忆｜规则文档｜反馈三页，数据全部自取：挂载方只需把本树的桥和板块键传进来。
// 「记忆」页默认只看「板块级 + 本工作区」（= 这个工作区一场会话能看到的范围），
// 可切到本板块全部；新建的条目默认落当前工作区。各板块只差一个桥对象——所以
// 办公与文学不再各写一份面板。

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, BookOpen, Brain, MessageSquare } from "../../gaea/icons";
import { MemoryBrowser } from "./MemoryBrowser";
import { DocsPanel, type DocsBridge } from "./DocsPanel";
import { EntryExtras } from "./EntryExtras";
import { FeedbackPanel } from "./FeedbackPanel";
import { buildMemActions } from "./actions";
import { sourceFallbackLabel, t } from "./i18n";
import { fbBoardOf, fbIsOpen } from "./types";
import type { FeedbackBridge, MemBridge, MemEntry, MemFilter, MemHealth, MemLocale, MemPage, MemSourceKey } from "./types";

/** 一个板块引擎此刻的记忆会话状态（GaeaMemoryStatus 的一行）。 */
export interface MemBoardSession {
  board: string;
  ready: boolean;
  workspaceKey?: string;
  workspacePath?: string;
  /** 归属不是文件路径的板块（聊天按角色各一行）的角色名。 */
  label?: string;
  mode?: string;
  modeLabel?: string;
  visible: number;
  prefixBytes: number;
  lastRecall?: { query: string; names: string[]; candidates: number; reranked: boolean; at?: string };
}

export interface BoardMemoryBridge extends MemBridge, DocsBridge, FeedbackBridge {
  SetMemoryEnabled(enabled: boolean): Promise<void>;
  MemoryStatus(): Promise<{ enabled: boolean; root: string; health: MemHealth; boards: MemBoardSession[] }>;
}

export interface BoardMemoryPanelProps {
  bridge: BoardMemoryBridge;
  source: MemSourceKey;
  locale?: MemLocale;
  /** 板块分运行模式（造价 / 方案）时给 true：筹片与便签才出现「模式」。 */
  hasModes?: boolean;
  /** 笔记卡正文的渲染器（本板块的 Markdown 件）。 */
  renderMarkdown?: (text: string) => ReactNode;
  /** 给不给「规则文档」页：绘梦没有对话引擎、没有会话加载的文档，传 false。 */
  docs?: boolean;
  /** 不写面板自己的标题（挂载点已有页眉时用，如文学的 HubFrame）。 */
  hideTitle?: boolean;
  /** 批次交接文档落盘（壳内另存为对话框）；不传则反馈面板把文档复制到剪贴板。 */
  saveFeedbackFile?: (blob: Blob, suggestedName: string) => Promise<boolean>;
  /** 「去记忆中枢处理全部」的去处；不传则板块面板不显示这个入口。 */
  onOpenFeedbackAll?: () => void;
  /**
   * 归属不是文件路径的板块（聊天以角色为工作区）传本会话的角色键：面板按它认
   * 「本角色」的工作区与状态行，新建的条目默认落这个角色。不传 = 用后端标的
   * 当前工作区（办公 / 文学的口径）。
   */
  workspacePath?: string;
  onChanged?: () => void;
  testId?: string;
}

type Tab = "memory" | "docs" | "feedback";

export function BoardMemoryPanel(p: BoardMemoryPanelProps) {
  const { bridge, source, locale } = p;
  const [tab, setTab] = useState<Tab>("memory");
  const [scope, setScope] = useState<"session" | "all">("session");
  // undefined = 还在读；null = 本板块没有当前工作区。
  const [currentKey, setCurrentKey] = useState<string | null | undefined>(undefined);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [session, setSession] = useState<MemBoardSession | null>(null);
  const [notice, setNotice] = useState("");
  const [toggling, setToggling] = useState(false);
  const [pendingOpen, setPendingOpen] = useState<{ source: string; dir?: string; id: string } | null>(null);
  const [tick, setTick] = useState(0);
  // 「反馈」页角标：本板块未结的反馈数（反馈面板切到该页才挂载，角标自己取）。
  const [fbOpen, setFbOpen] = useState<number | null>(null);

  const onChangedRef = useRef(p.onChanged);
  onChangedRef.current = p.onChanged;
  const refresh = useCallback(() => {
    setTick((v) => v + 1);
    onChangedRef.current?.();
  }, []);

  // 当前工作区键、在用数、会话可见数：任一次改动后重取。
  useEffect(() => {
    let cancelled = false;
    bridge.MemoryWorkspaces(source)
      .then((ws) => {
        if (cancelled) return;
        const list = ws ?? [];
        setCurrentKey(
          p.workspacePath
            ? (list.find((w) => w.level === "workspace" && w.path === p.workspacePath)?.key ?? null)
            : (list.find((w) => w.current)?.key ?? null),
        );
      })
      .catch(() => {
        if (!cancelled) setCurrentKey(null);
      });
    bridge.MemorySources()
      .then((list) => {
        if (!cancelled) setCount((list ?? []).find((s) => s.key === source)?.count ?? null);
      })
      .catch(() => undefined);
    bridge.MemoryStatus()
      .then((st) => {
        if (cancelled) return;
        setEnabled(st?.enabled ?? null);
        const rows = (st?.boards ?? []).filter((b) => b.board === source);
        setSession(p.workspacePath ? (rows.find((b) => b.workspacePath === p.workspacePath) ?? null) : (rows[0] ?? null));
      })
      .catch(() => undefined);
    bridge.AIFeedbackList()
      .then((list) => {
        if (cancelled) return;
        setFbOpen((list ?? []).filter((it) => fbBoardOf(it) === source && fbIsOpen(it)).length);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [bridge, source, p.workspacePath, tick]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const load = useCallback((f: MemFilter): Promise<MemPage> => bridge.MemoryEntries(f), [bridge]);
  const actions = useMemo(() => buildMemActions(bridge, locale), [bridge, locale]);
  const editor = useMemo(
    () => ({
      bridge,
      draftSource: source,
      // 新条目默认落当前工作区（后端在没给目录时也会这样落；显式给出来是因为
      // 聊天没有「后端标的当前工作区」，要靠面板认本角色）。
      draftDir: currentKey || undefined,
      draftLevel: "workspace" as const,
      allowModes: p.hasModes,
      onSaved: () => refresh(),
    }),
    [bridge, source, currentKey, p.hasModes, refresh],
  );

  const base: MemFilter = scope === "session"
    ? { sources: [source], dirs: ["", ...(currentKey ? [currentKey] : [])] }
    : { sources: [source] };

  const toggle = async () => {
    if (enabled === null || toggling) return;
    const next = !enabled;
    setEnabled(next);
    setToggling(true);
    try {
      await bridge.SetMemoryEnabled(next);
      setNotice(next ? t(locale, "enabledOn") : t(locale, "enabledOff"));
    } catch (err) {
      setEnabled(!next);
      setNotice(`${t(locale, "setFailed")}：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setToggling(false);
    }
  };

  const tabs: { id: Tab; label: string; badge?: number; icon: typeof Brain }[] = [
    { id: "memory", label: t(locale, "tabMemory"), badge: count ?? undefined, icon: Brain },
    ...(p.docs === false ? [] : [{ id: "docs" as const, label: t(locale, "tabDocs"), icon: BookOpen }]),
    { id: "feedback" as const, label: t(locale, "tabFeedback"), badge: fbOpen || undefined, icon: MessageSquare },
  ];
  const scopeControl = (
    <div className="bm-scope" role="group" aria-label={t(locale, "level")}>
      <button type="button" aria-pressed={scope === "session"} className={scope === "session" ? "is-active" : undefined} onClick={() => setScope("session")}>
        {t(locale, "scopeSession")}
      </button>
      <button type="button" aria-pressed={scope === "all"} className={scope === "all" ? "is-active" : undefined} onClick={() => setScope("all")}>
        {t(locale, "scopeAll")}
      </button>
    </div>
  );

  return (
    <div
      className="bm"
      data-board={source}
      data-title-hidden={p.hideTitle ? "true" : undefined}
      data-testid={p.testId ?? "board-memory"}
    >
      <header className="bm-head">
        <div className="bm-title">
          <span className="bm-titleline">
            {!p.hideTitle && <strong>{sourceFallbackLabel(locale, source)}</strong>}
            <span className="bm-kicker">
              <i aria-hidden="true" />
              {t(locale, source === "office" ? "boardKickerOffice" : source === "wenxue" ? "boardKickerWenxue" : "boardKickerGeneric")}
            </span>
          </span>
          <span className="bm-sub" data-testid="board-memory-sub">
            {count !== null && t(locale, "countAll", { total: count })}
            {session?.ready ? ` · ${t(locale, "sessionVisible", { n: session.visible })}` : ""}
          </span>
        </div>
        <div className="bm-tabs" role="tablist">
          {tabs.map((x) => {
            const Icon = x.icon;
            return (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                className={tab === x.id ? "is-active" : undefined}
                onClick={() => setTab(x.id)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{x.label}</span>
                {x.badge !== undefined && <span className="bm-tab-badge">{x.badge}</span>}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className={`bm-toggle${enabled ? " is-on" : ""}`}
          aria-pressed={enabled === true}
          aria-label={enabled ? t(locale, "memoryOn") : t(locale, "memoryOff")}
          disabled={enabled === null || toggling}
          title={enabled ? t(locale, "memoryOnHint") : t(locale, "memoryOffHint")}
          onClick={() => void toggle()}
          data-testid="board-memory-toggle"
        >
          <span className="bm-toggle-track" aria-hidden="true"><i /></span>
          <span className="bm-toggle-label">{t(locale, "tabMemory")}</span>
          <span className="bm-toggle-state">{enabled ? t(locale, "switchOn") : t(locale, "switchOff")}</span>
        </button>
      </header>

      {notice && <p className="bm-notice" role="status">{notice}</p>}
      {enabled === false && (
        <p className="bm-banner" role="status">
          <AlertCircle aria-hidden="true" />
          {t(locale, "memoryOffHint")}
        </p>
      )}

      {tab === "memory" && (
        <div className="bm-body">
          <MemoryBrowser
            load={load}
            base={base}
            filters={{ query: true, status: true, type: true, mode: p.hasModes }}
            actions={actions}
            editor={editor}
            renderMarkdown={p.renderMarkdown}
            locale={locale}
            sourceLabel={(k) => sourceFallbackLabel(locale, k)}
            label={sourceFallbackLabel(locale, source)}
            hideCurrentWorkspace={scope === "session"}
            pendingOpen={pendingOpen}
            onPendingOpened={() => setPendingOpen(null)}
            onChanged={refresh}
            toolbarExtra={scopeControl}
            extra={(entry: MemEntry) => (
              <EntryExtras
                bridge={bridge}
                entry={entry}
                locale={locale}
                onPick={(n) => setPendingOpen({ source: n.source, dir: n.dir, id: n.id })}
              />
            )}
            testId="board-memory-browser"
          />
        </div>
      )}
      {tab === "docs" && <DocsPanel bridge={bridge} board={source} locale={locale} onChanged={refresh} />}
      {tab === "feedback" && (
        <div className="bm-feedback">
          <FeedbackPanel
            bridge={bridge}
            board={source}
            locale={locale}
            saveFile={p.saveFeedbackFile}
            onOpenAll={p.onOpenFeedbackAll}
            onCount={setFbOpen}
          />
        </div>
      )}
    </div>
  );
}
