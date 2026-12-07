// 浏览器开发 mock 的轨迹数据源（?mock=1）：一份与真实日志同形的小会话，
// 两板 mock 桥共用。形状逐字段对齐 internal/gaea/agent/session/log.go 的
// payload 族（含真实日志的重复 seq：user_message 与 turn_started 同 seq）。
// 分页语义与 Go trajectory.PageEvents 一致（尾窗 / beforeIndex / afterIndex），
// 但不做增量合并与请求头去重——mock 只求演示形态，不求体积。
import type { TrajectoryEventsPage, TrajectoryEventsQuery, TrajectoryLogEntry } from '../../lib/types/trajectory'

const BASH_SCHEMA = JSON.stringify({
  name: 'bash',
  description: '执行一条 shell 命令并返回输出',
  parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
})
const READ_SCHEMA = JSON.stringify({
  name: 'read_file',
  description: '读取工作区文本文件',
  parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
})
const SYSTEM = '你是 gaea（盖亚）——用户的通用办公 AI 助手。\n回答前先核对事实。'

const HEADER = {
  system: SYSTEM,
  tools: [
    { name: 'bash', schema: BASH_SCHEMA, source: 'builtin-workspace' },
    { name: 'read_file', schema: READ_SCHEMA, source: 'builtin-workspace' },
  ],
  window: 1000000,
  provider: 'gaea',
}

function bashOutput(result: string): string {
  return JSON.stringify({ ok: true, success: true, code: 'ok', data: { result }, tool: 'bash' })
}

const RAW: Array<[number, number, string, unknown]> = [
  [1, 1750000100, 'user_message', { content: '看看工作区里有哪些材料，挑一份最新的读给我听' }],
  [1, 1750000100, 'turn_started', { trigger: 'user' }],
  [2, 1750000100, 'phase', { reasoning: '', text: '思考中' }],
  [3, 1750000100, 'request_header', HEADER],
  [4, 1750000101, 'reasoning', { reasoning: '', text: '先列目录' }],
  [5, 1750000101, 'text', { reasoning: '', text: '我先看一下工作区里有哪些材料。' }],
  [6, 1750000101, 'message', { reasoning: '先列目录', text: '我先看一下工作区里有哪些材料。' }],
  [7, 1750000101, 'usage', { promptTokens: 11629, completionTokens: 125, totalTokens: 11754, cacheMissTokens: 11629, source: 'executor', turn: 1 }],
  [8, 1750000102, 'tool_dispatch', { id: 'call_00_bash', name: 'bash', args: JSON.stringify({ command: 'ls -la' }), turn: 1 }],
  [9, 1750000102, 'approval_auto', { decided: 'headless', source: 'gate', subject: 'ls -la', tool: 'bash' }],
  [10, 1750000103, 'tool_result', { id: 'call_00_bash', name: 'bash', output: bashOutput('方案说明.md\n预算表.xlsx\n'), turn: 1 }],
  [11, 1750000103, 'phase', { reasoning: '', text: '思考中' }],
  [12, 1750000103, 'request_header', { ...HEADER, system: SYSTEM }],
  [13, 1750000104, 'reasoning', { reasoning: '', text: '最新的是方案说明' }],
  [14, 1750000104, 'text', { reasoning: '', text: '最新的材料是方案说明，我来读一下。' }],
  [15, 1750000104, 'message', { reasoning: '最新的是方案说明', text: '最新的材料是方案说明，我来读一下。' }],
  [16, 1750000104, 'usage', { promptTokens: 14010, completionTokens: 96, totalTokens: 14106, cacheHitTokens: 11629, cacheMissTokens: 2381, source: 'executor', turn: 1 }],
  [17, 1750000105, 'tool_dispatch', { id: 'call_01_read', name: 'read_file', args: JSON.stringify({ path: '方案说明.md' }), readOnly: true, turn: 1 }],
  [18, 1750000106, 'tool_result', { id: 'call_01_read', name: 'read_file', output: JSON.stringify({ ok: true, data: { result: '# 方案说明\n本期范围为……' }, tool: 'read_file' }), turn: 1 }],
  [19, 1750000106, 'phase', { reasoning: '', text: '思考中' }],
  [20, 1750000106, 'request_header', HEADER],
  [21, 1750000107, 'reasoning', { reasoning: '', text: '整理答复' }],
  [22, 1750000107, 'text', { reasoning: '', text: '工作区里有方案说明和预算表，最新的是方案说明，要点如下……' }],
  [23, 1750000107, 'message', { reasoning: '整理答复', text: '工作区里有方案说明和预算表，最新的是方案说明，要点如下……' }],
  [24, 1750000107, 'usage', { promptTokens: 15320, completionTokens: 210, totalTokens: 15530, cacheHitTokens: 14010, cacheMissTokens: 1310, source: 'executor', turn: 1 }],
  [25, 1750000110, 'turn_done', { err: '' }],
  [26, 1750000200, 'user_message', { content: '预算表也总结一下' }],
  [26, 1750000200, 'turn_started', { trigger: 'user' }],
  [27, 1750000200, 'request_header', HEADER],
  [28, 1750000201, 'reasoning', { reasoning: '', text: '读预算表' }],
  [29, 1750000201, 'message', { reasoning: '读预算表', text: '' }],
  [30, 1750000201, 'usage', { promptTokens: 16500, completionTokens: 40, totalTokens: 16540, cacheHitTokens: 15320, source: 'executor', turn: 2 }],
  [31, 1750000202, 'tool_dispatch', { id: 'call_02_bash', name: 'bash', args: JSON.stringify({ command: 'python dump_xlsx.py 预算表.xlsx' }), turn: 2 }],
  [32, 1750000202, 'approval_auto', { decided: 'headless', source: 'gate', subject: 'python dump_xlsx.py', tool: 'bash' }],
  [33, 1750000203, 'tool_result', { id: 'call_02_bash', name: 'bash', output: bashOutput('| 科目 | 金额 |\n| --- | --- |\n| 土建 | 1200 |'), turn: 2 }],
  [34, 1750000203, 'request_header', HEADER],
  [35, 1750000204, 'text', { reasoning: '', text: '预算表汇总：土建 1200 万元……' }],
  [36, 1750000204, 'message', { reasoning: '', text: '预算表汇总：土建 1200 万元……' }],
  [37, 1750000204, 'usage', { promptTokens: 17800, completionTokens: 180, totalTokens: 17980, cacheHitTokens: 16500, source: 'executor', turn: 2 }],
  [38, 1750000208, 'turn_done', { err: '' }],
]

/** mock 会话的原始条目（升序）。 */
export const MOCK_LOG: readonly TrajectoryLogEntry[] = RAW.map(([seq, ts, kind, payload]) => {
  const entry: TrajectoryLogEntry = { seq, ts, kind, payload }
  return entry
})

/** 不计页宽的条目（与 Go trajectory.PageEvents 的口径一致；mock 不做增量合并/请求头去重）。 */
const NOT_PAGE_WORTHY = new Set(['reasoning', 'text', 'assistant_delta', 'phase', 'steer'])

/**
 * 按分页查询取 mock 页：三模式语义同 Go PageEvents——尾窗按非增量条目计
 * 页宽、BeforeIndex 取更旧一页、AfterIndex 取其后开头一页；页首之前的轮/步
 * 计数作绝对号基数。
 */
export function mockTrajectoryEvents(query: TrajectoryEventsQuery = {}): TrajectoryEventsPage {
  const log = MOCK_LOG
  const n = log.length
  const empty: TrajectoryEventsPage = {
    entries: [], hasMore: false, startIndex: -1, endIndex: -1, logEndIndex: n - 1,
    turnBase: 0, stepBase: 0, turnOpen: false,
  }
  const basesBefore = (lo: number): Pick<TrajectoryEventsPage, 'turnBase' | 'stepBase' | 'turnOpen'> => {
    let turnBase = 0
    let stepBase = 0
    let turnOpen = false
    for (let i = 0; i < lo; i += 1) {
      const kind = log[i]?.kind
      if (kind === 'turn_started') { turnBase += 1; stepBase = 0; turnOpen = true } else if (kind === 'turn_done') turnOpen = false
      else if (kind === 'request_header') stepBase += 1
    }
    return { turnBase, stepBase, turnOpen }
  }
  const pageOf = (lo: number, hi: number, hasMore: boolean): TrajectoryEventsPage =>
    (lo >= hi ? empty : { ...empty, entries: log.slice(lo, hi), hasMore, startIndex: lo, endIndex: hi - 1, ...basesBefore(lo) })
  const counts = (index: number): boolean => !NOT_PAGE_WORTHY.has(log[index]?.kind ?? '')
  const limit = Math.min(Math.max(query.limit ?? 800, 1), 12000)
  if ((query.afterIndex ?? 0) > 0) {
    const lo = Math.min(query.afterIndex ?? 0, n)
    let hi = lo
    let count = 0
    while (hi < n && count < limit) {
      if (counts(hi)) count += 1
      hi += 1
    }
    while (hi < n && !counts(hi)) hi += 1
    return { ...pageOf(lo, hi, false), hasMore: hi < n }
  }
  const hi = Math.min(query.beforeIndex ?? n, n)
  if (hi <= 0) return empty
  let lo = hi
  let count = 0
  while (lo > 0 && count < limit) {
    lo -= 1
    if (counts(lo)) count += 1
  }
  return pageOf(lo, hi, lo > 0)
}
