// pantheon-v5.mjs — V5 Agent Canvas panel smoke. Reuses the legacy fixture's
// mocked host data, but drives only the new top-level V5 UI.
// 导航改由 DSH 原生工作空间栏承担：这里断言自建议题栏已退场，主区只保留
// 启动台 / 未绑定旧议题 / 执行拓扑与真实会话入口。
import legacy from './pantheon.mjs'
import { readFileSync } from 'node:fs'

const sidebarBundle = readFileSync(new URL('../../plugins/gaea-sidebar/lib/client.js', import.meta.url), 'utf8')
const pantheonBundle = readFileSync(new URL('../../plugins/gaea-pantheon/lib/client.js', import.meta.url), 'utf8')

const settle = (ctx, ms = 50) => ctx.act(async () => { await ctx.sleep(ms) })
const armConversationTabs = ({ window }) => {
  if (window.document.querySelector('[data-conversation-tabs]')) return
  const row = window.document.createElement('div')
  row.setAttribute('data-conversation-tabs', '')
  const tab = window.document.createElement('button')
  tab.setAttribute('role', 'tab')
  tab.setAttribute('aria-selected', 'false')
  tab.textContent = '众神殿'
  row.appendChild(tab)
  window.document.body.appendChild(row)
}

export default {
  ...legacy,
  variants: {
    error: {
      seedState: legacy.variants.error.seedState,
      async steps({ t, qa, text }) {
        t('数据面不可用：V5 首页如实报错，不显示假拓扑', qa('[data-testid="gp5-error"]').length === 1 && qa('[data-testid="gp5-flow"],[data-testid="gp5-issue-card"]').length === 0 && text().includes('众神殿数据面不可用'))
      },
    },
    live: {
      async steps(ctx) {
        const { t, click, qa, byText, calls, state } = ctx
        await settle(ctx)
        const liveCard = byText('[data-testid="gp5-issue-card"]', '审计底稿勾稽方案')
        await click(liveCard.querySelector('.gp5-unbound-main'))
        await settle(ctx)
        t('V5 运行场：原生工作空间栏承担导航，主区直接进入执行画布且无自建议题栏/V4 五页签', qa('[data-testid="gp5-issue"]').length === 1 && qa('[data-testid="gp5-issue-rail"]').length === 0 && qa('[data-testid="gp-tabs"],[data-testid="gp-rail"]').length === 0)
        const liveNode = qa('[data-testid="gp5-agent-node"][data-seat-id="codex"]')[0]
        t('执行拓扑显示真实在播节点与当前工具', !!liveNode && liveNode.classList.contains('is-live') && (liveNode.textContent || '').includes('Read: 科目余额表.xlsx') && liveNode.closest('.gp5-lane')?.classList.contains('is-live'))
        t('不限轮次：轮次轨道按真实走过的轮数生成并跟随当前第 2 轮，不按轮数上限铺轨道', qa('[data-testid="gp5-round"]').length === 2 && qa('[data-testid="gp5-round"][class*="is-current"]')[0]?.textContent === '2' && (qa('[data-testid="gp5-round-chip"]')[0]?.textContent || '') === '第 2 轮 · 不限轮次', String(qa('[data-testid="gp5-round"]').length) + ' 轮 / ' + (qa('[data-testid="gp5-round-chip"]')[0]?.textContent || ''))
        await click(qa('[data-testid="gp5-round"]')[0])
        await settle(ctx)
        t('点击轮次可回看当时的发言形态', (qa('[data-testid="gp5-round"][class*="is-selected"]')[0]?.textContent === '1') && (qa('[data-testid="gp5-agent-node"][data-seat-id="codex"]')[0]?.textContent || '').includes('先做底稿间金额勾稽表'))
        // 共识停机场：主席未达一致不能收口，出口是用户在面板上豁免（带缺口收口）
        const waiveBtn = qa('[data-testid="gp5-waive"]')[0]
        t('共识停机的运行中场给用户「带缺口收口」豁免钮', !!waiveBtn)
        await click(waiveBtn)
        await settle(ctx)
        t('豁免走 waive RPC，刷新后（untilConsensusWaived）按钮退场', (state.waivedIds || []).join(',') === 'pan_run' && calls.some((c) => c.body?.endpoint === 'waive' && c.body.payload?.id === 'pan_run') && qa('[data-testid="gp5-waive"]').length === 0)
        armConversationTabs(ctx)
        await click(qa('[data-testid="gp5-agent-node"][data-seat-id="codex"]')[0])
        await settle(ctx, 120)
        const prepare = state.prepareSeats?.find((p) => p.seatId === 'codex')
        const opened = state.sidebarOpens?.at(-1)
        t('点击运行中席位先申请真实 DSH Child Session', prepare?.id === 'pan_run' && calls.some((c) => c.body?.endpoint === 'prepareSeat'))
        t('主软件切到主席根会话并打开官方 subagentchat', state.openedSession === 'session-root-smoke' && state.layoutPanel === null && opened?.address === 'dsh-resource://subagentchat/session/child-codex-smoke?parent=session-root-smoke&mode=continuable' && opened?.options?.kind === 'subagentchat')
        t('不再挂自绘聊天或第二套 composer', qa('[data-testid="gp-agent-pane"],.has-session-pane,[data-testid="gp-chat-live"],[data-testid="gp-agent-composer"]').length === 0 && qa('[data-testid="gp5-flow"]').length === 1)
      },
    },
  },
  async steps(ctx) {
    const { t, click, setValue, qa, byText, calls, state, window } = ctx
    await settle(ctx, 70)

    const assignments = window.localStorage.getItem('gaea.board-workspaces.v1') || ''
    t('V5 首页：自建议题栏退场，首屏由直接立题输入框承担', qa('[data-testid="gp5-home"]').length === 1 && qa('[data-testid="gp5-issue-rail"]').length === 0 && qa('[data-testid="gp5-issue-list"],[data-testid="gp5-rail-row"],.gp5-search').length === 0 && qa('[data-testid="gp5-lobby-composer"]').length === 1 && qa('[data-testid="gp5-lobby-prompt"]').length === 1 && qa('[data-testid="gp5-launcher"]').length === 0 && qa('.gp-rail,[data-testid="gp-welcome"],.gp-root').length === 0)
    t('原生侧栏契约：众神殿走 workspace 模式、原生新会话语义为 pantheon（众神模式）', sidebarBundle.includes('"众神殿":{label:"众神殿",mode:"workspace",workspace:"众神殿",preset:"pantheon"') && sidebarBundle.includes('b.id==="gaea-pantheon"') && sidebarBundle.includes('"众神殿"]'))
    t('原生输入框契约：众神殿席位设置挂在 composer.dock，并绑定已有根 Session', pantheonBundle.includes('conversation.composer.dock') && pantheonBundle.includes('gp5-seat-dock') && pantheonBundle.includes('rootSessionId') && !pantheonBundle.includes('__GAEA_PANTHEON_COMPOSE__'))
    t('主席独立契约：输入框下方固定「独立主席 · 主对话」，不再提供子席兼任主席的下拉', pantheonBundle.includes('gp5-seat-dock-chair') && !pantheonBundle.includes('aria-label: "\\u4F17\\u795E\\u6BBF\\u4E3B\\u5E2D"'))
    t('会话页签契约：众神殿固定排在编队（order 30）右侧相邻 order 31', pantheonBundle.includes('id: "pantheon-v5-room", order: 31'))
    t('原生拓扑契约：父会话首次派生子席时调用 better-sidebar 打开任务管理', pantheonBundle.includes('betterSidebar') && pantheonBundle.includes('title: "\\u4EFB\\u52A1\\u7BA1\\u7406"') && pantheonBundle.includes('pantheonTopologyOpened'))
    t('V5 首页：旧议题默认折叠，状态降为页脚一行', qa('[data-testid="gp5-legacy-list"]').length === 1 && qa('[data-testid="gp5-legacy-list"]')[0]?.hasAttribute('hidden') && qa('[data-testid="gp5-unbound"] [data-testid="gp5-issue-card"]').length === 2 && (qa('[data-testid="gp5-unbound"]')[0]?.textContent || '').includes('审计底稿勾稽方案') && (qa('[data-testid="gp5-unbound"]')[0]?.textContent || '').includes('清单重编分歧场') && (qa('.gp5-lobby-presence')[0]?.textContent || '').includes('4 席在位'))
    t('V5 首页：加载即触发旧根补挂并在板块归属中登记当前工作空间', calls.some((c) => c.body?.endpoint === 'syncWorkspaceRooms') && state.syncWorkspaceRooms === true && assignments.includes('ws-core') && assignments.includes('众神殿'))

    await click(qa('[data-testid="gp5-recent-issue"]')[0])
    await settle(ctx)
    t('议题页继续不渲染自建议题栏，导航由原生工作空间栏保持', qa('[data-testid="gp5-issue-rail"]').length === 0 && qa('[data-testid="gp5-home"]').length === 0)
    t('开始议题后直接成为动态执行拓扑', qa('[data-testid="gp5-issue"]').length === 1 && qa('[data-testid="gp5-flow"]').length === 1 && qa('[data-testid="gp5-source-node"]').length === 1 && qa('[data-testid="gp5-result-node"]').length === 1 && qa('[data-testid="gp5-agent-node"]').length === 4)
    t('拓扑由真实关系组成：议题输入 → 四个 Agent → 汇总裁决', qa('.gp5-flow-source').length === 1 && qa('.gp5-lanes .gp5-lane').length === 4 && qa('.gp5-flow-result').length === 1)
    t('众神殿标签页按当前轮展示各席论证正文', qa('[data-testid="gp5-arguments"]').length === 1 && (qa('[data-testid="gp5-arguments"]')[0]?.textContent || '').includes('第 2 轮论证结果') && qa('[data-testid="gp5-argument-card"]').length === 2 && (qa('[data-testid="gp5-argument-card"]')[1]?.textContent || '').includes('第 3 节确证：管理费按人材机比例计取'))
    t('收口后保留决策溯源带、覆盖度与签注入口', qa('[data-testid="gp5-verdict-band"]').length === 1 && (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('核心结论') && (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('覆盖 2 项') && (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('签注结论'))
    const rounds = qa('[data-testid="gp5-round"]')
    t('不限轮次：轮次轨道只列真实走过的轮（1、2），当前轮唯一选中，不切页签', rounds.length === 2 && qa('[data-testid="gp5-round"][class*="is-selected"]').length === 1 && qa('[data-testid="gp5-round"][class*="is-selected"]')[0]?.textContent === '2' && (qa('[data-testid="gp5-round-chip"]')[0]?.textContent || '') === '第 2 轮 · 不限轮次', `${rounds.length} 轮 / ${qa('[data-testid="gp5-round-chip"]')[0]?.textContent || ''}`)
    t('已收口场次不再出现共识门豁免钮', qa('[data-testid="gp5-waive"]').length === 0)
    await click(rounds[0])
    await settle(ctx)
    t('点击第 1 轮，拓扑节点回显当时发言', (qa('[data-testid="gp5-agent-node"][data-seat-id="codex"]')[0]?.textContent || '').includes('管理费按人材机比例计取'))
    t('切换轮次时论证阅读区同步回放该轮正式陈词', (qa('[data-testid="gp5-arguments"]')[0]?.textContent || '').includes('第 1 轮论证结果') && qa('[data-testid="gp5-argument-card"]').length === 2 && (qa('[data-testid="gp5-argument-card"]')[0]?.textContent || '').includes('管理费按人材机比例计取'))

    armConversationTabs(ctx)
    await click(qa('[data-testid="gp5-agent-node"][data-seat-id="codex"]')[0])
    await settle(ctx, 120)
    const prepare = state.prepareSeats?.find((p) => p.seatId === 'codex')
    const opened = state.sidebarOpens?.at(-1)
    t('点击 Agent 申请真实 Child Session，不在前端伪造对话', prepare?.id === 'pan_done' && calls.some((c) => c.body?.endpoint === 'prepareSeat' && c.body?.payload?.seatId === 'codex'))
    t('打开位置是主席根会话的官方 subagentchat 右栏', state.openedSession === 'session-root-smoke' && state.layoutPanel === null && opened?.address === 'dsh-resource://subagentchat/session/child-codex-smoke?parent=session-root-smoke&mode=continuable' && opened?.options?.kind === 'subagentchat' && opened?.options?.preferNewPane === true)
    t('拓扑保留且无自建议题栏，自绘会话/第二 composer 全部退出', qa('[data-testid="gp5-issue-rail"]').length === 0 && qa('[data-testid="gp5-flow"]').length === 1 && qa('[data-testid="gp-agent-pane"],.has-session-pane,[data-testid="gp-chat-task"],[data-testid="gp-agent-composer"]').length === 0)

    await click(qa('[data-testid="gp5-issue"] [aria-label="返回众神殿"]')[0])
    await settle(ctx)
    t('返回 V5 议题首页', qa('[data-testid="gp5-home"]').length === 1)
    await setValue(qa('[data-testid="gp5-lobby-prompt"]')[0], '复核取费口径\n以 025A 实测为准，输出可执行结论。')
    await settle(ctx)
    await click(byText('button', '开始议事'))
    await settle(ctx, 120)
    const nativeCreate = state.createdSessions?.at(-1)
    const directStart = state.starts?.at(-1)
    t('首页输入框直接创建 pantheon 原生根并开场，不再中转自建表单', nativeCreate?.agentPreset === 'pantheon' && nativeCreate?.workspaceId === 'ws-core' && directStart?.rootSessionId === 'sess-pantheon-smoke' && directStart?.title === '复核取费口径' && directStart?.context === '复核取费口径\n以 025A 实测为准，输出可执行结论。' && directStart?.path === 'independent' && JSON.stringify(directStart?.seats) === JSON.stringify(['codex', 'gaea', 'zcode']) && state.openedSession === 'sess-pantheon-smoke' && qa('[data-testid="gp5-composer"]').length === 0, JSON.stringify({ nativeCreate, directStart, opened: state.openedSession, error: qa('.gp5-lobby-error')[0]?.textContent || '' }))
  },
}
