package docmd

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// pdf_poppler_fallback_test.go — 文字层第二读法（2026-12-27 四板块自测批 B4）：自写提取
// 读空 / 读成乱码的 PDF 先让 pdftotext 读，读到干净文字层就不再落 WPS 在线 OCR 与本地
// OCR。真实件对照（不入库）：丰宁 427 页 / 12.5 MB 文字型 PDF，自写读空 0.28 秒，
// pdftotext 整本 1.93 秒出 58 万字、零替换字符；此前 20 页走 WPS 在线 OCR 78.6 秒。

// buildHexTextPDF 自写提取读空的文字型 PDF 替身：两页，正文是十六进制字形串（<…> Tj）
// ——Word / LibreOffice / WPS 导出的常态（自写只认 (…)Tj 与 […]TJ）。
func buildHexTextPDF(t testing.TB) string {
	t.Helper()
	var sb strings.Builder
	sb.WriteString("%PDF-1.4\n")
	for i := 0; i < 2; i++ {
		body := fmt.Sprintf("BT /F1 12 Tf 72 %d Td <00120034005600070056%.4X> Tj ET\n", 700-i*12, i)
		fmt.Fprintf(&sb, "/Type /Page\n<< /Length %d >>\nstream\n%sendstream\nendobj\n", len(body), body)
	}
	sb.WriteString("%%EOF\n")
	path := filepath.Join(t.TempDir(), "hex-text.pdf")
	if err := os.WriteFile(path, []byte(sb.String()), 0o644); err != nil {
		t.Fatalf("write pdf: %v", err)
	}
	return path
}

// stubPdftotext 把 pdftotext 查找 seam 指到替身：原样往 stdout 写给定文本（页间 \f），
// 并把每次收到的参数追加到返回的日志文件。替身是 .bat 包一层 node（要写 \f 与 UTF-8）。
func stubPdftotext(t *testing.T, stdout string) (logFile string) {
	t.Helper()
	if runtime.GOOS != "windows" {
		t.Skip("替身是 Windows 批处理脚本")
	}
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("找不到 node，搭不了替身")
	}
	dir := t.TempDir()
	logFile = filepath.Join(dir, "calls.log")
	text, _ := json.Marshal(stdout)
	log, _ := json.Marshal(logFile)
	js := filepath.Join(dir, "fake-pdftotext.js")
	src := "const fs = require('fs');\nfs.appendFileSync(" + string(log) + ", process.argv.slice(2).join(' ') + '\\n');\nprocess.stdout.write(" + string(text) + ");\n"
	if err := os.WriteFile(js, []byte(src), 0o644); err != nil {
		t.Fatal(err)
	}
	bat := filepath.Join(dir, "pdftotext.bat")
	if err := os.WriteFile(bat, []byte("@echo off\r\n\""+node+"\" \""+js+"\" %*\r\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	orig := pdftotextLookup
	pdftotextLookup = func() string { return bat }
	t.Cleanup(func() { pdftotextLookup = orig })
	return logFile
}

func lastPopplerCall(t *testing.T, logFile string) string {
	t.Helper()
	raw, err := os.ReadFile(logFile)
	if err != nil {
		t.Fatalf("替身没被调用: %v", err)
	}
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	return lines[len(lines)-1]
}

// TestPdfToMarkdownPopplerTextLayerInsteadOfOCR：检索索引 / 预览那条快速通道（不优先
// WPS）读空后由 pdftotext 接住；页范围只交给它读那些页；读成乱码的同样先重读。
func TestPdfToMarkdownPopplerTextLayerInsteadOfOCR(t *testing.T) {
	pdf := buildHexTextPDF(t)
	const clean = "第一章 总则\n\f\n第二章 范围\n\f"
	forbidOCR(t) // 本地 OCR 也堵死：第二读法没接住的话只能报错

	// 量具有牙：没有 pdftotext 时这份替身自写读不出干净文字，落兜底——结果不可能是
	// 替身的干净正文。
	orig := pdftotextLookup
	pdftotextLookup = func() string { return "" }
	md, _, _, _ := pdfToMarkdownLimitImages(pdf, "", 0, nil, false, false)
	pdftotextLookup = orig
	if md == "第一章 总则\n第二章 范围" {
		t.Fatalf("没有 pdftotext 时不该拿到替身正文（夹具失效）: %q", md)
	}

	logFile := stubPdftotext(t, clean)
	md, total, truncated, err := pdfToMarkdownLimitImages(pdf, "", 0, nil, false, false)
	if err != nil || md != "第一章 总则\n第二章 范围" || total != 2 || truncated {
		t.Fatalf("读空后应由 pdftotext 接住：md=%q total=%d truncated=%v err=%v", md, total, truncated, err)
	}
	if _, _, _, err := pdfToMarkdownLimitImages(pdf, "2", 0, nil, false, false); err != nil {
		t.Fatalf("页范围 2：err=%v", err)
	}
	if call := lastPopplerCall(t, logFile); !strings.Contains(call, "-f 2 -l 2") {
		t.Fatalf("页范围应只交给 pdftotext 读第 2 页，收到参数 %q", call)
	}

	// 自写读成乱码的件（子集字体字形号硬解）：同样先让 pdftotext 重读，而不是落 OCR。
	stubPdftotext(t, clean)
	md, _, _, err = pdfToMarkdownLimitImages(buildGarbledPDF(t, false), "", 0, nil, false, false)
	if err != nil || md != "第一章 总则\n第二章 范围" {
		t.Fatalf("乱码件应由 pdftotext 重读接住：md=%q err=%v", md, err)
	}
}

// TestPdfToMarkdownPopplerThenWPSNotOnlineOCR：format_convert 口径（WPS 优先）——文字型
// PDF 读空后先经 pdftotext 确认有干净文字层，再按拍板先交 WPS 文字型引擎（表格是真
// 表格）；WPS 没成就直接用这层文字，不再按「提取不到文字」送去 WPS 在线 OCR（按页计费）。
func TestPdfToMarkdownPopplerThenWPSNotOnlineOCR(t *testing.T) {
	pdf := buildHexTextPDF(t)
	const clean = "第一章 总则\n\f\n第二章 范围\n\f"
	forbidOCR(t)

	stubPdftotext(t, clean)
	s := stubWpsBoth(t, "", "") // 两条通路都报失败
	md, _, _, err := pdfToMarkdownLimitImages(pdf, "", 0, nil, false, true)
	if err != nil || md != "第一章 总则\n第二章 范围" {
		t.Fatalf("WPS 文字型没成应直接用 pdftotext 文字层：md=%q err=%v", md, err)
	}
	if !*s.text || *s.scanned {
		t.Fatalf("应试过 WPS 文字型、且不该调在线 OCR：text=%v scanned=%v", *s.text, *s.scanned)
	}

	stubPdftotext(t, clean)
	s2 := stubWpsBoth(t, "| 表头 |\n| --- |\n| 数据 |\n", "")
	md, _, _, err = pdfToMarkdownLimitImages(pdf, "", 0, nil, false, true)
	if err != nil || md != "| 表头 |\n| --- |\n| 数据 |\n" || !*s2.text || *s2.scanned {
		t.Fatalf("WPS 文字型成了按拍板先用它：md=%q err=%v text=%v scanned=%v", md, err, *s2.text, *s2.scanned)
	}
}

// TestPdfTextLayerPopplerFallback：内容对账 / file_search 那条纯文字通道同样受益——
// 十六进制字形串的文字型 PDF 此前直接报「没有可用的文字层」。
func TestPdfTextLayerPopplerFallback(t *testing.T) {
	pdf := buildHexTextPDF(t)
	stubPdftotext(t, "第一章 总则\n\f\n第二章 范围\n\f")
	text, total, err := PdfTextLayer(pdf, 0)
	if err != nil || text != "第一章 总则\n第二章 范围" || total != 2 {
		t.Fatalf("PdfTextLayer 应经 pdftotext 读到文字层：text=%q total=%d err=%v", text, total, err)
	}

	// 对照：没有 pdftotext 仍如实报没有文字层，不编造。
	orig := pdftotextLookup
	pdftotextLookup = func() string { return "" }
	t.Cleanup(func() { pdftotextLookup = orig })
	if _, _, err := PdfTextLayer(pdf, 0); err == nil || !strings.Contains(err.Error(), "没有可用的文字层") {
		t.Fatalf("没有 pdftotext 时应如实报没有文字层：%v", err)
	}
}
