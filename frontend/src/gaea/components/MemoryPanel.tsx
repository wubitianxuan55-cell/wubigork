// MemoryPanel.tsx — 办公板块的记忆面板挂载点（2026-11-29 记忆体系从零重建）。
//
// 面板本体是共享件 components/memory/BoardMemoryPanel（办公 / 文学 / 绘梦共用）：
// 记忆｜规则文档｜反馈三页，数据自取自存。这里只做三件板块相关的事：把办公树的桥
// 传进去、指明板块键与运行模式、接上本板块的 AI 反馈区。
import { BoardMemoryPanel } from "../../components/memory/BoardMemoryPanel";
import { app } from "../lib/bridge";
import { useI18n } from "../lib/i18n";
import { openMemoryHubLayer } from "../../events";
import { saveExportBlob } from "../lib/saveFile";
import { MemoMarkdown } from "./MemoMarkdown";

export function MemoryPanel() {
  const { locale } = useI18n();
  return (
    <BoardMemoryPanel
      bridge={app}
      source="office"
      hasModes
      locale={locale}
      renderMarkdown={(text) => <MemoMarkdown text={text} streaming={false} />}
      saveFeedbackFile={saveExportBlob}
      onOpenFeedbackAll={() => openMemoryHubLayer("feedback")}
      testId="memory-view"
    />
  );
}

export default MemoryPanel;
