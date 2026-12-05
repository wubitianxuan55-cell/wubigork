package agent

import (
	"context"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/spaces"
	"github.com/gaea/gaea/internal/gaea/tool"
)

func TestSidechatRunnerPersistsSeedAndSequentialTurns(t *testing.T) {
	store := NewSubagentStore(t.TempDir())
	prov := &mockProvider{name: "side", chunks: []provider.Chunk{
		{Type: provider.ChunkText, Text: "侧聊回答"},
		{Type: provider.ChunkDone},
	}}
	task := NewTaskTool(prov, nil, tool.NewRegistry(), 20, 0, 0, "", "sys", &stubGate{}).WithTranscripts(store)
	ctx := WithSpace(context.Background(), spaces.SpaceWork)
	seed := []provider.Message{
		{Role: provider.RoleSystem, Content: "parent system"},
		{Role: provider.RoleUser, Content: "parent question"},
		{Role: provider.RoleAssistant, Content: "parent answer"},
	}

	ref, err := task.StartSidechat(ctx, "Side: 新线程", seed)
	if err != nil {
		t.Fatalf("StartSidechat: %v", err)
	}
	if !ValidRunRef(ref) {
		t.Fatalf("invalid sidechat ref %q", ref)
	}
	meta, err := store.loadMeta(ref)
	if err != nil || meta.Status != SubagentQueued || !strings.HasPrefix(meta.Title, "Side: ") {
		t.Fatalf("queued meta = %+v, %v", meta, err)
	}

	// 模拟进程重启：新的 TaskTool 只能在磁盘上看到 queued 侧车，仍必须能
	// 重开这个空线程并完成首轮。
	task = NewTaskTool(prov, nil, tool.NewRegistry(), 20, 0, 0, "", "sys", &stubGate{}).WithTranscripts(store)
	var emitted strings.Builder
	var reasoning strings.Builder
	if err := task.PromptSidechat(ctx, ref, "Side: 第一问", "第一问", "", "", seed, func(delta SidechatDelta) {
		if delta.Reasoning {
			reasoning.WriteString(delta.Text)
			return
		}
		emitted.WriteString(delta.Text)
	}); err != nil {
		t.Fatalf("PromptSidechat first: %v", err)
	}
	if emitted.String() != "侧聊回答" || reasoning.String() != "" {
		t.Fatalf("emitted = %q, reasoning = %q", emitted.String(), reasoning.String())
	}
	meta, err = store.loadMeta(ref)
	if err != nil || meta.Status != SubagentCompleted || meta.Title != "Side: 第一问" {
		t.Fatalf("completed meta = %+v, %v", meta, err)
	}

	if err := task.PromptSidechat(ctx, ref, "Side: 第二问", "第二问", "", "", nil, nil); err != nil {
		t.Fatalf("PromptSidechat second: %v", err)
	}
	sess, err := session.Load(store.transcriptPathUnlocked(ref))
	if err != nil {
		t.Fatalf("load transcript: %v", err)
	}
	var users []string
	for _, message := range sess.Messages {
		if message.Role == provider.RoleUser {
			users = append(users, message.Content)
		}
	}
	if got, want := strings.Join(users, "|"), "parent question|第一问|第二问"; got != want {
		t.Fatalf("user transcript = %q, want %q", got, want)
	}
	if err := task.DisposeSidechat(ref); err != nil {
		t.Fatalf("DisposeSidechat: %v", err)
	}
}

func TestSidechatRunnerRejectsPartialRoute(t *testing.T) {
	store := NewSubagentStore(t.TempDir())
	task := NewTaskTool(&mockProvider{name: "side"}, nil, tool.NewRegistry(), 20, 0, 0, "", "sys", &stubGate{}).
		WithTranscripts(store)
	ref, err := task.StartSidechat(context.Background(), "Side: route", nil)
	if err != nil {
		t.Fatalf("StartSidechat: %v", err)
	}
	if err := task.PromptSidechat(context.Background(), ref, "Side: route", "hello", "engine-only", "", nil, nil); err == nil {
		t.Fatal("partial route should fail")
	}
	_ = task.DisposeSidechat(ref)
}
