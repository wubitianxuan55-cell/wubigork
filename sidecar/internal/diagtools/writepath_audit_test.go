package diagtools

// writepath_audit_test.go — 2026-12-26 审计 B5/B14 回归：
//   B5 chart_gen/diagram_gen 相对 output 的新文件落点口径（推不出锚即拒，不再
//   静默落启动根；缺省名同口径；workspace 锚下落点正确；绝对直通；Execute 与
//   WritePaths 同一解析）；
//   B14 waterfall 连接线跑到底（含末根因素柱→合计柱）与 tornado 恒零表达式
//   删除（内嵌脚本源码级断言，真渲染冒烟走 chartgen_newtypes_test）。

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/wspath"
)

func TestChartGenWritePathsAnchors(t *testing.T) {
	base := t.TempDir()
	ws := filepath.Join(base, "ws")
	boot := filepath.Join(base, "host-root")
	if err := os.MkdirAll(ws, 0o755); err != nil {
		t.Fatal(err)
	}
	g := chartGen{workDir: boot}

	// 相对 + 无锚 → 拒并指路（修前静默 Join 启动根落盘）。
	_, err := g.WritePaths(mustJSON(t, map[string]any{"output": "方案/图/x.png"}))
	if !errors.Is(err, wspath.ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") {
		t.Fatalf("相对 output 无锚应拒并指路: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(boot, "方案")); !os.IsNotExist(serr) {
		t.Fatalf("被拒调用不许在启动根下建目录: %v", serr)
	}

	// 缺省 chart.png 是相对名：推不出锚同样拒绝（口径本意）。
	_, err = g.WritePaths(mustJSON(t, map[string]any{}))
	if !errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("缺省 chart.png 相对名无锚应同口径拒: %v", err)
	}

	// 相对 + workspace → 锚下。
	paths, err := g.WritePaths(mustJSON(t, map[string]any{"output": "方案/图/x.png", "workspace": ws}))
	if err != nil || len(paths) != 1 || paths[0] != filepath.Join(ws, "方案", "图", "x.png") {
		t.Fatalf("workspace 锚下落点: %v err=%v", paths, err)
	}

	// 绝对 → 直通。
	abs := filepath.Join(base, "elsewhere", "y.png")
	paths, err = g.WritePaths(mustJSON(t, map[string]any{"output": abs}))
	if err != nil || paths[0] != filepath.Clean(abs) {
		t.Fatalf("绝对路径直通: %v err=%v", paths, err)
	}
}

func TestDiagramGenWritePathsAnchors(t *testing.T) {
	base := t.TempDir()
	ws := filepath.Join(base, "ws")
	boot := filepath.Join(base, "host-root")
	if err := os.MkdirAll(ws, 0o755); err != nil {
		t.Fatal(err)
	}
	g := diagramGen{workDir: boot}

	// 相对 + 无锚 → 拒（缺省 diagram.png 同口径）。
	for _, args := range []map[string]any{
		{"output": "方案/图/d.png"},
		{},
	} {
		if _, err := g.WritePaths(mustJSON(t, args)); !errors.Is(err, wspath.ErrNoWorkspace) {
			t.Fatalf("相对 output 无锚应拒: %v err=%v", args, err)
		}
	}

	// 相对 + workspace：主落点与 drawio 派生落点都在锚下。
	paths, err := g.WritePaths(mustJSON(t, map[string]any{
		"output": "方案/图/d.png", "workspace": ws, "drawio": true,
	}))
	if err != nil {
		t.Fatalf("带锚应通过: %v", err)
	}
	want := []string{
		filepath.Join(ws, "方案", "图", "d.png"),
		filepath.Join(ws, "方案", "图", "d.drawio"),
	}
	if len(paths) != 2 || paths[0] != want[0] || paths[1] != want[1] {
		t.Fatalf("落点 = %v，要 %v", paths, want)
	}

	// 显式 drawio_output 相对路径同样按锚解析。
	paths, err = g.WritePaths(mustJSON(t, map[string]any{
		"output": "方案/图/d.png", "workspace": ws, "drawio": true,
		"drawio_output": "方案/图/d2.drawio",
	}))
	if err != nil || paths[1] != filepath.Join(ws, "方案", "图", "d2.drawio") {
		t.Fatalf("显式 drawio_output 应按锚解析: %v err=%v", paths, err)
	}

	// 绝对 → 直通。
	abs := filepath.Join(base, "elsewhere", "d3.png")
	paths, err = g.WritePaths(mustJSON(t, map[string]any{"output": abs}))
	if err != nil || paths[0] != filepath.Clean(abs) {
		t.Fatalf("绝对路径直通: %v err=%v", paths, err)
	}
}

// TestDiagramGenExecuteRejectsRelativeWithoutAnchor Execute 层同一闸——拒绝在
// 渲染前发生（不需要 python/matplotlib），保证回执落点与 WritePaths 一致。
func TestDiagramGenExecuteRejectsRelativeWithoutAnchor(t *testing.T) {
	g := diagramGen{workDir: t.TempDir()}
	_, err := g.Execute(t.Context(), mustJSON(t, map[string]any{
		"nodes":  []map[string]any{{"id": "a", "label": "甲"}},
		"output": "d.png",
	}))
	if !errors.Is(err, wspath.ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") {
		t.Fatalf("Execute 相对 output 无锚应拒并指路: %v", err)
	}
}

// TestChartGenExecuteRejectsRelativeWithoutAnchor chart_gen Execute 同闸。
func TestChartGenExecuteRejectsRelativeWithoutAnchor(t *testing.T) {
	g := chartGen{workDir: t.TempDir()}
	_, err := g.Execute(t.Context(), mustJSON(t, map[string]any{
		"labels": []string{"一", "二"}, "values": []float64{1, 2},
		"chart_type": "bar",
		"output":     "c.png",
	}))
	if !errors.Is(err, wspath.ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") {
		t.Fatalf("Execute 相对 output 无锚应拒并指路: %v", err)
	}
}

// TestChartScriptWaterfallConnectorAndTornado B14 内嵌脚本源码级断言：
// 连接线循环跑到 len(cats)（末根因素柱→合计柱不悬空）、tornado 恒零表达式删除。
func TestChartScriptWaterfallConnectorAndTornado(t *testing.T) {
	if !strings.Contains(chartScript, "if i + 1 < len(cats):") {
		t.Fatalf("waterfall 连接线应跑到 len(cats)（含末根因素柱→合计柱）")
	}
	if strings.Contains(chartScript, "(0 if lo[i] >= base else 0)") {
		t.Fatalf("tornado 文本定位的恒零表达式应删除")
	}
}
