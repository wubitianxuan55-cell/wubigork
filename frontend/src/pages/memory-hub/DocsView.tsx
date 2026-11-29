// pages/memory-hub/DocsView.tsx — 「规则文档」页：各板块的 AGENTS.md 层级 + 技能结晶。
//
// 规则文档是「写成人话的规矩」，技能是「跑得起来的流程」——两样都是固化下来、
// 每场会话都带着的东西，所以放在同一页。规则文档走共享 DocsPanel（读该板块当前
// 会话加载到的那一份，追加 / 覆盖立即写盘）。技能结晶 = 流程蒸馏（阶段七 7.2-2：
// journal 历史里跨会话重复的流程 → 候选 → LLM 蒸馏草稿 → 7.2-1 审阅弹窗 → 落审计），
// 原先住在办公记忆面板的「建议」页，记忆体系重建后迁到这里——它不是记忆。

import { useCallback, useEffect, useState } from "react";
import { DocsPanel } from "../../components/memory/DocsPanel";
import { app } from "../../gaea/lib/bridge";
import type { SkillDistillView, SkillRecordResult } from "../../gaea/lib/types";
import { SkillDistillSection } from "../../gaea/components/SkillDistillSection";
import { SkillRecordModal } from "../../gaea/components/SkillRecordModal";
import { LocaleProvider } from "../../gaea/lib/i18n";
import { BOARD_LABEL } from "./logic";

/** 有对话引擎、会加载规则文档的板块（绘梦没有引擎；聊天按角色开会话、不带规则
 *  文档，后端对它直接报「没有规则文档」——所以这里没有它的页）。 */
const DOC_BOARDS = ["office", "wenxue"] as const;

export function DocsView({ onDocsChanged }: { onDocsChanged?: () => void }) {
  const [board, setBoard] = useState<(typeof DOC_BOARDS)[number]>("office");
  return (
    <div className="mh-docs" data-testid="memory-hub-docs">
      <div className="mh-seg" role="group" aria-label="板块">
        {DOC_BOARDS.map((b) => (
          <button key={b} type="button" aria-pressed={board === b} className={board === b ? "is-active" : undefined} onClick={() => setBoard(b)}>
            {BOARD_LABEL[b]}
          </button>
        ))}
      </div>
      <div className="mh-sheet">
        <DocsPanel bridge={app} board={board} onChanged={onDocsChanged} testId={`mem-docs-${board}`} />
      </div>
      <div className="mh-sheet">
        <SkillDistillHost />
      </div>
    </div>
  );
}

/** SkillDistillHost 托管流程蒸馏的视图状态与审阅弹窗（原在办公 App 的会话处理器里）。 */
function SkillDistillHost() {
  const [view, setView] = useState<SkillDistillView | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetched, setFetched] = useState(false);
  const [draft, setDraft] = useState<{ id: string; result: SkillRecordResult } | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setView(await app.SkillDistillCandidates());
    } catch (err) {
      console.warn("[gaea-distill] candidates failed:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // 进页面只拉一次（纯确定性挖掘，零 LLM）；失败静默，分区显示「不可用」。
  useEffect(() => {
    if (fetched) return;
    setFetched(true);
    void refresh();
  }, [fetched, refresh]);

  return (
    <LocaleProvider>
      <section className="mh-distill" data-testid="memory-hub-distill">
        <div className="mh-sheet-head">
          <h2>技能结晶</h2>
          <p>journal 历史里跨会话重复出现的流程。结晶后进技能库；「不再提示」就不再出现。</p>
        </div>
        <SkillDistillSection
          view={view}
          loading={loading}
          onDraft={async (id) => {
            try {
              const res = await app.SkillDistillDraft(id);
              if (res) setDraft({ id, result: res });
            } catch (err) {
              console.warn("[gaea-distill] draft failed:", err);
            }
          }}
          onIgnore={async (id) => {
            try {
              await app.SkillDistillDecide(id, "ignore", "");
            } catch (err) {
              console.warn("[gaea-distill] ignore decide failed:", err);
              return;
            }
            await refresh();
          }}
        />
        {draft && (
          <SkillRecordModal
            open
            preload={draft.result}
            onClose={() => setDraft(null)}
            onSaved={(skillName) => {
              const patternId = draft.id;
              setDraft(null);
              // 审计落账失败不回滚已保存技能（技能本体已生效），告警即可。
              void app.SkillDistillDecide(patternId, "crystallized", skillName)
                .then(() => refresh())
                .catch((err) => console.warn("[gaea-distill] crystallized decide failed:", err));
            }}
          />
        )}
      </section>
    </LocaleProvider>
  );
}
