package agent

import (
	"context"
	"encoding/json"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// stubMemQueue is a minimal mnemo.Queue for testing.
type stubMemQueue struct{}

func (stubMemQueue) QueueMemory(_ string) {}

// TestRecallReminderInjectsWhenMemoryExists verifies the nudge is added.
func TestRecallReminderInjectsWhenMemoryExists(t *testing.T) {
	s := NewSession("")
	// Add a memory-update message so the reminder detects memory content
	s.Add(provider.Message{
		Role:    provider.RoleUser,
		Content: "<memory-update>\n- Saved project memory\n</memory-update>",
	})
	a := &AgentRunner{session: s, memQueue: stubMemQueue{}}
	before := len(s.Messages)
	a.maybeRecallReminder()
	if len(s.Messages) != before+1 {
		t.Fatalf("expected +1 message, got +%d", len(s.Messages)-before)
	}
	last := s.Messages[len(s.Messages)-1]
	if last.Role != provider.RoleUser {
		t.Fatalf("expected user role, got %s", last.Role)
	}
	if last.Content != recallReminderNudge {
		t.Fatalf("nudge text mismatch: got %q", last.Content)
	}
}

// TestRecallReminderSkipsWhenNoMemory verifies no nudge without memory.
func TestRecallReminderSkipsWhenNoMemory(t *testing.T) {
	s := NewSession("")
	a := &AgentRunner{session: s} // memQueue is nil
	before := len(s.Messages)
	a.maybeRecallReminder()
	if len(s.Messages) != before {
		t.Fatal("expected no message when memQueue is nil")
	}
}

// TestRecallReminderNudgeConstant verifies the nudge text is safe.
func TestRecallReminderNudgeConstant(t *testing.T) {
	if recallReminderNudge == "" {
		t.Fatal("recallReminderNudge is empty")
	}
	verbs := []string{"%s", "%d", "%v", "%q", "%f", "%t", "%x", "%T"}
	for _, verb := range verbs {
		if strings.Contains(recallReminderNudge, verb) {
			t.Fatalf("recallReminderNudge contains format verb %q", verb)
		}
	}
}

// TestRecallReminderOneShot verifies the reminder fires only once per session.
func TestRecallReminderOneShot(t *testing.T) {
	s := NewSession("")
	s.Add(provider.Message{
		Role:    provider.RoleUser,
		Content: "<memory-update>\n- Saved project memory\n</memory-update>",
	})
	a := &AgentRunner{session: s, memQueue: stubMemQueue{}}
	a.maybeRecallReminder()
	if len(s.Messages) != 2 { // memory-update + nudge
		t.Fatalf("first call: expected 2 messages, got %d", len(s.Messages))
	}
	a.maybeRecallReminder() // second call should be no-op
	if len(s.Messages) != 2 {
		t.Fatalf("second call: expected still 2 messages (one-shot), got %d", len(s.Messages))
	}
}

// compile-time check: stubMemQueue satisfies mnemo.Queue
var _ mnemo.Queue = stubMemQueue{}

// TestExecuteOneStampsMemoryQueue 钉住尾部提示的盖章点：执行器持有队列时，主代理
// 的每次工具调用 ctx 上都取得到它（remember 写入后经它排队）；没有队列时 ctx 原样。
func TestExecuteOneStampsMemoryQueue(t *testing.T) {
	probe := &queueProbeTool{}
	reg := tool.NewRegistry()
	reg.Add(probe)
	a := New(nil, reg, NewSession(""), Options{}, event.Discard)
	a.SetMemoryQueue(stubMemQueue{})
	if outcome := a.executeOne(withCallContext(context.Background(), "c1", &testSink{}, nil),
		provider.ToolCall{ID: "c1", Name: "queue_probe", Arguments: `{}`}); outcome.errMsg != "" {
		t.Fatalf("probe 执行失败: %s", outcome.errMsg)
	}
	if !probe.saw.Load() {
		t.Fatal("执行器持有队列时，工具调用 ctx 上应取得到 mnemo.Queue")
	}
	a.SetMemoryQueue(nil)
	if outcome := a.executeOne(withCallContext(context.Background(), "c2", &testSink{}, nil),
		provider.ToolCall{ID: "c2", Name: "queue_probe", Arguments: `{}`}); outcome.errMsg != "" {
		t.Fatalf("probe 执行失败: %s", outcome.errMsg)
	}
	if probe.saw.Load() {
		t.Fatal("没有队列时 ctx 上不应凭空出现 mnemo.Queue")
	}
}

// queueProbeTool 记录 Execute 时 ctx 上有没有 mnemo.Queue。
type queueProbeTool struct {
	saw atomic.Bool
}

func (*queueProbeTool) Name() string            { return "queue_probe" }
func (*queueProbeTool) Description() string     { return "" }
func (*queueProbeTool) Schema() json.RawMessage { return json.RawMessage(`{"type":"object"}`) }
func (*queueProbeTool) ReadOnly() bool          { return true }
func (p *queueProbeTool) Execute(ctx context.Context, _ json.RawMessage) (string, error) {
	_, ok := mnemo.QueueFromContext(ctx)
	p.saw.Store(ok)
	return "", nil
}
