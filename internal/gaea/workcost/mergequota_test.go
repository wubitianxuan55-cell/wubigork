package workcost

// 定额合并测试（2026-11-30）：挂接改指保留项、同一清单行已挂保留项时删重复挂接、清单
// 主定额列同步、被并定额连同含量行删除；跨专业不并；演练不写库。

import (
	"strings"
	"testing"
)

func TestMergeQuotas(t *testing.T) {
	s := regionStore(t, "四川省")
	if _, err := s.SaveResource(Resource{Code: "L01", Kind: KindLabor, Title: "普工", Unit: "工日", CurrentPrice: 300}); err != nil {
		t.Fatal(err)
	}
	for _, q := range []Quota{
		{Code: "D-KEEP", Title: "场内短驳", Unit: "m3", Specialty: "土壤修复", Items: []QuotaItem{{ResourceCode: "L01", Quantity: 0.01}}},
		{Code: "D-DUP1", Title: "场内短驳", Unit: "m³", Specialty: "土壤修复", Items: []QuotaItem{{ResourceCode: "L01", Quantity: 0.02}}},
		{Code: "D-DUP2", Title: "场内短驳 m3", Unit: "m3", Specialty: "土壤修复", Items: []QuotaItem{{ResourceCode: "L01", Quantity: 0.03}}},
		{Code: "D-OTHER", Title: "别的工序", Unit: "m3", Specialty: "市政工程", Items: []QuotaItem{{ResourceCode: "L01", Quantity: 0.01}}},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}
	// 项目甲：Q1 只挂 D-DUP1（改指）；Q2 同时挂 D-KEEP 与 D-DUP2（删重复挂接）。
	// 项目乙：Q3 挂 D-DUP2（改指）。
	pidA, _ := s.UpsertBillProject("甲项目", "a.xlsx", "", "", "", "", &RateSet{}, false, 0)
	pidB, _ := s.UpsertBillProject("乙项目", "b.xlsx", "", "", "", "", &RateSet{}, false, 0)
	q1, _ := s.SaveBillItem(BillItem{ProjectID: pidA, Code: "Q1", Title: "短驳一", Unit: "m3", Quantity: 10, QuotaCode: "D-DUP1"})
	if _, err := s.AttachBillQuotaLink(q1.ID, "D-DUP1", 10); err != nil {
		t.Fatal(err)
	}
	q2, _ := s.SaveBillItem(BillItem{ProjectID: pidA, Code: "Q2", Title: "短驳二", Unit: "m3", Quantity: 20, QuotaCode: "D-KEEP"})
	if _, err := s.AttachBillQuotaLink(q2.ID, "D-KEEP", 20); err != nil {
		t.Fatal(err)
	}
	if _, err := s.AttachBillQuotaLink(q2.ID, "D-DUP2", 15); err != nil {
		t.Fatal(err)
	}
	q3, _ := s.SaveBillItem(BillItem{ProjectID: pidB, Code: "Q3", Title: "短驳三", Unit: "m3", Quantity: 30, QuotaCode: "D-DUP2"})
	if _, err := s.AttachBillQuotaLink(q3.ID, "D-DUP2", 30); err != nil {
		t.Fatal(err)
	}

	// 规矩：跨专业不并；保留项不能同时是被并项；不在库的拒绝。
	if _, err := s.MergeQuotaPreview("D-KEEP", []string{"D-OTHER"}); err == nil || !strings.Contains(err.Error(), "跨专业不并") {
		t.Fatalf("跨专业应拒绝: %v", err)
	}
	if _, err := s.MergeQuotaPreview("D-KEEP", []string{"D-KEEP"}); err == nil {
		t.Fatal("保留项同时是被并项应拒绝")
	}
	if _, err := s.MergeQuotaPreview("D-KEEP", []string{"D-NOPE"}); err == nil {
		t.Fatal("不在库的被并项应拒绝")
	}

	// 演练：只给影响面，不写库。
	pv, err := s.MergeQuotaPreview("D-KEEP", []string{"D-DUP1", "D-DUP2", "D-DUP1"})
	if err != nil {
		t.Fatal(err)
	}
	if pv.Relinked != 2 || pv.Dropped != 1 || pv.Primary != 2 || pv.Projects != 2 {
		t.Fatalf("影响面不对: %+v", pv)
	}
	if q, _ := s.GetQuota("D-DUP1"); q == nil {
		t.Fatal("演练不应写库")
	}

	res, err := s.MergeQuotas("D-KEEP", []string{"D-DUP1", "D-DUP2", "D-DUP1"})
	if err != nil {
		t.Fatal(err)
	}
	if res.Relinked != 2 || res.Dropped != 1 || len(res.Merged) != 2 {
		t.Fatalf("合并结果不对: %+v", res)
	}
	for _, code := range []string{"D-DUP1", "D-DUP2"} {
		if _, err := s.GetQuota(code); err == nil {
			t.Fatalf("%s 应已删除", code)
		}
	}
	if use, _ := s.QuotaUsage("D-KEEP"); len(use) != 3 {
		t.Fatalf("三条清单行都应挂到 D-KEEP: %+v", use)
	}
	if l, _ := s.BillQuotaLinks(q2.ID); len(l) != 1 || l[0].QuotaCode != "D-KEEP" {
		t.Fatalf("Q2 应只剩 D-KEEP 一条挂接: %+v", l)
	}
	if l, _ := s.BillQuotaLinks(q3.ID); len(l) != 1 || l[0].QuotaCode != "D-KEEP" || l[0].Quantity != 30 {
		t.Fatalf("Q3 的挂接应改指 D-KEEP 且挂接量不变: %+v", l)
	}
	for _, id := range []int64{q1.ID, q3.ID} {
		var primary string
		_ = s.db.QueryRow(`SELECT quota_code FROM gf_bill_items WHERE id=?`, id).Scan(&primary)
		if primary != "D-KEEP" {
			t.Fatalf("清单主定额列应同步成 D-KEEP，得到 %q", primary)
		}
	}
	var n int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM gf_quota_items WHERE quota_code IN ('D-DUP1','D-DUP2')`).Scan(&n)
	if n != 0 {
		t.Fatalf("被并定额的含量行应删除，剩 %d 行", n)
	}
}
