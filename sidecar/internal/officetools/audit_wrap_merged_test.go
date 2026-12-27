package officetools

// audit_wrap_merged_test.go — wrap 行高检对合并格的量法回归（2026-12-27 造价场工具
// 自测 fbmy5fdqal-0）：此前只拿锚点所在列量可用宽、只拿锚点所在行量可用高——封面
// 说明行（B:J 横向合并）83 个显示位按 B 列宽 11.5 算成 8 行「需行高 ≈116」，内置
// 样表原样过审就带 4 条告警（行高 24.8 放一行 9 号字绰绰有余）。合并格按整段合并
// 范围量：可用宽 = 各合并列宽之和，纵向合并的可用高 = 各行高之和。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestLayoutDeepChecksWrapMergedCellMeasuresMergeSpan(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	st, err := f.NewStyle(&excelize.Style{Alignment: &excelize.Alignment{WrapText: true}})
	if err != nil {
		t.Fatalf("建样式失败: %v", err)
	}
	// 列宽照内置样表封面
	for col, w := range map[string]float64{"B": 11.5, "C": 1.5, "D": 14, "E": 14, "F": 11.5, "G": 1.5, "H": 14, "I": 14, "J": 14} {
		if err := f.SetColWidth(sheet, col, col, w); err != nil {
			t.Fatalf("设列宽失败: %v", err)
		}
	}
	long := strings.Repeat("字", 40) + "abc" // 83 个显示位
	mid := strings.Repeat("字", 30)          // 60 个显示位
	// B2:J2 横向合并：总宽 96，一行放得下，行高 24.8 够
	_ = f.SetCellValue(sheet, "B2", long)
	_ = f.SetCellStyle(sheet, "B2", "B2", st)
	if err := f.MergeCell(sheet, "B2", "J2"); err != nil {
		t.Fatalf("合并失败: %v", err)
	}
	_ = f.SetRowHeight(sheet, 2, 24.8)
	// B4 不合并：同一段文字挤在 11.5 宽的 B 列——负向对照，必须照报
	_ = f.SetCellValue(sheet, "B4", long)
	_ = f.SetCellStyle(sheet, "B4", "B4", st)
	_ = f.SetRowHeight(sheet, 4, 24.8)
	// B6:D6 合并（27 宽）：4 行才放得下，行高 24.8 不够——报的必须是 4 行（合并宽），
	// 不是 8 行（单列宽）
	_ = f.SetCellValue(sheet, "B6", long)
	_ = f.SetCellStyle(sheet, "B6", "B6", st)
	if err := f.MergeCell(sheet, "B6", "D6"); err != nil {
		t.Fatalf("合并失败: %v", err)
	}
	_ = f.SetRowHeight(sheet, 6, 24.8)
	// B8:B10 纵向合并：60 显示位在 11.5 宽里是 6 行需 87；三行各 30 共 90，够
	_ = f.SetCellValue(sheet, "B8", mid)
	_ = f.SetCellStyle(sheet, "B8", "B8", st)
	if err := f.MergeCell(sheet, "B8", "B10"); err != nil {
		t.Fatalf("合并失败: %v", err)
	}
	for _, r := range []int{8, 9, 10} {
		_ = f.SetRowHeight(sheet, r, 30)
	}
	// B12:B14 纵向合并：三行各 20 共 60，不够——按合并后的 60 判
	_ = f.SetCellValue(sheet, "B12", mid)
	_ = f.SetCellStyle(sheet, "B12", "B12", st)
	if err := f.MergeCell(sheet, "B12", "B14"); err != nil {
		t.Fatalf("合并失败: %v", err)
	}
	for _, r := range []int{12, 13, 14} {
		_ = f.SetRowHeight(sheet, r, 20)
	}
	path := filepath.Join(t.TempDir(), "wrap-merged.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	rf, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatalf("打开失败: %v", err)
	}
	defer func() { _ = rf.Close() }()
	out := strings.Join(xlsxLayoutDeepChecks(rf, sheet), "")
	for _, bad := range []string{"⚠ B2 wrap", "⚠ B8 wrap"} {
		if strings.Contains(out, bad) {
			t.Fatalf("合并范围放得下的 %s 不应报:\n%s", strings.TrimSpace(bad), out)
		}
	}
	for _, want := range []string{
		"⚠ B4 wrap 文本约 8 行需行高 ≈116，现行高 24.8", // 负向对照：单格照报
		"⚠ B6 wrap 文本约 4 行需行高 ≈58，现行高 24.8",  // 横向合并按合并宽
		"⚠ B12 wrap 文本约 6 行需行高 ≈87，现行高 60.0", // 纵向合并按合并高
	} {
		if !strings.Contains(out, want) {
			t.Fatalf("应报 %q，实际:\n%s", want, out)
		}
	}
}

// 字号口径回归：wrap 行高检此前只按缺省字号量——8 号字的封面说明行被算成 2 行
// 「需行高 ≈29」（内置样表 B41–B44 就是这么误报的），14 号字则被低估。
func TestLayoutDeepChecksWrapUsesCellFontSize(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	_ = f.SetColWidth(sheet, "B", "J", 14)
	_ = f.SetColWidth(sheet, "B", "B", 11.5)
	_ = f.SetColWidth(sheet, "C", "C", 1.5)
	st, err := f.NewStyle(&excelize.Style{Alignment: &excelize.Alignment{WrapText: true}})
	if err != nil {
		t.Fatalf("建样式失败: %v", err)
	}
	st8, err := f.NewStyle(&excelize.Style{Font: &excelize.Font{Size: 8}, Alignment: &excelize.Alignment{WrapText: true}})
	if err != nil {
		t.Fatalf("建样式失败: %v", err)
	}
	st14, err := f.NewStyle(&excelize.Style{Font: &excelize.Font{Size: 14}, Alignment: &excelize.Alignment{WrapText: true}})
	if err != nil {
		t.Fatalf("建样式失败: %v", err)
	}
	xl := strings.Repeat("字", 57)  // 114 个显示位
	mid := strings.Repeat("字", 30) // 60 个显示位
	// B2:J2 合并（96 宽）+ 8 号字：114 个显示位一行放得下，行高 24 够
	_ = f.SetCellValue(sheet, "B2", xl)
	_ = f.SetCellStyle(sheet, "B2", "B2", st8)
	if err := f.MergeCell(sheet, "B2", "J2"); err != nil {
		t.Fatalf("合并失败: %v", err)
	}
	_ = f.SetRowHeight(sheet, 2, 24)
	// B4 不合并 + 8 号字：60 显示位在 11.5 宽里是 4 行需 ≈42（8 号字行高 ≈10.5），行高 24 不够
	_ = f.SetCellValue(sheet, "B4", mid)
	_ = f.SetCellStyle(sheet, "B4", "B4", st8)
	_ = f.SetRowHeight(sheet, 4, 24)
	// B6 不合并 + 14 号字：同一段文字是 7 行需 ≈129——大字比缺省字号占更多，此前按 11 号字量成 6 行 87
	_ = f.SetCellValue(sheet, "B6", mid)
	_ = f.SetCellStyle(sheet, "B6", "B6", st14)
	_ = f.SetRowHeight(sheet, 6, 24)
	// A8 缺省列宽（8.43）里 10 个显示位的短标签：2 行需 29，行高 14.4 只有一行——短文本
	// 此前被「≤24 个显示位不检」跳过
	_ = f.SetCellValue(sheet, "A8", "金额（元）")
	_ = f.SetCellStyle(sheet, "A8", "A8", st)
	_ = f.SetRowHeight(sheet, 8, 14.4)
	path := filepath.Join(t.TempDir(), "wrap-font.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	rf, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatalf("打开失败: %v", err)
	}
	defer func() { _ = rf.Close() }()
	out := strings.Join(xlsxLayoutDeepChecks(rf, sheet), "")
	if strings.Contains(out, "⚠ B2 wrap") {
		t.Fatalf("8 号字在合并宽里一行放得下，不应报:\n%s", out)
	}
	for _, want := range []string{
		"⚠ B4 wrap 文本约 4 行需行高 ≈42，现行高 24.0",  // 8 号字按 8 号字的行高估
		"⚠ B6 wrap 文本约 7 行需行高 ≈129，现行高 24.0", // 14 号字按 14 号字的字宽与行高估
		"⚠ A8 wrap 文本约 2 行需行高 ≈29，现行高 14.4",  // 短标签在窄列里折行照检
	} {
		if !strings.Contains(out, want) {
			t.Fatalf("应报 %q，实际:\n%s", want, out)
		}
	}
}

// 内置测算样表原样过 xlsx_audit（真实工具路径 xlsxLayoutNotes）：零 wrap 告警——
// 样表是自家审计的第一张被审件，不该每个新项目的第一次审计都先看到它的 4 条。
func TestLayoutNotesBuiltInSampleHasNoWrapWarnings(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "costlib", "assets", "cost-estimate-sample.xlsx"))
	if err != nil {
		t.Fatalf("读内置样表失败: %v", err)
	}
	path := filepath.Join(t.TempDir(), "cost-estimate-sample.xlsx")
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatalf("落临时件失败: %v", err)
	}
	notes, err := xlsxLayoutNotes(path)
	if err != nil {
		t.Fatalf("xlsxLayoutNotes: %v", err)
	}
	joined := strings.Join(notes, "")
	if strings.Contains(joined, "wrap 文本") {
		t.Fatalf("内置样表不应带 wrap 行高告警:\n%s", joined)
	}
}
