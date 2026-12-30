package officetools

// audit_layout_test.go — xlsx_audit 版面深检（xlsxLayoutDeepChecks）的回归
//（2026-12-26 审计 p10 #1/#2，此前零覆盖——坏了没人拦）：
//   - A1 合并格压数据区：axisDims 此前用 "_" 连接起止轴、rangeEndDimsFull 按
//     ":" 分割 → CellNameToCoordinates("C1_D1") 必错 → ok 恒 false，整段检查
//     对任何工作簿零发现（死检查）。
//   - A2 数字格式吞小数：此前按格式化值判定——存 0.05、格式 #,##0 的数值格
//     读回来是 "0" 恒漏报（主目标），文本格 "0.05" 反而命中（误报）。

import (
	"archive/zip"
	"bytes"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

// saveWithMergedCell 建一份「合并格压住有内容格」的工作簿：C1:D1 合并、C1 是
// 锚点、D1 残留非空值。excelize 的 MergeCell 会清掉非锚点格、SetCellValue 对
// 合并格内的格又映射回锚点——这个状态只能改包内 sheet XML 造出来（openpyxl
// 类脚本「先写值后合并没清干净」的成品就是这形态）。
func saveWithMergedCell(t *testing.T) string {
	t.Helper()
	f := excelize.NewFile()
	sheet := "Sheet1"
	_ = f.SetCellValue(sheet, "C1", "标题")
	_ = f.SetCellValue(sheet, "D1", "hide-me")
	path := filepath.Join(t.TempDir(), "merged.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	return patchSheetXML(t, path, `<mergeCells count="1"><mergeCell ref="C1:D1"/></mergeCells>`)
}

// patchSheetXML 往 xlsx 包里的 sheet1.xml 注入一段 XML（在 </worksheet> 前），
// 返回新文件路径。
func patchSheetXML(t *testing.T, path, inject string) string {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("读包失败: %v", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatalf("开包失败: %v", err)
	}
	out := &bytes.Buffer{}
	zw := zip.NewWriter(out)
	patched := false
	for _, item := range zr.File {
		data, rerr := func() ([]byte, error) {
			rc, oerr := item.Open()
			if oerr != nil {
				return nil, oerr
			}
			defer func() { _ = rc.Close() }()
			return io.ReadAll(rc)
		}()
		if rerr != nil {
			t.Fatalf("读包内 %s 失败: %v", item.Name, rerr)
		}
		if strings.HasSuffix(item.Name, "worksheets/sheet1.xml") {
			data = []byte(strings.Replace(string(data), "</worksheet>", inject+"</worksheet>", 1))
			patched = true
		}
		w, werr := zw.Create(item.Name)
		if werr != nil {
			t.Fatalf("写包失败: %v", werr)
		}
		if _, err := w.Write(data); err != nil {
			t.Fatalf("写包失败: %v", err)
		}
	}
	if !patched {
		t.Fatalf("包里没找到 sheet1.xml")
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("收包失败: %v", err)
	}
	newPath := filepath.Join(filepath.Dir(path), "patched.xlsx")
	if err := os.WriteFile(newPath, out.Bytes(), 0o644); err != nil {
		t.Fatalf("写盘失败: %v", err)
	}
	return newPath
}

func TestLayoutDeepChecksMergedCellHidesValue(t *testing.T) {
	path := saveWithMergedCell(t)
	f, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatalf("打开失败: %v", err)
	}
	defer func() { _ = f.Close() }()
	out := strings.Join(xlsxLayoutDeepChecks(f, "Sheet1"), "")
	if !strings.Contains(out, "合并格 C1:D1 压住了有内容的格 D1") {
		t.Fatalf("合并格 C1:D1 压住有内容的 D1 应被报出（axisDims 死检查修后）:\n%s", out)
	}
}

func TestLayoutDeepChecksAxisDimsJoinsColon(t *testing.T) {
	// axisDims 本体的最小回归：起止轴用 ":" 连接（此前 "_" 使 rangeEndDimsFull
	// 按 ":" 分割后必解析失败）。
	if r1, c1, r2, c2, ok := axisDims("C1", "D1"); !ok || r1 != 1 || c1 != 3 || r2 != 1 || c2 != 4 {
		t.Fatalf("axisDims(C1,D1) 应解析出 (1,3,1,4)，得到 (%d,%d,%d,%d,%v)", r1, c1, r2, c2, ok)
	}
}

func TestLayoutDeepChecksZeroShownUsesStoredValue(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	st, serr := f.NewStyle(&excelize.Style{NumFmt: 3}) // 内建 3 = #,##0
	if serr != nil {
		t.Fatalf("建样式失败: %v", serr)
	}
	_ = f.SetCellValue(sheet, "A1", 0.05) // 数值格：#,##0 显示成 "0"（主病）
	_ = f.SetCellStyle(sheet, "A1", "A1", st)
	_ = f.SetCellValue(sheet, "A2", "0.05") // 文本格：显示本就是存储原样，不做断言
	_ = f.SetCellStyle(sheet, "A2", "A2", st)
	// 颜色段 [Red] 里的 d 不是日期时间格式码：自定义格式 [Red]#,##0 存 0.05 照样显示成 0，要报
	customFmt := "[Red]#,##0"
	custom, cerr := f.NewStyle(&excelize.Style{NumFmt: 176, CustomNumFmt: &customFmt})
	if cerr != nil {
		t.Fatalf("建自定义样式失败: %v", cerr)
	}
	_ = f.SetCellValue(sheet, "A3", 0.05)
	_ = f.SetCellStyle(sheet, "A3", "A3", custom)
	path := filepath.Join(t.TempDir(), "zero.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatalf("存盘失败: %v", err)
	}
	rf, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatalf("打开失败: %v", err)
	}
	defer func() { _ = rf.Close() }()
	out := strings.Join(xlsxLayoutDeepChecks(rf, sheet), "")
	if !strings.Contains(out, "A1 存 0.05") {
		t.Fatalf("数值格 A1（存 0.05、格式 #,##0）应报「会显示成 0」（此前按格式化值判定恒漏报）:\n%s", out)
	}
	if strings.Contains(out, "A2 ") {
		t.Fatalf("文本格 A2 不应报（显示本就是原样，此前反而误报）:\n%s", out)
	}
	if !strings.Contains(out, "A3 存 0.05") {
		t.Fatalf("数值格 A3（存 0.05、格式 [Red]#,##0）应报——颜色段里的字母不是日期时间格式码:\n%s", out)
	}
}

// TestFilterRangeFooterRowsNotUncovered（fbmy8hiwir-0 回归）：筛选只包数据行
// 是正确表设计——表尾合计/说明行不再触发「扩行没跟随」告警；筛选线外出现
// 多格实质数据行仍要报。
func TestFilterRangeFooterRowsNotUncovered(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	for r := 1; r <= 10; r++ {
		for c := 1; c <= 3; c++ {
			cell, _ := excelize.CoordinatesToCellName(c, r)
			_ = f.SetCellValue(sheet, cell, r*10+c)
		}
	}
	// 表尾合计行（1 个关键词格 + 数字格）与说明行、空行——都不算未覆盖内容。
	_ = f.SetCellValue(sheet, "A11", "合计")
	_ = f.SetCellValue(sheet, "B11", 165)
	_ = f.SetCellValue(sheet, "C11", 330)
	_ = f.SetCellValue(sheet, "A12", "说明：数据来源见原始文件目录。")
	if err := f.AutoFilter(sheet, "A1:C10", []excelize.AutoFilterOptions{}); err != nil {
		t.Fatalf("set autofilter: %v", err)
	}
	rows, err := f.GetRows(sheet)
	if err != nil {
		t.Fatalf("get rows: %v", err)
	}
	if got := xlsxLayoutDeepChecksRows(f, sheet, rows); strings.Contains(strings.Join(got, ""), "筛选范围") {
		t.Errorf("表尾合计/说明行不应触发筛选告警: %v", got)
	}
	// 筛选线外出现多格实质数据行（漏扩的真实形态）→ 告警恢复。
	_ = f.SetCellValue(sheet, "A13", 13)
	_ = f.SetCellValue(sheet, "B13", "新增设备行")
	_ = f.SetCellValue(sheet, "C13", 999)
	_ = f.SetCellValue(sheet, "D13", "m²")
	rows, _ = f.GetRows(sheet)
	if got := xlsxLayoutDeepChecksRows(f, sheet, rows); !strings.Contains(strings.Join(got, ""), "筛选范围") {
		t.Errorf("筛选线外的实质数据行应报扩行没跟随: %v", got)
	}
}

// TestArithmeticCheck（fbmy8pbgp0-0 回归）：内容算理门三形态——算不平点名
// （列名、账面 vs 逐行和、差值）；对账通过给通过句；无合计行给无对象说明。
func TestArithmeticCheck(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	// 明细 3 行（A 序号文本、B/C 数字列），合计行：B 对、C 错（账面 999 vs 和 60）。
	rows := [][]string{
		{"序号", "金额", "数量"},
		{"1", "10", "20"},
		{"2", "20", "20"},
		{"3", "30", "20"},
		{"合计", "60", "999"},
	}
	for r, row := range rows {
		for c, v := range row {
			cell, _ := excelize.CoordinatesToCellName(c+1, r+1)
			_ = f.SetCellValue(sheet, cell, v)
		}
	}
	path := filepath.Join(t.TempDir(), "arith.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	got := xlsxArithmeticCheck(path)
	if !strings.Contains(got, "算不平") || !strings.Contains(got, "C5") {
		t.Errorf("应点名 C5 算不平: %s", got)
	}
	if strings.Contains(got, "B5") {
		t.Errorf("B 列账平不应报: %s", got)
	}
	// 修平后 → 对账通过。
	f2 := excelize.NewFile()
	_ = f2.SetCellValue(sheet, "A1", "金额")
	_ = f2.SetCellValue(sheet, "A2", 5.5)
	_ = f2.SetCellValue(sheet, "A3", 4.5)
	_ = f2.SetCellValue(sheet, "A4", "合计")
	_ = f2.SetCellValue(sheet, "A5", 10)
	path2 := filepath.Join(t.TempDir(), "arith-ok.xlsx")
	if err := f2.SaveAs(path2); err != nil {
		t.Fatal(err)
	}
	if got := xlsxArithmeticCheck(path2); !strings.Contains(got, "对账通过") {
		t.Errorf("应通过对账: %s", got)
	}
	// 无合计行 → 无对账对象说明。
	f3 := excelize.NewFile()
	_ = f3.SetCellValue(sheet, "A1", 1)
	path3 := filepath.Join(t.TempDir(), "arith-none.xlsx")
	if err := f3.SaveAs(path3); err != nil {
		t.Fatal(err)
	}
	if got := xlsxArithmeticCheck(path3); !strings.Contains(got, "无对账对象") {
		t.Errorf("应说明无对账对象: %s", got)
	}
}
