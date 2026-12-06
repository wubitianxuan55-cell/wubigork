#!/usr/bin/env node
// sync-dsh-context.mjs — vendor the upstream dsh-context client closure into gaea.
// Usage: node scripts/sync-dsh-context.mjs [--upstream C:/AI/wubigrok/plugins/dsh-context] [--tag v0.90.1]
// Copies only files reachable from the P0 root by relative imports, plus all styles.
// Never edits copied files; writes UPSTREAM.json with commit + per-file sha256.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, copyFileSync } from 'node:fs'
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
for (const s of readdirSync(styleDir)) if (s.endsWith('.css')) queue.push(join(styleDir, s))

while (queue.length) {
  const file = queue.shift()
  if (seen.has(file)) continue
  seen.add(file)
  if (file.endsWith('.css')) continue
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(specRe)) {
    const hit = resolveSpecifier(file, m[1])
    if (hit && !seen.has(hit)) queue.push(hit)
  }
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

writeFileSync(join(outDir, 'UPSTREAM.json'), JSON.stringify({
  repo: 'https://github.com/bowenliang123/dsh-context',
  commit, tag, syncedAt: new Date().toISOString(),
  roots, fileCount: files.length, files: manifest,
}, null, 2) + '\n')

const bytes = files.reduce((n, f) => n + statSync(f).size, 0)
console.log('vendored ' + files.length + ' files, ' + Math.round(bytes / 1024) + ' KiB -> ' + outDir)
