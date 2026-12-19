// pantheon-topology.mjs — 众神模式父会话派生子席时，右栏自动切到
// better-sidebar 的原生「任务管理」拓扑；同时确认众神殿会话视图仍在编队右侧。
const ROUTE = '/api/gaea-pantheon'
const ROOT = 'session-root-live'
const NOW = Date.now()
const ok = (value) => ({ value })

const SEATS = [
  { id: 'gaea', name: 'Gaea', title: '主席', model: 'deepseek-v4-pro', channel: 'subagent', available: true, detail: '原生根会话' },
  { id: 'codex', name: 'Codex', title: '', model: 'deepseek-v3', channel: 'codex', available: true, detail: '原生子会话' },
]

function roomOf(state) {
  const seats = {
    gaea: { sessionId: ROOT, presetId: 'pantheon', mode: 'root', name: 'lead', createdAt: NOW - 1000 },
  }
  if (state.roomChildren > 0) {
    seats.codex = { sessionId: 'child-codex-live', presetId: 'pantheon-codex', mode: 'continuable', name: 'codex', createdAt: NOW }
  }
  return {
    id: 'pan_native_live',
    title: '原生拓扑联动验收',
    status: 'running',
    createdAt: NOW - 10000,
    updatedAt: NOW,
    config: { rounds: 2, seats: ['gaea', 'codex'], chairman: 'gaea', mode: 'roundtable', path: 'round_robin', workspaceId: 'ws-core', workspaceTitle: 'Gaea', pauseEachRound: false, untilConsensus: false },
    rootSessionId: ROOT,
    dshRoom: { rootSessionId: ROOT, rootPreset: 'pantheon', seats, createdAt: NOW - 1000 },
    brief: { topic: '原生拓扑联动验收', context: '', successCriteria: '' },
    contributions: [
      { id: 'c1', phase: 'opening', round: 1, seatId: 'gaea', seatName: 'Gaea', content: '主席开场：先请 Codex 核验实现。', protocol: { consensus: 'pending', confidence: 'high' }, createdAt: NOW - 5000 },
      { id: 'c2', phase: 'discussion', round: 2, seatId: 'codex', seatName: 'Codex', content: 'Codex 第 2 轮陈词：原生拓扑已就绪。', protocol: { consensus: 'yes', confidence: 'high', residual: '无' }, createdAt: NOW - 1000 },
    ],
    issues: [], notes: [], verdict: null, signoff: null, live: {}, failedRuns: [],
  }
}

function rowOf(session) {
  return {
    id: session.id,
    title: session.title,
    status: session.status,
    createdAt: session.createdAt,
    rounds: session.config.rounds,
    seats: session.config.seats,
    workspaceId: session.config.workspaceId,
    workspaceTitle: session.config.workspaceTitle,
    contributions: session.contributions.length,
    openIssues: 0,
    hasVerdict: false,
    signedOff: false,
  }
}

export default {
  id: 'gaea-pantheon',
  gate: { sessionId: ROOT, preset: 'pantheon' },
  uiWorkspace: (state) => {
    state.sidebarRightExpanded = true
    return {
      openSession: async () => {},
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-core', title: 'Gaea', path: 'C:/AI/Gaea' }] }) } },
    }
  },
  stubs: (React) => ({
    MarkdownText: (props) => React.createElement('pre', { 'data-stub': 'MarkdownText' }, props.text),
  }),
  respond(route, body, state) {
    if (route !== ROUTE) return
    const endpoint = body && body.endpoint
    const session = roomOf(state)
    if (endpoint === 'inventory') return ok({ sessions: [rowOf(session)], seats: SEATS })
    if (endpoint === 'room') return ok({ session, suggestedNextRound: 2, stop: null, chairReceipts: [] })
    if (endpoint === 'get') return ok({ session, suggestedNextRound: 2, stop: null, chairReceipts: [] })
    if (endpoint === 'syncWorkspaceRooms') return ok({ attached: [], skipped: [] })
  },
  async steps({ t, qa, state, text, act, sleep, click, byText }) {
    const wait = (ms) => act(async () => { await sleep(ms) })
    await wait(80)
    t('门卫把众神殿页签挂在编队（order 30）右侧相邻位', state.registered.some((r) => r.name === 'conversation.view' && r.id === 'pantheon-v5-room' && r.order === 31), JSON.stringify(state.registered))
    t('首次激活众神殿页签时自动折叠右侧工作空间列', state.sidebarRightExpanded === false && state.sidebarRightToggles === 1, JSON.stringify({ expanded: state.sidebarRightExpanded, toggles: state.sidebarRightToggles }))
    t('会场初始 0 个子席：不自动打开任务管理', state.betterOpens.length === 0)

    state.sidebarRightExpanded = true
    state.roomChildren = 1
    await wait(850)
    t('用户随后手动展开右栏后，轮询与重绘不会再次抢着折叠', state.sidebarRightExpanded === true && state.sidebarRightToggles === 1, JSON.stringify({ expanded: state.sidebarRightExpanded, toggles: state.sidebarRightToggles }))
    t('父对话首次派生子席：强制打开 better-sidebar 原生任务管理（默认 graph）', state.betterOpens.length === 1
      && state.betterOpens[0]?.seed?.type === 'subagent'
      && state.betterOpens[0]?.seed?.title === '任务管理'
      && state.betterOpens[0]?.scope?.sessionId === ROOT)
    await wait(850)
    t('每个根会话只自动打开一次，轮询不再抢焦点', state.betterOpens.length === 1)
    await click(byText('button', '论证阅读'))
    await wait(50)
    const argumentCards = qa('[data-testid="gp5-argument-card"]')
    const argumentText = qa('[data-testid="gp5-arguments"]')[0]?.textContent || ''
    t('众神殿标签页同步显示当前轮逐席论证正文', qa('[data-testid="gp5-arguments"]').length === 1
      && argumentCards.length === 1
      && (argumentCards[0]?.textContent || '').includes('Codex 第 2 轮陈词：原生拓扑已就绪')
      && argumentText.includes('共识 一致'), JSON.stringify({ cards: argumentCards.length, argumentText: argumentText.slice(0, 400), ids: qa('[data-testid]').map((el) => el.getAttribute('data-testid')).slice(0, 30), html: document.getElementById('root')?.innerHTML.slice(-1000) }))
  },
}
