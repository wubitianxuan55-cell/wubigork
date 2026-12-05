// Menu 替身的交互面：行可键盘触发、二级菜单（指针 / 键盘展开、子项回调、禁用项）。
// 上游三处依赖 submenu（Git 透镜的仓库 / 工作树、文件树的「打开方式」、任务板的
// 负责人）——替身不画二级菜单时这三处点了没反应。
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Menu, type MenuItem } from './overlay'

const items: MenuItem[] = [
  { id: 'pull', label: '拉取' },
  {
    id: 'repos',
    label: '仓库',
    submenu: [
      { id: 'repo:a', label: '仓库 A' },
      { id: 'repo:b', label: '仓库 B' },
      { id: 'repo:c', label: '仓库 C', disabled: true },
    ],
  },
]

function Harness(props: { onSelect?: (id: string) => void; onClose?: () => void }) {
  const [open, setOpen] = useState(true)
  return (
    <Menu
      open={open}
      items={items}
      anchor={<button type="button">更多</button>}
      onClose={() => { props.onClose?.(); setOpen(false) }}
      onSelect={props.onSelect}
    />
  )
}

describe('Menu 替身', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('普通项是按钮（Enter / 空格原生触发）并回调自身 id', () => {
    const onSelect = vi.fn()
    render(<Harness onSelect={onSelect} />)
    const row = screen.getByRole('menuitem', { name: '拉取' })
    expect(row.tagName).toBe('BUTTON')
    fireEvent.click(row)
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('pull')
  })

  it('点击父项展开二级菜单：子项回调子项 id，父项自身不回调', () => {
    const onSelect = vi.fn()
    render(<Harness onSelect={onSelect} />)
    const parent = screen.getByRole('menuitem', { name: '仓库' })
    expect(parent.getAttribute('aria-haspopup')).toBe('menu')
    expect(screen.queryByRole('menuitem', { name: '仓库 A' })).toBeNull()
    fireEvent.click(parent)
    expect(parent.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByRole('menuitem', { name: '仓库 A' }))
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('repo:a')
    expect(onSelect).not.toHaveBeenCalledWith('repos')
  })

  it('指针停在父项上定时展开，停到别的行上收起', () => {
    vi.useFakeTimers()
    render(<Harness />)
    const parent = screen.getByRole('menuitem', { name: '仓库' })
    fireEvent.pointerEnter(parent)
    expect(screen.queryByRole('menuitem', { name: '仓库 A' })).toBeNull()
    act(() => { vi.advanceTimersByTime(200) })
    expect(screen.getByRole('menuitem', { name: '仓库 A' })).toBeTruthy()
    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: '拉取' }))
    expect(screen.queryByRole('menuitem', { name: '仓库 A' })).toBeNull()
  })

  it('键盘：父项上 → 展开并聚焦第一项，↓ 跳过禁用项，← 收回并把焦点还给父项', () => {
    render(<Harness />)
    const parent = screen.getByRole('menuitem', { name: '仓库' })
    parent.focus()
    fireEvent.keyDown(parent, { key: 'ArrowRight' })
    const first = screen.getByRole('menuitem', { name: '仓库 A' })
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: '仓库 B' }))
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' })
    // 禁用项不在键盘走查里：从 B 回绕到 A。
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'ArrowLeft' })
    expect(screen.queryByRole('menuitem', { name: '仓库 A' })).toBeNull()
    expect(document.activeElement).toBe(parent)
  })

  it('禁用的子项不回调', () => {
    const onSelect = vi.fn()
    render(<Harness onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('menuitem', { name: '仓库' }))
    const disabled = screen.getByRole('menuitem', { name: '仓库 C' })
    expect(disabled.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(disabled)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('菜单关闭时二级菜单一并收起', () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    fireEvent.click(screen.getByRole('menuitem', { name: '仓库' }))
    expect(screen.getByRole('menuitem', { name: '仓库 A' })).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('menuitem', { name: '拉取' }), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menuitem')).toBeNull()
  })
})
