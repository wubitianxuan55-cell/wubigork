import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const hostState = vi.hoisted(() => ({
  snapshot: {
    host: undefined as unknown,
    loading: false,
    failure: undefined as string | undefined,
  },
  ensure: vi.fn(() => Promise.resolve(undefined)),
}))

vi.mock('./host', () => ({
  useSidebarHost: () => hostState.snapshot,
  ensureSidebarHost: hostState.ensure,
}))

import { RightPanelSettingsIcon, RightPanelSettingsSection } from './PluginSettingsSection'

function fakeHost(registrations: Array<{ name: string; id?: string; component: unknown; inject?: () => Record<string, unknown> }>) {
  const listeners = new Set<() => void>()
  return {
    activation: {
      slots: {
        subscribe(listener: () => void) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        find(name: string, key?: string) {
          return registrations.find((entry) => entry.name === name && (key === undefined || entry.id === key))
        },
      },
    },
  }
}

describe('右侧面板上游设置分区', () => {
  it('渲染 settings.section 登记，并把 inject 业务面原样交给官方组件', () => {
    const host = fakeHost([{
      name: 'settings.section',
      id: 'better-sidebar',
      component: ({ marker }: { marker?: string }) => <div>{marker}</div>,
      inject: () => ({ marker: '上游参数已接通' }),
    }])
    hostState.snapshot.host = host
    render(<RightPanelSettingsSection />)
    expect(screen.getByText('上游参数已接通')).toBeTruthy()
  })

  it('settings.section.icon 由官方槽位接管导航图标', () => {
    const host = fakeHost([{
      name: 'settings.section.icon',
      id: 'better-sidebar',
      component: ({ size }: { size: number }) => (
        <span data-testid="upstream-icon">{size}</span>
      ),
    }])
    hostState.snapshot.host = host
    render(<RightPanelSettingsIcon size={15} />)
    expect(screen.getByTestId('upstream-icon').textContent).toBe('15')
  })
})
