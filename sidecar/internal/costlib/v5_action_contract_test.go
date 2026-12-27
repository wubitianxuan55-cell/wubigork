package costlib

// v5_action_contract_test.go — cost_library 动作契约五处一张表 + 原生演练动作的确认闸
// （2026-12-27 造价场自测：fbmy5fbdaz-0 quota_dump 报「未知 action」/ rollback 不在
// 枚举；fbmy5fbdbc-0 measure_add·dict_add·dict_update·dict_delete·import_commit 的
// dry_run 不生效；fbmy5fbdbs-0 save_items 名称不一致报成「单位不一致」；
// fbmy5gvyhi-0 cost_project items 对不存在的项目报「暂无清单行」）。
// 全部落在临时库与临时工作区上，不读写生产数据。
// 运行：cd sidecar && go test ./internal/costlib/ -run 'TestCostLibraryActionSetAligned|TestCostLibraryNativeDryRunActions|TestSaveItemsMeasureMismatchNamesTheField|TestCostProjectItemsMissingProject'

import (
	"context"
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"gaea-sidecar/internal/costtools"
	"gaea-sidecar/internal/workcost"
)

// TestCostLibraryActionSetAligned 判定表 / 动作全集 / schema 枚举 / 骨架表 / 分发
// 是同一张表：任何一处多一个少一个，模型看到的「可用动作」与实际能调的就对不上。
func TestCostLibraryActionSetAligned(t *testing.T) {
	inOrder := map[string]bool{}
	for _, a := range costLibraryActionOrder {
		if inOrder[a] {
			t.Errorf("动作清单里 %q 重复", a)
		}
		inOrder[a] = true
	}
	if len(inOrder) != len(costLibraryActionLabel) {
		t.Errorf("动作清单 %d 个 ≠ 判定表 %d 个", len(inOrder), len(costLibraryActionLabel))
	}
	for a := range costLibraryActionLabel {
		if !inOrder[a] {
			t.Errorf("判定表里的 %q 不在动作清单里", a)
		}
	}

	// schema 的 action 枚举 = 动作清单（模型只能调枚举里的——不在枚举里的动作
	// 调用会被宿主的参数校验拒掉，回执里再怎么指路也走不通）。
	var sch struct {
		Properties map[string]struct {
			Enum []string `json:"enum"`
		} `json:"properties"`
	}
	if err := json.Unmarshal(costLibraryResidentSchema(), &sch); err != nil {
		t.Fatalf("常驻 schema 不是合法 JSON: %v", err)
	}
	enum := sch.Properties["action"].Enum
	if len(enum) != len(costLibraryActionOrder) {
		t.Errorf("schema 枚举 %d 个 ≠ 动作清单 %d 个：%v", len(enum), len(costLibraryActionOrder), enum)
	}
	for _, a := range enum {
		if !inOrder[a] {
			t.Errorf("schema 枚举多出 %q", a)
		}
	}

	// 骨架表覆盖每个动作（help 回执与 UsageHint 都从它出）；help 自己就是骨架表。
	skel := clActionSkeletons()
	for a := range skel {
		if !inOrder[a] {
			t.Errorf("骨架表多出 %q（根本不存在的动作）", a)
		}
	}
	for _, a := range costLibraryActionOrder {
		if a == "help" {
			continue
		}
		if _, ok := skel[a]; !ok {
			t.Errorf("骨架表缺 %q", a)
		}
	}
	help := (LibraryTool{}).clHelpReceipt()
	for _, a := range costLibraryActionOrder {
		if a == "help" {
			continue // help 自己就是这张骨架表
		}
		if !strings.Contains(help, "- "+a+":") {
			t.Errorf("help 回执缺动作 %q 的骨架", a)
		}
	}
	if strings.Contains(help, "seed") {
		t.Errorf("help 回执不该再提不存在的 seed：%s", help)
	}
	for _, want := range []string{"去掉 dry_run", `"confirm":true`} {
		if !strings.Contains(help, want) {
			t.Errorf("help 回执应说明正式执行怎么发（缺 %q）", want)
		}
	}

	// 分发：每个动作只带 action 都过得了闸——store 未就绪时一律停在「不可用」，
	// help 只读直接回契约。此前 quota_dump 就是在这一步被判「未知 action」。
	for _, a := range costLibraryActionOrder {
		out, err := (LibraryTool{}).Execute(context.Background(), json.RawMessage(`{"action":`+strconv.Quote(a)+`}`))
		switch {
		case err != nil && strings.Contains(err.Error(), "未知 action"):
			t.Errorf("动作 %q 被判「未知 action」：%v", a, err)
		case a == "help" && (err != nil || !strings.Contains(out, "参数契约")):
			t.Errorf("help 应回参数契约：err=%v out=%.80s", err, out)
		case a != "help" && (err == nil || !strings.Contains(err.Error(), "不可用")):
			t.Errorf("动作 %q 应停在「库不可用」，得到 err=%v out=%.80s", a, err, out)
		}
	}

	// 「未知 action」报错列的可用动作 = 动作清单。
	_, err := (LibraryTool{}).Execute(context.Background(), json.RawMessage(`{"action":"seed"}`))
	if err == nil || !strings.Contains(err.Error(), `未知 action "seed"`) {
		t.Fatalf("不存在的 seed 应报未知 action：%v", err)
	}
	for _, a := range costLibraryActionOrder {
		if !strings.Contains(err.Error(), a) {
			t.Errorf("「未知 action」报错应列出可用动作 %q：%s", a, err.Error())
		}
	}

	for a := range costLibraryForceDryRun {
		if !inOrder[a] {
			t.Errorf("演练闸表里的 %q 不是动作", a)
		}
	}
	// 两个被自测点名的动作必须在位。
	for _, a := range []string{"quota_dump", "rollback"} {
		if !inOrder[a] {
			t.Errorf("动作清单缺 %q", a)
		}
	}
}

// TestCostLibraryNativeDryRunActions 实现里本来就有演练分支的五个动作：带 dry_run
// 得演练回执；不带 dry_run 也不带 confirm 一律演练（V5 预演尾注指路）；confirm 与
// dry_run 同给仍是演练（矛盾的调用取安全的那头）；带 confirm 且不带 dry_run 才写库。
func TestCostLibraryNativeDryRunActions(t *testing.T) {
	s := v4Store(t)
	impDict(t, s)
	tl := v4Lib(t, s)
	run := func(raw string) (string, error) {
		t.Helper()
		return tl.Execute(context.Background(), json.RawMessage(raw))
	}
	// withArg 给 JSON 对象追加一个顶层键（args 以 } 结尾）。
	withArg := func(args, kv string) string { return strings.TrimSuffix(args, "}") + "," + kv + "}" }
	dry := func(step, args, want string) string {
		t.Helper()
		out, err := run(withArg(args, `"dry_run":true`))
		if err != nil {
			t.Fatalf("%s：带 dry_run 应演练，却报错：%v", step, err)
		}
		for _, w := range []string{want, "演练"} {
			if !strings.Contains(out, w) {
				t.Fatalf("%s：演练回执缺 %q：%s", step, w, out)
			}
		}
		if strings.Contains(out, "V5 预演") {
			t.Fatalf("%s：显式 dry_run 不该再叠「V5 预演」尾注：%s", step, out)
		}
		return out
	}
	forced := func(step, args, want string) string {
		t.Helper()
		out, err := run(args)
		if err != nil {
			t.Fatalf("%s：不带 confirm 应强制演练，却报错：%v", step, err)
		}
		for _, w := range []string{want, "演练", "V5 预演", `"confirm":true`} {
			if !strings.Contains(out, w) {
				t.Fatalf("%s：强制演练回执缺 %q：%s", step, w, out)
			}
		}
		return out
	}
	both := func(step, args, want string) {
		t.Helper()
		out, err := run(withArg(args, `"confirm":true,"dry_run":true`))
		if err != nil || !strings.Contains(out, want) || !strings.Contains(out, "演练") {
			t.Fatalf("%s：confirm+dry_run 应仍是演练：err=%v out=%s", step, err, out)
		}
	}
	real := func(step, args, want string) string {
		t.Helper()
		out, err := run(withArg(args, `"confirm":true`))
		if err != nil || !strings.Contains(out, want) {
			t.Fatalf("%s：带 confirm 应正式执行：err=%v out=%s", step, err, out)
		}
		return out
	}

	// 1. measure_add
	m := `{"action":"measure_add","measure":{"name":"自测围挡","unit":"m"}}`
	dry("measure_add dry_run", m, "将新增库内补充项目")
	forced("measure_add 无 confirm", m, "将新增")
	both("measure_add confirm+dry_run", m, "将新增")
	if items, _ := s.MeasureItems("自测围挡", "", 4); len(items) != 0 {
		t.Fatalf("演练把计量项目写进了库：%d 条", len(items))
	}
	real("measure_add confirm", m, "已新增计量项目")
	if items, _ := s.MeasureItems("自测围挡", "", 4); len(items) != 1 {
		t.Fatalf("confirm 后应有 1 条计量项目：%d", len(items))
	}

	// 2. dict_add（地区只到省：挑一个库里还没有的省份）
	province := ""
	for _, c := range []string{"河北省", "山西省", "陕西省", "云南省", "贵州省"} {
		if ok, _ := s.DictHas(workcost.DictRegion, c); !ok {
			province = c
			break
		}
	}
	if province == "" {
		t.Fatal("候选省份都已在字典里，换个名字再测")
	}
	a := `{"action":"dict_add","kind":"region","name":"` + province + `"}`
	dry("dict_add dry_run", a, "将新增")
	forced("dict_add 无 confirm", a, "将新增")
	both("dict_add confirm+dry_run", a, "将新增")
	if ok, _ := s.DictHas(workcost.DictRegion, province); ok {
		t.Fatal("演练把字典项写进了库")
	}
	real("dict_add confirm", a, "已新增")
	// 演练与正式同口径：不是省名的地区在演练阶段就拒，不等 confirm 后才报。
	bad := `{"action":"dict_add","kind":"region","name":"自测市","dry_run":true}`
	if _, err := run(bad); err == nil || !strings.Contains(err.Error(), "地区只到省") {
		t.Errorf("非省名地区应在演练阶段被拒，得到 err=%v", err)
	}

	// 3. dict_update
	if err := s.DictAdd(workcost.DictItem{Kind: workcost.DictSpecialty, Name: "自测专业"}); err != nil {
		t.Fatal(err)
	}
	u := `{"action":"dict_update","kind":"specialty","name":"自测专业","rename":"自测专业改"}`
	dry("dict_update dry_run", u, "将修改")
	forced("dict_update 无 confirm", u, "将修改")
	both("dict_update confirm+dry_run", u, "将修改")
	if ok, _ := s.DictHas(workcost.DictSpecialty, "自测专业改"); ok {
		t.Fatal("演练改了字典")
	}
	real("dict_update confirm", u, "已修改")

	// 4. dict_delete
	d := `{"action":"dict_delete","kind":"region","name":"` + province + `"}`
	dry("dict_delete dry_run", d, "将删除")
	forced("dict_delete 无 confirm", d, "将删除")
	both("dict_delete confirm+dry_run", d, "将删除")
	if ok, _ := s.DictHas(workcost.DictRegion, province); !ok {
		t.Fatal("演练删了字典项")
	}
	real("dict_delete confirm", d, "已删除")
	if ok, _ := s.DictHas(workcost.DictRegion, province); ok {
		t.Fatal("confirm 后字典项应已删除")
	}

	// 5. import_commit（暂存区先放一条定额）
	if _, err := s.SaveResource(workcost.Resource{Code: "L01", Kind: workcost.KindLabor, Title: "普工", Unit: "工日"}); err != nil {
		t.Fatal(err)
	}
	id := impOpen(t, tl, "", nil)
	impAdd(t, tl, id, "quotas", []map[string]any{{
		"code": "D-90", "title": "工序甲", "unit": "m²", "specialty": "土壤修复",
		"items": []map[string]any{{"resource_code": "L01", "quantity": 2}},
	}})
	c := `{"action":"import_commit","import_id":"` + id + `"}`
	dry("import_commit dry_run", c, "将写入")
	forced("import_commit 无 confirm", c, "将写入")
	both("import_commit confirm+dry_run", c, "将写入")
	if q, err := s.GetQuota("D-90"); err == nil && q != nil {
		t.Fatal("演练把定额写进了库")
	}
	real("import_commit confirm", c, "已完成：提交导入")
	if q, err := s.GetQuota("D-90"); err != nil || q == nil {
		t.Fatalf("confirm 后定额应已入库：err=%v", err)
	}
}

// TestSaveItemsMeasureMismatchNamesTheField 清单项与计量标准对不上时，名称与单位
// 分别比对、分别点名——单位相同只是名称不同时，不能报成「单位不一致」。
func TestSaveItemsMeasureMismatchNamesTheField(t *testing.T) {
	s := v4Store(t)
	impDict(t, s)
	syncMeasureLibrary(s)
	items, err := s.MeasureItems("", "", 0)
	if err != nil || len(items) == 0 {
		t.Fatalf("计量库没同步出来：%v", err)
	}
	var target workcost.MeasureItem
	for _, it := range items {
		if strings.TrimSpace(it.Unit) != "" && it.Parent == "" && it.Name != "" {
			target = it
			break
		}
	}
	if target.Code == "" {
		t.Fatal("计量库里挑不出一条带单位的顶层项目")
	}
	lib := v4Lib(t, s)
	clMust(t, lib, map[string]any{"action": "save_resource", "resource": map[string]any{
		"code": "R-MM", "kind": "人工", "title": "自测人工", "unit": "工日", "base_price": 100, "current_price": 100}}, "已")
	clMust(t, lib, map[string]any{"action": "save_quota", "quota": map[string]any{
		"code": "D-MM", "title": "自测定额", "unit": "m", "items": []map[string]any{{"resource_code": "R-MM", "quantity": 1}}}}, "已")
	apply := costtools.NewApplyTool(s, t.TempDir())
	call := func(args map[string]any) (string, error) {
		args["confirm"] = true
		b, _ := json.Marshal(args)
		return apply.Execute(context.Background(), b)
	}
	out, err := call(map[string]any{"action": "create_project", "name": "自测项目"})
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`#(\d+)`).FindStringSubmatch(out)
	if m == nil {
		t.Fatalf("建项目回执里没有项目号：%s", out)
	}
	pid, _ := strconv.ParseInt(m[1], 10, 64)
	row := func(title, unit string) map[string]any {
		return map[string]any{"title": title, "unit": unit, "quantity": 1, "measure_code": target.Code, "quota_code": "D-MM"}
	}
	cases := []struct {
		what        string
		title, unit string
		wants       []string
		unwanted    string
	}{
		{"名称不同、单位相同", "完全不同的名称" + target.Name, target.Unit, []string{"名称不同", target.Name}, "单位不同"},
		{"单位不同、名称相同", target.Name, "zz", []string{"单位不同"}, "名称不同"},
		{"两样都不同", "另一个名称", "zz", []string{"名称不同", "单位不同"}, ""},
	}
	for _, c := range cases {
		_, err := call(map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{row(c.title, c.unit)}})
		if err == nil {
			t.Fatalf("%s：应被拒", c.what)
		}
		for _, w := range append(c.wants, "measure_borrowed=true") {
			if !strings.Contains(err.Error(), w) {
				t.Errorf("%s：错误应含「%s」，得到：%v", c.what, w, err)
			}
		}
		if c.unwanted != "" && strings.Contains(err.Error(), c.unwanted) {
			t.Errorf("%s：错误不该提「%s」，得到：%v", c.what, c.unwanted, err)
		}
	}
	if rows, _ := s.BillItems(pid); len(rows) != 0 {
		t.Fatalf("被拒的批次不该落库：%d 行", len(rows))
	}
	// 名称单位都对上（或显式标借用）：照常写入。
	if _, err := call(map[string]any{"action": "save_items", "project_id": pid, "items": []map[string]any{row(target.Name, target.Unit)}}); err != nil {
		t.Fatalf("身份一致应写入：%v", err)
	}
}

// TestCostProjectItemsMissingProject cost_project items 对不存在的项目报「项目不存在」，
// 与 summary / cost_audit 同口径——别让「id 写错」看着像「项目是空的」。
func TestCostProjectItemsMissingProject(t *testing.T) {
	s, gdb := v4StoreDB(t)
	impDict(t, s)
	read := v4CostProject(t, s, gdb)
	for _, action := range []string{"items", "summary"} {
		_, err := read.Execute(context.Background(), json.RawMessage(`{"action":"`+action+`","project_id":999999}`))
		if err == nil || !strings.Contains(err.Error(), "项目 #999999 不存在") {
			t.Errorf("cost_project %s 对不存在的项目应报「项目不存在」，得到：%v", action, err)
		}
	}
	// 真实存在的空项目：仍回「暂无清单行」并指路。
	apply := costtools.NewApplyTool(s, t.TempDir())
	b, _ := json.Marshal(map[string]any{"action": "create_project", "confirm": true, "name": "自测空项目"})
	out, err := apply.Execute(context.Background(), b)
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`#(\d+)`).FindStringSubmatch(out)
	if m == nil {
		t.Fatalf("建项目回执里没有项目号：%s", out)
	}
	pid, _ := strconv.ParseInt(m[1], 10, 64)
	got, err := read.Execute(context.Background(), json.RawMessage(`{"action":"items","project_id":`+strconv.FormatInt(pid, 10)+`}`))
	if err != nil || !strings.Contains(got, "暂无清单行") {
		t.Errorf("空项目应回「暂无清单行」：err=%v out=%s", err, got)
	}
}
