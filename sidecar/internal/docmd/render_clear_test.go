package docmd

// render_clear_test.go — 渲染三入口的清页口径回归（2026-12-26 审计 A4，E2 修复
// 只覆盖多段且多段按跨度清）：
//   - 多段：逐段清该段区间——"1-3,10,46" 不再按跨度 [1,46] 把空档 4-9、11-45
//     一起清掉（那恰是并行调用区间时依旧互踩）；
//   - 单段（RenderPDFPageBounded 新入口）：只清请求区间；
//   - 全档（RenderPDFPagesAll 新入口）：不预清，渲染完只删超出产出最大页码的旧页。
// pdftoppm 用 seam 桩替身（不真调 poppler），同 render_range_test.go 的只测
// 清页逻辑之法。

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

// fakePdftoppm 给 [first,last] 造「page-N.png」假页（first<=0=全档，产 1..5），
// 契约与 runPdftoppm 一致（按页序返回路径）。
func fakePdftoppm(_ context.Context, _, _, prefix string, _, first, last int) ([]string, error) {
	if first < 1 {
		first = 1
	}
	if last < 1 {
		last = 5
	}
	var out []string
	for n := first; n <= last; n++ {
		name := fmt.Sprintf("%s-%d.png", prefix, n)
		if err := os.WriteFile(name, []byte("new"), 0o644); err != nil {
			return nil, err
		}
		out = append(out, name)
	}
	return out, nil
}

func seedPages(t *testing.T, prefix string, ns []int) {
	t.Helper()
	for _, n := range ns {
		if err := os.WriteFile(fmt.Sprintf("%s-%d.png", prefix, n), []byte("old"), 0o644); err != nil {
			t.Fatalf("栽页失败: %v", err)
		}
	}
}

func pngExists(prefix string, n int) bool {
	_, err := os.Stat(fmt.Sprintf("%s-%d.png", prefix, n))
	return err == nil
}

func stubPdftoppmRun(t *testing.T) {
	t.Helper()
	old := pdftoppmRun
	pdftoppmRun = fakePdftoppm
	t.Cleanup(func() { pdftoppmRun = old })
}

func TestRenderPDFPageSegmentsClearsPerSegment(t *testing.T) {
	dir := t.TempDir()
	prefix := filepath.Join(dir, "page")
	gaps := []int{}
	for n := 4; n <= 9; n++ {
		gaps = append(gaps, n)
	}
	for n := 11; n <= 45; n++ {
		gaps = append(gaps, n)
	}
	seedPages(t, prefix, append(append([]int{1, 2, 3, 10, 46}, gaps...), 11))
	stubPdftoppmRun(t)
	segs := [][2]int{{1, 3}, {10, 10}, {46, 46}}
	pngs, err := RenderPDFPageSegments(context.Background(), "fake.pdf", prefix, 110, segs)
	if err != nil {
		t.Fatalf("多段渲染失败: %v", err)
	}
	if len(pngs) != 5 {
		t.Fatalf("三段应去重合并出 5 页，得到 %d", len(pngs))
	}
	for _, n := range gaps {
		if !pngExists(prefix, n) {
			t.Fatalf("空档页 %d 被清（按跨度清会踩掉并行调用的其他区间）", n)
		}
	}
	raw, _ := os.ReadFile(fmt.Sprintf("%s-2.png", prefix))
	if string(raw) != "new" {
		t.Fatalf("区间内旧页应被新产出覆盖")
	}
}

func TestRenderPDFPageBoundedClearsOnlyRange(t *testing.T) {
	dir := t.TempDir()
	prefix := filepath.Join(dir, "page")
	seedPages(t, prefix, []int{2, 5, 7, 9})
	stubPdftoppmRun(t)
	pngs, err := RenderPDFPageBounded(context.Background(), "fake.pdf", prefix, 110, 2, 5)
	if err != nil {
		t.Fatalf("单段渲染失败: %v", err)
	}
	if len(pngs) != 4 {
		t.Fatalf("区间 2..5 应产出 4 页，得到 %d", len(pngs))
	}
	for _, n := range []int{7, 9} {
		if !pngExists(prefix, n) {
			t.Fatalf("区间外旧页 %d 应保留（整目录清会踩掉别的并发调用）", n)
		}
	}
	raw, _ := os.ReadFile(fmt.Sprintf("%s-2.png", prefix))
	if string(raw) != "new" {
		t.Fatalf("区间内旧页应被覆盖")
	}
}

func TestRenderPDFPagesAllRemovesOnlyBeyondMax(t *testing.T) {
	dir := t.TempDir()
	prefix := filepath.Join(dir, "page")
	// 旧态：1..5（会被全档产出覆盖）、8（超出新页数，渲染后删）
	seedPages(t, prefix, []int{1, 2, 3, 4, 5, 8})
	stubPdftoppmRun(t)
	pngs, err := RenderPDFPagesAll(context.Background(), "fake.pdf", prefix, 110)
	if err != nil {
		t.Fatalf("全档渲染失败: %v", err)
	}
	if len(pngs) != 5 {
		t.Fatalf("全档应产出 5 页，得到 %d", len(pngs))
	}
	if pngExists(prefix, 8) {
		t.Fatalf("超出产出最大页码的旧页 8 应被删（removeRenderedPagesAfter）")
	}
	raw, _ := os.ReadFile(fmt.Sprintf("%s-1.png", prefix))
	if string(raw) != "new" {
		t.Fatalf("本档产出应覆盖同名旧页")
	}
}

func TestRemoveRenderedPagesAfterBoundary(t *testing.T) {
	dir := t.TempDir()
	prefix := filepath.Join(dir, "page")
	seedPages(t, prefix, []int{3, 4, 10})
	removeRenderedPagesAfter(prefix, 0)
	if !pngExists(prefix, 10) {
		t.Fatalf("max<=0 应不动任何页")
	}
	removeRenderedPagesAfter(prefix, 4)
	if !pngExists(prefix, 3) || !pngExists(prefix, 4) {
		t.Fatalf("页码 <= max 应保留")
	}
	if pngExists(prefix, 10) {
		t.Fatalf("页码 > max 应删除")
	}
}
