// 档案存储 —— V4 store.go 的纯文件形态：一场一目录 session.json + results/*.md
// + 归档发言。单进程内存缓存 + 原子写（tmp+rename）；席位执行中的直播快照走
// 1s 节流写（V4 工具心跳节流先例）。

import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ISSUE_STATUSES } from './protocol.js'

const SAFE_ID = /^[A-Za-z0-9_-]+$/

const sha256 = (s) => createHash('sha256').update(String(s), 'utf8').digest('hex')
let atomicSeq = 0

function atomicWrite(file, text) {
  // 每个写者独占临时名：独立开场并行落档时不能共用 session.json.tmp，
  // 否则一个写者 rename 后另一个会撞 ENOENT，或把对方半成品覆盖。
  const tmp = file + '.tmp-' + process.pid + '-' + (++atomicSeq) + '-' + randomUUID().slice(0, 8)
  try {
    writeFileSync(tmp, text, { encoding: 'utf8', flag: 'wx' })
    // Windows 原子写硬缝：rename 的目标会被 Defender/索引器短暂锁住报
    // EPERM/EACCES。逐次退避；临时名已隔离，失败也不会连累其他写者。
    let lastErr
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        renameSync(tmp, file)
        return
      } catch (e) {
        lastErr = e
        const code = String(e && e.code || '')
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(code)) throw e
        const until = Date.now() + 15 * (attempt + 1)
        while (Date.now() < until) { /* 毫秒级瞬时锁 */ }
      }
    }
    throw lastErr
  } finally {
    try { if (existsSync(tmp)) rmSync(tmp, { force: true }) } catch { /* 清理尽力而为 */ }
  }
}

export function openStore(dataRoot) {
  const sessionsDir = join(dataRoot, 'sessions')
  const resultsDir = join(dataRoot, 'results')
  mkdirSync(sessionsDir, { recursive: true })
  mkdirSync(resultsDir, { recursive: true })
  const cache = new Map()
  const pendingFlush = new Map() // id → timer

  const dirOf = (id) => {
    if (!SAFE_ID.test(id)) throw new Error('非法会话 ID：' + id)
    return join(sessionsDir, id)
  }
  const fileOf = (id) => join(dirOf(id), 'session.json')
  // 归档区（V4 transcript.go 对应物）：发言/材料全文落盘，席位提示词里的
  // 「全文见文件 <路径>」是真路径——席位用文件工具回读原文（幻觉防线）。
  // 路径归一为正斜杠（brief.js 零反斜杠纪律；Windows 文件工具两向兼容）。
  const archiveDirOf = (id) => join(dirOf(id), 'archive').replace(/\\/g, '/')

  /** 发言全文归档：一场一文件，返回绝对路径（写失败返回 ''，分发降级不挡议事）。 */
  const archiveContribution = (session, c) => {
    try {
      const dir = archiveDirOf(session.id)
      mkdirSync(dir, { recursive: true })
      const head = [
        '# 贡献 ' + c.id,
        '- 席位：' + (c.seatName || c.seatId) + '（' + c.seatId + '）',
        '- 轮次：' + c.round + '（' + (c.phase === 'moderation' ? '主席小结' : c.phase === 'opening' ? '开场' : '讨论') + '）',
        '- 时间：' + new Date(c.createdAt || Date.now()).toISOString(),
        '',
      ].join('\n')
      const file = join(dir, c.id + '.md')
      atomicWrite(file, head + String(c.content || '') + '\n')
      return file
    } catch { return '' }
  }

  /** 材料全文归档（开议时一次性落），返回 { name → 绝对路径 } 映射。 */
  const archiveMaterials = (session) => {
    const out = {}
    const mats = session.brief?.materials || []
    if (!mats.length) return out
    try {
      const dir = archiveDirOf(session.id)
      mkdirSync(dir, { recursive: true })
      mats.forEach((m, i) => {
        const name = 'material-' + (i + 1) + '.md'
        const file = join(dir, name)
        atomicWrite(file, '# 材料 · ' + (m.name || '未命名') + '\n\n' + String(m.content || '') + '\n')
        out[i] = { name: m.name || '未命名', path: file }
      })
    } catch { /* 归档不可用：分发降级为全文内联/预览，不挡议事 */ }
    return out
  }

  const load = (id) => {
    const file = fileOf(id)
    if (!existsSync(file)) return null
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch (e) {
      throw new Error('会话档案损坏（' + id + '）：' + String(e?.message || e))
    }
  }

  const save = (session) => {
    session.updatedAt = Date.now()
    mkdirSync(dirOf(session.id), { recursive: true })
    atomicWrite(fileOf(session.id), JSON.stringify(session, null, 2))
    cache.set(session.id, session)
    return session
  }

  /** 席位执行中的直播快照：1s 节流（拖尾一次），不阻塞。 */
  const saveThrottled = (session) => {
    const id = session.id
    if (pendingFlush.has(id)) return
    const timer = setTimeout(() => {
      pendingFlush.delete(id)
      // remove() 清 cache/目录后，旧闭包不得把已删场次重新写出来。
      if (cache.get(id) !== session) return
      try { save(session) } catch { /* 直播快照失败不致命，末轮收声有全量写 */ }
    }, 1000)
    pendingFlush.set(id, timer)
  }

  return {
    dataRoot,
    sessionsDir,
    resultsDir,

    /** 开新议题：状态 briefing，等主席取件。rounds=0（默认）表示不设轮数上限——
     *  2026-12-18 用户令取消开题时的轮次约束，何时收口由主席判断；非 0 的旧值只对
     *  兜底线（点名单 / 宿主自驱）生效。 */
    create({ title, context = '', successCriteria = '', materials = [], rounds = 0, seats = ['codex', 'gaea', 'grok', 'zcode'], chairman = '', workspaceId = '', workspaceTitle = '', mode = 'roundtable', path = 'independent', budgetMinutes = 0, pauseEachRound = false, parentId = '', untilConsensus = false }) {
      const now = Date.now()
      let id
      do id = 'pan_' + now.toString(36) + Math.random().toString(36).slice(2, 6)
      while (cache.has(id) || existsSync(join(sessionsDir, id)))
      const orderedSeats = [...new Set((Array.isArray(seats) ? seats : []).map((s) => String(s || '').trim()).filter(Boolean))]
      const session = {
        id,
        createdAt: now,
        updatedAt: now,
        status: 'briefing', // briefing → running → (waiting_input ⇄ running) → (paused ⇄ running) → completed | cancelled | failed
        title: String(title || '').trim(),
        brief: { topic: String(title || '').trim(), context: String(context || ''), successCriteria: String(successCriteria || ''), materials },
        config: {
          rounds: Math.min(Math.max(Number(rounds) || 0, 0), 999), // 0=不设轮数上限
          seats: orderedSeats,
          chairman: orderedSeats.includes(chairman) ? chairman : (orderedSeats.includes('gaea') ? 'gaea' : (orderedSeats[0] || '')),
          workspaceId: String(workspaceId || '').trim(),
          workspaceTitle: String(workspaceTitle || '').trim(),
          mode: ['roundtable', 'inquiry', 'redteam'].includes(mode) ? mode : 'roundtable',
          path: ['round_robin', 'independent', 'blind'].includes(path) ? path : 'independent',
          budgetMinutes: Math.max(0, Math.round(Number(budgetMinutes) || 0)),
          pauseEachRound: Boolean(pauseEachRound),
          untilConsensus: Boolean(untilConsensus), // 共识停机：全员一致且无残留才收口（DID 防空转）
        },
        parentId: String(parentId || ''),
        contributions: [],
        issues: [],
        notes: [],
        verdict: null,
        signoff: null,
        gatePending: false, // pauseEachRound 模式下：轮间停车待放行
        live: {}, // seatId → { startedAt, buffer }（进行中的直播快照；收声后清空）
        seatSessions: {}, // seatId → 引擎会话 ID（续接凭证）
        publicSeq: 0, // Public Journal 单调序号
        publicJournal: [], // 公共传播唯一事实源（流式/私有/失败不进入）
        contextReceipts: [], // 每轮投递边界/哈希/消息引用/结局
        contextCursors: {}, // seatId → 已见 publicSeq；用于下一轮增量窗口
        failedRuns: [], // 席位执行失败的已观测轨迹（成功发言的轨迹随 contribution.trace 持久化）
        didConsumed: {}, // DID 指纹 → true（已消费的可执行核验；主席小结落档时记一笔）
        warnings: [],
      }
      // 材料归档全文路径（序号 → { name, path }），分发层 buildBrief 消费
      session.brief.materialFiles = archiveMaterials(session)
      return save(session)
    },

    archiveDirOf,
    archiveContribution,
    archiveMaterials,

    get(id) {
      if (cache.has(id)) return cache.get(id)
      const s = load(id)
      if (s) cache.set(id, s)
      return s
    },

    save,

    saveThrottled,

    list() {
      const out = []
      let entries = []
      try { entries = readdirSync(sessionsDir, { withFileTypes: true }) } catch { entries = [] }
      for (const e of entries) {
        if (!e.isDirectory() || !SAFE_ID.test(e.name)) continue
        try {
          let s = cache.get(e.name)
          if (!s) {
            s = load(e.name)
            if (s) cache.set(e.name, s)
          }
          if (!s) continue
          out.push({
            id: s.id, title: s.title, status: s.status, createdAt: s.createdAt, updatedAt: s.updatedAt,
            rounds: s.config.rounds, seats: s.config.seats, chairman: s.config.chairman || '', workspaceId: s.config.workspaceId || '', workspaceTitle: s.config.workspaceTitle || '', mode: s.config.mode, path: s.config.path,
            contributions: (s.contributions || []).length,
            openIssues: (s.issues || []).filter((i) => i.status === 'open').length,
            hasVerdict: Boolean(s.verdict),
            signedOff: Boolean(s.signoff),
          })
        } catch { /* 损坏档案列表跳过，get 时再报 */ }
      }
      return out.sort((a, b) => b.createdAt - a.createdAt)
    },

    /** 计数器：贡献 ID 序号。 */
    nextSeq(session, seatId, round) {
      const n = (session.contributions || []).filter((c) => c.seatId === seatId && c.round === round).length + 1
      return n
    },

    newContributionId(session, seatId, round, seq) {
      const short = session.id.replace(/^pan_/, '')
      return 'pan_' + short + '-' + seatId + '-r' + round + '-' + seq
    },

    newIssueId(session, round, seq) {
      const short = session.id.replace(/^pan_/, '')
      return 'issue-' + short + '-r' + round + '-' + seq
    },

    newNoteId(session) {
      const short = session.id.replace(/^pan_/, '')
      return 'pan_' + short + '-user-' + ((session.notes || []).length + 1)
    },

    /** 签注：SHA256 绑定确认的是哪一版 Verdict。 */
    signoff(session, note = '') {
      if (!session.verdict) throw new Error('本场还没有终局小结，不能签注')
      const verdictSha256 = session.verdict.verdictSha256 || verdictSha256Of(session)
      session.verdict.verdictSha256 = verdictSha256
      session.signoff = { at: Date.now(), note: String(note || ''), verdictSha256 }
      save(session)
      writeResultMd(session)
      return session.signoff
    },

    /** 终局小结落档：算哈希、写 results/<id>.md、状态转 completed。 */
    completeWithVerdict(session, verdict) {
      if (!verdict || !String(verdict.summary || '').trim()) throw new Error('终局小结缺 summary')
      session.verdict = { ...verdict, createdAt: Date.now() }
      session.status = 'completed'
      session.live = {}
      save(session)
      writeResultMd(session)
      return session.verdict
    },

    verdictSha256Of(session) {
      // 签注会把 verdictSha256 写回 verdict 本身；计算时必须剔除该元字段，
      // 否则签注前后/二次核对会得到两个不同哈希。
      const { verdictSha256: _ignored, ...body } = session.verdict || {}
      return sha256(JSON.stringify(body))
    },

    writeResultMd,

    /** 纪要 Markdown（面板导出与 results/ 落盘同一渲染）。 */
    renderResultMd: renderResultMd,

    remove(id) {
      const dir = dirOf(id)
      const timer = pendingFlush.get(id)
      if (timer) clearTimeout(timer)
      pendingFlush.delete(id)
      if (!existsSync(dir)) return false
      rmSync(dir, { recursive: true, force: true })
      cache.delete(id)
      return true
    },

    flushAll() {
      for (const t of pendingFlush.values()) clearTimeout(t)
      pendingFlush.clear()
      for (const s of cache.values()) {
        try { save(s) } catch { /* 尽力而为 */ }
      }
    },
  }

  // ── results/<id>.md ──

  function verdictSha256Of(session) {
    const { verdictSha256: _ignored, ...body } = session.verdict || {}
    return sha256(JSON.stringify(body))
  }

  function renderResultMd(session) {
    const L = []
    L.push('# 众神殿纪要 · ' + (session.title || session.id))
    L.push('')
    L.push('- 场次：' + session.id)
    L.push('- 状态：' + session.status + (session.signoff ? '（已签注）' : ''))
    L.push('- 席位：' + (session.config.seats || []).join(' / '))
    L.push(session.config.rounds ? '- 轮数上限：' + session.config.rounds : '- 轮数上限：不设（何时收口由主席判断）')
    L.push('')
    L.push('【议题】' + (session.brief.topic || ''))
    if (session.brief.successCriteria) L.push('\n【成功标准】\n' + session.brief.successCriteria)
    if (session.brief.context) L.push('\n【背景与约束】\n' + session.brief.context)
    L.push('\n## 分歧台账\n')
    const issues = session.issues || []
    if (issues.length === 0) L.push('（无）')
    for (const i of issues) {
      L.push('- ' + i.id + '（' + (ISSUE_STATUSES[i.status] || i.status) + '）第 ' + i.round + ' 轮 ' + (i.seatName || i.seatId) + '：' + i.summary)
      if (i.targetContributionId) L.push('  - 对象：' + i.targetContributionId + (i.challengedClaim ? '｜命题：' + i.challengedClaim : ''))
      if (i.evidence) L.push('  - 依据：' + i.evidence)
      if (i.flipCondition) L.push('  - 翻转条件：' + i.flipCondition)
      if (i.verification) L.push('  - 下一步核验：' + i.verification)
      if (i.responseVerdict) L.push('  - 回应结论：' + i.responseVerdict)
    }
    L.push('\n## 发言纪要\n')
    for (const c of session.contributions || []) {
      L.push('### [' + c.id + '] ' + c.seatName + ' · 第 ' + c.round + ' 轮 · ' + (c.phase === 'moderation' ? '主席小结' : c.phase === 'opening' ? '开场' : '讨论'))
      L.push('')
      L.push(String(c.content || '').trim() || '（空）')
      const p = c.protocol || {}
      const meta = []
      if (p.confidence) meta.push('置信度：' + p.confidence)
      if (p.consensus) meta.push('共识状态：' + (p.consensus === 'yes' ? '一致' : '仍有分歧'))
      if (p.discussionAct) meta.push('讨论动作：' + (ACT_L[p.discussionAct] || p.discussionAct) + (p.targetContributionId ? ' → ' + p.targetContributionId : ''))
      if (p.residual) meta.push('剩余分歧：' + p.residual)
      if (meta.length) L.push('\n> ' + meta.join(' ｜ '))
      L.push('')
    }
    const verdict = session.verdict
    if (verdict) {
      L.push('## 终局小结（Verdict）\n')
      L.push('```json')
      L.push(JSON.stringify({ ...verdict, verdictSha256: undefined }, null, 2))
      L.push('```')
      if (session.signoff) {
        L.push('\n## 签注\n')
        L.push('- 签注时间：' + new Date(session.signoff.at).toISOString())
        L.push('- 绑定 Verdict SHA256：' + session.signoff.verdictSha256)
        if (session.signoff.note) L.push('- 附注：' + session.signoff.note)
      }
    }
    return L.join('\n')
  }

  function writeResultMd(session) {
    if (session.status !== 'completed' && !session.signoff) return
    mkdirSync(resultsDir, { recursive: true })
    atomicWrite(join(resultsDir, session.id + '.md'), renderResultMd(session))
  }
}

const ACT_L = { claim: '主张', challenge: '质疑', respond: '回应', revise: '修正', reinforce: '补强', broaden: '拓宽' }
