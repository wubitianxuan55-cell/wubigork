// components/chat/ChatMemorySection.tsx — 聊天右栏的「记忆」入口（2026-11-29 记忆
// 体系重建·包 2）。
//
// 聊天与办公 / 文学 / 绘梦共用一套长期记忆：这里只是入口——一张小卡说明本会话
// 的记忆落在哪里（普通对话 / 当前角色各一份，板块级共享），点开是共享的板块
// 记忆面板（BoardMemoryPanel，按角色作用域）。面板自带开关、搜索、记一条、回收站。
import React, { useEffect, useState } from 'react'
import { Modal } from 'antd'
import { BookOutlined, SettingOutlined } from '@ant-design/icons'
import { app } from '../../gaea/lib/bridge'
import type { MemBoardSession } from '../memory/BoardMemoryPanel'
import { BoardMemoryPanel } from '../memory/BoardMemoryPanel'
import { chatMemoryScope } from './memoryNoteModel'
import './chatMemory.css'

export interface ChatMemorySectionProps {
  /** 话题模式：空或 plain = 普通对话；其余为角色 id。 */
  mode: string
  /** 角色展示名（plain 时不用）。 */
  personaLabel?: string
}

export const ChatMemorySection: React.FC<ChatMemorySectionProps> = ({ mode, personaLabel }) => {
  const scope = chatMemoryScope(mode)
  const [session, setSession] = useState<MemBoardSession | null>(null)
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [open, setOpen] = useState(false)
  // 面板里改了记忆之后 +1，让上面的可见数与「上一轮用到」重取。
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    app.MemoryStatus()
      .then((st) => {
        if (cancelled) return
        setEnabled(st?.enabled ?? null)
        const rows = (st?.boards ?? []).filter((b) => b.board === 'chat')
        setSession(rows.find((b) => b.workspacePath === scope) ?? null)
      })
      .catch(() => {
        if (!cancelled) setSession(null)
      })
    return () => {
      cancelled = true
    }
  }, [scope, tick])

  const who = scope === 'plain' ? '普通对话' : (personaLabel || scope)
  const lastNames = session?.lastRecall?.names ?? []

  return (
    <section className="chat-inspector-section" aria-label="记忆" data-testid="chat-memory-section">
      <div className="chat-inspector-section-title">
        <BookOutlined aria-hidden="true" /> 记忆
      </div>
      <div className="v3-card chat-inspector-card is-col">
        <div className="chat-memory-entry">
          <div className="chat-memory-entry-meta">
            {enabled === false
              ? '记忆总开关已关闭，本会话不注入任何记忆。'
              : session?.ready
                ? (<><strong>{who}</strong> 这一场看得见 {session.visible} 条记忆</>)
                : (<><strong>{who}</strong> 的记忆是独立的一份，别的角色和板块看不到</>)}
            {lastNames.length > 0 && (
              <div className="chat-memory-entry-meta">上一轮用到：{lastNames.slice(0, 3).join('、')}{lastNames.length > 3 ? ' 等' : ''}</div>
            )}
          </div>
          <div className="chat-memory-entry-actions">
            <button type="button" className="chat-inspector-chip" onClick={() => setOpen(true)} aria-label="打开记忆面板">
              <BookOutlined aria-hidden="true" /> 记忆面板
            </button>
          </div>
        </div>
      </div>
      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={860}
        destroyOnHidden
        className="chat-memory-modal"
        title={(
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <SettingOutlined aria-hidden="true" style={{ color: 'var(--gaea-glow)' }} />
            记忆 · {who}
          </span>
        )}
      >
        <BoardMemoryPanel bridge={app} source="chat" workspacePath={scope} docs={false} onChanged={() => setTick((v) => v + 1)} />
      </Modal>
    </section>
  )
}
