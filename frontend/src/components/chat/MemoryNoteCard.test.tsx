import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryNoteCard } from './MemoryNoteCard'

const { memorySave, memoryNeighbors } = vi.hoisted(() => ({
  memorySave: vi.fn(),
  memoryNeighbors: vi.fn(),
}))

vi.mock('../../gaea/lib/bridge', () => ({
  app: { MemorySave: memorySave, MemoryNeighbors: memoryNeighbors, MemoryRename: vi.fn(), MemoryWorkspaces: vi.fn().mockResolvedValue([]) },
}))

const REQUESTS = [{
  id: 'mem-1',
  subject: '想记下：用户早上喝咖啡要加糖',
  entry: {
    source: 'chat', id: 'coffee-sugar', title: '咖啡加糖', summary: '用户早上喝咖啡要加糖',
    body: '用户早上喝咖啡要加糖，不加奶。', type: 'user',
    board: 'chat', dir: '', level: 'board', status: 'active', origin: 'agent',
  },
  near: [],
}]

describe('MemoryNoteCard 聊天里的记忆便签卡', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    memoryNeighbors.mockResolvedValue([])
    memorySave.mockImplementation(async (v: unknown) => v)
  })

  it('没有 memory_requests 时什么都不渲染', () => {
    const { container } = render(<MemoryNoteCard value={undefined} />)
    expect(container.firstChild).toBeNull()
    const { container: c2 } = render(<MemoryNoteCard value={[]} />)
    expect(c2.firstChild).toBeNull()
  })

  it('「不用了」直接收起，全程不调任何写接口', () => {
    render(<MemoryNoteCard value={REQUESTS} />)
    expect(screen.getByTestId('chat-memory-note')).toBeTruthy()
    expect(screen.getByText('想记下：用户早上喝咖啡要加糖')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '不用了' }))
    expect(screen.queryByTestId('chat-memory-note')).toBeNull()
    expect(memorySave).not.toHaveBeenCalled()
  })

  it('打开便签是预填好的；按保存才写入，且来路记为 agent', async () => {
    render(<MemoryNoteCard value={REQUESTS} />)
    fireEvent.click(screen.getByRole('button', { name: '看看并存下' }))
    const editor = screen.getByTestId('mem-editor')
    expect(editor.getAttribute('aria-label')).toContain('模型想记一条')
    expect((screen.getByLabelText('正文') as HTMLTextAreaElement).value).toContain('不加奶')
    expect(memorySave).not.toHaveBeenCalled() // 打开不等于写入

    fireEvent.click(screen.getByRole('button', { name: /^保存$|^Save$/ }))
    await waitFor(() => expect(memorySave).toHaveBeenCalledTimes(1))
    const payload = memorySave.mock.calls[0][0] as Record<string, unknown>
    expect(payload).toMatchObject({ source: 'chat', board: 'chat', id: 'coffee-sugar', origin: 'agent', type: 'user', level: 'board' })
    expect(String(payload.body)).toContain('不加奶')
    expect(await screen.findByTestId('chat-memory-note-saved')).toBeTruthy()
  })

  it('便签里点取消 = 放弃，不写入', async () => {
    render(<MemoryNoteCard value={REQUESTS} />)
    fireEvent.click(screen.getByRole('button', { name: '看看并存下' }))
    fireEvent.click(screen.getByRole('button', { name: /^取消$|^Cancel$/ }))
    expect(screen.queryByTestId('chat-memory-note')).toBeNull()
    expect(memorySave).not.toHaveBeenCalled()
  })

  it('与已有记忆相近时照实提示', () => {
    render(<MemoryNoteCard value={[{ ...REQUESTS[0], near: [{ source: 'chat', id: 'a', title: '喝咖啡的口味', board: 'chat', level: 'workspace', status: 'active' }] }]} />)
    expect(screen.getByText(/与已有的记忆相近：喝咖啡的口味/)).toBeTruthy()
  })
})
