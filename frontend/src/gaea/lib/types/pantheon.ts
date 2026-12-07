export interface PantheonAgentStatus {
  id: string
  name: string
  kind: string
  available: boolean
  executable?: string
  version?: string
  /** 该席实际驱动的大模型名（探针期已知的席位直接给出；CLI 席留空）。 */
  model?: string
  reason?: string
  capabilities?: string[]
}

export interface PantheonEvidence {
  name: string
  content: string
}

export interface PantheonAttachment {
  name: string
  path: string
  mime: string
  size: number
}

export interface PantheonWorkspace {
  path: string
  name: string
  current: boolean
  recent?: boolean
}

export interface PantheonStartRequest {
  title: string
  topic: string
  context: string
  successCriteria: string
  workspace?: string
  evidence?: PantheonEvidence[]
  attachments?: PantheonAttachment[]
  agentIds: string[]
  chairmanAgentId: string
  rounds: number
  untilConsensus?: boolean
  maxRounds?: number
  readOnly: boolean
  /** 议事路径：council=圆桌接力；independent=独立开场（默认，第 1 轮不注入同轮前序）；blind_rebuttal=互盲驳论（M2：全轮并行且同轮互盲） */
  protocol?: string
  /** 议事形态：roundtable=圆桌会诊（默认）；targeted_challenge=定向质询 */
  preset?: 'roundtable' | 'targeted_challenge' | string
  /** 续议来源会话 ID（裁决第三刀：保留父会话谱系；承接以简报为准） */
  parentSessionId?: string
  /** 整场议事墙钟预算（分钟，B4）：≥80% 历史降档、≥90% 轮间收口进汇总；缺省/0 = 不限 */
  timeBudgetMinutes?: number
  /** 每轮之间停下，开一道决策门等人确认（O-E） */
  gateEachRound?: boolean
}

/** 席位向用户提的问题（O-E）。回答只能绑 QuestionID，答一次就作废。 */
export interface PantheonQuestion {
  questionId: string
  options?: string[]
  askedBy?: string
  /** 席位在 NEEDS INPUT 后附的 Default: 选项（E4）；不是自动回答。 */
  default?: string
  /** user=人工 AskSeat；seat=席位陈词末尾自述；chair=主席终局 needs-input。 */
  origin?: 'user' | 'seat' | 'chair' | string
  at?: number
}

export interface PantheonAnswer {
  questionId: string
  body?: string
  by?: string
  at?: number
}

/** 决策门：open 开、resolve 放行、dismiss 放弃（放弃必须写理由）。 */
export interface PantheonGate {
  action: 'open' | 'resolve' | 'dismiss' | string
  reason?: string
}

export interface PantheonCallRef {
  callId?: string
  attemptId?: string
  retryOfAttempt?: string
  attempt?: number
  /** 输入侧对账锚（M1）：实际发出的提示词（截断后）sha256 前 16 hex 与字数。 */
  promptSha256?: string
  promptRunes?: number
}

/** 席位观测：这条状态是谁在什么时候看见的（Orca agent-status 的圆桌版）。 */
export interface PantheonObserved {
  origin?: string
  authorityId?: string
  incarnation?: number
  revision?: number
  at?: number
}

export interface PantheonParticipant extends PantheonCallRef {
  agentId: string
  name: string
  role: string
  status: string
  /** 开场探针时的 Harness 版本。 */
  version?: string
  /** 该席实际使用的大模型名（gaea 席探针即知；CLI 席首轮调用后由流内 modelId 回填）。 */
  model?: string
  startedAt?: number
  finishedAt?: number
  durationMs?: number
  error?: string
  /** 一句话证据：这个状态是凭什么来的。 */
  evidence?: string
  observed?: PantheonObserved
}

export interface PantheonEvent extends PantheonCallRef {
  seq: number
  sessionId: string
  phase: string
  round?: number
  agentId?: string
  kind: string
  text?: string
  toolId?: string
  toolName?: string
  toolStatus?: 'started' | 'completed' | 'failed' | string
  toolInput?: string
  toolOutput?: string
  at: number
  durationMs?: number
  error?: string
  question?: PantheonQuestion
  answer?: PantheonAnswer
  gate?: PantheonGate
  /** DID 续跑事件消费的核验动作指纹 */
  didKeys?: string[]
}

export interface PantheonLiveStream extends PantheonCallRef {
  id: string
  agentId: string
  phase: string
  round: number
  text: string
  streaming: boolean
  startedAt?: number
  updatedAt?: number
}

export interface PantheonChairAssignment {
  agentId: string
  instruction: string
}

/** 主席终局信号（E3）。completed 只是建议，宿主仍按分歧/缺口裁决。 */
export interface PantheonChairDecision {
  status: 'continue' | 'completed' | 'needs-input' | 'blocked' | string
  detail?: string
}

export interface PantheonToolCount {
  name: string
  count: number
  /** 该工具名下成功结果数。 */
  ok?: number
  /** 该工具名下「成功且返回内容非空」的结果数。 */
  nonEmpty?: number
  /** 该工具首个非空成功输出（宿主看到的有界预览）的 sha256 前 16 hex；存档回放同一性锚点。 */
  digest?: string
}

/**
 * 宿主对一次席位调用实际工具事件的摘要（E1）。
 * nil/缺省 = 该通道不上报工具轨迹；存在零值 = 上报了、0 次。
 * nonEmpty 是共享账对账线锚点：陈词标注【工具核验】而 nonEmpty=0 → 导出给出不可对证警示。
 */
export interface PantheonToolEvidence {
  calls?: number
  ok?: number
  failed?: number
  /** 跨全部工具「成功且返回内容非空」的结果总数（不受 tools 截断影响）。 */
  nonEmpty?: number
  repeatFailures?: number
  repeatTool?: string
  tools?: PantheonToolCount[]
}

export interface PantheonContribution extends PantheonCallRef {
  id: string
  phase: string
  round?: number
  agentId: string
  agentName: string
  anonLabel?: string
  content: string
  confidence?: string
  consensus?: 'yes' | 'no' | string
  residual?: string
  residualEvidence?: string
  residualAgainst?: string
  residualFlipCondition?: string
  residualVerification?: string
  /** 讨论动作：claim / challenge / respond / revise / reinforce / broaden */
  discussionAct?: string
  /** 质疑、回应或修正所指向的前文贡献 ID */
  targetContributionId?: string
  /** 同一目标贡献存在多条分歧时，回应所指向的台账 ID */
  targetIssueId?: string
  challengedClaim?: string
  evidenceHandle?: string
  /** 回应既有质疑：accept / partial / reject */
  responseVerdict?: string
  /** A1 主席派工；E2 在记录/导出里显示。 */
  chairAssignments?: PantheonChairAssignment[]
  /** E3 主席终局。 */
  chairDecision?: PantheonChairDecision
  /** 主席轮间小结的议题对齐度判定（on-track / drift；空=未报）。 */
  chairAlignment?: string
  chairDriftNote?: string
  /** E1 宿主观察的工具证据。 */
  toolEvidence?: PantheonToolEvidence
  /** 只在 user_answer 贡献上：回答绑定的提问 ID。 */
  questionId?: string
  runMode?: string
  createdAt: number
  durationMs?: number
  /** 引擎自报的调用账目（目前 DSH headless 上报）；缺省＝该引擎不上报，不是零调用。 */
  usage?: PantheonSeatUsage
}

/**
 * 一次席位调用的引擎侧账目：步数、token 与前缀缓存命中。
 * engineSessionId 是引擎自己的会话 ID——用户可据此去 DSH 会话库里核对
 * 「这一席是不是真的调用了 DSH」，而不是只看界面上的品牌名。
 */
export interface PantheonSeatUsage {
  engineSessionId?: string
  /** 该次调用实际使用的模型名（流内 modelId / 宿主盖章）。 */
  modelId?: string
  steps?: number
  inputTokens?: number
  cacheReadTokens?: number
  outputTokens?: number
}

export interface PantheonVerdict {
  summary: string
  recommendation: string
  conditions?: string[]
  disagreements?: string[]
  risks?: string[]
  evidenceNotes?: string[]
  issueReviews?: PantheonIssueReview[]
  proposedActions?: PantheonProposedAction[]
  /** 成功标准逐条核对（议题声明了 SuccessCriteria 时才有）：防结论静默缩小范围。 */
  coverage?: PantheonCriteriaCoverage[]
  revisedFromSha256?: string
  revisionReason?: string
  chairman: string
  partial: boolean
  createdAt: number
}

export interface PantheonCriteriaCoverage {
  criterion: string
  /** addressed（已回应）/ partial（部分回应）/ unaddressed（未回应）。 */
  status: string
  note?: string
}

export interface PantheonAttestation {
  agentId: string
  agentName: string
  position: 'support' | 'conditional' | 'oppose' | 'unknown' | string
  reason?: string
  conditions?: string[]
  issueIds?: string[]
  verdictSha256?: string
  error?: string
  createdAt: number
}

export interface PantheonVerdictRevision {
  verdict: PantheonVerdict
  sha256: string
  reason: string
  at: number
}

export interface PantheonProposedAction {
  id?: string
  action: string
  rationale?: string
  dependsOn?: string[]
  acceptanceEvidence?: string
  suggestedOwner?: string
  risk?: string
}

export interface PantheonIssueReview {
  issueId: string
  outcome: 'resolved' | 'retain' | 'user_decision' | 'needs_verification' | string
  reason: string
  evidence?: string
}

export interface PantheonSignOff {
  decision: 'accepted' | 'needs_revision' | 'rejected' | string
  note?: string
  at: number
  /** 签注时确认的缺口：同样的小结，缺口不同就不是同一个版本（O-H） */
  gaps?: string[]
}

export interface PantheonIssue {
  id: string
  round: number
  agentId: string
  agentName: string
  summary: string
  /** challenge=定向质疑开条；residual=剩余分歧兜底开条；user=用户插话 */
  origin?: 'challenge' | 'residual' | 'user' | string
  targetContributionId?: string
  challengedClaim?: string
  claimAgentIds?: string[]
  claimAgentNames?: string[]
  dissentAgentIds?: string[]
  dissentAgentNames?: string[]
  counterpointIds?: string[]
  /** 支持保留异议的证据句柄、文件、命令或显式“未核验” */
  evidence?: string
  /** 出现什么新证据时，提出者承诺重新判断 */
  flipCondition?: string
  /** 下一项可执行、能减少不确定性的核验动作 */
  verification?: string
  responseVerdict?: 'accept' | 'partial' | 'reject' | string
  responseEvidence?: string
  responseAgentIds?: string[]
  responseAgentNames?: string[]
  responseContributionIds?: string[]
  /** 该分歧是否实际阻塞过收口 */
  blocking?: boolean
  /** 台账去向：等待回应、撤回轮次或结案保留 */
  disposition?: string
  /** 撤回时引用的证据；空值表示翻转未举证 */
  resolutionEvidence?: string
  /** 同一分歧最近一次仍被保留的轮次 */
  lastSeenIn?: number
  /** open=仍待回应 / resolved=提出者已撤回 / dissent=结案仍保留 */
  status: 'open' | 'resolved' | 'dissent' | string
  resolvedAt?: number
  resolvedIn?: number
}

export interface PantheonSession {
  id: string
  title: string
  status: 'running' | 'completed' | 'failed' | 'cancelled' | 'waiting_input' | 'interrupted' | string
  phase: string
  currentRound?: number
  createdAt: number
  updatedAt: number
  request: PantheonStartRequest
  participants: PantheonParticipant[]
  events: PantheonEvent[]
  contributions: PantheonContribution[]
  verdict?: PantheonVerdict
  signoff?: PantheonSignOff
  /** 结案时没交出可用结论的席位（具名 + 原因） */
  gaps?: string[]
  /** 分歧台账：从「剩余分歧」协议行自动开条，逐轮保留去向 */
  issues?: PantheonIssue[]
  attestations?: PantheonAttestation[]
  verdictRevisions?: PantheonVerdictRevision[]
  resultPath?: string
  warnings?: string[]
  error?: string
}

export interface PantheonSessionSummary {
  id: string
  title: string
  workspace?: string
  status: string
  phase: string
  createdAt: number
  updatedAt: number
  agentCount: number
  verdictSummary?: string
  issueCount?: number
  openIssueCount?: number
  dissentCount?: number
  error?: string
}

export interface PantheonEvaluationRun {
  sessionId: string
  caseKey: string
  title: string
  variant: string
  status: string
  protocol: string
  preset: string
  agentIds?: string[]
  runtimeVersions?: Record<string, string>
  participantCount: number
  versionedParticipants: number
  expectedRounds: number
  actualRounds: number
  callCount: number
  retryCount: number
  errorCount: number
  toolCallCount: number
  wallDurationMs: number
  agentDurationMs: number
  gapCount: number
  discussionCount: number
  evidenceHandledCount: number
  unverifiedMentions: number
  userNoteCount: number
  issueCount: number
  resolvedIssueCount: number
  dissentIssueCount: number
  attestationCount: number
  unknownAttestations: number
  verdictPartial?: boolean
  verdictRevised?: boolean
  signOffDecision?: string
  runModes?: string[]
  createdAt: number
}

export interface PantheonEvaluationVariantSummary {
  variant: string
  sessions: number
  completedSessions: number
  signedOffSessions: number
  acceptedSessions: number
  avgRounds?: number
  avgWallDurationMs?: number
  avgCalls?: number
  gapSessions?: number
  dissentIssues?: number
  revisedVerdicts?: number
}

export interface PantheonEvaluationCaseCoverage {
  key: string
  title: string
  variants: string[]
  completedVariants?: string[]
  missingVariants?: string[]
}

export interface PantheonEvaluationReport {
  generatedAt: number
  requiredCases: number
  caseCount: number
  qualifiedCases: number
  requiredVariants: string[]
  unsupportedVariants?: string[]
  gateReady: boolean
  variants: PantheonEvaluationVariantSummary[]
  cases: PantheonEvaluationCaseCoverage[]
  runs: PantheonEvaluationRun[]
  warnings?: string[]
}
