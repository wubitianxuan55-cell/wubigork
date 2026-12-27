package costlib

// v4_bill_template_test.go — 移植 V4 office_cost_bill_template_test.go：拆解模板测试
// （2026-11-30）：cost_library action=bill_template 按清单名称 / 标准清单项码取库内同类
// 清单的拆解序列与特征样例；清单检索印标准清单项码与项目数。测试函数名与 V4 逐字一致；
// cost_project bills 半边经 costtools.NewTool（V5 同组移植层）。

import (
	"strings"
	"testing"

	"gaea-sidecar/internal/workcost"
)

func stdCodeOf(t *testing.T, s *workcost.Store, id int64) string {
	t.Helper()
	var code string
	if err := s.DB().QueryRow(`SELECT std_code FROM gf_bill_items WHERE id=?`, id).Scan(&code); err != nil {
		t.Fatalf("读标准清单项码失败: %v", err)
	}
	return code
}

// seedStdBills 两个项目各有一条「施工围挡」清单行（项目编码、单位写法都不同），挂接
// 同一道「围挡安装」；乙项目多挂一道「基础浇筑」。返回归并后的标准清单项码。
func seedStdBills(t *testing.T, s *workcost.Store) string {
	t.Helper()
	syncMeasureLibrary(s)
	for _, r := range []workcost.Resource{
		{Code: "L01", Kind: workcost.KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 300},
		{Code: "C20", Kind: workcost.KindMaterial, Title: "商品混凝土", Unit: "m3", CurrentPrice: 430},
	} {
		if _, err := s.SaveResource(r); err != nil {
			t.Fatal(err)
		}
	}
	for _, q := range []workcost.Quota{
		{Code: "D-WD", Title: "围挡安装", Unit: "m2", Items: []workcost.QuotaItem{{ResourceCode: "L01", Quantity: 0.1}}},
		{Code: "D-JC", Title: "基础浇筑", Unit: "m3", Items: []workcost.QuotaItem{{ResourceCode: "C20", Quantity: 1.02}}},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}
	type link struct {
		code string
		qty  float64
	}
	mk := func(name, code, unit string, qty float64, feature string, links ...link) workcost.BillItem {
		t.Helper()
		pid, err := s.UpsertBillProject(name, name+".xlsx", "", "", "", "", &workcost.RateSet{}, false, 0)
		if err != nil {
			t.Fatal(err)
		}
		it, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: code, MeasureCode: "M001", Title: "施工围挡", Unit: unit, Division: "临建", Quantity: qty, Feature: feature})
		if err != nil {
			t.Fatal(err)
		}
		for _, l := range links {
			if _, err := s.AttachBillQuotaLink(it.ID, l.code, l.qty); err != nil {
				t.Fatal(err)
			}
		}
		return it
	}
	a := mk("甲项目", "TL43", "m2", 1563.81, "高2m彩钢", link{"D-WD", 1563.81})
	mk("乙项目", "010607004001", "㎡", 1400, "高度2m，彩钢压型板", link{"D-WD", 1400}, link{"D-JC", 100})
	return stdCodeOf(t, s, a.ID)
}

func TestCostLibraryBillTemplate(t *testing.T) {
	s, gdb := v4StoreDB(t)
	tl := v4Lib(t, s)
	code := seedStdBills(t, s)
	out := clMust(t, tl, map[string]any{"action": "bill_template", "name": "施工围挡"}, "## 拆解模板")
	for _, want := range []string{
		"### " + code + "「施工围挡」m2",
		"计量标准 M001",
		"2 个项目、2 条清单行",
		"**拆解序列**",
		"- D-WD「围挡安装」m2 ×1（2 个项目在用）",
		"- D-JC「基础浇筑」m3 ×0.0714（1 个项目在用）",
		"**项目特征样例**",
		"高度2m，彩钢压型板",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("拆解模板应含 %q：\n%s", want, out)
		}
	}
	// 按标准清单项码取。
	clMust(t, tl, map[string]any{"action": "bill_template", "name": code}, "## 拆解模板")
	// 限定别的专业：没有。
	clMust(t, tl, map[string]any{"action": "bill_template", "name": code, "specialty": "市政工程"}, "库内没有叫")
	// 库里没有这个清单项。
	clMust(t, tl, map[string]any{"action": "bill_template", "name": "不存在的清单项"}, "库内没有叫「不存在的清单项」")
	// 缺 name。
	clMustFail(t, tl, map[string]any{"action": "bill_template"}, "bill_template 需要 name")
	// 清单检索印标准清单项码与项目数。
	out = toolRun(t, v4CostProject(t, s, gdb), map[string]any{"action": "bills", "keyword": "施工围挡"})
	if !strings.Contains(out, "标准清单项 "+code) || !strings.Contains(out, "2 个项目有此清单项") {
		t.Fatalf("清单检索应印标准清单项与项目数：%s", out)
	}
}
