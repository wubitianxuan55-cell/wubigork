import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const frontendRoot = resolve(__dirname, '../..')
const repoFrontend = resolve(frontendRoot, '..')

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

function collectFiles(root: string, out: string[] = []): string[] {
  for (const entry of readdirSync(root)) {
    const absolute = join(root, entry)
    const info = statSync(absolute)
    if (info.isDirectory()) {
      if (entry === 'mock' || entry === 'node_modules') continue
      // 上游 vendor 的样式/组件不归 gaea 四层外观架构管（dsh-context/轨迹栈/bloom 生成件同批豁免）。
      if (entry === 'vendor' && (absolute.includes('contextui') || absolute.includes('trajectoryui') || absolute.includes('bloomTheme'))) continue
      collectFiles(absolute, out)
    } else if (['.css', '.ts', '.tsx'].includes(extname(entry)) && !entry.includes('.test.')) {
      out.push(absolute)
    }
  }
  return out
}

describe('gaea 四层外观架构', () => {
  it('壳层按 semantic -> materials -> components 顺序加载', () => {
    const page = readFileSync(join(frontendRoot, 'pages/GaeaPage.tsx'), 'utf8')
    const semantic = page.indexOf('appearance/semantic.css')
    const materials = page.indexOf('appearance/materials.css')
    const components = page.indexOf('appearance/components.css')
    expect(semantic).toBeGreaterThan(-1)
    expect(materials).toBeGreaterThan(semantic)
    expect(components).toBeGreaterThan(materials)
  })

  it('UI 壳层与通用组件不保留颜色字面量', () => {
    const roots = [
      join(frontendRoot, 'gaea'),
      join(frontendRoot, 'layouts'),
      join(frontendRoot, 'components/settings'),
    ]
    const files = roots.flatMap((root) => collectFiles(root))
    files.push(join(frontendRoot, 'App.tsx'))
    const literal = /#(?:[0-9a-f]{3,8})\b|rgba?\(\s*\d|hsla?\(\s*\d/i
    const violations = files.flatMap((file) => {
      // 轨迹 shim 的令牌桥整张都是上游静态值镜像（--dsw-static-* 阶梯），与
      // contextui vendor 同性质：文件级豁免，不逐行打标。
      if (file.replaceAll('\\', '/').endsWith('trajectoryui/mount/trajectory-view-shim.css')) return []
      // S2.2 约定：行内 `// hex-exempt` 标记豁免整行（品牌识别色/主题无关
      // 对比常量等，如 xlsxpreview/readablePair.ts）。先按行摘除再注释剥离。
      const source = stripComments(
        readFileSync(file, 'utf8')
          .split('\n')
          .filter((line) => !line.includes('hex-exempt'))
          .join('\n'),
      )
      return literal.test(source) ? [relative(repoFrontend, file)] : []
    })
    expect(violations).toEqual([])
  })

  it('氛围装饰归上游 bloom 插件（shell.overlay 槽），gaea 不再自绘氛围层', () => {
    const app = readFileSync(join(frontendRoot, 'App.tsx'), 'utf8')
    const boot = readFileSync(join(frontendRoot, 'gaea/bloomTheme/boot.ts'), 'utf8')
    // 氛围/流星/星尘的 gaea 手写层已退役：App 不再下发氛围与流星 dataset
    expect(app).not.toContain('gaeaAmbienceLight')
    expect(app).not.toContain('gaeaMeteor')
    // 官方 Decorations 经宿主出口挂 shell.overlay 槽
    expect(app).toContain('<BloomThemeRoot />')
    expect(boot).toContain("'shell.overlay'")
  })

  it('所有一级板块根表面继承同一套玻璃材质契约', () => {
    const components = readFileSync(join(frontendRoot, 'gaea/appearance/components.css'), 'utf8')
    const pageCss = readFileSync(join(frontendRoot, 'pages/GaeaPage.tsx'), 'utf8')
    const routeContract = components.slice(components.indexOf('Route surface contract'))
    const materialList = routeContract.match(
      /:is\(([\s\S]*?)\)\s*\{\s*background-color: var\(--gaea-material-fill\)/,
    )?.[1]
    expect(pageCss).toContain("import '../gaea/appearance/components.css'")
    expect(components).toContain('.page-enter > div')
    expect(components).toContain(':not([data-gaea-surface="solid"])')
    expect(components).toContain('background-color: transparent !important')
    expect(components).toContain('background-color: var(--gaea-material-fill) !important')
    expect(components).toContain('background-image: var(--gaea-shell-sheen) !important')
    expect(components).toContain('backdrop-filter: var(--gaea-material-filter) !important')
    expect(components).toContain(
      '.page-enter .gaea-app-layout.ant-layout',
    )
    expect(materialList).not.toContain('.gaea-app-layout')
    for (const root of [
      '.chat-main',
      '.office-sidebar',
      '.ig-result-canvas',
      '.cl-detail-col',
      '.pantheon-rail',
      '.atlas-ambience',
      '.wx-main',
      '.sched-command-deck',
      '.rt-page-header',
      '.rt-section',
      '.mc-rail',
    ]) {
      expect(components).toContain(root)
    }
  })

  it('壳层只消费材质契约，玻璃态差异留在材料层', () => {
    const components = readFileSync(join(frontendRoot, 'gaea/appearance/components.css'), 'utf8')
    const materials = readFileSync(join(frontendRoot, 'gaea/appearance/materials.css'), 'utf8')
    const shellTokens = [
      '--gaea-shell-canvas-image',
      '--gaea-shell-rail-fill',
      '--gaea-shell-sidebar-fill',
      '--gaea-shell-strip-fill',
      '--gaea-shell-panel-fill',
      '--gaea-shell-composer-fill',
      '--gaea-shell-sheen',
      '--gaea-shell-filter',
    ]
    expect(components).not.toContain('data-gaea-surface="soft"')
    expect(components).not.toContain('.gaea-app-layout .v3-rail')
    expect(components).toContain('\n.v3-rail {')
    for (const token of shellTokens) {
      expect(components).toContain(`var(${token})`)
      expect(materials).toContain(`${token}:`)
    }
    expect(materials).toContain(':root[data-gaea-surface="veil"]')
    expect(materials).toContain('--gaea-material-filter: blur(var(--gaea-glass-blur)) saturate(1.15)')
    expect(materials).toContain(':root[data-gaea-surface="matte"]')
    expect(materials).toContain('--gaea-material-filter: blur(12px) saturate(1.02)')
    expect(materials).toContain(':root[data-gaea-surface="soft"]')
    expect(materials).toContain('--gaea-material-filter: blur(3px) url("#gaea-liquid-lens") saturate(1.2)')
  })

  it('文学与聊天输入面复用办公板块的 composer 材质', () => {
    const components = readFileSync(join(frontendRoot, 'gaea/appearance/components.css'), 'utf8')
    expect(components).toContain(
      '.wx-root .gaea-app-layout .office-composer-card',
    )
    expect(components).toContain('.chat-composer.gaea-glass-shell')
    expect(components).toContain('background-color: var(--gaea-shell-composer-fill) !important')
    expect(components).toContain('background-image: var(--gaea-shell-sheen) !important')
    expect(components).toContain('backdrop-filter: var(--gaea-shell-filter) !important')
    expect(components).toContain('background: var(--gaea-shell-input-fill) !important')
    expect(components).toContain('background: var(--gaea-shell-toolbar-fill) !important')
  })

  it('表面色阶随主题分五层，面板消费同色族三种色相层', () => {
    const tokens = readFileSync(join(frontendRoot, 'theme/tokens.ts'), 'utf8')
    const semantic = readFileSync(join(frontendRoot, 'gaea/appearance/semantic.css'), 'utf8')
    const materials = readFileSync(join(frontendRoot, 'gaea/appearance/materials.css'), 'utf8')
    const components = readFileSync(join(frontendRoot, 'gaea/appearance/components.css'), 'utf8')
    const settings = readFileSync(join(frontendRoot, 'pages/settings-page.css'), 'utf8')

    for (const field of ['surfaceContainerLow', 'surfaceTint1', 'surfaceTint2', 'surfaceTint3']) {
      expect(tokens).toContain(`${field}: string`)
    }
    for (const token of ['--gaea-panel-tint-1', '--gaea-panel-tint-2', '--gaea-panel-tint-3']) {
      expect(semantic).toContain(`${token}:`)
      expect(`${materials}\n${components}`).toContain(`var(${token})`)
    }
    expect(components).toContain('.v3-card {')
    expect(components).toContain('var(--gaea-panel-tint-1)')
    expect(settings).toContain('background-color: color-mix(in srgb, var(--gaea-surface-raised) 72%, transparent)')
  })

  it('颜色令牌：上游解析值是真源（令牌桥直取边线/标签/状态色），兜底派生镜像上游可读轨', () => {
    const tokens = readFileSync(join(frontendRoot, 'theme/tokens.ts'), 'utf8')
    const app = readFileSync(join(frontendRoot, 'App.tsx'), 'utf8')
    const semantic = readFileSync(join(frontendRoot, 'gaea/appearance/semantic.css'), 'utf8')
    const bridge = readFileSync(join(frontendRoot, 'gaea/bloomTheme/tokenBridge.ts'), 'utf8')
    const host = readFileSync(join(frontendRoot, 'gaea/bloomTheme/host.tsx'), 'utf8')

    // 上游 → gaea：有精确对应物的直接取值（桥接时盖掉派生层的同项）
    for (const name of ['--dsw-alias-border-l1', '--dsw-alias-border-l4', '--dsw-alias-label-secondary', '--dsw-alias-label-dimmed', '--dsw-alias-state-warn-primary', '--bloom-motion-1']) {
      expect(bridge).toContain(`'${name}'`)
    }
    // 两座桥由应用级单例挂上（上游激活/换配色/换明暗/改设置都跟着走）
    expect(host).toContain('mountThemeBridge()')
    expect(host).toContain('mountSettingsBridge()')
    // 兜底（上游没接上时的色板派生）镜像上游 readableAccent：亮色先把强调色压深 12%
    expect(tokens).toContain('mixOklchHex(accentRaw, BLACK, 0.12)')
    for (const [field, transparentPercent] of [
      ['labelSecondary', 'dark ? 30 : 28'],
      ['labelTertiary', 'dark ? 35 : 32'],
      ['labelCaption', 'dark ? 40 : 35'],
      ['labelDimmed', 'dark ? 43 : 37'],
    ] as const) {
      expect(tokens).toContain(`const ${field} = mixTransparent(text, ${transparentPercent})`)
      expect(app).toContain(`'--gaea-${field.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}'`)
    }
    for (const field of ['border1', 'border2', 'border3', 'border4']) {
      expect(tokens).toContain(`const ${field} =`)
      expect(app).toContain(`'--gaea-${field.replace('border', 'border-')}'`)
    }
    expect(tokens).toContain('mixBackground(success, bodyBackground, dark ? 78 : 88)')
    expect(tokens).toContain('mixBackground(warning, bodyBackground, dark ? 78 : 88)')
    expect(semantic).toContain('var(--gaea-label-secondary')
    expect(semantic).toContain('--gaea-border-4,')
    expect(semantic).toContain('--gaea-state-warning-tertiary,')
  })

  it('降低透明度偏好对已选择材质的根节点同样生效', () => {
    const materials = readFileSync(join(frontendRoot, 'gaea/appearance/materials.css'), 'utf8')
    expect(materials).toContain('@media (prefers-reduced-transparency: reduce) {\n  :root {')
    expect(materials).not.toContain(':root:not([data-gaea-surface])')
    expect(materials).toContain('--gaea-shell-trigger-filter: none')
    expect(materials).toContain('--gaea-shell-popover-filter: none')
  })

  it('顶栏配色入口归上游 Switcher（conversation.session.header.utilities 槽）', () => {
    const layout = readFileSync(join(frontendRoot, 'layouts/MainLayout.tsx'), 'utf8')
    expect(layout).toContain('<BloomTopBarSwitcher />')
    expect(layout).not.toContain('ThemeMenuTrigger')
    expect(layout).not.toContain('BloomStardust')
  })
})
