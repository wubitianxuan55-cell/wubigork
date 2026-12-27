package diagtools

// clamp_notice_test.go — 2026-12-27「越界参数静默钳制 → 回执明示」批：
//   - chart_gen：宽 2..20in、高 1..20in、dpi 72..300，越界（含 0/负数回落缺省）
//     回执加「⚠ 参数已钳制：…」行；V4 无对应测试（V5 新增行为）。
//   - map_figure：width 300..4000 / height 300..3000 / zoom 3..17，越界不钳到
//     边界而是该参数整体回落缺省，回执加「⚠ 参数越界，已回落缺省出图：…」行。
// 正例断言 from→to 逐字对齐 + 生效值；负例断言正常输入/缺省不提示。钳制计算
// 是纯函数（chart 的 python 侧只剩 `or 缺省` 兜底，生效值一律 Go 侧算好传入，
// 两头不会各算一套），不依赖真 python；回执冒烟在 python 缺席时跳过。

import (
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestChartClampNoticeValues chart_gen 尺寸钳制：生效值与提示（单系列/多系列
// 两条解析路径、缺省/越界/边界/null 各形态）。
func TestChartClampNoticeValues(t *testing.T) {
	cases := []struct {
		name     string
		args     string
		wantNote string // "" = 不应有提示
		wantW    float64
		wantH    float64
		wantDPI  int
	}{
		{"三参数全越界", `{"labels":["a","b"],"values":[1,2],"width_in":1.9,"height_in":21,"dpi":301}`,
			"参数已钳制：width_in 1.9→2.0，height_in 21→20.0，dpi 301→300", 2, 20, 300},
		{"全缺省不提示", `{"labels":["a"],"values":[1]}`, "", 10, 6, 150},
		{"零负值回落缺省要提示", `{"labels":["a"],"values":[1],"width_in":0,"height_in":-1,"dpi":0}`,
			"参数已钳制：width_in 0→10.0（缺省），height_in -1→6.0（缺省），dpi 0→150（缺省）", 10, 6, 150},
		{"范围内给定不提示", `{"labels":["a"],"values":[1],"width_in":6.3,"height_in":3.5,"dpi":200}`, "", 6.3, 3.5, 200},
		{"下边界恰好不提示", `{"labels":["a"],"values":[1],"width_in":2,"height_in":1,"dpi":72}`, "", 2, 1, 72},
		{"上边界恰好不提示", `{"labels":["a"],"values":[1],"width_in":20,"height_in":20,"dpi":300}`, "", 20, 20, 300},
		{"dpi 钳下限", `{"labels":["a"],"values":[1],"dpi":71}`, "参数已钳制：dpi 71→72", 10, 6, 72},
		{"宽略低于下限", `{"labels":["a"],"values":[1],"width_in":0.5}`, "参数已钳制：width_in 0.5→2.0", 2, 6, 150},
		{"多系列路径同样钳制", `{"labels":["a","b"],"chart_type":"grouped_bar","series":[{"values":[1,2]}],"width_in":99}`,
			"参数已钳制：width_in 99→20.0", 20, 6, 150},
		{"显式 null 同缺席", `{"labels":["a"],"values":[1],"width_in":null,"dpi":null}`, "", 10, 6, 150},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			p, err := parseChartInput(json.RawMessage(tc.args))
			if err != nil {
				t.Fatalf("应通过: %v", err)
			}
			if p.clampNote != tc.wantNote {
				t.Fatalf("提示不符:\n got %q\nwant %q", p.clampNote, tc.wantNote)
			}
			if p.WidthIn != tc.wantW || p.HeightIn != tc.wantH || p.DPI != tc.wantDPI {
				t.Fatalf("生效值不符: got %.2f×%.2f@%d want %v×%v@%d",
					p.WidthIn, p.HeightIn, p.DPI, tc.wantW, tc.wantH, tc.wantDPI)
			}
		})
	}
}

// TestChartGenClampNoticeReceipt 回执冒烟：真渲染链（Python+matplotlib）走一遍，
// 钳制行落在回执里且生效尺寸与提示一致。环境缺 Python 时跳过（与其它渲染冒烟
// 同口径；钳制断言不依赖本测——纯函数正负例在 TestChartClampNoticeValues）。
func TestChartGenClampNoticeReceipt(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skipf("python+matplotlib 不在位，跳过回执冒烟: %v", err)
	}
	dir := t.TempDir()
	g := chartGen{workDir: dir}
	out, err := g.Execute(context.Background(), mustJSON(t, map[string]any{
		"labels": []string{"甲", "乙"}, "values": []float64{3, 5},
		"width_in": 1.9, "height_in": 21, "dpi": 301,
		"output": "clamped.png", "workspace": dir,
	}))
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	for _, want := range []string{
		"⚠ 参数已钳制：width_in 1.9→2.0，height_in 21→20.0，dpi 301→300",
		"2.0×20.0 in @300dpi",
	} {
		if !strings.Contains(out, want) {
			t.Fatalf("回执缺 %q:\n%s", want, out)
		}
	}
	if _, serr := os.Stat(filepath.Join(dir, "clamped.png")); serr != nil {
		t.Fatalf("未产出文件: %v", serr)
	}
}

// TestMapResolveViewParams map_figure 出图参数：越界回落缺省的生效值与提示。
func TestMapResolveViewParams(t *testing.T) {
	cases := []struct {
		name                   string
		givenW, givenH, givenZ bool
		w, h, z                int
		wantNote               string // "" = 不应有提示
		wantW, wantH           int
		wantMaxZoom            float64
	}{
		{"三参数全越界回落缺省", true, true, true, 200, 200, 18,
			"参数越界，已回落缺省出图：width 200→1400，height 200→700，zoom 18→按点位自适应（上限 15）", 1400, 700, 15},
		{"全缺省不提示", false, false, false, 0, 0, 0, "", 1400, 700, 15},
		{"只宽越上界", true, false, false, 5000, 800, 12,
			"参数越界，已回落缺省出图：width 5000→1400", 1400, 800, 12},
		{"宽低于下界", true, false, false, 299, 800, 12,
			"参数越界，已回落缺省出图：width 299→1400", 1400, 800, 12},
		{"高越上界", false, true, false, 1600, 3001, 12,
			"参数越界，已回落缺省出图：height 3001→700", 1600, 700, 12},
		{"只 zoom 越下界", false, false, true, 1600, 800, 2,
			"参数越界，已回落缺省出图：zoom 2→按点位自适应（上限 15）", 1600, 800, 15},
		{"zoom 越上界", false, false, true, 1600, 800, 99,
			"参数越界，已回落缺省出图：zoom 99→按点位自适应（上限 15）", 1600, 800, 15},
		{"范围内给定不提示", true, true, true, 1600, 800, 12, "", 1600, 800, 12},
		{"下边界恰好", true, true, true, 300, 300, 3, "", 300, 300, 3},
		{"上边界恰好", true, true, true, 4000, 3000, 17, "", 4000, 3000, 17},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := mapResolveViewParams(tc.givenW, tc.givenH, tc.givenZ, tc.w, tc.h, tc.z)
			if got.clampNote != tc.wantNote {
				t.Fatalf("提示不符:\n got %q\nwant %q", got.clampNote, tc.wantNote)
			}
			if got.width != tc.wantW || got.height != tc.wantH || got.maxZoom != tc.wantMaxZoom {
				t.Fatalf("生效值不符: got %dx%d@z%v want %dx%d@z%v",
					got.width, got.height, got.maxZoom, tc.wantW, tc.wantH, tc.wantMaxZoom)
			}
		})
	}
}

// TestMapFigureClampNoticeReceipt 回执冒烟：假瓦片服务（合成链全进程内，不打
// 真端点、不依赖地理编码），越界行落在回执第一行之后；正常给定不出现该行。
func TestMapFigureClampNoticeReceipt(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		img := image.NewRGBA(image.Rect(0, 0, 48, 48))
		for yy := 0; yy < 48; yy++ {
			for xx := 0; xx < 48; xx++ {
				img.SetRGBA(xx, yy, color.RGBA{120, 160, 220, 255})
			}
		}
		_ = png.Encode(w, img)
	}))
	defer srv.Close()
	prevClient, prevAmap, prevOSM := mapHTTP, amapTileURL, osmTileURL
	t.Cleanup(func() { mapHTTP, amapTileURL, osmTileURL = prevClient, prevAmap, prevOSM })
	mapHTTP = srv.Client()
	amapTileURL = func(z, x, y int) string { return srv.URL + "/amap" }
	osmTileURL = func(z, x, y int) string { return srv.URL + "/osm" }

	root := t.TempDir()
	tool := NewMapFigure(root)
	base := map[string]any{
		"title": "钳制冒烟", "workspace": root,
		"places": []map[string]any{
			{"name": "甲", "lat": 37.75, "lng": 112.56},
			{"name": "乙", "lat": 37.78, "lng": 112.60},
		},
	}
	// 正例：实测反馈同款越界输入（zoom=18 / width=200 / height=200）→ 整体回落
	// 缺省，回执明示。
	over := cloneMap(base)
	over["zoom"] = 18
	over["width"] = 200
	over["height"] = 200
	out, err := tool.Execute(nil, mustJSON(t, over))
	if err != nil {
		t.Fatalf("越界出图应照常成功: %v", err)
	}
	for _, want := range []string{
		"（1400x700，瓦片 ",
		"自适应 z",
		"⚠ 参数越界，已回落缺省出图：width 200→1400，height 200→700，zoom 18→按点位自适应（上限 15）",
	} {
		if !strings.Contains(out, want) {
			t.Fatalf("回执缺 %q:\n%s", want, out)
		}
	}
	// 负例：范围内给定不提示，画布与固定级别照给。
	ok := cloneMap(base)
	ok["zoom"] = 10
	ok["width"] = 1600
	ok["height"] = 800
	ok["output"] = "ok.png"
	out, err = tool.Execute(nil, mustJSON(t, ok))
	if err != nil {
		t.Fatalf("正常出图: %v", err)
	}
	if strings.Contains(out, "参数越界") {
		t.Fatalf("范围内给定不应提示:\n%s", out)
	}
	for _, want := range []string{"（1600x800，瓦片 ", "固定级别 z10"} {
		if !strings.Contains(out, want) {
			t.Fatalf("回执缺 %q:\n%s", want, out)
		}
	}
}
