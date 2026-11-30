package workcost

// 入库体检测试：归一与身份键、项目参数判别、名称相近判定（阈值按真实库 421 条校准的
// 口径钉死）、形态发现、复用率、导入体检与全库体检、从解析结果取定额块。

import (
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/db"
)

func intakeTestStore(t *testing.T) *Store {
	t.Helper()
	dir := t.TempDir()
	gdb := db.GetDatabase(dir)
	if gdb == nil {
		t.Fatal("GetDatabase nil")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(dir) })
	return Open(gdb)
}

func intakeFindings(rep *IntakeReport, kinds ...string) []IntakeFinding {
	var out []IntakeFinding
	for _, f := range rep.Findings {
		for _, k := range kinds {
			if f.Kind == k {
				out = append(out, f)
				break
			}
		}
	}
	return out
}

func TestIntakeQuotaIdentity(t *testing.T) {
	same := [][2][2]string{
		{{"污染土壤场内短驳", "m3"}, {"污染土壤场内短驳", "m³"}},
		{{"固化稳定化药剂投加（3%）", "m3"}, {"固化稳定化药剂投加(3%)", "立方米"}},
		{{"HDPE 防渗膜铺贴", "m²"}, {"hdpe防渗膜铺贴", "㎡"}},
	}
	for _, c := range same {
		if IntakeQuotaIdentity(c[0][0], c[0][1]) != IntakeQuotaIdentity(c[1][0], c[1][1]) {
			t.Errorf("应同一身份: %v / %v", c[0], c[1])
		}
	}
	diff := [][2][2]string{
		{{"场内短驳", "m3"}, {"场内短驳", "t"}},
		{{"混凝土地坪硬化 C20", "m2"}, {"混凝土地坪硬化 C30", "m2"}},
		{{"围挡(2m彩钢)", "m2"}, {"围挡(3m彩钢)", "m2"}},
	}
	for _, c := range diff {
		if IntakeQuotaIdentity(c[0][0], c[0][1]) == IntakeQuotaIdentity(c[1][0], c[1][1]) {
			t.Errorf("不应同一身份: %v / %v", c[0], c[1])
		}
	}
}

func TestIntakeParamRe(t *testing.T) {
	// 真实库里的带项目参数名称（2026-11-30 探针）都该命中。
	for _, s := range []string{
		"清水池砌筑防渗(5x8x1.3m×2座)",
		"固废密闭运输30km",
		"预处理密闭膜结构大棚(摊销90天)",
		"办公生活板房90天摊销",
		"固化稳定化药剂投加(3%:3:1:6)",
		"危废委外处置运输（重庆版）",
		"活性炭购置及危废处置(0.6t炭量)",
		"污染土壤清挖装车(深基坑0~9m)",
		"清洗池土建(5x5m×2处深1.5m含砌砖)",
		"施工围挡12个月摊销",
	} {
		if !intakeParamRe.MatchString(s) {
			t.Errorf("应判为带项目参数: %q", s)
		}
	}
	// 规格档是定额名的一部分，不算项目参数。
	for _, s := range []string{
		"混凝土地坪硬化 C20 厚 200mm",
		"HDPE防渗膜铺贴 1.5mm",
		"污染土壤筛分破碎",
		"机械挖土方 1.0m³斗",
		"C30混凝土浇筑",
		"拉森Ⅳ型钢板桩打拔",
	} {
		if m := intakeParamRe.FindString(s); m != "" {
			t.Errorf("不应判为带项目参数: %q（命中 %q）", s, m)
		}
	}
}

func TestIntakeLibMatch(t *testing.T) {
	lib := func(title string) *intakeLib {
		l := &intakeLib{norm: intakeNorm(title), core: intakeCore(title)}
		l.bigrams = intakeBigrams(l.core)
		return l
	}
	cases := []struct {
		lib, in string
		exact   bool
		near    bool
	}{
		{"场内短驳", "场内短驳", true, false},
		{"噪声监测", "噪声监测", true, false},
		{"场内短驳", "污染土壤场内短驳", false, true},                             // 一方包含另一方
		{"水泥窑协同处置费", "水泥窑协同处置（不含运）", false, true},                     // 二元组相近
		{"清水池砌筑防渗(5x8x1.3m×2座)", "沉淀池砌筑防渗(5x8x1.3m×2座)", false, true}, // 真实库 Jaccard 0.50
		{"污染土壤筛分破碎", "污染土壤筛分预处理", false, true},                        // 真实库 Jaccard 0.50
		{"药剂投加", "固化稳定化药剂投加(3%:3:1:6)", false, true},                  // 一般叫法 vs 具体叫法
		{"无组织废气监测", "有组织废气监测", false, true},                           // 已知误报（只提示，由人判断）
		{"施工围挡", "污染土壤开挖", false, false},
		{"开挖", "污染土壤清挖及场内短驳", false, false}, // 短的一方不足 4 个字不算
	}
	for _, c := range cases {
		h, ok := lib(c.lib).match(c.in)
		switch {
		case ok && !c.exact && !c.near:
			t.Errorf("%q ~ %q 不应匹配（得分 %.2f）", c.lib, c.in, h.score)
		case !ok && (c.exact || c.near):
			t.Errorf("%q ~ %q 应匹配（exact=%v near=%v）", c.lib, c.in, c.exact, c.near)
		case ok && h.exact != c.exact:
			t.Errorf("%q ~ %q exact=%v，应为 %v", c.lib, c.in, h.exact, c.exact)
		}
	}
}

func TestShapeFindings(t *testing.T) {
	kinds := func(q IntakeQuota) string {
		var ks []string
		for _, f := range shapeFindings(q) {
			ks = append(ks, f.Kind)
		}
		return strings.Join(ks, ",")
	}
	six := make([]IntakeItem, 6)
	cases := []struct {
		q    IntakeQuota
		want string
	}{
		{IntakeQuota{Code: "A", Title: "清水池砌筑防渗(5x8x1.3m×2座)", Unit: "套", Items: six}, IntakeParam},
		{IntakeQuota{Code: "B", Title: "洗车台成品", Unit: "座", Items: six}, ""}, // 多行含量的整件不报
		{IntakeQuota{Code: "C", Title: "洗车台成品", Unit: "座", Items: make([]IntakeItem, 1)}, IntakeWhole},
		{IntakeQuota{Code: "D", Title: "抽提井成井", Unit: "口", Items: make([]IntakeItem, 1)}, ""}, // 口 不是整件单位
		{IntakeQuota{Code: "E", Title: "办公家具家电", Unit: "m2", Items: []IntakeItem{{Title: "办公家具家电(6个月)", Unit: "项", Kind: "材料"}}}, IntakeBundle},
		{IntakeQuota{Code: "F", Title: "污染土壤场内短驳", Unit: "m3", Items: []IntakeItem{{Title: "场内短驳(挖机+车含装车)", Unit: "m3", Kind: "机械"}}}, IntakeBundle},
		{IntakeQuota{Code: "G", Title: "密闭运输", Unit: "m3", Items: []IntakeItem{{Title: "密闭运输单价", Unit: "元/t·km"}}}, IntakeBundle},
		{IntakeQuota{Code: "H", Title: "大棚租赁", Unit: "m2", Items: []IntakeItem{{Title: "修复大棚租赁(膜结构含负压)", Unit: "m2·天", Kind: "材料"}}}, ""}, // 按天计价的租赁是能询价的资源
		{IntakeQuota{Code: "I", Title: "废气吸附", Unit: "套", Items: []IntakeItem{{Title: "废气吸附设备摊销", Unit: "套", Kind: "机械"}}}, IntakeWhole + "," + IntakeBundle},
		{IntakeQuota{Code: "J", Title: "空白", Unit: "m3"}, IntakeEmpty},
		{IntakeQuota{Code: "K", Title: "污染土壤筛分破碎", Unit: "m3", Items: []IntakeItem{{Title: "预处理筛分设备", Unit: "m3", Kind: "机械"}}}, ""},
	}
	for _, c := range cases {
		if got := kinds(c.q); got != c.want {
			t.Errorf("%s: kinds=%q want %q", c.q.Code, got, c.want)
		}
	}
}

func intakeSeed(t *testing.T, s *Store) {
	t.Helper()
	for _, r := range []Resource{
		{Code: "RG0001", Kind: "人工", Title: "普工", Unit: "工日", CurrentPrice: 300},
		{Code: "JX0001", Kind: "机械", Title: "挖掘机 1.0m³", Unit: "台班", CurrentPrice: 2400},
		{Code: "WW0001", Kind: "外委", Title: "填埋场处置费", Unit: "m3", CurrentPrice: 90},
	} {
		if _, err := s.SaveResource(r); err != nil {
			t.Fatal(err)
		}
	}
	for _, q := range []Quota{
		{Code: "D-BJ17B", Title: "场内短驳", Unit: "m3", Specialty: "土壤修复", Source: "项目导入：甲.xlsx",
			Items: []QuotaItem{item("", "JX0001", "机械", "挖掘机 1.0m³", "台班", 0.003)}},
		{Code: "D-70", Title: "固废密闭运输30km", Unit: "t", Specialty: "土壤修复", Source: "项目导入：乙.xlsx",
			Items: []QuotaItem{item("", "WW0001", "外委", "填埋场处置费", "m3", 1)}},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}
	// 两个项目都挂了 D-BJ17B，只有一个挂了 D-70。
	for i, name := range []string{"甲项目", "乙项目"} {
		pid, err := s.UpsertBillProject(name, name+".xlsx", "", "", "", "", &RateSet{}, false, 0)
		if err != nil {
			t.Fatal(err)
		}
		bi, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "Q01", Title: "污染土壤场内短驳", Unit: "m3", Quantity: 100})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := s.AttachBillQuotaLink(bi.ID, "D-BJ17B", 100); err != nil {
			t.Fatal(err)
		}
		if i == 1 {
			b2, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "Q02", Title: "固废外运", Unit: "t", Quantity: 50, QuotaCode: "D-70"})
			if err != nil {
				t.Fatal(err)
			}
			if _, err := s.AttachBillQuotaLink(b2.ID, "D-70", 50); err != nil {
				t.Fatal(err)
			}
		}
	}
}

func TestQuotaProjectUse(t *testing.T) {
	s := intakeTestStore(t)
	intakeSeed(t, s)
	use, err := s.QuotaProjectUse()
	if err != nil {
		t.Fatal(err)
	}
	if use["D-BJ17B"] != 2 || use["D-70"] != 1 {
		t.Fatalf("复用率不对: %+v", use)
	}
}

func TestAuditIntake(t *testing.T) {
	s := intakeTestStore(t)
	intakeSeed(t, s)
	six := make([]IntakeItem, 6)
	rep, err := s.AuditIntake([]IntakeQuota{
		{Code: "D-BJ17B", Title: "场内短驳", Unit: "m3", Specialty: "土壤修复"}, // 编码已在库：复用，不挑毛病
		{Code: "D01B", Title: "污染土壤场内短驳", Unit: "m3", Specialty: "土壤修复",
			Items: []IntakeItem{{ResourceCode: "TIN-SX", Title: "场内短驳(挖机+车含装车)", Unit: "m3", Kind: "机械", Quantity: 1}}},
		{Code: "D20B1", Title: "清水池砌筑防渗(5x8x1.3m×2座)", Unit: "套", Items: six},
		{Code: "D20A", Title: "洗车台成品", Unit: "座",
			Items: []IntakeItem{{ResourceCode: "WASHBAY-SX", Title: "洗车台", Unit: "座", Kind: "机械", Quantity: 1}}},
		{Code: "D06", Title: "污染土密闭运输", Unit: "m3"},
	}, []IntakeFinding{{Kind: IntakeNoQuota, Code: "Q22", Title: "污泥处理", Unit: "m3"}})
	if err != nil {
		t.Fatal(err)
	}
	if rep.Total != 5 || rep.Reuse != 1 || rep.New != 4 {
		t.Fatalf("计数不对: total=%d reuse=%d new=%d", rep.Total, rep.Reuse, rep.New)
	}
	if n := rep.CountBy(IntakeNoQuota); n != 1 {
		t.Fatalf("清单未走定额应 1 条，得 %d", n)
	}
	near := intakeFindings(rep, IntakeNear)
	if len(near) != 1 || near[0].Code != "D01B" {
		t.Fatalf("疑似同工序应只有 D01B: %+v", near)
	}
	if c := near[0].Candidates; len(c) != 1 || c[0].Code != "D-BJ17B" || c[0].Projects != 2 {
		t.Fatalf("候选应指向 D-BJ17B（2 个项目在用）: %+v", c)
	}
	if b := intakeFindings(rep, IntakeBundle); len(b) != 1 || b[0].Code != "D01B" || !strings.Contains(b[0].Detail, "人工机械捆在一起的包干") {
		t.Fatalf("包价工料机应只有 D01B: %+v", b)
	}
	if p := intakeFindings(rep, IntakeParam); len(p) != 1 || p[0].Code != "D20B1" {
		t.Fatalf("带项目参数应只有 D20B1: %+v", p)
	}
	if w := intakeFindings(rep, IntakeWhole); len(w) != 1 || w[0].Code != "D20A" {
		t.Fatalf("整件定额应只有 D20A: %+v", w)
	}
	if e := intakeFindings(rep, IntakeEmpty); len(e) != 1 || e[0].Code != "D06" {
		t.Fatalf("空定额应只有 D06: %+v", e)
	}
	// 同名同单位、只是编码不同 → 同名归并（导入测算簿这条路自动挂到库内那条），
	// 不再报成「同工序已在库」的发现。
	rep2, err := s.AuditIntake([]IntakeQuota{{Code: "D-31", Title: "场内短驳", Unit: "m³", Specialty: "土壤修复"}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if rep2.Merged != 1 || len(rep2.Merges) != 1 || rep2.Merges[0].To != "D-BJ17B" || rep2.Merges[0].Projects != 2 || rep2.New != 0 {
		t.Fatalf("应记一条同名归并到 D-BJ17B（2 个项目在用）: %+v", rep2)
	}
	if intakeFindings(rep2, IntakeSame, IntakeNear) != nil {
		t.Fatalf("同名归并时不再报同工序 / 疑似: %+v", rep2.Findings)
	}
	// 不自动归并的那条路（模型读表导入）仍报成「同工序已在库」。
	rep2b, err := s.auditIntake([]IntakeQuota{{Code: "D-31", Title: "场内短驳", Unit: "m³", Specialty: "土壤修复"}}, nil, false)
	if err != nil {
		t.Fatal(err)
	}
	if same := intakeFindings(rep2b, IntakeSame); len(same) != 1 || same[0].Candidates[0].Code != "D-BJ17B" || !same[0].Candidates[0].Exact {
		t.Fatalf("不自动归并时应报同工序已在库: %+v", same)
	}
	// 含量不同：归并照记，差异如实显形。
	rep2c, err := s.AuditIntake([]IntakeQuota{{Code: "D-32", Title: "场内短驳", Unit: "m3", Specialty: "土壤修复",
		Items: []IntakeItem{{Quantity: 0.003}, {Quantity: 0.01}}}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(rep2c.Merges) != 1 || !rep2c.Merges[0].ContentDiff || rep2c.Merges[0].Diff == "" {
		t.Fatalf("含量不同应显形差异: %+v", rep2c.Merges)
	}
	// 不同专业不比（只看匹配类发现；空定额是它自己的形态问题，照报）。
	rep3, err := s.AuditIntake([]IntakeQuota{{Code: "D-X", Title: "场内短驳", Unit: "m3", Specialty: "市政工程",
		Items: []IntakeItem{{ResourceCode: "JX0001", Title: "挖掘机 1.0m³", Unit: "台班", Kind: "机械", Quantity: 0.002}}}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(rep3.Findings) != 0 {
		t.Fatalf("别的专业不应匹配: %+v", rep3.Findings)
	}
}

func TestLibraryIntake(t *testing.T) {
	s := intakeTestStore(t)
	intakeSeed(t, s)
	if _, err := s.SaveQuota(Quota{Code: "D-31", Title: "场内短驳", Unit: "m³", Specialty: "土壤修复",
		Items: []QuotaItem{item("", "JX0001", "机械", "挖掘机 1.0m³", "台班", 0.002)}}, nil); err != nil {
		t.Fatal(err)
	}
	rep, err := s.LibraryIntake()
	if err != nil {
		t.Fatal(err)
	}
	if rep.Total != 3 {
		t.Fatalf("定额条数=%d want 3", rep.Total)
	}
	if rep.NoChapter != 3 {
		t.Fatalf("未分章节=%d want 3", rep.NoChapter)
	}
	same := intakeFindings(rep, IntakeSame)
	if len(same) != 1 || len(same[0].Candidates) != 2 {
		t.Fatalf("同工序应 1 组 2 条: %+v", same)
	}
	// D-70 名称带 30km；它的单位 t 与别的不同，不进疑似。
	if p := intakeFindings(rep, IntakeParam); len(p) != 1 || p[0].Code != "D-70" {
		t.Fatalf("带项目参数应只有 D-70: %+v", p)
	}
}

func TestIntakeFromBundle(t *testing.T) {
	b := &ProjectBundle{
		Items: []ProjectItem{
			{Code: "Q01", Title: "污染土壤开挖", Unit: "m3"},
			{Code: "Q02", Title: "污泥处理", Unit: "m3"},
		},
		QuotaBlocks: []ProjectQuotaBlock{
			{ItemCode: "Q01", Code: "D01A", Title: "污染土壤清挖装车", Unit: "m3"},
			{ItemCode: "Q01", Code: "D01A", Title: "污染土壤清挖装车", Unit: "m3"}, // 重复挂接只取第一个
		},
		Lines: []ProjectConsumption{
			{ItemCode: "Q01", QuotaCode: "D01A", Kind: "机械", ResourceCode: "EXC-SX", ResourceTitle: "挖掘机1.0m3台班", Unit: "台班", Quantity: 0.003},
			{ItemCode: "Q01", QuotaCode: "D01A", Kind: "人工", ResourceCode: "L01-SX", ResourceTitle: "普通工", Unit: "工日", Quantity: 0.01},
		},
	}
	quotas, noQuota := IntakeFromBundle(b)
	if len(quotas) != 1 || quotas[0].Code != "D01A" || len(quotas[0].Items) != 2 {
		t.Fatalf("定额块不对: %+v", quotas)
	}
	if len(noQuota) != 1 || noQuota[0].Code != "Q02" || noQuota[0].Kind != IntakeNoQuota {
		t.Fatalf("清单未走定额应只有 Q02: %+v", noQuota)
	}
}

// 导入测算簿：簿里的码库里没有、但库内已有同工序同规格的定额 → 挂过去不另建，
// 含量以库内为准；定额的备注与分类不再抄清单的。
func TestApplyProjectBundle_SameIdentityMerge(t *testing.T) {
	s := regionStore(t, "四川省")
	if _, err := s.SaveResource(Resource{Code: "L9", Kind: KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 300}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(Quota{Code: "D-OLD", OrigCode: "D-OLD", Title: "垫层", Unit: "m3",
		Items: []QuotaItem{{ResourceCode: "L9", Kind: "人工", Title: "普工", Unit: "工日", Quantity: 9}}}, nil); err != nil {
		t.Fatal(err)
	}
	res := s.ApplyProjectBundle(sampleBundle("归并项目", "merge.xlsx", "", "四川省", "2026-11", 300))
	if len(res.Errors) != 0 {
		t.Fatalf("不应有错误: %v", res.Errors)
	}
	if res.QuotaMerged != 1 || res.QuotaNew != 0 || len(res.QuotaMerges) != 1 || !strings.Contains(res.QuotaMerges[0], "WP01「垫层」→ D-OLD") {
		t.Fatalf("应同名归并到 D-OLD、不新建: merged=%d new=%d merges=%v", res.QuotaMerged, res.QuotaNew, res.QuotaMerges)
	}
	if _, err := s.GetQuota("WP01"); err == nil {
		t.Fatal("不应新建 WP01")
	}
	q, err := s.GetQuota("D-OLD")
	if err != nil || len(q.Items) != 1 || q.Items[0].Quantity != 9 {
		t.Fatalf("含量应以库内为准（L9×9）: %+v %v", q, err)
	}
	if use, _ := s.QuotaUsage("D-OLD"); len(use) != 1 || use[0].Owner != "归并项目" {
		t.Fatalf("清单应挂到 D-OLD: %+v", use)
	}
	// 新建的定额：备注与分类不再抄清单的「C20 垫层」。
	b := sampleBundle("归并项目二", "merge2.xlsx", "", "四川省", "2026-11", 300)
	b.Items[0].Code, b.Items[0].Title = "WP77", "独立工序"
	b.QuotaBlocks[0].ItemCode, b.QuotaBlocks[0].Code, b.QuotaBlocks[0].Title = "WP77", "WP77", "独立工序"
	for i := range b.Lines {
		b.Lines[i].ItemCode, b.Lines[i].QuotaCode = "WP77", "WP77"
	}
	res = s.ApplyProjectBundle(b)
	if res.QuotaNew != 1 || res.QuotaMerged != 0 {
		t.Fatalf("应新建 1 条: %+v", res)
	}
	nq, _ := s.GetQuota("WP77")
	if nq.Note != "" || nq.CategoryPath != "" {
		t.Fatalf("定额的备注与分类不应抄清单的: note=%q category=%q", nq.Note, nq.CategoryPath)
	}
}

// 清单行没有定额块：不再凭清单编码造一条空定额；清单行照落、不挂定额、回执点名。
func TestApplyProjectBundle_BillWithoutBlockIsNotGivenAQuota(t *testing.T) {
	s := regionStore(t, "四川省")
	b := sampleBundle("无块项目", "noblock.xlsx", "", "四川省", "2026-11", 300)
	b.QuotaBlocks = nil
	for i := range b.Lines {
		b.Lines[i].QuotaCode = ""
	}
	res := s.ApplyProjectBundle(b)
	if _, err := s.GetQuota("WP01"); err == nil {
		t.Fatal("不应凭清单编码造出定额 WP01")
	}
	joined := strings.Join(res.Errors, "｜")
	if !strings.Contains(joined, "清单项「垫层」没有定额块") {
		t.Fatalf("应点名清单未走定额: %v", res.Errors)
	}
	projects, _ := s.BillProjects()
	if len(projects) != 1 {
		t.Fatalf("清单行应照落: %+v", projects)
	}
	items, err := s.BillItems(projects[0].ID)
	if err != nil || len(items) != 1 || items[0].QuotaCode != "" {
		t.Fatalf("清单行应落库且不挂定额: %+v %v", items, err)
	}
}

// 模型读表导入：同身份只带不同编码的定额行退回并点名库内那条；同码更新放行；
// 本批里两个编码撞身份退回后一个；清单行不挂定额退回（没有纯手填行）。
func TestImportStaging_QuotaIdentityAndBillMustHaveQuota(t *testing.T) {
	s := regionStore(t, "四川省")
	if _, err := s.SaveResource(Resource{Code: "L01", Kind: KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 300, Region: "四川省"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(Quota{Code: "D-OLD", Title: "场地平整", Unit: "m²",
		Items: []QuotaItem{{ResourceCode: "L01", Quantity: 1}}}, nil); err != nil {
		t.Fatal(err)
	}
	imp, err := s.OpenImport("", ImportProject{Name: "身份会话", Region: "四川省", PricePeriod: "2026-11"}, ImportControls{})
	if err != nil {
		t.Fatal(err)
	}
	defer imp.Close()
	it := []ImportQuotaItem{{ResourceCode: "L01", Quantity: 1}}
	res, err := imp.AddQuotas(s, []ImportQuota{{Code: "D-NEW", Title: "场地平整", Unit: "m²", Items: it}})
	if err != nil || res.Accepted != 0 || len(res.Rejected) != 1 || !strings.Contains(strings.Join(res.Rejected[0].Reasons, "；"), "D-OLD") {
		t.Fatalf("同身份不同码应退回并点名 D-OLD: %+v %v", res, err)
	}
	if res, err = imp.AddQuotas(s, []ImportQuota{{Code: "D-OLD", Items: it}}); err != nil || res.Accepted != 1 {
		t.Fatalf("同码更新应放行: %+v %v", res, err)
	}
	if res, err = imp.AddQuotas(s, []ImportQuota{
		{Code: "A1", Title: "围挡安装", Unit: "m", Items: it},
		{Code: "A2", Title: "围挡安装", Unit: "m", Items: it},
	}); err != nil || res.Accepted != 1 || len(res.Rejected) != 1 || res.Rejected[0].Code != "A2" {
		t.Fatalf("本批撞身份应退回后一条: %+v %v", res, err)
	}
	res2, err := imp.AddBills(s, []ImportBill{{Code: "Q01", Title: "场地平整", Unit: "m²", Quantity: 10, PriceOverride: 12}})
	if err != nil || res2.Accepted != 0 || len(res2.Rejected) != 1 || !strings.Contains(strings.Join(res2.Rejected[0].Reasons, "；"), "清单只能挂定额") {
		t.Fatalf("不挂定额的清单行应退回: %+v %v", res2, err)
	}
	if res2, err = imp.AddBills(s, []ImportBill{{Code: "Q01", Title: "场地平整", Unit: "m²", Quantity: 10, QuotaCode: "D-OLD"}}); err != nil || res2.Accepted != 1 {
		t.Fatalf("挂了定额的清单行应放行: %+v %v", res2, err)
	}
}
