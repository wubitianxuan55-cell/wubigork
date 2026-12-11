import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentNetwork } from '../../lib/types'
import type { ContextHeaders, ContextTimeline } from '../../lib/types/context'
import type { ContextSource } from '../adapter/routeHub'
import { toCurrency } from '../vendor/src/shared/pricing'

// 上游 dsh-context 视图对 gaea 数据的渲染：断言渲染出来的真值（不是「有某个
// 元素」的冒烟）。上游字典默认 zh；jsdom 的 navigator 是 en-US，钉住中文。
const contextViewMock = vi.fn()
const headersMock = vi.fn()

vi.mock('../../lib/bridge', () => ({
  app: { ContextView: contextViewMock, ContextHeaders: headersMock },
  onEvent: vi.fn(() => () => {}),
  openExternal: vi.fn(),
}))

const ts = 1750000000 // unix 秒

const TIMELINE: ContextTimeline = {
  ok: true,
  window: 200_000,
  model: 'glm-x',
  provider: 'gaea',
  current: { system: 2100, tools: 10400, user: 20, skill: 0, inject: 21900, assistant: 93400, tool: 114000 },
  stats: {
    turns: 2, steps: 60, injects: 6, compacts: 1, prunes: 0, toolCalls: 279, images: 0, skills: 1,
    assistantReasoning: 1200, assistantAnswerTokens: 3400, assistantCallTokens: 800,
  },
  requests: [
    {
      seq: ts - 40, responseSeq: ts - 30, ts: ts - 30, turn: 1, step: 1, provider: 'gaea', model: 'glm-x',
      category: { system: 2100, tools: 10400, user: 20, skill: 0, inject: 21000, assistant: 1200, tool: 8000 },
      promptTokens: 350600, outputTokens: 93, cacheHitTokens: 350200, cacheMissTokens: 400, activeMs: 15_000,
    },
  ],
  events: [
    { kind: 'inject', seq: ts - 50, delta: 10500, source: '指令注入', form: 'file', turn: 1, step: 4, ts: ts - 50 },
    { kind: 'switch', seq: ts - 45, delta: 0, from: 'glm-a', to: 'glm-x', turn: 1, step: 5, ts: ts - 45 },
    { kind: 'compact', seq: ts - 20, delta: -535500, count: 3, turn: 2, step: 20, ts: ts - 20 },
  ],
  nodes: [
    { seq: ts - 60, ts: ts - 60, cat: 'system', tokens: 2100, text: '系统提示词' },
    { seq: ts - 60, ts: ts - 60, cat: 'tools', tokens: 10400, text: 'read_file · bash' },
    { seq: ts - 50, ts: ts - 50, cat: 'inject', tokens: 10500, text: 'Referenced context' },
    { seq: ts - 12, ts: ts - 12, cat: 'tool', tokens: 8000, text: 'package main', tool: 'read_file' },
    { seq: ts - 11, ts: ts - 11, cat: 'skill', tokens: 300, text: '技能正文', tool: 'run_skill', name: '造价-结算' },
  ],
  archive: [{ seq: ts - 70, ts: ts - 70, cat: 'user', tokens: 12000, text: '旧的一轮用户输入内容', gone: ts - 20 }],
  files: [
    { seq: ts - 13, ts: ts - 13, turn: 1, step: 1, tool: 'read_file', action: 'read', path: 'internal/gaea/config/config.go' },
    { seq: ts - 14, ts: ts - 14, turn: 1, step: 1, tool: 'write_file', action: 'write', path: 'docs/结论.md', added: 42 },
    { seq: ts - 15, ts: ts - 15, turn: 1, step: 1, tool: 'grep', action: 'read', path: 'internal/gaea', hits: 4 },
  ],
  commands: [
    { seq: ts - 10, resultSeq: ts - 9, time: ts - 10, tool: 'bash', cmd: 'go build ./...', turn: 1, step: 2, start: ts - 10, end: ts - 9, status: 'completed', exit: 0, outChars: 1240, derived: true },
  ],
  commandStats: { runs: 1, failed: 0, ms: 1000, bg: 0 },
  timing: { wallMs: 60_000, ttftMs: 3000, genMs: 20_000, calls: 60, toolsMs: 5000, toolCalls: 3, tools: [{ name: 'read_file', calls: 2, ms: 3000 }], outputTokens: 1200 },
  rate: { inputPer1M: 2, outputPer1M: 8, cacheHitPer1M: 0.5, currency: 'CNY' },
  toolTally: { read_file: 2, bash: 1 },
  humanInputs: 2,
  answers: 1,
  lastUser: '帮我梳理 config 装载链路',
  currentAssistant: { reasoning: 900, answerTokens: 3200, callTokens: 800 },
}

const HEADERS: ContextHeaders = {
  headers: [{ seq: ts - 60, time: ts - 60, systemTokens: 2100, tools: [{ name: 'read_file', tokens: 4000 }, { name: 'bash', tokens: 6400 }] }],
}

const NETWORK: AgentNetwork = {
  ok: true,
  window: 200_000,
  root: {
    id: 'root', name: 'main', kind: 'root', status: 'completed', toolCalls: 3, errors: 0, tokens: 0, firstTs: ts - 100, lastTs: ts - 5,
    children: [
      { id: 'sa_a', name: '核对工程量', kind: 'subagent', status: 'completed', task: '核对工程量', model: 'glm-x', toolCalls: 1, errors: 0, tokens: 0, firstTs: ts - 50, lastTs: ts - 20 },
      { id: 'sa_b', name: '整理证据', kind: 'subagent', status: 'running', task: '整理证据', toolCalls: 0, errors: 0, tokens: 0, firstTs: ts - 10, lastTs: ts - 1 },
    ],
  },
}

function makeSource(): ContextSource {
  return {
    board: 'office',
    workspace: 'D:/proj',
    fetchTimeline: (path) => contextViewMock(path),
    fetchSubagentTimeline: vi.fn(async () => TIMELINE),
    fetchHeaders: (path) => headersMock(path),
    fetchConversationPage: vi.fn(async () => ({ records: [] })),
    fetchRunning: vi.fn(async () => true),
  }
}

// 成员 head 的线形（GaeaSubagentContextView 返回值的键，照 Go 端 SubagentEntries →
// FoldTimeline 的落盘抄）：成员自己的用量行逐请求落回，请求带 provider/model 盖戳；
// 工具块取自父请求头（transcript 里没有 schema）。带单价的提供方：逐请求费用 +
// 累计费用 + 单价快照。
const MEMBER_PRICED: ContextTimeline = {
  ok: true, window: 200_000, provider: 'glm', model: 'glm-5.3-flash',
  current: { system: 2250, tools: 87, user: 513, inject: 0, skill: 0, assistant: 36, tool: 1515 },
  stats: {
    turns: 1, steps: 3, injects: 0, compacts: 0, prunes: 0, toolCalls: 2, images: 0, cacheHitPercent: 55,
    costEstimate: 0.11575, assistantReasoning: 3, assistantAnswerTokens: 6, assistantCallTokens: 27,
  },
  requests: [
    { seq: 3, responseSeq: 4, ts: ts - 140, turn: 1, step: 1, provider: 'glm', model: 'glm-5.3-flash', category: { system: 4071, tools: 152, user: 928, inject: 0, skill: 0, assistant: 0, tool: 0 }, promptTokens: 5000, outputTokens: 300, cacheMissTokens: 5000, cost: 0.0124 },
    { seq: 7, responseSeq: 8, ts: ts - 80, turn: 1, step: 2, provider: 'glm', model: 'glm-5.3-flash', category: { system: 2935, tools: 111, user: 669, inject: 0, skill: 0, assistant: 18, tool: 1976 }, promptTokens: 5600, outputTokens: 11000, cacheHitTokens: 3000, cacheMissTokens: 2600, cost: 0.0947 },
    { seq: 11, responseSeq: 12, ts, turn: 1, step: 3, provider: 'glm', model: 'glm-5.3-flash', category: { system: 3133, tools: 118, user: 714, inject: 0, skill: 0, assistant: 41, tool: 2110 }, promptTokens: 6000, outputTokens: 200, cacheHitTokens: 3300, cacheMissTokens: 2700, cost: 0.00865 },
  ],
  events: [], archive: [], files: [], commands: [],
  nodes: [{ seq: 3, ts: ts - 140, cat: 'tools', tokens: 87, text: 'wenxue_chapter_read · wenxue_chapter_write' }],
  rate: { inputPer1M: 2, outputPer1M: 8, cacheHitPer1M: 0.5, currency: 'CNY' },
}

// 没配单价的提供方（用量行没有价格键）：token 是真的，费用与单价缺席。
const { rate: _pricedRate, ...MEMBER_WITHOUT_RATE } = MEMBER_PRICED
const MEMBER_UNPRICED: ContextTimeline = {
  ...MEMBER_WITHOUT_RATE,
  current: { system: 534, tools: 0, user: 654, inject: 0, skill: 0, assistant: 0, tool: 0 },
  stats: { turns: 1, steps: 1, injects: 0, compacts: 0, prunes: 0, toolCalls: 0, images: 0, cacheHitPercent: 91.5 },
  requests: [{
    seq: 3, responseSeq: 4, ts: ts - 20, turn: 1, step: 1, provider: 'glm', model: 'glm-5.3-flash',
    category: { system: 534, tools: 0, user: 654, inject: 0, skill: 0, assistant: 0, tool: 0 },
    promptTokens: 7695, outputTokens: 126, cacheHitTokens: 7040, cacheMissTokens: 655,
  }],
}

// 旧日志（2026-12-11 前的子代理用量行没有成员标识）：成员 head 只有节点，没有用量。
const MEMBER_EMPTY: ContextTimeline = {
  ok: true, window: 0,
  current: { system: 0, tools: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 },
  stats: { turns: 0, steps: 0, injects: 0, compacts: 0, prunes: 0, toolCalls: 0, images: 0 },
  requests: [], events: [], nodes: [], archive: [], files: [], commands: [],
}

async function renderContext(ui: React.ReactElement) {
  const utils = render(ui)
  // 数据到位后上游视图才出统计卡（骨架屏退场）。
  await waitFor(() => expect(utils.container.querySelector('.lc-stat-value, [class*="lc-"]')).not.toBeNull())
  return utils
}

describe('ContextViewMount（上游视图吃 gaea 数据）', () => {
  beforeEach(() => {
    localStorage.setItem('gaea-lang', 'zh')
    contextViewMock.mockReset()
    contextViewMock.mockResolvedValue(TIMELINE)
    headersMock.mockReset()
    headersMock.mockResolvedValue(HEADERS)
  })

  it('按 gaea 会话取时间线与请求头，并把统计卡的工具调用数渲染出来', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const utils = await renderContext(<ContextViewMount sessionPath="/tmp/session.jsonl" source={makeSource()} />)
    expect(contextViewMock).toHaveBeenCalledWith('/tmp/session.jsonl')
    expect(headersMock).toHaveBeenCalledWith('/tmp/session.jsonl')
    const text = utils.container.textContent ?? ''
    expect(text).toContain('279')
  })

  it('统计卡的费用分列吃成员 head：当前 Agent / 子 Agent ×N / 编队', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    // 主时间线只含主代理自己的请求（3 元）；成员 head 按 ref 分发：sa_a 带单价，sa_b 没配单价。
    contextViewMock.mockResolvedValue({ ...TIMELINE, stats: { ...TIMELINE.stats, costEstimate: 3 } })
    const fetchSubagentTimeline = vi.fn(async (_path: string, ref: string) => (ref === 'sa_a' ? MEMBER_PRICED : MEMBER_UNPRICED))
    const utils = await renderContext(
      <ContextViewMount sessionPath="/tmp/session.jsonl" source={{ ...makeSource(), fetchSubagentTimeline }} network={NETWORK} />,
    )
    const costRows = (container: HTMLElement) => ({
      team: container.querySelector('.lc-ledger-team-head .lc-strip-pair')?.textContent ?? '',
      rows: [...container.querySelectorAll('.lc-ledger-out-body2 .lc-ledger-cost-row')].map((row) => ({
        label: row.querySelector('i')?.textContent ?? '',
        pair: row.querySelector('.lc-strip-pair')?.textContent ?? '',
      })),
    })
    // 编队 = 当前 Agent + 子 Agent：token 350693 + 35921，费用 3 + 0.11575 元。
    await waitFor(() => expect(costRows(utils.container).team).toBe('386.6k/¥3.12'))
    expect(fetchSubagentTimeline).toHaveBeenCalledWith('/tmp/session.jsonl', 'sa_a')
    expect(costRows(utils.container).rows).toEqual([
      { label: '当前 Agent?', pair: '350.7k/¥3.00' },
      // 子 Agent 的 token 含没单价的成员；费用只有带单价成员的合计。
      { label: '子 Agent × 2?', pair: '35.9k/¥0.12' },
    ])
    utils.unmount()

    // 旧日志（成员用量行没有标识）：成员 head 没有用量——子 Agent 只有计数，token 记 0、
    // 费用缺；当前 Agent 的账不受影响（主时间线只含主代理自己的请求）。
    const legacy = await renderContext(
      <ContextViewMount sessionPath="/tmp/session.jsonl" source={{ ...makeSource(), fetchSubagentTimeline: vi.fn(async () => MEMBER_EMPTY) }} network={NETWORK} />,
    )
    await waitFor(() => expect(costRows(legacy.container).team).toBe('350.7k/¥3.00'))
    expect(costRows(legacy.container).rows[1]).toEqual({ label: '子 Agent × 2?', pair: '0/—' })
  })

  it('右栏侧车走上游 sidebar 形态：去掉页面总览，直接进入 Token 与时间线', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const utils = await renderContext(
      <ContextViewMount sessionPath="/tmp/session.jsonl" source={makeSource()} host="sidebar" />,
    )
    const text = utils.container.textContent ?? ''
    expect(text).not.toContain('上下文统计')
    expect(text).not.toContain('插件信息')
    expect(text).toContain('Token 统计')
  })

  it('数据更新后画面跟着变（同一挂载，不重挂）', async () => {
    const { ContextViewMount } = await import('./ContextViewMount')
    const source = makeSource()
    const utils = render(<ContextViewMount sessionPath="/tmp/session.jsonl" source={source} reloadKey={0} />)
    await waitFor(() => expect(utils.container.textContent).toContain('279'))
    // 321 不会被上游的 fmt 缩写成 k，断言能认出新值。
    contextViewMock.mockResolvedValue({ ...TIMELINE, stats: { ...TIMELINE.stats, toolCalls: 321 } })
    utils.rerender(<ContextViewMount sessionPath="/tmp/session.jsonl" source={source} reloadKey={1} />)
    await waitFor(() => expect(utils.container.textContent).toContain('321'))
    expect(contextViewMock).toHaveBeenCalledTimes(2)
  })

  it('编队页同样拿到时间线投影（不再走 404 回退）并按 zh 字典渲染', async () => {
    const { FleetMount } = await import('./FleetMount')
    const utils = await renderContext(<FleetMount sessionPath="/tmp/session.jsonl" source={makeSource()} network={NETWORK} />)
    expect(contextViewMock).toHaveBeenCalledWith('/tmp/session.jsonl')
    expect(utils.container.textContent).toContain('编队')
  })
})

describe('snapshot 映射（纯函数）', () => {
  it('时间统一换算成毫秒；请求以响应序号为序号', async () => {
    const { toUpstreamTimeline, msOf, systemSeqOf } = await import('../adapter/snapshot')
    const head = toUpstreamTimeline(TIMELINE)
    expect(head).not.toBeNull()
    expect(head!.requests[0]).toMatchObject({ seq: ts - 30, time: (ts - 30) * 1000, total: 2100 + 10400 + 20 + 0 + 21000 + 1200 + 8000, tps: 6.2 })
    expect(head!.events[1]).toMatchObject({ kind: 'model', from: 'glm-a', to: 'glm-x', time: (ts - 45) * 1000 })
    expect(head!.events[2]).toMatchObject({ kind: 'compaction', count: 3, tokens: -535500, grossTokens: 535500 })
    expect(msOf(0)).toBeUndefined()
    expect(msOf(undefined)).toBeUndefined()
    expect(systemSeqOf(ts - 60)).toBe(ts - 61)
    // 助手三拆进 current：Token 圆环据此把助手拆成思考 / 回复 / 调用参数三段。
    expect(head!.current).toMatchObject({ assistantReasoning: 900, assistantAnswerTokens: 3200, assistantCallTokens: 800 })
  })

  it('系统 / 工具节点不进节点表；技能名映射到 skill；注入节点带上源形态', async () => {
    const { toUpstreamTimeline } = await import('../adapter/snapshot')
    const head = toUpstreamTimeline(TIMELINE)!
    expect(head.nodes.map((n) => n.cat)).toEqual(['inject', 'tool', 'skill'])
    expect(head.nodes[0].form).toBe('file')
    expect(head.nodes[2].skill).toBe('造价-结算')
    expect(head.archive.map((n) => n.cat)).toEqual(['user'])
  })

  it('文件操作按上游 kind 归类；命令时间换毫秒并带结果截断位；每工具耗时转成字典', async () => {
    const { toUpstreamTimeline } = await import('../adapter/snapshot')
    const head = toUpstreamTimeline(TIMELINE)!
    expect(head.fileOps!.map((f) => [f.path, f.kind, f.time])).toEqual([
      ['internal/gaea/config/config.go', 'read', (ts - 13) * 1000],
      ['docs/结论.md', 'write', (ts - 14) * 1000],
      ['internal/gaea', 'search', (ts - 15) * 1000],
    ])
    expect(head.fileOps![1].added).toBe(42)
    expect(head.commands![0]).toMatchObject({ start: (ts - 10) * 1000, end: (ts - 9) * 1000, status: 'completed' })
    expect(head.commands![0].exit).toBeUndefined()
    expect(head.timing).toMatchObject({ speedTokens: 1200, speedMs: 20_000, tools: { read_file: { calls: 2, ms: 3000 } } })
  })

  it('费用：按厂商 / 模型分桶；人民币按上游同汇率换成美元，往返一致', async () => {
    const { toUpstreamTimeline } = await import('../adapter/snapshot')
    const tl: ContextTimeline = { ...TIMELINE, stats: { ...TIMELINE.stats, costEstimate: 3 } }
    const head = toUpstreamTimeline(tl)!
    expect(head.cost).toEqual({ gaea: { 'glm-x': { off: { uncached: 400, cacheRead: 350200, cacheWrite: 0, output: 93 } } } })
    expect(head.costRead!.ready).toBe(true)
    // 上游中文界面按 toCurrency(usd, 'cny') 显示：换回去必须还是 gaea 记的 3 元。
    expect(toCurrency(head.costRead!.usd!, 'cny')).toBeCloseTo(3, 9)
    expect(head.costRead!.faces![0].rate).toEqual({ hit: 0.5, miss: 2, write: 0, out: 8 })
  })

  it('没有单价就不给定价面（上游不会为它反复重试）', async () => {
    const { toUpstreamTimeline } = await import('../adapter/snapshot')
    const { rate: _rate, ...rest } = TIMELINE
    const head = toUpstreamTimeline(rest as ContextTimeline)!
    expect(head.costRead).toBeUndefined()
  })

  it('同一份 gaea 时间线只换算一次（下游按对象身份做派生缓存）', async () => {
    const { toUpstreamTimeline, toUpstreamHead } = await import('../adapter/snapshot')
    expect(toUpstreamTimeline(TIMELINE)).toBe(toUpstreamTimeline(TIMELINE))
    expect(toUpstreamHead(TIMELINE, HEADERS)).toBe(toUpstreamHead(TIMELINE, HEADERS))
    expect(toUpstreamHead(TIMELINE, HEADERS)!.systems).toEqual([{ seq: ts - 61, time: (ts - 60) * 1000, tokens: 2100 }])
  })

  it('请求头投影换毫秒；空档案给 null', async () => {
    const { toUpstreamHeaders } = await import('../adapter/snapshot')
    expect(toUpstreamHeaders(HEADERS)!.headers[0].time).toBe((ts - 60) * 1000)
    expect(toUpstreamHeaders(null)).toBeNull()
  })
})

describe('timelineRoutes（detail / facts / history）', () => {
  async function bundleOf() {
    const mod = await import('../adapter/timelineRoutes')
    return { ...mod, bundle: { tl: TIMELINE, headers: HEADERS, live: true } as const }
  }

  it('detail 给全集合与随数据增长的修订号', async () => {
    const { bundle, detailValue, revOf } = await bundleOf()
    const detail = detailValue(bundle as never)
    expect(detail.rev).toBe(revOf(bundle as never))
    expect(detail.requests).toHaveLength(1)
    expect(detail.fileOps).toHaveLength(3)
    expect(detail.commands).toHaveLength(1)
    expect(detail.head?.model).toBe('glm-x')
  })

  it('facts 的尾窗只给尾部；history 从最新往回翻且不丢行', async () => {
    const { bundle, factsValue, historyValue } = await bundleOf()
    expect((factsValue(bundle as never, ['files'], { filesTail: 2 }).files as { fileOps: unknown[] }).fileOps).toHaveLength(2)
    expect(factsValue(bundle as never, ['head', 'series']).head).toBeDefined()
    const big: ContextTimeline = { ...TIMELINE, events: Array.from({ length: 2505 }, (_, i) => ({ kind: 'inject', seq: i + 1, delta: 1, turn: 1, step: 1, ts })) }
    const bigBundle = { tl: big, headers: null, live: false }
    const first = historyValue(bigBundle, 'events', undefined)!
    expect(first).toMatchObject({ first: 1505, total: 2505, atEnd: true, atStart: false, beforeSeq: 1506 })
    expect(first.rows).toHaveLength(1000)
    const second = historyValue(bigBundle, 'events', { beforeSeq: first.beforeSeq })!
    expect(second).toMatchObject({ first: 505, atEnd: false })
    const third = historyValue(bigBundle, 'events', { beforeSeq: second.beforeSeq })!
    expect(third).toMatchObject({ first: 0, atStart: true })
    expect(third.beforeSeq).toBeUndefined()
    expect(third.rows).toHaveLength(505)
    const seen = new Set([...first.rows, ...second.rows, ...third.rows].map((r) => (r as { seq: number }).seq))
    expect(seen.size).toBe(2505)
  })

  it('history 同 seq 的多行不跨页；未知部分返回 null', async () => {
    const { bundle, historyValue } = await bundleOf()
    const tl: ContextTimeline = { ...TIMELINE, events: [
      { kind: 'inject', seq: 1, delta: 1, turn: 1, step: 1, ts },
      { kind: 'prune', seq: 2, delta: 0, turn: 1, step: 1, ts },
      { kind: 'prune', seq: 2, delta: 0, turn: 1, step: 1, ts },
    ] }
    const page = historyValue({ tl, headers: null, live: false }, 'events', undefined, 1)!
    // 两条 seq=2 必须同一页：页被撑到 2 行。
    expect(page.rows.map((r) => (r as { seq: number }).seq)).toEqual([2, 2])
    expect(historyValue(bundle as never, 'nope', undefined)).toBeNull()
  })
})
