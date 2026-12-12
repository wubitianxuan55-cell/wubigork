// Scan the forked bundle for unterminated string literals (raw newline while
// a quote is open), skipping escape pairs. Reports the first three hits with
// surrounding context so the invalid token can be fixed surgically.
import { readFileSync } from 'node:fs'

const s = readFileSync('C:/AI/Gaea/plugins/gaea-sidebar/lib/client.js', 'utf8')
let inS = null
const res = []
for (let i = 0; i < s.length; i++) {
  const c = s[i]
  if (inS) {
    if (c === '\\') { i++; continue }
    if (c === inS) { inS = null; continue }
    if (c === '\n') { res.push([i, s.slice(Math.max(0, i - 100), i + 30)]); inS = null }
  } else if (c === '"' || c === '`' || c === "'") inS = c
}
console.log('unterminated strings:', res.length)
res.slice(0, 3).forEach(r => console.log('--- at', r[0], ':', JSON.stringify(r[1])))
