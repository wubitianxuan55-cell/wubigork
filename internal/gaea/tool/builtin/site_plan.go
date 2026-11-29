package builtin

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/gaea/gaea/internal/gaea/proc"
	"github.com/gaea/gaea/internal/gaea/tool"
)

func init() { tool.RegisterBuiltin(sitePlan{}) }

// sitePlan 平面布置图绘制：在项目真实底图（红线图/卫星图截图/场地平面图等）
// 上叠绘分区多边形、动线折线与点位标记，输出 PNG。
//
// 2026-11-29 方案档图件质量批新立。此前平面布置图只有两条路：agent 手搓
// matplotlib（凭空画方块，从不看项目底图）或 image_gen 扩散生图（布局不可控）
// ——都是「乱画」。本工具把底图变成唯一画布：坐标一律用底图相对坐标 0~1，
// 叠绘由确定性代码完成；「底图上哪里是什么」的事实由 vision 读图取得（配
// grid=true 出网格校准版）。图面事实与正文口径的核对走 engineering-figures
// 技能纪律与 vision 语义核图。
type sitePlan struct{ workDir string }

func (sitePlan) Name() string { return "site_plan" }

func (sitePlan) Description() string {
	return "平面布置图绘制（底图叠绘）：在项目实际底图（红线图/卫星图截图/场地平面图）上叠绘功能分区（area 多边形填充）、运输动线（line 带箭头折线）、点位（point 标记），自动带图例与指北针，输出 PNG。坐标一律用底图相对坐标 0~1（x 向右、y 向上）；不确定坐标时先 grid=true 出带 0.1 网格与刻度的校准版，用 vision 读底图要素位置后再出正式版。总平面布置图/平面分区图/动线图必须用本工具画在真实底图上，不要用文生图、也不要凭空手绘方块。"
}

func (sitePlan) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "base_image":{"type":"string","description":"底图图片路径（项目实际地图/红线图/卫星图截图，jpg/png/bmp）"},
  "items":{"type":"array","description":"叠绘要素列表","items":{"type":"object","properties":{
    "label":{"type":"string","description":"要素名称（进图例；area 自动标注在形心附近，line/point 标注在起点/点旁）"},
    "kind":{"type":"string","enum":["area","line","point"],"description":"area=分区多边形（半透明填充+实线边界）；line=动线/道路折线（末端带箭头，表达单向流动）；point=点位圆标记"},
    "coords":{"type":"array","items":{"type":"array","items":{"type":"number"}},"description":"[[x,y],...] 底图相对坐标 0~1（x 向右、y 向上）：area≥3 点，line≥2 点，point 恰 1 点"},
    "color":{"type":"string","description":"可选十六进制色（如 #C62828），缺省按序取调色板"},
    "weight":{"type":"number","description":"可选：area 边界线宽（默认 2）/ line 线宽（默认 2.5）/ point 显示大小（默认 6）"}
  },"required":["label","kind","coords"]}},
  "title":{"type":"string","description":"图题（可选；图题条通常由正文题注承担，慎用）"},
  "legend":{"type":"boolean","description":"默认 true：按 items 生成图例（右下角）"},
  "north_arrow":{"type":"boolean","description":"默认 true：右上角指北针"},
  "grid":{"type":"boolean","description":"true=叠加 0.1 间隔参考网格与坐标刻度（校准坐标用，正式出图关闭）"},
  "scale_note":{"type":"string","description":"比例/来源说明（如：底图为项目红线图，布置未按比例校核）"},
  "output":{"type":"string","description":"输出图片路径（.png）","default":"site_plan.png"}
},
"required":["base_image","items"]
}`)
}

func (sitePlan) ReadOnly() bool { return false }

func (d sitePlan) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		Output string `json:"output,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, err
	}
	if strings.TrimSpace(p.Output) == "" {
		p.Output = "site_plan.png"
	}
	return []string{resolveIn(d.workDir, p.Output)}, nil
}

func (sitePlan) CompactDescription() string     { return compactDesc["site_plan"] }
func (sitePlan) CompactSchema() json.RawMessage { return compactSchema["site_plan"] }

// sitePlanScript 底图叠绘渲染脚本：底图为唯一画布（extent=[0,1,0,1]），
// 要素按相对坐标叠绘；文字标注带白底色块防底图干扰；layout 体检复用
// figureLayoutPython（text-text 重叠/出界/字号），只警告不阻断。
var sitePlanScript = `
import json, sys, os
import logging, warnings
warnings.filterwarnings("ignore")
logging.getLogger("matplotlib").setLevel(logging.ERROR)
logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)
try:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    import matplotlib.patheffects as pe
    from matplotlib.patches import Polygon, Circle, Patch
    from matplotlib.lines import Line2D
    import matplotlib.font_manager as fm
except ImportError:
    print(json.dumps({"ok": False, "error": "matplotlib not installed. Run: pip install matplotlib"}))
    sys.exit(1)

` + figureLayoutPython + `

_font_note = ''
for font in ['Microsoft YaHei', 'SimHei', 'Noto Sans CJK SC', 'PingFang SC']:
    try:
        fm.findfont(font, fallback_to_default=False)
        plt.rcParams['font.sans-serif'] = [font]
        plt.rcParams['axes.unicode_minus'] = False
        break
    except Exception:
        continue

params = json.loads(sys.stdin.buffer.read().decode('utf-8'))
base_image = params.get('base_image', '')
items = params.get('items') or []
title = params.get('title', '')
legend = params.get('legend', True)
north_arrow = params.get('north_arrow', True)
grid = params.get('grid', False)
scale_note = params.get('scale_note', '')
output = params.get('output', 'site_plan.png')

if not base_image:
    print(json.dumps({"ok": False, "error": "base_image 不能为空"}))
    sys.exit(1)
if not items:
    print(json.dumps({"ok": False, "error": "items 不能为空"}))
    sys.exit(1)

try:
    img = plt.imread(base_image)
except Exception as e:
    print(json.dumps({"ok": False, "error": "底图读取失败: %s" % e}))
    sys.exit(1)
ih, iw = img.shape[0], img.shape[1]

PALETTE = ['#C62828', '#1565C0', '#2E7D32', '#EF6C00', '#6A1B9A',
           '#00838F', '#AD1457', '#827717']
NAVY = '#1F3864'

# 成图宽 ≤10.4in，保持底图纵横比；1 数据单位在 x/y 上都是底图相对坐标 0~1
fig_w = min(10.4, iw / 150.0)
fig_h = fig_w * ih / iw
fig, ax = plt.subplots(figsize=(fig_w, fig_h))
ax.imshow(img, extent=[0, 1, 0, 1], aspect='auto')
ax.set_xlim(0, 1)
ax.set_ylim(0, 1)
ax.axis('off')

# 网格校准版：0.1 间隔参考线 + 黄字黑边坐标刻度（叠在图内四边）
if grid:
    for i in range(1, 10):
        ax.axhline(i / 10.0, color='#FFFFFF', alpha=0.55, lw=0.6, zorder=3)
        ax.axvline(i / 10.0, color='#FFFFFF', alpha=0.55, lw=0.6, zorder=3)
    gl_kw = dict(fontsize=7, color='#FFD54F', zorder=6,
                 path_effects=[pe.withStroke(linewidth=1.2, foreground='#000000')])
    for i in range(1, 10):
        ax.text(i / 10.0, 0.004, '%.1f' % (i / 10.0), ha='center', va='bottom', **gl_kw)
        ax.text(0.004, i / 10.0, '%.1f' % (i / 10.0), ha='left', va='center', **gl_kw)

layout_boxes = []
handles = []

def label_text(x, y, s, color, ha='center', va='center'):
    t = ax.text(x, y, s, fontsize=10, ha=ha, va=va, color='#1A1A1A', fontweight='bold', zorder=7,
                bbox=dict(facecolor='white', edgecolor=color, alpha=0.88, boxstyle='round,pad=0.25'))
    layout_boxes.append({"name": str(s), "text": t, "box": t.get_bbox_patch()})
    return t

for idx, it in enumerate(items):
    kind = str(it.get('kind', 'area'))
    coords = it.get('coords') or []
    color = str(it.get('color') or PALETTE[idx % len(PALETTE)])
    label = str(it.get('label', ''))
    weight = it.get('weight') or 0
    if kind == 'area':
        if len(coords) < 3:
            print(json.dumps({"ok": False, "error": "要素 %d(%s)：area 至少 3 个坐标点" % (idx + 1, label)}))
            sys.exit(1)
        lw = weight if weight > 0 else 2.0
        ax.add_patch(Polygon(coords, closed=True, facecolor=color, alpha=0.30,
                             edgecolor=color, linewidth=lw, zorder=4))
        if label:
            cx = sum(p[0] for p in coords) / len(coords)
            cy = sum(p[1] for p in coords) / len(coords)
            label_text(cx, cy, label, color)
        handles.append(Patch(facecolor=color, alpha=0.30, edgecolor=color, label=label or '分区'))
    elif kind == 'line':
        if len(coords) < 2:
            print(json.dumps({"ok": False, "error": "要素 %d(%s)：line 至少 2 个坐标点" % (idx + 1, label)}))
            sys.exit(1)
        lw = weight if weight > 0 else 2.5
        xs = [p[0] for p in coords]
        ys = [p[1] for p in coords]
        ax.plot(xs, ys, color=color, lw=lw, solid_capstyle='round', alpha=0.92, zorder=5)
        ax.annotate('', xy=coords[-1], xytext=coords[-2], zorder=5,
                    arrowprops=dict(arrowstyle='-|>', color=color, lw=lw, mutation_scale=18))
        if label:
            label_text(xs[0], ys[0], label, color, ha='left', va='center')
        handles.append(Line2D([0], [0], color=color, lw=lw, label=label or '动线'))
    elif kind == 'point':
        if len(coords) != 1:
            print(json.dumps({"ok": False, "error": "要素 %d(%s)：point 恰需 1 个坐标点" % (idx + 1, label)}))
            sys.exit(1)
        ms = weight if weight > 0 else 6.0
        ax.plot([coords[0][0]], [coords[0][1]], marker='o', markersize=ms,
                markerfacecolor=color, markeredgecolor='white', markeredgewidth=1.2,
                linestyle='none', zorder=6)
        if label:
            label_text(coords[0][0] + 0.012, coords[0][1], label, color, ha='left', va='center')
        handles.append(Line2D([0], [0], marker='o', color='w', linestyle='none',
                              markerfacecolor=color, markersize=9, label=label or '点位'))
    else:
        print(json.dumps({"ok": False, "error": "要素 %d(%s)：kind 仅支持 area/line/point" % (idx + 1, label)}))
        sys.exit(1)

if north_arrow:
    ax.annotate('', xy=(0.962, 0.925), xytext=(0.962, 0.855), zorder=6,
                arrowprops=dict(arrowstyle='-|>', color='#111111', lw=2, mutation_scale=20))
    ax.text(0.962, 0.945, '北', fontsize=12, ha='center', va='bottom', color='#111111',
            fontweight='bold', zorder=6)

if legend and handles:
    ax.legend(handles=handles, loc='lower right', fontsize=9, framealpha=0.92,
              edgecolor='#999999')

if scale_note:
    fig.text(0.01, 0.008, scale_note, fontsize=8, color='#555555', style='italic')
if title:
    ax.set_title(title, fontsize=14, fontweight='bold', color=NAVY, pad=8)

layout_report = check_figure_layout(fig, layout_boxes)
plt.savefig(output, dpi=200, bbox_inches="tight")
plt.close()

size_bytes = os.path.getsize(output)
print(json.dumps({"ok": True, "output": output, "size_bytes": size_bytes,
                  "items": len(items), "base": {"w": iw, "h": ih},
                  "layout": layout_report}, ensure_ascii=False))
`

func (d sitePlan) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		BaseImage string `json:"base_image"`
		Items     []struct {
			Label  string      `json:"label"`
			Kind   string      `json:"kind"`
			Coords [][]float64 `json:"coords"`
			Color  string      `json:"color,omitempty"`
			Weight float64     `json:"weight,omitempty"`
		} `json:"items"`
		Title      string `json:"title,omitempty"`
		Legend     *bool  `json:"legend,omitempty"`
		NorthArrow *bool  `json:"north_arrow,omitempty"`
		Grid       bool   `json:"grid,omitempty"`
		ScaleNote  string `json:"scale_note,omitempty"`
		Output     string `json:"output,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	if strings.TrimSpace(p.BaseImage) == "" {
		return "", fmt.Errorf("base_image 不能为空（平面布置图必须画在项目实际底图上）")
	}
	if len(p.Items) == 0 {
		return "", fmt.Errorf("items 不能为空（至少一个分区/动线/点位要素）")
	}
	for i := range p.Items {
		if strings.TrimSpace(p.Items[i].Label) == "" {
			p.Items[i].Label = fmt.Sprintf("要素%d", i+1)
		}
		switch p.Items[i].Kind {
		case "area":
			if len(p.Items[i].Coords) < 3 {
				return "", fmt.Errorf("要素 %d(%s)：area 至少 3 个坐标点", i+1, p.Items[i].Label)
			}
		case "line":
			if len(p.Items[i].Coords) < 2 {
				return "", fmt.Errorf("要素 %d(%s)：line 至少 2 个坐标点", i+1, p.Items[i].Label)
			}
		case "point":
			if len(p.Items[i].Coords) != 1 {
				return "", fmt.Errorf("要素 %d(%s)：point 恰需 1 个坐标点", i+1, p.Items[i].Label)
			}
		default:
			return "", fmt.Errorf("要素 %d(%s)：kind 仅支持 area/line/point", i+1, p.Items[i].Label)
		}
		for j, pt := range p.Items[i].Coords {
			if len(pt) != 2 {
				return "", fmt.Errorf("要素 %d(%s) 第 %d 个坐标须为 [x,y] 二元组", i+1, p.Items[i].Label, j+1)
			}
			for k, v := range pt {
				if v < 0 || v > 1 {
					axis := "y"
					if k == 0 {
						axis = "x"
					}
					return "", fmt.Errorf("要素 %d(%s) 第 %d 点的 %s=%v 超出 0~1（相对坐标口径；不确定位置时先 grid=true 出校准版经 vision 读坐标）", i+1, p.Items[i].Label, j+1, axis, v)
				}
			}
		}
	}
	base := resolveIn(d.workDir, p.BaseImage)
	if _, err := os.Stat(base); err != nil {
		return "", fmt.Errorf("底图不存在: %s", base)
	}
	if p.Output == "" {
		p.Output = "site_plan.png"
	}
	p.Output = resolveIn(d.workDir, p.Output)
	if dir := filepath.Dir(p.Output); dir != "." {
		_ = os.MkdirAll(dir, 0755)
	}

	legendOn := true
	if p.Legend != nil {
		legendOn = *p.Legend
	}
	northOn := true
	if p.NorthArrow != nil {
		northOn = *p.NorthArrow
	}

	candidates := []string{"python", "python3"}
	if runtime.GOOS != "windows" {
		candidates = []string{"python3", "python"}
	}
	var py string
	for _, c := range candidates {
		if _, err := exec.LookPath(c); err == nil {
			py = c
			break
		}
	}
	if py == "" {
		return "", fmt.Errorf("未找到 Python，请先安装 Python")
	}

	payload, _ := json.Marshal(map[string]interface{}{
		"base_image":  base,
		"items":       p.Items,
		"title":       p.Title,
		"legend":      legendOn,
		"north_arrow": northOn,
		"grid":        p.Grid,
		"scale_note":  p.ScaleNote,
		"output":      p.Output,
	})
	cmd := exec.CommandContext(ctx, py, "-c", sitePlanScript)
	cmd.Env = proc.CommandEnv()
	hideBashWindow(cmd) // Windows: 防止弹出 cmd 黑框
	cmd.Stdin = strings.NewReader(string(payload))
	out, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("site_plan 执行失败: %w\n%s", err, strings.TrimSpace(string(out)))
	}
	var res map[string]interface{}
	if err := json.Unmarshal(out, &res); err != nil {
		return "", fmt.Errorf("site_plan 输出解析失败: %s", strings.TrimSpace(string(out)))
	}
	if ok, _ := res["ok"].(bool); !ok {
		return "", fmt.Errorf("site_plan: %v", res["error"])
	}
	var checked struct {
		Layout figureLayoutReport `json:"layout"`
	}
	if err := json.Unmarshal(out, &checked); err == nil {
		res["layout_warning"] = formatFigureLayout(checked.Layout, "")
	}
	outJSON, _ := json.Marshal(res)
	return string(outJSON), nil
}

var _ tool.Tool = sitePlan{}
