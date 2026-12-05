// 官方 better-sidebar 的「开始」页。插件接管 sidebar.right.tab.guide 后，gaea
// 只是把宿主自己的面板入口并进同一份 guide catalog；卡片的密度、列数、顺序、
// 「更多」菜单和键盘焦点都由官方组件负责，不再维护两套视觉。
import {
  createElement,
  useMemo,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react'
import { Popover } from 'antd'
import type { SidebarPaneStoreLike } from './board'
import { sidebarSessionId } from './board'
import { useSidebarHost, type SidebarHost } from './host'
import { PanelRightClose, Settings } from '../icons'

const GUIDE_SLOT = 'sidebar.right.tab.guide'
const GAEA_GUIDE_KIND_PREFIX = 'gaea-guide-view:'

interface NativeGuideEntry {
  readonly key: string
  readonly providerId: string
  readonly entryId: string
  readonly kind: string
  readonly title: () => string
  readonly description?: () => string
  readonly icon?: ComponentType<{ size?: number }>
  readonly descriptorId?: string
}

interface NativeGuideCatalog {
  getSnapshot(): readonly NativeGuideEntry[]
  subscribe(listener: () => void): () => void
}

interface GuideSlot {
  readonly inject?: (...args: unknown[]) => Record<string, unknown>
  readonly component: unknown
}

/** Both workspace registries already expose this metadata subset. */
export interface GuideViewRegistration {
  readonly id: string
  readonly label: string
  readonly description?: string
  readonly icon?: ComponentType<{ size?: number | string }>
}

interface GuideInjected {
  readonly catalog: NativeGuideCatalog
  readonly store: unknown
  readonly service: unknown
  readonly shellMenu?: unknown
  readonly onBrowsePlugins?: () => void
  readonly onCreatePlugin?: () => void
}

interface GuideActions {
  openTab(kind: string, options?: { replaceTab?: boolean; params?: Record<string, unknown> }): void
  close(): void
}

function guideViewKind(viewId: string): string {
  return `${GAEA_GUIDE_KIND_PREFIX}${viewId}`
}

function viewIdOfGuideKind(kind: string): string | undefined {
  if (!kind.startsWith(GAEA_GUIDE_KIND_PREFIX)) return undefined
  const viewId = kind.slice(GAEA_GUIDE_KIND_PREFIX.length)
  return viewId === '' ? undefined : viewId
}

function customEntry(registration: GuideViewRegistration): NativeGuideEntry {
  return {
    key: `gaea-right-sidebar::${registration.id}`,
    providerId: 'gaea-right-sidebar',
    entryId: registration.id,
    kind: guideViewKind(registration.id),
    title: () => registration.label,
    ...(registration.description === undefined
      ? {}
      : { description: () => registration.description as string }),
    ...(registration.icon === undefined
      ? {}
      : { icon: registration.icon as ComponentType<{ size?: number }> }),
  }
}

/**
 * Keep gaea's registration order while borrowing the official entries for
 * the kinds the plugin itself owns (files / Git) so their glyphs, copy and
 * preferences stay authoritative.
 */
function mergeEntries(
  pluginEntries: readonly NativeGuideEntry[],
  registrations: readonly GuideViewRegistration[],
): NativeGuideEntry[] {
  const pluginByKind = new Map(pluginEntries.map((entry) => [entry.kind, entry]))
  const used = new Set<string>()
  const merged: NativeGuideEntry[] = []
  for (const registration of registrations) {
    const native = pluginByKind.get(registration.id)
    if (native !== undefined) {
      merged.push(native)
      used.add(native.key)
    } else {
      merged.push(customEntry(registration))
    }
  }
  for (const entry of pluginEntries) {
    if (!used.has(entry.key)) merged.push(entry)
  }
  return merged
}

function GuideSurface({
  host,
  paneStore,
  scope,
  registrations,
  manageContent,
  onClosePanel,
  fallback,
}: {
  host: SidebarHost
  paneStore: SidebarPaneStoreLike
  scope: string
  registrations: readonly GuideViewRegistration[]
  manageContent: ReactNode
  onClosePanel?: (() => void) | undefined
  fallback: ReactNode
}) {
  const slot = useSyncExternalStore(
    host.activation.slots.subscribe,
    () => host.activation.slots.find(GUIDE_SLOT) as GuideSlot | undefined,
    () => host.activation.slots.find(GUIDE_SLOT) as GuideSlot | undefined,
  )
  const sessionKey = useSyncExternalStore(
    paneStore.subscribe,
    () => paneStore.getState().sessionKey,
    () => paneStore.getState().sessionKey,
  )
  if (slot === undefined || sessionKey === null) return <>{fallback}</>
  if (typeof slot.component !== 'function') return <>{fallback}</>
  const sessionId = sidebarSessionId(scope, sessionKey)
  let injected: GuideInjected | undefined
  try {
    injected = slot.inject?.(sessionId) as GuideInjected | undefined
  } catch {
    injected = undefined
  }
  if (injected === undefined || injected.catalog === undefined
    || injected.store === undefined || injected.service === undefined) {
    return <>{fallback}</>
  }
  return (
    <GuideBody
      host={host}
      injected={injected}
      component={slot.component as ComponentType<Record<string, unknown>>}
      paneStore={paneStore}
      sessionId={sessionId}
      registrations={registrations}
      manageContent={manageContent}
      onClosePanel={onClosePanel}
    />
  )
}

function GuideBody({
  host,
  injected,
  component,
  paneStore,
  sessionId,
  registrations,
  manageContent,
  onClosePanel,
}: {
  host: SidebarHost
  injected: GuideInjected
  component: ComponentType<Record<string, unknown>>
  paneStore: SidebarPaneStoreLike
  sessionId: string
  registrations: readonly GuideViewRegistration[]
  manageContent: ReactNode
  onClosePanel?: (() => void) | undefined
}) {
  const catalog = injected.catalog
  const pluginEntries = useSyncExternalStore(
    catalog.subscribe,
    catalog.getSnapshot,
    catalog.getSnapshot,
  )
  const entries = useMemo(
    () => mergeEntries(pluginEntries, registrations),
    [pluginEntries, registrations],
  )
  const mergedCatalog = useMemo<NativeGuideCatalog>(() => ({
    getSnapshot: () => entries,
    subscribe: catalog.subscribe,
  }), [catalog, entries])

  const actions: GuideActions = {
    openTab(kind, options) {
      const viewId = viewIdOfGuideKind(kind)
      if (viewId !== undefined) {
        const registration = registrations.find((entry) => entry.id === viewId)
        if (registration === undefined) return
        paneStore.getState().openView(registration.id, registration.label)
        return
      }
      if (host.activation.sidebarRight.mounted.getSnapshot() !== sessionId) {
        host.activation.sidebarRight.setMounted(sessionId)
      }
      host.activation.sidebarRight.openTab(kind, {
        ...(options?.params === undefined ? {} : { params: options.params }),
      })
    },
    close() {
      // Opening a tab replaces this empty start page. There is no host guide
      // record to close, so this action is intentionally a no-op.
    },
  }
  const useTabInfo = () => ({ tab: { actions } })
  const guide = createElement(
    component,
    {
      ...injected,
      catalog: mergedCatalog,
      useTabInfo,
    },
  )

  return (
    <section
      data-workspace-pane
      data-workspace-guide
      className="workspace-shell workspace-shell--home workspace-shell--guide"
      aria-label="开始"
    >
      <header className="workspace-guide__head">
        <div className="workspace-guide__title">
          <span className="workspace-guide__mark" aria-hidden="true">›</span>
          <span>开始</span>
        </div>
        <div className="workspace-home__actions">
          <Popover content={manageContent} trigger="click" placement="bottomRight">
            <button
              type="button"
              data-testid="guide-manage"
              className="workspace-icon-button"
              aria-label="管理工作台面板"
              title="管理工作台面板"
            >
              <Settings size={14} aria-hidden />
            </button>
          </Popover>
          <button
            type="button"
            className="workspace-icon-button"
            aria-label="收起工作台"
            title="收起工作台"
            onClick={() => onClosePanel?.()}
          >
            <PanelRightClose size={14} aria-hidden />
          </button>
        </div>
      </header>
      <div className="workspace-guide__body">{guide}</div>
    </section>
  )
}

/**
 * Empty-state bridge: use the plugin's official start page when its guide
 * slot is live, and retain the legacy gaea launcher while the host is still
 * activating or unavailable.
 */
export function PluginGuide({
  paneStore,
  scope,
  registrations,
  manageContent,
  onClosePanel,
  fallback,
}: {
  paneStore: SidebarPaneStoreLike
  scope: string
  registrations: readonly GuideViewRegistration[]
  manageContent: ReactNode
  onClosePanel?: (() => void) | undefined
  fallback: ReactNode
}) {
  const { host } = useSidebarHost()
  if (host === undefined) return <>{fallback}</>
  return (
    <GuideSurface
      host={host}
      paneStore={paneStore}
      scope={scope}
      registrations={registrations}
      manageContent={manageContent}
      onClosePanel={onClosePanel}
      fallback={fallback}
    />
  )
}
