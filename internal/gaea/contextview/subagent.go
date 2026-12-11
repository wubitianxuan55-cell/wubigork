package contextview

// subagent.go — 成员时间线（子代理 head）的数据源：把子代理 transcript（消息
// 序列）与它自己的用量行投影成日志条目，再走与主会话同一条折叠管线。
//
// 为什么需要它（2026-12-11 根修）：子代理 transcript 是 <dir>/subagents/<ref>.jsonl，
// 每行一条 provider.Message（role/content 形态），不是事件日志。此前
// GaeaSubagentContextView 直接按事件日志读它——每行 kind 为空，折出来 0 节点、
// 0 请求，成员 head 在真机上一直是空的（单元测试没发现是因为夹具写成了事件
// 格式）。上游 dsh-context 的统计卡靠各成员 head 的 cost/costRead 分列「当前
// Agent / 子 Agent / 编队」费用；成员 head 没数据，分列就永远是空。
//
// 用量从哪来：子代理的每次请求都由它的 runner 报一条 usage 事件，经
// subSinkFor 透传进**父会话**事件日志（source=subagent），2026-12-11 起带成员
// 标识（ref=本次运行、parentId=直接父 task 调用 ID）与 provider/model/window
// 盖戳。SubagentUsageByRef 按成员把它们挑出来，SubagentEntries 逐请求折回去。
// 纯函数、无 I/O：读盘与缓存在 App 绑定层。

import (
	"encoding/json"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
)

// SubagentUsageByRef 从主会话日志条目里挑出盖了成员标识的子代理用量行，按 ref
// 归组（日志序）。旧日志的用量行没有标识（2026-12-11 前写入）——不猜不归，
// 那些会话的成员 head 仍无用量。
func SubagentUsageByRef(entries []session.LogEntry) map[string][]session.LogEntry {
	var out map[string][]session.LogEntry
	for _, e := range entries {
		if e.Kind != "usage" {
			continue
		}
		var p usagePayload
		if json.Unmarshal(e.Payload, &p) != nil || p.Source != event.UsageSourceSubagent || p.Ref == "" {
			continue
		}
		if out == nil {
			out = map[string][]session.LogEntry{}
		}
		out[p.Ref] = append(out[p.Ref], e)
	}
	return out
}

// MemberTool 是成员发送面上的一个工具（名 + schema JSON），与日志
// request_header.tools 的条目同形——折叠器用与主会话同一个估算器计它的 token。
type MemberTool struct {
	Name   string `json:"name,omitempty"`
	Schema string `json:"schema,omitempty"`
}

// SubagentEntries 把子代理 transcript 的消息序列投影成日志条目，序号连续
// （1..n）。usage 是这个成员自己的用量行（日志序，见 SubagentUsageByRef）：
// 有它的步骤按运行期事件序落成「request_header → assistant_message →
// tool_result… → usage」，折叠器据此给出每一步真实的 token/费用与该步的
// 构成（header 行是快照点，与主会话同一口径）。
//
// tools 是成员的发送面工具清单，落进每条 request_header：transcript 里没有
// 工具 schema，而它往往是成员提示里最大的一块（2026-12-11 真实数据：52 个工具
// ≈4.2K token，成员首请求 ≈7.6K）——不带它，成员的当前构成与占用率会低报一大半。
// 调用方从父会话日志的请求头取（见 App 层 memberTools）；nil = 未知，不造。
//
// 配对：一个响应对应一次请求，assistant 消息与用量行都按发生顺序排列——从
// 尾部向前配对。尾部配对比头部配对稳：压缩/续跑改写的是 transcript 头部
// （早期 assistant 消息已不在），用量行先于 transcript 快照落盘的在途瞬态
// 也只错在最后一条。配不上的更早用量行（早于现存最早的 assistant 消息）落成
// 无节点的步骤——token/费用照常计入，构成取当时的 surface，是近似。
//
// 没有任何可认领的用量行（旧日志）时沿用 session.ToLogEntries：回合末按估算
// 关闭请求（诚实标注 estimated）。
func SubagentEntries(msgs []provider.Message, usage []session.LogEntry, tools []MemberTool) []session.LogEntry {
	if len(usage) == 0 {
		return session.ToLogEntries(msgs)
	}
	// 尾部配对：assistant 消息下标 → 用量行下标。
	var assistants []int
	for i := range msgs {
		if msgs[i].Role == provider.RoleAssistant {
			assistants = append(assistants, i)
		}
	}
	pair := map[int]int{}
	a, u := len(assistants)-1, len(usage)-1
	for ; a >= 0 && u >= 0; a, u = a-1, u-1 {
		pair[assistants[a]] = u
	}
	early := usage[:u+1] // 配不上的更早用量行（可能为空）

	w := &subEntryWriter{}
	baseTs := usage[0].Ts
	if baseTs == 0 {
		baseTs = 1 // 时间未知也不落 0：折叠器把 0 当「无时间」
	}
	ts := baseTs // 当前时间游标：最后一条已知时间，逐步推进
	turnOpen := false
	systemText := ""
	lastWindow := 0
	closeTurn := func() {
		if turnOpen {
			w.add("turn_done", ts, map[string]string{})
			turnOpen = false
		}
	}
	openTurn := func() {
		if !turnOpen {
			w.add("turn_started", ts, map[string]string{})
			turnOpen = true
		}
	}
	headerOf := func(row session.LogEntry) map[string]any {
		var p usagePayload
		_ = json.Unmarshal(row.Payload, &p)
		if p.Window > 0 {
			lastWindow = p.Window
		}
		hdr := map[string]any{
			"system":   systemText,
			"window":   lastWindow,
			"provider": p.Provider,
			"model":    p.Model,
		}
		if len(tools) > 0 {
			hdr["tools"] = tools
		}
		return hdr
	}
	// stepUsage 落一条成员自己的用量行：去掉 source 标记——对成员时间线而言
	// 它就是「本会话的请求」，走折叠器的主路径。
	stepUsage := func(row session.LogEntry) {
		var fields map[string]json.RawMessage
		if json.Unmarshal(row.Payload, &fields) != nil {
			return
		}
		delete(fields, "source")
		payload, err := json.Marshal(fields)
		if err != nil {
			return
		}
		if row.Ts > 0 {
			ts = row.Ts
		}
		w.add("usage", ts, json.RawMessage(payload))
	}
	earlyFlushed := false
	flushEarly := func() {
		if earlyFlushed {
			return
		}
		earlyFlushed = true
		for _, row := range early {
			openTurn()
			if row.Ts > 0 {
				ts = row.Ts
			}
			w.add("request_header", ts, headerOf(row))
			stepUsage(row)
		}
	}

	curUsage, curPaired := 0, false // 当前步骤（assistant 起、到下一条 assistant 前）配到的用量行
	for i := range msgs {
		m := msgs[i]
		switch m.Role {
		case provider.RoleSystem:
			systemText = joinSystemPart(systemText, m.Content)
		case provider.RoleUser:
			closeTurn()
			openTurn()
			user := map[string]any{"content": m.Content}
			if m.Name != "" {
				user["name"] = m.Name
			}
			w.add("user_message", ts, user)
		case provider.RoleAssistant:
			// 上一步到此结束：先落它的用量行，再开本步的请求头。
			if curPaired {
				stepUsage(usage[curUsage])
				curPaired = false
			}
			if idx, ok := pair[i]; ok {
				flushEarly()
				openTurn()
				if usage[idx].Ts > 0 {
					ts = usage[idx].Ts
				}
				w.add("request_header", ts, headerOf(usage[idx]))
				curUsage, curPaired = idx, true
			}
			calls := make([]map[string]any, 0, len(m.ToolCalls))
			for _, tc := range m.ToolCalls {
				calls = append(calls, map[string]any{"id": tc.ID, "name": tc.Name, "args": tc.Arguments})
			}
			w.add("assistant_message", ts, map[string]any{
				"text": m.Content, "reasoning": m.ReasoningContent, "tool_calls": calls,
			})
		case provider.RoleTool:
			w.add("tool_result", ts, map[string]any{"id": m.ToolCallID, "name": m.Name, "output": m.Content})
		default:
			continue // 未知角色不投影（与 ToLogEntries 同：拒绝猜测）
		}
	}
	// 末步的用量行落在全部消息之后（在途请求的响应尚未进 transcript 时，
	// 它的用量行也在这里收尾——一个没有节点的步骤）。
	if curPaired {
		stepUsage(usage[curUsage])
	} else if len(assistants) == 0 {
		flushEarly()
	}
	closeTurn()
	return w.entries
}

// joinSystemPart 拼接 system 片段（与 session.joinPromptPart 同风格：空行分隔）。
func joinSystemPart(a, b string) string {
	if b == "" {
		return a
	}
	if a == "" {
		return b
	}
	return a + "\n\n" + b
}

// subEntryWriter 按落单顺序编连续序号（上游以序号取该步之前的 surface、按
// 「请求头序号 − 1」取系统提示词，都要求行序号连续无空洞）。
type subEntryWriter struct {
	entries []session.LogEntry
	seq     int64
}

func (w *subEntryWriter) add(kind string, ts int64, payload any) {
	b, err := json.Marshal(payload)
	if err != nil {
		return // 内部固定形状，不可能失败
	}
	w.seq++
	w.entries = append(w.entries, session.LogEntry{Seq: w.seq, Ts: ts, Kind: kind, Payload: b})
}
