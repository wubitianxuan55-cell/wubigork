// components/memory/UnclaimedPanel.tsx — 待认领的记忆搬到现在的工作区。
//
// 导入时对不回工作区的条目落在各板块的「待认领」目录（_unclaimed）：不属于任何
// 工作区，也就没有会话能看到它们。这里把它们列出来，选一个现在的工作区整批
// 搬过去（同一板块内换归属目录；目标里已有同名时整批拒绝、不动任何文件）。

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2 } from "../../gaea/icons";
import { sourceFallbackLabel, t } from "./i18n";
import type { MemBridge, MemEntry, MemLocale, MemWorkspace } from "./types";
import { entryKeyOf } from "./types";

export interface MoveBridge extends MemBridge {
  MemoryMove(source: string, fromDir: string, toDir: string, names: string[], toPath: string): Promise<void>;
}

export const UNCLAIMED_DIR = "_unclaimed";

export interface UnclaimedPanelProps {
  bridge: MoveBridge;
  /** 只看这些板块；空 = 全部。 */
  sources?: string[];
  locale?: MemLocale;
  onChanged?: () => void;
  onPick?: (entry: MemEntry) => void;
  testId?: string;
}

interface BoardGroup {
  board: string;
  entries: MemEntry[];
  targets: MemWorkspace[];
}

export function UnclaimedPanel({ bridge, sources, locale, onChanged, onPick, testId }: UnclaimedPanelProps) {
  const [groups, setGroups] = useState<BoardGroup[] | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const boards = useMemo(() => {
    if (sources && sources.length > 0) return sources;
    return ["office", "wenxue", "huimeng", "chat"];
  }, [sources]);

  const load = useCallback(async () => {
    setError("");
    setGroups(null);
    try {
      const out: BoardGroup[] = [];
      for (const b of boards) {
        const [page, ws] = await Promise.all([
          bridge.MemoryEntries({ sources: [b], dirs: [UNCLAIMED_DIR], limit: 500 }),
          bridge.MemoryWorkspaces(b).catch(() => [] as MemWorkspace[]),
        ]);
        const entries = (page?.entries ?? []).filter((e) => e.level !== "history");
        if (entries.length > 0) {
          out.push({
            board: b,
            entries,
            targets: (ws ?? []).filter((w) => w.level === "workspace" && !w.hidden),
          });
        }
      }
      setGroups(out);
      setSelected(new Set());
      setTarget(Object.fromEntries(out.map((g) => [g.board, g.targets.find((w) => w.current)?.key ?? g.targets[0]?.key ?? ""])));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [bridge, boards]);

  useEffect(() => {
    void load();
  }, [load]);

  const move = async (g: BoardGroup) => {
    const names = g.entries.filter((e) => selected.has(entryKeyOf(e))).map((e) => e.id);
    const key = target[g.board];
    const to = g.targets.find((w) => w.key === key);
    if (names.length === 0 || !to || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await bridge.MemoryMove(g.board, UNCLAIMED_DIR, to.key, names, to.path ?? "");
      setNotice(t(locale, "moveDone", { n: names.length }));
      onChanged?.();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (error && !groups) {
    return <p className="mb-error" role="alert"><AlertCircle aria-hidden="true" />{error}</p>;
  }
  if (!groups) {
    return <div className="up-state" role="status"><Loader2 className="mb-spin" aria-hidden="true" /> {t(locale, "loading")}</div>;
  }
  if (groups.length === 0) {
    return <div className="up-state" role="status" data-testid={`${testId ?? "unclaimed"}-empty`}>{t(locale, "emptyPlain")}</div>;
  }
  const total = groups.reduce((n, g) => n + g.entries.length, 0);

  return (
    <div className="up" data-testid={testId ?? "unclaimed"}>
      <p className="up-hint">{t(locale, "unclaimedHint", { n: total })}</p>
      {error && <p className="mb-error" role="alert"><AlertCircle aria-hidden="true" />{error}</p>}
      {notice && <p className="mb-readonly" role="status">{notice}</p>}
      {groups.map((g) => {
        const keys = g.entries.map(entryKeyOf);
        const picked = keys.filter((k) => selected.has(k)).length;
        const all = picked === keys.length;
        return (
          <section key={g.board} className="up-group" data-testid={`unclaimed-${g.board}`}>
            <header className="up-head">
              <span className="mb-badge mb-badge--source" data-source={g.board}>
                <i className="mb-dot" aria-hidden="true" />
                {sourceFallbackLabel(locale, g.board)}
              </span>
              <span className="up-count">{t(locale, "selected", { n: picked })} / {g.entries.length}</span>
              <button
                type="button"
                className="mb-btn mb-btn--ghost"
                onClick={() => setSelected(all ? new Set() : new Set(keys))}
              >
                {all ? t(locale, "clearSel") : t(locale, "selectAll")}
              </button>
              <select
                className="mb-select"
                aria-label={t(locale, "moveTo")}
                value={target[g.board] ?? ""}
                onChange={(e) => setTarget((prev) => ({ ...prev, [g.board]: e.target.value }))}
                disabled={g.targets.length === 0}
              >
                {g.targets.length === 0 && <option value="">—</option>}
                {g.targets.map((w) => (
                  <option key={w.key} value={w.key}>
                    {w.name || w.path || w.key}
                    {w.current ? ` · ${t(locale, "currentTag")}` : ""}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="mb-btn mb-btn--primary"
                disabled={picked === 0 || !target[g.board] || busy}
                onClick={() => void move(g)}
                data-testid={`unclaimed-move-${g.board}`}
              >
                {t(locale, "moveBtn")}
              </button>
            </header>
            <ul className="up-list">
              {g.entries.map((e) => {
                const k = entryKeyOf(e);
                const on = selected.has(k);
                return (
                  <li key={k} className="up-item">
                    <label className="up-check">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setSelected((prev) => {
                          const next = new Set(prev);
                          if (on) next.delete(k);
                          else next.add(k);
                          return next;
                        })}
                      />
                      <span className="up-item-title">{e.title || e.id}</span>
                      {e.summary && <span className="up-item-summary">{e.summary}</span>}
                    </label>
                    {onPick && (
                      <button type="button" className="mb-btn mb-btn--ghost" onClick={() => onPick(e)}>
                        {t(locale, "openInList")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
