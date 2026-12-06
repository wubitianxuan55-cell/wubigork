package agent

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
)

// CompactionConfig controls the LLM-based compaction policy.
// Compact 生成不可变的摘要 digest，旧摘要原样保留，只有 digest 之后到最近 tail
// 之间的内容被折叠。这样 [system + firstUser + digest1...N] 作为固定前缀全量 cache hit。
type CompactionConfig struct {
	Window     int     // context window in tokens (0 = disabled)
	Ratio      float64 // trigger ratio (default 0.8)
	ForceRatio float64 // force compaction at this high-water mark
	SoftRatio  float64 // send a one-time notice when reaching this ratio
	TailTokens int     // verbatim recent-tail budget in tokens
	RecentKeep int     // min recent messages to keep verbatim (fallback)
	ArchiveDir string  // archive directory for saved sessions
	// NewWindow 是 token-budget 压缩形态开关（codex 蒸馏 T9，默认关）：开启后
	// MaybeNewWindowCompact 可走「不摘要、直接换窗口」——跳过 LLM 摘要，历史
	// 收敛为固定前缀 + 白名单保留项 + 回合上下文。关时只有原有摘要式压缩，
	// 行为逐字节不变。
	NewWindow bool

	// Internal state
	LastPrompt   int        // prompt tokens from last turn
	CompactCount int        // how many times we've compacted this session（兼作窗口序号真源）
	softNoticed  bool       // one-shot soft-ratio notice
	KeepPolicy   KeepPolicy // V10.0: messages to retain verbatim during compaction (0=none)
}

const (
	defaultSoftCompactRatio   = 0.5   // ~50% — emit a growing-context notice
	defaultCompactRatio       = 0.8   // ~80% — trigger compaction
	defaultCompactForceRatio  = 0.9   // ~90% — force compaction
	defaultCompactTarget      = 0.5   // kept tail never exceeds this fraction
	defaultTailTokens         = 16384 // verbatim recent-tail budget
	minCompactMessages        = 2     // skip compaction below this many compactable messages
	maxPinnedFirstUserTokens  = 1500  // cap on pinning the first user turn verbatim
	pinnedFirstUserWindowFrac = 0.15  // and never pin >15% of the window
	minRecentKeep             = 5     // never keep fewer recent messages (used in tailFloor + checkpoint)

	// 刀 A2（Reasonix 2.x compact_user_turns 蒸馏）：digest 后用户轮的逐字
	// 保留预算——用户在会话中途说的约束一旦被摘要吞掉就不可恢复，而被约束
	// 的工作产物仍可从工作区重推。预算随窗口缩放（无窗口用 floor 兜底）。
	keptUserTurnsWindowFrac  = 0.05
	keptUserTurnsFloorTokens = 1024

	// 刀 A3（Reasonix 2.x acceptCheckpointCandidate 蒸馏）：
	// checkpointCeilingRatio 是固定前缀例外路径的验收上限（窗口占比）；
	// mechanicalDigestEstimate 是 shrink 校验兜底产物的保守预估——验收闸用
	// 「机械摘要保底」算候选下限（摘要过大必回落 mechanical，所以这是可达
	// 下限而非猜测）。
	checkpointCeilingRatio   = 0.50
	mechanicalDigestEstimate = 150
)

// summaryTag wraps the compaction summary so the model can distinguish it from
// live user input. Subsequent compactions detect the tag and preserve prior digests.
const (
	summaryTagOpen  = "<compaction-summary>"
	summaryTagClose = "</compaction-summary>"
)

// summaryTimeout bounds one summarizer call.
const summaryTimeout = 90 * time.Second

// summaryInstruction steers the summarizer to produce a structured briefing.
// It rides as the LAST user message of a cache-aligned request (see
// summarize) — dynamic content is safe here because the replayed prefix
// above it stays byte-stable.
const summaryInstruction = `You are compacting the earlier part of an engineering office assistant's conversation to save context.
The agent keeps your summary alongside the user's own turns (kept verbatim) and the recent tail; your job is to fold the assistant/tool work into a briefing it can resume from.
The messages above are the conversation itself, replayed verbatim. Write the briefing under these exact headings, omitting a heading only if it has no content:

## Standing facts & constraints
Everything the user stated that still governs the work — names, paths, IDs, versions, tokens, preferences, and hard "never do X" rules — in their own words. Be exhaustive; this is the durable contract, so prefer over- to under-including.

## Goal
The user's request and intent.

## Decisions & rationale
Key choices made so far and why — so they are not re-litigated or reversed.

## Files & code
Files read or modified, with the specific facts that matter: signatures, line locations, data shapes, and exact edits applied. Be concrete; this is what lets the agent act without re-reading everything.

## Commands & outcomes
Commands run (builds, tests, git) and their relevant results — what passed, what failed, and the error text that matters.

## Errors & fixes
Problems hit and how they were resolved (or not), so the same dead ends are not repeated.

## Pending & next step
What is still in progress or unstarted, and the single most concrete next action to take.

Rules: be terse — bullet points and fragments, not prose. Preserve identifiers, paths, and numbers exactly. UI fences (genui / dsh-ui) in assistant turns are frontend interactive components, not content: never reproduce their JSON in the summary; at most note that interactive components were used. Do NOT invent anything not present in the messages; if something is unknown, leave it out rather than guessing.

Return plain text only — never call a tool. A tool call here is rejected and wastes the single chance to produce this briefing. If the replayed conversation already opens with an earlier compaction summary, that summary stands for still earlier history: check that every still-relevant fact, decision and pending step from it is carried into the new briefing, and never drop one silently. Resume must be possible without the reader seeing the original messages — write the single most concrete next action, not a restatement of the goal.`

// maybeCompact checks if the prompt has grown too large and applies compaction.
// Strategy (inspired by Reasonix's three-tier approach):
//  1. Soft notice at ~50% — one-shot warning, no message change.
//  2. Prune stale tool results — free, may push prompt below threshold.
//  3. LLM summary compaction — produces an immutable digest message.
//  4. Mechanical fold fallback — when summarizer is unreachable.
func (a *AgentRunner) maybeCompact(ctx context.Context, u *provider.Usage) {
	if a.compaction.Window <= 0 {
		return
	}
	prompt := 0
	if u != nil {
		prompt = u.PromptTokens
	}
	if prompt == 0 {
		prompt = a.compaction.LastPrompt
	}
	if prompt == 0 {
		return
	}
	// v4.381 锚定式计量（dsh token-meter 蒸馏）：真实 usage 到手即落锚。
	// 此刻会话表面恰为刚被 answered 的请求（新 assistant/tool 结果尚未入账），
	// 锚点无系统偏差；此后的 mid-turn 压力=锚点+表面差值（见 tokenmeter.go）。
	if u != nil && u.PromptTokens > 0 && a.meter != nil {
		a.meter.anchor(a, u.PromptTokens, a.session.Messages)
	}
	a.compactIfOver(ctx, prompt, "auto")
}

// midTurnMaybeCompact checks the compaction threshold between sampling rounds
// using an estimated prompt size. Long tool chains grow the context
// monotonically within a turn; compacting here keeps the next sampling round
// from hitting the window limit mid-task (distilled from codex
// run_auto_compact, CompactionPhase::MidTurn). The estimate is character-based
// and is superseded by the next sampling round's real usage; before the first
// real usage there is nothing calibrated to compact against.
func (a *AgentRunner) midTurnMaybeCompact(ctx context.Context) {
	// compactStuck 不在此短路——compactIfOver 内的刀7解锁（新消息=新折叠
	// 边界）需要走到才能生效。
	if a.compaction.Window <= 0 {
		return
	}
	if a.lastUsage.Load() == nil {
		return
	}
	prompt := a.EstimateContextTokens()
	if prompt <= 0 {
		return
	}
	a.compactIfOver(ctx, prompt, "mid-turn")
}

// compactIfOver runs the shared compaction tiers once the prompt size crosses
// the high-water mark. trigger tags the CompactionStarted/Done events:
// "auto" after a sampling round, "mid-turn" between tool rounds.
func (a *AgentRunner) compactIfOver(ctx context.Context, prompt int, trigger string) {

	high := int(float64(a.effectiveWindow()) * a.ratio())
	soft := int(float64(a.effectiveWindow()) * a.softRatio())

	// ── Tier 1: Soft notice (no message change) ──
	if prompt >= soft && prompt < high && !a.compaction.softNoticed {
		a.compaction.softNoticed = true
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
			Text: fmt.Sprintf("context reached %.0f%% of window; keeping cache-first prefix until compact threshold %.0f%%",
				a.softRatio()*100, a.ratio()*100)})
		return
	}
	if prompt < high {
		// Z2 蒸馏刀（microcompact TokenPressure 同源）：0.9×触发线先免费清
		// 旧工具结果体——把「清结果体」从「整段折叠」里解耦提前，可能就此
		// 免掉整次摘要压缩。此刻离窗口上限一步之遥，前缀重写的缓存代价
		// 远小于放任其涨到 force 线的折叠代价；prune 幂等（占位标记跳过）。
		if prompt >= high*9/10 {
			if st, err := a.PruneStaleToolResults(); err == nil && st.Results > 0 {
				a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
					Text: fmt.Sprintf("pre-compact prune: cleared %d stale tool results (~%d chars) at 90%% of threshold", st.Results, st.SavedChars)})
			}
		}
		a.compaction.LastPrompt = prompt
		a.consecutiveCompacts = 0
		a.compactStuck = false
		return
	}
	if a.compactStuck {
		// 刀7（Reasonix context_manager stuckInputHash 蒸馏）：卡死绑定的是
		// 当时的会话形状——之后新增的消息产生新折叠边界，压缩可能有救了，
		// 自动解锁重试；会话未变才维持熔断。
		if len(a.session.Messages) != a.stuckAtMessages {
			a.compactStuck = false
			a.consecutiveCompacts = 0
		} else {
			return
		}
	}

	force := prompt >= int(float64(a.effectiveWindow())*a.forceRatio())

	// ── Tier 2: Prune stale tool results (free) ──
	if st, err := a.PruneStaleToolResults(); err == nil && st.Results > 0 {
		ratio := a.tokPerChar()
		saved := int(float64(st.SavedChars) * ratio)
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
			Text: fmt.Sprintf("pruned %d stale tool results (~%d tokens est.) before compaction", st.Results, saved)})
		if !force && prompt-saved < high {
			return
		}
	}

	// ── Tier 2.5: token-budget 压缩形态（codex 蒸馏 T9，compaction_new_window
	// 默认关）——先试「不摘要、直接换窗口」；无物可压/经济学拒绝（did=false）
	// 时回落 Tier 3 摘要式。关时本分支零行为变化。事件/保留语义见
	// compact_newwindow.go。
	if a.compaction.NewWindow {
		if did, nerr := a.NewWindowCompact(ctx); nerr == nil && did {
			a.consecutiveCompacts++
			return
		}
	}

	// ── Tier 3: LLM summary compaction ──
	instructions := ""
	// V10.7: 注入当前计划进度，compaction 后 agent 可恢复 todo 状态
	if progress := readProgressFile(); progress != "" {
		instructions = "Include this task progress in the summary under ## Pending & next step:\n" + progress
	}
	if err := a.compact(ctx, trigger, instructions, force); err != nil {
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
			Text: fmt.Sprintf("compaction skipped: %v", err)})
		return
	}

	a.consecutiveCompacts++
	// 刀4: force 路径压缩后重测，仍高于强制水位就立刻再来一轮（Distilled
	// from Reasonix/dsh compaction-basic compactionRetries）——单轮压缩常被
	// 尾预算和保护消息顶住，第二轮才真正落到水位下。consecutiveCompacts
	// 达 2 触发既有的 compactStuck 熔断，封顶失控。
	if force && a.consecutiveCompacts < 2 &&
		a.EstimateContextTokens() >= int(float64(a.effectiveWindow())*a.forceRatio()) {
		v2 := a.session.RewriteVersion()
		if err := a.compact(ctx, trigger, instructions, true); err == nil && a.session.RewriteVersion() != v2 {
			a.consecutiveCompacts++ // 只计真实落地的压缩，空转不计入熔断
		}
	}
	if a.consecutiveCompacts >= 2 {
		a.compactStuck = true
		a.stuckAtMessages = len(a.session.Messages)
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
			Text: fmt.Sprintf("context_window=%d is too small for compaction to help; auto-compaction paused until prompt drops.",
				a.compaction.Window)})
	}
}

// ─── 刀1: provider 确认的上下文溢出自愈（Distilled from Reasonix/dsh
// compaction-basic agent/request-error CONTEXT_WINDOW_EXCEEDED）──────────────

// maxOverflowRecoveries bounds the consecutive overflow self-heals: a
// successful sampling round resets the counter, so a long turn may heal
// repeatedly over its lifetime but never loops on the same request.
const maxOverflowRecoveries = 1

// tryOverflowRecovery answers a context-overflow provider error with the
// cheapest durable shrink: prune stale tool results first (free), then a
// forced compaction. Progress is verified by the session rewrite version
// advancing (dsh: surface replaceGeneration) — when nothing changed the turn
// ends with the real error instead of looping on a futile retry.
//
// 刀1b 压缩救援阶梯终级（Distilled from Reasonix rescueByTruncation）：压缩
// 无进展或压缩后估算仍在窗口之上时，投影截断兜底——抹大工具结果、整单元
// 丢最老（先归档），换回合继续而不是带真实错误死掉。
func (a *AgentRunner) tryOverflowRecovery(ctx context.Context, err error) bool {
	if a.compaction.Window <= 0 || a.overflowRecoveries >= maxOverflowRecoveries {
		return false
	}
	if !provider.IsContextOverflow(err) {
		return false
	}
	// K1 窗口自学习（dsh model-switch-compaction 蒸馏 2026-11）：provider
	// 报错正文里的窗口声明是唯一权威源——模型中心引擎登记表无窗口元数据
	// （刀前核实），切到小窗口引擎后配置窗口失真，首溢时从此采纳真实值，
	// 本轮救援阶梯与后续轮次的压力管线都按真实窗口收敛（上游「切路由先查
	// 目标压力」的 gaea 等价面：不拒切，自学习收敛）。只缩不涨：报告值
	// ≥ 配置窗口时维持配置（配置还驱动软压缩主动预算，涨上去会让压力
	// 检查失效）；0 窗口=显式禁压缩语义，不自启。
	if limit, ok := provider.ContextOverflowLimit(err); ok && a.compaction.Window > 0 && limit < a.compaction.Window {
		old := a.compaction.Window
		a.compaction.Window = limit
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
			Text: fmt.Sprintf("context window adopted from provider error: %d tokens (was %d)", limit, old)})
	}
	a.overflowRecoveries++
	version := a.session.RewriteVersion()
	if st, perr := a.PruneStaleToolResults(); perr == nil && st.Results > 0 {
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
			Text: fmt.Sprintf("context overflow: pruned %d stale tool results (~%d tokens est.)",
				st.Results, int(float64(st.SavedChars)*a.tokPerChar()))})
	}
	if cerr := a.compact(ctx, "overflow", "", true); cerr != nil {
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
			Text: "overflow compaction skipped: " + cerr.Error()})
	}
	progressed := a.session.RewriteVersion() != version
	// 仍在窗口之上（压缩了但没压够）同样走截断救援——上游 rescueOrFail 的
	// 「at or above the ceiling → truncation rescue」语义。
	if !progressed || a.EstimateContextTokens() >= a.compaction.Window {
		if a.truncateRescue() {
			progressed = true
		}
	}
	if !progressed {
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
			Text: "context overflow recovery made no progress; ending the turn"})
		return false
	}
	a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
		Text: "context overflow recovered: history shrunk, retrying the request"})
	return true
}

// compact summarizes the older middle of the session and replaces it in place.
// The session becomes: system + firstUser + (old digests) + new digest + recent tail.
func (a *AgentRunner) compact(ctx context.Context, trigger, instructions string, force bool) error {
	msgs := a.session.Messages
	head, start, ok := a.planCompaction(msgs, minCompactMessages)
	if !ok {
		head, start, ok = a.planCompaction(msgs, 1)
	}
	if !ok {
		return nil
	}
	region := msgs[head:start]

	// Split: kept (old digests + small user turns + user-turn retention) vs fold.
	kept, fold, retention := a.partitionFold(region)
	if len(fold) == 0 {
		return nil
	}

	// Economic check: skip if savings too small.
	if !force && !foldEconomics(fold) {
		return nil
	}

	// A3 验收经济学预判（Reasonix 2.x acceptCheckpointCandidate 蒸馏，gaea
	// 适配版）：候选装配后的估算表面必须落在验收带内，否则**跳过本次摘要**
	// （省一次注定无效的 LLM 调用；事后的 shrink 硬校验仍是真相）。与上游的
	// 两处刻意差异：①候选下限用「机械摘要保底」估算——shrink 校验保证摘要
	// 过大时回落 mechanical，所以这是可达的下限而非猜测（上游用真实候选
	// token，gaea 摘要在未来时点）；②通用 above-ceiling 拒绝不取——gaea 的
	// tail 预算有 2000 token 下限（v10.11，opencode 口径），小窗口下 tail 单
	// 独就会顶破 50%，照搬会关死小窗口的自动压缩；触发检查+shrink 校验足够。
	// 保留两条硬闸：
	//   - 候选下限 ≥ trigger：一律拒——落回 trigger 的压缩买来的是下一次折叠
	//     而不是摆脱它（force 也不豁免；manual 且当前已低于 trigger 除外）；
	//   - 固定前缀本身超 50% ceiling：例外路径要求 ≥25% 节省，否则拒。
	if a.compaction.Window > 0 {
		estNow := a.EstimateContextTokens()
		estFold := int(float64(charsOfMessages(fold)) * a.tokPerChar())
		triggerTokens := int(float64(a.effectiveWindow()) * a.ratio())
		ceiling := int(float64(a.compaction.Window) * checkpointCeilingRatio)
		fixedPrefix := int(float64((charsOfMessages(msgs[:head]) + charsOfMessages(kept))) * a.tokPerChar())
		skip := ""
		switch {
		case trigger == "manual" && estNow < triggerTokens:
			// 定向手动压缩：验收带无物可护，任何真实节省都收。
		case estNow-estFold+mechanicalDigestEstimate >= triggerTokens:
			skip = fmt.Sprintf("compaction skipped: even a minimal digest would land at ~%d tokens (trigger %d); a checkpoint that lands back at the trigger buys the next fold rather than avoiding it",
				estNow-estFold+mechanicalDigestEstimate, triggerTokens)
		case fixedPrefix > ceiling:
			if savings := estFold - mechanicalDigestEstimate; savings < estNow/4 {
				skip = fmt.Sprintf("compaction skipped: fixed prefix already exceeds the 50%% ceiling (~%d/%d tokens); exception path requires ≥25%% savings, got ~%d",
					fixedPrefix, ceiling, savings)
			}
		}
		if skip != "" {
			a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo, Text: skip})
			return nil
		}
	}

	a.sink.Emit(event.Event{Kind: event.CompactionStarted,
		Compaction: event.Compaction{Trigger: trigger}})

	// Archive the folded messages before summarization.
	archived := ""
	if a.compaction.ArchiveDir != "" {
		path, err := archiveMessages(a.compaction.ArchiveDir, fold)
		if err != nil {
			return fmt.Errorf("archive: %w", err)
		}
		archived = path
	}

	summary, err := a.summarizeWithRetry(ctx, fold, instructions)
	if err != nil {
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
			Text: "compaction summary unavailable (" + err.Error() + "); folded mechanically"})
		summary = mechanicalFoldDigest(len(fold), archived)
	}

	// 归档指针（阶段九 9.1「摘要后可回溯全量记录」）：LLM 摘要与机械摘要统一
	// 附归档路径——原文永不丢，摘要只是视图（小说线 8.3 组装器同一口径）。
	if archived != "" {
		summary += "\n\nFull transcript of the folded region: " + archived
	}

	content := summaryTagOpen + "\n" +
		"Summary of earlier conversation (older messages were compacted to save context):\n" +
		summary + "\n" +
		summaryTagClose
	// 刀3: shrink 硬校验（Distilled from Reasonix/dsh region.ts）——摘要消息的
	// 估算体积必须小于被折叠区间的估算体积，否则这次「压缩」反而让上下文
	// 更贵。不达标时退回机械摘要（确定性、必然更短），保证压缩永不膨胀。
	if msgChars(provider.Message{Content: content}) >= charsOfMessages(fold) {
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
			Text: "compaction summary did not shrink the folded region; folded mechanically"})
		content = summaryTagOpen + "\n" +
			"Summary of earlier conversation (older messages were compacted to save context):\n" +
			mechanicalFoldDigest(len(fold), archived) + "\n" +
			summaryTagClose
	}

	compacted := make([]provider.Message, 0, head+len(kept)+1+len(msgs)-start)
	compacted = append(compacted, msgs[:head]...)
	compacted = append(compacted, kept...)
	compacted = append(compacted, provider.Message{
		Role:    provider.RoleUser,
		Content: content,
	})
	compacted = append(compacted, msgs[start:]...)
	a.session.Replace(compacted)
	a.session.IncrementRewrite()

	a.sink.Emit(event.Event{Kind: event.CompactionDone,
		Compaction: event.Compaction{Trigger: trigger, Messages: len(fold), Summary: summary, Archive: archived}})
	// 刀 A2：被预算丢下的用户轮必须显形（上游 noticeDroppedUserTurns）——
	// 投影看起来完整而作者的话只剩摘要转述，逃逸通道（[[keep]]）只对被告知
	// 它存在的人有用。
	if retention.Dropped > 0 {
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
			Text: fmt.Sprintf("%d of your earlier message(s) were too large to keep verbatim and now survive only through the summary. Prefix a turn with [[keep]] to hold it verbatim.", retention.Dropped)})
	}
	return nil
}

// CompactNow runs one compaction pass immediately.
func (a *AgentRunner) CompactNow(ctx context.Context, instructions string) error {
	return a.compact(ctx, "manual", instructions, true)
}

// SummarizeFrom replaces messages from boundary onward with a single summary.
func (a *AgentRunner) SummarizeFrom(ctx context.Context, boundary int) error {
	msgs := a.session.Messages
	if boundary < 0 || boundary >= len(msgs) {
		return nil
	}
	fold := msgs[boundary:]
	if len(fold) == 0 {
		return nil
	}
	summary, err := a.summarizeWithRetry(ctx, fold, "")
	if err != nil {
		return err
	}
	replacement := make([]provider.Message, boundary+1)
	copy(replacement, msgs[:boundary])
	replacement = append(replacement, provider.Message{
		Role: provider.RoleUser,
		Content: summaryTagOpen + "\n" +
			"Summary of previous conversation:\n" + summary + "\n" +
			summaryTagClose,
	})
	a.session.Replace(replacement)
	a.session.IncrementRewrite()
	return nil
}

// SummarizeUpTo replaces messages up to boundary with a single summary.
func (a *AgentRunner) SummarizeUpTo(ctx context.Context, boundary int) error {
	msgs := a.session.Messages
	if boundary <= 0 || boundary > len(msgs) {
		return nil
	}
	head := 0
	for head < boundary && msgs[head].Role == provider.RoleSystem {
		head++
	}
	fold := msgs[head:boundary]
	if len(fold) == 0 {
		return nil
	}
	summary, err := a.summarizeWithRetry(ctx, fold, "")
	if err != nil {
		return err
	}
	compacted := append([]provider.Message(nil), msgs[:head]...)
	compacted = append(compacted, provider.Message{
		Role: provider.RoleUser,
		Content: summaryTagOpen + "\n" +
			"Summary of earlier conversation:\n" + summary + "\n" +
			summaryTagClose,
	})
	compacted = append(compacted, msgs[boundary:]...)
	a.session.Replace(compacted)
	a.session.IncrementRewrite()
	return nil
}

// ─── Helper: planCompaction locates the region to compact ───

func (a *AgentRunner) planCompaction(msgs []provider.Message, min int) (head, start int, ok bool) {
	head = a.pinnedPrefixLen(msgs)
	budget := defaultTailTokens
	if a.compaction.Window > 0 {
		if maxByWin := int(float64(a.compaction.Window) * defaultCompactTarget); maxByWin < budget {
			budget = maxByWin
		}
		// V10.11: guarantee at least 25% of the window for recent turns,
		// clamped to [2000, 8000] tokens. Borrowed from opencode's
		// preserveRecentBudget. Ensures protected tool outputs and
		// recent context survive compaction.
		const (
			minRecentTokens = 2000
			maxRecentTokens = 8000
			recentRatio     = 0.25
		)
		recentBudget := int(float64(a.compaction.Window) * recentRatio)
		if recentBudget < minRecentTokens {
			recentBudget = minRecentTokens
		} else if recentBudget > maxRecentTokens {
			recentBudget = maxRecentTokens
		}
		if budget < recentBudget {
			budget = recentBudget
		}
		start = tailStart(msgs, head, budget, a.tokPerChar(), a.tailFloor())
	} else {
		// V10.0: no window configured — fall back to message-count tail
		// so manual /compact and unchecked providers still work.
		start = len(msgs) - a.tailFloor()
		for start > head && start < len(msgs) && msgs[start].Role == provider.RoleTool {
			start--
		}
	}
	if start < head {
		start = head
	}
	if start-head < min {
		return head, start, false
	}
	return head, start, true
}

func (a *AgentRunner) tailFloor() int {
	if a.compaction.RecentKeep > minRecentKeep {
		return a.compaction.RecentKeep
	}
	return minRecentKeep
}

// tailStart walks newest→oldest, growing the verbatim tail until the next
// message would push its token estimate past budgetTokens, then aligns the
// boundary off any tool result.
func tailStart(msgs []provider.Message, head, budgetTokens int, tokPerChar float64, minKeep int) int {
	start := len(msgs)
	acc := 0
	for i := len(msgs) - 1; i > head; i-- {
		c := int(float64(msgChars(msgs[i])) * tokPerChar)
		if len(msgs)-i > minKeep && acc+c > budgetTokens {
			break
		}
		acc += c
		start = i
	}
	for start > head && start < len(msgs) && msgs[start].Role == provider.RoleTool {
		start--
	}
	return start
}

// ─── Prefix pinning: what stays verbatim ───

func (a *AgentRunner) pinnedPrefixLen(msgs []provider.Message) int {
	i := 0
	if i < len(msgs) && msgs[i].Role == provider.RoleSystem {
		i++
	}
	if i < len(msgs) && msgs[i].Role == provider.RoleSystem {
		i++ // L1 + L2
	}
	if i < len(msgs) && msgs[i].Role == provider.RoleUser &&
		!isCompactionSummary(msgs[i]) && a.pinnableUserTurn(msgs[i]) {
		i++
	}
	for i < len(msgs) && isCompactionSummary(msgs[i]) {
		i++
	}
	return i
}

func (a *AgentRunner) pinnableUserTurn(m provider.Message) bool {
	budget := maxPinnedFirstUserTokens
	if a.compaction.Window > 0 {
		if f := int(float64(a.compaction.Window) * pinnedFirstUserWindowFrac); f < budget {
			budget = f
		}
	}
	return int(float64(msgChars(m))*a.tokPerChar()) <= budget
}

func isCompactionSummary(m provider.Message) bool {
	return m.Role == provider.RoleUser &&
		strings.HasPrefix(strings.TrimLeft(m.Content, "\n "), summaryTagOpen)
}

// ─── Partition: what to keep vs fold ───
// partitionFold splits the compaction region into kept (prefix-stable) and fold.
// 缓存前缀不变性：只保留结构性条件——现有 digest 和可 pin 的短 user turn。
// 禁止基于消息内容（如重要性评分）做保留决策，否则 kept 区膨胀破坏前缀。
// 用户轮逐字保留（刀 A2）是确定性判定（Role 判定+固定比率估价+预算），同一
// 消息永远同一结论，不在此禁令之列。

// userTurnRetention 记一次折叠对用户轮的保留/丢弃（上游 userTurnRetention）。
type userTurnRetention struct {
	Kept    int
	Dropped int
}

func (a *AgentRunner) partitionFold(region []provider.Message) (kept, fold []provider.Message, retention userTurnRetention) {
	keep := keepIndexes(region, a.keepPolicy)
	retention = a.keepUserTurns(region, keep)
	for i, m := range region {
		if keep[i] || isCompactionSummary(m) {
			kept = append(kept, m)
		} else {
			fold = append(fold, m)
		}
	}
	return kept, fold, retention
}

// keepUserTurns 保护用户自己的话不被摘要裁决（上游 compact_user_turns 同构）：
// 会话中途说出的约束被 digest 丢掉就没了，而它约束的工作产物仍可从工作区重推。
// 与 keep policy 刻意不同——忽略 policyStart（预算本身就是封顶，不需要折叠
// 地平线）；最老优先（老轮已活过更多次折叠，新轮的近处副本还在 tail 里逐字
// 覆盖）。预算是唯一闸——单轮上限形态（pinnableUserTurn 的阈值）是上游刻意
// 移除的：它会在预算装得下时丢掉长轮；[[keep]] 前缀才是坚持保留某轮的逃生
// 通道。估价用固定比率而非校准比率：阈值跟着上一轮的比率漂，会让同一轮这次
// 留下次折——确定性要求固定估价。
func (a *AgentRunner) keepUserTurns(region []provider.Message, keep []bool) userTurnRetention {
	var ret userTurnRetention
	budget := a.keptUserTurnsBudget()
	for i, m := range region {
		if m.Role != provider.RoleUser || isCompactionSummary(m) {
			continue
		}
		if keep[i] {
			ret.Kept++ // 已被 keep policy（[[keep]] 标记）持有：有自己的预算
			continue
		}
		cost := int(float64(msgChars(m)) * fallbackTokPerChar)
		if cost > budget {
			ret.Dropped++
			continue
		}
		keep[i] = true
		budget -= cost
		ret.Kept++
	}
	return ret
}

// keptUserTurnsBudget 用户轮保留预算（上游 keptUserTurnsBudget 同构）：窗口
// 的 5%，无窗口用 floor。不叠绝对下限——小窗口再叠地板会把候选顶过验收
// 上限，直接让压缩整体失败而非降级。
func (a *AgentRunner) keptUserTurnsBudget() int {
	if a.compaction.Window <= 0 {
		return keptUserTurnsFloorTokens
	}
	return max(1, int(float64(a.compaction.Window)*keptUserTurnsWindowFrac))
}

// ─── KeepPolicy helpers ───

// protectedTools is the set of tools whose outputs are foundational context that
// should never be pruned or summarized away during compaction. Pattern borrowed
// from opencode (PRUNE_PROTECTED_TOOLS).
var protectedTools = map[string]bool{
	"read_skill":    true, // skill definitions must persist
	"memory_search": true, // memory search results are foundational context
	"remember":      true, // memory facts should survive compaction
}

// protectDelegationReceipt 委派回执（task/run_skill 的 tool result）按大小
// 限额保护（2026-11-20 实测）：父代理只能看到子代理的最终答复——回执被
// prune 换成占位符后，父侧等于丢失整路委派成果，只能整跑重派。小回执
// （≤8KB，覆盖绝大多数「结论+要点」型答复）进保护面；超大回执仍走既有
// prune（上下文纪律优先，重跑成本换上下文预算是正确取舍）。
const delegationReceiptProtectMax = 8 << 10

func isProtectedToolResult(m provider.Message) bool {
	if m.Role != provider.RoleTool {
		return false
	}
	if protectedTools[m.Name] {
		return true
	}
	if (m.Name == "task" || m.Name == "run_skill") && len(m.Content) <= delegationReceiptProtectMax {
		return true
	}
	return false
}

// keepIndexes returns a bool slice indicating which messages in region should be
// kept verbatim due to KeepPolicy. Retention only applies since the latest digest;
// older kept messages are allowed to fold on the next pass.
func keepIndexes(region []provider.Message, policy KeepPolicy) []bool {
	keep := make([]bool, len(region))
	policyStart := 0
	for i, m := range region {
		if isCompactionSummary(m) {
			policyStart = i + 1
		}
	}
	for i, m := range region {
		if i >= policyStart && shouldKeepMessage(m, policy) {
			keep[i] = true
		}
	}
	// When a tool result or assistant message is kept, keep its entire
	// tool-call group so the pairing stays intact.
	for i, m := range region {
		if !keep[i] {
			continue
		}
		switch m.Role {
		case provider.RoleTool:
			if j := findToolCaller(region, i, m.ToolCallID); j >= 0 {
				keepToolCallGroup(region, keep, j)
			}
		case provider.RoleAssistant:
			keepToolCallGroup(region, keep, i)
		}
	}
	return keep
}

func keepToolCallGroup(region []provider.Message, keep []bool, assistantIndex int) {
	if assistantIndex < 0 || assistantIndex >= len(region) {
		return
	}
	m := region[assistantIndex]
	if m.Role != provider.RoleAssistant || len(m.ToolCalls) == 0 {
		return
	}
	keep[assistantIndex] = true
	ids := toolCallIDs(m)
	for j := assistantIndex + 1; j < len(region) && region[j].Role == provider.RoleTool; j++ {
		if ids[region[j].ToolCallID] {
			keep[j] = true
		}
	}
}

func shouldKeepMessage(m provider.Message, policy KeepPolicy) bool {
	if policy&KeepErrors != 0 && isErrorMessage(m) {
		return true
	}
	if policy&KeepUserMarked != 0 && isUserMarked(m) {
		return true
	}
	if policy&KeepProtected != 0 && isProtectedToolResult(m) {
		return true
	}
	return false
}

func isErrorMessage(m provider.Message) bool {
	if m.Role != provider.RoleTool {
		return false
	}
	s := strings.TrimSpace(strings.ToLower(m.Content))
	return strings.HasPrefix(s, "error:") || strings.HasPrefix(s, "blocked:")
}

func isUserMarked(m provider.Message) bool {
	if m.Role != provider.RoleUser {
		return false
	}
	s := strings.TrimSpace(strings.ToLower(m.Content))
	return strings.HasPrefix(s, "[[keep]]") ||
		strings.HasPrefix(s, "[keep]") ||
		strings.HasPrefix(s, "<keep>") ||
		strings.HasPrefix(s, "<!-- keep -->")
}

func findToolCaller(region []provider.Message, toolIndex int, id string) int {
	for i := toolIndex - 1; i >= 0; i-- {
		if region[i].Role != provider.RoleAssistant {
			continue
		}
		for _, tc := range region[i].ToolCalls {
			if tc.ID == id {
				return i
			}
		}
	}
	return -1
}

func toolCallIDs(m provider.Message) map[string]bool {
	ids := make(map[string]bool, len(m.ToolCalls))
	for _, tc := range m.ToolCalls {
		ids[tc.ID] = true
	}
	return ids
}

// ─── Summarizer ───

// summarizeWithRetry runs one cache-aligned summary attempt and, on failure
// (typically the summary request itself overflowing on a huge fold — 刀1a
// 阶梯的真实触发面), one slim rerun. Context cancellation is never retried.
func (a *AgentRunner) summarizeWithRetry(ctx context.Context, fold []provider.Message, instructions string) (string, error) {
	summary, err := a.summarize(ctx, fold, instructions, false)
	if err == nil || errors.Is(err, context.DeadlineExceeded) || errors.Is(err, context.Canceled) {
		return summary, err
	}
	return a.summarize(ctx, fold, instructions, true)
}

// summarize calls the summarizer over the fold region. forceSlim skips the
// size check and renders the bounded-transcript form directly (the retry rung
// after a failed full attempt — Distilled from Reasonix fold_ladder.go slim).
func (a *AgentRunner) summarize(ctx context.Context, fold []provider.Message, instructions string, forceSlim bool) (string, error) {
	if a.prov == nil {
		return "", fmt.Errorf("no provider available for summarization")
	}
	ctx, cancel := context.WithTimeout(ctx, summaryTimeout)
	defer cancel()

	// 缓存对齐的摘要调用（Distilled from Reasonix/dsh compaction-basic
	// summarizer）：请求 = 会话真实 system 消息 + 被折叠区间消息按原样原序
	// 重放 + 压缩指令作为最后一条 user 消息。前缀与上一真实请求逐字一致，
	// 命中 provider 热 KV 缓存——摘要输入按 cache-read 计价而非全价重付，
	// 且模型在原生对话格式里做摘要。前缀不变量：system + fold 必须逐字
	// 重放（会话消息即上线消息，reasoning_content 由 provider 装配时丢弃）；
	// 动态内容只允许出现在最后一条指令消息里。
	instr := summaryInstruction
	if instructions != "" {
		instr = instructions + "\n\n" + instr
	}
	msgs := make([]provider.Message, 0, len(fold)+3)
	for _, m := range a.session.Messages {
		if m.Role == provider.RoleSystem {
			msgs = append(msgs, m)
		}
	}
	// 刀1a 压缩救援阶梯 slim 档：折叠区本身大到来不及重放时（估算摘要请求
	// 超出 window−预留−边际），逐消息截头换有界转录——溢出场景里全量重放
	// 的命运是摘要请求自己 400，slim 档把机械裸计数救回真摘要。fits 时
	// 逐字重放不变（缓存对齐是首选档，slim 永远是降档不是默认）；forceSlim
	// 是全量档被 provider 真实拒绝后的重试档（估算没料到的溢出）。
	foldRendered := fold
	if budget := a.summaryPromptBudget(); budget > 0 {
		overhead := estimateMessagesTokens(msgs) + estimateMessagesTokens([]provider.Message{{Content: instr}})
		if slimmed := slimFoldForSummary(a, fold, budget-overhead); slimmed != nil {
			foldRendered = slimmed
		} else if forceSlim {
			// 估算判 fits 但 provider 真实拒绝了全量档——半预算再裁一次；
			// 半预算仍 fits（nil）时保持全量形态=既有的同形重试语义。
			if slimmed := slimFoldForSummary(a, fold, (budget-overhead)/2); slimmed != nil {
				foldRendered = slimmed
			}
		}
	}
	msgs = append(msgs, foldRendered...)
	msgs = append(msgs, provider.Message{Role: provider.RoleUser, Content: instr})

	req := provider.Request{
		Messages:    msgs,
		Tools:       a.currentSchemas(),
		Temperature: 0,
		ConvID:      a.sessionID,
	}

	ch, err := a.prov.Stream(ctx, req)
	if err != nil {
		return "", err
	}

	var b strings.Builder
	var usage *provider.Usage
	for {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case chunk, ok := <-ch:
			if !ok {
				if usage != nil && usage.TotalTokens > 0 {
					a.sink.Emit(event.Event{Kind: event.Usage, Usage: usage, Pricing: a.pricing, Turn: a.turnNow()})
				}
				s := strings.TrimSpace(b.String())
				if s == "" {
					return "", fmt.Errorf("summarizer returned empty output")
				}
				return s, nil
			}
			switch chunk.Type {
			case provider.ChunkText:
				b.WriteString(chunk.Text)
			case provider.ChunkUsage:
				usage = chunk.Usage
			case provider.ChunkError:
				return "", chunk.Err
			}
		}
	}
}

// outputReserveTokens（Z1 蒸馏刀，ZCode compact/policy.ts preflight-v1 同源）：
// provider 窗口是 input+output 共享，压缩触发阈值的分母必须先扣输出侧——
// 否则「按 0.8 全窗触发」时输出预算在被计入的余量里被二次挤占，长输出
// 模型在 trigger 点即可能写满。gaea 无 per-model 输出上限跟踪
// （Request.MaxTokens 零值=引擎默认），取 ZCode preflight 上限 21K 常量；
// 小窗保护：预留至多窗口 1/4，防本地小窗模型阈值塌缩到即刻触发
// （刻意差异——ZCode 直接扣到 0，gaea 桌面有 8K 档本地引擎）。
const outputReserveTokens = 21_000

// idlePruneThreshold（Z2 蒸馏刀，ZCode microcompact TimeBased 同源）：
// 距上次采样成功 >60 分钟=用户离开后回来（桌面隔日场景）。此刻 provider
// 前缀缓存早已冷透（TTL 分钟级），清旧工具结果体零缓存代价；只清结果体
// 不动会话语义（无摘要、无折叠），下一条请求直接受益。
const idlePruneThreshold = 60 * time.Minute

// maybeIdlePrune 空闲触发闸：回合入口调用。无历史时刻（首轮）或未过阈值
// 静默跳过；prune 自身幂等且有 archive，不重复伤害。
func (a *AgentRunner) maybeIdlePrune() {
	v := a.lastStreamDoneUnixNano.Load()
	if v == 0 {
		return
	}
	if time.Since(time.Unix(0, v)) < idlePruneThreshold {
		return
	}
	if a.compaction.Window <= 0 {
		return
	}
	st, err := a.PruneStaleToolResults()
	if err != nil || st.Results == 0 {
		return
	}
	a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
		Text: fmt.Sprintf("idle prune: cleared %d stale tool results (~%d chars) after inactivity", st.Results, st.SavedChars)})
}

// effectiveWindow 触发阈值的分母：Window − 输出预留。仅用于 soft/high/force
// 触发判定与验收闸的 triggerTokens（同一阈值同分母）；checkpointCeiling 与
// tail 预算仍按全窗（前缀占比/尾部尺寸语义，非触发语义）。
func (a *AgentRunner) effectiveWindow() int {
	if a.compaction.Window <= 0 {
		return a.compaction.Window
	}
	reserve := outputReserveTokens
	if max := a.compaction.Window / 4; reserve > max {
		reserve = max
	}
	return a.compaction.Window - reserve
}

func (a *AgentRunner) ratio() float64 {
	if a.compaction.Ratio > 0 {
		return a.compaction.Ratio
	}
	return defaultCompactRatio
}

func (a *AgentRunner) softRatio() float64 {
	if a.compaction.SoftRatio > 0 {
		return a.compaction.SoftRatio
	}
	return defaultSoftCompactRatio
}

func (a *AgentRunner) forceRatio() float64 {
	if a.compaction.ForceRatio > 0 {
		return a.compaction.ForceRatio
	}
	return defaultCompactForceRatio
}

// ─── V5.0 legacy: preserved for checkpoint use ───

// ─── Todos extraction for backward compatibility ───

// readProgressFile reads the agent todo persistence file (.gaea/todos.md,
// v4.27.4 改名；回退旧名 .gaea/progress.md) from the project root — 实现
// 在 compact_util.go。Used by maybeCompact to inject current todo state into
// compaction instructions.
