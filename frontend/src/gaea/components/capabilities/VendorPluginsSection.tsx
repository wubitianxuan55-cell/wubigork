// 上游插件 tab（MCP/工具/技能能力区的第四块，2026-12-03 用户令迁入）：
// vendored 上游组件（dsh-genui/dsh-context）的当前版本、上游最新、落后标记
// 与同步命令。纯前端（清单随包内嵌 + GitHub API 实时比对），无新绑定面；
// 离线/限流时诚实显示「无法获取上游」，不假装最新。
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "../../icons";
import {
  VENDOR_PLUGINS,
  fetchUpstreamLatest,
  isBehind,
  type UpstreamLatest,
  type VendorPluginInfo,
} from "./vendorPlugins";

type FetchState = "idle" | "loading" | "ok" | "offline";

interface RowState {
  latest?: UpstreamLatest;
  state: FetchState;
}

function PluginRow({ plugin, row, onRefresh }: {
  plugin: VendorPluginInfo;
  row: RowState;
  onRefresh(plugin: VendorPluginInfo): void;
}) {
  const behind = row.state === "ok" && row.latest !== undefined && isBehind(plugin, row.latest);
  const badge =
    row.state === "loading" || row.state === "idle" ? (
      <span className="vp-badge vp-badge--muted">查询上游…</span>
    ) : row.state === "offline" ? (
      <span className="vp-badge vp-badge--muted">无法获取上游（离线/限流）</span>
    ) : behind ? (
      <span className="vp-badge vp-badge--stale">可更新</span>
    ) : (
      <span className="vp-badge vp-badge--fresh">已对齐</span>
    );
  return (
    <div className="vp-row" data-vp-plugin={plugin.id}>
      <div className="vp-row__head">
        <strong>{plugin.name}</strong>
        {badge}
        <button
          type="button"
          className="vp-refresh"
          aria-label={`重新查询 ${plugin.name} 上游版本`}
          onClick={() => onRefresh(plugin)}
        >
          <RefreshCw size={12} aria-hidden="true" />
        </button>
      </div>
      <div className="vp-row__kv">
        <span>
          当前 <code>{plugin.current}</code>
          <span className="vp-dim">（同步于 {plugin.syncedAt} · {plugin.detail}）</span>
        </span>
        <span>
          上游{" "}
          <code>{row.state === "ok" && row.latest ? row.latest.ref : "—"}</code>
          {row.state === "ok" && row.latest?.date !== undefined && (
            <span className="vp-dim">（{row.latest.date}）</span>
          )}
          <a className="vp-link" href={plugin.repoUrl} target="_blank" rel="noreferrer">
            仓库
          </a>
        </span>
      </div>
      {behind && (
        <div className="vp-sync">
          同步：<code>{plugin.syncCommand}</code>
        </div>
      )}
    </div>
  );
}

export function VendorPluginsSection() {
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    Object.fromEntries(VENDOR_PLUGINS.map((p) => [p.id, { state: "idle" as FetchState }])),
  );

  const refresh = useCallback((plugin: VendorPluginInfo) => {
    setRows((prev) => ({ ...prev, [plugin.id]: { state: "loading" } }));
    void fetchUpstreamLatest(plugin).then((latest) => {
      setRows((prev) => ({
        ...prev,
        [plugin.id]: latest === null ? { state: "offline" } : { state: "ok", latest },
      }));
    });
  }, []);

  useEffect(() => {
    for (const plugin of VENDOR_PLUGINS) refresh(plugin);
  }, [refresh]);

  return (
    <section className="caps-plugins" data-vendor-plugins aria-label="上游插件">
      {VENDOR_PLUGINS.map((plugin) => (
        <PluginRow key={plugin.id} plugin={plugin} row={rows[plugin.id] ?? { state: "idle" }} onRefresh={refresh} />
      ))}
    </section>
  );
}
