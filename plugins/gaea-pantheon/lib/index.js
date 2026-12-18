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
// 编排口径（2026-12-18 拍板改版）：**宿主自驱编排**（V4 manager.go run() 对应物）——
// 循环活在代码里：建档即开跑，宿主按名册轮换逐席程序化点名（runSeat→runner spawn），
// 收陈词、解析协议行、开台账，主席小结=带 moderation 提示词的一次席位调用，停机
// 判据族（轮次上限/共识/墙钟预算/主席终局信号）由宿主裁决，收口跑终局汇总（verdict
// 提示词 + JSON 解析，失败回落人工整理草稿）。没有「主席会话」这个东西——模型驱动
// 主席（2026-12-16 首版）需要建会话+派首发消息才能动，开场链三道接缝断一处即死
// （2026-12-18 真机实证），弃用。gaea 席与 codex/grok/zcode 同形走 `dsh headless`
// CLI 通道。语义层蒸馏自 V4 internal/pantheon；pantheon_* 工具面保留为旧场兼容
// （主 V5 不再挂 preset-pantheon 预设行，工具面不激活）。
//
// 停机与审批：席位 NEEDS INPUT 由协议解析捕获（会话转 waiting_input，主席转呈
// 用户）；审批走 DSH 原生机制。V4 的宿主级决策门/互盲强制不做（模型驱动近似）。

import path from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { openStore } from './pantheon/store.js'
import { extractProtocol, residualBlocks, normalizeResponseVerdict, parseChairEnvelope, parseChairDecision, parseChairAlignment, consecutiveDriftRounds, chairPullBackNotice, filterChairAssignments, duplicatedAssignmentWarning, CHAIR_DRIFT_PULLBACK_THRESHOLD, chairAssignmentReceipts, receiptStatusLabel, roundReachedConsensus, consensusShortfallWarning, didCheck, chairInstructionFor } from './pantheon/protocol.js'
import { runSeatRound } from './pantheon/runner.js'
import { probeAllSeats, probeSeat, seatDef } from './pantheon/seats.js'
import { assembleSeatPrompt, assembleChairPrompt, assembleVerdictPrompt, MODERATION_FORMAT, VERDICT_SCHEMA_HINT } from './pantheon/brief.js'

export const name = 'gaea-pantheon'

const ID = 'gaea-pantheon'
const ROUTE = '/api/gaea-pantheon'

// 进程级单例：根级面与预设面同进程共享（gaea-dream 作业位同思路）。
const services = new Map()

function serviceFor(ctx) {
  const home = String(process.env.DSH_HOME || '').trim()
  if (!home) throw new Error('DSH_HOME 未设置：众神殿档案没有落点')
  if (services.has(home)) return services.get(home)
  const svc = createService({ home })
  services.set(home, svc)
  return svc
}

/**
 * 众神殿服务：档案 + 席位执行 + 自驱编排循环 + 台账/停机语义。测试可直连
 * createService 并经 inject 注入假 runner/探针（V4 NewManager(root, runner, emit)
 * 同款缝——循环测试不 spawn 真 CLI）。
 */
export function createService({ home, inject = {} }) {
  const runSeatRoundImpl = inject.runSeatRound || runSeatRound
  const probeAllSeatsImpl = inject.probeAllSeats || probeAllSeats
  const dataRoot = path.join(home, 'storages', 'gaea-pantheon')
  const store = openStore(dataRoot)
  const running = new Map() // sessionId → AbortController（面板终止用）

  // 中断恢复（V4 RecoverInterrupted 对应物）：宿主重启后，内存里没有活循环的
  // running 场落 interrupted——不伪造失败（没人说它输了，只是没人看见收声），
  // 发言保留，可经 resume 续跑。waiting_input 是「停着等人」，原样保留。
  try {
    for (const row of store.list()) {
      if (row.status !== 'running') continue
      const s = store.get(row.id)
      if (!s) continue
      s.status = 'interrupted'
      s.error = '宿主重启中断：未观测到收声，已保留此前发言，可 resume 续跑'
      s.warnings = [...(s.warnings || []), s.error].slice(-40)
      store.save(s)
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

  function recordContribution(session, o) {
    const seatId = String(o.seatId || '').trim() || 'unknown'
    const def = seatDef(seatId)
    const round = Math.max(1, Math.round(Number(o.round) || 1))
    const phase = ['opening', 'discussion', 'moderation'].includes(o.phase) ? o.phase : 'discussion'
    const chairId = String(session.config?.chairman || '').trim()
    const chairDef = chairId ? seatDef(chairId) : null
    const seatName = seatId === 'chairman'
      ? (phase === 'moderation' && chairDef ? chairDef.name + ' · 主席' : '主席')
      : (def?.name || seatId)
    const raw = String(o.content || '')
    if (!raw.trim()) throw new Error('贡献正文为空')
    const { protocol, cleaned } = extractProtocol(raw)
    const seq = store.nextSeq(session, seatId, round)
    const contribution = {
      id: store.newContributionId(session, seatId, round, seq),
      phase, round, seatId, seatName,
      chairmanSeat: phase === 'moderation' ? chairId : undefined,
      content: cleaned || raw.trim(),
      protocol,
      createdAt: Date.now(),
      usage: o.usage || null,
      engineSessionId: o.engineSessionId || '',
      durationMs: o.durationMs || 0,
      error: o.error || '',
    }
    session.contributions.push(contribution)
    // 发言全文归档（V4 transcript.go 对应物）：提示词里的「全文见文件 <路径>」
    // 是真路径，席位用文件工具回读原文（转述纪律的幻觉防线）。
    contribution.archiveFile = store.archiveContribution(session, contribution) || ''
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
    const def = seatDef(seatId)
    if (!def) throw new Error('未知席位：' + seatId)
    if (!session.config.seats.includes(seatId)) throw new Error('席位 ' + seatId + ' 不在本场名册（' + session.config.seats.join('/') + '）')
    const round = Math.max(1, Math.round(Number(o.round) || 1))
    const phase = ['opening', 'discussion', 'moderation'].includes(o.phase) ? o.phase : 'discussion'
    const asChair = phase === 'moderation'
    const configuredChair = String(session.config.chairman || '').trim()
    if (asChair && (!configuredChair || seatId !== configuredChair)) {
      throw new Error('本场主席是 ' + (configuredChair || '未配置') + '，不能由 ' + seatId + ' 代写轮间小结')
    }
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
    if (['completed', 'cancelled'].includes(session.status)) throw new Error('本场已结束（' + session.status + '），不能再点名')
    if (session.status === 'paused') throw new Error('本场在轮间停车（决策门待放行）：请用户在面板点「放行下一轮」或说「继续」，由用户经 note kind=gate 放行后再点名')
    session.status = 'running'
    delete session.pendingQuestion
    session.live[seatId] = { startedAt: Date.now(), buffer: '' }
    store.save(session)
    const externalSignal = o.signal && typeof o.signal.aborted === 'boolean' ? o.signal : null
    const abort = externalSignal ? { signal: externalSignal } : new AbortController()
    if (!externalSignal) running.set(session.id, abort)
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
        onDelta: (live) => {
          const liveSession = store.get(session.id)
          if (!liveSession) return
          liveSession.live[seatId] = { startedAt: liveSession.live[seatId]?.startedAt || Date.now(), buffer: String(live.deltaReassembly || '').slice(-6000) }
          store.saveThrottled(liveSession)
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
          const liveSession = store.get(session.id)
          if (liveSession) {
            liveSession.warnings = [...(liveSession.warnings || []), seatNameOf(def) + ' 瞬时失败，自动重试一次（' + (result.error || '') + '）'].slice(-40)
            store.save(liveSession)
          }
          result = await runOnce()
        }
      }
      if (!result.ok) {
        const liveSession = store.get(session.id)
        if (liveSession) {
          // V4 dropEngineSessionWithoutOutput：引擎报错且零正文——续接会话可能
          // 已损坏，丢掉 ID 下一轮新建（代价一次冷启动），不让整场卡同一面墙。
          if (resumeId && !result.text && result.engineSessionId === '' && !abort.signal.aborted) {
            delete liveSession.seatSessions[seatId]
            liveSession.warnings = [...(liveSession.warnings || []), seatNameOf(def) + ' 调用失败且无输出，已丢弃续接会话 ' + resumeId.slice(0, 14) + '…（下轮新建）'].slice(-40)
          }
          delete liveSession.live[seatId]
          store.save(liveSession)
        }
        throw new Error('席位执行失败：' + (result.error || '未知原因'))
      }
      const current = store.get(session.id)
      if (!current) throw new Error('场次档案在执行中被删除')
      const contribution = recordContribution(current, {
        seatId: asChair ? 'chairman' : seatId, round, phase,
        content: result.text,
        usage: result.usage,
        engineSessionId: result.engineSessionId || resumeId,
        durationMs: result.durationMs,
        envelope: o.verdict ? false : undefined,
        gate: o.verdict ? false : o.gate,
      })
      if (asChair && (result.engineSessionId || resumeId)) current.seatSessions[seatId] = result.engineSessionId || resumeId
      if (asChair) delete current.live[seatId]
      // 席位 NEEDS INPUT 落档会把会话转 waiting_input——不许盖掉（2026-12-17 冒烟
      // 抓到的真 bug：此前 CLI 席的停车从未真正生效，只有 pantheon_record 路径没这问题）。
      if (!['waiting_input', 'paused'].includes(current.status)) current.status = 'running'
      store.save(current)
      return { contribution, stop: stopSignalOf(current, seats) }
    } finally {
      if (!externalSignal) running.delete(session.id)
    }
  }

  const seatNameOf = (def) => def?.name || def?.id || '席位'

  /** 终局收口（共识门共用）：untilConsensus 场未达一致且未到轮次上限 → 拒绝；
   * 到上限放行但带 shortfall 警示并标 Partial；落档后 open 台账转 dissent。 */
  function completeVerdict(s, verdict = {}) {
    let partial = false
    if (s.config.untilConsensus && !s.config.untilConsensusWaived) {
      const roster = s.config.seats
      const round = Math.max(0, ...(s.contributions || []).map((c) => c.round || 0))
      const roundCs = (s.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation')
      if (!roundReachedConsensus(roundCs, roster.length)) {
        if (round < (s.config.rounds || 0)) {
          const did = didCheck(s, s.didConsumed || {})
          throw new Error('本场开启 untilConsensus 但未达全员一致（第 ' + round + ' 轮，轮次上限 ' + s.config.rounds + '）：继续讨论' + (did.allow ? '——仍有 ' + did.keys.length + ' 个可执行核验动作（' + did.labels.join('、') + '）' : '——无新核验动作，可给裁决建议或用户决策选项') + '。轮次用尽后再落 verdict 会放行并带缺口警示。')
        }
        partial = true
        s.warnings = [...(s.warnings || []), consensusShortfallWarning(s.config.rounds, roster, s, round)].slice(-40)
        store.save(s)
      }
    }
    const stored = store.completeWithVerdict(s, { ...verdict, partial: Boolean(verdict.partial) || partial })
    // 结案终态（V4 V2 P1）：open 台账转 dissent——收口不等于消灭分歧
    let dissentConverted = 0
    for (const issue of s.issues || []) {
      if (issue.status === 'open') {
        issue.status = 'dissent'
        issue.blocking = true
        issue.disposition = '讨论结束仍保留'
        dissentConverted++
      }
    }
    if (dissentConverted) store.save(s)
    return { ...stored, partial: stored.partial || partial, dissentConverted }
  }

  /** 停机判据信号（V4 共识门/DID 对应物）：给主席的诚实信号——继续还是收口。 */
  function stopSignalOf(session, seats) {
    const roster = seats || session.config.seats || []
    const round = Math.max(0, ...(session.contributions || []).map((c) => c.round || 0))
    const roundCs = (session.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation')
    const consensusReached = roundReachedConsensus(roundCs, roster.length)
    const did = didCheck(session, session.didConsumed || {})
    const untilConsensus = Boolean(session.config.untilConsensus)
    return {
      round,
      untilConsensus,
      consensusReached,
      didRemaining: did.keys.length,
      didLabels: did.labels,
      hint: untilConsensus
        ? (consensusReached
          ? '全员共识达成且无剩余分歧——可落终局小结（pantheon_verdict）'
          : (did.allow
            ? '未达全员一致；存在 ' + did.keys.length + ' 个未消费的可执行核验动作（' + did.labels.join('、') + '）——继续讨论有依据'
            : '未达全员一致；且没有新的可执行核验动作（重复核验不算继续讨论的理由）——建议给收口动议或落终局小结（未到轮次上限时 verdict 会被拒，见 shortfall）'))
        : '本场未开启 untilConsensus：按轮次预算推进，主席按分歧台账与收口判据自主裁量',
    }
  }

  // ── 宿主自驱编排循环（2026-12-18 拍板；V4 manager.go run 对应物）──
  //
  // 循环活在代码里：建档即开跑。每轮＝按名册轮换点名待发言席 → 全收声后主席小结
  // （moderation 相，走 moderation 提示词）→ 停机判据族（轮次上限/共识/墙钟预算/
  // 主席终局信号）→ 收口（终局汇总 + verdict 共识门终裁）。停车点：决策门（paused）、
  // 席位 NEEDS INPUT（waiting_input）、用户终止（cancelled）、全席失败（failed）——
  // 宁可停着，也不伪造活性。门放行/答题后由 dispatch 重新点火，按 pending 席续跑。

  const PARKED_STATUSES = ['paused', 'waiting_input', 'cancelled', 'completed', 'failed']
  const loopLocks = new Set() // 防重入：同一场循环已在跑就不重复点火

  const rotateOrder = (ids, n) => {
    const a = [...ids]
    if (!a.length) return a
    const k = ((n % a.length) + a.length) % a.length
    return [...a.slice(k), ...a.slice(0, k)]
  }

  const pendingSeatsOf = (s, round) => {
    const done = new Set((s.contributions || []).filter((c) => c.round === round && c.phase !== 'moderation').map((c) => c.seatId))
    return (s.config.seats || []).filter((id) => !done.has(id))
  }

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

  /** 席位点名兜错：失败→缺席警示入档（不静默、不伪造），被终止→静默返回。 */
  async function seatOnceQuietly(sessionId, o, signal) {
    try {
      await runSeat(store.get(sessionId), { ...o, signal })
      return true
    } catch (e) {
      if (signal && signal.aborted) return false
      const cur = store.get(sessionId)
      if (cur && !['cancelled', 'completed', 'failed'].includes(cur.status)) {
        cur.warnings = [...(cur.warnings || []), seatNameOf(seatDef(String(o.seat))) + ' 第 ' + o.round + ' 轮执行失败缺席：' + String((e && e.message) || e)].slice(-40)
        store.save(cur)
      }
      return false
    }
  }

  /** 点火（fire-and-forget）：start 建档 / resume 续跑 / 门放行 / 答题四个入口共用。 */
  function triggerLoop(sessionId) {
    if (loopLocks.has(sessionId)) return
    loopLocks.add(sessionId)
    const abort = new AbortController()
    running.set(sessionId, abort)
    void (async () => {
      try {
        await driveLoop(sessionId, abort.signal)
      } catch (e) {
        // 循环骨架自身异常：如实落 failed（席位级失败已在 seatOnceQuietly 兜掉）
        const cur = store.get(sessionId)
        if (cur && !['cancelled', 'completed', 'failed', 'paused', 'waiting_input'].includes(cur.status)) {
          cur.status = 'failed'
          cur.error = '编排循环异常：' + String((e && e.stack) || e)
          cur.warnings = [...(cur.warnings || []), cur.error].slice(-40)
          store.save(cur)
        }
      } finally {
        loopLocks.delete(sessionId)
        if (running.get(sessionId) === abort) running.delete(sessionId)
      }
    })()
  }

  async function driveLoop(sessionId, signal) {
    for (;;) {
      const s = store.get(sessionId)
      if (!s) return
      if (PARKED_STATUSES.includes(s.status)) return
      const round = nextWorkRoundOf(s)
      if (round > (Number(s.config.rounds) || 0)) return void (await closeOut(s, signal, { reason: 'rounds' }))
      if (budgetExhaustedOf(s)) return void (await closeOut(s, signal, { reason: 'budget' }))
      const phase = round === 1 ? 'opening' : 'discussion'
      const pending = pendingSeatsOf(s, round)
      const order = rotateOrder(s.config.seats, round - 1).filter((id) => pending.includes(id))
      if (!order.length) {
        // 本轮席位全有贡献但主席小结缺位（主席配置损坏等）——兜底收口防死循环
        return void (await closeOut(s, signal, { reason: 'stalled' }))
      }
      const cur0 = store.get(sessionId)
      cur0.currentRound = round
      store.save(cur0)
      // 独立开场第 1 轮并行、互盲全轮并行（V4 parallelRound 同款判据）；其余串行。
      const parallel = order.length > 1 && (s.config.path === 'blind' || (round === 1 && s.config.path === 'independent'))
      if (parallel) {
        await Promise.all(order.map((id) => seatOnceQuietly(sessionId, { seat: id, round, phase }, signal)))
      } else {
        for (const id of order) {
          await seatOnceQuietly(sessionId, { seat: id, round, phase }, signal)
          const mid = store.get(sessionId)
          if (!mid || PARKED_STATUSES.includes(mid.status)) return
        }
      }
      const after = store.get(sessionId)
      if (!after || PARKED_STATUSES.includes(after.status)) return
      if (!(after.contributions || []).some((c) => c.round === round && c.phase !== 'moderation')) {
        after.status = 'failed'
        after.error = '第 ' + round + ' 轮全部席位执行失败（详见警告）'
        store.save(after)
        return
      }
      // 主席小结（配置了主席才跑；决策门/信封/停机信号都在小结相触发）
      const chair = String(after.config.chairman || '').trim()
      if (chair && seatDef(chair) && (after.config.seats || []).includes(chair)) {
        // 末轮小结不停车（门只停轮之间——末轮放行进收口是多余一道门，V4 同款语义）
        const lastRound = round >= (Number(after.config.rounds) || 0)
        await seatOnceQuietly(sessionId, { seat: chair, round, phase: 'moderation', gate: lastRound ? false : undefined }, signal)
        const mid2 = store.get(sessionId)
        if (!mid2 || (PARKED_STATUSES.includes(mid2.status) && !lastRound)) return
      }
      // 停机判据族：共识达成 / 主席终局信号 completed → 收口（verdict 共识门终裁）
      const cur = store.get(sessionId)
      if (!cur || PARKED_STATUSES.includes(cur.status)) return
      const stop = stopSignalOf(cur)
      const mods = (cur.contributions || []).filter((c) => c.phase === 'moderation' && c.round === round)
      const chairCompleted = mods.length > 0 && mods[mods.length - 1].chairDecision?.status === 'completed'
      if (stop.consensusReached) return void (await closeOut(cur, signal, { reason: 'consensus' }))
      if (chairCompleted) return void (await closeOut(cur, signal, { reason: 'chair' }))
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
    rounds: '轮次上限已到',
    budget: '墙钟预算耗尽（已用 ≥90%）',
    consensus: '全员共识达成且无阻塞剩余分歧',
    chair: '主席判定可收口',
    stalled: '本轮无可点名席位（主席小结缺位兜底）',
  }

  async function closeOut(s, signal, { reason = '' } = {}) {
    const label = CLOSE_REASON_LABEL[reason] || String(reason || '收口')
    // 预算强收的 untilConsensus 场：豁免共识门强制收口（如实警示；completeVerdict 会标 Partial）
    if (reason === 'budget' && s.config.untilConsensus && !s.config.untilConsensusWaived) {
      const w = store.get(s.id)
      if (w && !['cancelled', 'completed'].includes(w.status)) {
        w.config.untilConsensusWaived = true
        w.warnings = [...(w.warnings || []), label + '——untilConsensus 未达全员一致，宿主豁免共识门强制收口（本场标记 Partial）'].slice(-40)
        store.save(w)
      }
    }
    const cur = store.get(s.id)
    if (!cur || ['cancelled', 'completed'].includes(cur.status)) return
    // 收口原因必须入档（不静默）：用户在档案里能看到这场为什么停
    cur.warnings = [...(cur.warnings || []), '收口（' + label + '）：进入终局汇总'].slice(-40)
    store.save(cur)
    const roster = cur.config.seats || []
    const chairId = String(cur.config.chairman || '').trim() || roster[0] || ''
    const chairDef = seatDef(chairId)
    let verdict = null
    let parsed = null
    if (chairDef) {
      try {
        const stop = stopSignalOf(cur)
        const r = await runSeat(store.get(cur.id), {
          seat: chairId, round: Math.max(1, roundOf(cur)), phase: 'moderation', verdict: true, signal,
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
      // untilConsensus 共识门拒（主席信号早于共识且未到上限）：如实记警告，回循环继续
      const w = store.get(s.id)
      if (w && !['cancelled', 'completed', 'failed'].includes(w.status)) {
        w.warnings = [...(w.warnings || []), '收口被共识门拒绝（' + label + '）：' + String((e && e.message) || e)].slice(-40)
        store.save(w)
      }
    }
  }

  // ── 用户输入（插话 / 回答 NEEDS INPUT）──

  function noteAdd(session, o) {
    const text = String(o.text || '').trim()
    if (!text) throw new Error('插话/回答内容为空')
    const kind = ['answer', 'gate', 'ask'].includes(o.kind) ? o.kind : 'note'
    const id = store.newNoteId(session)
    session.notes.push({ id, kind, text, targetSeat: kind === 'ask' ? String(o.targetSeat || '').trim() : '', createdAt: Date.now(), deliveredRound: session.currentRound || roundOf(session) })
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
      if (session.status === 'paused') session.status = 'running'
    }
    store.save(session)
    return { id, kind }
  }

  // ── RPC 面（面板） ──

  async function dispatch(endpoint, payload = {}) {
    switch (endpoint) {
      case 'inventory': {
        store.flushAll()
        const [sessions, seats] = await Promise.all([store.list(), probeSeatsCached()])
        return { dataRoot, sessions, seats }
      }
      case 'get': {
        const s = need(store.get(String(payload.id || '')))
        return {
          session: s,
          suggestedNextRound: roundOf(s) + 1,
          stop: stopSignalOf(s),
          chairReceipts: chairAssignmentReceipts(s).filter((r) => r.round >= roundOf(s) - 1).map((r) => ({ ...r, statusLabel: receiptStatusLabel(r.status) })),
        }
      }
      case 'resume': {
        // 中断续跑（V4 Resume 对应物）：interrupted/failed/cancelled → running，
        // 发言保留； chairman 经 session_list/get 取件后从 suggestedNextRound 继续。
        // 未答问题与未处理门不是中断，是「在等人」：resume 不替人解开。
        const s = need(store.get(String(payload.id || '')))
        if (s.status === 'running') throw new Error('讨论已在进行中')
        if (s.status === 'completed') throw new Error('讨论已完成；续议请开新场并带 parentId')
        if ((s.pendingQuestion)) throw new Error('还有未回答的问题，请先回答再续跑')
        if (s.gatePending) throw new Error('有一道决策门没被处理，请先放行')
        const resumeFrom = s.status
        s.status = 'running'
        s.error = ''
        s.warnings = [...(s.warnings || []), resumeFrom === 'briefing'
          ? '开场：宿主自驱编排开跑，各席按名册顺序开始（待发言席续点名）'
          : '从中断处恢复：保留 ' + (s.contributions || []).length + ' 条发言，从待续点继续'].slice(-40)
        store.save(s)
        triggerLoop(s.id)
        return { ok: true, session: s, suggestedNextRound: nextWorkRoundOf(s) }
      }
      case 'complete': {
        // 用户手动收口（面板/对话「收口」）：与 pantheon_verdict 同一道共识门。
        const s = need(store.get(String(payload.id || '')))
        const verdict = completeVerdict(s, payload.verdict || {})
        return { ok: true, status: s.status, partial: verdict.partial || false, verdictSha256: verdict.verdictSha256 || store.verdictSha256Of(s) }
      }
      case 'start': {
        const title = String(payload.title || '').trim()
        if (!title) throw new Error('议题不能为空')
        const requestedSeats = Array.isArray(payload.seats) && payload.seats.length
          ? payload.seats.map((s) => String(s)).filter((s) => seatDef(s))
          : ['codex', 'gaea', 'grok', 'zcode']
        const seats = [...new Set(requestedSeats)]
        if (!seats.length) seats.push('codex', 'gaea', 'grok', 'zcode')
        const requestedChair = String(payload.chairman || '').trim()
        const chairman = seats.includes(requestedChair) ? requestedChair : (seats.includes('codex') ? 'codex' : seats[0])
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
          parentId: payload.parentId,
          untilConsensus: payload.untilConsensus,
        })
        // 续议承接（V4 ParentSessionID 语义）：父场 Verdict 与未闭合分歧注入本场简报，
        // 口径照 V4——承接以摘要为准，不冒充继承全文。
        if (session.parentId) {
          const parent = store.get(String(session.parentId))
          if (parent) {
            const parts = []
            if (parent.verdict) {
              parts.push('【续议承接 · 父场 ' + parent.id + ' 的终局小结】')
              parts.push('核心结论：' + String(parent.verdict.summary || '').slice(0, 800))
              if (Array.isArray(parent.verdict.disagreements) && parent.verdict.disagreements.length) parts.push('保留分歧：' + parent.verdict.disagreements.slice(0, 5).join('；'))
              if (Array.isArray(parent.verdict.risks) && parent.verdict.risks.length) parts.push('风险：' + parent.verdict.risks.slice(0, 5).join('；'))
              parts.push('本场议题以上方【议题】为准，不要把父场议题误当成本场议题——父场已闭合的结论直接承接，只有点名异议时才重新论证。')
            }
            const open = (parent.issues || []).filter((i) => i.status === 'open')
            if (open.length) parts.push('【父场未闭合分歧（本场优先复核）】\n' + open.slice(0, 6).map((i) => '- ' + i.summary + (i.flipCondition ? '（翻转条件：' + i.flipCondition + '）' : '')).join('\n'))
            if (parts.length) session.brief.context = parts.join('\n\n') + '\n\n' + String(session.brief.context || '')
            store.save(session)
          } else {
            session.brief.context = '【续议承接】父场 ' + session.parentId + ' 不存在或已损坏，按全新议题处理。\n\n' + String(session.brief.context || '')
            store.save(session)
          }
        }
        // 后端自驱编排（2026-12-18 拍板）：建档即开场（V4 Start 对应物）。名册有
        // 可用席位 → 宿主循环开跑；全部不可用 → 停 briefing 如实警示（不伪造开跑）。
        const probeRows = await probeAllSeatsImpl()
        const availById = new Map(probeRows.map((r) => [r.id, Boolean(r.available)]))
        const missing = seats.filter((id) => !availById.get(id))
        if (missing.length) {
          session.warnings = [...(session.warnings || []), '开场名册缺度：' + missing.map((id) => (seatDef(id) ? seatDef(id).name : id) + ' 不可用').join('、') + '——开跑后按缺席处理'].slice(-40)
        }
        if (!seats.some((id) => availById.get(id))) {
          session.status = 'briefing'
          session.warnings = [...(session.warnings || []), '名册席位全部不可用，未开跑——请核对席位探针后在详情页点「唤主席开场」重试'].slice(-40)
          store.save(session)
          return { session }
        }
        session.status = 'running'
        store.save(session)
        triggerLoop(session.id)
        return { session }
      }
      case 'cancel': {
        const s = need(store.get(String(payload.id || '')))
        running.get(s.id)?.abort()
        running.delete(s.id)
        s.status = 'cancelled'
        s.live = {}
        store.save(s)
        return { ok: true }
      }
      case 'remove': {
        const id = String(payload.id || '')
        const victim = store.get(id)
        running.get(id)?.abort()
        running.delete(id)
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
        // 后端自驱：答题/放行把场转 running 后，宿主循环从这里续跑（本轮 pending 席或下一轮）
        if (['answer', 'gate'].includes(String(payload.kind || '')) && s.status === 'running') triggerLoop(s.id)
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
  console.error('[gaea-pantheon] tool face: registerTools entered')
  let svc
  try {
    svc = serviceFor(ctx)
    console.error('[gaea-pantheon] tool face: service ok, dataRoot=' + svc.dataRoot)
  } catch (e) {
    console.error('[gaea-pantheon] tool face: serviceFor FAILED: ' + String((e && e.stack) || e))
    throw e
  }
  const sessionOf = (id) => {
    const s = svc.store.get(String(id || '').trim())
    if (!s) throw new Error('场次不存在：' + id + '（用 pantheon_session_list 先取有效场次）')
    return s
  }

  console.error('[gaea-pantheon] tool face: tools service present=' + (typeof ctx.tools?.register === 'function'))
  ctx.tools.register(defineTool({
    name: 'pantheon_session_list',
    description: '众神殿场次列表。主持开场必调：找 status=briefing 的最新场次（用户刚在面板开的议题）开始主持；也用于核对进行中场次的概要。',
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
    description: '读一场的完整档案：议题简报、全部贡献（含协议行结构化字段）、分歧台账、用户插话、待答问题、终局小结；附 suggestedNextRound / stop 停机信号（共识是否达成、剩余可执行核验 DID）与 chairReceipts（主席派工回执）。主持每一轮点名前必读。',
    parameters: { id: { type: 'string', description: '场次 ID（pan_…）' } },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = need(sessionOf(args.id))
      const round = Math.max(0, ...(s.contributions || []).map((c) => c.round || 0))
      return { text: j({ ...s, suggestedNextRound: round + 1, stop: stopSignalOf(s), chairReceipts: chairAssignmentReceipts(s).filter((r) => r.round >= round - 1).map((r) => ({ ...r, statusLabel: receiptStatusLabel(r.status) })) }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_seat_run',
    description: '点一席执行一轮任务（2026-12-18 起四席含 gaea 全部可点名——宿主自驱编排同形调用；本工具面保留为旧场兼容）。普通发言用 phase=opening/discussion，提示词由宿主按席位协议确定性组装；当 session.config.chairman 是 CLI 席时，轮间小结用 phase=moderation 点名该主席席，宿主改用主席汇总提示词执行并直接以 chairman 贡献落档。你只提供语义参数；同席默认续接同一引擎会话（前缀缓存友好）；fresh=true 强制全新会话。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', enum: ['codex', 'grok', 'zcode'], description: '要点名的席位。' },
      round: { type: 'number', description: '轮次（1 起）。开场轮=1（phase=opening），其后逐轮递增。' },
      phase: { type: 'string', enum: ['opening', 'discussion', 'moderation'], description: 'opening=开场陈述；discussion=讨论轮；moderation=由本场 config.chairman 指定的 CLI 主席席生成轮间小结并落档（seat 必须等于 config.chairman）。' },
      guidance: { type: 'string', description: '可选：主席定向指令（来自你上一轮小结的私有派工），一句话，优先级高于一般议程。' },
      fresh: { type: 'boolean', description: '可选：true=不给该席续接引擎会话，全新开会（席位连续掉线/会话丢失时用）。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const { contribution } = await svc.runSeat(s, args)
      return { text: j({ ok: true, contribution }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_record',
    description: '把一段发言落档为正式贡献。用途：① gaea 席——你 spawn 子代理（agent_preset=pantheon-gaea，提示词用 pantheon_brief 组装）拿到产出后调它落档；② 当 session.config.chairman=gaea 时，用 pantheon_brief(role=chair, phase=moderation) 派 Gaea 汇总，再把产出用本工具 phase=moderation、seat=chairman 落档。CLI 主席（codex/grok/zcode）的轮间小结改走 pantheon_seat_run(phase=moderation)，不要再由主持会话代写。旧场次未配置 chairman 时才保留直接 record moderation 的兼容路径。小结格式：\n\n' + MODERATION_FORMAT + '\n\n正文是发言全文（含协议行），宿主解析协议行、自动开分歧台账。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', description: '席位 ID：gaea（子代理普通发言产出）或 chairman（Gaea 主席汇总，仅 config.chairman=gaea 时允许）。' },
      round: { type: 'number', description: '轮次。' },
      phase: { type: 'string', enum: ['opening', 'discussion', 'moderation'], description: 'gaea 席普通发言用 opening/discussion；Gaea 担任主席时用 moderation 落轮间小结。' },
      content: { type: 'string', description: '发言全文（含协议行：收声三句/置信度/剩余分歧/讨论动作/共识状态/NEEDS INPUT）。' },
      usage: { type: 'object', additionalProperties: true, description: '可选：子代理账目 {steps,inputTokens,cacheReadTokens,outputTokens}。' },
      gate: { type: 'boolean', description: '可选（仅 moderation）：true=落档后进入轮间停车（pauseEachRound 场次），等用户在面板放行再继续下一轮；不给则按场次 config.pauseEachRound 默认停车。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      if (args.phase === 'moderation' && s.config.chairman && s.config.chairman !== 'gaea') {
        throw new Error('本场主席是 ' + s.config.chairman + '：轮间小结请调 pantheon_seat_run({id, seat:"' + s.config.chairman + '", round, phase:"moderation"}) 由该席生成并落档；主持会话不代写。')
      }
      const round = Math.max(1, Math.round(Number(args.round) || 1))
      if (args.phase === 'moderation' && s.config.chairman === 'gaea' && Number(s.pantheonChairBriefRound) !== round) {
        throw new Error('Gaea 担任本场主席：请先调 pantheon_brief({id, seat:"gaea", round:' + round + ', role:"chair", phase:"moderation"}) 生成主席汇总任务书，再派子代理产出并回填。')
      }
      // 工具入参名是 seat，落档函数读 seatId——这里显式对齐
      const contribution = svc.recordContribution(s, { ...args, seatId: args.seat })
      if (args.phase === 'moderation' && s.config.chairman === 'gaea') {
        delete s.pantheonChairBriefRound
        svc.store.save(s)
      }
      return { text: j({ ok: true, contribution, status: s.status, gatePending: s.gatePending, warnings: s.warnings?.slice(-(args.phase === 'moderation' ? 8 : 3)), stop: svc.stopSignalOf(s) }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_brief',
    description: '组装 gaea 席的派活提示词（子代理 prompt 参数用）。role=seat（默认）拼普通参会议事提示词；role=chair 且 session.config.chairman=gaea 时拼 Gaea 轮间主席提示词（只看全员公开记录并输出轮间小结与主席信封）。**gaea 席派活必须用它**，不要自己手写席位提示词（契约靠复述会漂）。',
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      seat: { type: 'string', enum: ['gaea'], description: '恒为 gaea。' },
      round: { type: 'number', description: '轮次。' },
      phase: { type: 'string', enum: ['opening', 'discussion', 'moderation'], description: '普通发言 opening/discussion；Gaea 担任主席的轮间小结用 moderation。' },
      role: { type: 'string', enum: ['seat', 'chair'], description: '默认 seat；chair=以本场主席身份汇总本轮。' },
      guidance: { type: 'string', description: '可选：主席定向指令。' },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const def = seatDef('gaea')
      const chairRole = args.role === 'chair' || args.phase === 'moderation'
      if (chairRole) {
        if (s.config.chairman !== 'gaea') throw new Error('本场主席不是 gaea（当前：' + (s.config.chairman || '未配置') + '），不能用 Gaea 主席汇总提示词')
        const round = Math.max(1, Math.round(Number(args.round) || 1))
        const prompt = assembleChairPrompt({
          seat: def, session: s, round,
          guidance: args.guidance,
          archiveDir: svc.store.archiveDirOf(s.id),
        })
        s.pantheonChairBriefRound = round
        svc.store.save(s)
        return { text: prompt }
      }
      const seats = s.config.seats
      const prompt = assembleSeatPrompt({
        seat: def, session: s, round: Math.max(1, Math.round(Number(args.round) || 1)),
        phase: args.phase === 'opening' ? 'opening' : 'discussion',
        position: Math.max(seats.indexOf('gaea'), 0) + 1, total: seats.length,
        guidance: args.guidance,
        archiveDir: svc.store.archiveDirOf(s.id),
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
      return { text: j({ ok: true, ...svc.noteAdd(s, args), status: s.status }) }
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
    name: 'pantheon_verdict',
    description: '落终局小结并闭合场次。前置：分歧台账每条都有去向（resolved/dissent/needs_verification 写进对应字段）；成功标准逐条核对进 coverage。格式按 VERDICT schema（本工具描述尾部）。落档后场次转 completed、写 results/<id>.md；用户在面板签注（SHA256 绑定本版）。\n\n' + VERDICT_SCHEMA_HINT,
    parameters: {
      id: { type: 'string', description: '场次 ID（pan_…）' },
      verdict: {
        type: 'object',
        additionalProperties: true,
        description: '终局小结对象，字段与本工具描述尾部的 VERDICT schema 一致（2026-12-18 起收口由宿主自驱循环自动跑终局汇总，本工具保留为手动兜底）：summary/recommendation 必填字符串；conditions/disagreements/risks/evidenceNotes 为字符串数组；coverage=[{criterion,status(addressed|partial|unaddressed),note}]；issueReviews=[{issueId,outcome(resolved|retain|user_decision|needs_verification),reason,evidence}]；proposedActions=[{id,action,rationale,dependsOn,acceptanceEvidence,suggestedOwner,risk}]。',
      },
    },
    output: TEXT_OUTPUT,
    execute: async (args) => {
      const s = sessionOf(args.id)
      const verdict = svc.completeVerdict(s, args.verdict || {})
      return { text: j({ ok: true, status: s.status, partial: verdict.partial || false, dissentConverted: verdict.dissentConverted || 0, verdictSha256: verdict.verdictSha256 || svc.store.verdictSha256Of(s) }) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pantheon_seats',
    description: '探针：四席可用性（存在性/版本，不发模型请求）。开议前核对名册用；席位不可用时如实告知用户并可从本场撤该席（用 pantheon_session_list 看名册——撤席需用户确认）。',
    parameters: {},
    output: TEXT_OUTPUT,
    execute: async () => ({ text: j(await probeAllSeats()) }),
  }))

  console.error('[gaea-pantheon] tool face: 9 tools registered OK')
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
