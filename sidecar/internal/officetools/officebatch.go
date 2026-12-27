// officebatch.go — office_batch（批量转 PDF）的旁车移植（**V5 行为偏离一件**）。
//
// V4 源：internal/app/office_tools.go officeBatchTool + gaea_office_batch_task.go
// ——V4 走持久任务中心（提交即返回任务 id，断窗续跑/可取消/可重试）。V5 旁车
// 没有任务中心（MCP stdio、跨会话无状态），改**同步批转**：一次调用内转完整批，
// 回执直接带逐文件 ok/fail 报告。配套偏离：
//   - 单批上限 200 → 50（同步执行占对话回合，旁车 MCP 行 toolCallTimeoutMs
//     是 600s，大批量会撞宿主侧超时；超大批拆批提交）；
//   - 「任务中心进度/取消/重试」语义不迁（同步调用天然无此面），回执建议段
//     改写为拆批口径。
//
// 转换内核与 V4 同一条 LibreOffice 链；2026-12-27（四场工具自测 B2）起整批交给
// **一次 soffice 进程**（docmd.ConvertToPdfBatch）——此前逐文件各拉一次 soffice，
// 每份都冷启动一遍：20 份 38 KB 的 docx 实测 132.6 秒、平均 6.6 秒/份，瓶颈全在
// 启动开销。个别文件不出件由内核二分重跑归因，逐文件失败仍不中断批次。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gaea-sidecar/internal/docmd"
)

// OfficeBatchMaxFiles 单批上限（V5 同步口径下调，见文件头；按去重后的文件数计）。
const OfficeBatchMaxFiles = 50

// officeBatchBatch 转换 seam（测试打桩；单测不得真拉 LibreOffice）。
var officeBatchBatch = docmd.ConvertToPdfBatch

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

// Description（V4 同步化改写，偏离已记录；2026-12-27 补「整批尽量一次调用」）。
func (t *OfficeBatchTool) Description() string {
	return "批量把文档转成 PDF（docx/pptx/xlsx 等经 LibreOffice，整批尽量一次调用转完、不再逐文件启动——同基名文件分轮，坏文件单独归因；逐文件失败不中断批次，回执含逐文件 ok/fail 报告）。" +
		"同步执行：调用返回时整批已转完，不占任务中心。out_dir 为必填产物目录；产物名=原名.pdf；" +
		"单批最多 50 个文件（按去重后的路径数计；超限明确报错，不会静默截断——超大批拆批提交）。" +
		"已 ok 的不要重转（会覆盖同名 PDF）；整批失败先看第一条错误的根因（多为格式/应用问题），修好再重跑。"
}

// Schema 入参 JSON Schema（files/out_dir 必填，V4 同构）。
func (t *OfficeBatchTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["files","out_dir"],
  "properties":{
    "files":{"type":"array","items":{"type":"string"},"description":"待转换文件（工作区相对路径或绝对路径）；重复路径自动去重"},
    "workspace":{"type":"string","description":"会话工作目录的绝对路径——out_dir 给的是相对路径、且 files 里没有可推出工作区的绝对路径时必带"},
    "out_dir":{"type":"string","description":"产物目录（声明写路径）；产物名=原名.pdf"}
  }
}`)
}

// Execute 同步批转：整批一次 soffice 调用、收集逐文件结果，回执带 ok/fail 报告。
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
	// 重复路径去重（按原值、大小写不敏感）：同一份转两遍只是白费一次启动、还会
	// 把回执的成功数翻倍。上限按去重后的数量计——先去重再判，超限明确报错。
	received := len(in.Files)
	seen := map[string]bool{}
	uniq := make([]string, 0, len(in.Files))
	for _, f := range in.Files {
		key := strings.ToLower(strings.ReplaceAll(strings.TrimSpace(f), "\\", "/"))
		if key == "" || seen[key] {
			continue
		}
		seen[key] = true
		uniq = append(uniq, f)
	}
	if len(uniq) == 0 {
		return "", fmt.Errorf("files 里没有可用路径")
	}
	if len(uniq) > OfficeBatchMaxFiles {
		return "", fmt.Errorf("单批最多 %d 个文件（去重后 %d 个，收到 %d 个路径），请拆批提交——超出的不会被静默丢弃", OfficeBatchMaxFiles, len(uniq), received)
	}
	// 路径锚（2026-12-24）：out_dir 相对路径按 files 里的绝对路径所在工作区解析；
	// 推不出工作区 → 拒，不静默落到启动根。
	base := newPathBase(t.workRoot, args, "files")
	outDir, err := base.writeNew(in.OutDir, "out_dir")
	if err != nil {
		return "", err
	}
	items := make([]docmd.PdfBatchItem, 0, len(uniq))
	for _, f := range uniq {
		src := base.read(f)
		items = append(items, docmd.PdfBatchItem{
			Src: src,
			Dst: filepath.Join(outDir, strings.TrimSuffix(filepath.Base(src), filepath.Ext(src))+".pdf"),
		})
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return "", fmt.Errorf("创建产物目录失败: %v", err)
	}
	start := time.Now()
	ok, fails := officeBatchBatch(items)
	var b strings.Builder
	dedupe := ""
	if received != len(items) {
		dedupe = fmt.Sprintf("，去重后 %d 个", len(items))
	}
	fmt.Fprintf(&b, "批量转 PDF 完成：%d/%d 成功 → %s（收到 %d 个路径%s；耗时 %d ms）",
		len(ok), len(items), outDir, received, dedupe, time.Since(start).Milliseconds())
	if len(fails) > 0 {
		fmt.Fprintf(&b, "\n失败 %d 个：", len(fails))
		for i, r := range fails {
			if i == 0 {
				fmt.Fprintf(&b, "\n  1. %s：%v（首条错误通常是根因——多为格式/应用问题，修好再重跑失败清单，不要逐个重试碰运气）", filepath.Base(r.Src), r.Err)
			} else {
				fmt.Fprintf(&b, "\n  - %s：%v", filepath.Base(r.Src), r.Err)
			}
		}
		b.WriteString("\n部分失败只把 fail 清单里的文件重新提交，已 ok 的不要重转（会覆盖同名 PDF）。")
	}
	return b.String(), nil
}
