package longdocs

// layout_aggregate_test.go — 2026-12-27 回执聚合批（实测反馈 fbmy5fk230-0）：
// layout 门对「同一条规则的大量同类硬伤」不再逐条刷屏——空白页 99 页曾逐条 fail、
// 「验证未通过」段还原样重复，回执约 15KB。钉四件事：
//
//   - 大量同类硬伤聚合成一行（×N + 页码列表截 10 + 数值范围），明细全量落
//     detail_file；
//   - 「验证未通过」段只给规则级计数，不再重复逐条内容；
//   - 少量（≤10 条）不折叠，每条的位置与数值仍逐条可见；
//   - 不同规则各成一行，汇总段分规则计数。
//
// 夹具：手写最小合法 PDF（页对象+空内容流=空白页；Helvetica 长文本行=词 bbox
// 超页宽）——不依赖 LibreOffice/python，poppler 三件套缺席时按既有约定 skip。

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// ldvWriteLayoutPDF 手写最小合法 PDF：每个元素一页；空串=纯空白页（内容流无
// 绘制指令），非空串=内容流原文（文本页需带 /Resources 字体引用）。此前空白页
// 夹具走 create_docx.py+LibreOffice 双分页断（TestLongdocVerifyLayoutBlankPage），
// 本文件用手写 PDF 让聚合行为不依赖重型渲染链。
func ldvWriteLayoutPDF(t *testing.T, path string, pageContents []string) {
	t.Helper()
	objs := make([]string, 1) // 下标 0 占位；objs[i] 是对象 i 的 body
	kids := make([]string, 0, len(pageContents))
	fontID := 3
	pageFirst := 4
	for i := range pageContents {
		kids = append(kids, fmt.Sprintf("%d 0 R", pageFirst+i*2))
	}
	objs = append(objs,
		"<< /Type /Catalog /Pages 2 0 R >>",
		fmt.Sprintf("<< /Type /Pages /Kids [%s] /Count %d >>", strings.Join(kids, " "), len(pageContents)),
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	)
	for i, content := range pageContents {
		pid := pageFirst + i*2
		cid := pid + 1
		res := ""
		if content != "" {
			res = fmt.Sprintf(" /Resources << /Font << /F1 %d 0 R >> >>", fontID)
		}
		objs = append(objs, fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842]%s /Contents %d 0 R >>", res, cid))
		if content == "" {
			content = "0 0 0 RG 0 w" // 无绘制指令的合法内容流=空白页
		}
		objs = append(objs, fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(content), content))
	}
	var out bytes.Buffer
	out.WriteString("%PDF-1.4\n")
	offsets := make([]int, len(objs))
	for i := 1; i < len(objs); i++ {
		offsets[i] = out.Len()
		fmt.Fprintf(&out, "%d 0 obj\n%s\nendobj\n", i, objs[i])
	}
	xrefAt := out.Len()
	fmt.Fprintf(&out, "xref\n0 %d\n", len(objs))
	out.WriteString("0000000000 65535 f \n")
	for i := 1; i < len(objs); i++ {
		fmt.Fprintf(&out, "%010d 00000 n \n", offsets[i])
	}
	fmt.Fprintf(&out, "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(objs), xrefAt)
	if err := os.WriteFile(path, out.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
}

// ldvSkipIfRenderChainMissing 渲染链缺席的既有 skip 约定（照
// TestLongdocVerifyLayoutBlankPage）。
func ldvSkipIfRenderChainMissing(t *testing.T, out string, err error) {
	t.Helper()
	if err != nil {
		if strings.Contains(err.Error(), "未找到") || strings.Contains(err.Error(), "不可用") {
			t.Skipf("poppler 工具缺席：%v", err)
		}
		t.Fatal(err)
	}
	if strings.Contains(out, "版面机检未执行") {
		t.Skipf("poppler 工具缺席：%s", out)
	}
}

// TestLdvLayoutBlankPagesAggregated 50 个空白页聚合成一行：×50 + 页码列表截 10
// +「…等 50 处」；「验证未通过」段只给「空白页 50 处」不再逐条重复；逐条明细
// 全量落 detail_file（相对路径按 workspace 锚解析）。
func TestLdvLayoutBlankPagesAggregated(t *testing.T) {
	dir := t.TempDir()
	pdf := filepath.Join(dir, "blank50.pdf")
	ldvWriteLayoutPDF(t, pdf, make([]string, 50)) // 50 页全空白
	detailRel := "方案/交互文件/layout明细.txt"
	out, err := ldvRun(t, `{"action":"layout","docx":`+ldvJSON(pdf)+`,"workspace":`+ldvJSON(dir)+`,"detail_file":`+ldvJSON(detailRel)+`}`)
	ldvSkipIfRenderChainMissing(t, out, err)
	detailBytes, derr := os.ReadFile(filepath.Join(dir, filepath.FromSlash(detailRel)))
	// 字节数对比先记（变异检查撤修复时这里照样出数）。
	t.Logf("聚合后回执 %d 字节；明细文件 %d 字节", len(out), len(detailBytes))
	if derr != nil {
		t.Fatalf("detail_file（相对路径+workspace 锚）应落盘：%v\n%s", derr, out)
	}
	// 空白页只出现在四处：聚合行的前缀与原话说明（同一行）、门说明、汇总计数——
	// 旧逐条形态是每页一处（50 页=50 行×2 处+汇总重复 50 处）。
	if n := strings.Count(out, "空白页"); n != 4 {
		t.Fatalf("空白页应只出现在聚合行（前缀+原话）、门说明与汇总计数，实得 %d 处：\n%s", n, out)
	}
	if !strings.Contains(out, "空白页 ×50") {
		t.Fatalf("应给出聚合计数 ×50：\n%s", out)
	}
	if !strings.Contains(out, "…等 50 处") {
		t.Fatalf("页码列表截 10 后应写「…等 50 处」：\n%s", out)
	}
	if !strings.Contains(out, "空白页 50 处") {
		t.Fatalf("未通过汇总应只给规则级计数「空白页 50 处」：\n%s", out)
	}
	// 逐条明细不重复进回执：旧形态每条硬伤都带「墨覆盖 x.xx%（<0.5%）」，聚合后
	// 只剩聚合行的数值范围一处。
	if n := strings.Count(out, "<0.5%"); n != 1 {
		t.Fatalf("逐条明细不应重复进回执（<0.5%% 标注应只出现 1 次），实得 %d 次：\n%s", n, out)
	}
	if !strings.Contains(out, "逐条明细已落文件") {
		t.Fatalf("回执应给明细文件路径：\n%s", out)
	}
	// 明细文件里 50 条逐条俱全（信息没丢，只是挪了地方）。
	if n := strings.Count(string(detailBytes), "墨覆盖"); n < 50 {
		t.Fatalf("明细文件应有 50 条逐条空白页记录，实得 %d 条：\n%s", n, detailBytes)
	}
	if len(out) >= len(detailBytes) {
		t.Fatalf("聚合后回执应显著小于逐条明细（回执 %d / 明细 %d 字节）：\n%s", len(out), len(detailBytes), out)
	}
}

// TestLdvLayoutFewFindingsStayItemized 负例：少量发现不折叠——3 个空白页每条的
// 页码与数值仍在回执里直接可见；不同规则（文本越界）各成一行，汇总分规则计数。
func TestLdvLayoutFewFindingsStayItemized(t *testing.T) {
	dir := t.TempDir()
	pdf := filepath.Join(dir, "few.pdf")
	overflow := fmt.Sprintf("BT /F1 12 Tf 100 700 Td (%s) Tj ET", strings.Repeat("M", 120)) // 词 bbox 超页宽
	ldvWriteLayoutPDF(t, pdf, []string{"", "", overflow, ""})
	out, err := ldvRun(t, `{"action":"layout","docx":`+ldvJSON(pdf)+`}`)
	ldvSkipIfRenderChainMissing(t, out, err)
	// 空白页聚合行全列三处位置（≤10 条不截断、每条带各自数值）。
	var blankLine string
	for _, ln := range strings.Split(out, "\n") {
		if strings.Contains(ln, "空白页 ×3") {
			blankLine = ln
			break
		}
	}
	if blankLine == "" {
		t.Fatalf("应有空白页 ×3 聚合行：\n%s", out)
	}
	for _, want := range []string{"第 1 页墨覆盖", "第 2 页墨覆盖", "第 4 页墨覆盖"} {
		if !strings.Contains(blankLine, want) {
			t.Fatalf("少量空白页应逐条可见 %q，聚合行=%q：\n%s", want, blankLine, out)
		}
	}
	// 不同规则分行：文本越界单独一行（不与空白页合并）。
	var overflowLine string
	for _, ln := range strings.Split(out, "\n") {
		if strings.Contains(ln, "文本越界 ×") {
			overflowLine = ln
			break
		}
	}
	if overflowLine == "" || !strings.Contains(overflowLine, "第 3 页") {
		t.Fatalf("文本越界应单独成行并点名第 3 页，实得 %q：\n%s", overflowLine, out)
	}
	// 汇总段分规则计数，不逐条重复（✗ 行=两条规则行+一条汇总头）。
	if !strings.Contains(out, "空白页 3 处") || !strings.Contains(out, "文本越界") {
		t.Fatalf("汇总应分规则计数：\n%s", out)
	}
	if n := strings.Count(out, "✗"); n != 3 {
		t.Fatalf("✗ 行应恰为 两条规则行+一条汇总头，实得 %d：\n%s", n, out)
	}
}

// TestLdvLayoutDetailFileNeedsAnchor detail_file 相对路径推不出工作区锚时不落盘、
// 不落启动根，回执如实注明（与 longdoc_build output_path 的写口径同源）。
func TestLdvLayoutDetailFileNeedsAnchor(t *testing.T) {
	dir := t.TempDir()
	pdf := filepath.Join(dir, "one.pdf")
	ldvWriteLayoutPDF(t, pdf, []string{""})
	out, err := ldvRun(t, `{"action":"layout","docx":`+ldvJSON(pdf)+`,"detail_file":"明细/layout.txt"}`)
	ldvSkipIfRenderChainMissing(t, out, err)
	if !strings.Contains(out, "detail_file 解析失败") {
		t.Fatalf("推不出锚应如实注明不落盘：\n%s", out)
	}
	if strings.Contains(out, "逐条明细已落文件") {
		t.Fatalf("没落盘不得给落盘路径：\n%s", out)
	}
}
