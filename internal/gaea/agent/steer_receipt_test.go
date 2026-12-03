package agent

import (
	"context"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/tool"
	_ "github.com/gaea/gaea/internal/gaea/tool/builtin"
)

// newSteerRunner 建一个不真正跑模型的最小 runner（直接操纵 steer 队列）。
func newSteerRunner(t *testing.T) *AgentRunner {
	t.Helper()
	reg := tool.NewRegistry()
	reg.Add(fakeTool{name: "bash", readOnly: false})
	return New(&scriptedProvider{name: "p"}, reg, NewSession(""), Options{}, event.Discard)
}

// TestSteerAcceptGate 钉 B3 收尾闸：intake 开=入队成功；drain（关门+清队）
// 之后 SteerAccept 如实拒绝——controller 凭 false 降级普通 Send，不再有
// 「入队即被退出路径清掉」的丢失窗。
func TestSteerAcceptGate(t *testing.T) {
	a := newSteerRunner(t)
	if !a.SteerAccept("先跑测试再改") {
		t.Fatal("open intake must accept steer")
	}
	a.steerMu.Lock()
	if len(a.steerQueue) != 1 {
		t.Fatalf("queue = %d, want 1", len(a.steerQueue))
	}
	a.steerMu.Unlock()

	a.drainSteerOnExit() // 退出路径：关门 + 收据
	if a.SteerAccept("太晚了") {
		t.Fatal("closed intake must reject steer (controller will fall back to Send)")
	}
	a.steerMu.Lock()
	if len(a.steerQueue) != 0 {
		t.Fatalf("closed intake must not queue: %d", len(a.steerQueue))
	}
	a.steerMu.Unlock()
}

// TestDrainSteerOnExitRecordsUnapplied 钉收据语义：未消费 steer 落会话记录
// （合成轮前缀，A4 回扫跳过），重复 drain 不产生重复记录，纯文本轮
// （pendingRecovery 无工具对）不误挂交接块。
func TestDrainSteerOnExitRecordsUnapplied(t *testing.T) {
	a := newSteerRunner(t)
	a.Steer("补充指引 A")
	a.Steer("补充指引 B")
	a.drainSteerOnExit()

	var found int
	for _, m := range a.session.Messages {
		if strings.HasPrefix(m.Content, unappliedSteerPrefix) {
			found++
			if !isSyntheticUserTurn(m.Content) {
				t.Errorf("unapplied steer must be recognized as synthetic turn: %q", m.Content[:40])
			}
			if !strings.Contains(m.Content, "takes precedence") {
				t.Errorf("record must carry the not-a-new-task guard: %q", m.Content[:80])
			}
		}
	}
	if found != 2 {
		t.Fatalf("unapplied steer records = %d, want 2", found)
	}
	a.steerMu.Lock()
	if len(a.steerQueue) != 0 {
		t.Fatalf("queue must be drained: %d", len(a.steerQueue))
	}
	a.steerMu.Unlock()

	countRecords := func() int {
		n := 0
		for _, m := range a.session.Messages {
			if strings.HasPrefix(m.Content, unappliedSteerPrefix) {
				n++
			}
		}
		return n
	}
	before := countRecords()
	a.drainSteerOnExit() // 幂等：二次 drain 不追加
	if after := countRecords(); after != before {
		t.Fatalf("double drain duplicated records: %d -> %d", before, after)
	}
	if a.pendingRecovery != nil {
		t.Fatal("drain alone must not fabricate a recovery handover (no tool pairs)")
	}
}

// TestSteerConsumeEmitOriginDedup 钉 2026-12-03 回显去重语义：用户插话在
// Controller.Steer 接受入队时已 emit 一次（wire 层转插话收据），消费点不再
// 重复 emit——否则对话窗出现两条相同文本的收据。父/子代理通道没有接受时
// emit，消费点仍各回显一次。预入队再跑单轮终答，消费发生在首个采样间隙，
// 断言与时序无关。
func TestSteerConsumeEmitOriginDedup(t *testing.T) {
	build := func() (*AgentRunner, *collectingSink) {
		t.Helper()
		reg := tool.NewRegistry()
		reg.Add(fakeTool{name: "bash", readOnly: false})
		sink := &collectingSink{}
		p := &scriptedProvider{name: "p", turns: [][]provider.Chunk{{{Type: provider.ChunkText, Text: "done"}}}}
		return New(p, reg, NewSession(""), Options{}, sink), sink
	}
	countSteer := func(sink *collectingSink) int {
		n := 0
		for _, e := range sink.all() {
			if e.Kind == event.Steer {
				n++
			}
		}
		return n
	}

	// 用户插话：消费点不 emit（接受时的回显由 controller 层负责，不在本测试面）。
	a, sink := build()
	a.steerAccept(steerItem{text: "补充指引", origin: steerFromUser})
	if _, err := a.Run(context.Background(), "开工"); err != nil {
		t.Fatalf("run: %v", err)
	}
	if n := countSteer(sink); n != 0 {
		t.Fatalf("user steer consume re-emitted %d Steer events, want 0", n)
	}

	// 父代理直穿：消费点回显一次。
	a, sink = build()
	a.steerAccept(steerItem{text: "父指引", origin: steerFromParent})
	if _, err := a.Run(context.Background(), "开工"); err != nil {
		t.Fatalf("run: %v", err)
	}
	if n := countSteer(sink); n != 1 {
		t.Fatalf("parent steer consume emitted %d Steer events, want 1", n)
	}

	// 子代理中期回报：消费点回显一次（署名信封入队时已带）。
	a, sink = build()
	a.steerAccept(steerItem{text: subagentSteerEnvelope("sa_x", "阶段汇报"), origin: steerFromSubagent})
	if _, err := a.Run(context.Background(), "开工"); err != nil {
		t.Fatalf("run: %v", err)
	}
	if n := countSteer(sink); n != 1 {
		t.Fatalf("subagent steer consume emitted %d Steer events, want 1", n)
	}
}
