// gaea-cost-sidecar stdio 冒烟：initialize → tools/list → tools/call。
// 用法：node scripts/mcp-smoke.mjs [exe] [toolArgsJson] [toolName]
// 默认只读冒烟（cost_project projects）；写工具的验证请在副本库上进行。
import { spawn } from 'node:child_process'

const exe = process.argv[2] || 'C:/AI/Gaea/runtime/bin/gaea-cost-sidecar.exe'
const callArgs = process.argv[3] ? JSON.parse(process.argv[3]) : { action: 'projects' }
const toolName = process.argv[4] || 'cost_project'

const child = spawn(exe, [], { env: process.env, stdio: ['pipe', 'pipe', 'inherit'] })
let buf = ''
const pending = new Map()
child.stdout.on('data', (d) => {
  buf += d.toString()
  let i
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim()
    buf = buf.slice(i + 1)
    if (!line) continue
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      console.error('[non-json stdout]', line.slice(0, 200))
      continue
    }
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    }
  }
})
const rpc = (id, method, params) =>
  new Promise((resolve) => {
    pending.set(id, resolve)
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
const notify = (method, params) =>
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')

const init = await rpc(1, 'initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'gaea-smoke', version: '0' },
})
console.log('server:', JSON.stringify(init.result?.serverInfo))
notify('notifications/initialized', {})

const list = await rpc(2, 'tools/list', {})
const tools = list.result?.tools || []
console.log('tools:', tools.map((t) => t.name).join(', '))

const call = await rpc(3, 'tools/call', { name: toolName, arguments: callArgs })
const text = call.result?.content?.map((c) => c.text).join('\n') || JSON.stringify(call)
console.log('--- tools/call result ---')
console.log(text.length > 4000 ? text.slice(0, 4000) + `\n…[共 ${text.length} 字符]` : text)

// 多调用模式：argv[5] 给 JSON 数组 [{name,args,label?},…] 时在同一进程内顺序执行
// （import_* 等有进程内存态的链路必须单进程验证）。参数值里的 "@import_id" 会被
// 替换成前序回执里出现的 import_id（形如 imp-… 或 uuid）。
if (process.argv[5]) {
  const steps = JSON.parse(process.argv[5])
  let lastImportId = ''
  const sub = (v) => (typeof v === 'string' ? v.replaceAll('@import_id', lastImportId).replaceAll('@ev_id', lastImportId) : v)
  const deepSub = (o) => (Array.isArray(o) ? o.map(deepSub) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, deepSub(v)])) : sub(o))
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i]
    let args = st.args
    if (args && lastImportId) {
      args = deepSub(JSON.parse(JSON.stringify(args)))
    }
    const r = await rpc(10 + i, 'tools/call', { name: st.name, arguments: args })
    const t = r.result?.content?.map((c) => c.text).join('\n') || JSON.stringify(r)
    const m = t.match(/import_id[:：\s`]*([A-Za-z0-9_-]{8,})/) || t.match(/\b((?:imp|ev)-[A-Za-z0-9-]+)\b/)
    if (m) lastImportId = m[1]
    console.log(`\n=== [${i + 1}] ${st.label || st.name} ===`)
    console.log(t.length > 1500 ? t.slice(0, 1500) + `\n…[共 ${t.length} 字符]` : t)
  }
}

child.kill()
process.exit(0)
