// components/memory/EntryBadges.tsx — 记忆条目的归属徽章：来源、状态、模式、归属。
// 徽章一律带文字（不只靠颜色传达信息），颜色只用主题令牌。

import { sourceFallbackLabel, statusLabel, t } from "./i18n";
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

/** 模式徽章：只有带模式标记的条目才显示（「通用」对每条都成立，没有信息量）。 */
export function ModeBadge({ entry, locale }: LocaleProp & { entry: MemEntry }) {
  if (!entry.mode) return null;
  return <span className="mb-badge mb-badge--mode">{entry.modeLabel || t(locale, "generalMode")}</span>;
}

/** 归属徽章：待认领给提示（目录键放在 title 里）；工作区给名称，当前工作区标「当前」；
 *  板块级明说「板块级」。hideCurrent 时当前工作区的条目不挂徽章——单工作区的面板里
 *  每行都写同一个工作区名是噪音。 */
export function WorkspaceBadge({ entry, locale, hideCurrent }: LocaleProp & { entry: MemEntry; hideCurrent?: boolean }) {
  if (entry.workspaceUnknown || entry.level === "unclaimed") {
    return (
      <span className="mb-badge mb-badge--warn" title={entry.workspaceBucket}>
        {t(locale, "unknownWorkspace")}
      </span>
    );
  }
  if (entry.level === "board") {
    return <span className="mb-badge mb-badge--level">{t(locale, "lvBoard")}</span>;
  }
  if (!entry.workspaceName && !entry.workspace) return null;
  if (hideCurrent && entry.workspaceCurrent) return null;
  const current = entry.workspaceCurrent ? ` · ${t(locale, "currentTag")}` : "";
  return (
    <span className="mb-badge" title={entry.workspace}>
      {entry.workspaceName || entry.workspace}
      {current}
    </span>
  );
}

/** 固化标记：小图钉 + 文字（状态徽章已写「已固化」，列表里不重复）。 */
export function PinMark({ entry, locale }: LocaleProp & { entry: MemEntry }) {
  if (!entry.pinned) return null;
  return <span className="mb-badge mb-badge--pin">{t(locale, "stPinned")}</span>;
}

export interface EntryBadgesProps extends LocaleProp {
  entry: MemEntry;
  /** 多来源列表：每行带来源徽章。 */
  showSource?: boolean;
  sourceLabel?: (source: string) => string | undefined;
  /** 活跃态是缺省，列表里不显示；详情里显示。 */
  showActiveStatus?: boolean;
  /** 当前工作区的条目不挂工作区徽章。 */
  hideCurrentWorkspace?: boolean;
}

export function EntryBadges(p: EntryBadgesProps) {
  const { entry, locale } = p;
  const showStatus = entry.status !== "active" || !!p.showActiveStatus;
  return (
    <span className="mb-badges">
      {p.showSource && <SourceBadge source={entry.source} label={p.sourceLabel?.(entry.source)} locale={locale} />}
      {showStatus && <StatusBadge status={entry.status} locale={locale} />}
      <ModeBadge entry={entry} locale={locale} />
      <WorkspaceBadge entry={entry} locale={locale} hideCurrent={p.hideCurrentWorkspace} />
    </span>
  );
}
