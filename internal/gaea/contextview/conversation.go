package contextview

// conversation.go — 会话分页（上游 dsh-context 步详情正文通道的 gaea 侧）。
// 上游视图点开某一步时经 remote.session.page 回读会话记录，按它自己的
// 历史分页契约（client/historyPage.ts 的 pageNodesOf / headerContentOf）解析
// 出用户消息、助手消息（含思考与工具调用）、工具调用与结果、请求头内容。
// 这里把 gaea 的日志行翻译成同一契约的记录。纯函数，无 I/O。

import (
	"encoding/json"
	"strconv"
	"strings"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// ConversationRecord 是会话分页里的一条记录。Type 对齐上游事件名：
// user/message | assistant/message | tool/call | tool/result |
// request/header | system/message | compaction/summary；Seq 是日志行序号；
// Data 是该类型的载荷。
type ConversationRecord struct {
	Type string `json:"type"`
	Seq  int64  `json:"seq"`
	Data any    `json:"data"`
}

// ConversationPage 是一次分页读取的结果（上游 remote.session.page 的 value）。
type ConversationPage struct {
	Records []ConversationRecord `json:"records"`
}

// MaxConversationRows 是单页最多回读的日志行数：一步连同配对所需的行远小于
// 此，超限时保留靠近 throughSeq 的行（丢最旧）。
const MaxConversationRows = 400

// ConversationPageFor 返回 throughSeq 所在步骤的会话记录（含 throughSeq 及
// 之前的行；该步的助手消息之后、下一请求头之前的 tool_dispatch 也带上——
// 运行期日志里工具派发排在 message 之后，助手消息的工具调用块要靠它们）。
//
// 系统提示词的读取键是「请求头行序号 − 1」（见 adapter 的 systems 映射）：
// 当 throughSeq 的下一行是 request_header 时，额外附一条该请求头的
// system/message 记录（Seq = throughSeq）。
func ConversationPageFor(entries []session.LogEntry, throughSeq int64) ConversationPage {
	end := 0
	for i := range entries {
		if entries[i].Seq > throughSeq {
			break
		}
		end = i + 1
	}
	// 回溯到本步的 request_header（没有则退到 MaxConversationRows 行）。
	start := end
	for i := end - 1; i >= 0; i-- {
		if entries[i].Kind == session.KindRequestHeader || end-i >= MaxConversationRows {
			start = i
			break
		}
		start = i
	}
	// 前瞻：到下一请求头为止的 tool_dispatch 行。
	ahead := end
	for ahead < len(entries) && entries[ahead].Kind != "tool_dispatch" && entries[ahead].Kind != session.KindRequestHeader {
		ahead++
	}
	lookEnd := ahead
	for lookEnd < len(entries) && entries[lookEnd].Kind == "tool_dispatch" {
		lookEnd++
	}

	page := ConversationPage{Records: []ConversationRecord{}}
	for i := start; i < end; i++ {
		e := entries[i]
		switch e.Kind {
		case session.KindRequestHeader:
			if rec, ok := headerRecord(e); ok {
				page.Records = append(page.Records, rec)
			}
		case session.KindUserMessage:
			if rec, ok := userRecord(e); ok {
				page.Records = append(page.Records, rec)
			}
		case "message", session.KindAssistantMessage:
			if rec, ok := assistantRecord(entries, i, lookEnd); ok {
				page.Records = append(page.Records, rec)
			}
		case "tool_dispatch":
			if rec, ok := toolCallRecord(e); ok {
				page.Records = append(page.Records, rec)
			}
		case session.KindToolResult:
			if rec, ok := toolResultRecord(e); ok {
				page.Records = append(page.Records, rec)
			}
		case "compaction_done":
			if recs := compactionRecords(e); len(recs) > 0 {
				page.Records = append(page.Records, recs...)
			}
		}
	}
	for i := end; i < lookEnd; i++ {
		if rec, ok := toolCallRecord(entries[i]); ok {
			page.Records = append(page.Records, rec)
		}
	}
	if end < len(entries) && entries[end].Kind == session.KindRequestHeader {
		if rec, ok := systemRecord(entries[end], throughSeq); ok {
			page.Records = append(page.Records, rec)
		}
	}
	return page
}

// headerRecord 出 request/header 记录：工具清单（名称、描述、schema）。
func headerRecord(e session.LogEntry) (ConversationRecord, bool) {
	var p requestHeaderPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return ConversationRecord{}, false
	}
	tools := make([]map[string]any, 0, len(p.Tools))
	for _, t := range p.Tools {
		if strings.TrimSpace(t.Name) == "" {
			continue
		}
		tool := map[string]any{"name": t.Name, "schema": schemaOf(t.Schema)}
		if desc := schemaDescription(t.Schema); desc != "" {
			tool["description"] = desc
		}
		tools = append(tools, tool)
	}
	return ConversationRecord{
		Type: "request/header",
		Seq:  e.Seq,
		Data: map[string]any{"header": map[string]any{"tools": tools}},
	}, true
}

// systemRecord 出 system/message 记录（系统提示词全文）。Seq 用调用方给的键。
func systemRecord(e session.LogEntry, seq int64) (ConversationRecord, bool) {
	var p requestHeaderPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil || strings.TrimSpace(p.System) == "" {
		return ConversationRecord{}, false
	}
	return ConversationRecord{
		Type: "system/message",
		Seq:  seq,
		Data: map[string]any{"message": map[string]any{
			"content": []map[string]any{{"type": "text", "text": p.System}},
		}},
	}, true
}

// userRecord 出 user/message 记录（正文文本块）。
func userRecord(e session.LogEntry) (ConversationRecord, bool) {
	var p userPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil || strings.TrimSpace(p.Content) == "" {
		return ConversationRecord{}, false
	}
	return ConversationRecord{
		Type: "user/message",
		Seq:  e.Seq,
		Data: map[string]any{"content": []map[string]any{{"type": "text", "text": p.Content}}},
	}, true
}

// assistantRecord 出 assistant/message 记录：思考块、正文块、工具调用块。
// 运行期日志的消息行不带工具调用，工具调用是它之后的 tool_dispatch 行
// （[i+1, lookEnd)）；迁移日志的 assistant_message 内嵌 tool_calls。
func assistantRecord(entries []session.LogEntry, i, lookEnd int) (ConversationRecord, bool) {
	e := entries[i]
	var p assistantPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return ConversationRecord{}, false
	}
	blocks := make([]map[string]any, 0, 4)
	if strings.TrimSpace(p.Reasoning) != "" {
		blocks = append(blocks, map[string]any{"type": "reasoning", "text": p.Reasoning})
	}
	if strings.TrimSpace(p.Text) != "" {
		blocks = append(blocks, map[string]any{"type": "text", "text": p.Text})
	}
	for _, tc := range p.ToolCalls {
		blocks = append(blocks, map[string]any{
			"type": "tool-call", "name": tc.Name, "arguments": tc.Args, "callId": tc.ID,
		})
	}
	for j := i + 1; j < lookEnd; j++ {
		if entries[j].Kind != "tool_dispatch" {
			continue
		}
		var d toolDispatchPayload
		if err := json.Unmarshal(entries[j].Payload, &d); err != nil || d.Partial || d.Name == "" {
			continue
		}
		blocks = append(blocks, map[string]any{
			"type": "tool-call", "name": d.Name, "arguments": d.Args, "callId": d.ID,
		})
	}
	if len(blocks) == 0 {
		return ConversationRecord{}, false
	}
	return ConversationRecord{
		Type: "assistant/message",
		Seq:  e.Seq,
		Data: map[string]any{"message": map[string]any{"content": blocks}},
	}, true
}

// toolCallRecord 出 tool/call 记录（调用 id、工具名、参数原文）。
func toolCallRecord(e session.LogEntry) (ConversationRecord, bool) {
	var p toolDispatchPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil || p.Partial || p.ID == "" || p.Name == "" {
		return ConversationRecord{}, false
	}
	return ConversationRecord{
		Type: "tool/call",
		Seq:  e.Seq,
		Data: map[string]any{"callId": p.ID, "name": p.Name, "arguments": p.Args},
	}, true
}

// toolResultRecord 出 tool/result 记录（按调用 id 配对回 tool/call）。错误
// 返回照实标 isError，正文取错误文本。
func toolResultRecord(e session.LogEntry) (ConversationRecord, bool) {
	var p toolResultPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil || p.ID == "" {
		return ConversationRecord{}, false
	}
	text := p.Output
	isError := p.Err != ""
	if isError {
		text = p.Err
	}
	return ConversationRecord{
		Type: "tool/result",
		Seq:  e.Seq,
		Data: map[string]any{"message": map[string]any{
			"toolCallId": p.ID,
			"isError":    isError,
			"content":    []map[string]any{{"type": "text", "text": text}},
		}},
	}, true
}

// compactionRecords 出压缩摘要的一对记录：compaction/summary（摘要正文）与
// 带 compactionId 来源的 user/message（上游据此把该行认成压缩节点）。
func compactionRecords(e session.LogEntry) []ConversationRecord {
	var p struct {
		Summary string `json:"summary"`
	}
	if err := json.Unmarshal(e.Payload, &p); err != nil || strings.TrimSpace(p.Summary) == "" {
		return nil
	}
	id := "compaction-" + strconv.FormatInt(e.Seq, 10)
	blocks := []map[string]any{{"type": "text", "text": p.Summary}}
	return []ConversationRecord{
		{Type: "compaction/summary", Seq: e.Seq, Data: map[string]any{"compactionId": id, "summary": blocks}},
		{Type: "user/message", Seq: e.Seq, Data: map[string]any{
			"source":  map[string]any{"kind": "plugin", "compactionId": id},
			"content": blocks,
		}},
	}
}

// schemaOf 把工具 schema 字符串解成对象交给上游（它按对象显示与检索）；
// 不是 JSON 时原样给字符串。
func schemaOf(schema string) any {
	var parsed any
	if err := json.Unmarshal([]byte(schema), &parsed); err != nil {
		return schema
	}
	return parsed
}

// schemaDescription 从工具 schema 里取 description（顶层；没有则空）。
func schemaDescription(schema string) string {
	var parsed struct {
		Description string `json:"description"`
	}
	if err := json.Unmarshal([]byte(schema), &parsed); err != nil {
		return ""
	}
	return parsed.Description
}
