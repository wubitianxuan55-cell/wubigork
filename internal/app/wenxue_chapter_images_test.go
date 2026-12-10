package app

// wenxue_chapter_images_test.go — 章节↔插图关联回归（fb 批 P1-2「两者都要」）：
// front-matter 声明优先、同章号自动配对兜底、去重保序、无关联如实空表。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestWenxueChapterImagesBothWays(t *testing.T) {
	root := t.TempDir()
	t.Setenv("GAEA_TUWEN_ROOT", root)
	book := filepath.Join(root, "雾港来信")
	wenxueWorkspaceOverride = book
	t.Cleanup(func() { wenxueWorkspaceOverride = "" })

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

	a := &App{}

	v1 := a.WenxueChapterImages("章节/001-桔园.md")
	if v1.Declare != 1 || v1.Auto != 1 || len(v1.Images) != 2 {
		t.Fatalf("第1章应 声明1+配对1 共2，got %+v", v1)
	}
	if v1.Images[0].Source != "front-matter" || v1.Images[0].Rel != ".gaea/uploads/gen-declare.jpg" {
		t.Fatalf("声明应在前: %+v", v1.Images[0])
	}
	if v1.Images[1].Source != "auto" || !strings.Contains(v1.Images[1].Name, "第01章") {
		t.Fatalf("自动配对应在后: %+v", v1.Images[1])
	}

	v2 := a.WenxueChapterImages("章节/002-讲武.md")
	if v2.Declare != 0 || v2.Auto != 1 || len(v2.Images) != 1 || v2.Images[0].Source != "auto" {
		t.Fatalf("第2章应仅自动配对 1 张，got %+v", v2)
	}

	v3 := a.WenxueChapterImages("章节/003-燕七娘.md")
	if len(v3.Images) != 0 || v3.Declare != 0 || v3.Auto != 0 {
		t.Fatalf("第3章应空表，got %+v", v3)
	}
	if hint := wenxueChapterImageHint("章节/003-燕七娘.md"); !strings.Contains(hint, "front-matter") || !strings.Contains(hint, "第N章") {
		t.Fatalf("空关联提示应指路两种途径: %s", hint)
	}

	// 声明与配对同指一张：去重后 1 张、来源=声明（先到先得）。
	mk("章节/004-重合.md", "---\n插图:\n  - .gaea/uploads/第04章-重合.jpg\n---\n\n正文。")
	mk(".gaea/uploads/第04章-重合.jpg", "jpg")
	v4 := a.WenxueChapterImages("章节/004-重合.md")
	if len(v4.Images) != 1 || v4.Images[0].Source != "front-matter" {
		t.Fatalf("同图应去重且声明优先: %+v", v4)
	}
}
