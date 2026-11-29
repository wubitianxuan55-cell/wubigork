// Package whisper — post_chat_turn.go
// 对话后管线：工作记忆更新 → 状态标记 → 共享事件计数 → 习惯库快照
//
// 2026-11-29 记忆体系重建：人格记忆（事实 / 图谱 / 情节 / 关联 / 时间锚点及其
// 自动抽取与巩固）整体退役。长期记忆统一在 mnemo，只经两个接缝使用：会话前缀
// （MemoryPrefix）与本轮召回（RecallMemory）；写入只有面板手写与 remember 确认
// 两条路，都在 app 层。本文件不再写任何记忆。

package whisper

// ─── PostTurnContext ─────────────────────────────────────────

// PostTurnContext 对话后管线上下文
type PostTurnContext struct {
	SessionID     string
	TurnIndex     int
	UserMsg       string
	AssistantText string
	Event         Event
	AdultMode     bool
	SkipIngest    bool
}

// ─── FinalizeTurn ────────────────────────────────────────────

// FinalizeTurn 对话后主入口：补工作记忆里的助手回复、落轮次、共享事件计数，
// 最后把习惯库快照进 State（app 层随后持久化）。
func FinalizeTurn(orch *Orchestrator, ctx PostTurnContext) {
	// 1. 更新工作记忆中的助手回复
	updateWorkingMemoryReply(orch, ctx.SessionID, ctx.TurnIndex, ctx.AssistantText)

	// 2. 状态标记
	orch.State.Counters.TotalTurns = ctx.TurnIndex

	// 3. 共享事件数
	orch.State.Counters.SharedEventsCount++

	// 4. 习惯库快照进 State（user_habits 随 companion_state 落库）
	orch.syncHabitsToState()
}

func updateWorkingMemoryReply(orch *Orchestrator, sessionID string, turnIndex int, reply string) {
	if orch.WM == nil {
		return
	}
	recent := orch.WM.GetRecent(sessionID)
	if len(recent) == 0 {
		return
	}
	// 直接通过索引修改底层数组，避免值拷贝
	idx := len(recent) - 1
	if recent[idx].TurnIndex == turnIndex && recent[idx].AssistantText == "" {
		recent[idx].AssistantText = reply
	}
}
