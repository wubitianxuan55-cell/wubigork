package officetools

// docrender_clamp_test.go — doc_render dpi 越界钳制的回执明示（2026-12-27 工具
// 自测反馈：dpi=401 此前既不拒也不钳，pdftoppm 按 401 真渲、回执原样回 401）。
// 口径：越界被钳 → 回执 clamp_notes 带「⚠ 参数已钳制：dpi <from>→<to>」，dpi
// 字段恒写生效值；缺省（≤0）与恰好等于上限不算钳制、不提示。渲染入口用桩替身
// （同 docrender_dispatch_test.go），不依赖真 LibreOffice / pdftoppm。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// stubDocRenderRenderers 堵住三个渲染缝并记录收到的 dpi。
func stubDocRenderRenderers(t *testing.T) (dpi func() int) {
	oldSeg, oldBound, oldAll := renderSegmentsFn, renderBoundedFn, renderAllFn
	got := -1
	renderSegmentsFn = func(_ context.Context, _ string, prefix string, dpi int, _ [][2]int) ([]string, error) {
		got = dpi
		return []string{prefix + "-1.png"}, nil
	}
	renderBoundedFn = func(_ context.Context, _ string, prefix string, dpi, _, _ int) ([]string, error) {
		got = dpi
		return []string{prefix + "-1.png"}, nil
	}
	renderAllFn = func(_ context.Context, _ string, prefix string, dpi int) ([]string, error) {
		got = dpi
		return []string{prefix + "-1.png"}, nil
	}
	t.Cleanup(func() { renderSegmentsFn, renderBoundedFn, renderAllFn = oldSeg, oldBound, oldAll })
	return func() int { return got }
}

func TestDocRenderDPIClampNotes(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "a.pdf")
	if err := os.WriteFile(src, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	dpiSeen := stubDocRenderRenderers(t)
	d := NewDocRenderTool(dir)

	// 正例：dpi=401 越上限 → 渲染按 400 走、回执 dpi 字段是生效值、带钳制提示。
	out, err := d.Execute(context.Background(), json.RawMessage(`{"path":"a.pdf","dpi":401}`))
	if err != nil {
		t.Fatal(err)
	}
	if dpiSeen() != 400 {
		t.Fatalf("渲染应按钳后的 400dpi 走，实得 %d", dpiSeen())
	}
	if !strings.Contains(out, `"dpi":400`) {
		t.Fatalf("回执 dpi 字段应是生效值 400:\n%s", out)
	}
	if !strings.Contains(out, "⚠ 参数已钳制：dpi 401→400") {
		t.Fatalf("回执应含钳制提示:\n%s", out)
	}
}

func TestDocRenderNoClampNotesOnNormalDPI(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "a.pdf")
	if err := os.WriteFile(src, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	_ = stubDocRenderRenderers(t)
	d := NewDocRenderTool(dir)
	for _, args := range []string{
		`{"path":"a.pdf"}`,
		`{"path":"a.pdf","dpi":0}`,
		`{"path":"a.pdf","dpi":110}`,
		`{"path":"a.pdf","dpi":400}`,
	} {
		out, err := d.Execute(context.Background(), json.RawMessage(args))
		if err != nil {
			t.Fatalf("%s: %v", args, err)
		}
		var resp map[string]any
		if err := json.Unmarshal([]byte(out), &resp); err != nil {
			t.Fatalf("%s: 回执不是合法 JSON: %v", args, err)
		}
		if _, ok := resp["clamp_notes"]; ok {
			t.Fatalf("%s 不应带 clamp_notes:\n%s", args, out)
		}
		if strings.Contains(out, "参数已钳制") {
			t.Fatalf("%s 不应提示钳制:\n%s", args, out)
		}
	}
}

// TestDocRenderSchemaDPIMaxDocumented schema 的 dpi 描述必须写明上限（行为与
// 描述一致的契约面——此前描述与实现脱节：描述不说上限、实现不钳）。
func TestDocRenderSchemaDPIMaxDocumented(t *testing.T) {
	d := NewDocRenderTool(t.TempDir())
	var probe struct {
		Properties map[string]struct {
			Description string `json:"description"`
		} `json:"properties"`
	}
	if err := json.Unmarshal(d.Schema(), &probe); err != nil {
		t.Fatalf("doc_render schema 不是合法 JSON: %v", err)
	}
	desc, ok := probe.Properties["dpi"]
	if !ok {
		t.Fatal("doc_render schema 缺 dpi")
	}
	if !strings.Contains(desc.Description, "最高 400") {
		t.Fatalf("dpi 描述必须写明「最高 400」：%s", desc.Description)
	}
}
