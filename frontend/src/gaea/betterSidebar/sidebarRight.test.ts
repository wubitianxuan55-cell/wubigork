// 右栏控制器的单测：资源 tab 的身份与种子 params（上游 native 层读的宿主契约），
// 以及宿主面板面（栏开着吗 / 前台哪页）与「后台打开不聚焦」。
import { describe, expect, it, vi } from 'vitest'
import { createNativeTabRegistry, createSidebarRight } from './sidebarRight'

const SID = 'session-1'
const FILE = 'dsh-resource://file/**'

function setup() {
  const registry = createNativeTabRegistry()
  registry.register({
    id: 'dsh-better-sidebar:editor', kind: 'editor', keepMounted: true, priority: 'extension',
    patterns: [FILE], title: (address) => address.slice(address.lastIndexOf('/') + 1),
  })
  registry.register({ id: 'dsh-better-sidebar:git', kind: 'git', keepMounted: true, priority: 'extension', title: () => 'Git' })
  registry.register({ id: 'dsh-better-sidebar:subagent', kind: 'subagent', keepMounted: true, priority: 'extension', title: () => '任务' })
  registry.register({ id: 'dsh-better-sidebar:sidechat', kind: 'sidechat', keepMounted: true, multiple: true, priority: 'extension', title: () => '侧聊' })
  const controller = createSidebarRight(registry)
  controller.setMounted(SID)
  return controller
}

const visibleKinds = (controller: ReturnType<typeof setup>): string[] =>
  controller.tabsOf(SID).filter((tab) => tab.visible).map((tab) => tab.kind)

describe('右栏控制器：资源 tab 的身份', () => {
  it('资源 tab 的 contentId 就是资源地址（插件从它读回文件路径）；页类 tab 每次一个新身份', () => {
    const controller = setup()
    controller.openResource('dsh-resource://file/session/abc/README.md')
    const record = controller.tabsOf(SID)[0]
    if (record === undefined) throw new Error('记录缺失')
    expect(record.contentId).toBe('dsh-resource://file/session/abc/README.md')
    expect(record.navigation.address).toBe('dsh-resource://file/session/abc/README.md')
    expect(record.navigation.params).toBeUndefined()

    controller.openTab('git', {})
    const git = controller.tabsOf(SID).find((tab) => tab.kind === 'git')
    if (git === undefined) throw new Error('Git 记录缺失')
    expect(git.contentId).not.toBe('')
    expect(git.contentId).not.toBe(git.navigation.address)
    expect(git.navigation.address).toBe('')
  })

  it('地址带 #L 行锚点 → 种子 params 给 line；调用方显式给的 params 优先', () => {
    const controller = setup()
    controller.openResource('dsh-resource://file/session/abc/a.md#L12')
    controller.openResource('dsh-resource://file/session/abc/b.md#L3-L9', { params: { line: 40, extra: 'x' } })
    const [a, b] = controller.tabsOf(SID)
    expect(a?.navigation.params).toEqual({ line: 12 })
    expect(b?.navigation.params).toEqual({ line: 40, extra: 'x' })
    // 行锚点不进 contentId / 标题之外的地址比较：同一文件带不同行锚点算两个地址（与上游一致，由调用方去重）
    expect(a?.contentId).toBe('dsh-resource://file/session/abc/a.md#L12')
  })

  it('同一地址再开：复用那条记录（contentId 不变），只更新种子', () => {
    const controller = setup()
    controller.openResource('dsh-resource://file/session/abc/a.md')
    const first = controller.tabsOf(SID)[0]
    controller.openResource('dsh-resource://file/session/abc/a.md', { params: { line: 7 } })
    expect(controller.tabsOf(SID)).toHaveLength(1)
    expect(controller.tabsOf(SID)[0]?.contentId).toBe(first?.contentId)
    expect(controller.tabsOf(SID)[0]?.navigation.params).toEqual({ line: 7 })
    expect(controller.tabsOf(SID)[0]?.navigation.revision).toBe(1)
  })
})

describe('右栏控制器：宿主面板面', () => {
  it('没登记面板面：三问回 undefined，开关不动（上游的闸不生效）', () => {
    const controller = setup()
    expect(controller.isExpanded()).toBeUndefined()
    expect(controller.active()).toBeUndefined()
    expect(() => controller.toggleExpanded()).not.toThrow()
  })

  it('登记后原样转述：栏开着吗、前台哪页、开关；注销后回到 undefined', () => {
    const controller = setup()
    const toggle = vi.fn()
    let open = true
    let page: { id: string; kind: string } | undefined = { id: 'view:browser', kind: 'view:browser' }
    controller.bindPanel({ isExpanded: () => open, active: () => page, toggleExpanded: toggle })
    expect(controller.isExpanded()).toBe(true)
    expect(controller.active()).toEqual({ id: 'view:browser', kind: 'view:browser' })
    controller.toggleExpanded()
    expect(toggle).toHaveBeenCalledTimes(1)
    open = false
    page = undefined
    expect(controller.isExpanded()).toBe(false)
    expect(controller.active()).toBeUndefined()
    controller.bindPanel(undefined)
    expect(controller.isExpanded()).toBeUndefined()
  })
})

describe('右栏控制器：revealIfOpened: false = 放进去但不聚焦', () => {
  it('页已经开着：留在原处，不夺前台', () => {
    const controller = setup()
    controller.openTab('git')
    controller.openTab('subagent')
    expect(visibleKinds(controller)).toEqual(['subagent'])
    controller.openTab('git', { revealIfOpened: false })
    expect(visibleKinds(controller)).toEqual(['subagent'])
  })

  it('新页：栏里在显示插件自己的页 → 只进 tab 条，不上前台；栏里空着才上前台', () => {
    const controller = setup()
    controller.openTab('git')
    controller.openTab('subagent', { revealIfOpened: false })
    expect(controller.tabsOf(SID).map((tab) => [tab.kind, tab.visible])).toEqual([['git', true], ['subagent', false]])
    expect(controller.activeTabOf(SID)?.kind).toBe('git')

    const empty = setup()
    empty.openTab('subagent', { revealIfOpened: false })
    expect(visibleKinds(empty)).toEqual(['subagent'])
  })

  it('新页：读者在看宿主自己的面板（面板面报的前台页）→ 插件页全部收起，新页也不上前台', () => {
    const controller = setup()
    controller.bindPanel({
      isExpanded: () => true,
      active: () => ({ id: 'file:报告.docx', kind: 'gaea-preview' }),
      toggleExpanded: () => {},
    })
    controller.openTab('subagent', { revealIfOpened: false })
    expect(controller.tabsOf(SID).map((tab) => [tab.kind, tab.visible])).toEqual([['subagent', false]])
  })

  it('资源同理：已开的不聚焦，新开的在栏里有页时不上前台', () => {
    const controller = setup()
    controller.openTab('git')
    controller.openResource('dsh-resource://file/a.md', { revealIfOpened: false })
    expect(controller.activeTabOf(SID)?.kind).toBe('git')
    controller.openResource('dsh-resource://file/a.md')
    expect(controller.activeTabOf(SID)?.kind).toBe('editor')
  })

  it('「在旁边打开」(preferNewPane) 暂按普通打开：已开着的照常聚焦，新开的上前台', () => {
    const controller = setup()
    controller.openTab('git')
    controller.openTab('subagent', { revealIfOpened: false, preferNewPane: true })
    expect(visibleKinds(controller)).toEqual(['subagent'])
    controller.openTab('git', { revealIfOpened: false, preferNewPane: true })
    expect(visibleKinds(controller)).toEqual(['git'])
  })
})

describe('右栏控制器：侧聊页的身份', () => {
  // 上游 native/sidechat-bindings.ts 的 SIDECHAT_CONTENT_PREFIX：插件只认带这个前缀的页为
  // 独立 occurrence，据此持久化「页签 ↔ 线程」的绑定（重启后页签找回自己的线程）。
  it('多页侧聊：每个页签一个带官方前缀的新身份；合规的恢复身份沿用，没带前缀的旧身份换新的', () => {
    const controller = setup()
    controller.openTab('sidechat', { params: { title: '侧聊 A' } })
    controller.openTab('sidechat', { contentId: 'sidebar://sidechat/keep-me' })
    controller.openTab('sidechat', { contentId: 'legacy-random-id' })
    const ids = controller.tabsOf(SID).map((tab) => tab.contentId)
    expect(ids[0]?.startsWith('sidebar://sidechat/')).toBe(true)
    expect(ids[1]).toBe('sidebar://sidechat/keep-me')
    expect(ids[2]?.startsWith('sidebar://sidechat/')).toBe(true)
    expect(new Set(ids).size).toBe(3)
  })

  it('单实例侧聊（共享页）：身份恒为 sidebar://sidechat，旧身份不沿用', () => {
    const registry = createNativeTabRegistry()
    registry.register({ id: 'dsh-better-sidebar:sidechat', kind: 'sidechat', title: () => '侧聊' })
    const controller = createSidebarRight(registry)
    controller.setMounted(SID)
    controller.openTab('sidechat', { contentId: 'legacy-random-id' })
    expect(controller.tabsOf(SID)[0]?.contentId).toBe('sidebar://sidechat')
  })
})
