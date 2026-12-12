// gaea-dream — Gaea V5「绘梦」导航面板（M1 壳）。真面板 M5 施工。
// 机制照 gaea-modelcenter / brand-gaea：main keyed slot + sidebar.panellist 同 id。
import { jsx, jsxs } from 'react/jsx-runtime'

const PANEL_ID = 'gaea-dream'
const h = (n) => `${Math.round(n * 10) / 10}px`

function PanelIcon() {
  return jsx('svg', {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    children: [
      jsx('path', { d: "M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a5 5 0 1 1 5-5v1.5a1.5 1.5 0 0 0 3 0V12a9 9 0 0 0-9-9Z" }),
      jsx('circle', { cx: 8.5, cy: 11, r: 1 }),
      jsx('circle', { cx: 12, cy: 7.5, r: 1 })
    ],
  })
}

function cardStyle() {
  return {
    background: 'var(--dsw-alias-bg-layer-1)',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 10,
    padding: `${h(14)} ${h(18)}`,
    display: 'flex',
    flexDirection: 'column',
    gap: h(6),
  }
}

function BoardPanel() {
  return jsxs('div', {
    style: {
      height: '100%',
      width: '100%',
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      background: 'var(--dsw-alias-bg-base)',
      color: 'var(--dsw-alias-label-primary)',
      boxSizing: 'border-box',
      padding: `${h(40)} ${h(24)}`,
    },
    children: [
      jsxs('div', { style: { width: '100%', maxWidth: 760, display: 'flex', flexDirection: 'column', gap: h(18) }, children: [
        jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: h(10) }, children: [
          jsx('div', { style: { fontSize: 20, fontWeight: 650 }, children: '绘梦' }),
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: 'Gaea V5 · M1 面板壳 · M5 施工' }),
        ] }),
        jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '绘梦主页：图库与生成（ComfyUI / GLM 生图、抠图扩图），image_gen 按预设开放。' }),
        jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: h(10) }, children: [
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '图库' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '生成图与编辑历史的本机图库。' }),
  ] }),
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '生成' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '文生图与图片编辑入口（走 Gaea 旁车 internal/ai）。' }),
  ] })
        ] }),
      ] }),
    ],
  })
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, BoardPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 43, label: '绘梦' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
