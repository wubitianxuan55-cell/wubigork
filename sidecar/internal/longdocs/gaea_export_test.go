package longdocs

// gaea_export_test.go — V4 internal/app/gaea_export_test.go 移植（2026-12-27
// 测试移植批）。机械改动：
//   - V4 t.Chdir(t.TempDir()) + App 方法 GaeaExportDeliverable → V5 包级
//     gaeaExportDeliverable + withBootRoot（默认分支落 workRoot/.gaea/exports）；
//   - V5 回执 Path 是相对 workRoot 的 slash 展示路径，读文件改走 AbsPath。

import (
	"archive/zip"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

const exportMarkdown = `# 项目周报

## 本周完成

- 完成土壤修复方案初稿
- 通过专家评审

## 关键数据

| 指标 | 数值 |
| --- | --- |
| 修复面积 | 120 亩 |
| 投资估算 | 8000 万元 |
`

func TestGaeaExportDeliverable_MD(t *testing.T) {
	withBootRoot(t, t.TempDir())
	got, _, err := gaeaExportDeliverable(ExportDeliverableInput{Markdown: exportMarkdown, Format: "md"})
	if err != nil {
		t.Fatal(err)
	}
	if got.Format != "md" || !strings.HasSuffix(got.Path, ".md") {
		t.Fatalf("结果异常: %+v", got)
	}
	b, err := os.ReadFile(got.AbsPath) // V4 读 got.Path（cwd 相对）→ V5 读 AbsPath
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), "项目周报") {
		t.Error("md 内容缺失")
	}
}

func TestGaeaExportDeliverable_XLSX(t *testing.T) {
	withBootRoot(t, t.TempDir())
	got, _, err := gaeaExportDeliverable(ExportDeliverableInput{Markdown: exportMarkdown, Format: "xlsx"})
	if err != nil {
		t.Fatal(err)
	}
	f, err := excelize.OpenFile(got.AbsPath)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if got := f.GetSheetList(); len(got) == 0 {
		t.Fatal("xlsx 没有工作表")
	}
	// 表格应写入数据工作表
	found := false
	for _, sheet := range f.GetSheetList() {
		if v, _ := f.GetCellValue(sheet, "A2"); v == "修复面积" {
			found = true
			if b, _ := f.GetCellValue(sheet, "B2"); b != "120 亩" {
				t.Errorf("B2 = %q", b)
			}
		}
	}
	if !found {
		t.Error("表格数据未写入 xlsx")
	}
}

func TestGaeaExportDeliverable_Validation(t *testing.T) {
	withBootRoot(t, t.TempDir())
	if _, _, err := gaeaExportDeliverable(ExportDeliverableInput{Markdown: "", Format: "docx"}); err == nil {
		t.Fatal("空内容应报错")
	}
	if _, _, err := gaeaExportDeliverable(ExportDeliverableInput{Markdown: "x", Format: "zip"}); err == nil || !strings.Contains(err.Error(), "格式") {
		t.Fatalf("非法格式应报错，得到 %v", err)
	}
	if _, _, err := gaeaExportDeliverable(ExportDeliverableInput{Markdown: "x", Format: "docx", Template: "海报"}); err == nil || !strings.Contains(err.Error(), "模板") {
		t.Fatalf("非法模板应报错，得到 %v", err)
	}
}

func TestGaeaExportDeliverable_SanitizeTitle(t *testing.T) {
	withBootRoot(t, t.TempDir())
	got, _, err := gaeaExportDeliverable(ExportDeliverableInput{
		Markdown: "# 内容", Format: "md", Title: `方案<版本1>: "终稿" 2026/08?`,
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{`<`, `>`, `:`, `"`, `/`, `?`} {
		if strings.Contains(got.Name, bad) {
			t.Errorf("文件名含非法字符 %q: %s", bad, got.Name)
		}
	}
	if !strings.Contains(got.Name, "方案") {
		t.Errorf("文件名应保留中文标题: %s", got.Name)
	}
}

// TestGaeaExportDeliverable_DocxPptxSmoke 真实调用 python 技能脚本（默认跳过）：
//
//	GAEA_SMOKE_EXPORT=1 go test ./internal/longdocs -run TestGaeaExportDeliverable_DocxPptxSmoke -v
//
// V4 在仓库 .gaea/skills 里找脚本 → V5 docx 走内置物化、pptx 回落用户级
// ~/.gaea/skills（V5 不内嵌 pptx 脚本，见 bundled_skills_test.go 头注）。
func TestGaeaExportDeliverable_DocxPptxSmoke(t *testing.T) {
	if os.Getenv("GAEA_SMOKE_EXPORT") == "" {
		t.Skip("未设置 GAEA_SMOKE_EXPORT")
	}
	withBootRoot(t, t.TempDir())
	// V4 两腿都在仓库 .gaea/skills 里找得到 → V5 docx 走内置物化恒可用；pptx 不
	// 内嵌、回落用户级 ~/.gaea/skills——缺席时如实跳过该腿（依赖缺失 skip 口径）。
	formats := []string{"docx"}
	if findSkillScript("pptx", "scripts", "create_pptx.py") != "" {
		formats = append(formats, "pptx")
	} else {
		t.Logf("pptx 技能脚本不在位（~/.gaea/skills），只冒烟 docx 腿")
	}
	for _, format := range formats {
		got, _, err := gaeaExportDeliverable(ExportDeliverableInput{
			Markdown: exportMarkdown, Format: format, Title: "项目周报", Template: "报告", Cover: true, TOC: true,
		})
		if err != nil {
			t.Fatalf("%s 导出失败: %v", format, err)
		}
		zr, err := zip.OpenReader(got.AbsPath)
		if err != nil {
			t.Fatalf("%s 不是合法 zip: %v", format, err)
		}
		zr.Close()
	}
}

// 登记格式模板解析（2026-11-24 方案格式模板线）：工作区 .gaea/templates/docx/
// 优先于技能 format_templates/ 种子；内置五模板名不落盘 → 空（走内置面）。
func TestResolveDocxTemplateOrder(t *testing.T) {
	base := t.TempDir()
	ws := filepath.Join(base, ".gaea", "templates", "docx")
	ft := filepath.Join(base, ".gaea", "skills", "docx", "scripts", "format_templates")
	if err := os.MkdirAll(ws, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(ft, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(ws, "甲模板.json"), []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(ft, "种子模板.json"), []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := resolveDocxTemplateIn(base, "甲模板"); !strings.Contains(filepath.ToSlash(got), ".gaea/templates/docx/甲模板.json") {
		t.Errorf("工作区模板应优先命中: %q", got)
	}
	if got := resolveDocxTemplateIn(base, "种子模板"); !strings.Contains(filepath.ToSlash(got), "format_templates/种子模板.json") {
		t.Errorf("技能种子应次选命中: %q", got)
	}
	if got := resolveDocxTemplateIn(base, "标书"); got != "" {
		t.Errorf("内置模板名不落盘，应回空走内置面: %q", got)
	}
	if got := resolveDocxTemplateIn(base, ""); got != "" {
		t.Errorf("空名应回空: %q", got)
	}
	// 工作区同名覆盖技能种子。
	if err := os.WriteFile(filepath.Join(ws, "种子模板.json"), []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := resolveDocxTemplateIn(base, "种子模板"); !strings.Contains(filepath.ToSlash(got), ".gaea/templates/docx/种子模板.json") {
		t.Errorf("同名应工作区覆盖: %q", got)
	}
}
