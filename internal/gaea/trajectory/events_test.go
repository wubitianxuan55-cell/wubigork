package trajectory

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

func mkEntry(seq int64, kind string, payload any) session.LogEntry {
	raw, err := json.Marshal(payload)
	if err != nil {
		panic(err)
	}
	return session.LogEntry{Seq: seq, Ts: 1000 + seq, Kind: kind, Payload: raw}
}

func eventsForTest(n int) []session.LogEntry {
	out := make([]session.LogEntry, 0, n)
	for i := 1; i <= n; i++ {
		out = append(out, mkEntry(int64(i), "notice", map[string]string{"text": "n"}))
	}
	return out
}

func seqsOf(p EventsPage) []int64 {
	out := make([]int64, 0, len(p.Entries))
	for _, e := range p.Entries {
		out = append(out, e.Seq)
	}
	return out
}

func equalSeqs(a, b []int64) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

// 页宽按非增量条目计：末尾一大批增量不影响窗口覆盖到的非增量条目数，
// 且增量全部带在页内（保住时序与流式正文）。
func TestPageEventsTailCountsNonDelta(t *testing.T) {
	entries := eventsForTest(10)
	for i := 1; i <= 40; i++ { // seq 11..50 全是增量
		entries = append(entries, mkEntry(int64(10+i), "reasoning", map[string]string{"text": "r"}))
	}
	page := PageEvents(entries, EventsQuery{Limit: 4})
	if !equalSeqs(seqsOf(page), []int64{7, 8, 9, 10, 11}) {
		t.Fatalf("tail page seqs = %v (want 7..10 + merged delta run at 11)", seqsOf(page))
	}
	if len(page.Entries) != 5 || page.Entries[4].Kind != "reasoning" {
		t.Fatalf("delta run should merge into one entry, got %d entries", len(page.Entries))
	}
	if !page.HasMore || page.StartIndex != 6 || page.EndIndex != 49 || page.LogEndIndex != 49 {
		t.Fatalf("page meta = %+v", page)
	}
}

// 连续同类增量合并：seq/ts 取首条，正文按序拼接，带 merged/seqEnd/tsEnd；
// 单条增量原样（payload 字节不变）。
func TestPageEventsMergesDeltaRuns(t *testing.T) {
	entries := []session.LogEntry{
		mkEntry(1, "turn_started", map[string]string{}),
		mkEntry(2, "reasoning", map[string]string{"text": "a", "reasoning": ""}),
		mkEntry(3, "reasoning", map[string]string{"text": "b", "reasoning": ""}),
		mkEntry(4, "reasoning", map[string]string{"text": "c", "reasoning": ""}),
		mkEntry(5, "text", map[string]string{"text": "x"}),
		mkEntry(6, "usage", map[string]int{"promptTokens": 1}),
	}
	page := PageEvents(entries, EventsQuery{})
	if len(page.Entries) != 4 {
		t.Fatalf("entries = %d, want 4 (turn, merged run, single text, usage)", len(page.Entries))
	}
	run := page.Entries[1]
	if run.Seq != 2 || run.Ts != 1002 || run.Kind != "reasoning" {
		t.Fatalf("merged run head = %+v", run)
	}
	var p struct {
		Text   string `json:"text"`
		Merged int    `json:"merged"`
		SeqEnd int64  `json:"seqEnd"`
		TsEnd  int64  `json:"tsEnd"`
	}
	if err := json.Unmarshal(run.Payload, &p); err != nil {
		t.Fatalf("merged payload: %v", err)
	}
	if p.Text != "abc" || p.Merged != 3 || p.SeqEnd != 4 || p.TsEnd != 1004 {
		t.Fatalf("merged payload = %+v", p)
	}
	single := page.Entries[2]
	if string(single.Payload) != `{"text":"x"}` {
		t.Fatalf("single delta must stay raw, got %s", single.Payload)
	}
	if page.EndIndex != 5 || page.StartIndex != 0 || page.LogEndIndex != 5 {
		t.Fatalf("page cursors = %d..%d of %d", page.StartIndex, page.EndIndex, page.LogEndIndex)
	}
}

// phase/steer 不传输也不计页宽。
func TestPageEventsSkipsIgnoredKinds(t *testing.T) {
	entries := []session.LogEntry{
		mkEntry(1, "turn_started", map[string]string{}),
		mkEntry(2, "phase", map[string]string{"text": "思考中"}),
		mkEntry(3, "notice", map[string]string{"text": "a"}),
		mkEntry(4, "steer", map[string]string{}),
		mkEntry(5, "phase", map[string]string{"text": "检索"}),
		mkEntry(6, "notice", map[string]string{"text": "b"}),
	}
	// 页宽 1：只有末条 notice 计入，phase/steer 原位略去。
	page := PageEvents(entries, EventsQuery{Limit: 1})
	if !equalSeqs(seqsOf(page), []int64{6}) {
		t.Fatalf("ignored kinds must not be returned: %v", seqsOf(page))
	}
	if !page.HasMore || page.StartIndex != 5 {
		t.Fatalf("page meta = %+v", page)
	}
	full := PageEvents(entries, EventsQuery{})
	if !equalSeqs(seqsOf(full), []int64{1, 3, 6}) {
		t.Fatalf("full page = %v", seqsOf(full))
	}
	if full.StartIndex != 0 || full.EndIndex != 5 {
		t.Fatalf("full page keeps raw index range: %+v", full)
	}
}

// 真实日志有重复 seq（user_message 与 turn_started 同 seq）：下标游标翻页
// 不漏条。
func TestPageEventsDuplicateSeqSurvivesPaging(t *testing.T) {
	entries := []session.LogEntry{
		mkEntry(1, "turn_started", map[string]string{}),
		mkEntry(4, "user_message", map[string]string{"content": "hi"}),
		mkEntry(4, "turn_started", map[string]string{}),
		mkEntry(5, "notice", map[string]string{"text": "a"}),
	}
	// 页首恰落在第二个 seq=4 条目上（下标 2）。
	page := PageEvents(entries, EventsQuery{Limit: 1})
	if page.StartIndex != 3 {
		t.Fatalf("start index = %d, want 3", page.StartIndex)
	}
	older := PageEvents(entries, EventsQuery{BeforeIndex: page.StartIndex, Limit: 10})
	if !equalSeqs(seqsOf(older), []int64{1, 4, 4}) || older.HasMore {
		t.Fatalf("older page must carry both seq=4 entries: %v hasMore=%v", seqsOf(older), older.HasMore)
	}
	after := PageEvents(entries, EventsQuery{AfterIndex: 2, Limit: 10})
	if !equalSeqs(seqsOf(after), []int64{4, 5}) || after.HasMore {
		t.Fatalf("after index 2 = %v hasMore=%v", seqsOf(after), after.HasMore)
	}
}

// 请求头去重：页内首条恒为完整；其后与前一条逐字节相同的 system/tools
// 换成 *Same 标记，其余字段保留；变化的部分恢复完整值并成为新的比较基准。
func TestPageEventsCompactsHeaders(t *testing.T) {
	tools := []map[string]string{{"name": "ls", "schema": "{}"}}
	header := func(system string, tools []map[string]string, provider string) session.LogEntry {
		return mkEntry(0, "request_header", map[string]any{
			"system": system, "tools": tools, "window": 1000, "provider": provider,
		})
	}
	mk := func(seq int64, base session.LogEntry) session.LogEntry {
		base.Seq = seq
		base.Ts = 1000 + seq
		return base
	}
	h1 := header("SYS-A", tools, "p1")
	h2 := header("SYS-A", tools, "p1") // 全同 → 双标记
	h3 := header("SYS-B", tools, "p1") // system 变 → system 完整、tools 仍同
	h4 := header("SYS-B", tools, "p2") // provider 变但 system/tools 同前 → 双标记
	entries := []session.LogEntry{
		mk(1, h1), mk(2, h2), mk(3, h3), mk(4, h4),
	}
	page := PageEvents(entries, EventsQuery{})
	if len(page.Entries) != 4 {
		t.Fatalf("entries = %d", len(page.Entries))
	}
	field := func(i int, key string) json.RawMessage {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(page.Entries[i].Payload, &fields); err != nil {
			t.Fatalf("payload[%d]: %v", i, err)
		}
		return fields[key]
	}
	if string(field(0, "system")) == "" || string(field(0, "tools")) == "" {
		t.Fatalf("first header must stay full: %s", page.Entries[0].Payload)
	}
	if string(field(1, "systemSame")) != "true" || string(field(1, "toolsSame")) != "true" || field(1, "system") != nil {
		t.Fatalf("second header should be compacted: %s", page.Entries[1].Payload)
	}
	if string(field(1, "provider")) != `"p1"` {
		t.Fatalf("compaction must keep other fields: %s", page.Entries[1].Payload)
	}
	if string(field(2, "system")) != `"SYS-B"` || string(field(2, "toolsSame")) != "true" {
		t.Fatalf("changed system must be full while tools stay same: %s", page.Entries[2].Payload)
	}
	if string(field(3, "systemSame")) != "true" || string(field(3, "toolsSame")) != "true" {
		t.Fatalf("fourth header should compare against third: %s", page.Entries[3].Payload)
	}
}

// 页首落在轮中间：补进来的前半轮不超过半页时向更旧对齐到轮起点；
// 超过半页保持原位（由翻页补齐）。
func TestPageEventsTailAlignsToTurnStart(t *testing.T) {
	// 轮 1：seq 1..10（1 条 turn_started + 9 条 notice）；轮 2：seq 11..30。
	entries := eventsForTest(30)
	entries[10] = mkEntry(11, "turn_started", map[string]string{})
	entries[0] = mkEntry(1, "turn_started", map[string]string{})

	// limit=12：原位下标 18（seq 19），轮 2 起点在下标 10，补 8 条 > 12/2 → 不对齐。
	page := PageEvents(entries, EventsQuery{Limit: 12})
	if page.StartIndex != 18 || !page.HasMore {
		t.Fatalf("overshoot beyond half page must keep position: %+v", page)
	}
	// 页首在第 2 个 turn_started 之后：TurnBase=2 = 所属轮的绝对轮号。
	if page.TurnBase != 2 || page.StepBase != 0 || !page.TurnOpen {
		t.Fatalf("bases for mid-turn start = %d/%d/%v, want 2/0/open", page.TurnBase, page.StepBase, page.TurnOpen)
	}
	// limit=18：原位下标 12（seq 13），补 2 条 <= 9 → 对齐到下标 10（轮头）。
	page = PageEvents(entries, EventsQuery{Limit: 18})
	if page.StartIndex != 10 || !page.HasMore || page.TurnBase != 1 || !page.TurnOpen {
		t.Fatalf("cheap overshoot must align to turn start: %+v", page)
	}
	// limit 覆盖全量：从下标 0 起，HasMore=false，基数 0/0。
	page = PageEvents(entries, EventsQuery{Limit: 100})
	if page.StartIndex != 0 || page.HasMore || page.TurnBase != 0 || page.StepBase != 0 || page.TurnOpen {
		t.Fatalf("full page = %+v", page)
	}
}

// TurnOpen：页首落在尚未 turn_done 的轮内为 true；落在轮间（上一轮已收）为 false。
func TestPageEventsTurnOpen(t *testing.T) {
	entries := []session.LogEntry{
		mkEntry(1, "turn_started", map[string]string{}),
		mkEntry(2, "notice", map[string]string{"text": "a"}),
		mkEntry(3, "turn_done", map[string]string{"err": ""}),
		mkEntry(4, "notice", map[string]string{"text": "between"}),
		mkEntry(5, "turn_started", map[string]string{}),
		mkEntry(6, "notice", map[string]string{"text": "b"}),
	}
	// 页首在下标 3（轮间）：轮 1 已收，未闭合轮不存在。
	between := PageEvents(entries, EventsQuery{Limit: 3})
	if between.StartIndex != 3 || between.TurnBase != 1 || between.TurnOpen {
		t.Fatalf("page head between turns = %+v", between)
	}
	// 页首在下标 5（轮 2 内，尚无 turn_done）。
	inside := PageEvents(entries, EventsQuery{Limit: 1})
	if inside.StartIndex != 5 || inside.TurnBase != 2 || !inside.TurnOpen {
		t.Fatalf("page head inside open turn = %+v", inside)
	}
}

// 绝对步号基数：页首在轮中间时，StepBase = 该轮内页首之前已出现的请求头数。
func TestPageEventsStepBase(t *testing.T) {
	entries := []session.LogEntry{
		mkEntry(1, "turn_started", map[string]string{}),
		mkEntry(2, "request_header", map[string]string{"provider": "a"}),
		mkEntry(3, "notice", map[string]string{"text": "x"}),
		mkEntry(4, "turn_started", map[string]string{}),
		mkEntry(5, "request_header", map[string]string{"provider": "a"}),
		mkEntry(6, "notice", map[string]string{"text": "y"}),
		mkEntry(7, "request_header", map[string]string{"provider": "a"}),
		mkEntry(8, "notice", map[string]string{"text": "z"}),
	}
	// 取末尾 1 条非增量（下标 7）：页首在轮 2 内，之前已有 2 个请求头。
	page := PageEvents(entries, EventsQuery{Limit: 1})
	if page.StartIndex != 7 {
		t.Fatalf("start index = %d, want 7", page.StartIndex)
	}
	if page.TurnBase != 2 || page.StepBase != 2 {
		t.Fatalf("bases = %d/%d, want turn 2 step 2", page.TurnBase, page.StepBase)
	}
}

// 向更旧翻页：BeforeIndex 排他；翻到日志头 HasMore=false。
func TestPageEventsBeforeIndex(t *testing.T) {
	entries := eventsForTest(10)
	page := PageEvents(entries, EventsQuery{BeforeIndex: 5, Limit: 3})
	if !equalSeqs(seqsOf(page), []int64{3, 4, 5}) || !page.HasMore {
		t.Fatalf("before index 5 = %v hasMore=%v", seqsOf(page), page.HasMore)
	}
	if page.StartIndex != 2 || page.EndIndex != 4 || page.LogEndIndex != 9 {
		t.Fatalf("older page cursors = %+v", page)
	}
	head := PageEvents(entries, EventsQuery{BeforeIndex: 2, Limit: 3})
	if !equalSeqs(seqsOf(head), []int64{1, 2}) || head.HasMore {
		t.Fatalf("before index 2 = %v hasMore=%v", seqsOf(head), head.HasMore)
	}
	// 游标越过日志长（日志被改写）：收口到日志头，不 panic。
	clamped := PageEvents(entries, EventsQuery{BeforeIndex: 999, Limit: 3})
	if !equalSeqs(seqsOf(clamped), []int64{8, 9, 10}) {
		t.Fatalf("clamped cursor = %v", seqsOf(clamped))
	}
	if page.TurnBase != 0 {
		t.Fatalf("older page must not carry tail bases: %+v", page)
	}
}

// 增量追平：取下标 >= AfterIndex 的开头一页；有效条目计满后把紧随的
// 增量/忽略条目并入，不在中间断开；HasMore 表示仍有更新条目。
func TestPageEventsAfterIndex(t *testing.T) {
	entries := eventsForTest(10)
	for i := 11; i <= 20; i++ { // 下标 10..19 增量
		entries = append(entries, mkEntry(int64(i), "text", map[string]string{"text": "d"}))
	}
	for i := 21; i <= 25; i++ { // 下标 20..24 非增量
		entries = append(entries, mkEntry(int64(i), "notice", map[string]string{"text": "n"}))
	}
	// 追平下标 8：有效条目下标 8、9 计满 limit=2，其后增量 10..19 整段并入。
	page := PageEvents(entries, EventsQuery{AfterIndex: 8, Limit: 2})
	if !equalSeqs(seqsOf(page), []int64{9, 10, 11}) {
		t.Fatalf("after 8 = %v (want 9,10,merged 11)", seqsOf(page))
	}
	if !page.HasMore || page.StartIndex != 8 || page.EndIndex != 19 {
		t.Fatalf("after page meta = %+v", page)
	}
	if page.TurnBase != 0 || page.StepBase != 0 {
		t.Fatalf("after page must not carry bases (translator state continues): %+v", page)
	}
	// 已追平日志尾：空页、HasMore=false、下标 -1。
	done := PageEvents(entries, EventsQuery{AfterIndex: 25, Limit: 50})
	if len(done.Entries) != 0 || done.HasMore || done.StartIndex != -1 || done.EndIndex != -1 || done.LogEndIndex != 24 {
		t.Fatalf("caught-up page = %+v", done)
	}
	// 页首落在增量段：有效条目计 0 也整段带回，尾页 HasMore=false。
	tailDeltas := PageEvents(entries, EventsQuery{AfterIndex: 19, Limit: 10})
	if !equalSeqs(seqsOf(tailDeltas), []int64{20, 21, 22, 23, 24, 25}) || tailDeltas.HasMore {
		t.Fatalf("after 19 = %v hasMore=%v", seqsOf(tailDeltas), tailDeltas.HasMore)
	}
	// limit 切在有效条目上、其后紧跟增量：增量整段并入，不在增量中间断开。
	one := PageEvents(entries, EventsQuery{AfterIndex: 8, Limit: 1})
	if !equalSeqs(seqsOf(one), []int64{9}) || !one.HasMore {
		t.Fatalf("after 8 limit 1 = %v hasMore=%v", seqsOf(one), one.HasMore)
	}
	// 游标越过日志长（日志被改写）：空页不 panic。
	beyond := PageEvents(entries, EventsQuery{AfterIndex: 999, Limit: 4})
	if len(beyond.Entries) != 0 || beyond.HasMore {
		t.Fatalf("beyond cursor = %+v", beyond)
	}
}

// 增量页与上一页首尾相接：页内首条请求头以页首之前最近一条请求头为去重
// 基准（运行中每一步不再白传全量工具 schema）；尾窗页首条仍恒为完整。
func TestPageEventsAfterIndexChainsHeaderDedupe(t *testing.T) {
	tools := []map[string]string{{"name": "ls", "schema": "{}"}}
	header := func(seq int64, system string, provider string) session.LogEntry {
		return mkEntry(seq, "request_header", map[string]any{
			"system": system, "tools": tools, "provider": provider,
		})
	}
	entries := []session.LogEntry{
		mkEntry(1, "turn_started", nil),
		header(2, "SYS-A", "p1"), mkEntry(3, "message", map[string]string{"text": "a"}),
		header(4, "SYS-A", "p1"), mkEntry(5, "message", map[string]string{"text": "b"}),
		header(6, "SYS-B", "p1"), mkEntry(7, "message", map[string]string{"text": "c"}),
	}
	field := func(e session.LogEntry, key string) json.RawMessage {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(e.Payload, &fields); err != nil {
			t.Fatalf("payload: %v", err)
		}
		return fields[key]
	}
	// 尾窗取全部：页内首条请求头完整、第 2 条压缩。
	tail := PageEvents(entries, EventsQuery{Limit: 50})
	if string(field(tail.Entries[1], "system")) != `"SYS-A"` {
		t.Fatalf("tail page first header must stay full: %s", tail.Entries[1].Payload)
	}
	if string(field(tail.Entries[3], "systemSame")) != "true" {
		t.Fatalf("tail page second header should be compacted: %s", tail.Entries[3].Payload)
	}
	// 增量页从下标 3 起（之前最近一条请求头是下标 2 的 SYS-A）：首条请求头压缩。
	next := PageEvents(entries, EventsQuery{AfterIndex: 3, Limit: 50})
	if !equalSeqs(seqsOf(next), []int64{4, 5, 6, 7}) {
		t.Fatalf("after 3 = %v", seqsOf(next))
	}
	if string(field(next.Entries[0], "systemSame")) != "true" || string(field(next.Entries[0], "toolsSame")) != "true" {
		t.Fatalf("chained page first header should be compacted: %s", next.Entries[0].Payload)
	}
	if string(field(next.Entries[2], "system")) != `"SYS-B"` || string(field(next.Entries[2], "toolsSame")) != "true" {
		t.Fatalf("changed system must be full: %s", next.Entries[2].Payload)
	}
	// 页首之前没有请求头（增量页从日志头起）：首条完整。
	head := PageEvents(entries, EventsQuery{AfterIndex: 1, Limit: 50})
	if string(field(head.Entries[0], "system")) != `"SYS-A"` {
		t.Fatalf("page starting before any header must stay full: %s", head.Entries[0].Payload)
	}
}

// limit 缺省与收口：<=0 用缺省，超上限收口。
func TestPageEventsLimitGuards(t *testing.T) {
	entries := eventsForTest(10)
	page := PageEvents(entries, EventsQuery{Limit: 0})
	if len(page.Entries) != 10 { // 缺省 800 > 10 条，全量返回
		t.Fatalf("default limit = %d entries", len(page.Entries))
	}
	huge := PageEvents(entries, EventsQuery{Limit: 999999})
	if len(huge.Entries) != 10 {
		t.Fatalf("capped limit = %d entries", len(huge.Entries))
	}
}

// 空日志与空页切片安全；Entries 恒非 nil（Go nil 切片会序列化成 JSON null）。
func TestPageEventsEmpty(t *testing.T) {
	page := PageEvents(nil, EventsQuery{Limit: 4})
	if len(page.Entries) != 0 || page.HasMore || page.Entries == nil || page.StartIndex != -1 {
		t.Fatalf("empty log page = %+v", page)
	}
	raw, _ := json.Marshal(page)
	if strings.Contains(string(raw), "null") {
		t.Fatalf("empty page must serialize entries as [], got %s", raw)
	}
}

// 压缩不得改写缓存里的原条目（entries 只读共享）。
func TestPageEventsDoesNotMutateInput(t *testing.T) {
	tools := []map[string]string{{"name": "ls"}}
	entries := []session.LogEntry{
		mkEntry(1, "request_header", map[string]any{"system": "S", "tools": tools}),
		mkEntry(2, "request_header", map[string]any{"system": "S", "tools": tools}),
		mkEntry(3, "reasoning", map[string]string{"text": "a"}),
		mkEntry(4, "reasoning", map[string]string{"text": "b"}),
	}
	before := make([]string, len(entries))
	for i, e := range entries {
		before[i] = string(e.Payload)
	}
	page := PageEvents(entries, EventsQuery{})
	if page.Entries[1].Kind != "request_header" || page.Entries[1].Seq != 2 {
		t.Fatalf("unexpected page: %+v", page.Entries)
	}
	for i, e := range entries {
		if string(e.Payload) != before[i] {
			t.Fatalf("input entry %d mutated: %s -> %s", i, before[i], e.Payload)
		}
	}
}
