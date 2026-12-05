// 激活冒烟：在 jsdom 里加载真实的官方产物（frontend/public/vendor/dsh-better-sidebar/lib/client.js），
// 走 gaea 的宿主门面激活，断言：
//   · 插件的 tab 类型都登记进了 gaea 的右栏类型注册表，槽位登记齐全；
//   · ctx.betterSidebar 服务面可用；
//   · 宿主按契约渲染一个 tab 体（文件页）与标题 chip，不抛错、不出现插件的报错条。
// 这里不接宿主半：/sidebar/api 用桩应答，只验证「官方 UI 半能在 gaea 的平台上站起来」。
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { runInThisContext } from 'node:vm'
import { act, render } from '@testing-library/react'
import { createElement, type ComponentType } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  activateBetterSidebar,
  createModuleTable,
  primitives,
  resetModuleLoaderForTests,
  installModuleLoader,
  type SidebarActivation,
} from './index'

const LIB_DIR = resolve(__dirname, '../../../public/vendor/dsh-better-sidebar/lib')
const SESSION_ID = 'session-1'
const CWD = 'C:\\workspace\\demo'

const ok = (value: unknown): Response => new Response(JSON.stringify({ ok: true, value }), {
  status: 200,
  headers: { 'content-type': 'application/json' },
})
const fail = (code: string, message: string): Response => new Response(JSON.stringify({ ok: false, error: { code, message } }), {
  status: 503,
  headers: { 'content-type': 'application/json' },
})

/** 宿主半的最小桩：够插件根与文件页站起来。 */
function stubHostApi(): ReturnType<typeof vi.fn> {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = url.slice(url.indexOf('sidebar/api/') + 'sidebar/api/'.length).split(/[?#]/)[0]
    switch (method) {
      case 'settings.get':
        return ok({ value: {}, revision: 0 })
      case 'session.cwd':
        return ok({ sessionId: SESSION_ID, cwd: CWD, root: CWD, parent: null })
      case 'session.phase':
        return ok({ blank: false })
      case 'fs.trees':
      case 'fs.tree':
        return ok(method === 'fs.trees' ? { levels: [] } : { path: CWD, entries: [], truncated: false })
      case 'git.status':
      case 'git.worktrees':
        return ok(method === 'git.status' ? { isRepo: false, entries: [] } : [])
      case 'changes.ops':
        return ok({ events: [], lastSeq: -1 })
      default:
        return fail('not-mounted', `${method}：gaea 宿主半未接入`)
    }
  })
}

function loadOfficialBundle(): void {
  installModuleLoader(createModuleTable(primitives, {}))
  runInThisContext(readFileSync(join(LIB_DIR, 'client.js'), 'utf8'))
}

async function activate(): Promise<SidebarActivation> {
  const activation = await activateBetterSidebar({ locale: 'zh-CN', wsBaseUrl: 'http://127.0.0.1:18123' })
  await vi.waitFor(() => {
    expect(activation.registry.types().map((type) => type.kind).sort()).toEqual(['diff', 'editor', 'files', 'git', 'sidechat', 'subagent'])
  })
  return activation
}

/** 把 gaea 的 tab 记录按契约交给插件体（native/tab-adapter.tsx 的 NativeTabInfo）。 */
function tabInfoOf(activation: SidebarActivation, index = 0) {
  const tab = activation.sidebarRight.tabsOf(SESSION_ID)[index]
  if (tab === undefined) throw new Error('没有 tab 记录')
  return () => ({
    tab: {
      id: tab.id,
      kind: tab.kind,
      title: tab.title,
      contentId: tab.contentId,
      visible: tab.visible,
      navigation: { address: tab.navigation.address, params: tab.navigation.params as undefined, revision: tab.navigation.revision },
      signal: tab.signal,
    },
  })
}

let activation: SidebarActivation | undefined
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = stubHostApi()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  activation?.dispose()
  activation = undefined
  resetModuleLoaderForTests()
  document.querySelectorAll('[data-dsh-better-sidebar]').forEach((node) => node.remove())
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('betterSidebar 宿主门面 · 激活官方产物', () => {
  it('tab 类型、槽位与服务面都登记到了 gaea 的注册表', async () => {
    loadOfficialBundle()
    activation = await activate()
    const { registry, slots, ctx } = activation

    // 类型：四个可见页 + 隐藏的 diff + 文件页接管；底部终端不在右栏（bottomOnly）。
    expect(registry.types().map((type) => type.kind).sort()).toEqual(['diff', 'editor', 'files', 'git', 'sidechat', 'subagent'])
    expect(registry.typeByKind('files')?.id).toBe('dsh-better-sidebar:files')
    // 编辑器认领文件地址，其它页不认领。
    const address = 'dsh-resource://file/session/abc/README.md'
    expect(registry.candidates(address).map((hit) => hit.kind)).toEqual(['editor'])
    expect(registry.typeByKind('git')?.patterns).toBeUndefined()

    // 槽位：每个类型都有正文与标题 chip 两条登记，key = 类型的实现 id。
    const expectedKeys = ['dsh-better-sidebar:diff', 'dsh-better-sidebar:editor', 'dsh-better-sidebar:files', 'dsh-better-sidebar:git', 'dsh-better-sidebar:sidechat', 'dsh-better-sidebar:subagent']
    expect(slots.registrationsOf('sidebar.right.pane.tab').map((entry) => entry.key).sort()).toEqual(expectedKeys)
    expect(slots.registrationsOf('sidebar.right.pane.tab.title').map((entry) => entry.key).sort()).toEqual(expectedKeys)
    expect(slots.isDeclared('sidebar.right.tab.guide')).toBe(true)
    expect(slots.find('sidebar.right.tab.guide')?.component).toBeDefined()
    expect(slots.find('settings.section', 'better-sidebar')?.component).toBeDefined()
    expect(slots.find('settings.section.icon', 'better-sidebar')?.component).toBeDefined()

    // 服务面：插件自己 provide 的 betterSidebar。
    const service = ctx.get('betterSidebar') as Record<string, unknown>
    for (const name of ['getTabs', 'registerTab', 'registerFileViewer', 'openTab', 'closeTab', 'setSurface', 'getSnapshot', 'subscribeState']) {
      expect(service[name], name).toBeTypeOf('function')
    }
    expect((service.getTabs as () => Array<{ id: string }>)().map((tab) => tab.id).sort()).toEqual(['diff', 'editor', 'git', 'sidechat', 'subagent', 'terminal-bottom'])

    // 传输接缝：WebSocket 基地址已注入。
    expect(window.__DSH_TRANSPORT__?.streamBaseUrl).toBe('http://127.0.0.1:18123')
  })

  it('宿主按契约渲染文件页 tab 体与标题 chip', async () => {
    loadOfficialBundle()
    activation = await activate()
    const { sidebarRight, slots } = activation
    sidebarRight.setMounted(SESSION_ID)
    sidebarRight.openTab('files', {})
    const tab = sidebarRight.tabsOf(SESSION_ID)[0]
    expect(tab?.kind).toBe('files')
    expect(tab?.visible).toBe(true)
    // 同类已开：再开一次是聚焦而不是新开。
    sidebarRight.openTab('files', {})
    expect(sidebarRight.tabsOf(SESSION_ID)).toHaveLength(1)

    const body = slots.find('sidebar.right.pane.tab', 'dsh-better-sidebar:files')
    const chip = slots.find('sidebar.right.pane.tab.title', 'dsh-better-sidebar:files')
    if (body === undefined || chip === undefined) throw new Error('文件页的槽位登记缺失')

    let bodyContainer: HTMLElement | undefined
    await act(async () => {
      const view = render(createElement(body.component as ComponentType<Record<string, unknown>>, {
        ...body.inject?.('s1'),
        useTabInfo: tabInfoOf(activation!),
      }))
      bodyContainer = view.container
    })
    expect(bodyContainer?.querySelector('[data-dsh-native-tab-host]')).not.toBeNull()

    let chipContainer: HTMLElement | undefined
    await act(async () => {
      const view = render(createElement(chip.component as ComponentType<Record<string, unknown>>, {
        ...chip.inject?.('s1'),
        useTabInfo: tabInfoOf(activation!),
      }))
      chipContainer = view.container
    })
    expect(chipContainer?.textContent).toContain('文件')
  })

  it('插件根挂上了，且没有出现它的报错条', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    loadOfficialBundle()
    activation = await activate()
    await vi.waitFor(() => {
      expect(document.querySelector('[data-dsh-better-sidebar]')).not.toBeNull()
    })
    // 给根组件几轮 effect / 轮询的机会：快照引用不稳之类的门面缺陷会在这里以
    // 「Maximum update depth exceeded」冒出来，被插件自己的错误边界接住并打日志。
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150))
    })
    const reported = errors.mock.calls.map((call) => call.map(String).join(' ')).filter((text) => text.includes('[dsh-better-sidebar]'))
    expect(reported).toEqual([])
    const strip = [...document.body.querySelectorAll('div')].find((node) => node.textContent?.startsWith('[dsh-better-sidebar]') && node.textContent.includes(' error: '))
    expect(strip?.textContent ?? '').toBe('')
  })

  it('官方“侧边卡片”设置分区可由真实产物渲染', async () => {
    loadOfficialBundle()
    activation = await activate()
    const slot = activation.slots.find('settings.section', 'better-sidebar')
    if (slot === undefined) throw new Error('settings.section 槽位缺失')
    const injected = slot.inject?.()
    if (injected === undefined) throw new Error('settings.section 注入面缺失')
    let container: HTMLElement | undefined
    await act(async () => {
      const view = render(createElement(slot.component as ComponentType<Record<string, unknown>>, injected))
      container = view.container
    })
    expect(container?.textContent).toContain('DSH-better-sidebar')
    expect(container?.textContent).toContain('v0.33.0')
  })

  it('关闭 tab 会先跑同类 close handler，handler 抛错即否决', async () => {
    loadOfficialBundle()
    activation = await activate()
    const { sidebarRight } = activation
    sidebarRight.setMounted(SESSION_ID)
    sidebarRight.openTab('git', {})
    const veto = vi.fn(() => {
      throw new Error('未保存的草稿')
    })
    const offVeto = sidebarRight.registerCloseHandler('git', veto)
    expect(veto).not.toHaveBeenCalled()
    expect(() => sidebarRight.close('tab1')).toThrow('未保存的草稿')
    expect(veto).toHaveBeenCalledWith(SESSION_ID, expect.objectContaining({ kind: 'git' }))
    expect(sidebarRight.tabsOf(SESSION_ID)).toHaveLength(1)
    // 否决解除后再关：记录移除，signal 被 abort。
    offVeto()
    const signal = sidebarRight.tabsOf(SESSION_ID)[0]?.signal
    sidebarRight.close('tab1')
    expect(sidebarRight.tabsOf(SESSION_ID)).toHaveLength(0)
    expect(signal?.aborted).toBe(true)
  })
})
