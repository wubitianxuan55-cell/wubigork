package costlib

// v5_batch_test.go — 2026-12-16 025A 实测优化批的纯函数单测：同码多档点名与
// compare_bills 的测算簿基准折算。

import (
	"strings"
	"testing"

	"gaea-sidecar/internal/workcost"
)

func TestClSameCodeVariantsDetectsMultiVariant(t *testing.T) {
	b := &workcost.ProjectBundle{
		Items: []workcost.ProjectItem{
			{Code: "WP01", Title: "筛分"},
			{Code: "WP07", Title: "回填"},
		},
		QuotaBlocks: []workcost.ProjectQuotaBlock{
			{ItemCode: "WP01", Code: "LJ01", Title: "围挡安装"},
			{ItemCode: "WP07", Code: "LJ01", Title: "围挡安装"},
		},
		Lines: []workcost.ProjectConsumption{
			{ItemCode: "WP01", QuotaCode: "LJ01", ResourceCode: "RG01", Quantity: 3},
			{ItemCode: "WP01", QuotaCode: "LJ01", ResourceCode: "CL02", Quantity: 108},
			{ItemCode: "WP07", QuotaCode: "LJ01", ResourceCode: "RG01", Quantity: 1},
			{ItemCode: "WP07", QuotaCode: "LJ01", ResourceCode: "CL02", Quantity: 108},
		},
	}
	got := clSameCodeVariants(b)
	if len(got) != 1 {
		t.Fatalf("同码不同含量应点名 1 处，得到 %d：%v", len(got), got)
	}
	line := got[0]
	for _, want := range []string{"[LJ01]", "围挡安装", "筛分", "回填", "RG01×3", "RG01×1"} {
		if !strings.Contains(line, want) {
			t.Fatalf("点名行缺 %q：%s", want, line)
		}
	}
}

func TestClSameCodeVariantsIgnoresSameContent(t *testing.T) {
	b := &workcost.ProjectBundle{
		Items: []workcost.ProjectItem{
			{Code: "WP01", Title: "甲"},
			{Code: "WP07", Title: "乙"},
		},
		QuotaBlocks: []workcost.ProjectQuotaBlock{
			{ItemCode: "WP01", Code: "LJ01"},
			{ItemCode: "WP07", Code: "LJ01"},
		},
		Lines: []workcost.ProjectConsumption{
			{ItemCode: "WP01", QuotaCode: "LJ01", ResourceCode: "RG01", Quantity: 3},
			{ItemCode: "WP07", QuotaCode: "LJ01", ResourceCode: "RG01", Quantity: 3},
		},
	}
	if got := clSameCodeVariants(b); len(got) != 0 {
		t.Fatalf("同码同含量不应点名，得到 %d：%v", len(got), got)
	}
}

func TestBillBaselineFromBundleMapsPrice(t *testing.T) {
	rows := billBaselineFromBundle([]workcost.ProjectItem{
		{Code: "WP01", Title: "清挖", Unit: "m³", Quantity: 1200, Feature: "含运输", ListPrice: 88.5},
	})
	if len(rows) != 1 {
		t.Fatalf("应折出 1 行，得到 %d", len(rows))
	}
	r := rows[0]
	if r.Row != 1 || r.Code != "WP01" || r.UnitPrice != 88.5 || r.Feature != "含运输" || r.Quantity != 1200 {
		t.Fatalf("字段映射不符：%+v", r)
	}
}
