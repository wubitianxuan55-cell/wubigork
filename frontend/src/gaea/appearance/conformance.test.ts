import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const sourceRoot = resolve(__dirname, '../..')
const repoFrontend = resolve(sourceRoot, '..')

function sourceFiles(root: string, out: string[] = []): string[] {
  for (const entry of readdirSync(root)) {
    const absolute = join(root, entry)
    if (statSync(absolute).isDirectory()) {
      if (entry === 'node_modules' || entry === 'dist') continue
      // 上游 vendor 的样式不归 gaea 设计系统管：外观契约只约束自研 CSS
      //（dsh-context contextui/vendor 与 dsh-genui genui/vendor 两棵同待遇）。
      if (entry === 'vendor') continue
      sourceFiles(absolute, out)
    } else if (['.css', '.ts', '.tsx'].includes(extname(entry)) && !entry.includes('.test.')) {
      out.push(absolute)
    }
  }
  return out
}

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, '')
}

describe('iOS 26 continuous-corner appearance contract', () => {
  it('loads the continuous corner and interaction layers globally', () => {
    const main = readFileSync(join(sourceRoot, 'main.tsx'), 'utf8')
    expect(main).toContain("import './gaea/appearance/corner-shape.css'")
    expect(main).toContain("import './gaea/appearance/ios-motion.css'")
  })

  it('uses superellipse(1.5) behind a support guard and leaves no round opt-outs', () => {
    const shape = readFileSync(join(sourceRoot, 'gaea/appearance/corner-shape.css'), 'utf8')
    expect(shape).toContain('@supports (corner-shape: superellipse(1.5))')
    expect(shape).toContain('--gaea-corner-shape: superellipse(1.5)')
    expect(shape).toContain('corner-shape: var(--gaea-corner-shape)')

    const optOuts = sourceFiles(sourceRoot).filter((file) => {
      if (file.endsWith('corner-shape.css')) return false
      return /corner-shape\s*:\s*round|cornerShape\s*:\s*['"]round['"]/i.test(
        withoutComments(readFileSync(file, 'utf8')),
      )
    })
    expect(optOuts.map((file) => relative(repoFrontend, file))).toEqual([])
  })

  it('keeps literal corner radii inside the surface scale', () => {
    const oversized: string[] = []
    for (const file of sourceFiles(sourceRoot)) {
      const source = withoutComments(readFileSync(file, 'utf8'))
      const cssValues = [...source.matchAll(/border-radius\s*:\s*([^;]+);/gi)].map((match) => match[1])
      const inlineValues = [...source.matchAll(/borderRadius\s*:\s*(\d+)/g)].map((match) => `${match[1]}px`)
      for (const value of [...cssValues, ...inlineValues]) {
        for (const px of value.matchAll(/(\d+(?:\.\d+)?)px/g)) {
          if (Number.parseFloat(px[1]) > 20) {
            oversized.push(`${relative(repoFrontend, file)}: ${value.trim()}`)
          }
        }
      }
    }
    expect(oversized).toEqual([])
  })

  it('does not leave true-circle control shapes', () => {
    const control = /avatar|dot|switch|knob|handle|thumb|radio|button|send/i
    const trueRound = /border-radius\s*:\s*(?:50%|100%|(?:99|999)px)/i
    const violations: string[] = []

    for (const file of sourceFiles(sourceRoot)) {
      const source = withoutComments(readFileSync(file, 'utf8'))
      if (file.endsWith('.css')) {
        for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
          if (control.test(match[1]) && trueRound.test(match[2])) {
            violations.push(`${relative(repoFrontend, file)}: ${match[1].trim()}`)
          }
        }
      } else if (/borderRadius\s*:\s*['"](?:50%|100%)['"]/.test(source)) {
        violations.push(`${relative(repoFrontend, file)}: inline true-round control`)
      }
    }

    expect(violations).toEqual([])
  })

  it('keeps primary rail items square inside the fixed rail', () => {
    const foundation = readFileSync(join(sourceRoot, 'v3/foundation.css'), 'utf8')
    const railItem = foundation.match(/\.v3-rail-item\s*\{([\s\S]*?)\}/)?.[1] ?? ''
    expect(railItem).toContain('width: 100%')
    expect(railItem).toContain('height: auto')
    expect(railItem).toContain('aspect-ratio: 1')
  })

  it('extends soft Liquid Glass into content cards while keeping a standard default', () => {
    const materials = readFileSync(join(sourceRoot, 'gaea/appearance/materials.css'), 'utf8')
    const components = readFileSync(join(sourceRoot, 'gaea/appearance/components.css'), 'utf8')
    const index = readFileSync(join(sourceRoot, 'index.css'), 'utf8')

    expect(materials).toContain('--gaea-content-fill:')
    expect(materials).toContain('--gaea-content-filter:')
    expect(materials).toContain('--gaea-content-fill: var(--gaea-material-fill)')
    expect(materials).toContain('--gaea-content-filter: var(--gaea-material-filter)')
    expect(components).toContain('background-color: var(--gaea-content-fill) !important')
    expect(components).toContain('backdrop-filter: var(--gaea-content-filter) !important')
    expect(index).toContain('var(--gaea-shell-popover-filter, blur(24px) saturate(150%))')
  })

  it('uses short, transform-only press feedback with reduced-motion fallbacks', () => {
    const motion = readFileSync(join(sourceRoot, 'gaea/appearance/ios-motion.css'), 'utf8')
    expect(motion).toContain('--gaea-motion-fast: 100ms')
    expect(motion).toContain('--gaea-motion-base: 160ms')
    expect(motion).toContain('--gaea-motion-slow: 220ms')
    expect(motion).toContain('--gaea-motion-exit: 120ms')
    expect(motion).toContain('transform: scale(var(--gaea-press-scale))')
    expect(motion).toContain('@keyframes gaea-spring-in')
    expect(motion).toContain('.v3-rail-item:hover .v3-rail-icon')
    expect(motion).toContain('.settings-nav-item:hover .settings-nav-item__icon')
    expect(motion).toContain('.settings-panel-tabs__tab.is-active .settings-panel-tabs__icon')
    expect(motion).toContain('.ant-switch .ant-switch-handle')
    expect(motion).toContain('.ant-segmented-thumb')
    expect(motion).toContain('@media (prefers-reduced-motion: reduce)')
    expect(motion).toContain(':root.gaea-raf-degraded')
  })

  it('follows the Bloom 0.30.1 three-tier material recipes', () => {
    const materials = readFileSync(join(sourceRoot, 'gaea/appearance/materials.css'), 'utf8')
    const index = readFileSync(join(sourceRoot, 'index.css'), 'utf8')

    // Frosted: 58% pane, 24/22px haze, a single top highlight plus an 8/24/-18 shadow.
    expect(materials).toContain('--gaea-glass-blur: 24px;')
    expect(materials).toContain('--gaea-glass-blur: 22px;')
    expect(materials).toContain('--gaea-material-filter: blur(var(--gaea-glass-blur)) saturate(1.15);')
    expect(materials).toContain('0 8px 24px -18px')

    // Matte: 38% pane with grain, 7% ink top edge and a 4/14/-10 shadow.
    expect(materials).toContain('--gaea-material-fill: color-mix(in srgb, var(--gaea-surface-base) 38%, transparent);')
    expect(materials).toContain('0 4px 14px -10px')
    expect(materials).toContain('var(--gaea-grain-light)')

    // Floating surfaces: frosted 86%, matte 78%; liquid uses a near-opaque gradient.
    expect(materials).toContain('--gaea-shell-popover-fill: color-mix(in srgb, var(--gaea-surface-base) 86%, transparent);')
    expect(materials).toContain('--gaea-shell-popover-fill: color-mix(in srgb, var(--gaea-surface-base) 78%, transparent);')
    expect(materials.match(/--gaea-shell-popover-image: linear-gradient/g)?.length).toBe(2)
    expect(materials.match(/--gaea-shell-popover-image: none;/g)?.length).toBeGreaterThanOrEqual(3)

    // Shared selection, scrollbar and popover image consume the upstream recipes.
    expect(index).toContain('background: color-mix(in oklch, var(--gaea-accent) 78%, transparent);')
    expect(index).toContain('color-mix(in oklch, var(--gaea-accent) 70%, transparent)')
    expect(index).toContain('color-mix(in oklch, var(--gaea-accent) 45%, transparent)')
    expect(index).toContain('var(--gaea-shell-popover-image, var(--gaea-shell-sheen, none))')
    expect(index).toContain('accent-color: var(--gaea-accent);')

    const components = readFileSync(join(sourceRoot, 'gaea/appearance/components.css'), 'utf8')
    expect(components).toContain(':is(.chat-composer.gaea-glass-shell, .office-composer-card)')
    expect(components).toContain('@keyframes gaea-typing-sweep')
    expect(components).toContain('@keyframes gaea-typing-breath')
    expect(components).toContain('[data-gaea-running="true"]')
    expect(components).toContain(':has(.chat-composer-running)')
    expect(components).toContain('@keyframes gaea-ring-breathe')
  })
})
