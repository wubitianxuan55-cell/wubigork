package costlib

// v4_intake_test.go — 移植 V4 office_cost_intake_test.go：入库体检的回执测试
// （2026-11-30）：导入演练点名同工序已在库 / 带项目参数 / 整件定额 / 包价工料机 /
// 清单未走定额；save_quota 查同工序；health 带全库体检段；定额检索印「N 个项目在用」。
// 测试函数名与 V4 逐字一致；confirm 口径差异见 v4_helpers_test.go clRun 注释；
// cost_project 半边经 costtools.NewTool / NewApplyTool（V5 同组移植层）。

import (
	"context"
	"encoding/json"
	"strconv"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/costtools"
	"gaea-sidecar/internal/workcost"
)

// intakeFixtureWorkbook 在样表上填两组：Q01「垫层」挂两块（D-A1「垫层浇筑」m3、D-A2
// 「清水池砌筑防渗(5x8x1.3m×2座)」套 下挂一行「项」包价工料机）；Q02「洗车台」不挂定额块。
func intakeFixtureWorkbook(t *testing.T) string {
	t.Helper()
	f, err := excelize.OpenFile(v4SampleBook(t))
	if err != nil {
		t.Fatal(err)
	}
	set := func(sheet, cell string, v any) {
		t.Helper()
		if err := f.SetCellValue(sheet, cell, v); err != nil {
			t.Fatal(err)
		}
	}
	set("封面", "B2", "体检测试")
	set("工料机价格", "A4", "L01")
	set("工料机价格", "C4", "人工")
	set("工料机价格", "D4", "普工")
	set("工料机价格", "F4", "工日")
	set("工料机价格", "G4", 180)
	set("工料机价格", "A5", "BAG01")
	set("工料机价格", "C5", "材料")
	set("工料机价格", "D5", "办公家具")
	set("工料机价格", "F5", "项")
	set("工料机价格", "G5", 48000)
	set("综合单价", "C4", "Q01")
	set("综合单价", "D4", "垫层")
	set("综合单价", "E4", "m3")
	set("综合单价", "C5", "D-A1")
	set("综合单价", "D5", "垫层浇筑")
	set("综合单价", "E5", "m3")
	for i := 0; i < 4; i++ {
		r := strconv.Itoa(6 + i)
		set("综合单价", "B"+r, "人工")
		set("综合单价", "C"+r, "L01")
		set("综合单价", "F"+r, 0.1)
	}
	set("综合单价", "C10", "D-A2")
	set("综合单价", "D10", "清水池砌筑防渗(5x8x1.3m×2座)")
	set("综合单价", "E10", "套")
	set("综合单价", "B11", "材料")
	set("综合单价", "C11", "BAG01")
	set("综合单价", "F11", 0.0033)
	set("综合单价", "C15", "Q02")
	set("综合单价", "D15", "洗车台")
	set("综合单价", "E15", "座")
	path := t.TempDir() + "/体检测算簿.xlsx"
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	f.Close()
	return path
}

func TestCostLibraryIntakeDryRunReceipt(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	// 库里已有一条「垫层浇筑」，只是编码不同——导入只认编码，以前会再建一条。
	if _, err := s.SaveResource(workcost.Resource{Code: "RG-OLD", Kind: workcost.KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 180}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(workcost.Quota{Code: "D-OLD", Title: "垫层浇筑", Unit: "m³",
		Items: []workcost.QuotaItem{{ResourceCode: "RG-OLD", Kind: "人工", Title: "普工", Unit: "工日", Quantity: 0.1}}}, nil); err != nil {
		t.Fatal(err)
	}
	out := clMust(t, tl, map[string]any{"action": "import_project", "dry_run": true, "path": intakeFixtureWorkbook(t),
		"specialty": "土壤修复"}, "⚠ **入库体检**")
	for _, want := range []string{
		"**同名归并 1 条**", "D-A1「垫层浇筑」m3 → 库内 D-OLD（0 个项目在用）",
		"**名称带项目参数 1 条**", "D-A2「清水池砌筑防渗(5x8x1.3m×2座)」套：命中「5x8」",
		"**整件定额 1 条**", "**包价工料机 1 条**", "「办公家具」项——按「项」包价",
		"**清单未走定额 1 条**", "Q02「洗车台」座",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("演练回执应含 %q：\n%s", want, out)
		}
	}
	if projects, _ := s.BillProjects(); len(projects) != 0 {
		t.Fatal("演练不应落库")
	}
	// 正式导入：回执仍带体检段，并说明已在库里；库内只有一条「垫层浇筑」（D-OLD），
	// 清单挂到它上面；没有定额块的 Q02 照落、不挂定额、不凭空造定额。
	out = clMust(t, tl, map[string]any{"action": "import_project", "path": intakeFixtureWorkbook(t), "specialty": "土壤修复"}, "**落库**")
	for _, want := range []string{"⚠ **入库体检**", "已按工作簿原样导入", "**同名归并 1 条**"} {
		if !strings.Contains(out, want) {
			t.Errorf("正式导入回执应含 %q：\n%s", want, out)
		}
	}
	if _, err := s.GetQuota("D-A1"); err == nil {
		t.Fatal("D-A1 应归并进 D-OLD，不应新建")
	}
	if use, _ := s.QuotaUsage("D-OLD"); len(use) != 1 {
		t.Fatalf("清单 Q01 应挂到 D-OLD: %+v", use)
	}
	if _, err := s.GetQuota("Q02"); err == nil {
		t.Fatal("没有定额块的清单行不应凭空造出定额")
	}
	projects, _ := s.BillProjects()
	items, _ := s.BillItems(projects[0].ID)
	if len(items) != 2 || items[1].Code != "Q02" || items[1].QuotaCode != "" {
		t.Fatalf("Q02 应照落且不挂定额: %+v", items)
	}
	// health 带全库体检段。
	out = clMust(t, tl, map[string]any{"action": "health"}, "**入库体检**")
	if !strings.Contains(out, "全库") {
		t.Fatalf("health 的体检段应写明全库：%s", out)
	}
}

func TestCostLibraryIntakeSaveQuotaAndSearch(t *testing.T) {
	s, gdb := v4StoreDB(t)
	tl := v4Lib(t, s)
	if _, err := s.SaveResource(workcost.Resource{Code: "RG-OLD", Kind: workcost.KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 180}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(workcost.Quota{Code: "D-OLD", Title: "垫层浇筑", Unit: "m³",
		Items: []workcost.QuotaItem{{ResourceCode: "RG-OLD", Kind: "人工", Title: "普工", Unit: "工日", Quantity: 0.1}}}, nil); err != nil {
		t.Fatal(err)
	}
	// save_quota 新建一条同工序：同工序同规格只能有一条——报错并点名库里那条。
	// （V4 直发 Execute；V5 confirm 写入闸——正式写入带 confirm，闸才放行到业务校验。）
	args, _ := json.Marshal(map[string]any{"action": "save_quota", "confirm": true, "quota": map[string]any{
		"code": "D-NEW", "title": "垫层浇筑", "unit": "m3",
		"items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 0.1}},
	}})
	out, err := tl.Execute(context.Background(), args)
	if err == nil || !strings.Contains(err.Error(), "同工序同规格只能有一条") || !strings.Contains(err.Error(), "D-OLD") {
		t.Fatalf("同身份新建应被拒并点名 D-OLD：out=%s err=%v", out, err)
	}
	// 用库内编码更新那条：放行。
	clMust(t, tl, map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "D-OLD", "items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 0.2}},
	}}, "**更新定额** D-OLD")
	// 没问题时不刷屏。
	out = clMust(t, tl, map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "D-OK", "title": "原土夯实", "unit": "m2",
		"items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 0.05}},
	}}, "✅ **入库体检**")
	if strings.Contains(out, "⚠") {
		t.Fatalf("干净的定额不应有告警：%s", out)
	}
	// 疑似同工序（名称相近但不同）：只提示。
	clMust(t, tl, map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "D-NEAR", "title": "垫层浇筑及养护", "unit": "m3",
		"items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 0.05}},
	}}, "**疑似同工序 1 条**")
	// 库内直写：不挂定额的清单行整批拦下（没有纯手填行）。
	pid, err := s.UpsertBillProject("直写项目", "zx.xlsx", "", "", "", "", nil, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	cp := costtools.NewApplyTool(s, t.TempDir())
	b, _ := json.Marshal(map[string]any{"action": "save_items", "confirm": true, "project_id": pid, "items": []map[string]any{
		{"code": "M001", "title": "场地平整", "unit": "m2", "quantity": 10, "price_override": 12},
	}})
	if _, err := (cp).Execute(context.Background(), b); err == nil || !strings.Contains(err.Error(), "清单只能挂定额") {
		t.Fatalf("不挂定额的清单行应整批拦下: err=%v", err)
	}
	b, _ = json.Marshal(map[string]any{"action": "save_items", "confirm": true, "project_id": pid, "items": []map[string]any{
		{"code": "M002", "title": "垫层", "unit": "m3", "quantity": 10, "quota_code": "D-OLD"},
	}})
	if _, err := (cp).Execute(context.Background(), b); err != nil {
		t.Fatalf("挂了定额的清单行应放行: %v", err)
	}
	// 定额检索印复用信号（被几个项目用），不再印只数主定额列的「引用 N 次」。
	out = toolRun(t, v4CostProject(t, s, gdb), map[string]any{"action": "quotas", "keyword": "垫层浇筑"})
	if !strings.Contains(out, "1 个项目在用") || strings.Contains(out, "引用 ") {
		t.Fatalf("定额检索应印项目数、不印引用次数：%s", out)
	}
}
