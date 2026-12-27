package costlib

// v4_feedback_test.go — 移植 V4 office_cost_feedback_test.go 的 cost_library 半边：
// 2026-11-26 造价反馈三批在工具层的回归钉：save_resource 尊重显式编码与按地区分行、
// dims 的待整理明细、样表裁组配方闭环、import_project 的显式控制价。cost_project /
// cost_audit 半边（CostProjectLists / CostAudit / SummaryDivisionAndRounding）落在
// costtools 包。全部走隔离库，不碰用户正式库。测试函数名与 V4 逐字一致。
// V4 的 ga.cfg.Workspace → V5 workRoot；confirm 口径差异见 v4_helpers_test.go clRun 注释。

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/workcost"
	"gaea-sidecar/internal/xlsxedit"
)

// save_resource：新建带码照用（此前静默换成自动码）；同身份不同地区是两行
// （此前按四要素判重被拒）；同地区同身份仍拒；码被别的资源占用仍拒。
func TestCostFeedbackSaveResourceHonorsCodeAndRegionRows(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	fbDicts(t, s, workcost.DictRegion, "四川省", "重庆市")
	fbSave(t, s, workcost.Resource{Code: "L01-3", Kind: workcost.KindLabor, Title: "普通工", Spec: "建安普工", Unit: "工日", CurrentPrice: 300, Region: "四川省"})

	labor := map[string]any{"kind": "人工", "title": "普通工", "spec": "建安普工", "unit": "工日", "current_price": 300.0, "region": "重庆市"}
	// 同身份、另一个地区：放行，且带什么码落什么码。
	dry := toolRun(t, tl, map[string]any{"action": "save_resource", "dry_run": true,
		"resource": mergeKeys(labor, map[string]any{"code": "L01-CD"})})
	if !strings.Contains(dry, "**编码**: L01-CD") || !strings.Contains(dry, "演练通过") {
		t.Fatalf("演练应把将落库的编码亮出来：%s", dry)
	}
	out := toolRun(t, tl, map[string]any{"action": "save_resource",
		"resource": mergeKeys(labor, map[string]any{"code": "L01-CD"})})
	if !strings.Contains(out, "**编码**: L01-CD") {
		t.Fatalf("显式给的编码应照用：%s", out)
	}
	for code, region := range map[string]string{"L01-CD": "重庆市", "L01-3": "四川省"} {
		r, err := s.GetResourceByCode(code)
		if err != nil || r == nil || r.Region != region {
			t.Fatalf("%s 应是 %s 的行: %+v %v", code, region, r, err)
		}
	}
	// 实测形态：ALU-CD 此前被换成自动码 ALLU。
	alu := toolRun(t, tl, map[string]any{"action": "save_resource", "resource": map[string]any{
		"code": "ALU-CD", "kind": "机械", "title": "ALLU筛分斗", "unit": "台班", "current_price": 800.0, "region": "四川省/成都市"}})
	if !strings.Contains(alu, "**编码**: ALU-CD") {
		t.Fatalf("ALU-CD 应照用：%s", alu)
	}
	// 同地区同身份、换了个码：仍拒，且话说清楚。
	_, err := clRun(t, tl, map[string]any{"action": "save_resource", "resource": mergeKeys(labor, map[string]any{"code": "L01-CD2"})})
	if err == nil || !strings.Contains(err.Error(), "同地区同身份只能有一行") || !strings.Contains(err.Error(), "工料机按地区分行") {
		t.Fatalf("同地区同身份应被拒并说明分行口径，得到：%v", err)
	}
}

// dims 的待整理不只给计数，还列条目（清单行带数字 id——classify.bills 要用）。
func TestCostFeedbackDimsListsPendingItems(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	fbSave(t, s, workcost.Resource{Code: "M1", Kind: workcost.KindMaterial, Title: "水泥", Unit: "t", CurrentPrice: 420}) // 无地区/分类/期
	if _, err := s.SaveQuota(workcost.Quota{Code: "D1", Title: "垫层", Unit: "m³", Items: []workcost.QuotaItem{{ResourceCode: "M1", Quantity: 1}}}, nil); err != nil {
		t.Fatal(err) // 无专业、无章节
	}
	var rates workcost.RateSet
	pid := fbProject(t, s, "百锦路", rates, false) // 无专业
	it, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "BJ01", Title: "垫层", Unit: "m³", Quantity: 10, QuotaCode: "D1"})
	if err != nil {
		t.Fatal(err)
	}
	out := toolRun(t, tl, map[string]any{"action": "dims"})
	for _, want := range []string{
		"**待整理明细**",
		"- 项目未标专业：#1 百锦路",
		fmt.Sprintf("- 清单无专业：#%d [BJ01] 垫层（百锦路）", it.ID),
		"- 定额未标专业：[D1] 垫层",
		"- 定额未归分部：[D1] 垫层",
		"- 工料机未标地区：[M1] 材料 水泥",
		"- 工料机未细分：[M1] 材料 水泥",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("dims 回执缺 %q：\n%s", want, out)
		}
	}
}

// 样表「清单条数定了先删末尾未用组」的做法在真实样表上走得通（写进 cost-estimate
// 技能的配方，这里钉住）：从末尾删不挪动任何引用，删完把两处合计区间收到最后
// 一个有用行，填完照样演练导回，且不再有空骨架。
func TestCostTemplateTrimTrailingGroupsRecipe(t *testing.T) {
	s := v4Store(t)
	ws := t.TempDir()
	tl := NewLibraryTool(s, ws)
	fbDicts(t, s, workcost.DictSpecialty, "市政")
	fbDicts(t, s, workcost.DictRegion, "重庆市")
	labor := fbSave(t, s, workcost.Resource{Kind: workcost.KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 300, Region: "重庆市"})
	c20 := fbSave(t, s, workcost.Resource{Kind: workcost.KindMaterial, Title: "商品混凝土", Spec: "C20", Unit: "m³", CurrentPrice: 400, Region: "重庆市"})

	out := toolRun(t, tl, map[string]any{"action": "template", "template": map[string]any{"name": "裁组"}})
	first := strings.SplitN(out, "\n", 2)[0]
	rel := strings.TrimSpace(strings.TrimPrefix(first, "**测算样表**: "))
	rel = rel[:strings.Index(rel, "（")]
	path := filepath.Join(ws, filepath.FromSlash(rel))

	// 15 条清单：综合单价从第 4+11×15=169 行起删 165 行；清单、工程量计算从第
	// 19 行起删 15 行；合计区间收到第 18 行（费用汇总的直接费合计在 E16）。
	if _, err := xlsxedit.ApplyOps(path, []xlsxedit.Op{
		{Type: "delete_rows", Sheet: "综合单价", Row: 169, Count: 165},
		{Type: "delete_rows", Sheet: "清单", Row: 19, Count: 15},
		{Type: "delete_rows", Sheet: "工程量计算", Row: 19, Count: 15},
		{Type: "set_formula", Sheet: "清单", Target: "I1", Formula: "=SUM(I4:I18)"},
		{Type: "set_formula", Sheet: "费用汇总", Target: "E16", Formula: "=SUM(清单!I4:I18)"},
	}); err != nil {
		t.Fatalf("裁组操作集失败: %v", err)
	}

	f, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatal(err)
	}
	set := func(sheet, cell string, v any) {
		t.Helper()
		var err error
		switch x := v.(type) {
		case string:
			err = f.SetCellStr(sheet, cell, x)
		case float64:
			err = f.SetCellFloat(sheet, cell, x, -1, 64)
		}
		if err != nil {
			t.Fatalf("填 %s!%s 失败: %v", sheet, cell, err)
		}
	}
	// 结构：只剩 15 组；第 15 组的清单行是第 158 行，清单第 18 行引它的金额列（带 ROUND）。
	if rows, _ := f.GetRows("综合单价"); len(rows) != 168 {
		t.Errorf("综合单价裁后应 168 行，实得 %d", len(rows))
	}
	if rows, _ := f.GetRows("清单"); len(rows) != 18 {
		t.Errorf("清单裁后应 18 行，实得 %d", len(rows))
	}
	for cell, want := range map[string]string{"H18": "ROUND(综合单价!H158,2)", "I1": "SUM(I4:I18)"} {
		if got, _ := f.GetCellFormula("清单", cell); got != want {
			t.Errorf("清单!%s 公式应为 %s，实得 %s", cell, want, got)
		}
	}
	if got, _ := f.GetCellFormula("费用汇总", "E16"); got != "SUM(清单!I4:I18)" {
		t.Errorf("费用汇总!E16 应收到第 18 行，实得 %s", got)
	}
	// 填第 1 组与第 15 组（各一块）。三级树表：清单行填 编码 C / 名称 D / 单位 E，
	// 定额行填 编码 C / 名称 D / 单位 E（换算系数 F 样表预置 1），明细行填 层级 B /
	// 工料机编码 C / 含量 F。
	up, bill := "综合单价", "清单"
	for _, g := range []struct {
		sumRow, quotaRow, detailRow, billRow int
		code, quota                          string
	}{{4, 5, 6, 4, "Q01", "D-A1"}, {158, 159, 160, 18, "Q15", "D-A15"}} {
		r := func(n int) string { return strconv.Itoa(n) }
		set(up, "C"+r(g.sumRow), g.code)
		set(up, "D"+r(g.sumRow), "垫层")
		set(up, "E"+r(g.sumRow), "m³")
		set(up, "C"+r(g.quotaRow), g.quota)
		set(up, "D"+r(g.quotaRow), "垫层浇筑")
		set(up, "E"+r(g.quotaRow), "m³")
		set(up, "B"+r(g.detailRow), "人工")
		set(up, "C"+r(g.detailRow), labor.Code)
		set(up, "F"+r(g.detailRow), 0.1)
		set(up, "B"+r(g.detailRow+1), "材料")
		set(up, "C"+r(g.detailRow+1), c20.Code)
		set(up, "F"+r(g.detailRow+1), 1.02)
		set(bill, "C"+r(g.billRow), g.code)
		set(bill, "D"+r(g.billRow), "垫层")
		set(bill, "F"+r(g.billRow), "m³")
		set(bill, "G"+r(g.billRow), 100.0)
	}
	if err := f.Save(); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()

	b, err := workcost.ParseProjectWorkbook(path)
	if err != nil {
		t.Fatalf("裁组填表后解析失败: %v", err)
	}
	if len(b.Items) != 2 || len(b.QuotaBlocks) != 2 {
		t.Errorf("应有 2 条清单、2 个定额块，实得 %d / %d", len(b.Items), len(b.QuotaBlocks))
	}
	if len(b.Skipped) != 0 {
		t.Errorf("裁完末尾未用组后不该再有被跳过的预置块: %+v", b.Skipped)
	}
	dry := toolRun(t, tl, map[string]any{"action": "import_project", "dry_run": true, "path": path,
		"specialty": "市政", "region": "重庆市", "period": "2026-06"})
	for _, want := range []string{"清单项 2 条", "定额块 2 个"} {
		if !strings.Contains(dry, want) {
			t.Errorf("演练回执缺 %q：\n%s", want, dry)
		}
	}
}

// import_project：control_price 显式给定覆盖费用汇总读到的值，回执注明来源。
func TestCostFeedbackImportProjectControlPriceOverride(t *testing.T) {
	s := v4Store(t)
	ws := t.TempDir()
	tl := NewLibraryTool(s, ws)
	fbDicts(t, s, workcost.DictSpecialty, "市政")
	fbDicts(t, s, workcost.DictRegion, "重庆市")
	path := filepath.Join(ws, "样表.xlsx")
	if err := os.WriteFile(path, CostEstimateSampleXLSX(), 0o644); err != nil {
		t.Fatal(err)
	}

	base := map[string]any{"action": "import_project", "dry_run": true, "path": path,
		"specialty": "市政", "region": "重庆市", "period": "2026-06"}
	out := toolRun(t, tl, base)
	if strings.Contains(out, "控制价 ¥0.") || strings.Contains(out, "疑似误读") {
		t.Fatalf("样表的控制价行金额是「—」，不应读出数：\n%s", out)
	}
	over := toolRun(t, tl, mergeKeys(base, map[string]any{"control_price": 8913200.0}))
	if !strings.Contains(over, "控制价 ¥8913200.00（调用方显式给定）") {
		t.Fatalf("显式控制价应覆盖并注明来源：\n%s", over)
	}
}
