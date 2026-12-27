package filetools

// listfiles_matcher_test.go — list_files 匹配内核的语义表（不碰文件系统；端到端的
// 目录树回归在 listfiles_test.go）。2026-12-27 重写当天连续两版都在这里翻车：
//   - **/*.png 恒零命中（开头的 **/ 译成自带尾斜杠的片段，拼装时又补了一个分隔符）；
//   - 不含斜杠的 pattern 拿整条相对路径去对，深层条目全漏；
//   - 方案/** 的祖先只有「方案」一段，子目录整枝被剪。
// 这张表把三类分开钉：文件列不列 / 目录列不列 / 目录下不下降，每行都带负向对照。

import "testing"

func TestListMatcherSemantics(t *testing.T) {
	tests := []struct {
		name    string
		pattern string
		file    map[string]bool // 相对路径 → 列不列
		dir     map[string]bool // 目录相对路径 → 列不列
		descend map[string]bool // 目录相对路径 → 下不下降
	}{
		{
			name:    "空 pattern 全列全下降",
			pattern: "",
			file:    map[string]bool{"a.png": true, "方案/章节/a.md": true},
			dir:     map[string]bool{"方案": true, "方案/章节": true},
			descend: map[string]bool{"方案": true, "方案/章节": true},
		},
		{
			name:    "开头 ** 零层也命中、通路目录不列",
			pattern: "**/*.png",
			file:    map[string]bool{"a.png": true, "方案/图.png": true, "方案/章节/x/y.png": true, "notes.txt": false, "方案/章节/a.md": false},
			dir:     map[string]bool{"方案": false, "方案/章节": false},
			descend: map[string]bool{"方案": true, "方案/章节": true, "图纸": true},
		},
		{
			name:    "中间 ** 零层也命中（a/**/b ≡ a/b）",
			pattern: "a/**/b",
			file:    map[string]bool{"a/b": true, "a/x/b": true, "a/x/y/b": true, "x/a/b": false, "a/b/c": false},
			dir:     map[string]bool{"a": false, "a/x": false},
			descend: map[string]bool{"a": true, "a/x": true, "a/x/y": true, "z": false},
		},
		{
			name:    "尾部 ** 整棵子树：目录列、祖先下降",
			pattern: "方案/**",
			file:    map[string]bool{"方案/图.png": true, "方案/章节/a.md": true, "方案/章节/x/y.md": true, "根.md": false, "图纸/总图.md": false},
			dir:     map[string]bool{"方案": false, "方案/章节": true, "方案/章节/x": true, "图纸": false},
			descend: map[string]bool{"方案": true, "方案/章节": true, "方案/章节/x": true, "图纸": false},
		},
		{
			name:    "末尾斜杠 ≡ 尾部 **",
			pattern: "方案/",
			file:    map[string]bool{"方案/图.png": true, "根.md": false},
			dir:     map[string]bool{"方案": false, "方案/章节": true},
			descend: map[string]bool{"方案": true, "方案/章节": true, "图纸": false},
		},
		{
			name:    "两级目录：目录目标只列最深一层",
			pattern: "图纸/明细/*.md",
			file:    map[string]bool{"图纸/明细/m1.md": true, "图纸/总图.md": false, "图纸/明细/sub/m.md": false},
			dir:     map[string]bool{"图纸": false, "图纸/明细": true, "图纸/明细/sub": false, "方案": false},
			descend: map[string]bool{"图纸": true, "图纸/明细": true, "图纸/其它": false, "方案": false},
		},
		{
			name:    "一级目录：只本层",
			pattern: "图纸/*.md",
			file:    map[string]bool{"图纸/总图.md": true, "图纸/明细/m1.md": false},
			dir:     map[string]bool{"图纸": true, "图纸/明细": false},
			descend: map[string]bool{"图纸": true, "图纸/明细": false},
		},
		{
			name:    "无斜杠：按条目名、任意深度、文件与目录同一套",
			pattern: "*.md",
			file:    map[string]bool{"根.md": true, "方案/章节/a.md": true, "图纸/明细/m1.md": true, "notes.txt": false},
			dir:     map[string]bool{"方案": false, "图纸/明细/附录.md": true},
			descend: map[string]bool{"方案": true, "方案/章节": true, "图纸": true},
		},
		{
			name:    "不分大小写",
			pattern: "*.PNG",
			file:    map[string]bool{"a.png": true, "方案/图.PNG": true, "a.pngx": false},
			dir:     map[string]bool{"x.png": true},
			descend: map[string]bool{"方案": true},
		},
		{
			name:    "**/** 全部",
			pattern: "**/**",
			file:    map[string]bool{"a": true, "x/y/z": true},
			dir:     map[string]bool{"x": true, "x/y": true},
			descend: map[string]bool{"x": true, "x/y": true},
		},
		{
			name:    "中间具体段夹 **：图纸/**/明细/*.md",
			pattern: "图纸/**/明细/*.md",
			file:    map[string]bool{"图纸/明细/m1.md": true, "图纸/a/明细/m1.md": true, "图纸/a/b/明细/m1.md": true, "图纸/明细/sub/m.md": false, "方案/明细/m1.md": false},
			dir:     map[string]bool{"图纸": false, "图纸/a/明细": false},
			descend: map[string]bool{"图纸": true, "图纸/明细": true, "图纸/a": true, "图纸/a/明细": true, "图纸/a/b": true, "图纸/a/b/明细": true, "方案": false},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			m, err := newListMatcher(tt.pattern)
			if err != nil {
				t.Fatalf("newListMatcher(%q): %v", tt.pattern, err)
			}
			for rel, want := range tt.file {
				if got := m.listFile(rel, baseName(rel)); got != want {
					t.Errorf("file %q = %v, want %v", rel, got, want)
				}
			}
			for rel, want := range tt.dir {
				if got := m.listDir(rel, baseName(rel)); got != want {
					t.Errorf("dir %q = %v, want %v", rel, got, want)
				}
			}
			for rel, want := range tt.descend {
				if got := m.descendDir(rel); got != want {
					t.Errorf("descend %q = %v, want %v", rel, got, want)
				}
			}
		})
	}
}

// TestListMatcherTrailingSlashEquivalence：末尾斜杠形态与补成 dir/** 的形态编译结果一致。
func TestListMatcherTrailingSlashEquivalence(t *testing.T) {
	a, err := newListMatcher("方案/")
	if err != nil {
		t.Fatal(err)
	}
	b, err := newListMatcher("方案/**")
	if err != nil {
		t.Fatal(err)
	}
	if a.fileRe.String() != b.fileRe.String() || len(a.ancestors) != len(b.ancestors) || a.dirTarget.String() != b.dirTarget.String() {
		t.Fatalf("方案/ 与 方案/** 应等价：\n%+v\n%+v", a, b)
	}
}

func baseName(rel string) string {
	for i := len(rel) - 1; i >= 0; i-- {
		if rel[i] == '/' {
			return rel[i+1:]
		}
	}
	return rel
}
