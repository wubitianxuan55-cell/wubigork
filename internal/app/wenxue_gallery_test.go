package app

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// ── 文学「插图」标签数据面测试（2026-11-18）────────────────────────────

// TestWenxueGalleryList 收集/分类/排序/越界防护：
//   - .gaea/uploads 图片 = uploads 来源（image_gen/粘贴产出）；
//   - 工作空间其他目录图片 = workspace 来源；
//   - 非 .gaea/uploads 的 .gaea 子树（cache 等）不收集；
//   - 非图片扩展名跳过；mtime 倒序。
func TestWenxueGalleryList(t *testing.T) {
	root := t.TempDir()
	t.Setenv("GAEA_TUWEN_ROOT", root)
	book := filepath.Join(root, "雾港来信")
	mk := func(rel, content string) {
		t.Helper()
		p := filepath.Join(book, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	mk(".gaea/uploads/gen-cover.png", "png-cover")
	mk(".gaea/uploads/gen-scene.png", "png-scene")
	mk(".gaea/uploads/notes.txt", "not-image")
	mk(".gaea/cache/thumb.png", "cache-noise") // .gaea 非 uploads 子树不收集
	mk("角色/立绘.jpg", "portrait")
	mk("章节/001.md", "chapter")

	a := &App{}
	items, err := a.WenxueGalleryList()
	if err != nil {
		t.Fatalf("WenxueGalleryList: %v", err)
	}
	if len(items) != 3 {
		t.Fatalf("应收集 3 张图（uploads×2 + 角色×1），got %d: %+v", len(items), items)
	}
	sources := map[string]string{}
	for _, it := range items {
		sources[it.Name] = it.Source
		if !strings.HasSuffix(it.Rel, filepath.ToSlash(it.Name)) {
			t.Fatalf("Rel 应为工作空间相对路径: %q", it.Rel)
		}
	}
	if sources["gen-cover.png"] != "uploads" || sources["gen-scene.png"] != "uploads" {
		t.Fatalf("uploads 来源分类错: %v", sources)
	}
	if sources["立绘.jpg"] != "workspace" {
		t.Fatalf("其他目录图片应标 workspace，got %v", sources["立绘.jpg"])
	}
	// mtime 倒序（同秒写入按名字兜底序，这里只断言两腿都在且无 cache 噪声）。
	for _, it := range items {
		if strings.Contains(it.Rel, ".gaea/cache") {
			t.Fatalf(".gaea 非 uploads 子树泄漏: %q", it.Rel)
		}
		if it.Name == "notes.txt" {
			t.Fatalf("非图片泄漏: %v", it)
		}
	}
}

// TestWenxueGalleryListBookSelectedRelAndPreview 选书态回归（2026-12-10
// 「右侧面板插图看不了」根修）：工作空间=书目录时，Rel 必须书相对
// （不含书名段），且 WenxuePreview 用同一 rel 能取回图片——此前 Rel 回
// 图文根相对路径（书名段翻倍），选书后全部「预览不可用」。
func TestWenxueGalleryListBookSelectedRelAndPreview(t *testing.T) {
	root := t.TempDir()
	t.Setenv("GAEA_TUWEN_ROOT", root)
	book := filepath.Join(root, "雾港来信")
	uploads := filepath.Join(book, ".gaea", "uploads")
	if err := os.MkdirAll(uploads, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(uploads, "gen-cover.png"), []byte("png-cover"), 0o644); err != nil {
		t.Fatal(err)
	}
	wenxueWorkspaceOverride = book
	t.Cleanup(func() { wenxueWorkspaceOverride = "" })

	a := &App{}
	items, err := a.WenxueGalleryList()
	if err != nil {
		t.Fatalf("WenxueGalleryList: %v", err)
	}
	if len(items) != 1 {
		t.Fatalf("应收集 1 张图，got %d: %+v", len(items), items)
	}
	it := items[0]
	if strings.HasPrefix(it.Rel, "雾港来信/") || strings.Contains(it.Rel, "雾港来信") {
		t.Fatalf("选书态 Rel 不应含书名段（根相对旧病）: %q", it.Rel)
	}
	if it.Rel != ".gaea/uploads/gen-cover.png" {
		t.Fatalf("Rel 应为书相对路径 .gaea/uploads/gen-cover.png，got %q", it.Rel)
	}
	res := a.WenxuePreview(it.Rel)
	if res.Kind != "image" {
		t.Fatalf("WenxuePreview(%q) 应回 image，got kind=%s err=%q", it.Rel, res.Kind, res.Error)
	}
	if res.DataURL == "" {
		t.Fatalf("WenxuePreview 应带 DataURL")
	}
}
