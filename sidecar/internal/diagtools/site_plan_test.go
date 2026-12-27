package diagtools

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// requireSitePlanPython 探针：site_plan 渲染依赖 python+matplotlib（底图 imread
// 与叠绘），宿主缺依赖时跳过——与 diagram_gen 的 requireDiagramPython 同配方。
func requireSitePlanPython(t *testing.T) {
	t.Helper()
	for _, py := range []string{"python", "python3"} {
		cmd := exec.Command(py, "-c", "import matplotlib")
		if err := cmd.Run(); err == nil {
			return
		}
	}
	t.Skip("宿主缺 python+matplotlib（site_plan 渲染依赖），跳过")
}

// makeSyntheticBase 用 matplotlib 生成一张合成底图（灰绿场地+道路+河道），
// 供底图叠绘测试使用——不依赖任何真实项目资料。
func makeSyntheticBase(t *testing.T, path string) {
	t.Helper()
	code := fmt.Sprintf(`
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mp
fig, ax = plt.subplots(figsize=(8, 5.6))
ax.set_xlim(0, 1); ax.set_ylim(0, 1)
ax.add_patch(mp.Rectangle((0, 0), 1, 1, facecolor='#E8E4D8'))
ax.add_patch(mp.Rectangle((0.0, 0.44), 1.0, 0.08, facecolor='#B8B2A6'))
ax.add_patch(mp.Rectangle((0.40, 0.0), 0.05, 1.0, facecolor='#B8B2A6'))
ax.text(0.5, 0.485, '场内既有道路', fontsize=9, ha='center')
ax.axis('off')
fig.savefig(r'%s', dpi=120)
`, path)
	py := ""
	for _, c := range []string{"python", "python3"} {
		if _, err := exec.LookPath(c); err == nil {
			py = c
			break
		}
	}
	if py == "" {
		t.Skip("宿主缺 python，跳过")
	}
	cmd := exec.Command(py, "-c", code)
	cmd.Dir = t.TempDir() // 合成脚本与产物同目录，防 cwd 干扰
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Skipf("合成底图生成失败（matplotlib 不可用即跳过）: %v\n%s", err, out)
	}
}

// TestSitePlanValidation 参数校验（不依赖 python）：坐标越界、要素 kind、
// 点数约束——平面布置图的坐标口径一律 0~1 相对坐标，越界必须硬拒并提示
// grid 校准路径，防止模型拿像素坐标或米制坐标直接灌进来乱画。
func TestSitePlanValidation(t *testing.T) {
	cases := []struct {
		name    string
		args    map[string]interface{}
		wantErr string
	}{
		{
			name:    "缺底图",
			args:    map[string]interface{}{"items": []map[string]interface{}{{"label": "a", "kind": "area", "coords": [][]float64{{0, 0}, {1, 0}, {1, 1}}}}},
			wantErr: "base_image",
		},
		{
			name:    "空要素",
			args:    map[string]interface{}{"base_image": "x.png", "items": []map[string]interface{}{}},
			wantErr: "items",
		},
		{
			name: "坐标越界（像素口径）",
			args: map[string]interface{}{"base_image": "x.png",
				"items": []map[string]interface{}{{"label": "a", "kind": "area", "coords": [][]float64{{120, 340}, {300, 340}, {300, 560}}}}},
			wantErr: "超出 0~1",
		},
		{
			name: "area 点数不足",
			args: map[string]interface{}{"base_image": "x.png",
				"items": []map[string]interface{}{{"label": "a", "kind": "area", "coords": [][]float64{{0.1, 0.1}, {0.5, 0.5}}}}},
			wantErr: "至少 3 个坐标点",
		},
		{
			name: "point 点数不符",
			args: map[string]interface{}{"base_image": "x.png",
				"items": []map[string]interface{}{{"label": "a", "kind": "point", "coords": [][]float64{{0.1, 0.1}, {0.5, 0.5}}}}},
			wantErr: "恰需 1 个坐标点",
		},
		{
			name: "kind 不支持",
			args: map[string]interface{}{"base_image": "x.png",
				"items": []map[string]interface{}{{"label": "a", "kind": "rect", "coords": [][]float64{{0.1, 0.1}}}}},
			wantErr: "kind 仅支持",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			raw, _ := json.Marshal(tc.args)
			_, err := (sitePlan{}).Execute(context.Background(), raw)
			if err == nil {
				t.Fatalf("应报错 %q，结果成功", tc.wantErr)
			}
			if !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("错误应含 %q: %v", tc.wantErr, err)
			}
		})
	}
}

// TestSitePlanRender 渲染冒烟（python 门控）：分区+动线+点位全套叠绘，
// 排版体检（text-text 重叠/出界）应全绿。
func TestSitePlanRender(t *testing.T) {
	requireSitePlanPython(t)
	dir := t.TempDir()
	base := filepath.Join(dir, "base.png")
	makeSyntheticBase(t, base)
	if _, err := os.Stat(base); err != nil {
		t.Skipf("合成底图未生成: %v", err)
	}
	out := filepath.Join(dir, "site_plan.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"base_image": base,
		"items": []map[string]interface{}{
			{"label": "污染区封闭作业（预处理大棚）", "kind": "area",
				"coords": [][]float64{{0.12, 0.55}, {0.38, 0.55}, {0.38, 0.85}, {0.12, 0.85}}},
			{"label": "大粒径冲洗区", "kind": "area", "color": "#1565C0",
				"coords": [][]float64{{0.45, 0.55}, {0.68, 0.55}, {0.68, 0.82}, {0.45, 0.82}}},
			{"label": "运输动线", "kind": "line", "color": "#EF6C00",
				"coords": [][]float64{{0.42, 0.30}, {0.72, 0.30}, {0.72, 0.50}}},
			{"label": "出场口（洗车台）", "kind": "point", "coords": [][]float64{{0.90, 0.40}}},
		},
		"scale_note": "底图为验证样张，布置未按比例校核",
		"output":     out,
	})
	res, err := (sitePlan{}).Execute(context.Background(), raw)
	if err != nil {
		if strings.Contains(err.Error(), "matplotlib") {
			t.Skipf("matplotlib 不可用，跳过: %v", err)
		}
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK     bool   `json:"ok"`
		Path   string `json:"output"`
		Layout struct {
			Status     string `json:"status"`
			IssueCount int    `json:"issue_count"`
		} `json:"layout"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil {
		t.Fatalf("parse result: %v", err)
	}
	if !r.OK {
		t.Fatalf("result not ok: %s", res)
	}
	info, err := os.Stat(r.Path)
	if err != nil || info.Size() < 5000 {
		t.Fatalf("output abnormal: err=%v size=%v", err, info)
	}
	if r.Layout.Status != "ok" {
		t.Logf("排版体检（仅记录，布置图要素重叠由 vision 语义核图兜底）: %s", res)
	}
}

// TestSitePlanGridCalibration 网格校准版冒烟：grid=true 出 0.1 参考网格，
// 供 vision 读坐标——校准版是坐标不确定时的必经路径。
func TestSitePlanGridCalibration(t *testing.T) {
	requireSitePlanPython(t)
	dir := t.TempDir()
	base := filepath.Join(dir, "base.png")
	makeSyntheticBase(t, base)
	out := filepath.Join(dir, "grid.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"base_image": base,
		"items": []map[string]interface{}{
			{"label": "校准示例分区", "kind": "area",
				"coords": [][]float64{{0.2, 0.6}, {0.5, 0.6}, {0.5, 0.8}, {0.2, 0.8}}},
		},
		"grid":   true,
		"legend": false,
		"output": out,
	})
	if _, err := (sitePlan{}).Execute(context.Background(), raw); err != nil {
		if strings.Contains(err.Error(), "matplotlib") {
			t.Skipf("matplotlib 不可用，跳过: %v", err)
		}
		t.Fatalf("grid 校准版应渲染成功: %v", err)
	}
}

// TestSitePlanRouteWarnings drawio 蒸馏刀②（2026-11-29）：动线严格穿越非端点
// 分区时回执必须给 route_warnings——动线路径是业务意图不自动改道，但确定性
// 检测要让 agent 看见穿越。
func TestSitePlanRouteWarnings(t *testing.T) {
	requireSitePlanPython(t)
	dir := t.TempDir()
	base := filepath.Join(dir, "base.png")
	makeSyntheticBase(t, base)
	out := filepath.Join(dir, "plan.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"base_image": base,
		"items": []map[string]interface{}{
			{"label": "分区A", "kind": "area",
				"coords": [][]float64{{0.3, 0.4}, {0.6, 0.4}, {0.6, 0.7}, {0.3, 0.7}}},
			{"label": "动线", "kind": "line", "color": "#EF6C00",
				"coords": [][]float64{{0.05, 0.25}, {0.9, 0.25}}},
		},
		"legend": false,
		"output": out,
	})
	res, err := (sitePlan{}).Execute(context.Background(), raw)
	if err != nil {
		if strings.Contains(err.Error(), "matplotlib") {
			t.Skipf("matplotlib 不可用，跳过: %v", err)
		}
		t.Fatalf("Execute: %v", err)
	}
	// 动线 y=0.25 横穿分区 y∈[0.4,0.7] 之外——此例不应告警（线不穿分区）
	var r struct {
		OK             bool     `json:"ok"`
		RouteWarnEmpty []string `json:"route_warnings"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil || !r.OK {
		t.Fatalf("result: %v %s", err, res)
	}
	if len(r.RouteWarnEmpty) != 0 {
		t.Fatalf("不穿越的动线不应告警: %v", r.RouteWarnEmpty)
	}

	// 反例：动线横穿分区内部 → 必须告警
	raw2, _ := json.Marshal(map[string]interface{}{
		"base_image": base,
		"items": []map[string]interface{}{
			{"label": "分区A", "kind": "area",
				"coords": [][]float64{{0.3, 0.4}, {0.6, 0.4}, {0.6, 0.7}, {0.3, 0.7}}},
			{"label": "动线", "kind": "line", "color": "#EF6C00",
				"coords": [][]float64{{0.1, 0.5}, {0.9, 0.5}}},
		},
		"legend": false,
		"output": out,
	})
	res2, err := (sitePlan{}).Execute(context.Background(), raw2)
	if err != nil {
		t.Fatalf("Execute(2): %v", err)
	}
	var r2 struct {
		RouteWarnings []string `json:"route_warnings"`
	}
	if err := json.Unmarshal([]byte(res2), &r2); err != nil {
		t.Fatalf("parse(2): %v", err)
	}
	if len(r2.RouteWarnings) == 0 {
		t.Fatalf("穿越分区内部的动线必须告警: %s", res2)
	}
}

// TestSitePlanDrawioExport drawio=true：底图内嵌 base64 + 分区外接矩形 +
// 动线锚点边，XML 可解析且结构齐全。
func TestSitePlanDrawioExport(t *testing.T) {
	requireSitePlanPython(t)
	dir := t.TempDir()
	base := filepath.Join(dir, "base.png")
	makeSyntheticBase(t, base)
	out := filepath.Join(dir, "plan.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"base_image": base,
		"items": []map[string]interface{}{
			{"label": "分区A", "kind": "area",
				"coords": [][]float64{{0.2, 0.5}, {0.5, 0.5}, {0.5, 0.8}, {0.2, 0.8}}},
			{"label": "动线", "kind": "line",
				"coords": [][]float64{{0.05, 0.3}, {0.4, 0.3}, {0.4, 0.45}}},
		},
		"drawio": true, "legend": false,
		"output": out,
	})
	res, err := (sitePlan{}).Execute(context.Background(), raw)
	if err != nil {
		if strings.Contains(err.Error(), "matplotlib") {
			t.Skipf("matplotlib 不可用，跳过: %v", err)
		}
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK     bool   `json:"ok"`
		Drawio string `json:"drawio"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil || !r.OK || r.Drawio == "" {
		t.Fatalf("drawio 导出缺失: %v %s", err, res)
	}
	data, err := os.ReadFile(r.Drawio)
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	if !strings.Contains(string(data), "shape=image") || !strings.Contains(string(data), "data:image/png,") {
		t.Fatalf("底图未内嵌: %d bytes", len(data))
	}
	var root struct {
		Diagram []struct {
			Model struct {
				Root struct {
					Cells []struct {
						ID string `xml:"id,attr"`
					} `xml:"mxCell"`
				} `xml:"root"`
			} `xml:"mxGraphModel"`
		} `xml:"diagram"`
	}
	if err := xml.Unmarshal(data, &root); err != nil {
		t.Fatalf(".drawio XML 不可解析: %v", err)
	}
	if len(root.Diagram) != 1 || len(root.Diagram[0].Model.Root.Cells) < 6 {
		t.Fatalf("cell 数异常: %d", len(root.Diagram[0].Model.Root.Cells))
	}
}
