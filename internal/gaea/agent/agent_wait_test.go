package agent

// agent_wait_test.go — 模型沉默看门狗（2026-12-01）：首包未到 / 中途沉默两种文案，
// 出字期间不报，stop 之后不再发。

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/event"
)

type mutexSink struct {
	mu     sync.Mutex
	events []event.Event
}

func (m *mutexSink) Emit(e event.Event) {
	m.mu.Lock()
	m.events = append(m.events, e)
	m.mu.Unlock()
}

func (m *mutexSink) phases() []string {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []string{}
	for _, e := range m.events {
		if e.Kind == event.Phase {
			out = append(out, e.Text)
		}
	}
	return out
}

func (m *mutexSink) waitFor(t *testing.T, want string) []string {
	t.Helper()
	dead := time.Now().Add(3 * time.Second)
	for time.Now().Before(dead) {
		if ps := m.phases(); len(ps) > 0 && strings.Contains(ps[len(ps)-1], want) {
			return ps
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("等不到含 %q 的 Phase，实得 %v", want, m.phases())
	return nil
}

func TestEmitWaitPhases(t *testing.T) {
	old := waitPhaseInterval
	waitPhaseInterval = 20 * time.Millisecond
	t.Cleanup(func() { waitPhaseInterval = old })

	sink := &mutexSink{}
	a := &AgentRunner{sink: sink}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	stop := a.emitWaitPhases(ctx)

	// 首包未到：报「还没开始回」，前缀仍是「思考中」（前端按前缀认状态）。
	ps := sink.waitFor(t, "还没开始回")
	if !strings.HasPrefix(ps[len(ps)-1], waitPhasePrefix+" · 已等 ") {
		t.Fatalf("首包未到的文案应带前缀与已等时长：%v", ps)
	}
	// 正在出字：不该再报。
	a.lastChunkNano.Store(time.Now().UnixNano())
	before := len(sink.phases())
	time.Sleep(3 * waitPhaseInterval)
	if grew := len(sink.phases()) - before; grew > 1 {
		t.Fatalf("还在出字时不该持续报沉默（多了 %d 条）：%v", grew, sink.phases()[before:])
	}
	// 中途沉默：改报「没有新输出」。
	a.lastChunkNano.Store(time.Now().Add(-4 * waitPhaseInterval).UnixNano())
	ps = sink.waitFor(t, "没有新输出")
	if !strings.Contains(ps[len(ps)-1], "不边写边传") {
		t.Fatalf("中途沉默的文案应说明模型在写长内容：%v", ps)
	}
	// stop 之后不再发。
	stop()
	n := len(sink.phases())
	time.Sleep(4 * waitPhaseInterval)
	if len(sink.phases()) != n {
		t.Fatalf("stop 之后不该再发 Phase：%v", sink.phases()[n:])
	}
}

func TestFmtWaitDur(t *testing.T) {
	for d, want := range map[time.Duration]string{40 * time.Second: "40 秒", 125 * time.Second: "2 分 05 秒", time.Minute: "1 分 00 秒"} {
		if got := fmtWaitDur(d); got != want {
			t.Errorf("fmtWaitDur(%s) = %q, want %q", d, got, want)
		}
	}
}
