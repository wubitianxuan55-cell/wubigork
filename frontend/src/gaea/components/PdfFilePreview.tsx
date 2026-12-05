import {
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import { AlertCircle, Loader2, RefreshCw } from '../icons'
import { useSidebarHost } from '../betterSidebar/host'

const EMPTY_SUBSCRIBE = (): (() => void) => () => {}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly url: string }
  | { readonly status: 'error'; readonly message: string }

function fileUrl(sessionId: string, path: string): string {
  const query = new URLSearchParams({ sessionId, path })
  return `/sidebar/file?${query.toString()}`
}

/**
 * DSH's PDF viewer is the browser-native PDF browsing context. Loading the
 * bytes first and wrapping them in an explicit application/pdf Blob avoids
 * downloading when an old host mistakenly answers as octet-stream, while
 * preserving the PDF's own fonts, vector graphics, pagination and zoom.
 */
export function PdfFilePreview({
  relPath,
  title,
  reloadSignal,
  onUseNative,
}: {
  relPath: string
  title: string
  reloadSignal?: number
  onUseNative?: () => void
}) {
  const { host } = useSidebarHost()
  const controller = host?.activation.sidebarRight
  const sessionId = useSyncExternalStore(
    controller?.mounted.subscribe ?? EMPTY_SUBSCRIBE,
    () => controller?.mounted.getSnapshot(),
    () => undefined,
  )
  const [attempt, setAttempt] = useState(0)
  const [blocked, setBlocked] = useState(false)
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    if (sessionId === undefined || sessionId === '') {
      setState({ status: 'loading' })
      return
    }
    const abort = new AbortController()
    let objectUrl: string | undefined
    let live = true
    setState({ status: 'loading' })
    void (async () => {
      try {
        const response = await fetch(fileUrl(sessionId, relPath), { signal: abort.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const bytes = await response.arrayBuffer()
        if (!live) return
        objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
        setState({ status: 'ready', url: objectUrl })
      } catch (error) {
        if (!live || abort.signal.aborted) return
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : String(error),
        })
      }
    })()
    return () => {
      live = false
      abort.abort()
      if (objectUrl !== undefined) URL.revokeObjectURL(objectUrl)
    }
  }, [attempt, relPath, reloadSignal, sessionId])

  useEffect(() => {
    const block = (): void => setBlocked(true)
    const unblock = (): void => setBlocked(false)
    const beginResize = (event: PointerEvent): void => {
      const target = event.target
      if (target instanceof Element && target.closest('[role="separator"], .workspace-split__divider') !== null) {
        block()
      }
    }
    document.addEventListener('dragstart', block, true)
    document.addEventListener('dragend', unblock, true)
    document.addEventListener('drop', unblock, true)
    window.addEventListener('pointerdown', beginResize, true)
    window.addEventListener('pointerup', unblock, true)
    window.addEventListener('pointercancel', unblock, true)
    window.addEventListener('blur', unblock)
    return () => {
      document.removeEventListener('dragstart', block, true)
      document.removeEventListener('dragend', unblock, true)
      document.removeEventListener('drop', unblock, true)
      window.removeEventListener('pointerdown', beginResize, true)
      window.removeEventListener('pointerup', unblock, true)
      window.removeEventListener('pointercancel', unblock, true)
      window.removeEventListener('blur', unblock)
    }
  }, [])

  return (
    <div className="workspace-plugin-file-preview workspace-pdf-preview" data-preview-pdf="">
      {state.status === 'loading' ? (
        <div className="workspace-view-loading" role="status">
          <Loader2 size={18} className="animate-spin text-accent" />
          <span>正在载入 PDF…</span>
        </div>
      ) : null}
      {state.status === 'error' ? (
        <div className="workspace-view-loading" role="alert">
          <AlertCircle size={20} className="text-amber-500/70" />
          <strong>PDF 预览未能载入</strong>
          <span className="max-w-[560px] text-center leading-relaxed">{state.message}</span>
          <span className="flex items-center gap-2">
            <button type="button" className="workspace-action-button" onClick={() => setAttempt((value) => value + 1)}>
              <RefreshCw size={11} /> 重试
            </button>
            {onUseNative === undefined ? null : (
              <button type="button" className="workspace-action-button" onClick={onUseNative}>
                切回 Gaea 页面预览
              </button>
            )}
          </span>
        </div>
      ) : null}
      {state.status === 'ready' ? (
        <>
          <iframe
            className="workspace-pdf-frame"
            src={state.url}
            title={title}
            style={blocked ? { pointerEvents: 'none' } : undefined}
          />
          {blocked ? <div className="workspace-pdf-drag-shield" aria-hidden="true" /> : null}
        </>
      ) : null}
    </div>
  )
}
