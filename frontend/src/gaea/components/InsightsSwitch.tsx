// Insights tab: the vendored upstream overview panel over gaea's cross-session
// insights. The panel reads through the route hub (/overview, /skills, /version);
// this supplies the board-level data source and the app language.
import { type ReactElement } from 'react'
import { useI18n } from '../lib/i18n'
import { useAppStore } from '../../stores/appStore'
import { InsightsMount } from '../contextui/mount/InsightsMount'
import { useOfficeContextSource } from './contextSource'

export function InsightsSwitch(): ReactElement {
  const { locale } = useI18n()
  const dark = useAppStore((state) => state.darkMode)
  const source = useOfficeContextSource({ sessionPath: '' })
  return <InsightsMount source={source} locale={locale} dark={dark} />
}
