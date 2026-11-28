// pages/memory-hub/HubSearch.tsx — 检索结果（检查器里的一组命中行）。
//
// 此前页面把几组结果拼成一种「合成命中」，点开只有标题和预览；现在能对回条目的
// 都带引用，点了直接打开真实记忆。文件命中保留预览与 @ 引用两个动作。

import { useEffect, useState } from "react";
import { AlertCircle, X } from "../../gaea/icons";
import { useComposerInsertStore, usePreviewStore } from "../../gaea/lib/store";
import { RECALL_ARM_LABEL, type EntryRef, type HubHit } from "./logic";

export interface HubSearchProps {
  query: string;
  phase: "loading" | "ready" | "failed";
  hits: HubHit[];
  error?: string;
  onOpenEntry: (ref: EntryRef) => void;
  onClose: () => void;
  onRetry?: () => void;
}

const GROUP_LABEL: Record<HubHit["group"], string> = {
  recall: "星云召回",
  brain: "三脑命中",
  semantic: "语义命中",
  file: "文件",
};

export function HubSearch(p: HubSearchProps) {
  const [referenced, setReferenced] = useState<string | null>(null);
  useEffect(() => {
    if (!referenced) return;
    const timer = setTimeout(() => setReferenced((v) => (v === referenced ? null : v)), 1500);
    return () => clearTimeout(timer);
  }, [referenced]);

  const referenceFile = (path: string) => {
    useComposerInsertStore.getState().requestAt(path);
    setReferenced(path);
  };

  const groups: HubHit["group"][] = ["recall", "brain", "semantic", "file"];
  const inView = groups.filter((g) => p.hits.some((h) => h.group === g));

  return (
    <div className="mh-hits" data-testid="memory-hub-search">
      <div className="mh-hits-head">
        {p.phase === "loading" && <span role="status">正在检索「{p.query}」…</span>}
        {p.phase === "ready" && <span>「{p.query}」共 <strong>{p.hits.length}</strong> 处命中</span>}
        {p.phase === "failed" && (
          <span role="alert">
            <AlertCircle aria-hidden="true" /> 检索失败：{p.error}
            {p.onRetry && (
              <button type="button" className="mh-btn mh-btn--ghost" onClick={p.onRetry}>重试</button>
            )}
          </span>
        )}
        <button type="button" className="mh-icon-btn" aria-label="关闭检索结果" onClick={p.onClose}>
          <X aria-hidden="true" />
        </button>
      </div>

      {p.phase === "ready" && p.hits.length === 0 && <p className="mh-empty">没有命中。换个说法，或把范围切到「全部」再试。</p>}

      {inView.map((g) => (
        <div key={g}>
          <div className="mh-hit-group">{GROUP_LABEL[g]}</div>
          {p.hits.filter((h) => h.group === g).map((h) => {
            const inner = (
              <>
                <span className={`mh-hit-tag${h.group === "recall" ? " mh-hit-tag--recall" : ""}`}>{h.label}</span>
                <span className="mh-hit-title">{h.title}</span>
                {h.text && <span className="mh-hit-text">{h.text}</span>}
                {h.arms && h.arms.length > 0 && (
                  <span className="mh-hit-arms">
                    {h.arms.map((arm) => <span key={arm}>{RECALL_ARM_LABEL[arm] ?? arm}</span>)}
                    {typeof h.score === "number" && <span>{Math.round(h.score * 100)}%</span>}
                  </span>
                )}
              </>
            );
            if (h.ref) {
              return (
                <div
                  key={h.key}
                  className="mh-hit"
                  role="button"
                  tabIndex={0}
                  onClick={() => p.onOpenEntry(h.ref as EntryRef)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      p.onOpenEntry(h.ref as EntryRef);
                    }
                  }}
                >
                  {inner}
                </div>
              );
            }
            return (
              <div key={h.key} className="mh-hit">
                {inner}
                {h.path && (
                  <span className="mh-hit-actions">
                    <button type="button" className="mh-btn mh-btn--ghost" onClick={() => usePreviewStore.getState().openFilePreview(h.path as string)}>
                      预览
                    </button>
                    <button
                      type="button"
                      className={`mh-btn mh-btn--ghost${referenced === h.path ? " is-referenced" : ""}`}
                      title="一键 @ 引用（回到办公板块自动插入输入框）"
                      onClick={() => referenceFile(h.path as string)}
                    >
                      {referenced === h.path ? "已引用" : "@ 引用"}
                    </button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
