// host.test.tsx — 真宿主 + 官方产物 + gaea 的 WorkspacePane：接线成立性的 jsdom 冒烟。
//
// boot.test.tsx 只验门面能把官方 UI 半扶起来；这里把 host.ts（宿主单例）、paneBridge
// （tab 条 ⇄ 控制器对账）、PluginTabStack（正文与标题 chip）、WorkspacePane（gaea 自己的
// tab 条）串起来跑，锁的是「用户在 gaea 右栏里点『文件』→ 看到的是官方插件的文件页」
// 这条链，以及双向对账在真插件身上的行为（插件开 / 关 / 聚焦、gaea 这边关、Office 文件
// 仍走 gaea 的预览）。宿主半（Go 的 /sidebar/api）用桩，不代表它的真实行为。
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { runInThisContext } from 'node:vm'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { WorkspacePane } from '../components/WorkspacePane'
import { WorkspacePane as WenxueWorkspacePane } from '../../wenxue/components/WorkspacePane'
import { ToastProvider } from '../components/Toast'
import { LocaleProvider } from '../lib/i18n'
import { useBetterSidebar } from '../app/useBetterSidebar'
import { GAEA_SIDEBAR_BOARD } from './gaeaBoard'
import { resetPaneTabsForTest, usePaneTabsStore } from '../lib/paneTabs'
import {
  resetPaneTabsForTest as resetWenxuePaneTabsForTest,
  usePaneTabsStore as useWenxuePaneTabsStore,
} from '../../wenxue/lib/paneTabs'
import type { WorkspacePanelContext } from '../lib/sidebarRegistry'
import type { WorkspacePanelContext as WenxueWorkspacePanelContext } from '../../wenxue/lib/sidebarRegistry'
import { WENXUE_SIDEBAR_BOARD } from '../../wenxue/app/sidebarBoard'
import type { PreviewResult } from '../lib/types'
import { disposeSidebarHostForTests, getSidebarHost, openSidebarFolder, pushSidebarOpen, type SidebarHost } from './host'
import { sidebarSessionId } from './board'
import { subagentChatAddress } from './paneBridge'
import type { SidebarRootLive } from './members'
import { createModuleTable, installModuleLoader, primitives, resetModuleLoaderForTests } from './index'
import { createHostApiStub, type HostApiStub } from './testing/hostApiStub'

const LIB_DIR = resolve(__dirname, '../../../public/vendor/dsh-better-sidebar/lib')
const SESSION_ID = 'session-1'
const CONTROLLER_SESSION_ID = sidebarSessionId('gaea', SESSION_ID)
const CWD = 'C:\\workspace\\demo'
const MEMBERS = [
  { id: 'sa_1', name: '核对章节', status: 'running', task: '核对章节', lastText: '正在核对', lastTs: 1_700_000_000 },
  {
    id: 'sa_2',
    name: '整理引文',
    status: 'running',
    task: '整理引文',
    parentId: 'sa_1',
    lastText: '正在整理引文',
    lastTs: 1_700_000_001,
  },
] as const

const mocks = vi.hoisted(() => ({
  hostInfo: vi.fn(async () => ({ wsBaseUrl: 'ws://127.0.0.1:18123' })),
  setSessionRoot: vi.fn(async (_sessionId: string, _root: string) => undefined),
  setSessionContext: vi.fn(async (_sessionId: string, _board: string, _sessionPath: string, _title: string) => undefined),
  removeSession: vi.fn(async (_sessionId: string) => undefined),
  setSessionSubagents: vi.fn(async (_sessionId: string, _payload: string) => undefined),
  pushOpen: vi.fn(async (_sessionId: string, _kind: string, _target: string, _title: string) => undefined),
  subagentTranscript: vi.fn(async (_sessionPath: string, ref: string) => ({
    ref,
    task: '核对章节',
    messages: [
      { role: 'user', content: '核对章节' },
      { role: 'assistant', content: '已核对' },
    ],
  })),
  subagentRuns: vi.fn(async () => ({
    available: true,
    runs: [{
      ref: 'sa_2', status: 'running', kind: 'subagent', task: '整理引文',
      createdAt: '2026-12-05T00:00:00Z', updatedAt: '2026-12-05T00:00:01Z',
    }],
    total: 1,
    running: 1,
  })),
  preview: vi.fn(async (rel: string): Promise<PreviewResult> => ({
    path: rel,
    name: rel.split('/').pop() ?? rel,
    ext: '',
    size: 3,
    kind: 'text',
    body: `gaea 预览：${rel}`,
    dataUrl: '',
    error: '',
  })),
}))

vi.mock('../lib/bridge', () => ({
  app: {
    GaeaSidebarHostInfo: () => mocks.hostInfo(),
    GaeaSidebarSetSessionRoot: (sessionId: string, root: string) => mocks.setSessionRoot(sessionId, root),
    GaeaSidebarSetSessionContext: (sessionId: string, board: string, sessionPath: string, title: string) =>
      mocks.setSessionContext(sessionId, board, sessionPath, title),
    GaeaSidebarRemoveSession: (sessionId: string) => mocks.removeSession(sessionId),
    GaeaSidebarSetSessionSubagents: (sessionId: string, payload: string) => mocks.setSessionSubagents(sessionId, payload),
    GaeaSidebarPushOpen: (sessionId: string, kind: string, target: string, title: string) =>
      mocks.pushOpen(sessionId, kind, target, title),
    GaeaSubagentTranscript: (sessionPath: string, ref: string) => mocks.subagentTranscript(sessionPath, ref),
    SubagentTranscript: (sessionPath: string, ref: string) => mocks.subagentTranscript(sessionPath, ref),
    SubagentRuns: () => mocks.subagentRuns(),
    DeliverableRegistry: vi.fn(async () => null),
    Preview: (rel: string) => mocks.preview(rel),
    WriteFile: vi.fn(async () => {}),
    OpenWorkspacePath: vi.fn(async () => {}),
    RevealWorkspacePath: vi.fn(async () => {}),
    FileSearch: vi.fn(async () => []),
  },
  onEvent: () => () => {},
  onSubagentText: () => () => {},
}))

vi.mock('../components/ContextViewSwitch', () => ({
  ContextViewSwitch: (props: { sessionPath?: string; running?: boolean; host?: string }) => (
    <div data-testid="office-context-pane">{`${props.sessionPath ?? ''}|${props.running === true}|${props.host ?? ''}`}</div>
  ),
}))

vi.mock('../../wenxue/components/ContextViewSwitch', () => ({
  ContextViewSwitch: (props: { sessionPath?: string; running?: boolean; host?: string }) => (
    <div data-testid="wenxue-context-pane">{`${props.sessionPath ?? ''}|${props.running === true}|${props.host ?? ''}`}</div>
  ),
}))

const ctx: WorkspacePanelContext = {
  cwd: CWD,
  currentSessionPath: 'C:\\sessions\\session-1.jsonl',
  sessionDeliverables: [],
  sessionChanges: [],
  freshDeliverablePaths: [],
  onClosePanel: vi.fn(),
  onLocateSource: vi.fn(),
}

/** 办公 App 的最小替身：挂上宿主喂数口，再画 gaea 自己的右栏。 */
function OfficeShell({
  active, onPluginOpen, running = false, rootLive, onRefreshSubagents,
}: {
  active: boolean
  onPluginOpen: () => void
  running?: boolean
  rootLive?: SidebarRootLive
  onRefreshSubagents?: () => void
}) {
  useBetterSidebar({
    active,
    scope: 'gaea',
    board: GAEA_SIDEBAR_BOARD,
    sessionKey: SESSION_ID,
    cwd: CWD,
    sessionPath: 'C:\\sessions\\session-1.jsonl',
    title: '演示会话',
    running,
    members: MEMBERS,
    ...(rootLive === undefined ? {} : { rootLive }),
    locale: 'zh',
    panelOpen: true,
    togglePanel: () => {},
    ...(onRefreshSubagents === undefined ? {} : { refreshSubagents: onRefreshSubagents }),
    onPluginOpen,
  })
  return <WorkspacePane context={ctx} />
}

const wenxueCtx: WenxueWorkspacePanelContext = {
  cwd: 'C:\\books\\demo',
  refreshKey: 0,
  sessionDeliverables: [],
  sessionChanges: [],
  freshDeliverablePaths: [],
  onOpenFile: vi.fn(),
  onClosePanel: vi.fn(),
  onRefreshPanel: vi.fn(),
  onLocateSource: vi.fn(),
  onRevealInTree: vi.fn(),
  onAutoWidenPanel: vi.fn(),
}

function WenxueShell({ active, onPluginOpen }: { active: boolean; onPluginOpen: () => void }) {
  useBetterSidebar({
    scope: 'wenxue',
    active,
    board: WENXUE_SIDEBAR_BOARD,
    sessionKey: 'wenxue-demo',
    cwd: wenxueCtx.cwd,
    sessionPath: 'C:\\books\\sessions\\wenxue-demo.jsonl',
    title: '文学演示会话',
    running: false,
    locale: 'zh',
    panelOpen: true,
    togglePanel: () => {},
    onPluginOpen,
  })
  return (
    <div data-testid="wenxue-shell">
      <WenxueWorkspacePane context={wenxueCtx} sidebarScope="wenxue" />
    </div>
  )
}

function DualShell({ active }: { active: 'gaea' | 'wenxue' }) {
  return (
    <LocaleProvider>
      <ToastProvider>
        <OfficeShell active={active === 'gaea'} onPluginOpen={vi.fn()} />
        <WenxueShell active={active === 'wenxue'} onPluginOpen={vi.fn()} />
      </ToastProvider>
    </LocaleProvider>
  )
}

function mountShell(options: { running?: boolean; rootLive?: SidebarRootLive; onRefreshSubagents?: () => void } = {}) {
  const onPluginOpen = vi.fn()
  render(
    <LocaleProvider>
      <ToastProvider>
        <OfficeShell
          active
          onPluginOpen={onPluginOpen}
          running={options.running}
          rootLive={options.rootLive}
          onRefreshSubagents={options.onRefreshSubagents}
        />
      </ToastProvider>
    </LocaleProvider>,
  )
  return { onPluginOpen }
}

async function hostReady(): Promise<SidebarHost> {
  await waitFor(() => expect(getSidebarHost()).toBeDefined())
  const host = getSidebarHost()
  if (host === undefined) throw new Error('宿主没有激活')
  return host
}

const layerOf = (paneId: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-pane-layer="${paneId}"]`)

const tabOf = (paneId: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-pane-tab="${paneId}"]`)

/** gaea 自己的页签条（插件页内部也有 role=tab，不在这个 tablist 里）。 */
const gaeaTablist = (): HTMLElement => screen.getByRole('tablist', { name: '工作台标签页' })
const tabNames = (): Array<string | null> =>
  [...gaeaTablist().querySelectorAll<HTMLElement>('[role="tab"]')].map((node) => node.getAttribute('aria-label'))

const isSelected = (paneId: string): boolean | undefined =>
  tabOf(paneId)?.querySelector('[role="tab"]')?.getAttribute('aria-selected') === 'true'

const mustTab = async (paneId: string): Promise<HTMLElement> => {
  const node = await waitFor(() => {
    const found = tabOf(paneId)
    if (found === null) throw new Error(`页签 ${paneId} 没有出现（现有：${tabNames().join(' | ')}）`)
    return found
  })
  return node
}

const guideNode = async (): Promise<HTMLElement> => waitFor(() => {
  const node = document.querySelector<HTMLElement>('[data-sidebar-right-guide]')
  if (node === null) throw new Error('官方开始页没有出现')
  return node
})

let errors: MockInstance<typeof console.error>
let stub: HostApiStub

beforeEach(() => {
  resetPaneTabsForTest()
  resetWenxuePaneTabsForTest()
  usePaneTabsStore.getState().setSessionKey(SESSION_ID)
  useWenxuePaneTabsStore.getState().setSessionKey('wenxue-demo')
  stub = createHostApiStub({
    sessionId: CONTROLLER_SESSION_ID,
    cwd: CWD,
    entries: [{ name: '交付', isDir: true }, { name: 'README.md', isDir: false }],
    files: { 'README.md': '# 演示\n\n这是一段正文。\n' },
    subagentsLive: {
      [CONTROLLER_SESSION_ID]: {},
      sa_1: {
        running: true,
        text: '正在核对',
        lastEventTime: 1_700_000_000_000,
        summary: {
          counts: [],
          running: 'tools',
          runningDetail: '正在核对',
        },
      },
      sa_2: {
        running: true,
        text: '正在整理引文',
        lastEventTime: 1_700_000_001_000,
        summary: {
          counts: [],
          running: 'tools',
          runningDetail: '正在整理引文',
        },
      },
    },
  })
  vi.stubGlobal('fetch', stub.fetch)
  // 官方产物是按 DSH 平台写的：先装 gaea 提供的模块加载器，再在同一个全局里执行它。
  installModuleLoader(createModuleTable(primitives, {}))
  runInThisContext(readFileSync(join(LIB_DIR, 'client.js'), 'utf8'))
  errors = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  disposeSidebarHostForTests()
  resetModuleLoaderForTests()
  resetPaneTabsForTest()
  resetWenxuePaneTabsForTest()
  document.querySelectorAll('[data-dsh-better-sidebar]').forEach((node) => node.remove())
  vi.unstubAllGlobals()
  errors.mockRestore()
})

/** 插件自己的错误边界 / 断言打到 console.error 的内容（门面缺陷会在这里露头）。 */
const pluginReported = (): string[] =>
  errors.mock.calls
    .map((call) => call.map(String).join(' '))
    .filter((text) => text.includes('[dsh-better-sidebar]'))

describe('右栏 × 官方插件：宿主接线', () => {
  it('官方「开始」页点文件卡 → gaea 的 tab 条上出现插件页签，正文是官方文件页', async () => {
    mountShell()
    await hostReady()
    // 传输接缝：Go 给的是 ws://，上游契约要 http:// 源（门面负责换）。
    expect(window.__DSH_TRANSPORT__?.streamBaseUrl).toBe('http://127.0.0.1:18123')
    // 会话先于宿主激活到达：激活后补灌给插件与宿主半。
    expect(getSidebarHost()?.activation.sessions.list.getSnapshot().byId[CONTROLLER_SESSION_ID]?.cwd).toBe(CWD)
    expect(getSidebarHost()?.activation.sessions.list.getSnapshot().byId.sa_1?.parentId).toBe(CONTROLLER_SESSION_ID)
    expect(mocks.setSessionContext).toHaveBeenCalledWith(
      CONTROLLER_SESSION_ID,
      'gaea',
      'C:\\sessions\\session-1.jsonl',
      '演示会话',
    )
    expect(mocks.setSessionSubagents).toHaveBeenCalledWith(
      CONTROLLER_SESSION_ID,
      expect.stringContaining('核对章节'),
    )
    expect(mocks.setSessionRoot).toHaveBeenCalledWith(CONTROLLER_SESSION_ID, CWD)

    const guide = await guideNode()
    expect(guide.getAttribute('data-dsh-guide-grid')).toBe('true')
    expect(screen.getByText('开始')).toBeTruthy()
    fireEvent.click(within(guide).getByRole('button', { name: /^文件/ }))
    const tab = await mustTab('view:files')
    expect(tab.hasAttribute('data-plugin')).toBe(true)
    // 标题 chip 由插件画，落在 gaea 的页签标题位里
    expect(within(tab).getByText('文件')).toBeTruthy()
    // 正文：插件栈里这一层可见，里面是插件自己的 tab 体宿主，列出了工作根下的条目
    const layer = layerOf('view:files')
    expect(layer?.hidden).toBe(false)
    await waitFor(() => expect(layer?.querySelector('[data-dsh-native-tab-host]')).not.toBeNull())
    expect(await within(layer as HTMLElement).findByText('README.md')).toBeTruthy()
    // 插件控制器里是同一条记录
    const host = getSidebarHost()
    const records = host?.activation.sidebarRight.tabsOf(CONTROLLER_SESSION_ID) ?? []
    expect(records.map((record) => [record.kind, record.visible])).toEqual([['files', true]])
    expect(host?.bridgeOf('gaea')?.nativeTabOf('view:files')?.id).toBe(records[0]?.id)
    expect(pluginReported()).toEqual([])
  })

  it('官方开始页同时列出 gaea 自有面板，点产物卡直接打开对应页签', async () => {
    mountShell()
    await hostReady()
    const guide = await guideNode()

    fireEvent.click(within(guide).getByRole('button', { name: /^产物/ }))
    await mustTab('view:deliverables')
    expect(isSelected('view:deliverables')).toBe(true)
    await waitFor(() => expect(document.querySelector('[data-sidebar-right-guide]')).toBeNull())
    expect(usePaneTabsStore.getState().tabs.map((entry) => entry.id)).toEqual(['view:deliverables'])
    expect(pluginReported()).toEqual([])
  })

  it('开始页包含 DSH 上下文卡，点开后落到当前会话的上下文页', async () => {
    mountShell()
    await hostReady()
    const guide = await guideNode()

    fireEvent.click(within(guide).getByRole('button', { name: /^上下文/ }))
    await mustTab('view:context')
    expect((await screen.findByTestId('office-context-pane')).textContent)
      .toBe('C:\\sessions\\session-1.jsonl|false|sidebar')
    expect(usePaneTabsStore.getState().active).toBe('view:context')
    expect(pluginReported()).toEqual([])
  })

  it('文学空右栏使用同一官方开始页，自有插图入口进入官方更多菜单', async () => {
    render(
      <LocaleProvider>
        <ToastProvider>
          <WenxueShell active onPluginOpen={vi.fn()} />
        </ToastProvider>
      </LocaleProvider>,
    )
    await hostReady()
    const guide = await guideNode()
    expect(screen.getByText('开始')).toBeTruthy()
    expect(guide.getAttribute('data-dsh-guide-grid')).toBe('true')
    expect(guide.querySelector('[data-sidebar-right-guide-entry="files"]')).not.toBeNull()
    expect(within(guide).getByRole('button', { name: /^上下文/ })).toBeTruthy()

    fireEvent.click(within(guide).getByRole('button', { name: '更多' }))
    expect(await screen.findByRole('menuitem', { name: /^插图/ })).toBeTruthy()
    expect(pluginReported()).toEqual([])
  })

  it('插件自己开页签：tab 条跟随（Git 页、编辑器），聚焦与关闭也跟随', async () => {
    const { onPluginOpen } = mountShell()
    const host = await hostReady()
    const right = host.activation.sidebarRight

    await act(async () => {
      right.openTab('git', {})
    })
    await mustTab('view:git')
    expect(onPluginOpen).toHaveBeenCalled()
    expect(layerOf('view:git')?.hidden).toBe(false)

    await act(async () => {
      right.openResource('dsh-resource://file/session/abc/README.md')
    })
    const editorTab = await mustTab('file:README.md')
    expect(editorTab.hasAttribute('data-plugin')).toBe(true)
    expect(tabNames()).toEqual(['Git', '文件 README.md'])
    // 编辑器在前台：Git 层收起但不卸载
    expect(layerOf('view:git')?.hidden).toBe(true)
    expect(layerOf('file:README.md')?.hidden).toBe(false)

    // 插件聚焦回 Git 页：gaea 的 tab 条跟着切
    const gitRecord = right.tabsOf(CONTROLLER_SESSION_ID).find((record) => record.kind === 'git')
    if (gitRecord === undefined) throw new Error('Git 记录缺失')
    await act(async () => {
      right.focus(gitRecord.id)
    })
    await waitFor(() => expect(isSelected('view:git')).toBe(true))

    // 用户在 gaea 的 tab 条上关 Git 页：经控制器的关闭钩子，两边都没了
    fireEvent.click(within(tabOf('view:git') as HTMLElement).getByRole('button', { name: '关闭 Git' }))
    await waitFor(() => expect(tabOf('view:git')).toBeNull())
    expect(right.tabsOf(CONTROLLER_SESSION_ID).map((record) => record.kind)).toEqual(['editor'])
    // 关掉的是前台页签 → 前台落到剩下的那个
    expect(isSelected('file:README.md')).toBe(true)
    expect(pluginReported()).toEqual([])
  })

  it('在插件的文件树里点文件 → 文件页保留、新开编辑器页签，编辑器按地址去读文件', async () => {
    mountShell()
    const host = await hostReady()
    fireEvent.click(within(await guideNode()).getByRole('button', { name: /^文件/ }))
    const filesLayer = layerOf('view:files')
    await waitFor(() => expect(filesLayer?.querySelector('[data-dsh-native-tab-host]')).not.toBeNull())
    // 插件文件树里的那一行（上游默认「独立」模式：点文件 = 新开窗口，文件页自己留着）
    fireEvent.click(await within(filesLayer as HTMLElement).findByText('README.md'))
    await mustTab('file:README.md')
    expect(tabNames()).toEqual(['文件', '文件 README.md'])
    expect(layerOf('view:files')?.hidden).toBe(true)
    const editorLayer = layerOf('file:README.md')
    expect(editorLayer?.hidden).toBe(false)
    // 编辑器外壳：路径栏 +「文件树面板」开关，文件树默认收起（没有搜索框）
    expect(await within(editorLayer as HTMLElement).findByRole('button', { name: '文件树面板' })).toBeTruthy()
    expect(within(editorLayer as HTMLElement).queryByPlaceholderText(/按文件名搜索/)).toBeNull()
    // 宿主契约：资源 tab 的 contentId 就是地址——插件从这里读回路径（上游 fileParamsOf），
    // 再按会话工作根解析成绝对路径去读。contentId 发错时编辑器会退成「无路径的文件管理器」。
    const record = host.activation.sidebarRight.tabsOf(CONTROLLER_SESSION_ID).find((r) => r.kind === 'editor')
    expect(record?.contentId).toBe(`dsh-resource://file/session/${CONTROLLER_SESSION_ID}/README.md`)
    await waitFor(() => expect(stub.calls.some((call) =>
      call.method === 'fs.read' && (call.body as { path?: string } | undefined)?.path === `${CWD}\\README.md`)).toBe(true))
    expect(pluginReported()).toEqual([])
  })

  it('Office 文件由 FilePreview 内的上游 viewer 承接；不再请求 gaea 原生预览', async () => {
    mountShell()
    const host = await hostReady()
    usePaneTabsStore.getState().openView('files', '文件')
    await waitFor(() => expect(layerOf('view:files')?.hidden).toBe(false))
    usePaneTabsStore.getState().openFile('交付/报告.docx', '报告.docx')

    const docxTab = await mustTab('file:交付/报告.docx')
    expect(docxTab.hasAttribute('data-plugin')).toBe(false)
    expect(mocks.preview).not.toHaveBeenCalled()
    expect(await screen.findByText(/Office Preview 插件|正在载入 Office Preview/)).toBeTruthy()
    expect(document.querySelector<HTMLElement>('[data-workspace-plugin-stack]')?.hidden).toBe(true)
    expect(layerOf('view:files')).not.toBeNull()
    // 控制器里那条是 gaea 的预览类型，不是编辑器
    const kinds = host.activation.sidebarRight.tabsOf(CONTROLLER_SESSION_ID).map((record) => record.kind).sort()
    expect(kinds).toEqual(['files', 'gaea-preview'])
    expect(pluginReported()).toEqual([])
  })

  it('办公与文学共用一份插件：切板块换命名会话席位，两边的文件页互不关闭', async () => {
    const officeControllerId = sidebarSessionId('gaea', SESSION_ID)
    const wenxueControllerId = sidebarSessionId('wenxue', 'wenxue-demo')
    usePaneTabsStore.getState().openView('files', '文件')
    useWenxuePaneTabsStore.getState().openView('files', '文件')

    const view = render(<DualShell active="gaea" />)
    const host = await hostReady()
    await waitFor(() => {
      expect(host.activation.sidebarRight.mounted.getSnapshot()).toBe(officeControllerId)
      expect(host.activation.sidebarRight.tabsOf(officeControllerId).map((tab) => tab.kind)).toContain('files')
    })

    view.rerender(<DualShell active="wenxue" />)
    await waitFor(() => {
      expect(host.activation.sidebarRight.mounted.getSnapshot()).toBe(wenxueControllerId)
      expect(host.bridgeOf('wenxue')?.nativeTabOf('view:files')).toBeDefined()
    })
    const wenxueRoot = screen.getByTestId('wenxue-shell')
    await waitFor(() => {
      const layer = wenxueRoot.querySelector<HTMLElement>('[data-pane-layer="view:files"]')
      expect(layer).not.toBeNull()
      expect(layer?.hidden).toBe(false)
    })
    // 办公桥不广播，但原席位的记录与 paneTabs 页签都留着；切回即可恢复。
    expect(host.activation.sidebarRight.tabsOf(officeControllerId).map((tab) => tab.kind)).toContain('files')
    expect(usePaneTabsStore.getState().tabs.map((tab) => tab.id)).toContain('view:files')

    view.rerender(<DualShell active="gaea" />)
    await waitFor(() => {
      expect(host.activation.sidebarRight.mounted.getSnapshot()).toBe(officeControllerId)
      expect(host.bridgeOf('gaea')?.nativeTabOf('view:files')).toBeDefined()
    })
    expect(useWenxuePaneTabsStore.getState().tabs.map((tab) => tab.id)).toContain('view:files')
    expect(pluginReported()).toEqual([])
  })

  it('官方子代理 tab 使用 gaea run 树与实时行渲染', async () => {
    mountShell()
    const host = await hostReady()
    expect(host.activation.registry.get('subagentchat')?.kind).toBe('subagentchat')
    await act(async () => {
      host.activation.sidebarRight.openTab('subagent', {})
    })
    const tab = await mustTab('view:dsh-better-sidebar:subagent')
    expect(tab.hasAttribute('data-plugin')).toBe(true)
    const layer = layerOf('view:dsh-better-sidebar:subagent')
    expect(layer?.hidden).toBe(false)
    const scoped = within(layer as HTMLElement)
    expect((await scoped.findAllByText('核对章节')).length).toBeGreaterThan(0)
    expect((await scoped.findAllByText('正在核对')).length).toBeGreaterThan(0)
    const nested = await waitFor(() => {
      const node = layer?.querySelector<HTMLElement>('[data-graph-node="sa_2"]')
      if (node === null || node === undefined) throw new Error('嵌套子代理未出现')
      return node
    })
    expect(nested.dataset.depth).toBe('2')
    expect(scoped.queryByLabelText('团队任务板')).toBeNull()
    expect(host.bridgeOf('gaea')?.nativeTabOf('view:dsh-better-sidebar:subagent')?.kind).toBe('subagent')

    await act(async () => {
      host.activation.sidebarRight.openResource(subagentChatAddress('sa_2'))
    })
    await mustTab('sub:sa_2')
    expect(mocks.subagentTranscript).toHaveBeenCalledWith(
      'C:\\sessions\\session-1.jsonl',
      'sa_2',
    )
  })

  it('主会话实时行随子代理快照登记给宿主：任务树的根节点卡片显示主会话在做什么', async () => {
    // 宿主半按官方 SidebarChildLiveView 回根的实时行（根的行不带 running）。
    stub = createHostApiStub({
      sessionId: CONTROLLER_SESSION_ID,
      cwd: CWD,
      subagentsLive: {
        [CONTROLLER_SESSION_ID]: {
          text: '正在整理交付目录',
          summary: { counts: [], running: 'tools', runningDetail: 'ls: 交付' },
        },
        sa_1: { running: true, text: '正在核对', lastEventTime: 1_700_000_000_000 },
      },
    })
    vi.stubGlobal('fetch', stub.fetch)
    mountShell({
      running: true,
      rootLive: { lastText: '正在整理交付目录', lastTool: 'ls', lastToolArgs: '{"path":"交付"}', toolRunning: true },
    })
    const host = await hostReady()
    // 接线：实时行随子代理快照（带主会话运行态）登记给宿主半；活动词由宿主半从参数提。
    await waitFor(() => {
      const sent = mocks.setSessionSubagents.mock.calls
        .map(([, payload]) => JSON.parse(payload) as { members: { id: string }[]; root?: Record<string, unknown> })
        .find((payload) => payload.root !== undefined)
      expect(sent?.root).toEqual({
        status: 'running', lastText: '正在整理交付目录', lastTool: 'ls', lastToolArgs: '{"path":"交付"}', toolRunning: true,
      })
      expect(sent?.members.map((member) => member.id)).toEqual(['sa_1', 'sa_2'])
    })

    await act(async () => {
      host.activation.sidebarRight.openTab('subagent', {})
    })
    const layer = layerOf('view:dsh-better-sidebar:subagent') as HTMLElement
    expect(await within(layer).findByText('正在整理交付目录')).toBeTruthy()
    expect(pluginReported()).toEqual([])
  })

  it('后台打开任务页（上游自动打开的闸内分支）：页签进条、前台不动，点上去才切过去', async () => {
    mountShell()
    const host = await hostReady()
    // 读者正在看编辑器里的文件。
    await act(async () => {
      host.activation.sidebarRight.openResource('dsh-resource://file/session/abc/README.md')
    })
    await mustTab('file:README.md')
    expect(host.activation.sidebarRight.isExpanded()).toBe(true)
    expect(host.activation.sidebarRight.active()?.kind).toBe('editor')

    // 上游 activateTasksPage 的闸内分支：经插件自己的服务，带 reveal: false。
    const better = host.activation.ctx.get('betterSidebar') as { openTab(input: Record<string, unknown>): void } | undefined
    await act(async () => {
      better?.openTab({ type: 'subagent', title: '任务', reveal: false })
    })
    const tasksTab = await mustTab('view:dsh-better-sidebar:subagent')
    expect(usePaneTabsStore.getState().active).toBe('file:README.md')
    expect(isSelected('file:README.md')).toBe(true)
    expect(host.bridgeOf('gaea')?.nativeTabOf('view:dsh-better-sidebar:subagent')?.visible).toBe(false)
    expect(layerOf('view:dsh-better-sidebar:subagent')?.hidden).toBe(true)
    expect(layerOf('file:README.md')?.hidden).toBe(false)

    // 读者跟着未读点点过去：任务页成为前台。
    await act(async () => {
      fireEvent.click(within(tasksTab).getByRole('tab'))
    })
    await waitFor(() => expect(isSelected('view:dsh-better-sidebar:subagent')).toBe(true))
    expect(host.bridgeOf('gaea')?.nativeTabOf('view:dsh-better-sidebar:subagent')?.visible).toBe(true)
    expect(pluginReported()).toEqual([])
  })

  it('树中定位经命名会话投递到官方 agent-opens', async () => {
    mountShell()
    await hostReady()
    mocks.pushOpen.mockClear()
    await act(async () => {
      await pushSidebarOpen('gaea', SESSION_ID, 'locate', '交付\\报告.docx')
    })
    expect(mocks.pushOpen).toHaveBeenCalledWith(
      CONTROLLER_SESSION_ID,
      'locate',
      '交付\\报告.docx',
      '',
    )
  })

  it('树中定位（用户手势）：不经被偏好挡住的 agent-opens 推送，直接开出以该目录为根的文件窗口', async () => {
    mountShell()
    const host = await hostReady()
    mocks.pushOpen.mockClear()
    await act(async () => {
      await openSidebarFolder('gaea', SESSION_ID, '交付')
    })
    const tab = await mustTab('file:交付')
    expect(tab.hasAttribute('data-plugin')).toBe(true)
    expect(host.activation.sidebarRight.tabsOf(CONTROLLER_SESSION_ID).some((record) => record.kind === 'editor')).toBe(true)
    // 缺省设置下推送会被插件的 agentOpenTools 偏好丢掉，所以这里一次都没推。
    expect(mocks.pushOpen).not.toHaveBeenCalled()
    expect(pluginReported()).toEqual([])
  })

  it('官方任务页的刷新按钮：经宿主回到本板块的子代理台账重拉', async () => {
    const onRefreshSubagents = vi.fn()
    mountShell({ onRefreshSubagents })
    const host = await hostReady()
    await act(async () => {
      await host.activation.sessions.refreshSubagents(CONTROLLER_SESSION_ID)
    })
    expect(onRefreshSubagents).toHaveBeenCalledTimes(1)
  })

  it('切换会话会注销旧控制器根，避免旧工作区继续可访问', async () => {
    mountShell()
    const host = await hostReady()
    mocks.removeSession.mockClear()
    await act(async () => {
      host.setSession('gaea', 'session-next', {
        cwd: 'C:\\workspace\\next',
        sessionPath: 'C:\\sessions\\session-next.jsonl',
        title: '下一个会话',
      })
    })
    expect(mocks.removeSession).toHaveBeenCalledWith(CONTROLLER_SESSION_ID)
  })

  it('官方侧聊 tab 能打开并读取线程历史尾', async () => {
    mountShell()
    const host = await hostReady()
    await act(async () => {
      host.activation.sidebarRight.openTab('sidechat', { params: { title: '侧聊' } })
    })
    const tab = await mustTab('view:dsh-better-sidebar:sidechat')
    expect(tab.hasAttribute('data-plugin')).toBe(true)
    const layer = layerOf('view:dsh-better-sidebar:sidechat')
    expect(layer?.hidden).toBe(false)
    await act(async () => {
      fireEvent.click(within(layer as HTMLElement).getByRole('button', { name: '新建对话' }))
    })
    expect(stub.calls.some((entry) => entry.method === 'sidechat.start')).toBe(true)
    expect(await screen.findByText('侧聊历史尾')).toBeTruthy()
    expect(await screen.findByText('历史回答')).toBeTruthy()
  })
})
