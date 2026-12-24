package longdocs

import (
	"reflect"
	"testing"

	"gaea-sidecar/internal/docmd"
)

// 太化南厂基坑支护工艺专项方案（2026-12-24 实测册，9 章 12 图）经 longdoc_verify
// layout 的逐页墨覆盖实测值（整页面积分母，%）。标书缺省模板 38 页 / 技术方案
// （正式）模板 30 页。
var sparseInkBid = []float64{5.8, 7.9, 2.8, 4.7, 6.7, 5.0, 5.9, 4.8, 5.9, 5.6, 1.6, 5.3, 4.6, 3.0, 3.5, 5.3, 5.7, 6.5, 6.5, 5.2, 4.6, 6.2, 5.7, 4.0, 5.7, 5.9, 6.8, 4.8, 6.2, 6.2, 7.3, 0.8, 2.8, 6.9, 5.5, 6.1, 5.5, 2.9}
var sparseInkFormal = []float64{7.6, 5.9, 7.4, 5.7, 4.8, 6.0, 4.9, 4.9, 4.3, 4.6, 3.3, 6.4, 1.1, 7.1, 6.9, 8.0, 1.0, 5.2, 4.9, 5.6, 3.9, 5.7, 7.3, 6.6, 6.8, 7.0, 4.8, 7.8, 9.2, 6.6}

func sparseRows(pcts []float64) []ldvInkRow {
	out := make([]ldvInkRow, len(pcts))
	for i, p := range pcts {
		out[i] = ldvInkRow{Page: i + 1, InkPctPage: p / 100, InkPctOcc: p / 100 * 1.7}
	}
	return out
}

// TestLdvSparsePagesRelativeLine 稀疏页线相对全册正文页中位数：两份真实分布上只报
// 真正不到半页的页；旧口径「<8% 绝对线」在这两份上分别误报 35 页 / 25 页（五号字
// 满页文字的墨覆盖本来就只有 5~7%），这是 2026-12-25 改口径的依据。
func TestLdvSparsePagesRelativeLine(t *testing.T) {
	cases := []struct {
		name string
		pcts []float64
		want []int
	}{
		{"标书缺省模板 38 页", sparseInkBid, []int{11, 32}},
		{"技术方案（正式）30 页", sparseInkFormal, []int{13, 17}},
	}
	for _, c := range cases {
		inks := sparseRows(c.pcts)
		var body []float64
		for _, k := range inks {
			if k.Page > 2 && k.Page < len(inks) && k.InkPctPage >= 0.005 {
				body = append(body, k.InkPctPage)
			}
		}
		limit := ldvSparseLimit(body)
		if limit < 0.025 || limit > 0.031 {
			t.Fatalf("%s: 线应在 2.75%%~2.85%% 一带（中位数 5.5%%/5.7%% 的一半），实得 %.2f%%", c.name, limit*100)
		}
		if got := ldvSparsePages(inks, limit, len(inks), nil); !reflect.DeepEqual(got, c.want) {
			t.Fatalf("%s: 稀疏页应为 %v，实得 %v", c.name, c.want, got)
		}
		old := 0
		for _, k := range inks {
			if k.Page > 2 && k.Page < len(inks) && k.InkPctPage < 0.08 {
				old++
			}
		}
		if old < 20 {
			t.Fatalf("%s: 旧绝对线在该分布上的误报数应 ≥20（改口径的前提），实得 %d", c.name, old)
		}
	}
}

// TestLdvSparsePagesExemptions 豁免面：前 2 页与尾页不报、图面占页 ≥25% 的页不报
// （线条图墨少但版面被占着）、刚好在线上的页不报、空白页（<0.5%）归硬伤不重复报。
func TestLdvSparsePagesExemptions(t *testing.T) {
	inks := []ldvInkRow{
		{Page: 1, InkPctPage: 0.001}, // 封面（豁免）
		{Page: 2, InkPctPage: 0.002}, // 目录（豁免）
		{Page: 3, InkPctPage: 0.004}, // 空白页：硬伤面管，不进稀疏页
		{Page: 4, InkPctPage: 0.020}, // 稀疏
		{Page: 5, InkPctPage: 0.020}, // 稀疏但图面占页 → 豁免
		{Page: 6, InkPctPage: 0.030}, // 刚好在线上 → 不报
		{Page: 7, InkPctPage: 0.010}, // 尾页（豁免）
	}
	exempt := func(page int) bool { return page == 5 }
	if got := ldvSparsePages(inks, 0.03, len(inks), exempt); !reflect.DeepEqual(got, []int{4}) {
		t.Fatalf("豁免后稀疏页应只有第 4 页，实得 %v", got)
	}
}

// TestLdvSparseLimitClamp 线的上下夹：中位数很高（图多的册子）封顶 8%，中位数很低
// （线条图为主的册子）保底 0.5%（再低就和空白页线重合），没有正文页数据给 4%。
func TestLdvSparseLimitClamp(t *testing.T) {
	if got := ldvSparseLimit(nil); got != 0.04 {
		t.Fatalf("无正文页应给 4%%，实得 %v", got)
	}
	if got := ldvSparseLimit([]float64{0.2, 0.22, 0.24}); got != 0.08 {
		t.Fatalf("中位数 22%% 的一半 11%% 应封顶 8%%，实得 %v", got)
	}
	if got := ldvSparseLimit([]float64{0.006, 0.008, 0.009}); got != 0.005 {
		t.Fatalf("中位数 0.8%% 的一半 0.4%% 应保底 0.5%%，实得 %v", got)
	}
	if got := ldvSparseLimit([]float64{0.06, 0.10}); got != 0.04 {
		t.Fatalf("偶数个取两中值平均（8%%）的一半=4%%，实得 %v", got)
	}
}

// TestLdvTocPage 目录页按点线引导符认：跨页的目录尾部（十来条）也算目录页；正文页与
// 数字列右对齐的表格页不算。
func TestLdvTocPage(t *testing.T) {
	tocTail := docmd.PDFPageText{Words: []docmd.PDFWord{
		{Text: "6.4"}, {Text: "基坑明排构造...............................................................23"},
		{Text: "6.5"}, {Text: "管井降水构造.......................................................................24"},
		{Text: "第"}, {Text: "7"}, {Text: "章"}, {Text: "施工工艺与技术要求..............................................................26"},
	}}
	if !ldvTocPage(tocTail) {
		t.Fatal("带点线引导符的目录尾页应判为目录页")
	}
	table := docmd.PDFPageText{Words: []docmd.PDFWord{
		{Text: "序号"}, {Text: "坑号"}, {Text: "1"}, {Text: "2"}, {Text: "3"}, {Text: "XCTMMM-311"},
		{Text: "说明文字里有一个省略号…不算引导符"}, {Text: "9.0"}, {Text: "6.5"},
	}}
	if ldvTocPage(table) {
		t.Fatal("普通表格页不该判为目录页")
	}
}
