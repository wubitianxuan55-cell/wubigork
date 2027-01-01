// visiontool.go — vision（本地识图）工具的旁车移植。
//
// V4 源：internal/gaea/tool/builtin/vision.go（壳）+ internal/gaea/vision
// （识别链，已随 internal/vision 入 V5——运行时解析换模型中心「识图」绑定，
// mcconfig 共享读取器）。壳逐字移植；缝：builtin 壳 → officetools 四件套、
// resolveIn 沿用本包、ModelBacked/Compact* 是 V4 宿主面不迁。
// 挂载：方案+造价旁车（doc_render/office_render/cad_ask 的 PNG 由它「看」；
// 文学旁车暂不挂——V4 文学域没这个用例）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"gaea-sidecar/internal/vision"
)

// VisionTool vision 只读入口。
type VisionTool struct {
	workRoot string
}

// NewVisionTool 构造。
func NewVisionTool(workRoot string) *VisionTool {
	return &VisionTool{workRoot: workRoot}
}

// Name 工具名。
func (t *VisionTool) Name() string { return "vision" }

// Description 与 V4 逐字一致（追加模型中心绑定与路径口径一句）。
func (t *VisionTool) Description() string {
	return "识别图片内容（识图）：读取本地图片，用本地视觉模型做内容识别、OCR、图注语义核对与关键要素盘点。支持自定义提示词，通常几秒，冷启动约 20 秒+。边界：视觉模型不适合判定文字重叠、出界、框内溢出、对齐、字号层级、页码样式等精确几何排版——已实测的高置信误读形态：罗马页码读成阿拉伯、右对齐说成错位、字号层级说反；几何结论必须用 PDF 文字层 bbox / longdoc_verify ink/layout 门证实，不要据此直接改稿。chart_gen/diagram_gen 已自动返回确定性排版体检，自绘 matplotlib 图用 engineering-figures 技能脚本。vision 不得把自然语言猜测包装成排版合格结论。引擎=模型中心「能力包→识图」绑定；本地不可用（未绑定或引擎起不来）时自动走 xAI 云端识图兜底（订阅通道，与绘梦同源），回执标注来源——都不可用才如实报错，不编造。image_path 支持工作区相对路径或绝对路径（建议绝对路径）。"
}

// Schema 入参 JSON Schema（V4 内容一致）。
func (t *VisionTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "image_path":{"type":"string","description":"图片文件路径（相对工作区或绝对路径）"},
  "prompt":{"type":"string","description":"可选：语义/OCR 提示词，例如\"提取图中所有文字\"、\"核对图注与正文口径\"。精确排版问题请用 chart_gen/diagram_gen 的 layout 报告或 engineering-figures 脚本，不要要求 vision 给几何合格结论。"}
},
"required":["image_path"]
}`)
}

// Execute 与 V4 逐字一致。
func (t *VisionTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		ImagePath string `json:"image_path"`
		Prompt    string `json:"prompt"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("invalid args: %w", err)
	}
	if p.ImagePath == "" {
		return "", fmt.Errorf("image_path 不能为空")
	}
	base := newPathBase(t.workRoot, args, "image_path")
	imagePath := base.read(p.ImagePath)
	text, err := vision.RecognizeImage(ctx, imagePath, p.Prompt)
	if err != nil {
		return "", visionWrapErr(err)
	}
	return withVisionLayoutBoundary(text, p.Prompt), nil
}

// withVisionLayoutBoundary V4 同款排版边界后缀（fbmyb6zf9u-0 扩表：版式核对类
// 提问的对齐/字号/页码/版式等关键词此前不在表里，边界声明根本不附加，视觉模型
// 的高置信误读（罗马页码读成阿拉伯、右对齐说成错位、字号层级说反）直接进了结论）。
func withVisionLayoutBoundary(text, prompt string) string {
	lower := strings.ToLower(prompt)
	for _, term := range []string{
		"重叠", "出界", "溢出", "对齐", "错位", "居中", "边距", "缩进", "制表", "点线",
		"字号", "页码", "版式", "排版", "几何", "分页",
		"overlap", "out of bounds", "overflow", "layout", "align", "font size", "margin", "indent", "page number", "pagination",
	} {
		if strings.Contains(lower, term) {
			return text + "\n\n[排版边界] 本结果是视觉模型的语义判断，不是确定性几何检测。已实测的高置信误读形态：罗马页码读成阿拉伯、右对齐说成错位、字号层级比较说反——对齐/字号/页码样式等几何结论一律以 PDF 文字层 bbox、longdoc_verify ink/layout 门或生成工具的 layout 报告为准，不要把本结果当排版依据直接改稿。"
		}
	}
	return text
}

// visionWrapErr 失败语义族（V4 batch2-plan B2）：识图失败后的行为指令——
// 模型看到原始错误容易「凭记忆描述图片」编造内容，必须显式禁止。
func visionWrapErr(err error) error {
	if err == nil {
		return nil
	}
	msg := err.Error()
	switch {
	case strings.Contains(msg, "未绑定识图引擎") || strings.Contains(msg, "不可用") || strings.Contains(msg, "provider") || strings.Contains(msg, "冷启动"):
		return fmt.Errorf("%v——本地视觉模型不可用（未绑定或未启动）：如实告知用户识图暂不可用；不要凭图片文件名或想象描述图片内容；用户坚持要识图时提示在模型中心能力包绑定识图模型后重试", err)
	case strings.Contains(msg, "读取图片失败"):
		return fmt.Errorf("%v——图片路径读不到：确认文件存在且为图片格式（可先看目录）；不要对不存在的图片编造描述", err)
	case strings.Contains(msg, "超时") || strings.Contains(msg, "timeout") || strings.Contains(msg, "context"):
		return fmt.Errorf("%v——识图超时（冷启动约 20 秒+）：可重试一次；仍超时就如实告知，不要编造图片内容", err)
	}
	return fmt.Errorf("%v——识图失败：如实转述该错误；不要编造图片内容", err)
}
