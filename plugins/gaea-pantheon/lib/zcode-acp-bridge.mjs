// Pantheon preset bridge for ZCode's native app-server through the Apache-2.0
// zcode-acp-server package. The Session remains a real DSH Child Session; ZCode
// keeps its own Native Session id, model catalog and tools behind ACP.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const local = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
const zcodeBin = String(process.env.GAEA_PANTHEON_ZCODE_BIN || '').trim()
  || join(local, 'Programs', 'ZCode', 'resources', 'glm', 'zcode.cjs')
const entry = String(process.env.GAEA_PANTHEON_ZCODE_ACP_BIN || '').trim()
  || fileURLToPath(new URL('../../../node_modules/zcode-acp-server/dist/cli.js', import.meta.url))
if (!existsSync(zcodeBin)) throw new Error('ZCode desktop zcode.cjs not found: ' + zcodeBin)
if (!existsSync(entry)) throw new Error('zcode-acp-server entry not found: ' + entry)

const disallowed = new Set(String(process.env.ZCODE_DISALLOWED_TOOLS || '').split(/[,\s]+/).filter(Boolean))
disallowed.add('Agent')
disallowed.add('Workflow')
Object.assign(process.env, {
  ZCODE_ACP_RUNTIME: 'node',
  ZCODE_ACP_COMPILE: '0',
  ZCODE_ACP_PIN_DEFAULT_MODEL: '1',
  // 2026-12-18 用户令「zcode 取消 plan 模式」：yolo 是桥的默认档（不受限），
  // 显式钉死以免桌面用户配置里的 session.mode 把席位带回 plan。
  ZCODE_ACP_MODE: 'yolo',
  ZCODE_ACP_SHOW_COMPLETION_STATUS: '0',
  ZCODE_ACP_DEBUG: process.env.GAEA_PANTHEON_ZCODE_DEBUG || '0',
  ZCODE_ACP_LANG: 'zh',
  ZCODE_BIN: zcodeBin,
  ZCODE_NODE: process.execPath,
  ZCODE_DISALLOWED_TOOLS: [...disallowed].join(' '),
})
const explicitHome = String(process.env.GAEA_PANTHEON_ZCODE_HOME || '').trim()
if (explicitHome) process.env.ZCODE_HOME = explicitHome
delete process.env.ZCODE_BASE_URL
delete process.env.ZCODE_PROVIDER
delete process.env.ZCODE_MODEL
// zcode-acp-server's CLI only auto-starts when argv[1] names its own entry.
// This bridge is argv[1] for the spawned Node process, so hand the real CLI
// path to the module before importing it.
process.argv[1] = entry
await import(pathToFileURL(entry).href)
