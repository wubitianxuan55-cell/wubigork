package app

import (
	"fmt"
	"strings"
	"time"

	gaeaProvider "github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

// 侧聊 transcript → 官方事件流的折叠。
//
// 官方侧聊视图不读 gaea 的 transcript，只认它自己的会话日志词表
// （上游 client/sidechat-transcript.ts）。gaea 线程的 transcript 是一串
// provider.Message（system / user / assistant / tool），这里按上游的折叠规则逐种译出：
//
//	user/message         读者送进线程的消息（带认领 id，待发气泡据此与落地行去重）
//	turn/start·turn/end 一轮的边界：work 行按轮分组、结束后可折叠；失败的一轮出
//	                    一条错误行（reason.kind = error），被中止出「已停止」行
//	assistant/message   一轮里的一步：content 里 reasoning / text 各成一块
//	tool/call           该步的工具调用（名字与参数键已译成官方词表）
//	tool/result         配对结果：信封解包成正文，失败带 isError，能出卡片的带 meta
//
// 上游词表里另有七种（assistant/attempt、tool/ptc-dispatch*、deliverables/presented、
// llm/retry*、compaction/summary）：gaea 线程没有对应的事实源（没有 PTC 子调用，
// 重试与压缩不落线程 transcript，没有 present 工具），如实不出。

// 边界注入的来源标记：上游 SIDE_INJECTION_SOURCE_KIND 原文。转录据此把它画成
// 折叠的注入行，而不是读者的气泡。
const sidechatInjectionSource = "plugin:dsh-better-sidebar"

// sidechatNudgeSource 是运行时注入线程的提醒（回合内的纠偏 / 收尾提示）的来源标记。
// 任何不是 user 的 source.kind 都画成注入行。
const sidechatNudgeSource = "agent"

// sidechatClaimLookahead 是认领表里向前找匹配的范围。认领后没能落进 transcript 的
// 那条（运行在写消息前就失败了）不会被匹配到，靠这个窗口跨过去。
const sidechatClaimLookahead = 16

type sidechatEventsInput struct {
	Messages  []SubagentTranscriptMessage
	SeedCount int
	Base      int64
	Claimed   []sidechatClaim
	// Running：线程此刻在跑。只对没有轮记录的旧轮生效——有记录的轮看自己的结局。
	Running bool
	Now     int64
}

// sidechatProgress 是线程此刻推进到哪一轮的下一步（流式增量行挂在这个位置上，
// 落地的 assistant/message 靠同一个 turn:step 把它原位换掉）。
type sidechatProgress struct {
	Turn int64
	Step int64
}

func sidechatEventsOf(
	in sidechatEventsInput,
) ([]sidebarhost.SidechatEvent, *sidebarhost.SidechatForkPoint, sidechatProgress) {
	seedCount := in.SeedCount
	if seedCount < 0 || seedCount > len(in.Messages) {
		seedCount = 0
	}
	base := in.Base
	if base <= 0 {
		base = in.Now
	}
	now := in.Now
	if now <= 0 {
		now = time.Now().UnixMilli()
	}
	if base <= 0 {
		base = now
	}
	f := &sidechatFolder{
		now:      now,
		clock:    base,
		callArgs: map[string]string{},
		callTurn: map[string]int64{},
		callStep: map[string]int64{},
		events: []sidebarhost.SidechatEvent{{
			Type: "session/end-seed", Seq: 0, Time: base,
			Data: map[string]any{"inherited": seedCount > 0},
		}},
	}
	for _, message := range in.Messages[seedCount:] {
		f.add(message, in.Claimed)
	}
	f.finish(in.Running)
	return f.events, sidechatForkOf(in.Messages, seedCount), f.progress()
}

type sidechatFolder struct {
	events []sidebarhost.SidechatEvent
	// now / clock：有轮记录的轮用记录里的时刻，没有的按 clock + seq 合成。
	now       int64
	clock     int64
	seq       int64
	inTurn    int64
	turn      int64
	step      int64
	turnStart int64
	open      bool
	current   *sidechatClaim
	claim     int
	callArgs  map[string]string
	callTurn  map[string]int64
	callStep  map[string]int64
}

func (f *sidechatFolder) add(m SubagentTranscriptMessage, claimed []sidechatClaim) {
	switch {
	case m.Role == string(gaeaProvider.RoleUser) && m.ToolCallID == "":
		f.addUser(m, claimed)
	case m.Role == string(gaeaProvider.RoleAssistant):
		f.addAssistant(m)
	case m.Role == string(gaeaProvider.RoleTool) || m.ToolCallID != "":
		f.addTool(m)
	}
}

func (f *sidechatFolder) addUser(m SubagentTranscriptMessage, claimed []sidechatClaim) {
	injection, question := splitSidechatBoundary(m.Content)
	// 认领表里下一条对得上的就是读者送的（线程建立时「边界 + 提问」合成的那条也算）。
	// 对不上的是运行时注入的提醒：它以 user 角色落在 transcript 里，但不是读者打的字。
	match := -1
	for j := f.claim; j < len(claimed) && j < f.claim+sidechatClaimLookahead; j++ {
		if sidechatClaimMatches(m.Content, claimed[j].Text) {
			match = j
			break
		}
	}
	if match < 0 && len(claimed) > 0 {
		f.emit("user/message", "append", map[string]any{
			"content": []any{map[string]any{"type": "text", "text": m.Content}},
			"source":  map[string]any{"kind": sidechatNudgeSource},
		})
		return
	}
	f.closeTurn()
	var claim *sidechatClaim
	if match >= 0 {
		f.claim = match + 1
		claim = &claimed[match]
	}
	// 没有认领账的旧线程（claimed 为空）：每条 user 消息都按读者消息画。
	f.beginTurn(claim)
	if injection != "" {
		f.emit("user/message", "append", map[string]any{
			"content": []any{map[string]any{"type": "text", "text": injection}},
			"source":  map[string]any{"kind": sidechatInjectionSource},
		})
	}
	data := map[string]any{
		"content": []any{map[string]any{"type": "text", "text": question}},
		"source":  map[string]any{"kind": "user"},
	}
	if claim != nil && claim.ID != "" {
		data["id"] = claim.ID
	}
	f.emit("user/message", "append", data)
}

func (f *sidechatFolder) addAssistant(m SubagentTranscriptMessage) {
	f.step++
	var content []any
	if reasoning := m.Reasoning; reasoning != "" {
		content = append(content, map[string]any{"type": "reasoning", "text": reasoning})
	}
	if text := m.Content; text != "" {
		content = append(content, map[string]any{"type": "text", "text": text})
	}
	if len(content) > 0 {
		seq := f.seq + 1
		f.emit("assistant/message", "append", map[string]any{
			"turn": f.turn, "step": f.step,
			"message": map[string]any{
				"id":      fmt.Sprintf("side-assistant-%d", seq),
				"content": content,
			},
		})
	}
	for _, call := range m.ToolCalls {
		if call.ID == "" {
			continue
		}
		name := dshToolName(call.Name)
		arguments := dshToolArgs(name, call.Arguments)
		f.callArgs[call.ID] = arguments
		f.callTurn[call.ID], f.callStep[call.ID] = f.turn, f.step
		f.emit("tool/call", "", map[string]any{
			"turn": f.turn, "step": f.step, "callId": call.ID,
			"name": name, "arguments": arguments,
		})
	}
}

func (f *sidechatFolder) addTool(m SubagentTranscriptMessage) {
	if m.ToolCallID == "" && m.Name == "" {
		return
	}
	turn, step := f.turn, f.step
	if called, ok := f.callTurn[m.ToolCallID]; ok {
		turn, step = called, f.callStep[m.ToolCallID]
	}
	name := dshToolName(m.Name)
	result := translateToolResult(name, f.callArgs[m.ToolCallID], m.Content)
	message := map[string]any{
		"role":       "tool",
		"source":     map[string]any{"kind": "tool", "callId": m.ToolCallID},
		"toolCallId": m.ToolCallID,
		"content":    []any{map[string]any{"type": "text", "text": result.Text}},
	}
	if result.IsError {
		message["isError"] = true
	}
	data := map[string]any{"turn": turn, "step": step, "message": message}
	if result.Meta != nil {
		data["meta"] = result.Meta
	}
	f.emit("tool/result", "append", data)
}

func (f *sidechatFolder) beginTurn(claim *sidechatClaim) {
	f.turn++
	f.step = 0
	f.current = claim
	f.turnStart = 0
	if claim != nil && claim.StartedAt > 0 {
		f.turnStart = claim.StartedAt
	}
	f.open = true
	// turn/start 落在记录的起始时刻上：轮时长 = turn/end − turn/start。
	f.inTurn = -1
	f.emit("turn/start", "", map[string]any{"turn": f.turn})
}

// closeTurn 收口当前轮。结局取自这一轮的认领记录；没有记录（升级前的旧轮，或
// 进程没在运行中死掉的那一轮）就不带 reason——只标「这一轮已经结束」，不替它
// 说成功还是失败。
func (f *sidechatFolder) closeTurn() {
	if !f.open {
		return
	}
	data := map[string]any{"turn": f.turn}
	var endedAt int64
	if f.current != nil {
		endedAt = f.current.EndedAt
		switch {
		case f.current.Aborted:
			data["reason"] = map[string]any{"kind": "aborted"}
		case f.current.Error != "":
			data["reason"] = map[string]any{"kind": "error", "error": map[string]any{"message": f.current.Error}}
		case f.current.EndedAt > 0:
			data["reason"] = map[string]any{"kind": "stop"}
		}
	}
	f.seq++
	stamp := f.clock + f.seq
	if f.turnStart > 0 {
		stamp = max(endedAt, f.turnStart+f.inTurn+1)
	}
	f.events = append(f.events, sidebarhost.SidechatEvent{
		Type: "turn/end", Seq: f.seq, Time: stamp, Data: data,
	})
	f.open = false
}

// settled 报告当前轮是否已经收口（有认领记录的轮看记录）。
func (f *sidechatFolder) settled() bool {
	if f.current == nil || f.current.StartedAt == 0 {
		return false
	}
	return f.current.EndedAt > 0 || f.current.Error != "" || f.current.Aborted
}

func (f *sidechatFolder) finish(running bool) {
	if !f.open {
		return
	}
	if f.current != nil && f.current.StartedAt > 0 {
		if f.settled() {
			f.closeTurn()
		}
		return
	}
	if !running {
		f.closeTurn()
	}
}

func (f *sidechatFolder) emit(eventType, surfaceOp string, data map[string]any) {
	f.seq++
	f.inTurn++
	stamp := f.clock + f.seq
	if f.turnStart > 0 {
		stamp = f.turnStart + f.inTurn
	}
	f.events = append(f.events, sidebarhost.SidechatEvent{
		Type: eventType, Seq: f.seq, Time: stamp, SurfaceOp: surfaceOp, Data: data,
	})
}

func (f *sidechatFolder) progress() sidechatProgress {
	return sidechatProgress{Turn: f.turn, Step: f.step + 1}
}

// sidechatClaimMatches 判一条 user 消息是不是某次认领的那条：正文相等，或
// 「边界提示 + 空行 + 正文」（建线程时的首条把两者合在一条消息里送给模型）。
func sidechatClaimMatches(content, text string) bool {
	if text == "" {
		return false
	}
	return content == text ||
		content == sidechatBoundaryPrompt+"\n\n"+text ||
		content == sidechatLegacyBoundaryPrompt+"\n\n"+text
}

// splitSidechatBoundary 把「边界提示 + 提问」合成的一条消息拆开；不是这种形状
// 就整条当提问。
func splitSidechatBoundary(content string) (injection, question string) {
	for _, boundary := range []string{sidechatBoundaryPrompt, sidechatLegacyBoundaryPrompt} {
		if prefix := boundary + "\n\n"; strings.HasPrefix(content, prefix) {
			return boundary, content[len(prefix):]
		}
	}
	return "", content
}

// sidechatForkOf 取线程分叉点的父会话最后一问一答（分叉之前的全文不跨线）。
func sidechatForkOf(messages []SubagentTranscriptMessage, seedCount int) *sidebarhost.SidechatForkPoint {
	if seedCount <= 0 {
		return nil
	}
	fork := &sidebarhost.SidechatForkPoint{CutSeq: 0}
	for index := seedCount - 1; index >= 0; index-- {
		message := messages[index]
		if fork.User == nil && message.Role == string(gaeaProvider.RoleUser) && strings.TrimSpace(message.Content) != "" {
			fork.User = &sidebarhost.SidechatPart{Seq: int64(index + 1), Text: message.Content}
		}
		if fork.Assistant == nil && message.Role == string(gaeaProvider.RoleAssistant) && strings.TrimSpace(message.Content) != "" {
			fork.Assistant = &sidebarhost.SidechatPart{Seq: int64(index + 1), Text: message.Content}
		}
		if fork.User != nil && fork.Assistant != nil {
			break
		}
	}
	return fork
}

// sidechatLiveEvents 把正在跑的那一步的流式增量写成官方 live-chunk 行：正文与思考
// 各一行，turn:step 取即将落地的那一步，落地后原位替换。
func sidechatLiveEvents(
	tail int64, now int64, progress sidechatProgress, text, reasoning string,
) []sidebarhost.SidechatEvent {
	live := []sidebarhost.SidechatEvent{}
	if reasoning != "" {
		live = append(live, sidechatLiveEvent(tail+1, now, progress, "reasoning-delta", 0, reasoning))
	}
	if text != "" {
		index := int64(0)
		if reasoning != "" {
			index = 1
		}
		live = append(live, sidechatLiveEvent(tail+int64(len(live))+1, now, progress, "text-delta", index, text))
	}
	return live
}

func sidechatLiveEvent(
	seq, now int64, progress sidechatProgress, chunkType string, index int64, text string,
) sidebarhost.SidechatEvent {
	return sidebarhost.SidechatEvent{
		Type: "assistant/live-chunk", Seq: seq, Time: now,
		Data: map[string]any{
			"attemptId": "sidechat",
			"turn":      progress.Turn,
			"step":      progress.Step,
			"index":     index,
			"chunk":     map[string]any{"type": chunkType, "index": index, "text": text},
		},
	}
}
