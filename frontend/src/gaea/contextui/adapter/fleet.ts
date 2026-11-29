// gaea family data → the three /fleet route values (member detail, family summary,
// batch). Sources: the agent network (membership, names, activity stamps), the family
// event stream (main ↔ subagent messages, delegations, reports), the run ledger
// (status, mode, model, final answer) and, when loaded, the subagent transcript
// (full delegation prompt). Everything gaea does not record is left out, not invented.
import type { AgentNetwork } from '../../lib/types'
import type { FamilyEventStreamView, FamilyEventView } from '../../lib/types/context'
import type { SubagentRunView, SubagentRunsView, SubagentTranscriptView } from '../../lib/types/subagent'
import type { FleetDelegation, FleetDetail, FleetMessage, FleetSummary, FleetSummaryMember } from '../vendor/src/shared/types'
import { msOf } from './snapshot'
import { membersOfNetwork, modeOfRun, phaseOf, type SessionMemberInput } from './sessionsFace'

const MAIN = 'main'

export interface FleetSource {
  network: AgentNetwork | null
  family: FamilyEventStreamView | null
  runs: SubagentRunsView | null
  transcripts: ReadonlyMap<string, SubagentTranscriptView>
}

interface MemberView {
  node?: SessionMemberInput
  run?: SubagentRunView
}

function membersOf(src: FleetSource): Map<string, MemberView> {
  const out = new Map<string, MemberView>()
  for (const run of src.runs?.runs ?? []) out.set(run.ref, { run })
  for (const node of membersOfNetwork(src.network, src.runs)) {
    out.set(node.id, { node, run: out.get(node.id)?.run })
  }
  return out
}

function msOfDate(iso: string | undefined): number | undefined {
  if (iso === undefined || iso === '') return undefined
  const value = Date.parse(iso)
  return Number.isFinite(value) ? value : undefined
}

function nameOf(view: MemberView | undefined, id: string): string {
  return view?.node?.name || view?.run?.task || id
}

function rootNameOf(src: FleetSource, rootId: string): string {
  return src.network?.root?.name || rootId
}

function runByRef(src: FleetSource, ref: string): SubagentRunView | undefined {
  return src.runs?.runs.find((run) => run.ref === ref)
}

/**
 * 运行结束的结案句。上游靠英文后缀识别结局（fleetDetail.ts settledVariantOf），
 * 界面再按结局取本地化短句，所以这里必须是那几句原文；gaea 分不出「空间不足」
 * 与「拒绝」，不编这两种结局。
 */
export function settledSentenceOf(status: string | undefined, mode: 'one-shot' | 'continuable', name: string): string {
  if (status === 'aborted') return `${name} was stopped before it finished.`
  if (status === 'failed' || status === 'error') return `${name} failed before it finished.`
  return mode === 'continuable'
    ? `${name} finished and will do no further work unless you send it more.`
    : `${name} finished. It cannot receive follow-up messages.`
}

function isTerminal(status: string | undefined): boolean {
  return status !== undefined && status !== 'running' && status !== 'queued'
}

function delegationOf(ref: string, view: MemberView | undefined, seq: number, time: number | undefined): FleetDelegation {
  return {
    seq,
    time: time ?? 0,
    to: ref,
    mode: modeOfRun(view?.run),
    ...(view?.run?.task ? { label: view.run.task } : {}),
  }
}

/** 该成员的委派行在家族事件流里的序号（子代理 transcript 首条 user = 委派任务）。 */
function dispatchSeqOf(events: FamilyEventView[], ref: string): number {
  const hit = events.find((e) => e.agent === ref && e.kind === 'dispatch')
  return hit?.seq ?? 0
}

function previewOf(text: string, full: string | undefined, wantFull: boolean): { text: string; clipped?: true } {
  if (wantFull && full !== undefined && full !== '') return { text: full }
  return { text, ...(full !== undefined && full.length > text.length ? { clipped: true as const } : {}) }
}

/** 主会话的详情：子代理的回报 + 主会话发出的委派。 */
function rootDetailValue(src: FleetSource, full: boolean, views: Map<string, MemberView>): FleetDetail {
  const events = src.family?.events ?? []
  const messages: FleetMessage[] = []
  for (const e of events) {
    if (e.kind !== 'report' || e.agent === MAIN || e.ref === undefined) continue
    const body = previewOf(e.text ?? '', runByRef(src, e.ref)?.answer, full)
    if (body.text === '') continue
    messages.push({
      seq: e.seq,
      time: msOf(e.ts) ?? 0,
      kind: 'relay',
      from: e.ref,
      fromName: nameOf(views.get(e.ref), e.ref),
      text: body.text,
      ...(body.clipped !== undefined ? { clipped: body.clipped } : {}),
    })
  }
  const delegations: FleetDelegation[] = []
  for (const run of src.runs?.runs ?? []) {
    if (run.parentRef !== undefined && run.parentRef !== '') continue
    if (run.kind === 'model_tool') continue
    delegations.push(delegationOf(run.ref, views.get(run.ref), dispatchSeqOf(events, run.ref), msOfDate(run.createdAt)))
  }
  return { messages, ...(delegations.length > 0 ? { delegations } : {}), messagesTotal: messages.length, truncated: false }
}

/** 子代理的详情：它收到的委派与追问、它自己再发出的委派、最近一次回复与结案。 */
function memberDetailValue(src: FleetSource, rootId: string, id: string, full: boolean, views: Map<string, MemberView>): FleetDetail {
  const view = views.get(id)
  const run = view?.run
  const events = (src.family?.events ?? []).filter((e) => e.agent === id)
  const mode = modeOfRun(run)
  const rootName = rootNameOf(src, rootId)
  const transcript = src.transcripts.get(id)
  const prompt = transcript?.messages.find((m) => m.role === 'user' && (m.content ?? '') !== '')?.content
  // 委派任务原文：优先 transcript 首条 user；其次是事件流里的委派行预览；都没有
  // 才退回运行台账的短标题（它是摘要，不是模型实际收到的任务）。
  const dispatch = events.find((e) => e.kind === 'dispatch')
  const initialPrompt = prompt ?? dispatch?.text ?? run?.task
  const messages: FleetMessage[] = []
  let first = true
  for (const e of events) {
    if (e.kind === 'dispatch' || (e.kind === 'message' && e.role === 'user')) {
      const body = previewOf(e.text ?? '', first ? prompt : undefined, full)
      first = false
      if (body.text === '') continue
      messages.push({
        seq: e.seq,
        time: msOf(e.ts) ?? 0,
        kind: e.kind === 'dispatch' ? 'relay' : 'mailbox',
        from: rootId,
        fromName: rootName,
        text: body.text,
        ...(body.clipped !== undefined ? { clipped: body.clipped } : {}),
      })
    }
  }
  // 运行台账在、事件流里没有委派行（事件流丢最旧 / transcript 未并入）时，任务仍可见。
  if (messages.length === 0 && run !== undefined) {
    const body = previewOf(run.task ?? '', prompt, full)
    if (body.text !== '') {
      messages.push({ seq: 0, time: msOfDate(run.createdAt) ?? 0, kind: 'relay', from: rootId, fromName: rootName, text: body.text })
    }
  }
  const delegations: FleetDelegation[] = []
  for (const child of src.runs?.runs ?? []) {
    if (child.parentRef !== id || child.kind === 'model_tool') continue
    delegations.push(delegationOf(child.ref, views.get(child.ref), dispatchSeqOf(src.family?.events ?? [], child.ref), msOfDate(child.createdAt)))
  }
  const status = view?.node?.status ?? run?.status
  if (run !== undefined && isTerminal(status)) {
    const sentence = settledSentenceOf(status, mode, nameOf(view, id))
    messages.push({
      seq: 0,
      time: msOfDate(run.updatedAt) ?? 0,
      kind: 'settled',
      text: sentence,
      summary: sentence,
      ...(full && run.answer ? { report: run.answer } : {}),
    })
  }
  const reply = run?.answer || run?.lastText
  return {
    descriptor: { mode, ...(run?.task ? { label: run.task } : {}), ...(run?.model ? { agentModel: run.model } : {}) },
    ...(initialPrompt !== undefined && initialPrompt !== '' ? { initialPrompt } : {}),
    ...(reply ? { lastReply: { time: msOfDate(run?.updatedAt) ?? 0, text: reply } } : {}),
    ...(delegations.length > 0 ? { delegations } : {}),
    messages,
    messagesTotal: messages.length,
    truncated: false,
  }
}

/** /fleet 单成员读取的值；id 不是这个家族的成员时返回 null。 */
export function fleetDetailValue(src: FleetSource, rootId: string, id: string, full = false): FleetDetail | null {
  const views = membersOf(src)
  if (id === rootId) return rootDetailValue(src, full, views)
  if (!views.has(id)) return null
  return memberDetailValue(src, rootId, id, full, views)
}

/** /fleet summary 的值：主会话详情 + 全体成员的台账摘要与计数。 */
export function fleetSummaryValue(src: FleetSource, rootId: string): FleetSummary {
  const views = membersOf(src)
  const rootDetail = rootDetailValue(src, false, views)
  const members: FleetSummaryMember[] = []
  const counts: Record<string, { readAt: number; messagesTotal: number; delegationsCount: number }> = {}
  for (const [id, view] of views) {
    const run = view.run
    const status = view.node?.status ?? run?.status
    members.push({
      id,
      createdAt: msOfDate(run?.createdAt) ?? msOf(view.node?.firstTs) ?? 0,
      mode: modeOfRun(run),
      ...(run?.task ? { label: run.task } : {}),
      name: nameOf(view, id),
      description: run?.task ?? '',
      phase: phaseOf(status),
    })
    const detail = memberDetailValue(src, rootId, id, false, views)
    counts[id] = {
      readAt: msOfDate(run?.updatedAt) ?? msOf(view.node?.lastTs) ?? 0,
      messagesTotal: detail.messagesTotal ?? detail.messages.length,
      delegationsCount: detail.delegations?.length ?? 0,
    }
  }
  return {
    rootId,
    rootCreatedAt: msOf(src.network?.root?.firstTs),
    detail: rootDetail,
    members,
    familySize: members.length + 1,
    counts,
  }
}

/** /fleet 批量读取的值。 */
export function fleetBatchValue(src: FleetSource, rootId: string, ids: readonly string[], full: boolean): { rows: Record<string, FleetDetail>; missing: string[]; total: number } {
  const rows: Record<string, FleetDetail> = {}
  const missing: string[] = []
  for (const id of ids) {
    if (id === '') continue
    const detail = fleetDetailValue(src, rootId, id, full)
    if (detail === null) missing.push(id)
    else rows[id] = detail
  }
  return { rows, missing, total: ids.length }
}
