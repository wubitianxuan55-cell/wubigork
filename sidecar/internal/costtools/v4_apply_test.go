package costtools

// v4_apply_test.go — 移植 V4 office_cost_library_test.go / office_cost_library_rules_test.go /
// office_cost_apply_factors_test.go / office_cost_measure_contract_test.go 里 cost_project_apply
// 主体的四个测试（V4 源文件是 app 包一族；V5 按「测试落被测对象所在包」归到 costtools）。
// 测试函数名与 V4 逐字一致。全部走隔离库，不碰用户正式库。
//
// V4→V5 夹具换底：workcostTestApp（App 注入 hubWorkcostStore）→ v4sStore（t.TempDir()
// 临时库 + workcost.Open，与 costlib 侧同款）；costProjectApplyTool{a: a} → NewApplyTool。
// V4 断言：写入口经宿主 PersistWrite 审批 + hardAsk 确认卡，测试进程里自动放行；
// V5：confirm 写入闸（apply.go 包头注释 / sidecar/README.md「confirm 写入闸」节）——
// v4aRun 夹具对没带 dry_run 的调用注入 confirm:true，等价于 V4 宿主审批通过；
// 显式 dry_run:true 的调用不改（闸对 dry_run 只演不写，与 V4 行为一致）。

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"gaea-sidecar/internal/costlib"
	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/vecindex"
	"gaea-sidecar/internal/workcost"
)

// v4sStore 隔离的临时造价库（costlib 侧 v4Store 的同款，测试包不共享文件只能各持一份）。
func v4sStore(t *testing.T) *workcost.Store {
	t.Helper()
	s, _ := v4sStoreDB(t)
	return s
}

// v4sStoreDB 同上，另给底层库句柄（cost_project 的关键词检索要开 searcher）。
func v4sStoreDB(t *testing.T) (*workcost.Store, *sql.DB) {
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

// v4sCostProject cost_project 只读工具（searcher 与 V4 测试 App 同款退化：无向量
// 模型绑定，关键词口径）。quotas/resources/bills 走 Searcher，nil searcher 会报
// 「工料法存储不可用」（search.go runSearch fail-closed）。
func v4sCostProject(t *testing.T, s *workcost.Store, gdb *sql.DB) *Tool {
	t.Helper()
	return NewTool(s, workcost.NewSearcher(s, vecindex.Open(gdb), nil, nil))
}

// v4aRun 跑 cost_project_apply（confirm 注入口径见文件头注释；一律注入——V4 的
// 演练调用在 V5 闸下也要 confirm 才能走到 dispatch 的演练分支）。
func v4aRun(t *testing.T, tl interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, args map[string]any) (string, error) {
	t.Helper()
	if _, ok := args["confirm"]; !ok {
		args["confirm"] = true
	}
	b, err := json.Marshal(args)
	if err != nil {
		t.Fatal(err)
	}
	return tl.Execute(context.Background(), b)
}

// v4aMust 跑 cost_project_apply 并要求成功（cost_audit 只读复用同一助手）。
func v4aMust(t *testing.T, tl interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, args map[string]any) string {
	t.Helper()
	out, err := v4aRun(t, tl, args)
	if err != nil {
		t.Fatalf("cost_project_apply %v 失败: %v", args["action"], err)
	}
	return out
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

// ormJSON 序列化入参（V4 office_runmode_test.go 同名助手）。
func ormJSON(t *testing.T, v any) json.RawMessage {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return b
}

// v4ApplySeed V4 office_cost_library_rules_test.go ruleSeed 的等价播种（V4 的
// ruleSeed 在 costlib 测试夹具里，测试包不可导入，这里按同字段复刻）：收字典 +
// 工料机 ← 定额 A（土壤修复）← 项目 P 的清单行 WP01。返回项目 id 与清单行。
func v4ApplySeed(t *testing.T, s *workcost.Store) (int64, workcost.BillItem) {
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

// TestCostProjectApplySaveItemsKeepsSnapshotAndLinks 三个缺陷的回归钉：
// ① 改写已有行不清原表单价；② quota_codes 真正落引用表（整体替换，回执点名
// 被解除的挂接）；③ 没提交挂接字段=不动挂接；④ update_rates 只改传入字段。
func TestCostProjectApplySaveItemsKeepsSnapshotAndLinks(t *testing.T) {
	s := v4sStore(t)
	apply := NewApplyTool(s, t.TempDir())
	res, err := s.SaveResource(workcost.Resource{Kind: workcost.KindLabor, Title: "普工", Unit: "工日", BasePrice: 100})
	if err != nil {
		t.Fatalf("保存资源失败: %v", err)
	}
	for _, code := range []string{"Q1", "Q2", "Q3"} {
		if _, err := s.SaveQuota(workcost.Quota{Code: code, Title: "定额" + code, Unit: "m³",
			Items: []workcost.QuotaItem{{ResourceCode: res.Code, Quantity: 0.1}}}, nil); err != nil {
			t.Fatalf("保存定额 %s 失败: %v", code, err)
		}
	}
	run := func(args map[string]any) string {
		t.Helper()
		out, err := v4aRun(t, apply, args)
		if err != nil {
			t.Fatalf("cost_project_apply %v 失败: %v", args["action"], err)
		}
		return out
	}
	pid := parseID(t, v4aMust(t, apply, map[string]any{"action": "create_project", "name": "回归钉", "management_rate": 0.1, "tax_rate": 0.09}))

	// ② quota_codes 落引用表：三条挂接全部可见。
	run(map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{
		{"code": "WP01", "title": "挖土", "unit": "m³", "quantity": 10, "quota_code": "Q1", "quota_codes": []string{"Q2", "Q3"}, "list_price": 88.5},
	}})
	item, _ := s.FindBillItem(pid, "WP01")
	if item == nil || len(item.QuotaCodes) != 3 || item.ListPrice != 88.5 {
		t.Fatalf("首写后应挂 3 条定额且原表单价 88.5，得到 %+v", item)
	}
	// ① 只改名称、不带 list_price：原表单价保持。
	// ③ 不提交挂接字段：挂接不动。
	out := run(map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{
		{"code": "WP01", "title": "挖土（改名）", "unit": "m³", "quantity": 10},
	}})
	if strings.Contains(out, "解除了") {
		t.Fatalf("没提交挂接字段不应解除任何挂接：%s", out)
	}
	item, _ = s.FindBillItem(pid, "WP01")
	if item.Title != "挖土（改名）" || item.ListPrice != 88.5 || len(item.QuotaCodes) != 3 || item.QuotaCode != "Q1" {
		t.Fatalf("改名后应保原表单价与 3 条挂接，得到 %+v", item)
	}
	// 整体替换：只带回主定额 → 其余两条解除，回执点名。
	out = run(map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{
		{"code": "WP01", "title": "挖土（改名）", "unit": "m³", "quantity": 10, "quota_code": "Q1"},
	}})
	if !strings.Contains(out, "解除了 2 条") {
		t.Fatalf("整体替换应点名解除 2 条挂接：%s", out)
	}
	item, _ = s.FindBillItem(pid, "WP01")
	if len(item.QuotaCodes) != 1 || item.QuotaCodes[0] != "Q1" {
		t.Fatalf("替换后应只剩 Q1，得到 %v", item.QuotaCodes)
	}
	// 显式清空挂接（传空串主定额）：2026-11-30 起不再有「退回手填行」——清单只能挂
	// 定额，整批拒绝，原有挂接保持不变。
	bh, _ := json.Marshal(map[string]any{"action": "save_items", "confirm": true, "project_id": pid, "items": []map[string]any{
		{"code": "WP01", "title": "挖土（改名）", "unit": "m³", "quantity": 10, "quota_code": "", "price_override": 30},
	}})
	if out, err := apply.Execute(context.Background(), bh); err == nil || !strings.Contains(err.Error()+out, "清单只能挂定额") {
		t.Fatalf("显式清空定额应整批拒绝，got err=%v out=%s", err, out)
	}
	item, _ = s.FindBillItem(pid, "WP01")
	if item.QuotaCode != "Q1" || len(item.QuotaCodes) != 1 {
		t.Fatalf("被拒后挂接应保持 Q1，得到 %+v", item)
	}

	// ④ update_rates 只改传入字段。
	run(map[string]any{"action": "update_rates", "project_id": pid, "tax_rate": 0.03})
	projects, _ := s.BillProjects()
	for _, p := range projects {
		if p.ID != pid {
			continue
		}
		if p.TaxRate != 0.03 || p.ManagementRate != 0.1 {
			t.Fatalf("update_rates 只应改税率：税=%v 管=%v", p.TaxRate, p.ManagementRate)
		}
		if p.RegulatoryRate != 0 || p.ProfitRate != 0 {
			t.Fatalf("未传的规费/利润应保持建项目时的 0，得到 规=%v 利=%v", p.RegulatoryRate, p.ProfitRate)
		}
	}
	// 一个费率字段都不传：拒绝（不做无效写入）。
	if _, err := apply.Execute(context.Background(), []byte(clJSON(t, map[string]any{"action": "update_rates", "confirm": true, "project_id": pid}))); err == nil {
		t.Fatal("update_rates 不带任何费率字段应被拒绝")
	}
}

// clJSON 序列化入参（V4 office_cost_library_test.go 同名助手）。
func clJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("序列化失败: %v", err)
	}
	return string(b)
}

// TestCostProjectApplySpecialty 建项目带专业/地区/计价期（规范值，字典外的当场拒收）；
// 清单行带专业；挂了外专业定额回执点名不拦；cost_audit 报清单与定额专业不一致。
func TestCostProjectApplySpecialty(t *testing.T) {
	s := v4sStore(t)
	apply := NewApplyTool(s, t.TempDir())
	audit := NewAuditTool(s)
	v4ApplySeed(t, s)
	if err := s.DictAdd(workcost.DictItem{Kind: workcost.DictRegion, Name: "重庆市"}); err != nil {
		t.Fatal(err)
	}

	// 字典外的专业：封面不落、当场拒收。
	b, _ := json.Marshal(map[string]any{"action": "create_project", "name": "市政项目", "specialty": "不存在专业"})
	if _, err := apply.Execute(context.Background(), b); err == nil || !strings.Contains(err.Error(), "不合规矩") {
		t.Fatalf("字典外的专业应被拒收，err=%v", err)
	}
	for _, p := range mustProjects(t, s) {
		if p.Name == "市政项目" {
			t.Fatal("口径被拒时不应留下项目封面")
		}
	}
	out := v4aMust(t, apply, map[string]any{"action": "create_project", "name": "市政项目",
		"specialty": "市政", "region": "重庆市", "price_period": "2026年6月"})
	if !strings.Contains(out, "｜专业 市政｜地区 重庆市｜计价期 2026-06") {
		t.Fatalf("建档回执应显形口径：%s", out)
	}
	var pid int64
	for _, p := range mustProjects(t, s) {
		if p.Name == "市政项目" {
			pid = p.ID
		}
	}
	// 挂了一条土壤修复的定额：回执点名，不拦。
	out = v4aMust(t, apply, map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{
		{"code": "S01", "title": "垫层", "unit": "m³", "quantity": 10, "quota_code": "A"},
	}})
	if !strings.Contains(out, "1 行挂接了别的专业的定额") || !strings.Contains(out, "borrow_quota") {
		t.Fatalf("挂了外专业定额应点名并指路：%s", out)
	}
	// 清单行自己标专业、与定额一致：不点名。
	out = v4aMust(t, apply, map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{
		{"code": "S02", "title": "垫层", "unit": "m³", "quantity": 10, "quota_code": "A", "specialty": "土壤修复"},
	}})
	if strings.Contains(out, "挂了别的专业的定额") {
		t.Fatalf("清单专业与定额专业一致时不应点名：%s", out)
	}
	got, _ := s.BillItems(pid)
	if len(got) != 2 || got[0].Specialty != "市政" || got[1].Specialty != "土壤修复" {
		t.Fatalf("清单行专业应各行其是（S02 覆盖项目默认专业），得到 %+v", got)
	}
	// 没提交专业的已有行：重发不改专业。
	v4aMust(t, apply, map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{
		{"code": "S02", "title": "垫层", "unit": "m³", "quantity": 12},
	}})
	if got, _ = s.BillItems(pid); got[1].Specialty != "土壤修复" || got[1].Quantity != 12 {
		t.Fatalf("没提交专业时应保持原值，得到 %+v", got[1])
	}
	// 机检：只报 S01 这一行。
	out = v4aMust(t, audit, map[string]any{"project_id": pid})
	if n := strings.Count(out, "[INFO] specialty_gap"); n != 1 || !strings.Contains(out, "S01") {
		t.Fatalf("机检应只报挂着外专业定额的那一行：%s", out)
	}
}

func mustProjects(t *testing.T, s *workcost.Store) []workcost.BillProject {
	t.Helper()
	projects, err := s.BillProjects()
	if err != nil {
		t.Fatal(err)
	}
	return projects
}

// TestCostProjectApplyBillMeasureContractBatchGate 计量码契约的批量闸（V4
// office_cost_measure_contract_test.go）：B 码当项目原码整批拒收；合规行落计量身份
// 与标准项码。
func TestCostProjectApplyBillMeasureContractBatchGate(t *testing.T) {
	s := v4sStore(t)
	syncMeasureLibraryForApply(t, s)
	r, err := s.SaveResource(workcost.Resource{Kind: workcost.KindLabor, Title: "普工", Unit: "工日", BasePrice: 300})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(workcost.Quota{Code: "D-DL", Title: "临时道路", Unit: "m²",
		Items: []workcost.QuotaItem{{ResourceCode: r.Code, Quantity: 0.1}}}, nil); err != nil {
		t.Fatal(err)
	}
	tool := NewApplyTool(s, t.TempDir())
	run := func(args map[string]any) (string, error) {
		b, _ := json.Marshal(args)
		return tool.Execute(context.Background(), b)
	}
	out, err := run(map[string]any{"action": "create_project", "confirm": true, "name": "编码契约"})
	if err != nil {
		t.Fatal(err)
	}
	pid := parseID(t, out)
	row := func(code string) map[string]any {
		return map[string]any{
			"code": code, "measure_code": "M003", "title": "临时道路", "unit": "m²",
			"quantity": 10.0, "quota_code": "D-DL",
		}
	}
	items := []any{row("A01"), row("B0123001")}
	_, err = run(map[string]any{"action": "save_items", "confirm": true, "project_id": pid, "items": items})
	if err == nil || !strings.Contains(err.Error(), "标准清单项码") {
		t.Fatalf("B 码当项目原码应整批拒收，得到 %v", err)
	}
	if got, _ := s.BillItems(pid); len(got) != 0 {
		t.Fatalf("预检失败时整批不应落库，实得 %+v", got)
	}

	_, err = run(map[string]any{"action": "save_items", "confirm": true, "project_id": pid, "items": []any{row("A01")}})
	if err != nil {
		t.Fatalf("合规行应写入: %v", err)
	}
	got, err := s.FindBillItem(pid, "A01")
	if err != nil || got == nil {
		t.Fatalf("合规行不在库: %v", err)
	}
	if got.MeasureCode != "M003" || got.StdCode == "" {
		t.Fatalf("应落计量身份与标准项码，得到 %+v", got)
	}
}

// syncMeasureLibraryForApply 计量库进库（V4 syncMeasureLibrary；V5 的同名实现在
// costlib 包，种子换手经导出的 MeasureAll / MeasureRevision——本测试只用到
// M001/M003 两行，与工具动作开库同步的口径一致）。
func syncMeasureLibraryForApply(t *testing.T, s *workcost.Store) {
	t.Helper()
	raw, err := costlib.MeasureAll()
	if err != nil {
		t.Fatalf("读计量表失败: %v", err)
	}
	seeds := make([]workcost.MeasureItem, 0, len(raw))
	for _, it := range raw {
		seeds = append(seeds, workcost.MeasureItem{Code: it.Code, Name: it.Name, Unit: it.Unit, Features: it.Features,
			Rule: it.Rule, Work: it.Work, Appendix: it.Appendix, Source: it.Source, Parent: it.Parent, Builtin: true})
	}
	if err := s.SyncMeasureItems(costlib.MeasureRevision(), seeds); err != nil {
		t.Fatalf("同步计量库失败: %v", err)
	}
}

// TestCostProjectApplySaveItemsQuotaFactors cost_project_apply save_items 的定额换算系数
// （2026-11-27，三级树表样表的定额行「工程量」列）：挂接量 = 清单工程量 × 系数；
// 重发一行没带系数时沿用原挂接的比例——导入带进来的系数不会被整体替换清成「跟随」。
func TestCostProjectApplySaveItemsQuotaFactors(t *testing.T) {
	s := v4sStore(t)
	apply := NewApplyTool(s, t.TempDir())
	res, err := s.SaveResource(workcost.Resource{Kind: workcost.KindMaterial, Title: "商品混凝土", Unit: "m³", BasePrice: 400})
	if err != nil {
		t.Fatalf("保存资源失败: %v", err)
	}
	for _, code := range []string{"D-A1", "D-A2"} {
		if _, err := s.SaveQuota(workcost.Quota{Code: code, Title: "定额" + code, Unit: "m³",
			Items: []workcost.QuotaItem{{ResourceCode: res.Code, Quantity: 0.1}}}, nil); err != nil {
			t.Fatalf("保存定额 %s 失败: %v", code, err)
		}
	}
	exec := func(args map[string]any) (string, error) {
		return v4aRun(t, apply, args)
	}
	created, err := exec(map[string]any{"action": "create_project", "name": "系数"})
	if err != nil {
		t.Fatalf("建项目失败: %v", err)
	}
	pid := parseID(t, created)

	run := func(args map[string]any) string {
		t.Helper()
		out, err := exec(args)
		if err != nil {
			t.Fatalf("cost_project_apply %v 失败: %v", args["action"], err)
		}
		return out
	}
	mustFail := func(args map[string]any, want string) {
		t.Helper()
		out, err := exec(args)
		if err == nil || !strings.Contains(err.Error()+out, want) {
			t.Fatalf("应报「%s」，实得 err=%v out=%s", want, err, out)
		}
	}
	// item 一条挂 D-A1 + D-A2、工程量 100 的清单行；extra 覆盖字段。
	item := func(extra map[string]any) map[string]any {
		row := map[string]any{"title": "垫层", "unit": "m³", "quantity": 100.0, "quota_code": "D-A1", "quota_codes": []string{"D-A2"}}
		for k, v := range extra {
			row[k] = v
		}
		return row
	}
	save := func(rows ...map[string]any) map[string]any {
		list := make([]any, 0, len(rows))
		for _, r := range rows {
			list = append(list, r)
		}
		return map[string]any{"action": "save_items", "project_id": pid, "items": list}
	}
	wantLinks := func(code string, a1, a2 float64) {
		t.Helper()
		it, err := s.FindBillItem(pid, code)
		if err != nil || it == nil {
			t.Fatalf("清单 %s 不在库: %v", code, err)
		}
		links, err := s.BillQuotaLinks(it.ID)
		if err != nil {
			t.Fatal(err)
		}
		got := map[string]float64{}
		for _, lk := range links {
			got[lk.QuotaCode] = lk.Quantity
		}
		if len(got) != 2 || got["D-A1"] != a1 || got["D-A2"] != a2 {
			t.Fatalf("%s 的挂接量应 D-A1=%v / D-A2=%v，实得 %v", code, a1, a2, got)
		}
	}

	// 新行带系数：D-A1 ×1.5、D-A2 ×0.5 → 挂接量 150 / 50；回执点名带系数的行。
	out := run(save(item(map[string]any{"code": "Q01", "quota_factors": map[string]any{"D-A1": 1.5, "D-A2": 0.5}})))
	if !strings.Contains(out, "其中 1 行的定额挂接量 = 清单工程量 × 换算系数") {
		t.Errorf("回执应点名带换算系数的行：%s", out)
	}
	wantLinks("Q01", 150, 50)

	// 重发只改名称、带回挂接集合但不带系数：沿用原比例，不被清成跟随清单工程量。
	run(save(item(map[string]any{"code": "Q01", "title": "垫层（改名）"})))
	wantLinks("Q01", 150, 50)

	// 改工程量到 200：挂接量按系数跟着走（300 / 100）。
	run(save(item(map[string]any{"code": "Q01", "quantity": 200.0})))
	wantLinks("Q01", 300, 100)

	// 只给系数、不带挂接集合：套在该行原有挂接上（D-A1 改成跟随）。
	run(save(map[string]any{"code": "Q01", "title": "垫层（改名）", "unit": "m³", "quantity": 200.0,
		"quota_factors": map[string]any{"D-A1": 1}}))
	wantLinks("Q01", 0, 100)

	// 负系数、新行只给系数：整批拒，一行不写。
	mustFail(save(item(map[string]any{"code": "Q02", "quota_factors": map[string]any{"D-A1": -1}})), "换算系数 -1 不能为负")
	mustFail(save(map[string]any{"code": "Q03", "title": "垫层", "unit": "m³", "quantity": 100.0,
		"quota_factors": map[string]any{"D-A1": 1.5}}), "须与挂接集合同批提交")
	for _, code := range []string{"Q02", "Q03"} {
		if it, _ := s.FindBillItem(pid, code); it != nil {
			t.Errorf("被拒的批次不应写入 %s", code)
		}
	}
}
