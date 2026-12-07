// Wenxue board trajectory tab: same vendored view, wenxue plumbing (office
// twin, 2026-12-07 替换自研 TrajectoryView). 桥面走 wenxue 绑定
// （TrajectoryEvents → WenxueTrajectoryEvents；ReadFileB64 同名同形）。
import { useCallback, useState, type ReactElement } from 'react'
import { app } from '../lib/bridge'
import { useI18n } from '../lib/i18n'
import type { TrajectoryEventsQuery } from '../lib/types/trajectory'
import { useAppStore } from '../../stores/appStore'
import { useLiveReload } from '../hooks/useLiveReload'
import { TrajectoryMount } from '../../gaea/trajectoryui/mount/TrajectoryMount'

export interface TrajectorySwitchProps {
  running: boolean
  sessionPath?: string
}

export function TrajectorySwitch(props: TrajectorySwitchProps): ReactElement {
  const { locale, t } = useI18n()
  const dark = useAppStore((state) => state.darkMode)
  const [tick, setTick] = useState(0)
  useLiveReload(props.running, () => setTick((n) => n + 1))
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
