// 协议行解析 —— 蒸馏自 V4 internal/pantheon（discussion_act.go / manager.go
// / seatguard.go / seat_question.go，2026-12-16 迁入）。设计口径原样保留：
//   · 契约只约束发言里的行式协议标记（非 JSON），全角半角冒号兼容，行首允许
//     - * > 列表前缀；
//   · 解析失败降级：结构化字段缺失或对不上时原文仍然有效，不为字段牺牲发言；
//   · 被剥离的协议行以「协议行回写」注记回到历史分发（见 brief.js），信息损失
//     可审计。
// 规范值是英文常量、展示用中文 label，与 V4 types.go 同一分层。

export const ACTS = {
  claim: '主张',
  challenge: '质疑',
  respond: '回应',
  revise: '修正',
  reinforce: '补强',
  broaden: '拓宽',
}

export const RESPONSE_VERDICTS = {
  accept: '接受',
  partial: '部分接受',
  reject: '拒绝',
}

export const ISSUE_STATUSES = {
  open: '未闭合',
  resolved: '已撤回',
  dissent: '保留异议',
}

// ── 行式标记（V4 正则逐字移植，JS 无 (?im) 内联旗标 → 构造时给 i+m） ──

const lineMarker = (names, capture = '(.*)') =>
  new RegExp(`^\\s*(?:[-*>]\\s*)*(?:${names})\\s*[:：]\\s*${capture}$`, 'im')

const MARKERS = {
  discussionAct: lineMarker('动作|讨论动作|发言动作|discussion action|discussion act', '(.+)'),
  actTarget: lineMarker('目标贡献|贡献目标|target contribution'),
  actTargetIssue: lineMarker('目标分歧|目标台账|issue target|target issue'),
  challengedClaim: lineMarker('被挑战命题|挑战命题|challenged claim|claim under challenge'),
  actEvidence: lineMarker('证据句柄|动作证据|action evidence'),
  actResponse: lineMarker('回应结论|回应结果|response verdict'),
  consensus: new RegExp('^\\s*(?:[-*>]\\s*)*(?:共识状态|consensus)\\s*[:：]\\s*(一致|同意|仍有分歧|不同意|yes|no)', 'im'),
  leftover: lineMarker('遗留台账|leftover'),
  confidence: lineMarker('置信度|confidence', '(.+)'),
  residual: lineMarker('剩余分歧|residual', '(.+)'),
  residualEvidence: lineMarker('分歧依据|异议依据|剩余分歧依据|撤回依据|residual evidence|withdrawal evidence'),
  residualAgainst: lineMarker('分歧对象|主张贡献|异议对象|residual against|counterpoint'),
  residualFlip: lineMarker('翻转条件|撤回条件|可翻转条件|residual flip|flip condition'),
  residualVerification: lineMarker('下一步核验|下一轮核验|核验路径|residual verification|verification path'),
}

const stripEdge = (v) => String(v || '').trim().replace(/^[`'"。.;；:：()（）[\]【】]+|[`'"。.;；:：()（）[\]【】]+$/g, '')

export function normalizeDiscussionAct(raw) {
  const value = stripEdge(String(raw || '')).toLowerCase()
  if (['主张', '提出', 'claim'].includes(value)) return 'claim'
  if (['质疑', '质询', '挑战', 'challenge'].includes(value)) return 'challenge'
  if (['回应', '回答', 'respond', 'reply'].includes(value)) return 'respond'
  if (['修正', '修订', 'revise', 'revision'].includes(value)) return 'revise'
  if (['补强', '支持', 'reinforce', 'support'].includes(value)) return 'reinforce'
  if (['拓宽', '扩展', 'broaden', 'expand'].includes(value)) return 'broaden'
  return ''
}

export function normalizeResponseVerdict(raw) {
  const value = stripEdge(String(raw || '')).toLowerCase()
  if (['接受', '同意', 'accept', 'accepted'].includes(value)) return 'accept'
  if (['部分接受', '有条件接受', 'partial', 'partially accept'].includes(value)) return 'partial'
  if (['拒绝', '不接受', 'reject', 'rejected'].includes(value)) return 'reject'
  return ''
}

export function cleanProtocolId(raw) {
  let value = String(raw || '').trim().replace(/^[`'"。.;；,，]+|[`'"。.;；,，]+$/g, '')
  const fields = value.split(/\s+/).filter(Boolean)
  if (fields.length > 0) value = fields[0].replace(/^[`'"。.;；,，]+|[`'"。.;；,，]+$/g, '')
  return value
}

// challenge / respond / revise 必须带目标贡献（V4 discussionActNeedsTarget）。
export function actNeedsTarget(act) {
  return act === 'challenge' || act === 'respond' || act === 'revise'
}

export function normalizeConsensus(raw) {
  const value = stripEdge(String(raw || '')).toLowerCase()
  if (['一致', '同意', 'yes'].includes(value)) return 'yes'
  if (['仍有分歧', '不同意', 'no'].includes(value)) return 'no'
  return ''
}

// 剩余分歧是否阻塞收口：空 / 「无 / none / 无分歧」不阻塞（V4 residualBlocksConsensus）。
export function residualBlocks(raw) {
  const value = stripEdge(String(raw || '')).replace(/[。.！!？?]+$/g, '')
  if (!value) return false
  return !['无', '没有', 'none', 'no', '无分歧', '无剩余分歧'].includes(value)
}

// ── NEEDS INPUT（V4 seat_question.go 移植）──
// 只认最后一行（或 Default: 的上一行）；代码块/引用里的 NEEDS INPUT 不触发；
// Default 只作一键选项，不自动回答。

const DEFAULT_LINE = /\bdefault:\s*([^\r\n]+)/i

/** 把围栏代码块与引用行掩成空串（那是引用的提示词，不是提问）。 */
function maskSurface(text) {
  let fenceChar = ''
  let fenceLen = 0
  return String(text || '').split('\n').map((line) => {
    const t = line.trim()
    const fence = /^(`{3,}|~{3,})/.exec(t)
    if (fence) {
      const ch = fence[1][0]
      const len = fence[1].length
      if (!fenceChar) {
        fenceChar = ch
        fenceLen = len
      } else if (ch === fenceChar && len >= fenceLen) {
        fenceChar = ''
        fenceLen = 0
      }
      return ''
    }
    if (fenceChar || t.startsWith('>')) return ''
    return line
  }).join('\n')
}

const lastNonEmpty = (lines, from) => {
  for (let i = from; i >= 0; i--) if (String(lines[i] || '').trim() !== '') return i
  return -1
}

const isDefaultLine = (line) => /^\s*(?:[-*>]\s*)*default\s*[:：]/i.test(line)

export function parseNeedsInput(text) {
  const original = String(text || '').split('\n')
  const lastOriginal = lastNonEmpty(original, original.length - 1)
  if (lastOriginal < 0) return null
  const lines = maskSurface(text).split('\n')
  // 全文以围栏/引用收尾时不触发（掩码后最后一行是空）。
  if (String(lines[lastOriginal] || '').trim() === '') return null
  let questionAt = lastNonEmpty(lines, lines.length - 1)
  if (questionAt < 0) return null
  if (isDefaultLine(lines[questionAt])) questionAt = lastNonEmpty(lines, questionAt - 1)
  if (questionAt < 0) return null
  const line = String(lines[questionAt] || '').trim()
  if (!/^needs input\s*:/i.test(line)) return null
  let body = String(line.replace(/^needs input\s*:/i, '')).trim()
  // Default 可能另起一行（questionAt+1 起到结尾）。
  const restLines = lines.slice(questionAt + 1).filter((l) => String(l || '').trim() !== '')
  if (restLines.length > 0) body = [body, ...restLines].join('\n').trim()
  if (!body) return null
  let question = body
  let def = ''
  const m = DEFAULT_LINE.exec(body)
  if (m) {
    question = body.slice(0, m.index).trim()
    def = String(m[1] || '').trim()
  }
  if (!question) return null
  return { question, default: def }
}

// ── 主入口：从一段发言里剥协议行 → 字段 + 净文本 ──

const trimRunes = (v, max) => {
  const s = String(v || '').trim()
  return [...s].length > max ? [...s].slice(0, max).join('') + '…' : s
}

/**
 * 提取协议行。返回 { protocol, cleaned }：
 *   protocol  结构化字段（都可能为空——降级口径）
 *   cleaned   剥掉协议行后的净正文（协议行以回写注记的形式进历史分发）
 */
export function extractProtocol(text) {
  const p = {
    confidence: '',
    consensus: '',
    leftover: '',
    residual: '',
    residualEvidence: '',
    residualAgainst: '',
    residualFlipCondition: '',
    residualVerification: '',
    discussionAct: '',
    discussionActRaw: '',
    targetContributionId: '',
    targetIssueId: '',
    challengedClaim: '',
    evidenceHandle: '',
    responseVerdict: '',
  }
  const kept = []
  for (const line of String(text || '').split('\n')) {
    let hit = false
    let m
    if ((m = MARKERS.discussionAct.exec(line))) {
      hit = true
      p.discussionActRaw = String(m[1] || '').trim()
      p.discussionAct = normalizeDiscussionAct(p.discussionActRaw)
    } else if ((m = MARKERS.actTarget.exec(line))) {
      hit = true; p.targetContributionId = cleanProtocolId(m[1])
    } else if ((m = MARKERS.actTargetIssue.exec(line))) {
      hit = true; p.targetIssueId = cleanProtocolId(m[1])
    } else if ((m = MARKERS.challengedClaim.exec(line))) {
      hit = true; p.challengedClaim = trimRunes(m[1], 600)
    } else if ((m = MARKERS.actEvidence.exec(line))) {
      hit = true; p.evidenceHandle = trimRunes(m[1], 1200)
    } else if ((m = MARKERS.actResponse.exec(line))) {
      hit = true; p.responseVerdict = normalizeResponseVerdict(m[1])
    } else if ((m = MARKERS.consensus.exec(line))) {
      hit = true; p.consensus = normalizeConsensus(m[1])
    } else if ((m = MARKERS.leftover.exec(line))) {
      hit = true; p.leftover = trimRunes(m[1], 1200)
    } else if ((m = MARKERS.confidence.exec(line))) {
      hit = true; p.confidence = trimRunes(m[1], 300)
    } else if ((m = MARKERS.residual.exec(line))) {
      hit = true; p.residual = trimRunes(m[1], 600)
    } else if ((m = MARKERS.residualEvidence.exec(line))) {
      hit = true; p.residualEvidence = trimRunes(m[1], 1200)
    } else if ((m = MARKERS.residualAgainst.exec(line))) {
      hit = true; p.residualAgainst = cleanProtocolId(m[1])
    } else if ((m = MARKERS.residualFlip.exec(line))) {
      hit = true; p.residualFlipCondition = trimRunes(m[1], 600)
    } else if ((m = MARKERS.residualVerification.exec(line))) {
      hit = true; p.residualVerification = trimRunes(m[1], 600)
    }
    if (!hit) kept.push(line)
  }
  const cleaned = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  p.needsInput = parseNeedsInput(text)
  return { protocol: p, cleaned }
}

// ── 主席带外控制信封（V4 chair_envelope.go 对应物，2026-12-18）──
// 轮间小结正文之外行末可附 <pantheon-chair>{decision, alignment, driftNote,
// assignments[]} 私有信封。解析纪律照 V4：只认最后一个完整信封（防示例
// 劫持）；可见文本剥除全部完整信封与未闭合残片；解析失败降级留痕。

const CHAIR_ENVELOPE_OPEN = '<pantheon-chair>'
const CHAIR_ENVELOPE_CLOSE = '</pantheon-chair>'
export const CHAIR_ASSIGNMENT_LIMIT = 8
export const CHAIR_INSTRUCTION_RUNES = 200
export const CHAIR_DRIFT_PULLBACK_THRESHOLD = 2
export const CHAIR_DECISIONS = ['continue', 'completed', 'needs-input', 'blocked']

function lastChairEnvelopePayload(text) {
  let idx = String(text || '').lastIndexOf(CHAIR_ENVELOPE_OPEN)
  while (idx >= 0) {
    const end = text.indexOf(CHAIR_ENVELOPE_CLOSE, idx)
    if (end >= 0) return text.slice(idx + CHAIR_ENVELOPE_OPEN.length, end)
    idx = text.lastIndexOf(CHAIR_ENVELOPE_OPEN, idx - 1)
  }
  return ''
}

/** 解析主席信封：{ assignments, visible, malformed }。visible 剥除全部完整信封
 * 与未闭合残片；malformed=出现过信封但没解析出东西（调用方降级留痕）。 */
export function parseChairEnvelope(text) {
  const raw = String(text || '')
  const lastPayload = lastChairEnvelopePayload(raw)
  const kept = []
  let rest = raw
  for (;;) {
    const open = rest.indexOf(CHAIR_ENVELOPE_OPEN)
    if (open < 0) { kept.push(rest); break }
    kept.push(rest.slice(0, open))
    const closeIdx = rest.indexOf(CHAIR_ENVELOPE_CLOSE, open)
    if (closeIdx < 0) break
    // 信封闭合标签之后才是剩余可见文本（此前多加了 open：信封不在段首时，其后的
    // 可见文本被多截掉 open 个字符——2026-12-19 审计修）。
    rest = rest.slice(closeIdx + CHAIR_ENVELOPE_CLOSE.length)
  }
  const visible = kept.join('').trim()
  if (!lastPayload) return { assignments: [], visible, malformed: raw.includes(CHAIR_ENVELOPE_OPEN) }
  let payload
  try { payload = JSON.parse(lastPayload.trim()) } catch { return { assignments: [], visible, malformed: true } }
  const assignments = []
  for (const a of Array.isArray(payload.assignments) ? payload.assignments : []) {
    const agentId = String(a?.agentId || '').trim()
    const instruction = String(a?.instruction || '').trim()
    if (!agentId || !instruction) continue
    assignments.push({ agentId, instruction: trimRunes(instruction, CHAIR_INSTRUCTION_RUNES) })
    if (assignments.length >= CHAIR_ASSIGNMENT_LIMIT) break
  }
  return { assignments, visible, malformed: false }
}

/** 主席终局信号（E3）：缺省=continue；未知值、JSON 坏按 malformed 走降级（continue + 留痕）。
 * 只记录主席说了什么，停不停由宿主裁决。completed 不要求 detail——小结格式示例就是
 * {"decision":"completed","alignment":"on-track","driftNote":""}（2026-12-18 真机：主席
 * 照格式收口被误判「终局信号无法识别」）；needs-input / blocked 必须带 detail（宿主要拿它
 * 当问题 / 原因去停车）。 */
export function parseChairDecision(text) {
  const payload = lastChairEnvelopePayload(text)
  if (!payload) return { decision: { status: 'continue', detail: '' }, malformed: false }
  if (!payload.trim()) return { decision: { status: 'continue', detail: '' }, malformed: true }
  let decoded
  try { decoded = JSON.parse(payload.trim()) } catch { return { decision: { status: 'continue', detail: '' }, malformed: true } }
  const status = String(decoded.decision || '').trim().toLowerCase().replace(/_/g, '-')
  const detail = trimRunes(String(decoded.detail || '').trim(), 600)
  if (!status || status === 'continue') return { decision: { status: 'continue', detail: '' }, malformed: false }
  if (status === 'completed') return { decision: { status, detail }, malformed: false }
  if (CHAIR_DECISIONS.includes(status) && detail) return { decision: { status, detail }, malformed: false }
  return { decision: { status: 'continue', detail: '' }, malformed: true }
}

/** 主席议题对齐度判定（2026-11-16 议题对齐刀）：缺省=未判定（不算 malformed）。 */
export function parseChairAlignment(text) {
  const payload = lastChairEnvelopePayload(text)
  if (!payload) return { alignment: { status: '', note: '' }, malformed: false }
  if (!payload.trim()) return { alignment: { status: '', note: '' }, malformed: true }
  let decoded
  try { decoded = JSON.parse(payload.trim()) } catch { return { alignment: { status: '', note: '' }, malformed: true } }
  const status = String(decoded.alignment || '').trim().toLowerCase().replace(/_/g, '-')
  const note = trimRunes(String(decoded.driftNote || '').trim(), 200)
  if (!status) return { alignment: { status: '', note: '' }, malformed: false }
  if (status === 'on-track') return { alignment: { status: 'on-track', note: '' }, malformed: false }
  if (status === 'drift') return { alignment: { status: 'drift', note }, malformed: false }
  return { alignment: { status: '', note: '' }, malformed: true }
}

/** 存档里最新连续 drift 小结轮数（从最新主席小结回数，遇非 drift 即停）。 */
export function consecutiveDriftRounds(contributions) {
  let streak = 0
  for (let i = (contributions || []).length - 1; i >= 0; i--) {
    const c = contributions[i]
    if (c.phase !== 'moderation') continue
    if (c.chairAlignment !== 'drift') break
    streak++
  }
  return streak
}

/** 连续漂移达阈值时的宿主拉回指令（追加到主席小结可见文本，随议程达全员）。 */
export function chairPullBackNotice(round, streak, note) {
  let text = '连续 ' + streak + ' 轮主席判定议题对齐度为「漂移」'
  text += note ? '：' + note : '。'
  return '\n\n【宿主拉回（第 ' + round + ' 轮）】' + text + ' 下一轮全员发言的第一段必须先答「本轮论证如何推进议题核心目标」；与核心目标无关的展开一律移入遗留台账，不得另起炉灶。'
}

/** 席位引用归一（2026-12-18 真机：主席信封写 "Grok"/"Gaea 席" 被大小写敏感的名册
 * 匹配整批丢弃，主席的定向派工从未送达席位）。显示名、大小写、首尾空白、
 * 「席/席位/席 位/agent/pantheon-」前后缀都归到小写 ID；归不到返回 ''。 */
const SEAT_ALIASES = {
  codex: ['codex', 'codex席', 'codex席位', 'pantheon-codex'],
  gaea: ['gaea', 'gaea席', 'gaea席位', 'pantheon-gaea'],
  grok: ['grok', 'grokbuild', 'grok-build', 'grok席', 'grok席位', 'pantheon-grok'],
  zcode: ['zcode', 'zcode席', 'zcode席位', 'pantheon-zcode'],
}

export function normalizeSeatRef(raw, roster) {
  const key = String(raw || '').trim().toLowerCase().replace(/\s+/g, '').replace(/^(?:agent|seat|席位|席)\s*[:：]/, '').replace(/^「|」$/g, '')
  if (!key) return ''
  const ids = (Array.isArray(roster) ? roster : Object.keys(SEAT_ALIASES)).map((id) => String(id).toLowerCase())
  if (ids.includes(key)) return key
  for (const id of Object.keys(SEAT_ALIASES)) {
    if (!ids.includes(id)) continue
    if (SEAT_ALIASES[id].some((alias) => alias === key || alias.replace(/席位?$/, '') === key)) return id
  }
  return ''
}

/** 只保留能定位到参会席位的派工；席位引用先归一（显示名/大小写都认），定向到
 * 缺席/未知席位的条目计数由调用方留痕。 */
export function filterChairAssignments(assignments, roster) {
  const kept = []
  let dropped = 0
  for (const a of assignments || []) {
    const agentId = normalizeSeatRef(a.agentId, roster)
    if (agentId) kept.push({ ...a, agentId })
    else dropped++
  }
  return { assignments: kept, dropped }
}

/** 主席点名单（信封驱动）：{"action":"dispatch","calls":[{"seat","guidance"}]}。
 * 只认最后一个完整信封；席位归一后去重、只留名册内；calls 全无效=malformed。 */
export function parseChairPlan(text, roster) {
  const payload = lastChairEnvelopePayload(text)
  const base = { calls: [], malformed: false, hasEnvelope: Boolean(payload) }
  if (!payload) return base
  let decoded
  try { decoded = JSON.parse(payload.trim()) } catch { return { ...base, malformed: true } }
  if (String(decoded.action || '').trim().toLowerCase() !== 'dispatch') return { ...base, malformed: true }
  const calls = []
  const seen = new Set()
  for (const raw of Array.isArray(decoded.calls) ? decoded.calls : []) {
    const seatId = normalizeSeatRef(raw?.seat ?? raw?.agentId, roster)
    if (!seatId || seen.has(seatId)) continue
    seen.add(seatId)
    calls.push({ seatId, guidance: trimRunes(String(raw?.guidance ?? raw?.instruction ?? '').trim(), CHAIR_INSTRUCTION_RUNES) })
  }
  if (!calls.length) return { ...base, malformed: true }
  return { ...base, calls }
}

/** 上一轮主席小结里对本席的定向派工（派工随贡献持久化，纯查表）。 */
export function chairInstructionFor(session, seatId, round) {
  const cs = session.contributions || []
  for (let i = cs.length - 1; i >= 0; i--) {
    const c = cs[i]
    if (c.phase !== 'moderation' || c.round !== round - 1) continue
    for (const a of c.chairAssignments || []) if (a.agentId === seatId) return a.instruction
  }
  return ''
}

const normalizeChairInstruction = (s) => String(s || '').split(/\s+/).filter(Boolean).join(' ')

/** A2c 重复派工守卫：同一（席位, 归一化指令）累计 ≥3 次即告警（一次一条）。 */
export function duplicatedAssignmentWarning(session) {
  const counts = new Map()
  const sample = new Map()
  for (const c of session.contributions || []) {
    if (c.phase !== 'moderation') continue
    for (const a of c.chairAssignments || []) {
      const key = a.agentId + '\u0000' + normalizeChairInstruction(a.instruction)
      counts.set(key, (counts.get(key) || 0) + 1)
      sample.set(key, a)
    }
  }
  for (const [key, n] of counts) {
    if (n < 3) continue
    const a = sample.get(key)
    return '主席定向派工已重复 ' + n + ' 次（' + a.agentId + '：' + a.instruction + '）——应给收口动议或换核验路径，不应再原样派工'
  }
  return ''
}

/** V4 receiptStatus：派工回执从存档派生（spoke 只证明发言，不证明完成）。
 *  V5 没有 V4 的 session.participants——席位名由调用方给（seatNameOf），缺席看
 *  seatAbsent[seat@round]（席位执行失败缺席，本轮不再点名它）。 */
export function chairAssignmentReceipts(session, seatNameOf = null) {
  const cs = session.contributions || []
  const absent = session.seatAbsent || {}
  const nameOf = (id) => {
    let name = ''
    try { name = seatNameOf ? String(seatNameOf(id) || '') : '' } catch { name = '' }
    return name && name !== id ? name : id
  }
  const receipts = []
  cs.forEach((c, index) => {
    if (c.phase !== 'moderation' || !(c.chairAssignments || []).length) return
    for (const a of c.chairAssignments) {
      const receipt = { round: c.round, seatId: a.agentId, seatName: nameOf(a.agentId), instruction: a.instruction }
      let spoke = null
      for (let j = index + 1; j < cs.length; j++) {
        if (cs[j].seatId === a.agentId) { spoke = cs[j]; break }
      }
      if (spoke) {
        receipt.status = 'spoke'
        receipt.contributionId = spoke.id
        receipt.detail = '下一轮已发言（未证明完成指令）'
        receipts.push(receipt)
        continue
      }
      const absentReason = String(absent[a.agentId + '@' + c.round] || '')
      if (absentReason) {
        receipt.status = 'unavailable'
        receipt.detail = absentReason
        receipts.push(receipt)
        continue
      }
      if (c.round < (session.currentRound || 0)) receipt.status = 'silent'
      else receipt.status = 'pending'
      receipts.push(receipt)
    }
  })
  return receipts
}

export function receiptStatusLabel(status) {
  return { spoke: '已发言（未证明完成）', silent: '未发言', failed: '失败', skipped: '已跳过', unavailable: '缺席', pending: '未到轮' }[status] || status
}

/** V4 roundReachedConsensus：全员共识 yes 且剩余分歧非无才算（自报一致+藏分歧不得停）。 */
export function roundReachedConsensus(contributions, expected) {
  if (expected < 2 || (contributions || []).length !== expected) return false
  const seen = new Set()
  for (const c of contributions) {
    if (c.protocol?.consensus !== 'yes' || seen.has(c.seatId)) return false
    if (residualBlocks(c.protocol?.residual)) return false
    seen.add(c.seatId)
  }
  return true
}

/** V4 consensusShortfallWarning：把「未达一致」拆成实质分歧/未声明/缺席，可审计。
 *  2026-12-18 取消轮次上限后，带缺口收口的来源是用户豁免（reason），不再是轮次用尽。 */
export function consensusShortfallWarning(roster, session, finalRound, reason = '用户豁免') {
  const signals = new Map()
  for (const c of session.contributions || []) {
    if (c.round === finalRound) signals.set(c.seatId, c.protocol?.consensus || '')
  }
  const disagreed = []
  const undeclared = []
  const absent = []
  for (const id of roster) {
    const signal = signals.get(id)
    if (signal === undefined) absent.push(id)
    else if (signal === 'no') disagreed.push(id)
    else if (!signal) undeclared.push(id)
  }
  const parts = []
  parts.push(disagreed.length ? '实质分歧 ' + disagreed.length + ' 席（' + disagreed.join('、') + '）' : '末轮没有席位声明仍有分歧')
  if (undeclared.length) parts.push('末轮 ' + undeclared.length + ' 席未声明共识信号（' + undeclared.join('、') + '）')
  if (absent.length) parts.push('末轮缺席 ' + absent.length + ' 席（' + absent.join('、') + '）——缺席是运行状态，不构成实质分歧')
  return '未达成全员一致即收口（' + reason + '，本场标记 Partial）：' + parts.join('；')
}

/** V4 didCheck：open blocking 台账里还有没有「未消费的可执行核验」（DID）。
 * 重复核验不是继续讨论的理由，未解决分歧本身也不是——两者都不该让会议空转。 */
export function didCheck(session, consumed) {
  const keys = []
  const labels = []
  for (const issue of session.issues || []) {
    if (issue.status !== 'open' || !issue.blocking) continue
    const v = String(issue.verification || '').trim().toLowerCase()
    const actionable = v && !['无', '无。', 'none', 'n/a', '-', '继续讨论', '再讨论', '待讨论', '再听听意见'].includes(v) && [...v].length >= 4
    if (!actionable) continue
    const key = issue.id + '|' + v
    if ((consumed || {})[key]) continue
    keys.push(key)
    labels.push(issue.id)
  }
  return { allow: keys.length > 0, keys, labels }
}
