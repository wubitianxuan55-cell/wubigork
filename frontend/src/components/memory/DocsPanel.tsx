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

function fileName(path: string): string {
  const parts = path.replace(/[\\/]+$/, "").split(/[\\/]/);
  return parts[parts.length - 1] || path;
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
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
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

  useEffect(() => {
    const list = docs?.docs ?? [];
    setSelectedPath((previous) =>
      previous && list.some((doc) => doc.path === previous) ? previous : list[0]?.path ?? null,
    );
  }, [docs]);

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
  const dirtyCount = Object.keys(drafts).length;
  const append = useCallback(async () => {
    const text = noteTrim;
    const target = (docs?.scopes ?? []).find((s) => s.scope === scope)?.path;
    if (!text || !target || appending || dirtyCount > 0) return;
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
  }, [noteTrim, scope, docs, appending, dirtyCount, bridge, board, load]);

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
  const selected = docs.docs.find((doc) => doc.path === selectedPath) ?? docs.docs[0] ?? null;
  const selectedDraft = selected ? drafts[selected.path] : undefined;
  const selectedBody = selected ? (selectedDraft ?? selected.body) : "";
  const selectedDirty = selectedDraft !== undefined;
  const selectedBytes = new TextEncoder().encode(selectedBody).length;
  const selectedLines = selectedBody ? selectedBody.split("\n").length : 0;

  return (
    <div className="md" data-testid={testId ?? "mem-docs"}>
      <header className="md-command">
        <div className="md-command-copy">
          <strong>{t(locale, "docsTitle")}</strong>
          <p className="md-hint">
            {dirtyCount > 0 ? t(locale, "docsSaveBeforeAppend") : t(locale, "docsHint")}
          </p>
        </div>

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
            <button
              type="submit"
              className="mb-btn"
              disabled={!note.trim() || appending || dirtyCount > 0}
              title={dirtyCount > 0 ? t(locale, "docsSaveBeforeAppend") : undefined}
            >
              {t(locale, "docsAppendBtn")}
            </button>
          </form>
        )}
      </header>

      {writeError && (
        <p className="mb-error" role="alert">
          <AlertCircle aria-hidden="true" />
          {t(locale, "actionFailed")}：{writeError}
        </p>
      )}

      {docs.docs.length === 0 ? (
        <div className="md-state" role="status"><Inbox className="mb-state-icon" aria-hidden="true" /> {t(locale, "docsEmpty")}</div>
      ) : (
        <div className="md-workspace">
          <aside className="md-index" aria-label={t(locale, "docsTitle")}>
            <header className="md-index-head">
              <span>{t(locale, "docsIndexTitle")}</span>
              <span>{docs.docs.length}</span>
            </header>
            <ul className="md-index-list">
              {docs.docs.map((d) => {
                const dirty = drafts[d.path] !== undefined;
                const active = selected?.path === d.path;
                return (
                  <li key={d.path} data-testid="mem-doc">
                    <button
                      type="button"
                      className={`md-index-item${active ? " is-active" : ""}`}
                      aria-current={active ? "true" : undefined}
                      onClick={() => setSelectedPath(d.path)}
                    >
                      <span className="md-index-topline">
                        <span className="md-scope-chip">{scopeName(locale, d.scope)}</span>
                        {!d.writable && <span className="md-index-lock">{t(locale, "docsReadonly")}</span>}
                        {dirty && <i className="md-dirty-dot" title={t(locale, "docsUnsaved")} />}
                      </span>
                      <strong>{fileName(d.path)}</strong>
                      <span className="mb-mono md-index-path" title={d.path}>{d.path}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {selected && (
            <section className="md-editor" aria-label={fileName(selected.path)}>
              <header className="md-editor-head">
                <div className="md-editor-title">
                  <span className="md-editor-kicker">{scopeName(locale, selected.scope)}</span>
                  <strong>{fileName(selected.path)}</strong>
                  <span className="mb-mono md-doc-path" title={selected.path}>{selected.path}</span>
                </div>
                <div className="md-editor-actions">
                  {selectedDirty && <span className="md-unsaved">{t(locale, "docsUnsaved")}</span>}
                  {!selectedDirty && savedPath === selected.path && <span className="md-saved" role="status">{t(locale, "docsSaved")}</span>}
                  {selectedDirty && (
                    <button
                      type="button"
                      className="mb-btn mb-btn--primary"
                      disabled={busyPath !== null}
                      onClick={() => void saveDoc(selected.path)}
                    >
                      {busyPath === selected.path ? t(locale, "saving") : t(locale, "docsSave")}
                    </button>
                  )}
                </div>
              </header>
              <div className="md-editor-paper">
                <textarea
                  className="md-doc-body"
                  value={selectedBody}
                  readOnly={!selected.writable}
                  spellCheck={false}
                  aria-label={selected.path}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDrafts((prev) => {
                      const next = { ...prev };
                      if (v === selected.body) delete next[selected.path];
                      else next[selected.path] = v;
                      return next;
                    });
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "s") {
                      e.preventDefault();
                      if (selectedDirty) void saveDoc(selected.path);
                    }
                  }}
                />
              </div>
              <footer className="md-editor-foot">
                <span>{selected.writable ? t(locale, "docsWritable") : t(locale, "docsReadonly")}</span>
                <span>{t(locale, "docsMetrics", { lines: selectedLines, bytes: selectedBytes })}</span>
                <span className="md-save-hint">{t(locale, "docsShortcutSave")}</span>
              </footer>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
