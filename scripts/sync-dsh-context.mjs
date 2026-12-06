#!/usr/bin/env node
// sync-dsh-context.mjs — vendor the upstream dsh-context client closure into gaea.
// Usage: node scripts/sync-dsh-context.mjs [--upstream C:/AI/wubigrok/plugins/dsh-context] [--tag v0.90.1]
// Copies only files reachable from the P0 root by relative imports, plus the stylesheets that
// closure (or gaea's contextui seam layer) actually uses; generates contextui/vendorStyles.ts.
// Never edits copied files; writes UPSTREAM.json with commit + per-file sha256.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, copyFileSync, unlinkSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

const args = process.argv.slice(2)
function arg(name, fallback) {
  const i = args.indexOf('--' + name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const upstream = resolve(arg('upstream', 'C:/AI/wubigrok/plugins/dsh-context'))
const outDir = resolve(arg('out', 'frontend/src/gaea/contextui/vendor'))
const roots = [
  'src/client/components/contextView.tsx',
  'src/client/components/overviewPanel.tsx',
  'src/client/components/fleetView.tsx',
]

const srcRoot = join(upstream, 'src')
const styleDir = join(srcRoot, 'client', 'styles')

const specRe = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g

function stripExt(p) { return p.replace(/\.(tsx?|mts|cts|jsx?)$/, '') }

function resolveSpecifier(fromFile, spec) {
  if (!spec.startsWith('.')) return null
  const base = resolve(dirname(fromFile), spec)
  const candidates = [base, base + '.ts', base + '.tsx', base + '.css', join(base, 'index.ts'), join(base, 'index.tsx')]
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

const seen = new Set()
const queue = roots.map(r => join(upstream, r))
const closureText = []

while (queue.length) {
  const file = queue.shift()
  if (seen.has(file)) continue
  seen.add(file)
  if (file.endsWith('.css')) continue
  const text = readFileSync(file, 'utf8')
  closureText.push(text)
  for (const m of text.matchAll(specRe)) {
    const hit = resolveSpecifier(file, m[1])
    if (hit && !seen.has(hit)) queue.push(hit)
  }
}

// ── Styles: copy only what is used ─────────────────────────────────────────────
// Upstream ships one stylesheet per component, and some belong to components gaea does not
// mount (contextPanel, settingsCard, contextJump). A stylesheet is vendored when the classes
// under its dominant prefix (first two hyphen segments) include at least one that appears as a
// whole word in the closure sources or in gaea's contextui seam layer. Stylesheets without
// class selectors (the Tailwind build) are always kept. A stylesheet a vendored component
// imports directly is part of the import closure and kept regardless.
function collectSource(dir, acc) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (!statSync(p).isFile()) continue
    if (!/\.(ts|tsx)$/.test(name) || /\.test\.(ts|tsx)$/.test(name) || name.endsWith('.d.ts')) continue
    acc.push(readFileSync(p, 'utf8'))
  }
}
const seamText = []
for (const sub of ['adapter', 'mount', 'shim']) {
  const dir = join(outDir, '..', sub)
  if (existsSync(dir)) collectSource(dir, seamText)
}
const corpus = closureText.concat(seamText).join('\n')

function hasToken(token) {
  let i = corpus.indexOf(token)
  while (i >= 0) {
    const before = corpus[i - 1] || ''
    const after = corpus[i + token.length] || ''
    if (!/[A-Za-z0-9_-]/.test(before) && !/[A-Za-z0-9_-]/.test(after)) return true
    i = corpus.indexOf(token, i + 1)
  }
  return false
}
const classPrefix = cls => { const parts = cls.split('-'); return parts.length > 2 ? parts.slice(0, 2).join('-') : cls }

function styleVerdict(cssPath) {
  const css = readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ')
  const classes = new Set([...css.matchAll(/\.(-?[_a-zA-Z][-_a-zA-Z0-9]*)/g)].map(m => m[1]))
  if (!classes.size) return { used: true, why: 'no class selectors' }
  const byPrefix = new Map()
  for (const c of classes) {
    const p = classPrefix(c)
    if (!byPrefix.has(p)) byPrefix.set(p, [])
    byPrefix.get(p).push(c)
  }
  const [top] = [...byPrefix].sort((a, b) => b[1].length - a[1].length)
  const hit = top[1].find(c => hasToken(c))
  return { used: !!hit, why: `${top[0]} (${top[1].length} classes, ${hit ? 'e.g. ' + hit : 'none in use'})` }
}

const styles = readdirSync(styleDir).filter(s => s.endsWith('.css')).sort()
const skipped = []
for (const s of styles) {
  const file = join(styleDir, s)
  if (seen.has(file)) continue // imported by a vendored component itself
  const verdict = styleVerdict(file)
  if (verdict.used) queue.push(file)
  else skipped.push(`${s}: ${verdict.why}`)
}
while (queue.length) {
  const file = queue.shift()
  if (seen.has(file)) continue
  seen.add(file)
}

const files = [...seen].sort()
const manifest = {}
for (const file of files) {
  const rel = relative(upstream, file).split(sep).join('/')
  const dest = join(outDir, rel)
  mkdirSync(dirname(dest), { recursive: true })
  if (/\.(ts|tsx)$/.test(file)) {
    // Vendored third-party code is not type-checked: upstream ships built by tsdown
    // and is not strict-clean. gaea type-checks the adapter boundary instead.
    let text = readFileSync(file, 'utf8')
    if (rel.endsWith('src/client/route.ts')) {
      // Route transport patch (documented in contextui/README): the DSH plugin's
      // HTTP routes do not exist inside gaea, so POSTs go through an installed bridge.
      text = text.replace('return fetch(route, {', 'return ((globalThis as any).__gaeaRouteFetch ?? fetch)(route, {')
    }
    writeFileSync(dest, '// @ts-nocheck (vendored dsh-context; see UPSTREAM.json)\n' + text)
  } else {
    copyFileSync(file, dest)
  }
  manifest[rel] = createHash('sha256').update(readFileSync(file)).digest('hex')
}

for (const name of ['LICENSE', 'icon.svg']) {
  const p = join(upstream, name)
  if (existsSync(p)) copyFileSync(p, join(outDir, name))
}

let commit = ''
let tag = arg('tag', '')
try {
  commit = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  if (!tag) tag = execFileSync('git', ['-C', upstream, 'describe', '--tags', '--abbrev=0'], { encoding: 'utf8' }).trim()
} catch {}

// Styles an earlier sync copied but the rule above no longer keeps are removed from vendor/.
const removed = []
try {
  const prev = JSON.parse(readFileSync(join(outDir, 'UPSTREAM.json'), 'utf8'))
  for (const rel of Object.keys(prev.files || {})) {
    if (!/^src\/client\/styles\/[^/]+\.css$/.test(rel) || seen.has(join(upstream, rel))) continue
    const stale = join(outDir, rel)
    if (existsSync(stale)) { unlinkSync(stale); removed.push(rel.slice('src/client/styles/'.length)) }
  }
} catch { /* first sync: nothing to prune */ }

writeFileSync(join(outDir, 'UPSTREAM.json'), JSON.stringify({
  repo: 'https://github.com/bowenliang123/dsh-context',
  commit, tag, syncedAt: new Date().toISOString(),
  roots, fileCount: files.length, files: manifest,
}, null, 2) + '\n')

// ── vendorStyles.ts: the single import surface, generated from the vendored stylesheet list ──
// Cascade order is fixed: the Tailwind layer first, then the order the hand-written file had.
// Several upstream files redefine the same selectors (`.lc-card-title`), so reordering them
// changes rendering. A stylesheet unknown to this list is appended and reported.
const STYLE_ORDER = [
  'tailwind.css', 'base.css', 'stats.css', 'timelineChart.css', 'timelineMilestone.css',
  'stackedBar.css', 'browser.css', 'events.css', 'fileCard.css', 'requestDetail.css',
  'detailSections.css', 'commandPanel.css', 'agentGraph.css', 'recom.css', 'modal.css',
  'attachments.css', 'dateRange.css', 'overview.css', 'fleet.css', 'pulse.css',
]
const vendored = files
  .map(f => relative(upstream, f).split(sep).join('/'))
  .filter(r => /^src\/client\/styles\/[^/]+\.css$/.test(r))
  .map(r => r.slice('src/client/styles/'.length))
const unknown = vendored.filter(s => !STYLE_ORDER.includes(s)).sort()
const styleList = STYLE_ORDER.filter(s => vendored.includes(s)).concat(unknown)
writeFileSync(join(outDir, '..', 'vendorStyles.ts'), [
  '// Single import surface for every vendored dsh-context stylesheet — generated by',
  '// scripts/sync-dsh-context.mjs, do not edit by hand.',
  '// Both mounts import this so a tab renders correctly no matter which one loaded first.',
  ...styleList.map(s => `import './vendor/src/client/styles/${s}'`),
  "import './dswTokens.css'",
  '',
].join('\n'))

const bytes = files.reduce((n, f) => n + statSync(f).size, 0)
console.log('vendored ' + files.length + ' files, ' + Math.round(bytes / 1024) + ' KiB -> ' + outDir)
if (skipped.length) console.log('stylesheets not vendored (none of their classes in use):\n  ' + skipped.join('\n  '))
if (removed.length) console.log('stale stylesheets removed from vendor/: ' + removed.join(', '))
if (unknown.length) console.log('NEW stylesheets appended to vendorStyles.ts — check their cascade position: ' + unknown.join(', '))
console.log('vendorStyles.ts regenerated (' + styleList.length + ' stylesheets)')
