package diagtools

// chartgen_newtypes_test.go — 2026-12-23 太化南厂反馈批新增 chart 面的单测：
// waterfall / tornado 参数校验（纯函数）+ 真渲染冒烟（Python+matplotlib 在位
// 才跑，缺席跳过——与生产同链路）。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseChartInputNewTypes(t *testing.T) {
	// waterfall：单系列合法；带 series 拒绝
	if _, err := parseChartInput(mustJSON(t, map[string]any{
		"labels": []string{"中标价", "量差", "价差"}, "values": []float64{100, -20, 15}, "chart_type": "waterfall",
	})); err != nil {
		t.Fatalf("waterfall 单系列应合法: %v", err)
	}
	if _, err := parseChartInput(mustJSON(t, map[string]any{
		"labels": []string{"a"}, "values": []float64{1}, "chart_type": "waterfall",
		"series": []map[string]any{{"values": []float64{1}}},
	})); err == nil {
		t.Fatalf("waterfall 带 series 应拒绝")
	}
	// tornado：恰 2 系列；1 个或 3 个拒绝；缺 series 拒绝
	base := map[string]any{"labels": []string{"人工", "药剂"}, "chart_type": "tornado"}
	two := cloneMap(base)
	two["series"] = []map[string]any{
		{"name": "低", "values": []float64{90, 40}},
		{"name": "高", "values": []float64{110, 60}},
	}
	if _, err := parseChartInput(mustJSON(t, two)); err != nil {
		t.Fatalf("tornado 两系列应合法: %v", err)
	}
	one := cloneMap(base)
	one["series"] = []map[string]any{{"name": "低", "values": []float64{90, 40}}}
	if _, err := parseChartInput(mustJSON(t, one)); err == nil {
		t.Fatalf("tornado 单系列应拒绝")
	}
	if _, err := parseChartInput(mustJSON(t, base)); err == nil {
		t.Fatalf("tornado 缺 series 应拒绝")
	}
	// 未知类型仍拒绝
	if _, err := parseChartInput(mustJSON(t, map[string]any{
		"labels": []string{"a"}, "values": []float64{1}, "chart_type": "bridge3d",
	})); err == nil {
		t.Fatalf("未知类型应拒绝")
	}
}

func mustJSON(t *testing.T, v any) json.RawMessage {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return raw
}

func cloneMap(m map[string]any) map[string]any {
	out := map[string]any{}
	for k, v := range m {
		out[k] = v
	}
	return out
}

// TestChartGenNewTypesRender 真渲染冒烟：waterfall（show_total+thousands）与
// tornado（baseline），断言产出文件与图中文本清单回执。Python/matplotlib 缺席
// 时跳过（与生产环境同一探测）。
func TestChartGenNewTypesRender(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skipf("python+matplotlib 不在位，跳过真渲染: %v", err)
	}
	dir := t.TempDir()
	g := chartGen{workDir: dir}

	// workspace=临时目录（2026-12-26 审计 B5 起新口径）：相对 output 须带会话
	// 工作区锚——落点=workspace 下（此前静默落 workDir/启动根）。
	wfRaw := mustJSON(t, map[string]any{
		"labels":     []string{"中标价", "量差", "价差", "取费"},
		"values":     []float64{100, -20, 15, -5},
		"chart_type": "waterfall", "title": "量差归因", "output": "wf.png",
		"workspace":  dir,
		"show_total": true, "thousands": true, "width_in": 6.3, "height_in": 3.5,
	})
	out, err := g.Execute(t.Context(), wfRaw)
	if err != nil {
		t.Fatalf("waterfall 渲染失败: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(dir, "wf.png")); serr != nil {
		t.Fatalf("waterfall 未产出文件: %v", serr)
	}
	if !strings.Contains(out, "图中文本") || !strings.Contains(out, "量差归因") {
		t.Fatalf("waterfall 回执应含图中文本清单与标题：%s", out)
	}

	tnRaw := mustJSON(t, map[string]any{
		"labels":     []string{"人工", "药剂", "处置"},
		"chart_type": "tornado", "title": "单因素敏感性", "output": "tn.png",
		"workspace": dir,
		"baseline":  100.0,
		"series": []map[string]any{
			{"name": "低情景", "values": []float64{90, 40, 70}},
			{"name": "高情景", "values": []float64{110, 60, 130}},
		},
		"width_in": 6.3, "height_in": 3.5,
	})
	out, err = g.Execute(t.Context(), tnRaw)
	if err != nil {
		t.Fatalf("tornado 渲染失败: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(dir, "tn.png")); serr != nil {
		t.Fatalf("tornado 未产出文件: %v", serr)
	}
	if !strings.Contains(out, "图中文本") {
		t.Fatalf("tornado 回执应含图中文本清单：%s", out)
	}
}
