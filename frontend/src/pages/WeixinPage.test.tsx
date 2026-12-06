// WeixinPage.test.tsx — 微信助手「通讯枢纽」工作台测试。
// 桥接经 vi.mock('../gaea/lib/bridge') 注入确定性数据（app.* 方法逐个 mock），
// 覆盖：①多助手通道轨道渲染（状态字/状态点/头像回退/详情人格 Tag）②启停翻转
// 调用 Save 且 enabled 正确（携带完整对象）③gaea 核心助手禁删禁停（亦无编辑）
// ④删除 Popconfirm → WhisperAssistantDelete ⑤新增微信助手表单 → 本地暂存 →
// 扫码流确认后 Save ⑥离线提醒视图（列表渲染 + 全局开关 + 删除）⑦使用指南
// ⑧会话过期警示 ⑨人格选择器分组/详情/立绘 ⑩编辑助手（预填 + 改名换人格 →
// Save 合并 viewOf 携带新名字/人格与原 token）⑪-⑭ 深链聚焦（v4.51：角色库
// 「创建微信助手」→ 跳微信助手自动选中 + 未绑定直进扫码 + 降级分支）。

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

// 屏蔽 bridge seam（vi.hoisted 避免 mock 提升导致的初始化顺序问题）
const mocks = vi.hoisted(() => ({
  WhisperWeixinStatus: vi.fn(),
  WhisperAssistantList: vi.fn(),
  WhisperAssistantSave: vi.fn(),
  WhisperAssistantDelete: vi.fn(),
  WhisperWeixinGetQR: vi.fn(),
  WhisperWeixinQRStatus: vi.fn(),
  WhisperWeixinQRStatusWithCode: vi.fn(),
  WeixinReminderList: vi.fn(),
  WeixinReminderConfig: vi.fn(),
  WeixinReminderAdd: vi.fn(),
  WeixinReminderDelete: vi.fn(),
  WeixinReminderSetConfig: vi.fn(),
  CharacterList: vi.fn(),
}))
vi.mock('../gaea/lib/bridge', () => ({ app: mocks }))

import WeixinPage from './WeixinPage'
import { WX_FOCUS_KEY } from './wxFocus'
import { notifyBoardActive, resetBoardActive } from '../lib/boardActive'

// 负载 flake 治理（重组件用例通用先例）：RTL 默认 1s 超时在全量套件
// 高负载下不够，显式放宽到 5s（仍有上界，不会掩盖真回归）。
const LOAD = { timeout: 5000 }

// 三个助手覆盖三种通道状态：gaea 运行中（核心）/ 小雨 未绑定 / 阿修 已停止
const STATUS_ROWS = [
  { id: 'gaea', name: 'gaea', personalityId: 'gaea', enabled: true, hasToken: true, wxRunning: true },
  { id: 'wx_muse', name: '小雨', personalityId: 'muse', enabled: true, hasToken: false, wxRunning: false },
  { id: 'wx_fix', name: '阿修', personalityId: 'fixer', enabled: false, hasToken: true, wxRunning: false },
]
const LIST_ROWS = [
  { id: 'gaea', name: 'gaea', personalityId: 'gaea', enabled: true, wxToken: 'tok-gaea', wxBotId: 'bot-gaea', wxUserId: 'uid-gaea' },
  { id: 'wx_muse', name: '小雨', personalityId: 'muse', enabled: true, portraitUrl: 'http://example.com/xiaoyu.png' },
  { id: 'wx_fix', name: '阿修', personalityId: 'fixer', enabled: false, wxToken: 'tok-fix', wxBotId: 'bot-fix', wxUserId: 'uid-fix' },
]
const REMINDER_ROWS = [
  { id: 'r1', text: '交周报', fireAt: '2026-09-03T09:00:00+08:00', status: 'pending', source: 'weixin', failCount: 0 },
]

/** 冲刷微任务链（挂载/操作链路的 promise 续延）。 */
async function flushAsync() {
  await act(async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve()
  })
}

/** 挂载页面并等首屏两路数据落定。 */
async function renderPage() {
  const view = render(<WeixinPage />)
  await flushAsync()
  return view
}

/** 点击左轨道通道项选中该助手（主区切到通道详情）。 */
async function selectChannel(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `通道 ${name}` }, LOAD))
  await flushAsync()
}

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  mocks.WhisperWeixinStatus.mockResolvedValue(STATUS_ROWS)
  mocks.WhisperAssistantList.mockResolvedValue(LIST_ROWS)
  mocks.WhisperAssistantSave.mockResolvedValue(undefined)
  mocks.WhisperAssistantDelete.mockResolvedValue(undefined)
  mocks.WhisperWeixinGetQR.mockResolvedValue({ qrcode: 'qr-token', imageUrl: 'data:image/png;base64,AAAA' })
  mocks.WhisperWeixinQRStatus.mockResolvedValue({ status: 'wait_scan' })
  mocks.WhisperWeixinQRStatusWithCode.mockResolvedValue({ status: 'wait_scan' })
  mocks.WeixinReminderList.mockResolvedValue([])
  mocks.WeixinReminderConfig.mockResolvedValue({ remindersEnabled: true })
  mocks.WeixinReminderAdd.mockResolvedValue({ id: 'r1', fireAt: '', status: 'pending' })
  mocks.WeixinReminderDelete.mockResolvedValue(undefined)
  mocks.WeixinReminderSetConfig.mockResolvedValue(undefined)
  mocks.CharacterList.mockResolvedValue({
    items: [
      {
        id: 'gaea', name: '盖亚', kind: 'builtin', gender: 'female', age: '28',
        tags: ['秘书', '工作'], portraitUrl: 'http://example.com/gaea.png',
        roleType: 'supporting', personality: '沉稳可靠，温和坦诚，结论先行',
        background: '轻语内置工作人格，专注桌面协作与任务执行。',
        voiceGuide: '专业严谨的办公秘书口吻', chatEnabled: true,
      },
      {
        id: 'muse', name: '缪斯', kind: 'builtin', gender: 'female',
        tags: ['创作'], portraitUrl: 'http://example.com/muse.png',
        personality: '灵感充沛的写作伙伴，善比喻',
        background: '轻语内置创作人格，擅长把模糊想法变成清晰文本。',
        voiceGuide: '灵感充沛，善用比喻', chatEnabled: true,
      },
      {
        id: 'fixer', name: '修哥', kind: 'builtin', gender: 'male',
        tags: ['执行'], portraitUrl: 'http://example.com/fixer.png',
        personality: '干脆利落，直给结论',
        background: '轻语内置执行人格，偏好短链路解决问题。',
        voiceGuide: '干脆利落的执行者', chatEnabled: true,
      },
      {
        id: 'c_lin', name: '林晚', kind: 'custom', gender: 'female', tags: ['女主角', '清冷'],
        portraitUrl: 'http://example.com/lin.png',
        galleryImages: ['http://example.com/lin-2.png'],
        personality: '清冷聪慧，外冷内热',
        background: '前朝遗孤，隐姓埋名于市井', chatEnabled: true,
      },
    ],
    total: 4,
  })
})

describe('微信助手工作台 · 通道轨道与详情', () => {
  it('⓪ 两路数据全失败：显示载入失败提示而非「暂无助手」假空态（v4.351）', async () => {
    mocks.WhisperWeixinStatus.mockRejectedValue(new Error('backend down'))
    mocks.WhisperAssistantList.mockRejectedValue(new Error('backend down'))
    const { container } = await renderPage()
    expect(await screen.findByText('助手列表载入失败，稍后自动重试', undefined, LOAD)).toBeTruthy()
    expect(screen.queryByText('暂无微信助手')).toBeNull()
    // 单路失败仍走兜底视图（另一路照常），不误报
    mocks.WhisperWeixinStatus.mockResolvedValue(STATUS_ROWS)
    mocks.WhisperAssistantList.mockRejectedValue(new Error('still down'))
    await waitFor(() => expect(container.querySelector('.wx-rail-ch')).toBeTruthy(), LOAD)
    expect(screen.queryByText('助手列表载入失败，稍后自动重试')).toBeNull()
  })

  it('① 轨道渲染多助手：名字/状态字/状态点/角色库头像，详情显示人格 Tag', async () => {
    const { container } = await renderPage()
    // 通道轨道 3 条助手项（新增/提醒/指南按钮除外）
    const channelItems = container.querySelectorAll('.wx-rail .wx-rail-ch')
    expect(channelItems.length).toBe(3)
    // 轨道状态字与顺序：运行中（gaea）/ 未绑定（小雨）/ 已停止（阿修）
    const statuses = Array.from(container.querySelectorAll('.wx-rail .wx-rail-status')).map((el) => el.textContent)
    expect(statuses).toEqual(['运行中', '未绑定', '已停止'])
    // 状态点三态 class
    expect(container.querySelector('.wx-dot.is-running')).toBeTruthy()
    expect(container.querySelector('.wx-dot.is-unbound')).toBeTruthy()
    expect(container.querySelector('.wx-dot.is-stopped')).toBeTruthy()
    // 角色库剧照优先：助手行里的旧 portraitUrl 不得覆盖角色库当前剧照
    const xiaoyuAvatar = channelItems[1]?.querySelector('.wx-avatar img') as HTMLImageElement
    expect(xiaoyuAvatar?.getAttribute('src')).toBe('http://example.com/muse.png')
    const gaeaAvatar = channelItems[0]?.querySelector('.wx-avatar img') as HTMLImageElement
    expect(gaeaAvatar?.getAttribute('src')).toBe('http://example.com/gaea.png')
    // 默认选中首条通道 gaea → 详情显示人格 Tag
    expect(await screen.findByText('人格 gaea', undefined, LOAD)).toBeTruthy()
    // 每个通道都带可读人格；详情档案展示预设口吻与来源
    const railPersonas = Array.from(container.querySelectorAll('.wx-rail-ch .wx-rail-persona')).map((el) => el.textContent)
    expect(railPersonas).toEqual([
      '盖亚 · 角色库 · 内置',
      '缪斯 · 角色库 · 内置',
      '修哥 · 角色库 · 内置',
    ])
    const dossier = container.querySelector('.wx-persona-dossier') as HTMLElement
    expect(within(dossier).getByText('盖亚')).toBeTruthy()
    expect(within(dossier).getByText('沉稳可靠，温和坦诚，结论先行')).toBeTruthy()
    // 通讯航路：运行助手应点亮三段链路，底部入口可直达提醒工作流
    expect(container.querySelector('.wx-signal-map.is-running')).toBeTruthy()
    expect(container.querySelectorAll('.wx-signal-node').length).toBe(3)
    // 切到小雨 → 人格 muse
    await selectChannel('小雨')
    expect(screen.getByText('人格 muse')).toBeTruthy()
    expect(within(container.querySelector('.wx-persona-dossier') as HTMLElement).getByText('缪斯')).toBeTruthy()
    expect(container.querySelector('.wx-signal-map.is-unbound')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /让微信助手到点提醒你/ }))
    expect(await screen.findByText('离线代办提醒', undefined, LOAD)).toBeTruthy()
  })

  it('人物剧照：角色库 portraitUrl 同时进入轨道头像与档案主剧照', async () => {
    mocks.WhisperWeixinStatus.mockResolvedValue([
      { id: 'wx_lin', name: '林晚助理', personalityId: 'c_lin', enabled: true, hasToken: true, wxRunning: true },
    ])
    mocks.WhisperAssistantList.mockResolvedValue([
      {
        id: 'wx_lin', name: '林晚助理', personalityId: 'c_lin', enabled: true,
        wxToken: 'tok-lin', portraitUrl: 'http://example.com/lin.png',
      },
    ])
    const { container } = await renderPage()
    const still = await screen.findByAltText('林晚 人物剧照', undefined, LOAD) as HTMLImageElement
    expect(still.getAttribute('src')).toBe('http://example.com/lin.png')
    const railPortrait = container.querySelector('.wx-rail-ch .wx-avatar img') as HTMLImageElement
    expect(railPortrait.getAttribute('src')).toBe('http://example.com/lin.png')
    expect((await screen.findByAltText('林晚 人物剧照 2', undefined, LOAD) as HTMLImageElement).getAttribute('src'))
      .toBe('http://example.com/lin-2.png')
    expect(screen.getByText('清冷聪慧，外冷内热')).toBeTruthy()
    expect(screen.getByText('前朝遗孤，隐姓埋名于市井')).toBeTruthy()
  })

  it('② 启停翻转：选中阿修后拨开关，WhisperAssistantSave 携带完整对象与翻转后的 enabled，并立即刷新两路数据', async () => {
    await renderPage()
    await selectChannel('阿修')
    const statusCalls = mocks.WhisperWeixinStatus.mock.calls.length
    const listCalls = mocks.WhisperAssistantList.mock.calls.length

    // 阿修 enabled=false → 点击开关翻转为 true
    fireEvent.click(screen.getByRole('switch', { name: '启停 阿修' }))

    await waitFor(() => {
      expect(mocks.WhisperAssistantSave).toHaveBeenCalledWith(expect.objectContaining({
        id: 'wx_fix', name: '阿修', personalityId: 'fixer',
        wxToken: 'tok-fix', wxBotId: 'bot-fix', wxUserId: 'uid-fix',
        enabled: true,
      }))
    }, LOAD)
    // 保存成功后立即重拉 Status + List
    await waitFor(() => expect(mocks.WhisperWeixinStatus.mock.calls.length).toBeGreaterThan(statusCalls), LOAD)
    await waitFor(() => expect(mocks.WhisperAssistantList.mock.calls.length).toBeGreaterThan(listCalls), LOAD)
  })

  it('③ gaea 核心助手：Switch 禁用、无删除入口；其他助手不受限', async () => {
    await renderPage()
    expect(await screen.findByRole('switch', { name: '启停 gaea' }, LOAD)).toBeTruthy()
    expect((screen.getByRole('switch', { name: '启停 gaea' }) as HTMLButtonElement).disabled).toBe(true)
    // 核心助手详情无删除入口、无编辑入口（核心锚点禁删禁停禁改）
    expect(screen.queryByRole('button', { name: '删除 gaea' })).toBeNull()
    expect(screen.queryByRole('button', { name: '编辑 gaea' })).toBeNull()
    // 阿修（非核心）：可启停、有删除入口
    await selectChannel('阿修')
    expect((screen.getByRole('switch', { name: '启停 阿修' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByRole('button', { name: '删除 阿修' })).toBeTruthy()
    // 小雨（非核心未绑定）同样有删除入口
    await selectChannel('小雨')
    expect(screen.getByRole('button', { name: '删除 小雨' })).toBeTruthy()
  })

  it('④ 删除：选中小雨 → Popconfirm 确认后调用 WhisperAssistantDelete 并刷新', async () => {
    await renderPage()
    await selectChannel('小雨')
    const statusCalls = mocks.WhisperWeixinStatus.mock.calls.length
    fireEvent.click(await screen.findByRole('button', { name: '删除 小雨' }, LOAD))
    // Popconfirm 确认按钮「删除」（antd 两字按钮自动插空格，用正则匹配）
    fireEvent.click(await screen.findByRole('button', { name: /^删\s*除$/ }, LOAD))
    await waitFor(() => expect(mocks.WhisperAssistantDelete).toHaveBeenCalledWith('wx_muse'), LOAD)
    await waitFor(() => expect(mocks.WhisperWeixinStatus.mock.calls.length).toBeGreaterThan(statusCalls), LOAD)
  })

  it('⑤ 新增微信助手：表单确定 → 本地暂存进入扫码流，确认后 Save 落库', async () => {
    // 先 wait_scan 验「扫码」步，再切 confirmed 验「完成」步与保存
    mocks.WhisperWeixinQRStatus.mockResolvedValue({ status: 'wait_scan' })
    await renderPage()
    fireEvent.click(await screen.findByRole('button', { name: '新增微信助手' }, LOAD))
    // 人格选择器加载：默认选中 gaea 预设（盖亚）
    await waitFor(() => {
      expect(document.querySelector('.wx-pk-item.is-active')?.textContent).toContain('盖亚')
    }, LOAD)
    fireEvent.change(screen.getByPlaceholderText('助手名字（必填）'), { target: { value: '小北' } })
    fireEvent.click(screen.getByRole('button', { name: '下一步：扫码绑定' }))

    // 进入扫码流：二维码拉取 + 动态标题指向新助手 + 三步指示在「扫码」
    await screen.findByText('扫码绑定 · 小北', undefined, LOAD)
    expect(mocks.WhisperWeixinGetQR).toHaveBeenCalled()
    await waitFor(() => expect(mocks.WhisperWeixinQRStatus).toHaveBeenCalledWith('qr-token'), LOAD)
    expect(document.querySelector('.wx-qr-step.is-current')?.textContent).toContain('扫码')

    // 扫码确认 → 步进到「完成」→ Save 携带暂存对象 + 新 token/botId/userId
    mocks.WhisperWeixinQRStatus.mockResolvedValue({ status: 'confirmed', botToken: 'tok-n', botId: 'bot-n', userId: 'uid-n' })
    fireEvent.click(await screen.findByRole('button', { name: '保存绑定并启动通道' }, LOAD))
    expect(document.querySelector('.wx-qr-step.is-current')?.textContent).toContain('完成')
    await waitFor(() => {
      expect(mocks.WhisperAssistantSave).toHaveBeenCalledWith(expect.objectContaining({
        id: expect.stringMatching(/^wx_/),
        name: '小北', personalityId: 'gaea', enabled: true,
        wxToken: 'tok-n', wxBotId: 'bot-n', wxUserId: 'uid-n',
      }))
    }, LOAD)
  })

  it('配对码相位：提示写明输入后自动校验，不渲染没接线的「重新校验」按钮；输入后改走带码轮询', async () => {
    // 审计 FE6-11：这个按钮原本没有 onClick；配对码由 2s 轮询自动带上，不需要手动触发。
    mocks.WhisperWeixinQRStatus.mockResolvedValue({ status: 'need_verifycode' })
    await renderPage()
    fireEvent.click(await screen.findByRole('button', { name: '新增微信助手' }, LOAD))
    await waitFor(() => {
      expect(document.querySelector('.wx-pk-item.is-active')?.textContent).toContain('盖亚')
    }, LOAD)
    fireEvent.change(screen.getByPlaceholderText('助手名字（必填）'), { target: { value: '小北' } })
    fireEvent.click(screen.getByRole('button', { name: '下一步：扫码绑定' }))

    await screen.findByText('需要手机配对码', undefined, LOAD)
    expect(screen.getByText(/输入后自动校验/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '重新校验' })).toBeNull()

    // 输入配对码 → 轮询改走带码接口（输入即校验）
    mocks.WhisperWeixinQRStatusWithCode.mockResolvedValue({ status: 'need_verifycode' })
    fireEvent.change(screen.getByPlaceholderText('配对码'), { target: { value: '123456' } })
    await waitFor(() => expect(mocks.WhisperWeixinQRStatusWithCode).toHaveBeenCalledWith('qr-token', '123456'), LOAD)
  })

  it('⑨ 人格选择器：直接消费角色库分组与剧照 + 立绘随 Save 带出', async () => {
    mocks.WhisperWeixinQRStatus.mockResolvedValue({ status: 'confirmed', botToken: 'tok-n', botId: 'bot-n', userId: 'uid-n' })
    await renderPage()
    fireEvent.click(await screen.findByRole('button', { name: '新增微信助手' }, LOAD))
    // 分组列表：角色库内置（盖亚/缪斯）+ 自建（林晚）；文案断言收在 listbox 内
    //（footer 说明句含同词，全屏 getByText 会多匹配）
    const listbox = await screen.findByRole('listbox', { name: '人格选择' }, LOAD)
    expect(listbox.querySelectorAll('.wx-pk-group').length).toBe(2)
    expect(listbox.querySelector('.wx-pk-group')?.textContent).toBe('角色库 · 内置人格')
    expect(within(listbox).getByRole('option', { name: '选择人格 盖亚' })).toBeTruthy()
    expect(within(listbox).getByRole('option', { name: '选择人格 缪斯' })).toBeTruthy()
    expect(within(listbox).getByRole('option', { name: '选择人格 林晚' })).toBeTruthy()

    // 选中林晚 → 详情面板显示人格/背景 + 立绘
    fireEvent.click(screen.getByRole('option', { name: '选择人格 林晚' }))
    const detail = document.querySelector('.wx-pk-detail') as HTMLElement
    expect(detail.textContent).toContain('清冷聪慧')
    expect(detail.textContent).toContain('前朝遗孤')
    expect(detail.querySelector('img')?.getAttribute('src')).toBe('http://example.com/lin.png')

    // 确认 → Save 携带角色库 id 与立绘 URL
    fireEvent.change(screen.getByPlaceholderText('助手名字（必填）'), { target: { value: '晚晚' } })
    fireEvent.click(screen.getByRole('button', { name: '下一步：扫码绑定' }))
    fireEvent.click(await screen.findByRole('button', { name: '保存绑定并启动通道' }, LOAD))
    await waitFor(() => {
      expect(mocks.WhisperAssistantSave).toHaveBeenCalledWith(expect.objectContaining({
        personalityId: 'c_lin', portraitUrl: 'http://example.com/lin.png',
      }))
    }, LOAD)
  })

  it('⑩ 编辑助手：详情头部「编辑」→ 弹窗预填名字与现人格，改名换人格后 Save 合并原绑定字段', async () => {
    await renderPage()
    await selectChannel('阿修')
    // 详情头部操作区有「编辑 阿修」按钮 → 打开编辑弹窗
    fireEvent.click(await screen.findByRole('button', { name: '编辑 阿修' }, LOAD))
    expect(await screen.findByText('编辑助手 · 阿修', undefined, LOAD)).toBeTruthy()
    // 名字预填现名；人格选择器激活行为当前人格（fixer → 修哥）
    expect(screen.getByDisplayValue('阿修')).toBeTruthy()
    await waitFor(() => {
      expect(document.querySelector('.wx-pk-item.is-active')?.textContent).toContain('修哥')
    }, LOAD)

    // 改名 + 换人格（缪斯）→ 保存修改
    fireEvent.change(screen.getByDisplayValue('阿修'), { target: { value: '阿修2号' } })
    fireEvent.click(screen.getByRole('option', { name: '选择人格 缪斯' }))
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }))

    // Save 以 viewOf 为底：原 id/token 绑定字段原样保留，叠加新名字与新人格
    const statusCalls = mocks.WhisperWeixinStatus.mock.calls.length
    const listCalls = mocks.WhisperAssistantList.mock.calls.length
    await waitFor(() => {
      expect(mocks.WhisperAssistantSave).toHaveBeenCalledWith(expect.objectContaining({
        id: 'wx_fix', name: '阿修2号', personalityId: 'muse', wxToken: 'tok-fix',
      }))
    }, LOAD)
    // 保存成功后立即重拉 Status + List（弹窗 DOM 因 rc-dialog 离场动画在 jsdom
    // 不结束而冻结，故关闭态不按文本断言，沿用 ② 的刷新口径）
    await waitFor(() => expect(mocks.WhisperWeixinStatus.mock.calls.length).toBeGreaterThan(statusCalls), LOAD)
    await waitFor(() => expect(mocks.WhisperAssistantList.mock.calls.length).toBeGreaterThan(listCalls), LOAD)
  })
})

describe('微信助手工作台 · 提醒与指南', () => {
  it('⑥ 离线提醒视图：列表渲染（状态/来源/时间）+ 全局开关翻转 + 删除', async () => {
    mocks.WeixinReminderList.mockResolvedValue(REMINDER_ROWS)
    const { container } = await renderPage()
    // 有待触发时按钮可访问名带徽标计数，用前缀匹配
    fireEvent.click(await screen.findByRole('button', { name: /^离线提醒/ }, LOAD))
    await flushAsync()

    // 列表行：文本 + 待触发 + 微信下达 + 等宽时间
    expect(await screen.findByText('交周报', undefined, LOAD)).toBeTruthy()
    expect(screen.getByText('待触发')).toBeTruthy()
    expect(screen.getByText('微信下达')).toBeTruthy()
    expect(container.querySelectorAll('.wx-rem-item').length).toBe(1)
    // 轨道徽标：1 条待触发
    expect(screen.getByRole('button', { name: '离线提醒，1 条待触发' })).toBeTruthy()

    // 全局开关翻转 → SetConfig 携带 false
    fireEvent.click(screen.getByRole('switch', { name: '到点回推微信' }))
    await waitFor(() => expect(mocks.WeixinReminderSetConfig).toHaveBeenCalledWith('{"remindersEnabled":false}'), LOAD)

    // 删除提醒（v4.350 经 Popconfirm 二次确认：点删除钮 → 点确认）
    fireEvent.click(screen.getByRole('button', { name: '删除提醒 交周报' }))
    fireEvent.click(await screen.findByTestId('wx-rem-del-confirm'))
    await waitFor(() => expect(mocks.WeixinReminderDelete).toHaveBeenCalledWith('r1'), LOAD)
  })

  it('⑦ 使用指南视图：指令示例与边界说明可见', async () => {
    await renderPage()
    fireEvent.click(await screen.findByRole('button', { name: '使用指南' }, LOAD))
    expect(await screen.findByText('提醒我 30分钟后 喝水', undefined, LOAD)).toBeTruthy()
    expect(screen.getByText('明天早上9点 开站会')).toBeTruthy()
    expect(screen.getByText('18:30 接孩子')).toBeTruthy()
    expect(screen.getByText(/无时间表达的提醒请求会收到格式提示/)).toBeTruthy()
  })

  it('⑧ 会话过期：过期通道的详情内联警示', async () => {
    mocks.WhisperWeixinStatus.mockResolvedValue([
      { ...STATUS_ROWS[0], wxSessionExpired: true },
    ])
    await renderPage()
    expect(await screen.findByText('该助手微信会话已过期', undefined, LOAD)).toBeTruthy()
    // 轨道状态字同步为会话过期
    expect(document.querySelector('.wx-rail .wx-rail-status')?.textContent).toContain('会话过期')
  })
})

describe('微信助手工作台 · 深链聚焦（角色库创建 → 跳微信助手直进扫码）', () => {
  it('⑪ 焦点指向未绑定助手：挂载后自动选中该通道并直接打开其扫码绑定流', async () => {
    // 角色库「创建微信助手」落库形态：wxToken 空 = 未绑定（小雨即此形态）
    sessionStorage.setItem(WX_FOCUS_KEY, 'wx_muse')
    await renderPage()
    // 焦点消费：主区落在小雨通道（而非默认首条 gaea）
    expect(await screen.findByText('人格 muse', undefined, LOAD)).toBeTruthy()
    // 未绑定 → 复用既有扫码流：动态标题指向小雨 + 二维码已拉取
    await screen.findByText('扫码绑定 · 小雨', undefined, LOAD)
    expect(mocks.WhisperWeixinGetQR).toHaveBeenCalled()
    // 读后即清，不留陈旧焦点
    expect(sessionStorage.getItem(WX_FOCUS_KEY)).toBeNull()
  })

  it('⑫ 焦点指向已绑定助手：仅选中该通道，不开扫码流（降级）', async () => {
    sessionStorage.setItem(WX_FOCUS_KEY, 'wx_fix') // 阿修：已绑定
    await renderPage()
    expect(await screen.findByText('人格 fixer', undefined, LOAD)).toBeTruthy()
    expect(screen.queryByText('扫码绑定 · 阿修')).toBeNull()
    expect(mocks.WhisperWeixinGetQR).not.toHaveBeenCalled()
  })

  it('⑬ 无焦点挂载：行为零回归——默认选中首条 gaea，不拉二维码', async () => {
    await renderPage()
    expect(await screen.findByText('人格 gaea', undefined, LOAD)).toBeTruthy()
    expect(mocks.WhisperWeixinGetQR).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(WX_FOCUS_KEY)).toBeNull()
  })

  it('⑭ 焦点 id 不在列表：补拉一次后放弃焦点，保持默认选中（降级）', async () => {
    sessionStorage.setItem(WX_FOCUS_KEY, 'wx_ghost')
    await renderPage()
    // 默认选中首条 gaea（焦点 miss 不改选中）；miss 后同步补拉一次再放弃
    //（补拉在 renderPage 的 act 轮次内已发生，故 List 调用 ≥ 首拉+补拉）
    expect(await screen.findByText('人格 gaea', undefined, LOAD)).toBeTruthy()
    expect(mocks.WhisperAssistantList.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(mocks.WhisperWeixinGetQR).not.toHaveBeenCalled()
  })
})

// ── FE5-05：轮询双门控（窗口可见性 + 板块可见性）────────────────────────
// 壳层 keepAlive 对访问过的板块只 display:none（组件不卸载），故「窗口可见」
// 不等于「本板块可见」：本页必须自己判 useBoardActive('weixin')，否则进过一次
// 微信助手页后停在任意板块都会每 5s 打 4 个绑定。
describe('微信助手工作台 · 轮询门控（FE5-05）', () => {
  const POLL_MS = 5000

  beforeEach(() => {
    // 轮询按 5s 表推进：假表让「空转 3 个周期」在本用例内可断言。
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    resetBoardActive() // 板块可见性复位（模块级状态，避免污染其他用例）
    vi.restoreAllMocks()
  })

  it('⑮ 板块不可见（壳层已切到别的板块）：首拉与 5s 轮询都不触达绑定；切回后立即恢复', async () => {
    notifyBoardActive('chat') // 壳层声明当前可见板块=聊天，微信助手仍挂着（keepAlive）
    render(<WeixinPage />)
    await flushAsync()

    // 板块不可见：连挂载首拉都不发（比「只停轮询」更严）
    expect(mocks.WhisperWeixinStatus).not.toHaveBeenCalled()
    expect(mocks.WhisperAssistantList).not.toHaveBeenCalled()
    expect(mocks.WeixinReminderList).not.toHaveBeenCalled()
    expect(mocks.WeixinReminderConfig).not.toHaveBeenCalled()

    // 空转三个周期：改坏锚点=去掉 boardVisible 判据 → 这里会发起轮询调用，断言 FAIL
    await act(async () => {
      vi.advanceTimersByTime(POLL_MS * 3)
    })
    expect(mocks.WhisperWeixinStatus).not.toHaveBeenCalled()
    expect(mocks.WhisperAssistantList).not.toHaveBeenCalled()
    expect(mocks.WeixinReminderList).not.toHaveBeenCalled()
    expect(mocks.WeixinReminderConfig).not.toHaveBeenCalled()

    // 正控：壳层切回微信助手 → effect 重跑，立即补拉（证明门控是「暂停」而非「断了」）
    await act(async () => {
      notifyBoardActive('weixin')
    })
    await flushAsync()
    expect(mocks.WhisperWeixinStatus).toHaveBeenCalled()
    expect(mocks.WhisperAssistantList).toHaveBeenCalled()
    expect(mocks.WeixinReminderList).toHaveBeenCalled()
    expect(mocks.WeixinReminderConfig).toHaveBeenCalled()

    // 恢复后再空转一个周期：轮询照常（门控没把定时器也拆掉）
    const after = mocks.WhisperWeixinStatus.mock.calls.length
    await act(async () => {
      vi.advanceTimersByTime(POLL_MS)
    })
    expect(mocks.WhisperWeixinStatus.mock.calls.length).toBeGreaterThan(after)
  })

  it('⑯ 窗口不可见（visibilityState=hidden）：轮询不触达绑定（usePollingGate 维度）', async () => {
    render(<WeixinPage />)
    await flushAsync()
    const before = mocks.WhisperWeixinStatus.mock.calls.length
    expect(before).toBeGreaterThan(0) // 正控：窗口可见时首拉已发生

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const hiddenAt = mocks.WhisperWeixinStatus.mock.calls.length
    await act(async () => {
      vi.advanceTimersByTime(POLL_MS * 3)
    })
    // 改坏锚点=去掉 pollable 判据 → 这里会出现新的轮询调用，断言 FAIL
    expect(mocks.WhisperWeixinStatus.mock.calls.length).toBe(hiddenAt)
    expect(mocks.WeixinReminderList.mock.calls.length).toBeGreaterThan(0)
  })
})
