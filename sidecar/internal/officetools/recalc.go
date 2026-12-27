// recalc.go — xlsx_recalc（LibreOffice 公式重算）的旁车移植。
//
// V4 源：internal/app/xlsx_recalc_tool.go（2026-12-12 版）逐字移植；路径解析换
// resolvePath（绝对直通/相对锚 workRoot）；预览不迁（MCP 口不消费）。
// 引擎=internal/xlsxedit.Recalc（内嵌 recalc.py 驱动本机 LibreOffice 无头重算），
// 依赖本机 python + LibreOffice，缺一则报 ErrRecalcUnavailable 如实说明。
package officetools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/xlsxedit"
)

// XlsxRecalcTool xlsx_recalc 写面工具（重算改写公式缓存值，公式本身不动）。
type XlsxRecalcTool struct {
	workRoot string
	rec      *evidence.Recorder
}

// NewXlsxRecalcTool 构造（rec=证据卡记录器；重算原地重写工作簿，先落基线再动文件）。
func NewXlsxRecalcTool(workRoot string, rec *evidence.Recorder) *XlsxRecalcTool {
	return &XlsxRecalcTool{workRoot: workRoot, rec: rec}
}

// Name 工具名（MCP 全名 mcp__gaea-cost__xlsx_recalc）。
func (t *XlsxRecalcTool) Name() string { return "xlsx_recalc" }

// Description 与 V4 逐字一致。
func (t *XlsxRecalcTool) Description() string {
	return "用 LibreOffice 重算 .xlsx 里全部公式并写回缓存值（公式本身不改，刷新的是结果缓存）。" +
		"openpyxl/excelize 生成的公式没有缓存值（Excel/WPS 打开时才显示结果），交付前必须重算。" +
		"回执直接附审计结果（公式错误值/自引用/未重算），写明是否达到交付门，不必紧接着再调 xlsx_audit；" +
		"并带重算前后的结构对账（定义名及其表级归属、数据验证、条件格式、合并格是否被 LibreOffice 转存改掉）；" +
		"重算后又改了文件、或只复核不改文件时才用 xlsx_audit。依赖本机 LibreOffice——未安装时报错如实说明。"
}

// Schema 入参 JSON Schema（V4 逐字 + 路径口径）。
func (t *XlsxRecalcTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["path"],
  "properties":{
    "path":{"type":"string","description":"目标 .xlsx 路径（工作区相对或绝对路径，建议绝对路径）"}
  }
}`)
}

// Execute 与 V4 逐字一致（路径解析换 resolvePath；重算前结构体检保留）。
func (t *XlsxRecalcTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path string `json:"path"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("xlsx_recalc 参数解析失败: %w", err)
	}
	if strings.TrimSpace(in.Path) == "" {
		return "", fmt.Errorf("缺少参数 path（目标 .xlsx 路径）")
	}
	path, perr := resolvePath(t.workRoot, in.Path)
	if perr != nil {
		return "", fmt.Errorf("非法路径: %s", in.Path)
	}
	if !xlsxedit.AuditFileExists(path) {
		return "", fmt.Errorf("文件不存在：%s%s", in.Path, bootResolveNote(t.workRoot, in.Path))
	}
	// 占用预检（V5 修订 2026-12-16 025A 实测）：目标文件被 Excel/WPS 打开时，
	// LibreOffice 拿不到写锁会挂满整个超时窗才报「超时」，根因被掩盖。锁文件
	// 命中就直接报占用，不进重算。
	if lock := xlsxLockHint(path); lock != "" {
		return "", fmt.Errorf("公式重算未执行：目标文件正被 Excel/WPS 占用（检测到锁文件 %s）——请用户关闭该文件后重试；要在用户开着的窗口里改走 COM 实时档（office_open/office_edit/office_save）", lock)
	}
	// 不是 Excel 工作簿（docx / pptx、坏 zip）在落基线、拉 LibreOffice 之前就拒：
	// 此前 docx 能一路走到 LibreOffice，空转 60 秒超时 + 自动重试一次，再被报成
	// 「文件被占用」（2026-12-27 造价场自测 fbmy5gvygq-0）。
	if err := xlsxedit.CheckWorkbook(path); err != nil {
		return "", recalcNotWorkbookNote(err)
	}
	// 重算前后的结构对账（2026-11-27 AI 反馈 #7）：LibreOffice 转存会重写整包 XML，
	// 可能剥掉定义名的工作表级归属、丢数据有效性——前后各体检一次，变了就点名。
	before, berr := xlsxedit.Inspect(path)
	// 原地重写工作簿前先落整文件基线（回滚原料）：LibreOffice 转存会重写整包
	// XML，可能带走打印标题/数据验证——没有基线这些丢失不可恢复。快照写不出来就不重算。
	baseline, serr := fileBaseline(t.workRoot, path)
	if serr != nil {
		return "", serr
	}
	rep, err := xlsxedit.Recalc(path)
	if err != nil {
		switch {
		case errors.Is(err, xlsxedit.ErrRecalcNotWorkbook):
			return "", recalcNotWorkbookNote(err)
		case errors.Is(err, xlsxedit.ErrRecalcRead):
			return "", fmt.Errorf("读取重算结果失败（瞬时读取错误，已自动重试 1 次仍失败）：%v——"+
				"这是文件读取环节的问题，不是公式问题，不要去 xlsx_audit 找单元格；文件多半没坏，原样再调一次 xlsx_recalc", err)
		case errors.Is(err, xlsxedit.ErrRecalcUnavailable):
			m := fmt.Errorf("公式重算不可用：%v（需要本机 python+openpyxl 与 LibreOffice）。"+
				"重算没做成，文件里的公式缓存值就没刷新——不要声称「公式已计算/结果已校验」，如实告知用户本机缺重算环境；"+
				"确实需要结果数值时，用 excelize CalcCellValue 类思路在脚本里逐格算并明确标注「脚本估算值，非重算缓存」", err)
			// V5 修订（2026-12-16 025A 实测）：超时的两大根因是文件被占用与
			// LibreOffice 卡死——锁文件命中就点名占用；大表/慢机可用
			// GAEA_RECALC_TIMEOUT（xlsxedit 侧）放宽。
			if strings.Contains(err.Error(), "timed out") {
				m = fmt.Errorf("%w。超时多半是文件被 Excel/WPS 占用（关闭该文件后重试）或 LibreOffice 卡死；大表可设环境变量 GAEA_RECALC_TIMEOUT 放宽（秒，10~600）", m)
				if lock := xlsxLockHint(path); lock != "" {
					m = fmt.Errorf("%w；已检测到锁文件 %s——就是它占着", m, lock)
				}
			}
			return "", m
		default:
			return "", fmt.Errorf("公式重算失败：%v——不要声称重算完成；用 xlsx_audit 看具体单元格后修复再试", err)
		}
	}
	// 重算已成功落盘：随后的审计只是给回执附证据，跑不成也不把这次调用
	// 判成失败（文件确实重算过了），只在回执里如实说明并指向 xlsx_audit。
	audit, auditErr := xlsxedit.Audit(path)
	after, aerr := xlsxedit.Inspect(path)
	return formatRecalcReceipt(rep, audit, auditErr) + recalcStructureNote(before, berr, after, aerr) + t.appendRecalcEvidence(in.Path, path, baseline), nil
}

// recalcNotWorkbookNote 「不是工作簿」的两类话术：坏 zip（文件可能没写完整）与
// 传错了文件（docx / pptx 这类合法 zip 但不是 Excel 工作簿）——后者与「文件被
// 占用」无关，别把人引去排查占用。
func recalcNotWorkbookNote(err error) error {
	if errors.Is(err, xlsxedit.ErrRecalcNotWorkbookFile) {
		return fmt.Errorf("xlsx_recalc 只重算 Excel 工作簿（.xlsx / .xlsm），这份不是——没做重算：%v。docx / pptx 要转 PDF 走 office_batch 或 doc_render", err)
	}
	return fmt.Errorf("文件不是能打开的 .xlsx（zip 结构坏了），重算没做：%v——先核实文件是否写完整，不要去 xlsx_audit 找单元格", err)
}

// appendRecalcEvidence 重算成功后落证据卡，返回回执一句（无记录器或落账失败如实说明）。
func (t *XlsxRecalcTool) appendRecalcEvidence(rel, path, baseline string) string {
	if t.rec == nil {
		return ""
	}
	after := fileEditAfter{Path: path, FileHash: evidence.FileHash(path)}
	id, err := t.rec.Write(evidence.Record{
		Tool: "xlsx_recalc", Action: "recalc", Target: rel,
		Before: json.RawMessage(`{}`), BeforeHash: "recalc",
		AfterHash: evidence.Hash(after), After: mustJSON(after), BaselineFile: baseline,
	})
	if err != nil {
		return fmt.Sprintf("\n（证据卡落账失败：%v——重算前基线快照在 %s，可手工盖回）", err, baseline)
	}
	return fmt.Sprintf("\n（证据卡 %s 已落账：重算前整文件基线已留，可在造价会话里 cost_library action=rollback 按记录回滚）", id)
}

// recalcStructureNote 重算前后的结构对账（纯函数，便于单测）：定义名及其工作表级
// 归属、数据验证、条件格式、合并格任一项变了就点名；都没变给一句确认；任一侧
// 体检没跑成就不下结论。
func recalcStructureNote(before xlsxedit.Health, berr error, after xlsxedit.Health, aerr error) string {
	if berr != nil || aerr != nil {
		return ""
	}
	diffs := xlsxedit.StructureDiff(before, after)
	if len(diffs) == 0 {
		return fmt.Sprintf("\n结构对账：定义名（表级 %d）、数据验证、条件格式、合并格重算前后一致。", after.SheetScopedNames)
	}
	return "\n⚠ 结构对账：重算（LibreOffice 转存）改写了结构——" + strings.Join(diffs, "；") +
		"。打印标题 / 打印区域 / 下拉校验可能失效：交付前在 Excel 或 WPS 里看一眼打印预览；介意的话改用不经 LibreOffice 的重算路径，或重算后把丢掉的定义名补回去。"
}

// formatRecalcReceipt 渲染重算回执：重算报告 + 交付门结论 + 审计段（纯函数，
// 便于单测）。结论同时看两头——LibreOffice 报的公式错误数，与重算后文件的
// 审计发现（错误值/自引用/未重算）；审计没跑成（auditErr 非 nil，此时 audit
// 是零值、不可信）时不下「已达交付门」的结论。
func formatRecalcReceipt(rep xlsxedit.RecalcReport, audit xlsxedit.AuditReport, auditErr error) string {
	var b strings.Builder
	fmt.Fprintf(&b, "重算完成：%d 个公式，%d 个错误", rep.TotalFormulas, rep.TotalErrors)
	if len(rep.ErrorSummary) > 0 {
		b.WriteString("（错误分布：")
		first := true
		for k, v := range rep.ErrorSummary {
			if !first {
				b.WriteString("，")
			}
			first = false
			fmt.Fprintf(&b, "%s=%v", k, v)
		}
		b.WriteString("）")
	}
	// 空串结果的公式（重算过、结果就是空）不进阻塞面：测算样表的未用槽位挂着
	// 取价公式，480 格空结果此前把交付门判成「未达」，回执又说「不算问题」
	// （2026-11-26 造价反馈三批，三场实测 414/278/114 条）。
	blocking, empties := 0, []xlsxedit.AuditFinding{}
	for _, f := range audit.Findings {
		if f.Kind == "empty_result" {
			empties = append(empties, f)
		} else {
			blocking++
		}
	}
	switch {
	case auditErr != nil:
		fmt.Fprintf(&b, "\n重算后的审计没跑成（%v）——确认前不要声称「结果已校验」，用 xlsx_audit 复核。", auditErr)
		if rep.TotalErrors > 0 {
			b.WriteString("\n有公式错误未达交付门：Err:522=循环引用，Err:508=括号/配对缺失，Err:507=除零；修复后再次重算。")
		}
	case rep.TotalErrors == 0 && len(audit.Findings) == 0:
		if audit.Truncated {
			fmt.Fprintf(&b, "\n重算报告零错误；表过大，重算后审计只扫描了前 %d 个单元格、未发现问题——全量复核用 xlsx_audit。", xlsxedit.AuditMaxCells)
		} else {
			b.WriteString("\n零错误，达到交付门（重算后审计：错误值/自引用/未重算均为零）。")
		}
	case rep.TotalErrors == 0 && blocking == 0:
		b.WriteString("\n零错误，达到交付门（重算后审计：错误值/自引用/未重算均为零）。")
		b.WriteString("\n" + emptyResultNote(empties))
	default:
		if n := countAuditKind(audit.Findings, "missing_cache"); n > 0 && n == len(audit.Findings) && rep.TotalErrors == 0 {
			// 没有错误值、没有自引用，只是公式没缓存值：多半是重算没生效（文件没被
			// LibreOffice 真正写过），也可能是公式结果本身就是空字符串——两种都不该
			// 按「公式写错了」去改（2026-11-26 宁丰反馈 #1）。
			fmt.Fprintf(&b, "\n未达交付门——%d 个公式重算后没有缓存值。先原样再调一次 xlsx_recalc（上一次重算可能没生效）；仍有则逐格核对，结果本应为空的公式不算问题。清单：\n", n)
		} else {
			b.WriteString("\n未达交付门——按下面审计结果修复后再次重算。重算后审计：\n")
		}
		b.WriteString(formatAuditFindings(audit, recalcAuditLimit))
	}
	return b.String()
}

// countAuditKind 数审计发现里某一类的条数。
func countAuditKind(findings []xlsxedit.AuditFinding, kind string) int {
	n := 0
	for _, f := range findings {
		if f.Kind == kind {
			n++
		}
	}
	return n
}

// recalcAuditLimit 是重算回执里审计发现的最多个数（全文清单用 xlsx_audit）。
const recalcAuditLimit = 20

// xlsxLockHint 找目标工作簿的 Office 锁文件（同目录 ~$…；V5 修订 2026-12-16）。
// Excel/WPS 打开文件时会生成；长文件名的锁文件会吃掉名称前两个字符
// （report2026.xlsx → ~$port2026.xlsx）。启发式：锁名去 ~$ 与扩展名后是文件名
// 主干的后缀或前缀。找不到返回空串。
func xlsxLockHint(path string) string {
	dir := filepath.Dir(path)
	stem := strings.ToLower(strings.TrimSuffix(filepath.Base(path), filepath.Ext(path)))
	ents, err := os.ReadDir(dir)
	if err != nil {
		return ""
	}
	for _, e := range ents {
		if e.IsDir() {
			continue
		}
		n := strings.ToLower(e.Name())
		if !strings.HasPrefix(n, "~$") {
			continue
		}
		lockStem := strings.TrimSuffix(strings.TrimPrefix(n, "~$"), filepath.Ext(n))
		if lockStem != "" && (strings.HasSuffix(stem, lockStem) || strings.HasPrefix(stem, lockStem)) {
			return filepath.Join(dir, e.Name())
		}
	}
	return ""
}
