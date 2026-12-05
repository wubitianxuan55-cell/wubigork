// DeliverablesPanel 拆分——单条产物行（P3 结构版2 次批巨文件拆分）。
// 内容自 DeliverablesPanel.tsx 原文件产物列表行整体迁出，逐字节照搬；行为零变化
// （含 data-testid / v4.28 B1 时间线 / v4.31 A1 单版本入口 / v4.32 徽标细化 / A1 验收闭环）。
import { Fragment } from "react";
import { Dropdown } from "antd";
import type { MenuProps } from "antd";
import { MoreOutlined } from "@ant-design/icons";
import { AlertCircle, CheckCircle, Copy, ExternalLink, FileText, FolderTree, ListTree, MessageSquare, RefreshCw, Rollback, Sparkles } from "../../icons";
import { app } from "../../lib/bridge";
import { backendTurnOf } from "../../lib/deliverablesTurn";
import type { JournalChangeRecord } from "../../lib/types";
import type { DeliverableAcceptance } from "../../lib/deliverableStatus";
import { fileBadge, fileCardKind } from "../../lib/fileCard";
import { normalizeVersionPath } from "../../lib/versionTimeline";
import { useT } from "../../lib/i18n";
import { FileThumb } from "../FileThumb";
import { VersionTimeline } from "../VersionTimeline";
import { baseName, extOf, fmtRegistryTime } from "./shared";

// 产物行：名称按钮（新/已更新/验收徽标）+ 版本时间线入口 + 行内操作位
// （定位消息/树中定位/复制/外部打开/定位/验收标记）。
export function DeliverableRow({
  item, fresh, updated, accept, accAvailable, journal, groupedVersions, timelinePath,
  registryUpdatedAt,
  onOpen, onCopyPath, onLocateSource, onRevealInTree, onToggleTimeline,
  onApplyAcceptance, onRestoreVersion,
}: {
  item: { path: string; turn?: number; versions?: number };
  fresh: boolean;
  updated: boolean;
  accept: DeliverableAcceptance;
  accAvailable: boolean;
  journal: JournalChangeRecord[] | null;
  groupedVersions: Map<string, JournalChangeRecord[]>;
  timelinePath: string | null;
  registryUpdatedAt?: number;
  onOpen: (path: string) => void;
  onCopyPath: (path: string) => void;
  onLocateSource?: (turn: number) => void;
  onRevealInTree?: (path: string) => void;
  onToggleTimeline: (normPath: string) => void;
  onApplyAcceptance: (path: string, status: DeliverableAcceptance) => void;
  onRestoreVersion: (r: JournalChangeRecord) => void;
}) {
  const t = useT();
  const { path, turn, versions } = item;
  const ext = extOf(path);
  const kind = fileCardKind(path);
  // v4.28 B1：时间线展开 key 用归一化路径（与 JournalList target 对齐）
  const normPath = normalizeVersionPath(path);
  // v4.28 B1：vN 次数徽标——versions>1 才显示次数（>1 显示版本徽标与步进器）。
  const rev = versions && versions > 1 ? versions : undefined;
  // v4.31 A1：单版本入口——versions≤1 但该路径在 journal 分组（由
  // GaeaJournalList(200) 折叠、只留有 baselinePath 的卡）中存在条目时，
  // 同样渲染时间线入口徽标（收 v4.28 欠账「单版本无入口」）。
  const journalEntry = groupedVersions.has(normPath);
  // v4.32：单版本「版本」徽标 title 带快照数（收 v4.31 欠账「静态文案」）；
  // 快照数取不到（理论上 journalEntry 为真必有 ≥1 条）回落原静态文案。
  const snapshotCount = groupedVersions.get(normPath)?.length;
  const badgeTitle = rev
    ? t("deliverPanel.badgeUpdated", { n: rev })
    : snapshotCount
      ? t("deliverPanel.badgeSnapshots", { n: snapshotCount })
      : t("deliverPanel.badgeHistory");
  const timelineOpen = timelinePath === normPath;
  const actionItems: NonNullable<MenuProps["items"]> = [];
  if (turn != null && onLocateSource) {
    actionItems.push({
      key: "source",
      icon: <MessageSquare size={12} aria-hidden />,
      label: t("deliverPanel.locateMessage"),
    });
  }
  if (onRevealInTree) {
    actionItems.push({
      key: "tree",
      icon: <ListTree size={12} aria-hidden />,
      label: t("deliverPanel.revealTree"),
    });
  }
  if (actionItems.length > 0) actionItems.push({ type: "divider" });
  actionItems.push(
    {
      key: "copy",
      icon: <Copy size={12} aria-hidden />,
      label: t("deliver.copyPath"),
    },
    {
      key: "external",
      icon: <ExternalLink size={12} aria-hidden />,
      label: t("deliver.openExternal"),
    },
    {
      key: "reveal",
      icon: <FolderTree size={12} aria-hidden />,
      label: t("deliver.reveal"),
    },
  );
  if (accAvailable) {
    actionItems.push({ type: "divider" });
    if (accept === "open") {
      actionItems.push(
        {
          key: "accept-confirm",
          icon: <CheckCircle size={12} aria-hidden />,
          label: t("accept.confirmAction"),
        },
        {
          key: "accept-redo",
          icon: <AlertCircle size={12} aria-hidden />,
          label: t("accept.redoAction"),
        },
      );
    } else {
      actionItems.push({
        key: "accept-reopen",
        icon: <RefreshCw size={12} aria-hidden />,
        label: t("accept.reopenAction"),
      });
    }
  }
  const onAction: MenuProps["onClick"] = ({ key }) => {
    switch (key) {
      case "source":
        if (turn != null) onLocateSource?.(turn);
        break;
      case "tree":
        onRevealInTree?.(path);
        break;
      case "copy":
        onCopyPath(path);
        break;
      case "external":
        void app.OpenWorkspacePath(path).catch(() => {});
        break;
      case "reveal":
        void app.RevealWorkspacePath(path).catch(() => {});
        break;
      case "accept-confirm":
        onApplyAcceptance(path, "confirmed");
        break;
      case "accept-redo":
        onApplyAcceptance(path, "redo");
        break;
      case "accept-reopen":
        onApplyAcceptance(path, "open");
        break;
    }
  };

  return (
    <Fragment>
      <div
        className="office-file-card office-file-card--panel group"
        data-kind={kind}
        data-fresh={fresh ? "true" : undefined}
      >
        {kind === "image" ? (
          <span className="office-deliverable-panel__thumb" aria-hidden>
            <FileThumb path={path} ext={ext} imgClassName="w-6 h-6 object-cover rounded-[4px]" />
          </span>
        ) : (
          <span className="office-file-card__badge" aria-hidden>
            {fileBadge(path, kind)}
          </span>
        )}
        <button
          type="button"
          onClick={() => onOpen(path)}
          title={t("msg.clickPreview", { path })}
          className="office-deliverable-panel__open"
        >
          <span className="office-deliverable-panel__title-row">
            <span className="office-file-card__name">
              {baseName(path)}
            </span>
            {fresh && (
              <span
                className="shrink-0 inline-flex items-center gap-0.5 rounded-full px-1 py-px text-[9px] leading-none"
                style={{
                  color: "var(--md-sys-color-primary)",
                  background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--md-sys-color-primary) 34%, transparent)",
                }}
              >
                <Sparkles size={8} aria-hidden />
                {t("deliverPanel.fresh")}
              </span>
            )}
            {updated && (
              <span
                className="shrink-0 inline-flex items-center gap-0.5 rounded-full px-1 py-px text-[9px] leading-none"
                style={{
                  color: "var(--md-sys-color-success)",
                  background: "color-mix(in srgb, var(--md-sys-color-success) 12%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--md-sys-color-success) 32%, transparent)",
                }}
              >
                <FileText size={8} aria-hidden />
                {t("deliver.updated")}
              </span>
            )}
            {/* A1 验收徽标：仅显示已验收（绿）/要求修改（警示）两态；
                open 是缺省态不显示徽标（多数行初始即 open，弱化徽标反成噪声），
                悬停操作位承载标记入口。样式沿「新」「已更新」同族胶囊。 */}
            {accept === "confirmed" && (
              <span
                data-testid="deliverable-accept-badge"
                className="shrink-0 inline-flex items-center gap-0.5 rounded-full px-1 py-px text-[9px] leading-none"
                style={{
                  color: "var(--md-sys-color-success)",
                  background: "color-mix(in srgb, var(--md-sys-color-success) 12%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--md-sys-color-success) 32%, transparent)",
                }}
              >
                <CheckCircle size={8} aria-hidden />
                {t("accept.statusConfirmed")}
              </span>
            )}
            {accept === "redo" && (
              <span
                data-testid="deliverable-accept-badge"
                className="shrink-0 inline-flex items-center gap-0.5 rounded-full px-1 py-px text-[9px] leading-none"
                style={{
                  color: "var(--md-sys-color-warning)",
                  background: "color-mix(in srgb, var(--md-sys-color-warning) 12%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--md-sys-color-warning) 32%, transparent)",
                }}
              >
                <AlertCircle size={8} aria-hidden />
                {t("accept.statusRedo")}
              </span>
            )}
          </span>
          <span className="office-deliverable-panel__path">
            {path}
          </span>
          {(turn != null || (registryUpdatedAt ?? 0) > 0) && (
            <span className="office-deliverable-panel__meta">
              {turn != null && <span>{t("deliverPanel.turnN", { n: backendTurnOf(turn) })}</span>}
              {registryUpdatedAt != null && registryUpdatedAt > 0 && (
                <span>{fmtRegistryTime(registryUpdatedAt)}</span>
              )}
            </span>
          )}
        </button>
        {/* v4.28 B1：vN 次数徽标改为可点按钮——点开内联版本时间线
            （逐版本列表 + 预览 + 恢复）；作为名称按钮的兄弟节点避免
            button 嵌套。展开时徽标加浓提示当前处于时间线视图。
            v4.31 A1：versions≤1 但有 journal 快照的产物同样渲染
            「版本」入口徽标（收 v4.28 欠账「单版本无入口」），title
            措辞区分「更新 N 次」与「有版本历史」两种语义。
            v4.32：非 rev 分支 title 带快照数（收「静态文案」欠账）。 */}
        <div className="office-deliverable-panel__tools">
          {(rev || journalEntry) && (
            <button
              type="button"
              onClick={() => onToggleTimeline(normPath)}
              aria-expanded={timelineOpen}
              title={badgeTitle}
              aria-label={t("deliverPanel.timelineAria", { name: baseName(path) })}
              className="office-deliverable-panel__version"
            >
              <Rollback size={9} aria-hidden />
              {rev ? `v${rev}` : t("deliverPanel.versionsBadge")}
            </button>
          )}
          <Dropdown trigger={["click"]} placement="bottomRight" menu={{ items: actionItems, onClick: onAction }}>
            <button
              type="button"
              className="office-deliverable-panel__more"
              title="更多产物操作"
              aria-label={`${baseName(path)} · 更多产物操作`}
            >
              <MoreOutlined aria-hidden />
            </button>
          </Dropdown>
        </div>
      </div>
      {/* v4.28 B1 内联版本时间线：徽标点开后在该产物行下方展开。
          records 三态——journal=null 加载态 / 空数组空态 / 有记录列表；
          预览/恢复经回调注入（open=onOpenFile ?? openFilePreview，
          onRestoreVersion=RollbackRecord + toast + 重拉时间线）。 */}
      {timelineOpen && (
        <VersionTimeline
          path={path}
          records={journal === null ? null : (groupedVersions.get(normPath) ?? [])}
          onPreview={onOpen}
          onRestore={onRestoreVersion}
        />
      )}
    </Fragment>
  );
}
