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

func init() { tool.RegisterBuiltin(diagramGen{}) }

// diagramGen 生成框架图/流程图（matplotlib 确定性渲染，中文清晰）。
// 与 chart_gen（统计图表）互补：文字密集的结构图（架构图/流程图/框架图）
// 走本工具，避免文生图模型把中文渲染成乱码。
//
// 2026-11-29 量字定框根修（方案档图件质量批）：框宽与文字从此同源——先实测
// 文字渲染 bbox 再定节点框，画布由框的实测排布反推；折行按实测宽度+标点禁则
// （行首不落收尾标点、行尾不留开括号），不再写死 14 字一刀切；画布宽度设上限，
// 横排流程层数多时自动 S 形多行折排；framework 模式接上 edges（此前连线全被
// 忽略只画中央聚合箭头）。
type diagramGen struct{ workDir string }

func (diagramGen) Name() string { return "diagram_gen" }

func (diagramGen) Description() string {
	return "生成框架图/流程图（matplotlib，中文清晰）：架构图、层级框架图、业务流程/流程图。flow 模式按 edges 拓扑自动分层，支持分支/汇合（layout=vertical 自上而下分层，默认；horizontal 从左到右按列展开，层数多时自动 S 形多行折排）与回边（复检不合格→返工这类循环画成侧向绕行的虚线弧）；节点框按文字实测尺寸自适应（量字定框），长文字自动按标点禁则折行，不会出现文字出框或孤字断行。输入节点与连线，输出 PNG。文字密集的结构图请用本工具，不要用文生图（Flux/Z-Image-Turbo 会把中文画成乱码）。"
}

func (diagramGen) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "title":{"type":"string","description":"图表标题（中文可正常渲染）"},
  "kind":{"type":"string","enum":["framework","flow"],"description":"framework=分层框架图（按 level 分组横向排布，edges 提供时按节点连线）；flow=流程图（按 edges 拓扑分层，入度 0 的节点在最上层，支持分支/汇合与回边（循环画成虚线弧）","default":"framework"},
  "layout":{"type":"string","enum":["vertical","horizontal"],"description":"flow 模式布局方向：vertical=自上而下分层（默认）；horizontal=从左到右按列展开，层数多时自动 S 形多行折排","default":"vertical"},
  "nodes":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string"},"label":{"type":"string","description":"节点文字（过长按实测宽度+标点禁则自动折行）"},"level":{"type":"integer","description":"framework 模式的分层号，0 为顶层"},"group":{"type":"string","description":"framework 模式的层名（同 level 节点建议同一 group）"}},"required":["id","label"]},"description":"节点列表"},
  "edges":{"type":"array","items":{"type":"object","properties":{"from":{"type":"string"},"to":{"type":"string"},"label":{"type":"string"}},"required":["from","to"]},"description":"连线（flow 模式决定拓扑分层，支持分支/汇合；framework 模式提供时按节点连线，不提供则层间画聚合箭头）"},
  "output":{"type":"string","description":"输出图片路径（.png）","default":"diagram.png"}
},
"required":["nodes"]
}`)
}

func (diagramGen) ReadOnly() bool { return false }

func (d diagramGen) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		Output string `json:"output,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, err
	}
	if strings.TrimSpace(p.Output) == "" {
		p.Output = "diagram.png"
	}
	return []string{resolveIn(d.workDir, p.Output)}, nil
}

func (diagramGen) CompactDescription() string     { return compactDesc["diagram_gen"] }
func (diagramGen) CompactSchema() json.RawMessage { return compactSchema["diagram_gen"] }

// computeFlowLevels 计算 flow 模式的拓扑分层（纯函数，便于单测）：
// 入度 0 的节点 level=0，其余节点 level = 所有前驱 level 的最大值 + 1；
// 引用未知节点的边忽略。回边（环里指回搜索栈上节点的边）不参与分层，见
// computeFlowLayout。
func computeFlowLevels(ids []string, edges [][2]string) (map[string]int, error) {
	levels, _, err := computeFlowLayout(ids, edges)
	return levels, err
}

// computeFlowLayout 拓扑分层并认出回边（2026-11-28 黄甲反馈：复检不合格→再次
// 扩挖这类闭环流程图是施工方案的常态，此前报「循环依赖」直接拒画）。回边摘出
// 后对剩下的无环图做最长路径分层；回边按边下标标出，交给脚本画成侧向绕行的
// 虚线弧。
func computeFlowLayout(ids []string, edges [][2]string) (map[string]int, map[int]bool, error) {
	back := splitBackEdges(ids, edges)
	known := make(map[string]struct{}, len(ids))
	for _, id := range ids {
		known[id] = struct{}{}
	}
	adj := make(map[string][]string, len(ids))
	indeg := make(map[string]int, len(ids))
	for _, id := range ids {
		indeg[id] = 0
	}
	for i, e := range edges {
		if back[i] {
			continue
		}
		if _, ok := known[e[0]]; !ok {
			continue
		}
		if _, ok := known[e[1]]; !ok {
			continue
		}
		adj[e[0]] = append(adj[e[0]], e[1])
		indeg[e[1]]++
	}
	// Kahn 拓扑 + 最长路径分层：maxPred 在节点出队时已汇聚全部前驱的最大 level+1
	maxPred := make(map[string]int, len(ids))
	done := make(map[string]bool, len(ids))
	queue := make([]string, 0, len(ids))
	for _, id := range ids {
		if indeg[id] == 0 {
			queue = append(queue, id)
		}
	}
	levels := make(map[string]int, len(ids))
	for len(queue) > 0 {
		cur := queue[0]
		queue = queue[1:]
		done[cur] = true
		lv := maxPred[cur]
		levels[cur] = lv
		for _, next := range adj[cur] {
			if lv+1 > maxPred[next] {
				maxPred[next] = lv + 1
			}
			indeg[next]--
			if indeg[next] == 0 {
				queue = append(queue, next)
			}
		}
	}
	if len(done) < len(known) {
		// 摘净回边后理论上必是无环图；走到这里说明回边识别有漏，如实报错。
		stuck := make([]string, 0, len(ids)-len(done))
		for _, id := range ids {
			if !done[id] {
				stuck = append(stuck, id)
			}
		}
		return nil, nil, fmt.Errorf("flow 节点存在循环依赖: %s", strings.Join(stuck, ", "))
	}
	return levels, back, nil
}

// splitBackEdges 用深度优先搜索认出有向图里的回边：指向搜索栈上节点的边（含
// 自环）。任一有向环至少含一条回边，摘掉全部回边后剩下的必是无环图。节点按
// ids 顺序、邻接按边顺序访问，结果确定。返回的 map 以边下标为键。
func splitBackEdges(ids []string, edges [][2]string) map[int]bool {
	known := make(map[string]struct{}, len(ids))
	for _, id := range ids {
		known[id] = struct{}{}
	}
	adj := make(map[string][]int, len(ids))
	for i, e := range edges {
		if _, ok := known[e[0]]; ok {
			if _, ok := known[e[1]]; ok {
				adj[e[0]] = append(adj[e[0]], i)
			}
		}
	}
	const (
		unvisited = iota
		onStack
		done
	)
	state := make(map[string]int, len(ids))
	back := map[int]bool{}
	var visit func(u string)
	visit = func(u string) {
		state[u] = onStack
		for _, ei := range adj[u] {
			switch state[edges[ei][1]] {
			case onStack:
				back[ei] = true
			case unvisited:
				visit(edges[ei][1])
			}
		}
		state[u] = done
	}
	for _, id := range ids {
		if state[id] == unvisited {
			visit(id)
		}
	}
	return back
}

// diagramScript 渲染脚本。布局全程以英寸为单位（1 数据单位=1 英寸），所有
// 框体尺寸来自 matplotlib renderer 的文字实测 bbox（量字定框），画布尺寸由
// 框的排布反推——文字与框同源，杜绝「框宽按节点数算、折行按字数硬切」两张皮。
var diagramScript = `
import json, sys, os
import logging, warnings
warnings.filterwarnings("ignore")
logging.getLogger("matplotlib").setLevel(logging.ERROR)
logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)
try:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
    import matplotlib.font_manager as fm
except ImportError:
    print(json.dumps({"ok": False, "error": "matplotlib not installed. Run: pip install matplotlib"}))
    sys.exit(1)

` + figureLayoutPython + `

# 中文字体：Microsoft YaHei 优先（D9，2026-11-20 缺陷清单：SimHei 只有单一
# 400 字重，fontweight=bold 会静默降级、仅 findfont warning——YaHei 含 700）；
# 选完后探测 bold 变体，缺失则把提示写进回执（不再静默）。
_font_note = ''
for font in ['Microsoft YaHei', 'SimHei', 'Noto Sans CJK SC', 'PingFang SC']:
    try:
        fm.findfont(font, fallback_to_default=False)
        plt.rcParams['font.sans-serif'] = [font]
        plt.rcParams['axes.unicode_minus'] = False
        try:
            if not any(e.weight in (700, 'bold') for e in fm.fontManager.ttflist if e.name == font):
                _font_note = '字体 ' + font + ' 无 bold 变体：fontweight="bold" 将按常规字重渲染（层次请用字号/颜色承担）'
        except Exception:
            pass
        break
    except Exception:
        continue

params = json.loads(sys.stdin.buffer.read().decode('utf-8'))
title = params.get('title', '')
kind = params.get('kind', 'framework')
layout = params.get('layout', 'vertical')
nodes = params.get('nodes') or []   # nil 切片=显式 null（同 chart_gen series 修复）
edges = params.get('edges') or []
levels = params.get('levels') or {}   # flow 模式：Go 端拓扑分层结果 id -> level；nil map=显式 null
output = params.get('output', 'diagram.png')

if not nodes:
    print(json.dumps({"ok": False, "error": "nodes 不能为空"}))
    sys.exit(1)

# 调色板与 chart_gen 对齐
PALETTE = ['#4C8BF5', '#F6A609', '#34A853', '#EA4335', '#9B59B6',
           '#00BCD4', '#FF7043', '#8D6E63', '#7986CB', '#66BB6A']
NAVY = '#1F3864'
TEXT = '#33383F'

def theme(i):
    return PALETTE[i % len(PALETTE)]

def mix_white(hex_color, alpha):
    """主题色叠白底（color-mix 效果），返回淡版色作节点底色。"""
    h = hex_color.lstrip('#')
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    mix = lambda c: int(round(255 * (1 - alpha) + c * alpha))
    return '#%02x%02x%02x' % (mix(r), mix(g), mix(b))

# ── 度量基础设施 ──────────────────────────────────────────────
# 节点字号统一 12pt；画布宽度上限 10.4in：插入 A4 正文 140mm 后仍有 ~6.3pt
# 有效字号，不低于 engineering-figures 的 6pt 成图字号下限。
DPI = 100
NODE_FS = 12
FIG_W_MAX = 10.4
MARGIN = 0.7
PAD_X, PAD_Y = 0.16, 0.13
CROSS_GAP = 0.45     # 层内节点间距
ROW_GAP = 0.3        # 带内分排的排间距
COL_GAP = 0.5        # 横排列间距
DEPTH_GAP = 1.0      # 层间距（留箭头空间）
BACK_DIP = 1.3       # 回边弧的固定鼓出深度

_mfig = plt.figure(figsize=(1, 1), dpi=DPI)
_mfig.canvas.draw()
_mr = _mfig.canvas.get_renderer()

def text_inch(s, fontsize):
    """实测文字渲染尺寸（英寸）：所有框体尺寸的唯一事实源。"""
    t = _mfig.text(0.5, 0.5, str(s), fontsize=fontsize)
    bb = t.get_window_extent(renderer=_mr)
    t.remove()
    return bb.width / DPI, bb.height / DPI

_CLOSING = '，。、；：！？）】》」』%％…—·”’'
_OPENING = '（【《「『“‘'

def _fit_chars(s, budget_inch, fontsize):
    """二分找实测宽度 ≤ budget 的最大前缀长度。"""
    lo, hi, best = 1, len(s), 0
    while lo <= hi:
        mid = (lo + hi) // 2
        if text_inch(s[:mid], fontsize)[0] <= budget_inch:
            best = mid
            lo = mid + 1
        else:
            hi = mid - 1
    return best

def _wrap_one(s, budget_inch, fontsize):
    if not s:
        return s
    if text_inch(s, fontsize)[0] <= budget_inch:
        return s
    lines = []
    rest = s
    while text_inch(rest, fontsize)[0] > budget_inch:
        brk = _fit_chars(rest, budget_inch, fontsize)
        if brk <= 0:
            brk = 1
        # 行尾禁则：不得以开括号/开引号收尾 → 回退到它之前
        while brk > 1 and rest[brk - 1] in _OPENING:
            brk -= 1
        if brk <= 1:
            brk = 1
        # 行首禁则：下一行不得以收尾标点开头 → 把它收进本行（悬挂标点）
        while brk < len(rest) and rest[brk] in _CLOSING:
            brk += 1
        lines.append(rest[:brk])
        rest = rest[brk:]
    if rest:
        lines.append(rest)
    return '\n'.join(lines)

def wrap_kinsoku(s, budget_inch, fontsize):
    """按实测宽度折行+标点禁则。调用方给的显式换行先按行拆分再逐段折。"""
    return '\n'.join(_wrap_one(p, budget_inch, fontsize) for p in str(s).split('\n'))

def node_box(nd, fontsize, budget_inch):
    """节点 → {'id','label','w','h'}：折行文字实测 bbox + 内边距。"""
    label = nd.get('label', nd.get('id', ''))
    wrapped = wrap_kinsoku(label, max(0.6, budget_inch - 2 * PAD_X), fontsize)
    w, h = text_inch(wrapped, fontsize)
    return {'id': str(nd.get('id')), 'label': wrapped,
            'w': w + 2 * PAD_X, 'h': h + 2 * PAD_Y}

def shrink_budgets(items, cap, fontsize):
    """层内折行预算从宽到窄搜索：先尽量单行，放不下再收窄；全部超限交给分排。"""
    boxes = None
    for budget in [4.2, 3.6, 3.0, 2.6, 2.2, 1.9]:
        boxes = [node_box(nd, fontsize, budget) for nd in items]
        extent = sum(b['w'] for b in boxes) + CROSS_GAP * (len(boxes) - 1)
        if extent <= cap:
            return boxes
    return boxes

def band_rows(boxes, cap):
    """层内框按宽度贪心分排（带内小网格）：返回排的列表。"""
    rows, cur, cur_w = [], [], 0.0
    for b in boxes:
        add = b['w'] + (CROSS_GAP if cur else 0.0)
        if cur and cur_w + add > cap:
            rows.append(cur)
            cur, cur_w = [b], b['w']
        else:
            cur.append(b)
            cur_w += add
    if cur:
        rows.append(cur)
    return rows

def row_extent(row):
    return sum(b['w'] for b in row) + CROSS_GAP * (len(row) - 1)

def draw_node(ax, x, y, w, h, label, edge_color, fontsize=NODE_FS):
    box = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02",
                         linewidth=1.2, edgecolor=edge_color,
                         facecolor=mix_white(edge_color, 0.15))
    ax.add_patch(box)
    text = ax.text(x + w/2, y + h/2, label, fontsize=fontsize,
                   ha="center", va="center", color=TEXT)
    return box, text

def draw_arrow(ax, x1, y1, x2, y2, label=""):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                                 mutation_scale=16, color="#7f7f7f", linewidth=1.4))
    if label:
        mx, my = (x1+x2)/2, (y1+y2)/2
        ax.text(mx, my, label, fontsize=9, ha="center", va="center",
                color="#7f7f7f", bbox=dict(facecolor="white", edgecolor="none", pad=0.8))

def draw_back_arrow(ax, x1, y1, x2, y2, rad, dip, label="", side_right=True):
    # 回边（复检不合格→返工这类循环）：走节点侧面绕行的虚线弧，不压在层间直线上。
    # 弧的鼓出深度固定为 dip（rad 按弦长反算）：弦越长越浅弯，不会沉出画布。
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                                 mutation_scale=16, color="#B04A3A", linewidth=1.3,
                                 linestyle=(0, (4, 3)),
                                 connectionstyle="arc3,rad=%s" % rad))
    if label:
        # 标签放弧顶（弦中点沿鼓向偏移）：arc3 的 rad>0 鼓向行进方向右侧
        # （法向量 (uy,-ux)）、rad<0 鼓向左侧；与弧的实际位置绑定，不再按朝向猜
        # （修标签飞出画布外）。
        L = max(((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5, 0.01)
        ux, uy = (x2 - x1) / L, (y2 - y1) / L
        side = 1.0 if rad >= 0 else -1.0
        mx = (x1 + x2) / 2.0 + uy * side * dip * 0.72
        my = (y1 + y2) / 2.0 - ux * side * dip * 0.72
        ax.text(mx, my, label, fontsize=9, ha="center", va="center",
                color="#B04A3A", bbox=dict(facecolor="white", edgecolor="none", pad=0.8))

def draw_edge(ax, a, b, label="", back=False, orient='v', dip=BACK_DIP, force_axis=None):
    """按两框相对位置自动选出发边侧（横向主导走侧缘、纵向主导走上下缘）；
    force_axis='v'/'h' 可强制（S 形跨行连线走上下缘，避免长斜线）。"""
    if back:
        if orient == 'v':
            sx, sy = a[0] + a[2]/2 + 0.05, a[1]
            ex, ey = b[0] + b[2]/2 + 0.05, b[1]
            chord = ((ex - sx) ** 2 + (ey - sy) ** 2) ** 0.5
            rad = min(0.9, 2.0 * dip / max(chord, 0.01))
            draw_back_arrow(ax, sx, sy, ex, ey, rad, dip, label, side_right=True)
        else:
            sx, sy = a[0], a[1] - a[3]/2 - 0.05
            ex, ey = b[0], b[1] - b[3]/2 - 0.05
            chord = ((ex - sx) ** 2 + (ey - sy) ** 2) ** 0.5
            rad = -min(0.9, 2.0 * dip / max(chord, 0.01))
            draw_back_arrow(ax, sx, sy, ex, ey, rad, dip, label, side_right=False)
        return
    dx, dy = b[0] - a[0], b[1] - a[1]
    horiz = abs(dx) >= abs(dy)
    if force_axis == 'v':
        horiz = False
    elif force_axis == 'h':
        horiz = True
    if horiz:
        sgn = 1.0 if dx > 0 else -1.0
        x1, y1 = a[0] + sgn * (a[2]/2 + 0.05), a[1]
        x2, y2 = b[0] - sgn * (b[2]/2 + 0.05), b[1]
    else:
        sgn = 1.0 if dy > 0 else -1.0
        x1, y1 = a[0], a[1] + sgn * (a[3]/2 + 0.05)
        x2, y2 = b[0], b[1] - sgn * (b[3]/2 + 0.05)
    draw_arrow(ax, x1, y1, x2, y2, label)

layout_boxes = []
place = {}
node_row = {}   # 横向 S 形模式下 id → 行号（跨行连线判定用）；纵向恒空

if kind == "flow":
    # 按 Go 端拓扑分层结果铺排：层 = 拓扑推进方向。
    #   vertical：层间自上而下，层内节点横排（放不下带内分排）；
    #   horizontal：层间从左到右按列展开，深度总宽超上限时自动 S 形多行折排。
    horiz = (layout == 'horizontal')
    lv_of = {str(k): int(v) for k, v in (levels or {}).items()}
    by_level = {}
    for nd in nodes:
        by_level.setdefault(lv_of.get(str(nd.get('id')), 0), []).append(nd)
    order = sorted(by_level)

    has_back = any(e.get('back') for e in edges)
    # 回边预留分朝向：纵向在右缘留侧弧+标签位；横向在底部留弧位即可
    back_pad_v = (BACK_DIP + 1.1) if (has_back and not horiz) else 0.0
    back_pad_h = (BACK_DIP + 0.6) if (has_back and horiz) else 0.0
    cap = FIG_W_MAX - 2 * MARGIN - back_pad_v

    layer_boxes = []
    for lv in order:
        layer_boxes.append((lv, shrink_budgets(by_level[lv], cap, NODE_FS)))

    if not horiz:
        # 纵向：每层一条带（必要时带内分排），画布宽=最宽带+margins
        rows_per_layer = [band_rows(bs, cap) for _, bs in layer_boxes]
        band_heights = [sum(max(b['h'] for b in row) for row in rows) + ROW_GAP * (len(rows) - 1)
                        for rows in rows_per_layer]
        fig_w = max(7.0, min(FIG_W_MAX,
                    max(row_extent(row) for rows in rows_per_layer for row in rows))
                    + 2 * MARGIN + back_pad_v)
        fig_h = sum(band_heights) + DEPTH_GAP * (len(rows_per_layer) - 1) + 1.5
        fig, ax = plt.subplots(figsize=(fig_w, fig_h))
        ax.set_xlim(0, fig_w)
        ax.set_ylim(0, fig_h)
        ax.axis('off')
        avail = fig_w - back_pad_v
        band_top = fig_h - 0.75
        for li, rows in enumerate(rows_per_layer):
            color = theme(li)
            band_h = band_heights[li]
            ry = band_top
            for row in rows:
                row_h = max(b['h'] for b in row)
                x = (avail - row_extent(row)) / 2.0
                for b in row:
                    cx, cy = x + b['w']/2, ry - row_h/2
                    box, text = draw_node(ax, cx - b['w']/2, cy - b['h']/2, b['w'], b['h'], b['label'], color)
                    layout_boxes.append({"name": b['id'], "text": text, "box": box})
                    place[b['id']] = (cx, cy, b['w'], b['h'])
                    x += b['w'] + CROSS_GAP
                ry -= row_h + ROW_GAP
            band_top -= band_h + DEPTH_GAP
        orient = 'v'
    else:
        # 横向：每层一列（层内节点纵排）；列按宽度贪心分行，偶数行反向（S 形）
        cols = []
        for ci, (lv, bs) in enumerate(layer_boxes):
            cols.append({'boxes': bs, 'ci': ci,
                         'w': max(b['w'] for b in bs),
                         'h': sum(b['h'] for b in bs) + 0.22 * (len(bs) - 1)})
        grid_rows, cur, cur_w = [], [], 0.0
        for c in cols:
            add = c['w'] + (COL_GAP if cur else 0.0)
            if cur and cur_w + add > cap:
                grid_rows.append(cur)
                cur, cur_w = [c], c['w']
            else:
                cur.append(c)
                cur_w += add
        if cur:
            grid_rows.append(cur)
        row_extents = [sum(c['w'] for c in row) + COL_GAP * (len(row) - 1) for row in grid_rows]
        row_heights = [max(c['h'] for c in row) for row in grid_rows]
        fig_w = max(7.0, max(row_extents) + 2 * MARGIN)
        fig_h = sum(row_heights) + 0.55 * (len(grid_rows) - 1) + 1.2 + back_pad_h
        fig, ax = plt.subplots(figsize=(fig_w, fig_h))
        ax.set_xlim(0, fig_w)
        ax.set_ylim(0, fig_h)
        ax.axis('off')
        node_row = {}
        row_top = fig_h - 0.7
        for r, row in enumerate(grid_rows):
            y_center = row_top - row_heights[r] / 2.0
            ext = row_extents[r]
            fwd = (r % 2 == 0)
            x = (fig_w - ext) / 2.0 if fwd else (fig_w + ext) / 2.0
            step = 1.0 if fwd else -1.0
            for c in row:
                yy = y_center + c['h'] / 2.0
                col_color = theme(c['ci'])
                for b in c['boxes']:
                    cx, cy = x + step * c['w'] / 2.0, yy - b['h'] / 2.0
                    box, text = draw_node(ax, cx - b['w']/2, cy - b['h']/2, b['w'], b['h'], b['label'], col_color)
                    layout_boxes.append({"name": b['id'], "text": text, "box": box})
                    place[b['id']] = (cx, cy, b['w'], b['h'])
                    node_row[b['id']] = r
                    yy -= b['h'] + 0.22
                x += step * (c['w'] + COL_GAP)
            row_top -= row_heights[r] + 0.55
        orient = 'h'

    for e in edges:
        a = place.get(str(e.get('from')))
        b = place.get(str(e.get('to')))
        if not a or not b or a is b:
            continue
        force = None
        if orient == 'h' and node_row.get(str(e.get('from'))) != node_row.get(str(e.get('to'))):
            force = 'v'   # S 形跨行连线走上下缘，不出长斜线
        draw_edge(ax, a, b, e.get('label', ''), back=bool(e.get('back')), orient=orient, force_axis=force)
elif kind == "framework":
    # 按 level 分组；同 level 节点横向排布；edges 提供时按节点连线，否则层间聚合箭头
    groups = {}
    order = []
    for n in nodes:
        lv = int(n.get('level', 0))
        if lv not in groups:
            groups[lv] = []
            order.append(lv)
        groups[lv].append(n)
    order.sort()
    nlevel = len(order)
    cap = FIG_W_MAX - 2 * MARGIN - 0.6   # 左侧留层名竖排列
    bands = []
    for idx, lv in enumerate(order):
        boxes = shrink_budgets(groups[lv], cap, NODE_FS)
        rows = band_rows(boxes, cap)
        bands.append({'group': groups[lv][0].get('group', ''), 'rows': rows,
                      'height': sum(max(b['h'] for b in row) for row in rows) + ROW_GAP * (len(rows) - 1),
                      'extent': max(row_extent(row) for row in rows)})
    fig_w = max(7.0, max(b['extent'] for b in bands) + 2 * MARGIN + 0.6)
    fig_h = sum(b['height'] for b in bands) + 0.8 * nlevel + 1.4
    fig, ax = plt.subplots(figsize=(fig_w, fig_h))
    ax.set_xlim(0, fig_w)
    ax.set_ylim(0, fig_h)
    ax.axis('off')
    band_top = fig_h - 0.7
    band_mids = []
    for idx, band in enumerate(bands):
        color = theme(idx)
        lane_h = band['height']
        # 层背景条（主题色淡版）+ 左侧竖排层名
        ax.add_patch(FancyBboxPatch((0.3, band_top - lane_h - 0.1), fig_w - 0.6, lane_h + 0.2,
                                    boxstyle="round,pad=0.02", linewidth=1,
                                    edgecolor=color, facecolor=mix_white(color, 0.08)))
        if band['group']:
            ax.text(0.55, band_top - lane_h/2, str(band['group']), fontsize=12, fontweight="bold",
                    color=NAVY, va="center", rotation=90)
        ry = band_top
        for row in band['rows']:
            row_h = max(b['h'] for b in row)
            x = 0.6 + ((fig_w - 0.6) - row_extent(row)) / 2.0
            for b in row:
                cx, cy = x + b['w']/2, ry - row_h/2
                box, text = draw_node(ax, cx - b['w']/2, cy - b['h']/2, b['w'], b['h'], b['label'], color)
                layout_boxes.append({"name": b['id'], "text": text, "box": box})
                place[b['id']] = (cx, cy, b['w'], b['h'])
                x += b['w'] + CROSS_GAP
            ry -= row_h + ROW_GAP
        band_mids.append((band_top - lane_h / 2.0, band_top, band_top - lane_h))
        band_top -= lane_h + 0.8

    if edges:
        for e in edges:
            a = place.get(str(e.get('from')))
            b = place.get(str(e.get('to')))
            if not a or not b or a is b:
                continue
            draw_edge(ax, a, b, e.get('label', ''), orient='v')
    else:
        for idx in range(len(band_mids) - 1):
            _, top_y, bot_y = band_mids[idx]
            _, next_top, _ = band_mids[idx + 1]
            draw_arrow(ax, fig_w/2, bot_y - 0.12, fig_w/2, next_top + 0.12)
else:
    print(json.dumps({"ok": False, "error": "kind 仅支持 framework/flow"}))
    sys.exit(1)

if title:
    ax.set_title(title, fontsize=15, fontweight="bold", color=NAVY)
plt.tight_layout()
layout_report = check_figure_layout(fig, layout_boxes)

# 画布收紧到实际内容：轴占满画布时 bbox_inches='tight' 不会裁掉空边
# （axes 外包=整幅画布），改为手动并集全部图形元素，按其外包+6px 白边裁。
from matplotlib.transforms import Bbox as _Bbox
fig.canvas.draw()
_r = fig.canvas.get_renderer()
_bbs = []
for _a in (list(ax.patches) + list(ax.lines) + list(ax.texts)
           + [ax.title] + ([ax.get_legend()] if ax.get_legend() else [])):
    try:
        _b = _a.get_window_extent(renderer=_r)
        if _b.width > 0 or _b.height > 0:
            _bbs.append(_b)
    except Exception:
        pass
_bbox_arg = "tight"
if _bbs:
    _u = _bbs[0]
    for _b in _bbs[1:]:
        _u = _Bbox.union([_u, _b])
    _u = _u.padded(6)
    # window extent 是显示像素；bbox_inches 按英寸取值（÷ 渲染 dpi）
    _d = float(fig.dpi)
    _bbox_arg = _Bbox([[_u.x0 / _d, _u.y0 / _d], [_u.x1 / _d, _u.y1 / _d]])
plt.savefig(output, dpi=150, bbox_inches=_bbox_arg)
plt.close()

size_bytes = os.path.getsize(output)
print(json.dumps({"ok": True, "output": output, "size_bytes": size_bytes,
                  "nodes": len(nodes), "font_note": _font_note,
                  "layout": layout_report}, ensure_ascii=False))
`

func (d diagramGen) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Title  string `json:"title,omitempty"`
		Kind   string `json:"kind,omitempty"`
		Layout string `json:"layout,omitempty"`
		Nodes  []struct {
			ID    string `json:"id"`
			Label string `json:"label"`
			Level int    `json:"level,omitempty"`
			Group string `json:"group,omitempty"`
		} `json:"nodes"`
		Edges []struct {
			From  string `json:"from"`
			To    string `json:"to"`
			Label string `json:"label,omitempty"`
			Back  bool   `json:"back,omitempty"`
		} `json:"edges,omitempty"`
		Levels map[string]int `json:"levels,omitempty"`
		Output string         `json:"output,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	if len(p.Nodes) == 0 {
		return "", fmt.Errorf("nodes 不能为空")
	}
	if p.Kind == "" {
		p.Kind = "framework"
	}
	if p.Kind != "framework" && p.Kind != "flow" {
		return "", fmt.Errorf("kind 仅支持 framework/flow")
	}
	if p.Layout == "" {
		p.Layout = "vertical"
	}
	if p.Layout != "vertical" && p.Layout != "horizontal" {
		return "", fmt.Errorf("layout 仅支持 vertical/horizontal")
	}
	for i := range p.Nodes {
		if strings.TrimSpace(p.Nodes[i].ID) == "" {
			p.Nodes[i].ID = fmt.Sprintf("n%d", i+1)
		}
		if strings.TrimSpace(p.Nodes[i].Label) == "" {
			p.Nodes[i].Label = p.Nodes[i].ID
		}
	}
	if p.Kind == "flow" {
		ids := make([]string, len(p.Nodes))
		for i := range p.Nodes {
			ids[i] = p.Nodes[i].ID
		}
		pairs := make([][2]string, len(p.Edges))
		for i := range p.Edges {
			pairs[i] = [2]string{p.Edges[i].From, p.Edges[i].To}
		}
		levels, back, err := computeFlowLayout(ids, pairs)
		if err != nil {
			return "", err
		}
		for i := range p.Edges {
			p.Edges[i].Back = back[i]
		}
		p.Levels = levels
	}
	if p.Output == "" {
		p.Output = "diagram.png"
	}
	p.Output = resolveIn(d.workDir, p.Output)
	if dir := filepath.Dir(p.Output); dir != "." {
		_ = os.MkdirAll(dir, 0755)
	}

	// 查找 Python：Windows 优先 python（python3 常被商店别名劫持）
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

	payload, _ := json.Marshal(p)
	cmd := exec.CommandContext(ctx, py, "-c", diagramScript)
	cmd.Env = proc.CommandEnv()
	hideBashWindow(cmd) // Windows: 防止弹出 cmd 黑框
	cmd.Stdin = strings.NewReader(string(payload))
	out, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("diagram_gen 执行失败: %w\n%s", err, strings.TrimSpace(string(out)))
	}
	var res map[string]interface{}
	if err := json.Unmarshal(out, &res); err != nil {
		return "", fmt.Errorf("diagram_gen 输出解析失败: %s", strings.TrimSpace(string(out)))
	}
	if ok, _ := res["ok"].(bool); !ok {
		return "", fmt.Errorf("diagram_gen: %v", res["error"])
	}
	var checked struct {
		FontNote string             `json:"font_note"`
		Layout   figureLayoutReport `json:"layout"`
	}
	if err := json.Unmarshal(out, &checked); err == nil {
		res["layout_warning"] = formatFigureLayout(checked.Layout, checked.FontNote)
	}
	outJSON, _ := json.Marshal(res)
	return string(outJSON), nil
}

var _ tool.Tool = diagramGen{}
