import { describe, expect, it } from 'vitest'
import { MAX_MEMORY_NOTES, parseChatMemoryNotes } from './memoryNoteModel'

const note = (id: string, title = '咖啡加糖') => ({
  id,
  subject: `想记下：${title}`,
  entry: {
    source: 'chat', id, title, summary: `用户${title}`,
    body: '用户早上喝咖啡要加糖，不加奶。', type: 'user',
    board: 'chat', dir: '', level: 'board', workspace: 'plain', workspaceName: '普通对话',
    status: 'active', origin: 'agent',
  },
  near: [{ source: 'chat', id: 'coffee', title: '喝咖啡', summary: '用户喝咖啡', board: 'chat', dir: 'plain', level: 'workspace', status: 'active' }],
})

describe('parseChatMemoryNotes', () => {
  it('非数组与空数组都得到空清单', () => {
    expect(parseChatMemoryNotes(undefined)).toEqual([])
    expect(parseChatMemoryNotes(null)).toEqual([])
    expect(parseChatMemoryNotes({ id: 'x' })).toEqual([])
    expect(parseChatMemoryNotes([])).toEqual([])
  })

  it('把线数据落成便签模型：预填条目、近邻、摘要行', () => {
    const [n] = parseChatMemoryNotes([note('coffee-sugar')])
    expect(n.id).toBe('coffee-sugar')
    expect(n.subject).toBe('想记下：咖啡加糖')
    expect(n.entry).toMatchObject({ source: 'chat', id: 'coffee-sugar', level: 'board', status: 'active', origin: 'agent', pinned: undefined })
    expect(n.entry.body).toContain('不加奶')
    expect(n.near.map((x) => x.id)).toEqual(['coffee'])
    expect(n.update).toBe('')
  })

  it('形状不对的条目整条丢弃：没有 id、没有 entry、entry 没有板块', () => {
    const got = parseChatMemoryNotes([
      { subject: '没有 id', entry: note('a').entry },
      { id: 'no-entry', subject: '没有 entry' },
      { id: 'no-source', entry: { title: '没有板块' } },
      null,
      'junk',
      note('ok'),
    ])
    expect(got.map((n) => n.id)).toEqual(['ok'])
  })

  it('更新已有记忆时带 update；没有摘要行时用条目标题顶上', () => {
    const raw = note('coffee-sugar')
    const [n] = parseChatMemoryNotes([{ ...raw, subject: '', update: 'coffee' }])
    expect(n.update).toBe('coffee')
    expect(n.subject).toBe('咖啡加糖')
  })

  it('一条消息最多渲染 MAX_MEMORY_NOTES 张', () => {
    const many = Array.from({ length: 6 }, (_, i) => note(`n${i}`))
    expect(parseChatMemoryNotes(many)).toHaveLength(MAX_MEMORY_NOTES)
  })
})
