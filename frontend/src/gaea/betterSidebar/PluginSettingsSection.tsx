// 官方 dsh-better-sidebar 的“侧边卡片”设置分区。
//
// 插件在 `settings.section(.icon)` 槽位里登记自己的完整偏好面板：常规参数、页签启停、
// 文件查看器、启动页卡片顺序与各页签的二级参数。这里只做 DSH 设置壳的宿主职责——
// 声明槽位、取登记、把 injected 业务面交给官方组件；不在 gaea 再维护一份参数表。
import {
  createElement,
  useCallback,
  useEffect,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react'
import { BorderRightOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { ensureSidebarHost, useSidebarHost, type SidebarHost } from './host'
import type { SlotRegistration } from './slots'
import './dswTokens.css'
import './plugin-settings-section.css'

const SETTINGS_SECTION_SLOT = 'settings.section'
const SETTINGS_ICON_SLOT = 'settings.section.icon'
const SECTION_ID = 'better-sidebar'

function useHostSlot(
  host: SidebarHost | undefined,
  name: string,
  key: string,
): SlotRegistration | undefined {
  const slots = host?.activation.slots
  const subscribe = useCallback(
    (listener: () => void) => (slots === undefined ? () => {} : slots.subscribe(listener)),
    [slots],
  )
  const getSnapshot = useCallback(
    () => (slots === undefined ? undefined : slots.find(name, key)),
    [key, name, slots],
  )
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function retry(): void {
  void ensureSidebarHost().catch(() => {
    // 错误已发布到宿主快照，由本组件的 alert 如实显示。
  })
}

function SettingsFallback({
  failure,
  loading,
}: {
  failure: string | undefined
  loading: boolean
}): ReactNode {
  if (failure !== undefined) {
    return (
      <div className="workspace-plugin-settings__state workspace-plugin-settings__state--error" role="alert">
        <strong>右侧面板设置没有载入</strong>
        <span>{failure}</span>
        <Button size="small" onClick={retry}>重试</Button>
      </div>
    )
  }
  return (
    <div className="workspace-plugin-settings__state" role="status" aria-live="polite">
      <span className="workspace-plugin-settings__mark" aria-hidden="true" />
      <span>{loading ? '正在载入官方侧边卡片参数…' : '正在准备右侧面板…'}</span>
    </div>
  )
}

/**
 * 设置导航图标。插件加载前用同一含义的本地图标占位；槽位一到就换成上游图标，
 * 这样导航不会因 1.8 MB 产物懒加载而闪空或出现两枚图标。
 */
export function RightPanelSettingsIcon({ size = 15 }: { size?: number }): ReactNode {
  const { host } = useSidebarHost()
  const slot = useHostSlot(host, SETTINGS_ICON_SLOT, SECTION_ID)
  if (typeof slot?.component !== 'function') {
    return <BorderRightOutlined style={{ fontSize: size }} aria-hidden="true" />
  }
  return createElement(slot.component as ComponentType<{ size: number }>, { size })
}

/** 完整 “侧边卡片” 分区：参数、页签启停与启动页布局都直接消费官方登记。 */
export function RightPanelSettingsSection(): ReactNode {
  const state = useSidebarHost()
  const slot = useHostSlot(state.host, SETTINGS_SECTION_SLOT, SECTION_ID)

  useEffect(() => {
    if (state.host === undefined) retry()
  }, [state.host])

  if (state.host === undefined) {
    return (
      <div className="workspace-plugin-settings" data-plugin-settings="better-sidebar">
        <SettingsFallback failure={state.failure} loading={state.loading} />
      </div>
    )
  }

  if (slot === undefined || typeof slot.component !== 'function') {
    return (
      <div className="workspace-plugin-settings" data-plugin-settings="better-sidebar">
        <div className="workspace-plugin-settings__state" role="status">
          <span>官方插件尚未登记侧边卡片设置。</span>
        </div>
      </div>
    )
  }

  let injected: Record<string, unknown> | undefined
  try {
    injected = slot.inject?.()
  } catch (error) {
    return (
      <div className="workspace-plugin-settings" data-plugin-settings="better-sidebar">
        <div className="workspace-plugin-settings__state workspace-plugin-settings__state--error" role="alert">
          <strong>右侧面板参数读取失败</strong>
          <span>{error instanceof Error ? error.message : String(error)}</span>
          <Button size="small" onClick={retry}>重试</Button>
        </div>
      </div>
    )
  }
  if (injected === undefined) {
    return (
      <div className="workspace-plugin-settings" data-plugin-settings="better-sidebar">
        <div className="workspace-plugin-settings__state workspace-plugin-settings__state--error" role="alert">
          <strong>右侧面板参数没有注入</strong>
          <span>官方插件登记了设置分区，但没有返回 store / service 业务面。</span>
          <Button size="small" onClick={retry}>重试</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="workspace-plugin-settings" data-plugin-settings="better-sidebar">
      <ErrorBoundary
        fallback={(
          <div className="workspace-plugin-settings__state workspace-plugin-settings__state--error" role="alert">
            <strong>右侧面板参数渲染失败</strong>
            <span>官方设置组件抛出了异常；其他设置分组不受影响。</span>
            <Button size="small" onClick={retry}>重试</Button>
          </div>
        )}
      >
        {createElement(
          slot.component as ComponentType<Record<string, unknown>>,
          injected,
        )}
      </ErrorBoundary>
    </div>
  )
}
