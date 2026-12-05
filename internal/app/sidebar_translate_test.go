package app

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	gaeaProvider "github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

func sidechatEventTypes(events []sidebarhost.SidechatEvent) string {
	types := make([]string, 0, len(events))
	for _, event := range events {
		types = append(types, event.Type)
	}
	return strings.Join(types, "|")
}

// 认领账决定轮序：读者消息按账对号（带 messageId），运行时注入的提醒画成注入行，
// 失败的一轮出 turn/end(error)，没落地的认领被跨过去。
func TestSidechatEventsFollowClaimedTurnsAndMarkNudges(t *testing.T) {
	messages := []SubagentTranscriptMessage{
		{Role: string(gaeaProvider.RoleUser), Content: sidechatBoundaryPrompt + "\n\nfirst question"},
		{Role: string(gaeaProvider.RoleAssistant), Content: "first answer"},
		{Role: string(gaeaProvider.RoleUser), Content: "Do not call any more tools"},
		{Role: string(gaeaProvider.RoleAssistant), Content: "nudged answer"},
		{Role: string(gaeaProvider.RoleUser), Content: "second question"},
		{Role: string(gaeaProvider.RoleAssistant), ToolCalls: []gaeaProvider.ToolCall{{
			ID: "c2", Name: "edit_file", Arguments: `{"path":"b.md","old_string":"a","new_string":"b"}`,
		}}},
		{Role: string(gaeaProvider.RoleTool), Content: `{"ok":false,"success":false,"code":"conflict","error":"REVISION_CONFLICT"}`,
			ToolCallID: "c2", Name: "edit_file"},
	}
	claims := []sidechatClaim{
		{ID: "m1", Text: "first question", StartedAt: 1_000, EndedAt: 5_000},
		{ID: "m-stale", Text: "never landed"},
		{ID: "m2", Text: "second question", StartedAt: 9_000, Error: "route unavailable"},
	}
	events, _, progress := sidechatEventsOf(sidechatEventsInput{
		Messages: messages, Claimed: claims, Base: 0, Now: 20_000,
	})
	want := strings.Join([]string{
		"session/end-seed", "turn/start", "user/message", "user/message", "assistant/message",
		"user/message", "assistant/message", "turn/end", "turn/start", "user/message",
		"tool/call", "tool/result", "turn/end",
	}, "|")
	if got := sidechatEventTypes(events); got != want {
		t.Fatalf("event types = %s", got)
	}
	for index, event := range events {
		if event.Seq != int64(index) {
			t.Fatalf("event %d has seq %d", index, event.Seq)
		}
	}
	if events[3].Data["id"] != "m1" || events[9].Data["id"] != "m2" {
		t.Fatalf("claimed ids = %v / %v", events[3].Data["id"], events[9].Data["id"])
	}
	if kind := events[5].Data["source"].(map[string]any)["kind"]; kind != sidechatNudgeSource {
		t.Fatalf("nudge source = %v", kind)
	}
	if kind := events[6].Data["turn"]; kind != int64(1) {
		t.Fatalf("nudged answer turn = %v", kind)
	}
	if reason := events[7].Data["reason"].(map[string]any)["kind"]; reason != "stop" {
		t.Fatalf("turn 1 reason = %v", reason)
	}
	if turn := events[10].Data["turn"]; turn != int64(2) {
		t.Fatalf("tool/call turn = %v", turn)
	}
	if reason := events[12].Data["reason"].(map[string]any); reason["kind"] != "error" ||
		reason["error"].(map[string]any)["message"] != "route unavailable" {
		t.Fatalf("turn 2 reason = %v", reason)
	}
	if progress != (sidechatProgress{Turn: 2, Step: 2}) {
		t.Fatalf("progress = %+v", progress)
	}

	// 在跑的一轮不收口：认领只有起始时刻、没有结局，线程是否在跑都不出 turn/end。
	open := []sidechatClaim{{ID: "m1", Text: "go", StartedAt: 1_000}}
	for _, running := range []bool{true, false} {
		events, _, progress := sidechatEventsOf(sidechatEventsInput{
			Messages: []SubagentTranscriptMessage{
				{Role: string(gaeaProvider.RoleUser), Content: "go"},
				{Role: string(gaeaProvider.RoleAssistant), Content: "working"},
			},
			Claimed: open, Running: running, Now: 3_000,
		})
		if got := sidechatEventTypes(events); got != "session/end-seed|turn/start|user/message|assistant/message" {
			t.Fatalf("running=%v event types = %s", running, got)
		}
		if progress != (sidechatProgress{Turn: 1, Step: 2}) {
			t.Fatalf("running=%v progress = %+v", running, progress)
		}
	}
}

// 助手消息的思考与正文各成一块；工具按官方词表出卡片；失败带 isError；bash 非零
// 退出按官方口径接退出码而不是标红。
func TestSidechatEventsTranslateToolCardsAndFailures(t *testing.T) {
	messages := []SubagentTranscriptMessage{
		{Role: string(gaeaProvider.RoleUser), Content: "go"},
		{Role: string(gaeaProvider.RoleAssistant), Reasoning: "thinking", Content: "running", ToolCalls: []gaeaProvider.ToolCall{
			{ID: "b1", Name: "bash", Arguments: `{"command":"echo hi"}`},
			{ID: "x1", Name: "bash", Arguments: `{"command":"false"}`},
			{ID: "e1", Name: "edit_file", Arguments: `{"path":"b.md","old_string":"a","new_string":"b"}`},
			{ID: "r1", Name: "read_file", Arguments: `{"path":"c.md"}`},
			{ID: "w1", Name: "docx_apply", Arguments: `{"path":"d.docx"}`},
		}},
		{Role: string(gaeaProvider.RoleTool), ToolCallID: "b1", Name: "bash",
			Content: `{"ok":true,"success":true,"code":"ok","data":{"tool":"bash","result":"hi\n"}}`},
		{Role: string(gaeaProvider.RoleTool), ToolCallID: "x1", Name: "bash",
			Content: `{"ok":false,"success":false,"code":"exec_error","subcode":"EXIT_NONZERO","error":"command exited: exit status 2","data":{"tool":"bash","detail":"boom\n","exit_code":2}}`},
		{Role: string(gaeaProvider.RoleTool), ToolCallID: "e1", Name: "edit_file",
			Content: `{"ok":false,"success":false,"code":"conflict","error":"REVISION_CONFLICT","data":{"tool":"edit_file","detail":"file changed"}}`},
		{Role: string(gaeaProvider.RoleTool), ToolCallID: "r1", Name: "read_file",
			Content: `{"ok":true,"success":true,"code":"ok","data":{"tool":"read_file","result":"   1→hello\n   2→world\n\n[revision sha256:abc]\n"}}`},
		{Role: string(gaeaProvider.RoleTool), ToolCallID: "w1", Name: "docx_apply", Content: "blocked: path access denied"},
	}
	events, _, _ := sidechatEventsOf(sidechatEventsInput{Messages: messages, Now: 1_000})
	byType := map[string][]sidebarhost.SidechatEvent{}
	for _, event := range events {
		byType[event.Type] = append(byType[event.Type], event)
	}
	blocks := byType["assistant/message"][0].Data["message"].(map[string]any)["content"].([]any)
	if len(blocks) != 2 {
		t.Fatalf("assistant blocks = %v", blocks)
	}
	if blocks[0].(map[string]any)["type"] != "reasoning" || blocks[1].(map[string]any)["type"] != "text" {
		t.Fatalf("assistant block order = %v", blocks)
	}

	results := map[string]map[string]any{}
	for _, event := range byType["tool/result"] {
		message := event.Data["message"].(map[string]any)
		results[message["toolCallId"].(string)] = event.Data
	}
	if result := results["b1"]["message"].(map[string]any); result["isError"] == true || firstTextOf(result) != "hi\n" {
		t.Fatalf("bash ok = %v", result)
	}
	if result := results["x1"]["message"].(map[string]any); result["isError"] == true || firstTextOf(result) != "boom\n[exit code: 2]" {
		t.Fatalf("bash exit = %v", result)
	}
	if result := results["e1"]["message"].(map[string]any); result["isError"] != true ||
		firstTextOf(result) != "REVISION_CONFLICT\n\nfile changed" {
		t.Fatalf("edit failure = %v", result)
	}
	read := results["r1"]["message"].(map[string]any)
	if read["isError"] == true {
		t.Fatalf("read marked as error: %v", read)
	}
	meta := results["r1"]["meta"].(map[string]any)
	if meta["path"] != "c.md" || meta["offset"] != int64(1) || meta["totalLines"] != int64(2) {
		t.Fatalf("read meta = %v", meta)
	}
	if result := results["w1"]["message"].(map[string]any); result["isError"] != true || firstTextOf(result) != "blocked: path access denied" {
		t.Fatalf("blocked = %v", result)
	}

	calls := map[string]map[string]any{}
	for _, event := range byType["tool/call"] {
		calls[event.Data["callId"].(string)] = event.Data
	}
	if calls["b1"]["name"] != "bash" || calls["e1"]["name"] != "edit" ||
		calls["e1"]["arguments"] != `{"file_path":"b.md","new_string":"b","old_string":"a"}` {
		t.Fatalf("tool calls = %v", calls)
	}
	// 没有官方对应物的工具名原样保留。
	if calls["w1"]["name"] != "docx_apply" {
		t.Fatalf("docx_apply renamed to %v", calls["w1"]["name"])
	}
}

func TestReconcileSidechatClaims(t *testing.T) {
	own := []SubagentTranscriptMessage{
		{Role: string(gaeaProvider.RoleUser), Content: sidechatLegacyBoundaryPrompt + "\n\nold question"},
		{Role: string(gaeaProvider.RoleAssistant), Content: "old answer"},
		{Role: string(gaeaProvider.RoleUser), Content: "new question"},
		{Role: string(gaeaProvider.RoleTool), ToolCallID: "c", Content: "x"},
	}
	// 认领账之前的旧线程：按现有消息补记，旧边界后的正文作为认领文本。
	backfilled := reconcileSidechatClaims(nil, own, false)
	if len(backfilled) != 2 || backfilled[0].Text != "old question" || backfilled[1].Text != "new question" {
		t.Fatalf("backfilled = %+v", backfilled)
	}
	// 有账的线程：只留对得上消息的条目。
	claims := []sidechatClaim{
		{ID: "a", Text: "old question"},
		{ID: "stale", Text: "never landed"},
		{ID: "b", Text: "new question"},
	}
	kept := reconcileSidechatClaims(claims, own, true)
	if len(kept) != 2 || kept[0].ID != "a" || kept[1].ID != "b" {
		t.Fatalf("kept = %+v", kept)
	}
}

func TestSidechatClaimMatchesBothBoundaries(t *testing.T) {
	if !sidechatClaimMatches(sidechatBoundaryPrompt+"\n\nq", "q") ||
		!sidechatClaimMatches(sidechatLegacyBoundaryPrompt+"\n\nq", "q") ||
		!sidechatClaimMatches("q", "q") || sidechatClaimMatches("q", "") || sidechatClaimMatches("q", "r") {
		t.Fatal("sidechatClaimMatches mismatch")
	}
	if injection, question := splitSidechatBoundary(sidechatLegacyBoundaryPrompt + "\n\nq"); injection != sidechatLegacyBoundaryPrompt || question != "q" {
		t.Fatalf("legacy split = %q / %q", injection, question)
	}
	if injection, question := splitSidechatBoundary("plain"); injection != "" || question != "plain" {
		t.Fatalf("plain split = %q / %q", injection, question)
	}
}

// changes.ops 的数据面：读会话事件日志里的主会话文件读写，译成官方词表；游标是
// 行尾字节偏移（日志自带的 seq 有重复，不能用）。
func TestSidebarEventSourceServesTranslatedFileOps(t *testing.T) {
	dir := t.TempDir()
	sessionPath := filepath.Join(dir, "parent.jsonl")
	logPath := session.LogPathFor(sessionPath)
	appendLog := func(lines ...string) {
		file, err := os.OpenFile(logPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
		if err != nil {
			t.Fatalf("open log: %v", err)
		}
		if _, err := file.WriteString(strings.Join(lines, "\n") + "\n"); err != nil {
			t.Fatalf("write log: %v", err)
		}
		_ = file.Close()
	}
	appendLog(
		`{"seq":1,"ts":1700000000,"kind":"turn_started","space":"work","payload":{"trigger":"user"}}`,
		`{"seq":2,"ts":1700000001,"kind":"tool_dispatch","space":"work","payload":{"id":"c-read","name":"read_file","args":"{\"path\":\"a.md\"}","readOnly":true,"turn":1}}`,
		`{"seq":3,"ts":1700000002,"kind":"tool_result","space":"work","payload":{"id":"c-read","name":"read_file","output":"{\"ok\":true,\"success\":true,\"code\":\"ok\",\"data\":{\"tool\":\"read_file\",\"result\":\"   1→hello\"}}"}}`,
		`{"seq":4,"ts":1700000003,"kind":"tool_dispatch","space":"work","payload":{"id":"task-1/c-sub","name":"write_file","args":"{\"path\":\"sub.md\",\"content\":\"x\"}","parentId":"task-1"}}`,
		`{"seq":5,"ts":1700000004,"kind":"tool_result","space":"work","payload":{"id":"task-1/c-sub","name":"write_file","output":"ok"}}`,
		`{"seq":6,"ts":1700000005,"kind":"tool_dispatch","space":"work","payload":{"id":"c-write","name":"write_file","partial":true}}`,
		`{"seq":6,"ts":1700000006,"kind":"tool_dispatch","space":"work","payload":{"id":"c-write","name":"write_file","args":"{\"path\":\"b.md\",\"content\":\"new body\"}","turn":1}}`,
		`{"seq":7,"ts":1700000007,"kind":"tool_dispatch","space":"work","payload":{"id":"c-bash","name":"bash","args":"{\"command\":\"ls\"}"}}`,
		`{"seq":8,"ts":1700000008,"kind":"tool_result","space":"work","payload":{"id":"c-bash","name":"bash","output":"a.md"}}`,
		`{"seq":9,"ts":1700000009,"kind":"tool_result","space":"work","payload":{"id":"c-write","name":"write_file","output":"{\"ok\":false,\"success\":false,\"code\":\"exec_error\",\"error\":\"denied\",\"data\":{\"tool\":\"write_file\",\"detail\":\"nope\"}}","err":"denied"}}`,
	)
	service := &sidebarSidechatService{sessions: map[string]sidebarSidechatSession{}}
	service.RememberSession("sid", "gaea", sessionPath, "")
	source := &sidebarEventSource{sessions: service}

	events, last, err := source.SessionEvents("sid", -1, 100)
	if err != nil || len(events) != 4 {
		t.Fatalf("events = %d, %v", len(events), err)
	}
	call := events[0].(map[string]any)
	callData, _ := call["data"].(map[string]any)
	if call["type"] != "tool/call" || callData["name"] != "read" || callData["arguments"] != `{"file_path":"a.md"}` ||
		callData["callId"] != "c-read" || call["time"] != int64(1700000001000) {
		t.Fatalf("call = %v", call)
	}
	result := events[3].(map[string]any)
	message := result["data"].(map[string]any)["message"].(map[string]any)
	if result["type"] != "tool/result" || message["isError"] != true || message["toolCallId"] != "c-write" {
		t.Fatalf("write result = %v", result)
	}
	// 游标是文件里第 10 行的行尾；行自带的 seq 重复（两个 6）不影响。
	info, err := os.Stat(logPath)
	if err != nil || last != info.Size() {
		t.Fatalf("cursor = %d, size = %v, %v", last, info, err)
	}
	if again, cursor, _ := source.SessionEvents("sid", last, 100); len(again) != 0 || cursor != last {
		t.Fatalf("delta after cursor = %d events, cursor %d", len(again), cursor)
	}

	appendRaw := func(raw string) {
		file, err := os.OpenFile(logPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
		if err != nil {
			t.Fatalf("open log: %v", err)
		}
		if _, err := file.WriteString(raw); err != nil {
			t.Fatalf("append log: %v", err)
		}
		_ = file.Close()
	}
	// 写了一半的尾行不入账。
	appendRaw(`{"seq":10,"ts":1700000010,"kind":"tool_dispatch","space":"work","payload":{"id":"c-edit","name":"edit_file"`)
	if events, _, _ := source.SessionEvents("sid", last, 100); len(events) != 0 {
		t.Fatalf("half line indexed: %d events", len(events))
	}
	// 补完之后只回增量这一条。
	appendLog(`,"args":"{\"path\":\"c.md\",\"old_string\":\"a\",\"new_string\":\"b\"}","turn":1}}`)
	events, last, _ = source.SessionEvents("sid", last, 100)
	if len(events) != 1 || events[0].(map[string]any)["data"].(map[string]any)["name"] != "edit" {
		t.Fatalf("edit delta = %v", events)
	}

	// 日志被回卷变短：旧游标越过文件尾，回当前完整窗口而不是一直空。
	appendLog(`{"seq":11,"ts":1700000011,"kind":"tool_result","space":"work","payload":{"id":"c-edit","name":"edit_file","output":"{\"ok\":true,\"success\":true,\"code\":\"ok\",\"data\":{\"tool\":\"edit_file\",\"result\":\"ok\"}}"}}`)
	stale := last + 4096
	if rewound, _, _ := source.SessionEvents("sid", stale, 100); len(rewound) != 6 {
		t.Fatalf("stale cursor window = %d events", len(rewound))
	}
}

func TestSidebarEventSourceWaitWakesOnNewEvent(t *testing.T) {
	dir := t.TempDir()
	sessionPath := filepath.Join(dir, "wait.jsonl")
	service := &sidebarSidechatService{sessions: map[string]sidebarSidechatSession{}}
	service.RememberSession("wait", "gaea", sessionPath, "")
	source := &sidebarEventSource{sessions: service}

	// 没有日志：等不到，随 ctx 结束返回。
	ctx, cancel := context.WithCancel(context.Background())
	go func() {
		time.Sleep(50 * time.Millisecond)
		cancel()
	}()
	started := time.Now()
	if source.Wait(ctx, "wait", -1) {
		t.Fatal("Wait returned true without a log")
	}
	if time.Since(started) > 2*time.Second {
		t.Fatal("Wait ignored ctx cancellation")
	}

	// 有新事件：一个轮询周期内醒来。
	logPath := session.LogPathFor(sessionPath)
	if err := os.WriteFile(logPath, []byte("{\"seq\":1,\"ts\":1,\"kind\":\"turn_started\",\"payload\":{}}\n"), 0o644); err != nil {
		t.Fatalf("seed log: %v", err)
	}
	done := make(chan bool, 1)
	go func() { done <- source.Wait(context.Background(), "wait", -1) }()
	time.Sleep(sidebarEventsPollInterval * 2)
	line := `{"seq":2,"ts":2,"kind":"tool_dispatch","space":"work","payload":{"id":"c","name":"write_file","args":"{\"path\":\"a.md\",\"content\":\"x\"}"}}` + "\n"
	file, err := os.OpenFile(logPath, os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		t.Fatalf("open log: %v", err)
	}
	if _, err := file.WriteString(line); err != nil {
		t.Fatalf("append event: %v", err)
	}
	_ = file.Close()
	select {
	case woke := <-done:
		if !woke {
			t.Fatal("Wait returned false after a new file op")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Wait did not wake on a new file op")
	}
}
