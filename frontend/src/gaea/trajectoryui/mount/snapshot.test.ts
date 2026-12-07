// 快照断言测试：真引擎折叠必须出节点。
// 这层补 jsdom 的盲区——虚拟行不渲染、渲染层异常也不冒泡，只有快照内容
// 能证明「引擎→视图」链路真的有货（2026-12-07 装机版「轨迹全空」正是
// 渲染断言漏过的）。数据源用 testing/mockLog（与真实日志同形）。
import { describe, expect, it } from 'vitest'
import { createTrajectoryHost } from '../adapter/host'
import type { TrajectoryPageFetcher } from '../adapter/feed'
import { mockTrajectoryEvents } from '../testing/mockLog'
import type { TrajectoryEventsPage, TrajectoryEventsQuery, TrajectoryLogEntry } from '../../lib/types/trajectory'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Snapshot = any

/** 订阅即激活目标（与 useSyncExternalStore 同路径），返回当前轨迹快照。 */
 
function activeSnapshot(host: ReturnType<typeof createTrajectoryHost>): Snapshot {
  host.trajectorySource.subscribe(() => {})
  return host.trajectorySource.getSnapshot() as Snapshot
}

const fetchMock: TrajectoryPageFetcher = async (_path, query) => mockTrajectoryEvents(query)

const BASE = 1750000000
function entry(seq: number, kind: string, payload: unknown = {}): TrajectoryLogEntry {
  return { seq, ts: BASE + seq, kind, payload }
}
const HEADER = { system: '你是办公助手', tools: [{ name: 'bash', schema: '{"name":"bash","description":"跑命令","parameters":{"type":"object"}}' }], provider: 'gaea' }

describe('引擎快照合同（vendored 折叠必须出节点）', () => {
  it('mock 日志折叠出 eventNodes + requests + callSchemas（绝对轮/步号、提示、工具 schema）', async () => {
    const host = createTrajectoryHost({ sessionPath: 'ws/probe/p.session', locale: 'zh', fetchPage: fetchMock })
    expect(await host.refresh(false)).toBe(true)
    const snap = activeSnapshot(host)
    expect(snap.eventNodes.map((node: Snapshot) => node.kind)).toEqual([
      'user', 'assistant', 'tool-result', 'assistant', 'tool-result', 'assistant',
      'user', 'assistant', 'tool-result', 'assistant',
    ])
    // 轮/步号是日志绝对值：两轮 1/2，步号轮内递增。
    expect(snap.eventNodes.filter((node: Snapshot) => node.kind === 'assistant').map((node: Snapshot) => [node.turn, node.step]))
      .toEqual([[1, 1], [1, 2], [1, 3], [2, 1], [2, 2]])
    // 助手消息：推理/正文/工具调用块齐全，source.provider 来自请求头。
    const first = snap.eventNodes[1] as Snapshot
    expect(first.blocks.map((block: Snapshot) => block.kind)).toEqual(['reasoning', 'text', 'tool-call'])
    expect(first.providerMetadata).toEqual({ provider: 'gaea', model: undefined })
    expect(first.timing).toMatchObject({ stepStartTime: (BASE + 100) * 1000, firstTokenTime: (BASE + 101) * 1000 })
    // 工具结果：参数原文 + 输出正文 + 计时（派发→结果）。
    const result = snap.eventNodes[2] as Snapshot
    expect(result).toMatchObject({ callId: 'call_00_bash', name: 'bash', isError: false, callTime: (BASE + 102) * 1000 })
    expect(result.args).toMatchObject({ chunks: ['{"command":"ls -la"}'], sealed: true })
    expect(result.content[0].text).toContain('方案说明.md')
    // 请求视图：每步一条、全部完成；首条带 system + 工具 schema + initial 变更。
    expect(snap.requests).toHaveLength(5)
    expect(snap.requests.every((request: Snapshot) => request.purpose === 'assistant' && request.status === 'complete')).toBe(true)
    expect(snap.requests[0].prompt.system).toContain('你是 gaea')
    expect(snap.requests[0].prompt.tools.map((tool: Snapshot) => tool.name)).toEqual(['bash', 'read_file'])
    expect(snap.requests[0].promptChange).toMatchObject({ kind: 'initial' })
    expect(snap.requests[1].promptChange).toBeUndefined() // 请求头逐字节未变
    // 用量是互斥桶：promptTokens 扣掉缓存命中。
    expect(snap.requests[1].usage).toEqual({ inputTokens: 2381, outputTokens: 96, cacheReadTokens: 11629 })
    // 工具 schema 按调用 ID 入册（检查器高亮数据源）。
    expect([...snap.callSchemas.keys()]).toEqual(['call_00_bash', 'call_01_read', 'call_02_bash'])
    expect(snap.callSchemas.get('call_00_bash')).toMatchObject({ name: 'bash', description: '执行一条 shell 命令并返回输出' })
    // 静止态：没有进行中的部分助手、没有运行中的调用。
    expect(snap.partial).toBeNull()
    expect(snap.runningCalls).toEqual([])
    host.dispose()
  })

  it('运行中：流式增量出 partial 助手（带首 token 时刻），消息落定后收回', async () => {
    const log = [
      entry(1, 'turn_started'),
      entry(2, 'request_header', HEADER),
      entry(3, 'text', { text: '我先' }),
      entry(4, 'message', { text: '我先看看' }),
      entry(5, 'usage', { promptTokens: 10, completionTokens: 3 }),
      entry(6, 'turn_done', { err: '' }),
    ]
    let cut = 3 // 首开：只到第一条增量
    const fetchPage: TrajectoryPageFetcher = async (_path, query: TrajectoryEventsQuery): Promise<TrajectoryEventsPage> => {
      const from = query.afterIndex ?? 0
      const entries = log.slice(from, cut)
      return {
        entries, hasMore: false,
        startIndex: entries.length > 0 ? from : -1, endIndex: entries.length > 0 ? cut - 1 : -1,
        logEndIndex: log.length - 1, turnBase: 0, stepBase: 0, turnOpen: false,
      }
    }
    const host = createTrajectoryHost({ sessionPath: 'ws/live/s.session', locale: 'zh', fetchPage })
    await host.refresh(true)
    const partial = activeSnapshot(host).partial
    expect(partial).toMatchObject({ turn: 1, step: 1 })
    expect(partial.blocks).toEqual([{ kind: 'text', text: '我先' }])
    expect(partial.timing.firstTokenTime).toBe((BASE + 3) * 1000)
    // 运行中的工具调用：派发后结果未到 → runningCalls。
    cut = 4
    await host.refresh(true)
    expect(activeSnapshot(host).partial).toBeNull()
    expect(activeSnapshot(host).eventNodes.some((node: Snapshot) => node.kind === 'assistant' && node.blocks[0].text === '我先看看')).toBe(true)
    host.dispose()
  })

  it('回合出错与崩溃遗留：turn/end 的失败进快照，孤儿轮在静止态补 interrupted 收尾', async () => {
    const log = [
      entry(1, 'turn_started'), entry(2, 'request_header', HEADER), entry(3, 'message', { text: '答' }), entry(4, 'turn_done', { err: '流空闲超时：超过 10m0s 无数据' }),
      entry(5, 'turn_started'), entry(6, 'request_header', { systemSame: true, toolsSame: true }), entry(7, 'text', { text: '写到一半' }),
    ]
    const fetchPage: TrajectoryPageFetcher = async () => ({ entries: log, hasMore: false, startIndex: 0, endIndex: log.length - 1, logEndIndex: log.length - 1, turnBase: 0, stepBase: 0, turnOpen: false })
    const host = createTrajectoryHost({ sessionPath: 'ws/err/s.session', locale: 'zh', fetchPage })
    await host.refresh(false)
    const snap = activeSnapshot(host)
    // turn/end 节点不单列：失败原因并到该轮最后一条请求上（上游口径）。
    expect(snap.eventNodes.filter((node: Snapshot) => node.kind === 'turn-end')).toEqual([])
    expect(snap.requests.map((request: Snapshot) => [request.turn, request.status, request.error])).toEqual([
      [1, 'error', '流空闲超时：超过 10m0s 无数据'],
      [2, 'error', undefined], // 崩溃遗留：收尾补的是 interrupted（没有失败文本）
    ])
    // 第 2 轮没走完：写出的一半作为 interrupted 助手节点保留。
    const orphan = snap.eventNodes.find((node: Snapshot) => node.kind === 'assistant' && node.turn === 2)
    expect(orphan).toMatchObject({ interrupted: true })
    expect(orphan.blocks).toEqual([{ kind: 'text', text: '写到一半' }])
    expect(snap.requests.find((request: Snapshot) => request.turn === 2).status).toBe('error')
    host.dispose()
  })

  it('空页/孤儿条目不炸折叠（快照兜底空集）', async () => {
    const empty: TrajectoryEventsPage = { entries: [], hasMore: false, startIndex: -1, endIndex: -1, logEndIndex: -1, turnBase: 0, stepBase: 0, turnOpen: false }
    const host = createTrajectoryHost({ sessionPath: 'ws/none/s.session', locale: 'en', fetchPage: async () => empty })
    expect(await host.refresh(false)).toBe(false)
    const snap = activeSnapshot(host)
    expect(snap.eventNodes).toEqual([])
    expect(snap.requests).toEqual([])
    host.dispose()
  })
})
