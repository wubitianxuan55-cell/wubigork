// components/memory/EntryBadges.tsx — 记忆条目的归属徽章：来源、状态、模式、空间、
// 工作区。徽章一律带文字（不只靠颜色传达信息），颜色只用主题令牌。

import { spaceLabel, sourceFallbackLabel, statusLabel, t } from "./i18n";
import type { MemEntry, MemLocale } from "./types";

interface LocaleProp {
  locale?: MemLocale;
}

export function SourceBadge({ source, label, locale }: LocaleProp & { source: string; label?: string }) {
  return (
    <span className="mb-badge mb-badge--source" data-source={source}>
      <i className="mb-dot" aria-hidden="true" />
      {label || sourceFallbackLabel(locale, source)}
    </span>
  );
}

export function StatusBadge({ status, locale }: LocaleProp & { status: string }) {
  return (
    <span className="mb-badge mb-badge--status" data-status={status}>
      {statusLabel(locale, status)}
    </span>
  );
}

function SpaceBadge({ space, locale }: LocaleProp & { space: string }) {
  return <span className="mb-badge">{spaceLabel(locale, space)}</span>;
}

/** 模式徽章：只有带模式标记的条目才显示（「通用」对每条都成立，没有信息量）。 */
export function ModeBadge({ entry, locale }: LocaleProp & { entry: MemEntry }) {
  if (!entry.mode) return null;
  return <span className="mb-badge mb-badge--mode">{entry.modeLabel || t(locale, "generalMode")}</span>;
}

/** 工作区徽章：对不回已知工作区的桶只给提示，桶键放在 title 里。 */
export function WorkspaceBadge({ entry, locale }: LocaleProp & { entry: MemEntry }) {
  if (entry.workspaceUnknown) {
    return (
      <span className="mb-badge mb-badge--warn" title={entry.workspaceBucket}>
        {t(locale, "unknownWorkspace")}
      </span>
    );
  }
  if (!entry.workspaceName && !entry.workspace) return null;
  const current = entry.workspaceCurrent ? ` · ${t(locale, "currentTag")}` : "";
  return (
    <span className="mb-badge" title={entry.workspace}>
      {entry.workspaceName || entry.workspace}
      {current}
    </span>
  );
}

/** 办公库里落在乐园空间的条目要显式标出——这是双空间隔离在界面上的可见面。 */
export function SpaceTagIfNeeded({ entry, locale }: LocaleProp & { entry: MemEntry }) {
  if (entry.source !== "office" || entry.space !== "play") return null;
  return <SpaceBadge space={entry.space} locale={locale} />;
}

export interface EntryBadgesProps extends LocaleProp {
  entry: MemEntry;
  /** 多来源列表：每行带来源徽章。 */
  showSource?: boolean;
  sourceLabel?: (source: string) => string | undefined;
  /** 活跃态是缺省，列表里不显示；详情里显示。 */
  showActiveStatus?: boolean;
}

export function EntryBadges(p: EntryBadgesProps) {
  const { entry, locale } = p;
  const showStatus = entry.status !== "active" || !!p.showActiveStatus;
  return (
    <span className="mb-badges">
      {p.showSource && <SourceBadge source={entry.source} label={p.sourceLabel?.(entry.source)} locale={locale} />}
      {showStatus && <StatusBadge status={entry.status} locale={locale} />}
      <ModeBadge entry={entry} locale={locale} />
      <WorkspaceBadge entry={entry} locale={locale} />
      <SpaceTagIfNeeded entry={entry} locale={locale} />
    </span>
  );
}
