// 右栏控制器的单测：资源 tab 的身份与种子 params（上游 native 层读的宿主契约）。
import { describe, expect, it } from 'vitest'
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
  const controller = createSidebarRight(registry)
  controller.setMounted(SID)
  return controller
}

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
