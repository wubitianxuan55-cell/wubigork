package workcost

// classifyrules_test.go — classify 按规则选条目的库查询（2026-12-01）：前缀 / 清单 / 只补空值。

import (
	"strings"
	"testing"
)

func TestClassifySelectQueries(t *testing.T) {
	s := intakeTestStore(t)
	if err := s.DictAdd(DictItem{Kind: DictCategory, Name: "机械/土方"}); err != nil {
		t.Fatal(err)
	}
	for _, q := range []Quota{
		{Code: "LJ01", Title: "围挡", Unit: "m2"}, {Code: "LJ02", Title: "板房", Unit: "m2"},
		{Code: "L_01", Title: "下划线", Unit: "m2"}, {Code: "CS01", Title: "成孔", Unit: "m", Chapter: "垂直防渗"},
	} {
		if _, err := s.SaveQuota(q, nil); err != nil {
			t.Fatal(err)
		}
	}
	for _, r := range []Resource{
		{Code: "L01-SX", Kind: "材料", Title: "彩钢板", Unit: "m2", CurrentPrice: 50},
		{Code: "M01-SX", Kind: "机械", Title: "挖掘机台班", Unit: "台班", CurrentPrice: 1200, CategoryPath: "机械/土方"},
	} {
		if _, err := s.SaveResource(r); err != nil {
			t.Fatal(err)
		}
	}
	cases := []struct {
		name string
		sel  ClassifySelect
		want []string
	}{
		{"前缀", ClassifySelect{CodePrefix: "LJ"}, []string{"LJ01", "LJ02"}},
		{"前缀里的下划线按字面匹配", ClassifySelect{CodePrefix: "L_"}, []string{"L_01"}},
		{"前缀 + 只补空值", ClassifySelect{CodePrefix: "LJ", EmptyField: "chapter"}, []string{"LJ01", "LJ02"}},
		{"前缀 + 只补空值（已归的不选）", ClassifySelect{CodePrefix: "CS", EmptyField: "chapter"}, nil},
		{"编码清单（去重去空）", ClassifySelect{Codes: []string{"LJ02", " CS01 ", "LJ02", ""}}, []string{"CS01", "LJ02"}},
		{"前缀与清单取并集", ClassifySelect{CodePrefix: "L_", Codes: []string{"CS01"}}, []string{"CS01", "L_01"}},
	}
	for _, tc := range cases {
		got, err := s.ClassifyQuotaCodes(tc.sel)
		if err != nil {
			t.Fatalf("%s: %v", tc.name, err)
		}
		if strings.Join(got, ",") != strings.Join(tc.want, ",") {
			t.Errorf("%s: 得到 %v，期望 %v", tc.name, got, tc.want)
		}
	}
	if got, _ := s.ClassifyResourceCodes(ClassifySelect{CodePrefix: "L0"}); strings.Join(got, ",") != "L01-SX" {
		t.Errorf("工料机前缀选择得到 %v", got)
	}
	if got, _ := s.ClassifyResourceCodes(ClassifySelect{EmptyField: "category_path"}); strings.Join(got, ",") != "L01-SX" {
		t.Errorf("工料机只选分类为空的得到 %v", got)
	}
	// 清单行按 id 选；同一编码两个项目各一行，一并选出。
	pid, err := s.UpsertBillProject("规则项目", "r.xlsx", "", "", "", "", &RateSet{}, false, 0)
	if err != nil {
		t.Fatal(err)
	}
	pid2, _ := s.UpsertBillProject("规则项目二", "r2.xlsx", "", "", "", "", &RateSet{}, false, 0)
	for _, p := range []int64{pid, pid2} {
		if _, err := s.SaveBillItem(BillItem{ProjectID: p, Code: "B01", Title: "洗车台", Unit: "套", Quantity: 1}); err != nil {
			t.Fatal(err)
		}
	}
	if ids, _ := s.ClassifyBillIDs(ClassifySelect{CodePrefix: "B0", EmptyField: "division"}); len(ids) != 2 {
		t.Errorf("清单行应选出 2 行，得到 %v", ids)
	}
	// 规则本身不合法：没说选哪些、空值列不在白名单。
	if _, err := s.ClassifyQuotaCodes(ClassifySelect{}); err == nil || !strings.Contains(err.Error(), "没说选哪些条目") {
		t.Errorf("没有选择条件应拒，得到 err=%v", err)
	}
	if _, err := s.ClassifyQuotaCodes(ClassifySelect{CodePrefix: "LJ", EmptyField: "title"}); err == nil || !strings.Contains(err.Error(), "only_empty") {
		t.Errorf("空值列不在白名单应拒，得到 err=%v", err)
	}
}
