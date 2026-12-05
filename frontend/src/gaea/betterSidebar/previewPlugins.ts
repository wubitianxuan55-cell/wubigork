import type { SidebarContext } from './context'
import { importRegistered, loadModuleScript } from './moduleLoader'

export type PreviewPluginFamily = 'office' | 'audio' | 'video'

export interface PreviewPluginViewerDescriptor {
  readonly id: string
  readonly title?: string | (() => string)
  readonly icon?: unknown
  readonly exts: readonly string[]
  readonly priority?: number
  readonly fetchStrategy: 'none' | 'fsRead' | 'mediaUrl' | 'custom' | 'binary-download'
  readonly load?: (path: string, scope: { sessionId: string; cwd?: string }, signal?: AbortSignal) => Promise<unknown>
  readonly component: (props: Record<string, unknown>) => unknown
}

export interface PreviewPluginService {
  getFileViewers(): readonly PreviewPluginViewerDescriptor[]
  matchFileViewer(path: string, head?: Uint8Array): PreviewPluginViewerDescriptor | undefined
  subscribe(listener: () => void): () => void
}

interface PreviewPluginModule {
  readonly inject?: readonly string[]
  apply(ctx: SidebarContext): void
}

interface PreviewPluginSpec {
  readonly family: PreviewPluginFamily
  readonly id: string
  readonly url: string
  readonly exts: ReadonlySet<string>
  readonly descriptorIds: ReadonlySet<string>
}

export const PREVIEW_PLUGIN_SPECS: readonly PreviewPluginSpec[] = [
  {
    family: 'office',
    id: '@huanlin/dsh-plugin-better-sidebar-plugin-office',
    url: '/vendor/dsh-preview-plugins/office.js',
    exts: new Set(['docx', 'xlsx', 'pptx']),
    descriptorIds: new Set(['docx', 'xlsx', 'pptx']),
  },
  {
    family: 'audio',
    id: '@huanlin/dsh-plugin-better-sidebar-plugin-audio',
    url: '/vendor/dsh-preview-plugins/audio.js',
    exts: new Set(['mp3', 'wav', 'flac', 'ogg', 'oga', 'm4a', 'aac', 'opus', 'wma']),
    descriptorIds: new Set(['dsh-audio-preview:audio']),
  },
  {
    family: 'video',
    id: 'dsh-video-preview',
    url: '/vendor/dsh-preview-plugins/video.js',
    exts: new Set([
      'mp4', 'webm', 'mov', 'qt', 'm4v', 'mkv', 'avi', 'wmv', 'flv',
      'ogv', 'ogg', 'mpeg', 'mpg', '3gp', '3g2', 'm2ts',
    ]),
    descriptorIds: new Set(['video']),
  },
]

export interface PreviewPluginRuntime {
  readonly enabled: boolean
  ensure(family: PreviewPluginFamily): Promise<void>
  ensureForPath(path: string): Promise<PreviewPluginFamily | undefined>
  descriptorFor(path: string): PreviewPluginViewerDescriptor | undefined
  failureOf(family: PreviewPluginFamily): string | undefined
  warm(): void
}

function extensionOf(path: string): string {
  const clean = path.replace(/\\/g, '/').split(/[?#]/)[0]
  const name = clean.slice(clean.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot <= 0 || dot === name.length - 1 ? '' : name.slice(dot + 1).toLowerCase()
}

export function previewPluginFamilyOf(path: string | null | undefined): PreviewPluginFamily | undefined {
  if (path === null || path === undefined || path === '') return undefined
  const ext = extensionOf(path)
  return PREVIEW_PLUGIN_SPECS.find((spec) => spec.exts.has(ext))?.family
}

const describe = (error: unknown): string => error instanceof Error ? error.message : String(error)

/**
 * 三个 client bundle 都通过 `ctx.betterSidebar.registerFileViewer` 注册 viewer。
 * 它们不是独立页签：音视频由官方编辑器直接命中，Office 由 FilePreview
 * 按 descriptor 独占渲染；失败时不再回落手写 viewer。
 */
export function createPreviewPluginRuntime(
  ctx: SidebarContext,
  enabled = true,
): PreviewPluginRuntime {
  const pending = new Map<PreviewPluginFamily, Promise<void>>()
  const failures = new Map<PreviewPluginFamily, string>()

  const service = (): PreviewPluginService | undefined => {
    const value = ctx.get('betterSidebar')
    return value !== null && typeof value === 'object'
      ? value as PreviewPluginService
      : undefined
  }

  const ensure = (family: PreviewPluginFamily): Promise<void> => {
    if (!enabled) return Promise.resolve()
    const existing = pending.get(family)
    if (existing !== undefined) return existing
    const spec = PREVIEW_PLUGIN_SPECS.find((entry) => entry.family === family)
    if (spec === undefined) return Promise.reject(new Error(`未知预览插件：${family}`))
    const task = loadModuleScript(spec.id, spec.url)
      .then(() => {
        const registry = service()
        if (registry === undefined) throw new Error('betterSidebar 服务尚未就绪')
        const plugin = importRegistered(spec.id) as PreviewPluginModule
        if (typeof plugin.apply !== 'function') {
          throw new Error(`${spec.id} 没有 apply 导出`)
        }
        plugin.apply(ctx)
        const viewer = registry.getFileViewers().find((entry) => spec.descriptorIds.has(entry.id))
        if (viewer === undefined) {
          throw new Error(`${spec.id} 已执行，但没有登记预期的文件 viewer`)
        }
        failures.delete(family)
      })
      .catch((error: unknown) => {
        failures.set(family, describe(error))
        pending.delete(family)
        throw error
      })
    pending.set(family, task)
    return task
  }

  const familyOfPath = (path: string): PreviewPluginFamily | undefined =>
    previewPluginFamilyOf(path)

  return {
    enabled,
    ensure,
    ensureForPath: async (path) => {
      const family = familyOfPath(path)
      if (family !== undefined) await ensure(family)
      return family
    },
    descriptorFor(path) {
      const family = familyOfPath(path)
      if (family === undefined) return undefined
      const spec = PREVIEW_PLUGIN_SPECS.find((entry) => entry.family === family)
      const viewer = service()?.matchFileViewer(path)
      if (spec === undefined || viewer === undefined || !spec.descriptorIds.has(viewer.id)) return undefined
      return viewer
    },
    failureOf: (family) => failures.get(family),
    warm() {
      if (!enabled) return
      const run = (): void => {
        void ensure('audio').catch(() => {})
        void ensure('video').catch(() => {})
        void ensure('office').catch(() => {})
      }
      const idle = (globalThis as typeof globalThis & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
      }).requestIdleCallback
      if (idle !== undefined) idle(run, { timeout: 1500 })
      else setTimeout(run, 0)
    },
  }
}
