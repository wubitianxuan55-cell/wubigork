// ChatPanel.persona.test.tsx — 2026-12-06 审计 FE6-01：设置页切人格必须广播
// gaea-persona-changed。壳层对访问过的板块常驻 keepAlive，聊天页不会重挂载，
// 只靠这个事件跟随——此前设置页只写 localStorage + toast 报成功，回到聊天页
// 仍是旧人格（人格条、语音预设同步都读旧 id），直到重启应用。
import { describe, expect, it, vi, beforeEach, beforeAll } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const bridgeMocks = vi.hoisted(() => ({
  WhisperGetPersonalities: vi.fn(),
  WhisperClearSession: vi.fn(),
}))

vi.mock('../../gaea/lib/bridge', () => ({
  app: {
    WhisperGetPersonalities: bridgeMocks.WhisperGetPersonalities,
    WhisperClearSession: bridgeMocks.WhisperClearSession,
  },
}))

import ChatPanel from './ChatPanel'
import { LocaleProvider } from '../../gaea/lib/i18n'

const dims = { T: 60, I: 55, S: 50, O: 65, R: 40 }
const personalities = [
  { id: 'gaea', label: '小星', gender: 'female', dims },
  { id: 'gentle', label: '温柔', gender: 'female', dims },
]

describe('设置页切换人格（FE6-01）', () => {
  beforeAll(async () => {
    const { loadLocale } = await import('../../gaea/lib/i18n')
    await loadLocale('zh')
  })

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    localStorage.setItem('gaea-lang', 'zh')
    bridgeMocks.WhisperGetPersonalities.mockResolvedValue(personalities)
    bridgeMocks.WhisperClearSession.mockResolvedValue(undefined)
  })

  it('写存储并广播 gaea-persona-changed——常驻聊天页靠它跟随', async () => {
    const seen: string[] = []
    const onPersona = (e: Event) => {
      seen.push((e as CustomEvent<{ id?: string }>).detail?.id ?? '')
    }
    window.addEventListener('gaea-persona-changed', onPersona)
    const { container } = render(<LocaleProvider><ChatPanel /></LocaleProvider>)
    await waitFor(() => expect(bridgeMocks.WhisperGetPersonalities).toHaveBeenCalled())

    fireEvent.mouseDown(container.querySelector('.ant-select-selector') as HTMLElement)
    fireEvent.click(await screen.findByText('♀ 温柔'))

    await waitFor(() => expect(seen).toEqual(['gentle']))
    expect(localStorage.getItem('gaea_whisper_personality')).toBe('gentle')
    // 清的是切换前的人格会话
    expect(bridgeMocks.WhisperClearSession).toHaveBeenCalledWith('gaea')
    window.removeEventListener('gaea-persona-changed', onPersona)
  })
})
