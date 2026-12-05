package sidebarhost

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"path/filepath"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

type sidechatStub struct {
	notifier func(string, bool)
	parent   string
	child    string
	prompt   string
	removed  int
}

func (s *sidechatStub) SetNotifier(fn func(string, bool)) { s.notifier = fn }
func (s *sidechatStub) Start(_ context.Context, parent, question string) (string, error) {
	s.parent = parent
	s.child = "sa_20990101_000000_0000000001_deadbeef"
	if s.notifier != nil {
		s.notifier(s.child, false)
	}
	return s.child, nil
}
func (s *sidechatStub) Prompt(_ context.Context, parent, child, text string) (string, error) {
	s.parent, s.child, s.prompt = parent, child, text
	return "scm_test", nil
}
func (s *sidechatStub) Cancel(context.Context, string, string) error  { return nil }
func (s *sidechatStub) Dispose(context.Context, string, string) error { return nil }
func (s *sidechatStub) Info(context.Context, string, string) (SidechatThreadInfo, error) {
	return SidechatThreadInfo{Live: true, Status: "running", Provider: "deepseek", Model: "chat"}, nil
}
func (s *sidechatStub) Events(context.Context, string, string, int64) (SidechatEvents, error) {
	return SidechatEvents{
		Events: []SidechatEvent{{Type: "user/message", Seq: 1, Time: 1, Data: map[string]any{"id": "u1"}}},
		Live:   []SidechatEvent{},
		Pending: []SidechatPendingInput{{
			ID: "m1", Target: "next-turn", Text: "queued", Removable: true,
		}},
	}, nil
}
func (s *sidechatStub) Dequeue(context.Context, string, string, string) (int, error) {
	return s.removed, nil
}
func (s *sidechatStub) Models(context.Context, string) SidechatModelCatalog {
	return SidechatModelCatalog{
		Available: true,
		Groups: []SidechatModelGroup{{
			ID: "deepseek", Models: []SidechatModelInfo{{ID: "chat", Name: "Chat"}},
		}},
		Failures: []map[string]any{},
	}
}
func (s *sidechatStub) Model(_ context.Context, _, _, provider, model, effort string) (SidechatSelection, error) {
	return SidechatSelection{Provider: provider, Model: model, ReasoningEffort: effort}, nil
}

func newSidechatHost(t *testing.T, sidechat SidechatService) *Host {
	t.Helper()
	h, err := New(Options{
		Git:            stubGit,
		Sidechat:       sidechat,
		SettingsPath:   filepath.Join(t.TempDir(), "settings.json"),
		AllowedOrigins: []string{"http://wails.localhost"},
		Logger:         slog.New(slog.NewTextHandler(io.Discard, nil)),
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return h
}

func TestSidechatMethodsRouteAndShape(t *testing.T) {
	stub := &sidechatStub{removed: 1}
	h := newSidechatHost(t, stub)
	started := value(t, call(t, h, "sidechat.start", map[string]any{
		"sessionId": "gaea:parent", "question": "第一个问题",
	}))
	child, _ := started["childId"].(string)
	if child != stub.child {
		t.Fatalf("childId = %q", child)
	}

	prompt := value(t, call(t, h, "sidechat.prompt", map[string]any{
		"childId": child, "text": "继续",
	}))
	if prompt["accepted"] != true || prompt["messageId"] != "scm_test" || stub.parent != "gaea:parent" || stub.prompt != "继续" {
		t.Fatalf("prompt = %v, stub=%+v", prompt, stub)
	}
	if r := call(t, h, "sidechat.prompt", map[string]any{
		"childId": child, "text": "看图", "images": []any{map[string]any{"id": "x"}},
	}); r.status != http.StatusBadRequest {
		t.Fatalf("image prompt status = %d", r.status)
	}

	info := value(t, call(t, h, "sidechat.info", map[string]any{"childId": child}))
	if info["live"] != true || info["status"] != "running" || info["preset"] != "sidechat" {
		t.Errorf("info = %v", info)
	}
	events := value(t, call(t, h, "sidechat.events", map[string]any{"childId": child, "afterSeq": 0}))
	if len(events["events"].([]any)) != 1 || len(events["pending"].([]any)) != 1 {
		t.Errorf("events = %v", events)
	}
	models := value(t, call(t, h, "sidechat.models", map[string]any{}))
	if models["available"] != true || len(models["groups"].([]any)) != 1 {
		t.Errorf("models = %v", models)
	}
	model := value(t, call(t, h, "sidechat.model", map[string]any{
		"childId": child, "provider": "deepseek", "model": "chat", "reasoningEffort": "high",
	}))
	selection, _ := model["selection"].(map[string]any)
	if model["accepted"] != true || selection["reasoningEffort"] != "high" {
		t.Errorf("model = %v", model)
	}
	dequeue := value(t, call(t, h, "sidechat.dequeue", map[string]any{"childId": child}))
	if dequeue["removed"] != float64(1) {
		t.Errorf("dequeue = %v", dequeue)
	}
	value(t, call(t, h, "sidechat.cancel", map[string]any{"childId": child}))
	value(t, call(t, h, "sidechat.dispose", map[string]any{"childId": child}))

	if got := h.Contract()["sidechat.start"].Status; got != "implemented" {
		t.Fatalf("sidechat.start status = %q", got)
	}
	if got := h.Contract()["teams.taskCreate"].Status; got != "degraded" {
		t.Fatalf("teams.taskCreate status = %q", got)
	}
}

func TestSidechatWebSocketInvalidation(t *testing.T) {
	h := newSidechatHost(t, &sidechatStub{})
	if err := h.Listen(); err != nil {
		t.Fatalf("Listen: %v", err)
	}
	defer func() { _ = h.Close() }()
	header := http.Header{"Origin": []string{"http://wails.localhost"}}
	conn, _, err := websocket.DefaultDialer.Dial(h.WSBaseUrl()+"/sidebar/ws/sidechat", header)
	if err != nil {
		t.Fatalf("dial sidechat WS: %v", err)
	}
	defer func() { _ = conn.Close() }()
	if err := conn.WriteJSON(map[string]any{
		"op": "watch", "threadIds": []string{"sa_side"},
	}); err != nil {
		t.Fatal(err)
	}
	// Give the server loop a beat to apply the watch frame before notifying.
	time.Sleep(20 * time.Millisecond)
	h.sidechatChanged("sa_side", true)
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	var frame map[string]any
	if err := conn.ReadJSON(&frame); err != nil {
		t.Fatalf("read invalidation: %v", err)
	}
	if frame["threadId"] != "sa_side" {
		t.Fatalf("frame = %v", frame)
	}
}
