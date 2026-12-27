package workcost

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
	"golang.org/x/text/encoding/simplifiedchinese"
)

func writeBillBaselineXLSX(t *testing.T, path string, rows [][]string) string {
	t.Helper()
	f := excelize.NewFile()
	const sheet = "已标价工程量清单"
	if err := f.SetSheetName("Sheet1", sheet); err != nil {
		t.Fatal(err)
	}
	for i, r := range rows {
		for j, v := range r {
			cell, err := excelize.CoordinatesToCellName(j+1, i+1)
			if err != nil {
				t.Fatal(err)
			}
			if err := f.SetCellValue(sheet, cell, v); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()
	return sheet
}

// TestParseBillBaseline 标书整理出来的基准表：标题带、分段标题行、小计行都不是清单；
// 列按列名关键词定位；csv 的 GBK 与千分位数字也读得出。
func TestParseBillBaseline(t *testing.T) {
	dir := t.TempDir()
	sheet := writeBillBaselineXLSX(t, filepath.Join(dir, "baseline.xlsx"), [][]string{
		{"六、已标价工程量清单"},
		{"工程名称：太化南厂区025B地块土壤修复工程一标段"},
		{"序号", "清单编码", "项目名称", "项目特征", "计量单位", "工程量", "综合单价", "合价"},
		{"", "", "一 临建工程"},
		{"1", "010607004001", "施工围挡", "2m 彩钢", "m2", "1400", "55.82", "78148"},
		{"", "", "小计"},
		{"2", "010901002001", "项目部活动板房", "", "m2", "300", "692.6", "207780"},
		{"3", "010101001001", "场地平整", "", "100m2", "12.5", "300", "3750"},
	})
	rows, source, err := ParseBillBaseline(filepath.Join(dir, "baseline.xlsx"))
	if err != nil {
		t.Fatalf("解析基准表: %v", err)
	}
	if source != sheet || len(rows) != 3 {
		t.Fatalf("应从清单表读出 3 行：source=%q rows=%+v", source, rows)
	}
	first := rows[0]
	if first.Code != "010607004001" || first.Unit != "m2" || first.Quantity != 1400 ||
		first.UnitPrice != 55.82 || first.Amount != 78148 || first.Feature != "2m 彩钢" || first.Row != 5 {
		t.Errorf("首行读错：%+v", first)
	}
	if rows[2].Unit != "100m2" || rows[2].Quantity != 12.5 {
		t.Errorf("末行读错：%+v", rows[2])
	}

	// csv：GBK 编码 + 千分位。
	raw := "序号,清单编码,项目名称,计量单位,工程量,综合单价\n1,010607004001,施工围挡,m2,\"1,400\",55.82\n"
	gbk, err := simplifiedchinese.GB18030.NewEncoder().Bytes([]byte(raw))
	if err != nil {
		t.Fatal(err)
	}
	csvPath := filepath.Join(dir, "baseline.csv")
	if err := os.WriteFile(csvPath, gbk, 0o644); err != nil {
		t.Fatal(err)
	}
	rows, source, err = ParseBillBaseline(csvPath)
	if err != nil || source != "csv" || len(rows) != 1 {
		t.Fatalf("csv 基准表：%v source=%q rows=%+v", err, source, rows)
	}
	if rows[0].Quantity != 1400 || rows[0].Title != "施工围挡" || rows[0].UnitPrice != 55.82 {
		t.Errorf("csv 首行读错：%+v", rows[0])
	}

	// 认得到表头却没有数据行 / 完全认不出表头，都要如实报错。
	onlyHeader := filepath.Join(dir, "only-header.xlsx")
	writeBillBaselineXLSX(t, onlyHeader, [][]string{{"序号", "清单编码", "项目名称", "工程量"}})
	if _, _, err := ParseBillBaseline(onlyHeader); err == nil {
		t.Error("只有表头没有清单行应报错")
	}
	empty := filepath.Join(dir, "empty.xlsx")
	writeBillBaselineXLSX(t, empty, [][]string{{"封面"}, {"说明"}})
	if _, _, err := ParseBillBaseline(empty); err == nil {
		t.Error("认不出清单表头应报错")
	}
}

func diffKinds(ds []BillDiff) map[string]int {
	out := map[string]int{}
	for _, d := range ds {
		out[d.Kind]++
	}
	return out
}

// TestCompareBills 逐行对账的五个面：编码归一后对上、单位同义写法不算差异、
// 工程量差、顺序倒置、缺项 / 多出；基准带价时顺带算合价差。
func TestCompareBills(t *testing.T) {
	items := []ProjectItem{
		{Code: "010607004001", Title: "施工围挡", Unit: "m²", Quantity: 1400, ListPrice: 55.82, BillRow: 4},
		{Code: "010901002001", Title: "项目部活动板房", Unit: "m2", Quantity: 300, ListPrice: 700, BillRow: 5},
		{Code: " 0101 0100 1001 ", Title: "场地平整", Unit: "m2", Quantity: 1250, ListPrice: 30, BillRow: 6},
		{Code: "B-EXTRA", Title: "自拟项", Unit: "项", Quantity: 1, BillRow: 7},
	}
	base := []BillBaselineRow{
		{Row: 5, Code: "010607004001", Title: "施工围挡", Unit: "m2", Quantity: 1400, UnitPrice: 55.82, Amount: 78148},
		{Row: 6, Code: "010101001001", Title: "场地平整", Unit: "m2", Quantity: 1000, UnitPrice: 300},
		{Row: 7, Code: "010901002001", Title: "项目部活动板房", Unit: "m2", Quantity: 300, UnitPrice: 692.6},
		{Row: 8, Code: "040101001001", Title: "缺项示例", Unit: "m3", Quantity: 100},
	}
	res := CompareBills(items, base)
	kinds := diffKinds(res.Diffs)
	if kinds["unit"] != 0 || kinds["quantity"] != 1 || kinds["order"] != 1 || kinds["missing"] != 1 || kinds["extra"] != 1 {
		t.Fatalf("差异面不对：%v（%+v）", kinds, res.Diffs)
	}
	if res.BaselineCount != 4 || res.EstimateCount != 4 || !res.HasPrice || res.PriceCompared != 3 {
		t.Fatalf("计数不对：%+v", res)
	}
	// 围挡 0；场地平整 30×1000 − 300×1000 = −270000；板房 (700−692.6)×300 = +2220。
	if d := res.PriceDeltaTotal; d < -267780.001 || d > -267779.999 {
		t.Errorf("合价差合计 = %v, want −267780", d)
	}
	if len(res.TopPriceDiffs) != 3 || res.TopPriceDiffs[0].Title != "场地平整" || res.TopPriceDiffs[0].PriceDelta != -270000 {
		t.Errorf("差值排序不对：%+v", res.TopPriceDiffs)
	}
	for _, d := range res.Diffs {
		switch d.Kind {
		case "quantity":
			if d.Code != "010101001001" || d.Base != "1000" || !strings.Contains(d.Estimate, "+25.0%") || d.EstimateRow != 6 {
				t.Errorf("工程量差异应指向测算簿清单表行：%+v", d)
			}
		case "order":
			if d.Code != "010901002001" || d.Base != "基准第 7 行" {
				t.Errorf("顺序差异：%+v", d)
			}
		case "missing":
			if d.Code != "040101001001" || d.Base != "m3 100" {
				t.Errorf("缺项：%+v", d)
			}
		case "extra":
			if d.Code != "B-EXTRA" || d.Estimate != "项 1" {
				t.Errorf("多出：%+v", d)
			}
		}
	}

	// 基准行没有编码：按 名称 + 单位 对上（名称里的空格、括号与单位写法不敏感）。
	res = CompareBills([]ProjectItem{{Title: "临时道路", Unit: "m2", Quantity: 10}},
		[]BillBaselineRow{{Row: 3, Title: "临时 道路（含垫层）", Unit: "㎡", Quantity: 10.004}})
	if len(res.Diffs) != 0 || res.HasPrice {
		t.Errorf("无码行应按名称单位对上、不带价：%+v", res)
	}

	// 单位不同才是单位差异；基准不带价时不算价。
	res = CompareBills([]ProjectItem{{Code: "A1", Title: "基坑开挖", Unit: "m2", Quantity: 100}},
		[]BillBaselineRow{{Row: 2, Code: "a1", Title: "基坑开挖", Unit: "m3", Quantity: 100.6}})
	if k := diffKinds(res.Diffs); k["unit"] != 1 || k["quantity"] != 1 || res.HasPrice {
		t.Errorf("单位与工程量各一处：%v %+v", k, res)
	}
}
