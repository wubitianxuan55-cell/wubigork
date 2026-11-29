// Wenxue insights tab: same vendored overview panel, wenxue bridge.
import { type ReactElement } from 'react'
import { useI18n } from '../lib/i18n'
import { useAppStore } from '../../stores/appStore'
import { InsightsMount } from '../../gaea/contextui/mount/InsightsMount'
import { useWenxueContextSource } from './contextSource'

export function InsightsSwitch(): ReactElement {
  const { locale } = useI18n()
  const dark = useAppStore((state) => state.darkMode)
  const source = useWenxueContextSource({ sessionPath: '' })
  return <InsightsMount source={source} locale={locale} dark={dark} />
}
