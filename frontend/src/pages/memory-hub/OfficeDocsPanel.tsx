// OfficeDocsPanel.tsx — 办公记忆库的「文档」页（记忆中枢看板重构，2026-11-28）。
// 自 gaea/components/memoryhub/OfficeMemoryLibrary.tsx 的文档 tab 原样抽出：列表仍是
// 共享的 DocEditor（作用域徽标 + 路径 + 正文，就地编辑保存），保存期间 busy 禁用。
// 纯展示、不碰 bridge：文档与加载 / 失败态由挂载方托管（docs / loading / error /
// onRetry），保存走 onSaveDoc、快捷添加走 onRemember，成功后以 onChanged 通知挂载方
// 重取。快捷添加的控件与文案沿用 MemoryPanel「快速添加卡」。
// 四态互斥：加载中 → 失败（原因 + 重试）→ 空（提示 + 快捷添加）/ 列表 + 快捷添加。
import { useMemo, useState } from "react";
import { DocEditor } from "../../gaea/components/DocEditor";
import { EmptyState } from "../../gaea/components/EmptyState";
import { Plus, RefreshCw } from "../../gaea/icons";
import { errText } from "../../utils/errText";

export interface HubDocEntry {
  /** 文档路径（即 SaveDoc 的 path）。 */
  id: string;
  title: string;
  scope: string;
  body: string;
}

export interface OfficeDocsPanelProps {
  docs: HubDocEntry[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** 可写的快捷添加目标（来自 app.Memory().scopes） */
  scopes: { scope: string; path: string }[];
  onSaveDoc: (path: string, body: string) => Promise<void>;
  onRemember: (scope: string, note: string) => Promise<void>;
  onChanged?: () => void;
}

/** 失败条：原因 + 可选的「重试」。加载失败与写操作失败同一口径，色走语义令牌。 */
function FailureBar({ text, retry, onRetry }: { text: string; retry?: boolean; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-err/30 bg-del-bg px-3 py-2 text-[11px] text-err" role="alert">
      <span className="flex-1 min-w-0 break-words leading-relaxed">{text}</span>
      {retry && (
        <button
          type="button"
          className="shrink-0 inline-flex items-center gap-1 px-2 h-6 rounded-md border border-err/40 text-err text-[11px] cursor-pointer hover:bg-err/10 transition-colors disabled:opacity-50"
          onClick={() => onRetry?.()}
          disabled={!onRetry}
        >
          <RefreshCw size={11} />
          重试
        </button>
      )}
    </div>
  );
}

export function OfficeDocsPanel(props: OfficeDocsPanelProps): JSX.Element {
  const { docs, loading, error, onRetry, scopes, onSaveDoc, onRemember, onChanged } = props;
  const [note, setNote] = useState("");
  const [scope, setScope] = useState("");
  // 写操作进行中（同 MemoryPanel 的 busy：文档保存与快捷添加共用一个占位——两者写的是同一批
  // REASONIX 文档，并发放行会互相覆盖；期间 DocEditor 的保存 / 取消与「添加」都禁用）。
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // 选中的作用域仍是合法目标才沿用，否则回落到第一个（同 MemoryPanel）。
  const activeScope = scopes.some((s) => s.scope === scope) ? scope : scopes[0]?.scope ?? "";
  const scopePath = scopes.find((s) => s.scope === activeScope)?.path;

  // HubDocEntry → DocEditor 的 MemoryDoc：id 即路径（卡片头仍是 作用域徽标 + 路径，同旧 tab）。
  const docList = useMemo(() => docs.map((d) => ({ path: d.id, scope: d.scope, body: d.body })), [docs]);

  // 快速添加：成功才清输入并通知挂载方；失败保留原文，原因就地显示。
  const submitNote = async () => {
    const text = note.trim();
    if (!text || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await onRemember(activeScope, text);
      setNote("");
      onChanged?.();
    } catch (err) {
      setActionError(`保存记忆失败：${errText(err, String(err))}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDoc = async (path: string, body: string): Promise<void> => {
    setBusy(true);
    setActionError(null);
    let saved = false;
    try {
      await onSaveDoc(path, body);
      saved = true;
    } catch (err) {
      setActionError(`保存文档失败：${errText(err, String(err))}`);
    } finally {
      setBusy(false);
    }
    if (saved) {
      onChanged?.();
      return;
    }
    // 失败：交还一个永不结算的 Promise。DocEditor 的保存回调没有 catch，它 await 本函数
    // 之后会清草稿、关编辑器——只有不结算才能把草稿留在原地（旧库靠抛出达到同一效果，
    // 代价是一条未处理拒绝）。每次新建且无人引用，随后即可回收。
    return new Promise<never>(() => {});
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* 操作失败条：钉在滚动区外，长列表里滚到下面编辑时也看得见。 */}
      {actionError && !loading && (
        <div className="shrink-0 px-4 pt-2">
          <FailureBar text={actionError} />
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4">
        {loading ? (
          <div className="py-10 text-center text-fg-faint text-[13px]">加载中…</div>
        ) : error ? (
          <div className="py-10">
            <FailureBar text={error} retry onRetry={onRetry} />
          </div>
        ) : (
          <>
            {/* 快速添加（MemoryPanel「快速添加卡」同款：作用域下拉 + 记住… + 添加） */}
            <div className="pt-2 mb-3">
              <div className="text-fg-faint text-[10px] font-semibold uppercase tracking-wider mb-2">快速添加</div>
              <div className="flex items-center gap-2">
                <select
                  className="bg-bg-soft border border-border-soft rounded-lg text-fg text-[12px] px-2.5 py-1.5 outline-none focus:border-accent cursor-pointer"
                  value={activeScope}
                  onChange={(e) => setScope(e.target.value)}
                  aria-label="保存到哪里"
                >
                  {scopes.map((s) => (
                    <option key={s.scope} value={s.scope}>
                      {s.scope === "user" ? "用户" : s.scope === "project" ? "项目" : s.scope === "local" ? "本地" : s.scope}
                    </option>
                  ))}
                </select>
                <input
                  className="flex-1 min-w-0 bg-bg-soft border border-border-soft rounded-lg text-fg text-[12px] px-3 py-1.5 outline-none placeholder:text-fg-faint focus:border-accent"
                  placeholder="记住…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitNote();
                  }}
                  aria-label="记住…"
                />
                <button
                  className="shrink-0 px-3 py-1.5 border-0 rounded-lg bg-accent text-accent-fg text-[12px] font-semibold cursor-pointer hover:brightness-110 active:scale-[0.97] transition-all disabled:opacity-40"
                  onClick={() => void submitNote()}
                  disabled={busy || !note.trim()}
                  type="button"
                >
                  <Plus size={13} className="inline mr-1" />
                  添加
                </button>
              </div>
              {scopePath && (
                <div className="mt-1.5 flex items-center gap-1">
                  <span className="text-fg-faint/40 text-[10px]">保存至:</span>
                  <span className="text-fg-faint/60 text-[10px] font-mono truncate" title={scopePath}>
                    {scopePath}
                  </span>
                </div>
              )}
            </div>
            {docList.length === 0 ? (
              <EmptyState message="暂无文档 — 上方快速添加一条，办公 agent 写入的记忆文档会出现在这里" />
            ) : (
              <DocEditor docs={docList} onSaveDoc={handleSaveDoc} busy={busy} />
            )}
          </>
        )}
      </div>
    </div>
  );
}
