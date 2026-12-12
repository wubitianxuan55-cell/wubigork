// Build the gaea-cost-sidecar exe: go vet + go build → runtime/bin/.
// Part of the standard verification chain (AGENTS.md 构建与验证).
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const out = join(root, 'runtime', 'bin', 'gaea-cost-sidecar.exe')
const go = (args, cwd) => {
  const r = spawnSync('go', args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

go(['vet', './...'], join(root, 'sidecar'))
go(['build', '-trimpath', '-o', out, '.'], join(root, 'sidecar'))
console.log('gaea-cost-sidecar built:', out)
