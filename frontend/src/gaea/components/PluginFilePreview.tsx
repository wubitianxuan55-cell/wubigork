import {
  Component,
  createElement,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { AlertCircle, Loader2, RefreshCw } from '../icons'
import { useSidebarHost } from '../betterSidebar/host'
import {
  previewPluginFamilyOf,
  type PreviewPluginFamily,
  type PreviewPluginViewerDescriptor,
} from '../betterSidebar/previewPlugins'

const EMPTY_SUBSCRIBE = (): (() => void) => () => {}

class PluginViewErrorBoundary extends Component<
  { readonly fallback: ReactNode; readonly children: ReactNode },
  { readonly failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly descriptor: PreviewPluginViewerDescriptor; readonly mediaUrl?: string; readonly customData?: unknown }
  | { readonly status: 'error'; readonly message: string }

function fileMediaUrl(sessionId: string, path: string): string {
  const query = new URLSearchParams({ sessionId, path })
  return `/sidebar/file?${query.toString()}`
}

function PluginFailure({
  family,
  message,
  onRetry,
}: {
  family: PreviewPluginFamily
  message: string
  onRetry: () => void
}) {
  return (
    <div className="workspace-view-loading" role="alert">
      <AlertCircle size={20} className="text-amber-500/70" />
      <strong>{family === 'office' ? 'Office Preview 插件未能载入' : family === 'audio' ? '音频预览插件未能载入' : '视频预览插件未能载入'}</strong>
      <span className="max-w-[560px] text-center leading-relaxed">{message}</span>
      <span className="flex items-center gap-2">
        <button type="button" className="workspace-action-button" onClick={onRetry}>
          <RefreshCw size={11} /> 重试
        </button>
      </span>
    </div>
  )
}

/**
 * Runs one DSH preview-plugin viewer inside Gaea's right workbench.
 *
 * The bundle is loaded lazily by the host facade and registers a normal
 * FileViewerDescriptor through ctx.betterSidebar. We deliberately use that
 * descriptor instead of reimplementing the plugin UI, so the comparison sees
 * the same renderer and media behavior as DSH itself.
 */
export function PluginFilePreview({
  relPath,
  title,
  family,
  reloadSignal,
}: {
  relPath: string
  title: string
  family?: PreviewPluginFamily
  reloadSignal?: number
}) {
  const { host } = useSidebarHost()
  const actualFamily = family ?? previewPluginFamilyOf(relPath)
  const controller = host?.activation.sidebarRight
  const sessionId = useSyncExternalStore(
    controller?.mounted.subscribe ?? EMPTY_SUBSCRIBE,
    () => controller?.mounted.getSnapshot(),
    () => undefined,
  )
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    if (host === undefined || actualFamily === undefined) {
      setState({ status: 'error', message: host === undefined ? '右侧插件宿主尚未就绪' : '该文件没有可用的预览插件' })
      return
    }
    if (sessionId === undefined || sessionId === '') {
      setState({ status: 'loading' })
      return
    }
    const runtime = host.activation.previewPlugins
    if (!runtime.enabled) {
      setState({ status: 'error', message: 'Gaea 当前没有启用预览插件运行时' })
      return
    }
    const abort = new AbortController()
    let live = true
    setState({ status: 'loading' })
    void (async () => {
      try {
        await runtime.ensure(actualFamily)
        if (!live) return
        const descriptor = runtime.descriptorFor(relPath)
        if (descriptor === undefined) {
          throw new Error(runtime.failureOf(actualFamily) ?? `插件已加载，但没有文件 viewer 认领 ${relPath}`)
        }
        const scope = { sessionId }
        let mediaUrl: string | undefined
        let customData: unknown
        if (descriptor.fetchStrategy === 'mediaUrl') {
          mediaUrl = fileMediaUrl(sessionId, relPath)
        } else if (descriptor.fetchStrategy === 'custom') {
          if (descriptor.load === undefined) throw new Error(`viewer ${descriptor.id} 缺少 custom load()`)
          customData = await descriptor.load(relPath, scope, abort.signal)
        } else if (descriptor.fetchStrategy === 'fsRead') {
          throw new Error(`viewer ${descriptor.id} 需要文本载荷，不应进入右侧文件预览插件档`)
        }
        if (live) setState({ status: 'ready', descriptor, ...(mediaUrl === undefined ? {} : { mediaUrl }), ...(customData === undefined ? {} : { customData }) })
      } catch (error) {
        if (!live || abort.signal.aborted) return
        setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    })()
    return () => {
      live = false
      abort.abort()
    }
  }, [actualFamily, host, relPath, sessionId, attempt, reloadSignal])

  if (state.status === 'loading') {
    return (
      <div className="workspace-view-loading" role="status">
        <Loader2 size={18} className="animate-spin text-accent" />
        <span>{actualFamily === 'office' ? '正在载入 Office Preview 插件…' : actualFamily === 'audio' ? '正在载入音频波形插件…' : '正在载入视频预览插件…'}</span>
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <PluginFailure
        family={actualFamily ?? 'office'}
        message={state.message}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    )
  }

  const fallback = (
    <PluginFailure
      family={actualFamily ?? 'office'}
      message="插件组件运行时异常"
      onRetry={() => setAttempt((value) => value + 1)}
    />
  )
  const props: Record<string, unknown> = {
    ctx: host?.activation.ctx,
    scope: { sessionId },
    path: relPath,
    title,
    viewerId: state.descriptor.id,
    ...(state.mediaUrl === undefined ? {} : { mediaUrl: state.mediaUrl }),
    ...(state.customData === undefined ? {} : { customData: state.customData }),
    visible: true,
    toolbar: 'host',
  }
  return (
    <div className="workspace-plugin-file-preview" data-preview-plugin={actualFamily}>
      <PluginViewErrorBoundary fallback={fallback}>
        {createElement(
          state.descriptor.component as (viewerProps: Record<string, unknown>) => ReactNode,
          props,
        )}
      </PluginViewErrorBoundary>
    </div>
  )
}
