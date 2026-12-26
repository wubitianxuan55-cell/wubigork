package xlsxedit

// apply_copyoutline_test.go — copy_row_style 带 copyOutline、原型行无大纲级别
// 的回归（2026-12-26 审计 p10 #13）：GetRowOutlineLevel 对未设级别的原型行回
// (0,nil)，SetRowOutlineLevel(r,0) 撞 ErrOutlineLevel（级别须 1..7）——整个 op
// 失败被拒，文件无损但模型无从自救（Excel 导出的树样表合计行常无级别）。
// 修后：级别 0 跳过大纲刷并在回执注明，样式照刷、op 成功。

import (
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestApplyCopyRowStyleWithoutOutlineLevel(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	st, err := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true}})
	if err != nil {
		t.Fatalf("建样式失败: %v", err)
	}
	_ = f.SetCellValue(sheet, "A1", "原型")
	_ = f.SetCellStyle(sheet, "A1", "B1", st)

	// 原型行（第 1 行）未设大纲级别：op 应成功、样式照刷、回执注明未刷大纲
	out, err := applyCopyRowStyle(f, Op{Type: "copy_row_style", Sheet: sheet, SrcRow: 1, Range: "A2:B3", CopyOutline: true})
	if err != nil {
		t.Fatalf("原型行无大纲级别时 copy_row_style 不应失败（此前 SetRowOutlineLevel(r,0) 撞 ErrOutlineLevel）: %v", err)
	}
	if !strings.Contains(out, "原型行无大纲级别") {
		t.Fatalf("回执应注明「原型行无大纲级别，未刷」: %s", out)
	}
	want, _ := f.GetCellStyle(sheet, "A1")
	got, _ := f.GetCellStyle(sheet, "A2")
	if got != want {
		t.Fatalf("目标行 A2 样式应已刷成原型（%d），得到 %d", want, got)
	}
	got, _ = f.GetCellStyle(sheet, "B3")
	if got != want {
		t.Fatalf("目标行 B3 样式应已刷成原型（%d），得到 %d", want, got)
	}
}

func TestApplyCopyRowStyleWithOutlineLevelStillCopies(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	st, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true}})
	_ = f.SetCellValue(sheet, "A1", "原型")
	_ = f.SetCellStyle(sheet, "A1", "B1", st)
	if err := f.SetRowOutlineLevel(sheet, 1, 2); err != nil {
		t.Fatalf("设原型行大纲失败: %v", err)
	}
	out, err := applyCopyRowStyle(f, Op{Type: "copy_row_style", Sheet: sheet, SrcRow: 1, Range: "A2:B3", CopyOutline: true})
	if err != nil {
		t.Fatalf("带级别的原型行照常刷: %v", err)
	}
	if !strings.Contains(out, "大纲级别") || strings.Contains(out, "未刷") {
		t.Fatalf("回执应记大纲级别已刷: %s", out)
	}
	for _, r := range []string{"A2", "B3"} {
		lv, gerr := f.GetRowOutlineLevel(sheet, rowOf(r))
		if gerr != nil || lv != 2 {
			t.Fatalf("%s 大纲级别应 2，得到 %v（err=%v）", r, lv, gerr)
		}
	}
}

func rowOf(axis string) int {
	n := 0
	for _, ch := range axis {
		if ch >= '0' && ch <= '9' {
			n = n*10 + int(ch-'0')
		}
	}
	return n
}
