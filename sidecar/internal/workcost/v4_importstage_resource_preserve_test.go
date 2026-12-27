package workcost

import "testing"

// TestImportResourceUpdatePreservesPriceAndMeta —— 读表导入重提同身份工料机：
// 这次没给的价格 / 期数 / 分类 / 备注 / 供应商 / 有效期 / 损耗率 / 标签 / 状态
// 保持原值（2026-12-06 审计 GA5-01）。此前 Commit ② 对既有行是无条件 UPDATE：
// 模型只补分类或备注、或源表价格格为空时重提一次，现行价与期数即被写成 0，
// 引用它的定额综合单价随之归零。五表快通道（ApplyProjectBundle）一直有这层
// 兜底，读表通道没有——定额侧的同款纪律见 TestImportQuotaUpdatePreservesHeader。
func TestImportResourceUpdatePreservesPriceAndMeta(t *testing.T) {
	s := importStore(t)
	seedDict(t, s, DictCategory, "人工/普工")
	saved, err := s.SaveResource(Resource{Code: "L01", Kind: KindLabor, Title: "普工", Unit: "工日",
		BasePrice: 100, CurrentPrice: 120, PriceDate: "2026-05", CategoryPath: "人工/普工",
		Supplier: "某劳务公司", ValidUntil: "2026-12", LossRate: 0.03, Note: "原注",
		Tags: []string{"甲供"}, Region: "四川省"})
	if err != nil {
		t.Fatalf("建工料机失败: %v", err)
	}

	// 重提：不带价、不带分类、不带备注。
	imp, err := s.OpenImport("", ImportProject{Name: "重提会话", Region: "四川省", PricePeriod: "2026-11"}, ImportControls{})
	if err != nil {
		t.Fatalf("开导入会话失败: %v", err)
	}
	if _, err := imp.AddResources(s, []ImportResource{{Code: "L01", Kind: KindLabor, Title: "普工", Unit: "工日"}}); err != nil {
		t.Fatalf("工料机入暂存失败: %v", err)
	}
	res, err := imp.Commit(s)
	if err != nil {
		t.Fatalf("提交失败: %v", err)
	}
	if len(res.Errors) > 0 {
		t.Fatalf("不应有写入错误: %v", res.Errors)
	}
	got, err := s.GetResource(saved.ID)
	if err != nil {
		t.Fatalf("回读失败: %v", err)
	}
	if got.BasePrice != 100 || got.CurrentPrice != 120 || got.PriceDate != "2026-05" ||
		got.CategoryPath != "人工/普工" || got.Note != "原注" || got.Supplier != "某劳务公司" ||
		got.ValidUntil != "2026-12" || got.LossRate != 0.03 || len(got.Tags) != 1 || got.Tags[0] != "甲供" {
		t.Fatalf("没给的字段被清空：%+v", got)
	}

	// 显式给价：生效，期数换成项目计价期；没给的分类 / 供应商保持原值。
	price := 150.0
	imp2, err := s.OpenImport("", ImportProject{Name: "重提会话二", Region: "四川省", PricePeriod: "2026-11"}, ImportControls{})
	if err != nil {
		t.Fatalf("开第二次会话失败: %v", err)
	}
	if _, err := imp2.AddResources(s, []ImportResource{{Code: "L01", Kind: KindLabor, Title: "普工", Unit: "工日",
		Price: &price, Note: "新注"}}); err != nil {
		t.Fatalf("第二次入暂存失败: %v", err)
	}
	if _, err := imp2.Commit(s); err != nil {
		t.Fatalf("第二次提交失败: %v", err)
	}
	got2, err := s.GetResource(saved.ID)
	if err != nil {
		t.Fatalf("二次回读失败: %v", err)
	}
	if got2.BasePrice != 150 || got2.CurrentPrice != 150 || got2.PriceDate != "2026-11" || got2.Note != "新注" {
		t.Fatalf("显式给的字段未生效：%+v", got2)
	}
	if got2.CategoryPath != "人工/普工" || got2.Supplier != "某劳务公司" || got2.ValidUntil != "2026-12" {
		t.Fatalf("二次更新把没给的字段丢了：%+v", got2)
	}
}
