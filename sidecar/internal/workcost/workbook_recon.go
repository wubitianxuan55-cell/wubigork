package workcost

// workbook_recon.go — 工作簿内对账（2026-11-27 AI 反馈 #15/#16）。
//
// 测算簿在生成阶段最常见的静默丢钱：明细行溢出覆盖了下一块的定额头、定额行 /
// 清单行的求和区间没覆盖新加的行、三费拆分漏续、清单表引用行号错位——公式不
// 报错，金额悄悄偏低，人工勾稽才发现（实测一次丢 13.8 万）。
//
// 这里拿工作簿**自己的缓存值**按金额链逐级复算，对不上就点名。全是确定性判据，
// 不碰库，导入演练（import_project dry_run=true）时跑：
//
//	定额行金额 H        = Σ 明细行金额 H
//	清单行金额 H        = Σ(定额行金额 × 换算系数)
//	清单行金额 H        = 按明细行「含量 × 工料机价格」三层 ROUND 重算
//	清单行三费 K+L+M    = 清单行金额 H（表带三费列时才核）
//	综合单价「清单工程量」= 清单表该行的工程量
//	清单表综合单价        = 综合单价表该清单行的综合单价；清单表合价 = 工程量 × 综合单价
//	清单表直接费合计      = Σ 清单表合价 = 费用汇总直接费
//	工料机价格表          填了编码却没有单价的行
//
// 没重算的簿缓存值恒 0：要看缓存值的那几条跳过（另有「公式无缓存值」告警兜着）。

import (
	"fmt"
	"math"
	"regexp"
	"strings"
)

// ReconIssue 工作簿内对账的一处不平。
type ReconIssue struct {
	Kind   string  `json:"kind"`   // reconKindLabel 的键
	Code   string  `json:"code"`   // 清单编码 / 定额编码 / 工料机编码（合计类为空）
	Row    int     `json:"row"`    // 出问题的行（综合单价表或清单表；0=没有单一行）
	Shown  float64 `json:"shown"`  // 表内缓存值
	Expect float64 `json:"expect"` // 按链复算应有的值
	Detail string  `json:"detail"` // 哪里断了、怎么修
}

var reconKindLabel = map[string]string{
	"quota_range":  "定额行金额 ≠ 明细行金额合计",
	"item_range":   "清单行金额 ≠ Σ(定额行金额 × 换算系数)",
	"recompute":    "清单行金额 ≠ 按明细行重算",
	"fee_split":    "清单行三费拆分 K+L+M ≠ 金额",
	"qty_ref":      "综合单价「清单工程量」≠ 清单表工程量",
	"bill_ref":     "清单表综合单价 ≠ 综合单价表",
	"bill_amount":  "清单表合价 ≠ 工程量 × 综合单价",
	"bill_total":   "清单表直接费合计 ≠ 各行合价之和",
	"total":        "费用汇总直接费 ≠ 清单表合价合计",
	"empty_price":  "工料机价格表有编码没有单价",
	"dup_quota":    "同一清单重复挂同一条定额",
	"coef_family":  "换算系数与定额单位族不符（疑似 ×10/×100 错位）",
	"dim_mismatch": "清单与定额量纲不同族（借用口径待确认）",
}

// Text 回执里的一行。
func (is ReconIssue) Text() string {
	head := fmt.Sprintf("[%s] %s", reconKindLabel[is.Kind], is.Code)
	if is.Row > 0 {
		head += fmt.Sprintf("（第 %d 行）", is.Row)
	}
	// 系数/量纲类不带金额链（shown/expect 是系数或空），按点名+修法口径出。
	// coef_family 同款（2026-12-26 审计 A15：系数此前走金额链口径，被排成
	// 「表内 1.00 / 应为 100.00（差 +99.00）」，Detail 里又重复期望/实际系数
	// ——同一行两种口径，易被读成金额）。
	if is.Kind == "empty_price" || is.Kind == "dup_quota" || is.Kind == "dim_mismatch" || is.Kind == "coef_family" {
		return head + "——" + is.Detail
	}
	return fmt.Sprintf("%s：表内 %.2f / 应为 %.2f（差 %+.2f）——%s", head, is.Shown, is.Expect, is.Expect-is.Shown, is.Detail)
}

// reconTol 每行一分钱的容差：工作簿省略某层 ROUND 时逐行最多差半分，不算断链。
func reconTol(rows int) float64 {
	if rows < 1 {
		rows = 1
	}
	return 0.011*float64(rows) + 0.004
}

func blockFactor(f float64) float64 {
	if f <= 0 {
		return 1 // 空 / 0 = 跟随清单工程量（按 1 计）
	}
	return f
}

// WorkbookRecon 按金额链逐级复算工作簿自己的缓存值，返回对不上的地方（空=全部一致）。
func WorkbookRecon(b *ProjectBundle) []ReconIssue {
	var issues []ReconIssue
	priceByCode := make(map[string]float64, len(b.Resources))
	for _, r := range b.Resources {
		switch {
		case r.Code == "":
			continue
		case r.Price > 0:
			if _, dup := priceByCode[r.Code]; !dup {
				priceByCode[r.Code] = r.Price
			}
		case r.Title != "":
			// 填了编码与名称却没有单价：空价在综合单价里按 0 计，金额静默偏小。
			issues = append(issues, ReconIssue{Kind: "empty_price", Code: r.Code,
				Detail: fmt.Sprintf("「%s」的单价是空的——在工料机价格表 G 列填不含税单价（库里有就查库：cost_project action=resources）", r.Title)})
		}
	}

	linesByBlock := make(map[string][]ProjectConsumption)
	for _, l := range b.Lines {
		linesByBlock[l.ItemCode+"\x00"+l.QuotaCode] = append(linesByBlock[l.ItemCode+"\x00"+l.QuotaCode], l)
	}
	blocksByItem := make(map[string][]ProjectQuotaBlock)
	for _, blk := range b.QuotaBlocks {
		blocksByItem[blk.ItemCode] = append(blocksByItem[blk.ItemCode], blk)
	}

	var billSum float64
	billRows := 0
	for i := range b.Items {
		it := &b.Items[i]
		blocks := blocksByItem[it.Code]
		// 同一清单重复挂同一条定额（2026-12-01 025B 实测）：消耗行只按（清单码, 定额码）
		// 归块，两块的明细分不开，按码合起来算会把定额行报成「公式没覆盖全部明细行」
		// （应为 2 倍），真正的原因反而看不出。解析端已把第二块整块跳过；这里给别的
		// 来路的 bundle 兜底——点名根因，这一项的其余核对不做。
		dup := false
		firstRowOf := map[string]int{}
		for _, blk := range blocks {
			c := strings.TrimSpace(blk.Code)
			first, seen := firstRowOf[c]
			if seen {
				issues = append(issues, ReconIssue{Kind: "dup_quota", Code: it.Code, Row: blk.Row,
					Detail: fmt.Sprintf("定额 %s 挂了两块（第 %d、%d 行）：库里只取第一块——要加量改第一块的换算系数或含量，不要复制一块", c, first, blk.Row)})
				dup = true
				break
			}
			firstRowOf[c] = blk.Row
		}
		if dup {
			continue
		}
		// 换算系数 × 单位族 / 量纲不同族（2026-12-23 丰宁 2632 实测 B4：100m² 定额
		// 填 F=1，11 组单价虚高 100 倍、错 600 多万——公式链与初版演练都拦不住，
		// 因为系数本身是「合法值」，错的是它与定额单位的关系。确定性判据：
		// 清单与定额单位同族同期数 → 期望系数 = 清单基数/定额基数，偏离 ≥5 倍红牌；
		// 量纲不同族（m³ 挂 m²）→ 提示核实借用口径）。
		for _, blk := range blocks {
			checkFactorFamily(it, blk, &issues)
		}
		var (
			lineCount   int
			itemShown   float64 // Σ(定额行金额 × 系数)
			recomputed  float64 // 按明细行「含量 × 价格」三层 ROUND 重算
			firstRow    int
			quotaAmount = map[string]float64{} // 块金额：定额行缓存值，没有就取明细行合计
		)
		for _, blk := range blocks {
			lines := linesByBlock[it.Code+"\x00"+blk.Code]
			lineCount += len(lines)
			if firstRow == 0 {
				firstRow = blk.Row
			}
			var detailSum, blockRecompute float64
			for _, l := range lines {
				detailSum += l.Amount
				p := l.Price
				if p <= 0 {
					p = priceByCode[l.ResourceCode] // 取价公式没出数：按价格表里的同一编码重算
				}
				blockRecompute += round2(l.Quantity * p)
			}
			if blk.Amount != 0 || detailSum != 0 {
				if d := blk.Amount - detailSum; math.Abs(d) > reconTol(len(lines)) {
					issues = append(issues, ReconIssue{Kind: "quota_range", Code: it.Code, Row: blk.Row, Shown: blk.Amount, Expect: detailSum,
						Detail: fmt.Sprintf("定额 %s 行的金额公式没有覆盖它的全部明细行——H 列改成 ROUND(SUM(H<明细起>:H<明细止>),2)，区间要含新加的明细行", blk.Code)})
				}
			}
			quotaAmount[blk.Code] = blk.Amount
			if blk.Amount == 0 {
				quotaAmount[blk.Code] = detailSum
			}
			itemShown += blockFactor(blk.Factor) * quotaAmount[blk.Code]
			recomputed += blockFactor(blk.Factor) * round2(blockRecompute)
		}
		if it.Amount > 0 && len(blocks) > 0 {
			if d := it.Amount - itemShown; math.Abs(d) > reconTol(len(blocks)) {
				issues = append(issues, ReconIssue{Kind: "item_range", Code: it.Code, Row: firstRow, Shown: it.Amount, Expect: itemShown,
					Detail: "清单行金额公式没有覆盖全部定额块——H 列每个块一段 IF(F<定额行>=\"\",1,F<定额行>)*SUM(H<明细起>:H<明细止>)，新加的块要续写"})
			}
			if d := it.Amount - recomputed; math.Abs(d) > reconTol(lineCount)+0.02 {
				issues = append(issues, ReconIssue{Kind: "recompute", Code: it.Code, Row: firstRow, Shown: it.Amount, Expect: recomputed,
					Detail: "按明细行「含量 × 工料机价格」三层 ROUND 重算对不上——明细行的取价公式没出数、含量或层级填错位，或有明细行被跳过（看上方跳过行明细与疑似溢出）"})
			}
		}
		if b.HasFeeSplit && it.Amount > 0 {
			if sum := it.Labor + it.Material + it.Machine; math.Abs(it.Amount-sum) > reconTol(2*len(blocks)) {
				issues = append(issues, ReconIssue{Kind: "fee_split", Code: it.Code, Row: firstRow, Shown: sum, Expect: it.Amount,
					Detail: "清单行三费公式没有覆盖全部定额块——K / M 各续一段 SUMIF（人工 / 机械），L 续 SUMIF(材料)+SUMIF(外委)"})
			}
		}
		// 综合单价「清单工程量」列引的是清单表行号；引错了别的清单项，工程量静默错配。
		if it.SheetQuantity > 0 && it.Quantity > 0 && math.Abs(it.SheetQuantity-it.Quantity) > 1e-6*math.Max(1, it.Quantity) {
			issues = append(issues, ReconIssue{Kind: "qty_ref", Code: it.Code, Shown: it.SheetQuantity, Expect: it.Quantity,
				Detail: "综合单价「清单工程量」列引错了清单表的行——它引的是清单表行号（固定骨架下 = 3+组号），不是综合单价表自己的行号；改完 xlsx_recalc"})
		}
		if it.BillUnitPrice > 0 && it.ListPrice > 0 && math.Abs(it.BillUnitPrice-it.ListPrice) > 0.011 {
			issues = append(issues, ReconIssue{Kind: "bill_ref", Code: it.Code, Row: it.BillRow, Shown: it.BillUnitPrice, Expect: it.ListPrice,
				Detail: "清单表 H 列引的不是该组的清单行——清单表综合单价 = ROUND(综合单价!H<组清单行>,2)"})
		}
		if it.BillUnitPrice > 0 && it.Quantity > 0 && it.BillAmount != 0 {
			if want := it.BillUnitPrice * it.Quantity; math.Abs(it.BillAmount-want) > reconTol(1)+0.02 {
				issues = append(issues, ReconIssue{Kind: "bill_amount", Code: it.Code, Row: it.BillRow, Shown: it.BillAmount, Expect: want,
					Detail: "清单表合价 ≠ 工程量 × 综合单价（I 列公式被手填数值覆盖，或未重算）"})
			}
		}
		if it.BillAmount != 0 {
			billSum += it.BillAmount
			billRows++
		}
	}
	if billRows > 0 {
		if b.BillSheetTotal != 0 && math.Abs(b.BillSheetTotal-billSum) > reconTol(billRows) {
			issues = append(issues, ReconIssue{Kind: "bill_total", Shown: b.BillSheetTotal, Expect: billSum,
				Detail: "清单表「直接费合计」不等于各行合价之和——I1 的 SUM 区间没跟着清单表的行数改"})
		}
		if b.Fee.DirectAmount > 0 && math.Abs(b.Fee.DirectAmount-billSum) > reconTol(billRows) {
			issues = append(issues, ReconIssue{Kind: "total", Shown: b.Fee.DirectAmount, Expect: billSum,
				Detail: "费用汇总直接费不等于清单表合价合计——费用汇总 E16 的 SUM 区间没跟着清单表的行数改"})
		}
	}
	return issues
}

// ── 换算系数 × 单位族（V5 修订 2026-12-23 丰宁 2632 反馈 B4）──

// unitScale 识别扩大基数单位："100m²"→(100,"m²")；"m³"→(1,"m³")；认不出→(0,"")。
// 只认本检需要的记量单位；中文单位、台次、樘等不参与（保守，不误报）。
var reUnitScale = regexp.MustCompile(`^(1000|100|10)?\s*(m²|m³|m|t|kg|g|l)$`)

func unitScale(u string) (scale int, dim string) {
	u = strings.NewReplacer("㎡", "m²", "M²", "m²", "M³", "m³", "M³", "m³",
		"m2", "m²", "m3", "m³", "M2", "m²", "M3", "m³", " ", "").Replace(u)
	m := reUnitScale.FindStringSubmatch(u)
	if m == nil {
		return 0, ""
	}
	scale = 1
	if m[1] != "" {
		fmt.Sscanf(m[1], "%d", &scale)
	}
	return scale, m[2]
}

// unitFamily 量纲族：m²/m³/m/l 各一族（几何错挂就是这几族互串），质量三族合一
// （t↔kg↔g 是合法换算，不因记法不同报）。其余单位空族=不参与。
func unitFamily(dim string) string {
	switch dim {
	case "m", "m²", "m³", "l":
		return dim
	case "t", "kg", "g":
		return "质量"
	}
	return ""
}

// checkFactorFamily 一块定额的换算系数对它的单位族核期望值（系数 0/空按 1 计，
// 与 blockFactor 同口径）。同族同期数：期望 = 清单基数 / 定额基数，偏离 ≥5 倍或
// ≤1/5 红牌（丰宁实测：100m² 填 F=1 → ×100）。量纲不同族（体积挂面积）点名
// 核实——清单 m³ 挂 m² 地面定额的错套就是这形态。借用口径确属有意时在编制
// 说明写明，本项仍会点名（红牌是检查项，不是拒绝项）。
func checkFactorFamily(it *ProjectItem, blk ProjectQuotaBlock, issues *[]ReconIssue) {
	itemUnit := strings.TrimSpace(it.Unit)
	quotaUnit := strings.TrimSpace(blk.Unit)
	if quotaUnit == "" {
		quotaUnit = itemUnit // 定额块单位空=跟随清单单位（解析口径）
	}
	if itemUnit == "" || quotaUnit == "" {
		return
	}
	iScale, iDim := unitScale(itemUnit)
	qScale, qDim := unitScale(quotaUnit)
	if iDim == "" || qDim == "" {
		return
	}
	iFam, qFam := unitFamily(iDim), unitFamily(qDim)
	if iFam == "" || qFam == "" {
		return
	}
	if iFam != qFam {
		*issues = append(*issues, ReconIssue{Kind: "dim_mismatch", Code: it.Code, Row: blk.Row,
			Detail: fmt.Sprintf("清单单位「%s」挂定额单位「%s」（%s）——量纲不同族，核实是不是错套（丰宁实测：导流沟 m³ 按 m² 地面计）；确属借用口径就在编制说明写明换算说明", itemUnit, quotaUnit, blk.Code)})
		return
	}
	if iDim != qDim {
		return // 同族不同 token（l↔m³、t↔kg）：合法换算，不核系数
	}
	expected := float64(iScale) / float64(qScale)
	if expected <= 0 {
		return
	}
	f := blockFactor(blk.Factor)
	ratio := f / expected
	if ratio < 5 && ratio > 0.2 {
		return
	}
	impact := 0.0
	if blk.Amount != 0 && it.Quantity > 0 {
		impact = math.Abs(f-expected) * blk.Amount * it.Quantity
	}
	detail := fmt.Sprintf("定额 %s「%s」单位 %s，清单单位 %s → 期望系数 %s，实际 %s（偏离 %.0f 倍）——丰宁实测 100m² 填 F=1 一类错位，11 组虚高 100 倍错 600 多万；改定额行工程量列并重算",
		blk.Code, blk.Title, quotaUnit, itemUnit, factorText(expected), factorText(f), ratio)
	if impact > 0.005 {
		detail += fmt.Sprintf("；按缓存值估算金额影响 %s", clMoneyLite(impact))
	}
	*issues = append(*issues, ReconIssue{Kind: "coef_family", Code: it.Code, Row: blk.Row, Shown: f, Expect: expected, Detail: detail})
}

// factorText 系数的展示（0.01 不显示成科学计数）。
func factorText(v float64) string {
	switch {
	case v == float64(int64(v)):
		return fmt.Sprintf("%d", int64(v))
	case v*100 == float64(int64(v*100)):
		return fmt.Sprintf("%.2f", v)
	}
	return fmt.Sprintf("%g", v)
}

// clMoneyLite 金额影响的大数展示（万位可读）。
func clMoneyLite(v float64) string {
	if v >= 10000 {
		return fmt.Sprintf("%.2f 万", v/10000)
	}
	return fmt.Sprintf("%.2f 元", v)
}
