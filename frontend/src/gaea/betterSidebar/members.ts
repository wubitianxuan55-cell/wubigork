// members.ts — gaea 子代理 run → 官方 sessions / subagents 数据面的纯映射。

import type { SidebarMemberInfo } from './host'

/** 与 gaea/文学两份 SubagentRunView 结构兼容的只读输入。 */
export interface SubagentRunLike {
  readonly ref: string
  readonly status: string
  readonly kind?: 'subagent' | 'model_tool'
  readonly task?: string
  readonly model?: string
  readonly lastText?: string
  readonly lastTool?: string
  readonly parentRef?: string
  readonly createdAt?: string
  readonly updatedAt?: string
}

function secondsOf(iso: string | undefined): number | undefined {
  if (iso === undefined || iso === '') return undefined
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : undefined
}

/** 一个 ref 只保留最后一条；输入重复时以最新列表项为准。 */
export function sidebarMembersOf(runs: readonly SubagentRunLike[]): SidebarMemberInfo[] {
  const byRef = new Map<string, SidebarMemberInfo>()
  for (const run of runs) {
    if (run.ref === '') continue
    const firstTs = secondsOf(run.createdAt)
    const lastTs = secondsOf(run.updatedAt)
    byRef.set(run.ref, {
      id: run.ref,
      name: run.task?.trim() || run.ref,
      status: run.status,
      ...(run.task ? { task: run.task } : {}),
      ...(run.model ? { model: run.model } : {}),
      mode: run.kind === 'model_tool' ? 'one-shot' : 'continuable',
      ...(run.parentRef ? { parentId: run.parentRef } : {}),
      ...(firstTs === undefined ? {} : { firstTs }),
      ...(lastTs === undefined ? {} : { lastTs }),
      ...(run.lastText ? { lastText: run.lastText } : {}),
      ...(run.lastTool ? { lastTool: run.lastTool } : {}),
    })
  }
  return [...byRef.values()]
}

/** 主会话实时行的输入：办公 / 文学聊天状态里的条目（只读结构面）。 */
export interface ChatItemLike {
  readonly kind: string
  readonly text?: string
  readonly name?: string
  readonly args?: string
  readonly status?: string
  readonly parentId?: string
  readonly subagentRef?: string
}

/**
 * 主会话自己的实时行（官方任务树拓扑根节点 live view 的数据源）：随子代理快照
 * 一起登记给宿主，`subagents.live` 把它折成根节点的卡片行。没有它时官方卡片只能
 * 显示写死的「思考中」套话。
 */
export interface SidebarRootLive {
  /** 最后一段主会话自己的 assistant 文本（≤ 400 字）。 */
  lastText?: string
  /** 最后一次主会话自己发起的工具名。 */
  lastTool?: string
  /** 那次工具的参数原文；宿主用来提活动词（「read_file: D:/图/图.dwg」）。超长的不带。 */
  lastToolArgs?: string
  /** 那次工具此刻还在跑；缺省 = 没有在跑的工具（状态条按「准备中」报）。 */
  toolRunning?: boolean
}

/** 与宿主数据面的文本上限一致（subagentTextLimit）。 */
const ROOT_TEXT_LIMIT = 400
/** 参数只用来提活动词，超过这个长度的整段不带（与宿主 subagentRootArgsLimit 一致）。 */
const ROOT_ARGS_LIMIT = 8 << 10

function cutRunes(value: string, limit: number): string {
  const chars = [...value.trim()]
  return chars.length <= limit ? chars.join('') : `${chars.slice(0, limit - 1).join('')}…`
}

/**
 * 从聊天状态里取主会话自己的最新活动。子代理内部回投的条目不算：带 parentId 的
 * 工具条目与带 subagentRef 的回复都属于某个子代理，不是主会话自己做的。
 */
export function sidebarRootLiveOf(items: readonly ChatItemLike[]): SidebarRootLive {
  let lastText: string | undefined
  let lastTool: string | undefined
  let lastToolArgs: string | undefined
  let toolRunning: boolean | undefined
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index]
    if (item === undefined) continue
    if (
      lastText === undefined && item.kind === 'assistant' && item.subagentRef === undefined
      && (item.text ?? '').trim() !== ''
    ) {
      lastText = cutRunes(item.text ?? '', ROOT_TEXT_LIMIT)
    }
    if (
      lastTool === undefined && item.kind === 'tool' && item.parentId === undefined
      && (item.name ?? '').trim() !== ''
    ) {
      lastTool = item.name?.trim()
      const args = item.args ?? ''
      lastToolArgs = args === '' || args.length > ROOT_ARGS_LIMIT ? undefined : args
      toolRunning = item.status === 'running'
    }
    if (lastText !== undefined && lastTool !== undefined) break
  }
  return {
    ...(lastText === undefined ? {} : { lastText }),
    ...(lastTool === undefined ? {} : { lastTool }),
    ...(lastToolArgs === undefined ? {} : { lastToolArgs }),
    ...(toolRunning ? { toolRunning: true } : {}),
  }
}
