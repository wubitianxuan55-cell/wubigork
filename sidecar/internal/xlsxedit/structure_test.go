package xlsxedit

// structure_test.go — 三级树结构体检（V5 修订 2026-12-23 丰宁 2632 反馈 A1）
// 的单测：合成一份健康样表与一份「丰宁病状」样表（序号断档 / 明细丢 n.b.k /
// 大纲错位 / 样式偏离 / 收起行），断言各项判据。

import (
	"fmt"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

// buildTreeSheet 造一张三级树样表：rows 是 (序号, 层级) 对；outline 按
// expectOutline（清单1/定额2/明细3）设；damage 由各测试自行追加。
func buildTreeSheet(t *testing.T, f *excelize.File, sheet string, rows [][2]string, styleFor func(kind string, r int) *excelize.Style) {
	t.Helper()
	if _, err := f.NewSheet(sheet); err != nil {
		t.Fatalf("建表失败: %v", err)
	}
	kindOf := func(seq string) string {
		switch strings.Count(seq, ".") {
		case 0:
			return "清单"
		case 1:
			return "定额"
		default:
			return "明细"
		}
	}
	for i, row := range rows {
		r := i + 1
		seq, name := row[0], row[1]
		kind := kindOf(seq)
		if seq != "" {
			if err := f.SetCellValue(sheet, fmt.Sprintf("A%d", r), seq); err != nil {
				t.Fatalf("写序号失败: %v", err)
			}
		}
		if name != "" {
			if err := f.SetCellValue(sheet, fmt.Sprintf("B%d", r), name); err != nil {
				t.Fatalf("写名称失败: %v", err)
			}
		}
		if seq == "" {
			continue
		}
		lv := map[string]int{"清单": 1, "定额": 2, "明细": 3}[kind]
		if err := f.SetRowOutlineLevel(sheet, r, uint8(lv)); err != nil {
			t.Fatalf("设大纲失败: %v", err)
		}
		if styleFor != nil {
			if st := styleFor(kind, r); st != nil {
				id, err := f.NewStyle(st)
				if err != nil {
					t.Fatalf("建样式失败: %v", err)
				}
				if err := f.SetCellStyle(sheet, fmt.Sprintf("A%d", r), fmt.Sprintf("B%d", r), id); err != nil {
					t.Fatalf("刷样式失败: %v", err)
				}
			}
		}
	}
}

func healthyRows() [][2]string {
	return [][2]string{
		{"1", "清单一"}, {"1.1", "定额一"}, {"1.1.1", "人工"}, {"1.1.2", "材料"},
		{"1.2", "定额二"}, {"1.2.1", "人工"},
		{"2", "清单二"}, {"2.1", "定额三"}, {"2.1.1", "机械"}, {"2.1.2", "材料"}, {"2.1.3", "人工"},
		{"3", "清单三"}, {"3.1", "定额四"}, {"3.1.1", "材料"},
	}
}

func TestStructureAuditHealthySheetClean(t *testing.T) {
	f := excelize.NewFile()
	_ = f.DeleteSheet("Sheet1")
	buildTreeSheet(t, f, "综合单价", healthyRows(), nil)
	path := filepath.Join(t.TempDir(), "healthy.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	reps, err := StructureAudit(path)
	if err != nil {
		t.Fatalf("StructureAudit 失败: %v", err)
	}
	if len(reps) != 1 {
		t.Fatalf("应认出 1 张三级树表，得到 %d", len(reps))
	}
	rep := reps[0]
	if rep.Findings != nil && len(rep.Findings) > 0 {
		t.Fatalf("健康样表不应有发现，得到 %v", rep.Findings)
	}
	if rep.Counts["清单"] != 3 || rep.Counts["定额"] != 4 || rep.Counts["明细"] != 7 {
		t.Fatalf("行型计数不对: %v", rep.Counts)
	}
	if rep.Outline[1] != 3 || rep.Outline[2] != 4 || rep.Outline[3] != 7 {
		t.Fatalf("大纲分布不对: %v", rep.Outline)
	}
}

func TestStructureAuditFindsDamage(t *testing.T) {
	f := excelize.NewFile()
	_ = f.DeleteSheet("Sheet1")
	rows := healthyRows()
	buildTreeSheet(t, f, "综合单价", rows, nil)
	// 病状 1（丰宁 R16）：明细行丢序号——第 8 行（原 2.1 清单行后面的 2.1.1）
	// A 列清空但 B 列留名称
	_ = f.SetCellValue("综合单价", "A8", "")
	// 病状 2：大纲错位——第 2 行（定额 1.1）大纲设成 3
	_ = f.SetRowOutlineLevel("综合单价", 2, 3)
	// 病状 3：样式偏离——第 4 行明细行 A/B 列刷一个与众不同的填充
	styleID, _ := f.NewStyle(&excelize.Style{Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"FF0000"}}})
	_ = f.SetCellStyle("综合单价", "A4", "B4", styleID)
	// 病状 4：收起一行
	_ = f.SetRowVisible("综合单价", 5, false)
	path := filepath.Join(t.TempDir(), "damaged.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	reps, err := StructureAudit(path)
	if err != nil || len(reps) != 1 {
		t.Fatalf("StructureAudit 失败或没认出表: %v（%d 张）", err, len(reps))
	}
	rep := reps[0]
	if rep.KindTotals["seq_missing"] != 1 {
		t.Fatalf("应发现 1 处疑似缺序号，得到 %v", rep.KindTotals)
	}
	if rep.KindTotals["outline_mismatch"] != 1 {
		t.Fatalf("应发现 1 处大纲错位，得到 %v", rep.KindTotals)
	}
	if rep.KindTotals["style_mismatch"] < 1 {
		t.Fatalf("应发现样式偏离（A/B 列至少 1），得到 %v", rep.KindTotals)
	}
	if rep.Hidden != 1 {
		t.Fatalf("应发现 1 行收起，得到 %d", rep.Hidden)
	}
	line := rep.StructureSummaryLine()
	if !strings.Contains(line, "收起状态行型行 1") {
		t.Fatalf("概览行应含收起计数: %q", line)
	}
}

func TestStructureAuditIgnoresPlainSheet(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	// 普通单层清单表：只有一层序号
	for i := 1; i <= 6; i++ {
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", i), fmt.Sprintf("%d", i))
		_ = f.SetCellValue(sheet, fmt.Sprintf("B%d", i), fmt.Sprintf("项目%d", i))
	}
	path := filepath.Join(t.TempDir(), "plain.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	reps, err := StructureAudit(path)
	if err != nil {
		t.Fatalf("StructureAudit 失败: %v", err)
	}
	if len(reps) != 0 {
		t.Fatalf("单层清单表不应被认成三级树样表，得到 %d 张", len(reps))
	}
}
