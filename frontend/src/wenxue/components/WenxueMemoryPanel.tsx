// WenxueMemoryPanel — 文学板块的记忆面板挂载点（2026-11-29 记忆体系从零重建）。
//
// 面板本体是共享件 components/memory/BoardMemoryPanel（办公 / 文学 / 绘梦共用）：
// 记忆｜规则文档｜反馈三页，数据自取自存。文学侧只做三件事：页眉沿用三 Hub 的
// WenxueHubFrame、把文学树的桥传进去、接上本板块的 AI 反馈区。隐藏作品的记忆
// 在后端列表 / 检索 / 详情里恒滤，面板不需要再判。

import { BoardMemoryPanel } from "../../components/memory/BoardMemoryPanel";
import { app } from "../lib/bridge";
import { useI18n } from "../lib/i18n";
import { openMemoryHubLayer } from "../../events";
import { saveExportBlob } from "../lib/saveFile";
import { MemoMarkdown } from "./MemoMarkdown";
import { WenxueHubFrame } from "./WenxueHubFrame";

export function WenxueMemoryPanel() {
  const { locale } = useI18n();
  return (
    <WenxueHubFrame
      tone="memory"
      eyebrow="书脑"
      title="文学记忆"
      description="板块级与本书工作区的记忆带入每个会话并按需召回；与办公、聊天、绘梦各记各的，互不可见。"
      metrics={[]}
    >
      <BoardMemoryPanel
        bridge={app}
        source="wenxue"
        locale={locale}
        hideTitle
        renderMarkdown={(text) => <MemoMarkdown text={text} streaming={false} />}
        saveFeedbackFile={saveExportBlob}
        onOpenFeedbackAll={() => openMemoryHubLayer("feedback")}
        testId="wenxue-memory"
      />
    </WenxueHubFrame>
  );
}
