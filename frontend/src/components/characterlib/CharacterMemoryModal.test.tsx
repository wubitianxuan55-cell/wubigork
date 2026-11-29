// CharacterMemoryModal.test.tsx — 角色档案弹窗（2026-11-29 记忆体系从零重建）。
//
// 旧的人格事实列表退役后，「记忆」页换成共享记忆面板（与中枢、办公 / 文学 / 绘梦面板
// 同一件）：聊天以角色为工作区，面板按角色键（workspacePath）只看这个角色名下的记忆。
// 状态 / 追踪两页不是记忆，照旧走 WhisperGetState / WhisperGetTraces。
//
// 桥用「真 mock + 可覆盖」的 Proxy（与 MemoryHubPage.test.tsx 同款）：默认走 dev mock
// 的数据（普通对话 plain 名下两条、gaea 名下一条），并记下每个方法的调用实参。
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CharacterMemoryModal from './CharacterMemoryModal'
import type { characterlib } from '../../../wailsjs/go/models'

const h = vi.hoisted(() => {
  const overrides: Record<string, unknown> = {}
  const calls: Record<string, unknown[][]> = {}
  return {
    set: (name: string, fn: unknown) => {
      overrides[name] = fn
    },
    reset: () => {
      for (const k of Object.keys(overrides)) delete overrides[k]
      for (const k of Object.keys(calls)) delete calls[k]
    },
    has: (name: string) => name in overrides,
    get: (name: string) => overrides[name],
    calls: (name: string): unknown[][] => (calls[name] ??= []),
  }
})

vi.mock('../../gaea/lib/bridge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../gaea/lib/bridge')>()
  return {
    ...actual,
    app: new Proxy(actual.app, {
      get(target, prop, receiver) {
        const name = String(prop)
        // 覆盖的方法也照样记账（被覆盖的多半正是要断言实参的那个）。
        const orig = h.has(name) ? h.get(name) : Reflect.get(target, prop, receiver)
        if (typeof orig !== 'function') return orig
        return (...args: unknown[]) => {
          h.calls(name).push(args)
          return orig(...args)
        }
      },
    }),
  }
})

function makeCharacter(overrides: Partial<characterlib.Character> = {}): characterlib.Character {
  return {
    id: 'plain', name: '苏念', kind: 'custom', chatEnabled: true,
    dims: { T: 50, I: 50, S: 50, O: 50, R: 50 }, createdAt: '', updatedAt: '',
    ...overrides,
  } as characterlib.Character
}

type Filter = { sources?: string[]; dirs?: string[] }

function entryFilters(): Filter[] {
  return h.calls('MemoryEntries').map((c) => (c[0] ?? {}) as Filter)
}

// 「状态」页的人格状态（情绪面板要求数值齐全；dev mock 的 WhisperGetState 是空对象，
// 渲染不出信任光柱）。按角色键回，顺带验证读的是本角色。
function personaState(id: string) {
  return {
    relationship: { stage: 'FAMILIAR', trust: id === 'plain' ? 62 : 5, rifts: 0 },
    emotion: { label: '平静', aff: 0.4, sec: 0.6, aro: 0.3, dom: 0.5 },
    personality: { T: 55, I: 48, S: 60, O: 52, R: 45 },
    desireStack: { slots: [] },
    totalTurns: 12,
  }
}

describe('CharacterMemoryModal', () => {
  beforeEach(() => {
    h.reset()
    h.set('WhisperGetState', async (id: string) => personaState(id))
  })

  it('打开时读这个角色的状态与追踪；状态 / 追踪两页照旧', async () => {
    render(<CharacterMemoryModal open character={makeCharacter()} onClose={() => {}} />)
    await waitFor(() => expect(h.calls('WhisperGetState')[0]).toEqual(['plain']))
    expect(h.calls('WhisperGetTraces')[0]).toEqual(['plain'])
    // 状态页仍按 WhisperGetState 的返回渲染（信任光柱的数值）。
    expect(await screen.findByText('62')).toBeTruthy()
    // 追踪页切得过去、切得回来（没有追踪记录时是空态，不崩）。
    fireEvent.click(screen.getByRole('tab', { name: /追踪/ }))
    fireEvent.click(screen.getByRole('tab', { name: /状态/ }))
    expect(await screen.findByText('62')).toBeTruthy()
    // 记忆面板只在「记忆」页：这两页都没挂载它，也没发过记忆请求。
    expect(screen.queryByTestId('board-memory')).toBeNull()
    expect(h.calls('MemoryEntries')).toHaveLength(0)
  })

  it('「记忆」页是共享记忆面板：切过去才挂载，按角色键只看这个角色名下的记忆', async () => {
    render(<CharacterMemoryModal open character={makeCharacter()} onClose={() => {}} />)
    // 默认停在「状态」页，记忆面板还没挂载（不发任何记忆请求）。
    expect(screen.queryByTestId('board-memory')).toBeNull()
    expect(h.calls('MemoryEntries')).toHaveLength(0)
    fireEvent.click(screen.getByRole('tab', { name: /记忆/ }))

    const panel = await screen.findByTestId('board-memory')
    // 归属清单按聊天板块取；面板拿 workspacePath（= 角色键）在清单里认出「本角色」。
    await waitFor(() => expect(h.calls('MemoryWorkspaces')[0]).toEqual(['chat']))
    await waitFor(() =>
      expect(entryFilters().at(-1)).toMatchObject({ sources: ['chat'], dirs: ['', 'plain'] }),
    )
    // dev mock：普通对话（plain）名下两条；gaea 名下那条不串进来。
    const list = await within(panel).findByRole('listbox')
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(2))
    expect(within(list).getByText('称呼与口味')).toBeTruthy()
    expect(within(list).getByText('闲聊回复口径')).toBeTruthy()
    expect(within(list).queryByText('沧州项目的进度口径')).toBeNull()
    // 头部一行：聊天板块共 3 条 + 状态里本角色那一行的会话可见数（plain = 2，gaea 是 1）。
    const head = within(panel).getByTestId('board-memory-sub').textContent ?? ''
    expect(head).toMatch(/共 3 条/)
    expect(head).toMatch(/可见 2 条/)
    // 聊天没有规则文档：面板带「记忆」「反馈」两页（反馈页自包 1b 起内建于共享面板，
    // 角标取本板块未结数；dev mock 的反馈样例都是办公板块，所以聊天这里是 0、不显角标）。
    expect(within(panel).getAllByRole('tab')).toHaveLength(2)
    expect(within(panel).queryByRole('tab', { name: /反馈\d/ })).toBeNull()
    expect(within(panel).queryByRole('tab', { name: /规则文档/ })).toBeNull()
  })

  it('角色还没有记忆目录：面板照样打开，取数范围落到聊天板块的板块级', async () => {
    render(<CharacterMemoryModal open character={makeCharacter({ id: 'c1', name: '新角色' })} onClose={() => {}} />)
    // 状态 / 追踪按新角色的键读。
    await waitFor(() => expect(h.calls('WhisperGetState')[0]).toEqual(['c1']))
    fireEvent.click(screen.getByRole('tab', { name: /记忆/ }))
    const panel = await screen.findByTestId('board-memory')
    // 清单里没有这个角色的行 → 没有「本角色」归属 → 只看板块级；不崩、不串别的角色。
    await waitFor(() => expect(entryFilters().at(-1)).toMatchObject({ sources: ['chat'], dirs: [''] }))
    expect(within(panel).queryByRole('option')).toBeNull()
    expect(within(panel).queryByText('称呼与口味')).toBeNull()
  })
})
