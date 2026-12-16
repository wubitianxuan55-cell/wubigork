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

// 会话引擎给的续接 ID（zcode result 事件的 sessionId / codex thread.started 的
// thread_id）只信这种形态，未知 ID 不落档（与 V4 同一纪律）。
const SAFE_ID = /^[A-Za-z0-9._:-]{6,120}$/

export function safeEngineSessionId(raw) {
  const v = String(raw || '').trim()
  return SAFE_ID.test(v) ? v : ''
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
  return String(text || '').split('\n').map((line) => {
    const t = line.trim()
    if (t.startsWith('```') || t.startsWith('~~~') || t.startsWith('>')) return ''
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
