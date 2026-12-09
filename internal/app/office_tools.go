package app

// office 工具族 — P1a 结构化写入口（2026-11-09 众神殿 pan_1794234593182 裁决
// action-3：四类写升 agent 工具同走 Journal；从零生成走 write_paths 声明入口）。
//
//   - office_generate：从零生成的唯一声明入口。包装 GaeaExportDeliverable（模板
//     链 create_docx.py 等，不重写生成器）+ output_path 声明；实现 WritePathResolver
//     （DAG write_paths 声明面可被 WriteScopePolicy 逐调用包含校验；bash 等无
//     resolver 写工具在声明面出局=agent/task.go:138-140）；不实现 PersistWriteTool
//     （FilterRegistry 不摘新入口，裁决验收线）。
//   - docx_apply / pptx_apply / xlsx_apply：三类写升 agent 工具，薄包装 App
//     绑定方法——Journal 落账在 App 方法内部单点 appendOfficeEvidence，
//     agent 工具层不重复记账（不建第四本账，裁决 issue-3 收口）。docx_accept
//     2026-11-25 并入 docx_apply（accept:true；仅接受修订的不可逆整理；拒绝
//     路径=回滚语义留 UI，不暴露给 agent，裁决 Grok-R4 口径），Journal 记录名
//     不变。
//
// 装配点=gaeaExtraTools（唯一注册表四入口之一，boot.Build reg.Add 同账）。

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/gaea/wspath"
)

// officeTranslateShellPath 把 bash 方言的路径翻译成 Windows 形态（2026-11-25
// 铜陵反馈 #10：xlsx_recalc/xlsx_audit 收 /tmp/... 报「文件不存在」、收 /d/...
// 被当工作区相对路径——bash 壳的路径方言在文件工具侧统一翻译，与 builtin
// resolveIn 同源口径）：
//   - MSYS 盘符挂载 /d/foo → D:\foo；
//   - MSYS /tmp（Git Bash 的 TEMP 挂载）→ 系统 TEMP 目录；
//   - 正斜杠盘符 D:/x → D:\x。
//
// 非 Windows 宿主原样返回。
func officeTranslateShellPath(raw string) string {
	p := strings.TrimSpace(raw)
	if p == "" || runtime.GOOS != "windows" {
		return p
	}
	if p == "/tmp" || strings.HasPrefix(p, "/tmp/") {
		return filepath.Join(os.TempDir(), filepath.FromSlash(strings.TrimPrefix(p, "/tmp")))
	}
	if len(p) >= 3 && p[0] == '/' && p[2] == '/' {
		if c := p[1]; c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' {
			return strings.ToUpper(string(c)) + ":" + strings.ReplaceAll(p[2:], "/", "\\")
		}
	}
	if vol := filepath.VolumeName(p); len(vol) == 2 && vol[1] == ':' && strings.Contains(p, "/") {
		return filepath.Clean(filepath.FromSlash(p))
	}
	return p
}

// officeResolveWritePath 把工具参数里的目标路径归一到绝对路径（WritePathResolver
// 与 App 方法同判据：先过 bash 方言翻译；相对=ResolveRelWithin，绝对=原样交
// WriteScopePolicy 校验）。
func officeResolveWritePath(raw string) (string, error) {
	raw = officeTranslateShellPath(strings.TrimSpace(raw))
	if raw == "" {
		return "", fmt.Errorf("缺少目标文件路径")
	}
	if filepath.IsAbs(raw) {
		return filepath.Clean(raw), nil
	}
	p, err := wspath.ResolveRelWithin(gaeaCwd(), raw)
	if err != nil {
		return "", fmt.Errorf("非法工作区相对路径: %s", raw)
	}
	return p, nil
}

// officeWritePathsFromArgs 通用 WritePathResolver 实现：取 args 中 path/output_path。
func officeWritePathsFromArgs(args json.RawMessage, keys ...string) ([]string, error) {
	var fields struct {
		Path       string `json:"path"`
		OutputPath string `json:"output_path"`
	}
	if len(args) > 0 {
		if err := json.Unmarshal(args, &fields); err != nil {
			return nil, fmt.Errorf("参数解析失败: %w", err)
		}
	}
	for _, k := range keys {
		raw := fields.Path
		if k == "output_path" {
			raw = fields.OutputPath
		}
		if strings.TrimSpace(raw) == "" {
			continue
		}
		p, err := officeResolveWritePath(raw)
		if err != nil {
			return nil, err
		}
		return []string{p}, nil
	}
	return nil, fmt.Errorf("缺少写路径参数（%s）", strings.Join(keys, "/"))
}

// ── office_generate：从零生成声明入口 ─────────────────────────────────────

type officeGenerateTool struct{ a *App }

func (t officeGenerateTool) Name() string        { return "office_generate" }
func (t officeGenerateTool) ReadOnly() bool      { return false }
func (t officeGenerateTool) Description() string { return officeGenerateDescription }

const officeGenerateDescription = "从零生成 Office 交付物（docx/pptx/xlsx/md/pdf）：受控 Markdown 经模板链排版落盘。" +
	"output_path 为必填声明写路径（工作区相对路径，落点与声明逐字节一致）；生成后自动登记证据卡（可复核/回滚）。" +
	"编辑既有文档请用 docx_apply/pptx_apply/xlsx_apply，不要用本工具覆盖。"

func (t officeGenerateTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["markdown","format","output_path"],
  "properties":{
    "markdown":{"type":"string","description":"受控 Markdown 全文（# 标题/段落/表格/图片引用）。图片写独立成行的 ![题注](路径)：绝对路径，或相对路径（按输出 docx 同目录、工作区根依次解析，与 output_path 同口径）；图下另起一行写「图 1-1 题注」即生成带编号的题注。图片找不到整单拒绝导出"},
    "format":{"type":"string","enum":["docx","pptx","xlsx","md","pdf"],"description":"交付格式"},
    "output_path":{"type":"string","description":"声明写路径（工作区相对路径，如 报告/季度总结.docx）；扩展名须与 format 一致"},
    "title":{"type":"string","description":"文档标题（缺省取 Markdown 首个标题）"},
    "template":{"type":"string","description":"docx 模板：内置名 通用|公文|报告|合同|标书（缺省 通用；标书=宋体正文/黑体黑标题/章另起页/页眉下框线中文标书口径，封面五要素 subtitle/author/bid_copy/bid_date 可传），或登记格式模板名（工作区 .gaea/templates/docx/<名>.json 优先，其次技能 format_templates/）"},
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

func (t officeGenerateTool) WritePaths(args json.RawMessage) ([]string, error) {
	return officeWritePathsFromArgs(args, "output_path")
}

func (t officeGenerateTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in ExportDeliverableInput
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("office_generate 参数解析失败: %w", err)
	}
	if strings.TrimSpace(in.OutputPath) == "" {
		return "", fmt.Errorf("缺少 output_path（声明写路径）：durable 交付物必须声明落点，不接受隐式 ExportsDir 命名")
	}
	in.Format = strings.ToLower(strings.TrimPrefix(in.Format, "."))
	// 内核另返回降级备注（工作区播种的 create_docx.py 是旧版时哪些能力没生效）：
	// 回执醒目位带出。旧实现走两返回值的门面把备注丢了——四个月里所有工作区都在
	// 跑旧脚本，回执却恒报一切正常（2026-12-03 实弹）。
	res, degrade, err := t.a.gaeaExportDeliverable(in)
	if err != nil {
		return "", err
	}
	// Journal 证据卡：新文件无基线快照（Verifier 通道 B 记 n/a=诚实缺省，不冒充
	// 通过）；声明路径与实际落点逐字节一致是本工具的验收线。
	appendOfficeEvidence("office_generate", res.Path,
		"从零生成（Markdown 模板链，无基线快照）",
		fmt.Sprintf("format=%s size=%d bytes；落点=%s", res.Format, res.Size, res.Path),
		"", "")
	receipt := fmt.Sprintf("已生成 %s：%s（%d bytes）。声明路径与实际落点一致；可用 doc_render 预览，交付面板可复核。", res.Format, res.Path, res.Size)
	if res.ImagesKnown {
		receipt += fmt.Sprintf("\n内嵌图片 %d 张（重开核验；原文图引有几处就应对上几处——图没进去会整单拒绝，不会有占位文本）。", res.Images)
	}
	if degrade != "" {
		receipt += "\n⚠ " + degrade
	}
	return receipt, nil
}

// ── office_batch：批量转 PDF 提交进持久任务中心（P4）────────────────────

// officeBatchTool 提交型工具：把批量文档转换作为持久任务交给任务调度器
// （断窗续跑/可取消/可重试/进度逐文件上报），提交即返回任务 id——不依赖单
// 回合存活，长批处理不占对话回合。声明纪律与 P1a 同口径：out_dir 必填
// （WritePathResolver 声明写路径=实际产物目录，DAG write_paths 可包含校验）。
type officeBatchTool struct{ a *App }

func (t officeBatchTool) Name() string        { return "office_batch" }
func (t officeBatchTool) ReadOnly() bool      { return false }
func (t officeBatchTool) Description() string { return officeBatchDescription }

const officeBatchDescription = "批量把工作区文档（docx/xlsx/pptx 等）转换为 PDF，作为持久后台任务提交：" +
	"提交即返回任务 id（任务中心可查进度/取消/重试，应用重启后续跑），不占用对话回合。" +
	"out_dir 为必填产物目录（工作区相对路径）；单批最多 200 个文件。逐文件失败不中断批次，" +
	"任务结果含逐文件 ok/fail 报告。"

func (t officeBatchTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["files","out_dir"],
  "properties":{
    "files":{"type":"array","items":{"type":"string"},"description":"待转换文件（工作区相对路径）"},
    "out_dir":{"type":"string","description":"产物目录（工作区相对路径，声明写路径）；产物名=原名.pdf"}
  }
}`)
}

func (t officeBatchTool) WritePaths(args json.RawMessage) ([]string, error) {
	var in struct {
		OutDir string `json:"out_dir"`
	}
	if len(args) > 0 {
		if err := json.Unmarshal(args, &in); err != nil {
			return nil, fmt.Errorf("参数解析失败: %w", err)
		}
	}
	if strings.TrimSpace(in.OutDir) == "" {
		return nil, fmt.Errorf("缺少 out_dir（声明写路径）：批量产物必须声明落点目录")
	}
	p, err := officeResolveWritePath(in.OutDir)
	if err != nil {
		return nil, err
	}
	return []string{p}, nil
}

func (t officeBatchTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Files  []string `json:"files"`
		OutDir string   `json:"out_dir"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("office_batch 参数解析失败: %w", err)
	}
	task, err := t.a.submitOfficeBatch(in.Files, in.OutDir)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("已提交批量转 PDF 任务 %s（%d 个文件 → %s）。进度/取消/重试见任务中心；应用重启后未完成任务自动续跑；结果含逐文件 ok/fail 报告。"+
		"拿到结果后：部分失败只把 fail 清单里的文件重新提交，已 ok 的不要重转（会覆盖同名 PDF）；整批失败先看第一条错误的根因（多为格式/应用问题），修好再重跑，不要逐个重试碰运气。",
		task.ID, len(in.Files), in.OutDir), nil
}

// ── 四类写：薄包装 App 绑定方法 ──────────────────────────────────────────

// officeDocxApplyTool docx_apply：修订制替换（w:del+w:ins）写入既有 docx。
//
// 2026-11-25 办公工具梳理二批 B4：docx_accept 并入——accept:true 走「接受全部
// 待处理修订」，此时不给 selected_text/replacement（两者成对、缺一即退回重填）。
// Journal 记录名仍分别是 docx_apply / docx_accept（通道 A 复核按记录名分派）。
type officeDocxApplyTool struct{ a *App }

func (t officeDocxApplyTool) Name() string        { return "docx_apply" }
func (t officeDocxApplyTool) ReadOnly() bool      { return false }
func (t officeDocxApplyTool) Description() string { return officeDocxApplyDescription }

const officeDocxApplyDescription = "对既有 .docx 应用修订制文字替换（选中文本→替换文本，Word 修订可见、可拒绝可接受）。" +
	"accept:true 则接受文档里全部待处理修订（清除修订标记的不可逆整理；仅接受——拒绝/单条挑选请让用户在界面操作）。" +
	"两种写法落盘前都自动做基线快照并登记证据卡，可在交付面板复核或一键回滚。只改文字内容，不动版式。"

func (t officeDocxApplyTool) Schema() json.RawMessage {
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

func (t officeDocxApplyTool) WritePaths(args json.RawMessage) ([]string, error) {
	return officeWritePathsFromArgs(args, "path")
}

func (t officeDocxApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path     string `json:"path"`
		Selected string `json:"selected_text"`
		// Replacement 用指针区分「没给」与「给了空串」——空串=修订制删除原文，
		// 是合法替换（并入前 schema 把它列为必填键，空值照常放行）。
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
		if _, err := t.a.GaeaDocxAcceptChanges(in.Path, true); err != nil {
			return "", err
		}
		return fmt.Sprintf("docx 修订已全部接受并清除标记：%s（证据卡已落账，可复核/回滚）。", in.Path), nil
	}
	if strings.TrimSpace(in.Selected) == "" || in.Replacement == nil {
		return "", fmt.Errorf("docx_apply: 替换文字须同时给 selected_text 与 replacement（原文须逐字存在；replacement 给空串=删除原文）；要接受全部待处理修订则传 accept:true")
	}
	if _, err := t.a.GaeaDocxApplyEdit(in.Path, in.Selected, *in.Replacement); err != nil {
		return "", err
	}
	return fmt.Sprintf("docx 修订已写入 %s（修订制写入，证据卡已落账，可复核/回滚）。", in.Path), nil
}

// officePptxApplyTool pptx_apply：页码+目标文本→替换文本（run 级 rPr 原字节继承）。
type officePptxApplyTool struct{ a *App }

func (t officePptxApplyTool) Name() string        { return "pptx_apply" }
func (t officePptxApplyTool) ReadOnly() bool      { return false }
func (t officePptxApplyTool) Description() string { return officePptxApplyDescription }

const officePptxApplyDescription = "对既有 .pptx 指定页应用文字替换（页码+目标文本→替换文本，样式原样继承）。" +
	"落盘前自动基线快照并登记证据卡，可复核可回滚。"

func (t officePptxApplyTool) Schema() json.RawMessage {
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

func (t officePptxApplyTool) WritePaths(args json.RawMessage) ([]string, error) {
	return officeWritePathsFromArgs(args, "path")
}

func (t officePptxApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path        string `json:"path"`
		Slide       int    `json:"slide"`
		Target      string `json:"target"`
		Replacement string `json:"replacement"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("pptx_apply 参数解析失败: %w", err)
	}
	if _, err := t.a.GaeaPptxApplyEdit(in.Path, in.Slide, in.Target, in.Replacement); err != nil {
		return "", err
	}
	return fmt.Sprintf("pptx 第 %d 页替换已写入 %s（证据卡已落账，可复核/回滚）。", in.Slide, in.Path), nil
}

// officeXlsxApplyTool xlsx_apply：应用操作集 JSON（set 公式/值、find/replace 等，
// 与 UI Plan→Apply 同一 ops 契约），应用后自动公式重算。
type officeXlsxApplyTool struct{ a *App }

func (t officeXlsxApplyTool) Name() string        { return "xlsx_apply" }
func (t officeXlsxApplyTool) ReadOnly() bool      { return false }
func (t officeXlsxApplyTool) Description() string { return officeXlsxApplyDescription }

const officeXlsxApplyDescription = "对既有 .xlsx 应用操作集（JSON 数组，与界面 Plan→Apply 同一契约）。" +
	"ops 类型：set_value/set_formula/fill_range/transform/replace/split_column/clean（清洗：trim/upper/lower/删除字样/去空格/取值改名/转数字转日期）、" +
	"set_style/merge_cells/unmerge_cells/set_col_width、" +
	"fill_blanks（填充空值：固定值/above 向上填充/mean/median/mode）、remove_duplicates（按列去重保留首条）、" +
	"delete_rows（blank 删空行/where 条件删行/row 指定行）、insert_rows/insert_columns/delete_columns、" +
	"sort（多键排序）、add_column（数据区右侧或 after 后加列：逐行公式或固定值）、copy_range（跨表复制值）、" +
	"clear_where（条件清格：range 内条件列为空的行，连公式清）、" +
	"clone_rows（块克隆：把 row 起 blockRows 行克隆 count 份接在块后，值 / 公式 / 样式 / 行高 / 大纲级别一并带过去，公式相对行随副本平移；parentRow=汇总本块的父行时，父行公式里引用本块的加项按副本续上。样表加定额块、加组用它，不要为此写脚本整簿重生成）。" +
	"应用后自动公式重算，落盘前基线快照+证据卡，可复核可回滚。" +
	"复杂改动先用 xlsx_profile 看列概况，再规划操作集整体应用，不要逐格散改。"

func (t officeXlsxApplyTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["path","ops_json"],
  "properties":{
    "path":{"type":"string","description":"目标 .xlsx 工作区相对路径"},
    "ops_json":{"type":"string","description":"操作集 JSON 数组，如 [{\"sheet\":\"Sheet1\",\"target\":\"B2\",\"type\":\"set_value\",\"value\":42}]；" +
      "支持 set_value/set_formula/fill_range/transform/replace/split_column/clean（remove/noSpaces/map/to）/set_style/merge_cells/unmerge_cells/set_col_width/" +
      "fill_blanks/remove_duplicates/delete_rows/insert_rows/insert_columns/delete_columns/sort/add_column/copy_range/clear_where/clone_rows（row/blockRows/count/parentRow；详见工具描述）。" +
      "别名 ops：直接传 JSON 数组或字符串都收（2026-12-09 反馈 fb1796284335379570100-2：只传 ops 曾被静默忽略报「操作集为空」）"}
  }
}`)
}

func (t officeXlsxApplyTool) WritePaths(args json.RawMessage) ([]string, error) {
	return officeWritePathsFromArgs(args, "path")
}

func (t officeXlsxApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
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
	res, err := t.a.GaeaXlsxApplyEdit(in.Path, opsJSON)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("xlsx 已应用 %d 个操作：%s（%s；证据卡已落账，可复核/回滚。）", res.Applied, in.Path, res.Summary), nil
}

var _ tool.Tool = officeGenerateTool{}
var _ tool.Tool = officeDocxApplyTool{}
var _ tool.Tool = officePptxApplyTool{}
var _ tool.Tool = officeXlsxApplyTool{}
var _ tool.WritePathResolver = officeGenerateTool{}
var _ tool.WritePathResolver = officeDocxApplyTool{}
var _ tool.WritePathResolver = officePptxApplyTool{}
var _ tool.Tool = officeBatchTool{}
var _ tool.WritePathResolver = officeBatchTool{}
var _ tool.WritePathResolver = officeXlsxApplyTool{}
