// gaea-pantheon 宿主半边 —— 众神殿（挂一级导轨「众神殿」）。
//
// 双激活（gaea-dream 同款，config.face 分流）：
//   根级（本 patch 行）  → 面板 RPC：connection.fetch.register('/api/gaea-pantheon')，
//                          {endpoint, payload} 契约（gaea-memory/gaea-toolbox 同款）。
//   预设会话工具面      → preset-pantheon 插件清单行 `- name: gaea-pantheon /
//                          config: { face: tool }`：注册 pantheon_* 工具族（主席会话
//                          编排用）。tools 是 agent 作用域服务，根级拿不到，反向亦然。
// 两面共用进程级单例（模块级 service）：进行中席位直播流、档案缓存两边同源。
//
// 编排口径（2026-12-18 三次纠正后的终态）：**主席是编排者**。主席=独立根主对话
// （preset pantheon，模型是 Gaea 自己的 DeepSeek），身上挂一个 DSH 上游原生 Goal
// （目标=主持本场直到收口）；每个回合结束后由上游 goal-round-driver 自动续跑，宿主
// 不向主席发任何消息（不投任务书、不冒充用户）。主席用 pantheon_* 专属工具亲自点名
// 子席、落轮间小结、落终局；宿主只做三件事：提供工具与记账、把会议状态同步到目标
// 生命周期（停车=暂停、放行=恢复、收口=完成、失败=阻塞）、留一道无进展安全网。
// 没有轮次上限——何时收口由主席判断；圆桌规则（每轮在席席位各发言一次、一圈点完才
// 小结、小结后才进下一轮）在工具边界强制。子席全是根的真实 DSH Child Session
// （gaea 原生预设；codex/grok/zcode 走 vendored dsh-acp-agent 的 ACP 接管）。
// 主席根调不到宿主工具（停在 V4 旧路由的外部代理上）时退到「点名单」兜底线；旧 CLI
// 回退线与降级线是「宿主自驱」——这两条线里宿主仍会向主席投任务，所以有界、留痕、
// 不是正路径。语义层蒸馏自 V4 internal/pantheon。
//
// 停车与审批：席位 NEEDS INPUT 由协议解析捕获（会议转 waiting_input，主席转呈
// 用户）；审批走 DSH 原生机制。

import { createHash, randomUUID } from 'node:crypto'
import path from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { openStore } from './pantheon/store.js'
import { extractProtocol, residualBlocks, normalizeResponseVerdict, parseChairEnvelope, parseChairDecision, parseChairAlignment, parseChairPlan, normalizeSeatRef, consecutiveDriftRounds, chairPullBackNotice, filterChairAssignments, duplicatedAssignmentWarning, CHAIR_DRIFT_PULLBACK_THRESHOLD, chairAssignmentReceipts, receiptStatusLabel, roundReachedConsensus, consensusShortfallWarning, didCheck, chairInstructionFor } from './pantheon/protocol.js'
import { runSeatRound } from './pantheon/runner.js'
import { probeAllSeats, probeSeat, seatDef, CHAIRMAN_DEF, armGrokAcpAuth } from './pantheon/seats.js'

// 回执 / 文案里的席位显示名：认得到的席位给 name，认不到的原样给 id。
const seatDisplayNameOf = (seatId) => {
  const id = String(seatId || '')
  const def = seatDef(id)
  return (def && (def.name || def.id)) || id || '席位'
}
import { assembleSeatPrompt, assembleChairPrompt, assembleVerdictPrompt, assembleChairPlanPrompt, MODERATION_FORMAT, VERDICT_SCHEMA_HINT } from './pantheon/brief.js'

export const name = 'gaea-pantheon'

const ID = 'gaea-pantheon'
const ROUTE = '/api/gaea-pantheon'
const TRACE_LIMIT = 72
const TRACE_TEXT_LIMIT = 600

const clipTraceText = (value, max = TRACE_TEXT_LIMIT) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  return [...text].length > max ? [...text].slice(0, max).join('') + '…' : text
}
const TRACE_STATUS = new Set(['running', 'completed', 'failed', 'cancelled', 'info'])
const TRACE_TYPES = new Set(['run', 'engine', 'tool', 'command', 'model', 'output', 'retry', 'step', 'plan', 'error'])

/** 错误原因链（DSH SubagentError 把真因放在 cause 里——只报外层一句
 *  "subagent … is unavailable" 等于没报，2026-12-18 真机排障实证）。 */
const errorChainText = (error, max = 4) => {
  const parts = []
  let cur = error
  for (let i = 0; cur && i < max; i++) {
    const text = String((cur && cur.message) || cur || '').trim()
    if (text && parts[parts.length - 1] !== text) parts.push(text)
    cur = cur && cur.cause !== cur ? cur.cause : null
  }
  return parts.join(' ← ') || '未知原因'
}

/** 席位失败原因给用户的说法。vendored dsh-acp-agent 的「选中的模型不由预设提供」是
 *  配置与引擎目录不一致，原文只说现象；这里补上成因与修法（2026-12-18 真机：Grok 席
 *  连续缺席——裸起的 grok 没有鉴权上下文，目录缓存不刷新，预设声明的 grok-4.7 被拒）。 */
const seatFailureText = (text) => {
  const raw = String(text || '')
  if (!/不由 \S+ 预设提供/.test(raw)) return raw
  return raw.replace(/[。.\s]+$/, '') + '。两种成因：① 席位没有鉴权上下文——未鉴权的引擎不刷新模型目录缓存（Grok 在 ~/.grok/models_cache.json），报告停在旧目录；② 预设声明的模型表与引擎目录不一致。先跑 node scripts/check-acp-seat-models.mjs 对账（它用席位在产线上的同一份 env 问引擎），再改 plugins/gaea-pantheon/cordis.patch.yml 里该预设的 model / models，改后重启宿主'
}

/** DSH 子席「不可恢复」：冷恢复失败（日志不可加载 / 无续接状态）。 */
const isNotResumable = (error) => {
  if (!error) return false
  if (error.code === 'NOT_RESUMABLE') return true
  let cur = error
  for (let i = 0; cur && i < 4; i++) {
    if (cur.code === 'NOT_RESUMABLE') return true
    cur = cur.cause !== cur ? cur.cause : null
  }
  return /is unavailable|has no supported continuation state|NOT_RESUMABLE|cannot be resumed/.test(String(error.message || error))
}

/** 同轮互盲轮（V4 parallelRound 同款判据）：互盲驳论全轮、独立开场仅第 1 轮。 */
const blindRound = (config, round) => {
  const path = String(config?.path || 'independent')
  return path === 'blind' || (round === 1 && path === 'independent')
}

/**
 * 互盲视图：把本轮他人的陈词、台账新条与公共台账条目从提示词组装用的档案
 * 副本里摘掉。并行点名时「谁先收声」不得改变其他席位的提示词；按 round 现算、
 * 不依赖内存快照，宿主重启后仍成立。
 */
const blindViewOf = (session, round) => {
  const view = JSON.parse(JSON.stringify(session))
  view.contributions = (view.contributions || []).filter((c) => c.round !== round || c.phase === 'moderation')
  view.issues = (view.issues || []).filter((i) => Number(i.round) !== round)
  view.publicJournal = (view.publicJournal || []).filter((e) => Number(e.round) !== round || e.kind === 'moderation')
  return view
}

/**
 * 席位执行轨迹收集器：只收可观察事件（启动、引擎就绪、原生工具、步骤、收声、
 * 重试、完成/失败），不收集模型隐藏思维内容。工具同 id 更新为一条，记录真实
 * 开始偏移与持续时间，既可供 live 轮询也可随 contribution 持久化。
 */
export function createTraceCollector(startedAt = Date.now()) {
  const items = []
  const cleanStatus = (value) => TRACE_STATUS.has(value) ? value : (value === 'ok' ? 'completed' : value === 'error' ? 'failed' : 'info')
  const emit = (raw = {}) => {
    const now = Date.now()
    const type = TRACE_TYPES.has(raw.type) ? raw.type : 'step'
    const status = cleanStatus(raw.status)
    const id = clipTraceText(raw.id || (type + '-' + (items.length + 1)), 100)
    const hasLabel = raw.label !== undefined && raw.label !== null && String(raw.label).trim() !== ''
    const label = clipTraceText(hasLabel ? raw.label : ({ running: '执行中', completed: '已完成', failed: '执行失败', cancelled: '已终止', info: '记录' }[status]), 180)
    const detail = clipTraceText(raw.detail || '')
    const kind = clipTraceText(raw.kind || '', 48)
    let item = items.find((x) => x.id === id)
    if (item) {
      const changed = item.status !== status || (hasLabel && item.label !== label) || (detail && item.detail !== detail) || (kind && item.kind !== kind)
      if (!changed) return { changed: false, item: { ...item } }
      if (hasLabel) item.label = label
      if (detail) item.detail = detail
      if (kind) item.kind = kind
      item.status = status
      item.updatedAt = now
      item.durationMs = Math.max(0, now - item.at)
    } else {
      item = {
        id, type, status, label, detail, kind,
        at: now,
        elapsedMs: Math.max(0, now - startedAt),
        updatedAt: now,
        durationMs: 0,
      }
      items.push(item)
      if (items.length > TRACE_LIMIT) {
        // 保留 run 起点；中间过老步骤按时间淘汰，防止异常流把会话 JSON 撑大。
        const keepRun = items.find((x) => x.type === 'run')
        const tail = items.slice(-(TRACE_LIMIT - (keepRun ? 1 : 0)))
        if (keepRun && !tail.includes(keepRun)) items.splice(0, items.length, keepRun, ...tail)
        else items.splice(0, items.length, ...tail)
      }
    }
    return { changed: true, item: { ...item } }
  }
  return {
    startedAt,
    emit,
    has: (id) => items.some((x) => x.id === id),
    current: () => [...items].reverse().find((x) => x.status === 'running') || null,
    snapshot: () => items.map((x) => ({ ...x })),
    finish(status, detail = '') {
      const finalStatus = status === 'completed' ? 'completed' : status === 'cancelled' ? 'cancelled' : 'failed'
      for (const item of items) {
        if (item.status !== 'running') continue
        item.status = finalStatus
        item.updatedAt = Date.now()
        item.durationMs = Math.max(0, item.updatedAt - item.at)
      }
      emit({ id: 'run', type: 'run', status: finalStatus, label: finalStatus === 'completed' ? '本轮陈词完成' : finalStatus === 'cancelled' ? '本轮已终止' : '本轮执行失败', detail })
      return items.map((x) => ({ ...x }))
    },
  }
}

// 进程级单例：根级面与预设面同进程共享（gaea-dream 作业位同思路）。
const services = new Map()

function serviceFor(ctx, bindDshRuntime = true) {
  const home = String(process.env.DSH_HOME || '').trim()
  if (!home) throw new Error('DSH_HOME 未设置：众神殿档案没有落点')
  if (services.has(home)) {
    const existing = services.get(home)
    // 预设工具面与根级面板面共用单例；只有根级面负责绑定 DSH runtime，避免
    // 子代理作用域的 ctx 覆盖宿主级 sessionController/subagents 服务。
    if (bindDshRuntime) existing.setDshRuntime?.(ctx)
    return existing
  }
  const svc = createService({ home, inject: bindDshRuntime ? { dsh: ctx } : {} })
  services.set(home, svc)
  return svc
}

/**
 * 众神殿服务：档案 + 席位执行 + 自驱编排循环 + 台账/停机语义。测试可直连
 * createService 并经 inject 注入假 runner/探针（V4 NewManager(root, runner, emit)
 * 同款缝——循环测试不 spawn 真 CLI）。
 */
/** 等一个 agent 空闲（席位「确认就位」的初始轮收尾）。三种出口：空闲 → resolve；
 *  signal 中止 / whenIdle 拒绝 / 超时 → reject（超时先调 onTimeout，调用方掐掉卡住的回合）。
 *  2026-12-19 审计前这个等待没有超时：子席引擎卡住不发事件时，点名只等用户终止。 */
export function waitForAgentIdle(agent, { signal, timeoutMs, onTimeout = null } = {}) {
  if (!agent || typeof agent.whenIdle !== 'function') return Promise.resolve()
  return new Promise((resolve, reject) => {
    let done = false
    let timer = null
    const finish = (error) => {
      if (done) return
      done = true
      if (timer) clearTimeout(timer)
      signal?.removeEventListener?.('abort', onAbort)
      if (error) reject(error)
      else resolve()
    }
    const onAbort = () => finish(new Error('已被终止'))
    if (signal?.aborted) return onAbort()
    signal?.addEventListener?.('abort', onAbort, { once: true })
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => {
        if (done) return
        try { onTimeout?.() } catch { /* 已停或不可中断 */ }
        finish(new Error('席位就位轮超时（' + Math.round(timeoutMs / 1000) + ' 秒）：子席没有在限时内结束初始回合'))
      }, timeoutMs)
    }
    Promise.resolve().then(() => agent.whenIdle()).then(() => finish(), (error) => finish(error))
  })
}

export function createService({ home, inject = {} }) {
  const runSeatRoundImpl = inject.runSeatRound || runSeatRound
  const probeAllSeatsImpl = inject.probeAllSeats || probeAllSeats
  let dshRuntime = inject.dsh || null
  const setDshRuntime = (runtime) => {
    if (runtime) dshRuntime = runtime
  }
  const dataRoot = path.join(home, 'storages', 'gaea-pantheon')
  const store = openStore(dataRoot)
  const running = new Map() // sessionId → AbortController（面板终止用）

  // 中断恢复（V4 RecoverInterrupted 对应物）：宿主重启后，内存里没有活循环的
  // running 场落 interrupted——不伪造失败（没人说它输了，只是没人看见收声），
  // 发言保留，可经 resume 续跑。waiting_input 是「停着等人」，原样保留。
  try {
    for (const row of store.list()) {
      if (row.status !== 'running' && row.status !== 'interrupted') continue
      const s = store.get(row.id)
      if (!s) continue
      let changed = false
      if (s.status === 'running') {
        s.status = 'interrupted'
        s.error = '宿主重启中断：未观测到收声，已保留此前发言，可 resume 续跑'
        s.warnings = [...(s.warnings || []), s.error].slice(-40)
        changed = true
      }
      // live 是本进程内存里的在途快照；重启后旧进程已不存在，必须清空，
      // 否则 UI 会把 interrupted 场继续画成“席位在直播”。旧版本已落成
      // interrupted 但带 live 的档案也在启动时顺手自愈。
      if (s.live && Object.keys(s.live).length) {
        s.live = {}
        changed = true
      }
      if (changed) store.save(s)
    }
  } catch { /* 清扫失败不阻塞服务启动 */ }

  const roundOf = (session) => Math.max(0, ...(session.contributions || []).map((c) => c.round || 0))

  // 席位探针 TTL 缓存（2026-12-18 前端完善批）：probeAllSeats 每席 spawnSync
  // `--version`，直播轮询 1.5s 一次 inventory 若每次实探 = 每 1.5s 起两个子进程。
  // 探针只查存在性/版本、不发模型请求，60s 缓存不损开议决策；主席工具面
  // pantheon_seats 仍走实时 probeAllSeats（开议前核对名册要新鲜值）。
  const PROBE_TTL_MS = 60 * 1000
  let probeCache = null // { at, rows }
  const probeSeatsCached = async () => {
    if (probeCache && Date.now() - probeCache.at < PROBE_TTL_MS) return probeCache.rows
    const rows = await probeAllSeatsImpl()
    probeCache = { at: Date.now(), rows }
    return rows
  }

  // ── 记录贡献（协议解析 + 台账全生命周期 + 信封处理 + 停机捕获）──

  const contributionByID = (session, id) => (session.contributions || []).find((c) => c.id === id) || null
  const issueAuditText = (c) => [c.protocol?.residualEvidence, c.protocol?.evidenceHandle, c.protocol?.residualAgainst].filter(Boolean).join('；')
  const normalizeIssueSummary = (v) => String(v || '').split(/\s+/).filter(Boolean).join(' ')

  // V4 applyIssueAttribution：主张方/异议方只从明确引用的贡献归因，不猜测补位。
  function applyIssueAttribution(session, issue, c) {
    if (c.protocol?.targetContributionId) {
      const target = contributionByID(session, c.protocol.targetContributionId)
      if (target && target.seatId !== c.seatId) {
        issue.claimSeatIds = [...new Set([...(issue.claimSeatIds || []), target.seatId])]
        issue.claimSeatNames = [...new Set([...(issue.claimSeatNames || []), target.seatName])]
      }
    }
    issue.dissentSeatIds = [...new Set([...(issue.dissentSeatIds || []), c.seatId])]
    issue.dissentSeatNames = [...new Set([...(issue.dissentSeatNames || []), c.seatName])]
    if (c.protocol?.residualAgainst) {
      const t = contributionByID(session, c.protocol.residualAgainst)
      if (t) issue.counterpointIds = [...new Set([...(issue.counterpointIds || []), t.id])]
    }
  }

  // V4 翻转举证审计：同席从「仍有分歧」翻到「一致」，正文必须引用说服它的
  // 证据（贡献 ID）；未举证的翻转不阻塞议事但按从众嫌疑留痕。
  function flipAuditWarning(session, c) {
    if (c.protocol?.consensus !== 'yes') return ''
    for (let i = session.contributions.length - 1; i >= 0; i--) {
      const prev = session.contributions[i]
      if (prev.seatId === c.seatId && prev.protocol?.consensus === 'no') {
        const cites = c.content.includes('贡献 ID') || /pan_[A-Za-z0-9_-]+-[a-z]+-r?\d*-?\d*/.test(c.content) || c.protocol?.residualEvidence || c.protocol?.evidenceHandle
        if (!cites) return c.seatName + ' 第 ' + c.round + ' 轮从「仍有分歧」翻转为「一致」，但正文未引用说服它的证据（贡献 ID）——按从众嫌疑记录'
        break
      }
    }
    return ''
  }

  // ── Public Journal / Context Receipt（方案 A 的共享传播与审计层）──

  const sha256Text = (value) => createHash('sha256').update(String(value || ''), 'utf8').digest('hex')

  function stableContextHashOf(session) {
    const canonical = {
      title: String(session.title || ''),
      brief: {
        topic: String(session.brief?.topic || ''),
        context: String(session.brief?.context || ''),
        successCriteria: String(session.brief?.successCriteria || ''),
        materials: (session.brief?.materials || []).map((m) => ({ name: String(m?.name || ''), content: String(m?.content || '') })),
      },
      config: {
        rounds: session.config?.rounds,
        seats: session.config?.seats || [],
        chairman: session.config?.chairman || '',
        mode: session.config?.mode || '',
        path: session.config?.path || '',
      },
    }
    return sha256Text(JSON.stringify(canonical))
  }

  function appendPublicEntry(session, contribution) {
    if (!contribution || !contribution.id) return null
    session.publicJournal = Array.isArray(session.publicJournal) ? session.publicJournal : []
    const present = session.publicJournal.find((entry) => entry.contributionId === contribution.id)
    if (present) {
      contribution.publicSeq = present.publicSeq
      return present
    }
    const publicSeq = Math.max(0, Number(session.publicSeq) || 0) + 1
    session.publicSeq = publicSeq
    const bodyHash = sha256Text(contribution.content || '')
    const entry = {
      publicSeq,
      kind: contribution.phase === 'moderation' ? 'moderation' : 'contribution',
      round: contribution.round,
      seatId: contribution.seatId,
      seatName: contribution.seatName,
      contributionId: contribution.id,
      sessionRef: contribution.engineSessionId
        ? { sessionId: contribution.engineSessionId, messageId: contribution.messageId || '', seq: contribution.messageSeq ?? null, sha256: bodyHash }
        : null,
      summary: [...String(contribution.content || '')].slice(0, 240).join(''),
      hash: bodyHash,
      createdAt: contribution.createdAt || Date.now(),
    }
    session.publicJournal.push(entry)
    contribution.publicSeq = publicSeq
    return entry
  }

  function appendPublicNote(session, note) {
    if (!note) return null
    session.publicJournal = Array.isArray(session.publicJournal) ? session.publicJournal : []
    const publicSeq = Math.max(0, Number(session.publicSeq) || 0) + 1
    session.publicSeq = publicSeq
    const summary = [...String(note.text || '')].slice(0, 240).join('')
    const entry = {
      publicSeq,
      kind: 'user-' + String(note.kind || 'note'),
      round: Number(note.deliveredRound) || roundOf(session),
      seatId: 'user',
      seatName: '用户',
      noteId: note.id,
      targetSeat: note.targetSeat || '',
      summary,
      hash: sha256Text(note.text || ''),
      createdAt: note.createdAt || Date.now(),
    }
    session.publicJournal.push(entry)
    return entry
  }

  function ensurePublicJournalSeeded(session) {
    if (!session) return
    if (!Array.isArray(session.publicJournal)) session.publicJournal = []
    if (session.publicJournal.length) return
    let changed = false
    for (const contribution of session.contributions || []) {
      if (contribution.publicSeq !== undefined) continue
      appendPublicEntry(session, contribution)
      changed = true
    }
    if (changed) store.save(session)
  }

  function publishDeferredJournal(sessionId, orderedSeatIds = [], round = 0) {
    const session = store.get(sessionId)
    if (!session) return []
    const rank = new Map((orderedSeatIds || []).map((id, index) => [id, index]))
    const pending = (session.contributions || [])
      .filter((c) => c && c.publicSeq === undefined && (!round || c.round === round))
      .slice()
      .sort((a, b) => (rank.get(a.seatId) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.seatId) ?? Number.MAX_SAFE_INTEGER) || (a.createdAt || 0) - (b.createdAt || 0))
    if (!pending.length) return []
    const entries = []
    for (const contribution of pending) {
      const entry = appendPublicEntry(session, contribution)
      if (entry) {
        entries.push(entry)
        const receipt = (session.contextReceipts || []).find((item) => item.contributionId === contribution.id)
        if (receipt) {
          receipt.publicSeq = entry.publicSeq
          receipt.publishedAt = Date.now()
        }
      }
    }
    store.save(session)
    return entries
  }

  function recordContribution(session, o) {
    const seatId = String(o.seatId || '').trim() || 'unknown'
    // seatId 会进入 contribution.id，而归档文件名由 id 派生；旧工具面允许调用方
    // 直接传 seat，必须在进入任何路径拼接前封死 ..、斜杠和反斜杠。
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(seatId)) throw new Error('非法席位 ID：' + seatId)
    const def = seatDef(seatId)
    const round = Math.max(1, Math.round(Number(o.round) || 1))
    const phase = ['opening', 'discussion', 'moderation'].includes(o.phase) ? o.phase : 'discussion'
    const chairId = String(session.config?.chairman || '').trim()
    const seatName = String(o.seatName || '').trim() || (seatId === 'chairman' ? CHAIRMAN_DEF.name : (def?.name || seatId))
    const raw = String(o.content || '')
    if (!raw.trim()) throw new Error('贡献正文为空')
    const { protocol, cleaned } = extractProtocol(raw)
    const seq = store.nextSeq(session, seatId, round)
    const contribution = {
      id: store.newContributionId(session, seatId, round, seq),
      phase, round, seatId, seatName,
      purpose: o.purpose || phase,
      chairmanSeat: phase === 'moderation' ? (o.chairmanSeat || chairId || 'chairman') : undefined,
      content: cleaned || raw.trim(),
      protocol,
      createdAt: Date.now(),
      usage: o.usage || null,
      engineSessionId: o.engineSessionId || '',
      messageId: o.messageId || '',
      messageSeq: o.messageSeq ?? null,
      durationMs: o.durationMs || 0,
      error: o.error || '',
      startedAt: Number(o.startedAt) || 0,
      trace: Array.isArray(o.trace) ? o.trace.slice(-TRACE_LIMIT).map((x) => ({ ...x })) : [],
    }
    session.contributions.push(contribution)
    // 发言全文归档（V4 transcript.go 对应物）：提示词里的「全文见文件 <路径>」
    // 是真路径，席位用文件工具回读原文（转述纪律的幻觉防线）。
    contribution.archiveFile = store.archiveContribution(session, contribution) || ''
    // 并行轮先暂存，屏障后用 publishDeferredJournal 按名册顺序一次发布；
    // 串行轮/工具直写当场进入公共台账。
    if (!o.deferJournal) appendPublicEntry(session, contribution)
    const warnings = []
    const seqIssue = () => store.newIssueId(session, round, (session.issues || []).length + 1)
    const auditEvidence = () => protocol.evidenceHandle || protocol.residualEvidence || ''

    // 台账生命周期（V4 recordIssueLedger 对应物）。顺序照 V4：先按提出者自身
    // 信号闭合旧条目，再处理本轮动作——避免同一轮新开的质疑被本轮「一致」误关。
    if (phase !== 'moderation') {
      const selfConsensus = protocol.consensus === 'yes' && !residualBlocks(protocol.residual)
      if (selfConsensus) {
        for (const issue of session.issues || []) {
          if (issue.seatId !== seatId || issue.status !== 'open') continue
          issue.status = 'resolved'
          issue.resolvedAt = Date.now()
          issue.resolvedIn = round
          issue.blocking = false
          issue.disposition = '第 ' + round + ' 轮撤回'
          issue.resolutionEvidence = auditEvidence() || '（提出者声明一致且无残留）'
        }
      }
      // 响应/修正：绑到被回应的条目（V4 recordIssueResponseLocked 语义——
      // 回应只更新条目，不代替提出者撤回）。
      if ((protocol.discussionAct === 'respond' || protocol.discussionAct === 'revise') && (protocol.targetIssueId || protocol.targetContributionId)) {
        let matched = null
        for (const issue of session.issues || []) {
          if (issue.status !== 'open') continue
          if (protocol.targetIssueId && issue.id === protocol.targetIssueId) { matched = issue; break }
          if (!protocol.targetIssueId && protocol.targetContributionId && issue.targetContributionId === protocol.targetContributionId) { matched = issue; break }
        }
        if (matched) {
          matched.lastSeenIn = round
          if (protocol.responseVerdict) matched.responseVerdict = protocol.responseVerdict
          if (auditEvidence()) matched.responseEvidence = auditEvidence()
          matched.responseSeatIds = [...new Set([...(matched.responseSeatIds || []), seatId])]
          matched.responseContributionIds = [...new Set([...(matched.responseContributionIds || []), contribution.id])]
        } else {
          warnings.push(seatName + ' 第 ' + round + ' 轮的回应没有定位到 open 台账条目，原话保留')
        }
      }
      // 剩余分歧兜底开条（同席同措辞/同目标=同一分歧仍在，只推进 LastSeenIn）
      if (residualBlocks(protocol.residual)) {
        const summary = protocol.residual.slice(0, 200)
        let dup = null
        for (const issue of session.issues || []) {
          if (issue.seatId === seatId && issue.status === 'open' && (issue.summary === summary || (protocol.residualAgainst && issue.targetContributionId === protocol.residualAgainst && issue.origin === 'residual'))) { dup = issue; break }
        }
        if (dup) {
          applyIssueAttribution(session, dup, contribution)
          dup.lastSeenIn = round
          dup.blocking = true
          if (!dup.disposition) dup.disposition = '等待提出者回应'
          if (!dup.evidence) dup.evidence = auditEvidence()
          if (!dup.flipCondition) dup.flipCondition = protocol.residualFlipCondition || ''
          if (!dup.verification) dup.verification = protocol.residualVerification || ''
        } else {
          const issue = {
            id: seqIssue(), round, seatId, seatName, origin: 'residual',
            summary, evidence: auditEvidence(),
            flipCondition: protocol.residualFlipCondition || '', verification: protocol.residualVerification || '',
            targetContributionId: protocol.residualAgainst || '', status: 'open',
            blocking: true, disposition: '等待提出者回应', lastSeenIn: round,
          }
          applyIssueAttribution(session, issue, contribution)
          session.issues.push(issue)
        }
      }
      // 定向质疑开条（V4 recordChallengeIssueLocked：目标必须存在、不得自指）
      if (protocol.discussionAct === 'challenge' && protocol.targetContributionId) {
        const target = contributionByID(session, protocol.targetContributionId)
        if (!target) {
          warnings.push(seatName + ' 第 ' + round + ' 轮质疑的目标贡献 ' + protocol.targetContributionId + ' 不存在，原文已保留但未开条')
        } else if (target.seatId === seatId) {
          warnings.push(seatName + ' 第 ' + round + ' 轮质疑了自己的贡献，未建立分歧关系')
        } else {
          const summary = (protocol.challengedClaim || '质疑 ' + target.seatName + ' 的主张：' + (target.content || '').split('\n')[0].slice(0, 120)).slice(0, 200)
          let dup = null
          for (const issue of session.issues || []) {
            if (issue.seatId === seatId && issue.status === 'open' && issue.targetContributionId === protocol.targetContributionId && normalizeIssueSummary(issue.summary) === normalizeIssueSummary(summary)) { dup = issue; break }
          }
          if (dup) {
            dup.lastSeenIn = round
            dup.blocking = true
            applyIssueAttribution(session, dup, contribution)
          } else {
            const issue = {
              id: seqIssue(), round, seatId, seatName, origin: 'challenge',
              summary, evidence: auditEvidence(),
              flipCondition: protocol.residualFlipCondition || '', verification: protocol.residualVerification || '',
              targetContributionId: protocol.targetContributionId,
              challengedClaim: summary, status: 'open',
              blocking: true, disposition: '等待被质疑方回应', lastSeenIn: round,
            }
            applyIssueAttribution(session, issue, contribution)
            session.issues.push(issue)
          }
        }
      }
      if (protocol.discussionAct && !protocol.discussionAct.match(/^(claim|challenge|respond|revise|reinforce|broaden)$/)) {
        warnings.push(seatName + ' 第 ' + round + ' 轮声明的动作无法识别，已按普通陈词保存')
      }
      // 翻转举证审计（V4 p0truth）
      const flip = flipAuditWarning(session, contribution)
      if (flip) warnings.push(flip)
    }

    // 主席信封处理（V4 A1/E3/议题对齐刀；仅 moderation 相；终局汇总相 o.envelope=false 关掉——
    // 汇总输出是导语+JSON，没有信封，硬解析只会添「无法识别」的噪声警告）
    if (phase === 'moderation' && o.envelope !== false) {
      const env = parseChairEnvelope(contribution.content)
      const dec = parseChairDecision(contribution.content)
      const align = parseChairAlignment(contribution.content)
      contribution.content = env.visible
      if (env.malformed) warnings.push('第 ' + round + ' 轮主席信封解析失败，已降级为普通小结（原文见归档）')
      else if (dec.malformed) warnings.push('第 ' + round + ' 轮主席终局信号无法识别，按「继续」处理')
      else if (align.malformed) warnings.push('第 ' + round + ' 轮主席议题对齐度无法识别，按「未判定」处理')
      const { assignments, dropped } = filterChairAssignments(env.assignments, session.config.seats)
      if (dropped > 0) warnings.push('第 ' + round + ' 轮主席信封有 ' + dropped + ' 条派工指向非参会席位，已丢弃')
      if (dec.decision.status !== 'continue' && assignments.length > 0) {
        warnings.push('第 ' + round + ' 轮主席终局为 ' + dec.decision.status + '，同时带了派工，已忽略派工')
        assignments.length = 0
      }
      if (assignments.length) contribution.chairAssignments = assignments
      if (align.alignment.status) {
        contribution.chairAlignment = align.alignment.status
        if (align.alignment.note) contribution.chairDriftNote = align.alignment.note
      }
      if (align.alignment.status === 'drift') {
        // V4 时序：先数「本轮之前」的连续 drift，再 +1（当前贡献已入档，切片排除）
        const streak = consecutiveDriftRounds(session.contributions.slice(0, -1)) + 1
        if (streak >= CHAIR_DRIFT_PULLBACK_THRESHOLD) {
          contribution.content += chairPullBackNotice(round, streak, align.alignment.note)
          warnings.push('第 ' + round + ' 轮主席连续 ' + streak + ' 轮判定议题漂移，已向全员注入宿主拉回指令')
        }
      }
      const dupWarning = duplicatedAssignmentWarning(session)
      if (dupWarning) warnings.push(dupWarning)
      contribution.chairDecision = dec.decision.status !== 'continue' ? dec.decision : undefined
      // DID 消费（V4 didAllowsNextRound 时序）：主席小结落档=本轮结束——当前
      // open 台账的可执行核验指纹标记为已消费，下一轮的停机信号据此判定
      // 「还有没有新核验动作」。重复核验不是继续讨论的理由。
      session.didConsumed = { ...(session.didConsumed || {}) }
      for (const key of didCheck(session, session.didConsumed).keys) session.didConsumed[key] = true
    }

    // 停机捕获：NEEDS INPUT → 整场等用户（主席转呈）
    if (protocol.needsInput) {
      session.pendingQuestion = {
        questionId: 'q-' + contribution.id,
        contributionId: contribution.id, seatId, seatName,
        question: protocol.needsInput.question,
        default: protocol.needsInput.default || '',
        origin: 'seat', createdAt: Date.now(),
      }
      session.status = 'waiting_input'
    } else if (session.status === 'waiting_input' && !session.pendingQuestion) {
      session.status = 'running'
    }
    // 主席终局信号（E3）：blocked/needs-input 停车，completed 只在共识满足时被
    // verdict 门尊重（V4「completed 不越权」）
    if (phase === 'moderation' && contribution.chairDecision?.status === 'needs-input') {
      session.pendingQuestion = {
        questionId: 'q-' + contribution.id + '-chair',
        contributionId: contribution.id, seatId: '', seatName,
        question: '主席请求你回答：' + contribution.chairDecision.detail,
        default: '', origin: 'chair', createdAt: Date.now(),
      }
      session.status = 'waiting_input'
    } else if (phase === 'moderation' && contribution.chairDecision?.status === 'blocked' && !session.gatePending) {
      session.gatePending = true
      session.status = 'paused'
      session.gateReason = '主席判定阻塞：' + contribution.chairDecision.detail
    }
    // 决策门（pauseEachRound）：主席小结落档即停车待放行
    if (phase === 'moderation' && session.config.pauseEachRound && o.gate !== false && session.status === 'running') {
      session.gatePending = true
      session.status = 'paused'
    }
    delete session.live[seatId]
    if (seatId !== 'chairman' && o.engineSessionId) session.seatSessions[seatId] = o.engineSessionId
    session.warnings = [...(session.warnings || []), ...warnings].slice(-40)
    store.save(session)
    return contribution
  }

  // ── CLI 席一轮（gaea 席走子代理，不在此执行）──

  // V4 isTransientSeatFailure 简化移植：快速失败（空结果/进程早退/传输断链）
  // 同轮立刻再试一次；烧满时间预算的超时/取消/终止不试（同条件同结果）。
  const TRANSIENT_FAIL_BLACKLIST = /超时|已被终止|取消|鉴权|凭据|未找到|API \d{3}|ENOENT|EINVAL/i
  const TRANSIENT_FAIL_WINDOW_MS = 90 * 1000
  const seatAutoRetries = new Map() // sessionId\x00seatId → 已重试次数（每席每场 ≤1）
  const isTransientSeatFailure = (err, durationMs) => {
    const msg = String(err?.message || err || '')
    if (TRANSIENT_FAIL_BLACKLIST.test(msg)) return false
    if (/席位无输出|空回复|无可读输出/.test(msg)) return true
    return durationMs > 0 && durationMs <= TRANSIENT_FAIL_WINDOW_MS
  }

  async function runSeat(session, o) {
    const seatId = String(o.seat || o.seatId || '').trim()
    const round = Math.max(1, Math.round(Number(o.round) || 1))
    const phase = ['opening', 'discussion', 'moderation'].includes(o.phase) ? o.phase : 'discussion'
    const asChair = phase === 'moderation'
    // 方案 A 主路径：主席是独立根主对话，不是任何参会子席。所有 moderation /
    // verdict 任务都投到根；Gaea/Codex/Grok/ZCode 只接收各自 opening/discussion。
    if (dshRuntime && process.env.GAEA_PANTHEON_DSH_LOOP !== '0') {
      try {
        return await runDshSeat(session, { ...o, seatId: asChair ? 'chairman' : seatId, round, phase, asChair })
      } catch (e) {
        // 冷恢复的子席可能「unavailable」（2026-12-18 真机：ZCode 席在有失败工具
        // 调用的那轮之后，会话日志不再通过 v4 关系校验，之后每轮都恢复失败）。
        // 同轮自动以全新子席重试一次——丢的只是引擎侧续接，公共台账与归档都在；
        // 再失败才按缺席留痕。
        if (asChair || o.fresh === true || o.rebuilt === true || !isNotResumable(e)) throw e
        const cur = store.get(session.id)
        if (cur) {
          cur.warnings = [...(cur.warnings || []), seatNameOf(seatDef(seatId)) + ' 的席位会话无法恢复（' + errorChainText(e) + '），本轮以全新子席重试'].slice(-40)
          store.save(cur)
        }
        return await runDshSeat(session, { ...o, seatId, round, phase, asChair, fresh: true, rebuilt: true })
      }
    }
    const def = seatDef(seatId)
    if (!def) throw new Error('未知席位：' + seatId)
    if (!session.config.seats.includes(seatId)) throw new Error('席位 ' + seatId + ' 不在本场名册（' + session.config.seats.join('/') + '）')
    const configuredChair = String(session.config.chairman || '').trim()
    if (asChair && (!configuredChair || seatId !== configuredChair)) {
      throw new Error('本场主席是 ' + (configuredChair || '未配置') + '，不能由 ' + seatId + ' 代写轮间小结')
    }
    // GAEA_PANTHEON_DSH_LOOP=0 的旧 CLI runner 回退线保留旧的“所选席位主席”
    // 语义；主路径不经过这里。
    // gaea 席（channel=dsh）2026-12-18 起与 CLI 席同形可执行——宿主自驱编排直接点名；
    // 不再有「gaea 只能由主席模型 subagent 派活」的限制。
    const seats = session.config.seats
    const position = asChair ? 1 : Math.max(seats.indexOf(seatId), 0) + 1
    const fresh = Boolean(o.fresh)
    const resumeId = fresh ? '' : String(session.seatSessions[seatId] || '').trim()
    // 多轮上下文形态（V4 manager.go seatHistoryMode 选择逻辑对应物）：
    //   任何已有引擎会话的席（codex/grok/ACP zcode，resumeId 非空）→ delta；
    //   zcode 首次/降级直连（无引擎会话）→ full（往轮全文内联，预算舍最旧）；
    //   其余（首次调用/fresh/gaea 子代理）→ gradient（梯度分发）。
    let historyMode = 'gradient'
    if (asChair) historyMode = 'full'
    else if (phase !== 'opening') {
      if (resumeId) historyMode = 'delta'
      else if (seatId === 'zcode') historyMode = 'full'
    }
    if (['completed', 'cancelled'].includes(session.status)) throw new Error('本场已结束（' + session.status + '），不能再点名' + closedHintOf(session))
    if (session.status === 'paused') throw new Error('本场在轮间停车（决策门待放行）：请用户在面板点「放行下一轮」或说「继续」，由用户经 note kind=gate 放行后再点名')
    session.status = 'running'
    delete session.pendingQuestion
    const turnStartedAt = Date.now()
    const trace = createTraceCollector(turnStartedAt)
    const phaseLabel = asChair ? (o.verdict ? '终局汇总' : '轮间小结') : phase === 'opening' ? '开场陈述' : '补充讨论'
    trace.emit({ id: 'run', type: 'run', status: 'running', label: phaseLabel, detail: '第 ' + round + ' 轮' })
    let liveBuffer = ''
    session.live[seatId] = {
      startedAt: turnStartedAt, buffer: '', phase: phaseLabel, phaseCode: phase,
      purpose: o.verdict ? 'verdict' : phase, round, trace: trace.snapshot(), updatedAt: turnStartedAt,
    }
    store.save(session)
    const externalSignal = o.signal && typeof o.signal.aborted === 'boolean' ? o.signal : null
    const abort = externalSignal ? { signal: externalSignal } : new AbortController()
    if (!externalSignal) running.set(session.id, abort)
    const syncLive = () => {
      const liveSession = store.get(session.id)
      if (!liveSession) return
      const active = trace.current()
      liveSession.live[seatId] = {
        startedAt: turnStartedAt,
        buffer: liveBuffer.slice(-6000),
        phase: active?.label || phaseLabel,
        phaseCode: phase,
        purpose: o.verdict ? 'verdict' : phase,
        round,
        trace: trace.snapshot(),
        updatedAt: Date.now(),
      }
      store.saveThrottled(liveSession)
    }
    const recordFailedRun = (error, durationMs) => {
      const liveSession = store.get(session.id)
      if (!liveSession) return null
      const text = String(error || '未知原因')
      const finalTrace = trace.finish('failed', text)
      const failed = {
        id: 'fail-' + turnStartedAt.toString(36) + '-' + seatId,
        seatId, seatName: seatNameOf(def), round, phase, purpose: o.verdict ? 'verdict' : phase,
        startedAt: turnStartedAt, finishedAt: Date.now(), durationMs: Math.max(0, Number(durationMs) || Date.now() - turnStartedAt),
        error: text, trace: finalTrace,
      }
      liveSession.failedRuns = [...(liveSession.failedRuns || []), failed].slice(-12)
      delete liveSession.live[seatId]
      store.save(liveSession)
      return failed
    }
    try {
      const taskPrompt = asChair
        ? (o.verdict
          ? assembleVerdictPrompt({ seat: def, session, archiveDir: store.archiveDirOf(session.id), stopHint: o.stopHint })
          : assembleChairPrompt({
            seat: def, session, round, guidance: o.guidance,
            archiveDir: store.archiveDirOf(session.id), historyMode: 'full',
          }))
        : assembleSeatPrompt({
          seat: def, session, round, phase, position, total: seats.length,
          guidance: [chairInstructionFor(session, seatId, round), o.guidance].filter(Boolean).join('\n') || undefined,
          archiveDir: store.archiveDirOf(session.id), historyMode,
        })
      const runOnce = () => runSeatRoundImpl({
        seat: def,
        prompt: taskPrompt,
        resumeId,
        seatWorkDir: path.join(dataRoot, 'seatwork', session.id, seatId),
        images: [],
        signal: abort.signal,
        phase,
        round,
        onTrace: (event) => {
          if (trace.emit(event).changed) syncLive()
        },
        onDelta: (live) => {
          liveBuffer = String(live.deltaReassembly || '')
          if (!trace.has('output')) trace.emit({ id: 'output', type: 'output', status: 'running', label: '开始收声', detail: '模型正在生成可见陈词' })
          syncLive()
        },
      })
      let result = await runOnce()
      // 瞬时失败同轮自动重试一次（V4 runAgentWithRetry 简化移植；每席每场 ≤1 次，
      // 事件可见不静默——警告进 session.warnings）
      if (!result.ok && !abort.signal.aborted && isTransientSeatFailure(new Error(result.error), result.durationMs)) {
        const key = session.id + '\u0000' + seatId
        const retried = seatAutoRetries.get(key) || 0
        if (retried < 1) {
          seatAutoRetries.set(key, retried + 1)
          trace.emit({ id: 'retry-' + (retried + 1), type: 'retry', status: 'info', label: '瞬时失败，自动重试一次', detail: result.error || '' })
          syncLive()
          const liveSession = store.get(session.id)
          if (liveSession) {
            liveSession.warnings = [...(liveSession.warnings || []), seatNameOf(def) + ' 瞬时失败，自动重试一次（' + (result.error || '') + '）'].slice(-40)
            store.save(liveSession)
          }
          result = await runOnce()
        }
      }
      // 终止/收口/删档与在途 runner 返回可能同时发生；即使某个执行器忽略
      // AbortSignal，也绝不允许陈旧结果再落档或把终态改回 running。
      if (abort.signal.aborted) {
        trace.finish('cancelled', '本轮被用户终止或场次已收口')
        const liveSession = store.get(session.id)
        if (liveSession?.live?.[seatId]) {
          delete liveSession.live[seatId]
          store.save(liveSession)
        }
        throw new Error('已被终止')
      }
      if (!result.ok) {
        const errorText = result.error || '未知原因'
        const liveSession = store.get(session.id)
        if (liveSession) {
          // V4 dropEngineSessionWithoutOutput：引擎报错且零正文——续接会话可能
          // 已损坏，丢掉 ID 下一轮新建（代价一次冷启动），不让整场卡同一面墙。
          if (resumeId && !result.text && result.engineSessionId === '' && !abort.signal.aborted) {
            delete liveSession.seatSessions[seatId]
            liveSession.warnings = [...(liveSession.warnings || []), seatNameOf(def) + ' 调用失败且无输出，已丢弃续接会话 ' + resumeId.slice(0, 14) + '…（下轮新建）'].slice(-40)
          }
          recordFailedRun(errorText, result.durationMs)
        }
        throw new Error('席位执行失败：' + errorText)
      }
      const charCount = [...String(result.text || '')].length
      trace.emit({ id: 'output', type: 'output', status: 'completed', label: '陈词收声完成', detail: charCount + ' 字已生成' })
      const finalTrace = trace.finish('completed', charCount + ' 字陈词已落档')
      const current = store.get(session.id)
      if (!current) throw new Error('场次档案在执行中被删除')
      const contribution = recordContribution(current, {
        seatId: asChair ? 'chairman' : seatId, round, phase,
        seatName: asChair ? seatNameOf(def) + ' · 主席' : undefined,
        chairmanSeat: asChair ? seatId : undefined,
        content: result.text,
        usage: result.usage,
        engineSessionId: result.engineSessionId || resumeId,
        durationMs: result.durationMs,
        startedAt: turnStartedAt,
        trace: finalTrace,
        purpose: o.verdict ? 'verdict' : phase,
        envelope: o.verdict ? false : undefined,
        gate: o.verdict ? false : o.gate,
        deferJournal: Boolean(o.deferJournal),
      })
      if (asChair && (result.engineSessionId || resumeId)) current.seatSessions[seatId] = result.engineSessionId || resumeId
      if (asChair) delete current.live[seatId]
      // 席位 NEEDS INPUT 落档会把会话转 waiting_input——不许盖掉（2026-12-17 冒烟
      // 抓到的真 bug：此前 CLI 席的停车从未真正生效，只有 pantheon_chair_summary 路径没这问题）。
      if (!['waiting_input', 'paused'].includes(current.status)) current.status = 'running'
      store.save(current)
      return { contribution, stop: stopSignalOf(current, seats) }
    } catch (e) {
      // 非 result 通道抛出的意外异常也要收尾 live 并留下失败轨迹。
      if (store.get(session.id)?.live?.[seatId]) recordFailedRun(String((e && e.message) || e))
      throw e
    } finally {
      if (!externalSignal) running.delete(session.id)
    }
  }

  const seatNameOf = (def) => def?.name || def?.id || '席位'

  /** 终局收口（共识门共用）：untilConsensus 场未达全员一致且用户未豁免 → 拒绝。
   *  2026-12-18 取消轮次上限后，共识门的出口不再是「轮次用尽」而是用户：主席要么
   *  继续讨论，要么停车请用户裁决；用户豁免（面板「带缺口收口」/ 墙钟预算耗尽）后
   *  放行并带缺口警示、标 Partial。落档后 open 台账转 dissent。 */
  function completeVerdict(s, verdict = {}) {
    if (s.status === 'completed') throw new Error('本场已经收口，不能重复覆盖终局小结')
    if (s.status === 'cancelled') throw new Error('本场已被终止，不能再落终局小结')
    if (!String(verdict.summary || '').trim()) throw new Error('终局小结缺 summary')
    let partial = false
    if (s.config.untilConsensus && !s.config.untilConsensusWaived) {
      const roster = s.config.seats
      const round = Math.max(0, ...(s.contributions || []).map((c) => c.round || 0))
      const roundCs = (s.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation')
      if (!roundReachedConsensus(roundCs, roster.length)) {
        const did = didCheck(s, s.didConsumed || {})
        throw new Error('本场开启 untilConsensus 但第 ' + round + ' 轮未达全员一致：继续讨论' + (did.allow ? '——仍有 ' + did.keys.length + ' 个可执行核验动作（' + did.labels.join('、') + '），点名相关席位完成核验' : '——已无可执行的新核验动作：在小结里给出用户决策选项并以 needs-input 停车，由用户选择继续讨论或在议事面板豁免共识门（带缺口收口）'))
      }
    } else if (s.config.untilConsensus && s.config.untilConsensusWaived) {
      const roster = s.config.seats
      const round = Math.max(0, ...(s.contributions || []).map((c) => c.round || 0))
      if (!roundReachedConsensus((s.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation'), roster.length)) {
        partial = true
        s.warnings = [...(s.warnings || []), consensusShortfallWarning(roster, s, round, s.config.untilConsensusWaivedBy || '用户豁免')].slice(-40)
      }
    }
    // 结案终态（V4 V2 P1）：open 台账先转 dissent，再让 store 一次性落
    // session.json + results Markdown；避免先写“未闭合”再补第二次产生中间态。
    let dissentConverted = 0
    for (const issue of s.issues || []) {
      if (issue.status === 'open') {
        issue.status = 'dissent'
        issue.blocking = true
        issue.disposition = '讨论结束仍保留'
        dissentConverted++
      }
    }
    const stored = store.completeWithVerdict(s, { ...verdict, partial: Boolean(verdict.partial) || partial })
    // 手动/工具收口成功即成为终态：终止仍在途的席位。runSeat 的 abort 门会
    // 丢弃陈旧结果，避免席位晚到后把 completed 又写回 running。
    running.get(s.id)?.abort()
    running.delete(s.id)
    // 主席目标随会议收口而完成：上游驱动不再投目标回合
    syncChairGoal(s.id)
    return { ...stored, partial: stored.partial || partial, dissentConverted }
  }

  /** 停机判据信号（V4 共识门/DID 对应物）：给主席的诚实信号——继续还是收口。
   *  没有轮次上限：何时收口由主席判断，这里只把判据面摊开。 */
  function stopSignalOf(session, seats) {
    const roster = seats || session.config.seats || []
    const round = Math.max(0, ...(session.contributions || []).map((c) => c.round || 0))
    const roundCs = (session.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation')
    const consensusReached = roundReachedConsensus(roundCs, roster.length)
    const did = didCheck(session, session.didConsumed || {})
    const untilConsensus = Boolean(session.config.untilConsensus)
    const waived = Boolean(session.config.untilConsensusWaived)
    return {
      round,
      untilConsensus,
      untilConsensusWaived: waived,
      consensusReached,
      didRemaining: did.keys.length,
      didLabels: did.labels,
      hint: untilConsensus && !waived
        ? (consensusReached
          ? '全员共识达成且无剩余分歧——可落终局小结（pantheon_chair_verdict）'
          : (did.allow
            ? '未达全员一致；存在 ' + did.keys.length + ' 个未消费的可执行核验动作（' + did.labels.join('、') + '）——点名相关席位完成核验'
            : '未达全员一致；暂无可执行的新核验动作——verdict 会被共识门拒绝：继续讨论，或在小结里给出用户决策选项并以 needs-input 停车，请用户在议事面板选择豁免（带缺口收口）'))
        : untilConsensus && waived
          ? '共识门已由用户豁免：可在当前状态收口（标记 Partial，终局须写明缺口）'
          : '本场未开启 untilConsensus，也没有轮次上限：何时收口由你判断——全员共识且无阻塞分歧、成功标准已逐条回应、或继续讨论已无新证据与新核验动作（在小结里说明理由）时落终局小结',
    }
  }

  // ── 编排（V4 manager.go run 对应物）──
  //
  // 主席是编排者（2026-12-18 用户两次纠正：「主席不是编排者，反倒像汇总的子席」
  // 「为什么还是由编排向主席发信息」）。三条驱动线，主席主驱是正路径：
  //
  //   主席主驱——主席根上挂一个 DSH 原生 Goal（目标=主持本场直到收口）。上游
  //     goal-round-driver 在主席每个回合结束后自动接着推进，界面按原生「目标
  //     回合」呈现；主席用专属工具亲自点名（pantheon_chair_dispatch，同步等该席
  //     收声）、落轮间小结（pantheon_chair_summary）、收口（pantheon_chair_verdict），
  //     点谁、什么顺序、何时小结与收口全由主席决定。
  //     宿主不向主席发任何消息（不投唤醒任务书、不冒充用户）：只提供工具、记账，
  //     把会议状态同步到 Goal 生命周期（停车=暂停、放行=恢复、收口=完成、失败=阻塞），
  //     并留一道无进展安全网。用户在主对话按停止时上游驱动自己暂停目标，会议跟着
  //     转 interrupted；续跑即恢复目标。
  //   点名单——主席根停在 V4 旧路由（acp:* 外部代理）上、调不到宿主工具，或宿主
  //     没有 Goal 服务时的兜底：仍由主席决定每轮点谁、带什么指令
  //     （<pantheon-chair> 点名单信封），宿主照单执行；第 1 轮全员开场不问。
  //   宿主自驱——GAEA_PANTHEON_DSH_LOOP=0 的旧 CLI 回退线，或被强制
  //     （GAEA_PANTHEON_CHAIR=host）：按名册轮换点名，主席只做轮间小结。
  //
  // 停车点：决策门（paused）、席位 NEEDS INPUT（waiting_input）、用户终止
  // （cancelled）、全席失败/无进展（failed）——宁可停着，也不伪造活性。
  // 门放行/答题后由 dispatch 重新点火，按 pending 席续跑。
  // interrupted（用户在主对话按停止/宿主重启时仍在跑）也是停车点：循环不得再碰它，续跑走 resume
  const PARKED_STATUSES = ['paused', 'waiting_input', 'cancelled', 'completed', 'failed', 'interrupted']
  const loopLocks = new Set() // 防重入：同一场循环已在跑就不重复点火
  const loopRestarts = new Set() // 收尾窗口内又被 resume/answer/gate 点火 → 旧循环退出后补点一次
  const seatFailCounts = new Map() // `${sessionId}\0${seatId}@${round}` → 本场本轮失败次数
  const seatInflight = new Set() // 在途的主席点名 `${sessionId}\0${seatId}@${round}`（同席同轮不重复点名）

  const rotateOrder = (ids, n) => {
    const a = [...ids]
    if (!a.length) return a
    const k = ((n % a.length) + a.length) % a.length
    return [...a.slice(k), ...a.slice(0, k)]
  }

  // 本轮缺席：同一席位一轮内失败两次即记缺席，本轮不再反复点名同一面墙
  // （2026-12-18 真机：ZCode 每轮冷恢复都失败 + 主席小结被污染，循环在原地
  // 无限重试两者，直到用户手动终止）。缺席是运行状态，不是弃权；终局按缺席纪律
  // 如实写。下一轮自然重试；resume 也清本轮缺席与失败计数。
  const absentKey = (seatId, round) => seatId + '@' + round
  const isAbsent = (s, seatId, round) => Boolean(s && s.seatAbsent && s.seatAbsent[absentKey(seatId, round)])
  const absentSeatsOf = (s, round) => (s.config.seats || []).filter((id) => isAbsent(s, id, round))
  const markAbsent = (s, seatId, round, error) => {
    s.seatAbsent = { ...(s.seatAbsent || {}), [absentKey(seatId, round)]: String(error || '').slice(0, 400) }
  }
  const clearAbsent = (s, seatId, round) => {
    if (!s || !s.seatAbsent) return
    delete s.seatAbsent[absentKey(seatId, round)]
    if (!Object.keys(s.seatAbsent).length) delete s.seatAbsent
  }
  const noteSeatFailure = (s, seatId, round, error) => {
    const key = s.id + '\u0000' + absentKey(seatId, round)
    const n = (seatFailCounts.get(key) || 0) + 1
    seatFailCounts.set(key, n)
    if (n >= 2) markAbsent(s, seatId, round, error)
  }
  const resetSeatFailures = (s) => {
    const prefix = s.id + '\u0000'
    for (const key of seatFailCounts.keys()) if (key.startsWith(prefix)) seatFailCounts.delete(key)
    delete s.seatAbsent
  }

  const pendingSeatsOf = (s, round) => {
    const done = new Set((s.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation').map((c) => c.seatId))
    return (s.config.seats || []).filter((id) => !done.has(id) && !isAbsent(s, id, round))
  }

  /** 进度指纹：轮次 + 贡献条数 + 本轮是否已小结。一次迭代前后指纹不变=原地空转。 */
  const progressKeyOf = (s) => roundOf(s) + '|' + (s.contributions || []).length + '|' + (roundDoneOf(s, roundOf(s)) ? 1 : 0)

  const roundDoneOf = (s, round) => {
    const cs = (s.contributions || []).filter((c) => c.round === round)
    if (!cs.some((c) => c.phase !== 'moderation')) return false
    const chair = String(s.config.chairman || '').trim()
    return !chair || cs.some((c) => c.phase === 'moderation')
  }

  /** 待续轮次：本轮没走完（缺主席小结）→ 续本轮；走完 → 下一轮。 */
  const nextWorkRoundOf = (s) => {
    const round = roundOf(s)
    if (round === 0) return 1
    return roundDoneOf(s, round) ? round + 1 : round
  }

  const budgetExhaustedOf = (s) => {
    const minutes = Number(s.config.budgetMinutes) || 0
    if (minutes <= 0) return false
    return Date.now() - s.createdAt >= minutes * 60 * 1000 * 0.9
  }

  /** 兜底线（点名单 / 宿主自驱）的安全轮数。主席线没有轮次上限（2026-12-18 用户令：
   *  何时收口由主席判断）；但兜底线里没有人行使这个判断，必须有界。用户没给
   *  rounds 时按 12 轮。旧场遗留在 config.rounds 里的值只对兜底线生效。 */
  const FALLBACK_ROUND_CAP = 12
  const fallbackCapOf = (s) => Math.max(1, Number(s.config?.rounds) || FALLBACK_ROUND_CAP)

  /** 圆桌规则（2026-12-18 用户令「不要乱编排，或者不用某个子席」）：本轮必须发言的
   *  席位=名册里本轮未缺席者；一圈点完才有小结。 */
  const dueSeatsOf = (s, round) => (s.config.seats || []).filter((id) => !isAbsent(s, id, round))
  const unspokenSeatsOf = (s, round) => dueSeatsOf(s, round).filter((id) => !(s.contributions || []).some((c) => c.round === round && c.seatId === id && c.phase !== 'moderation'))

  /** 豁免共识门（带缺口收口）：只有用户能做——议事面板「带缺口收口」或墙钟预算耗尽。
   *  取消轮次上限后这是 untilConsensus 场未达一致时的唯一出口。 */
  const waiveConsensusFor = (s, reason) => {
    if (!s?.config?.untilConsensus || s.config.untilConsensusWaived) return false
    s.config.untilConsensusWaived = true
    s.config.untilConsensusWaivedBy = String(reason || '用户豁免')
    s.warnings = [...(s.warnings || []), '共识门已豁免（' + s.config.untilConsensusWaivedBy + '）：未达全员一致也可收口，本场标记 Partial'].slice(-40)
    store.save(s)
    return true
  }

  /** 席位点名兜错：失败→缺席警示入档（不静默、不伪造），被终止→静默返回。
   *  参会席一轮内失败两次即记本轮缺席，循环不再原地重试同一面墙。 */
  async function seatOnceQuietly(sessionId, o, signal) {
    try {
      await runSeat(store.get(sessionId), { ...o, signal })
      return true
    } catch (e) {
      if (signal && signal.aborted) return false
      const cur = store.get(sessionId)
      if (cur && !['cancelled', 'completed', 'failed'].includes(cur.status)) {
        const isChair = String(o.seat) === 'chairman'
        const actorName = isChair ? CHAIRMAN_DEF.name : seatNameOf(seatDef(String(o.seat)))
        const text = seatFailureText(errorChainText(e))
        if (!isChair) noteSeatFailure(cur, String(o.seat), Number(o.round), text)
        cur.warnings = [...(cur.warnings || []), actorName + ' 第 ' + o.round + ' 轮执行失败缺席：' + text].slice(-40)
        store.save(cur)
      }
      return false
    }
  }

  /** 本场编排驱动：chairman（主席主驱）/ plan（主席点名单）/ host（宿主自驱）。
   *  env GAEA_PANTHEON_CHAIR 可强制（测试/应急）；没配 DSH 运行时的旧 CLI 线恒 host。 */
  function driverOf(s) {
    const forced = String(process.env.GAEA_PANTHEON_CHAIR || '').trim().toLowerCase()
    if (forced === 'host' || forced === 'plan' || forced === 'chairman') return forced
    if (!dshRuntime || process.env.GAEA_PANTHEON_DSH_LOOP === '0') return 'host'
    return String(s?.orchestration?.driver || 'chairman')
  }

  /** 点火（fire-and-forget）：start 建档 / resume 续跑 / 门放行 / 答题 / 插话共用。
   *  主席主驱：建立或恢复主席的 Goal，之后由上游 goal-round-driver 续跑（宿主不逐轮
   *  唤醒、不发消息）；点名单 / 宿主自驱：起宿主循环。 */
  function triggerLoop(sessionId, wake = '') {
    const s0 = store.get(sessionId)
    const driver = driverOf(s0)
    if (s0 && s0.orchestration?.driver !== driver) {
      s0.orchestration = { ...(s0.orchestration || {}), driver, updatedAt: Date.now() }
      store.save(s0)
    }
    if (driver === 'chairman') {
      if (chairArming.has(sessionId)) return undefined // 正在建立或恢复目标：点火幂等
      chairArming.add(sessionId)
      // 调用方多数不等它（fire-and-forget）；同室续议要等目标真建起来再回话
      return armLoop(sessionId, wake)
    }
    startLoop(sessionId)
    return undefined
  }

  /** 主席主驱点火的主体：建立或恢复目标（调不到宿主工具 / 没有 Goal 服务则转宿主循环），
   *  失败如实落 failed。结束后才让出 chairArming。 */
  async function armLoop(sessionId, wake) {
    try {
      if (await armChairGoal(sessionId, wake) === 'fallback') startLoop(sessionId)
    } catch (e) {
      // 目标建不起来不能静默停在场外：如实落 failed
      try {
        const cur = store.get(sessionId)
        if (cur && cur.status === 'running') {
          cur.status = 'failed'
          cur.error = '主席目标未能建立或恢复：' + errorChainText(e)
          cur.warnings = [...(cur.warnings || []), cur.error].slice(-40)
          store.save(cur)
        }
      } catch { /* 档案已删 */ }
    } finally {
      chairArming.delete(sessionId)
    }
  }

  /** 宿主循环点火（点名单 / 宿主自驱线）：一轮一轮推进到停车或终态。 */
  function startLoop(sessionId) {
    if (loopLocks.has(sessionId)) {
      // 旧循环可能刚判定 paused/aborted 正走 finally，此时直接 return 会把
      // 新状态 running 留在原地却没有任何循环执行。排队到旧循环释放锁后重查状态。
      loopRestarts.add(sessionId)
      return
    }
    loopLocks.add(sessionId)
    const abort = new AbortController()
    running.set(sessionId, abort)
    void (async () => {
      try {
        await driveLoop(sessionId, abort.signal)
      } catch (e) {
        // 循环骨架自身异常：如实落 failed（席位级失败已在 seatOnceQuietly 兜掉）
        try {
          clearChairLive(sessionId)
          const cur = store.get(sessionId)
          if (cur && !PARKED_STATUSES.includes(cur.status)) {
            cur.status = 'failed'
            cur.error = '编排循环异常：' + errorChainText(e)
            cur.warnings = [...(cur.warnings || []), cur.error].slice(-40)
            store.save(cur)
          }
        } catch { console.error('[gaea-pantheon] loop failure could not be persisted: ' + sessionId) }
      } finally {
        loopLocks.delete(sessionId)
        if (running.get(sessionId) === abort) running.delete(sessionId)
        if (loopRestarts.delete(sessionId)) {
          try {
            const cur = store.get(sessionId)
            if (cur && cur.status === 'running') triggerLoop(sessionId)
          } catch { /* 档案损坏/已删时不自动重入 */ }
        }
      }
    })()
  }

  /**
   * 宿主自驱的一轮（driveLoop 主路径与主席失联兜底共用）：
   * 点名待发言席 → 主席小结 → 停机判据。返回 again=进入下一轮；其余为终态/停车。
   * plan=true 时，第 2 轮起先向主席要点名单（主席定谁发言、带什么指令）。
   * seatsOnly=true（主席失联兜底）：只执行点名这一段就交还主席——不向主席发消息，
   * 小结与收口仍由主席用自己的工具落；墙钟预算到顶返回 capped（由主席收口）。主席线
   * 没有轮次上限，兜底安全轮数只约束宿主自驱 / 点名单两条线。
   */
  async function hostRound(sessionId, signal, { plan = false, seatsOnly = false } = {}) {
    const s = store.get(sessionId)
    if (!s) return 'stopped'
    if (PARKED_STATUSES.includes(s.status)) return 'parked'
    ensurePublicJournalSeeded(s)
    const round = nextWorkRoundOf(s)
    const cap = fallbackCapOf(s)
    if (round > cap && !seatsOnly) return void (await closeOut(s, signal, { reason: 'rounds' })), 'closed'
    if (budgetExhaustedOf(s)) {
      if (seatsOnly) return 'capped'
      return void (await closeOut(s, signal, { reason: 'budget' })), 'closed'
    }
    const phase = round === 1 ? 'opening' : 'discussion'
    const pending = pendingSeatsOf(s, round)
    let order = rotateOrder(s.config.seats, round - 1).filter((id) => pending.includes(id))
    const guidance = {}
    if (plan && round > 1 && order.length > 1) {
      const planned = await askChairPlan(sessionId, s, round, pending, signal)
      if (signal.aborted) return 'stopped'
      if (planned.closed) return 'closed'
      if (planned.parked) return 'parked'
      if (planned.ok) {
        // 圆桌规则：主席定顺序与定向指令，但一圈必须点满——点名单没覆盖的在席席位
        // 按名册顺序补在最后，不让任何一个子席整轮闲置。
        const plannedOrder = planned.calls.map((c) => c.seatId).filter((id) => pending.includes(id))
        const rest = pending.filter((id) => !plannedOrder.includes(id))
        if (rest.length) {
          const w = store.get(sessionId)
          if (w) {
            w.warnings = [...(w.warnings || []), '第 ' + round + ' 轮主席点名单未覆盖：' + rest.join('、') + '——按圆桌规则（在席席位每轮各发言一次）补在最后点名'].slice(-40)
            store.save(w)
          }
        }
        order = [...plannedOrder, ...rest]
        planned.calls.forEach((c) => { if (c.guidance) guidance[c.seatId] = c.guidance })
      }
    }
    const spoke = (s.contributions || []).some((c) => c.round === round && c.phase !== 'moderation')
    if (!order.length) {
      const absent = absentSeatsOf(s, round)
      if (!spoke) {
        // 一条发言都没有：全员缺席=如实落 failed；名册里本就没席/配置损坏=兜底收口
        const cur = store.get(sessionId)
        if (absent.length >= (s.config.seats || []).length) {
          cur.status = 'failed'
          cur.error = '第 ' + round + ' 轮全部席位执行失败（详见警告）'
          store.save(cur)
          return 'failed'
        }
        if (seatsOnly) return 'again'
        await closeOut(cur, signal, { reason: 'stalled' })
        return 'closed'
      }
    }
    const cur0 = store.get(sessionId)
    cur0.currentRound = round
    store.save(cur0)
    // 独立开场第 1 轮并行、互盲全轮并行（V4 parallelRound 同款判据）；其余串行。
    // 主席上一轮小结里的定向派工由 runDshSeat 自己注入（chairInstructionFor），
    // 这里只补点名单里主席现给的 guidance。
    const parallel = order.length > 1 && blindRound(s.config, round)
    if (parallel) {
      // 盲评/独立轮：在发车前冻结同一份可见上下文；本轮任何先收声结果都
      // 不进入其他席位的提示词。Public Journal 延迟到屏障后按名册顺序发布。
      const contextSession = JSON.parse(JSON.stringify(s))
      await Promise.all(order.map((id) => seatOnceQuietly(sessionId, {
        seat: id, round, phase, deferJournal: true, contextSession,
        ...(guidance[id] ? { guidance: guidance[id] } : {}),
      }, signal)))
      publishDeferredJournal(sessionId, order, round)
      if (signal.aborted) return 'stopped'
    } else {
      for (const id of order) {
        await seatOnceQuietly(sessionId, { seat: id, round, phase, ...(guidance[id] ? { guidance: guidance[id] } : {}) }, signal)
        if (signal.aborted) return 'stopped'
        const mid = store.get(sessionId)
        if (!mid) return 'stopped'
        if (PARKED_STATUSES.includes(mid.status)) return 'parked'
      }
    }
    const after = store.get(sessionId)
    if (!after) return 'stopped'
    if (PARKED_STATUSES.includes(after.status)) return 'parked'
    if (!(after.contributions || []).some((c) => c.round === round && c.phase !== 'moderation')) {
      after.status = 'failed'
      after.error = '第 ' + round + ' 轮全部席位执行失败（详见警告）'
      store.save(after)
      return 'failed'
    }
    // 主席失联兜底只代为点名：小结 / 收口交还主席自己用工具落
    if (seatsOnly) return 'again'
    // 已有本轮小结（上一迭代小结成功、席位后来才收声等）→ 不重复小结，直接判停机
    if ((after.contributions || []).some((c) => c.round === round && c.phase === 'moderation')) return stopVerdictOf(after, round, signal)
    // 主席小结：DSH 主路径永远由独立根主对话执行（不是任何参会子席，Gaea
    // 子席也不代写）；只有 GAEA_PANTHEON_DSH_LOOP=0 的旧 CLI 回退线才沿用
    // config.chairman 指向的席位。
    // 末轮小结不停车（门只停轮之间——末轮放行进收口是多余一道门，V4 同款语义）
    const lastRound = round >= cap
    const independentChair = Boolean(dshRuntime) && process.env.GAEA_PANTHEON_DSH_LOOP !== '0'
    const chair = String(after.config.chairman || '').trim()
    const cliChair = Boolean(chair && seatDef(chair) && (after.config.seats || []).includes(chair))
    if (independentChair) {
      await seatOnceQuietly(sessionId, { seat: 'chairman', round, phase: 'moderation', gate: lastRound ? false : undefined }, signal)
    } else if (cliChair) {
      await seatOnceQuietly(sessionId, { seat: chair, round, phase: 'moderation', gate: lastRound ? false : undefined }, signal)
    }
    if (signal.aborted) return 'stopped'
    const mid2 = store.get(sessionId)
    if (!mid2) return 'stopped'
    if (PARKED_STATUSES.includes(mid2.status) && !lastRound) return 'parked'
    if (!(mid2.contributions || []).some((c) => c.round === round && c.phase === 'moderation')) {
      // 小结没落成：有汇总席就交给 driveLoop 的无进展守卫重试/裁决；
      // 本场根本没有可用的汇总席（CLI 线配置损坏）——兜底收口防死循环
      if (!independentChair && !cliChair) {
        await closeOut(mid2, signal, { reason: 'stalled' })
        return 'closed'
      }
      return PARKED_STATUSES.includes(mid2.status) ? 'parked' : 'again'
    }
    const out = await stopVerdictOf(mid2, round, signal)
    return out === 'again' && PARKED_STATUSES.includes(mid2.status) ? 'parked' : out
  }

  /** 停机判据族：共识达成 / 主席终局信号 completed → 收口（verdict 共识门终裁）。 */
  async function stopVerdictOf(cur, round, signal) {
    const stop = stopSignalOf(cur)
    const mods = (cur.contributions || []).filter((c) => c.phase === 'moderation' && c.round === round)
    const chairCompleted = mods.length > 0 && mods[mods.length - 1].chairDecision?.status === 'completed'
    // 共识门拒收口时 closeOut 回 false：会议继续（主席信号早于共识是常有的情形）。
    if (stop.consensusReached) return (await closeOut(cur, signal, { reason: 'consensus' })) ? 'closed' : 'again'
    if (chairCompleted) return (await closeOut(cur, signal, { reason: 'chair' })) ? 'closed' : 'again'
    return 'again'
  }

  /** 宿主自驱循环：一轮一轮推进；连续两次迭代进度指纹不变=原地空转，如实落 failed。 */
  async function driveLoop(sessionId, signal) {
    const plan = driverOf(store.get(sessionId)) === 'plan'
    let stalls = 0
    for (;;) {
      if (signal.aborted) return
      const before = store.get(sessionId)
      if (!before || PARKED_STATUSES.includes(before.status)) return
      const key = progressKeyOf(before)
      const out = await hostRound(sessionId, signal, { plan })
      if (out !== 'again') return
      if (signal.aborted) return
      const after = store.get(sessionId)
      if (!after) return
      // 无进展守卫（2026-12-18 真机：主席小结连续失败 + 席位永久 unavailable，
      // 循环把两者无限重试直到用户手动终止）。停下并说清卡在哪，可 resume 续跑。
      if (progressKeyOf(after) === key) stalls++
      else stalls = 0
      if (stalls >= 2) {
        const round = roundOf(after)
        after.status = 'failed'
        after.error = '编排循环连续 ' + stalls + ' 次迭代无进展（第 ' + round + ' 轮：待发言席=' + (pendingSeatsOf(after, round).join('、') || '无')
          + '；本轮缺席=' + (absentSeatsOf(after, round).join('、') || '无') + '；主席小结=' + ((after.contributions || []).some((c) => c.round === round && c.phase === 'moderation') ? '已落档' : '缺位') + '）——已停下，可在面板「续跑本场」'
        after.warnings = [...(after.warnings || []), after.error].slice(-40)
        after.live = {}
        store.save(after)
        return
      }
    }
  }

  // ── 主席点名单（信封驱动）：主席根调不到宿主工具（停在 V4 旧路由 / 外部代理上）或宿主没有
  // Goal 服务时的兜底线。这条线里主席没有工具可用，宿主只能投任务书向它要点名单——每轮点谁、
  // 带什么指令仍由主席定，宿主照单执行。 ──

  async function askChairPlan(sessionId, s, round, pending, signal) {
    let rootInfo
    try {
      rootInfo = await ensureDshRoot(s)
    } catch (error) {
      const w = store.get(sessionId)
      if (w) {
        w.warnings = [...(w.warnings || []), '第 ' + round + ' 轮主席点名单未取到（主席根不可用：' + errorChainText(error) + '），按名册轮换'].slice(-40)
        store.save(w)
      }
      return { ok: false }
    }
    installChairSettlementFilter(rootInfo.agent)
    const priorCursor = Math.min(Math.max(0, Number(s.contextCursors?.chairman) || 0), Math.max(0, Number(s.publicSeq) || 0))
    const toPublicSeq = Math.max(0, Number(s.publicSeq) || 0)
    const entries = (s.publicJournal || []).filter((e) => e.publicSeq > priorCursor && e.publicSeq <= toPublicSeq)
    const text = assembleChairPlanPrompt({
      seat: CHAIRMAN_DEF, session: s, round, pending, archiveDir: store.archiveDirOf(s.id),
      journalWindow: entries, fromPublicSeq: priorCursor, toPublicSeq,
    })
    setChairLive(sessionId, round, '主席点名')
    const r = await rootTurnWatch(sessionId, rootInfo.agent, text, { signal })
    clearChairLive(sessionId)
    if (signal.aborted) return { ok: false }
    if (!r.ok) {
      const w = store.get(sessionId)
      if (w) {
        w.warnings = [...(w.warnings || []), '第 ' + round + ' 轮主席点名单未取到（' + (r.error || r.reason?.kind || '无回复') + '），按名册轮换'].slice(-40)
        store.save(w)
      }
      return { ok: false }
    }
    // 主席在点名单里直接给了终局/停车信号
    const decision = parseChairDecision(r.text || '')
    if (decision.decision.status !== 'continue') {
      const cur = store.get(sessionId)
      if (!cur) return { ok: false }
      if (decision.decision.status === 'completed') {
        await closeOut(cur, signal, { reason: 'chair' })
        return { ok: false, closed: true }
      }
      if (decision.decision.status === 'blocked' && !cur.gatePending) {
        cur.gatePending = true
        cur.status = 'paused'
        cur.gateReason = '主席判定阻塞：' + decision.decision.detail
        store.save(cur)
        return { ok: false, parked: true }
      }
      if (decision.decision.status === 'needs-input') {
        cur.pendingQuestion = { questionId: 'q-chair-plan-r' + round, contributionId: '', seatId: '', seatName: CHAIRMAN_DEF.name, question: '主席请求你回答：' + decision.decision.detail, default: '', origin: 'chair', createdAt: Date.now() }
        cur.status = 'waiting_input'
        store.save(cur)
        return { ok: false, parked: true }
      }
    }
    const plan = parseChairPlan(r.text || '', s.config.seats)
    const cur = store.get(sessionId)
    if (!cur) return { ok: false }
    cur.contextCursors = { ...(cur.contextCursors || {}), chairman: toPublicSeq }
    if (plan.malformed) {
      cur.warnings = [...(cur.warnings || []), '第 ' + round + ' 轮主席点名单无法解析（' + (plan.hasEnvelope ? '信封不是 dispatch 点名单' : '回复里没有 <pantheon-chair> 信封') + '），按名册轮换'].slice(-40)
      store.save(cur)
      return { ok: false }
    }
    const calls = plan.calls.filter((c) => pending.includes(c.seatId))
    const dropped = plan.calls.length - calls.length
    if (dropped > 0) {
      cur.warnings = [...(cur.warnings || []), '第 ' + round + ' 轮主席点名单有 ' + dropped + ' 条指向本轮不可点名席位，已丢弃'].slice(-40)
    }
    store.save(cur)
    return { ok: calls.length > 0, calls }
  }

  // ── 主席主驱编排（Goal 驱动）：主席持有目标、上游续跑，宿主只做工具 / 记账 / 安全网 ──

  const chairArming = new Set() // 正在建立或恢复主席目标的场次（点火幂等）
  const chairRootIndex = new Map() // 主席根 Session id → 众神殿场次 id
  const chairGoalIds = new Map() // 主席 Goal id → 众神殿场次 id
  const chairStalls = new Map() // 场次 id → { key, stalls, takeovers }
  const chairIntent = new Set() // 宿主自己发起的目标变更（goal/changed 回声不重复处理）
  const chairStalled = new Set() // 主席回合因长时间无动作被宿主掐掉的场次（暂停原因措辞用）
  const chairWakePending = new Set() // 目标文本里带了一次性事由、待主席读到后抹平的场次
  const chairTraces = new Map() // 场次 id → 主席直播轨迹收集器
  const chairTurns = new Map() // 场次 id → 当前主席回合 { goal, calls, lastActivity, buffer }
  const chairBusy = new Map() // 场次 id → 在途的主席点名数（互盲轮并行点名时收尾计数用）
  const chairGoalExtends = new Map() // 场次 id → 主席目标回合上限已自动扩容次数
  const CHAIR_GOAL_MAX_ROUNDS = Math.max(8, Number(process.env.GAEA_PANTHEON_CHAIR_GOAL_ROUNDS) || 200)
  const CHAIR_GOAL_MAX_EXTENDS = 10 // 目标回合上限自动扩容次数上限（200×11 轮目标回合≈够开 150+ 轮会议）
  const CHAIR_MAX_IDLE_TURNS = 3 // 连续多少个目标回合毫无推进 → 宿主接管一轮
  const CHAIR_MAX_TAKEOVERS = 3
  const CHAIR_PROMPT_STALL_MS = Math.max(60000, Number(process.env.GAEA_PANTHEON_CHAIR_STALL_MS) || 8 * 60 * 1000)
  // 在途的主席点名以席位回合超时为存活上限（点名工具同步等该席收声，可能要几分钟）
  const SEAT_TURN_TIMEOUT_MS = Math.max(30000, Number(process.env.GAEA_PANTHEON_DSH_TURN_TIMEOUT_MS) || 15 * 60 * 1000)

  /** 主席直播：目标回合开始时挂 live.chairman，回合结束清掉；面板借此看到主席在做什么。 */
  const setChairLive = (sessionId, round, label) => {
    const s = store.get(sessionId)
    if (!s) return
    const trace = createTraceCollector(Date.now())
    chairTraces.set(sessionId, trace)
    const phase = label || '主持中'
    trace.emit({ id: 'run', type: 'run', status: 'running', label: phase, detail: '第 ' + round + ' 轮 · 主席主驱编排' })
    s.live = s.live || {}
    s.live.chairman = { startedAt: Date.now(), buffer: '', phase, phaseCode: 'moderation', purpose: 'moderation', round, trace: trace.snapshot(), updatedAt: Date.now() }
    store.save(s)
  }

  const syncChairLive = (sessionId, patch = {}) => {
    const s = store.get(sessionId)
    const trace = chairTraces.get(sessionId)
    if (!s || !trace || !s.live || !s.live.chairman) return
    s.live.chairman = { ...s.live.chairman, trace: trace.snapshot(), updatedAt: Date.now(), ...patch }
    store.saveThrottled(s)
  }

  const clearChairLive = (sessionId) => {
    chairTraces.delete(sessionId)
    const s = store.get(sessionId)
    if (s && s.live && s.live.chairman) {
      delete s.live.chairman
      store.save(s)
    }
  }

  /** 主席回合里的工具动作记进直播轨迹（主对话之外，面板上也能看到主席在做什么）。 */
  const chairTraceEmit = (sessionId, event) => {
    const trace = chairTraces.get(sessionId)
    if (!trace) return
    trace.emit(event)
    const s = store.get(sessionId)
    if (s && s.live && s.live.chairman) {
      s.live.chairman = { ...s.live.chairman, phase: trace.current()?.label || s.live.chairman.phase, trace: trace.snapshot(), updatedAt: Date.now() }
      store.saveThrottled(s)
    }
  }

  /** 主席目标文本——主席主驱下宿主给主席的唯一信息载体，随上游目标回合
   *  （<goal_round> Objective: …）一起呈现，不是聊天消息。含场次定位、主持流程骨架与
   *  本次事由；完整流程与变局处理见技能 pantheon-chair。 */
  function chairObjectiveOf(s, wake = '') {
    const seats = s.config.seats || []
    const parts = [
      '主持众神殿场次 ' + s.id + '「' + String(s.title || '').slice(0, 60) + '」直到收口。完整会议流程见技能 pantheon-chair，主持前先加载它。',
      '会议流程：第 1 轮全员开场陈述（' + seats.join(' → ') + ' 各发言一次）→ 主席轮间小结（pantheon_chair_summary）→ 此后每一轮都是完整一圈圆桌（在席席位各发言一次，用 pantheon_chair_dispatch 逐席点名）→ 主席轮间小结 → 由你判断继续还是收口；收口用 pantheon_chair_verdict 落终局小结。',
      '没有轮次上限，何时结束由你判断。先用 pantheon_session_get 读档案再行动；每个目标回合都要真正推进会议（点名 / 小结 / 收口），不要只回复文字。目标回合提示里的 Round n/m 是系统续跑节拍，不是会议轮次。',
    ]
    const reason = {
      resume: '会议从中断处恢复：先读档案核清当前轮与待发言席，再继续主持（已发言的席位本轮不要重复点名）。',
      answer: '用户已回答停车问题（见下）：把它当作已确认输入，继续主持（已发言的席位本轮不要重复点名）。',
      gate: '用户已放行决策门：开始下一轮完整一圈圆桌。',
      note: '用户在议事中插话（见下）：下一轮点名的席位必须直接回应它，再继续主持。',
      waive: '用户已豁免共识门：现在可以用 pantheon_chair_verdict 带缺口收口（终局里写明未达一致的缺口与各方立场）；当前轮若还缺小结，先补小结再收口。',
      continue: '上几个目标回合你没有推进编排，宿主已代为处理本轮点名。现在交还给你：立即用 pantheon_session_get 读最新档案并用编排工具推进——本轮有待发言席就点名，席位已收声就落小结，满足收口条件就落终局。',
      budget: '墙钟预算已到：不要再点名。本轮若缺小结先用 pantheon_chair_summary 补上，再用 pantheon_chair_verdict 收口。',
    }[wake]
    if (reason) parts.push(reason)
    if (s.parentId) parts.push('本场是续议（承接父场 ' + s.parentId + '，已收口）：父场结论直接承接，不要重新论证；用户是在同一个主对话里接着上一个问题问的——收口后把本场结论在主对话里答给用户。')
    for (const n of (s.notes || []).slice(-2)) {
      parts.push((n.kind === 'answer' ? '用户回答：' : n.kind === 'note' ? '用户插话：' : '') + String(n.text || '').slice(0, 200))
    }
    return parts.join('\n')
  }

  /** 主席根登记进索引：之后它的会话事件与目标变更都由宿主跟进——用户在主对话里直接让主席
   *  点名开场（会议还没建目标）时，回合结束后据此补建主持目标。 */
  const indexChairRoot = (session, agent) => {
    if (!session?.id || !agent?.id) return
    chairRootIndex.set(agent.id, session.id)
    watchChairRoots()
  }

  /** 读主席根上的 Goal：{ s, root, goals, view }；没有根 / 没有 Goal 服务 / 没有目标返回 null。 */
  function chairGoalOf(sessionId) {
    try {
      const s = store.get(sessionId)
      const rootId = s?.dshRoom?.rootSessionId
      const goals = dshService('goals')
      const root = rootId ? dshService('agents')?.get?.(rootId) : null
      if (!root || !goals || typeof goals.get !== 'function') return null
      const view = goals.get(root)
      // 同室续议后一个主席根先后挂过多个目标：根上现在的目标不是这一场的（父场已收口、
      // 根已交给续议场次）就不认领——否则父场的收尾动作会误停续议场次的目标
      if (view && s?.chairGoalId && view.id !== s.chairGoalId) return { s, root, goals, view: null }
      if (view) chairGoalIds.set(view.id, sessionId)
      return { s, root, goals, view }
    } catch {
      return null
    }
  }

  /** 主席主驱点火：在主席根上建立或恢复 Goal，之后由上游 goal-round-driver 续跑。
   *  返回 armed=已交给目标续跑；fallback=主席根调不到宿主工具或宿主没有 Goal 服务
   *  （已降级留痕，由点名单线接管）。 */
  async function armChairGoal(sessionId, wake = '') {
    const s = store.get(sessionId)
    if (!s || s.status !== 'running') return 'armed'
    const rootInfo = await ensureDshRoot(s)
    const root = rootInfo.agent
    await pinChairModel(s, root)
    indexChairRoot(s, root)
    const goals = dshService('goals')
    const hostTools = rootHasHostTools(root)
    if (!hostTools || !goals || typeof goals.create !== 'function') {
      const model = rootModelOf(root)
      const w = store.get(sessionId)
      const why = hostTools
        ? '宿主没有 DSH Goal 服务，主席无法自主续跑'
        : '主席根这个会话停在 V4 时代的旧路由 ' + model.provider + '/' + model.model + ' 上（外部代理，调不到主席编排工具）'
      w.orchestration = { ...(w.orchestration || {}), driver: 'plan', reason: why, updatedAt: Date.now() }
      w.warnings = [...(w.warnings || []), why + '——本场改走「点名单」兜底：每轮仍由主席点名、宿主照单执行。主席的模型是 Gaea 自己的 DeepSeek（模型中心板块绑定 pantheon）：把这个会话的模型切回 DeepSeek 后续跑，或新开一场，主席就会自主主持'].slice(-40)
      store.save(w)
      return 'fallback'
    }
    const stall = chairStalls.get(sessionId)
    if (stall) stall.stalls = 0
    const objective = chairObjectiveOf(store.get(sessionId), wake)
    let view = goals.get(root)
    if (!view || view.phase === 'complete') {
      view = goals.create(root, { objective, maxGoalRounds: CHAIR_GOAL_MAX_ROUNDS })
      chairGoalIds.set(view.id, sessionId)
      console.log('[gaea-pantheon] 主席目标已建立：' + sessionId + ' → goal ' + view.id + ' (session ' + root.id + ')')
    } else {
      chairGoalIds.set(view.id, sessionId)
      if (view.objective !== objective) view = goals.edit(root, { id: view.id, revision: view.revision }, { objective })
      if (view.roundsStarted >= view.maxGoalRounds) {
        view = goals.edit(root, { id: view.id, revision: view.revision }, { maxGoalRounds: view.roundsStarted + CHAIR_GOAL_MAX_ROUNDS })
      }
      if (view.phase !== 'active' || view.activation !== 'armed') {
        view = goals.resume(root, { id: view.id, revision: view.revision })
      }
    }
    // 场次记下自己的目标 id：同室续议后一个根先后挂多个目标，收尾 / 删档只动属于自己的那个
    const rec = store.get(sessionId)
    if (rec && rec.chairGoalId !== view.id) {
      rec.chairGoalId = view.id
      store.save(rec)
    }
    // 事由只给主席读一次：目标回合一开跑就把目标文本抹回常态，免得「继续主持下一轮」之类的
    // 旧事由在之后的每个回合里反复出现。
    if (wake && wake !== 'open') chairWakePending.add(sessionId)
    else chairWakePending.delete(sessionId)
    return 'armed'
  }

  /** 把会议状态同步到主席 Goal：收口/终止=完成、失败=阻塞、停车/中断=暂停。
   *  运行中的恢复由点火（armChairGoal）负责，这里不替人放行。
   *  以主席为 initiator 变更目标：上游对「非主席发起的暂停」会直接掐掉主席正在跑的回合
   *  （goal-round-driver goal/changed 处理器），而收口 / 停车恰恰发生在主席自己的点名
   *  工具返回之后——主席应当拿着结果自然结束回合，而不是被砍断。 */
  function syncChairGoal(sessionId) {
    let info
    try {
      info = chairGoalOf(sessionId)
    } catch {
      return
    }
    const s = info?.s
    const view = info?.view
    if (!s || !view) return
    const agents = dshService('agents')
    const asChair = (fn) => (agents && typeof agents.withInitiator === 'function' ? agents.withInitiator(info.root, fn) : fn())
    try {
      const ref = { id: view.id, revision: view.revision }
      if (['completed', 'cancelled'].includes(s.status)) {
        if (view.phase !== 'complete') asChair(() => info.goals.complete(info.root, ref))
      } else if (s.status === 'failed') {
        if (view.phase === 'active') asChair(() => info.goals.block(info.root, ref, { code: 'meeting-failed', message: String(s.error || '会议执行失败').slice(0, 200) }))
      } else if (['paused', 'waiting_input', 'interrupted'].includes(s.status) && view.phase === 'active') {
        chairIntent.add(sessionId)
        asChair(() => info.goals.pause(info.root, ref))
      }
    } catch (error) {
      chairIntent.delete(sessionId)
      console.warn('[gaea-pantheon] 主席目标同步失败：' + errorChainText(error))
    }
  }

  /** 目标文本里的一次性事由已被主席读到：抹回常态。 */
  function trimChairObjective(sessionId) {
    try {
      const info = chairGoalOf(sessionId)
      if (!info?.view || info.s.status !== 'running') return
      const base = chairObjectiveOf(info.s, '')
      if (info.view.objective !== base) info.goals.edit(info.root, { id: info.view.id, revision: info.view.revision }, { objective: base })
    } catch (error) {
      console.warn('[gaea-pantheon] 主席目标文本抹平失败：' + errorChainText(error))
    }
  }

  /** 终止 / 删档：目标完成即停（上游驱动不再投回合）；主席回合若还在跑就掐掉。
   *  final=true（删档）：无论会议什么状态都直接完结目标。 */
  function stopChair(sessionId, { final = false } = {}) {
    const info = chairGoalOf(sessionId)
    clearChairLive(sessionId)
    chairStalls.delete(sessionId)
    chairWakePending.delete(sessionId)
    if (!info) return
    // 根上现在的目标属于别的场次（本场收口后已同室续议）：不掐根的回合、不摘根的索引
    const current = info.goals && typeof info.goals.get === 'function' ? info.goals.get(info.root) : undefined
    const ownsRoot = !current || !info.s?.chairGoalId || current.id === info.s.chairGoalId
    if (!ownsRoot) return
    try {
      if (final && info.view && info.view.phase !== 'complete') {
        chairIntent.add(sessionId)
        info.goals.complete(info.root, { id: info.view.id, revision: info.view.revision })
      } else {
        syncChairGoal(sessionId)
      }
      if (info.root.status === 'running') info.root.cancel({ kind: 'user' })
    } catch { /* 目标或回合已不在 */ }
    chairRootIndex.delete(info.root.id)
  }

  /** 重新上弦：上游在回合出错 / 超长 / 重建后会解除武装（fail-closed）。会议仍在进行就
   *  让主席接着来；目标已暂停 / 阻塞（用户在主对话直接找主席、主席用工具把会议续上了）
   *  则按续跑点火。 */
  function rearmChairGoal(info) {
    const view = info.view
    if (!view || view.phase === 'complete') return
    if (view.phase === 'active' && view.activation === 'armed') return
    if (view.phase === 'active') {
      try {
        info.goals.resume(info.root, { id: view.id, revision: view.revision })
      } catch (error) {
        console.warn('[gaea-pantheon] 主席目标重新上弦失败：' + errorChainText(error))
      }
      return
    }
    void armChairGoal(info.s.id, 'resume').catch((error) => {
      console.warn('[gaea-pantheon] 主席目标续跑失败：' + errorChainText(error))
    })
  }

  let chairWatchInstalled = false
  function watchChairRoots() {
    if (chairWatchInstalled || !dshRuntime || typeof dshRuntime.on !== 'function') return
    chairWatchInstalled = true
    dshRuntime.on('session/event', (session, event) => {
      try {
        onChairRootEvent(session, event)
      } catch (error) {
        console.error('[gaea-pantheon] 主席根事件处理异常：' + errorChainText(error))
      }
    })
    dshRuntime.on('goal/changed', (payload) => {
      try {
        onChairGoalChanged(payload)
      } catch (error) {
        console.error('[gaea-pantheon] 主席目标变更处理异常：' + errorChainText(error))
      }
    })
    dshRuntime.on('agent/assistant-stream', (payload) => {
      try {
        const sessionId = payload?.agent ? chairRootIndex.get(payload.agent.id) : undefined
        const turn = sessionId ? chairTurns.get(sessionId) : undefined
        if (!turn?.goal) return
        const frame = payload.frame
        if (frame && frame.type === 'chunk' && frame.chunk?.type === 'text-delta') {
          turn.lastActivity = Date.now()
          turn.buffer = (turn.buffer + String(frame.chunk.text || '')).slice(-6000)
          syncChairLive(sessionId, { buffer: turn.buffer })
        }
      } catch { /* 直播流异常不影响回合结算 */ }
    })
    // 失联看门狗：目标回合长时间没有任何动作、也没有在途的主席点名 → 掐掉这一回合；
    // 上游驱动随即暂停目标（goal/changed → 会议转 interrupted，面板可续跑）。
    const watch = setInterval(() => {
      for (const [sessionId, turn] of chairTurns) {
        if (!turn.goal) continue
        const s = store.get(sessionId)
        if (!s || s.status !== 'running') continue
        const inflight = turn.calls.some((c) => !c.done && Date.now() - c.at < SEAT_TURN_TIMEOUT_MS)
        if (inflight || Date.now() - turn.lastActivity < CHAIR_PROMPT_STALL_MS) continue
        const info = chairGoalOf(sessionId)
        if (!info) continue
        chairStalled.add(sessionId)
        console.warn('[gaea-pantheon] 主席回合失联（' + Math.round(CHAIR_PROMPT_STALL_MS / 60000) + ' 分钟无动作），已中止：' + sessionId)
        try {
          info.root.cancel({ kind: 'user' })
        } catch {
          chairStalled.delete(sessionId)
        }
      }
    }, 15000)
    watch.unref?.()
  }

  /** 主席根的会话事件：只认目标回合（source.kind=goal）——直播轨迹给面板看，回合结束后
   *  做一次安全检查。用户直接找主席聊天的回合不算主持，只保证会议的目标仍在上弦。 */
  function onChairRootEvent(session, event) {
    if (!session || !event) return
    const sessionId = chairRootIndex.get(session.id)
    if (!sessionId) return
    const data = event.data || {}
    if (event.type === 'turn/start') {
      chairTurns.set(sessionId, { goal: false, calls: [], lastActivity: Date.now(), buffer: '' })
      return
    }
    const turn = chairTurns.get(sessionId)
    if (event.type === 'user/message' && data.source?.kind === 'goal') {
      const live = turn || { goal: false, calls: [], lastActivity: Date.now(), buffer: '' }
      live.goal = true
      live.lastActivity = Date.now()
      chairTurns.set(sessionId, live)
      setChairLive(sessionId, nextWorkRoundOf(store.get(sessionId) || { config: {} }))
      if (chairWakePending.delete(sessionId)) setImmediate(() => { try { trimChairObjective(sessionId) } catch { /* 已不在 */ } })
      return
    }
    if (event.type === 'turn/end') {
      chairTurns.delete(sessionId)
      if (turn?.goal) clearChairLive(sessionId)
      const reason = data.reason || null
      // 收尾检查自己兜错：宿主装了 installFailLoud，漏出去的 rejection 会让整个 dsh 进程退出。
      setImmediate(() => {
        chairTurnSettled(sessionId, turn, reason).catch((error) => {
          console.warn('[gaea-pantheon] 主席回合收尾检查失败：' + errorChainText(error))
        })
      })
      return
    }
    if (!turn) return
    turn.lastActivity = Date.now()
    if (!turn.goal) return
    if (event.type === 'tool/call') {
      const callId = String(data.callId || '')
      const name = String(data.name || '工具')
      turn.calls.push({ id: callId, at: Date.now(), done: false })
      chairTraceEmit(sessionId, { id: 'tool:' + (callId || randomUUID()), type: 'tool', status: 'running', label: '主席 · ' + name, detail: dshTraceDetail(data.arguments, 300), kind: name })
    } else if (event.type === 'tool/result') {
      const callId = String(data.message?.toolCallId || data.callId || '')
      const call = [...turn.calls].reverse().find((c) => !c.done && (!callId || c.id === callId))
      if (call) call.done = true
      chairTraceEmit(sessionId, { id: 'tool:' + (callId || 'unknown'), type: 'tool', status: data.message?.isError ? 'failed' : 'completed', label: '主席 · 工具返回', detail: dshTraceDetail(dshMessageText(data.message), 300) })
    }
  }

  /** 主席目标回合数到顶（上游 block round-limit）：会议还在进行就抬上限、恢复目标。
   *  这是宿主自己的续跑节拍参数，不是用户定的会议轮次，无需人来放行；扩容次数有界。 */
  function extendChairGoal(sessionId) {
    const s = store.get(sessionId)
    if (!s || s.status !== 'running') return false
    const ext = (chairGoalExtends.get(sessionId) || 0) + 1
    if (ext > CHAIR_GOAL_MAX_EXTENDS) return false
    try {
      const info = chairGoalOf(sessionId)
      if (!info?.view) return false
      const cap = info.view.maxGoalRounds + CHAIR_GOAL_MAX_ROUNDS
      const view = info.goals.edit(info.root, { id: info.view.id, revision: info.view.revision }, { maxGoalRounds: cap })
      info.goals.resume(info.root, { id: view.id, revision: view.revision })
      chairGoalExtends.set(sessionId, ext)
      s.warnings = [...(s.warnings || []), '主席目标回合数达到 ' + info.view.maxGoalRounds + '，已自动扩容到 ' + cap + '（目标回合是系统续跑节拍，不是会议轮次）'].slice(-40)
      store.save(s)
      return true
    } catch (error) {
      console.warn('[gaea-pantheon] 主席目标扩容失败：' + errorChainText(error))
      return false
    }
  }

  /** 主席目标被变更（不是宿主自己发起的）：暂停 / 阻塞 = 用户在主对话按停止、用原生
   *  /goal pause，或上游把目标挡下——会议跟着转 interrupted，面板可续跑；恢复（/goal resume
   *  或主对话里的续跑）= 会议回到 running。 */
  function onChairGoalChanged(payload) {
    const change = payload?.change
    if (!change) return
    // 同室续议后一个主席根先后挂过多个目标：先按目标 id 认场次（父场旧目标的迟到事件
    // 不会落到续议场次头上），认不到再按根索引
    const sessionId = (change.ref?.id && chairGoalIds.get(change.ref.id))
      || (payload?.agent && chairRootIndex.get(payload.agent.id))
      || chairGoalIds.get(change.ref?.id)
    if (!sessionId) return
    if (change.operation === 'resume') {
      const s = store.get(sessionId)
      if (s && s.status === 'interrupted') {
        s.status = 'running'
        s.error = ''
        store.save(s)
      }
      return
    }
    if (!['pause', 'block', 'clear', 'complete'].includes(change.operation)) return
    // 目标回合数是宿主自己的续跑节拍上限，不是会议轮次：会议没结束就自动扩容续跑
    if (change.operation === 'block' && change.goal?.blockedReason?.code === 'round-limit' && extendChairGoal(sessionId)) return
    if (chairIntent.delete(sessionId)) return
    const s = store.get(sessionId)
    if (!s || s.status !== 'running') return
    const stalled = chairStalled.delete(sessionId)
    const why = stalled
      ? '主席回合长时间没有任何动作，宿主已中止该回合并暂停目标：已保留此前发言，可在面板「续跑本场」'
      : change.operation === 'pause'
        ? '主席目标已暂停（主对话按停止或 /goal pause）：已保留此前发言，可在面板「续跑本场」'
        : change.operation === 'block'
          ? '主席目标被阻塞（' + String(change.goal?.blockedReason?.code || 'blocked') + '：' + String(change.goal?.blockedReason?.message || '').slice(0, 160) + '）：可在面板「续跑本场」'
          : change.operation === 'clear'
            ? '主席目标被清除（/goal clear），会议失去编排者：可在面板「续跑本场」重建目标'
            : '主席目标被标记完成，会议随之停止：已保留此前发言'
    s.status = 'interrupted'
    s.error = why
    s.warnings = [...(s.warnings || []), why].slice(-40)
    if (s.live) delete s.live.chairman
    store.save(s)
  }

  /** 主席回合结束后的安全检查：停车 / 收口同步目标；连续几个目标回合毫无推进 → 宿主接管。 */
  async function chairTurnSettled(sessionId, turn, reason) {
    const s = store.get(sessionId)
    if (!s) return
    syncChairGoal(sessionId)
    const cur = store.get(sessionId)
    if (!cur || cur.status !== 'running' || driverOf(cur) !== 'chairman') return
    if (chairArming.has(sessionId) || running.has(sessionId)) return // 点名单线 / 接管循环正在用主席根
    const info = chairGoalOf(sessionId)
    if (info?.view && info.view.phase === 'complete') return
    if (!info?.view) {
      // 会议在进行却没有主持目标（用户在主对话里直接让主席点名开了场）：现在补建目标，
      // 之后由上游续跑。
      void armChairGoal(sessionId, 'continue').catch((error) => {
        console.warn('[gaea-pantheon] 主席目标补建失败：' + errorChainText(error))
      })
      return
    }
    if (!turn?.goal) return rearmChairGoal(info)
    // 目标回合被停止：上游驱动会自己暂停目标（goal/changed 里转 interrupted）
    if (reason?.kind === 'aborted') return
    const st = chairStalls.get(sessionId) || { key: '', stalls: 0, takeovers: 0 }
    const key = progressKeyOf(cur)
    if (key !== st.key) {
      st.key = key
      st.stalls = 0
    } else {
      st.stalls += 1
    }
    chairStalls.set(sessionId, st)
    if (st.stalls >= CHAIR_MAX_IDLE_TURNS) {
      await chairTakeover(sessionId, st, '主席连续 ' + st.stalls + ' 个目标回合没有推进编排')
      return
    }
    rearmChairGoal(info)
  }

  /** 主席失联兜底：先暂停目标，宿主代为执行本轮点名（只点名，不给主席发任何消息），
   *  再把目标交还主席——小结与收口仍由主席自己用工具落。反复失联则降级为宿主自驱。 */
  async function chairTakeover(sessionId, st, why) {
    st.takeovers += 1
    st.stalls = 0
    const cur = store.get(sessionId)
    if (!cur || PARKED_STATUSES.includes(cur.status)) return
    const info = chairGoalOf(sessionId)
    if (info?.view && info.view.phase === 'active') {
      chairIntent.add(sessionId)
      try {
        info.goals.pause(info.root, { id: info.view.id, revision: info.view.revision })
      } catch {
        chairIntent.delete(sessionId)
      }
    }
    if (st.takeovers >= CHAIR_MAX_TAKEOVERS) {
      cur.orchestration = { ...(cur.orchestration || {}), driver: 'host', reason: why, updatedAt: Date.now() }
      cur.warnings = [...(cur.warnings || []), why + '——本场降级为宿主自驱编排（主席只做轮间小结）'].slice(-40)
      store.save(cur)
      startLoop(sessionId)
      return
    }
    cur.warnings = [...(cur.warnings || []), why + '——宿主代为执行本轮点名，下一轮交还主席'].slice(-40)
    store.save(cur)
    const abort = new AbortController()
    running.set(sessionId, abort)
    let out = 'stopped'
    try {
      out = await hostRound(sessionId, abort.signal, { seatsOnly: true })
    } finally {
      if (running.get(sessionId) === abort) running.delete(sessionId)
    }
    const after = store.get(sessionId)
    if (out !== 'again' && out !== 'capped') return
    if (!after || after.status !== 'running') return
    await armChairGoal(sessionId, out === 'capped' ? 'budget' : 'continue')
  }

  /**
   * 向主席根投一条任务并等它这一回合结束（点名单线向主席要点名单时用；主席主驱线
   * 不走这里——那条线宿主不给主席发任何消息）。绑定到承载这条消息的那一回合：此前的
   * 空转回合（被滤网摘掉结算通知后的 no-op）与此后的回合都不算。回合里主席的每次
   * 工具调用/返回都刷新活跃时钟；长时间毫无动作且没有在途的主席工具 → 判失联。
   */
  function rootTurnWatch(sessionId, root, text, o = {}) {
    const signal = o.signal
    const rootId = root.id
    const messageId = randomUUID()
    return new Promise((resolve) => {
      let bound = false
      let settled = false
      let lastText = ''
      let liveBuffer = ''
      let lastActivity = Date.now()
      let timer = null
      const toolCalls = []
      const disposers = []
      const finish = (value) => {
        if (settled) return
        settled = true
        if (timer) clearInterval(timer)
        if (signal) signal.removeEventListener('abort', onAbort)
        for (const dispose of disposers) {
          try { dispose?.() } catch { /* 已卸载 */ }
        }
        resolve(value)
      }
      const onAbort = () => {
        try { root.cancel({ kind: 'user' }) } catch { /* 已停 */ }
        finish({ ok: false, aborted: true, reason: { kind: 'aborted' }, text: lastText, toolCalls })
      }
      // 监听器里的异常会被事件总线吞掉（2026-12-18 冒烟抓到的绑定函数作用域错误
      // 就是这样藏住的）：在这里兜住并直接结算，绝不让等待挂到失联超时才暴露。
      const onEvent = (target, event) => {
        try {
          if (!target || target.id !== rootId || !event) return
          const data = event.data || {}
          if (event.type === 'user/message' && dshUserMessageIdOf(data) === messageId) bound = true
          if (!bound) return
          lastActivity = Date.now()
          if (event.type === 'turn/end') {
            finish({ ok: true, turn: data.turn, reason: data.reason || { kind: 'completed' }, text: lastText, toolCalls })
            return
          }
          if (event.type === 'assistant/message') {
            const t = dshEventText(data)
            if (t.trim()) lastText = t.trim()
            return
          }
          if (event.type === 'tool/call') {
            const name = String(data.name || '工具')
            const callId = String(data.callId || '')
            toolCalls.push({ name, callId, at: Date.now(), done: false })
            chairTraceEmit(sessionId, { id: 'tool:' + (callId || randomUUID()), type: 'tool', status: 'running', label: '主席 · ' + name, detail: dshTraceDetail(data.arguments, 300), kind: name })
            return
          }
          if (event.type === 'tool/result') {
            const callId = String(data.message?.toolCallId || data.callId || '')
            const call = [...toolCalls].reverse().find((c) => c.callId === callId)
            if (call) call.done = true
            const name = call?.name || '工具'
            chairTraceEmit(sessionId, { id: 'tool:' + (callId || 'unknown'), type: 'tool', status: data.message?.isError ? 'failed' : 'completed', label: '主席 · ' + name, detail: dshTraceDetail(dshMessageText(data.message), 300), kind: name })
          }
        } catch (error) {
          finish({ ok: false, error: '主席回合监听异常：' + errorChainText(error), text: lastText, toolCalls })
        }
      }
      const onStream = (payload) => {
        try {
          if (!payload || payload.agent?.id !== rootId) return
          lastActivity = Date.now()
          const frame = payload.frame
          if (frame && frame.type === 'chunk' && frame.chunk?.type === 'text-delta') {
            liveBuffer += String(frame.chunk.text || '')
            syncChairLive(sessionId, { buffer: liveBuffer.slice(-6000) })
          }
        } catch { /* 直播流异常不影响回合结算 */ }
      }
      if (typeof dshRuntime.on === 'function') {
        const offEvent = dshRuntime.on('session/event', onEvent)
        const offStream = dshRuntime.on('agent/assistant-stream', onStream)
        if (typeof offEvent === 'function') disposers.push(offEvent)
        if (typeof offStream === 'function') disposers.push(offStream)
      }
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true })
        if (signal.aborted) return onAbort()
      }
      timer = setInterval(() => {
        if (settled) return
        const inflight = toolCalls.some((c) => !c.done && Date.now() - c.at < SEAT_TURN_TIMEOUT_MS)
        if (inflight || Date.now() - lastActivity < CHAIR_PROMPT_STALL_MS) return
        // 主席失联：取消这一回合，由调用方决定重试还是放弃
        finish({ ok: false, stalled: true, reason: { kind: 'aborted' }, text: lastText, toolCalls })
        try { root.cancel({ kind: 'user' }) } catch { /* 已停 */ }
      }, 15000)
      // 主席根可能正与用户对话：等它空闲再投，不打断用户
      Promise.resolve(typeof root.whenIdle === 'function' ? root.whenIdle() : null).then(() => {
        if (settled) return
        try {
          root.followup({ id: messageId, role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } })
        } catch (error) {
          finish({ ok: false, error: errorChainText(error), toolCalls })
        }
      }, (error) => finish({ ok: false, error: errorChainText(error), toolCalls }))
    })
  }

  /** 主席点名（pantheon_chair_dispatch 的宿主实现）：同步等该席收声，把陈词与
   *  协议信号返回给主席。圆桌规则在工具边界强制（技能与提示词同文）：一轮一席一次、
   *  小结之后才进下一轮、圆桌接力的开场按发言顺序、停车/结束后不点名。没有轮次
   *  上限——何时收口由主席判断；用户设了墙钟预算时，预算耗尽不再点名。 */
  async function chairDispatch(session, o) {
    const seatId = normalizeSeatRef(o.seat, session.config.seats)
    const roster = session.config.seats || []
    if (!seatId) return { ok: false, error: '席位不在本场名册：' + String(o.seat || '（空）') + '。可用席位（小写 ID）：' + roster.join('、') }
    const cur = store.get(session.id) || session
    const due = nextWorkRoundOf(cur)
    const round = Number(o.round) > 0 ? Math.max(1, Math.round(Number(o.round))) : due
    const spokeIn = (s, r, id) => (s.contributions || []).some((c) => c.round === r && c.seatId === id && c.phase !== 'moderation')
    if (['completed', 'cancelled'].includes(cur.status)) return { ok: false, error: '本场已结束（' + cur.status + '），不能再点名' + closedHintOf(cur) }
    if (cur.status === 'paused') return { ok: false, error: '本场停在决策门：等用户在议事面板放行（放行后你的主持目标会恢复）。现在向用户说明现状并结束本次回复，不要继续点名', gateReason: cur.gateReason || '' }
    if (cur.status === 'waiting_input') return { ok: false, error: '会议在等用户回答问题，暂不能点名：请先向用户转述问题并结束本次回复', question: cur.pendingQuestion?.question || '' }
    // 圆桌规则：小结之后才进下一轮
    if (round !== due) {
      return {
        ok: false, round: due,
        error: round < due
          ? '第 ' + round + ' 轮已经结束，不能再补点名：当前待办轮是第 ' + due + ' 轮'
          : '第 ' + due + ' 轮还没有落小结，不能直接进第 ' + round + ' 轮：本轮在席席位都收声后先用 pantheon_chair_summary 落小结',
      }
    }
    if (budgetExhaustedOf(cur)) {
      waiveConsensusFor(cur, '墙钟预算耗尽')
      return {
        ok: false, budgetExhausted: true, stop: stopSignalOf(cur),
        error: '墙钟预算（' + (Number(cur.config.budgetMinutes) || 0) + ' 分钟，已用 ≥90%）已到：不能再点名。'
          + (roundDoneOf(cur, round) ? '现在用 pantheon_chair_verdict 落终局小结' : '本轮若缺小结先用 pantheon_chair_summary 补上，再用 pantheon_chair_verdict 收口'),
      }
    }
    // 用户在主对话里直接找主席（会议此前被停止 / 中断，或还没正式开场）：主席一点名，
    // 会议就回到进行中，主持目标在回合结束后恢复或补建（chairTurnSettled）。
    if (cur.status === 'interrupted' || cur.status === 'briefing') {
      cur.status = 'running'
      cur.error = ''
    }
    if (spokeIn(cur, round, seatId)) {
      const others = unspokenSeatsOf(cur, round)
      return { ok: false, error: seatNameOf(seatDef(seatId)) + ' 第 ' + round + ' 轮已发言（贡献 ' + (cur.contributions || []).find((c) => c.round === round && c.seatId === seatId && c.phase !== 'moderation').id + '），一轮一席一次：' + (others.length ? '请点名其他待发言席（' + others.join('、') + '）' : '本轮在席席位已全部收声，请用 pantheon_chair_summary 落本轮小结'), pending: others }
    }
    if (isAbsent(cur, seatId, round) && o.fresh !== true) {
      return {
        ok: false, pending: unspokenSeatsOf(cur, round),
        error: seatNameOf(seatDef(seatId)) + ' 本轮已执行失败缺席（' + cur.seatAbsent[absentKey(seatId, round)] + '），本轮不再点名它。请继续点名其余待发言席；确实要以全新会话再试一次时带 fresh=true',
      }
    }
    // 圆桌接力的开场按用户设定的发言顺序点名（互盲轮各席隔离作答，顺序不限）
    if (round === 1 && String(cur.config.path || '') === 'round_robin') {
      const next = dueSeatsOf(cur, round).find((id) => !spokeIn(cur, round, id))
      if (next && next !== seatId) {
        return { ok: false, next, order: dueSeatsOf(cur, round), error: '开场轮按发言顺序点名（本场设置：' + roster.join(' → ') + '）：下一位是 ' + next + '。先点 ' + next + '，' + seatId + ' 排在它之后' }
      }
    }
    const phase = o.phase === 'opening' || o.phase === 'discussion' ? o.phase : (round === 1 ? 'opening' : 'discussion')
    // 同一席同一轮不容两次在途点名（同一条回复里重复点名同一席时，第二次直接拒绝）
    const inflightKey = session.id + '\u0000' + absentKey(seatId, round)
    if (seatInflight.has(inflightKey)) return { ok: false, error: seatNameOf(seatDef(seatId)) + ' 第 ' + round + ' 轮的点名已在途，不要重复点名' }
    if (o.fresh === true) {
      // 技能 pantheon-chair 写的是「确需本轮再试可带 fresh=true，最多一次」——宿主此前
      // 不设限，模型可以对同一席连着重开全新子席。这里在工具边界立同一道栏杆。
      const retries = cur.seatFreshRetries || {}
      const used = Number(retries[absentKey(seatId, round)] || 0)
      if (used >= 1) {
        return { ok: false, pending: unspokenSeatsOf(cur, round), error: seatNameOf(seatDef(seatId)) + ' 本轮已用全新会话重试过一次（每席每轮最多一次），不再重试；请如实记缺席，继续点名其余待发言席' }
      }
      cur.seatFreshRetries = { ...retries, [absentKey(seatId, round)]: used + 1 }
      clearAbsent(cur, seatId, round)
    }
    // 面板的「当前轮」与插话的 deliveredRound 读它：主席主驱下由点名推进（宿主自驱线由 hostRound 推进）
    cur.currentRound = round
    store.save(cur)
    const blind = blindRound(cur.config, round)
    chairTraceEmit(session.id, { id: 'dispatch-' + seatId + '-r' + round, type: 'step', status: 'running', label: '点名 ' + seatNameOf(seatDef(seatId)), detail: '第 ' + round + ' 轮 · ' + (phase === 'opening' ? '开场陈述' : '讨论') })
    // 主席点名期间登记一个中止句柄：面板「终止」能掐断这一席；全部在途点名收声后即摘
    // （互盲轮可并行点名，按在途计数收尾）。
    let transient = null
    let signal = running.get(session.id)?.signal
    if (!signal) {
      transient = new AbortController()
      running.set(session.id, transient)
      signal = transient.signal
    }
    chairBusy.set(session.id, (chairBusy.get(session.id) || 0) + 1)
    seatInflight.add(inflightKey)
    try {
      const { contribution, stop } = await runSeat(store.get(session.id), {
        seat: seatId, round, phase,
        ...(o.guidance ? { guidance: String(o.guidance).slice(0, 600) } : {}),
        ...(o.fresh === true ? { fresh: true } : {}),
        signal,
      })
      const latest = store.get(session.id)
      if (latest && latest.contextCursors) latest.contextCursors = { ...latest.contextCursors, chairman: Math.max(0, Number(latest.publicSeq) || 0) }
      const parked = ['paused', 'waiting_input', 'interrupted', 'cancelled', 'completed', 'failed'].includes(latest?.status || '')
      const left = parked ? [] : unspokenSeatsOf(latest, round)
      const hint = parked
        ? '会议已停车/结束：不要再点名，向用户说明现状后结束本次回复（你的主持目标会随之暂停，用户处理后恢复）'
        : left.length
          ? '本轮待发言席：' + left.join('、') + '。' + (blind ? '本轮互盲（各席隔离作答），可在同一条回复里一起点名、并行收声；' : '') + '全部收声后用 pantheon_chair_summary 落本轮小结'
          : '本轮在席席位已全部收声：用 pantheon_chair_summary 落本轮小结，之后由你判断——继续就点名第 ' + (round + 1) + ' 轮，满足收口判据就用 pantheon_chair_verdict 收口' + (stop.consensusReached ? '（全员共识已达成，可以收口）' : '')
      chairTraceEmit(session.id, { id: 'dispatch-' + seatId + '-r' + round, type: 'step', status: 'completed', label: '已收声 ' + seatNameOf(seatDef(seatId)), detail: contribution.id })
      return {
        ok: true, seat: seatId, seatName: seatNameOf(seatDef(seatId)), round, phase, contributionId: contribution.id,
        content: [...String(contribution.content || '')].slice(0, 6000).join(''),
        consensus: contribution.protocol?.consensus || '', residual: contribution.protocol?.residual || '', discussionAct: contribution.protocol?.discussionAct || '',
        needsInput: Boolean(latest && latest.pendingQuestion && latest.status === 'waiting_input'),
        question: latest?.pendingQuestion?.question || '',
        status: latest?.status || 'running', stop, parked, pending: left, blind, hint, userNotes: chairNotesOf(latest),
      }
    } catch (error) {
      const text = seatFailureText(errorChainText(error))
      const latest = store.get(session.id)
      if (signal.aborted || (latest && ['cancelled', 'completed', 'failed', 'interrupted'].includes(latest.status))) {
        chairTraceEmit(session.id, { id: 'dispatch-' + seatId + '-r' + round, type: 'step', status: 'failed', label: '点名中止 ' + seatNameOf(seatDef(seatId)), detail: text })
        return { ok: false, error: '本场已被终止/收口，本次点名作废：' + text, seat: seatId, round, status: latest?.status || 'cancelled', parked: true }
      }
      if (latest) {
        markAbsent(latest, seatId, round, text)
        latest.warnings = [...(latest.warnings || []), seatNameOf(seatDef(seatId)) + ' 第 ' + round + ' 轮执行失败缺席：' + text].slice(-40)
        store.save(latest)
      }
      chairTraceEmit(session.id, { id: 'dispatch-' + seatId + '-r' + round, type: 'step', status: 'failed', label: '点名失败 ' + seatNameOf(seatDef(seatId)), detail: text })
      return {
        ok: false, error: text, seat: seatId, round, status: latest?.status || 'running', stop: latest ? stopSignalOf(latest) : undefined,
        pending: latest ? unspokenSeatsOf(latest, round) : [], hint: '该席本轮已记缺席，不再点名它（终局里按「缺席未发言」处理）。继续点名其余待发言席；在席席位都收声后落轮间小结',
      }
    } finally {
      seatInflight.delete(inflightKey)
      const leftInflight = (chairBusy.get(session.id) || 1) - 1
      if (leftInflight > 0) chairBusy.set(session.id, leftInflight)
      else {
        chairBusy.delete(session.id)
        if (transient && running.get(session.id) === transient) running.delete(session.id)
      }
    }
  }

  /** 主席工具返回值里的用户输入：最近两条插话 / 回答 / 放行。主席主驱下用户中途的输入
   *  一靠目标文本、二靠这里送达主席——宿主不另给主席发消息。 */
  const chairNotesOf = (s) => (s?.notes || []).slice(-2).map((n) => ({
    kind: n.kind, text: String(n.text || '').slice(0, 600), round: n.deliveredRound || 0, createdAt: n.createdAt,
  }))

  /** 主席落轮间小结（pantheon_chair_summary 的宿主实现）：落档后给主席下一步提示。 */
  function chairSummary(session, o) {
    const cur = store.get(session.id) || session
    const due = nextWorkRoundOf(cur)
    const round = Number(o.round) > 0 ? Math.max(1, Math.round(Number(o.round))) : due
    if (['completed', 'cancelled', 'failed'].includes(cur.status)) {
      return { ok: false, error: '本场不在进行中（' + cur.status + '），不能落小结；续跑请在面板点「续跑本场」' }
    }
    // 用户在主对话里直接找主席（会议此前被停止，或还没正式开场）：主席一落小结，会议就回到进行中
    if (cur.status === 'interrupted' || cur.status === 'briefing') {
      cur.status = 'running'
      cur.error = ''
    }
    // 圆桌规则：小结之后才进下一轮
    if (round > due) {
      return { ok: false, round: due, error: '第 ' + due + ' 轮还没有落小结，不能先小结第 ' + round + ' 轮' }
    }
    const existing = (cur.contributions || []).find((c) => c.round === round && c.phase === 'moderation')
    if (existing) {
      return {
        ok: false, nextRound: round + 1,
        error: '第 ' + round + ' 轮小结已落档（贡献 ' + existing.id + '），不要重复落档。' + (round < due ? '当前待办轮是第 ' + due + ' 轮，请用 pantheon_chair_dispatch 点名' : '继续主持：用 pantheon_chair_dispatch 点名第 ' + (round + 1) + ' 轮，或满足收口判据时用 pantheon_chair_verdict 收口'),
      }
    }
    const spoke = (cur.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation')
    if (!spoke.length) {
      return { ok: false, error: '第 ' + round + ' 轮还没有任何席位发言，不能落小结：请先用 pantheon_chair_dispatch 点名' }
    }
    // 圆桌规则：一圈点完才小结——不让任何一个在席席位整轮闲置
    const missing = unspokenSeatsOf(cur, round)
    if (missing.length) {
      return {
        ok: false, pending: missing,
        error: '第 ' + round + ' 轮的圆桌还没走完：' + missing.map((id) => seatNameOf(seatDef(id))).join('、') + ' 还没发言。每轮在席席位各发言一次，全部收声后再小结（执行失败缺席的席位除外）；请先用 pantheon_chair_dispatch 点名这些席位',
      }
    }
    const contribution = recordContribution(cur, {
      seatId: 'chairman', seatName: CHAIRMAN_DEF.name, chairmanSeat: 'chairman',
      round, phase: 'moderation', purpose: 'moderation', content: String(o.content || ''), usage: o.usage, gate: o.gate,
    })
    cur.contextCursors = { ...(cur.contextCursors || {}), chairman: Math.max(0, Number(cur.publicSeq) || 0) }
    store.save(cur)
    const stop = stopSignalOf(cur)
    let hint
    if (cur.status === 'waiting_input') hint = '会议停车等待用户回答：你的主持目标会随之暂停。请向用户转述问题并结束本次回复，不要继续点名。'
    else if (cur.status === 'paused') hint = '会议停在决策门：你的主持目标会随之暂停。请向用户说明需要放行什么，然后结束本次回复。'
    else if (contribution.chairDecision?.status === 'completed') hint = '你在小结里给出了收口动议：现在用 pantheon_chair_verdict 落终局小结（不要再点名）。'
    else hint = '继续主持，下一步由你判断：用 pantheon_chair_dispatch 点名第 ' + (round + 1) + ' 轮（在席席位各一次），或满足收口判据时用 pantheon_chair_verdict 收口。停机信号：' + stop.hint
    return {
      ok: true, round, contributionId: contribution.id, status: cur.status,
      consensusReached: stop.consensusReached, nextRound: round + 1, stop,
      openIssues: (cur.issues || []).filter((i) => i.status === 'open').length, hint, userNotes: chairNotesOf(cur),
    }
  }

  /** 互盲轮（独立开场第 1 轮 / 互盲驳论各轮）的点名可并行：各席隔离作答，谁先收声
   *  不改变其他席位的提示词（runDshSeat 按轮现算互盲视图）。上游只对声明并发的工具
   *  同批并行执行；圆桌接力必须串行（后位见前位），保持独占。 */
  function dispatchConcurrencySafe(sessionId) {
    try {
      const s = store.get(sessionId)
      if (!s) return false
      // 只看本轮是否互盲：停车 / 结束的拒绝在执行时判（上游在执行前分类，状态可能随后才变）
      return blindRound(s.config, nextWorkRoundOf(s))
    } catch {
      return false
    }
  }

  // ── 收口：终局汇总（V4 PhaseSynthesis 对应物）──

  /** 从汇总输出里抠终局 JSON（导语在前；从首个 { 起逐个 } 延展试解析）。 */
  function parseVerdictObject(raw) {
    const text = String(raw || '')
    const start = text.indexOf('{')
    if (start < 0) return null
    for (let end = text.indexOf('}', start); end !== -1; end = text.indexOf('}', end + 1)) {
      try {
        const v = JSON.parse(text.slice(start, end + 1))
        if (v && typeof v === 'object' && String(v.summary || '').trim()) return v
      } catch { /* 继续延展 */ }
    }
    return null
  }

  /** 自动汇总失败的兜底草稿（V4 fallbackVerdict 对应物）：如实标注人工整理，
   * 不虚构结论；open 台账原样进 disagreements。 */
  function fallbackVerdictDraft(s) {
    const mods = (s.contributions || []).filter((c) => c.phase === 'moderation')
    const lastMod = mods.length ? mods[mods.length - 1] : null
    const openIssues = (s.issues || []).filter((i) => i.status === 'open')
    const criteria = String((s.brief && s.brief.successCriteria) || '').split(/\n+/).map((x) => x.trim()).filter(Boolean)
    return {
      summary: '自动终局汇总未能生成（汇总席失败或输出无法解析），已保留全部原始发言与台账供人工整理。' + (lastMod ? '末轮主席小结首行：' + String(lastMod.content || '').split('\n')[0].slice(0, 200) : ''),
      recommendation: '',
      conditions: [],
      disagreements: openIssues.map((i) => String(i.summary || '').slice(0, 200)),
      risks: ['自动终局汇总失败——收口由宿主判据触发，结论需人工整理后签注'],
      evidenceNotes: [],
      coverage: criteria.map((c) => ({ criterion: c.slice(0, 200), status: 'unaddressed', note: '自动汇总失败，人工整理时补记' })),
      issueReviews: [],
      proposedActions: [],
    }
  }

  const CLOSE_REASON_LABEL = {
    rounds: '兜底线安全轮数已到',
    budget: '墙钟预算耗尽（已用 ≥90%）',
    consensus: '全员共识达成且无阻塞剩余分歧',
    chair: '主席判定可收口',
    stalled: '本轮无可点名席位（主席小结缺位兜底）',
  }
  // 共识门拒了也还能继续议的收口原因（其余原因推不动 → interrupted 停车，见 closeOut）。
  const CONTINUABLE_CLOSE_REASONS = ['consensus', 'chair']

  async function closeOut(s, signal, { reason = '' } = {}) {
    const label = CLOSE_REASON_LABEL[reason] || String(reason || '收口')
    // 预算强收的 untilConsensus 场：豁免共识门强制收口（如实警示；completeVerdict 会标 Partial）
    if (reason === 'budget') waiveConsensusFor(store.get(s.id), '墙钟预算耗尽')
    const cur = store.get(s.id)
    if (!cur || ['cancelled', 'completed'].includes(cur.status)) return
    // 收口原因必须入档（不静默）：用户在档案里能看到这场为什么停
    cur.warnings = [...(cur.warnings || []), '收口（' + label + '）：进入终局汇总'].slice(-40)
    store.save(cur)
    const roster = cur.config.seats || []
    const chairId = String(cur.config.chairman || '').trim() || roster[0] || ''
    const chairDef = seatDef(chairId)
    const independentChair = Boolean(dshRuntime) && process.env.GAEA_PANTHEON_DSH_LOOP !== '0'
    let verdict = null
    let parsed = null
    if (chairDef || independentChair) {
      try {
        const stop = stopSignalOf(cur)
        const r = await runSeat(store.get(cur.id), {
          seat: independentChair ? 'chairman' : chairId, round: Math.max(1, roundOf(cur)), phase: 'moderation', verdict: true, signal,
          stopHint: '收口原因：' + label + '。' + (stop.hint || ''),
        })
        parsed = parseVerdictObject((r.contribution && r.contribution.content) || '')
        if (parsed) {
          // issueReviews 只留真实台账 ID（V4 validateIssueReviews 对应物——虚构 ID 丢弃留痕）
          const ids = new Set((cur.issues || []).map((i) => i.id))
          const allReviews = Array.isArray(parsed.issueReviews) ? parsed.issueReviews : []
          const reviews = allReviews.filter((rv) => rv && ids.has(String(rv.issueId || '')))
          const dropped = allReviews.length - reviews.length
          if (dropped > 0) {
            const w = store.get(s.id)
            if (w) {
              w.warnings = [...(w.warnings || []), '终局汇总的 issueReviews 有 ' + dropped + ' 条指向不存在的台账 ID，已丢弃'].slice(-40)
              store.save(w)
            }
          }
          verdict = { ...parsed, issueReviews: reviews }
        }
      } catch (e) {
        if (signal && signal.aborted) return
        const w = store.get(s.id)
        if (w && !['cancelled', 'completed'].includes(w.status)) {
          w.warnings = [...(w.warnings || []), '终局汇总席执行失败：' + String((e && e.message) || e)].slice(-40)
          store.save(w)
        }
      }
    }
    const finalSession = store.get(s.id)
    if (!finalSession || ['cancelled', 'completed', 'failed'].includes(finalSession.status)) return
    if (!verdict) {
      verdict = fallbackVerdictDraft(finalSession)
      finalSession.warnings = [...(finalSession.warnings || []), '未能形成自动终局汇总，已按人工整理草稿收口（保留原始发言与台账）'].slice(-40)
      store.save(finalSession)
    }
    try {
      completeVerdict(store.get(s.id), verdict)
    } catch (e) {
      // untilConsensus 共识门拒（未达全员一致且未豁免）。此前只记警告就返回，调用方一律按
      //「已收口」退出循环——场子停在 running 却没有任何循环在推（2026-12-19 审计）。现在：
      //   ·「全员共识」/「主席判定可收口」这两个还能继续议的原因 → 返回 false，调用方回循环继续；
      //   · 轮次用尽 / 停滞这类宿主侧推不动的原因 → 转 interrupted 停车（面板可「带缺口
      //     收口」豁免，或「续跑本场」）。
      const w = store.get(s.id)
      const why = '收口被共识门拒绝（' + label + '）：' + String((e && e.message) || e)
      if (w && !['cancelled', 'completed', 'failed'].includes(w.status)) {
        w.warnings = [...(w.warnings || []), why].slice(-40)
        if (!CONTINUABLE_CLOSE_REASONS.includes(reason)) {
          w.status = 'interrupted'
          w.error = why
          if (w.live) delete w.live.chairman
        }
        store.save(w)
      }
      return CONTINUABLE_CLOSE_REASONS.includes(reason) ? false : true
    }
    return true
  }

  // ── 用户输入（插话 / 回答 NEEDS INPUT）──

  function noteAdd(session, o) {
    const text = String(o.text || '').trim()
    if (!text) throw new Error('插话/回答内容为空')
    const kind = ['answer', 'gate', 'ask'].includes(o.kind) ? o.kind : 'note'
    if (session.status === 'completed') throw new Error('本场已收口，不能再追加用户输入')
    if (kind === 'answer') {
      if (session.status !== 'waiting_input' || !session.pendingQuestion) throw new Error('当前没有等待回答的问题')
    }
    if (kind === 'gate') {
      if (session.status !== 'paused' || !session.gatePending) throw new Error('当前没有待放行的决策门')
    }
    const targetSeat = kind === 'ask' ? String(o.targetSeat || '').trim() : ''
    if (kind === 'ask' && !(session.config.seats || []).includes(targetSeat)) {
      throw new Error('点名席位不在本场名册：' + (targetSeat || '（未指定）'))
    }
    const id = store.newNoteId(session)
    session.notes.push({ id, kind, text, targetSeat, createdAt: Date.now(), deliveredRound: session.currentRound || roundOf(session) })
    if (kind !== 'gate') appendPublicNote(session, session.notes[session.notes.length - 1])
    // V4 AddUserNote：用户插话以 blocking 台账条目入账，等各席回应——不被
    // 「时间线里有这条」的假象替代，没人回应的插话在收口时现形。
    if (kind === 'note') {
      session.issues.push({
        id: store.newIssueId(session, roundOf(session), (session.issues || []).length + 1),
        round: roundOf(session), seatId: 'user', seatName: '用户', origin: 'user',
        summary: text.slice(0, 200), evidence: id,
        flipCondition: '用户补充新指令、材料或明确撤回该插话',
        verification: '各席在后续发言中回应并说明如何纳入本轮判断',
        targetContributionId: id, status: 'open',
        blocking: true, disposition: '等待各席回应', lastSeenIn: roundOf(session),
      })
    }
    if (kind === 'answer') {
      const q = session.pendingQuestion
      if (q) {
        session.notes[session.notes.length - 1].questionId = q.questionId
        session.pendingQuestion = null
      }
      if (session.status === 'waiting_input') session.status = 'running'
    }
    if (kind === 'gate') {
      // 决策门放行（pauseEachRound 模式：用户放行下一轮）
      session.gatePending = false
      delete session.gateReason
      if (session.status === 'paused') session.status = 'running'
    }
    store.save(session)
    return { id, kind }
  }

  // ── 原生 DSH 会场 / 席位会话 ──

  const dshService = (name) => {
    if (!dshRuntime) return undefined
    const viaGet = typeof dshRuntime.get === 'function' ? dshRuntime.get(name) : undefined
    if (viaGet !== undefined) return viaGet
    try { return dshRuntime[name] } catch { return undefined }
  }

  /** 模型中心「板块绑定」里某预设钉的模型（gaea-modelcenter 条目 config.bindings）。
   *  读不到（无 loader / 无绑定）返回 null=按 DSH 默认继承。 */
  function presetBindingOf(presetId) {
    try {
      const loader = dshService('loader')
      if (!loader || typeof loader.entries !== 'function') return null
      for (const entry of loader.entries()) {
        if (entry.id !== 'gaea-modelcenter') continue
        const cfg = (entry.options && entry.options.config) || entry.config || {}
        const row = cfg.bindings && cfg.bindings[presetId]
        if (row && row.provider && row.model) {
          return { provider: String(row.provider), model: String(row.model), ...(row.reasoningEffort ? { reasoningEffort: String(row.reasoningEffort) } : {}) }
        }
      }
    } catch { /* 读不到绑定=按 DSH 默认继承 */ }
    return null
  }

  /** 主席根当前模型（provider/model/推理档）；读不到返回空串。 */
  function rootModelOf(root) {
    try {
      const current = root?.model?.current?.()
      return {
        provider: String(current?.provider || ''),
        model: String(current?.model || ''),
        effort: String(current?.reasoningEffort || current?.reasoning || ''),
      }
    } catch {
      return { provider: '', model: '', effort: '' }
    }
  }

  /** 主席根能否调用宿主工具面：外部代理模型（acp:*）的回合由 ACP 网关交给外部
   *  agent，预设作用域里的 pantheon_* 工具它够不着——这类主席只能走「点名单」。 */
  const rootHasHostTools = (root) => !/^acp:/.test(rootModelOf(root).provider)

  /** 主席根的模型钉到模型中心「板块绑定」里 pantheon 预设的档——用户拍板：主席用
   *  Gaea 自己的 DeepSeek（原生 deepseek-account）。acp:pantheon-codex 那类经外部
   *  代理引擎跑的 DeepSeek 是 V4 时代的旧路由（曾残留在全局默认模型里），不是
   *  主席默认，而且调不到宿主编排工具。只在根还是空白会话时钉（用户已经在用的
   *  根尊重其现模型）；DSH 选模型只认 agent.model.select()。
   *  返回 pinned / already / in-use / none / failed。 */
  async function pinChairModel(session, agent, { fresh = false } = {}) {
    try {
      const pin = presetBindingOf('pantheon')
      if (!pin || !agent?.model || typeof agent.model.select !== 'function') return 'none'
      const current = rootModelOf(agent)
      const wantEffort = String(pin.reasoningEffort || '')
      // 同一个档但推理档位不同（如绑定要求 high）也要钉：板块绑定是用户对主席的完整设定
      if (current.provider === pin.provider && current.model === pin.model && (!wantEffort || current.effort === wantEffort)) return 'already'
      if (!fresh) {
        const boundary = dshService('agents')?.turnBoundaryOf?.(agent.session)
        // 判不了是否空白（拿不到 turn 边界）就不动：宁可不钉，不踩用户正在用的会话
        if (!boundary || !(boundary.openTurnStartSeq === null && boundary.lastTurn === 0)) return 'in-use'
      }
      await agent.model.select(pin)
      console.log('[gaea-pantheon] 主席根按板块绑定钉模型：' + pin.provider + '/' + pin.model + ' (session ' + agent.id + ')')
      return 'pinned'
    } catch (error) {
      const msg = String((error && error.message) || error)
      if (/locked/i.test(msg)) return 'in-use'
      console.warn('[gaea-pantheon] 主席根模型绑定未生效：' + msg)
      return 'failed'
    }
  }

  // ── 主席根的结算通知滤网 ──
  // DSH 子席每轮收工即被回收（watchLocalSettlement）；冷恢复的子席 delivery 不是
  // 'caller'，回收时会给父会话投一条「Background subagent X finished…」并唤醒它。
  // 对众神殿这是噪声：主席在两轮主持之间被凭空唤起（原生模型会自作主张动工具；
  // ACP 网关直接报「nothing new on the user side」），通知若挤进正在进行的回合，
  // 还会把主席已经答完的那一步拖成错误收尾（2026-12-18 真机主席第 2 轮「缺席」）。
  // pre-step 是模型请求前的最后一道 waterfall：把结算通知从本步输入里摘掉，
  // 摘完没有真实输入的回合就直接空转结束，不花一个 token。
  const chairFilters = new WeakSet()
  function installChairSettlementFilter(root) {
    if (!root || !root.ctx || typeof root.ctx.on !== 'function' || chairFilters.has(root)) return
    try {
      root.ctx.on('agent/pre-step', async (_payload, next) => {
        const decision = await next()
        if (!decision || decision.kind !== 'enter' || !Array.isArray(decision.messages)) return decision
        if (!decision.messages.some((m) => m && m.source && m.source.kind === 'subagent-settled')) return decision
        const kept = decision.messages.filter((m) => !(m && m.source && m.source.kind === 'subagent-settled'))
        const real = kept.some((m) => m && m.role === 'user' && !(m.source && m.source.kind === 'runtime-context'))
        return { ...decision, messages: real ? kept : [] }
      })
      chairFilters.add(root)
    } catch (error) {
      console.warn('[gaea-pantheon] 主席根结算通知滤网安装失败：' + String((error && error.message) || error))
    }
  }
  const dshRootLocks = new Map()
  const dshSeatLocks = new Map()
  async function withDshRootLock(sessionId, task) {
    const key = String(sessionId || '')
    const previous = dshRootLocks.get(key) || Promise.resolve()
    const run = previous.then(task, task)
    const settled = run.then(() => undefined, () => undefined)
    dshRootLocks.set(key, settled)
    try {
      return await run
    } finally {
      if (dshRootLocks.get(key) === settled) dshRootLocks.delete(key)
    }
  }
  async function withDshSeatLock(sessionId, task) {
    const key = String(sessionId || '')
    const previous = dshSeatLocks.get(key) || Promise.resolve()
    const run = previous.then(task, task)
    const settled = run.then(() => undefined, () => undefined)
    dshSeatLocks.set(key, settled)
    try {
      return await run
    } finally {
      if (dshSeatLocks.get(key) === settled) dshSeatLocks.delete(key)
    }
  }

  function dshRoomOf(session) {
    const room = session && typeof session.dshRoom === 'object' && session.dshRoom !== null
      ? session.dshRoom
      : null
    if (!room || typeof room.rootSessionId !== 'string' || !room.rootSessionId) return null
    return {
      rootSessionId: room.rootSessionId,
      rootPreset: typeof room.rootPreset === 'string' ? room.rootPreset : '',
      seats: room.seats && typeof room.seats === 'object' ? room.seats : {},
      createdAt: Number(room.createdAt) || 0,
      titleSynced: room.titleSynced === true,
      continuedFrom: typeof room.continuedFrom === 'string' ? room.continuedFrom : '',
    }
  }

  function roomWorkspace(session) {
    const registry = dshService('workspaceRegistry')
    const workspaceId = String(session?.config?.workspaceId || '').trim()
    if (!workspaceId || !registry || typeof registry.get !== 'function') return null
    try {
      return registry.get(workspaceId) || null
    } catch {
      return null
    }
  }

  function roomCwd(session) {
    const workspace = roomWorkspace(session)
    if (!workspace) return path.resolve(process.cwd())
    // DSH 0.4.0 起工作区不再记单个目录：主目录 = 默认环境（defaultEnvironmentId）的主目录，
    // 经注册表的 environments.mainDirectory(id) 读；rc.4 及以前是 workspace.path。两种都认
    //（回退旧基座时拿到的仍是旧形状）。读不到就回宿主 cwd——与没有工作区时同一口径。
    let directory = ''
    if (typeof workspace.path === 'string') {
      directory = workspace.path
    } else if (typeof workspace.defaultEnvironmentId === 'string') {
      try {
        directory = dshService('workspaceRegistry')?.environments?.mainDirectory?.(workspace.defaultEnvironmentId) || ''
      } catch {
        directory = ''
      }
    }
    return typeof directory === 'string' && directory.trim() ? directory : path.resolve(process.cwd())
  }

  async function ensureDshRoot(session) {
    return await withDshRootLock(session?.id, () => ensureDshRootUnlocked(session))
  }

  async function ensureDshRootUnlocked(session) {
    const controller = dshService('sessionController')
    const agents = dshService('agents')
    if (!controller || !agents) {
      throw new Error('原生 DSH 会话服务不可用：无法创建众神殿主席根')
    }
    const workspace = roomWorkspace(session)
    const attachWorkspace = async (rootSessionId) => {
      if (!workspace || typeof workspace.attachSession !== 'function' || !rootSessionId) return
      try {
        await workspace.attachSession(rootSessionId)
      } catch (error) {
        console.warn('[gaea-pantheon] 原生工作空间栏挂载主席根失败：' + rootSessionId + ' · ' + String((error && error.message) || error))
      }
    }
    const previous = dshRoomOf(session)
    if (previous) {
      const live = agents.get?.(previous.rootSessionId)
      if (live) {
        await attachWorkspace(previous.rootSessionId)
        await pinChairModel(session, live)
        installChairSettlementFilter(live)
        indexChairRoot(session, live)
        return { agent: live, room: previous }
      }
      try {
        const resolved = await controller.resolveAgent(previous.rootSessionId)
        if (resolved && resolved.agent) {
          await attachWorkspace(previous.rootSessionId)
          await pinChairModel(session, resolved.agent)
          installChairSettlementFilter(resolved.agent)
          indexChairRoot(session, resolved.agent)
          return { agent: resolved.agent, room: previous }
        }
      } catch { /* 根已归档或不存在时重建，不覆盖旧 Session 日志 */ }
    }
    // 根 Session 是独立主席/主对话，不兼任任何席位（Gaea 也单独作为子席）。
    // 用 workspaceId 创建时 DSH 会把根 Session 正式挂进工作空间候选列表，
    // 原生工作空间栏才能把它当会话行显示；裸 cwd 创建只会得到一个孤立 Session。
    const createRequest = workspace && workspace.id
      ? { workspaceId: workspace.id, agentPreset: 'pantheon' }
      : { cwd: roomCwd(session), agentPreset: 'pantheon' }
    const created = await controller.create(createRequest)
    const agent = agents.get?.(created.sessionId)
    if (!agent) throw new Error('主席根 Session 已创建，但没有取得活的 DSH Agent')
    if (workspace && !workspace.id) await attachWorkspace(created.sessionId)
    const room = {
      rootSessionId: created.sessionId,
      rootPreset: String(created.agentPreset || 'pantheon'),
      seats: {},
      createdAt: Date.now(),
    }
    session.dshRoom = room
    session.rootSessionId = room.rootSessionId
    store.save(session)
    try {
      await controller.rename?.({ sessionId: room.rootSessionId, title: session.title })
      room.titleSynced = true
      session.dshRoom = room
      store.save(session)
    } catch { /* 标题只是导航便利，不影响根 Session 身份 */ }
    // 模型必须在主席第一条轮次（主持目标的首个目标回合）之前钉好：主席默认 DeepSeek
    // 原生档，新建的根若停在全局默认（外部代理）上就永远调不到编排工具。
    await pinChairModel(session, agent, { fresh: true })
    installChairSettlementFilter(agent)
    indexChairRoot(session, agent)
    return { agent, room }
  }

  async function ensureSeatSession(session, seatId, options = {}) {
    return await withDshSeatLock(session?.id, () => ensureSeatSessionUnlocked(session, seatId, options))
  }

  async function ensureSeatSessionUnlocked(session, seatId, options = {}) {
    if (!seatDef(seatId)) throw new Error('未知席位：' + seatId)
    // 原生 ACP 的 Grok 席由 vendored dsh-acp-agent 直接拉起、继承宿主 env：进席前把
    // 订阅 OAuth 的外接鉴权助手备好（幂等；每次点名都会走到这里，冷恢复后同样生效）。
    if (seatId === 'grok') armGrokAcpAuth()
    const { agent: root, room } = await ensureDshRoot(session)
    const subagents = dshService('subagents')
    if (!subagents) throw new Error('DSH subagent 服务不可用：无法创建席位 Child Session')
    const existing = room.seats[seatId]
    // 旧档案在 2026-12-18 第三批前曾把 Gaea 主席直接映射为根 Session。现在根是
    // 独立主对话，Gaea 必须是真实子席；遇到旧 mode:root 记录时只迁移一次，新建
    // Gaea Child Session 接续，不把旧根继续当席位。
    const legacyRootSeat = Boolean(existing && (existing.mode === 'root' || existing.sessionId === room.rootSessionId))
    if (!options.fresh && existing && typeof existing.sessionId === 'string' && existing.sessionId && !legacyRootSeat) {
      return {
        rootSessionId: room.rootSessionId,
        childSessionId: existing.sessionId,
        mode: 'continuable',
        seatId,
        reused: true,
      }
    }
    const presetBySeat = {
      gaea: 'pantheon-gaea',
      codex: 'pantheon-codex',
      grok: 'pantheon-grok',
      zcode: 'pantheon-zcode',
    }
    const presetId = presetBySeat[seatId]
    if (!presetId) throw new Error('该席位没有可用的原生 DSH Session preset：' + seatId)
    const displayName = seatDef(seatId)?.name || seatId
    // 原生席位（pantheon-gaea）不自带模型：DSH 子席默认继承父会话当前选择。主席
    // 根若跑在外部代理模型上（acp:*），新子席会原样继承它——而原生预设没有 ACP
    // 接管来纠正，首轮任务书就被网关以「no new user message to ask the external
    // agent」拒收（2026-12-18 真机 Gaea 首轮缺席；到冷恢复时预设绑定才生效，所以
    // 第 2 轮又能跑）。建席时显式钉到模型中心给该预设绑定的模型；读不到绑定就
    // 按 DSH 默认继承。
    const pin = seatId === 'gaea' ? presetBindingOf(presetId) : null
    if (pin && pin.provider.startsWith('acp:')) throw new Error('Gaea 是原生 DSH 席位，模型中心却把它绑到了外部代理模型 ' + pin.provider + '/' + pin.model + '——请在模型中心「板块绑定」把 pantheon-gaea 改指原生模型')
    let childName = seatId
    try {
      const prior = await subagents.listDescendants(root.id, new AbortController().signal)
      const used = new Set(prior.filter((row) => row.depth === 1).map((row) => String(row.path || row.name || '')))
      let generation = 2
      while (used.has(childName)) childName = `${seatId}-${generation++}`
    } catch { /* catalog 不可读时先按首名尝试，startActivation 自己会拒绝重名 */ }
    const abort = new AbortController()
    const activation = await subagents.startActivation({
      provider: 'spawn',
      label: displayName + ' · 众神殿席位',
      name: childName,
      parent: root,
      agentPreset: presetId,
      ...(pin ? { agentOptions: pin } : {}),
      prompt: [{
        type: 'text',
        text: `你是众神殿的 ${displayName} 席位，正在参加议题「${session.title}」。请用一句话确认已就位并等待 Host 的正式议事任务，不要调用工具。`,
      }],
      signal: abort.signal,
      delivery: 'caller',
    })
    const record = {
      sessionId: activation.childId,
      presetId,
      mode: 'continuable',
      name: activation.name || seatId,
      createdAt: Date.now(),
      ...(pin ? { model: pin } : {}),
    }
    room.seats = { ...(room.seats || {}), [seatId]: record }
    session.dshRoom = room
    store.save(session)
    return {
      rootSessionId: room.rootSessionId,
      childSessionId: record.sessionId,
      mode: record.mode,
      seatId,
      reused: false,
    }
  }

  const roomActive = (s) => !['completed', 'cancelled'].includes(s?.status)

  /** 已结束场次被点名时的下一步指引：收口场 → 同室续议；已被续议接替 → 去续议场次主持。 */
  const closedHintOf = (s) => {
    if (s?.status !== 'completed') return ''
    if (s.continuedBy && store.get(s.continuedBy)) {
      return '。本场已续议为场次 ' + s.continuedBy + '：要主持那一场，请用它的场次 ID 调工具'
    }
    return '。用户要在本场结论上接着议下一个问题时，用 pantheon_session_continue 在本会场开续议场次（主席根与四席会话不变，父场结论自动承接）；用户只是问本场结论或要你个人解答，直接回答，不要点名'
  }

  /** 一个主席根对应的「现行场次」：同室续议后一个根对应多场（父场已收口、续议场次接着用
   *  同一个根），没结束的那场优先，都结束了取最新的。 */
  async function roomByRoot(rootSessionId) {
    const rows = await store.list()
    let newest = null
    for (const row of rows) {
      const full = store.get(row.id)
      if (full?.dshRoom?.rootSessionId !== rootSessionId) continue
      if (!newest || (roomActive(full) && !roomActive(newest))
        || (roomActive(full) === roomActive(newest) && full.createdAt > newest.createdAt)) newest = full
    }
    return newest
  }

  /** 续议承接（V4 ParentSessionID 语义）：父场终局与未闭合分歧注入本场简报，口径照 V4——
   *  承接以摘要为准，不冒充继承全文。同室续议（dshRoom.continuedFrom）再说明一句：四席沿用
   *  父场的席位会话，各自的发言与取证都还在，本场轮次从第 1 轮重新起算。 */
  function carryParentContext(session, parent) {
    if (!session.parentId) return
    if (!parent) {
      session.brief.context = '【续议承接】父场 ' + session.parentId + ' 不存在或已损坏，按全新议题处理。\n\n' + String(session.brief.context || '')
      store.save(session)
      return
    }
    const parts = []
    if (parent.verdict) {
      parts.push('【续议承接 · 父场 ' + parent.id + ' 的终局小结】')
      parts.push('核心结论：' + String(parent.verdict.summary || '').slice(0, 800))
      if (Array.isArray(parent.verdict.disagreements) && parent.verdict.disagreements.length) parts.push('保留分歧：' + parent.verdict.disagreements.slice(0, 5).join('；'))
      if (Array.isArray(parent.verdict.risks) && parent.verdict.risks.length) parts.push('风险：' + parent.verdict.risks.slice(0, 5).join('；'))
      parts.push('本场议题以上方【议题】为准，不要把父场议题误当成本场议题——父场已闭合的结论直接承接，只有点名异议时才重新论证。')
    }
    // 父场收口时 open 条目会转成合法终态 dissent；续议必须同时承接
    // 未闭合与保留异议，不能让“保留异议”在续场悄悄消失。
    const carried = (parent.issues || []).filter((i) => i.status === 'open' || i.status === 'dissent')
    if (carried.length) parts.push('【父场未闭合/保留分歧（本场优先复核）】\n' + carried.slice(0, 6).map((i) => '- ' + i.summary + (i.status === 'dissent' ? '（保留异议）' : '') + (i.flipCondition ? '（翻转条件：' + i.flipCondition + '）' : '')).join('\n'))
    if (session.dshRoom?.continuedFrom === parent.id) {
      parts.push('【同室续议】本场与父场 ' + parent.id + ' 在同一个会场：主席根与四席的席位会话都不变，你此前的发言与取证仍在你的会话里，可直接引用；本轮次编号从第 1 轮重新起算。')
    }
    if (parts.length) session.brief.context = parts.join('\n\n') + '\n\n' + String(session.brief.context || '')
    store.save(session)
  }

  /** 开跑（start 建档与同室续议共用）：探针名册 → 有可用席位才开跑；全部不可用停在
   *  briefing 如实警示（不伪造开跑）。awaitArm=true 时等主席目标真建起来才返回。 */
  async function openMeeting(session, seats, { awaitArm = false } = {}) {
    const probeRows = await probeAllSeatsImpl()
    const availById = new Map(probeRows.map((r) => [r.id, Boolean(r.available)]))
    const missing = seats.filter((id) => !availById.get(id))
    if (missing.length) {
      session.warnings = [...(session.warnings || []), '开场名册缺度：' + missing.map((id) => (seatDef(id) ? seatDef(id).name : id) + ' 不可用').join('、') + '——开跑后按缺席处理'].slice(-40)
    }
    if (!seats.some((id) => availById.get(id))) {
      session.status = 'briefing'
      session.warnings = [...(session.warnings || []), '名册席位全部不可用，未开跑——请核对席位探针后在详情页点「开场」重试'].slice(-40)
      store.save(session)
      return { opened: false, armed: false }
    }
    session.status = 'running'
    store.save(session)
    const arming = triggerLoop(session.id, 'open')
    if (awaitArm && arming) await arming
    return { opened: true, armed: !chairArming.has(session.id) }
  }

  /** 同室续议：父场收口后，在同一个会场开一场承接父场结论的新场次——主席根与四席的席位
   *  会话都不变（各席攒下的发言与取证都还在），父场终局与未闭合分歧进本场简报，轮次从
   *  第 1 轮重新起算，之后照常由主席主持到收口。入口：主席工具 pantheon_session_continue
   *  （用户在主对话里接着问下一个问题）与 start（根上那场已收口时自动走这里）。 */
  async function continueSession(parent, payload = {}) {
    const rootSessionId = String(parent?.dshRoom?.rootSessionId || '')
    if (!parent) throw new Error('父场不存在')
    if (!rootSessionId) {
      throw new Error('父场 ' + parent.id + ' 没有可续的会场（旧档案没有主席根会话）：请新开一场，并在议题背景里写明承接父场 ' + parent.id + ' 的结论')
    }
    if (parent.status !== 'completed') {
      throw new Error(parent.status === 'cancelled'
        ? '父场 ' + parent.id + ' 已终止、没有可承接的结论，不能续议；有新问题请新开一场'
        : '父场 ' + parent.id + ' 还没有收口（' + parent.status + '），续议只能在收口后进行')
    }
    if (parent.continuedBy && store.get(parent.continuedBy)) {
      throw new Error('父场 ' + parent.id + ' 已经续议过了：续议场次是 ' + parent.continuedBy + '。要在那一场的基础上再续，就对它调用续议')
    }
    const title = String(payload.title || '').trim()
    if (!title) throw new Error('续议议题不能为空')
    // 一个会场同时只能有一场：同根的其它场次必须都已收口 / 终止
    for (const row of await store.list()) {
      const other = store.get(row.id)
      if (other && other.id !== parent.id && other.dshRoom?.rootSessionId === rootSessionId && roomActive(other)) {
        throw new Error('本会场还有一场没有结束（「' + other.title + '」' + other.status + '），先收口或终止它再续议')
      }
    }
    const requestedSeats = Array.isArray(payload.seats) && payload.seats.length
      ? payload.seats.map((s) => String(s)).filter((s) => seatDef(s))
      : [...(parent.config.seats || [])]
    const seats = [...new Set(requestedSeats)]
    if (!seats.length) throw new Error('续议名册不能为空')
    // 议事设置不传就沿用父场
    const pick = (key, fallback) => (payload[key] === undefined || payload[key] === null || payload[key] === '' ? fallback : payload[key])
    const session = store.create({
      title,
      context: payload.context,
      successCriteria: payload.successCriteria,
      materials: Array.isArray(payload.materials) ? payload.materials.map((m) => ({ name: String(m?.name || '材料'), content: String(m?.content || '') })).filter((m) => m.content.trim()) : [],
      rounds: pick('rounds', parent.config.rounds),
      seats,
      chairman: pick('chairman', parent.config.chairman),
      workspaceId: parent.config.workspaceId,
      workspaceTitle: parent.config.workspaceTitle,
      mode: pick('mode', parent.config.mode),
      path: pick('path', parent.config.path),
      budgetMinutes: pick('budgetMinutes', parent.config.budgetMinutes),
      pauseEachRound: pick('pauseEachRound', parent.config.pauseEachRound),
      parentId: parent.id,
      untilConsensus: pick('untilConsensus', parent.config.untilConsensus),
    })
    session.dshRoom = {
      rootSessionId,
      rootPreset: parent.dshRoom.rootPreset || 'pantheon',
      seats: { ...(parent.dshRoom.seats || {}) },
      createdAt: Number(parent.dshRoom.createdAt) || Date.now(),
      titleSynced: false,
      continuedFrom: parent.id,
    }
    session.rootSessionId = rootSessionId
    session.seatSessions = { ...(parent.seatSessions || {}) }
    // 续议=用户重新点火：编排回到主席主驱（env 强制除外）
    if (!String(process.env.GAEA_PANTHEON_CHAIR || '').trim()) {
      session.orchestration = { ...(session.orchestration || {}), driver: 'chairman', reason: '同室续议：主席主驱', updatedAt: Date.now() }
    }
    store.save(session)
    carryParentContext(session, parent)
    parent.continuedBy = session.id
    store.save(parent)
    // 主席根的索引改指新场次；父场在途的主席回合（用户在主对话里发起续议的那一回合）
    // 一并迁过来，回合结束时按新场次收尾。父场的失败 / 失联计数不带过来。
    const inflight = chairTurns.get(parent.id)
    if (inflight) {
      chairTurns.delete(parent.id)
      chairTurns.set(session.id, inflight)
    }
    chairStalls.delete(parent.id)
    chairStalled.delete(parent.id)
    clearChairLive(parent.id)
    const root = dshService('agents')?.get?.(rootSessionId)
    if (root) indexChairRoot(session, root)
    const controller = dshService('sessionController')
    if (controller && typeof controller.rename === 'function') {
      try {
        await controller.rename({ sessionId: rootSessionId, title: session.title })
        session.dshRoom = { ...(session.dshRoom || {}), titleSynced: true }
        store.save(session)
      } catch { /* 标题只是导航便利；syncWorkspaceRooms 会再补 */ }
    }
    await openMeeting(session, seats, { awaitArm: true })
    return store.get(session.id)
  }

  async function syncWorkspaceRooms() {
    const rows = await store.list()
    const controller = dshService('sessionController')
    const attached = []
    const skipped = []
    for (const row of rows) {
      const full = store.get(row.id)
      const rootSessionId = full?.dshRoom?.rootSessionId
      const workspace = roomWorkspace(full)
      if (!rootSessionId || !workspace || typeof workspace.attachSession !== 'function') {
        skipped.push({ id: row.id, reason: !rootSessionId ? 'no-root-session' : !workspace ? 'no-workspace' : 'workspace-not-attachable' })
        continue
      }
      try {
        const members = Array.isArray(workspace.sessionIds) ? workspace.sessionIds : []
        if (!members.includes(rootSessionId)) await workspace.attachSession(rootSessionId)
        // 已被同室续议接替的父场不再改根标题：根现在属于续议场次
        if (controller && typeof controller.rename === 'function' && full.title && !full.continuedBy && full.dshRoom?.titleSynced !== true) {
          try {
            await controller.rename({ sessionId: rootSessionId, title: full.title })
            full.dshRoom = { ...(full.dshRoom || {}), titleSynced: true }
            store.save(full)
          } catch { /* 冷根标题刷新失败不阻断工作空间挂载 */ }
        }
        attached.push({ id: row.id, rootSessionId, workspaceId: workspace.id || full.config?.workspaceId || '' })
      } catch (error) {
        skipped.push({ id: row.id, reason: String((error && error.message) || error) })
      }
    }
    return { attached, skipped }
  }

  // ── DSH 原生自动议事：把一轮正式任务送进真实根/子 Session ──

  function dshMessageText(message) {
    const content = message && Array.isArray(message.content) ? message.content : []
    return content
      .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('')
  }

  function dshEventText(data) {
    return dshMessageText(data && data.message)
  }

  // DSH 的 user/message 事件负载本身就是 UserMessage（id 在顶层）；测试/兼容
  // 夹具可能包成 { message }。两种形状统一识别。服务作用域共用：席位回合
  // （runDshSeat 的 Receipt 坐标）与主席唤醒回合（rootTurnWatch 的回合绑定）
  // 都靠它——2026-12-18 冒烟抓到它曾只是 runDshSeat 的局部量，主席唤醒绑定
  // 一执行就 ReferenceError 被事件总线吞掉，回合永远等不到收尾。
  const dshUserMessageOf = (data) => {
    if (!data || typeof data !== 'object') return null
    if (data.message && typeof data.message === 'object') return data.message
    return data
  }
  const dshUserMessageIdOf = (data) => {
    const message = dshUserMessageOf(data)
    return message && typeof message.id === 'string' ? message.id : ''
  }

  function dshTraceDetail(value, max = TRACE_TEXT_LIMIT) {
    if (value === undefined) return ''
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    return clipTraceText(text, max)
  }

  function dshUsageFrom(replies) {
    let inputTokens = 0
    let outputTokens = 0
    let cacheReadTokens = 0
    let cacheWriteTokens = 0
    let steps = 0
    let seen = false
    for (const reply of replies) {
      const u = reply && reply.usage
      if (!u || typeof u !== 'object') continue
      const input = Number(u.inputTokens)
      const output = Number(u.outputTokens)
      if (!Number.isFinite(input) && !Number.isFinite(output)) continue
      seen = true
      steps += 1
      if (Number.isFinite(input)) inputTokens += input
      if (Number.isFinite(output)) outputTokens += output
      if (Number.isFinite(Number(u.cacheReadTokens))) cacheReadTokens += Number(u.cacheReadTokens)
      if (Number.isFinite(Number(u.cacheWriteTokens))) cacheWriteTokens += Number(u.cacheWriteTokens)
    }
    if (!seen) return null
    return {
      steps,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      ...(cacheWriteTokens > 0 ? { cacheWriteTokens } : {}),
    }
  }

  async function runDshSeat(session, o) {
    const seatId = String(o.seatId || o.seat || '').trim()
    if (['completed', 'cancelled'].includes(session.status)) throw new Error('本场已结束（' + session.status + '），不能再点名' + closedHintOf(session))
    if (session.status === 'paused') throw new Error('本场在轮间停车（决策门待放行）')
    const round = Math.max(1, Math.round(Number(o.round) || 1))
    const phase = ['opening', 'discussion', 'moderation'].includes(o.phase) ? o.phase : 'discussion'
    const asChair = phase === 'moderation'
    const actorId = asChair ? 'chairman' : seatId
    const def = asChair ? CHAIRMAN_DEF : seatDef(seatId)
    if (!def) throw new Error('未知席位：' + seatId)
    if (!asChair && !session.config.seats.includes(seatId)) throw new Error('席位 ' + seatId + ' 不在本场名册')
    const agents = dshService('agents')
    const subagents = dshService('subagents')
    const controller = dshService('sessionController')
    if (!agents || !subagents || !controller) throw new Error('DSH 会话服务不可用，不能执行自动议事')

    const rootInfo = await ensureDshRoot(session)
    const rootId = rootInfo.room.rootSessionId
    const root = rootInfo.agent
    // 主席任务只投独立根主对话；参会子席永远不经由此分支。
    const prepared = asChair
      ? { rootSessionId: rootId, childSessionId: rootId, mode: 'root', seatId: 'chairman', reused: true }
      : await ensureSeatSession(session, seatId, { fresh: Boolean(o.fresh) })
    const targetId = prepared.childSessionId
    let issue = store.get(session.id) || session
    ensurePublicJournalSeeded(issue)
    issue = store.get(session.id) || issue
    const seats = issue.config.seats || []
    const position = asChair ? 1 : Math.max(seats.indexOf(seatId), 0) + 1
    const turnStartedAt = Date.now()
    const trace = createTraceCollector(turnStartedAt)
    const phaseLabel = asChair ? (o.verdict ? '终局汇总' : '轮间小结') : phase === 'opening' ? '开场陈述' : '补充讨论'
    trace.emit({ id: 'run', type: 'run', status: 'running', label: phaseLabel, detail: '第 ' + round + ' 轮 · DSH 原生会话' })
    trace.emit({ id: 'engine', type: 'engine', status: 'running', label: asChair ? '独立主席主对话处理' : 'DSH 席位会话派发', detail: targetId })
    let liveBuffer = ''
    const syncLive = () => {
      const liveSession = store.get(session.id)
      if (!liveSession) return
      const active = trace.current()
      liveSession.live[actorId] = {
        startedAt: turnStartedAt,
        buffer: liveBuffer.slice(-6000),
        phase: active?.label || phaseLabel,
        phaseCode: phase,
        purpose: o.verdict ? 'verdict' : phase,
        round,
        trace: trace.snapshot(),
        updatedAt: Date.now(),
      }
      store.saveThrottled(liveSession)
    }
    const recordFailedRun = (error, durationMs = 0) => {
      const liveSession = store.get(session.id)
      if (!liveSession) return
      const text = String(error || '未知原因')
      const finalTrace = trace.finish('failed', text)
      liveSession.failedRuns = [...(liveSession.failedRuns || []), {
        id: 'fail-' + turnStartedAt.toString(36) + '-' + actorId,
        seatId: actorId, seatName: def.name, round, phase,
        purpose: o.verdict ? 'verdict' : phase,
        startedAt: turnStartedAt, finishedAt: Date.now(),
        durationMs: Math.max(0, Number(durationMs) || Date.now() - turnStartedAt),
        error: text, trace: finalTrace,
      }].slice(-12)
      delete liveSession.live[actorId]
      store.save(liveSession)
    }

    issue.status = 'running'
    delete issue.pendingQuestion
    issue.live[actorId] = {
      startedAt: turnStartedAt, buffer: '', phase: phaseLabel, phaseCode: phase,
      purpose: o.verdict ? 'verdict' : phase, round, trace: trace.snapshot(), updatedAt: turnStartedAt,
    }

    const historyMode = asChair ? 'full' : phase === 'opening' ? 'gradient' : prepared.reused ? 'delta' : 'gradient'
    // 并行轮由 driveLoop 在发车前冻结整份可见 Session 切片；串行轮直接读
    // 当前档案（前一位已提交，后一位应当看见）。这样盲评/独立轮绝不会因为
    // “谁先收声”而改变其他席位的提示词。主席主驱的并行点名没有宿主预冻结的
    // 切片——互盲轮一律按轮次现算互盲视图，语义等价且重启后仍成立。
    let promptSession = o.contextSession && typeof o.contextSession === 'object' ? o.contextSession : issue
    if (promptSession === issue && !asChair && blindRound(issue.config, round)) promptSession = blindViewOf(issue, round)
    const guidanceText = asChair ? '' : ([chairInstructionFor(promptSession, seatId, round), o.guidance].filter(Boolean).join('\n') || undefined)
    const toPublicSeq = Math.max(0, Number(promptSession.publicSeq) || 0)
    const priorCursor = Math.max(0, Number(issue.contextCursors?.[actorId]) || 0)
    const fromPublicSeq = Math.min(priorCursor, toPublicSeq)
    const windowEntries = (promptSession.publicJournal || []).filter((entry) => entry.publicSeq > fromPublicSeq && entry.publicSeq <= toPublicSeq)
    const journalWindow = {
      journalWindow: windowEntries,
      fromPublicSeq,
      toPublicSeq,
    }
    const taskPrompt = asChair
      ? (o.verdict
        ? assembleVerdictPrompt({ seat: def, session: promptSession, archiveDir: store.archiveDirOf(issue.id), stopHint: o.stopHint, ...journalWindow })
        : assembleChairPrompt({ seat: def, session: promptSession, round, guidance: o.guidance, archiveDir: store.archiveDirOf(issue.id), historyMode: 'full', ...journalWindow }))
      : assembleSeatPrompt({
        seat: def, session: promptSession, round, phase, position, total: seats.length,
        guidance: guidanceText,
        archiveDir: store.archiveDirOf(issue.id), historyMode,
        independentChair: true,
        // 席位子席复用（引擎侧历史里已有自己往轮发言）时，窗口里的自席条目只留指针；
        // fresh/重建的全新子席没有这份历史，仍全文重发。
        ownResident: Boolean(prepared.reused),
        ...journalWindow,
      })
    const stableContextHash = stableContextHashOf(promptSession)
    const contextHash = sha256Text(stableContextHash + '\n' + windowEntries.map((entry) => entry.publicSeq + ':' + entry.hash).join('\n'))
    const receipt = {
      id: 'ctx_' + turnStartedAt.toString(36) + '_' + randomUUID().slice(0, 8),
      turnId: 'turn_' + turnStartedAt.toString(36) + '_' + actorId,
      roundId: issue.id + ':r' + round,
      seatId: actorId,
      role: asChair ? 'chairman' : 'seat',
      sessionId: targetId,
      round,
      phase,
      purpose: o.verdict ? 'verdict' : phase,
      stableContextHash,
      contextHash,
      fromPublicSeq,
      toPublicSeq,
      publicEntryCount: windowEntries.length,
      assignmentHash: sha256Text(JSON.stringify({ seatId: actorId, role: asChair ? 'chairman' : 'seat', round, phase, guidance: guidanceText || '', verdict: Boolean(o.verdict), historyMode })),
      deliveryKind: 'host',
      messageRef: null,
      createdAt: turnStartedAt,
      acceptedAt: null,
      settledAt: null,
      durationMs: null,
      outcome: 'pending',
      error: '',
    }
    issue.contextReceipts = [...(issue.contextReceipts || []), receipt].slice(-500)
    store.save(issue)

    const externalSignal = o.signal && typeof o.signal.aborted === 'boolean' ? o.signal : null
    const localAbort = externalSignal ? null : new AbortController()
    const signal = externalSignal || localAbort.signal
    if (localAbort) running.set(session.id, localAbort)

    let settle
    let fail
    const completed = new Promise((resolve, reject) => { settle = resolve; fail = reject })
    // 中止可能发生在尚未进入 Promise.race 的就位等待期；预先挂一个无操作
    // 拒绝处理，避免 Node 报 unhandled rejection（后续 await 仍会收到原拒绝）。
    completed.catch(() => {})
    let targetTurn = null
    let targetAttemptId = ''
    let lastText = ''
    let lastAssistantHadTools = false
    let turnWarning = ''
    const assistantReplies = []
    const toolNames = new Map()
    const disposers = []
    let timer
    let settled = false
    let sentMessageId = ''
    let sentMessageSeq = null
    const userMessageSeqs = new Map()
    let bufferedEvents = []

    const syncReceiptMessageRef = () => {
      receipt.messageRef = {
        ...(receipt.messageRef || {}),
        sessionId: targetId,
        messageId: sentMessageId,
        seq: Number.isInteger(sentMessageSeq) ? sentMessageSeq : null,
      }
    }
    const consumeTargetEvent = (event) => {
      const data = event.data || {}
      if (event.type === 'assistant/message') {
        const text = dshEventText(data)
        if (text.trim()) lastText = text.trim()
        lastAssistantHadTools = Array.isArray(data.message?.content) && data.message.content.some((b) => b && b.type === 'tool-call')
        assistantReplies.push({ usage: data.usage })
        if (data.usage) {
          trace.emit({ id: 'usage', type: 'model', status: 'info', label: '本轮模型用量', detail: dshTraceDetail(data.usage) })
        }
        return
      }
      if (event.type === 'tool/call') {
        const callId = String(data.callId || '')
        const name = String(data.name || '工具')
        if (callId) toolNames.set(callId, name)
        trace.emit({
          id: 'tool:' + (callId || randomUUID()), type: 'tool', status: 'running',
          label: name, detail: dshTraceDetail(data.arguments), kind: name,
        })
        syncLive()
        return
      }
      if (event.type === 'tool/result') {
        const callId = String(data.message?.toolCallId || data.callId || '')
        const name = toolNames.get(callId) || '工具'
        trace.emit({
          id: 'tool:' + (callId || 'unknown'), type: 'tool',
          status: data.message?.isError ? 'failed' : 'completed',
          label: name,
          detail: dshTraceDetail(dshMessageText(data.message)),
          kind: name,
        })
        syncLive()
        return
      }
      if (event.type === 'turn/end' && data.turn === targetTurn) {
        if (settled) return
        settled = true
        settle({ text: lastText, usage: dshUsageFrom(assistantReplies), reason: data.reason })
      }
    }
    const bindTargetTurn = () => {
      if (targetTurn !== null || !sentMessageId) return
      const index = bufferedEvents.findIndex((event) => event?.type === 'user/message'
        && dshUserMessageIdOf(event.data) === sentMessageId)
      if (index < 0) return
      let turn = null
      let start = 0
      for (let i = index; i >= 0; i--) {
        const event = bufferedEvents[i]
        if (event?.type === 'turn/start' && Number.isInteger(Number(event.data?.turn))) {
          turn = Number(event.data.turn)
          start = i
          break
        }
      }
      if (turn === null) {
        for (let i = index + 1; i < bufferedEvents.length; i++) {
          const event = bufferedEvents[i]
          if (event?.type === 'turn/start' && Number.isInteger(Number(event.data?.turn))) {
            turn = Number(event.data.turn)
            start = index
            break
          }
        }
      }
      if (turn === null) return
      targetTurn = turn
      const matched = bufferedEvents[index]
      if (Number.isInteger(matched.seq)) {
        sentMessageSeq = matched.seq
        syncReceiptMessageRef()
      }
      const pending = bufferedEvents.slice(start)
      bufferedEvents = []
      for (const event of pending) {
        if (event?.type === 'user/message') continue
        if (event?.data?.turn !== undefined && Number(event.data.turn) !== targetTurn) continue
        consumeTargetEvent(event)
      }
    }
    const findSentMessageSeq = () => {
      if (Number.isInteger(sentMessageSeq)) return sentMessageSeq
      if (!sentMessageId) return null
      const buffered = bufferedEvents.find((event) => event?.type === 'user/message'
        && dshUserMessageIdOf(event.data) === sentMessageId)
      if (buffered && Number.isInteger(buffered.seq)) {
        sentMessageSeq = buffered.seq
        return sentMessageSeq
      }
      const targetAgentNow = targetId === rootId ? root : agents.get?.(targetId)
      const historyEvents = targetAgentNow?.session?.ownEvents?.() || []
      const matched = historyEvents.find((event) => event?.type === 'user/message'
        && dshUserMessageIdOf(event.data) === sentMessageId)
      if (matched && Number.isInteger(matched.seq)) {
        sentMessageSeq = matched.seq
        return sentMessageSeq
      }
      return null
    }
    const onSessionEvent = (targetSession, event) => {
      if (!targetSession || targetSession.id !== targetId || !event) return
      const data = event.data || {}
      if (event.type === 'user/message') {
        const messageId = dshUserMessageIdOf(data)
        if (messageId && Number.isInteger(event.seq)) userMessageSeqs.set(messageId, event.seq)
        if (messageId && messageId === sentMessageId) {
          if (Number.isInteger(event.seq)) sentMessageSeq = event.seq
          syncReceiptMessageRef()
        }
      }
      if (targetTurn === null) {
        bufferedEvents.push(event)
        if (bufferedEvents.length > 4000) bufferedEvents = bufferedEvents.slice(-2000)
        bindTargetTurn()
        return
      }
      if (event.type === 'user/message') return
      if (data.turn !== undefined && Number(data.turn) !== targetTurn) return
      consumeTargetEvent(event)
    }
    const onStream = (payload) => {
      if (!payload || payload.agent?.id !== targetId) return
      const frame = payload.frame
      if (!frame) return
      if (frame.type === 'start') {
        // 只把本轮 targetTurn 的流写入直播；私有直聊/排队工作的流不得混进
        // 正式陈词的 liveBuffer。
        if (targetTurn === null || Number(frame.turn) !== targetTurn) return
        targetAttemptId = String(frame.attemptId || '')
        trace.emit({ id: 'output', type: 'output', status: 'running', label: '模型开始收声', detail: phaseLabel })
        syncLive()
        return
      }
      if (frame.type === 'chunk' && targetAttemptId && String(frame.attemptId || '') === targetAttemptId && frame.chunk?.type === 'text-delta') {
        liveBuffer += String(frame.chunk.text || '')
        if (!trace.has('output')) trace.emit({ id: 'output', type: 'output', status: 'running', label: '模型正在收声', detail: phaseLabel })
        syncLive()
      }
    }
    const cancelTarget = () => {
      try {
        if (targetId === rootId) root.cancel({ kind: 'user' })
        else subagents.interrupt(targetId, { kind: 'ancestor', agent: root })
      } catch { /* 已停或不可中断时由超时/终态兜底 */ }
    }
    const onAbort = () => {
      cancelTarget()
      if (!settled) {
        settled = true
        fail(new Error('已被终止'))
      }
    }
    signal.addEventListener('abort', onAbort, { once: true })
    if (signal.aborted) onAbort()

    try {
      if (signal.aborted) throw new Error('已被终止')
      // 新建席位会先跑一条“确认就位”的初始轮。正式点名必须等它收声，
      // 否则 sendMessage 会被内联进初始轮，拿到“就位”而不是本轮陈词。
      // 就位轮也是一轮回合：按回合超时兜底，超时掐掉卡住的初始回合（见 waitForAgentIdle）。
      await waitForAgentIdle(targetId === rootId ? root : agents.get?.(targetId), {
        signal,
        timeoutMs: SEAT_TURN_TIMEOUT_MS,
        onTimeout: cancelTarget,
      })
      if (signal.aborted) throw new Error('已被终止')
      // 监听必须在“首次就位轮”彻底结束后再挂：否则 initial turn/end 会把本轮
      // completed 提前结算，正式任务反而丢事件或落成“已就位”。
      if (typeof dshRuntime.on === 'function') {
        const offEvent = dshRuntime.on('session/event', onSessionEvent)
        const offStream = dshRuntime.on('agent/assistant-stream', onStream)
        if (typeof offEvent === 'function') disposers.push(offEvent)
        if (typeof offStream === 'function') disposers.push(offStream)
      }
      if (targetId === rootId) {
        sentMessageId = randomUUID()
        root.followup({
          id: sentMessageId, role: 'user',
          content: [{ type: 'text', text: taskPrompt }],
          source: { kind: 'user' },
        })
      } else {
        sentMessageId = String(await subagents.sendMessage(
          root,
          targetId,
          [{ type: 'text', text: taskPrompt }],
          { signal },
        ))
      }
      if (userMessageSeqs.has(sentMessageId)) sentMessageSeq = userMessageSeqs.get(sentMessageId)
      findSentMessageSeq()
      receipt.acceptedAt = Date.now()
      syncReceiptMessageRef()
      bindTargetTurn()
      const accepted = store.get(session.id)
      if (accepted) {
        const storedReceipt = (accepted.contextReceipts || []).find((item) => item.id === receipt.id)
        if (storedReceipt) Object.assign(storedReceipt, {
          acceptedAt: receipt.acceptedAt,
          messageRef: receipt.messageRef,
        })
        store.save(accepted)
      }
      trace.emit({ id: 'engine', type: 'engine', status: 'completed', label: 'DSH 已接收本轮', detail: targetId })
      syncLive()
      const timeoutMs = SEAT_TURN_TIMEOUT_MS
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('DSH 回合超时（' + Math.round(timeoutMs / 1000) + ' 秒）')), timeoutMs)
      })
      const result = await Promise.race([completed, timeout])
      if (signal.aborted) throw new Error('已被终止')
      const reason = result.reason || { kind: 'completed' }
      if (reason.kind !== 'completed') {
        const message = reason.kind === 'error'
          ? (reason.error?.message || reason.error?.code || '模型回合失败')
          : (reason.kind === 'aborted' ? '已被终止' : '回合未完成（' + String(reason.kind || 'unknown') + '）')
        // 回合以错误收尾、但本轮已经收到一条不带工具调用的完整陈词：陈词照常
        // 落档，错误只留痕（2026-12-18 真机：子席完成通知在主席答完后又被排进
        // 同一回合的下一步，ACP 网关报「nothing new on the user side」，一份已
        // 生成好的轮间小结被整轮作废、主席被判「执行失败缺席」）。模型答到一半
        // 被截断的回合不会走到这里——那类回合没有完整的 assistant/message。
        if (lastText && !lastAssistantHadTools && !signal.aborted) turnWarning = message
        else throw new Error(message)
      }
      const text = String(result.text || '').trim()
      if (!text) throw new Error('席位无输出（DSH 回合已完成但没有 assistant 文本）')
      // 事件订阅与 sendMessage 的准入存在极短竞态；完成后再从目标 Session
      // 日志按 messageId 回查一次 seq，保证 Receipt 能走到精确事件坐标。
      findSentMessageSeq()
      syncReceiptMessageRef()
      trace.emit({ id: 'output', type: 'output', status: 'completed', label: '陈词收声完成', detail: [...text].length + ' 字已生成' })
      const finalTrace = trace.finish('completed', [...text].length + ' 字陈词已落档')
      const latest = store.get(session.id)
      if (!latest) throw new Error('场次档案在执行中被删除')
      const contribution = recordContribution(latest, {
        seatId: asChair ? 'chairman' : seatId,
        seatName: asChair ? CHAIRMAN_DEF.name : undefined,
        chairmanSeat: asChair ? 'chairman' : undefined,
        round, phase, content: text,
        usage: result.usage,
        engineSessionId: targetId,
        messageId: sentMessageId,
        messageSeq: sentMessageSeq,
        durationMs: Date.now() - turnStartedAt,
        startedAt: turnStartedAt,
        trace: finalTrace,
        purpose: o.verdict ? 'verdict' : phase,
        envelope: o.verdict ? false : undefined,
        gate: o.verdict ? false : o.gate,
        deferJournal: Boolean(o.deferJournal),
      })
      const settledAt = Date.now()
      const storedReceipt = (latest.contextReceipts || []).find((item) => item.id === receipt.id)
      if (storedReceipt) {
        storedReceipt.settledAt = settledAt
        storedReceipt.durationMs = settledAt - turnStartedAt
        storedReceipt.outcome = 'completed'
        storedReceipt.contributionId = contribution.id
        storedReceipt.publicSeq = contribution.publicSeq ?? null
        storedReceipt.messageRef = { sessionId: targetId, messageId: sentMessageId, seq: sentMessageSeq ?? null }
      }
      latest.contextCursors = { ...(latest.contextCursors || {}), [actorId]: receipt.toPublicSeq }
      if (!asChair) latest.seatSessions[seatId] = targetId
      delete latest.live[actorId]
      if (turnWarning) latest.warnings = [...(latest.warnings || []), (asChair ? CHAIRMAN_DEF.name : def.name) + ' 的回合以错误收尾，但完整陈词已收到并落档（错误：' + turnWarning + '）'].slice(-40)
      if (!['waiting_input', 'paused'].includes(latest.status)) latest.status = 'running'
      store.save(latest)
      return { contribution, stop: stopSignalOf(latest, seats) }
    } catch (error) {
      const aborted = signal.aborted || String(error?.message || error).includes('终止')
      const failedAt = Date.now()
      const errorText = aborted ? String(error?.message || error) : errorChainText(error)
      const failedSession = store.get(session.id)
      const failedReceipt = (failedSession?.contextReceipts || []).find((item) => item.id === receipt.id)
      findSentMessageSeq()
      if (failedReceipt) {
        failedReceipt.settledAt = failedAt
        failedReceipt.durationMs = failedAt - turnStartedAt
        failedReceipt.outcome = aborted ? 'interrupted' : 'failed'
        failedReceipt.error = errorText
        if (sentMessageId) failedReceipt.messageRef = { sessionId: targetId, messageId: sentMessageId, seq: sentMessageSeq ?? null }
      }
      if (!aborted) recordFailedRun(errorText, Date.now() - turnStartedAt)
      else {
        const liveSession = store.get(session.id)
        if (liveSession?.live?.[actorId]) {
          delete liveSession.live[actorId]
          store.save(liveSession)
        }
      }
      throw error
    } finally {
      if (timer) clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      for (const dispose of disposers) {
        try { dispose?.() } catch { /* 已卸载 */ }
      }
      if (localAbort && running.get(session.id) === localAbort) running.delete(session.id)
    }
  }

  // ── RPC 面（面板） ──

  async function dispatch(endpoint, payload = {}) {
    switch (endpoint) {
      case 'inventory': {
        // 只读清单不得 flush/重写全部缓存：list 直接读同一内存对象，写盘只会把
        // 每场 updatedAt 刷新成“刚更新”，破坏排序并让 1.5s 轮询变成磁盘写风暴。
        const [sessions, seats] = await Promise.all([store.list(), probeSeatsCached()])
        return { dataRoot, sessions, seats }
      }
      case 'get': {
        const s = need(store.get(String(payload.id || '')))
        return {
          session: s,
          suggestedNextRound: roundOf(s) + 1,
          stop: stopSignalOf(s),
          chairReceipts: chairAssignmentReceipts(s, seatDisplayNameOf).filter((r) => r.round >= roundOf(s) - 1).map((r) => ({ ...r, statusLabel: receiptStatusLabel(r.status) })),
        }
      }
      case 'room': {
        const rootSessionId = String(payload.rootSessionId || '').trim()
        const session = rootSessionId ? await roomByRoot(rootSessionId) : null
        if (!session) throw new Error('该 DSH Session 不是众神殿会场')
        return {
          session,
          suggestedNextRound: roundOf(session) + 1,
          stop: stopSignalOf(session),
          chairReceipts: chairAssignmentReceipts(session, seatDisplayNameOf).filter((r) => r.round >= roundOf(session) - 1).map((r) => ({ ...r, statusLabel: receiptStatusLabel(r.status) })),
        }
      }
      case 'prepareSeat': {
        const session = need(store.get(String(payload.id || '')))
        return await ensureSeatSession(session, String(payload.seatId || ''), { fresh: payload.fresh === true })
      }
      case 'prepareRoom': {
        const session = need(store.get(String(payload.id || '')))
        const { room } = await ensureDshRoot(session)
        return { rootSessionId: room.rootSessionId, session }
      }
      case 'syncWorkspaceRooms': {
        return await syncWorkspaceRooms()
      }
      case 'resume': {
        // 中断续跑（V4 Resume 对应物）：interrupted/failed/cancelled → running，
        // 发言保留； chairman 经 session_list/get 取件后从 suggestedNextRound 继续。
        // 未答问题与未处理门不是中断，是「在等人」：resume 不替人解开。
        const s = need(store.get(String(payload.id || '')))
        if (s.status === 'running') throw new Error('讨论已在进行中')
        if (s.status === 'completed') {
          throw new Error(s.continuedBy
            ? '本场已收口并续议为场次 ' + s.continuedBy + '，不能回到这一场续跑；要接着议请对续议场次操作'
            : '讨论已完成，不能续跑。要在本场结论上接着议下一个问题：让主席在主对话里用 pantheon_session_continue，或带 parentId 与本场的 rootSessionId 调 start（同室续议）')
        }
        // 同室续议后会场归续议场次用：被接替的旧场次（已终止后想续跑）不能回去抢同一个主席根
        const roomId = String(s.dshRoom?.rootSessionId || '')
        const roomNow = roomId ? await roomByRoot(roomId) : null
        if (roomNow && roomNow.id !== s.id && roomActive(roomNow)) {
          throw new Error('本会场现在是场次「' + roomNow.title + '」（' + roomNow.id + '）在用，这一场不能续跑')
        }
        const resumeFrom = s.status
        // 已取消场可能来自旧版本：它可能残留未答问题/未放行门，但 cancel 后
        // “先回答/先放行”的入口已不可达。续跑视为用户放弃旧停车点，清标记重入。
        if (resumeFrom === 'cancelled') {
          s.pendingQuestion = null
          s.gatePending = false
          delete s.gateReason
        } else {
          if (s.pendingQuestion) throw new Error('还有未回答的问题，请先回答再续跑')
          if (s.gatePending) throw new Error('有一道决策门没被处理，请先放行')
        }
        s.status = 'running'
        s.error = ''
        // 续跑=用户重新点火：本轮缺席与失败计数清零，编排回到主席主驱（env 强制的
        // 驱动除外；主席根仍是外部代理模型时引擎会再次如实降级）
        resetSeatFailures(s)
        chairStalls.delete(s.id)
        chairStalled.delete(s.id)
        if (!String(process.env.GAEA_PANTHEON_CHAIR || '').trim()) {
          s.orchestration = { ...(s.orchestration || {}), driver: 'chairman', reason: '续跑：回到主席主驱', updatedAt: Date.now() }
        }
        s.warnings = [...(s.warnings || []), resumeFrom === 'briefing'
          ? '开场：主席的主持目标建立并开跑，主席用编排工具自主点名各席'
          : '从中断处恢复：保留 ' + (s.contributions || []).length + ' 条发言，主席的主持目标恢复，从待续点继续'].slice(-40)
        store.save(s)
        triggerLoop(s.id, 'resume')
        return { ok: true, session: s, suggestedNextRound: nextWorkRoundOf(s) }
      }
      case 'complete': {
        // 用户手动收口（面板/对话「收口」）：与 pantheon_chair_verdict 同一道共识门。
        const s = need(store.get(String(payload.id || '')))
        if (payload.waive === true) waiveConsensusFor(s, '用户豁免')
        const verdict = completeVerdict(s, payload.verdict || {})
        stopChair(s.id)
        return { ok: true, status: s.status, partial: verdict.partial || false, verdictSha256: verdict.verdictSha256 || store.verdictSha256Of(s) }
      }
      case 'waive': {
        // 共识门豁免（只有用户能做）：untilConsensus 场取消轮次上限后，未达全员一致时
        // 这里是出口——主席停车请裁决，用户选择「带缺口收口」。会议在进行中就把事由
        // 写进主席的主持目标并让它继续（主席据此落终局）；停着等人时由用户先答完问题。
        const s = need(store.get(String(payload.id || '')))
        if (['completed', 'cancelled'].includes(s.status)) throw new Error('本场已经结束，无需豁免')
        if (!s.config.untilConsensus) throw new Error('本场没有开启共识停机，无需豁免')
        if (!waiveConsensusFor(s, '用户豁免')) return { ok: true, already: true, status: s.status }
        if (s.status === 'running') triggerLoop(s.id, 'waive')
        return { ok: true, status: s.status }
      }
      case 'start': {
        const title = String(payload.title || '').trim()
        if (!title) throw new Error('议题不能为空')
        const rootSessionId = String(payload.rootSessionId || '').trim()
        if (rootSessionId) {
          const boundRoom = await roomByRoot(rootSessionId)
          if (boundRoom) {
            // 同室续议：根上那一场已经收口 → 不另建主席根，在本会场开承接场次（四席沿用）
            if (boundRoom.status === 'completed') {
              const continued = await continueSession(boundRoom, { ...payload, parentId: String(payload.parentId || '').trim() || boundRoom.id })
              return { session: continued, continued: true }
            }
            throw new Error('该 DSH 会话已经绑定议题「' + (boundRoom.title || boundRoom.id) + '」，不能重复建场')
          }
          const controller = dshService('sessionController')
          if (controller && typeof controller.resolveAgent === 'function') {
            let resolved = null
            try { resolved = await controller.resolveAgent(rootSessionId) } catch { resolved = null }
            if (!resolved?.agent) throw new Error('众神模式根会话不存在或无法恢复：' + rootSessionId)
          }
        }
        const requestedSeats = Array.isArray(payload.seats) && payload.seats.length
          ? payload.seats.map((s) => String(s)).filter((s) => seatDef(s))
          : ['codex', 'gaea', 'grok', 'zcode']
        const seats = [...new Set(requestedSeats)]
        if (!seats.length) seats.push('codex', 'gaea', 'grok', 'zcode')
        const requestedChair = String(payload.chairman || '').trim()
        const chairman = seats.includes(requestedChair) ? requestedChair : (seats.includes('gaea') ? 'gaea' : seats[0])
        const parentId = String(payload.parentId || '').trim()
        // 父场 ID 先校验/读取：非法 ID 必须在建档前失败，不能留下半建档案。
        const parentSnapshot = parentId ? store.get(parentId) : null
        const session = store.create({
          title,
          context: payload.context,
          successCriteria: payload.successCriteria,
          materials: Array.isArray(payload.materials) ? payload.materials.map((m) => ({ name: String(m?.name || '材料'), content: String(m?.content || '') })).filter((m) => m.content.trim()) : [],
          rounds: payload.rounds,
          seats,
          chairman,
          workspaceId: String(payload.workspaceId || '').trim(),
          workspaceTitle: String(payload.workspaceTitle || '').trim(),
          mode: payload.mode,
          path: payload.path,
          budgetMinutes: payload.budgetMinutes,
          pauseEachRound: payload.pauseEachRound,
          parentId,
          untilConsensus: payload.untilConsensus,
        })
        // 原生「众神模式」新会话：复用用户刚创建的空白 DSH Session 作为独立主席根 /
        // 主对话，而不是另建一张与界面脱节的根会话；所有席位（包括 Gaea）都是它的子席。
        if (rootSessionId) {
          session.dshRoom = {
            rootSessionId,
            rootPreset: 'pantheon',
            seats: {},
            createdAt: Date.now(),
            titleSynced: false,
          }
          session.rootSessionId = rootSessionId
          store.save(session)
          const controller = dshService('sessionController')
          if (controller && typeof controller.rename === 'function') {
            try {
              await controller.rename({ sessionId: rootSessionId, title: session.title })
              session.dshRoom.titleSynced = true
              store.save(session)
            } catch { /* 后续 ensureDshRoot / syncWorkspaceRooms 会再补标题 */ }
          }
          // 主席根的第一条真实轮次来自主持目标的目标回合（开跑时由上游 goal-round-driver
          // 投入，宿主不冒充用户给它发「会场已就绪」）；Gaea 等席位全部作为它的真实子席被派生。
          // 模型必须在目标回合之前钉：主席默认 DeepSeek 原生档（模型中心板块绑定
          // pantheon）；用户已经在聊的根尊重其现模型。
          try {
            const liveRoot = dshService('agents')?.get?.(rootSessionId)
            const rootAgent = liveRoot || (typeof controller?.resolveAgent === 'function' ? (await controller.resolveAgent(rootSessionId))?.agent : null)
            await pinChairModel(store.get(session.id), rootAgent)
            indexChairRoot(store.get(session.id), rootAgent)
          } catch { /* 钉不上不挡开议：引擎按现模型选驱动 */ }
        }
        // 续议承接（V4 ParentSessionID 语义）：父场 Verdict 与未闭合分歧注入本场简报
        carryParentContext(session, parentSnapshot)
        // 后端自驱编排（2026-12-18 拍板）：建档即开场（V4 Start 对应物）。名册有
        // 可用席位 → 给主席建立主持目标、自主开跑；全部不可用 → 停 briefing 如实警示（不伪造开跑）。
        await openMeeting(session, seats)
        return { session }
      }
      case 'cancel': {
        const s = need(store.get(String(payload.id || '')))
        if (s.status === 'completed') throw new Error('本场已经收口，不能再终止')
        if (s.status === 'cancelled') return { ok: true, already: true }
        running.get(s.id)?.abort()
        running.delete(s.id)
        s.status = 'cancelled'
        // 终止即放弃当前停车点；保留它们会让 cancelled 场既不能 answer/gate，
        // 又因 resume 的“先回答/先放行”检查而永远无法续跑。
        s.pendingQuestion = null
        s.gatePending = false
        delete s.gateReason
        s.error = ''
        s.live = {}
        store.save(s)
        // 主席的主持目标随终止而完成，正在跑的主席回合一并掐掉
        stopChair(s.id)
        return { ok: true }
      }
      case 'remove': {
        const id = String(payload.id || '')
        const victim = store.get(id)
        running.get(id)?.abort()
        running.delete(id)
        // 先完结主席目标再删档：否则主席会对着一场已删的会议继续投目标回合
        stopChair(id, { final: true })
        const removed = store.remove(id)
        // 删档必须留痕（2026-12-18：两场旧档无痕消失无从追责——宿主日志是唯一审计面）
        console.error('[gaea-pantheon] remove: id=' + id + ' title=' + String(victim?.title || '') + ' status=' + String(victim?.status || '') + ' removed=' + removed + ' at=' + new Date().toISOString())
        return { ok: removed }
      }
      case 'signoff': {
        const s = need(store.get(String(payload.id || '')))
        return { signoff: store.signoff(s, payload.note) }
      }
      case 'export': {
        const s = need(store.get(String(payload.id || '')))
        if (payload.format === 'json') return { json: s }
        return { markdown: store.renderResultMd(s) }
      }
      case 'note': {
        const s = need(store.get(String(payload.id || '')))
        const out = noteAdd(s, payload)
        const kind = String(payload.kind || '')
        // 答题/放行把场转回 running：宿主按事由重新点火主席（本轮待发言席或下一轮）。
        // 进行中的插话：引擎在跑就排进下一次唤醒（主席读到后点名），没在跑就点火。
        if (s.status === 'running' && ['answer', 'gate', 'note'].includes(kind)) triggerLoop(s.id, kind)
        return out
      }
      case 'probeSeat': {
        return { seat: await probeSeat(String(payload.id || '')) }
      }
      default:
        throw new Error('未知 endpoint: ' + String(endpoint))
    }
  }

  return {
    ID, ROUTE, dataRoot, store,
    setDshRuntime,
    dispatch,
    runSeat,
    recordContribution,
    noteAdd,
    probeAllSeats,
    completeVerdict,
    stopSignalOf,
    triggerLoop,
    nextWorkRoundOf,
    parseVerdictObject,
    chairDispatch, // pantheon_chair_dispatch 的宿主实现（主席主驱：同步等该席收声）
    chairSummary, // pantheon_chair_summary 的宿主实现（落档 + 下一步提示）
    dispatchConcurrencySafe, // 互盲轮的点名可并行（工具 isConcurrencySafe）
    dueSeatsOf, // 圆桌规则：本轮必须发言的在席席位
    unspokenSeatsOf, // 圆桌规则：本轮还没发言的在席席位
    stopChair, // 终止 / 删档：完结主席目标并掐掉在途回合
    armChairGoal, // 主席主驱点火：建立或恢复主席目标
    continueSession, // 同室续议（pantheon_session_continue / start 的宿主实现）
    closedHintOf, // 已结束场次被点名时的下一步指引
    roomByRoot, // 一个主席根的现行场次
    briefOf: (session, o) => assembleSeatPrompt(o),
  }
}

// ── 预设会话工具面（主席编排工具族） ──

const TEXT_OUTPUT = {
  schema: { type: 'object', properties: { text: { type: 'string' } }, additionalProperties: false },
  render: (_args, value) => [{ type: 'text', text: String(value.text) }],
}

const j = (v) => JSON.stringify(v, null, 2)

// 场次空校验（createService 与工具面共用）。
const need = (session) => {
  if (!session) throw new Error('场次不存在或已损坏')
  return session
}

function safeRegister(ctx, name, fn) {
  try {
    fn()
  } catch (e) {
    console.error('[gaea-pantheon] tool face: register ' + name + ' FAILED: ' + String((e && e.stack) || e))
  }
}

function registerTools(ctx) {
  const svc = serviceFor(ctx, false)
  const sessionOf = (id) => {
    const s = svc.store.get(String(id || '').trim())
    if (!s) throw new Error('场次不存在：' + id + '（用 pantheon_session_list 先取有效场次）')
    return s
  }

  ctx.tools.register(defineTool({
    name: 'pantheon_session_list',
    description: '众神殿场次列表。开议主持前用它定位本场（最新一场 running / briefing）；也用于核对各场概要。',
    parameters: {
      status: { type: 'string', description: '可选，按状态过滤：briefing（待开议）/running/waiting_input/completed/cancelled。不给则全列。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const rows = svc.store.list().filter((r) => !args.status || r.status === args.status)
      return { text: rows.length ? j(rows) : '（没有场次——请用户先在众神殿面板开议题）' }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_session_get',
    description: '读一场的完整档案：议题简报、议事设置、全部贡献（席位陈词全文 + 协议字段）、分歧台账、用户插话、待答问题、终局小结；附当前待办轮（suggestedNextRound）与 stop 停机信号（共识是否达成、剩余可执行核验、收口提示）。主持每个目标回合前、看某席陈词全文、拿不准局面时读。',
    parameters: { id: { type: 'string', description: '场次 ID（pan_…）' } },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = need(sessionOf(args.id))
      const round = Math.max(0, ...(s.contributions || []).map((c) => c.round || 0))
      const closed = ['completed', 'cancelled'].includes(s.status)
      const due = closed ? null : svc.nextWorkRoundOf(s)
      return { text: j({
        ...s,
        suggestedNextRound: due,
        dueSeats: closed ? [] : svc.dueSeatsOf(s, due),
        unspokenSeats: closed ? [] : svc.unspokenSeatsOf(s, due),
        stop: svc.stopSignalOf(s),
        chairReceipts: chairAssignmentReceipts(s, seatDisplayNameOf).filter((r) => r.round >= round - 1).map((r) => ({ ...r, statusLabel: receiptStatusLabel(r.status) })),
        ...(closed ? { closedHint: svc.closedHintOf(s) } : {}),
      }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_chair_dispatch',
    description: '主席点名：让一枚参会子席就本轮议题发言（本工具同步等它收声，返回陈词正文与协议信号）。圆桌规则（越界会被拒绝并说明下一步）：每轮名册里每个在席席位各发言一次、一轮一席一次；本轮小结之后才能点下一轮；圆桌接力的开场按发言顺序点名；互盲轮（独立开场第 1 轮 / 互盲驳论）各席隔离作答，可在同一条回复里一起点名并行收声。讨论轮的点名顺序与 guidance 由你定；没有轮次上限，何时收口由你判断。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', enum: ['gaea', 'codex', 'grok', 'zcode'], description: '要点名的参会席（小写 ID）。' },
      round: { type: 'number', description: '可选：轮次（1 起）。不给=当前待办轮（本轮未小结即本轮，已小结即下一轮）；传别的轮会被拒绝。' },
      phase: { type: 'string', enum: ['opening', 'discussion'], description: '可选：opening=开场陈述（第 1 轮）；discussion=讨论轮。不给按轮次默认。' },
      guidance: { type: 'string', description: '可选：你给该席的定向指令（回应哪条台账/哪个贡献 ID、补什么证据），一句话。' },
      fresh: { type: 'boolean', description: '可选：true=不续接该席的引擎会话，全新开会（该席本轮失败缺席后再试时用）。' },
    },
    output: TEXT_OUTPUT,
    // 互盲轮的点名可并行：各席按轮现算互盲视图，谁先收声不改变其他席位的提示词
    isConcurrencySafe: (args) => svc.dispatchConcurrencySafe(String(args?.id || '')),
    execute: async (args) => {
      const s = sessionOf(args.id)
      if (args.phase === 'moderation' || args.phase === 'verdict') throw new Error('轮间小结/终局由主席自己完成（pantheon_chair_summary / pantheon_chair_verdict），不能派给任何子席')
      return { text: j(await svc.chairDispatch(s, args)) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_chair_summary',
    description: '主席落轮间小结：把你写的本轮小结（三段 + <pantheon-chair> 信封）落档为 chairman 贡献，返回停机信号与下一步提示。圆桌规则：本轮在席席位全部收声后才能落小结（还有席位没发言会被拒绝并列出缺谁）；同一轮不要重复落档。小结格式：\n\n' + MODERATION_FORMAT,
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      round: { type: 'number', description: '可选：轮次（1 起）。不给=当前待小结的轮。' },
      content: { type: 'string', description: '小结全文（三段 + 末尾的 <pantheon-chair> 信封）。' },
      usage: { type: 'object', additionalProperties: true, description: '可选：主席本轮账目 {steps,inputTokens,cacheReadTokens,outputTokens}。' },
      gate: { type: 'boolean', description: '可选：true=落档后进入轮间停车（pauseEachRound 场次），等用户放行再继续；不给则按场次配置默认。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      return { text: j(svc.chairSummary(s, args)) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_chair_brief',
    description: '主席专属：按 Host 同一契约为任一参会子席（Gaea/Codex/Grok/ZCode）组装 opening/discussion 任务书全文（只生成文本、不派活）。想先看该席将拿到什么上下文再点名时使用；不用于主席自己的轮间小结/终局。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', enum: ['gaea', 'codex', 'grok', 'zcode'], description: '要派活的参会子席（含 Gaea 子席）。' },
      round: { type: 'number', description: '轮次。' },
      phase: { type: 'string', enum: ['opening', 'discussion'], description: '子席陈词阶段：opening / discussion。' },
      guidance: { type: 'string', description: '可选：主席定向指令。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      if (args.phase === 'moderation' || args.phase === 'verdict') throw new Error('轮间小结/终局由独立主席亲自完成，不生成子席任务书')
      const def = seatDef(args.seat)
      if (!def) throw new Error('未知参会子席：' + String(args.seat || ''))
      const seats = s.config.seats
      if (!seats.includes(def.id)) throw new Error('席位不在本场名册：' + def.id)
      const prompt = assembleSeatPrompt({
        seat: def, session: s, round: Math.max(1, Math.round(Number(args.round) || 1)),
        phase: args.phase === 'opening' ? 'opening' : 'discussion',
        position: Math.max(seats.indexOf(def.id), 0) + 1, total: seats.length,
        guidance: args.guidance,
        archiveDir: svc.store.archiveDirOf(s.id),
        historyMode: 'gradient',
        independentChair: true,
      })
      return { text: prompt }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_note_add',
    description: '登记用户输入进场次：kind=note 插话（用户对议事的直接评论，下一轮全体可见、必须回应）；kind=answer 回答席位的 NEEDS INPUT（登记后会话回到 running，继续点名）；kind=ask 用户点名向某席提问（targetSeat 给席位 id，该席下一轮第一段必须回答）；kind=gate 决策门放行（pauseEachRound 场次轮间停车后，用户说「继续/放行」时登记，会话回到 running）。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      text: { type: 'string', description: '用户原话（尽量照录，不加工）。' },
      kind: { type: 'string', enum: ['note', 'answer', 'ask', 'gate'], description: 'note=插话；answer=回答 NEEDS INPUT；ask=点名提问；gate=决策门放行。' },
      targetSeat: { type: 'string', description: '仅 kind=ask：被点名席位 id（codex/gaea/grok/zcode）。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const out = svc.noteAdd(s, args)
      // 答题/放行/进行中的插话：把事由写进主席的主持目标并恢复它，主席接着主持
      if (s.status === 'running' && ['answer', 'gate', 'note'].includes(String(args.kind || ''))) svc.triggerLoop(s.id, String(args.kind))
      return { text: j({ ok: true, ...out, status: s.status }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_ledger_set',
    description: '更新分歧台账条目状态：resolved=提出者已撤回（须翻转举证——引用贡献 ID/证据）；dissent=讨论结束仍保留（合法终态，收口不等于消灭分歧）；open=重开。回应质疑后把 verdict 一并写入。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      issueId: { type: 'string', description: '台账条目 ID（issue-…）' },
      status: { type: 'string', enum: ['open', 'resolved', 'dissent'], description: '目标状态。' },
      responseVerdict: { type: 'string', enum: ['accept', 'partial', 'reject'], description: '可选：回应结论。' },
      reason: { type: 'string', description: '可选：状态变更依据（引用贡献 ID/证据）。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const issue = s.issues.find((i) => i.id === String(args.issueId || '').trim())
      if (!issue) throw new Error('台账条目不存在：' + args.issueId)
      issue.status = String(args.status || 'open')
      if (args.responseVerdict) issue.responseVerdict = normalizeResponseVerdict(args.responseVerdict) || undefined
      if (args.reason) issue.resolutionEvidence = String(args.reason)
      if (issue.status !== 'open') issue.resolvedAt = Date.now()
      svc.store.save(s)
      return { text: j({ ok: true, issue }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_chair_verdict',
    description: '主席收口：落终局小结并闭合场次（只允许主席本人，子席不得调用）。没有轮次上限——你判断该结束时调用：全员共识且无阻塞分歧、成功标准已逐条回应、或继续讨论已无新证据与新核验动作（在小结里说明理由）。前置：最新一轮先有主席小结（没有会被拒绝）；分歧台账每条都有去向（resolved/dissent/needs_verification 写进对应字段）；成功标准逐条核对进 coverage。本场开启 untilConsensus 而未达全员一致时会被共识门拒绝——继续讨论，或以 needs-input 停车请用户裁决；用户豁免后才能带缺口收口。\n\n' + VERDICT_SCHEMA_HINT,
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      verdict: {
        type: 'object',
        additionalProperties: true,
        description: '终局小结对象，字段与本工具描述尾部的 VERDICT schema 一致：summary/recommendation 必填字符串；conditions/disagreements/risks/evidenceNotes 为字符串数组；coverage=[{criterion,status(addressed|partial|unaddressed),note}]；issueReviews=[{issueId,outcome(resolved|retain|user_decision|needs_verification),reason,evidence}]；proposedActions=[{id,action,rationale,dependsOn,acceptanceEvidence,suggestedOwner,risk}]。',
      },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      // 圆桌规则：先小结再收口——最新有发言的轮必须有主席小结
      const last = Math.max(0, ...(s.contributions || []).map((c) => c.round || 0))
      if (last > 0 && !(s.contributions || []).some((c) => c.round === last && c.phase === 'moderation')) {
        const missing = svc.unspokenSeatsOf(s, last)
        throw new Error('第 ' + last + ' 轮还没有主席小结，不能直接收口：' + (missing.length ? '本轮还有席位没发言（' + missing.join('、') + '），先点名' : '在席席位已全部收声') + '，用 pantheon_chair_summary 落本轮小结后再用 pantheon_chair_verdict 收口')
      }
      const verdict = svc.completeVerdict(s, args.verdict || {})
      return { text: j({ ok: true, status: s.status, partial: verdict.partial || false, dissentConverted: verdict.dissentConverted || 0, verdictSha256: verdict.verdictSha256 || svc.store.verdictSha256Of(s) }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_seats',
    description: '探针：四席可用性（引擎在不在、鉴权通不通；不发模型请求）。开议前核对名册用；席位不可用时如实告知用户——名册在开议题时定，议事中没有撤席动作，缺席按「缺席未发言」如实记（见技能 pantheon-chair）。',
    parameters: {},
    output: TEXT_OUTPUT,
    execute: async () => ({ text: j(await svc.probeAllSeats()) }),
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_session_continue',
    description: '同室续议：某一场已收口后，用户要在本场结论的基础上接着议论下一个问题时使用。在本会场开一场承接本场的新场次——主席根与四席的席位会话都不变（各席此前的发言与取证都还在，可直接引用），父场的终局结论与未闭合分歧自动带进新场，轮次从第 1 轮重新起算，之后照常用 pantheon_session_get / pantheon_chair_dispatch / pantheon_chair_summary / pantheon_chair_verdict 主持到收口。只在用户明确要各席接着论证新问题时调用；用户只是询问本场结论、或要你个人解答时直接回答，不要开续议。',
    parameters: {
      id: { type: 'string', description: '要承接的已收口场次 ID（pan_…）。' },
      title: { type: 'string', description: '新议题，一句话（本场新议题的标题）。' },
      context: { type: 'string', description: '新议题的背景：用户的原话（尽量照录）与必要的限定。' },
      successCriteria: { type: 'string', description: '可选：新议题的成功标准（讨论到什么程度算有结论）。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const parent = sessionOf(args.id)
      const session = await svc.continueSession(parent, args)
      const current = svc.store.get(session.id) || session
      return { text: j({
        ok: true, id: current.id, parentId: parent.id, title: current.title, status: current.status,
        seats: current.config.seats, continuedFrom: parent.id,
        warnings: current.warnings || [],
        hint: current.status === 'running'
          ? '续议场次已开场。现在就结束本次回复，向用户说一句「已开续议，四席开始论证」即可；之后由你的主持目标自动续跑——每个目标回合读档案（本场 ID ' + current.id + '）、点名、小结，收口后把结论在主对话里答给用户。不要在本次回复里接着点名。'
          : '续议场次已建档但没有开跑（见 warnings）：把原因如实告诉用户，席位可用后在议事面板点「开始」。',
      }) }
    },
  }))

  return svc
}

// ── 根级面板 RPC 面 ──

function registerRpc(ctx) {
  const svc = serviceFor(ctx)
  const wire = (connection) => {
    if (typeof connection?.fetch?.register !== 'function') return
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
          const value = await svc.dispatch(String(body.endpoint || ''), body.payload || {})
          return new Response(JSON.stringify({ ok: true, value }), { headers: { 'content-type': 'application/json' } })
        } catch (e) {
          return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: String((e && e.message) || e) } }), { headers: { 'content-type': 'application/json' } })
        }
      },
    })
  }
  ctx.effect(() => {
    const connection = ctx.get?.('connection')
    if (connection) wire(connection)
  }, ID + ': rpc')
  // connection 晚于本插件激活：ctx.inject 挂（gaea-memory 同款）
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? (typeof cctx.get === 'function' ? cctx.get('connection') : undefined)
    if (connection) wire(connection)
  })
}

// inject 收空：双作用域激活（根级面板 + 预设会话工具面），各自面内懒 inject，
// 对侧作用域恒 pending、零副作用（gaea-dream 同款）。
export const inject = []

export function apply(ctx, config) {
  if (config && config.face === 'tool') {
    // 预设会话工具面：注册 pantheon_* 工具族（主席编排用）。
    ctx.inject(['tools'], (cctx) => {
      registerTools(cctx)
    })
    return
  }
  // 根级面板面（缺省）：RPC + 档案。
  ctx.effect(() => registerRpc(ctx), ID + ': panel rpc')
}
