package xlsxedit

// clone_rows_test.go — clone_rows（块克隆）三层用例：公式行引用平移与父行续项的
// 纯函数、真实样表上的结构断言、真拉 LibreOffice 的重算实弹（默认跳过）。
//
//	GAEA_SMOKE_RECALC=1 go test ./internal/xlsxedit -run TestSmokeCloneRows -v

import (
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestShiftFormulaRows(t *testing.T) {
	same := shiftOpts{}
	cross := shiftOpts{crossSheet: true}
	cases := []struct {
		name, in string
		delta    int
		opts     shiftOpts
		want     string
	}{
		{"块内 SUM 区间随副本平移", "=ROUND(SUM(H11:H14),2)", 5, same, "=ROUND(SUM(H16:H19),2)"},
		{"VLOOKUP 的本表相对行平移、别表绝对区不动", "=IFERROR(VLOOKUP(C11,工料机价格!$A$4:$G$9999,4,FALSE()),\"\")", 5, same,
			"=IFERROR(VLOOKUP(C16,工料机价格!$A$4:$G$9999,4,FALSE()),\"\")"},
		{"本表 $ 绝对行不动", "=SUM($H$11:$H$14)", 5, same, "=SUM($H$11:$H$14)"},
		{"带表名的引用默认不动", "=IF(清单!G4=\"\",0,清单!G4)", 5, same, "=IF(清单!G4=\"\",0,清单!G4)"},
		{"整组克隆时带表名的引用跟着平移", "=IF(清单!G4=\"\",0,清单!G4)", 11, cross, "=IF(清单!G15=\"\",0,清单!G15)"},
		{"字符串里的同形文本不动", "=IF(B11=\"H11\",\"\",1)", 5, same, "=IF(B16=\"H11\",\"\",1)"},
		{"函数名里的数字不动", "=LOG10(H11)", 5, same, "=LOG10(H16)"},
		{"delta 0 原样", "=SUM(H11:H14)", 0, same, "=SUM(H11:H14)"},
	}
	for _, c := range cases {
		if got := shiftFormulaRows(c.in, c.delta, c.opts); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}
}

func TestExtendParentFormula(t *testing.T) {
	const roundSum = `=ROUND(IF(F5="",1,F5)*SUM(H6:H9)+IF(F10="",1,F10)*SUM(H11:H14),2)`
	const sumif = `=IF(F5="",1,F5)*SUMIF($B$6:$B$9,"人工",$H$6:$H$9)+IF(F10="",1,F10)*SUMIF($B$11:$B$14,"人工",$H$11:$H$14)`
	cases := []struct {
		name         string
		in           string
		from, to     int
		block, count int
		want         string
		wantN        int
	}{
		{"续第二块 ×2", roundSum, 10, 14, 5, 2,
			`=ROUND(IF(F5="",1,F5)*SUM(H6:H9)+IF(F10="",1,F10)*SUM(H11:H14)+IF(F15="",1,F15)*SUM(H16:H19)+IF(F20="",1,F20)*SUM(H21:H24),2)`, 2},
		{"续第一块只动第一项", roundSum, 5, 9, 5, 1,
			`=ROUND(IF(F5="",1,F5)*SUM(H6:H9)+IF(F10="",1,F10)*SUM(H11:H14)+IF(F10="",1,F10)*SUM(H11:H14),2)`, 1},
		{"顶层相加的三费公式、绝对行在续项里也平移", sumif, 10, 14, 5, 1,
			`=IF(F5="",1,F5)*SUMIF($B$6:$B$9,"人工",$H$6:$H$9)+IF(F10="",1,F10)*SUMIF($B$11:$B$14,"人工",$H$11:$H$14)+IF(F15="",1,F15)*SUMIF($B$16:$B$19,"人工",$H$16:$H$19)`, 1},
		{"没有逐块相加结构：原样", `=ROUND(H4/F4,2)`, 10, 14, 5, 2, `=ROUND(H4/F4,2)`, 0},
		{"不引用本块：原样", `=ROUND(SUM(H6:H9)+SUM(H11:H14),2)`, 20, 24, 5, 2, `=ROUND(SUM(H6:H9)+SUM(H11:H14),2)`, 0},
	}
	for _, c := range cases {
		got, n := extendParentFormula(c.in, c.from, c.to, c.block, c.count)
		if got != c.want || n != c.wantN {
			t.Errorf("%s:\n got %q (%d)\nwant %q (%d)", c.name, got, n, c.want, c.wantN)
		}
	}
}

func openSampleCopy(t *testing.T) (string, *excelize.File) {
	t.Helper()
	// V4 原路径 ../../gaea/skill/assets/cost-estimate-sample.xlsx；V5 该样表内嵌于
	// costlib（字节相同，md5 8a87d876400b2f906a769ea4ab0ff8d4），测试夹具按 testdata
	// 口径拷入本包，跨包相对路径不进测试（与 workcost 同款处置）。
	src := filepath.Join("testdata", "cost-estimate-sample.xlsx")
	data, err := os.ReadFile(src)
	if err != nil {
		t.Fatalf("读样表: %v", err)
	}
	path := filepath.Join(t.TempDir(), "sample.xlsx")
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatal(err)
	}
	f, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return path, f
}

func cellNum(t *testing.T, f *excelize.File, sheet, axis string) float64 {
	t.Helper()
	v, err := f.GetCellValue(sheet, axis, excelize.Options{RawCellValue: true})
	if err != nil {
		t.Fatalf("读 %s: %v", axis, err)
	}
	n, err := strconv.ParseFloat(strings.TrimSpace(v), 64)
	if err != nil {
		t.Fatalf("%s 不是数值：%q", axis, v)
	}
	return n
}

// cloneSampleBlock2 在样表副本上把第 1 组的第 2 个定额块（第 10–14 行）克隆 2 份，
// 父行=第 4 行清单行。返回克隆前的三个缓存值（清单行金额、块 2 定额行金额）。
func cloneSampleBlock2(t *testing.T, f *excelize.File) (h4, h10 float64) {
	t.Helper()
	const sheet = "综合单价"
	h4, h10 = cellNum(t, f, sheet, "H4"), cellNum(t, f, sheet, "H10")
	summary, err := applyOne(f, Op{Type: "clone_rows", Sheet: sheet, Row: 10, BlockRows: 5, Count: 2, ParentRow: 4})
	if err != nil {
		t.Fatalf("clone_rows: %v", err)
	}
	for _, want := range []string{"新增 10 行（第 15–24 行）", "父行第 4 行的公式已按副本续上"} {
		if !strings.Contains(summary, want) {
			t.Errorf("summary 应含 %q：%s", want, summary)
		}
	}
	return h4, h10
}

// TestCloneRowsOnSample 真实样表：副本带值 / 公式 / 样式 / 大纲级别，块内相对行引用
// 平移，父行金额与三费公式续上新块，下方各组整体下移且公式跟着挪。
func TestCloneRowsOnSample(t *testing.T) {
	_, f := openSampleCopy(t)
	defer func() { _ = f.Close() }()
	const sheet = "综合单价"
	h10, _ := f.GetCellFormula(sheet, "H10")
	d11, _ := f.GetCellFormula(sheet, "D11")
	i4, _ := f.GetCellFormula(sheet, "I4")
	style10, _ := f.GetCellStyle(sheet, "A10")
	level10, _ := f.GetRowOutlineLevel(sheet, 10)

	cloneSampleBlock2(t, f)

	if v, _ := f.GetCellValue(sheet, "A25"); v != "2" {
		t.Fatalf("下方应整体下移 10 行（第 2 组清单行到第 25 行）：A25=%q", v)
	}
	h25, _ := f.GetCellFormula(sheet, "H25")
	for _, want := range []string{`IF(F26="",1,F26)*SUM(H27:H30)`, `IF(F31="",1,F31)*SUM(H32:H35)`} {
		if !strings.Contains(h25, want) {
			t.Errorf("下移后的第 2 组清单行公式应引用自己的块（含 %q）：%s", want, h25)
		}
	}
	// excelize 的 GetCellFormula 不带前导 "="。
	if h15, _ := f.GetCellFormula(sheet, "H15"); h15 != "ROUND(SUM(H16:H19),2)" || h10 != "ROUND(SUM(H11:H14),2)" {
		t.Errorf("副本定额行金额公式应随副本平移：H10=%s H15=%s", h10, h15)
	}
	if h20, _ := f.GetCellFormula(sheet, "H20"); h20 != "ROUND(SUM(H21:H24),2)" {
		t.Errorf("第二份副本：H20=%s", h20)
	}
	if d16, _ := f.GetCellFormula(sheet, "D16"); d16 != shiftFormulaRows(d11, 5, shiftOpts{}) {
		t.Errorf("副本明细行取价公式应随副本平移：\n D11=%s\n D16=%s\nwant=%s", d11, d16, shiftFormulaRows(d11, 5, shiftOpts{}))
	}
	if style15, _ := f.GetCellStyle(sheet, "A15"); style15 != style10 {
		t.Errorf("副本应带样式：A10=%d A15=%d", style10, style15)
	}
	if level15, _ := f.GetRowOutlineLevel(sheet, 15); level15 != level10 {
		t.Errorf("副本应带大纲级别：第 10 行=%d 第 15 行=%d", level10, level15)
	}
	h4, _ := f.GetCellFormula(sheet, "H4")
	for _, want := range []string{`+IF(F15="",1,F15)*SUM(H16:H19)+IF(F20="",1,F20)*SUM(H21:H24)`} {
		if !strings.Contains(h4, want) {
			t.Errorf("父行金额公式应续上新块（含 %q）：%s", want, h4)
		}
	}
	k4, _ := f.GetCellFormula(sheet, "K4")
	for _, want := range []string{`SUMIF(B16:B19,"人工",H16:H19)`, `SUMIF(B21:B24,"人工",H21:H24)`} {
		if !strings.Contains(k4, want) {
			t.Errorf("父行人工费公式应续上新块（含 %q）：%s", want, k4)
		}
	}
	if got, _ := f.GetCellFormula(sheet, "I4"); got != i4 {
		t.Errorf("父行里不引用本块的公式不该动：I4 %s → %s", i4, got)
	}
}

// TestCloneRowsGroupOnSample 整组克隆：清单行 + 两个定额块（11 行）一起克隆，
// shiftSheets=true 时清单行引清单表的那一列跟着平移到新组的清单行；不指定父行
// （父行就是组里的清单行，随组一起克隆）。
func TestCloneRowsGroupOnSample(t *testing.T) {
	_, f := openSampleCopy(t)
	defer func() { _ = f.Close() }()
	const sheet = "综合单价"
	i4, _ := f.GetCellFormula(sheet, "I4")
	h5, _ := f.GetCellFormula(sheet, "H5")
	d6, _ := f.GetCellFormula(sheet, "D6")

	summary, err := applyOne(f, Op{Type: "clone_rows", Sheet: sheet, Row: 4, BlockRows: 11, Count: 1, ShiftSheets: true})
	if err != nil {
		t.Fatalf("clone_rows: %v", err)
	}
	if !strings.Contains(summary, "新增 11 行（第 15–25 行）") || strings.Contains(summary, "父行") {
		t.Errorf("整组克隆的 summary：%s", summary)
	}
	if v, _ := f.GetCellValue(sheet, "A26"); v != "2" {
		t.Fatalf("第 2 组应下移 11 行到第 26 行：A26=%q", v)
	}
	if got, _ := f.GetCellFormula(sheet, "I15"); got != shiftFormulaRows(i4, 11, shiftOpts{crossSheet: true}) || !strings.Contains(got, "清单!G15") {
		t.Errorf("新组清单行的清单工程量应引到新组的清单行：%s", got)
	}
	if got, _ := f.GetCellFormula(sheet, "G15"); got != "ROUND(H15/F15,2)" {
		t.Errorf("新组清单行综合单价：%s", got)
	}
	if got, _ := f.GetCellFormula(sheet, "H15"); !strings.Contains(got, `IF(F16="",1,F16)*SUM(H17:H20)`) {
		t.Errorf("新组清单行金额应引用新组自己的块：%s", got)
	}
	if got, _ := f.GetCellFormula(sheet, "H16"); got != shiftFormulaRows(h5, 11, shiftOpts{crossSheet: true}) {
		t.Errorf("新组定额行金额：%s", got)
	}
	if got, _ := f.GetCellFormula(sheet, "D17"); got != shiftFormulaRows(d6, 11, shiftOpts{crossSheet: true}) {
		t.Errorf("新组明细行取价：%s", got)
	}
	if got, _ := f.GetCellFormula(sheet, "I4"); got != i4 {
		t.Errorf("原组不受影响：I4 %s → %s", i4, got)
	}
}

// TestCloneRowsRejectsBadInput 参数与边界：缺参、超限、父行落在块内、带合并格的块。
func TestCloneRowsRejectsBadInput(t *testing.T) {
	f := excelize.NewFile()
	const sheet = "数据"
	if _, err := f.NewSheet(sheet); err != nil {
		t.Fatal(err)
	}
	for r := 1; r <= 8; r++ {
		_ = f.SetCellValue(sheet, "A"+strconv.Itoa(r), r)
	}
	if _, err := applyOne(f, Op{Type: "clone_rows", Sheet: sheet, Row: 2}); err == nil {
		t.Error("缺 blockRows/count 应报错")
	}
	if _, err := applyOne(f, Op{Type: "clone_rows", Sheet: sheet, Row: 2, BlockRows: 2, Count: 9999}); err == nil {
		t.Error("超限应报错")
	}
	if _, err := applyOne(f, Op{Type: "clone_rows", Sheet: sheet, Row: 2, BlockRows: 2, Count: 1, ParentRow: 3}); err == nil {
		t.Error("父行落在块内应报错")
	}
	_ = f.MergeCell(sheet, "B2", "C2")
	if _, err := applyOne(f, Op{Type: "clone_rows", Sheet: sheet, Row: 2, BlockRows: 1, Count: 1}); err == nil || !strings.Contains(err.Error(), "合并单元格") {
		t.Errorf("带合并格的块应报错：%v", err)
	}
	// 正常路径：末尾追加（块在表尾）。
	summary, err := applyOne(f, Op{Type: "clone_rows", Sheet: sheet, Row: 7, BlockRows: 2, Count: 1})
	if err != nil || !strings.Contains(summary, "新增 2 行（第 9–10 行）") {
		t.Fatalf("表尾克隆：%v %s", err, summary)
	}
	if v, _ := f.GetCellValue(sheet, "A9"); v != "7" {
		t.Errorf("表尾副本值：%q", v)
	}
}

// TestSmokeCloneRowsRecalc 实弹：克隆后经 LibreOffice 真重算，清单行金额 = 原值 +
// 两份块 2 的金额，零错误。
func TestSmokeCloneRowsRecalc(t *testing.T) {
	smokeRecalcReady(t)
	path, f := openSampleCopy(t)
	h4, h10 := cloneSampleBlock2(t, f)
	if err := f.Save(); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()
	rep, err := Recalc(path)
	if err != nil || rep.TotalErrors != 0 {
		t.Fatalf("重算：%v errs=%d", err, rep.TotalErrors)
	}
	g, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = g.Close() }()
	got := cellNum(t, g, "综合单价", "H4")
	want := math.Round((h4+2*h10)*100) / 100
	if math.Abs(got-want) > 0.011 {
		t.Fatalf("克隆后续项的清单行金额：得到 %.2f，应为 %.2f（%.2f + 2×%.2f）", got, want, h4, h10)
	}
	audit, err := Audit(path)
	if err != nil {
		t.Fatal(err)
	}
	// 样表未用槽位上的取价公式结果是空串（empty_result，不算问题），其余发现都算。
	for _, fd := range audit.Findings {
		if fd.Kind != "empty_result" {
			t.Errorf("审计发现：%+v", fd)
		}
	}
}
