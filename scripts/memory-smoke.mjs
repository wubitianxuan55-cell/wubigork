// 记忆插件（dsh-nebula-memory 2.11.5 + nebula-memory-mcp 1.4.6，2026-12-13）接线冒烟。
// 全程临时目录 + 临时端口，不碰真实库（home/memory-nebula-data）、不碰真实端口 8899。
// 三段：A 补丁与四处接线在位；B MCP stdio 真进程（initialize/tools/remember/recall/
// namespace 隔离/stats）；C 面板服务 healthz + 首口复用幂等。
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PROFILE = path.join(ROOT, 'home', 'profiles', 'web')
const PLUGIN_DIR = path.join(PROFILE, 'node_modules', 'dsh-nebula-memory')
const MCP_DIR = path.join(PROFILE, 'node_modules', 'nebula-memory-mcp')
const NODE = 'C:/AI/Gaea/runtime/node-v24.24.0-win-x64/node.exe'

let pass = 0
let fail = 0
const ok = (cond, label, detail = '') => {
  if (cond) { pass += 1; console.log(`  ✅ ${label}${detail ? '  → ' + detail : ''}`) }
  else { fail += 1; console.log(`  ❌ ${label}${detail ? '  → ' + detail : ''}`) }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gaea-memory-smoke-'))

// ── A. 补丁与接线在位 ──
console.log('\n[A] 补丁与四处接线')
const clientSrc = fs.readFileSync(path.join(PLUGIN_DIR, 'client.js'), 'utf8')
const hostSrc = fs.readFileSync(path.join(PLUGIN_DIR, 'index.js'), 'utf8')
ok(clientSrc.includes('const PORTS = [8899, ...'), 'client 半边补丁在位（先探 8899 再回退默认段）')
ok(hostSrc.includes('ports.slice(0, 1)'), 'host 半边补丁在位（ensure 只认配置口）')
const homeCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'home', 'memory-nebula.json'), 'utf8'))
ok(homeCfg.port === 8899, 'home/memory-nebula.json 钉 8899（探测段内、别家段外）', JSON.stringify(homeCfg))
ok(fs.existsSync(path.join(PLUGIN_DIR, 'index.js')) && fs.existsSync(path.join(MCP_DIR, 'mcp-server.mjs')),
  '两个包落位 node_modules 根', 'dsh-nebula-memory + nebula-memory-mcp')

// ── B. MCP stdio 真进程 ──
console.log('\n[B] MCP stdio（临时库 + NEBULA_DEFAULT_NAMESPACE=cost）')
const mcpData = path.join(tmp, 'mcp-data')
const mcp = spawn(NODE, [path.join(MCP_DIR, 'mcp-server.mjs')], {
  env: {
    ...process.env,
    NEBULA_DATA_DIR: mcpData,
    NEBULA_DEFAULT_NAMESPACE: 'cost',
    NEBULA_WATCH_EXTERNAL_WRITES: '1',
  },
  stdio: ['pipe', 'pipe', 'pipe'],
})
const stderrBuf = []
mcp.stderr.on('data', (d) => stderrBuf.push(String(d)))

let seq = 0
const pending = new Map()
let lineBuf = ''
mcp.stdout.on('data', (d) => {
  lineBuf += String(d)
  let idx
  while ((idx = lineBuf.indexOf('\n')) >= 0) {
    const line = lineBuf.slice(0, idx).replace(/\r$/, '')
    lineBuf = lineBuf.slice(idx + 1)
    if (!line.trim()) continue
    let msg
    try { msg = JSON.parse(line) } catch { continue }
    const p = pending.get(msg.id)
    if (p) { pending.delete(msg.id); p(msg) }
  }
})
const rpc = (method, params) => new Promise((resolve, reject) => {
  const id = ++seq
  const timer = setTimeout(() => reject(new Error(`timeout: ${method}`)), 15000)
  pending.set(id, (msg) => { clearTimeout(timer); resolve(msg) })
  mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
})
const call = async (name, args) => {
  const r = await rpc('tools/call', { name, arguments: args })
  if (r.error) throw new Error(r.error.message)
  return r.result?.content?.[0]?.text ?? ''
}

try {
  const init = await rpc('initialize', {})
  ok(init.result?.serverInfo?.name === 'agent-memory', 'initialize serverInfo=agent-memory', `v${init.result?.serverInfo?.version}`)
  ok(typeof init.result?.instructions === 'string' && init.result.instructions.includes('recall'),
    'initialize 带 instructions（NEBULA_MCP_INSTRUCTIONS 未设=官方默认纪律）')

  const list = await rpc('tools/list', {})
  const names = (list.result?.tools || []).map((t) => t.name)
  for (const t of ['remember', 'recall', 'stats', 'forget', 'compact', 'explain_recall']) {
    ok(names.includes(t), `tools/list 含 ${t}`)
  }
  const schema = (list.result?.tools || []).find((t) => t.name === 'recall')?.inputSchema?.properties || {}
  ok(Array.isArray(schema.strategy?.enum), 'recall 带 strategy 枚举（四臂可解释召回）', (schema.strategy?.enum || []).join('/'))
  ok(schema.namespace?.type === 'string', 'recall 带 namespace 参数')

  await call('remember', { text: '造价口径：措施费按地区计价标准计取，不重复计取', kind: 'fact', importance: 0.8 })
  await call('remember', { text: '聊天偏好：回答先给结论再展开', kind: 'note' })

  const nsHit = await call('recall', { query: '措施费 计取', limit: 5 })
  ok(/措施费/.test(nsHit), '默认命名空间（cost 子库）召回命中', nsHit.split('\n')[0]?.slice(0, 60))
  const nsDir = path.join(mcpData, '__ns__', 'cost')
  ok(fs.existsSync(path.join(nsDir, 'nodes.jsonl')), 'DEFAULT_NAMESPACE 生效：业务记忆落 __ns__/cost 子目录')
  const defaultHit = await call('recall', { query: '措施费 计取', namespace: '', limit: 5 })
  ok(!/措施费/.test(defaultHit), 'namespace="" 走个人默认库，业务记忆不串（隔离成立）')
  await call('remember', { text: '用户身份：结构工程师，偏好直接给数字', namespace: '', kind: 'profile' })
  const personalHit = await call('recall', { query: '结构工程师', namespace: '', limit: 5 })
  ok(/结构工程师/.test(personalHit), 'namespace="" 写读个人库闭环（V5 空串修订语义）')
  ok(!fs.existsSync(path.join(path.join(mcpData, '__ns__'), 'personal')), '空串写的是根默认库，不是名为 personal 的子库')
  const stats = await call('stats', {})
  ok(/cost/.test(stats), 'stats 报告子库清单', stats.split('\n')[0]?.slice(0, 60))
} catch (error) {
  ok(false, 'MCP stdio 链异常', error.message + (stderrBuf.join('').slice(-300) ? ' | stderr: ' + stderrBuf.join('').slice(-300) : ''))
} finally {
  mcp.kill()
}

// ── C. 面板服务（临时数据目录 + 随机空闲口）──
console.log('\n[C] 面板服务 healthz + 首口复用幂等')
const freePort = await new Promise((resolve) => {
  const srv = net.createServer()
  srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => resolve(p)) })
})
const panelEnv = {
  ...process.env,
  MEMORY_NEBULA_PORT: String(freePort),
  MEMORY_NEBULA_DATA_DIR: path.join(tmp, 'panel-data'),
}
const panel = spawn(NODE, [path.join(PLUGIN_DIR, 'server.js')], { env: panelEnv, stdio: ['ignore', 'pipe', 'pipe'] })
const panelLog = []
panel.stdout.on('data', (d) => panelLog.push(String(d)))
panel.stderr.on('data', (d) => panelLog.push(String(d)))

let healthz = null
for (let i = 0; i < 40 && !healthz; i += 1) {
  await new Promise((r) => setTimeout(r, 250))
  try {
    const res = await fetch(`http://127.0.0.1:${freePort}/healthz`, { signal: AbortSignal.timeout(1000) })
    if (res.ok) healthz = await res.json()
  } catch { /* 还没就绪 */ }
}
ok(healthz?.service === 'dsh-nebula-memory', 'healthz 应答 service=dsh-nebula-memory', healthz ? `mode=${healthz.mode} port=${freePort}` : '无应答')
ok(fs.existsSync(path.join(tmp, 'panel-data', 'nodes.jsonl')) || panelLog.join('').includes('memory-nebula'),
  '数据目录落在指定临时目录')

const again = spawn(NODE, [path.join(PLUGIN_DIR, 'server.js')], { env: panelEnv, stdio: ['ignore', 'pipe', 'pipe'] })
const againLog = []
again.stdout.on('data', (d) => againLog.push(String(d)))
again.stderr.on('data', (d) => againLog.push(String(d)))
const againCode = await new Promise((resolve) => again.on('close', (c) => resolve(c)))
const reuseText = againLog.join('')
ok(reuseText.includes('reusing server') && reuseText.includes(`127.0.0.1:${freePort}`),
  '第二个实例首口复用不重拉（V5 修订=只认配置口，天然幂等）', `exit=${againCode}`)
panel.kill()

fs.rmSync(tmp, { recursive: true, force: true })
console.log(`\n记忆冒烟：${pass} 过 / ${fail} 败`)
process.exit(fail ? 1 : 0)
