package longdocs

// docx_template_spec_test.go — 模板规格单一出口（--template-spec）的 Go 接线回归
// 与目录层级/三节页码换算的纯函数回归（2027-01-02 schema v2）。

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLongdocTocEntriesLevels(t *testing.T) {
	md := "# 一\n\n## 1.1\n\n### 1.1.1\n\n正文。\n\n```text\n# 伪标题\n```\n\n#### 1.1.1.1\n\n尾段。\n"
	if got := longdocTocEntries(md, 2); len(got) != 2 {
		t.Fatalf("levels=2 应只收 H1/H2（现行口径），got %d 条: %+v", len(got), got)
	}
	got4 := longdocTocEntries(md, 4)
	if len(got4) != 4 {
		t.Fatalf("levels=4 应收 H1..H4 共 4 条，got %d 条: %+v", len(got4), got4)
	}
	if got4[2].Level != 3 || got4[3].Level != 4 {
		t.Fatalf("层级应随标题深度: %+v", got4)
	}
	if len(longdocTocEntries(md, 99)) != 2 {
		t.Fatal("越界 levels（>5）按现行 2 级处理，围栏内伪标题恒不收")
	}
	if len(longdocTocEntries(md, 0)) != 2 || len(longdocTocEntries(md, -3)) != 2 {
		t.Fatal("非法 levels（0/负数）按现行 2 级处理")
	}
}

func TestTocDisplayPages(t *testing.T) {
	in := []ExportTocEntry{
		{Text: "目录页自匹配防护后命中的首条", Level: 1, Page: "4"},
		{Text: "第二条", Level: 2, Page: "6"},
		{Text: "没量到的条目", Level: 1, Page: "—"},
	}
	out := tocDisplayPages(in)
	// 物理页 − (首条目物理页 − 1)：4→1、6→3、未匹配保持「—」。
	if out[0].Page != "1" || out[1].Page != "3" || out[2].Page != "—" {
		t.Fatalf("三节显示页码换算不对: %+v", out)
	}
	if in[0].Page != "4" {
		t.Fatalf("入参条目不应被原地改写: %+v", in)
	}
	// 正文从第 1 物理页起（无前置封面/目录）→ 原样返回。
	same := []ExportTocEntry{{Text: "a", Level: 1, Page: "1"}, {Text: "b", Level: 2, Page: "2"}}
	if got := tocDisplayPages(same); got[0].Page != "1" || got[1].Page != "2" {
		t.Fatalf("首条目已在物理页 1 时不应换算: %+v", got)
	}
}

// TestDocxTemplateSpecLive --template-spec 单一出口实弹：内置预设读出
// toc.levels=4 与 sections 在册；旧口径模板（标书）无这两个块；未知模板
// ok=false（不调 python，负向对照）。
func TestDocxTemplateSpecLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过实弹")
	}
	// 未知模板：不走 python（负向对照——不存在的模板名拿不到规格）。
	if _, ok := docxTemplateSpec("不存在的模板名", t.TempDir()); ok {
		t.Fatal("未知模板应 ok=false")
	}
	requireLivePythonDocx(t)
	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))

	spec, ok := docxTemplateSpec("报告（规范字号版）", "")
	if !ok {
		t.Fatal("内置预设应取到归一规格")
	}
	toc, _ := spec["toc"].(map[string]any)
	if toc == nil {
		t.Fatalf("预设应有 toc 块: %v", spec["toc"])
	}
	if lv, _ := toc["levels"].(float64); int(lv) != 4 {
		t.Fatalf("预设 toc.levels 应为 4，got %v", toc["levels"])
	}
	if _, ok := spec["sections"].(map[string]any); !ok {
		t.Fatal("预设应有 sections 块（三节版式）")
	}
	specBid, ok := docxTemplateSpec("标书", "")
	if !ok {
		t.Fatal("内置标书应取到归一规格")
	}
	if specBid["toc"] != nil {
		t.Fatalf("旧口径模板（标书）不该有 toc 块: %v", specBid["toc"])
	}
	if specBid["sections"] != nil {
		t.Fatalf("旧口径模板（标书）不该有 sections 块: %v", specBid["sections"])
	}
	// 登记模板文件路径同样走这一个出口。
	tmplDir := filepath.Join(root, ".gaea", "templates", "docx")
	if err := os.MkdirAll(tmplDir, 0o755); err != nil {
		t.Fatal(err)
	}
	tmpl := filepath.Join(tmplDir, "接线验收.json")
	if err := os.WriteFile(tmpl, []byte(`{"base":"报告（规范字号版）","toc":{"levels":5}}`), 0o644); err != nil {
		t.Fatal(err)
	}
	specFile, ok := docxTemplateSpec("接线验收", root)
	if !ok {
		t.Fatal("登记模板应按文件路径取到规格")
	}
	if tocFile, _ := specFile["toc"].(map[string]any); tocFile == nil {
		t.Fatal("登记模板应有 toc 块")
	} else if lv, _ := tocFile["levels"].(float64); int(lv) != 5 {
		t.Fatalf("登记模板 toc.levels 应为 5，got %v", tocFile["levels"])
	}
}
