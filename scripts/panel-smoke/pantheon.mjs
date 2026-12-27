// pantheon.mjs — 众神殿面板冒烟的夹具：名册、场次数据（已收口 / 运行中 / 中断 / 新场）、
// UI 原型桩与 /api/gaea-pantheon 的 RPC 应答。经典 V4 面板已不挂载，它的步骤已下线；
// 驱动真实界面的是 pantheon-v5.mjs（Agent Canvas）与 pantheon-topology.mjs。
// rounds=0 表示不设轮数上限（2026-12-18 起的默认，何时收口由主席判断）；pan_int 保留旧场次的非 0 值。
const ROUTE = '/api/gaea-pantheon'
const ok = (value) => ({ value })
const NOW = Date.now()

const SEATS = [
  { id: 'codex', name: 'Codex', title: '', model: 'deepseek-v3', channel: 'codex', available: true, detail: 'codex 0.5.0' },
  { id: 'gaea', name: 'Gaea', title: '', model: 'deepseek-v3', channel: 'subagent', available: true, detail: '叶子预设子代理' },
  { id: 'grok', name: 'Grok', title: '', model: 'grok-4', channel: 'grok', available: false, reason: '引擎未找到' },
  { id: 'zcode', name: 'Zcode', title: '', model: 'glm-5.3-flash', channel: 'zcode', available: true, detail: 'GLM 直连' },
]

const CFG = { rounds: 0, seats: ['codex', 'gaea', 'grok', 'zcode'], mode: 'roundtable', path: 'round_robin', budgetMinutes: 30, pauseEachRound: true, untilConsensus: true, workspaceId: 'ws-core', workspaceTitle: '2631太化南厂' }

const C = (id, seatId, seatName, round, phase, content, extra = {}) => ({
  id, phase, round, seatId, seatName, content, protocol: extra.protocol || {}, createdAt: NOW - 300000 + round * 1000,
  usage: extra.usage ?? null, ...extra,
})

const TRACE_R1 = [
  { id: 'run', type: 'run', status: 'completed', label: '开场陈述', detail: '第 1 轮', at: NOW - 300000, elapsedMs: 0, updatedAt: NOW - 239000, durationMs: 61000 },
  { id: 'engine', type: 'engine', status: 'completed', label: 'Codex 引擎启动', detail: '通道 cli · 新会话', at: NOW - 299900, elapsedMs: 100, updatedAt: NOW - 299200, durationMs: 700 },
  { id: 'tool:read-1', type: 'tool', kind: 'read', status: 'completed', label: 'Read: 取费文件.md', detail: '读取第 3 节取费基数条款', at: NOW - 298900, elapsedMs: 1100, updatedAt: NOW - 298480, durationMs: 420 },
  { id: 'step:2', type: 'step', status: 'completed', label: '引擎步骤 2 完成', detail: '输入 2100 · 缓存 3968 · 输出 890', at: NOW - 277000, elapsedMs: 23000, updatedAt: NOW - 277000, durationMs: 0 },
  { id: 'output', type: 'output', status: 'completed', label: '陈词收声完成', detail: '890 tokens 已生成', at: NOW - 248000, elapsedMs: 52000, updatedAt: NOW - 239000, durationMs: 9000 },
]

const TRACE_R2 = [
  { id: 'run', type: 'run', status: 'completed', label: '补充讨论', detail: '第 2 轮', at: NOW - 250000, elapsedMs: 0, updatedAt: NOW - 190000, durationMs: 60000 },
  { id: 'tool:search-1', type: 'tool', kind: 'search', status: 'completed', label: 'Search: 第 3 节', detail: '命中取费文件 2 处', at: NOW - 249500, elapsedMs: 500, updatedAt: NOW - 249100, durationMs: 400 },
  { id: 'tool:verify-2', type: 'command', kind: 'execute', status: 'completed', label: '执行命令：核对条款号', detail: '退出码 0', at: NOW - 248800, elapsedMs: 1200, updatedAt: NOW - 247900, durationMs: 900 },
  { id: 'output', type: 'output', status: 'completed', label: '陈词收声完成', detail: '430 tokens 已生成', at: NOW - 215000, elapsedMs: 35000, updatedAt: NOW - 190000, durationMs: 25000 },
]

const SESSIONS = {
  pan_done: {
    id: 'pan_done', title: '造价取费口径之争', status: 'completed', createdAt: NOW - 86400000, gatePending: false,
    config: CFG, warnings: ['第 1 轮主席信封解析失败，已降级为普通小结', 'Codex 第 2 轮从「仍有分歧」翻转为「一致」，但正文未引用说服它的证据（贡献 ID）——按从众嫌疑记录'],
    brief: { topic: '造价取费口径之争', successCriteria: '口径可执行\n有文件依据', context: '', materials: [{ name: '文件', content: 'xx' }] },
    contributions: [
      C('pan_done-codex-r1-1', 'codex', 'Codex', 1, 'opening', '管理费按人材机比例计取。\n\n剩余分歧: Gaea 席的口径缺文件依据', { usage: { steps: 2, inputTokens: 5200, cacheReadTokens: 3968, outputTokens: 890 }, durationMs: 60000, trace: TRACE_R1 }),
      C('pan_done-gaea-r1-1', 'gaea', 'Gaea', 1, 'opening', '应以 025A 实测口径为准。\n\n共识状态: 仍有分歧', {}),
      C('pan_done-chairman-r2-1', 'chairman', '主席', 2, 'moderation', '双方差距已收窄到一处：是否需要文件级依据。\n\n共识状态: 仍有分歧', {
        chairAssignments: [{ agentId: 'codex', instruction: '核验取费文件第 3 节后重申口径' }], chairAlignment: 'on-track',
      }),
      C('pan_done-codex-r2-1', 'codex', 'Codex', 2, 'discussion', '第 3 节确证：管理费按人材机比例计取，人工、材料与机械使用费均进入计费基数，设备摊销不得另行重复计取。\n\n这一段用于验证共享流默认折叠：长发言在完成后先显示预览，读者可展开全文，再次点击收起；折叠只影响阅读，不改变导出、台账或终局纪要。\n\n若后续文件改版，应以新版条款号为准，并在下一场续议中重新核验取费基数与费率。\n\n共识状态: 一致', { usage: { steps: 3, inputTokens: 23680, cacheReadTokens: 20000, outputTokens: 430 }, durationMs: 60000, trace: TRACE_R2 }),
    ],
    issues: [
      { id: 'issue-x-r1-1', round: 1, seatId: 'codex', seatName: 'Codex', origin: 'residual', summary: 'Gaea 席的口径缺文件依据', status: 'open', blocking: true, disposition: '等待提出者回应', lastSeenIn: 2 },
      { id: 'issue-x-r2-1', round: 2, seatId: 'gaea', seatName: 'Gaea', origin: 'challenge', summary: 'Codex 首轮未给条款号', status: 'resolved', flipCondition: '引用条款号即可', resolvedAt: NOW - 1000, resolvedIn: 2, resolutionEvidence: 'Codex 第 2 轮引用第 3 节' },
    ],
    notes: [
      { id: 'pan_done-user-1', kind: 'note', text: '以 025A 实测为准，不要脱离文件自由心证。', createdAt: NOW - 200000, deliveredRound: 1 },
      { id: 'pan_done-user-2', kind: 'ask', targetSeat: 'codex', text: 'Codex，文件第 3 节原文给一下？', createdAt: NOW - 150000, deliveredRound: 2 },
    ],
    verdict: {
      summary: '核心结论：管理费按人材机比例计取，依据为文件第 3 节。',
      recommendation: '按 025A 实测口径执行，后续项目沿用。',
      coverage: [
        { criterion: '口径可执行', status: 'addressed', note: '三席一致确认' },
        { criterion: '有文件依据', status: 'addressed', note: '第 3 节' },
      ],
      issueReviews: [
        { issueId: 'issue-x-r1-1', outcome: 'resolved', reason: '第 3 节确证' },
        { issueId: 'issue-x-r2-1', outcome: 'resolved', reason: '引用条款号' },
      ],
      proposedActions: [{ id: 'a1', action: '更新取费底稿', rationale: '口径统一', dependsOn: '无', acceptanceEvidence: '底稿 diff', suggestedOwner: '用户', risk: '低' }],
      risks: ['后续若文件改版需重议'], disagreements: [], conditions: ['文件第 3 节继续有效'], evidenceNotes: [],
      partial: false, createdAt: NOW - 5000,
    },
    signoff: null, gateReason: '', error: '', live: {}, pendingQuestion: null,
    failedRuns: [
      { id: 'fail-codex-r2', seatId: 'codex', seatName: 'Codex', round: 2, phase: 'discussion', startedAt: NOW - 280000, finishedAt: NOW - 276000, durationMs: 4000, error: '瞬时空回复，自动重试一次', trace: [
        { id: 'run', type: 'run', status: 'failed', label: '本轮执行失败', detail: '瞬时空回复，自动重试一次', at: NOW - 280000, elapsedMs: 0, updatedAt: NOW - 276000, durationMs: 4000 },
        { id: 'tool:verify-0', type: 'tool', kind: 'read', status: 'failed', label: 'Read: 取费文件.md', detail: '引擎尚未返回内容', at: NOW - 279600, elapsedMs: 400, updatedAt: NOW - 278200, durationMs: 1400 },
      ] },
    ],
  },
  pan_run: {
    id: 'pan_run', title: '审计底稿勾稽方案', status: 'running', createdAt: NOW - 3600000, gatePending: true, gateReason: '主席判定阻塞：勾稽依据未核验',
    config: { ...CFG, workspaceId: '', workspaceTitle: '' }, warnings: ['Zcode 瞬时失败，自动重试一次（空回复）'],
    brief: { topic: '审计底稿勾稽方案', context: '', successCriteria: '', materials: [] },
    contributions: [C('pan_run-codex-r1-1', 'codex', 'Codex', 1, 'opening', '先做底稿间金额勾稽表。\n\n置信度: 已核验', { usage: { steps: 1, inputTokens: 3000, cacheReadTokens: 0, outputTokens: 500 }, durationMs: 30000 })],
    issues: [], notes: [], verdict: null, signoff: null, error: '',
    live: { codex: {
      startedAt: NOW - 20000, updatedAt: NOW - 1000, round: 2, phase: 'Read: 科目余额表.xlsx', phaseCode: 'discussion', purpose: 'discussion', buffer: '我认底稿的勾稽口径要按科目余额表先行——',
      trace: [
        { id: 'run', type: 'run', status: 'running', label: '补充讨论', detail: '第 2 轮', at: NOW - 20000, elapsedMs: 0, updatedAt: NOW - 20000, durationMs: 0 },
        { id: 'engine', type: 'engine', status: 'completed', label: 'Codex 引擎启动', detail: '续接会话', at: NOW - 19900, elapsedMs: 100, updatedAt: NOW - 19300, durationMs: 600 },
        { id: 'tool:read-balance', type: 'tool', kind: 'read', status: 'running', label: 'Read: 科目余额表.xlsx', detail: '正在核对期末余额与明细', at: NOW - 5000, elapsedMs: 15000, updatedAt: NOW - 1000, durationMs: 0 },
        { id: 'output', type: 'output', status: 'running', label: '模型开始收声', detail: '模型正在生成可见陈词', at: NOW - 3000, elapsedMs: 17000, updatedAt: NOW - 3000, durationMs: 0 },
      ],
    } }, pendingQuestion: null,
  },
  pan_int: {
    id: 'pan_int', title: '清单重编分歧场', status: 'interrupted', createdAt: NOW - 7200000, gatePending: false,
    // 旧场次带轮数上限：非 0 值只作兜底线安全轮数，面板照常渲染
    config: { ...CFG, rounds: 4, pauseEachRound: false, untilConsensus: false, workspaceId: '', workspaceTitle: '' }, warnings: ['宿主重启中断：未观测到收声，已保留此前发言，可 resume 续跑'],
    brief: { topic: '清单重编分歧场', context: '', successCriteria: '', materials: [] },
    contributions: [C('pan_int-zcode-r1-1', 'zcode', 'Zcode', 1, 'opening', '重编应保留原清单结构。', {})],
    issues: [{ id: 'issue-y-r1-1', round: 1, seatId: 'zcode', seatName: 'Zcode', origin: 'residual', summary: '结构保留是否包含措施费', status: 'open', blocking: true, verification: '对照 1216 清单第 2 章', flipCondition: '措施费随结构走即闭合' }],
    notes: [], verdict: null, signoff: null,
    error: '宿主重启中断：未观测到收声，已保留此前发言，可 resume 续跑', gateReason: '', live: {}, pendingQuestion: null,
  },
  pan_new: {
    id: 'pan_new', title: '新场', status: 'briefing', createdAt: NOW, gatePending: false, config: { rounds: 0, seats: ['codex'], mode: 'roundtable', path: 'independent' },
    brief: { topic: '新场' }, contributions: [], issues: [], notes: [], verdict: null, signoff: null, error: '', gateReason: '', live: {}, pendingQuestion: null, warnings: [],
  },
}

const ROWS = Object.values(SESSIONS).filter((s) => s.id !== 'pan_new').map((s) => ({
  id: s.id, title: s.title, status: s.status, createdAt: s.createdAt, rounds: s.config.rounds, seats: s.config.seats,
  workspaceId: s.config.workspaceId || '', workspaceTitle: s.config.workspaceTitle || '',
  contributions: s.contributions.length, openIssues: (s.issues || []).filter((i) => i.status === 'open').length,
  hasVerdict: Boolean(s.verdict), signedOff: Boolean(s.signoff),
}))

const REPLY_EXTRA = {
  pan_done: {
    suggestedNextRound: 3,
    stop: { round: 2, untilConsensus: true, consensusReached: false, didRemaining: 1, didLabels: ['issue-x-r1-1'], hint: '未达全员一致；存在 1 个未消费的可执行核验动作（issue-x-r1-1）——继续讨论有依据' },
    chairReceipts: [{ round: 2, seatId: 'codex', seatName: 'Codex', instruction: '核验取费文件第 3 节后重申口径', status: 'spoke', statusLabel: '已发言（未证明完成）', contributionId: 'pan_done-codex-r2-1' }],
  },
  pan_run: {
    suggestedNextRound: 2,
    stop: { round: 1, untilConsensus: true, consensusReached: false, didRemaining: 1, didLabels: ['issue-y-r1-1'], hint: '未达全员一致；存在 1 个未消费的可执行核验动作——继续讨论有依据' },
    chairReceipts: [{ round: 2, seatId: 'zcode', seatName: 'Zcode', instruction: '按科目余额表先行', status: 'pending', statusLabel: '未到轮' }],
  },
  pan_int: { suggestedNextRound: 2, stop: null, chairReceipts: [] },
}

const settle = (ctx, ms = 40) => ctx.act(async () => { await ctx.sleep(ms) })

export default {
  id: 'gaea-pantheon',
  uiWorkspace: (state) => ({
    startSession: (workspaceId, options) => {
      state.nativeSessionStarts = [...(state.nativeSessionStarts || []), { workspaceId, options }]
    },
    createNamed: async (opts) => {
      state.createdSessions = [...(state.createdSessions || []), opts]
      return 'sess-pantheon-smoke'
    },
    openSession: async (id) => { state.openedSession = id },
    workspaces: {
      list: {
        getSnapshot: () => ({
          items: [
            { workspaceId: 'ws-core', title: '2631太化南厂', path: 'C:/AI/Gaea/work/core' },
            { workspaceId: 'ws-lab', title: 'Gaea 试验场', path: 'C:/AI/Gaea/work/lab' },
          ],
        }),
      },
    },
  }),
  stubs: (React) => ({
    // MarkdownText 出成 <pre>：断言看得到交给它的正文（真包在浏览器里验）
    MarkdownText: (props) => React.createElement('pre', { 'data-stub': 'MarkdownText' }, props.text),
    Input: React.forwardRef(function StubInput(props, ref) {
      return React.createElement('input', {
        ref, 'data-stub': 'Input', value: props.value == null ? '' : String(props.value),
        placeholder: props.placeholder, onChange: (e) => props.onChange && props.onChange(e),
      })
    }),
    Checkbox: React.forwardRef(function StubCheckbox(props, ref) {
      return React.createElement('label', { ref, 'data-stub': 'Checkbox', style: { display: 'inline-flex', gap: 4, alignItems: 'center' } },
        React.createElement('input', { type: 'checkbox', checked: !!props.checked, onChange: (e) => props.onChange && props.onChange(e.target.checked) }),
        String(props.label || ''))
    }),
    SegmentedTabs: React.forwardRef(function StubTabs(props, ref) {
      return React.createElement('div', { ref, 'data-stub': 'SegmentedTabs', role: 'tablist' },
        (props.items || []).map((it) => React.createElement('button', {
          key: it.value, type: 'button', 'data-testid': it.id, onClick: () => props.onChange && props.onChange(it.value),
        }, it.label)))
    }),
    StateDot: (props) => React.createElement('i', { 'data-stub': 'StateDot', 'data-state': String(props.state || '') }),
    Tag: (props) => React.createElement('span', { 'data-stub': 'Tag' }, props.children == null ? null : props.children),
  }),
  respond(route, body, state) {
    if (route !== ROUTE) return
    const ep = body && body.endpoint
    const p = (body && body.payload) || {}
    if (ep === 'inventory') {
      if (state.failInventory) return { ok: false, error: { code: 'internal', message: '档案目录打不开' } }
      return ok({ dataRoot: 'C:/AI/Gaea/home/storages/gaea-pantheon', sessions: ROWS, seats: SEATS })
    }
    if (ep === 'get') {
      const id = String(p.id || '')
      let s = SESSIONS[id] || SESSIONS.pan_new
      // 后端自驱：建档即开场——start 之后 pan_new 转议事中
      if (id === 'pan_new' && (state.starts || []).length) s = { ...s, status: 'running' }
      let cur = id === 'pan_int' && state.resumed ? { ...s, status: 'running', error: '' } : s
      // 用户豁免共识门后，宿主在场次配置上落 untilConsensusWaived
      if (state.waivedIds && state.waivedIds.includes(id)) cur = { ...cur, config: { ...cur.config, untilConsensusWaived: true, untilConsensusWaivedBy: '用户豁免' } }
      // 同室续议冒烟（pantheon-v5 的 continued 变体）：宿主给已收口的父场写 continuedBy，续议场次带 parentId
      if (state.continued && id === 'pan_done') cur = { ...cur, continuedBy: 'pan_cont' }
      if (state.continued && id === 'pan_cont') cur = { ...SESSIONS.pan_done, id: 'pan_cont', title: '下一步优化迭代方向', parentId: 'pan_done', status: 'running' }
      return ok({ session: { ...cur }, ...(REPLY_EXTRA[id] || { suggestedNextRound: 1, stop: null, chairReceipts: [] }) })
    }
    if (ep === 'start') {
      state.starts = [...(state.starts || []), p]
      // 后端自驱编排（2026-12-18）：建档即开场——宿主 run 循环服务端开跑
      return ok({ session: { ...SESSIONS.pan_new, status: 'running' } })
    }
    if (ep === 'prepareSeat') {
      state.prepareSeats = [...(state.prepareSeats || []), p]
      return ok({
        rootSessionId: 'session-root-smoke',
        childSessionId: 'child-' + String(p.seatId || 'seat') + '-smoke',
        mode: 'continuable',
        seatId: p.seatId,
        reused: false,
      })
    }
    if (ep === 'prepareRoom') {
      state.preparedRooms = [...(state.preparedRooms || []), p]
      return ok({ rootSessionId: 'session-root-smoke', session: SESSIONS.pan_done })
    }
    if (ep === 'syncWorkspaceRooms') {
      state.syncWorkspaceRooms = true
      return ok({ attached: [{ id: 'pan_done', rootSessionId: 'session-root-smoke', workspaceId: 'ws-core' }], skipped: [] })
    }
    if (ep === 'room') {
      return ok({ session: { ...SESSIONS.pan_done }, suggestedNextRound: 3, stop: null, chairReceipts: [] })
    }
    if (ep === 'resume') { state.resumed = true; return ok({ ok: true, session: { ...SESSIONS.pan_int, status: 'running', error: '' }, suggestedNextRound: 2 }) }
    if (ep === 'note') { state.notes = [...(state.notes || []), p]; return ok({ id: 'n1', kind: p.kind }) }
    if (ep === 'signoff') { state.signoff = p; return ok({ signoff: { at: NOW, note: p.note || '', verdictSha256: 'a'.repeat(64) } }) }
    if (ep === 'waive') { state.waivedIds = [...(state.waivedIds || []), String(p.id || '')]; return ok({ ok: true }) }
    if (ep === 'complete') { state.complete = p; return ok({ ok: true, status: 'completed', partial: p.waive === true }) }
    if (ep === 'export') return p.format === 'json' ? ok({ json: {} }) : ok({ markdown: '# 纪要' })
    if (ep === 'cancel' || ep === 'remove') return ok({ ok: true })
  },
  // 经典 V4 面板（PantheonPanel / SessionView）2026-12-18 起不再挂载，它那套点页签 / 填表的
  // 步骤随之下线；本文件此后只作 V5 场景（pantheon-v5.mjs）的夹具。error 变体的种子态
  // 仍由 V5 场景复用（档案目录打不开 → 如实报错）。
  variants: {
    error: { seedState: { failInventory: true } },
  },
}
