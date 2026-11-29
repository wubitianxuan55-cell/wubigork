// Route values for the timeline family. The vendored detail store reads one gaea
// timeline through three shapes — /detail (legacy full read), /facts (part reads
// with tail windows) and /history (backward paging). All three are built from the
// same TimelineBundle so a cold start (before the seat projection lands) and the
// legacy path never disagree.
import type { ContextHeaders, ContextTimeline } from '../../lib/types/context'
import type {
  ContextTimelineDetail,
  FileOpRecord,
  HistoryPage,
  HistoryPart,
  HistoryRow,
  RequestRecord,
  Snapshot,
  TimingSpan,
} from '../vendor/src/shared/types'
import { commandOf, fileOpOf, timelineRevOf, toUpstreamHead } from './snapshot'

export interface TimelineBundle {
  tl: ContextTimeline
  headers: ContextHeaders | null
  /** 会话是否仍在运行（决定上游要不要继续追新）。 */
  live: boolean
}

export type FactPart = 'head' | 'series' | 'requests' | 'nodes' | 'events' | 'files' | 'commands' | 'spans'

export interface FactWindow {
  requestsTail?: number
  nodesTail?: number
  eventsTail?: number
  filesTail?: number
  commandsTail?: number
  spansTail?: number
}

export interface SlimRequest {
  turn?: number
  step?: number
  time: number
  seq: number
  total: number
  prompt?: number
  activeMs?: number
}

const HISTORY_PAGE_MAX = 1000

function tailOf<T>(rows: readonly T[], n: number | undefined): T[] {
  return n !== undefined && Number.isFinite(n) && n >= 0 && rows.length > n ? rows.slice(rows.length - n) : [...rows]
}

type CollectionKey = 'requests' | 'events' | 'nodes' | 'archive' | 'spans'

// 换算走 snapshot 模块的按对象缓存：同一份 gaea 时间线只换算一次，三条路由
// 拿到的是同一批上游对象（下游按对象身份做派生缓存）。
function collectionOf<K extends CollectionKey>(bundle: TimelineBundle, key: K): Snapshot[K] {
  return toUpstreamHead(bundle.tl, bundle.headers)?.[key] ?? ([] as unknown as Snapshot[K])
}

function commandStatsOf(bundle: TimelineBundle): Snapshot['commandStats'] {
  return toUpstreamHead(bundle.tl, bundle.headers)?.commandStats
}

export function revOf(bundle: TimelineBundle): number {
  return timelineRevOf(bundle.tl)
}

function requestsOf(bundle: TimelineBundle): RequestRecord[] {
  return collectionOf(bundle, 'requests')
}

/** 精简请求序列（上游 /facts 的 series 部分）：只带画趋势柱要的字段。 */
export function seriesOf(bundle: TimelineBundle): SlimRequest[] {
  return requestsOf(bundle).map((r) => ({
    turn: r.turn,
    step: r.step,
    time: r.time,
    seq: r.seq,
    total: r.system + r.tools + r.user + r.inject + (r.skill ?? 0) + r.assistant + r.tool,
    ...(r.prompt !== undefined ? { prompt: r.prompt } : {}),
    ...(r.activeMs !== undefined ? { activeMs: r.activeMs } : {}),
  }))
}

/** /detail 的值：全集合 + 头。 */
export function detailValue(bundle: TimelineBundle): ContextTimelineDetail {
  const head = toUpstreamHead(bundle.tl, bundle.headers)
  return {
    rev: revOf(bundle),
    ...(head !== null ? { head } : {}),
    requests: requestsOf(bundle),
    events: collectionOf(bundle, 'events'),
    nodes: collectionOf(bundle, 'nodes'),
    droppedNodes: bundle.tl.nodesDropped ?? 0,
    archive: collectionOf(bundle, 'archive'),
    ...(bundle.tl.nodesFloor !== undefined ? { surfaceFloor: bundle.tl.nodesFloor } : {}),
    fileOps: fileOpsOf(bundle),
    commands: commandsOf(bundle),
    ...(commandStatsOf(bundle) !== undefined ? { commandStats: commandStatsOf(bundle) } : {}),
    ...(head?.spans !== undefined ? { spans: head.spans } : {}),
  }
}

function fileOpsOf(bundle: TimelineBundle): FileOpRecord[] {
  return (bundle.tl.files ?? []).map(fileOpOf)
}

function commandsOf(bundle: TimelineBundle) {
  return (bundle.tl.commands ?? []).map(commandOf)
}

/** /facts 的值：按请求的部分取，窗口只要尾部时给尾部。 */
export function factsValue(bundle: TimelineBundle, parts: readonly string[], window?: FactWindow): Record<string, unknown> {
  const head = toUpstreamHead(bundle.tl, bundle.headers)
  const out: Record<string, unknown> = {}
  for (const part of parts) {
    switch (part) {
      case 'head':
        if (head !== null) out.head = head
        break
      case 'series':
        out.series = seriesOf(bundle)
        break
      case 'requests':
        out.requests = tailOf(requestsOf(bundle), window?.requestsTail)
        break
      case 'events':
        out.events = tailOf(collectionOf(bundle, 'events'), window?.eventsTail)
        break
      case 'nodes': {
        const full = window?.nodesTail === undefined
        const nodes = tailOf(collectionOf(bundle, 'nodes'), window?.nodesTail)
        const value: Record<string, unknown> = {
          nodes,
          archive: collectionOf(bundle, 'archive'),
          droppedNodes: bundle.tl.nodesDropped ?? 0,
        }
        // 只有给全量时 floor 才是真实边界；给尾部窗口时 floor 不表达。
        if (full && bundle.tl.nodesFloor !== undefined) value.surfaceFloor = bundle.tl.nodesFloor
        out.nodes = value
        break
      }
      case 'files':
        out.files = { fileOps: tailOf(fileOpsOf(bundle), window?.filesTail) }
        break
      case 'commands': {
        const value: Record<string, unknown> = { commands: tailOf(commandsOf(bundle), window?.commandsTail) }
        if (commandStatsOf(bundle) !== undefined) value.commandStats = commandStatsOf(bundle)
        out.commands = value
        break
      }
      case 'spans':
        out.spans = tailOf(spansOf(bundle), window?.spansTail)
        break
      default:
        break
    }
  }
  return out
}

function spansOf(bundle: TimelineBundle): TimingSpan[] {
  return collectionOf(bundle, 'spans') ?? []
}

interface SeqRow {
  seq: number
  ord?: number
}

const HISTORY_PARTS = new Set<string>(['requests', 'events', 'milestones', 'nodes', 'archive', 'files', 'spans'])

function rowsOfPart(bundle: TimelineBundle, part: string): SeqRow[] {
  switch (part) {
    case 'requests':
      return requestsOf(bundle)
    case 'events':
      return collectionOf(bundle, 'events') as unknown as SeqRow[]
    case 'milestones':
      return []
    case 'nodes':
      return collectionOf(bundle, 'nodes') as unknown as SeqRow[]
    case 'archive':
      return collectionOf(bundle, 'archive') as unknown as SeqRow[]
    case 'files':
      return fileOpsOf(bundle)
    case 'spans':
      // 计时段本身没有序号：按起点排好后的下标作序号，分页游标才有稳定的键。
      return spansOf(bundle).map((span, index) => ({ ...span, seq: index + 1 }))
    default:
      return []
  }
}

function compareRows(a: SeqRow, b: SeqRow): number {
  return a.seq !== b.seq ? a.seq - b.seq : (a.ord ?? 0) - (b.ord ?? 0)
}

/** 第一个 seq >= target 的下标。 */
function upperBound(rows: SeqRow[], target: number): number {
  let low = 0
  let high = rows.length
  while (low < high) {
    const mid = low + Math.floor((high - low) / 2)
    if (rows[mid].seq < target) low = mid + 1
    else high = mid
  }
  return low
}

/**
 * /history 的值。约定（上游 historyPaging.ts）：全集按 seq 升序、下标 0 是最旧一行；
 * 一页是游标之前最新的 limit 行（页内升序），first = 页首行在全集里的下标；
 * beforeSeq / beforeIndex 指向再往前的起点，到头（atStart）时不再给。同 seq 的
 * 多行不跨页（游标按 seq 切，切在同 seq 中间会丢行）。
 */
export function historyValue(
  bundle: TimelineBundle,
  part: string,
  cursor: { beforeSeq?: number; beforeIndex?: number } | undefined,
  limit = HISTORY_PAGE_MAX,
): HistoryPage | null {
  if (!HISTORY_PARTS.has(part)) return null
  const rows = rowsOfPart(bundle, part).sort(compareRows)
  const total = rows.length
  let end = total
  if (cursor?.beforeSeq !== undefined && Number.isFinite(cursor.beforeSeq)) {
    end = upperBound(rows, cursor.beforeSeq)
  } else if (cursor?.beforeIndex !== undefined && Number.isFinite(cursor.beforeIndex)) {
    end = Math.min(total, Math.max(0, Math.floor(cursor.beforeIndex)))
  }
  const size = Math.max(1, Math.min(HISTORY_PAGE_MAX, Math.floor(limit)))
  let start = Math.max(0, end - size)
  while (start > 0 && rows[start - 1].seq === rows[start].seq) start--
  const pageRows = rows.slice(start, end)
  const first = start
  const atStart = first === 0
  return {
    rev: revOf(bundle),
    live: bundle.live,
    part: part as HistoryPart,
    rows: pageRows as unknown as HistoryRow[],
    first,
    last: pageRows.length === 0 ? -1 : first + pageRows.length - 1,
    total,
    atStart,
    atEnd: end === total,
    ...(atStart || pageRows.length === 0 ? {} : { beforeSeq: pageRows[0].seq, beforeIndex: first }),
  }
}
