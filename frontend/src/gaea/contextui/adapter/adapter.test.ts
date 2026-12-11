import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentNetwork } from '../../lib/types'
import type { ContextInsightsView, ContextTimeline, FamilyEventStreamView } from '../../lib/types/context'
import type { SubagentRunsView } from '../../lib/types/subagent'
import type { FleetDetail } from '../vendor/src/shared/types'
import { settledVariantOf } from '../vendor/src/client/fleetDetail'
import { saveContextUiPref, CONTEXT_PREFS_STORAGE_KEY } from '../../lib/contextPrefs'
import { makeSessionPage, subagentRefOf } from './contentPage'
import { fleetBatchValue, fleetDetailValue, fleetSummaryValue, settledSentenceOf, type FleetSource } from './fleet'
import { makeHost, nestedOf, upstreamLocaleOf } from './host'
import {
  dayKeyOf,
  includeArchivedOf,
  overviewPartValue,
  pageValue,
  rangeKeyOf,
  sessionsOf,
  sortSessions,
  summaryValue,
  tallyValue,
  usdOf,
  workspaceKeyOf,
} from './overview'
import {
  installRouteHub,
  registerBoard,
  registerSession,
  resetRouteHub,
  type ContextSource,
} from './routeHub'
import {
  buildSessionsSnapshot,
  createSessionsFace,
  membersOfNetwork,
  modeOfRun,
  phaseOf,
  sessionsKeyOf,
  type SessionMemberInput,
  type SessionsInput,
} from './sessionsFace'
import { USD_PER_CNY, timelineRevOf, toUpstreamTimeline } from './snapshot'

const ts = 1750000000 // unix 秒
const SESSION = 'D:/proj/.gaea/sessions/work/s1.jsonl'

function timelineOf(total: number, seq: number): ContextTimeline {
  return {
    ok: true, window: 200_000,
    current: { system: 1, tools: 2, user: 3, inject: 4, skill: 5, assistant: 6, tool: total },
    stats: { turns: 1, steps: 1, injects: 0, compacts: 0, prunes: 0, toolCalls: 1, images: 0 },
    requests: [{ seq, responseSeq: seq + 1, ts, turn: 1, step: 1, category: { system: 1, tools: 2, user: 3, inject: 4, skill: 5, assistant: 6, tool: total }, promptTokens: 10, outputTokens: 5, cacheHitTokens: 7, cacheMissTokens: 3 }],
    events: [], nodes: [], archive: [], files: [], commands: [],
  }
}

const NETWORK: AgentNetwork = {
  ok: true, window: 200_000,
  root: {
    id: 'root', name: 'main', kind: 'root', status: 'completed', toolCalls: 3, errors: 0, tokens: 0, firstTs: ts - 100, lastTs: ts - 5,
    children: [
      { id: 'sa_a', name: '核对工程量', kind: 'subagent', status: 'completed', task: '核对工程量', model: 'glm-x', toolCalls: 1, errors: 0, tokens: 0, firstTs: ts - 50, lastTs: ts - 20 },
      { id: 'sa_b', name: '整理证据', kind: 'subagent', status: 'running', task: '整理证据', toolCalls: 0, errors: 0, tokens: 0, firstTs: ts - 10 },
    ],
  },
}

const RUNS: SubagentRunsView = {
  available: true, total: 3, running: 1,
  runs: [
    { ref: 'sa_a', status: 'completed', kind: 'subagent', model: 'glm-x', task: '核对工程量', answer: '核对完毕：清单 12 项，工程量与图纸一致。', toolCalls: 1, createdAt: '2025-06-15T15:05:50Z', updatedAt: '2025-06-15T15:06:20Z' },
    { ref: 'sa_b', status: 'running', kind: 'subagent', task: '整理证据', lastText: '正在翻第三份材料…', toolCalls: 0, createdAt: '2025-06-15T15:06:50Z', updatedAt: '2025-06-15T15:06:55Z' },
    { ref: 'mt_1', status: 'completed', kind: 'model_tool', tool: 'vision', task: '识别报表截图', answer: '季度报表', toolCalls: 0, createdAt: '2025-06-15T15:06:30Z', updatedAt: '2025-06-15T15:06:31Z' },
  ],
}

const FAMILY: FamilyEventStreamView = {
  ok: true, scanned: 2, refs: ['sa_a', 'sa_b'],
  events: [
    { seq: 3, ts: ts - 90, agent: 'main', kind: 'message', role: 'user', text: '帮我核对工程量' },
    { seq: 9, ts: ts - 50, agent: 'sa_a', kind: 'dispatch', text: '核对黄甲项目的工程量清单，逐项对照图纸' },
    { seq: 12, ts: ts - 30, agent: 'sa_a', kind: 'message', role: 'user', text: '顺便把混凝土那一项单独列出来' },
    { seq: 15, ts: ts - 20, agent: 'sa_a', kind: 'report', ref: 'sa_a', text: '核对完毕：清单 12 项…' },
    { seq: 21, ts: ts - 5, agent: 'main', kind: 'message', role: 'assistant', text: '收到，我来汇总' },
  ],
  totals: { rootTokens: 0, subTokens: 0, subCount: 2 },
}

function fleetSource(): FleetSource {
  return { network: NETWORK, family: FAMILY, runs: RUNS, transcripts: new Map() }
}

// ─── sessionsFace ───

describe('sessionsFace：常驻会话面', () => {
  it('状态 → 成员阶段；运行类型 → 模式', () => {
    expect(phaseOf('queued')).toBe('provisioning')
    expect(phaseOf('running')).toBe('active')
    expect(phaseOf('completed')).toBe('active')
    expect(phaseOf('error')).toBe('failed')
    expect(phaseOf('aborted')).toBe('failed')
    expect(modeOfRun(RUNS.runs[2])).toBe('one-shot')
    expect(modeOfRun(RUNS.runs[0])).toBe('continuable')
    expect(modeOfRun(undefined)).toBe('continuable')
  })

  it('智能体网络的子节点（跳过折叠卡）与运行台账按 ref 对起来', () => {
    const net: AgentNetwork = { ...NETWORK, root: { ...NETWORK.root, children: [
      { ...NETWORK.root.children![0] },
      { id: 'fold_1', name: '已完成 3', kind: 'fold', status: 'completed', toolCalls: 0, errors: 0, tokens: 0, children: [
        { id: 'sa_b', name: '', kind: 'subagent', status: 'queued', toolCalls: 0, errors: 0, tokens: 0 },
      ] },
    ] } }
    const members = membersOfNetwork(net, RUNS)
    expect(members.map((m) => [m.id, m.name, m.status, m.mode])).toEqual([
      ['sa_a', '核对工程量', 'completed', 'continuable'],
      ['sa_b', '整理证据', 'queued', 'continuable'],
    ])
  })

  it('快照：主会话行 + 子代理行（各自的投影、时间戳、模式与计时）', () => {
    const input: SessionsInput = {
      rootId: SESSION, title: 'main', cwd: 'D:/proj', running: true, rootTs: ts - 5,
      rootTimeline: timelineOf(10, 7),
      members: [
        { id: 'sa_a', name: '核对工程量', status: 'completed', task: '核对工程量', mode: 'continuable', firstTs: ts - 50, lastTs: ts - 20, timeline: timelineOf(20, 30) },
        { id: 'sa_b', name: '整理证据', status: 'running', task: '整理证据', mode: 'continuable', firstTs: ts - 10 },
      ],
    }
    const now = ts * 1000 + 1234
    const snap = buildSessionsSnapshot(input, now)
    expect(Object.keys(snap.byId)).toEqual([SESSION, 'sa_a', 'sa_b'])
    const root = snap.byId[SESSION]
    expect(root).toMatchObject({ title: 'main', running: true, cwd: 'D:/proj', updatedAt: now })
    expect(root.origin).toBeUndefined()
    const a = snap.byId.sa_a
    expect(a).toMatchObject({ parentId: SESSION, origin: 'subagent', running: false, updatedAt: (ts - 20) * 1000 })
    const pa = a.projectionValues as Record<string, unknown>
    expect((pa.contextTimeline as { requests: { seq: number }[] }).requests[0].seq).toBe(31)
    expect(pa.contextPressure).toEqual({ pressureTokens: 41, contextWindow: 200_000 })
    expect(pa.tokenUsage).toEqual({ uncachedInputTokens: 3, outputTokens: 5, cacheReadTokens: 7, cacheWriteTokens: 0 })
    expect(pa.subagentTiming).toEqual({ settledMs: 30_000 })
    expect(pa.subagent).toEqual({ mode: 'continuable', label: '核对工程量' })
    const pb = snap.byId.sa_b.projectionValues as Record<string, unknown>
    expect(pb.contextTimeline).toBeUndefined()
    // settledMs 是上游必填位：没有已结算的时长也要给 0（漏了它 Duration 算成 NaN）。
    expect(pb.subagentTiming).toEqual({ settledMs: 0, active: { since: (ts - 10) * 1000, through: now } })
    const team = pa.agentTeam as { enabled: boolean; members: { id: string; role: string; phase: string }[] }
    expect(team.enabled).toBe(true)
    expect(team.members.map((m) => [m.id, m.role, m.phase])).toEqual([[SESSION, 'lead', 'active'], ['sa_a', 'teammate', 'active'], ['sa_b', 'teammate', 'active']])
    // 上游 SidebarSubagentCatalogEntry.createdAt = epoch ms，由 firstTs（unix 秒）换算。
    expect(pa.subagentCatalog).toEqual([
      { id: 'sa_a', createdAt: (ts - 50) * 1000, name: '核对工程量', label: '核对工程量', mode: 'continuable' },
      { id: 'sa_b', createdAt: (ts - 10) * 1000, name: '整理证据', label: '整理证据', mode: 'continuable' },
    ])
  })

  it('目录条目：成员没有 firstTs 时 createdAt 记 0 而不是缺字段', () => {
    const snap = buildSessionsSnapshot(
      { rootId: SESSION, title: 'main', running: false, members: [{ id: 'sa_x', name: '无时间', status: 'completed' }] },
      1000,
    )
    const pa = snap.byId[SESSION].projectionValues as Record<string, unknown>
    expect(pa.subagentCatalog).toEqual([{ id: 'sa_x', createdAt: 0, name: '无时间', label: '无时间', mode: 'continuable' }])
  })

  it('update：内容变了才换快照并通知；没变时同一个快照对象', () => {
    const face = createSessionsFace()
    const listener = vi.fn()
    face.list.subscribe(listener)
    const refresher = vi.fn()
    face.setRefresher(refresher)
    const base: SessionsInput = { rootId: SESSION, title: 'main', running: false, rootTimeline: timelineOf(10, 7), members: [] }
    expect(face.update(base, 1000).changed).toBe(true)
    const first = face.list.getSnapshot()
    expect(face.update({ ...base, rootTimeline: timelineOf(11, 7) }, 2000).changed).toBe(false)
    expect(face.list.getSnapshot()).toBe(first)
    expect(listener).toHaveBeenCalledTimes(1)
    const next = face.update({ ...base, rootTimeline: timelineOf(10, 8) }, 3000)
    expect(next.changed).toBe(true)
    expect(next.changedMembers).toEqual([SESSION])
    expect(face.list.getSnapshot()).not.toBe(first)
    expect(listener).toHaveBeenCalledTimes(2)
    const member: SessionMemberInput = { id: 'sa_a', name: 'a', status: 'completed', timeline: null }
    const third = face.update({ ...base, rootTimeline: timelineOf(10, 8), members: [member] }, 4000)
    expect(third.changed).toBe(true)
    // 新成员第一次出现也算它的时间线有变化（主会话没变）。
    expect(third.changedMembers).toEqual(['sa_a'])
    expect(face.subagentAddress?.('sa_a')).toEqual({ parentSessionId: SESSION, childSessionId: 'sa_a', mode: 'continuable' })
    expect(face.subagentAddress?.(SESSION)).toBeUndefined()
    expect(sessionsKeyOf({ ...base, members: [member] })).toContain('sa_a|a|completed|')
    void face.refreshSubagents(SESSION)
    expect(refresher).toHaveBeenCalledWith(SESSION)
  })

  it('成员 head 的用量进上游费用分列：有单价的给费用，没单价的只给 token，嵌套成员整棵子树都算', async () => {
    const { subagentCostFoldOf } = await import('../vendor/src/client/agentTree')
    // 成员 head 的线形（GaeaSubagentContextView）：成员自己的用量行逐请求落回——请求带
    // provider/model（用量行盖戳）与真实 token；带单价的提供方再有逐请求费用、rate 与累计费用。
    const member = (rows: Array<[prompt: number, hit: number, output: number]>, priced: boolean): ContextTimeline => {
      const tl = timelineOf(10, 3)
      tl.provider = 'glm'
      tl.model = 'glm-5.3-flash'
      tl.requests = rows.map(([prompt, hit, output], i) => ({
        ...tl.requests[0], seq: 3 + i * 4, responseSeq: 4 + i * 4, provider: 'glm', model: 'glm-5.3-flash',
        promptTokens: prompt, cacheHitTokens: hit, cacheMissTokens: prompt - hit, outputTokens: output,
      }))
      tl.stats = { ...tl.stats, steps: rows.length }
      if (priced) {
        tl.stats = { ...tl.stats, costEstimate: 0.11575 }
        tl.rate = { inputPer1M: 2, outputPer1M: 8, cacheHitPer1M: 0.5, currency: 'CNY' }
      }
      return tl
    }
    const priced = member([[5000, 0, 300], [5600, 3000, 11000], [6000, 3300, 200]], true)
    // 没配单价的提供方：用量行只有 token（没有价格键）——费用与单价缺席，不伪造。
    const unpriced = member([[7695, 7040, 126]], false)
    // 旧日志（2026-12-11 前的子代理用量行没有成员标识）：认领不到任何行，成员 head 是空的。
    const legacy: ContextTimeline = {
      ok: true, window: 0,
      current: { system: 0, tools: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 },
      stats: { turns: 0, steps: 0, injects: 0, compacts: 0, prunes: 0, toolCalls: 0, images: 0 },
      requests: [], events: [], nodes: [], archive: [], files: [], commands: [],
    }
    const snap = buildSessionsSnapshot({
      rootId: SESSION, title: 'main', running: false, rootTimeline: timelineOf(10, 7),
      members: [
        { id: 'sa_a', name: 'a', status: 'completed', timeline: priced },
        { id: 'sa_b', name: 'b', status: 'completed', timeline: unpriced },
        { id: 'sa_c', name: 'c', status: 'completed', timeline: legacy },
        // 嵌套委派：直接父是另一个成员。
        { id: 'sa_d', name: 'd', status: 'completed', parentId: 'sa_b', timeline: priced },
      ],
    }, 1000)
    const fold = subagentCostFoldOf(snap, SESSION)
    expect(fold.count).toBe(4)
    expect(fold.cold).toEqual([])
    // token：有用量行的成员都计入（按厂商 / 模型归桶）；旧日志成员没有用量行，不贡献。
    expect(fold.usage).toEqual({
      glm: { 'glm-5.3-flash': { off: { uncached: 10300 * 2 + 655, cacheRead: 6300 * 2 + 7040, cacheWrite: 0, output: 11500 * 2 + 126 } } },
    })
    // 费用 = 带单价成员的合计（人民币按上游同汇率换成美元）；没单价的成员不拖成「不可用」。
    expect(fold.costRead?.ready).toBe(true)
    expect(fold.costRead?.usd).toBeCloseTo(2 * 0.11575 * USD_PER_CNY, 12)
    expect(fold.costRead?.faces).toHaveLength(2)
    // 以嵌套成员为根：只折它自己的子树（不含兄弟，也不含根会话）。
    const nested = subagentCostFoldOf(snap, 'sa_b')
    expect(nested.count).toBe(1)
    expect(nested.costRead?.usd).toBeCloseTo(0.11575 * USD_PER_CNY, 12)
    // 成员行还没带上时间线（上游还在取）：算冷成员，等它落地再折，不当作 0。落地的头是
    // /heads 路由给的已换算上游线形（routeHub 对成员时间线走 toUpstreamTimeline）。
    const coldSnap = buildSessionsSnapshot({
      rootId: SESSION, title: 'main', running: false,
      members: [{ id: 'sa_a', name: 'a', status: 'completed' }],
    }, 1000)
    const cold = subagentCostFoldOf(coldSnap, SESSION)
    expect(cold.cold).toEqual(['sa_a'])
    expect(cold.costRead).toBeNull()
    const landed = subagentCostFoldOf(coldSnap, SESSION, new Map([['sa_a', toUpstreamTimeline(priced)!]]))
    expect(landed.cold).toEqual([])
    expect(landed.costRead?.usd).toBeCloseTo(0.11575 * USD_PER_CNY, 12)
  })
})

// ─── fleet ───

describe('fleet：编队三路由的值', () => {
  it('主会话详情 = 子代理回报（带名字）+ 顶层委派（不含单轮模型工具）', () => {
    const detail = fleetDetailValue(fleetSource(), SESSION, SESSION)!
    expect(detail.messages.map((m) => [m.kind, m.from, m.fromName, m.text, m.time])).toEqual([
      ['relay', 'sa_a', '核对工程量', '核对完毕：清单 12 项…', (ts - 20) * 1000],
    ])
    // 台账里的完整答复比预览长：标 clipped，让上游按需取全文。
    expect(detail.messages[0].clipped).toBe(true)
    expect(detail.delegations).toHaveLength(2)
    expect(detail.delegations![0]).toMatchObject({ to: 'sa_a', mode: 'continuable', label: '核对工程量', seq: 9 })
    expect(detail.delegations!.map((d) => d.to)).toEqual(['sa_a', 'sa_b'])
    expect(detail.descriptor).toBeUndefined()
  })

  it('子代理详情 = 收到的委派与追问 + 结案句 + 描述符与最近回复', () => {
    const detail = fleetDetailValue(fleetSource(), SESSION, 'sa_a')!
    expect(detail.descriptor).toEqual({ mode: 'continuable', label: '核对工程量', agentModel: 'glm-x' })
    expect(detail.initialPrompt).toBe('核对黄甲项目的工程量清单，逐项对照图纸')
    expect(detail.lastReply).toEqual({ time: Date.parse('2025-06-15T15:06:20Z'), text: '核对完毕：清单 12 项，工程量与图纸一致。' })
    expect(detail.messages.map((m) => [m.kind, m.from, m.fromName, m.text])).toEqual([
      ['relay', SESSION, 'main', '核对黄甲项目的工程量清单，逐项对照图纸'],
      ['mailbox', SESSION, 'main', '顺便把混凝土那一项单独列出来'],
      ['settled', undefined, undefined, '核对工程量 finished and will do no further work unless you send it more.'],
    ])
    // 结案句必须被上游认出结局（英文后缀匹配是上游契约）。
    expect(settledVariantOf(detail.messages[2].summary!)).toBe('finished')
    expect(detail.delegations).toBeUndefined()
  })

  it('运行中的成员没有结案行；失败的成员结案为 failed；全文模式给完整答复', () => {
    const running = fleetDetailValue(fleetSource(), SESSION, 'sa_b')!
    expect(running.messages.map((m) => m.kind)).toEqual(['relay'])
    expect(running.lastReply?.text).toBe('正在翻第三份材料…')
    const failedRuns: SubagentRunsView = { ...RUNS, runs: [{ ...RUNS.runs[0], status: 'failed' }] }
    const failedNet: AgentNetwork = { ...NETWORK, root: { ...NETWORK.root, children: [{ ...NETWORK.root.children![0], status: 'error' }] } }
    const failed = fleetDetailValue({ ...fleetSource(), runs: failedRuns, network: failedNet }, SESSION, 'sa_a')!
    expect(settledVariantOf(failed.messages.at(-1)!.summary!)).toBe('failed')
    expect(settledVariantOf(settledSentenceOf('aborted', 'continuable', 'x'))).toBe('stopped')
    expect(settledVariantOf(settledSentenceOf('completed', 'one-shot', 'x'))).toBe('finishedFinal')
    const full = fleetDetailValue(
      { ...fleetSource(), transcripts: new Map([['sa_a', { ref: 'sa_a', messages: [{ role: 'user', content: '完整任务原文：逐项对照图纸并列表' }] }]]) },
      SESSION, 'sa_a', true)!
    expect(full.initialPrompt).toBe('完整任务原文：逐项对照图纸并列表')
    expect(full.messages[0].text).toBe('完整任务原文：逐项对照图纸并列表')
    expect(full.messages.at(-1)!.report).toBe('核对完毕：清单 12 项，工程量与图纸一致。')
    expect(fleetDetailValue(fleetSource(), SESSION, 'nope')).toBeNull()
  })

  it('摘要：主会话详情 + 全体成员（含单轮模型工具）+ 计数；批量读取给出 missing', () => {
    const summary = fleetSummaryValue(fleetSource(), SESSION)
    expect(summary.rootId).toBe(SESSION)
    expect(summary.familySize).toBe(RUNS.runs.length + 1)
    expect(summary.members.map((m) => [m.id, m.mode, m.phase, m.name])).toEqual([
      ['sa_a', 'continuable', 'active', '核对工程量'], ['sa_b', 'continuable', 'active', '整理证据'], ['mt_1', 'one-shot', 'active', '识别报表截图'],
    ])
    expect(summary.counts.sa_a).toEqual({ readAt: Date.parse('2025-06-15T15:06:20Z'), messagesTotal: 3, delegationsCount: 0 })
    const batch = fleetBatchValue(fleetSource(), SESSION, ['sa_a', 'nope'], false)
    expect(Object.keys(batch.rows)).toEqual(['sa_a'])
    expect(batch.missing).toEqual(['nope'])
    expect(batch.total).toBe(2)
    const detail: FleetDetail = batch.rows.sa_a
    expect(detail.messages[0].kind).toBe('relay')
  })
})

// ─── overview ───

const INSIGHTS: ContextInsightsView = {
  ok: true, range: '7d', generatedAt: ts, scanned: 3,
  kpi: { sessions: 3, tokens: 600, requests: 6, turns: 4, toolCalls: 2, skills: 1, cost: 1.5, cacheHitPercent: 50, ttftMs: 1000, genMs: 2000, wallMs: 9000, toolsMs: 500 },
  days: [{ date: '2025-06-15', tokens: 600, requests: 6, cost: 1.5 }],
  skills: [{ name: '造价-结算', count: 2, last: ts - 10 }],
  tools: [{ name: 'read_file', count: 3, last: ts - 20 }],
  programs: [{ name: 'git', count: 1 }],
  sessions: [
    { path: 'D:/甲/.gaea/sessions/work/a.jsonl', title: '甲会话', preview: '预览甲', spaceId: 'work', modTime: ts - 50, lastActive: ts - 10, tokens: 100, requests: 1, turns: 1, cost: 0.5, composition: { system: 1, tools: 1, user: 1, inject: 1, skill: 1, assistant: 1, tool: 1 }, tools: ['read_file'], skills: ['造价-结算'] },
    { path: 'D:/乙/.gaea/sessions/work/b.jsonl', title: '乙会话', preview: '预览乙', spaceId: 'work', modTime: ts - 60, lastActive: ts - 20, tokens: 400, requests: 2, turns: 2, cost: 1, composition: { system: 1, tools: 1, user: 1, inject: 1, skill: 1, assistant: 1, tool: 9 }, tools: ['read_file'] },
    { path: 'D:/丙/.gaea/sessions/play/c.jsonl', title: '丙会话', preview: '预览丙', spaceId: 'play', archived: true, modTime: ts - 70, lastActive: ts - 30, tokens: 100, requests: 3, turns: 1, composition: { system: 0, tools: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 } },
  ],
} as unknown as ContextInsightsView

describe('overview：洞察总览', () => {
  it('请求范围折成 gaea 范围键', () => {
    expect(rangeKeyOf({ range: '30d' })).toBe('30d')
    expect(rangeKeyOf({})).toBe('7d')
    expect(rangeKeyOf({ day: '2025-06-15' })).toBe('custom:2025-06-15')
    expect(rangeKeyOf({ calendar: { from: '2025-06-01', to: '2025-06-15' } })).toBe('custom:2025-06-01:2025-06-15')
    expect(rangeKeyOf({ range: { start: Date.UTC(2025, 5, 1), end: Date.UTC(2025, 5, 3) } })).toMatch(/^custom:2025-0[56]-\d{2}:2025-0[56]-\d{2}$/)
    expect(includeArchivedOf({ coverage: 'active' })).toBe(false)
    expect(includeArchivedOf({ coverage: 'archived' })).toBe(true)
    expect(includeArchivedOf({})).toBe(true)
  })

  it('分组键取工作区名；过滤覆盖归档 / 分组 / 搜索 / 点选', () => {
    expect(INSIGHTS.sessions.map(workspaceKeyOf)).toEqual(['甲', '乙', '丙'])
    expect(sessionsOf(INSIGHTS.sessions, {}).map((s) => s.title)).toEqual(['甲会话', '乙会话', '丙会话'])
    expect(sessionsOf(INSIGHTS.sessions, { coverage: 'active' }).map((s) => s.title)).toEqual(['甲会话', '乙会话'])
    expect(sessionsOf(INSIGHTS.sessions, { coverage: 'archived' }).map((s) => s.title)).toEqual(['丙会话'])
    expect(sessionsOf(INSIGHTS.sessions, { group: '乙' }).map((s) => s.title)).toEqual(['乙会话'])
    expect(sessionsOf(INSIGHTS.sessions, { query: '预览丙' }).map((s) => s.title)).toEqual(['丙会话'])
    expect(sessionsOf(INSIGHTS.sessions, { pick: { field: 'skills', name: '造价-结算' } }).map((s) => s.title)).toEqual(['甲会话'])
    expect(sessionsOf(INSIGHTS.sessions, { pick: { field: 'cmds', name: 'git' } })).toEqual([])
  })

  it('排序、分页与分组计数', () => {
    expect(sortSessions(INSIGHTS.sessions, 'tokens').map((s) => s.title)).toEqual(['乙会话', '甲会话', '丙会话'])
    expect(sortSessions(INSIGHTS.sessions, 'context').map((s) => s.title)).toEqual(['乙会话', '甲会话', '丙会话'])
    expect(sortSessions(INSIGHTS.sessions, 'recent').map((s) => s.title)).toEqual(['甲会话', '乙会话', '丙会话'])
    const all = pageValue(INSIGHTS.sessions, {}, undefined)
    expect(all).toMatchObject({ index: 0, count: 1, total: 3, scopeTotal: 3 })
    expect(all.items[0]).toMatchObject({ id: 'D:/甲/.gaea/sessions/work/a.jsonl', cwd: 'D:/甲', group: '甲', tokens: 100, total: 7, costUsd: 0.075, archived: false, lastUser: '预览甲' })
    expect(all.groups).toEqual([{ key: '甲', count: 1 }, { key: '乙', count: 1 }, { key: '丙', count: 1 }])
    expect(pageValue(INSIGHTS.sessions, { group: '乙' }, 5)).toMatchObject({ index: 0, count: 1, total: 1 })
    expect(usdOf(1)).toBeCloseTo(0.15, 12)
    expect(usdOf(undefined)).toBeNull()
  })

  it('summary 的合计、命中率、耗时、覆盖与窗口；tally 带会话数', () => {
    const summary = summaryValue(INSIGHTS, { range: '30d' })
    expect(summary).toMatchObject({
      sessions: 3, sessionsTotal: 3, sessionsArchived: 1, tokens: 600, turns: 4, costSessions: 2, usageSessions: 3, cacheHit: '50.00%',
      windowTiming: { calls: 6, toolCalls: 2, toolsMs: 500, wallMs: 9000 },
    })
    expect(summary.costUsd).toBeCloseTo(0.225, 12)
    expect(summary.timing).toMatchObject({ wallMs: 9000, ttftMs: 1000, genMs: 2000, calls: 6 })
    expect(summary.coverage).toMatchObject({ complete: true, covered: 3, total: 3 })
    expect(summary.window?.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(summaryValue({ ...INSIGHTS, truncated: 2 } as ContextInsightsView, {}).coverage).toMatchObject({ complete: false, total: 5 })
    const tally = tallyValue(INSIGHTS, 'skills')
    expect(tally).toEqual({ field: 'skills', stats: [{ name: '造价-结算', n: 2, sessions: 1, last: (ts - 10) * 1000 }] })
    expect(tallyValue(INSIGHTS, 'cmds').field).toBe('cmds')
    const part = overviewPartValue(INSIGHTS, { part: 'page', scope: { sort: 'tokens' }, page: 0 })
    // 页大小 30：三张会话卡同一页，按用量降序。
    expect((part!.page as { items: { title: string }[]; count: number }).items.map((i) => i.title)).toEqual(['乙会话', '甲会话', '丙会话'])
    expect(overviewPartValue(INSIGHTS, { part: 'days' })).toMatchObject({ today: dayKeyOf(Date.now()) })
    expect(overviewPartValue(INSIGHTS, { part: 'nope' })).toBeNull()
  })
})

// ─── routeHub ───

async function post(init?: { body?: string }, route = 'api/dsh-context/detail'): Promise<{ status: number; body: Record<string, unknown> }> {
  const hook = (globalThis as unknown as Record<string, (r: string, i?: RequestInit) => Promise<Response>>).__gaeaRouteFetch
  const response = await hook(route, { method: 'POST', body: init?.body ?? '{}' })
  return { status: response.status, body: (await response.json()) as Record<string, unknown> }
}
const json = (value: unknown) => ({ body: JSON.stringify(value) })

describe('routeHub：路由中枢', () => {
  let uninstall: (() => void)[] = []
  beforeEach(() => {
    resetRouteHub()
    uninstall = []
  })
  afterEach(() => {
    for (const off of uninstall.splice(0)) off()
    resetRouteHub()
  })

  it('全局钩子按引用计数安装与摘除', () => {
    const g = globalThis as unknown as Record<string, unknown>
    const previous = g.__gaeaRouteFetch
    const a = installRouteHub()
    const hook = g.__gaeaRouteFetch
    expect(typeof hook).toBe('function')
    const b = installRouteHub()
    a()
    expect(g.__gaeaRouteFetch).toBe(hook)
    b()
    expect(b()).toBeUndefined() // 重复卸载无害
    expect(g.__gaeaRouteFetch).toBe(previous)
    uninstall = []
  })

  it('会话路由：detail / heads / facts / history / commands / fleet 都按信封应答，成员 id 可解析', async () => {
    uninstall.push(installRouteHub())
    const source: ContextSource = {
      board: 'office', workspace: 'D:/proj',
      fetchTimeline: async () => timelineOf(10, 7), fetchSubagentTimeline: async () => timelineOf(20, 30),
      fetchHeaders: async () => ({ headers: [] }), fetchConversationPage: async () => ({ records: [] }),
    }
    const entry = registerSession(source, SESSION)
    entry.setData({ timeline: timelineOf(10, 7), headers: null, network: NETWORK, memberTimelines: new Map([['sa_a', timelineOf(20, 30)]]), running: true })

    const detail = await post(json({ sessionId: SESSION }))
    expect(detail.status).toBe(200)
    expect(detail.body.ok).toBe(true)
    const value = detail.body.value as { rev: number; head: { model?: string }; requests: unknown[]; events: unknown[] }
    expect(value.rev).toBe(7)
    expect(value.requests).toHaveLength(1)
    expect(value.events).toEqual([])

    const heads = await post(json({ ids: [SESSION, 'sa_a', 'nope'] }), 'api/dsh-context/heads')
    expect(Object.keys(heads.body.value as object)).toEqual([SESSION, 'sa_a'])
    const headOnly = await post(json({ sessionId: 'sa_a', head: true }))
    expect(((headOnly.body.value as { head: { requests: { seq: number }[] } }).head).requests[0].seq).toBe(31)

    const facts = await post(json({ sessionId: SESSION, parts: ['head', 'series', 'events'] }), 'api/dsh-context/facts')
    expect(facts.body.value).toMatchObject({ rev: 7, live: true, asOfSeq: 7 })

    const history = await post(json({ sessionId: SESSION, part: 'requests' }), 'api/dsh-context/history')
    expect(history.body.value).toMatchObject({ rev: 7, live: true, part: 'requests', first: 0, total: 1, atStart: true })
    expect((await post(json({ sessionId: SESSION, part: 'nope' }), 'api/dsh-context/history')).status).toBe(400)

    const commands = await post(json({ sessionId: SESSION }), 'api/dsh-context/commands')
    expect(commands.body.value).toEqual({ commands: [], atStart: true, total: 0 })

    const summary = await post(json({ sessionId: SESSION, summary: true }), 'api/dsh-context/fleet')
    expect(summary.body.value).toMatchObject({ rootId: SESSION, familySize: 3 })
    const member = await post(json({ sessionId: 'sa_a', full: true }), 'api/dsh-context/fleet')
    expect((member.body.value as { messages: unknown[] }).messages).toEqual([])
    const batch = await post(json({ batch: { ids: ['sa_a', 'nope'], mode: 'preview', rootId: SESSION } }), 'api/dsh-context/fleet')
    expect(batch.body.value).toMatchObject({ missing: ['nope'], total: 2 })

    entry.dispose()
    expect((await post(json({ sessionId: SESSION }))).status).toBe(404)
    expect((await post(json({ sessionId: 'nope' }), 'api/dsh-context/fleet')).body.value).toBeNull()
    expect((await post(json({}), 'api/dsh-context/delta')).status).toBe(404)
  })

  it('会话无关路由：version 止住重试、backfill 空操作、balance 无、skills 走板块数据源', async () => {
    uninstall.push(installRouteHub())
    expect((await post(json({}), 'api/dsh-context/version')).body.value).toMatchObject({ ready: true, failed: false, updateAvailable: false })
    expect((await post(json({}), 'api/dsh-context/backfill')).body.value).toMatchObject({ complete: true, running: false })
    expect((await post(json({}), 'api/dsh-context/balance')).body.value).toBeNull()
    expect((await post(json({}), 'api/dsh-context/skills')).body.value).toEqual({ skills: [] })
    uninstall.push(registerBoard({ board: 'office', fetchTimeline: async () => timelineOf(1, 1), fetchSubagentTimeline: async () => timelineOf(1, 1), fetchHeaders: async () => ({ headers: [] }), fetchConversationPage: async () => ({ records: [] }), fetchSkills: async () => [{ name: '写作', description: '写作指导' }] }))
    expect((await post(json({}), 'api/dsh-context/skills')).body.value).toEqual({ skills: [{ name: '写作', description: '写作指导' }] })
  })

  it('overview：没有数据源 503；修订号随请求形状变，原样重发回 unchanged', async () => {
    uninstall.push(installRouteHub())
    expect((await post(json({ part: 'summary' }), 'api/dsh-context/overview')).status).toBe(503)
    const fetchInsights = vi.fn(async () => INSIGHTS)
    uninstall.push(registerBoard({ board: 'office', fetchInsights, fetchTimeline: async () => timelineOf(1, 1), fetchSubagentTimeline: async () => timelineOf(1, 1), fetchHeaders: async () => ({ headers: [] }), fetchConversationPage: async () => ({ records: [] }) }))
    const first = await post(json({ part: 'page', scope: { range: '7d' }, sort: 'tokens' }), 'api/dsh-context/overview')
    expect(first.body.value).toMatchObject({ pricingReady: true })
    const revision = (first.body.value as { revision: string }).revision
    expect(typeof revision).toBe('string')
    const again = await post(json({ part: 'page', scope: { range: '7d' }, sort: 'tokens', revision }), 'api/dsh-context/overview')
    expect(again.body.value).toEqual({ revision, unchanged: true })
    const other = await post(json({ part: 'page', scope: { range: '7d' }, sort: 'recent', revision }), 'api/dsh-context/overview')
    expect((other.body.value as { unchanged?: boolean }).unchanged).toBeUndefined()
    expect(fetchInsights).toHaveBeenCalledTimes(1)
    const day = await post(json({ part: 'summary', scope: { day: '2025-06-15' }, revision }), 'api/dsh-context/overview')
    expect(fetchInsights).toHaveBeenLastCalledWith('custom:2025-06-15', true)
    expect((day.body.value as { summary: { sessions: number } }).summary.sessions).toBe(3)
  })

  it('修订号随日志增长：同一份时间线恒定', () => {
    expect(timelineRevOf(timelineOf(10, 7))).toBe(7)
    expect(timelineRevOf(timelineOf(10, 7))).toBe(7)
    expect(timelineRevOf(timelineOf(10, 70))).toBe(70)
    expect(timelineRevOf(null)).toBe(0)
  })
})

// ─── contentPage ───

describe('contentPage：步详情正文通道', () => {
  it('地址里的子代理引用透传给取数；throughSeq 非法时按 0', async () => {
    expect(subagentRefOf({ kind: 'subagent', parentSessionId: SESSION, childSessionId: 'sa_a', mode: 'continuable' })).toBe('sa_a')
    expect(subagentRefOf({ kind: 'session', sessionId: SESSION })).toBe('')
    expect(subagentRefOf(null)).toBe('')
    const fetchPage = vi.fn(async () => ({ records: [{ type: 'user/message', seq: 3, data: {} }] }))
    const page = makeSessionPage(fetchPage)
    const value = await page.page({ address: { kind: 'subagent', childSessionId: 'sa_a' }, throughSeq: 3.7, beforeSeq: 4 }) as { ok: boolean; value: { records: unknown[] } }
    expect(fetchPage).toHaveBeenCalledWith(3, 'sa_a')
    expect(value.ok).toBe(true)
    expect(value.value.records).toHaveLength(1)
    await page.page({ throughSeq: Number.NaN })
    expect(fetchPage).toHaveBeenLastCalledWith(0, '')
  })
})

// ─── host ───

describe('host：宿主面', () => {
  beforeEach(() => {
    localStorage.removeItem(CONTEXT_PREFS_STORAGE_KEY)
  })

  it('语言映射、词条插值与缺键回退', () => {
    expect(upstreamLocaleOf('zh-TW')).toBe('zh')
    expect(upstreamLocaleOf('en')).toBe('en')
    expect(upstreamLocaleOf(undefined)).toBe('en')
    const t = makeHost({ locale: 'zh', settingsScope: { getSnapshot: () => ({ status: 'ready', value: {}, writable: true }), subscribe: () => () => {}, set: async () => {} } }).kit.t
    expect(t('ev.model', { a: 'x', b: 'y' })).toContain('x')
    expect(t('ev.model', { a: 'x', b: 'y' })).toContain('y')
    expect(t('no.such.key')).toBe('no.such.key')
  })

  it('注入面搭成嵌套对象；连接面应答打开文件；设置跟 gaea 偏好库同步，dispose 后脱钩', async () => {
    const page = { page: async () => ({}) }
    const sessions = { list: { getSnapshot: () => ({}), subscribe: () => () => {} } }
    const openPath = vi.fn()
    const openSettings = vi.fn()
    const host = makeHost({
      locale: 'zh',
      settingsScope: { getSnapshot: () => ({ status: 'ready', value: { defaultOverviewRange: '7d' }, writable: true }), subscribe: () => () => {}, set: async () => {} },
      services: { sessions, remoteSession: page, openPath, openSettings },
    })
    expect(host.ctx.get('sessions')).toBe(sessions)
    const received: unknown[] = []
    host.ctx.inject(['remote', 'remote.session'], (c: unknown) => {
      received.push(c)
    })
    expect(received[0]).toEqual({ remote: { session: page } })
    expect(nestedOf({ 'a.b.c': 1, 'a.d': 2 })).toEqual({ a: { b: { c: 1 }, d: 2 } })
    const connection = host.ctx.get('connection') as { isLoopback: boolean; rpc: { call(c: string, e: string, p: unknown): Promise<unknown> } }
    expect(connection.isLoopback).toBe(true)
    expect(await connection.rpc.call('/api', 'session/canOpenWorkspacePath', { args: {} })).toEqual({ ok: true, value: true })
    await connection.rpc.call('/api', 'session/openWorkspacePath', { args: { request: { path: 'docs/a.md' } } })
    expect(openPath).toHaveBeenCalledWith('docs/a.md')
    ;(host.ctx.get('pluginNavigation') as { openBundle(): void }).openBundle()
    expect(openSettings).toHaveBeenCalledTimes(1)
    host.dispose()
  })

  it('设置走 gaea 偏好库：默认值合法，写入后视图设置跟着变', async () => {
    const { makeContextPrefsScope } = await import('../../lib/contextPrefs')
    saveContextUiPref('defaultOverviewRange', 'today')
    const host = makeHost({ locale: 'zh', settingsScope: makeContextPrefsScope() })
    // 六个曾被写死成非法值的键现在都在上游取值域内。
    expect(host.settings.defaultDeltaBase()).toBe('step')
    expect(host.settings.defaultToolSort()).toBe('count')
    expect(host.settings.defaultFileSort()).toBe('count')
    expect(host.settings.defaultOverviewRange()).toBe('today')
    expect(host.settings.fleetTab()).toBe('show')
    expect(host.settings.insightsEntry()).toBe('show')
    // 0 阈值曾让每个会话都被强制打开总览；上游默认 100 步。
    expect(host.settings.overviewAutoSteps()).toBe('100')
    await host.settings.set('defaultOverviewRange', '30d')
    expect(JSON.parse(localStorage.getItem(CONTEXT_PREFS_STORAGE_KEY) ?? '{}').defaultOverviewRange).toBe('30d')
    host.dispose()
  })
})
