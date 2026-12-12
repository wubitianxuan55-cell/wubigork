// The active bundle is a surgical fork of the official ui-sidebar build. The
// TypeScript spike in client/index.tsx is reference-only; never let it
// overwrite lib/client.js with a different shell.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const script = join(root, '..', '..', 'scripts', 'fork-sidebar.mjs')
const result = spawnSync(process.execPath, [script], { stdio: 'inherit' })
if (result.error) throw result.error
process.exit(result.status ?? 1)
