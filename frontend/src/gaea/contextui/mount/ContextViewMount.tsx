// ContextViewMount: the gaea entry that renders the vendored dsh-context view
// against a gaea session. Mount it in place of the hand-written ContextView
// behind a switch while the A/B comparison runs.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { app } from '../../lib/bridge'
import { useLiveReload } from '../../hooks/useLiveReload'
import type { ContextTimeline } from '../../lib/types/context'
import { makeContextView } from '../vendor/src/client/components/contextView'
import { makeHost, makeTranslate } from '../adapter/host'
import { makeProjections } from '../adapter/projections'
import '../vendor/src/client/styles/tailwind.css'
import '../vendor/src/client/styles/base.css'
import '../vendor/src/client/styles/stats.css'
import '../vendor/src/client/styles/timelineChart.css'
import '../vendor/src/client/styles/timelineMilestone.css'
import '../vendor/src/client/styles/stackedBar.css'
import '../vendor/src/client/styles/browser.css'
import '../vendor/src/client/styles/events.css'
import '../vendor/src/client/styles/fileCard.css'
import '../vendor/src/client/styles/requestDetail.css'
import '../vendor/src/client/styles/detailSections.css'
import '../vendor/src/client/styles/commandPanel.css'
import '../vendor/src/client/styles/agentGraph.css'
import '../vendor/src/client/styles/jump.css'
import './context-view-shim.css'

function useGaeaTimeline(sessionPath: string): ContextTimeline | null {
  const [timeline, setTimeline] = useState<ContextTimeline | null>(null)
  const seq = useRef(0)
  const load = useCallback(() => {
    const mine = ++seq.current
    app
      .ContextView(sessionPath)
      .then((tl: ContextTimeline) => {
        if (mine !== seq.current) return
        setTimeline({ ...tl, requests: tl.requests ?? [], events: tl.events ?? [], nodes: tl.nodes ?? [], archive: tl.archive ?? [], files: tl.files ?? [], commands: tl.commands ?? [] })
      })
      .catch(() => {})
  }, [sessionPath])
  useEffect(() => {
    load()
  }, [load])
  useLiveReload(true, load)
  return timeline
}

export function ContextViewMount(props: { sessionPath: string }): ReactElement {
  const timeline = useGaeaTimeline(props.sessionPath)
  const host = useMemo(() => makeHost(makeTranslate()), [])
  const Body = useMemo(() => makeContextView(host.ctx, host.kit, host.settings, host.heads), [host])
  const projections = useMemo(() => makeProjections(timeline, null), [timeline])
  const useProjection = useCallback((key: string) => projections(key), [projections])
  return (
    <div className="ctx-up">
      <Body sessionId={props.sessionPath} useProjection={useProjection} />
    </div>
  )
}
