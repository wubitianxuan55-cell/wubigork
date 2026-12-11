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
