// gaea-feedback 纯库：池存储 + 签名去重 + 脱敏。不 import 宿主任何东西，
// host-smoke 直接 import 本文件跑回归（scripts/host-smoke/gaea-feedback.test.mjs）。
//
// V4 蒸馏口径（C:\AI\wubigrok internal/gaea/feedback）：
//   - 一条反馈一个 JSON 文件（<id>.json），坏文件读取时跳过不炸整库；
//   - 签名归一化去重：同对象 + 同归一化报错首行 命中未结条目 → 并入累计 occurrences，
//     不另建文件；措辞不同的疑似同题留给人工/夜间代理合并，不用向量自动合并（并错丢信息）；
//   - 落盘前脱敏（报错原文可能带密钥）；体量闸 detail ≤ 8KiB；
//   - ID 只认自产形态，防路径穿越；写盘 tmp+rename 原子换。

import fs from 'node:fs'
import path from 'node:path'

export const TARGETS = ['tool', 'skill', 'prompt', 'plugin', 'mcp', 'ui', 'workflow', 'model', 'other']
export const KINDS = ['bug', 'friction', 'missing', 'excess', 'change', 'other']
export const SEVERITIES = ['low', 'medium', 'high']
export const STATUSES = ['new', 'triaging', 'fixed', 'wontfix', 'blocked', 'ask']
/** ask = 夜间代理拿不准、留白天问用户裁决（2026-12-25 用户令：无法判断的不硬判）。
 * 未结状态：签名去重只在这些状态里找合并对象（ask 未裁决，同题继续并入）。 */
const OPEN_STATUSES = ['new', 'triaging', 'blocked', 'ask']
export const DETAIL_MAX_BYTES = 8192
export const TITLE_MAX_RUNES = 120
/** 并入时 context.sessionIds 最多留最近这几个，防长尾会话把文件撑大。 */
export const SESSION_IDS_CAP = 10

// ── 脱敏（V4 mnemo.Sanitize 七条形态的等价实现）────────────────────────
const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9]{16,}/g, // OpenAI/DeepSeek 形
  /[Bb]earer\s+[A-Za-z0-9._~+/=-]{12,}/g,
  /(api[_-]?key|apikey)\s*[=:：]\s*['"]?[A-Za-z0-9._~+/=-]{8,}/gi,
  /(password|passwd|pwd)\s*[=:：]\s*['"]?[^\s'"]{4,}/gi,
  /(token|secret)\s*[=:：]\s*['"]?[A-Za-z0-9._~+/=-]{8,}/gi,
  /AKIA[0-9A-Z]{16}/g, // AWS
  /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{5,}/g, // JWT
]

/** 把文本里疑似密钥的片段换成 [REDACTED]。标题、正文、工具名都过这一道。 */
export function sanitizeText(text) {
  let s = String(text ?? '')
  for (const re of SECRET_PATTERNS) s = s.replace(re, '[REDACTED]')
  return s
}

// ── 签名归一化（V4 similar.go 口径）────────────────────────────────────
/** 归一化：NFKC 折全角 → 小写 → 路径折 <path> → 数字折 # → 去空白 → 截 200 rune。 */
export function normalizeSig(text) {
  let s = String(text ?? '').normalize('NFKC').toLowerCase()
  s = s.replace(/[A-Za-z]:\\[^\s'"），。]+/g, '<path>')
  s = s.replace(/(?:^|[\s（(])\/(?!\/)[^\s'"），。]+/g, ' <path>')
  s = s.replace(/\\[^\s'"），。]+/g, '<path>')
  s = s.replace(/[0-9]+/g, '#')
  s = s.replace(/\s+/g, '')
  return s.slice(0, 200)
}

/** 签名 = 去重键（targetName，缺则 target）+ 报错首行（V4：同对象+同报错才并）。 */
export function signatureOf(key, detail) {
  const firstLine = String(detail ?? '').split('\n', 1)[0] || ''
  return `${String(key || '').trim()}|${normalizeSig(firstLine)}`
}

// ── ID：自产形态，防路径穿越 ───────────────────────────────────────────
const ID_RE = /^fb[0-9a-z]+-[0-9a-z]+$/
let lastGeneratedAt = 0
let lastGeneratedSeq = -1
export function newId(now = Date.now(), seq) {
  let stamp = now
  let suffix = seq
  if (suffix === undefined) {
    if (stamp <= lastGeneratedAt) {
      stamp = lastGeneratedAt
      suffix = ++lastGeneratedSeq
    } else {
      lastGeneratedAt = stamp
      lastGeneratedSeq = 0
      suffix = 0
    }
  }
  return `fb${stamp.toString(36)}-${suffix.toString(36)}`
}
export const isKnownId = (id) => ID_RE.test(String(id || ''))

// ── 池 ─────────────────────────────────────────────────────────────────
/**
 * 打开反馈池（root = home/storages/gaea-feedback/model）。扫盘进内存，坏文件
 * 跳过进 problems，不炸整库（V4 口径）。
 */
export function openStore(root, log = console, options = {}) {
  fs.mkdirSync(root, { recursive: true })
  const items = new Map()
  const archivedItems = new Map()
  const problems = []
  const archiveRoot = options.archiveRoot || `${root}.archive`
  const scan = (dir, target, label) => {
    let names = []
    try { names = fs.readdirSync(dir) } catch { return }
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      if (!isKnownId(name.slice(0, -'.json'.length))) { problems.push(`跳过${label}非常规文件名: ${name}`); continue }
      try {
        const item = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
        if (!item || typeof item !== 'object' || !item.id) throw new Error('缺 id')
        target.set(item.id, item)
      } catch (e) {
        problems.push(`跳过${label}坏文件 ${name}: ${e.message}`)
      }
    }
  }
  scan(root, items, '')
  scan(archiveRoot, archivedItems, '归档')
  if (problems.length) log.log(`[gaea-feedback] ${problems.length} 个坏文件被跳过：${problems.join('；')}`)

  const fileOf = (id, archived = false) => path.join(archived ? archiveRoot : root, `${id}.json`)
  /** 原子写：tmp + rename。 */
  const write = (item, archived = false) => {
    const dir = archived ? archiveRoot : root
    fs.mkdirSync(dir, { recursive: true })
    const tmp = fileOf(item.id, archived) + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(item, null, 2), 'utf8')
    fs.renameSync(tmp, fileOf(item.id, archived))
  }

  return {
    root,
    archiveRoot,
    get size() { return items.size },
    get archivedSize() { return archivedItems.size },
    problems,
    /** 活跃条目（新→旧）。 */
    list() {
      return [...items.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    },
    /** 已归档条目（新→旧）；archived 标记供面板区分。 */
    listArchived() {
      return [...archivedItems.values()]
        .map((item) => ({ ...item, archived: true }))
        .sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)))
    },
    get(id) { return items.get(id) },
    /**
     * 提交一条：签名命中未结条目 → 并入（occurrences++、sessionIds 追加）；否则新建。
     * 返回 { item, merged }。draft 字段应已过校验与脱敏。
     */
    add(draft) {
      const sig = signatureOf(draft.targetName || draft.target, draft.detail)
      for (const e of items.values()) {
        if (!OPEN_STATUSES.includes(e.status)) continue
        if (signatureOf(e.targetName || e.target, e.detail) !== sig) continue
        e.occurrences = (e.occurrences || 1) + 1
        e.updatedAt = new Date().toISOString()
        const ids = Array.isArray(e.context.sessionIds) ? e.context.sessionIds : []
        if (draft.context.sessionId && !ids.includes(draft.context.sessionId)) {
          ids.unshift(draft.context.sessionId)
          e.context.sessionIds = ids.slice(0, SESSION_IDS_CAP)
        }
        write(e)
        return { item: e, merged: true }
      }
      const item = {
        ...draft,
        status: 'new',
        resolution: '',
        occurrences: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      items.set(item.id, item)
      write(item)
      return { item, merged: false }
    },
    /** 状态回写（夜间消化用：fixed/wontfix/blocked + resolution）。未知 id 返回 null。 */
    update(id, patch) {
      const e = items.get(id)
      if (!e) return null
      if (patch.status && STATUSES.includes(patch.status)) e.status = patch.status
      if (typeof patch.resolution === 'string') e.resolution = patch.resolution.slice(0, 2000)
      e.updatedAt = new Date().toISOString()
      write(e)
      return e
    },
    /** 归档：活跃文件移入归档目录，离开夜间消化与去重合并的活跃池。 */
    archive(id) {
      const e = items.get(id)
      if (!e) return null
      fs.mkdirSync(archiveRoot, { recursive: true })
      const dst = fileOf(id, true)
      if (fs.existsSync(dst)) throw new Error(`归档中已有同名条目: ${id}`)
      fs.renameSync(fileOf(id), dst)
      items.delete(id)
      archivedItems.set(id, e)
      return { ...e, archived: true }
    },
    /** 恢复：把归档文件移回活跃池。 */
    restore(id) {
      const e = archivedItems.get(id)
      if (!e) return null
      const dst = fileOf(id)
      if (fs.existsSync(dst)) throw new Error(`活跃池已有同名条目: ${id}`)
      fs.renameSync(fileOf(id, true), dst)
      archivedItems.delete(id)
      items.set(id, e)
      return e
    },
    /** 彻底删除：活跃或归档中的条目都移除。不存在返回 false。 */
    remove(id) {
      if (items.has(id)) {
        fs.unlinkSync(fileOf(id))
        items.delete(id)
        return true
      }
      if (archivedItems.has(id)) {
        fs.unlinkSync(fileOf(id, true))
        archivedItems.delete(id)
        return true
      }
      return false
    },
    /** 收口：释放监听与句柄（本实现纯文件，无句柄，占位同 gaea-memory 生命周期口径）。 */
    close() { items.clear(); archivedItems.clear() },
  }
}

// ── 校验与整备（execute 前的最后一道；index.js 调用）────────────────────
/**
 * 把模型给的字段整备成可落盘的 draft：脱敏、截断、枚举兜底、程序附带上下文。
 * 返回 { ok, draft | error }。
 */
export function prepareDraft(args = {}, context = {}, genId = newId) {
  const title = sanitizeText(String(args.title ?? '').trim())
  const detail = sanitizeText(String(args.detail ?? '').trim())
  if (!title) return { error: '未提交：title 必填（一句话说清问题）。' }
  if (!detail) return { error: '未提交：detail 必填（现象、复现或触发场景、期望与实际的差距）。' }
  const titleCut = [...title].length > TITLE_MAX_RUNES ? [...title].slice(0, TITLE_MAX_RUNES).join('') + '…' : title
  let detailCut = detail
  if (Buffer.byteLength(detail, 'utf8') > DETAIL_MAX_BYTES) {
    detailCut = Buffer.from(detail, 'utf8').subarray(0, DETAIL_MAX_BYTES).toString('utf8') + '\n…（超过 8KiB 已截断）'
  }
  const target = TARGETS.includes(args.target) ? args.target : 'other'
  const targetName = sanitizeText(String(args.targetName ?? '').trim()).slice(0, 120)
  const kind = KINDS.includes(args.kind) ? args.kind : 'other'
  const severity = SEVERITIES.includes(args.severity) ? args.severity : 'medium'
  return {
    ok: true,
    draft: {
      id: genId(),
      title: titleCut,
      detail: detailCut,
      target,
      targetName,
      kind,
      severity,
      origin: context.origin || 'model',
      context: {
        preset: String(context.preset || ''),
        sessionId: String(context.sessionId || ''),
        rootSessionId: String(context.rootSessionId || ''),
        model: String(context.model || ''),
        sessionIds: context.sessionId ? [String(context.sessionId)] : [],
        source: context.origin || 'model',
      },
    },
  }
}
