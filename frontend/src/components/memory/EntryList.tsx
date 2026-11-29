// components/memory/EntryList.tsx — 记忆卡流（键盘可达）。
//
// 每条记忆是一张念卡，不是表格行：标题、摘要钩子、一行人话的来路（板块 · 工作区 ·
// 模式），左侧一条板块色细线。状态靠形态表达：固化带图钉、失效虚线褪色、回收整体
// 淡下去——不再挂一排徽章。四态分明：加载 / 空（「没有符合条件」与「这里还没有」
// 是两句不同的话）/ 失败（原文 + 重试）/ 就绪。方向键在卡间移动焦点，Enter 或空格选中。
// 每张卡行尾有一个删除图标（2026-11-29 用户反馈「记忆面板没有删除按钮」：删除不能
// 只有先点开笔记卡才找得到）。图标是卡片的兄弟节点——按钮里不能再套按钮。

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { AlertCircle, Inbox, Loader2, Pencil, RefreshCw, Trash2 } from "../../gaea/icons";
import { t } from "./i18n";
import { entryKeyOf } from "./types";
import type { MemEntriesState, MemEntry, MemLocale } from "./types";

export interface EntryListProps {
  state: MemEntriesState;
  selectedKey: string | null;
  onSelect: (entry: MemEntry) => void;
  locale?: MemLocale;
  /** 行尾删除图标点了之后做什么（挂载方接操作表里的「删除」：进回收站，可恢复）。
   *  不传 = 这一处列表不给删除入口（只读挂载）。回收站里和旧版本不给图标。 */
  onDelete?: (entry: MemEntry) => void;
  /** 这一条给不给删除图标（挂载方按操作表判断：这条有没有「删除」动作）。缺省都给。 */
  canDelete?: (entry: MemEntry) => boolean;
  /** 卡片上的编辑入口：直接打开这一条的行内编辑器。 */
  onEdit?: (entry: MemEntry) => void;
  /** 这一条给不给编辑图标（只有当前可写且未回收的条目有 editor 动作）。 */
  canEdit?: (entry: MemEntry) => boolean;
  /** 批量选择状态；不传 = 不显示选择框。 */
  checkedKeys?: Set<string>;
  onToggleChecked?: (entry: MemEntry) => void;
  checkedAll?: boolean;
  onToggleAll?: () => void;
  /** 多板块列表：每张卡写明板块。 */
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
  /** 当前工作区的条目不写工作区名。 */
  hideCurrentWorkspace?: boolean;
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

/** 卡片的一行来路：只写有信息量的那几项。 */
function originLine(locale: MemLocale | undefined, e: MemEntry, p: EntryListProps): string {
  const parts: string[] = [];
  if (p.showSource) parts.push(p.sourceLabel?.(e.source) ?? e.source);
  if (e.workspaceUnknown || e.level === "unclaimed") parts.push(t(locale, "lvUnclaimed"));
  else if (e.level === "board" && !p.hideCurrentWorkspace) parts.push(t(locale, "lvBoard"));
  else if (e.level !== "board" && !(p.hideCurrentWorkspace && e.workspaceCurrent)) parts.push(e.workspaceName || e.workspace || "");
  if (e.mode) parts.push(e.modeLabel || t(locale, "generalMode"));
  if (e.status === "invalid") parts.push(t(locale, "stInvalid"));
  else if (e.status === "archived") parts.push(t(locale, "stArchived"));
  else if (e.status === "history") parts.push(t(locale, "stHistory"));
  return parts.filter(Boolean).join(" · ");
}

export function EntryList(p: EntryListProps) {
  const { state, locale } = p;
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (state.status === "loading") {
    return (
      <div className="mb-state mb-state--loading" role="status">
        <span className="mb-state-icon"><Loader2 className="mb-spin" aria-hidden="true" /></span>
        <span className="mb-state-text">{t(locale, "loading")}</span>
        <div className="mb-skeleton" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <span key={n} className="mb-skeleton-row">
              <i />
              <b />
              <em />
            </span>
          ))}
        </div>
      </div>
    );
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
    return (
      <State
        icon={(
          <span className="mb-empty-mark">
            <Inbox aria-hidden="true" />
          </span>
        )}
        text={p.emptyHint ?? t(locale, p.hasFilter ? "emptyFiltered" : "emptyPlain")}
      />
    );
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = rowRefs.current.filter((el): el is HTMLButtonElement => el !== null);
    // 焦点在行尾的删除图标上时，按它所在的那一行算（方向键照常在卡间走）。
    const active = document.activeElement as HTMLElement | null;
    const activeRow = active?.classList.contains("mb-card") ? active : (active?.closest(".mb-card-wrap")?.querySelector(".mb-card") as HTMLElement | null);
    const idx = rows.indexOf(activeRow as HTMLButtonElement);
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
      <div className="mb-list-head">
        <span>{t(locale, "listLabel")}</span>
        <span className="mb-list-meta">
          {p.checkedKeys && p.onToggleAll && (
            <label className="mb-check-all">
              <input
                type="checkbox"
                checked={p.checkedAll === true}
                onChange={p.onToggleAll}
                aria-label={t(locale, "selectAllEntries")}
              />
              {t(locale, "selectAll")}
            </label>
          )}
          <span>{t(locale, "countAll", { total: state.total })}</span>
        </span>
      </div>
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
          const checked = !!p.checkedKeys?.has(key);
          const origin = originLine(locale, entry, p);
          const deletable = !!p.onDelete && entry.status !== "archived" && entry.status !== "history" && (!p.canDelete || p.canDelete(entry));
          const editable = !!p.onEdit && (!p.canEdit || p.canEdit(entry));
          return (
            <div key={key} role="none" className={`mb-card-wrap${selected ? " is-selected" : ""}${checked ? " is-checked" : ""}`}>
            {p.checkedKeys && p.onToggleChecked && (
              <input
                type="checkbox"
                className="mb-card-check"
                checked={checked}
                onChange={() => p.onToggleChecked?.(entry)}
                aria-label={`${t(locale, "selectEntry")}：${entry.title || entry.id}`}
              />
            )}
            <button
              ref={(el) => {
                rowRefs.current[i] = el;
              }}
              type="button"
              role="option"
              aria-selected={selected}
              tabIndex={selected || (!p.selectedKey && i === 0) ? 0 : -1}
              className={`mb-card${selected ? " is-selected" : ""}${entry.status === "invalid" ? " is-invalid" : ""}${entry.status === "archived" || entry.status === "history" ? " is-faded" : ""}`}
              data-board={entry.source}
              data-status={entry.status}
              onClick={() => p.onSelect(entry)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  p.onSelect(entry);
                }
              }}
            >
              <span className="mb-card-index" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <span className="mb-card-thread" aria-hidden="true" />
              <span className="mb-card-main">
                <span className="mb-card-title">
                  {entry.pinned && <i className="mb-card-pin" title={t(locale, "stPinned")} aria-label={t(locale, "stPinned")} />}
                  {entry.title || entry.id}
                </span>
                {entry.summary && <span className="mb-card-summary">{entry.summary}</span>}
                {origin && <span className="mb-card-origin">{origin}</span>}
              </span>
            </button>
            {(editable || deletable) && (
              <span className="mb-card-actions">
                {editable && (
                  <button
                    type="button"
                    className="mb-card-action mb-card-edit"
                    aria-label={`${t(locale, "edit")}：${entry.title || entry.id}`}
                    title={t(locale, "edit")}
                    data-testid="mem-card-edit"
                    onClick={(e) => {
                      e.stopPropagation();
                      p.onEdit?.(entry);
                    }}
                  >
                    <Pencil size={13} aria-hidden="true" />
                  </button>
                )}
                {deletable && (
                  <button
                    type="button"
                    className="mb-card-action mb-card-del"
                    aria-label={`${t(locale, "deleteEntry")}：${entry.title || entry.id}`}
                    title={t(locale, "actDeleteHint")}
                    data-testid="mem-card-delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      p.onDelete?.(entry);
                    }}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                )}
              </span>
            )}
            </div>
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
