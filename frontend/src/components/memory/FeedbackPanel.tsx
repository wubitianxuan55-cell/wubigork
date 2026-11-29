// components/memory/FeedbackPanel.tsx — AI 反馈面板（中枢「反馈」层与办公 / 文学 /
// 绘梦面板共用，2026-11-29 记忆中枢包 1b）。
//
// 反馈是开发台账，不是记忆（用户令）：模型在任务中自己决定要不要提，任何反馈内容
// 都不进会话上下文。这里是分诊面——看、改状态与去向、并重复、生成批次交接文档、
// 删除。数据自取：挂载方把本树的桥当 FeedbackBridge 传进来（两棵树方法同名同签名）。
//
// 内容即界面（沿「脑舞台」设计简报）：一行人话 + 状态筹片 + 念卡。状态靠形态——
// 左侧细线的颜色加「待分诊 / 处理中 / 已修复 / 不做」文字双传达，不挂键值表。

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ChevronRight, RefreshCw } from "../../gaea/icons";
import { sourceFallbackLabel, t } from "./i18n";
import type { FbBatch, FbItem, FbPair, FbStatus, FeedbackBridge, MemLocale, MemSourceKey } from "./types";
import { fbBoardOf, fbIsOpen, fbWorkspaceName } from "./types";
import "./feedback.css";

export interface FeedbackPanelProps {
  bridge: FeedbackBridge;
  locale?: MemLocale;
  /** 只看某个板块的反馈（各板块面板）；不传 = 全部板块（中枢）。 */
  board?: MemSourceKey;
  /** 「去记忆中枢处理全部」的去处；不传则不显示这个入口。 */
  onOpenAll?: () => void;
  /** 批次文档落盘（壳内另存为对话框）；不传则复制到剪贴板。 */
  saveFile?: (blob: Blob, suggestedName: string) => Promise<boolean>;
  /** 本范围的未结数 / 总数变了之后回调（板块面板拿它当页签角标）。 */
  onCount?: (open: number, total: number) => void;
  testId?: string;
}

type Filter = "open" | "fixed" | "wontfix" | "all";
const FILTERS: { id: Filter; key: string }[] = [
  { id: "open", key: "fbFilterOpen" },
  { id: "fixed", key: "fbFilterFixed" },
  { id: "wontfix", key: "fbFilterWontfix" },
  { id: "all", key: "fbFilterAll" },
];
const BOARD_ORDER = ["office", "wenxue", "chat", "huimeng"];

interface Notice {
  text: string;
  error?: boolean;
  /** 需要给一个补做的动作时（文档没保存 → 再存一次）。 */
  action?: { label: string; run: () => void };
}

function fbStatusLabel(locale: MemLocale | undefined, status: string): string {
  switch (status) {
    case "new":
      return t(locale, "fbStatusNew");
    case "triaging":
      return t(locale, "fbStatusTriaging");
    case "fixed":
      return t(locale, "fbStatusFixed");
    case "wontfix":
      return t(locale, "fbStatusWontfix");
    default:
      return t(locale, "fbStatusDuplicate");
  }
}

function categoryLabel(locale: MemLocale | undefined, category: string | undefined): string {
  switch (category) {
    case "tool-friction":
      return t(locale, "fbCatToolFriction");
    case "bug":
      return t(locale, "fbCatBug");
    case "missing-capability":
      return t(locale, "fbCatMissing");
    case "workflow":
      return t(locale, "fbCatWorkflow");
    default:
      return t(locale, "fbCatOther");
  }
}

function severityLabel(locale: MemLocale | undefined, severity: string | undefined): string {
  if (severity === "high") return t(locale, "fbSevHigh");
  if (severity === "low") return t(locale, "fbSevLow");
  return t(locale, "fbSevMedium");
}

function dayOf(iso: string | undefined): string {
  return (iso ?? "").slice(0, 10);
}

export function FeedbackPanel(p: FeedbackPanelProps) {
  const l = p.locale;
  // null = 还在读。
  const [items, setItems] = useState<FbItem[] | null>(null);
  const [pairs, setPairs] = useState<FbPair[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<Filter>("open");
  const [boardPick, setBoardPick] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | "selected" | null>(null);
  const [resolution, setResolution] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [tick, setTick] = useState(0);

  const onCountRef = useRef(p.onCount);
  onCountRef.current = p.onCount;

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const [list, sug] = await Promise.all([p.bridge.AIFeedbackList(), p.bridge.AIFeedbackSuggestions()]);
      setItems(list ?? []);
      setPairs(sug ?? []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
      setItems((prev) => prev ?? []);
    }
  }, [p.bridge]);

  useEffect(() => {
    void load();
  }, [load, tick]);

  useEffect(() => {
    if (!notice || notice.action) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const scope = useMemo(
    () => (items ?? []).filter((it) => !p.board || fbBoardOf(it) === p.board),
    [items, p.board],
  );
  const counts = useMemo(() => {
    const c = { open: 0, fixed: 0, wontfix: 0, all: scope.length };
    for (const it of scope) {
      if (fbIsOpen(it)) c.open++;
      else if (it.status === "fixed") c.fixed++;
      else if (it.status === "wontfix") c.wontfix++;
    }
    return c;
  }, [scope]);
  const boards = useMemo(() => {
    const seen = new Set(scope.map(fbBoardOf));
    const known = BOARD_ORDER.filter((b) => seen.has(b));
    return seen.has("") ? [...known, ""] : known;
  }, [scope]);

  const visible = useMemo(() => {
    const byBoard = boardPick === "all" ? scope : scope.filter((it) => fbBoardOf(it) === boardPick);
    switch (filter) {
      case "open":
        return byBoard.filter(fbIsOpen);
      case "fixed":
        return byBoard.filter((it) => it.status === "fixed");
      case "wontfix":
        return byBoard.filter((it) => it.status === "wontfix");
      default:
        return byBoard;
    }
  }, [scope, boardPick, filter]);

  // 反馈详情是分诊的主信息：列表范围变化后保持当前条目；当前条目被筛掉时
  // 自动切到新范围的第一条，用户打开页面就能直接看到正文，不必猜标题可否展开。
  useEffect(() => {
    setActiveId((previous) =>
      previous && visible.some((item) => item.id === previous) ? previous : visible[0]?.id ?? null,
    );
  }, [visible]);

  // 角标与计数：范围或数据变了就报一次（未结数 / 总数）。
  useEffect(() => {
    if (items) onCountRef.current?.(scope.filter(fbIsOpen).length, scope.length);
  }, [items, scope]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setNotice({ text: t(l, "fbFailed", { err: err instanceof Error ? err.message : String(err) }), error: true });
    } finally {
      setBusy(false);
    }
  };

  const replace = (next: FbItem) => {
    setItems((prev) => (prev ?? []).map((it) => (it.id === next.id ? { ...it, ...next } : it)));
  };

  const setStatus = (it: FbItem, status: FbStatus) =>
    run(async () => {
      const res = await p.bridge.AIFeedbackUpdate(it.id, { status, resolution: resolution[it.id] });
      replace(res);
      setNotice({ text: t(l, "fbUpdated") });
    });

  const saveResolution = (it: FbItem) =>
    run(async () => {
      const res = await p.bridge.AIFeedbackUpdate(it.id, { resolution: resolution[it.id] ?? it.resolution ?? "" });
      replace(res);
      setNotice({ text: t(l, "fbUpdated") });
    });

  const merge = (target: string, ids: string[]) =>
    run(async () => {
      const res = await p.bridge.AIFeedbackMerge(target, ids);
      setItems((prev) => (prev ?? []).filter((it) => !ids.includes(it.id)).map((it) => (it.id === target ? res : it)));
      setSelected(new Set());
      setNotice({ text: t(l, "fbMerged", { title: res.title }) });
    });

  const remove = (id: string) =>
    run(async () => {
      await p.bridge.AIFeedbackDelete(id);
      setItems((prev) => (prev ?? []).filter((it) => it.id !== id));
      setConfirmDelete(null);
      setNotice({ text: t(l, "fbDeleted") });
    });

  const removeSelected = () =>
    run(async () => {
      const ids = [...selected];
      for (const id of ids) await p.bridge.AIFeedbackDelete(id);
      setItems((prev) => (prev ?? []).filter((it) => !ids.includes(it.id)));
      setSelected(new Set());
      setConfirmDelete(null);
      setNotice({ text: t(l, "fbDeleted") });
    });

  const saveBatch = async (bat: FbBatch): Promise<"saved" | "copied" | "none"> => {
    if (p.saveFile) {
      const blob = new Blob([bat.markdown], { type: "text/markdown" });
      return (await p.saveFile(blob, `AI反馈批次-${bat.id}.md`)) ? "saved" : "none";
    }
    try {
      await navigator.clipboard.writeText(bat.markdown);
      return "copied";
    } catch {
      return "none";
    }
  };

  const makeBatch = (ids: string[]) => {
    if (ids.length === 0) {
      setNotice({ text: t(l, "fbSelectSome") });
      return;
    }
    void run(async () => {
      const bat = await p.bridge.AIFeedbackBatch(ids);
      const how = await saveBatch(bat);
      setItems((prev) =>
        (prev ?? []).map((it) => (ids.includes(it.id) ? { ...it, batch: bat.id, status: it.status === "new" ? "triaging" : it.status } : it)),
      );
      setSelected(new Set());
      const text =
        how === "saved" ? t(l, "fbBatchDone", { id: bat.id, n: bat.count })
        : how === "copied" ? `${t(l, "fbBatchUnsaved", { id: bat.id, n: bat.count })} ${t(l, "fbCopied")}`
        : t(l, "fbBatchUnsaved", { id: bat.id, n: bat.count });
      setNotice(how === "saved" ? { text } : { text, action: { label: t(l, "fbBatchSaveAgain"), run: () => void makeBatch(ids) } });
    });
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const title = (id: string) => (items ?? []).find((it) => it.id === id)?.title ?? id;
  const originOf = (it: FbItem): string => {
    const c = it.context;
    return [
      c?.board ? sourceFallbackLabel(l, c.board) : "",
      fbWorkspaceName(c?.workspace),
      c?.model,
      c?.appVersion ? `v${c.appVersion}` : "",
      dayOf(it.createdAt),
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const selIds = visible.filter((it) => selected.has(it.id)).map((it) => it.id);
  const active = visible.find((it) => it.id === activeId) ?? null;
  const pairKey = (x: FbPair) => `${x.a}|${x.b}`;
  const suggestions = pairs.filter(
    (x) => !dismissed.has(pairKey(x)) && visible.some((it) => it.id === x.a) && visible.some((it) => it.id === x.b),
  );

  if (items === null) {
    return <p className="fb-empty">{t(l, "fbLoading")}</p>;
  }

  const bar = (
    <div className="mb-bar">
      <div className="mb-chips" role="group" aria-label={t(l, "allStatus")}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} className={`mb-chip${filter === f.id ? " is-on" : ""}`} onClick={() => setFilter(f.id)} data-testid={`fb-filter-${f.id}`}>
            {t(l, f.key)}
            <span className="fb-count">{counts[f.id]}</span>
          </button>
        ))}
      </div>
      {!p.board && boards.length > 1 && (
        <div className="mb-chips" role="group" aria-label={t(l, "fbBoardAll")}>
          <button type="button" aria-pressed={boardPick === "all"} className={`mb-chip${boardPick === "all" ? " is-on" : ""}`} onClick={() => setBoardPick("all")}>
            {t(l, "fbBoardAll")}
          </button>
          {boards.map((b) => (
            <button key={b || "unknown"} type="button" aria-pressed={boardPick === b} className={`mb-chip${boardPick === b ? " is-on" : ""}`} onClick={() => setBoardPick(b)}>
              {b ? sourceFallbackLabel(l, b) : t(l, "fbBoardUnknown")}
            </button>
          ))}
        </div>
      )}
      <span className="mb-spacer" />
      <button type="button" className="mb-icon-btn" title={t(l, "fbRefresh")} aria-label={t(l, "fbRefresh")} disabled={busy} onClick={() => setTick((v) => v + 1)}>
        <RefreshCw size={13} />
      </button>
    </div>
  );

  return (
    <div className="mb fb" data-testid={p.testId ?? "feedback-panel"} aria-busy={busy}>
      <p className="fb-intro">
        <strong>{t(l, "tabFeedback")}</strong> · {t(l, "fbIntro")}
        {p.board && ` ${t(l, "fbBoardOnly")}`}{" "}
        {p.board && p.onOpenAll && (
          <button type="button" className="fb-act" onClick={p.onOpenAll}>
            {t(l, "fbOpenAll")}
          </button>
        )}
      </p>

      {loadError ? (
        <div className="fb-empty" role="alert">
          <AlertCircle aria-hidden="true" /> {t(l, "fbError")}：{loadError}{" "}
          <button type="button" className="fb-act" onClick={() => void load()}>
            {t(l, "fbRetry")}
          </button>
        </div>
      ) : (
        <>
          {bar}
          {suggestions.length > 0 && (
            <div className="fb-suggest" data-testid="fb-suggestions">
              <strong>{t(l, "fbSuggestTitle")}</strong>
              {suggestions.map((x) => (
                <span key={pairKey(x)} className="fb-suggest-pair">
                  「{title(x.a)}」 ↔ 「{title(x.b)}」
                  <button type="button" className="fb-act" disabled={busy} onClick={() => merge(x.a, [x.b])}>
                    {t(l, "fbMergeInto")}
                  </button>
                  <button type="button" className="fb-act" onClick={() => setDismissed((prev) => new Set(prev).add(pairKey(x)))}>
                    {t(l, "fbNotDup")}
                  </button>
                </span>
              ))}
            </div>
          )}
          {visible.length > 0 && (
            <div className="fb-selbar">
              <button type="button" className="fb-act" onClick={() => setSelected(selIds.length === visible.length ? new Set() : new Set(visible.map((it) => it.id)))}>
                {selIds.length === visible.length ? t(l, "fbCancel") : t(l, "fbSelectAll")}
              </button>
              <button type="button" className="mb-btn" disabled={busy || selIds.length === 0} onClick={() => makeBatch(selIds)} data-testid="fb-batch">
                {t(l, "fbBatch")}（{selIds.length}）
              </button>
              <button
                type="button"
                className="mb-btn mb-btn--ghost"
                disabled={busy || selIds.length < 2}
                title={selIds.length < 2 ? t(l, "fbSelectTwo") : undefined}
                onClick={() => merge(selIds[0], selIds.slice(1))}
              >
                {t(l, "fbMergeSel")}
              </button>
              {confirmDelete === "selected" ? (
                <>
                  <button type="button" className="fb-act is-danger" disabled={busy} onClick={() => void removeSelected()}>
                    {t(l, "fbDeleteConfirm")}（{selIds.length}）
                  </button>
                  <button type="button" className="fb-act" onClick={() => setConfirmDelete(null)}>
                    {t(l, "fbCancel")}
                  </button>
                </>
              ) : (
                <button type="button" className="fb-act is-danger" disabled={busy || selIds.length === 0} onClick={() => setConfirmDelete("selected")}>
                  {t(l, "fbDeleteSel")}
                </button>
              )}
            </div>
          )}
          <div className="fb-workspace">
            <section className="fb-index" aria-label={t(l, "tabFeedback")}>
              <header className="fb-index-head">
                <span>{t(l, "tabFeedback")}</span>
                <span>{visible.length}</span>
              </header>
              <ul className="fb-list" aria-label={t(l, "tabFeedback")}>
                {visible.map((it) => {
                  const c = it.context;
                  const origin = originOf(it);
                  const isActive = activeId === it.id;
                  return (
                    <li
                      key={it.id}
                      className={`fb-card${isActive ? " is-active" : ""}${selected.has(it.id) ? " is-selected" : ""}`}
                      data-status={it.status}
                      data-board={fbBoardOf(it)}
                      data-testid="fb-card"
                    >
                      <span className="fb-thread" aria-hidden="true" />
                      <input
                        type="checkbox"
                        className="fb-check"
                        checked={selected.has(it.id)}
                        onChange={() => toggle(it.id)}
                        aria-label={it.title}
                        disabled={it.status === "duplicate"}
                      />
                      <div className="fb-main">
                        <div className="fb-head">
                          <button
                            type="button"
                            className="fb-title"
                            aria-current={isActive ? "true" : undefined}
                            onClick={() => setActiveId(it.id)}
                            data-testid="fb-title"
                          >
                            <span>{it.title}</span>
                            <ChevronRight className="fb-title-chevron" size={13} aria-hidden="true" />
                          </button>
                          {(it.occurrences ?? 0) > 0 && <span className="fb-pill">{t(l, "fbOccur", { n: (it.occurrences ?? 0) + 1 })}</span>}
                          <span className="fb-status">{fbStatusLabel(l, it.status)}</span>
                        </div>
                        {origin && <p className="fb-origin">{origin}{it.origin === "legacy" ? ` · ${t(l, "fbLegacy")}` : ""}{c?.source === "model" ? ` · ${t(l, "fbSelfReported")}` : ""}</p>}
                        {c?.tool && (
                          <p className="fb-tool">
                            <code>{c.tool}</code> {c.error}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {visible.length === 0 && (
                <p className="fb-empty">
                  <strong>{filter === "open" ? t(l, "fbEmptyOpen") : t(l, "fbEmptyFiltered")}</strong>
                  {filter === "open" ? t(l, "fbEmptyHint") : ""}
                </p>
              )}
            </section>

            <aside className="fb-detailpane" aria-label={t(l, "fbDetailTitle")}>
              {active ? (
                <article className="fb-detail-card" data-testid="fb-detail">
                  <header className="fb-detail-head">
                    <span className="fb-detail-kicker">{t(l, "fbDetailTitle")}</span>
                    <h3>{active.title}</h3>
                    <p className="fb-origin">{originOf(active)}</p>
                  </header>
                  <div className="fb-detail-scroll">
                    <p className="fb-detail-copy">
                      {active.detail || t(l, "fbDetailNoBody")}
                    </p>
                    <dl className="fb-facts">
                      <div>
                        <dt>{t(l, "fbCategory")}</dt>
                        <dd>{categoryLabel(l, active.category)}</dd>
                      </div>
                      <div>
                        <dt>{t(l, "fbSeverity")}</dt>
                        <dd>{severityLabel(l, active.severity)}</dd>
                      </div>
                      {active.context?.workspace && (
                        <div>
                          <dt>{t(l, "workspace")}</dt>
                          <dd title={active.context.workspace}>{fbWorkspaceName(active.context.workspace)}</dd>
                        </div>
                      )}
                      {active.context?.sessionId && (
                        <div>
                          <dt>{t(l, "fbSession")}</dt>
                          <dd className="mb-mono">{active.context.sessionId}</dd>
                        </div>
                      )}
                      {active.batch && (
                        <div>
                          <dt>{t(l, "fbBatchLabel")}</dt>
                          <dd className="mb-mono">{active.batch}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  <footer className="fb-detail-actions">
                    {active.status === "fixed" || active.status === "wontfix" ? (
                      <>
                        <button type="button" className="fb-act" disabled={busy} onClick={() => setStatus(active, "new")}>
                          {t(l, "fbReopen")}
                        </button>
                        <input
                          className="fb-res"
                          value={resolution[active.id] ?? active.resolution ?? ""}
                          placeholder={t(l, "fbResolution")}
                          aria-label={t(l, "fbResolution")}
                          onChange={(e) => setResolution((prev) => ({ ...prev, [active.id]: e.target.value }))}
                        />
                        <button type="button" className="fb-act" disabled={busy} onClick={() => void saveResolution(active)}>
                          {t(l, "fbResolutionSave")}
                        </button>
                      </>
                    ) : (
                      <>
                        <input
                          className="fb-res"
                          value={resolution[active.id] ?? ""}
                          placeholder={t(l, "fbResolution")}
                          aria-label={t(l, "fbResolution")}
                          onChange={(e) => setResolution((prev) => ({ ...prev, [active.id]: e.target.value }))}
                        />
                        <button type="button" className="fb-act" disabled={busy} onClick={() => setStatus(active, "fixed")} data-testid="fb-mark-fixed">
                          {t(l, "fbMarkFixed")}
                        </button>
                        <button type="button" className="fb-act" disabled={busy} onClick={() => setStatus(active, "wontfix")} data-testid="fb-mark-wontfix">
                          {t(l, "fbMarkWontfix")}
                        </button>
                      </>
                    )}
                    {confirmDelete === active.id ? (
                      <>
                        <button type="button" className="fb-act is-danger" disabled={busy} onClick={() => void remove(active.id)} data-testid="fb-delete-confirm">
                          {t(l, "fbDeleteConfirm")}
                        </button>
                        <button type="button" className="fb-act" onClick={() => setConfirmDelete(null)}>
                          {t(l, "fbCancel")}
                        </button>
                      </>
                    ) : (
                      <button type="button" className="fb-act is-danger" disabled={busy} onClick={() => setConfirmDelete(active.id)} data-testid="fb-delete">
                        {t(l, "fbDelete")}
                      </button>
                    )}
                  </footer>
                </article>
              ) : (
                <div className="fb-detail-empty">
                  <strong>{t(l, "fbDetailEmpty")}</strong>
                  <span>{t(l, "fbDetailHint")}</span>
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      {notice && (
        <p className={`fb-note${notice.error ? " is-error" : ""}`} role="status" aria-atomic="true" data-testid="fb-notice">
          {notice.text}
          {notice.action && (
            <button type="button" className="fb-act" onClick={notice.action.run}>
              {notice.action.label}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

export default FeedbackPanel;
