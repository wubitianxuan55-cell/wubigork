#!/usr/bin/env node
// session-log-scan.mjs — 一眼看全 DSH 会话日志：会话头 / 现行预设 / 记忆块有没有进上下文 / 工具面。
//
//   node scripts/session-log-scan.mjs [--since 3d|2026-12-25|2026-12-25T14:00:00+08:00] [--root home/sessions]
//                                      [--id <子串>] [--cwd <子串>] [--roots-only] [--children-only]
//                                      [--tools] [--json] [<sessionId 子串>...]
//   node scripts/session-log-scan.mjs --self-test
//
// 每个会话一行：创建时间 · 根/子 · header 预设 · 现行预设 · 选档事件 · 每条 runtime-context 里有没有
// 记忆块（MEM=有、-=没有，数字是 [MEM:…] 条数）· 回合数 · 工作目录 · 会话 id。只匹配到一个会话时自动
// 进详情：会话头全文、事件类型计数、选档事件逐条、工具面（--tools 列工具名）。
//
// 判读口径（2026-12-26 审计踩实）：
//   · 记忆块看 user/message 里 source.kind==='runtime-context' 那一条的正文有没有「## 记忆」；
//     request/header 的工具描述里也有「记忆索引」「[MEM:」字样，那不是块。
//   · 块为空 ≠ 监听器没收到：先 node scripts/host-call.mjs gaea-memory preview（给 mode 与 wsPath）
//     核该范围有没有可见记忆——一条都没有时块就是空的（三层隔离按设计工作）。
//   · header.agentPreset 是创建时预设且不可变；现行预设 = 最后一条 agent-preset/selected（没有则同
//     header）。板块草稿被聊天认领后两者不同，判「会话跑在哪个模式」看现行。
//   · 日志是多帧 zstd 顺序拼接：必须按魔数 28 B5 2F FD 切帧逐帧解压，一次性解压只出第一帧。
//
// 只读：不改任何日志。需要 Node ≥ 22.15（zlib.zstdDecompressSync）。
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.join(here, '..')

/** 多帧 zstd 逐帧解压 → 事件数组（解不开的帧跳过并计数）。 */
export function decodeSessionLog(buf) {
  const events = []
  let badFrames = 0
  let i = 0
  for (;;) {
    const j = buf.indexOf(MAGIC, i)
    if (j < 0) break
    const next = buf.indexOf(MAGIC, j + 1)
    const frame = buf.subarray(j, next < 0 ? buf.length : next)
    try {
      for (const line of zlib.zstdDecompressSync(frame).toString('utf8').split('\n')) {
        if (!line) continue
        try { events.push(JSON.parse(line)) } catch { /* 半行 / 非 JSON：跳过 */ }
      }
    } catch { badFrames++ }
    if (next < 0) break
    i = next
  }
  return { events, badFrames }
}

/** 一份日志的事实摘要：会话头、现行预设、选档事件、记忆块逐条、回合数、工作目录。 */
export function summarize(events) {
  const header = events[0]?.type === 'session' ? events[0] : {}
  const selections = events.filter((e) => e.type === 'agent-preset/selected')
    .map((e) => ({ seq: e.seq, time: e.time, preset: e.data?.agentPreset }))
  const effective = selections.at(-1)?.preset ?? header.agentPreset ?? null
  const memory = events.filter((e) => e.type === 'user/message' && e.data?.source?.kind === 'runtime-context').map((e) => {
    const text = (e.data.content || []).map((c) => c?.text || '').join('')
    return { seq: e.seq, time: e.time, hasBlock: text.includes('## 记忆\n'), tags: (text.match(/\[MEM:[^\]]+\]/g) || []).length }
  })
  const tools = events.find((e) => e.type === 'request/header')?.data?.header?.tools?.map((t) => t?.name).filter(Boolean) ?? []
  const instructions = events.filter((e) => e.type === 'user/message' && e.data?.source?.kind === 'agent-instructions')
    .map((e) => ({ seq: e.seq, time: e.time, hasConventions: (e.data.content || []).some((c) => String(c?.text || '').includes('gaea:conventions')) }))
  return {
    id: header.id ?? null, createdAt: header.createdAt ?? null, cwd: header.cwd ?? null, delegationDepth: header.delegationDepth ?? 0,
    headerPreset: header.agentPreset ?? null, effectivePreset: effective, selections, memory, instructions,
    turns: events.filter((e) => e.type === 'turn/start').length, tools,
  }
}

const stamp = (t) => (Number.isFinite(t) ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '-')
const sinceOf = (value) => {
  if (!value) return 0
  const m = /^(\d+)([dhwm])$/.exec(value)
  if (m) {
    const unit = { h: 3600e3, d: 86400e3, w: 7 * 86400e3, m: 30 * 86400e3 }[m[2]]
    return Date.now() - Number(m[1]) * unit
  }
  const t = Date.parse(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) ? `${value}T00:00:00` : value)
  if (!Number.isFinite(t)) throw new Error(`--since 看不懂：${value}（例：3d、2026-12-25、2026-12-25T14:00:00+08:00）`)
  return t
}

function listLogs(root) {
  const out = []
  if (!fs.existsSync(root)) return out
  for (const key of fs.readdirSync(root)) {
    const keyDir = path.join(root, key)
    if (!fs.statSync(keyDir).isDirectory()) continue;
    for (const id of fs.readdirSync(keyDir)) {
      const file = path.join(keyDir, id, 'session.v4.jsonl.zstd')
      try { if (fs.statSync(file).isFile()) out.push({ id, file, mtime: fs.statSync(file).mtimeMs }) } catch { /* 没有日志的会话目录 */ }
    }
  }
  return out.sort((a, b) => a.mtime - b.mtime)
}

function printDetail(s, events, badFrames, withTools) {
  console.log(`会话 ${s.id ?? '?'}  ${s.delegationDepth > 0 ? `子会话（depth ${s.delegationDepth}）` : '根会话'}`)
  console.log(`  创建 ${stamp(s.createdAt)}  cwd ${s.cwd ?? '-'}`)
  console.log(`  header 预设 ${s.headerPreset ?? '(无)'}  →  现行预设 ${s.effectivePreset ?? '(无)'}${s.headerPreset !== s.effectivePreset ? '   （被认领 / 切过预设：以现行为准）' : ''}`)
  for (const x of s.selections) console.log(`  选档事件 seq ${x.seq}  ${stamp(x.time)}  → ${x.preset}`)
  for (const x of s.memory) console.log(`  runtime-context seq ${x.seq}  ${stamp(x.time)}  记忆块 ${x.hasBlock ? `有（[MEM:…] ${x.tags} 条）` : '无'}`)
  for (const x of s.instructions) console.log(`  agent-instructions seq ${x.seq}  ${stamp(x.time)}  工作空间规范块 ${x.hasConventions ? '有' : '无'}`)
  console.log(`  回合 ${s.turns}  事件 ${events.length}${badFrames ? `（${badFrames} 帧解不开）` : ''}  工具 ${s.tools.length} 件`)
  if (withTools) console.log(`  工具面：${s.tools.join(', ')}`)
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync.native(process.env.TEMP || '/tmp'), 'gaea-sess-scan-'))
  let failed = 0
  const check = (name, ok, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`); if (!ok) failed++ }
  try {
    const t0 = Date.parse('2026-12-26T02:00:00Z')
    const frame = (events) => zlib.zstdCompressSync(Buffer.from(events.map((e) => JSON.stringify(e)).join('\n') + '\n', 'utf8'))
    const header = { type: 'session', version: 4, id: 'session-test', createdAt: t0, cwd: 'D:\\proj', isSeeded: false, delegationDepth: 0, agentPreset: 'cost' }
    const picked = { type: 'agent-preset/selected', seq: 3, time: t0 + 1000, data: { agentPreset: 'standard' } }
    const ctxWithBlock = { type: 'user/message', seq: 9, time: t0 + 2000, data: { role: 'user', source: { kind: 'runtime-context' }, content: [{ type: 'text', text: '<system-reminder>\n\n## 记忆\n\n## 记忆索引\n\n- 甲 [MEM:甲]\n- 乙 [MEM:乙]\n' }] } }
    const tools = { type: 'request/header', seq: 12, time: t0 + 2500, data: { header: { tools: [{ name: 'memory_search', description: '名称取自记忆索引方括号里的，如 [MEM:取费规矩]' }, { name: 'read' }] } } }
    // 两帧拼接 + 第二帧里夹一条坏行：解得开、坏行跳过
    const file = path.join(dir, 'two-frames.zstd')
    fs.writeFileSync(file, Buffer.concat([frame([header, { type: 'turn/start', seq: 1, time: t0 + 10, data: {} }]), frame([picked, ctxWithBlock, tools])]))
    const { events, badFrames } = decodeSessionLog(fs.readFileSync(file))
    const s = summarize(events)
    check('多帧解压：两帧 5 条事件都在', events.length === 5 && badFrames === 0, `${events.length}/${badFrames}`)
    check('现行预设取最后一条选档事件（header=cost → standard）', s.headerPreset === 'cost' && s.effectivePreset === 'standard')
    check('记忆块只认 runtime-context 正文（工具描述里的 [MEM: 不算）', s.memory.length === 1 && s.memory[0].hasBlock && s.memory[0].tags === 2)
    check('工具面取 request/header', s.tools.join(',') === 'memory_search,read')
    // 没有选档事件时现行 = header；没有 runtime-context 时记忆块清单为空
    const s2 = summarize(decodeSessionLog(frame([header])).events)
    check('无选档事件：现行 = header；无上下文消息：记忆块清单为空', s2.effectivePreset === 'cost' && s2.memory.length === 0)
    // 坏帧不炸、计数
    const broken = Buffer.concat([fs.readFileSync(file), MAGIC, Buffer.from('not-zstd-payload')])
    const r3 = decodeSessionLog(broken)
    check('坏帧跳过并计数', r3.events.length === 5 && r3.badFrames === 1, `${r3.events.length}/${r3.badFrames}`)
    // --since 解析
    check('--since 3d / 日期 / 时刻', sinceOf('3d') < Date.now() && sinceOf('2026-12-25') === Date.parse('2026-12-25T00:00:00') && sinceOf('2026-12-25T14:00:00+08:00') === Date.parse('2026-12-25T14:00:00+08:00'))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  console.log(`session-log-scan self-test: ${failed ? `${failed} FAIL` : 'all ok'}`)
  process.exitCode = failed ? 1 : 0
}

const argv = process.argv.slice(2)
if (argv.includes('--self-test')) selfTest()
else {
  const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined }
  const has = (name) => argv.includes(name)
  const positional = argv.filter((a, i) => !a.startsWith('--') && !['--since', '--root', '--id', '--cwd'].includes(argv[i - 1]))
  const since = sinceOf(flag('--since') ?? '3d')
  const root = path.resolve(repo, flag('--root') ?? 'home/sessions')
  const idFilter = (flag('--id') ?? positional[0] ?? '').toLowerCase()
  const cwdFilter = (flag('--cwd') ?? '').toLowerCase()
  const rows = []
  for (const entry of listLogs(root)) {
    if (entry.mtime < since || (idFilter && !entry.id.toLowerCase().includes(idFilter))) continue
    const { events, badFrames } = decodeSessionLog(fs.readFileSync(entry.file))
    const s = summarize(events)
    if (cwdFilter && !String(s.cwd ?? '').toLowerCase().includes(cwdFilter)) continue
    if (has('--roots-only') && s.delegationDepth > 0) continue
    if (has('--children-only') && s.delegationDepth === 0) continue
    rows.push({ s, events, badFrames })
  }
  const withTools = has('--tools')
  if (has('--json')) console.log(JSON.stringify(rows.map(({ s }) => ({ ...s, selections: s.selections.map((x) => `${x.seq}:${x.preset}@${new Date(x.time).toISOString()}`), memory: s.memory.map((x) => ({ ...x })) })), null, 2))
  else if (rows.length === 1) printDetail(rows[0].s, rows[0].events, rows[0].badFrames, withTools)
  else {
    for (const { s } of rows) {
      const mem = s.memory.map((x) => `${x.seq}:${x.hasBlock ? 'MEM' : '-'}${x.tags}`).join(' ') || '-'
      const sel = s.selections.map((x) => `${x.seq}:${x.preset}`).join(',') || 'none'
      console.log([
        stamp(s.createdAt).slice(5, 16), s.delegationDepth > 0 ? `child(d${s.delegationDepth})` : 'root     ',
        String(s.headerPreset ?? '?').padEnd(10), `→ ${String(s.effectivePreset ?? '?').padEnd(10)}`,
        `sel=${sel}`, `mem=${mem}`, `turns=${s.turns}`, String(s.cwd ?? '').slice(-26), String(s.id).slice(-12),
      ].join(' | '))
    }
    console.log(`共 ${rows.length} 个会话（--since ${flag('--since') ?? '3d'}；单个会话加 --id <子串> 看详情）`)
  }
}
