package xlsxedit

// structure_header_test.go — 「疑似缺序号」的标题/表头行豁免（2026-12-26 审计
// p10 #3）：三级树判据成立后 ② 对全表逐行扫「B 有内容、A 无序号」，真实样表
// 第 1 行标题、第 2 行表头全被报 seq_missing——样例名额被吃掉，回执修法
// 「确认是间隔行就清空 B 列」还会引导模型清空表头。

import (
	"fmt"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

// saveTreeWithHeader 造「标题行 + 表头行 + 三级树明细」的真实样表形态；
// breakFirstDetail=true 时把表头后第一条明细的 A 列序号清掉（真病状）。
func saveTreeWithHeader(t *testing.T, breakFirstDetail bool) string {
	t.Helper()
	f := excelize.NewFile()
	sheet := "Sheet1"
	_ = f.SetCellValue(sheet, "B1", "给排水工程综合单价分析表") // 标题行（B 列含「单价」沾一个表头词）
	_ = f.SetCellValue(sheet, "A2", "序号")
	_ = f.SetCellValue(sheet, "B2", "项目名称")
	_ = f.SetCellValue(sheet, "C2", "单位")
	_ = f.SetCellValue(sheet, "D2", "合价")
	for i, row := range healthyRows() {
		r := i + 3
		lv := map[int]int{0: 1, 1: 2, 2: 3}[strings.Count(row[0], ".")]
		_ = f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row[0])
		_ = f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row[1])
		if err := f.SetRowOutlineLevel(sheet, r, uint8(lv)); err != nil {
			t.Fatalf("设大纲失败: %v", err)
		}
	}
	if breakFirstDetail {
		_ = f.SetCellValue(sheet, "A5", "") // 第 5 行 = 明细 1.1.1：A 清空、B 留名 = 真缺序号
	}
	path := filepath.Join(t.TempDir(), "tree.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	return path
}

func TestStructureAuditSkipsTitleAndHeaderRows(t *testing.T) {
	path := saveTreeWithHeader(t, false)
	reps, err := StructureAudit(path)
	if err != nil || len(reps) != 1 {
		t.Fatalf("应认出 1 张三级树表: %v（%d 张）", err, len(reps))
	}
	if n := reps[0].KindTotals["seq_missing"]; n != 0 {
		t.Fatalf("标题行与表头行不应报疑似缺序号，得到 %d 处: %+v", n, reps[0].Findings)
	}
}

func TestStructureAuditStillFlagsMissingSeqAfterHeader(t *testing.T) {
	path := saveTreeWithHeader(t, true)
	reps, err := StructureAudit(path)
	if err != nil || len(reps) != 1 {
		t.Fatalf("应认出 1 张三级树表: %v（%d 张）", err, len(reps))
	}
	if n := reps[0].KindTotals["seq_missing"]; n != 1 {
		t.Fatalf("表头之后的真缺序号行应报 1 处，得到 %d: %+v", n, reps[0].Findings)
	}
}
