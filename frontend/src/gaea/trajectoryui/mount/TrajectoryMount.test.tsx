// TrajectoryMount jsdom 挂载测试：真 vendored 视图 + mock 取数器（循
// ContextViewMount.test 约定）。断言锚用上游 aria 语义（role=toolbar、
// toolbar.aria 字典文案）与记录文本，不碰 CSS module 哈希类。
// jsdom 无布局：账本行/虚拟表量不到高度，这一层只证「挂得上、字典对、
// 取数口径对、失败不空白」；折叠结果见 snapshot.test，真实布局见真机走查。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TrajectoryMount } from './TrajectoryMount'
import { PAGE_STEP, type TrajectoryPageFetcher } from '../adapter/feed'
import { mockTrajectoryEvents } from '../testing/mockLog'
import type { TrajectoryEventsPage } from '../../lib/types/trajectory'

const errorText = (error: string) => `读取失败：${error}`

function mountWith(fetchPage: TrajectoryPageFetcher, overrides: Partial<Parameters<typeof TrajectoryMount>[0]> = {}) {
  return render(
    <TrajectoryMount
      sessionPath="ws/s1/s1.session"
      running={false}
      reloadKey={0}
      locale="zh"
      dark={false}
      fetchPage={fetchPage}
      errorText={errorText}
      {...overrides}
    />,
  )
}

describe('TrajectoryMount（vendored 上游视图实挂）', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('渲染上游轨迹工具栏与列头，首开取尾窗一页', async () => {
    const fetchPage = vi.fn<TrajectoryPageFetcher>(async (_path, query) => mockTrajectoryEvents(query))
    mountWith(fetchPage)
    await waitFor(() => {
      expect(screen.getByRole('toolbar')).toBeTruthy()
    })
    expect(screen.getByRole('toolbar').getAttribute('aria-label')).toBe('轨迹工具栏')
    // 时间线与列头（非虚拟化表面）。
    expect(screen.getByRole('region', { name: '轨迹时间线' })).toBeTruthy()
    expect(screen.getByText('输入')).toBeTruthy()
    // 账本行真的出了内容（数据在挂载之后才到：选择器桥必须现读源快照，
    // 否则视图停在激活瞬间的空快照上——2026-12-07 实证过的坑）。
    await waitFor(() => {
      expect(document.querySelector('table')?.getAttribute('aria-rowcount')).not.toBe('0')
    })
    expect(screen.getByText('看看工作区里有哪些材料，挑一份最新的读给我听')).toBeTruthy()
    expect(screen.getByText('预算表也总结一下')).toBeTruthy()
    // 工具行：工具名进了账本。
    expect(screen.getAllByText('bash').length).toBeGreaterThan(0)
    // 数据源：首开只拉尾窗一页（limit=PAGE_STEP）。
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1))
    expect(fetchPage.mock.calls[0]).toEqual(['ws/s1/s1.session', { limit: PAGE_STEP }])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('语言随 gaea 切换：上游字典整份换语言（host 按语言重建）', async () => {
    const fetchPage = vi.fn<TrajectoryPageFetcher>(async (_path, query) => mockTrajectoryEvents(query))
    const view = mountWith(fetchPage)
    await waitFor(() => expect(screen.getByRole('toolbar').getAttribute('aria-label')).toBe('轨迹工具栏'))
    view.rerender(
      <TrajectoryMount
        sessionPath="ws/s1/s1.session"
        running={false}
        reloadKey={0}
        locale="en"
        dark={false}
        fetchPage={fetchPage}
        errorText={errorText}
      />,
    )
    await waitFor(() => expect(screen.getByRole('toolbar').getAttribute('aria-label')).toBe('Trajectory toolbar'))
    expect(screen.getByText('Input')).toBeTruthy()
  })

  it('换会话：上游视图按会话重挂载（滚动锚点/历史窗是实例态，不得跨会话外溢）', async () => {
    const fetchPage = vi.fn<TrajectoryPageFetcher>(async (_path, query) => mockTrajectoryEvents(query))
    const props = (sessionPath: string) => ({
      sessionPath, running: false, reloadKey: 0, locale: 'zh' as const, dark: false, fetchPage, errorText,
    })
    const view = render(<TrajectoryMount {...props('ws/s1/a.session')} />)
    await waitFor(() => expect(screen.getByRole('toolbar')).toBeTruthy())
    fireEvent.change(screen.getByRole('searchbox', { name: '搜索轨迹' }), { target: { value: '预算' } })
    view.rerender(<TrajectoryMount {...props('ws/s1/b.session')} />)
    await waitFor(() => expect(fetchPage.mock.calls.some(call => call[0] === 'ws/s1/b.session')).toBe(true))
    // 实例态清零=重挂载；不重挂载时搜索词（连同滚动锚点）会原样带进新会话。
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: '搜索轨迹' }).value).toBe('')
  })

  it('reloadKey 变更：静止且已追平时不再取数；运行中按增量游标追平', async () => {
    const fetchPage = vi.fn<TrajectoryPageFetcher>(async (_path, query) => mockTrajectoryEvents(query))
    const props = (running: boolean, reloadKey: number) => ({
      sessionPath: 'ws/s1/s1.session', running, reloadKey, locale: 'zh' as const, dark: false, fetchPage, errorText,
    })
    const view = render(<TrajectoryMount {...props(false, 0)} />)
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1))
    view.rerender(<TrajectoryMount {...props(false, 1)} />)
    await waitFor(() => expect(screen.getByRole('toolbar')).toBeTruthy())
    // 静止 tick 幂等收尾，不多拉。
    expect(fetchPage).toHaveBeenCalledTimes(1)
    // 运行边沿：整窗重建（尾窗），随后同态 tick 走增量（afterIndex）。
    view.rerender(<TrajectoryMount {...props(true, 2)} />)
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2))
    view.rerender(<TrajectoryMount {...props(true, 3)} />)
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(3))
    const last = fetchPage.mock.calls[2]?.[1]
    expect(last?.afterIndex).toBeGreaterThan(0)
  })

  it('取数失败：视图仍挂上，并显示错误条而不是空白', async () => {
    const fetchPage = vi.fn<TrajectoryPageFetcher>(async (): Promise<TrajectoryEventsPage> => {
      throw new Error('invalid character')
    })
    mountWith(fetchPage)
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy()
    })
    expect(screen.getByRole('alert').textContent).toBe('读取失败：invalid character')
    expect(screen.getByRole('toolbar')).toBeTruthy()
  })

  // 2026-12-08 mock 走查定罪：main.tsx 套 StrictMode，开发态
  // mount→dispose→remount 时 feed.dispose 曾 listeners.clear()，把引擎
  // （BoundConversation.follow）只在装配时订一次的订阅一并清掉且不会补订，
  // 轨迹从此恒空表（生产构建 StrictMode 不生效，故装机版未暴露）。
  it('StrictMode 双挂载后轨迹仍出账本行（引擎订阅必须在 dispose 后存活）', async () => {
    const fetchPage = vi.fn<TrajectoryPageFetcher>(async (_path, query) => mockTrajectoryEvents(query))
    render(
      <StrictMode>
        <TrajectoryMount
          sessionPath="ws/s1/s1.session"
          running={false}
          reloadKey={0}
          locale="zh"
          dark={false}
          fetchPage={fetchPage}
          errorText={errorText}
        />
      </StrictMode>,
    )
    await waitFor(() => {
      expect(document.querySelector('table')?.getAttribute('aria-rowcount')).not.toBe('0')
    })
    expect(screen.getByText('看看工作区里有哪些材料，挑一份最新的读给我听')).toBeTruthy()
  })
})
