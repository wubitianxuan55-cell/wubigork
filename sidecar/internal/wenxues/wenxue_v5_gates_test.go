package wenxues

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// V5 门禁增强回归（2026-12-15 日本之家报告：max_hanzi 上限、dry_run 落盘前看数、
// 覆盖自动归档、style_report ngram 模式、briefing workFiles）。

func TestWenxueHanziGateMinMax(t *testing.T) {
	if err := wenxueHanziGate("t", "一二三四五", 3, 0); err != nil {
		t.Fatalf("min pass: %v", err)
	}
	if err := wenxueHanziGate("t", "一二三", 5, 0); err == nil {
		t.Fatal("below min must fail")
	}
	if err := wenxueHanziGate("t", strings.Repeat("字", 10), 0, 5); err == nil {
		t.Fatal("above max must fail")
	}
	if err := wenxueHanziGate("t", strings.Repeat("字", 5), 3, 8); err != nil {
		t.Fatalf("within band must pass: %v", err)
	}
	if err := wenxueHanziGate("t", "任意", 0, 0); err != nil {
		t.Fatalf("no gates must pass: %v", err)
	}
}

func TestWenxueArchiveOverwritten(t *testing.T) {
	root := t.TempDir()
	rel := "章节/01-测试.md"
	abs := filepath.Join(root, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(abs, []byte("# 旧稿\n\n旧内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	got := wenxueArchiveOverwritten(root, rel)
	if got == "" {
		t.Fatal("archive path empty")
	}
	if !strings.Contains(got, ".gaea/archives/chapters/") {
		t.Fatalf("archive not in archives dir: %s", got)
	}
	b, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(got)))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), "旧内容") {
		t.Fatalf("archive content mismatch: %s", string(b))
	}
}

func chapterWriteArgs(t *testing.T, extra map[string]any) json.RawMessage {
	m := map[string]any{
		"book":    "测试书",
		"number":  1,
		"title":   "测试",
		"content": "# 测试\n\n" + strings.Repeat("这是一段足够长的测试正文。", 30),
	}
	for k, v := range extra {
		m[k] = v
	}
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestWenxueChapterWriteDryRunAndArchive(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	// 书骨架先在（生产：面板新建书链先落骨架；锚检查拒不存在书目录防错名建幻影）
	if err := os.MkdirAll(filepath.Join(root, "测试书"), 0o755); err != nil {
		t.Fatal(err)
	}
	tool := wenxueChapterWriteTool()

	// dry_run：不落盘（锚检查先行：多书书库必须带 book——与生产语义一致）
	out, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"dry_run": true, "min_hanzi": 10}))
	if err != nil {
		t.Fatalf("dry_run: %v", err)
	}
	if !strings.Contains(out, `"dryRun":true`) || !strings.Contains(out, `"existed":false`) {
		t.Fatalf("dry_run receipt unexpected: %s", out)
	}
	if _, err := os.Stat(filepath.Join(root, "测试书", "章节")); !os.IsNotExist(err) {
		t.Fatalf("dry_run must not create chapters dir")
	}

	// 正式写 → 覆盖（旧稿归档到书工作区 .gaea/archives/chapters/）
	if _, err := tool.Execute(t.Context(), chapterWriteArgs(t, nil)); err != nil {
		t.Fatalf("write: %v", err)
	}
	out2, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"overwrite": true, "content": "# 测试\n\n" + strings.Repeat("这是改写后的第二版正文。", 30)}))
	if err != nil {
		t.Fatalf("overwrite: %v", err)
	}
	if !strings.Contains(out2, "archivedPrevious") {
		t.Fatalf("overwrite receipt missing archivedPrevious: %s", out2)
	}
	arc, rerr := os.ReadFile(filepath.Join(root, "测试书", ".gaea", "archives", "chapters"))
	if rerr == nil {
		t.Fatalf("archive path is a dir?")
	}
	entries, _ := os.ReadDir(filepath.Join(root, "测试书", ".gaea", "archives", "chapters"))
	if len(entries) != 1 {
		t.Fatalf("archive entries=%d", len(entries))
	}

	// max_hanzi 超上限拒写
	out3, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"number": 2, "overwrite": true, "max_hanzi": 5}))
	if err == nil {
		t.Fatalf("over-max write must fail: %s", out3)
	}
	if !strings.Contains(err.Error(), "上限") {
		t.Fatalf("max gate message unexpected: %v", err)
	}

	// dry_run×已存在章：不吃存在性拦截，带 needOverwrite（多代理报告 A）
	out4, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"dry_run": true, "number": 1, "title": "测试"}))
	if err != nil {
		t.Fatalf("dry_run on existing must not be blocked: %v", err)
	}
	if !strings.Contains(out4, `"existed":true`) || !strings.Contains(out4, "needOverwrite") {
		t.Fatalf("dry_run existed receipt unexpected: %s", out4)
	}

	// target_hanzi 软带：回执带差值不拒写（多代理报告 B）
	out5, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"dry_run": true, "number": 3, "title": "软带", "target_hanzi": 99999}))
	if err != nil {
		t.Fatalf("target soft band: %v", err)
	}
	if !strings.Contains(out5, "hanziTarget") || !strings.Contains(out5, "差") {
		t.Fatalf("target band receipt unexpected: %s", out5)
	}

	// writeback_off：回执无 writeback 段（多代理报告 C）
	out6, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"overwrite": true, "writeback_off": true}))
	if err != nil {
		t.Fatalf("writeback_off write: %v", err)
	}
	if strings.Contains(out6, "writeback") {
		t.Fatalf("writeback_off receipt still has writeback: %s", out6)
	}
	_ = arc
}

func TestWenxueNgramReport(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	dir := filepath.Join(root, "章节")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	// 同一 4-gram 出现 5 次 + 同句首「妈妈说」×3
	var b strings.Builder
	b.WriteString("# 测试\n\n")
	for i := 0; i < 5; i++ {
		b.WriteString("他推开那扇破门走进屋里。")
	}
	for i := 0; i < 3; i++ {
		b.WriteString("妈妈说她不想再提这件事了。")
	}
	if err := os.WriteFile(filepath.Join(dir, "01-测试.md"), []byte(b.String()), 0o644); err != nil {
		t.Fatal(err)
	}
	chapters := wenxueListChapters(root)
	if len(chapters) != 1 {
		t.Fatalf("chapters=%d", len(chapters))
	}
	out, err := wenxueNgramReport(root, chapters, func(c wenxueChapterMeta) bool { return true }, 10, 3, 1)
	if err != nil {
		t.Fatalf("ngram: %v", err)
	}
	if !strings.Contains(out, `"fourGrams"`) || !strings.Contains(out, `"sentenceHeads"`) || !strings.Contains(out, `"sentenceTails"`) {
		t.Fatalf("ngram receipt missing fields: %s", out)
	}
	if !strings.Contains(out, "妈妈说") || !strings.Contains(out, "他推开那扇破门") {
		t.Fatalf("ngram receipt missing expected heads/grams: %s", out)
	}
}

func TestWenxueBriefingWorkFiles(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	workDir := filepath.Join(root, ".gaea", "work", "大修")
	if err := os.MkdirAll(workDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(workDir, "口径.md"), []byte("# 口径"), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := wenxueBriefingTool()
	out, err := tool.Execute(t.Context(), nil)
	if err != nil {
		t.Fatalf("briefing: %v", err)
	}
	if !strings.Contains(out, "workFiles") || !strings.Contains(out, "口径.md") {
		t.Fatalf("briefing missing workFiles: %s", out)
	}
}
