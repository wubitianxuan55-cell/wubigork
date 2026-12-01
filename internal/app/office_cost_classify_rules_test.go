package app

// classify 的 rules（2026-12-01）：条目由规则从库里选（编码前缀 / 编码清单 / 只补空值），
// 模型写一行规则代替逐条手写——025B 的 43 条定额归分部此前被「内联最多 40 条」连拒两次，
// 前后 25 分钟。展开后走同一条 Preview / Apply，冲突判定不变。

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/workcost"
)

func classifyRulesFixture(t *testing.T, s *workcost.Store) int64 {
	t.Helper()
	impDict(t, s)
	for _, q := range []workcost.Quota{
		{Code: "LJ01", Title: "彩钢板施工围挡安装", Unit: "100m2"},
		{Code: "LJ02", Title: "活动板房安装", Unit: "m2"},
		{Code: "L_01", Title: "下划线开头的编码", Unit: "m2"},
		{Code: "CS01", Title: "帷幕桩旋挖成孔", Unit: "100m"},
		{Code: "JC01", Title: "噪声监测", Unit: "点次", Chapter: "监测检测"},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := s.SaveResource(workcost.Resource{Code: "L01-SX", Kind: "材料", Title: "彩钢板", Unit: "m2", CurrentPrice: 50}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveResource(workcost.Resource{Code: "M01-SX", Kind: "机械", Title: "挖掘机台班", Unit: "台班", CurrentPrice: 1200}); err != nil {
		t.Fatal(err)
	}
	if err := s.DictAdd(workcost.DictItem{Kind: workcost.DictCategory, Name: "材料/临建材料"}); err != nil {
		t.Fatal(err)
	}
	pid, err := s.UpsertBillProject("规则项目", "rules.xlsx", "", "", "", "", &workcost.RateSet{}, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	for _, it := range []workcost.BillItem{
		{ProjectID: pid, Code: "B01", Title: "洗车台", Unit: "套", Quantity: 1},
		{ProjectID: pid, Code: "B02", Title: "噪声监测", Unit: "项", Quantity: 1, Division: "监测检测"},
	} {
		if _, err := s.SaveBillItem(it); err != nil {
			t.Fatal(err)
		}
	}
	return pid
}

func TestCostLibraryClassifyRulesSelectByPrefixAndCodes(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	tl := costLibraryTool{a: a}
	classifyRulesFixture(t, s)
	rules := map[string]any{"action": "classify", "dry_run": true, "rules": map[string]any{"quotas": []map[string]any{
		{"code_prefix": "LJ", "chapter": "临建"},
		{"codes": []string{"CS01", "JC01"}, "chapter": "措施"},
	}}}
	out := clMust(t, tl, rules, "**按规则选出**")
	for _, want := range []string{
		"定额 LJ* → chapter=临建：选出 2 条", // L_01 不算 LJ 开头
		"定额 CS01、JC01 → chapter=措施：选出 2 条",
		"将改动**: 项目 0｜清单 0｜定额 4｜工料机 0",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("规则演练回执应含 %q：\n%s", want, out)
		}
	}
	if q, _ := s.GetQuota("LJ01"); q.Chapter != "" {
		t.Fatal("演练不应写库")
	}
	rules["dry_run"] = false
	clMust(t, tl, rules, "已改动**: 项目 0｜清单 0｜定额 4｜工料机 0")
	for code, want := range map[string]string{"LJ01": "临建", "LJ02": "临建", "CS01": "措施", "JC01": "措施", "L_01": ""} {
		if q, _ := s.GetQuota(code); q.Chapter != want {
			t.Errorf("定额 %s 分部应为 %q，得到 %q", code, want, q.Chapter)
		}
	}
	// 只补空值：LJ 两条都已归，再按 only_empty 选就是 0 条 → 明确报错，不静默成功。
	_, err := clRun(t, tl, map[string]any{"action": "classify", "dry_run": true, "rules": map[string]any{"quotas": []map[string]any{
		{"code_prefix": "LJ", "chapter": "别的", "only_empty": true},
	}}})
	if err == nil || !strings.Contains(err.Error(), "一条都没选中") {
		t.Fatalf("规则选中 0 条应报错说清，得到 err=%v", err)
	}
	out = clMust(t, tl, map[string]any{"action": "classify", "dry_run": true, "rules": map[string]any{"quotas": []map[string]any{
		{"code_prefix": "L_", "chapter": "下划线组"},
	}}}, "定额 L_* → chapter=下划线组：选出 1 条")
	if strings.Contains(out, "定额 L_* → chapter=下划线组：选出 2 条") {
		t.Errorf("前缀里的下划线是字面字符，不该把 LJ 两条也选进来：%s", out)
	}
}

func TestCostLibraryClassifyRulesBillsAndResources(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	tl := costLibraryTool{a: a}
	pid := classifyRulesFixture(t, s)
	out := clMust(t, tl, map[string]any{"action": "classify", "rules": map[string]any{
		"bills":     []map[string]any{{"code_prefix": "B", "division": "临建工程", "only_empty": true}},
		"resources": []map[string]any{{"codes": []string{"L01-SX"}, "category_path": "材料/临建材料"}, {"code_prefix": "M0", "region": "四川省"}},
	}}, "清单 B* → division=临建工程：选出 1 行")
	for _, want := range []string{"工料机 L01-SX → category_path=材料/临建材料：选出 1 条", "工料机 M0* → region=四川省：选出 1 条"} {
		if !strings.Contains(out, want) {
			t.Errorf("规则回执应含 %q：\n%s", want, out)
		}
	}
	p := findBillProject(s, pid)
	items, _ := s.BillItems(p.ID)
	if len(items) != 2 || items[0].Code != "B01" || items[0].Division != "临建工程" || items[1].Division != "监测检测" {
		t.Fatalf("只补空值：B01 应归临建工程、B02 已归的不动，得到 %+v", items)
	}
	if r, _ := s.GetResourceByCode("L01-SX"); r.CategoryPath != "材料/临建材料" {
		t.Errorf("工料机分类应按规则落库，得到 %q", r.CategoryPath)
	}
}

func TestCostLibraryClassifyRulesRejectMalformed(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	tl := costLibraryTool{a: a}
	classifyRulesFixture(t, s)
	// rules 与 classify 只给一个。
	_, err := clRun(t, tl, map[string]any{"action": "classify", "dry_run": true,
		"rules":    map[string]any{"quotas": []map[string]any{{"code_prefix": "LJ", "chapter": "临建"}}},
		"classify": map[string]any{"quotas": []map[string]any{{"code": "LJ01", "chapter": "临建"}}}})
	if err == nil || !strings.Contains(err.Error(), "只给一个") {
		t.Fatalf("rules 与 classify 同给应拒，得到 err=%v", err)
	}
	for _, tc := range []struct {
		name, group, want string
		rule              map[string]any
	}{
		{"定额规则没说选哪些", "quotas", "没说选哪些条目", map[string]any{"chapter": "临建"}},
		{"定额规则没给目标", "quotas", "没给目标字段", map[string]any{"code_prefix": "LJ"}},
		{"清单规则没给目标", "bills", "没给目标字段", map[string]any{"code_prefix": "B"}},
		{"工料机规则没给目标", "resources", "没给目标字段", map[string]any{"code_prefix": "L0"}},
		{"period 不支持只补空值", "resources", "period 不支持只补空值", map[string]any{"code_prefix": "L0", "period": "2026-12", "only_empty": true}},
	} {
		_, err := clRun(t, tl, map[string]any{"action": "classify", "dry_run": true, "rules": map[string]any{
			tc.group: []map[string]any{tc.rule},
		}})
		if err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Fatalf("%s：应报 %q，得到 err=%v", tc.name, tc.want, err)
		}
	}
	if _, err := clRun(t, tl, map[string]any{"action": "classify", "dry_run": true, "rules": map[string]any{}}); err == nil ||
		!strings.Contains(err.Error(), "至少给一组") {
		t.Fatalf("空 rules 应拒，得到 err=%v", err)
	}
	// 常驻 schema 的 rules 与 classify 都是顶层键。
	for _, k := range []string{"rules", "classify"} {
		if !strings.Contains(string(costLibraryResidentSchema()), `"`+k+`":{"type":"object"`) {
			t.Errorf("常驻 schema 应有顶层键 %s", k)
		}
	}
	// dims 回执与 help 的契约里能查到 rules 的全部字段。
	out := clMust(t, tl, map[string]any{"action": "dims", "summary": true}, "classify 字段")
	for _, k := range []string{"code_prefix", "only_empty", "category_path"} {
		if !strings.Contains(out, k) {
			t.Errorf("dims 回执的 classify 契约应含 rules 字段 %s", k)
		}
	}
}

// 名称关键词选条目：编码没规律时按名称里的词选，仍然是一行规则。
func TestCostLibraryClassifyRulesSelectByTitle(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	tl := costLibraryTool{a: a}
	classifyRulesFixture(t, s)
	out := clMust(t, tl, map[string]any{"action": "classify", "rules": map[string]any{"quotas": []map[string]any{
		{"title_contains": []string{"板房", "围挡"}, "chapter": "临建工程"},
	}}}, "定额 名称含 板房/围挡 → chapter=临建工程：选出 2 条")
	if strings.Contains(out, "将改动**: 项目 0｜清单 0｜定额 3｜") {
		t.Errorf("名称不含这两个词的不该被选中：%s", out)
	}
	for _, code := range []string{"LJ01", "LJ02"} {
		if q, _ := s.GetQuota(code); q.Chapter != "临建工程" {
			t.Errorf("定额 %s 应按名称规则归到临建工程，得到 %q", code, q.Chapter)
		}
	}
	// 与编码条件同给取交集：LJ 开头且名称含「板房」只有 LJ02。
	clMust(t, tl, map[string]any{"action": "classify", "dry_run": true, "rules": map[string]any{"quotas": []map[string]any{
		{"code_prefix": "LJ", "title_contains": []string{"板房"}, "chapter": "别的"},
	}}}, "定额 LJ* + 名称含 板房 → chapter=别的：选出 1 条")
}

// 规模：两千条定额一条规则归完，耗时与条数基本无关——此前两千条要模型手写两千行参数。
func TestCostLibraryClassifyRulesScale(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	tl := costLibraryTool{a: a}
	impDict(t, s)
	for i := 0; i < 2000; i++ {
		code := fmt.Sprintf("TR-Q%04d", i)
		if i%2 == 1 {
			code = fmt.Sprintf("CS-Q%04d", i)
		}
		if _, err := s.SaveQuota(workcost.Quota{Code: code, Title: "定额" + code, Unit: "m3"}, nil); err != nil {
			t.Fatal(err)
		}
	}
	rules := map[string]any{"action": "classify", "dry_run": true, "rules": map[string]any{"quotas": []map[string]any{
		{"code_prefix": "TR-", "chapter": "清挖与转运"},
		{"code_prefix": "CS-", "chapter": "措施"},
	}}}
	start := time.Now()
	out := clMust(t, tl, rules, "定额 TR-* → chapter=清挖与转运：选出 1000 条")
	if !strings.Contains(out, "定额 CS-* → chapter=措施：选出 1000 条") {
		t.Fatalf("两条规则都应命中 1000 条：%s", out)
	}
	dry := time.Since(start)
	rules["dry_run"] = false
	start = time.Now()
	clMust(t, tl, rules, "已改动**: 项目 0｜清单 0｜定额 2000｜工料机 0")
	formal := time.Since(start)
	t.Logf("两千条定额按规则归类：演练 %s，正式 %s", dry, formal)
	if dry > 15*time.Second || formal > 30*time.Second {
		t.Errorf("按规则归类两千条不该随条数变慢：演练 %s 正式 %s", dry, formal)
	}
	if q, _ := s.GetQuota("TR-Q0000"); q.Chapter != "清挖与转运" {
		t.Errorf("正式执行后分部应落库，得到 %q", q.Chapter)
	}
}
