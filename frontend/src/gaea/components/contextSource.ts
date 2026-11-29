// Office board → ContextSource for the vendored dsh-context views. One object with
// stable identities — the bridge Proxy builds a new wrapper on every property read,
// so bindings are called inside the arrows and never captured. Rebuilt only when the
// workspace changes; per-callback inputs live in a ref so callers may pass inline
// functions without remounting the view.
import { useMemo, useRef } from 'react'
import type { ContextTimeline } from '../lib/types/context'
import { app } from '../lib/bridge'
import { reloadAgentNetwork } from '../lib/agentNetworkStore'
import { useStore } from '../lib/store/controller'
import { useAppStore } from '../../stores/appStore'
import { usePaneTabsStore } from '../lib/paneTabs'
import type { ContextSource } from '../contextui/adapter/routeHub'

export interface OfficeContextSourceOptions {
  sessionPath: string
  /** 子代理 id → 打开它的上下文（App 的居中弹层）。 */
  onViewSubagentContext?: (ref: string) => void
  /** 弹层里看某个子代理：时间线取数换成它的；请求头没有子代理绑定，给空档案。 */
  fetchTimelineOverride?: () => Promise<ContextTimeline>
}

export function useOfficeContextSource(options: OfficeContextSourceOptions): ContextSource {
  const cwd = useStore((s) => s.meta?.cwd)
  const latest = useRef(options)
  latest.current = options
  return useMemo<ContextSource>(() => ({
    board: 'office',
    ...(cwd ? { workspace: cwd } : {}),
    fetchTimeline: (path) => {
      const override = latest.current.fetchTimelineOverride
      return override !== undefined ? override() : app.ContextView(path)
    },
    fetchSubagentTimeline: (path, ref) => app.GaeaSubagentContextView(path, ref),
    fetchHeaders: (path) => (latest.current.fetchTimelineOverride !== undefined ? Promise.resolve({ headers: [] }) : app.ContextHeaders(path)),
    fetchConversationPage: (path, ref, throughSeq) => app.ContextConversationPage(throughSeq, ref, path),
    fetchCommands: (path, beforeSeq, limit) => app.ContextCommands(beforeSeq, limit, path),
    fetchRunning: () => app.GaeaRunning(),
    fetchFamily: (path) => app.FamilyEvents(path),
    fetchRuns: (path) => app.SubagentRuns(path),
    fetchTranscript: (path, ref) => app.SubagentTranscript(path, ref),
    fetchInsights: (range, includeArchived) => app.ContextInsights(range, includeArchived),
    fetchSkills: () => app.ListSkills(),
    refreshNetwork: () => reloadAgentNetwork(),
    openPath: (path) => {
      void app.OpenWorkspacePath(path).catch(() => {})
    },
    openSession: (id) => {
      const current = latest.current
      if (id !== current.sessionPath) current.onViewSubagentContext?.(id)
    },
    // 编队视图里点「打开成员」：右栏开这个子代理的对话页签（每 ref 单实例）。
    openSubagentAside: (ref) => {
      usePaneTabsStore.getState().openSubagentPane(ref, ref)
    },
    // 上游「插件设置」入口 → 设置中心「办公 · 工作台」的上下文页偏好卡。
    openSettings: () => {
      useAppStore.getState().openSettings('office', 'workbench')
    },
  }), [cwd])
}
