package xlsxedit

// recalc_indexmatch_smoke_test.go — 跨表引用按编码定位（INDEX/MATCH）的重算实弹用例。
//
// 2026-12-01 太化南厂 025B 反馈 #9：紧凑布局下清单表 H 列引「综合单价的第几行」靠脚本
// 自算行号，十二轮里错位两次。改成按编码定位就不依赖行号：
//
//	清单!H5    =ROUND(INDEX(综合单价!$H$4:$H$999,MATCH(C5,综合单价!$C$4:$C$999,0)),2)
//	综合单价!I4 =IFERROR(IF(INDEX(清单!$G$4:$G$999,MATCH(C4,清单!$C$4:$C$999,0))="",0,INDEX(清单!$G$4:$G$999,MATCH(C4,清单!$C$4:$C$999,0))),0)
//
// 三件事要真机验：LibreOffice 算得出缓存值；重算审计不把它们误判成自引用（同址误判
// 只发生在公式里出现自身地址——清单!H4 仍走反推公式）；测算簿解析 + 工作簿内对账认这份簿。
// 默认跳过：
//
//	GAEA_SMOKE_RECALC=1 go test ./internal/office/xlsxedit -run TestSmokeRecalcIndexMatch -v

import (
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/workcost"
	"github.com/xuri/excelize/v2"
)

// indexMatchWorkbook 清单 3 条（工程量 10 / 20 / 30），综合单价每组 1 条清单 + 1 块
// （人工 0.1/0.2/0.3 工日 × 300、材料 1/1/2 × 100/50/40）→ 定额金额 130 / 110 / 170。
func indexMatchWorkbook(t *testing.T) string {
	t.Helper()
	f := excelize.NewFile()
	for _, s := range []string{"清单", "综合单价"} {
		if _, err := f.NewSheet(s); err != nil {
			t.Fatal(err)
		}
	}
	if err := f.DeleteSheet("Sheet1"); err != nil {
		t.Fatal(err)
	}
	set := func(sheet, cell string, v any) {
		t.Helper()
		// SetCellValue 把「=…」当文本存（excelize v2.11），公式要走 SetCellFormula。
		if s, ok := v.(string); ok && strings.HasPrefix(s, "=") {
			if err := f.SetCellFormula(sheet, cell, s); err != nil {
				t.Fatal(err)
			}
			return
		}
		if err := f.SetCellValue(sheet, cell, v); err != nil {
			t.Fatal(err)
		}
	}
	cols := []string{"A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"}
	for i, h := range []string{"序号", "分部", "编码", "项目名称", "工序特征", "单位", "工程量", "综合单价", "合价"} {
		set("清单", cols[i]+"3", h)
	}
	for i, h := range []string{"序号", "层级", "编码", "名称", "单位", "工程量", "单价", "金额", "清单工程量", "合价", "人工", "材料", "机械", "备注"} {
		set("综合单价", cols[i]+"3", h)
	}
	items := []struct {
		code, title string
		qty         float64
		labor, mat  float64
		matPrice    float64
	}{{"Q01", "垫层", 10, 0.1, 1, 100}, {"Q02", "围挡", 20, 0.2, 1, 50}, {"Q03", "便道", 30, 0.3, 2, 40}}
	for i, it := range items {
		billRow := strconv.Itoa(4 + i) // 清单表行号 4/5/6
		head := strconv.Itoa(4 + 4*i)  // 综合单价清单行 4/8/12
		q, d1, d2 := strconv.Itoa(4+4*i+1), strconv.Itoa(4+4*i+2), strconv.Itoa(4+4*i+3)
		set("清单", "C"+billRow, it.code)
		set("清单", "D"+billRow, it.title)
		set("清单", "F"+billRow, "m3")
		set("清单", "G"+billRow, it.qty)
		if i == 0 {
			// 第 4 行与综合单价首组清单行同址：仍走反推公式（公式里出现自身地址会被审计判自引用）。
			set("清单", "H4", "=IF(综合单价!I4=0,0,ROUND(综合单价!J4/综合单价!I4,2))")
		} else {
			set("清单", "H"+billRow, "=ROUND(INDEX(综合单价!$H$4:$H$999,MATCH(C"+billRow+",综合单价!$C$4:$C$999,0)),2)")
		}
		set("清单", "I"+billRow, "=ROUND(G"+billRow+"*H"+billRow+",2)")

		set("综合单价", "B"+head, "清单")
		set("综合单价", "C"+head, it.code)
		set("综合单价", "D"+head, it.title)
		set("综合单价", "E"+head, "m3")
		set("综合单价", "F"+head, 1)
		set("综合单价", "H"+head, "=ROUND(F"+q+"*SUM(H"+d1+":H"+d2+"),2)")
		set("综合单价", "I"+head, "=IFERROR(IF(INDEX(清单!$G$4:$G$999,MATCH(C"+head+",清单!$C$4:$C$999,0))=\"\",0,"+
			"INDEX(清单!$G$4:$G$999,MATCH(C"+head+",清单!$C$4:$C$999,0))),0)")
		set("综合单价", "J"+head, "=ROUND(H"+head+"*I"+head+",2)")
		set("综合单价", "G"+head, "=ROUND(H"+head+"/F"+head+",2)")
		set("综合单价", "K"+head, "=ROUND(F"+q+"*SUMIF(B"+d1+":B"+d2+",\"人工\",H"+d1+":H"+d2+"),2)")
		set("综合单价", "L"+head, "=ROUND(F"+q+"*(SUMIF(B"+d1+":B"+d2+",\"材料\",H"+d1+":H"+d2+")+SUMIF(B"+d1+":B"+d2+",\"外委\",H"+d1+":H"+d2+")),2)")
		set("综合单价", "M"+head, "=ROUND(F"+q+"*SUMIF(B"+d1+":B"+d2+",\"机械\",H"+d1+":H"+d2+"),2)")

		set("综合单价", "B"+q, "定额")
		set("综合单价", "C"+q, "D-A"+strconv.Itoa(i+1))
		set("综合单价", "D"+q, it.title+"浇筑")
		set("综合单价", "E"+q, "m3")
		set("综合单价", "F"+q, 1)
		set("综合单价", "H"+q, "=ROUND(SUM(H"+d1+":H"+d2+"),2)")
		set("综合单价", "G"+q, "=ROUND(H"+q+"/F"+q+",2)")
		set("综合单价", "B"+d1, "人工")
		set("综合单价", "C"+d1, "L01")
		set("综合单价", "F"+d1, it.labor)
		set("综合单价", "G"+d1, 300)
		set("综合单价", "H"+d1, "=ROUND(F"+d1+"*G"+d1+",2)")
		set("综合单价", "B"+d2, "材料")
		set("综合单价", "C"+d2, "C20")
		set("综合单价", "F"+d2, it.mat)
		set("综合单价", "G"+d2, it.matPrice)
		set("综合单价", "H"+d2, "=ROUND(F"+d2+"*G"+d2+",2)")
	}
	path := filepath.Join(t.TempDir(), "indexmatch.xlsx")
	if err := f.SaveAs(path); err != nil {
		t.Fatal(err)
	}
	if err := f.Close(); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestSmokeRecalcIndexMatch(t *testing.T) {
	smokeRecalcReady(t)
	path := indexMatchWorkbook(t)
	rep, err := Recalc(path)
	if err != nil {
		t.Fatalf("重算失败：%v", err)
	}
	if rep.Status != "success" {
		t.Fatalf("重算回执不符：%+v", rep)
	}
	f, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct{ sheet, cell, want string }{
		{"综合单价", "I4", "10"}, {"综合单价", "I8", "20"}, {"综合单价", "I12", "30"},
		{"综合单价", "H4", "130"}, {"综合单价", "H8", "110"}, {"综合单价", "H12", "170"},
		{"综合单价", "J4", "1300"}, {"综合单价", "J8", "2200"}, {"综合单价", "J12", "5100"},
		{"清单", "H4", "130"}, {"清单", "H5", "110"}, {"清单", "H6", "170"},
		{"清单", "I4", "1300"}, {"清单", "I5", "2200"}, {"清单", "I6", "5100"},
	} {
		if got, _ := f.GetCellValue(tc.sheet, tc.cell); got != tc.want {
			t.Errorf("%s!%s 缓存值 = %q，期望 %q（按编码定位的跨表引用没算对）", tc.sheet, tc.cell, got, tc.want)
		}
	}
	_ = f.Close()
	audit, err := Audit(path)
	if err != nil || len(audit.Findings) != 0 {
		t.Fatalf("按编码定位的跨表引用不该被审计判成自引用或缺缓存：err=%v findings=%+v", err, audit.Findings)
	}
	// 测算簿解析 + 工作簿内对账认这份簿：工程量从清单表读到，金额链逐级复算一致。
	b, err := workcost.ParseProjectWorkbook(path)
	if err != nil {
		t.Fatalf("解析失败：%v", err)
	}
	if len(b.Items) != 3 || b.Items[1].Code != "Q02" || b.Items[1].Quantity != 20 || b.Items[2].Quantity != 30 {
		t.Fatalf("三条清单与工程量应从清单表读到：%+v", b.Items)
	}
	if issues := workcost.WorkbookRecon(b); len(issues) != 0 {
		t.Fatalf("工作簿内对账应全平：%+v", issues)
	}
}
