// components/memory/DocsPanel.tsx — 规则文档（AGENTS.md 层级）的查看 / 追加 / 覆盖。
//
// 规则文档保持文件、留在原位，随板块引擎的会话加载：每场会话开头整篇带入前缀。
// 这里读的是该板块当前会话加载到的那一份；追加一行 = 面板版的「#」快捷记；整篇
// 覆盖走保存侧（Ctrl+S）。写入成功后后端给引擎排一条尾部提示，下一轮就看得到。

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw } from "../../gaea/icons";
import { t } from "./i18n";
import type { MemDocs, MemLocale } from "./types";

export interface DocsBridge {
  MemoryDocs(board: string): Promise<MemDocs>;
  MemoryDocAppend(board: string, path: string, note: string): Promise<string>;
  MemoryDocWrite(board: string, path: string, body: string): Promise<string>;
}

export interface DocsPanelProps {
  bridge: DocsBridge;
  board: string;
  locale?: MemLocale;
  onChanged?: () => void;
  testId?: string;
}

function scopeName(locale: MemLocale | undefined, scope: string): string {
  switch (scope) {
    case "user": return t(locale, "docsScopeUser");
    case "project": return t(locale, "docsScopeProject");
    case "local": return t(locale, "docsScopeLocal");
    default: return scope;
  }
}

export function DocsPanel({ bridge, board, locale, onChanged, testId }: DocsPanelProps) {
  const [docs, setDocs] = useState<MemDocs | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const [writeError, setWriteError] = useState("");
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [scope, setScope] = useState("");
  const [note, setNote] = useState("");
  const [appending, setAppending] = useState(false);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const d = await bridge.MemoryDocs(board);
      setDocs(d ?? null);
      setDrafts({});
    } catch (err) {
      setDocs(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [bridge, board]);

  useEffect(() => {
    void load();
  }, [load]);

  // 追加的默认范围：有工作区级就落工作区级，否则第一个可写范围。
  useEffect(() => {
    if (scope) return;
    const scopes = docs?.scopes ?? [];
    const pick = scopes.find((s) => s.scope === "project") ?? scopes[0];
    if (pick) setScope(pick.scope);
  }, [docs, scope]);

  const saveDoc = useCallback(async (path: string) => {
    const body = drafts[path];
    if (body === undefined) return;
    setBusyPath(path);
    setWriteError("");
    try {
      await bridge.MemoryDocWrite(board, path, body);
      setSavedPath(path);
      setDocs((d) => (d ? { ...d, docs: d.docs.map((x) => (x.path === path ? { ...x, body, bytes: new TextEncoder().encode(body).length } : x)) } : d));
      setDrafts((d) => {
        const next = { ...d };
        delete next[path];
        return next;
      });
      onChangedRef.current?.();
    } catch (err) {
      setWriteError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyPath(null);
    }
  }, [bridge, board, drafts]);

  const noteTrim = note.trim();
  const append = useCallback(async () => {
    const text = noteTrim;
    const target = (docs?.scopes ?? []).find((s) => s.scope === scope)?.path;
    if (!text || !target || appending) return;
    setAppending(true);
    setWriteError("");
    try {
      await bridge.MemoryDocAppend(board, target, text);
      setNote("");
      onChangedRef.current?.();
      await load();
    } catch (err) {
      setWriteError(err instanceof Error ? err.message : String(err));
    } finally {
      setAppending(false);
    }
  }, [noteTrim, scope, docs, appending, bridge, board, load]);

  if (loading) {
    return <div className="md-state" role="status"><Loader2 className="mb-spin" aria-hidden="true" /> {t(locale, "loading")}</div>;
  }
  if (error || !docs) {
    return (
      <div className="md-state md-state--error" role="alert" data-testid={`${testId ?? "mem-docs"}-error`}>
        <AlertCircle aria-hidden="true" />
        <span>{error || t(locale, "docsEngineDown")}</span>
        <button type="button" className="mb-btn" onClick={() => void load()}>
          <RefreshCw aria-hidden="true" />
          {t(locale, "retry")}
        </button>
      </div>
    );
  }

  const scopes = docs.scopes ?? [];
  return (
    <div className="md" data-testid={testId ?? "mem-docs"}>
      <p className="md-hint">{t(locale, "docsHint")}</p>

      {scopes.length > 0 && (
        <form
          className="md-append"
          onSubmit={(e) => {
            e.preventDefault();
            void append();
          }}
        >
          <select className="mb-select" aria-label={t(locale, "level")} value={scope} onChange={(e) => setScope(e.target.value)}>
            {scopes.map((s) => (
              <option key={s.scope} value={s.scope}>{scopeName(locale, s.scope)}</option>
            ))}
          </select>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(locale, "docsAppendPh")}
            aria-label={t(locale, "docsAppendPh")}
          />
          <button type="submit" className="mb-btn" disabled={!note.trim() || appending}>
            {t(locale, "docsAppendBtn")}
          </button>
        </form>
      )}

      {writeError && (
        <p className="mb-error" role="alert">
          <AlertCircle aria-hidden="true" />
          {t(locale, "actionFailed")}：{writeError}
        </p>
      )}

      {docs.docs.length === 0 ? (
        <div className="md-state" role="status"><Inbox className="mb-state-icon" aria-hidden="true" /> {t(locale, "docsEmpty")}</div>
      ) : (
        <div className="md-list">
          {docs.docs.map((d) => {
            const draft = drafts[d.path];
            const dirty = draft !== undefined;
            return (
              <section key={d.path} className="md-doc" data-testid="mem-doc">
                <header className="md-doc-head">
                  <span className="mb-badge">{scopeName(locale, d.scope)}</span>
                  <span className="mb-mono md-doc-path" title={d.path}>{d.path}</span>
                  {dirty && (
                    <button
                      type="button"
                      className="mb-btn mb-btn--primary"
                      disabled={busyPath !== null}
                      onClick={() => void saveDoc(d.path)}
                    >
                      {busyPath === d.path ? t(locale, "saving") : t(locale, "docsSave")}
                    </button>
                  )}
                  {!dirty && savedPath === d.path && <span className="md-saved" role="status">{t(locale, "docsSaved")}</span>}
                </header>
                <textarea
                  className="md-doc-body"
                  value={draft ?? d.body}
                  readOnly={!d.writable}
                  spellCheck={false}
                  aria-label={d.path}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDrafts((prev) => {
                      const next = { ...prev };
                      if (v === d.body) delete next[d.path];
                      else next[d.path] = v;
                      return next;
                    });
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "s") {
                      e.preventDefault();
                      if (dirty) void saveDoc(d.path);
                    }
                  }}
                />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
