package officetools

// formatconvert_spill_test.go — format_convert 不给 output 时的大结果落盘
// （2026-12-27 造价场自测 fbmy5gvyf5-0：427 页 PDF 的 134 万字节正文直接回给模型）。
// 转换 seam 全程打桩，不起 WPS / OCR / pdftotext。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/docmd"
)

func withConvertStub(t *testing.T, md string, total int) {
	t.Helper()
	orig := convertPreservingImagesReport
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		return md, total, false, 0, nil, nil
	}
	t.Cleanup(func() { convertPreservingImagesReport = orig })
}

func bigMarkdown(n int) string {
	var b strings.Builder
	b.WriteString("## 第一章 总则\n\n")
	for b.Len() < n {
		b.WriteString("这是一行用于撑大体量的正文，重复很多遍也不会有信息量。\n\n")
	}
	return b.String()
}

// spillWorkspace 带 .gaea/work 的工作区根（wspath.InferWorkspace 认它）。
func spillWorkspace(t *testing.T) string {
	t.Helper()
	ws := t.TempDir()
	if err := os.MkdirAll(filepath.Join(ws, ".gaea", "work"), 0o755); err != nil {
		t.Fatal(err)
	}
	return ws
}

func TestFormatConvertSpillsLargeInlineResult(t *testing.T) {
	ws := spillWorkspace(t)
	src := filepath.Join(ws, "原始文件", "投标方案.pdf")
	if err := os.MkdirAll(filepath.Dir(src), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(src, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	args, _ := json.Marshal(map[string]string{"path": src})
	tool := NewFormatConvertTool(t.TempDir())

	// 大结果：不回正文，落到工作区 .gaea/work/spill/，回执只有路径 + 计数 + 预览。
	withConvertStub(t, bigMarkdown(60<<10), 12)
	res, err := tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	for _, want := range []string{
		"超过内联上限 50 KB", "正文没有回给模型",
		filepath.Join(ws, ".gaea", "work", "spill"),
		"标题 2 / 表格 0 / 图片 0；页数：共 12 页（全部）", // 标题 = 工具加的「# 文档转换」+ 正文里的一个 ##
		"以下为开头预览", "## 第一章 总则",
	} {
		if !strings.Contains(res, want) {
			t.Errorf("回执应含 %q：\n%s", want, res)
		}
	}
	if len(res) > 6<<10 {
		t.Fatalf("回执应很短（预览封顶），实际 %d 字节", len(res))
	}
	spillDir := filepath.Join(ws, ".gaea", "work", "spill")
	entries, err := os.ReadDir(spillDir)
	if err != nil || len(entries) != 1 {
		t.Fatalf("应落一个文件到 %s：%v %v", spillDir, entries, err)
	}
	if !strings.HasPrefix(entries[0].Name(), "format-convert-投标方案-") || !strings.HasSuffix(entries[0].Name(), ".md") {
		t.Errorf("落盘文件名应带源文件名：%s", entries[0].Name())
	}
	data, err := os.ReadFile(filepath.Join(spillDir, entries[0].Name()))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(string(data), "# 文档转换: 投标方案.pdf") || len(data) <= formatConvertInlineMaxBytes {
		t.Errorf("落盘的应是完整正文（%d 字节）", len(data))
	}
	if !strings.Contains(string(data), "*转换回执") {
		t.Errorf("落盘正文应保留页数回执尾注")
	}

	// 小结果：原样内联，不落盘。
	withConvertStub(t, bigMarkdown(4<<10), 12)
	res2, err := tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute small: %v", err)
	}
	if !strings.Contains(res2, "# 文档转换: 投标方案.pdf") || strings.Contains(res2, "超过内联上限") {
		t.Fatalf("小结果应原样内联返回：\n%.200s", res2)
	}
	if entries, _ = os.ReadDir(spillDir); len(entries) != 1 {
		t.Fatalf("小结果不该落盘：%d 个文件", len(entries))
	}

	// 给了 output：照旧写到指定位置，不走落盘。
	withConvertStub(t, bigMarkdown(60<<10), 12)
	out := filepath.Join(ws, "交付", "转出.md")
	args3, _ := json.Marshal(map[string]string{"path": src, "output": out})
	res3, err := tool.Execute(context.Background(), args3)
	if err != nil || !strings.Contains(res3, "已转换并保存为") {
		t.Fatalf("给了 output 应正常落文件：%v %.200s", err, res3)
	}
	if _, err := os.Stat(out); err != nil {
		t.Fatalf("output 文件应在：%v", err)
	}
	if entries, _ = os.ReadDir(spillDir); len(entries) != 1 {
		t.Fatalf("给了 output 不该再落 spill：%d 个文件", len(entries))
	}
}

// 源文件不在任何工作区内：落系统临时目录，回执说明原因；旁车不往用户目录里写。
func TestFormatConvertSpillOutsideWorkspaceGoesToTemp(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("TMP", tmp)
	t.Setenv("TEMP", tmp)
	src := filepath.Join(tmp, "plain", "note.docx")
	if err := os.MkdirAll(filepath.Dir(src), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(src, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	withConvertStub(t, bigMarkdown(60<<10), 0)
	args, _ := json.Marshal(map[string]string{"path": src})
	res, err := NewFormatConvertTool(t.TempDir()).Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	for _, want := range []string{filepath.Join(tmp, "gaea-spill"), "系统临时目录", "带 output=路径 重跑"} {
		if !strings.Contains(res, want) {
			t.Errorf("回执应含 %q：\n%s", want, res)
		}
	}
	if entries, err := os.ReadDir(filepath.Join(tmp, "gaea-spill")); err != nil || len(entries) != 1 {
		t.Fatalf("应落一个文件到临时目录：%v %v", entries, err)
	}
	// 源文件所在目录不长出 .gaea。
	if _, err := os.Stat(filepath.Join(tmp, "plain", ".gaea")); !os.IsNotExist(err) {
		t.Fatalf("旁车不该往非工作区目录写 .gaea：err=%v", err)
	}
}

func TestSpillHelpers(t *testing.T) {
	if got := spillSafeName(`a:b/c\d*e?f"g<h>i|j`); got != "a_b_c_d_e_f_g_h_i_j" {
		t.Errorf("spillSafeName = %q", got)
	}
	if got := spillSafeName("  ...  "); got != "result" {
		t.Errorf("空名应回落 result，得到 %q", got)
	}
	if got := spillSafeName(strings.Repeat("长", 200)); len([]rune(got)) > 45 || len([]rune(got)) < 30 {
		t.Errorf("长名应限长到约 40 字，得到 %d 字", len([]rune(got)))
	}
	md := strings.Repeat("甲", 500) + "\n短行\n第三行\n第四行\n"
	preview, n := spillPreview(md, 2, 10, 1000)
	if n != 2 || strings.Count(preview, "\n") != 1 || !strings.HasPrefix(preview, "甲甲甲甲甲甲甲甲甲甲…") {
		t.Errorf("预览应截行数与单行长度：n=%d preview=%.40q", n, preview)
	}
	if preview, n = spillPreview("一\n二\n三\n四\n", 10, 100, 5); n != 2 || preview != "一\n二" {
		t.Errorf("预览应受总字数封顶：n=%d preview=%q", n, preview)
	}
}
