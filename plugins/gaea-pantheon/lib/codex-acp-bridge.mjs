// Pantheon preset bridge: run the installed @agentclientprotocol/codex-acp
// against the machine's Codex CLI binary instead of the adapter's bundled copy.
//
// Why: on this Windows host the bundled Codex app-server cannot contact the
// installed app's sandbox provisioning service. The system Codex binary can
// run its own tools, but only when the ACP session is allowed to use its
// full-access mode. Pantheon therefore keeps approval_policy=never here and
// exposes the risk explicitly in the preset name/documentation; callers that
// need a stricter policy should override this bridge instead of silently
// pretending tools ran.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

function mergeCodexConfig() {
  let current = {}
  if (process.env.CODEX_CONFIG) {
    try {
      const parsed = JSON.parse(process.env.CODEX_CONFIG)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) current = parsed
    } catch {
      // Invalid external config is ignored only for the fields this bridge owns.
    }
  }
  process.env.CODEX_CONFIG = JSON.stringify({
    ...current,
    approval_policy: current.approval_policy ?? 'never',
  })
}

function findSystemCodex() {
  const explicit = String(process.env.GAEA_PANTHEON_CODEX_BIN || '').trim()
  if (explicit && existsSync(explicit)) return explicit
  const roaming = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming')
  const npmBinary = join(
    roaming,
    'npm',
    'node_modules',
    '@openai',
    'codex',
    'node_modules',
    '@openai',
    'codex-win32-x64',
    'vendor',
    'x86_64-pc-windows-msvc',
    'bin',
    'codex.exe',
  )
  if (existsSync(npmBinary)) return npmBinary
  return 'codex.exe'
}

const dshHome = String(process.env.DSH_HOME || '').trim() || join(process.cwd(), 'home')
const adapterEntry = String(process.env.GAEA_CODEX_ACP_ENTRY || '').trim()
  || join(dshHome, 'profiles', 'web', 'node_modules', '@agentclientprotocol', 'codex-acp', 'dist', 'index.js')
if (!existsSync(adapterEntry)) throw new Error('codex-acp adapter entry not found: ' + adapterEntry)
if (!process.env.CODEX_PATH) process.env.CODEX_PATH = findSystemCodex()
mergeCodexConfig()
await import(pathToFileURL(adapterEntry).href)
