// gaea-wenxue — Gaea V5「文学」导航面板（M1 壳）。真面板 M4 施工。
// 机制照 gaea-modelcenter / brand-gaea：main keyed slot + sidebar.panellist 同 id。
import { jsx, jsxs } from 'react/jsx-runtime'

const PANEL_ID = 'gaea-wenxue'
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
      jsx('path', { d: "M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2V5Z" }),
      jsx('path', { d: "M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" }),
      jsx('path', { d: "M7 7h2M7 11h2" })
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
          jsx('div', { style: { fontSize: 20, fontWeight: 650 }, children: '文学' }),
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: 'Gaea V5 · M1 面板壳 · M4 施工' }),
        ] }),
        jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '文学主页：角色库、书架与该预设的最近会话；隐私保护（PIN/隐藏/失焦遮罩）随预设迁入。' }),
        jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: h(10) }, children: [
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '书架与角色库' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '书稿管理、角色卡库（并入预设）。' }),
  ] }),
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '最近会话' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '文学预设的最近会话列表与新建会话。' }),
  ] }),
  jsxs('div', { style: cardStyle(), children: [
    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '专属工具' }),
    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '21 个 wenxue_* 工具 + 绘梦生图；右栏页签（插图/时间线）贴会话走。' }),
  ] })
        ] }),
      ] }),
    ],
  })
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, BoardPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 42, label: '文学' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
