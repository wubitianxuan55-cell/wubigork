// gaea-proposal — Gaea V5「方案」导航面板（M1 壳）。真面板 M3 施工。
// 机制照 gaea-modelcenter / brand-gaea：main keyed slot + sidebar.panellist 同 id。
import { jsx, jsxs } from 'react/jsx-runtime'

const PANEL_ID = 'gaea-proposal'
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
      jsx('path', { d: "M7 3h8l4 4v14H7V3Z" }),
      jsx('path', { d: "M15 3v4h4" }),
      jsx('path', { d: "M10 12h6M10 16h6" })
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
          jsx('div', { style: { fontSize: 20, fontWeight: 650 }, children: '方案' }),
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: 'Gaea V5 · M1 面板壳 · M3 施工' }),
        ] }),
        jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '方案主页：方案库（四级标题、三路检索）、该预设的最近会话与新建会话。' }),
        jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: h(10) }, children: [
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '方案库' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '四级标题目录、全文/标题/标签三路检索、板块维度。' }),
  ] }),
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '最近会话' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '方案预设的最近会话列表与新建会话。' }),
  ] }),
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '专属工具' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '方案族 6 工具 + 长文编制 + 文档为主工具（真编辑/成册/图表/WPS 转换），走旁车。' }),
  ] })
        ] }),
      ] }),
    ],
  })
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, BoardPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 41, label: '方案' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
