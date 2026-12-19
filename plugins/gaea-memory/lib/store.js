// store.js — 记忆库：文件是真源，索引是派生物（V4 mnemo 的 store/index 两件并成一件）。
//
//   - 归属即隔离：每次读写都带归属位置（层级 + 模式 + 工作区键），跨模式、跨工作
//     空间没有查询入口（可见范围见 model.js 的 visibleIn）。
//   - 文件是真源：删掉整个 _index 目录，条目照常读，只是向量要重算（ensureVectors）。
//   - 索引只存两样派生物：向量（按「模型 + 全文」内容寻址，条目一改旧向量自然作废）
//     与使用痕迹（用过几次、最近一次）。条目本身不进库。
//
// 写入门在调用方（remember 工具走宿主审批卡；面板手写直接存）。本件只负责落盘前
// 脱敏、撞名检查、留旧版本。

import { copyFile, mkdir, readdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  DIR, cleanTags, entryText, keyOf, normalizeMode, normalizeName, normalizeOrigin, normalizeType, oneLine,
  parseEntry, renderEntryFile, safeDirKey, sanitizeEntry, statusOf, validLoc, validName, visibleIn, workspaceName,
} from './model.js'
import { truncateRunes } from './search.js'

const BODY_CAP = 8000 // 字
const EMBED_TEXT_CAP = 1500 // 字：送向量化的全文上限
const EMBED_BATCH = 16

function toFloat32(buf) {
  const bytes = buf instanceof Uint8Array ? buf : Uint8Array.from(buf)
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}

async function writeFileAtomic(file, text) {
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
  await writeFile(tmp, text, 'utf8')
  await rename(tmp, file)
}

/**
 * 后序收空目录（彻底删除后不留空壳）。顶层只进模式目录（_ 开头的固定目录不动），往下
 * 全进；返回「这棵还留不留」。文件一律保留。
 */
async function pruneEmptyDirs(dir, top = true) {
  let names
  try {
    names = await readdir(dir, { withFileTypes: true })
  } catch {
    return false
  }
  let keep = false
  for (const d of names) {
    if (!d.isDirectory()) { keep = true; continue }
    if (top && d.name.startsWith('_')) { keep = true; continue } // 顶层：_ 开头的固定目录不动
    if (await pruneEmptyDirs(path.join(dir, d.name), false)) keep = true
  }
  if (keep) return true
  await rmdir(dir).catch(() => {})
  return false
}

/**
 * 打开记忆库。root 不存在就建。
 * @param {string} root 记忆根目录
 * @param {{ engine?: { vectorModel: () => string, embed: Function }, log?: Console, now?: () => number }} [o]
 */
export async function openStore(root, { engine, log = console, now = Date.now } = {}) {
  await mkdir(root, { recursive: true })
  const indexDir = path.join(root, DIR.index)
  await mkdir(indexDir, { recursive: true })
  const db = new DatabaseSync(path.join(indexDir, 'index.db'))
  db.exec(`
    CREATE TABLE IF NOT EXISTS vectors (
      hash TEXT PRIMARY KEY,
      model TEXT NOT NULL,
      dim INTEGER NOT NULL,
      vec BLOB NOT NULL,
      at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS usage (
      key TEXT PRIMARY KEY,
      use_count INTEGER NOT NULL DEFAULT 0,
      recalled INTEGER NOT NULL DEFAULT 0,
      last_used INTEGER
    );
  `)
  const qGetVec = db.prepare('SELECT dim, vec FROM vectors WHERE hash = ?')
  const qPutVec = db.prepare('INSERT OR REPLACE INTO vectors (hash, model, dim, vec, at) VALUES (?, ?, ?, ?, ?)')
  const qGetUse = db.prepare('SELECT use_count, recalled, last_used FROM usage WHERE key = ?')
  const qTouch = db.prepare(`INSERT INTO usage (key, use_count, recalled, last_used) VALUES (?, 1, ?, ?)
    ON CONFLICT(key) DO UPDATE SET use_count = use_count + 1, recalled = recalled + excluded.recalled, last_used = excluded.last_used`)
  const qDropUse = db.prepare('DELETE FROM usage WHERE key = ?')

  let entries = new Map() // key → 条目
  let workspaces = new Map() // "模式/工作区键" → { path, name }
  let problems = []
  let revision = 0
  let syncedAt = 0

  // 写盘串行化：工具写入与面板写入可能同时到。
  let chain = Promise.resolve()
  const serialize = (fn) => {
    const run = chain.then(fn, fn)
    chain = run.catch(() => {})
    return run
  }

  const scopeId = (loc) => (loc.level === 'global' ? DIR.global : loc.level === 'mode' ? path.join(loc.mode, DIR.mode) : path.join(loc.mode, loc.ws))
  const dirOf = (loc) => path.join(root, scopeId(loc))
  const historyDir = (loc, name) => path.join(root, DIR.history, scopeId(loc), name)
  const wsMetaKey = (loc) => `${loc.mode}/${loc.ws}`

  // ── 扫描（文件 → 内存）────────────────────────────────────────────────

  async function loadDir(dir, loc, into, wsNameOf) {
    let names
    try {
      names = await readdir(dir)
    } catch {
      return
    }
    await Promise.all(names.filter((n) => n.endsWith('.md') && !n.startsWith('_')).map(async (file) => {
      const name = file.slice(0, -3)
      if (!validName(name)) {
        problems.push({ file: path.join(dir, file), reason: '条目名不合法（汉字 / 小写字母数字 / 连字符）' })
        return
      }
      try {
        const e = parseEntry(await readFile(path.join(dir, file), 'utf8'), name)
        Object.assign(e, loc, { path: path.join(dir, file), wsName: loc.level === 'workspace' ? wsNameOf(loc) : '' })
        into.set(keyOf(loc, name), e)
      } catch (err) {
        problems.push({ file: path.join(dir, file), reason: String((err && err.message) || err) })
      }
    }))
  }

  /** 重扫记忆根：条目与工作区清单全部按文件现状重建。 */
  async function sync() {
    problems = []
    const nextEntries = new Map()
    const nextWorkspaces = new Map()
    await loadDir(path.join(root, DIR.global), { level: 'global', mode: '', ws: '' }, nextEntries)
    let top = []
    try {
      top = await readdir(root, { withFileTypes: true })
    } catch {
      top = []
    }
    for (const d of top) {
      if (!d.isDirectory() || d.name.startsWith('_') || d.name.startsWith('.')) continue
      const mode = d.name
      if (normalizeMode(mode) !== mode) {
        problems.push({ file: path.join(root, mode), reason: '目录名不是合法的模式键，已跳过' })
        continue
      }
      await loadDir(path.join(root, mode, DIR.mode), { level: 'mode', mode, ws: '' }, nextEntries)
      let subs = []
      try {
        subs = await readdir(path.join(root, mode), { withFileTypes: true })
      } catch {
        subs = []
      }
      for (const s of subs) {
        if (!s.isDirectory() || s.name.startsWith('_') || s.name.startsWith('.')) continue
        if (!safeDirKey(s.name)) {
          problems.push({ file: path.join(root, mode, s.name), reason: '工作区目录键不安全，已跳过' })
          continue
        }
        const dir = path.join(root, mode, s.name)
        let meta = null
        try {
          const j = JSON.parse(await readFile(path.join(dir, DIR.wsMeta), 'utf8'))
          if (j && typeof j.path === 'string' && j.path.trim()) meta = { path: j.path, name: (typeof j.name === 'string' && j.name) || workspaceName(j.path) }
        } catch {
          meta = null
        }
        nextWorkspaces.set(`${mode}/${s.name}`, meta || { path: '', name: s.name })
        const before = nextEntries.size
        await loadDir(dir, { level: 'workspace', mode, ws: s.name }, nextEntries, (loc) => nextWorkspaces.get(`${loc.mode}/${loc.ws}`)?.name || loc.ws)
        // 一条条目都没有的工作区目录不算工作区（条目被手删、彻底删除后留下的空壳）。
        if (nextEntries.size === before) nextWorkspaces.delete(`${mode}/${s.name}`)
      }
    }
    entries = nextEntries
    workspaces = nextWorkspaces
    revision += 1
    syncedAt = now()
    return { count: entries.size, problems: problems.length }
  }

  /** 距上次重扫不足 quietMs 就不扫（子代理成批创建时不必每个都走一遍目录）。 */
  async function syncIfStale(quietMs = 2000) {
    if (now() - syncedAt < quietMs) return null
    return sync()
  }

  // ── 读面 ───────────────────────────────────────────────────────────────

  function get(key) {
    return entries.get(key) || null
  }

  /** 会话可见集：可见范围内的未归档条目（含失效，按名读时要能看到「已失效」的说明）。 */
  function visible(scope, { includeInvalid = true } = {}) {
    const out = []
    for (const e of entries.values()) {
      if (e.archivedAt || !visibleIn(e, scope)) continue
      if (!includeInvalid && statusOf(e) === 'invalid') continue
      out.push(e)
    }
    return out
  }

  /** 按名取会话看得见的一条；同名时取归属更具体的那条（工作空间 > 模式 > 全局）。 */
  function visibleGet(scope, name) {
    const rank = { workspace: 0, mode: 1, global: 2 }
    return visible(scope).filter((e) => e.name === name).sort((x, y) => rank[x.level] - rank[y.level])[0] || null
  }

  /** 面板列表（管理面：不限可见范围）。 */
  function list(filter = {}) {
    const out = []
    const q = String(filter.q || '').trim().toLowerCase()
    for (const e of entries.values()) {
      if (filter.level && e.level !== filter.level) continue
      if (filter.mode && e.mode !== filter.mode) continue
      if (filter.ws && e.ws !== filter.ws) continue
      const st = statusOf(e)
      if (filter.status === undefined || filter.status === '') {
        if (st === 'archived') continue
      } else if (filter.status !== 'all' && filter.status !== st) continue
      if (filter.type && e.type !== filter.type) continue
      if (q && !`${e.name} ${e.title} ${e.summary} ${e.body}`.toLowerCase().includes(q)) continue
      out.push(e)
    }
    return out
  }

  /** 工作区清单（按模式过滤）：路径、展示名、条目数。 */
  function workspacesOf(mode = '') {
    const out = []
    for (const [k, meta] of workspaces) {
      const m = k.slice(0, k.indexOf('/'))
      if (mode && m !== mode) continue
      const ws = k.slice(k.indexOf('/') + 1)
      out.push({ mode: m, ws, path: meta.path, name: meta.name, count: list({ level: 'workspace', mode: m, ws, status: 'all' }).length })
    }
    return out
  }

  // ── 使用痕迹 ───────────────────────────────────────────────────────────

  function useOf(key) {
    const r = qGetUse.get(key)
    return r ? { useCount: r.use_count, recalled: r.recalled, lastUsed: r.last_used || 0 } : { useCount: 0, recalled: 0, lastUsed: 0 }
  }

  /** 记一次使用：kind='read'（按名读）或 'recall'（检索命中）。 */
  function touch(keys, kind) {
    const t = now()
    for (const k of keys) if (entries.has(k)) qTouch.run(k, kind === 'recall' ? 1 : 0, t)
  }

  // ── 向量 ───────────────────────────────────────────────────────────────

  const embedText = (e) => truncateRunes(entryText(e), EMBED_TEXT_CAP)
  const vecHash = (model, text) => createHash('sha256').update(model + '\u0000' + text).digest('hex')

  function vectorFor(e, model) {
    if (!model) return null
    const row = qGetVec.get(vecHash(model, embedText(e)))
    return row ? toFloat32(row.vec) : null
  }

  /** 还没有当前模型向量的条目数。 */
  function pendingVectors(list_) {
    const model = engine ? engine.vectorModel() : ''
    if (!model) return 0
    let n = 0
    for (const e of list_) if (!qGetVec.get(vecHash(model, embedText(e)))) n++
    return n
  }

  /** 给缺向量的条目补算（每批 16 条；maxBatches 限制一次调用最多补几批）。返回补上的条数。 */
  async function ensureVectors(list_, { maxBatches = 1 } = {}) {
    if (!engine) return 0
    const model = engine.vectorModel()
    if (!model) return 0
    const pending = []
    for (const e of list_) {
      const text = embedText(e)
      const hash = vecHash(model, text)
      if (!qGetVec.get(hash)) pending.push({ hash, text })
    }
    let done = 0
    for (let i = 0; i < pending.length && i < EMBED_BATCH * maxBatches; i += EMBED_BATCH) {
      const batch = pending.slice(i, i + EMBED_BATCH)
      const vecs = await engine.embed(batch.map((b) => b.text), 6000)
      if (!vecs) break
      const t = now()
      batch.forEach((b, j) => {
        const v = vecs[j]
        if (v && v.length) qPutVec.run(b.hash, model, v.length, Buffer.from(v.buffer, v.byteOffset, v.byteLength), t)
      })
      done += batch.length
    }
    return done
  }

  let backfilling = false
  /** 后台把未归档条目的向量补齐（启动时与每次写入后调用；重复调用自动合并）。 */
  async function backfill() {
    if (backfilling || !engine) return
    backfilling = true
    try {
      const live = [...entries.values()].filter((e) => !e.archivedAt)
      for (let round = 0; round < 500; round++) {
        if (!(await ensureVectors(live, { maxBatches: 2 }))) break
      }
    } catch (err) {
      log.warn('[gaea-memory] 后台补向量失败：' + String((err && err.message) || err))
    } finally {
      backfilling = false
    }
  }

  // ── 撞名 ───────────────────────────────────────────────────────────────

  // 新条目落在 loc、旧条目在 e 的位置：有没有会话同时看得见两条（引用键就有歧义）。
  function wouldCollide(loc, e) {
    if (e.level === 'global' || loc.level === 'global') return true // 全局条目对所有会话可见
    if (e.mode !== loc.mode) return false // 不同模式的条目互不可见
    if (loc.level === 'workspace' && e.level === 'workspace') return e.ws === loc.ws
    return true
  }

  /** 与「落在 loc 的同名条目」相撞的已有条目（排除 excludeKey 自己）。 */
  function nameConflicts(loc, name, excludeKey = '') {
    const out = []
    for (const e of entries.values()) {
      if (e.name !== name || keyOf(e, name) === excludeKey) continue
      if (wouldCollide(loc, e)) out.push(e)
    }
    return out
  }

  // ── 写面 ───────────────────────────────────────────────────────────────

  async function keepHistory(prev, suffix = '') {
    const dir = historyDir(prev, prev.name)
    await mkdir(dir, { recursive: true })
    await copyFile(prev.path, path.join(dir, `${now()}${suffix}.md`))
  }

  // saveNow 不排队；对外一律走 save（排队）。move 自己在队列里，内部只能调 saveNow，
  // 否则内层排在move 后面、move 又等内层，互锁。
  async function saveNow(loc, entry, { wsPath = '', wsName = '' } = {}) {
    const l = { level: loc.level, mode: loc.mode, ws: loc.ws }
    if (!validLoc(l)) throw new Error('归属位置不合法（层级 / 模式 / 工作区键）')
    const name = entry.name
    if (!validName(name)) throw new Error(`记忆名称不合法：${JSON.stringify(name)}（汉字 / 小写字母数字 / 连字符）`)
    const key = keyOf(l, name)
    const prev = entries.get(key) || null
    const e = {
      ...entry,
      name,
      title: truncateRunes(entry.title || '', 120),
      summary: truncateRunes(entry.summary || '', 300),
      body: truncateRunes(entry.body || '', BODY_CAP),
      type: normalizeType(entry.type),
      pinned: !!entry.pinned,
      tags: cleanTags(entry.tags),
      origin: normalizeOrigin(entry.origin),
      session: oneLine(entry.session),
      created: prev ? prev.created : (entry.created || now()),
      supersededBy: normalizeName(entry.supersededBy),
      invalidReason: entry.invalidReason ? oneLine(entry.invalidReason) : '',
      extra: prev ? prev.extra : (entry.extra || []),
    }
    e.updated = now()
    const redacted = sanitizeEntry(e)
    if (redacted) log.warn(`[gaea-memory] 落盘前脱敏 ${redacted} 处疑似密钥（${key}）`)
    if (prev) await keepHistory(prev)
    const dir = dirOf(l)
    if (l.level === 'workspace') {
      const old = workspaces.get(wsMetaKey(l))
      const path0 = wsPath || (old && old.path) || ''
      const meta = { path: path0, name: wsName || (old && old.name) || (path0 ? workspaceName(path0) : l.ws) }
      await writeFileAtomic(path.join(dir, DIR.wsMeta), JSON.stringify(meta, null, 1) + '\n')
      workspaces.set(wsMetaKey(l), meta)
    }
    const text = renderEntryFile(e)
    const file = path.join(dir, `${name}.md`)
    await writeFileAtomic(file, text)
    // 以落盘的文本为准回读（单一事实来源）。
    const stored = parseEntry(text, name)
    Object.assign(stored, l, { path: file, wsName: l.level === 'workspace' ? workspaces.get(wsMetaKey(l))?.name || l.ws : '' })
    entries.set(key, stored)
    revision += 1
    if (engine) backfill().catch(() => {})
    return stored
  }

  /**
   * 存一条（新条目或就地更新）。entry 里的文本字段会先脱敏；created 沿用旧条目，
   * updated 取当前时间；旧版本留底到 _history。
   */
  function save(loc, entry, opts) {
    return serialize(async () => {
      // 落盘前在写队列里重查撞名（2026-12-19 审计补 TOCTOU）：planSave 的检查与 save
      // 之间隔着审批卡/近邻两段 await，并发同名写入都能溜过检查；队列此刻的 entries
      // 才是事实。同键（就地更新）不算撞。move 不走这里（它自带检查，且旧条目要在
      // saveNow 之后才删，提前查会自己撞自己）。
      const l = { level: loc.level, mode: loc.mode, ws: loc.ws }
      const selfKey = keyOf(l, entry.name)
      const conflicts = nameConflicts(l, entry.name, selfKey)
      if (conflicts.length) {
        throw new Error(`没有保存：可见范围内已有同名记忆（${conflicts.map((c) => keyOf(c, c.name)).join('、')}）——换一个 name，或改为更新那一条`)
      }
      return saveNow(loc, entry, opts)
    })
  }

  function mutate(key, patch, opts) {
    const e = entries.get(key)
    if (!e) return Promise.reject(new Error('记忆不存在：' + key))
    return save(e, { ...e, ...patch }, opts)
  }

  const archive = (key, at = now()) => mutate(key, { archivedAt: at })
  const unarchive = (key) => mutate(key, { archivedAt: 0 })
  const invalidate = (key, reason, supersededBy = '', at = now()) => mutate(key, { invalidAt: at, invalidReason: oneLine(reason), supersededBy: normalizeName(supersededBy) })
  const restore = (key) => mutate(key, { invalidAt: 0, invalidReason: '', supersededBy: '' })
  const setPinned = (key, pinned) => mutate(key, { pinned: !!pinned })

  /** 移动归属：目标位置写一份（created 不变），历史目录跟着条目走，再删旧文件。 */
  function move(key, toLoc, { wsPath = '', wsName = '' } = {}) {
    return serialize(async () => {
      const e = entries.get(key)
      if (!e) throw new Error('记忆不存在：' + key)
      const l = { level: toLoc.level, mode: toLoc.mode, ws: toLoc.ws }
      if (!validLoc(l)) throw new Error('目标归属位置不合法')
      const toKey = keyOf(l, e.name)
      if (toKey === key) return e
      if (entries.has(toKey)) throw new Error('目标位置已有同名记忆')
      const conflicts = nameConflicts(l, e.name, key)
      if (conflicts.length) throw new Error(`目标位置的可见范围内已有同名记忆（${conflicts.map((c) => keyOf(c, c.name)).join('、')}）`)
      const fromHistory = historyDir(e, e.name)
      const toHistory = historyDir(l, e.name)
      try {
        await rename(fromHistory, toHistory)
      } catch {
        // 旧侧没有历史目录，或目标侧已有：前者无事可做，后者让旧版本留在原地（不丢）。
      }
      const moved = { ...e, level: l.level, mode: l.mode, ws: l.ws }
      await keepHistory(moved, '-move')
      const stored = await saveNow(l, { ...e, extra: e.extra }, { wsPath, wsName })
      await rm(e.path, { force: true })
      entries.delete(key)
      revision += 1
      return stored
    })
  }

  /** 彻底删除：文件与它的历史版本一起删（不可恢复；可恢复的删除走 archive）。 */
  function purge(key) {
    return serialize(async () => {
      const e = entries.get(key)
      if (!e) throw new Error('记忆不存在：' + key)
      await rm(e.path, { force: true })
      await rm(historyDir(e, e.name), { recursive: true, force: true })
      qDropUse.run(key)
      entries.delete(key)
      revision += 1
      // 不留空壳：工作空间最后一条被彻底删除时，只剩 _workspace.json 的目录一起收走。
      if (e.level === 'workspace') {
        const dir = path.dirname(e.path)
        const rest = (await readdir(dir).catch(() => ['x'])).filter((n) => n.endsWith('.md') && !n.startsWith('_'))
        if (!rest.length) {
          await rm(dir, { recursive: true, force: true })
          workspaces.delete(wsMetaKey(e))
        }
      }
      // 模式最后一条删掉后，空的模式目录与留底目录也收走（固定目录 _global / _index / _history 不动）。
      await pruneEmptyDirs(path.join(root, DIR.history))
      await pruneEmptyDirs(root)
    })
  }

  await sync()

  return {
    root,
    sync,
    syncIfStale,
    get,
    visible,
    visibleGet,
    list,
    workspacesOf,
    useOf,
    touch,
    vectorFor,
    pendingVectors,
    ensureVectors,
    backfill,
    nameConflicts,
    save,
    archive,
    unarchive,
    invalidate,
    restore,
    setPinned,
    move,
    purge,
    get revision() {
      return revision
    },
    get problems() {
      return problems
    },
    get size() {
      return entries.size
    },
    all: () => [...entries.values()],
    close: () => db.close(),
  }
}
