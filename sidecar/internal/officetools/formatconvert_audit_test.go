// formatconvert_audit_test.go — 2026-12-27 审计 #1/#2 回归：format_convert 页码
// 溯源恒判第 1 页（PdfTextLayer 的文本以 \n 拼接，却被按 \f 切页 → sources.json
// 每张图 page 恒 1，且无文字页被滤掉页号错位）与回执把 sourcesNote 拼两遍。
//
// 端到端用例用最小手写两页 PDF + 本机 pdftotext（docmd.PDFPageTexts 同链路）；
// 本机缺 pdftotext 时跳过并说明。转换链一律打桩（单测不得真调 WPS/OCR）。
package officetools

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/docmd"
)

// writeTwoPagePDF 手写最小两页 PDF（标准 14 字体 Helvetica，ASCII 文本可被
// pdftotext 抽出；xref 偏移按字节实算）。
func writeTwoPagePDF(t *testing.T, page1, page2 string) string {
	t.Helper()
	content := func(text string) string {
		s := "BT /F1 12 Tf 72 720 Td (" + text + ") Tj ET"
		return fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(s), s)
	}
	objects := []string{
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>",
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		content(page1),
		content(page2),
	}
	var buf bytes.Buffer
	buf.WriteString("%PDF-1.4\n")
	offs := make([]int, len(objects)+1)
	for i, body := range objects {
		offs[i+1] = buf.Len()
		fmt.Fprintf(&buf, "%d 0 obj\n%s\nendobj\n", i+1, body)
	}
	xref := buf.Len()
	fmt.Fprintf(&buf, "xref\n0 %d\n0000000000 65535 f \n", len(objects)+1)
	for i := 1; i <= len(objects); i++ {
		fmt.Fprintf(&buf, "%010d 00000 n \n", offs[i])
	}
	fmt.Fprintf(&buf, "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(objects)+1, xref)
	p := filepath.Join(t.TempDir(), "two-page.pdf")
	if err := os.WriteFile(p, buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// stubFCConvert 把转 Markdown 的转换 seam 换成桩：返回带一张 data URI 图的 md
//（外置后 sources.json 才有原料），页数 2。
func stubFCConvert(t *testing.T) {
	t.Helper()
	orig := convertPreservingImagesReport
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		md := "# 源文档标题\n\n" +
			"![供水系统图](data:image/png;base64," + base64.StdEncoding.EncodeToString(tinyPNG(2, 2)) + ")\n\n" +
			"WaterSupplyLayoutPlanBetaGamma 给水系统布置语境\n"
		return md, 2, false, 1, nil, nil
	}
	t.Cleanup(func() { convertPreservingImagesReport = orig })
}

// 审计 1+2：第二页语境的图必须溯源到 page=2；回执「溯源清单」只出现一次。
func TestAuditFCPageProvenanceE2E(t *testing.T) {
	pdf := writeTwoPagePDF(t,
		"Intro overview text for the first page area",
		"WaterSupplyLayoutPlanBetaGamma context notes")
	if _, err := docmd.PDFPageTexts(pdf); err != nil {
		t.Skipf("本机 pdftotext 不可用（poppler 套件），端到端页码溯源用例跳过: %v", err)
	}
	stubFCConvert(t)
	outDir := t.TempDir()
	out := filepath.Join(outDir, "book.md")
	tool := NewFormatConvertTool("")
	args, err := json.Marshal(map[string]any{"path": pdf, "output": out, "preserve_images": true})
	if err != nil {
		t.Fatal(err)
	}
	res, err := tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	// 审计 2：sourcesNote 只拼一遍。
	if n := strings.Count(res, "溯源清单"); n != 1 {
		t.Fatalf("回执「溯源清单」应只出现一次，得到 %d 次:\n%s", n, res)
	}
	if !strings.Contains(res, "页码匹配 1/1") {
		t.Fatalf("回执应报页码匹配 1/1:\n%s", res)
	}
	// 审计 1：第二页语境的图 page 必须是 2（1-based），不是恒 1。
	raw, err := os.ReadFile(filepath.Join(outDir, "book-assets", "sources.json"))
	if err != nil {
		t.Fatalf("sources.json 应落盘: %v\n%s", err, res)
	}
	var rows []struct {
		File    string `json:"file"`
		Page    *int   `json:"page"`
		Context string `json:"context"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil {
		t.Fatalf("sources.json 解析失败: %v\n%s", err, raw)
	}
	if len(rows) != 1 || rows[0].Page == nil || *rows[0].Page != 2 {
		t.Fatalf("第二页语境的图应溯源到 page=2，得到 %+v\n回执:\n%s", rows, res)
	}
}

// 审计 1（纯函数层）：两页文本，第二页语境的图必须得 page=2；匹配不上的如实
// 留 null，不编页码。
func TestAuditFCSourceRowsTwoPages(t *testing.T) {
	longToken := strings.Repeat("页码溯源匹配测试", 3) // 24 字，恰好过 minMatchScore
	pages := []string{
		"第一页 总体概述文字",
		"第二页 " + longToken + " 供水系统",
	}
	refs := []docmd.ImageRef{
		{File: "aaa.png", Context: "语境 " + longToken},
		{File: "bbb.png", Context: "毫无关联的文本片段"},
	}
	rows, matched := fcSourceRows(refs, pages)
	if len(rows) != 2 || matched != 1 {
		t.Fatalf("应 2 行、命中 1，得到 matched=%d rows=%+v", matched, rows)
	}
	if rows[0].Page == nil || *rows[0].Page != 2 {
		t.Fatalf("第二页语境的图应得 page=2，得到 %+v", rows[0])
	}
	if rows[1].Page != nil {
		t.Fatalf("匹配不上的图应留 null，得到 %d", *rows[1].Page)
	}
}

// 审计 1（如实路径）：pdftotext 缺失/失败时 sources.json 照落但 page 全 null，
// 回执写明「页码溯源不可用」，不假装成功。
func TestAuditFCPageProvenanceUnavailable(t *testing.T) {
	pdf := writeTwoPagePDF(t, "a page", "b page")
	stubFCConvert(t)
	origLookup := fcPDFPageTexts
	fcPDFPageTexts = func(string) ([]string, error) {
		return nil, fmt.Errorf("未找到 pdftotext（poppler 套件，与 pdftoppm 同目录）")
	}
	t.Cleanup(func() { fcPDFPageTexts = origLookup })
	outDir := t.TempDir()
	out := filepath.Join(outDir, "book.md")
	tool := NewFormatConvertTool("")
	args, err := json.Marshal(map[string]any{"path": pdf, "output": out, "preserve_images": true})
	if err != nil {
		t.Fatal(err)
	}
	res, err := tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !strings.Contains(res, "页码溯源不可用") || !strings.Contains(res, "pdftotext") {
		t.Fatalf("回执应如实写明页码溯源不可用:\n%s", res)
	}
	if strings.Contains(res, "页码匹配") {
		t.Fatalf("溯源不可用时报「页码匹配」是假成功:\n%s", res)
	}
	raw, err := os.ReadFile(filepath.Join(outDir, "book-assets", "sources.json"))
	if err != nil {
		t.Fatalf("sources.json 应照落（页码留空）: %v", err)
	}
	var rows []struct {
		Page *int `json:"page"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil {
		t.Fatalf("sources.json 解析失败: %v", err)
	}
	if len(rows) != 1 || rows[0].Page != nil {
		t.Fatalf("页码应全 null，得到 %+v", rows)
	}
}
