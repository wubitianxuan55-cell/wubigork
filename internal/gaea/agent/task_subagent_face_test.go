package agent

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// ─── 子代理发送面的完成裁决工具（2026-12-11）──────────────────────────────────

// 非 fork 子代理的发送面 = 父工具块 + complete_subtask（追加在末尾：父块仍是
// 逐字节前缀）。此前发送面是父注册表全量——父没有 complete_subtask，子代理
// 看不到却被系统提示要求调用，完成报告率 0%（宿主只能标 unreported）。
func TestSubagentFaceExposesCompleteSubtask(t *testing.T) {
	turns := [][]provider.Chunk{
		{toolCallChunk("c1", "task", `{"prompt":"sub do X"}`), {Type: provider.ChunkDone}},
		{toolCallChunk("s1", "complete_subtask", `{"status":"complete","summary":"done X"}`), {Type: provider.ChunkDone}},
		{{Type: provider.ChunkText, Text: "sub answer"}, {Type: provider.ChunkDone}},
		{{Type: provider.ChunkText, Text: "done"}, {Type: provider.ChunkDone}},
	}
	rp := newRecordingScripted(turns)
	reg := tool.NewRegistry()
	reg.Add(fakeTool{name: "grep", readOnly: true})
	tt := taskToolForTest(rp, reg)
	reg.Add(tt)

	parent := NewSession("PARENT-SYSTEM")
	a := New(rp, reg, parent, Options{DisableVerify: true}, event.Discard)
	if _, err := a.Run(context.Background(), "delegate please"); err != nil {
		t.Fatalf("Run: %v", err)
	}

	var parentReq, subReq *provider.Request
	var subReqs int
	for i := range rp.reqs {
		switch lastUser(rp.reqs[i]) {
		case "delegate please":
			parentReq = &rp.reqs[i]
		case "sub do X":
			if subReq == nil {
				subReq = &rp.reqs[i]
			}
			subReqs++
		}
	}
	if parentReq == nil || subReq == nil {
		t.Fatalf("requests not recorded: parent=%v sub=%v (total %d)", parentReq != nil, subReq != nil, len(rp.reqs))
	}
	hasName := func(ts []provider.ToolSchema, name string) bool {
		for _, s := range ts {
			if s.Name == name {
				return true
			}
		}
		return false
	}
	// 父代理自己的面不受影响：父没有这个工具。
	if hasName(parentReq.Tools, "complete_subtask") {
		t.Fatalf("parent face must not gain complete_subtask: %+v", parentReq.Tools)
	}
	// 子代理面 = 父面（逐项同序同形）+ complete_subtask 收尾。
	if len(subReq.Tools) != len(parentReq.Tools)+1 {
		t.Fatalf("sub face = %d tools, want parent %d + 1", len(subReq.Tools), len(parentReq.Tools))
	}
	for i := range parentReq.Tools {
		if subReq.Tools[i].Name != parentReq.Tools[i].Name ||
			subReq.Tools[i].Description != parentReq.Tools[i].Description ||
			string(subReq.Tools[i].Parameters) != string(parentReq.Tools[i].Parameters) {
			t.Fatalf("sub face prefix diverges from parent face at %d: %+v vs %+v", i, subReq.Tools[i], parentReq.Tools[i])
		}
	}
	last := subReq.Tools[len(subReq.Tools)-1]
	if last.Name != "complete_subtask" || !strings.Contains(string(last.Parameters), `"acceptance_criteria"`) {
		t.Fatalf("sub face must end with the complete_subtask schema, got %+v", last)
	}
	// 模型照提示提交报告：工具真实可执行（执行注册表常驻），宿主完成块不再是
	// unreported。
	if got := toolResult(a.session, "task"); !strings.Contains(got, "[completion] status=complete") {
		t.Fatalf("parent must receive the backed completion block, got %q", got)
	}
	if strings.Contains(toolResult(a.session, "task"), "unreported") {
		t.Fatal("completion must not be marked unreported when the sub-agent submitted the report")
	}
	if subReqs != 2 {
		t.Fatalf("sub-agent requests = %d, want 2（提交报告 → 最终答复）", subReqs)
	}
}

// 原始 schema 必须是合法 JSON：注册表对非法 schema 静默兜底成无参数对象
// {"type":"object"}（provider.CanonicalizeSchema），此前括号错位，模型看到的
// complete_subtask 没有任何参数定义——导出面必须带全七个子任务报告字段。
func TestCompleteSubtaskSchemaSurvivesCanonicalization(t *testing.T) {
	var tool0 completeSubtaskTool
	if raw := tool0.Schema(); !json.Valid(raw) {
		t.Fatalf("complete_subtask raw schema is not valid JSON:\n%s", raw)
	}
	reg := tool.NewRegistry()
	reg.Add(completeSubtaskTool{})
	schemas := reg.Schemas()
	if len(schemas) != 1 || schemas[0].Name != completeSubtaskName {
		t.Fatalf("registry export = %+v", schemas)
	}
	var shape struct {
		Properties map[string]json.RawMessage `json:"properties"`
		Required   []string                   `json:"required"`
	}
	if err := json.Unmarshal(schemas[0].Parameters, &shape); err != nil {
		t.Fatalf("exported schema is not JSON: %v", err)
	}
	for _, key := range []string{"status", "summary", "acceptance_criteria", "artifacts", "blockers", "unresolved", "findings"} {
		if _, ok := shape.Properties[key]; !ok {
			t.Fatalf("exported complete_subtask schema lost %q (fell back to the no-arg object?): %s", key, schemas[0].Parameters)
		}
	}
	if strings.Join(shape.Required, ",") != "status,summary" {
		t.Fatalf("required = %v, want status,summary", shape.Required)
	}
}

// 枚举外的证据类型不自证：此前落空分支，一条 {"kind":"test"} 就算支撑。
func TestAdjudicateUnknownEvidenceKindIsNotBacking(t *testing.T) {
	report := completionReport{Status: "complete", Summary: "done", Criteria: []completionCriterion{
		{ID: "tests", Status: "satisfied", Evidence: []completionEvidence{{Kind: "test", Summary: "all green"}}},
		{ID: "blank", Status: "satisfied", Evidence: []completionEvidence{{Summary: "trust me"}}},
	}}
	final, reasons := adjudicateCompletion(report, nil)
	if final.Status != "partial" || len(reasons) != 2 {
		t.Fatalf("unknown/blank evidence kinds must not back a claim: status=%s reasons=%v", final.Status, reasons)
	}
}

// withSubtaskCompletion：面内已有则原样返回（作用域形态），注册表没有也不造。
func TestWithSubtaskCompletionIdempotentAndHonest(t *testing.T) {
	face := []provider.ToolSchema{{Name: "grep"}, {Name: "complete_subtask"}}
	got := withSubtaskCompletion(face, tool.NewRegistry())
	if &got[0] != &face[0] || len(got) != 2 {
		t.Fatalf("face that already carries the tool must be returned as-is: %+v", got)
	}
	bare := []provider.ToolSchema{{Name: "grep"}}
	if got := withSubtaskCompletion(bare, tool.NewRegistry()); len(got) != 1 {
		t.Fatalf("registry without the tool must not gain one: %+v", got)
	}
	if len(bare) != 1 {
		t.Fatalf("input face must not be mutated in place: %+v", bare)
	}
}

// ─── complete_step 执行面排除 + 无终答结算（fb-稚龙-1211 fb…7）──────────────

// complete_step 是主会话计划步骤工具：子代理执行注册表必须摘除（此前不在
// 排除清单，《稚龙》83 章子代理误持它「承载结构化报告」）。发送面不动
// （V10.36 父前缀缓存契约），误调由「工具不在注册表」拒绝。
func TestSubagentRegistryExcludesCompleteStep(t *testing.T) {
	rp := newRecordingScripted(nil)
	reg := tool.NewRegistry()
	reg.Add(fakeTool{name: "complete_step", readOnly: true})
	reg.Add(fakeTool{name: "grep", readOnly: true})
	tt := taskToolForTest(rp, reg)
	subReg, err := tt.buildSubRegAt([]string{"grep"}, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := subReg.Get("complete_step"); ok {
		t.Fatal("complete_step must be excluded from the subagent execution registry")
	}
	if _, ok := subReg.Get("grep"); !ok {
		t.Fatal("whitelisted grep must survive")
	}
	if _, ok := subReg.Get("complete_subtask"); !ok {
		t.Fatal("complete_subtask is a permanent resident of the subagent registry")
	}
}

// 无终答结算：子代理没给最终答复时，错误必须带事实线索（此前裸错，91 章实
// 弹无从判断重派与否）。真实可达形态=reasoning-only 干净收束（agent_run 刀5：
// 有思考无正文即正常结束，runErr=nil 但父侧拿不到可见文本）。完成块的携带
// 逻辑由 task_interrupt_extras_test 覆盖（无终答与中断共用
// subagentSettlementExtras）；「已提交报告+无终答」组合端到端不可达——
// complete_subtask 提交后有终答守卫强制续写终答。
func TestSubagentNoFinalAnswerCarriesHints(t *testing.T) {
	turns := [][]provider.Chunk{
		{toolCallChunk("c1", "task", `{"prompt":"sub do X"}`), {Type: provider.ChunkDone}},
		{toolCallChunk("s2", "grep", `{"query":"x"}`), {Type: provider.ChunkDone}},
		{{Type: provider.ChunkReasoning, Text: "想完了但没有正文"}, {Type: provider.ChunkDone}},
		{{Type: provider.ChunkText, Text: "done"}, {Type: provider.ChunkDone}},
	}
	rp := newRecordingScripted(turns)
	reg := tool.NewRegistry()
	reg.Add(fakeTool{name: "grep", readOnly: true})
	tt := taskToolForTest(rp, reg)
	reg.Add(tt)

	parent := NewSession("PARENT-SYSTEM")
	a := New(rp, reg, parent, Options{DisableVerify: true}, event.Discard)
	if _, err := a.Run(context.Background(), "delegate please"); err != nil {
		t.Fatalf("Run: %v", err)
	}
	got := toolResult(a.session, "task")
	if !strings.Contains(got, "without producing a final answer") {
		t.Fatalf("expected the no-final-answer error in the task receipt, got %q", got)
	}
	if !strings.Contains(got, "[线索]") || !strings.Contains(got, "reasoning-only") {
		t.Fatalf("reasoning-only clue must be carried on the no-final-answer path, got %q", got)
	}
}

// 刀④（fb-稚龙-1211 第三批 #5）：合取毒化根除——manual 条目不再毒死已被真实
// 回执支撑的 verification；命令串归一后引号/斜杠/空白差异不致假失配；纯
// manual 判据仍降（永不自证）；diff 路径 basename 兜底。
func TestCriterionBackedAnyVerifiableWins(t *testing.T) {
	receipts := []receiptPair{
		{Name: "bash", Command: `python ".gaea/work/check_style.py" 032.md`, Failed: false},
	}
	// manual 条目 + verification 真实跑过 → backed（此前合取毒化必降 partial）。
	c := completionCriterion{ID: "style", Status: "satisfied", Evidence: []completionEvidence{
		{Kind: "verification", Command: `python .gaea/work/check_style.py 032.md`},
		{Kind: "manual", Summary: "人工读过"},
	}}
	if backed, reasons := criterionBacked(c, receipts); !backed {
		t.Fatalf("可核验条目有支撑即应 backed，reasons=%v", reasons)
	}
	// 命令写法差异（引号+反斜杠+多余空白）归一后仍匹配。
	c2 := completionCriterion{ID: "style", Status: "satisfied", Evidence: []completionEvidence{
		{Kind: "verification", Command: `Python  ".gaea\work\check_style.py"  032.md`},
	}}
	if backed, _ := criterionBacked(c2, receipts); !backed {
		t.Fatal("归一后写法差异不应假失配")
	}
	// 纯 manual 判据仍降（永不自证语义不变）。
	c3 := completionCriterion{ID: "m", Status: "satisfied", Evidence: []completionEvidence{{Kind: "manual", Summary: "看过"}}}
	if backed, reasons := criterionBacked(c3, nil); backed || reasons == "" {
		t.Fatalf("纯 manual 仍须降级: backed=%v reasons=%v", backed, reasons)
	}
	// 路径 basename 兜底：引用只给文件名，回执是全路径。
	wr := []receiptPair{{Name: "write_file", Path: "章节/001-开局.md", Failed: false}}
	d := completionCriterion{ID: "w", Status: "satisfied", Evidence: []completionEvidence{{Kind: "diff", Paths: []string{"001-开局.md"}}}}
	if backed, _ := criterionBacked(d, wr); !backed {
		t.Fatal("basename 兜底应匹配")
	}
	// 零证据仍降。
	if backed, _ := criterionBacked(completionCriterion{ID: "e", Status: "satisfied"}, receipts); backed {
		t.Fatal("零证据须降级")
	}
}

// hints 纯函数：只报事实不猜原因，全无线索返回空串。
func TestSubagentNoFinalAnswerHintsShapes(t *testing.T) {
	if got := subagentNoFinalAnswerHints(nil, nil); got == "" {
		t.Fatal("nil session must still report the empty-session clue")
	}
	sess := NewSession("S")
	sess.Add(provider.Message{Role: provider.RoleUser, Content: "go"})
	if got := subagentNoFinalAnswerHints(sess, &TurnResult{Errors: []string{"boom A", "boom B"}}); !strings.Contains(got, "boom A") {
		t.Fatalf("tool errors must surface as clues, got %q", got)
	}
	sess.Add(provider.Message{Role: provider.RoleAssistant, Content: "", ReasoningContent: "只有思考"})
	if got := subagentNoFinalAnswerHints(sess, nil); !strings.Contains(got, "reasoning-only") {
		t.Fatalf("reasoning-only tail must be reported, got %q", got)
	}
	sess.Add(provider.Message{Role: provider.RoleAssistant, Content: ""})
	if got := subagentNoFinalAnswerHints(sess, nil); !strings.Contains(got, "文本为空") {
		t.Fatalf("empty-text assistant tail must be reported, got %q", got)
	}
	sess.Add(provider.Message{Role: provider.RoleAssistant, ToolCalls: []provider.ToolCall{{ID: "t1", Name: "grep"}}, Content: ""})
	if got := subagentNoFinalAnswerHints(sess, nil); !strings.Contains(got, "工具调用收尾") {
		t.Fatalf("tool-call-only tail must be reported, got %q", got)
	}
	done := NewSession("S")
	done.Add(provider.Message{Role: provider.RoleAssistant, Content: "结论"})
	if got := subagentNoFinalAnswerHints(done, nil); got != "" {
		t.Fatalf("no signal → no hints, got %q", got)
	}
}

// receipt_mode=summary（fb-稚龙-1211 文风大修 #10 拍板 B）：完成块恒一行计数，
// 降级/阻塞细目不进父上下文；缺省 full 保持展开。
func TestTaskReceiptModeSummary(t *testing.T) {
	subReport := `{"status":"blocked","summary":"差一块","blockers":[{"reason":"缺素材"}],"findings":["F1"]}`
	turns := func(mode string) [][]provider.Chunk {
		args := `{"prompt":"sub do X"`
		if mode != "" {
			args += `,"receipt_mode":"` + mode + `"`
		}
		args += `}`
		return [][]provider.Chunk{
			{toolCallChunk("c1", "task", args), {Type: provider.ChunkDone}},
			{toolCallChunk("s1", "complete_subtask", subReport), {Type: provider.ChunkDone}},
			{{Type: provider.ChunkText, Text: "sub answer"}, {Type: provider.ChunkDone}},
			{{Type: provider.ChunkText, Text: "done"}, {Type: provider.ChunkDone}},
		}
	}
	newRun := func(mode string) string {
		rp := newRecordingScripted(turns(mode))
		reg := tool.NewRegistry()
		reg.Add(fakeTool{name: "grep", readOnly: true})
		tt := taskToolForTest(rp, reg)
		reg.Add(tt)
		parent := NewSession("PARENT-SYSTEM")
		a := New(rp, reg, parent, Options{DisableVerify: true}, event.Discard)
		if _, err := a.Run(context.Background(), "delegate please"); err != nil {
			t.Fatalf("Run: %v", err)
		}
		return toolResult(a.session, "task")
	}
	got := newRun("summary")
	if !strings.Contains(got, "（summary：细目见子会话转录）") {
		t.Fatalf("summary 形态完成块必须一行计数，got %q", got)
	}
	if strings.Contains(got, "blockers（需父/用户动作解除）") || strings.Contains(got, "降级（宿主只降不升）") {
		t.Fatalf("summary 不得展开细目，got %q", got)
	}
	full := newRun("")
	if !strings.Contains(full, "blockers（需父/用户动作解除）") {
		t.Fatalf("缺省 full 必须展开细目，got %q", full)
	}
}
