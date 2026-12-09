package builtin

// echart_render — 把模型写的 ECharts option 渲染成文档用静态 PNG（方案 docx
// 图槽先行）。渲染走进程内事件桥（echartbridge）：工具 emit Wails 事件
// （genui:echart:render）→ 前端监听者用已随包的 /genui-assets/echarts-full.js
// 离屏 canvas 渲染（animation 关）→ getDataURL 经 App.GenuiEchartRenderResult
// 绑定回传 → Go 解码落盘。生产构建不开 WebView CDP 调试口（9333 只在
// dev/debug 构建存在，2026-12-03 实弹证伪），事件桥不依赖调试口。词汇与对话内
// echart 组件同源（单一 echart option 词汇拍板，2026-12-03），规划档
// C:\AI\re\dsh-genui\docs\echart-doc-render-plan.md。
// 渲染器为最终权威：Go 侧只做 JSON 合法性与尺寸/字节钳制，不逐字段校验 option。
//
// 文档契约（2026-12-03 实弹四坑之④的 echart 侧）：画布按 96dpi 一比一落纸——
// px×0.75=印刷 pt，605px≈A4 版心宽 16cm，ECharts 缺省 12px 字号落纸即 9pt。
// PNG 写入物理分辨率（96×像素比），Word/python-docx 据此按原生宽度插入。
// 旧缺省 960px 宽一倍，同样的 12px 字插到 16cm 只剩 5.7pt。
import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/echartbridge"
	"github.com/gaea/gaea/internal/gaea/tool"
)

func init() { tool.RegisterBuiltin(echartRender{}) }

type echartRender struct{ workDir string }

func (echartRender) Name() string { return "echart_render" }

func (echartRender) Description() string {
	return "把 ECharts option 渲染为静态 PNG 图片（文档/方案用图）。支持 ECharts 全部图表族（bar/line/pie/scatter/heatmap/sunburst/treemap/sankey/radar/boxplot/graph/multi-axis 等，option 即 ECharts 官方配置）。在桌面壳内离屏渲染（事件桥，无需调试口；无桌面壳会立即报错，此时回退 chart_gen），与对话面板同一渲染内核。产物 PNG 带分辨率、按原生宽度进 docx（605px 画布=16cm 版心，字号 px×0.75=印刷 pt），可直接给 office_generate 的图片引用或 insert_image 使用。"
}

func (echartRender) ReadOnly() bool { return false }

func (echartRender) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "option":{"description":"ECharts option（官方词汇：series/tooltip/legend/xAxis/yAxis/visualMap…；词汇同对话内 genui 围栏的 echart 组件，可先 run_skill 或 genui_validate 自查）。可直接传 JSON 对象，也接受序列化后的 JSON 字符串"},
  "output":{"type":"string","description":"输出 PNG 路径","default":"echart.png"},
  "width":{"type":"integer","description":"画布宽 px，按 96dpi 一比一落纸：605px≈16cm 版心宽，字号 px×0.75=印刷 pt（12px=9pt、14px≈10.5pt）；200..4096","default":605},
  "height":{"type":"integer","description":"画布高 px（200..4096）","default":340},
  "pixel_ratio":{"type":"integer","description":"像素比 1..3（3≈288dpi 印刷清晰度；PNG 写入分辨率，Word 按原生宽度插入）","default":3},
  "background":{"type":"string","description":"背景色 CSS 颜色字面量","default":"#ffffff"}
},
"required":["option"]
}`)
}

// WritePaths 只取 output 声明落点。option 等参数错误留给 Execute 以工具错误
// 报出——旧实现在这里调严格解析，参数类型错误被路径策略层包装成「blocked by
// path access policy」（2026-12-03 实弹：option 传对象连续三次被这样挡回，
// 模型看不出是参数形态问题）。宽松解析与 Execute 的落点恒一致：Execute 严格
// 解析成功时 output 要么是入参字符串、要么是同一缺省名；解析失败则不落盘。
func (c echartRender) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		Output string `json:"output"`
	}
	_ = json.Unmarshal(args, &p)
	if strings.TrimSpace(p.Output) == "" {
		p.Output = "echart.png"
	}
	return []string{resolveIn(c.workDir, p.Output)}, nil
}

func (echartRender) CompactDescription() string { return compactDesc["echart_render"] }
func (echartRender) CompactSchema() json.RawMessage {
	return compactSchema["echart_render"]
}

// echartRenderInput 渲染入参；钳制域见 parseEchartRenderInput。
type echartRenderInput struct {
	Option     string `json:"option"`
	Output     string `json:"output,omitempty"`
	Width      int    `json:"width,omitempty"`
	Height     int    `json:"height,omitempty"`
	PixelRatio int    `json:"pixel_ratio,omitempty"`
	Background string `json:"background,omitempty"`
}

const (
	echartOptionMaxBytes = 128 << 10 // option 字节上限：守卫预算外的宿主闸（上游渲染器为最终权威）
	echartMinSize        = 200
	echartMaxSize        = 4096
	echartRenderTimeout  = 120 * time.Second // 前端装载 echarts（首次 ~1MB fetch）+ 渲染的宽裕窗口；60s 曾被壳冷启动+首渲吃满四连败（2026-12-09 反馈 fb1796304263888033600-1）
	echartsAssetPath     = "/genui-assets/echarts-full.js"

	// 文档契约缺省：画布按 96dpi 一比一落纸，605px≈A4 版心宽 16cm，ECharts
	// 缺省 12px 字号落纸即 9pt。×3 像素比 ≈ 288dpi。
	echartCssDpi        = 96
	echartDocWidthPx    = 605
	echartDocHeightPx   = 340
	echartDocPixelRatio = 3
)

var echartColorRe = regexp.MustCompile(`^#[0-9a-fA-F]{3,8}$|^rgba?\([^)]*\)$|^[A-Za-z]+$`)

// parseEchartRenderInput 解析并钳制入参（纯函数，测试直打）。option 兼容两种
// 形态：JSON 对象（模型的第一直觉，schema 曾因此连续挨挡）或序列化后的字符串。
func parseEchartRenderInput(args json.RawMessage) (echartRenderInput, error) {
	var raw struct {
		Option     json.RawMessage `json:"option"`
		Output     string          `json:"output"`
		Width      int             `json:"width"`
		Height     int             `json:"height"`
		PixelRatio int             `json:"pixel_ratio"`
		Background string          `json:"background"`
	}
	if err := json.Unmarshal(args, &raw); err != nil {
		return echartRenderInput{}, fmt.Errorf("参数解析失败: %w", err)
	}
	p := echartRenderInput{
		Output:     raw.Output,
		Width:      raw.Width,
		Height:     raw.Height,
		PixelRatio: raw.PixelRatio,
		Background: raw.Background,
	}
	opt := strings.TrimSpace(string(raw.Option))
	switch {
	case opt == "" || opt == "null":
		return p, errors.New("option 不能为空：传 ECharts option（JSON 对象），词汇同对话内 echart 组件")
	case strings.HasPrefix(opt, `"`):
		if err := json.Unmarshal(raw.Option, &p.Option); err != nil {
			return p, fmt.Errorf("option 不是合法 JSON 字符串: %w", err)
		}
	default:
		p.Option = opt
	}
	p.Option = strings.TrimSpace(p.Option)
	if len(p.Option) > echartOptionMaxBytes {
		return p, fmt.Errorf("option 超过 %d 字节上限（当前 %d）：精简系列/数据点后重试", echartOptionMaxBytes, len(p.Option))
	}
	if !json.Valid([]byte(p.Option)) {
		return p, errors.New("option 不是合法 JSON：先用 genui_validate 口径自查括号配对与尾随逗号")
	}
	if !strings.HasPrefix(p.Option, "{") {
		return p, errors.New("option 必须是 JSON 对象（ECharts option），不是数组或标量")
	}
	if p.Output == "" {
		p.Output = "echart.png"
	}
	if p.Width == 0 {
		p.Width = echartDocWidthPx
	}
	if p.Height == 0 {
		p.Height = echartDocHeightPx
	}
	p.Width = clampInt(p.Width, echartMinSize, echartMaxSize)
	p.Height = clampInt(p.Height, echartMinSize, echartMaxSize)
	if p.PixelRatio == 0 {
		p.PixelRatio = echartDocPixelRatio
	}
	p.PixelRatio = clampInt(p.PixelRatio, 1, 3)
	if p.Background == "" {
		p.Background = "#ffffff"
	}
	if !echartColorRe.MatchString(p.Background) {
		return p, errors.New("background 只接受 CSS 颜色字面量（hex/rgba/颜色名）")
	}
	return p, nil
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

// echartJob 组装事件桥渲染任务（option 已钳制，原样透传给前端）。
func echartJob(p echartRenderInput) echartbridge.Job {
	return echartbridge.Job{
		Option:     p.Option,
		Width:      p.Width,
		Height:     p.Height,
		PixelRatio: p.PixelRatio,
		Background: p.Background,
		AssetPath:  echartsAssetPath,
	}
}

func (c echartRender) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	p, err := parseEchartRenderInput(args)
	if err != nil {
		return "", err
	}
	outPath := resolveIn(c.workDir, p.Output)
	if dir := filepath.Dir(outPath); dir != "." {
		_ = os.MkdirAll(dir, 0o755)
	}

	renderCtx, cancel := context.WithTimeout(ctx, echartRenderTimeout)
	defer cancel()
	dataURL, err := echartbridge.Render(renderCtx, echartJob(p))
	if err != nil {
		return "", fmt.Errorf("echart_render 渲染失败: %w（可回退 chart_gen）", err)
	}
	const pngPrefix = "data:image/png;base64,"
	if !strings.HasPrefix(dataURL, pngPrefix) {
		return "", fmt.Errorf("渲染回执不是 PNG dataURL（got %.40s）", dataURL)
	}
	pngBytes, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(dataURL, pngPrefix))
	if err != nil {
		return "", fmt.Errorf("PNG base64 解码失败: %w", err)
	}
	pngBytes, err = pngSetPhysDPI(pngBytes, echartCssDpi*p.PixelRatio)
	if err != nil {
		return "", fmt.Errorf("PNG 写入分辨率失败: %w", err)
	}
	if err := os.WriteFile(outPath, pngBytes, 0o644); err != nil {
		return "", fmt.Errorf("写 PNG 失败: %w", err)
	}
	cm := func(px int) float64 { return float64(px) / echartCssDpi * 2.54 }
	return tool.WrapText(fmt.Sprintf("✅ 图表已生成: %s（%d 字节；画布 %d×%dpx@x%d → PNG %d×%d，%ddpi，进文档原生 %.1f×%.1fcm）\n文档契约：画布按 96dpi 一比一落纸，字号 px×0.75=pt（12px=9pt、14px≈10.5pt）；PNG 已带分辨率，按原生宽度插入、超版心自动缩到版心宽。本工具暂无版式检查，出图后建议 doc_render 目检",
		outPath, len(pngBytes), p.Width, p.Height, p.PixelRatio,
		p.Width*p.PixelRatio, p.Height*p.PixelRatio, echartCssDpi*p.PixelRatio, cm(p.Width), cm(p.Height))), nil
}
