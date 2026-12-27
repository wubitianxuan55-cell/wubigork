package workcost

import "testing"

// 计量库（2026-11-30 用户定调「计量库放入造价数据库，可查看，也方便检索」）：同步、检索、新增。
func TestMeasureLibrarySyncListAdd(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	t.Cleanup(cleanup)
	seeds := []MeasureItem{
		{Code: "010502030", Name: "地坪", Unit: "m²", Features: "面层厚度", Appendix: "E.2", Source: "GB/T 50854-2024"},
		{Code: "011601006", Name: "临时设施", Unit: "项", Appendix: "R.1", Source: "GB/T 50854-2024"},
		{Code: "M001", Name: "施工围挡", Unit: "m²", Source: "库内补充项目（草案）", Parent: "011601006"},
	}
	if err := s.SyncMeasureItems("r1", seeds); err != nil {
		t.Fatal(err)
	}
	all, _ := s.MeasureItems("", "", 0)
	if len(all) != 3 || all[0].Code != "010502030" || all[2].Code != "M001" || !all[0].Builtin {
		t.Fatalf("同步后应 3 条、国标在前补充在后、都是内置: %+v", all)
	}
	// 检索：关键字对编码 / 名称 / 项目特征；parent 连同它自己一起列。
	if got, _ := s.MeasureItems("围挡", "", 0); len(got) != 1 || got[0].Code != "M001" {
		t.Errorf("按名称检索应只中 M001: %+v", got)
	}
	if got, _ := s.MeasureItems("厚度", "", 0); len(got) != 1 || got[0].Code != "010502030" {
		t.Errorf("按项目特征检索应只中地坪: %+v", got)
	}
	if got, _ := s.MeasureItems("", "011601006", 0); len(got) != 2 {
		t.Errorf("按措施项目列应 2 条（它自己 + 围挡）: %+v", got)
	}
	// 库里新增：接在最大号后面发 M 号；同一版本再同步不受影响。
	added, err := s.SaveMeasureItem(MeasureItem{Name: "临时室外照明", Unit: "m"})
	if err != nil || added.Code != "M002" || added.Builtin || added.Source != MeasureSourceSupplement {
		t.Fatalf("新增应发 M002、非内置、来源为库内补充项目: %+v %v", added, err)
	}
	if err := s.SyncMeasureItems("r1", seeds); err != nil {
		t.Fatal(err)
	}
	if got, err := s.MeasureItemByCode("M002"); err != nil || got.Builtin {
		t.Fatalf("同版本同步后新增的应原样保留: %+v %v", got, err)
	}
	// 表变了：同码覆盖；库里新增的不动。
	seeds[0].Unit = "m3"
	if err := s.SyncMeasureItems("r2", seeds); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.MeasureItemByCode("010502030"); got.Unit != "m3" || !got.Builtin {
		t.Errorf("新版本应覆盖内置行: %+v", got)
	}
	if _, err := s.MeasureItemByCode("M002"); err != nil {
		t.Errorf("库里新增的不该被同步动掉: %v", err)
	}
	// 内置的不能改、不能删；新增的能删；名称和单位必填。
	if _, err := s.SaveMeasureItem(MeasureItem{Code: "010502030", Name: "改名", Unit: "t"}); err == nil {
		t.Error("内置项目不应能改")
	}
	if err := s.DeleteMeasureItem("M001"); err == nil {
		t.Error("内置项目不应能删")
	}
	if _, err := s.SaveMeasureItem(MeasureItem{Name: "只有名称"}); err == nil {
		t.Error("没有计量单位不应能存")
	}
	if err := s.DeleteMeasureItem("M002"); err != nil {
		t.Errorf("新增的应能删: %v", err)
	}
	if _, err := s.MeasureItemByCode("M002"); err == nil {
		t.Error("删除后不应再查到")
	}
}
