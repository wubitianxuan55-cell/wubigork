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
	"strconv"
	"strings"

	"gaea-sidecar/internal/proc"
	"gaea-sidecar/internal/wspath"
)

type chartGen struct{ workDir string }

func (chartGen) Name() string { return "chart_gen" }

func (chartGen) Description() string {
	return "matplotlib 统计图（V5 主口；V4 的 echart_render 需桌面壳未迁入）：单系列支持 bar 柱状图、line 折线图、pie 饼图、scatter 散点图、hbar 横向条形图、area 面积图、donut 环形图、waterfall 瀑布/桥图（量差归因：正负分色+连接线，show_total 追加合计柱）；多系列对比（多年份/多分组/多指标）传 series 数组，配合 grouped_bar 分组柱状、stacked_bar 堆叠柱状、bar 并列柱状、line 多折线、tornado 龙卷风图（敏感性：两系列围绕 baseline 左右展开）。参数 baseline=参考虚线、thousands=千分位（数值标签与刻度）；回执附图中文本清单（口径审计用——图内文字不进 docx 文本层扫描）。需要系统中安装 Python 和 matplotlib。"
}

func (chartGen) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "labels":{"type":"array","items":{"type":"string"},"description":"类别标签列表（多系列时作为共用类别轴）"},
  "values":{"type":"array","items":{"type":"number"},"description":"单系列数据值（与 labels 等长；传 series 时可省略）"},
  "series":{"type":"array","description":"多系列数据（对比场景）：每组 {name, values}，values 与 labels 等长；配合 grouped_bar/stacked_bar/bar/line 使用","items":{"type":"object","properties":{"name":{"type":"string","description":"系列名（图例显示）"},"values":{"type":"array","items":{"type":"number"},"description":"该系列数据值，与 labels 等长"}},"required":["values"]}},
  "chart_type":{"type":"string","description":"图表类型：bar（柱状）、line（折线）、pie（饼图）、scatter（散点）、hbar（横向条形）、area（面积）、donut（环形）、waterfall（瀑布/桥图：values=各因素增减量，正绿负红+连接线，show_total=true 追加合计柱）、grouped_bar（分组柱状，多系列）、stacked_bar（堆叠柱状，多系列）、tornado（龙卷风/敏感性：恰 2 个系列围绕 baseline 左右展开）","default":"bar"},
  "title":{"type":"string","description":"图表标题"},
  "output":{"type":"string","description":"输出图片路径（.png 或 .svg，建议绝对路径）。相对路径按会话工作区解析（锚=workspace），推不出即拒绝——不再静默落旁车启动根（2026-12-26 审计 B5，新文件落点口径补全）；缺省 chart.png 同口径","default":"chart.png"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——output 写相对路径时用它作锚"},
  "width_in":{"type":"number","description":"图宽（英寸，2..20；缺省 10）。文档用图按落纸宽度出图：16cm 版心≈6.3，图上 9pt 字落纸即 9pt；缺省 10in 宽插进文档会缩到约 60%、字号跟着缩","default":10},
  "height_in":{"type":"number","description":"图高（英寸，1..20；缺省 6）。版心图建议 3.5 左右","default":6},
  "dpi":{"type":"integer","description":"输出分辨率（72..300；缺省 150）","default":150},
  "xlabel":{"type":"string","description":"X轴标签"},
  "ylabel":{"type":"string","description":"Y轴标签"},
  "baseline":{"type":"number","description":"参考线（虚线）：竖图画水平参考线、hbar/tornado 画竖直参考线；tornado 的基准值（各系列值相对它左右展开）"},
  "thousands":{"type":"boolean","description":"千分位格式：数值标签与数值刻度加千分位（如 12,345；默认关）"},
  "show_total":{"type":"boolean","description":"waterfall：末尾追加「合计」柱（累计值）"}
},
"required":["labels"]
}`)
}

func (chartGen) ReadOnly() bool { return false }

func (c chartGen) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		Output string `json:"output,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, err
	}
	if strings.TrimSpace(p.Output) == "" {
		p.Output = "chart.png"
	}
	// 新文件落点（2026-12-26 审计 B5，与 officetools writeNew 同口径）：相对
	// output 推不出会话工作区即拒——不再静默落启动根；缺省 chart.png 相对名
	// 同口径（拒绝并指路是这条规矩的本意）。
	abs, err := wspath.ResolveNewFile(c.workDir, args, p.Output, "output")
	if err != nil {
		return nil, err
	}
	return []string{abs}, nil
}

type chartSeriesInput struct {
	Name   string    `json:"name,omitempty"`
	Values []float64 `json:"values"`
}

type chartInput struct {
	Labels    []string           `json:"labels"`
	Values    []float64          `json:"values"`
	Series    []chartSeriesInput `json:"series,omitempty"`
	ChartType string             `json:"chart_type,omitempty"`
	Title     string             `json:"title,omitempty"`
	Output    string             `json:"output,omitempty"`
	XLabel    string             `json:"xlabel,omitempty"`
	YLabel    string             `json:"ylabel,omitempty"`
	WidthIn   float64            `json:"width_in,omitempty"`
	HeightIn  float64            `json:"height_in,omitempty"`
	DPI       int                `json:"dpi,omitempty"`
	Baseline  *float64           `json:"baseline,omitempty"` // 参考线/龙卷风基准
	Thousands bool               `json:"thousands,omitempty"`
	ShowTotal bool               `json:"show_total,omitempty"` // waterfall：追加合计柱

	// clampNote 尺寸钳制提示（parseChartInput 里算出，Execute 拼进回执；
	// 不参与脚本输入）。空串=没有钳制发生。
	clampNote string
}

// chart_gen 出图尺寸缺省与钳制域。缺省 10×6in 不动（存量行为）；文档契约靠
// 参数引导——2026-12-03 实弹四坑之④：缺省 10in 宽的图插进 16cm 版心只剩 63%，
// 9pt 标注落纸 5.7pt，helper 的字号可读性检查报「56%」。
const (
	chartDefaultWidthIn  = 10.0
	chartDefaultHeightIn = 6.0
	chartDefaultDPI      = 150
)

// chartSeriesTypes 允许携带 series 多系列的类型；grouped_bar/stacked_bar 必须
// 多系列，bar/line 携带 series 时升级为并列柱状/多折线；tornado 必须恰 2 系列
// （龙卷风：低/高情景围绕 baseline 左右展开）。
var chartSeriesTypes = map[string]bool{"grouped_bar": true, "stacked_bar": true, "bar": true, "line": true, "tornado": true}

// chartSingleTypes 单系列（labels+values）合法类型白名单。
var chartSingleTypes = map[string]bool{"bar": true, "line": true, "pie": true, "scatter": true, "hbar": true, "area": true, "donut": true, "waterfall": true}

// parseChartInput 解析并校验参数。校验规则独立成纯函数供测试覆盖（真实渲染
// 依赖 Python+matplotlib，走独立冒烟测试）。
func parseChartInput(raw json.RawMessage) (chartInput, error) {
	var p chartInput
	if err := json.Unmarshal(raw, &p); err != nil {
		return p, fmt.Errorf("参数无效: %w", err)
	}
	given := chartGivenOf(raw)
	if len(p.Labels) == 0 {
		return p, fmt.Errorf("labels 不能为空")
	}
	if p.ChartType == "" {
		p.ChartType = "bar"
	}
	multi := len(p.Series) > 0
	if multi && !chartSeriesTypes[p.ChartType] {
		return p, fmt.Errorf("chart_type=%s 不支持 series 多系列（请用 grouped_bar/stacked_bar/bar/line/tornado）", p.ChartType)
	}
	if multi && p.ChartType == "tornado" && len(p.Series) != 2 {
		return p, fmt.Errorf("tornado 需要恰 2 个系列（低/高情景，围绕 baseline 左右展开），收到 %d 个", len(p.Series))
	}
	if multi {
		for i, s := range p.Series {
			if len(s.Values) != len(p.Labels) {
				return p, fmt.Errorf("series[%d] 的 values 长度（%d）与 labels（%d）不一致", i, len(s.Values), len(p.Labels))
			}
		}
		p, p.clampNote = clampChartSize(p, given)
		return p, nil
	}
	if p.ChartType == "grouped_bar" || p.ChartType == "stacked_bar" || p.ChartType == "tornado" {
		return p, fmt.Errorf("chart_type=%s 需要 series 参数提供多系列数据", p.ChartType)
	}
	if !chartSingleTypes[p.ChartType] {
		return p, fmt.Errorf("未知 chart_type=%s（支持 bar/line/pie/scatter/hbar/area/donut/waterfall/grouped_bar/stacked_bar/tornado）", p.ChartType)
	}
	if len(p.Values) == 0 {
		return p, fmt.Errorf("values 不能为空")
	}
	if len(p.Values) != len(p.Labels) {
		return p, fmt.Errorf("labels 和 values 长度不一致")
	}
	p, p.clampNote = clampChartSize(p, given)
	return p, nil
}

// chartSizeGiven 三个尺寸参数是否显式出现在请求里：区分「没给→走缺省、不算
// 钳制、不提示」与「给了越界值→要提示」（float64/int 零值区分不了这两者）。
// 显式 null 同缺席——与脚本 params.get('width_in') 的 None→`or 缺省` 一路同口径。
type chartSizeGiven struct {
	WidthIn  bool
	HeightIn bool
	DPI      bool
}

// chartGivenOf 从原始参数读给定标记（主参数已通过解析，这里不会再错）。
func chartGivenOf(raw json.RawMessage) chartSizeGiven {
	var p struct {
		WidthIn  *float64 `json:"width_in"`
		HeightIn *float64 `json:"height_in"`
		DPI      *int     `json:"dpi"`
	}
	if err := json.Unmarshal(raw, &p); err != nil {
		return chartSizeGiven{}
	}
	return chartSizeGiven{WidthIn: p.WidthIn != nil, HeightIn: p.HeightIn != nil, DPI: p.DPI != nil}
}

// clampChartSize 出图尺寸缺省与钳制（宽 2..20in、高 1..20in、dpi 72..300）。
// 生效值只在这里算（Execute 把钳完的值显式传给脚本，脚本里 `or 10` 等只剩下
// 拿到 0/None 兜底——Go 侧不会传 0，两边不会各算一套）。没给=走缺省不算钳制；
// 给了但越界（含 0/负数回落缺省）拼一条 from→to，回执明示（2026-12-27 批，
// 此前静默钳制）。数值写法与回执对齐：生效英寸一位小数（sizeNote 的 %.1f）、
// dpi 整数，来源值紧凑写法（1.9/21/0/-3）。
func clampChartSize(p chartInput, given chartSizeGiven) (chartInput, string) {
	var notes []string
	if p.WidthIn <= 0 {
		if given.WidthIn {
			notes = append(notes, fmt.Sprintf("width_in %s→%.1f（缺省）", fmtCompactNum(p.WidthIn), chartDefaultWidthIn))
		}
		p.WidthIn = chartDefaultWidthIn
	} else if p.WidthIn < 2 {
		notes = append(notes, fmt.Sprintf("width_in %s→2.0", fmtCompactNum(p.WidthIn)))
		p.WidthIn = 2
	} else if p.WidthIn > 20 {
		notes = append(notes, fmt.Sprintf("width_in %s→20.0", fmtCompactNum(p.WidthIn)))
		p.WidthIn = 20
	}
	if p.HeightIn <= 0 {
		if given.HeightIn {
			notes = append(notes, fmt.Sprintf("height_in %s→%.1f（缺省）", fmtCompactNum(p.HeightIn), chartDefaultHeightIn))
		}
		p.HeightIn = chartDefaultHeightIn
	} else if p.HeightIn < 1 {
		notes = append(notes, fmt.Sprintf("height_in %s→1.0", fmtCompactNum(p.HeightIn)))
		p.HeightIn = 1
	} else if p.HeightIn > 20 {
		notes = append(notes, fmt.Sprintf("height_in %s→20.0", fmtCompactNum(p.HeightIn)))
		p.HeightIn = 20
	}
	if p.DPI <= 0 {
		if given.DPI {
			notes = append(notes, fmt.Sprintf("dpi %d→%d（缺省）", p.DPI, chartDefaultDPI))
		}
		p.DPI = chartDefaultDPI
	} else if p.DPI < 72 {
		notes = append(notes, fmt.Sprintf("dpi %d→72", p.DPI))
		p.DPI = 72
	} else if p.DPI > 300 {
		notes = append(notes, fmt.Sprintf("dpi %d→300", p.DPI))
		p.DPI = 300
	}
	if len(notes) == 0 {
		return p, ""
	}
	return p, "参数已钳制：" + strings.Join(notes, "，")
}

// fmtCompactNum 越界来源值的紧凑写法（1.9/21/0/-3；'g' 去尾零）。
func fmtCompactNum(v float64) string { return strconv.FormatFloat(v, 'g', -1, 64) }

var chartScript = `
import json, sys, os
import logging, warnings
warnings.filterwarnings("ignore")
logging.getLogger("matplotlib").setLevel(logging.ERROR)
logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)
try:
    import numpy as np
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    import matplotlib.font_manager as fm
except ImportError:
    print(json.dumps({"ok": False, "error": "matplotlib not installed. Run: pip install matplotlib"}))
    sys.exit(1)

` + figureLayoutPython + `

# 中文字体：YaHei 优先（含 700 字重）；bold 变体缺失时把提示写进回执
#（D9，2026-11-20 缺陷清单：SimHei 单一 400 字重，bold 静默降级仅 warning）。
_font_note = ''
for font in ['Microsoft YaHei', 'SimHei', 'WenQuanYi Micro Hei', 'Noto Sans CJK SC', 'PingFang SC', 'Arial Unicode MS']:
    try:
        fm.findfont(font, fallback_to_default=False)
        plt.rcParams['font.sans-serif'] = [font]
        plt.rcParams['axes.unicode_minus'] = False
        try:
            if not any(e.weight in (700, 'bold') for e in fm.fontManager.ttflist if e.name == font):
                _font_note = '字体 ' + font + ' 无 bold 变体：fontweight="bold" 将按常规字重渲染'
        except Exception:
            pass
        break
    except:
        continue

params = json.loads(sys.stdin.buffer.read().decode('utf-8'))
labels = params.get('labels', [])
values = params.get('values', [])
series = params.get('series') or []   # Go json.Marshal 把 nil 切片发成显式 null，.get 的缺省值不生效（单系列图曾因此全炸）
ctype = params.get('chart_type', 'bar')
title = params.get('title', '')
output = params.get('output', 'chart.png')
xlabel = params.get('xlabel', '')
ylabel = params.get('ylabel', '')
fig_w = float(params.get('width_in') or 10)
fig_h = float(params.get('height_in') or 6)
dpi = int(params.get('dpi') or 150)
baseline = params.get('baseline')   # 参考线/龙卷风基准（None=不画）
thousands = bool(params.get('thousands'))
show_total = bool(params.get('show_total'))

def fmt_num(v):
    # 数值标签格式：thousands=true 时千分位（负号正常，-1,234）；否则原样。
    if not thousands:
        return str(v)
    try:
        if float(v) == int(v):
            return format(int(v), ',')
        return format(float(v), ',.2f')
    except Exception:
        return str(v)

PALETTE = [matplotlib.colors.to_hex(c) for c in plt.rcParams['axes.prop_cycle'].by_key().get('color', ['C0'])]
EDGE = matplotlib.colors.to_hex(plt.rcParams['figure.facecolor'])

fig, ax = plt.subplots(figsize=(fig_w, fig_h))
multi = len(series) > 0
is_pieish = ctype in ('pie', 'donut')

if not is_pieish:
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.set_axisbelow(True)
    ax.grid(axis='y', alpha=0.25, linewidth=0.6)

def legend(ax):
    ax.legend(frameon=False, fontsize=9, loc='best')

if multi and ctype in ('grouped_bar', 'stacked_bar', 'bar'):
    n = len(series)
    x = np.arange(len(labels))
    if ctype == 'stacked_bar':
        bottom = np.zeros(len(labels))
        for i, s in enumerate(series):
            vals = np.array(s.get('values'), dtype=float)
            ax.bar(x, vals, bottom=bottom, width=0.6, color=PALETTE[i % len(PALETTE)],
                   label=s.get('name') or ('S%d' % (i + 1)), edgecolor=EDGE)
            bottom += vals
    else:
        w = 0.8 / n
        for i, s in enumerate(series):
            offs = x - 0.4 + w * (i + 0.5)
            ax.bar(offs, s.get('values'), width=w * 0.92, color=PALETTE[i % len(PALETTE)],
                   label=s.get('name') or ('S%d' % (i + 1)), edgecolor=EDGE)
    ax.set_xticks(x)
    ax.set_xticklabels(labels, rotation=45, ha='right')
    legend(ax)
elif multi and ctype == 'line':
    x = np.arange(len(labels))
    for i, s in enumerate(series):
        ax.plot(x, s.get('values'), marker='o', linewidth=2, markersize=5,
                color=PALETTE[i % len(PALETTE)], label=s.get('name') or ('S%d' % (i + 1)))
    ax.set_xticks(x)
    ax.set_xticklabels(labels, rotation=45, ha='right')
    legend(ax)
elif multi and ctype == 'tornado':
    # 龙卷风/敏感性图（2026-12-23 太化南厂反馈 4.1）：恰 2 个系列（低/高情景）
    # 围绕 baseline 左右展开成对横向条。base 缺省 0。
    base = float(baseline) if baseline is not None else 0.0
    y = np.arange(len(labels))
    lo = np.array(series[0].get('values'), dtype=float)
    hi = np.array(series[1].get('values'), dtype=float)
    ax.barh(y, lo - base, left=base, height=0.55, color='#C62828',
            label=series[0].get('name') or '低情景', edgecolor=EDGE)
    ax.barh(y, hi - base, left=base, height=0.55, color='#2E7D32',
            label=series[1].get('name') or '高情景', edgecolor=EDGE)
    for i in range(len(labels)):
        ax.text(lo[i], i, fmt_num(lo[i]),
                va='center', ha='right' if lo[i] < base else 'left', fontsize=8)
        ax.text(hi[i], i, fmt_num(hi[i]), va='center',
                ha='left' if hi[i] >= base else 'right', fontsize=8)
    ax.axvline(base, color='#555555', linewidth=1, linestyle='--')
    ax.set_yticks(list(y))
    ax.set_yticklabels(labels)
    legend(ax)
elif ctype == 'waterfall':
    # 瀑布/桥图（量差归因，2026-12-23 太化南厂反馈 4.1）：values=各因素增减量，
    # 正绿负红，累计台阶+虚线连接线；show_total=true 末尾追加合计柱。
    cum = 0.0
    bottoms, heights, colors = [], [], []
    for v in values:
        bottoms.append(min(cum, cum + v))
        heights.append(abs(v))
        colors.append('#2E7D32' if v >= 0 else '#C62828')
        cum += v
    cats = list(labels)
    if show_total:
        cats = cats + ['合计']
        bottoms.append(0)
        heights.append(cum)
        colors.append('#37474F')
    x = range(len(cats))
    ax.bar(x, heights, bottom=bottoms, width=0.6, color=colors, edgecolor=EDGE)
    # 连接线：上一根柱的端点拉到下一根柱。循环跑到 len(cats)（2026-12-26 审计
    # B14）：此前 i+1<len(values) 把末根因素柱→合计柱的连线跳过，描述宣称
    # 「累计台阶+虚线连接线」而合计柱悬空；无合计柱时 len(cats)==len(values)
    # 行为不变。
    run = 0.0
    for i, v in enumerate(values):
        end = run + v
        if i + 1 < len(cats):
            ax.plot([i + 0.3, i + 1 - 0.3], [end, end], color='#999999',
                    linewidth=0.9, linestyle='--')
        # 标签按符号分侧（2026-12-27 方案场自测 fbmy5f38n7-0）：此前一律放柱顶——瀑布的
        # 负值柱顶在累计高水位上，标签被顶进标题区，排版自检报与图内标题重叠 21%。
        # 正值标签在柱顶上方，负值标签在柱底下方，各让出柱高与全图量程的 2%。
        span = max(abs(min(bottoms)), abs(max(b + h for b, h in zip(bottoms, heights))))
        up = v >= 0
        lab_y = max(run, end) if up else min(run, end)
        ax.text(i, lab_y + (abs(end - run) * 0.02 + span * 0.02) * (1 if up else -1),
                fmt_num(v), ha='center', va='bottom' if up else 'top', fontsize=8)
        run = end
    if show_total:
        ax.text(len(values), cum, fmt_num(cum), ha='center', va='bottom', fontsize=9, fontweight='bold')
    ax.set_xticks(list(x))
    ax.set_xticklabels(cats, rotation=45, ha='right')
    ax.axhline(0, color='#555555', linewidth=0.9)
elif ctype == 'bar':
    ax.bar(labels, values, color=PALETTE[0], edgecolor=EDGE)
    for i, v in enumerate(values):
        ax.text(i, v + max(values) * 0.01, fmt_num(v), ha='center', fontsize=9)
    ax.set_xticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=45, ha='right')
elif ctype == 'line':
    ax.plot(range(len(labels)), values, marker='o', linewidth=2, color=PALETTE[0], markersize=6)
    for i, v in enumerate(values):
        ax.text(i, v, fmt_num(v), ha='center', va='bottom', fontsize=9)
    ax.set_xticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=45, ha='right')
elif ctype == 'pie':
    colors = [PALETTE[i % len(PALETTE)] for i in range(len(values))]
    wedges, texts, autotexts = ax.pie(values, labels=labels, autopct='%1.1f%%',
                                      colors=colors, startangle=90, counterclock=False)
    for t in autotexts:
        t.set_fontsize(9)
elif ctype == 'donut':
    colors = [PALETTE[i % len(PALETTE)] for i in range(len(values))]
    wedges, texts, autotexts = ax.pie(values, labels=labels, autopct='%1.1f%%',
                                      colors=colors, startangle=90, counterclock=False,
                                      wedgeprops={'width': 0.42, 'edgecolor': EDGE})
    for t in autotexts:
        t.set_fontsize(9)
elif ctype == 'hbar':
    y = range(len(labels))
    ax.barh(y, values, color=PALETTE[0], edgecolor=EDGE)
    ax.set_yticks(list(y))
    ax.set_yticklabels(labels)
    ax.invert_yaxis()
    ax.grid(axis='y', visible=False)
    ax.grid(axis='x', alpha=0.25, linewidth=0.6)
    for i, v in enumerate(values):
        ax.text(v + max(values) * 0.01, i, fmt_num(v), va='center', fontsize=9)
elif ctype == 'area':
    x = range(len(labels))
    ax.plot(x, values, marker='o', linewidth=2, color=PALETTE[0], markersize=5)
    ax.fill_between(x, values, color=PALETTE[0], alpha=0.18)
    ax.set_xticks(list(x))
    ax.set_xticklabels(labels, rotation=45, ha='right')
elif ctype == 'scatter':
    x = list(range(len(values)))
    ax.scatter(x, values, color=PALETTE[0], s=60, alpha=0.7)
    if labels:
        ax.set_xticks(x)
        ax.set_xticklabels(labels, rotation=45, ha='right')

# 参考线（2026-12-23 批）：竖图画水平虚线，hbar 画竖直虚线；tornado 已自画基准线。
if baseline is not None and ctype != 'tornado' and not is_pieish:
    from matplotlib.ticker import FuncFormatter
    if ctype == 'hbar':
        ax.axvline(float(baseline), color='#888888', linewidth=1, linestyle='--')
    else:
        ax.axhline(float(baseline), color='#888888', linewidth=1, linestyle='--')

# 千分位刻度（数值轴；饼族无坐标轴不适用）。
if thousands and not is_pieish and ctype not in ('scatter',):
    from matplotlib.ticker import FuncFormatter
    fmt_tick = FuncFormatter(lambda v, _p: format(int(v), ','))
    if ctype == 'hbar':
        ax.xaxis.set_major_formatter(fmt_tick)
    else:
        ax.yaxis.set_major_formatter(fmt_tick)

if title:
    ax.set_title(title, fontsize=14, fontweight='bold')
if xlabel:
    ax.set_xlabel(xlabel)
if ylabel:
    ax.set_ylabel(ylabel)

plt.tight_layout()
layout_report = check_figure_layout(fig)
plt.savefig(output, dpi=dpi, bbox_inches='tight')

# 图中文本清单（2026-12-23 太化南厂反馈 4.3）：图内实际渲染出的全部文字
#（含数值标签/图例/刻度）——口径审计用（版本词残留在图里时 docx 文本层扫不到，
# 按这份清单核对，或对图跑 OCR）。
# 落纸字号估算（2026-12-24 太化南厂基坑支护实测反馈）：同一次扫描顺带取图内
# 非空文本的最小字号，print_scale_report 按插入宽度折算落纸字号——图字缩水
# 不再等用户反馈才发现。画布宽用实际 width_in（chart 的坐标轴留白占比小，
# figsize 即可代表出图宽，与 diagram 取成图宽的口径差异见各自注释）。
import matplotlib.text as _mtext
texts_seen = []
_min_font_pt = None
for _t in fig.findobj(match=_mtext.Text):
    _s = _t.get_text().strip()
    if not _s:
        continue
    try:
        _fs = float(_t.get_fontsize())
        if _min_font_pt is None or _fs < _min_font_pt:
            _min_font_pt = _fs
    except Exception:
        pass
    if _s not in texts_seen:
        texts_seen.append(_s)
plt.close()
size_bytes = os.path.getsize(output)
print(json.dumps({"ok": True, "output": output, "size_bytes": size_bytes,
                  "font_note": _font_note, "layout": layout_report,
                  "texts": texts_seen[:80],
                  "print_scale": print_scale_report(fig_w, _min_font_pt or 0.0),
                  "width_in": fig_w, "height_in": fig_h, "dpi": dpi},
                 ensure_ascii=False))
`

func (c chartGen) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	p, err := parseChartInput(args)
	if err != nil {
		return "", err
	}
	if p.Output == "" {
		p.Output = "chart.png"
	}
	// 落点与 WritePaths 同一解析（2026-12-26 审计 B5）：相对 output 推不出会话
	// 工作区即拒——不再静默落启动根。
	outAbs, rerr := wspath.ResolveNewFile(c.workDir, args, p.Output, "output")
	if rerr != nil {
		return "", rerr
	}
	p.Output = outAbs
	// 确保输出目录存在
	if dir := filepath.Dir(p.Output); dir != "." {
		_ = os.MkdirAll(dir, 0755)
	}

	// 查找 Python：Windows 优先 python（python3 常被商店别名劫持）
	python, pyErr := resolvePythonWithMatplotlib()
	if pyErr != nil {
		return "", fmt.Errorf("chart_gen 找不到可用解释器: %w", pyErr)
	}

	input := map[string]interface{}{
		"labels":     p.Labels,
		"values":     p.Values,
		"series":     p.Series,
		"chart_type": p.ChartType,
		"title":      p.Title,
		"output":     p.Output,
		"xlabel":     p.XLabel,
		"ylabel":     p.YLabel,
		"width_in":   p.WidthIn,
		"height_in":  p.HeightIn,
		"dpi":        p.DPI,
		"baseline":   p.Baseline,
		"thousands":  p.Thousands,
		"show_total": p.ShowTotal,
	}
	inputJSON, _ := json.Marshal(input)

	cmd := exec.CommandContext(ctx, python, "-c", chartScript)
	cmd.Env = pythonExecEnv()
	proc.HideWindow(cmd) // Windows: 防止弹出 cmd 黑框
	cmd.Stdin = strings.NewReader(string(inputJSON))
	output, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("Python 执行失败: %w\n输出: %s", err, string(output))
	}

	var result struct {
		OK         bool               `json:"ok"`
		Error      string             `json:"error"`
		Output     string             `json:"output"`
		SizeBytes  int64              `json:"size_bytes"`
		FontNote   string             `json:"font_note"`
		Layout     figureLayoutReport `json:"layout"`
		Texts      []string           `json:"texts"`
		PrintScale figurePrintScale   `json:"print_scale"`
	}
	if err := json.Unmarshal(output, &result); err != nil {
		return "", fmt.Errorf("解析结果失败: %w\n输出: %s", err, string(output))
	}
	if !result.OK {
		return "", fmt.Errorf("图表生成失败: %s", result.Error)
	}

	layoutNote := ""
	if p.clampNote != "" {
		// 越界参数回执明示（与下方「⚠ 10in 宽的图…」提示同级），排在最前。
		layoutNote += "\n⚠ " + p.clampNote
	}
	layoutNote += "\n" + formatFigureLayout(result.Layout, result.FontNote)
	// 图中文本清单（口径审计面）：图内实际渲染出的全部文字——版本词/旧数残留
	// 在图里时 docx 文本层扫不到，按这份清单核对（太化南厂反馈 4.3）。
	if len(result.Texts) > 0 {
		inv := result.Texts
		if len(inv) > 20 {
			inv = inv[:20]
		}
		layoutNote += fmt.Sprintf("\n图中文本 %d 条（口径审计用；前 %d）：%s", len(result.Texts), len(inv), strings.Join(inv, "｜"))
	}
	// 落纸字号（2026-12-24 太化南厂基坑支护实测反馈）：按 16.6cm 版心等比缩放
	// 后的图内最小字号，跌破 6.5pt 明确警告并建议重出尺寸（比「图字太小」的
	// 用户反馈早一轮暴露）。宽 ≥9in 的静态提示保留在下方 sizeNote。
	if pw := figurePrintWarn(result.PrintScale, "建议 width_in≈6.3、height_in≈3.5 重出"); pw != "" {
		layoutNote += "\n⚠ " + pw
	} else if result.PrintScale.At16_6.MinFontPt > 0 {
		layoutNote += fmt.Sprintf("\n落纸字号（16.6cm 版心）≈%.1fpt（画布 %.1fin，图内最小 %.0fpt）",
			result.PrintScale.At16_6.MinFontPt, result.PrintScale.FigWidthIn, result.PrintScale.MinFontPt)
	}
	sizeNote := fmt.Sprintf("%.1f×%.1f in @%ddpi", p.WidthIn, p.HeightIn, p.DPI)
	if p.WidthIn >= 9 {
		sizeNote += "；10in 宽的图插进 16cm 版心会缩到约 60%，文档用图建议 width_in≈6.3、height_in≈3.5（图上字号即落纸字号）"
	}
	if len(p.Series) > 0 {
		return fmt.Sprintf("✅ 图表已生成: %s（%d 字节，类型: %s，%s）\n标题: %s\n系列: %d · 类别: %d%s",
			result.Output, result.SizeBytes, p.ChartType, sizeNote, p.Title, len(p.Series), len(p.Labels), layoutNote), nil
	}
	return fmt.Sprintf("✅ 图表已生成: %s（%d 字节，类型: %s，%s）\n标题: %s\n数据点: %d%s",
		result.Output, result.SizeBytes, p.ChartType, sizeNote, p.Title, len(p.Values), layoutNote), nil
}
