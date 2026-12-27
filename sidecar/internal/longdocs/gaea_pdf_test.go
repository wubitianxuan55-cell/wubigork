package longdocs

// gaea_pdf_test.go — V4 internal/app/gaea_pdf_test.go 移植（2026-12-27 测试移植批）。
// V4 的 GaeaConvertToPdf 是宿主 App 绑定（.gaea/uploads 布局 + 读根白名单 +
// 文件对话框登记，见 V4 gaea_pdf.go），V5 旁车未迁该绑定（na 记台账）；本文件
// 保留 V5 有对应物的三件：pdf 格式接受面、findSoffice 探针、真实转换冒烟
// （冒烟走 V5 同源转换腿 convertToPdfFile=docmd.ConvertToPdfFile）。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestGaeaExportDeliverable_PdfFormatAccepted(t *testing.T) {
	withBootRoot(t, t.TempDir())
	// pdf 格式合法：测试环境没有 create_docx.py/soffice，
	// 预期以依赖缺失错误结束，而不是「不支持的交付格式」
	_, _, err := gaeaExportDeliverable(ExportDeliverableInput{
		Markdown: "# 标题\n正文", Format: "pdf", Title: "测试",
	})
	if err != nil && strings.Contains(err.Error(), "不支持的交付格式") {
		t.Fatalf("pdf 格式应被接受，得到 %v", err)
	}
	// 空内容仍拒绝
	if _, _, err := gaeaExportDeliverable(ExportDeliverableInput{Markdown: "  ", Format: "pdf"}); err == nil || !strings.Contains(err.Error(), "为空") {
		t.Fatalf("期望内容为空错误，得到 %v", err)
	}
}

func TestFindSoffice_NoPanic(t *testing.T) {
	// 有 LibreOffice 返回路径、没有返回空串，都不应 panic
	p := findSoffice()
	if p != "" {
		if _, err := os.Stat(p); err != nil {
			t.Fatalf("findSoffice 返回了不存在的路径 %q: %v", p, err)
		}
	}
}

// TestConvertToPdf_Smoke 真实 soffice 转换（默认跳过）：
//
//	GAEA_SMOKE_PDF=1 go test ./internal/longdocs -run TestConvertToPdf_Smoke -v
//
// V4 走 App 绑定 GaeaConvertToPdf（txt → exports）；V5 该绑定未迁，冒烟改走
// 同一转换腿 convertToPdfFile（docmd.ConvertToPdfFile，markdownToPdf/gaeaExport
// pdf 格式与 V4 App 绑定共用此件）。
func TestConvertToPdf_Smoke(t *testing.T) {
	if os.Getenv("GAEA_SMOKE_PDF") != "1" {
		t.Skip("设置 GAEA_SMOKE_PDF=1 运行真实 PDF 转换 smoke")
	}
	if findSoffice() == "" {
		t.Skip("未找到 soffice")
	}
	dir := t.TempDir()
	src := filepath.Join(dir, "doc.txt")
	if err := os.WriteFile(src, []byte("gaea PDF smoke 测试"), 0o644); err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(dir, "doc.pdf")
	if err := convertToPdfFile(src, out); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(out)
	if err != nil {
		t.Fatalf("PDF 未落盘：%v", err)
	}
	if info.Size() == 0 {
		t.Fatal("PDF 为空")
	}
	if !strings.EqualFold(filepath.Ext(out), ".pdf") {
		t.Fatalf("落点扩展名异常: %s", out)
	}
}
