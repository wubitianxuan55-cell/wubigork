package agent

// task_interrupt_extras_test.go — 中断结算附加面（fb-wenxue-1210 #6）：
// 子代理被打断时，中断前已提交的结构化完成报告与最终答复里的
// [findings]/[risks] 行照常带出；两者皆无则空串不加噪。

import (
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/provider"
)

func TestSubagentInterruptExtrasCarriesFindings(t *testing.T) {
	sess := &Session{Messages: []provider.Message{
		{Role: provider.RoleUser, Content: "写第80章正文，min_hanzi=3000"},
		{Role: provider.RoleAssistant, Content: "正文已完成大半并落盘。\n[findings] 大纲时距「十四年」应为四年；拒立储时距「三年」应为五年\n[risks] 与第79章衔接未核"},
	}}
	extras := subagentSettlementExtras(sess)
	if !strings.Contains(extras, "[findings]") || !strings.Contains(extras, "应为四年") {
		t.Fatalf("中断附加面应带 findings 行: %q", extras)
	}
	if !strings.Contains(extras, "[risks]") {
		t.Fatalf("中断附加面应带 risks 行: %q", extras)
	}
	// 无报告的会话不重复 unreported 标记（中断本身已说明未完成）。
	if strings.Contains(extras, "unreported") {
		t.Fatalf("中断面不应重复 unreported 标记: %q", extras)
	}
}

func TestSubagentInterruptExtrasEmptyWhenNothingToCarry(t *testing.T) {
	if got := subagentSettlementExtras(nil); got != "" {
		t.Fatalf("nil 会话应为空串，got %q", got)
	}
	sess := &Session{Messages: []provider.Message{
		{Role: provider.RoleAssistant, Content: "无标记的普通答复。"},
	}}
	if got := subagentSettlementExtras(sess); got != "" {
		t.Fatalf("无报告无 findings 应为空串（不加噪），got %q", got)
	}
}

// TestSubagentFindingsLinesOnlyLastMarkedMessage findings 只取最后一条带标记的
// assistant 消息，不跨消息拼凑。
func TestSubagentFindingsLinesOnlyLastMarkedMessage(t *testing.T) {
	sess := &Session{Messages: []provider.Message{
		{Role: provider.RoleAssistant, Content: "[findings] 早期草稿发现（应被丢弃）"},
		{Role: provider.RoleUser, Content: "继续"},
		{Role: provider.RoleAssistant, Content: "最终答复正文\n[findings] 最终发现\n[risks] 最终风险"},
	}}
	lines := subagentFindingsLines(sess)
	if len(lines) != 2 || !strings.Contains(lines[0], "最终发现") {
		t.Fatalf("应取最后一条带标记消息的两行，got %v", lines)
	}
}
