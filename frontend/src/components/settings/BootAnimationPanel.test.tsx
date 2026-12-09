import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'

// 屏蔽 bridge 绑定（vi.hoisted 避免 mock 提升导致的初始化顺序问题）；
// BootAnimationPanel 经 ../../gaea/lib/bridge 的 app 调用，importOriginal 保全集 + 覆写 app。
const mocks = vi.hoisted(() => ({
  BootPackList: vi.fn(),
  BootPackImport: vi.fn(),
  BootPackSetActive: vi.fn(),
  BootPackDelete: vi.fn(),
  PickFiles: vi.fn(),
}))
vi.mock('../../gaea/lib/bridge', async (importOriginal) => ({
  ...(await importOriginal()),
  app: mocks,
}))

import BootAnimationPanel from './BootAnimationPanel'
import { LocaleProvider } from '../../gaea/lib/i18n'

const wrap = (node: React.ReactNode) => <LocaleProvider>{node}</LocaleProvider>

const builtinPack = {
  id: 'builtin',
  name: '内置 · 星谷',
  builtin: true,
  active: true,
  slots: { video: true, score: true, poster: true, mark: true },
  voiceAt: 2.0,
}

const userPack = {
  id: 'pack-deadbeef',
  name: '自定义银河',
  builtin: false,
  active: false,
  slots: { video: true, score: false, poster: true, mark: false },
  voiceAt: null,
  createdAt: '2026-12-08T23:00:00+08:00',
}

// antd 会给两字按钮文字插空格（「导 入」），正则一律容忍空白。
const cardOf = (id: string) => document.querySelector(`[data-pack-id="${id}"]`) as HTMLElement

describe('BootAnimationPanel 开机动画包管理', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.BootPackList.mockResolvedValue([builtinPack, userPack])
    mocks.BootPackSetActive.mockResolvedValue(undefined)
    mocks.BootPackDelete.mockResolvedValue(undefined)
    mocks.BootPackImport.mockImplementation(async (name: string) => ({ ...userPack, id: 'pack-new', name }))
    mocks.PickFiles.mockResolvedValue([])
    // 断言为中文文案：固定 zh 语言（jsdom 默认 en-US）
    Object.defineProperty(navigator, 'language', { value: 'zh-CN', configurable: true })
  })

  it('渲染内置包与用户包卡片：使用中徽章、槽位、缩略图地址', async () => {
    render(wrap(<BootAnimationPanel />))
    expect(await screen.findByText('内置 · 星谷')).toBeTruthy()
    expect(screen.getByText('自定义银河')).toBeTruthy()
    expect(screen.getByText('使用中')).toBeTruthy()
    // 缩略图直连 per-pack 同源路由（裸槽名，扩展名由路由半解析）。
    const thumbs = document.querySelectorAll<HTMLImageElement>('.ba-pack-thumb img')
    expect(thumbs.length).toBe(2)
    expect(thumbs[0].getAttribute('src')).toBe('/boot/pack/builtin/poster')
    expect(thumbs[1].getAttribute('src')).toBe('/boot/pack/pack-deadbeef/poster')
  })

  it('内置包不出现「使用/删除」入口；用户包可启用并提示下次启动生效', async () => {
    render(wrap(<BootAnimationPanel />))
    await screen.findByText('内置 · 星谷')

    const builtinActions = cardOf('builtin').querySelector('.ba-pack-actions')
    expect(builtinActions?.querySelectorAll('button').length).toBe(1) // 只有「预览」

    fireEvent.click(within(cardOf('pack-deadbeef')).getByRole('button', { name: /使用此包/ }))
    await waitFor(() => {
      expect(mocks.BootPackSetActive).toHaveBeenCalledWith('pack-deadbeef')
    })
    // toast 断言走 .ant-message 容器（antd message 双渲染，findByText 会命中多个）。
    await waitFor(() => {
      expect(document.querySelector('.ant-message')?.textContent ?? '').toMatch(/下次启动时播放/)
    })
  })

  it('激活中的用户包禁用删除', async () => {
    mocks.BootPackList.mockResolvedValue([builtinPack, { ...userPack, active: true }])
    render(wrap(<BootAnimationPanel />))
    await screen.findByText('自定义银河')
    const del = within(cardOf('pack-deadbeef')).getByRole('button', { name: /删\s*除/ }) as HTMLButtonElement
    expect(del.disabled).toBe(true)
  })

  it('非激活用户包：删除经 Popconfirm 确认后调绑定', async () => {
    render(wrap(<BootAnimationPanel />))
    await screen.findByText('自定义银河')
    fireEvent.click(within(cardOf('pack-deadbeef')).getByRole('button', { name: /删\s*除/ }))
    // okText=common.confirm（「确认」）；antd 两字按钮插空格。
    fireEvent.click(await screen.findByRole('button', { name: /^确\s*认$/ }))
    await waitFor(() => {
      expect(mocks.BootPackDelete).toHaveBeenCalledWith('pack-deadbeef')
    })
    await waitFor(() => {
      expect(document.querySelector('.ant-message')?.textContent ?? '').toContain('已删除。')
    })
  })

  it('导入：选视频后可提交，名称与四槽路径传给绑定', async () => {
    mocks.PickFiles.mockImplementation(async (filters: string) => {
      if (filters === 'mp4,webm') return [{ path: 'D:\\clips\\galaxy.mp4', name: 'galaxy.mp4', size: 1 }]
      return []
    })
    render(wrap(<BootAnimationPanel />))
    await screen.findByText('内置 · 星谷')

    // 未选视频前导入禁用。
    const importBtn = (await screen.findByRole('button', { name: /导\s*入/ })) as HTMLButtonElement
    expect(importBtn.disabled).toBe(true)

    // 槽位选取按钮初始文案「未选择」，「视频（必需）」是它左侧的 label。
    const videoRow = screen.getByText('视频（必需）').closest('.ba-import-row') as HTMLElement
    fireEvent.click(within(videoRow).getByRole('button'))
    await waitFor(() => {
      expect(within(videoRow).getByRole('button').textContent).toContain('galaxy.mp4')
    })
    fireEvent.change(screen.getByPlaceholderText(/留空默认/), { target: { value: '银河成片' } })
    fireEvent.click(screen.getByRole('button', { name: /导\s*入/ }))
    await waitFor(() => {
      expect(mocks.BootPackImport).toHaveBeenCalledWith('银河成片', 'D:\\clips\\galaxy.mp4', '', '', '')
    })
    await waitFor(() => {
      expect(document.querySelector('.ant-message')?.textContent ?? '').toContain('导入完成。')
    })
  })

  it('预览弹层：视频走 per-pack 路由，无音轨槽时不渲染 audio', async () => {
    render(wrap(<BootAnimationPanel />))
    await screen.findByText('自定义银河')
    fireEvent.click(within(cardOf('pack-deadbeef')).getByRole('button', { name: /预\s*览/ }))
    const video = await screen.findByTestId('boot-preview-video')
    expect(video.getAttribute('src')).toBe('/boot/pack/pack-deadbeef/video')
    expect(document.querySelector('audio')).toBeNull()
  })
})
