package costlib

// v4_merge_quota_test.go — 移植 V4 office_cost_merge_quota_test.go：定额合并动作测试
// （2026-11-30）：merge_quota 演练只给影响面不写库；正式执行并入并改指挂接；缺参报错。
// 测试函数名与 V4 逐字一致；confirm 口径差异见 v4_helpers_test.go clRun 注释。

import (
	"strings"
	"testing"

	"gaea-sidecar/internal/workcost"
)

func TestCostLibraryMergeQuota(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	res, err := s.SaveResource(workcost.Resource{Code: "L01", Kind: workcost.KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 300})
	if err != nil {
		t.Fatal(err)
	}
	for _, q := range []workcost.Quota{
		{Code: "D-KEEP", Title: "场内短驳", Unit: "m3", Items: []workcost.QuotaItem{{ResourceCode: res.Code, Quantity: 0.01}}},
		{Code: "D-DUP", Title: "场内短驳", Unit: "m³", Items: []workcost.QuotaItem{{ResourceCode: res.Code, Quantity: 0.02}}},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}
	pid, err := s.UpsertBillProject("合并项目", "hb.xlsx", "", "", "", "", &workcost.RateSet{}, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	it, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "Q1", Title: "短驳", Unit: "m3", Quantity: 10, QuotaCode: "D-DUP"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.AttachBillQuotaLink(it.ID, "D-DUP", 10); err != nil {
		t.Fatal(err)
	}

	out := clMust(t, tl, map[string]any{"action": "merge_quota", "dry_run": true, "from_code": "D-KEEP",
		"codes": []string{"D-DUP"}}, "**保留** D-KEEP")
	for _, want := range []string{"- D-DUP「场内短驳」（m³", "含量不同（以保留项为准）", "**影响面**: 清单挂接改指 1 条", "演练通过"} {
		if !strings.Contains(out, want) {
			t.Errorf("演练回执应含 %q：\n%s", want, out)
		}
	}
	if _, err := s.GetQuota("D-DUP"); err != nil {
		t.Fatal("演练不应写库")
	}
	clMustFail(t, tl, map[string]any{"action": "merge_quota", "from_code": "D-KEEP"}, "需要 from_code")
	clMustFail(t, tl, map[string]any{"action": "merge_quota", "from_code": "D-KEEP", "codes": []string{"D-NOPE"}}, "不在库")

	clMust(t, tl, map[string]any{"action": "merge_quota", "from_code": "D-KEEP", "codes": []string{"D-DUP"}}, "**已合并**")
	if _, err := s.GetQuota("D-DUP"); err == nil {
		t.Fatal("D-DUP 应已删除")
	}
	if use, _ := s.QuotaUsage("D-KEEP"); len(use) != 1 {
		t.Fatalf("清单应改挂 D-KEEP: %+v", use)
	}
}
