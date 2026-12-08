import React from 'react'
import {
  DesktopOutlined, MoonOutlined, BgColorsOutlined,
  SunOutlined, ThunderboltOutlined, FontSizeOutlined, DashboardOutlined, CompressOutlined,
  SwapOutlined, AimOutlined, GlobalOutlined, AppstoreOutlined } from '@ant-design/icons'
import { Button, InputNumber, Segmented, Select } from 'antd'
import { useAppStore, FONT_OPTIONS, type DisplayMode, type Density, type MotionPref, type SurfaceStyle } from '../../stores/appStore'
import { useI18n, useT, type LangPref } from '../../gaea/lib/i18n'
import type { DictKey } from '../../gaea/locales/en'
import { oklchToHex } from '../../theme/color'
import { PALETTE } from '../../gaea/bloomTheme/vendor/vendorPalette'
import { BloomSlotOutlet } from '../../gaea/bloomTheme/host'
import SettingsSection from './SettingsSection'

/** BloomAppearanceSection — 官方主题插件的设置节（settings.section 槽，id dsh-bloom-theme.appearance）。
 *  主题选择/氛围/换季等偏好面板全部由官方组件渲染，gaea 不再维护第二份。 */
export const BloomAppearanceSection: React.FC = () => {
  return (
    <>
      <BloomSlotOutlet name="settings.section" id="dsh-bloom-theme.appearance" className="bloom-settings-section" />
    </>
  )
}

/** SegmentedRow — 行式选择条目：左侧当前项图标 + label/desc 摘要，右侧 Segmented 分段切换。
 *  紧凑替代原 ChoiceCards 卡片网格，与 FontPanel/AccentPanel 的行式风格统一（显示模式/密度/动效共用）。 */
function SegmentedRow<T extends string>({ value, onChange, options, ariaLabel, iconOnly = false }: {
  value: T
  onChange: (v: T) => void
  ariaLabel: string
  options: { key: T; label: string; desc?: string; icon?: React.ReactNode }[]
  iconOnly?: boolean
}) {
  // 左侧摘要跟随当前选中项（icon + label + desc 随切换联动）
  const current = options.find((o) => o.key === value)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {current?.icon && (
        <span style={{
          width: 30, height: 30, borderRadius: 9, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15,
          color: 'var(--md-sys-color-text-secondary)',
          background: 'var(--md-sys-color-surface-variant)',
          transition: 'all var(--md-sys-transition-fast)',
        }}>{current.icon}</span>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--md-sys-color-text)' }}>{current?.label}</div>
        {current?.desc && <div style={{ fontSize: 10.5, color: 'var(--md-sys-color-text-secondary)' }}>{current.desc}</div>}
      </div>
      <Segmented
        value={value}
        onChange={(v) => onChange(v as T)}
        aria-label={ariaLabel}
        options={options.map((o) => ({
          value: o.key,
          label: (
            <span
              className={`settings-segmented-choice${iconOnly ? ' is-icon-only' : ''}`}
              title={o.label}
            >
              {o.icon && <span style={{ fontSize: 13 }}>{o.icon}</span>}
              <span className={iconOnly ? 'settings-visually-hidden' : undefined}>{o.label}</span>
            </span>
          ),
        }))}
      />
    </div>
  )
}

function TextureGlyph({ kind }: { kind: SurfaceStyle }) {
  return <span className={`appearance-texture-glyph is-${kind}`} aria-hidden="true" />
}

/** DarkModePanel — 显示模式行式条目：暗色 / 亮色 / 跟随系统 */
export const DarkModePanel: React.FC = () => {
  const t = useT()
  const mode = useAppStore((s) => s.mode)
  const systemDark = useAppStore((s) => s.systemDark)
  const setMode = useAppStore((s) => s.setMode)
  return (
    <SettingsSection icon={<span style={{ fontSize: 15 }}><SwapOutlined /></span>} title={t('settings.appear.displayTitle')} desc={t('settings.appear.displayDesc')}>
      <SegmentedRow<DisplayMode>
        value={mode}
        onChange={setMode}
        ariaLabel={t('settings.appear.displayTitle')}
        options={[
          { key: 'dark',   label: t('settings.appear.modeDark'), desc: t('settings.appear.modeDarkDesc'), icon: <MoonOutlined /> },
          { key: 'light',  label: t('settings.appear.modeLight'), desc: t('settings.appear.modeLightDesc'), icon: <SunOutlined /> },
          { key: 'system', label: t('settings.appear.modeSystem'), desc: t('settings.appear.modeSystemDesc', { state: systemDark ? t('settings.appear.dark') : t('settings.appear.light') }), icon: <DesktopOutlined /> },
        ]}
      />
    </SettingsSection>
  )
}

/** FontPanel — 字体设置：界面字体 + 字号（FONT_OPTIONS 标签经 i18n 派生，数据仍在 appStore） */
const FONT_LABEL_KEYS: Record<string, DictKey> = {
  system: 'settings.appear.fontSystem',
  yahei: 'settings.appear.fontYahei',
  noto: 'settings.appear.fontNoto',
  songti: 'settings.appear.fontSongti',
  mono: 'settings.appear.fontMono',
}

export const FontPanel: React.FC = () => {
  const t = useT()
  const fontFamily = useAppStore((s) => s.fontFamily)
  const fontSize = useAppStore((s) => s.fontSize)
  const setFontFamily = useAppStore((s) => s.setFontFamily)
  const setFontSize = useAppStore((s) => s.setFontSize)
  return (
    <SettingsSection icon={<span style={{ fontSize: 15 }}><FontSizeOutlined /></span>} title={t('settings.appear.fontTitle')} desc={t('settings.appear.fontDesc')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{
            width: 30, height: 30, borderRadius: 9, flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15,
            color: 'var(--md-sys-color-text-secondary)',
            background: 'var(--md-sys-color-surface-variant)',
          }}><FontSizeOutlined /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--md-sys-color-text)' }}>{t('settings.appear.fontFamily')}</div>
            <div style={{ fontSize: 10.5, color: 'var(--md-sys-color-text-secondary)' }}>{t('settings.appear.fontFamilyDesc')}</div>
          </div>
          <Select
            size="small"
            value={fontFamily}
            style={{ width: 180 }}
            onChange={setFontFamily}
            options={FONT_OPTIONS.map((o) => ({ value: o.key, label: FONT_LABEL_KEYS[o.key] ? t(FONT_LABEL_KEYS[o.key]) : o.label }))}
            popupMatchSelectWidth={false}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{
            width: 30, height: 30, borderRadius: 9, flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15,
            color: 'var(--md-sys-color-text-secondary)',
            background: 'var(--md-sys-color-surface-variant)',
          }}>A</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--md-sys-color-text)' }}>{t('settings.appear.fontSize')}</div>
            <div style={{ fontSize: 10.5, color: 'var(--md-sys-color-text-secondary)' }}>
              {t('settings.appear.fontSizeNow', { n: fontSize })}
              <span style={{ fontSize, color: 'var(--gaea-glow)' }}>{t('settings.appear.fontSizeSample')}</span>
            </div>
          </div>
          <InputNumber
            size="small"
            min={12} max={20} step={1}
            value={fontSize}
            onChange={(v) => { if (v) setFontSize(v) }}
            style={{ width: 80 }}
          />
        </div>
      </div>
    </SettingsSection>
  )
}

/** DensityPanel — 界面密度：标准 / 紧凑 */
export const DensityPanel: React.FC = () => {
  const t = useT()
  const density = useAppStore((s) => s.density)
  const setDensity = useAppStore((s) => s.setDensity)
  return (
    <SettingsSection icon={<span style={{ fontSize: 15 }}><DashboardOutlined /></span>} title={t('settings.appear.densityTitle')} desc={t('settings.appear.densityDesc')}>
      <SegmentedRow<Density>
        value={density}
        onChange={setDensity}
        ariaLabel={t('settings.appear.densityTitle')}
        options={[
          { key: 'standard', label: t('settings.appear.densityStandard'), desc: t('settings.appear.densityStandardDesc'), icon: <DashboardOutlined /> },
          { key: 'compact',  label: t('settings.appear.densityCompact'), desc: t('settings.appear.densityCompactDesc'), icon: <CompressOutlined /> },
        ]}
      />
    </SettingsSection>
  )
}

/** SurfacePanel — 壳层表面材质：毛玻璃 / 磨砂玻璃 / 液态玻璃 / 实底（gaea DOM 消费层，非配色域）。 */
export const SurfacePanel: React.FC = () => {
  const t = useT()
  const surfaceStyle = useAppStore((s) => s.surfaceStyle)
  const setSurfaceStyle = useAppStore((s) => s.setSurfaceStyle)
  return (
    <SettingsSection icon={<span style={{ fontSize: 15 }}><AppstoreOutlined /></span>} title={t('settings.appear.surfaceTitle')} desc={t('settings.appear.surfaceDesc')}>
      <SegmentedRow<SurfaceStyle>
        value={surfaceStyle}
        onChange={setSurfaceStyle}
        ariaLabel={t('settings.appear.surfaceTitle')}
        iconOnly
        options={[
          { key: 'veil', label: t('settings.appear.surfaceVeil'), desc: t('settings.appear.surfaceVeilDesc'), icon: <TextureGlyph kind="veil" /> },
          { key: 'matte', label: t('settings.appear.surfaceMatte'), desc: t('settings.appear.surfaceMatteDesc'), icon: <TextureGlyph kind="matte" /> },
          { key: 'soft', label: t('settings.appear.surfaceSoft'), desc: t('settings.appear.surfaceSoftDesc'), icon: <TextureGlyph kind="soft" /> },
        ]}
      />
    </SettingsSection>
  )
}

/** MotionPanel — 动效强度：完整 / 减弱（可访问性）。自动换色/换季归官方插件设置节。 */
export const MotionPanel: React.FC = () => {
  const t = useT()
  const motion = useAppStore((s) => s.motion)
  const setMotion = useAppStore((s) => s.setMotion)
  return (
    <SettingsSection icon={<span style={{ fontSize: 15 }}><ThunderboltOutlined /></span>} title={t('settings.appear.motionTitle')} desc={t('settings.appear.motionDesc')}>
      <SegmentedRow<MotionPref>
        value={motion}
        onChange={setMotion}
        ariaLabel={t('settings.appear.motionTitle')}
        options={[
          { key: 'full',    label: t('settings.appear.motionFull'), desc: t('settings.appear.motionFullDesc'), icon: <ThunderboltOutlined /> },
          { key: 'reduced', label: t('settings.appear.motionReduced'), desc: t('settings.appear.motionReducedDesc'), icon: <MoonOutlined /> },
        ]}
      />
    </SettingsSection>
  )
}


/** AccentPanel — 强调色自定义：跟随主题 / 自定义取色（gaea 特有覆盖层，压在上游配色之上） */
export const AccentPanel: React.FC = () => {
  const t = useT()
  const accentColor = useAppStore((s) => s.accentColor)
  const baseTheme = useAppStore((s) => s.baseTheme)
  const darkMode = useAppStore((s) => s.darkMode)
  const setAccentColor = useAppStore((s) => s.setAccentColor)
  // 当前变体的可读轨强调色（上游 PALETTE，oklch → hex 只为取色器初值）
  const palette = PALETTE[baseTheme]
  const themeAccentHex = oklchToHex(darkMode ? palette.accentD : palette.accentL)
  return (
    <SettingsSection icon={<span style={{ fontSize: 15 }}><AimOutlined /></span>} title={t('settings.appear.accentTitle')} desc={t('settings.appear.accentDesc')}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{
          width: 30, height: 30, borderRadius: 9, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15,
          color: 'var(--md-sys-color-text-secondary)',
          background: 'var(--md-sys-color-surface-variant)',
        }}><BgColorsOutlined /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--md-sys-color-text)' }}>
            {accentColor ? t('settings.appear.accentCustom', { color: accentColor }) : t('settings.appear.accentFollow')}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--md-sys-color-text-secondary)' }}>
            {t('settings.appear.accentHint')}
          </div>
        </div>
        <label style={{
          position: 'relative', cursor: 'pointer',
          width: 38, height: 38, borderRadius: 10, flexShrink: 0,
          background: accentColor || 'var(--gaea-glow)',
          boxShadow: accentColor ? `0 0 14px ${accentColor}88` : '0 0 14px var(--gaea-glow)',
          border: '1px solid var(--md-sys-color-outline-variant)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <input
            type="color"
            value={accentColor || themeAccentHex}
            onChange={(e) => setAccentColor(e.target.value)}
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
          />
        </label>
        {accentColor && (
          <Button size="small" onClick={() => setAccentColor('')} style={{ flexShrink: 0 }}>{t('settings.appear.accentFollow')}</Button>
        )}
      </div>
    </SettingsSection>
  )
}

/** LanguagePanel — 界面语言：跟随系统 / 简体中文 / 繁體中文 / English
 *  i18n 三语字典与 setPref 早已就绪，此处是首个切换入口；偏好存 localStorage（gaea-lang），
 *  即时生效、整树重渲染。设置中心各板块面板已接入 i18n，此处保留覆盖范围说明。 */
export const LanguagePanel: React.FC = () => {
  const t = useT()
  const { pref, setPref, locale } = useI18n()
  // 语言自身名（autonym）不随界面语言翻译：始终以该语言的书写系统呈现
  const localeLabels: Record<Exclude<LangPref, ''>, string> = {
    zh: t('settings.appear.langZh'),
    'zh-TW': t('settings.appear.langZhTW'),
    en: t('settings.appear.langEn'),
  }
  return (
    <SettingsSection
      icon={<span style={{ fontSize: 15 }}><GlobalOutlined /></span>}
      title={t('settings.appear.langTitle')}
      desc={t('settings.appear.langDesc', { label: localeLabels[locale] })}
      instant
    >
      <Select
        value={pref === '' ? 'auto' : pref}
        onChange={(v) => setPref(v === 'auto' ? '' : (v as Exclude<LangPref, ''>))}
        style={{ width: 260 }}
        aria-label={t('settings.appear.langTitle')}
        options={[
          { value: 'auto', label: t('settings.appear.langAuto', { label: localeLabels[locale] }) },
          { value: 'zh', label: localeLabels.zh },
          { value: 'zh-TW', label: localeLabels['zh-TW'] },
          { value: 'en', label: localeLabels.en },
        ]}
      />
    </SettingsSection>
  )
}
