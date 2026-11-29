// A/B switch: ?ctx=upstream renders the vendored dsh-context view (P0) instead
// of the hand-written one. Subagent popovers keep the legacy view for now because
// they use a custom data source (GaeaSubagentContextView).
import type { ComponentProps } from 'react'
import { ContextView } from './ContextView'
import { ContextViewMount } from '../contextui/mount/ContextViewMount'

export function upstreamContextEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (new URLSearchParams(window.location.search).get('ctx')?.toLowerCase() === 'upstream') return true
    // Wails 启动的正式壳没有 query 串；开发时也可在 devtools 里
    // localStorage.setItem('gaea.ctx.upstream', '1') 后刷新切换。
    return window.localStorage.getItem('gaea.ctx.upstream') === '1'
  } catch {
    return false
  }
}

export function ContextViewSwitch(props: ComponentProps<typeof ContextView>) {
  if (props.fetchTimeline === undefined && upstreamContextEnabled()) {
    return <ContextViewMount sessionPath={props.sessionPath ?? ''} />
  }
  return <ContextView {...props} />
}
