// gaea-toolbox 宿主半边 — 工具箱管理面板的数据面与受控写链（2026-12-14）。
//
// 唯一通道：connection.fetch.register('/api/gaea-toolbox')，浏览器同源
// POST {endpoint, payload}（gaea-modelcenter 同款契约：ctx.effect 挂注册、
// connection 晚绑定 ctx.inject 兜底）。三个数据面：
//   ① 工具目录：按预设 × mcp-client 行做 stdio 探活（initialize→tools/list），
//      拿全量工具名/描述/只读注记与计数。
//   ② 技能目录：按预设 customSkillDirs 扫描目录式技能（SKILL.md frontmatter
//      name/description）；readSkill 返回正文（路径围栏=已登记技能根之下）。
//   ③ MCP 行/技能启停：profile patch 受控行编辑（加/删 disabled 行；技能=
//      customSkillDirs 字面路径行增删），行锚定+原子写+自检，写完宿主的
//      patch watcher 热重载使预设重组（与 dshmarket 回写同机制）——「登记
//      配置、新会话生效」语义（V4 组开关同款）。agent-memory 行不开放启停
//     （M7 守卫钉五预设 wired）。内置插件（ui-cua 等）只读展示不在此启停。

import { spawn } from 'node:child_process'
import { readFile, writeFile, rename, readdir } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const ROUTE = '/api/gaea-toolbox'
const PROBE_TIMEOUT_MS = 9000
const PROBE_CONCURRENCY = 3

// ── patch 文件走读（行块模型）────────────────────────────────────────────
// profile patch 的预设行有两种缩进形态（standard/chat 顶格；cost/proposal/
// wenxue 嵌在预设注册行内 4 空格）。预设块=锚行到下一条缩进 ≤ 锚行缩进的非空行。

function patchPath() {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) throw new Error('DSH_HOME 未设置')
  return path.join(home, 'profiles', 'web', 'cordis.patch.yml')
}

function indentOf(line) {
  return line.length - line.trimStart().length
}

function walkPresets(lines) {
  const presets = []
  const re = /^(\s*)- id: (preset-[A-Za-z0-9_-]+)\s*(?:#.*)?$/
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re)
    if (!m) continue
    const indent = m[1].length
    let end = i + 1
    while (end < lines.length) {
      const text = lines[end] || ''
      if (text.trim() !== '' && indentOf(text) <= indent) break
      end++
    }
    presets.push({ id: m[2], indent, start: i, end })
  }
  return presets
}

function blockOf(lines, start, end, rowId) {
  const re = new RegExp(`^(\\s*)- id: ?['"]?${rowId}['"]?\\s*(?:#.*)?$`)
  for (let i = start; i < end; i++) {
    const m = (lines[i] || '').match(re)
    if (!m) continue
    const indent = m[1].length
    let e = i + 1
    while (e < end) {
      const text = lines[e] || ''
      if (text.trim() !== '' && indentOf(text) <= indent) break
      e++
    }
    return { line: i, end: e, indent }
  }
  return null
}

function readDisabled(lines, block) {
  const re = /^\s*disabled: ?(true|false)\s*(?:#.*)?$/
  for (let i = block.line + 1; i < block.end; i++) {
    const m = (lines[i] || '').match(re)
    if (m) return m[1] === 'true'
  }
  return false
}

async function atomicWrite(file, text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const normalized = eol === '\n' ? text.replace(/\r\n/g, '\n') : text
  const tmp = file + '.tmp-' + String(process.pid) + '-' + Date.now()
  await writeFile(tmp, normalized, 'utf8')
  await rename(tmp, file)
}

// ── 预设清单读面 ─────────────────────────────────────────────────────────

function parseScalar(raw) {
  const v = raw.trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1)
  return v
}

function readPatchInventory() {
  const file = patchPath()
  const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const lines = text.length ? text.split(/\r?\n/) : []
  const out = []
  for (const p of walkPresets(lines)) {
    const blockLines = lines.slice(p.start, p.end)
    const mcpRows = []
    const skillDirs = []
    const rowRe = /^(\s*)- id: (mcp-[A-Za-z0-9_-]+)\s*(?:#.*)?$/
    for (let i = 0; i < blockLines.length; i++) {
      const m = blockLines[i].match(rowRe)
      if (!m) continue
      const row = {
        rowId: m[2],
        serverName: '',
        command: '',
        env: {},
        toolCallTimeoutMs: null,
        failOnStartupError: null,
        disabled: readDisabled(blockLines, { line: i, end: blockLines.length, indent: m[1].length }),
      }
      // 行块内字段：缩进必须比行锚更深（config 内层缩进更深一层）
      for (let j = i + 1; j < blockLines.length; j++) {
        const text2 = blockLines[j] || ''
        if (text2.trim() !== '' && indentOf(text2) <= m[1].length) break
        const sm = text2.match(/^(\s*)serverName: ?(.*)$/)
        if (sm) row.serverName = parseScalar(sm[2])
        const cm = text2.match(/^(\s*)command: ?(.*)$/)
        if (cm) row.command = parseScalar(cm[2])
        const tm = text2.match(/^(\s*)toolCallTimeoutMs: ?(.*)$/)
        if (tm) row.toolCallTimeoutMs = Number(tm[2].trim()) || null
        const fm = text2.match(/^(\s*)failOnStartupError: ?(.*)$/)
        if (fm) row.failOnStartupError = fm[2].trim() === 'true'
        const em = text2.match(/^(\s*)(GAEA_[A-Z0-9_]+): ?(.*)$/)
        if (em) row.env[em[2]] = parseScalar(em[3])
      }
      mcpRows.push(row)
    }
    const dirRe = /^(\s*)customSkillDirs:\s*(?:#.*)?$/
    for (let i = 0; i < blockLines.length; i++) {
      const m = blockLines[i].match(dirRe)
      if (!m) continue
      const dirIndent = m[1].length
      for (let j = i + 1; j < blockLines.length; j++) {
        const text2 = blockLines[j] || ''
        if (text2.trim() !== '' && indentOf(text2) <= dirIndent) break
        const item = text2.match(/^(\s*)- ?(.*)$/)
        if (!item) continue
        const raw = item[2].trim()
        skillDirs.push({ raw, path: raw.startsWith('!!js') ? null : parseScalar(raw), builtin: raw.startsWith('!!js') })
      }
      break
    }
    out.push({ id: p.id, mcpRows, skillDirs })
  }
  return out
}

async function scanSkillDir(dir, presetId, builtin) {
  const out = []
  let entries = []
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const ent of entries) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue
    const skillFile = path.join(dir, ent.name, 'SKILL.md')
    let name = ent.name
    let description = ''
    try {
      const head = await readFile(skillFile, 'utf8')
      const m = head.match(/^---\r?\n([\s\S]*?)\r?\n---/)
      if (m) {
        const nm = m[1].match(/^name: ?(.*)$/m)
        if (nm) name = nm[1].trim().replace(/^['"]|['"]$/g, '')
        // description 可能是 frontmatter 最后一行；JS 正则没有 \Z，结束分支必须用 $，
        // 否则末尾描述永远匹配不到，面板就会误显示「未填写描述」。
        const dm = m[1].match(/^description: ?([\s\S]*?)(?=^[a-zA-Z0-9_-]+:|\r?\n[^\s]|$)/m)
        if (dm) description = dm[1].trim().replace(/^['"]|['"]$/g, '').replace(/\s*\n\s*/g, ' ')
      }
    } catch {
      continue
    }
    out.push({ preset: presetId, name, dirName: ent.name, dir, skillFile, description, builtin })
  }
  return out
}

// ── MCP 探活 ─────────────────────────────────────────────────────────────

function probeOnce(row) {
  return new Promise((resolve) => {
    const t0 = Date.now()
    let buf = ''
    let settled = false
    const env = { ...process.env, ...(row.env || {}) }
    let child
    try {
      child = spawn(row.command, [], { env, stdio: ['pipe', 'pipe', 'pipe'] })
    } catch (e) {
      resolve({ ok: false, error: 'spawn 失败: ' + String((e && e.message) || e), ms: 0 })
      return
    }
    const done = (res) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { child.kill() } catch {}
      resolve({ ...res, ms: Date.now() - t0 })
    }
    const timer = setTimeout(() => done({ ok: false, error: '探活超时（' + PROBE_TIMEOUT_MS + 'ms）' }), PROBE_TIMEOUT_MS)
    child.on('error', (e) => done({ ok: false, error: 'spawn error: ' + String((e && e.message) || e) }))
    child.on('exit', (code) => { if (!settled && code !== 0 && code !== null) done({ ok: false, error: '进程退出 code=' + code }) })
    child.stdout.on('data', (d) => {
      buf += d.toString()
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line) continue
        let msg
        try { msg = JSON.parse(line) } catch { continue }
        if (msg.id === 1 && msg.result) {
          child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
          child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n')
        } else if (msg.id === 2) {
          const tools = (msg.result && msg.result.tools) || []
          done({
            ok: true,
            count: tools.length,
            tools: tools.map((tl) => ({
              name: tl.name,
              description: String(tl.description || '').slice(0, 160),
              readOnly: !!(tl.annotations && tl.annotations.readOnlyHint),
            })),
          })
        }
      }
    })
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'gaea-toolbox', version: '0.1.0' } } }) + '\n')
  })
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i], i)
    }
  })
  await Promise.all(workers)
  return out
}

// ── 受控写链 ─────────────────────────────────────────────────────────────

async function toggleMcpRowDisabled(presetId, rowId, enable) {
  const file = patchPath()
  const lines = (await readFile(file, 'utf8')).split(/\r?\n/)
  const presets = walkPresets(lines)
  const p = presets.find((x) => x.id === presetId)
  if (!p) throw new Error('patch 里找不到预设 ' + presetId)
  const block = blockOf(lines, p.start, p.end, rowId)
  if (!block) throw new Error('预设 ' + presetId + ' 里找不到行 ' + rowId)
  const disabledRe = /^\s*disabled: ?true\s*(?:#.*)?$/
  let hasDisabled = -1
  for (let i = block.line + 1; i < block.end; i++) {
    if (disabledRe.test(lines[i] || '')) { hasDisabled = i; break }
  }
  if (enable && hasDisabled >= 0) {
    lines.splice(hasDisabled, 1)
  } else if (!enable && hasDisabled < 0) {
    lines.splice(block.line + 1, 0, ' '.repeat(block.indent + 2) + 'disabled: true')
  } else {
    return { changed: false, disabled: !enable }
  }
  await atomicWrite(file, lines.join('\n'))
  return { changed: true, disabled: !enable }
}

function parseScalar2(raw) {
  const v = raw.trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1)
  return v
}

function pathNormalize(p) {
  return String(p || '').replace(/\\/g, '/').replace(/\/+$/, '')
}

async function toggleSkillDir(presetId, dir, enable) {
  const file = patchPath()
  const lines = (await readFile(file, 'utf8')).split(/\r?\n/)
  const presets = walkPresets(lines)
  const p = presets.find((x) => x.id === presetId)
  if (!p) throw new Error('patch 里找不到预设 ' + presetId)
  let dirLine = -1
  let dirIndent = -1
  for (let i = p.start; i < p.end; i++) {
    const m = (lines[i] || '').match(/^(\s*)customSkillDirs:\s*(?:#.*)?$/)
    if (m) { dirLine = i; dirIndent = m[1].length; break }
  }
  if (dirLine < 0) throw new Error('预设 ' + presetId + ' 没有 customSkillDirs')
  const items = []
  for (let i = dirLine + 1; i < p.end; i++) {
    const text2 = lines[i] || ''
    if (text2.trim() !== '' && indentOf(text2) <= dirIndent) break
    const item = text2.match(/^(\s*)- ?(.*)$/)
    if (item) items.push({ line: i, indent: item[1].length, raw: item[2].trim() })
  }
  const target = items.find((it) => !it.raw.startsWith('!!js') && pathNormalize(parseScalar2(it.raw)) === pathNormalize(dir))
  if (enable) {
    if (target) return { changed: false, enabled: true }
    if (items.length === 0) throw new Error('customSkillDirs 列表为空，无法锚定插入位置')
    const first = items[0]
    lines.splice(first.line, 0, ' '.repeat(first.indent) + "- '" + pathNormalize(dir) + "'")
  } else {
    if (!target) return { changed: false, enabled: false }
    lines.splice(target.line, 1)
  }
  await atomicWrite(file, lines.join('\n'))
  return { changed: true, enabled: enable }
}

// ── dispatch ─────────────────────────────────────────────────────────────

async function dispatch(endpoint, payload) {
  if (endpoint === 'inventory') {
    const presets = readPatchInventory()
    const enriched = []
    for (const p of presets) {
      const skills = []
      for (const d of p.skillDirs) {
        if (d.builtin || !d.path) continue
        skills.push(...await scanSkillDir(d.path, p.id, false))
      }
      enriched.push({
        id: p.id,
        mcpRows: p.mcpRows.map((r) => ({
          rowId: r.rowId,
          serverName: r.serverName,
          command: r.command,
          env: r.env,
          toolCallTimeoutMs: r.toolCallTimeoutMs,
          failOnStartupError: r.failOnStartupError,
          disabled: r.disabled,
          toggleable: r.rowId !== 'agent-memory', // M7 守卫钉五预设 wired，不开放启停
        })),
        skills: skills.map((sk) => ({ ...sk, enabled: true })),
      })
    }
    return { presets: enriched }
  }
  if (endpoint === 'probe') {
    const presets = readPatchInventory()
    const jobs = []
    for (const p of presets) {
      for (const r of p.mcpRows) {
        if (r.disabled) continue
        jobs.push({ presetId: p.id, rowId: r.rowId, serverName: r.serverName, command: r.command, env: r.env })
      }
    }
    const results = await mapLimit(jobs, PROBE_CONCURRENCY, (job) => probeOnce(job))
    return { results: jobs.map((j, i) => ({ ...j, ...results[i] })) }
  }
  if (endpoint === 'toggleMcp') {
    return toggleMcpRowDisabled(String(payload.preset), String(payload.rowId), !!payload.enable)
  }
  if (endpoint === 'toggleSkill') {
    return toggleSkillDir(String(payload.preset), String(payload.dir), !!payload.enable)
  }
  if (endpoint === 'readSkill') {
    const file = String(payload.skillFile || '')
    const presets = readPatchInventory()
    const roots = []
    for (const p of presets) for (const d of p.skillDirs) if (d.path) roots.push(pathNormalize(d.path))
    const norm = pathNormalize(file)
    if (!roots.some((root) => norm.startsWith(root + '/'))) {
      throw new Error('路径不在已登记技能目录内（拒绝读取）')
    }
    const text = await readFile(file, 'utf8')
    return { text: text.slice(0, 200 * 1024), truncated: text.length > 200 * 1024 }
  }
  throw new Error('未知 endpoint: ' + String(endpoint))
}

// ── RPC 挂载（modelcenter 同款契约）────────────────────────────────────

function wire(connection) {
  if (typeof connection.fetch?.register !== 'function') return
  connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let body
      try {
        body = await request.json()
      } catch {
        return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: 'request body must be JSON' } }), { headers: { 'content-type': 'application/json' } })
      }
      try {
        const value = await dispatch(String(body.endpoint || ''), body.payload || {})
        return new Response(JSON.stringify({ ok: true, value }), { headers: { 'content-type': 'application/json' } })
      } catch (e) {
        return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: String((e && e.message) || e) } }), { headers: { 'content-type': 'application/json' } })
      }
    },
  })
}

export async function apply(ctx) {
  try {
    const inv = readPatchInventory()
    const rows = inv.reduce((n, p) => n + p.mcpRows.length, 0)
    console.log('[gaea-toolbox] applied: presets=' + inv.length + ' mcpRows=' + rows)
  } catch (e) {
    console.error('[gaea-toolbox] inventory read failed:', String((e && e.message) || e))
  }
  ctx.effect(() => {
    const connection = ctx.get('connection')
    if (connection) wire(connection)
  }, 'gaea-toolbox: rpc')
  // connection 晚于本插件激活：ctx.inject 挂（skill-mcp-center 同款）
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? cctx.get?.('connection')
    if (connection) wire(connection)
  })
}

export const inject = []
