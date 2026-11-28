// components/memory/EntryDetail.tsx — 记忆条目详情（检查器）。
//
// 纯展示 + 动作条。操作由挂载方按来源声明一次（actions），这里只负责渲染与
// 转交执行；没有声明操作的来源（中枢里的图文 / 聊天）显示只读说明而不是一排
// 灰按钮。可在中枢的检查器、列表右栏、板块面板里单独使用。

import { type ReactNode } from "react";
import { LeftOutlined } from "@ant-design/icons";
import { AlertCircle, Inbox } from "../../gaea/icons";
import { EntryBadges } from "./EntryBadges";
import { fmtTime, kindLabel, sourceFallbackLabel, spaceLabel, statusLabel, t, typeLabel } from "./i18n";
import { useEntryActions, type EntryActionHandler } from "./useEntryActions";
import type { MemAction, MemEntry, MemLocale } from "./types";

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
  sourceLabel?: string;
  /** 没有任何操作时给用户看的只读说明。 */
  readonlyNote?: string | null;
  /** 堆叠布局下的返回按钮。 */
  onBack?: () => void;
  emptyHint?: string;
  /** 附加区（如聊天来源的情节回放入口）。 */
  children?: ReactNode;
}

function MetaRow({ k, children }: { k: string; children: ReactNode }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>{children}</dd>
    </>
  );
}

export function EntryDetail(p: EntryDetailProps) {
  const { entry, locale } = p;
  const own = useEntryActions(locale, p.onChanged);
  const h = p.handler ?? own;

  if (!entry) {
    return (
      <div className="mb-detail mb-detail--empty">
        <Inbox className="mb-state-icon" aria-hidden="true" />
        <strong className="mb-state-title">{t(locale, "detailEmptyTitle")}</strong>
        <span className="mb-state-text">{p.emptyHint ?? t(locale, "detailEmptyHint")}</span>
      </div>
    );
  }

  const sameEntry = h.editing?.source === entry.source && h.editing?.id === entry.id;
  if (sameEntry && p.renderEditor) {
    return <div className="mb-detail mb-detail--editing">{p.renderEditor(entry, h.closeEditor)}</div>;
  }

  const type = typeLabel(locale, entry.type);
  const kind = kindLabel(locale, entry.kind);
  const tags = (entry.tags ?? []).filter(Boolean);
  const all = (p.actions ?? []).filter((a) => !a.editor || !!p.renderEditor);
  const normal = all.filter((a) => !a.danger);
  const danger = all.filter((a) => a.danger);
  const renderAction = (a: MemAction) => (
    <button
      key={a.id}
      type="button"
      className={a.danger ? "mb-btn mb-btn--danger mb-btn--spaced" : "mb-btn"}
      disabled={a.disabled || h.busyId !== null}
      title={a.disabled ? a.reason || undefined : undefined}
      onClick={() => h.trigger(a, entry)}
    >
      {a.label}
    </button>
  );

  return (
    <article className="mb-detail" aria-busy={h.busyId !== null}>
      <header className="mb-detail-head">
        {p.onBack && (
          <button type="button" className="mb-icon-btn" aria-label={t(locale, "backToList")} onClick={p.onBack}>
            <LeftOutlined aria-hidden="true" />
          </button>
        )}
        <span className="mb-kicker">{p.sourceLabel ?? sourceFallbackLabel(locale, entry.source)}</span>
        <span className="mb-mono mb-detail-id" title={entry.id}>{entry.id}</span>
      </header>
      <h3 className="mb-detail-title">{entry.title || entry.id}</h3>
      <div className="mb-detail-badges">
        <EntryBadges entry={entry} locale={locale} showActiveStatus />
        {type && <span className="mb-badge">{type}</span>}
        {kind && <span className="mb-badge">{kind}</span>}
        {entry.personaName && <span className="mb-badge">{entry.personaName}</span>}
      </div>

      {all.length > 0 && (
        <div className="mb-detail-actions" role="group" aria-label={t(locale, "actions")}>
          {normal.map(renderAction)}
          {danger.map(renderAction)}
        </div>
      )}
      {all.length === 0 && p.readonlyNote && <p className="mb-readonly">{p.readonlyNote}</p>}
      {h.error && (
        <p className="mb-error" role="alert">
          <AlertCircle aria-hidden="true" />
          {h.error}
        </p>
      )}

      {(entry.body || entry.summary) && (
        <div className="mb-detail-body">
          {entry.body || entry.summary}
        </div>
      )}

      <dl className="mb-meta">
        {(entry.workspace || entry.workspaceUnknown) && (
          <MetaRow k={t(locale, "workspace")}>
            {entry.workspaceUnknown
              ? `${t(locale, "unknownWorkspace")}（${entry.workspaceBucket ?? ""}）`
              : entry.workspaceName || entry.workspace}
            {entry.workspaceCurrent ? ` · ${t(locale, "currentTag")}` : ""}
          </MetaRow>
        )}
        <MetaRow k={t(locale, "status")}>
          {statusLabel(locale, entry.status)}
          {/* 「共享」对画像每条都成立，不进状态行。 */}
          {entry.space && entry.space !== "shared" ? ` · ${spaceLabel(locale, entry.space)}` : ""}
        </MetaRow>
        {entry.mode && <MetaRow k={t(locale, "mode")}>{entry.modeLabel || t(locale, "generalMode")}</MetaRow>}
        {tags.length > 0 && <MetaRow k={t(locale, "tags")}>{tags.join(" · ")}</MetaRow>}
        {entry.domain && (
          <MetaRow k={t(locale, "domain")}>
            {entry.domain}
            {entry.subcategory ? ` / ${entry.subcategory}` : ""}
          </MetaRow>
        )}
        {(entry.sourceSession || entry.sourceMessage) && (
          <MetaRow k={t(locale, "provenance")}>
            {entry.sourceSession || "—"}
            {entry.sourceMessage ? ` · ${entry.sourceMessage}` : ""}
          </MetaRow>
        )}
        {entry.createdAt && <MetaRow k={t(locale, "createdAt")}>{fmtTime(entry.createdAt, locale)}</MetaRow>}
        {entry.updatedAt && <MetaRow k={t(locale, "updatedAt")}>{fmtTime(entry.updatedAt, locale)}</MetaRow>}
        {entry.lastUsedAt && <MetaRow k={t(locale, "lastUsedAt")}>{fmtTime(entry.lastUsedAt, locale)}</MetaRow>}
        {entry.archivedAt && <MetaRow k={t(locale, "archivedAt")}>{fmtTime(entry.archivedAt, locale)}</MetaRow>}
      </dl>
      {p.children}
    </article>
  );
}
