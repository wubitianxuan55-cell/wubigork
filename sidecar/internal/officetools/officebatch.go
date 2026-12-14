// officebatch.go — office_batch（批量转 PDF）的旁车移植（**V5 行为偏离一件**）。
//
// V4 源：internal/app/office_tools.go officeBatchTool + gaea_office_batch_task.go
// ——V4 走持久任务中心（提交即返回任务 id，断窗续跑/可取消/可重试）。V5 旁车
// 没有任务中心（MCP stdio 每会话一进程、跨会话无状态），改**同步批转**：一次
// 调用内逐文件转换完，回执直接带逐文件 ok/fail 报告。配套偏离：
//   - 单批上限 200 → 50（同步执行占对话回合，旁车 MCP 行 toolCallTimeoutMs
//     是 600s，大批量会撞宿主侧超时；超大批拆批提交）；
//   - 「任务中心进度/取消/重试」语义不迁（同步调用天然无此面），回执建议段
//     改写为拆批口径。
// 转换内核与 V4 同一条：docmd.ConvertToPdfFile（LibreOffice 独立 profile），
// 逐文件失败不中断批次。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/docmd"
)

// OfficeBatchMaxFiles 单批上限（V5 同步口径下调，见文件头）。
const OfficeBatchMaxFiles = 50

// officeBatchConvert 转换 seam（测试打桩；单测不得真拉 LibreOffice）。
var officeBatchConvert = docmd.ConvertToPdfFile

// OfficeBatchTool office_batch 批转入口。
type OfficeBatchTool struct {
	workRoot string
}

// NewOfficeBatchTool 构造。
func NewOfficeBatchTool(workRoot string) *OfficeBatchTool {
	return &OfficeBatchTool{workRoot: workRoot}
}

// Name 工具名。
func (t *OfficeBatchTool) Name() string { return "office_batch" }

// Description（V4 同步化改写，偏离已记录）。
func (t *OfficeBatchTool) Description() string {
	return "批量把文档转成 PDF（docx/pptx/xlsx 等经 LibreOffice，逐文件失败不中断批次，回执含逐文件 ok/fail 报告）。" +
		"同步执行：调用返回时整批已转完，不占任务中心。out_dir 为必填产物目录；产物名=原名.pdf；" +
		"单批最多 50 个文件（同步批转有超时预算，超大批拆批提交）。" +
		"已 ok 的不要重转（会覆盖同名 PDF）；整批失败先看第一条错误的根因（多为格式/应用问题），修好再重跑。"
}

// Schema 入参 JSON Schema（files/out_dir 必填，V4 同构）。
func (t *OfficeBatchTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["files","out_dir"],
  "properties":{
    "files":{"type":"array","items":{"type":"string"},"description":"待转换文件（工作区相对路径或绝对路径）"},
    "out_dir":{"type":"string","description":"产物目录（声明写路径）；产物名=原名.pdf"}
  }
}`)
}

// Execute 同步批转：逐文件转换、收集逐文件结果，回执带 ok/fail 报告。
func (t *OfficeBatchTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Files  []string `json:"files"`
		OutDir string   `json:"out_dir"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("office_batch 参数解析失败: %w", err)
	}
	if len(in.Files) == 0 {
		return "", fmt.Errorf("files 为空：至少一个待转换文件")
	}
	// 声明纪律（V4 P1a 同口径）：批量产物必须声明落点目录，不接受隐式散落。
	if strings.TrimSpace(in.OutDir) == "" {
		return "", fmt.Errorf("缺少 out_dir（声明写路径）：批量产物必须声明落点目录")
	}
	if len(in.Files) > OfficeBatchMaxFiles {
		return "", fmt.Errorf("单批最多 %d 个文件（当前 %d），请拆批提交", OfficeBatchMaxFiles, len(in.Files))
	}
	outDir, err := resolvePath(t.workRoot, in.OutDir)
	if err != nil {
		return "", fmt.Errorf("非法 out_dir：%s", in.OutDir)
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return "", fmt.Errorf("创建产物目录失败: %v", err)
	}
	type fileResult struct {
		src string
		dst string
		err error
	}
	results := make([]fileResult, 0, len(in.Files))
	okCount := 0
	for _, f := range in.Files {
		src, rerr := resolvePath(t.workRoot, f)
		if rerr != nil {
			results = append(results, fileResult{src: f, err: fmt.Errorf("非法路径")})
			continue
		}
		dst := filepath.Join(outDir, strings.TrimSuffix(filepath.Base(src), filepath.Ext(src))+".pdf")
		if cerr := officeBatchConvert(src, dst); cerr != nil {
			results = append(results, fileResult{src: src, dst: dst, err: cerr})
			continue
		}
		results = append(results, fileResult{src: src, dst: dst})
		okCount++
	}
	var b strings.Builder
	fmt.Fprintf(&b, "批量转 PDF 完成：%d/%d 成功 → %s", okCount, len(in.Files), outDir)
	if fails := len(in.Files) - okCount; fails > 0 {
		fmt.Fprintf(&b, "\n失败 %d 个：", fails)
		first := true
		for _, r := range results {
			if r.err == nil {
				continue
			}
			if first {
				fmt.Fprintf(&b, "\n  1. %s：%v（首条错误通常是根因——多为格式/应用问题，修好再重跑失败清单，不要逐个重试碰运气）", filepath.Base(r.src), r.err)
				first = false
			} else {
				fmt.Fprintf(&b, "\n  - %s：%v", filepath.Base(r.src), r.err)
			}
		}
		b.WriteString("\n部分失败只把 fail 清单里的文件重新提交，已 ok 的不要重转（会覆盖同名 PDF）。")
	}
	return b.String(), nil
}
