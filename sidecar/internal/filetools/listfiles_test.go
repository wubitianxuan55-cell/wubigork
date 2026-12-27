package filetools

// listfiles_test.go — list_files 匹配内核重写（2026-12-27 审计批）的回归矩阵：
//   - include_dirs 只管目录列不列，文件照常（旧实现无斜杠 pattern 返回空）；
//   - 两级目录 pattern（图纸/明细/*.md）能命中（旧实现静默 0 项），一级照常；
//   - **/*.png 任意深度命中且通路目录不当命中列；方案/** 整棵子树；
//   - 匹配不分大小写；末尾 / = 该目录下全部内容；
//   - 非法 pattern（空段）报错；目录目标只列最深一层；junction / 符号链接标
//     「链接」且遍历不跟随；500 条上限；
//   - 无斜杠 pattern 按 Description/Schema 承诺匹配**任意深度**的条目名（重写第一版
//     拿整条 rel 路径去对 ^[^/]*$，深层条目全漏——矩阵「无斜杠pattern_深层条目按描述
//     应命中」钉住；纯匹配语义表〔含中段 **、**/**〕在 listfiles_matcher_test.go）。

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// writeListFixture 造标准样本树（目录名沿用造价/方案现场的两级形态）：
//
//	方案/章节/{a.md,b.md}  方案/图.png
//	图纸/明细/{m1.md,m2.md}  图纸/总图.md
//	根.md  a.png  notes.txt
func writeListFixture(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	for _, d := range []string{"方案/章节", "图纸/明细"} {
		if err := os.MkdirAll(filepath.Join(root, filepath.FromSlash(d)), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	for _, f := range []string{
		"方案/章节/a.md", "方案/章节/b.md", "方案/图.png",
		"图纸/明细/m1.md", "图纸/明细/m2.md", "图纸/总图.md",
		"根.md", "a.png", "notes.txt",
	} {
		if err := os.WriteFile(filepath.Join(root, filepath.FromSlash(f)), []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

// TestListFilesMatchMatrix 表驱动过匹配矩阵；want/notWant 都是对输出的子串断言。
func TestListFilesMatchMatrix(t *testing.T) {
	root := writeListFixture(t)
	tool := NewListFilesTool(root)
	boolPtr := func(v bool) *bool { return &v }

	tests := []struct {
		name        string
		pattern     string
		includeDirs *bool
		want        []string
		notWant     []string
	}{
		{
			name:        "无斜杠pattern列文件_include_dirs_false",
			pattern:     "*.md",
			includeDirs: boolPtr(false),
			want:        []string{"根.md"},
			notWant:     []string{"目录", "notes.txt", "a.png"},
		},
		{
			name:        "两级目录pattern_明细md",
			pattern:     "图纸/明细/*.md",
			includeDirs: boolPtr(false),
			want:        []string{"m1.md", "m2.md"},
			notWant:     []string{"总图.md", "目录"},
		},
		{
			name:        "一级目录pattern_只本层",
			pattern:     "图纸/*.md",
			includeDirs: boolPtr(false),
			want:        []string{"总图.md"},
			notWant:     []string{"m1.md", "m2.md"},
		},
		{
			name:    "任意深度png_通路目录不列",
			pattern: "**/*.png",
			want:    []string{"文件  a.png", "方案/图.png"},
			notWant: []string{"目录", "notes.txt"},
		},
		{
			name:    "整棵子树_方案",
			pattern: "方案/**",
			want:    []string{"目录  方案/章节/", "方案/章节/a.md", "方案/章节/b.md", "方案/图.png"},
			notWant: []string{"根.md", "图纸"},
		},
		{
			name:    "末尾斜杠_等价整棵子树",
			pattern: "方案/",
			want:    []string{"目录  方案/章节/", "方案/章节/a.md", "方案/图.png"},
			notWant: []string{"根.md"},
		},
		{
			name:        "不分大小写_PNG命中png",
			pattern:     "*.PNG",
			includeDirs: boolPtr(false),
			want:        []string{"a.png"},
			notWant:     []string{"notes.txt"},
		},
		{
			name:    "目录目标只列最深一层",
			pattern: "图纸/明细/*.md",
			want:    []string{"目录  图纸/明细/", "m1.md"},
			notWant: []string{"目录  图纸/\n"}, // 图纸/ 本层不当命中列出（明细行含「目录  图纸/」前缀，用换行锚定）
		},
		{
			name:        "无pattern_include_dirs_false_只列文件",
			pattern:     "",
			includeDirs: boolPtr(false),
			want:        []string{"根.md", "m1.md", "notes.txt"},
			notWant:     []string{"目录"},
		},
		{
			// 工具 Description / Schema 双处承诺「不含 / 时匹配条目名（任意深度）」；
			// 2026-12-27 重写第一版拿无斜杠 pattern 对整条 rel 路径做 ^[^/]*$ 形匹配，
			// 深层条目命不中——只在工作区根放 .md 的旧缺陷形态换个目录布局就复发（已修）。
			name:        "无斜杠pattern_深层条目按描述应命中",
			pattern:     "*.md",
			includeDirs: boolPtr(false),
			want:        []string{"方案/章节/a.md", "图纸/明细/m1.md"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			args := map[string]any{"path": root, "pattern": tt.pattern}
			if tt.includeDirs != nil {
				args["include_dirs"] = *tt.includeDirs
			}
			out, err := tool.Execute(context.Background(), mustArgs(t, args))
			if err != nil {
				t.Fatalf("Execute: %v\nout:\n%s", err, out)
			}
			for _, w := range tt.want {
				if !strings.Contains(out, w) {
					t.Errorf("输出缺 %q:\n%s", w, out)
				}
			}
			for _, nw := range tt.notWant {
				if strings.Contains(out, nw) {
					t.Errorf("输出不应含 %q:\n%s", nw, out)
				}
			}
		})
	}

	// 非法 pattern（空目录段）报错点名。
	for _, bad := range []string{"a//b", "/a"} {
		_, err := tool.Execute(context.Background(), mustArgs(t, map[string]any{"path": root, "pattern": bad}))
		if err == nil || !strings.Contains(err.Error(), "pattern 非法") {
			t.Errorf("pattern %q 应报「pattern 非法」: %v", bad, err)
		}
	}
}

// TestListFilesJunctionMarkedAndNotFollowed：junction 条目标「链接 rel -> 目标」，
// 遍历不跟随（目标树里的文件不进清单）。
func TestListFilesJunctionMarkedAndNotFollowed(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("junction 造法（mklink /J）仅 Windows")
	}
	base := t.TempDir()
	root := filepath.Join(base, "walkroot")
	target := filepath.Join(base, "jtarget")
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(target, 0o755); err != nil {
		t.Fatal(err)
	}
	writeTemp(t, target, "inner.txt", "inside target")
	writeTemp(t, root, "outside.md", "real file")
	link := filepath.Join(root, "jlink")
	cmdOut, err := exec.Command("cmd", "/c", "mklink", "/J", link, target).CombinedOutput()
	if err != nil {
		t.Skipf("mklink /J 造不出来（%v：%s）——本机不支持 junction 验证", err, cmdOut)
	}

	out, err := NewListFilesTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"path": root}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "链接  jlink -> ") {
		t.Fatalf("junction 条目应标「链接 jlink -> 目标」:\n%s", out)
	}
	if strings.Contains(out, "inner.txt") {
		t.Fatalf("遍历不应跟随 junction（目标树文件不该出现）:\n%s", out)
	}
	if !strings.Contains(out, "outside.md") {
		t.Fatalf("真实文件应照常列出:\n%s", out)
	}
}

// TestListFilesEntryCap500：超过 500 条时头部写总数并只列前 500 项。
func TestListFilesEntryCap500(t *testing.T) {
	root := t.TempDir()
	for i := 0; i < 520; i++ {
		writeTemp(t, root, fmt.Sprintf("f%03d.txt", i), "x")
	}
	out, err := NewListFilesTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"path": root}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "520 项") {
		t.Fatalf("头部应写真实总数 520 项:\n%s", clip(out, 200))
	}
	if !strings.Contains(out, "仅列前 500 项") {
		t.Fatalf("超 500 条应说明只列前 500 项:\n%s", clip(out, 300))
	}
	if got := strings.Count(out, "文件  "); got != 500 {
		t.Fatalf("应恰好列 500 个文件条目，got %d", got)
	}
}

// TestListFilesFileAsPath：path 给到文件时如实回话（不炸、不装目录）。
func TestListFilesFileAsPath(t *testing.T) {
	root := writeListFixture(t)
	out, err := NewListFilesTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"path": filepath.Join(root, "根.md")}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "文件") || !strings.Contains(out, "path 应给目录") {
		t.Fatalf("path 给文件应提示应给目录: %s", out)
	}
}
