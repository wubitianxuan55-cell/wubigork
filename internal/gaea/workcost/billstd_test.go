package workcost

// 标准清单项测试（2026-11-30）：身份归并（项目编码 / 单位写法 / 分部叫法不同仍是同一个
// 标准清单项）、改名后重新归并、拆解模板聚合（覆盖项目数、换算系数中位数、特征原文）、
// 存量补授。

import (
	"strings"
	"testing"
)

func stdOf(t *testing.T, s *Store, id int64) string {
	t.Helper()
	var code string
	if err := s.db.QueryRow(`SELECT std_code FROM gf_bill_items WHERE id=?`, id).Scan(&code); err != nil {
		t.Fatalf("读标准清单项码失败: %v", err)
	}
	return code
}

func TestBillStd_IdentityAssignAndTemplate(t *testing.T) {
	s := regionStore(t, "四川省")
	for _, r := range []Resource{
		{Code: "L01", Kind: "人工", Title: "普工", Unit: "工日", CurrentPrice: 300},
		{Code: "C20", Kind: "材料", Title: "商品混凝土", Unit: "m3", CurrentPrice: 430},
	} {
		if _, err := s.SaveResource(r); err != nil {
			t.Fatal(err)
		}
	}
	for _, q := range []Quota{
		{Code: "D-WD", Title: "围挡安装", Unit: "m2", Items: []QuotaItem{{ResourceCode: "L01", Quantity: 0.1}}},
		{Code: "D-JC", Title: "基础浇筑", Unit: "m3", Items: []QuotaItem{{ResourceCode: "C20", Quantity: 1.02}}},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}
	mk := func(name, file string) int64 {
		t.Helper()
		pid, err := s.UpsertBillProject(name, file, "", "", "", "", &RateSet{}, false, 0)
		if err != nil {
			t.Fatal(err)
		}
		if err := s.UpdateBillProjectProfile(pid, "土壤修复", "四川省", "2026-11"); err != nil {
			t.Fatal(err)
		}
		return pid
	}
	pa, pb := mk("甲项目", "a.xlsx"), mk("乙项目", "b.xlsx")
	a, err := s.SaveBillItem(BillItem{ProjectID: pa, Code: "TL43", Title: "施工围挡", Unit: "m2", Division: "临建", Quantity: 1563.81, Feature: "高2m彩钢"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.AttachBillQuotaLink(a.ID, "D-WD", 1563.81); err != nil {
		t.Fatal(err)
	}
	b, err := s.SaveBillItem(BillItem{ProjectID: pb, Code: "010607004001", Title: "施工围挡", Unit: "㎡", Division: "临建工程", Quantity: 1400, Feature: "高度2m，彩钢压型板"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.AttachBillQuotaLink(b.ID, "D-WD", 1400); err != nil {
		t.Fatal(err)
	}
	if _, err := s.AttachBillQuotaLink(b.ID, "D-JC", 100); err != nil {
		t.Fatal(err)
	}
	// 项目编码、单位写法（m2 / ㎡）、分部叫法都不同，身份相同 → 同一个标准清单项。
	stdA, stdB := stdOf(t, s, a.ID), stdOf(t, s, b.ID)
	if stdA == "" || !strings.HasPrefix(stdA, "B") || len(stdA) != 8 || stdA != stdB {
		t.Fatalf("应归成同一个标准清单项（B+专业2+分部2+流水3）: %q / %q", stdA, stdB)
	}
	// 换一个单位就是另一个标准清单项。
	c, err := s.SaveBillItem(BillItem{ProjectID: pa, Code: "TL44", Title: "施工围挡", Unit: "m", Quantity: 500})
	if err != nil {
		t.Fatal(err)
	}
	stdC := stdOf(t, s, c.ID)
	if stdC == "" || stdC == stdA {
		t.Fatalf("单位不同应是另一个标准清单项: %q", stdC)
	}
	// 改名后重新归并（原码留给同名同单位的其他行）。
	if _, err := s.SaveBillItem(BillItem{ProjectID: pa, Code: "TL44", Title: "施工围挡（按米）", Unit: "m", Quantity: 500}); err != nil {
		t.Fatal(err)
	}
	if got := stdOf(t, s, c.ID); got == "" || got == stdA || got == stdC {
		t.Fatalf("改名后应另归一个标准清单项: %q（原 %q）", got, stdC)
	}

	tpl, err := s.BillTemplate(stdA)
	if err != nil || tpl == nil {
		t.Fatalf("取拆解模板失败: %+v %v", tpl, err)
	}
	if tpl.Std.Projects != 2 || tpl.Std.Rows != 2 || tpl.Std.Title != "施工围挡" || tpl.Std.Unit != "m2" {
		t.Fatalf("模板概要不对: %+v", tpl.Std)
	}
	if len(tpl.Quotas) != 2 || tpl.Quotas[0].Code != "D-WD" || tpl.Quotas[0].Projects != 2 || tpl.Quotas[0].Factor != 1 ||
		tpl.Quotas[1].Code != "D-JC" || tpl.Quotas[1].Projects != 1 || tpl.Quotas[1].Rows != 1 {
		t.Fatalf("拆解序列不对: %+v", tpl.Quotas)
	}
	if f := tpl.Quotas[1].Factor; f < 0.0714 || f > 0.0715 {
		t.Fatalf("换算系数应 = 100/1400，得 %v", f)
	}
	if len(tpl.Features) != 2 || !strings.Contains(tpl.Features[1].Feature, "彩钢压型板") {
		t.Fatalf("特征样例不对: %+v", tpl.Features)
	}
	// 不存在的标准码：nil。
	if tpl, err := s.BillTemplate("B99000000"); err != nil || tpl != nil {
		t.Fatalf("不存在的标准码应返回 nil: %+v %v", tpl, err)
	}
	// 概要索引：一个标准清单项、两个项目。
	idx, err := s.BillStdIndex()
	if err != nil || idx[stdA] == nil || idx[stdA].Projects != 2 || idx[stdA].Rows != 2 {
		t.Fatalf("标准清单项概要不对: %+v %v", idx[stdA], err)
	}
}

func TestEnsureBillStd_BackfillAndSpecialty(t *testing.T) {
	s := regionStore(t, "四川省")
	pid, err := s.UpsertBillProject("补授项目", "bf.xlsx", "", "", "", "", &RateSet{}, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.UpdateBillProjectProfile(pid, "土壤修复", "四川省", "2026-11"); err != nil {
		t.Fatal(err)
	}
	x, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "X1", Title: "污染土壤开挖", Unit: "m3", Quantity: 10})
	if err != nil {
		t.Fatal(err)
	}
	y, err := s.SaveBillItem(BillItem{ProjectID: pid, Code: "X2", Title: "污染土壤开挖", Unit: "m³", Quantity: 20})
	if err != nil {
		t.Fatal(err)
	}
	// 模拟迁移前的存量：标准码为空。重开库触发补授。
	if _, err := s.db.Exec(`UPDATE gf_bill_items SET std_code=''`); err != nil {
		t.Fatal(err)
	}
	s2 := Open(s.DB())
	stdX, stdY := stdOf(t, s2, x.ID), stdOf(t, s2, y.ID)
	if stdX == "" || stdX != stdY {
		t.Fatalf("补授后两条同身份的行应同码: %q / %q", stdX, stdY)
	}
	// 专业不同不归并：另一个专业的项目里的同名清单行是另一个标准清单项；同专业的
	// 第三个项目则归并进来。
	mk := func(name, file, specialty string) int64 {
		t.Helper()
		id, err := s.UpsertBillProject(name, file, "", "", "", "", &RateSet{}, false, 0)
		if err != nil {
			t.Fatal(err)
		}
		if err := s.UpdateBillProjectProfile(id, specialty, "四川省", "2026-11"); err != nil {
			t.Fatal(err)
		}
		return id
	}
	z, err := s.SaveBillItem(BillItem{ProjectID: mk("市政项目", "sz.xlsx", "市政工程"), Code: "X3", Title: "污染土壤开挖", Unit: "m3", Quantity: 30})
	if err != nil {
		t.Fatal(err)
	}
	if stdZ := stdOf(t, s, z.ID); stdZ == "" || stdZ == stdX {
		t.Fatalf("别的专业不应归并: %q", stdZ)
	}
	w, err := s.SaveBillItem(BillItem{ProjectID: mk("土壤二标", "tr2.xlsx", "土壤修复"), Code: "X4", Title: "污染土壤开挖", Unit: "m³", Quantity: 40})
	if err != nil {
		t.Fatal(err)
	}
	if got := stdOf(t, s, w.ID); got != stdX {
		t.Fatalf("同专业的另一个项目应归并进来: %q（应 %q）", got, stdX)
	}
}
