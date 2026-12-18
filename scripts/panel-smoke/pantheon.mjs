// pantheon.mjs — 众神殿面板冒烟：名册与列表（筛选/搜索/中断徽章）、场次详情四页签
// （纪要=结构化 Verdict/台账审计缺项/回执/席位账/直播时间线+用户插话卡）、续跑、
// 开议题表单（多行材料 + untilConsensus 进 start payload）；变体 live=运行中场次
//（停机信号/决策门/直播缓冲/轮分节），error=数据面不可用如实报错。
const ROUTE = '/api/gaea-pantheon'
const ok = (value) => ({ value })
const NOW = Date.now()

const SEATS = [
  { id: 'codex', name: 'Codex', title: '', model: 'deepseek-v3', channel: 'codex', available: true, detail: 'codex 0.5.0' },
  { id: 'gaea', name: 'Gaea', title: '', model: 'deepseek-v3', channel: 'subagent', available: true, detail: '叶子预设子代理' },
  { id: 'grok', name: 'Grok', title: '', model: 'grok-4', channel: 'grok', available: false, reason: '引擎未找到' },
  { id: 'zcode', name: 'Zcode', title: '', model: 'glm-5.3-flash', channel: 'zcode', available: true, detail: 'GLM 直连' },
]

const CFG = { rounds: 4, seats: ['codex', 'gaea', 'grok', 'zcode'], mode: 'roundtable', path: 'round_robin', budgetMinutes: 30, pauseEachRound: true, untilConsensus: true }

const C = (id, seatId, seatName, round, phase, content, extra = {}) => ({
  id, phase, round, seatId, seatName, content, protocol: extra.protocol || {}, createdAt: NOW - 300000 + round * 1000,
  usage: extra.usage ?? null, ...extra,
})

const SESSIONS = {
  pan_done: {
    id: 'pan_done', title: '造价取费口径之争', status: 'completed', createdAt: NOW - 86400000, gatePending: false,
    config: CFG, warnings: ['第 1 轮主席信封解析失败，已降级为普通小结', 'Codex 第 2 轮从「仍有分歧」翻转为「一致」，但正文未引用说服它的证据（贡献 ID）——按从众嫌疑记录'],
    brief: { topic: '造价取费口径之争', successCriteria: '口径可执行\n有文件依据', context: '', materials: [{ name: '文件', content: 'xx' }] },
    contributions: [
      C('pan_done-codex-r1-1', 'codex', 'Codex', 1, 'opening', '管理费按人材机比例计取。\n\n剩余分歧: Gaea 席的口径缺文件依据', { usage: { steps: 2, inputTokens: 5200, cacheReadTokens: 3968, outputTokens: 890 }, durationMs: 60000 }),
      C('pan_done-gaea-r1-1', 'gaea', 'Gaea', 1, 'opening', '应以 025A 实测口径为准。\n\n共识状态: 仍有分歧', {}),
      C('pan_done-chairman-r2-1', 'chairman', '主席', 2, 'moderation', '双方差距已收窄到一处：是否需要文件级依据。\n\n共识状态: 仍有分歧', {
        chairAssignments: [{ agentId: 'codex', instruction: '核验取费文件第 3 节后重申口径' }], chairAlignment: 'on-track',
      }),
      C('pan_done-codex-r2-1', 'codex', 'Codex', 2, 'discussion', '第 3 节确证：管理费按人材机比例计取，人工、材料与机械使用费均进入计费基数，设备摊销不得另行重复计取。\n\n这一段用于验证共享流默认折叠：长发言在完成后先显示预览，读者可展开全文，再次点击收起；折叠只影响阅读，不改变导出、台账或终局纪要。\n\n若后续文件改版，应以新版条款号为准，并在下一场续议中重新核验取费基数与费率。\n\n共识状态: 一致', { usage: { steps: 3, inputTokens: 23680, cacheReadTokens: 20000, outputTokens: 430 }, durationMs: 60000 }),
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
  },
  pan_run: {
    id: 'pan_run', title: '审计底稿勾稽方案', status: 'running', createdAt: NOW - 3600000, gatePending: true, gateReason: '主席判定阻塞：勾稽依据未核验',
    config: CFG, warnings: ['Zcode 瞬时失败，自动重试一次（空回复）'],
    brief: { topic: '审计底稿勾稽方案', context: '', successCriteria: '', materials: [] },
    contributions: [C('pan_run-codex-r1-1', 'codex', 'Codex', 1, 'opening', '先做底稿间金额勾稽表。\n\n置信度: 已核验', { usage: { steps: 1, inputTokens: 3000, cacheReadTokens: 0, outputTokens: 500 }, durationMs: 30000 })],
    issues: [], notes: [], verdict: null, signoff: null, error: '',
    live: { codex: { startedAt: NOW - 20000, buffer: '我认底稿的勾稽口径要按科目余额表先行——' } }, pendingQuestion: null,
  },
  pan_int: {
    id: 'pan_int', title: '清单重编分歧场', status: 'interrupted', createdAt: NOW - 7200000, gatePending: false,
    config: { ...CFG, pauseEachRound: false, untilConsensus: false }, warnings: ['宿主重启中断：未观测到收声，已保留此前发言，可 resume 续跑'],
    brief: { topic: '清单重编分歧场', context: '', successCriteria: '', materials: [] },
    contributions: [C('pan_int-zcode-r1-1', 'zcode', 'Zcode', 1, 'opening', '重编应保留原清单结构。', {})],
    issues: [{ id: 'issue-y-r1-1', round: 1, seatId: 'zcode', seatName: 'Zcode', origin: 'residual', summary: '结构保留是否包含措施费', status: 'open', blocking: true, verification: '对照 1216 清单第 2 章', flipCondition: '措施费随结构走即闭合' }],
    notes: [], verdict: null, signoff: null,
    error: '宿主重启中断：未观测到收声，已保留此前发言，可 resume 续跑', gateReason: '', live: {}, pendingQuestion: null,
  },
  pan_new: {
    id: 'pan_new', title: '新场', status: 'briefing', createdAt: NOW, gatePending: false, config: { rounds: 4, seats: ['codex'], mode: 'roundtable', path: 'independent' },
    brief: { topic: '新场' }, contributions: [], issues: [], notes: [], verdict: null, signoff: null, error: '', gateReason: '', live: {}, pendingQuestion: null, warnings: [],
  },
}

const ROWS = Object.values(SESSIONS).filter((s) => s.id !== 'pan_new').map((s) => ({
  id: s.id, title: s.title, status: s.status, createdAt: s.createdAt, rounds: s.config.rounds, seats: s.config.seats,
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
    createNamed: async (opts) => {
      state.createdSessions = [...(state.createdSessions || []), opts]
      return 'sess-pantheon-smoke'
    },
    openSession: async () => {},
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
      const cur = id === 'pan_int' && state.resumed ? { ...s, status: 'running', error: '' } : s
      return ok({ session: { ...cur }, ...(REPLY_EXTRA[id] || { suggestedNextRound: 1, stop: null, chairReceipts: [] }) })
    }
    if (ep === 'start') {
      state.starts = [...(state.starts || []), p]
      // 后端自驱编排（2026-12-18）：建档即开场——宿主 run 循环服务端开跑
      return ok({ session: { ...SESSIONS.pan_new, status: 'running' } })
    }
    if (ep === 'resume') { state.resumed = true; return ok({ ok: true, session: { ...SESSIONS.pan_int, status: 'running', error: '' }, suggestedNextRound: 2 }) }
    if (ep === 'note') { state.notes = [...(state.notes || []), p]; return ok({ id: 'n1', kind: p.kind }) }
    if (ep === 'signoff') { state.signoff = p; return ok({ signoff: { at: NOW, note: p.note || '', verdictSha256: 'a'.repeat(64) } }) }
    if (ep === 'complete') { state.complete = p; return ok({ ok: true, status: 'completed', partial: false }) }
    if (ep === 'export') return p.format === 'json' ? ok({ json: {} }) : ok({ markdown: '# 纪要' })
    if (ep === 'cancel' || ep === 'remove') return ok({ ok: true })
  },
  variants: {
    error: {
      seedState: { failInventory: true },
      async steps({ t, qa, text }) {
        t('数据面不可用：如实报错', qa('[data-testid="gp-failed"]').length === 1 && text().includes('档案目录打不开'), text().slice(0, 200))
        t('失败态不出列表', qa('[data-testid="gp-row"]').length === 0)
      },
    },
    live: {
      async steps(ctx) {
        const { t, click, qa, byText, text } = ctx
        await settle(ctx)
        const row = byText('[data-testid="gp-row"]', '审计底稿勾稽方案')
        await click(row)
        await settle(ctx)
        t('运行中场：状态徽章', (qa('[data-testid="gp-status"]')[0]?.textContent || '') === '议事中')
        t('停机信号条：未达一致 + DID 剩余', qa('[data-testid="gp-stop"]').length === 1 && text().includes('未达全员一致') && text().includes('剩余可执行核验 1 项'), text().slice(0, 300))
        t('决策门卡：主席理由可见', qa('[data-testid="gp-gate"]').length === 1 && text().includes('勾稽依据未核验'))
        t('直播缓冲卡在播', qa('[data-testid="gp-live-buffer"]').length >= 1 && text().includes('● 发言中'))
        t('元信息带停机/停车标记', text().includes('共识停机') && text().includes('每轮停车'))
        await click(qa('[data-testid="gp-tab-ledger"]')[0])
        await settle(ctx)
        t('回执卡：未到轮', qa('[data-testid="gp-receipts"]').length === 1 && text().includes('未到轮'))
        await click(qa('[data-testid="gp-tab-live"]')[0])
        await settle(ctx)
        t('直播时间线按轮分组', qa('[data-testid="gp-round-section-1"]').length === 1 && qa('[data-testid="gp-round-section-1"]')[0].hasAttribute('open'))
        t('插话与点名两行都在', qa('[data-testid="gp-ask-seat"]').length === 1)
      },
    },
  },
  async steps(ctx) {
    const { t, click, setValue, setSelect, qa, byText, text, calls, state, act, sleep, window } = ctx
    const settle = (ms = 40) => act(async () => { await sleep(ms) })
    await settle(60)

    // ── 名册与列表 ──
    t('双区壳与欢迎主厅', !!qa('.gp-rail')[0] && !!qa('.gp-main')[0] && qa('[data-testid="gp-welcome"]').length === 1)
    t('名册四席', qa('[data-testid="gp-seat"]').length === 4, text().slice(0, 200))
    t('不可用席如实标注', text().includes('引擎未找到'))
    t('列表三场', qa('[data-testid="gp-row"]').length === 3, String(qa('[data-testid="gp-row"]').length))
    t('「全部」筛选计数真实', (qa('[data-testid="gp-filter-all"]')[0]?.textContent || '').includes('3'))
    await click(qa('[data-testid="gp-rail-toggle"]')[0])
    await settle()
    t('档案栏可折叠为图标轨并记住状态', qa('.gp-root.is-rail-collapsed').length === 1 && qa('.gp-rail.is-collapsed').length === 1 && qa('[data-testid="gp-rail-shortcut"]').length === 1 && localStorage.getItem('gaea.pantheon.rail-collapsed.v1') === '1')
    t('折叠后历史快捷仍给场次数', (qa('[data-testid="gp-rail-shortcut"]')[0]?.textContent || '').includes('3'))
    await click(qa('[data-testid="gp-rail-shortcut"]')[0])
    await settle()
    t('折叠档案可一键展开', qa('.gp-root.is-rail-collapsed').length === 0 && qa('[data-testid="gp-row"]').length === 3 && localStorage.getItem('gaea.pantheon.rail-collapsed.v1') === '0')
    t('中断场有「可续跑」徽章', text().includes('中断') && text().includes('可续跑'))
    await click(byText('button', '中断'))
    await settle()
    t('筛选「中断」只剩一场', qa('[data-testid="gp-row"]').length === 1 && text().includes('清单重编分歧场'))
    await click(byText('button', '全部'))
    await settle()

    // ── 搜索 ──
    const search = qa('[data-testid="gp-search"]')[0]
    await setValue(search, '勾稽')
    await settle()
    t('搜索过滤', qa('[data-testid="gp-row"]').length === 1 && text().includes('审计底稿勾稽方案'))
    await setValue(search, '')
    await settle()

    // ── 议题删除（档案栏行悬停钮，2026-12-18）──
    window.confirm = () => false
    await click(qa('[data-testid="gp-row-del"]')[0])
    await settle(60)
    t('删除需确认：confirm 拒绝则不清档', calls.filter((c) => c.body && c.body.endpoint === 'remove').length === 0)
    window.confirm = () => true
    await click(qa('[data-testid="gp-row-del"]')[0])
    await settle(60)
    t('删除确认后调 remove（宿主先终止在途循环再清档）', calls.filter((c) => c.body && c.body.endpoint === 'remove').length === 1)

    // ── 中断场续跑 ──
    await click(byText('[data-testid="gp-row"]', '清单重编分歧场'))
    await settle()
    t('中断场错误横幅', (qa('[data-testid="gp-session-error"]').length === 1 && text().includes('宿主重启中断')))
    const resumeBtn = byText('button', '续跑本场')
    t('续跑按钮在', !!resumeBtn)
    await click(resumeBtn)
    await settle(80)
    t('resume 调用发生', (calls.some((c) => c.body && c.body.endpoint === 'resume')))
    t('续跑后转议事中', state.resumed && (qa('[data-testid="gp-status"]')[0]?.textContent || '') === '议事中')
    await click(qa('[data-testid="gp-tab-ledger"]')[0])
    await settle()
    t('台账审计字段在（中断场，翻到台账页签）', text().includes('对照 1216 清单第 2 章') && text().includes('未提供，下一轮需补齐'), text().slice(0, 400))
    await click(qa('[data-testid="gp-tab-live"]')[0])
    await settle()
    await click(byText('button', '← 议题列表'))
    await settle()

    // ── 收口场：四页签 ──
    await click(byText('[data-testid="gp-row"]', '造价取费口径之争'))
    await settle(60)
    t('收口场默认进纪要页签', qa('[data-testid="gp-panel-minutes"]').length === 1)
    t('结构化 Verdict：summary', (qa('[data-testid="gp-verdict-summary"]')[0]?.textContent || '').includes('核心结论'))
    t('覆盖度逐条', qa('[data-testid="gp-coverage"]').length === 1 && text().includes('已覆盖'))
    t('行动提案在', text().includes('行动提案') && text().includes('更新取费底稿'))
    t('签注输入在（未签注）', qa('[data-testid="gp-signoff"]').length === 1)
    t('审计警示折叠条', (qa('[data-testid="gp-warnings"]')[0]?.textContent || '').includes('审计与警示（2'))
    await click(qa('[data-testid="gp-tab-ledger"]')[0])
    await settle()
    t('台账两条', qa('[data-testid="gp-issue"]').length === 2, String(qa('[data-testid="gp-issue"]').length))
    t('open 条目缺项如实标注', qa('[data-testid="gp-issue"]')[0].textContent.includes('未提供，下一轮需补齐'))
    t('resolved 条目显示闭合依据', text().includes('已闭合：Codex 第 2 轮引用第 3 节'))
    t('派工回执：诚实口径', qa('[data-testid="gp-receipts"]').length === 1 && text().includes('已发言（未证明完成）'))
    t('回执免责小字', text().includes('不证明指令被执行'))
    await click(qa('[data-testid="gp-tab-seats"]')[0])
    await settle()
    t('席位卡（含主席）', qa('[data-testid="gp-seatcard"]').length >= 3, String(qa('[data-testid="gp-seatcard"]').length))
    t('席位 token 账与用时', text().includes('累计 2 分 0 秒'))
    const seatCard = qa('[data-testid="gp-seatcard"]')[0]
    t('席位卡整卡是单一交互目标', seatCard.getAttribute('role') === 'button' && seatCard.tabIndex === 0 && !seatCard.querySelector('button, details, summary'))

    // ── 席位详情抽屉（席位卡进）：观点/轨迹/上下文 ──
    await click(seatCard.querySelector('.gp-seat-card-preview'))
    await settle()
    t('点击卡片正文也打开席位抽屉（三页签，视口浮层）', qa('[data-testid="gp-drawer"]').length === 1 && qa('[data-testid="gp-dtab-views"]').length === 1 && qa('[data-testid="gp-drawer"]')[0].closest('.gp-main') === null)
    await click(qa('[data-testid="gp-dtab-ctx"]')[0])
    await settle()
    t('上下文逐轮账目表', qa('[data-testid="gp-ctx-table"]').length === 1 && qa('[data-testid="gp-ctx-row"]').length >= 2, String(qa('[data-testid="gp-ctx-row"]').length))
    t('缓存率在', (qa('[data-testid="gp-drawer"]')[0]?.textContent || '').includes('缓存率'))
    await click(qa('button[aria-label="关闭席位详情"]')[0])
    await settle()
    t('抽屉可关', qa('[data-testid="gp-drawer"]').length === 0)

    // ── 圆桌图（拓扑） ──
    await click(qa('[data-testid="gp-tab-map"]')[0])
    await settle()
    t('拓扑：hub + 席位节点', qa('[data-testid="gp-topo-hub"]').length === 1 && qa('[data-testid="gp-topo-node"]').length >= 4, String(qa('[data-testid="gp-topo-node"]').length))
    await click(qa('[data-testid="gp-topo-node"]')[0])
    await settle()
    t('拓扑节点点开抽屉', qa('[data-testid="gp-drawer"]').length === 1)
    await click(qa('button[aria-label="关闭席位详情"]')[0])
    await settle()
    t('抽屉再关', qa('[data-testid="gp-drawer"]').length === 0)

    await click(qa('[data-testid="gp-tab-live"]')[0])
    await settle()
    t('用户插话/点名历史卡', qa('[data-testid="gp-user-note"]').length === 2 && text().includes('你点名问 Codex'))
    const round1 = qa('[data-testid="gp-round-section-1"]')[0]
    const round2 = qa('[data-testid="gp-round-section-2"]')[0]
    t('时间线按轮折叠且默认只开最新轮', !!round1 && !!round2 && round2.hasAttribute('open') && !round1.hasAttribute('open'))
    const fold = round2.querySelector('[data-testid="gp-contribution-fold"]')
    t('长发言默认折叠并保留预览', !!fold && fold.getAttribute('aria-expanded') === 'false')
    await click(fold)
    await settle()
    t('长发言可展开再收起', fold.getAttribute('aria-expanded') === 'true' && fold.textContent.includes('收起'))
    await click(round1.querySelector('summary'))
    await settle()
    t('历史轮次可展开', round1.hasAttribute('open'))
    await click(round1.querySelector('summary'))
    await settle()
    t('历史轮次可再次收起', !round1.hasAttribute('open'))
    await click(byText('button', '← 议题列表'))
    await settle()

    // ── 开议题：多行材料 + untilConsensus ──
    window.localStorage.setItem('gaea.board-workspaces.v1', JSON.stringify({ assignments: { 'ws-core': ['众神殿'] } }))
    await click(byText('button', '开议题'))
    await settle()
    t('工作空间条 + 双主面板整页结构', qa('[data-testid="gp-composer"] .gp-workspace-bar').length === 1 && qa('[data-testid="gp-composer"] .gp-composer-layout > .gp-paper').length === 2)
    t('补充简报与停车闸门直接展开', qa('[data-testid="gp-brief-section"]').length === 1 && qa('[data-testid="gp-brief-guards"]').length === 1 && text().includes('背景与约束') && text().includes('补充议题简报') && text().includes('停车与收口'))
    t('面板之后的底栏带配置摘要', qa('[data-testid="gp-compose-footer"]').length === 1 && (qa('[data-testid="gp-compose-footer"]')[0].textContent || '').includes('主席 Codex'))
    const wsSelect = qa('[data-testid="gp-workspace"]')[0]
    const chairSelect = qa('[data-testid="gp-chairman"]')[0]
    t('工作空间可选且默认带众神殿赋牌', wsSelect.options.length === 2 && wsSelect.value === 'ws-core' && wsSelect.options[0].textContent.includes('众神殿'))
    t('主席可从参会席位选择', chairSelect.options.length === 4 && ['codex', 'gaea', 'grok', 'zcode'].every((id) => [...chairSelect.options].some((o) => o.value === id)))
    await setSelect(wsSelect, 'ws-lab')
    await setSelect(chairSelect, 'grok')
    await click(qa('[data-testid="gp-order-up-grok"]')[0])
    await settle()
    const orderedIds = qa('[data-testid="gp-order-list"] > li').map((el) => el.getAttribute('data-testid'))
    t('发言顺序可上移下移', orderedIds.join(',') === 'gp-order-codex,gp-order-grok,gp-order-gaea,gp-order-zcode', orderedIds.join(','))
    const titleInput = qa('[data-testid="gp-topic"]')[0]
    t('议题使用多行文本框', titleInput && titleInput.tagName === 'TEXTAREA' && titleInput.rows === 3)
    await setValue(titleInput, '冒烟新场')
    const textareas = qa('textarea')
    t('议题与补充简报共四口多行输入', textareas.length === 4, String(textareas.length))
    await setValue(qa('[data-testid="gp-context"]')[0], '背景一\n背景二')
    await setValue(qa('#gp-materials')[0], '名：底稿\n第一段\n---\n第二段')
    const ck = qa('[data-stub="Checkbox"] input')
    const until = ck.find((el) => el.closest('[data-stub="Checkbox"]').textContent.includes('共识停机'))
    await click(until)
    await settle()
    await click(byText('button', '建档并开场'))
    await settle(80)
    const startCall = calls.find((c) => c.body && c.body.endpoint === 'start')
    t('start 调用发生', !!startCall)
    t('start payload：多行背景 / 材料分块 / untilConsensus', !!startCall && startCall.body.payload.context === '背景一\n背景二'
      && startCall.body.payload.materials.length === 2 && startCall.body.payload.materials[0].name === '底稿'
      && startCall.body.payload.untilConsensus === true, JSON.stringify(startCall && startCall.body.payload))
    t('start payload：顺序、主席与工作空间', !!startCall && startCall.body.payload.seats.join(',') === 'codex,grok,gaea,zcode'
      && startCall.body.payload.chairman === 'grok' && startCall.body.payload.workspaceId === 'ws-lab'
      && startCall.body.payload.workspaceTitle === 'Gaea 试验场', JSON.stringify(startCall && startCall.body.payload))
    t('后端自驱：建档不再建主席会话（起会话链已撤）', (state.createdSessions || []).length === 0)
    t('建档后进详情（建档即开场，转议事中）', qa('[data-testid="gp-status"]')[0]?.textContent === '议事中')
  },
}
