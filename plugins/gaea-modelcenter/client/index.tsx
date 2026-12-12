// gaea-modelcenter — Gaea V5 模型中心导航面板（M1 壳）。
// 三张卡：预设模型 / 能力包模型 / 本地引擎（系统规划 §3.6/§5.1）。
// M1 只做占位与职责说明；真卡在 M5：
//   · 预设模型卡 = preset-model 插件的设置面（绑定动作已在会话生效）
//   · 能力包模型卡 = 生图/视觉/向量路由（Gaea 特有，自研）
//   · 本地引擎卡 = 先豁免实测 dsh-laci-engine（声明 >=0.2.0 <0.3.0，不含本基座），
//     不行再照其控制台形态自研
// 注册机制照 brand-gaea（0.3.0-alpha.1 实机验证）：main keyed slot + sidebar.panellist 同 id。
import { jsx, jsxs } from 'react/jsx-runtime'

const PANEL_ID = 'gaea-modelcenter'

const h = (n: number) => `${Math.round(n * 10) / 10}px`

function PanelIcon() {
  return jsx('svg', {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    children: [
      // 仪表盘：半圆刻度 + 指针
      jsx('path', { d: 'M4 17a8 8 0 0 1 16 0' }),
      jsx('path', { d: 'M12 17l3.5-4.5' }),
      jsx('path', { d: 'M5.5 20h13' }),
    ],
  })
}

interface CardSpec {
  title: string
  desc: string
  status: string
  ready: boolean
}

const CARDS: CardSpec[] = [
  {
    title: '预设模型',
    desc: '每个预设一套模型绑定：聊天 / 造价 / 方案 / 文学，各自指定模型与思考强度，新建或切换预设即生效。',
    status: '绑定已在会话生效（preset-model）· 设置卡 M5 施工',
    ready: false,
  },
  {
    title: '能力包模型',
    desc: '生图、视觉识图、向量三路模型的模型路由与密钥，按预设开放。',
    status: 'M5 施工',
    ready: false,
  },
  {
    title: '本地引擎',
    desc: '本地推理引擎的启停、显存占用与空闲退出托管。',
    status: 'M5 施工',
    ready: false,
  },
]

function cardStyle(): Record<string, string> {
  return {
    background: 'var(--dsw-alias-bg-layer-1)',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 10,
    padding: `${h(16)} ${h(18)}`,
    display: 'flex',
    flexDirection: 'column',
    gap: h(8),
  }
}

function ModelCenterPanel() {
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
      jsxs('div', {
        style: { width: '100%', maxWidth: 760, display: 'flex', flexDirection: 'column', gap: h(20) },
        children: [
          jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: h(10) }, children: [
            jsx('div', { style: { fontSize: 20, fontWeight: 650 }, children: '模型中心' }),
            jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: 'Gaea V5 · M1 面板壳' }),
          ] }),
          jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: h(12) }, children:
            CARDS.map((c) => jsxs('div', { style: cardStyle(), children: [
              jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: c.title }),
              jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: c.desc }),
              jsxs('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' }, children: [
                jsx('span', {
                  style: {
                    display: 'inline-block',
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    marginRight: 6,
                    background: c.ready ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-dimmed)',
                  },
                }),
                c.status,
              ] }),
            ] })) }),
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children:
            '路由、密钥与模型目录由 DSH 原生「模型」设置页管理；本面板负责 Gaea 侧的三张卡。' }),
        ],
      }),
    ],
  })
}

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ModelCenterPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 51, label: '模型中心' }, PanelIcon),
  )
}

// 模块级 inject：不导出它 ctx.slots 就是 undefined，apply 静默失败（brand-gaea 同款）。
export const inject = ['slots']
export { apply }
