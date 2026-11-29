// components/chat/MemoryNoteCard.tsx — 消息下的「模型想记一条」便签卡（2026-11-29
// 记忆体系重建·包 2）。
//
// 聊天里模型经 remember 提出记忆时后端不落盘，只随回合结果带回一张预填便签。
// 这张卡就是它的确认面：用户点「看看并存下」打开共享的便签编辑器（EntryEditor，
// 与记忆中枢同一个件），改完按「保存」才写入；「不用了」直接收起。两者都是
// 用户亲手做的决定——模型永远不能替用户记住什么。
import React, { useMemo, useState } from 'react'
import { PushpinOutlined } from '@ant-design/icons'
import { app } from '../../gaea/lib/bridge'
import { EntryEditor } from '../memory/EntryEditor'
import '../memory/memory-browser.css'
import { parseChatMemoryNotes } from './memoryNoteModel'
import './chatMemory.css'

type NoteState = 'idle' | 'open' | 'saved' | 'dismissed'

export const MemoryNoteCard: React.FC<{ value: unknown }> = ({ value }) => {
  const notes = useMemo(() => parseChatMemoryNotes(value), [value])
  const [state, setState] = useState<Record<string, NoteState>>({})
  if (notes.length === 0) return null
  const shown = notes.filter((n) => state[n.id] !== 'dismissed')
  if (shown.length === 0) return null

  return (
    <div className="chat-memory-notes" data-testid="chat-memory-notes">
      {shown.map((n) => {
        const st = state[n.id] ?? 'idle'
        if (st === 'saved') {
          return (
            <div key={n.id} className="chat-memory-note is-settled" role="status" data-testid="chat-memory-note-saved">
              <PushpinOutlined aria-hidden="true" style={{ color: 'var(--chat-accent)' }} />
              已存进记忆 · {n.entry.title}
            </div>
          )
        }
        const nearTitles = n.near.map((x) => x.title || x.id).filter(Boolean)
        return (
          <div key={n.id} className="chat-memory-note" data-testid="chat-memory-note">
            <div className="chat-memory-note-head">
              <span className="chat-memory-note-icon" aria-hidden="true"><PushpinOutlined /></span>
              <div className="chat-memory-note-copy">
                <strong>{n.subject}</strong>
                <small>
                  {n.update
                    ? `这是在更新已有记忆「${n.update}」，存下才会生效。`
                    : '模型想记住这条。你存下它才进长期记忆，不存就什么都不写。'}
                </small>
                {nearTitles.length > 0 && (
                  <small className="is-near" title={nearTitles.join('、')}>与已有的记忆相近：{nearTitles.join('、')}</small>
                )}
              </div>
              {st === 'idle' && (
                <div className="chat-memory-note-actions">
                  <button type="button" className="is-primary" onClick={() => setState((s) => ({ ...s, [n.id]: 'open' }))}>
                    看看并存下
                  </button>
                  <button type="button" onClick={() => setState((s) => ({ ...s, [n.id]: 'dismissed' }))}>
                    不用了
                  </button>
                </div>
              )}
            </div>
            {st === 'open' && (
              <div className="chat-memory-note-editor">
                <EntryEditor
                  bridge={app}
                  entry={n.entry}
                  draftSource="chat"
                  kicker="模型想记一条 · 存下才生效"
                  onDone={(saved) => setState((s) => ({ ...s, [n.id]: saved ? 'saved' : 'dismissed' }))}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
