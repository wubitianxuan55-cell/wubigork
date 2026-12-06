// IndexStatus.tsx — 造价数据库板块状态栏上的「语义索引」状态钮（2026-11-26 造价库接入本地
// 模型索引）。平时后台索引器自动维护（写入打脏 → 合并 → 增量对账），这里是「看着它补上」
// 的入口：一眼看出能不能按意思搜，点一下立即补齐。
import { useState } from "react";
import type { CostIndexStatusView } from "../../gaea/lib/types";
import { indexSummary } from "./indexSummary";

/** onBackfill 补齐动作（页面负责调绑定、重读状态、出提示）；这里只管钮的忙闲。 */
export function IndexStatus({ status, onBackfill }: {
  status: CostIndexStatusView | null;
  onBackfill: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  if (!status) return null;
  const s = indexSummary(status);
  // 库里一条可索引的都没有（空库）：没有「索引」可言，不出这个钮。
  if (s.tone === "empty" && s.total === 0) return null;
  return (
    <button
      type="button"
      className="cl-index"
      data-tone={s.tone}
      data-testid="cost-index-status"
      title={s.title}
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void onBackfill().finally(() => setBusy(false));
      }}
    >
      {busy ? "索引补齐中…" : s.text}
    </button>
  );
}
