// adapter/feed 单测：尾窗首开 replace、运行中增量 append、静止收尾、加载更旧
// 整窗重建、日志改写、取数失败的错误态与自动重试、dispose 后不再发布。
import { describe, expect, it, vi } from 'vitest'
import { CATCH_UP_MAX_PAGES, MAX_PAGE_LIMIT, PAGE_STEP, TrajectoryFeed, type TrajectoryPageFetcher } from './feed'
import type { TrajectoryEventsPage, TrajectoryEventsQuery, TrajectoryLogEntry } from '../../lib/types/trajectory'
import type { SessionEventWindow } from '../shim/apiSessionController'
import type { SessionEvent } from '../shim/sessionTypes'

const BASE = 1750000000

function entry(seq: number, kind: string, payload: unknown = {}): TrajectoryLogEntry {
  return { seq, ts: BASE + seq, kind, payload }
}

const HEADER = { system: 'sys', tools: [{ name: 'bash', schema: '{"name":"bash","parameters":{}}' }], provider: 'gaea' }

/** n 步的一轮（每步：请求头 + 消息 + 用量），末尾 turn_done。 */
function turnEntries(steps: number): TrajectoryLogEntry[] {
  const out: TrajectoryLogEntry[] = [entry(1, 'turn_started')]
  let seq = 1
  for (let i = 0; i < steps; i += 1) {
    out.push(entry(seq + 1, 'request_header', i === 0 ? HEADER : { systemSame: true, toolsSame: true }))
    out.push(entry(seq + 2, 'message', { text: `答${i}` }))
    out.push(entry(seq + 3, 'usage', { promptTokens: 10, completionTokens: 1 }))
    seq += 3
  }
  out.push(entry(seq + 1, 'turn_done', { err: '' }))
  return out
}

/**
 * 按 Go trajectory.PageEvents 的元数据口径切 [from, to) 一页：空页下标 -1，
 * logEndIndex 恒为日志末下标（空页也带，改写检测靠它）。
 */
function slice(log: TrajectoryLogEntry[], from: number, to = log.length, extra: Partial<TrajectoryEventsPage> = {}): TrajectoryEventsPage {
  const entries = log.slice(from, to)
  return {
    entries,
    hasMore: false,
    startIndex: entries.length > 0 ? from : -1,
    endIndex: entries.length > 0 ? to - 1 : -1,
    logEndIndex: log.length - 1,
    turnBase: 0,
    stepBase: 0,
    turnOpen: false,
    ...extra,
  }
}

/** 绑定零值页（路径空/日志不存在 Go 侧返回零值）：entries 为 null、下标为 0。 */
function nullPage(): TrajectoryEventsPage {
  return { entries: null, hasMore: false, startIndex: 0, endIndex: 0, logEndIndex: 0, turnBase: 0, stepBase: 0, turnOpen: false } as unknown as TrajectoryEventsPage
}

/** 一个可变的假日志：fetcher 按 Go 口径切页（尾窗 = 整段，增量 = afterIndex 起）。 */
function fakeLog(initial: TrajectoryLogEntry[]) {
  const state = { log: initial, cut: initial.length, hasMore: false, fail: false }
  const fetcher = vi.fn<TrajectoryPageFetcher>(async (_path: string, query: TrajectoryEventsQuery): Promise<TrajectoryEventsPage> => {
    if (state.fail) throw new Error('read failed')
    if (query.afterIndex !== undefined) return slice(state.log, query.afterIndex, state.cut)
    return slice(state.log, 0, state.cut, { hasMore: state.hasMore })
  })
  return { state, fetcher }
}

/** 窗口条目 → 事件类型序列；changeOnly 时只看增量批（replace 看 whole 窗口）。 */
function types(window: SessionEventWindow, changeOnly = false): string[] {
  return eventsOf(window, changeOnly).map((event) => event.type)
}

function eventsOf(window: SessionEventWindow, changeOnly = false): SessionEvent[] {
  const change = window.change
  const entries = changeOnly && change.kind !== 'replace' && change.kind !== 'settle-assistant'
    ? change.entries
    : window.entries
  return entries.map((item) => item.event as SessionEvent)
}

describe('TrajectoryFeed', () => {
  it('首开：取尾窗页 → replace，带 hasMore；静止态随即收尾', async () => {
    const entries = turnEntries(3)
    const fetcher = vi.fn<TrajectoryPageFetcher>(async () => slice(entries, 0, entries.length, { hasMore: true }))
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    const windows: SessionEventWindow[] = []
    let seenRevision = feed.getSnapshot().revision
    // 同一订阅面同时承载窗口变更与 feed 态变更：只记窗口换了 revision 的通知。
    feed.subscribe(() => {
      const window = feed.getSnapshot()
      if (window.revision === seenRevision) return
      seenRevision = window.revision
      windows.push(window)
    })
    expect(await feed.tick(false)).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]?.[1]).toEqual({ limit: PAGE_STEP })
    // 先整窗 replace，静止态随即追加收尾（日志完整：turn_done 在页内，只补
    // end-seed）。监听方每次窗口变更各收到一次通知。
    expect(windows.map((window) => window.change.kind)).toEqual(['replace', 'append'])
    const opened = windows.find((window) => window.change.kind === 'replace') as SessionEventWindow
    expect(types(opened).slice(0, 4)).toEqual(['turn/start', 'system/message', 'step/start', 'request/header'])
    expect(types(opened).at(-1)).toBe('turn/end')
    const window = feed.getSnapshot()
    expect(window.hasMore).toBe(true)
    expect(types(window).at(-1)).toBe('session/end-seed')
    expect(feed.state.hasMore).toBe(true)
    expect(feed.state.error).toBeUndefined()
    expect(window.revision).toBe(2)
  })

  it('运行中：tick 增量追平（afterIndex 游标）→ append，revision 逐次 +1', async () => {
    const log = turnEntries(6)
    const { state, fetcher } = fakeLog(log)
    state.cut = 12 // 首开时日志只到下标 11（回合进行到第 4 步的消息，用量未落）
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    const windows: SessionEventWindow[] = []
    feed.subscribe(() => windows.push(feed.getSnapshot()))
    await feed.tick(true) // 运行态首开：不收尾
    expect(types(feed.getSnapshot())).not.toContain('session/end-seed')
    expect(types(feed.getSnapshot()).at(-1)).toBe('assistant/message')
    const revision = feed.getSnapshot().revision
    state.cut = 19 // 日志长出 7 条（第 4 步用量 + 第 5、6 步）
    expect(await feed.tick(true)).toBe(true)
    expect(fetcher.mock.calls.at(-1)?.[1]).toEqual({ afterIndex: 12, limit: PAGE_STEP })
    const window = feed.getSnapshot()
    expect(window.revision).toBe(revision + 1)
    expect(window.change.kind).toBe('append')
    // 跨批迟到用量：消息已发出 → 先重发带用量的修订消息（第 4 步），再续第 5、6 步。
    expect(types(window, true)).toEqual([
      'assistant/message', 'step/end', 'step/start', 'request/header', 'assistant/message',
      'step/end', 'step/start', 'request/header', 'assistant/message',
    ])
    if (window.change.kind !== 'append') throw new Error('expected append')
    const messages = eventsOf(window, true).filter((event) => event.type === 'assistant/message')
    expect(messages.map((event) => event.data.step)).toEqual([4, 5, 6])
    expect(messages.every((event) => event.data.usage !== undefined)).toBe(true)
    // 没有新条目的 tick：不发布（监听方零调用）。
    const before = windows.length
    expect(await feed.tick(true)).toBe(false)
    expect(windows.length).toBe(before)
  })

  it('增量续译沿绝对步号：新步的 step/start 接着上一页的步号往下数', async () => {
    // 首开页首落在一轮的第 2 步里（turnBase=1, stepBase=1）。
    const tail = [entry(40, 'request_header', HEADER), entry(41, 'message', { text: '答' }), entry(42, 'usage')]
    const more = [entry(43, 'request_header', { systemSame: true, toolsSame: true }), entry(44, 'message', { text: '答2' }), entry(45, 'turn_done', { err: '' })]
    const fetcher = vi.fn<TrajectoryPageFetcher>(async (_path: string, query: TrajectoryEventsQuery) => query.afterIndex === undefined
      ? { ...slice(tail, 0), hasMore: true, turnBase: 1, stepBase: 1, turnOpen: true, logEndIndex: 45 }
      : { ...slice(more, 0), startIndex: 43, endIndex: 45, logEndIndex: 45 })
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    await feed.tick(true)
    await feed.tick(true)
    const events = eventsOf(feed.getSnapshot())
    const starts = events.filter((event) => event.type === 'step/start')
    expect(starts.map((event) => event.data)).toEqual([{ turn: 1, step: 2 }, { turn: 1, step: 3 }])
    const ends = events.filter((event) => event.type === 'step/end')
    expect(ends.map((event) => event.data)).toEqual([{ turn: 1, step: 1 }, { turn: 1, step: 2 }, { turn: 1, step: 3 }])
  })

  it('静止→运行→静止：边沿整窗重建，运行态撤掉收尾标记，回到静止先追平再收尾', async () => {
    const log = turnEntries(2)
    const { state, fetcher } = fakeLog(log)
    state.cut = 4 // 首开：回合进行到第 2 步的请求头之前
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    await feed.tick(false)
    // 静止时回合没走完：收尾补 interrupted 的 turn/end + end-seed。
    expect(types(feed.getSnapshot()).slice(-3)).toEqual(['step/end', 'turn/end', 'session/end-seed'])
    await feed.tick(true)
    const running = feed.getSnapshot()
    expect(running.change).toEqual({ kind: 'replace' })
    expect(types(running)).not.toContain('turn/end')
    state.cut = log.length
    await feed.tick(false)
    const idle = feed.getSnapshot()
    expect(types(idle).slice(-2)).toEqual(['turn/end', 'session/end-seed'])
    expect(types(idle).filter((type) => type === 'turn/end')).toHaveLength(1)
  })

  it('加载更旧：页宽加一页后整窗重建（replace）；没有更旧/在途/到上限时不动', async () => {
    const log = turnEntries(2)
    const { state, fetcher } = fakeLog(log)
    state.hasMore = true
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    await feed.tick(false)
    const first = feed.getSnapshot().entries.length
    state.log = turnEntries(6) // 更旧的轮并入
    state.cut = state.log.length
    state.hasMore = false
    const seen: boolean[] = []
    feed.subscribe(() => seen.push(feed.state.loadingOlder))
    expect(await feed.loadOlder()).toBe(true)
    expect(fetcher.mock.calls.at(-1)?.[1]).toEqual({ limit: PAGE_STEP * 2 })
    expect(feed.getSnapshot().change).toEqual({ kind: 'replace' })
    expect(feed.getSnapshot().entries.length).toBeGreaterThan(first)
    expect(feed.state.hasMore).toBe(false)
    expect(feed.state.loadingOlder).toBe(false)
    expect(await feed.loadOlder()).toBe(false) // 已无更旧
    // 并发：在途开窗合并成一次请求。
    state.hasMore = true
    state.log = turnEntries(1)
    state.cut = state.log.length
    await feed.open()
    const before = fetcher.mock.calls.length
    await Promise.all([feed.loadOlder(), feed.loadOlder()])
    expect(fetcher.mock.calls.length).toBe(before + 1)
    expect(seen.at(-1)).toBe(false)
    // 到页宽上限：不再放大。
    for (let i = 0; i < 40; i += 1) await feed.loadOlder()
    expect(fetcher.mock.calls.at(-1)?.[1]?.limit).toBe(MAX_PAGE_LIMIT)
    const atCap = fetcher.mock.calls.length
    expect(await feed.loadOlder()).toBe(false)
    expect(fetcher.mock.calls.length).toBe(atCap)
  })

  it('日志被改写（末条下标倒退）：改走整窗重建', async () => {
    const { state, fetcher } = fakeLog(turnEntries(2))
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    await feed.tick(true)
    state.log = turnEntries(1) // 回退/修复后日志变短
    await feed.tick(true)
    expect(feed.getSnapshot().change).toEqual({ kind: 'replace' })
    expect(fetcher.mock.calls.at(-1)?.[1]).toEqual({ limit: PAGE_STEP }) // 整窗重建走尾窗
  })

  it('取数失败：记入 state.error 不吞；下个 tick 自动重试并清错', async () => {
    const { state, fetcher } = fakeLog(turnEntries(1))
    state.fail = true
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    await expect(feed.tick(false)).rejects.toThrow('read failed')
    expect(feed.state.error).toBe('read failed')
    expect(feed.getSnapshot().entries).toHaveLength(0)
    state.fail = false
    expect(await feed.tick(false)).toBe(true)
    expect(feed.state.error).toBeUndefined()
    expect(feed.getSnapshot().entries.length).toBeGreaterThan(0)
  })

  it('追平中途失败：标记未追平，静止 tick 也会补追而不是只收尾', async () => {
    const { state, fetcher } = fakeLog(turnEntries(4))
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    await feed.tick(true)
    state.fail = true
    await expect(feed.tick(true)).rejects.toThrow('read failed')
    expect(feed.state.error).toBe('read failed')
    state.fail = false
    expect(await feed.tick(false)).toBe(true)
    expect(feed.state.error).toBeUndefined()
    expect(types(feed.getSnapshot()).at(-1)).toBe('session/end-seed')
  })

  it('绑定零值页与空日志：归一为空页不抛；之后日志长出来能开窗', async () => {
    let empty = true
    const log = turnEntries(1)
    const fetcher = vi.fn<TrajectoryPageFetcher>(async (_path: string, query: TrajectoryEventsQuery) => {
      if (empty) return nullPage()
      return query.afterIndex === undefined ? slice(log, 0) : slice(log, query.afterIndex)
    })
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    expect(await feed.tick(true)).toBe(false)
    expect(feed.getSnapshot().entries).toEqual([])
    empty = false
    expect(await feed.tick(true)).toBe(true)
    expect(feed.getSnapshot().change).toEqual({ kind: 'replace' })
    expect(feed.getSnapshot().entries.length).toBeGreaterThan(0)
  })

  it('dispose：在途取数完成后不再发布；新 tick 重新激活', async () => {
    let release: (page: TrajectoryEventsPage) => void = () => {}
    const log = turnEntries(1)
    const fetcher = vi.fn<TrajectoryPageFetcher>(() => new Promise<TrajectoryEventsPage>((resolve) => { release = resolve }))
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    const listener = vi.fn()
    feed.subscribe(listener)
    const pending = feed.tick(false)
    feed.dispose()
    release(slice(log, 0))
    expect(await pending).toBe(false)
    expect(feed.getSnapshot().entries).toHaveLength(0)
    expect(listener).not.toHaveBeenCalled()
    feed.subscribe(listener)
    const again = feed.tick(false)
    release(slice(log, 0))
    expect(await again).toBe(true)
    expect(listener).toHaveBeenCalled()
  })

  it('监听方抛错：留痕不吞、不重发、后续监听方不再被调用', async () => {
    const log = turnEntries(1)
    const feed = new TrajectoryFeed(async () => slice(log, 0), 'ws/a/s.session')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const later = vi.fn()
    feed.subscribe(() => { throw new Error('definition update failed') })
    feed.subscribe(later)
    await feed.tick(true)
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0]?.[1]).toEqual(new Error('definition update failed'))
    expect(later).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('追平循环有上限：绑定恒报 hasMore 时不空转', async () => {
    const fetcher = vi.fn<TrajectoryPageFetcher>(async (_path: string, query: TrajectoryEventsQuery) => {
      const from = query.afterIndex ?? 0
      return { entries: [entry(from, 'notice', { text: 'n' })], hasMore: true, startIndex: from, endIndex: from, logEndIndex: from, turnBase: 0, stepBase: 0, turnOpen: false }
    })
    const feed = new TrajectoryFeed(fetcher, 'ws/a/s.session')
    await feed.tick(true)
    await feed.tick(true)
    expect(fetcher.mock.calls.length).toBe(1 + CATCH_UP_MAX_PAGES)
  })
})
