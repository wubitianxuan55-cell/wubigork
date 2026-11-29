package contextview

import (
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// 会话分页：gaea 日志行 → 上游 dsh-context 历史分页契约记录。夹具照运行期
// 日志的真实行序：请求头 → 增量 → message → usage → tool_dispatch → tool_result。

func pageFixture() []session.LogEntry {
	return []session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", map[string]any{
			"system": "你是办公助手",
			"tools": []any{map[string]any{
				"name": "read_file", "schema": `{"type":"object","description":"读取文件","properties":{}}`,
			}},
		}),
		entry(3, "user_message", map[string]any{"content": "看下 a.txt"}),
		entry(4, "reasoning", map[string]any{"delta": "先读"}),
		entry(5, "text", map[string]any{"delta": "好的"}),
		entry(6, "message", map[string]any{"text": "好的", "reasoning": "先读"}),
		entry(7, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(8, "tool_dispatch", map[string]any{"id": "c1", "name": "read_file", "args": `{"path":"a.txt"}`}),
		entry(9, "tool_dispatch", map[string]any{"id": "c2", "name": "grep", "args": `{"pattern":"x"}`}),
		entry(10, "tool_result", map[string]any{"id": "c1", "name": "read_file", "output": "文件内容"}),
		entry(11, "tool_result", map[string]any{"id": "c2", "name": "grep", "err": "boom"}),
		entry(12, "phase", map[string]any{"phase": "tools"}),
	}
}

func recordsOf(t *testing.T, page ConversationPage, typ string) []ConversationRecord {
	t.Helper()
	var out []ConversationRecord
	for _, r := range page.Records {
		if r.Type == typ {
			out = append(out, r)
		}
	}
	return out
}

func dataMap(t *testing.T, r ConversationRecord) map[string]any {
	t.Helper()
	m, ok := r.Data.(map[string]any)
	if !ok {
		t.Fatalf("%s@%d data is %T, want map", r.Type, r.Seq, r.Data)
	}
	return m
}

// 助手消息的工具调用块来自它之后的 tool_dispatch 行（运行期日志里派发排在
// message 之后）；每条派发同时出一条 tool/call 记录供结果配对。
func TestConversationPageAssistantToolCallsFollowMessage(t *testing.T) {
	page := ConversationPageFor(pageFixture(), 6)
	msgs := recordsOf(t, page, "assistant/message")
	if len(msgs) != 1 || msgs[0].Seq != 6 {
		t.Fatalf("assistant records = %+v", msgs)
	}
	message := dataMap(t, msgs[0])["message"].(map[string]any)
	blocks := message["content"].([]map[string]any)
	if len(blocks) != 4 {
		t.Fatalf("blocks = %+v, want reasoning + text + 2 tool-calls", blocks)
	}
	if blocks[0]["type"] != "reasoning" || blocks[1]["type"] != "text" {
		t.Fatalf("first blocks = %+v", blocks[:2])
	}
	if blocks[2]["type"] != "tool-call" || blocks[2]["name"] != "read_file" || blocks[2]["callId"] != "c1" {
		t.Fatalf("tool-call block = %+v", blocks[2])
	}
	calls := recordsOf(t, page, "tool/call")
	if len(calls) != 2 || dataMap(t, calls[0])["callId"] != "c1" || dataMap(t, calls[1])["arguments"] != `{"pattern":"x"}` {
		t.Fatalf("tool/call records = %+v", calls)
	}
	// 下一请求头之前的结果行不属于这次前瞻（throughSeq 之后只带派发行）。
	if got := recordsOf(t, page, "tool/result"); len(got) != 0 {
		t.Fatalf("unexpected tool/result ahead: %+v", got)
	}
}

// 工具结果按调用 id 配对：结果记录带 toolCallId，同页里它的 tool/call 在前；
// 错误返回照实标 isError、正文取错误文本。
func TestConversationPageToolResultPairsCall(t *testing.T) {
	page := ConversationPageFor(pageFixture(), 11)
	calls := recordsOf(t, page, "tool/call")
	results := recordsOf(t, page, "tool/result")
	if len(calls) != 2 || len(results) != 2 {
		t.Fatalf("calls = %d results = %d", len(calls), len(results))
	}
	firstResultIdx := -1
	for i, r := range page.Records {
		if r.Type == "tool/call" && r.Seq == 9 {
			firstResultIdx = i
		}
	}
	for i, r := range page.Records {
		if r.Type == "tool/result" && r.Seq == 11 && i < firstResultIdx {
			t.Fatal("tool/call for c2 must precede its tool/result")
		}
	}
	message := dataMap(t, results[1])["message"].(map[string]any)
	if message["toolCallId"] != "c2" || message["isError"] != true {
		t.Fatalf("result message = %+v", message)
	}
	content := message["content"].([]map[string]any)
	if content[0]["text"] != "boom" {
		t.Fatalf("error text = %+v", content)
	}
	if message := dataMap(t, results[0])["message"].(map[string]any); message["isError"] != false || message["toolCallId"] != "c1" {
		t.Fatalf("ok result message = %+v", message)
	}
}

// 请求头内容：按请求头序号取到工具清单（名称、描述、schema 对象）；系统
// 提示词的读取键是「请求头序号 − 1」——该键的下一行是请求头时附一条
// system/message 记录。
func TestConversationPageHeaderToolsAndSystemKey(t *testing.T) {
	entries := pageFixture()
	// 在 seq 12（phase）之后补一个请求头，制造「键 = 请求头序号 − 1」的读取。
	entries = append(entries, entry(13, "request_header", map[string]any{
		"system": "第二版系统提示词", "tools": []any{},
	}))
	page := ConversationPageFor(entries, 2)
	headers := recordsOf(t, page, "request/header")
	if len(headers) != 1 || headers[0].Seq != 2 {
		t.Fatalf("request/header records = %+v", headers)
	}
	tools := dataMap(t, headers[0])["header"].(map[string]any)["tools"].([]map[string]any)
	if len(tools) != 1 || tools[0]["name"] != "read_file" || tools[0]["description"] != "读取文件" {
		t.Fatalf("tools = %+v", tools)
	}
	if schema, ok := tools[0]["schema"].(map[string]any); !ok || schema["type"] != "object" {
		t.Fatalf("schema should be parsed as an object, got %#v", tools[0]["schema"])
	}
	if got := recordsOf(t, page, "system/message"); len(got) != 0 {
		t.Fatalf("header read must not append a system record: %+v", got)
	}

	// seq 12 是 phase 行、下一行是请求头：这次读取同时服务该行本身与系统键。
	page = ConversationPageFor(entries, 12)
	systems := recordsOf(t, page, "system/message")
	if len(systems) != 1 || systems[0].Seq != 12 {
		t.Fatalf("system/message records = %+v", systems)
	}
	content := dataMap(t, systems[0])["message"].(map[string]any)["content"].([]map[string]any)
	if content[0]["text"] != "第二版系统提示词" {
		t.Fatalf("system text = %+v", content)
	}
	// 没有系统提示词的请求头不造空记录。
	entries = append(entries[:0:0], entries...)
	page = ConversationPageFor(entries, 0)
	if page.Records == nil {
		t.Fatal("records must be a non-nil slice (JSON [] not null)")
	}
}

// 用户消息与压缩摘要：摘要出一对记录（compaction/summary + 带 compactionId
// 来源的 user/message），上游据此把该行认成压缩节点。
func TestConversationPageUserAndCompaction(t *testing.T) {
	entries := append(pageFixture(),
		entry(13, "compaction_done", map[string]any{"trigger": "ratio", "summary": "之前读了 a.txt", "messages": 4}),
		entry(14, "user_message", map[string]any{"content": "继续"}),
	)
	page := ConversationPageFor(entries, 14)
	users := recordsOf(t, page, "user/message")
	// 夹具里没有第二个请求头，回溯窗口覆盖整段日志；只认 seq 14 那一条正文记录。
	var last *ConversationRecord
	for i := range users {
		if users[i].Seq == 14 {
			last = &users[i]
		}
	}
	if last == nil {
		t.Fatalf("no user/message record for seq 14 in %+v", users)
	}
	// 压缩行在窗口内时照常出记录。
	page = ConversationPageFor(entries, 13)
	summaries := recordsOf(t, page, "compaction/summary")
	var compactionNodes []ConversationRecord
	for _, r := range recordsOf(t, page, "user/message") {
		if r.Seq == 13 {
			compactionNodes = append(compactionNodes, r)
		}
	}
	if len(summaries) != 1 || summaries[0].Seq != 13 {
		t.Fatalf("compaction/summary records = %+v", summaries)
	}
	id := dataMap(t, summaries[0])["compactionId"].(string)
	if !strings.HasPrefix(id, "compaction-13") {
		t.Fatalf("compactionId = %q", id)
	}
	if len(compactionNodes) != 1 {
		t.Fatalf("compaction user/message records = %+v", compactionNodes)
	}
	source := dataMap(t, compactionNodes[0])["source"].(map[string]any)
	if source["kind"] != "plugin" || source["compactionId"] != id {
		t.Fatalf("compaction source = %+v", source)
	}
}
