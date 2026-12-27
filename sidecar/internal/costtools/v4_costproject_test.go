package costtools

// v4_costproject_test.go — 移植 V4 cost_project / cost_audit 主体的测试（源：
// office_cost_1201_test.go / office_cost_fieldback_test.go / office_cost_feedback_test.go /
// office_cost_exact_test.go；V5 按「测试落被测对象所在包」归到 costtools）。
// 测试函数名与 V4 逐字一致。全部走隔离库。
// 1201 的空库提示、fieldback 的现算汇总 / 规格档错配检 / 数据指纹、feedback 的
// 列表分页与机检与取费链、exact 的字面匹配翻页——断言逐字保留。
// 夹具换底同 v4_apply_test.go；cost_project / cost_audit 只读，不经 confirm 闸。

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/officetools"
	"gaea-sidecar/internal/workcost"
)

// fbDicts / fbSave / fbProject / mergeKeys / toolRun：V4 office_cost_feedback_test.go
// 同名助手（V5 在 costtools 侧各持一份——测试包不可跨包导入）。
func fbDicts(t *testing.T, s *workcost.Store, kind string, names ...string) {
	t.Helper()
	for _, n := range names {
		if err := s.DictAdd(workcost.DictItem{Kind: kind, Name: n}); err != nil {
			t.Fatalf("收进字典 %s 失败: %v", n, err)
		}
	}
}

func fbSave(t *testing.T, s *workcost.Store, r workcost.Resource) *workcost.Resource {
	t.Helper()
	got, err := s.SaveResource(r)
	if err != nil {
		t.Fatalf("建工料机 %s 失败: %v", r.Code, err)
	}
	return got
}

func toolRun(t *testing.T, tl interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, args map[string]any) string {
	t.Helper()
	if _, ok := args["confirm"]; !ok {
		args["confirm"] = true
	}
	b, err := json.Marshal(args)
	if err != nil {
		t.Fatal(err)
	}
	out, err := tl.Execute(context.Background(), b)
	if err != nil {
		t.Fatalf("执行 %v 失败: %v", args["action"], err)
	}
	return out
}

func fbProject(t *testing.T, s *workcost.Store, name string, rates workcost.RateSet, profitIncludesRegulatory bool) int64 {
	t.Helper()
	pid, err := s.UpsertBillProject(name, "", "", "", "", "", &rates, profitIncludesRegulatory, 0)
	if err != nil {
		t.Fatalf("建项目失败: %v", err)
	}
	return pid
}

func mergeKeys(base, extra map[string]any) map[string]any {
	out := map[string]any{}
	for k, v := range base {
		out[k] = v
	}
	for k, v := range extra {
		out[k] = v
	}
	return out
}

func strPtr(s string) *string { return &s }
func intPtr(i int) *int       { return &i }

// TestCostProjectEmptyLibraryHints 空库的 projects / quotas 回执提示先对齐重建口径
// （V4 office_cost_1201_test.go）。
func TestCostProjectEmptyLibraryHints(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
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

// TestCostProjectSummaryRoundingTolerance summary 的 ±0.01 归舍入位次差
// （V4 office_cost_1201_test.go）。
func TestCostProjectSummaryRoundingTolerance(t *testing.T) {
	s := v4sStore(t)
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
	out, err := NewTool(s, nil).Execute(context.Background(), ormJSON(t, map[string]any{"action": "summary", "project_id": pid}))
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
	out, err = NewTool(s, nil).Execute(context.Background(), ormJSON(t, map[string]any{"action": "summary", "project_id": pid}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "不一致 2 行（其中 1 行只差 ±0.01，属舍入位次差、不用查；其余 1 行要查）") {
		t.Errorf("超出 ±0.01 的行要点名要查：%s", out)
	}
}

// TestCostProjectSummary 现算汇总口（4.1）：定额行现算+手填价整价归材料+取费链
// （V4 office_cost_fieldback_test.go）。
func TestCostProjectSummary(t *testing.T) {
	s := v4sStore(t)
	labor, _ := s.SaveResource(workcost.Resource{Kind: "人工", Title: "技工", Unit: "工日", BasePrice: 150, CurrentPrice: 180})
	if _, err := s.SaveQuota(workcost.Quota{Code: "QK-S", Title: "浇筑定额", Unit: "m³",
		Items: []workcost.QuotaItem{{ResourceCode: labor.Code, Quantity: 0.1}}}, nil); err != nil {
		t.Fatalf("保存定额失败: %v", err)
	}
	pid, err := s.UpsertBillProject("汇总项目", "", "", "", "", "",
		&workcost.RateSet{ManagementRate: 0.05, RegulatoryRate: 0, ProfitRate: 0.03, TaxRate: 0.09}, false, 2000)
	if err != nil {
		t.Fatalf("建项目失败: %v", err)
	}
	for _, it := range []workcost.BillItem{
		{ProjectID: pid, Code: "B1", Title: "定额行", Unit: "m³", Quantity: 10, QuotaCode: "QK-S", QuotaCodes: []string{"QK-S"}},
		{ProjectID: pid, Code: "B2", Title: "手填行", Unit: "项", Quantity: 2, PriceOverride: 100, QuotaCodes: []string{}},
	} {
		if _, err := s.SaveBillItem(it); err != nil {
			t.Fatalf("播种行失败: %v", err)
		}
	}
	out, err := NewTool(s, nil).Execute(context.Background(), ormJSON(t, map[string]any{"action": "summary", "project_id": pid}))
	if err != nil {
		t.Fatalf("summary 失败: %v", err)
	}
	// 定额行：0.1 工日×180=18/单位 → 量 10 → 合价 180、人=180。
	// 手填行：100×2=200，整价归材料。
	// direct=380；管=19；利=(380+19)×0.03=11.97；规=0；税前=410.97；
	// 税=36.99；含税=447.96（占控制价 2000 的 22.4%）。
	for _, want := range []string{
		"综合单价=18.00 合价=180.00（人=180.00",
		"手填价=100.00 综合单价=100.00 合价=200.00（人=0.00 材=200.00",
		"人材机直接费=380.00",
		"管理费=19.00｜利润=11.97｜规费=0.00｜税前=410.97｜增值税=36.99",
		"含税合计=447.96（占控制价 22.4%）",
		"整价归材料",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("summary 缺 %q：\n%s", want, out)
		}
	}
}

// TestCostAuditSpecGrade 规格档错配检（4.2/六：C60 充当 C20 的确定性防线，INFO 级）
// （V4 office_cost_fieldback_test.go）。
func TestCostAuditSpecGrade(t *testing.T) {
	s := v4sStore(t)
	mat, _ := s.SaveResource(workcost.Resource{Kind: "材料", Title: "商品混凝土 C60", Unit: "m³", BasePrice: 438, CurrentPrice: 438})
	if _, err := s.SaveQuota(workcost.Quota{Code: "QK-C60", Title: "C60 混凝土浇筑", Unit: "m³",
		Items: []workcost.QuotaItem{{ResourceCode: mat.Code, Quantity: 1}}}, nil); err != nil {
		t.Fatalf("保存定额失败: %v", err)
	}
	pid, _ := s.UpsertBillProject("档位项目", "", "", "", "", "",
		&workcost.RateSet{ManagementRate: 0, RegulatoryRate: 0, ProfitRate: 0, TaxRate: 0.09}, false, 0)
	for _, it := range []workcost.BillItem{
		{ProjectID: pid, Code: "G1", Title: "C20 混凝土浇筑", Unit: "m³", Quantity: 5, QuotaCode: "QK-C60", QuotaCodes: []string{"QK-C60"}},
		{ProjectID: pid, Code: "G2", Title: "C60 混凝土浇筑", Unit: "m³", Quantity: 5, QuotaCode: "QK-C60", QuotaCodes: []string{"QK-C60"}},
	} {
		if _, err := s.SaveBillItem(it); err != nil {
			t.Fatalf("播种行失败: %v", err)
		}
	}
	out, err := NewAuditTool(s).Execute(context.Background(), ormJSON(t, map[string]any{"project_id": pid}))
	if err != nil {
		t.Fatalf("cost_audit 失败: %v", err)
	}
	if !strings.Contains(out, "spec_grade_mismatch") || !strings.Contains(out, "C20") || !strings.Contains(out, "C60") {
		t.Fatalf("G1 行 C20×C60 错配应报 INFO：\n%s", out)
	}
	// 回执给路径：点出是哪条定额 / 资源带的档，并分清真错配与「特征原文与实做不同」。
	if !strings.Contains(out, "[C60] 来自：定额「C60 混凝土浇筑」、商品混凝土 C60") || !strings.Contains(out, "投标特征原文与实做不同") {
		t.Fatalf("规格档错配应点名档的来源与处置分支：\n%s", out)
	}
	// G2 同档不报：spec_grade_mismatch 只出现一次。
	if n := strings.Count(out, "spec_grade_mismatch"); n != 1 {
		t.Fatalf("错配应恰 1 条（G2 同档不报），got %d：\n%s", n, out)
	}
	if strings.Contains(out, "HardCount=1") {
		t.Fatalf("档位错配是 INFO 不进 HardCount：\n%s", out)
	}
	if !strings.Contains(out, "数据指纹：清单 2 行") {
		t.Fatalf("回执应带头数据指纹（5.1）：\n%s", out)
	}
}

// cost_project 列表：给总数与「还有更多」、limit 超限钳到 200 而不是回落 50、
// 地区过滤、定额列表不再打印恒为 0 的含量行、清单行带数字 id
// （V4 office_cost_feedback_test.go）。
func TestCostFeedbackCostProjectLists(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
	fbDicts(t, s, workcost.DictRegion, "四川省", "重庆市")
	fbDicts(t, s, workcost.DictSpecialty, "土壤修复")
	cd1 := fbSave(t, s, workcost.Resource{Code: "C20-CD", Kind: workcost.KindMaterial, Title: "商品混凝土", Spec: "C20", Unit: "m³", CurrentPrice: 430, Region: "四川省"})
	cd2 := fbSave(t, s, workcost.Resource{Code: "SN-CD", Kind: workcost.KindMaterial, Title: "水泥", Unit: "t", CurrentPrice: 420, Region: "四川省"})
	_ = cd2
	fbSave(t, s, workcost.Resource{Code: "C20-SN", Kind: workcost.KindMaterial, Title: "商品混凝土", Spec: "C20", Unit: "m³", CurrentPrice: 455, Region: "重庆市"})
	if _, err := s.SaveQuota(workcost.Quota{Code: "D1", Title: "垫层", Unit: "m³", Specialty: "土壤修复",
		Items: []workcost.QuotaItem{{ResourceCode: cd1.Code, Quantity: 1.02}}}, nil); err != nil {
		t.Fatal(err)
	}
	var rates workcost.RateSet
	pid := fbProject(t, s, "百锦路", rates, false)
	if _, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "BJ01", Title: "垫层", Unit: "m³", Quantity: 10, QuotaCode: "D1"}); err != nil {
		t.Fatal(err)
	}

	byRegion := toolRun(t, cp, map[string]any{"action": "resources", "region": "四川省"})
	if !strings.Contains(byRegion, "资源 2 条（共 2 条）") || strings.Contains(byRegion, "C20-SN") {
		t.Fatalf("地区过滤应只列四川的 2 条并报总数：%s", byRegion)
	}
	limited := toolRun(t, cp, map[string]any{"action": "resources", "limit": 2})
	if !strings.Contains(limited, "共 3 条，本次列 2 条；还有更多") {
		t.Fatalf("被截断时应报总数与还有更多：%s", limited)
	}
	clamped := toolRun(t, cp, map[string]any{"action": "resources", "limit": 500})
	if !strings.Contains(clamped, "资源 3 条（共 3 条）") || strings.Contains(clamped, "还有更多") {
		t.Fatalf("limit 超限应钳到 200 而不是回落 50：%s", clamped)
	}
	quotas := toolRun(t, cp, map[string]any{"action": "quotas", "limit": 5})
	if strings.Contains(quotas, "含量行 0") || !strings.Contains(quotas, "列表不带含量行") {
		t.Fatalf("定额列表不应再打印恒为 0 的含量行：%s", quotas)
	}
	items := toolRun(t, cp, map[string]any{"action": "items", "project_id": pid})
	if !strings.Contains(items, "id=") {
		t.Fatalf("清单行应带数字 id（classify/delete_items 都要用）：%s", items)
	}
}

// cost_audit：资源悬空附可改的回存骨架（整组含量行原样、悬空行标出）；定额引用
// 别的地区的资源给 INFO；费率>1 说清「5 是 5 倍」（V4 office_cost_feedback_test.go）。
func TestCostFeedbackCostAudit(t *testing.T) {
	s := v4sStore(t)
	ca := NewAuditTool(s)
	fbDicts(t, s, workcost.DictRegion, "四川省", "重庆市")
	fbDicts(t, s, workcost.DictSpecialty, "土壤修复")
	labor := fbSave(t, s, workcost.Resource{Code: "L01-3", Kind: workcost.KindLabor, Title: "普通工", Unit: "工日", CurrentPrice: 300, Region: "四川省"})
	if _, err := s.SaveQuota(workcost.Quota{Code: "D1", Title: "某工序", Unit: "m³", Specialty: "土壤修复",
		Items: []workcost.QuotaItem{{ResourceCode: labor.Code, Quantity: 0.5}, {ResourceCode: "NOI", Quantity: 0.02}}}, nil); err != nil {
		t.Fatal(err)
	}
	rates := workcost.RateSet{ManagementRate: 5}
	pid := fbProject(t, s, "旺平", rates, false)
	if err := s.UpdateBillProjectProfile(pid, "土壤修复", "重庆市", "2026-11"); err != nil {
		t.Fatalf("给项目标地区失败: %v", err)
	}
	if _, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "WP01", Title: "工序", Unit: "m³", Quantity: 10, QuotaCode: "D1"}); err != nil {
		t.Fatal(err)
	}

	out := toolRun(t, ca, map[string]any{"project_id": pid})
	for _, want := range []string{
		"[HARD] dangling_resource: 定额 D1 含量行引用资源 NOI 不存在",
		`"resource_code":"L01-3","quantity":0.5`, // 其余含量行原样带上，不丢
		`"resource_code":"NOI←改成在库编码","quantity":0.02`,
		`{"action":"save_quota","quota":{"code":"D1","items":[`,
		"[INFO] region_mismatch: 资源 L01-3「普通工」属「四川省」，与项目地区",
		"rate_over_one: 企业管理费 费率 5>1",
		"应填 0.05",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("机检回执缺 %q：\n%s", want, out)
		}
	}
	// region_mismatch 只在项目标了地区时才有意义：项目没标地区不该刷屏。
	if strings.Count(out, "region_mismatch") != 1 {
		t.Fatalf("region_mismatch 应恰 1 条：%s", out)
	}
}

// summary：分部小计、舍入口径写明、综合单价取到分再乘量、取费链走库内唯一实现
// （认「利润基数含规费」开关、逐段舍到分）（V4 office_cost_feedback_test.go）。
func TestCostFeedbackSummaryDivisionAndRounding(t *testing.T) {
	s := v4sStore(t)
	cp := NewTool(s, nil)
	res := fbSave(t, s, workcost.Resource{Code: "M1", Kind: workcost.KindMaterial, Title: "水泥", Unit: "t", CurrentPrice: 100.10})
	if _, err := s.SaveQuota(workcost.Quota{Code: "A", Title: "垫层", Unit: "m³",
		Items: []workcost.QuotaItem{{ResourceCode: res.Code, Quantity: 1}}}, nil); err != nil {
		t.Fatal(err)
	}
	rates := workcost.RateSet{ManagementRate: 0.05, RegulatoryRate: 0.02, ProfitRate: 0.04, TaxRate: 0.03}
	pid := fbProject(t, s, "舍入", rates, true) // 利润基数含规费
	it, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "WP01", Title: "垫层", Unit: "m³", Quantity: 100, QuotaCode: "A", Division: "A临建", ListPrice: 33.00})
	if err != nil {
		t.Fatal(err)
	}
	// 定额自身工程量 33.3：全精度合价 3333.33；取到分的单价 33.33 × 100 = 3333.00。
	// 原表综合单价快照故意写成 33.00：summary 逐行点名与快照的差。
	if _, err := s.AttachBillQuotaLink(it.ID, "A", 33.3); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "WP02", Title: "围挡", Unit: "m", Quantity: 10, PriceOverride: 50, Division: "B措施"}); err != nil {
		t.Fatal(err)
	}

	out := toolRun(t, cp, map[string]any{"action": "summary", "project_id": pid})
	// 直接费 3333.00 + 500.00 = 3833.00；管理费 191.65；规费 76.66；
	// 利润 =（3833.00 + 191.65 + 76.66）× 4% = 164.05；税前 4265.36；税 127.96；含税 4393.32。
	for _, want := range []string{
		"综合单价=33.33 合价=3333.00",
		"导入快照=33.00（差 +0.33）",
		// 2026-12-01：差 0.33 超出 ±0.01，点名「其余 1 行要查」（舍入位次差另计）。
		"不一致 1 行（其中 0 行只差 ±0.01，属舍入位次差、不用查；其余 1 行要查），按工程量合计差 +33.00",
		"综合单价=50.00 合价=500.00",
		"── 分部小计（人材机直接费）──",
		"- A临建：3333.00（1 行）",
		"- B措施：500.00（1 行）",
		"人材机直接费=3833.00",
		"管理费=191.65｜利润=164.05｜规费=76.66｜税前=4265.36｜增值税=127.96",
		"含税合计=4393.32",
		"舍入口径：",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("summary 缺 %q：\n%s", want, out)
		}
	}
}

// TestCostProjectExactKeyword cost_project 的 exact=true（2026-11-27 AI 反馈 #8）：
// 只认字面匹配、不混语义近似；按编码稳定排序并可翻页；回执给字面匹配总数，翻到头
// 如实说（V4 office_cost_exact_test.go；searcher 传 nil，与 V4 测试 App 无索引时退化一致）。
func TestCostProjectExactKeyword(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
	fbDicts(t, s, workcost.DictSpecialty, "土壤修复")
	for _, r := range []workcost.Resource{
		{Code: "HNT-1", Kind: workcost.KindMaterial, Title: "商品混凝土 C30", Unit: "m³"},
		{Code: "HNT-2", Kind: workcost.KindMaterial, Title: "商品混凝土 C35", Unit: "m³"},
		{Code: "SN-1", Kind: workcost.KindMaterial, Title: "水泥", Unit: "t"},
	} {
		fbSave(t, s, r)
	}
	for _, q := range []workcost.Quota{
		{Code: "DC-1", Title: "混凝土垫层", Unit: "m³", Specialty: "土壤修复"},
		{Code: "DC-2", Title: "混凝土基础", Unit: "m³", Specialty: "土壤修复"},
		{Code: "QT-1", Title: "砌砖墙", Unit: "m³", Specialty: "土壤修复"},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}

	all := toolRun(t, cp, map[string]any{"action": "quotas", "keyword": "混凝土", "exact": true})
	if !strings.Contains(all, "定额 2 条（字面匹配共 2 条，本次第 1~2 条）") || strings.Contains(all, "还有更多") || strings.Contains(all, "语义") {
		t.Fatalf("字面匹配应给总数、不提语义：%s", all)
	}
	page1 := toolRun(t, cp, map[string]any{"action": "quotas", "keyword": "混凝土", "exact": true, "limit": 1})
	if !strings.Contains(page1, "定额 1 条（字面匹配共 2 条，本次第 1~1 条；还有更多——offset=1 续读下页）") {
		t.Fatalf("字面匹配应可翻页：%s", page1)
	}
	page2 := toolRun(t, cp, map[string]any{"action": "quotas", "keyword": "混凝土", "exact": true, "limit": 1, "offset": 1})
	if !strings.Contains(page2, "本次第 2~2 条）") || strings.Contains(page2, "还有更多") {
		t.Fatalf("末页不该再说还有更多：%s", page2)
	}
	end := toolRun(t, cp, map[string]any{"action": "quotas", "keyword": "混凝土", "exact": true, "limit": 1, "offset": 5})
	if !strings.Contains(end, "字面匹配共 2 条，offset=5 已到末尾") {
		t.Fatalf("翻过头应如实说：%s", end)
	}
	// 不带 exact 的关键词模式：融合排序没有稳定全序，不给总数与翻页。
	hybrid := toolRun(t, cp, map[string]any{"action": "quotas", "keyword": "混凝土"})
	if strings.Contains(hybrid, "字面匹配") || !strings.Contains(hybrid, "定额 2 条") {
		t.Fatalf("常规关键词模式口径不变：%s", hybrid)
	}
	// 字面没有的不召回。
	none := toolRun(t, cp, map[string]any{"action": "quotas", "keyword": "砼", "exact": true})
	if !strings.Contains(none, "定额库无匹配") || !strings.Contains(none, "exact=true") {
		t.Fatalf("字面没有就报无匹配：%s", none)
	}
	// 工料机同理，过滤照常生效。
	res := toolRun(t, cp, map[string]any{"action": "resources", "keyword": "混凝土", "exact": true})
	if !strings.Contains(res, "资源 2 条（字面匹配共 2 条，本次第 1~2 条）") {
		t.Fatalf("工料机字面匹配：%s", res)
	}
	if res := toolRun(t, cp, map[string]any{"action": "resources", "keyword": "混凝土", "exact": true, "kind": "机械"}); !strings.Contains(res, "工料机库无匹配") {
		t.Fatalf("类型过滤应照常生效：%s", res)
	}
	// exact 不带 keyword 不生效，照旧是列表模式。
	lst := toolRun(t, cp, map[string]any{"action": "resources", "exact": true})
	if !strings.Contains(lst, "资源 3 条（共 3 条）") {
		t.Fatalf("不带 keyword 的 exact 应退回列表模式：%s", lst)
	}
}

// TestXlsxAuditFingerprintAndLayout xlsx 指纹+版面确定性检查（5.1/5.2；V4
// office_cost_fieldback_test.go）。V4 断言被测对象 xlsxAuditTool（app 包）→ V5 该工具
// 迁在 internal/officetools（XlsxAuditTool，旁车注册面同件），本包经导出构造器复用
// 同一实现（xlsx_audit 的旁车注册在 cost 旁车，归 costtools 对账组）。
func TestXlsxAuditFingerprintAndLayout(t *testing.T) {
	dir := t.TempDir()
	p := filepath.Join(dir, "测算.xlsx")
	f := excelize.NewFile()
	// 12 列长表 + 默认纵向（不设 FitToWidth）——实测「整册压成单列」形态。
	for c := 1; c <= 12; c++ {
		cell, _ := excelize.CoordinatesToCellName(c, 1)
		_ = f.SetCellValue("Sheet1", cell, c)
	}
	if err := f.SaveAs(p); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()
	out, err := officetools.NewXlsxAuditTool(t.TempDir()).Execute(context.Background(), ormJSON(t, map[string]any{"path": p}))
	if err != nil {
		t.Fatalf("xlsx_audit 失败: %v", err)
	}
	for _, want := range []string{"文件指纹：size=", "sha16=", "版面检查", "12 列", "⚠ 长表纵向且未按宽适应"} {
		if !strings.Contains(out, want) {
			t.Errorf("回执缺 %q：\n%s", want, out)
		}
	}
	// 修复面：横向+FitToWidth=1 → 告警消失、指纹仍在。
	f2 := excelize.NewFile()
	for c := 1; c <= 12; c++ {
		cell, _ := excelize.CoordinatesToCellName(c, 1)
		_ = f2.SetCellValue("Sheet1", cell, c)
	}
	_ = f2.SetPageLayout("Sheet1", &excelize.PageLayoutOptions{
		Orientation: strPtr("landscape"), FitToWidth: intPtr(1), FitToHeight: intPtr(0),
	})
	if err := f2.SaveAs(p); err != nil {
		t.Fatal(err)
	}
	_ = f2.Close()
	out2, err := officetools.NewXlsxAuditTool(t.TempDir()).Execute(context.Background(), ormJSON(t, map[string]any{"path": p}))
	if err != nil {
		t.Fatalf("xlsx_audit2 失败: %v", err)
	}
	if strings.Contains(out2, "⚠") {
		t.Fatalf("横向+FitToWidth 不应告警：\n%s", out2)
	}
	if !strings.Contains(out2, "版面无告警") || !strings.Contains(out2, "landscape") {
		t.Fatalf("修复面应报无告警+横向：\n%s", out2)
	}
}
