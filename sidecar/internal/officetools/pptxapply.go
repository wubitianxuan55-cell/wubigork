// pptxapply.go — pptx_apply（对既有 .pptx 指定页应用文字替换）的旁车移植。
//
// V4 源：internal/app/office_tools.go officePptxApplyTool + gaea_pptx_edit.go
// 的 GaeaPptxApplyEdit/appendPptxEvidence（选型 A=Go 自研 pptxedit，run 级
// rPr 原字节继承）。逐字移植；缝与 docx_apply 同款（workRoot / evidence.
// Recorder / 预览尾不迁回执文本）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/pptxedit"
)

// PptxApplyTool pptx_apply 写入口。
type PptxApplyTool struct {
	workRoot string
	rec      *evidence.Recorder
}

// NewPptxApplyTool 构造（workRoot=证据卡与基线快照落位根）。
func NewPptxApplyTool(workRoot string, rec *evidence.Recorder) *PptxApplyTool {
	return &PptxApplyTool{workRoot: workRoot, rec: rec}
}

// Name 工具名。
func (t *PptxApplyTool) Name() string { return "pptx_apply" }

// Description 与 V4 逐字一致（追加 V5 路径口径一句）。
func (t *PptxApplyTool) Description() string {
	return "对既有 .pptx 指定页应用文字替换（页码+目标文本→替换文本，样式原样继承）。" +
		"落盘前自动基线快照并登记证据卡，可复核可回滚。" +
		"path 支持工作区相对路径或绝对路径（建议绝对路径）。"
}

// Schema 入参 JSON Schema（V4 内容一致）。
func (t *PptxApplyTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["path","slide","target","replacement"],
  "properties":{
    "path":{"type":"string","description":"目标 .pptx 工作区相对路径"},
    "slide":{"type":"integer","minimum":1,"description":"页码（从 1 起）"},
    "target":{"type":"string","description":"该页内要替换的原文（逐字存在）"},
    "replacement":{"type":"string","description":"替换后的新文本"}
  }
}`)
}

// Execute 与 V4 逐字一致。
func (t *PptxApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path        string `json:"path"`
		Slide       int    `json:"slide"`
		Target      string `json:"target"`
		Replacement string `json:"replacement"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("pptx_apply 参数解析失败: %w", err)
	}
	if in.Path == "" {
		return "", fmt.Errorf("缺少文件路径")
	}
	if in.Slide < 1 {
		return "", fmt.Errorf("页码从 1 起")
	}
	if strings.TrimSpace(in.Target) == "" {
		return "", fmt.Errorf("替换目标为空")
	}
	path, perr := resolvePath(t.workRoot, in.Path)
	if perr != nil {
		return "", fmt.Errorf("非法工作区相对路径: %s", in.Path)
	}
	if _, err := os.Stat(path); err != nil {
		return "", fmt.Errorf("文件不存在：%s%s", in.Path, bootResolveNote(t.workRoot, in.Path))
	}
	baseline, berr := fileBaseline(t.workRoot, path)
	if berr != nil {
		return "", berr
	}
	summary, err := pptxedit.ApplyTextReplace(path, in.Slide, in.Target, in.Replacement)
	if err != nil {
		return "", err
	}
	// 证据卡（V4 appendPptxEvidence 同款：声明载荷全文，超限不落宁漏勿误）。
	before := fmt.Sprintf("p%d %q", in.Slide, in.Target)
	after := fmt.Sprintf("p%d → %q（%s）", in.Slide, in.Replacement, summary)
	opsJSON := json.RawMessage(`{}`)
	if b, err := json.Marshal(map[string]any{"slide": in.Slide, "target": in.Target, "replacement": in.Replacement}); err == nil && len(b) <= evidence.SummaryLimit {
		opsJSON = b
	}
	note := "基线快照在 " + baseline + "，可手工盖回"
	if t.rec != nil {
		afterPayload := fileEditAfter{Path: path, FileHash: evidence.FileHash(path)}
		id, werr := t.rec.Write(evidence.Record{
			Tool: "pptx_apply", Action: "apply", Target: in.Path,
			Before: opsJSON, BeforeHash: evidence.Hash(before),
			AfterHash: evidence.Hash(afterPayload), After: mustJSON(afterPayload), BaselineFile: baseline,
			Note: before + " " + after,
		})
		if werr != nil {
			note = fmt.Sprintf("证据卡落账失败：%v——基线快照在 %s，可手工盖回", werr, baseline)
		} else {
			note = "证据卡 " + id + " 已落账，可按记录回滚"
		}
	}
	return fmt.Sprintf("pptx 第 %d 页替换已写入 %s（%s）。", in.Slide, in.Path, note), nil
}
