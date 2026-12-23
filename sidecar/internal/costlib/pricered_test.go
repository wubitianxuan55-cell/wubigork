package costlib

// pricered_test.go — 缺价红牌与演练回执落盘（V5 修订 2026-12-23 丰宁 2632
// 反馈 A3/B1）的单测：纯 bundle 构造，落盘走临时目录。

import (
	"os"
	"strings"
	"testing"

	"gaea-sidecar/internal/workcost"
)

func TestClPriceRedsRanksByAffected(t *testing.T) {
	b := &workcost.ProjectBundle{
		Resources: []workcost.ProjectResource{
			{Code: "R1", Title: "HDPE 防渗膜", Unit: "m²", Price: 0},
			{Code: "R2", Title: "C30 混凝土", Unit: "m³", Price: 0},
			{Code: "R3", Title: "普通工", Unit: "工日", Price: 300},
		},
		Lines: []workcost.ProjectConsumption{
			{ItemCode: "Q01", ResourceCode: "R1", Quantity: 100},
			{ItemCode: "Q02", ResourceCode: "R1", Quantity: 50},
			{ItemCode: "Q02", ResourceCode: "R2", Quantity: 10},
		},
		Items: []workcost.ProjectItem{
			{Code: "Q01", BillAmount: 100.5},
			{Code: "Q02", BillAmount: 200.0},
		},
	}
	reds := clPriceReds(b)
	if len(reds) != 2 {
		t.Fatalf("应 2 条红牌（R3 有价不算），得到 %d", len(reds))
	}
	// R1 影响两行清单（100.5+200=300.5）> R2 只影响 Q02（200）→ R1 排前
	if reds[0].Code != "R1" || reds[0].Affected != 300.5 {
		t.Fatalf("按受影响合价 R1(300.5) 应排前，得到 %+v", reds[0])
	}
	if reds[1].Code != "R2" || reds[1].Consumption != 10 || reds[1].Items != 1 || reds[1].Affected != 200 {
		t.Fatalf("R2 的榜项不对: %+v", reds[1])
	}
}

func TestClCountSkipsProvisionRows(t *testing.T) {
	skipped := []workcost.SkippedRow{
		{Reason: workcost.BillProvisionSkipReason},
		{Reason: workcost.BillProvisionSkipReason + "（名称）"},
		{Reason: "缺清单编码，整组跳过"},
	}
	if n := clCountSkips(skipped, workcost.BillProvisionSkipReason); n != 2 {
		t.Fatalf("备查行应计 2，得到 %d", n)
	}
}

func TestClDumpDryRunReceiptWritesJSON(t *testing.T) {
	dir := t.TempDir()
	b := &workcost.ProjectBundle{Project: "测试项目"}
	b.Warnings = []string{"告警一"}
	path := clDumpDryRunReceipt(dir, "测试.xlsx", b,
		[]string{"拒收行"}, []string{"清单拒收行"},
		[]workcost.ReconIssue{{Kind: "item_range", Code: "Q01", Row: 4, Shown: 1, Expect: 2, Detail: "断"}},
		[]PriceRed{{Code: "R1", Title: "膜", Consumption: 10, Items: 1, Affected: 100}})
	if path == "" || !strings.HasPrefix(path, dir) {
		t.Fatalf("应落盘到 workRoot 下，得到 %q", path)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("读回执失败: %v", err)
	}
	for _, frag := range []string{"\"price_reds\"", "R1", "item_range", "告警一", "测试项目"} {
		if !strings.Contains(string(raw), frag) {
			t.Fatalf("回执 JSON 应含 %q:\n%s", frag, raw)
		}
	}
	// workRoot 为空 = 不落盘
	if p := clDumpDryRunReceipt("", "x.xlsx", b, nil, nil, nil, nil); p != "" {
		t.Fatalf("workRoot 空应返回空串，得到 %q", p)
	}
}
