package workcost

import (
	"strings"
	"testing"
)

func seedMeasureItems(t *testing.T, s *Store, items ...MeasureItem) {
	t.Helper()
	if err := s.SyncMeasureItems("bill-measure-test", items); err != nil {
		t.Fatalf("同步计量库失败: %v", err)
	}
}

func TestBillMeasureIdentityUsesMeasureCodeAcrossProjects(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedDict(t, s, DictSpecialty, "土壤修复")
	seedMeasureItems(t, s, MeasureItem{
		Code: "010101001", Name: "挖单独土方", Unit: "m³", Source: "GB/T 50854-2024",
	})
	pa, err := s.UpsertBillProject("项目甲", "a.xlsx", "", "", "", "", nil, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	pb, err := s.UpsertBillProject("项目乙", "b.xlsx", "", "", "", "", nil, false, 0)
	if err != nil {
		t.Fatal(err)
	}

	a, err := s.SaveBillItem(BillItem{ProjectID: pa, Code: "TJ-01", Title: "挖单独土方", Unit: "m3", Quantity: 10})
	if err != nil {
		t.Fatalf("保存项目甲失败: %v", err)
	}
	b, err := s.SaveBillItem(BillItem{ProjectID: pb, Code: "A01", Title: "挖单独土方", Unit: "m³", Quantity: 20})
	if err != nil {
		t.Fatalf("保存项目乙失败: %v", err)
	}
	if a.MeasureCode != "010101001" || b.MeasureCode != "010101001" {
		t.Fatalf("两条应自动关联同一计量项目: a=%q b=%q", a.MeasureCode, b.MeasureCode)
	}
	if a.StdCode == "" || a.StdCode != b.StdCode {
		t.Fatalf("跨项目同计量项目应复用 std_code: a=%q b=%q", a.StdCode, b.StdCode)
	}

	borrowed, err := s.SaveBillItem(BillItem{
		ProjectID: pb, Code: "A02", MeasureCode: "010101001", MeasureBorrowed: true,
		Title: "特殊部位挖土", Unit: "m³", Quantity: 2,
	})
	if err != nil {
		t.Fatalf("显式借用口径应允许保存: %v", err)
	}
	if borrowed.StdCode == a.StdCode {
		t.Fatalf("借用口径必须保留自己的标准清单项身份，不能并进被借项目: %q", borrowed.StdCode)
	}
}

func TestBillSaveRejectsStdCodeAsProjectSource(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureItems(t, s, MeasureItem{Code: "M001", Name: "施工围挡", Unit: "m²"})
	pid, _ := s.UpsertBillProject("项目", "p.xlsx", "", "", "", "", nil, false, 0)

	_, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "B0123013", Title: "施工围挡", Unit: "m²", Quantity: 1})
	if err == nil || !strings.Contains(err.Error(), "标准清单项码") {
		t.Fatalf("B 码不应能作为新项目原码，得到 %v", err)
	}
}

func TestBillSaveRequiresMeasureForNewNonstandardCode(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureItems(t, s, MeasureItem{Code: "M001", Name: "施工围挡", Unit: "m²"})
	pid, _ := s.UpsertBillProject("项目", "p.xlsx", "", "", "", "", nil, false, 0)

	_, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "A01", Title: "库外自定义项目", Unit: "m²", Quantity: 1})
	if err == nil || !strings.Contains(err.Error(), "没有关联计量标准") {
		t.Fatalf("新项目原码无法唯一对应计量项目时应拒收，得到 %v", err)
	}
}

func TestBillMeasureMismatchRequiresExplicitBorrow(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureItems(t, s, MeasureItem{Code: "010101001", Name: "挖单独土方", Unit: "m³"})
	pid, _ := s.UpsertBillProject("项目", "p.xlsx", "", "", "", "", nil, false, 0)

	row := BillItem{ProjectID: pid, Code: "A01", MeasureCode: "010101001", Title: "场地平整", Unit: "m³", Quantity: 1}
	// V5 断言差（2026-12-27 A3，造价场自测 fbmy5fbdbs-0）：报错由笼统的「不一致」改成
	// 名称 / 单位分别点名——这里单位相同、只有名称不同，不该提单位。
	if _, err := s.SaveBillItem(row); err == nil || !strings.Contains(err.Error(), "对不上") ||
		!strings.Contains(err.Error(), "名称不同") || strings.Contains(err.Error(), "单位不同") {
		t.Fatalf("名称/单位对不上且未标借用应拒收并点名名称，得到 %v", err)
	}
	row.MeasureBorrowed = true
	if _, err := s.SaveBillItem(row); err != nil {
		t.Fatalf("明确借用后应允许: %v", err)
	}
}

func TestEnsureBillMeasureLinksConservativeBackfill(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureItems(t, s,
		MeasureItem{Code: "010101001", Name: "挖单独土方", Unit: "m³"},
		MeasureItem{Code: "M001", Name: "同名项目", Unit: "项"},
		MeasureItem{Code: "M002", Name: "同名项目", Unit: "项"},
	)
	pid, _ := s.UpsertBillProject("历史项目", "old.xlsx", "", "", "", "", nil, false, 0)
	// 直接插历史行，绕过新行校验，模拟 V47 前存量。
	for _, q := range []struct {
		code, title, unit string
	}{
		{"010101001001", "挖单独土方", "m3"}, // 12 位码前九位 + 身份一致：可补
		{"OLD-01", "同名项目", "项"},         // 名称不唯一：不猜
		{"OLD-02", "库外项目", "m²"},        // 无命中：留空
	} {
		if _, err := s.DB().Exec(`INSERT INTO gf_bill_items(project_id,code,title,unit,quantity) VALUES(?,?,?,?,1)`,
			pid, q.code, q.title, q.unit); err != nil {
			t.Fatal(err)
		}
	}
	// 清掉同步阶段可能留下的补链标记，显式跑一次 V47 补链。
	if _, err := s.DB().Exec(`DELETE FROM gf_measure_meta WHERE key='bill_links_v1'`); err != nil {
		t.Fatal(err)
	}
	if err := s.EnsureBillMeasureLinks(); err != nil {
		t.Fatalf("补链失败: %v", err)
	}
	got := map[string]string{}
	rows, err := s.DB().Query(`SELECT code,measure_code FROM gf_bill_items ORDER BY code`)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var code, measure string
		if err := rows.Scan(&code, &measure); err != nil {
			t.Fatal(err)
		}
		got[code] = measure
	}
	if got["010101001001"] != "010101001" {
		t.Fatalf("唯一国标码应补链，得到 %q", got["010101001001"])
	}
	if got["OLD-01"] != "" || got["OLD-02"] != "" {
		t.Fatalf("无法唯一确认的历史行不应猜链: %#v", got)
	}
}

func TestLegacyAutoMCodeCanStillBeEdited(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureItems(t, s, MeasureItem{Code: "M001", Name: "施工围挡", Unit: "m²"})
	pid, _ := s.UpsertBillProject("历史项目", "old.xlsx", "", "", "", "", nil, false, 0)
	if _, err := s.DB().Exec(`INSERT INTO gf_bill_items(project_id,code,title,unit,quantity)
VALUES(?, 'M001', '旧手填项目', '项', 1)`, pid); err != nil {
		t.Fatal(err)
	}
	got, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "M001", Title: "旧手填项目", Unit: "项", Quantity: 2})
	if err != nil {
		t.Fatalf("V47 前自动 M 码的历史行应可原样编辑: %v", err)
	}
	if got.MeasureCode != "" {
		t.Fatalf("旧自动 M 码不能被误解释成计量项目 M001，得到 %q", got.MeasureCode)
	}
}

func TestDeleteMeasureBlockedWhenReferencedByBill(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	if _, err := s.DB().Exec(`INSERT INTO gf_measure_items(code,name,unit,source,builtin) VALUES('M999','挖单独土方','m³','库内补充项目',0)`); err != nil {
		t.Fatal(err)
	}
	pid, _ := s.UpsertBillProject("项目", "p.xlsx", "", "", "", "", nil, false, 0)
	if _, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "A01", MeasureCode: "M999", Title: "挖单独土方", Unit: "m³", Quantity: 1}); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteMeasureItem("M999"); err == nil || !strings.Contains(err.Error(), "仍被") {
		t.Fatalf("被清单引用的计量项目不应能删除，得到 %v", err)
	}
}

func TestDifferentMeasureCodesDoNotShareStdBySameTitle(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureItems(t, s,
		MeasureItem{Code: "M001", Name: "专项服务", Unit: "项"},
		MeasureItem{Code: "M002", Name: "专项服务", Unit: "项"},
	)
	pid, _ := s.UpsertBillProject("项目", "p.xlsx", "", "", "", "", nil, false, 0)
	a, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "A01", MeasureCode: "M001", Title: "专项服务", Unit: "项", Quantity: 1})
	if err != nil {
		t.Fatal(err)
	}
	b, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "A02", MeasureCode: "M002", Title: "专项服务", Unit: "项", Quantity: 1})
	if err != nil {
		t.Fatal(err)
	}
	if a.StdCode == "" || b.StdCode == "" || a.StdCode == b.StdCode {
		t.Fatalf("不同计量项目即使同名同单位也不能共用一个标准项码: %q / %q", a.StdCode, b.StdCode)
	}
}

func TestImportCommitMeasureContractFailsBeforeWriting(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureItems(t, s, MeasureItem{Code: "M001", Name: "施工围挡", Unit: "m²"})
	r, err := s.SaveResource(Resource{Kind: KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 300})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(Quota{Code: "D1", Title: "围挡安装", Unit: "m²",
		Items: []QuotaItem{{ResourceCode: r.Code, Quantity: 0.1}}}, nil); err != nil {
		t.Fatal(err)
	}
	imp, err := s.OpenImport("", ImportProject{Name: "新项目"}, ImportControls{})
	if err != nil {
		t.Fatal(err)
	}
	res, err := imp.AddBills(s, []ImportBill{{
		Code: "B0123013", MeasureCode: "M001", Title: "施工围挡", Unit: "m²",
		Quantity: 1, QuotaCode: "D1",
	}})
	if err != nil || res.Accepted != 1 {
		t.Fatalf("暂存阶段应接受，写入前再统一过编码契约: res=%+v err=%v", res, err)
	}
	if _, err := imp.Commit(s); err == nil || !strings.Contains(err.Error(), "标准清单项码") {
		t.Fatalf("提交前应因 B 码原码拒收，得到 %v", err)
	}
	if ps, _ := s.BillProjects(); len(ps) != 0 {
		t.Fatalf("编码契约失败时不应先建项目，实得 %+v", ps)
	}
}
