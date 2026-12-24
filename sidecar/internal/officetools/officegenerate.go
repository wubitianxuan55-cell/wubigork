// officegenerate.go — office_generate（从零生成 Office 交付物）的旁车移植。
//
// V4 源：internal/app/office_tools.go officeGenerateTool（工具壳）——内核
// gaea_export.go 已随 longdocs 入 V5（longdocs.ExportDeliverable，含降级备注
// 返回与图片重开核验），本文件只是壳：schema/校验/回执/证据卡照 V4 逐字，
// 缝：a.gaeaExportDeliverable → longdocs.ExportDeliverable（workRoot 由
// longdocs.SetWorkRoot 在装配方设好）、appendOfficeEvidence → 注入的
// evidence.Recorder（新文件无基线快照=诚实缺省，不冒充有基线）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/longdocs"
)

// OfficeGenerateTool office_generate 生成入口。
type OfficeGenerateTool struct {
	rec *evidence.Recorder
}

// NewOfficeGenerateTool 构造。
func NewOfficeGenerateTool(rec *evidence.Recorder) *OfficeGenerateTool {
	return &OfficeGenerateTool{rec: rec}
}

// Name 工具名。
func (t *OfficeGenerateTool) Name() string { return "office_generate" }

// Description 与 V4 逐字一致（追加 V5 路径口径一句）。
func (t *OfficeGenerateTool) Description() string {
	return "从零生成 Office 交付物（docx/pptx/xlsx/md/pdf）：受控 Markdown 经模板链排版落盘。" +
		"output_path 为必填声明写路径（落点与声明逐字节一致）；生成后自动登记证据卡（可复核/回滚）。" +
		"编辑既有文档请用 docx_apply/pptx_apply/xlsx_apply，不要用本工具覆盖。" +
		"output_path 建议给绝对路径（<会话工作目录>/…）；相对路径必须带 workspace=<会话工作目录> 才按会话工作区解析，否则拒绝——旁车是常驻进程，不知道本会话的工作目录，不会再把文件落到它的启动根下。"
}

// Schema 入参 JSON Schema（V4 内容一致）。
func (t *OfficeGenerateTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["markdown","format","output_path"],
  "properties":{
    "markdown":{"type":"string","description":"受控 Markdown 全文（# 标题/段落/表格/图片引用）。图片写独立成行的 ![题注](路径)：绝对路径，或相对路径（按输出 docx 同目录、工作区根依次解析，与 output_path 同口径）；图下另起一行写「图 1-1 题注」即生成带编号的题注。图片找不到整单拒绝导出"},
    "format":{"type":"string","enum":["docx","pptx","xlsx","md","pdf"],"description":"交付格式"},
    "output_path":{"type":"string","description":"声明写路径（建议绝对路径，如 D:/项目/造价/交付/说明.docx）；相对路径须带 workspace；扩展名须与 format 一致"},
    "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——output_path 写相对路径时用它作锚；登记模板也先查它下面的 .gaea/templates/docx/"},
    "title":{"type":"string","description":"文档标题（缺省取 Markdown 首个标题）"},
    "template":{"type":"string","description":"docx 模板：内置名 通用|公文|报告|合同|标书（缺省 通用；标书=宋体正文/黑体黑标题/章另起页/页眉下框线中文标书口径，封面五要素 subtitle/author/bid_copy/bid_date 可传），、技术方案（正式）（宋体五号 10.5pt/1.25 行距/黑体黑标题/章另起页/图片满版心——专项方案、可研、技术报告）、技术方案（精简）（10pt/1.08/章不另起页——内部讨论稿），或登记格式模板名（会话工作区 .gaea/templates/docx/<名>.json 优先）"},
    "cover":{"type":"boolean","description":"docx 生成封面"},
    "toc":{"type":"boolean","description":"docx 生成目录"},
    "header":{"type":"string","description":"docx 页眉"},
    "footer":{"type":"string","description":"docx 页脚"},
    "subtitle":{"type":"string","description":"标书封面包号"},
    "author":{"type":"string","description":"标书封面投标人（页眉缺省自动取）"},
    "bid_copy":{"type":"string","enum":["正本","副本"],"description":"标书封面正本/副本标记，缺省 正本"},
    "bid_date":{"type":"string","description":"标书封面落款日期，缺省=今天"}
  }
}`)
}

// Execute 与 V4 逐字一致（降级备注回执醒目位带出——2026-12-03 实弹教训）。
func (t *OfficeGenerateTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in longdocs.ExportDeliverableInput
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("office_generate 参数解析失败: %w", err)
	}
	if strings.TrimSpace(in.OutputPath) == "" {
		return "", fmt.Errorf("缺少 output_path（声明写路径）：交付物必须声明落点，不接受隐式命名")
	}
	in.Format = strings.ToLower(strings.TrimPrefix(in.Format, "."))
	res, degrade, err := longdocs.ExportDeliverable(in)
	if err != nil {
		return "", err
	}
	// 证据卡：新文件无基线快照（诚实缺省）；声明路径与实际落点逐字节一致是
	// 本工具的验收线。
	note := "生成类无基线快照（新文件）；落点可复核"
	if t.rec != nil {
		payload := mustJSON(map[string]any{
			"format": res.Format, "size": res.Size, "path": res.Path,
			"images": res.Images, "imagesKnown": res.ImagesKnown,
		})
		id, werr := t.rec.Write(evidence.Record{
			Tool: "office_generate", Action: "generate", Target: res.Path,
			BeforeHash: evidence.Hash("从零生成（Markdown 模板链，无基线快照）"),
			AfterHash:  evidence.Hash(payload), After: payload,
			Note: fmt.Sprintf("format=%s size=%d bytes；落点=%s", res.Format, res.Size, res.Path),
		})
		if werr != nil {
			note = fmt.Sprintf("证据卡落账失败：%v", werr)
		} else {
			note = "证据卡 " + id + " 已落账"
		}
	}
	receipt := fmt.Sprintf("已生成 %s：%s（%d bytes）。声明路径与实际落点一致；可用 doc_render 预览（path 传这个绝对路径）。%s", res.Format, res.AbsPath, res.Size, note)
	if res.ImagesKnown {
		receipt += fmt.Sprintf("\n内嵌图片 %d 张（重开核验；原文图引有几处就应对上几处——图没进去会整单拒绝，不会有占位文本）。", res.Images)
	}
	if degrade != "" {
		receipt += "\n⚠ " + degrade
	}
	receipt += longdocs.FormatImageMetrics(res.ImageMetrics)
	return receipt, nil
}
