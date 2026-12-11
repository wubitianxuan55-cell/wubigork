import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import ProgrammingPage, {
  DSH_INSTALL_COMMAND,
  DSH_LOCAL_URL,
  DSH_NODE_VERSION,
  DSH_REPO_URL,
  DSH_VERSION,
  DSH_WUBI_VERSION,
  PROGRAMMING_OFFICIAL_PLUGINS,
  REA_REPO_URL,
  REA_TOOL_COUNT,
  REA_VERSION,
} from './ProgrammingPage'
import type {
  ProgrammingWebPreflight,
  ProgrammingWebStatus,
} from '../gaea/lib/types'

const mocks = vi.hoisted(() => ({
  status: vi.fn(),
  preflight: vi.fn(),
  start: vi.fn(),
  openSession: vi.fn(),
  stop: vi.fn(),
  logs: vi.fn(),
  openExternal: vi.fn(),
}))

vi.mock('../gaea/lib/bridge', () => ({
  app: {
    GetProgrammingWebStatus: mocks.status,
    GetProgrammingWebPreflight: mocks.preflight,
    StartProgrammingWeb: mocks.start,
    OpenProgrammingWebExternal: mocks.openSession,
    StopProgrammingWeb: mocks.stop,
    ProgrammingWebLogTail: mocks.logs,
  },
}))

vi.mock('../gaea/lib/bridge/proxy', () => ({
  openExternal: mocks.openExternal,
}))

const running: ProgrammingWebStatus = {
  running: true,
  owned: true,
  starting: false,
  pid: 4242,
  url: `${DSH_LOCAL_URL}/?token=test-token`,
  root: String.raw`C:\AI\dsh`,
  home: String.raw`C:\AI\dsh\home`,
  version: DSH_VERSION,
  plugin_version: DSH_WUBI_VERSION,
  log: String.raw`C:\AI\dsh\home\dsh-web.log`,
  uptime_s: 12,
}

const idle: ProgrammingWebStatus = {
  ...running,
  running: false,
  owned: false,
  pid: 0,
  url: `${DSH_LOCAL_URL}/`,
  uptime_s: 0,
}

const ready: ProgrammingWebPreflight = {
  node_found: true,
  node_path: String.raw`C:\AI\dsh\runtime\node-v24.24.0-win-x64\node.exe`,
  node_version: `v${DSH_NODE_VERSION}`,
  node_version_ok: true,
  node_engine: '^24.22.3 || >=26.13.1',
  node_recommended: DSH_NODE_VERSION,
  install_ready: true,
  profile_ready: true,
  plugin_ready: true,
  plugin_version: DSH_WUBI_VERSION,
  plugin_expected: DSH_WUBI_VERSION,
  plugin_version_ok: true,
  plugin_stack_ok: true,
  plugins: PROGRAMMING_OFFICIAL_PLUGINS.map((plugin) => ({
    name: plugin.name,
    label: plugin.label,
    version: plugin.version,
    expected: plugin.version,
    ok: true,
    exempt: plugin.exempt,
  })),
  rea_ready: true,
  isolated: true,
  version_ok: true,
  port_free: true,
  all_ready: true,
  root: String.raw`C:\AI\dsh`,
  home: String.raw`C:\AI\dsh\home`,
  agents_home: String.raw`C:\AI\dsh\home\agents`,
  base: String.raw`C:\AI\dsh\node_modules\@deepseek-ai`,
  version: DSH_VERSION,
  expected: DSH_VERSION,
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.stop.mockResolvedValue(undefined)
  mocks.openSession.mockResolvedValue(running.url)
  mocks.logs.mockResolvedValue({ exists: false, path: '', lines: [], error: '' })
})

describe('ProgrammingPage', () => {
  it('运行中时直接内嵌 DSH Web，并保留“编程”H1', async () => {
    mocks.status.mockResolvedValue(running)
    mocks.preflight.mockResolvedValue(ready)

    render(<ProgrammingPage />)

    expect(screen.getByRole('heading', { level: 1, name: '编程' })).toBeTruthy()
    const frame = await screen.findByTitle('DeepSeek Harness Web') as HTMLIFrameElement
    expect(frame.src).toBe(running.url)
    expect(screen.getByText(`运行中 · ${DSH_VERSION}`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /外部浏览器打开/ }))
    await waitFor(() => expect(mocks.openSession).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(mocks.openExternal).toHaveBeenCalledWith(running.url))
  })

  it('空闲时自动启动隔离 DSH Web，再切换为内嵌页面', async () => {
    mocks.status
      .mockResolvedValueOnce(idle)
      .mockResolvedValueOnce(idle)
      .mockResolvedValue(running)
    mocks.preflight.mockResolvedValue(ready)
    mocks.start.mockResolvedValue(undefined)

    render(<ProgrammingPage />)

    const frame = await screen.findByTitle('DeepSeek Harness Web') as HTMLIFrameElement
    expect(mocks.start).toHaveBeenCalledTimes(1)
    expect(frame.src).toBe(running.url)
  })

  it('环境不匹配时展示原因，并保留官方安装入口', async () => {
    mocks.status.mockResolvedValue(idle)
    mocks.preflight.mockResolvedValue({
      ...ready,
      version_ok: false,
      version: '0.2.1-rc.5',
    })

    render(<ProgrammingPage />)

    expect(await screen.findByText(/适配目标为 0\.2\.3-alpha\.4/)).toBeTruthy()
    expect(screen.getByText(`官方 alpha ${DSH_VERSION}`)).toBeTruthy()
    expect(screen.getByText(`Node v${DSH_NODE_VERSION} · 隔离运行时`)).toBeTruthy()
    expect(screen.getByText(`dsh-wubi ${DSH_WUBI_VERSION} · 已适配`)).toBeTruthy()
    expect(screen.getByText('官方插件栈')).toBeTruthy()
    for (const plugin of PROGRAMMING_OFFICIAL_PLUGINS) {
      expect(screen.getByText(plugin.label)).toBeTruthy()
      expect(screen.getByText(plugin.name)).toBeTruthy()
    }
    expect(screen.getByText('alpha.4 精确豁免')).toBeTruthy()
    expect(screen.getByRole('button', { name: /外部浏览器打开/ })).toBeTruthy()
    const install = screen.getByRole('link', { name: /打开 .* 官方发布说明/ })
    expect(install.getAttribute('href')).toBe(DSH_REPO_URL)
    fireEvent.click(install)
    expect(mocks.openExternal).toHaveBeenCalledWith(DSH_REPO_URL)
    expect(screen.getByText(DSH_INSTALL_COMMAND)).toBeTruthy()
    const rea = screen.getByRole('link', { name: /REA 逆向工程工具/ })
    expect(rea.getAttribute('href')).toBe(REA_REPO_URL)
    expect(screen.getByText(new RegExp(`REA MCP ${REA_VERSION.replace(/\./g, '\\.')} · ${REA_TOOL_COUNT} tools`))).toBeTruthy()
    expect(screen.getByText(String.raw`C:\AI\dsh\home\agents`)).toBeTruthy()
  })

  it('展示可直接执行的隔离安装命令与复制按钮', async () => {
    mocks.status.mockResolvedValue(idle)
    mocks.preflight.mockResolvedValue({ ...ready, version_ok: false })

    render(<ProgrammingPage />)
    expect(await screen.findByLabelText('复制安装命令')).toBeTruthy()
    expect(screen.getByText(DSH_INSTALL_COMMAND)).toBeTruthy()
  })
})
