package xlsxedit

// clone_rows.go — clone_rows：把一段行（一个「块」）连同值、公式、样式、行高与
// 大纲级别原样克隆 N 份，接在块后面。
//
// 测算样表每组固定 2 个定额块，真实项目一条清单常挂 3～8 个定额；槽位不够时模型
// 只能写脚本整簿重生成（2026-11-30 太化南厂：13 轮全是 openpyxl 脚本，样表的结构、
// 合并格、折叠级别跟着丢，每轮还得人工核对全表）。这里给一个通用原语，不认造价：
//   - 副本的公式里相对行引用随副本平移（$ 绝对行不动，与 Excel 里下拉填充同义）；
//     带其他表名的引用默认不动（shiftSheets=true 才跟着平移——整组连清单行一起
//     克隆时用）；
//   - parentRow 指向「汇总本块」的父行时，把父行公式里引用本块的那些加项按副本
//     逐份续上（样表里清单行的金额与三费公式是「IF(F定额行…)*SUM(明细区间)」逐块
//     相加的结构）；父行公式里没有这种结构就原样不动，回执说明没续上。

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"github.com/xuri/excelize/v2"
)

// cloneRowsMaxCopies / cloneRowsMaxBlock / cloneRowsMaxNew 一次克隆的规模上限。
const (
	cloneRowsMaxCopies = 500
	cloneRowsMaxBlock  = 200
	cloneRowsMaxNew    = 5000
)

// cloneRefRe 公式里的单元格引用：可选表名前缀（带引号或裸名）、可选 $ 的列与行。
var cloneRefRe = regexp.MustCompile(`(?i)(?:('[^']+'|[\pL_][\pL\pN_.]*)!)?(\$?)([A-Z]{1,3})(\$?)(\d+)`)

// formulaRef 公式里的一个单元格引用（formula 里的字节区间 [start,end)）。
type formulaRef struct {
	start, end int
	sheet      string // 表名前缀（去引号）；空 = 本表
	colAbs     bool
	rowAbs     bool
	row        int
}

// formulaSeg 公式切成「代码 / 字符串字面量」交替的段（字符串里的内容不参与引用识别）。
type formulaSeg struct {
	start, end int
	code       bool
}

func splitFormulaStrings(formula string) []formulaSeg {
	var segs []formulaSeg
	inString := false
	segStart := 0
	flush := func(i int) {
		if i > segStart {
			segs = append(segs, formulaSeg{start: segStart, end: i, code: !inString})
		}
		segStart = i
	}
	for i := 0; i < len(formula); i++ {
		if formula[i] != '"' {
			continue
		}
		if inString && i+1 < len(formula) && formula[i+1] == '"' {
			i++ // 字符串里的 "" 是转义的引号
			continue
		}
		flush(i)
		inString = !inString
	}
	flush(len(formula))
	return segs
}

// formulaRefs 列出公式里（字符串之外）的单元格引用；后面紧跟 "(" 的是函数名
// （LOG10 这类同形），前面紧挨字母数字的是更长记号的一部分，都不算。
func formulaRefs(formula string) []formulaRef {
	var refs []formulaRef
	for _, seg := range splitFormulaStrings(formula) {
		if !seg.code {
			continue
		}
		text := formula[seg.start:seg.end]
		for _, m := range cloneRefRe.FindAllStringSubmatchIndex(text, -1) {
			start, end := seg.start+m[0], seg.start+m[1]
			if end < len(formula) && formula[end] == '(' {
				continue
			}
			if start > 0 {
				prev := rune(formula[start-1])
				if isIdentRune(prev) && prev != '!' {
					continue
				}
			}
			row, err := strconv.Atoi(formula[seg.start+m[10] : seg.start+m[11]])
			if err != nil || row < 1 {
				continue
			}
			sheet := ""
			if m[2] >= 0 {
				sheet = strings.Trim(text[m[2]:m[3]], "'")
			}
			refs = append(refs, formulaRef{
				start: start, end: end, sheet: sheet,
				colAbs: m[4] >= 0 && text[m[4]:m[5]] == "$",
				rowAbs: m[8] >= 0 && text[m[8]:m[9]] == "$",
				row:    row,
			})
		}
	}
	return refs
}

func isIdentRune(r rune) bool {
	return r == '_' || r == '.' || r == '$' || r >= 0x80 && r != '!' ||
		r >= '0' && r <= '9' || r >= 'A' && r <= 'Z' || r >= 'a' && r <= 'z'
}

// shiftOpts 行引用平移的口径。
type shiftOpts struct {
	crossSheet bool // 带表名前缀的引用也平移
	absolute   bool // $ 绝对行也平移
}

// shiftFormulaRows 把公式里的行引用加 delta 行。
func shiftFormulaRows(formula string, delta int, opts shiftOpts) string {
	if delta == 0 {
		return formula
	}
	refs := formulaRefs(formula)
	var b strings.Builder
	last := 0
	for _, r := range refs {
		if r.sheet != "" && !opts.crossSheet {
			continue
		}
		if r.rowAbs && !opts.absolute {
			continue
		}
		b.WriteString(formula[last:r.start])
		b.WriteString(formula[r.start : r.end-len(strconv.Itoa(r.row))])
		b.WriteString(strconv.Itoa(r.row + delta))
		last = r.end
	}
	b.WriteString(formula[last:])
	return b.String()
}

// extendParentFormula 父行公式续项：公式里按「+」逐块相加的那些项中，引用了块行
// [from, to] 的，按每一份副本平移后追加进去。返回新公式与续上的项数（0 = 没认出
// 这种结构，原样返回）。
func extendParentFormula(formula string, from, to, blockRows, count int) (string, int) {
	if len(formula) < 1 || count < 1 {
		return formula, 0
	}
	// excelize 的 GetCellFormula 不带前导 "="，两种形态都认。
	lead := 0
	if formula[0] == '=' {
		lead = 1
	}
	if len(formula)-lead < 1 {
		return formula, 0
	}
	// 每个代码字符的括号深度与字符串标记。
	code := make([]bool, len(formula))
	for _, seg := range splitFormulaStrings(formula) {
		for i := seg.start; i < seg.end; i++ {
			code[i] = seg.code
		}
	}
	depth := make([]int, len(formula))
	d := 0
	for i := 0; i < len(formula); i++ {
		if !code[i] {
			continue
		}
		depth[i] = d
		switch formula[i] {
		case '(':
			d++
		case ')':
			d--
		}
	}
	byLevel := map[int][]int{}
	for i := 1; i < len(formula); i++ {
		if code[i] && formula[i] == '+' {
			byLevel[depth[i]] = append(byLevel[depth[i]], i)
		}
	}
	levels := make([]int, 0, len(byLevel))
	for lv := range byLevel {
		levels = append(levels, lv)
	}
	// 由浅到深：最外层的逐块相加先认。
	for i := 0; i < len(levels); i++ {
		for j := i + 1; j < len(levels); j++ {
			if levels[j] < levels[i] {
				levels[i], levels[j] = levels[j], levels[i]
			}
		}
	}
	for _, lv := range levels {
		plus := byLevel[lv]
		// 按「+」切成段；段的两端若是外层函数的壳（ROUND( … ,2)），壳不算项。
		bounds := append([]int{lead}, plus...)
		bounds = append(bounds, len(formula))
		type piece struct{ start, end int }
		var pieces []piece
		for k := 0; k+1 < len(bounds); k++ {
			s := bounds[k]
			e := bounds[k+1]
			if k > 0 {
				s++ // 跳过 '+' 本身
			}
			p := piece{s, e}
			if k == 0 { // 首段：项从「把深度抬到 lv 的那个左括号」之后开始（外层函数的壳不算项）
				for i := s; i < e; i++ {
					if code[i] && formula[i] == '(' && depth[i] == lv-1 {
						p.start = i + 1
					}
				}
			}
			if k+2 == len(bounds) { // 末段：项到同一深度的逗号或右括号为止（后面的参数与外壳不算项）
				for i := p.start; i < e; i++ {
					if code[i] && depth[i] == lv && (formula[i] == ',' || formula[i] == ')') {
						p.end = i
						break
					}
				}
			}
			pieces = append(pieces, p)
		}
		var replicated []string
		cut := -1
		for _, p := range pieces {
			if p.start >= p.end {
				continue
			}
			term := formula[p.start:p.end]
			if !refsTouchRows(formulaRefs(term), from, to) {
				continue
			}
			for c := 1; c <= count; c++ {
				replicated = append(replicated, shiftFormulaRows(term, c*blockRows, shiftOpts{crossSheet: true, absolute: true}))
			}
			cut = p.end
		}
		if len(replicated) == 0 {
			continue
		}
		return formula[:cut] + "+" + strings.Join(replicated, "+") + formula[cut:], len(replicated)
	}
	return formula, 0
}

// refsTouchRows 这些引用里有没有落在 [from, to] 行上的。
func refsTouchRows(refs []formulaRef, from, to int) bool {
	for _, r := range refs {
		if r.row >= from && r.row <= to {
			return true
		}
	}
	return false
}

// applyCloneRows 克隆行块。
func applyCloneRows(f *excelize.File, op Op) (string, error) {
	if op.Row < 1 || op.BlockRows < 1 || op.Count < 1 {
		return "", fmt.Errorf("clone_rows 需要 row（块首行）、blockRows（块行数）、count（克隆份数）")
	}
	if op.Count > cloneRowsMaxCopies || op.BlockRows > cloneRowsMaxBlock || op.BlockRows*op.Count > cloneRowsMaxNew {
		return "", fmt.Errorf("clone_rows 规模超限（块 ≤%d 行、份数 ≤%d、新增 ≤%d 行）", cloneRowsMaxBlock, cloneRowsMaxCopies, cloneRowsMaxNew)
	}
	from, to := op.Row, op.Row+op.BlockRows-1
	if op.ParentRow >= from && op.ParentRow <= to {
		return "", fmt.Errorf("clone_rows 的 parentRow（%d）不能落在块内（第 %d–%d 行）", op.ParentRow, from, to)
	}
	for _, m := range mustMerges(f, op.Sheet) {
		_, r1, err1 := excelize.CellNameToCoordinates(m.GetStartAxis())
		_, r2, err2 := excelize.CellNameToCoordinates(m.GetEndAxis())
		if err1 == nil && err2 == nil && r1 <= to && r2 >= from {
			return "", fmt.Errorf("第 %d–%d 行里有合并单元格（%s:%s），clone_rows 不支持带合并格的块", from, to, m.GetStartAxis(), m.GetEndAxis())
		}
	}
	coords, err := usedRangeCoords(f, op.Sheet)
	if err != nil {
		return "", err
	}
	maxCol := coords[3]
	// 源块快照：值、公式、样式、行属性，插入前读。
	type cellSnap struct {
		formula, raw string
		styleID      int
	}
	snaps := map[[2]int]cellSnap{}
	for r := from; r <= to; r++ {
		for c := 1; c <= maxCol; c++ {
			axis, _ := excelize.CoordinatesToCellName(c, r)
			s := cellSnap{}
			s.formula, _ = f.GetCellFormula(op.Sheet, axis)
			s.raw, _ = f.GetCellValue(op.Sheet, axis, excelize.Options{RawCellValue: true})
			s.styleID, _ = f.GetCellStyle(op.Sheet, axis)
			if s.formula != "" || s.raw != "" || s.styleID != 0 {
				snaps[[2]int{r - from, c}] = s
			}
		}
	}
	type rowSnap struct {
		height float64
		level  uint8
		hidden bool
	}
	rowSnaps := make([]rowSnap, op.BlockRows)
	for i := range rowSnaps {
		rs := rowSnap{}
		rs.height, _ = f.GetRowHeight(op.Sheet, from+i)
		rs.level, _ = f.GetRowOutlineLevel(op.Sheet, from+i)
		vis, _ := f.GetRowVisible(op.Sheet, from+i)
		rs.hidden = !vis
		rowSnaps[i] = rs
	}
	parentFormulas := map[int]string{}
	if op.ParentRow >= 1 {
		for c := 1; c <= maxCol; c++ {
			axis, _ := excelize.CoordinatesToCellName(c, op.ParentRow)
			if pf, _ := f.GetCellFormula(op.Sheet, axis); pf != "" {
				parentFormulas[c] = pf
			}
		}
	}

	total := op.BlockRows * op.Count
	if err := f.InsertRows(op.Sheet, to+1, total); err != nil {
		return "", err
	}
	shift := shiftOpts{crossSheet: op.ShiftSheets}
	for k := 1; k <= op.Count; k++ {
		delta := k * op.BlockRows
		for off := 0; off < op.BlockRows; off++ {
			dstRow := from + off + delta
			for c := 1; c <= maxCol; c++ {
				s, ok := snaps[[2]int{off, c}]
				if !ok {
					continue
				}
				axis, _ := excelize.CoordinatesToCellName(c, dstRow)
				if s.styleID != 0 {
					if err := f.SetCellStyle(op.Sheet, axis, axis, s.styleID); err != nil {
						return "", err
					}
				}
				switch {
				case s.formula != "":
					if err := f.SetCellFormula(op.Sheet, axis, shiftFormulaRows(s.formula, delta, shift)); err != nil {
						return "", err
					}
				case s.raw != "":
					if err := f.SetCellValue(op.Sheet, axis, typedCellValue(s.raw)); err != nil {
						return "", err
					}
				}
			}
			rs := rowSnaps[off]
			if rs.level > 0 {
				if err := f.SetRowOutlineLevel(op.Sheet, dstRow, rs.level); err != nil {
					return "", err
				}
			}
			if rs.hidden {
				if err := f.SetRowVisible(op.Sheet, dstRow, false); err != nil {
					return "", err
				}
			}
			if rs.height > 0 && rs.height != cloneDefaultRowHeight {
				if err := f.SetRowHeight(op.Sheet, dstRow, rs.height); err != nil {
					return "", err
				}
			}
		}
	}
	extended := 0
	for c, pf := range parentFormulas {
		nf, n := extendParentFormula(pf, from, to, op.BlockRows, op.Count)
		if n == 0 {
			continue
		}
		axis, _ := excelize.CoordinatesToCellName(c, op.ParentRow)
		if err := f.SetCellFormula(op.Sheet, axis, nf); err != nil {
			return "", err
		}
		extended += n
	}
	summary := fmt.Sprintf("克隆第 %d–%d 行 × %d 份 → 新增 %d 行（第 %d–%d 行），值 / 公式 / 样式 / 行高 / 大纲级别一并带过去",
		from, to, op.Count, total, to+1, to+total)
	switch {
	case op.ParentRow < 1:
	case extended > 0:
		summary += fmt.Sprintf("；父行第 %d 行的公式已按副本续上 %d 处块引用", op.ParentRow, extended)
	default:
		summary += fmt.Sprintf("；父行第 %d 行的公式里没认出「逐块相加」的结构，未改动——新增块的金额要自己用 set_formula 续进父行", op.ParentRow)
	}
	return summary, nil
}

// cloneDefaultRowHeight 没设行高时 GetRowHeight 的返回值；与它相同的行高不显式写。
const cloneDefaultRowHeight = 15

// mustMerges 读合并格；读不了按没有处理（后面的写入会各自报错）。
func mustMerges(f *excelize.File, sheet string) []excelize.MergeCell {
	ms, err := f.GetMergeCells(sheet)
	if err != nil {
		return nil
	}
	return ms
}

// typedCellValue 原始值文本还原成带类型的值（数值保数值，TRUE/FALSE 保布尔）。
func typedCellValue(raw string) interface{} {
	if n, err := strconv.ParseFloat(raw, 64); err == nil {
		return n
	}
	switch strings.ToUpper(raw) {
	case "TRUE":
		return true
	case "FALSE":
		return false
	}
	return raw
}
