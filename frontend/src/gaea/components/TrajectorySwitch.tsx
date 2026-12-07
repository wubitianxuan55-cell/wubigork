// Office trajectory tab: the vendored dsh-client-ui-trajectory view, wired to
// gaea data (2026-12-07 替换自研 TrajectoryView). Owns the gaea plumbing:
// the live-reload tick and the office bridge bindings (entry paging +
// ReadFileB64 image loading). The mount itself is board-agnostic.
import { useCallback, useState, type ReactElement } from 'react'
import { app } from '../lib/bridge'
import { useI18n } from '../lib/i18n'
import type { TrajectoryEventsQuery } from '../lib/types/trajectory'
import { useAppStore } from '../../stores/appStore'
import { useLiveReload } from '../hooks/useLiveReload'
import { TrajectoryMount } from '../trajectoryui/mount/TrajectoryMount'

export interface TrajectorySwitchProps {
  running: boolean
  sessionPath?: string
}

export function TrajectorySwitch(props: TrajectorySwitchProps): ReactElement {
  const { locale, t } = useI18n()
  const dark = useAppStore((state) => state.darkMode)
  const [tick, setTick] = useState(0)
  useLiveReload(props.running, () => setTick((n) => n + 1))
  // 取数器身份必须稳定（useCallback；桥 Proxy 每次属性读都换函数——
  // contextSource 教训同款）。
  const fetchPage = useCallback(
    (path: string, query: TrajectoryEventsQuery) => app.TrajectoryEvents(path, query),
    [],
  )
  const fetchImageB64 = useCallback((path: string) => app.ReadFileB64(path), [])
  const errorText = useCallback(
    (error: string) => t('trajectory.loadError', { error }),
    [t],
  )
  const sessionPath = props.sessionPath ?? ''
  if (sessionPath === '') {
    return <div className="traj-up traj-empty">{t('trajectory.noSession')}</div>
  }
  return (
    <TrajectoryMount
      sessionPath={sessionPath}
      running={props.running}
      reloadKey={tick}
      locale={locale}
      dark={dark}
      fetchPage={fetchPage}
      fetchImageB64={fetchImageB64}
      errorText={errorText}
    />
  )
}
