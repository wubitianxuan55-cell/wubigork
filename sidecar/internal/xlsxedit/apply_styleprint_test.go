package xlsxedit

// apply_styleprint_test.go — 2026-12-23 丰宁 2632 实测反馈批版式原语六 op 的
// 单测：copy_row_style（原型刷样式/行高/大纲）、set_print_area（内置定义名）、
// set_auto_filter、set_data_validation（追加式）、set_row_height、
// set_sheet_props（折叠方向）；外加 opHandlers 键集锁定（注释里承诺的
// TestOpHandlersKeySetLocked 此前一直缺位，本批补上）。

import (
	"fmt"
	"sort"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestApplyCopyRowStyleCopiesPrototype(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	// 原型行 1：A1 填充样式 + 行高 30 + 大纲级别 1
	styleID, err := f.NewStyle(&excelize.Style{Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"4472C4"}}})
	if err != nil {
		t.Fatalf("建样式失败: %v", err)
	}
	if err := f.SetCellStyle(sheet, "A1", "C1", styleID); err != nil {
		t.Fatalf("刷原型行失败: %v", err)
	}
	if err := f.SetRowHeight(sheet, 1, 30); err != nil {
		t.Fatalf("设原型行高失败: %v", err)
	}
	if err := f.SetRowOutlineLevel(sheet, 1, 1); err != nil {
		t.Fatalf("设原型大纲失败: %v", err)
	}
	for r := 2; r <= 5; r++ {
		if err := f.SetCellValue(sheet, fmt.Sprintf("A%d", r), r); err != nil {
			t.Fatalf("填值失败: %v", err)
		}
	}
	// 只刷样式
	out, err := applyCopyRowStyle(f, Op{Type: "copy_row_style", Sheet: sheet, SrcRow: 1, Range: "A2:C5"})
	if err != nil {
		t.Fatalf("copy_row_style 失败: %v", err)
	}
	if !strings.Contains(out, "4 行") {
		t.Fatalf("回执应含行数，得到 %q", out)
	}
	for r := 2; r <= 5; r++ {
		axis := fmt.Sprintf("A%d", r)
		id, err := f.GetCellStyle(sheet, axis)
		if err != nil || id != styleID {
			t.Fatalf("%s 样式应=原型 %d，得到 %d（err=%v）", axis, styleID, id, err)
		}
	}
	// 默认不刷行高与大纲
	if h, err := f.GetRowHeight(sheet, 3); err != nil && h == 30 {
		t.Fatalf("未开 copyHeight 不应复制行高")
	}
	// copyHeight + copyOutline
	if _, err := applyCopyRowStyle(f, Op{Type: "copy_row_style", Sheet: sheet, SrcRow: 1, Range: "A2:C5", CopyHeight: true, CopyOutline: true}); err != nil {
		t.Fatalf("copy_row_style 带行高/大纲失败: %v", err)
	}
	if h, err := f.GetRowHeight(sheet, 3); err != nil || h != 30 {
		t.Fatalf("copyHeight 后第 3 行行高应 30，得到 %v（err=%v）", h, err)
	}
	if lv, err := f.GetRowOutlineLevel(sheet, 3); err != nil || lv != 1 {
		t.Fatalf("copyOutline 后第 3 行大纲应 1，得到 %v（err=%v）", lv, err)
	}
	// 参数缺校验
	if _, err := applyCopyRowStyle(f, Op{Sheet: sheet, Range: "A2:C5"}); err == nil {
		t.Fatalf("缺 srcRow 应报错")
	}
	if _, err := applyCopyRowStyle(f, Op{Sheet: sheet, SrcRow: 1}); err == nil {
		t.Fatalf("缺 range 应报错")
	}
}

func TestApplySetPrintAreaAndAutoFilter(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	_ = f.SetCellValue(sheet, "N310", 1) // 实际内容范围到 N310
	// range="auto" 按实际内容范围
	if _, err := applySetPrintArea(f, Op{Type: "set_print_area", Sheet: sheet, Range: "auto"}); err != nil {
		t.Fatalf("set_print_area auto 失败: %v", err)
	}
	found := false
	for _, dn := range f.GetDefinedName() {
		if dn.Name == "_xlnm.Print_Area" && dn.Scope == sheet && strings.Contains(dn.RefersTo, "$N$310") {
			found = true
		}
	}
	if !found {
		t.Fatalf("auto 打印区应覆盖到 $N$310，定义名表=%v", f.GetDefinedName())
	}
	// 显式区间重设（旧定义名应被替换而非报重复）
	if _, err := applySetPrintArea(f, Op{Type: "set_print_area", Sheet: sheet, Range: "A1:N30"}); err != nil {
		t.Fatalf("set_print_area 重设失败: %v", err)
	}
	count := 0
	for _, dn := range f.GetDefinedName() {
		if dn.Name == "_xlnm.Print_Area" && dn.Scope == sheet {
			count++
			if !strings.Contains(dn.RefersTo, "$N$30") || strings.Contains(dn.RefersTo, "$N$310") {
				t.Fatalf("重设后的打印区应是 A1:N30，得到 %q", dn.RefersTo)
			}
		}
	}
	if count != 1 {
		t.Fatalf("打印区定义名应恰 1 条，得到 %d", count)
	}
	// 筛选
	if _, err := applySetAutoFilter(f, Op{Type: "set_auto_filter", Sheet: sheet, Range: "A3:N310"}); err != nil {
		t.Fatalf("set_auto_filter 失败: %v", err)
	}
	filtered := false
	for _, dn := range f.GetDefinedName() {
		if dn.Name == "_xlnm._FilterDatabase" && dn.Scope == sheet {
			filtered = true
		}
	}
	if !filtered {
		t.Fatalf("筛选后应有 _xlnm._FilterDatabase 定义名")
	}
}

func TestApplySetDataValidationAppends(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	if _, err := applySetDataValidation(f, Op{Type: "set_data_validation", Sheet: sheet, Range: "E1:E30", List: []string{"是", "否"}}); err != nil {
		t.Fatalf("下拉校验失败: %v", err)
	}
	lo, hi := 1.0, 100.0
	if _, err := applySetDataValidation(f, Op{Type: "set_data_validation", Sheet: sheet, Range: "G31:G310", NumType: "decimal", NumMin: &lo, NumMax: &hi}); err != nil {
		t.Fatalf("数值校验失败: %v", err)
	}
	if _, err := applySetDataValidation(f, Op{Type: "set_data_validation", Sheet: sheet, Range: "G1:G10"}); err == nil {
		t.Fatalf("无规则应报错")
	}
	dvs, err := f.GetDataValidations(sheet)
	if err != nil || len(dvs) != 2 {
		t.Fatalf("应追加两条校验，得到 %d（err=%v）", len(dvs), err)
	}
	sqrefs := []string{dvs[0].Sqref, dvs[1].Sqref}
	sort.Strings(sqrefs)
	if sqrefs[0] != "E1:E30" || sqrefs[1] != "G31:G310" {
		t.Fatalf("校验作用范围不对: %v", sqrefs)
	}
}

func TestApplySetRowHeightAndSheetProps(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	if _, err := applySetRowHeight(f, Op{Type: "set_row_height", Sheet: sheet, Row: 10, Count: 3, Height: 30}); err != nil {
		t.Fatalf("set_row_height 失败: %v", err)
	}
	for r := 10; r <= 12; r++ {
		if h, err := f.GetRowHeight(sheet, r); err != nil || h != 30 {
			t.Fatalf("第 %d 行行高应 30，得到 %v（err=%v）", r, h, err)
		}
	}
	if _, err := applySetRowHeight(f, Op{Sheet: sheet, Row: 1}); err == nil {
		t.Fatalf("缺 height 应报错")
	}
	no := false
	if _, err := applySetSheetProps(f, Op{Type: "set_sheet_props", Sheet: sheet, SummaryBelow: &no}); err != nil {
		t.Fatalf("set_sheet_props 失败: %v", err)
	}
	if props, err := f.GetSheetProps(sheet); err != nil || props.OutlineSummaryBelow == nil || *props.OutlineSummaryBelow {
		t.Fatalf("summaryBelow=false 应落盘，得到 %+v（err=%v）", props.OutlineSummaryBelow, err)
	}
	if _, err := applySetSheetProps(f, Op{Sheet: sheet}); err == nil {
		t.Fatalf("缺 summaryBelow 应报错")
	}
}

// TestOpHandlersKeySetLocked 锁 opHandlers 键集：新增 op 须同时补实现与本表
//（注释承诺的冻结测试，2026-12-23 批补上）。
func TestOpHandlersKeySetLocked(t *testing.T) {
	want := []string{
		"set_formula", "set_value", "fill_range", "transform", "replace",
		"split_column", "clean", "set_style", "set_row_outline",
		"merge_cells", "unmerge_cells", "set_col_width", "fill_blanks",
		"remove_duplicates", "delete_rows", "insert_rows", "insert_columns",
		"delete_columns", "sort", "add_column", "copy_range", "clear_where",
		"clone_rows",
		// V5 修订（2026-12-23 丰宁 2632 反馈批）：版式原语
		"copy_row_style", "set_print_area", "set_auto_filter",
		"set_data_validation", "set_row_height", "set_sheet_props",
	}
	got := make([]string, 0, len(opHandlers))
	for k := range opHandlers {
		got = append(got, k)
	}
	sort.Strings(got)
	sort.Strings(want)
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("opHandlers 键集变了——新增 op 请同步更新本测试的 want 列表:\n got=%v\nwant=%v", got, want)
	}
}
