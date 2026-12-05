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
