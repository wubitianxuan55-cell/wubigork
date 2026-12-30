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

// xlsxApplyFieldTable 各 op 的字段速查（2026-12-27 四场工具自测 B1：此前只在
// 内核 Op 结构体注释里，模型靠试错）。字段名与 xlsxedit.Op 的 json tag 逐字一致
// （TestXlsxApplyFieldTableMatchesOpTags 钉住）。每条 op 都要 type 与 sheet。
const xlsxApplyFieldTable = "字段速查（每条 op 都带 type+sheet，缺 sheet=第一张表）：" +
	"set_value{target,value}；set_formula{target,formula}；" +
	"fill_range{range,value}=区域填同一值；transform{range,formula}=单列逐行公式，行引用自动平移；" +
	"replace{range,find,replace}；split_column{col,sep,newCols[,headers]}；" +
	"clean{range,to:number|date|text[,remove[],noSpaces,map{旧:新}]}；" +
	"set_style{target 或 range,style{bold,italic,underline,fontSize,fontColor,fill,numFmt,align,wrap}}（没给的字段不改）；" +
	"merge_cells / unmerge_cells{range}；set_col_width{col,width}；" +
	"fill_blanks{range 或 col,with:值|above|mean|median|mode}；remove_duplicates{columns[]}；" +
	"delete_rows：where{col,is:blank|=|<>|>|<|>=|<=|contains|text,value} 条件删，或 blank:true 删空行，或 row+count 删指定行；" +
	"insert_rows{row,count}；insert_columns / delete_columns{col,count}；" +
	"sort{range,by:[{column,order:asc|desc}]}；add_column{header,formula 或 value[,after,numberFormat]}；" +
	"copy_range{range,to:表!A1[,values:true 取显示值——须先重算]}；" +
	"clear_where{range,where{col}}=条件列为空的行连公式清；" +
	"clone_rows{row,blockRows,count[,parentRow,shiftSheets]}；set_row_outline{row,count,level:1~7,hidden}；" +
	"copy_row_style{srcRow,range[,copyHeight,copyOutline]}；set_print_area / set_auto_filter{range 或 auto}；" +
	"set_data_validation{range,list[]} 或 {range,numType:decimal|whole,numMin,numMax}；" +
	"set_row_height{row,count,height}；set_sheet_props{summaryBelow}。"

// Description V4 文案 + V5 修订（2026-12-27 B1：重算改显式、上限 200、ops_file、字段表）。
func (t *XlsxApplyTool) Description() string {
	return "对既有 .xlsx 应用操作集（JSON 数组，与界面 Plan→Apply 同一契约）。" +
		"ops 类型：set_value/set_formula/fill_range/transform/replace/split_column/clean（清洗：trim/upper/lower/删除字样/去空格/取值改名/转数字转日期）、" +
		"set_style/merge_cells/unmerge_cells/set_col_width、" +
		"fill_blanks（填充空值：固定值/above 向上填充/mean/median/mode）、remove_duplicates（按列去重保留首条）、" +
		"delete_rows（blank 删空行/where 条件删行/row 指定行）、insert_rows/insert_columns/delete_columns、" +
		"sort（多键排序）、add_column（数据区右侧或 after 后加列：逐行公式或固定值）、copy_range（跨表复制值）、" +
		"clear_where（条件清格：range 内条件列为空的行，连公式清）、" +
		"set_row_outline（行折叠分级：row 起 count 行设大纲级别 level（1~7），hidden=true 同时收起、false 展开——分级折叠用这个，不要整簿脚本重写工作簿）、" +
		"clone_rows（块克隆：把 row 起 blockRows 行克隆 count 份接在块后，值 / 公式 / 样式 / 行高 / 大纲级别一并带过去，公式相对行随副本平移；parentRow=汇总本块的父行时，父行公式里引用本块的加项按副本续上。样表加定额块、加组用它，不要为此写脚本整簿重生成）、" +
		"copy_row_style（版式原语·原型刷样式：把第 srcRow 行的样式逐列刷到 range 行区间，可 copyHeight/copyOutline 连行高与大纲级别一起刷——批量修复清单/定额/明细三色规范、边框、数字格式用这个，严禁 openpyxl 整簿 load→save 刷样式）、" +
		"set_print_area（版式原语：设置打印区域，range=\"auto\" 按实际内容范围整段设——模板扩行后打印区停在旧行数用它修）、" +
		"set_auto_filter（版式原语：设置自动筛选范围，range=\"auto\" 同上）、" +
		"set_data_validation（版式原语：追加数据校验——list 下拉选项或 numType(decimal|whole)+numMin+numMax 数值区间；追加式，旧校验仍在原范围，扩行后「校验只到旧行数」= 同规则对新区间再加一条）、" +
		"set_row_height（版式原语：row 起 count 行设行高 height 磅）、" +
		"set_sheet_props（版式原语：summaryBelow 设折叠方向——三级树样表用 false，汇总行在明细上方）。" +
		"**重算默认不做**（2026-12-27 起）：只改版式时公式缓存值不受影响；改了内容（值/公式/插删行列）时依赖公式的缓存值要等重算才刷新，回执会提示——读值 / 对账 / 交付前跑 xlsx_recalc，或本次带 recalc:true 当场重算（每次重算要拉 LibreOffice，1 MB 的簿约 20 秒，所以不再每次隐式跑）。" +
		"落盘前基线快照+证据卡，可复核可回滚。" +
		"单次最多 200 条；操作集条数多或由脚本生成时写成 JSON 数组文件给 ops_file（与 ops_json / ops 二选一）。" +
		"复杂改动先规划操作集整体应用，不要逐格散改。" +
		"path 支持工作区相对路径或绝对路径（建议绝对路径）。" +
		xlsxApplyFieldTable
}

// Schema 入参 JSON Schema（V4 内容 + V5 的 recalc / ops_file）。required 只留
// path：操作集三选一（ops_json / ops / ops_file），给没给在代码里判。
func (t *XlsxApplyTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["path"],
  "properties":{
    "path":{"type":"string","description":"目标 .xlsx 路径（工作区相对或绝对路径，建议绝对路径）"},
    "ops_json":{"type":"string","description":"操作集 JSON 数组，如 [{\"sheet\":\"Sheet1\",\"target\":\"B2\",\"type\":\"set_value\",\"value\":42}]；支持 set_value/set_formula/fill_range/transform/replace/split_column/clean（remove/noSpaces/map/to）/set_style/merge_cells/unmerge_cells/set_col_width/fill_blanks/remove_duplicates/delete_rows/insert_rows/insert_columns/delete_columns/sort/add_column/copy_range/clear_where/clone_rows（row/blockRows/count/parentRow）/set_row_outline（row/count/level/hidden）/copy_row_style（srcRow/range/copyHeight/copyOutline）/set_print_area/set_auto_filter/set_data_validation（list 或 numType+numMin+numMax）/set_row_height/set_sheet_props（summaryBelow；字段速查见工具描述）。单次最多 200 条。别名 ops：直接传 JSON 数组或字符串都收（2026-12-09 反馈 fb1796284335379570100-2：只传 ops 曾被静默忽略报「操作集为空」）"},
    "ops_file":{"type":"string","description":"操作集 JSON 文件路径（内容=JSON 数组，同 ops_json 契约）——条数多或由脚本生成时用它，不要自己转录；与 ops_json / ops 二选一"},
    "recalc":{"type":"boolean","description":"true=应用后当场用 LibreOffice 重算全部公式并刷新缓存值（较慢，1 MB 的簿约 20 秒）。默认 false：不重算，回执提示依赖公式的缓存值待刷新，需要读值时另跑 xlsx_recalc"}
  }
}`)
}

// Execute 与 V4 逐字一致的部分照旧；V5 修订（2026-12-27 B1）：操作集多了 ops_file
// 来源（与 ops_json / ops 二选一）、recalc 显式开关、回执带耗时。
// V5 口径：本工具直接执行（文件操作可恢复——基线快照+证据卡先于落盘），
// 不设 confirm 拒写。
func (t *XlsxApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path    string          `json:"path"`
		OpsJSON json.RawMessage `json:"ops_json"`
		Ops     json.RawMessage `json:"ops"`
		OpsFile string          `json:"ops_file"`
		Recalc  bool            `json:"recalc"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("xlsx_apply 参数解析失败: %w", err)
	}
	// 操作集三来源：ops_json（字符串或数组都收）> ops（2026-12-09 别名）> ops_file。
	// ops_json 写成数组是模型的自然写法，此前报一行反序列化错误（2026-12-27 B1 钉出）。
	opsJSON := opsRawToString(in.OpsJSON, in.Ops)
	if strings.TrimSpace(in.OpsFile) != "" {
		if strings.TrimSpace(opsJSON) != "" {
			return "", fmt.Errorf("ops_file 与 ops_json / ops 只给一个（两处都给了操作集，不知该用哪份）")
		}
		loaded, err := t.loadOpsFile(in.OpsFile)
		if err != nil {
			return "", err
		}
		opsJSON = loaded
	}
	start := time.Now()
	res, err := t.applyEdit(in.Path, opsJSON, in.Recalc)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("xlsx 已应用 %d 个操作：%s（%s）%s（耗时 %d ms）", res.Applied, in.Path, res.Summary, res.EvidenceNote, time.Since(start).Milliseconds()), nil
}

// maxOpsFileBytes ops_file 的大小上限（200 条 op 的 JSON 远小于此；防误传整簿导出）。
const maxOpsFileBytes = 8 << 20

// opsRawToString 把 ops_json / ops 两个来源归成操作集文本：依次取第一个非空的，
// JSON 字符串取其内容、JSON 数组原样用（ops 直接是数组——2026-12-09 反馈
// fb1796284335379570100-2 / fb1796124251929778900-2：只传 ops 曾被未知键静默忽略、
// 误报「操作集为空」）。
func opsRawToString(cands ...json.RawMessage) string {
	for _, c := range cands {
		if len(strings.TrimSpace(string(c))) == 0 {
			continue
		}
		var s string
		if json.Unmarshal(c, &s) == nil {
			return s // 传成了 JSON 字符串
		}
		return string(c) // 直接是 JSON 数组
	}
	return ""
}

// loadOpsFile 读 ops_file（JSON 数组文件）——条数多或由脚本生成时用，不让模型
// 转录。只做形状预检（是 JSON 数组），逐条契约仍由 applyEdit 判。
func (t *XlsxApplyTool) loadOpsFile(raw string) (string, error) {
	rel := strings.TrimSpace(raw)
	if rel == "" {
		return "", fmt.Errorf("ops_file 为空")
	}
	path, perr := resolvePath(t.workRoot, rel)
	if perr != nil {
		return "", fmt.Errorf("非法 ops_file 路径: %s", rel)
	}
	fi, err := os.Stat(path)
	if err != nil {
		return "", fmt.Errorf("ops_file 读不到：%s%s", rel, bootResolveNote(t.workRoot, rel))
	}
	if fi.Size() > maxOpsFileBytes {
		return "", fmt.Errorf("ops_file 过大（%d 字节，上限 %d 字节）——它应是操作集 JSON 数组，不是工作簿导出", fi.Size(), maxOpsFileBytes)
	}
	b, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("ops_file 读取失败：%w", err)
	}
	// 去 BOM：PowerShell / 记事本写出来的 UTF-8 文件常带（U+FEFF 不算空白，
	// TrimSpace 去不掉，不去会让「以 [ 开头」的形状预检误拒）。
	s := strings.TrimSpace(strings.TrimPrefix(string(b), "\uFEFF"))
	if !strings.HasPrefix(s, "[") {
		return "", fmt.Errorf("ops_file 内容应是 JSON 数组（以 [ 开头），%s 不是", rel)
	}
	return s, nil
}

// XlsxEditResult 单元格编辑结果（V4 同名结构；Preview 字段不迁——MCP 口不消费预览）。
type XlsxEditResult struct {
	Summary string
	Applied int
	// EvidenceNote 证据卡回执（落账成功=可按记录回滚；失败=如实说明基线快照位置）。
	EvidenceNote string
}

// applyEdit = V4 GaeaXlsxApplyEdit（逐字移植；路径解析换 resolvePath）。
// recalc：true=落盘后当场 LibreOffice 重算（V4 的隐式行为，2026-12-27 起改显式）；
// false=不重算，回执按「本次改没改值」如实提示（xlsxNoRecalcNote）。
func (t *XlsxApplyTool) applyEdit(rel, opsJSON string, recalc bool) (XlsxEditResult, error) {
	if rel == "" {
		return XlsxEditResult{}, fmt.Errorf("缺少文件路径")
	}
	path, perr := resolvePath(t.workRoot, rel)
	if perr != nil {
		return XlsxEditResult{}, fmt.Errorf("非法工作区相对路径: %s", rel)
	}
	if _, err := os.Stat(path); err != nil {
		return XlsxEditResult{}, fmt.Errorf("文件不存在：%s%s", rel, bootResolveNote(t.workRoot, rel))
	}
	if strings.TrimSpace(opsJSON) == "" {
		return XlsxEditResult{}, fmt.Errorf("操作集为空，请重新规划（顶层参数 ops_json：JSON 数组的字符串形态；传 ops 或 ops_file 也可以）")
	}
	var ops []xlsxedit.Op
	if uerr := json.Unmarshal([]byte(opsJSON), &ops); uerr != nil || len(ops) == 0 {
		detail := "0 条操作"
		if uerr != nil {
			detail = uerr.Error()
		}
		return XlsxEditResult{}, fmt.Errorf("操作集无效，请重新规划（每个 op 需要 type+sheet 等，契约见工具描述；解析=%s）", detail)
	}

	// 应用前整文件基线快照（回滚原料）。快照写不出来就不动文件——本工具不设
	// confirm 闸的前提正是「落盘前有基线、可回滚」。
	baseline, berr := fileBaseline(t.workRoot, path)
	if berr != nil {
		return XlsxEditResult{}, berr
	}
	summary, err := xlsxedit.ApplyOps(path, ops)
	if err != nil {
		return XlsxEditResult{}, err
	}
	// 逐条摘要封顶（fbmy9b5jh2-0）：长文本批量写备注时逐 op 全文回显曾把单次
	// 回执顶到 15–25KB。每条截 160 字留尾注；完整值在文件里，操作载荷本就随
	// 证据卡的 Before 全量留存。
	for i, s := range summary {
		if r := []rune(s); len(r) > 160 {
			summary[i] = string(r[:160]) + "…（长，完整值以文件为准）"
		}
	}
	// 证据链：xlsx 应用后记录证据卡（Before=操作载荷，After=绝对路径+改后文件哈希；
	// 回滚按基线快照整份盖回，守卫比对文件哈希）。
	// recalc=true 时备注里的重算会再写一次文件：证据卡的「改后哈希」必须取最终
	// 内容，所以先出备注再落卡。
	var note string
	if recalc {
		note = xlsxAfterEditNotes(path)
	} else {
		note = xlsxNoRecalcNote(path, ops)
	}
	evidenceNote := t.appendApplyEvidence(rel, path, ops, summary, baseline)
	return XlsxEditResult{
		Summary:      strings.Join(summary, "；") + note,
		Applied:      len(ops),
		EvidenceNote: evidenceNote,
	}, nil
}

// appendApplyEvidence 把一次 xlsx 应用写入证据卡，返回回执一句。Before/After 都
// 必须是合法 JSON——RawMessage 不是 JSON 时整张卡序列化失败。
func (t *XlsxApplyTool) appendApplyEvidence(rel, path string, ops []xlsxedit.Op, summary []string, baseline string) string {
	if t.rec == nil {
		return ""
	}
	var before strings.Builder
	for _, op := range ops {
		fmt.Fprintf(&before, "%s!%s %s=%v", op.Sheet, op.Target, op.Type, op.Value)
		if op.Find != "" || op.Replace != "" {
			fmt.Fprintf(&before, " find=%q replace=%q", op.Find, op.Replace)
		}
		before.WriteString("; ")
	}
	// opsJson 随卡落盘。截断会把 JSON 切坏——超限干脆不落（空对象）。
	opsJSON := json.RawMessage(`{}`)
	if b, err := json.Marshal(ops); err == nil && len(b) <= evidence.SummaryLimit {
		opsJSON = b
	}
	after := fileEditAfter{Path: path, FileHash: evidence.FileHash(path), Applied: len(ops), Summary: summary}
	id, err := t.rec.Write(evidence.Record{
		Tool: "xlsx_apply", Action: "apply", Target: rel,
		Before: opsJSON, BeforeHash: evidence.Hash(before.String()),
		AfterHash: evidence.Hash(after), After: mustJSON(after), BaselineFile: baseline,
	})
	if err != nil {
		return fmt.Sprintf("（证据卡落账失败：%v——基线快照在 %s，可手工盖回）", err, baseline)
	}
	return fmt.Sprintf("（证据卡 %s 已落账：在造价会话里 cost_library action=rollback 可按记录回滚）", id)
}
