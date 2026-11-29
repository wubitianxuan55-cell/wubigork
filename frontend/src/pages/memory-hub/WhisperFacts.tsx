// pages/memory-hub/WhisperFacts.tsx — 聊天板块旧人格记忆的事实页（只读）。
//
// 旧人格记忆（hermes.db）按拍板退役，在聊天板块接入新记忆系统（包 2）之前，这里
// 保留一个只读的查看面：按领域筛、按关键词搜、点开看全文。不进共享浏览组件
// （它的条目模型和新记忆不一样），也不给任何写操作。

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "../../gaea/icons";
import { app } from "../../gaea/lib/bridge";
import type { WhisperMemoryView } from "../../gaea/lib/types";

function asTime(v: unknown): string {
  if (!v) return "";
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString();
}

export function WhisperFacts() {
  const [items, setItems] = useState<WhisperMemoryView[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const list = await app.WhisperMemories();
      setItems(Array.isArray(list) ? list : []);
    } catch (err) {
      setItems(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const domains = useMemo(
    () => [...new Set((items ?? []).map((i) => i.domain).filter(Boolean))].sort(),
    [items],
  );
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => (items ?? []).filter((i) => {
      if (domain && i.domain !== domain) return false;
      if (!q) return true;
      return `${i.subject} ${i.summary} ${i.subcategory}`.toLowerCase().includes(q);
    }),
    [items, domain, q],
  );

  return (
    <div className="mh-sheet" data-testid="memory-hub-whisper-facts">
      <div className="mh-sheet-head">
        <h2>聊天记忆 · 事实</h2>
        <p>旧人格记忆，只读。聊天板块接入新记忆系统时并入（包 2）。</p>
      </div>
      {error ? (
        <div className="mh-empty" role="alert">
          {error}{" "}
          <button type="button" className="mh-btn" onClick={() => void load()}>
            <RefreshCw aria-hidden="true" />重新加载
          </button>
        </div>
      ) : items === null ? (
        <div className="mh-empty" role="status">正在读取…</div>
      ) : items.length === 0 ? (
        <div className="mh-empty" role="status">没有聊天记忆。</div>
      ) : (
        <>
          <div className="mh-wf-bar">
            <input
              type="text"
              className="mh-wf-search"
              placeholder="搜索主题、摘要"
              aria-label="搜索聊天记忆"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select className="mh-select" aria-label="领域" value={domain} onChange={(e) => setDomain(e.target.value)}>
              <option value="">全部领域</option>
              {domains.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <span className="mh-wf-count">显示 {shown.length} / {items.length}</span>
          </div>
          <ul className="mh-wf-list">
            {shown.map((i) => {
              const open = openId === i.id;
              return (
                <li key={i.id} className="mh-wf-item">
                  <button
                    type="button"
                    className="mh-wf-row"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : i.id)}
                  >
                    <span className="mh-wf-domain">{i.domain || "—"}</span>
                    <span className="mh-wf-subject">{i.subject || i.id}</span>
                    {i.summary && <span className="mh-wf-summary">{i.summary}</span>}
                  </button>
                  {open && (
                    <dl className="mh-wf-meta">
                      {i.subcategory && <><dt>子类</dt><dd>{i.subcategory}</dd></>}
                      {i.tier && <><dt>层级</dt><dd>{i.tier}</dd></>}
                      {i.status && <><dt>状态</dt><dd>{i.status}</dd></>}
                      {i.weight ? <><dt>权重</dt><dd>{Number(i.weight).toFixed(2)}</dd></> : null}
                      {i.confidence ? <><dt>置信度</dt><dd>{Number(i.confidence).toFixed(2)}</dd></> : null}
                      {asTime(i.updatedAt) && <><dt>更新</dt><dd>{asTime(i.updatedAt)}</dd></>}
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
