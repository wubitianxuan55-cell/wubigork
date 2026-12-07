package trajectory

import (
	"bytes"
	"encoding/json"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// 轨迹标签的条目级数据源（上游 dsh-client-ui-trajectory 的 gaea 适配，
// 2026-12-07）：与 FoldTrajectory 的折叠投影相对，这里把会话日志按页交给
// 前端，由前端 adapter 条目级直译成上游 SessionEvent 流——折叠会丢工具
// schema/重试/流式 delta/无损文本，轨迹标签要全量。
//
// 真实语料（2026-12-07 实测 174 份日志 140 万行）决定的分页纪律：
//   - 97% 的行是流式增量（reasoning/text），单步可达数千条。页宽按「非增量
//     条目」计数，否则尾窗几乎全是增量、取不到完整的轮与步；
//   - 每个 request_header 都带全量系统提示 + 全部工具 schema（64 工具时约
//     200KB），而相邻请求头通常逐字节相同——页内去重，只传变化；
//   - 轮/步号必须是日志绝对值（页首之前的计数），翻页/增量时同一轮的编号
//     不变（前端按它派生记录身份）；
//   - 游标用日志下标而非 seq：真实日志存在重复 seq（user_message 与
//     turn_started 同 seq 落盘），按 seq 翻页会漏条。

const (
	// DefaultEventsPageLimit 是前端未指定 limit 时的页宽，按「非增量条目」计：
	// 覆盖典型会话最近几轮（实测平均每轮约 250 条非增量条目）。
	DefaultEventsPageLimit = 800
	// MaxEventsPageLimit 是单页上限：前端「加载更旧」逐级放大页宽时封顶
	// （12000 条有效条目 ≈ 典型会话 40+ 轮），也挡住误传的超大 limit。
	MaxEventsPageLimit = 12000
)

// deltaKinds 是流式增量条目：计入窗口体积但不计入页宽，页内合并。
var deltaKinds = map[string]bool{
	"reasoning":       true,
	"text":            true,
	"assistant_delta": true,
}

// ignoredKinds 是轨迹不消费的条目（phase=界面状态标签、steer=空载荷）：不传
// 输、不计页宽。
var ignoredKinds = map[string]bool{
	"phase": true,
	"steer": true,
}

// EventsQuery 是分页查询，三种模式互斥（按 AfterIndex → BeforeIndex → 尾窗
// 的优先级判定）。游标是日志下标（0 起），不是 seq。
type EventsQuery struct {
	// AfterIndex > 0：增量追平——取下标 >= AfterIndex 的开头一页（升序）。
	AfterIndex int `json:"afterIndex"`
	// BeforeIndex > 0：向更旧翻页——取下标 < BeforeIndex 的末尾一页。
	BeforeIndex int `json:"beforeIndex"`
	// Limit 是页宽（非增量条目数）；<=0 用缺省，超过上限收口。
	Limit int `json:"limit"`
}

// EventsPage 是一页条目（升序）。条目保持日志原样，仅三类做页内处理：
// 连续同类增量合并成一条（payload 带 merged/seqEnd/tsEnd），与前一条请求头
// 逐字节相同的 system/tools 换成 systemSame/toolsSame 标记，ignoredKinds 整条略去。
type EventsPage struct {
	Entries []session.LogEntry `json:"entries"`
	// HasMore：尾窗/翻页模式=仍有更旧条目；增量模式=仍有更新条目未取。
	HasMore bool `json:"hasMore"`
	// StartIndex / EndIndex 是本页首/末条在日志中的下标（-1=空页）。增量
	// 追平的下一游标 = EndIndex+1；翻页游标 = StartIndex。
	StartIndex int `json:"startIndex"`
	EndIndex   int `json:"endIndex"`
	// LogEndIndex 是日志末条下标（=条目数-1；-1=空日志）。它比上次变小
	// 说明日志被改写（回退/修复），前端应整窗重建。
	LogEndIndex int `json:"logEndIndex"`
	// TurnBase 是页首之前已出现的 turn_started 数 = 页内首个未闭合轮的绝对
	// 轮号（页首恰在轮起点时该值为其前序轮数，首个 turn_started 得 turn+1）。
	TurnBase int `json:"turnBase"`
	// StepBase 是 TurnBase 那一轮内、页首之前已出现的 request_header 数。
	StepBase int `json:"stepBase"`
	// TurnOpen 报告页首是否落在一个尚未 turn_done 的轮内（该轮的起点在页首
	// 之前）。true 且它其实是崩溃遗留的孤儿轮时，前端在静止态补 interrupted
	// 收尾、在下一个 turn_started 处补收尾——正常完成的轮不会误标。
	TurnOpen bool `json:"turnOpen"`
}

// PageEvents 取一页条目。entries 升序、只读（缓存切片，不原地改写）。
func PageEvents(entries []session.LogEntry, query EventsQuery) EventsPage {
	limit := query.Limit
	if limit <= 0 {
		limit = DefaultEventsPageLimit
	}
	if limit > MaxEventsPageLimit {
		limit = MaxEventsPageLimit
	}
	page := EventsPage{Entries: []session.LogEntry{}, StartIndex: -1, EndIndex: -1, LogEndIndex: -1}
	n := len(entries)
	if n == 0 {
		return page
	}
	page.LogEndIndex = n - 1

	if query.AfterIndex > 0 {
		lo := query.AfterIndex
		if lo > n {
			lo = n
		}
		hi := lo
		count := 0
		for hi < n && count < limit {
			if countsForPage(entries[hi].Kind) {
				count++
			}
			hi++
		}
		// 不在增量/忽略段中间截断：把紧随其后的同类条目并入本页。
		for hi < n && !countsForPage(entries[hi].Kind) {
			hi++
		}
		page.HasMore = hi < n
		// 增量页与客户端已持有的上一页首尾相接：去重基准从页首之前最近一条
		// 请求头起算，否则每个增量页的首条请求头都带全量工具 schema（运行中
		// 每一步白传约 200KB）。
		return page.build(entries, lo, hi, true)
	}

	hi := n
	if query.BeforeIndex > 0 {
		hi = query.BeforeIndex
		if hi > n {
			hi = n
		}
		if hi == 0 {
			return page // 游标已在日志头：空页且确无更旧条目（翻页终止信号）
		}
	}
	// 从 hi 向前数满 limit 条有效条目。
	lo := hi
	count := 0
	for lo > 0 && count < limit {
		lo--
		if countsForPage(entries[lo].Kind) {
			count++
		}
	}
	// 页首落在轮中间时，向更旧对齐到最近的轮起点（页首是干净的轮头）——
	// 补进来的那段不超过半页才对齐，超了保持原位，由「加载更旧」补前半轮。
	if lo > 0 && entries[lo].Kind != "turn_started" {
		if aligned, ok := turnStartBefore(entries, lo); ok && countPageEntries(entries, aligned, lo) <= limit/2 {
			lo = aligned
		}
	}
	page.HasMore = lo > 0
	// 绝对轮/步号：页首之前的边界计数（正扫一遍：每遇 turn_started 轮数
	// +1、步数清零，其后的 request_header 逐步 +1）；同时判定页首是否落在
	// 尚未 turn_done 的轮内。
	open := false
	for i := 0; i < lo; i++ {
		switch entries[i].Kind {
		case "turn_started":
			page.TurnBase++
			page.StepBase = 0
			open = true
		case "turn_done":
			open = false
		case session.KindRequestHeader:
			page.StepBase++
		}
	}
	page.TurnOpen = open
	return page.build(entries, lo, hi, false)
}

// countsForPage 报告 kind 是否计入页宽（非增量、非忽略）。
func countsForPage(kind string) bool {
	return !deltaKinds[kind] && !ignoredKinds[kind]
}

// turnStartBefore 返回 index 之前最近一条 turn_started 的下标。
func turnStartBefore(entries []session.LogEntry, index int) (int, bool) {
	for i := index - 1; i >= 0; i-- {
		if entries[i].Kind == "turn_started" {
			return i, true
		}
	}
	return 0, false
}

func countPageEntries(entries []session.LogEntry, lo, hi int) int {
	n := 0
	for i := lo; i < hi; i++ {
		if countsForPage(entries[i].Kind) {
			n++
		}
	}
	return n
}

// build 拷贝 [lo,hi) 并做页内处理（增量合并、请求头去重、忽略类略去）。
// chained=true 表示本页紧接客户端已有的条目（增量页）：去重基准取页首之前
// 最近一条请求头；false（尾窗/翻页）页内首条请求头恒为完整。
// 页内没有任何可传条目时下标保持 -1（空页）。
func (page EventsPage) build(entries []session.LogEntry, lo, hi int, chained bool) EventsPage {
	out := make([]session.LogEntry, 0, hi-lo)
	var prevSystem, prevTools []byte
	if chained {
		for i := lo - 1; i >= 0; i-- {
			if entries[i].Kind == session.KindRequestHeader {
				headerPayloadBase(entries[i].Payload, &prevSystem, &prevTools)
				break
			}
		}
	}
	for i := lo; i < hi; {
		e := entries[i]
		if ignoredKinds[e.Kind] {
			i++
			continue
		}
		if deltaKinds[e.Kind] {
			// 连续同类增量合并：seq/ts 取首条，正文拼接。
			j := i + 1
			for j < hi && entries[j].Kind == e.Kind {
				j++
			}
			out = append(out, mergedDelta(entries, i, j))
			i = j
			continue
		}
		if e.Kind == session.KindRequestHeader {
			e.Payload = compactHeader(e.Payload, &prevSystem, &prevTools)
		}
		out = append(out, e)
		i++
	}
	if len(out) == 0 {
		return page
	}
	page.Entries = out
	page.StartIndex = lo
	page.EndIndex = hi - 1
	return page
}

// mergedDelta 把 [lo,hi) 的同类增量合并成一条；单条原样返回。
func mergedDelta(entries []session.LogEntry, lo, hi int) session.LogEntry {
	if hi-lo == 1 {
		return entries[lo]
	}
	texts := make([]string, 0, hi-lo)
	for i := lo; i < hi; i++ {
		var p struct {
			Text string `json:"text"`
		}
		_ = json.Unmarshal(entries[i].Payload, &p)
		texts = append(texts, p.Text)
	}
	raw, err := json.Marshal(map[string]any{
		"text":   joinStrings(texts),
		"merged": hi - lo,
		"seqEnd": entries[hi-1].Seq,
		"tsEnd":  entries[hi-1].Ts,
	})
	if err != nil {
		return entries[lo] // 不可能：固定形状
	}
	return session.LogEntry{
		Seq:     entries[lo].Seq,
		Ts:      entries[lo].Ts,
		Kind:    entries[lo].Kind,
		Space:   entries[lo].Space,
		Payload: raw,
	}
}

func joinStrings(parts []string) string {
	n := 0
	for _, p := range parts {
		n += len(p)
	}
	var b bytes.Buffer
	b.Grow(n)
	for _, p := range parts {
		b.WriteString(p)
	}
	return b.String()
}

// headerPayloadBase 取一条请求头的 system/tools 原文作为去重基准（拷贝，
// 不别名缓存切片）。
func headerPayloadBase(payload json.RawMessage, prevSystem, prevTools *[]byte) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(payload, &fields); err != nil {
		return
	}
	*prevSystem = fields["system"]
	*prevTools = fields["tools"]
}

// compactHeader 去重请求头的 system/tools：与前一条请求头逐字节相同时换成
// *Same 标记（其余字段原样保留）。prev 指针记录最近一次的完整值——尾窗/
// 翻页的首条恒为完整，前端无需跨页状态；增量页以页首之前的请求头为基准。
func compactHeader(payload json.RawMessage, prevSystem, prevTools *[]byte) json.RawMessage {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(payload, &fields); err != nil {
		return payload
	}
	changed := false
	for _, pair := range []struct {
		key    string
		marker string
		prev   *[]byte
	}{
		{key: "system", marker: "systemSame", prev: prevSystem},
		{key: "tools", marker: "toolsSame", prev: prevTools},
	} {
		raw, ok := fields[pair.key]
		if !ok {
			continue
		}
		if *pair.prev != nil && bytes.Equal(raw, *pair.prev) {
			delete(fields, pair.key)
			fields[pair.marker] = json.RawMessage("true")
			changed = true
			continue
		}
		*pair.prev = raw
	}
	if !changed {
		return payload
	}
	out, err := json.Marshal(fields)
	if err != nil {
		return payload
	}
	return out
}
