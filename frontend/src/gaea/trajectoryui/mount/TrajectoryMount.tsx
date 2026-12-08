// trajectoryui mount — 上游 dsh-client-ui-trajectory 视图的 gaea 挂载点。
// 板无关：数据源（fetchPage）与图片读取（fetchImageB64）由板 Switch 注入。
// 布局：host 按会话×语言各一份（useMemo）；live-reload tick 驱动 feed.tick
// （引擎订阅链自动推 React 重渲染）；取数失败在视图上方显示错误条而不是
// 空白。深色/语言沿用 contextui 的桥（dswTokens.css + useUpstreamTheme）。
import { useEffect, useMemo, useSyncExternalStore, type ReactElement } from 'react'
import { useUpstreamTheme } from '../../contextui/mount/upstreamTheme'
import '../../contextui/dswTokens.css'
import './trajectory-view-shim.css'
import { createTrajectoryHost } from '../adapter/host'
import type { TrajectoryPageFetcher, TrajectoryFeedState } from '../adapter/feed'
import { DshIconSprite } from '../shim/primitives'

export interface TrajectoryMountProps {
  sessionPath: string
  running: boolean
  /** live-reload tick（Switch 每次 wire 事件/轮询 +1）。 */
  reloadKey: number
  /** gaea UI 语言（zh|zh-TW|en）——上游字典只分 zh/en。 */
  locale: string
  dark: boolean
  /** 板桥：条目分页拉取。 */
  fetchPage: TrajectoryPageFetcher
  /** 板桥：图片路径读 base64（缺省=图片不可解析）。 */
  fetchImageB64?: (path: string) => Promise<string>
  /** 取数失败提示（板 i18n，{error} 已插值）。 */
  errorText: (error: string) => string
}

/** gaea 语言 → 上游 locale（与 contextui upstreamLocaleOf 同口径）。 */
function upstreamLocaleOf(locale: string): 'zh' | 'en' {
  return locale.startsWith('zh') ? 'zh' : 'en'
}

export function TrajectoryMount(props: TrajectoryMountProps): ReactElement {
  useUpstreamTheme(props.dark)
  const upstreamLocale = upstreamLocaleOf(props.locale)
  const host = useMemo(
    () => createTrajectoryHost({
      sessionPath: props.sessionPath,
      fetchPage: props.fetchPage,
      locale: upstreamLocale,
      fetchImageB64: props.fetchImageB64,
    }),
    // 取数器必须身份稳定（Switch 侧 useCallback，routeHub 教训同款）。
    [props.sessionPath, props.fetchPage, props.fetchImageB64, upstreamLocale],
  )
  // live-reload tick / running 边沿驱动刷新；取数失败记入 feed 态（下方错误条），
  // 下个 tick 自动重试。
  useEffect(() => {
    void host.refresh(props.running).catch(() => {})
  }, [host, props.reloadKey, props.running])
  useEffect(() => () => host.dispose(), [host])
  const feed = host.feed
  const subscribe = useMemo(() => feed.subscribe.bind(feed), [feed])
  const state = useSyncExternalStore(
    subscribe,
    (): TrajectoryFeedState => feed.state,
    (): TrajectoryFeedState => feed.state,
  )

  const Body = host.view.Component
  // 按会话×语言重挂载：上游视图把滚动锚点、「最近 50 节点」历史窗、搜索词存在
  // 组件实例里，DSH 每个会话一个全新实例。不加 key 换会话时旧实例续用，这些实例态
  // 原样带进新会话（2026-12-07：搜索词跨会话残留）。账本锚到最新一轮另由 feed 的
  // 首开 loading 态保证（见 adapter/feed.ts），不靠这里。
  const viewKey = `${host.sessionId}\u0000${upstreamLocale}`
  return (
    <div className="traj-up">
      <DshIconSprite />
      {state.error !== undefined && (
        <div className="traj-error" role="alert">
          {props.errorText(state.error)}
        </div>
      )}
      <div className="traj-view">
        <Body key={viewKey} {...host.view.props} />
      </div>
    </div>
  )
}
