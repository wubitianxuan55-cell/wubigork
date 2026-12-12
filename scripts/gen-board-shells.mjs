// Generate the four Gaea board shell plugins (造价/方案/文学/绘梦), M1 空壳.
// Same verified shape as gaea-modelcenter: main keyed slot + sidebar.panellist
// same-id icon, module-level inject:['slots'], __ModuleLoader__ wrapper,
// --dsw-alias-* tokens only. Real panels land M2~M5.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = 'C:/AI/Gaea/plugins'

const BOARDS = [
  {
    id: 'gaea-cost',
    label: '造价',
    order: 40,
    milestone: 'M2',
    desc: '造价主页：造价数据库（清单 → 定额 → 工料机）、该预设的最近会话与新建会话。',
    sections: [
      ['造价库', '清单 / 定额 / 工料机三级树，导入与编辑。'],
      ['最近会话', '造价预设的最近会话列表与新建会话（createSession 指定预设）。'],
      ['专属工具', '造价族 4 工具 + cad_ask 读图 + 表格为主文档工具，走 Go 旁车 MCP。'],
    ],
    icon: [
      ['path', { d: 'M6 3h12l1 4H5l1-4Z' }],
      ['path', { d: 'M5 7h14v3a7 7 0 0 1-14 0V7Z' }],
      ['path', { d: 'M12 17v4' }],
    ],
  },
  {
    id: 'gaea-proposal',
    label: '方案',
    order: 41,
    milestone: 'M3',
    desc: '方案主页：方案库（四级标题、三路检索）、该预设的最近会话与新建会话。',
    sections: [
      ['方案库', '四级标题目录、全文/标题/标签三路检索、板块维度。'],
      ['最近会话', '方案预设的最近会话列表与新建会话。'],
      ['专属工具', '方案族 6 工具 + 长文编制 + 文档为主工具（真编辑/成册/图表/WPS 转换），走旁车。'],
    ],
    icon: [
      ['path', { d: 'M7 3h8l4 4v14H7V3Z' }],
      ['path', { d: 'M15 3v4h4' }],
      ['path', { d: 'M10 12h6M10 16h6' }],
    ],
  },
  {
    id: 'gaea-wenxue',
    label: '文学',
    order: 42,
    milestone: 'M4',
    desc: '文学主页：角色库、书架与该预设的最近会话；隐私保护（PIN/隐藏/失焦遮罩）随预设迁入。',
    sections: [
      ['书架与角色库', '书稿管理、角色卡库（并入预设）。'],
      ['最近会话', '文学预设的最近会话列表与新建会话。'],
      ['专属工具', '21 个 wenxue_* 工具 + 绘梦生图；右栏页签（插图/时间线）贴会话走。'],
    ],
    icon: [
      ['path', { d: 'M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2V5Z' }],
      ['path', { d: 'M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6' }],
      ['path', { d: 'M7 7h2M7 11h2' }],
    ],
  },
  {
    id: 'gaea-dream',
    label: '绘梦',
    order: 43,
    milestone: 'M5',
    desc: '绘梦主页：图库与生成（ComfyUI / GLM 生图、抠图扩图），image_gen 按预设开放。',
    sections: [
      ['图库', '生成图与编辑历史的本机图库。'],
      ['生成', '文生图与图片编辑入口（走 Gaea 旁车 internal/ai）。'],
    ],
    icon: [
      ['path', { d: 'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a5 5 0 1 1 5-5v1.5a1.5 1.5 0 0 0 3 0V12a9 9 0 0 0-9-9Z' }],
      ['circle', { cx: 8.5, cy: 11, r: 1 }],
      ['circle', { cx: 12, cy: 7.5, r: 1 }],
    ],
  },
]

function tsx(b) {
  const sections = b.sections
    .map(
      ([t, d]) =>
        `  jsxs('div', { style: cardStyle(), children: [\n` +
        `    jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: '${t}' }),\n` +
        `    jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '${d}' }),\n` +
        `  ] })`,
    )
    .join(',\n')
  const iconChildren = b.icon
    .map(([tag, attrs]) => `      jsx('${tag}', { ${Object.entries(attrs).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ')} })`)
    .join(',\n')
  return `// ${b.id} — Gaea V5「${b.label}」导航面板（M1 壳）。真面板 ${b.milestone} 施工。
// 机制照 gaea-modelcenter / brand-gaea：main keyed slot + sidebar.panellist 同 id。
import { jsx, jsxs } from 'react/jsx-runtime'

const PANEL_ID = '${b.id}'
const h = (n) => \`\${Math.round(n * 10) / 10}px\`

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
${iconChildren}
    ],
  })
}

function cardStyle() {
  return {
    background: 'var(--dsw-alias-bg-layer-1)',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 10,
    padding: \`\${h(14)} \${h(18)}\`,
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
      padding: \`\${h(40)} \${h(24)}\`,
    },
    children: [
      jsxs('div', { style: { width: '100%', maxWidth: 760, display: 'flex', flexDirection: 'column', gap: h(18) }, children: [
        jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: h(10) }, children: [
          jsx('div', { style: { fontSize: 20, fontWeight: 650 }, children: '${b.label}' }),
          jsx('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }, children: 'Gaea V5 · M1 面板壳 · ${b.milestone} 施工' }),
        ] }),
        jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }, children: '${b.desc}' }),
        jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: h(10) }, children: [
${sections}
        ] }),
      ] }),
    ],
  })
}

function apply(ctx) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, BoardPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: ${b.order}, label: '${b.label}' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
`
}

for (const b of BOARDS) {
  const dir = join(ROOT, b.id)
  mkdirSync(join(dir, 'client'), { recursive: true })
  mkdirSync(join(dir, 'lib'), { recursive: true })
  writeFileSync(join(dir, 'client/index.tsx'), tsx(b))

  const idConst = b.id.replace(/-/g, '_').toUpperCase()
  writeFileSync(
    join(dir, 'build.mjs'),
    `// Build ${b.id} client bundle (same recipe as brand-gaea / gaea-modelcenter).
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const ID = '${b.id}'

const out = await build({
  entryPoints: [join(root, 'client/index.tsx')],
  bundle: true,
  format: 'cjs',
  target: 'es2022',
  jsx: 'automatic',
  legalComments: 'none',
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/*'],
  write: false,
})

const body = out.outputFiles[0].text
const banner = \`window.__ModuleLoader__.load({ id: '\${ID}', factory: (require) => {\\n\` +
  \`  (window).__\${ID.replace(/-/g, '_').toUpperCase()}__ = ((window).__\${ID.replace(/-/g, '_').toUpperCase()}__ || 0) + 1;\\n\` +
  \`  var module = { exports: {} };\\n  var exports = module.exports;\\n  try {\\n\` +
  \`  (function (require, module, exports) {\\n\`
const footer = \`\\n  })(require, module, module.exports);\\n\` +
  \`  } catch (e) { (window).__\${ID.replace(/-/g, '_').toUpperCase()}_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }\\n\` +
  \`  return module.exports;\\n}});\\n\`

mkdirSync(join(root, 'lib'), { recursive: true })
writeFileSync(join(root, 'lib/client.js'), banner + body + footer)
console.log(ID + ' lib/client.js written')
`,
  )

  writeFileSync(
    join(dir, 'lib/index.js'),
    `// ${b.id} node half: empty loader seat. All UI lives in lib/client.js.
export const name = '${b.id}'

export function apply(ctx) {}
`,
  )

  writeFileSync(
    join(dir, 'cordis.patch.yml'),
    `# Bundle patch layer: load lib/index.js as the host half; the dsh.client
# declaration makes the web app load ./lib/client.js as the browser half.
- insert:
    - id: ${b.id}
      name: ${b.id}
`,
  )

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: b.id,
        version: '0.1.0',
        description: `Gaea V5 ${b.label} board nav panel (M1 shell; real panel ${b.milestone}).`,
        private: true,
        type: 'module',
        main: 'lib/index.js',
        files: ['lib', 'cordis.patch.yml'],
        exports: {
          '.': './lib/index.js',
          './client': './lib/client.js',
          './package.json': './package.json',
        },
        dsh: {
          bundle: { patch: './cordis.patch.yml' },
          client: { immediately: true, inject: [], platform: 'web' },
        },
      },
      null,
      2,
    ) + '\n',
  )
  console.log(`${b.id} generated`)
}
