// adapter/feed.ts — 会话事件窗口源（SessionEventSource 契约的 gaea 实现）。
//
// 引擎消费面 = getSnapshot/subscribe（上游 MutableSessionEventSource 的
// duck-type 最小面）。两种窗口变更，都是引擎原生支持的：
//  - replace：首开 / 「加载更旧」/ 运行边沿 / 日志被改写——取一页条目交给
//    一个新直译器从头直译，整窗重建（页宽逐级放大，所以翻更旧不拼前缀）；
//  - append：运行中的增量追平——只取上次之后的新条目，沿用同一个直译器
//    续译（轮/步号、请求头去重基准、工具调用归属跨批连续）。
//
// 尾窗策略：首开只喂最近一页（hasMore=true），「加载更旧」把页宽加一页再
// 重建——长会话不全量传输，与上游「开在当前尾部、按需加载更旧」一致。
// tick(running) 是唯一的推进入口（mount 的 live-reload 回调）：按运行态
// 边沿决定开窗/追平/收尾，取数失败记入 state.error 并在下个 tick 自动重试。

import type { SessionEventSource, SessionEventWindow, SessionEventLikeEntry } from '../shim/apiSessionController'
import type { SessionEvent } from '../shim/sessionTypes'
import type { TrajectoryEventsPage, TrajectoryEventsQuery } from '../../lib/types/trajectory'
import { TrajectoryTranslator } from './events'

export interface TrajectoryPageFetcher {
  (sessionPath: string, query: TrajectoryEventsQuery): Promise<TrajectoryEventsPage>
}

/** 页宽（按非增量条目计）：首开一页，每次「加载更旧」加一页。 */
export const PAGE_STEP = 800
/** 与 Go trajectory.MaxEventsPageLimit 对齐的页宽上限。 */
export const MAX_PAGE_LIMIT = 12000
/** 单次追平最多循环的页数（防御：绑定异常时不空转）。 */
export const CATCH_UP_MAX_PAGES = 64

export interface TrajectoryFeedState {
  loadingOlder: boolean
  hasMore: boolean
  /**
   * 首开在途：新建起为 true，首开成功/失败后清除；整窗重建与「加载更旧」不再
   * 置位。映射上游会话 openState='loading'——上游表格没有它就会在数据到达前
   * 初始化滚动位置，数据来了停在顶部并连触自动「加载更早」（2026-12-07 真机：
   * 换会话后账本落在第 1 轮）。
   */
  opening: boolean
  /** 最近一次取数失败的原因（成功后清空）；视图据它显示错误态而不是空白。 */
  error: string | undefined
}

const EMPTY_WINDOW = (): SessionEventWindow => ({ entries: [], hasMore: false, revision: 0, change: { kind: 'replace' } })

function toEntries(events: readonly SessionEvent[]): SessionEventLikeEntry[] {
  return events.map((event) => ({ type: 'event' as const, event }))
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * 页面归一。绑定在路径空/日志不存在时返回 Go 零值页（entries 为 null、下标
 * 为 0）；PageEvents 的空页下标恒为 -1 且 logEndIndex 照带。两者都归一成
 * 「什么都没有」的空页（logEndIndex=-1），其余页只保证 entries 非空数组。
 */
function normalizePage(page: TrajectoryEventsPage): TrajectoryEventsPage {
  const empty: TrajectoryEventsPage = { entries: [], hasMore: false, startIndex: -1, endIndex: -1, logEndIndex: -1, turnBase: 0, stepBase: 0, turnOpen: false }
  if (page == null || page.entries == null) return empty
  if (page.entries.length === 0) return page.endIndex === -1 ? { ...page, entries: [] } : empty
  return page
}

export class TrajectoryFeed implements SessionEventSource {
  private window: SessionEventWindow = EMPTY_WINDOW()
  private readonly listeners = new Set<() => void>()
  /** 首开页建立的直译器；增量批沿用它续译。 */
  private translator: TrajectoryTranslator | undefined
  /** 主窗已覆盖到的日志下标（-1=还没开窗/空日志）。 */
  private headEndIndex = -1
  private logEndIndex = -1
  private hasMoreOlder = false
  private caughtUp = true
  /** 当前页宽（按非增量条目计）：首开一页，「加载更旧」逐级放大。 */
  private limit = PAGE_STEP
  /** feed 态（身份稳定：只在值变化时换新对象，供选择器 hook 做快照比较）。 */
  private current: TrajectoryFeedState = { loadingOlder: false, hasMore: false, opening: true, error: undefined }
  private running: boolean | undefined
  private opening: Promise<boolean> | undefined
  private disposed = false

  constructor(
    private readonly fetcher: TrajectoryPageFetcher,
    private readonly sessionPath: string,
  ) {}

  getSnapshot(): SessionEventWindow {
    return this.window
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** feed 态（视图 useSession 选择器与错误态的数据源）。 */
  get state(): TrajectoryFeedState {
    return this.current
  }

  dispose(): void {
    // 只标记不清订阅者：listeners 里除了视图的 useSyncExternalStore，还有
    // ui-conversation 引擎自己的 follow 订阅（BoundConversation.start）——它
    // 只在装配时订一次、被 clear 后不会补订，整窗从此永远空表（2026-12-08
    // mock 走查定罪：StrictMode mount→dispose→remount 后轨迹恒空）。引擎图
    // 随宿主一起可回收，这里不需要强断引用；publish/dispose 闸已挡住死宿主
    // 的通知，tick 复活语义（见 tick 注释）也依赖订阅仍在。
    this.disposed = true
  }

  /** notify=false 只换态不发通知：调用方随后自己通知（见 openInner 的窗口发布）。 */
  private setState(patch: Partial<TrajectoryFeedState>, notify = true): void {
    const next = { ...this.current, ...patch }
    if (next.loadingOlder === this.current.loadingOlder
      && next.hasMore === this.current.hasMore
      && next.opening === this.current.opening
      && next.error === this.current.error) return
    this.current = next
    if (notify) this.notify()
  }

  /**
   * 推进一步（live-reload tick）。运行边沿整窗重建：静止→运行撤掉尾部的
   * 收尾/边界标记，运行→静止先追平再收尾；同一运行态下运行中增量追平、
   * 静止只做幂等收尾。开窗失败（含首次）不置 running 之外的任何态，下个
   * tick 自然重试。
   * @returns 本次是否追进了新事件。
   */
  async tick(running: boolean): Promise<boolean> {
    // 新的 tick = 宿主仍在用（StrictMode 开发态会先 dispose 再重挂 effect）。
    this.disposed = false
    const edge = this.running
    this.running = running
    let changed: boolean
    if (edge !== undefined && edge !== running) {
      // 运行边沿：整窗重建（撤掉静止态的收尾标记，或从最新尾部起步）。
      if (running) changed = await this.open()
      else {
        await this.catchUp()
        changed = this.seedEnd()
      }
    } else if (this.translator === undefined || !this.caughtUp) {
      // 首开（或上次开窗/追平失败）：开窗后静止态随即收尾。
      changed = await this.open()
      if (!running) changed = this.seedEnd() || changed
    } else if (running) {
      changed = await this.catchUp()
    } else {
      changed = this.seedEnd()
    }
    return changed
  }

  /**
   * 首开或整窗重建：取当前页宽的尾窗页 → 全量直译 → replace。
   * 并发调用合并成一次在途请求。
   */
  open(): Promise<boolean> {
    if (this.opening !== undefined) return this.opening
    const opening = this.openInner().finally(() => {
      if (this.opening === opening) this.opening = undefined
      // 成功/取数失败路径已各自清除；这里兜直译抛错，不让视图卡在加载态。
      this.setState({ opening: false })
    })
    this.opening = opening
    return opening
  }

  private async openInner(): Promise<boolean> {
    let page: TrajectoryEventsPage
    try {
      page = normalizePage(await this.fetcher(this.sessionPath, { limit: this.limit }))
    } catch (error) {
      if (!this.disposed) this.setState({ error: errorText(error), opening: false })
      throw error
    }
    if (this.disposed) return false
    const translator = new TrajectoryTranslator({
      turnBase: page.turnBase,
      stepBase: page.stepBase,
      turnOpen: page.turnOpen,
      atLogHead: page.startIndex === 0,
    })
    const events = translator.translate(page.entries)
    this.translator = translator
    this.headEndIndex = page.endIndex
    this.logEndIndex = page.logEndIndex
    this.hasMoreOlder = page.hasMore && this.limit < MAX_PAGE_LIMIT
    this.caughtUp = true
    // 首开加载态随窗口发布一并清除：下面的 publish 自带一次通知，这里不另发。
    this.setState({ hasMore: this.hasMoreOlder, error: undefined, opening: false }, false)
    this.publish({ kind: 'replace' }, toEntries(events), this.hasMoreOlder)
    return events.length > 0
  }

  /**
   * 增量追平：取上次之后的新条目 → 同一直译器续译 → append，循环到追平
   * 日志尾。日志被改写（末条下标倒退：回退/修复）时改走整窗重建。
   * @returns 本次是否追进了新事件。
   */
  async catchUp(): Promise<boolean> {
    if (this.opening !== undefined) return false
    // 还没有可续译的窗口：等价于开窗。
    if (this.translator === undefined || this.headEndIndex < 0) return this.open()
    let appended = 0
    for (let page = 0; page < CATCH_UP_MAX_PAGES; page += 1) {
      let next: TrajectoryEventsPage
      try {
        next = normalizePage(await this.fetcher(this.sessionPath, { afterIndex: this.headEndIndex + 1, limit: PAGE_STEP }))
      } catch (error) {
        this.caughtUp = false
        if (!this.disposed) this.setState({ error: errorText(error) })
        throw error
      }
      if (this.disposed) return false
      if (next.logEndIndex < this.logEndIndex) return this.open()
      this.logEndIndex = next.logEndIndex
      this.caughtUp = !next.hasMore
      this.setState({ error: undefined })
      if (next.endIndex < 0) break
      const events = this.translator.translate(next.entries)
      this.headEndIndex = next.endIndex
      if (events.length > 0) {
        appended += events.length
        this.publish({ kind: 'append', entries: toEntries(events) }, [...this.window.entries, ...toEntries(events)], this.window.hasMore)
      }
      if (!next.hasMore) break
    }
    return appended > 0
  }

  /**
   * 加载更旧：页宽加一页后整窗重建（绝对轮/步号保证同一轮身份不变）。
   * 没有更旧、已在加载、或已到页宽上限时不动。
   */
  async loadOlder(): Promise<boolean> {
    if (this.opening !== undefined || !this.hasMoreOlder || this.limit >= MAX_PAGE_LIMIT) return false
    this.limit += PAGE_STEP
    this.setState({ loadingOlder: true })
    try {
      return await this.open()
    } finally {
      this.setState({ loadingOlder: false })
    }
  }

  /**
   * 会话静止：给日志尾部收口（孤儿轮 interrupted 收尾 + session/end-seed
   * 边界）。幂等；运行边沿上的整窗重建会撤掉。
   * @returns 是否追进了收尾事件。
   */
  seedEnd(): boolean {
    const translator = this.translator
    if (translator === undefined) return false
    const events = translator.endSeed()
    if (events.length === 0) return false
    this.publish({ kind: 'append', entries: toEntries(events) }, [...this.window.entries, ...toEntries(events)], this.window.hasMore)
    return true
  }

  private publish(change: SessionEventWindow['change'], entries: readonly SessionEventLikeEntry[], hasMore: boolean): void {
    if (this.disposed) return
    this.window = { entries, hasMore, revision: this.window.revision + 1, change }
    this.notify()
  }

  private notify(): void {
    // dispose 期间不通知（含 open 收尾的 setState 通知）：旧监听方已随宿主
    // 卸载，不该再收到已废弃窗口的推送；tick 复活时先清 disposed，通知恢复。
    if (this.disposed) return
    for (const listener of [...this.listeners]) {
      try {
        listener()
      } catch (error) {
        // 增量路径上引擎抛错（某个定义的增量更新失败）：引擎自己已经整窗
        // 重建过（ConversationUpdateError.rebuilt），快照是齐的；重建也失败时
        // 它留待下次 flush 重试。这里只留痕不重发——重发会把确定性错误变成
        // 无限循环。
        console.error('[trajectoryui] 引擎处理窗口变更失败：', error)
        return
      }
    }
  }
}
