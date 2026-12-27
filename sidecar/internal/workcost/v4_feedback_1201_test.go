package workcost

// feedback_1201_test.go —— 2026-12-01 太化南厂 025B 清库重编反馈批的用例：
//   - 同一清单重复挂同一条定额：解析端跳过第二块并点名，对账不再误报「公式没覆盖明细行」；
//   - 定额备注声明「单资源定额」：体检不再当整件定额 / 包价工料机点名；
//   - 同工序候选带含量行、同名归并逐行差异；
//   - 定额修订留痕。

import (
	"strings"
	"testing"
)

// dupQuotaRows 洗车台同款（025B R11 实测）：Q01 下 TR-SL01 挂了两块，LJ27 一块。
// 行号（表头在第 3 行）：4 清单、5 TR-SL01、6 人工、7 TR-SL01（重复）、8 人工、9 LJ27、10 材料。
var dupQuotaRows = [][]any{
	{"1", "清单", "Q01", "洗车台", "套", 1, 9, 9, "", "", 3, 6, 0},
	{"1.1", "定额", "TR-SL01", "池体挖运土方", "100m3", 0.1, 300, 30, "", "", "", "", "", "0.1 个 100m3"},
	{"", "人工", "L01", "", "", 0.1, 300, 30},
	{"1.2", "定额", "TR-SL01", "池体挖运土方", "100m3", 0.2, 300, 30},
	{"", "人工", "L01", "", "", 0.1, 300, 30},
	{"1.3", "定额", "LJ27", "混凝土地坪浇筑 C30", "10m3", 0.6, 10, 10},
	{"", "材料", "C30", "", "", 1, 10, 10},
}

func TestParseUnitPriceTreeDuplicateQuotaBlockSkippedAndNamed(t *testing.T) {
	f := sheetWithRows(t, "综合单价", treeSheetRows(dupQuotaRows...))
	b := &ProjectBundle{Resources: []ProjectResource{{Code: "L01", Kind: "人工", Title: "普通工", Unit: "工日", Price: 300}}}
	if err := parseUnitPriceSheet(f, "综合单价", b); err != nil {
		t.Fatalf("解析失败: %v", err)
	}
	if len(b.QuotaBlocks) != 2 {
		t.Fatalf("重复的第二块不该进定额块，实得 %+v", b.QuotaBlocks)
	}
	blk := blockOf(b, "Q01", "TR-SL01")
	if blk == nil || blk.Factor != 0.1 || blk.Note != "0.1 个 100m3" {
		t.Fatalf("应只留第一块（系数 0.1、带定额行备注），实得 %+v", blk)
	}
	if blockOf(b, "Q01", "LJ27") == nil {
		t.Fatalf("别的定额块不受影响，实得 %+v", b.QuotaBlocks)
	}
	if len(b.Lines) != 2 {
		t.Fatalf("消耗行应只剩第一块的 L01 与 LJ27 的 C30，实得 %d 行：%+v", len(b.Lines), b.Lines)
	}
	var dupBlock, dupDetail bool
	for _, r := range b.Skipped {
		if r.Row == 7 && strings.Contains(r.Reason, "重复挂定额 TR-SL01") && strings.Contains(r.Reason, "第 5 行") {
			dupBlock = true
		}
		if r.Row == 8 && strings.Contains(r.Reason, "重复挂接的定额 TR-SL01 第二块") {
			dupDetail = true
		}
	}
	if !dupBlock || !dupDetail {
		t.Fatalf("重复块与其明细行都要点名根因，实得 %+v", b.Skipped)
	}
	// 此前对账按码把两块的明细合起来算，报「定额行公式没覆盖全部明细行（应为 2 倍）」。
	if issues := WorkbookRecon(b); len(issues) != 0 {
		t.Fatalf("同码重复已在解析端跳过，对账不该再有不平: %+v", issues)
	}
}

// 别的来路的 bundle 里仍有重复块时，对账点名根因、不再报成公式区间问题。
func TestWorkbookReconNamesDuplicateQuota(t *testing.T) {
	b := &ProjectBundle{
		Items: []ProjectItem{{Code: "Q01", Title: "洗车台", Amount: 100}},
		QuotaBlocks: []ProjectQuotaBlock{
			{ItemCode: "Q01", Code: "D1", Factor: 1, Row: 5, Amount: 50},
			{ItemCode: "Q01", Code: "D1", Factor: 1, Row: 9, Amount: 50},
		},
		Lines: []ProjectConsumption{
			{ItemCode: "Q01", QuotaCode: "D1", ResourceCode: "L01", Quantity: 0.1, Price: 300, Amount: 30},
			{ItemCode: "Q01", QuotaCode: "D1", ResourceCode: "L01", Quantity: 0.1, Price: 300, Amount: 20},
		},
	}
	issues := WorkbookRecon(b)
	if len(issues) != 1 || issues[0].Kind != "dup_quota" {
		t.Fatalf("应只报同码重复这一处根因，实得 %+v", issues)
	}
	if txt := issues[0].Text(); !strings.Contains(txt, "同一清单重复挂同一条定额") || !strings.Contains(txt, "第 5、9 行") {
		t.Fatalf("回执行应点名两块的行号: %s", txt)
	}
}

func TestIntakeDeclaredSingleResource(t *testing.T) {
	declared := IntakeQuota{Code: "LJ03", Title: "办公家具家电摊销", Unit: "套", Note: "单资源定额：办公家具一批，按套摊",
		Items: []IntakeItem{{ResourceCode: "JJ", Title: "办公家具家电", Unit: "套", Kind: KindMaterial, Quantity: 1}}}
	if fs := shapeFindings(declared); len(fs) != 0 {
		t.Fatalf("声明了单资源定额不该再当整件定额点名: %+v", fs)
	}
	plain := declared
	plain.Code, plain.Note = "LJ04", ""
	if fs := shapeFindings(plain); len(fs) != 1 || fs[0].Kind != IntakeWhole {
		t.Fatalf("没声明的仍要点名整件定额: %+v", fs)
	}
	// 买来的服务（运输）声明单资源定额后，那一行「含装车」的采购价不当包价工料机。
	svc := IntakeQuota{Code: "TR-WC01", Title: "污染土壤密闭运输", Unit: "m3", Note: "单资源定额：运输服务采购价",
		Items: []IntakeItem{{ResourceCode: "YS", Title: "密闭运输(含装车苫盖过磅)", Unit: "t", Kind: KindMaterial, Quantity: 1}}}
	if fs := shapeFindings(svc); len(fs) != 0 {
		t.Fatalf("声明的单资源定额不当包价工料机点名: %+v", fs)
	}
	svc.Note = ""
	if fs := shapeFindings(svc); len(fs) != 1 || fs[0].Kind != IntakeBundle {
		t.Fatalf("没声明的仍要点名包价工料机: %+v", fs)
	}
	// 名称带项目参数不因声明豁免。
	bad := declared
	bad.Title = "洗车台成品(5x3x0.3m)"
	if fs := shapeFindings(bad); len(fs) != 1 || fs[0].Kind != IntakeParam {
		t.Fatalf("名称带尺寸仍要点名: %+v", fs)
	}

	s := intakeTestStore(t)
	rep, err := s.AuditIntake([]IntakeQuota{declared, plain}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Declared != 1 {
		t.Fatalf("已声明单资源定额应计 1 条，实得 %d", rep.Declared)
	}
	if w := intakeFindings(rep, IntakeWhole); len(w) != 1 || w[0].Code != "LJ04" {
		t.Fatalf("整件定额应只剩没声明的 LJ04: %+v", w)
	}
	// 全库体检同样认库内定额的备注。
	if _, err := s.SaveQuota(Quota{Code: "LJ03", OrigCode: "LJ03", Title: declared.Title, Unit: "套", Specialty: "土壤修复",
		Note: declared.Note, Items: []QuotaItem{item("", "JJ", "材料", "办公家具家电", "套", 1)}}, nil); err != nil {
		t.Fatal(err)
	}
	lib, err := s.LibraryIntake()
	if err != nil {
		t.Fatal(err)
	}
	if lib.Declared != 1 || len(intakeFindings(lib, IntakeWhole)) != 0 {
		t.Fatalf("全库体检：声明的只计数、不点名，实得 declared=%d findings=%+v", lib.Declared, lib.Findings)
	}
}

func TestIntakeCandidatesCarryItemsAndMergeDiffRows(t *testing.T) {
	s := intakeTestStore(t)
	if _, err := s.SaveQuota(Quota{Code: "D-OLD", OrigCode: "D-OLD", Title: "垫层", Unit: "m3", Specialty: "土壤修复",
		Items: []QuotaItem{item("", "RG0001", "人工", "普工", "工日", 9), item("", "JX0001", "机械", "挖掘机 1.0m³", "台班", 0.02)}}, nil); err != nil {
		t.Fatal(err)
	}
	// 同名归并：此前只报「库内 2 行 / 本簿 3 行」，哪行差多少看不出来。
	rep, err := s.AuditIntake([]IntakeQuota{{Code: "WP01", Title: "垫层", Unit: "m³", Specialty: "土壤修复",
		Items: []IntakeItem{
			{ResourceCode: "RG0001", Title: "普工", Unit: "工日", Kind: "人工", Quantity: 8},
			{ResourceCode: "JX0001", Title: "挖掘机 1.0m³", Unit: "台班", Kind: "机械", Quantity: 0.02},
			{ResourceCode: "WW0001", Title: "填埋场处置费", Unit: "m3", Kind: "外委", Quantity: 1},
		}}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Merged != 1 || len(rep.Merges) != 1 {
		t.Fatalf("应同名归并 1 条: %+v", rep.Merges)
	}
	m := rep.Merges[0]
	rows := strings.Join(m.DiffRows, "｜")
	if !m.ContentDiff || !strings.Contains(rows, "普工（RG0001）库内 9 → 本簿 8") || !strings.Contains(rows, "填埋场处置费（WW0001）仅本簿 1") {
		t.Fatalf("逐行差异应点名数值变化与单侧多出的行: diff=%q rows=%q", m.Diff, rows)
	}
	// 读表导入体检：同工序已在库的候选带上含量行，录之前就能对照。
	rep2, err := s.AuditImportStaged([]ImportQuota{{Code: "WP01", Title: "垫层", Unit: "m3",
		Items: []ImportQuotaItem{{ResourceCode: "RG0001", Quantity: 9}}}}, nil, "土壤修复")
	if err != nil {
		t.Fatal(err)
	}
	same := intakeFindings(rep2, IntakeSame)
	if len(same) != 1 || len(same[0].Candidates) != 1 {
		t.Fatalf("应报同工序已在库 1 条: %+v", same)
	}
	c := same[0].Candidates[0]
	if c.Code != "D-OLD" || len(c.Items) != 2 || c.Items[0].Title != "普工" || c.Items[0].Quantity != 9 || c.Items[0].Unit != "工日" {
		t.Fatalf("候选应带库内的含量行: %+v", c)
	}
}

func TestQuotaRevisionSnapshots(t *testing.T) {
	s := intakeTestStore(t)
	q := Quota{Code: "LJ26", OrigCode: "LJ26", Title: "混凝土地坪浇筑 C20", Unit: "10m3", Specialty: "土壤修复", Note: "0.2m 厚 × 50m²",
		Items: []QuotaItem{item("", "RG0001", "人工", "普工", "工日", 7), item("", "JX0001", "机械", "挖掘机 1.0m³", "台班", 0.3)}}
	saved, rev, err := s.SaveQuotaWithRevision(q, nil, "save_quota")
	if err != nil || saved == nil || saved.ID == 0 {
		t.Fatalf("新建失败: %v", err)
	}
	if rev != nil {
		t.Fatalf("新建不留快照: %+v", rev)
	}
	if _, rev, err = s.SaveQuotaWithRevision(q, nil, "项目导入：R12.xlsx"); err != nil || rev != nil {
		t.Fatalf("内容没变的重复保存不留快照: rev=%+v err=%v", rev, err)
	}
	q.Items = []QuotaItem{item("", "RG0001", "人工", "普工", "工日", 6.5), item("", "JX0001", "机械", "挖掘机 1.0m³", "台班", 0.3)}
	_, rev, err = s.SaveQuotaWithRevision(q, nil, "项目导入：R12.xlsx")
	if err != nil || rev == nil {
		t.Fatalf("含量变了应留快照: rev=%+v err=%v", rev, err)
	}
	if rev.Rev != 1 || rev.ReplacedBy != "项目导入：R12.xlsx" || len(rev.Items) != 2 || rev.Items[0].Quantity != 7 ||
		rev.Title != "混凝土地坪浇筑 C20" || rev.Note != "0.2m 厚 × 50m²" || !strings.Contains(rev.Diff, "RG0001 7→6.5") {
		t.Fatalf("快照应是旧状态（第 1 版）: %+v", rev)
	}
	q.Title, q.Note = "混凝土地坪浇筑 C25", "改配比"
	_, rev2, err := s.SaveQuotaWithRevision(q, nil, "界面编辑")
	if err != nil || rev2 == nil || rev2.Rev != 2 {
		t.Fatalf("头字段变了应留第 2 版快照: rev=%+v err=%v", rev2, err)
	}
	if !strings.Contains(rev2.Diff, "名称「混凝土地坪浇筑 C20」→「混凝土地坪浇筑 C25」") || !strings.Contains(rev2.Diff, "备注改写") {
		t.Fatalf("差异摘要应点名改了什么: %q", rev2.Diff)
	}
	revs, err := s.QuotaRevisions("LJ26")
	if err != nil || len(revs) != 2 || revs[0].Rev != 2 || revs[1].Rev != 1 || revs[1].Items[0].Quantity != 7 {
		t.Fatalf("历次修订应新的在前: %+v err=%v", revs, err)
	}
	cur, err := s.GetQuota("LJ26")
	if err != nil || cur.Items[0].Quantity != 6.5 || cur.Title != "混凝土地坪浇筑 C25" {
		t.Fatalf("现行定额应是新内容: %+v err=%v", cur, err)
	}
}

// 导入测算簿：定额行「备注」进库；重导改了既有定额的含量时留快照并在结果里点名，
// 同一份簿再导一次不留噪音。
func TestApplyProjectBundleRecordsRevisionsAndQuotaNote(t *testing.T) {
	s := regionStore(t, "四川省")
	b1 := sampleBundle("修订项目", "rev.xlsx", "", "四川省", "2026-11", 300)
	b1.QuotaBlocks[0].Note = "0.5 工/m³"
	if res := s.ApplyProjectBundle(b1); len(res.Errors) != 0 || res.QuotaRevised != 0 {
		t.Fatalf("首次导入: %+v", res)
	}
	if q, err := s.GetQuota("WP01"); err != nil || q.Note != "0.5 工/m³" {
		t.Fatalf("定额行备注应进库: %+v err=%v", q, err)
	}
	b2 := sampleBundle("修订项目", "rev.xlsx", "", "四川省", "2026-11", 300)
	b2.Lines[0].Quantity = 0.6
	b2.QuotaBlocks[0].Note = "0.6 工/m³"
	res := s.ApplyProjectBundle(b2)
	if len(res.Errors) != 0 || res.QuotaRevised != 1 || len(res.QuotaRevisions) != 1 {
		t.Fatalf("含量变了应留 1 条快照: %+v", res)
	}
	if line := res.QuotaRevisions[0]; !strings.Contains(line, "WP01") || !strings.Contains(line, "L01 0.5→0.6") {
		t.Fatalf("明细应点名定额与改了什么: %q", line)
	}
	if q, err := s.GetQuota("WP01"); err != nil || q.Note != "0.6 工/m³" || q.Items[0].Quantity != 0.6 {
		t.Fatalf("现行定额应随工作簿刷新: %+v err=%v", q, err)
	}
	if revs, err := s.QuotaRevisions("WP01"); err != nil || len(revs) != 1 || revs[0].Items[0].Quantity != 0.5 || revs[0].ReplacedBy != "项目导入：rev.xlsx" {
		t.Fatalf("快照应是旧含量、来源记导入文件: %+v err=%v", revs, err)
	}
	if res := s.ApplyProjectBundle(b2); res.QuotaRevised != 0 {
		t.Fatalf("同一份簿再导不留快照: %+v", res.QuotaRevisions)
	}
}
