// Context tab: the vendored dsh-context view over one gaea session. Host-agnostic:
// the caller supplies a ContextSource (stable fetchers) and the agent-network
// snapshot; the sessions face, route hub, settings, locale and heads are wired by
// useContextSession. The seat projection carries the full head (legacy mode), so
// everything the head can hold arrives through useProjection and refreshes whenever
// gaea pushes a new timeline.
import { useMemo, type ReactElement } from 'react'
import type { AgentNetwork } from '../../lib/types'
import { makeContextView } from '../vendor/src/client/components/contextView'
import type { ContextSource } from '../adapter/routeHub'
import { useContextSession } from './useContextSession'
import { useUpstreamTheme } from './upstreamTheme'
import '../vendorStyles'
import './context-view-shim.css'

export interface ContextViewMountProps {
  sessionPath: string
  source: ContextSource
  /** Upstream presentation seat. `sidebar` removes the page-only overview
   *  carousel and enables the right-column agent graph. */
  host?: 'sidebar'
  /** Bump to refetch (the host wires its live-reload tick here). */
  reloadKey?: number
  /** gaea AgentNetwork snapshot (membership, running state, stamps). */
  network?: AgentNetwork | null
  /** gaea app language; the upstream dictionary follows it. */
  locale?: string
  /** gaea is in dark mode (mirrors upstream's dark scope onto the document). */
  dark?: boolean
}

export function ContextViewMount(props: ContextViewMountProps): ReactElement {
  useUpstreamTheme(props.dark)
  const session = useContextSession({
    sessionPath: props.sessionPath,
    source: props.source,
    reloadKey: props.reloadKey ?? 0,
    network: props.network ?? null,
    locale: props.locale ?? 'zh',
  })
  const host = session.host
  const Body = useMemo(() => makeContextView(host.ctx, host.kit, host.settings, host.heads), [host])
  return (
    <div className="ctx-up">
      <Body
        sessionId={props.sessionPath}
        useProjection={session.useProjection}
        {...(props.host === undefined ? {} : { host: props.host })}
      />
    </div>
  )
}
