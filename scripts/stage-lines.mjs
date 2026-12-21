// stage-lines.mjs — stage ONLY the changed lines that contain a needle, on top
// of HEAD's version of the file; every other in-flight change of a parallel
// session stays in the working tree. The line-level sibling of stage-hunks.mjs:
// for when both sessions edit the SAME hunk (a section inserted right behind
// your own), so there is no hunk to select.
//   node scripts/stage-lines.mjs .gaea/progress.md ToDesk 13094          (stage)
//   node scripts/stage-lines.mjs .gaea/progress.md ToDesk --dry           (list only)
//   node scripts/stage-lines.mjs notes.md --needles-file needles.txt      (UTF-8, one per line;
//                                                                          for needles the shell mangles)
// A new line is staged when it contains any needle. A modified line is staged
// when its replacement contains one. Deletions are never staged. Inside a
// replace block, old and new lines are paired by mutual similarity (prefix +
// suffix) so a rewritten line is told apart from lines added next to it.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const [file, ...rest] = process.argv.slice(2)
if (!file) {
  console.error('usage: node scripts/stage-lines.mjs <file> <needle> [needle ...] [--dry]')
  console.error('       node scripts/stage-lines.mjs <file> --needles-file <utf8-file> [--dry]')
  process.exit(2)
}
const needles = []
let dry = false
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--dry') dry = true
  else if (rest[i] === '--needles-file') needles.push(...readFileSync(rest[++i], 'utf8').split(/\r?\n/).filter(Boolean))
  else needles.push(rest[i])
}
if (needles.length === 0) {
  console.error('no needle given')
  process.exit(2)
}

const big = { maxBuffer: 256 * 1024 * 1024 }
const git = (args, input) => execFileSync('git', args, { ...big, input })
const toLines = (buf) => {
  const all = buf.toString('utf8').split('\n')
  const trailing = all[all.length - 1] === ''
  if (trailing) all.pop()
  return { lines: all, trailing }
}

let head
try {
  head = toLines(git(['show', 'HEAD:' + file]))
} catch {
  head = { lines: [], trailing: true }
}

// Zero-context hunks from git's own diff: no line matching to implement here.
const hunks = []
let current = null
for (const l of git(['diff', '-U0', '--no-color', '--no-ext-diff', '--', file]).toString('utf8').split('\n')) {
  const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l)
  if (m) {
    current = { at: +m[1], oldCount: m[2] === undefined ? 1 : +m[2], old: [], add: [] }
    hunks.push(current)
  } else if (current && l.startsWith('-')) current.old.push(l.slice(1))
  else if (current && l.startsWith('+')) current.add.push(l.slice(1))
}
if (hunks.length === 0) { console.log('no unstaged changes in ' + file); process.exit(0) }

const hit = (l) => needles.some((n) => l.includes(n))
const show = (l) => l.length > 96 ? l.slice(0, 96) + '…' : l
const similarity = (a, b) => {
  const n = Math.min(a.length, b.length)
  let p = 0
  while (p < n && a[p] === b[p]) p++
  let s = 0
  while (s < n - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++
  return (p + s) / Math.max(a.length, b.length, 1)
}
// pairs[j] = index of the old line that new line j rewrites, -1 when it is an addition
const pair = (old, add) => {
  const pairs = new Array(add.length).fill(-1)
  const taken = new Set()
  const cands = []
  old.forEach((o, i) => add.forEach((a, j) => {
    const s = similarity(o, a)
    // below this a line counts as added, not rewritten: check `git diff --cached`
    // for a leftover old line when a needle line was rewritten almost entirely
    if (s >= 0.2) cands.push([s, i, j])
  }))
  cands.sort((x, y) => y[0] - x[0])
  for (const [, i, j] of cands) {
    if (taken.has(i) || pairs[j] >= 0) continue
    pairs[j] = i
    taken.add(i)
  }
  return { pairs, taken }
}

const out = []
const staged = []
const skipped = []
const kept = []
let pos = 1 // 1-based number of the next HEAD line not yet copied
for (const h of hunks) {
  for (; pos < (h.oldCount === 0 ? h.at + 1 : h.at); pos++) out.push(head.lines[pos - 1])
  const { pairs, taken } = pair(h.old, h.add)
  const emit = (l) => {
    if (hit(l)) { out.push(l); staged.push(l) } else skipped.push(l)
  }
  h.add.forEach((l, j) => {
    // a deleted line keeps its place: just before the next line paired behind it
    for (let i = h.at; i < h.at + (pairs[j] < 0 ? h.oldCount : pairs[j]); i++) {
      if (taken.has(i - h.at) || kept.includes(i)) continue
      out.push(head.lines[i - 1])
      kept.push(i)
    }
    if (pairs[j] < 0) { emit(l); return }
    if (hit(l)) { out.push(l); staged.push(l) } else { out.push(h.old[pairs[j]]); skipped.push(l) }
  })
  for (let i = h.at; i < h.at + h.oldCount; i++) {
    if (taken.has(i - h.at) || kept.includes(i)) continue
    out.push(head.lines[i - 1])
    kept.push(i)
  }
  pos += h.oldCount
}
for (; pos <= head.lines.length; pos++) out.push(head.lines[pos - 1])

console.log(`${staged.length} line(s) match, ${skipped.length} changed line(s) left unstaged, ${kept.length} deleted line(s) kept`)
for (const l of staged) console.log('  + ' + show(l))
if (staged.length === 0) { console.log('nothing staged'); process.exit(1) }
if (dry) { console.log('(dry run — nothing staged)'); process.exit(0) }

const text = out.join('\n') + (out.length && head.trailing ? '\n' : '')
let mode = '100644'
try {
  mode = execFileSync('git', ['ls-files', '-s', '--', file], big).toString('utf8').split(' ')[0] || mode
} catch {
  // not tracked yet: a new file is staged as plain 100644
}
const sha = git(['hash-object', '-w', '--stdin'], text).toString('utf8').trim()
git(['update-index', '--cacheinfo', `${mode},${sha},${file}`])
console.log(`staged ${staged.length} line(s) of ${file} (blob ${sha.slice(0, 10)})`)
