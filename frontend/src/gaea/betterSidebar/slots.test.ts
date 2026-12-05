import { afterEach, describe, expect, it } from 'vitest'
import { createSidebarContext, type SidebarContext } from './context'
import { createSlotsService } from './slots'

let ctx: SidebarContext | undefined

afterEach(() => {
  ctx?.dispose()
  ctx = undefined
})

describe('slots 寻址', () => {
  it('正文槽按 key 命中，设置槽按上游 id 命中', () => {
    ctx = createSidebarContext()
    const slots = createSlotsService(ctx)
    slots.declare('sidebar.right.pane.tab')
    slots.declare('settings.section')
    slots.register({ name: 'sidebar.right.pane.tab', key: 'dsh-better-sidebar:files' }, () => null)
    slots.register({ name: 'sidebar.right.pane.tab', key: 'third-party:files' }, () => null)
    slots.register({ name: 'settings.section', id: 'better-sidebar' }, () => null)

    expect(slots.find('sidebar.right.pane.tab', 'third-party:files')?.key).toBe('third-party:files')
    expect(slots.find('settings.section', 'better-sidebar')?.id).toBe('better-sidebar')
  })

  it('显式键未命中时返回 undefined，不误画其他插件的登记', () => {
    ctx = createSidebarContext()
    const slots = createSlotsService(ctx)
    slots.register({ name: 'settings.section', id: 'other-plugin' }, () => null)

    expect(slots.find('settings.section', 'better-sidebar')).toBeUndefined()
  })
})
