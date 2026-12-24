package wspath

import (
	"os"
	"path/filepath"
	"testing"
)

// TestInferWorkspace 向上找含 .gaea 的祖先；推不出回空串（2026-12-24 太化南厂
// 基坑支护实测反馈 1.1 的执行位断言）。
func TestInferWorkspace(t *testing.T) {
	root := t.TempDir()
	ws := filepath.Join(root, "ws")
	// 没播种 .gaea 的兄弟目录：向上找到 root 也没有 → 空串。
	bare := filepath.Join(root, "bare")
	// 只有 .gaea、没有工作区特征（用户主目录 ~/.gaea 就是这个形态）：不许认。
	skillsOnly := filepath.Join(root, "home-like")
	for _, d := range []string{
		filepath.Join(ws, ".gaea", "work", "longdoc"),
		filepath.Join(bare, "sub"),
		filepath.Join(skillsOnly, ".gaea", "skills"),
	} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	// 只带 AGENTS.md + .gaea（没有 .gaea/work）的工作区形态也要认。
	agentsOnly := filepath.Join(root, "agents-ws")
	for _, d := range []string{filepath.Join(agentsOnly, ".gaea", "templates"), filepath.Join(agentsOnly, "方案", "交付")} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(agentsOnly, "AGENTS.md"), []byte("# ws"), 0o644); err != nil {
		t.Fatal(err)
	}
	manifest := filepath.Join(ws, ".gaea", "work", "longdoc", "manifest.json")
	if err := os.WriteFile(manifest, []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		name string
		in   string
		want string
	}{
		{"存在的文件（.gaea 之下）", manifest, ws},
		{"尚不存在的落点（目录链向上）", filepath.Join(ws, "方案", "交付", "x", "a.docx"), ws},
		{"目录本身", filepath.Join(ws, "方案"), ws},
		{"正斜杠形态", filepath.ToSlash(filepath.Join(ws, "方案", "交付", "a.docx")), ws},
		{"只有 AGENTS.md 特征的工作区", filepath.Join(agentsOnly, "方案", "交付", "a.docx"), agentsOnly},
		{"只有 .gaea 没有工作区特征（主目录形态）", filepath.Join(skillsOnly, "doc", "a.md"), ""},
		{"没有 .gaea 的树", filepath.Join(bare, "sub", "a.md"), ""},
		{"相对路径", "方案/交付/a.docx", ""},
		{"空串", "", ""},
	}
	for _, c := range cases {
		got := InferWorkspace(c.in)
		if got != c.want {
			t.Errorf("%s: InferWorkspace(%q)=%q want %q", c.name, c.in, got, c.want)
		}
	}
	if AnchorFromPaths("rel/x", filepath.Join(bare, "a"), manifest) != ws {
		t.Errorf("AnchorFromPaths 应跳过相对路径与推不出的候选，取第一个推出的工作区")
	}
	if AnchorFromPaths("a", "b") != "" {
		t.Errorf("AnchorFromPaths 全部推不出应回空串")
	}
}
