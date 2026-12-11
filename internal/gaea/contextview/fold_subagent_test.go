package contextview

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// subagentEntries 造一段父子混写的日志：主代理 2 个请求（中间派发一次
// task），子代理 3 个用量行、2 次工具调用、1 次技能装载插在主代理第 2 个
// 请求在途期间——与真实会话同一形态（子代理行带 parentId / source=subagent，
// 与主代理行写在同一份日志里）。
func subagentEntries() []session.LogEntry {
	long := strings.Repeat("子代理读到的章节正文。", 200)
	return []session.LogEntry{
		entry(1, "turn_started", map[string]any{}),
		entry(2, "request_header", headerPayload("sys", "read_file", "task")),
		entry(3, "user_message", map[string]any{"content": "批量修订第77章"}),
		entry(4, "assistant_message", map[string]any{"text": "我来分派。"}),
		entry(5, "tool_dispatch", map[string]any{"id": "call_p1", "name": "task", "args": `{"prompt":"修订第77章"}`, "partial": false}),
		entry(6, "tool_result", map[string]any{"id": "call_p1", "name": "task", "output": "第77章已修订完成"}),
		entry(7, "usage", map[string]any{
			"promptTokens": 1000, "completionTokens": 50, "cacheHitTokens": 900, "cacheMissTokens": 100,
			"sessionCacheHitTokens": 900, "sessionCacheMissTokens": 100,
			"input": 2, "output": 8, "cacheHitPrice": 0.5, "currency": "CNY", "source": "executor", "turn": 1,
		}),
		entry(8, "request_header", headerPayload("sys", "read_file", "task")),
		entry(9, "assistant_message", map[string]any{"text": "等子代理回来。"}),
		// ── 子代理行 ──
		entry(10, "tool_dispatch", map[string]any{"id": "call_p1/call_a", "parentId": "call_p1", "name": "read_file", "args": `{"path":"章节/077.md"}`, "partial": false}),
		entry(11, "tool_result", map[string]any{"id": "call_p1/call_a", "name": "read_file", "output": long}),
		entry(12, "usage", map[string]any{
			"promptTokens": 7000, "completionTokens": 500, "cacheHitTokens": 0, "cacheMissTokens": 7000,
			"input": 2, "output": 8, "source": "subagent", "turn": 1,
		}),
		entry(13, "tool_dispatch", map[string]any{"id": "call_p1/call_s", "parentId": "call_p1", "name": "run_skill", "args": `{"name":"docx"}`, "partial": false}),
		entry(14, "tool_result", map[string]any{"id": "call_p1/call_s", "name": "run_skill", "output": "技能指令正文"}),
		entry(15, "tool_dispatch", map[string]any{"id": "call_p1/call_b", "parentId": "call_p1", "name": "write_file", "args": `{"path":"章节/077.md","content":"..."}`, "partial": false}),
		entry(16, "tool_result", map[string]any{"id": "call_p1/call_b", "name": "write_file", "output": "ok"}),
		entry(17, "usage", map[string]any{
			"promptTokens": 12000, "completionTokens": 9000, "cacheHitTokens": 0, "cacheMissTokens": 12000,
			"input": 2, "output": 8, "source": "subagent", "turn": 1,
		}),
		entry(18, "usage", map[string]any{
			"promptTokens": 22000, "completionTokens": 100, "cacheHitTokens": 10880, "cacheMissTokens": 1120,
			"input": 2, "output": 8, "source": "subagent", "turn": 1,
		}),
		// ── 主代理收尾 ──
		entry(19, "assistant_message", map[string]any{"text": "全部完成。"}),
		entry(20, "usage", map[string]any{
			"promptTokens": 2000, "completionTokens": 80, "cacheHitTokens": 1600, "cacheMissTokens": 400,
			"sessionCacheHitTokens": 2500, "sessionCacheMissTokens": 500,
			"input": 2, "output": 8, "cacheHitPrice": 0.5, "currency": "CNY", "source": "executor", "turn": 1,
		}),
		entry(21, "turn_done", map[string]any{}),
	}
}

// withoutSubagentRows 抽掉子代理行（派发带 parentId、用量 source=subagent、
// 结果 id 配对到子代理派发），留一份纯主代理日志当对照基线。
func withoutSubagentRows(entries []session.LogEntry) []session.LogEntry {
	var out []session.LogEntry
	sub := map[string]bool{}
	for _, e := range entries {
		var p struct {
			ParentID string `json:"parentId"`
			ID       string `json:"id"`
			Source   string `json:"source"`
		}
		_ = json.Unmarshal(e.Payload, &p)
		switch e.Kind {
		case "tool_dispatch":
			if p.ParentID != "" {
				sub[p.ID] = true
				continue
			}
		case "tool_result":
			if sub[p.ID] {
				continue
			}
		case "usage":
			if p.Source == "subagent" {
				continue
			}
		}
		out = append(out, e)
	}
	return out
}

// 回归（2026-12-11）：视图形态的上下文面必须与「抽掉子代理行」的基线逐项
// 相同——子代理的工具结果不是主代理模型看到的东西，子代理用量不是主代理的
// 请求。此前子代理用量行走主代理同一条路径：关掉主代理在途请求、把 prompt
// 记成子代理的数、白计一步，66 个子代理的会话「当前上下文」显示 72 万 token
// （真实 17 万）。
func TestFoldSubagentRowsStayOutOfParentContext(t *testing.T) {
	entries := subagentEntries()
	tl := FoldTimeline(entries, 1_000_000, 0)
	base := FoldTimeline(withoutSubagentRows(entries), 1_000_000, 0)

	if len(tl.Requests) != 2 {
		t.Fatalf("requests = %d, want 2（只有主代理的两个请求）", len(tl.Requests))
	}
	// 子代理用量行插在主代理第 2 个请求在途期间：不得把它关掉，也不得记成
	// 一步——第 2 个请求的 prompt 仍是主代理自己的 2000。
	if tl.Requests[1].PromptTokens != 2000 || tl.Requests[1].Step != 2 {
		t.Fatalf("parent request #2 = prompt %d step %d, want 2000 / 2", tl.Requests[1].PromptTokens, tl.Requests[1].Step)
	}
	if !reflect.DeepEqual(tl.Requests, base.Requests) {
		t.Fatalf("requests differ from parent-only baseline:\n got %+v\nwant %+v", tl.Requests, base.Requests)
	}
	if tl.Current != base.Current {
		t.Fatalf("current composition = %+v, want parent-only %+v", tl.Current, base.Current)
	}
	if tl.Current.Tool == 0 {
		t.Fatalf("tool category should carry the parent's task result: %+v", tl.Current)
	}
	if !reflect.DeepEqual(tl.Nodes, base.Nodes) {
		t.Fatalf("surface nodes differ from parent-only baseline:\n got %+v\nwant %+v", tl.Nodes, base.Nodes)
	}
	for _, n := range tl.Nodes {
		if n.Tool == "read_file" || n.Tool == "write_file" || n.Tool == "run_skill" {
			t.Fatalf("subagent tool node leaked into parent surface: %+v", n)
		}
	}
	if !reflect.DeepEqual(tl.Events, base.Events) {
		t.Fatalf("events differ from parent-only baseline:\n got %+v\nwant %+v", tl.Events, base.Events)
	}
	if tl.Stats.Steps != 2 || tl.Stats.Skills != 0 || tl.Stats.Injects != base.Stats.Injects {
		t.Fatalf("stats = %+v, want steps=2（主代理两步）、skills=0（子代理装载不是主代理的注入）", tl.Stats)
	}
	// 会话级命中率与费用只算主代理：命中率取主代理自己上报的会话累计值
	// （2500 / 3000），不再被最后上报的子代理（0 命中）改写。
	if got := tl.Stats.CacheHitPercent; got < 83.32 || got > 83.34 {
		t.Fatalf("cacheHitPercent = %v, want 83.33（主代理会话累计 2500/3000）", got)
	}
	if tl.Stats.CostEstimate != base.Stats.CostEstimate || tl.Stats.CostEstimate == 0 {
		t.Fatalf("costEstimate = %v, want parent-only %v", tl.Stats.CostEstimate, base.Stats.CostEstimate)
	}
	// 子代理用量单列。
	wantCost := (float64(7000)*2 + 500*8 +
		12000*2 + 9000*8 +
		1120*2 + 100*8) / 1e6
	if tl.Stats.SubagentRequests != 3 || tl.Stats.SubagentPromptTokens != 41000 ||
		tl.Stats.SubagentOutputTokens != 9600 || tl.Stats.SubagentCacheHitTokens != 10880 {
		t.Fatalf("subagent stats = %+v", tl.Stats)
	}
	if tl.Stats.SubagentCostEstimate != wantCost {
		t.Fatalf("subagentCostEstimate = %v, want %v", tl.Stats.SubagentCostEstimate, wantCost)
	}
	// 视图形态不出子代理记录。
	if tl.SubRequests != nil || tl.SubNodes != nil {
		t.Fatalf("view fold should not carry subRequests/subNodes: %d / %d", len(tl.SubRequests), len(tl.SubNodes))
	}
	b, _ := json.Marshal(tl)
	for _, key := range []string{`"subRequests"`, `"subNodes"`} {
		if strings.Contains(string(b), key) {
			t.Fatalf("view fold JSON should omit %s", key)
		}
	}
	if !strings.Contains(string(b), `"subagentRequests":3`) {
		t.Fatalf("view fold JSON should carry subagent stats: %s", b)
	}

	// 活动面仍是会话级：工具调用计数含子代理行，文件活动含子代理读写的章节。
	if tl.Stats.ToolCalls != 3 {
		t.Fatalf("toolCalls = %d, want 3（主代理 task + 子代理 read_file/write_file）", tl.Stats.ToolCalls)
	}
	if tl.ToolTally["read_file"] != 1 || tl.ToolTally["write_file"] != 1 || tl.ToolTally["task"] != 1 {
		t.Fatalf("toolTally = %v, want read_file/write_file/task 各 1", tl.ToolTally)
	}
	var sawChapter bool
	for _, f := range tl.Files {
		if f.Path == "章节/077.md" {
			sawChapter = true
		}
	}
	if !sawChapter {
		t.Fatalf("file activity should still include the subagent's chapter file: %+v", tl.Files)
	}
}

// 聚合形态（跨会话洞察的输入）要把子代理记录留下来：会话 token/费用/请求数
// 与工具统计都含子代理——洞察口径=会话全部开销，不随视图分流而少算。
func TestFoldSessionTimelineKeepsSubagentRecords(t *testing.T) {
	entries := subagentEntries()
	tl := FoldSessionTimeline(entries, RetainAllRequests)
	if len(tl.Requests) != 2 || len(tl.SubRequests) != 3 {
		t.Fatalf("requests/subRequests = %d / %d, want 2 / 3", len(tl.Requests), len(tl.SubRequests))
	}
	if tl.SubRequests[0].Seq != 12 || tl.SubRequests[0].PromptTokens != 7000 || tl.SubRequests[0].OutputTokens != 500 {
		t.Fatalf("subRequests[0] = %+v, want seq 12 / 7000 / 500", tl.SubRequests[0])
	}
	if tl.SubRequests[2].CacheHitTokens != 10880 || tl.SubRequests[2].CacheMissTokens != 1120 {
		t.Fatalf("subRequests[2] = %+v, want cache 10880 / 1120", tl.SubRequests[2])
	}
	if tl.SubRequests[0].Cost == 0 || tl.SubRequests[0].Cost != (7000*2+500*8)/1e6 {
		t.Fatalf("subRequests[0].Cost = %v", tl.SubRequests[0].Cost)
	}
	if len(tl.SubNodes) != 3 {
		t.Fatalf("subNodes = %d, want 3（read_file / run_skill / write_file）", len(tl.SubNodes))
	}
	if tl.SubNodes[1].Cat != catSkill || tl.SubNodes[1].Name != "docx" {
		t.Fatalf("subNodes[1] = %+v, want skill node named docx", tl.SubNodes[1])
	}
	if tl.SubNodes[0].Cat != catTool || tl.SubNodes[0].Tool != "read_file" || tl.SubNodes[0].Ts == 0 {
		t.Fatalf("subNodes[0] = %+v, want tool node read_file with ts", tl.SubNodes[0])
	}
	// retention 同样裁子代理请求记录。
	short := FoldSessionTimeline(entries, 1)
	if len(short.SubRequests) != 1 || short.SubRequests[0].Seq != 18 {
		t.Fatalf("retention should cut subRequests to the latest one: %+v", short.SubRequests)
	}
}

func TestInsightsSessionScopeCountsSubagents(t *testing.T) {
	entries := subagentEntries()
	now := time.Unix(1_750_000_000, 0)
	session := func(tl ContextTimeline) ContextInsights {
		return BuildInsights(InsightsAll, now, []InsightsSessionFold{{Path: "s1", ModTime: 1, Timeline: tl}})
	}
	full := session(FoldSessionTimeline(entries, RetainAllRequests))
	// 主代理 (1000+50)+(2000+80)；子代理 (7000+500)+(12000+9000)+(22000+100)。
	if full.Kpi.Requests != 5 {
		t.Fatalf("kpi requests = %d, want 5（主 2 + 子 3）", full.Kpi.Requests)
	}
	if want := int64(1050 + 2080 + 7500 + 21000 + 22100); full.Kpi.Tokens != want {
		t.Fatalf("kpi tokens = %d, want %d", full.Kpi.Tokens, want)
	}
	mainCost := (900*0.5+100*2+50*8)/1e6 + (1600*0.5+400*2+80*8)/1e6
	subCost := (7000*2+500*8)/1e6 + (12000*2+9000*8)/1e6 + (1120*2+100*8)/1e6
	if d := full.Kpi.Cost - (mainCost + subCost); d > 1e-9 || d < -1e-9 {
		t.Fatalf("kpi cost = %v, want %v（主 %v + 子 %v）", full.Kpi.Cost, mainCost+subCost, mainCost, subCost)
	}
	// 命中率=全部请求的命中/（命中+未命中）加权和（分母是输入 token，不含输出）。
	wantHit := float64(900+1600+10880) * 100 / float64(1000+2000+7000+12000+12000)
	if full.Kpi.CacheHitPercent != wantHit {
		t.Fatalf("kpi cacheHitPercent = %v, want %v", full.Kpi.CacheHitPercent, wantHit)
	}
	if len(full.Sessions) != 1 || full.Sessions[0].Requests != 5 || full.Sessions[0].CacheHitPercent != wantHit {
		t.Fatalf("session card = %+v, want requests 5 and range-based hit %v", full.Sessions, wantHit)
	}
	// 工具统计含子代理行：KPI 计数、逐日归因、Top 行三处同一口径。
	if full.Kpi.ToolCalls != 3 || full.Kpi.Skills != 1 {
		t.Fatalf("kpi toolCalls/skills = %d / %d, want 3 / 1", full.Kpi.ToolCalls, full.Kpi.Skills)
	}
	if len(full.Days) != 1 || full.Days[0].ToolCalls != 3 || full.Days[0].Skills != 1 {
		t.Fatalf("days = %+v, want one day with 3 tool calls and 1 skill", full.Days)
	}
	names := map[string]int{}
	for _, row := range full.Tools {
		names[row.Name] = row.Count
	}
	if names["read_file"] != 1 || names["write_file"] != 1 || names["task"] != 1 {
		t.Fatalf("tools top = %+v, want read_file/write_file/task 各 1", full.Tools)
	}
	if len(full.Skills) != 1 || full.Skills[0].Name != "docx" {
		t.Fatalf("skills top = %+v, want docx", full.Skills)
	}
	tools := strings.Join(full.Sessions[0].Tools, ",")
	if !strings.Contains(tools, "read_file") || !strings.Contains(tools, "task") {
		t.Fatalf("session tools = %q, want both parent and subagent tools", tools)
	}

	// 误把视图形态喂给洞察 = 少算：这是 FoldSessionTimeline 存在的理由，
	// 钉住两者差值正好是子代理那部分。
	view := session(FoldTimeline(entries, 0, RetainAllRequests))
	if view.Kpi.Requests != 2 || view.Kpi.Tokens != 1050+2080 {
		t.Fatalf("view-form insights = requests %d tokens %d, want 2 / 3130", view.Kpi.Requests, view.Kpi.Tokens)
	}
	if d := view.Kpi.Cost - mainCost; d > 1e-9 || d < -1e-9 {
		t.Fatalf("view-form insights cost = %v, want parent-only %v", view.Kpi.Cost, mainCost)
	}
	if full.Kpi.Tokens-view.Kpi.Tokens != 7500+21000+22100 {
		t.Fatalf("subagent share = %d, want 50600", full.Kpi.Tokens-view.Kpi.Tokens)
	}
}
