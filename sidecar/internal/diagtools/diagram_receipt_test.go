package diagtools

// diagram_receipt_test.go — 2026-12-24 太化南厂基坑支护实测反馈批新增：
// A) show_title 缺省不画图内标题（回执 texts 清单核对），true 时画；
// B) 数字量纲片段整体不拆——从 diagramScript 按标记整段抽取 wrap_kinsoku 真跑
//    （测试与生产同一份源码，不复制算法出第二真相）；
// C) 回执 wrapped / print_scale / 图中文本清单与落纸字号警告。
// 真渲染依赖 Python+matplotlib，缺席跳过（与生产同链路，同 chartgen_newtypes_test）。

import (
	"encoding/json"
	"fmt"
	"math"
	"os/exec"
	"strings"
	"testing"

	"gaea-sidecar/internal/proc"
)

// extractWrapBlock 从 diagramScript 里按标记抽出折行实现源码（含 _NUMFRAG_RE）。
func extractWrapBlock() (string, error) {
	const begin, end = "# __WRAP_BLOCK_BEGIN__", "# __WRAP_BLOCK_END__"
	i := strings.Index(diagramScript, begin)
	j := strings.Index(diagramScript, end)
	if i < 0 || j < 0 || j < i {
		return "", fmt.Errorf("diagramScript 缺折行块标记（begin=%d end=%d）", i, j)
	}
	return diagramScript[i+len(begin) : j], nil
}

// TestWrapBlockMarkers 标记必须成对且包住折行实现（B 的抽取前提；纯 Go 常跑）。
func TestWrapBlockMarkers(t *testing.T) {
	block, err := extractWrapBlock()
	if err != nil {
		t.Fatalf("抽取折行块失败: %v", err)
	}
	for _, need := range []string{"def wrap_kinsoku", "def _wrap_one", "def _fit_chars", "_NUMFRAG_RE", "def _avoid_numfrag_break"} {
		if !strings.Contains(block, need) {
			t.Fatalf("折行块缺 %q（标记位置被移动？）", need)
		}
	}
}

// TestWrapKinsokuNumberUnitProtection B：真跑 Python wrap_kinsoku。预算自标定
// ——取「片段内部两处相邻前缀宽度」的中点，保证未经保护时实测折点必然落在
// 「-9.0 m」片段内部（负向场景）；有保护时 -9.0 m 必须完整落在同一行，且各行
// 拼接回原串（不丢字）。
func TestWrapKinsokuNumberUnitProtection(t *testing.T) {
	py, err := resolvePythonWithMatplotlib()
	if err != nil {
		t.Skipf("python+matplotlib 不在位，跳过真渲染: %v", err)
	}
	block, err := extractWrapBlock()
	if err != nil {
		t.Fatalf("%v", err)
	}
	script := `
import json, re, sys
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.font_manager as fm
for font in ['Microsoft YaHei', 'SimHei', 'Noto Sans CJK SC', 'PingFang SC']:
    try:
        fm.findfont(font, fallback_to_default=False)
        plt.rcParams['font.sans-serif'] = [font]
        plt.rcParams['axes.unicode_minus'] = False
        break
    except Exception:
        continue
DPI = 100
_mfig = plt.figure(figsize=(1, 1), dpi=DPI)
_mfig.canvas.draw()
_mr = _mfig.canvas.get_renderer()
def text_inch(s, fontsize):
    t = _mfig.text(0.5, 0.5, str(s), fontsize=fontsize)
    bb = t.get_window_extent(renderer=_mr)
    t.remove()
    return bb.width / DPI, bb.height / DPI
` + block + `
s = '标高约-9.0 m平台'
# 自标定预算：让未保护的实测折点恰好落在「-9.0 m」内部（.0 与 m 之间）
budget = (text_inch('标高约-9.0 ', 12)[0] + text_inch('标高约-9.0 m', 12)[0]) / 2.0
print(json.dumps({
    'cal': wrap_kinsoku(s, budget, 12).split('\n'),
    'narrow': wrap_kinsoku('约-9.0 m平台开挖至设计标高', 1.2, 12).split('\n'),
}, ensure_ascii=False))
`
	cmd := exec.Command(py, "-c", script)
	cmd.Env = proc.CommandEnv()
	proc.HideWindow(cmd)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("wrap 探针执行失败: %v\n输出: %s", err, truncateRunes(string(out), 800))
	}
	var res struct {
		Cal    []string `json:"cal"`
		Narrow []string `json:"narrow"`
	}
	if err := json.Unmarshal(out, &res); err != nil {
		t.Fatalf("wrap 探针输出解析失败: %v\n输出: %s", err, truncateRunes(string(out), 800))
	}
	const (
		calS    = "标高约-9.0 m平台"
		narrowS = "约-9.0 m平台开挖至设计标高"
	)
	// 拼接回原串：折行只许切、不许丢字
	if strings.Join(res.Cal, "") != calS {
		t.Fatalf("自标定预算折行丢字: %q", res.Cal)
	}
	if strings.Join(res.Narrow, "") != narrowS {
		t.Fatalf("窄预算折行丢字: %q", res.Narrow)
	}
	// -9.0 m 必须完整落在同一行（不得某行以片段前半截结尾、下行以 .0 / m 开头）
	for name, lines := range map[string][]string{"cal": res.Cal, "narrow": res.Narrow} {
		intact := false
		for _, ln := range lines {
			if strings.Contains(ln, "-9.0 m") {
				intact = true
				break
			}
		}
		if !intact {
			t.Fatalf("%s 预算下数字量纲片段被拆开: %q", name, lines)
		}
	}
	// 自标定场景的保护路径：折点被挪到片段起点 → 首行只到「约」之前
	if res.Cal[0] != "标高约" {
		t.Fatalf("自标定预算下首行应止于片段起点（=标高约），得到 %q", res.Cal)
	}
}

// TestFigurePrintWarnFormatting 落纸字号警告的纯格式化断言（不依赖渲染）。
func TestFigurePrintWarnFormatting(t *testing.T) {
	low := figurePrintScale{
		FigWidthIn: 10.4, MinFontPt: 9,
		At16_6: figurePrintFit{Scale: 0.628, MinFontPt: 5.65},
		At14:   figurePrintFit{Scale: 0.53, MinFontPt: 4.77},
	}
	// 5.65pt 展示为 5.7pt 依赖浮点尾数，这里只断言关键短语与建议透传
	w := figurePrintWarn(low, "建议减少节点/加大画布字号或拆图")
	if w == "" || !strings.Contains(w, "按 16.6cm 版心插入后图内最小字号仅约") ||
		!strings.Contains(w, "低于 6.5pt") || !strings.Contains(w, "建议减少节点/加大画布字号或拆图") {
		t.Fatalf("低于下限应给完整警告: %q", w)
	}
	ok := figurePrintScale{FigWidthIn: 6.3, MinFontPt: 9, At16_6: figurePrintFit{Scale: 1.037, MinFontPt: 9.33}}
	if got := figurePrintWarn(ok, "x"); got != "" {
		t.Fatalf("达标不应警告: %q", got)
	}
	zero := figurePrintScale{}
	if got := figurePrintWarn(zero, "x"); got != "" {
		t.Fatalf("数据缺失不应警告: %q", got)
	}
}

// TestDiagramGenShowTitleReceipt A+C 真渲染冒烟：缺省图内不含标题文本；
// show_title=true 含标题；回执带 wrapped / print_scale / texts。
func TestDiagramGenShowTitleReceipt(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skipf("python+matplotlib 不在位，跳过真渲染: %v", err)
	}
	dir := t.TempDir()
	g := diagramGen{workDir: dir}
	title := "太化南厂基坑支护总体流程"
	longLabel := "第一区段基坑支护结构剖面（约-9.0 m平台开挖至设计标高段）"
	// workspace=临时目录（2026-12-26 审计 B5 起新口径）：相对 output 须带会话
	// 工作区锚——落点=workspace 下（此前静默落 workDir/启动根）。
	base := map[string]any{
		"title":     title,
		"kind":      "framework",
		"workspace": dir,
		"nodes": []map[string]any{
			{"id": "a", "label": longLabel, "level": 0},
			{"id": "b", "label": "第二区段支护", "level": 1},
			{"id": "c", "label": "验收", "level": 2},
		},
	}

	run := func(t *testing.T, extra map[string]any, output string) map[string]any {
		t.Helper()
		args := cloneMap(base)
		for k, v := range extra {
			args[k] = v
		}
		args["output"] = output
		out, err := g.Execute(t.Context(), mustJSON(t, args))
		if err != nil {
			t.Fatalf("diagram_gen 渲染失败: %v", err)
		}
		var res map[string]any
		if err := json.Unmarshal([]byte(out), &res); err != nil {
			t.Fatalf("回执解析失败: %v\n%s", err, truncateRunes(out, 800))
		}
		return res
	}

	res := run(t, nil, "d_default.png")
	textsOf := func(res map[string]any) []string {
		t.Helper()
		raw, _ := res["texts"].([]any)
		out := make([]string, 0, len(raw))
		for _, v := range raw {
			out = append(out, v.(string))
		}
		return out
	}
	texts := textsOf(res)
	for _, tx := range texts {
		if tx == title {
			t.Fatalf("缺省 show_title 不应把标题画进图内，texts=%q", texts)
		}
	}
	// wrapped：长标签节点折成 ≥2 行，lines 拼回原串
	wrapped, _ := res["wrapped"].([]any)
	if len(wrapped) == 0 {
		t.Fatalf("长标签应产生 wrapped 清单，回执=%s", truncateRunes(string(mustJSON(t, res)), 600))
	}
	found := false
	for _, it := range wrapped {
		item, _ := it.(map[string]any)
		if item["node"] != "a" {
			continue
		}
		found = true
		var lines []string
		for _, l := range item["lines"].([]any) {
			lines = append(lines, l.(string))
		}
		if len(lines) < 2 {
			t.Fatalf("节点 a 应折成 ≥2 行: %q", lines)
		}
		if strings.Join(lines, "") != longLabel {
			t.Fatalf("节点 a 折行丢字: %q", lines)
		}
		if !containsAnyLine(lines, "-9.0 m") {
			t.Fatalf("节点 a 的 -9.0 m 片段被拆开: %q", lines)
		}
	}
	if !found {
		t.Fatalf("wrapped 清单缺节点 a: %v", wrapped)
	}
	// print_scale：落纸字号 = 图内最小字号 × 比例，两档都在
	ps, _ := res["print_scale"].(map[string]any)
	if ps == nil {
		t.Fatalf("回执缺 print_scale")
	}
	if w, _ := ps["fig_width_in"].(float64); w <= 0 {
		t.Fatalf("print_scale.fig_width_in 应 > 0: %v", ps["fig_width_in"])
	}
	assertPrintFit(t, ps, "at_16_6cm")
	assertPrintFit(t, ps, "at_14cm")
	if lw, _ := res["layout_warning"].(string); lw == "" {
		t.Fatalf("layout_warning 不应为空")
	}

	res2 := run(t, map[string]any{"show_title": true}, "d_titled.png")
	if !containsString(textsOf(res2), title) {
		t.Fatalf("show_title=true 应把标题画进图内，texts=%q", textsOf(res2))
	}
}

func assertPrintFit(t *testing.T, ps map[string]any, key string) {
	t.Helper()
	fit, _ := ps[key].(map[string]any)
	if fit == nil {
		t.Fatalf("print_scale 缺 %s", key)
	}
	scale, _ := fit["scale"].(float64)
	mfp, _ := fit["min_font_pt"].(float64)
	base, _ := ps["min_font_pt"].(float64)
	if scale <= 0 {
		t.Fatalf("%s.scale 应 > 0: %v", key, fit)
	}
	if math.Abs(mfp-base*scale) > 0.05 || mfp <= 0 {
		t.Fatalf("%s 落纸字号与 图内最小×比例 不符: min_font_pt=%v scale=%v base=%v", key, mfp, scale, base)
	}
}

func containsAnyLine(lines []string, sub string) bool {
	for _, ln := range lines {
		if strings.Contains(ln, sub) {
			return true
		}
	}
	return false
}

func containsString(list []string, s string) bool {
	for _, v := range list {
		if v == s {
			return true
		}
	}
	return false
}

// TestChartGenPrintScaleReceipt C：缺省 10in 宽的 bar 图最小 9pt 落纸约 5.9pt，
// 必触发警告并带重出建议；6.3in 档不触发且回执带落纸字号行。
func TestChartGenPrintScaleReceipt(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skipf("python+matplotlib 不在位，跳过真渲染: %v", err)
	}
	dir := t.TempDir()
	g := chartGen{workDir: dir}
	// workspace=临时目录（2026-12-26 审计 B5 起新口径）：相对 output 须带锚。
	base := map[string]any{
		"labels": []string{"一", "二", "三"}, "values": []float64{3, 1, 2},
		"chart_type": "bar",
		"workspace":  dir,
	}
	wide := cloneMap(base)
	wide["output"] = "c_wide.png"
	out, err := g.Execute(t.Context(), mustJSON(t, wide))
	if err != nil {
		t.Fatalf("chart_gen 渲染失败: %v", err)
	}
	if !strings.Contains(out, "按 16.6cm 版心插入后图内最小字号仅约") ||
		!strings.Contains(out, "低于 6.5pt") || !strings.Contains(out, "width_in≈6.3") {
		t.Fatalf("10in 宽图应触发落纸字号警告: %s", out)
	}
	fit := cloneMap(base)
	fit["output"] = "c_fit.png"
	fit["width_in"] = 6.3
	fit["height_in"] = 3.5
	out, err = g.Execute(t.Context(), mustJSON(t, fit))
	if err != nil {
		t.Fatalf("chart_gen 渲染失败: %v", err)
	}
	if strings.Contains(out, "低于 6.5pt") {
		t.Fatalf("6.3in 图不应触发落纸字号警告: %s", out)
	}
	if !strings.Contains(out, "落纸字号（16.6cm 版心）") {
		t.Fatalf("6.3in 图回执应带落纸字号行: %s", out)
	}
}
