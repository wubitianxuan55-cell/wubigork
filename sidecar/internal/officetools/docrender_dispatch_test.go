package officetools

// docrender_dispatch_test.go — doc_render 对 pages 解析后的分派回归（2026-12-26
// 审计 A4④）：多段 → RenderPDFPageSegments；单段 → RenderPDFPageBounded（只清
// 区间）；全档 → RenderPDFPagesAll（不预清）——E2 修复此前只覆盖多段，单段与
// 全档仍走 RenderPDFPageRange 清整目录。渲染入口用桩替身记录分派（渲染本体的
// 清页口径在 docmd/render_clear_test.go 验）。

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

func TestDocRenderPageDispatch(t *testing.T) {
	dir := t.TempDir()
	pdf := filepath.Join(dir, "doc.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-fake\n"), 0o644); err != nil {
		t.Fatalf("栽文档失败: %v", err)
	}
	tool := NewDocRenderTool(dir)
	var calls []string
	oldSeg, oldBound, oldAll := renderSegmentsFn, renderBoundedFn, renderAllFn
	renderSegmentsFn = func(_ context.Context, _, prefix string, _ int, _ [][2]int) ([]string, error) {
		calls = append(calls, "segments")
		return []string{prefix + "-1.png"}, nil
	}
	renderBoundedFn = func(_ context.Context, _, prefix string, _, first, last int) ([]string, error) {
		calls = append(calls, fmt.Sprintf("bounded:%d-%d", first, last))
		return []string{prefix + "-1.png"}, nil
	}
	renderAllFn = func(_ context.Context, _, prefix string, _ int) ([]string, error) {
		calls = append(calls, "all")
		return []string{prefix + "-1.png"}, nil
	}
	t.Cleanup(func() { renderSegmentsFn, renderBoundedFn, renderAllFn = oldSeg, oldBound, oldAll })

	cases := map[string]string{
		"":          "all",
		"3":         "bounded:3-3",
		"2-5":       "bounded:2-5",
		"1-3,10,46": "segments",
	}
	for pages, want := range cases {
		calls = nil
		args := fmt.Sprintf(`{"path":%q`, pdf)
		if pages != "" {
			args += fmt.Sprintf(`,"pages":%q`, pages)
		}
		args += `}`
		if _, err := tool.Execute(context.Background(), json.RawMessage(args)); err != nil {
			t.Fatalf("pages=%q Execute 失败: %v", pages, err)
		}
		if len(calls) != 1 || calls[0] != want {
			t.Fatalf("pages=%q 应分派 %s，得到 %v", pages, want, calls)
		}
	}
}
