package docmd

// pdftext_exec_test.go — poppler 文本/查询四口的超时与树杀回归（2026-12-26
// 审计 p11 #5）：PDFPageTexts / PDFImagesInfo / PDFTextBBoxes / PDFPageCount
// 此前是裸 exec.Command——无 ctx 无超时（坏 PDF 一次挂死工具调用）、无
// HideWindow（GUI 下闪窗）。现统一走 runPopplerTracked：把查找 seam 堵到挂死
// 的 .bat 上，验证调用在短超时内报超时返回而不是永远挂起（挂死替身是
// cmd.exe→ping 两级，cmd.Wait 解阻塞本身要求树杀生效——只杀 cmd.exe 时 ping
// 握着继承管道，Wait 永不返回）。

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func writeHangingBat(t *testing.T, dir string) string {
	t.Helper()
	bat := filepath.Join(dir, "hang.bat")
	if err := os.WriteFile(bat, []byte("@echo off\r\nping -n 60 127.0.0.1 > nul\r\n"), 0o644); err != nil {
		t.Fatalf("写脚本失败: %v", err)
	}
	return bat
}

func stubPopplerLookups(t *testing.T, path string) {
	t.Helper()
	oldText, oldImages, oldInfo := pdftotextLookup, pdfimagesLookup, pdfinfoLookup
	pdftotextLookup = func() string { return path }
	pdfimagesLookup = func() string { return path }
	pdfinfoLookup = func() string { return path }
	t.Cleanup(func() { pdftotextLookup, pdfimagesLookup, pdfinfoLookup = oldText, oldImages, oldInfo })
}

func TestPopplerExecTimeout(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("替身是 Windows 批处理脚本")
	}
	dir := t.TempDir()
	bat := writeHangingBat(t, dir)
	pdf := filepath.Join(dir, "bad.pdf")
	_ = os.WriteFile(pdf, []byte("%PDF-"), 0o644)
	stubPopplerLookups(t, bat)

	old := popplerExecTimeout
	popplerExecTimeout = 2 * time.Second
	t.Cleanup(func() { popplerExecTimeout = old })

	start := time.Now()
	if _, err := PDFPageTexts(pdf); err == nil || !strings.Contains(err.Error(), "超时") {
		t.Fatalf("PDFPageTexts 应报超时，得到 %v", err)
	}
	if _, err := PDFImagesInfo(pdf); err == nil || !strings.Contains(err.Error(), "超时") {
		t.Fatalf("PDFImagesInfo 应报超时，得到 %v", err)
	}
	if _, err := PDFTextBBoxes(pdf); err == nil || !strings.Contains(err.Error(), "超时") {
		t.Fatalf("PDFTextBBoxes 应报超时，得到 %v", err)
	}
	if _, err := PDFPageCount(pdf); err == nil || !strings.Contains(err.Error(), "超时") {
		t.Fatalf("PDFPageCount 应报超时，得到 %v", err)
	}
	// 四口各 2 秒超时；若树杀未生效，cmd.Wait 会被孙进程的管道挂住、整个测试超时。
	if took := time.Since(start); took > 20*time.Second {
		t.Fatalf("四口应在短超时内返回，实耗 %v", took)
	}
}

func TestPopplerExecCapturesOutput(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("替身是 Windows 批处理脚本")
	}
	dir := t.TempDir()
	bat := filepath.Join(dir, "echo.bat")
	if err := os.WriteFile(bat, []byte("@echo page1\r\n"), 0o644); err != nil {
		t.Fatalf("写脚本失败: %v", err)
	}
	pdf := filepath.Join(dir, "ok.pdf")
	_ = os.WriteFile(pdf, []byte("%PDF-"), 0o644)
	defer func(l func() string) { pdftotextLookup = l }(pdftotextLookup)
	pdftotextLookup = func() string { return bat }

	pages, err := PDFPageTexts(pdf)
	if err != nil || len(pages) != 1 {
		t.Fatalf("应抽出 1 页文本，得到 %v（err=%v）", pages, err)
	}
	if !strings.Contains(pages[0], "page1") {
		t.Fatalf("输出捕获内容不对: %q", pages[0])
	}
}
