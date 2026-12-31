#!/usr/bin/env node
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// 记忆索引（ZCode 的 MEMORY.md）体检、瘦身与防超限拦截。
//
// ZCode 每个会话把 MEMORY.md 全量放进上下文，硬上限 25,000 字符（JS 字符串长度）且 200 行——
// 超限只加载前 200 行、并在 25,000 字符内最后一个空格处截断，排在后面的记忆条目整个看不见。
// 索引由各记忆文件的 description 一行拼成，所以「控制索引大小」=「控制 description 长度」。
//
//   node scripts/memory-index-check.mjs              体检（超限退出码 1；≥90% 标警）
//   node scripts/memory-index-check.mjs --top 15     另列最长的 15 条描述
//   node scripts/memory-index-check.mjs --json
//   node scripts/memory-index-check.mjs --self-test  量具自测；本机有记忆目录时顺带报一句现况（不红）
//   node scripts/memory-index-check.mjs --apply-descs <map.json>
//                                                    索引瘦身：{"文件.md": "一行短描述"}，原描述全文无损移入正文
//                                                    （已移入过的文件可再瘦，第二段起用「原索引描述全文·再瘦身」标记）
//   node scripts/memory-index-check.mjs --install-hook [--post] | --uninstall-hook [--dry-run]
//                                                    装 / 撤工作空间 hook（<仓库>/.zcode/config.json，不入库，下个会话生效；
//                                                    默认挂 PreToolUse + SessionStart，--post 加挂写后复量）
//   node scripts/memory-index-check.mjs --hook pre|session|post
//                                                    hook 模式：stdin 读事件载荷，有话说才输出一行 JSON
//
// hook 挂点由本脚本承担（量具自己出错一律静默放行，不因为体检坏了挡工作）：
//   PreToolUse   Write|Edit      落在记忆目录的写入先预测写后索引：会超限且不比现状小 → 拦（decision block，理由里给做法）
//   SessionStart                开场报一句现况；超限时点名本会话看不到的记忆
//   PostToolUse  （默认不挂）    写后复量：超限或进入 90% 区且比上次提示时又大了 → 提示；脚本直写记忆目录时只有这一道，
//                               要的话 --install-hook --post（或自己往 .zcode/config.json 的 PostToolUse 加一条 matcher 含 Bash 的 --hook post）
//
// 记忆目录 = ~/.zcode/cli/memories/projects/<目录名小写>-<sha256(项目路径小写) 前 16 位>/memory

export const LIMIT_CHARS = 25_000
export const LIMIT_LINES = 200
export const WARN_RATIO = 0.9
const STATE_NAME = 'memory-index-state.json'
const MOVED_MARK = '**原索引描述全文**'
const RESLIM_MARK = '**原索引描述全文·再瘦身**' // 已移入过一次的文件再瘦身时用（描述会长回来，2027-01-01 第二批就撞上）
const SELF = fileURLToPath(import.meta.url)
const REPO_ROOT = path.resolve(path.dirname(SELF), '..')

const fmt = (n) => n.toLocaleString('en-US')
const pct = (chars) => `${Math.floor((chars / LIMIT_CHARS) * 100)}%`
const HOWTO = 'node scripts/memory-index-check.mjs --top 10 列最长的描述，--apply-descs <json> 把原描述移入正文并压成一行'

// ---------- 度量（口径 = ZCode formatProjectMemoryIndexContent）----------

export function stripIndex(text) {
  // 去 frontmatter → 去顶层 HTML 注释 → trim
  return text.replace(/^---\s*\n[\s\S]*?---\s*\n?/u, '').replace(/<!--[\s\S]*?-->/gu, '').trim()
}

export function measure(text) {
  const t = stripIndex(text)
  const lines = t ? t.split('\n').length : 0
  return { chars: t.length, lines, over: t.length > LIMIT_CHARS || lines > LIMIT_LINES }
}

export function loadedPart(text) {
  // ZCode 超限时实际加载的那一段
  const t = stripIndex(text)
  const lines = t ? t.split('\n') : []
  let loaded = lines.length > LIMIT_LINES ? lines.slice(0, LIMIT_LINES).join('\n') : t
  if (loaded.length > LIMIT_CHARS) {
    const k = loaded.lastIndexOf(' ', LIMIT_CHARS)
    loaded = loaded.slice(0, k > 0 ? k : LIMIT_CHARS)
  }
  return loaded
}

export function indexEntries(text) {
  // 索引行形如 `- [name](file.md) — description`
  const t = stripIndex(text)
  const out = []
  for (const m of t.matchAll(/^- \[([^\]\n]+)\]\(([^)\n]+)\) — ([^\n]*)$/gm)) {
    out.push({ name: m[1], file: m[2], desc: m[3].replace(/\r$/, ''), start: m.index, end: m.index + m[0].length })
  }
  return out
}

export function hiddenEntries(text) {
  // 被截掉的记忆：整条不可见，或只剩半条
  const loaded = loadedPart(text)
  return indexEntries(text).filter((e) => e.end > loaded.length).map((e) => e.name)
}

// ---------- 记忆文件 ----------

function unquoteScalar(s, q) {
  return q === '"' ? s.replace(/\\"/g, '"').replace(/\\\\/g, '\\') : s.replace(/''/g, "'")
}

export function frontmatterValue(fm, key) {
  // 索引行里的 description 是 frontmatter 按 YAML 解析后的值（实证：带引号的去引号、折行的续行并成空格）
  const lines = fm.split(/\r?\n/)
  const re = new RegExp(`^${key}:[ \\t]*(.*)$`)
  const i = lines.findIndex((l) => re.test(l))
  if (i < 0) return ''
  const v = re.exec(lines[i])[1].trim()
  const body = lines.slice(i + 1)
  if (/^[|>][+-]?$/.test(v)) {
    // 块标量：随后缩进的行；> 折行并成空格、| 保留换行
    const block = []
    for (const l of body) {
      if (l.trim() === '') { block.push(''); continue }
      if (!/^\s/.test(l)) break
      block.push(l.trim())
    }
    while (block.length && block[block.length - 1] === '') block.pop()
    return block.join(v[0] === '>' ? ' ' : '\n').trim()
  }
  if (/^["']/.test(v)) {
    const q = v[0]
    if (v.length > 1 && v.endsWith(q)) return unquoteScalar(v.slice(1, -1), q)
    const parts = [v.slice(1)]
    for (const l of body) {
      const k = l.indexOf(q)
      if (k < 0) { parts.push(l.trim()); continue }
      parts.push(l.slice(0, k))
      break
    }
    return unquoteScalar(parts.join(' ').trim(), q)
  }
  // 明文：缩进的续行并成空格；「 #」开头的尾巴照抄（ZCode 先按 YAML 解析，原行里被当成注释砍掉的 # 尾巴按原行补回）
  const parts = [v]
  for (const l of body) {
    if (l.trim() === '' || !/^\s/.test(l)) break
    parts.push(l.trim())
  }
  return parts.join(' ').trim()
}

export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  return m ? { name: frontmatterValue(m[1], 'name'), description: frontmatterValue(m[1], 'description') } : null
}

export function readIndexLabels(text) {
  // 现有索引行方括号里的标签——ZCode 重建索引时沿用旧行的标签（早期记忆是中文短标题），不一定等于 frontmatter 的 name
  return new Map(indexEntries(text).map((e) => [e.file, e.name]))
}

export function readMemoryFiles(dir) {
  if (!fs.existsSync(dir)) return null
  const indexPath = path.join(dir, 'MEMORY.md')
  const labels = fs.existsSync(indexPath) ? readIndexLabels(fs.readFileSync(indexPath, 'utf8')) : new Map()
  const out = []
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!ent.isFile() || !ent.name.endsWith('.md') || ent.name === 'MEMORY.md') continue
    const fm = parseFrontmatter(fs.readFileSync(path.join(dir, ent.name), 'utf8'))
    if (!fm) continue
    const name = fm.name || ent.name.replace(/\.md$/, '')
    // 索引行里的描述 = frontmatter 按 YAML 解析后的值；标签沿用现有索引行
    out.push({ file: ent.name, name, desc: fm.description, label: labels.get(ent.name) || name })
  }
  return out
}

export function simulateIndex(files, eol = '\n') {
  return ['# Memory Index', '', ...files.map((f) => `- [${f.label ?? f.name}](${f.file}) — ${f.desc}`), ''].join(eol)
}

export function memoryKeyFor(root) {
  const p = path.resolve(root).toLowerCase()
  const h = crypto.createHash('sha256').update(p, 'utf8').digest('hex').slice(0, 16)
  return `${path.basename(p)}-${h}`
}

export function memoryDirFor(root, home = os.homedir()) {
  return path.join(home, '.zcode', 'cli', 'memories', 'projects', memoryKeyFor(root), 'memory')
}

// ---------- 预测与判定 ----------

export function predictWrite(files, target, eol) {
  // 一次写入之后的索引度量：target = { file, name, desc }（文件已在索引里就替换那条并沿用标签，否则按 name 新增）
  const has = files.some((f) => f.file === target.file)
  const next = has ? files.map((f) => (f.file === target.file ? { ...f, name: target.name, desc: target.desc } : f)) : [...files, { label: target.name, ...target }]
  return { before: measure(simulateIndex(files, eol)), after: measure(simulateIndex(next, eol)), isNew: !has }
}

export function decidePre(before, after, isNew) {
  // block：会把索引顶过线；warn-over：已经超线、这次没变大（放行，但提醒还得瘦）；warn-near：进 90% 区
  if (after.over) return after.chars > before.chars || after.lines > before.lines || isNew ? 'block' : 'warn-over'
  return after.chars >= LIMIT_CHARS * WARN_RATIO ? 'warn-near' : 'ok'
}

export function statusLine(m, count) {
  const flag = m.over ? '超限' : m.chars >= LIMIT_CHARS * WARN_RATIO ? '接近上限' : '正常'
  return `MEMORY.md ${fmt(m.chars)} / ${fmt(LIMIT_CHARS)} 字符（${pct(m.chars)}），${m.lines} / ${LIMIT_LINES} 行，${count ?? '—'} 条，${flag}`
}

function reasonBlock(after, target) {
  return (
    `记忆索引将超限：MEMORY.md 预计 ${fmt(after.chars)} 字符 / ${after.lines} 行（上限 ${fmt(LIMIT_CHARS)} / ${LIMIT_LINES}）。` +
    `这条记忆的 description 有 ${target.desc.length} 字符——压到 150 字左右（只写规则本体加一句「细节在正文」，长清单写进正文）再写；` +
    `要腾空间先给最长的几条瘦身：${HOWTO}。`
  )
}

// ---------- 瘦身：description 换短，原文移入正文 ----------

export function assertPlainScalar(desc) {
  // 新描述必须是能原样进 frontmatter 的单行明文（ZCode 按原文抄进索引，YAML 也认）
  if (typeof desc !== 'string' || !desc.trim()) throw new Error('新描述是空的')
  if (/[\r\n\t]/.test(desc)) throw new Error('新描述必须单行')
  if (desc !== desc.trim()) throw new Error('新描述首尾不要留空白')
  if (/: /.test(desc) || / #/.test(desc)) throw new Error(`新描述里有「: 」或「 #」（YAML 当成映射或注释）：${desc.slice(0, 40)}…`)
  if (/^[-?,[\]{}#&*!|>'"%@`]/.test(desc)) throw new Error(`新描述不能以 ${desc[0]} 开头`)
  if (desc.includes(MOVED_MARK)) throw new Error('新描述里不能带移入标记')
}

export function rewriteMemoryFile(text, nextDesc, stamp) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!m) throw new Error('没有 frontmatter')
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const fmLines = m[1].split(/\r?\n/)
  const di = fmLines.findIndex((l) => l.startsWith('description:'))
  if (di < 0) throw new Error('frontmatter 里没有 description 行')
  const old = frontmatterValue(m[1], 'description')
  // 原描述折成几行的（续行缩进）一并换掉
  let span = 1
  while (di + span < fmLines.length && fmLines[di + span].trim() !== '' && /^\s/.test(fmLines[di + span])) span++
  if (old === nextDesc) return { text, oldDesc: old, changed: false }
  assertPlainScalar(nextDesc)
  // 已移入过一次的也再移（换标记区分批次）；描述会随后续改写长回来，只许移一次等于没有出口
  const mark = text.includes(MOVED_MARK) ? RESLIM_MARK : MOVED_MARK
  const bodyLines = text.slice(m[0].length).split(/\r?\n/)
  const ci = bodyLines.findIndex((l) => l.trim() === '[Current Memory]')
  const hi = bodyLines.findIndex((l) => l.trim() === '[Memory History]')
  if (ci < 0 || hi < 0 || ci > hi) throw new Error('正文缺 [Current Memory] / [Memory History] 段，或两段顺序不对')
  // bodyLines[0] 是紧贴结束 --- 的那个换行本身，重拼时从下一行起，原样保留 frontmatter 后有没有空行
  const head = bodyLines.slice(1, hi)
  while (head.length && head[head.length - 1].trim() === '') head.pop()
  const moved = `${mark}（${stamp} 索引瘦身时从 description 移入正文保存；细节以本节上文为准，两者不一致时以日期更晚的说法为准）：`
  fmLines.splice(di, span, 'description: ' + nextDesc)
  const out = ['---', ...fmLines, '---', ...head, '', moved, '', old, '', ...bodyLines.slice(hi)]
  return { text: out.join(eol), oldDesc: old, changed: true }
}

export function applyDescs(dir, map, stamp, log = console.log) {
  const files = readMemoryFiles(dir)
  if (!files) throw new Error(`记忆目录不存在：${dir}`)
  // 先全部试算，全过了才落盘
  const plan = []
  for (const [file, next] of Object.entries(map)) {
    const full = path.join(dir, file)
    if (!fs.existsSync(full)) throw new Error(`记忆文件不存在：${file}`)
    const r = rewriteMemoryFile(fs.readFileSync(full, 'utf8'), next, stamp)
    if (r.changed) plan.push({ file, full, ...r })
  }
  let saved = 0
  for (const p of plan) {
    fs.writeFileSync(p.full, p.text)
    saved += p.oldDesc.length - map[p.file].length
    log(`  ${String(p.oldDesc.length).padStart(5)} → ${String(map[p.file].length).padStart(4)}  ${p.file}  （原描述已移入正文）`)
  }
  log(`  ${plan.length} 份瘦身，描述合计少了 ${fmt(saved)} 字符`)
  return plan.length
}

// ---------- hook ----------

function readStdin() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve('')
    let s = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (d) => { s += d })
    const done = () => resolve(s)
    process.stdin.on('end', done)
    process.stdin.on('error', done)
  })
}

const emit = (obj) => process.stdout.write(JSON.stringify(obj) + '\n')
const inDir = (file, dir) => {
  const norm = (p) => path.resolve(p).replace(/\\/g, '/').toLowerCase()
  return norm(file).startsWith(norm(dir) + '/')
}

function targetOf(payload, dir) {
  const input = payload.tool_input || {}
  const file = input.file_path
  if (typeof file !== 'string' || !file.toLowerCase().endsWith('.md') || !inDir(file, dir)) return null
  const base = path.basename(file)
  if (base.toLowerCase() === 'memory.md') return { base, guard: true }
  const full = path.join(dir, base)
  const entryOf = (text) => {
    const fm = parseFrontmatter(text)
    return { base, name: (fm && fm.name) || base.replace(/\.md$/i, ''), desc: fm ? fm.description : '' }
  }
  if (payload.tool_name === 'Write') return typeof input.content === 'string' ? entryOf(input.content) : null
  if (payload.tool_name === 'Edit') {
    if (!fs.existsSync(full)) return null
    const { old_string, new_string, replace_all } = input
    if (typeof old_string !== 'string' || typeof new_string !== 'string' || !old_string) return null
    const cur = fs.readFileSync(full, 'utf8')
    // 函数替换：new_string 里的 $& 之类不当替换模式
    return entryOf(replace_all ? cur.split(old_string).join(new_string) : cur.replace(old_string, () => new_string))
  }
  return null
}

function statePathFor(a) {
  return path.join(a.project || REPO_ROOT, '.zcode', STATE_NAME)
}

function readState(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
}

export async function hookMain(a) {
  let payload = {}
  try {
    const raw = await readStdin()
    if (raw.trim()) payload = JSON.parse(raw)
  } catch {
    return // 载荷不是 JSON：放行
  }
  const dir = resolveDir(a, payload)
  if (!dir) return
  const files = readMemoryFiles(dir)
  if (!files) return
  const real = fs.existsSync(path.join(dir, 'MEMORY.md')) ? fs.readFileSync(path.join(dir, 'MEMORY.md'), 'utf8') : ''
  const eol = real.includes('\r\n') ? '\r\n' : '\n'
  const simulated = measure(simulateIndex(files, eol))

  if (a.hook === 'pre') {
    const target = targetOf(payload, dir)
    if (!target) return
    if (target.guard) return emit({ decision: 'block', reason: 'MEMORY.md 是 ZCode 按各记忆文件的 description 生成的索引，不要手改——改对应记忆文件的 description（细节写进正文）。' })
    const { before, after, isNew } = predictWrite(files, { file: target.base, name: target.name, desc: target.desc }, eol)
    const verdict = decidePre(before, after, isNew)
    if (verdict === 'block') return emit({ decision: 'block', reason: reasonBlock(after, target) })
    if (verdict === 'warn-over') return emit({ additionalContext: `[记忆索引体检] 索引已超线（写后 ${fmt(after.chars)} / ${fmt(LIMIT_CHARS)} 字符），这次没变大已放行——还得继续瘦：${HOWTO}。` })
    if (verdict === 'warn-near') return emit({ additionalContext: `[记忆索引体检] 写后索引 ${fmt(after.chars)} / ${fmt(LIMIT_CHARS)} 字符（${pct(after.chars)}），已放行——再写长描述会被拦，先给最长的几条瘦身：${HOWTO}。` })
    return
  }

  if (a.hook === 'session') {
    if (!real) return
    const m = measure(real)
    if (m.over) {
      const hidden = hiddenEntries(real)
      return emit({ additionalContext: `[记忆索引体检] MEMORY.md 超限（${fmt(m.chars)} 字符 > ${fmt(LIMIT_CHARS)}，${m.lines} 行）：本会话看不到后 ${hidden.length} 条记忆（${hidden.join('、')}）。先瘦身再记新东西：${HOWTO}。` })
    }
    const near = m.chars >= LIMIT_CHARS * WARN_RATIO || simulated.chars >= LIMIT_CHARS * WARN_RATIO || simulated.over
    return emit({ additionalContext: `[记忆索引体检] ${statusLine(m, files.length)}${near ? '——新写记忆的 description 控制在 150 字以内，写长的会被拦' : ''}；量具 node scripts/memory-index-check.mjs。` })
  }

  if (a.hook === 'post') {
    if (!simulated.over && simulated.chars < LIMIT_CHARS * WARN_RATIO) return
    const sp = statePathFor(a)
    const prev = readState(sp)
    // 同一水位只提示一次：比上次提示时大了 200 字符以上，或刚过线，才再开口
    if (prev && prev.over === simulated.over && simulated.chars - prev.chars < 200) return
    try {
      fs.mkdirSync(path.dirname(sp), { recursive: true })
      fs.writeFileSync(sp, JSON.stringify({ chars: simulated.chars, lines: simulated.lines, over: simulated.over, at: new Date().toISOString() }))
    } catch { /* 状态落不了盘就每次都提示，不影响正事 */ }
    const head = simulated.over ? `[记忆索引体检] 索引已超限（按文件重算 ${fmt(simulated.chars)} 字符 > ${fmt(LIMIT_CHARS)}）——下个会话起排在后面的记忆会看不见，` : `[记忆索引体检] 索引进入 90% 区（${fmt(simulated.chars)} / ${fmt(LIMIT_CHARS)} 字符），`
    return emit({ additionalContext: `${head}该瘦身了：${HOWTO}。` })
  }
}

function resolveDir(a, payload = {}) {
  if (a.dir) return a.dir
  const candidates = [a.project, process.env.ZCODE_PROJECT_DIR, process.env.CLAUDE_PROJECT_DIR, payload.cwd, REPO_ROOT].filter(Boolean)
  for (const c of candidates) {
    const d = memoryDirFor(c)
    if (fs.existsSync(d)) return d
  }
  return null
}

// ---------- hook 装卸 ----------

export function buildHookConfig(scriptPath, nodePath, { post = false } = {}) {
  // process hook 只带 command / args / timeoutMs（混进别的键整条会被丢）；默认只挂 PreToolUse 与 SessionStart，
  // 每次调用约 0.1 秒的 node 启动开销只落在写文件与开场上
  const proc = (mode) => [{ type: 'process', command: nodePath, args: [scriptPath, '--hook', mode], timeoutMs: 30000 }]
  const events = {
    PreToolUse: [{ matcher: '^(Write|Edit|ApplyPatch)$', hooks: proc('pre') }],
    SessionStart: [{ matcher: 'startup|resume|clear|compact', hooks: proc('session') }],
  }
  if (post) events.PostToolUse = [{ matcher: '^(Write|Edit|ApplyPatch|Bash)$', hooks: proc('post') }]
  return { enabled: true, events }
}

const isOurs = (h) => h && h.type === 'process' && Array.isArray(h.args) && h.args.some((x) => /[\\/]memory-index-check\.mjs$/.test(String(x)))
const groupsOf = (ev) => (Array.isArray(ev) ? ev.filter((g) => g && typeof g === 'object') : [])
function withoutOurs(events) {
  const out = {}
  for (const [ev, groups] of Object.entries(events && typeof events === 'object' ? events : {})) {
    const kept = groupsOf(groups).map((g) => ({ ...g, hooks: (Array.isArray(g.hooks) ? g.hooks : []).filter((h) => !isOurs(h)) })).filter((g) => g.hooks.length > 0)
    if (kept.length) out[ev] = kept
  }
  return out
}

export function mergeHookConfig(existing, mine) {
  // 摘掉本脚本的旧条目再并入，别人的 hook 原样保留
  const events = withoutOurs(existing && existing.events)
  for (const [ev, groups] of Object.entries(mine.events)) events[ev] = [...(events[ev] || []), ...groups]
  return { ...existing, enabled: true, events }
}

export function stripHookConfig(existing) {
  const src = existing && typeof existing === 'object' ? existing : {}
  const events = withoutOurs(src.events)
  const rest = { ...src }
  delete rest.events
  if (Object.keys(events).length) return { ...rest, events }
  // 事件空了：只剩我们自己写的 enabled 就整个撤掉，别人的键原样留着
  return Object.keys(rest).every((k) => k === 'enabled') ? null : rest
}

export function installHook(a, remove, log = console.log) {
  const root = a.project || REPO_ROOT
  const file = path.join(root, '.zcode', 'config.json')
  let config = {}
  if (fs.existsSync(file)) {
    try {
      config = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch (e) {
      throw new Error(`${file} 不是合法 JSON，先手工处理再装（不覆盖）：${e.message}`)
    }
  }
  const nextHooks = remove ? stripHookConfig(config.hooks) : mergeHookConfig(config.hooks, buildHookConfig(SELF, process.execPath, { post: a.post }))
  const next = { ...config }
  if (nextHooks) next.hooks = nextHooks
  else delete next.hooks
  const summary = nextHooks ? Object.entries(nextHooks.events).map(([ev, gs]) => `${ev}×${gs.length}`).join(' ') : '（无）'
  if (a.dryRun) return log(`[试运行] ${file}\n  hooks: ${JSON.stringify(config.hooks || null)}\n       → ${JSON.stringify(nextHooks)}\n  事件：${summary}`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n')
  log(`${remove ? '已撤' : '已装'}工作空间 hook：${file}（hooks.enabled=${nextHooks ? nextHooks.enabled : '—'}；事件 ${summary}；${remove ? '' : '下个会话生效，'}本文件不入库）`)
}

// ---------- 体检报告 ----------

export function report(dir, a, log = console.log) {
  const files = readMemoryFiles(dir)
  if (!files) { log(`记忆目录不存在，跳过（${dir}）`); return false }
  const real = fs.existsSync(path.join(dir, 'MEMORY.md')) ? fs.readFileSync(path.join(dir, 'MEMORY.md'), 'utf8') : ''
  const sim = measure(simulateIndex(files, real.includes('\r\n') ? '\r\n' : '\n'))
  const m = real ? measure(real) : sim
  const top = [...files].sort((x, y) => y.desc.length - x.desc.length).slice(0, a.top ?? 8)
  const descTotal = files.reduce((s, f) => s + f.desc.length, 0)
    const hidden = real ? hiddenEntries(real) : []
    if (a.json) {
      log(JSON.stringify({ dir, chars: m.chars, lines: m.lines, limitChars: LIMIT_CHARS, limitLines: LIMIT_LINES, over: m.over, simulatedChars: sim.chars, files: files.length, descTotal, hidden, top: top.map((f) => ({ file: f.file, chars: f.desc.length })) }, null, 2))
      return m.over
    }
    log(`记忆索引体检  ${dir}`)
    log(`  MEMORY.md     ${statusLine(m, files.length)}${real ? '' : '（盘上没有索引，按文件重算）'}`)
    log(`  按文件重算   ${fmt(sim.chars)} 字符——索引由这 ${files.length} 条记忆的 description 拼成${real && sim.chars > m.chars ? '，盘上索引还没跟上' : ''}`)
  if (hidden.length) log(`  被截掉       ${hidden.length} 条：${hidden.join('、')}`)
  log(`  描述合计     ${fmt(descTotal)} 字符，最长 ${top.length} 条：`)
  for (const f of top) log(`   ${String(f.desc.length).padStart(5)}  ${f.file.padEnd(52)} ${f.desc.slice(0, 46).replace(/\s+/g, ' ')}`)
  if (m.over) log(`  做法         ${HOWTO}`)
  return m.over
}

// ---------- 自测 ----------

function selfTest() {
  let pass = 0
  let fail = 0
  const check = (name, cond) => { if (cond) pass++; else { fail++; console.log('  ✗', name) } }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'memidx-'))
  const entry = (name, n) => `- [${name}](${name}.md) — ${'x'.repeat(n)}`
  // 造假项目：记忆目录按真实算法落位，文件与索引齐备
  const fakeProject = (name, lens) => {
    const proj = path.join(tmp, name)
    const dir = memoryDirFor(proj)
    fs.mkdirSync(dir, { recursive: true })
    const list = lens.map((n, i) => ({ file: `p${i}.md`, name: `p${i}`, desc: 'x'.repeat(n) }))
    for (const f of list) fs.writeFileSync(path.join(dir, f.file), `---\nname: ${f.name}\ndescription: ${f.desc}\n---\n[Current Memory]\nx\n\n[Memory History]\n`)
    fs.writeFileSync(path.join(dir, 'MEMORY.md'), simulateIndex(list, '\r\n'))
    return { proj, dir, list }
  }
  try {
    // 1 度量：去 frontmatter 与 HTML 注释；字符线 25,000、行线 200
    check('25000 字符不超、25001 超', !measure(entry('a', LIMIT_CHARS - 14)).over && measure(entry('a', LIMIT_CHARS - 13)).over)
    check('200 行不超、201 行超', !measure(Array.from({ length: 200 }, (_, i) => entry('e' + i, 1)).join('\n')).over && measure(Array.from({ length: 201 }, (_, i) => entry('e' + i, 1)).join('\n')).over)
    check('frontmatter 与 HTML 注释不计', measure('---\nname: x\n---\n<!-- 注释 ' + 'y'.repeat(30000) + ' -->\n' + entry('a', 10)).chars < 60)
    // 2 被截条目：前三条可见、卡在截点的那条与其后的整条不可见
    const big = ['# Memory Index', '', entry('k1', 9000), entry('k2', 9000), entry('k3', 6000), entry('cut-here', 4000), entry('k5', 100)].join('\n')
    check('截点那条与其后的被截', JSON.stringify(hiddenEntries(big)) === JSON.stringify(['cut-here', 'k5']))
    check('不超限时没有被截条目', hiddenEntries(entry('a', 100)).length === 0)
    // 3 frontmatter 解析（按 YAML）：明文 / 带引号 / 折行续行 / 块标量 / 缺 description / 缺 name 回落文件名；跳过 MEMORY.md 与非文件
    const fmDir = path.join(tmp, 'fm')
    fs.mkdirSync(fmDir)
    fs.mkdirSync(path.join(fmDir, 'sub.md'))
    fs.writeFileSync(path.join(fmDir, 'plain.md'), '---\nname: plain\ndescription: 明文描述\nmetadata:\n  type: user\n---\n[Current Memory]\nx\n\n[Memory History]\n')
    fs.writeFileSync(path.join(fmDir, 'quoted.md'), '---\nname: quoted\ndescription: "带引号描述"\n---\n[Current Memory]\nx\n\n[Memory History]\n')
    fs.writeFileSync(path.join(fmDir, 'bare.md'), '---\nmetadata:\n  type: user\n---\nx\n\n[Memory History]\n')
    fs.writeFileSync(path.join(fmDir, 'folded.md'), '---\nname: folded\ndescription: 第一行\n  第二行\n  第三行\nmetadata:\n  type: reference\n---\nx\n\n[Memory History]\n')
    fs.writeFileSync(path.join(fmDir, 'block.md'), "---\nname: block\ndescription: >\n  折叠的\n  块标量 # 不算注释\nmetadata:\n  type: reference\n---\nx\n\n[Memory History]\n")
    fs.writeFileSync(path.join(fmDir, 'MEMORY.md'), 'not a memory file')
    fs.writeFileSync(path.join(fmDir, 'notes.txt'), 'ignored')
    const files = readMemoryFiles(fmDir)
    check('读文件：跳过 MEMORY.md、非 md 与子目录', files.length === 5)
    check('明文描述原样', files.find((f) => f.file === 'plain.md').desc === '明文描述')
    check('带引号的描述去引号', files.find((f) => f.file === 'quoted.md').desc === '带引号描述')
    check('折行续行并成空格、到下一个键为止', files.find((f) => f.file === 'folded.md').desc === '第一行 第二行 第三行')
    check('块标量 > 折叠', files.find((f) => f.file === 'block.md').desc === '折叠的 块标量 # 不算注释')
    check('明文里「 #」开头的尾巴照抄（#,##0.### 这类格式串不丢）', frontmatterValue('description: xlsx 预览 #,##0.### 崩溃修复\n', 'description') === 'xlsx 预览 #,##0.### 崩溃修复')
    check('缺 name 回落文件名、缺 description 为空', files.find((f) => f.file === 'bare.md').name === 'bare' && files.find((f) => f.file === 'bare.md').desc === '')
    check('目录不存在返回 null', readMemoryFiles(path.join(tmp, 'nope')) === null)
    // 4 模拟索引与真实索引同口径
    check('模拟索引 = 标题 + 空行 + 每文件一行', measure(simulateIndex(files)).lines === 2 + files.length && measure(simulateIndex(files)).chars === ('# Memory Index\n\n' + files.map((f) => `- [${f.name}](${f.file}) — ${f.desc}`).join('\n')).length)
    // 5 记忆目录键
    check('目录键 = 目录名小写-sha256(路径小写) 前 16 位', memoryKeyFor('C:\\AI\\Gaea') === 'gaea-bdd39b8115e76892' && memoryKeyFor('c:/ai/gaea/') === 'gaea-bdd39b8115e76892')
    check('记忆目录位置', memoryDirFor('C:\\AI\\Gaea', 'C:\\Users\\u').replace(/\\/g, '/').endsWith('/.zcode/cli/memories/projects/gaea-bdd39b8115e76892/memory'))
    // 6 预测与判定
    const many = Array.from({ length: 40 }, (_, i) => ({ file: `m${i}.md`, name: `m${i}`, desc: 'x'.repeat(600) }))
    const base = measure(simulateIndex(many))
    const grow = predictWrite(many, { file: 'm0.md', name: 'm0', desc: 'x'.repeat(1300) }, '\n')
    check('长胖过线 → block', !base.over && base.chars > 24000 && grow.after.over && decidePre(grow.before, grow.after, grow.isNew) === 'block')
    const fat = many.map((f) => ({ ...f, desc: 'x'.repeat(700) }))
    const shrink = predictWrite(fat, { file: 'm0.md', name: 'm0', desc: 'x'.repeat(650) }, '\n')
    check('已超线但这次变小 → warn-over', shrink.before.over && shrink.after.over && decidePre(shrink.before, shrink.after, shrink.isNew) === 'warn-over')
    const near = many.map((f, i) => ({ ...f, desc: 'x'.repeat(i ? 540 : 1000) }))
    const nearW = predictWrite(near, { file: 'm39.md', name: 'm39', desc: 'x'.repeat(580) }, '\n')
    check('没过线但进 90% 区 → warn-near', !nearW.before.over && !nearW.after.over && nearW.after.chars >= LIMIT_CHARS * WARN_RATIO && decidePre(nearW.before, nearW.after, nearW.isNew) === 'warn-near')
    const roomy = many.map((f) => ({ ...f, desc: 'x'.repeat(300) }))
    const ok = predictWrite(roomy, { file: 'new.md', name: 'new', desc: '短' }, '\n')
    check('宽裕 → ok，新文件按新增一行算', decidePre(ok.before, ok.after, ok.isNew) === 'ok' && ok.isNew && ok.after.lines === ok.before.lines + 1)
    // 7 瘦身改写：原文移入 [Current Memory] 末尾、[Memory History] 之前，frontmatter 其余键原样
    const one = '---\nname: decide\ndescription: 很长很长的原描述——细节甲、细节乙\nmetadata:\n  type: feedback\n---\n[Current Memory]\n规则一句。\n\n**Why:** 理由。\n\n**How to apply:** 做法。\n\n[Memory History]\n- [retired] 旧规则\n'
    const r = rewriteMemoryFile(one, '规则一句（细节在正文）', '2026-12-26')
    check('描述已换、原文在 How 与 [Memory History] 之间', r.changed && /^description: 规则一句（细节在正文）$/m.test(r.text) && r.text.indexOf('细节甲、细节乙') > r.text.indexOf('**How to apply:**') && r.text.indexOf('细节甲、细节乙') < r.text.indexOf('[Memory History]') && r.text.endsWith('[Memory History]\n- [retired] 旧规则\n'))
    check('frontmatter 其余键原样、段序不变、frontmatter 后不多出空行', /^---\nname: decide\ndescription: [^\n]+\nmetadata:\n  type: feedback\n---\n\[Current Memory\]\n规则一句。\n\n\*\*Why:\*\*/m.test(r.text) && rewriteMemoryFile(one.replace('---\n[Current Memory]', '---\n\n[Current Memory]'), '新描述', '2026-12-26').text.includes('---\n\n[Current Memory]'))
    check('带引号的原描述去引号后移入', !rewriteMemoryFile('---\nname: q\ndescription: "原描述"\n---\n[Current Memory]\nx\n\n[Memory History]\n', '新', '2026-12-26').text.includes('"原描述"'))
    const fr = rewriteMemoryFile('---\nname: folded\ndescription: 第一行\n  第二行\nmetadata:\n  type: reference\n---\n[Current Memory]\nx\n\n[Memory History]\n', '新描述', '2026-12-26')
    check('折行的原描述：续行一并换掉、原文整句移入', fr.text.includes('\n第一行 第二行\n\n[Memory History]') && /^description: 新描述\nmetadata:\n  type: reference\n---/m.test(fr.text) && !fr.text.includes('第二行\nmetadata'))
    check('新描述相同则不改', rewriteMemoryFile(one, '很长很长的原描述——细节甲、细节乙', '2026-12-26').changed === false)
    const bad = (d) => { try { rewriteMemoryFile(one, d, '2026-12-26'); return false } catch { return true } }
    check('坏描述一律拒绝（多行 / 冒号空格 / 井号 / 指示符开头 / 空 / 制表）', bad('a\nb') && bad('a: b') && bad('a #b') && bad('- 开头') && bad('  ') && bad('a\tb'))
    const again = rewriteMemoryFile(rewriteMemoryFile(r.text, '规则一句改写版（细节在正文）', '2026-12-27').text, '规则一句', '2026-12-28')
    check('已移入过的再瘦身：换「再瘦身」标记、新一段落在上一段之后', again.changed && again.text.includes('**原索引描述全文**（2026-12-26') && again.text.includes('**原索引描述全文·再瘦身**（2026-12-27') && again.text.includes('**原索引描述全文·再瘦身**（2026-12-28') && again.text.indexOf('规则一句改写版（细节在正文）') > again.text.indexOf('细节甲、细节乙') && again.text.indexOf('规则一句改写版（细节在正文）') < again.text.indexOf('[Memory History]') && (again.text.match(/\*\*原索引描述全文/g) || []).length === 3)
    const crlf = rewriteMemoryFile(one.replace(/\n/g, '\r\n'), '新描述', '2026-12-26').text
    check('CRLF 文件按 CRLF 回写', crlf.includes('\r\n') && !/[^\r]\n/.test(crlf))
    // 8 批量瘦身：先全试算再落盘
    applyDescs(fmDir, { 'plain.md': '短描述一', 'quoted.md': '短描述二' }, '2026-12-26', () => {})
    const after = readMemoryFiles(fmDir)
    check('批量瘦身后描述变短、原文在正文', after.find((f) => f.file === 'plain.md').desc === '短描述一' && fs.readFileSync(path.join(fmDir, 'quoted.md'), 'utf8').includes('带引号描述'))
    check('批量瘦身有一份坏就一份都不写', (() => { try { applyDescs(fmDir, { 'plain.md': '再短', 'quoted.md': '坏: 描述' }, '2026-12-26', () => {}); return false } catch { return readMemoryFiles(fmDir).find((f) => f.file === 'plain.md').desc === '短描述一' } })())
    // 9 hook 装卸：并入已有配置不丢别人的键、幂等、撤销只摘自己的
    const proj = path.join(tmp, 'proj')
    fs.mkdirSync(path.join(proj, '.zcode'), { recursive: true })
    const cfgFile = path.join(proj, '.zcode', 'config.json')
    const foreign = { enabled: true, timeoutMs: 5000, events: { PreToolUse: [{ matcher: '^Bash$', hooks: [{ type: 'process', command: 'x.exe', args: ['y'] }] }], Stop: [{ hooks: [{ type: 'command', command: 'z' }] }] } }
    fs.writeFileSync(cfgFile, JSON.stringify({ mcp: { servers: { x: {} } }, hooks: foreign }, null, 2))
    const ia = { project: proj }
    installHook(ia, false, () => {})
    const c1 = JSON.parse(fs.readFileSync(cfgFile, 'utf8'))
    check('装后：PreToolUse 与 SessionStart 在、别人的 Bash 组与 Stop 组还在、mcp 与 timeoutMs 还在、默认不挂 PostToolUse', c1.mcp.servers.x && c1.hooks.enabled === true && c1.hooks.timeoutMs === 5000 && c1.hooks.events.PreToolUse.length === 2 && c1.hooks.events.PreToolUse[0].hooks[0].command === 'x.exe' && c1.hooks.events.Stop.length === 1 && c1.hooks.events.SessionStart[0].matcher === 'startup|resume|clear|compact' && c1.hooks.events.PreToolUse[1].hooks[0].args.includes('pre') && !c1.hooks.events.PostToolUse)
    check('process hook 只带 type / command / args / timeoutMs', Object.keys(c1.hooks.events.SessionStart[0].hooks[0]).sort().join() === 'args,command,timeoutMs,type')
    check('要写后复量时 PostToolUse 才挂、matcher 含 Bash', buildHookConfig(SELF, process.execPath, { post: true }).events.PostToolUse[0].matcher === '^(Write|Edit|ApplyPatch|Bash)$' && buildHookConfig(SELF, process.execPath).events.PostToolUse === undefined)
    installHook(ia, false, () => {})
    check('重复装是幂等的', JSON.stringify(JSON.parse(fs.readFileSync(cfgFile, 'utf8'))) === JSON.stringify(c1))
    installHook(ia, true, () => {})
    const c2 = JSON.parse(fs.readFileSync(cfgFile, 'utf8'))
    check('撤销后别人的原样、我们的没了', JSON.stringify(c2.hooks) === JSON.stringify(foreign) && c2.mcp.servers.x)
    fs.writeFileSync(cfgFile, '{}')
    installHook(ia, false, () => {})
    installHook(ia, true, () => {})
    check('空配置上装再撤 = 回到没有 hooks 键', JSON.stringify(JSON.parse(fs.readFileSync(cfgFile, 'utf8'))) === '{}')
    // 10 hook 端到端（真进程、真 stdin）
    const over = fakeProject('over', Array(30).fill(850))
    const roomyP = fakeProject('roomy', Array(5).fill(100))
    const nearP = fakeProject('near', Array(30).fill(740))
    const run = (p, mode, payload) => spawnSync(process.execPath, [SELF, '--hook', mode, '--project', p.proj], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8' })
    const out = (r) => ((r.stdout || '').trim() ? JSON.parse(r.stdout) : null)
    const content = (name, n) => `---\nname: ${name}\ndescription: ${'y'.repeat(n)}\n---\n[Current Memory]\nx\n`
    const target = path.join(over.dir, 'new.md')
    const bigWrite = run(over, 'pre', { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: target, content: content('new', 200) } })
    check('Pre：索引已超线时新建记忆 → block、退出码 0、只带 decision 与 reason', bigWrite.status === 0 && out(bigWrite)?.decision === 'block' && /记忆索引将超限/.test(out(bigWrite).reason) && Object.keys(out(bigWrite)).sort().join() === 'decision,reason')
    check('Pre：宽裕 → 无输出', out(run(roomyP, 'pre', { tool_name: 'Write', tool_input: { file_path: path.join(roomyP.dir, 'new.md'), content: content('new', 40) } })) === null)
    check('Pre：不在记忆目录 → 无输出', out(run(over, 'pre', { tool_name: 'Write', tool_input: { file_path: path.join(tmp, 'a.md'), content: 'x' } })) === null)
    check('Pre：手改 MEMORY.md → block', out(run(over, 'pre', { tool_name: 'Edit', tool_input: { file_path: path.join(over.dir, 'MEMORY.md'), old_string: 'a', new_string: 'b' } }))?.decision === 'block')
    check('Pre：Edit 把已有描述改长 → block', out(run(over, 'pre', { tool_name: 'Edit', tool_input: { file_path: path.join(over.dir, 'p0.md'), old_string: 'x'.repeat(850), new_string: 'z'.repeat(900) } }))?.decision === 'block')
    const shrinkEdit = out(run(over, 'pre', { tool_name: 'Edit', tool_input: { file_path: path.join(over.dir, 'p0.md'), old_string: 'x'.repeat(850), new_string: 'z', replace_all: false } }))
    check('Pre：已超线、Edit 改短 → 放行只提醒', shrinkEdit?.additionalContext.includes('已超线') && !shrinkEdit.decision)
    check('Pre：没过线但进 90% 区 → 提醒接近', out(run(nearP, 'pre', { tool_name: 'Edit', tool_input: { file_path: path.join(nearP.dir, 'p0.md'), old_string: 'x'.repeat(740), new_string: 'x'.repeat(1200) } }))?.additionalContext.includes('写后索引'))
    check('Pre：改短到 90% 区以下 → 无输出', out(run(nearP, 'pre', { tool_name: 'Edit', tool_input: { file_path: path.join(nearP.dir, 'p0.md'), old_string: 'x'.repeat(740), new_string: 'x' } })) === null)
    const junk = run(over, 'pre', 'not json')
    check('Pre：载荷不是 JSON → 无输出、退出 0', out(junk) === null && junk.status === 0)
    check('Pre：看不懂的 tool_input → 无输出', out(run(over, 'pre', { tool_name: 'Write', tool_input: { file_path: target } })) === null && out(run(over, 'pre', { tool_name: 'Read', tool_input: { file_path: target } })) === null)
    const sess = out(run(over, 'session', { hook_event_name: 'SessionStart', source: 'startup' }))
    check('Session：超限 → 点名被截条目', sess?.additionalContext.includes('超限') && sess.additionalContext.includes('p28、p29') && !sess.additionalContext.includes('p27'))
    const sessOk = out(run(roomyP, 'session', {}))
    check('Session：正常 → 一句现况', sessOk?.additionalContext.includes('正常') && sessOk.additionalContext.includes('5 条'))
    const stateFile = path.join(over.proj, '.zcode', STATE_NAME)
    check('Post：超限 → 提示并记水位', out(run(over, 'post', { tool_name: 'Bash', tool_input: { command: 'node x.mjs' } }))?.additionalContext.includes('已超限') && readState(stateFile)?.over === true)
    check('Post：水位没变 → 不再啰嗦', out(run(over, 'post', { tool_name: 'Bash', tool_input: { command: 'ls' } })) === null)
    check('Post：宽裕 → 无输出、不落状态', out(run(roomyP, 'post', { tool_name: 'Bash' })) === null && !fs.existsSync(path.join(roomyP.proj, '.zcode', STATE_NAME)))
    check('Post：进入 90% 区 → 提示', out(run(nearP, 'post', { tool_name: 'Edit' }))?.additionalContext.includes('90% 区'))
    // 11 体检报告：超限退出码 1、正常 0（真进程）
    const rep = spawnSync(process.execPath, [SELF, '--dir', over.dir, '--top', '3'], { encoding: 'utf8' })
    check('报告：超限 → 退出码 1、列出被截条目与最长描述', rep.status === 1 && rep.stdout.includes('超限') && rep.stdout.includes('p28、p29') && rep.stdout.includes('p0.md') && rep.stdout.includes('做法'))
    check('报告：正常 → 退出码 0', spawnSync(process.execPath, [SELF, '--dir', roomyP.dir], { encoding: 'utf8' }).status === 0)
    const js = spawnSync(process.execPath, [SELF, '--dir', roomyP.dir, '--json'], { encoding: 'utf8' })
    check('报告：--json 可解析', js.status === 0 && JSON.parse(js.stdout).files === 5)
    check('报告：目录不存在 → 跳过、退出码 0', spawnSync(process.execPath, [SELF, '--dir', path.join(tmp, 'nope')], { encoding: 'utf8' }).status === 0)
    // 12 校准：模拟口径对得上真实索引（盘上 MEMORY.md = 标题行 + 空行 + 每文件一行，标签沿用旧行）
    fs.writeFileSync(path.join(over.dir, 'MEMORY.md'), simulateIndex(over.list, '\r\n').replace('[p0]', '[中文标签]'))
    const realIdx = fs.readFileSync(path.join(over.dir, 'MEMORY.md'), 'utf8')
    const realFiles = readMemoryFiles(over.dir)
    check('校准：现有索引行的标签被沿用', realFiles.find((f) => f.file === 'p0.md').label === '中文标签' && realFiles.find((f) => f.file === 'p1.md').label === 'p1')
    check('校准：真实索引与按文件重算同字符数', measure(realIdx).chars === measure(simulateIndex(realFiles, '\r\n')).chars)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  console.log(`记忆索引量具自测：${pass} 项通过，${fail} 项失败`)
  if (fail) { process.exitCode = 1; return }
  // 顺带报一句本机索引现况（只提示，不让 verify-all 因它变红）
  const dir = resolveDir({})
  const files = dir && readMemoryFiles(dir)
  if (!files) return console.log('本机记忆索引：这个仓库没有记忆目录，跳过')
  const idx = path.join(dir, 'MEMORY.md')
  const m = fs.existsSync(idx) ? measure(fs.readFileSync(idx, 'utf8')) : measure(simulateIndex(files))
  const hidden = fs.existsSync(idx) ? hiddenEntries(fs.readFileSync(idx, 'utf8')) : []
  console.log(`本机记忆索引：${m.over ? '⚠ ' : ''}${statusLine(m, files.length)}${hidden.length ? `——被截 ${hidden.length} 条` : ''}`)
}

// ---------- 入口 ----------

const USAGE = `记忆索引（ZCode MEMORY.md）体检、瘦身与防超限拦截——上限 ${fmt(LIMIT_CHARS)} 字符 / ${LIMIT_LINES} 行
  node scripts/memory-index-check.mjs                       体检（超限退出码 1）
  node scripts/memory-index-check.mjs --top 15 --json       最长描述清单 / JSON
  node scripts/memory-index-check.mjs --apply-descs <json>  索引瘦身：{"文件.md": "一行短描述"}
  node scripts/memory-index-check.mjs --install-hook [--post]
                                                           装工作空间 hook（--uninstall-hook 撤；--dry-run 只看）
  node scripts/memory-index-check.mjs --self-test           自测
其它：--dir <记忆目录>  --project <项目根>（默认按本仓库推导）`

function parseArgs(argv) {
  const a = {}
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    const v = () => {
      if (i + 1 >= argv.length) throw new Error(`${k} 缺参数`)
      return argv[++i]
    }
    if (k === '--json') a.json = true
    else if (k === '--top') a.top = Number(v())
    else if (k === '--dir') a.dir = path.resolve(v())
    else if (k === '--project') a.project = path.resolve(v())
    else if (k === '--hook') a.hook = v()
    else if (k === '--apply-descs') a.apply = path.resolve(v())
    else if (k === '--install-hook') a.install = true
    else if (k === '--post') a.post = true
    else if (k === '--uninstall-hook') a.uninstall = true
    else if (k === '--dry-run') a.dryRun = true
    else if (k === '--self-test') a.selfTest = true
    else if (k === '--help' || k === '-h') a.help = true
    else throw new Error(`不认识的参数：${k}（--help 看用法）`)
  }
  if (a.hook && !['pre', 'session', 'post'].includes(a.hook)) throw new Error('--hook 只认 pre | session | post')
  return a
}

async function main() {
  const a = parseArgs(process.argv.slice(2))
  if (a.help) return console.log(USAGE)
  if (a.selfTest) return selfTest()
  if (a.hook) {
    try { return await hookMain(a) } catch { return } // 量具出错不挡工作
  }
  if (a.install) return installHook(a, false)
  if (a.uninstall) return installHook(a, true)
  const dir = resolveDir(a)
  if (!dir) return console.log(`记忆目录不存在，跳过（按本仓库推导是 ${memoryDirFor(REPO_ROOT)}；--dir 可指定）`)
  if (a.apply) applyDescs(dir, JSON.parse(fs.readFileSync(a.apply, 'utf8')), new Date().toISOString().slice(0, 10))
  process.exitCode = report(dir, a) ? 1 : 0
}

// 被当模块导入时不跑入口
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === SELF.toLowerCase()
if (invokedDirectly) {
  main().catch((e) => { console.error(e.message || e); process.exitCode = 1 })
}
