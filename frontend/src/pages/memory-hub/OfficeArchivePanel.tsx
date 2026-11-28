// OfficeArchivePanel.tsx — 办公记忆库的「归档」页（记忆中枢看板重构，2026-11-28）。
// 自 gaea/components/memoryhub/OfficeMemoryLibrary.tsx 的归档 tab 原样抽出：分页归档列表
// （GaeaMemoryArchivedList，响应带 retentionDays）、「归档保留 N 天」说明与保留期设置
// （钳制 1–730）、超期清理的两步确认（清理超期归档 → Modal.confirm →
// GaeaMemoryCleanupArchived）、单条恢复与批量恢复（多选）。自包含：自己调 bridge，写操作
// 成功后以 onChanged 通知挂载方刷新总览。
// 与旧库的差别只在失败呈现：旧库把列表读取失败吞成空列表（看上去就是「暂无归档」），
// 这里如实显示失败原因并可重试；写操作失败不再只进控制台，改为 message.error 提示。
import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, message } from "antd";
import { RefreshCw, Rollback, Trash2 } from "../../gaea/icons";
import { app } from "../../gaea/lib/bridge";
import type { MemoryArchivedView } from "../../gaea/lib/types";
import { EmptyState } from "../../gaea/components/EmptyState";
import { errText } from "../../utils/errText";

const ARCHIVE_PAGE = 50;

export interface OfficeArchivePanelProps {
  /** 任一写操作（恢复 / 批量恢复 / 清理 / 改保留期）成功后通知挂载方刷新总览。 */
  onChanged?: () => void;
}

/** 读取失败条：原因 + 重试（重试原样重发上一次失败的那一页请求）。 */
function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-err/30 bg-del-bg px-3 py-2 text-[11px] text-err" role="alert">
      <span className="flex-1 min-w-0 break-words leading-relaxed">读取归档失败：{text}</span>
      <button
        type="button"
        className="shrink-0 inline-flex items-center gap-1 px-2 h-6 rounded-md border border-err/40 text-err text-[11px] cursor-pointer hover:bg-err/10 transition-colors"
        onClick={onRetry}
      >
        <RefreshCw size={11} />
        重试
      </button>
    </div>
  );
}

export function OfficeArchivePanel({ onChanged }: OfficeArchivePanelProps): JSX.Element {
  const [archives, setArchives] = useState<MemoryArchivedView[]>([]);
  const [archTotal, setArchTotal] = useState(0);
  const [retentionDays, setRetentionDays] = useState(90);
  const [archLoading, setArchLoading] = useState(false);
  const [archOffset, setArchOffset] = useState(0);
  const [archError, setArchError] = useState<string | null>(null);
  // 最近一次失败的读取：重试原样重发。首页重载失败不能当成「加载更多」重发，
  // 否则会把下一页接在旧列表后面。
  const [archRetry, setArchRetry] = useState<{ offset: number; append: boolean } | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [retentionInput, setRetentionInput] = useState<number | null>(null);
  const [savingRetention, setSavingRetention] = useState(false);
  // 请求序号：迟到的旧响应丢弃，不覆盖新列表。
  const loadSeq = useRef(0);

  // 分页加载：首载 / 恢复 / 清理后传 (0, false) 重载第一页，「加载更多」传 (archOffset, true) 追加。
  const loadArchives = useCallback(async (offset: number, append: boolean) => {
    const seq = ++loadSeq.current;
    setArchLoading(true);
    setArchError(null);
    try {
      const page = await app.MemoryArchivedList(ARCHIVE_PAGE, offset);
      if (seq !== loadSeq.current) return;
      setArchRetry(null);
      setRetentionDays(page.retentionDays ?? 90);
      setArchTotal(page.total);
      setArchOffset(offset + page.items.length);
      setArchives((prev) => (append ? [...prev, ...page.items] : page.items));
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setArchError(errText(err, String(err)));
      setArchRetry({ offset, append });
    } finally {
      if (seq === loadSeq.current) setArchLoading(false);
    }
  }, []);

  // 挂载即读第一页（旧库是切到归档 tab 时读；何时显示本面板由挂载方决定）。
  useEffect(() => {
    void loadArchives(0, false);
  }, [loadArchives]);

  const retryArchives = useCallback(() => {
    void loadArchives(archRetry?.offset ?? 0, archRetry?.append ?? false);
  }, [archRetry, loadArchives]);

  // 超期清理：两步——先弹确认（写明天数与不可撤销），确认后才硬删除。
  const handleCleanupArchived = useCallback(() => {
    Modal.confirm({
      title: `清理 ${retentionDays} 天前归档？`,
      content: `归档超过 ${retentionDays} 天的事实将被永久删除（溯源留档 purge-audit.jsonl），误归档可在 ${retentionDays} 天内恢复，此操作不可撤销`,
      okText: "清理",
      cancelText: "取消",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const n = await app.MemoryCleanupArchived();
          message.success(`已清理 ${n} 条超期归档`);
        } catch (err) {
          message.error(`清理失败：${errText(err, String(err))}`);
          return;
        }
        await loadArchives(0, false);
        onChanged?.();
      },
    });
  }, [retentionDays, loadArchives, onChanged]);

  // 恢复归档事实回活跃列表（误归档可在保留期内一键恢复）。
  const handleUnarchive = useCallback(async (name: string) => {
    setRestoring(name);
    try {
      await app.MemoryUnarchive(name);
      message.success(`已恢复「${name}」回活跃记忆`);
      await loadArchives(0, false);
      onChanged?.();
    } catch (err) {
      message.error(`恢复失败：${errText(err, String(err))}`);
    } finally {
      setRestoring(null);
    }
  }, [loadArchives, onChanged]);

  // 批量恢复选中的归档事实（成功后清空选择并刷新）。
  const handleUnarchiveBatch = useCallback(async () => {
    const names = Array.from(selected);
    if (names.length === 0) return;
    setRestoring("batch");
    try {
      const n = await app.MemoryUnarchiveBatch(names);
      message.success(`已批量恢复 ${n} 条归档记忆`);
      setSelected(new Set());
      await loadArchives(0, false);
      onChanged?.();
    } catch (err) {
      message.error(`批量恢复失败：${errText(err, String(err))}`);
    } finally {
      setRestoring(null);
    }
  }, [selected, loadArchives, onChanged]);

  // 保存归档保留期（天）。
  const handleSaveRetention = useCallback(async () => {
    if (retentionInput == null) return;
    setSavingRetention(true);
    try {
      await app.MemorySetRetentionDays(retentionInput);
      message.success(`归档保留期已设为 ${retentionInput} 天`);
      setRetentionDays(retentionInput);
      setRetentionInput(null);
      onChanged?.();
    } catch (err) {
      message.error(`保存失败：${errText(err, String(err))}`);
    } finally {
      setSavingRetention(false);
    }
  }, [retentionInput, onChanged]);

  const firstPageFailed = archError !== null && archives.length === 0;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4">
      {firstPageFailed ? (
        // 首页都没读到：只报失败，不拿默认 90 天的保留期横幅和「暂无归档」冒充事实。
        <div className="py-10">
          <LoadError text={archError} onRetry={retryArchives} />
        </div>
      ) : (
        <>
          {/* 工具条：清理超期归档（旧库在页面工具条右侧；面板自包含后随页带走，位置不变） */}
          <div className="pt-2 pb-1 flex items-center">
            <button
              type="button"
              className="ml-auto inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-border text-fg-faint hover:text-fg hover:bg-bg-soft transition-colors text-[12px]"
              onClick={handleCleanupArchived}
              title="硬删除归档超过 90 天的事实"
            >
              <Trash2 size={13} />
              清理超期归档
            </button>
          </div>
          {/* 保留期说明 + 编辑（retentionDays 由后端下发；可配置保存） */}
          <div className="mb-2 px-3 py-2 rounded-lg bg-bg-elev/60 text-fg-faint text-[11px] leading-relaxed">
            <div className="flex items-center gap-2">
              <span className="flex-1">
                归档保留 {retentionDays} 天，超期可清理；误归档可在保留期内一键恢复。
              </span>
              {retentionInput == null ? (
                <button
                  type="button"
                  className="shrink-0 px-2 h-6 rounded-md border border-border-soft text-fg-faint hover:text-fg hover:bg-bg-soft transition-colors text-[11px]"
                  onClick={() => setRetentionInput(retentionDays)}
                  title="修改归档保留期（天）"
                >
                  修改保留期
                </button>
              ) : (
                <span className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min={1}
                    max={730}
                    value={retentionInput}
                    onChange={(e) => setRetentionInput(e.target.value === "" ? 1 : Math.max(1, Math.min(730, Number(e.target.value))))}
                    className="w-16 px-2 h-6 rounded-md border border-border bg-bg text-fg text-[11px] outline-none focus:border-accent"
                    aria-label="归档保留期天数"
                  />
                  <button
                    type="button"
                    className="px-2 h-6 rounded-md bg-accent/15 text-accent text-[11px] cursor-pointer hover:bg-accent/25 disabled:opacity-50"
                    disabled={savingRetention}
                    onClick={() => void handleSaveRetention()}
                  >
                    {savingRetention ? "保存中…" : "保存"}
                  </button>
                  <button
                    type="button"
                    className="px-2 h-6 rounded-md border border-border-soft text-fg-faint hover:text-fg transition-colors text-[11px]"
                    onClick={() => setRetentionInput(null)}
                  >
                    取消
                  </button>
                </span>
              )}
            </div>
          </div>
          {archLoading && archives.length === 0 ? (
            <div className="py-10 text-center text-fg-faint text-[13px]">加载中…</div>
          ) : archives.length === 0 ? (
            <EmptyState message="暂无归档 — 办公 agent 用 forget/删除操作归档的事实会出现在这里" />
          ) : (
            <>
              {archError && (
                // 续取 / 重载失败：已读到的条目保留，上面贴一条可重试的失败提示。
                <div className="mb-2">
                  <LoadError text={archError} onRetry={retryArchives} />
                </div>
              )}
              {/* 批量操作条：全选 + 恢复选中 */}
              <div className="mb-2 flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-fg-faint cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-accent cursor-pointer"
                    checked={selected.size > 0 && selected.size === archives.length}
                    onChange={(e) => {
                      if (e.target.checked) setSelected(new Set(archives.map((a) => a.name)));
                      else setSelected(new Set());
                    }}
                    aria-label="全选归档"
                  />
                  全选（{archives.length}）
                </label>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md bg-accent/15 text-accent text-[11.5px] cursor-pointer hover:bg-accent/25 disabled:opacity-50"
                  disabled={selected.size === 0 || restoring === "batch"}
                  onClick={() => void handleUnarchiveBatch()}
                >
                  <Rollback size={11} />
                  {restoring === "batch" ? "恢复中…" : `恢复选中（${selected.size}）`}
                </button>
                {selected.size > 0 && (
                  <button
                    type="button"
                    className="text-[11px] text-fg-faint hover:text-fg transition-colors"
                    onClick={() => setSelected(new Set())}
                  >
                    取消选择
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {archives.map((a) => (
                  <div
                    key={a.name}
                    className={`border rounded-lg px-3 py-2 bg-bg-soft/50 hover:opacity-100 transition-opacity ${
                      selected.has(a.name) ? "border-accent/40" : "border-border-soft opacity-70"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="accent-accent cursor-pointer"
                        checked={selected.has(a.name)}
                        onChange={(e) => {
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(a.name);
                            else next.delete(a.name);
                            return next;
                          });
                        }}
                        aria-label={`选择归档 ${a.title || a.name}`}
                      />
                      <span className="badge badge--muted">{a.type}</span>
                      {a.archivedAt && (
                        <span className="text-fg-faint text-[10px] font-mono">
                          {new Date(a.archivedAt).toLocaleDateString()} 归档
                        </span>
                      )}
                      <span className="ml-auto" />
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 px-2 h-6 rounded-md bg-accent/15 text-accent text-[11px] cursor-pointer hover:bg-accent/25 disabled:opacity-50"
                        disabled={restoring === a.name || restoring === "batch"}
                        onClick={() => void handleUnarchive(a.name)}
                        title={`把「${a.title || a.name}」恢复回活跃记忆`}
                      >
                        <Rollback size={11} />
                        {restoring === a.name ? "恢复中…" : "恢复"}
                      </button>
                    </div>
                    <div className="text-fg text-[12px] mt-0.5 truncate">{a.title || a.name}</div>
                    {a.description && (
                      <div className="text-fg-faint text-[10.5px] mt-0.5 line-clamp-2">{a.description}</div>
                    )}
                  </div>
                ))}
              </div>
              {archOffset < archTotal && (
                <button
                  type="button"
                  className="mt-2 w-full py-2 rounded-lg border border-border-soft text-fg-faint text-[12px] cursor-pointer hover:text-fg hover:bg-bg-soft transition-colors disabled:opacity-50"
                  disabled={archLoading}
                  onClick={() => void loadArchives(archOffset, true)}
                >
                  {archLoading ? "加载中…" : `加载更多（${archOffset}/${archTotal}）`}
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
