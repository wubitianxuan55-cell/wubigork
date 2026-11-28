// components/memory/EntryList.tsx — 记忆条目列表（键盘可达）。
//
// 四态分明：加载 / 空（「没有符合条件」与「这里还没有」是两句不同的话）/ 失败
// （原文 + 重试）/ 就绪。方向键在行间移动焦点，Enter 或空格选中。

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw } from "../../gaea/icons";
import { EntryBadges } from "./EntryBadges";
import { t } from "./i18n";
import { entryKeyOf } from "./types";
import type { MemEntriesState, MemEntry, MemLocale } from "./types";

export interface EntryListProps {
  state: MemEntriesState;
  selectedKey: string | null;
  onSelect: (entry: MemEntry) => void;
  locale?: MemLocale;
  /** 多来源列表：每行带来源徽章。 */
  showSource?: boolean;
  sourceLabel?: (source: string) => string | undefined;
  /** 列表的可访问名称。 */
  label?: string;
  /** 空态文案；缺省按有没有筛选条件二选一。 */
  emptyHint?: string;
  hasFilter?: boolean;
  /** 服务端还有更多：给「再显示」按钮。 */
  onLoadMore?: () => void;
  footerExtra?: ReactNode;
}

function State(props: { tone?: "error"; icon: ReactNode; title?: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className={`mb-state${props.tone === "error" ? " mb-state--error" : ""}`} role={props.tone === "error" ? "alert" : "status"}>
      <span className="mb-state-icon" aria-hidden="true">{props.icon}</span>
      {props.title && <strong className="mb-state-title">{props.title}</strong>}
      {props.text && <span className="mb-state-text">{props.text}</span>}
      {props.action}
    </div>
  );
}

export function EntryList(p: EntryListProps) {
  const { state, locale } = p;
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (state.status === "loading") {
    return <State icon={<Loader2 className="mb-spin" aria-hidden="true" />} text={t(locale, "loading")} />;
  }
  if (state.status === "error") {
    return (
      <State
        tone="error"
        icon={<AlertCircle aria-hidden="true" />}
        title={t(locale, "errorTitle")}
        text={state.error}
        action={(
          <button type="button" className="mb-btn" onClick={state.reload}>
            <RefreshCw aria-hidden="true" />
            {t(locale, "retry")}
          </button>
        )}
      />
    );
  }
  if (state.entries.length === 0) {
    return <State icon={<Inbox aria-hidden="true" />} text={p.emptyHint ?? t(locale, p.hasFilter ? "emptyFiltered" : "emptyPlain")} />;
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = rowRefs.current.filter((el): el is HTMLButtonElement => el !== null);
    const idx = rows.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (e.key === "ArrowDown") next = Math.min(rows.length - 1, idx + 1);
    else if (e.key === "ArrowUp") next = Math.max(0, idx - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = rows.length - 1;
    if (next < 0) return;
    e.preventDefault();
    rows[next]?.focus();
  };

  return (
    <div className="mb-list-wrap">
      <div
        className="mb-list"
        role="listbox"
        aria-label={p.label ?? t(locale, "listLabel")}
        aria-busy={state.fetching}
        onKeyDown={onKeyDown}
      >
        {state.entries.map((entry, i) => {
          const key = entryKeyOf(entry);
          const selected = key === p.selectedKey;
          return (
            <button
              key={key}
              ref={(el) => {
                rowRefs.current[i] = el;
              }}
              type="button"
              role="option"
              aria-selected={selected}
              tabIndex={selected || (!p.selectedKey && i === 0) ? 0 : -1}
              className="mb-row"
              onClick={() => p.onSelect(entry)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  p.onSelect(entry);
                }
              }}
            >
              <span className="mb-row-title">{entry.title || entry.id}</span>
              {entry.summary && <span className="mb-row-summary">{entry.summary}</span>}
              <EntryBadges entry={entry} locale={locale} showSource={p.showSource} sourceLabel={p.sourceLabel} />
            </button>
          );
        })}
      </div>
      <div className="mb-list-foot">
        <span className="mb-count">{t(locale, "showing", { shown: state.entries.length, total: state.total })}</span>
        {state.fetching && <span className="mb-count mb-count--busy">{t(locale, "refreshing")}</span>}
        {p.onLoadMore && state.entries.length < state.total && (
          <button type="button" className="mb-btn mb-btn--ghost" onClick={p.onLoadMore}>
            {t(locale, "loadMore", { more: state.total - state.entries.length })}
          </button>
        )}
        {p.footerExtra}
      </div>
    </div>
  );
}
