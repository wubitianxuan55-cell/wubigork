// MergeDuplicatesPanel.tsx — 办公记忆「查重合并」（记忆中枢看板重构，2026-11-28）。
// 自 gaea/components/memoryhub/OfficeMemoryLibrary.tsx 的查重合并弹窗原样抽出：以固定阈值
// 0.55 调 GaeaMemoryDuplicates，逐对列出（保留 ⇄ 重复、相似度、来源徽标）；单对「合并」直接
// 调 GaeaMemoryMerge(keep, [dup])，「全部合并」逐对串行，失败对留在列表里可重试并如实分报
// 成功 / 失败数。旧弹窗的合并本就没有二次确认（后果写在按钮 title 里），这里保持一致；
// 「关闭」交给挂载方——何时显示本面板由挂载方决定，挂载即查重。
// 与旧库的差别只在失败呈现：读取失败不再吞成「暂无」，而是显示原因并可重试；单对合并
// 失败不再只进控制台，改为 message.error 提示。
import { useCallback, useEffect, useRef, useState } from "react";
import { message } from "antd";
import { RefreshCw } from "../../gaea/icons";
import { app } from "../../gaea/lib/bridge";
import type { MemoryDuplicateView } from "../../gaea/lib/types";
import { errText } from "../../utils/errText";

/** 疑似重复的相似度下限：旧库写死的同一值（没有可调控件）。 */
const DUP_THRESHOLD = 0.55;

export interface MergeDuplicatesPanelProps {
  /** 任一合并成功后通知挂载方刷新（替代旧库的 refresh）。 */
  onChanged?: () => void;
  /** 紧凑档：嵌在已有标题的卡片 / 窄栏里用——不出分区标题，列表不设内滚高度（由宿主滚动）。 */
  compact?: boolean;
}

export function MergeDuplicatesPanel({ onChanged, compact }: MergeDuplicatesPanelProps): JSX.Element {
  const [dups, setDups] = useState<MemoryDuplicateView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dupMsg, setDupMsg] = useState<string | null>(null);
  const [merging, setMerging] = useState<string | null>(null);
  // 请求序号：迟到的旧响应丢弃。
  const loadSeq = useRef(0);

  // 查重。旧库是每次打开弹窗查一次；面板由挂载方决定何时显示，所以挂载即查（失败后的重试同此）。
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setLoadError(null);
    try {
      const hits = await app.MemoryDuplicates(DUP_THRESHOLD);
      if (seq !== loadSeq.current) return;
      setDups(hits ?? []);
      setDupMsg(null);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setLoadError(errText(err, String(err)));
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const doMergePair = useCallback(async (keep: string, dup: string) => {
    setMerging(keep);
    try {
      await app.MemoryMerge(keep, [dup]);
    } catch (err) {
      message.error(`合并失败：${errText(err, String(err))}`);
      return;
    } finally {
      setMerging(null);
    }
    setDups((prev) => prev.filter((d) => !(d.keep === keep && d.dup === dup)));
    setDupMsg(`已合并「${dup}」→「${keep}」`);
    onChanged?.();
  }, [onChanged]);

  const doMergeAll = useCallback(async () => {
    setMerging("all");
    try {
      // v4.362：失败可见化——原逐条吞错后无条件清空+报「已合并 N 对」=假成功，
      // 失败对保留在列表里可重试。
      let ok = 0;
      const failedPairs: MemoryDuplicateView[] = [];
      for (const d of [...dups]) {
        try {
          await app.MemoryMerge(d.keep, [d.dup]);
          ok++;
        } catch {
          failedPairs.push(d);
        }
      }
      const failed = dups.length - ok;
      if (failed === 0) {
        setDups([]);
        setDupMsg(`已合并 ${ok} 对重复记忆`);
      } else {
        setDups(failedPairs);
        setDupMsg(`已合并 ${ok} 对，${failed} 对失败，请重试`);
      }
      onChanged?.();
    } finally {
      setMerging(null);
    }
  }, [dups, onChanged]);

  return (
    <div className="flex flex-col gap-2">
      {!compact && <div className="text-fg text-[12px] font-medium">查重合并：疑似重复记忆</div>}
      {dupMsg && <div className="px-3 py-2 rounded-lg bg-bg-elev text-accent text-[11.5px]">{dupMsg}</div>}
      {loading ? (
        <div className={`${compact ? "py-4" : "py-10"} text-center text-fg-faint text-[13px]`}>加载中…</div>
      ) : loadError ? (
        <div className={compact ? "py-1" : "py-2"}>
          <div className="flex items-start gap-2 rounded-lg border border-err/30 bg-del-bg px-3 py-2 text-[11px] text-err" role="alert">
            <span className="flex-1 min-w-0 break-words leading-relaxed">查重失败：{loadError}</span>
            <button
              type="button"
              className="shrink-0 inline-flex items-center gap-1 px-2 h-6 rounded-md border border-err/40 text-err text-[11px] cursor-pointer hover:bg-err/10 transition-colors"
              onClick={() => void load()}
            >
              <RefreshCw size={11} />
              重试
            </button>
          </div>
        </div>
      ) : dups.length === 0 ? (
        <div className="py-6 text-center text-fg-faint text-[12px]">
          {dupMsg ? dupMsg : "没有发现重复"}
        </div>
      ) : (
        <div className={`space-y-1.5 ${compact ? "" : "max-h-[46vh] overflow-auto"}`}>
          {dups.map((d) => (
            <div key={`${d.keep}-${d.dup}`} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-bg-soft/40 text-[12px]">
              <span className="min-w-0 flex-1 truncate">
                <span className="text-fg">{d.keepTitle}</span>
                <span className="text-fg-faint"> ⇄ </span>
                <span className="text-fg-dim">{d.dupTitle}</span>
              </span>
              <span className="shrink-0 text-fg-faint text-[10.5px]">{Math.round(d.score * 100)}%</span>
              {d.source && (
                <span
                  className="shrink-0 px-1.5 rounded text-[10px] leading-5 bg-accent/10 text-accent"
                  title={d.source === "vector" ? "语义向量同义（Nebula 蒸馏向量臂 ≥0.85，词法抓不到的换说法重复）" : "词法相似（textsim）"}
                >
                  {d.source === "vector" ? "向量" : "词法"}
                </span>
              )}
              <button
                className="shrink-0 px-2 h-6 rounded-md bg-accent/15 text-accent text-[11px] cursor-pointer hover:bg-accent/25 disabled:opacity-50"
                disabled={merging !== null}
                onClick={() => void doMergePair(d.keep, d.dup)}
                type="button"
                title={`把「${d.dupTitle}」合并进「${d.keepTitle}」（标签并集、来源删除）`}
              >
                {merging === d.keep ? "合并中…" : "合并"}
              </button>
            </div>
          ))}
        </div>
      )}
      {dups.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="mr-auto text-[11px] text-fg-faint">{dups.length} 对疑似重复</span>
          <button
            className="px-3 h-8 rounded-lg bg-accent text-accent-fg text-[12px] hover:opacity-90 disabled:opacity-50"
            onClick={() => void doMergeAll()}
            disabled={merging !== null}
            type="button"
          >
            {merging === "all" ? "合并中…" : `全部合并（${dups.length} 对）`}
          </button>
        </div>
      )}
    </div>
  );
}
