// model.js — 记忆条目与归属的纯数据面（零宿主、零磁盘依赖；可单测）。
//
// 蓝本 = V4 记忆中枢 mnemo（C:\AI\wubigrok\internal\gaea\mnemo，2026-11-29 重建）：
// 一条记忆 = 一个带名字的 Markdown 文件（头 + 正文），目录即归属。V5 的归属是
// 三层（2026-12-15 用户拍板：记忆分全局 / 模式 / 工作空间进行层级记录和隔离）：
//
//   <记忆根>\
//     _global\<名>.md                 全局层：所有会话可见
//     <模式>\_mode\<名>.md            模式层：该模式（板块=会话预设）的全部工作空间可见
//     <模式>\<工作区键>\<名>.md       工作空间层：隶属于模式，只在该模式的该工作区可见
//       _workspace.json               { path, name }
//     _index\index.db                 派生索引（向量、使用痕迹）；删掉只丢向量
//
// 以 _ 开头的名字全是系统件；条目名不允许以 _ 起头，所以永远不会撞。
//
// 可见范围（硬隔离，跨模式、跨工作空间没有查询入口）：
//   会话可见集 = 全局层 ∪ 本模式的模式层 ∪ 本模式的本工作区层
// 没有预设的会话只看得到全局层；有预设没有工作区的会话看得到全局层与本模式层。

import { createHash } from 'node:crypto'
import path from 'node:path'

// ── 归属层级与分类（closed set）──────────────────────────────────────────

export const LEVELS = ['global', 'mode', 'workspace']
export const LEVEL_LABEL = { global: '全局', mode: '模式级', workspace: '本工作空间' }
export const TYPES = ['user', 'feedback', 'project', 'reference']
export const TYPE_LABEL = { user: '用户', feedback: '反馈', project: '项目', reference: '资源' }

export const DIR = {
  global: '_global',
  mode: '_mode',
  index: '_index',
  history: '_history',
  wsMeta: '_workspace.json',
}

// 模式 = 会话预设 id（session.header.agentPreset）。登记过的给中文名，其余原样显示。
export const MODE_LABEL = {
  chat: '聊天',
  standard: '通用编程',
  code: '编程工作台',
  cost: '造价',
  proposal: '方案',
  wenxue: '文学',
  redteam: '红队模式',
  'redteam-worker': '红队执行',
}

export function modeLabel(mode) {
  return mode ? (MODE_LABEL[mode] || mode) : '通用'
}

/** 把会话预设 id 清洗成目录安全、可比较的模式键；不合法返回 ''（= 无模式）。 */
export function normalizeMode(raw) {
  let s = String(raw ?? '').trim().toLowerCase()
  if (s.startsWith('preset-')) s = s.slice(7)
  return /^[a-z0-9][a-z0-9_-]{0,63}$/.test(s) ? s : ''
}

export function normalizeLevel(raw) {
  const s = String(raw ?? '').trim().toLowerCase()
  if (s === '') return ''
  if (LEVELS.includes(s)) return s
  throw new Error(`未知层级 ${JSON.stringify(raw)}（global / mode / workspace）`)
}

export function normalizeType(raw) {
  const s = String(raw ?? '').trim().toLowerCase()
  return TYPES.includes(s) ? s : 'project' // 模型手滑不拦保存，归 project
}

export function normalizeOrigin(raw) {
  const s = String(raw ?? '').trim().toLowerCase()
  return s === 'agent' || s === 'imported' ? s : 'manual'
}

// ── 工作区键 ─────────────────────────────────────────────────────────────

/**
 * 把工作区绝对路径折成单个文件系统安全段（V4 同一算法：分隔符与盘符冒号折成
 * 连字符，如 D:\新工作\黄甲 → d--新工作-黄甲）。Windows 路径不分大小写：同一
 * 工作区大小写不同的写法归到同一个键。原始路径与展示名记在 _workspace.json。
 */
export function workspaceKeyOf(cwd, platform = process.platform) {
  let s = typeof cwd === 'string' ? cwd.trim() : ''
  if (!s) return ''
  try {
    s = path.resolve(s)
  } catch {
    // 用清洗后的原串
  }
  if (platform === 'win32') s = s.toLowerCase()
  const key = s.replace(/\\/g, '/').replace(/[/:]/g, '-')
  if (key.length > 180) return 'ws-' + createHash('sha1').update(key).digest('hex').slice(0, 16)
  return key
}

/** 目录键能否安全地当目录名：不含路径分隔符、不是 . / ..、不以 _ 或 . 起头、长度受控。 */
export function safeDirKey(key) {
  return typeof key === 'string' && key !== '' && key.length <= 200 && key !== '.' && key !== '..'
    && !key.startsWith('_') && !key.startsWith('.') && !/[/:\\]/.test(key)
}

/** 工作区展示名：路径末段。 */
export function workspaceName(wsPath) {
  const p = String(wsPath ?? '').replace(/[\\/]+$/, '')
  const last = p.split(/[\\/]/).pop() || ''
  return last || String(wsPath ?? '')
}

// ── 引用键（条目名）──────────────────────────────────────────────────────

const MAX_NAME = 64
// 合法名称：汉字 / 小写字母 / 数字，连字符只能在中间。
const nameRe = /^[\p{Script=Han}a-z0-9][\p{Script=Han}a-z0-9-]{0,63}$/u
const nameBadRe = /[^\p{Script=Han}a-z0-9-]+/gu
const RESERVED_NAMES = new Set(['memory'])

export function validName(s) {
  return typeof s === 'string' && nameRe.test(s) && !s.endsWith('-') && !RESERVED_NAMES.has(s)
}

/** 把任意串折成合法名称（NFKC、小写、非法字符段折成连字符、截到上限）；折不出返回 ''。 */
export function normalizeName(raw) {
  let s = String(raw ?? '').normalize('NFKC').trim().toLowerCase()
  s = s.replace(nameBadRe, '-').replace(/^-+|-+$/g, '')
  const runes = [...s]
  if (runes.length > MAX_NAME) s = runes.slice(0, MAX_NAME).join('').replace(/-+$/g, '')
  return s === '' || RESERVED_NAMES.has(s) ? '' : s
}

/** 依次把标题、摘要折成名称；都折不出的用三者的哈希兜底。 */
export function deriveName(title, summary, body) {
  for (const s of [title, summary]) {
    const n = normalizeName(s)
    if (n) return n
  }
  return 'm-' + createHash('sha256').update(String(title) + '\x00' + String(summary) + '\x00' + String(body)).digest('hex').slice(0, 6)
}

// ── 归属位置与可见范围 ───────────────────────────────────────────────────

/**
 * 归属位置。level=global 时 mode/ws 恒空；level=mode 时 ws 空；level=workspace
 * 时 mode 与 ws 都必填（工作空间隶属于模式）。
 */
export function locOf(level, mode = '', ws = '') {
  if (level === 'global') return { level, mode: '', ws: '' }
  if (level === 'mode') return { level, mode: normalizeMode(mode), ws: '' }
  return { level: 'workspace', mode: normalizeMode(mode), ws: String(ws ?? '') }
}

export function validLoc(loc) {
  if (!loc || !LEVELS.includes(loc.level)) return false
  if (loc.level === 'global') return true
  if (!normalizeMode(loc.mode) || normalizeMode(loc.mode) !== loc.mode) return false
  if (loc.level === 'mode') return loc.ws === ''
  return safeDirKey(loc.ws)
}

/** 库内唯一键：层级/模式/工作区键/名称。 */
export function keyOf(loc, name) {
  return [loc.level, loc.mode || '', loc.ws || '', name].join('/')
}

export function keyOfEntry(e) {
  return keyOf(e, e.name)
}

/**
 * 会话可见范围。mode 空 = 无预设（只看全局层）；ws 空 = 无工作区（不看工作空间层）。
 */
export function makeScope({ mode, ws, wsPath, wsName } = {}) {
  const m = normalizeMode(mode)
  const k = m ? workspaceKeyOf(wsPath ?? ws) : ''
  return { mode: m, ws: k, wsPath: k ? String(wsPath ?? ws) : '', wsName: k ? (wsName || workspaceName(wsPath ?? ws)) : '' }
}

/** 硬隔离落点：条目是否落在会话可见范围内。 */
export function visibleIn(entry, scope) {
  if (entry.level === 'global') return true
  if (!scope || !scope.mode || entry.mode !== scope.mode) return false
  if (entry.level === 'mode') return true
  return entry.level === 'workspace' && scope.ws !== '' && entry.ws === scope.ws
}

/** 模拟「一个落在这个位置上的会话」的可见范围（撞名检查、预览用）。 */
export function scopeOfLoc(loc) {
  if (loc.level === 'global') return { mode: '', ws: '', wsPath: '', wsName: '' }
  return makeScope({ mode: loc.mode, wsPath: loc.level === 'workspace' ? loc.ws : '' })
}

// ── 条目状态 ─────────────────────────────────────────────────────────────

/** 由头里的字段推导状态（不单独存）。 */
export function statusOf(e) {
  if (e.archivedAt) return 'archived'
  if (e.supersededBy || e.invalidReason || e.invalidAt) return 'invalid'
  if (e.pinned) return 'pinned'
  return 'active'
}

/** 在用 = 未归档且未失效。 */
export function isLive(e) {
  const s = statusOf(e)
  return s === 'active' || s === 'pinned'
}

export function displayTitle(e) {
  return oneLine(e.title) || e.name
}

/** 向量化用的全文：标题（没给标题用名称——名称常是「取费规矩」这样的语义键）+ 摘要 + 正文 + 标签。 */
export function entryText(e) {
  return [displayTitle(e), e.summary, e.body, ...(e.tags || [])].filter(Boolean).join('\n')
}

export function oneLine(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim()
}

// ── 时间（UTC，秒精度；0 = 未知）────────────────────────────────────────

export function fmtTime(ms) {
  return ms ? new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z') : ''
}

export function parseTime(s) {
  const raw = String(s ?? '').trim()
  if (!raw) return 0
  let t = Date.parse(raw)
  if (Number.isNaN(t) && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(raw)) t = Date.parse(raw.replace(' ', 'T') + 'Z')
  return Number.isNaN(t) ? 0 : t
}

// ── 脱敏（V4 mnemo sanitize.go 原样搬入，补了一条本项目的运行时令牌形态）────

const REDACTED = '[REDACTED_SECRET]'

// 先具体后宽泛：Bearer → 各家前缀 → AKIA → 命令行键值 → key= 赋值。
const SECRET_RES = [
  /\bBearer[ \t]+[A-Za-z0-9._~+/-]{16,}=*/gi,
  /sk-[A-Za-z0-9_-]{20,}/g,
  /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})/g,
  /\bAIza[0-9A-Za-z_-]{35}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  // --runtime-key <值> / --api-key <值>：保留键名，只换值。
  /(--?[a-z]*(?:runtime[-_]?key|api[-_]?key|token|secret)\s+)[A-Za-z0-9._-]{16,}/gi,
]

// key=值 / "token": "值" 形态：保留键名、键侧引号、分隔符与值侧引号，只换值。
const ASSIGN_RE = /\b(api[_-]?key|token|secret|password)\b(["']?)(\s*[:=]\s*)(["']?)[^\s"']{8,}/gi

/** 脱敏，返回替换后的文本与替换次数（计数进日志，不记原文）。 */
export function sanitize(text) {
  let n = 0
  let s = String(text ?? '')
  for (const re of SECRET_RES) {
    s = s.replace(re, (m, keep) => {
      n += 1
      return keep === undefined ? REDACTED : keep + REDACTED
    })
  }
  s = s.replace(ASSIGN_RE, (_m, key, q1, sep, q2) => {
    n += 1
    return key + q1 + sep + q2 + REDACTED
  })
  return { text: s, count: n }
}

// ── 文件头（--- 围栏里的「键: 值」行）───────────────────────────────────
//
// 不引 YAML 库：只认单行 `键: 值`、行内列表 `键: [a, b]` 与紧随其后的 `- 项` 多行
// 列表。值两侧成对引号会剥掉。认不出的头行原样留着，写回时跟在已知键后面——用户
// 手加的键不会因为保存一次就丢。键序固定，所以同一份条目永远写出同一串字节。

const FM_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/
// 不加引号就会被 YAML 读成数字的头面。
const FM_NUMBER_LIKE = /^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/

export const FM_KNOWN = new Set([
  'name', 'title', 'summary', 'type', 'pinned', 'tags', 'origin', 'session',
  'created', 'updated', 'invalid_at', 'superseded_by', 'invalid_reason', 'archived',
])

function unquote(v) {
  if (v.length >= 2) {
    if (v[0] === '"' && v[v.length - 1] === '"') return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    if (v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'")
  }
  return v
}

function splitList(inner) {
  if (!inner.trim()) return []
  const out = []
  for (const part of inner.split(',')) {
    const p = unquote(part.trim())
    if (p) out.push(p)
  }
  return out
}

/** 把文件内容拆成头与正文。没有围栏、或围栏没闭合时，整份都是正文。 */
export function splitFrontmatter(data) {
  const s = String(data).replace(/\r\n/g, '\n')
  const lines = s.split('\n')
  const out = { hasFM: false, values: {}, lists: {}, extra: [], body: s }
  if (lines[0]?.trim() !== '---') return out
  let end = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      end = i
      break
    }
  }
  if (end < 0) return out // 开了没闭合：按正文处理，不做半截解析
  out.hasFM = true
  out.body = lines.slice(end + 1).join('\n')
  const head = lines.slice(1, end)
  for (let j = 0; j < head.length;) {
    const line = head[j]
    const cut = line.indexOf(':')
    const key = cut < 0 ? '' : line.slice(0, cut).trim().toLowerCase()
    if (cut < 0 || !FM_KEY_RE.test(key)) {
      if (line.trim()) out.extra.push(line.trim())
      j++
      continue
    }
    const start = j
    const val = line.slice(cut + 1).trim()
    if (val.startsWith('[') && val.endsWith(']')) {
      out.lists[key] = splitList(val.slice(1, -1))
    } else if (val === '') {
      // 空值：紧随其后的 `- 项` 行是它的列表。
      const items = []
      while (j + 1 < head.length) {
        const next = head[j + 1].trim()
        if (!next.startsWith('-')) break
        items.push(unquote(next.slice(1).trim()))
        j++
      }
      if (items.length) out.lists[key] = items
    } else {
      out.values[key] = val
    }
    if (!FM_KNOWN.has(key)) out.extra.push(...head.slice(start, j + 1).map((l) => l.trim()))
    j++
  }
  return out
}

function isTruthy(s) {
  return /^(true|yes|on|1)$/i.test(String(s ?? '').trim())
}

const tagBadRe = /[,#[\]'"\\\r\n]/

/** 清洗标签：压成单行、去掉会破坏行内列表的字符、去重、限个数。 */
export function cleanTags(tags) {
  const out = []
  for (const raw of Array.isArray(tags) ? tags : []) {
    let t = String(raw ?? '').replace(/\n/g, ' ').replace(tagBadRe, '').trim()
    t = t.replace(/^[-?:,[\]{}#&*!|>'"%@`\s]+/, '')
    if (!t || out.includes(t)) continue
    out.push(t)
    if (out.length >= 20) break
  }
  return out
}

/** 从文件内容解析条目。name 是文件名（去扩展名）——它是身份，头里的 name 只作参考。 */
export function parseEntry(data, name) {
  const p = splitFrontmatter(data)
  const e = {
    name,
    title: oneLine(p.values.title),
    summary: oneLine(p.values.summary),
    body: p.body.replace(/^\n+|\n+$/g, ''),
    type: normalizeType(p.values.type),
    pinned: isTruthy(p.values.pinned),
    tags: cleanTags(p.lists.tags),
    origin: normalizeOrigin(p.values.origin),
    session: oneLine(p.values.session),
    created: parseTime(p.values.created),
    updated: parseTime(p.values.updated),
    invalidAt: parseTime(p.values.invalid_at),
    supersededBy: normalizeName(p.values.superseded_by),
    invalidReason: oneLine(p.values.invalid_reason),
    archivedAt: parseTime(p.values.archived),
    extra: p.extra,
  }
  if (!e.updated) e.updated = e.created
  if (!e.created) e.created = e.updated
  return e
}

function fmNeedsQuote(s) {
  if (!s) return false
  if (/[-?:,[\]{}#&*!|>'"%@` ]/.test(s[0]) || s.includes(': ') || s.includes(' #')) return true
  if (FM_NUMBER_LIKE.test(s)) return true
  return /^(true|false|null|yes|no|on|off|~)$/i.test(s.split(' ')[0])
}

function fmScalar(s) {
  const v = oneLine(s)
  return v === '' || !fmNeedsQuote(v) ? v : JSON.stringify(v)
}

/** 把条目写成文件内容（键序固定，同一份条目同一串字节）。 */
export function renderEntryFile(e) {
  const out = ['---']
  const put = (key, val) => out.push(`${key}: ${fmScalar(val)}`)
  put('name', e.name)
  if (e.title) put('title', e.title)
  if (e.summary) put('summary', e.summary)
  put('type', e.type)
  if (e.pinned) out.push('pinned: true')
  if (e.tags?.length) out.push(`tags: [${e.tags.join(', ')}]`)
  put('origin', e.origin)
  if (e.session) put('session', e.session)
  put('created', fmtTime(e.created))
  put('updated', fmtTime(e.updated))
  if (e.invalidAt) put('invalid_at', fmtTime(e.invalidAt))
  if (e.supersededBy) put('superseded_by', e.supersededBy)
  if (e.invalidReason) put('invalid_reason', e.invalidReason)
  if (e.archivedAt) put('archived', fmtTime(e.archivedAt))
  for (const line of e.extra || []) out.push(line)
  out.push('---')
  const body = String(e.body ?? '').replace(/^\n+|\n+$/g, '')
  if (body) out.push(body)
  return out.join('\n') + '\n'
}

/** 脱敏条目的文本字段（标题 / 摘要 / 正文 / 标签都是模型产出文本），返回替换总次数。 */
export function sanitizeEntry(e) {
  let total = 0
  for (const k of ['title', 'summary', 'body']) {
    const r = sanitize(e[k])
    e[k] = r.text
    total += r.count
  }
  const tags = []
  for (const t of e.tags || []) {
    const r = sanitize(t)
    total += r.count
    tags.push(r.text)
  }
  e.tags = cleanTags(tags)
  e.title = oneLine(e.title)
  e.summary = oneLine(e.summary)
  return total
}
