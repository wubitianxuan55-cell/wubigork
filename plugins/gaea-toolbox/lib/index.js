// gaea-toolbox 宿主半边 — 工具箱管理面板的数据面与受控写链（2026-12-14）。
//
// 唯一通道：connection.fetch.register('/api/gaea-toolbox')，浏览器同源
// POST {endpoint, payload}（gaea-modelcenter 同款契约：ctx.effect 挂注册、
// connection 晚绑定 ctx.inject 兜底）。三个数据面：
//   ① 工具目录：按预设 × mcp-client 行做 stdio 探活（initialize→tools/list），
//      拿全量工具名/描述/只读注记与计数。
//   ② 技能目录：按预设 customSkillDirs 扫描目录式技能（SKILL.md frontmatter
//      name/description）；readSkill 返回正文（路径围栏=已登记技能根之下）。
//   ③ MCP 行/技能启停：YAML AST 先定位节点，再按其源码 range 做最小文本
//      修改（不改注释、不重排整份 patch），写前重新解析验证。写入在官方
//      config-editor 同一把写者锁里完成，提交前比对读入内容。写完宿主
//      patch watcher 热重载；「登记配置、新会话生效」。内置插件（ui-cua 等）只读
//      展示不在此启停。
//   ④ 板块能力面（face，蒸馏自社区件 dsh-tool-set 的宇宙构建）：运行树
//      agentPresets 花名册（含 bundle 内预设，坐席排除）× acquireScope 作用域 ×
//      tools.getAll(key) 真实工具面（原生 / 按 mcp__<服务>__ 前缀分桶）×
//      skills.list({scope}) 解析后技能目录（bundled/custom/user/project 带 source）。
//      TTL 缓存 120s；服务缺席时为 null，面板退回补丁行读面。

import { spawn } from 'node:child_process'
import { readFile, writeFile, rename, readdir, realpath, rm } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { isMap, isScalar, isSeq, parseDocument } from 'yaml'
import { withFileLock } from '@deepseek-ai/dsh-atomic-write'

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

// ── 受控写链的并发保护 ───────────────────────────────────────────────────
// profile patch 另有写者：官方 config-editor（持锁）、dshmarket 回写，以及人手/会话
// 直接编辑。官方编辑器只能改 profile 根层直接持有的行，预设内嵌的 mcp-* 行与
// customSkillDirs 只能在这里做节点编辑；所以沿用它的同一把写者锁（profile 清单旁
// 的 package.json.lock，与 config-editor 源码同一路径），并在提交前比对读入内容：
// 读入之后文件被不认锁的写者改过，就放弃本次写入，不覆盖对方。

function patchLockFile(file) {
  return path.join(path.dirname(file), 'package.json')
}

async function commitPatch(file, before, after) {
  const eol = before.includes('\r\n') ? '\r\n' : '\n'
  const normalized = eol === '\n' ? after.replace(/\r\n/g, '\n') : after
  const tmp = file + '.tmp-' + String(process.pid) + '-' + Date.now()
  await writeFile(tmp, normalized, 'utf8')
  try {
    if ((await readFile(file, 'utf8')) !== before) {
      throw new Error('补丁在写入期间被其他写者改动，本次未写入；请刷新后重试')
    }
    await rename(tmp, file)
  } catch (e) {
    await rm(tmp, { force: true })
    throw e
  }
}

// edit(before, commit)：改完调 commit(after) 落盘；不调 commit 即不写。
async function editPatch(edit) {
  const file = patchPath()
  try {
    return await withFileLock(patchLockFile(file), async () => {
      const before = await readFile(file, 'utf8')
      return edit(before, (after) => commitPatch(file, before, after))
    })
  } catch (e) {
    if (e && e.code === 'FILE_LOCK_TIMEOUT') {
      throw new Error('补丁正被其他写者占用（插件页/市场回写中），本次未写入；请稍后重试')
    }
    throw e
  }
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
    // stdin 管道断开（进程早死）时 write() 会发 error 事件——没人接会作为未处理
    // error 直接带走宿主进程；记下原因走 exit 的既有错误路径如实报（2026-12-19 审计）
    let stdinError = ''
    child.stdin.on('error', (e) => { stdinError = 'stdin 写入失败: ' + String((e && e.message) || e) })
    const timer = setTimeout(() => done({ ok: false, error: '探活超时（' + PROBE_TIMEOUT_MS + 'ms）' }), PROBE_TIMEOUT_MS)
    child.on('error', (e) => done({ ok: false, error: 'spawn error: ' + String((e && e.message) || e) }))
    child.on('exit', (code) => { if (!settled && ((code !== 0 && code !== null) || stdinError)) done({ ok: false, error: stdinError || ('进程退出 code=' + code) }) })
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
  return editPatch((text, commit) => mcpRowEdit(text, commit, presetId, rowId, enable))
}

async function mcpRowEdit(text, commit, presetId, rowId, enable) {
  const doc = parsePatchYaml(text)
  const row = findPresetRow(doc, presetId, rowId)
  const disabledPair = mapPair(row, 'disabled')
  const wantDisabled = !enable
  const current = disabledPair ? scalarValue(disabledPair.value) : undefined
  if (disabledPair && (disabledPair.value?.tag || typeof current !== 'boolean')) {
    throw new Error('该行使用条件/非布尔 disabled，工具箱不覆盖手工表达式；请直接改补丁')
  }
  // 没写 disabled 键 = 本来就启用：按 (current ?? false) 判「要不要改」——旧判定
  // current === wantDisabled 把 undefined 和 false 当两态，启用动作会落到插入分支
  // 插出 disabled: true、再被写后自检弹回报错（2026-12-19 审计）
  if ((current ?? false) === wantDisabled) return { changed: false, disabled: wantDisabled }

  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  if (disabledPair) {
    if (enable) {
      text = removeRangeLines(text, disabledPair.key.range)
    } else {
      const [start, end] = disabledPair.value.range
      text = text.slice(0, start) + 'true' + text.slice(end)
    }
  } else {
    const idPair = mapPair(row, 'id')
    if (!idPair) throw new Error('目标行没有 id，无法锚定 disabled')
    const keyAt = idPair.key.range[0]
    const lineStart = text.lastIndexOf('\n', keyAt - 1) + 1
    const indent = text.slice(lineStart, keyAt).match(/^[ \t]*/)?.[0] || ''
    let lineEnd = text.indexOf('\n', idPair.key.range[1])
    let insertAt
    let prefix = ''
    if (lineEnd < 0) {
      insertAt = text.length
      prefix = eol
    } else {
      insertAt = lineEnd + 1
    }
    text = text.slice(0, insertAt) + prefix + indent + '  disabled: true' + eol + text.slice(insertAt)
  }

  const verified = findPresetRow(parsePatchYaml(text), presetId, rowId)
  if ((scalarValue(mapPair(verified, 'disabled')?.value) ?? false) !== wantDisabled) {
    throw new Error('写后自检失败：disabled 未落到目标 MCP 行')
  }
  await commit(text)
  return { changed: true, disabled: !enable }
}

async function toggleSkillDir(presetId, dir, enable) {
  return editPatch((text, commit) => skillDirEdit(text, commit, presetId, dir, enable))
}

async function skillDirEdit(text, commit, presetId, dir, enable) {
  const doc = parsePatchYaml(text)
  const dirs = findSkillDirs(doc, presetId)
  if (dirs.flow) throw new Error('customSkillDirs 使用 flow 写法，工具箱不修改；请直接改补丁')
  const wanted = comparePath(dir)
  const target = dirs.items.find((node) => !node.tag && comparePath(scalarValue(node)) === wanted)
  if (enable) {
    if (target) return { changed: false, enabled: true }
    const eol = text.includes('\r\n') ? '\r\n' : '\n'
    const first = dirs.items[0]
    const keyPair = mapPair(dirsParentMap(doc, presetId), 'customSkillDirs')
    if (!keyPair) throw new Error('找不到 customSkillDirs 锚点')
    const anchorAt = first?.range?.[0] ?? keyPair.key.range[0]
    const anchorLine = text.lastIndexOf('\n', anchorAt - 1) + 1
    const baseIndent = text.slice(anchorLine, anchorAt).match(/^[ \t]*/)?.[0] || ''
    const itemIndent = first ? baseIndent : baseIndent + '  '
    const lineStart = text.lastIndexOf('\n', keyPair.key.range[0] - 1) + 1
    const keyIndent = text.slice(lineStart, keyPair.key.range[0]).match(/^[ \t]*/)?.[0] || ''
    let indent = itemIndent
    let insertAt
    if (first) {
      insertAt = anchorLine
    } else {
      let keyLineEnd = text.indexOf('\n', keyPair.key.range[1])
      insertAt = keyLineEnd < 0 ? text.length : keyLineEnd + 1
      indent = keyIndent + '  '
    }
    text = text.slice(0, insertAt) + indent + '- ' + JSON.stringify(String(dir).replace(/\\/g, '/')) + eol + text.slice(insertAt)
  } else {
    if (!target) return { changed: false, enabled: false }
    // 移除后只剩空键（customSkillDirs: → null）：findSkillDirs 对 null 按「无项」处理，
    // 上游 dsh-skill-filesystem 的 Config（z.array().default([])）按 cordis resolveConfig
    // 同口径实测对 null 也落默认空表——文件、宿主 schema、本包三头都认（2026-12-19）。
    // 旧代码先往首项的 '-' 位置拼 ' []' 再删行——拼出的临时文本是坏的 YAML，全靠
    // 后续删行把残迹抹掉，纯多余且换行形就会留残（2026-12-19 审计删）
    text = removeRangeLines(text, target.range)
  }

  const verified = findSkillDirs(parsePatchYaml(text), presetId)
  const present = verified.items.some((node) => !node.tag && comparePath(scalarValue(node)) === wanted)
  if (present !== enable) throw new Error('写后自检失败：技能目录状态未落到目标预设')
  await commit(text)
  return { changed: true, enabled: enable }
}

function parsePatchYaml(text) {
  const doc = parseDocument(text, {
    keepSourceTokens: true,
    customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }],
  })
  if (doc.errors.length) throw new Error('补丁 YAML 解析失败：' + doc.errors[0].message)
  return doc
}

function scalarValue(node) {
  return isScalar(node) ? node.value : undefined
}

function mapPair(map, key) {
  return isMap(map) ? map.items.find((pair) => scalarValue(pair.key) === key) : undefined
}

function collectPresetNodes(node, out = []) {
  if (!isSeq(node)) return out
  for (const item of node.items) {
    if (!isMap(item)) continue
    if (isSeq(mapPair(item, 'plugins')?.value) || isMap(mapPair(item, 'config')?.value)) out.push(item)
    const inserted = mapPair(item, 'insert')?.value
    if (isSeq(inserted)) collectPresetNodes(inserted, out)
  }
  return out
}

function findPreset(doc, presetId) {
  const raw = String(presetId || '')
  const wanted = raw.replace(/^preset-/, '')
  const found = collectPresetNodes(doc.contents).find((node) => {
    const id = scalarValue(mapPair(node, 'id')?.value)
    const configId = scalarValue(mapPair(mapPair(node, 'config')?.value, 'id')?.value)
    return id === raw || id === 'preset-' + wanted || configId === wanted
  })
  if (!found) throw new Error('patch 里找不到预设 ' + raw)
  return found
}

function presetPlugins(doc, presetId) {
  const preset = findPreset(doc, presetId)
  const config = mapPair(preset, 'config')?.value
  const plugins = mapPair(config, 'plugins')?.value
  if (!isSeq(plugins)) throw new Error('预设 ' + presetId + ' 没有 plugins 清单')
  return plugins
}

function findPresetRow(doc, presetId, rowId) {
  const row = presetPlugins(doc, presetId).items.find((item) => {
    if (!isMap(item)) return false
    return scalarValue(mapPair(item, 'id')?.value) === rowId || scalarValue(mapPair(item, 'name')?.value) === rowId
  })
  if (!isMap(row)) throw new Error('预设 ' + presetId + ' 里找不到行 ' + rowId)
  return row
}

function dirsParentMap(doc, presetId) {
  const row = findPresetRow(doc, presetId, 'skill-filesystem')
  const config = mapPair(row, 'config')?.value
  if (!isMap(config)) throw new Error('预设 ' + presetId + ' 的 skill-filesystem 没有 config')
  return config
}

function findSkillDirs(doc, presetId) {
  const dirs = mapPair(dirsParentMap(doc, presetId), 'customSkillDirs')?.value
  if (isScalar(dirs) && dirs.value === null) return { items: [], flow: false }
  if (!isSeq(dirs)) throw new Error('预设 ' + presetId + ' 没有 customSkillDirs 列表')
  return dirs
}

function comparePath(value) {
  return path.normalize(String(value || '')).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

function removeRangeLines(text, range) {
  const startAt = range[0]
  const endAt = range[1]
  const lineStart = text.lastIndexOf('\n', startAt - 1) + 1
  let lineEnd = text.indexOf('\n', endAt)
  if (lineEnd < 0) lineEnd = text.length
  else lineEnd += 1
  return text.slice(0, lineStart) + text.slice(lineEnd)
}

// ── 板块能力面（蒸馏自社区件 dsh-tool-set 的宇宙构建，2026-12-19）──────────
// 事实源=运行树三服务：agentPresets（花名册 + acquireScope 逐预设挂作用域）、
// tools.getAll(key)（该预设真实工具面，原生+MCP）、skills.list({scope})（解析后
// 的技能目录，含 bundled/custom/user/project 各来源）。坐席预设（插件清单含
// vendored dsh-acp-agent 绑定行）不进工具箱——同模型中心口径。服务缺席（老宿主/
// 冒烟桩）时 face 为 null，面板退回补丁行读面，不报错。

const FACE_TTL_MS = 120000
let hostServices = { registry: null, tools: null, skills: null }
// 本插件的 ctx：apply 时记下，buildFace 每次经它现取服务（见 captureServices）
let toolboxCtx = null
let faceCache = null
let faceBuilding = null
let faceGeneration = 0

// 注册表给的是运行 id（standard / cost），补丁清单给的是节点 id
// （preset-standard / preset-cost）。能力面统一回节点口径，避免同一板块在
// 面板里被当成两条记录；acquireScope 仍必须传注册表原始 id。
function canonicalPresetId(id) {
  const value = String(id || '')
  return value.startsWith('preset-') ? value : 'preset-' + value
}

function serviceGet(ctx, name) {
  try { return ctx.get(name) || null } catch { return null }
}

function captureServices(ctx) {
  hostServices = {
    registry: serviceGet(ctx, 'agentPresets'),
    tools: serviceGet(ctx, 'tools'),
    skills: serviceGet(ctx, 'skills'),
  }
}

// 2026-12-28 修复：服务句柄不再只在 apply 那一刻取。宿主配置重载（主补丁 / 插件页回写）会把本
// 插件重新 apply 一遍，那一刻重组还在进行、ctx.get 回的是空——抓到的空句柄一直留到下次重启，
// 能力面恒为 null、面板里「原生 0」。现在 buildFace 每次经本插件的 ctx 现取：重组完成后就能拿到
// 现行的注册表与工具面。apply 里那一次照旧（首屏不必等）。
function refreshServices() {
  if (toolboxCtx) captureServices(toolboxCtx)
  return hostServices
}

// 坐席预设集合：compositionInventory 的行清单里出现 ACP 绑定行即坐席（不建作用域就能判）。
async function seatPresetIds(registry) {
  const seats = new Set()
  try {
    if (typeof registry.compositionInventory !== 'function') return seats
    const inventory = await registry.compositionInventory()
    for (const record of inventory || []) {
      if ((record.rows || []).some((row) => row && row.moduleName === '@goodjin2/dsh-acp-agent')) seats.add(canonicalPresetId(record.id))
    }
  } catch { /* 花名册照出，只是少了坐席排除 */ }
  return seats
}

async function buildFace() {
  const { registry, tools, skills } = refreshServices()
  if (!registry || typeof registry.acquireScope !== 'function' || !tools || typeof tools.getAll !== 'function') return null
  const roster = await registry.list()
  const seats = await seatPresetIds(registry)
  const presets = []
  for (const row of roster) {
    const id = canonicalPresetId(row.id)
    if (seats.has(id)) continue
    const entry = { id, name: row.name, order: row.order, broken: row.broken, native: [], mcp: {}, skills: [], error: null }
    const mcpBuckets = new Map()
    let lease = null
    try {
      lease = await registry.acquireScope(row.id)
      const key = lease && lease.key
      const defs = key ? (tools.getAll(key) || []) : []
      for (const def of defs) {
        if (!def || !def.name) continue
        const description = String(def.description || '')
        const readOnly = !!(def.annotations && def.annotations.readOnlyHint)
        if (def.name.startsWith('mcp__')) {
          const rest = def.name.slice(5)
          const cut = rest.indexOf('__')
          const server = cut > 0 ? rest.slice(0, cut) : (rest || 'mcp')
          const short = cut > 0 ? rest.slice(cut + 2) : def.name
          let bucket = mcpBuckets.get(server)
          if (!bucket) { bucket = []; mcpBuckets.set(server, bucket) }
          bucket.push({ name: short, full: def.name, description: description.slice(0, 200), readOnly })
        } else {
          entry.native.push({ name: def.name, description: description.slice(0, 200), readOnly })
        }
      }
      if (skills && typeof skills.list === 'function' && key) {
        try {
          const list = (await skills.list({ scope: key })) || []
          for (const s of list) {
            if (!s || !s.name) continue
            entry.skills.push({
              name: s.name,
              description: String(s.description || s.whenToUse || '').slice(0, 200),
              source: String(s.source || ''),
              modelInvocable: !(s.invocation && s.invocation.modelInvocable === false),
            })
          }
        } catch { /* 技能面缺席不影响工具面 */ }
      }
    } catch (e) {
      entry.error = String((e && e.message) || e)
    } finally {
      if (lease && typeof lease[Symbol.asyncDispose] === 'function') {
        try { await lease[Symbol.asyncDispose]() } catch { /* 已由宿主回收 */ }
      }
    }
    entry.mcp = Object.fromEntries(mcpBuckets)
    presets.push(entry)
  }
  return { presets, at: Date.now() }
}

function getFace() {
  if (faceCache && Date.now() - faceCache.at < FACE_TTL_MS) return Promise.resolve(faceCache)
  if (!faceBuilding) {
    const generation = faceGeneration
    faceBuilding = buildFace()
      .then((face) => {
        // 空花名册（注册表尚未就绪）不写缓存，避免面板拿到空洞能力面。
        if (generation === faceGeneration && face && face.presets.length) faceCache = face
        return face
      })
      .finally(() => {
        if (generation === faceGeneration) faceBuilding = null
      })
  }
  return faceBuilding
}

function invalidateFaceCache() {
  faceGeneration += 1
  faceCache = null
  faceBuilding = null
}

// 测试专用：显式失效缓存；生产写链只在 changed 时调用同一个失效函数。
export function _invalidateFaceCacheForTest() {
  invalidateFaceCache()
}

// ── dispatch ─────────────────────────────────────────────────────────────

async function dispatch(endpoint, payload) {
  if (endpoint === 'inventory') {
    const presets = readPatchInventory()
    let face = null
    let faceError = null
    try {
      face = await getFace()
    } catch (e) {
      faceError = String((e && e.message) || e)
    }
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
        })),
        skills: skills.map((sk) => ({ ...sk, enabled: true })),
      })
    }
    return { presets: enriched, face, faceError }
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
    const result = await toggleMcpRowDisabled(String(payload.preset), String(payload.rowId), !!payload.enable)
    if (result && result.changed) invalidateFaceCache()
    return result
  }
  if (endpoint === 'toggleSkill') {
    const result = await toggleSkillDir(String(payload.preset), String(payload.dir), !!payload.enable)
    if (result && result.changed) invalidateFaceCache()
    return result
  }
  if (endpoint === 'readSkill') {
    const file = String(payload.skillFile || '')
    if (path.basename(file).toLowerCase() !== 'skill.md') throw new Error('只能读取技能清单登记的 SKILL.md')
    const presets = readPatchInventory()
    const roots = []
    for (const p of presets) for (const d of p.skillDirs) if (d.path) roots.push(d.path)
    let actualFile
    try {
      actualFile = await realpath(file)
    } catch {
      throw new Error('技能文件不存在或不可读')
    }
    let allowed = false
    for (const root of roots) {
      try {
        const actualRoot = await realpath(root)
        const rel = path.relative(actualRoot, actualFile)
        if (rel && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)) {
          allowed = true
          break
        }
      } catch {
        // 一个登记目录已不存在时继续检查其余根。
      }
    }
    if (!allowed) {
      throw new Error('路径不在已登记技能目录内（拒绝读取）')
    }
    const text = await readFile(actualFile, 'utf8')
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
  toolboxCtx = ctx
  captureServices(ctx)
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
