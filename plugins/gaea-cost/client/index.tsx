// gaea-cost — 造价板内容面板（库壳）。本板会话栏在侧栏（gaea-sidebar 的
// GaeaBoardColumn，按板块切换），此处只放造价库内容（M2 施工）。
import { jsx, jsxs } from 'react/jsx-runtime'

const PANEL_ID = 'gaea-cost'
const h = (n) => `${Math.round(n * 10) / 10}px`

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

function CostPanel() {
  return jsxs('div', {
    style: { height: '100%', width: '100%', padding: `${h(40)} ${h(24)}`, overflowY: 'auto', background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)', boxSizing: 'border-box' },
    children: [
      jsxs('div', { style: { maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: h(12) }, children: [
        jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: h(10) }, children: [
          jsx('div', { style: { fontSize: 20, fontWeight: 650 }, children: '造价库' }),
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: 'M2 施工' }),
        ] }),
        jsxs('div', { style: cardStyle(), children: [
          jsx('div', { style: { fontSize: 14, fontWeight: 600 }, children: '造价数据库' }),
          jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '清单 / 定额 / 工料机三级树，导入与编辑（走 Go 旁车）。' }),
        ] }),
        jsxs('div', { style: cardStyle(), children: [
          jsx('div', { style: { fontSize: 14, fontWeight: 600 }, children: '专属工具' }),
          jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '造价族 4 工具 + cad_ask 读图 + 表格为主文档工具，走 Go 旁车 MCP。' }),
        ] }),
      ] }),
    ],
  })
}

function RailIcon() {
  return jsx('svg', {
    width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
    children: [
      jsx('path', { d: 'M6 3h12l1 4H5l1-4Z' }),
      jsx('path', { d: 'M5 7h14v3a7 7 0 0 1-14 0V7Z' }),
      jsx('path', { d: 'M12 17v4' }),
    ],
  })
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, CostPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 40, label: '造价' }, RailIcon),
  )
}

export const inject = ['slots']
export { apply }
