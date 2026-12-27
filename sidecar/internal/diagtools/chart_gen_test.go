package diagtools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseChartInputValidation(t *testing.T) {
	valid := func(s string) json.RawMessage { return json.RawMessage(s) }

	cases := []struct {
		name    string
		args    string
		wantErr string // "" = 应通过
	}{
		{"labels 缺失", `{"values":[1,2]}`, "labels 不能为空"},
		{"单系列长度不一致", `{"labels":["a","b"],"values":[1]}`, "长度不一致"},
		{"values 缺失", `{"labels":["a","b"]}`, "values 不能为空"},
		{"未知类型", `{"labels":["a"],"values":[1],"chart_type":"radar"}`, "未知 chart_type"},
		{"grouped_bar 缺 series", `{"labels":["a","b"],"values":[1,2],"chart_type":"grouped_bar"}`, "需要 series"},
		{"stacked_bar 缺 series", `{"labels":["a","b"],"values":[1,2],"chart_type":"stacked_bar"}`, "需要 series"},
		{"pie 不支持 series", `{"labels":["a","b"],"series":[{"values":[1,2]}],"chart_type":"pie"}`, "不支持 series"},
		{"hbar 不支持 series", `{"labels":["a","b"],"series":[{"values":[1,2]}],"chart_type":"hbar"}`, "不支持 series"},
		{"series 长度不一致", `{"labels":["a","b"],"chart_type":"grouped_bar","series":[{"name":"X","values":[1]},{"name":"Y","values":[1,2]}]}`, "series[0]"},
		{"单系列 bar 合法", `{"labels":["a","b"],"values":[1,2]}`, ""},
		{"多系列 grouped_bar 合法", `{"labels":["a","b"],"chart_type":"grouped_bar","series":[{"name":"X","values":[1,2]},{"name":"Y","values":[3,4]}]}`, ""},
		{"多系列 stacked_bar 合法", `{"labels":["a","b"],"chart_type":"stacked_bar","series":[{"values":[1,2]}]}`, ""},
		{"bar+series 升级并列", `{"labels":["a","b"],"chart_type":"bar","series":[{"name":"X","values":[1,2]},{"name":"Y","values":[3,4]}]}`, ""},
		{"line+series 升级多折线", `{"labels":["a","b"],"chart_type":"line","series":[{"name":"X","values":[1,2]}]}`, ""},
		{"缺省类型为 bar", `{"labels":["a"],"values":[1]}`, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			p, err := parseChartInput(valid(tc.args))
			if tc.wantErr == "" {
				if err != nil {
					t.Fatalf("应通过却报错: %v", err)
				}
				if p.ChartType == "" {
					t.Fatalf("chart_type 应有缺省值")
				}
				return
			}
			if err == nil {
				t.Fatalf("应报错却通过了: %+v", p)
			}
			if !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("错误信息应含 %q，实际: %v", tc.wantErr, err)
			}
		})
	}
}

// 出图尺寸参数（2026-12-03 四坑之④）：缺省 10×6@150 不动（存量行为）；给了就
// 钳制进域；单系列/多系列两条解析路径都要走到钳制。
func TestParseChartInputSize(t *testing.T) {
	p, err := parseChartInput(json.RawMessage(`{"labels":["a","b"],"values":[1,2]}`))
	if err != nil || p.WidthIn != 10 || p.HeightIn != 6 || p.DPI != 150 {
		t.Fatalf("缺省尺寸应保持 10×6@150: %+v %v", p, err)
	}
	p, err = parseChartInput(json.RawMessage(`{"labels":["a","b"],"values":[1,2],"width_in":6.3,"height_in":3.5,"dpi":200}`))
	if err != nil || p.WidthIn != 6.3 || p.HeightIn != 3.5 || p.DPI != 200 {
		t.Fatalf("文档尺寸应原样采用: %+v %v", p, err)
	}
	p, err = parseChartInput(json.RawMessage(`{"labels":["a","b"],"chart_type":"grouped_bar","series":[{"values":[1,2]}],"width_in":99,"height_in":0.1,"dpi":9999}`))
	if err != nil || p.WidthIn != 20 || p.HeightIn != 1 || p.DPI != 300 {
		t.Fatalf("多系列路径越界尺寸应钳到 20×1@300: %+v %v", p, err)
	}
	p, err = parseChartInput(json.RawMessage(`{"labels":["a"],"values":[1],"width_in":-3,"height_in":-1,"dpi":10}`))
	if err != nil || p.WidthIn != 10 || p.HeightIn != 6 || p.DPI != 72 {
		t.Fatalf("非正值取缺省、dpi 钳下限: %+v %v", p, err)
	}
}

func TestFigureFontsPreferBoldCapableFamily(t *testing.T) {
	for name, script := range map[string]string{"chart_gen": chartScript, "diagram_gen": diagramScript} {
		if !strings.Contains(script, "for font in ['Microsoft YaHei', 'SimHei'") {
			t.Fatalf("%s must try Microsoft YaHei before single-weight SimHei", name)
		}
		if !strings.Contains(script, "font_note") || !strings.Contains(script, "无 bold 变体") {
			t.Fatalf("%s must surface bold-family fallback instead of warning-only degradation", name)
		}
	}
}

// 冒烟：真实渲染链（Python+matplotlib）跑一张多系列分组柱状图。
// 环境缺 Python/matplotlib 时跳过（与 diagram_gen 冒烟同口径）。
func TestChartGenMultiSeriesSmoke(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skip("python+matplotlib 不可用，跳过渲染冒烟")
	}
	out := filepath.Join(t.TempDir(), "grouped.png")
	args := map[string]interface{}{
		"title":      "分项单价对比",
		"chart_type": "grouped_bar",
		"labels":     []string{"人工费", "材料费", "机械费"},
		"series": []map[string]interface{}{
			{"name": "2025年", "values": []float64{120, 300, 80}},
			{"name": "2026年", "values": []float64{135, 340, 92}},
		},
		"output": out,
	}
	raw, _ := json.Marshal(args)
	res, err := (chartGen{}).Execute(context.Background(), raw)
	if err != nil {
		if strings.Contains(err.Error(), "matplotlib not installed") {
			t.Skip("matplotlib 不可用，跳过渲染冒烟")
		}
		t.Fatalf("Execute: %v", err)
	}
	// V4 断言：回执是 tool.WrapText 信封 JSON，取 r.OK / r.message 再比对文案
	// → V5 口径：diagtools 移植把 tool.WrapText→裸串（依据：diagtools 包头注释
	// 与 sidecar/README.md「机械改写」行），Execute 直接返回回执正文，文案断言
	// 原样落在裸串上；Execute 出错即 err != nil，不再有 ok=false 信封。
	if !strings.Contains(res, "系列: 2") {
		t.Fatalf("结果应含 系列: 2，实际: %s", res)
	}
	if !strings.Contains(res, "排版自检: 通过") {
		t.Fatalf("普通分组柱图应通过确定性排版体检，实际: %s", res)
	}
	info, err := os.Stat(out)
	if err != nil {
		t.Fatalf("output missing: %v", err)
	}
	if info.Size() == 0 {
		t.Fatalf("输出为空文件")
	}
}

// TestChartGenSingleSeriesRegression 回归锁（2026-11-08 闭锁测试逮到的生产
// bug）：Go json.Marshal 把 nil series 发成显式 null，脚本 .get('series', [])
// 的缺省值不生效 → len(None) 炸——单系列图表（bar/line/pie 等）此前全部失败。
// 修=脚本 `params.get('series') or []`；本测以生产形态（省略 series）钉住。
func TestChartGenSingleSeriesRegression(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skip("python 不可用，跳过渲染回归")
	}
	out := filepath.Join(t.TempDir(), "single.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"labels": []string{"一", "二", "三"}, "values": []float64{3, 5, 4},
		"chart_type": "bar", "title": "单系列回归", "output": out,
	})
	if _, err := (chartGen{}).Execute(context.Background(), raw); err != nil {
		if strings.Contains(err.Error(), "matplotlib not installed") {
			t.Skip("matplotlib 不可用，跳过渲染回归（nil series 修复已由脚本行保证）")
		}
		t.Fatalf("单系列 chart_gen 应成功（nil series=null 回归）: %v", err)
	}
}

// 回归锁（2026-12-27 方案场工具自测 fbmy5f38n7-0）：waterfall 带图内标题且有负值时，
// 负值数据标签此前一律放柱顶——瀑布的负值柱顶在累计高水位上，标签被顶进标题区，
// 排版自检报「-200 ↔ 标题 overlap=21%」。修=标签按符号分侧（负值放柱底下方）；
// 本测用反馈里的原参数钉「排版自检: 通过」。
func TestChartGenWaterfallNegativeLabelsClearTitle(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skip("python 不可用，跳过渲染回归")
	}
	out := filepath.Join(t.TempDir(), "waterfall.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"chart_type": "waterfall", "labels": []string{"基期", "工程量变化", "单价变化", "措施费"},
		"values": []float64{1200, 350, -200, 80}, "show_total": true, "thousands": true,
		"width_in": 6.3, "height_in": 3.5, "dpi": 220,
		"title": "工具自测瀑布图", "ylabel": "金额（万元）", "output": out,
	})
	res, err := (chartGen{}).Execute(context.Background(), raw)
	if err != nil {
		if strings.Contains(err.Error(), "matplotlib not installed") {
			t.Skip("matplotlib 不可用，跳过渲染回归")
		}
		t.Fatalf("waterfall chart_gen 应成功: %v", err)
	}
	if !strings.Contains(res, "排版自检: 通过") {
		t.Fatalf("带标题的负值瀑布图应通过排版自检，实际: %s", res)
	}
	// 量具有牙：负值标签必须仍在图里（分侧是挪位置，不是不画）
	if !strings.Contains(res, "-200") {
		t.Fatalf("负值标签不应被省略，实际: %s", res)
	}
}
