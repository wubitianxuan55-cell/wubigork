// pantheon-chair.test.mjs — 众神殿「主席主驱编排（上游 Goal 驱动）」回归。
// 2026-12-18 用户三连纠正后的终态：主席是编排者、主席用 Gaea 自己的 DeepSeek、宿主不得
// 冒充用户给主席发消息（改用 DSH 上游原生 Goal：goal-round-driver 自动续跑）；同日再令
// 「取消最开始的轮次约束，由主席决定何时结束」「把会议流程、圆桌发言讲清楚，不要乱编排、
// 不要不用某个子席」。
//   A 主席持主持目标自主主持：主对话里只有目标回合、没有任何宿主消息；多轮续跑；主席自主收口；无轮次上限
//   B 圆桌规则（工具边界强制）：全员一圈才小结 / 小结后才进下一轮 / 一轮一席一次 / 接力开场按序 /
//     互盲轮可并行 / 同席同轮防重 / 缺席豁免 / 停车不点名 / 预算耗尽
//   C 席位失败 → 本轮缺席 → fresh 重试；下一轮自动再试
//   D 主席连续不动作 → 宿主接管一轮（只代点名、不发消息）→ 交还 → 反复失联降级宿主自驱
//   E 主席根停在 V4 旧路由（acp:*）上 → 点名单兜底（主席点名、宿主照单执行；点名单漏席补满一圈）
//   F 用户在主对话停止主席回合 → 上游暂停目标 → interrupted → 续跑恢复目标；主对话直接让主席点名也能续上
//   G 席位 NEEDS INPUT 停车：主席回合自然结束后目标才暂停 → 用户回答 → 目标恢复
//   H DeepSeek 默认主席：目标回合之前钉模型（含档位）；在用根不强切
//   I 主席根结算通知滤网；点名单/别名协议解析
//   J untilConsensus：verdict 被共识门拒 → 用户豁免 → 主席带缺口收口（Partial）
//   K 目标回合数到顶自动扩容；/goal pause|resume|clear 的会议侧联动
//   L ACP 写入器幽灵卡回归（失败工具调用不得在后续段折成幽灵卡；负向对照自证能抓到）
//   M 同室续议：收口后在同一会场开承接场次（主席根与四席会话不变）；未收口 / 重复续议 / 会场占用 /
//     父场收尾与旧目标迟到事件不伤续议场次 等护栏
// 全程假 DSH runtime（假 sessionController/subagents/agents/loader + 假 goals 服务与假目标驱动，
// 语义照上游 dsh-goal / dsh-goal-round-driver），不建真会话、不发模型请求。
// 用法：node pantheon-chair.test.mjs <plugins/gaea-pantheon/lib 目录>
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const repoRoot = resolve(lib, '..', '..', '..')
globalThis.fetch = () => Promise.reject(new Error('测试安全网：主席主驱回归不联网'))
const home = mkdtempSync(join(tmpdir(), 'gaea-pantheon-chair-'))
const cleanup = () => { try { rmSync(home, { recursive: true, force: true }) } catch { /* 临时目录不影响结论 */ } }
setTimeout(() => { console.error('WATCHDOG: 测试 90s 内没跑完'); cleanup(); process.exit(3) }, 90000).unref()
process.env.DSH_HOME = home
delete process.env.GAEA_PANTHEON_CHAIR

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
const seatsMod = await import(pathToFileURL(join(lib, 'pantheon', 'seats.js')).href)
const protocol = await import(pathToFileURL(join(lib, 'pantheon', 'protocol.js')).href)

let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const SETTLED = ['completed', 'failed', 'cancelled', 'interrupted', 'paused', 'waiting_input']
const settle = async (svc, id, ms = 12000) => {
  const t0 = Date.now()
  let s = svc.store.get(id)
  while (Date.now() - t0 < ms && s && !SETTLED.includes(s.status)) { await sleep(15); s = svc.store.get(id) }
  return s
}
/** 等到谓词成立（或超时返回 false）：目标驱动是异步续跑，很多断言要等某个回合落定。 */
const until = async (pred, ms = 8000) => {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (pred()) return true
    await sleep(10)
  }
  return Boolean(pred())
}
const allAvailable = async () => seatsMod.SEAT_DEFS.map((def) => ({ ...def, available: true }))
const SEAT_IDS = ['gaea', 'codex', 'grok', 'zcode']
const VERDICT = { summary: '主席主驱冒烟终局', recommendation: '收敛', conditions: [], disagreements: [], risks: [], evidenceNotes: [], coverage: [], issueReviews: [], proposedActions: [] }
const MODERATION_TEXT = '小结：各席口径一致。\n共识状态：仍有分歧\n剩余分歧：待核验\n置信度：高'
const envelope = (decision, detail) => '<pantheon-chair>' + JSON.stringify({ decision, alignment: 'on-track', ...(detail ? { detail } : {}) }) + '</pantheon-chair>'
const objectiveOf = (text) => { try { return JSON.parse((/^<goal_round>\nObjective: (".*")\nRound:/s.exec(text) || [])[1] || '""') } catch { return '' } }
const sessionIdOf = (objective) => (/场次 (pan_[A-Za-z0-9]+)/.exec(objective) || [])[1] || ''
const roundsOf = (s) => [...new Set((s.contributions || []).filter((c) => c.phase !== 'moderation').map((c) => c.round))].sort((a, b) => a - b)
const moderationsOf = (s) => (s.contributions || []).filter((c) => c.phase === 'moderation' && c.purpose !== 'verdict')
const lastModeration = (s) => [...(s.contributions || [])].reverse().find((c) => c.phase === 'moderation')

/** 假 goals 服务（照 @deepseek-ai/dsh-goal：CAS ref、每次持久变更 revision+1、create 即上弦、
 *  pause/complete/block 解除武装；agent/created 后 disarmed）。变更后若 agent 空闲，通知假驱动。 */
function makeFakeGoals(emit, afterChange) {
  let n = 0
  const views = new Map()
  const refOf = (v) => ({ id: v.id, revision: v.revision })
  const expect = (agent, ref) => {
    const cur = views.get(agent)
    if (!cur) throw new Error('no current goal')
    if (!ref || ref.id !== cur.id || ref.revision !== cur.revision) throw new Error('stale goal ref')
    return cur
  }
  const commit = (agent, operation, goal, activation) => {
    const prev = views.get(agent)
    const view = { ...goal, roundsStarted: prev ? prev.roundsStarted : 0, createdAt: prev ? prev.createdAt : Date.now(), updatedAt: Date.now(), activation }
    views.set(agent, view)
    emit('goal/changed', { agent, change: { operation, ref: refOf(view), goal: { ...view } } })
    afterChange(agent)
    return view
  }
  return {
    views,
    get: (agent) => views.get(agent),
    // 目标回合被 admitted（user/message 入日志）才计数——上游 roundsStarted 的语义
    admitRound: (agent, source) => { const cur = views.get(agent); if (cur) cur.roundsStarted = Math.max(cur.roundsStarted, source.round) },
    create: (agent, request) => {
      const cur = views.get(agent)
      if (cur && cur.phase !== 'complete') throw new Error('goal "' + cur.id + '" already exists with phase "' + cur.phase + '"')
      views.delete(agent)
      return commit(agent, 'create', { id: 'goal-' + (++n), revision: 1, objective: request.objective, phase: 'active', maxGoalRounds: request.maxGoalRounds }, 'armed')
    },
    edit: (agent, ref, request) => {
      const cur = expect(agent, ref)
      return commit(agent, 'edit', {
        ...cur,
        ...(request.objective === undefined ? {} : { objective: request.objective }),
        ...(request.maxGoalRounds === undefined ? {} : { maxGoalRounds: request.maxGoalRounds }),
        revision: cur.revision + 1,
      }, cur.activation)
    },
    pause: (agent, ref) => {
      const cur = expect(agent, ref)
      if (cur.phase !== 'active') throw new Error('cannot pause goal from phase "' + cur.phase + '"')
      return commit(agent, 'pause', { ...cur, phase: 'paused', revision: cur.revision + 1 }, 'disarmed')
    },
    resume: (agent, ref) => {
      const cur = expect(agent, ref)
      if (cur.phase === 'active' && cur.activation === 'armed') throw new Error('goal is already active and armed')
      if (cur.roundsStarted >= cur.maxGoalRounds) throw new Error('goal exhausted its rounds')
      return commit(agent, 'resume', { ...cur, phase: 'active', revision: cur.revision + 1 }, 'armed')
    },
    complete: (agent, ref) => {
      const cur = expect(agent, ref)
      return commit(agent, 'complete', { ...cur, phase: 'complete', revision: cur.revision + 1 }, 'disarmed')
    },
    block: (agent, ref, reason) => {
      const cur = expect(agent, ref)
      if (cur.phase !== 'active') throw new Error('cannot block goal from phase "' + cur.phase + '"')
      return commit(agent, 'block', { ...cur, phase: 'blocked', blockedReason: reason, revision: cur.revision + 1 }, 'disarmed')
    },
    clear: (agent, ref) => {
      const cur = expect(agent, ref)
      views.delete(agent)
      emit('goal/changed', { agent, change: { operation: 'clear', ref: { id: cur.id, revision: cur.revision + 1 } } })
      afterChange(agent)
    },
    disarm: (agent) => { const cur = views.get(agent); if (cur && cur.activation === 'armed') cur.activation = 'disarmed' },
  }
}

/** 假 DSH runtime：假 sessionController / subagents / agents / goals + 假 goal-round-driver。
 *  主席与席位都是会回话的假 agent；rootBehavior 决定主席根每个回合怎么回（可同步调用宿主的点名/小结）。 */
let runtimeSeq = 0
function makeRuntime(o = {}) {
  const listeners = new Map()
  const agents = new Map()
  const prompts = [] // 被 admitted 的消息：{ id, messageId, text, kind: 'root'|'seat', preset, source }
  const log = [] // 跨 agent 时序：['prompt', id, kind] / ['select', provider/model] / ['initiator', id]
  const starts = []
  const creates = []
  const rootId = 'session-chair-root-' + (++runtimeSeq)
  const ctxHandlers = {}
  let seq = 1
  let childSeq = 1
  const emit = (event, ...args) => {
    for (const handler of [...(listeners.get(event) || [])]) {
      try { handler(...args) } catch (e) { log.push(['handler-error', String((e && e.message) || e)]) }
    }
  }
  const emitSession = (session, event) => { session.events.push(event); emit('session/event', session, event) }
  const textOf = (message) => (message.content || []).map((b) => b.text || '').join('')
  const defaultSeatReply = (preset, text) => {
    const round = Number((/当前是第\s*(\d+)\s*轮/.exec(text) || [])[1] || 0)
    return { text: '本轮陈词 MARK-' + preset + '-r' + round + '：证据一致。\n共识状态：仍有分歧\n剩余分歧：待核验\n置信度：高' }
  }
  const seatReply = o.seatReply || defaultSeatReply
  const rootModel = o.rootModel || null

  const goals = makeFakeGoals(emit, (agent) => driver.kick(agent))
  // 假 goal-round-driver（照上游）：agent 空闲且目标 active+armed → 预留下一目标回合并 followup；
  // 目标回合被停止 → 空闲时暂停目标；回合出错/超长 → 解除武装；回合数到顶 → block round-limit。
  // 同一时刻至多一个预留（上游 state.attempt）：否则目标变更触发的重入会重复投回合。
  const driver = {
    reserved: false,
    kick: (agent) => { setImmediate(() => { if (agent.kind === 'root' && agent.status === 'idle' && !driver.reserved) driver.reserve(agent) }) },
    settle(agent, reason, wasGoal) {
      driver.reserved = false
      const view = goals.get(agent)
      if (!view) return
      if (reason.kind === 'aborted' && wasGoal) {
        if (view.phase === 'active' && view.activation === 'armed') goals.pause(agent, { id: view.id, revision: view.revision })
        return
      }
      if (reason.kind === 'error' || reason.kind === 'max-tokens') { goals.disarm(agent); return }
      driver.reserve(agent)
    },
    reserve(agent) {
      const view = goals.get(agent)
      if (driver.reserved || agent.status !== 'idle' || !view || view.phase !== 'active' || view.activation !== 'armed') return
      if (view.roundsStarted >= view.maxGoalRounds) {
        goals.block(agent, { id: view.id, revision: view.revision }, { code: 'round-limit', message: 'Goal reached its configured limit of ' + view.maxGoalRounds + ' rounds.' })
        return
      }
      const round = view.roundsStarted + 1
      driver.reserved = true
      agent.followup({
        id: 'goal-round-' + (++seq), role: 'user',
        content: [{ type: 'text', text: '<goal_round>\nObjective: ' + JSON.stringify(view.objective) + '\nRound: ' + round + '/' + view.maxGoalRounds + '\n\nContinue working toward the objective in this same session. If work remains, leave the goal active for the next round.</goal_round>' }],
        source: { kind: 'goal', goalId: view.id, revision: view.revision, round },
      })
    },
  }

  const makeAgent = (id, preset, kind) => {
    let pending = Promise.resolve()
    let running = false
    let turn = 0
    let abortRequested = false
    const session = { id, header: { id, agentPreset: preset }, events: [], turns: 0, open: false }
    const agent = {
      id, session, kind,
      get status() { return running ? 'running' : 'idle' },
      followup(message) {
        pending = pending.then(() => new Promise((resolve) => setTimeout(() => { void runTurn(message).then(resolve, resolve) }, 10)))
        return message.id
      },
      whenIdle: () => pending,
      cancel() { abortRequested = true },
    }
    async function runTurn(message) {
      turn += 1
      session.turns += 1
      const goalSource = message.source && message.source.kind === 'goal' ? message.source : null
      // 上游步前围栏：已预留的目标回合若不再对应当前目标（回合结束瞬间目标被暂停/修订），
      // 整步拒绝、不花模型调用——主席看不到这一回合。
      if (goalSource) {
        const view = goals.get(agent)
        if (!view || view.phase !== 'active' || view.activation !== 'armed' || view.id !== goalSource.goalId || view.revision !== goalSource.revision) {
          emitSession(session, { seq: seq++, type: 'turn/start', data: { turn } })
          emitSession(session, { seq: seq++, type: 'turn/end', data: { turn, reason: { kind: 'blocked' } } })
          if (kind === 'root') driver.settle(agent, { kind: 'blocked' }, false)
          return
        }
      }
      running = true
      session.open = true
      emitSession(session, { seq: seq++, type: 'turn/start', data: { turn } })
      emitSession(session, { seq: seq++, type: 'user/message', data: message })
      prompts.push({ id, messageId: message.id, text: textOf(message), kind, preset, source: message.source || { kind: 'user' } })
      log.push(['prompt', id, kind])
      if (goalSource) goals.admitRound(agent, goalSource)
      let reply = null
      try {
        reply = await (kind === 'root' ? o.rootBehavior(textOf(message), agent) : seatReply(preset, textOf(message)))
      } catch (e) {
        reply = { text: '', reason: { kind: 'error', error: { message: String((e && e.message) || e) } } }
      }
      if (reply && reply.text) {
        emitSession(session, {
          seq: seq++, type: 'assistant/message',
          data: { turn, step: 1, message: { id: 'am-' + seq, role: 'assistant', content: [{ type: 'text', text: reply.text }] }, usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 2 } },
        })
      }
      const reason = abortRequested ? { kind: 'aborted', reason: { kind: 'user' } } : ((reply && reply.reason) || { kind: 'completed' })
      abortRequested = false
      session.open = false
      running = false
      emitSession(session, { seq: seq++, type: 'turn/end', data: { turn, reason } })
      if (kind === 'root') driver.settle(agent, reason, Boolean(goalSource))
    }
    if (kind === 'root' && rootModel) {
      agent.model = {
        current: () => rootModel.current,
        select: async (want) => {
          rootModel.selected.push({ ...want })
          rootModel.current = { provider: want.provider, model: want.model, ...(want.reasoningEffort ? { reasoningEffort: want.reasoningEffort } : {}) }
          log.push(['select', want.provider + '/' + want.model])
        },
      }
    }
    if (kind === 'root') agent.ctx = { on: (name, handler) => { (ctxHandlers[name] = ctxHandlers[name] || []).push(handler); return () => {} } }
    agents.set(id, agent)
    return agent
  }
  const services = {
    agents: {
      get: (id) => agents.get(id),
      turnBoundaryOf: (session) => ({ openTurnStartSeq: session.open ? 1 : null, lastTurn: session.turns }),
      currentInitiator: () => undefined,
      // 上游语义：宿主在主席回合运行中暂停目标会掐掉回合，除非以主席为 initiator
      withInitiator: (agent, operation) => { log.push(['initiator', agent.id]); return operation() },
    },
    goals,
    workspaceRegistry: { get: () => ({ path: 'C:/AI/Gaea/work/chair-smoke' }) },
    sessionController: {
      create: async (opts) => {
        creates.push(opts)
        makeAgent(rootId, 'pantheon', 'root')
        return { sessionId: rootId, agentPreset: 'pantheon' }
      },
      resolveAgent: async (id) => (agents.has(id) ? { agent: agents.get(id) } : { error: { code: 'session/not-found', message: 'missing' } }),
      rename: async () => ({ ok: true }),
      prompt: async (request) => {
        agents.get(request.sessionId).followup({ id: request.requestId, role: 'user', content: request.content, source: { kind: 'user' } })
        return { accepted: true }
      },
    },
    subagents: {
      listDescendants: async () => [...agents.values()].filter((a) => a.id !== rootId).map((a) => ({ id: a.id, path: a.session.header.agentPreset, name: a.session.header.agentPreset, depth: 1, mode: 'continuable' })),
      startActivation: async (spec) => {
        const childId = 'child-' + (childSeq++)
        starts.push({ childId, name: spec.name, preset: spec.agentPreset, agentOptions: spec.agentOptions || null, delivery: spec.delivery, provider: spec.provider })
        const child = makeAgent(childId, spec.agentPreset, 'seat')
        child.followup({ id: 'init-' + childId, role: 'user', content: [{ type: 'text', text: '请确认就位' }], source: { kind: 'user' } })
        return { childId, name: spec.name, messageId: 'init-' + childId, result: new Promise(() => {}), dispose: async () => {} }
      },
      sendMessage: async (_sender, targetId, content) => {
        const id = 'msg-' + (seq++)
        const text = content.map((b) => b.text || '').join('')
        agents.get(targetId).followup({ id, role: 'user', content: [{ type: 'text', text: 'Agent lead sent a message: ' + text }], source: { kind: 'agent-message', form: 'relay', senderSessionId: rootId } })
        return id
      },
      interrupt: async () => {},
    },
  }
  if (o.bindings) services.loader = { entries: () => [{ id: 'gaea-modelcenter', options: { config: { bindings: o.bindings } } }] }
  const runtime = {
    get: (name) => services[name],
    on: (event, handler) => {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(handler)
      return () => listeners.get(event)?.delete(handler)
    },
  }
  return { runtime, agents, goals, driver, prompts, log, starts, creates, rootId, ctxHandlers, emit }
}

/** 会用工具的主席：只认目标回合（<goal_round>）——读目标文本里的场次与事由，点名本轮待发言席、
 *  落小结，到 o.rounds 轮给收口动议并落终局。o.verdictNextRound=true 时收口动议落档后先结束回合，
 *  下一目标回合才落终局（验证多回合续跑）。非目标回合（兜底线的宿主任务 / 主对话用户消息）
 *  交给 passiveChair 或 o.onChat。 */
function goalChair(getSvc, record, o = {}) {
  const closeAt = o.rounds || 2
  return async (text, agent) => {
    const svc = getSvc()
    if (!/<goal_round>/.test(text)) {
      record.chats.push(text)
      return o.onChat ? o.onChat(svc, text, agent) : passiveChair(text)
    }
    const objective = objectiveOf(text)
    const s = svc.store.get(sessionIdOf(objective))
    record.turns.push({ objective, chairLive: Boolean(s?.live?.chairman), status: s?.status || '' })
    if (!s) return { text: '场次不存在。' }
    if (lastModeration(s)?.chairDecision?.status === 'completed') {
      try { svc.completeVerdict(s, VERDICT); return { text: '终局已落。' } }
      catch (e) { record.errors.push(String((e && e.message) || e)); return { text: '收口被拒：' + ((e && e.message) || e) } }
    }
    if (s.status !== 'running') return { text: '会议停车，等用户处理。' }
    const due = svc.nextWorkRoundOf(s)
    for (const seat of (o.pick ? o.pick(svc.unspokenSeatsOf(s, due)) : svc.unspokenSeatsOf(s, due))) {
      const out = await svc.chairDispatch(s, { seat, round: due })
      record.dispatches.push(out)
      if (out.ok === false) record.errors.push(out.error)
    }
    const close = due >= closeAt
    const summary = svc.chairSummary(s, { round: due, content: '第 ' + due + ' 轮小结：真分歧无。\n' + envelope(close ? 'completed' : 'continue', close ? '目标已达成' : undefined) })
    record.summaries.push(summary)
    if (o.verdictNextRound || summary.status !== 'running') return { text: '第 ' + due + ' 轮已主持。' }
    if (close) {
      try { svc.completeVerdict(s, VERDICT); return { text: '终局已落。' } }
      catch (e) { record.errors.push(String((e && e.message) || e)); return { text: '收口被拒：' + ((e && e.message) || e) } }
    }
    return { text: '第 ' + due + ' 轮已主持。' }
  }
}

/** 不会用工具的主席：目标回合里只回文字；兜底线的宿主任务（小结 / 点名单 / 终局）仍照格式回。 */
async function passiveChair(text) {
  if (/终局汇总（Verdict）/.test(text)) return { text: JSON.stringify(VERDICT) }
  if (/只输出一行控制信封/.test(text)) return { text: '<pantheon-chair>{"action":"dispatch","calls":[{"seat":"Codex","guidance":"GUIDANCE_MARK_777"}]}</pantheon-chair>' }
  if (/只需输出第 \d+ 轮轮间小结/.test(text)) return { text: MODERATION_TEXT }
  return { text: '收到，我先看一下局面。' }
}

const rootPrompts = (rt) => rt.prompts.filter((p) => p.kind === 'root')
const goalPrompts = (rt) => rootPrompts(rt).filter((p) => p.source.kind === 'goal')
const hostTaskPrompts = (rt) => rootPrompts(rt).filter((p) => p.source.kind !== 'goal')
const hostModerationPrompts = (rt) => rootPrompts(rt).filter((p) => /只需输出第 \d+ 轮轮间小结/.test(p.text))
const seatPrompt = (rt, preset, round) => rt.prompts.find((p) => p.preset === preset && !/请确认就位/.test(p.text) && new RegExp('当前是第\\s*' + round + '\\s*轮').test(p.text))
const newRecord = () => ({ turns: [], dispatches: [], summaries: [], chats: [], errors: [] })
/** store.get 返回活引用：状态在后续步骤里会被改写，断言用的状态必须当场快照。 */
const snap = (s) => ({ status: s?.status, error: s?.error || '', hasVerdict: Boolean(s?.verdict?.summary), question: s?.pendingQuestion?.question || '' })

// ── A. 主席持主持目标自主主持 ─────────────────────────────────────
{
  const record = newRecord()
  let svc
  const rt = makeRuntime({ rootBehavior: goalChair(() => svc, record, { rounds: 3, verdictNextRound: true }) })
  svc = mod.createService({ home: join(home, 'chair-goal-happy'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: '主席主驱冒烟场', seats: SEAT_IDS, path: 'independent' })
  const fin = await settle(svc, out.session.id, 25000)
  const root = rt.agents.get(rt.rootId)
  const cs = fin?.contributions || []
  const mods = moderationsOf(fin || { contributions: [] })
  const brief = { status: fin?.status, error: fin?.error, driver: fin?.orchestration?.driver, rounds: roundsOf(fin || {}), mods: mods.map((m) => m.round + ':' + (m.chairDecision?.status || 'continue')), warnings: (fin?.warnings || []).slice(-3) }
  check('A1 主席持主持目标自主主持三轮（不设轮次上限），主席自己给收口动议并落终局',
    fin?.status === 'completed' && fin.orchestration?.driver === 'chairman' && Number(fin.config.rounds) === 0
      && roundsOf(fin).join() === '1,2,3' && mods.length === 3 && mods[2].chairDecision?.status === 'completed' && Boolean(fin.verdict?.summary),
    JSON.stringify(brief))
  check('A2 主对话里只有目标回合：主席根收到的每一条消息都来自目标（source.kind=goal），没有任何宿主/用户消息',
    goalPrompts(rt).length === 4 && hostTaskPrompts(rt).length === 0 && rt.log.some((x) => x[0] === 'initiator' && x[1] === rt.rootId),
    JSON.stringify({ goal: goalPrompts(rt).length, host: hostTaskPrompts(rt).map((p) => p.text.slice(0, 40)), initiator: rt.log.filter((x) => x[0] === 'initiator').length }))
  check('A3 圆桌：三轮里四席每轮各发言一次，一圈点完才落小结，小结全是主席本人',
    [1, 2, 3].every((r) => SEAT_IDS.every((id) => cs.some((c) => c.round === r && c.seatId === id && c.phase !== 'moderation')))
      && mods.every((m) => m.seatId === 'chairman' && m.chairmanSeat === 'chairman') && cs.filter((c) => c.phase !== 'moderation').length === 12,
    JSON.stringify({ perRound: [1, 2, 3].map((r) => cs.filter((c) => c.round === r && c.phase !== 'moderation').map((c) => c.seatId)), mods: mods.map((m) => m.seatId) }))
  const first = goalPrompts(rt)[0]
  check('A4 目标文本带场次、会议流程与「没有轮次上限」，不带轮次上限数字；目标回合节拍 Round n/m 照上游呈现',
    objectiveOf(first.text).includes('主持众神殿场次 ' + out.session.id) && /会议流程/.test(objectiveOf(first.text)) && /没有轮次上限/.test(objectiveOf(first.text))
      && !/轮次上限 \d/.test(objectiveOf(first.text)) && /Round: 1\/200/.test(first.text),
    objectiveOf(first.text).slice(0, 220))
  check('A5 收口动议落档后回合自然结束，下一目标回合第一件事落终局（多回合续跑，不需要谁来催）',
    record.turns.length === 4 && record.summaries.length === 3 && /收口动议/.test(record.summaries[2].hint) && rt.goals.get(root)?.roundsStarted === 4,
    JSON.stringify({ turns: record.turns.length, summaries: record.summaries.length, roundsStarted: rt.goals.get(root)?.roundsStarted }))
  check('A6 目标随会议收口而完成；主席直播只在目标回合期间挂，收口后清空',
    rt.goals.get(root)?.phase === 'complete' && rt.goals.get(root)?.activation === 'disarmed'
      && record.turns.every((t) => t.chairLive === true && t.status === 'running') && fin.live && Object.keys(fin.live).length === 0,
    JSON.stringify({ goal: rt.goals.get(root) && { phase: rt.goals.get(root).phase, activation: rt.goals.get(root).activation }, live: record.turns.map((t) => t.chairLive), after: Object.keys(fin.live || {}) }))
  const codexR1 = seatPrompt(rt, 'pantheon-codex', 1)
  const gaeaR2 = seatPrompt(rt, 'pantheon-gaea', 2)
  check('A7 互盲轮（独立开场第 1 轮）：主席逐个点名时后发言席看不到同轮先发言席的陈词；第 2 轮可见',
    Boolean(codexR1) && !/MARK-pantheon-(gaea|grok|zcode)-r1/.test(codexR1.text) && Boolean(gaeaR2) && gaeaR2.text.includes('MARK-pantheon-codex-r1'),
    JSON.stringify({ codexR1Leak: codexR1 ? /MARK-pantheon-(gaea|grok|zcode)-r1/.test(codexR1.text) : null, gaeaR2SeesCodex: gaeaR2 ? gaeaR2.text.includes('MARK-pantheon-codex-r1') : null }))
  check('A8 点名返回陈词正文、本轮剩余席与下一步提示；小结返回下一步提示（继续点名 / 收口动议）',
    record.dispatches.length === 12 && record.dispatches.every((d) => d.ok && /MARK-/.test(d.content || ''))
      && record.dispatches[0].pending.join() === 'codex,grok,zcode' && /pantheon_chair_summary/.test(record.dispatches[3].hint)
      && record.summaries.every((s) => s.ok) && /pantheon_chair_dispatch/.test(record.summaries[0].hint) && record.summaries[0].nextRound === 2 && !('lastRound' in record.summaries[0]),
    JSON.stringify({ dispatches: record.dispatches.map((d) => ({ r: d.round, s: d.seat, ok: d.ok, pending: d.pending })), summaries: record.summaries.map((s) => ({ r: s.round, ok: s.ok, hint: s.hint })) }))
  const receipts = fin.contextReceipts || []
  check('A9 回执与当前轮：每个席位回合都留 Context Receipt；currentRound 由点名推进', receipts.length === 12 && receipts.every((r) => r.messageRef?.messageId && r.contextHash && r.outcome === 'completed') && fin.currentRound === 3,
    JSON.stringify({ receipts: receipts.map((r) => r.seatId + ':' + r.round + ':' + r.outcome), currentRound: fin.currentRound }))
  check('A10 工具边界变更以主席为 initiator：目标变更里至少有一次由宿主在回合结束后同步（收口）', rt.log.filter((x) => x[0] === 'initiator').length >= 1 && !rt.log.some((x) => x[0] === 'handler-error'), JSON.stringify(rt.log.filter((x) => x[0] === 'initiator' || x[0] === 'handler-error')))
}

// ── B. 圆桌规则（工具边界强制） ────────────────────────────────────
{
  let svc
  const rt = makeRuntime({ rootBehavior: async () => ({ text: '不用工具的主席。' }) })
  svc = mod.createService({ home: join(home, 'chair-rails'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const s = svc.store.create({ title: '圆桌规则', seats: ['gaea', 'codex'] })
  const first = await svc.chairDispatch(s, { seat: ' Codex ' }) // 别名归一；独立开场（互盲）顺序不限
  const half = svc.chairSummary(s, { round: 1, content: '小结。\n' + envelope('continue') })
  const again = await svc.chairDispatch(s, { seat: 'codex' })
  const unknown = await svc.chairDispatch(s, { seat: 'hal' })
  const skip = await svc.chairDispatch(s, { seat: 'gaea', round: 2 })
  const skipSummary = svc.chairSummary(s, { round: 2, content: '越过小结。' })
  const second = await svc.chairDispatch(s, { seat: 'gaea' })
  const summary = svc.chairSummary(s, { round: 1, content: '小结。\n' + envelope('continue') })
  const summaryAgain = svc.chairSummary(s, { round: 1, content: '重复小结。' })
  const next = await svc.chairDispatch(s, { seat: 'gaea', round: 2 })
  check('B1 席位别名归一（显示名/大小写/首尾空白），名册外如实拒绝',
    first.ok === true && first.seat === 'codex' && unknown.ok === false && /席位不在本场名册/.test(unknown.error) && /gaea、codex/.test(unknown.error),
    JSON.stringify({ first: first.seat, unknown: unknown.error }))
  check('B2 一圈点完才小结：还有在席席位没发言时小结被拒并点名缺谁', half.ok === false && /圆桌还没走完/.test(half.error) && /Gaea/.test(half.error) && JSON.stringify(half.pending) === '["gaea"]', JSON.stringify(half))
  check('B3 一轮一席一次：同席同轮再次点名被拒并指向其余待发言席', again.ok === false && /已发言/.test(again.error) && /gaea/.test(again.error), again.error)
  check('B4 小结之后才进下一轮：本轮没小结不能点下一轮、也不能先小结下一轮',
    skip.ok === false && /还没有落小结/.test(skip.error) && skip.round === 1 && skipSummary.ok === false && /不能先小结第 2 轮/.test(skipSummary.error),
    JSON.stringify({ skip: skip.error, skipSummary: skipSummary.error }))
  check('B5 一圈走完即可小结；重复小结被拒；小结后才能进下一轮', second.ok === true && summary.ok === true && summaryAgain.ok === false && /已落档/.test(summaryAgain.error) && next.ok === true && next.round === 2,
    JSON.stringify({ summary: { ok: summary.ok, nextRound: summary.nextRound, hint: summary.hint }, again: summaryAgain.error, next: { ok: next.ok, round: next.round } }))
  const rr = svc.store.create({ title: '接力开场', seats: ['codex', 'gaea'], path: 'round_robin' })
  const outOfOrder = await svc.chairDispatch(rr, { seat: 'gaea' })
  const inOrder = await svc.chairDispatch(rr, { seat: 'codex' })
  const thenGaea = await svc.chairDispatch(rr, { seat: 'gaea' })
  check('B6 圆桌接力的开场按用户设定的发言顺序点名：越序被拒并告知下一位；互盲轮顺序不限',
    outOfOrder.ok === false && outOfOrder.next === 'codex' && /按发言顺序/.test(outOfOrder.error) && inOrder.ok === true && thenGaea.ok === true && first.ok === true,
    JSON.stringify({ outOfOrder: outOfOrder.error, inOrder: inOrder.ok, thenGaea: thenGaea.ok }))
  const blindAll = svc.store.create({ title: '互盲驳论', seats: ['codex', 'gaea'], path: 'blind' })
  const indep = svc.store.create({ title: '独立开场', seats: ['codex', 'gaea'] })
  check('B7 互盲轮的点名可并行（工具声明并发安全），接力/顺序轮保持独占',
    svc.dispatchConcurrencySafe(blindAll.id) === true && svc.dispatchConcurrencySafe(indep.id) === true && svc.dispatchConcurrencySafe(rr.id) === false,
    JSON.stringify({ blind: svc.dispatchConcurrencySafe(blindAll.id), independent: svc.dispatchConcurrencySafe(indep.id), roundRobin: svc.dispatchConcurrencySafe(rr.id) }))
  const parked = svc.store.create({ title: '停车不点名', seats: ['gaea'] })
  parked.status = 'paused'
  parked.gatePending = true
  parked.gateReason = '测试门'
  svc.store.save(parked)
  const gated = await svc.chairDispatch(parked, { seat: 'gaea' })
  const budget = svc.store.create({ title: '预算耗尽', seats: ['gaea'], untilConsensus: true })
  budget.createdAt = Date.now() - 60 * 60 * 1000
  budget.config.budgetMinutes = 10
  svc.store.save(budget)
  const spent = await svc.chairDispatch(budget, { seat: 'gaea' })
  check('B8 停车时不点名；墙钟预算耗尽不再点名并自动豁免共识门（带缺口收口）',
    gated.ok === false && /停在决策门/.test(gated.error) && gated.gateReason === '测试门' && spent.ok === false && spent.budgetExhausted === true && /pantheon_chair_verdict/.test(spent.error)
      && budget.config.untilConsensusWaived === true && /墙钟预算耗尽/.test(budget.config.untilConsensusWaivedBy),
    JSON.stringify({ gated: gated.error, spent: { ok: spent.ok, budget: spent.budgetExhausted }, waived: budget.config.untilConsensusWaivedBy }))
}
{
  // 同席同轮防重：席位回话慢时，第二次点名同一席在途即拒
  let svcSlow
  const rtSlow = makeRuntime({ rootBehavior: async () => ({ text: 'x' }), seatReply: async () => { await sleep(150); return { text: '慢陈词。\n共识状态：仍有分歧\n剩余分歧：待核验\n置信度：高' } } })
  svcSlow = mod.createService({ home: join(home, 'chair-rails-inflight'), inject: { dsh: rtSlow.runtime, probeAllSeats: allAvailable } })
  const slow = svcSlow.store.create({ title: '同席防重', seats: ['gaea'] })
  const p1 = svcSlow.chairDispatch(slow, { seat: 'gaea' })
  await sleep(40)
  const dup = await svcSlow.chairDispatch(slow, { seat: 'gaea' })
  const one = await p1
  const after = await svcSlow.chairDispatch(slow, { seat: 'gaea' })
  check('B9 同一席同一轮不容两次在途点名（并行点名时第二次直接拒绝）；收声后在途标记摘除', one.ok === true && dup.ok === false && /点名已在途/.test(dup.error) && after.ok === false && /已发言/.test(after.error),
    JSON.stringify({ one: one.ok, dup: dup.error, after: after.error }))
}
{
  // 席位执行失败 → 本轮缺席 → fresh 重试；下一轮自动再试
  let failCodex = true
  let svcAbs
  const rtAbs = makeRuntime({
    rootBehavior: async () => ({ text: 'x' }),
    seatReply: (preset, text) => {
      if (preset === 'pantheon-codex' && /当前是第/.test(text) && failCodex) {
        failCodex = false
        return { text: '', reason: { kind: 'error', error: { message: 'synthetic seat failure' } } }
      }
      return { text: '重试后的陈词。\n共识状态：仍有分歧\n剩余分歧：待核验\n置信度：高' }
    },
  })
  svcAbs = mod.createService({ home: join(home, 'chair-absent'), inject: { dsh: rtAbs.runtime, probeAllSeats: allAvailable } })
  const abs = svcAbs.store.create({ title: '缺席重试', seats: ['codex', 'gaea'] })
  const failed = await svcAbs.chairDispatch(abs, { seat: 'codex' })
  // store.get 返回活引用：失败瞬间/被拒瞬间的状态当场快照
  const afterFail = svcAbs.store.get(abs.id)
  const failSnap = { absent: String(afterFail.seatAbsent?.['codex@1'] || ''), warnings: [...(afterFail.warnings || [])] }
  const promptsAfterFail = rtAbs.prompts.length
  const blocked = await svcAbs.chairDispatch(abs, { seat: 'codex' })
  const promptsAfterBlocked = rtAbs.prompts.length
  const gaea = await svcAbs.chairDispatch(abs, { seat: 'gaea' })
  const summary = svcAbs.chairSummary(abs, { round: 1, content: '缺席场小结。\n' + envelope('continue') })
  check('C1 席位失败：点名如实返回错误并记本轮缺席，原因进警告', failed.ok === false && /synthetic seat failure/.test(failed.error) && /缺席/.test(failed.hint)
    && /synthetic seat failure/.test(failSnap.absent) && failSnap.warnings.some((w) => /Codex 第 1 轮执行失败缺席：.*synthetic seat failure/.test(w)),
    JSON.stringify({ failed: { ok: failed.ok, error: failed.error, hint: failed.hint }, absent: failSnap.absent }))
  check('C2 缺席席位不计入「一圈」：不再原地重试、其余在席席位收声即可小结', blocked.ok === false && /缺席/.test(blocked.error) && promptsAfterBlocked === promptsAfterFail && gaea.ok === true && summary.ok === true,
    JSON.stringify({ blocked: blocked.error, gaea: gaea.ok, summary: summary.ok }))
  const retried = await svcAbs.chairDispatch(abs, { seat: 'codex', round: 2 })
  const now = svcAbs.store.get(abs.id)
  check('C3 下一轮自动再试（缺席只管本轮），带 fresh=true 可换全新子席重开',
    retried.ok === true && /重试后的陈词/.test(retried.content || '') && !now.seatAbsent?.['codex@2'],
    JSON.stringify({ retried: { ok: retried.ok, content: retried.content }, absent: now.seatAbsent }))
}
{
  // fresh=true 每席每轮限一次：技能 pantheon-chair 写的是「最多一次」，宿主此前不设限——
  // 模型可以对同一席连着重开全新子席（2026-12-19 审计在工具边界补了同一道栏杆）。
  const rtFresh = makeRuntime({
    rootBehavior: async () => ({ text: 'x' }),
    seatReply: (preset, text) => (/当前是第/.test(text)
      ? { text: '', reason: { kind: 'error', error: { message: 'always fails' } } }
      : { text: 'ok' }),
  })
  const svcFresh = mod.createService({ home: join(home, 'chair-fresh-limit'), inject: { dsh: rtFresh.runtime, probeAllSeats: allAvailable } })
  const freshS = svcFresh.store.create({ title: '重试限次', seats: ['gaea'] })
  const f1 = await svcFresh.chairDispatch(freshS, { seat: 'gaea' })
  const f2 = await svcFresh.chairDispatch(freshS, { seat: 'gaea', fresh: true })
  const promptsAfterTwo = rtFresh.prompts.length
  const f3 = await svcFresh.chairDispatch(freshS, { seat: 'gaea', fresh: true })
  check('C4 fresh=true 每席每轮限一次：首次失败→缺席；一次全新重试再失败后，第二次 fresh 直接拒、不再起子席',
    f1.ok === false && f2.ok === false && !/最多一次/.test(f2.error || '') && f3.ok === false && /最多一次/.test(f3.error || '') && rtFresh.prompts.length === promptsAfterTwo,
    JSON.stringify({ f2: f2.error, f3: f3.error }))
}

// ── D. 主席连续不动作 → 宿主接管一轮 → 交还 → 降级 ─────────────────
{
  const rt = makeRuntime({ rootBehavior: passiveChair })
  const svc = mod.createService({ home: join(home, 'chair-passive-goal'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: '主席不动作', seats: ['codex', 'gaea'], rounds: 2 })
  const fin = await settle(svc, out.session.id, 25000)
  const warnings = fin?.warnings || []
  const takeover = warnings.findIndex((w) => /宿主代为执行本轮点名/.test(w))
  const degraded = warnings.findIndex((w) => /降级为宿主自驱编排/.test(w))
  check('D1 主席连续多个目标回合不推进 → 宿主接管一轮（只代为点名，不给主席发消息）→ 下一轮交还主席',
    takeover >= 0 && goalPrompts(rt).some((p) => /宿主已代为处理本轮点名/.test(objectiveOf(p.text)))
      && rt.prompts.filter((p) => p.kind === 'root' && /只需输出第 1 轮轮间小结/.test(p.text)).length === 1,
    JSON.stringify({ warnings: warnings.filter((w) => /接管|降级|交还|没有推进/.test(w)).map((w) => w.slice(0, 60)), goalRounds: goalPrompts(rt).length }))
  check('D2 反复失联 → 降级宿主自驱并跑完，不留「running 却没人推进」',
    fin?.status === 'completed' && fin.orchestration?.driver === 'host' && degraded > takeover && Boolean(fin.verdict?.summary) && moderationsOf(fin).length === 2,
    JSON.stringify({ status: fin?.status, driver: fin?.orchestration?.driver, mods: moderationsOf(fin || { contributions: [] }).length }))
  check('D3 降级前主对话里没有宿主消息；降级后宿主才投小结/终局任务（兜底线有界、留痕）',
    goalPrompts(rt).length >= 9 && goalPrompts(rt).length <= 12 && hostModerationPrompts(rt).length === 2 && rt.prompts.filter((p) => p.kind === 'root' && /终局汇总（Verdict）/.test(p.text)).length === 1,
    JSON.stringify({ goalRounds: goalPrompts(rt).length, hostModerations: hostModerationPrompts(rt).length }))
}

// ── E. 主席根停在 V4 旧路由（acp:*）上 → 点名单兜底 ──────────────────
{
  const rt = makeRuntime({
    rootModel: { current: { provider: 'acp:pantheon-codex', model: 'deepseek-flash' }, selected: [] },
    rootBehavior: passiveChair,
  })
  const svc = mod.createService({ home: join(home, 'chair-plan-goal'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: '旧路由主席', seats: ['codex', 'gaea'], rounds: 2 })
  const fin = await settle(svc, out.session.id)
  const cs = fin?.contributions || []
  const r2 = cs.filter((c) => c.round === 2 && c.phase !== 'moderation')
  const codexR2 = seatPrompt(rt, 'pantheon-codex', 2)
  check('E1 主席根是外部代理时不建目标，如实降级点名单并说明是 V4 旧路由、指向 Gaea 自己的 DeepSeek',
    fin?.status === 'completed' && fin.orchestration?.driver === 'plan' && rt.goals.get(rt.agents.get(rt.rootId)) === undefined && goalPrompts(rt).length === 0
      && (fin.warnings || []).some((w) => /V4 时代的旧路由 acp:pantheon-codex\/deepseek-flash/.test(w) && /Gaea 自己的 DeepSeek/.test(w)),
    JSON.stringify({ status: fin?.status, driver: fin?.orchestration?.driver, reason: fin?.orchestration?.reason, warnings: (fin?.warnings || []).slice(-2).map((w) => w.slice(0, 120)) }))
  check('E2 点名单兜底：第 2 轮按主席点名单先点 codex 并带 guidance（别名归一）；漏掉的 gaea 按圆桌规则补满一圈',
    r2.length === 2 && r2[0].seatId === 'codex' && r2[1].seatId === 'gaea' && Boolean(codexR2) && codexR2.text.includes('GUIDANCE_MARK_777')
      && (fin.warnings || []).some((w) => /第 2 轮主席点名单未覆盖：gaea——按圆桌规则/.test(w))
      && rt.prompts.filter((p) => p.kind === 'root' && /只输出一行控制信封/.test(p.text)).length === 1,
    JSON.stringify({ r2: r2.map((c) => c.seatId), guidance: codexR2 ? codexR2.text.includes('GUIDANCE_MARK_777') : null, warnings: (fin?.warnings || []).filter((w) => /点名单/.test(w)).map((w) => w.slice(0, 80)) }))
}

// ── F. 用户在主对话停止主席回合 → interrupted → 续跑 ────────────────
{
  const record = newRecord()
  let svc
  let out
  const inner = goalChair(() => svc, record, {
    rounds: 2,
    onChat: async (s, text) => {
      // 用户在主对话里说「继续吧」：主席直接点名 → 会议回到进行中，回合结束后目标补恢复
      const cur = s.store.get(out.session.id)
      record.dispatches.push(await s.chairDispatch(cur, { seat: 'gaea', round: s.nextWorkRoundOf(cur) }))
      return { text: '好的，继续主持。' }
    },
  })
  const rt = makeRuntime({
    rootBehavior: async (text, agent) => {
      if (/<goal_round>/.test(text) && record.turns.length === 0) {
        record.turns.push({ stopped: true, chairLive: Boolean(svc.store.get(out.session.id)?.live?.chairman) })
        agent.cancel() // 用户在主对话按了停止
        return { text: '' }
      }
      return inner(text, agent)
    },
  })
  svc = mod.createService({ home: join(home, 'chair-stop-chat'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  out = await svc.dispatch('start', { title: '主对话停止', seats: ['gaea'] })
  await settle(svc, out.session.id)
  const stoppedSnap = snap(svc.store.get(out.session.id))
  const root = rt.agents.get(rt.rootId)
  const viewAfterStop = rt.goals.get(root)
  const promptsAfterStop = goalPrompts(rt).length
  const turnsAfterStop = record.turns.length
  await sleep(80)
  const promptsStill = goalPrompts(rt).length
  rt.agents.get(rt.rootId).followup({ id: 'chat-1', role: 'user', content: [{ type: 'text', text: '继续吧' }], source: { kind: 'user' } })
  await root.whenIdle()
  await until(() => svc.store.get(out.session.id).status === 'completed', 15000)
  const fin = svc.store.get(out.session.id)
  check('F1 用户在主对话停止主席回合 → 上游暂停目标、会议转 interrupted（可续跑），不再有目标回合',
    stoppedSnap.status === 'interrupted' && /主席目标已暂停/.test(stoppedSnap.error) && viewAfterStop?.phase === 'paused' && viewAfterStop?.activation === 'disarmed'
      && promptsAfterStop === 1 && promptsStill === 1 && turnsAfterStop === 1,
    JSON.stringify({ ...stoppedSnap, goal: viewAfterStop && { phase: viewAfterStop.phase, activation: viewAfterStop.activation }, prompts: [promptsAfterStop, promptsStill], turns: turnsAfterStop }))
  check('F2 用户在主对话直接让主席继续：主席一点名会议回到进行中，主持目标自动恢复（事由「从中断处恢复」）并续跑到收口',
    fin?.status === 'completed' && record.chats.join() === '继续吧' && Boolean(fin.verdict?.summary) && rt.goals.get(root)?.phase === 'complete'
      && goalPrompts(rt).length === 3 && /会议从中断处恢复/.test(objectiveOf(goalPrompts(rt)[1].text)),
    JSON.stringify({ status: fin?.status, chats: record.chats, goal: rt.goals.get(root)?.phase, objectives: goalPrompts(rt).map((p) => objectiveOf(p.text).split('\n')[3] || '(常态)') }))
}
{
  const record = newRecord()
  let svc
  let stoppedOnce = false
  const inner = goalChair(() => svc, record, { rounds: 2 })
  const rt = makeRuntime({
    rootBehavior: async (text, agent) => {
      if (/<goal_round>/.test(text) && !stoppedOnce) {
        stoppedOnce = true
        agent.cancel()
        return { text: '' }
      }
      return inner(text, agent)
    },
  })
  svc = mod.createService({ home: join(home, 'chair-stop-resume'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: '停止后续跑', seats: ['gaea'] })
  await settle(svc, out.session.id)
  const stoppedSnap = snap(svc.store.get(out.session.id))
  await svc.dispatch('resume', { id: out.session.id })
  await until(() => svc.store.get(out.session.id).status === 'completed', 15000)
  const fin = svc.store.get(out.session.id)
  const root = rt.agents.get(rt.rootId)
  const objs = goalPrompts(rt).map((p) => objectiveOf(p.text))
  check('F3 面板续跑：以「从中断处恢复」事由恢复目标，主席接着主持到收口；一次性事由被主席读到后抹回常态',
    stoppedSnap.status === 'interrupted' && fin?.status === 'completed' && Boolean(fin.verdict?.summary) && objs.length === 3
      && /会议从中断处恢复/.test(objs[1]) && !/会议从中断处恢复/.test(objs[2]) && !/会议从中断处恢复/.test(rt.goals.get(root).objective),
    JSON.stringify({ ...stoppedSnap, status: fin?.status, objs: objs.map((x) => x.split('\n')[3] || '(常态)'), final: rt.goals.get(root).objective.split('\n')[3] || '(常态)' }))
}

// ── G. 席位 NEEDS INPUT 停车 → 用户回答 → 目标恢复 ───────────────────
{
  const record = newRecord()
  let svc
  let asked = false
  const rt = makeRuntime({
    rootBehavior: goalChair(() => svc, record, { rounds: 2 }),
    seatReply: (preset, text) => {
      if (/当前是第/.test(text) && !asked) {
        asked = true
        return { text: '需要先确认预算才能继续。\nNEEDS INPUT: 需要用户给出预算上限？\nDefault: 100 万' }
      }
      return { text: '后续陈词。\n共识状态：仍有分歧\n剩余分歧：待核验\n置信度：高' }
    },
  })
  svc = mod.createService({ home: join(home, 'chair-needs-input'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: '席位请求用户输入', seats: ['gaea'] })
  await settle(svc, out.session.id)
  const parkedSnap = snap(svc.store.get(out.session.id))
  const root = rt.agents.get(rt.rootId)
  await until(() => rt.goals.get(root)?.phase === 'paused')
  const viewParked = rt.goals.get(root)
  const promptsWhileParked = goalPrompts(rt).length
  await sleep(120)
  const promptsStill = goalPrompts(rt).length
  await svc.dispatch('note', { id: out.session.id, kind: 'answer', text: '预算上限 100 万。' })
  await until(() => svc.store.get(out.session.id).status === 'completed', 15000)
  const fin = svc.store.get(out.session.id)
  const objs = goalPrompts(rt).map((p) => objectiveOf(p.text))
  check('G1 席位 NEEDS INPUT：主席拿到停车结果、回合自然结束后目标才暂停；会议 waiting_input，不再有目标回合',
    parkedSnap.status === 'waiting_input' && /预算上限/.test(parkedSnap.question) && record.dispatches[0]?.parked === true && record.dispatches[0]?.needsInput === true
      && viewParked?.phase === 'paused' && promptsWhileParked === 1 && promptsStill === 1,
    JSON.stringify({ ...parkedSnap, goal: viewParked && { phase: viewParked.phase }, prompts: [promptsWhileParked, promptsStill] }))
  check('G2 用户回答后目标恢复（事由「用户已回答停车问题」，附用户原话），主席接着主持到收口',
    fin?.status === 'completed' && Boolean(fin.verdict?.summary) && /用户已回答停车问题/.test(objs[1]) && objs[1].includes('预算上限 100 万') && rt.goals.get(root)?.phase === 'complete',
    JSON.stringify({ status: fin?.status, resume: objs[1], goal: rt.goals.get(root)?.phase }))
}

// ── H. DeepSeek 默认主席 + I. 结算通知滤网 ──────────────────────────
{
  const bindings = { pantheon: { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'high' } }
  const rootModel = { current: { provider: 'acp:pantheon-codex', model: 'deepseek-flash' }, selected: [] }
  const record = newRecord()
  let svc
  const rt = makeRuntime({ rootModel, bindings, rootBehavior: goalChair(() => svc, record) })
  svc = mod.createService({ home: join(home, 'chair-pin'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: 'DeepSeek 主席', seats: ['gaea'] })
  const fin = await settle(svc, out.session.id)
  const selectAt = rt.log.findIndex((x) => x[0] === 'select')
  const firstRootPromptAt = rt.log.findIndex((x) => x[0] === 'prompt' && x[2] === 'root')
  check('H1 DeepSeek 默认主席：新建主席根在首个目标回合之前按板块绑定钉到 Gaea 原生 DeepSeek（含推理档位），随后主席自主主持',
    rootModel.selected.length === 1 && rootModel.selected[0].provider === 'deepseek-account' && rootModel.selected[0].model === 'deepseek-flash' && rootModel.selected[0].reasoningEffort === 'high'
      && selectAt >= 0 && firstRootPromptAt > selectAt && fin?.status === 'completed' && fin.orchestration?.driver === 'chairman',
    JSON.stringify({ selected: rootModel.selected, selectAt, firstRootPromptAt, status: fin?.status, driver: fin?.orchestration?.driver }))
  const rootModel3 = { current: { provider: 'deepseek-account', model: 'deepseek-flash' }, selected: [] }
  let svc3
  const rt3 = makeRuntime({ rootModel: rootModel3, bindings, rootBehavior: goalChair(() => svc3, newRecord()) })
  svc3 = mod.createService({ home: join(home, 'chair-pin-effort'), inject: { dsh: rt3.runtime, probeAllSeats: allAvailable } })
  const out3 = await svc3.dispatch('start', { title: 'DeepSeek 档位补钉', seats: ['gaea'] })
  const fin3 = await settle(svc3, out3.session.id)
  check('H2 全局默认模型已落在同一个 DeepSeek 档但没带推理档位时，仍按板块绑定补钉 high',
    rootModel3.selected.length === 1 && rootModel3.selected[0].reasoningEffort === 'high' && rootModel3.current.reasoningEffort === 'high' && fin3?.status === 'completed',
    JSON.stringify({ selected: rootModel3.selected, current: rootModel3.current, status: fin3?.status }))
  rootModel.current = { provider: 'acp:pantheon-codex', model: 'deepseek-flash' } // 用户把这个会话的模型手切到了旧路由
  const again = svc.store.create({ title: '复用在用根', seats: ['gaea'] })
  again.dshRoom = { rootSessionId: rt.rootId, rootPreset: 'pantheon', seats: {}, createdAt: Date.now() }
  svc.store.save(again)
  await svc.dispatch('resume', { id: again.id })
  const fin2 = await settle(svc, again.id)
  check('H3 已在用的主席根不强行换模型（尊重用户现模型）：引擎按现模型走点名单兜底',
    rootModel.selected.length === 1 && fin2?.status === 'completed' && fin2.orchestration?.driver === 'plan',
    JSON.stringify({ selected: rootModel.selected.length, status: fin2?.status, driver: fin2?.orchestration?.driver }))
  const filter = (rt.ctxHandlers['agent/pre-step'] || [])[0]
  const run = async (messages, kind = 'enter') => filter({}, async () => ({ kind, messages }))
  const settleMsg = { role: 'user', source: { kind: 'subagent-settled' } }
  const taskMsg = { role: 'user', source: { kind: 'user' } }
  const goalMsg = { role: 'user', source: { kind: 'goal', goalId: 'goal-1', revision: 1, round: 1 } }
  const mixed = await run([settleMsg, taskMsg])
  const onlySettle = await run([settleMsg])
  const onlyTask = await run([taskMsg])
  const withGoal = await run([settleMsg, goalMsg])
  const skipped = await run([taskMsg], 'skip')
  check('I1 主席根结算通知滤网：摘掉子席结算通知；没有真实输入的回合空转结束；目标回合不受影响；只装一次',
    Boolean(filter) && (rt.ctxHandlers['agent/pre-step'] || []).length === 1 && !rt.log.some((x) => x[0] === 'handler-error')
      && mixed.messages.length === 1 && mixed.messages[0] === taskMsg && Array.isArray(onlySettle.messages) && onlySettle.messages.length === 0
      && onlyTask.messages.length === 1 && withGoal.messages.length === 1 && withGoal.messages[0] === goalMsg && skipped.kind === 'skip',
    JSON.stringify({ handlers: (rt.ctxHandlers['agent/pre-step'] || []).length, mixed: mixed.messages.length, onlySettle: onlySettle.messages.length, withGoal: withGoal.messages.length }))
}

// ── I2. 点名单/别名协议解析 ────────────────────────────────────────
{
  const roster = ['gaea', 'codex', 'grok', 'zcode']
  const plan = protocol.parseChairPlan('<pantheon-chair>{"action":"dispatch","calls":[{"seat":"Codex","guidance":"回应 issue-r1-1"},{"seat":"ghost"},{"seat":"GAEA","instruction":"补证据"},{"seat":"codex"}]}</pantheon-chair>', roster)
  const noEnvelope = protocol.parseChairPlan('主席觉得继续讨论。', roster)
  const wrongAction = protocol.parseChairPlan('<pantheon-chair>{"decision":"continue"}</pantheon-chair>', roster)
  const lastWins = protocol.parseChairPlan('<pantheon-chair>{"action":"dispatch","calls":[{"seat":"grok"}]}</pantheon-chair> 正文 <pantheon-chair>{"action":"dispatch","calls":[{"seat":"zcode"}]}</pantheon-chair>', roster)
  const filtered = protocol.filterChairAssignments([{ agentId: 'Codex', instruction: 'a' }, { agentId: 'GLM', instruction: 'b' }, { agentId: 'ZCode 席', instruction: 'c' }], roster)
  check('I2 点名单解析：席位别名归一、名册外与重复丢弃、只认最后一个完整信封',
    plan.malformed === false && plan.calls.length === 2 && plan.calls[0].seatId === 'codex' && plan.calls[0].guidance === '回应 issue-r1-1' && plan.calls[1].seatId === 'gaea' && plan.calls[1].guidance === '补证据'
      && lastWins.calls.length === 1 && lastWins.calls[0].seatId === 'zcode',
    JSON.stringify({ plan, lastWins }))
  check('I3 点名单解析：没有信封/信封不是 dispatch/calls 全无效都判 malformed',
    noEnvelope.malformed === false && noEnvelope.hasEnvelope === false && wrongAction.malformed === true
      && protocol.parseChairPlan('<pantheon-chair>{"action":"dispatch","calls":[{"seat":"ghost"}]}</pantheon-chair>', roster).malformed === true,
    JSON.stringify({ noEnvelope, wrongAction }))
  check('I4 派工别名：显示名/大小写/「席」后缀都归到小写 ID，归不到的计数丢弃',
    filtered.assignments.map((a) => a.agentId).join() === 'codex,zcode' && filtered.dropped === 1
      && [['Codex', 'codex'], [' zcode ', 'zcode'], ['ZCode 席', 'zcode'], ['agent: grok', 'grok'], ['「pantheon-gaea」', 'gaea'], ['GLM', '']].every(([raw, want]) => protocol.normalizeSeatRef(raw, roster) === want),
    JSON.stringify({ filtered, alias: protocol.normalizeSeatRef('agent: grok', roster) }))
}

// ── J. untilConsensus：收口被共识门拒 → 用户豁免 → 带缺口收口 ──────────
{
  const record = newRecord()
  let svc
  const rt = makeRuntime({ rootBehavior: goalChair(() => svc, record, { rounds: 2 }) })
  svc = mod.createService({ home: join(home, 'chair-consensus'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: '共识停机场', seats: ['gaea'], untilConsensus: true })
  await until(() => record.errors.some((e) => /未达全员一致/.test(e)))
  const root = rt.agents.get(rt.rootId)
  const viewActive = rt.goals.get(root)
  const runningSnap = snap(svc.store.get(out.session.id))
  const waiveOut = await svc.dispatch('waive', { id: out.session.id })
  await until(() => svc.store.get(out.session.id).status === 'completed', 15000)
  const fin = svc.store.get(out.session.id)
  check('J1 共识停机场未达全员一致：主席的收口被共识门拒绝并指向用户豁免；目标保持进行，会议既不卡死也不被强行收口',
    record.errors.length >= 1 && /未达全员一致/.test(record.errors[0]) && /豁免共识门/.test(record.errors[0]) && !/轮次上限/.test(record.errors[0])
      && viewActive?.phase === 'active' && runningSnap.status === 'running' && runningSnap.hasVerdict === false,
    JSON.stringify({ error: record.errors[0], goal: viewActive?.phase, ...runningSnap }))
  check('J2 用户豁免 → 「用户已豁免共识门」事由送达主席，主席带缺口收口并标记 Partial',
    waiveOut.ok === true && fin?.status === 'completed' && fin.verdict?.partial === true && fin.config.untilConsensusWaived === true
      && goalPrompts(rt).some((p) => /用户已豁免共识门/.test(objectiveOf(p.text))) && rt.goals.get(root)?.phase === 'complete'
      && (fin.warnings || []).some((w) => /未达成全员一致即收口（用户豁免，本场标记 Partial）/.test(w)),
    JSON.stringify({ waive: waiveOut, status: fin?.status, partial: fin?.verdict?.partial, goal: rt.goals.get(root)?.phase, warnings: (fin?.warnings || []).slice(-2).map((w) => w.slice(0, 80)) }))
}

// ── K. 目标回合数到顶自动扩容；/goal pause|resume|clear 联动 ─────────
{
  process.env.GAEA_PANTHEON_CHAIR_GOAL_ROUNDS = '8'
  const record = newRecord()
  let svc
  // 每个目标回合只点一席：四席×三轮要走完需要 12 个目标回合，超过上限 8
  const rt = makeRuntime({ rootBehavior: goalChair(() => svc, record, { rounds: 3, pick: (pending) => pending.slice(0, 1) }) })
  svc = mod.createService({ home: join(home, 'chair-goal-extend'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  delete process.env.GAEA_PANTHEON_CHAIR_GOAL_ROUNDS
  const out = await svc.dispatch('start', { title: '长会', seats: SEAT_IDS })
  const fin = await settle(svc, out.session.id, 25000)
  const root = rt.agents.get(rt.rootId)
  const okSummaries = record.summaries.filter((x) => x.ok).length
  check('K1 目标回合数到顶（上游 block round-limit）：会议还在进行就自动扩容续跑，不停场、不需人管',
    fin?.status === 'completed' && Boolean(fin.verdict?.summary) && (fin.warnings || []).some((w) => /主席目标回合数达到 8，已自动扩容到 16/.test(w))
      && rt.goals.get(root)?.phase === 'complete' && okSummaries === 3,
    JSON.stringify({ status: fin?.status, warnings: (fin?.warnings || []).filter((w) => /目标回合数/.test(w)), summaries: okSummaries, goalRounds: rt.goals.get(root)?.roundsStarted }))
}
{
  const record = newRecord()
  let svc
  const rt = makeRuntime({ rootBehavior: goalChair(() => svc, record, { rounds: 5 }) })
  svc = mod.createService({ home: join(home, 'chair-goal-ops'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const out = await svc.dispatch('start', { title: '目标操作', seats: ['gaea'] })
  const id = out.session.id
  const root = rt.agents.get(rt.rootId)
  await until(() => moderationsOf(svc.store.get(id)).length >= 1)
  await root.whenIdle() // 等当前链跑完：此刻下一目标回合已预留未启动（上游同款时序），对目标的变更先于它生效
  let view = rt.goals.get(root)
  const firstGoalId = view.id
  rt.goals.pause(root, { id: view.id, revision: view.revision }) // 用户在主对话 /goal pause
  await settle(svc, id)
  const pausedSnap = snap(svc.store.get(id))
  const pausedGoal = rt.goals.get(root)?.phase
  const promptsWhilePaused = goalPrompts(rt).length
  await sleep(80)
  view = rt.goals.get(root)
  rt.goals.resume(root, { id: view.id, revision: view.revision }) // 用户 /goal resume
  const resumedOk = await until(() => moderationsOf(svc.store.get(id)).length >= 2)
  await root.whenIdle()
  view = rt.goals.get(root)
  rt.goals.clear(root, { id: view.id, revision: view.revision }) // 用户 /goal clear
  await settle(svc, id)
  const clearedSnap = snap(svc.store.get(id))
  await svc.dispatch('resume', { id })
  await until(() => svc.store.get(id).status === 'completed', 15000)
  const fin = svc.store.get(id)
  check('K2 /goal pause：目标被暂停 → 会议转 interrupted、不再有目标回合；/goal resume → 会议回到 running 并继续主持',
    pausedSnap.status === 'interrupted' && /主对话按停止或 \/goal pause/.test(pausedSnap.error) && pausedGoal === 'paused' && promptsWhilePaused >= 2
      && resumedOk === true && fin?.status === 'completed',
    JSON.stringify({ ...pausedSnap, goal: pausedGoal, resumedOk }))
  check('K3 /goal clear：目标被清除 → 会议转 interrupted 并说明；面板续跑重建目标（新目标 id）并主持到收口',
    clearedSnap.status === 'interrupted' && /主席目标被清除/.test(clearedSnap.error) && rt.goals.get(root)?.id !== firstGoalId && fin?.status === 'completed' && Boolean(fin.verdict?.summary),
    JSON.stringify({ ...clearedSnap, firstGoalId, newGoalId: rt.goals.get(root)?.id, status: fin?.status }))
}

// ── L. ACP 写入器幽灵卡回归 ────────────────────────────────────────
{
  const { AcpTurnRunner } = await import(pathToFileURL(join(repoRoot, 'plugins/@goodjin2/dsh-acp-agent/lib/src/runner.js')).href)
  const { makeContentWriter } = await import(pathToFileURL(join(repoRoot, 'plugins/@goodjin2/dsh-acp-agent/lib/src/content-writer.js')).href)
  const { zcodeDialect } = await import(pathToFileURL(join(repoRoot, 'plugins/@goodjin2/dsh-acp-agent/lib/src/dialects/zcode.js')).href)
  const frame = (update) => ({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 's', update } })
  const CALL = 'call_257191744d664812bfeb0c49'
  // 重放真机帧序（2026-12-18：ZCode 席 plan 模式拒掉 pwsh 后，桥对这条失败调用持续发
  // 无身份心跳，后续段折成 tool/{} 幽灵卡，会话日志 v4 关系校验整份不可加载）。
  const replay = (undoPatch) => {
    const events = []
    let seq = 0
    const append = (type, payload, intent) => { events.push({ seq: ++seq, type, payload, intent }); return { seq } }
    const runner = Object.create(AcpTurnRunner.prototype)
    Object.assign(runner, {
      options: { dialect: zcodeDialect }, stream: undefined, proseBoundaries: new Map(), toolStartedAt: new Map(),
      settledCards: new Set(), writtenCards: new Set(), subagentTools: new Map(), parentSessionId: undefined, subagents: undefined,
    })
    const scope = (step) => { runner.liveCards = { turn: 2, step, write: makeContentWriter(append), written: new Set(), settled: new Set(), streamed: new Set(), tools: new Map(), deltaToolByIndex: new Map() } }
    scope(1)
    runner.writeToolFrame(frame({ sessionUpdate: 'tool_call', toolCallId: CALL, title: 'Bash: pwsh -NoProfile -Command dir', kind: 'execute', status: 'pending', rawInput: { command: 'pwsh -NoProfile -Command dir' } }))
    runner.writeToolFrame(frame({ sessionUpdate: 'tool_call_update', toolCallId: CALL, status: 'failed', content: [{ type: 'content', content: { type: 'text', text: 'Plan mode only allows read-only, non-destructive tools' } }] }))
    const afterStep1 = events.length
    if (undoPatch) runner.settledCards.clear() // 负向对照：退回补丁前的状态
    scope(5)
    runner.writeToolFrame(frame({ sessionUpdate: 'tool_call_update', toolCallId: CALL, status: 'in_progress' }))
    runner.writeToolFrame(frame({ sessionUpdate: 'tool_call_update', toolCallId: CALL, status: 'failed', content: [{ type: 'content', content: { type: 'text', text: 'Plan mode only allows read-only, non-destructive tools' } }] }))
    const tail = events.slice(afterStep1)
    return {
      phantom: tail.some((e) => e.type === 'tool/call' && e.payload.name === 'tool'),
      replaceOfOld: tail.some((e) => e.type === 'tool/result' && e.intent && e.intent.surfaceOp && e.intent.surfaceOp.op === 'replace'),
    }
  }
  const patched = replay(false)
  const undone = replay(true)
  check('L1 幽灵卡回归：失败工具调用在后续段不再折成 tool/{} 幽灵卡，也不跨生命周期替换', !patched.phantom && !patched.replaceOfOld, JSON.stringify(patched))
  check('L2 负向对照：撤销补丁（清空已结算卡账本）后同样的帧序会重现幽灵卡——本回归真能抓到', undone.phantom || undone.replaceOfOld, JSON.stringify(undone))
}

// ── 主席信封与派工回执的纯函数回归（2026-12-19 审计）──
{
  const env = protocol.parseChairEnvelope('主席开场。现在请两位表态。\n<pantheon-chair>{"assignments":[{"agentId":"zcode","instruction":"先复核 A"}]}</pantheon-chair>\n接下来按顺序发言。')
  check('信封：闭合标签之后的可见文本一个字符不少（此前按 open+closeIdx 切片，信封不在段首就多截掉 open 个字）', env.visible === '主席开场。现在请两位表态。\n\n接下来按顺序发言。' && env.assignments.length === 1, JSON.stringify(env))
  const session = {
    contributions: [{ id: 'c1', seatId: 'chairman', round: 1, phase: 'moderation', chairAssignments: [{ agentId: 'zcode', instruction: '先复核 A' }, { agentId: 'grok', instruction: '补数据' }] }],
    seatAbsent: { 'grok@1': '鉴权失败' },
  }
  const rc = protocol.chairAssignmentReceipts(session, (id) => ({ zcode: 'ZCode 席', grok: 'Grok 席' })[id])
  check('回执：席位名取调用方给的显示名、缺席席位标 unavailable 并带原因（V5 无 participants）', rc.length === 2 && rc[0].seatName === 'ZCode 席' && rc[0].status === 'pending' && rc[1].seatName === 'Grok 席' && rc[1].status === 'unavailable' && rc[1].detail === '鉴权失败', JSON.stringify(rc))
  const bare = protocol.chairAssignmentReceipts(session)
  check('回执：不给取名函数时回落到席位 id', bare[0].seatName === 'zcode', JSON.stringify(bare[0]))

  // ── 席位就位轮等待（waitForAgentIdle）：子席引擎卡住不收尾时不能无限等 ──
  {
    const t0 = Date.now()
    let cancelled = 0
    let timedOut = ''
    try {
      await mod.waitForAgentIdle({ whenIdle: () => new Promise(() => {}) }, { timeoutMs: 80, onTimeout: () => { cancelled += 1 } })
    } catch (e) { timedOut = e.message }
    check('就位轮：whenIdle 永不收尾 → 按超时拒绝、掐掉卡住的回合（此前只有用户终止能解开）', /就位轮超时/.test(timedOut) && cancelled === 1 && Date.now() - t0 < 2000, JSON.stringify({ timedOut, cancelled }))
    let idleOk = false
    await mod.waitForAgentIdle({ whenIdle: () => Promise.resolve() }, { timeoutMs: 1000 }).then(() => { idleOk = true })
    check('就位轮：whenIdle 收尾 → 放行（超时不触发）', idleOk)
    const ctl = new AbortController()
    let aborted = ''
    mod.waitForAgentIdle({ whenIdle: () => new Promise(() => {}) }, { signal: ctl.signal, timeoutMs: 5000 }).catch((e) => { aborted = e.message })
    ctl.abort()
    await new Promise((r) => setTimeout(r, 20))
    check('就位轮：点名被终止 → 立刻以「已被终止」拒绝', /已被终止/.test(aborted), aborted)
    let propagated = ''
    try { await mod.waitForAgentIdle({ whenIdle: () => Promise.reject(new Error('engine gone')) }, { timeoutMs: 5000 }) } catch (e) { propagated = e.message }
    check('就位轮：whenIdle 拒绝 → 原因原样带出', propagated === 'engine gone', propagated)
    let noAgent = false
    await mod.waitForAgentIdle(null, { timeoutMs: 50 }).then(() => { noAgent = true })
    check('就位轮：拿不到 agent（无 whenIdle 服务）→ 视为就绪', noAgent)
  }
}

// ── M. 同室续议（2026-12-27 用户报「收口后想在本场结论上接着议下一个问题，无法继续」）────
// 收口后用户在同一个主对话里提出新问题并要各席论证：主席调续议 → 在本会场开承接场次——
// 主席根与四席的席位会话都不变、父场终局进新场简报、轮次从第 1 轮重起、由主持目标续跑到收口。
// 护栏：未收口不能续 / 一场只续一次 / 会场同时只有一场 / 被接替的父场不能 resume 回来抢根 /
// 父场的收尾动作（删档式 stopChair）不掐续议场次的根回合、不摘根索引 / 父场旧目标的迟到事件不落错场次。
{
  const record = newRecord()
  let svc
  let parentId = ''
  let chatOut = null
  let chatError = ''
  const rt = makeRuntime({
    rootBehavior: goalChair(() => svc, record, {
      rounds: 2,
      // 用户回合里主席调续议工具（宿主实现就是 continueSession）
      onChat: async (s, text) => {
        try { chatOut = await s.continueSession(s.store.get(parentId), { title: '下一步往哪走', context: '用户原话：' + text }) }
        catch (e) { chatError = String((e && e.message) || e) }
        return { text: '已开续议，四席开始论证。' }
      },
    }),
    seatReply: async (preset, text) => {
      await sleep(100) // 把续议场次拖在 running，给护栏断言留窗口
      const round = Number((/当前是第\s*(\d+)\s*轮/.exec(text) || [])[1] || 0)
      return { text: '本轮陈词 MARK-' + preset + '-r' + round + '：证据一致。\n共识状态：仍有分歧\n剩余分歧：待核验\n置信度：高' }
    },
  })
  svc = mod.createService({ home: join(home, 'chair-continue-room'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const first = await svc.dispatch('start', { title: '第一场', seats: SEAT_IDS, path: 'independent' })
  parentId = first.session.id
  const fin1 = await settle(svc, parentId, 25000)
  const root = rt.agents.get(rt.rootId)
  const goal1 = rt.goals.get(root)
  const seatsBefore = JSON.stringify(fin1.dshRoom.seats)
  const startsBefore = rt.starts.length
  const verdictBefore = JSON.stringify(fin1.verdict)
  const seatPromptsBefore = rt.prompts.filter((p) => p.kind === 'seat' && !/请确认就位/.test(p.text)).length
  // 用户在同一个主对话里接着问（2026-12-27 09:18 真机原话「各席论证后你在回答」）
  root.followup({ id: 'user-continue-1', role: 'user', content: [{ type: 'text', text: '各席论证后你再回答：下一步往哪走' }], source: { kind: 'user' } })
  await until(() => chatOut !== null || chatError, 6000)
  const second = chatOut
  check('M1 收口后用户在主对话里接着问 → 续议场次建档即开跑：承接父场、同一个主席根',
    Boolean(second) && !chatError && second.parentId === parentId && second.status === 'running'
      && second.dshRoom.rootSessionId === rt.rootId && fin1.dshRoom.rootSessionId === rt.rootId && second.dshRoom.continuedFrom === parentId
      && svc.store.get(parentId).continuedBy === second?.id,
    JSON.stringify({ chatError, second: second && { id: second.id, status: second.status, parentId: second.parentId, root: second.dshRoom?.rootSessionId } }))
  check('M2 四席沿用父场的席位会话：不新建主席根、不新建子席',
    Boolean(second) && JSON.stringify(second.dshRoom.seats) === seatsBefore && rt.starts.length === startsBefore && rt.creates.length === 1,
    JSON.stringify({ seatsSame: second ? JSON.stringify(second.dshRoom.seats) === seatsBefore : null, starts: rt.starts.length, creates: rt.creates.length }))
  check('M3 父场终局与「同室」说明进新场简报',
    Boolean(second) && /【同室续议】/.test(second.brief.context) && second.brief.context.includes('核心结论：' + String(fin1.verdict.summary).slice(0, 800))
      && second.brief.context.includes('【续议承接 · 父场 ' + parentId + ' 的终局小结】') && second.brief.context.includes('用户原话：'),
    second ? second.brief.context.slice(0, 260) : chatError)
  // 续议场次还在跑：父场的收尾动作与旧目标的迟到事件都不得伤到它
  const goal2 = rt.goals.get(root)
  svc.stopChair(parentId, { final: true })
  rt.emit('goal/changed', { agent: root, change: { operation: 'complete', ref: { id: goal1.id, revision: 99 }, goal: { id: goal1.id, phase: 'complete' } } })
  await sleep(60)
  const mid = svc.store.get(second?.id)
  check('M4 护栏：删档式收掉父场（stopChair final）+ 父场旧目标的迟到 complete 事件 → 续议场次照跑、根上的目标不被误停',
    Boolean(second) && mid?.status === 'running' && goal2?.id !== goal1.id
      && rt.goals.get(root)?.id === goal2?.id && rt.goals.get(root)?.phase === 'active' && rt.goals.get(root)?.activation === 'armed',
    JSON.stringify({ status: mid?.status, error: mid?.error, goal: rt.goals.get(root) && { id: rt.goals.get(root).id, phase: rt.goals.get(root).phase, activation: rt.goals.get(root).activation }, goal1: goal1.id, goal2: goal2?.id }))
  const eResume = await svc.dispatch('resume', { id: parentId }).then(() => '', (e) => e.message)
  const eDouble = await svc.continueSession(svc.store.get(parentId), { title: '再续一次' }).then(() => '', (e) => e.message)
  const eParentDispatch = await svc.chairDispatch(svc.store.get(parentId), { seat: 'codex' })
  check('M5 护栏：被接替的父场不能 resume、不能再次续议、不能再点名——拒绝信息指向续议场次',
    /续议为场次/.test(eResume) && eResume.includes(second.id) && /已经续议过了/.test(eDouble) && eDouble.includes(second.id)
      && eParentDispatch.ok === false && /已续议为场次/.test(eParentDispatch.error) && eParentDispatch.error.includes(second.id),
    JSON.stringify({ eResume, eDouble, eParentDispatch: eParentDispatch.error }))
  const fin2 = await settle(svc, second.id, 30000)
  const turns2 = record.turns.filter((t) => sessionIdOf(t.objective) === second.id)
  check('M6 续议场次由主持目标续跑到收口：轮次从第 1 轮重起，主席直播照挂（根索引没被父场收尾摘掉），目标文本写明是续议',
    fin2?.status === 'completed' && Boolean(fin2.verdict?.summary) && roundsOf(fin2).join() === '1,2' && turns2.length >= 2
      && turns2.every((t) => t.chairLive === true && t.status === 'running') && turns2.every((t) => /本场是续议（承接父场 /.test(t.objective)),
    JSON.stringify({ status: fin2?.status, error: fin2?.error, rounds: roundsOf(fin2 || {}), turns: turns2.map((t) => t.chairLive + ':' + t.status), objective: turns2[0]?.objective.slice(-80) }))
  check('M7 父场原样封存：状态与终局不变；会场按主席根取到的是续议场次',
    svc.store.get(parentId).status === 'completed' && JSON.stringify(svc.store.get(parentId).verdict) === verdictBefore
      && (await svc.roomByRoot(rt.rootId))?.id === second.id && (await svc.dispatch('room', { rootSessionId: rt.rootId })).session.id === second.id,
    JSON.stringify({ parent: snap(svc.store.get(parentId)), room: (await svc.roomByRoot(rt.rootId))?.id }))
  const seatAfter = rt.prompts.filter((p) => p.kind === 'seat' && !/请确认就位/.test(p.text)).slice(seatPromptsBefore)
  const byPreset = (preset) => [...new Set(rt.prompts.filter((p) => p.preset === preset && !/请确认就位/.test(p.text)).map((p) => p.id))]
  check('M8 续议的任务书发进同一批席位会话，每份都带着父场结论与「同室」说明',
    seatAfter.length === 8 && ['pantheon-gaea', 'pantheon-codex', 'pantheon-grok', 'pantheon-zcode'].every((p) => byPreset(p).length === 1)
      && seatAfter.every((p) => /【同室续议】/.test(p.text) && /核心结论：主席主驱冒烟终局/.test(p.text)),
    JSON.stringify({ prompts: seatAfter.length, perPreset: ['pantheon-gaea', 'pantheon-codex', 'pantheon-grok', 'pantheon-zcode'].map((p) => byPreset(p).length), withCarry: seatAfter.filter((p) => /【同室续议】/.test(p.text)).length }))
  const eClosed = await svc.chairDispatch(svc.store.get(second.id), { seat: 'codex' })
  check('M9 已收口、还没续议的场次被点名 → 拒绝并指引用 pantheon_session_continue（此前只回「不能再点名」，主席只能让用户去面板另开一场）',
    eClosed.ok === false && /pantheon_session_continue/.test(eClosed.error) && /直接回答/.test(eClosed.error), eClosed.error)
}

// 带主席根的 start：根上那场已收口 → 同室续议；会场里还有场在跑 → 拒绝
{
  let svc
  const rt = makeRuntime({
    rootBehavior: goalChair(() => svc, newRecord(), { rounds: 1 }),
    seatReply: async (preset, text) => {
      await sleep(250) // 把续议场次拖在 running，给护栏断言留窗口
      const round = Number((/当前是第\s*(\d+)\s*轮/.exec(text) || [])[1] || 0)
      return { text: '本轮陈词 MARK-' + preset + '-r' + round + '：证据一致。\n共识状态：仍有分歧\n剩余分歧：待核验\n置信度：高' }
    },
  })
  svc = mod.createService({ home: join(home, 'chair-continue-start'), inject: { dsh: rt.runtime, probeAllSeats: allAvailable } })
  const a = await svc.dispatch('start', { title: 'A', seats: SEAT_IDS, path: 'independent' })
  await settle(svc, a.session.id, 25000)
  const cont = await svc.dispatch('start', { rootSessionId: rt.rootId, title: 'B', context: '接着 A 议' })
  check('M10 根上那场已收口：带同一个根 start → 不另建主席根，同室续议（自动承接）',
    cont.continued === true && cont.session.parentId === a.session.id && cont.session.dshRoom.rootSessionId === rt.rootId
      && cont.session.dshRoom.continuedFrom === a.session.id && cont.session.status === 'running' && rt.creates.length === 1,
    JSON.stringify({ cont: cont.continued, parent: cont.session?.parentId, root: cont.session?.dshRoom?.rootSessionId, status: cont.session?.status, creates: rt.creates.length }))
  const eRunning = await svc.continueSession(svc.store.get(cont.session.id), { title: 'x' }).then(() => '', (e) => e.message)
  const eStart = await svc.dispatch('start', { rootSessionId: rt.rootId, title: 'Y' }).then(() => '', (e) => e.message)
  const eOld = await svc.dispatch('resume', { id: a.session.id }).then(() => '', (e) => e.message)
  check('M11 护栏：没收口的场次不能续议；会场里有场在跑时同根不能再 start；父场不能 resume',
    /还没有收口/.test(eRunning) && /已经绑定议题/.test(eStart) && /续议为场次/.test(eOld), JSON.stringify({ eRunning, eStart, eOld }))
  const finB = await settle(svc, cont.session.id, 30000)
  const cont2 = await svc.dispatch('start', { rootSessionId: rt.rootId, title: 'C' })
  const finC = await settle(svc, cont2.session.id, 30000)
  check('M12 续议场次收口后可以链式再续（承接最新一场），三场共用一个主席根与同一批席位',
    cont2.continued === true && cont2.session.parentId === cont.session.id && finB?.status === 'completed' && finC?.status === 'completed'
      && rt.creates.length === 1 && rt.starts.length === 4 && (await svc.roomByRoot(rt.rootId))?.id === cont2.session.id,
    JSON.stringify({ parent: cont2.session?.parentId, finB: finB?.status, finC: finC?.status, creates: rt.creates.length, starts: rt.starts.length }))
}

// 续议时席位全不可用：建档但不开跑，如实警示（不伪造开跑）
{
  let svc
  let avail = true
  const rt = makeRuntime({ rootBehavior: goalChair(() => svc, newRecord(), { rounds: 1 }) })
  svc = mod.createService({ home: join(home, 'chair-continue-noseats'), inject: {
    dsh: rt.runtime,
    probeAllSeats: async () => seatsMod.SEAT_DEFS.map((def) => ({ ...def, available: avail, ...(avail ? {} : { reason: 'smoke: 续议时席位全不可用' }) })),
  } })
  const a = await svc.dispatch('start', { title: 'A', seats: SEAT_IDS, path: 'independent' })
  await settle(svc, a.session.id, 25000)
  avail = false
  const cont = await svc.dispatch('start', { rootSessionId: rt.rootId, title: 'B' })
  const b = svc.store.get(cont.session.id)
  check('M13 续议时名册席位全部不可用：续议场次停在 briefing 并说明原因，不给主席建目标',
    cont.continued === true && b.status === 'briefing' && /名册席位全部不可用/.test((b.warnings || []).join())
      && rt.goals.get(rt.agents.get(rt.rootId))?.phase === 'complete',
    JSON.stringify({ status: b.status, warnings: (b.warnings || []).slice(-2), goal: rt.goals.get(rt.agents.get(rt.rootId))?.phase }))
}

// ── N. vendored ACP 行的 workspace/session-stop 载荷归一（2026-12-28 升 DSH 0.4.0-rc.1）──
// 0.4.0 派发 { sessionIds }（归档带 stopActivity 点名一条；永久删除点名整组、根在前），
// rc.4 及以前派发 { sessionId }。旧监听器只读 payload.sessionId，在 0.4.0 上读到 undefined
// 即早退——归档 / 删除会话时 ACP 外部连接不会关。归一函数两种形状都认、其余形状点名零条。
{
  const { stoppedSessionIds } = await import(pathToFileURL(join(repoRoot, 'plugins/@goodjin2/dsh-acp-agent/lib/src/plugin.js')).href)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  check('N1 停止载荷：0.4.0 的 { sessionIds } 整组点名（顺序保留，根在前）',
    same(stoppedSessionIds({ sessionIds: ['session-root', 'session-child'] }), ['session-root', 'session-child']))
  check('N2 停止载荷：rc.4 的 { sessionId } 单条照认（回退旧基座时拿到的仍是旧形状）',
    same(stoppedSessionIds({ sessionId: 'session-solo' }), ['session-solo']))
  check('N3 停止载荷：列表里的非字符串被滤掉；列表在场时不回落读 sessionId',
    same(stoppedSessionIds({ sessionIds: ['ok', 7, null, { id: 'x' }], sessionId: 'ignored' }), ['ok']))
  check('N4 停止载荷：空 / null / 不相干的载荷点名零条，不抛',
    ['', null, undefined, 42, 'x', {}, { foo: 1 }].every((payload) => same(stoppedSessionIds(payload), [])))
  // 监听器确实逐条走归一结果——lib 是手改的（上游构建链不在库内），源码与产物两头都钉。
  // 只看 session-stop 处理器本体（到下一个 ctx.on 为止）：相邻的 workspace/restart-agent
  // 处理器读 payload.sessionId 是它自己的契约，不在本条断言范围。
  const stopHandlerNormalized = (text) => {
    const start = text.indexOf("ctx.on('workspace/session-stop', payload => {")
    const end = start < 0 ? -1 : text.indexOf('ctx.on(', start + 10)
    const body = start < 0 ? '' : text.slice(start, end < 0 ? undefined : end)
    return /ctx\.on\('workspace\/session-stop', payload => \{\s*(?:\/\/[^\n]*\n\s*)*for \(const sessionId of stoppedSessionIds\(payload\)\)/.test(body)
      && !/payload\.sessionId/.test(body)
  }
  for (const rel of ['src/plugin.ts', 'lib/src/plugin.js']) {
    check(`N5 ${rel}：session-stop 监听器遍历 stoppedSessionIds，不再单读 payload.sessionId 早退`,
      stopHandlerNormalized(readFileSync(join(repoRoot, 'plugins/@goodjin2/dsh-acp-agent', rel), 'utf8')))
  }
  // 量具有牙：旧监听器（单读 sessionId 早退）必须判否；后面跟着读 sessionId 的 restart-agent
  // 处理器不得误伤（第一版负向正则就是在这里把相邻处理器当成了残留）。
  check('N6 量具负向对照：旧形状判否、相邻 restart-agent 处理器不误伤',
    stopHandlerNormalized("ctx.on('workspace/session-stop', payload => {\n  for (const sessionId of stoppedSessionIds(payload)) {\n    gateway.close(sessionId)\n  }\n})\n\nctx.on('workspace/restart-agent', payload => {\n  const sessionId = payload.sessionId\n  if (typeof sessionId !== 'string') return\n})\n")
      && !stopHandlerNormalized("ctx.on('workspace/session-stop', payload => {\n  const sessionId = payload.sessionId\n  if (typeof sessionId !== 'string') return\n  gateway.close(sessionId)\n})\n")
      && !stopHandlerNormalized(''))
}

console.log(`pantheon chair smoke: ${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
