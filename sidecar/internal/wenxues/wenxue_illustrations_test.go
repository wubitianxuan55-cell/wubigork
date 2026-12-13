// wenxue_illustrations_test.go — 插图声明解析与回写的临时目录回归（2026-12-13
// 插图页签上线）：
//
//   - 解析：声明优先于自动配对；顶格换键即收清单（V4 把后置键的项行也收成插图）；
//     认 BOM 后的起始线；行内清单与旧键 images: 兼容；
//   - 回写：只动插图键自己，其余键与正文逐字不动；无 front-matter 时补一块；
//     CRLF/BOM 沿用；空表=撤键；
//   - 可见域：.gaea 只有 uploads 可见、隐藏条目不可见、非图片不可见。
package wenxues

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestFrontMatterIllustrationsParse(t *testing.T) {
	cases := []struct {
		name string
		body string
		want []string
	}{
		{"无 front-matter", "# 起\n\n正文。", nil},
		{"块形态", "---\n插图:\n  - .gaea/uploads/gen-1.jpg\n  - 插图/第01章-桔园.jpg\n---\n正文", []string{".gaea/uploads/gen-1.jpg", "插图/第01章-桔园.jpg"}},
		{"行内清单", "---\n插图: a.jpg, b.png；c.webp\n---\n", []string{"a.jpg", "b.png", "c.webp"}},
		{"旧键 images", "---\nimages:\n  - x.png\n---\n", []string{"x.png"}},
		{"带引号", "---\n插图:\n  - \"插图/带 空格.png\"\n---\n", []string{"插图/带 空格.png"}},
		{"BOM 后的起始线", "\ufeff---\n插图:\n  - a.png\n---\n", []string{"a.png"}},
		{"CRLF", "---\r\n插图:\r\n  - a.png\r\n  - b.png\r\n---\r\n正文", []string{"a.png", "b.png"}},
		{"闭界是 ...", "---\n插图:\n  - a.png\n...\n正文", []string{"a.png"}},
		{
			// V4 缺陷：块模式开到块结束，「人物」的项行被收成插图。
			name: "顶格换键即收清单",
			body: "---\n插图:\n  - a.png\n人物:\n  - 张三\n标签: [x, y]\n---\n",
			want: []string{"a.png"},
		},
		{
			name: "插图键在别的清单键之后",
			body: "---\n人物:\n  - 张三\n插图:\n  - b.png\n---\n",
			want: []string{"b.png"},
		},
		{name: "别的键的清单不算插图", body: "---\n人物:\n  - 张三\n  - 李四\n---\n", want: nil},
		{name: "正文里的横线后的清单不进块", body: "---\n标题: 起\n---\n\n- a.png\n", want: nil},
	}
	for _, c := range cases {
		got := wenxueFrontMatterIllustrations(c.body)
		if c.want == nil {
			if got != nil {
				t.Errorf("%s: 应无声明，得 %q", c.name, got)
			}
			continue
		}
		if !reflect.DeepEqual(got, c.want) {
			t.Errorf("%s: 得 %q，要 %q", c.name, got, c.want)
		}
	}
}

func TestSetFrontMatterIllustrations(t *testing.T) {
	rels := []string{"插图/第01章-桔园.png", ".gaea/uploads/gen-1.jpg"}
	const body = "# 起\n\n正文一字不动。\n"

	cases := []struct {
		name string
		in   string
		rels []string
		want string
	}{
		{
			name: "无 front-matter：文件头补一块，正文原样",
			in:   body,
			rels: rels,
			want: "---\n插图:\n  - 插图/第01章-桔园.png\n  - .gaea/uploads/gen-1.jpg\n---\n\n" + body,
		},
		{
			name: "其余键保序，插图键写在块尾",
			in:   "---\n标题: 起\n人物: 张三\n---\n" + body,
			rels: rels,
			want: "---\n标题: 起\n人物: 张三\n插图:\n  - 插图/第01章-桔园.png\n  - .gaea/uploads/gen-1.jpg\n---\n" + body,
		},
		{
			name: "替换原位的插图键",
			in:   "---\n标题: 起\n插图:\n  - 旧-1.png\n  - 旧-2.png\n状态: 草稿\n---\n" + body,
			rels: []string{"新.png"},
			want: "---\n标题: 起\n插图:\n  - 新.png\n状态: 草稿\n---\n" + body,
		},
		{
			name: "行内形态与旧键也替换",
			in:   "---\nimages: a.png, b.png\n标题: 起\n---\n" + body,
			rels: []string{"新.png"},
			want: "---\n插图:\n  - 新.png\n标题: 起\n---\n" + body,
		},
		{
			name: "空表=撤键，别的键原样",
			in:   "---\n标题: 起\n插图:\n  - a.png\n状态: 草稿\n---\n" + body,
			rels: nil,
			want: "---\n标题: 起\n状态: 草稿\n---\n" + body,
		},
		{
			name: "CRLF 沿用",
			in:   "---\r\n标题: 起\r\n---\r\n正文",
			rels: []string{"a.png"},
			want: "---\r\n标题: 起\r\n插图:\r\n  - a.png\r\n---\r\n正文",
		},
		{
			name: "BOM 保留",
			in:   "\ufeff---\n标题: 起\n---\n正文",
			rels: []string{"a.png"},
			want: "\ufeff---\n标题: 起\n插图:\n  - a.png\n---\n正文",
		},
		{
			name: "项行之间的空行随键走，块尾空行留着",
			in:   "---\n插图:\n  - a.png\n\n  - b.png\n\n标题: 起\n---\n正文",
			rels: []string{"c.png"},
			want: "---\n插图:\n  - c.png\n\n标题: 起\n---\n正文",
		},
		{
			name: "闭界是 ... 原样保留",
			in:   "---\n标题: 起\n...\n正文",
			rels: []string{"a.png"},
			want: "---\n标题: 起\n插图:\n  - a.png\n...\n正文",
		},
		{
			name: "起始线是 --- 却没有闭界：按无 front-matter 处理",
			in:   "---\n正文里的一条线\n",
			rels: []string{"a.png"},
			want: "---\n插图:\n  - a.png\n---\n\n---\n正文里的一条线\n",
		},
		{
			name: "带结构字符的路径加引号",
			in:   "---\n标题: 起\n---\n正文",
			rels: []string{"插图/a: b #1.png"},
			want: "---\n标题: 起\n插图:\n  - \"插图/a: b #1.png\"\n---\n正文",
		},
	}
	for _, c := range cases {
		got := wenxueSetFrontMatterIllustrations(c.in, c.rels)
		if got != c.want {
			t.Errorf("%s:\n 得 %q\n 要 %q", c.name, got, c.want)
		}
		// 回写出来的东西解析回去必须就是写进去的清单。
		back := wenxueFrontMatterIllustrations(got)
		if c.rels == nil {
			if back != nil {
				t.Errorf("%s: 撤键后不应再有声明，得 %q", c.name, back)
			}
		} else if !reflect.DeepEqual(back, c.rels) {
			t.Errorf("%s: 回读 %q，要 %q", c.name, back, c.rels)
		}
	}
	// 空文件：只补一块，不多出正文
	if got := wenxueSetFrontMatterIllustrations("", []string{"a.png"}); got != "---\n插图:\n  - a.png\n---\n\n" {
		t.Errorf("空文件: 得 %q", got)
	}
}

// TestExportSetChapterIllustrationsRoundTrip 落盘链：声明优先于自动配对、
// 同章号配对照列、撤掉声明后自动配对还在、正文逐字不动。
func TestExportSetChapterIllustrationsRoundTrip(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	const body = "# 起\n\n正文一字不动。\n"
	putFile(t, filepath.Join(root, "定稿", "001-起.md"), "---\n标题: 起\n---\n"+body)
	putFile(t, filepath.Join(root, "插图", "第01章-桔园.png"), "png")
	putFile(t, filepath.Join(root, "素材", "封面.png"), "png")

	zero := ExportChapterImages(root, "定稿/001-起.md")
	if zero.Declare != 0 || zero.Auto != 1 || len(zero.Images) != 1 {
		t.Fatalf("初始应只有 1 张自动配对: %+v", zero)
	}
	view, err := ExportSetChapterIllustrations(root, "定稿/001-起.md", []string{"素材/封面.png", "素材/封面.png", "插图/第01章-桔园.png"})
	if err != nil {
		t.Fatal(err)
	}
	if view.Declare != 2 || view.Auto != 0 || len(view.Images) != 2 || view.Images[0].Rel != "素材/封面.png" {
		t.Fatalf("声明应 2 张、自动配对去重后 0: %+v", view)
	}
	raw, err := os.ReadFile(filepath.Join(root, "定稿", "001-起.md"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(string(raw), body) || !strings.Contains(string(raw), "标题: 起") {
		t.Fatalf("正文/其余键被动了: %q", raw)
	}
	// 撤掉声明：自动配对回来，正文照旧
	view, err = ExportSetChapterIllustrations(root, "定稿/001-起.md", nil)
	if err != nil {
		t.Fatal(err)
	}
	if view.Declare != 0 || view.Auto != 1 {
		t.Fatalf("撤键后应回到 1 张自动配对: %+v", view)
	}
	// 文件不存在：如实报错，不凭空建文件
	if _, err := ExportSetChapterIllustrations(root, "定稿/999-无.md", []string{"a.png"}); err == nil {
		t.Fatal("不存在的章节应报错")
	}
	if _, err := os.Stat(filepath.Join(root, "定稿", "999-无.md")); !os.IsNotExist(err) {
		t.Fatalf("不应凭空建出章节文件: %v", err)
	}
}

func TestImageVisibleDomain(t *testing.T) {
	cases := map[string]bool{
		"插图/a.png":                 true,
		".gaea/uploads/gen-1.jpg":  true,
		".gaea/uploads/子目录/a.webp": true,
		"素材/b.JPEG":                true,
		".gaea/cache/a.png":        false,
		".gaea/sessions/x.png":     false,
		"素材/.hidden.png":           false,
		"素材/说明.txt":                false,
		".gaea":                    false,
		"":                         false,
		"..\\别的书\\a.png":           false,
	}
	for rel, want := range cases {
		if got := ExportImageVisible(rel); got != want {
			t.Errorf("ExportImageVisible(%q)=%v，要 %v", rel, got, want)
		}
	}
	for name, want := range map[string]int{"第03章-桔园.png": 3, "第12章 夜·渡口.png": 12, "封面.png": 0, "第章.png": 0} {
		if got := ExportImageChapterNumber(name); got != want {
			t.Errorf("ExportImageChapterNumber(%q)=%d，要 %d", name, got, want)
		}
	}
}

// TestGalleryItemsByRoot 面板按书目录直取图册：条目路径相对该书、来源分档、
// 同章号自动配对在多书书库下不串书。
func TestGalleryItemsByRoot(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	putFile(t, filepath.Join(root, "甲书", ".gaea", "uploads", "第01章-甲.jpg"), "jpg")
	putFile(t, filepath.Join(root, "甲书", "插图", "第02章-乙.png"), "png")
	putFile(t, filepath.Join(root, "乙书", "插图", "第01章-丙.png"), "png")
	putFile(t, filepath.Join(root, "甲书", ".gaea", "cache", "第01章-脏.png"), "png")
	putFile(t, filepath.Join(root, "甲书", "定稿", "001-起.md"), "# 起\n")

	bookA := filepath.Join(root, "甲书")
	items := ExportGalleryItems(bookA)
	if len(items) != 2 {
		t.Fatalf("甲书图册应 2 张: %+v", items)
	}
	for _, it := range items {
		if strings.HasPrefix(it.Rel, "甲书/") {
			t.Errorf("条目路径应相对书目录，得 %s", it.Rel)
		}
		if it.Rel == ".gaea/uploads/第01章-甲.jpg" && it.Source != "uploads" {
			t.Errorf(".gaea/uploads 应归「生成」: %+v", it)
		}
	}
	view := ExportChapterImages(bookA, "定稿/001-起.md")
	if view.Auto != 1 || len(view.Images) != 1 || view.Images[0].Name != "第01章-甲.jpg" {
		t.Fatalf("甲书第 1 章只应配到甲书自己的图: %+v", view)
	}
	if got := ExportGalleryItems(filepath.Join(root, "没有这本书")); len(got) != 0 {
		t.Fatalf("不存在的书应回空表: %+v", got)
	}
}
