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

// diagramGen 生成框架图/流程图（matplotlib 确定性渲染，中文清晰）。
// 与 chart_gen（统计图表）互补：文字密集的结构图（架构图/流程图/框架图）
// 走本工具，避免文生图模型把中文渲染成乱码。
//
// 2026-11-29 量字定框根修（方案档图件质量批）：框宽与文字从此同源——先实测
// 文字渲染 bbox 再定节点框，画布由框的实测排布反推；折行按实测宽度+标点禁则；
// 横排流程自动 S 形多行折排；framework 接上 edges。
//
// 2026-11-29 drawio 蒸馏落地（docs/gaea-drawio-distill-2026-11.md，第二刀）：
// 布局补齐 Sugiyama 后两阶段——交叉消减（加权中位数交替扫，mxMedianHybridCrossingReduction
// 思想）与坐标精排（邻居中位数定位+防重叠链压界，mxCoordinateAssignment 思想）；
// 层间连线改通道布线（横移只在带间空隙、竖穿选带内空隙 x、平行边分离）——
// 连线不再压节点框；新增 .drawio 导出（mxGraphModel XML，drawio 桌面版可
// 人工精修）。
//
// 2026-11-30 边标签量位定标（方案档图件质量续刀）：同源双分支边（筛下↔筛上）
// 标签锚中点裸放 100% overlap——标签改为登记制（路径+锚点），全部边画完后
// flush_edge_labels 统一放量：实测 bbox，锚点被占（撞已放标签/节点框）时沿
// 各自路径按弧长前后找空位，再不行法向双侧偏移兜底。回边标签锚弧顶后同样
// 走该队列（退役各自的临时推离逻辑）。
//
// 2026-11-30 避障正交布线（drawio 蒸馏 libavoid 思想移植，刀②补全）：draw_edge
// 直线段穿节点框（Liang-Barsky 判交，障碍=框+NODE_BUF 膨胀）时改走正交肘形——
// 出边短柄降入带间/列间空隙走廊直行再入目标（全堵回退直线）；S 形跨行斜线、
// framework 跨带连线同治。回执 avoid_routes=绕行边数。
type diagramGen struct{ workDir string }

func (diagramGen) Name() string { return "diagram_gen" }

func (diagramGen) Description() string {
	return "生成框架图/流程图（matplotlib，中文清晰）：架构图、层级框架图、业务流程/流程图。flow 模式按 edges 拓扑自动分层+交叉消减+坐标精排（连线短且不压节点），支持分支/汇合（layout=vertical 自上而下分层，默认；horizontal 从左到右按列展开，层数多时自动 S 形多行折排）与回边（循环画成侧向绕行的虚线弧）。A4 版式约束：画布高/宽超 A4 纵排可用比例（~1.75）时竖排自动列分（竖向蛇形，层序列分装多列并排），保证插入 A4 正文 140mm 版心不二次缩水；回执带 aspect 与 a4_note。节点框按文字实测尺寸自适应（量字定框），长文字自动按标点禁则折行，数字量纲片段（如 -9.0 m）整体不拆。图题缺省不画进图内（题注由正文题注承担，避免双标题；show_title=true 才画）；回执带图中文本清单、每节点折行结果与落纸字号估算（print_scale），fallback_straight=绕行失败回退直线的边数（>0 时图上可能有边压框，需检查）。drawio=true 可同时导出 .drawio（mxGraphModel XML，可用 drawio 桌面版人工精修）。输入节点与连线，输出 PNG。文字密集的结构图请用本工具，不要用文生图（Flux/Z-Image-Turbo 会把中文画成乱码）。"
}

func (diagramGen) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "title":{"type":"string","description":"图名（元数据：.drawio 页名与回执标识用；缺省不画进图内——图题由正文题注承担，避免双标题；确需图内大标题时传 show_title=true）"},
  "show_title":{"type":"boolean","description":"true=把 title 画成图内大标题（缺省 false：图题只由正文题注承担，2026-12-24 太化南厂实测反馈双标题问题）"},
  "kind":{"type":"string","enum":["framework","flow"],"description":"framework=分层框架图（按 level 分组横向排布，edges 提供时按节点连线）；flow=流程图（按 edges 拓扑分层+交叉消减+A4 列分，支持分支/汇合与回边（循环画成虚线弧）","default":"framework"},
  "layout":{"type":"string","enum":["vertical","horizontal"],"description":"flow 模式布局方向：vertical=自上而下分层（默认）；horizontal=从左到右按列展开，层数多时自动 S 形多行折排","default":"vertical"},
  "nodes":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string"},"label":{"type":"string","description":"节点文字（过长按实测宽度+标点禁则自动折行，数字量纲片段如 -9.0 m 整体不拆）"},"level":{"type":"integer","description":"framework 模式的分层号，0 为顶层"},"group":{"type":"string","description":"framework 模式的层名（同 level 节点建议同一 group）"}},"required":["id","label"]},"description":"节点列表"},
  "edges":{"type":"array","items":{"type":"object","properties":{"from":{"type":"string"},"to":{"type":"string"},"label":{"type":"string"}},"required":["from","to"]},"description":"连线（flow 模式决定拓扑分层，支持分支/汇合；framework 模式提供时按节点连线，不提供则层间画聚合箭头）"},
  "drawio":{"type":"boolean","description":"true=同时导出 .drawio（mxGraphModel XML，drawio 桌面版可人工精修）"},
  "drawio_output":{"type":"string","description":".drawio 输出路径（可选，缺省=输出图同目录同名 .drawio）。相对路径按会话工作区解析（锚=workspace），推不出即拒绝——不再静默落旁车启动根（2026-12-26 审计 B5）"},
  "output":{"type":"string","description":"输出图片路径（.png，建议绝对路径）。相对路径按会话工作区解析（锚=workspace），推不出即拒绝——不再静默落旁车启动根（2026-12-26 审计 B5，新文件落点口径补全）；缺省 diagram.png 同口径","default":"diagram.png"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——output/drawio_output 写相对路径时用它作锚"}
},
"required":["nodes"]
}`)
}

func (diagramGen) ReadOnly() bool { return false }

func (d diagramGen) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		Output       string `json:"output,omitempty"`
		Drawio       bool   `json:"drawio,omitempty"`
		DrawioOutput string `json:"drawio_output,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, err
	}
	if strings.TrimSpace(p.Output) == "" {
		p.Output = "diagram.png"
	}
	// 新文件落点（2026-12-26 审计 B5，与 officetools writeNew 同口径）：相对
	// output/drawio_output 推不出会话工作区即拒——不再静默落启动根；缺省
	// diagram.png 相对名同口径。
	outAbs, err := wspath.ResolveNewFile(d.workDir, args, p.Output, "output")
	if err != nil {
		return nil, err
	}
	paths := []string{outAbs}
	if p.Drawio {
		drawio := p.DrawioOutput
		if strings.TrimSpace(drawio) != "" {
			drawio, err = wspath.ResolveNewFile(d.workDir, args, drawio, "drawio_output")
			if err != nil {
				return nil, err
			}
		} else {
			drawio = d.drawioPathOf(outAbs, "") // 输出已是绝对路径，派生即绝对
		}
		paths = append(paths, drawio)
	}
	return paths, nil
}

// drawioPathOf 解析 .drawio 落点：显式路径优先，缺省=输出图同目录同名 .drawio。
func (diagramGen) drawioPathOf(output, drawioOutput string) string {
	if strings.TrimSpace(drawioOutput) != "" {
		return drawioOutput
	}
	base := strings.TrimSuffix(output, filepath.Ext(output))
	if base == "" {
		base = "diagram"
	}
	return base + ".drawio"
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
// 布局=完整 Sugiyama 四阶段：断环（Go 端）→最长路径分层（Go 端）→加权中位数
// 交叉消减→邻居中位数坐标精排（2026-11-29 drawio 蒸馏 mxMedianHybridCrossingReduction
// / mxCoordinateAssignment 思想移植）；层间连线走通道布线（横移只在带间空隙）。
var diagramScript = `
import json, sys, os, re
import logging, warnings
warnings.filterwarnings("ignore")
logging.getLogger("matplotlib").setLevel(logging.ERROR)
logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)
try:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
    from xml.sax.saxutils import escape as _xesc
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
show_title = bool(params.get('show_title'))   # 缺省不画图内标题（2026-12-24 太化南厂实测反馈双标题）
kind = params.get('kind', 'framework')
layout = params.get('layout', 'vertical')
nodes = params.get('nodes') or []   # nil 切片=显式 null（同 chart_gen series 修复）
edges = params.get('edges') or []
levels = params.get('levels') or {}   # flow 模式：Go 端拓扑分层结果 id -> level；nil map=显式 null
want_drawio = bool(params.get('drawio'))
drawio_output = params.get('drawio_output') or ''
output = params.get('output', 'diagram.png')

if not nodes:
    print(json.dumps({"ok": False, "error": "nodes 不能为空"}))
    sys.exit(1)

# 跟随 Matplotlib 当前主题（默认颜色循环与 rcParams）
PALETTE = [matplotlib.colors.to_hex(c) for c in plt.rcParams['axes.prop_cycle'].by_key().get('color', ['C0'])]
BACKGROUND = matplotlib.colors.to_hex(plt.rcParams['figure.facecolor'])
TEXT = matplotlib.colors.to_hex(plt.rcParams['text.color'])
NAVY = TEXT

def theme(i):
    return PALETTE[i % len(PALETTE)]

def mix_background(hex_color, alpha):
    """主题色叠当前画布底色（color-mix 效果），返回淡版色作节点底色。"""
    h = hex_color.lstrip('#')
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    br, bg, bb = [int(round(v * 255)) for v in matplotlib.colors.to_rgb(BACKGROUND)]
    mix = lambda base, c: int(round(base * (1 - alpha) + c * alpha))
    return '#%02x%02x%02x' % (mix(br, r), mix(bg, g), mix(bb, b))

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
NODE_BUF = 0.12      # 通道布线的障碍 buffer（in）
PARA_OFF = 0.10      # 平行边通道偏移步长（drawio mxParallelEdgeSpacing 思想）
DIO_SCALE = 100      # .drawio 导出：in → px
A4_RATIO = 1.75      # A4 纵排正文可用高/宽比（~247mm/140mm），超则自动列分
col_h_target = 9.5   # 列分目标列高（in），列并排放不下时逐轮 ×0.8 递减

_mfig = plt.figure(figsize=(1, 1), dpi=DPI)
_mfig.canvas.draw()
_mr = _mfig.canvas.get_renderer()

def text_inch(s, fontsize):
    """实测文字渲染尺寸（英寸）：所有框体尺寸的唯一事实源。"""
    t = _mfig.text(0.5, 0.5, str(s), fontsize=fontsize)
    bb = t.get_window_extent(renderer=_mr)
    t.remove()
    return bb.width / DPI, bb.height / DPI

# __WRAP_BLOCK_BEGIN__
# （上面标记行是 diagtools 测试整段抽取 wrap_kinsoku 真跑的定位点：两根标记行
#   都必须独占一行，且本块注释里不得再出现标记原文，否则抽取会被截断）
_CLOSING = '，。、；：！？）】》」』%％…—·”’'
_OPENING = '（【《「『“‘'

# 2026-12-24 太化南厂基坑支护实测反馈：「约-9.0 m平台」被折成「约-9」/「.0 m」——
# 数字量纲片段（带符号小数/千分位数字 + 可选的一个空格与单位：ASCII 字母单位、
# %、℃ 或常见中文量纲字）整体不拆，折行不得落在片段内部。
_NUMFRAG_RE = re.compile(
    r'[-+−]?\d+(?:[.,]\d+)*(?:\s?(?:%|％|°C|℃|[A-Za-zµμ]+|[毫米厘分米千米平方方吨条根株块件座个处]))?')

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

def _avoid_numfrag_break(s, brk, budget_inch, fontsize):
    """折点落在数字量纲片段内部时整体不拆（2026-12-24 太化南厂实测反馈）：
    挪到片段起点（起点>0，片段整体留给下一行）或片段终点（片段顶头且整段
    装得进本行预算时）；片段顶头又比整行预算还长才放弃保护逐字切（此时若
    仍挪折点会原地不动，外层 while 死循环——这就是循环出口）。"""
    for m in _NUMFRAG_RE.finditer(s):
        if m.start() < brk < m.end():
            if m.start() > 0:
                return m.start()
            if text_inch(m.group(), fontsize)[0] <= budget_inch:
                return m.end()
            return brk
    return brk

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
        # 数字量纲片段整体不拆（先于标点禁则：片段首字符是 -/+/数字，不在
        # 禁则集里，后置的回退/悬挂不会把折点重新推进片段内部；brk 每轮至少
        # 前进 1 字符，循环必有出口）。
        brk = _avoid_numfrag_break(rest, brk, budget_inch, fontsize)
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
    """按实测宽度折行+标点禁则（数字量纲片段整体不拆）。调用方给的显式换行
    先按行拆分再逐段折。"""
    return '\n'.join(_wrap_one(p, budget_inch, fontsize) for p in str(s).split('\n'))
# __WRAP_BLOCK_END__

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
                         facecolor=mix_background(edge_color, 0.15))
    ax.add_patch(box)
    text = ax.text(x + w/2, y + h/2, label, fontsize=fontsize,
                   ha="center", va="center", color=TEXT)
    return box, text

node_artists = {}   # id → (patch, text)：坐标精排后回写画面位置用

def sync_artists():
    """坐标精排只改 place；节点框/文字的 artist 必须回写，否则图不动。"""
    for nid, (box, text) in node_artists.items():
        cx, cy, w, h = place[nid]
        try:
            box.set_x(cx - w / 2.0)
            box.set_y(cy - h / 2.0)
            text.set_position((cx, cy))
        except Exception:
            pass

def draw_arrow(ax, x1, y1, x2, y2, label=""):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                                 mutation_scale=16, color=TEXT, linewidth=1.4))
    if label:
        # 标签不即时落图：登记进量位定标队列（flush_edge_labels 统一防重叠）
        _pending_labels.append({'pts': [(x1, y1), (x2, y2)], 'label': label,
                                'color': TEXT,
                                'anchor': ((x1 + x2) / 2.0, (y1 + y2) / 2.0)})

def draw_polyline(ax, pts, label="", color=TEXT, lw=1.4):
    """通道布线折线：末段带箭头；标签登记进量位定标队列（锚点=弧长中点）。"""
    clean = [pts[0]]
    for p in pts[1:]:
        if abs(p[0] - clean[-1][0]) > 1e-9 or abs(p[1] - clean[-1][1]) > 1e-9:
            clean.append(p)
    if len(clean) == 1:
        return
    if len(clean) == 2:
        draw_arrow(ax, clean[0][0], clean[0][1], clean[1][0], clean[1][1], label)
        return
    xs = [p[0] for p in clean]
    ys = [p[1] for p in clean]
    ax.plot(xs[:-1], ys[:-1], color=color, lw=lw, solid_capstyle='round', zorder=2)
    ax.annotate('', xy=clean[-1], xytext=clean[-2], zorder=2,
                arrowprops=dict(arrowstyle='-|>', color=color, lw=lw, mutation_scale=16))
    if label:
        _pending_labels.append({'pts': clean, 'label': label, 'color': color,
                                'anchor': None})

def draw_back_arrow(ax, x1, y1, x2, y2, rad, dip, label="", side_right=True):
    # 回边（复检不合格→返工这类循环）：走节点侧面绕行的虚线弧，不压在层间直线上。
    # 弧的鼓出深度固定为 dip（rad 按弦长反算）：弦越长越浅弯，不会沉出画布。
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                                 mutation_scale=16, color=PALETTE[3], linewidth=1.3,
                                 linestyle=(0, (4, 3)),
                                 connectionstyle="arc3,rad=%s" % rad))
    if label:
        # 标签锚弧顶（弦中点沿鼓向偏移）：arc3 的 rad>0 鼓向行进方向右侧
        # （法向量 (uy,-ux)）、rad<0 鼓向左侧；防撞节点/其他标签统一交量位
        # 定标（flush_edge_labels 沿弦前后找空位），不再各自为战。
        L = max(((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5, 0.01)
        ux, uy = (x2 - x1) / L, (y2 - y1) / L
        side = 1.0 if rad >= 0 else -1.0
        nx, ny = uy * side, -ux * side
        anchor = ((x1 + x2) / 2.0 + nx * dip * 0.72,
                  (y1 + y2) / 2.0 + ny * dip * 0.72)
        _pending_labels.append({'pts': [(x1, y1), (x2, y2)], 'label': label,
                                'color': PALETTE[3], 'anchor': anchor})

# ── 避障正交布线（drawio 蒸馏 libavoid 思想移植，2026-11-30 刀②）────────
# 直线段（尤其 S 形跨行的斜线、同带/跨带连线）穿节点框时改走正交肘形：
# 出边 jetty 短柄（已有 ±0.05 缘出点）→ 降/横移到带间·列间空隙走廊 →
# 走廊直行 → 升入目标。障碍=节点框+NODE_BUF 膨胀；判交=Liang-Barsky
# （与 site_plan 动线告警同款裁剪式）；走廊候选=膨胀框间隙中点，按离中心
# 距离排序（确定）；全堵回退原直线（排版体检兜底可见）。
_avoid_count = 0      # 走了肘形绕行的边数（回执 avoid_routes 供验收）
_fallback_count = 0   # 绕行全部候选失败、回退直线的边数（>0 说明图上有边可能压框，fbmyb24dza-0）

def _path_blocked(pts):
    """折线任一段穿障碍框（跳过包含整条折线首/尾端的框=起终点自身）。"""
    if len(pts) < 2:
        return True
    def _contains(pt, nid):
        pcx, pcy, pw, ph = place[nid]
        return (abs(pt[0] - pcx) <= pw / 2 + NODE_BUF and
                abs(pt[1] - pcy) <= ph / 2 + NODE_BUF)
    ends = [nid for nid in place if _contains(pts[0], nid) or _contains(pts[-1], nid)]
    for i in range(len(pts) - 1):
        ax_, ay_ = pts[i]
        bx_, by_ = pts[i + 1]
        dx, dy = bx_ - ax_, by_ - ay_
        for nid in place:
            if nid in ends:
                continue
            pcx, pcy, pw, ph = place[nid]
            xmin, xmax = pcx - pw/2 - NODE_BUF, pcx + pw/2 + NODE_BUF
            ymin, ymax = pcy - ph/2 - NODE_BUF, pcy + ph/2 + NODE_BUF
            t0, t1 = 0.0, 1.0
            ok = True
            for p, q in ((-dx, ax_ - xmin), (dx, xmax - ax_),
                         (-dy, ay_ - ymin), (dy, ymax - ay_)):
                if p == 0:
                    if q < 0:
                        ok = False
                        break
                else:
                    r = q / p
                    if p < 0:
                        if r > t0:
                            t0 = r
                    else:
                        if r < t1:
                            t1 = r
            if ok and t0 <= t1:
                return True
    return False

def _gap_mids(lo, hi, span_lo, span_hi, vertical):
    """行程带 [span_lo,span_hi] 内走廊坐标候选：与行程带相交的膨胀框沿
    垂直（vertical=True→按 y 收集，走廊是水平线）或水平方向的间隙中点，
    按离 (lo+hi)/2 距离排序。"""
    rects = []
    for nid in place:
        pcx, pcy, pw, ph = place[nid]
        if vertical:
            a0, a1 = pcx - pw/2 - NODE_BUF, pcx + pw/2 + NODE_BUF
            b0, b1 = pcy - ph/2 - NODE_BUF, pcy + ph/2 + NODE_BUF
        else:
            a0, a1 = pcy - ph/2 - NODE_BUF, pcy + ph/2 + NODE_BUF
            b0, b1 = pcx - pw/2 - NODE_BUF, pcx + pw/2 + NODE_BUF
        if a1 < span_lo or a0 > span_hi:
            continue
        rects.append((b0, b1))
    if not rects:
        return []
    rects.sort()
    mids, prev = [], lo - 0.1
    for (r0, r1) in rects:
        if r0 > prev:
            mids.append((prev + r0) / 2.0)
        prev = max(prev, r1)
    if hi > prev:
        mids.append((prev + hi) / 2.0)
    center = (lo + hi) / 2.0
    mids.sort(key=lambda m: (round(abs(m - center), 4), round(m, 4)))
    return mids

def _side_lanes(fixed, vertical, lo, hi):
    """沿行程轴的侧移车道候选（fbmyb24dza-0）：与 fixed 处直线相交（vertical=
    False→y=fixed 的横线，True→x=fixed 的竖线）的膨胀框间隙中点，按离 fixed
    近排序取前 4。lo/hi=车道允许范围（调用方给两端点行程 span ±1.5）——此前
    过滤区间误传 fixed,fixed 候选恒空；改用 -1e9/1e9 开窗后探针线上只有一个框
    时空隙中点=((-1e9+框缘)/2)≈±5e8，荒谬车道被采纳、路径总长 5e8，标签沿
    路径采样走上亿次吃满内存（2027-01-01 泄漏实证，place_edge_label 死循环）。"""
    mids = _gap_mids(lo, hi, fixed, fixed, vertical)
    mids.sort(key=lambda m: (round(abs(m - fixed), 4), round(m, 4)))
    return mids[:4]

def _route_in_canvas(pts):
    """候选路由所有坐标必须落在画布 [0,fig_w]×[0,fig_h] 内（±0.2 余量）——走廊/
    车道候选来自真实几何，越界即荒谬候选（第二道护栏：任何坐标越界的路由直接
    不算数；fig_w/fig_h 三种 kind 都有，back_pad_v 只有 flow 竖向分支有，不用）。"""
    for (x, y) in pts:
        if not (-0.2 <= x <= fig_w + 0.2 and -0.2 <= y <= fig_h + 0.2):
            return False
    return True

def _box_at(pt):
    """端点所在的框（含 NODE_BUF 容差；找不到返回 None）。"""
    for nid in place:
        pcx, pcy, pw, ph = place[nid]
        if abs(pt[0] - pcx) <= pw/2 + NODE_BUF and abs(pt[1] - pcy) <= ph/2 + NODE_BUF:
            return nid
    return None

def _endpoint_side_routes(x1, y1, x2, y2, corridors):
    """端点直边被同列层叠兄弟框封死时的侧缘出/入变体（fbmyb24dza-0）：源底被
    同列下方兄弟框顶住→先从源侧缘平出再降走廊；目标顶被同列上方兄弟框压住→
    走廊走到目标旁车道、升到目标中线、平进目标侧缘（drawio orthogonalEdgeStyle
    对这种拓扑同样走侧缘）。竖向出/入口专用；横向布局的层叠框在上下方、不挡
    左右缘直边，不需要这组变体。"""
    out = []
    sb = _box_at((x1, y1))
    tb = _box_at((x2, y2))
    for ym in corridors:
        if sb is not None:
            scx, scy, sw2 = place[sb][0], place[sb][1], place[sb][2] / 2.0
            for s in (+1, -1):
                lane = scx + s * (sw2 + NODE_BUF + 0.12)
                out.append([(scx + s * (sw2 + 0.05), scy), (lane, scy), (lane, ym), (x2, ym), (x2, y2)])
        if tb is not None:
            tcx, tcy, tw2 = place[tb][0], place[tb][1], place[tb][2] / 2.0
            for s in (+1, -1):
                lane = tcx + s * (tw2 + NODE_BUF + 0.12)
                out.append([(x1, y1), (x1, ym), (lane, ym), (lane, tcy), (tcx + s * (tw2 + 0.05), tcy)])
    return out

def _avoid_route(x1, y1, x2, y2, horiz):
    """正交肘形绕行：走廊候选（带/列间隙中点）× 出入 stub 侧移车道
    （_side_lanes）逐组合判交，首个全通者胜；还不通再试端点侧缘出/入变体
    （_endpoint_side_routes，同列层叠兄弟框封死直边时）；全堵返回 None
    （回退原直线，回执 fallback_straight 计数）。side-step 处理「整条带挡住
    竖降 stub」——stub 先横移到侧旁空隙再降走廊。"""
    global _avoid_count
    if not horiz:
        lo, hi = min(y1, y2), max(y1, y2)
        ys = [(y1 + y2) / 2.0]
        for m in _gap_mids(lo, hi, min(x1, x2), max(x1, x2), True):
            if lo - 1e-9 <= m <= hi + 1e-9:
                ys.append(m)
        xs = [x1] + _side_lanes(y1, False, min(x1, x2) - 1.5, max(x1, x2) + 1.5)
        for ym in ys:
            for fx in xs:
                pts = [(x1, y1), (fx, y1), (fx, ym), (x2, ym), (x2, y2)]
                if not _path_blocked(pts) and _route_in_canvas(pts):
                    _avoid_count += 1
                    return pts
        for pts in _endpoint_side_routes(x1, y1, x2, y2, ys):
            if not _path_blocked(pts) and _route_in_canvas(pts):
                _avoid_count += 1
                return pts
    else:
        lo, hi = min(x1, x2), max(x1, x2)
        xs = [(x1 + x2) / 2.0]
        for m in _gap_mids(lo, hi, min(y1, y2), max(y1, y2), False):
            if lo - 1e-9 <= m <= hi + 1e-9:
                xs.append(m)
        ys = [y1] + _side_lanes(x1, True, min(y1, y2) - 1.5, max(y1, y2) + 1.5)
        for xm in xs:
            for fy in ys:
                pts = [(x1, y1), (xm, y1), (xm, fy), (x2, fy), (x2, y2)]
                if not _path_blocked(pts) and _route_in_canvas(pts):
                    _avoid_count += 1
                    return pts
    return None

def draw_edge(ax, a, b, label="", back=False, orient='v', dip=BACK_DIP, force_axis=None):
    """按两框相对位置自动选出发边侧（横向主导走侧缘、纵向主导走上下缘）；
    force_axis='v'/'h' 可强制（S 形跨行连线走上下缘，避免长斜线）。
    直线段穿节点框时自动改走避障肘形（_avoid_route，2026-11-30 刀②）。"""
    global _fallback_count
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
    # 直线段穿框 → 正交肘形绕行（libavoid 刀②）；全候选不通回退直线并计数
    # （fbmyb24dza-0：回退直线会压框，回执 fallback_straight 让调用方看得到）
    if _path_blocked([(x1, y1), (x2, y2)]):
        pts = _avoid_route(x1, y1, x2, y2, horiz)
        if pts is not None:
            draw_polyline(ax, pts, label)
            return
        _fallback_count += 1
    draw_arrow(ax, x1, y1, x2, y2, label)

# ── 边标签量位定标（2026-11-30 方案档图件质量续刀）────────────────────
# 同源双分支（筛下↔筛上）标签 100% overlap 实锤后的根修：标签不再随边即时
# 落图，先登记（路径+锚点+颜色），全部边画完后统一放量——实测标签 bbox，
# 锚点被占（撞已放标签/节点框）时沿各自路径按弧长前后找空位，再不行沿锚点
# 处法向双侧偏移兜底。同源分支各自沿自己的分支段错开；处理顺序=边序（确定）。
_pending_labels = []   # {'pts':[(x,y),...], 'label':str, 'color':str, 'anchor':(x,y)|None}
_label_boxes = []      # 已放标签的数据坐标 bbox（x0,y0,x1,y1）

def _poly_len(pts):
    return sum(((pts[i+1][0]-pts[i][0])**2 + (pts[i+1][1]-pts[i][1])**2) ** 0.5
               for i in range(len(pts)-1))

def _poly_at(pts, s):
    """折线弧长 s 处的坐标（线性插值；越界夹回两端）。"""
    run = 0.0
    for i in range(len(pts)-1):
        L = ((pts[i+1][0]-pts[i][0])**2 + (pts[i+1][1]-pts[i][1])**2) ** 0.5
        if L <= 1e-9:
            continue
        if run + L >= s - 1e-9:
            t = (s - run) / L
            return (pts[i][0] + (pts[i+1][0]-pts[i][0]) * t,
                    pts[i][1] + (pts[i+1][1]-pts[i][1]) * t)
        run += L
    return pts[-1]

def _label_hits(mx, my, w, h):
    for (x0, y0, x1, y1) in _label_boxes:
        if mx + w/2 > x0 + 0.02 and mx - w/2 < x1 - 0.02 and \
           my + h/2 > y0 + 0.02 and my - h/2 < y1 - 0.02:
            return True
    for nid in place:
        pcx, pcy, pw, ph = place[nid]
        if abs(mx - pcx) < pw/2 + w/2 + 0.06 and abs(my - pcy) < ph/2 + h/2 + 0.06:
            return True
    return False

def place_edge_label(pts, label, color, anchor):
    label = str(label or '').strip()
    if not label:
        return
    w, h = text_inch(label, 9)
    total = _poly_len(pts)
    if anchor is None:
        anchor = _poly_at(pts, total / 2.0)
    # 候选=锚点+路径弧长采样点（避开两端各 12%，步进 0.12in），按离锚点距离
    # 排序（距离-坐标双重 tiebreaker=确定）。采样数封顶 400：路径总长异常时
    # （此前荒谬车道把 total 撑到 5e8）保证循环终止，不让渲染器挂死吃内存。
    cands = [anchor]
    s = total * 0.12
    while s <= total * 0.88 and len(cands) < 400:
        cands.append(_poly_at(pts, s))
        s += 0.12
    scored = []
    for c in cands:
        d = ((c[0]-anchor[0])**2 + (c[1]-anchor[1])**2) ** 0.5
        scored.append((d, round(c[0], 4), round(c[1], 4), c))
    scored.sort(key=lambda t: (t[0], t[1], t[2]))
    chosen = None
    for _, _, _, c in scored:
        if not _label_hits(c[0], c[1], w, h):
            chosen = c
            break
    if chosen is None:
        # 路径全线被占：锚点处段向量的法向双侧偏移兜底（白底标签压线侧也读得清）
        seg = pts[1] if len(pts) > 1 else (anchor[0] + 1.0, anchor[1])
        dx, dy = seg[0] - anchor[0], seg[1] - anchor[1]
        L = ((dx*dx + dy*dy) ** 0.5) or 1.0
        nx, ny = dy / L, -dx / L
        for k in (1, -1, 2, -2, 3, -3):
            c = (anchor[0] + nx * 0.16 * k, anchor[1] + ny * 0.16 * k)
            if not _label_hits(c[0], c[1], w, h):
                chosen = c
                break
    if chosen is None:
        chosen = anchor   # 实在放不下按锚点落（排版体检会报 text_overlap）
    _label_boxes.append((chosen[0] - w/2, chosen[1] - h/2,
                         chosen[0] + w/2, chosen[1] + h/2))
    ax.text(chosen[0], chosen[1], label, fontsize=9, ha="center", va="center",
            color=color, zorder=4,
            bbox=dict(facecolor=BACKGROUND, edgecolor="none", pad=0.8))

def flush_edge_labels():
    for item in _pending_labels:
        place_edge_label(item['pts'], item['label'], item['color'], item['anchor'])
    _pending_labels.clear()

# ── Sugiyama 阶段三/四（drawio 蒸馏移植，2026-11-29）──────────────────
def _median(vals):
    s = sorted(vals)
    n = len(s)
    if n == 0:
        return None
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2.0

def crossing_reduce(levels_ids, preds, succs, sweeps=4):
    """阶段三：上下交替扫，每节点目标位=相邻层邻居位序的加权中位数，层内
    稳定重排（并列保持原序=确定性）。返回重排后的 levels_ids。"""
    pos = {}
    for lv, ids in enumerate(levels_ids):
        for i, nid in enumerate(ids):
            pos[nid] = (lv, i)
    for sweep in range(sweeps):
        down = (sweep % 2 == 0)
        rng = range(len(levels_ids)) if down else range(len(levels_ids) - 1, -1, -1)
        for lv in rng:
            if down:
                nbrs_map, nlv = (succs, 1) if lv == 0 else (preds, lv - 1)
            else:
                nbrs_map, nlv = (preds, lv - 1) if lv == len(levels_ids) - 1 else (succs, lv + 1)
            keyed = []
            for i, nid in enumerate(levels_ids[lv]):
                nb = [pos[p][1] for p in nbrs_map.get(nid, []) if p in pos and pos[p][0] == nlv]
                m = _median(nb) if nb else float(i)
                keyed.append((m, i, nid))
            keyed.sort(key=lambda t: (t[0], t[1]))
            levels_ids[lv] = [nid for _, _, nid in keyed]
            for i, nid in enumerate(levels_ids[lv]):
                pos[nid] = (lv, i)
    return levels_ids

def coord_pass(rows, nbr_map, nlv_of, gap, lo, hi, get_desired, place):
    """阶段四单轮：desired=邻居位置中位数；行内左→右压下界、右→左压上界，
    拉向中位而不重叠。rows=[[box,...],...]；get_desired(box)→x 或 None。
    直接更新 place（(cx,cy,w,h)）。"""
    for row in rows:
        if not row:
            continue
        desired = {}
        for b in row:
            d = get_desired(b)
            desired[b['id']] = place[b['id']][0] if d is None else d
        run = lo
        for b in row:
            x = max(min(desired[b['id']], hi - b['w']), run)
            run = x + b['w'] + gap
            cx, cy, w, h = place[b['id']]
            place[b['id']] = (x + b['w'] / 2.0, cy, w, h)
        # 右→左压界同样保 gap（2026-11-30 根修：run=x 丢 gap 把框压成零间距
        # 紧贴，图面难看且吃光避障布线的膨胀走廊）
        run = hi + gap
        for b in reversed(row):
            cx, cy, w, h = place[b['id']]
            x = min(cx - w / 2.0, run - b['w'] - gap)
            run = x
            place[b['id']] = (x + b['w'] / 2.0, cy, w, h)

layout_boxes = []
place = {}
node_row = {}   # 横向 S 形模式下 id → 行号（跨行连线判定用）；纵向恒空
node_color = {} # id → 主题色（.drawio 导出用）
node_lv = {}    # id → 层号（flow=拓扑层；framework=level）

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
    back_pad_v = (BACK_DIP + 1.1) if (has_back and not horiz) else 0.0
    back_pad_h = (BACK_DIP + 0.6) if (has_back and horiz) else 0.0
    cap = FIG_W_MAX - 2 * MARGIN - back_pad_v

    # 邻接表（回边不参与交叉消减与坐标精排）
    preds, succs = {}, {}
    for e in edges:
        if e.get('back'):
            continue
        succs.setdefault(str(e.get('from')), []).append(str(e.get('to')))
        preds.setdefault(str(e.get('to')), []).append(str(e.get('from')))

    # 阶段三：交叉消减（层内重排）
    layer_boxes = []
    for lv in order:
        layer_boxes.append((lv, shrink_budgets(by_level[lv], cap, NODE_FS)))
    levels_ids = [[b['id'] for b in bs] for _, bs in layer_boxes]
    levels_ids = crossing_reduce(levels_ids, preds, succs)
    reordered = []
    for (lv, bs), ids in zip(layer_boxes, levels_ids):
        bmap = {b['id']: b for b in bs}
        reordered.append((lv, [bmap[nid] for nid in ids if nid in bmap]))
    layer_boxes = reordered

    if not horiz:
        # 纵向：每层一条带（必要时带内分排）。A4 版式约束（2026-11-29 用户令）：
        # 高/宽超 A4_RATIO 时自动列分（竖向蛇形）——层序列贪心装列，每列高度
        # ≤ COL_H，列并排左→右；跨列连线走列间空隙的肘形连接。
        rows_per_layer = [band_rows(bs, cap) for _, bs in layer_boxes]
        band_heights = [sum(max(b['h'] for b in row) for row in rows) + ROW_GAP * (len(rows) - 1)
                        for rows in rows_per_layer]
        band_extents = [max(row_extent(row) for row in rows) for rows in rows_per_layer]
        fig_w_est = max(7.0, min(FIG_W_MAX, max(band_extents)) + 2 * MARGIN + back_pad_v)
        total_h = sum(band_heights) + DEPTH_GAP * (len(band_heights) - 1)
        col_groups = [[lv for lv, _ in layer_boxes]]   # 缺省单列=全部层
        if total_h / fig_w_est > A4_RATIO:
            for _try in range(4):
                col_groups = []
                cur, cur_h = [], 0.0
                for li in range(len(band_heights)):
                    bh = band_heights[li]
                    step = bh if not cur else bh + DEPTH_GAP
                    if cur and cur_h + step > col_h_target:
                        col_groups.append(cur)
                        cur, cur_h = [li], bh
                    else:
                        cur.append(li)
                        cur_h += step
                if cur:
                    col_groups.append(cur)
                col_ws = [max(band_extents[i] for i in g) for g in col_groups]
                w_sum = sum(col_ws) + COL_GAP * (len(col_groups) - 1)
                if w_sum <= cap or col_h_target <= 5.0:
                    break
                col_h_target *= 0.8   # 列并排放不下 → 降列高再试（更多列更矮）
        n_cols = len(col_groups)
        col_ws = [max(band_extents[i] for i in g) for g in col_groups]
        col_chan = 0.6 if n_cols > 1 else 0.0   # 每列底部连接通道（跨列肘形用）
        fig_w = max(7.0, min(FIG_W_MAX, sum(col_ws) + COL_GAP * (n_cols - 1)) + 2 * MARGIN + back_pad_v)
        content_h = max(sum(band_heights[i] for i in g) + DEPTH_GAP * (len(g) - 1) for g in col_groups)
        fig_h = content_h + 1.5 + (col_chan if n_cols > 1 else 0.0)
        fig, ax = plt.subplots(figsize=(fig_w, fig_h))
        ax.set_xlim(0, fig_w)
        ax.set_ylim(0, fig_h)
        ax.axis('off')
        avail = fig_w - back_pad_v
        col_x0 = []
        x_run = (avail - (sum(col_ws) + COL_GAP * (n_cols - 1))) / 2.0
        for w in col_ws:
            col_x0.append(x_run)
            x_run += w + COL_GAP
        level_col = {}
        band_y = []       # 每层 (y_hi, y_lo)：通道布线用（全局 y）
        band_nodes = []   # 每层全部节点 id
        band_xr = []      # 每层所属列的 (x_lo, x_hi)：坐标精排链界
        for ci, group in enumerate(col_groups):
            band_top = fig_h - 0.75
            for li in group:
                rows = rows_per_layer[li]
                color = theme(li)
                band_h = band_heights[li]
                band_y.append((band_top, band_top - band_h))
                band_nodes.append([b['id'] for row in rows for b in row])
                band_xr.append((col_x0[ci], col_x0[ci] + col_ws[ci]))
                level_col[li] = ci
                ry = band_top
                for row in rows:
                    row_h = max(b['h'] for b in row)
                    x = col_x0[ci] + (col_ws[ci] - row_extent(row)) / 2.0
                    for b in row:
                        cx, cy = x + b['w']/2, ry - row_h/2
                        box, text = draw_node(ax, cx - b['w']/2, cy - b['h']/2, b['w'], b['h'], b['label'], color)
                        layout_boxes.append({"name": b['id'], "text": text, "box": box})
                        node_artists[b['id']] = (box, text)
                        place[b['id']] = (cx, cy, b['w'], b['h'])
                        node_color[b['id']] = color
                        node_lv[b['id']] = li
                        x += b['w'] + CROSS_GAP
                    ry -= row_h + ROW_GAP
                band_top -= band_h + DEPTH_GAP
        # 阶段四：坐标精排（下/上交替，desired=相邻层邻居 x 中位数；链界=所属列宽）
        for sweep in range(3):
            down = (sweep % 2 == 0)
            rng = range(len(rows_per_layer)) if down else range(len(rows_per_layer) - 1, -1, -1)
            for lv in rng:
                if down:
                    nbr_map, nlv = (succs, 1) if lv == 0 else (preds, lv - 1)
                else:
                    nbr_map, nlv = (preds, lv - 1) if lv == len(rows_per_layer) - 1 else (succs, lv + 1)
                def get_desired(b, nbr_map=nbr_map, nlv=nlv):
                    nb = [place[p][0] for p in nbr_map.get(b['id'], []) if p in place and node_lv.get(p) == nlv]
                    return _median(nb) if nb else None
                x_lo, x_hi = band_xr[lv]
                coord_pass(rows_per_layer[lv], nbr_map, nlv, CROSS_GAP,
                           x_lo + 0.05, x_hi - 0.05, get_desired, place)
        sync_artists()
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
        row_top = fig_h - 0.7
        col_bounds = {}   # ci → (y_lo, y_hi)：坐标精排的链界
        for r, row in enumerate(grid_rows):
            y_center = row_top - row_heights[r] / 2.0
            ext = row_extents[r]
            fwd = (r % 2 == 0)
            x = (fig_w - ext) / 2.0 if fwd else (fig_w + ext) / 2.0
            step = 1.0 if fwd else -1.0
            for c in row:
                yy = y_center + c['h'] / 2.0
                col_color = theme(c['ci'])
                col_bounds[c['ci']] = (row_top - row_heights[r], row_top)
                for b in c['boxes']:
                    cx, cy = x + step * c['w'] / 2.0, yy - b['h'] / 2.0
                    box, text = draw_node(ax, cx - b['w']/2, cy - b['h']/2, b['w'], b['h'], b['label'], col_color)
                    layout_boxes.append({"name": b['id'], "text": text, "box": box})
                    node_artists[b['id']] = (box, text)
                    place[b['id']] = (cx, cy, b['w'], b['h'])
                    node_color[b['id']] = col_color
                    node_lv[b['id']] = c['ci']
                    node_row[b['id']] = r
                    yy -= b['h'] + 0.22
                x += step * (c['w'] + COL_GAP)
            row_top -= row_heights[r] + 0.55
        # 阶段四（横排）：列内 y 精排，desired=相邻层邻居 y 中位数
        for sweep in range(3):
            down = (sweep % 2 == 0)
            cis = sorted(col_bounds) if down else sorted(col_bounds, reverse=True)
            for ci in cis:
                c = cols[ci]
                if down:
                    nbr_map, nlv = (succs, 1) if ci == 0 else (preds, ci - 1)
                else:
                    nbr_map, nlv = (preds, ci - 1) if ci == len(cols) - 1 else (succs, ci + 1)
                y_lo, y_hi = col_bounds[ci]
                for b in c['boxes']:
                    nb = [place[p][1] for p in nbr_map.get(b['id'], []) if p in place and node_lv.get(p) == nlv]
                    d = _median(nb) if nb else place[b['id']][1]
                    cy = min(max(d, y_lo + b['h'] / 2.0), y_hi - b['h'] / 2.0)
                    cx = place[b['id']][0]
                    place[b['id']] = (cx, cy, b['w'], b['h'])
                # 列内防重叠（自上而下压界）
                run_hi = y_hi
                for b in reversed(c['boxes']):
                    cx, cy, w, h = place[b['id']]
                    cy = min(cy, run_hi - h / 2.0)
                    run_hi = cy - h / 2.0 - 0.22
                    place[b['id']] = (cx, cy, w, h)
                run_lo = y_lo
                for b in c['boxes']:
                    cx, cy, w, h = place[b['id']]
                    cy = max(cy, run_lo + h / 2.0)
                    run_lo = cy + h / 2.0 + 0.22
                    place[b['id']] = (cx, cy, w, h)
        sync_artists()
        orient = 'h'

    # 平行边分组偏移（同 from→to 的第 k 条边通道整体侧移）
    para_idx = {}
    para_total = {}
    for e in edges:
        key = (str(e.get('from')), str(e.get('to')))
        para_total[key] = para_total.get(key, 0) + 1
    para_seen = {}
    for e in edges:
        key = (str(e.get('from')), str(e.get('to')))
        k = para_seen.get(key, 0)
        para_seen[key] = k + 1
        e['_off'] = (k - (para_total[key] - 1) / 2.0) * PARA_OFF

    for e in edges:
        a = place.get(str(e.get('from')))
        b = place.get(str(e.get('to')))
        if not a or not b or a is b:
            continue
        if bool(e.get('back')):
            draw_edge(ax, a, b, e.get('label', ''), back=True, orient=orient)
            continue
        off = e.get('_off', 0.0)
        # 纵向 flow：层间通道布线（横移只在带间空隙，竖穿选带内空隙 x）；
        # A4 列分后跨列的前向边走「源列底部通道→列间空隙→目标顶」肘形连接
        # （列间空隙天然无障碍，mxColumn/serpentine 连接思路）。
        if orient == 'v' and node_lv.get(str(e.get('from')), 0) < node_lv.get(str(e.get('to')), 0):
            ia, ib = node_lv[str(e.get('from'))], node_lv[str(e.get('to'))]
            if n_cols > 1 and level_col.get(ia) != level_col.get(ib):
                sc, tc = level_col[ia], level_col[ib]
                sx = min(max(a[0] + off, MARGIN), fig_w - back_pad_v - MARGIN)
                tx = min(max(b[0] + off, MARGIN), fig_w - back_pad_v - MARGIN)
                sy = a[1] - a[3]/2 - 0.05
                ty = b[1] + b[3]/2 + 0.05
                chan_y = band_y[col_groups[sc][-1]][1] - 0.3
                gap_x = (col_x0[tc] - COL_GAP / 2.0) if tc > sc else (col_x0[tc] + col_ws[tc] + COL_GAP / 2.0)
                pts = [(sx, sy), (sx, chan_y), (gap_x, chan_y), (gap_x, ty), (tx, ty)]
                draw_polyline(ax, pts, e.get('label', ''))
                continue
            ia, ib = node_lv[str(e.get('from'))], node_lv[str(e.get('to'))]
            sx = min(max(a[0] + off, MARGIN), fig_w - back_pad_v - MARGIN)
            tx = min(max(b[0] + off, MARGIN), fig_w - back_pad_v - MARGIN)
            sy = a[1] - a[3]/2 - 0.05
            ty = b[1] + b[3]/2 + 0.05
            pts = [(sx, sy)]
            x_cur = sx
            for k in range(ia + 1, ib + 1):
                gap_y = (band_y[k-1][1] + band_y[k][0]) / 2.0
                pts.append((x_cur, gap_y))
                if k < ib:
                    # 中间带：竖穿 band k 的 x 若撞带内框，先在空隙轨上横移到带内
                    # 空隙（这一步的横移是为下一竖降服务的，不是绕远）。
                    blocked = any(abs(x_cur - place[n][0]) <= place[n][2]/2 + NODE_BUF for n in band_nodes[k])
                    if blocked:
                        rects = sorted((place[n][0] - place[n][2]/2 - NODE_BUF,
                                        place[n][0] + place[n][2]/2 + NODE_BUF) for n in band_nodes[k])
                        gaps = []
                        prev = MARGIN
                        for (l, r) in rects:
                            if l > prev:
                                gaps.append((prev + l) / 2.0)
                            prev = max(prev, r)
                        if fig_w - back_pad_v - MARGIN > prev:
                            gaps.append((prev + fig_w - back_pad_v - MARGIN) / 2.0)
                        if gaps:
                            fx = min(gaps, key=lambda g: abs(g - x_cur))
                            pts.append((fx, gap_y))
                            x_cur = fx
                    nxt = (band_y[k][1] + band_y[k+1][0]) / 2.0
                    pts.append((x_cur, nxt))
                else:
                    # 最后一跳（fbmyb24dza-0）：不再绕行走廊空隙——绕行后仍在同一
                    # 条空隙轨上折回目标 x，轨上留下「甩出去再折回」的悬空残段
                    # （libavoid 最短正交路径不含往复死段）。直接横移到目标 x；
                    # 顶入短降被同带内层叠框挡住时（带内分排），从目标侧缘进入。
                    if abs(x_cur - tx) > 0.01:
                        pts.append((tx, gap_y))
                    if not _path_blocked([(tx, gap_y), (tx, ty)]):
                        pts.append((tx, ty))
                    else:
                        tw2, tcy = b[2] / 2.0, b[1]
                        entered = False
                        for s in (+1, -1):
                            lane = tx + s * (tw2 + NODE_BUF + 0.12)
                            cand = [(tx, gap_y), (lane, gap_y), (lane, tcy), (tx + s * (tw2 + 0.05), tcy)]
                            if not _path_blocked(cand) and _route_in_canvas(cand):
                                pts.extend(cand[1:])
                                entered = True
                                break
                        if not entered:
                            pts.append((tx, ty))
            draw_polyline(ax, pts, e.get('label', ''))
            continue
        force = None
        if orient == 'h' and node_row.get(str(e.get('from'))) != node_row.get(str(e.get('to'))):
            force = 'v'   # S 形跨行连线走上下缘，不出长斜线
        draw_edge(ax, a, b, e.get('label', ''), orient=orient, force_axis=force)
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

    preds, succs = {}, {}
    for e in edges:
        succs.setdefault(str(e.get('from')), []).append(str(e.get('to')))
        preds.setdefault(str(e.get('to')), []).append(str(e.get('from')))

    bands = []
    levels_ids = []
    for lv in order:
        boxes = shrink_budgets(groups[lv], cap, NODE_FS)
        levels_ids.append([b['id'] for b in boxes])
        bands.append({'boxes': boxes})
    levels_ids = crossing_reduce(levels_ids, preds, succs)
    for band, ids in zip(bands, levels_ids):
        bmap = {b['id']: b for b in band['boxes']}
        band['boxes'] = [bmap[nid] for nid in ids if nid in bmap]
    for band, lv in zip(bands, order):
        band['group'] = groups[lv][0].get('group', '')
        band['rows'] = band_rows(band['boxes'], cap)
        band['height'] = sum(max(b['h'] for b in row) for row in band['rows']) + ROW_GAP * (len(band['rows']) - 1)
        band['extent'] = max(row_extent(row) for row in band['rows'])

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
        ax.add_patch(FancyBboxPatch((0.3, band_top - lane_h - 0.1), fig_w - 0.6, lane_h + 0.2,
                                    boxstyle="round,pad=0.02", linewidth=1,
                                    edgecolor=color, facecolor=mix_background(color, 0.08)))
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
                node_artists[b['id']] = (box, text)
                place[b['id']] = (cx, cy, b['w'], b['h'])
                node_color[b['id']] = color
                node_lv[b['id']] = idx
                x += b['w'] + CROSS_GAP
            ry -= row_h + ROW_GAP
        band_mids.append((band_top - lane_h / 2.0, band_top, band_top - lane_h))
        band_top -= lane_h + 0.8

    # 阶段四：x 精排（下/上交替，desired=相邻层邻居 x 中位数；链界=泳道内区）
    for sweep in range(3):
        down = (sweep % 2 == 0)
        rng = range(nlevel) if down else range(nlevel - 1, -1, -1)
        for idx in rng:
            if down:
                nbr_map, nlv = (succs, 1) if idx == 0 else (preds, idx - 1)
            else:
                nbr_map, nlv = (preds, idx - 1) if idx == nlevel - 1 else (succs, idx + 1)
            def get_desired(b, nbr_map=nbr_map, nlv=nlv):
                nb = [place[p][0] for p in nbr_map.get(b['id'], []) if p in place and node_lv.get(p) == nlv]
                return _median(nb) if nb else None
            coord_pass(bands[idx]['rows'], nbr_map, nlv, CROSS_GAP,
                       0.6, fig_w - 0.3, get_desired, place)
    sync_artists()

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

# 全部边画完：边标签统一量位定标落图（防重叠），再进标题与排版体检
flush_edge_labels()

# 2026-12-24 太化南厂基坑支护实测反馈：title 一传就画进图内，与正文题注形成
# 双标题——图题只由正文题注承担，图内标题仅在 show_title=true 时画；title 本身
# 仍作元数据（.drawio 页名、回执标识）全部保留。不画标题也不留标题位空白：
# 下方紧致裁剪按非零 bbox 并集取界，空标题的 window extent 是 0×0 会被滤掉。
if title and show_title:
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

# ── 回执增强（2026-12-24 太化南厂基坑支护实测反馈批）────────────────────
# 图中文本清单（与 chart_gen 的 texts 同口径，口径审计用）；图内最小字号；
# 落纸字号估算 print_scale——图按 7~10in 画布出、插进 A4 版心后图内字缩到
# ~5pt，用户两轮反馈「图字太小」才被发现，把缩水比提前算给调用方。画布宽取
# 成图宽（bbox_inches 裁剪后的实际出图宽）：插版心按整图宽等比缩放，量
# figsize 会低估缩水；_bbox_arg 兜底 "tight" 时回退 figsize。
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
if hasattr(_bbox_arg, 'width'):
    saved_w_in = float(_bbox_arg.width)
else:
    saved_w_in = fig_w
print_scale = print_scale_report(saved_w_in, _min_font_pt or 0.0)
wrapped_nodes = []
for lb in layout_boxes:
    try:
        _txt = lb['text'].get_text()
    except Exception:
        continue
    if '\n' in _txt:
        wrapped_nodes.append({'node': lb['name'], 'lines': _txt.split('\n')})
plt.close()

# ── .drawio 导出（mxGraphModel XML，drawio 桌面版可人工精修）────────────
drawio_path = None
if want_drawio:
    if not drawio_output:
        _base = os.path.splitext(output)[0]
        drawio_output = (_base if _base else 'diagram') + '.drawio'
    # 坐标换算：画布坐标 y 向上、单位英寸 → drawio y 向下、单位 px（DIO_SCALE）
    dio_nodes, dio_edges = [], []
    for nid, (cx, cy, w, h) in place.items():
        fill = mix_background(node_color.get(nid, PALETTE[0]), 0.15)
        stroke = node_color.get(nid, PALETTE[0])
        label = ''
        for lb in layout_boxes:
            if lb['name'] == nid:
                label = lb['text'].get_text() if hasattr(lb['text'], 'get_text') else ''
                break
        dio_nodes.append({
            'id': nid,
            'label': label,
            'x': (cx - w / 2.0) * DIO_SCALE,
            'y': (fig_h - cy - h / 2.0) * DIO_SCALE,
            'w': w * DIO_SCALE, 'h': h * DIO_SCALE,
            'fill': fill, 'stroke': stroke,
        })
    dio_nodes.sort(key=lambda n: (n['id'],))
    seen_pairs = set()
    for e in edges:
        f, t = str(e.get('from')), str(e.get('to'))
        if f not in place or t not in place or (f, t) in seen_pairs:
            continue
        seen_pairs.add((f, t))
        dio_edges.append({'id': 'e_%s_%s' % (f, t), 'from': f, 'to': t,
                          'label': str(e.get('label', ''))})
    L = []
    L.append('<mxfile host="gaea" agent="gaea-diagram_gen" version="26.0.3">')
    L.append('  <diagram id="gaea-1" name="%s">' % _xesc(title or 'Page-1'))
    L.append('    <mxGraphModel dx="1000" dy="700" grid="1" gridSize="10" guides="1" '
             'tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" '
             'pageWidth="850" pageHeight="1100" math="0" shadow="0">')
    L.append('      <root>')
    L.append('        <mxCell id="0"/>')
    L.append('        <mxCell id="1" parent="0"/>')
    for n in dio_nodes:
        L.append('        <mxCell id="%s" value="%s" style="rounded=1;whiteSpace=wrap;html=1;'
                 'fillColor=%s;strokeColor=%s;fontColor=%s;fontSize=12;" vertex="1" parent="1">'
                 % (_xesc(n['id']), _xesc(n['label'], {'"': '&quot;', "'": '&apos;'}),
                    n['fill'], n['stroke'], TEXT))
        L.append('          <mxGeometry x="%.0f" y="%.0f" width="%.0f" height="%.0f" as="geometry"/>'
                 % (n['x'], n['y'], n['w'], n['h']))
        L.append('        </mxCell>')
    for e in dio_edges:
        L.append('        <mxCell id="%s" value="%s" style="edgeStyle=orthogonalEdgeStyle;'
                 'rounded=0;html=1;strokeColor=%s;fontSize=9;" edge="1" parent="1" '
                 'source="%s" target="%s">'
                 % (_xesc(e['id']), _xesc(e['label'], {'"': '&quot;', "'": '&apos;'}),
                    TEXT, _xesc(e['from']), _xesc(e['to'])))
        L.append('          <mxGeometry relative="1" as="geometry"/>')
        L.append('        </mxCell>')
    L.append('      </root>')
    L.append('    </mxGraphModel>')
    L.append('  </diagram>')
    L.append('</mxfile>')
    with open(drawio_output, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L))
    drawio_path = drawio_output

size_bytes = os.path.getsize(output)
result = {"ok": True, "output": output, "size_bytes": size_bytes,
          "nodes": len(nodes), "font_note": _font_note,
          "layout": layout_report,
          "avoid_routes": _avoid_count,
          "fallback_straight": _fallback_count,
          "aspect": round(fig_h / fig_w, 2),
          "wrapped": wrapped_nodes,
          "texts": texts_seen[:80],
          "print_scale": print_scale}
if fig_h / fig_w > A4_RATIO:
    result["a4_note"] = ("画布高/宽=%.2f 超 A4 纵排可用比例（~%.2f）：插入 140mm 版心会按高度二次缩放、"
                         "有效字号跌破 6pt——请改 layout=horizontal、拆分多图，或接受按高缩放"
                         % (fig_h / fig_w, A4_RATIO))
if drawio_path:
    result["drawio"] = drawio_path
    result["drawio_bytes"] = os.path.getsize(drawio_path)
print(json.dumps(result, ensure_ascii=False))
`

func (d diagramGen) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Title     string `json:"title,omitempty"`
		ShowTitle bool   `json:"show_title,omitempty"` // true 才把 title 画进图内（缺省只作元数据）
		Kind      string `json:"kind,omitempty"`
		Layout    string `json:"layout,omitempty"`
		Nodes     []struct {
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
		Levels       map[string]int `json:"levels,omitempty"`
		Drawio       bool           `json:"drawio,omitempty"`
		DrawioOutput string         `json:"drawio_output,omitempty"`
		Output       string         `json:"output,omitempty"`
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
	// 落点与 WritePaths 同一解析（2026-12-26 审计 B5）：相对 output 推不出会话
	// 工作区即拒——不再静默落启动根。
	outAbs, rerr := wspath.ResolveNewFile(d.workDir, args, p.Output, "output")
	if rerr != nil {
		return "", rerr
	}
	p.Output = outAbs
	if p.Drawio {
		// .drawio 落点同一口径（2026-11-29 工具级故障根修：相对路径原样进
		// payload，python 按壳进程 cwd 解析 → FileNotFoundError；B5 起相对路径
		// 还须能推出会话工作区）。
		drawio := p.DrawioOutput
		if strings.TrimSpace(drawio) != "" {
			drawio, rerr = wspath.ResolveNewFile(d.workDir, args, drawio, "drawio_output")
			if rerr != nil {
				return "", rerr
			}
		} else {
			drawio = d.drawioPathOf(p.Output, "")
		}
		p.DrawioOutput = drawio
		if dir := filepath.Dir(p.DrawioOutput); dir != "." {
			_ = os.MkdirAll(dir, 0755)
		}
	}
	if dir := filepath.Dir(p.Output); dir != "." {
		_ = os.MkdirAll(dir, 0755)
	}

	// 解释器解析（2026-11-29 工具级故障修）：逐候选探测 matplotlib，选可用者；
	// 全挂时错误带回 python 路径/退出码/输出头，不再出「exit 1 无诊断」。
	py, pyErr := resolvePythonWithMatplotlib()
	if pyErr != nil {
		return "", fmt.Errorf("diagram_gen 找不到可用解释器: %w", pyErr)
	}

	payload, _ := json.Marshal(p)
	// 脚本随量字定框+交叉消减+drawio 导出膨胀，超过 Windows ~32K 命令行上限，
	// python -c 放不下（实测 fork/exec "filename or extension is too long"）：
	// 落临时文件执行，用完即删。
	tmp, err := os.CreateTemp("", "gaea_diagram_*.py")
	if err != nil {
		return "", fmt.Errorf("创建脚本临时文件失败: %w", err)
	}
	scriptPath := tmp.Name()
	defer func() { _ = os.Remove(scriptPath) }()
	if _, err := tmp.WriteString(diagramScript); err != nil {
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
		return "", fmt.Errorf("diagram_gen 执行失败: %w (python=%s)\n输出: %s",
			err, py, truncateRunes(string(out), 800))
	}
	var res map[string]interface{}
	if err := json.Unmarshal(out, &res); err != nil {
		return "", fmt.Errorf("diagram_gen 输出解析失败: %s", strings.TrimSpace(string(out)))
	}
	if ok, _ := res["ok"].(bool); !ok {
		return "", fmt.Errorf("diagram_gen: %v", res["error"])
	}
	var checked struct {
		FontNote   string             `json:"font_note"`
		Layout     figureLayoutReport `json:"layout"`
		PrintScale figurePrintScale   `json:"print_scale"`
	}
	if err := json.Unmarshal(out, &checked); err == nil {
		warn := formatFigureLayout(checked.Layout, checked.FontNote)
		// 落纸字号警告（2026-12-24 太化南厂基坑支护实测反馈）：按 16.6cm 版心
		// 插入后图内最小字号跌破 6.5pt 时并入 layout_warning 汇总，别再等用户
		// 两轮反馈「图字太小」。
		if w := figurePrintWarn(checked.PrintScale, "建议减少节点/加大画布字号或拆图"); w != "" {
			warn += "\n⚠ " + w
		}
		res["layout_warning"] = warn
	}
	outJSON, _ := json.Marshal(res)
	return string(outJSON), nil
}

// NewDiagramGenForProbeWithWorkDir 诊断探针用：绑定指定工作区（复刻 agent
// 实例形态，含相对路径 resolveIn/MkdirAll 链）。
