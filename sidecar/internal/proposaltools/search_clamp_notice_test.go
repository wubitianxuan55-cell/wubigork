package proposaltools

// search_clamp_notice_test.go — proposal_search 的 limit 钳制提示（2026-12-27
// 「越界参数静默钳制 → 回执明示」批）：正例（超上限 → 回执最前有
// 「⚠ 参数已钳制：limit …」行；未命中路也提示）+ 负例（没给/范围内 → 不提示）；
// 并实测库侧 SearchInput.normalize 的上限 30 与本包 proposalSearchMaxLimit
// 对账（41 节全命中、limit=40 只出 30 条）。V4 无对应测试（V5 新增行为）。

import (
	"context"
	"fmt"
	"strings"
	"testing"
)

// TestSearchLimitClampNote 纯函数：各输入形态的提示（空串=不提示）。
func TestSearchLimitClampNote(t *testing.T) {
	cases := []struct {
		name  string
		given bool
		limit int
		want  string
	}{
		{"超上限钳到 30", true, 31, "⚠ 参数已钳制：limit 31→30"},
		{"超得更多也钳到 30", true, 40, "⚠ 参数已钳制：limit 40→30"},
		{"上限恰好不提示", true, 30, ""},
		{"范围内不提示", true, 5, ""},
		{"下限恰好不提示", true, 1, ""},
		{"零回落缺省要提示", true, 0, "⚠ 参数已钳制：limit 0→10（缺省）"},
		{"负数回落缺省要提示", true, -3, "⚠ 参数已钳制：limit -3→10（缺省）"},
		{"没给不提示", false, 0, ""},
		{"没给时越界值无关", false, 31, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := searchLimitClampNote(tc.given, tc.limit); got != tc.want {
				t.Fatalf("got %q want %q", got, tc.want)
			}
		})
	}
}

// TestProposalSearchLimitClampNoticeInReceipt 回执端到端：sections 直给正文建库
// （无 confirm 即演练的写入闸下带 confirm:true），越界 limit 的提示落在回执最前，
// 且命中条数实测被库侧钳到 30。
func TestProposalSearchLimitClampNoticeInReceipt(t *testing.T) {
	st := proposalTestEnv(t)
	ctx := context.Background()
	save := NewSaveTool(st, "")
	secs := []map[string]any{{"level": 1, "title": "第1章 施工降水总纲", "body": "全案降水组织与监测。"}}
	for i := 1; i <= 40; i++ {
		secs = append(secs, map[string]any{
			"level": 2,
			"title": fmt.Sprintf("1.%d 施工降水区", i),
			"body":  fmt.Sprintf("第%d区基坑降水采用管井降水。", i),
		})
	}
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{
		"title": "钳制提示实测方案", "confirm": true, "sections": secs,
	})); err != nil {
		t.Fatalf("录入: %v", err)
	}
	search := NewSearchTool(st)

	// 正例：limit=40 超上限 → 提示 + 实际只出 30 条（提示里的 30 与库侧 normalize
	// 的上限对账）。
	out, err := search.Execute(ctx, toJSON(t, map[string]any{"query": "降水", "limit": 40}))
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	for _, want := range []string{"⚠ 参数已钳制：limit 40→30", "方案库命中 30 条"} {
		if !strings.Contains(out, want) {
			t.Fatalf("回执缺 %q（前 600 字）:\n%s", want, out[:minStrLen(out, 600)])
		}
	}
	if strings.Index(out, "参数已钳制") > strings.Index(out, "方案库命中") {
		t.Fatalf("钳制提示应排在命中清单之前（前 400 字）:\n%s", out[:minStrLen(out, 400)])
	}

	// 正例（未命中路也提示——钳制在库侧已发生，与命中多少无关）。
	out, err = search.Execute(ctx, toJSON(t, map[string]any{"query": "查不到的词xyz", "limit": 31}))
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if !strings.Contains(out, "⚠ 参数已钳制：limit 31→30") || !strings.Contains(out, "方案库未命中") {
		t.Fatalf("未命中路缺钳制提示:\n%s", out)
	}

	// 负例：没给 limit（缺省 10，出前 10 条）不提示。
	out, err = search.Execute(ctx, toJSON(t, map[string]any{"query": "降水"}))
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if strings.Contains(out, "参数已钳制") {
		t.Fatalf("没给 limit 不应提示（前 300 字）:\n%s", out[:minStrLen(out, 300)])
	}
	if !strings.Contains(out, "方案库命中 10 条") {
		t.Fatalf("缺省应走库侧 TopN=10 出前 10 条（前 300 字）:\n%s", out[:minStrLen(out, 300)])
	}

	// 负例：范围内 limit 不提示。
	out, err = search.Execute(ctx, toJSON(t, map[string]any{"query": "降水", "limit": 5}))
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if strings.Contains(out, "参数已钳制") {
		t.Fatalf("范围内 limit 不应提示（前 300 字）:\n%s", out[:minStrLen(out, 300)])
	}
}

// minStrLen 测试本地截断（避开与包内其它帮手撞名）。
func minStrLen(s string, n int) int {
	if len(s) < n {
		return len(s)
	}
	return n
}
