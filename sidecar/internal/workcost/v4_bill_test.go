// bill_test.go — 清单层（gf_projects + gf_bill_items）单元测试。
//
// 口径（用户定调 2026-10-07）：造价数据库只是数据库——录入费率/清单/模版，
// 不做加总。本文件钉住：项目+费率 CRUD、清单项 CRUD（工程量/引用定额）、
// 手填行自动 P 编号、幂等更新。
package workcost

import "testing"

func TestBillProjectRatesRoundtrip(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()

	id, err := s.UpsertBillProject("测试项目", "test.xlsx", "/tmp/test.xlsx", "乐山", "90 天", "综合单价只含人材机", nil, false, 0)
	if err != nil {
		t.Fatalf("建项目失败: %v", err)
	}
	// 新建且未给费率 → 默认 10/2/7/9。
	projects, err := s.BillProjects()
	if err != nil || len(projects) != 1 {
		t.Fatalf("项目列表应 1 个: %v", err)
	}
	if projects[0].ManagementRate != 0.1 || projects[0].TaxRate != 0.09 {
		t.Errorf("默认费率应 10%%/9%%，得到 %.3f/%.3f", projects[0].ManagementRate, projects[0].TaxRate)
	}

	// 改费率（录入数据随时可调）。
	if err := s.UpdateBillProjectRates(id, RateSet{ManagementRate: 0.12, RegulatoryRate: 0.03, ProfitRate: 0.08, TaxRate: 0.09}, true, 1200000); err != nil {
		t.Fatalf("改费率失败: %v", err)
	}
	projects, _ = s.BillProjects()
	if projects[0].ManagementRate != 0.12 || !projects[0].ProfitIncludesRegulatory || projects[0].ControlPrice != 1200000 {
		t.Errorf("费率回读不符: %+v", projects[0])
	}

	// 同名再 upsert → 更新不新建（rates=nil 不覆盖费率）。
	if _, err := s.UpsertBillProject("测试项目", "test2.xlsx", "/tmp/t2.xlsx", "", "", "", nil, false, 0); err != nil {
		t.Fatalf("重导入失败: %v", err)
	}
	projects, _ = s.BillProjects()
	if len(projects) != 1 {
		t.Fatalf("同名项目应走更新，得到 %d 个", len(projects))
	}
	if projects[0].ManagementRate != 0.12 {
		t.Errorf("rates=nil 不应覆盖费率，得到 %.3f", projects[0].ManagementRate)
	}
}

func TestBillItemSaveAndAutoCode(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()

	id, _ := s.UpsertBillProject("项目A", "a.xlsx", "", "", "", "", nil, false, 0)

	// 套定额的清单项（编码显式）。
	saved, err := s.SaveBillItem(BillItem{ProjectID: id, Code: "WP01", Title: "施工便道", Unit: "m", Quantity: 850, QuotaCode: "WP01"})
	if err != nil {
		t.Fatalf("保存清单项失败: %v", err)
	}
	if saved.ID == 0 {
		t.Fatal("应分配 id")
	}

	// 手填行×2：code 空 → 自动 P001/P002（M 前缀保留给计量库补充项目）。
	for _, title := range []string{"外委监测", "成品保护"} {
		if _, err := s.SaveBillItem(BillItem{ProjectID: id, Title: title, Unit: "项", Quantity: 1, PriceOverride: 12000}); err != nil {
			t.Fatalf("手填行 %s 失败: %v", title, err)
		}
	}
	items, err := s.BillItems(id)
	if err != nil || len(items) != 3 {
		t.Fatalf("清单应 3 条，得到 %d（err=%v）", len(items), err)
	}
	if items[1].Code != "P001" || items[2].Code != "P002" {
		t.Errorf("手填行应自动编号 P001/P002，得到 %s/%s", items[1].Code, items[2].Code)
	}
	if items[0].Quantity != 850 {
		t.Errorf("工程量应 850，得到 %v", items[0].Quantity)
	}

	// 同编码再保存 = 更新（改工程量）。
	if _, err := s.SaveBillItem(BillItem{ProjectID: id, Code: "WP01", Title: "施工便道", Unit: "m", Quantity: 900, QuotaCode: "WP01"}); err != nil {
		t.Fatalf("更新清单项失败: %v", err)
	}
	items, _ = s.BillItems(id)
	if len(items) != 3 || items[0].Quantity != 900 {
		t.Errorf("同编码应走更新：条数 %d，工程量 %v", len(items), items[0].Quantity)
	}

	// 删除。
	if err := s.DeleteBillItem(items[2].ID); err != nil {
		t.Fatalf("删除失败: %v", err)
	}
	items, _ = s.BillItems(id)
	if len(items) != 2 {
		t.Errorf("删除后应 2 条，得到 %d", len(items))
	}

	// itemCount 聚合。
	projects, _ := s.BillProjects()
	if projects[0].ItemCount != 2 {
		t.Errorf("itemCount 聚合应 2，得到 %d", projects[0].ItemCount)
	}
}

// TestBillItemListPriceRoundtrip 原表综合单价快照（SchemaV34）：保存即落、
// 读回即有；UI 编辑整卡回传保全；置 0 = 导入刷新口径（工作簿撤价）。
func TestBillItemListPriceRoundtrip(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()

	id, _ := s.UpsertBillProject("快照项目", "b.xlsx", "", "", "", "", nil, false, 0)
	if _, err := s.SaveBillItem(BillItem{ProjectID: id, Code: "WP01", Title: "施工便道", Unit: "m", Quantity: 850, QuotaCode: "WP01", ListPrice: 234.2}); err != nil {
		t.Fatalf("保存清单项失败: %v", err)
	}
	items, err := s.BillItems(id)
	if err != nil || len(items) != 1 {
		t.Fatalf("清单应 1 条，得到 %d（err=%v）", len(items), err)
	}
	if items[0].ListPrice != 234.2 {
		t.Errorf("原表综合单价快照应 234.2，得到 %v", items[0].ListPrice)
	}

	// 编辑回传整卡（含快照）→ 快照保全。
	if _, err := s.SaveBillItem(BillItem{ProjectID: id, Code: "WP01", Title: "施工便道改", Unit: "m", Quantity: 900, QuotaCode: "WP01", ListPrice: 234.2}); err != nil {
		t.Fatalf("更新清单项失败: %v", err)
	}
	if items, _ = s.BillItems(id); len(items) != 1 || items[0].ListPrice != 234.2 {
		t.Errorf("整卡回传后快照应保全 234.2，得到 %.2f", items[0].ListPrice)
	}

	// 置 0 再存 = 撤快照（重导入工作簿未给价的口径）。
	if _, err := s.SaveBillItem(BillItem{ProjectID: id, Code: "WP01", Title: "施工便道改", Unit: "m", Quantity: 900, QuotaCode: "WP01"}); err != nil {
		t.Fatalf("清零保存失败: %v", err)
	}
	if items, _ = s.BillItems(id); len(items) != 1 || items[0].ListPrice != 0 {
		t.Errorf("清零保存后快照应为 0，得到 %.2f", items[0].ListPrice)
	}
}

// TestResolveQuotaUnification 定额编码解析规则：V29 四态（空库直用 / 同源重导入复用 /
// 内容全等跨项目复用 / 冲突消歧）+ 2026-11-25 定额专业随来源定、跨专业不并。
func TestResolveQuotaUnification(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedDict(t, s, DictSpecialty, "土壤修复", "市政")

	// ① 空库：原码直用。
	got, err := s.ResolveQuota("WP02", "施工便道", "m", "3m宽", "项目导入：A.xlsx", "")
	if err != nil || got.Code != "WP02" || got.Reuse {
		t.Fatalf("空库应直用原码，得到 %+v（err=%v）", got, err)
	}
	if _, err := s.SaveQuota(Quota{Code: "WP02", OrigCode: "WP02", Title: "施工便道", Unit: "m", Note: "3m宽", Source: "项目导入：A.xlsx"}, nil); err != nil {
		t.Fatalf("建定额失败: %v", err)
	}

	// ② 同源重导入：复用，且是本项目自己的定额（随工作簿刷新）。
	got, err = s.ResolveQuota("WP02", "施工便道", "m", "3m宽", "项目导入：A.xlsx", "")
	if err != nil || got.Code != "WP02" || !got.Reuse || !got.SameSource {
		t.Fatalf("同源重导入应复用，得到 %+v（err=%v）", got, err)
	}

	// ③ 他项目内容全等（双方未标注专业）：复用（真统一），但不是本项目自己的定额。
	got, err = s.ResolveQuota("WP02", "施工便道", "m", "3m宽", "项目导入：B.xlsx", "")
	if err != nil || got.Code != "WP02" || !got.Reuse || got.SameSource {
		t.Fatalf("内容全等应跨项目复用，得到 %+v（err=%v）", got, err)
	}

	// ④ 他项目内容不同（名称不同）：消歧 WP02-2，且 orig_code 保留原码。2026-11-30 起
	// 内容只看定额身份（归一名称 + 单位），清单特征不再参与——它是清单的。
	got, err = s.ResolveQuota("WP02", "施工围挡", "m", "5m宽双车道", "项目导入：C.xlsx", "")
	if err != nil || got.Code != "WP02-2" {
		t.Fatalf("内容不同应消歧 WP02-2，得到 %+v（err=%v）", got, err)
	}
	if _, err := s.SaveQuota(Quota{Code: got.Code, OrigCode: "WP02", Title: "施工围挡", Unit: "m", Note: "5m宽双车道", Source: "项目导入：C.xlsx"}, nil); err != nil {
		t.Fatalf("消歧定额落库失败: %v", err)
	}
	q, err := s.GetQuota("WP02-2")
	if err != nil || q.OrigCode != "WP02" {
		t.Fatalf("消歧定额应保留 orig_code=WP02，得到 %q（err=%v）", q.OrigCode, err)
	}
	// 第四种内容：WP02-3（只解析不落库，下面⑤要用这个空位）。
	got, err = s.ResolveQuota("WP02", "冲洗场地", "m", "6m宽", "项目导入：D.xlsx", "")
	if err != nil || got.Code != "WP02-3" {
		t.Fatalf("第三个冲突应 WP02-3，得到 %+v（err=%v）", got, err)
	}

	// ⑤ 外专业同码同内容：不并——另立本专业新定额，溯源记借鉴。
	if _, _, err := s.saveQuota(s.db, Quota{Code: "WP02", OrigCode: "WP02", Title: "施工便道", Unit: "m", Note: "3m宽",
		Source: "项目导入：A.xlsx", Specialty: "土壤修复"}, nil, "测试"); err != nil {
		t.Fatalf("把 WP02 标成土壤修复失败: %v", err)
	}
	got, err = s.ResolveQuota("WP02", "施工便道", "m", "3m宽", "项目导入：E.xlsx", "市政")
	if err != nil || got.Code != "WP02-3" || got.Reuse || got.Derived != "借鉴 土壤修复 WP02" {
		t.Fatalf("外专业同内容应另立（WP02-3 尚未被占用）并记借鉴，得到 %+v（err=%v）", got, err)
	}
	// ⑥ 同专业同内容：复用同一条。
	got, err = s.ResolveQuota("WP02", "施工便道", "m", "3m宽", "项目导入：F.xlsx", "土壤修复")
	if err != nil || got.Code != "WP02" || !got.Reuse || got.Derived != "" {
		t.Fatalf("同专业同内容应复用，得到 %+v（err=%v）", got, err)
	}
	// ⑦ 任一方未标注专业：仍按内容复用（待整理的数据不因缺专业而裂开）。
	got, err = s.ResolveQuota("WP02", "施工便道", "m", "3m宽", "项目导入：G.xlsx", "")
	if err != nil || got.Code != "WP02" || !got.Reuse {
		t.Fatalf("未标注专业应按内容复用，得到 %+v（err=%v）", got, err)
	}
	// ⑧ 码库里没有、但库内已有同工序同规格的（2026-11-30「同工序同规格只能有一条」）：
	// 挂过去不另建，SameIdentity 置位；清单特征不同也不影响。
	got, err = s.ResolveQuota("ZZ-9", "施工便道", "m", "完全不同的特征", "项目导入：H.xlsx", "土壤修复")
	if err != nil || got.Code != "WP02" || !got.Reuse || !got.SameIdentity || got.SameSource {
		t.Fatalf("同工序同规格应归并到 WP02，得到 %+v（err=%v）", got, err)
	}
	// ⑨ 单位归一：m³ 与 m3 是同一种规格。
	if _, err := s.SaveQuota(Quota{Code: "D1", OrigCode: "D1", Title: "垫层浇筑", Unit: "m³", Source: "项目导入：A.xlsx"}, nil); err != nil {
		t.Fatal(err)
	}
	got, err = s.ResolveQuota("X1", "垫层浇筑", "m3", "", "项目导入：B.xlsx", "")
	if err != nil || got.Code != "D1" || !got.SameIdentity {
		t.Fatalf("m³ 与 m3 应是同一条，得到 %+v（err=%v）", got, err)
	}
	// 名称差一个规格就不是同一条：新建。
	got, err = s.ResolveQuota("X2", "垫层浇筑 C30", "m3", "", "项目导入：B.xlsx", "")
	if err != nil || got.Code != "X2" || got.Reuse {
		t.Fatalf("规格不同应新建，得到 %+v（err=%v）", got, err)
	}
}

// TestDeleteBillProject 整体删除：项目+清单+独占定额；他项目引用的共享定额
// 与资源保留（编码统一复用的产物不动）。
func TestDeleteBillProject(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedDict(t, s, DictSpecialty, "土壤修复", "市政")

	idA, _ := s.UpsertBillProject("项目A", "a.xlsx", "", "", "", "", nil, false, 0)
	idB, _ := s.UpsertBillProject("项目B", "b.xlsx", "", "", "", "", nil, false, 0)

	// A 的独占定额 QA1；A、B 共享的定额 QSH（内容全等复用场景：B 的清单引用它）。
	if _, err := s.SaveQuota(Quota{Code: "QA1", OrigCode: "QA1", Title: "A独有", Unit: "项", Source: "项目导入：a.xlsx"}, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(Quota{Code: "QSH", OrigCode: "QSH", Title: "共享便道", Unit: "m", Source: "项目导入：a.xlsx"}, nil); err != nil {
		t.Fatal(err)
	}
	for _, it := range []BillItem{
		{ProjectID: idA, Code: "C1", Title: "A独有项", QuotaCode: "QA1"},
		{ProjectID: idA, Code: "C2", Title: "A共享项", QuotaCode: "QSH"},
		{ProjectID: idB, Code: "C1", Title: "B共享项", QuotaCode: "QSH"},
	} {
		if _, err := s.SaveBillItem(it); err != nil {
			t.Fatal(err)
		}
	}

	removed, err := s.DeleteBillProject(idA)
	if err != nil {
		t.Fatalf("删除失败: %v", err)
	}
	if removed != 1 {
		t.Errorf("应删 1 条独占定额（QA1），得到 %d", removed)
	}
	if _, err := s.GetQuota("QA1"); err == nil {
		t.Error("独占定额 QA1 应被删除")
	}
	if _, err := s.GetQuota("QSH"); err != nil {
		t.Errorf("共享定额 QSH 应保留（B 仍引用）: %v", err)
	}
	projects, _ := s.BillProjects()
	if len(projects) != 1 || projects[0].ID != idB {
		t.Errorf("应只剩项目 B: %+v", projects)
	}
	items, _ := s.BillItems(idB)
	if len(items) != 1 || items[0].QuotaCode != "QSH" {
		t.Errorf("项目 B 清单应完好: %+v", items)
	}
}

// TestComposeQuotasBatchSkipsMissing 批量核算（清单库参考价列专用）：一次资源
// 索引逐码复用；不存在的编码不写入结果（前端按缺失回退显示），整批不中断。
func TestComposeQuotasBatchSkipsMissing(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedDict(t, s, DictSpecialty, "土壤修复", "市政")

	idx, err := s.ResourceIndex()
	if err != nil {
		t.Fatalf("建资源索引失败: %v", err)
	}
	if _, err := s.SaveQuota(Quota{
		Code: "WP01", OrigCode: "WP01", Title: "施工便道", Specialty: "土壤修复", Unit: "m",
		Source: "测试", Items: []QuotaItem{
			{QuotaCode: "WP01", ResourceCode: "R1", Kind: KindMaterial, Title: "级配碎石", Unit: "m³", Quantity: 0.75},
		},
	}, idx); err != nil {
		t.Fatalf("建定额失败: %v", err)
	}

	out, err := s.ComposeQuotas([]string{"WP01", "不存在", " "})
	if err != nil {
		t.Fatalf("批量核算失败: %v", err)
	}
	if len(out) != 1 {
		t.Fatalf("应只返回存在的 1 条，得到 %d 条: %v", len(out), out)
	}
	c, ok := out["WP01"]
	if !ok {
		t.Fatal("WP01 应在结果中")
	}
	if c.Lines == nil || len(c.Lines) != 1 {
		t.Fatalf("WP01 应有 1 行明细且非 nil: %+v", c.Lines)
	}
}

// TestBillQuotaLinksCRUD 清单↔定额 1:N 组合（SchemaV30）：挂接/幂等更新/解挂/
// 定额存在性校验 + BillItems 聚合 QuotaCodes + 导入链双写。
func TestBillQuotaLinksCRUD(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedDict(t, s, DictSpecialty, "土壤修复", "市政")

	idx, err := s.ResourceIndex()
	if err != nil {
		t.Fatalf("建资源索引失败: %v", err)
	}
	for _, code := range []string{"WP01", "WP02"} {
		if _, err := s.SaveQuota(Quota{Code: code, OrigCode: code, Title: "定额" + code, Specialty: "土壤修复", Unit: "m", Source: "测试"}, idx); err != nil {
			t.Fatalf("建定额 %s 失败: %v", code, err)
		}
	}
	projID, _ := s.UpsertBillProject("项目L", "l.xlsx", "", "", "", "", nil, false, 0)
	saved, err := s.SaveBillItem(BillItem{ProjectID: projID, Code: "WP01", Title: "施工便道", Unit: "m", Quantity: 100, QuotaCode: "WP01"})
	if err != nil {
		t.Fatalf("建清单项失败: %v", err)
	}

	// 挂接两条定额（1:N）。
	if _, err := s.AttachBillQuotaLink(saved.ID, "WP01", 100); err != nil {
		t.Fatalf("挂接 WP01 失败: %v", err)
	}
	if _, err := s.AttachBillQuotaLink(saved.ID, "WP02", 0); err != nil {
		t.Fatalf("挂接 WP02 失败: %v", err)
	}
	links, err := s.BillQuotaLinks(saved.ID)
	if err != nil || len(links) != 2 {
		t.Fatalf("应挂接 2 条，得到 %d 条: %v", len(links), err)
	}

	// 同码再挂接 = 幂等更新（数量改写，不新增行）。
	if _, err := s.AttachBillQuotaLink(saved.ID, "WP01", 55); err != nil {
		t.Fatalf("幂等挂接失败: %v", err)
	}
	links, _ = s.BillQuotaLinks(saved.ID)
	if len(links) != 2 {
		t.Fatalf("同码挂接应更新而非新增，得到 %d 条", len(links))
	}
	if links[0].Quantity != 55 {
		t.Errorf("WP01 工程量应更新为 55，得到 %.2f", links[0].Quantity)
	}

	// 不存在的定额拒挂。
	if _, err := s.AttachBillQuotaLink(saved.ID, "NOPE", 0); err == nil {
		t.Fatal("挂接不存在的定额应报错")
	}

	// BillItems 聚合 QuotaCodes（link 表全量，构造即非 nil）。
	items, err := s.BillItems(projID)
	if err != nil || len(items) != 1 {
		t.Fatalf("清单读取失败: %v", err)
	}
	if len(items[0].QuotaCodes) != 2 {
		t.Fatalf("QuotaCodes 应聚合 2 条，得到 %v", items[0].QuotaCodes)
	}

	// 解挂 + 归属校验。
	if err := s.DetachBillQuotaLink(saved.ID, links[1].ID); err != nil {
		t.Fatalf("解挂失败: %v", err)
	}
	if err := s.DetachBillQuotaLink(saved.ID+999, links[0].ID); err == nil {
		t.Fatal("跨清单解挂应报错")
	}
	items, _ = s.BillItems(projID)
	if len(items[0].QuotaCodes) != 1 || items[0].QuotaCodes[0] != "WP01" {
		t.Fatalf("解挂后应只剩 WP01，得到 %v", items[0].QuotaCodes)
	}
}

// TestV31BackfillAutoConvertsQuotaCodes 存量清单主定额自动转引用（V31）：
// 旧库清单只有单值 quota_code 时，开库迁移后引用表自动出现该定额（用户零
// 操作，「原综合单价分析表自动转换成定额」）；BillQuotaLinks 读侧对迁移前
// 窗口期有合成兜底（ID=-1）。
func TestV31BackfillAutoConvertsQuotaCodes(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedDict(t, s, DictSpecialty, "土壤修复", "市政")

	idx, err := s.ResourceIndex()
	if err != nil {
		t.Fatalf("建资源索引失败: %v", err)
	}
	if _, err := s.SaveQuota(Quota{Code: "WP01", OrigCode: "WP01", Title: "施工便道", Specialty: "土壤修复", Unit: "m", Source: "测试"}, idx); err != nil {
		t.Fatalf("建定额失败: %v", err)
	}
	projID, _ := s.UpsertBillProject("项目B31", "b.xlsx", "", "", "", "", nil, false, 0)
	saved, err := s.SaveBillItem(BillItem{ProjectID: projID, Code: "WP01", Title: "施工便道", Unit: "m", Quantity: 200, QuotaCode: "WP01"})
	if err != nil {
		t.Fatalf("建清单项失败: %v", err)
	}

	// SaveBillItem 不写引用表（模拟 V30 前旧数据路径：单值列有码、引用表空）。
	if _, err := s.db.Exec(`DELETE FROM gf_bill_quota_links WHERE bill_item_id=?`, saved.ID); err != nil {
		t.Fatalf("清引用失败: %v", err)
	}

	// 读侧兜底：引用空但主码非空 → 合成引用（负 ID）。
	links, err := s.BillQuotaLinks(saved.ID)
	if err != nil {
		t.Fatalf("读引用失败: %v", err)
	}
	if len(links) != 1 || links[0].QuotaCode != "WP01" || links[0].ID != -1 {
		t.Fatalf("兜底应合成 WP01 引用（ID=-1），得到 %+v", links)
	}

	// V31 回填口径：INSERT ... SELECT 后引用落表（幂等 NOT IN）。
	if _, err := s.db.Exec(`INSERT INTO gf_bill_quota_links (bill_item_id, quota_code, quantity, sort)
SELECT id, quota_code, quantity, 1 FROM gf_bill_items
WHERE COALESCE(quota_code,'') != '' AND id NOT IN (SELECT bill_item_id FROM gf_bill_quota_links)`); err != nil {
		t.Fatalf("回填失败: %v", err)
	}
	links, _ = s.BillQuotaLinks(saved.ID)
	if len(links) != 1 || links[0].QuotaCode != "WP01" || links[0].ID <= 0 {
		t.Fatalf("回填后应为落表引用，得到 %+v", links)
	}
	if links[0].Quantity != 200 {
		t.Errorf("回填 quantity 应=清单工程量 200，得到 %.2f", links[0].Quantity)
	}
}

// TestDeleteBillItemCascadesQuotaLinks 清单项删除必须随行清理 1:N 定额挂接
// （gf_bill_quota_links）——不清理会留孤儿引用，BillItems 读侧兜底会把孤儿
// 复活成幽灵定额码。
func TestDeleteBillItemCascadesQuotaLinks(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedDict(t, s, DictSpecialty, "土壤修复", "市政")

	idx, err := s.ResourceIndex()
	if err != nil {
		t.Fatalf("建资源索引失败: %v", err)
	}
	for _, code := range []string{"WP01", "WP02"} {
		if _, err := s.SaveQuota(Quota{Code: code, OrigCode: code, Title: "定额" + code, Specialty: "土壤修复", Unit: "m", Source: "测试"}, idx); err != nil {
			t.Fatalf("建定额 %s 失败: %v", code, err)
		}
	}
	projID, _ := s.UpsertBillProject("项目C", "c.xlsx", "", "", "", "", nil, false, 0)
	saved, err := s.SaveBillItem(BillItem{ProjectID: projID, Code: "WP01", Title: "施工便道", Unit: "m", Quantity: 100, QuotaCode: "WP01"})
	if err != nil {
		t.Fatalf("建清单项失败: %v", err)
	}
	if _, err := s.AttachBillQuotaLink(saved.ID, "WP01", 0); err != nil {
		t.Fatalf("挂接 WP01 失败: %v", err)
	}
	if _, err := s.AttachBillQuotaLink(saved.ID, "WP02", 30); err != nil {
		t.Fatalf("挂接 WP02 失败: %v", err)
	}

	if err := s.DeleteBillItem(saved.ID); err != nil {
		t.Fatalf("删除清单项失败: %v", err)
	}
	var n int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM gf_bill_quota_links WHERE bill_item_id=?`, saved.ID).Scan(&n); err != nil {
		t.Fatalf("查孤儿引用失败: %v", err)
	}
	if n != 0 {
		t.Fatalf("删除清单项后引用表应无残留，残留 %d 条", n)
	}

	// DeleteBillProject 同口径：整项目删除不漏引用清理。
	p2, _ := s.UpsertBillProject("项目C2", "c2.xlsx", "", "", "", "", nil, false, 0)
	saved2, err := s.SaveBillItem(BillItem{ProjectID: p2, Code: "WP01", Title: "测量放线", Unit: "项", Quantity: 1, QuotaCode: "WP01"})
	if err != nil {
		t.Fatalf("建清单项 2 失败: %v", err)
	}
	if _, err := s.AttachBillQuotaLink(saved2.ID, "WP01", 0); err != nil {
		t.Fatalf("挂接失败: %v", err)
	}
	if _, err := s.DeleteBillProject(p2); err != nil {
		t.Fatalf("删项目失败: %v", err)
	}
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM gf_bill_quota_links WHERE bill_item_id=?`, saved2.ID).Scan(&n); err != nil {
		t.Fatalf("查孤儿引用失败: %v", err)
	}
	if n != 0 {
		t.Fatalf("删项目后引用表应无残留，残留 %d 条", n)
	}
}
