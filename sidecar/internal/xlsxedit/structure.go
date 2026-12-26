package xlsxedit

// structure.go — 三级树测算样表的结构体检（V5 修订 2026-12-23 丰宁 2632 实测
// 反馈 A1；内核同步约束已解除，见 sidecar/README.md）。
//
// 定位：xlsx_audit 原检查面止于公式缓存/错误值/自引用（「非公式单元格不在审计
// 面」），而批量 openpyxl 脚本最常弄坏的是**非公式面**——序号断档、大纲级别
// 错位、三色规范丢填充、汇总行折叠方向——公式零错误照样不可交付（丰宁实测：
// 明细行丢 n.b.k 序号、清单行混入大纲 3 级、259 行清单行丢蓝底变灰字）。
//
// 全部判据确定性、只读：
//   - A 列序号形态与连续性：清单 1..N、定额 n.b、明细 n.b.k
//   - B 列行型 × row_dimensions 大纲级别：清单=1、定额=2、明细=3
//   - 行型内样式与原型行（众数样式 ID）比对：三色/边框/数字格式的整行错位
//   - 折叠初始态：行型行不应处于收起状态

import (
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/xuri/excelize/v2"
)

// StructureMaxRows 单表结构体检的行数上限（防超大表拖死回合）。
const StructureMaxRows = 4000

// StructureFinding 一条结构发现。
type StructureFinding struct {
	Row    int    `json:"row"`    // 0=不针对单行
	Kind   string `json:"kind"`   // seq_gap / seq_missing / outline_mismatch / style_mismatch
	Detail string `json:"detail"`
}

// StructureReport 一张表的体检结果。
type StructureReport struct {
	Sheet     string             `json:"sheet"`
	Detected  bool               `json:"detected"`  // 认出三级树测算样表
	Counts    map[string]int     `json:"counts"`    // 行型计数：清单/定额/明细
	Outline   map[int]int        `json:"outline"`   // 大纲级别分布：级别 → 行数（0=未设级别）
	NoOutline int                `json:"noOutline"` // 行型行里没设大纲级别的行数
	Hidden    int                `json:"hidden"`    // 处于收起状态的行型行数
	Findings  []StructureFinding `json:"findings"`
	// KindTotals 每类发现的**总数**（Findings 只存样例，封顶 maxStructureFindings
	// ——样式偏离可能几百行，只给样例没有总数就看不出规模）。
	KindTotals map[string]int `json:"kindTotals"`
	Truncated  bool           `json:"truncated"`
}

// rowKind 三级树行型：按 A 列序号形态分类。
type rowKind struct {
	kind string // 清单 / 定额 / 明细
	no   []int  // 序号各段（清单 [n]；定额 [n,b]；明细 [n,b,k]）
}

var reTreeSeq = regexp.MustCompile(`^(\d+)(?:\.(\d+))?(?:\.(\d+))?$`)

// classifyTreeRow 按 A 列文本分行型；不像序号（空/文字）返回 nil。
func classifyTreeRow(code string) *rowKind {
	m := reTreeSeq.FindStringSubmatch(strings.TrimSpace(code))
	if m == nil {
		return nil
	}
	var segs []int
	for i := 1; i <= 3; i++ {
		if m[i] == "" {
			break
		}
		n, err := strconv.Atoi(m[i])
		if err != nil || n < 1 {
			return nil
		}
		segs = append(segs, n)
	}
	switch len(segs) {
	case 1:
		return &rowKind{kind: "清单", no: segs}
	case 2:
		return &rowKind{kind: "定额", no: segs}
	case 3:
		return &rowKind{kind: "明细", no: segs}
	}
	return nil
}

// expectOutline 行型的标准大纲级别：清单=1、定额=2、明细=3。
var expectOutline = map[string]int{"清单": 1, "定额": 2, "明细": 3}

// StructureAudit 对整个工作簿做三级树结构体检（只读）。只报**认出**三级树的
// 表（A 列序号形态成规模才判），普通数据表跳过——不把常规清单表误当样表。
func StructureAudit(path string) ([]StructureReport, error) {
	f, err := excelize.OpenFile(path, excelize.Options{UnzipXMLSizeLimit: 1 << 30})
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()
	var reports []StructureReport
	for _, sheet := range f.GetSheetList() {
		rep := structureAuditSheet(f, sheet)
		if rep.Detected {
			reports = append(reports, rep)
		}
	}
	return reports, nil
}

// structureAuditSheet 单表体检。detected 判据：清单 ≥3 且定额 ≥3 且明细 ≥3
// （三级树样表的规模下限；普通清单表只有一层序号，不会误判）。
func structureAuditSheet(f *excelize.File, sheet string) StructureReport {
	rep := StructureReport{Sheet: sheet, Counts: map[string]int{}, Outline: map[int]int{}}
	rows, err := f.GetRows(sheet)
	if err != nil {
		return rep
	}
	if len(rows) > StructureMaxRows {
		rows = rows[:StructureMaxRows]
		rep.Truncated = true
	}
	type typedRow struct {
		r    int
		kind string
		no   []int
	}
	var typed []typedRow
	for i, row := range rows {
		code := ""
		if len(row) > 0 {
			code = row[0]
		}
		rk := classifyTreeRow(code)
		if rk == nil {
			continue
		}
		typed = append(typed, typedRow{r: i + 1, kind: rk.kind, no: rk.no})
		rep.Counts[rk.kind]++
	}
	if rep.Counts["清单"] < 3 || rep.Counts["定额"] < 3 || rep.Counts["明细"] < 3 {
		return rep // 不是三级树样表形态
	}
	rep.Detected = true

	// ① 序号连续性：清单 1..N；同组内定额 n.1..n.m；明细 n.b.1..n.b.k。
	// 清单层
	itemNo := 0
	curQuota := -1
	quotaNo := 0
	curDetail := ""
	detailNo := 0
	for _, tr := range typed {
		switch tr.kind {
		case "清单":
			itemNo++
			if tr.no[0] != itemNo {
				rep.addFinding(tr.r, "seq_gap", fmt.Sprintf("清单序号应 %d 实际 %d", itemNo, tr.no[0]))
				itemNo = tr.no[0] // 从实际值续（后续组照常对账，不连环误报）
			}
			curQuota, quotaNo = -1, 0
			curDetail, detailNo = "", 0
		case "定额":
			if tr.no[0] != itemNo {
				rep.addFinding(tr.r, "seq_gap", fmt.Sprintf("定额 %d.%d 挂在清单 %d 下（序号错位，多半是清单序号断档后的残留）", tr.no[0], tr.no[1], itemNo))
			}
			key := tr.no[0]
			if key != curQuota {
				curQuota, quotaNo = key, 0
				curDetail, detailNo = "", 0
			}
			quotaNo++
			if tr.no[1] != quotaNo {
				rep.addFinding(tr.r, "seq_gap", fmt.Sprintf("定额序号应 %d.%d 实际 %d.%d", tr.no[0], quotaNo, tr.no[0], tr.no[1]))
				quotaNo = tr.no[1]
			}
		case "明细":
			key := fmt.Sprintf("%d.%d", tr.no[0], tr.no[1])
			if key != curDetail {
				curDetail, detailNo = key, 0
			}
			detailNo++
			if tr.no[2] != detailNo {
				rep.addFinding(tr.r, "seq_gap", fmt.Sprintf("明细序号应 %s.%d 实际 %s.%d", key, detailNo, key, tr.no[2]))
				detailNo = tr.no[2]
			}
		}
	}

	// ② 疑似缺序号：B 列（名称列）有内容、A 列没有序号、又不像合计/小计/空隔行。
	// 表头行及其上方（标题）不检（2026-12-26 审计 A3：真实样表第 1 行标题、
	// 第 2 行表头全被报 seq_missing——样例名额被吃掉，回执修法还引导清空表头）；
	// 找不到表头行则保持全检。
	headerRow := treeHeaderRow(rows)
	for i, row := range rows {
		if i+1 <= headerRow {
			continue
		}
		code := ""
		b := ""
		if len(row) > 0 {
			code = row[0]
		}
		if len(row) > 1 {
			b = row[1]
		}
		if classifyTreeRow(code) != nil || strings.TrimSpace(b) == "" {
			continue
		}
		if strings.Contains(b, "合计") || strings.Contains(b, "小计") || strings.Contains(b, "共") {
			continue
		}
		rep.addFinding(i+1, "seq_missing", fmt.Sprintf("B 列有内容「%s」但 A 列没有序号——明细行丢了 n.b.k（丰宁实测病状）；确认是间隔行就清空 B 列", clip(b, 20)))
	}

	// ③ 大纲级别 × 行型；④ 折叠初始态；⑤ 行型内没设级别的行数。
	for _, tr := range typed {
		lv, err := f.GetRowOutlineLevel(sheet, tr.r)
		if err == nil {
			rep.Outline[int(lv)]++
			if want := expectOutline[tr.kind]; int(lv) != want && lv != 0 {
				rep.addFinding(tr.r, "outline_mismatch", fmt.Sprintf("%s行大纲=%d（应 %d）", tr.kind, lv, want))
			} else if lv == 0 {
				rep.NoOutline++
			}
		}
		if vis, err := f.GetRowVisible(sheet, tr.r); err == nil && !vis {
			rep.Hidden++
		}
	}

	// ⑥ 行型内样式与原型行（众数样式 ID）比对：三色规范的整行错位。
	styleByCol := func(col int) map[string]int {
		byKind := map[string][]int{} // 行型 → 该列样式 ID 集
		for _, tr := range typed {
			axis, _ := excelize.CoordinatesToCellName(col, tr.r)
			id, err := f.GetCellStyle(sheet, axis)
			if err != nil {
				continue
			}
			byKind[tr.kind] = append(byKind[tr.kind], id)
		}
		major := map[string]int{}
		for kind, ids := range byKind {
			cnt := map[int]int{}
			for _, id := range ids {
				cnt[id]++
			}
			best, bestN := -1, 0
			for id, n := range cnt {
				if n > bestN {
					best, bestN = id, n
				}
			}
			if bestN*2 > len(ids) { // 过半才算原型
				major[kind] = best
			}
		}
		return major
	}
	for _, col := range []int{1, 2} { // A 序号列与 B 名称列
		major := styleByCol(col)
		if len(major) == 0 {
			continue
		}
		colName, _ := excelize.ColumnNumberToName(col)
		for _, tr := range typed {
			want, ok := major[tr.kind]
			if !ok {
				continue
			}
			axis, _ := excelize.CoordinatesToCellName(col, tr.r)
			id, err := f.GetCellStyle(sheet, axis)
			if err != nil || id == want {
				continue
			}
			rep.addFinding(tr.r, "style_mismatch", fmt.Sprintf("%s列样式与该行型原型不一致（%s 行）", colName, tr.kind))
		}
	}

	// 收敛清单：逐行发现封顶 maxStructureFindings，段尾给计数（渲染层）。
	return rep
}

// treeHeaderWords 表头行特征词：单元格命中其一记一票（每格至多一票，避免
// 「项目名称」同时命中「名称」重复计）。标题行通常只沾一个词（如「综合单价
// 分析表」里的「单价」），表头行一排列名能中好几个——≥2 票认表头。
var treeHeaderWords = []string{"序号", "编码", "编号", "项目名称", "定额名称", "工程名称", "费用名称", "名称", "单位", "数量", "单价", "合价"}

// treeHeaderRow 定位表头行（1-based；找不到=0）。只在前 10 行里找——表头恒在
// 标题行之下、首明细行之上，中段撞词的普通行不参与。
func treeHeaderRow(rows [][]string) int {
	for i, row := range rows {
		if i >= 10 {
			break
		}
		hits := 0
		for _, col := range []int{0, 1, 2, 3} {
			if col >= len(row) {
				continue
			}
			v := strings.ToLower(strings.TrimSpace(row[col]))
			if v == "" {
				continue
			}
			for _, w := range treeHeaderWords {
				if strings.Contains(v, w) {
					hits++
					break
				}
			}
		}
		if hits >= 2 {
			return i + 1
		}
	}
	return 0
}

// maxStructureFindings 逐行发现的上限（超出转 Truncated，段尾给计数）。
const maxStructureFindings = 12

func (rep *StructureReport) addFinding(r int, kind, detail string) {
	if rep.KindTotals == nil {
		rep.KindTotals = map[string]int{}
	}
	rep.KindTotals[kind]++ // 总数恒记（样例封顶，总数不封顶）
	if len(rep.Findings) >= maxStructureFindings {
		rep.Truncated = true
		return
	}
	rep.Findings = append(rep.Findings, StructureFinding{Row: r, Kind: kind, Detail: detail})
}

// StructureByKind 统计某 Kind 的发现条数。
func (rep *StructureReport) StructureByKind(kind string) int {
	n := 0
	for _, fd := range rep.Findings {
		if fd.Kind == kind {
			n++
		}
	}
	return n
}

// StructureKindLabel Kind 的中文标签。
var StructureKindLabel = map[string]string{
	"seq_gap":         "序号断档",
	"seq_missing":     "疑似缺序号",
	"outline_mismatch": "大纲级别错位",
	"style_mismatch":  "样式与原型行不一致",
}

// StructureSummaryLine 一张表的分布概览行（体检段首行）。
func (rep *StructureReport) StructureSummaryLine() string {
	kinds := []string{"清单", "定额", "明细"}
	parts := make([]string, 0, len(kinds))
	for _, k := range kinds {
		parts = append(parts, fmt.Sprintf("%s %d", k, rep.Counts[k]))
	}
	lvKeys := make([]int, 0, len(rep.Outline))
	for lv := range rep.Outline {
		lvKeys = append(lvKeys, lv)
	}
	sort.Ints(lvKeys)
	ol := make([]string, 0, len(lvKeys))
	for _, lv := range lvKeys {
		ol = append(ol, fmt.Sprintf("%d级%d", lv, rep.Outline[lv]))
	}
	line := fmt.Sprintf("%s：%s｜大纲 %s", rep.Sheet, strings.Join(parts, "｜"), strings.Join(ol, "/"))
	if rep.Hidden > 0 {
		line += fmt.Sprintf("｜收起状态行型行 %d", rep.Hidden)
	}
	return line
}
