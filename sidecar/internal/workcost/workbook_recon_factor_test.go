package workcost

// workbook_recon_factor_test.go — 「换算系数×单位族」与「量纲不同族」机检
//（V5 修订 2026-12-23 丰宁 2632 反馈 B4）的单测：纯 bundle 构造，不碰工作簿。

import (
	"strings"
	"testing"
)

func factorBundle(itemUnit, quotaUnit string, factor float64) *ProjectBundle {
	return &ProjectBundle{
		Items: []ProjectItem{{Code: "Q01", Title: "地砖面层", Unit: itemUnit, Amount: 1000, Quantity: 200, BillAmount: 1000}},
		QuotaBlocks: []ProjectQuotaBlock{{
			ItemCode: "Q01", Code: "DT01", Title: "地砖铺贴", Unit: quotaUnit,
			Factor: factor, Amount: 500,
		}},
	}
}

func TestFactorFamilyFlagsHundredfoldMismatch(t *testing.T) {
	// 丰宁病状原形：清单 m²、定额 100m²、F=1 → 应红牌并估金额影响
	issues := WorkbookRecon(factorBundle("m²", "100m²", 1))
	kind := ""
	for _, is := range issues {
		if is.Kind == "coef_family" {
			kind = is.Kind
			if !strings.Contains(is.Detail, "期望系数 0.01") {
				t.Fatalf("红牌应给期望系数 0.01: %s", is.Detail)
			}
			if !strings.Contains(is.Detail, "万") {
				t.Fatalf("缓存值在位应给金额影响: %s", is.Detail)
			}
		}
	}
	if kind == "" {
		t.Fatalf("F=1 对 100m² 定额应报 coef_family，得到 %v", issues)
	}
}

func TestFactorFamilyPassesCorrectFactor(t *testing.T) {
	// 正确系数 0.01 不报；量上偏离 4.9 倍以内的也不报
	for _, f := range []float64{0.01, 0.0095, 0.0105} {
		for _, is := range WorkbookRecon(factorBundle("m²", "100m²", f)) {
			if is.Kind == "coef_family" {
				t.Fatalf("F=%g 不应报 coef_family: %s", f, is.Detail)
			}
		}
	}
}

func TestFactorFamilyScaledItemUnit(t *testing.T) {
	// 清单也取扩大基数（100m²、定额 100m²）→ 期望 1；F=1 不报
	for _, is := range WorkbookRecon(factorBundle("100m²", "100m²", 1)) {
		if is.Kind == "coef_family" || is.Kind == "dim_mismatch" {
			t.Fatalf("同单位 F=1 不应报: %s", is.Detail)
		}
	}
}

func TestDimensionMismatchFlagsAreaVolume(t *testing.T) {
	// 丰宁病状：导流沟 m³ 按 m² 地面定额
	issues := WorkbookRecon(factorBundle("m³", "100m²", 0.01))
	found := false
	for _, is := range issues {
		if is.Kind == "dim_mismatch" {
			found = true
			if !strings.Contains(is.Detail, "量纲不同族") && !strings.Contains(is.Detail, "借用口径") {
				t.Fatalf("量纲红牌文案不对: %s", is.Detail)
			}
		}
	}
	if !found {
		t.Fatalf("m³ 挂 m² 定额应报 dim_mismatch，得到 %v", issues)
	}
}

func TestFactorFamilySkipsMassAndChineseUnits(t *testing.T) {
	// t↔kg 是合法换算不报；中文单位/台次不参与
	for _, tc := range []struct{ item, quota string }{{"t", "kg"}, {"台", "台次"}, {"项", "m²"}, {"", "100m²"}} {
		for _, is := range WorkbookRecon(factorBundle(tc.item, tc.quota, 1)) {
			if is.Kind == "coef_family" || is.Kind == "dim_mismatch" {
				t.Fatalf("%s/%s 不应报: %s", tc.item, tc.quota, is.Detail)
			}
		}
	}
}

func TestUnitScaleParser(t *testing.T) {
	cases := map[string][2]int{"100m²": {100, 1}, "100 m3": {100, 1}, "㎡": {1, 1}, "10m³": {10, 1}, "1000m³": {1000, 1}, "m³": {1, 1}, "t": {1, 1}, "kg": {1, 1}}
	// 第二个返回值用字符串比对（dim 不便整型化），此处只核 scale 与是否识别
	wantOK := map[string]bool{"100m²": true, "100 m3": true, "㎡": true, "10m³": true, "1000m³": true, "m³": true, "t": true, "kg": true}
	for u, want := range cases {
		scale, dim := unitScale(u)
		if wantOK[u] && scale != want[0] {
			t.Fatalf("%s scale 应 %d，得到 %d", u, want[0], scale)
		}
		if !wantOK[u] && dim != "" {
			t.Fatalf("%s 不应识别，得到 %s", u, dim)
		}
	}
	if _, dim := unitScale("台次"); dim != "" {
		t.Fatalf("台次不应识别，得到 %s", dim)
	}
}
