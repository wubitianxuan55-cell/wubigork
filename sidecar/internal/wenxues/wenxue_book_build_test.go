package wenxues

// wenxue_book_build_test.go — 成册 front-matter 剥离回归（2026-12-19 审计）：
// 章节文件头 `--- 插图: … ---` 声明块此前原样进成册正文（下游 parse_markdown
// 不认 front-matter）。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/longdocs"
)

func TestWenxueStripFrontMatter(t *testing.T) {
	bom := "\ufeff"
	cases := []struct {
		name string
		in   string
		want string
	}{
		{"无 front-matter 原样", "# 第1章 起\n\n正文。", "# 第1章 起\n\n正文。"},
		{"剥 --- 块与尾随空行", "---\n插图:\n  - a.jpg\n---\n\n# 第1章 起\n\n正文。", "\n# 第1章 起\n\n正文。"},
		{"剥 ... 闭界", "---\n人物: 甲\n...\n正文。", "正文。"},
		{"起始线是 --- 却没有闭界=水平线，原样", "# 题\n\n---\n\n正文", "# 题\n\n---\n\n正文"},
		{"BOM 剥掉", bom + "---\n插图:\n  - a.jpg\n---\n正文。", "正文。"},
	}
	for _, c := range cases {
		if got := wenxueStripFrontMatter(c.in); got != c.want {
			t.Fatalf("%s: got %q want %q", c.name, got, c.want)
		}
	}
}

func TestWenxueBookBuildStripsFrontMatter(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	longdocs.SetWorkRoot(root) // 交付链的 md 分支按 longdocs.workRoot 解析落点
	defer longdocs.SetWorkRoot("")

	chapterRel := "定稿/01-桔园.md"
	abs := filepath.Join(root, filepath.FromSlash(chapterRel))
	if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
		t.Fatal(err)
	}
	body := "---\n插图:\n  - .gaea/uploads/gen-1.jpg\n  - 插图/第01章-桔园.jpg\n---\n\n# 桔园\n\n" + strings.Repeat("桔子熟了，她沿着田埂往家走。", 20)
	if err := os.WriteFile(abs, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}

	args, _ := json.Marshal(map[string]any{
		"format":      "md",
		"output_path": "成册.md",
		"confirm":     true,
		"title":       "测试书",
	})
	out, err := wenxueBookBuildTool().Execute(t.Context(), args)
	if err != nil {
		t.Fatalf("book build: %v", err)
	}
	if !strings.Contains(out, "整本已组装导出") {
		t.Fatalf("receipt unexpected: %s", out)
	}
	b, err := os.ReadFile(filepath.Join(root, "成册.md"))
	if err != nil {
		t.Fatal(err)
	}
	s := string(b)
	if strings.Contains(s, "插图:") || strings.Contains(s, ".gaea/uploads") {
		t.Fatalf("front-matter leaked into book body: %q", s[:120])
	}
	if strings.HasPrefix(strings.TrimSpace(s), "---") {
		t.Fatalf("front-matter fence leaked into book body: %q", s[:60])
	}
	if !strings.Contains(s, "桔子熟了") || !strings.Contains(s, "# 桔园") {
		t.Fatalf("chapter body lost: %q", s[:120])
	}
}

// A3 回归（2026-12-19 审计）：wenxue_final_write 的绝对路径收编此前排在定稿
// 域检查之后——工作区内绝对路径先被域检查拒掉，收编块永远轮不到执行。
func TestWenxueFinalWriteAbsPathInWorkspace(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")

	abs := filepath.Join(root, "定稿", "01-收编.md")
	if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
		t.Fatal(err)
	}
	args, _ := json.Marshal(map[string]any{
		"path":    abs,
		"content": "# 收编\n\n" + strings.Repeat("绝对路径也能写定稿了。", 20),
	})
	out, err := wenxueFinalWriteTool().Execute(t.Context(), args)
	if err != nil {
		t.Fatalf("工作区内绝对路径应被收编为相对路径后写入: %v", err)
	}
	if !strings.Contains(out, "定稿/01-收编.md") {
		t.Fatalf("receipt path unexpected: %s", out[:200])
	}
	if _, err := os.Stat(abs); err != nil {
		t.Fatalf("file not written: %v", err)
	}

	// 工作区外绝对路径仍拒（收编失败按原口径点名）。
	outside := filepath.Join(t.TempDir(), "01-外域.md")
	args2, _ := json.Marshal(map[string]any{"path": outside, "content": "# 外域"})
	if _, err := wenxueFinalWriteTool().Execute(t.Context(), args2); err == nil {
		t.Fatal("工作区外绝对路径必须拒")
	}
}
