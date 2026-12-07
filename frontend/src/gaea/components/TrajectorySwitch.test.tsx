// 办公板轨迹标签：板级管线（live-reload tick + 办公桥绑定）接到板无关的
// TrajectoryMount。断言：无会话不出空白也不拉桥；有会话按尾窗口径取数并
// 真出账本行。视图本体见 trajectoryui/mount 的测试。
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { zh } from '../locales/zh'

const fetchPage = vi.fn()
vi.mock('../lib/bridge', () => ({
  app: {
    TrajectoryEvents: (...args: unknown[]) => fetchPage(...args),
    ReadFileB64: vi.fn(async () => ''),
  },
}))
vi.mock('../hooks/useLiveReload', () => ({ useLiveReload: vi.fn() }))
vi.mock('../lib/i18n', () => ({
  useI18n: () => ({
    locale: 'zh',
    t: (key: keyof typeof zh, vars?: Record<string, string | number>) =>
      (vars ? zh[key].replace(/\{(\w+)\}/g, (_m, name: string) => String(vars[name])) : zh[key]),
  }),
}))

const { TrajectorySwitch } = await import('./TrajectorySwitch')

describe('TrajectorySwitch（办公板）', () => {
  beforeEach(() => {
    fetchPage.mockReset()
  })
  afterEach(cleanup)

  it('没有会话路径：给出空态说明，不拉桥', () => {
    render(<TrajectorySwitch running={false} />)
    expect(screen.getByText(zh['trajectory.noSession'])).toBeTruthy()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('有会话：办公桥按尾窗口径取数，账本出行', async () => {
    fetchPage.mockResolvedValue({
      entries: [
        { seq: 1, ts: 1750000000, kind: 'turn_started', payload: {} },
        { seq: 2, ts: 1750000001, kind: 'request_header', payload: { system: 's', tools: [], provider: 'gaea' } },
        { seq: 3, ts: 1750000002, kind: 'user_message', payload: { content: '帮我核对这份预算' } },
        { seq: 4, ts: 1750000003, kind: 'message', payload: { text: '核对完毕' } },
        { seq: 5, ts: 1750000004, kind: 'turn_done', payload: { err: '' } },
      ],
      hasMore: false, startIndex: 0, endIndex: 4, logEndIndex: 4, turnBase: 0, stepBase: 0, turnOpen: false,
    })
    render(<TrajectorySwitch running={false} sessionPath="D:/ws/.gaea/sessions/work/s.session" />)
    await waitFor(() => expect(screen.getByText('帮我核对这份预算')).toBeTruthy())
    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(fetchPage.mock.calls[0]).toEqual(['D:/ws/.gaea/sessions/work/s.session', { limit: 800 }])
    expect(screen.getByRole('toolbar').getAttribute('aria-label')).toBe('轨迹工具栏')
  })

  it('桥报错：显示错误条', async () => {
    fetchPage.mockRejectedValue(new Error('invalid character'))
    render(<TrajectorySwitch running={false} sessionPath="D:/ws/.gaea/sessions/work/s.session" />)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('轨迹读取失败：invalid character'))
  })
})
