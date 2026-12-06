package app

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestWorkspaceSearchHits 工作区关键词全文检索：命中正文、片段含关键词、
// 噪音目录不泄漏、无命中返回空。
func TestWorkspaceSearchHits(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.MkdirAll("docs", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile("docs/成本测算.md", []byte("本项目成本测算总金额为 100 万元。"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile("docs/说明.md", []byte("无关内容。"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll("node_modules", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile("node_modules/藏.md", []byte("成本机密。"), 0o644); err != nil {
		t.Fatal(err)
	}

	a := &App{}
	hits := a.workspaceSearchHits("成本", 10)
	if len(hits) == 0 {
		t.Fatal("应命中成本相关文件")
	}
	if hits[0].Path != "docs/成本测算.md" {
		t.Fatalf("应命中 docs/成本测算.md: %+v", hits)
	}
	if !strings.Contains(hits[0].Snippet, "成本") {
		t.Fatalf("片段应含关键词: %q", hits[0].Snippet)
	}
	for _, h := range hits {
		if strings.HasPrefix(h.Path, "node_modules") {
			t.Fatalf("噪音目录泄漏: %s", h.Path)
		}
		// Path 必须是工作区相对路径且不越出根：统一检索不按路径过滤别的根
		// （审计 AP5-17），靠的就是这条契约——检索面若改成绝对路径或越出根，
		// 这里变红。
		if filepath.IsAbs(h.Path) || h.Path == ".." || strings.HasPrefix(h.Path, "../") {
			t.Fatalf("Path 应为工作区相对路径: %q", h.Path)
		}
	}

	if hits := a.workspaceSearchHits("不存在xyz", 10); len(hits) != 0 {
		t.Fatalf("无命中应返回空: %+v", hits)
	}
}
