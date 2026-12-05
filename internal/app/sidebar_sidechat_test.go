package app

import (
	"context"
	"path/filepath"
	"strings"
	"testing"

	gaeaProvider "github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

func TestSidechatEventsCutInheritedSeedAndTranslateTools(t *testing.T) {
	messages := []SubagentTranscriptMessage{
		{Role: string(gaeaProvider.RoleSystem), Content: "parent system"},
		{Role: string(gaeaProvider.RoleUser), Content: "parent question"},
		{Role: string(gaeaProvider.RoleAssistant), Content: "parent answer"},
		{Role: string(gaeaProvider.RoleUser), Content: sidechatBoundaryPrompt + "\n\nside question"},
		{Role: string(gaeaProvider.RoleAssistant), Content: "checking", ToolCalls: []gaeaProvider.ToolCall{{
			ID: "call-1", Name: "read_file", Arguments: `{"path":"a.md"}`,
		}}},
		{Role: string(gaeaProvider.RoleTool), Content: "file body", ToolCallID: "call-1", Name: "read_file"},
	}
	events, fork, progress := sidechatEventsOf(sidechatEventsInput{
		Messages: messages, SeedCount: 3, Base: 1_700_000_000_000, Now: 1_700_000_000_000,
	})
	var types []string
	for _, event := range events {
		types = append(types, event.Type)
	}
	want := []string{
		"session/end-seed", "turn/start", "user/message", "user/message",
		"assistant/message", "tool/call", "tool/result", "turn/end",
	}
	if strings.Join(types, "|") != strings.Join(want, "|") {
		t.Fatalf("event types = %v", types)
	}
	// 建线程时「边界 + 提问」合成的一条消息拆成两行：边界是注入，提问是读者的话。
	if kind := events[2].Data["source"].(map[string]any)["kind"]; kind != sidechatInjectionSource {
		t.Fatalf("boundary source = %v", kind)
	}
	if kind := events[3].Data["source"].(map[string]any)["kind"]; kind != "user" {
		t.Fatalf("question source = %v", kind)
	}
	if text := firstText(events[3]); text != "side question" {
		t.Fatalf("question text = %q", text)
	}
	// 工具词表：read_file → read，path → file_path。
	call := events[5].Data
	if call["name"] != "read" || call["arguments"] != `{"file_path":"a.md"}` {
		t.Fatalf("tool/call = %v", call)
	}
	if result := events[6].Data["message"].(map[string]any); result["isError"] == true || firstTextOf(result) != "file body" {
		t.Fatalf("tool/result = %v", result)
	}
	if progress != (sidechatProgress{Turn: 1, Step: 2}) {
		t.Fatalf("progress = %+v", progress)
	}
	if fork == nil || fork.User == nil || fork.User.Text != "parent question" ||
		fork.Assistant == nil || fork.Assistant.Text != "parent answer" {
		t.Fatalf("fork = %+v", fork)
	}
}

func firstText(event sidebarhost.SidechatEvent) string {
	blocks, _ := event.Data["content"].([]any)
	if len(blocks) == 0 {
		return ""
	}
	block, _ := blocks[0].(map[string]any)
	text, _ := block["text"].(string)
	return text
}

func firstTextOf(message map[string]any) string {
	blocks, _ := message["content"].([]any)
	if len(blocks) == 0 {
		return ""
	}
	block, _ := blocks[0].(map[string]any)
	text, _ := block["text"].(string)
	return text
}

func TestSidechatTitleAndDequeue(t *testing.T) {
	if got := sidechatTitle("  "); got != sidechatNewTitle {
		t.Fatalf("empty title = %q", got)
	}
	if got := sidechatTitle("第一行\n第二行"); got != "Side: 第一行 第二行" {
		t.Fatalf("normalized title = %q", got)
	}
	thread := &sidebarSidechatThread{Pending: []sidebarSidechatPending{
		{ID: "m1", Text: "one"}, {ID: "m2", Text: "two"},
	}}
	service := &sidebarSidechatService{threads: map[string]*sidebarSidechatThread{"sa_side": thread}}
	removed, err := service.Dequeue(context.Background(), "parent", "sa_side", "m1")
	if err != nil || removed != 1 || len(thread.Pending) != 1 || thread.Pending[0].ID != "m2" {
		t.Fatalf("dequeue = %d, %v, pending=%v", removed, err, thread.Pending)
	}
}

func TestSidechatSidecarRoundTrip(t *testing.T) {
	dir := t.TempDir()
	sessionPath := filepath.Join(dir, "sessions", "parent.jsonl")
	service := &sidebarSidechatService{}
	thread := &sidebarSidechatThread{
		ParentSessionID: "gaea:parent",
		SessionPath:     sessionPath,
		Board:           "gaea",
		Title:           "Side: 标题",
		Selection: sidebarhost.SidechatSelection{
			Provider: "deepseek", Model: "chat",
		},
		SeedCount: 7,
		Started:   true,
	}
	const ref = "sa_20990101_000000_0000000001_deadbeef"
	if err := service.writeSidecar(ref, thread); err != nil {
		t.Fatalf("writeSidecar: %v", err)
	}
	got, err := service.readSidecar(sessionPath, ref)
	if err != nil {
		t.Fatalf("readSidecar: %v", err)
	}
	if got.ParentSessionID != thread.ParentSessionID || got.Selection.Provider != "deepseek" ||
		got.SeedCount != 7 || !got.Started {
		t.Fatalf("sidecar = %+v", got)
	}
}
