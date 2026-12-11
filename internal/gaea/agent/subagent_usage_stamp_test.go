package agent

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// ─── 子代理用量行的成员标识（2026-12-11）──────────────────────────────────────
// 子代理的每次请求都经 subSinkFor 透传进父会话日志（source=subagent）。成员
// 时间线（上游统计卡「当前 Agent / 子 Agent」费用分列的数据源）要从父日志里
// 认领自己的用量行，靠的就是这里盖的 ref 与 parentId。

func TestSubSinkStampsUsageWithMemberIdentity(t *testing.T) {
	parent := &collectorSink{}
	s := subSinkFor("call_p1", parent, func() string { return "sa_42" })
	usage := &provider.Usage{PromptTokens: 10, CompletionTokens: 2, TotalTokens: 12}

	s.Emit(event.Event{Kind: event.Usage, Usage: usage, UsageSource: event.UsageSourceExecutor})
	// 嵌套委派：事件先过内层 sink，已盖的标识以最内层（直接父）为准，不被外层覆写。
	s.Emit(event.Event{Kind: event.Usage, Usage: usage, UsageSource: event.UsageSourceSubagent,
		ParentToolID: "call_inner", SubagentRef: "sa_inner"})

	if len(parent.events) != 2 {
		t.Fatalf("父 sink 收到 %d 条事件，want 2：%+v", len(parent.events), parent.events)
	}
	first := parent.events[0]
	if first.UsageSource != event.UsageSourceSubagent || first.ParentToolID != "call_p1" || first.SubagentRef != "sa_42" {
		t.Fatalf("usage event stamps = source %q parentId %q ref %q, want subagent/call_p1/sa_42",
			first.UsageSource, first.ParentToolID, first.SubagentRef)
	}
	nested := parent.events[1]
	if nested.ParentToolID != "call_inner" || nested.SubagentRef != "sa_inner" {
		t.Fatalf("innermost stamps must survive the outer sink: parentId %q ref %q", nested.ParentToolID, nested.SubagentRef)
	}

	// 落日志形状：成员标识随 usage payload 出日志。
	entry, err := session.EntryFromEvent(first, 1700000000)
	if err != nil {
		t.Fatalf("EntryFromEvent: %v", err)
	}
	var p map[string]any
	if err := json.Unmarshal(entry.Payload, &p); err != nil {
		t.Fatalf("payload: %v", err)
	}
	if p["source"] != "subagent" || p["parentId"] != "call_p1" || p["ref"] != "sa_42" {
		t.Fatalf("usage log payload = %s, want source=subagent parentId=call_p1 ref=sa_42", entry.Payload)
	}
}

// 临时子代理（无 ref）：仍透传并盖 parentId，ref 键省略——这类运行没有成员
// head，不认领。
func TestSubSinkStampsUsageWithoutRef(t *testing.T) {
	parent := &collectorSink{}
	s := subSinkFor("call_p1", parent, nil)
	s.Emit(event.Event{Kind: event.Usage, Usage: &provider.Usage{PromptTokens: 1, CompletionTokens: 1, TotalTokens: 2}, UsageSource: event.UsageSourceExecutor})
	if len(parent.events) != 1 {
		t.Fatalf("父 sink 收到 %d 条事件，want 1", len(parent.events))
	}
	entry, err := session.EntryFromEvent(parent.events[0], 1700000000)
	if err != nil {
		t.Fatalf("EntryFromEvent: %v", err)
	}
	if !strings.Contains(string(entry.Payload), `"parentId":"call_p1"`) || strings.Contains(string(entry.Payload), `"ref"`) {
		t.Fatalf("payload = %s, want parentId only", entry.Payload)
	}
}

// runner 自己报的用量事件带归因盖戳（供应商/模型/窗口）：子代理没有自己的
// request_header 行，成员时间线按「厂商 / 模型」归桶、定窗口只能从这里取。
func TestRunnerUsageEventCarriesAttribution(t *testing.T) {
	prov := &mockProvider{name: "prov-x", chunks: []provider.Chunk{
		{Type: provider.ChunkText, Text: "ok"},
		{Type: provider.ChunkUsage, Usage: &provider.Usage{PromptTokens: 10, CompletionTokens: 5, TotalTokens: 15}},
		{Type: provider.ChunkDone},
	}}
	var got []event.Event
	sink := event.FuncSink(func(e event.Event) { got = append(got, e) })
	a := New(prov, tool.NewRegistry(), NewSession("sys"), Options{
		DisableVerify: true, ModelName: "model-y", ContextWindow: 123456,
	}, sink)
	if _, err := a.Run(context.Background(), "hi"); err != nil {
		t.Fatalf("Run: %v", err)
	}
	for _, e := range got {
		if e.Kind != event.Usage {
			continue
		}
		if e.UsageProvider != "prov-x" || e.UsageModel != "model-y" || e.UsageWindow != 123456 {
			t.Fatalf("usage attribution = %q/%q/%d, want prov-x/model-y/123456", e.UsageProvider, e.UsageModel, e.UsageWindow)
		}
		return
	}
	t.Fatal("no usage event captured")
}
