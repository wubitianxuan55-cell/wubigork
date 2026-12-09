// 上游插件 tab：把 vendored 组件的“当前锁定版 / 官方最新版 / 同步入口”做成
// 可核对的维护面板。查询只读 GitHub API；同步仍在开发机仓库根执行，面板负责
// 发现差异、解释失败并给出可直接复制的准确命令。
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle,
  Clock,
  Copy,
  ExternalLink,
  FolderGit2,
  GitBranch,
  RefreshCw,
  Scan,
  Settings,
  Sparkles,
} from "../../icons";
import { copyToClipboard } from "../../lib/clipboard";
import { app } from "../../lib/bridge";
import { useAppStore } from "../../../stores/appStore";
import type { BootPackMetaView } from "../../lib/types";
import {
  VENDOR_PLUGINS,
  checkUpstream,
  compareUrlOf,
  isBehind,
  type UpstreamCheckResult,
  type UpstreamLatest,
  type VendorPluginInfo,
} from "./vendorPlugins";

interface RowState {
  checking: boolean;
  result?: UpstreamCheckResult;
}

type StatusTone = "idle" | "checking" | "fresh" | "stale" | "unknown";

function timeOf(value: number): string {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(value);
}

function currentVersionUrlOf(plugin: VendorPluginInfo): string {
  return plugin.scheme === "commit"
    ? `${plugin.repoUrl}/commit/${plugin.currentRef}`
    : `${plugin.repoUrl}/releases/tag/${plugin.currentRef}`;
}

function syncCommandOf(plugin: VendorPluginInfo, latest: UpstreamLatest | undefined): string {
  if (plugin.id !== "context") return plugin.syncCommand;
  const tag = latest?.ref ?? plugin.currentRef;
  return `node scripts/sync-dsh-context.mjs --tag ${tag}`;
}

function statusOf(row: RowState, behind: boolean): { tone: StatusTone; label: string; icon: ReactNode } {
  if (row.result?.ok === true) {
    return behind
      ? { tone: "stale", label: "可更新", icon: <GitBranch size={11} aria-hidden="true" /> }
      : { tone: "fresh", label: "已对齐", icon: <CheckCircle size={11} aria-hidden="true" /> };
  }
  if (row.result === undefined) {
    return row.checking
      ? { tone: "checking", label: "检测中", icon: <RefreshCw size={11} aria-hidden="true" /> }
      : { tone: "idle", label: "待检测", icon: <Clock size={11} aria-hidden="true" /> };
  }
  return { tone: "unknown", label: "未确认", icon: <AlertCircle size={11} aria-hidden="true" /> };
}

function PluginIcon({ id }: { id: VendorPluginInfo["id"] }) {
  return id === "genui" || id === "boot"
    ? <Sparkles size={16} aria-hidden="true" />
    : <Scan size={16} aria-hidden="true" />;
}

// ── native 形态卡片（gaea 本土插件）：无上游版本可检测，展示运行面统计与
// 管理入口。boot 卡的包统计直连 BootPackList 绑定（激活包名随设置面切换）。
function NativeCard({ plugin }: { plugin: VendorPluginInfo }) {
  const titleId = useId();
  const [packs, setPacks] = useState<BootPackMetaView[] | null>(null);

  useEffect(() => {
    let alive = true;
    app.BootPackList()
      .then((list) => {
        if (alive && Array.isArray(list)) setPacks(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const active = packs?.find((p) => p.active);
  return (
    <article className="vp-card" data-vp-plugin={plugin.id} data-state="fresh" aria-labelledby={titleId}>
      <div className="vp-card__head">
        <span className="vp-card__mark" aria-hidden="true"><PluginIcon id={plugin.id} /></span>
        <div className="vp-card__identity">
          <div className="vp-card__titleline">
            <h4 id={titleId}>{plugin.name}</h4>
            <span className="vp-card__role">{plugin.role}</span>
          </div>
          <p>{plugin.description}</p>
        </div>
        <span className="vp-badge" data-tone="fresh">
          <CheckCircle size={11} aria-hidden="true" />
          本土插件
        </span>
      </div>

      <div className="vp-card__meta">
        <span title={plugin.clonePath}><FolderGit2 size={11} aria-hidden="true" />{plugin.clonePath}</span>
        <span>
          {packs === null ? "统计中…" : `${packs.length} 个动画包`}
        </span>
        {active !== undefined && (
          <span>激活：{active.id === "builtin" ? "内置 · 星谷" : active.name}</span>
        )}
        <span>{plugin.detail}</span>
      </div>

      <div className="vp-card__actions">
        <button
          type="button"
          className="vp-action"
          onClick={() => {
            if (plugin.manageCategory !== undefined) {
              useAppStore.getState().openSettings(plugin.manageCategory);
            }
          }}
        >
          <Settings size={12} aria-hidden="true" />
          管理动画包
        </button>
      </div>
    </article>
  );
}

function PluginCard({
  plugin,
  row,
  copied,
  onRefresh,
  onCopyCommand,
}: {
  plugin: VendorPluginInfo;
  row: RowState;
  copied: boolean | null;
  onRefresh(plugin: VendorPluginInfo): void;
  onCopyCommand(plugin: VendorPluginInfo, latest: UpstreamLatest | undefined): void;
}) {
  const titleId = useId();
  const latest = row.result?.ok ? row.result.latest : undefined;
  const behind = latest !== undefined && isBehind(plugin, latest);
  const failure = row.result !== undefined && !row.result.ok ? row.result.failure : undefined;
  const status = statusOf(row, behind);
  const tone = status.tone;
  const state = latest === undefined ? tone : behind ? "stale" : "fresh";
  const command = syncCommandOf(plugin, latest);

  return (
    <article className="vp-card" data-vp-plugin={plugin.id} data-state={state} aria-labelledby={titleId}>
      <div className="vp-card__head">
        <span className="vp-card__mark" aria-hidden="true"><PluginIcon id={plugin.id} /></span>
        <div className="vp-card__identity">
          <div className="vp-card__titleline">
            <h4 id={titleId}>{plugin.name}</h4>
            <span className="vp-card__role">{plugin.role}</span>
          </div>
          <p>{plugin.description}</p>
        </div>
        <span className="vp-badge" data-tone={tone}>
          {status?.icon}
          {status?.label}
        </span>
      </div>

      <div className="vp-versions">
        <div className="vp-version">
          <span className="vp-version__label">当前内嵌</span>
          <div className="vp-version__value">
            <code>{plugin.current}</code>
            <a
              href={currentVersionUrlOf(plugin)}
              target="_blank"
              rel="noreferrer"
              aria-label={`打开 ${plugin.name} 当前版本 ${plugin.current}`}
            >
              <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
          <span className="vp-version__meta">{plugin.scheme === "commit" ? "commit 锁定" : "tag 锁定"} · 同步于 {plugin.syncedAt}</span>
        </div>
        <div className="vp-versions__divider" aria-hidden="true" />
        <div className="vp-version">
          <span className="vp-version__label">官方最新</span>
          <div className="vp-version__value">
            <code>{latest?.ref ?? "—"}</code>
            {latest !== undefined && (
              <a
                href={latest.url}
                target="_blank"
                rel="noreferrer"
                aria-label={`打开 ${plugin.name} 官方版本 ${latest.ref}`}
              >
                <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
          </div>
          <span className="vp-version__meta">
            {row.checking ? "正在核对…" : latest?.date ? `官方日期 ${latest.date}` : failure ? "检测未完成" : "等待检测"}
          </span>
        </div>
      </div>

      <div className="vp-card__meta">
        <span title={plugin.clonePath}><FolderGit2 size={11} aria-hidden="true" />{plugin.clonePath}</span>
        {(plugin.kind === "clone" || plugin.kind === "vendor-src") && <span><GitBranch size={11} aria-hidden="true" />{plugin.fileCount} 文件</span>}
        {plugin.kind === "bundle" && plugin.pkg !== undefined && <span>{plugin.pkg}</span>}
        {plugin.kind === "bundle" && plugin.license !== undefined && <span>{plugin.license}</span>}
        {plugin.scheme === "tag" && plugin.commit !== "" && <span>commit {plugin.commit.slice(0, 7)}</span>}
        <span>{plugin.detail}</span>
      </div>

      {failure !== undefined && (
        <div className="vp-notice" data-tone="error">
          <AlertCircle size={14} aria-hidden="true" />
          <div>
            <strong>未能确认官方版本</strong>
            <span>{failure.message}</span>
          </div>
        </div>
      )}

      {behind && latest !== undefined && (
        <div className="vp-update">
          <div className="vp-update__head">
            <span><GitBranch size={12} aria-hidden="true" />发现新版本</span>
            <a href={compareUrlOf(plugin, latest)} target="_blank" rel="noreferrer">
              查看变更<ExternalLink size={10} aria-hidden="true" />
            </a>
          </div>
          <code>{command}</code>
          <span>在仓库根执行后，重新跑完整回归再构建；当前运行版本不会自动替换。</span>
        </div>
      )}

      <div className="vp-card__actions">
        <button
          type="button"
          className="vp-action"
          disabled={row.checking}
          aria-label={`重新检测 ${plugin.name}`}
          onClick={() => onRefresh(plugin)}
        >
          <RefreshCw size={12} className={row.checking ? "vp-rotating" : undefined} aria-hidden="true" />
          {row.checking ? "检测中" : "重新检测"}
        </button>
        <button
          type="button"
          className="vp-action"
          aria-label={`复制 ${plugin.name} 同步命令`}
          onClick={() => onCopyCommand(plugin, latest)}
        >
          {copied === true
            ? <Check size={12} aria-hidden="true" />
            : copied === false
              ? <AlertCircle size={12} aria-hidden="true" />
              : <Copy size={12} aria-hidden="true" />}
          {copied === true ? "已复制" : copied === false ? "复制失败" : "复制同步命令"}
        </button>
        <a
          className="vp-action vp-action--link"
          href={plugin.repoUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`打开 ${plugin.name} 仓库`}
        >
          <ExternalLink size={12} aria-hidden="true" />
          仓库
        </a>
      </div>
    </article>
  );
}

export function VendorPluginsSection() {
  const headingId = useId();
  const alive = useRef(false);
  const copyTimer = useRef<number | undefined>(undefined);
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    Object.fromEntries(VENDOR_PLUGINS.map((plugin) => [plugin.id, { checking: false }])),
  );
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const refresh = useCallback(async (plugins: VendorPluginInfo[]) => {
    // native 形态没有上游仓库，不进版本检测（也不占 GitHub API 配额）。
    const checkable = plugins.filter((plugin) => plugin.kind !== "native");
    const ids = new Set(checkable.map((plugin) => plugin.id));
    setRows((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = { ...next[id], checking: true };
      return next;
    });
    await Promise.all(checkable.map(async (plugin) => {
      const result = await checkUpstream(plugin);
      if (!alive.current) return;
      setRows((prev) => ({ ...prev, [plugin.id]: { checking: false, result } }));
    }));
  }, []);

  useEffect(() => {
    void refresh(VENDOR_PLUGINS);
  }, [refresh]);

  const refreshOne = useCallback((plugin: VendorPluginInfo) => {
    void refresh([plugin]);
  }, [refresh]);

  const refreshAll = useCallback(() => {
    void refresh(VENDOR_PLUGINS);
  }, [refresh]);

  const copyCommand = useCallback((plugin: VendorPluginInfo, latest: UpstreamLatest | undefined) => {
    void copyToClipboard(syncCommandOf(plugin, latest)).then((ok) => {
      if (!alive.current) return;
      setCopied({ id: plugin.id, ok: ok !== false });
      if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        if (alive.current) setCopied(null);
      }, 1800);
    });
  }, []);

  const values = VENDOR_PLUGINS.map((plugin) => rows[plugin.id] ?? { checking: false });
  const checkingAll = values.some((row) => row.checking);
  const updates = VENDOR_PLUGINS.filter((plugin) => {
    const result = rows[plugin.id]?.result;
    return result?.ok === true && isBehind(plugin, result.latest);
  }).length;
  const unknown = values.filter((row) => row.result?.ok === false).length;
  const checkedAt = values
    .map((row) => row.result?.checkedAt)
    .filter((value): value is number => typeof value === "number");

  return (
    <section
      className="caps-plugins vp-panel"
      data-vendor-plugins
      aria-labelledby={headingId}
      aria-busy={checkingAll}
    >
      <header className="vp-overview">
        <div className="vp-overview__copy">
          <span className="vp-overview__mark" aria-hidden="true"><BlocksMark /></span>
          <div>
            <h3 id={headingId}>上游插件</h3>
            <p>随包内嵌的第三方 UI 与能力，按官方仓库核对版本。</p>
          </div>
        </div>
        <button
          type="button"
          className="vp-refresh-all"
          disabled={checkingAll}
          aria-label="重新检测全部上游插件"
          onClick={refreshAll}
        >
          <RefreshCw size={13} className={checkingAll ? "vp-rotating" : undefined} aria-hidden="true" />
          {checkingAll ? "正在检测" : "重新检测"}
        </button>
      </header>

      <div className="vp-summary" role="status" aria-live="polite">
        <span className="vp-summary__item"><strong>{VENDOR_PLUGINS.length}</strong><span>已管理</span></span>
        <span className="vp-summary__item" data-tone={updates > 0 ? "stale" : "fresh"}>
          <strong>{updates}</strong><span>待同步</span>
        </span>
        <span className="vp-summary__item" data-tone={unknown > 0 ? "unknown" : "muted"}>
          <strong>{unknown}</strong><span>未确认</span>
        </span>
        <span className="vp-summary__time">
          <Clock size={11} aria-hidden="true" />
          {checkedAt.length === 0
            ? checkingAll ? "正在连接 GitHub" : "尚未检测"
            : `检测于 ${timeOf(Math.max(...checkedAt))}`}
        </span>
      </div>

      <div className="vp-grid">
        {VENDOR_PLUGINS.map((plugin) => {
          if (plugin.kind === "native") {
            return <NativeCard key={plugin.id} plugin={plugin} />;
          }
          const row = rows[plugin.id] ?? { checking: false };
          return (
            <PluginCard
              key={plugin.id}
              plugin={plugin}
              row={row}
              copied={copied?.id === plugin.id ? copied.ok : null}
              onRefresh={refreshOne}
              onCopyCommand={copyCommand}
            />
          );
        })}
      </div>

      <footer className="vp-footnote">
        <AlertCircle size={12} aria-hidden="true" />
        <span>此处只检测公开版本，不执行升级。同步命令需在开发机仓库根运行，完成后重新构建与装机。</span>
      </footer>
    </section>
  );
}

function BlocksMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
      <rect x="9" y="2" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
      <rect x="2" y="9" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M11.5 9v5M9 11.5h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
