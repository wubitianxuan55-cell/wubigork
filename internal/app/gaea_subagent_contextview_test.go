package app

import (
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"

	gaeaAgent "github.com/gaea/gaea/internal/gaea/agent"
	"github.com/gaea/gaea/internal/gaea/agent/session"
	"github.com/gaea/gaea/internal/gaea/contextview"
	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
)

func writeJSONLines(t *testing.T, path string, lines []string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o644); err != nil {
		t.Fatal(err)
	}
}

// 子代理 transcript 的真实落盘形状：每行一条 provider.Message（role/content），
// 不是事件日志。（2026-12-11 前这个夹具写成了事件格式——真实数据折出来是
// 空的，测试却一直绿。）
func transcriptLines() []string {
	return []string{
		`{"role":"system","content":"你是被父代理委派任务的通用智能体，任务消息自包含。"}`,
		`{"role":"user","content":"修订第77章，只做文字层修订。"}`,
		`{"role":"assistant","reasoning_content":"先读原文","tool_calls":[{"id":"c1","name":"wenxue_chapter_read","arguments":"{\"path\":\"章节/077.md\"}"}]}`,
		`{"role":"tool","tool_call_id":"c1","name":"wenxue_chapter_read","content":"第七十七章正文"}`,
		`{"role":"assistant","content":"第77章已修订完成。"}`,
	}
}

// writeEventLog 走真实写入器落父会话事件日志：payload 由 session.EntryFromEvent
// 出、行由 LogWriter 出——与运行期落盘同一函数，夹具不手写键名（真实 usage 行
// 只有 token 与 source/turn；带价格的提供方多四个价格键；2026-12-11 起子代理行
// 多成员标识与归因盖戳）。
func writeEventLog(t *testing.T, dir, name string, events []event.Event) string {
	t.Helper()
	sessionPath := filepath.Join(dir, name+".jsonl")
	w, err := session.OpenLog(session.LogPathFor(sessionPath), "", "work")
	if err != nil {
		t.Fatal(err)
	}
	defer w.Close()
	for i, e := range events {
		entry, err := session.EntryFromEvent(e, 1700000000+int64(i))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.AppendRaw(entry.Kind, entry.Payload); err != nil {
			t.Fatal(err)
		}
	}
	return sessionPath
}

func usageTokens(prompt, completion, hit int) *provider.Usage {
	return &provider.Usage{PromptTokens: prompt, CompletionTokens: completion, TotalTokens: prompt + completion,
		CacheHitTokens: hit, CacheMissTokens: prompt - hit}
}

// memberUsage 是子代理 runner 报用量事件的形状：经 subSinkFor 盖成员标识，带
// 归因盖戳；pricing 为 nil = 提供方没配单价。
func memberUsage(u *provider.Usage, parentID, ref string, pricing *provider.Pricing) event.Event {
	return event.Event{
		Kind: event.Usage, Usage: u, UsageSource: event.UsageSourceSubagent, Turn: 1,
		ParentToolID: parentID, SubagentRef: ref,
		UsageProvider: "glm", UsageModel: "glm-5.3-flash", UsageWindow: 200000,
		Pricing: pricing,
	}
}

var memberPricing = &provider.Pricing{Input: 2, Output: 8, CacheHit: 0.5, Currency: "CNY"}

// parentHeader 是主代理请求头事件的形状（落日志 request_header 行）：系统提示 +
// 发送面工具 schema。成员 head 的工具清单从这类行取。
func parentHeader(names ...string) event.Event {
	h := event.RequestHeaderInfo{System: "主代理系统提示", Window: 200000, Provider: "glm", Model: "glm-5.3-flash"}
	for _, n := range names {
		h.Tools = append(h.Tools, event.ToolSchemaInfo{Name: n,
			Schema: `{"name":"` + n + `","description":"工具 ` + n + ` 的说明文字","parameters":{"type":"object","properties":{"path":{"type":"string"}},"required":["path"]}}`})
	}
	return event.Event{Kind: event.RequestHeader, Header: h}
}

// writeMeta 落成员元数据侧车（这里只关心执行面白名单 toolScope）。
func writeMeta(t *testing.T, path, toolScope string) {
	t.Helper()
	writeJSONLines(t, path, []string{`{"toolScope":[` + toolScope + `]}`})
}

func toolNodeText(tl contextview.ContextTimeline) string {
	for _, n := range tl.Nodes {
		if n.Cat == "tools" {
			return n.Text
		}
	}
	return ""
}

// GaeaSubagentContextView 绑定：合法 sa_ ref → 子代理 transcript（消息格式）
// 折叠为上下文快照，并在父日志里认领自己的用量行（请求/费用/厂商模型/窗口）
// 与发送面工具清单；没配单价的成员 token 真、费用不伪造；旧日志（用量行无
// 标识）只剩节点与估算请求；transcript 缺失 → 空快照；非法 ref 报错。
func TestGaeaSubagentContextView(t *testing.T) {
	dir := filepath.Join(t.TempDir(), ".gaea", "sessions", "work")
	refA := "sa_20261211_100000_0000000001_a1a1a1a1"
	refB := "sa_20261211_100000_0000000002_b2b2b2b2"
	refLegacy := "sa_20261211_100000_0000000003_c3c3c3c3"
	refFree := "sa_20261211_100000_0000000004_d4d4d4d4"
	for _, r := range []string{refA, refB, refLegacy, refFree} {
		if !gaeaAgent.ValidRunRef(r) {
			t.Fatalf("测试 ref 应通过 ValidRunRef：%q", r)
		}
	}
	sessionPath := writeEventLog(t, dir, "s1", []event.Event{
		parentHeader("wenxue_chapter_read", "wenxue_chapter_write", "bash"),
		{Kind: event.Usage, Usage: usageTokens(9000, 100, 0), UsageSource: event.UsageSourceExecutor, Turn: 1},
		memberUsage(usageTokens(5000, 100, 0), "call_p1", refA, memberPricing),
		memberUsage(usageTokens(7000, 100, 0), "call_p2", refB, memberPricing),
		// 旧日志的子代理行：只有 source=subagent，没有成员标识——谁也不认领。
		{Kind: event.Usage, Usage: usageTokens(8000, 100, 0), UsageSource: event.UsageSourceSubagent, Turn: 1},
		memberUsage(usageTokens(6000, 100, 0), "call_p1", refA, memberPricing),
		// 主代理后来的请求换了工具面：refA 已经跑完，它的发送面仍取它运行期间的那条。
		parentHeader("wenxue_chapter_read", "wenxue_chapter_write", "bash", "ocr"),
		memberUsage(usageTokens(7695, 126, 7040), "call_p4", refFree, nil),
		memberUsage(usageTokens(11902, 18544, 0), "call_p4", refFree, nil),
	})
	for _, ref := range []string{refA, refLegacy, refFree} {
		writeJSONLines(t, filepath.Join(dir, "subagents", ref+".jsonl"), transcriptLines())
	}
	writeMeta(t, filepath.Join(dir, "subagents", refA+".meta.json"), `"wenxue_chapter_read","wenxue_chapter_write","bash"`)
	// 作用域子代理：执行面白名单是父工具面的子集。
	writeMeta(t, filepath.Join(dir, "subagents", refFree+".meta.json"), `"wenxue_chapter_read","ocr"`)

	a := &App{}
	tl, err := a.GaeaSubagentContextView(sessionPath, refA)
	if err != nil {
		t.Fatalf("查询失败: %v", err)
	}
	cats := map[string]int{}
	for _, n := range tl.Nodes {
		cats[n.Cat]++
	}
	if cats["system"] != 1 || cats["user"] != 1 || cats["assistant"] != 2 || cats["tool"] != 1 {
		t.Fatalf("消息格式的 transcript 应折出节点: %v", cats)
	}
	// 只认领自己的用量行（另一成员的 7000 不算进来）。
	if len(tl.Requests) != 2 || tl.Requests[0].PromptTokens != 5000 || tl.Requests[1].PromptTokens != 6000 {
		t.Fatalf("成员请求面 = %+v, want prompt 5000 / 6000", tl.Requests)
	}
	if tl.Provider != "glm" || tl.Model != "glm-5.3-flash" || tl.Window != 200000 {
		t.Fatalf("provider/model/window = %q/%q/%d, want glm/glm-5.3-flash/200000", tl.Provider, tl.Model, tl.Window)
	}
	if math.Abs(tl.Stats.CostEstimate-0.0236) > 1e-9 || tl.Rate == nil {
		t.Fatalf("带单价的成员应有费用与单价: cost=%v rate=%+v", tl.Stats.CostEstimate, tl.Rate)
	}
	// 发送面工具清单取自父请求头（该成员运行期间的那条，不是后来换过工具面的）：
	// 折成 tools 节点、计入当前构成与逐步构成。
	if names := toolNodeText(tl); names != "wenxue_chapter_read · wenxue_chapter_write · bash" {
		t.Fatalf("refA 的 tools 节点 = %q, want 它运行期间父请求头的三个工具", names)
	}
	if tl.Current.Tools == 0 || tl.Requests[0].Category.Tools == 0 {
		t.Fatalf("成员构成应计入工具: current.tools=%d req0.tools=%d", tl.Current.Tools, tl.Requests[0].Category.Tools)
	}

	// 没配单价的提供方（用量行没有价格键）：请求与 token 是真的，费用与单价不伪造；
	// 作用域成员的工具清单按执行面白名单过滤。
	free, err := a.GaeaSubagentContextView(sessionPath, refFree)
	if err != nil {
		t.Fatalf("refFree: %v", err)
	}
	if len(free.Requests) != 2 || free.Requests[0].Estimated || free.Requests[1].Estimated {
		t.Fatalf("无单价成员也应逐请求落真实用量: %+v", free.Requests)
	}
	if free.Requests[0].PromptTokens != 7695 || free.Requests[0].CacheHitTokens != 7040 ||
		free.Requests[1].PromptTokens != 11902 || free.Requests[1].OutputTokens != 18544 {
		t.Fatalf("无单价成员的 token = %+v", free.Requests)
	}
	if free.Stats.CostEstimate != 0 || free.Rate != nil || len(free.Requests[0].Provider) == 0 {
		t.Fatalf("无单价成员不得造费用/单价，但归因照盖: cost=%v rate=%+v provider=%q", free.Stats.CostEstimate, free.Rate, free.Requests[0].Provider)
	}
	if names := toolNodeText(free); names != "wenxue_chapter_read · ocr" {
		t.Fatalf("作用域成员的 tools 节点 = %q, want 白名单内的两个工具", names)
	}
	if free.Current.Tools == 0 || free.Current.Tools >= tl.Current.Tools {
		t.Fatalf("作用域成员（2 个工具）的工具 token 应少于非作用域成员（3 个）: %d vs %d", free.Current.Tools, tl.Current.Tools)
	}

	// transcript 缺失 → 空快照（前端空态），即使日志里有它的用量行。
	empty, err := a.GaeaSubagentContextView(sessionPath, refB)
	if err != nil {
		t.Fatalf("缺失 transcript 应不报错: %v", err)
	}
	if len(empty.Nodes) != 0 || len(empty.Requests) != 0 {
		t.Fatalf("缺失 transcript 应为空快照: %+v", empty)
	}

	// 旧日志：用量行没有成员标识——节点照出，请求按回合末估算关闭，不造费用。
	legacy, err := a.GaeaSubagentContextView(sessionPath, refLegacy)
	if err != nil {
		t.Fatalf("legacy: %v", err)
	}
	if len(legacy.Nodes) == 0 || len(legacy.Requests) != 1 || !legacy.Requests[0].Estimated || legacy.Stats.CostEstimate != 0 {
		t.Fatalf("无标识用量行时应为节点 + 一条估算请求、零费用: nodes=%d requests=%+v cost=%v",
			len(legacy.Nodes), legacy.Requests, legacy.Stats.CostEstimate)
	}

	// 非法 ref → 诚实报错
	if _, err := a.GaeaSubagentContextView(sessionPath, "../escape"); err == nil {
		t.Fatal("非法 ref 应报错")
	}

	// 成员会话分页与 head 同源：按 head 里的响应序号回读，拿到该步的 assistant 消息。
	page, err := a.GaeaContextConversationPage(tl.Requests[1].ResponseSeq, refA, sessionPath)
	if err != nil {
		t.Fatalf("成员会话分页: %v", err)
	}
	b, _ := json.Marshal(page.Records)
	if !strings.Contains(string(b), "assistant/message") || !strings.Contains(string(b), "第77章已修订完成") {
		t.Fatalf("成员会话分页应与 head 的序号对齐: %s", b)
	}
}
