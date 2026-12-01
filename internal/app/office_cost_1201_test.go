package app

// office_cost_1201_test.go —— 2026-12-01 太化南厂 025B 清库重编反馈批的回执契约：
//   - classify 条目没带身份直接按契约错退回，不再回「演练成功 + N 条不存在」；
//   - 定额修订留痕：save_quota 演练先给差异、正式保存点名快照、quota_history 列历次版本；
//   - 库是空的：projects / quotas 的空回执提示先对齐重建口径；
//   - 导入演练：同码重复挂接点名根因；换算系数速览；已声明单资源定额不点名、候选带含量行；
//   - summary 的 ±0.01 归舍入位次差。

import (
	"context"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/workcost"
	"github.com/xuri/excelize/v2"
)

// 025B 实测同款：模型把 68 条归章方案压成 10 条只有章节 / 专业名的条目发上来。
func TestClassifyEntriesWithoutIdentityRejected(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	tl := costLibraryTool{a: a}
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
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	tl := costLibraryTool{a: a}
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
	hint := (costLibraryTool{}).UsageHint(ormJSON(t, map[string]any{"action": "quota_history"}))
	if !strings.Contains(hint, `"action":"quota_history","code"`) {
		t.Errorf("quota_history 的 UsageHint 应带骨架: %s", hint)
	}
}

func TestCostProjectEmptyLibraryHints(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	cp := costProjectTool{a: a}
	out, err := cp.Execute(context.Background(), ormJSON(t, map[string]any{"action": "projects"}))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"库是空的", "清单来源", "定额标准", "价格口径"} {
		if !strings.Contains(out, want) {
			t.Errorf("空库的 projects 回执应提示 %q：%s", want, out)
		}
	}
	out, err = cp.Execute(context.Background(), ormJSON(t, map[string]any{"action": "quotas"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "定额库无匹配") || !strings.Contains(out, "库是空的") {
		t.Errorf("空库的 quotas 回执应提示库是空的：%s", out)
	}
}

// dupQuotaWorkbook 在样表上填一组：Q01 下 D-A1 挂了两块（第二块连明细一起该被跳过）。
func dupQuotaWorkbook(t *testing.T) string {
	t.Helper()
	src, err := filepath.Abs(filepath.Join("..", "gaea", "skill", "assets", "cost-estimate-sample.xlsx"))
	if err != nil || fileMissing(src) {
		t.Fatalf("样表不可用（%v）", err)
	}
	f, err := excelize.OpenFile(src)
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
	path := filepath.Join(t.TempDir(), "同码重复测算簿.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	f.Close()
	return path
}

func TestImportProjectDryRunNamesDuplicateQuota(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	tl := costLibraryTool{a: a}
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
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	tl := costLibraryTool{a: a}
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

func TestCostProjectSummaryRoundingTolerance(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	labor, _ := s.SaveResource(workcost.Resource{Kind: "人工", Title: "技工", Unit: "工日", BasePrice: 150, CurrentPrice: 180})
	if _, err := s.SaveQuota(workcost.Quota{Code: "QK-R", Title: "浇筑定额", Unit: "m³",
		Items: []workcost.QuotaItem{{ResourceCode: labor.Code, Quantity: 0.1}}}, nil); err != nil {
		t.Fatalf("保存定额失败: %v", err)
	}
	pid, err := s.UpsertBillProject("舍入项目", "", "", "", "", "", &workcost.RateSet{}, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	// 现算 18.00，导入快照 18.01：只差 ±0.01。
	if _, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "R1", Title: "定额行", Unit: "m³", Quantity: 10,
		QuotaCode: "QK-R", QuotaCodes: []string{"QK-R"}, ListPrice: 18.01}); err != nil {
		t.Fatal(err)
	}
	out, err := costProjectTool{a: a}.Execute(context.Background(), ormJSON(t, map[string]any{"action": "summary", "project_id": pid}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "每行只差 ±0.01——舍入位次差，正常、不用排查") {
		t.Errorf("±0.01 的差应归舍入位次差：%s", out)
	}
	// 差得多才是要查的。
	if _, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "R2", Title: "定额行二", Unit: "m³", Quantity: 10,
		QuotaCode: "QK-R", QuotaCodes: []string{"QK-R"}, ListPrice: 20.5}); err != nil {
		t.Fatal(err)
	}
	out, err = costProjectTool{a: a}.Execute(context.Background(), ormJSON(t, map[string]any{"action": "summary", "project_id": pid}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "不一致 2 行（其中 1 行只差 ±0.01，属舍入位次差、不用查；其余 1 行要查）") {
		t.Errorf("超出 ±0.01 的行要点名要查：%s", out)
	}
}
