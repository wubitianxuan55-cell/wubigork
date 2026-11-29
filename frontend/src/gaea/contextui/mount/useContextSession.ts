// One mounted session = everything the vendored views need for it: the latest
// timeline / headers, the long-lived sessions face, the route-hub registration and
// the host (ctx + kit + settings + heads). Shared by the context tab and the fleet
// tab so both look at the same data and refresh together.
//
// Refresh model (matches how the vendored tree expects to be told):
//  - gaea pushes new data in (timeline on reloadKey, network on poll);
//  - the face compares a content key and only then swaps its snapshot and notifies;
//  - changed members get `invalidate('heads')`, the family gets `invalidate('fleet')`.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { AgentNetwork } from '../../lib/types'
import type { ContextHeaders, ContextTimeline } from '../../lib/types/context'
import type { SubagentRunsView } from '../../lib/types/subagent'
import { makeContextPrefsScope } from '../../lib/contextPrefs'
import { watchHistoryFaces } from '../vendor/src/client/historyPage'
import { invalidate } from '../vendor/src/client/invalidation'
import { makeSessionPage } from '../adapter/contentPage'
import { makeHost, type ContextHost } from '../adapter/host'
import { installRouteHub, registerSession, type ContextSource, type SessionEntry } from '../adapter/routeHub'
import {
  toContextBreakdown,
  toContextPressure,
  toUpstreamHead,
  toUpstreamHeaders,
  tokenUsageOf,
} from '../adapter/snapshot'
import { createSessionsFace, membersOfNetwork, type GaeaSessionsFace, type SessionMemberInput } from '../adapter/sessionsFace'

export interface MembersState {
  network: AgentNetwork
  runs: SubagentRunsView | null
  timelines: ReadonlyMap<string, ContextTimeline>
}

export interface ContextSession {
  host: ContextHost
  useProjection: (key: string) => unknown
  timeline: ContextTimeline | null
  network: AgentNetwork | null
}

/** 智能体网络的内容签名：只看会变的字段，轮询回来的同内容快照不触发重取。 */
function networkKeyOf(net: AgentNetwork | null): string {
  if (net === null) return ''
  const parts: string[] = []
  const walk = (node: AgentNetwork['root']): void => {
    parts.push(`${node.id}|${node.kind}|${node.status}|${node.firstTs ?? 0}|${node.lastTs ?? 0}|${node.toolCalls}|${node.errors}`)
    for (const child of node.children ?? []) walk(child)
  }
  walk(net.root)
  return parts.join('\n')
}

/** 主回合之外还有子代理在跑（驱动「忙碌」判定：后台子代理跑完也要刷新）。 */
export function hasRunningAgent(net: AgentNetwork | null | undefined): boolean {
  if (net === null || net === undefined) return false
  const walk = (node: AgentNetwork['root']): boolean =>
    node.status === 'running' || node.status === 'queued' || (node.children ?? []).some(walk)
  return walk(net.root)
}

export function useContextSession(options: {
  sessionPath: string
  source: ContextSource
  reloadKey: number
  network: AgentNetwork | null
  locale: string
}): ContextSession {
  const { sessionPath, source, reloadKey, network, locale } = options

  const [timeline, setTimeline] = useState<ContextTimeline | null>(null)
  const [headers, setHeaders] = useState<ContextHeaders | null>(null)
  const [running, setRunning] = useState(false)
  const [members, setMembers] = useState<MembersState | null>(null)

  // ── gaea 数据：时间线 / 请求头 / 运行态（随 reloadKey 重取；失败保留上一份）──
  useEffect(() => {
    let live = true
    source.fetchTimeline(sessionPath).then((tl) => {
      if (live && tl !== undefined && tl !== null) setTimeline(tl)
    }).catch(() => {})
    return () => {
      live = false
    }
  }, [source, sessionPath, reloadKey])
  useEffect(() => {
    let live = true
    source.fetchHeaders(sessionPath).then((value) => {
      if (live && value !== undefined && value !== null) setHeaders(value)
    }).catch(() => {})
    return () => {
      live = false
    }
  }, [source, sessionPath, reloadKey])
  useEffect(() => {
    if (source.fetchRunning === undefined) return
    let live = true
    source.fetchRunning().then((value) => {
      if (live) setRunning(value === true)
    }).catch(() => {})
    return () => {
      live = false
    }
  }, [source, reloadKey])

  // ── 常驻会话面 + 路由中枢注册（父级 layout effect：先于子级的数据副作用）──
  // 会话面伴随挂载点整个生命周期：换会话时 update() 会按新的根会话整体重建快照
  // （内容签名里含根会话 id），不会残留上一个会话的成员行，不需要重建。
  const [face] = useState(createSessionsFace)
  const holder = useRef<{ entry: SessionEntry; uninstall: () => void } | null>(null)
  useLayoutEffect(() => {
    const entry = registerSession(source, sessionPath)
    const uninstall = installRouteHub()
    holder.current = { entry, uninstall }
    return () => {
      uninstall()
      entry.dispose()
      holder.current = null
    }
  }, [source, sessionPath])

  // ── 子代理：网络变了才重取运行台账与各成员时间线 ──
  const netKey = networkKeyOf(network)
  const lastNetKey = useRef<string | null>(null)
  useEffect(() => {
    const entry = holder.current?.entry
    if (entry === undefined || network === null || netKey === lastNetKey.current) return
    lastNetKey.current = netKey
    let live = true
    ;(source.fetchRuns ? source.fetchRuns(sessionPath).catch(() => null) : Promise.resolve(null)).then((runs) => {
      const list = membersOfNetwork(network, runs)
      return Promise.all([runs, list, Promise.all(list.map((m) => source.fetchSubagentTimeline(sessionPath, m.id).catch(() => null)))])
    }).then(([runs, list, timelines]) => {
      if (!live) return
      const map = new Map<string, ContextTimeline>()
      list.forEach((m, i) => {
        const tl = timelines[i]
        if (tl !== null && tl !== undefined) map.set(m.id, tl)
      })
      entry.setData({ network, memberTimelines: map })
      setMembers({ network, runs: runs as SubagentRunsView | null, timelines: map })
    })
    return () => {
      live = false
    }
  }, [source, sessionPath, network, netKey, reloadKey])

  // ── 推给会话面：内容没变就不通知；变了给上游发失效 ──
  const firstPush = useRef(true)
  useEffect(() => {
    const entry = holder.current?.entry
    if (entry === undefined) return
    const data = entry.data()
    const list = membersOfNetwork(members?.network ?? network, members?.runs ?? null)
    const byId = members?.timelines ?? data.memberTimelines
    const inputs: SessionMemberInput[] = list.map((m) => ({ ...m, timeline: byId.get(m.id) ?? null }))
    const rootTs = network?.root?.lastTs
    const rootRunning = running || (network !== null && network.root?.status === 'running')
    const result = face.update({
      rootId: sessionPath,
      title: network?.root?.name || 'main',
      cwd: source.workspace,
      running: rootRunning,
      ...(rootTs !== undefined ? { rootTs } : {}),
      rootTimeline: timeline,
      members: inputs,
    })
    if (result.changed && !firstPush.current) {
      invalidate('fleet', { sessionId: sessionPath })
      for (const id of result.changedMembers) invalidate('heads', { sessionId: id })
    }
    if (result.changed) firstPush.current = false
  }, [face, sessionPath, source.workspace, timeline, members, network, running])

  // 上游主动要求刷新子代理时：让网络轮询器立刻拉一次（挂载方经 source 触发）。
  useEffect(() => {
    face.setRefresher((rootId) => source.refreshNetwork?.(rootId))
    return () => face.setRefresher(null)
  }, [face, source])

  // ── 宿主：设置 / 语言 / 服务面；语言变了整体重建 ──
  const settingsScope = useMemo(() => makeContextPrefsScope(), [])
  const host = useMemo(() => makeHost({
    locale,
    settingsScope,
    services: {
      sessions: face as GaeaSessionsFace,
      remoteSession: makeSessionPage((throughSeq, ref) => source.fetchConversationPage(sessionPath, ref, throughSeq)),
      ...(source.openPath !== undefined ? { openPath: source.openPath } : {}),
      ...(source.openSession !== undefined ? { openSession: source.openSession } : {}),
      ...(source.openSubagentAside !== undefined ? { openSubagentAside: source.openSubagentAside } : {}),
      ...(source.openSettings !== undefined ? { openSettings: source.openSettings } : {}),
    },
  }), [face, locale, sessionPath, settingsScope, source])
  useEffect(() => () => host.dispose(), [host])
  // 步详情正文通道：上游入口函数，挂载时接上宿主的 remote.session 面。
  useEffect(() => {
    watchHistoryFaces(host.ctx)
  }, [host])

  const head = useMemo(() => toUpstreamHead(timeline, headers), [timeline, headers])
  const seatHeaders = useMemo(() => toUpstreamHeaders(headers), [headers])
  const useProjection = useCallback((key: string): unknown => {
    switch (key) {
      case 'contextTimeline':
        return head
      case 'contextHeaders':
        return seatHeaders
      case 'contextPressure':
        return toContextPressure(timeline)
      case 'contextBreakdown':
        return toContextBreakdown(timeline)
      case 'tokenUsage':
        return timeline === null ? null : tokenUsageOf(timeline)
      // agentTeam / subagentCatalog 由 sessions 面的行投影承载（两处同一份）。
      default:
        return (face.list.getSnapshot() as { byId?: Record<string, { projectionValues?: Record<string, unknown> }> } | null)
          ?.byId?.[sessionPath]?.projectionValues?.[key] ?? null
    }
  }, [face, head, seatHeaders, sessionPath, timeline])

  return { host, useProjection, timeline, network }
}
