// apply.go — xlsx_apply（对既有 .xlsx 应用操作集）的旁车移植。
//
// V4 源：internal/app/office_tools.go officeXlsxApplyTool.Execute（转发
// GaeaXlsxApplyEdit）+ gaea_xlsx_edit.go 的 GaeaXlsxApplyEdit/appendXlsxEvidence
// （2026-12-12 版）。逐字移植；基线快照落 workRoot/.gaea/work/rollback/，
// 证据卡走注入的 evidence.Recorder（V4 的 appendOfficeEvidence 同口径）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/xlsxedit"
)

// XlsxApplyTool xlsx_apply 写入口。
type XlsxApplyTool struct {
	workRoot string
	rec      *evidence.Recorder
}

// NewXlsxApplyTool 构造（workRoot=证据卡与基线快照落位根）。
func NewXlsxApplyTool(workRoot string, rec *evidence.Recorder) *XlsxApplyTool {
	return &XlsxApplyTool{workRoot: workRoot, rec: rec}
}

// Name 工具名（MCP 全名 mcp__gaea-cost__xlsx_apply）。
func (t *XlsxApplyTool) Name() string { return "xlsx_apply" }

// Description 与 V4 逐字一致（追加 V5 路径口径一句）。
func (t *XlsxApplyTool) Description() string {
	return "对既有 .xlsx 应用操作集（JSON 数组，与界面 Plan→Apply 同一契约）。" +
		"ops 类型：set_value/set_formula/fill_range/transform/replace/split_column/clean（清洗：trim/upper/lower/删除字样/去空格/取值改名/转数字转日期）、" +
		"set_style/merge_cells/unmerge_cells/set_col_width、" +
		"fill_blanks（填充空值：固定值/above 向上填充/mean/median/mode）、remove_duplicates（按列去重保留首条）、" +
		"delete_rows（blank 删空行/where 条件删行/row 指定行）、insert_rows/insert_columns/delete_columns、" +
		"sort（多键排序）、add_column（数据区右侧或 after 后加列：逐行公式或固定值）、copy_range（跨表复制值）、" +
		"clear_where（条件清格：range 内条件列为空的行，连公式清）、" +
		"clone_rows（块克隆：把 row 起 blockRows 行克隆 count 份接在块后，值 / 公式 / 样式 / 行高 / 大纲级别一并带过去，公式相对行随副本平移；parentRow=汇总本块的父行时，父行公式里引用本块的加项按副本续上。样表加定额块、加组用它，不要为此写脚本整簿重生成）。" +
		"应用后自动公式重算，落盘前基线快照+证据卡，可复核可回滚。" +
		"复杂改动先用 xlsx_profile 看列概况，再规划操作集整体应用，不要逐格散改。" +
		"path 支持工作区相对路径或绝对路径（建议绝对路径）。"
}

// Schema 入参 JSON Schema（V4 内容一致；V4 的 + 拼接写法在旁车直接注册面非法，
// 合并为连续字符串）。
func (t *XlsxApplyTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["path","ops_json"],
  "properties":{
    "path":{"type":"string","description":"目标 .xlsx 路径（工作区相对或绝对路径，建议绝对路径）"},
    "ops_json":{"type":"string","description":"操作集 JSON 数组，如 [{\"sheet\":\"Sheet1\",\"target\":\"B2\",\"type\":\"set_value\",\"value\":42}]；支持 set_value/set_formula/fill_range/transform/replace/split_column/clean（remove/noSpaces/map/to）/set_style/merge_cells/unmerge_cells/set_col_width/fill_blanks/remove_duplicates/delete_rows/insert_rows/insert_columns/delete_columns/sort/add_column/copy_range/clear_where/clone_rows（row/blockRows/count/parentRow；详见工具描述）。别名 ops：直接传 JSON 数组或字符串都收（2026-12-09 反馈 fb1796284335379570100-2：只传 ops 曾被静默忽略报「操作集为空」）"}
  }
}`)
}

// Execute 与 V4 逐字一致（store 缝不涉及；路径解析换 workRoot 基准）。
// V5 口径：本工具直接执行（文件操作可恢复——基线快照+证据卡先于落盘），
// 不设 confirm 拒写。
func (t *XlsxApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path    string          `json:"path"`
		OpsJSON string          `json:"ops_json"`
		Ops     json.RawMessage `json:"ops"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("xlsx_apply 参数解析失败: %w", err)
	}
	opsJSON := in.OpsJSON
	if strings.TrimSpace(opsJSON) == "" && len(in.Ops) > 0 {
		// ops 别名（2026-12-09 反馈 fb1796284335379570100-2 / fb1796124251929778900-2）：
		// 模型按直觉传 ops，此前是未知键被静默忽略、ops_json 空串误报「操作集为空」。
		var s string
		if json.Unmarshal(in.Ops, &s) == nil {
			opsJSON = s // ops 传成了 JSON 字符串
		} else {
			opsJSON = string(in.Ops) // ops 直接是 JSON 数组
		}
	}
	res, err := t.applyEdit(in.Path, opsJSON)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("xlsx 已应用 %d 个操作：%s（%s；证据卡已落账，可复核/回滚。）", res.Applied, in.Path, res.Summary), nil
}

// XlsxEditResult 单元格编辑结果（V4 同名结构；Preview 字段不迁——MCP 口不消费预览）。
type XlsxEditResult struct {
	Summary string
	Applied int
}

// applyEdit = V4 GaeaXlsxApplyEdit（逐字移植；路径解析换 resolvePath）。
func (t *XlsxApplyTool) applyEdit(rel, opsJSON string) (XlsxEditResult, error) {
	if rel == "" {
		return XlsxEditResult{}, fmt.Errorf("缺少文件路径")
	}
	path, perr := resolvePath(t.workRoot, rel)
	if perr != nil {
		return XlsxEditResult{}, fmt.Errorf("非法工作区相对路径: %s", rel)
	}
	if _, err := os.Stat(path); err != nil {
		return XlsxEditResult{}, fmt.Errorf("文件不存在：%s", rel)
	}
	if strings.TrimSpace(opsJSON) == "" {
		return XlsxEditResult{}, fmt.Errorf("操作集为空，请重新规划（顶层参数 ops_json：JSON 数组的字符串形态；传 ops 也可以）")
	}
	var ops []xlsxedit.Op
	if uerr := json.Unmarshal([]byte(opsJSON), &ops); uerr != nil || len(ops) == 0 {
		detail := "0 条操作"
		if uerr != nil {
			detail = uerr.Error()
		}
		return XlsxEditResult{}, fmt.Errorf("操作集无效，请重新规划（每个 op 需要 type+sheet 等，契约见工具描述；解析=%s）", detail)
	}

	// v4.1b：应用前整文件基线快照（Verifier 通道 B / 回滚原料）。
	baseline := ""
	if raw, rerr := os.ReadFile(path); rerr == nil {
		rbDir := filepath.Join(t.workRoot, ".gaea", "work", "rollback")
		_ = os.MkdirAll(rbDir, 0o755)
		bp := filepath.Join(rbDir, fmt.Sprintf("xlsx-%d.before", time.Now().UnixNano()))
		if werr := os.WriteFile(bp, raw, 0o644); werr == nil {
			baseline = bp
		}
	}
	summary, err := xlsxedit.ApplyOps(path, ops)
	if err != nil {
		return XlsxEditResult{}, err
	}
	// v4.1 证据链：xlsx 应用后记录证据卡（Target=路径；Before 为操作载荷摘要，
	// After 为应用摘要；单元格级 old/new 由 Verifier 对基线快照复核）。
	t.appendApplyEvidence(rel, ops, summary, baseline)
	note := xlsxAfterEditNotes(path)
	return XlsxEditResult{
		Summary: strings.Join(summary, "；") + note,
		Applied: len(ops),
	}, nil
}

// appendApplyEvidence 把一次 xlsx 应用写入证据卡（V4 appendXlsxEvidence 同口径，
// 落注入的 Recorder）。
func (t *XlsxApplyTool) appendApplyEvidence(rel string, ops []xlsxedit.Op, summary []string, baseline string) {
	var before strings.Builder
	for _, op := range ops {
		fmt.Fprintf(&before, "%s!%s %s=%v", op.Sheet, op.Target, op.Type, op.Value)
		if op.Find != "" || op.Replace != "" {
			fmt.Fprintf(&before, " find=%q replace=%q", op.Find, op.Replace)
		}
		before.WriteString("; ")
	}
	// opsJson 随卡落盘（v4.9.1 通道 A 引用级「声明↔实况」比对原料）。截断会
	// 把 JSON 切坏——超限干脆不落（空 = 引用级声明比对干净跳过，宁漏勿误）。
	opsJSON := ""
	if b, err := json.Marshal(ops); err == nil && len(b) <= evidence.SummaryLimit {
		opsJSON = string(b)
	}
	_, _ = t.rec.Write(evidence.Record{
		Tool: "xlsx_apply", Action: "apply", Target: rel,
		Before: json.RawMessage(opsJSON), BeforeHash: evidence.Hash(before.String()),
		After: json.RawMessage(strings.Join(summary, "；")), BaselineFile: baseline,
	})
}
