#!/usr/bin/env node
// 附属程序名册一键体检——读 scripts/vendor-roster.json（41 条），逐条取「现钉」（按 detect）
// 与「官方最新」（按 latest），按 categories 顺序分组打印对照表；差距按 semver 判，
// A / B 档出现落后时退出码 1（名册数据本身只读，本脚本不改任何东西）。
//
// 用法：
//   node scripts/vendor-roster.mjs              全表在线体检（latest 查询并发 4，整体 90 秒封顶）
//   node scripts/vendor-roster.mjs --offline    不联网，最新一栏「—」（差距一律「—」）
//   node scripts/vendor-roster.mjs --only dsh,gis-msc…   只看这些 id（id 不存在 exit 2）
//   node scripts/vendor-roster.mjs --json       机器可读 {updated, results:[{id,category,name,tier,installed,latest,gap}]}
//   node scripts/vendor-roster.mjs --md         一张 markdown 表（件 | 现钉 | 最新 | 差距 | 档），按类排序不分节
//   退出码：落后的 A / B 档条目 = 1；--only 的 id 不存在 = 2；其余 0。
//
// 口径（gap 一栏只可能是这五个值）：
//   落后 / 一致 / — / 查不到 / 见日期。
//   - 比较前规整版本串：剥前导 v（go-dl 另剥 go）、剥 ^ ~ >= 等范围符、
//     剥非 semver 词表的尾巴（0.3.2-gaea.2 → 0.3.2）；
//     rc / alpha / beta / dev / pre / snapshot 等保留，按 semver 预发布规则比（0.4.0-rc.2 < 0.4.0）。
//   - detect 为 manual、latest 为 none / hf / same-as、cmd 探测失败、--offline：差距一律「—」。
//     hf 显示 lastModified 的日期部分，差距写「见日期」不比大小。
//   - 双方都规整不出数字主干时（llama.cpp 的 b5631 这类 tag）不硬比：串相等算「一致」，
//     否则「—」记入统计的「不比」，两列原样展示让人自己看。
//   - 「件」列用 id（name 太长，全文只进 --json 与 docs/gaea-vendor-roster.md）。
//
// 本机坑：
//   - cmd 探测 spawnSync（10 秒超时、shell:false、windowsHide:true），只跑名册里写的 --version 类
//     命令；第一段带 / 或 \\ 的按仓库根解析相对路径（runtime/…、home/mobile/…），
//     裸名（go / uv / python / pdftotext）交给 PATH。
//   - pdftotext -v 退出码非 0、版本打在 stderr——cmd 探测不看退出码，stdout+stderr 合并后只认正则。
//   - GitHub 匿名限额 60 次/时：本表 gh-release 只有 11 次，够；超了整片「查不到」，不算落后。
//     registry / pypi / nodejs.org / go.dev / hf-mirror 都带 User-Agent 直连。

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ROSTER_PATH = path.join(ROOT, 'scripts', 'vendor-roster.json')
const UA = 'gaea-vendor-roster/1.0'
const REQ_TIMEOUT_MS = 15000
const CMD_TIMEOUT_MS = 10000
const OVERALL_BUDGET_MS = 90000
const LATEST_CONCURRENCY = 4
const GH_HEADERS = { Accept: 'application/vnd.github+json' }

// 保留为 semver 预发布来比的尾巴词表（只认第一个标识符）；词表外的（gaea.2 这类厂商尾巴）剥掉。
const PRERELEASE_KEEP = /^(rc|alpha|beta|dev|pre|preview|snapshot|canary|next|test|nightly)$/i

// ---------- 参数 ----------
const argv = process.argv.slice(2)
const flags = { offline: false, json: false, md: false, only: null }
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a === '--offline') flags.offline = true
  else if (a === '--json') flags.json = true
  else if (a === '--md') flags.md = true
  else if (a === '--only') {
    i++
    flags.only = String(argv[i] || '').split(',').map((s) => s.trim()).filter(Boolean)
  } else {
    console.error(`不认识的参数：${a}`)
    process.exit(2)
  }
}
if (flags.json && flags.md) {
  console.error('--json 与 --md 二选一')
  process.exit(2)
}

// ---------- 名册 ----------
const roster = JSON.parse(fs.readFileSync(ROSTER_PATH, 'utf8'))
const byId = new Map(roster.entries.map((e) => [e.id, e]))
const catOrder = new Map(roster.categories.map((c, i) => [c.id, i]))
const catLabel = new Map(roster.categories.map((c) => [c.id, c.label]))

let entries = roster.entries
if (flags.only) {
  const missing = flags.only.filter((id) => !byId.has(id))
  if (missing.length) {
    console.error(`名册里没有这些 id：${missing.join(', ')}`)
    process.exit(2)
  }
  const set = new Set(flags.only)
  entries = roster.entries.filter((e) => set.has(e.id))
}

// ---------- 版本规整与比较 ----------
function parseVersion(s) {
  if (typeof s !== 'string') return null
  const t = s.trim().replace(/^[v^~>=\s]+/i, '')
  const m = t.match(/^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z][0-9A-Za-z.\-]*))?/)
  if (!m) return null
  let pre = m[2] || null
  if (pre && !PRERELEASE_KEEP.test(pre.split('.')[0])) pre = null // 厂商尾巴（gaea.2 之类）剥掉
  return { core: m[1].split('.').map(Number), pre }
}

function cmpCore(a, b) {
  const n = Math.max(a.length, b.length)
  for (let k = 0; k < n; k++) {
    const x = a[k] || 0
    const y = b[k] || 0
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

function cmpPre(a, b) {
  if (!a && !b) return 0
  if (!a) return 1 // 无预发布 > 有预发布
  if (!b) return -1
  const as = a.split('.')
  const bs = b.split('.')
  for (let k = 0; k < Math.max(as.length, bs.length); k++) {
    const x = as[k]
    const y = bs[k]
    if (x === undefined && y === undefined) return 0
    if (x === undefined) return -1
    if (y === undefined) return 1
    const xn = /^\d+$/.test(x)
    const yn = /^\d+$/.test(y)
    if (xn && yn) {
      const d = Number(x) - Number(y)
      if (d) return d < 0 ? -1 : 1
    } else if (xn) return -1 // 数字标识符 < 字母标识符
    else if (yn) return 1
    else {
      const d = x.localeCompare(y)
      if (d) return d < 0 ? -1 : 1
    }
  }
  return 0
}

function cmpSemver(a, b) {
  const c = cmpCore(a.core, b.core)
  return c !== 0 ? c : cmpPre(a.pre, b.pre)
}

// ---------- 现钉探测 ----------
function readJsonSafe(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch {
    return null
  }
}

function relOrAbs(p) {
  return path.isAbsolute(p) ? p : path.join(ROOT, p)
}

function strOrNull(v) {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

function detectInstalled(e) {
  const d = e.detect || {}
  switch (d.kind) {
    case 'npm-root': {
      const pkg = readJsonSafe(path.join(ROOT, 'package.json'))
      return strOrNull(pkg?.dependencies?.[d.name])
    }
    case 'npm-profile': {
      const pkg = readJsonSafe(path.join(ROOT, 'home', 'profiles', 'web', 'package.json'))
      return strOrNull(pkg?.dependencies?.[d.name])
    }
    case 'npm-file': {
      const pkg = readJsonSafe(relOrAbs(d.path))
      if (!pkg) return null
      if (d.dep) {
        const map = d.dev ? pkg.devDependencies : pkg.dependencies
        return strOrNull(map?.[d.dep])
      }
      return strOrNull(pkg.version)
    }
    case 'regex-file': {
      let text
      try {
        text = fs.readFileSync(relOrAbs(d.path), 'utf8')
      } catch {
        return null
      }
      const m = new RegExp(d.regex).exec(text)
      return m ? strOrNull(m[1]) : null
    }
    case 'regex-dir': {
      let names
      try {
        names = fs.readdirSync(relOrAbs(d.dir))
      } catch {
        return null
      }
      const hits = []
      for (const n of names) {
        const m = new RegExp(d.regex).exec(n)
        if (m && m[1]) hits.push(m[1])
      }
      if (hits.length === 0) return null
      const parsed = hits.map((h) => ({ h, v: parseVersion(h) })).filter((x) => x.v)
      if (parsed.length === 0) return hits[0]
      parsed.sort((a, b) => cmpCore(b.v.core, a.v.core))
      return parsed[0].h
    }
    case 'cmd': {
      const [exe0, ...rest] = d.cmd
      const exe = /[\\/]/.test(exe0) ? relOrAbs(exe0) : exe0 // 裸名交给 PATH
      let r
      try {
        r = spawnSync(exe, rest, { timeout: CMD_TIMEOUT_MS, shell: false, windowsHide: true, encoding: 'utf8' })
      } catch {
        return null
      }
      const out = `${r.stdout || ''}\n${r.stderr || ''}`
      const m = new RegExp(d.regex).exec(out)
      if (!m) return null
      return m.slice(1).filter((g) => g !== undefined).join(' ') || null
    }
    case 'py-pkg': {
      let r
      try {
        r = spawnSync(d.python, ['-c', `import importlib.metadata as m; print(m.version('${d.pkg}'))`],
          { timeout: CMD_TIMEOUT_MS, shell: false, windowsHide: true, encoding: 'utf8' })
      } catch {
        return null
      }
      const t = (r.stdout || '').trim()
      return r.status === 0 && t ? t : null
    }
    case 'manual':
      return String(d.note || '').slice(0, 60)
    default:
      return null
  }
}

// ---------- 官方最新 ----------
async function getJson(url, headers, deadline) {
  let lastErr
  for (let attempt = 0; attempt < 2; attempt++) { // 失败重试一次（共两次）
    const left = deadline - Date.now()
    if (left <= 0) break
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), Math.min(REQ_TIMEOUT_MS, left))
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: ac.signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      lastErr = err
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastErr || new Error('请求失败')
}

async function fetchLatest(e, deadline) {
  const l = e.latest || {}
  const fail = () => ({ status: 'fail', value: null })
  try {
    switch (l.kind) {
      case 'npm': {
        const doc = await getJson(`https://registry.npmjs.org/${l.name.replace(/\//g, '%2f')}`, {}, deadline)
        return { status: 'ok', value: strOrNull(doc?.['dist-tags']?.latest) }
      }
      case 'pypi': {
        const doc = await getJson(`https://pypi.org/pypi/${encodeURIComponent(l.name)}/json`, {}, deadline)
        return { status: 'ok', value: strOrNull(doc?.info?.version) }
      }
      case 'gh-release': {
        const doc = await getJson(`https://api.github.com/repos/${l.repo}/releases/latest`, GH_HEADERS, deadline)
        const tag = strOrNull(doc?.tag_name)
        return tag ? { status: 'ok', value: tag.replace(/^v/i, '') } : fail()
      }
      case 'node-dist': {
        const arr = await getJson('https://nodejs.org/dist/index.json', {}, deadline)
        let best = null
        let bestParsed = null
        for (const item of Array.isArray(arr) ? arr : []) {
          const v = strOrNull(item?.version)?.replace(/^v/, '')
          const p = v && parseVersion(v)
          if (p && p.core[0] === l.major && (!bestParsed || cmpSemver(p, bestParsed) > 0)) {
            best = v
            bestParsed = p
          }
        }
        return best ? { status: 'ok', value: best } : fail()
      }
      case 'go-dl': {
        const arr = await getJson('https://go.dev/dl/?mode=json', {}, deadline)
        const first = (Array.isArray(arr) ? arr : []).find((r) => r?.stable)
        const v = strOrNull(first?.version)?.replace(/^go/, '')
        return v ? { status: 'ok', value: v } : fail()
      }
      case 'hf': {
        const doc = await getJson(`https://hf-mirror.com/api/models/${l.repo}`, {}, deadline)
        const lm = strOrNull(doc?.lastModified)
        return lm ? { status: 'ok', value: lm.slice(0, 10), hf: true } : fail()
      }
      case 'none':
        return { status: 'none', value: String(l.note || '—') }
      default:
        return fail()
    }
  } catch {
    return fail()
  }
}

async function runPool(ids, worker, limit) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(limit, ids.length) }, async () => {
    while (i < ids.length) {
      const id = ids[i++]
      await worker(id)
    }
  }))
}

// 要查最新的条目 = 筛选后的条目 + 它们 same-as 指到的条目（可递归）。
function collectNeeded() {
  const need = new Set()
  const walk = (id) => {
    if (need.has(id) || !byId.has(id)) return
    need.add(id)
    const l = byId.get(id).latest || {}
    if (l.kind === 'same-as' && l.id) walk(l.id)
  }
  for (const e of entries) walk(e.id)
  return [...need]
}

const latestMap = new Map()
if (flags.offline) {
  for (const e of entries) latestMap.set(e.id, { status: 'offline', value: '—' })
} else {
  const needIds = collectNeeded()
  const deadline = Date.now() + OVERALL_BUDGET_MS
  const netIds = needIds.filter((id) => {
    const k = byId.get(id)?.latest?.kind
    return k !== 'none' && k !== 'same-as'
  })
  await runPool(netIds, async (id) => {
    latestMap.set(id, await fetchLatest(byId.get(id), deadline))
  }, LATEST_CONCURRENCY)
  // 第二阶段：none 与 same-as（后者拿被指条目的现成结果，含其失败态）。
  for (const id of needIds) {
    const l = byId.get(id)?.latest || {}
    if (l.kind === 'none') latestMap.set(id, { status: 'none', value: String(l.note || '—') })
    else if (l.kind === 'same-as') {
      const ref = latestMap.get(l.id)
      latestMap.set(id, ref ? { ...ref, sameAs: l.id } : { status: 'fail', value: null })
    }
  }
}

// ---------- 组行与差距 ----------
const rows = entries.map((e) => {
  const manual = e.detect?.kind === 'manual'
  const det = detectInstalled(e)
  let installed
  if (manual) installed = det != null ? det : '—'
  else if (det == null) installed = '未装/读不到'
  else installed = det

  const li = latestMap.get(e.id) || { status: 'fail', value: null }
  let latestCol
  let gap = '—' // 默认不比
  if (li.status === 'offline') {
    latestCol = '—'
  } else if (li.status === 'none') {
    latestCol = li.value
  } else if (li.status === 'fail' || li.value == null) {
    latestCol = '查不到'
    gap = '查不到'
  } else {
    latestCol = li.value
    if (li.hf) gap = '见日期' // 只给日期，不比大小
    else if (li.sameAs || manual || det == null) gap = '—'
    else {
      const pi = parseVersion(det)
      const pl = parseVersion(li.value)
      if (pi && pl) gap = cmpSemver(pi, pl) < 0 ? '落后' : '一致'
      else if (det.trim() === String(li.value).trim()) gap = '一致' // 数字主干规整不出但串相等
      else gap = '—' // 规整不出又不相等（llama.cpp 的 b 标签这类），不硬比
    }
  }
  return { id: e.id, category: e.category, name: e.name, tier: e.tier, installed, latest: latestCol, gap }
})

const count = { 落后: 0, 一致: 0, 查不到: 0, 不比: 0 }
for (const r of rows) {
  if (r.gap === '落后') count.落后++
  else if (r.gap === '一致') count.一致++
  else if (r.gap === '查不到') count.查不到++
  else count.不比++ // 「—」与「见日期」
}
const abBehind = rows.some((r) => r.gap === '落后' && (r.tier === 'A' || r.tier === 'B'))
const exitCode = abBehind ? 1 : 0

// ---------- 输出 ----------
function dispWidth(s) {
  let w = 0
  for (const ch of String(s)) w += ch.codePointAt(0) > 0xff ? 2 : 1
  return w
}

function pad(s, width) {
  const d = width - dispWidth(s)
  return d > 0 ? s + ' '.repeat(d) : s
}

if (flags.json) {
  console.log(JSON.stringify({
    updated: roster.updated,
    results: rows.map(({ id, category, name, tier, installed, latest, gap }) =>
      ({ id, category, name, tier, installed, latest, gap })),
  }, null, 2))
} else if (flags.md) {
  const esc = (s) => String(s).replace(/\|/g, '\\|')
  const sorted = [...rows].sort((a, b) =>
    (catOrder.get(a.category) ?? 99) - (catOrder.get(b.category) ?? 99))
  console.log('| 件 | 现钉 | 最新 | 差距 | 档 |')
  console.log('| --- | --- | --- | --- | --- |')
  for (const r of sorted) {
    console.log(`| ${esc(r.id)} | ${esc(r.installed)} | ${esc(r.latest)} | ${esc(r.gap)} | ${esc(r.tier)} |`)
  }
} else {
  const header = ['档', '件', '现钉', '最新', '差距']
  const present = [...new Set(rows.map((r) => r.category))]
    .sort((a, b) => (catOrder.get(a) ?? 99) - (catOrder.get(b) ?? 99))
  for (const catId of present) {
    const group = rows.filter((r) => r.category === catId)
    const cells = group.map((r) => [r.tier, r.id, r.installed, r.latest, r.gap])
    const widths = header.map((h, k) => Math.max(dispWidth(h), ...cells.map((c) => dispWidth(c[k]))))
    console.log(`■ ${catLabel.get(catId) || catId}`)
    console.log(header.map((h, k) => pad(h, widths[k])).join(' | '))
    for (const c of cells) console.log(c.map((v, k) => pad(v, widths[k])).join(' | '))
    console.log('')
  }
  console.log(`共 ${rows.length} 条：落后 ${count.落后} / 一致 ${count.一致} / 查不到 ${count.查不到} / 不比 ${count.不比}`)
}

process.exit(exitCode)
