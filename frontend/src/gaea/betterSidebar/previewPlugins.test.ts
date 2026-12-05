import { describe, expect, it, vi, beforeEach } from 'vitest'
import { createSidebarContext } from './context'
import {
  createPreviewPluginRuntime,
  previewPluginFamilyOf,
  type PreviewPluginViewerDescriptor,
} from './previewPlugins'

const loader = vi.hoisted(() => ({
  loadModuleScript: vi.fn<(id: string, url: string) => Promise<void>>(),
  importRegistered: vi.fn<(id: string) => unknown>(),
}))

vi.mock('./moduleLoader', () => loader)

function service() {
  const viewers: PreviewPluginViewerDescriptor[] = []
  return {
    viewers,
    registerFileViewer(viewer: PreviewPluginViewerDescriptor) {
      viewers.push(viewer)
      return () => {
        const index = viewers.indexOf(viewer)
        if (index >= 0) viewers.splice(index, 1)
      }
    },
    getFileViewers: () => [...viewers],
    matchFileViewer(path: string) {
      const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
      return viewers.find((viewer) => viewer.exts.includes(ext))
    },
    subscribe: () => () => {},
  }
}

function registerFake(target: ReturnType<typeof createSidebarContext>, viewer: PreviewPluginViewerDescriptor): void {
  const betterSidebar = target.get('betterSidebar') as {
    registerFileViewer(value: PreviewPluginViewerDescriptor): () => void
  }
  betterSidebar.registerFileViewer(viewer)
}

describe('DSH preview plugin runtime', () => {
  beforeEach(() => {
    loader.loadModuleScript.mockReset()
    loader.importRegistered.mockReset()
  })

  it('maps Office and media extensions to their plugin family', () => {
    expect(previewPluginFamilyOf('reports/a.DOCX')).toBe('office')
    expect(previewPluginFamilyOf('reports/a.xlsx')).toBe('office')
    expect(previewPluginFamilyOf('audio/demo.flac')).toBe('audio')
    expect(previewPluginFamilyOf('video/demo.mp4')).toBe('video')
    expect(previewPluginFamilyOf('notes/a.md')).toBeUndefined()
  })

  it('loads a bundle once and exposes its registered descriptor', async () => {
    const ctx = createSidebarContext()
    const viewerService = service()
    ctx.provide('betterSidebar', viewerService)
    loader.loadModuleScript.mockResolvedValue()
    loader.importRegistered.mockReturnValue({
      apply(target: ReturnType<typeof createSidebarContext>) {
        registerFake(target, {
          id: 'dsh-audio-preview:audio',
          exts: ['mp3'],
          fetchStrategy: 'custom',
          component: () => null,
        })
      },
    })
    const runtime = createPreviewPluginRuntime(ctx)

    await runtime.ensure('audio')
    await runtime.ensure('audio')

    expect(loader.loadModuleScript).toHaveBeenCalledTimes(1)
    expect(loader.loadModuleScript).toHaveBeenCalledWith(
      '@huanlin/dsh-plugin-better-sidebar-plugin-audio',
      '/vendor/dsh-preview-plugins/audio.js',
    )
    expect(runtime.descriptorFor('demo.mp3')?.id).toBe('dsh-audio-preview:audio')
    expect(runtime.failureOf('audio')).toBeUndefined()
  })

  it('reports a bundle failure and allows a retry', async () => {
    const ctx = createSidebarContext({ betterSidebar: service() })
    loader.loadModuleScript
      .mockRejectedValueOnce(new Error('bundle missing'))
      .mockResolvedValueOnce(undefined)
    loader.importRegistered.mockReturnValue({
      apply(target: ReturnType<typeof createSidebarContext>) {
        registerFake(target, {
          id: 'video',
          exts: ['mp4'],
          fetchStrategy: 'none',
          component: () => null,
        })
      },
    })
    const runtime = createPreviewPluginRuntime(ctx)

    await expect(runtime.ensure('video')).rejects.toThrow('bundle missing')
    expect(runtime.failureOf('video')).toBe('bundle missing')

    await runtime.ensure('video')
    expect(runtime.failureOf('video')).toBeUndefined()
    expect(runtime.descriptorFor('demo.mp4')?.id).toBe('video')
    expect(loader.loadModuleScript).toHaveBeenCalledTimes(2)
  })
})
