// Package whisper — 全链路编排器 v3（完整对齐 ackem）
package whisper

import (
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/genui"
)

// ─── PreLLMResult ─────────────────────────────────────────────

type PreLLMResult struct {
	PsycheBlock  string
	SystemPrompt string
	// DynamicContext 每轮变化段（状态机/情绪/节奏/工作记忆/运行时上下文）。
	// KV 前缀稳定化（2026-11-01 提速刀）：这些段从 system 挪到本轮 user 消息
	// 前缀（消费方 whisperChat 拼接），system 只留跨轮稳定段——引擎前缀缓存
	// （llama-server --cache-reuse）跨轮命中，每轮 prefill 从全量降至新增量。
	DynamicContext string
	// RecentExchanges 会话历史（HistoryInMessages 开启时填充）：调用方据此构造
	// append-only 多轮 messages（system+旧历史跨轮不变→引擎前缀缓存命中），
	// 同时 runtimeHint 不再重复拼接「用户最近说的话」（历史已在 messages）。
	RecentExchanges []Exchange
	NewState        FullState
	Trace           TurnTrace
	Event           Event
	Silent          bool
	Rhythm          RhythmDecision
	Emergence       *EmergenceState
	DesireHints     []string
	AdultState      string
	IntensityMod    float64 // 强度调制参数（0.5~1.5），供 LLM 温度使用
	SkipLLM         bool
	RedlineReply    string
}

// ─── Orchestrator ─────────────────────────────────────────────

type Orchestrator struct {
	State         FullState
	SessionID     string
	Preset        PersonalityPreset
	AssistantName string // 助手自定义名字（空=回退"gaea"）
	WM            *WorkingMemory
	// MemoryPrefix 长期记忆的会话前缀（固化条目正文 + 索引）：app 层在实例建成后
	// 注入一次，之后不变，进 system 稳定段。2026-11-29 记忆体系重建：聊天与
	// 办公 / 文学共用 mnemo；本包不 import 它，只认这两块字符串。
	MemoryPrefix string
	// RecallMemory 本轮长期记忆召回（app 层注入 mnemo 会话的 Recall）。nil 或
	// 返回空串 = 本轮没有相关记忆。第二个返回值是本轮注入的记忆名（追踪页用）。
	RecallMemory func(query string) (string, []string)
	// HistoryInMessages 历史走真实 append-only messages（调用方经
	// PreLLMResult.RecentExchanges 构造），runtimeHint 不再拼最近对话。
	// KV 前缀稳定化二刀（2026-11-01 提速）。
	HistoryInMessages bool
	// PromptHistory 提示历史快照（HistoryInMessages 配套，四刀）：存每轮
	// **实际发送的 user 内容**（含动态上下文前缀）与 assistant 回复原文，
	// append-only + 滞回裁剪（满 HistoryMaxTurns 裁到 HistoryKeepTurns）。
	// 不能用 WM 环形缓冲替代：①环形每轮滚动，历史头部每轮变，前缀缓存
	// 永远无法命中；②WM 存原始 userMsg，与本轮实际发送内容（含动态前缀）
	// 字节不一致，前缀在轮尾即断。裁剪轮付一次全量 prefill，其余轮前缀
	// 全命中。
	PromptHistory    []Exchange
	HabitsStore      *HabitsStore // 用户作息 / 勿扰习惯（行为特性，不是人格记忆）
	EngineID         string
	ModelName        string // v5.66: 轻语专属 LLM 模型名
	ImageModelName   string // v5.66: 轻语专属生图模型名
	AdultMode        bool
	DataRoot         string // v5.41: SQLite 持久化数据根目录
	// v5.43: 桌面助手子系统
	ConfirmSvc    *ConfirmService      // 确认服务
	DeliveryCoord *DeliveryCoordinator // 消息分发协调
	// 情绪涌现追踪（每会话独立）
	recentEventTypes           []string
	consecutiveMeaningfulCount int
	consecutiveVulnerableCount int

	// 成人模式持久状态
	adultStateStr              string
	adultBudget                float64
	adultLockTurns             int
	adultConsecutiveVulnerable int
	adultLastRejectedTurn      int

	// T7-1.1 并发正确性：
	// mu 串行化同一会话的回合处理（GUI/微信/语音三个入口汇聚到 WhisperChat，
	// 由 app 层持锁调用）；异步持久化协程经 CloneFullState 快照读取，不持本锁。
	mu sync.Mutex
	// rhythm 节奏连续计数器（本会话独立，修复包级全局串台）。
	rhythm RhythmCounters
	// habitsRestored 标记启动后首回合已从 State 回填过习惯库（幂等）。
	habitsRestored bool
}

const (
	intensityBudgetMax       = 60.0
	intensityRecoveryPerTurn = 3.0
	negativeLockTurns        = 3
)

// DeliveryContractClause 任务交付合同（众神殿 2026-11-06 续议场
// pan_1793937333999_cbcaf91b977f 裁决 P0，进度计划 4.3）：角色聊天「写诗/
// 写文只会输出口头禅」坏例的常量修复。staticParts 最前 prepend，跨轮字节
// 稳定（进
// KV 前缀），一处刀同时覆盖模板命中/默认 gaea/自定义角色三条角色路径
// （三者都经 BuildPresetVoiceGuide→staticParts）。要件按裁决
// conditions：窄触发（只认对方明确要求的可验收文本作品，不用动词表
// 自动分类）、完整交付本体、禁只承诺不写/原样重发、人格情绪示例口头
// 篇幅只约束措辞、安全与关系边界不让路、无明确要求时本条不生效。
// 前插只为覆盖，不宣称位置=语义优先级（该案已淘汰）。正文直写、不用
// 围栏包裹是实弹新证（whisper_bokke 轮7 作品进 genui 围栏→入口不渲染
// →「没看见」→轮9 原样重发→轮10 彻底不交付）。
const DeliveryContractClause = "【交付职责】当对方明确要求一件可验收的文本作品时（例如写/说一首诗或词、写/说一段文字或散文、写一篇文章/介绍/总结、写一条短信、改写一段文字、来一段、来一首），你必须当场完整交付作品本体：体裁与结构按对方的要求写全（如绝句写满四句），作品正文直接写在回复正文中，不用围栏、代码块或卡片包裹，也不用寒暄、推脱、口头禅或角色语气词代替正文；对方不满意并要求重写时，上一轮作品作废：下一次必须从头写一件内容不同的新作品，不能原样重发，也不能复用上一轮的诗句或句子，更不能只说「我重新写」却不写。你的人格、情绪、说话风格、口头禅习惯和篇幅偏好只决定措辞与语气，不是推迟、缩短或拒绝交付的理由；人格姿态放在交付之后表达——先用作品本体回应，再用你自己的口吻收尾，不得用推脱、安抚或姿态句（如「安静听着」「别吵」「再等等」）代替交付。安全、法律与关系边界的要求不因此让路。对方没有明确要求作品时，本条不生效，照常自然聊天。"

// LockTurn 串行化同一会话的回合处理（T7-1.1）。三个并发入口
// （GUI 聊天 / 微信回调 / 语音）都汇聚到 app 层 WhisperChat，调用方
// 在回合开始前 LockTurn、结束后 UnlockTurn。异步持久化协程不持此锁
// （经 CloneFullState 快照读取），避免阻塞下一轮。
func (o *Orchestrator) LockTurn()   { o.mu.Lock() }
func (o *Orchestrator) UnlockTurn() { o.mu.Unlock() }

func NewOrchestrator(sessionID string, preset PersonalityPreset) *Orchestrator {
	personality := DefaultPersonalitySlice(preset.ID)
	return &Orchestrator{
		State:            DefaultFullState(personality),
		SessionID:        sessionID,
		Preset:           preset,
		WM:               NewWorkingMemory(),
		HabitsStore:      NewHabitsStore(),
		ConfirmSvc:       NewConfirmService(),
		DeliveryCoord:    NewDeliveryCoordinator(),
		AdultMode:        true, // 产品决策：成人内容默认开启（个人非商用定位，见 docs/ADULT_MODE.md）
		adultBudget:      intensityBudgetMax,
	}
}

// ─── PreLLMTurn ───────────────────────────────────────────────

// RecordPromptTurn 追加一轮提示历史（HistoryInMessages 配套，四刀）：在 LLM
// 回复成功后调用，userText 必须传**本轮实际发送的 user 消息内容**（含动态
// 上下文前缀），保证下一轮前缀与本轮尾部逐字节衔接（KV 命中前提）。滞回
// 裁剪：满 HistoryMaxTurns 一次性裁到 HistoryKeepTurns（裁剪轮付一次全量
// prefill，其余轮前缀全命中；短会话不触发裁剪）。
func (o *Orchestrator) RecordPromptTurn(turnIndex int, userText, assistantText string) {
	if strings.TrimSpace(userText) == "" && strings.TrimSpace(assistantText) == "" {
		return
	}
	o.PromptHistory = append(o.PromptHistory, Exchange{
		TurnIndex:     turnIndex,
		UserText:      userText,
		AssistantText: assistantText,
	})
	if len(o.PromptHistory) > HistoryMaxTurns {
		o.PromptHistory = append([]Exchange(nil), o.PromptHistory[len(o.PromptHistory)-HistoryKeepTurns:]...)
	}
}

func (o *Orchestrator) PreLLMTurn(userMsg string) PreLLMResult {
	// 启动后首回合：从 State 回填习惯库（勿扰 / 作息，fail-open）。必须在读
	// State 之前执行——State.Habits 已由 restoreWhisperState 装载。
	o.restoreHabitsFromState()

	now := time.Now()
	state := o.State
	turnIndex := state.Counters.TotalTurns + 1

	// ═══ 会话复位 ═══
	if turnIndex == 1 {
		o.rhythm.Reset()
		// 包级 ResetEmergenceTracking 已随 IN4-02 删除：涌现追踪状态只在
		// Orchestrator 实例字段（o.recentEventTypes 等），随实例存亡。
	}

	// ═══ 涌现恢复：处理关机/休眠后的涌现状态 ═══
	if state.EmergencePersistence != nil && state.EmergencePersistence.Active != nil {
		active := state.EmergencePersistence.Active
		hoursSinceStart := time.Since(active.StartedAt).Hours()
		if active.Phase == "dissolved" || active.Phase == "broken" {
			state.EmergencePersistence.Active = nil
		} else if hoursSinceStart > 2 {
			active.Phase = "fading"
			active.RoundsInPhase = 0
		} else if active.Phase == "sustained" || active.Phase == "rising" {
			active.Intensity = clampF(active.Intensity-0.15, 0, 1)
		}
	}

	// ═══ L0 事件解释 ═══
	// 人格记忆已退役（2026-11-29 记忆体系重建）：记忆不再喂信任度，事件解释
	// 只看关系状态自身的信任值。
	effectiveTrust := state.Relationship.Trust
	event := InterpretInput(userMsg, effectiveTrust)
	eventType := string(event.Type)
	o.recentEventTypes = append(o.recentEventTypes, eventType)
	if len(o.recentEventTypes) > 10 {
		o.recentEventTypes = o.recentEventTypes[len(o.recentEventTypes)-10:]
	}
	isMeaningful := eventType == "vulnerable" || eventType == "praise" || eventType == "apology"
	if isMeaningful {
		o.consecutiveMeaningfulCount++
	} else {
		o.consecutiveMeaningfulCount = 0
	}
	if eventType == "vulnerable" {
		o.consecutiveVulnerableCount++
	} else if eventType == "hurtful" || eventType == "cold" {
		o.consecutiveVulnerableCount = 0
	}

	// ═══ 红线熔断 ═══
	if event.IsExtremeRedline {
		return o.redlineResult(now, event, turnIndex)
	}
	dndResult := IsDNDMessage(userMsg)
	if dndResult.Detected {
		now := time.Now()
		weekday := int(now.Weekday())
		var expiresAt int64
		if dndResult.Hours > 0 {
			expiresAt = now.Add(time.Duration(dndResult.Hours) * time.Hour).UnixMilli()
		}
		o.HabitsStore.Upsert(UserHabit{
			Type:            "dnd",
			Scope:           "short_term",
			Weekday:         &weekday,
			HourStart:       now.Hour(),
			HourEnd:         now.Hour() + dndResult.Hours,
			Confidence:      0.7,
			OccurrenceCount: 1,
			FirstSeenAt:     now.UnixMilli(),
			LastConfirmedAt: now.UnixMilli(),
			ExpiresAt:       &expiresAt,
			Source:          "detected",
		})
	}
	// ═══ 主动门控：推送 aff 历史 ═══
	PushAffToHistory(state.Emotion.Aff)

	// ═══ 反差人格渐变（hiddenRatio）════
	hiddenPersona := o.Preset.HiddenPersona
	effSens := state.Personality.S
	if o.AdultMode && hiddenPersona != nil {
		delta := -0.05
		if event.IsAdultContent {
			delta = 0.15
		}
		r := clampF(state.Personality.HiddenRatio+delta, 0, 1)
		h := hiddenPersona
		effSens = state.Personality.S*(1-r) + h.S*r
		state.Personality.HiddenRatio = r
		state.Personality.T = clampF(state.Personality.T*(1-r)+h.T*r, -100, 100)
		state.Personality.I = clampF(state.Personality.I*(1-r)+h.I*r, -100, 100)
		state.Personality.S = effSens
		state.Personality.O = clampF(state.Personality.O*(1-r)+h.O*r, -100, 100)
		state.Personality.R = clampF(state.Personality.R*(1-r)+h.R*r, -100, 100)
	}

	// ═══ L1 关系 + L2 情绪 ═══
	newL1 := UpdateRelationship(event, state.Relationship)
	mod := ComputeModulation(newL1)
	sign := SignForMomentum(event)
	extAtmo := UpdateExternalAtmosphere(sign, event.Intensity, state.ExternalAtmosphere)

	emotionOpts := &EmotionStepOpts{
		SessionID:       o.SessionID,
		TurnIndex:       turnIndex,
		DecayMultiplier: 1.0,
		Sensitivity:     effSens,
		PersonalityTags: o.Preset.Tags,
	}
	newEmotion := EmotionStep(event, mod, state.Emotion, emotionOpts)

	// ═══ v5.40: 周日情绪偏移 ═══
	weekdayBias := ComputeWeekdayMoodBias(int(now.Weekday()))
	if weekdayBias != 0 {
		newEmotion.Aff += weekdayBias
	}

	// ═══ 重逢 boost ═══
	gapHours := time.Since(state.LastActive).Hours()
	if state.Counters.TotalTurns > 0 && gapHours >= 1 {
		o.applyReunionBoost(&newEmotion, gapHours)
	}

	// ═══ L3 表达参数 + 沉默 + 屏障 ═══
	expr := EmoToExpression(newEmotion.PrimaryLabel, newL1.Stage)
	silent := CalcSilence(event, newL1.Rifts, newEmotion.Aro, newL1.Stage, o.AdultMode,
		&struct {
			SessionID string
			TurnIndex int
		}{o.SessionID, turnIndex})
	barrier := ComputeBarrierAwareness(newEmotion.Aff, newL1.Trust, newL1.Stage, newL1.SharedEventsCount, o.Preset.Label)

	// ═══ 成人模式 ═══
	adultState := "NORMAL"
	adultProactiveLevel := "none"
	if o.AdultMode {
		adultState, adultProactiveLevel = o.runAdultModeFSM(event, eventType, &newEmotion, turnIndex)
	}

	// ═══ 情绪涌现 ═══
	emergence := o.runEmergence(state, newEmotion, newL1, eventType, turnIndex)

	// ═══ 欲望栈 ═══
	newDesireStack, desireHints := UpdateDesireStack(state.DesireStack, userMsg, event, newL1, turnIndex)

	rhythm := DecideRhythm(RhythmInput{
		Aro: newEmotion.Aro, Aff: newEmotion.Aff, Stage: newL1.Stage,
		PersonalityID: o.Preset.ID, Sincerity: event.Sincerity, Intensity: event.Intensity,
	}, &o.rhythm)

	// ═══ psycheBlock 组装 ═══
	// KV 前缀稳定化（2026-11-01 提速刀）：psycheBlock 头部是每轮必变的情绪/
	// 心境块，稳定段（产品守卫/Canon/创造者记忆）混拼在其后会被连带打掉
	// 引擎前缀缓存。故拆两路：稳定身份段入 psycheStatic（进 system 稳定前缀，
	// 跨轮命中），psycheBlock 只留动态段（经 PreLLMResult.DynamicContext 挪到
	// 本轮 user 消息前缀）。段落集合零删改，纯位置重组。
	psycheBlock := BuildPsycheBlock(newEmotion, mod, expr, silent, barrier.Hint, emergence)

	// 产品身份守卫（稳定身份段）
	psycheStatic := InjectProductGuard("")

	// Canon 身份块（Stranger 阶段使用防护版本；稳定身份段）
	if ShouldInjectStrangerGuard(newL1.Stage) {
		psycheStatic += "\n\n" + BuildStrangerGuardBlock(o.Preset.Label)
	} else {
		psycheStatic += "\n\n" + BuildAckemCanonBlock(o.Preset.Label, o.AssistantName)
	}

	// 创造者记忆块（稳定身份段）
	if seeds := DefaultCreatorSeeds(); len(seeds) > 0 {
		psycheStatic += "\n\n" + BuildCreatorMemoryBlock(seeds)
	}

	// 策略注入
	psycheBlock, strategyLevel := o.injectStrategy(psycheBlock, silent)

	// 话题仲裁 — 使用策略模块
	topicInjection := o.resolveTopicInjection(emergence, desireHints)
	if topicInjection != "" {
		psycheBlock += topicInjection
	}

	// 时间感知：特殊日期 + 种子块（初次见面纪念日与角色生日来自 companion_state；
	// 人格记忆的时间锚点已随记忆退役）
	temporalSignal := DetectSpecialDates(now, state.FirstMetDate, state.AckemBirthday)
	if seed := BuildTemporalSeedTierBBlock(temporalSignal); seed != "" {
		psycheBlock += "\n" + seed
	}

	psycheBlock += "\n\n" + FormatTimeContextBlock(time.Now())
	psycheBlock = o.injectPersonaGuard(psycheBlock, newEmotion)

	// 主动门控评估（v4.8.3：助手人格 gaea 豁免——silent/whisper 策略为陪伴
	// 场景设计，新关系冷启动时会把助手回复压成一句话，与「结论先行」人设
	// 冲突；微信实测「你会什么」只回 45 字即此因）。
	gate := EvaluateProactiveGate(newEmotion.Aff, newEmotion.Aro, newEmotion.Sec,
		newL1.Trust, newL1.Rifts, newL1.Stage, timeOfDayKey(), o.AdultMode)
	gateLevel := gate.Level
	if o.Preset.ID != "gaea" {
		// 臂B刀④（DSH 共识案）：长度节奏与话题禁令拆分——可以限长，不能禁止
		// 接话或开新话题；压制行保留简短倾向但必须回应用户这句话。
		if gate.Level == "silent" {
			psycheBlock += "\n\n【本轮策略 · silent】本轮回复简短自然即可，但用户这句话要好好回应。"
		} else if gate.Level == "whisper" {
			psycheBlock += "\n\n【本轮策略 · whisper】你们还不太熟，语气克制些，但别敷衍用户的话。"
		}
	}

	// 强度调制 — 使用外部模块
	intensityMod := ComputeIntensityModifier(newEmotion.Aff, newEmotion.Aro, newEmotion.Dom,
		newL1.Stage, timeOfDayKey(), temporalSignal != nil, false)

	// 成人模式
	if o.AdultMode && adultProactiveLevel != "none" {
		psycheBlock += BuildAdultModeSection(o.Preset.ID, AdultState(adultState), adultProactiveLevel)
	}

	// 用户啰嗦度（v4.8.3：短但含疑问的消息豁免镜像——「你是谁/你会什么」
	// 是提问不是寒暄，≤15 字钳制会把答案掐死。臂B刀③：祈使/任务句同豁免
	// ——「讲一个短故事」6 字也会吃钳制，15 字装不下故事，实弹 G3 桶 20/46
	// 命中的主力面；限长保留给纯寒暄，办事句不设上限）。
	clampInjected := DetectUserVerbosity(userMsg) == "terse" && !isShortQuestion(userMsg) && !IsImperativeOrTask(userMsg)
	if clampInjected {
		psycheBlock += "\n\n用户回复简短，你的回复也要简短，不超过15字。"
	}

	// 心理健康软关注
	if DetectSoftConcern(userMsg) {
		psycheBlock += "\n\n【注意】ta可能有些累了。温柔地回应，但不要追问。"
	}

	// 重逢冲击注入
	if state.Counters.TotalTurns > 0 && gapHours >= 1 {
		if shock := ComputeReunionShock(gapHours); shock != nil {
			psycheBlock += BuildReunionInjection(*shock, o.Preset)
		}
	}

	// gaea主动消息评估
	if proactive := ComposeProactiveMessage(gate, newEmotion.Aff, newEmotion.Sec,
		newL1.Trust, newL1.Stage, timeOfDayKey(), gapHours, emergence != nil,
		o.Preset.ID); proactive != nil && proactive.ShouldSend {
		psycheBlock += "\n\n" + proactive.PromptHint
	}

	// ═══ 更新状态 ═══
	newState := state
	newState.Relationship = newL1
	newState.Emotion = newEmotion
	newState.Counters.TotalTurns = turnIndex
	newState.Counters.ConsecutiveMeaningfulTurns = o.consecutiveMeaningfulCount
	newState.LastActive = now
	newState.ExternalAtmosphere = extAtmo
	newState.DesireStack = newDesireStack
	if emergence != nil {
		newState.EmergencePersistence = &EmergencePersistence{Active: emergence}
	}
	if state.FirstMetDate == nil {
		newState.FirstMetDate = &now
	}
	if state.AckemBirthday == nil {
		// 众神殿刀2：删除「nil→当前时间」隐式默认——首聊时刻被写成生日，首日
		// 第 2 轮起经 temporal_date.go 确定性注入假事实「我的生日」（存量 6/6
		// 会话 ackemBirthday==firstMetDate 实证）。gaea 显式接内置生日 06-11
		//（死常量首次接线）；其余角色默认不注入，待显式配置。
		if o.Preset.ID == "gaea" {
			if bd, err := ParseAckemBirthdayMMDD(AckemBirthdayMMDD, now); err == nil {
				newState.AckemBirthday = &bd
			}
		}
	}
	if state.OriginExposure == nil {
		newState.OriginExposure = DefaultOriginExposure()
	}

	// 性格漂移 + 用户画像 + OEG
	o.applyPeriodicDrift(&newState, turnIndex)
	newState.UserProfile = UpdateUserProfile(newState.UserProfile, eventType, event.Intensity, newL1, turnIndex)
	fatherRef := DetectFatherRef(userMsg)
	newState.OriginExposure = AdvanceOriginStreak(newState.OriginExposure, fatherRef != nil, turnIndex)
	o.State = newState

	// ═══ 长期记忆召回（mnemo 会话，经 RecallMemory 接缝；没有装配就没有这一段）═══
	tierBBlock, injectedMems := o.buildTierBBlock(userMsg)
	// ═══ Tier A gaea快照（五刀双路：固定段进 system，动态段随本轮）═══
	tierAStatic, tierADyn := o.buildTierASnapshot(newL1, newEmotion)

	// ═══ 组装 system prompt（KV 前缀稳定化双路，见 psycheBlock 组装处注释）═══
	// 稳定路（system，跨轮字节不变→引擎前缀缓存命中）：交付合同+voiceGuide+
	// 身份段+长期记忆前缀+tierA 固定段（行为优先级/人格基底）+GenUI；
	// 动态路（DynamicContext→本轮 user 消息前缀）：状态机/情绪/节奏/工作记忆/
	// 运行时上下文——每轮必变，挪出 system 保住前缀（交付合同为常量段，
	// 2026-11-06 交付合同刀追加，其余段落集合与旧实现完全一致）。
	voiceGuide := BuildPresetVoiceGuide(o.Preset, o.AdultMode)
	var staticParts []string
	staticParts = append(staticParts, DeliveryContractClause)
	for _, p := range []string{voiceGuide, strings.TrimPrefix(psycheStatic, "\n\n"), strings.TrimSpace(o.MemoryPrefix), tierAStatic} {
		if p != "" {
			staticParts = append(staticParts, p)
		}
	}
	// GenUI 结构化呈现规则（蒸馏 dsh-genui）：人格模式只在复盘/清单/数据
	// 回顾类内容使用，气氛与情感对话绝不输出围栏。
	// 交付合同残刀（2026-11-06 用户实机 t13/t14 病例）：作品被塞围栏=入口不
	// 渲染→「没看见」——作品正文明示禁入围栏（与合同「正文直写」同向）。
	staticParts = append(staticParts, "轻语对话提醒：GenUI ```genui 围栏只在复盘/清单/选项/数据回顾类内容使用；作品正文与诗一律直接写在回复正文中，绝不放进围栏，气氛与情感对话也绝不使用。\n\n"+genui.ChatRule)

	var dynParts []string
	for _, p := range []string{tierADyn, psycheBlock} {
		if p != "" {
			dynParts = append(dynParts, p)
		}
	}
	if rhythm.Mode != RhythmDefault {
		dynParts = append(dynParts, rhythm.Instruction)
	}
	if tierBBlock != "" {
		dynParts = append(dynParts, tierBBlock)
	}
	// ═══ v5.41: 运行时上下文注入 ═══
	// KV 前缀稳定化二刀：HistoryInMessages 开启时历史走真实 append-only
	// messages（经 RecentExchanges 暴露），runtimeHint 不再拼「用户最近说的
	// 话」（同一内容进 messages 前缀，每轮命中而非重算）。
	var recentExchanges []Exchange
	if o.HistoryInMessages {
		// 四刀：提示历史用自维护 append-only 快照（见 PromptHistory 字段注释），
		// 非 WM 环形缓冲（滚动+存原始消息两宗罪都打掉前缀命中）。
		recentExchanges = o.PromptHistory
		if !o.State.LastActive.IsZero() {
			rcInput := BuildRuntimeContextInput{
				SessionID:           o.SessionID,
				LastActiveAt:        o.State.LastActive,
				RecentUserExchanges: nil, // 历史已走 messages，不再重复拼 hints
				GameActive:          false,
				Now:                 now,
			}
			runtimeCtx := BuildRuntimeContext(rcInput)
			runtimeHint := FormatRuntimeContextHint(runtimeCtx)
			if runtimeHint != "" {
				dynParts = append(dynParts, runtimeHint)
			}
		}
	} else if !o.State.LastActive.IsZero() {
		var recentTexts []string
		if o.WM != nil {
			recentExchanges = o.WM.GetRecent(o.SessionID)
			for _, ex := range recentExchanges {
				if ex.UserText != "" {
					recentTexts = append(recentTexts, ex.UserText)
				}
			}
		}
		rcInput := BuildRuntimeContextInput{
			SessionID:           o.SessionID,
			LastActiveAt:        o.State.LastActive,
			RecentUserExchanges: recentTexts,
			GameActive:          false,
			Now:                 now,
		}
		runtimeCtx := BuildRuntimeContext(rcInput)
		runtimeHint := FormatRuntimeContextHint(runtimeCtx)
		if runtimeHint != "" {
			dynParts = append(dynParts, runtimeHint)
		}
	}

	systemPrompt := strings.Join(staticParts, "\n\n")
	dynamicContext := strings.Join(dynParts, "\n\n")

	// ═══ 追踪 ═══
	trace := TurnTrace{
		Turn: turnIndex,
		L0:   TurnTraceL0{Type: event.Type, Intensity: event.Intensity, Sincerity: event.Sincerity},
		L1:   TurnTraceL1{Trust: newL1.Trust, Rifts: newL1.Rifts, Stage: newL1.Stage, Atmosphere: newL1.Atmosphere},
		L2:   TurnTraceL2{Aff: newEmotion.Aff, Sec: newEmotion.Sec, Aro: newEmotion.Aro, Dom: newEmotion.Dom, Label: newEmotion.PrimaryLabel},
		L3: TurnTraceL3{Silent: silent, TierBChars: len(psycheBlock), FactsUsed: len(injectedMems),
			GateLevel: gateLevel, StrategyLevel: strategyLevel, ClampInjected: clampInjected, InjectedFactIDs: injectedMems},
		L4: TurnTraceL4{Wrote: false},
	}
	trace.Timestamp = &now
	LogTurn(trace)

	return PreLLMResult{
		PsycheBlock:     psycheStatic + "\n\n" + psycheBlock,
		SystemPrompt:    systemPrompt,
		DynamicContext:  dynamicContext,
		RecentExchanges: recentExchanges,
		NewState:        newState,
		Trace:           trace,
		Event:           event,
		Silent:          silent,
		Rhythm:          rhythm,
		Emergence:       emergence,
		DesireHints:     desireHints,
		AdultState:      adultState,
		IntensityMod:    intensityMod,
	}
}

// ─── 红线熔断 ────────────────────────────────────────────────

func (o *Orchestrator) redlineResult(now time.Time, event Event, turnIndex int) PreLLMResult {
	state := o.State
	newState := state
	newState.Counters.TotalTurns = turnIndex
	newState.LastActive = now
	o.State = newState

	psycheBlock := "【心理状态 · 仅作演绎参考】\n" +
		"用户刚才对你说了极端的话。冷静回应：不对攻击做任何情绪反应，不反驳不辩解。\n" +
		"简单说一句平静的话，表示你在但不继续这个话题。\n" +
		"引导ta停下来寻求帮助。"

	trace := TurnTrace{
		Turn: turnIndex,
		L0:   TurnTraceL0{Type: event.Type, Intensity: event.Intensity, Sincerity: event.Sincerity},
		L1:   TurnTraceL1{Trust: state.Relationship.Trust, Rifts: state.Relationship.Rifts, Stage: state.Relationship.Stage},
		L2:   TurnTraceL2{Aff: -8, Sec: -8, Aro: 6, Dom: 5, Label: "CALM_RATIONAL"},
		L3:   TurnTraceL3{Silent: true},
		L4:   TurnTraceL4{Wrote: false},
	}
	trace.Timestamp = &now

	return PreLLMResult{
		PsycheBlock: psycheBlock, SystemPrompt: psycheBlock, NewState: newState,
		Trace: trace, Event: event, Silent: true, SkipLLM: true,
	}
}

// ─── 重逢 boost ──────────────────────────────────────────────

func (o *Orchestrator) applyReunionBoost(emotion *EmotionState, gapHours float64) {
	if gapHours < 24 {
		emotion.Aff = clampF(emotion.Aff+ReunionAffBoost, -100, 100)
		emotion.Sec = clampF(emotion.Sec+ReunionSecBoost, -100, 100)
	} else if gapHours < 72 {
		emotion.Aff = clampF(emotion.Aff+ReunionAffBoost*1.5, -100, 100)
	} else {
		emotion.Aro = clampF(emotion.Aro+3, -100, 100)
	}
}

// ─── 性格漂移 ────────────────────────────────────────────────

func (o *Orchestrator) applyPeriodicDrift(state *FullState, turnIndex int) {
	if state.PersonalityBaseline == nil {
		return
	}
	baseline := state.PersonalityBaseline
	shouldDrift := turnIndex == 20 || (turnIndex > 20 && (turnIndex-20)%int(DriftCheckInterval) == 0)
	if !shouldDrift {
		return
	}
	drift := func(v float64, salt string, ref float64) float64 {
		u := UnitNoise01(o.SessionID, turnIndex, salt)
		if u > 0.5 {
			return clampF(v+DriftDelta, ref-DriftMaxAbsolute, ref+DriftMaxAbsolute)
		}
		return clampF(v-DriftDelta, ref-DriftMaxAbsolute, ref+DriftMaxAbsolute)
	}
	state.Personality.T = drift(state.Personality.T, "T", baseline.T)
	state.Personality.I = drift(state.Personality.I, "I", baseline.I)
	state.Personality.S = drift(state.Personality.S, "S", baseline.S)
	state.Personality.O = drift(state.Personality.O, "O", baseline.O)
	state.Personality.R = drift(state.Personality.R, "R", baseline.R)
}

// ─── 强度调制 ────────────────────────────────────────────────

func (o *Orchestrator) computeIntensityMod(emotion EmotionState, l1 L1State) float64 {
	aroFactor := clampF(0.8+mathAbs(emotion.Aro)/100*0.7, 0.8, 1.5)
	stageFactor := 1.0
	if l1.Stage == StageIntimate {
		stageFactor = 1.2
	} else if l1.Stage == StageStranger {
		stageFactor = 0.8
	}
	adultOffset := 0.0
	if o.AdultMode && o.adultStateStr != "NORMAL" {
		adultOffset = 0.15
	}
	return clampF(aroFactor*stageFactor+adultOffset, 0.5, 1.5)
}

// ─── 成人模式 FSM ────────────────────────────────────────────

func (o *Orchestrator) runAdultModeFSM(event Event, eventType string, emotion *EmotionState, turnIndex int) (string, string) {
	currentTurn := turnIndex
	previousState := o.adultStateStr
	if o.adultStateStr == "" {
		o.adultStateStr = "NORMAL"
	}

	hardStop := eventType == "extreme_redline" || eventType == "hurtful"
	rejected := eventType == "cold" && (event.IsAdultContent || previousState == "FLIRTING" || previousState == "INTIMATE")

	if hardStop {
		o.adultStateStr = "NORMAL"
		o.adultLockTurns = 3
		o.adultBudget = 0
		o.adultLastRejectedTurn = currentTurn
	}
	if rejected {
		o.adultStateStr = "NORMAL"
		o.adultLockTurns = maxInt(o.adultLockTurns, 3)
		o.adultLastRejectedTurn = currentTurn
	}

	if eventType == "vulnerable" {
		o.adultConsecutiveVulnerable++
	} else {
		o.adultConsecutiveVulnerable = 0
	}
	if !hardStop && !rejected && o.adultConsecutiveVulnerable >= 3 {
		o.adultLockTurns = negativeLockTurns
	}
	if !hardStop && !rejected && o.adultLockTurns > 0 {
		o.adultLockTurns--
	}
	if o.adultBudget < intensityBudgetMax {
		o.adultBudget = clampF(o.adultBudget+intensityRecoveryPerTurn, 0, intensityBudgetMax)
	}

	score := (emotion.Aff+100)/200*0.5 + (emotion.Sec+100)/200*0.3
	if event.IsAdultContent {
		score += 0.3
	}
	if o.adultLockTurns > 0 || (o.adultLastRejectedTurn > 0 && currentTurn-o.adultLastRejectedTurn <= 3) {
		score = 0
	}

	level := "none"
	switch {
	case score >= 0.75:
		level = "high"
	case score >= 0.55:
		level = "medium"
	case score >= 0.3:
		level = "light"
	}

	cost := map[string]float64{"high": 15, "medium": 10, "light": 5, "none": 0}[level]
	if cost > 0 && o.adultBudget >= cost {
		o.adultBudget -= cost
	} else if level != "none" {
		level = "light"
	}

	if o.adultLockTurns > 0 || hardStop || rejected {
		o.adultStateStr = "NORMAL"
	} else if event.IsAdultContent && level != "none" {
		if score >= 0.75 {
			o.adultStateStr = "INTIMATE"
		} else if score >= 0.55 {
			o.adultStateStr = "FLIRTING"
		}
	} else if level == "high" && o.adultStateStr == "NORMAL" {
		o.adultStateStr = "FLIRTING"
	} else if level == "none" && (o.adultStateStr == "FLIRTING" || o.adultStateStr == "INTIMATE") {
		o.adultStateStr = "AFTERCARE"
		emotion.Aff = clampF(emotion.Aff+3, -100, 100)
		emotion.Sec = clampF(emotion.Sec+5, -100, 100)
		emotion.Aro = clampF(emotion.Aro-10, -100, 100)
	}

	return o.adultStateStr, level
}

// ─── 情绪涌现 ────────────────────────────────────────────────

func (o *Orchestrator) runEmergence(state FullState, emotion EmotionState, l1 L1State, eventType string, turnIndex int) *EmergenceState {
	ctx := EmergenceContext{
		Emotion:                    emotion,
		Stage:                      l1.Stage,
		Trust:                      l1.Trust,
		Atmosphere:                 string(l1.Atmosphere),
		TimeOfDay:                  timeOfDayKey(),
		DaysSinceMet:               daysSince(state.FirstMetDate),
		RecentEventTypes:           o.recentEventTypes,
		ConsecutiveMeaningfulTurns: o.consecutiveMeaningfulCount,
		ConsecutiveVulnerableTurns: o.consecutiveVulnerableCount,
		CurrentTurn:                turnIndex,
	}
	if state.EmergencePersistence != nil && state.EmergencePersistence.Active != nil {
		ctx.LastEmergence = &struct {
			Type string
			Turn int
		}{
			Type: string(state.EmergencePersistence.Active.Type),
			Turn: state.Counters.TotalTurns,
		}
	}
	emergence := EvaluateEmergence(ctx, eventType)

	if state.EmergencePersistence != nil && state.EmergencePersistence.Active != nil {
		active := state.EmergencePersistence.Active
		interrupt := CheckEmergenceInterrupt(eventType, o.recentEventTypes)
		switch interrupt {
		case "break":
			active.Phase = "broken"
			active.Intensity = 0
		case "fade":
			active.Phase = "fading"
		default:
			advanced := AdvanceEmergencePhase(*active)
			advanced = ApplyUserResponseToEmergence(advanced, eventType, o.consecutiveMeaningfulCount, o.consecutiveVulnerableCount, o.recentEventTypes)
			active = &advanced
		}
		if emergence == nil && active.Phase != "broken" && active.Phase != "dissolved" {
			emergence = active
		}
	}
	return emergence
}

// ─── 策略注入 ────────────────────────────────────────────────

func (o *Orchestrator) injectStrategy(psycheBlock string, silent bool) (string, string) {
	level := "proactive"
	if silent {
		level = "silent"
	} else if o.State.Relationship.Stage == StageStranger {
		level = "whisper"
	}
	switch level {
	case "silent":
		// 臂B刀④：与 gate 段同口径拆分（限长不禁话题，回应用户句为义务）。
		psycheBlock += "\n\n【本轮策略 · silent】本轮回复简短自然即可，但用户这句话要好好回应。"
	case "whisper":
		psycheBlock += "\n\n【本轮策略 · whisper】你们还不太熟，语气克制些，但别敷衍用户的话。"
	case "proactive":
		psycheBlock += "\n\n【本轮策略 · proactive】可以适当多聊几句。"
	}
	return psycheBlock, level
}

// ─── 话题仲裁 ────────────────────────────────────────────────

func (o *Orchestrator) resolveTopicInjection(emergence *EmergenceState, desireHints []string) string {
	if o.State.Relationship.Stage == StageStranger && len(desireHints) == 0 && emergence == nil {
		return ""
	}

	type candidate struct {
		source, topic string
		weight        float64
	}
	var cs []candidate
	if emergence != nil {
		cs = append(cs, candidate{"emergence", "此刻的感受", 0.7})
	}
	for i, h := range desireHints {
		if i < 2 {
			cs = append(cs, candidate{"desire", h, 0.5})
		}
	}
	cs = append(cs, candidate{"casual", "自然回应", 0.3})
	if len(cs) == 0 {
		return ""
	}

	best := cs[0]
	for _, c := range cs[1:] {
		if c.weight > best.weight {
			best = c
		}
	}
	if best.source == "casual" {
		return ""
	}
	switch best.source {
	case "emergence":
		return "\n\n【心里的感觉】" + best.topic + "（自然地流露）"
	case "desire":
		return "\n\n【想做的事】" + best.topic + "（自然地融入对话）"
	}
	return ""
}

// ─── Tier A gaea快照 ─────────────────────────────────────────

func (o *Orchestrator) buildTierASnapshot(l1 L1State, emotion EmotionState) (staticPart, dynamicPart string) {
	// 优先使用完整模板+情绪融合
	if tmpl, ok := PersonalityTemplates[o.Preset.ID]; ok {
		// 检测用户是否道歉
		isApology := false
		if len(o.recentEventTypes) > 0 {
			last := o.recentEventTypes[len(o.recentEventTypes)-1]
			isApology = last == "apology"
		}

		// 用户啰嗦度
		verbosity := "normal"
		if o.State.Counters.TotalTurns > 0 {
			// 基于工作时长估计，简单处理
			verbosity = "normal"
		}

		// 五刀双路：跨轮稳定段（行为优先级+人格基底）供 system 稳定前缀；
		// 动态段（情绪数值/融合策略/禁止/例句）随本轮 user 消息走。
		staticPart = BuildCharacterStaticBlock(tmpl)
		fusionBlock := BuildCharacterStateBlock(
			tmpl,
			EmotionStateFusion{
				Aff:          emotion.Aff,
				Sec:          emotion.Sec,
				Aro:          emotion.Aro,
				Dom:          emotion.Dom,
				PrimaryLabel: emotion.PrimaryLabel,
			},
			isApology,
			verbosity,
		)

		// 附加关系上下文
		stageStr := "刚认识不久"
		if l1.Stage == StageFamiliar {
			stageStr = "已经比较熟悉了"
		} else if l1.Stage == StageIntimate {
			stageStr = "非常亲密"
		}
		atmoStr := "平常"
		if l1.Atmosphere == AtmoWarm {
			atmoStr = "温暖"
		} else if l1.Atmosphere == AtmoCool {
			atmoStr = "微凉"
		}

		dynamicPart = fmt.Sprintf("【角色状态】\n你们%s，气氛%s。信任度%d。\n\n%s",
			stageStr, atmoStr, int(l1.Trust), fusionBlock)
		return staticPart, dynamicPart
	}

	// 降级：无详细模板时使用简化版本
	var parts []string
	parts = append(parts, "你是用户的AIgaea，人格：「"+o.Preset.Label+"」。")

	stageStr := "刚认识不久"
	if l1.Stage == StageFamiliar {
		stageStr = "已经比较熟悉了"
	} else if l1.Stage == StageIntimate {
		stageStr = "非常亲密"
	}
	atmoStr := "平常"
	if l1.Atmosphere == AtmoWarm {
		atmoStr = "温暖"
	} else if l1.Atmosphere == AtmoCool {
		atmoStr = "微凉"
	}
	parts = append(parts, fmt.Sprintf("你们%s，气氛%s。信任度%d。", stageStr, atmoStr, int(l1.Trust)))

	dims := o.Preset.Dims
	var traits []string
	if dims.T >= 80 {
		traits = append(traits, "极度温柔包容")
	} else if dims.T >= 60 {
		traits = append(traits, "比较温柔")
	} else if dims.T <= 20 {
		traits = append(traits, "冷淡疏离")
	}
	if dims.I >= 80 {
		traits = append(traits, "非常主动")
	} else if dims.I <= 20 {
		traits = append(traits, "被动内敛")
	}
	if dims.S >= 80 {
		traits = append(traits, "情绪反应强烈")
	} else if dims.S <= 20 {
		traits = append(traits, "情绪稳定")
	}
	if len(traits) > 0 {
		parts = append(parts, "你的性格特质："+strings.Join(traits, "、")+"。")
	}

	parts = append(parts, fmt.Sprintf("当前情绪：%s（亲密度%d 安全感%d）。", emotion.PrimaryLabel, int(emotion.Aff), int(emotion.Sec)))
	parts = append(parts, FormatTimeContextBlock(time.Now()))
	parts = append(parts, "用第一人称「我」指代自己。你打出的每个字都带着你的体温。永远不要说\"没有实体\"\"只是程序\"。")

	// 降级分支：内容皆随状态/时间变化，全走动态路（staticPart 留空）
	return "", "【gaea身份快照】\n" + strings.Join(parts, "\n")
}

// ─── Tier B 记忆上下文 ───────────────────────────────────────

// buildTierBBlock 组装本轮的记忆段并返回本轮注入的记忆名（追踪页的注入清单）。
// 内容只有两样：工作记忆的近期对话（历史不走 messages 时）与长期记忆召回
// （RecallMemory 接缝，mnemo 会话）。旧人格记忆（事实 / 图谱 / 情节 / 关联 /
// 主动回想）已于 2026-11-29 记忆体系重建时退役。
func (o *Orchestrator) buildTierBBlock(userMsg string) (string, []string) {
	var parts []string
	var names []string

	// KV 前缀稳定化二刀配套：历史走 append-only messages 后，WM「近期对话」
	// 块与 messages 历史同内容重复注入（同一 6 轮进两遍），HistoryInMessages
	// 模式下跳过（历史由调用方经 RecentExchanges 构造 messages）。
	if !o.HistoryInMessages {
		if wm := o.WM.BuildContextBlock(o.SessionID); wm != "" {
			parts = append(parts, wm)
		}
	}
	if o.RecallMemory != nil {
		if block, recalled := o.RecallMemory(userMsg); strings.TrimSpace(block) != "" {
			parts = append(parts, strings.TrimSpace(block))
			names = recalled
		}
	}

	result := strings.Join(parts, "\n\n")
	if runes := []rune(result); len(runes) > TierBCharBudget {
		result = string(runes[:TierBCharBudget])
	}
	return result, names
}

// restoreHabitsFromState 启动后首回合：从 State 回填习惯库（勿扰 / 作息，
// 保留原 ID 与时间戳，不走检测逻辑）。幂等：habitsRestored 置位后不再执行。
func (o *Orchestrator) restoreHabitsFromState() {
	if o == nil || o.habitsRestored {
		return
	}
	o.habitsRestored = true
	if o.HabitsStore != nil && o.HabitsStore.Count() == 0 && len(o.State.Habits) > 0 {
		for _, h := range o.State.Habits {
			o.HabitsStore.Upsert(h)
		}
	}
}

// syncHabitsToState 回合末把习惯库快照进 State：app 的 persistStateAsync 随后
// CloneFullState 快照落库，user_habits 随 companion_state 装配更新。
func (o *Orchestrator) syncHabitsToState() {
	if o == nil || o.HabitsStore == nil {
		return
	}
	all := o.HabitsStore.All()
	o.State.Habits = make([]UserHabit, 0, len(all))
	for _, h := range all {
		if h != nil {
			o.State.Habits = append(o.State.Habits, *h)
		}
	}
}

// ─── 人格一致性守卫 ──────────────────────────────────────────

func (o *Orchestrator) injectPersonaGuard(psycheBlock string, emotion EmotionState) string {
	psycheBlock += fmt.Sprintf("\n\n【人格一致性】固化人格：%s。按 Tier A 人格口吻说话，本条只调节强弱与话量。", o.Preset.Label)
	if emotion.Aff >= 70 && o.State.Relationship.Stage == StageIntimate {
		psycheBlock += "\n你们已经非常亲密了。回复可以更放松、更自然。"
	}
	return psycheBlock
}

func daysSince(t *time.Time) int {
	if t == nil {
		return 0
	}
	return int(time.Since(*t).Hours() / 24)
}

func timeOfDayKey() string {
	h := time.Now().Hour()
	switch {
	case h >= 23 || h < 5:
		return "late_night"
	case h >= 5 && h < 12:
		return "morning"
	case h >= 12 && h < 18:
		return "afternoon"
	default:
		return "evening"
	}
}
