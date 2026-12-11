package contextview

import (
	"encoding/json"
	"math"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
)

// ─── 成员时间线（子代理 head）：transcript 消息 + 成员自己的用量行 ───────────

// usageRowOf 走真实写入器（session.EntryFromEvent）把一条用量事件落成父日志行：
// 夹具不手写键名（2026-12-11 真实数据走查的教训——手写夹具与真实落盘形状漂移）。
func usageRowOf(seq int64, e event.Event) session.LogEntry {
	entry, err := session.EntryFromEvent(e, 1700000000+seq)
	if err != nil {
		panic(err)
	}
	return session.LogEntry{Seq: seq, Ts: entry.Ts, Kind: entry.Kind, Payload: entry.Payload}
}

// memberUsageEvent 是子代理 runner 报的用量事件经 subSinkFor 落进父日志的形状
// （2026-12-11 起）：source=subagent + ref/parentId 成员标识 + provider/model/window
// 归因盖戳。pricing 为 nil = 提供方没配单价。
func memberUsageEvent(ref string, u provider.Usage, pricing *provider.Pricing) event.Event {
	return event.Event{
		Kind: event.Usage, Usage: &u, UsageSource: event.UsageSourceSubagent, Turn: 1,
		ParentToolID: "call_p1", SubagentRef: ref,
		UsageProvider: "glm", UsageModel: "glm-5.3-flash", UsageWindow: 200000,
		Pricing: pricing,
	}
}

// memberUsageRow 造一条带单价成员的用量行（会话累计 = 本行）。
func memberUsageRow(seq int64, ref string, prompt, completion, hit int64) session.LogEntry {
	return usageRowOf(seq, memberUsageEvent(ref, provider.Usage{
		PromptTokens: int(prompt), CompletionTokens: int(completion), TotalTokens: int(prompt + completion),
		CacheHitTokens: int(hit), CacheMissTokens: int(prompt - hit),
		SessionCacheHitTokens: int(hit), SessionCacheMissTokens: int(prompt - hit),
	}, &provider.Pricing{Input: 2, Output: 8, CacheHit: 0.5, Currency: "CNY"}))
}

// unclaimedUsageRow 造一条旧日志（2026-12-11 前）的子代理用量行：只有
// source=subagent 与 token，没有成员标识。
func unclaimedUsageRow(seq int64, prompt int64) session.LogEntry {
	return usageRowOf(seq, event.Event{
		Kind: event.Usage, Usage: &provider.Usage{PromptTokens: int(prompt), CompletionTokens: 100, TotalTokens: int(prompt) + 100, CacheMissTokens: int(prompt)},
		UsageSource: event.UsageSourceSubagent, Turn: 1,
	})
}

const (
	memberSystemSeed = "你是被父代理委派任务的通用智能体，任务消息自包含，你看不到父会话上下文。"
	memberUserSeed   = "修订第77章，只做文字层修订，不改剧情设定人物事实。"
)

func memberTranscript() []provider.Message {
	// 篇幅按真实量级造（系统提示/章节正文数千字）：构成的等比缩放有 [0.25, 4]
	// 的钳位，太短的夹具验不出「分类合计≈真实 prompt」。
	return []provider.Message{
		{Role: provider.RoleSystem, Content: strings.Repeat(memberSystemSeed, 120)},
		{Role: provider.RoleUser, Content: memberUserSeed + strings.Repeat("保持原有对话排版形态。", 60)},
		{Role: provider.RoleAssistant, ReasoningContent: "先读原文", ToolCalls: []provider.ToolCall{
			{ID: "c1", Name: "wenxue_chapter_read", Arguments: `{"path":"章节/077.md"}`},
		}},
		{Role: provider.RoleTool, ToolCallID: "c1", Name: "wenxue_chapter_read", Content: strings.Repeat("第七十七章 陈兵\n初平十六年九月廿九，冬闭前最后一旬，幽州的边报到京。", 60)},
		{Role: provider.RoleAssistant, ToolCalls: []provider.ToolCall{
			{ID: "c2", Name: "wenxue_chapter_write", Arguments: `{"path":"章节/077.md","content":"……"}`},
		}},
		{Role: provider.RoleTool, ToolCallID: "c2", Name: "wenxue_chapter_write", Content: "ok"},
		{Role: provider.RoleAssistant, Content: "第77章已修订完成。"},
	}
}

func kindsOf(entries []session.LogEntry) string {
	parts := make([]string, 0, len(entries))
	for _, e := range entries {
		parts = append(parts, e.Kind)
	}
	return strings.Join(parts, " ")
}

// memberToolsFixture 是成员发送面的工具清单（父请求头 tools 里属于该成员的部分）。
func memberToolsFixture() []MemberTool {
	return []MemberTool{
		{Name: "wenxue_chapter_read", Schema: `{"name":"wenxue_chapter_read","description":"读取章节正文","parameters":{"type":"object","properties":{"path":{"type":"string"}},"required":["path"]}}`},
		{Name: "wenxue_chapter_write", Schema: `{"name":"wenxue_chapter_write","description":"写入章节正文","parameters":{"type":"object","properties":{"path":{"type":"string"},"content":{"type":"string"}},"required":["path","content"]}}`},
	}
}

func toolNamesOf(tl *ContextTimeline) string {
	for _, n := range tl.Nodes {
		if n.Cat == catTools {
			return n.Text
		}
	}
	return ""
}

func TestSubagentUsageByRefClaimsOnlyStampedRows(t *testing.T) {
	entries := []session.LogEntry{
		entry(1, "usage", map[string]any{"promptTokens": 9000, "source": "executor", "turn": 1}),
		memberUsageRow(2, "sa_a", 7000, 500, 0),
		unclaimedUsageRow(3, 8000),
		memberUsageRow(4, "sa_b", 9000, 100, 0),
		memberUsageRow(5, "sa_a", 12000, 9000, 0),
		entry(6, "tool_result", map[string]any{"id": "call_p1/c1", "name": "read_file", "output": "x", "ref": "sa_a"}),
	}
	byRef := SubagentUsageByRef(entries)
	if len(byRef) != 2 || len(byRef["sa_a"]) != 2 || len(byRef["sa_b"]) != 1 {
		t.Fatalf("byRef = %v, want sa_a×2 + sa_b×1（旧日志行不认领）", map[string]int{"sa_a": len(byRef["sa_a"]), "sa_b": len(byRef["sa_b"]), "other": len(byRef)})
	}
	if byRef["sa_a"][0].Seq != 2 || byRef["sa_a"][1].Seq != 5 {
		t.Fatalf("sa_a rows must keep log order: seq %d, %d", byRef["sa_a"][0].Seq, byRef["sa_a"][1].Seq)
	}
}

// 根修回归（2026-12-11）：真实 transcript 是消息格式，此前按事件日志直接读——
// 折出来 0 节点 0 请求。投影后成员 head 必须是「和主会话同一形状」的时间线：
// 每个请求带真实 token/费用，构成为该步快照，厂商/模型/窗口取用量行盖戳。
func TestSubagentEntriesFoldMemberTimeline(t *testing.T) {
	usage := []session.LogEntry{
		memberUsageRow(100, "sa_a", 5000, 300, 0),
		memberUsageRow(160, "sa_a", 5600, 11000, 3000),
		memberUsageRow(240, "sa_a", 6000, 200, 3300),
	}
	usage[0].Ts, usage[1].Ts, usage[2].Ts = 1700000100, 1700000160, 1700000240
	entries := SubagentEntries(memberTranscript(), usage, memberToolsFixture())

	// 运行期事件序：每步 header → assistant → tool_result… → usage；序号连续。
	want := "turn_started user_message request_header assistant_message tool_result usage " +
		"request_header assistant_message tool_result usage request_header assistant_message usage turn_done"
	if got := kindsOf(entries); got != want {
		t.Fatalf("kinds =\n  %s\nwant\n  %s", got, want)
	}
	for i, e := range entries {
		if e.Seq != int64(i+1) {
			t.Fatalf("seq must be contiguous: entry %d has seq %d", i, e.Seq)
		}
	}
	// 用量行落进成员时间线时去掉 source=subagent：对成员而言它是自己的请求。
	for _, e := range entries {
		if e.Kind == "usage" && strings.Contains(string(e.Payload), `"source"`) {
			t.Fatalf("member usage row must not keep the subagent source tag: %s", e.Payload)
		}
	}

	tl := FoldTimeline(entries, 0, 0)
	if len(tl.Requests) != 3 || tl.Stats.Steps != 3 {
		t.Fatalf("requests/steps = %d/%d, want 3/3", len(tl.Requests), tl.Stats.Steps)
	}
	for i, want := range []int64{5000, 5600, 6000} {
		r := tl.Requests[i]
		if r.PromptTokens != want || r.Estimated {
			t.Fatalf("request %d = prompt %d estimated=%v, want %d real", i, r.PromptTokens, r.Estimated, want)
		}
		// 构成按该步真实 prompt 等比缩放：分类合计≈真实 prompt（逐类取整只差几个 token）。
		if d := r.Category.Total() - want; d > 10 || d < -10 {
			t.Fatalf("request %d category total = %d, want ≈ scaled to %d", i, r.Category.Total(), want)
		}
		if r.Step != i+1 || r.Turn != 1 {
			t.Fatalf("request %d turn/step = %d/%d, want 1/%d", i, r.Turn, r.Step, i+1)
		}
	}
	// 快照点：首个请求还没看到任何工具结果；其后每步才把上一步的工具结果算进来。
	if tl.Requests[0].Category.Tool != 0 || tl.Requests[1].Category.Tool == 0 {
		t.Fatalf("category snapshots wrong: req0.tool=%d req1.tool=%d", tl.Requests[0].Category.Tool, tl.Requests[1].Category.Tool)
	}
	// 响应序号=该步 assistant 行（上游按它取本步请求头与之前的 surface）。
	if tl.Requests[0].ResponseSeq != 4 || tl.Requests[1].ResponseSeq != 8 || tl.Requests[2].ResponseSeq != 12 {
		t.Fatalf("responseSeq = %d/%d/%d, want 4/8/12", tl.Requests[0].ResponseSeq, tl.Requests[1].ResponseSeq, tl.Requests[2].ResponseSeq)
	}
	// 厂商/模型/窗口来自用量行盖戳（成员没有自己的 request_header 行）。
	if tl.Provider != "glm" || tl.Model != "glm-5.3-flash" || tl.Window != 200000 {
		t.Fatalf("provider/model/window = %q/%q/%d, want glm/glm-5.3-flash/200000", tl.Provider, tl.Model, tl.Window)
	}
	if tl.Requests[1].Provider != "glm" || tl.Requests[1].Model != "glm-5.3-flash" {
		t.Fatalf("request provider/model must carry the stamp: %+v", tl.Requests[1])
	}
	// 费用/单价/命中率：成员自己的账（上游统计卡「子 Agent」格的数据源）。
	wantCost := (0*0.5 + 5000*2 + 300*8 +
		3000*0.5 + 2600*2 + 11000*8 +
		3300*0.5 + 2700*2 + 200*8) / 1e6
	if d := tl.Stats.CostEstimate - wantCost; d > 1e-12 || d < -1e-12 {
		t.Fatalf("costEstimate = %v, want %v", tl.Stats.CostEstimate, wantCost)
	}
	if tl.Rate == nil || tl.Rate.InputPer1M != 2 || tl.Rate.OutputPer1M != 8 || tl.Rate.CacheHitPer1M != 0.5 {
		t.Fatalf("rate = %+v, want 2/8/0.5", tl.Rate)
	}
	if got := tl.Stats.CacheHitPercent; got < 54.9 || got > 55.1 {
		t.Fatalf("cacheHitPercent = %v, want 55（成员会话累计 3300/6000）", got)
	}
	// 节点：system（首次）+ user + 3 assistant + 2 tool；当前构成非空。
	cats := map[string]int{}
	for _, n := range tl.Nodes {
		cats[n.Cat]++
	}
	if cats[catSystem] != 1 || cats[catUser] != 1 || cats[catAssistant] != 3 || cats[catTool] != 2 {
		t.Fatalf("node categories = %v, want system1 user1 assistant3 tool2", cats)
	}
	if tl.Current.System == 0 || tl.Current.User == 0 || tl.Current.Assistant == 0 || tl.Current.Tool == 0 {
		t.Fatalf("current composition must be non-empty: %+v", tl.Current)
	}
	if tl.Stats.ToolCalls != 2 {
		t.Fatalf("toolCalls = %d, want 2", tl.Stats.ToolCalls)
	}
	// 时间：节点/请求带真实时间（用量行时间戳）；无法支撑的指标留零不伪造。
	if tl.Requests[2].Ts != 1700000240 || tl.Nodes[len(tl.Nodes)-1].Ts != 1700000240 {
		t.Fatalf("member rows must carry the usage timestamps: req.ts=%d lastNode.ts=%d", tl.Requests[2].Ts, tl.Nodes[len(tl.Nodes)-1].Ts)
	}
	if tl.Requests[0].ActiveMs != 0 {
		t.Fatalf("activeMs is unknown for member requests (no header timestamp), got %d", tl.Requests[0].ActiveMs)
	}
	if tl.Timing == nil || tl.Timing.Calls != 3 || tl.Timing.WallMs != 140000 || tl.Timing.TTFTMs != 0 {
		t.Fatalf("timing = %+v, want calls=3 wall=140000ms ttft=0", tl.Timing)
	}
	// 发送面工具清单（transcript 里没有，取自父请求头）：折成一条 tools 节点、计入
	// 当前构成与每步的构成——不带它，成员的占用率会低报一大半。
	wantTools := estimateTokens(memberToolsFixture()[0].Schema) + estimateTokens(memberToolsFixture()[1].Schema)
	if names := toolNamesOf(&tl); names != "wenxue_chapter_read · wenxue_chapter_write" {
		t.Fatalf("tools node = %q, want 两个工具名", names)
	}
	if tl.Current.Tools != wantTools || tl.Requests[0].Category.Tools <= 0 || tl.Requests[2].Category.Tools <= 0 {
		t.Fatalf("tools tokens: current=%d req0=%d req2=%d, want current=%d 且每步都计入",
			tl.Current.Tools, tl.Requests[0].Category.Tools, tl.Requests[2].Category.Tools, wantTools)
	}
	// 工具在构成里的占比按真实比例落进请求（逐类等比缩放不改变占比）。
	surface0 := estimateTokens(strings.Repeat(memberSystemSeed, 120)) +
		estimateTokens(memberUserSeed+strings.Repeat("保持原有对话排版形态。", 60)) + wantTools
	wantShare := float64(wantTools) / float64(surface0)
	if got := float64(tl.Requests[0].Category.Tools) / float64(tl.Requests[0].Category.Total()); math.Abs(got-wantShare) > 0.01 {
		t.Fatalf("首请求的工具占比 = %.3f, want %.3f（与发送面一致）", got, wantShare)
	}
	bare := FoldTimeline(SubagentEntries(memberTranscript(), usage, nil), 0, 0)
	if bare.Current.Tools != 0 || toolNamesOf(&bare) != "" {
		t.Fatalf("不带工具清单时不得造工具: current.tools=%d node=%q", bare.Current.Tools, toolNamesOf(&bare))
	}
	if bare.Current.Total() >= tl.Current.Total() {
		t.Fatalf("带工具清单的当前构成应更大: bare=%d withTools=%d", bare.Current.Total(), tl.Current.Total())
	}
}

// 成员 head 与成员会话分页同源：请求序号能取回该步的会话记录，系统提示词
// 读取键（请求头序号 − 1）落在请求头的前一行。
func TestSubagentEntriesConversationPageAligned(t *testing.T) {
	usage := []session.LogEntry{memberUsageRow(100, "sa_a", 9000, 300, 0), memberUsageRow(160, "sa_a", 26000, 200, 13800)}
	entries := SubagentEntries(memberTranscript()[:6], usage, nil)
	tl := FoldTimeline(entries, 0, 0)
	if len(tl.Requests) != 2 {
		t.Fatalf("requests = %d, want 2", len(tl.Requests))
	}
	jsonOfRecords := func(page ConversationPage) string {
		b, _ := json.Marshal(page.Records)
		return string(b)
	}
	// 步详情：按请求的响应序号回读，拿到该步的 assistant 消息（含工具调用块）。
	step := jsonOfRecords(ConversationPageFor(entries, tl.Requests[1].ResponseSeq))
	if !strings.Contains(step, "assistant/message") || !strings.Contains(step, "wenxue_chapter_write") {
		t.Fatalf("step page must return that step's assistant message with its tool call: %s", step)
	}
	// 系统提示词读取键=请求头序号 − 1：落在请求头的前一行（上一条用量行）。
	systemKey := tl.Requests[1].ResponseSeq - 2
	system := jsonOfRecords(ConversationPageFor(entries, systemKey))
	if !strings.Contains(system, "system/message") || !strings.Contains(system, "通用智能体") {
		t.Fatalf("system prompt must be readable at header seq − 1 (%d): %s", systemKey, system)
	}
	// 工具结果节点按自己的序号回读，取回 tool/result 记录（带调用 id 与工具名）。
	tool := jsonOfRecords(ConversationPageFor(entries, tl.Nodes[len(tl.Nodes)-1].Seq))
	if !strings.Contains(tool, "tool/result") || !strings.Contains(tool, `"toolCallId":"c2"`) {
		t.Fatalf("tool result node must page to its own record: %s", tool)
	}
}

// 尾部配对：用量行多于 assistant 消息时，多出的**更早**行（压缩/续跑后头部
// 消息已不在 transcript）落成无节点的步骤；在途请求（用量行先于 transcript
// 快照落盘）同样收在末尾。token/费用不丢。
func TestSubagentEntriesPairsFromTheTail(t *testing.T) {
	usage := []session.LogEntry{
		memberUsageRow(50, "sa_a", 5000, 100, 0),
		memberUsageRow(60, "sa_a", 6000, 100, 0),
		memberUsageRow(100, "sa_a", 9000, 300, 0),
		memberUsageRow(160, "sa_a", 14000, 11000, 8000),
	}
	// transcript 只剩后两条 assistant（前两条被压缩改写掉），另有一条在途请求。
	msgs := memberTranscript()[3:] // tool, assistant(write), tool, assistant(final)
	entries := SubagentEntries(msgs, usage, nil)
	tl := FoldTimeline(entries, 0, 0)
	if len(tl.Requests) != 4 {
		t.Fatalf("requests = %d, want 4（每条用量行都是一次请求）", len(tl.Requests))
	}
	// 更早的两条：没有自己的响应节点。
	if tl.Requests[0].ResponseSeq != 0 || tl.Requests[1].ResponseSeq != 0 {
		t.Fatalf("early rows must be node-less steps, got responseSeq %d/%d", tl.Requests[0].ResponseSeq, tl.Requests[1].ResponseSeq)
	}
	// 尾部两条各配一条 assistant（从尾向前：最后一条用量 ↔ 最后一条 assistant）。
	if tl.Requests[3].ResponseSeq == 0 || tl.Requests[2].ResponseSeq == 0 || tl.Requests[2].ResponseSeq >= tl.Requests[3].ResponseSeq {
		t.Fatalf("tail rows must pair with the surviving assistants in order: %d then %d", tl.Requests[2].ResponseSeq, tl.Requests[3].ResponseSeq)
	}
	var sum int64
	for _, r := range tl.Requests {
		sum += r.PromptTokens
	}
	if sum != 5000+6000+9000+14000 {
		t.Fatalf("member prompt tokens = %d, want 34000（一条不丢）", sum)
	}
	if tl.Requests[0].Ts > tl.Requests[1].Ts || tl.Requests[1].Ts > tl.Requests[2].Ts {
		t.Fatal("member requests must stay in time order")
	}
}

// 提供方没配单价——真实 GLM 日志就是这种形状（usage 行只有 token 与 source/turn，
// 没有价格键；零值 token 省略）：成员 head 的请求与 token 是真的，费用与单价不
// 伪造。（2026-12-11 真实数据走查抓到过：夹具手写了价格键，真实日志里没有。）
func TestSubagentEntriesUnpricedRows(t *testing.T) {
	row := func(seq, prompt, completion, hit, sessHit, sessMiss int64) session.LogEntry {
		return usageRowOf(seq, memberUsageEvent("sa_a", provider.Usage{
			PromptTokens: int(prompt), CompletionTokens: int(completion), TotalTokens: int(prompt + completion),
			CacheHitTokens: int(hit), CacheMissTokens: int(prompt - hit),
			SessionCacheHitTokens: int(sessHit), SessionCacheMissTokens: int(sessMiss),
		}, nil))
	}
	usage := []session.LogEntry{
		row(100, 7695, 126, 7040, 7040, 655),
		row(160, 11902, 18544, 0, 7040, 11557),
		row(240, 30873, 1223, 0, 7040, 42430),
	}
	for _, e := range usage {
		if p := string(e.Payload); strings.Contains(p, "cacheHitPrice") || strings.Contains(p, `"input"`) || strings.Contains(p, `"currency"`) {
			t.Fatalf("没配单价的用量行不应有价格键: %s", p)
		}
	}
	if !strings.Contains(string(usage[0].Payload), `"cacheHitTokens":7040`) || strings.Contains(string(usage[1].Payload), "cacheHitTokens") {
		t.Fatalf("零值 token 应省略、非零保留: %s | %s", usage[0].Payload, usage[1].Payload)
	}

	tl := FoldTimeline(SubagentEntries(memberTranscript(), usage, nil), 0, 0)
	if len(tl.Requests) != 3 {
		t.Fatalf("requests = %d, want 3", len(tl.Requests))
	}
	for i, want := range [][3]int64{{7695, 7040, 126}, {11902, 0, 18544}, {30873, 0, 1223}} {
		r := tl.Requests[i]
		if r.Estimated || r.PromptTokens != want[0] || r.CacheHitTokens != want[1] || r.OutputTokens != want[2] || r.Cost != 0 {
			t.Fatalf("request %d = prompt %d hit %d out %d estimated=%v cost=%v, want %v 真实用量 / 零费用",
				i, r.PromptTokens, r.CacheHitTokens, r.OutputTokens, r.Estimated, r.Cost, want)
		}
	}
	if tl.Stats.CostEstimate != 0 || tl.Rate != nil {
		t.Fatalf("没配单价不得造费用/单价: cost=%v rate=%+v", tl.Stats.CostEstimate, tl.Rate)
	}
	// 命中率取末行盖戳的会话累计（7040 / 49470）。
	if got := tl.Stats.CacheHitPercent; got < 14.2 || got > 14.3 {
		t.Fatalf("cacheHitPercent = %v, want ≈14.2", got)
	}
	// 归因盖戳与单价无关：厂商 / 模型 / 窗口照样有。
	if tl.Provider != "glm" || tl.Model != "glm-5.3-flash" || tl.Window != 200000 {
		t.Fatalf("provider/model/window = %q/%q/%d, want glm/glm-5.3-flash/200000", tl.Provider, tl.Model, tl.Window)
	}
}

// 没有可认领的用量行（2026-12-11 前的旧日志）：沿用既有投影——节点照出，
// 请求在回合末按估算关闭（诚实标注 estimated）。
func TestSubagentEntriesWithoutUsageFallsBackToEstimate(t *testing.T) {
	entries := SubagentEntries(memberTranscript(), nil, nil)
	tl := FoldTimeline(entries, 0, 0)
	if len(tl.Nodes) == 0 {
		t.Fatal("nodes must still fold from the message-format transcript")
	}
	if len(tl.Requests) != 1 || !tl.Requests[0].Estimated {
		t.Fatalf("requests = %+v, want one estimated request", tl.Requests)
	}
	if tl.Stats.CostEstimate != 0 || tl.Rate != nil {
		t.Fatalf("no usage rows must mean no fabricated cost/rate: %v %+v", tl.Stats.CostEstimate, tl.Rate)
	}
}

// 真实盖戳形状（2026-12-11 本机 GLM 桥实测）：provider.Name()=="gaea"，提供方条目
// 没配 model → usage 行没有 model 键。成员 head 照样成立：厂商/窗口取盖戳，模型
// 留空，不造模型切换事件。
func TestSubagentEntriesStampWithoutModel(t *testing.T) {
	row := func(seq int64) session.LogEntry {
		e := memberUsageEvent("sa_a", provider.Usage{PromptTokens: 7695, CompletionTokens: 126, TotalTokens: 7821,
			CacheHitTokens: 7040, CacheMissTokens: 655}, nil)
		e.UsageProvider, e.UsageModel, e.UsageWindow = "gaea", "", 1_000_000
		return usageRowOf(seq, e)
	}
	first := row(100)
	if p := string(first.Payload); strings.Contains(p, `"model"`) || !strings.Contains(p, `"provider":"gaea"`) {
		t.Fatalf("盖戳形状 = %s, want provider=gaea 且无 model 键", p)
	}
	tl := FoldTimeline(SubagentEntries(memberTranscript(), []session.LogEntry{first, row(160), row(240)}, nil), 0, 0)
	if tl.Provider != "gaea" || tl.Model != "" || tl.Window != 1_000_000 {
		t.Fatalf("provider/model/window = %q/%q/%d, want gaea/\"\"/1000000", tl.Provider, tl.Model, tl.Window)
	}
	if len(tl.Requests) != 3 || len(tl.Events) != 0 {
		t.Fatalf("requests=%d events=%d, want 3/0（厂商没变不造切换事件）", len(tl.Requests), len(tl.Events))
	}
}
