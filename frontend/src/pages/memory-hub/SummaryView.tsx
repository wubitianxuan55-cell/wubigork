// pages/memory-hub/SummaryView.tsx — 中枢「汇总」：确定性汇总承接原「保养」功能。
//
// 计数、工作区分布、新建时间线、同题重叠来自只读服务（app.MemorySummary，零
// LLM）；同库重复、画像冲突、生命周期、注入体检沿用既有绑定。全部是现状的如实
// 呈现——这里不做任何自动改动，合并与裁决都要人点。

import { useCallback, useEffect, useState } from "react";
import { Modal } from "antd";
import { AlertCircle, Loader2, RefreshCw } from "../../gaea/icons";
import { app } from "../../gaea/lib/bridge";
import type { MemSummary, MemoryLifecycleView } from "../../gaea/lib/types";
import { spaceLabel, statusLabel } from "../../components/memory/i18n";
import type { MemLocale, MemSource } from "../../components/memory/types";
import { SOURCE_LABEL, type EntryRef } from "./logic";
import { MergeDuplicatesPanel } from "./MergeDuplicatesPanel";

export interface SummaryViewProps {
  scope: string;
  workspace: string;
  sources: MemSource[];
  locale?: MemLocale;
  onPickWorkspace: (path: string) => void;
  onOpenEntry: (ref: EntryRef) => void;
  onChanged: () => void;
  onOpenArchive: () => void;
  onOpenEval: () => void;
}

type Phase =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; summary: MemSummary; lifecycle: MemoryLifecycleView };

export function SummaryView(p: SummaryViewProps) {
  const { locale } = p;
  const [phase, setPhase] = useState<Phase>({ status: "loading" });

  const load = useCallback(async () => {
    setPhase({ status: "loading" });
    try {
      const [summary, lifecycle] = await Promise.all([
        app.MemorySummary({ space: p.scope || undefined, workspace: p.workspace || undefined }),
        app.MemoryLifecycle().catch(() => null),
      ]);
      setPhase({ status: "ready", summary, lifecycle: lifecycle ?? emptyLifecycle() });
    } catch (err) {
      setPhase({ status: "error", error: err instanceof Error ? err.message : String(err) });
    }
  }, [p.scope, p.workspace]);

  useEffect(() => {
    void load();
  }, [load]);

  if (phase.status === "loading") {
    return (
      <div className="mh-cards" role="status" aria-label="正在汇总">
        <span className="mh-empty"><Loader2 className="mh-spin" aria-hidden="true" /> 正在汇总…</span>
      </div>
    );
  }
  if (phase.status === "error") {
    return (
      <div className="mh-cards" role="alert">
        <span className="mh-empty">
          <AlertCircle aria-hidden="true" /> 汇总失败：{phase.error}{" "}
          <button type="button" className="mh-btn" onClick={() => void load()}><RefreshCw aria-hidden="true" />重试</button>
        </span>
      </div>
    );
  }

  const { summary, lifecycle } = phase;
  const created = summary.timeline.reduce((n, x) => n + x.count, 0);
  const maxWeekly = Math.max(1, ...summary.timeline.map((x) => x.count));
  const labelOf = (key: string) => SOURCE_LABEL[key] ?? key;
  const activeSources = p.sources.filter((s) => s.available);

  return (
    <div className="mh-cards" data-testid="memory-hub-summary">
      <section className="mh-summary-card" aria-label="计数">
        <h3>计数<small>共 {summary.total} 条</small></h3>
        <div className="mh-chips">
          {activeSources.map((s) => (
            <span key={s.key} className="mh-chip mh-chip--static">
              {labelOf(s.key)}<strong>{summary.bySource[s.key] ?? 0}</strong>
            </span>
          ))}
        </div>
        <div className="mh-chips">
          {Object.entries(summary.byStatus).map(([k, n]) => (
            <span key={k} className="mh-chip">{statusLabel(locale, k)}<strong>{n}</strong></span>
          ))}
        </div>
        {Object.keys(summary.byMode).length > 0 && (
          <div className="mh-chips">
            {Object.entries(summary.byMode).map(([k, n]) => (
              <span key={k} className="mh-chip">{k}<strong>{n}</strong></span>
            ))}
          </div>
        )}
        {Object.keys(summary.bySpace).length > 0 && (
          <div className="mh-chips">
            {Object.entries(summary.bySpace).map(([k, n]) => (
              <span key={k} className="mh-chip">{spaceLabel(locale, k)}<strong>{n}</strong></span>
            ))}
          </div>
        )}
      </section>

      <section className="mh-summary-card" aria-label="工作区分布">
        <h3>按工作区<small>点一个只看它，再点一次看全部</small></h3>
        {summary.workspaces.length === 0 && <p>当前范围里没有带工作区归属的记忆。</p>}
        <div className="mh-chips">
          {summary.workspaces.map((w) => (
            <button
              key={w.path}
              type="button"
              className="mh-chip"
              aria-pressed={!!w.path && w.path === p.workspace}
              title={w.unknown ? "库里有这个项目桶，但对不回已知工作区" : w.path}
              disabled={!w.path}
              onClick={() => p.onPickWorkspace(w.path === p.workspace ? "" : w.path ?? "")}
            >
              {w.unknown ? "对不回的工作区" : w.name || w.path}
              {w.current ? " · 当前" : ""}<strong>{w.count}</strong>
            </button>
          ))}
        </div>
      </section>

      <section className="mh-summary-card" aria-label="新建时间线">
        <h3>新建时间线<small>近 {summary.timeline.length} 周共 {created} 条</small></h3>
        {created === 0 ? (
          <p>这段时间没有新建带创建时间的记忆。</p>
        ) : (
          <div className="mh-timeline" role="img" aria-label={summary.timeline.map((x) => `${x.week} 起一周 ${x.count} 条`).join("；")}>
            {summary.timeline.map((x) => (
              <span key={x.week} className="mh-timeline-bar" data-zero={x.count === 0} title={`${x.week} 起一周：${x.count} 条`}>
                <span style={{ height: `${Math.max(4, Math.round((x.count / maxWeekly) * 100))}%` }} />
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="mh-summary-card" aria-label="同题重叠">
        <h3>同题重叠<small>同一个标题出现在不同的来源或工作区</small></h3>
        {summary.overlaps.length === 0 && <p>没有发现同题条目。</p>}
        <div className="mh-pairs">
          {summary.overlaps.map((o) => (
            <div key={o.title} className="mh-pair">
              <div className="mh-pair-main">
                {o.title}
                <small>{o.entries.map((e) => (e.workspaceName ? `${labelOf(e.source)}·${e.workspaceName}` : labelOf(e.source))).join(" ｜ ")}</small>
              </div>
              {o.entries.map((e) => (
                <button key={`${e.source}:${e.id}`} type="button" className="mh-btn mh-btn--ghost" onClick={() => p.onOpenEntry({ source: e.source, id: e.id })}>
                  {e.title || e.id}
                </button>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="mh-summary-card" aria-label="同库重复">
        <h3>同库重复<small>确定性重复只算办公当前工作区；模糊与向量相似对在下方</small></h3>
        <div className="mh-pairs">
          {summary.merges.map((m) => (
            <div key={`${m.keep}:${m.archive}`} className="mh-pair">
              <div className="mh-pair-main">
                保留「{m.keep}」，归档「{m.archive}」
                <small>{m.reason}</small>
              </div>
              <button
                type="button"
                className="mh-btn"
                onClick={() => Modal.confirm({
                  title: "合并这两条记忆？",
                  content: `保留「${m.keep}」，把「${m.archive}」归档。归档在保留期内可恢复。`,
                  okText: "确认",
                  cancelText: "取消",
                  onOk: async () => {
                    await app.MemoryMerge(m.keep, [m.archive]);
                    p.onChanged();
                    void load();
                  },
                })}
              >
                合并
              </button>
            </div>
          ))}
        </div>
        <MergeDuplicatesPanel compact onChanged={() => { p.onChanged(); void load(); }} />
      </section>

      <section className="mh-summary-card" aria-label="画像冲突">
        <h3>画像冲突<small>画像与办公事实对同一件事说法不同（办公当前工作区）</small></h3>
        {summary.conflicts.length === 0 && <p>没有冲突。</p>}
        <div className="mh-pairs">
          {summary.conflicts.map((c) => (
            <div key={c.name} className="mh-pair">
              <div className="mh-pair-main">
                {c.name}
                {c.detail && <small>{c.detail}</small>}
              </div>
              <button type="button" className="mh-btn" onClick={() => resolve(p, c.name, "profile", load)}>以画像为准</button>
              <button type="button" className="mh-btn" onClick={() => resolve(p, c.name, "facts", load)}>以办公事实为准</button>
            </div>
          ))}
        </div>
      </section>

      <section className="mh-summary-card" aria-label="生命周期">
        <h3>生命周期<small>办公当前工作区</small></h3>
        <div className="mh-chips">
          <span className="mh-chip">已固化<strong>{lifecycle.pinned.length}</strong></span>
          <span className="mh-chip">活跃<strong>{lifecycle.activeCount}</strong></span>
          <span className="mh-chip">衰减中<strong>{lifecycle.decaying.length}</strong></span>
          <span className="mh-chip">已归档<strong>{lifecycle.archivedCount}</strong></span>
        </div>
        <p>
          归档保留 {lifecycle.retentionDays} 天 · {lifecycle.staleAfterDays} 天没用过开始衰减
        </p>
        <div className="mh-editor-actions">
          <button type="button" className="mh-btn" onClick={p.onOpenArchive}>去归档管理</button>
          <button type="button" className="mh-btn" onClick={p.onOpenEval}>记忆注入体检</button>
        </div>
      </section>

      {(summary.notes ?? []).length > 0 && (
        <section className="mh-summary-card" aria-label="说明">
          <h3>说明</h3>
          {(summary.notes ?? []).map((n, i) => <p key={`${i}:${n}`}>{n}</p>)}
        </section>
      )}
    </div>
  );
}

/** resolve 是画像冲突的裁决入口：裁决会删掉一边（原文不可恢复），先二次确认。 */
function resolve(p: SummaryViewProps, name: string, prefer: "profile" | "facts", load: () => Promise<void>) {
  Modal.confirm({
    title: "按这个说法裁决？",
    content: prefer === "profile"
      ? `以画像为准：删除办公事实里的「${name}」。`
      : `以办公事实为准：删除画像里的「${name}」。`,
    okText: "确认",
    cancelText: "取消",
    okButtonProps: { danger: true },
    onOk: async () => {
      try {
        await app.ProfileResolveConflict(name, prefer);
        p.onChanged();
        await load();
      } catch (err) {
        Modal.error({ title: "裁决失败", content: err instanceof Error ? err.message : String(err) });
      }
    },
  });
}

function emptyLifecycle(): MemoryLifecycleView {
  return { pinned: [], decaying: [], activeCount: 0, archivedCount: 0, retentionDays: 0, staleAfterDays: 0 };
}
