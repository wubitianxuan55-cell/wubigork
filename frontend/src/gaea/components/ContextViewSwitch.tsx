// A/B switch for the context tab.
// Default: the vendored dsh-context view (P0). ?ctx=legacy (or
// localStorage gaea.ctx.upstream=0) falls back to the hand-written view.
// Subagent popovers always keep the legacy view: they feed a custom timeline
// source (GaeaSubagentContextView) that the adapter does not cover yet.
import { useState, type ComponentProps } from 'react'
import { app } from '../lib/bridge'
import { useLiveReload } from '../hooks/useLiveReload'
import { ContextView } from './ContextView'
import { ContextViewMount } from '../contextui/mount/ContextViewMount'

export function upstreamContextEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const query = new URLSearchParams(window.location.search).get('ctx')?.toLowerCase()
    if (query === 'legacy') return false
    if (query === 'upstream') return true
    // 测试环境恒走旧视图：既有用例断言的是旧 DOM；上游视图的用例显式给 query。
    if (import.meta.env.MODE === 'test') return false
    // 正式壳没有 query 串：显式关回旧视图的开关走 localStorage。
    return window.localStorage.getItem('gaea.ctx.upstream') !== '0'
  } catch {
    return true
  }
}

export function ContextViewSwitch(props: ComponentProps<typeof ContextView>) {
  const [tick, setTick] = useState(0)
  // 与旧视图同一套节流刷新：回合中随事件刷新，turn_done 立即刷新。
  useLiveReload(props.running, () => setTick((n) => n + 1))
  if (props.fetchTimeline === undefined && upstreamContextEnabled()) {
    return <ContextViewMount sessionPath={props.sessionPath ?? ''} fetchTimeline={app.ContextView} reloadKey={tick} />
  }
  return <ContextView {...props} />
}
