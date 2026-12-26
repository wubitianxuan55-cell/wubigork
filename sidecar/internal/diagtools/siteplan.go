// Package diagtools 图件三件（diagram_gen / chart_gen / site_plan）的移植层：
// V4 builtin/{diagram_gen,chart_gen,site_plan,figure_layout,pyresolve}.go 逐字拷贝，
// 机械改写=包名/导入路径/tool.WrapText→裸串/hideBashWindow→proc.HideWindow/
// resolveIn→V5 P1-① 口径（绝对直通，相对锚 workRoot）/compact* 与 init 注册拆除。
package diagtools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/proc"
	"gaea-sidecar/internal/wspath"
)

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
	return "平面布置图绘制（底图叠绘）：在项目实际底图（红线图/卫星图截图/场地平面图）上叠绘功能分区（area 多边形填充）、运输动线（line 带箭头折线）、点位（point 标记），自动带图例与指北针，输出 PNG。坐标一律用底图相对坐标 0~1（x 向右、y 向上）；不确定坐标时先 grid=true 出带 0.1 网格与刻度的校准版，对照底图人工核对要素坐标后再出正式版（可用 vision 识图工具读图核对坐标；2026-12-19 文案更新——「M5 未开通」已过时）。总平面布置图/平面分区图/动线图必须用本工具画在真实底图上，不要用文生图、也不要凭空手绘方块。"
}

func (sitePlan) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "base_image":{"type":"string","description":"底图图片路径（项目实际地图/红线图/卫星图截图，jpg/png/bmp；建议绝对路径）。相对路径按会话工作区解析（锚=workspace），没有锚时退回旁车启动根找、找不到如实报"},
  "items":{"type":"array","description":"叠绘要素列表","items":{"type":"object","properties":{
    "label":{"type":"string","description":"要素名称（进图例；area 自动标注在形心附近，line/point 标注在起点/点旁）"},
    "kind":{"type":"string","enum":["area","line","point"],"description":"area=分区多边形（半透明填充+实线边界）；line=动线/道路折线（末端带箭头，表达单向流动）；point=点位圆标记"},
    "coords":{"type":"array","items":{"type":"array","items":{"type":"number"}},"description":"[[x,y],...] 底图相对坐标 0~1（x 向右、y 向上）：area≥3 点，line≥2 点，point 恰 1 点"},
    "color":{"type":"string","description":"可选颜色；缺省按序取当前主题调色板"},
    "weight":{"type":"number","description":"可选：area 边界线宽（默认 2）/ line 线宽（默认 2.5）/ point 显示大小（默认 6）"}
  },"required":["label","kind","coords"]}},
  "title":{"type":"string","description":"图题（可选；图题条通常由正文题注承担，慎用）"},
  "legend":{"type":"boolean","description":"默认 true：按 items 生成图例（右下角）"},
  "north_arrow":{"type":"boolean","description":"默认 true：右上角指北针"},
  "grid":{"type":"boolean","description":"true=叠加 0.1 间隔参考网格与坐标刻度（校准坐标用，正式出图关闭）"},
  "scale_note":{"type":"string","description":"比例/来源说明（如：底图为项目红线图，布置未按比例校核）"},
  "drawio":{"type":"boolean","description":"true=同时导出 .drawio（底图内嵌 base64+分区外接矩形+动线 waypoint 边，drawio 桌面版可人工精修）"},
  "drawio_output":{"type":"string","description":".drawio 输出路径（可选，缺省=输出图同目录同名 .drawio）。相对路径口径同 output"},
  "output":{"type":"string","description":"输出图片路径（.png，建议绝对路径）。相对路径按会话工作区解析（锚=workspace，或 base_image 是工作区内的绝对路径时由它推出），推不出即拒绝——不再静默落旁车启动根（2026-12-26 审计，与 chart_gen / diagram_gen 同口径）；缺省 site_plan.png 同口径","default":"site_plan.png"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——output / drawio_output / base_image 写相对路径时用它作锚"}
},
"required":["base_image","items"]
}`)
}

func (sitePlan) ReadOnly() bool { return false }

func (d sitePlan) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		Output       string `json:"output,omitempty"`
		Drawio       bool   `json:"drawio,omitempty"`
		DrawioOutput string `json:"drawio_output,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, err
	}
	if strings.TrimSpace(p.Output) == "" {
		p.Output = "site_plan.png"
	}
	// 新文件落点（2026-12-26 审计，与 chart_gen / diagram_gen / officetools writeNew 同
	// 口径）：相对 output 推不出会话工作区即拒——不再静默落启动根。base_image 是绝对
	// 路径时可由它推出工作区（keys）。
	abs, err := wspath.ResolveNewFile(d.workDir, args, p.Output, "output", "base_image")
	if err != nil {
		return nil, err
	}
	paths := []string{abs}
	if p.Drawio {
		if strings.TrimSpace(p.DrawioOutput) == "" {
			paths = append(paths, d.drawioPathOf(abs, ""))
		} else {
			dAbs, derr := wspath.ResolveNewFile(d.workDir, args, p.DrawioOutput, "drawio_output", "base_image", "output")
			if derr != nil {
				return nil, derr
			}
			paths = append(paths, dAbs)
		}
	}
	return paths, nil
}

// resolveBase 底图（读路径）的解析：绝对直通；相对路径有锚（显式 workspace）按锚，
// 没有锚退回旁车启动根——读文件允许回落，找不到时错误里点明是按启动根找的。
func (d sitePlan) resolveBase(args json.RawMessage, raw string) string {
	q := strings.TrimSpace(raw)
	fromSlash := filepath.FromSlash(q)
	if filepath.IsAbs(fromSlash) {
		return filepath.Clean(fromSlash)
	}
	if ws, _ := wspath.CallAnchor(args); ws != "" {
		return filepath.Join(ws, fromSlash)
	}
	return resolveIn(d.workDir, q)
}

// drawioPathOf 解析 .drawio 落点：显式路径优先，缺省=输出图同目录同名 .drawio。
func (sitePlan) drawioPathOf(output, drawioOutput string) string {
	if strings.TrimSpace(drawioOutput) != "" {
		return drawioOutput
	}
	base := strings.TrimSuffix(output, filepath.Ext(output))
	if base == "" {
		base = "site_plan"
	}
	return base + ".drawio"
}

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
    from xml.sax.saxutils import escape as _xesc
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

PALETTE = [matplotlib.colors.to_hex(c) for c in plt.rcParams['axes.prop_cycle'].by_key().get('color', ['C0'])]
BACKGROUND = matplotlib.colors.to_hex(plt.rcParams['figure.facecolor'])
GRID = matplotlib.colors.to_hex(plt.rcParams['grid.color'])
TEXT = matplotlib.colors.to_hex(plt.rcParams['text.color'])
NAVY = TEXT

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
        ax.axhline(i / 10.0, color=GRID, alpha=0.55, lw=0.6, zorder=3)
        ax.axvline(i / 10.0, color=GRID, alpha=0.55, lw=0.6, zorder=3)
    gl_kw = dict(fontsize=7, color=PALETTE[1], zorder=6,
                 path_effects=[pe.withStroke(linewidth=1.2, foreground=BACKGROUND)])
    for i in range(1, 10):
        ax.text(i / 10.0, 0.004, '%.1f' % (i / 10.0), ha='center', va='bottom', **gl_kw)
        ax.text(0.004, i / 10.0, '%.1f' % (i / 10.0), ha='left', va='center', **gl_kw)

layout_boxes = []
handles = []

def label_text(x, y, s, color, ha='center', va='center'):
    t = ax.text(x, y, s, fontsize=10, ha=ha, va=va, color=TEXT, fontweight='bold', zorder=7,
                bbox=dict(facecolor=BACKGROUND, edgecolor=color, alpha=0.88, boxstyle='round,pad=0.25'))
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
                markerfacecolor=color, markeredgecolor=BACKGROUND, markeredgewidth=1.2,
                linestyle='none', zorder=6)
        if label:
            label_text(coords[0][0] + 0.012, coords[0][1], label, color, ha='left', va='center')
        handles.append(Line2D([0], [0], marker='o', color=BACKGROUND, linestyle='none',
                              markerfacecolor=color, markersize=9, label=label or '点位'))
    else:
        print(json.dumps({"ok": False, "error": "要素 %d(%s)：kind 仅支持 area/line/point" % (idx + 1, label)}))
        sys.exit(1)

if north_arrow:
    ax.annotate('', xy=(0.962, 0.925), xytext=(0.962, 0.855), zorder=6,
                arrowprops=dict(arrowstyle='-|>', color=TEXT, lw=2, mutation_scale=20))
    ax.text(0.962, 0.945, '北', fontsize=12, ha='center', va='bottom', color=TEXT,
            fontweight='bold', zorder=6)

if legend and handles:
    ax.legend(handles=handles, loc='lower right', fontsize=9, framealpha=0.92,
              edgecolor=GRID)

if scale_note:
    fig.text(0.01, 0.008, scale_note, fontsize=8, color=TEXT, style='italic')
if title:
    ax.set_title(title, fontsize=14, fontweight='bold', color=NAVY, pad=8)

layout_report = check_figure_layout(fig, layout_boxes)
plt.savefig(output, dpi=200, bbox_inches="tight")
plt.close()

# ── 动线障碍穿越告警（2026-11-29 drawio 蒸馏刀②，确定性检测）─────────────
# 动线路径是业务意图，不自动改道；线段严格穿过分区（除线段两端点所在分区外）
# 时在回执列 warning，交 agent 调坐标或 vision 复核。
def _seg_rect_hit(p1, p2, rect):
    """Liang-Barsky：线段与矩形严格相交（非贴边/非端点触碰）。"""
    x0, y0, x1, y1 = rect
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    t0, t1 = 0.0, 1.0
    for p, q in ((-dx, p1[0] - x0), (dx, x1 - p1[0]), (-dy, p1[1] - y0), (dy, y1 - p1[1])):
        if p == 0:
            if q < 0:
                return False
        else:
            r = q / p
            if p < 0:
                if r > t1:
                    return False
                if r > t0:
                    t0 = r
            else:
                if r < t0:
                    return False
                if r < t1:
                    t1 = r
    return (t1 - t0) > 1e-6

def _in_rect(p, rect):
    return rect[0] <= p[0] <= rect[2] and rect[1] <= p[1] <= rect[3]

route_warnings = []
area_rects = []
for it in items:
    if str(it.get('kind')) == 'area':
        cs = it.get('coords') or []
        if len(cs) >= 3:
            xs = [p[0] for p in cs]
            ys = [p[1] for p in cs]
            area_rects.append((str(it.get('label', '')), (min(xs), min(ys), max(xs), max(ys))))
for it in items:
    if str(it.get('kind')) != 'line':
        continue
    lname = str(it.get('label', ''))
    cs = it.get('coords') or []
    for si in range(len(cs) - 1):
        p1, p2 = cs[si], cs[si + 1]
        for aname, rect in area_rects:
            if _in_rect(p1, rect) or _in_rect(p2, rect):
                continue   # 端点在该分区内=起点/终点，属业务意图
            if _seg_rect_hit(p1, p2, rect):
                route_warnings.append("动线 '%s' 第 %d 段穿过分区 '%s'（调整坐标绕行或确认意图）"
                                      % (lname, si + 1, aname))

size_bytes = os.path.getsize(output)

# ── .drawio 导出（mxGraphModel XML；底图内嵌 base64，分区按外接矩形）──────
drawio_path = None
drawio_note = ''
if params.get('drawio'):
    import base64
    dio_out = params.get('drawio_output') or ''
    if not dio_out:
        _base = os.path.splitext(output)[0]
        dio_out = (_base if _base else 'site_plan') + '.drawio'
    with open(base_image, 'rb') as f:
        b64 = base64.b64encode(f.read()).decode('ascii')
    L = []
    L.append('<mxfile host="gaea" agent="gaea-site_plan" version="26.0.3">')
    L.append('  <diagram id="gaea-site-1" name="%s">' % _xesc(title or 'Page-1'))
    L.append('    <mxGraphModel dx="1200" dy="800" grid="0" gridSize="10" guides="1" '
             'tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" '
             'pageWidth="850" pageHeight="1100" math="0" shadow="0">')
    L.append('      <root>')
    L.append('        <mxCell id="0"/>')
    L.append('        <mxCell id="1" parent="0"/>')
    L.append('        <mxCell id="baseimg" value="" style="shape=image;imageAspect=0;aspect=fixed;'
             'image=data:image/png,%s;" vertex="1" parent="1">' % b64)
    L.append('          <mxGeometry x="0" y="0" width="%d" height="%d" as="geometry"/>' % (iw, ih))
    L.append('        </mxCell>')
    q = {'"': '&quot;', "'": '&apos;'}
    # 分区=外接矩形（多边形保真交给 PNG；XML 侧可精修位置/大小/配色）
    for i2, it in enumerate(items):
        kind2 = str(it.get('kind', 'area'))
        cs = it.get('coords') or []
        c2 = str(it.get('color') or PALETTE[i2 % len(PALETTE)])
        label2 = str(it.get('label', ''))
        if kind2 == 'area' and len(cs) >= 3:
            xs = [p[0] for p in cs]
            ys = [p[1] for p in cs]
            L.append('        <mxCell id="z%d" value="%s" style="rounded=0;whiteSpace=wrap;html=1;'
                     'fillColor=%s;fillOpacity=30;strokeColor=%s;fontSize=11;" vertex="1" parent="1">'
                     % (i2, _xesc(label2, q), c2, c2))
            L.append('          <mxGeometry x="%.0f" y="%.0f" width="%.0f" height="%.0f" as="geometry"/>'
                     % (min(xs) * iw, ih * (1 - max(ys)), (max(xs) - min(xs)) * iw, (max(ys) - min(ys)) * ih))
            L.append('        </mxCell>')
        elif kind2 == 'line' and len(cs) >= 2:
            L.append('        <mxCell id="la%d" value="" style="fillColor=none;strokeColor=none;" vertex="1" parent="1">' % i2)
            L.append('          <mxGeometry x="%.0f" y="%.0f" width="1" height="1" as="geometry"/>'
                     % (cs[0][0] * iw, ih * (1 - cs[0][1])))
            L.append('        </mxCell>')
            L.append('        <mxCell id="lb%d" value="" style="fillColor=none;strokeColor=none;" vertex="1" parent="1">' % i2)
            L.append('          <mxGeometry x="%.0f" y="%.0f" width="1" height="1" as="geometry"/>'
                     % (cs[-1][0] * iw, ih * (1 - cs[-1][1])))
            L.append('        </mxCell>')
            pts = []
            for p in cs[1:-1]:
                pts.append('          <mxPoint x="%.0f" y="%.0f"/>' % (p[0] * iw, ih * (1 - p[1])))
            L.append('        <mxCell id="l%d" value="%s" style="html=1;endArrow=block;strokeColor=%s;'
                     'strokeWidth=2;" edge="1" parent="1" source="la%d" target="lb%d">'
                     % (i2, _xesc(label2, q), c2, i2, i2))
            L.append('          <mxGeometry relative="1" as="geometry">')
            if pts:
                L.append('            <Array as="points">')
                L.extend(pts)
                L.append('            </Array>')
            L.append('          </mxGeometry>')
            L.append('        </mxCell>')
        elif kind2 == 'point' and len(cs) == 1:
            L.append('        <mxCell id="p%d" value="%s" style="ellipse;html=1;fillColor=%s;'
                     'strokeColor=%s;fontSize=11;" vertex="1" parent="1">'
                     % (i2, _xesc(label2, q), c2, BACKGROUND))
            L.append('          <mxGeometry x="%.0f" y="%.0f" width="14" height="14" as="geometry"/>'
                     % (cs[0][0] * iw - 7, ih * (1 - cs[0][1]) - 7))
            L.append('        </mxCell>')
    L.append('      </root>')
    L.append('    </mxGraphModel>')
    L.append('  </diagram>')
    L.append('</mxfile>')
    with open(dio_out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L))
    drawio_path = dio_out
    drawio_note = '底图内嵌 base64；分区按外接矩形导出（多边形保真看 PNG）；动线=锚点+waypoint 边'

result = {"ok": True, "output": output, "size_bytes": size_bytes,
          "items": len(items), "base": {"w": iw, "h": ih},
          "layout": layout_report, "route_warnings": route_warnings}
if drawio_path:
    result["drawio"] = drawio_path
    result["drawio_bytes"] = os.path.getsize(drawio_path)
    result["drawio_note"] = drawio_note
print(json.dumps(result, ensure_ascii=False))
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
		Title        string `json:"title,omitempty"`
		Legend       *bool  `json:"legend,omitempty"`
		NorthArrow   *bool  `json:"north_arrow,omitempty"`
		Grid         bool   `json:"grid,omitempty"`
		Drawio       bool   `json:"drawio,omitempty"`
		DrawioOutput string `json:"drawio_output,omitempty"`
		ScaleNote    string `json:"scale_note,omitempty"`
		Output       string `json:"output,omitempty"`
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
	base := d.resolveBase(args, p.BaseImage)
	if _, err := os.Stat(base); err != nil {
		note := ""
		if !filepath.IsAbs(filepath.FromSlash(strings.TrimSpace(p.BaseImage))) {
			note = "（入参是相对路径且本次调用推不出会话工作区，已按旁车启动根 " + strings.TrimSpace(d.workDir) + " 找——文件在会话工作区时请传文件的绝对路径，或带 workspace=<会话工作目录的绝对路径>）"
		}
		return "", fmt.Errorf("底图不存在: %s%s", base, note)
	}
	if p.Output == "" {
		p.Output = "site_plan.png"
	}
	// 落点与 WritePaths 同一解析（2026-12-26 审计）：相对 output 推不出会话工作区即拒
	outAbs, rerr := wspath.ResolveNewFile(d.workDir, args, p.Output, "output", "base_image")
	if rerr != nil {
		return "", rerr
	}
	p.Output = outAbs
	if p.Drawio {
		if strings.TrimSpace(p.DrawioOutput) == "" {
			// 缺省 = 输出图（已解析）同目录同名
			p.DrawioOutput = d.drawioPathOf(p.Output, "")
		} else {
			dAbs, derr := wspath.ResolveNewFile(d.workDir, args, p.DrawioOutput, "drawio_output", "base_image", "output")
			if derr != nil {
				return "", derr
			}
			p.DrawioOutput = dAbs
		}
		if dir := filepath.Dir(p.DrawioOutput); dir != "." {
			_ = os.MkdirAll(dir, 0755)
		}
	}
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

	// 解释器解析（2026-11-29 工具级故障修）：逐候选探测 matplotlib，选可用者；
	// 全挂时错误带回 python 路径/退出码/输出头，不再出「exit 1 无诊断」。
	py, pyErr := resolvePythonWithMatplotlib()
	if pyErr != nil {
		return "", fmt.Errorf("diagram_gen 找不到可用解释器: %w", pyErr)
	}

	payload, _ := json.Marshal(map[string]interface{}{
		"base_image":    base,
		"items":         p.Items,
		"title":         p.Title,
		"legend":        legendOn,
		"north_arrow":   northOn,
		"grid":          p.Grid,
		"drawio":        p.Drawio,
		"drawio_output": p.DrawioOutput,
		"scale_note":    p.ScaleNote,
		"output":        p.Output,
	})
	// 脚本含底图叠绘+告警+drawio 导出，接近/超过 Windows ~32K 命令行上限：
	// 与 diagram_gen 同款落临时文件执行，用完即删。
	tmp, err := os.CreateTemp("", "gaea_siteplan_*.py")
	if err != nil {
		return "", fmt.Errorf("创建脚本临时文件失败: %w", err)
	}
	scriptPath := tmp.Name()
	defer func() { _ = os.Remove(scriptPath) }()
	if _, err := tmp.WriteString(sitePlanScript); err != nil {
		_ = tmp.Close()
		return "", fmt.Errorf("写入渲染脚本失败: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return "", fmt.Errorf("写入渲染脚本失败: %w", err)
	}
	cmd := exec.CommandContext(ctx, py, scriptPath)
	cmd.Env = pythonExecEnv()
	proc.HideWindow(cmd) // Windows: 防止弹出 cmd 黑框
	cmd.Stdin = strings.NewReader(string(payload))
	out, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("site_plan 执行失败: %w (python=%s)\n输出: %s",
			err, py, truncateRunes(string(out), 800))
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
