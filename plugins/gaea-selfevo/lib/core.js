// gaea-selfevo 纯库：池存储 + 签名去重 + 脱敏。不 import 宿主任何东西，
// host-smoke 直接 import 本文件跑回归（scripts/host-smoke/gaea-selfevo.test.mjs）。
// （2027-01-01 由 gaea-feedback 改名：插件 id/目录/存储根随改，工具名 ai_feedback 不变。）
//
// V4 蒸馏口径（C:\AI\wubigrok internal/gaea/feedback）：
//   - 一条反馈一个 JSON 文件（<id>.json），坏文件读取时跳过不炸整库；盘是唯一真源
//     （夜间代理直接改盘），内存快照每个操作前重扫；
//   - 签名归一化去重：同对象 + 同归一化报错首行 命中未结条目 → 并入累计 occurrences，
//     不另建文件；措辞不同的疑似同题留给人工/夜间代理合并，不用向量自动合并（并错丢信息）；
//   - 落盘前脱敏（报错原文可能带密钥；V4 七条形态 + 2026-12-26 审计补的漏网形态）；
//     体量闸 detail ≤ 8KiB（按字节截、不劈多字节字符）；
//   - ID 只认自产形态，防路径穿越；写盘 tmp+rename 原子换。

import fs from 'node:fs'
import path from 'node:path'

// 对象域 = harness 组件模型对号入座（2027-01-01 随 harness² 蒸馏扩：guardrail/memory/
// subagent/script 四个新位；tool 兼工具指导文案）。扩枚举只影响 schema 描述与校验兜底，
// 池内旧条目的 target 字符串不动。
export const TARGETS = ['tool', 'skill', 'prompt', 'plugin', 'mcp', 'ui', 'workflow', 'model', 'guardrail', 'memory', 'subagent', 'script', 'other']
export const KINDS = ['bug', 'friction', 'missing', 'excess', 'change', 'other']
export const SEVERITIES = ['low', 'medium', 'high']
export const STATUSES = ['new', 'triaging', 'fixed', 'wontfix', 'blocked', 'ask']
export const DAYTIME_DECISIONS = ['proceed', 'decline', 'custom']
export const DAYTIME_ANSWER_MAX_RUNES = 800
const DAYTIME_DECISION_LABEL = { proceed: '同意建议，继续处理', decline: '不处理', custom: '按用户回答处理' }
const DAYTIME_DECISION_DEFAULT = {
  proceed: '同意现有建议，请按反馈中给出的方向继续处理。',
  decline: '不采纳，这条不再处理。',
}
function daytimeStamp(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value || '').slice(0, 10)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
/** ask = 夜间代理拿不准、留白天问用户裁决（2026-12-25 用户令：无法判断的不硬判）。
 * 未结状态：签名去重只在这些状态里找合并对象（ask 未裁决，同题继续并入）。 */
const OPEN_STATUSES = ['new', 'triaging', 'blocked', 'ask']
export const DETAIL_MAX_BYTES = 8192
export const TITLE_MAX_RUNES = 120
/** 并入时 context.sessionIds 最多留最近这几个，防长尾会话把文件撑大。 */
export const SESSION_IDS_CAP = 10

// ── 脱敏 ────────────────────────────────────────────────────────────────
// ① V4 mnemo.Sanitize 七条形态的等价实现；② 2026-12-26 审计补的漏网形态（对照 V4
// sanitize.go 少了 GitHub / Google / Slack 三条；本机现役的 xAI 键、智谱 id.secret 键、
// 带 -/_ 的 sk- 键〔sk-proj-… / sk-ant-…：原字符类不含 -_，整条漏〕、Cookie 行、中文
// 标签、私钥块、URL 查询串里的凭据、启动命令行里的 --runtime-key/--secret 都不在内）。
// 留标签只换值的条目用 $1 捕获（标签是定位信息，排障时有用）；其余整段换 [REDACTED]。
const REDACTED = '[REDACTED]'
const SECRET_RULES = [
  // ① V4 七条
  { re: /\bsk-[A-Za-z0-9][A-Za-z0-9_-]{14,}/g, to: REDACTED }, // OpenAI/DeepSeek/Anthropic/项目键
  { re: /\bbearer\s+[A-Za-z0-9._~+/=-]{12,}/gi, to: REDACTED }, // 任意大小写（原只认 Bearer/bearer）
  { re: /\b(api[_-]?key|apikey)\s*[=:：]\s*['"]?[A-Za-z0-9._~+/=-]{8,}/gi, to: `$1=${REDACTED}` },
  { re: /\b(password|passwd|pwd)\s*[=:：]\s*['"]?[^\s'"]{4,}/gi, to: `$1=${REDACTED}` },
  { re: /\b(token|secret)\s*[=:：]\s*['"]?[A-Za-z0-9._~+/=-]{8,}/gi, to: `$1=${REDACTED}` },
  { re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, to: REDACTED }, // AWS 访问键与临时键
  { re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{5,}/g, to: REDACTED }, // JWT
  // ② 2026-12-26 审计补
  { re: /\bauthorization\s*[=:：]\s*['"]?[A-Za-z0-9._~+/=-]{16,}/gi, to: `authorization=${REDACTED}` }, // 非 Bearer 方案（ApiKey … / Basic …）
  { re: /\b(?:basic|apikey|api-key)\s+[A-Za-z0-9._~+/=-]{16,}/gi, to: REDACTED },
  { re: /\b(set-cookie|cookie)\s*[=:：]\s*[^\n]{8,}/gi, to: `$1=${REDACTED}` }, // 整行换（配对 cookie 就是凭据）
  { re: /(密钥|秘钥|令牌|密码|口令|访问码)(\s*[：:=]\s*['"]?)(?=[^\s'"，。；]*[A-Za-z0-9])[^\s'"，。；]{6,}/g, to: `$1$2${REDACTED}` }, // 中文标签；值里须有 ASCII 字母数字，防「密码：请到设置里查看」被误换
  { re: /\bxai-[A-Za-z0-9]{20,}/g, to: REDACTED }, // xAI
  { re: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g, to: REDACTED }, // GitHub
  { re: /\bgithub_pat_[A-Za-z0-9_]{30,}/g, to: REDACTED },
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/g, to: REDACTED }, // Google
  { re: /\bxox[abprse]-[A-Za-z0-9-]{10,}/g, to: REDACTED }, // Slack
  { re: /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g, to: REDACTED }, // Stripe
  { re: /\b[0-9a-f]{32}\.[A-Za-z0-9]{16}\b/g, to: REDACTED }, // 智谱 / GLM 形 id.secret
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|\n\s*\n|$)/g, to: REDACTED }, // 私钥块（到 END 行或空行为止）
  { re: /([?&](?:api[_-]?key|apikey|access_token|refresh_token|token|key|sig|signature|secret|password|passwd|authtoken)=)[^\s&'"#<>]+/gi, to: `$1${REDACTED}` }, // URL 查询串
  { re: /(\s--?(?:runtime-key|secret|token|password|api-key|apikey|authtoken)(?:=|\s+))('[^'\n]*'|"[^"\n]*"|[^\s"']+)/gi, to: `$1${REDACTED}` }, // 启动命令行（start-v5-web 的 --runtime-key / --secret）
]

/** 把文本里疑似密钥的片段换成 [REDACTED]。标题、正文、工具名都过这一道。 */
export function sanitizeText(text) {
  let s = String(text ?? '')
  for (const { re, to } of SECRET_RULES) s = s.replace(re, to)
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
 * 打开反馈池（root = home/storages/gaea-selfevo/model）。
 *
 * 盘是唯一真源，内存只是此刻的快照（2026-12-26 审计）：夜间消化代理按 runbook 直接改
 * 盘上 JSON（status/resolution）、晨报也直接落盘，本进程收不到任何通知——所以每个公开
 * 操作先重扫盘再干活。此前只在开库时扫一次：面板要等宿主重载才看得到夜间结果；同签名
 * 反馈并入时更会把内存里的旧条目整文件写回，夜间回写的 status/resolution 被静默抹掉。
 * 池是几十到几百个小文件，整扫一次个位数毫秒。坏文件跳过进 problems，不炸整库（V4 口径）。
 */
export function openStore(root, log = console, options = {}) {
  fs.mkdirSync(root, { recursive: true })
  const items = new Map()
  const archivedItems = new Map()
  const problems = []
  const archiveRoot = options.archiveRoot || `${root}.archive`
  let loggedProblems = ''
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
  /** 重扫盘（开库与每个公开操作前）。坏文件清单变了才再记一行日志，免得每次操作刷屏。 */
  const reload = () => {
    items.clear()
    archivedItems.clear()
    problems.length = 0
    scan(root, items, '')
    scan(archiveRoot, archivedItems, '归档')
    const text = problems.join('；')
    if (problems.length && text !== loggedProblems) {
      loggedProblems = text
      log.log(`[gaea-selfevo] ${problems.length} 个坏文件被跳过：${text}`)
    }
  }
  reload()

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
    /** 重扫盘（外部直接改了池文件后想立刻看到时也可显式调用）。 */
    reload,
    /** 活跃条目（新→旧）。 */
    list() {
      reload()
      return [...items.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    },
    /** 已归档条目（新→旧）；archived 标记供面板区分。 */
    listArchived() {
      reload()
      return [...archivedItems.values()]
        .map((item) => ({ ...item, archived: true }))
        .sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)))
    },
    get(id) { reload(); return items.get(id) },
    /**
     * 提交一条：签名命中未结条目 → 并入（occurrences++、sessionIds 追加）；否则新建。
     * 返回 { item, merged }。draft 字段应已过校验与脱敏。
     */
    add(draft) {
      reload()
      const sig = signatureOf(draft.targetName || draft.target, draft.detail)
      for (const e of items.values()) {
        if (!OPEN_STATUSES.includes(e.status)) continue
        if (signatureOf(e.targetName || e.target, e.detail) !== sig) continue
        e.occurrences = (e.occurrences || 1) + 1
        e.updatedAt = new Date().toISOString()
        // 夜间代理手改过的条目可能没有 context：没有就补一个空壳，不让一次并入炸掉。
        e.context = e.context && typeof e.context === 'object' ? e.context : {}
        const ids = Array.isArray(e.context.sessionIds) ? e.context.sessionIds : []
        if (draft.context?.sessionId && !ids.includes(draft.context.sessionId)) {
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
      reload()
      const e = items.get(id)
      if (!e) return null
      if (patch.status && STATUSES.includes(patch.status)) e.status = patch.status
      if (typeof patch.resolution === 'string') e.resolution = patch.resolution.slice(0, 2000)
      e.updatedAt = new Date().toISOString()
      write(e)
      return e
    },
    /**
     * 白天回答：只接收仍停在 ask 的条目。回答追加进 resolution（夜间代理按 new 继续消化时
     * 一定会看到），同时保留结构化 daytimeAnswer；状态回到 new，重新进入夜间队列。
     */
    answer(id, input, now = new Date().toISOString()) {
      reload()
      const e = items.get(id)
      if (!e) return { ok: false, error: '反馈不存在' }
      if (e.status !== 'ask') return { ok: false, error: `只有「白天问」里的反馈可以回答（当前状态：${e.status}）` }
      const prep = prepareDaytimeAnswer(input)
      if (!prep.ok) return prep
      const label = DAYTIME_DECISION_LABEL[prep.answer.decision]
      const prior = String(e.resolution || '').trim()
      const marker = `【${daytimeStamp(now)} 白天回答｜${label}】${prep.answer.text}`
      const priorRunes = [...prior]
      const markerRunes = [...marker]
      const joinedRunes = priorRunes.length ? [...priorRunes, '\n', ...markerRunes] : markerRunes
      e.resolution = joinedRunes.length <= 4000
        ? joinedRunes.join('')
        : `${priorRunes.slice(0, 4000 - markerRunes.length - 2).join('')}…\n${marker}`
      e.daytimeAnswer = { ...prep.answer, answeredAt: now }
      e.status = 'new'
      e.updatedAt = now
      write(e)
      return { ok: true, item: e }
    },
    /** 归档：活跃文件移入归档目录，离开夜间消化与去重合并的活跃池。 */
    archive(id) {
      reload()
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
      reload()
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
      reload()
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
/** 按字节上限截断且不劈多字节字符（Buffer.subarray 会把汉字劈成半个序列，解码出 U+FFFD）。 */
export function truncateUtf8(text, maxBytes) {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text
  const buf = Buffer.from(text, 'utf8').subarray(0, maxBytes)
  // 退掉尾部的续字节（10xxxxxx），再看首字节还差几个字节：不够就一并退掉。
  let end = buf.length
  while (end > 0 && (buf[end - 1] & 0xC0) === 0x80) end--
  if (end > 0) {
    const lead = buf[end - 1]
    const need = lead >= 0xF0 ? 4 : lead >= 0xE0 ? 3 : lead >= 0xC0 ? 2 : 1
    if (buf.length - (end - 1) < need) end--
  }
  return buf.subarray(0, end).toString('utf8')
}

/** 白天回答整备：枚举校验、脱敏、空值默认与长度上限。 */
export function prepareDaytimeAnswer(input = {}) {
  input = input || {}
  const decision = String(input.decision ?? '').trim()
  if (!DAYTIME_DECISIONS.includes(decision)) return { ok: false, error: '请选择处理方向' }
  let text = sanitizeText(String(input.text ?? '').trim())
  if (!text && decision === 'custom') return { ok: false, error: '自定义回答不能为空' }
  if (!text) text = DAYTIME_DECISION_DEFAULT[decision]
  if ([...text].length > DAYTIME_ANSWER_MAX_RUNES) {
    return { ok: false, error: `回答最多 ${DAYTIME_ANSWER_MAX_RUNES} 字` }
  }
  return { ok: true, answer: { decision, text } }
}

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
  const detailCut = Buffer.byteLength(detail, 'utf8') > DETAIL_MAX_BYTES
    ? truncateUtf8(detail, DETAIL_MAX_BYTES) + '\n…（超过 8KiB 已截断）'
    : detail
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
