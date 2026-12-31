// pantheon-v5.mjs — V5 Agent Canvas panel smoke. Reuses the legacy fixture's
// mocked host data, but drives only the new top-level V5 UI.
// 导航改由 DSH 原生工作空间栏承担：这里断言自建议题栏已退场，主区只保留
// 启动台 / 未绑定旧议题 / 执行拓扑与真实会话入口。
import legacy from './pantheon.mjs'
import { readFileSync } from 'node:fs'

// 侧栏契约钉源码（2027-01-01 起左列交还官方 ui-sidebar；gaea-sidebar/client 经 esbuild 打包，源码即真相）
const sidebarSrc = {
  boards: readFileSync(new URL('../../plugins/gaea-sidebar/client/boards.ts', import.meta.url), 'utf8'),
  rail: readFileSync(new URL('../../plugins/gaea-sidebar/client/rail.tsx', import.meta.url), 'utf8'),
}
const pantheonBundle = readFileSync(new URL('../../plugins/gaea-pantheon/lib/client.js', import.meta.url), 'utf8')

const settle = (ctx, ms = 50) => ctx.act(async () => { await ctx.sleep(ms) })
const ASSIGN_API = '/api/gaea-board-assignments'
// fresh-profile：全新浏览器配置（本地缓存为空）对着一张健康的宿主表，宿主的第一次应答由场景闸住
const FRESH = (process.argv.find((a) => a.startsWith('--variant=')) || '').slice(10) === 'fresh-profile'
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
  // 长钟压缩（2026-12-26 审计 Pn1）：PANTHEON_LOAD_WAIT_MS(12s) 压成 60ms，慢载兜底
  // 才在冒烟里可观察；其余 setTimeout（1600ms 剪贴板收尾等）低于 5s 阈，不受影响
  stubs: (React) => {
    const win = globalThis.window
    if (win && !win.__gp5LongTimerCompressed) {
      win.__gp5LongTimerCompressed = true
      const real = win.setTimeout.bind(win)
      win.setTimeout = (fn, ms, ...rest) => real(fn, typeof ms === 'number' && ms >= 5000 ? 60 : ms, ...rest)
    }
    return legacy.stubs ? legacy.stubs(React) : {}
  },
  // legacy 夹具外包一层：slowIssue 变体用 state.holdGet 闸住议题详情回包
  //（get 挂住不回结果也不报错——慢载分支的原型故障）
  respond(route, body, state, q) {
    if (FRESH && route === ASSIGN_API) {
      // 宿主表是健康的：ws-core / ws-lab 原本都归「编程」且已定；按键写入照宿主口径合并后回整表
      if (!state.assignStore) state.assignStore = { assignments: { 'ws-core': ['编程'], 'ws-lab': ['编程'] }, settled: { 'ws-core': true, 'ws-lab': true } }
      if (body && typeof body === 'object' && !body._raw) {
        state.assignPosts = [...(state.assignPosts || []), body]
        for (const [id, list] of Object.entries(body.assign || {})) {
          if (list.length) state.assignStore.assignments[id] = list
          else delete state.assignStore.assignments[id]
        }
        for (const id of body.settle || []) state.assignStore.settled[id] = true
      }
      const reply = { body: { ok: true, ...state.assignStore } }
      if (state.assignHold && !state.assignHold.released) return { ...reply, wait: state.assignHold.promise }
      return reply
    }
    if (String(route).includes('pantheon') && body && body.endpoint === 'get' && state.holdGet) {
      return { wait: state.holdGet }
    }
    return legacy.respond(route, body, state, q)
  },
  variants: {
    // 全新配置 + 健康宿主表（2026-12-28）：众神殿的归入必须等共享模块跟宿主对过第一次再读表——
    // 按空表整替会把工作区原有的归属冲掉（ws-core 的「编程」被换成「众神殿」）
    'fresh-profile': {
      seedState: (() => {
        let release = () => {}
        const promise = new Promise((resolve) => { release = resolve })
        return { assignHold: { promise, release, released: false } }
      })(),
      async steps(ctx) {
        const { t, state, window } = ctx
        const api = () => window.__gaeaBoardAssignments
        await settle(ctx, 150)
        t('宿主没应答之前：没有发出任何归属写入', !(state.assignPosts || []).some((p) => p.assign || p.settle), JSON.stringify(state.assignPosts))
        t('宿主没应答之前：共享实例还没同步完', !!api() && typeof api().synced === 'function' && api().synced() === false)
        state.assignHold.released = true
        state.assignHold.release()
        await settle(ctx, 250)
        t('宿主应答后归入才写：ws-core = 编程 + 众神殿（并进去，没有冲掉原有的「编程」）、已定', JSON.stringify(state.assignStore.assignments['ws-core']) === JSON.stringify(['编程', '众神殿'])
          && state.assignStore.settled['ws-core'] === true, JSON.stringify(state.assignStore))
        t('别的键原样（ws-lab 还是「编程」）', JSON.stringify(state.assignStore.assignments['ws-lab']) === JSON.stringify(['编程']), JSON.stringify(state.assignStore))
        t('共享实例同步完、缓存 = 宿主那张表', api().synced() === true && JSON.stringify(api().read().assignments['ws-core']) === JSON.stringify(['编程', '众神殿']), JSON.stringify(api().read()))
      },
    },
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
    slowIssue: {
      // 议题视图的慢载兜底（2026-12-26 审计 Pn1）：get 挂住时「正在载入议题…」
      // 此前永久转圈且慢钟从不武装（只有首页首拉武装）；现在钟不挑阶段，慢载一过
      // 给「重新连接」
      async steps(ctx) {
        const { t, click, qa, byText, text, state } = ctx
        await settle(ctx)
        const card = byText('[data-testid="gp5-issue-card"]', '审计底稿勾稽方案')
        state.holdGet = new Promise((r) => { state.releaseGet = r })
        await click(card.querySelector('.gp5-unbound-main'))
        await settle(ctx, 150)
        t('议题载入中：占位在', text().includes('正在载入议题…'), text().slice(0, 200))
        t('议题载入中：慢载兜底露出「重新连接」', !!qa('button').find((b) => (b.textContent || '').trim() === '重新连接'), text().slice(0, 300))
        state.holdGet = null
        await click(qa('button').find((b) => (b.textContent || '').trim() === '重新连接'))
        await settle(ctx, 150)
        t('重新连接后议题画布出来', qa('[data-testid="gp5-issue"]').length === 1 && !text().includes('正在载入议题…'), text().slice(0, 200))
      },
    },
    continued: {
      // 同室续议（2026-12-27 用户报「收口后想在本场结论上接着议下一个问题，无法继续」）：
      // 宿主给已收口的父场写 continuedBy、续议场次带 parentId；场次头部给两个方向的跳转
      async steps(ctx) {
        const { t, click, qa, text, state, calls } = ctx
        state.continued = true
        await settle(ctx, 70)
        await click(qa('[data-testid="gp5-recent-issue"]')[0])
        await settle(ctx)
        t('同室续议：收口后已续议的场次，头部出现「查看续议场次」', qa('[data-testid="gp5-open-continued"]').length === 1 && qa('[data-testid="gp5-open-parent"]').length === 0, text().slice(0, 160))
        await click(qa('[data-testid="gp5-open-continued"]')[0])
        await settle(ctx, 200)
        t('点「查看续议场次」切到续议场次：读的是新场次的档案，头部给「承接的上一场」',
          calls.some((c) => c.body?.endpoint === 'get' && c.body.payload?.id === 'pan_cont') && qa('[data-testid="gp5-issue"]').length === 1
            && qa('[data-testid="gp5-open-parent"]').length === 1 && qa('[data-testid="gp5-open-continued"]').length === 0
            && (qa('.gp5-issue-heading h1')[0]?.textContent || '') === '下一步优化迭代方向',
          JSON.stringify({ gets: calls.filter((c) => c.body?.endpoint === 'get').map((c) => c.body.payload?.id), title: qa('.gp5-issue-heading h1')[0]?.textContent || '' }))
        await click(qa('[data-testid="gp5-open-parent"]')[0])
        await settle(ctx, 200)
        t('从续议场次回到「承接的上一场」', qa('[data-testid="gp5-open-continued"]').length === 1 && qa('[data-testid="gp5-open-parent"]').length === 0, text().slice(0, 160))
      },
    },
  },
  async steps(ctx) {
    const { t, click, setValue, qa, byText, calls, state, window } = ctx
    await settle(ctx, 70)

    const assignments = window.localStorage.getItem('gaea.board-workspaces.v1') || ''
    t('V5 首页：自建议题栏退场，首屏由直接立题输入框承担', qa('[data-testid="gp5-home"]').length === 1 && qa('[data-testid="gp5-issue-rail"]').length === 0 && qa('[data-testid="gp5-issue-list"],[data-testid="gp5-rail-row"],.gp5-search').length === 0 && qa('[data-testid="gp5-lobby-composer"]').length === 1 && qa('[data-testid="gp5-lobby-prompt"]').length === 1 && qa('[data-testid="gp5-launcher"]').length === 0 && qa('.gp-rail,[data-testid="gp-welcome"],.gp-root').length === 0)
    // 2026-12-28：点板块不再新建会话——众神殿不再在 openBoard 里单列特例，走通用口径（切板块 + 开自带面板）；
    // 板块首页只给会话型的四个板块（聊天 / 编程 / 造价 / 方案），众神殿不在其中
    // 侧栏契约（2027-01-01 起左列交还官方 ui-sidebar，板块目录 / 导轨行为在 gaea-sidebar/client 源码里；此前钉 fork 压缩产物）
    t('原生侧栏契约：众神殿走 workspace 模式、原生新会话语义为 pantheon（众神模式）', sidebarSrc.boards.includes(`'众神殿': { label: '众神殿', mode: 'workspace', workspace: '众神殿', preset: 'pantheon'`) && sidebarSrc.boards.includes(`new Set(['chat', 'code', 'gaea-cost', 'gaea-proposal'])`) && sidebarSrc.rail.includes("selectPanel(BOARD_HOME_IDS.has(entry.id) ? 'gaea-board-home' : entry.id)") && sidebarSrc.rail.includes('RAIL.find((b) => b.label === label)'))
    t('侧栏过滤契约：当前板块用常驻 CSS 隐藏其它工作区、会话和展开钮，不依赖会被官方树重绘冲掉的内联 display', sidebarSrc.rail.includes('boardRestricted') && sidebarSrc.rail.includes('boardHide') && sidebarSrc.rail.includes('gaea-tree-filter') && !sidebarSrc.rail.includes('row.style.display'))
    t('侧栏折叠契约：收起后悬浮导轨保留「展开侧边栏」入口并调用官方 toggleSidebar', sidebarSrc.rail.includes('label="展开侧边栏"') && sidebarSrc.rail.includes('if (collapsed) toggleSidebarRef.current()'))
    t('原生输入框契约：复用输入框发送箭头开场，dock 只留议事设置，不再重复画开始按钮', pantheonBundle.includes('conversation.composer.dock') && pantheonBundle.includes('gp5-seat-dock') && pantheonBundle.includes('rootSessionId') && pantheonBundle.includes('button[aria-busy]') && pantheonBundle.includes('data-composer-input') && !pantheonBundle.includes('gp5-seat-dock-start') && !pantheonBundle.includes('__GAEA_PANTHEON_COMPOSE__'))
    t('主席独立契约：输入框下方固定「独立主席 · 主对话」，不再提供子席兼任主席的下拉', pantheonBundle.includes('gp5-seat-dock-chair') && !pantheonBundle.includes('aria-label: "\\u4F17\\u795E\\u6BBF\\u4E3B\\u5E2D"'))
    t('会话页签契约：众神殿固定排在编队（order 30）右侧相邻 order 31', pantheonBundle.includes('id: "pantheon-v5-room", order: 31'))
    t('原生拓扑契约：父会话首次派生子席时调用 better-sidebar 打开任务管理', pantheonBundle.includes('betterSidebar') && pantheonBundle.includes('title: "\\u4EFB\\u52A1\\u7BA1\\u7406"') && pantheonBundle.includes('pantheonTopologyOpened'))
    t('V5 首页：旧议题默认折叠，状态降为页脚一行', qa('[data-testid="gp5-legacy-list"]').length === 1 && qa('[data-testid="gp5-legacy-list"]')[0]?.hasAttribute('hidden') && qa('[data-testid="gp5-unbound"] [data-testid="gp5-issue-card"]').length === 2 && (qa('[data-testid="gp5-unbound"]')[0]?.textContent || '').includes('审计底稿勾稽方案') && (qa('[data-testid="gp5-unbound"]')[0]?.textContent || '').includes('清单重编分歧场') && (qa('.gp5-lobby-presence')[0]?.textContent || '').includes('4 席在位'))
    t('V5 首页：加载即触发旧根补挂并在板块归属中登记当前工作空间', calls.some((c) => c.body?.endpoint === 'syncWorkspaceRooms') && state.syncWorkspaceRooms === true && assignments.includes('ws-core') && assignments.includes('众神殿'))

    await click(qa('[data-testid="gp5-recent-issue"]')[0])
    await settle(ctx)
    t('议题页继续不渲染自建议题栏，导航由原生工作空间栏保持', qa('[data-testid="gp5-issue-rail"]').length === 0 && qa('[data-testid="gp5-home"]').length === 0)
    t('固定视口工作台：页面不滚动、输入框不在阅读页签遮挡内容', pantheonBundle.includes('gp5-workspace-nav') && pantheonBundle.includes('data-conversation-region') && pantheonBundle.includes('gp5-argument-workspace') && pantheonBundle.includes('overflow:hidden'))
    t('已收口场次默认直达论证阅读，不用先滚过长页', qa('[data-testid="gp5-issues"]').length === 1 && qa('[data-testid="gp5-arguments"]').length === 1 && qa('[data-testid="gp5-flow"]').length === 0 && (qa('[data-testid="gp5-workspace-nav"],.gp5-workspace-nav')[0]?.textContent || '').includes('论证阅读'))
    t('没有续议关系的收口场次不出现续议跳转钮', qa('[data-testid="gp5-open-continued"],[data-testid="gp5-open-parent"]').length === 0)
    await click(byText('button', '会场态势'))
    await settle(ctx)
    t('会场态势是独立视图：切入后直接看到完整动态拓扑', qa('[data-testid="gp5-issue"]').length === 1 && qa('[data-testid="gp5-flow"]').length === 1 && qa('[data-testid="gp5-source-node"]').length === 1 && qa('[data-testid="gp5-result-node"]').length === 1 && qa('[data-testid="gp5-agent-node"]').length === 4 && qa('[data-testid="gp5-arguments"]').length === 0)
    t('拓扑由真实关系组成：议题输入 → 四个 Agent → 汇总裁决', qa('.gp5-flow-source').length === 1 && qa('.gp5-lanes .gp5-lane').length === 4 && qa('.gp5-flow-result').length === 1)
    await click(byText('button', '论证阅读'))
    await settle(ctx)
    t('众神殿首屏先给场次简报与关键指标', qa('[data-testid="gp5-decision-brief"]').length === 1 && (qa('[data-testid="gp5-decision-brief"]')[0]?.textContent || '').includes('讨论已收口，结论等待你签注') && (qa('[data-testid="gp5-decision-brief"]')[0]?.textContent || '').includes('席位回执') && (qa('[data-testid="gp5-decision-brief"]')[0]?.textContent || '').includes('未解分歧'))
    t('众神殿标签页按当前轮展示各席论证正文', qa('[data-testid="gp5-arguments"]').length === 1 && (qa('[data-testid="gp5-arguments"]')[0]?.textContent || '').includes('第 2 轮正式陈词') && qa('[data-testid="gp5-argument-card"]').length === 2 && (qa('[data-testid="gp5-argument-card"]')[1]?.textContent || '').includes('第 3 节确证：管理费按人材机比例计取'))
    t('论证阅读器默认聚焦主席收声并显示完整 Markdown', qa('[data-testid="gp5-argument-document"]').length === 1 && qa('[data-testid="gp5-argument-document"]')[0]?.getAttribute('data-seat-id') === 'chairman' && (qa('[data-testid="gp5-argument-document"]')[0]?.textContent || '').includes('双方差距已收窄到一处'))
    await click(qa('[data-testid="gp5-argument-card"]')[1])
    await settle(ctx)
    t('点选席位陈词后右侧切换为对应全文', qa('[data-testid="gp5-argument-document"]')[0]?.getAttribute('data-seat-id') === 'codex' && (qa('[data-testid="gp5-argument-document"]')[0]?.textContent || '').includes('这一段用于验证共享流默认折叠'))
    await click(byText('button', '主席收声'))
    await settle(ctx)
    t('论证类型筛选只保留主席收声', qa('[data-testid="gp5-argument-card"]').length === 1 && qa('[data-testid="gp5-argument-card"]')[0]?.getAttribute('data-seat-id') === 'chairman' && qa('[data-testid="gp5-argument-card"]')[0]?.getAttribute('aria-pressed') === 'true')
    await click(byText('button', '全部'))
    await settle(ctx)
    await setValue(qa('[aria-label="搜索本轮陈词"]')[0], '设备摊销')
    await settle(ctx)
    t('按协议或正文关键词可筛出唯一相关陈词', qa('[data-testid="gp5-argument-card"]').length === 1 && qa('[data-testid="gp5-argument-card"]')[0]?.getAttribute('data-seat-id') === 'codex' && (qa('[data-testid="gp5-argument-card"]')[0]?.textContent || '').includes('设备摊销'))
    await setValue(qa('[aria-label="搜索本轮陈词"]')[0], '')
    await settle(ctx)
    t('收口后保留决策溯源带、覆盖度与签注入口', qa('[data-testid="gp5-verdict-band"]').length === 1 && (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('核心结论') && (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('覆盖 2 项') && (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('签注结论'))
    t('决策栏把建议行动、风险、未决分歧与人工输入放到同一视线', (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('更新取费底稿') && (qa('[data-testid="gp5-issues"]')[0]?.textContent || '').includes('Gaea 席的口径缺文件依据') && (qa('[data-testid="gp5-notes"]')[0]?.textContent || '').includes('以 025A 实测为准') && (qa('[data-testid="gp5-warnings"]')[0]?.textContent || '').includes('主席信封解析失败'))
    await click(byText('button', '决议与分歧'))
    await settle(ctx)
    t('「决议与分歧」视图展开完整决策墙，不必滚到长页底部', qa('.gp5-desk-grid.is-decision').length === 1 && qa('[data-testid="gp5-arguments"],[data-testid="gp5-flow"]').length === 0 && (qa('[data-testid="gp5-verdict-band"]')[0]?.textContent || '').includes('更新取费底稿') && (qa('[data-testid="gp5-issues"]')[0]?.textContent || '').includes('Gaea 席的口径缺文件依据'))
    await click(byText('button', '会场态势'))
    await settle(ctx)
    const rounds = qa('[data-testid="gp5-round"]')
    t('不限轮次：轮次轨道只列真实走过的轮（1、2），当前轮唯一选中，不切页签', rounds.length === 2 && qa('[data-testid="gp5-round"][class*="is-selected"]').length === 1 && qa('[data-testid="gp5-round"][class*="is-selected"]')[0]?.textContent === '2' && (qa('[data-testid="gp5-round-chip"]')[0]?.textContent || '') === '第 2 轮 · 不限轮次', `${rounds.length} 轮 / ${qa('[data-testid="gp5-round-chip"]')[0]?.textContent || ''}`)
    t('已收口场次不再出现共识门豁免钮', qa('[data-testid="gp5-waive"]').length === 0)
    await click(rounds[0])
    await settle(ctx)
    t('点击第 1 轮，拓扑节点回显当时发言', (qa('[data-testid="gp5-agent-node"][data-seat-id="codex"]')[0]?.textContent || '').includes('管理费按人材机比例计取'))
    await click(byText('button', '论证阅读'))
    await settle(ctx)
    t('切换轮次时论证阅读区同步回放该轮正式陈词', (qa('[data-testid="gp5-arguments"]')[0]?.textContent || '').includes('第 1 轮正式陈词') && qa('[data-testid="gp5-argument-card"]').length === 2 && (qa('[data-testid="gp5-argument-card"]')[0]?.textContent || '').includes('管理费按人材机比例计取'))

    await click(byText('button', '会场态势'))
    await settle(ctx)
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
