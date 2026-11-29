// WenxueMemoryPanel — 文学板块的记忆面板挂载点（2026-11-29 记忆体系从零重建）。
//
// 面板本体是共享件 components/memory/BoardMemoryPanel（办公 / 文学 / 绘梦共用）：
// 记忆｜规则文档｜反馈三页，数据自取自存。文学侧只把文学树的桥传进去、接上本板块
// 的 AI 反馈区。2026-11-29 用户反馈「顶部一大堆太占空间」：记忆页不再套 108px
// 的 HubFrame，页眉由共享面板压缩成单条档案标题，把高度留给索引与正文。隐藏作品
// 的记忆在后端列表 / 检索 / 详情里恒滤，面板不需要再判。

import { BoardMemoryPanel } from "../../components/memory/BoardMemoryPanel";
import { app } from "../lib/bridge";
import { useI18n } from "../lib/i18n";
import { openMemoryHubLayer } from "../../events";
import { saveExportBlob } from "../lib/saveFile";
import { MemoMarkdown } from "./MemoMarkdown";

export function WenxueMemoryPanel() {
  const { locale } = useI18n();
  return (
    <BoardMemoryPanel
      bridge={app}
      source="wenxue"
      locale={locale}
      renderMarkdown={(text) => <MemoMarkdown text={text} streaming={false} />}
      saveFeedbackFile={saveExportBlob}
      onOpenFeedbackAll={() => openMemoryHubLayer("feedback")}
      testId="wenxue-memory"
    />
  );
}
