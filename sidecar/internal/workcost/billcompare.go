package workcost

// billcompare.go — 清单基准对照（2026-11-30 太化南厂反馈③）。
//
// 测算清单必须与投标 / 招标清单一一对应（编码、名称、单位、工程量、顺序），以往
// 全靠模型写脚本逐格拼表、肉眼对位，一错就是整轮返工。这里只做确定性的那一半：
// 两边都是「一行一条清单」的表，程序逐行对账、把差异点名。标书原件是扫描件 /
// 分段 / 带合计行时，由模型先整理成一张归一化基准表（表头含 编码 / 名称 / 单位 /
// 工程量，可带 综合单价 / 合价 / 项目特征），不做「自动识别 GB50500 表-08」——
// 各省各软件的版式差别大，识别器又贵又脆，整理这一步交给模型读表更稳。

import (
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/xuri/excelize/v2"
	"golang.org/x/text/encoding/simplifiedchinese"
)

// billBaselineMaxCol 基准表最多看这么多列（标书表常有几十列，清单列可能靠右）。
const billBaselineMaxCol = 60

// billBaselineHeaderScanRows 表头最多往下搜这么多行（标题带、说明行、汇总块）。
const billBaselineHeaderScanRows = 30

// BillBaselineRow 基准清单表的一行。
type BillBaselineRow struct {
	Row       int     `json:"row"` // 基准表里的行号（1 起）
	Code      string  `json:"code"`
	Title     string  `json:"title"`
	Unit      string  `json:"unit"`
	Section   string  `json:"section"` // 单项工程 / 单位工程 / 分部（表里有才带）
	Feature   string  `json:"feature"`
	Quantity  float64 `json:"quantity"`
	UnitPrice float64 `json:"unitPrice"` // 投标 / 招标综合单价（没有=0）
	Amount    float64 `json:"amount"`    // 投标 / 招标合价（没有=0）
}

// BillDiff 一条对照差异。
type BillDiff struct {
	Kind        string `json:"kind"` // missing / extra / unit / quantity / order
	Code        string `json:"code"`
	Title       string `json:"title"`
	Base        string `json:"base"`     // 基准侧摘要
	Estimate    string `json:"estimate"` // 测算侧摘要
	BaseRow     int    `json:"baseRow"`
	EstimateRow int    `json:"estimateRow"` // 测算簿清单表里的行号（不在清单表=0）
	// PriceDelta 仅 Kind=price：测算合价 − 基准合价（两边都有价时）。
	PriceDelta float64 `json:"priceDelta"`
}

// BillCompareResult 清单对照结果。
type BillCompareResult struct {
	BaselineCount   int        // 基准表清单行数
	EstimateCount   int        // 测算簿清单行数
	Diffs           []BillDiff // 缺项 / 多出 / 单位 / 工程量 / 顺序
	HasPrice        bool       // 基准表带综合单价或合价
	PriceCompared   int        // 两边都有价、比过的行数
	PriceDeltaTotal float64    // Σ(测算合价 − 基准合价)
	TopPriceDiffs   []BillDiff // 合价差绝对值最大的几条（Kind=price，PriceDelta 带差值）
	BaselineSheet   string     // 基准表取自哪张工作表（csv 时为 "csv"）
}

// ParseBillBaseline 解析一份基准清单表（.xlsx 取第一张认得出清单表头的工作表；
// .csv 按 UTF-8 读，不是合法 UTF-8 时按 GB18030 读）。列按列名关键词定位，与测算
// 簿清单表同一口径：编码 / 项目名称 / 计量单位 / 工程量，可选 综合单价 / 合价 /
// 项目特征 / 单项工程。
func ParseBillBaseline(path string) ([]BillBaselineRow, string, error) {
	switch ext := strings.ToLower(filepath.Ext(path)); ext {
	case ".xlsx", ".xlsm":
		f, err := excelize.OpenFile(path, excelize.Options{UnzipXMLSizeLimit: 1 << 30})
		if err != nil {
			return nil, "", fmt.Errorf("打开基准表失败: %w", err)
		}
		defer func() { _ = f.Close() }()
		sawHeader := ""
		for _, sheet := range f.GetSheetList() {
			rows, rerr := f.GetRows(sheet, excelize.Options{RawCellValue: true})
			if rerr != nil {
				continue
			}
			out, hdr := parseBillBaselineRows(rows)
			if hdr == 0 {
				continue
			}
			if len(out) == 0 {
				sawHeader = sheet // 认到表头但没有数据行：换下一张表找
				continue
			}
			return out, sheet, nil
		}
		if sawHeader != "" {
			return nil, "", fmt.Errorf("基准表「%s」认到了清单表头，但下面没有清单行", sawHeader)
		}
		return nil, "", errors.New("基准表里没找到清单明细：要有一行表头带 名称 与 工程量 两列（最好带 编码），下面一行一条清单")
	case ".csv":
		rows, err := readBillBaselineCSV(path)
		if err != nil {
			return nil, "", err
		}
		out, hdr := parseBillBaselineRows(rows)
		if hdr == 0 {
			return nil, "", errors.New("基准表 csv 没找到清单表头：要有一行带 名称 与 工程量 两列（最好带 编码）")
		}
		return out, "csv", nil
	default:
		return nil, "", fmt.Errorf("基准表只收 .xlsx / .csv（收到 %s）", ext)
	}
}

// readBillBaselineCSV 读 csv：UTF-8 优先，不是合法 UTF-8 时按 GB18030（Excel 另存的
// 「CSV」多半是 GBK）。
func readBillBaselineCSV(path string) ([][]string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("打开基准表失败: %w", err)
	}
	data = bytes.TrimPrefix(data, []byte{0xEF, 0xBB, 0xBF})
	if !utf8.Valid(data) {
		if dec, derr := simplifiedchinese.GB18030.NewDecoder().Bytes(data); derr == nil {
			data = dec
		}
	}
	r := csv.NewReader(bytes.NewReader(data))
	r.LazyQuotes = true
	r.FieldsPerRecord = -1
	var rows [][]string
	for {
		rec, rerr := r.Read()
		if rerr == io.EOF {
			break
		}
		if rerr != nil {
			return nil, fmt.Errorf("读基准表失败: %w", rerr)
		}
		rows = append(rows, rec)
	}
	return rows, nil
}

// parseBillBaselineRows 从「行 × 格」里找清单表头并读出清单行。返回清单行与表头
// 行号（0=没找到）。
func parseBillBaselineRows(rows [][]string) ([]BillBaselineRow, int) {
	hdr := 0
	for r := 0; r < len(rows) && r < billBaselineHeaderScanRows; r++ {
		vals := padRow(rows[r], billBaselineMaxCol)
		if !headerRowHasKeys(vals, []string{"名称", "工程量"}) {
			continue
		}
		if hdr == 0 {
			hdr = r + 1
		}
		if colIndex(vals, false, "清单编码", "项目编码", "编码") > 0 {
			hdr = r + 1
			break
		}
	}
	if hdr == 0 {
		return nil, 0
	}
	header := padRow(rows[hdr-1], billBaselineMaxCol)
	cSection := colIndex(header, false, "单项工程", "单位工程", "分部")
	cCode := colIndex(header, false, "清单编码", "项目编码", "编码")
	cTitle := colIndex(header, false, "项目名称", "清单名称", "名称")
	cFeature := colIndex(header, false, "项目特征", "工序特征", "特征")
	cUnit := colIndex(header, false, "计量单位", "单位")
	if cUnit > 0 && strings.Contains(header[cUnit-1], "工程") {
		cUnit = colIndex(header, true, "单位") // 「单位工程」不是计量单位
	}
	cQty := colIndex(header, false, "工程量")
	cUP := colIndex(header, false, "综合单价")
	cAmt := colIndex(header, false, "合价")
	if cTitle == 0 || cQty == 0 {
		return nil, 0
	}
	var out []BillBaselineRow
	for r := hdr; r < len(rows); r++ {
		vals := padRow(rows[r], billBaselineMaxCol)
		at := func(c int) string { // 列不存在（0）取空串
			if c <= 0 || c > len(vals) {
				return ""
			}
			return vals[c-1]
		}
		title, code := strings.TrimSpace(at(cTitle)), strings.TrimSpace(at(cCode))
		if title == "" && code == "" {
			continue
		}
		// 小计 / 合计行不是清单项；只有名称没有工程量的多半是章节标题行。
		if strings.Contains(title, "小计") || strings.Contains(title, "合计") ||
			strings.Contains(code, "小计") || strings.Contains(code, "合计") {
			continue
		}
		qtyText := strings.TrimSpace(at(cQty))
		qty, _ := billBaseNum(qtyText)
		if code == "" && qtyText == "" {
			continue
		}
		unitPrice, _ := billBaseNum(at(cUP))
		amount, _ := billBaseNum(at(cAmt))
		out = append(out, BillBaselineRow{
			Row: r + 1, Code: code, Title: title, Unit: strings.TrimSpace(at(cUnit)),
			Section: strings.TrimSpace(at(cSection)), Feature: strings.TrimSpace(at(cFeature)),
			Quantity: qty, UnitPrice: unitPrice, Amount: amount,
		})
	}
	return out, hdr
}

func padRow(row []string, n int) []string {
	out := make([]string, n)
	copy(out, row)
	return out
}

// billBaseNum 解析数值格：去千分位、空白、货币符号与百分号；解析不了回 false。
func billBaseNum(s string) (float64, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, false
	}
	var b strings.Builder
	for _, r := range s {
		switch {
		case r >= '0' && r <= '9' || r == '.' || r == '-' || r == '+' || r == 'e' || r == 'E':
			b.WriteRune(r)
		case r == ',' || r == ' ' || r == 0x3000 || r == '¥' || r == '￥' || r == '元' || r == '%':
			// 千分位 / 空白 / 货币符号 / 百分号：跳过
		default:
			return 0, false
		}
	}
	n, err := strconv.ParseFloat(b.String(), 64)
	return n, err == nil
}

// CompareBills 测算簿清单与基准清单逐行对账。
//
//   - 先按编码对（去空格、转大写）；基准行没有编码、或编码对不上时，按
//     「名称 + 单位」在还没对上的测算行里找一次；
//   - 对上的行比单位（m3 / m³、m2 / m² 视为相同）、工程量（相对差 >0.5% 算不一致）、
//     顺序（基准顺序在测算里倒置）；
//   - 基准有、测算无 = 缺项；测算有、基准无 = 多出；
//   - 基准带综合单价 / 合价时顺带算合价差（测算综合单价取清单表缓存值，簿没重算
//     就取不到、不比）。
func CompareBills(items []ProjectItem, base []BillBaselineRow) BillCompareResult {
	res := BillCompareResult{BaselineCount: len(base), EstimateCount: len(items)}
	estByCode := make(map[string]int, len(items))
	for i, it := range items {
		if c := normBillCode(it.Code); c != "" {
			if _, dup := estByCode[c]; !dup {
				estByCode[c] = i // 测算簿里重复编码：与导入同口径，只认第一条
			}
		}
	}
	matched := make(map[int]bool, len(items))
	lastEst := -1
	var prices []BillDiff
	for _, br := range base {
		idx, ok := -1, false
		if c := normBillCode(br.Code); c != "" {
			idx, ok = estByCode[c]
			if ok && matched[idx] {
				ok = false // 基准里同一编码出现两次：第二次按缺项处理，不重复对
			}
		}
		if !ok && normBillTitle(br.Title) != "" {
			for i, it := range items {
				if matched[i] || !billTitleMatches(it.Title, br.Title) {
					continue
				}
				// 单位两边都有才算同一件事；基准没写单位就不拿单位卡。
				if br.Unit != "" && it.Unit != "" && normBillUnit(it.Unit) != normBillUnit(br.Unit) {
					continue
				}
				idx, ok = i, true
				break
			}
		}
		if !ok {
			res.Diffs = append(res.Diffs, BillDiff{Kind: "missing", Code: br.Code, Title: br.Title,
				BaseRow: br.Row, Base: billBaseSummary(br)})
			continue
		}
		it := items[idx]
		matched[idx] = true
		d := BillDiff{Code: firstNonEmpty(br.Code, it.Code), Title: firstNonEmpty(br.Title, it.Title),
			BaseRow: br.Row, EstimateRow: it.BillRow}
		if br.Unit != "" && it.Unit != "" && normBillUnit(it.Unit) != normBillUnit(br.Unit) {
			d.Kind, d.Base, d.Estimate = "unit", br.Unit, it.Unit
			res.Diffs = append(res.Diffs, d)
			d = BillDiff{Code: d.Code, Title: d.Title, BaseRow: br.Row, EstimateRow: it.BillRow}
		}
		if br.Quantity != 0 || it.Quantity != 0 {
			if !billQtyClose(br.Quantity, it.Quantity) {
				rel := 0.0
				if br.Quantity != 0 {
					rel = (it.Quantity - br.Quantity) / br.Quantity
				}
				d.Kind, d.Base = "quantity", strconv.FormatFloat(br.Quantity, 'f', -1, 64)
				d.Estimate = fmt.Sprintf("%s（%+.1f%%）", strconv.FormatFloat(it.Quantity, 'f', -1, 64), rel*100)
				res.Diffs = append(res.Diffs, d)
				d = BillDiff{Code: d.Code, Title: d.Title, BaseRow: br.Row, EstimateRow: it.BillRow}
			}
		}
		if idx < lastEst {
			d.Kind, d.Base = "order", fmt.Sprintf("基准第 %d 行", br.Row)
			d.Estimate = fmt.Sprintf("测算里排到了「%s」之前", firstNonEmpty(items[idx+1].Code, items[idx+1].Title))
			res.Diffs = append(res.Diffs, d)
		}
		lastEst = max(lastEst, idx)
		if br.UnitPrice > 0 || br.Amount > 0 {
			res.HasPrice = true
			estUP := it.ListPrice
			if estUP <= 0 {
				estUP = it.BillUnitPrice
			}
			if estUP <= 0 {
				continue
			}
			q := br.Quantity
			if q == 0 {
				q = it.Quantity
			}
			baseAmt := br.Amount
			if baseAmt == 0 {
				baseAmt = br.UnitPrice * q
			}
			estAmt := estUP * q
			res.PriceCompared++
			res.PriceDeltaTotal += estAmt - baseAmt
			prices = append(prices, BillDiff{Kind: "price", Code: d.Code, Title: d.Title,
				Base: fmtMoney(baseAmt), Estimate: fmtMoney(estAmt)})
			prices[len(prices)-1].PriceDelta = estAmt - baseAmt
		}
	}
	for i, it := range items {
		if matched[i] {
			continue
		}
		res.Diffs = append(res.Diffs, BillDiff{Kind: "extra", Code: it.Code, Title: it.Title,
			EstimateRow: it.BillRow, Estimate: fmt.Sprintf("%s %s", it.Unit, strconv.FormatFloat(it.Quantity, 'f', -1, 64))})
	}
	sort.SliceStable(prices, func(i, j int) bool {
		return abs64(prices[i].PriceDelta) > abs64(prices[j].PriceDelta)
	})
	if len(prices) > 5 {
		prices = prices[:5]
	}
	res.TopPriceDiffs = prices
	return res
}

// billBaseSummary 基准行摘要：单位 工程量（分部）。
func billBaseSummary(br BillBaselineRow) string {
	s := strings.TrimSpace(br.Unit + " " + strconv.FormatFloat(br.Quantity, 'f', -1, 64))
	if br.Section != "" {
		s += "（" + br.Section + "）"
	}
	return s
}

func billQtyClose(a, b float64) bool {
	d := a - b
	if d < 0 {
		d = -d
	}
	m := max(abs64(a), abs64(b))
	return d <= m*0.005 || d < 1e-9
}

func abs64(f float64) float64 {
	if f < 0 {
		return -f
	}
	return f
}

func fmtMoney(v float64) string {
	return strconv.FormatFloat(v, 'f', 2, 64)
}

// normBillCode 清单编码归一：去空白、转大写（025B 的标书里同一编码出现过半角 /
// 全角空格混排）。
func normBillCode(s string) string {
	var b strings.Builder
	for _, r := range strings.TrimSpace(s) {
		if unicode.IsSpace(r) {
			continue
		}
		b.WriteRune(unicode.ToUpper(r))
	}
	return b.String()
}

// normBillTitle 名称归一：去空白与标点、转小写——标书名称里的括号、空格常与
// 测算簿不一致。
func normBillTitle(s string) string {
	var b strings.Builder
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(unicode.ToLower(r))
		}
	}
	return b.String()
}

// billTitleMatches 名称是不是同一件事：归一后相等；或一边是另一边的开头、且短的那边
// 至少 4 个字（测算簿把「临时道路（含垫层）」写成「临时道路」这种省略括注的形态）。
// 「开挖」是「污染土壤开挖」的开头但只有 2 个字，不算——宁可报缺项让人看一眼。
func billTitleMatches(a, b string) bool {
	na, nb := normBillTitle(a), normBillTitle(b)
	switch {
	case na == "" || nb == "":
		return false
	case na == nb:
		return true
	case len([]rune(na)) >= 4 && strings.HasPrefix(nb, na), len([]rune(nb)) >= 4 && strings.HasPrefix(na, nb):
		return true
	}
	return false
}

// normBillUnit 单位归一：常见的同义写法归到同一个。
func normBillUnit(s string) string {
	s = strings.TrimSpace(s)
	key := map[string]string{
		"m3": "m3", "m³": "m3", "立方米": "m3", "方": "m3",
		"m2": "m2", "m²": "m2", "㎡": "m2", "平方米": "m2",
		"t": "t", "吨": "t", "kg": "kg", "公斤": "kg", "千克": "kg",
		"m": "m", "米": "m", "座": "座", "个": "个", "项": "项", "台": "台", "套": "套", "口": "口", "根": "根",
		"工日": "工日", "台班": "台班", "点": "点", "点次": "点次", "次": "次", "样": "样", "组": "组",
	}
	if v, ok := key[strings.ToLower(s)]; ok {
		return v
	}
	return strings.ToLower(s)
}
