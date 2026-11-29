// components/memory/EntryDetail.tsx — 记忆的笔记卡（读它，不是查它）。
//
// 标题、一句钩子、正文当文章读（挂载方可传 Markdown 渲染器）；来路压成一行人话
// （板块 · 工作区 · 模式 / 用过几次、最近一次、怎么来的），不再是键值表。操作是
// 安静的文字钮：常用动作一排，彻底删除收在「更多」里。补话（失效原因）走弹窗。
// 可在中枢的悬浮卡、板块面板的右栏里单独使用。

import { useEffect, useState, type ReactNode } from "react";
import { Input, Modal } from "antd";
import { LeftOutlined } from "@ant-design/icons";
import { AlertCircle } from "../../gaea/icons";
import { fmtTime, modeLabel, originLabel, sourceFallbackLabel, statusLabel, t } from "./i18n";
import { useEntryActions, type EntryActionHandler } from "./useEntryActions";
import type { MemAction, MemEntry, MemLocale } from "./types";
import { sameEntry } from "./types";

export interface EntryDetailProps {
  entry: MemEntry | null;
  locale?: MemLocale;
  /** 这条记忆支持的操作（按来源声明一次的操作表）。 */
  actions?: MemAction[];
  /** 与列表共用执行状态时由挂载方提供；缺省组件内部自管。 */
  handler?: EntryActionHandler;
  onChanged?: () => void;
  /** 行内编辑器：动作 editor=true 时承接。 */
  renderEditor?: (entry: MemEntry, close: () => void) => ReactNode;
  /** 正文渲染器（各板块自己的 Markdown 件）；不传按纯文本预排版显示。 */
  renderMarkdown?: (text: string) => ReactNode;
  sourceLabel?: string;
  /** 没有任何操作时给用户看的只读说明。 */
  readonlyNote?: string | null;
  /** 返回列表（窄容器单栏态）。 */
  onBack?: () => void;
  emptyHint?: string;
  /** 附加区（旧版本、相近记忆等）。 */
  children?: ReactNode;
  /** 关闭按钮（悬浮卡）。 */
  onClose?: () => void;
}

/** 来路一行：板块 · 工作区 · 模式。挂载方给了板块展示名就用它（多板块的挂载点）。 */
function whereLine(locale: MemLocale | undefined, entry: MemEntry, label?: string): string {
  const parts: string[] = [label ?? sourceFallbackLabel(locale, entry.source)];
  if (entry.workspaceUnknown || entry.level === "unclaimed") {
    parts.push(t(locale, "lvUnclaimed"));
    if (entry.workspaceBucket) parts.push(entry.workspaceBucket);
  } else if (entry.level === "board") {
    parts.push(t(locale, "lvBoard"));
  } else {
    parts.push(`${entry.workspaceName || entry.workspace || t(locale, "lvWorkspace")}${entry.workspaceCurrent ? ` · ${t(locale, "currentTag")}` : ""}`);
  }
  if (entry.mode) parts.push(entry.modeLabel || modeLabel(locale, entry.mode));
  return parts.filter(Boolean).join(" · ");
}

/** 行迹一行：用过几次、最近一次、怎么来的。 */
function traceLine(locale: MemLocale | undefined, entry: MemEntry): string {
  const parts: string[] = [t(locale, "useCount", { n: entry.useCount ?? 0 })];
  if (entry.lastUsedAt) parts.push(`${t(locale, "lastUsedAt")} ${fmtTime(entry.lastUsedAt, locale)}`);
  const og = originLabel(locale, entry.origin);
  if (og) parts.push(og);
  if (entry.sourceSession) parts.push(entry.sourceSession);
  return parts.join(" · ");
}

/** ActionPrompt 是「需要用户补一句话」的动作的输入弹窗（失效原因）。 */
export function ActionPrompt({ h, locale }: { h: EntryActionHandler; locale: MemLocale | undefined }) {
  const p = h.prompting;
  const [value, setValue] = useState("");
  useEffect(() => {
    if (p) setValue("");
  }, [p]);
  if (!p) return null;
  const empty = !!p.action.prompt?.required && !value.trim();
  const title = p.action.prompt?.title ?? p.action.label;
  return (
    <Modal
      open
      title={title}
      okText={t(locale, "confirmOk")}
      cancelText={t(locale, "confirmCancel")}
      okButtonProps={{ danger: true, disabled: empty }}
      confirmLoading={h.busyId !== null}
      onOk={() => h.submitPrompt(value)}
      onCancel={h.cancelPrompt}
      destroyOnClose
    >
      <p className="mb-prompt-target">{p.entry.title || p.entry.id}</p>
      <Input.TextArea
        autoSize={{ minRows: 2, maxRows: 5 }}
        placeholder={p.action.prompt?.placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onPressEnter={(e) => {
          if (!e.shiftKey && !empty) {
            e.preventDefault();
            h.submitPrompt(value);
          }
        }}
        aria-label={title}
        autoFocus
      />
    </Modal>
  );
}

export function EntryDetail(p: EntryDetailProps) {
  const { entry, locale } = p;
  const own = useEntryActions(locale, p.onChanged);
  const h = p.handler ?? own;

  if (!entry) {
    return (
      <div className="mb-detail mb-detail--empty">
        <div className="mb-empty-desk" aria-hidden="true">
          <span />
          <span />
          <i />
        </div>
        <strong className="mb-state-title">{t(locale, "detailEmptyTitle")}</strong>
        <span className="mb-state-text">{p.emptyHint ?? t(locale, "detailEmptyHint")}</span>
      </div>
    );
  }

  if (sameEntry(h.editing, entry) && p.renderEditor) {
    return <div className="mb-detail mb-detail--editing">{p.renderEditor(entry, h.closeEditor)}</div>;
  }

  const tags = (entry.tags ?? []).filter(Boolean);
  const all = (p.actions ?? []).filter((a) => !a.editor || !!p.renderEditor);
  // 回收站里的条目：危险动作（彻底删除）直接摆出来——这里本来就是在处理「要不要删」，
  // 再收进「更多」等于没有（2026-11-29 用户反馈）。其余条目的彻底删除仍收在「更多」里，
  // 防误点：在用的条目先走「删除」进回收站。
  const inRecycleBin = entry.status === "archived";
  const normal = all.filter((a) => !a.danger || inRecycleBin);
  const danger = all.filter((a) => a.danger && !inRecycleBin);
  const renderAction = (a: MemAction) => (
    <button
      key={a.id}
      type="button"
      className={a.danger ? "mb-act mb-act--danger" : "mb-act"}
      disabled={a.disabled || h.busyId !== null}
      title={a.disabled ? a.reason || undefined : undefined}
      onClick={() => h.trigger(a, entry)}
    >
      {a.label}
    </button>
  );
  const where = whereLine(locale, entry, p.sourceLabel);
  const trace = traceLine(locale, entry);
  const showStatus = entry.status !== "active";

  return (
    <article className="mb-note" aria-busy={h.busyId !== null} data-source={entry.source} data-testid="mem-note">
      <header className="mb-note-head">
        {p.onBack && (
          <button type="button" className="mb-icon-btn mb-back" aria-label={t(locale, "backToList")} onClick={p.onBack}>
            <LeftOutlined aria-hidden="true" />
          </button>
        )}
        <span className="mb-note-where">{where}</span>
        {p.onClose && (
          <button type="button" className="mb-icon-btn" aria-label={t(locale, "close")} onClick={p.onClose}>
            <CloseGlyph />
          </button>
        )}
      </header>
      <h3 className="mb-note-title">{entry.title || entry.id}</h3>
      {entry.summary && entry.summary !== entry.title && <p className="mb-note-hook">{entry.summary}</p>}

      {all.length > 0 && (
        <div className="mb-note-actions" role="group" aria-label={t(locale, "actions")}>
          {normal.map(renderAction)}
          {danger.length > 0 && (
            <details className="mb-more">
              <summary aria-label={t(locale, "moreOptions")}>{t(locale, "more")}</summary>
              <span className="mb-more-body">{danger.map(renderAction)}</span>
            </details>
          )}
        </div>
      )}
      {all.length === 0 && p.readonlyNote && <p className="mb-readonly">{p.readonlyNote}</p>}
      {h.error && (
        <p className="mb-error" role="alert">
          <AlertCircle aria-hidden="true" />
          {h.error}
        </p>
      )}
      <ActionPrompt h={h} locale={locale} />

      {entry.status === "invalid" && (
        <p className="mb-notice mb-notice--invalid">
          <AlertCircle aria-hidden="true" />
          {statusLabel(locale, entry.status)}
          {entry.invalidReason ? `：${entry.invalidReason}` : ""}
          {entry.supersededBy ? ` · ${t(locale, "supersededBy")} ${entry.supersededBy}` : ""}
        </p>
      )}

      <div className="mb-note-body">
        {entry.body
          ? (p.renderMarkdown ? p.renderMarkdown(entry.body) : <span className="mb-note-plain">{entry.body}</span>)
          : entry.summary || <span className="mb-note-empty">{t(locale, "detailEmptyHint")}</span>}
      </div>

      <footer className="mb-note-foot">
        {tags.length > 0 && <p className="mb-note-tags">{tags.map((x) => <span key={x}>{x}</span>)}</p>}
        <p className="mb-note-trace">
          <span className="mb-mono mb-note-id" title={entry.id}>{entry.id}</span>
          {showStatus && <span data-status={entry.status}>{statusLabel(locale, entry.status)}</span>}
          <span>{trace}</span>
          {entry.createdAt && <span>{t(locale, "createdAt")} {fmtTime(entry.createdAt, locale)}</span>}
          {entry.updatedAt && entry.updatedAt !== entry.createdAt && <span>{t(locale, "updatedAt")} {fmtTime(entry.updatedAt, locale)}</span>}
          {entry.invalidAt && <span>{t(locale, "invalidAt")} {fmtTime(entry.invalidAt, locale)}</span>}
          {entry.archivedAt && <span>{t(locale, "archivedAt")} {fmtTime(entry.archivedAt, locale)}</span>}
        </p>
      </footer>
      {p.children}
    </article>
  );
}

function CloseGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
