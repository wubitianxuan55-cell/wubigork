// 右栏对账层的单测：gaea 的 tab 条（paneTabs）与官方插件的右栏控制器之间的双向镜像。
// 不加载官方产物——控制器与类型注册表就是门面自己的实现，类型登记照上游 native/index.ts
// 与 host.ts 的形状手工摆好。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetPaneTabsForTest, usePaneTabsStore } from '../lib/paneTabs'
import { sessionFileAddress } from './address'
import { sidebarSessionId, type SidebarBoard } from './board'
import {
  createPaneBridge,
  GAEA_PREVIEW_KIND,
  isHostPreviewPath,
  isPluginBodyTab,
  pageKindOfViewId,
  subagentChatAddress,
  viewIdOfPageKind,
  type PaneBridge,
} from './paneBridge'
import { createNativeTabRegistry, createSidebarRight } from './sidebarRight'

const SID = 's1'
const CONTROLLER_SID = sidebarSessionId('gaea', SID)
const CWD = 'C:\\ws'
const FILE = 'dsh-resource://file/**'
const addr = (rel: string): string => sessionFileAddress(CONTROLLER_SID, rel)
const LABELS: Record<string, string> = { files: '文件', git: 'Git', cad: 'CAD 图纸', browser: '浏览器' }

function setup() {
  const registry = createNativeTabRegistry()
  const fileName = (address: string): string => address.slice(address.lastIndexOf('/') + 1)
  // 插件自己的类型（照上游 native/index.ts：编辑器让出 Office 文档，files 页是接管登记）。
  registry.register({
    id: 'dsh-better-sidebar:editor', kind: 'editor', keepMounted: true, priority: 'extension',
    patterns: [FILE], canOpen: (address) => !address.endsWith('.docx') && !address.endsWith('.dwg'), title: fileName,
  })
  registry.register({ id: 'dsh-better-sidebar:files', kind: 'files', keepMounted: true, priority: 'extension', title: () => '文件' })
  registry.register({ id: 'dsh-better-sidebar:git', kind: 'git', keepMounted: true, priority: 'extension', title: () => 'Git' })
  registry.register({ id: 'dsh-better-sidebar:diff', kind: 'diff', keepMounted: true, priority: 'extension', title: () => 'Diff' })
  registry.register({ id: 'dsh-better-sidebar:subagent', kind: 'subagent', keepMounted: true, priority: 'extension', title: () => '任务' })
  registry.register({ id: 'dsh-better-sidebar:sidechat', kind: 'sidechat', keepMounted: true, multiple: true, priority: 'extension', title: () => '侧聊' })
  // gaea 的类型（照 host.ts）。
  registry.register({ id: 'gaea:preview', kind: GAEA_PREVIEW_KIND, priority: 'fallback', patterns: [FILE], canOpen: () => true, title: fileName })
  registry.register({ id: 'gaea:cad', kind: 'cad', priority: 'extension', patterns: ['dsh-resource://file/**/*.dwg'], title: () => 'CAD 图纸' })
  registry.register({ id: 'gaea:subagentchat', kind: 'subagentchat', priority: 'extension', patterns: ['dsh-resource://subagentchat/**'], title: () => '子代理会话' })
  const controller = createSidebarRight(registry)
  const openNativeViewFile = vi.fn()
  const openSubagentPane = vi.fn((ref: string, title: string) => {
    usePaneTabsStore.getState().openSubagentPane(ref, title)
  })
  const onPluginOpen = vi.fn()
  const onError = vi.fn()
  const board: SidebarBoard = {
    id: 'gaea',
    paneStore: usePaneTabsStore,
    labelOf: (id) => LABELS[id],
    nativeFileViews: { cad: 'cad' },
    nativeFilePatterns: { cad: ['dwg'] },
    openNativeViewFile,
    openSubagentPane,
  }
  const bridge = createPaneBridge({
    board,
    controller,
    registry,
    cwdOf: () => CWD,
    labelOf: (id) => LABELS[id],
    onPluginOpen,
    onError,
  })
  bridge.sync()
  return { registry, controller, bridge, openNativeViewFile, openSubagentPane, onPluginOpen, onError }
}

let live: PaneBridge | undefined

beforeEach(() => {
  resetPaneTabsForTest()
  usePaneTabsStore.getState().setSessionKey(SID)
})

afterEach(() => {
  live?.dispose()
  live = undefined
  resetPaneTabsForTest()
})

const setupLive = (): ReturnType<typeof setup> => {
  const env = setup()
  live = env.bridge
  return env
}

const paneIds = (): string[] => usePaneTabsStore.getState().tabs.map((tab) => tab.id)

describe('tab 归类', () => {
  it('插件页类与 gaea 自己的视图分得开', () => {
    expect(pageKindOfViewId('files')).toBe('files')
    expect(pageKindOfViewId('git')).toBe('git')
    expect(pageKindOfViewId('dsh-better-sidebar:sidechat')).toBe('sidechat')
    expect(pageKindOfViewId('dsh-better-sidebar:')).toBeUndefined()
    expect(pageKindOfViewId('browser')).toBeUndefined()
    expect(pageKindOfViewId('subagent')).toBeUndefined()
    expect(viewIdOfPageKind('git')).toBe('git')
    expect(viewIdOfPageKind('sidechat')).toBe('dsh-better-sidebar:sidechat')
  })

  it('文件 tab：gaea 真能画预览的那几类归 FilePreview，其余归插件编辑器', () => {
    for (const ext of ['docx', 'xlsx', 'pptx', 'pdf', 'png', 'svg', 'DOC']) expect(isHostPreviewPath(`a/b/x.${ext}`)).toBe(true)
    for (const ext of ['md', 'txt', 'json', 'csv', 'py', 'dwg', 'html']) expect(isHostPreviewPath(`a/b/x.${ext}`)).toBe(false)
    expect(isHostPreviewPath('Makefile')).toBe(false)
    expect(isHostPreviewPath('a/b/.gitignore')).toBe(false)
    expect(isPluginBodyTab({ id: 'view:files', kind: 'view', viewId: 'files', title: '文件' })).toBe(true)
    expect(isPluginBodyTab({ id: 'file:a.md', kind: 'file', path: 'a.md', title: 'a.md' })).toBe(true)
    expect(isPluginBodyTab({ id: 'file:a.docx', kind: 'file', path: 'a.docx', title: 'a.docx' })).toBe(false)
    expect(isPluginBodyTab({ id: 'view:browser', kind: 'view', viewId: 'browser', title: '浏览器' })).toBe(false)
    // 控制器最终认领类型优先于扩展名：文学没有 CAD 面板时，dwg 会被 gaea-preview
    // 兜底认领，正文必须交回 FilePreview。
    expect(isPluginBodyTab({ id: 'file:a.dwg', kind: 'file', path: 'a.dwg', title: 'a.dwg' }, GAEA_PREVIEW_KIND)).toBe(false)
    expect(isPluginBodyTab({ id: 'file:a.md', kind: 'file', path: 'a.md', title: 'a.md' }, 'editor')).toBe(true)
  })
})

describe('右栏对账：paneTabs → 控制器', () => {
  it('gaea 开 files / git 视图 tab：控制器各一条记录，前台那个可见', () => {
    const { controller, bridge } = setupLive()
    const pane = usePaneTabsStore.getState()
    pane.openView('files', '文件')
    pane.openView('git', 'Git')
    expect(controller.tabsOf(CONTROLLER_SID).map((tab) => [tab.kind, tab.visible])).toEqual([['files', false], ['git', true]])
    expect(bridge.nativeTabOf('view:files')?.kind).toBe('files')
    // gaea 自己的面板不是插件 tab；它在前台时插件的页全部收起。
    pane.openView('browser', '浏览器')
    expect(bridge.nativeTabOf('view:browser')).toBeUndefined()
    expect(controller.tabsOf(CONTROLLER_SID).every((tab) => !tab.visible)).toBe(true)
  })

  it('gaea 开文件 tab：按地址开编辑器；Office 文件落到 gaea 的预览类型', () => {
    const { controller } = setupLive()
    const pane = usePaneTabsStore.getState()
    pane.openFile('docs/a.md', 'a.md')
    pane.openFile('交付/报告.docx', '报告.docx')
    const byKind = new Map(controller.tabsOf(CONTROLLER_SID).map((tab) => [tab.kind, tab]))
    expect(byKind.get('editor')?.navigation.address).toBe(addr('docs/a.md'))
    expect(byKind.get('editor')?.visible).toBe(false)
    expect(byKind.get(GAEA_PREVIEW_KIND)?.navigation.address).toBe(addr('交付/报告.docx'))
    expect(byKind.get(GAEA_PREVIEW_KIND)?.visible).toBe(true)
  })

  it('在 gaea 这边关插件 tab：先过插件的关闭钩子，钩子否决则 tab 保留', () => {
    const { controller, bridge } = setupLive()
    usePaneTabsStore.getState().openFile('a.md', 'a.md')
    const offVeto = controller.registerCloseHandler('editor', () => {
      throw new Error('草稿落盘失败')
    })
    expect(() => bridge.close('file:a.md')).toThrow('草稿落盘失败')
    expect(paneIds()).toEqual(['file:a.md'])
    expect(controller.tabsOf(CONTROLLER_SID).map((tab) => tab.kind)).toEqual(['editor'])

    offVeto()
    const flushed = vi.fn()
    controller.registerCloseHandler('editor', flushed)
    bridge.close('file:a.md')
    expect(flushed).toHaveBeenCalledTimes(1)
    expect(paneIds()).toEqual([])
    expect(controller.tabsOf(CONTROLLER_SID)).toEqual([])
  })

  it('绕过桥直接删 paneTabs 的插件 tab 时钩子否决：tab 被补回来', async () => {
    const { controller, onError } = setupLive()
    usePaneTabsStore.getState().openFile('a.md', 'a.md')
    controller.registerCloseHandler('editor', () => {
      throw new Error('草稿落盘失败')
    })
    usePaneTabsStore.getState().removePath('a.md')
    expect(paneIds()).toEqual([])
    await new Promise<void>((resolve) => {
      queueMicrotask(() => resolve())
    })
    expect(onError).toHaveBeenCalledTimes(1)
    expect(paneIds()).toEqual(['file:a.md'])
  })
})

describe('右栏对账：控制器 → paneTabs', () => {
  it('插件开一个文件：paneTabs 多一个文件 tab 并成为前台', () => {
    const { controller, onPluginOpen } = setupLive()
    controller.openResource(addr('src/b.ts'))
    const pane = usePaneTabsStore.getState()
    expect(pane.tabs.map((tab) => [tab.id, tab.kind, tab.path, tab.title])).toEqual([['file:src/b.ts', 'file', 'src/b.ts', 'b.ts']])
    expect(pane.active).toBe('file:src/b.ts')
    expect(onPluginOpen).toHaveBeenCalledTimes(1)
  })

  it('插件开 Office 文件（gaea 的预览类型认领）：同样落成文件 tab', () => {
    const { controller } = setupLive()
    controller.openResource(addr('交付/报告.docx'))
    expect(paneIds()).toEqual(['file:交付/报告.docx'])
    expect(controller.tabsOf(CONTROLLER_SID)[0]?.kind).toBe(GAEA_PREVIEW_KIND)
  })

  it('插件开 dwg：走 CAD 面板的打开链，与右栏的 CAD 视图 tab 配成一对', () => {
    const { controller, bridge, openNativeViewFile } = setupLive()
    controller.openResource(addr('图纸/a.dwg'))
    expect(openNativeViewFile).toHaveBeenCalledWith('cad', '图纸/a.dwg')
    expect(paneIds()).toEqual(['view:cad'])
    expect(bridge.nativeTabOf('view:cad')?.kind).toBe('cad')
  })

  it('插件聚焦 / 关闭：paneTabs 跟随', () => {
    const { controller } = setupLive()
    const pane = usePaneTabsStore.getState()
    pane.openView('files', '文件')
    pane.openView('browser', '浏览器')
    const files = controller.tabsOf(CONTROLLER_SID).find((tab) => tab.kind === 'files')
    if (files === undefined) throw new Error('files 记录缺失')
    controller.focus(files.id)
    expect(usePaneTabsStore.getState().active).toBe('view:files')
    controller.close(files.id)
    expect(paneIds()).toEqual(['view:browser'])
  })

  it('插件开页类（diff）：paneTabs 开带命名空间的视图 tab，标题取 seed', () => {
    const { controller } = setupLive()
    controller.openTab('diff', {
      params: {
        title: 'a.md ↔ b.md',
        diff: { path: 'a.md', staged: false },
        meta: { source: 'changes' },
      },
    })
    const native = controller.tabsOf(CONTROLLER_SID)[0]
    expect(usePaneTabsStore.getState().tabs).toEqual([
      {
        id: 'view:dsh-better-sidebar:diff',
        kind: 'view',
        viewId: 'dsh-better-sidebar:diff',
        title: 'a.md ↔ b.md',
        meta: {
          nativeParams: {
            title: 'a.md ↔ b.md',
            diff: { path: 'a.md', staged: false },
            meta: { source: 'changes' },
          },
          nativeContentId: native?.contentId,
        },
      },
    ])
  })

  it('上游参数完整往返：侧聊 threadId / contentId 在控制器重建后仍原样送回', () => {
    const first = setupLive()
    first.controller.openTab('sidechat', {
      params: { title: '侧聊 1', meta: { threadId: 'sa_thread_1' }, futureSeed: { keep: true } },
    })
    const original = first.controller.tabsOf(CONTROLLER_SID)[0]
    const paneTab = usePaneTabsStore.getState().tabs[0]
    expect(paneTab?.meta?.nativeParams).toEqual({
      title: '侧聊 1',
      meta: { threadId: 'sa_thread_1' },
      futureSeed: { keep: true },
    })
    expect(paneTab?.meta?.nativeContentId).toBe(original?.contentId)

    first.bridge.dispose()
    live = undefined
    const restored = setupLive()
    const rebuilt = restored.controller.tabsOf(CONTROLLER_SID)[0]
    expect(rebuilt?.kind).toBe('sidechat')
    expect(rebuilt?.contentId).toBe(original?.contentId)
    expect(rebuilt?.navigation.params).toEqual({
      title: '侧聊 1',
      meta: { threadId: 'sa_thread_1' },
      futureSeed: { keep: true },
    })
  })

  it('侧聊页的身份带官方前缀；旧式随机身份恢复时换成带前缀的并回写 pane tab', () => {
    const first = setupLive()
    first.controller.openTab('sidechat', { params: { title: '侧聊 1', meta: { threadId: 'th_1' } } })
    const original = first.controller.tabsOf(CONTROLLER_SID)[0]
    // 上游 native/sidechat-bindings.ts 的 SIDECHAT_CONTENT_PREFIX：插件只认这个前缀的页为
    // 独立 occurrence，据此持久化「页签 ↔ 线程」的绑定。
    expect(original?.contentId.startsWith('sidebar://sidechat/')).toBe(true)

    // 模拟旧版本落盘的 pane tab：contentId 是当时的随机 id。
    usePaneTabsStore.getState().updateTabMeta?.('view:dsh-better-sidebar:sidechat', { nativeContentId: 'legacy-random-id' })
    first.bridge.dispose()
    live = undefined
    const restored = setupLive()
    const rebuilt = restored.controller.tabsOf(CONTROLLER_SID)[0]
    expect(rebuilt?.contentId).not.toBe('legacy-random-id')
    expect(rebuilt?.contentId.startsWith('sidebar://sidechat/')).toBe(true)
    // 新身份回写持久化状态：下次重启沿用同一个，插件内存 / 本地存储里的绑定才认得回。
    expect(usePaneTabsStore.getState().tabs[0]?.meta?.nativeContentId).toBe(rebuilt?.contentId)
    expect(rebuilt?.navigation.params).toEqual({ title: '侧聊 1', meta: { threadId: 'th_1' } })
  })

  it('页类重新打开换了种子：pane tab 的持久化参数跟着更新', () => {
    const { controller } = setupLive()
    controller.openTab('diff', { params: { title: 'a.md ↔ b.md', diff: { path: 'a.md', staged: false } } })
    controller.openTab('diff', { params: { title: 'c.md ↔ d.md', diff: { path: 'c.md', staged: true } } })
    const paneTab = usePaneTabsStore.getState().tabs.find((entry) => entry.id === 'view:dsh-better-sidebar:diff')
    // paneTabs 的持久化只认 meta：不回写的话，重启后 diff 页恢复的是上一个目标文件。
    expect(paneTab?.meta?.nativeParams).toEqual({ title: 'c.md ↔ d.md', diff: { path: 'c.md', staged: true } })
    expect(paneTab?.meta?.nativeContentId).toBe(controller.tabsOf(CONTROLLER_SID)[0]?.contentId)
  })

  it('文件资源参数也往返：落点行与未知新字段随 pane tab 恢复', () => {
    const first = setupLive()
    first.controller.openResource(addr('docs/a.md'), {
      params: { line: 42, meta: { jump: 'grep' }, futureParam: ['x'] },
    })
    const original = first.controller.tabsOf(CONTROLLER_SID)[0]
    expect(usePaneTabsStore.getState().tabs[0]?.meta?.nativeParams).toEqual({
      line: 42,
      meta: { jump: 'grep' },
      futureParam: ['x'],
    })

    first.bridge.dispose()
    live = undefined
    const restored = setupLive()
    const rebuilt = restored.controller.tabsOf(CONTROLLER_SID)[0]
    expect(rebuilt?.navigation.address).toBe(original?.navigation.address)
    expect(rebuilt?.navigation.params).toEqual({
      line: 42,
      meta: { jump: 'grep' },
      futureParam: ['x'],
    })
  })

  it('多实例页类：插件开两个侧聊 = 两个 tab，按开启顺序一一配对', () => {
    const { controller, bridge } = setupLive()
    controller.openTab('sidechat', { params: { title: '侧聊 1' } })
    controller.openTab('sidechat', { params: { title: '侧聊 2' } })
    expect(paneIds()).toEqual(['view:dsh-better-sidebar:sidechat#1', 'view:dsh-better-sidebar:sidechat#2'])
    // 控制器的 tabsOf 回的是活数组（原地增删），要留快照得拷一份。
    const natives = [...controller.tabsOf(CONTROLLER_SID)]
    expect(natives).toHaveLength(2)
    const first = bridge.nativeTabOf('view:dsh-better-sidebar:sidechat#1')
    expect(first?.id).toBe(natives[0]?.id)
    controller.closeIn(CONTROLLER_SID, natives[0]?.id ?? '')
    expect(paneIds()).toEqual(['view:dsh-better-sidebar:sidechat#2'])
    expect(bridge.nativeTabOf('view:dsh-better-sidebar:sidechat#2')?.id).toBe(natives[1]?.id)
  })

  it('子代理 transcript 资源：落到 gaea 现成的 subagent 会话 pane', () => {
    const { registry, controller, bridge, openSubagentPane } = setupLive()
    expect(registry.candidates(subagentChatAddress('sa_child')).map((entry) => entry.kind)).toContain('subagentchat')
    controller.openResource(subagentChatAddress('sa_child'), { params: { title: '核对章节' } })
    expect(controller.tabsOf(CONTROLLER_SID).map((tab) => tab.kind)).toEqual(['subagentchat'])
    expect(openSubagentPane).toHaveBeenCalledWith('sa_child', '核对章节')
    expect(paneIds()).toEqual(['sub:sa_child'])
    expect(usePaneTabsStore.getState().tabs[0]?.meta?.subagentRef).toBe('sa_child')
    expect(bridge.nativeTabOf('sub:sa_child')?.kind).toBe('subagentchat')
  })

  it('同一个文件两种拼写：插件再开时认已有的 tab，不开第二个', () => {
    const { controller } = setupLive()
    usePaneTabsStore.getState().openFile('docs\\a.md', 'a.md')
    controller.openResource(addr('docs/a.md'))
    expect(paneIds()).toEqual(['file:docs\\a.md'])
    expect(controller.tabsOf(CONTROLLER_SID)).toHaveLength(1)
  })
})

describe('面板面与后台打开', () => {
  /** 照 host.ts 的接法登记面板面：栏开着，前台页由桥回答。 */
  const bindPanel = (env: ReturnType<typeof setupLive>): void => {
    env.controller.bindPanel({
      isExpanded: () => true,
      active: () => env.bridge.activeFace(),
      toggleExpanded: () => {},
    })
  }

  it('面板面报前台页：插件页回控制器记录 id 与页类型，gaea 自己的面板按 tab 认，空栏 undefined', () => {
    const env = setupLive()
    expect(env.bridge.activeFace()).toBeUndefined()
    const pane = usePaneTabsStore.getState()
    pane.openView('files', '文件')
    const files = env.controller.tabsOf(CONTROLLER_SID).find((tab) => tab.kind === 'files')
    expect(env.bridge.activeFace()).toEqual({ id: files?.id, kind: 'files' })
    pane.openView('browser', '浏览器')
    expect(env.bridge.activeFace()).toEqual({ id: 'view:browser', kind: 'view:browser' })
    // 文件 tab 都有控制器记录（gaea 的预览类型也登记在注册表里）：回记录 id。
    pane.openFile('交付/报告.docx', '报告.docx')
    const preview = env.controller.tabsOf(CONTROLLER_SID).find((tab) => tab.kind === GAEA_PREVIEW_KIND)
    expect(env.bridge.activeFace()).toEqual({ id: preview?.id, kind: GAEA_PREVIEW_KIND })
    pane.openFile('docs/a.md', 'a.md')
    const editor = env.controller.tabsOf(CONTROLLER_SID).find((tab) => tab.kind === 'editor')
    expect(env.bridge.activeFace()).toEqual({ id: editor?.id, kind: 'editor' })
  })

  it('后台打开任务页（读者在看 gaea 自己的面板）：页签进 tab 条，前台不动，记录不可见；点上去才切过去', () => {
    const env = setupLive()
    bindPanel(env)
    const pane = usePaneTabsStore.getState()
    pane.openView('browser', '浏览器')
    env.controller.openTab('subagent', { revealIfOpened: false, params: { title: '任务' } })
    expect(paneIds()).toEqual(['view:browser', 'view:dsh-better-sidebar:subagent'])
    expect(usePaneTabsStore.getState().active).toBe('view:browser')
    expect(env.bridge.nativeTabOf('view:dsh-better-sidebar:subagent')?.visible).toBe(false)
    // 页毕竟开出来了：宿主照常收到「插件开了页」（右栏收着时据此展开）。
    expect(env.onPluginOpen).toHaveBeenCalledTimes(1)

    usePaneTabsStore.getState().activate('view:dsh-better-sidebar:subagent')
    expect(env.bridge.nativeTabOf('view:dsh-better-sidebar:subagent')?.visible).toBe(true)
    expect(env.controller.activeTabOf(CONTROLLER_SID)?.kind).toBe('subagent')
  })

  it('后台打开任务页（读者在看插件自己的页）：同样不夺前台', () => {
    const env = setupLive()
    bindPanel(env)
    usePaneTabsStore.getState().openView('git', 'Git')
    env.controller.openTab('subagent', { revealIfOpened: false, params: { title: '任务' } })
    expect(usePaneTabsStore.getState().active).toBe('view:git')
    expect(env.controller.tabsOf(CONTROLLER_SID).map((tab) => [tab.kind, tab.visible])).toEqual([['git', true], ['subagent', false]])
  })

  it('栏里空着：后台打开的页照常上前台（不然开出来了没人看得见）', () => {
    const env = setupLive()
    bindPanel(env)
    env.controller.openTab('subagent', { revealIfOpened: false, params: { title: '任务' } })
    expect(usePaneTabsStore.getState().active).toBe('view:dsh-better-sidebar:subagent')
  })

  it('没登记面板面：读者在看 gaea 面板时无从得知，后台打开照旧上前台', () => {
    const env = setupLive()
    usePaneTabsStore.getState().openView('browser', '浏览器')
    env.controller.openTab('subagent', { revealIfOpened: false, params: { title: '任务' } })
    expect(usePaneTabsStore.getState().active).toBe('view:dsh-better-sidebar:subagent')
  })
})

describe('会话切换', () => {
  it('切走再切回：控制器保留的旧席位记录被重新认领，不重复建', () => {
    const { controller } = setupLive()
    const pane = usePaneTabsStore.getState()
    pane.openView('files', '文件')
    pane.openFile('a.md', 'a.md')
    const before = controller.tabsOf(CONTROLLER_SID).map((tab) => tab.id)
    pane.setSessionKey('s2')
    expect(controller.mounted.getSnapshot()).toBe(sidebarSessionId('gaea', 's2'))
    expect(controller.tabsOf(sidebarSessionId('gaea', 's2'))).toEqual([])
    pane.setSessionKey(SID)
    expect(paneIds()).toEqual(['view:files', 'file:a.md'])
    expect(controller.tabsOf(CONTROLLER_SID).map((tab) => tab.id)).toEqual(before)
  })
})
