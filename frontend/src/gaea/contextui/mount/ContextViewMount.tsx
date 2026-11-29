// ContextViewMount: renders the vendored dsh-context view for a gaea session.
// Host-agnostic on purpose: the caller supplies the timeline fetcher, so this
// module (and its typecheck project) never imports gaea runtime code.
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import type { ContextHeaders, ContextTimeline } from '../../lib/types/context'
import { makeContextView } from '../vendor/src/client/components/contextView'
import { makeHost, makeTranslate } from '../adapter/host'
import { makeProjections } from '../adapter/projections'
import '../vendorStyles'
import './context-view-shim.css'

export interface ContextViewMountProps {
  sessionPath: string
  fetchTimeline: (sessionPath: string) => Promise<ContextTimeline>
  /** Bump to refetch (the host wires its live-reload tick here). */
  reloadKey?: number
  /** gaea AgentNetwork snapshot feeding agentTeam / subagentCatalog. */
  family?: unknown
  /** request_header archive feeding the contextHeaders projection. */
  fetchHeaders?: (sessionPath: string) => Promise<ContextHeaders>
}

function normalize(tl: ContextTimeline): ContextTimeline {
  return {
    ...tl,
    requests: tl.requests ?? [],
    events: tl.events ?? [],
    nodes: tl.nodes ?? [],
    archive: tl.archive ?? [],
    files: tl.files ?? [],
    commands: tl.commands ?? [],
  }
}

export function ContextViewMount(props: ContextViewMountProps): ReactElement {
  const [timeline, setTimeline] = useState<ContextTimeline | null>(null)
  const [headers, setHeaders] = useState<ContextHeaders | null>(null)
  const fetchTimeline = props.fetchTimeline
  const sessionPath = props.sessionPath
  useEffect(() => {
    let live = true
    fetchTimeline(sessionPath)
      .then((tl: ContextTimeline) => {
        if (live) setTimeline(normalize(tl))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [fetchTimeline, sessionPath, props.reloadKey])

  const fetchHeaders = props.fetchHeaders
  useEffect(() => {
    if (fetchHeaders === undefined) return undefined
    let live = true
    fetchHeaders(sessionPath)
      .then((value: ContextHeaders) => {
        if (live) setHeaders(value)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [fetchHeaders, sessionPath, props.reloadKey])

  const host = useMemo(() => makeHost(makeTranslate()), [])
  const Body = useMemo(() => makeContextView(host.ctx, host.kit, host.settings, host.heads), [host])
  const projections = useMemo(() => makeProjections(timeline, props.family ?? null, headers), [timeline, props.family, headers])
  const useProjection = useCallback((key: string) => projections(key), [projections])
  return (
    <div className="ctx-up">
      <Body sessionId={sessionPath} useProjection={useProjection} />
    </div>
  )
}
