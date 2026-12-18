// gaea-pantheon 宿主半边 —— 众神殿（挂一级导轨「众神殿」）。
//
// 双激活（gaea-dream 同款，config.face 分流）：
//   根级（本 patch 行）  → 面板 RPC：connection.fetch.register('/api/gaea-pantheon')，
//                          {endpoint, payload} 契约（gaea-memory/gaea-toolbox 同款）。
//   预设会话工具面      → preset-pantheon 插件清单行 `- name: gaea-pantheon /
//                          config: { face: tool }`：注册 pantheon_* 工具族（主席会话
//                          编排用）。tools 是 agent 作用域服务，根级拿不到，反向亦然。
// 两面共用进程级单例（模块级 service）：进行中席位直播流、档案缓存两边同源。
//
// 编排口径（2026-12-16 拍板）：主席 = preset-pantheon 模型驱动会话，按议事协议
// 用工具推进轮次；本插件只做确定性的事——协议行解析、档案落盘、CLI 席 spawn
// 与提示词组装（契约不靠模型复述）。语义层蒸馏自 V4 internal/pantheon（2026-12-16）。
//
// 停机与审批：席位 NEEDS INPUT 由协议解析捕获（会话转 waiting_input，主席转呈
// 用户）；审批走 DSH 原生机制。V4 的宿主级决策门/互盲强制不做（模型驱动近似）。

import path from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { openStore } from './pantheon/store.js'
import { extractProtocol, residualBlocks, normalizeResponseVerdict } from './pantheon/protocol.js'
import { runSeatRound } from './pantheon/runner.js'
import { probeAllSeats, probeSeat, seatDef } from './pantheon/seats.js'
import { assembleSeatPrompt, MODERATION_FORMAT, VERDICT_SCHEMA_HINT } from './pantheon/brief.js'

export const name = 'gaea-pantheon'

const ID = 'gaea-pantheon'
const ROUTE = '/api/gaea-pantheon'

// 进程级单例：根级面与预设面同进程共享（gaea-dream 作业位同思路）。
const services = new Map()

function serviceFor(ctx) {
  const home = String(process.env.DSH_HOME || '').trim()
  if (!home) throw new Error('DSH_HOME 未设置：众神殿档案没有落点')
  if (services.has(home)) return services.get(home)
  const svc = createService({ home })
  services.set(home, svc)
  return svc
}

/**
 * 众神殿服务：档案 + 席位执行 + 台账/停机语义。测试可直连 createService。
 */
export function createService({ home }) {
  const dataRoot = path.join(home, 'storages', 'gaea-pantheon')
  const store = openStore(dataRoot)
  const running = new Map() // sessionId → AbortController（面板终止用）

  // ── 记录贡献（协议解析 + 台账自动开条 + 停机捕获）──

  function recordContribution(session, o) {
    const seatId = String(o.seatId || '').trim() || 'unknown'
    const def = seatDef(seatId)
    const seatName = seatId === 'chairman' ? '主席' : (def?.name || seatId)
    const round = Math.max(1, Math.round(Number(o.round) || 1))
    const phase = ['opening', 'discussion', 'moderation'].includes(o.phase) ? o.phase : 'discussion'
    const raw = String(o.content || '')
    if (!raw.trim()) throw new Error('贡献正文为空')
    const { protocol, cleaned } = extractProtocol(raw)
    const seq = store.nextSeq(session, seatId, round)
    const contribution = {
      id: store.newContributionId(session, seatId, round, seq),
      phase, round, seatId, seatName,
      content: cleaned || raw.trim(),
      protocol,
      createdAt: Date.now(),
      usage: o.usage || null,
      engineSessionId: o.engineSessionId || '',
      durationMs: o.durationMs || 0,
      error: o.error || '',
    }
      session.contributions.push(contribution)
      // 发言全文归档（V4 transcript.go 对应物）：提示词里的「全文见文件 <路径>」
      // 是真路径，席位用文件工具回读原文（转述纪律的幻觉防线）。
      contribution.archiveFile = store.archiveContribution(session, contribution) || ''

    // 台账自动开条（V4：质疑开条与剩余分歧开条共用一账）
    const seqIssue = () => store.newIssueId(session, round, (session.issues || []).length + 1)
    if (phase !== 'moderation' && residualBlocks(protocol.residual)) {
      const dup = session.issues.some((i) => i.status === 'open' && i.origin === 'residual' && i.seatId === seatId && i.summary === protocol.residual)
      if (!dup) session.issues.push({
        id: seqIssue(), round, seatId, seatName, origin: 'residual',
        summary: protocol.residual, evidence: protocol.residualEvidence,
        flipCondition: protocol.residualFlipCondition, verification: protocol.residualVerification,
        targetContributionId: protocol.residualAgainst, status: 'open',
      })
    }
    if (protocol.discussionAct === 'challenge' && protocol.targetContributionId) {
      const dup = session.issues.some((i) => i.status === 'open' && i.targetContributionId === protocol.targetContributionId && i.challengedClaim === protocol.challengedClaim)
      if (!dup) session.issues.push({
        id: seqIssue(), round, seatId, seatName, origin: 'challenge',
        summary: protocol.challengedClaim || '（质疑未给被挑战命题——按原话处理）',
        evidence: protocol.evidenceHandle,
        targetContributionId: protocol.targetContributionId,
        challengedClaim: protocol.challengedClaim,
        status: 'open',
      })
    }

    // 停机捕获：NEEDS INPUT → 整场等用户（主席转呈）
    if (protocol.needsInput) {
      session.pendingQuestion = {
        questionId: 'q-' + contribution.id,
        contributionId: contribution.id, seatId, seatName,
        question: protocol.needsInput.question,
        default: protocol.needsInput.default || '',
        origin: 'seat', createdAt: Date.now(),
      }
      session.status = 'waiting_input'
    } else if (session.status === 'waiting_input' && !session.pendingQuestion) {
      session.status = 'running'
    }
    // 决策门（pauseEachRound）：主席小结落档即停车待放行
    if (phase === 'moderation' && session.config.pauseEachRound && o.gate !== false && !protocol.needsInput) {
      session.gatePending = true
      session.status = 'paused'
    }
    delete session.live[seatId]
    if (seatId !== 'chairman' && o.engineSessionId) session.seatSessions[seatId] = o.engineSessionId
    store.save(session)
    return contribution
  }

  // ── CLI 席一轮（gaea 席走子代理，不在此执行）──

  async function runSeat(session, o) {
    const seatId = String(o.seat || o.seatId || '').trim()
    const def = seatDef(seatId)
    if (!def) throw new Error('未知席位：' + seatId)
    if (!session.config.seats.includes(seatId)) throw new Error('席位 ' + seatId + ' 不在本场名册（' + session.config.seats.join('/') + '）')
    if (def.channel === 'subagent') {
      throw new Error('Gaea 席走本会话子代理：请用 subagent 工具（agent_preset=pantheon-gaea）派活——提示词用 pantheon_brief 组装，产出再用 pantheon_record 落档。')
    }
    const round = Math.max(1, Math.round(Number(o.round) || 1))
    const phase = o.phase === 'opening' ? 'opening' : 'discussion'
    const seats = session.config.seats
    const position = Math.max(seats.indexOf(seatId), 0) + 1
    // 多轮上下文形态（V4 manager.go seatHistoryMode 选择逻辑对应物）：
    //   引擎会话续接席（codex/grok，resumeId 非空）→ delta（往轮在引擎侧，只发新增）；
    //   模型席（zcode 直连，无引擎会话）→ full（往轮全文内联，预算舍最旧）；
    //   其余（首次调用/fresh/gaea 子代理）→ gradient（梯度分发）。
    let historyMode = 'gradient'
    if (phase !== 'opening') {
      if (seatId === 'zcode') historyMode = 'full'
      else if (resumeId) historyMode = 'delta'
    }
    const prompt = assembleSeatPrompt({ seat: def, session, round, phase, position, total: seats.length, guidance: o.guidance, archiveDir: store.archiveDirOf(session.id), historyMode })
    const fresh = Boolean(o.fresh)
    const resumeId = fresh ? '' : String(session.seatSessions[seatId] || '').trim()
    if (['completed', 'cancelled'].includes(session.status)) throw new Error('本场已结束（' + session.status + '），不能再点名')
    if (session.status === 'paused') throw new Error('本场在轮间停车（决策门待放行）：请用户在面板点「放行下一轮」或说「继续」，由用户经 note kind=gate 放行后再点名')
    session.status = 'running'
    delete session.pendingQuestion
    session.live[seatId] = { startedAt: Date.now(), buffer: '' }
    store.save(session)
    const abort = new AbortController()
    running.set(session.id, abort)
    try {
      const result = await runSeatRound({
        seat: def,
        prompt,
        resumeId,
        seatWorkDir: path.join(dataRoot, 'seatwork', session.id, seatId),
        images: [],
        signal: abort.signal,
        onDelta: (live) => {
          const liveSession = store.get(session.id)
          if (!liveSession) return
          liveSession.live[seatId] = { startedAt: liveSession.live[seatId]?.startedAt || Date.now(), buffer: String(live.deltaReassembly || '').slice(-6000) }
          store.saveThrottled(liveSession)
        },
      })
      if (!result.ok) {
        const liveSession = store.get(session.id)
        if (liveSession) { delete liveSession.live[seatId]; store.save(liveSession) }
        throw new Error('席位执行失败：' + (result.error || '未知原因'))
      }
      const current = store.get(session.id)
      if (!current) throw new Error('场次档案在执行中被删除')
      const contribution = recordContribution(current, {
        seatId, round, phase,
        content: result.text,
        usage: result.usage,
        engineSessionId: result.engineSessionId || resumeId,
        durationMs: result.durationMs,
      })
      // 席位 NEEDS INPUT 落档会把会话转 waiting_input——不许盖掉（2026-12-17 冒烟
      // 抓到的真 bug：此前 CLI 席的停车从未真正生效，只有 pantheon_record 路径没这问题）。
      if (current.status !== 'waiting_input') current.status = 'running'
      store.save(current)
      return { contribution }
    } finally {
      running.delete(session.id)
    }
  }

  // ── 用户输入（插话 / 回答 NEEDS INPUT）──

  function noteAdd(session, o) {
    const text = String(o.text || '').trim()
    if (!text) throw new Error('插话/回答内容为空')
    const kind = ['answer', 'gate', 'ask'].includes(o.kind) ? o.kind : 'note'
    const id = store.newNoteId(session)
    session.notes.push({ id, kind, text, targetSeat: kind === 'ask' ? String(o.targetSeat || '').trim() : '', createdAt: Date.now() })
    if (kind === 'answer') {
      const q = session.pendingQuestion
      if (q) {
        session.notes[session.notes.length - 1].questionId = q.questionId
        session.pendingQuestion = null
      }
      if (session.status === 'waiting_input') session.status = 'running'
    }
    if (kind === 'gate') {
      // 决策门放行（pauseEachRound 模式：用户放行下一轮）
      session.gatePending = false
      if (session.status === 'paused') session.status = 'running'
    }
    store.save(session)
    return { id, kind }
  }

  // ── RPC 面（面板） ──

  async function dispatch(endpoint, payload = {}) {
    switch (endpoint) {
      case 'inventory': {
        store.flushAll()
        const [sessions, seats] = await Promise.all([store.list(), probeAllSeats()])
        return { dataRoot, sessions, seats }
      }
      case 'get': {
        const s = need(store.get(String(payload.id || '')))
        return { session: s }
      }
      case 'start': {
        const title = String(payload.title || '').trim()
        if (!title) throw new Error('议题不能为空')
        const seats = Array.isArray(payload.seats) && payload.seats.length
          ? payload.seats.map((s) => String(s)).filter((s) => seatDef(s))
          : ['codex', 'gaea', 'grok', 'zcode']
        const session = store.create({
          title,
          context: payload.context,
          successCriteria: payload.successCriteria,
          materials: Array.isArray(payload.materials) ? payload.materials.map((m) => ({ name: String(m?.name || '材料'), content: String(m?.content || '') })).filter((m) => m.content.trim()) : [],
          rounds: payload.rounds,
          seats,
          mode: payload.mode,
          path: payload.path,
          budgetMinutes: payload.budgetMinutes,
          pauseEachRound: payload.pauseEachRound,
          parentId: payload.parentId,
        })
        // 续议承接（V4 ParentSessionID 语义）：父场 Verdict 与未闭合分歧注入本场简报，
        // 口径照 V4——承接以摘要为准，不冒充继承全文。
        if (session.parentId) {
          const parent = store.get(String(session.parentId))
          if (parent) {
            const parts = []
            if (parent.verdict) {
              parts.push('【续议承接 · 父场 ' + parent.id + ' 的终局小结】')
              parts.push('核心结论：' + String(parent.verdict.summary || '').slice(0, 800))
              if (Array.isArray(parent.verdict.disagreements) && parent.verdict.disagreements.length) parts.push('保留分歧：' + parent.verdict.disagreements.slice(0, 5).join('；'))
              if (Array.isArray(parent.verdict.risks) && parent.verdict.risks.length) parts.push('风险：' + parent.verdict.risks.slice(0, 5).join('；'))
              parts.push('本场议题以上方【议题】为准，不要把父场议题误当成本场议题——父场已闭合的结论直接承接，只有点名异议时才重新论证。')
            }
            const open = (parent.issues || []).filter((i) => i.status === 'open')
            if (open.length) parts.push('【父场未闭合分歧（本场优先复核）】\n' + open.slice(0, 6).map((i) => '- ' + i.summary + (i.flipCondition ? '（翻转条件：' + i.flipCondition + '）' : '')).join('\n'))
            if (parts.length) session.brief.context = parts.join('\n\n') + '\n\n' + String(session.brief.context || '')
            store.save(session)
          } else {
            session.brief.context = '【续议承接】父场 ' + session.parentId + ' 不存在或已损坏，按全新议题处理。\n\n' + String(session.brief.context || '')
            store.save(session)
          }
        }
        return { session }
      }
      case 'cancel': {
        const s = need(store.get(String(payload.id || '')))
        running.get(s.id)?.abort()
        running.delete(s.id)
        s.status = 'cancelled'
        s.live = {}
        store.save(s)
        return { ok: true }
      }
      case 'remove': {
        const id = String(payload.id || '')
        running.get(id)?.abort()
        running.delete(id)
        return { ok: store.remove(id) }
      }
      case 'signoff': {
        const s = need(store.get(String(payload.id || '')))
        return { signoff: store.signoff(s, payload.note) }
      }
      case 'export': {
        const s = need(store.get(String(payload.id || '')))
        if (payload.format === 'json') return { json: s }
        return { markdown: store.renderResultMd(s) }
      }
      case 'note': {
        const s = need(store.get(String(payload.id || '')))
        return noteAdd(s, payload)
      }
      case 'probeSeat': {
        return { seat: await probeSeat(String(payload.id || '')) }
      }
      default:
        throw new Error('未知 endpoint: ' + String(endpoint))
    }
  }

  return {
    ID, ROUTE, dataRoot, store,
    dispatch,
    runSeat,
    recordContribution,
    noteAdd,
    probeAllSeats,
    briefOf: (session, o) => assembleSeatPrompt(o),
  }
}

// ── 预设会话工具面（主席编排工具族） ──

const TEXT_OUTPUT = {
  schema: { type: 'object', properties: { text: { type: 'string' } }, additionalProperties: false },
  render: (_args, value) => [{ type: 'text', text: String(value.text) }],
}

const j = (v) => JSON.stringify(v, null, 2)

// 场次空校验（createService 与工具面共用）。
const need = (session) => {
  if (!session) throw new Error('场次不存在或已损坏')
  return session
}

function safeRegister(ctx, name, fn) {
  try {
    fn()
  } catch (e) {
    console.error('[gaea-pantheon] tool face: register ' + name + ' FAILED: ' + String((e && e.stack) || e))
  }
}

function registerTools(ctx) {
  console.error('[gaea-pantheon] tool face: registerTools entered')
  let svc
  try {
    svc = serviceFor(ctx)
    console.error('[gaea-pantheon] tool face: service ok, dataRoot=' + svc.dataRoot)
  } catch (e) {
    console.error('[gaea-pantheon] tool face: serviceFor FAILED: ' + String((e && e.stack) || e))
    throw e
  }
  const sessionOf = (id) => {
    const s = svc.store.get(String(id || '').trim())
    if (!s) throw new Error('场次不存在：' + id + '（用 pantheon_session_list 先取有效场次）')
    return s
  }

  console.error('[gaea-pantheon] tool face: tools service present=' + (typeof ctx.tools?.register === 'function'))
  ctx.tools.register(defineTool({
    name: 'pantheon_session_list',
    description: '众神殿场次列表。主持开场必调：找 status=briefing 的最新场次（用户刚在面板开的议题）开始主持；也用于核对进行中场次的概要。',
    parameters: {
      status: { type: 'string', description: '可选，按状态过滤：briefing（待开议）/running/waiting_input/completed/cancelled。不给则全列。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const rows = svc.store.list().filter((r) => !args.status || r.status === args.status)
      return { text: rows.length ? j(rows) : '（没有场次——请用户先在众神殿面板开议题）' }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_session_get',
    description: '读一场的完整档案：议题简报、全部贡献（含协议行结构化字段）、分歧台账、用户插话、待答问题、终局小结。主持每一轮点名前必读。',
    parameters: { id: { type: 'string', description: '场次 ID（pan_…）' } },
    output: TEXT_OUTPUT,
    execute: async (args) => ({ text: j(need(sessionOf(args.id))) }),
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_seat_run',
    description: '点一名 CLI 席发言一轮（codex/grok/zcode；gaea 席除外——见工具报错指引）。提示词由宿主按议事协议确定性组装（简报+已发生的讨论+分歧台账+你的定向指令），你只提供语义参数。执行完自动落档并返回结构化贡献。同席默认续接同一引擎会话（前缀缓存友好）；fresh=true 强制全新会话。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', enum: ['codex', 'grok', 'zcode'], description: '要点名的席位。' },
      round: { type: 'number', description: '轮次（1 起）。开场轮=1（phase=opening），其后逐轮递增。' },
      phase: { type: 'string', enum: ['opening', 'discussion'], description: 'opening=开场陈述（第 1 轮并行独立开场）；discussion=讨论轮。' },
      guidance: { type: 'string', description: '可选：主席定向指令（来自你上一轮小结的私有派工），一句话，优先级高于一般议程。' },
      fresh: { type: 'boolean', description: '可选：true=不给该席续接引擎会话，全新开会（席位连续掉线/会话丢失时用）。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const { contribution } = await svc.runSeat(s, args)
      return { text: j({ ok: true, contribution }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_record',
    description: '把一段发言落档为正式贡献。两个用途：① gaea 席——你 spawn 子代理（agent_preset=pantheon-gaea，提示词用 pantheon_brief 组装）拿到产出后调它落档；② 主席自己的轮间小结（phase=moderation）调它进时间线——小结格式：\n\n' + MODERATION_FORMAT + '\n\n正文是发言全文（含协议行），宿主解析协议行、自动开分歧台账。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', description: '席位 ID：gaea（子代理产出）或 chairman（主席小结）。' },
      round: { type: 'number', description: '轮次。' },
      phase: { type: 'string', enum: ['opening', 'discussion', 'moderation'], description: 'gaea 席用 opening/discussion；主席小结用 moderation。' },
      content: { type: 'string', description: '发言全文（含协议行：收声三句/置信度/剩余分歧/讨论动作/共识状态/NEEDS INPUT）。' },
      usage: { type: 'object', additionalProperties: true, description: '可选：子代理账目 {steps,inputTokens,cacheReadTokens,outputTokens}。' },
      gate: { type: 'boolean', description: '可选（仅 moderation）：true=落档后进入轮间停车（pauseEachRound 场次），等用户在面板放行再继续下一轮；不给则按场次 config.pauseEachRound 默认停车。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      // 工具入参名是 seat，落档函数读 seatId——这里显式对齐
      const contribution = svc.recordContribution(s, { ...args, seatId: args.seat })
      return { text: j({ ok: true, contribution, status: s.status, gatePending: s.gatePending }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_brief',
    description: '组装 gaea 席的派活提示词（子代理 prompt 参数用）。按议事协议确定性拼装：身份行+研讨原则+陈词契约+简报+已发生的讨论+分歧台账+你的定向指令。**gaea 席派活必须用它**，不要自己手写席位提示词（契约靠复述会漂）。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', enum: ['gaea'], description: '恒为 gaea。' },
      round: { type: 'number', description: '轮次。' },
      phase: { type: 'string', enum: ['opening', 'discussion'], description: '同 pantheon_seat_run。' },
      guidance: { type: 'string', description: '可选：主席定向指令。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const def = seatDef('gaea')
      const seats = s.config.seats
      const prompt = assembleSeatPrompt({
        seat: def, session: s, round: Math.max(1, Math.round(Number(args.round) || 1)),
        phase: args.phase === 'opening' ? 'opening' : 'discussion',
        position: Math.max(seats.indexOf('gaea'), 0) + 1, total: seats.length,
        guidance: args.guidance,
        archiveDir: svc.store.archiveDirOf(s.id),
      })
      return { text: prompt }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_note_add',
    description: '登记用户输入进场次：kind=note 插话（用户对议事的直接评论，下一轮全体可见、必须回应）；kind=answer 回答席位的 NEEDS INPUT（登记后会话回到 running，继续点名）；kind=ask 用户点名向某席提问（targetSeat 给席位 id，该席下一轮第一段必须回答）；kind=gate 决策门放行（pauseEachRound 场次轮间停车后，用户说「继续/放行」时登记，会话回到 running）。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      text: { type: 'string', description: '用户原话（尽量照录，不加工）。' },
      kind: { type: 'string', enum: ['note', 'answer', 'ask', 'gate'], description: 'note=插话；answer=回答 NEEDS INPUT；ask=点名提问；gate=决策门放行。' },
      targetSeat: { type: 'string', description: '仅 kind=ask：被点名席位 id（codex/gaea/grok/zcode）。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      return { text: j({ ok: true, ...svc.noteAdd(s, args), status: s.status }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_ledger_set',
    description: '更新分歧台账条目状态：resolved=提出者已撤回（须翻转举证——引用贡献 ID/证据）；dissent=讨论结束仍保留（合法终态，收口不等于消灭分歧）；open=重开。回应质疑后把 verdict 一并写入。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      issueId: { type: 'string', description: '台账条目 ID（issue-…）' },
      status: { type: 'string', enum: ['open', 'resolved', 'dissent'], description: '目标状态。' },
      responseVerdict: { type: 'string', enum: ['accept', 'partial', 'reject'], description: '可选：回应结论。' },
      reason: { type: 'string', description: '可选：状态变更依据（引用贡献 ID/证据）。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const issue = s.issues.find((i) => i.id === String(args.issueId || '').trim())
      if (!issue) throw new Error('台账条目不存在：' + args.issueId)
      issue.status = String(args.status || 'open')
      if (args.responseVerdict) issue.responseVerdict = normalizeResponseVerdict(args.responseVerdict) || undefined
      if (args.reason) issue.resolutionEvidence = String(args.reason)
      if (issue.status !== 'open') issue.resolvedAt = Date.now()
      svc.store.save(s)
      return { text: j({ ok: true, issue }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_verdict',
    description: '落终局小结并闭合场次。前置：分歧台账每条都有去向（resolved/dissent/needs_verification 写进对应字段）；成功标准逐条核对进 coverage。格式按 VERDICT schema（本工具描述尾部）。落档后场次转 completed、写 results/<id>.md；用户在面板签注（SHA256 绑定本版）。\n\n' + VERDICT_SCHEMA_HINT,
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      verdict: {
        type: 'object',
        additionalProperties: true,
        description: '终局小结对象，字段与本工具描述尾部的 VERDICT schema 一致：summary/recommendation 必填字符串；conditions/disagreements/risks/evidenceNotes 为字符串数组；coverage=[{criterion,status(addressed|partial|unaddressed),note}]；issueReviews=[{issueId,outcome(resolved|retain|user_decision|needs_verification),reason,evidence}]；proposedActions=[{id,action,rationale,dependsOn,acceptanceEvidence,suggestedOwner,risk}]。',
      },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const verdict = svc.store.completeWithVerdict(s, args.verdict)
      return { text: j({ ok: true, status: s.status, verdictSha256: verdict.verdictSha256 || svc.store.verdictSha256Of(s) }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_seats',
    description: '探针：四席可用性（存在性/版本，不发模型请求）。开议前核对名册用；席位不可用时如实告知用户并可从本场撤该席（用 pantheon_session_list 看名册——撤席需用户确认）。',
    parameters: {},
    output: TEXT_OUTPUT,
    execute: async () => ({ text: j(await probeAllSeats()) }),
  }))

  console.error('[gaea-pantheon] tool face: 9 tools registered OK')
  return svc
}

// ── 根级面板 RPC 面 ──

function registerRpc(ctx) {
  const svc = serviceFor(ctx)
  const wire = (connection) => {
    if (typeof connection?.fetch?.register !== 'function') return
    connection.fetch.register({
      path: ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let body
        try {
          body = await request.json()
        } catch {
          return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: 'request body must be JSON' } }), { headers: { 'content-type': 'application/json' } })
        }
        try {
          const value = await svc.dispatch(String(body.endpoint || ''), body.payload || {})
          return new Response(JSON.stringify({ ok: true, value }), { headers: { 'content-type': 'application/json' } })
        } catch (e) {
          return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: String((e && e.message) || e) } }), { headers: { 'content-type': 'application/json' } })
        }
      },
    })
  }
  ctx.effect(() => {
    const connection = ctx.get?.('connection')
    if (connection) wire(connection)
  }, ID + ': rpc')
  // connection 晚于本插件激活：ctx.inject 挂（gaea-memory 同款）
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? (typeof cctx.get === 'function' ? cctx.get('connection') : undefined)
    if (connection) wire(connection)
  })
}

// inject 收空：双作用域激活（根级面板 + 预设会话工具面），各自面内懒 inject，
// 对侧作用域恒 pending、零副作用（gaea-dream 同款）。
export const inject = []

export function apply(ctx, config) {
  if (config && config.face === 'tool') {
    // 预设会话工具面：注册 pantheon_* 工具族（主席编排用）。
    ctx.inject(['tools'], (cctx) => {
      registerTools(cctx)
    })
    return
  }
  // 根级面板面（缺省）：RPC + 档案。
  ctx.effect(() => registerRpc(ctx), ID + ': panel rpc')
}
