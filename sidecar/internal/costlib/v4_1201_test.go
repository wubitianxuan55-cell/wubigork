package costlib

// v4_1201_test.go — 移植 V4 office_cost_1201_test.go：2026-12-01 太化南厂 025B 清库
// 重编反馈批的回执契约。测试函数名与 V4 逐字一致。TestCostProjectEmptyLibraryHints 与
// TestCostProjectSummaryRoundingTolerance（cost_project 主体）落在 costtools 包。
// 夹具：V4 读 skill 包 assets 路径 → V5 用内嵌 CostEstimateSampleXLSX 落盘
// （v4SampleBook）；confirm 口径差异见 v4_helpers_test.go clRun 注释。

import (
	"strconv"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/workcost"
)

// 025B 实测同款：模型把 68 条归章方案压成 10 条只有章节 / 专业名的条目发上来。
func TestClassifyEntriesWithoutIdentityRejected(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	ten := []map[string]any{}
	for _, ch := range []string{"清挖与转运", "预处理", "修复主工艺", "药剂投加", "回填与场平", "外运与处置", "水处理与降水"} {
		ten = append(ten, map[string]any{"chapter": ch})
	}
	for _, sp := range []string{"临建", "措施", "检测"} {
		ten = append(ten, map[string]any{"specialty": sp})
	}
	clMustFail(t, tl, map[string]any{"action": "classify", "dry_run": true, "classify": map[string]any{"quotas": ten}},
		"classify.quotas 的第 1～10 条没有 code（这一组每一条都没有）")
	// 个别条目漏了：点名是第几条。
	clMustFail(t, tl, map[string]any{"action": "classify", "dry_run": true, "classify": map[string]any{"quotas": []map[string]any{
		{"code": "A", "chapter": "土方"}, {"chapter": "土方"}, {"code": "C", "chapter": "土方"}, {"chapter": "土方"},
	}}}, "classify.quotas 的第 2、4 条没有 code")
	clMustFail(t, tl, map[string]any{"action": "classify", "dry_run": true, "classify": map[string]any{"bills": []map[string]any{{"division": "垫层"}}}},
		"classify.bills 的第 1 条没有 id（这一组每一条都没有）")
}

func TestQuotaHistoryAndSaveQuotaRevisionReceipt(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	if _, err := s.SaveResource(workcost.Resource{Code: "RG-OLD", Kind: workcost.KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 180}); err != nil {
		t.Fatal(err)
	}
	clMust(t, tl, map[string]any{"action": "save_quota", "quota": map[string]any{
		"code": "LJ26", "title": "混凝土地坪浇筑 C20", "unit": "10m3", "note": "0.2m 厚 × 50m²",
		"items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 7}},
	}}, "新建定额")
	clMust(t, tl, map[string]any{"action": "quota_history", "code": "LJ26"}, "没有修订快照")
	// 演练：先看会改掉什么；内容没变的演练不说「将改动」。
	change := map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "LJ26", "items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 6.5}},
	}}
	out := clMust(t, tl, change, "**将改动**")
	if !strings.Contains(out, "RG-OLD 7→6.5") || !strings.Contains(out, "quota_history code=LJ26") {
		t.Errorf("演练应点名含量改了哪行、去哪查历史：%s", out)
	}
	out = clMust(t, tl, map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "LJ26", "items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 7}},
	}}, "演练通过")
	if strings.Contains(out, "将改动") {
		t.Errorf("内容没变的演练不该说将改动：%s", out)
	}
	// 正式：点名留了快照；quota_history 列出旧版。
	clMust(t, tl, map[string]any{"action": "save_quota", "quota": map[string]any{
		"code": "LJ26", "items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 6.5}},
	}}, "**修订留痕**: 第 1 版已存快照")
	out = clMust(t, tl, map[string]any{"action": "quota_history", "code": "LJ26"}, "共 1 版被替换")
	for _, want := range []string{"第 1 版「混凝土地坪浇筑 C20」（10m3）", "被 save_quota 替换", "旧备注：0.2m 厚 × 50m²", "旧含量：普工 7 工日"} {
		if !strings.Contains(out, want) {
			t.Errorf("修订历史应含 %q：%s", want, out)
		}
	}
	clMustFail(t, tl, map[string]any{"action": "quota_history", "code": "NOPE"}, "不存在")
	clMustFail(t, tl, map[string]any{"action": "quota_history"}, "需要定额编码 code")
	// help 的骨架里有它（常驻面只留枚举，用法随 help 发放）。
	hint := (LibraryTool{}).UsageHint(ormJSON(t, map[string]any{"action": "quota_history"}))
	if !strings.Contains(hint, `"action":"quota_history","code"`) {
		t.Errorf("quota_history 的 UsageHint 应带骨架: %s", hint)
	}
}

// dupQuotaWorkbook 在样表上填一组：Q01 下 D-A1 挂了两块（第二块连明细一起该被跳过）。
func dupQuotaWorkbook(t *testing.T) string {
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
	set("封面", "B2", "同码重复测试")
	set("工料机价格", "A4", "L01")
	set("工料机价格", "C4", "人工")
	set("工料机价格", "D4", "普工")
	set("工料机价格", "F4", "工日")
	set("工料机价格", "G4", 180)
	set("综合单价", "C4", "Q01")
	set("综合单价", "D4", "洗车台")
	set("综合单价", "E4", "套")
	for _, blk := range []struct{ head, first int }{{5, 6}, {10, 11}} {
		r := strconv.Itoa(blk.head)
		set("综合单价", "C"+r, "D-A1")
		set("综合单价", "D"+r, "池体挖运土方")
		set("综合单价", "E"+r, "100m3")
		set("综合单价", "F"+r, 0.1)
		for i := 0; i < 4; i++ {
			d := strconv.Itoa(blk.first + i)
			set("综合单价", "B"+d, "人工")
			set("综合单价", "C"+d, "L01")
			set("综合单价", "F"+d, 0.1)
		}
	}
	path := t.TempDir() + "/同码重复测算簿.xlsx"
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	f.Close()
	return path
}

func TestImportProjectDryRunNamesDuplicateQuota(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	out := clMust(t, tl, map[string]any{"action": "import_project", "dry_run": true, "path": dupQuotaWorkbook(t),
		"specialty": "土壤修复"}, "同一清单（Q01）重复挂定额 D-A1")
	if !strings.Contains(out, "只取第一块（第 5 行）") || !strings.Contains(out, "属于重复挂接的定额 D-A1 第二块") {
		t.Errorf("重复块与其明细行都要点名根因：%s", out)
	}
	if strings.Contains(out, "定额行金额 ≠ 明细行金额合计") || strings.Contains(out, "同一清单重复挂同一条定额") {
		t.Errorf("同码重复已在解析端跳过，对账不该再报公式区间或重复块：%s", out)
	}
	if !strings.Contains(out, "定额块 1 个") {
		t.Errorf("只应剩第一块：%s", out)
	}
}

func TestClFactorOverview(t *testing.T) {
	b := &workcost.ProjectBundle{
		Items: []workcost.ProjectItem{{Code: "040701008001", Title: "帷幕灌浆垂直防渗", Quantity: 490}},
		QuotaBlocks: []workcost.ProjectQuotaBlock{
			{ItemCode: "040701008001", Code: "CS01", Title: "帷幕桩旋挖成孔", Unit: "100m", Factor: 0.0002857, Amount: 21504},
			{ItemCode: "040701008001", Code: "CS02", Title: "帷幕素桩水下混凝土灌注", Unit: "10m3", Factor: 0.485, Amount: 4200},
			{ItemCode: "040701008001", Code: "CS02D", Title: "锚索制作安放张拉", Unit: "束", Factor: 0, Amount: 500},
		},
	}
	lines := clFactorOverview(b)
	if len(lines) != 3 {
		t.Fatalf("应列 3 块：%v", lines)
	}
	// 合价从大到小：CS02 4200×0.485×490≈99.8 万；CS02D 500×1×490=24.5 万；CS01 21504×0.0002857×490≈3009。
	if !strings.HasPrefix(lines[0], "[040701008001] × CS02「帷幕素桩水下混凝土灌注」（10m3）：系数 0.485 → 定额工程量 237.65") {
		t.Errorf("第一行应是合价最大的块：%s", lines[0])
	}
	if !strings.Contains(lines[1], "× CS02D「锚索制作安放张拉」（束）：系数 1 → 定额工程量 490") {
		t.Errorf("空系数按 1 计：%s", lines[1])
	}
	if !strings.Contains(lines[2], "系数 0.0002857 → 定额工程量 0.139993") {
		t.Errorf("系数缩了百倍的块要原样显形（定额工程量 0.14 个 100m）：%s", lines[2])
	}
	// 没有缓存金额（未重算）列不出。
	noAmt := *b
	noAmt.QuotaBlocks = append([]workcost.ProjectQuotaBlock(nil), b.QuotaBlocks...)
	noAmt.QuotaBlocks[0].Amount = 0
	if got := clFactorOverview(&noAmt); len(got) != 2 {
		t.Errorf("金额为 0 的块不列：%v", got)
	}
}

func TestCostLibraryIntakeDeclaredSingleAndCandidateItems(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	if _, err := s.SaveResource(workcost.Resource{Code: "RG-OLD", Kind: workcost.KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 180}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(workcost.Quota{Code: "D-OLD", Title: "垫层浇筑", Unit: "m³",
		Items: []workcost.QuotaItem{{ResourceCode: "RG-OLD", Kind: "人工", Title: "普工", Unit: "工日", Quantity: 0.1}}}, nil); err != nil {
		t.Fatal(err)
	}
	// 声明了单资源定额：不再当整件定额点名，只计数。
	out := clMust(t, tl, map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "LJ03", "title": "办公家具家电摊销", "unit": "套", "note": "单资源定额：办公家具一批，按套摊",
		"items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 1}},
	}}, "另有 1 条已在定额行备注声明「单资源定额」")
	if strings.Contains(out, "整件定额") {
		t.Errorf("声明过的单资源定额不该再当整件定额点名：%s", out)
	}
	// 没声明：照旧点名。
	clMust(t, tl, map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "LJ04", "title": "八牌一图宣传栏", "unit": "套",
		"items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 1}},
	}}, "**整件定额 1 条**")
	// 疑似同工序的候选带库内的含量行：录之前就能对照。
	out = clMust(t, tl, map[string]any{"action": "save_quota", "dry_run": true, "quota": map[string]any{
		"code": "D-NEW", "title": "垫层浇筑夯实", "unit": "m³",
		"items": []map[string]any{{"resource_code": "RG-OLD", "quantity": 0.08}},
	}}, "**疑似同工序 1 条**")
	if !strings.Contains(out, "库内 D-OLD「垫层浇筑」m³") || !strings.Contains(out, "含量：普工 0.1 工日") {
		t.Errorf("候选应带含量行：%s", out)
	}
}
