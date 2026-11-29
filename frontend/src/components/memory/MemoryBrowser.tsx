// components/memory/MemoryBrowser.tsx — 共享记忆浏览件：召回框 + 筹片 + 念卡流｜笔记卡。
//
// 中枢与各板块的挂载点都用它（2026-11-29 记忆体系从零重建，界面按「脑舞台」设计
// 简报重做）：没有筛选下拉和表格——上面一条召回框（子串搜）加一排筹片（状态 /
// 类型 / 模式），下面是念卡流；点一张卡，旁边浮出笔记卡。数据怎么取由挂载方的
// load 决定；组件不 import 任何板块的桥——要编辑时挂载方把自己的桥当 MemBridge
// 传进来（editor）。layout="split" 是念卡流｜笔记卡，"stacked" 是先念卡流、选中后
// 看笔记卡；窄容器下 split 自动退成单栏（见 CSS 容器查询）。

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Modal } from "antd";
import { ChevronRight, Plus, Search, X } from "../../gaea/icons";
import { EntryDetail } from "./EntryDetail";
import { EntryEditor } from "./EntryEditor";
import { EntryList } from "./EntryList";
import { t } from "./i18n";
import { useEntryActions } from "./useEntryActions";
import { useMemoryEntries } from "./useMemoryEntries";
import type { MemAction, MemBridge, MemEntry, MemFilter, MemLocale, MemPage } from "./types";
import { entryKeyOf } from "./types";
import "./memory-browser.css";

export interface MemoryBrowserFilters {
  query?: boolean;
  status?: boolean;
  type?: boolean;
  mode?: boolean;
}

/** 行内编辑器的接线（给了才出现「记一条」与「编辑」）。 */
export interface MemoryEditorConfig {
  bridge: MemBridge;
  /** 新建时记到哪个板块（板块键）。 */
  draftSource: string;
  /** 新建时的默认落点。 */
  draftDir?: string;
  draftLevel?: "board" | "workspace";
  allowModes?: boolean;
  /** 存好之后通知（挂载方刷新汇总等）。 */
  onSaved?: (saved: MemEntry) => void;
}

export interface MemoryBrowserProps {
  /** 稳定的取数函数（模块级或 useCallback），返回一页。 */
  load: (f: MemFilter) => Promise<MemPage>;
  /** 固定范围（来源 / 工作区 / 状态等）：用户改不了的部分。 */
  base?: MemFilter;
  /** 哪些筹片显示。缺省：召回框、状态、类型。 */
  filters?: MemoryBrowserFilters;
  /** 操作表：按来源声明一次，这里按条目取。 */
  actions?: (entry: MemEntry) => MemAction[];
  editor?: MemoryEditorConfig;
  /** 笔记卡正文的渲染器（挂载方的 Markdown 件）。 */
  renderMarkdown?: (text: string) => ReactNode;
  locale?: MemLocale;
  layout?: "split" | "stacked";
  /** 板块的展示名（缺省用组件词典）。 */
  sourceLabel?: (source: string) => string | undefined;
  /** 念卡流是否写明板块。缺省：base.sources 恰好一个时不写。 */
  showSource?: boolean;
  /** 受控选中；不传则组件自管。 */
  selected?: MemEntry | null;
  onSelectedChange?: (entry: MemEntry | null) => void;
  /** 从外部点名打开一条（召回命中 / 网络光点）。 */
  pendingOpen?: { source: string; dir?: string; id: string } | null;
  /** 点名请求处理完（成功或失败）后通知，挂载方据此清掉请求。 */
  onPendingOpened?: () => void;
  /** 任一操作成功后通知。 */
  onChanged?: () => void;
  /** 关闭笔记卡（给了才出现关闭钮）。 */
  onClose?: () => void;
  emptyHint?: string;
  /** 念卡流的可访问名称。 */
  label?: string;
  pageSize?: number;
  /** 笔记卡的附加区（按条目）。 */
  extra?: (entry: MemEntry) => ReactNode;
  /** 筹片行右侧的附加控件。 */
  toolbarExtra?: ReactNode;
  /** 没有任何操作时的只读说明（按条目）。 */
  readonlyNote?: (entry: MemEntry) => string | null;
  /** 单工作区的面板里不重复写当前工作区名。 */
  hideCurrentWorkspace?: boolean;
  testId?: string;
}

// 已知运行模式（与后端 mnemo.ModeLabel 一致）；空 = 通用。
const MODE_OPTIONS = ["", "cost", "proposal"] as const;
const TYPE_OPTIONS = ["user", "feedback", "project", "reference"] as const;
const TYPE_CHIPS = ["", ...TYPE_OPTIONS] as const;
/** 状态筹片与后端 Filter.Status 同口径："" = 未回收的全部（活跃 + 固化 + 失效）。 */
const STATUS_OPTIONS = ["", "invalid", "archived"] as const;
const DEFAULT_PAGE = 200;

/** 状态筹片的名字：与后端 Filter.Status 同口径（"" = 未回收的全部）。 */
function statusName(locale: MemLocale, status: string): string {
  switch (status) {
    case "invalid": return t(locale, "stInvalid");
    case "archived": return t(locale, "recycleTitle");
    default: return t(locale, "chipLive");
  }
}

function typeName(locale: MemLocale, type: string): string {
  switch (type) {
    case "user": return t(locale, "tyUser");
    case "feedback": return t(locale, "tyFeedback");
    case "project": return t(locale, "tyProject");
    case "": return t(locale, "allTypes");
    default: return t(locale, "tyReference");
  }
}

function modeName(locale: MemLocale, mode: string): string {
  switch (mode) {
    case "cost": return t(locale, "modeCost");
    case "proposal": return t(locale, "modeProposal");
    default: return t(locale, "allModes");
  }
}

/** 一组单选筹片。 */
function Chips<T extends string>({ label, value, options, name, onChange }: {
  label: string;
  value: T;
  options: readonly T[];
  name: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <span className="mb-chips" role="group" aria-label={label}>
      <span className="mb-chip-label" aria-hidden="true">{label}</span>
      <span className="mb-chip-options">
        {options.map((v) => (
          <button
            key={v || "all"}
            type="button"
            className={`mb-chip${value === v ? " is-on" : ""}`}
            aria-pressed={value === v}
            onClick={() => onChange(v)}
          >
            {name(v)}
          </button>
        ))}
      </span>
    </span>
  );
}

export function MemoryBrowser(p: MemoryBrowserProps) {
  const locale = p.locale ?? "zh";
  const filters: MemoryBrowserFilters = p.filters ?? { query: true, status: true, type: true };
  const pageSize = p.pageSize ?? DEFAULT_PAGE;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [mode, setMode] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(new Set());
  const [bulkNotice, setBulkNotice] = useState("");
  const [bulkError, setBulkError] = useState("");

  const base = p.base ?? {};
  // 不 memo：取数钩子按内容指纹判等，这里每次渲染给新对象没关系。
  const filter: MemFilter = {
    ...base,
    ...(query.trim() ? { query: query.trim() } : {}),
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
    ...(mode ? { mode } : {}),
    limit,
  };
  const state = useMemoryEntries(p.load, filter);
  const reloadRef = useRef(state.reload);
  reloadRef.current = state.reload;

  // 选中：受控（传了 selected）或自管。
  const [inner, setInner] = useState<MemEntry | null>(null);
  const selected = p.selected !== undefined ? p.selected : inner;
  const selectRef = useRef<(entry: MemEntry | null) => void>(() => undefined);
  selectRef.current = (entry) => {
    setInner(entry);
    p.onSelectedChange?.(entry);
  };

  // 从外部点名打开（召回命中 / 网络光点）：按 id 取一条并选中。
  const pendingCb = useRef(p.onPendingOpened);
  pendingCb.current = p.onPendingOpened;
  useEffect(() => {
    const po = p.pendingOpen;
    if (!po) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => p.load({ sources: [po.source], ...(po.dir !== undefined ? { dirs: [po.dir] } : {}), ids: [po.id], limit: 1 }))
      .then((page) => {
        if (cancelled) return;
        const entry = page?.entries?.[0];
        if (entry) {
          fromListRef.current = false;
          selectRef.current(entry);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) pendingCb.current?.();
      });
    return () => {
      cancelled = true;
    };
    // p.load 约定稳定；回调经 ref 读取，不进依赖。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.pendingOpen, p.load]);

  // 从念卡流里选中的条目，重取后已不在列表（被删 / 被筛掉）→ 收起笔记卡。
  const fromListRef = useRef(false);
  useEffect(() => {
    if (!selected || !fromListRef.current || state.status !== "ready" || state.fetching) return;
    if (!state.entries.some((e) => entryKeyOf(e) === entryKeyOf(selected))) {
      fromListRef.current = false;
      selectRef.current(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, state.fetching, state.entries]);

  // 勾选只属于当前可见结果集：换筛选或条目被删后，不把看不见的条目偷偷带进批量操作。
  useEffect(() => {
    if (state.status !== "ready") return;
    const visibleKeys = new Set(state.entries.map(entryKeyOf));
    setCheckedKeys((previous) => {
      const next = new Set([...previous].filter((key) => visibleKeys.has(key)));
      return next.size === previous.size ? previous : next;
    });
  }, [state.entries, state.status]);

  useEffect(() => {
    if (!bulkNotice) return;
    const timer = setTimeout(() => setBulkNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [bulkNotice]);

  const onChangedRef = useRef(p.onChanged);
  onChangedRef.current = p.onChanged;
  const handler = useEntryActions(locale, () => onChangedRef.current?.(), reloadRef.current);
  const live = selected
    ? state.entries.find((e) => entryKeyOf(e) === entryKeyOf(selected)) ?? selected
    : null;
  const actions = live ? (p.actions?.(live) ?? []) : [];
  // 某一条的「删除」动作（操作表里 id=archive：进回收站，可恢复）；没有或不可用返回 undefined。
  const deleteAction = (entry: MemEntry): MemAction | undefined =>
    p.actions?.(entry).find((a) => a.id === "archive" && !a.disabled);
  const editAction = (entry: MemEntry): MemAction | undefined =>
    p.actions?.(entry).find((a) => a.editor && !a.disabled);
  const selectionEnabled = !!p.actions;
  const checkedEntries = state.entries.filter((entry) => checkedKeys.has(entryKeyOf(entry)));
  const deletableEntries = checkedEntries.filter((entry) => !!deleteAction(entry));
  const checkedAll = state.entries.length > 0 && state.entries.every((entry) => checkedKeys.has(entryKeyOf(entry)));

  const stacked = (p.layout ?? "split") === "stacked";
  const editor = p.editor;
  const editorOpen = !!editor && (handler.creating || handler.editing !== null);
  const showList = !stacked || (!live && !editorOpen);
  const showDetail = !stacked || !!live || editorOpen;
  const showSource = p.showSource ?? (base.sources?.length ?? 0) !== 1;
  const hasFilter = !!(query.trim() || status || type || mode);
  const hasChips = (filters.status && !base.status) || filters.type || filters.mode;
  const activeFilterCount = Number(!!status) + Number(!!type) + Number(!!mode);
  const clearFilters = () => {
    setQuery("");
    setStatus("");
    setType("");
    setMode("");
  };
  const toggleChecked = (entry: MemEntry) => {
    const key = entryKeyOf(entry);
    setBulkError("");
    setCheckedKeys((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const toggleAllChecked = () => {
    setBulkError("");
    setCheckedKeys((previous) => {
      const visibleKeys = state.entries.map(entryKeyOf);
      const all = visibleKeys.length > 0 && visibleKeys.every((key) => previous.has(key));
      if (all) return new Set();
      return new Set(visibleKeys);
    });
  };
  const deleteChecked = () => {
    if (deletableEntries.length === 0) {
      setBulkError(t(locale, "batchDeleteNoop"));
      return;
    }
    Modal.confirm({
      title: t(locale, "batchDelete"),
      content: t(locale, "batchDeleteConfirm", { n: deletableEntries.length }),
      okText: t(locale, "confirmOk"),
      cancelText: t(locale, "confirmCancel"),
      okButtonProps: { danger: true },
      onOk: async () => {
        setBulkError("");
        let removed = 0;
        let firstError = "";
        for (const entry of deletableEntries) {
          const action = deleteAction(entry);
          try {
            if (!action?.run) throw new Error(t(locale, "batchDeleteNoop"));
            await action.run(entry);
            removed++;
          } catch (err) {
            firstError ||= err instanceof Error ? err.message : String(err);
          }
        }
        setCheckedKeys(new Set());
        onChangedRef.current?.();
        reloadRef.current();
        const failed = deletableEntries.length - removed;
        if (failed > 0) {
          setBulkError(t(locale, "batchDeleteFailed", { ok: removed, failed, err: firstError }));
        } else {
          setBulkNotice(t(locale, "batchDeleteDone", { n: removed }));
        }
      },
    });
  };
  const sourceTone = base.sources?.length === 1 ? base.sources[0] ?? "all" : "all";

  return (
    <div
      className="mb"
      data-layout={stacked ? "stacked" : "split"}
      data-source={sourceTone}
      data-testid={p.testId}
    >
      <div className="mb-bar">
        {filters.query && (
          <div className="mb-search">
            <Search aria-hidden="true" />
            <input
              type="text"
              aria-label={t(locale, "searchPlaceholder")}
              placeholder={t(locale, "searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="mb-icon-btn" aria-label={t(locale, "clearQuery")} onClick={() => setQuery("")}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        {p.toolbarExtra}
        {hasChips && (
          <button
            type="button"
            className={`mb-filterbtn${filtersOpen || activeFilterCount > 0 ? " is-on" : ""}`}
            aria-expanded={filtersOpen}
            aria-controls="memory-filter-panel"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            {t(locale, "filters")}
            {activeFilterCount > 0 && <span>{activeFilterCount}</span>}
            <ChevronRight className={filtersOpen ? "is-open" : undefined} size={12} aria-hidden="true" />
          </button>
        )}
        {editor && (
          <button type="button" className="mb-btn mb-btn--primary" onClick={handler.startCreate} data-testid="mem-new">
            <Plus aria-hidden="true" />
            {t(locale, "newEntry")}
          </button>
        )}
      </div>

      {hasChips && (
        <div id="memory-filter-panel" className="mb-filterpanel" hidden={!filtersOpen}>
          <div className="mb-filtergroups">
            {filters.status && !base.status && (
              <Chips label={t(locale, "status")} value={status} options={STATUS_OPTIONS} name={(v) => statusName(locale, v)} onChange={setStatus} />
            )}
            {filters.type && (
              <Chips label={t(locale, "type")} value={type} options={TYPE_CHIPS} name={(v) => typeName(locale, v)} onChange={setType} />
            )}
            {filters.mode && (
              <Chips label={t(locale, "mode")} value={mode} options={MODE_OPTIONS} name={(v) => modeName(locale, v)} onChange={setMode} />
            )}
          </div>
          {hasFilter && (
            <button type="button" className="mb-btn mb-btn--ghost" onClick={clearFilters}>
              {t(locale, "clearFilters")}
            </button>
          )}
        </div>
      )}

      {selectionEnabled && checkedKeys.size > 0 && (
        <div className="mb-bulkbar" role="region" aria-label={t(locale, "batchDelete")}>
          <strong>{t(locale, "selectedEntries", { n: checkedKeys.size })}</strong>
          <button type="button" className="mb-btn mb-btn--ghost" onClick={() => setCheckedKeys(new Set())}>
            {t(locale, "clearSel")}
          </button>
          <button
            type="button"
            className="mb-btn mb-btn--danger"
            disabled={deletableEntries.length === 0}
            title={deletableEntries.length === 0 ? t(locale, "batchDeleteNoop") : undefined}
            onClick={deleteChecked}
          >
            {t(locale, "batchDelete")}
            {deletableEntries.length > 0 ? `（${deletableEntries.length}）` : ""}
          </button>
        </div>
      )}

      {bulkNotice && <p className="mb-bulk-note" role="status">{bulkNotice}</p>}
      {bulkError && <p className="mb-bulk-note mb-bulk-note--error" role="alert">{bulkError}</p>}

      {state.notes.length > 0 && (
        <div className="mb-notes">
          {state.notes.map((n, i) => (
            <p key={`${i}:${n}`} role="status">{n}</p>
          ))}
        </div>
      )}

      <div className="mb-main">
        {showList && (
          <section className="mb-col mb-col--list">
            <EntryList
              state={state}
              locale={locale}
              label={p.label}
              selectedKey={live ? entryKeyOf(live) : null}
              onSelect={(entry) => {
                fromListRef.current = true;
                handler.closeEditor();
                selectRef.current(entry);
              }}
              showSource={showSource}
              sourceLabel={p.sourceLabel}
              emptyHint={p.emptyHint}
              hasFilter={hasFilter}
              hideCurrentWorkspace={p.hideCurrentWorkspace}
              onLoadMore={state.entries.length < state.total ? () => setLimit((v) => v + pageSize) : undefined}
              onDelete={p.actions ? (entry) => {
                // 行尾删除图标 = 操作表里的「删除」（进回收站，可恢复）；确认弹窗与忙碌态
                // 走同一个 handler，和笔记卡上的按钮一个样。
                const a = deleteAction(entry);
                if (a) handler.trigger(a, entry);
              } : undefined}
              canDelete={p.actions ? (entry) => !!deleteAction(entry) : undefined}
              onEdit={p.actions ? (entry) => {
                const a = editAction(entry);
                if (!a) return;
                fromListRef.current = true;
                selectRef.current(entry);
                handler.trigger(a, entry);
              } : undefined}
              canEdit={p.actions ? (entry) => !!editAction(entry) : undefined}
              checkedKeys={selectionEnabled ? checkedKeys : undefined}
              onToggleChecked={selectionEnabled ? toggleChecked : undefined}
              checkedAll={checkedAll}
              onToggleAll={selectionEnabled ? toggleAllChecked : undefined}
            />
          </section>
        )}
        {showDetail && (
          <section className="mb-col mb-col--detail">
            {editorOpen && editor && handler.creating ? (
              <EntryEditor
                key="__new"
                bridge={editor.bridge}
                locale={locale}
                entry={null}
                draftSource={editor.draftSource}
                draftDir={editor.draftDir}
                draftLevel={editor.draftLevel}
                allowModes={editor.allowModes}
                onDone={(saved) => {
                  handler.closeEditor();
                  if (!saved) return;
                  fromListRef.current = false;
                  selectRef.current(saved);
                  editor.onSaved?.(saved);
                  onChangedRef.current?.();
                  reloadRef.current();
                }}
              />
            ) : (
              <EntryDetail
                entry={live}
                locale={locale}
                actions={actions}
                handler={handler}
                renderMarkdown={p.renderMarkdown}
                renderEditor={editor ? (entry, close) => (
                  <EntryEditor
                    key={entryKeyOf(entry)}
                    bridge={editor.bridge}
                    locale={locale}
                    entry={entry}
                    draftSource={editor.draftSource}
                    draftDir={editor.draftDir}
                    draftLevel={editor.draftLevel}
                    allowModes={editor.allowModes}
                    onSwitchTarget={(target) => handler.editEntry(target)}
                    onDone={(saved) => {
                      close();
                      if (!saved) return;
                      fromListRef.current = false;
                      selectRef.current(saved);
                      editor.onSaved?.(saved);
                      onChangedRef.current?.();
                      reloadRef.current();
                    }}
                  />
                ) : undefined}
                readonlyNote={live ? p.readonlyNote?.(live) ?? null : null}
                sourceLabel={live ? p.sourceLabel?.(live.source) : undefined}
                onBack={() => selectRef.current(null)}
                onClose={live ? p.onClose : undefined}
              >
                {live && p.extra?.(live)}
              </EntryDetail>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
