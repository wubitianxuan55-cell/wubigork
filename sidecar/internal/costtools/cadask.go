// cadask.go — cad_ask 读图（轻形态）的旁车工具。
//
// 用户拍板（2026-12-12）：轻形态——旁车解析 DWG/DXF：实体清单（块计数=通用符号
// 算量原语、文字清单、图层线长）+ 图框高清渲染落 PNG（供用户查看）；**视觉问答
// 不启用**（V4 走本地视觉模型 vision.RecognizeImage，轻形态不迁 onnxruntime/vision
// 栈——读图结论以确定性清单为准，视觉问答留 M5 本地引擎或多模态模型）。数量一律
// 来自确定性解析（count.go 通用符号统计），不受形态影响。
//
// V4 源：internal/gaea/tool/builtin/cad_ask.go（编排）+ internal/gaea/cad（引擎，
// vendored 于 internal/cad）。PDF 渲染挂 docmd（文档引擎），轻形态不迁——PDF 暂不支持。
package costtools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"gaea-sidecar/internal/cad"
	"gaea-sidecar/internal/vision"
	"gaea-sidecar/internal/workcost"
)

// CadAskTool cad_ask 轻形态。
type CadAskTool struct {
	workRoot string
}

// NewCadAskTool 构造（workRoot=文件参数解析根）。
func NewCadAskTool(workRoot string) *CadAskTool {
	return &CadAskTool{workRoot: workRoot}
}

// Name 工具名（MCP 全名 mcp__gaea-cost__cad_ask）。
func (t *CadAskTool) Name() string { return "cad_ask" }

// Description 轻形态口径。
func (t *CadAskTool) Description() string {
	return "读 CAD 图纸（DWG/DXF，只读不改图）：解析出图框清单、文字清单、通用符号统计（块引用按块名聚合计数，命名取邻近标注文字众数投票）、图层线长——算量数量一律来自这些确定性解析，不是视觉估计；每张图框渲染高清 PNG 落到工作区（回执给路径，可用看图工具打开核对）。question 会拿去过滤文字与块名给出定向清单。ask=true 追加视觉问答：渲出的图框 PNG 交给模型中心「识图」绑定的本地视觉模型回答 question/prompt（没绑识图引擎时如实报错；答案只作交叉核对，数量口径恒以确定性解析为准）。PDF 暂不支持。"
}

// Schema 入参 JSON Schema（V4 cad_ask 同形，sheet/width 保留）。
func (t *CadAskTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"required":["path"],
"properties":{
  "path":{"type":"string","description":"图纸文件路径（DWG/DXF；工作区相对或绝对路径）。PDF 暂不支持"},
  "question":{"type":"string","description":"可选：关注的对象或问题关键词（如「门」「井」「标高」）——按它过滤文字与块名给定向清单，不改变统计口径；ask=true 时它（或 prompt）也是视觉问答的问题"},
  "ask":{"type":"boolean","description":"true=对本工具渲出的图框跑视觉问答（用模型中心「识图」绑定的本地视觉模型读 PNG 回答 question/prompt；本机没绑识图引擎时如实报错）。统计口径仍以确定性解析为准——视觉答案只作交叉核对，不改变数量"},
  "sheet":{"type":"integer","description":"可选：图框序号（1 基）——只看该图框的统计与渲染；缺省全部图框"},
  "width":{"type":"integer","description":"可选：渲染像素宽（默认 3000，上限 6000）"}
}
}`)
}

// Execute 轻形态读图：解析 → 清单 → 渲染 → 回执。
func (t *CadAskTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	// Confirm 入参字段已删（2026-12-19 审计）：解析后无任何消费方，本工具只读
	// 不设写入闸——schema 里也没有这个参数，传了此前只是被静默忽略。
	var p struct {
		Path     string `json:"path"`
		Question string `json:"question"`
		Sheet    int    `json:"sheet"`
		Width    int    `json:"width"`
		Ask      bool   `json:"ask"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("cad_ask 参数解析失败: %w", err)
	}
	rel := strings.TrimSpace(p.Path)
	if rel == "" {
		return "", fmt.Errorf("需要 path（DWG/DXF）")
	}
	abs, err := cadResolveWithin(t.workRoot, rel)
	if err != nil {
		// 绝对路径越界时给明确口径（读图不改图，接受任意可读绝对路径——与
		// V4 resolvePreviewPath 的绝对路径直通同口径）。
		if !isAbsClean(rel) {
			return "", fmt.Errorf("path 必须是工作区相对路径或存在的绝对路径：%w", err)
		}
		abs = rel
	}
	// 扩展名先判：cad.ValidateInput 对不认识的扩展名说「仅支持 .dwg/.dxf/.pdf」，
	// 而本工具 PDF 暂不支持——两条报错自相矛盾，会引人去转 PDF（2026-12-27 造价场
	// 自测 fbmy5gvyim-0）。
	if cad.Sniff(abs) == "" {
		return "", fmt.Errorf("图纸校验失败: 仅支持 .dwg / .dxf 图纸文件（收到 %s）；PDF 图纸暂不支持——PDF 里的图先用 doc_render 渲染成图片再看，或转成 DWG/DXF 后读", strings.ToLower(filepath.Ext(abs)))
	}
	kind, _, err := cad.ValidateInput(abs)
	if err != nil {
		return "", fmt.Errorf("图纸校验失败: %w", err)
	}
	if kind == cad.KindPDF {
		return "", fmt.Errorf("PDF 暂不支持（轻形态只读 DWG/DXF）——PDF 里的图先用 doc_render 渲染成图片再看，或转成 DWG/DXF 后读")
	}
	d, err := cad.OpenContext(context.Background(), abs)
	if err != nil {
		return "", fmt.Errorf("图纸解析失败: %w", err)
	}

	question := strings.TrimSpace(p.Question)
	var b strings.Builder
	summary := d.Summary()
	fmt.Fprintf(&b, "图纸 %s 解析完成（实体 %d，图框 %d，警告 %d 条）\n", rel, summary.EntityCount, len(d.Sheets()), len(summary.Warnings))
	if question != "" {
		fmt.Fprintf(&b, "定向关键词「%s」的命中见下方〔定向清单〕。\n", question)
	}

	// 图框清单。
	sheets := d.Sheets()
	for i, sh := range sheets {
		fmt.Fprintf(&b, "- 图框 %d：%s（文字 %d）\n", i+1, clDim(sh.Name, "未命名"), sh.Texts)
	}

	// 通用符号统计（块计数；数量口径=确定性解析）。
	counts := d.Count()
	if counts != nil && len(counts.Items) > 0 {
		fmt.Fprintf(&b, "\n〔符号统计〕块引用 %d 种：%s\n", len(counts.Items),
			"命名=邻近标注众数投票（占比=置信度），无标注保留原名")
		for _, it := range counts.Items {
			line := fmt.Sprintf("- %s ×%d", clDim(it.Name, it.Block), it.Count)
			if it.Confidence > 0 {
				line += fmt.Sprintf("（命名置信 %.0f%%）", it.Confidence*100)
			}
			b.WriteString(line + "\n")
		}
	} else {
		b.WriteString("\n〔符号统计〕无块引用（0 种）。\n")
	}

	// 图层线长（算量的长度类工程量来源）。
	if lens := d.LayerLengths(); len(lens) > 0 {
		fmt.Fprintf(&b, "\n〔图层线长〕%d 层：\n", len(lens))
		for _, l := range lens {
			fmt.Fprintf(&b, "- %s：%.2f\n", l.Layer, l.Length)
		}
	}

	// 文字清单（cap 内）+ 定向过滤。
	texts, truncated := d.Texts(200)
	if len(texts) > 0 {
		if question != "" {
			hits := make([]string, 0, 8)
			for _, tx := range texts {
				if strings.Contains(strings.ToLower(tx.Text), strings.ToLower(question)) {
					hits = append(hits, tx.Text)
				}
			}
			if len(hits) > 0 {
				fmt.Fprintf(&b, "\n〔定向清单〕含「%s」的文字 %d 条：%s\n", question, len(hits), strings.Join(uniqStrs(hits), "、"))
			} else {
				fmt.Fprintf(&b, "\n〔定向清单〕文字中无「%s」命中。\n", question)
			}
		} else {
			fmt.Fprintf(&b, "\n〔文字清单〕前 %d 条（截断=%v）：%s\n", len(texts), truncated, strings.Join(uniqStrs(textValues(texts)), "、"))
		}
	}

	// 渲染：全部或指定图框 → .gaea/work/cad/<图名>-<时间戳>/（每次调用独立子目录，
	// 防多图/多次调用同名覆盖——复检报告 §三-2）。
	// width 越界钳制（2026-12-27 工具自测反馈）：schema 写「上限 6000」，此前
	// 实现既不拒也不钳（cad 内部另有 8000 的兜底钳制，工具层回执写的却是传入
	// 原值——回执字段不是生效值）。现在钳到上限并在回执明示 from→to；≤0 走
	// 缺省不算钳制、不提示。
	width := p.Width
	widthClampNote := ""
	if width <= 0 {
		width = 3000
	} else if width > cadAskWidthMax {
		widthClampNote = fmt.Sprintf("\n⚠ 参数已钳制：width %d→%d\n", width, cadAskWidthMax)
		width = cadAskWidthMax
	}
	outDir := filepath.Join(t.workRoot, ".gaea", "work", "cad",
		fmt.Sprintf("%s-%d", strings.TrimSuffix(filepath.Base(abs), filepath.Ext(abs)), time.Now().UnixNano()))
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return "", fmt.Errorf("创建渲染目录失败: %w", err)
	}
	var outs []cad.SheetOut
	if p.Sheet > 0 {
		if p.Sheet > len(sheets) {
			return "", fmt.Errorf("sheet=%d 超出图框数 %d", p.Sheet, len(sheets))
		}
		png, err := d.RenderSheet(p.Sheet-1, outDir, width)
		if err != nil {
			return "", fmt.Errorf("图框渲染失败: %w", err)
		}
		outs = []cad.SheetOut{{Sheet: sheets[p.Sheet-1], PNG: png}}
	} else {
		outs, err = d.RenderSheets(outDir, width)
		if err != nil {
			return "", fmt.Errorf("渲染失败: %w", err)
		}
	}
	fmt.Fprintf(&b, "\n〔渲染〕高清 PNG %d 张（%dpx 宽）：\n", len(outs), width)
	if widthClampNote != "" {
		b.WriteString(widthClampNote)
	}
	base := 1
	if p.Sheet > 0 {
		base = p.Sheet
	}
	for i, o := range outs {
		fmt.Fprintf(&b, "- 图框 %d %s：%s\n", base+i, clDim(o.Name, ""), o.PNG)
	}
	if len(summary.Warnings) > 0 {
		sort.Strings(summary.Warnings)
		fmt.Fprintf(&b, "\n〔解析警告〕%s\n", strings.Join(summary.Warnings, "；"))
	}
	// 视觉问答腿（2026-12-14 能力消费接线，V4 cad_ask 同链）：渲出的 PNG 交给
	// 模型中心识图绑定。选图=文字达标率最高的图框（V4 passRate 选优同款），
	// 问答用高清重渲（6000px，看小字）。失败如实附在回执（不吞主回执）。
	if p.Ask {
		vq := question
		if vq == "" {
			vq = "描述这张图纸的内容与组成"
		}
		sel := pickSheetByPassRate(outs)
		if sel < 0 {
			b.WriteString("\n〔视觉问答〕没有可用的渲染图框，跳过。\n")
			return b.String(), nil
		}
		hq, err := d.RenderSheet(sel, outDir, cadAskVisionWidth)
		if err != nil {
			fmt.Fprintf(&b, "\n〔视觉问答〕高清重渲失败（%v）——问答以 %dpx 渲染图进行。\n", err, width)
			hq = outs[sel].PNG
		}
		prompt := "这是 CAD 图纸的一个图框。请回答：" + vq +
			"\n要求：引用图中原文作答；图中看不到的信息明确说「图中不可见」，不要按工程常识编造。"
		answer, verr := vision.RecognizeImage(context.Background(), hq, prompt)
		if verr != nil {
			fmt.Fprintf(&b, "\n〔视觉问答〕失败：%v（如实转述；不要编造视觉答案——数量口径本就以确定性解析为准。）\n", verr)
		} else {
			fmt.Fprintf(&b, "\n〔视觉问答〕图框 %d（%s）：\n%s\n（视觉模型读图结论，仅作交叉核对；数量口径=上方确定性解析。）\n", sel+1, clDim(outs[sel].Name, ""), answer)
		}
	}
	return b.String(), nil
}

// cadAskVisionWidth 视觉问答腿的高清重渲宽度（V4 cadAskWidth 同款）。
const cadAskVisionWidth = 6000

// cadAskWidthMax 渲染像素宽上限（schema「默认 3000，上限 6000」的实现面；
// 越界钳到上限并在回执明示——2026-12-27 工具自测反馈）。
const cadAskWidthMax = 6000

// pickSheetByPassRate 选文字达标率最高的图框（V4 图框选优同款；未渲出
// passRate 时取第一张有图的）。
func pickSheetByPassRate(outs []cad.SheetOut) int {
	best := -1
	bestRate := -1.0
	for i, o := range outs {
		if o.PNG == "" {
			continue
		}
		if o.Sheet.PassRate > bestRate {
			bestRate = o.Sheet.PassRate
			best = i
		}
	}
	if best < 0 && len(outs) > 0 && outs[0].PNG != "" {
		return 0
	}
	return best
}

func isAbsClean(p string) bool {
	// Windows 盘符或 / 开头即按绝对路径处理。
	if len(p) >= 2 && p[1] == ':' {
		return true
	}
	return strings.HasPrefix(p, "/")
}

func textValues(texts []cad.Text) []string {
	out := make([]string, 0, len(texts))
	for _, tx := range texts {
		out = append(out, tx.Text)
	}
	return out
}

func uniqStrs(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, s := range in {
		s = strings.TrimSpace(s)
		if s == "" || seen[s] {
			continue
		}
		seen[s] = true
		out = append(out, s)
		if len(out) >= 60 {
			out = append(out, "…")
			break
		}
	}
	return out
}

// cadResolveWithin 路径解析（P1-① 同款口径）：绝对路径直通，相对路径锚 workRoot。
func cadResolveWithin(root, want string) (string, error) {
	if strings.TrimSpace(root) == "" {
		return "", fmt.Errorf("工作区根目录为空")
	}
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return "", fmt.Errorf("根目录解析失败 %q: %w", root, err)
	}
	slashed := filepath.FromSlash(strings.TrimSpace(want))
	if !filepath.IsAbs(slashed) {
		slashed = filepath.Join(absRoot, slashed)
	}
	return filepath.Clean(slashed), nil
}

// SummarizeProject 现算汇总的导出面（面板 HTTP 调用）。
func SummarizeProject(store *workcost.Store, projectID int64) (string, error) {
	t := &Tool{store: store, searcher: workcost.NewSearcher(store, nil, nil, nil)}
	return t.runSummary(projectID, false)
}
