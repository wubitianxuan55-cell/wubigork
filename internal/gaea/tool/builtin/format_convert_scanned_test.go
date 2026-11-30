package builtin

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/docmd"
)

// 2026-11-30 太化南厂实弹：68 页扫描件 format_convert to=md 回了 7MB 原始字节并报
// ok；模型加 scanned=true 重试照样（参数当时对转 md 不生效）。下面两条钉住入口。

// TestFormatConvertScannedForcesScannedRoute to=md 带 scanned=true 走强制扫描件
// 路线（WPS 在线 OCR → 本地 OCR），不再经自动判断。
func TestFormatConvertScannedForcesScannedRoute(t *testing.T) {
	pdf := filepath.Join(t.TempDir(), "scan.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	origScan, origAuto := convertScannedPDF, convertPreservingImagesReport
	t.Cleanup(func() { convertScannedPDF, convertPreservingImagesReport = origScan, origAuto })
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		t.Error("scanned=true 不应再走自动判断路线")
		return "", 0, false, 0, nil, errors.New("自动判断路线不该跑")
	}
	called, gotKeep := false, false
	convertScannedPDF = func(_, _ string, _ int, keepImages bool) (string, int, bool, int, error) {
		called, gotKeep = true, keepImages
		return "在线识别正文", 68, false, 0, nil
	}

	args, err := json.Marshal(map[string]any{"path": pdf, "to": "md", "scanned": "true"})
	if err != nil {
		t.Fatal(err)
	}
	res, err := (formatConvert{}).Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !called || !gotKeep {
		t.Fatalf("应走强制扫描件路线并保留图片交调用方处理：called=%v keep=%v", called, gotKeep)
	}
	if !strings.Contains(res, "在线识别正文") || !strings.Contains(res, "共 68 页") {
		t.Fatalf("回执应带强制路线的正文与页数：%q", res)
	}
}

// TestFormatConvertScannedRouteErrorsPropagate 强制路线失败如实报出（不落回自动
// 判断再吐一次垃圾）。
func TestFormatConvertScannedRouteErrorsPropagate(t *testing.T) {
	pdf := filepath.Join(t.TempDir(), "scan.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	origScan, origAuto := convertScannedPDF, convertPreservingImagesReport
	t.Cleanup(func() { convertScannedPDF, convertPreservingImagesReport = origScan, origAuto })
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		t.Error("强制路线失败后不该回落自动判断路线")
		return "", 0, false, 0, nil, errors.New("自动判断路线不该跑")
	}
	convertScannedPDF = func(_, _ string, _ int, _ bool) (string, int, bool, int, error) {
		return "", 68, false, 0, errors.New("WPS 在线 OCR 没成功（未登录）；本地 OCR 也没成功：需要 pdftoppm")
	}
	args, err := json.Marshal(map[string]any{"path": pdf, "to": "md", "scanned": "true"})
	if err != nil {
		t.Fatal(err)
	}
	res, err := (formatConvert{}).Execute(context.Background(), args)
	if err == nil || !strings.Contains(err.Error(), "FORMAT_CONVERT_FAILED") || !strings.Contains(err.Error(), "pdftoppm") || res != "" {
		t.Fatalf("应如实报失败：%v / %q", err, res)
	}
}

// TestFormatConvertRejectsRawPDFDump 转换器把原始字节当正文交回（docmd 根修前的
// 病态）：入口如实报失败并指路，不回给模型，也不落盘。
func TestFormatConvertRejectsRawPDFDump(t *testing.T) {
	pdf := filepath.Join(t.TempDir(), "scan.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	orig := convertPreservingImagesReport
	t.Cleanup(func() { convertPreservingImagesReport = orig })
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		return "%PDF-1.3\n%\n/CreationDate (D:20261020143103+08'00')\n" + strings.Repeat("JFIF", 100), 68, false, 0, nil, nil
	}

	args, err := json.Marshal(map[string]any{"path": pdf, "to": "md"})
	if err != nil {
		t.Fatal(err)
	}
	res, err := (formatConvert{}).Execute(context.Background(), args)
	if err == nil || !strings.Contains(err.Error(), "FORMAT_CONVERT_FAILED") || !strings.Contains(err.Error(), "to=xlsx") || res != "" {
		t.Fatalf("原始字节流应报失败并指路：%v / %q", err, res)
	}

	out := filepath.Join(t.TempDir(), "out.md")
	args, _ = json.Marshal(map[string]any{"path": pdf, "to": "md", "output": out})
	if _, err := (formatConvert{}).Execute(context.Background(), args); err == nil {
		t.Fatal("落盘分支同样要拦")
	}
	if _, statErr := os.Stat(out); !os.IsNotExist(statErr) {
		t.Fatalf("不得把原始字节写成 Markdown：%v", statErr)
	}
}
