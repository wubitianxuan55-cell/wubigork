package app

import (
	"context"
	"path/filepath"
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
		{Role: string(gaeaProvider.RoleTool), Content: "file body", ToolCallID: "call-1"},
	}
	events, fork := sidechatEventsOf(messages, 3, 1_700_000_000_000)
	var types []string
	for _, event := range events {
		types = append(types, event.Type)
	}
	if got, want := len(types), 5; got != want {
		t.Fatalf("event types = %v", types)
	}
	if types[0] != "session/end-seed" || types[1] != "user/message" ||
		types[2] != "assistant/message" || types[3] != "tool/call" || types[4] != "tool/result" {
		t.Fatalf("event types = %v", types)
	}
	if fork == nil || fork.User == nil || fork.User.Text != "parent question" ||
		fork.Assistant == nil || fork.Assistant.Text != "parent answer" {
		t.Fatalf("fork = %+v", fork)
	}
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
