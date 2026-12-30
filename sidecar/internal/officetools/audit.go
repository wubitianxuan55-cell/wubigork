// audit.go — xlsx_audit（交付前质量门禁，只读）的旁车移植。
//
// V4 源：internal/app/xlsx_audit_tool.go（2026-12-12 版）逐字移植；路径解析换
// resolvePath（绝对直通/相对锚 workRoot）。xlsxProfileResolvePath（V4 计量库
// profile 面的路径解析）同样落本文件的 resolvePath。
package officetools

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"gaea-sidecar/internal/xlsxedit"

	"github.com/xuri/excelize/v2"
)

// XlsxAuditTool xlsx_audit 只读工具。
type XlsxAuditTool struct {
	workRoot string
}

// NewXlsxAuditTool 构造。
func NewXlsxAuditTool(workRoot string) *XlsxAuditTool {
	return &XlsxAuditTool{workRoot: workRoot}
}

// Name 工具名（MCP 全名 mcp__gaea-cost__xlsx_audit）。
func (t *XlsxAuditTool) Name() string { return "xlsx_audit" }

// Description 与 V4 逐字一致（V5 追加结构与版面体检两句）。
func (t *XlsxAuditTool) Description() string {
	return "对既有 .xlsx 做交付前质量审计（只读，不改文件）：扫描公式错误值（#REF!/#DIV/0!/#VALUE!/#N/A/#NAME? 等）、" +
		"自引用循环（A→B→A 深循环由 xlsx_recalc 的 LibreOffice 重算链报）、有公式但未重算的单元格，外加打印版面的确定性检查。" +
		"回执第一行是健康体检：打开性（zip 与 XML 是否完好，坏了直接报打不开）、公式格里有多少没有缓存值、定义名（含表级归属）/ 数据验证 / 合并格等结构面。" +
		"V5 追加结构体检：认出三级树测算样表就查序号连续性（清单 n / 定额 n.b / 明细 n.b.k）、大纲级别×行型、行型内样式与原型行（三色规范）、折叠初始态——openpyxl 批量脚本弄坏的非公式面公式零错误也查得出来。" +
		"V5 追加版面深检：打印区域/筛选/数据校验覆盖实际内容范围、合并格压数据区、wrap 长文本行高不足、数字格式把 (0,1) 小数显示成 0（#,##0 显示 0.05 的坑）。" +
		"交付纪律：公式错误必须为零——xlsx_recalc 的回执已附同款审计，重算后零错误即达结构门，不必紧接着重复调用（结构门不含内容核对：静态数值表/扫描转表交付前加 checks=[arithmetic] 做算理对账）；" +
		"重算后又改过文件、或要复核不是自己重算的文件时用本工具。" +
		"生成公式表时公式优先，不要用脚本算完把数值硬编码进单元格。"
}

// Schema 入参 JSON Schema（V4 逐字 + 路径口径）。
func (t *XlsxAuditTool) Schema() json.RawMessage {
	return json.RawMessage(`{
  "type":"object",
  "required":["path"],
  "properties":{
  "path":{"type":"string","description":"目标 .xlsx 路径（工作区相对或绝对路径，建议绝对路径）"},
  "limit":{"type":"integer","description":"最多展示多少条发现（缺省 40，超出部分给计数）"},
  "checks":{"type":"array","items":{"type":"string","enum":["arithmetic"]},"description":"可选追加检查：arithmetic=内容算理门——对「合计/小计/总计」行做纵向加减对账（上方数据块同列求和 vs 合计格，差 >0.01 点名列与差值）；不选时只做结构与公式门（静态数值簿的「零错误」不含内容核对）"}
  }
}`)
}

// Execute 与 V4 逐字一致（路径解析换 resolvePath；tool.WrapText 不迁——MCP 内容
// 本就是纯文本，包装层去掉）。
func (t *XlsxAuditTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var in struct {
		Path   string   `json:"path"`
		Limit  int      `json:"limit"`
		Checks []string `json:"checks"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("xlsx_audit 参数解析失败: %w", err)
	}
	if strings.TrimSpace(in.Path) == "" {
		return "", fmt.Errorf("缺少参数 path（目标 .xlsx 路径）")
	}
	path, err := resolvePath(t.workRoot, in.Path)
	if err != nil {
		return "", err
	}
	if !xlsxedit.AuditFileExists(path) {
		return "", fmt.Errorf("文件不存在：%s%s", in.Path, bootResolveNote(t.workRoot, in.Path))
	}
	// 健康体检（2026-11-27 AI 反馈 #15③）：「打不开」类问题此前排障全靠手撕 zip/XML。
	// 先做打开性探测（zip 结构 + 工作簿/工作表 XML），坏了直接报，不去扫单元格。
	health, herr := xlsxedit.Inspect(path)
	if herr != nil {
		return "", fmt.Errorf("打不开：%v——Excel/WPS 多半也打不开；先核实文件是否写完整（是否被别的程序占着、脚本是否中途退出），不要去扫单元格", herr)
	}
	healthLine := "健康体检：可打开｜" + health.CacheLine() + "｜" + health.StructureLine()
	if health.NoCachedValue > 0 {
		healthLine += "——没重算，交付前 xlsx_recalc"
	}
	rep, err := xlsxedit.Audit(path)
	if err != nil {
		return "", err
	}
	head := xlsxFileFingerprint(path)
	layout, lerr := xlsxLayoutNotes(path)
	if lerr != nil {
		layout = nil // 版面检查失败不拦审计（诚实缺省，无版面段）
	}
	structure := xlsxStructureNotes(path)
	// 内容算理门（fbmy8pbgp0-0，白天裁决同意）：可选 checks=[arithmetic]——对
	// 「合计/小计/总计」行做纵向加减对账，算不平的列逐一点名。不选时不跑
	// （静态数值簿的「零错误」此前只覆盖结构与公式，内容正确性未覆盖——回执
	// 措辞已区分）。
	extra := ""
	for _, c := range in.Checks {
		if strings.EqualFold(strings.TrimSpace(c), "arithmetic") {
			extra = xlsxArithmeticCheck(path)
			break
		}
	}
	return head + healthLine + "\n" + formatAuditReport(rep, in.Limit) + strings.Join(structure, "") + strings.Join(layout, "") + extra, nil
}

// xlsxFileFingerprint 文件指纹（2026-11-21 造价门实测 5.1：同轮改文件后复检，
// 审计文本可能逐字节相同而被上层「结果同一性去重」折叠成 cached——指纹含
// size/mtime/sha16，文件一变指纹必变，新旧结果可分辨）。
func xlsxFileFingerprint(path string) string {
	fi, err := os.Stat(path)
	if err != nil {
		return ""
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return fmt.Sprintf("文件指纹：size=%d mtime=%s（sha 未读）\n", fi.Size(), fi.ModTime().Format("01-02 15:04:05"))
	}
	sum := sha256.Sum256(raw)
	return fmt.Sprintf("文件指纹：size=%d mtime=%s sha16=%x\n", fi.Size(), fi.ModTime().Format("01-02 15:04:05"), sum[:8])
}

// xlsxStructureNotes 三级树测算样表的结构体检段（V5 修订 2026-12-23 丰宁 2632
// 反馈 A1）：序号连续性 / 大纲级别×行型 / 三色规范原型比对 / 折叠初始态——
// openpyxl 批量脚本最常弄坏的非公式面，公式零错误照样不可交付。未认出三级树
// 的簿返回 nil（普通数据表不误报）。
func xlsxStructureNotes(path string) []string {
	reps, err := xlsxedit.StructureAudit(path)
	if err != nil || len(reps) == 0 {
		return nil
	}
	out := []string{"结构体检（三级树测算样表，确定性判据；修版式走 xlsx_apply 的 copy_row_style / set_row_outline / set_sheet_props，别用整簿脚本）:\n"}
	for _, rep := range reps {
		out = append(out, "  - "+rep.StructureSummaryLine()+"\n")
		// 按 Kind 汇总：总数 + 样例行。
		kinds := make([]string, 0, len(rep.KindTotals))
		for k := range rep.KindTotals {
			kinds = append(kinds, k)
		}
		sort.Strings(kinds)
		for _, kind := range kinds {
			label := xlsxedit.StructureKindLabel[kind]
			if label == "" {
				label = kind
			}
			lines := ""
			for _, fd := range rep.Findings {
				if fd.Kind == kind && fd.Row > 0 {
					if lines != "" {
						lines += "、"
					}
					lines += fmt.Sprintf("第%d行", fd.Row)
					if len(lines) > 80 {
						break
					}
				}
			}
			out = append(out, fmt.Sprintf("    ⚠ %s %d 处（样例行：%s）\n", label, rep.KindTotals[kind], lines))
		}
		if rep.NoOutline > 0 {
			out = append(out, fmt.Sprintf("    ℹ 行型行未设大纲级别 %d 行（如样式整行重刷过，大纲会丢——copy_row_style 带 copyOutline 补回）\n", rep.NoOutline))
		}
		if rep.Truncated {
			out = append(out, "    …发现超出样例上限，只列样例；全量核对以计数为准。\n")
		}
	}
	out = append(out, "  结构告警处理：序号断档/缺序号回表补；大纲错位与样式偏离用 copy_row_style(srcRow=原型行, copyOutline=true) 整段刷回；改完 xlsx_recalc 后重查。\n")
	return out
}

// xlsxLayoutNotes 打印版面确定性检查（2026-11-21 造价门实测 5.2：doc_render 出
// 图后问视觉模型「是否被截断/列宽是否合理」，整册纵向 A4 压成单列它照样秒回
// 「版式清晰规范」——版面问题用确定性判据：读 page_setup 与已用列数，长表纵向
// 且未按宽适应=必压扁；vision 只作参考）。
//
// V5 修订（2026-12-23 丰宁 2632 反馈 D1）：版面段从「方向+FitToWidth」扩成
// 五类——打印区/筛选/数据校验覆盖实际内容范围、合并格压数据区、wrap 长文本
// 行高不足、数字格式把小数显示成 0（#,##0 显示 0.05 的坑）、外加原有方向检查。
func xlsxLayoutNotes(path string) ([]string, error) {
	f, err := excelize.OpenFile(path)
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()
	var out []string
	out = append(out, "版面检查（确定性判据，非视觉判断）：\n")
	warned := 0
	for _, sheet := range f.GetSheetList() {
		ps, perr := f.GetPageLayout(sheet)
		if perr != nil {
			continue
		}
		// 2026-12-27 自测批 B5：已用列数从行数据里数出来，这份行数据深检照用——此前
		// GetCols 自己把整张表解析一遍，同一张表这里一共解析三遍（GetCols / GetRows /
		// GetRows 原始值），1 万公式格的簿版式段 4.4 秒，一大半花在 GetCols 上。
		rows, rerr := f.GetRows(sheet)
		if rerr != nil {
			continue
		}
		used := 0
		for _, r := range rows {
			if len(r) > used {
				used = len(r)
			}
		}
		orientation := ""
		if ps.Orientation != nil {
			orientation = *ps.Orientation
		}
		display := orientation
		if display == "" {
			display = "portrait(默认)"
		}
		fit := 0
		if ps.FitToWidth != nil {
			fit = *ps.FitToWidth
		}
		note := ""
		if used >= 10 && orientation != "landscape" && fit < 1 {
			note = " ⚠ 长表纵向且未按宽适应——打印/导出会被压成单列或截断，建议横向+FitToWidth=1"
			warned++
		}
		out = append(out, fmt.Sprintf("  - %s：%d 列，%s，FitToWidth=%d%s\n", sheet, used, display, fit, note))
		out = append(out, xlsxLayoutDeepChecksRows(f, sheet, rows)...)
	}
	if warned > 0 {
		out = append(out, fmt.Sprintf("  版面告警 %d 张表（⚠ 项修打印设置后重查；视觉模型看不出整体压扁，以此为准）\n", warned))
	} else {
		out = append(out, "  版面无告警（长表均横向或已按宽适应）。\n")
	}
	return out, nil
}

// layoutDeepCellCap 单表深检扫描的单元格上限（防超大表拖死回合）。
const layoutDeepCellCap = 6000

// xlsxLayoutDeepChecks 单表版面深检（V5 修订 2026-12-23 丰宁 2632 反馈 D1）：
// 打印区/筛选/数据校验覆盖实际内容范围（模板扩行后停在旧范围是本次实测主病）、
// 合并格压数据区、wrap 长文本行高不足、数字格式把小数显示成 0。全部确定性，
// 读取失败按无发现处理（体检不硬拦）。
func xlsxLayoutDeepChecks(f *excelize.File, sheet string) []string {
	rows, err := f.GetRows(sheet)
	if err != nil || len(rows) < 1 {
		return nil
	}
	return xlsxLayoutDeepChecksRows(f, sheet, rows)
}

// xlsxLayoutDeepChecksRows 深检正文；格式化值的行数据由调用方给（调用方手里已有
// 一份时省掉一次整表解析——2026-12-27 自测批 B5）。
func xlsxLayoutDeepChecksRows(f *excelize.File, sheet string, rows [][]string) []string {
	var out []string
	if len(rows) < 1 {
		return nil
	}
	// 吞小数与合并格两检要**存储值**：GetRows 默认回格式化值——存 0.05、格式
	// #,##0 的数值格读回来是 "0"，ParseFloat 后 n>0 不成立，主目标恒漏报；
	// 文本格 "0.05" 反而命中（2026-12-26 审计 A2）。另读一份 RawCellValue；
	// 读失败只降级这两检，行数/wrap（格式化值口径本就够用）照走。
	var rawRows [][]string
	if rr, rerr := f.GetRows(sheet, excelize.Options{RawCellValue: true}); rerr == nil {
		rawRows = rr
	}
	lastRow, width := len(rows), 0
	for _, r := range rows {
		if len(r) > width {
			width = len(r)
		}
	}
	// ① 覆盖面：打印区 / 筛选 / 数据校验只到旧行数。
	defined := f.GetDefinedName()
	if r1, c1, r2, c2, ok := definedNameDims(defined, sheet, "_xlnm.Print_Area"); ok {
		if r2 < lastRow || c2 < width {
			out = append(out, fmt.Sprintf("    ⚠ 打印区域到 %s 只覆盖 %d 行×%d 列，实际内容 %d 行×%d 列——模板扩行没跟随（xlsx_apply op=set_print_area, range=auto 修）\n", cellA1(r1, c1), r2, c2, lastRow, width))
		}
	}
	if _, _, r2, _, ok := definedNameDims(defined, sheet, "_xlnm._FilterDatabase"); ok {
		// 表尾合计/说明行不算「未覆盖内容」（fbmy8hiwir-0：筛选只包数据行是
		// 正确表设计，合计/说明留在筛选外）；筛选线之外出现多格实质数据的行
		// 才维持「扩行没跟随」告警。
		if r2 < lastRow && hasSubstantialRowsBeyond(rows, r2) {
			out = append(out, fmt.Sprintf("    ⚠ 筛选范围只覆盖到第 %d 行，实际内容 %d 行——扩行没跟随（xlsx_apply op=set_auto_filter, range=auto 修）\n", r2, lastRow))
		}
	}
	if dvs, err := f.GetDataValidations(sheet); err == nil {
		dvMax := 0
		for _, dv := range dvs {
			if dv == nil {
				continue
			}
			for _, seg := range strings.Fields(dv.Sqref) {
				if r2, _, ok := rangeEndDims(seg); ok && r2 > dvMax {
					dvMax = r2
				}
			}
		}
		if dvMax > 0 && dvMax < lastRow {
			out = append(out, fmt.Sprintf("    ⚠ 数据校验只到第 %d 行，实际内容 %d 行——扩行没跟随（同一规则 xlsx_apply op=set_data_validation 对新区间追加）\n", dvMax, lastRow))
		}
	}
	// ② 合并格压数据区（锚点格之外藏着非空值——打印/预览只显示锚点值）。
	// 取值走 rawRows（逐格存储值）：GetCellValue 对合并格内的格会映射回锚点格
	//（excelize「All cells' values will be the same in a merged range」）——
	// 锚点有值时整段合并格全被当「藏了内容」误报，A1 修复接线时一并换掉。
	// 合并范围取一次（不要值，两处都只用引用）给 ② 与下面的 wrap 行高检共用。
	merges, merr := f.GetMergeCells(sheet, true)
	if merr == nil && rawRows != nil {
		hidden := 0
		for i, mc := range merges {
			if i >= 60 {
				break
			}
			r1, c1, r2, c2, ok := axisDims(mc.GetStartAxis(), mc.GetEndAxis())
			if !ok || (r1 == r2 && c1 == c2) {
				continue
			}
			for r := r1; r <= r2; r++ {
				if r > len(rawRows) {
					break
				}
				for c := c1; c <= c2; c++ {
					if r == r1 && c == c1 {
						continue
					}
					if c > len(rawRows[r-1]) {
						continue
					}
					if v := strings.TrimSpace(rawRows[r-1][c-1]); v != "" {
						hidden++
						if hidden <= 3 {
							axis, _ := excelize.CoordinatesToCellName(c, r)
							out = append(out, fmt.Sprintf("    ⚠ 合并格 %s:%s 压住了有内容的格 %s（值「%s」不显示，打印与预览都看不见）\n", cellA1(r1, c1), cellA1(r2, c2), axis, clipRunes(v, 20)))
						}
						break
					}
				}
			}
		}
		if hidden > 3 {
			out = append(out, fmt.Sprintf("    ⚠ 合并格压数据共 %d 处（只列前 3）\n", hidden))
		}
	}
	// 合并格索引（锚点 → 范围），wrap 行高检按整段合并范围量可用宽 / 高。
	mergedAt := map[[2]int]mergedSpan{}
	for _, mc := range merges {
		if mc == nil {
			continue
		}
		if r1, c1, r2, c2, ok := axisDims(mc.GetStartAxis(), mc.GetEndAxis()); ok {
			mergedAt[[2]int{r1, c1}] = mergedSpan{c1: c1, c2: c2, r1: r1, r2: r2}
		}
	}
	// ③④ 单遍扫格：numFmt 把 (0,1) 小数显示成 0；wrap 长文本行高不足。
	scanned := 0
	zeroShown := 0
	wrapBad := 0
	for i, row := range rows {
		if i >= 500 || scanned >= layoutDeepCellCap {
			break
		}
		for j, v := range row {
			if j >= 20 || scanned >= layoutDeepCellCap {
				break
			}
			scanned++
			v = strings.TrimSpace(v)
			if v == "" {
				continue
			}
			axis, _ := excelize.CoordinatesToCellName(j+1, i+1)
			styleID, err := f.GetCellStyle(sheet, axis)
			if err != nil || styleID == 0 {
				continue
			}
			st, err := f.GetStyle(styleID)
			if err != nil || st == nil {
				continue
			}
			fmtStr := numFmtString(st)
			// 吞小数按存储值判，且只对数值/公式格判（2026-12-26 审计 A2）：
			// excelize 里 t 属性缺省=数值（GetCellType 回 CellTypeUnset）、显式
			// "n" 才是 CellTypeNumber——白名单这两类；文本格（SharedString/
			// InlineString）显示本就是存储原样，不做「会显示成 0」的断言。
			// 日期/时间格式的存储值本就是 (0,1) 序列数（h:mm、yyyy 一类），按
			// 格式串里的时分年日字母排除。
			if rawRows != nil && i < len(rawRows) && j < len(rawRows[i]) {
				if n, perr := strconv.ParseFloat(strings.TrimSpace(rawRows[i][j]), 64); perr == nil && n > 0 && n < 1 &&
					shownAsZero(f, sheet, axis, fmtStr) {
					zeroShown++
					if zeroShown <= 3 {
						out = append(out, fmt.Sprintf("    ⚠ %s 存 %.4g、格式 %q 会显示成 0——费率/小数格改带小数的格式（如 0.00%%）\n", axis, n, fmtStr))
					}
					continue
				}
			}
			if st.Alignment != nil && st.Alignment.WrapText {
				runes := 0
				for _, r := range v {
					if r > 0x2E7F { // CJK 及全角按 2 个显示位宽
						runes += 2
					} else {
						runes++
					}
				}
				scale, fontSize := wrapFontScale(f, st)
				cw := wrapCellWidth(f, sheet, j+1, mergedAt[[2]int{i + 1, j + 1}]) * scale
				capUnits := maxInt(int(cw), 1)
				if runes <= capUnits {
					continue
				}
				lines := (runes + capUnits - 1) / capUnits
				need := float64(lines) * fontSize * wrapLineHeightFactor
				if rh := wrapCellHeight(f, sheet, i+1, mergedAt[[2]int{i + 1, j + 1}]); rh > 0 && need > rh+1.2 && wrapBad < 4 {
					wrapBad++
					out = append(out, fmt.Sprintf("    ⚠ %s wrap 文本约 %d 行需行高 ≈%.0f，现行高 %.1f——打印叠字（xlsx_apply op=set_row_height 修）\n", axis, lines, need, rh))
				}
			}
		}
	}
	if zeroShown > 3 {
		out = append(out, fmt.Sprintf("    ⚠ 数字格式吞小数共 %d 格（只列前 3）\n", zeroShown))
	}
	return out
}

// mergedSpan 是一个合并范围（1 基行列号）；零值 = 该格不在合并范围里。
type mergedSpan struct{ c1, c2, r1, r2 int }

// wrap 行高检对合并范围的量法上限：整行 / 整列合并（A:XFD 一类）没有「可用宽」的
// 实际意义，超出上限按锚点单格量。
const (
	wrapMergeColCap = 64
	wrapMergeRowCap = 256
)

// wrapCellWidth 给出 wrap 格的可用宽（字符位）：合并格 = 各合并列宽之和，否则 = 所在
// 列宽；读不到或非正一律按 8.43（Excel 缺省列宽）。
// 2026-12-27 造价场工具自测 fbmy5fdqal-0：此前只拿锚点所在列量——封面说明行是 B:J
// 横向合并、B 列宽 11.5，83 个显示位被算成 8 行「需行高 ≈116」，内置样表原样过审
// 就带 4 条告警（行高 24.8 放一行 9 号字绰绰有余）。
func wrapCellWidth(f *excelize.File, sheet string, col int, m mergedSpan) float64 {
	c1, c2 := col, col
	if m.c2 > m.c1 && m.c2-m.c1 <= wrapMergeColCap {
		c1, c2 = m.c1, m.c2
	}
	total := 0.0
	for c := c1; c <= c2; c++ {
		cw := 0.0
		if name, err := excelize.ColumnNumberToName(c); err == nil {
			cw, err = f.GetColWidth(sheet, name)
			if err != nil {
				cw = 0
			}
		}
		if cw <= 0 {
			cw = 8.43
		}
		total += cw
	}
	return total
}

// wrapCellHeight 给出 wrap 格的可用高（点）：纵向合并 = 各行高之和，否则 = 所在行高；
// 没有显式行高时回 0——与此前一致，未设行高的行不判。
func wrapCellHeight(f *excelize.File, sheet string, row int, m mergedSpan) float64 {
	r1, r2 := row, row
	if m.r2 > m.r1 && m.r2-m.r1 <= wrapMergeRowCap {
		r1, r2 = m.r1, m.r2
	}
	total := 0.0
	for r := r1; r <= r2; r++ {
		if rh, err := f.GetRowHeight(sheet, r); err == nil && rh > 0 {
			total += rh
		}
	}
	return total
}

// wrapLineHeightFactor：一行的高 ≈ 字号 × 1.318——Excel 缺省 11 号字的行高 14.5 磅；
// 8 号字 ≈ 10.5、9 号字 ≈ 12、14 号字 ≈ 18.5，与 Excel 各档缺省行高对得上。
const wrapLineHeightFactor = 14.5 / 11

// wrapFontScale 给出 wrap 格的字号口径：(缺省字号 / 格内字号, 格内字号)。列宽的单位是
// 工作簿缺省字体的「0」字宽，格内字号比缺省小时同一段文字占的宽与高都按比例小——
// 只按缺省字号量，封面 8 号字的说明行会被算成 2 行「需行高 ≈29」（内置样表 B41–B44
// 就是这么误报的）。字号缺省（样式没写、缺省字体也没写）按 Excel 的 11 号。
func wrapFontScale(f *excelize.File, st *excelize.Style) (float64, float64) {
	def := 11.0
	if st0, err := f.GetStyle(0); err == nil && st0 != nil && st0.Font != nil && st0.Font.Size > 0 {
		def = st0.Font.Size // 样式 0 = Normal，其字体即列宽的单位基准
	}
	size := def
	if st != nil && st.Font != nil && st.Font.Size > 0 {
		size = st.Font.Size
	}
	return def / size, size
}

// shownAsZero 「存了 (0,1) 小数却按整数样式显示」的类型与格式闸（③ 吞小数用）：
// 数值/数值型公式格（CellTypeUnset=t 缺省 / CellTypeNumber）才参与；格式串排除
// 百分比、带小数位、General/@ 与日期时间族（含 : 与 y/d/h 等字母）。
// 颜色 / 条件段（[Red]、[>1000] 等）里的字母不是日期时间格式码：先剥掉再判，
// 否则 [Red] 里那个 d 会让这类格式整条漏检。
var fmtBracketRe = regexp.MustCompile(`\[[^\]]*\]`)

func shownAsZero(f *excelize.File, sheet, axis, fmtStr string) bool {
	if fmtStr == "" || fmtStr == "General" || fmtStr == "@" {
		return false
	}
	fmtStr = fmtBracketRe.ReplaceAllString(fmtStr, "")
	if strings.Contains(fmtStr, "%") || strings.Contains(fmtStr, ".") || strings.ContainsAny(fmtStr, ":yYdDhH") {
		return false
	}
	switch ct, err := f.GetCellType(sheet, axis); {
	case err != nil:
		return false
	case ct == excelize.CellTypeUnset || ct == excelize.CellTypeNumber:
		return true
	}
	return false
}

// numFmtString 单元格样式的显示格式串（自定义优先；内建只展开与本检相关的
// 整数显示码，其余按内建码推断不出就返回空串=跳过检查）。
func numFmtString(st *excelize.Style) string {
	if st.CustomNumFmt != nil && *st.CustomNumFmt != "" {
		return *st.CustomNumFmt
	}
	switch st.NumFmt {
	case 1:
		return "0"
	case 3:
		return "#,##0"
	case 49:
		return "@" // 文本
	}
	return ""
}

// definedNameDims 在定义名表里找 sheet 作用域的 name，解析出起止行列。
func definedNameDims(defined []excelize.DefinedName, sheet, name string) (r1, c1, r2, c2 int, ok bool) {
	for _, dn := range defined {
		if dn.Name != name || dn.Scope != sheet {
			continue
		}
		ref := dn.RefersTo
		if i := strings.LastIndex(ref, "!"); i >= 0 {
			ref = ref[i+1:]
		}
		return rangeEndDimsFull(strings.ReplaceAll(ref, "$", ""))
	}
	return 0, 0, 0, 0, false
}

// rangeEndDims 解析 "A1:N30" / "N30" 的终点（校验 sqref 逐段用）。
func rangeEndDims(seg string) (r2, c2 int, ok bool) {
	_, _, r2, c2, ok = rangeEndDimsFull(strings.ReplaceAll(seg, "$", ""))
	return r2, c2, ok
}

// rangeEndDimsFull 解析起止行列（无冒号=单格，起止相同）。
func rangeEndDimsFull(ref string) (r1, c1, r2, c2 int, ok bool) {
	parts := strings.SplitN(ref, ":", 2)
	end := parts[0]
	if len(parts) == 2 {
		end = parts[1]
	}
	c2, r2, err := excelize.CellNameToCoordinates(strings.TrimSpace(end))
	if err != nil {
		return 0, 0, 0, 0, false
	}
	r1, c1 = r2, c2
	if len(parts) == 2 {
		if c, r, err := excelize.CellNameToCoordinates(strings.TrimSpace(parts[0])); err == nil {
			r1, c1 = r, c
		}
	}
	return r1, c1, r2, c2, true
}

// axisDims 合并格起止轴 → 行列。起止轴用 ":" 连接（2026-12-26 审计 A1：此前
// 用 "_" 连接，rangeEndDimsFull 按 ":" 分割 → CellNameToCoordinates("C1_D1")
// 必错 → ok 恒 false，「合并格压数据区」深检对任何工作簿零发现）。
func axisDims(start, end string) (r1, c1, r2, c2 int, ok bool) {
	return rangeEndDimsFull(strings.ReplaceAll(start+":"+end, "$", ""))
}

// cellA1 行列 → A1 记法。
func cellA1(r, c int) string {
	s, _ := excelize.CoordinatesToCellName(c, r)
	return s
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

// formatAuditReport 把审计报告排版成给模型看的文本（纯函数，便于单测）。
// 错误值优先展示（交付门的硬伤），自引用次之，未重算折叠成计数+样例。
// xlsx_audit 独立复核口径（尾注指向「重算后复审」）。
func formatAuditReport(rep xlsxedit.AuditReport, limit int) string {
	return formatAuditWith(rep, limit, auditTailStandalone)
}

// formatAuditFindings 同一份主体的重算回执口径（xlsx_recalc 2026-11-25 B4：
// 回执直接附审计结果）——尾注指向「修复后再次重算 / 全量清单用 xlsx_audit」。
func formatAuditFindings(rep xlsxedit.AuditReport, limit int) string {
	return formatAuditWith(rep, limit, auditTailRecalc)
}

// auditTail 是排版尾注的两种口径：主体（计数 + 逐条发现）同一份，只换结尾。
type auditTail struct {
	clean  string                               // 零发现时接在计数行后
	rest   func(total, shown, limit int) string // 有未展示条目
	cached string                               // 全部展示完、仍有未重算
	fixed  string                               // 全部展示完、无未重算
}

var auditTailStandalone = auditTail{
	clean: "，结构门通过（零错误零异常）——内容算理未校验：静态数值表/扫描转表用 checks=[arithmetic] 追加对账。\n",
	rest: func(total, shown, limit int) string {
		return fmt.Sprintf("…其余 %d 条未展示（limit=%d）；先修复错误值与自引用，再 xlsx_recalc 后复审。\n", total-shown, limit)
	},
	cached: "下一步：xlsx_recalc 重算刷新缓存值，再跑本工具复核，零错误才算交付。\n",
	fixed:  "下一步：修复上述问题后 xlsx_recalc + 本工具复核，零错误才算交付。\n",
}

var auditTailRecalc = auditTail{
	clean: "，零错误零异常。\n",
	rest: func(total, shown, limit int) string {
		return fmt.Sprintf("…其余 %d 条未展示（limit=%d）；全部清单用 xlsx_audit。\n", total-shown, limit)
	},
	cached: "下一步：重算后仍有未重算的单元格——确认本机 LibreOffice 重算链可用后再次重算；仍不刷新就用 xlsx_audit 看全量清单。\n",
	fixed:  "下一步：修复上述问题后再次重算。Err:522=循环引用，Err:508=括号/配对缺失，Err:507=除零。\n",
}

func formatAuditWith(rep xlsxedit.AuditReport, limit int, tail auditTail) string {
	if limit <= 0 {
		limit = 40
	}
	var b strings.Builder
	if rep.Truncated {
		fmt.Fprintf(&b, "（表过大，已扫描前 %d 单元格截断）\n", xlsxedit.AuditMaxCells)
	}
	fmt.Fprintf(&b, "审计结果：%d 个工作表，%d 个公式", rep.Sheets, rep.TotalFormulas)

	errs, refs, caches, empties := splitFindings(rep.Findings)
	if len(errs) == 0 && len(refs) == 0 && len(caches) == 0 {
		// 没有阻塞项；空串结果的公式不算问题（2026-11-26 造价反馈三批）。
		b.WriteString(tail.clean)
		b.WriteString(emptyResultNote(empties))
		return b.String()
	}
	fmt.Fprintf(&b, "，发现 %d 条问题（错误值 %d / 自引用 %d / 未重算 %d）",
		len(errs)+len(refs)+len(caches), len(errs), len(refs), len(caches))
	if len(empties) > 0 {
		fmt.Fprintf(&b, "，另有 %d 个空结果公式（不阻塞）", len(empties))
	}
	b.WriteString("\n")

	shown := 0
	budget := limit
	for _, f := range errs {
		if budget <= 0 {
			break
		}
		fmt.Fprintf(&b, "- [错误值] %s!%s = %s（公式 %s）——必须修复后重算再交付\n",
			f.Sheet, f.Cell, f.Value, f.Formula)
		shown++
		budget--
	}
	for _, f := range refs {
		if budget <= 0 {
			break
		}
		fmt.Fprintf(&b, "- [自引用] %s!%s 公式引用了自身（%s）——循环引用，改成引用其它单元格或改用迭代设置\n",
			f.Sheet, f.Cell, f.Formula)
		shown++
		budget--
	}
	// 未重算先给聚类（按表+列、按公式模式），再给清单：只给数量和前 N 条时，
	// 「114 条未重算」要逐格核对才知道全是同一列的同一类公式（旺平反馈 #2）。
	if len(caches) > 3 {
		fmt.Fprintf(&b, "未重算分布：%s\n", clusterAuditFindings(caches))
	}
	for _, f := range caches {
		if budget <= 0 {
			break
		}
		fmt.Fprintf(&b, "- [未重算] %s!%s（%s）——跑 xlsx_recalc 刷新缓存值\n",
			f.Sheet, f.Cell, f.Formula)
		shown++
		budget--
	}
	b.WriteString(emptyResultNote(empties))
	if total := len(errs) + len(refs) + len(caches); total > shown {
		b.WriteString(tail.rest(total, shown, limit))
	} else if len(caches) > 0 {
		b.WriteString(tail.cached)
	} else {
		b.WriteString(tail.fixed)
	}
	return b.String()
}

// emptyResultNote 「重算过、结果就是空串」的公式摘要：不阻塞交付门，按位置与
// 公式模式聚类，并给出清法。
func emptyResultNote(empties []xlsxedit.AuditFinding) string {
	if len(empties) == 0 {
		return ""
	}
	return fmt.Sprintf("另有 %d 个公式的结果是空串（重算过、结果就是空，不算问题，不阻塞交付）：%s——多半是未用槽位上挂着的取价公式；交付前想清掉用 xlsx_apply 的 clear_where（按条件列清空区域内的公式，条件列填了的行不碰）。\n",
		len(empties), clusterAuditFindings(empties))
}

// clusterAuditFindings 把一类发现折成一行：按「表+列」与按公式模式（行号抹成 #）
// 各取前几类计数。
func clusterAuditFindings(fs []xlsxedit.AuditFinding) string {
	cols := map[string]int{}
	pats := map[string]int{}
	for _, f := range fs {
		col := f.Cell
		if i := strings.IndexAny(f.Cell, "0123456789"); i > 0 {
			col = f.Cell[:i]
		}
		cols[f.Sheet+"!"+col]++
		pats[formulaPattern(f.Formula)]++
	}
	return "位置 " + topCounts(cols, 4) + "；公式 " + topCounts(pats, 3)
}

// topCounts 按次数降序（同次数按名称）取前 n 类，写成「名×次数」。
func topCounts(m map[string]int, n int) string {
	type kv struct {
		k string
		v int
	}
	list := make([]kv, 0, len(m))
	for k, v := range m {
		list = append(list, kv{k, v})
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].v != list[j].v {
			return list[i].v > list[j].v
		}
		return list[i].k < list[j].k
	})
	var b strings.Builder
	for i, e := range list {
		if i >= n {
			fmt.Fprintf(&b, "…（共 %d 类）", len(list))
			break
		}
		if i > 0 {
			b.WriteString("、")
		}
		fmt.Fprintf(&b, "%s×%d", e.k, e.v)
	}
	return b.String()
}

// auditRefRowRe 单元格引用里的行号部分（聚类时抹成 #）。
var auditRefRowRe = regexp.MustCompile(`(\$?[A-Za-z]{1,3})\$?[0-9]{1,7}`)

// formulaPattern 公式模板：行号抹成 #，截到 60 字。
func formulaPattern(f string) string {
	p := auditRefRowRe.ReplaceAllString(strings.ReplaceAll(f, "$", ""), "${1}#")
	if r := []rune(p); len(r) > 60 {
		p = string(r[:60]) + "…"
	}
	return "`" + p + "`"
}

// splitFindings 按类分组，错误值按表内位置排序（稳定输出）。empties 是「重算过、
// 结果就是空串」的公式格——不进交付门的阻塞面。
func splitFindings(fs []xlsxedit.AuditFinding) (errs, refs, caches, empties []xlsxedit.AuditFinding) {
	sort.SliceStable(fs, func(i, j int) bool {
		if fs[i].Sheet != fs[j].Sheet {
			return fs[i].Sheet < fs[j].Sheet
		}
		return fs[i].Cell < fs[j].Cell
	})
	for _, f := range fs {
		switch f.Kind {
		case "error_value":
			errs = append(errs, f)
		case "self_ref":
			refs = append(refs, f)
		case "empty_result":
			empties = append(empties, f)
		default:
			caches = append(caches, f)
		}
	}
	return errs, refs, caches, empties
}

// hasSubstantialRowsBeyond 筛选线（1-based 行号 filterEnd）之后是否存在
// 「多格实质数据」的行——表尾合计/小计/说明/备注/编制校对署名行与空行不算
// （fbmy8hiwir-0：筛选只包数据行是正确表设计）。判定：填充格 > 5 且不带
// 表尾特征词，或多个数字格但完全没有特征词时也放行？——从简：填充格 ≤ 5
// 且任一格含特征词，或整行空，算表尾行；其余算实质数据。
func hasSubstantialRowsBeyond(rows [][]string, filterEnd int) bool {
	for i := filterEnd; i < len(rows); i++ {
		if xlsxRowLooksFooterish(rows[i]) {
			continue
		}
		return true
	}
	return false
}

// xlsxAuditFooterishTokens 表尾行特征词（合计类与署名/说明类，覆盖中英文）。
var xlsxAuditFooterishTokens = []string{
	"合计", "小计", "总计", "共", "说明", "备注", "注：", "注:", "编制", "校对",
	"审核", "批准", "日期", "total", "subtotal", "note",
}

// xlsxRowLooksFooterish 单行是否长得像表尾合计/说明行：全空；或填充格很少
// （≤5）且任一填充格带特征词（合计行「合计 + 几个数字格」、说明行「说明：…」
// 都落在这里）。数字格再多也不推翻——合计行本身就是一排数字。
func xlsxRowLooksFooterish(r []string) bool {
	filled := 0
	keyword := false
	for _, c := range r {
		v := strings.TrimSpace(c)
		if v == "" {
			continue
		}
		filled++
		lv := strings.ToLower(v)
		for _, tok := range xlsxAuditFooterishTokens {
			if strings.Contains(lv, tok) {
				keyword = true
				break
			}
		}
	}
	if filled == 0 {
		return true
	}
	return filled <= 5 && keyword
}

// ── 内容算理门（fbmy8pbgp0-0，2026-12-30 白天裁决同意）────────────────────
//
// xlsxArithmeticCheck 对每个工作表做纵向加减对账：找到「合计/小计/总计」行，
// 对该行每个数字格把上方数据块（跳过其它合计类行与文本行）同列数字求和对比，
// 差超过 0.01 就点名。扫描转表/手工填表的算术错（漏行、错行、小数点）用这个
// 抓——此前「零错误零异常」只覆盖结构与公式，内容算理完全未覆盖。

// auditTotalRowRe 合计类行标签：首格文本含这些词之一即按合计行处理。
var auditTotalRowRe = regexp.MustCompile(`(?i)(合计|小计|总计|total|subtotal)`)

// xlsxArithmeticCheck 全簿算理对账；返回可直接拼接的回执段（无合计行也给一句说明）。
func xlsxArithmeticCheck(path string) string {
	f, err := excelize.OpenFile(path)
	if err != nil {
		return "\n── 内容算理门：打开失败，未跑（" + err.Error() + "）──\n"
	}
	defer func() { _ = f.Close() }()
	sheets := f.GetSheetList()
	var out []string
	findings := 0
	const maxFindings = 20
	for _, sheet := range sheets {
		rows, err := f.GetRows(sheet)
		if err != nil || len(rows) < 2 {
			continue
		}
		for r, row := range rows {
			if r == 0 || !rowHasTotalLabel(row) {
				continue
			}
			for c, cell := range row {
				total, ok := parseAuditNum(cell)
				if !ok {
					continue
				}
				var sum float64
				var counted int
				for r2 := 0; r2 < r; r2++ {
					if r2 >= len(rows) || rowHasTotalLabel(rows[r2]) {
						continue
					}
					if r2 >= len(rows) || c >= len(rows[r2]) {
						continue
					}
					if v, ok2 := parseAuditNum(rows[r2][c]); ok2 {
						sum += v
						counted++
					}
				}
				if counted == 0 {
					continue
				}
				if diff := total - sum; math.Abs(diff) > 0.01 {
					col, _ := excelize.CoordinatesToCellName(c+1, r+1)
					out = append(out, fmt.Sprintf("  - %s!%s 合计 %.2f ≠ 上方 %d 行同列和 %.2f（差 %+.2f）\n", sheet, col, total, counted, sum, diff))
					findings++
					if findings >= maxFindings {
						out = append(out, "  - …其余算理不平未展示（上限 20 条）——先修已列出的\n")
						return "\n── 内容算理门（checks=[arithmetic]）：发现 " + fmt.Sprint(findings) + " 处算不平 ──\n" + strings.Join(out, "")
					}
				}
			}
		}
	}
	if findings > 0 {
		return fmt.Sprintf("\n── 内容算理门（checks=[arithmetic]）：发现 %d 处算不平 ──\n%s", findings, strings.Join(out, ""))
	}
	return "\n── 内容算理门（checks=[arithmetic]）：对账通过（无算不平；无合计行的表无对账对象）──\n"
}

// rowHasTotalLabel 行内任一前 3 格含合计类词即算合计行。
func rowHasTotalLabel(row []string) bool {
	for i, c := range row {
		if i >= 3 {
			break
		}
		if auditTotalRowRe.MatchString(strings.TrimSpace(c)) {
			return true
		}
	}
	return false
}

// parseAuditNum 宽松解析数字格：去千分位/空格/全角，失败回 not-ok。
func parseAuditNum(cell string) (float64, bool) {
	v := strings.TrimSpace(cell)
	v = strings.ReplaceAll(v, ",", "")
	v = strings.ReplaceAll(v, "，", "")
	v = strings.ReplaceAll(v, " ", "")
	v = strings.ReplaceAll(v, "¥", "")
	v = strings.ReplaceAll(v, "￥", "")
	if v == "" {
		return 0, false
	}
	f, err := strconv.ParseFloat(v, 64)
	if err != nil {
		return 0, false
	}
	return f, true
}
