package wenxues

// wenxue_v4_gallery_test.go — V4 internal/app/wenxue_gallery_test.go 与
// wenxue_chapter_images_test.go 的移植件（2026-12-27 测试移植批；测试函数名
// 与 V4 原样保留）。
//
// 机械改写：V4 的 App 方法面（a.WenxueGalleryList / a.WenxueChapterImages /
// wenxueWorkspaceOverride）→ V5 包函数（ExportGalleryItems(root) /
// wenxueChapterImagesFor(root, rel) / SetWorkRoot）。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// ── wenxue_gallery_test.go ───────────────────────────────────────

// TestWenxueGalleryList 收集/分类/排序/越界防护：
//   - .gaea/uploads 图片 = uploads 来源（image_gen/粘贴产出）；
//   - 工作空间其他目录图片 = workspace 来源；
//   - 非 .gaea/uploads 的 .gaea 子树（cache 等）不收集；
//   - 非图片扩展名跳过；mtime 倒序。
func TestWenxueGalleryList(t *testing.T) {
	root := t.TempDir()
	book := filepath.Join(root, "雾港来信")
	SetWorkRoot(book)
	t.Cleanup(func() { SetWorkRoot("") })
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

	items := ExportGalleryItems(book)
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
// （不含书名段），且取图通道用同一 rel 能取到——此前 Rel 回图文根相对路径
// （书名段翻倍），选书后全部「预览不可用」。
// V4 断言 a.WenxuePreview(rel) 回 image+DataURL → V5 断言 ExportImageVisible(rel)
// （V5 取图字节走同一可见域口径：cmd/gaea-wenxue /api/image 处理器以
// ExportImageVisible 为闸，wenxue_gallery.go 包头「抽出可见域判定」注）。
func TestWenxueGalleryListBookSelectedRelAndPreview(t *testing.T) {
	root := t.TempDir()
	book := filepath.Join(root, "雾港来信")
	uploads := filepath.Join(book, ".gaea", "uploads")
	if err := os.MkdirAll(uploads, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(uploads, "gen-cover.png"), []byte("png-cover"), 0o644); err != nil {
		t.Fatal(err)
	}
	SetWorkRoot(book)
	t.Cleanup(func() { SetWorkRoot("") })

	items := ExportGalleryItems(book)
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
	if !ExportImageVisible(it.Rel) {
		t.Fatalf("取图同一口径应放行 %q（预览不可用旧病）", it.Rel)
	}
}

// ── wenxue_chapter_images_test.go ────────────────────────────────

// TestWenxueChapterImagesBothWays — 章节↔插图关联回归（fb 批 P1-2「两者都要」）：
// front-matter 声明优先、同章号自动配对兜底、去重保序、无关联如实空表。
func TestWenxueChapterImagesBothWays(t *testing.T) {
	root := t.TempDir()
	book := filepath.Join(root, "雾港来信")
	SetWorkRoot(book)
	t.Cleanup(func() { SetWorkRoot("") })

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

	// 第1章：front-matter 声明 1 张 + 同章号图片 1 张（声明优先在前）。
	mk("章节/001-桔园.md", "---\n插图:\n  - .gaea/uploads/gen-declare.jpg\n---\n\n# 第一回 桔园\n\n正文。")
	mk(".gaea/uploads/gen-declare.jpg", "jpg")
	mk(".gaea/uploads/第01章-桔园.jpg", "jpg")
	// 第2章：无声明，只有同章号命名图片（自动配对）。
	mk("章节/002-讲武.md", "# 第二回 讲武\n\n正文。")
	mk(".gaea/uploads/第02章-讲武.jpg", "jpg")
	// 第3章：无声明无命名图片（空表 + 提示）。
	mk("章节/003-燕七娘.md", "# 第三回 燕七娘\n\n正文。")

	v1 := wenxueChapterImagesFor(book, "章节/001-桔园.md")
	if v1.Declare != 1 || v1.Auto != 1 || len(v1.Images) != 2 {
		t.Fatalf("第1章应 声明1+配对1 共2，got %+v", v1)
	}
	if v1.Images[0].Source != "front-matter" || v1.Images[0].Rel != ".gaea/uploads/gen-declare.jpg" {
		t.Fatalf("声明应在前: %+v", v1.Images[0])
	}
	if v1.Images[1].Source != "auto" || !strings.Contains(v1.Images[1].Name, "第01章") {
		t.Fatalf("自动配对应在后: %+v", v1.Images[1])
	}

	v2 := wenxueChapterImagesFor(book, "章节/002-讲武.md")
	if v2.Declare != 0 || v2.Auto != 1 || len(v2.Images) != 1 || v2.Images[0].Source != "auto" {
		t.Fatalf("第2章应仅自动配对 1 张，got %+v", v2)
	}

	v3 := wenxueChapterImagesFor(book, "章节/003-燕七娘.md")
	if len(v3.Images) != 0 || v3.Declare != 0 || v3.Auto != 0 {
		t.Fatalf("第3章应空表，got %+v", v3)
	}
	if hint := wenxueChapterImageHint("章节/003-燕七娘.md"); !strings.Contains(hint, "front-matter") || !strings.Contains(hint, "第N章") {
		t.Fatalf("空关联提示应指路两种途径: %s", hint)
	}

	// 声明与配对同指一张：去重后 1 张、来源=声明（先到先得）。
	mk("章节/004-重合.md", "---\n插图:\n  - .gaea/uploads/第04章-重合.jpg\n---\n\n正文。")
	mk(".gaea/uploads/第04章-重合.jpg", "jpg")
	v4 := wenxueChapterImagesFor(book, "章节/004-重合.md")
	if len(v4.Images) != 1 || v4.Images[0].Source != "front-matter" {
		t.Fatalf("同图应去重且声明优先: %+v", v4)
	}
}
