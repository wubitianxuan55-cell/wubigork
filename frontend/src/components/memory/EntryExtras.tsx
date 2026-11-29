// components/memory/EntryExtras.tsx — 详情的附加区：旧版本与相近记忆。
//
// 列表接口不带这两样（省载荷），选中一条后单独取 MemoryEntry。旧版本只读（内容
// 变了才留版）；相近记忆点一下就跳过去（挂载方决定怎么打开）。

import { useEffect, useState } from "react";
import { fmtTime, t } from "./i18n";
import type { MemBridge, MemEntry, MemLocale } from "./types";
import { entryKeyOf } from "./types";

export interface EntryExtrasProps {
  bridge: MemBridge;
  entry: MemEntry;
  locale?: MemLocale;
  /** 点相近记忆：挂载方把它设为选中（可以不在当前列表里）。 */
  onPick?: (neighbor: MemEntry) => void;
}

export function EntryExtras({ bridge, entry, locale, onPick }: EntryExtrasProps) {
  const key = entryKeyOf(entry);
  const [data, setData] = useState<{ key: string; versions: MemEntry[]; neighbors: MemEntry[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    // 失效 / 回收站的条目后端不给近邻（只对在用条目算）；旧版本照给。
    bridge.MemoryEntry(entry.source, entry.dir ?? "", entry.id)
      .then((d) => {
        if (cancelled) return;
        setData({ key, versions: d?.versions ?? [], neighbors: d?.neighbors ?? [] });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
    // entry 的内容变了 key 才变；bridge 约定稳定。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge, key]);

  if (error) return <p className="mb-error" role="alert">{t(locale, "errorTitle")}：{error}</p>;
  if (!data || data.key !== key) return null;

  const live = entry.status !== "invalid" && entry.status !== "archived" && entry.status !== "history";
  return (
    <>
      {data.versions.length > 0 && (
        <details className="mb-extra" data-testid="mem-versions">
          <summary>{t(locale, "versions")}（{data.versions.length}）</summary>
          <ol className="mb-extra-list">
            {data.versions.map((v) => (
              <li key={`${entryKeyOf(v)}:${v.updatedAt ?? ""}:${v.createdAt ?? ""}`} className="mb-extra-item">
                <details>
                  <summary>{fmtTime(v.updatedAt || v.createdAt, locale)}</summary>
                  {(v.title || v.summary) && <p className="mb-extra-line">{v.title}{v.summary ? ` · ${v.summary}` : ""}</p>}
                  {v.body && <pre>{v.body}</pre>}
                </details>
              </li>
            ))}
          </ol>
        </details>
      )}
      {live && (
        <details className="mb-extra" data-testid="mem-neighbors">
          <summary>{t(locale, "neighbors")}{data.neighbors.length > 0 ? `（${data.neighbors.length}）` : ""}</summary>
          {data.neighbors.length === 0 ? (
            <p className="mb-extra-line">{t(locale, "noNeighbors")}</p>
          ) : (
            <ul className="mb-extra-list">
              {data.neighbors.map((n) => (
                <li key={entryKeyOf(n)} className="mb-extra-item">
                  {onPick ? (
                    <button type="button" className="mb-link" onClick={() => onPick(n)}>
                      {n.title || n.id}
                    </button>
                  ) : (
                    <span>{n.title || n.id}</span>
                  )}
                  {n.summary && <span className="mb-extra-line"> {n.summary}</span>}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </>
  );
}
