package costlib

// v4_helpers_test.go — V4 造价工具测试的移植夹具（源：C:\AI\wubigrok\internal\app
// 的 gaea_workcost_test.go / office_cost_library_test.go / office_cost_import_test.go /
// office_cost_library_rules_test.go / office_cost_feedback_test.go / office_cost_payload_files_test.go
// 各自的测试助手，合并到本文件；函数名与 V4 保持一致，方便逐段对照）。
//
// V4→V5 的两处夹具换底（均为 README 声明的 V5 口径，非测试断言改动）：
//   - workcostTestApp（V4 App 注入 hubWorkcostStore）→ v4Store：t.TempDir() 临时库
//     + workcost.Open（与 rollback_regression_test.go 同款），工具走 NewLibraryTool
//     注入 store 与 workRoot；
//   - ga.cfg.Workspace → LibraryTool.workRoot（V4 的宿主工作区配置在旁车是构造参数）。

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/costtools"
	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/vecindex"
	"gaea-sidecar/internal/workcost"
)

// v4Store 隔离的临时造价库（V4 workcostTestApp 的旁车形态：App 缝在旁车不存在，
// store 直接注入工具）。
func v4Store(t *testing.T) *workcost.Store {
	t.Helper()
	s, _ := v4StoreDB(t)
	return s
}

// v4StoreDB 同上，另给底层库句柄（cost_project 的关键词检索要开 searcher）。
func v4StoreDB(t *testing.T) (*workcost.Store, *sql.DB) {
	t.Helper()
	dir := t.TempDir()
	gdb := db.GetDatabase(dir)
	if gdb == nil {
		t.Fatal("GetDatabase 返回 nil")
	}
	store := workcost.Open(gdb)
	if !store.Available() {
		t.Fatal("临时造价库不可用")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(dir) })
	return store, gdb
}

// v4CostProject cost_project 只读工具（searcher 与 V4 测试 App 同款退化：无向量
// 模型绑定，关键词口径——V4 的 hubWorkcostStore + costSearcher 无索引时的形态）。
func v4CostProject(t *testing.T, s *workcost.Store, gdb *sql.DB) *costtools.Tool {
	t.Helper()
	return costtools.NewTool(s, workcost.NewSearcher(s, vecindex.Open(gdb), nil, nil))
}

// v4Lib 造价库维护工具：store 注入 + 临时工作区（V4 的 costLibraryTool{a: a}）。
func v4Lib(t *testing.T, s *workcost.Store) *LibraryTool {
	t.Helper()
	return NewLibraryTool(s, t.TempDir())
}

// clRun 执行 cost_library 并断言成功（V4 office_cost_library_test.go 同名助手）。
//
// V4 断言：写入口经宿主 PersistWrite 审批 + hardAsk 确认卡，测试进程里自动放行；
// V5：confirm 写入闸（sidecar/README.md「confirm 写入闸」节）——夹具对没带 confirm
// 的调用一律注入 confirm:true，等价于 V4 宿主审批通过。dry_run:true 的调用注入后
// 仍按演练走（dispatch 的演练分支以 DryRun 为准），V4 的演练断言不受影响；V5 的
// 「无原生演练形态」动作（dict_add/measure_add/import_commit 等）在 V4 里有演练
// 形态，注入 confirm 正是把 V4 的演练路径还原出来。闸自身的拒绝行为由 V5 回归
// 测试（rollback_regression_test.go）钉，本组测试不重复。
func clRun(t *testing.T, tl interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, args map[string]any) (string, error) {
	t.Helper()
	if _, ok := args["confirm"]; !ok {
		args["confirm"] = true
	}
	b, err := json.Marshal(args)
	if err != nil {
		t.Fatalf("序列化入参失败: %v", err)
	}
	return tl.Execute(context.Background(), b)
}

// clMust 执行并断言回执含 want（V4 同名助手，confirm 注入口径同 clRun）。
func clMust(t *testing.T, tl interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, args map[string]any, want string) string {
	t.Helper()
	out, err := clRun(t, tl, args)
	if err != nil {
		t.Fatalf("cost_library %v 失败: %v", args["action"], err)
	}
	if !strings.Contains(out, want) {
		t.Fatalf("回执缺 %q：%s", want, out)
	}
	return out
}

// clMustFail 执行并断言被拒绝且错误含 want（V4 同名助手）。
func clMustFail(t *testing.T, tl interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, args map[string]any, want string) {
	t.Helper()
	out, err := clRun(t, tl, args)
	if err == nil {
		t.Fatalf("cost_library %v 应被拒绝，却成功：%s", args["action"], out)
	}
	if !strings.Contains(err.Error(), want) {
		t.Fatalf("错误应含 %q，得到：%v", want, err)
	}
}

// clRunRaw 原始 JSON 串执行（测重复键必须绕开 map 序列化；V4 同款，不注入 confirm）。
func clRunRaw(t *testing.T, tl interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, raw string) (string, error) {
	t.Helper()
	return tl.Execute(context.Background(), json.RawMessage(raw))
}

// clJSON 序列化入参（V4 同名助手）。
func clJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("序列化失败: %v", err)
	}
	return string(b)
}

// clSeed 建一条引用链：工料机 R ← 定额 A（含量行）+ 定额 B（零含量）；项目 P
// 的清单行 WP01 挂 A+B（带原表单价快照）。V4 同款。
func clSeed(t *testing.T, s *workcost.Store) (r *workcost.Resource, pid int64, item workcost.BillItem) {
	t.Helper()
	res, err := s.SaveResource(workcost.Resource{Kind: workcost.KindMaterial, Title: "C20商品混凝土", Unit: "m³", BasePrice: 450, CurrentPrice: 460})
	if err != nil {
		t.Fatalf("建工料机失败: %v", err)
	}
	for _, q := range []workcost.Quota{
		{Code: "A", Title: "垫层", Unit: "m³", Items: []workcost.QuotaItem{{ResourceCode: res.Code, Quantity: 1.02}}},
		{Code: "B", Title: "压实", Unit: "m³"},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatalf("建定额 %s 失败: %v", q.Code, err)
		}
	}
	// 直接走 store 建项目（工具的 create_project 在下面的用例里单独验）。
	var rates workcost.RateSet
	pid, err = s.UpsertBillProject("测算P", "", "", "", "", "", &rates, false, 0)
	if err != nil {
		t.Fatalf("建项目失败: %v", err)
	}
	it, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "WP01", Title: "垫层浇筑", Unit: "m³", Quantity: 100, QuotaCode: "A", ListPrice: 520})
	if err != nil {
		t.Fatalf("建清单行失败: %v", err)
	}
	for _, c := range []string{"A", "B"} {
		if _, err := s.AttachBillQuotaLink(it.ID, c, 0); err != nil {
			t.Fatalf("挂接定额 %s 失败: %v", c, err)
		}
	}
	return res, pid, it
}

// fileMissing V4 同名助手（fixture 不在即失败，不静默跳过）。
func fileMissing(p string) bool {
	_, err := os.Stat(p)
	return err != nil
}

// v4YanjiangFixture 沿江包1 三级树表金样（V4 在 gaea/workcost/testdata 下；V5 旁车
// 的同一份在 internal/workcost/testdata，逐字节拷贝）。
func v4YanjiangFixture(t *testing.T) string {
	t.Helper()
	fixture, err := filepath.Abs(filepath.Join("..", "workcost", "testdata", "沿江包1成本测算表_三级树表.xlsx"))
	if err != nil || fileMissing(fixture) {
		t.Fatalf("夹具不可用（%v）", err)
	}
	return fixture
}

// v4SampleBook 内嵌测算样表写到临时文件（V4 直接读 skill 包的 assets 路径；V5
// 样表随 costlib go:embed 走，这里落盘给 excelize.OpenFile 用）。
func v4SampleBook(t *testing.T) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "cost-estimate-sample.xlsx")
	if err := os.WriteFile(path, CostEstimateSampleXLSX(), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

// impBook 造一份「不是标准五表」的资料：列序、表名都和模版不一样，且工料机价格表里
// 夹着一行整格同一段话的说明。模型读表时自己判断那不是工料机，不提交它。V4 同款。
func impBook(t *testing.T) string {
	t.Helper()
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()
	if err := f.SetSheetName("Sheet1", "封面"); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"工料机价格", "综合单价", "费用汇总"} {
		if _, err := f.NewSheet(name); err != nil {
			t.Fatal(err)
		}
	}
	row := func(sheet, cell string, vals []interface{}) {
		t.Helper()
		if err := f.SetSheetRow(sheet, cell, &vals); err != nil {
			t.Fatal(err)
		}
	}
	row("封面", "A1", []interface{}{"某某地块修复成本测算"})
	row("封面", "A3", []interface{}{"地点", "四川乐山"})
	row("工料机价格", "A1", []interface{}{"编码", "类别", "名称", "规格", "单位", "不含税单价", "来源"})
	row("工料机价格", "A2", []interface{}{"L01", "人工", "普工", "", "工日", 180, "市场"})
	row("工料机价格", "A3", []interface{}{"C20", "材料", "商品混凝土", "C20", "m³", 430, "信息价"})
	// 第 4 行是说明：整格同一段话（真实资料与真实库里都有这种行）。
	note := "F列输入为蓝字黄底。台班、车次、砖砌体为公式。改柴油价后一起变。"
	if err := f.MergeCell("工料机价格", "A4", "G4"); err != nil {
		t.Fatal(err)
	}
	for _, c := range []string{"A4", "B4", "C4", "D4", "E4", "F4", "G4"} {
		if err := f.SetCellValue("工料机价格", c, note); err != nil {
			t.Fatal(err)
		}
	}
	row("工料机价格", "A5", []interface{}{"EXC", "机械", "挖掘机台班", "1.0m³", "台班", 1773.3, "台班公式"})
	row("综合单价", "A1", []interface{}{"序号", "清单编码", "项目名称", "单位", "行类", "资源编码", "资源名称", "消耗单位", "消耗量", "单价", "合价"})
	row("综合单价", "A2", []interface{}{1, "WP01", "垫层", "m³", "汇总", "", "", "", "", "", 528.6})
	row("综合单价", "A3", []interface{}{"1.1", "WP01", "垫层", "m³", "人工", "L01", "普工", "工日", 0.5, 180, 90})
	row("综合单价", "A4", []interface{}{"1.2", "WP01", "垫层", "m³", "材料", "C20", "商品混凝土", "m³", 1.02, 430, 438.6})
	row("费用汇总", "A1", []interface{}{"序号", "分部", "编码", "项目名称", "项目特征", "单位", "工程量", "综合单价"})
	row("费用汇总", "A2", []interface{}{1, "A临建", "WP01", "垫层", "C20 垫层", "m³", 100, 528.6})
	path := filepath.Join(t.TempDir(), "某某地块成本测算.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	return path
}

// impOpen 开一次导入并取回会话 id。extra 里的键覆盖默认入参（project / controls）。V4 同款。
func impOpen(t *testing.T, tl *LibraryTool, source string, extra map[string]any) string {
	t.Helper()
	args := map[string]any{"action": "import_open", "source": source, "project": map[string]any{
		"name": "某某地块修复", "specialty": "土壤修复", "region": "四川省", "price_period": "2026年6月",
	}}
	for k, v := range extra {
		args[k] = v
	}
	out := clMust(t, tl, args, "已开导入：imp-")
	m := regexp.MustCompile(`imp-\d+`).FindString(out)
	if m == "" {
		t.Fatalf("回执里应有会话号：%s", out)
	}
	return m
}

// impResources 模型整理好的工料机行（每行带来源位置）。说明行（工料机价格 第 4 行）不提交。
func impResources() []map[string]any {
	return []map[string]any{
		{"code": "L01", "kind": "人工", "title": "普工", "unit": "工日", "price": 180, "src": map[string]any{"sheet": "工料机价格", "row": 2}},
		{"code": "C20", "kind": "材料", "title": "商品混凝土", "spec": "C20", "unit": "m³", "price": 430, "src": map[string]any{"sheet": "工料机价格", "row": 3}},
		{"code": "EXC", "kind": "机械", "title": "挖掘机台班", "spec": "1.0m³", "unit": "台班", "price": 1773.3, "src": map[string]any{"sheet": "工料机价格", "row": 5}},
	}
}

// impQuotas 模型整理好的定额：汇总行是定额本体，明细行是含量行（各带来源位置）。
func impQuotas() []map[string]any {
	return []map[string]any{{
		"code": "WP01", "title": "垫层", "unit": "m³", "src": map[string]any{"sheet": "综合单价", "row": 2},
		"items": []map[string]any{
			{"resource_code": "L01", "quantity": 0.5, "src": map[string]any{"sheet": "综合单价", "row": 3}},
			{"resource_code": "C20", "quantity": 1.02, "src": map[string]any{"sheet": "综合单价", "row": 4}},
		},
	}}
}

// impBill 模型整理好的一条清单行（综合单价现算 0.5×180 + 1.02×430 = 528.6）。
func impBill(code string, quantity, listPrice float64) map[string]any {
	return map[string]any{
		"code": code, "title": "垫层", "unit": "m³", "division": "A临建", "quantity": quantity,
		"quota_code": "WP01", "feature": "C20 垫层", "list_price": listPrice,
		"src": map[string]any{"sheet": "费用汇总", "row": 2},
	}
}

// impDict 收进口径字典（V4 同名助手）。
func impDict(t *testing.T, s *workcost.Store) {
	t.Helper()
	for _, d := range []workcost.DictItem{
		{Kind: workcost.DictSpecialty, Name: "土壤修复"},
		{Kind: workcost.DictRegion, Name: "四川省"},
	} {
		if err := s.DictAdd(d); err != nil {
			t.Fatal(err)
		}
	}
}

// impAdd 分批入暂存（V4 同名助手）。
func impAdd(t *testing.T, tl *LibraryTool, id, kind string, rows []map[string]any) string {
	t.Helper()
	return clMust(t, tl, map[string]any{"action": "import_add", "import_id": id, kind: rows}, "退回 0")
}

// impTreeBook 三级树表资料（现行样表的形态）：换算系数在定额行「工程量」列，
// 明细行的含量在同一个「工程量」列。清单 Q01 垫层 = D-A1（系数 1.5，单价 528.60）
// + D-A2（系数 0.5，单价 35.47）= 810.64。V4 同款。
func impTreeBook(t *testing.T) string {
	t.Helper()
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()
	if err := f.SetSheetName("Sheet1", "工料机价格"); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"综合单价", "清单"} {
		if _, err := f.NewSheet(name); err != nil {
			t.Fatal(err)
		}
	}
	row := func(sheet, cell string, vals []interface{}) {
		t.Helper()
		if err := f.SetSheetRow(sheet, cell, &vals); err != nil {
			t.Fatal(err)
		}
	}
	row("工料机价格", "A3", []interface{}{"编码", "自有码", "类别", "名称", "规格/计算式", "单位", "不含税单价（元）", "来源", "备注"})
	row("工料机价格", "A4", []interface{}{"L01", "", "人工", "普工", "", "工日", 180, "市场"})
	row("工料机价格", "A5", []interface{}{"C20", "", "材料", "商品混凝土", "C20", "m³", 430, "信息价"})
	row("工料机价格", "A6", []interface{}{"EXC", "", "机械", "挖掘机台班", "1.0m³", "台班", 1773.3, "台班公式"})
	row("综合单价", "A3", []interface{}{"序号", "层级", "编码", "名称", "单位", "工程量", "单价", "金额", "清单工程量", "合价", "人工", "材料", "机械", "备注"})
	row("综合单价", "A4", []interface{}{1, "清单", "Q01", "垫层", "m³", 1, 810.64, 810.64, 100, 81064})
	row("综合单价", "A5", []interface{}{"1.1", "定额", "D-A1", "垫层浇筑", "m³", 1.5, 528.6, 528.6})
	row("综合单价", "A6", []interface{}{"1.1.1", "人工", "L01", "普工", "工日", 0.5, 180, 90})
	row("综合单价", "A7", []interface{}{"1.1.2", "材料", "C20", "商品混凝土", "m³", 1.02, 430, 438.6})
	row("综合单价", "A8", []interface{}{"1.2", "定额", "D-A2", "垫层夯实", "m³", 0.5, 35.47, 35.47})
	row("综合单价", "A9", []interface{}{"1.2.1", "机械", "EXC", "挖掘机台班", "台班", 0.02, 1773.3, 35.47})
	row("清单", "A3", []interface{}{"序号", "分部", "编码", "项目名称", "工序特征", "单位", "工程量", "综合单价", "合价（元）"})
	row("清单", "A4", []interface{}{1, "A临建", "Q01", "垫层", "", "m³", 100, 810.64, 81064})
	path := filepath.Join(t.TempDir(), "三级树表资料.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	return path
}

// ruleSeed 给隔离库收进字典，并建一条引用链：工料机 ← 定额 A（土壤修复）← 项目 P
// 的清单行 WP01。返回项目 id 与清单行。V4 同款。
func ruleSeed(t *testing.T, s *workcost.Store) (int64, workcost.BillItem) {
	t.Helper()
	for _, d := range []workcost.DictItem{
		{Kind: workcost.DictSpecialty, Name: "土壤修复"},
		{Kind: workcost.DictSpecialty, Name: "市政"},
		{Kind: workcost.DictRegion, Name: "四川省"},
	} {
		if err := s.DictAdd(d); err != nil {
			t.Fatalf("收进字典失败: %v", err)
		}
	}
	res, err := s.SaveResource(workcost.Resource{Kind: workcost.KindMaterial, Title: "C20商品混凝土", Unit: "m³", BasePrice: 450, CurrentPrice: 460})
	if err != nil {
		t.Fatalf("建工料机失败: %v", err)
	}
	if _, err := s.SaveQuota(workcost.Quota{Code: "A", Title: "垫层", Unit: "m³", Specialty: "土壤修复",
		Items: []workcost.QuotaItem{{ResourceCode: res.Code, Quantity: 1.02}}}, nil); err != nil {
		t.Fatalf("建定额失败: %v", err)
	}
	var rates workcost.RateSet
	pid, err := s.UpsertBillProject("测算P", "", "", "", "", "", &rates, false, 0)
	if err != nil {
		t.Fatalf("建项目失败: %v", err)
	}
	it, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: "WP01", Title: "垫层浇筑", Unit: "m³", Quantity: 100, QuotaCode: "A"})
	if err != nil {
		t.Fatalf("建清单行失败: %v", err)
	}
	if _, err := s.AttachBillQuotaLink(it.ID, "A", 0); err != nil {
		t.Fatal(err)
	}
	return pid, it
}

// c20Code 找 ruleSeed 建的 C20 工料机编码（V4 同名助手）。
func c20Code(t *testing.T, s *workcost.Store) string {
	t.Helper()
	list, err := s.ListResources("", "C20")
	if err != nil || len(list) == 0 {
		t.Fatalf("找不到 C20 工料机: %v %+v", err, list)
	}
	return list[0].Code
}

// mustProjects V4 同名助手。
func mustProjects(t *testing.T, s *workcost.Store) []workcost.BillProject {
	t.Helper()
	projects, err := s.BillProjects()
	if err != nil {
		t.Fatal(err)
	}
	return projects
}

// fbDicts / fbSave / fbProject / mergeKeys / toolRun：V4 office_cost_feedback_test.go
// 同名助手（feedback 批的播种与执行）。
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

// toolRun 跑任意工具并要求成功（V4 同名助手；confirm 注入口径同 clRun——V4 的
// 宿主审批在旁车由 confirm 闸承担）。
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

// mergeKeys 把 extra 并进 base（返回新表）。V4 同名助手。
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

// ormJSON 序列化入参（V4 office_runmode_test.go 同名助手）。
func ormJSON(t *testing.T, v any) json.RawMessage {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return b
}

// parseID 从建档回执里抠项目 id（"项目已建档：#3 ..."）。V4 同名助手。
func parseID(t *testing.T, out string) int64 {
	t.Helper()
	i := strings.Index(out, "#")
	if i < 0 {
		t.Fatalf("回执缺项目 id：%s", out)
	}
	j := i + 1
	for j < len(out) && out[j] >= '0' && out[j] <= '9' {
		j++
	}
	var id int64
	if _, err := fmt.Sscan(out[i+1:j], &id); err != nil {
		t.Fatalf("解析项目 id 失败（%s）: %v", out, err)
	}
	return id
}

// clTempWS 给测试一个临时工作区（V4 用 ga.cfg.Workspace 指过去；V5 workRoot 是
// LibraryTool 构造参数，这里返回目录供 v4Lib 传入）。载荷文件只认工作区内的路径。
func clTempWS(t *testing.T) string {
	t.Helper()
	return t.TempDir()
}

// clWriteWS 在工作区内写一个载荷文件，返回工作区相对路径（V4 同名助手）。
func clWriteWS(t *testing.T, ws, rel, body string) string {
	t.Helper()
	abs := filepath.Join(ws, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(abs, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	return rel
}
