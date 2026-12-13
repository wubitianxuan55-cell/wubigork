// Build sidecar exes: go vet + go build → runtime/bin/.
//   gaea-cost-sidecar.exe     造价域（根 main）
//   gaea-proposal-sidecar.exe 方案域（cmd/gaea-proposal，M3.1）
//   gaea-wenxue-sidecar.exe   文学域（cmd/gaea-wenxue，M4.1）
// Part of the standard verification chain (AGENTS.md 构建与验证).
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const out = join(root, 'runtime', 'bin')
const go = (args, cwd) => {
  const r = spawnSync('go', args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

go(['vet', './...'], join(root, 'sidecar'))
go(['build', '-trimpath', '-o', join(out, 'gaea-cost-sidecar.exe'), '.'], join(root, 'sidecar'))
go(['build', '-trimpath', '-o', join(out, 'gaea-proposal-sidecar.exe'), './cmd/gaea-proposal'], join(root, 'sidecar'))
go(['build', '-trimpath', '-o', join(out, 'gaea-wenxue-sidecar.exe'), './cmd/gaea-wenxue'], join(root, 'sidecar'))
console.log('gaea-cost-sidecar + gaea-proposal-sidecar + gaea-wenxue-sidecar built:', out)
