package contextview

import (
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// 对接上游 dsh-context 的头字段与事件补全（2026-11-29 上游上下文插件对接补全）。

func lastEventOfKind(t *testing.T, tl ContextTimeline, kind string) ContextEvent {
	t.Helper()
	for i := len(tl.Events) - 1; i >= 0; i-- {
		if tl.Events[i].Kind == kind {
			return tl.Events[i]
		}
	}
	t.Fatalf("no %q event in %+v", kind, tl.Events)
	return ContextEvent{}
}

// 模型切换：有模型 id 的日志按模型切换记，两侧标签是模型 id；头字段与
// 逐请求记录都带上模型与供应商；请求记录的响应序号 = message 行。
func TestFoldHeadModelProviderAndSwitchLabel(t *testing.T) {
	payload := func(model string) map[string]any {
		return map[string]any{
			"system":   "sys",
			"tools":    []any{map[string]any{"name": "read_file", "schema": `{"name":"read_file","parameters":{}}`}},
			"window":   1_000_000,
			"provider": "gaea",
			"model":    model,
		}
	}
	entries := []session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", payload("glm-a")),
		entry(3, "reasoning", map[string]any{"delta": "想"}),
		entry(4, "message", map[string]any{"text": "答", "reasoning": "想"}),
		entry(5, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(6, "request_header", payload("glm-b")),
		entry(7, "message", map[string]any{"text": "再答"}),
		entry(8, "usage", map[string]any{"promptTokens": 520, "completionTokens": 5, "turn": 1}),
	}
	tl := FoldTimeline(entries, 0, 0)
	if tl.Model != "glm-b" || tl.Provider != "gaea" {
		t.Fatalf("head = %q/%q, want glm-b/gaea", tl.Model, tl.Provider)
	}
	ev := lastEventOfKind(t, tl, "switch")
	if ev.From != "glm-a" || ev.To != "glm-b" {
		t.Fatalf("switch = %q -> %q, want glm-a -> glm-b", ev.From, ev.To)
	}
	if len(tl.Requests) != 2 {
		t.Fatalf("requests = %d, want 2", len(tl.Requests))
	}
	if r := tl.Requests[0]; r.Model != "glm-a" || r.Provider != "gaea" || r.Seq != 2 || r.ResponseSeq != 4 {
		t.Fatalf("request[0] = seq %d resp %d %q/%q, want seq 2 resp 4 glm-a/gaea", r.Seq, r.ResponseSeq, r.Model, r.Provider)
	}
	if r := tl.Requests[1]; r.Model != "glm-b" || r.ResponseSeq != 7 {
		t.Fatalf("request[1] = resp %d %q, want resp 7 glm-b", r.ResponseSeq, r.Model)
	}
}

// 旧日志只有供应商实例戳：仍按供应商切换记，模型 id 不编造。
func TestFoldSwitchByProviderWhenNoModel(t *testing.T) {
	a := map[string]any{"system": "sys", "tools": []any{}, "provider": "local"}
	b := map[string]any{"system": "sys", "tools": []any{}, "provider": "cloud"}
	tl := FoldTimeline([]session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", a),
		entry(3, "message", map[string]any{"text": "答"}),
		entry(4, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(5, "request_header", b),
		entry(6, "message", map[string]any{"text": "答"}),
		entry(7, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
	}, 0, 0)
	ev := lastEventOfKind(t, tl, "switch")
	if ev.From != "local" || ev.To != "cloud" {
		t.Fatalf("switch = %q -> %q, want local -> cloud", ev.From, ev.To)
	}
	if tl.Model != "" {
		t.Fatalf("model = %q, want empty for logs without model stamp", tl.Model)
	}
}

// 派生代理与询问：task 派发记 agent 事件（任务摘要），ask_request 记 ask
// 事件（题面 + 选项）。审批留痕不是模型发问，不记。
func TestFoldAgentAndAskEvents(t *testing.T) {
	tl := FoldTimeline([]session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", headerPayload("sys", "task")),
		entry(3, "message", map[string]any{"text": "派"}),
		entry(4, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(5, "tool_dispatch", map[string]any{"id": "d1", "name": "task", "args": `{"description":"核对工程量","prompt":"长任务","model":"glm-x"}`}),
		entry(6, "tool_result", map[string]any{"id": "d1", "name": "task", "output": "ok"}),
		entry(7, "ask_request", map[string]any{"id": "q1", "questions": []any{map[string]any{
			"header": "选口径", "prompt": "用哪个", "options": []any{map[string]any{"label": "A"}, map[string]any{"label": "B"}},
		}}}),
		entry(8, "approval_request", map[string]any{"id": "ap1", "tool": "write_file"}),
	}, 0, 0)
	agent := lastEventOfKind(t, tl, "agent")
	if agent.Name != "核对工程量" || agent.Detail != "glm-x" || agent.Seq != 5 || agent.Agent != "" {
		t.Fatalf("agent event = %+v", agent)
	}
	ask := lastEventOfKind(t, tl, "ask")
	if ask.Name != "选口径" || ask.Count != 1 || strings.Join(ask.Items, ",") != "A,B" || ask.Seq != 7 {
		t.Fatalf("ask event = %+v", ask)
	}
	for _, ev := range tl.Events {
		if ev.Seq == 8 {
			t.Fatalf("approval row must not produce an event, got %+v", ev)
		}
	}
}

// 技能装载记成 inject 事件（sub=skill、name=技能名）；装载失败不记。
func TestFoldSkillInjectEvent(t *testing.T) {
	tl := FoldTimeline([]session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", headerPayload("sys", "run_skill")),
		entry(3, "message", map[string]any{"text": "派"}),
		entry(4, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(5, "tool_dispatch", map[string]any{"id": "s1", "name": "run_skill", "args": `{"name":"造价-结算"}`}),
		entry(6, "tool_result", map[string]any{"id": "s1", "name": "run_skill", "output": "技能正文"}),
		entry(7, "tool_dispatch", map[string]any{"id": "s2", "name": "run_skill", "args": `{"name":"坏技能"}`}),
		entry(8, "tool_result", map[string]any{"id": "s2", "name": "run_skill", "err": "not found"}),
	}, 0, 0)
	var skillEvents []ContextEvent
	for _, ev := range tl.Events {
		if ev.Kind == "inject" && ev.Sub == "skill" {
			skillEvents = append(skillEvents, ev)
		}
	}
	if len(skillEvents) != 1 {
		t.Fatalf("skill inject events = %+v, want exactly one", skillEvents)
	}
	if ev := skillEvents[0]; ev.Name != "造价-结算" || ev.Form != "instructions" || ev.Seq != 6 || ev.Delta <= 0 {
		t.Fatalf("skill event = %+v", ev)
	}
}

// 会话级计数：逐工具 / 逐程序调用次数、用户消息条数与最近一条、带正文的
// 助手消息条数（对齐上游 Snapshot 标量，不受节点窗口截断影响）。
func TestFoldTalliesAndCounts(t *testing.T) {
	tl := FoldTimeline([]session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", headerPayload("sys", "read_file", "bash")),
		entry(3, "user_message", map[string]any{"content": "第一问"}),
		entry(4, "message", map[string]any{"text": "答一", "reasoning": "想"}),
		entry(5, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(6, "tool_dispatch", map[string]any{"id": "r1", "name": "read_file", "args": `{"path":"a.txt"}`}),
		entry(7, "tool_result", map[string]any{"id": "r1", "name": "read_file", "output": "内容"}),
		entry(8, "tool_dispatch", map[string]any{"id": "r2", "name": "read_file", "args": `{"path":"b.txt"}`}),
		entry(9, "tool_result", map[string]any{"id": "r2", "name": "read_file", "output": "内容"}),
		entry(10, "tool_dispatch", map[string]any{"id": "c1", "name": "bash", "args": `{"command":"git status"}`}),
		entry(11, "tool_result", map[string]any{"id": "c1", "name": "bash", "output": "ok"}),
		entry(12, "tool_dispatch", map[string]any{"id": "c2", "name": "bash", "args": `{"command":"git diff"}`}),
		entry(13, "tool_result", map[string]any{"id": "c2", "name": "bash", "output": "ok"}),
		entry(14, "message", map[string]any{"text": ""}), // 纯工具调用步：不算一条回答
		entry(15, "user_message", map[string]any{"content": "Referenced context:\n\n<file path=\"x\">引用</file>\n\n第二问"}),
	}, 0, 0)
	if tl.ToolTally["read_file"] != 2 || tl.ToolTally["bash"] != 2 {
		t.Fatalf("toolTally = %v", tl.ToolTally)
	}
	if tl.ProgramTally["git"] != 2 {
		t.Fatalf("programTally = %v", tl.ProgramTally)
	}
	if tl.HumanInputs != 2 || tl.LastUser != "第二问" {
		t.Fatalf("humanInputs = %d lastUser = %q", tl.HumanInputs, tl.LastUser)
	}
	if tl.Answers != 1 {
		t.Fatalf("answers = %d, want 1", tl.Answers)
	}
}

// 当前在上下文里的助手三拆：思考 / 正文 / 调用参数按活节点累计（运行期派发的调用
// 参数记入参数段），三者之和等于 assistant 分类；压缩回收后同步扣减。
func TestFoldCurrentAssistantSplit(t *testing.T) {
	base := []session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", headerPayload("sys", "bash")),
		entry(3, "user_message", map[string]any{"content": "问"}),
		entry(4, "message", map[string]any{"text": "答一", "reasoning": "想一"}),
		entry(5, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(6, "tool_dispatch", map[string]any{"id": "c1", "name": "bash", "args": `{"command":"ls"}`}),
		entry(7, "tool_result", map[string]any{"id": "c1", "name": "bash", "output": "ok"}),
		entry(8, "message", map[string]any{"text": "答二"}),
		entry(9, "usage", map[string]any{"promptTokens": 520, "completionTokens": 5, "turn": 1}),
	}
	tl := FoldTimeline(base, 0, 0)
	split := tl.CurrentAssistant
	if split == nil {
		t.Fatal("没有活的助手节点时才允许三拆为空")
	}
	wantReasoning := estimateTokens("想一")
	wantAnswers := estimateTokens("答一") + estimateTokens("答二")
	wantCalls := estimateTokens("bash " + `{"command":"ls"}`)
	if split.Reasoning != wantReasoning || split.AnswerTokens != wantAnswers || split.CallTokens != wantCalls {
		t.Fatalf("split = %+v, want reasoning %d / answers %d / calls %d", *split, wantReasoning, wantAnswers, wantCalls)
	}
	if got := split.Reasoning + split.AnswerTokens + split.CallTokens; got != tl.Current.Assistant {
		t.Fatalf("三拆之和 %d != assistant 分类 %d", got, tl.Current.Assistant)
	}
	compacted := FoldTimeline(append(append([]session.LogEntry(nil), base...),
		entry(10, "compaction_done", map[string]any{"trigger": "ratio", "summary": "摘要", "messages": 3}),
	), 0, 0)
	if compacted.CurrentAssistant != nil {
		t.Fatalf("助手节点全部被压缩后三拆应为空，得到 %+v", *compacted.CurrentAssistant)
	}
	if compacted.Current.Assistant != 0 {
		t.Fatalf("压缩后 assistant 分类应为 0，得到 %d", compacted.Current.Assistant)
	}
}

// 压缩事件带归档节点数（对齐上游 count）。
func TestFoldCompactionCount(t *testing.T) {
	tl := FoldTimeline([]session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", headerPayload("sys", "read_file")),
		entry(3, "user_message", map[string]any{"content": "第一问"}),
		entry(4, "tool_dispatch", map[string]any{"id": "t1", "name": "grep", "args": `{"path":"a"}`}),
		entry(5, "tool_result", map[string]any{"id": "t1", "name": "grep", "output": "结果"}),
		entry(6, "usage", map[string]any{"promptTokens": 500, "completionTokens": 20, "turn": 1}),
		entry(7, "compaction_done", map[string]any{"trigger": "ratio", "summary": "摘要", "messages": 5}),
	}, 0, 0)
	ev := lastEventOfKind(t, tl, "compact")
	// user 节点 + assistant 节点（调用参数账挂在它上面）+ tool 结果节点。
	if ev.Count != len(tl.Archive) || ev.Count == 0 {
		t.Fatalf("compact count = %d, archive = %d", ev.Count, len(tl.Archive))
	}
}

// 七分类合计必须含 skill：它是实际 prompt 的一部分，漏计会让等比缩放后的
// 分类之和偏大。
func TestCategoryTotalIncludesSkill(t *testing.T) {
	c := Category{System: 1, Tools: 2, User: 3, Inject: 4, Skill: 5, Assistant: 6, Tool: 7}
	if got := c.Total(); got != 28 {
		t.Fatalf("Total() = %d, want 28", got)
	}
}

// 计时段：等待首 token / 思考 / 回复 / 工具执行四段，端点是 unix 秒；思考与
// 回复同秒交界时回复段从思考段右端起算。
func TestFoldSpans(t *testing.T) {
	tl := FoldTimeline([]session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", headerPayload("sys", "bash")),
		entry(3, "reasoning", map[string]any{"delta": "想"}),
		entry(4, "reasoning", map[string]any{"delta": "想"}),
		entry(5, "text", map[string]any{"delta": "答"}),
		entry(6, "text", map[string]any{"delta": "答"}),
		entry(7, "message", map[string]any{"text": "答", "reasoning": "想"}),
		entry(8, "usage", map[string]any{"promptTokens": 500, "completionTokens": 10, "turn": 1}),
		entry(9, "tool_dispatch", map[string]any{"id": "c1", "name": "bash", "args": `{"command":"ls"}`}),
		entry(11, "tool_result", map[string]any{"id": "c1", "name": "bash", "output": "ok"}),
	}, 0, 0)
	base := int64(1700000000)
	want := []TimingSpan{
		{Kind: "ttft", Start: base + 2, End: base + 3},
		{Kind: "reasoning", Start: base + 3, End: base + 5},
		{Kind: "text", Start: base + 5, End: base + 7},
		{Kind: "tools", Start: base + 9, End: base + 12},
	}
	if len(tl.Spans) != len(want) {
		t.Fatalf("spans = %+v, want %+v", tl.Spans, want)
	}
	for i := range want {
		if tl.Spans[i] != want[i] {
			t.Fatalf("spans[%d] = %+v, want %+v", i, tl.Spans[i], want[i])
		}
	}
}
