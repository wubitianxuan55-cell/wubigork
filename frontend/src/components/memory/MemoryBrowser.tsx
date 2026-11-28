// components/memory/MemoryBrowser.tsx — 共享记忆浏览组件：筛选条 + 列表｜详情 + 操作。
//
// 中枢与各板块的挂载点都用它（2026-11-28 记忆中枢重构）：
//   - 板块面板传 base = { sources: ["office"] }（本来源）与自己的操作表；
//   - 中枢传跨来源 / 跨工作区的范围，操作表按来源分派。
// 数据怎么取由挂载方的 load 决定（中枢走只读服务 app.MemoryEntries）；组件不 import
// 任何板块的桥。layout="split" 是列表｜详情两栏，"stacked" 是先列表、选中后看详情。

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Search, X } from "../../gaea/icons";
import { EntryDetail } from "./EntryDetail";
import { EntryList } from "./EntryList";
import { t } from "./i18n";
import { useEntryActions } from "./useEntryActions";
import { useMemoryEntries } from "./useMemoryEntries";
import { entryKeyOf } from "./types";
import type { MemAction, MemEntry, MemFilter, MemLocale, MemPage } from "./types";
import "./memory-browser.css";

export interface MemoryBrowserFilters {
  query?: boolean;
  status?: boolean;
  type?: boolean;
  mode?: boolean;
  persona?: boolean;
}

export interface MemoryBrowserProps {
  /** 稳定的取数函数（模块级或 useCallback），返回一页。 */
  load: (f: MemFilter) => Promise<MemPage>;
  /** 固定范围（来源 / 空间 / 工作区等）：用户改不了的部分。 */
  base?: MemFilter;
  /** 哪些筛选控件显示。缺省：搜索、状态、类型。 */
  filters?: MemoryBrowserFilters;
  /** 操作表：按来源声明一次，这里按条目取。 */
  actions?: (entry: MemEntry) => MemAction[];
  /** 行内编辑器：动作 editor=true 时承接。 */
  renderEditor?: (entry: MemEntry, close: () => void) => ReactNode;
  locale?: MemLocale;
  layout?: "split" | "stacked";
  /** 来源的展示名（缺省用组件词典）。 */
  sourceLabel?: (source: string) => string | undefined;
  /** 列表是否带来源徽章。缺省：base.sources 恰好一个时不带。 */
  showSource?: boolean;
  /** 受控选中；不传则组件自管。 */
  selected?: MemEntry | null;
  onSelectedChange?: (entry: MemEntry | null) => void;
  /** 从外部点名打开一条（检索命中 / 星图节点）。 */
  pendingOpen?: { source: string; id: string } | null;
  /** 点名请求处理完（成功或失败）后通知，挂载方据此清掉请求。 */
  onPendingOpened?: () => void;
  /** 任一操作成功后通知。 */
  onChanged?: () => void;
  emptyHint?: string;
  /** 列表的可访问名称。 */
  label?: string;
  pageSize?: number;
  /** 详情的附加区（按条目）。 */
  extra?: (entry: MemEntry) => ReactNode;
  /** 筛选条右侧的附加控件。 */
  toolbarExtra?: ReactNode;
  /** 没有任何操作时的只读说明（按条目）。 */
  readonlyNote?: (entry: MemEntry) => string | null;
  testId?: string;
}

// 已知运行模式（与后端 memory.modeLabels 一致）；空 = 通用。
const MODE_OPTIONS = ["", "cost", "proposal"] as const;
const TYPE_OPTIONS = ["user", "feedback", "project", "reference"] as const;
const STATUS_OPTIONS = ["active", "pinned", "decaying", "invalid"] as const;
const DEFAULT_PAGE = 200;

function uniquePersonas(entries: MemEntry[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const e of entries) {
    if (e.persona && !seen.has(e.persona)) seen.set(e.persona, e.personaName || e.persona);
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

function statusName(locale: MemLocale, status: string): string {
  switch (status) {
    case "pinned": return t(locale, "stPinned");
    case "decaying": return t(locale, "stDecaying");
    case "invalid": return t(locale, "stInvalid");
    default: return t(locale, "stActive");
  }
}

function typeName(locale: MemLocale, type: string): string {
  switch (type) {
    case "user": return t(locale, "tyUser");
    case "feedback": return t(locale, "tyFeedback");
    case "project": return t(locale, "tyProject");
    default: return t(locale, "tyReference");
  }
}

function modeName(locale: MemLocale, mode: string): string {
  switch (mode) {
    case "cost": return t(locale, "modeCost");
    case "proposal": return t(locale, "modeProposal");
    default: return t(locale, "generalMode");
  }
}

export function MemoryBrowser(p: MemoryBrowserProps) {
  const locale = p.locale ?? "zh";
  const filters: MemoryBrowserFilters = p.filters ?? { query: true, status: true, type: true };
  const pageSize = p.pageSize ?? DEFAULT_PAGE;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [mode, setMode] = useState("");
  const [persona, setPersona] = useState("");
  const [limit, setLimit] = useState(pageSize);

  const base = p.base ?? {};
  // 不 memo：取数钩子按内容指纹判等，这里每次渲染给新对象没关系。
  const filter: MemFilter = {
    ...base,
    ...(query.trim() ? { query: query.trim() } : {}),
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
    ...(mode ? { mode } : {}),
    ...(persona ? { persona } : {}),
    limit,
  };
  const state = useMemoryEntries(p.load, filter);

  // 选中：受控（传了 selected）或自管。
  const [inner, setInner] = useState<MemEntry | null>(null);
  const selected = p.selected !== undefined ? p.selected : inner;
  const selectRef = useRef<(entry: MemEntry | null) => void>(() => undefined);
  selectRef.current = (entry) => {
    setInner(entry);
    p.onSelectedChange?.(entry);
  };

  // 从外部点名打开（检索命中 / 星图节点）：按 id 取一条并选中。
  const pendingCb = useRef(p.onPendingOpened);
  pendingCb.current = p.onPendingOpened;
  useEffect(() => {
    const po = p.pendingOpen;
    if (!po) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => p.load({ sources: [po.source], ids: [po.id], limit: 1 }))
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

  // 从列表里选中的条目，重取后已不在列表（被删 / 被筛掉）→ 收起详情。
  const fromListRef = useRef(false);
  useEffect(() => {
    if (!selected || !fromListRef.current || state.status !== "ready" || state.fetching) return;
    if (!state.entries.some((e) => e.source === selected.source && e.id === selected.id)) {
      fromListRef.current = false;
      selectRef.current(null);
    }
  }, [state.status, state.fetching, state.entries, selected]);

  const handler = useEntryActions(locale, p.onChanged, state.reload);
  const live = useMemo(
    () => (selected ? state.entries.find((e) => e.source === selected.source && e.id === selected.id) ?? selected : null),
    [state.entries, selected],
  );
  const actions = live ? (p.actions?.(live) ?? []) : [];

  // 人格筛选项：没按人格筛时从当前数据取；筛了之后沿用上一份，免得选项塌成一个。
  const personasNow = useMemo(() => uniquePersonas(state.entries), [state.entries]);
  const personasRef = useRef(personasNow);
  if (!persona) personasRef.current = personasNow;

  const stacked = (p.layout ?? "split") === "stacked";
  const showList = !stacked || !live;
  const showDetail = !stacked || !!live;
  const showSource = p.showSource ?? (base.sources?.length ?? 0) !== 1;
  const hasFilter = !!(query.trim() || status || type || mode || persona);
  const clearFilters = () => {
    setQuery("");
    setStatus("");
    setType("");
    setMode("");
    setPersona("");
  };

  return (
    <div className="mb" data-layout={stacked ? "stacked" : "split"} data-testid={p.testId}>
      <div className="mb-toolbar">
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
        {filters.status && !base.status && (
          <select className="mb-select" aria-label={t(locale, "status")} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t(locale, "allStatus")}</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{statusName(locale, s)}</option>
            ))}
          </select>
        )}
        {filters.type && (
          <select className="mb-select" aria-label={t(locale, "type")} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{t(locale, "allTypes")}</option>
            {TYPE_OPTIONS.map((x) => (
              <option key={x} value={x}>{typeName(locale, x)}</option>
            ))}
          </select>
        )}
        {filters.mode && (
          <select className="mb-select" aria-label={t(locale, "mode")} value={mode} onChange={(e) => setMode(e.target.value)}>
            {MODE_OPTIONS.map((m) => (
              <option key={m || "general"} value={m}>{m ? modeName(locale, m) : t(locale, "allModes")}</option>
            ))}
          </select>
        )}
        {filters.persona && personasRef.current.length > 1 && (
          <select className="mb-select" aria-label={t(locale, "persona")} value={persona} onChange={(e) => setPersona(e.target.value)}>
            <option value="">{t(locale, "allPersonas")}</option>
            {personasRef.current.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        )}
        {hasFilter && (
          <button type="button" className="mb-btn mb-btn--ghost" onClick={clearFilters}>
            {t(locale, "clearFilters")}
          </button>
        )}
        {p.toolbarExtra}
      </div>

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
                selectRef.current(entry);
              }}
              showSource={showSource}
              sourceLabel={p.sourceLabel}
              emptyHint={p.emptyHint}
              hasFilter={hasFilter}
              onLoadMore={state.entries.length < state.total ? () => setLimit((v) => v + pageSize) : undefined}
            />
          </section>
        )}
        {showDetail && (
          <section className="mb-col mb-col--detail">
            <EntryDetail
              entry={live}
              locale={locale}
              actions={actions}
              handler={handler}
              renderEditor={p.renderEditor}
              sourceLabel={live ? p.sourceLabel?.(live.source) : undefined}
              readonlyNote={live ? p.readonlyNote?.(live) ?? null : null}
              onBack={stacked ? () => selectRef.current(null) : undefined}
            >
              {live && p.extra?.(live)}
            </EntryDetail>
          </section>
        )}
      </div>
    </div>
  );
}
