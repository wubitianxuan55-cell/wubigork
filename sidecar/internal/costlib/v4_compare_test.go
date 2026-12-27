package costlib

// v4_compare_test.go — 移植 V4 office_cost_compare_test.go：compare_bills 端到端。
// 金样夹具当测算簿，基准表由它的清单行生成、故意改坏三处（基准少一行、换一个单位、
// 改一个工程量），回执把差异点名到行。测试函数名与 V4 逐字一致。

import (
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/workcost"
)

// writeCompareBaseline 用测算簿的清单行生成一张基准表；mutate 回 true 表示这一行
// 不进基准（制造「多出」）。返回文件路径。
func writeCompareBaseline(t *testing.T, items []workcost.ProjectItem, mutate func(i int, it workcost.ProjectItem) (skip bool, unit string, qty float64)) string {
	t.Helper()
	f := excelize.NewFile()
	const sheet = "投标清单"
	if err := f.SetSheetName("Sheet1", sheet); err != nil {
		t.Fatal(err)
	}
	set := func(r, c int, v string) {
		cell, err := excelize.CoordinatesToCellName(c, r)
		if err != nil {
			t.Fatal(err)
		}
		if err := f.SetCellValue(sheet, cell, v); err != nil {
			t.Fatal(err)
		}
	}
	set(1, 1, "六、已标价工程量清单")
	for j, h := range []string{"序号", "清单编码", "项目名称", "计量单位", "工程量", "综合单价"} {
		set(2, j+1, h)
	}
	r := 3
	for i, it := range items {
		skip, unit, qty := false, it.Unit, it.Quantity
		if mutate != nil {
			skip, unit, qty = mutate(i, it)
		}
		if skip {
			continue
		}
		for j, v := range []string{strconv.Itoa(i + 1), it.Code, it.Title, unit, strconv.FormatFloat(qty, 'f', -1, 64), "100"} {
			set(r, j+1, v)
		}
		r++
	}
	path := filepath.Join(t.TempDir(), "baseline.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()
	return path
}

// TestCostLibraryCompareBills 端到端：金样夹具当测算簿，基准表由它的清单行生成、
// 故意改坏三处（基准少一行、换一个单位、改一个工程量），回执把差异点名到行。
func TestCostLibraryCompareBills(t *testing.T) {
	// 工作区相对路径在测试里按沙箱根解析，夹具给绝对路径。
	book := v4YanjiangFixture(t)
	b, err := workcost.ParseProjectWorkbook(book)
	if err != nil {
		t.Fatalf("解析夹具: %v", err)
	}
	if len(b.Items) < 5 {
		t.Fatalf("夹具清单行太少：%d", len(b.Items))
	}
	missing := writeCompareBaseline(t, b.Items, func(i int, it workcost.ProjectItem) (bool, string, float64) {
		switch i {
		case 1:
			return true, it.Unit, it.Quantity // 基准少这一行 → 测算「多出」
		case 2:
			return false, "kg", it.Quantity // 换单位
		case 3:
			return false, it.Unit, it.Quantity*2 + 1 // 改工程量
		}
		return false, it.Unit, it.Quantity
	})
	out, err := (LibraryTool{}).compareBills(costLibraryArgs{Action: "compare_bills", Path: book, Baseline: missing})
	if err != nil {
		t.Fatalf("compareBills: %v", err)
	}
	for _, want := range []string{
		"发现 3 处差异",
		"缺项 0、多出 1、单位 1、工程量 1、顺序 0",
		"- 多出｜测算簿", "- 单位｜", "- 工程量｜",
		"取自工作表「投标清单」",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("回执应含 %q：\n%s", want, out)
		}
	}

	// 基准多一行 → 缺项；两边一模一样 → 一致。
	same := writeCompareBaseline(t, b.Items, nil)
	out, err = (LibraryTool{}).compareBills(costLibraryArgs{Action: "compare_bills", Path: book, Baseline: same})
	if err != nil || !strings.Contains(out, "全部一致 ✅") {
		t.Fatalf("基准与测算簿一致时应报一致：%v\n%s", err, out)
	}

	// 参数缺失 / 文件不存在：如实报错。
	if _, err := (LibraryTool{}).compareBills(costLibraryArgs{Action: "compare_bills", Path: book}); err == nil || !strings.Contains(err.Error(), "两个路径") {
		t.Errorf("缺 baseline 应报错：%v", err)
	}
	if _, err := (LibraryTool{}).compareBills(costLibraryArgs{Action: "compare_bills", Path: book, Baseline: filepath.Join(t.TempDir(), "nope.csv")}); err == nil {
		t.Error("基准表不存在应报错")
	}
}
