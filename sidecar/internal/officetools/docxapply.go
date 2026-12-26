// docxapply.go — docx_apply（对既有 .docx 应用修订制文字替换）的旁车移植。
//
// V4 源：internal/app/office_tools.go officeDocxApplyTool（2026-11-25 办公工具
// 梳理二批 B4：docx_accept 并入——accept:true 走「接受全部待处理修订」）+
// gaea_docx_edit.go 的 GaeaDocxApplyEdit/GaeaDocxAcceptChanges/docxBaselineSnapshot。
// 逐字移植；缝：gaeaCwd→workRoot、appendOfficeEvidence→注入的 evidence.Recorder
// （V5 Record 形状，回滚按基线快照整份盖回）、V4 结尾的 GaeaPreview 不迁
// （MCP 口回执文本，前端预览是 V4 前端概念）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"gaea-sidecar/internal/docxedit"
	"gaea-sidecar/internal/evidence"
)

// DocxApplyTool docx_apply 写入口。
type DocxApplyTool struct {
	workRoot string
	rec      *evidence.Recorder
}

// NewDocxApplyTool 构造（workRoot=证据卡与基线快照落位根）。
func NewDocxApplyTool(workRoot string, rec *evidence.Recorder) *DocxApplyTool {
	return &DocxApplyTool{workRoot: workRoot, rec: rec}
}

// Name 工具名（MCP 全名 mcp__gaea-cost__docx_apply / mcp__gaea-proposal__docx_apply）。
func (t *DocxApplyTool) Name() string { return "docx_apply" }

// Description 与 V4 逐字一致（追加 V5 路径口径一句）。
func (t *DocxApplyTool) Description() string {
	return "对既有 .docx 应用修订制文字替换（选中文本→替换文本，Word 修订可见、可拒绝可接受）。" +
		"accept:true 则接受文档里全部待处理修订（清除修订标记的不可逆整理；仅接受——拒绝/单条挑选请让用户在界面操作）。" +
		"两种写法落盘前都自动做基线快照并登记证据卡，可复核可回滚。只改文字内容，不动版式。" +
		"path 支持工作区相对路径或绝对路径（建议绝对路径）。"
}

// Schema 入参 JSON Schema（V4 内容一致）。
func (t *DocxApplyTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["path"],
  "properties":{
    "path":{"type":"string","description":"目标 .docx 工作区相对路径"},
    "selected_text":{"type":"string","description":"要替换的原文（须在文档中唯一且逐字存在）；与 replacement 成对给出"},
    "replacement":{"type":"string","description":"替换后的新文本"},
    "accept":{"type":"boolean","description":"true=接受文档里全部待处理修订；此时不需要 selected_text/replacement"}
  }
}`)
}

// Execute 与 V4 逐字一致（Replacement 用指针区分「没给」与「给了空串」——
// 空串=修订制删除原文，是合法替换）。
func (t *DocxApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path        string  `json:"path"`
		Selected    string  `json:"selected_text"`
		Replacement *string `json:"replacement"`
		Accept      bool    `json:"accept"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("docx_apply 参数解析失败: %w", err)
	}
	if in.Accept {
		if strings.TrimSpace(in.Selected) != "" || in.Replacement != nil {
			return "", fmt.Errorf("docx_apply: accept:true 只接受全部待处理修订，不要再给 selected_text/replacement（要替换文字就不传 accept）")
		}
		return t.acceptChanges(in.Path)
	}
	if strings.TrimSpace(in.Selected) == "" || in.Replacement == nil {
		return "", fmt.Errorf("docx_apply: 替换文字须同时给 selected_text 与 replacement（原文须逐字存在；replacement 给空串=删除原文）；要接受全部待处理修订则传 accept:true")
	}
	return t.applyEdit(in.Path, in.Selected, *in.Replacement)
}

// applyEdit = V4 GaeaDocxApplyEdit（预览尾不迁；快照失败拒绝动文件——本工具
// 不设 confirm 闸的前提正是「落盘前有基线、可回滚」，同 xlsx_apply 口径）。
func (t *DocxApplyTool) applyEdit(rel, selectedText, replacement string) (string, error) {
	if rel == "" {
		return "", fmt.Errorf("缺少文件路径")
	}
	path, perr := resolvePath(t.workRoot, rel)
	if perr != nil {
		return "", fmt.Errorf("非法工作区相对路径: %s", rel)
	}
	if _, err := os.Stat(path); err != nil {
		return "", fmt.Errorf("文件不存在：%s%s", rel, bootResolveNote(t.workRoot, rel))
	}
	baseline, berr := fileBaseline(t.workRoot, path)
	if berr != nil {
		return "", berr
	}
	if err := docxedit.ApplyTrackedReplace(path, selectedText, replacement, "gaea AI"); err != nil {
		return "", err
	}
	// 证据卡：摘要 120 截断口径（防 JSONL 膨胀），声明载荷走全文（超限不落宁
	// 漏勿误——截断会切坏 JSON，同 xlsx_apply 口径）。
	before := truncate120(selectedText)
	after := "→ " + truncate120(replacement) + "（修订制写入）"
	opsJSON := json.RawMessage(`{}`)
	if b, err := json.Marshal(map[string]string{"selected_text": selectedText, "replacement": replacement}); err == nil && len(b) <= evidence.SummaryLimit {
		opsJSON = b
	}
	afterPayload := fileEditAfter{Path: path, FileHash: evidence.FileHash(path)}
	note := t.writeCard("docx_apply", rel, before, after, baseline, opsJSON, afterPayload)
	return fmt.Sprintf("docx 修订已写入 %s（修订制写入，%s）。", rel, note), nil
}

// acceptChanges = V4 GaeaDocxAcceptChanges 的 accept=true 分支（清除修订标记
// 是不可逆整理：基线快照 + 证据卡，Journal 记录名仍为 docx_accept）。
func (t *DocxApplyTool) acceptChanges(rel string) (string, error) {
	if rel == "" {
		return "", fmt.Errorf("缺少文件路径")
	}
	path, perr := resolvePath(t.workRoot, rel)
	if perr != nil {
		return "", fmt.Errorf("非法工作区相对路径: %s", rel)
	}
	if _, err := os.Stat(path); err != nil {
		return "", fmt.Errorf("文件不存在：%s%s", rel, bootResolveNote(t.workRoot, rel))
	}
	baseline, berr := fileBaseline(t.workRoot, path)
	if berr != nil {
		return "", berr
	}
	if err := docxedit.AcceptChanges(path, "gaea AI"); err != nil {
		return "", err
	}
	afterPayload := fileEditAfter{Path: path, FileHash: evidence.FileHash(path)}
	note := t.writeCard("docx_accept", rel, "接受 gaea 修订（清除修订标记）", "修订已接受", baseline, json.RawMessage(`{}`), afterPayload)
	return fmt.Sprintf("docx 修订已全部接受并清除标记：%s（%s）。", rel, note), nil
}

// writeCard 落证据卡，返回回执一句。rec 为 nil（如装配方没注入）时只说明基线。
func (t *DocxApplyTool) writeCard(tool, rel, before, after, baseline string, opsJSON json.RawMessage, afterPayload fileEditAfter) string {
	if t.rec == nil {
		return "基线快照在 " + baseline + "，可手工盖回"
	}
	id, err := t.rec.Write(evidence.Record{
		Tool: tool, Action: "apply", Target: rel,
		Before: opsJSON, BeforeHash: evidence.Hash(before),
		AfterHash: evidence.Hash(afterPayload), After: mustJSON(afterPayload), BaselineFile: baseline,
		Note: before + " " + after,
	})
	if err != nil {
		return fmt.Sprintf("证据卡落账失败：%v——基线快照在 %s，可手工盖回", err, baseline)
	}
	return "证据卡 " + id + " 已落账，可按记录回滚"
}

// truncate120 摘要截断口径（V4 truncateStr(x,120) 同款，按 rune）。
func truncate120(s string) string {
	r := []rune(s)
	if len(r) <= 120 {
		return s
	}
	return string(r[:120]) + "…"
}
