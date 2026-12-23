package docmd

// render_range_test.go — removeRenderedPagesInRange（V5 修订 2026-12-23 丰宁
// 2632 反馈 E2：并行渲染不再互踩）的单测：只清请求区间内的页 PNG。

import (
	"os"
	"path/filepath"
	"testing"
)

func TestRemoveRenderedPagesInRange(t *testing.T) {
	dir := t.TempDir()
	names := []string{"page-1.png", "page-2.png", "page-9.png", "page-10.png", "page-46.png", "other.txt"}
	for _, n := range names {
		if err := os.WriteFile(filepath.Join(dir, n), []byte("x"), 0o644); err != nil {
			t.Fatalf("建文件失败: %v", err)
		}
	}
	prefix := filepath.Join(dir, "page")
	// 只清 9~10：1/2/46 留下（并行调用的其他区间页不再被清掉）
	removeRenderedPagesInRange(prefix, 9, 10)
	for _, keep := range []string{"page-1.png", "page-2.png", "page-46.png", "other.txt"} {
		if _, err := os.Stat(filepath.Join(dir, keep)); err != nil {
			t.Fatalf("%s 应保留: %v", keep, err)
		}
	}
	for _, gone := range []string{"page-9.png", "page-10.png"} {
		if _, err := os.Stat(filepath.Join(dir, gone)); !os.IsNotExist(err) {
			t.Fatalf("%s 应被清掉", gone)
		}
	}
	// lo=0 = 清全部（全档渲染语义）
	removeRenderedPages(prefix)
	for _, n := range []string{"page-1.png", "page-2.png", "page-46.png"} {
		if _, err := os.Stat(filepath.Join(dir, n)); !os.IsNotExist(err) {
			t.Fatalf("全清后 %s 应不存在", n)
		}
	}
	if _, err := os.Stat(filepath.Join(dir, "other.txt")); err != nil {
		t.Fatalf("非页文件不应被清")
	}
}
