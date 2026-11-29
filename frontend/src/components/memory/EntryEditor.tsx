// components/memory/EntryEditor.tsx — 记一条 / 改一条（行内，笔记形态）。
//
// 界面手写直接存是两种写入口之一（另一种是引擎里的 remember 工具，恒弹确认卡）。
// 新建 = 便签：只有一个输入框，第一行是标题、紧接的短句是摘要、其余是正文
// （capture.ts）；类型 / 固化 / 落点是便签下面一排小开关，引用键与标签收在
// 「更多选项」里——不让一上来就是七格表单。编辑 = 标题、摘要、正文三处直接改。
//
// 存之前先查近邻：可见范围里已有相近的记忆时摆出来，让确认人选「改为编辑那条」
// 还是「仍存为新条」（撞名后端会直接拒绝）。改引用键先 Rename 再存，旧版本与使用
// 计数跟着走。

import { useEffect, useRef, useState } from "react";
import { PushpinFilled, PushpinOutlined } from "@ant-design/icons";
import { AlertCircle, Loader2 } from "../../gaea/icons";
import { EntryBadges } from "./EntryBadges";
import { capturePreview, parseCapture } from "./capture";
import { t } from "./i18n";
import type { MemBridge, MemEntry, MemLocale, MemWorkspace } from "./types";
import { draftEntry, entryKeyOf, sameEntry, suggestName } from "./types";

export interface EntryEditorProps {
  bridge: MemBridge;
  locale?: MemLocale;
  /** null = 新建（便签）。 */
  entry: MemEntry | null;
  /** 新建时记到哪个板块（板块键）。 */
  draftSource: string;
  /** 新建时的默认落点：目录键（空 = 板块级）与层级。 */
  draftDir?: string;
  draftLevel?: "board" | "workspace";
  /** 给不给「模式」选择（只有分运行模式的板块才有意义）。 */
  allowModes?: boolean;
  /** 关闭：saved 有值 = 存好了；无值 = 放弃。 */
  onDone: (saved?: MemEntry) => void;
  /** 「改为编辑那条」：把编辑器切到另一条已有记忆（由挂载方换 entry）。 */
  onSwitchTarget?: (target: MemEntry) => void;
  /** 抬头那行小字（默认「记一条」/「编辑」）。聊天里模型提出、尚未落盘的便签
   *  以 entry 形态预填进来，抬头写「模型想记一条」，不写成「编辑」。 */
  kicker?: string;
}

const TYPE_OPTIONS = ["user", "feedback", "project", "reference"] as const;
const MODE_OPTIONS = ["", "cost", "proposal"] as const;
const NAME_RE = /^[\p{Script=Han}a-z0-9-]+$/u;
const EMPTY_CAPTURE = { title: "", summary: "", body: "" };

function splitTags(s: string): string[] {
  return [...new Set(s.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean))].slice(0, 8);
}

function typeName(locale: MemLocale | undefined, x: string): string {
  switch (x) {
    case "user": return t(locale, "tyUser");
    case "feedback": return t(locale, "tyFeedback");
    case "project": return t(locale, "tyProject");
    default: return t(locale, "tyReference");
  }
}

function modeName(locale: MemLocale | undefined, m: string): string {
  return m === "cost" ? t(locale, "modeCost") : m === "proposal" ? t(locale, "modeProposal") : t(locale, "generalMode");
}

function scopeLabel(locale: MemLocale | undefined, w: MemWorkspace): string {
  if (w.level === "board") return t(locale, "lvBoard");
  return `${w.name || w.path || w.key}${w.current ? ` · ${t(locale, "currentTag")}` : ""}`;
}

export function EntryEditor(p: EntryEditorProps) {
  const { bridge, locale, entry } = p;
  const switchTarget = p.onSwitchTarget;
  const source = entry?.source ?? p.draftSource;

  // 便签（新建）：整段文本；编辑：三处分开。
  const [text, setText] = useState("");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [summary, setSummary] = useState(entry?.summary ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const captured = entry ? null : parseCapture(text);
  const curTitle = entry ? title.trim() : (captured?.title ?? "");
  const curSummary = entry ? summary.trim() : (captured?.summary ?? "");
  const curBody = entry ? body : (captured?.body ?? "");

  const [type, setType] = useState(entry?.type || "project");
  const [mode, setMode] = useState(entry?.mode ?? "");
  const [pinned, setPinned] = useState(!!entry?.pinned);
  const [tagsText, setTagsText] = useState((entry?.tags ?? []).join(", "));
  const [name, setName] = useState(entry?.id ?? "");
  const [dir, setDir] = useState(entry?.dir ?? p.draftDir ?? "");
  const [level, setLevel] = useState<"board" | "workspace">(
    entry ? (entry.level === "board" ? "board" : "workspace") : (p.draftLevel ?? "workspace"),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [neighbors, setNeighbors] = useState<MemEntry[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [workspaces, setWorkspaces] = useState<MemWorkspace[]>([]);
  const captureRef = useRef<HTMLTextAreaElement>(null);

  // 新建时列本板块的归属目录，给「落在哪里」一个可选清单；编辑已有条目不改归属
  // （换归属是「移动」，在归属面板里做）。
  useEffect(() => {
    if (entry || !source) return;
    let cancelled = false;
    bridge.MemoryWorkspaces(source)
      .then((ws) => {
        if (!cancelled) setWorkspaces((ws ?? []).filter((w) => !w.hidden && w.level !== "unclaimed"));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [bridge, entry, source]);

  // 存前查近邻：内容变了 400ms 后问一次；空草稿不问。
  const probe = useMemoKey(`${curTitle}\n${curSummary}\n${curBody}`.slice(0, 600));
  useEffect(() => {
    if (!source || !probe.trim()) {
      setNeighbors(null);
      return;
    }
    let cancelled = false;
    setChecking(true);
    const timer = setTimeout(() => {
      const draft: MemEntry = {
        ...(entry ?? draftEntry(source)),
        source, board: source, dir, level,
        title: curTitle, summary: curSummary, body: curBody,
        type, mode: mode || undefined,
      };
      bridge.MemoryNeighbors(draft)
        .then((list) => {
          if (cancelled) return;
          setNeighbors((list ?? []).filter((n) => !sameEntry(n, entry)).slice(0, 3));
        })
        .catch(() => {
          if (!cancelled) setNeighbors(null);
        })
        .finally(() => {
          if (!cancelled) setChecking(false);
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [bridge, probe, source, dir, level, type, mode, entry, curTitle, curSummary, curBody]);

  const finalName = (name.trim() || suggestName(curTitle)).toLowerCase();
  const nameError = finalName && !NAME_RE.test(finalName) ? t(locale, "fieldNamePh") : "";
  const canSave = !!curTitle && !!source && !saving && !nameError;
  const preview = entry ? "" : capturePreview(captured ?? EMPTY_CAPTURE);

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    setError("");
    try {
      const payload: MemEntry = {
        ...(entry ?? draftEntry(source)),
        source, board: source, dir, level,
        id: finalName,
        title: curTitle, summary: curSummary, body: curBody,
        type, mode, pinned, tags: splitTags(tagsText),
      };
      // 没有引用键的 entry（聊天里模型提出、还没落盘的便签）是新建，不走改名。
      if (entry && entry.id && entry.id !== finalName) {
        // 改引用键：先把文件改名（旧版本与使用计数跟过去），再写新内容。
        const renamed = await bridge.MemoryRename(entry.source, entry.dir ?? "", entry.id, finalName);
        payload.dir = renamed.dir ?? payload.dir;
      }
      const saved = await bridge.MemorySave(payload);
      p.onDone(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const hasNeighbors = !!neighbors && neighbors.length > 0;
  const wsOptions = workspaces.filter((w) => w.level === "workspace");

  return (
    <form
      className="me"
      data-testid="mem-editor"
      aria-label={p.kicker ?? (entry ? t(locale, "edit") : t(locale, "newEntry"))}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <header className="me-head">
        <span className="me-kicker">{p.kicker ?? (entry ? t(locale, "edit") : t(locale, "newEntry"))}</span>
        {entry?.id ? <span className="me-id" title={entry.id}>{entry.id}</span> : null}
        <span className="me-head-actions">
          <button type="button" className="mb-btn mb-btn--ghost" disabled={saving} onClick={() => p.onDone()}>
            {t(locale, "cancel")}
          </button>
          <button type="submit" className="mb-btn mb-btn--primary" disabled={!canSave}>
            {saving ? t(locale, "saving") : hasNeighbors ? t(locale, "stillSave") : entry ? t(locale, "save") : t(locale, "jotDown")}
          </button>
        </span>
      </header>

      {entry ? (
        <div className="me-note">
          <input
            className="me-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t(locale, "fieldTitle")}
            aria-label={t(locale, "fieldTitle")}
            maxLength={120}
            autoFocus
          />
          <input
            className="me-summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={t(locale, "fieldSummaryPh")}
            aria-label={t(locale, "fieldSummary")}
            maxLength={160}
          />
          <textarea
            className="me-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t(locale, "fieldBodyPh")}
            aria-label={t(locale, "fieldBody")}
            rows={10}
          />
        </div>
      ) : (
        <div className="me-note">
          <textarea
            ref={captureRef}
            className="me-body me-capture"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t(locale, "capturePh")}
            aria-label={t(locale, "captureLabel")}
            rows={7}
            autoFocus
          />
          <div className={`me-live${preview ? "" : " is-hint"}`} aria-live="polite" data-testid="mem-capture-preview">
            {preview || t(locale, "captureHint")}
          </div>
        </div>
      )}

      <div className="me-tools">
        <span className="me-seg" role="group" aria-label={t(locale, "type")}>
          {TYPE_OPTIONS.map((x) => (
            <button
              key={x}
              type="button"
              className={type === x ? "is-on" : undefined}
              aria-pressed={type === x}
              onClick={() => setType(x)}
              title={typeName(locale, x)}
            >
              {typeName(locale, x)}
            </button>
          ))}
        </span>
        {p.allowModes && (
          <span className="me-seg" role="group" aria-label={t(locale, "mode")}>
            {MODE_OPTIONS.map((m) => (
              <button
                key={m || "general"}
                type="button"
                className={mode === m ? "is-on" : undefined}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {modeName(locale, m)}
              </button>
            ))}
          </span>
        )}
        {entry ? (
          <span className="me-owner"><EntryBadges entry={entry} locale={locale} /></span>
        ) : (
          <label className="me-owner-select">
            <span>{t(locale, "level")}</span>
            <select
              value={level === "board" ? "__board" : dir}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "__board") {
                  setLevel("board");
                  setDir("");
                } else {
                  setLevel("workspace");
                  setDir(v);
                }
              }}
            >
            <option value="__board">{t(locale, "lvBoard")}</option>
            <option value="">{t(locale, "lvCurrentWorkspace")}</option>
            {wsOptions.map((w) => (
                <option key={w.key} value={w.key}>{scopeLabel(locale, w)}</option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className={`me-pin${pinned ? " is-on" : ""}`}
          aria-pressed={pinned}
          title={t(locale, "fieldPinned")}
          onClick={() => setPinned((v) => !v)}
        >
          {pinned ? <PushpinFilled aria-hidden="true" /> : <PushpinOutlined aria-hidden="true" />}
          {t(locale, "stPinned")}
        </button>
        <details className="me-more">
          <summary>{t(locale, "moreOptions")}</summary>
          <label className="me-field">
            <span>{t(locale, "tags")}</span>
            <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="a, b, c" />
          </label>
          <label className="me-field">
            <span>{t(locale, "fieldName")}</span>
            <input
              className="mb-mono"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={finalName || t(locale, "fieldNamePh")}
              spellCheck={false}
            />
          </label>
          {nameError && <p className="me-hint" role="alert">{nameError}</p>}
        </details>
      </div>

      {(hasNeighbors || checking) && (
        <section className="me-neighbors" aria-label={t(locale, "neighbors")} data-testid="mem-editor-neighbors">
          <span className="me-neighbors-title">
            {checking && <Loader2 className="mb-spin" aria-hidden="true" />}
            {hasNeighbors ? t(locale, "neighborHint") : t(locale, "neighbors")}
          </span>
          {(neighbors ?? []).map((n) => (
            <div key={entryKeyOf(n)} className="me-neighbor">
              <span className="me-neighbor-title">{n.title || n.id}</span>
              {n.summary && <span className="me-neighbor-summary">{n.summary}</span>}
              <EntryBadges entry={n} locale={locale} />
              {switchTarget && !sameEntry(n, entry) && (
                <button type="button" className="mb-btn mb-btn--ghost" onClick={() => switchTarget(n)}>
                  {t(locale, "editNeighbor")}
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {error && (
        <p className="mb-error" role="alert" tabIndex={-1}>
          <AlertCircle aria-hidden="true" />
          {error}
        </p>
      )}
    </form>
  );
}

/** probe 的稳定键：内容不变则键不变（避免每次渲染造新串进依赖）。 */
function useMemoKey(s: string): string {
  const ref = useRef(s);
  if (ref.current !== s) ref.current = s;
  return ref.current;
}
