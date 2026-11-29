// HuimengMemorySeat（绘梦的记忆席位）— 2026-11-29 记忆体系从零重建。
//
// 用户拍板：绘梦「只留席位和管理面板」。绘梦没有对话引擎，记忆暂无注入点——
// 所以这里不是第四套记忆，只是同一套系统里的一个板块位（板块键 huimeng）：
// 能记、能看、能改，等绘梦有了会话，这些条目就会被那个会话看到。面板本体是
// 共享件 components/memory/BoardMemoryPanel（与办公 / 文学同一件）。
import React from 'react'
import { ReadOutlined } from '@ant-design/icons'
import { BoardMemoryPanel } from '../../components/memory/BoardMemoryPanel'
import { app } from '../../gaea/lib/bridge'
import { useI18n } from '../../gaea/lib/i18n'
import { MemoMarkdown } from '../../gaea/components/MemoMarkdown'
import { openMemoryHubLayer } from '../../events'
import { saveExportBlob } from '../../gaea/lib/saveFile'

export const HuimengMemorySeat: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { locale } = useI18n()
  return (
    <section className="ig-seat v3-zone" aria-label="绘梦记忆" data-testid="huimeng-memory-seat">
      <header className="ig-seat-head">
        <button type="button" className="ig-seat-back" onClick={onClose} aria-label="回到生成台">
          <ReadOutlined aria-hidden />
          回到生成台
        </button>
        <div className="ig-seat-title">
          <strong>绘梦记忆</strong>
          <span className="ig-seat-sub">席位：绘梦暂无对话引擎，这里记下的条目还不会进任何会话；与办公、文学、聊天各记各的。</span>
        </div>
      </header>
      <div className="ig-seat-body">
        <BoardMemoryPanel
          bridge={app}
          source="huimeng"
          locale={locale}
          docs={false}
          hideTitle
          renderMarkdown={(text) => <MemoMarkdown text={text} streaming={false} />}
          saveFeedbackFile={saveExportBlob}
          onOpenFeedbackAll={() => openMemoryHubLayer("feedback")}
          testId="huimeng-memory"
        />
      </div>
    </section>
  )
}

export default HuimengMemorySeat
