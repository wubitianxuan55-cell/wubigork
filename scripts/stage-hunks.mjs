// stage-hunks.mjs — stage ONLY the selected hunks of one file, by hunk number in
// `git diff -U3` order, leaving the other in-flight hunks of a parallel session
// in the working tree. For when two sessions edit the same notes file
// (progress.md, the shell manual, ...) and a commit must carry only its own.
//   node scripts/stage-hunks.mjs docs/gaea-mobile-shell-build.md 1,2,5
//   node scripts/stage-hunks.mjs docs/gaea-mobile-shell-build.md        (list hunks only)
// The patch is applied to the index with --recount, so dropped hunks do not
// matter. When both sessions prepend to the same spot the diff merges into ONE
// hunk and there is nothing to select: build the blob instead —
//   git show HEAD:<file> > head.md ; <prepend your section> ; sha=$(git hash-object -w out.md)
//   git update-index --cacheinfo 100644,$sha,<file>
import { execFileSync, spawnSync } from 'node:child_process'

const [file, keepArg] = process.argv.slice(2)
if (!file) {
  console.error('usage: node scripts/stage-hunks.mjs <file> [<hunk>,<hunk>...]')
  process.exit(2)
}
const big = { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
const diff = execFileSync('git', ['diff', '-U3', '--', file], big)
const lines = diff.split('\n')
const first = lines.findIndex((l) => l.startsWith('@@'))
if (first < 0) { console.log('no unstaged hunks in ' + file); process.exit(0) }
const header = lines.slice(0, first)
const hunks = []
let current = null
for (const l of lines.slice(first)) {
  if (l.startsWith('@@')) { current = [l]; hunks.push(current) } else if (current) { current.push(l) }
}

const changed = (hunk) => hunk.slice(1).filter((l) => l.startsWith('+') || l.startsWith('-')).map((l) => l.slice(1, 81))
if (!keepArg) {
  hunks.forEach((hunk, i) => {
    console.log(`--- hunk ${i + 1}: ${hunk[0]}`)
    for (const l of changed(hunk).slice(0, 6)) console.log('    ' + l)
  })
  console.log(`${hunks.length} hunk(s) in ${file}`)
  process.exit(0)
}

const keep = new Set(String(keepArg).split(',').map(Number))
let out = header.join('\n') + '\n'
let n = 0
hunks.forEach((hunk, idx) => {
  if (!keep.has(idx + 1)) return
  n++
  let body = hunk
  while (body.length > 0 && body[body.length - 1] === '') body = body.slice(0, -1)
  out += body.join('\n') + '\n'
})
if (n === 0) { console.error('no hunk selected: ' + keepArg); process.exit(2) }
const applied = spawnSync('git', ['apply', '--cached', '--recount', '-'], { input: out, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
process.stdout.write(applied.stdout || '')
process.stderr.write(applied.stderr || '')
console.log(`staged ${n} of ${hunks.length} hunk(s) of ${file} (apply exit ${applied.status})`)
process.exit(applied.status === null ? 1 : applied.status)
